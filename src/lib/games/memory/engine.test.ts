import { describe, expect, it } from 'vitest'
import {
  clearMismatch,
  flip,
  MAX_STREAK_STEP,
  MEMORY_KINDS,
  MEMORY_NAMES,
  newMemoryGame,
  PERFECT_MOVES,
  streakPitch,
  winSummary,
  type MemoryState,
} from './engine'

// 4장짜리 미니 상태로 flip 로직을 검증 (엔진은 카드 수에 무관)
const mini = (): MemoryState => ({
  cards: [
    { id: 0, kind: 'A', matched: false },
    { id: 1, kind: 'A', matched: false },
    { id: 2, kind: 'B', matched: false },
    { id: 3, kind: 'B', matched: false },
  ],
  faceUp: [],
  moves: 0,
  won: false,
  streak: 0,
  bestStreak: 0,
  matchOrder: [],
})

// 6장(3쌍): 맞힘·틀림·맞힘 순서를 검증하는 미니 상태
const mini3 = (): MemoryState => ({
  ...mini(),
  cards: [...mini().cards, { id: 4, kind: 'C', matched: false }, { id: 5, kind: 'C', matched: false }],
})
const pair = (s: MemoryState, a: number, b: number) => clearMismatch(flip(flip(s, a), b))

describe('newMemoryGame', () => {
  it('8쌍 16장, 정원 친구 종류당 정확히 2장이다(이모지 0)', () => {
    const s = newMemoryGame(() => 0)
    expect(s.cards).toHaveLength(16)
    expect(MEMORY_KINDS).toHaveLength(8)
    for (const k of MEMORY_KINDS) {
      expect(s.cards.filter((c) => c.kind === k)).toHaveLength(2)
      expect(MEMORY_NAMES[k]).toMatch(/^[A-Z][a-z]+$/) // 접근성 이름: 영어 한 단어
    }
    expect(s.cards.every((c) => /^[a-z]+$/.test(c.kind))).toBe(true)
    expect(s.moves).toBe(0)
    expect(s.streak).toBe(0)
    expect(s.bestStreak).toBe(0)
    expect(s.matchOrder).toEqual([])
  })
  // #280 호환: 셔플은 그대로 — 리마스터 전 엔진(MEMORY_EMOJI 순서)으로 뽑은 쌍 번호 배치와 같아야 한다
  it('같은 rng면 리마스터 전과 같은 쌍 배치(셔플 불변)', () => {
    const layout = (rng: () => number) => newMemoryGame(rng).cards.map((c) => MEMORY_KINDS.indexOf(c.kind as never))
    expect(layout(() => 0)).toEqual([1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3, 4, 5, 6, 7, 0])
    let x = 42
    const lcg = () => (x = (x * 16807) % 2147483647) / 2147483647
    expect(layout(lcg)).toEqual([5, 5, 6, 4, 6, 7, 1, 0, 3, 1, 2, 4, 3, 2, 7, 0])
  })
  it('같은 rng 시퀀스면 같은 배치가 나온다 (rng 주입 셔플)', () => {
    expect(newMemoryGame(() => 0)).toEqual(newMemoryGame(() => 0))
  })
})

describe('flip', () => {
  it('첫 장은 faceUp에 쌓이고 moves는 그대로', () => {
    const s = flip(mini(), 0)
    expect(s.faceUp).toEqual([0])
    expect(s.moves).toBe(0)
  })
  it('매치되면 matched 처리되고 faceUp이 비고 moves+1', () => {
    const s = flip(flip(mini(), 0), 1)
    expect(s.cards[0].matched).toBe(true)
    expect(s.cards[1].matched).toBe(true)
    expect(s.faceUp).toEqual([])
    expect(s.moves).toBe(1)
    expect(s.won).toBe(false)
  })
  it('미스매치면 두 장이 faceUp에 남고 moves+1', () => {
    const s = flip(flip(mini(), 0), 2)
    expect(s.faceUp).toEqual([0, 2])
    expect(s.moves).toBe(1)
    expect(s.cards[0].matched).toBe(false)
  })
  it('2장 올라간 상태·같은 카드·matched 카드 flip은 no-op', () => {
    const two = flip(flip(mini(), 0), 2)
    expect(flip(two, 3)).toBe(two)
    const one = flip(mini(), 0)
    expect(flip(one, 0)).toBe(one)
    const matched = flip(flip(mini(), 0), 1)
    expect(flip(matched, 0)).toBe(matched)
  })
  it('마지막 쌍이 맞으면 won', () => {
    const half = flip(flip(mini(), 0), 1)
    const done = flip(flip(half, 2), 3)
    expect(done.won).toBe(true)
    expect(done.moves).toBe(2)
    expect(flip(done, 0)).toBe(done) // 승리 후 no-op
  })
})

