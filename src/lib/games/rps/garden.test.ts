import { describe, expect, it } from 'vitest'
import { MOVES, judge, type Move } from './engine'
import {
  AI_PERSONALITIES,
  DEFAULT_PERSONALITY,
  DEFAULT_TARGET,
  MATCH_MODES,
  MAX_HISTORY,
  RPS_COLORS,
  SHOOT_BEATS,
  counterOf,
  createDuelSession,
  formatDailyThreeCopy,
  formatFinalRoundSummary,
  formatGardenerReaction,
  formatOutcomeBanner,
  formatOutcomeDetail,
  gardenerMood,
  hasProgressInMatch,
  isMatchComplete,
  isMatchPoint,
  nextStreak,
  pickAiMove,
  resetDuelForMode,
  resolveGardenRound,
  type RoundRecord,
} from './garden'

const rngSeq = (vals: number[]) => {
  let i = 0
  return () => vals[i++ % vals.length]
}

const rngForMove = (move: Move) => () => (MOVES.indexOf(move) + 0.1) / MOVES.length

describe('Botanical Duel Table pure logic', () => {
  it('defaults to First to 3 and Fair AI personality', () => {
    const s = createDuelSession()
    expect(s.target).toBe(3)
    expect(DEFAULT_TARGET).toBe(3)
    expect(s.personality).toBe('fair')
    expect(DEFAULT_PERSONALITY).toBe('fair')
    expect(MATCH_MODES.map((m) => m.target)).toEqual([3, 5, 0])
    expect(MATCH_MODES.map((m) => m.shortLabel)).toEqual(['To 3', 'To 5', '∞'])
    expect(SHOOT_BEATS).toEqual(['Rock', 'Paper', 'Shoot!'])
    expect(AI_PERSONALITIES.map((p) => p.id)).toEqual(['fair', 'tactician', 'trickster'])
  })

  it('formats final round summary and personality-matched Gardener AI reactions', () => {
    expect(formatFinalRoundSummary(null)).toBeNull()
    expect(
      formatFinalRoundSummary({ id: 4, player: 'rock', computer: 'paper', outcome: 'lose' }),
    ).toBe('Final: Paper beats Rock')
    expect(
      formatFinalRoundSummary({ id: 3, player: 'scissors', computer: 'paper', outcome: 'win' }),
    ).toBe('Final: Scissors beats Paper')

    for (const ai of AI_PERSONALITIES) {
      const winLine = formatGardenerReaction('player', ai.id)
      const loseLine = formatGardenerReaction('computer', ai.id)
      expect(winLine.length).toBeGreaterThan(8)
      expect(loseLine.length).toBeGreaterThan(8)
      expect(winLine).not.toBe(loseLine)
    }
  })

  it('counterOf forms a complete rock-paper-scissors winning cycle', () => {
    for (const m of MOVES) {
      const c = counterOf(m)
      expect(judge(c, m)).toBe('win')
      expect(judge(m, c)).toBe('lose')
      expect(judge(m, m)).toBe('draw')
    }
  })

  it('formats unambiguous win, lose, and draw copy', () => {
    expect(formatOutcomeDetail('rock', 'scissors', 'win')).toBe('Rock beats Scissors')
    expect(formatOutcomeDetail('rock', 'paper', 'lose')).toBe('Paper beats Rock')
    expect(formatOutcomeDetail('paper', 'paper', 'draw')).toBe('Both picked Paper')

    expect(formatOutcomeBanner('rock', 'scissors', 'win')).toBe('You Win! Rock beats Scissors')
    expect(formatOutcomeBanner('rock', 'paper', 'lose')).toBe('You Lose — Paper beats Rock')
    expect(formatOutcomeBanner('paper', 'paper', 'draw')).toBe('Draw — Both picked Paper')
  })

  it('Fair AI is pure uniform random regardless of history', () => {
    const history: RoundRecord[] = [
      { id: 1, player: 'rock', computer: 'scissors', outcome: 'win' },
      { id: 2, player: 'rock', computer: 'scissors', outcome: 'win' },
    ]
    expect(pickAiMove('fair', history, rngForMove('rock'))).toBe('rock')
    expect(pickAiMove('fair', history, rngForMove('paper'))).toBe('paper')
    expect(pickAiMove('fair', history, rngForMove('scissors'))).toBe('scissors')
  })

  it('Tactician AI counters win-stay and lose-shift tendencies deterministically', () => {
    const afterWin: RoundRecord[] = [{ id: 1, player: 'rock', computer: 'scissors', outcome: 'win' }]
    // Low roll (< 0.55) counters player's repeat of rock -> paper
    expect(pickAiMove('tactician', afterWin, () => 0.1)).toBe('paper')

    const afterLose: RoundRecord[] = [{ id: 1, player: 'rock', computer: 'paper', outcome: 'lose' }]
    // Expects player to switch to scissors (beats AI's paper) -> Tactician plays rock
    expect(pickAiMove('tactician', afterLose, () => 0.1)).toBe('rock')

    const afterDraw: RoundRecord[] = [
      { id: 1, player: 'scissors', computer: 'paper', outcome: 'win' },
      { id: 2, player: 'scissors', computer: 'scissors', outcome: 'draw' },
    ]
    // Player favors scissors -> Tactician counters with rock on roll < 0.48
    expect(pickAiMove('tactician', afterDraw, () => 0.2)).toBe('rock')
  })

  it('Trickster AI anticipates counters and executes repeat feints', () => {
    const history: RoundRecord[] = [{ id: 1, player: 'rock', computer: 'paper', outcome: 'lose' }]
    // Expects player to counter paper with scissors -> Trickster plays rock (roll < 0.52)
    expect(pickAiMove('trickster', history, () => 0.2)).toBe('rock')
    // Surprise repeat feint (0.52 <= roll < 0.8) -> repeats paper
    expect(pickAiMove('trickster', history, () => 0.65)).toBe('paper')
    // Fallback random (>= 0.8) -> uses second rng draw
    expect(pickAiMove('trickster', history, rngSeq([0.9, 0.7]))).toBe('scissors')
  })

  it('streak climbs on win, stays intact on draw, and resets on loss', () => {
    expect(nextStreak(0, 'win')).toBe(1)
    expect(nextStreak(2, 'win')).toBe(3)
    expect(nextStreak(3, 'draw')).toBe(3)
    expect(nextStreak(0, 'draw')).toBe(0)
    expect(nextStreak(4, 'lose')).toBe(0)
  })

  it('resolveGardenRound preserves streak on draw, caps history to 5, and tracks bestStreakInMatch', () => {
    let s = createDuelSession(3, 'fair')
    expect(hasProgressInMatch(s)).toBe(false)

    // Win 1
    s = resolveGardenRound(s, 'rock', rngForMove('scissors')).next
    expect(s.streak).toBe(1)
    expect(s.match).toEqual({ p: 1, c: 0 })
    expect(hasProgressInMatch(s)).toBe(true)

    // Win 2
    s = resolveGardenRound(s, 'paper', rngForMove('rock')).next
    expect(s.streak).toBe(2)
    expect(s.bestStreakInMatch).toBe(2)
    expect(isMatchPoint(s.match, s.target)).toBe('player')

    // Draw keeps streak intact at 2 and does not alter match score
    s = resolveGardenRound(s, 'scissors', rngForMove('scissors')).next
    expect(s.streak).toBe(2)
    expect(s.match).toEqual({ p: 2, c: 0 })

    // Lose resets streak to 0, keeps bestStreakInMatch at 2
    s = resolveGardenRound(s, 'rock', rngForMove('paper')).next
    expect(s.streak).toBe(0)
    expect(s.bestStreakInMatch).toBe(2)
    expect(s.match).toEqual({ p: 2, c: 1 })

    // More draws push history length to MAX_HISTORY cap (5)
    s = resolveGardenRound(s, 'rock', rngForMove('rock')).next
    s = resolveGardenRound(s, 'paper', rngForMove('paper')).next
    expect(s.history).toHaveLength(MAX_HISTORY)
    expect(s.history[s.history.length - 1].id).toBe(6)
  })

  it('mode switch cleanly resets match score, streak, best streak, and history', () => {
    let s = createDuelSession(3, 'fair')
    s = resolveGardenRound(s, 'rock', rngForMove('scissors')).next
    s = resolveGardenRound(s, 'rock', rngForMove('scissors')).next
    expect(s.streak).toBe(2)
    expect(s.match.p).toBe(2)

    const reset = resetDuelForMode(5, 'tactician')
    expect(reset.target).toBe(5)
    expect(reset.personality).toBe('tactician')
    expect(reset.match).toEqual({ p: 0, c: 0 })
    expect(reset.streak).toBe(0)
    expect(reset.bestStreakInMatch).toBe(0)
    expect(reset.history).toEqual([])
    expect(reset.last).toBeNull()
  })

  it('detects match point and match completion accurately across modes', () => {
    expect(isMatchComplete({ p: 3, c: 1 }, 3)).toBe('player')
    expect(isMatchComplete({ p: 2, c: 3 }, 3)).toBe('computer')
    expect(isMatchComplete({ p: 99, c: 99 }, 0)).toBeNull()

    expect(isMatchPoint({ p: 2, c: 1 }, 3)).toBe('player')
    expect(isMatchPoint({ p: 1, c: 2 }, 3)).toBe('computer')
    expect(isMatchPoint({ p: 2, c: 2 }, 3)).toBe('both')
    expect(isMatchPoint({ p: 3, c: 2 }, 3)).toBeNull()
    expect(isMatchPoint({ p: 2, c: 2 }, 0)).toBeNull()
  })

  it('derives expressive Gardener AI moods across game phases', () => {
    expect(gardenerMood('idle', null, null, null)).toBe('idle')
    expect(gardenerMood('suspense', null, null, null)).toBe('tense')
    expect(gardenerMood('idle', null, 'player', null)).toBe('tense')
    expect(gardenerMood('result', 'win', null, null)).toBe('shocked')
    expect(gardenerMood('result', 'lose', null, null)).toBe('smug')
    expect(gardenerMood('result', 'draw', null, null)).toBe('idle')
    expect(gardenerMood('result', 'win', null, 'player')).toBe('shocked')
    expect(gardenerMood('result', 'lose', null, 'computer')).toBe('smug')
  })

  it('formats accurate Daily Three progress without contradictory one-more phrasing', () => {
    expect(formatDailyThreeCopy(0)).toBe('Daily Three: 0/3 today · 3 more games to go')
    expect(formatDailyThreeCopy(1)).toBe('Daily Three: 1/3 today · 2 more games to go')
    expect(formatDailyThreeCopy(2)).toBe('Daily Three: 2/3 today · 1 more game to go')
    expect(formatDailyThreeCopy(3)).toBe('Daily Three complete (3/3 today)')
    expect(formatDailyThreeCopy(5)).toBe('Daily Three complete (3/3 today)')
    for (let n = 0; n <= 4; n++) {
      expect(formatDailyThreeCopy(n)).not.toContain('one more?')
    }
  })

  it('exposes WCAG & CVD safe palette tokens with high win-vs-lose contrast separation', () => {
    const hexToRgb = (hex: string): [number, number, number] => {
      const h = hex.replace('#', '')
      return [
        parseInt(h.slice(0, 2), 16) / 255,
        parseInt(h.slice(2, 4), 16) / 255,
        parseInt(h.slice(4, 6), 16) / 255,
      ]
    }
    const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    const lum = (hex: string) => {
      const [r, g, b] = hexToRgb(hex).map(lin)
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const cr = (a: string, b: string) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
      return (hi + 0.05) / (lo + 0.05)
    }

    expect(cr(RPS_COLORS.inkDeep, RPS_COLORS.paper)).toBeGreaterThanOrEqual(4.5)
    expect(cr(RPS_COLORS.inkSoft, RPS_COLORS.tableMat)).toBeGreaterThanOrEqual(4.5)
    expect(cr(RPS_COLORS.winInk, RPS_COLORS.winBg)).toBeGreaterThanOrEqual(4.5)
    expect(cr(RPS_COLORS.loseInk, RPS_COLORS.loseBg)).toBeGreaterThanOrEqual(4.5)
    expect(cr(RPS_COLORS.drawInk, RPS_COLORS.drawBg)).toBeGreaterThanOrEqual(4.5)
    expect(cr(RPS_COLORS.primaryBtnInk, RPS_COLORS.primaryBtnBg)).toBeGreaterThanOrEqual(4.5)
    expect(cr(RPS_COLORS.winBadgeInk, RPS_COLORS.winBadgeBg)).toBeGreaterThanOrEqual(4.5)
    expect(cr(RPS_COLORS.loseBadgeInk, RPS_COLORS.loseBadgeBg)).toBeGreaterThanOrEqual(4.5)
    expect(cr(RPS_COLORS.btnDisabledInk, RPS_COLORS.btnDisabledBg)).toBeGreaterThanOrEqual(4.5)
    expect(cr(RPS_COLORS.btnDisabledBorder, RPS_COLORS.btnDisabledBg)).toBeGreaterThanOrEqual(3.0)
    expect(cr(RPS_COLORS.readyStroke, RPS_COLORS.readyBg)).toBeGreaterThanOrEqual(4.5)
    expect(cr(RPS_COLORS.dimCardInk, RPS_COLORS.dimCardBg)).toBeGreaterThanOrEqual(4.5)
    expect(cr(RPS_COLORS.dimCardSoftInk, RPS_COLORS.dimCardBg)).toBeGreaterThanOrEqual(4.5)
    expect(cr(RPS_COLORS.dimCardBorder, RPS_COLORS.dimCardBg)).toBeGreaterThanOrEqual(3.0)
    expect(cr(RPS_COLORS.panelBorder, RPS_COLORS.paper)).toBeGreaterThanOrEqual(3.0)
    expect(cr(RPS_COLORS.focusRingDark, RPS_COLORS.focusRingLight)).toBeGreaterThanOrEqual(3.0)
  })
})
