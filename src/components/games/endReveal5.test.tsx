import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))

import { RESULT_ARM_MS } from './endReveal'
import { GameDuplex } from './GameDuplex'
import { GameSliding } from './GameSliding'
import { GameMorseRelay } from './GameMorseRelay'
import { RESULT_DELAY_MS as DUPLEX_DELAY } from './duplexFeel'
import { RESULT_DELAY_MS as SLIDING_DELAY } from './slidingFeel'

// 카드 826·827: 끝난 판을 먼저 보이고 결과 창은 그 뒤, 다시 하기면 예약을 버린다. 카드 824: 전신 키 자리를 밀던 것들이 늘 자리를 차지한다.

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })

describe('Duplex 끝 장면 → 결과 창(카드 826)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })
  afterEach(() => vi.useRealTimers())

  it('푼 순간엔 두 고리만 빛나고, RESULT_DELAY_MS 뒤 결과 창 — 조작 줄 자리에 결과 줄', () => {
    render(<GameDuplex storageKey="best:duplex" />)
    fireEvent.keyDown(window, { key: 'ArrowRight' }) // L1(par 1)
    const board = screen.getByTestId('duplex-board')
    expect(board).toHaveAttribute('data-end')
    expect(document.querySelectorAll('[data-home]').length).toBe(2)
    // 빛남은 판에 얹은 띠 — 판 요소의 클래스(등장 뒤집기 dux-flip)는 그대로라 빛남이 빠져도 판이 다시 뒤집히지 않는다
    expect(board.querySelector(':scope > .dux-solved')).not.toBeNull()
    expect(board.className).not.toMatch(/dux-solved/)
    expect(screen.queryByTestId('duplex-win')).toBeNull()
    expect(screen.getByTestId('duplex-dpad')).toBeInTheDocument()
    // 기록은 푼 순간 그대로
    expect(localStorage.getItem('best:duplex:lvl0:moves')).toBe('1')
    advance(DUPLEX_DELAY - 1)
    expect(screen.queryByTestId('duplex-win')).toBeNull()
    advance(1)
    expect(screen.getByTestId('duplex-win')).toBeInTheDocument()
    expect(screen.getByTestId('result-strip')).toBeInTheDocument()
    expect(screen.queryByTestId('duplex-dpad')).toBeNull()
  })

  it('지연 중 다시 하기(R)면 예약을 버린다 — 새 판 위에 지난 결과 창이 뜨지 않는다', () => {
    render(<GameDuplex storageKey="best:duplex" />)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    advance(400)
    fireEvent.keyDown(window, { key: 'r' })
    advance(DUPLEX_DELAY * 2)
    expect(screen.queryByTestId('duplex-win')).toBeNull()
    expect(screen.getByTestId('duplex-board')).not.toHaveAttribute('data-end')
  })

  it('결과 창이 뜬 직후의 누름은 삼키고, RESULT_ARM_MS 뒤엔 Replay가 듣는다', () => {
    render(<GameDuplex storageKey="best:duplex" />)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    advance(DUPLEX_DELAY)
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }))
    expect(screen.getByTestId('duplex-win')).toBeInTheDocument()
    advance(RESULT_ARM_MS)
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }))
    expect(screen.queryByTestId('duplex-win')).toBeNull()
  })
})

describe('Sliding Puzzle 끝 장면 → 결과 창(카드 827)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    // 난수가 늘 0.99면 섞기의 빈칸이 아래 두 줄을 8칸 고리로 25바퀴 돈다 → 같은 방향 3바퀴(24수)면 풀린다
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    // jsdom엔 ResizeObserver가 없다(타일 칸 재기) — 이 시험은 칸 크기를 보지 않는다
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  const solve = () => {
    const loop = ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowUp']
    for (let k = 0; k < 3; k++) for (const key of loop) fireEvent.keyDown(window, { key })
  }

  it('다 맞춘 순간엔 완성 판(물결), RESULT_DELAY_MS 뒤 결과 창 — 이동 수·최고 기록은 그 순간 그대로', () => {
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    solve()
    expect(screen.getByTestId('sliding-board')).toHaveAttribute('data-end')
    expect(screen.getByTestId('moves')).toHaveTextContent('24')
    expect(localStorage.getItem('best:sliding-puzzle')).toBe('24')
    expect(screen.queryByTestId('you-win')).toBeNull()
    advance(SLIDING_DELAY)
    expect(screen.getByTestId('you-win')).toHaveTextContent('24')
  })

  it('지연 중 New Game이면 예약을 버린다', () => {
    render(<GameSliding storageKey="best:sliding-puzzle" />)
    solve()
    advance(300)
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    advance(SLIDING_DELAY * 2)
    expect(screen.queryByTestId('you-win')).toBeNull()
  })
})

describe('Morse Relay 전신 키 자리(카드 824)', () => {
  beforeEach(() => localStorage.clear())

  it('머리 줄은 한 줄·고정 높이(점수·WPM·최고만), 목숨·콤보는 판 안 HUD 줄 — 자릿수·콤보가 바뀌어도 판을 밀지 않는다', () => {
    render(<GameMorseRelay storageKey="best:morse-relay" />)
    expect(screen.getByTestId('game-shell-header')).toHaveClass('flex-nowrap')
    const hud = screen.getByTestId('morse-hud')
    expect(screen.getByTestId('morse-relay-board')).toContainElement(hud)
    expect(hud).toContainElement(screen.getByTestId('lives'))
    expect(screen.getByTestId('game-shell-stats')).not.toContainElement(screen.getByTestId('lives'))
  })

  it('콤보 0이어도 배지 자리는 남고(보이지 않음·읽지 않음), 콤보 testid는 없다', () => {
    render(<GameMorseRelay storageKey="best:morse-relay" />)
    expect(screen.queryByTestId('combo')).toBeNull()
    const lives = screen.getByTestId('lives')
    const slot = lives.nextElementSibling as HTMLElement
    expect(slot).toHaveClass('invisible')
    expect(slot).toHaveAttribute('aria-hidden', 'true')
  })

  it('모든 글자 칸이 입력 줄 자리를 가진다 — 지금 글자가 어느 줄이든 줄 높이가 같다', () => {
    render(<GameMorseRelay storageKey="best:morse-relay" />)
    const letters = screen.getAllByTestId('target-letter')
    for (const l of letters) expect(l.parentElement!.children.length).toBe(3)
    expect(screen.getAllByTestId('entered-pattern')).toHaveLength(1)
    expect(screen.getByTestId('target-word').className).toMatch(/min-h-\[178px\]/)
  })
})
