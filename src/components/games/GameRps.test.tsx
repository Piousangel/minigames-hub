import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GameRps } from './GameRps'
import {
  MATCH_REVEAL_DELAY_MS,
  OVERLAY_SHIELD_MS,
  REDUCED_MATCH_REVEAL_MS,
  SHOOT_BEAT_MS,
} from '@/lib/games/rps/garden'
import * as hitMod from '@/lib/hit'

vi.mock('@/components/GameNav', () => ({
  useGameNav: () => ({
    slug: 'rock-paper-scissors',
    nextSlug: 'tic-tac-toe',
    nextTitle: 'Tic-Tac-Toe',
    runCount: 1,
  }),
}))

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

// Helper: 0.1 -> rock, 0.45 -> paper, 0.8 -> scissors
const AI_ROCK = 0.1
const AI_PAPER = 0.45
const AI_SCISSORS = 0.8

describe('GameRps (Botanical Duel Table Remaster)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    mockReducedMotion(false)
    vi.spyOn(hitMod, 'sendHit').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('defaults to First to 3, Fair AI, custom SVGs (0 raw emojis), and plural Draws HUD', () => {
    const { container } = render(<GameRps storageKey="best:rock-paper-scissors" />)

    expect(screen.getByTestId('rps-board')).toBeTruthy()
    expect(screen.getByTestId('rps-mode-btn-3').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('rps-mode-btn-5').getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByTestId('rps-mode-btn-0').getAttribute('aria-pressed')).toBe('false')
    expect(screen.getByTestId('rps-ai-btn-fair').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('rps-mute-btn').querySelector('svg')).toBeTruthy()
    expect(screen.getByTestId('rps-gardener-avatar').getAttribute('data-mood')).toBe('idle')

    const statsText = screen.getByTestId('game-shell-stats').textContent ?? ''
    expect(statsText).toContain('Wins')
    expect(statsText).toContain('Losses')
    expect(statsText).toContain('Draws')

    // Zero raw OS emojis inside the remastered board
    const boardText = container.querySelector('[data-rps-root]')?.textContent ?? ''
    for (const emoji of ['✊', '✋', '✌️', '☝️', '🔥', '📅', '🪧', '❔']) {
      expect(boardText).not.toContain(emoji)
    }
  })

  it('fixes draw beacon bug: draws record neutral outcome:"draw" (never "lose") and preserve best/stats contracts', () => {
    const sendHitSpy = vi.spyOn(hitMod, 'sendHit')
    const rngSpy = vi.spyOn(Math, 'random')
    render(<GameRps storageKey="best:rock-paper-scissors" />)

    // Round 1: Player Rock vs AI Rock -> Draw
    rngSpy.mockReturnValue(AI_ROCK)
    fireEvent.click(screen.getAllByTestId('rps-choice')[0])
    act(() => {
      vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
    })

    expect(screen.getByTestId('rps-result').textContent).toBe('Draw — Both picked Rock')
    expect(sendHitSpy).toHaveBeenCalledWith('rock-paper-scissors', 'draw')
    expect(sendHitSpy).not.toHaveBeenCalledWith('rock-paper-scissors', 'lose')

    // Verify localStorage contract compatibility
    const best = JSON.parse(localStorage.getItem('best:rock-paper-scissors') || '{}')
    expect(best).toEqual({ wins: 0, losses: 0, draws: 1 })
    const stats = JSON.parse(localStorage.getItem('stats:rock-paper-scissors') || '{}')
    expect(stats).toEqual({ plays: 1, wins: 0 })

    // Round 2: Player Paper vs AI Rock -> Win
    rngSpy.mockReturnValue(AI_ROCK)
    fireEvent.click(screen.getAllByTestId('rps-choice')[1])
    act(() => {
      vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
    })
    expect(screen.getByTestId('rps-result').textContent).toBe('You Win! Paper beats Rock')
    expect(sendHitSpy).toHaveBeenCalledWith('rock-paper-scissors', 'win')

    // Round 3: Player Rock vs AI Paper -> Lose
    rngSpy.mockReturnValue(AI_PAPER)
    fireEvent.click(screen.getAllByTestId('rps-choice')[0])
    act(() => {
      vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
    })
    expect(screen.getByTestId('rps-result').textContent).toBe('You Lose — Paper beats Rock')
    expect(sendHitSpy).toHaveBeenCalledWith('rock-paper-scissors', 'lose')
  })

  it('hides player throw & previous streak during 1-2-3 shoot countdown, reveals simultaneously, and keeps streak intact on draw', () => {
    const rngSpy = vi.spyOn(Math, 'random')
    render(<GameRps storageKey="best:rock-paper-scissors" />)

    // Win 2 rounds in a row (First to 3 -> 2-0, Match Point, 2 Win Streak)
    // Idle state: shoot dots hidden, neutral ready medallion rendered (not rock fist)
    expect(screen.queryByTestId('rps-shoot-dots')).toBeNull()
    expect(screen.getByTestId('rps-player-hand').querySelector('[data-medallion="ready"]')).toBeTruthy()
    expect(screen.getByTestId('rps-computer-hand').querySelector('[data-medallion="ready"]')).toBeTruthy()

    rngSpy.mockReturnValue(AI_SCISSORS)
    fireEvent.click(screen.getAllByTestId('rps-choice')[0]) // Rock beats Scissors
    expect(screen.getByTestId('rps-player-hand').getAttribute('data-move')).toBe('ready')
    expect(screen.getByTestId('rps-computer-hand').getAttribute('data-move')).toBe('ready')
    expect(screen.getByTestId('rps-shoot-dots')).toBeTruthy()
    const countdownEl = screen.getByTestId('rps-countdown-text')
    expect(countdownEl.textContent).toContain('1 · Rock')
    expect(countdownEl.textContent).toContain('2 · Paper')
    expect(countdownEl.textContent).toContain('3 · Shoot!')
    expect(countdownEl.querySelector('[data-beat-step="0"]')?.getAttribute('data-active')).toBe('true')

    act(() => {
      vi.advanceTimersByTime(SHOOT_BEAT_MS + 5)
    })
    expect(countdownEl.querySelector('[data-beat-step="1"]')?.getAttribute('data-active')).toBe('true')

    act(() => {
      vi.advanceTimersByTime(SHOOT_BEAT_MS * 2 + 10)
    })
    expect(screen.queryByTestId('rps-shoot-dots')).toBeNull()
    expect(screen.getByTestId('rps-player-hand').getAttribute('data-move')).toBe('rock')
    expect(screen.getByTestId('rps-computer-hand').getAttribute('data-move')).toBe('scissors')

    // Win 2nd round
    rngSpy.mockReturnValue(AI_ROCK)
    fireEvent.click(screen.getAllByTestId('rps-choice')[1]) // Paper beats Rock
    act(() => {
      vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
    })
    expect(screen.getByTestId('rps-streak').textContent).toContain('2 Win Streak')
    expect(screen.getByTestId('rps-match-point').textContent).toContain('2–0')
    expect(screen.getByTestId('rps-match-point').textContent).toContain('Match Point')

    // Round 3: Start a throw -> during suspense, hand is hidden AND previous streak badge is hidden
    rngSpy.mockReturnValue(AI_PAPER)
    fireEvent.click(screen.getAllByTestId('rps-choice')[1]) // Paper vs Paper -> Draw
    expect(screen.getByTestId('rps-player-hand').getAttribute('data-move')).toBe('ready')
    expect(screen.queryByTestId('rps-streak')).toBeNull()

    // Reveal draw -> streak stays intact at 2 AND coexists with recent move log
    act(() => {
      vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
    })
    expect(screen.getByTestId('rps-streak').textContent).toContain('2 Win Streak')
    expect(screen.getByTestId('rps-streak').textContent).toContain('Streak intact')
    expect(screen.getByTestId('rps-recent-log').textContent).toContain('Last 3:')
    expect(screen.getByTestId('rps-recent-log').textContent).toContain('W R·S')
    expect(screen.getByTestId('rps-recent-log').textContent).toContain('D P·P')
  })

  it('supports keyboard shortcuts 1/2/3, R/P/S, M, N and ignores modified shortcuts', () => {
    const rngSpy = vi.spyOn(Math, 'random')
    render(<GameRps storageKey="best:rock-paper-scissors" />)

    // Modified shortcut must be ignored
    fireEvent.keyDown(window, { key: 'm', ctrlKey: true })
    expect(screen.getByTestId('rps-mute-btn').getAttribute('aria-pressed')).toBe('false')

    // M toggles mute
    fireEvent.keyDown(window, { key: 'm' })
    expect(screen.getByTestId('rps-mute-btn').getAttribute('aria-pressed')).toBe('true')

    // 1 triggers Rock
    rngSpy.mockReturnValue(AI_SCISSORS)
    fireEvent.keyDown(window, { key: '1' })
    act(() => {
      vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
    })
    expect(screen.getByTestId('rps-result').textContent).toBe('You Win! Rock beats Scissors')

    // P triggers Paper
    rngSpy.mockReturnValue(AI_ROCK)
    fireEvent.keyDown(window, { key: 'p' })
    act(() => {
      vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
    })
    expect(screen.getByTestId('rps-result').textContent).toBe('You Win! Paper beats Rock')

    // N mid-match opens UX #8 confirm dialog
    fireEvent.keyDown(window, { key: 'n' })
    expect(screen.getByTestId('rps-confirm-overlay')).toBeTruthy()
  })

  it('enforces 400ms overlay shield on match-over modal, disables HUD New button, and shows accurate Daily Three copy', () => {
    const rngSpy = vi.spyOn(Math, 'random')
    render(<GameRps storageKey="best:rock-paper-scissors" />)

    // Win 3 straight rounds (First to 3)
    rngSpy.mockReturnValue(AI_SCISSORS)
    for (let i = 0; i < 3; i++) {
      fireEvent.keyDown(window, { key: 'r' })
      act(() => {
        vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
      })
    }

    // Modal waits for 650ms decisive-hit beat before opening
    expect(screen.queryByTestId('match-win')).toBeNull()
    act(() => {
      vi.advanceTimersByTime(MATCH_REVEAL_DELAY_MS + 10)
    })

    expect(screen.getByTestId('match-win')).toBeTruthy()
    expect(screen.getByTestId('rps-best-streak-badge').textContent).toContain('Best Streak 3')
    expect(screen.getByTestId('rps-daily-progress').textContent).not.toContain('one more?')

    // HUD New button is disabled when match is over
    expect(screen.getByRole('button', { name: 'New' }).hasAttribute('disabled')).toBe(true)

    // Within 400ms shield, Play Again click and Enter/Space/R are blocked
    fireEvent.click(screen.getByTestId('rps-play-again-btn'))
    fireEvent.keyDown(window, { key: 'Enter' })
    fireEvent.keyDown(window, { key: ' ' })
    fireEvent.keyDown(window, { key: 'r' })
    expect(screen.getByTestId('match-win')).toBeTruthy()

    // After 400ms shield expires, Play Again resets cleanly
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    fireEvent.click(screen.getByTestId('rps-play-again-btn'))
    expect(screen.queryByTestId('match-win')).toBeNull()
    expect(screen.getByTestId('rps-match').textContent).toContain('0 – 0')
  })

  it('guards mid-match mode switching with UX #8 confirm modal and resets streak & match state on confirm', () => {
    const rngSpy = vi.spyOn(Math, 'random')
    render(<GameRps storageKey="best:rock-paper-scissors" />)

    // Win 2 rounds to build progress & streak
    rngSpy.mockReturnValue(AI_SCISSORS)
    for (let i = 0; i < 2; i++) {
      fireEvent.keyDown(window, { key: '1' })
      act(() => {
        vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
      })
    }
    expect(screen.getByTestId('rps-streak').textContent).toContain('2 Win Streak')

    // Click First to 5 mid-match -> UX #8 confirm modal opens
    fireEvent.click(screen.getByTestId('rps-mode-btn-5'))
    expect(screen.getByTestId('rps-confirm-overlay')).toBeTruthy()

    // Shield blocks immediate click
    fireEvent.click(screen.getByTestId('rps-confirm-accept'))
    expect(screen.getByTestId('rps-confirm-overlay')).toBeTruthy()

    // After shield expires, accepting resets streak & switches to First to 5
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    fireEvent.click(screen.getByTestId('rps-confirm-accept'))
    expect(screen.queryByTestId('rps-confirm-overlay')).toBeNull()
    expect(screen.getByTestId('rps-mode-btn-5').getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByTestId('rps-streak')).toBeNull()
    expect(screen.getAllByTestId('rps-player-pip')).toHaveLength(5)
  })

  it('cancels in-flight shoot countdown cleanly on window blur or visibilitychange without firing ghost rounds', () => {
    const rngSpy = vi.spyOn(Math, 'random').mockReturnValue(AI_SCISSORS)
    render(<GameRps storageKey="best:rock-paper-scissors" />)

    // Start countdown
    fireEvent.keyDown(window, { key: '1' })
    expect(screen.getByTestId('rps-countdown-text')).toBeTruthy()

    // Window blur interrupts mid-countdown
    act(() => {
      vi.advanceTimersByTime(SHOOT_BEAT_MS)
      window.dispatchEvent(new Event('blur'))
    })

    // Advance past full shoot duration -> zero ghost round resolved
    act(() => {
      vi.advanceTimersByTime(SHOOT_BEAT_MS * 4)
    })
    expect(screen.queryByTestId('rps-result')).toBeNull()
    expect(screen.getByTestId('wins').textContent).toBe('0')

    // Also verify visibilitychange hidden interrupts cleanly
    fireEvent.keyDown(window, { key: '2' })
    expect(screen.getByTestId('rps-countdown-text')).toBeTruthy()
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
      vi.advanceTimersByTime(SHOOT_BEAT_MS * 4)
    })
    expect(screen.queryByTestId('rps-result')).toBeNull()
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    expect(rngSpy).not.toHaveBeenCalled()
  })

  it('mounts zero Confetti canvases and disables shake animations under prefers-reduced-motion: reduce', () => {
    mockReducedMotion(true)
    vi.spyOn(Math, 'random').mockReturnValue(AI_SCISSORS)
    const { container } = render(<GameRps storageKey="best:rock-paper-scissors" />)

    // Start throw: verify no pump animation class under reduced-motion
    fireEvent.keyDown(window, { key: 'r' })
    expect(container.querySelector('.rps-pump-left')).toBeNull()
    expect(container.querySelector('.rps-pump-right')).toBeNull()

    // Win 3 straight rounds
    act(() => {
      vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
    })
    for (let i = 0; i < 2; i++) {
      fireEvent.keyDown(window, { key: 'r' })
      act(() => {
        vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
      })
    }

    act(() => {
      vi.advanceTimersByTime(REDUCED_MATCH_REVEAL_MS + 10)
    })
    expect(screen.getByTestId('match-win')).toBeTruthy()
    // Confetti must NOT mount any <canvas> under prefers-reduced-motion: reduce
    expect(container.querySelectorAll('canvas')).toHaveLength(0)
  })

  it('uses opaque dimmed tokens (opacity: 1) on losing arena cards and blurs focused root buttons on modal open and reset', () => {
    const rngSpy = vi.spyOn(Math, 'random')
    render(<GameRps storageKey="best:rock-paper-scissors" />)

    // Round 1: Player Rock vs AI Paper -> Player loses, player card dimmed with opacity 1 (not 0.72)
    rngSpy.mockReturnValue(AI_PAPER)
    const rockBtn = screen.getAllByTestId('rps-choice')[0]
    rockBtn.focus()
    expect(document.activeElement).toBe(rockBtn)
    fireEvent.click(rockBtn)
    act(() => {
      vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
    })

    const playerCard = screen.getByTestId('rps-player-hand')
    const aiCard = screen.getByTestId('rps-computer-hand')
    expect(playerCard.style.opacity).toBe('1')
    expect(aiCard.style.opacity).toBe('1')

    // Opening UX #8 confirm modal blurs active focused button inside root
    const mode5Btn = screen.getByTestId('rps-mode-btn-5')
    mode5Btn.focus()
    expect(document.activeElement).toBe(mode5Btn)
    fireEvent.click(mode5Btn)
    expect(screen.getByTestId('rps-confirm-overlay')).toBeTruthy()
    expect(document.activeElement).not.toBe(mode5Btn)

    // Cancel confirm modal after shield
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    fireEvent.click(screen.getByTestId('rps-confirm-cancel'))
    expect(screen.queryByTestId('rps-confirm-overlay')).toBeNull()

    // Lose 2 more rounds to trigger match-over modal -> focused choice button is blurred
    for (let i = 0; i < 2; i++) {
      rockBtn.focus()
      fireEvent.click(rockBtn)
      act(() => {
        vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
      })
    }
    const muteBtn = screen.getByTestId('rps-mute-btn')
    muteBtn.focus()
    expect(document.activeElement).toBe(muteBtn)

    act(() => {
      vi.advanceTimersByTime(MATCH_REVEAL_DELAY_MS + 10)
    })
    expect(screen.getByTestId('match-lose')).toBeTruthy()
    expect(document.activeElement).not.toBe(muteBtn)

    // Focusing Play Again and resetting via executeReset also blurs active root button
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    const playAgainBtn = screen.getByTestId('rps-play-again-btn')
    playAgainBtn.focus()
    expect(document.activeElement).toBe(playAgainBtn)
    fireEvent.click(playAgainBtn)
    expect(screen.queryByTestId('match-lose')).toBeNull()
    expect(document.activeElement).not.toBe(playAgainBtn)
  })

  it('keeps AI personality label alongside WIN/TIE badges, updates AI tagline, and shows Final Point score', () => {
    const rngSpy = vi.spyOn(Math, 'random')
    render(<GameRps storageKey="best:rock-paper-scissors" />)

    // Switch AI to Tactician before play -> tagline and AI card label reflect Tactician
    fireEvent.click(screen.getByTestId('rps-ai-btn-tactician'))
    expect(screen.getByTestId('rps-ai-label').textContent).toBe('Tactician')
    expect(screen.getByTestId('rps-ai-tagline').textContent).toContain('Reads your last throw')

    // Round 1: Player Rock vs AI Paper -> AI wins; BOTH AI label AND WIN badge coexist
    rngSpy.mockReturnValue(AI_PAPER)
    fireEvent.click(screen.getAllByTestId('rps-choice')[0])
    act(() => {
      vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
    })
    expect(screen.getByTestId('rps-ai-label').textContent).toBe('Tactician')
    expect(screen.getByTestId('rps-ai-badge').textContent).toContain('Win')

    // Round 2: Player Rock vs AI Rock -> Tie; BOTH AI label AND TIE badge coexist
    // Tactician after player loss predicts player switches to scissors (beats paper) and plays rock on roll < 0.55
    rngSpy.mockReturnValue(0.1)
    fireEvent.click(screen.getAllByTestId('rps-choice')[0])
    act(() => {
      vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
    })
    expect(screen.getByTestId('rps-ai-label').textContent).toBe('Tactician')
    expect(screen.getByTestId('rps-ai-badge').textContent).toContain('Tie')
    expect(screen.getByTestId('rps-player-label').textContent).toBe('You')
    expect(screen.getByTestId('rps-player-badge').textContent).toContain('Tie')

    // Reach 2-2 Final Point in Fair mode to verify numeric score stays visible alongside Final Point
    fireEvent.click(screen.getByTestId('rps-ai-btn-fair'))
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    fireEvent.click(screen.getByTestId('rps-confirm-accept'))
    expect(screen.getByTestId('rps-ai-label').textContent).toBe('Fair')

    // 2 wins + 2 losses -> 2–2 Final Point
    rngSpy.mockReturnValue(AI_SCISSORS)
    for (let i = 0; i < 2; i++) {
      fireEvent.click(screen.getAllByTestId('rps-choice')[0])
      act(() => {
        vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
      })
    }
    rngSpy.mockReturnValue(AI_PAPER)
    for (let i = 0; i < 2; i++) {
      fireEvent.click(screen.getAllByTestId('rps-choice')[0])
      act(() => {
        vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
      })
    }
    const mp = screen.getByTestId('rps-match-point')
    expect(mp.textContent).toContain('2–2')
    expect(mp.textContent).toContain('Final Point')
  })

  it('renders final round summary, Gardener AI reaction, keyboard/pointer focus handoff, Tab trap, and Escape focus restoration', () => {
    const rngSpy = vi.spyOn(Math, 'random')
    render(<GameRps storageKey="best:rock-paper-scissors" />)

    // Win 1 round then open confirm modal via keyboard modality on mode-5
    rngSpy.mockReturnValue(AI_SCISSORS)
    fireEvent.click(screen.getAllByTestId('rps-choice')[0])
    act(() => {
      vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
    })

    const mode5Btn = screen.getByTestId('rps-mode-btn-5')
    fireEvent.keyDown(window, { key: 'Tab' }) // enter keyboard modality
    mode5Btn.focus()
    fireEvent.click(mode5Btn)
    const confirmDialog = screen.getByTestId('rps-confirm-overlay')
    expect(confirmDialog.getAttribute('role')).toBe('dialog')
    expect(confirmDialog.getAttribute('aria-modal')).toBe('true')
    // Keyboard modality hands initial focus directly to Keep Playing
    expect(document.activeElement).toBe(screen.getByTestId('rps-confirm-cancel'))

    // Tab traps focus inside confirm dialog
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(screen.getByTestId('rps-confirm-accept'))
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByTestId('rps-confirm-cancel'))

    // Escape after shield closes confirm dialog and restores focus to trigger
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('rps-confirm-overlay')).toBeNull()
    expect(document.activeElement).toBe(mode5Btn)

    // Pointer modality open clears stale trigger and blurs instead of auto-focusing modal button
    fireEvent.pointerDown(window)
    fireEvent.click(mode5Btn)
    expect(screen.getByTestId('rps-confirm-overlay')).toBeTruthy()
    expect(document.activeElement).not.toBe(screen.getByTestId('rps-confirm-cancel'))
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    fireEvent.click(screen.getByTestId('rps-confirm-cancel'), { detail: 1 })
    expect(screen.queryByTestId('rps-confirm-overlay')).toBeNull()
    expect(document.activeElement).not.toBe(mode5Btn)

    // Lose 3 rounds via keyboard -> Defeat modal hands initial focus to Play Again and traps Tab
    rngSpy.mockReturnValue(AI_PAPER)
    for (let i = 0; i < 3; i++) {
      fireEvent.keyDown(window, { key: 'r' }) // Rock loses to Paper (keyboard modality)
      act(() => {
        vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
      })
    }
    act(() => {
      vi.advanceTimersByTime(MATCH_REVEAL_DELAY_MS + 10)
    })

    const loseDialog = screen.getByTestId('match-lose')
    expect(loseDialog.getAttribute('role')).toBe('dialog')
    expect(loseDialog.getAttribute('aria-modal')).toBe('true')
    expect(screen.getByTestId('rps-modal-final-round').textContent).toBe('Final: Paper beats Rock')
    expect(screen.getByTestId('rps-modal-gardener').getAttribute('data-mood')).toBe('smug')
    expect(screen.getByTestId('rps-modal-reaction').textContent).toContain('rematch')
    expect(document.activeElement).toBe(screen.getByTestId('rps-play-again-btn'))

    // Tab traps inside match-over dialog between Play Again and Next game link
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(screen.getByTestId('overlay-next-game'))
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByTestId('rps-play-again-btn'))
  })

  it('blocks outside mode/AI clicks during confirm modal, N shortcut during 650ms reveal delay, and mode/AI clicks during 400ms match-over shield', () => {
    const rngSpy = vi.spyOn(Math, 'random')
    render(<GameRps storageKey="best:rock-paper-scissors" />)

    // Win 1 round, open confirm modal via mode-5
    rngSpy.mockReturnValue(AI_SCISSORS)
    fireEvent.click(screen.getAllByTestId('rps-choice')[0])
    act(() => {
      vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
    })
    fireEvent.click(screen.getByTestId('rps-mode-btn-5'))
    expect(screen.getByTestId('rps-confirm-overlay')).toBeTruthy()

    // While confirm modal is open, outside clicks on AI or Endless mode must be ignored
    fireEvent.click(screen.getByTestId('rps-ai-btn-tactician'))
    fireEvent.click(screen.getByTestId('rps-mode-btn-0'))
    expect(screen.getByTestId('rps-confirm-overlay').textContent).toContain('First to 5')

    // Cancel confirm modal after shield
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    fireEvent.click(screen.getByTestId('rps-confirm-cancel'))
    expect(screen.queryByTestId('rps-confirm-overlay')).toBeNull()

    // Win 2 more rounds to trigger 650ms reveal delay for match-win
    for (let i = 0; i < 2; i++) {
      fireEvent.click(screen.getAllByTestId('rps-choice')[0])
      act(() => {
        vi.advanceTimersByTime(SHOOT_BEAT_MS * 3 + 10)
      })
    }
    expect(screen.queryByTestId('match-win')).toBeNull()

    // During 650ms reveal delay, pressing N or clicking mode/AI must NOT cancel match-win modal
    fireEvent.keyDown(window, { key: 'n' })
    fireEvent.click(screen.getByTestId('rps-mode-btn-5'))
    fireEvent.click(screen.getByTestId('rps-ai-btn-trickster'))
    expect(screen.queryByTestId('rps-confirm-overlay')).toBeNull()

    // Advance past 650ms -> match-win modal opens reliably
    act(() => {
      vi.advanceTimersByTime(MATCH_REVEAL_DELAY_MS + 10)
    })
    expect(screen.getByTestId('match-win')).toBeTruthy()

    // Within 400ms overlay shield, mode/AI clicks must be blocked
    fireEvent.click(screen.getByTestId('rps-mode-btn-5'))
    fireEvent.click(screen.getByTestId('rps-ai-btn-trickster'))
    expect(screen.getByTestId('match-win')).toBeTruthy()
    expect(screen.getByTestId('rps-mode-btn-3').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('rps-ai-btn-fair').getAttribute('aria-pressed')).toBe('true')

    // After 400ms shield expires, switching mode/AI resets cleanly
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    fireEvent.click(screen.getByTestId('rps-ai-btn-trickster'))
    expect(screen.queryByTestId('match-win')).toBeNull()
    expect(screen.getByTestId('rps-ai-btn-trickster').getAttribute('aria-pressed')).toBe('true')
  })
})
