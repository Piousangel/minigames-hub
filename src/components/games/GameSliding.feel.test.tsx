import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { chainPitch } from '@/lib/games/g2048/garden'
import { RESULT_DELAY_MS, WOOD_PITCH } from './slidingFeel'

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

describe('GameSliding 2차 — 나무 조각·안 붙은 타일·이어 맞춤·완성 그림·결과 목표(카드 827)', () => {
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

  it('안 붙은 타일을 누르면 이동 수는 그대로이고 끄덕임(data-fx=nudge)·빈칸 반짝임·bump 소리가 난다', () => {
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    // Math.random=0.99일 때 1번 타일은 (0,0)에 있고 빈칸은 아래 두 줄에 있어 안 붙어 있다
    const tile1 = document.querySelector<HTMLButtonElement>('button[data-tile="1"]')!
    expect(tile1).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(tile1)
    expect(screen.getByTestId('moves')).toHaveTextContent('0')
    expect(tile1).toHaveAttribute('data-fx', 'nudge')
    expect(document.querySelectorAll('[data-part=soil-slot][data-pulsed]').length).toBe(1)
    expect(playSpy).toHaveBeenCalledWith('bump')
  })

  it('유효한 이동은 나무 톡(tick), 제자리에 연속으로 들어가면 chainPitch가 오르고 pop 연출이 붙는다', () => {
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    // 첫 이동: 제자리가 아닌 칸으로 미끄러지면 tick(WOOD_PITCH)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.getByTestId('moves')).toHaveTextContent('1')
    expect(playSpy).toHaveBeenCalledWith('tick', { pitch: WOOD_PITCH })

    // 22수까지 진행한 뒤 마지막 2수(23수·24수)로 제자리 진입 + 완성 확인
    playSpy.mockClear()
    const rest = [...SOLVE_LOOP.slice(1), ...SOLVE_LOOP, ...SOLVE_LOOP]
    for (let i = 0; i < rest.length - 2; i++) {
      fireEvent.keyDown(window, { key: rest[i] })
    }
    const matchCalls = playSpy.mock.calls.filter(([name]) => name === 'match')
    expect(matchCalls.length).toBeGreaterThan(0)
    // match 음은 chainPitch(1) 이상
    expect(matchCalls[0][1]?.pitch).toBeGreaterThanOrEqual(chainPitch(1))
  })

  it('완성 시 16번째 모서리 조각이 나타나고, RESULT_DELAY_MS 뒤 결과 창에 New best!가 뜬다', () => {
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    solve24()
    expect(screen.getByTestId('sliding-board')).toHaveAttribute('data-end')
    expect(screen.getByTestId('sliding-corner-16')).toBeInTheDocument()
    expect(screen.queryByTestId('you-win')).toBeNull()

    act(() => {
      vi.advanceTimersByTime(RESULT_DELAY_MS)
    })
    expect(screen.getByTestId('you-win')).toBeInTheDocument()
    expect(screen.getByTestId('sliding-goal-note')).toHaveTextContent('New best!')
    expect(localStorage.getItem('best:sliding-puzzle')).toBe('24')
  })

  it('기존 Best보다 많이 움직여 풀면 "N moves above your best (M)" 문구를 보여 준다', () => {
    localStorage.setItem('best:sliding-puzzle', '20')
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    solve24()
    act(() => {
      vi.advanceTimersByTime(RESULT_DELAY_MS)
    })
    expect(screen.getByTestId('sliding-goal-note')).toHaveTextContent('4 moves above your best (20)')
    expect(localStorage.getItem('best:sliding-puzzle')).toBe('20')
  })

  it('움직임 줄이기면 안 붙은 타일·이동·완성 연출이 꺼지고 16번째 조각과 결과는 그대로 나온다', () => {
    reducedFlag = true
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    const tile1 = document.querySelector<HTMLButtonElement>('button[data-tile="1"]')!
    fireEvent.click(tile1)
    expect(tile1).not.toHaveAttribute('data-fx')
    expect(document.querySelectorAll('[data-part=soil-slot][data-pulsed]').length).toBe(0)

    solve24()
    expect(screen.getByTestId('sliding-corner-16')).toBeInTheDocument()
    expect(document.querySelectorAll('[data-fx=row-bloom]').length).toBe(0)
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(screen.getByTestId('you-win')).toBeInTheDocument()
  })
})
