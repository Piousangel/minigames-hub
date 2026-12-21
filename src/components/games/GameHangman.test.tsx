import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MAX_MISSES, WORDS, newGame } from '@/lib/games/hangman/engine'
import { HEAD_CIRCUMFERENCE, RESULT_BEAT_MS } from '@/lib/games/hangman/garden'
import { gamePages } from '@/lib/games/registry'

const reducedState = vi.hoisted(() => ({ value: false }))

vi.mock('@/lib/useReducedMotion', () => ({
  useReducedMotion: () => ({
    reduced: reducedState.value,
    reducedRef: { current: reducedState.value },
  }),
}))

import { GameHangman } from './GameHangman'

const STORAGE_KEY = 'best:hangman'

function mockMatchMedia(reduced: boolean) {
  reducedState.value = reduced
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn((query: string) => ({
      matches: reduced && query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

describe('GameHangman board animation', () => {
  beforeEach(() => {
    localStorage.clear()
    mockMatchMedia(false)
    vi.spyOn(Math, 'random').mockReturnValue(0)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('a wrong guess shakes the board without remounting drawn parts or revealed letters', () => {
    const word = newGame(() => 0).word
    const hitLetter = word[0]
    const missLetters = 'abcdefghijklmnopqrstuvwxyz'.split('').filter((l) => !word.includes(l))

    render(<GameHangman storageKey={STORAGE_KEY} />)

    fireEvent.click(screen.getByTestId(`hangman-key-${hitLetter}`))
    fireEvent.click(screen.getByTestId(`hangman-key-${missLetters[0]}`))

    const board = screen.getByTestId('hangman-board')
    const revealed = screen.getByTestId('hangman-word').querySelector('.hm-slot-reveal')
    const head = screen.getByTestId('hangman-figure').querySelector('.hm-part')
    expect(revealed).not.toBeNull()
    expect(head).not.toBeNull()

    fireEvent.click(screen.getByTestId(`hangman-key-${missLetters[1]}`))

    // Same DOM nodes → their entry animations do not replay.
    expect(screen.getByTestId('hangman-board')).toBe(board)
    expect(screen.getByTestId('hangman-word').querySelector('.hm-slot-reveal')).toBe(revealed)
    expect(screen.getByTestId('hangman-figure').querySelector('.hm-part')).toBe(head)
    expect(screen.getByTestId('hangman-figure').querySelectorAll('.hm-part')).toHaveLength(2)
    // The shake still fires on the miss.
    expect(board.classList.contains('anim-shake')).toBe(true)
  })
})

// 카드 751 판정: 판 도중 New Game은 승리도 패배도 아니다(연속 유지). 가이드가 없고 FAQ가 이 경우를 말하지 않아,
// 같은 { wins, streak } 기록을 쓰는 Word Guess(연습 판 New Game)·Ticker와 같은 처리로 두고 FAQ에 적었다.
// 이 동작을 바꾸면 registry hangman FAQ 'Does it save my streak?'도 함께 고친다.
describe('GameHangman streak and New Game mid-round (카드 751 + UX #8)', () => {
  beforeEach(() => {
    localStorage.clear()
    mockMatchMedia(false)
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0) // 새 판마다 같은 단어
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const stored = () =>
    JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as { wins: number; streak: number } | null
  const misses = () => {
    const word = newGame(() => 0).word
    return 'abcdefghijklmnopqrstuvwxyz'.split('').filter((l) => !word.includes(l))
  }

  it('New Game mid-round asks for 2-tap confirmation and confirming counts neither a win nor a loss', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ wins: 3, streak: 3 }))
    render(<GameHangman storageKey={STORAGE_KEY} />)
    const firstMiss = misses()[0]
    fireEvent.click(screen.getByTestId(`hangman-key-${firstMiss}`))

    // 1st tap: opens confirmation, does not wipe progress
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    expect(screen.getByTestId('hangman-reset-confirm')).toBeInTheDocument()
    expect(screen.getByTestId(`hangman-key-${firstMiss}`)).toBeDisabled()

    // Cancel keeps the round intact
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByTestId('hangman-reset-confirm')).not.toBeInTheDocument()
    expect(screen.getByTestId(`hangman-key-${firstMiss}`)).toBeDisabled()

    // Confirm resets board while preserving streak and recording no win/loss
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(screen.queryByTestId('hangman-reset-confirm')).not.toBeInTheDocument()
    expect(screen.getByTestId(`hangman-key-${firstMiss}`)).not.toBeDisabled()
    expect(stored()).toEqual({ wins: 3, streak: 3 })
    expect(localStorage.getItem('stats:hangman')).toBeNull()
  })

  it('a word lost to the sixth wrong letter resets the streak to zero and opens lose overlay after beat', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ wins: 3, streak: 3 }))
    render(<GameHangman storageKey={STORAGE_KEY} />)
    for (const l of misses().slice(0, 6)) fireEvent.click(screen.getByTestId(`hangman-key-${l}`))

    // Storage is updated immediately even before the beat ends
    expect(stored()).toEqual({ wins: 3, streak: 0 })
    act(() => {
      vi.advanceTimersByTime(RESULT_BEAT_MS)
    })
    expect(screen.getByTestId('hangman-lose')).toBeInTheDocument()
  })

  it('the FAQ states the same rule', () => {
    const faq = gamePages
      .find((g) => g.slug === 'hangman')!
      .faq.find((f) => f.q === 'Does it save my streak?')!.a
    expect(faq).toMatch(/a word lost to the sixth wrong letter resets it to zero/)
    expect(faq).toMatch(
      /New Game before a word is finished ends that round without counting it as a win or a loss/,
    )
  })
})