describe('clearMismatch', () => {
  it('faceUp 2장을 내리고, 2장 미만이면 no-op', () => {
    const two = flip(flip(mini(), 0), 2)
    expect(clearMismatch(two).faceUp).toEqual([])
    const one = flip(mini(), 0)
    expect(clearMismatch(one)).toBe(one)
  })
})

describe('winSummary', () => {
  it('기록이 없으면 first', () => {
    expect(winSummary(14, 0)).toEqual({ kind: 'first', moves: 14, prevBest: 0, gap: 0, perfect: false })
  })
  it('더 적은 moves면 best, gap은 줄인 만큼(음수)', () => {
    expect(winSummary(11, 14)).toEqual({ kind: 'best', moves: 11, prevBest: 14, gap: -3, perfect: false })
  })
  it('같으면 tie, 더 많으면 short + 모자란 만큼', () => {
    expect(winSummary(12, 12).kind).toBe('tie')
    expect(winSummary(15, 12)).toEqual({ kind: 'short', moves: 15, prevBest: 12, gap: 3, perfect: false })
  })
  it('PERFECT_MOVES는 쌍 수와 같고, 그만큼이면 perfect', () => {
    expect(PERFECT_MOVES).toBe(MEMORY_KINDS.length)
    expect(winSummary(PERFECT_MOVES, 10).perfect).toBe(true)
    expect(winSummary(PERFECT_MOVES + 1, 10).perfect).toBe(false)
  })
})

// #280 꽃길 연속: 틀리지 않고 연달아 맞힌 수. moves(점수)는 그대로 쌍 시도 수.
describe('streak · matchOrder', () => {
  it('맞힘·틀림·맞힘 → streak 1,0,1 · bestStreak 1 · matchOrder는 맞힌 순서', () => {
    let s = pair(mini3(), 4, 5)
    expect([s.streak, s.bestStreak, s.moves]).toEqual([1, 1, 1])
    s = pair(s, 0, 2) // 틀림
    expect([s.streak, s.bestStreak, s.moves]).toEqual([0, 1, 2])
    s = pair(s, 2, 3)
    expect([s.streak, s.bestStreak, s.moves]).toEqual([1, 1, 3])
    expect(s.matchOrder).toEqual(['C', 'B'])
  })
  it('맞힘·맞힘·틀림·맞힘 → streak 1,2,0,1 · bestStreak 2', () => {
    const four = (): MemoryState => ({
      ...mini3(),
      cards: [...mini3().cards, { id: 6, kind: 'D', matched: false }, { id: 7, kind: 'D', matched: false }],
    })
    const seen: number[] = []
    let s = pair(four(), 0, 1)
    seen.push(s.streak)
    s = pair(s, 2, 3)
    seen.push(s.streak)
    s = pair(s, 4, 6)
    seen.push(s.streak)
    s = pair(s, 4, 5)
    seen.push(s.streak)
    expect(seen).toEqual([1, 2, 0, 1])
    expect(s.bestStreak).toBe(2)
    expect(s.matchOrder).toEqual(['A', 'B', 'C'])
    expect(s.moves).toBe(4)
  })
  it('한 장만 뒤집거나 무효 flip은 streak를 바꾸지 않는다', () => {
    const s = pair(mini(), 0, 1)
    const one = flip(s, 2)
    expect(one.streak).toBe(1)
    expect(flip(one, 0)).toBe(one)
  })
  it('실수 없이 다 맞히면 bestStreak = 쌍 수, matchOrder 길이 = 쌍 수', () => {
    const g = newMemoryGame(() => 0)
    const at = new Map<string, number[]>()
    g.cards.forEach((c, i) => at.set(c.kind, [...(at.get(c.kind) ?? []), i]))
    let s = g
    for (const [a, b] of at.values()) s = pair(s, a, b)
    expect(s.won).toBe(true)
    expect(s.moves).toBe(PERFECT_MOVES)
    expect(s.bestStreak).toBe(MEMORY_KINDS.length)
    expect(s.matchOrder).toEqual([...at.keys()])
  })
})

describe('streakPitch', () => {
  it('streak 1은 원래 음(1), 이어질수록 오르고 상한에서 멈춘다', () => {
    expect(streakPitch(0)).toBe(1)
    expect(streakPitch(1)).toBe(1)
    for (let k = 2; k <= MAX_STREAK_STEP + 1; k++) expect(streakPitch(k)).toBeGreaterThan(streakPitch(k - 1))
    expect(streakPitch(MAX_STREAK_STEP + 9)).toBe(streakPitch(MAX_STREAK_STEP + 1))
  })
})
