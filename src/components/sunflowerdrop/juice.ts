import { H, type Body, type ShotResult } from '@/lib/games/dusksling/engine'
import type { Buzz, DropSfx, HitMat } from '@/lib/sound/useDropAudio'
import { C } from './theme'

/**
 * Sunflower Drop 손맛 계획(카드 761 D1~D3) — 화면 전용 순수 함수. 엔진 결과(ShotResult)를 읽기만 하고 바꾸지 않는다.
 * - shotCues: 점프 한 번 → 시간순 효과음·진동 목록(발사 → 맞음 → 미끄러짐/부서짐 → 떨어짐 → 착지 → 핌/시듦/판 밖/빗나감)
 * - missWord: 빗나가거나 화분을 놓쳤을 때 판 위에 띄울 짧은 말
 * - burst: 입자 목록(CSS 애니메이션이 그린다 — 매 프레임 React 재렌더 0). 줄인 움직임이면 부르는 쪽이 아예 그리지 않는다.
 */

export interface Cue {
  /** 점프 순간부터 ms */
  at: number
  sfx: DropSfx
  mat?: HitMat
  buzz?: Buzz
}

/** 화면 타이밍: flightMs = 비행 표시 시간(맞는 순간), stepMs = 밀림·떨어짐 한 단계, hitStopMs = 맞은 순간 히트스톱 */
export interface Timing {
  flightMs: number
  stepMs: number
  hitStopMs?: number
}

/** 줄인 움직임: 결과를 바로 보여 주므로 소리만 짧게 이어 준다 */
export const REDUCED_TIMING: Timing = { flightMs: 0, stepMs: 70 }
/** 블록 충돌 시 시각·음향 동기용 짧은 히트스톱(ms) */
export const HIT_STOP_MS = 50
/** 착지 소리 뒤 판정 소리까지 */
export const VERDICT_GAP_MS = 60

const cellKey = (b: Body) => b.cells.map((c) => `${c[0]},${c[1]}`).join(' ')

/** from → to 사이에 자리가 바뀌었거나 사라진 몸 id */
export function movedIds(from: readonly Body[], to: readonly Body[]): number[] {
  const next = new Map(to.map((b) => [b.id, b]))
  return from.filter((b) => {
    const n = next.get(b.id)
    return !n || cellKey(n) !== cellKey(b)
  }).map((b) => b.id)
}

/** from → to 사이에 아래로 떨어진 몸 id(가장 낮은 칸 y가 줄었다) */
export function fellIds(from: readonly Body[], to: readonly Body[]): number[] {
  const next = new Map(to.map((b) => [b.id, b]))
  const low = (b: Body) => Math.min(...b.cells.map((c) => c[1]))
  return from.filter((b) => {
    const n = next.get(b.id)
    return n !== undefined && low(n) < low(b)
  }).map((b) => b.id)
}

/** 땅(흙 줄 y 0)에 떨어진 점프 — 엔진은 땅도 고정 칸으로 본다 */
export const hitGround = (r: ShotResult) => r.hit?.type === 'fixed' && r.hit.cell[1] <= 0

/** 맞은 것의 재질. 안 맞았으면 null, 땅이면 흙 */
export function hitMat(r: ShotResult): HitMat | null {
  const h = r.hit
  if (!h) return null
  if (h.type === 'fixed') return h.cell[1] <= 0 ? 'earth' : 'ledge'
  const b = r.frames[0].find((x) => x.id === h.id)
  return b?.mat ?? 'sun'
}

const HIT_BUZZ: Record<HitMat, number> = { petal: 10, earth: 16, clay: 24, ledge: 10, sun: 10 }

/**
 * 점프 한 번의 효과음·진동 시간표. last = 이 점프로 판이 끝났는지(세 번 다 씀 포함).
 * 판정 소리는 착지 뒤 VERDICT_GAP_MS — 화면은 그때 피는 연출을 시작한다.
 */
export function shotCues(r: ShotResult, t: Timing, last = false): Cue[] {
  const cues: Cue[] = [{ at: 0, sfx: 'launch' }]
  const mat = hitMat(r)
  const hitAt = t.flightMs
  const stop = t.hitStopMs ?? 0
  if (mat) cues.push({ at: hitAt, sfx: 'hit', mat, buzz: HIT_BUZZ[mat] })
  const [f0, f1, f2] = r.frames
  if (r.log.some((l) => l.e === 'break')) cues.push({ at: hitAt + stop + 30, sfx: 'break', buzz: 20 })
  else if (movedIds(f0, f1).length > 0) cues.push({ at: hitAt + stop + 30, sfx: 'slide' })
  const end = t.flightMs + stop + 2 * t.stepMs
  const fell = fellIds(f1, f2).length > 0
  if (fell) {
    cues.push({ at: t.flightMs + stop + t.stepMs, sfx: 'fall' })
    cues.push({ at: end, sfx: 'land', buzz: 12 })
  }
  const at = end + VERDICT_GAP_MS
  if (r.verdict === 'bloom') cues.push({ at, sfx: 'bloom', buzz: [20, 40, 30] })
  else if (r.verdict === 'wilt') cues.push({ at, sfx: 'wilt', buzz: 30 })
  else if (r.verdict === 'lost') cues.push({ at, sfx: 'lost', buzz: 30 })
  else if (last) cues.push({ at, sfx: 'wilt', buzz: 30 })
  else if (movedIds(f0, f2).length === 0) cues.push({ at: end, sfx: 'miss' })
  return cues.sort((a, b) => a.at - b.at)
}

