/**
 * Plop Landing 화면 연출(카드 759): 구도 상수, 착지·실패 손맛 곡선, 화면 시계(hit-stop), 결과 창 지연.
 * 전부 화면 전용이다. 엔진(src/lib/games/plop)의 좌표·판정·시간은 그대로 쓰기만 하고 바꾸지 않는다.
 */
import { D_CAP, G, SIN, VMAX, drainEvents, rangeMax, tick, type PlopEvent, type PlopState } from '@/lib/games/plop/engine'
import type { Fx as Particles } from '@/lib/games/slime/fx'

// ── 구도(화면 좌표, 논리 해상도 390×640) ──
export const VW = 390
export const VH = 640
/** 섬 윗면의 화면 y. 380이면 판 아래 40%가 비어 보였다 → 내린다(엔진 좌표는 그대로). */
export const SURF_Y = 428
/** 비행·실패 중 캐릭터 화면 x(예전 CHAR_X) */
export const FLY_X = 78
/** 대기·충전 중 캐릭터 화면 x. 예전엔 78 - lead 36 = 42라 링(반지름 60)이 판 왼쪽에서 잘렸다. */
export const READY_X = 66
/** 충전 링 반지름·두께(외곽선 포함) */
export const RING_R = 56
export const RING_W = 12
/** 목표 꽃 그림의 반폭(화면 안에 드는지 계산용) */
export const FLOWER_HALF = 20
/** 판 위쪽 HUD 띠가 덮는 높이 */
export const HUD_H = 60
export const CHAR_S = 78
/** 실패하면 캐릭터가 떨어져 물보라를 일으키는 화면 y */
export const SEA_Y = SURF_Y + 112

/** 실패 장면: 떨어지는 자리를 판 안쪽으로 당겨 보여 준다(뒤로 넘어지는 캐릭터·✕·% 글자가 왼쪽 끝에 붙지 않게) */
export const OVER_X = 130

/** 대기·충전이면 READY_X, 비행은 FLY_X, 실패 장면은 OVER_X에 캐릭터를 둔다. 카메라 목표 = 캐릭터 세계 x - 이 값. */
export function charScreenX(phase: PlopState['phase']): number {
  if (phase === 'ready' || phase === 'charging') return READY_X
  return phase === 'over' ? OVER_X : FLY_X
}

/** 가장 높은 점프(p=1)의 꼭대기 높이(px). 바람은 가로로만 작용한다. */
export const PEAK_PX = (VMAX * SIN) ** 2 / (2 * G)

/** 대기 중 다음 섬 중심의 화면 x(구도 검사용). 엔진의 중심거리 상한 D_CAP을 넘지 않는다. */
export function nextCenterX(dist: number): number {
  return READY_X + Math.min(dist, D_CAP)
}

// ── 바람 깃발 자리 ──
/** 깃발 크기(px): 바람이 셀수록 크고, 작은 섬(반폭 70 미만)은 0.72배 */
export function flagSize(wind: number, halfW: number): number {
  const strength = Math.min(1, Math.abs(wind) / 0.15)
  return (64 + 12 * strength) * (halfW < 70 ? 0.72 : 1)
}
/** 깃대 화면 x. 천은 깃대에서 바람 방향으로 0.82·크기만큼 펄럭인다. */
export const FLAG_CLOTH = 0.82
/** 맞바람 깃발 천·바람줄이 침범하지 않아야 하는 왼쪽 캐릭터 안전 경계(화면 x) */
export const FLAG_SAFE_LEFT = READY_X + 42
/**
 * 기본: 바람이 부는 쪽 가장자리(반폭 0.86)에 세워 천이 섬 바깥으로 — 가운데 꽃과 겹치지 않는다.
 * 그 자리면 천이 판 밖으로 나가거나(먼 순풍 섬), 맞바람(wind < 0) 깃발 천/바람줄이 왼쪽 캐릭터 영역(FLAG_SAFE_LEFT)이나
 * 직전 섬 가장자리(prevRightX)를 침범할 위험이 있으면 반대쪽 가장자리로 전환한다(단, 반대쪽이 화면 안일 때).
 * 이때 천은 꽃 뒤로 지나간다(꽃을 나중에 그림).
 */
