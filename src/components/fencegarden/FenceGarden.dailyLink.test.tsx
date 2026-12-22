import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { progressKey } from '@/lib/games/fencegarden/progress'
import { applyMove, cellSides, hopGoal, initialState, legalMoves, solveHop, type HopMove, type HopPuzzle, type HopState } from '@/lib/games/fencegarden/engine'
import { dailyKey, dailyPuzzle } from '@/lib/games/fencegarden/daily'
import { gardenPuzzleAt } from '@/lib/games/fencegarden/garden'
import { doneKey, readDone } from '@/lib/daily/result'
import { entryTag } from '@/lib/hit'
import { FenceGarden } from './FenceGarden'

// 카드 768: 결과 시트는 이제 판 끝 연출 뒤(약 1초)에 뜬다. 이 파일의 판 흐름·기록·시트 내용 검사는 움직임 줄이기(연출 없이 결과 바로)로 본다 —
// 시계를 흘리면 분 단위 남은 시간 문구가 바뀌기 때문이다. 연출 지연 자체(1ms 전엔 없음·취소·기록은 바로)는 FenceGarden.feel.test.tsx가 기본 움직임으로 고정한다.
const realMatchMedia = window.matchMedia
beforeEach(() => {
  window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia
})
afterEach(() => {
  window.matchMedia = realMatchMedia
})

/**
 * `?daily=1` 링크(홈 '오늘의 퍼즐' #643 · Play next 관례)로 들어오면 오늘의 정원이 열린다.
 * #634(같은 컴포넌트 테스트 파일 끝에 추가)와 겹치지 않게 파일을 나눴다.
 */
const KEY = 'best:fence-garden'
const DAY = '2026-12-12'

function playLine(label: string, line: { to: number; fence: number }[]) {
  const board = screen.getByRole('img', { name: label }) as unknown as SVGSVGElement
  board.getBoundingClientRect = () => ({ left: 0, top: 0, width: 368, height: 368, right: 368, bottom: 368, x: 0, y: 0, toJSON: () => ({}) })
  const at = (cell: number) => ({ clientX: 14 + (cell % 5) * 68 + 34, clientY: 14 + Math.floor(cell / 5) * 68 + 34, pointerId: 1 })
  const DIR = [[0, -60], [60, 0], [0, 60], [-60, 0]]
  for (const m of line) {
    const p = at(m.to)
    act(() => {
      fireEvent.pointerDown(board, p)
      fireEvent.pointerUp(board, p)
    })
    const [dx, dy] = DIR[cellSides(5, m.to).indexOf(m.fence)]
    act(() => {
      fireEvent.pointerDown(board, p)
      fireEvent.pointerMove(board, { ...p, clientX: p.clientX + dx, clientY: p.clientY + dy })
      fireEvent.pointerUp(board, { ...p, clientX: p.clientX + dx, clientY: p.clientY + dy })
    })
  }
}

const visit = (search: string) => window.history.replaceState(null, '', `/fence-garden${search}`)
const returning = () => localStorage.setItem(progressKey(KEY), JSON.stringify({ v: 1, cur: 1, best: [3, ...Array(11).fill(null)] }))

