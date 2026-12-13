import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { GameMinesweeper } from './GameMinesweeper'

// Math.random()=>0 이면 (0,0) 첫 클릭 때 지뢰 = (1..8,0),(0,1),(1,1) — GameMinesweeper.test.tsx와 같은 판.
// (2,1)=4 주변 깃발 4개 + 코드면 나머지가 flood로 다 열려 승리한다.
const cellAt = (x: number, y: number) => screen.getAllByTestId('ms-cell')[y * 9 + x]
const FLAGS: Array<[number, number]> = [
  [1, 0],
  [2, 0],
  [3, 0],
  [1, 1],
]
// 판 안 이모지(⛏️·🚩·💣·💥·❌ 및 그 밖의 그림 문자) — 숫자·글자는 걸리지 않는다
const EMOJI = /\p{Extended_Pictographic}/u
// main(6820062)에서 같은 순서(이김 → 짐)를 돌린 뒤 남은 키
const MAIN_KEYS = ['best:minesweeper:time', 'stats:minesweeper', 'vid']

async function boot() {
  render(<GameMinesweeper />)
  await act(async () => {})
}

/** 시계가 seconds초 흐른 뒤 이긴다(첫 칸 → 시계 시작 → 깃발 4 → 코드). */
function winAfter(seconds: number) {
  fireEvent.click(cellAt(0, 0))
  fireEvent.click(cellAt(2, 1))
  for (const [fx, fy] of FLAGS) fireEvent.contextMenu(cellAt(fx, fy))
  act(() => {
    vi.advanceTimersByTime(seconds * 1000)
  })
  fireEvent.click(cellAt(2, 1))
}

describe('오답 검사(#479) — 시간 측정·best:minesweeper:time 저장이 리마스터 전 main과 같다', () => {
  // 정답값은 리마스터 전 main(6820062) GameMinesweeper로 같은 순서를 돌려 뽑았다.
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('3초 첫 클리어 → 결과 00:03 · First clear!, 저장 "3"', async () => {
    await boot()
    winAfter(3)
    expect(screen.getByTestId('ms-result').textContent).toBe('Cleared in 00:03 · First clear!')
    expect(localStorage.getItem('best:minesweeper:time')).toBe('3')
    expect(screen.getByTestId('ms-best').textContent).toBe('00:03')
  })

  it('기록 95초가 있으면 읽어 보여 주고, 더 느린 판(100초)은 덮어쓰지 않는다', async () => {
    localStorage.setItem('best:minesweeper:time', '95')
    await boot()
    expect(screen.getByTestId('ms-best').textContent).toBe('01:35')
    winAfter(100)
    expect(screen.getByTestId('ms-result').textContent).toBe('Cleared in 01:40 · best 01:35 (+5s)')
    expect(localStorage.getItem('best:minesweeper:time')).toBe('95')
  })

  it('더 빠른 판(61초)은 New best!로 덮어쓴다', async () => {
    localStorage.setItem('best:minesweeper:time', '95')
    await boot()
    winAfter(61)
    expect(screen.getByTestId('ms-result').textContent).toBe('Cleared in 01:01 · New best!')
    expect(localStorage.getItem('best:minesweeper:time')).toBe('61')
  })

  it('새 저장 키 0 — 한 판 이기고 한 판 진 뒤 localStorage 키 목록', async () => {
    await boot()
    winAfter(3)
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    fireEvent.click(cellAt(0, 0))
    fireEvent.click(cellAt(1, 1))
    expect(Object.keys(localStorage).sort()).toEqual(MAIN_KEYS)
    expect(localStorage.getItem('best:minesweeper:time')).toBe('3')
  })

  it('첫 칸을 열기 전엔 시계가 멈춰 있다', async () => {
    await boot()
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(screen.getByTestId('ms-time').textContent).toBe('00:00')
    fireEvent.click(cellAt(0, 0))
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.getByTestId('ms-time').textContent).toBe('00:02')
  })
})

