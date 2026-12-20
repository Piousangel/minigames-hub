import { MAX_WILTS, VINES, type Verdict } from '@/lib/games/sproutsums/engine'
import { wiltsOf, type Progress } from '@/lib/games/sproutsums/play'
import type { SoundName } from '@/lib/sound/useGameSound'
import { BED_H, HEX_H, potCenter } from './geometry'

/**
 * Sprout Sums 연출 계획(카드 771) — 화면 전용 순수 함수. 엔진 판정(Verdict)과 진행(Progress)을 읽기만 하고 바꾸지 않는다.
 * - planFx: 판정 한 번 → 판 위 연출 한 묶음(튀는 화분·물방울·피는 꽃·마르는 화분·입자·떠오르는 말·머리 줄 칸)
 * - verdictCues: 판정 한 번 → 시간순 효과음·진동. 마지막 판정은 match(mismatch) 뒤 FINAL_GAP_MS에 win(lose)이 온다(겹치지 않게).
 * - sheetDelay: 마지막 판정 → 결과 시트까지. 이기면 판 전체가 피는 것을 본 뒤에 연다.
 * 줄인 움직임(prefers-reduced-motion)이면 부르는 쪽이 planFx를 부르지 않는다(새 연출 0). 시트 지연은 예전처럼 150ms로 줄어든다.
 * 결과(핀 꽃·마른 화분)는 연출이 아니라 상태라서 줄인 움직임에서도 그대로 보인다(visual.ts 'bloom'·'dry').
 */

/** 물이 화분 하나를 지나 다음 화분에 닿기까지(ms) — 화분이 이 순서로 튄다 */
export const WATER_STEP_MS = 140
/** 마지막 덩굴의 튀기가 끝난 뒤 판 전체 개화 시작 */
export const BLOOM_AT_MS = 420
export const BLOOM_STEP_MS = 70
/** 진 판: 화분이 마르기 시작 */
export const DRY_AT_MS = 320
export const DRY_STEP_MS = 55
/** 마지막 판정 소리(match·mismatch) 뒤 끝 소리(win·lose)까지 */
export const FINAL_GAP_MS = 250
/** 결과 시트: 이기면 개화(마지막 꽃 ≈ 420 + 9×70 + 520ms)를 다 본 뒤, 지면 마르기·놓친 덩굴 표시 뒤(예전 값 그대로) */
export const WIN_SHEET_MS = 1500
export const LOSE_SHEET_MS = 1600

export const sheetDelay = (won: boolean) => (won ? WIN_SHEET_MS : LOSE_SHEET_MS)

export type FxKind = 'sprout' | 'bloom' | 'wilt' | 'dry' | 'nope'

export interface Particle {
  shape: 'leaf' | 'petal' | 'dead'
  /** 시작점(화단 좌표: 가로 0~100, 세로 0~BED_H) */
  x: number
  y: number
  dx: number
  dy: number
  /** 퍼진 뒤 더 떨어지는 거리 */
  fall: number
  rot: number
  size: number
  delay: number
  dur: number
}

export interface BedFx {
  id: number
  kind: FxKind
  /** 이번 덩굴의 화분(물 순서 = 읽기 순서) */
  vine: number[]
  /** 화분별 튀기 시작(ms) — 물이 닿는 순서 */
  pop: Record<number, number>
  /** 꽃이 피는 화분과 시작(ms) — 이긴 판의 찾은 화분 전부 */
  bloom: Record<number, number>
  /** 마르는 화분과 시작(ms) — 진 판의 찾지 못한 화분 */
  dry: Record<number, number>
  /** 물방울이 지나는 점(화분 중심, 물 순서) */
  water: { x: number; y: number }[]
  /** 판 위에 떠오르는 짧은 말(화단 좌표) */
  word: { text: string; tone: 'good' | 'bad'; x: number; y: number; big: boolean } | null
  /** 맞힌(판 계속) 덩굴에서 떠올라 'find N' 줄로 가는 꽃 */
  floatFlower: { x: number; y: number } | null
  particles: Particle[]
  /** 머리 줄: 새로 채워진 꽃 칸 · 새로 시든 잎 칸(0부터) */
  counterFlower: number | null
  counterLeaf: number | null
  /** 목표 꽃(BLOOM) 맥박 */
  pulseTarget: boolean
  /** 이때 연출을 지운다(ms). 그 뒤 화면은 상태만으로 그린다 */
  endMs: number
}