describe('FenceGarden ?daily=1 — 오늘의 정원으로 바로(#643)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date(`${DAY}T12:00:00Z`))
  })
  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
    visit('')
  })

  it('처음 온 사람: 시범은 그대로, Skip하면 세트 1번 판 대신 오늘의 정원 → 한 판을 끝내면 기록이 남는다', () => {
    visit('?ref=hero-today&daily=1')
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.getByTestId('fg-demo1')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.getByTestId('fg-daily')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Daily garden #3' })).toBeTruthy()
    const p = dailyPuzzle(DAY)
    playLine('Daily garden #3 board', solveHop(p, 4).line!)
    expect(screen.getByRole('dialog', { name: 'Result' })).toBeTruthy()
    expect(JSON.parse(localStorage.getItem(dailyKey(KEY))!)).toEqual({ date: DAY, turns: p.min })
  })

  it('처음 온 사람: 시범 2/2에서 Skip해도 다음은 오늘의 정원, 돌아가기는 세트(한 번만)', () => {
    visit('?daily=1')
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Next: fence →' }))
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.getByTestId('fg-daily')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '← 12 gardens' }))
    expect(screen.getByTestId('fg-play')).toBeTruthy()
    expect(screen.queryByTestId('fg-daily')).toBeNull()
  })

  it('돌아온 사람: 시범·세트 없이 바로 오늘의 정원, 세트 진행은 그대로', () => {
    returning()
    visit('?ref=hero-today&daily=1')
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.getByTestId('fg-daily')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Daily garden #3' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '← 12 gardens' }))
    expect(screen.getByRole('button', { name: /Garden 2 of 12/ })).toBeTruthy()
  })

  it('오늘의 정원만 해 본 사람(세트 기록 없음, 어제 데일리 기록): 시범 없이 바로 오늘의 정원', () => {
    localStorage.setItem(dailyKey(KEY), JSON.stringify({ date: '2026-12-11', turns: dailyPuzzle('2026-12-11').min }))
    visit('?ref=hero-today&daily=1')
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.queryByTestId('fg-demo1')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Daily garden #3' })).toBeTruthy()
  })

  it('daily=1이 없으면 지금 흐름 그대로: 처음 = 시범 → Skip → 세트, 돌아옴 = 세트', () => {
    visit('?ref=hero-today')
    const first = render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.getByTestId('fg-play')).toBeTruthy()
    expect(screen.queryByTestId('fg-daily')).toBeNull()
    first.unmount()
    localStorage.clear()
    returning()
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.getByTestId('fg-play')).toBeTruthy()
  })

  it('EPOCH(12-10 UTC) 전이면 daily=1이어도 열지 않는다 — 다른 판이 #1로 보이지 않게(#333 가드 그대로)', () => {
    vi.setSystemTime(new Date('2026-12-09T12:00:00Z'))
    returning()
    visit('?daily=1')
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.getByTestId('fg-play')).toBeTruthy()
    expect(screen.queryByTestId('fg-daily')).toBeNull()
  })

  it('저장 키가 없는 /tools 화면은 daily=1을 무시한다(오늘의 정원 없음)', () => {
    visit('?daily=1')
    render(<FenceGarden />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.getByTestId('fg-play')).toBeTruthy()
    expect(screen.queryByTestId('fg-daily')).toBeNull()
  })

  // 오답 검사(#344, D-1210-03 ②): 결과 복사 주소 = 기존 /fence-garden + daily=1(받은 사람이 오늘 판에 바로 착지) + ref=share-copy.
  // 경로가 다르거나 ref가 entryTag로 안 읽히거나 daily=1이 빠지면 실패. 공유 글 첫 줄·화면 주소 줄은 그대로.
  it('#344 Copy result: 공유 글 그대로 + /fence-garden?daily=1&ref=share-copy', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    returning()
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    const p = dailyPuzzle(DAY)
    playLine('Daily garden #3 board', solveHop(p, 4).line!)
    const line = `Fence Garden Daily #3 — ${p.min} turns (fewest: ${p.min})`
    expect(screen.getByTestId('fg-share').textContent).toBe(line)
    expect(screen.getByText('quickminigames.site/fence-garden')).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy result' }))
    })
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText.mock.calls[0][0]).toBe(`${line}\nhttps://quickminigames.site/fence-garden?daily=1&ref=share-copy`)
    const copied = new URL(writeText.mock.calls[0][0].split('\n').at(-1))
    expect(copied.pathname).toBe('/fence-garden')
    expect(copied.searchParams.get('daily')).toBe('1')
    expect(entryTag(copied.search)).toBe('share-copy')
    expect(screen.getByRole('button', { name: 'Copied ✓' })).toBeTruthy()
  })
})

