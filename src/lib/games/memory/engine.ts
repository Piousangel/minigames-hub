/**
 * 정원 친구 8종(#280 리마스터 — 과일 이모지 대신 손그림 SVG). 순서는 리마스터 전 MEMORY_EMOJI 자리와 1:1이라
 * 같은 rng면 쌍 배치가 그대로다(셔플 불변, 테스트로 고정). 카드 종류는 저장되지 않는다(이번 판 메모리만).
 */
export const MEMORY_KINDS = ['sunflower', 'tulip', 'ladybug', 'bee', 'snail', 'mushroom', 'butterfly', 'acorn'] as const
export type MemoryKind = (typeof MEMORY_KINDS)[number]

/** 접근성 이름(aria-label)·결과 꽃다발 이름표 */
export const MEMORY_NAMES: Record<string, string> = {
  sunflower: 'Sunflower',
  tulip: 'Tulip',
  ladybug: 'Ladybug',
  bee: 'Bee',
  snail: 'Snail',
  mushroom: 'Mushroom',
  butterfly: 'Butterfly',
  acorn: 'Acorn',
}

export type Rng = () => number

export interface MemoryCard {
  id: number
  /** 짝을 가르는 값(MEMORY_KINDS 중 하나, 테스트 미니 판은 임의 문자열) */
  kind: string
  matched: boolean
}

export interface MemoryState {
  cards: MemoryCard[]
  faceUp: number[] // 미매치 상태로 뒤집힌 카드 인덱스 (0~2개)
  moves: number
  won: boolean
  /** 꽃길 연속: 틀리지 않고 연달아 맞힌 쌍 수(틀리면 0). 점수와 무관한 연출용. */
  streak: number
  /** 이번 판 최장 연속 */
  bestStreak: number
  /** 맞힌 순서대로 종류 — 결과 꽃다발 */
  matchOrder: string[]
}

export function newMemoryGame(rng: Rng): MemoryState {
  const deck = [...MEMORY_KINDS, ...MEMORY_KINDS].map((kind, i): MemoryCard => ({ id: i, kind, matched: false }))
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return { cards: deck, faceUp: [], moves: 0, won: false, streak: 0, bestStreak: 0, matchOrder: [] }
}

export function flip(state: MemoryState, index: number): MemoryState {
  if (state.won) return state
  const card = state.cards[index]
  if (!card || card.matched || state.faceUp.includes(index)) return state
  if (state.faceUp.length >= 2) return state // 컴포넌트가 clearMismatch 후 다시 flip
  const faceUp = [...state.faceUp, index]
  if (faceUp.length < 2) return { ...state, faceUp }
  const [a, b] = faceUp
  const moves = state.moves + 1
  if (state.cards[a].kind === state.cards[b].kind) {
    const cards = state.cards.map((c, i) => (i === a || i === b ? { ...c, matched: true } : c))
    const streak = state.streak + 1
    return {
      cards,
      faceUp: [],
      moves,
      won: cards.every((c) => c.matched),
      streak,
      bestStreak: Math.max(state.bestStreak, streak),
      matchOrder: [...state.matchOrder, state.cards[a].kind],
    }
  }
  return { ...state, faceUp, moves, streak: 0 }
}

export function clearMismatch(state: MemoryState): MemoryState {
  if (state.faceUp.length < 2) return state
  return { ...state, faceUp: [] }
}

/** 실수 없이 다 맞히면 쌍 수만큼의 moves(= 이론상 최저). 결과 화면의 '다음 목표' 기준. */
export const PERFECT_MOVES = MEMORY_KINDS.length

/** 꽃길 연속 음 단계 상한(그 뒤로는 같은 음). */
export const MAX_STREAK_STEP = 5
/** 장조 5음 음계(반음): 도·레·미·솔·라·높은 도 */
const STREAK_SEMITONES = [0, 2, 4, 7, 9, 12]

/** 맞힘 음 높이 배율: 연속 1쌍째는 원래 음, 2쌍째부터 한 단계씩(상한 MAX_STREAK_STEP). */
export function streakPitch(streak: number): number {
  const step = Math.max(0, Math.min(MAX_STREAK_STEP, Math.floor(streak) - 1))
  return 2 ** (STREAK_SEMITONES[step] / 12)
}

export type WinKind = 'first' | 'best' | 'tie' | 'short'

export interface WinSummary {
  kind: WinKind
  moves: number
  /** 이 판 전 최고 기록(0 = 기록 없음) */
  prevBest: number
  /** moves - prevBest. best면 음수(줄인 만큼), short면 양수(모자란 만큼), 그 밖엔 0 */
  gap: number
  perfect: boolean
}

/**
 * 판을 다 맞힌 순간의 결과 요약. 점수 체계(최소 moves = Best)는 그대로 두고 결과 화면 문구만 고른다.
 */
export function winSummary(moves: number, prevBest: number): WinSummary {
  const perfect = moves <= PERFECT_MOVES
  if (!(prevBest > 0)) return { kind: 'first', moves, prevBest: 0, gap: 0, perfect }
  if (moves < prevBest) return { kind: 'best', moves, prevBest, gap: moves - prevBest, perfect }
  if (moves === prevBest) return { kind: 'tie', moves, prevBest, gap: 0, perfect }
  return { kind: 'short', moves, prevBest, gap: moves - prevBest, perfect }
}