describe('GameHangman garden remaster (Ha · Hb · Hc)', () => {
  beforeEach(() => {
    localStorage.clear()
    mockMatchMedia(false)
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('head circle uses full circumference strokeDasharray (>= 113.1) and no inline strokeDashoffset', () => {
    const word = newGame(() => 0).word
    const missLetters = 'abcdefghijklmnopqrstuvwxyz'.split('').filter((l) => !word.includes(l))

    render(<GameHangman storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByTestId(`hangman-key-${missLetters[0]}`))

    const headGroup = screen.getByTestId('hangman-figure').querySelector('.hm-part') as HTMLElement
    expect(headGroup).not.toBeNull()
    const dashArray = parseFloat(headGroup.style.strokeDasharray)
    expect(dashArray).toBeGreaterThanOrEqual(HEAD_CIRCUMFERENCE)
    expect(dashArray).toBeGreaterThanOrEqual(113.1)
    // Inline strokeDashoffset must NOT be set so reduced-motion CSS can keep all parts visible
    expect(headGroup.style.strokeDashoffset).toBe('')
  })

  it('prefers-reduced-motion keeps all 6 body parts visible on 6 misses, skips shake/+1 float, and shows overlay immediately', () => {
    mockMatchMedia(true)
    const word = newGame(() => 0).word
    const distinct = [...new Set(word.split(''))]
    const missLetters = 'abcdefghijklmnopqrstuvwxyz'.split('').filter((l) => !word.includes(l))

    // 1) 6 wrong guesses under reduced motion: all 6 SVG parts mount visibly with strokeDashoffset 0 and opacity 1
    const first = render(<GameHangman storageKey={STORAGE_KEY} />)
    for (const ch of missLetters.slice(0, MAX_MISSES)) {
      fireEvent.click(screen.getByTestId(`hangman-key-${ch}`))
    }
    expect(screen.getByTestId('hangman-board').classList.contains('anim-shake')).toBe(false)
    const parts = screen.getByTestId('hangman-figure').querySelectorAll<SVGGElement>('.hm-part')
    expect(parts).toHaveLength(MAX_MISSES)
    for (const part of parts) {
      const cs = getComputedStyle(part)
      expect(part).toBeVisible()
      expect(['0', '0px']).toContain(cs.strokeDashoffset)
      expect(cs.opacity).toBe('1')
      expect(cs.animationName).toBe('none')
    }
    expect(screen.getByTestId('hangman-lose')).toBeInTheDocument()
    first.unmount()

    // 2) Win under reduced motion: neutral win title immediately, no +1 float, storage contract preserved
    localStorage.clear()
    const { container } = render(<GameHangman storageKey={STORAGE_KEY} />)
    for (const ch of distinct) fireEvent.click(screen.getByTestId(`hangman-key-${ch}`))

    const winOverlay = screen.getByTestId('hangman-win')
    expect(winOverlay).toBeInTheDocument()
    expect(winOverlay).toHaveTextContent('You solved it!')
    expect(winOverlay).not.toHaveTextContent('You saved him!')
    expect(container.querySelectorAll('.anim-float')).toHaveLength(0)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')).toEqual({ wins: 1, streak: 1 })
    const gameKeys = Object.keys(localStorage)
      .filter((k) => k !== 'vid')
      .sort()
    expect(gameKeys).toEqual(['best:hangman', 'stats:hangman'])
  })

  it('dual-encodes hit and miss keys without line-through, updates 6 life pips, and populates wrong-letter tray cleanly', () => {
    const word = newGame(() => 0).word
    const hitLetter = word[0]
    const missLetters = 'abcdefghijklmnopqrstuvwxyz'.split('').filter((l) => !word.includes(l))

    render(<GameHangman storageKey={STORAGE_KEY} />)
    expect(screen.getByTestId('hangman-lives').querySelectorAll('[data-pip]')).toHaveLength(
      MAX_MISSES,
    )

    fireEvent.click(screen.getByTestId(`hangman-key-${hitLetter}`))
    const hitBtn = screen.getByTestId(`hangman-key-${hitLetter}`)
    expect(hitBtn).toHaveAttribute('data-state', 'hit')
    expect(hitBtn).toHaveAttribute('aria-label', `Guess ${hitLetter.toUpperCase()}, in word`)
    expect(hitBtn.querySelector('[data-key-cue="hit"]')).not.toBeNull()

    fireEvent.click(screen.getByTestId(`hangman-key-${missLetters[0]}`))
    const missBtn = screen.getByTestId(`hangman-key-${missLetters[0]}`)
    expect(missBtn).toHaveAttribute('data-state', 'miss')
    expect(missBtn).toHaveAttribute('aria-label', `Guess ${missLetters[0].toUpperCase()}, not in word`)
    expect(missBtn.querySelector('[data-key-cue="miss"]')).not.toBeNull()
    // No line-through obstructing letter strokes (J/Q/K/X/Z)
    expect(missBtn.innerHTML).not.toContain('line-through')

    const missTray = screen.getByTestId('hangman-misses')
    expect(missTray).toHaveTextContent(missLetters[0].toUpperCase())
    const missChip = screen.getByTestId(`hangman-miss-chip-${missLetters[0]}`)
    expect(missChip.className).not.toContain('line-through')
    expect(missChip.querySelector('[data-miss-cue="miss"]')).not.toBeNull()
  })

  it('keeps 9-letter words (CHOCOLATE) in a single non-wrapping row with generous desktop tile width', () => {
    const chocIdx = WORDS.findIndex((w) => w.word === 'chocolate')
    expect(chocIdx).toBeGreaterThanOrEqual(0)
    vi.spyOn(Math, 'random').mockReturnValue((chocIdx + 0.01) / WORDS.length)

    const { container } = render(<GameHangman storageKey={STORAGE_KEY} />)
    const wordRow = screen.getByTestId('hangman-word')
    expect(wordRow.className).toContain('flex-nowrap')
    expect(wordRow.className).not.toContain('flex-wrap')
    expect(wordRow.children).toHaveLength(9)
    expect(parseFloat((wordRow.children[0] as HTMLElement).style.maxWidth)).toBeGreaterThanOrEqual(44)
    expect(container.querySelector('.md\\:max-w-\\[480px\\]')).not.toBeNull()
  })

  it('differentiates win vs lose modals emotionally, shows updated Wins/Streak, and fixes lose hint copy', () => {
    const { word, category } = newGame(() => 0)
    const distinct = [...new Set(word.split(''))]
    const missLetters = 'abcdefghijklmnopqrstuvwxyz'.split('').filter((l) => !word.includes(l))

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ wins: 2, streak: 2 }))
    const winRender = render(<GameHangman storageKey={STORAGE_KEY} />)
    for (const ch of distinct) fireEvent.click(screen.getByTestId(`hangman-key-${ch}`))
    act(() => {
      vi.advanceTimersByTime(RESULT_BEAT_MS)
    })
    expect(screen.getByTestId('hangman-outcome-badge')).toHaveAttribute('data-outcome', 'win')
    expect(screen.getByTestId('hangman-result-wins')).toHaveTextContent('Wins3')
    expect(screen.getByTestId('hangman-result-streak')).toHaveTextContent('Streak3')
    winRender.unmount()

    const loseRender = render(<GameHangman storageKey={STORAGE_KEY} />)
    for (const ch of missLetters.slice(0, MAX_MISSES)) {
      fireEvent.click(screen.getByTestId(`hangman-key-${ch}`))
    }
    act(() => {
      vi.advanceTimersByTime(RESULT_BEAT_MS)
    })
    expect(screen.getByTestId('hangman-outcome-badge')).toHaveAttribute('data-outcome', 'lose')
    expect(screen.getByTestId('hangman-result-wins')).toHaveTextContent('Wins3')
    expect(screen.getByTestId('hangman-result-streak')).toHaveTextContent('Streak0')
    const goal = screen.getByTestId('hangman-next-goal')
    expect(goal).toHaveTextContent('use the clue badge on your next word')
    expect(goal).not.toHaveTextContent(`use the ${category} hint`)
    loseRender.unmount()
  })

  it('supports View board / Show result review toggle and Escape key after win', () => {
    const word = newGame(() => 0).word
    const distinct = [...new Set(word.split(''))]

    render(<GameHangman storageKey={STORAGE_KEY} />)
    for (const ch of distinct) fireEvent.keyDown(window, { key: ch })

    // Overlay waits for appreciation beat under normal motion
    expect(screen.queryByTestId('hangman-win')).not.toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(RESULT_BEAT_MS)
    })

    const overlay = screen.getByTestId('hangman-win')
    expect(overlay).toBeVisible()
    expect(screen.getByTestId('hangman-answer-chip')).toHaveTextContent(word.toUpperCase())
    expect(screen.getByTestId('hangman-result-summary')).toBeInTheDocument()
    expect(screen.getByTestId('hangman-next-goal')).toBeInTheDocument()

    // Click View board → hides overlay, shows reopen bar
    fireEvent.click(screen.getByTestId('hangman-view-board'))
    expect(screen.getByTestId('hangman-reopen-bar')).toBeInTheDocument()
    expect(overlay.closest('[hidden]')).not.toBeNull()

    // Click Show result → restores overlay
    fireEvent.click(screen.getByTestId('hangman-show-result'))
    expect(screen.queryByTestId('hangman-reopen-bar')).not.toBeInTheDocument()
    expect(overlay.closest('[hidden]')).toBeNull()

    // Escape key also peeks at board
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.getByTestId('hangman-reopen-bar')).toBeInTheDocument()
  })
})
