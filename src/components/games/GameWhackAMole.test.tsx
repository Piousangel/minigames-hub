import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { GameWhackAMole } from './GameWhackAMole'

const STORAGE_KEY = 'best:whack-a-mole'

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })

const holes = () => screen.getAllByTestId('whack-hole')
const isUp = (i: number) => holes()[i].getAttribute('aria-label') === 'Mole up — whack it'
const statValue = (label: string) =>
  screen.getByText(label).parentElement!.textContent!.replace(label, '').trim()

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

function mockMatchMedia(reduced: boolean) {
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

function installFakeAudioContext() {
  let createdCount = 0
  const closeSpy = vi.fn(() => Promise.resolve())
  const resumeSpy = vi.fn(() => Promise.resolve())
  const suspendSpy = vi.fn(() => Promise.resolve())

  class FakeAudioContext {
    constructor() {
      createdCount += 1
    }
    state: AudioContextState = 'running'
    currentTime = 10
    destination = {} as AudioDestinationNode
    createGain() {
      return {
        gain: {
          value: 1,
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn().mockReturnThis(),
      }
    }
    createOscillator() {
      return {
        type: 'square',
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn().mockReturnThis(),
        start: vi.fn(),
        stop: vi.fn(),
      }
    }
    resume = resumeSpy
    suspend = suspendSpy
    close = closeSpy
  }

  Object.defineProperty(window, 'AudioContext', {
    writable: true,
    configurable: true,
    value: FakeAudioContext,
  })

  return {
    get createdCount() {
      return createdCount
    },
    closeSpy,
    resumeSpy,
    suspendSpy,
  }
}

/** Runs until hole 0 is up (Math.random is pinned to 0, so hole 0 is always the first pick). */
function untilHole0Up() {
  for (let i = 0; i < 40 && !isUp(0); i++) advance(80)
  expect(isUp(0)).toBe(true)
}

/** True if hole 0 goes down at least once in the next `ms`. */
function hole0GoesDown(ms: number): boolean {
  for (let t = 0; t < ms; t += 80) {
    advance(80)
    if (!isUp(0)) return true
  }
  return false
}

describe('GameWhackAMole baseline & garden remaster (Ha · Hb · Hc)', () => {
  let audioSpies: ReturnType<typeof installFakeAudioContext>

  beforeEach(() => {
    localStorage.clear()
    mockMatchMedia(false)
    vi.useFakeTimers({
      toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'performance', 'Date'],
    })
    vi.spyOn(Math, 'random').mockReturnValue(0)
    audioSpies = installFakeAudioContext()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    setHidden(false)
  })

  it('renders 9 direct-clickable holes without PlayZone or hamster emoji, fixed-height HUD strip, dashed disabled Restart, and device-aligned hints', () => {
    const { container } = render(<GameWhackAMole storageKey={STORAGE_KEY} />)

    expect(screen.getByTestId('whack-board')).toBeInTheDocument()
    expect(holes()).toHaveLength(9)
    expect(container.querySelector('[data-play-zone]')).toBeNull()
    expect(container.textContent).not.toContain('🐹')
    expect(screen.getAllByRole('button', { name: 'Start' })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Restart' })).toBeDisabled()
    expect(screen.getByTestId('whack-hud-strip').className).toContain('h-14')

    // Mobile hint uses Tap without keyboard; desktop hint uses Click + Space without Tap
    const mobileHint = screen.getByTestId('whack-hint-mobile')
    const desktopHint = screen.getByTestId('whack-hint-desktop')
    expect(mobileHint.className).toContain('sm:hidden')
    expect(desktopHint.className).toContain('hidden sm:inline')
    expect(mobileHint.textContent).toMatch(/Tap Start/)
    expect(mobileHint.textContent).not.toMatch(/Space|1–9|Click/i)
    expect(desktopHint.textContent).toMatch(/Click Start.*Space/)
    expect(desktopHint.textContent).not.toMatch(/\btap\b/i)

    // Scoped CSS separates disabled Restart with dashed border
    const styleText = container.querySelector('style')?.textContent ?? ''
    expect(styleText).toContain('border-style: dashed;')
  })

  it('supports direct onClick and onPointerDown across all 9 holes without double-firing or Score HUD float escape', () => {
    const { container } = render(<GameWhackAMole storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByTestId('whack-start'))
    expect(screen.getByTestId('whack-hud-strip').className).toContain('h-14')
    expect(screen.getByTestId('whack-hint-desktop').textContent).toMatch(/Click or press 1–9/)

    // Direct onClick on active mole — zero HUD .anim-float even in normal motion (hole badge handles +1)
    untilHole0Up()
    fireEvent.click(holes()[0])
    expect(screen.getByTestId('score')).toHaveTextContent('1')
    expect(isUp(0)).toBe(false)
    expect(container.querySelectorAll('.anim-float')).toHaveLength(0)
    expect(screen.getByTestId('whack-feedback-badge')).toHaveTextContent('+1')

    // PointerDown followed by compat click (even after >450ms long press) must only count as ONE miss
    fireEvent.pointerDown(holes()[8], { button: 0 })
    advance(1200)
    fireEvent.pointerUp(holes()[8], { button: 0 })
    fireEvent.click(holes()[8], { detail: 1 })
    expect(statValue('Misses')).toBe('1')
    expect(Number(statValue('Time'))).toBeGreaterThanOrEqual(27)
    expect(Number(statValue('Time'))).toBeLessThanOrEqual(28)

    // Pointer click (detail > 0) blurs the hole button so focus is never trapped on a hole
    holes()[7].focus()
    expect(document.activeElement).toBe(holes()[7])
    fireEvent.click(holes()[7], { detail: 1 })
    expect(document.activeElement).not.toBe(holes()[7])

    // Every remaining hole button responds to direct click
    for (let i = 1; i <= 6; i++) {
      const beforeMiss = Number(statValue('Misses'))
      const beforeScore = Number(screen.getByTestId('score').textContent)
      fireEvent.click(holes()[i])
      const afterMiss = Number(statValue('Misses'))
      const afterScore = Number(screen.getByTestId('score').textContent)
      expect(afterMiss + afterScore).toBe(beforeMiss + beforeScore + 1)
    }
  })

  it('blurs focused hole on paused/over and allows Space on focused hole to resume or restart without breaking external button/link guards', () => {
    render(<GameWhackAMole storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByTestId('whack-start'))

    // Play a beat so timeLeft < ROUND_MS, focus a hole as if played via keyboard/pointer, then pause
    untilHole0Up()
    fireEvent.click(holes()[0])
    holes()[0].focus()
    expect(document.activeElement).toBe(holes()[0])
    setHidden(true)
    expect(screen.getByTestId('whack-card')).toHaveAttribute('data-phase', 'paused')
    expect(document.activeElement).not.toBe(holes()[0])

    // Even when a hole is explicitly focused while paused, Space resumes cleanly
    setHidden(false)
    holes()[0].focus()
    fireEvent.keyDown(holes()[0], { key: ' ', code: 'Space' })
    expect(screen.getByTestId('whack-card')).toHaveAttribute('data-phase', 'running')

    // Focus a hole during play, then let round finish → auto-blurs hole on over
    holes()[0].focus()
    advance(31_000)
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(document.activeElement).not.toBe(holes()[0])

    // Even when a hole is explicitly focused while over, Space restarts cleanly
    holes()[0].focus()
    fireEvent.keyDown(holes()[0], { key: ' ', code: 'Space' })
    expect(screen.getByTestId('whack-card')).toHaveAttribute('data-phase', 'running')
    expect(screen.getByTestId('score')).toHaveTextContent('0')
  })

  it('enforces UX #8 2-tap Restart confirmation mid-round and Escape/Cancel dismissal without stranding moles', () => {
    render(<GameWhackAMole storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByTestId('whack-start'))
    untilHole0Up()
    fireEvent.click(holes()[0])
    expect(screen.getByTestId('score')).toHaveTextContent('1')
    advance(3000)
    expect(Number(statValue('Time'))).toBeLessThan(28)

    // 1st tap on Restart opens confirmation without wiping progress
    fireEvent.click(screen.getByRole('button', { name: 'Restart' }))
    expect(screen.getByTestId('whack-reset-confirm')).toBeInTheDocument()
    expect(screen.getByTestId('score')).toHaveTextContent('1')

    // Cancel preserves score and time
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByTestId('whack-reset-confirm')).not.toBeInTheDocument()
    expect(screen.getByTestId('score')).toHaveTextContent('1')

    // Escape closes confirmation bar
    fireEvent.click(screen.getByRole('button', { name: 'Restart' }))
    expect(screen.getByTestId('whack-reset-confirm')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('whack-reset-confirm')).not.toBeInTheDocument()
    expect(screen.getByTestId('score')).toHaveTextContent('1')

    // Wait for mole to pop, then confirm Restart → resets cleanly and mole does not stay stranded
    untilHole0Up()
    fireEvent.click(screen.getByRole('button', { name: 'Restart' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(screen.queryByTestId('whack-reset-confirm')).not.toBeInTheDocument()
    expect(screen.getByTestId('score')).toHaveTextContent('0')
    expect(statValue('Time')).toBe('30')
    expect(hole0GoesDown(4000)).toBe(true)
  })

  it('pausing (tab hidden) and resuming does not strand a mole that was up', () => {
    render(<GameWhackAMole storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByTestId('whack-start'))
    untilHole0Up()
    setHidden(true)
    advance(500)
    setHidden(false)
    const timeAtPause = Number(statValue('Time'))

    fireEvent.click(screen.getByRole('button', { name: 'Resume' }))
    expect(Number(statValue('Time'))).toBe(timeAtPause)
    expect(hole0GoesDown(4000)).toBe(true)
  })

  it('persists best:whack-a-mole and stats:whack-a-mole on round end, avoids duplicate Play again and stale press Start', () => {
    render(<GameWhackAMole storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByTestId('whack-start'))

    // Score 2 hits to also verify combo badge appears at streak >= 2
    untilHole0Up()
    fireEvent.click(holes()[0])
    untilHole0Up()
    fireEvent.click(holes()[0])
    expect(screen.getByTestId('score')).toHaveTextContent('2')
    expect(screen.getByTestId('whack-combo')).toHaveTextContent('×2')

    // Advance into Rush phase (last 10s)
    advance(21_000)
    expect(screen.getByTestId('whack-card')).toHaveAttribute('data-pace', 'rush')
    expect(screen.getByTestId('whack-phase-badge')).toHaveTextContent('RUSH!')

    // Finish round
    advance(12_000)
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.getByText('New best!')).toBeInTheDocument()
    const newBestCoaching = screen.getByTestId('whack-coaching').textContent ?? ''
    expect(newBestCoaching).toMatch(/First record set/i)
    expect(screen.getAllByRole('button', { name: 'Play again' })).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Restart' })).toBeDisabled()
    expect(screen.queryByText(/press Start/i)).not.toBeInTheDocument()

    // Exact storage contract (no extra keys)
    expect(localStorage.getItem(STORAGE_KEY)).toBe('2')
    expect(JSON.parse(localStorage.getItem('stats:whack-a-mole') ?? 'null')).toEqual({
      plays: 1,
      wins: 0,
    })
    const gameKeys = Object.keys(localStorage)
      .filter((k) => k !== 'vid')
      .sort()
    expect(gameKeys).toEqual(['best:whack-a-mole', 'stats:whack-a-mole'])

    // Play again resets round and restores Time's up with different coaching when not beating best
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    expect(screen.getByTestId('score')).toHaveTextContent('0')
    advance(31_000)
    expect(screen.getByText("Time's up!")).toBeInTheDocument()
    expect(screen.getByTestId('whack-coaching').textContent).not.toBe(newBestCoaching)
    expect(localStorage.getItem(STORAGE_KEY)).toBe('2')
  })

  it('supports global keyboard controls (Space start/resume/restart, 1-9 and Numpad1-9 whacks)', () => {
    render(<GameWhackAMole storageKey={STORAGE_KEY} />)

    // Space starts from idle
    fireEvent.keyDown(window, { key: ' ', code: 'Space' })
    expect(screen.getByTestId('whack-card')).toHaveAttribute('data-phase', 'running')

    // Key '1' whacks hole 0
    untilHole0Up()
    fireEvent.keyDown(window, { key: '1', code: 'Digit1' })
    expect(screen.getByTestId('score')).toHaveTextContent('1')

    // Numpad9 whacks hole 8 (miss)
    fireEvent.keyDown(window, { key: 'Unidentified', code: 'Numpad9' })
    expect(statValue('Misses')).toBe('1')

    // Pause via visibilitychange → Space resumes
    setHidden(true)
    expect(screen.getByTestId('whack-card')).toHaveAttribute('data-phase', 'paused')
    setHidden(false)
    fireEvent.keyDown(window, { key: ' ', code: 'Space' })
    expect(screen.getByTestId('whack-card')).toHaveAttribute('data-phase', 'running')

    // Finish round → Space restarts
    advance(31_000)
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: ' ', code: 'Space' })
    expect(screen.getByTestId('whack-card')).toHaveAttribute('data-phase', 'running')
    expect(screen.getByTestId('score')).toHaveTextContent('0')
  })

  it('guards global keyboard shortcuts against typing/interactive targets, IME composing, modifiers, defaultPrevented, and key repeat', () => {
    render(
      <div>
        <input data-testid="ext-input" />
        <textarea data-testid="ext-textarea" />
        <div data-testid="ext-editable" contentEditable suppressContentEditableWarning />
        <a href="#test" data-testid="ext-link">
          <span data-testid="ext-link-child">Link</span>
        </a>
        <button type="button" data-testid="ext-button">
          Other button
        </button>
        <div role="button" tabIndex={0} data-testid="ext-role-btn">
          Role button
        </div>
        <details>
          <summary data-testid="ext-summary">More</summary>
        </details>
        <GameWhackAMole storageKey={STORAGE_KEY} />
      </div>,
    )

    const card = screen.getByTestId('whack-card')
    const blockedTargets = [
      screen.getByTestId('ext-input'),
      screen.getByTestId('ext-textarea'),
      screen.getByTestId('ext-editable'),
      screen.getByTestId('ext-link'),
      screen.getByTestId('ext-link-child'),
      screen.getByTestId('ext-button'),
      screen.getByTestId('ext-role-btn'),
      screen.getByTestId('ext-summary'),
    ]

    for (const el of blockedTargets) {
      fireEvent.keyDown(el, { key: ' ' })
      fireEvent.keyDown(el, { key: 'Enter' })
      expect(card).toHaveAttribute('data-phase', 'idle')
    }

    fireEvent.keyDown(window, { key: ' ', isComposing: true })
    fireEvent.keyDown(window, { key: ' ', repeat: true })
    fireEvent.keyDown(window, { key: ' ', metaKey: true })
    fireEvent.keyDown(window, { key: ' ', ctrlKey: true })
    fireEvent.keyDown(window, { key: ' ', altKey: true })
    const prevented = new KeyboardEvent('keydown', { key: ' ', cancelable: true })
    prevented.preventDefault()
    window.dispatchEvent(prevented)
    expect(card).toHaveAttribute('data-phase', 'idle')

    // Start and verify number keys are guarded during running
    fireEvent.keyDown(window, { key: ' ' })
    expect(card).toHaveAttribute('data-phase', 'running')

    fireEvent.keyDown(window, { key: '9', repeat: true })
    fireEvent.keyDown(window, { key: '9', isComposing: true })
    fireEvent.keyDown(window, { key: '9', ctrlKey: true })
    fireEvent.keyDown(window, { key: '9', metaKey: true })
    fireEvent.keyDown(window, { key: '9', altKey: true })
    fireEvent.keyDown(screen.getByTestId('ext-input'), { key: '9' })
    fireEvent.keyDown(screen.getByTestId('ext-textarea'), { key: '9' })
    fireEvent.keyDown(screen.getByTestId('ext-editable'), { key: '9' })
    const preventedNum = new KeyboardEvent('keydown', { key: '9', cancelable: true })
    preventedNum.preventDefault()
    window.dispatchEvent(preventedNum)
    expect(statValue('Misses')).toBe('0')
  })

  it('has zero stuck .anim-float badges and zero display:none leaks under prefers-reduced-motion, and closes AudioContext on unmount', () => {
    mockMatchMedia(true)
    const { container, unmount } = render(<GameWhackAMole storageKey={STORAGE_KEY} />)

    fireEvent.click(screen.getByTestId('whack-start'))
    untilHole0Up()
    fireEvent.click(holes()[0])
    fireEvent.click(holes()[8])
    fireEvent.click(holes()[7])

    // Zero stuck GameShell .anim-float badges under prefers-reduced-motion
    expect(container.querySelectorAll('.anim-float')).toHaveLength(0)

    // Feedback badges are visible (not display:none) and cleanly unmount after timer
    const badgesBefore = screen.getAllByTestId('whack-feedback-badge')
    expect(badgesBefore.length).toBeGreaterThanOrEqual(2)
    for (const b of badgesBefore) {
      expect(b.style.display).not.toBe('none')
    }
    advance(500)
    expect(screen.queryAllByTestId('whack-feedback-badge')).toHaveLength(0)

    // Unmount closes every created AudioContext cleanly
    unmount()
    expect(audioSpies.createdCount).toBeGreaterThanOrEqual(1)
    expect(audioSpies.closeSpy).toHaveBeenCalledTimes(audioSpies.createdCount)
  })
})