/** 턴 한도를 다 쓰고도 못 푸는 줄(중간에 갇히지도 풀리지도 않는 수만, 깊이 우선) — 마지막 수에서 판이 끝난다. */
function failLine(p: HopPuzzle): HopMove[] {
  const go = (st: HopState, left: number): HopMove[] | null => {
    if (left === 0) return []
    for (const m of legalMoves(p, st)) {
      const next = applyMove(st, m)
      if (hopGoal(p, next) || (left > 1 && legalMoves(p, next).length === 0)) continue
      const rest = go(next, left - 1)
      if (rest) return [m, ...rest]
    }
    return null
  }
  return go(initialState(p), p.turns)!
}

describe('오늘의 정원 한 판 끝(결과 무관) → 공용 완료 기록 garden:done:<UTC>:fence-garden(#643 리뷰 ①)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date(`${DAY}T12:00:00Z`))
    returning()
  })
  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
    visit('')
  })
  const done = () => readDone(localStorage, DAY, 'fence-garden')

  it('풀면: 완료 기록(값 1·턴) + 오늘 판 기록, Today ✓', () => {
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    const p = dailyPuzzle(DAY)
    playLine('Daily garden #3 board', solveHop(p, 4).line!)
    expect(done()).toMatchObject({ slug: 'fence-garden', day: DAY, primary: { label: 'gardens fenced', value: 1 }, secondary: { label: 'turns', value: String(p.min) } })
    expect(JSON.parse(localStorage.getItem(dailyKey(KEY))!)).toEqual({ date: DAY, turns: p.min })
  })

  it('턴을 다 써 못 풀어도 완료 기록(값 0)은 남는다 — 오늘 판 기록·Today ✓는 그대로 없음(게임 완료 = 풀었을 때만)', () => {
    const { unmount } = render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    const p = dailyPuzzle(DAY)
    const line = failLine(p)
    expect(line).toHaveLength(p.turns)
    playLine('Daily garden #3 board', line)
    expect(screen.getByTestId('fg-daily').getAttribute('data-over')).toBe('true')
    expect(done()).toMatchObject({ primary: { label: 'gardens fenced', value: 0 } })
    expect(done()!.secondary).toBeUndefined()
    expect(localStorage.getItem(dailyKey(KEY))).toBeNull()
    unmount()
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.getByTestId('fg-today').getAttribute('data-done')).toBe('false')
  })

  it('같은 날 푼 뒤 다시 해서 못 풀어도 완료 기록은 풀이(값 1) 그대로', () => {
    localStorage.setItem(doneKey(DAY, 'fence-garden'), JSON.stringify({ slug: 'fence-garden', day: DAY, primary: { label: 'gardens fenced', value: 1 }, secondary: { label: 'turns', value: '4' }, streak: 1, bloomed: true }))
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    playLine('Daily garden #3 board', failLine(dailyPuzzle(DAY)))
    expect(done()).toMatchObject({ primary: { value: 1 }, secondary: { value: '4' } })
  })

  it('세트 판은 풀어도 못 풀어도 완료 기록 0(연습 판은 세지 않는다)', () => {
    render(<FenceGarden storageKey={KEY} />)
    playLine('Fence Garden #2 board', failLine(gardenPuzzleAt(1)))
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    playLine('Fence Garden #2 board', solveHop(gardenPuzzleAt(1), 4).line!)
    expect(screen.getByRole('dialog', { name: 'Result' })).toBeTruthy()
    expect(Object.keys(localStorage).filter((k) => k.startsWith('garden:'))).toEqual([])
  })

  it('저장 키가 없는 /tools 화면은 오늘의 정원이 없어 완료 기록도 없다', () => {
    render(<FenceGarden />)
    expect(screen.queryByTestId('fg-today')).toBeNull()
    expect(Object.keys(localStorage).filter((k) => k.startsWith('garden:'))).toEqual([])
  })
})

