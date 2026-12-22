// Botanical Duel Table — Rock Paper Scissors pure engine, AI personalities,
// copy formatters, streak/match rules, and WCAG/CVD-verified color tokens.
// Pure & deterministic: every random draw uses injected Rng; zero DOM/storage access.

import { MOVES, computerMove, judge, type Move, type Outcome, type Rng } from './engine'

export { MOVES, judge, type Move, type Outcome, type Rng }

export type MatchTarget = 3 | 5 | 0
export type AiPersonality = 'fair' | 'tactician' | 'trickster'
export type DuelPhase = 'idle' | 'suspense' | 'result'
export type GardenerMood = 'idle' | 'tense' | 'shocked' | 'smug'
export type MatchPointState = 'player' | 'computer' | 'both' | null

export interface MatchScore {
  p: number
  c: number
}

export interface RoundRecord {
  id: number
  player: Move
  computer: Move
  outcome: Outcome
}

export interface DuelSession {
  target: MatchTarget
  personality: AiPersonality
  match: MatchScore
  streak: number
  bestStreakInMatch: number
  last: RoundRecord | null
  history: readonly RoundRecord[]
  roundSeq: number
}

export const DEFAULT_TARGET: MatchTarget = 3
export const DEFAULT_PERSONALITY: AiPersonality = 'fair'

export const SHOOT_BEAT_MS = 210
export const SHOOT_BEATS = ['Rock', 'Paper', 'Shoot!'] as const
export const MATCH_REVEAL_DELAY_MS = 650
export const REDUCED_MATCH_REVEAL_MS = 200
export const OVERLAY_SHIELD_MS = 400
export const MAX_HISTORY = 5

export const MOVE_META: Record<
  Move,
  {
    label: string
    numKey: string
    letterKey: string
    beats: Move
  }
> = {
  rock: { label: 'Rock', numKey: '1', letterKey: 'R', beats: 'scissors' },
  paper: { label: 'Paper', numKey: '2', letterKey: 'P', beats: 'rock' },
  scissors: { label: 'Scissors', numKey: '3', letterKey: 'S', beats: 'paper' },
}

export const MATCH_MODES: readonly { target: MatchTarget; label: string; shortLabel: string }[] = [
  { target: 3, label: 'First to 3', shortLabel: 'To 3' },
  { target: 5, label: 'First to 5', shortLabel: 'To 5' },
  { target: 0, label: 'Endless', shortLabel: '∞' },
] as const

export const AI_PERSONALITIES: readonly {
  id: AiPersonality
  label: string
  tagline: string
  ribbonKey: 'ribbonFair' | 'ribbonTactician' | 'ribbonTrickster'
}[] = [
  {
    id: 'fair',
    label: 'Fair',
    tagline: 'Pure 1/3 random throws — zero memory.',
    ribbonKey: 'ribbonFair',
  },
  {
    id: 'tactician',
    label: 'Tactician',
    tagline: 'Reads your last throw and recent habits.',
    ribbonKey: 'ribbonTactician',
  },
  {
    id: 'trickster',
    label: 'Trickster',
    tagline: 'Anticipates counters and springs mind-game traps.',
    ribbonKey: 'ribbonTrickster',
  },
] as const

/**
 * Botanical Duel Table palette — verified >= 4.5:1 for all text pairs and
 * >= 3.0:1 for all non-text UI boundaries across Normal, Protan, Deutan, and Tritan.
 * Win (deep teal) vs Lose (warm crimson) maintains Deutan Delta-E >= 46.
 */