export function flagPoleX(centerX: number, halfW: number, wind: number, prevRightX?: number): number {
  const dir = wind > 0 ? 1 : -1
  const reach = FLAG_CLOTH * flagSize(wind, halfW)
  const out = centerX + dir * halfW * 0.86
  const alt = centerX - dir * halfW * 0.86
  const tip = out + dir * reach
  if (tip > VW - 4 || tip < 4) return alt
  if (dir < 0) {
    const minLeft = prevRightX !== undefined ? Math.max(FLAG_SAFE_LEFT, prevRightX) : FLAG_SAFE_LEFT
    if (tip < minLeft && alt <= VW - 4) return alt
  }
  return out
}
/** 카메라와 무관한 대기 기준 화면 좌표(standingX)로 계산한 깃대 상대 오프셋 — 비행 중 카메라가 전진해도 깃발이 반대쪽으로 순간이동하지 않는다. */
export function flagPoleOffset(standingX: number, halfW: number, wind: number, prevRightX?: number): number {
  return flagPoleX(standingX, halfW, wind, prevRightX) - standingX
}

// ── 1366 첫 화면: 판 폭 = 위쪽 실제 높이를 뺀 세로 공간에 맞춘다 ──
export const BOARD_GAP_BOTTOM = 16 // 판 아래 그림자·여백
const RATIO = VW / VH
/** 판 폭(px). top = 판 윗변의 문서 y. 위 높이를 모르면 예전 식(80svh). 짧은 가로 화면은 50svh 아래로 줄이지 않는다. */
export function boardWidthPx(view: { w: number; h: number }, containerW: number, top: number | null): number {
  if (top === null) return Math.min(containerW, 0.8 * view.h * RATIO)
  return Math.min(containerW, Math.max(0.5 * view.h * RATIO, (view.h - top - BOARD_GAP_BOTTOM) * RATIO))
}
/** boardWidthPx와 같은 식의 CSS(svh 단위 — 모바일 주소창 높이 변화에도 흔들리지 않게) */
export function boardWidthCss(top: number | null): string {
  const r = RATIO.toFixed(4)
  if (top === null) return `min(100%, calc(80svh * ${r}))`
  return `min(100%, max(calc(50svh * ${r}), calc((100svh - ${Math.round(top) + BOARD_GAP_BOTTOM}px) * ${r})))`
}

// ── 화면 시계: hit-stop은 화면 시간만 멈춘다 ──
/**
 * 화면 연출용 시계(ms). stop(ms) 동안은 화면 시간이 멈춰 착지 순간이 잠깐 정지해 보인다.
 * 엔진은 이 시계를 모른다 — stepFrame이 엔진 tick에 실제 dt를 그대로 넘긴다.
 */
export class FeelClock {
  t = 0
  private hold = 0
  /** 실제 dt만큼 진행하고, 이번 프레임의 화면 dt(정지 중이면 줄어든 값)를 돌려준다. */
  advance(dt: number): number {
    let d = Math.max(0, dt)
    if (this.hold > 0) {
      const h = Math.min(this.hold, d)
      this.hold -= h
      d -= h
    }
    this.t += d
    return d
  }
  stop(ms: number): void {
    this.hold = Math.max(this.hold, ms)
  }
  get stopped(): boolean {
    return this.hold > 0
  }
}

/** 한 프레임: 엔진은 실제 dt로 진행(판정·비행·가라앉기 시간 그대로), 화면 시계는 따로 진행. */
export function stepFrame(st: PlopState, dt: number, clock: FeelClock): { events: PlopEvent[]; vdt: number } {
  tick(st, dt)
  const vdt = clock.advance(dt)
  return { events: drainEvents(st), vdt }
}

// ── 착지 손맛 ──
export interface LandFeel {
  /** 화면 정지(ms) */
  stopMs: number
  /** 카메라 펀치(배율 증가분, 0.025 = 2.5%) */
  punch: number
  /** 섬 출렁임 폭(px) */
  wobble: number
  /** 꽃잎 수 */
  petals: number
  /** 반짝이 수 */
  sparks: number
  /** 진동(ms) */
  vibrateMs: number
  /** 떠오르는 글자 크기(px) */
  textPx: number
}
/** Perfect는 콤보(streak)가 길수록 글자가 커진다(24px → 40px 상한). Good은 한 단계 약하게. 움직임 줄이기면 펀치·출렁임 0. */
export function landFeel(kind: 'perfect' | 'good', streak: number, reduced: boolean): LandFeel {
  const combo = Math.min(8, Math.max(1, streak))
  if (kind === 'perfect') {
    return { stopMs: 50, punch: reduced ? 0 : 0.025, wobble: reduced ? 0 : 7, petals: 8 + combo, sparks: 10, vibrateMs: 15, textPx: Math.min(40, 24 + 2.5 * (combo - 1)) }
  }
  return { stopMs: 24, punch: reduced ? 0 : 0.012, wobble: reduced ? 0 : 3.5, petals: 0, sparks: 5, vibrateMs: 8, textPx: 22 }
}

