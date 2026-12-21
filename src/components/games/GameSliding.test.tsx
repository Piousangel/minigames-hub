import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RESULT_DELAY_MS } from './slidingFeel'

const playSpy = vi.fn()
const warmSpy = vi.fn()
let reducedFlag = false

vi.mock('@/lib/sound/useGameSound', () => ({
  useGameSound: () => ({
    play: playSpy,
    muted: false,
    toggleMuted: vi.fn(),
    warm: warmSpy,
  }),
}))

vi.mock('@/lib/useReducedMotion', () => ({
  useReducedMotion: () => ({
    reduced: reducedFlag,
    reducedRef: { current: reducedFlag },
  }),
}))

vi.mock('@/lib/hit', () => ({
  sendHit: vi.fn(),
}))

import { GameSliding } from './GameSliding'

// Math.random = 0.99 고정 시 빈칸이 아래 두 줄 8칸 고리를 25바퀴 돈다 → 역방향 3바퀴(24수)면 풀린다.
const SOLVE_LOOP = [
  'ArrowRight',
  'ArrowRight',
  'ArrowRight',
  'ArrowDown',
  'ArrowLeft',
  'ArrowLeft',
  'ArrowLeft',
  'ArrowUp',
] as const

function solve24() {
  for (let k = 0; k < 3; k++) {
    for (const key of SOLVE_LOOP) fireEvent.keyDown(window, { key })
  }
}

describe('GameSliding — 호환 회귀 (이동·승리·best 저장 보존·키보드)', () => {
  const origRandom = Math.random

  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    playSpy.mockClear()
    warmSpy.mockClear()
    reducedFlag = false
    Math.random = () => 0.99
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as unknown as typeof ResizeObserver
    }
  })

  afterEach(() => {
    Math.random = origRandom
    vi.useRealTimers()
  })

  it('초기 렌더 시 15개 타일 버튼과 Moves 0을 표시하고 인접 타일 클릭으로 이동한다', () => {
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    const board = screen.getByTestId('sliding-board')
    expect(board.querySelectorAll('button')).toHaveLength(15)
    expect(screen.getByTestId('moves')).toHaveTextContent('0')

    const movable = board.querySelector<HTMLButtonElement>('button[aria-disabled="false"]')!
    expect(movable).not.toBeNull()
    fireEvent.click(movable)
    expect(screen.getByTestId('moves')).toHaveTextContent('1')
  })

  it('완성 시 best:sliding-puzzle을 PLAIN NUMBER로 저장하고 더 좋은 기존 기록은 덮어쓰지 않는다', () => {
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    solve24()
    expect(localStorage.getItem('best:sliding-puzzle')).toBe('24')

    // 기존 기록(20)이 더 낮을 때는 24수 클리어 후에도 20이 유지된다
    localStorage.clear()
    localStorage.setItem('best:sliding-puzzle', '20')
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    solve24()
    expect(localStorage.getItem('best:sliding-puzzle')).toBe('20')
  })

  it('키보드 핸들러가 포커스된 button/a의 Enter·Space 기본 동작을 가로채지 않는다', () => {
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    const newGameBtn = screen.getByRole('button', { name: 'New Game' })
    newGameBtn.focus()
    const enterEvent = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    newGameBtn.dispatchEvent(enterEvent)
    expect(enterEvent.defaultPrevented).toBe(false)

    const spaceEvent = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
    newGameBtn.dispatchEvent(spaceEvent)
    expect(spaceEvent.defaultPrevented).toBe(false)
  })
})

