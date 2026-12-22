import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GameGemMatch } from './GameGemMatch'
import {
  AUTO_HINT_IDLE_MS,
  BOARD_SIZE,
  COMBO_BANNER_MS,
  MOVES_START,
  OVERLAY_SHIELD_MS,
  STAR_THRESHOLDS,
  createGardenGame,
  createSeededRng,
  executeGardenSwap,
  findBestHintMove,
} from '@/lib/games/gemmatch/garden'

vi.mock('@/components/GameNav', () => ({
  useGameNav: () => ({ slug: 'gem-match', nextSlug: 'word-search', nextTitle: 'Word Search', runCount: 1 }),
}))

function mockDeterministicRandom(seed = 2026) {
  let a = seed >>> 0
  return vi.spyOn(Math, 'random').mockImplementation(() => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  })
}

function mockSurfaceRect() {
  const surface = screen.getByTestId('gm-grid-surface')
  const px = BOARD_SIZE * 40
  vi.spyOn(surface, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    right: px,
    bottom: px,
    width: px,
    height: px,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  })
  return surface
}

function mockReducedMotion(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? matches : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

describe('GameGemMatch (Botanical Jewel Box Remaster)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    mockReducedMotion(false)
    mockDeterministicRandom(2026)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('mounts 8x8 Botanical Jewel Box with 0 cell buttons, 1 tab stop, PlayZone, and custom SVG buttons', () => {
    const { container } = render(<GameGemMatch storageKey="best:gem-match" />)
    const board = screen.getByTestId('gemmatch-board')
    expect(board.getAttribute('role')).toBe('grid')
    expect(board.getAttribute('tabindex')).toBe('0')

    // Zero <button> elements inside the 8x8 grid (guarantees ux-audit small === 0)
    expect(board.querySelectorAll('button')).toHaveLength(0)
    expect(screen.getAllByTestId('gem')).toHaveLength(64)

    expect(screen.getByTestId('score').textContent).toBe('0')
    expect(screen.getByTestId('moves').textContent).toBe(String(MOVES_START))
    expect(screen.getByTestId('best').textContent).toBe('0')
    expect(screen.getByTestId('gm-star-bar')).toBeTruthy()
    expect(screen.getByTestId('gm-target-pill').textContent).toBe('1★ 2,500')
    expect(screen.getByTestId('gm-guide-btn').querySelector('svg')).toBeTruthy()
    expect(screen.getByTestId('gm-mute-btn').querySelector('svg')).toBeTruthy()
    expect(screen.getByTestId('gm-hint-btn').querySelector('svg')).toBeTruthy()
    expect(container.querySelector('[data-play-zone]')).toBeTruthy()
  })

  it('supports keyboard roving navigation, Space/Enter grab + Arrow swap, and ignores modified shortcuts', async () => {
    mockReducedMotion(true)
    const expected = createGardenGame(createSeededRng(2026))
    const hint = findBestHintMove(expected.grid)!
    expect(hint).not.toBeNull()

    render(<GameGemMatch storageKey="best:gem-match" />)
    const board = screen.getByTestId('gemmatch-board')

    // Modified shortcuts must not trigger hint or mute
    fireEvent.keyDown(window, { key: 'm', ctrlKey: true })
    expect(screen.getByTestId('gm-mute-btn').getAttribute('aria-pressed')).toBe('false')

    // Focus board and navigate to hint.a
    fireEvent.focus(board)
    for (let r = 0; r < hint.a.row; r++) fireEvent.keyDown(board, { key: 'ArrowDown' })
    for (let c = 0; c < hint.a.col; c++) fireEvent.keyDown(board, { key: 'ArrowRight' })

    // Grab gem with Space, then swap toward hint.b with Arrow
    fireEvent.keyDown(board, { key: ' ' })
    const dr = hint.b.row - hint.a.row
    const dc = hint.b.col - hint.a.col
    const dirKey = dr === 1 ? 'ArrowDown' : dr === -1 ? 'ArrowUp' : dc === 1 ? 'ArrowRight' : 'ArrowLeft'
    await act(async () => {
      fireEvent.keyDown(board, { key: dirKey })
      await Promise.resolve()
    })

    expect(screen.getByTestId('moves').textContent).toBe(String(MOVES_START - 1))
    expect(Number(screen.getByTestId('score').textContent?.replace(/,/g, ''))).toBeGreaterThan(0)
  })

  it('guards mid-game New button with UX #8 confirm modal and cancels in-flight async cascades on restart', async () => {
    const expected = createGardenGame(createSeededRng(2026))
    const hint = findBestHintMove(expected.grid)!

    render(<GameGemMatch storageKey="best:gem-match" />)
    const surface = mockSurfaceRect()

    // Perform a drag swap to start async animation
    const x1 = (hint.a.col + 0.5) * 40
    const y1 = (hint.a.row + 0.5) * 40
    const x2 = (hint.b.col + 0.5) * 40
    const y2 = (hint.b.row + 0.5) * 40

    fireEvent.pointerDown(surface, { clientX: x1, clientY: y1, button: 0, pointerId: 1, pointerType: 'mouse' })
    fireEvent.pointerMove(surface, { clientX: x2, clientY: y2, pointerId: 1, pointerType: 'mouse' })
    fireEvent.pointerUp(surface, { clientX: x2, clientY: y2, pointerId: 1, pointerType: 'mouse' })

    // Advance through the swap & cascade so 1 move is spent
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500)
    })
    expect(screen.getByTestId('moves').textContent).toBe(String(MOVES_START - 1))

    // Pressing New mid-game opens UX #8 confirm modal
    fireEvent.click(screen.getByRole('button', { name: 'New' }))
    expect(screen.getByTestId('gm-confirm-overlay')).toBeTruthy()

    // Immediate click within 400ms shield is blocked
    fireEvent.click(screen.getByTestId('gm-confirm-accept'))
    expect(screen.getByTestId('gm-confirm-overlay')).toBeTruthy()

    // After 400ms shield expires, Restart resets cleanly
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    fireEvent.click(screen.getByTestId('gm-confirm-accept'))
    expect(screen.queryByTestId('gm-confirm-overlay')).toBeNull()
    expect(screen.getByTestId('moves').textContent).toBe(String(MOVES_START))
    expect(screen.getByTestId('score').textContent).toBe('0')
  })

  it('pauses auto-hint timer on blur/visibilitychange and triggers hint after 4s idle when focused', () => {
    render(<GameGemMatch storageKey="best:gem-match" />)

    // Blur window -> auto-hint must NOT trigger while unfocused
    act(() => {
      window.dispatchEvent(new Event('blur'))
      vi.advanceTimersByTime(AUTO_HINT_IDLE_MS + 500)
    })
    const gemsBlurred = screen.getAllByTestId('gem')
    expect(gemsBlurred.some((el) => el.querySelector('.gm-hint-pulse'))).toBe(false)

    // Focus window -> auto-hint triggers after 4s
    act(() => {
      window.dispatchEvent(new Event('focus'))
      vi.advanceTimersByTime(AUTO_HINT_IDLE_MS + 100)
    })
    const gemsFocused = screen.getAllByTestId('gem')
    expect(gemsFocused.filter((el) => el.querySelector('.gm-hint-pulse')).length).toBe(2)
  })

  it('plays full 30-move game to Game Over, enforces 400ms shield, persists best:gem-match & stats:gem-match, and avoids New Best hype on first run', async () => {
    mockReducedMotion(true)
    render(<GameGemMatch storageKey="best:gem-match" />)
    const surface = mockSurfaceRect()

    // Play 30 valid moves using the H hint shortcut + drag on hinted pair
    for (let turn = 0; turn < MOVES_START; turn++) {
      // Trigger hint so we can locate the 2 hinted cells cleanly from DOM styles
      fireEvent.keyDown(window, { key: 'h' })
      // Find cells with hint background (#fcecc4 -> rgb(252, 236, 196))
      const hinted = screen.getAllByTestId('gem').filter((el) => el.style.backgroundColor.includes('252, 236, 196'))
      expect(hinted.length).toBe(2)
      const r1 = Number(hinted[0].getAttribute('data-row'))
      const c1 = Number(hinted[0].getAttribute('data-col'))
      const r2 = Number(hinted[1].getAttribute('data-row'))
      const c2 = Number(hinted[1].getAttribute('data-col'))

      await act(async () => {
        fireEvent.pointerDown(surface, { clientX: (c1 + 0.5) * 40, clientY: (r1 + 0.5) * 40, button: 0, pointerId: 1 })
        fireEvent.pointerMove(surface, { clientX: (c2 + 0.5) * 40, clientY: (r2 + 0.5) * 40, pointerId: 1 })
        fireEvent.pointerUp(surface, { clientX: (c2 + 0.5) * 40, clientY: (r2 + 0.5) * 40, pointerId: 1 })
        await Promise.resolve()
      })
    }

    // Game Over modal visible!
    expect(screen.getByTestId('game-over')).toBeTruthy()
    expect(screen.getByTestId('moves').textContent).toBe('0')

    // First run (prior best === 0): must NOT hype with "New Best!" title
    expect(screen.queryByTestId('gm-new-best-badge')).toBeNull()
    expect(screen.getByTestId('gm-first-best-badge')).toBeTruthy()

    // Persisted best:gem-match & stats:gem-match
    const savedBest = Number(localStorage.getItem('best:gem-match'))
    expect(savedBest).toBeGreaterThan(0)
    const savedStats = JSON.parse(localStorage.getItem('stats:gem-match') ?? '{}')
    expect(savedStats.plays).toBe(1)

    // Top New button is disabled and cleanly hidden via data-game-over on Game Over
    expect(screen.getByTestId('game-over').closest('[data-gm-root]')?.getAttribute('data-game-over')).toBe('true')
    const headerNewBtn = screen.getByTestId('game-shell-header').querySelector('div:last-child > button:last-child') as HTMLButtonElement
    expect(headerNewBtn.disabled).toBe(true)
    expect(getComputedStyle(headerNewBtn).display).toBe('none')

    // 400ms shield blocks immediate Play Again click and R key
    fireEvent.click(screen.getByTestId('gm-play-again-btn'))
    fireEvent.keyDown(window, { key: 'r' })
    expect(screen.getByTestId('game-over')).toBeTruthy()

    // After 400ms shield, Play Again starts a fresh run
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 25)
    })
    fireEvent.click(screen.getByTestId('gm-play-again-btn'))
    expect(screen.queryByTestId('game-over')).toBeNull()
    expect(screen.getByTestId('moves').textContent).toBe(String(MOVES_START))
  })

  it('cancels in-flight async cascades on mid-animation restart without leaking score or moves', async () => {
    render(<GameGemMatch storageKey="best:gem-match" />)
    const surface = mockSurfaceRect()
    fireEvent.keyDown(window, { key: 'h' })
    const hinted = screen.getAllByTestId('gem').filter((el) => el.style.backgroundColor.includes('252, 236, 196'))
    const r1 = Number(hinted[0].getAttribute('data-row'))
    const c1 = Number(hinted[0].getAttribute('data-col'))
    const r2 = Number(hinted[1].getAttribute('data-row'))
    const c2 = Number(hinted[1].getAttribute('data-col'))

    fireEvent.pointerDown(surface, { clientX: (c1 + 0.5) * 40, clientY: (r1 + 0.5) * 40, button: 0, pointerId: 2 })
    fireEvent.pointerMove(surface, { clientX: (c2 + 0.5) * 40, clientY: (r2 + 0.5) * 40, pointerId: 2 })
    fireEvent.pointerUp(surface, { clientX: (c2 + 0.5) * 40, clientY: (r2 + 0.5) * 40, pointerId: 2 })

    // Mid-swap (before SWAP_MS completes), click New -> movesLeft is still 30 so immediate restart fires
    fireEvent.click(screen.getByRole('button', { name: 'New' }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500)
    })
    // Cancelled async cascade must NOT leak moves or score into the fresh run!
    expect(screen.getByTestId('score').textContent).toBe('0')
    expect(screen.getByTestId('moves').textContent).toBe(String(MOVES_START))
  })

  it('shows New Best badge when beating a positive prior best via beatDuringRunRef', async () => {
    mockReducedMotion(true)
    localStorage.setItem('best:gem-match', '50')
    render(<GameGemMatch storageKey="best:gem-match" />)
    expect(screen.getByTestId('best').textContent).toBe('50')

    const surface = mockSurfaceRect()
    for (let turn = 0; turn < MOVES_START; turn++) {
      fireEvent.keyDown(window, { key: 'h' })
      const h = screen.getAllByTestId('gem').filter((el) => el.style.backgroundColor.includes('252, 236, 196'))
      const hr1 = Number(h[0].getAttribute('data-row'))
      const hc1 = Number(h[0].getAttribute('data-col'))
      const hr2 = Number(h[1].getAttribute('data-row'))
      const hc2 = Number(h[1].getAttribute('data-col'))
      await act(async () => {
        fireEvent.pointerDown(surface, { clientX: (hc1 + 0.5) * 40, clientY: (hr1 + 0.5) * 40, button: 0, pointerId: 3 })
        fireEvent.pointerMove(surface, { clientX: (hc2 + 0.5) * 40, clientY: (hr2 + 0.5) * 40, pointerId: 3 })
        fireEvent.pointerUp(surface, { clientX: (hc2 + 0.5) * 40, clientY: (hr2 + 0.5) * 40, pointerId: 3 })
        await Promise.resolve()
      })
    }
    expect(screen.getByTestId('game-over')).toBeTruthy()
    expect(screen.getByTestId('gm-new-best-badge')).toBeTruthy()
  })

  it('does not leave suppressClick stuck after a PlayZone tap so subsequent direct cell click still selects', () => {
    const { container } = render(<GameGemMatch storageKey="best:gem-match" />)
    mockSurfaceRect()
    const playZone = container.querySelector('[data-play-zone]') as HTMLElement
    expect(playZone).toBeTruthy()

    // Tap (0,0) through PlayZone -> selects (0,0)
    fireEvent.pointerDown(playZone, { clientX: 20, clientY: 20, button: 0, pointerId: 10, pointerType: 'touch' })
    fireEvent.pointerUp(playZone, { clientX: 20, clientY: 20, pointerId: 10, pointerType: 'touch' })
    const gems = screen.getAllByTestId('gem')
    expect(gems[0].getAttribute('aria-selected')).toBe('true')

    // Subsequent direct click on non-adjacent gem (2,2) must NOT be swallowed by stale suppressClick
    const cell22 = gems[2 * BOARD_SIZE + 2]
    fireEvent.click(cell22)
    expect(cell22.getAttribute('aria-selected')).toBe('true')
    expect(cell22.querySelector('[data-testid="gm-selected-ring"]')).toBeTruthy()
    expect(gems[0].getAttribute('aria-selected')).toBe('false')
  })

  it('opens mobile/desktop ? guide modal with Special Gems & Star Goals and closes on ESC or close button', () => {
    render(<GameGemMatch storageKey="best:gem-match" />)
    const guideBtn = screen.getByTestId('gm-guide-btn')
    expect(guideBtn.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(guideBtn)
    const dialog = screen.getByTestId('gm-guide-overlay')
    expect(dialog.getAttribute('role')).toBe('dialog')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(guideBtn.getAttribute('aria-expanded')).toBe('true')
    expect(dialog.textContent).toContain('Line Gem')
    expect(dialog.textContent).toContain('Bloom Bomb')
    expect(dialog.textContent).toContain('Prism')
    expect(dialog.textContent).toContain('2,500')
    expect(dialog.textContent).toContain('5,500')
    expect(dialog.textContent).toContain('9,000')

    // ESC closes dialog
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('gm-guide-overlay')).toBeNull()
    expect(guideBtn.getAttribute('aria-expanded')).toBe('false')

    // ? shortcut opens and close button closes
    fireEvent.keyDown(window, { key: '?' })
    expect(screen.getByTestId('gm-guide-overlay')).toBeTruthy()
    fireEvent.click(screen.getByTestId('gm-guide-close'))
    expect(screen.queryByTestId('gm-guide-overlay')).toBeNull()
  })

  it('syncs BEST in real time with SCORE mid-cascade and auto-dismisses Combo badge after 1.2s', async () => {
    // Find a deterministic seed whose first best hint triggers a >=2-step cascade
    let cascadeSeed = 2026
    for (let s = 1; s <= 200; s++) {
      const rng = createSeededRng(s)
      const g = createGardenGame(rng)
      const h = findBestHintMove(g.grid)
      if (!h) continue
      const exec = executeGardenSwap(g, h.a, h.b, rng)
      if (exec.valid && exec.steps.length >= 2) {
        cascadeSeed = s
        break
      }
    }
    vi.restoreAllMocks()
    mockReducedMotion(false)
    mockDeterministicRandom(cascadeSeed)

    render(<GameGemMatch storageKey="best:gem-match" />)
    const surface = mockSurfaceRect()

    // Trigger hint and perform the cascade move
    fireEvent.keyDown(window, { key: 'h' })
    const hinted = screen.getAllByTestId('gem').filter((el) => el.style.backgroundColor.includes('252, 236, 196'))
    const r1 = Number(hinted[0].getAttribute('data-row'))
    const c1 = Number(hinted[0].getAttribute('data-col'))
    const r2 = Number(hinted[1].getAttribute('data-row'))
    const c2 = Number(hinted[1].getAttribute('data-col'))

    fireEvent.pointerDown(surface, { clientX: (c1 + 0.5) * 40, clientY: (r1 + 0.5) * 40, button: 0, pointerId: 20 })
    fireEvent.pointerMove(surface, { clientX: (c2 + 0.5) * 40, clientY: (r2 + 0.5) * 40, pointerId: 20 })
    fireEvent.pointerUp(surface, { clientX: (c2 + 0.5) * 40, clientY: (r2 + 0.5) * 40, pointerId: 20 })

    // Mid-cascade (after swap 150ms + first pop 195ms = ~370ms): SCORE > 0 and BEST MUST ALREADY EQUAL SCORE!
    await act(async () => {
      await vi.advanceTimersByTimeAsync(380)
    })
    const midScore = Number(screen.getByTestId('score').textContent?.replace(/,/g, ''))
    const midBest = Number(screen.getByTestId('best').textContent?.replace(/,/g, ''))
    expect(midScore).toBeGreaterThan(0)
    expect(midBest).toBe(midScore)

    // Advance through the second cascade step so Combo x2 banner appears
    await act(async () => {
      await vi.advanceTimersByTimeAsync(450)
    })
    expect(screen.getByTestId('gm-combo-pill').textContent).toContain('Combo')

    // Finish remaining cascade steps, then verify Combo banner disappears after COMBO_BANNER_MS
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500 + COMBO_BANNER_MS)
    })
    expect(screen.queryByTestId('gm-combo-pill')).toBeNull()
    expect(screen.getByTestId('gm-target-pill').textContent).toContain('★')
    expect(STAR_THRESHOLDS).toEqual([2500, 5500, 9000])
  })

  it('guards modal focus handoff by input modality: pointer open/close blurs active root button, keyboard restores focus', async () => {
    mockReducedMotion(true)
    render(<GameGemMatch storageKey="best:gem-match" />)
    const guideBtn = screen.getByTestId('gm-guide-btn')

    // 1) Pointer open & pointer close: must blur active button inside root and NOT focus gm-guide-btn
    guideBtn.focus()
    expect(document.activeElement).toBe(guideBtn)
    fireEvent.pointerDown(guideBtn)
    fireEvent.click(guideBtn, { detail: 1 })
    expect(screen.getByTestId('gm-guide-overlay')).toBeTruthy()
    expect(document.activeElement).not.toBe(guideBtn)
    expect(document.activeElement).not.toBe(screen.getByTestId('gm-guide-close'))

    const closeBtn = screen.getByTestId('gm-guide-close')
    closeBtn.focus()
    fireEvent.pointerDown(closeBtn)
    fireEvent.click(closeBtn, { detail: 1 })
    expect(screen.queryByTestId('gm-guide-overlay')).toBeNull()
    expect(document.activeElement).not.toBe(guideBtn)
    expect(document.activeElement).not.toBe(closeBtn)

    // 2) Keyboard open (?) & keyboard close (Escape): focuses close button on open and restores focus to gm-guide-btn on close
    fireEvent.keyDown(window, { key: '?' })
    expect(screen.getByTestId('gm-guide-overlay')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByTestId('gm-guide-close'))

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('gm-guide-overlay')).toBeNull()
    expect(document.activeElement).toBe(guideBtn)

    // 3) UX #8 Confirm Restart opened & closed by pointer blurs active root button
    const surface = mockSurfaceRect()
    fireEvent.keyDown(window, { key: 'h' })
    const hinted = screen.getAllByTestId('gem').filter((el) => el.style.backgroundColor.includes('252, 236, 196'))
    const r1 = Number(hinted[0].getAttribute('data-row'))
    const c1 = Number(hinted[0].getAttribute('data-col'))
    const r2 = Number(hinted[1].getAttribute('data-row'))
    const c2 = Number(hinted[1].getAttribute('data-col'))
    await act(async () => {
      fireEvent.pointerDown(surface, { clientX: (c1 + 0.5) * 40, clientY: (r1 + 0.5) * 40, button: 0, pointerId: 30 })
      fireEvent.pointerMove(surface, { clientX: (c2 + 0.5) * 40, clientY: (r2 + 0.5) * 40, pointerId: 30 })
      fireEvent.pointerUp(surface, { clientX: (c2 + 0.5) * 40, clientY: (r2 + 0.5) * 40, pointerId: 30 })
      await Promise.resolve()
    })

    const newBtn = screen.getByRole('button', { name: 'New' })
    newBtn.focus()
    fireEvent.pointerDown(newBtn)
    fireEvent.click(newBtn, { detail: 1 })
    expect(screen.getByTestId('gm-confirm-overlay')).toBeTruthy()
    expect(document.activeElement).not.toBe(newBtn)
    expect(document.activeElement).not.toBe(screen.getByTestId('gm-confirm-cancel'))

    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    const cancelBtn = screen.getByTestId('gm-confirm-cancel')
    cancelBtn.focus()
    fireEvent.pointerDown(cancelBtn)
    fireEvent.click(cancelBtn, { detail: 1 })
    expect(screen.queryByTestId('gm-confirm-overlay')).toBeNull()
    expect(document.activeElement).not.toBe(cancelBtn)
  })
})