export const RPS_COLORS = {
  paper: '#fffaf0',
  panelBg: '#faf1e0',
  panelBorder: '#875e36',
  tableMat: '#f3e7d0',
  cardBg: '#fffaf0',
  cardBorder: '#875e36',
  pillBg: '#fff8eb',
  pillBorder: '#875e36',
  inkDeep: '#3b2412',
  inkSoft: '#5c3b1e',

  woodOuter: '#6e4522',
  woodFrame: '#c49660',
  woodShadow: '#4a2c12',

  focusRingLight: '#fffaf0',
  focusRingDark: '#1b2b48',

  btnBg: '#fff6e4',
  btnBorder: '#855a34',
  btnInk: '#3b2412',
  btnActiveBg: '#3b2412',
  btnActiveBorder: '#241408',
  btnActiveInk: '#fffaf0',
  btnDisabledBg: '#f6efe2',
  btnDisabledBorder: '#855a34',
  btnDisabledInk: '#5c3b1e',

  primaryBtnBg: '#0d615c',
  primaryBtnInk: '#fffdf7',
  primaryBtnShadow: '#073b38',

  accentBtnBg: '#9e2624',
  accentBtnInk: '#fffdf7',
  accentBtnShadow: '#611412',

  winBg: '#dff3f2',
  winBorder: '#0c5c5c',
  winInk: '#084c4c',
  winBadgeBg: '#0b5c63',
  winBadgeInk: '#fffdf7',

  loseBg: '#fce8e4',
  loseBorder: '#a12522',
  loseInk: '#851b19',
  loseBadgeBg: '#9e2422',
  loseBadgeInk: '#fffdf7',

  drawBg: '#efe3cc',
  drawBorder: '#785a3a',
  drawInk: '#4e351e',
  drawBadgeBg: '#59422b',
  drawBadgeInk: '#fffdf7',

  dimCardBg: '#e8dbc4',
  dimCardBorder: '#735130',
  dimCardInk: '#472d17',
  dimCardSoftInk: '#593a1e',

  matchPointBg: '#fde8c2',
  matchPointBorder: '#8a4f00',
  matchPointInk: '#663800',

  streakBg: '#fcecc4',
  streakBorder: '#8a5000',
  streakInk: '#633800',

  pipEmptyBg: '#e6d6b8',
  pipEmptyBorder: '#7a5838',
  pipPlayerFill: '#0b5c63',
  pipAiFill: '#9e2422',

  pickedBg: '#f6e7c8',
  pickedBorder: '#3b2412',
  choiceKeyBg: '#efe1c6',
  choiceKeyBorder: '#855a34',
  choiceKeyInk: '#4a2f18',

  overlayBackdrop: '#efe2c8',
  overlayCardBg: '#fff8ea',
  overlayCardBorder: '#5b3a1e',
  overlayCardShadow: '#3a2410',

  readyBg: '#f7eedc',
  readyStroke: '#4a2f18',
  readyShade: '#b89b72',

  rockFill: '#d8dfe6',
  rockStroke: '#2c3a47',
  rockShade: '#9aa9b8',
  paperFill: '#edf5e4',
  paperStroke: '#1b5440',
  paperShade: '#b7d4be',
  scissorsFill: '#fce9c8',
  scissorsStroke: '#6b3a08',
  scissorsShade: '#dfa954',

  hatStraw: '#e8c170',
  hatStroke: '#5b3a1e',
  skinTone: '#f9dcc2',
  cheekRosy: '#f1b6a7',
  leafGreen: '#2d7a4f',
  ribbonFair: '#0b5c63',
  ribbonTactician: '#1d4ea3',
  ribbonTrickster: '#6b2780',
} as const

/** Move that defeats `move`. */
export function counterOf(move: Move): Move {
  if (move === 'rock') return 'paper'
  if (move === 'paper') return 'scissors'
  return 'rock'
}

function mostFrequentPlayerMove(history: readonly RoundRecord[]): Move | null {
  if (history.length === 0) return null
  const counts: Record<Move, number> = { rock: 0, paper: 0, scissors: 0 }
  for (const r of history) counts[r.player] += 1
  const entries = MOVES.map((m) => [m, counts[m]] as const).sort((a, b) => b[1] - a[1])
  if (entries[0][1] > entries[1][1]) return entries[0][0]
  return null
}

/**
 * Deterministic AI throw selector for all 3 personalities:
 * - fair: genuine uniform 1/3 random (never reads history)
 * - tactician: exploits win-stay / lose-shift habits + recent frequency bias
 * - trickster: level-2 counter-counter play + deceptive double-down feints
 */
export function pickAiMove(
  personality: AiPersonality,
  history: readonly RoundRecord[],
  rng: Rng,
): Move {
  if (personality === 'fair' || history.length === 0) {
    return computerMove(rng)
  }

  const last = history[history.length - 1]
  const roll = rng()

  if (personality === 'tactician') {
    const freqMove = mostFrequentPlayerMove(history)
    if (last.outcome === 'win') {
      // Players who just won often repeat their winning throw.
      if (roll < 0.55) return counterOf(last.player)
      if (roll < 0.8 && freqMove) return counterOf(freqMove)
      return computerMove(rng)
    }
    if (last.outcome === 'lose') {
      // Players who just lost often switch to what would beat the AI's last throw.
      const predictedSwitch = counterOf(last.computer)
      if (roll < 0.55) return counterOf(predictedSwitch)
      if (roll < 0.8 && freqMove) return counterOf(freqMove)
      return computerMove(rng)
    }
    // After a draw, lean on the player's most frequent throw if any.
    if (freqMove && roll < 0.48) return counterOf(freqMove)
    return computerMove(rng)
  }

  // Trickster: expects the player to counter the AI's last move, so counters that counter.
  const expectedPlayerCounter = counterOf(last.computer)
  if (roll < 0.52) return counterOf(expectedPlayerCounter)
  if (roll < 0.8) return last.computer // surprise repeat feint
  return computerMove(rng)
}

/**
 * Streak policy: consecutive wins climb on 'win', stay intact on 'draw',
 * and reset to 0 on 'lose'.
 */
export function nextStreak(currentStreak: number, outcome: Outcome): number {
  if (outcome === 'win') return currentStreak + 1
  if (outcome === 'draw') return currentStreak
  return 0
}

export function isMatchComplete(
  match: MatchScore,
  target: MatchTarget,
): 'player' | 'computer' | null {
  if (target === 0) return null
  if (match.p >= target) return 'player'
  if (match.c >= target) return 'computer'
  return null
}

