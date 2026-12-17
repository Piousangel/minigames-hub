import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, createEvent, fireEvent, render, screen, within } from '@testing-library/react'
import { GameSkew } from './GameSkew'
import { HEIGHT, MOVES_START, WIDTH, type GameState, type Rng } from '@/lib/games/skew/engine'
import { loadStats } from '@/lib/gameStats'

// Every tilt plays a sound, so the sound hook is the one thing a tilt still does after the game has
// unmounted (its state updates go nowhere). Spying on it lets a test see a leaked key listener.
const play = vi.hoisted(() => vi.fn())
vi.mock('@/lib/sound/useGameSound', () => ({
  useGameSound: () => ({ play, muted: false, toggleMuted: () => {} }),
}))
vi.mock('@/lib/hit', async (importOriginal) => ({ ...(await importOriginal<object>()), sendHit: vi.fn() }))

// A test can hand the next New Game a fixed board (used once); otherwise the real engine deals one.
const nextBoard = vi.hoisted(() => ({ state: null as unknown }))
vi.mock('@/lib/games/skew/engine', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/games/skew/engine')>()
  return {
    ...actual,
    createGame: (rng: Rng) => {
      const s = nextBoard.state as GameState | null
      nextBoard.state = null
      return s ?? actual.createGame(rng)
    },
  }
})

const STORAGE_KEY = 'best:skew'

/** Reduced motion makes a tilt resolve synchronously (no SHEAR/SPAWN sleeps), so key presses can follow each other. */
function reduceMotion() {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: true,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  )
}

const moves = () => Number(screen.getByTestId('moves').textContent)

/** Fires keydown on `target` and reports whether the game called preventDefault. */
function press(target: Element, key: string, init: KeyboardEventInit = {}): boolean {
  const ev = createEvent.keyDown(target, { key, ...init })
  fireEvent(target, ev)
  return ev.defaultPrevented
}