describe('정원 리마스터(#479) — 손그림·다음 목표', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('모드 스위치·깃발·이긴 판에 이모지 0, 손그림 SVG(모종삽·깃발)', async () => {
    await boot()
    expect(screen.getByTestId('ms-mode-dig').querySelector('[data-ms-glyph="trowel"]')).not.toBeNull()
    expect(screen.getByTestId('ms-mode-flag').querySelector('[data-ms-glyph="flag"]')).not.toBeNull()
    expect(screen.getByRole('group', { name: 'Tap mode' }).textContent).not.toMatch(EMOJI)
    winAfter(3)
    const board = screen.getByTestId('ms-board')
    // 이긴 판: 지뢰 10칸 모두 깃발 그림
    expect(board.querySelectorAll('[data-testid="ms-cell"] [data-ms-glyph="flag"]')).toHaveLength(10)
    expect(board.textContent).not.toMatch(EMOJI)
  })

  it('진 판: 밟은 칸 터진 밤송이 1·나머지 지뢰 밤송이·틀린 깃발 X, 이모지 0', async () => {
    await boot()
    fireEvent.click(cellAt(0, 0))
    fireEvent.contextMenu(cellAt(4, 4)) // 틀린 깃발
    fireEvent.click(cellAt(1, 1)) // 지뢰
    const board = screen.getByTestId('ms-board')
    expect(board.querySelectorAll('[data-ms-glyph="burst"]')).toHaveLength(1)
    expect(cellAt(1, 1).querySelector('[data-ms-glyph="burst"]')).not.toBeNull()
    expect(board.querySelectorAll('[data-ms-glyph="burr"]')).toHaveLength(9)
    expect(cellAt(4, 4).querySelector('[data-ms-glyph="wrong-flag"]')).not.toBeNull()
    expect(cellAt(4, 4).getAttribute('aria-label')).toBe('cell 5, 5: wrong flag')
    act(() => {
      vi.advanceTimersByTime(900)
    })
    expect(board.textContent).not.toMatch(EMOJI)
  })

  it('다음 목표: 첫 클리어 3초 → 5초 고개 아래라 1초 줄이기', async () => {
    await boot()
    winAfter(3)
    expect(screen.getByTestId('ms-next-goal').textContent).toBe('Next goal: shave 1s off 00:03')
  })

  it('다음 목표: 기록 미달(100초 vs 95초) → 기록 아래로, 기록 키는 읽기만', async () => {
    localStorage.setItem('best:minesweeper:time', '95')
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    await boot()
    winAfter(100)
    expect(screen.getByTestId('ms-next-goal').textContent).toBe('Next goal: under 01:35 for a new best')
    expect(setItem.mock.calls.filter(([k]) => String(k).startsWith('best:minesweeper'))).toEqual([])
  })

  it('다음 목표: 경신(61초) → 다음 시간 고개 01:00', async () => {
    localStorage.setItem('best:minesweeper:time', '95')
    await boot()
    winAfter(61)
    expect(screen.getByTestId('ms-next-goal').textContent).toBe('Next goal: clear under 01:00')
  })

  it('다음 목표: 패배 — 기록 있으면 기록 기준', async () => {
    localStorage.setItem('best:minesweeper:time', '95')
    await boot()
    fireEvent.click(cellAt(0, 0))
    fireEvent.click(cellAt(1, 1))
    act(() => {
      vi.advanceTimersByTime(900)
    })
    expect(screen.getByTestId('ms-next-goal').textContent).toBe('Next goal: a clear under 01:35')
  })

  it('다음 목표: 패배 — 기록 없으면 첫 클리어', async () => {
    await boot()
    fireEvent.click(cellAt(0, 0))
    fireEvent.click(cellAt(1, 1))
    act(() => {
      vi.advanceTimersByTime(900)
    })
    expect(screen.getByTestId('ms-next-goal').textContent).toBe('Next goal: your first clear')
  })
})