export function isMatchPoint(match: MatchScore, target: MatchTarget): MatchPointState {
  if (target === 0) return null
  if (match.p >= target || match.c >= target) return null
  const pAt = match.p === target - 1
  const cAt = match.c === target - 1
  if (pAt && cAt) return 'both'
  if (pAt) return 'player'
  if (cAt) return 'computer'
  return null
}

export function createDuelSession(
  target: MatchTarget = DEFAULT_TARGET,
  personality: AiPersonality = DEFAULT_PERSONALITY,
): DuelSession {
  return {
    target,
    personality,
    match: { p: 0, c: 0 },
    streak: 0,
    bestStreakInMatch: 0,
    last: null,
    history: [],
    roundSeq: 0,
  }
}

/** Switching mode or opponent cleanly resets match score, streak, and read history. */
export function resetDuelForMode(
  target: MatchTarget,
  personality: AiPersonality,
): DuelSession {
  return createDuelSession(target, personality)
}

export function hasProgressInMatch(session: DuelSession): boolean {
  if (isMatchComplete(session.match, session.target) !== null) return false
  return session.match.p > 0 || session.match.c > 0 || session.history.length > 0
}

export function resolveGardenRound(
  session: DuelSession,
  playerMove: Move,
  rng: Rng,
): { next: DuelSession; round: RoundRecord } {
  const computer = pickAiMove(session.personality, session.history, rng)
  const outcome = judge(playerMove, computer)
  const roundSeq = session.roundSeq + 1
  const round: RoundRecord = { id: roundSeq, player: playerMove, computer, outcome }
  const streak = nextStreak(session.streak, outcome)
  const bestStreakInMatch = Math.max(session.bestStreakInMatch, streak)
  const match: MatchScore = {
    p: session.match.p + (outcome === 'win' ? 1 : 0),
    c: session.match.c + (outcome === 'lose' ? 1 : 0),
  }
  const history = [...session.history, round].slice(-MAX_HISTORY)
  return {
    round,
    next: {
      ...session,
      match,
      streak,
      bestStreakInMatch,
      last: round,
      history,
      roundSeq,
    },
  }
}

export function formatOutcomeDetail(player: Move, computer: Move, outcome: Outcome): string {
  const p = MOVE_META[player].label
  const c = MOVE_META[computer].label
  if (outcome === 'win') return `${p} beats ${c}`
  if (outcome === 'lose') return `${c} beats ${p}`
  return `Both picked ${p}`
}

/** Clear, unambiguous outcome banner: e.g. "You Win! Rock beats Scissors". */
export function formatOutcomeBanner(player: Move, computer: Move, outcome: Outcome): string {
  const detail = formatOutcomeDetail(player, computer, outcome)
  if (outcome === 'win') return `You Win! ${detail}`
  if (outcome === 'lose') return `You Lose — ${detail}`
  return `Draw — ${detail}`
}

export function gardenerMood(
  phase: DuelPhase,
  outcome: Outcome | null,
  matchPoint: MatchPointState,
  matchWinner: 'player' | 'computer' | null,
): GardenerMood {
  if (matchWinner === 'player') return 'shocked'
  if (matchWinner === 'computer') return 'smug'
  if (phase === 'suspense') return 'tense'
  if (phase === 'result') {
    if (outcome === 'win') return 'shocked'
    if (outcome === 'lose') return 'smug'
  }
  if (matchPoint !== null) return 'tense'
  return 'idle'
}

/** Accurate Daily Three progress copy with zero contradictory "— one more?" phrasing. */
export function formatDailyThreeCopy(playedToday: number): string {
  const count = Math.max(0, Math.floor(playedToday))
  if (count >= 3) return 'Daily Three complete (3/3 today)'
  const rem = 3 - count
  return `Daily Three: ${count}/3 today · ${rem} more ${rem === 1 ? 'game' : 'games'} to go`
}

/** Concise final-round summary shown inside match-complete overlays (e.g. "Final: Paper beats Rock"). */
export function formatFinalRoundSummary(last: RoundRecord | null): string | null {
  if (!last) return null
  return `Final: ${formatOutcomeDetail(last.player, last.computer, last.outcome)}`
}

const GARDENER_REACTIONS: Record<'player' | 'computer', Record<AiPersonality, string>> = {
  player: {
    fair: 'Clean read — well played!',
    tactician: 'Outsmarted my notes — sharp duel!',
    trickster: 'You saw right through my feints!',
  },
  computer: {
    fair: 'Good harvest! Ready for a rematch?',
    tactician: 'Read your rhythm right to the finish!',
    trickster: 'Caught in the garden trap — try again?',
  },
}

/** Short personality-matched Gardener AI reaction shown on match-complete overlays. */
export function formatGardenerReaction(
  winner: 'player' | 'computer',
  personality: AiPersonality,
): string {
  return GARDENER_REACTIONS[winner][personality]
}