// #708: the key handler sat only on the board div (tabIndex 0, no autofocus), so ←/→ and A/D did
// nothing until the player clicked the board.
describe('GameSkew keyboard', () => {
  beforeEach(() => {
    localStorage.clear()
    play.mockClear()
    reduceMotion()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('←/→ and A/D tilt right after load, with focus still on the page (no board click)', () => {
    render(<GameSkew storageKey={STORAGE_KEY} />)
    expect(document.activeElement).toBe(document.body)
    expect(moves()).toBe(MOVES_START)

    press(document.body, 'ArrowLeft')
    expect(moves()).toBe(MOVES_START - 1)
    press(document.body, 'ArrowRight')
    press(document.body, 'a')
    press(document.body, 'D')
    expect(moves()).toBe(MOVES_START - 4)
  })

  it('outside the game area the scroll key keeps its default; on the board it is prevented', () => {
    render(<GameSkew storageKey={STORAGE_KEY} />)
    expect(press(document.body, 'ArrowLeft')).toBe(false)
    expect(moves()).toBe(MOVES_START - 1)

    const board = screen.getByRole('group', { name: 'Skew board' })
    board.focus()
    expect(press(board, 'ArrowRight')).toBe(true)
    expect(moves()).toBe(MOVES_START - 2) // one tilt per press, not one from the board and one from the page
  })

  it('does not take keys from a text field or a button', () => {
    render(
      <>
        <input aria-label="Your name" />
        <GameSkew storageKey={STORAGE_KEY} />
      </>,
    )
    const input = screen.getByRole('textbox', { name: 'Your name' })
    input.focus()
    expect(press(input, 'ArrowLeft')).toBe(false)
    expect(press(input, 'a')).toBe(false)

    const tiltLeft = screen.getByRole('button', { name: 'Tilt left' })
    tiltLeft.focus()
    expect(press(tiltLeft, 'ArrowRight')).toBe(false)
    expect(press(tiltLeft, 'd')).toBe(false)

    expect(moves()).toBe(MOVES_START)
  })

  it('leaves browser shortcuts alone (Alt+← is Back)', () => {
    render(<GameSkew storageKey={STORAGE_KEY} />)
    expect(press(document.body, 'ArrowLeft', { altKey: true })).toBe(false)
    press(document.body, 'ArrowRight', { metaKey: true })
    press(document.body, 'a', { ctrlKey: true })
    expect(moves()).toBe(MOVES_START)
  })

  // #720: the window listener let the OS key repeat through, so holding a key burned one move per
  // repeat from anywhere on the page. A held key tilts once.
  it('holding a key down tilts once, not once per auto-repeat', () => {
    render(<GameSkew storageKey={STORAGE_KEY} />)
    press(document.body, 'ArrowLeft')
    press(document.body, 'ArrowLeft', { repeat: true })
    press(document.body, 'ArrowLeft', { repeat: true })
    press(document.body, 'd', { repeat: true })
    expect(moves()).toBe(MOVES_START - 1)

    // On the board a held arrow still must not scroll the page.
    const board = screen.getByRole('group', { name: 'Skew board' })
    board.focus()
    expect(press(board, 'ArrowRight', { repeat: true })).toBe(true)
    expect(moves()).toBe(MOVES_START - 1)
  })

  // #720: deleting the window listener's cleanup kept every test green.
  it('stops listening to the page once the game unmounts', () => {
    const { unmount } = render(<GameSkew storageKey={STORAGE_KEY} />)
    press(document.body, 'ArrowLeft')
    expect(play).toHaveBeenCalledTimes(1)

    unmount()
    play.mockClear()
    press(document.body, 'ArrowLeft')
    press(document.body, 'd')
    expect(play).not.toHaveBeenCalled()
  })

  // #720: keepFocus had no test. A primary mouse press must not move focus onto a tilt button (keys
  // aimed at a button are left to it, so the arrows would stop tilting); other buttons are left alone.
  it('a primary mouse press on a tilt button keeps focus off it; right/middle presses are left alone', () => {
    render(<GameSkew storageKey={STORAGE_KEY} />)
    for (const name of ['Tilt left', 'Tilt right']) {
      const btn = screen.getByRole('button', { name })
      const primary = createEvent.mouseDown(btn, { button: 0 })
      fireEvent(btn, primary)
      expect(primary.defaultPrevented).toBe(true)
      for (const button of [1, 2]) {
        const other = createEvent.mouseDown(btn, { button })
        fireEvent(btn, other)
        expect(other.defaultPrevented).toBe(false)
      }
    }
  })
})

// #720: New Game pressed while a tilt was still animating let that old tilt finish onto the new
// board — Moves went back to 29 on a fresh round (mouse alone reproduced it).
describe('GameSkew New Game during a tilt animation', () => {
  beforeEach(() => {
    localStorage.clear()
    play.mockClear()
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("the old round's tilt does not land on the new board, and the new round is not left blocked", async () => {
    render(<GameSkew storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Tilt left' }))
    expect(moves()).toBe(MOVES_START - 1) // mid-animation: the sheared board is showing

    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    expect(moves()).toBe(MOVES_START)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(moves()).toBe(MOVES_START)
    expect(play).not.toHaveBeenCalled() // nor its sound

    fireEvent.click(screen.getByRole('button', { name: 'Tilt right' }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(moves()).toBe(MOVES_START - 1)
    expect(play).toHaveBeenCalledTimes(1)
  })

  // The round's result is already on screen once the final tilt resolves; pressing New Game during
  // the short spawn animation after it must not lose that round's best or its play count.
  it('New Game right after the final move still saves that round', async () => {
    nextBoard.state = {
      grid: Array.from({ length: HEIGHT }, () => new Array<number>(WIDTH).fill(0)), // one color: the tilt must clear
      score: 0,
      movesLeft: 1,
      comboStreak: 0,
      bestCombo: 0,
      over: false,
    } satisfies GameState
    render(<GameSkew storageKey={STORAGE_KEY} />)
    expect(moves()).toBe(1)

    // Step past the shear until the resolved score is on screen; the spawn animation is still running then.
    const shownScore = () => Number(/Final score: (\d+)/.exec(screen.queryByText(/Final score/)?.textContent ?? '')?.[1] ?? 0)
    fireEvent.click(screen.getByRole('button', { name: 'Tilt left' }))
    for (let i = 0; i < 50 && shownScore() === 0; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10)
      })
    }
    const finalScore = shownScore()
    expect(finalScore).toBeGreaterThan(0)

    // The header's New Game reads 'Play again' once the round is over.
    fireEvent.click(within(screen.getByTestId('game-shell-header')).getByRole('button', { name: 'Play again' }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(localStorage.getItem(STORAGE_KEY)).toBe(String(finalScore))
    expect(loadStats('skew').plays).toBe(1)
    expect(moves()).toBe(MOVES_START)
    expect(screen.queryByText(/Final score/)).not.toBeInTheDocument()
  })

  // The old tilt's spawn animation ending after New Game must not release the lock of a tilt already
  // running on the new round, or a key pressed then would start a second tilt on top of it.
  it("an old round's tilt finishing late does not unlock a tilt running on the new round", async () => {
    const oneColor = (): GameState => ({
      grid: Array.from({ length: HEIGHT }, () => new Array<number>(WIDTH).fill(0)), // every tilt clears → spawn animation
      score: 0,
      movesLeft: MOVES_START,
      comboStreak: 0,
      bestCombo: 0,
      over: false,
    })
    const score = () => Number(screen.getByTestId('score').textContent)
    nextBoard.state = oneColor()
    render(<GameSkew storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Tilt left' }))
    for (let i = 0; i < 50 && score() === 0; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10)
      })
    }
    expect(score()).toBeGreaterThan(0) // old tilt resolved, its spawn animation (160ms) has just started

    nextBoard.state = oneColor()
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    fireEvent.click(screen.getByRole('button', { name: 'Tilt right' }))
    expect(moves()).toBe(MOVES_START - 1)
    // 200ms on: the old tilt's spawn wait is over, the new tilt (130ms shear + 160ms spawn) is still running.
    for (let i = 0; i < 20; i++) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(10)
      })
    }
    press(document.body, 'ArrowLeft')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(moves()).toBe(MOVES_START - 1)
  })
})