export interface FxInput {
  id: number
  verdict: Verdict
  cells: readonly number[]
  before: Progress
  after: Progress
}

/** 같은 입력 → 같은 입자(렌더 중 Math.random 없음). mulberry32 */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const unique = (xs: readonly number[]) => [...new Set(xs)].sort((a, b) => a - b)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** 판 위 짧은 말: 얼마나 모자라거나 넘쳤는지 · 나눠지지 않음 · 맞닿지 않음 */
export function verdictWord(v: Verdict): string | null {
  if (v.kind === 'miss') return v.diff < 0 ? `${-v.diff} short` : `${v.diff} over`
  if (v.kind === 'no-divide') return 'Can’t divide'
  if (v.kind === 'not-vine') return 'Not touching'
  return null
}

/** 판정 한 번의 연출. 연출이 없는 판정(이미 찾은 덩굴)은 null. 입력은 바꾸지 않는다. */
export function planFx({ id, verdict, cells, before, after }: FxInput): BedFx | null {
  if (verdict.kind === 'again') return null
  const r = rng(id * 7919 + cells.reduce((s, c) => s * 11 + c, 3))
  const vine = [...cells].sort((a, b) => a - b)
  const pts = vine.map((c) => potCenter(c))
  const mid = { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length }
  const top = Math.min(...pts.map((p) => p.y)) - HEX_H * 0.42
  const base: BedFx = {
    id,
    kind: 'nope',
    vine,
    pop: {},
    bloom: {},
    dry: {},
    water: [],
    word: null,
    floatFlower: null,
    particles: [],
    counterFlower: null,
    counterLeaf: null,
    pulseTarget: false,
    endMs: 900,
  }
  const wordAt = (text: string, tone: 'good' | 'bad') => ({ text, tone, x: clamp(mid.x, 18, 82), y: clamp(top, 4, BED_H - 4), big: false })

  if (verdict.kind === 'not-vine') return { ...base, word: wordAt(verdictWord(verdict)!, 'bad') }

  if (verdict.kind === 'found') {
    const won = after.done && after.won
    const pop: Record<number, number> = {}
    vine.forEach((c, i) => (pop[c] = i * WATER_STEP_MS))
    const particles: Particle[] = []
    // 새싹이 돋을 때 잎 입자: 화분 흙 위에서 위쪽 부채꼴로
    vine.forEach((c, i) => {
      const p = potCenter(c)
      for (let j = 0; j < 5; j++) {
        const ang = -Math.PI / 2 + (j - 2) * 0.55 + (r() - 0.5) * 0.3
        const d = 7 + r() * 4
        particles.push({ shape: 'leaf', x: p.x, y: p.y - HEX_H * 0.2, dx: Math.cos(ang) * d, dy: Math.sin(ang) * d, fall: 4 + r() * 3, rot: (r() - 0.5) * 220, size: 1.6 + r() * 0.6, delay: i * WATER_STEP_MS + 60, dur: 620 + r() * 160 })
      }
    })
    const fx: BedFx = {
      ...base,
      kind: won ? 'bloom' : 'sprout',
      pop,
      water: pts,
      particles,
      counterFlower: after.found.length - 1,
      endMs: 1300,
    }
    if (!won) return { ...fx, floatFlower: { x: pts[pts.length - 1].x, y: pts[pts.length - 1].y - HEX_H * 0.42 } }
    // 이긴 판: 찾은 덩굴의 화분이 읽기 순서로 하나씩 꽃을 피운다 · 꽃잎이 판 위로 떨어진 뒤 시트
    const bloomCells = unique(after.found.flatMap((v) => [...VINES[v]]))
    const bloom: Record<number, number> = {}
    bloomCells.forEach((c, i) => {
      bloom[c] = BLOOM_AT_MS + i * BLOOM_STEP_MS
      const p = potCenter(c)
      for (let j = 0; j < 5; j++) {
        const ang = (j / 5) * Math.PI * 2 + r() * 0.6
        const d = 6 + r() * 4
        particles.push({ shape: 'petal', x: p.x, y: p.y - HEX_H * 0.3, dx: Math.cos(ang) * d, dy: Math.sin(ang) * d - 2, fall: 6 + r() * 4, rot: (r() - 0.5) * 300, size: 1.5 + r() * 0.5, delay: bloom[c] + 80, dur: 760 + r() * 200 })
      }
    })
    for (let j = 0; j < 12; j++) {
      particles.push({ shape: 'petal', x: 6 + r() * 88, y: -3, dx: (r() - 0.5) * 14, dy: BED_H * (0.45 + r() * 0.25), fall: 8 + r() * 6, rot: (r() - 0.5) * 420, size: 1.4 + r() * 0.6, delay: 520 + r() * 520, dur: 1100 + r() * 300 })
    }
    const wilts = wiltsOf(after)
    return {
      ...fx,
      bloom,
      particles,
      pulseTarget: true,
      word: { text: wilts === 0 ? 'Full bloom!' : 'In bloom!', tone: 'good', x: 50, y: BED_H / 2, big: true },
      endMs: WIN_SHEET_MS + 500,
    }
  }

  // 오답(miss·no-divide): 판이 흔들리고, 이 덩굴에서 마른 잎이 떨어지고, 얼마나 빗나갔는지가 덩굴 위에 뜬다
  const lost = after.done && !after.won
  const particles: Particle[] = [{ shape: 'dead', x: mid.x, y: mid.y - HEX_H * 0.15, dx: 3, dy: 6, fall: 8, rot: 75, size: 2.6, delay: 40, dur: 1000 }]
  const fx: BedFx = { ...base, kind: lost ? 'dry' : 'wilt', word: wordAt(verdictWord(verdict)!, 'bad'), particles, counterLeaf: Math.max(0, MAX_WILTS - wiltsOf(after)), endMs: 1200 }
  if (!lost) return fx
  // 진 판: 찾지 못한 화분이 차례로 마른다(방금 고른 덩굴은 고름 표시가 풀리는 순간 바로)
  const foundCells = new Set(before.found.flatMap((v) => [...VINES[v]]))
  const dry: Record<number, number> = {}
  let n = 0
  for (let c = 0; c < 10; c++) {
    if (foundCells.has(c)) continue
    if (vine.includes(c)) {
      dry[c] = 0
      continue
    }
    dry[c] = DRY_AT_MS + n++ * DRY_STEP_MS
    if (n % 2 === 0) {
      const p = potCenter(c)
      particles.push({ shape: 'dead', x: p.x, y: p.y - HEX_H * 0.25, dx: (r() - 0.5) * 6, dy: 5 + r() * 3, fall: 6, rot: 60 + r() * 60, size: 2 + r() * 0.5, delay: dry[c] + 120, dur: 900 })
    }
  }
  return { ...fx, dry, endMs: LOSE_SHEET_MS + 500 }
}

