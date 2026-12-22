import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import { GameSpaceShooter } from './GameSpaceShooter'
import { GameNavProvider } from '@/components/GameNav'
import { OVERLAY_SHIELD_MS } from '@/lib/games/spaceshooter/garden'
import { statsKey } from '@/lib/gameStats'

let rafQueue: Map<number, FrameRequestCallback> = new Map()
let rafNow = 0
let rafNextId = 1
let rafScheduledCount = 0

function runFrames(count: number, dtMs = 1000 / 60) {
  for (let i = 0; i < count; i++) {
    rafNow += dtMs
    const pending = [...rafQueue.values()]
    rafQueue.clear()
    act(() => {
      for (const cb of pending) cb(rafNow)
    })
  }
}

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => (hidden ? 'hidden' : 'visible'),
  })
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

class MockRO {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  localStorage.clear()
  rafQueue = new Map()
  rafNow = 1000
  rafNextId = 1
  rafScheduledCount = 0

  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    rafScheduledCount += 1
    const id = rafNextId++
    rafQueue.set(id, cb)
    return id
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    rafQueue.delete(id)
  })
  vi.stubGlobal('ResizeObserver', MockRO)
  if (!HTMLElement.prototype.setPointerCapture) HTMLElement.prototype.setPointerCapture = () => {}
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' })
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('GameSpaceShooter Star Garden Observatory', () => {
  it('maintains 0-spin rAF on ready and paused states', () => {
    render(<GameSpaceShooter storageKey="best:space-shooter" />)
    expect(screen.getByTestId('gate-ready')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)
    expect(rafScheduledCount).toBe(0)

    // Start via Play button pointerDown → rAF begins
    fireEvent.pointerDown(screen.getByTestId('space-play-btn'), { clientX: 160, pointerId: 1 })
    expect(screen.queryByTestId('gate-ready')).not.toBeInTheDocument()
    expect(rafQueue.size).toBe(1)

    // Pause via P key → rAF halts completely (0-spin)
    fireEvent.keyDown(window, { key: 'p' })
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)

    const scheduledWhilePaused = rafScheduledCount
    runFrames(20)
    expect(rafScheduledCount).toBe(scheduledWhilePaused)
  })

  it('starts and connects pointer drag seamlessly when dragging directly from Play button', () => {
    render(<GameSpaceShooter storageKey="best:space-shooter" />)
    const playBtn = screen.getByTestId('space-play-btn')
    fireEvent.pointerDown(playBtn, { clientX: 120, pointerId: 7, pointerType: 'touch', isPrimary: true })
    expect(screen.queryByTestId('gate-ready')).not.toBeInTheDocument()
    expect(rafQueue.size).toBe(1)
    runFrames(4)
    expect(screen.getByTestId('game-shell-stats').textContent).toContain('Lives 3')
  })

  it('auto-pauses on window.blur and visibilitychange and halts rAF', () => {
    render(<GameSpaceShooter storageKey="best:space-shooter" />)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(screen.queryByTestId('gate-ready')).not.toBeInTheDocument()
    expect(rafQueue.size).toBe(1)

    act(() => {
      window.dispatchEvent(new Event('blur'))
    })
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)

    fireEvent.click(screen.getByTestId('gate-resume'))
    expect(screen.queryByTestId('gate-paused')).not.toBeInTheDocument()
    expect(rafQueue.size).toBe(1)

    setHidden(true)
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)
  })

  it('enforces UX #8 mid-run reset confirmation dialog with ARIA attributes and Escape cancel', () => {
    render(<GameSpaceShooter storageKey="best:space-shooter" />)
    // On ready, New starts directly without confirm dialog
    fireEvent.click(screen.getByTestId('space-new-btn'))
    expect(screen.queryByTestId('space-confirm-dialog')).not.toBeInTheDocument()

    // Fire a shot so run has active progress
    fireEvent.keyDown(window, { key: ' ' })
    runFrames(3)
    fireEvent.keyUp(window, { key: ' ' })

    // Clicking New mid-run opens accessible confirmation dialog & pauses rAF
    fireEvent.click(screen.getByTestId('space-new-btn'))
    const dialog = screen.getByTestId('space-confirm-dialog')
    expect(dialog).toHaveAttribute('role', 'dialog')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAttribute('aria-label', 'Confirm new game')
    expect(rafQueue.size).toBe(0)

    // Escape cancels and resumes gameplay loop
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('space-confirm-dialog')).not.toBeInTheDocument()
    expect(rafQueue.size).toBe(1)

    // Confirming Start New resets cleanly
    fireEvent.click(screen.getByTestId('space-new-btn'))
    fireEvent.click(screen.getByTestId('space-confirm-accept'))
    expect(screen.queryByTestId('space-confirm-dialog')).not.toBeInTheDocument()
    expect(screen.getByTestId('score').textContent).toBe('0')
    expect(rafQueue.size).toBe(1)
  })

  it('renders custom SVG controls with zero OS emoji and toggles mute state cleanly', () => {
    const { container } = render(<GameSpaceShooter storageKey="best:space-shooter" />)
    expect(container.textContent).not.toMatch(/[⏸🔊📅🪧🏆]/)

    const muteBtn = screen.getByTestId('space-mute-btn')
    expect(muteBtn).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(muteBtn)
    expect(muteBtn).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows explicit Game Over reason, stops rAF, enforces 400ms shield, and persists stats:space-shooter & best:space-shooter', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'))

    render(<GameSpaceShooter storageKey="best:space-shooter" />)
    fireEvent.keyDown(window, { key: ' ' })

    // Simulate enough frames for enemies to either destroy player or breach defense line
    let guard = 0
    while (!screen.queryByTestId('game-over') && guard < 3600) {
      runFrames(10)
      guard += 10
    }

    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)

    const reasonText = screen.getByTestId('space-over-reason').textContent ?? ''
    expect(['Defense Breached', 'Ship Destroyed']).toContain(reasonText)

    // Stats persisted under stats:space-shooter
    const rawStats = localStorage.getItem(statsKey('space-shooter'))
    expect(rawStats).toBeTruthy()
    expect((JSON.parse(rawStats!) as { plays: number }).plays).toBe(1)

    // If any score was gained, best:space-shooter is persisted
    const finalScore = Number((screen.getByTestId('score').textContent ?? '0').replace(/,/g, ''))
    if (finalScore > 0) {
      expect(Number(localStorage.getItem('best:space-shooter'))).toBe(finalScore)
    }

    // 400ms overlay shield blocks Play Again & R key immediately after Game Over
    const playAgain = screen.getByTestId('space-play-again-btn')
    fireEvent.click(playAgain)
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'r' })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // After 400ms shield lifts, a full pointer press+release+click (detail: 1) on Play Again starts a fresh run
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 120)
    })
    fireEvent.pointerDown(playAgain, { pointerId: 1 })
    fireEvent.pointerUp(playAgain, { pointerId: 1 })
    fireEvent.click(playAgain, { detail: 1 })
    expect(screen.queryByTestId('game-over')).not.toBeInTheDocument()
    expect(rafQueue.size).toBe(1)
  })

  it('wraps Tab focus between buttons inside paused and confirm dialogs', () => {
    render(<GameSpaceShooter storageKey="best:space-shooter" />)
    fireEvent.keyDown(window, { key: ' ' })
    runFrames(3)
    fireEvent.keyUp(window, { key: ' ' })

    // Paused dialog Tab wrap
    fireEvent.keyDown(window, { key: 'p' })
    const pausedDialog = screen.getByTestId('gate-paused')
    const resumeBtn = screen.getByTestId('gate-resume')
    const pauseNewBtn = screen.getByTestId('space-pause-new-btn')
    expect(document.activeElement).toBe(resumeBtn)
    fireEvent.keyDown(pausedDialog, { key: 'Tab' })
    expect(document.activeElement).toBe(pauseNewBtn)
    fireEvent.keyDown(pausedDialog, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(resumeBtn)

    // Confirm dialog Tab wrap
    fireEvent.click(pauseNewBtn, { detail: 0 })
    const confirmDialog = screen.getByTestId('space-confirm-dialog')
    const cancelBtn = screen.getByTestId('space-confirm-cancel')
    const acceptBtn = screen.getByTestId('space-confirm-accept')
    expect(document.activeElement).toBe(cancelBtn)
    fireEvent.keyDown(confirmDialog, { key: 'Tab' })
    expect(document.activeElement).toBe(acceptBtn)
    fireEvent.keyDown(confirmDialog, { key: 'Tab' })
    expect(document.activeElement).toBe(cancelBtn)
  })

  it('includes reduced-motion CSS guards and zero-animation support', () => {
    const { container } = render(<GameSpaceShooter storageKey="best:space-shooter" />)
    const style = container.querySelector('style')?.textContent ?? ''
    expect(style).toContain('@media (prefers-reduced-motion: reduce)')
    expect(style).toContain('animation: none !important')
    expect(style).toContain('transition: none !important')
    expect(style).toContain('transform: none !important')
    expect(style).toContain('[data-testid="controls-glyph"]')
    expect(style).toContain('[role="alertdialog"] > canvas')
    expect(style).toContain('.btn-press:active')
    expect(style).toContain('[data-testid="overlay-support"]')
    expect(style).toContain('[data-testid="overlay-submit-done"]')
    expect(style).toContain('[data-testid="overlay-rank"]')
    expect(style).toContain('border-style: solid;')
    expect(style).not.toContain('border-style: dashed;')
    expect(style).not.toContain('display: block;')
    expect(style).not.toContain('.controls-glyph')
    expect(style).not.toContain('.anim-float')
  })

  it('exposes mobile in-canvas combo/power-up telemetry during play and deduplicates desktop panel Wave with Max Combo', () => {
    render(<GameSpaceShooter storageKey="best:space-shooter" />)

    // Desktop right panel shows Combo + Max Combo + Kills (no duplicate Wave stat)
    const sidePanel = screen.getByTestId('space-side-panel')
    expect(screen.getByTestId('space-panel-combo')).toHaveTextContent('×1')
    expect(screen.getByTestId('space-panel-max-combo')).toHaveTextContent('×1')
    expect(sidePanel.textContent).toContain('Max Combo')
    expect(sidePanel.textContent).not.toMatch(/\bWave\b/i)

    // Ready phase hides mobile in-canvas telemetry strip to keep start screen clean
    expect(screen.queryByTestId('space-mobile-telemetry')).not.toBeInTheDocument()

    // Playing phase shows mobile telemetry strip with Combo ×N, Spread (S), and Shield (+)
    fireEvent.pointerDown(screen.getByTestId('space-play-btn'), { clientX: 160, pointerId: 1 })
    const mobTel = screen.getByTestId('space-mobile-telemetry')
    expect(mobTel).toBeInTheDocument()
    expect(screen.getByTestId('space-mobile-combo')).toHaveTextContent('COMBO×1')
    expect(screen.getByTestId('space-mobile-spread')).toHaveTextContent('S—')
    expect(screen.getByTestId('space-mobile-shield')).toHaveTextContent('+—')

    // Playing phase locks touch-action on frame/stage via data-phase="playing"
    const root = document.querySelector('[data-space-root]')
    expect(root).toHaveAttribute('data-phase', 'playing')
  })

  it('labels Game Over combo as Max Combo and collapses leaderboard form on non-new-best finish with toggle', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'))
    // Pre-seed a high best score so this run finishes as a non-new-best
    localStorage.setItem('best:space-shooter', '9999')

    render(
      <GameNavProvider slug="space-shooter">
        <GameSpaceShooter storageKey="best:space-shooter" />
      </GameNavProvider>,
    )

    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    let guard = 0
    while (!screen.queryByTestId('game-over') && guard < 3600) {
      runFrames(10)
      guard += 10
    }

    const overDialog = screen.getByTestId('game-over')
    expect(overDialog).toBeInTheDocument()
    expect(overDialog.textContent).toContain('Max Combo')
    expect(screen.getByTestId('space-end-combo')).toHaveTextContent(/^×[1-5]$/)

    // Flush OverlayScoreSubmit effect and MutationObserver microtask
    await act(async () => {
      vi.advanceTimersByTime(700)
    })

    // Non-new-best starts collapsed so Play Again stays hero CTA
    const root = document.querySelector('[data-space-root]')
    expect(root).toHaveAttribute('data-lb-submit-open', 'false')

    const toggleBtn = screen.getByTestId('space-lb-toggle')
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false')
    expect(toggleBtn.textContent).toContain('9,999')

    // Expanding reveals leaderboard submit form
    fireEvent.click(toggleBtn)
    expect(root).toHaveAttribute('data-lb-submit-open', 'true')
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true')
    expect(toggleBtn.textContent).toBe('Hide leaderboard form')

    // Collapsing hides it again
    fireEvent.click(toggleBtn)
    expect(root).toHaveAttribute('data-lb-submit-open', 'false')
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false')
  })

  it('blocks space-new-btn during 400ms game-over shield and while confirm dialog is open (H1)', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'))

    render(<GameSpaceShooter storageKey="best:space-shooter" />)
    fireEvent.keyDown(window, { key: ' ' })
    runFrames(3)
    fireEvent.keyUp(window, { key: ' ' })

    // Open UX #8 confirm dialog -> space-new-btn is disabled and cannot bypass confirm
    const newBtn = screen.getByTestId('space-new-btn')
    fireEvent.click(newBtn)
    expect(screen.getByTestId('space-confirm-dialog')).toBeInTheDocument()
    expect(newBtn).toBeDisabled()
    fireEvent.click(newBtn)
    expect(screen.getByTestId('space-confirm-dialog')).toBeInTheDocument()

    // Cancel and run until Game Over
    fireEvent.click(screen.getByTestId('space-confirm-cancel'))
    let guard = 0
    while (!screen.queryByTestId('game-over') && guard < 3600) {
      runFrames(10)
      guard += 10
    }
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // Immediately after Game Over, space-new-btn is disabled and guarded by 400ms shield
    expect(newBtn).toBeDisabled()
    fireEvent.click(newBtn)
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // After 400ms shield lifts, space-new-btn re-enables and starts a fresh run
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 60)
    })
    expect(newBtn).not.toBeDisabled()
    fireEvent.click(newBtn)
    expect(screen.queryByTestId('game-over')).not.toBeInTheDocument()
    expect(rafQueue.size).toBe(1)
  })

  it('restores focus by input modality and traps window Tab when dialogs open via pointer (M2)', () => {
    render(<GameSpaceShooter storageKey="best:space-shooter" />)
    const board = screen.getByTestId('space-board')
    board.focus()
    fireEvent.keyDown(window, { key: ' ' })
    runFrames(3)
    fireEvent.keyUp(window, { key: ' ' })

    // Keyboard pause -> focuses Resume; keyboard Escape resume -> restores focus to board
    fireEvent.keyDown(window, { key: 'p' })
    expect(document.activeElement).toBe(screen.getByTestId('gate-resume'))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('gate-paused')).not.toBeInTheDocument()
    expect(document.activeElement).toBe(board)

    // Pointer-opened Pause dialog: does not steal focus, but pressing Tab/Shift+Tab on window traps into dialog
    const pauseBtn = screen.getByTestId('gate-pause')
    fireEvent.pointerDown(pauseBtn)
    fireEvent.click(pauseBtn, { detail: 1 })
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    expect(document.activeElement).not.toBe(screen.getByTestId('gate-resume'))

    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByTestId('gate-resume'))

    // Pointer-opened Confirm dialog: Tab / Shift+Tab from outside traps into confirm dialog buttons
    fireEvent.pointerDown(screen.getByTestId('gate-resume'))
    fireEvent.click(screen.getByTestId('gate-resume'), { detail: 1 })
    const newBtn = screen.getByTestId('space-new-btn')
    fireEvent.pointerDown(newBtn)
    fireEvent.click(newBtn, { detail: 1 })
    expect(screen.getByTestId('space-confirm-dialog')).toBeInTheDocument()
    ;(document.activeElement as HTMLElement | null)?.blur()

    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(screen.getByTestId('space-confirm-accept'))
  })

  it('auto-removes space-lb-toggle via MutationObserver after leaderboard score submission completes (M4)', async () => {
    localStorage.setItem('best:space-shooter', '8888')
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ submitted: { score: 8888 }, rank: 1, total: 10 }),
    })
    vi.stubGlobal('fetch', fetchMock)

    render(
      <GameNavProvider slug="space-shooter">
        <GameSpaceShooter storageKey="best:space-shooter" />
      </GameNavProvider>,
    )

    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    let guard = 0
    while (!screen.queryByTestId('game-over') && guard < 3600) {
      runFrames(10)
      guard += 10
    }

    const toggleBtn = await screen.findByTestId('space-lb-toggle')
    fireEvent.click(toggleBtn)
    expect(document.querySelector('[data-space-root]')).toHaveAttribute('data-lb-submit-open', 'true')

    const nameInput = screen.getByTestId('overlay-submit-name')
    fireEvent.change(nameInput, { target: { value: 'Astro' } })
    await act(async () => {
      fireEvent.submit(screen.getByTestId('overlay-submit-form'))
    })

    expect(await screen.findByTestId('overlay-submit-done')).toBeInTheDocument()
    // MutationObserver detects form removal and cleans up space-lb-toggle immediately
    expect(screen.queryByTestId('space-lb-toggle')).not.toBeInTheDocument()
  })
})
