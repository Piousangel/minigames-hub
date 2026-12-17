import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createEvent, fireEvent, render, screen } from '@testing-library/react'
import { GameSkew } from './GameSkew'
import { MOVES_START } from '@/lib/games/skew/engine'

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
})
