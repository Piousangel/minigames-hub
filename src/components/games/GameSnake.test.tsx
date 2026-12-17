import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act, render, screen, fireEvent } from '@testing-library/react'
import { GameSnake, DEATH_REVEAL_MS } from './GameSnake'
import { loadStats } from '@/lib/gameStats'

// 소리는 호출만 본다(연속 먹기 음 배율 확인). 음소거·AudioContext는 useGameSound 몫.
const sound = vi.hoisted(() => ({ play: vi.fn(), warm: vi.fn() }))
vi.mock('@/lib/sound/useGameSound', () => ({
  useGameSound: () => ({ play: sound.play, warm: sound.warm, muted: false, toggleMuted: () => {} }),
}))

const TICK_MS = 130

// 시작 (10,10) 오른쪽 진행. ArrowUp으로 시작하면 (10,0)까지 10틱, 11번째 틱에 위쪽 벽 충돌.
// Math.random 고정 → 먹이는 첫 빈 칸 (0,0)이라 경로에 없다.
function crashIntoWall() {
  fireEvent.keyDown(window, { key: 'ArrowUp' })
  act(() => {
    vi.advanceTimersByTime(TICK_MS * 11)
  })
}

describe('GameSnake 게임오버', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('충돌 칸을 먼저 보여 주고 오버레이는 늦게 뜬다; 기록 저장은 즉시', () => {
    render(<GameSnake storageKey="best:snake" />)
    crashIntoWall()
    expect(loadStats('snake').plays).toBe(1) // recordFinish 타이밍은 그대로(즉시)
    expect(screen.queryByTestId('game-over')).toBeNull()
    // 충돌 자리를 먼저 보여 준다 — 카드 780부터 칸 깜빡임 대신 판 위 별(벽)·× 머리·판 흔들림
    expect(screen.getByTestId('snake-crash-mark')).toHaveAttribute('data-crash', 'wall')
    expect(screen.getByTestId('snake-head-art')).toHaveAttribute('data-dead')
    expect(screen.getByTestId('snake-shake')).toHaveAttribute('data-shaking')
    act(() => {
      vi.advanceTimersByTime(DEATH_REVEAL_MS)
    })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus()
  })

  it('결과가 떠 있을 때만 Enter로 재시작, 입력 필드 포커스 중엔 무시', () => {
    localStorage.setItem('best:snake', '7')
    render(<GameSnake storageKey="best:snake" />)
    crashIntoWall()
    fireEvent.keyDown(document.body, { key: 'Enter' }) // 지연 중 — 무시
    act(() => {
      vi.advanceTimersByTime(DEATH_REVEAL_MS)
    })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.getByTestId('snake-short-of-best')).toHaveTextContent('7 short of your best')

    const input = document.createElement('input')
    document.body.appendChild(input)
    fireEvent.keyDown(input, { key: 'Enter' }) // 리더보드 이름 입력 등 — 무시
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    input.remove()

    fireEvent.keyDown(document.body, { key: 'Enter' })
    expect(screen.queryByTestId('game-over')).toBeNull()
    expect(screen.getByTestId('score')).toHaveTextContent('0')
    expect(screen.getByTestId('snake-head')).toHaveAttribute('data-dir', 'right')
  })
})

// Math.random=0 → 먹이는 '첫 빈 칸'. 시작 (10,10)→ 위로 10틱 (10,0) → 왼쪽 10틱 (0,0)에서 사과 1개 →
// 다음 먹이 (4,0)은 등 뒤 → 아래로 19틱 (0,19) → 1틱 더 가면 바닥 벽.
function eatOneThenCrash() {
  fireEvent.keyDown(window, { key: 'ArrowUp' })
  act(() => {
    vi.advanceTimersByTime(TICK_MS * 10)
  })
  fireEvent.keyDown(window, { key: 'ArrowLeft' })
  act(() => {
    vi.advanceTimersByTime(TICK_MS * 10)
  })
  fireEvent.keyDown(window, { key: 'ArrowDown' })
  act(() => {
    vi.advanceTimersByTime(TICK_MS * 20)
  })
  act(() => {
    vi.advanceTimersByTime(DEATH_REVEAL_MS)
  })
}

describe('GameSnake 정원 리마스터(#272)', () => {
  beforeEach(() => {
    localStorage.clear()
    sound.play.mockClear()
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('먹은 자리에 꽃: 결과 정원 지도의 꽃 수 = 점수, 재시작하면 꽃 0', () => {
    render(<GameSnake storageKey="best:snake" />)
    eatOneThenCrash()
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.getByTestId('score')).toHaveTextContent('1')
    const map = screen.getByTestId('snake-garden-map')
    expect(map).toHaveAttribute('data-blooms', '1')
    expect(screen.getAllByTestId('snake-garden-bloom')).toHaveLength(1)
    expect(screen.getByTestId('snake-garden-caption')).toHaveTextContent('Your garden · 1 flower')
    // 먹은 칸(0,0)은 판 위에도 꽃으로 남는다(꼬리가 비킨 뒤)
    expect(screen.getAllByTestId('snake-bud')).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.queryByTestId('snake-bud')).toBeNull()
    expect(screen.queryByTestId('snake-garden-map')).toBeNull()
  })

  it('먹기 소리는 첫 먹기 원래 음(배율 1)', () => {
    render(<GameSnake storageKey="best:snake" />)
    eatOneThenCrash()
    const eats = sound.play.mock.calls.filter(([name]) => name === 'eat')
    expect(eats).toEqual([['eat', { pitch: 1 }]])
  })

  it('저장 키: 판 1회 후 localStorage 키 목록이 리마스터 전과 같다(새 키 0)', () => {
    render(<GameSnake storageKey="best:snake" />)
    eatOneThenCrash()
    const keys = Object.keys(localStorage).sort()
    // 리마스터 전 코드에서 같은 판을 돌려 얻은 목록(main 기준) — 정원은 메모리에만 산다.
    expect(keys).toEqual(KEYS_BEFORE_REMASTER)
    expect(localStorage.getItem('best:snake')).toBe('1')
  })
})

const KEYS_BEFORE_REMASTER = ['best:snake', 'stats:snake', 'vid']
