/**
 * Plop Landing 2차 화면 연출(카드 759): 한 판 안 진행감(10섬 배너·효과음·하늘 레이어), 비행 잔상·착지 예정 그림자·착지 먼지, HUD 낱말.
 * 전부 화면 전용이다. 엔진에서는 숫자(착지 수·비행 진행·착지 종류)만 받아 읽는다 — 시드·tintOf·판정·점수·시간은 건드리지 않는다.
 */
import type { LandKind } from '@/lib/games/plop/engine'
import { SEA_Y, SURF_Y, VW, popScale } from './plopFeel'

// ── 10섬마다 ──
export const MILESTONE_EVERY = 10

/** 착지 수가 prev → now로 늘면서 넘은 10섬 단위(10, 20, …). 없으면 0. 착지 수만 본다 → 시드·섬 모양·점수와 무관. */
export function milestoneCrossed(prev: number, now: number): number {
  if (now <= prev) return 0
  const m = Math.floor(now / MILESTONE_EVERY) * MILESTONE_EVERY
  return m > 0 && m > prev ? m : 0
}

/** 하늘 레이어: 10섬마다 하나씩 더해진다(앞 레이어는 그대로 남는다). 이름은 배너 둘째 줄. */
export const SKY_LAYERS = [
  { name: 'Clouds roll in' },
  { name: 'A rainbow appears' },
  { name: 'The stars come out' },
  { name: 'Aurora sky' },
] as const

/** 지금 열린 하늘 레이어 수(0 = 처음 하늘 그대로) */
export function skyTierOf(landed: number): number {
  return Math.min(SKY_LAYERS.length, Math.floor(Math.max(0, landed) / MILESTONE_EVERY))
}

/** 배너 두 줄: "10 islands!" + 새 하늘 이름(마지막 하늘 뒤로는 응원 문구) */
export function milestoneLine(m: number): { title: string; sub: string } {
  const layer = SKY_LAYERS[m / MILESTONE_EVERY - 1]
  return { title: `${m} islands!`, sub: layer ? layer.name : 'Keep hopping!' }
}

export const SKY_FADE_MS = 900
/** 레이어 n(1부터)의 불투명도. 지난 레이어 1, 막 열린 레이어는 SKY_FADE_MS 동안 0 → 1, 아직 안 열린 레이어 0. 서서히 바뀌는 것은 정보라 움직임 줄이기에서도 같다. */
export function skyLayerAlpha(n: number, tier: number, sinceOpen: number): number {
  if (n > tier) return 0
  if (n < tier) return 1
  return Math.min(1, Math.max(0, sinceOpen) / SKY_FADE_MS)
}

/** 구름이 흐르는 화면 x: 시간에 따라 천천히, 카메라에 따라 아주 조금(먼 하늘) 움직이고 판 양옆 90px 밖에서 돌아 들어온다. 움직임 줄이기면 제자리. */
export function skyDriftX(base: number, now: number, cam: number, reduced: boolean): number {
  if (reduced) return base
  const span = VW + 180
  const x = base - cam * 0.08 - now * 0.006
  return ((((x + 90) % span) + span) % span) - 90
}

// ── 배너·효과음 ──
export const BANNER_MS = 1800
const BANNER_IN = 180
const BANNER_OUT = 360
/** t = 배너가 뜬 뒤 화면 ms. 위에서 내려오며 튕겨 커졌다가 떠오르며 사라진다. 움직임 줄이기면 같은 시간 동안 나타났다 사라지기만 한다. */
export function bannerAt(t: number, reduced: boolean): { alpha: number; dy: number; scale: number } | null {
  if (t < 0 || t >= BANNER_MS) return null
  const out = t > BANNER_MS - BANNER_OUT ? (t - (BANNER_MS - BANNER_OUT)) / BANNER_OUT : 0
  const alpha = Math.min(1, t / BANNER_IN, 1 - out)
  if (reduced) return { alpha, dy: 0, scale: 1 }
  const k = Math.min(1, t / 280)
  const drop = -34 * (1 - k) ** 3
  return { alpha, dy: drop - 14 * out * out, scale: popScale(t, false) }
}