/**
 * 판 위에 잠깐 띄울 짧은 말(카드 761 D3). 핌은 따로 큰 글자, 무언가 움직였고 아직 판이 이어지면 말 없음.
 * 엔진 로그만 읽는다: 판 밖·화분 옆·세 번 다 씀 → 판정, 그 밖엔 왜 아무것도 안 움직였는지.
 */
export function missWord(r: ShotResult, last = false): string | null {
  if (r.verdict === 'bloom') return null
  if (r.verdict === 'wilt') return 'Missed the pot'
  if (r.verdict === 'lost') return 'Off the garden!'
  if (last) return 'Out of jumps'
  if (movedIds(r.frames[0], r.frames[2]).length > 0) return null
  if (!r.hit || hitGround(r)) return 'Missed!'
  if (r.hit.type === 'fixed') return 'Bonk!'
  // 윗면·아랫면(엔진 vert_nothing — 옆면을 맞아야 민다): 무슨 일이 있었는지 그대로. 엔진 vy는 위가 +.
  if (r.log.some((l) => l.e === 'vert_nothing')) return r.hit.vy < 0 ? 'Landed on top!' : 'Hit from below!'
  if (r.log.some((l) => l.e === 'blocked_fixed' || l.e === 'topple_fixed')) return 'Blocked!'
  if (r.log.some((l) => l.e === 'nopush')) return 'Too soft!'
  return 'Missed!'
}

/** 큰 글자(판 위). 상태 줄 문구(Planted in…)는 그대로 둔다. */
export const cheerText = (jumps: number) => `Bloomed in ${jumps} ${jumps === 1 ? 'jump' : 'jumps'}!`

// ── 입자 ──

export type Shape = 'petal' | 'dot' | 'leaf'
export interface Particle {
  shape: Shape
  /** 시작점(판 SVG 좌표) */
  x: number
  y: number
  /** 퍼진 끝 위치(시작점 기준) */
  dx: number
  dy: number
  /** 퍼진 뒤 더 떨어지는 거리(+ = 아래) */
  fall: number
  /** 회전(도) */
  rot: number
  size: number
  color: string
  dur: number
  delay: number
}
export type Rng = () => number
export type BurstKind = 'bloom' | 'dust' | 'wilt'

const MAT_DUST: Record<HitMat, string> = { petal: C.petal, earth: C.earth, clay: C.clay, ledge: C.ledge, sun: C.sunPetal }
export const dustColor = (m: HitMat) => MAT_DUST[m]

/** 입자 목록. 화면 전용이라 Math.random을 쓴다(엔진은 결정적). 테스트는 rng를 넘긴다. */
export function burst(kind: BurstKind, x: number, y: number, o: { color?: string; rng?: Rng } = {}): Particle[] {
  const rnd = o.rng ?? Math.random
  const r = (a: number, b: number) => a + rnd() * (b - a)
  const out: Particle[] = []
  if (kind === 'bloom') {
    // 꽃잎 16장: 사방으로 튀었다가 천천히 떨어진다 + 작은 빛 8개
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + r(-0.2, 0.2)
      const d = r(1.3, 2.6)
      out.push({ shape: 'petal', x, y, dx: Math.cos(a) * d, dy: Math.sin(a) * d - 0.8, fall: r(0.9, 1.6), rot: r(-260, 260), size: r(0.24, 0.34), color: i % 2 ? C.sunPetalDeep : C.sunPetal, dur: r(850, 1150), delay: r(0, 60) })
    }
    for (let i = 0; i < 8; i++) {
      const a = rnd() * Math.PI * 2
      const d = r(0.7, 1.5)
      out.push({ shape: 'dot', x, y, dx: Math.cos(a) * d, dy: Math.sin(a) * d - 0.4, fall: 0.2, rot: 0, size: r(0.07, 0.12), color: C.spark, dur: r(500, 720), delay: r(40, 160) })
    }
  } else if (kind === 'dust') {
    // 맞은 자리·착지 자리 먼지 6알: 옆·위로 살짝
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + r(-1.4, 1.4)
      const d = r(0.3, 0.75)
      out.push({ shape: 'dot', x, y, dx: Math.cos(a) * d, dy: Math.sin(a) * d * 0.6, fall: -0.15, rot: 0, size: r(0.08, 0.15), color: o.color ?? C.ledge, dur: r(360, 520), delay: 0 })
    }
  } else {
    // 시듦: 잎 3장이 천천히 떨어진다
    for (let i = 0; i < 3; i++) {
      out.push({ shape: 'leaf', x: x + r(-0.25, 0.25), y, dx: r(-0.5, 0.5), dy: 0.3, fall: Math.max(0.3, Math.min(r(1.3, 2), H - y - 0.4)), rot: r(-120, 120), size: r(0.22, 0.3), color: C.wilt, dur: r(1400, 1800), delay: 250 + i * 180 })
    }
  }
  return out
}