export const PUNCH_MS = 200
/** 펀치 배율 증가분: 착지 순간 최대, 200ms에 걸쳐 0으로 */
export function punchAt(t: number, amp: number): number {
  if (!amp || t < 0 || t >= PUNCH_MS) return 0
  const k = 1 - t / PUNCH_MS
  return amp * k * k
}
/** 섬 출렁임(아래가 +): 눌렸다가 튀어 오르며 잦아든다 */
export function wobbleAt(t: number, px: number): number {
  if (!px || t < 0 || t > 600) return 0
  return px * Math.exp(-t / 120) * Math.cos(t / 30)
}
/** 화면 흔들림 */
export function shakeAt(t: number, amp: number, dur: number): { x: number; y: number } {
  if (!amp || t < 0 || t >= dur) return { x: 0, y: 0 }
  const k = amp * (1 - t / dur)
  return { x: k * Math.sin(t * 0.11 + 1.3), y: k * Math.cos(t * 0.093) }
}
/** 글자·✕ 등장: 0.55 → 1.18 → 1 (움직임 줄이기면 1) */
export function popScale(t: number, reduced: boolean): number {
  if (reduced) return 1
  if (t < 0) return 0.55
  if (t < 110) return 0.55 + 0.63 * (t / 110)
  if (t < 220) return 1.18 - 0.18 * ((t - 110) / 110)
  return 1
}

// ── 실패 장면 ──
/** 실패 뒤 결과 창(연습 오버레이·데일리 시트)을 띄우기까지(ms). 그동안 떨어지기·물보라·✕·%를 보여 준다. */
export const RESULT_DELAY_MS = 1000
/** 결과 창이 뜬 뒤 버튼이 입력을 받기까지(ms) — 마지막 탭이 'Play again'에 꽂히지 않게 */
export const RESULT_ARM_MS = 250
/** 떨어져 물에 닿는 시각(ms) */
export const FAIL_SEA_MS = 260
export const FAIL_SHAKE = { amp: 6, dur: 260 }
export const SEA_SHAKE = { amp: 3.5, dur: 200 }

/** 떨어지는 캐릭터: dy(SURF_Y 아래로 px), 회전, 투명도, 물에 잠겼는가 */
export function failFall(t: number, reduced: boolean): { dy: number; rot: number; alpha: number; under: boolean } {
  const drop = SEA_Y - SURF_Y
  if (t < FAIL_SEA_MS) {
    const k = Math.max(0, t) / FAIL_SEA_MS
    return { dy: drop * k * k, rot: reduced ? 0 : 1.1 * k, alpha: 1, under: false }
  }
  const s = (t - FAIL_SEA_MS) / 1000
  return {
    dy: drop + 54 * (1 - Math.exp(-4 * s)),
    rot: reduced ? 0 : 1.1 + 0.25 * Math.sin(s * 7) * Math.exp(-2 * s),
    alpha: Math.max(0.25, 1 - 1.1 * s),
    under: true,
  }
}

/** "62% too short" — 다음 섬 중심에서 얼마나 빗나갔는지(최대 사거리 대비) */
export function missLabel(dx: number, wind: number): string {
  const pct = Math.max(1, Math.round((Math.abs(dx) / rangeMax(wind)) * 100))
  return `${pct}% ${dx < 0 ? 'too short' : 'too far'}`
}

/**
 * 판이 끝난 뒤 결과 창 예약. RESULT_DELAY_MS 전에는 onShow를 부르지 않는다.
 * 돌려준 함수로 취소한다 — 새 판(다시 시작·모드 전환·R 키)이 시작되면 늦게 뜨는 창이 새 판을 덮지 않게.
 */
export function scheduleResult(onShow: () => void, onArm: () => void): () => void {
  const a = setTimeout(onShow, RESULT_DELAY_MS)
  const b = setTimeout(onArm, RESULT_DELAY_MS + RESULT_ARM_MS)
  return () => {
    clearTimeout(a)
    clearTimeout(b)
  }
}

// ── 입자(Slime의 Fx를 그대로 쓴다: 화면 y가 아래로 +, x는 세계 x로 넣고 카메라만큼 옮겨 그린다) ──
/** 물보라: 위쪽 부채꼴로 튀었다가 빠르게 떨어지는 물방울 */
export function splashDrops(p: Particles, x: number, y: number, count: number): void {
  const from = p.ps.length
  p.sparks(x, y, count, '#cfeaff', 320, 0.8)
  p.sparks(x, y, Math.ceil(count / 3), '#ffffff', 280, 0.65)
  for (const q of p.ps.slice(from)) {
    q.vy = -Math.abs(q.vy) - 170
    q.vx *= 0.5
    q.ay = 980
    q.size += 3
  }
}