describe('꽃담 후속(카드 657) — 오늘 판 returning·터치 44px·라벨·포커스', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date(`${DAY}T12:00:00Z`))
  })
  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
    visit('')
  })

  it('오늘 판만 푼 사람(세트 기록 0)이 daily=1 없이 들어와도 시범이 다시 뜨지 않는다', () => {
    localStorage.setItem(dailyKey(KEY), JSON.stringify({ date: DAY, turns: dailyPuzzle(DAY).min }))
    visit('?ref=hero-ticket')
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.queryByTestId('fg-demo1')).toBeNull()
    expect(screen.getByTestId('fg-play')).toBeVisible()
  })

  it('오늘 판을 시도해 못 푼 사람(garden:done 값 0, :daily·세트 0)도 daily=1 유무와 무관하게 시범을 건너뛴다', () => {
    localStorage.setItem(doneKey(DAY, 'fence-garden'), JSON.stringify({ slug: 'fence-garden', day: DAY, primary: { label: 'gardens fenced', value: 0 }, streak: 1, bloomed: true }))
    visit('?ref=hero-ticket')
    const r1 = render(<FenceGarden storageKey={KEY} />)
    expect(screen.queryByTestId('fg-demo1')).toBeNull()
    expect(screen.getByTestId('fg-play')).toBeVisible()
    r1.unmount()

    visit('?ref=hero-today&daily=1')
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.queryByTestId('fg-demo1')).toBeNull()
    expect(screen.getByTestId('fg-daily')).toBeVisible()
  })

  it('아무 기록 없는 새 방문자는 여전히 시범 1/2부터 본다', () => {
    visit('?ref=hero-ticket')
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.getByTestId('fg-demo1')).toBeVisible()
  })

  it('Practice again 버튼이 44px 터치 클래스(min-h-11)를 갖는다', () => {
    localStorage.setItem(dailyKey(KEY), JSON.stringify({ date: DAY, turns: dailyPuzzle(DAY).min }))
    visit('?daily=1')
    render(<FenceGarden storageKey={KEY} />)
    const p = dailyPuzzle(DAY)
    playLine('Daily garden #3 board', solveHop(p, 4).line!)
    const practice = screen.getByRole('button', { name: /Practice again/ })
    expect(practice.className.split(/\s+/)).toContain('min-h-11')
  })

  it('?daily=1 시범 Try it 결과 버튼은 단수 라벨(To today’s garden →)이고, 오늘의 정원에서 ? → Skip은 오늘의 정원으로 돌아온다', () => {
    visit('?ref=hero-today&daily=1')
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Next: fence →' }))
    fireEvent.click(screen.getByRole('button', { name: 'Try it (1 turn)' }))
    // Try it 1턴 판(p1-split): 제자리(12) + 오른 변(cellSides(5, 12)[1])
    playLine('Try-it garden', [{ to: 12, fence: cellSides(5, 12)[1]! }])
    const toToday = screen.getByRole('button', { name: "To today's garden →" })
    expect(toToday).toBeTruthy()
    fireEvent.click(toToday)
    expect(screen.getByTestId('fg-daily')).toBeVisible()

    // 오늘의 정원에서 '?' → Skip하면 세트가 아니라 오늘의 정원으로 복귀
    fireEvent.click(screen.getByRole('button', { name: 'How to play' }))
    expect(screen.getByTestId('fg-demo1')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.getByTestId('fg-daily')).toBeVisible()
  })

  it('Skip으로 화면이 바뀌면 포커스가 body로 떨어지지 않고 새 화면 section으로 이동한다', () => {
    visit('?ref=hero-today&daily=1')
    render(<FenceGarden storageKey={KEY} />)
    const skipBtn = screen.getByRole('button', { name: 'Skip' })
    skipBtn.focus()
    expect(document.activeElement).toBe(skipBtn)
    fireEvent.click(skipBtn)
    expect(document.activeElement).toBe(screen.getByTestId('fg-daily'))
  })
})