describe('GameSliding — 정원 리마스터 Ha·Hb·Hc', () => {
  const origRandom = Math.random

  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    playSpy.mockClear()
    warmSpy.mockClear()
    reducedFlag = false
    Math.random = () => 0.99
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as unknown as typeof ResizeObserver
    }
  })

  afterEach(() => {
    Math.random = origRandom
    vi.useRealTimers()
  })

  it('[Ha] 미클리어 초기 상태는 Best 0 대신 "—"를 표시한다', () => {
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    expect(screen.getByTestId('best')).toHaveTextContent('—')
  })

  it('[Hb] 모든 타일 버튼에 터치/눌림 피드백 클래스가 있고 빈칸 인접 타일만 data-movable="true"로 표시한다', () => {
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    const buttons = [...screen.getByTestId('sliding-board').querySelectorAll<HTMLButtonElement>('button')]
    expect(buttons).toHaveLength(15)
    for (const btn of buttons) {
      expect(btn.className).toMatch(/active:|btn-press|garden-jelly|hover:|transition/)
    }
    const movables = buttons.filter((b) => b.getAttribute('data-movable') === 'true')
    const enabled = buttons.filter((b) => b.getAttribute('aria-disabled') === 'false')
    expect(movables.length).toBeGreaterThanOrEqual(2)
    expect(movables).toEqual(enabled)
  })

  it('[Hb] 모바일 친화적 안내 문구와 compactHeader(flex-nowrap)를 사용한다', () => {
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    expect(screen.getByTestId('game-shell-header')).toHaveClass('flex-nowrap')
    expect(screen.getByText(/Tap a tile next to the gap/i)).toBeInTheDocument()
    expect(screen.queryByText(/Click a tile/i)).toBeNull()
  })

  it('[Hb] 진행 중 New Game/R 입력은 2탭 인라인 확인을 요구하고 Cancel·Escape로 취소할 수 있다', () => {
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    // moves === 0이면 확인 없이 즉시 리셋
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    expect(screen.queryByTestId('sl-reset-confirm')).toBeNull()

    // 1수 진행 후 New Game → 인라인 확인 바 노출, moves 유지
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByTestId('moves')).toHaveTextContent('1')
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    expect(screen.getByTestId('sl-reset-confirm')).toBeInTheDocument()
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    // Cancel로 닫기
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByTestId('sl-reset-confirm')).toBeNull()
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    // R 키로 다시 열고 Escape로 취소
    fireEvent.keyDown(window, { key: 'r' })
    expect(screen.getByTestId('sl-reset-confirm')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('sl-reset-confirm')).toBeNull()
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    // Confirm 클릭 시 리셋
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(screen.queryByTestId('sl-reset-confirm')).toBeNull()
    expect(screen.getByTestId('moves')).toHaveTextContent('0')
  })

  it('[Ha/Hc] 승리 시 완성 그림 모드 전환, 신기록/일반 클리어 제목·비교 카피·목표 코칭·View picture·stats 기록', () => {
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    solve24()
    const board = screen.getByTestId('sliding-board')
    expect(board).toHaveAttribute('data-solved-art', 'true')
    const hiddenBadges = board.querySelectorAll('[data-part="tile-num"][data-badge-hidden="true"]')
    expect(hiddenBadges).toHaveLength(15)

    // 공용 stats:sliding-puzzle 기록 (새 커스텀 키 0)
    const storedKeys = Object.keys(localStorage).sort()
    expect(storedKeys).toEqual(['best:sliding-puzzle', 'stats:sliding-puzzle'])
    expect(JSON.parse(localStorage.getItem('stats:sliding-puzzle')!)).toEqual({ plays: 1, wins: 1 })

    act(() => {
      vi.advanceTimersByTime(RESULT_DELAY_MS)
    })
    const overlay = screen.getByTestId('you-win')
    expect(overlay).toHaveAttribute('aria-label', 'New personal best!')
    expect(screen.getByTestId('sliding-goal-note')).toHaveTextContent('New best!')
    expect(screen.getByTestId('sliding-next-goal')).toHaveTextContent('Next goal: beat 24 moves next!')
    expect(screen.getByRole('button', { name: 'Play again' })).toBeInTheDocument()

    // View picture → 모달 접힘 & Show result 노출 → 다시 열기
    act(() => {
      vi.advanceTimersByTime(300) // armGuard 통과
    })
    fireEvent.click(screen.getByTestId('sliding-view-picture'))
    expect(screen.getByTestId('sliding-show-result')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('sliding-show-result'))
    expect(screen.queryByTestId('sliding-show-result')).toBeNull()
    expect(screen.getByTestId('you-win')).toBeVisible()
  })

  it('[Hc] 기록 미달 클리어는 Solved! 제목 + 직관적 비교 카피 + best 미만 목표 코칭을 표시한다', () => {
    localStorage.setItem('best:sliding-puzzle', '20')
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    solve24()
    act(() => {
      vi.advanceTimersByTime(RESULT_DELAY_MS)
    })
    expect(screen.getByTestId('you-win')).toHaveAttribute('aria-label', 'Solved!')
    expect(screen.getByTestId('sliding-goal-note')).toHaveTextContent('4 moves above your best (20)')
    expect(screen.getByTestId('sliding-next-goal')).toHaveTextContent('Next goal: under 20 moves to beat your best.')
  })

  it('[Ha] prefers-reduced-motion이면 감상 지연 0ms로 결과 모달이 즉시 열린다', () => {
    reducedFlag = true
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    solve24()
    act(() => {
      vi.advanceTimersByTime(0)
    })
    expect(screen.getByTestId('you-win')).toBeInTheDocument()
  })
})