/**
 * 10섬 효과음: 오디오 훅의 'charge' 소리(사인, 330 + p·520Hz)를 C5·E5·G5·C6로 이어 울린다 — 새 합성 코드 없이.
 * at = 배너가 뜬 뒤 화면 ms. 착지음(Perfect 반짝임이 ≈0.5초)과 겹치지 않게 그 뒤에 시작한다.
 */
export const MILESTONE_CHIME = [
  { at: 380, p: 0.371 },
  { at: 460, p: 0.633 },
  { at: 540, p: 0.873 },
  { at: 660, p: 1.379 },
] as const
/** t까지 울려야 하는 음 수 */
export function chimeDue(t: number): number {
  let n = 0
  for (const c of MILESTONE_CHIME) if (t >= c.at) n++
  return n
}

// ── 비행 잔상 ──
export const TRAIL_N = 6
export const TRAIL_GAP_MS = 30
export interface TrailPt {
  /** 세계 x */
  x: number
  /** 세계 y(위가 +) */
  y: number
  /** 화면 시계 ms */
  t: number
}
/** 비행 중 캐릭터 자취: 화면 시계로 TRAIL_GAP_MS마다 한 점, 최근 TRAIL_N개. 움직임 줄이기면 남기지 않는다(움직임 강조일 뿐 정보가 아님). */
export function pushTrail(trail: TrailPt[], x: number, y: number, now: number, reduced: boolean): void {
  if (reduced) {
    trail.length = 0
    return
  }
  const last = trail[trail.length - 1]
  if (last && now - last.t < TRAIL_GAP_MS) return
  trail.push({ x, y, t: now })
  if (trail.length > TRAIL_N) trail.shift()
}
/** i = 0(가장 오래된 점) … n-1(가장 최근). 오래될수록 흐리고 작다. */
export function trailDot(i: number, n: number): { scale: number; alpha: number } {
  const k = (i + 1) / Math.max(1, n)
  return { scale: 0.55 + 0.3 * k, alpha: 0.06 + 0.2 * k }
}

// ── 착지 예정 그림자 ──
/**
 * 비행 진행(0~1)에 따라 착지할 자리에 드리우는 그림자. 내려올수록 진하고 좁아진다.
 * 착지(Perfect·Good·제자리)는 섬 윗면, 빗나가면 물 위(떨어져 첨벙하는 자리). 정보라 움직임 줄이기에서도 같다.
 */
export function landShadow(progress: number, kind: LandKind): { y: number; rx: number; ry: number; alpha: number } {
  const k = Math.min(1, Math.max(0, progress))
  const rx = 42 - 18 * k
  return { y: kind === 'miss' ? SEA_Y : SURF_Y + 2, rx, ry: rx * 0.3, alpha: 0.16 + 0.4 * k * k }
}

// ── 착지 먼지 ──
export interface Puff {
  /** 착지 x에서 떨어진 거리(세계 px) */
  dx: number
  vx: number
  vy: number
  /** 처음 반지름 */
  r: number
  life: number
}
/** 발밑에서 양옆으로 퍼지는 흙먼지. Perfect가 더 많고, 움직임 줄이기면 1/3(입자 정책과 같음). */
export function dustPuffs(kind: 'perfect' | 'good', reduced: boolean, rnd: () => number = Math.random): Puff[] {
  const full = kind === 'perfect' ? 10 : 6
  const n = reduced ? Math.ceil(full / 3) : full
  const out: Puff[] = []
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1
    out.push({ dx: side * (12 + rnd() * 16), vx: side * (90 + rnd() * 150), vy: 18 + rnd() * 40, r: 6 + rnd() * 5, life: 420 + rnd() * 220 })
  }
  return out
}

// ── HUD ──
/** "1 island", "0 islands", "2 islands" */
export function islandsWord(n: number): 'island' | 'islands' {
  return n === 1 ? 'island' : 'islands'
}