export interface Cue {
  /** 판정 순간부터 ms */
  at: number
  sfx: SoundName
  pitch?: number
  /** 진동(ms 또는 패턴). 음소거면 부르는 쪽이 보내지 않는다 */
  buzz?: number | number[]
}

/** 찾을 때마다 한 음(온음)씩 오르는 차임 배율: 1 · 1.12 · 1.26 · 1.41 */
export const chimePitch = (foundCount: number) => 2 ** ((Math.max(1, foundCount) - 1) / 6)

export const BUZZ = { found: 15, wrong: 30, win: [20, 40, 30, 40, 60], lose: [40, 60, 80] } as const

/** 판정 한 번의 효과음·진동 시간표(시간순). */
export function verdictCues(verdict: Verdict, after: Progress): Cue[] {
  switch (verdict.kind) {
    case 'again':
      return [{ at: 0, sfx: 'flip' }]
    case 'not-vine':
      return [{ at: 0, sfx: 'error' }]
    case 'found': {
      const cues: Cue[] = [{ at: 0, sfx: 'match', pitch: chimePitch(after.found.length), buzz: BUZZ.found }]
      if (after.done && after.won) cues.push({ at: FINAL_GAP_MS, sfx: 'win', buzz: [...BUZZ.win] })
      return cues
    }
    default: {
      const cues: Cue[] = [{ at: 0, sfx: 'mismatch', buzz: BUZZ.wrong }]
      if (after.done && !after.won) cues.push({ at: FINAL_GAP_MS, sfx: 'lose', buzz: [...BUZZ.lose] })
      return cues
    }
  }
}
