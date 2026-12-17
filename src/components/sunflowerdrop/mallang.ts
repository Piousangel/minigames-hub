import type { Game, Shot, Verdict } from '@/lib/games/dusksling/engine'

/**
 * 말랑이 표정·자세(카드 761 D7, 표시만) — 순간마다 다른 모습을 고르는 순수 함수. 그림은 art.tsx의 MallangFigure.
 * 스프라이트는 기존 webp(public/art/mallang-*.webp) 그대로 쓰고, 순간마다 다른 것은 변형(찌그러짐·늘어남·기울기·좌우 뒤집기·띄움)과
 * SVG 덧그림(눈썹·땀방울·속도선·도는 별·반짝임·먼지)뿐이다.
 * - 조준: 당기는 만큼 눌리고 쏠 쪽으로 기울며 그쪽을 본다, 다부진 눈썹, 세게(12+) 당기면 땀방울
 * - 비행: 날아가는 쪽으로 늘어나며 기울고 그쪽을 본다, 뒤로 속도선
 * - 맞음: 어지러운 얼굴로 튕겨 나오며 돈다, 머리 위 별
 * - 착지: 집 자리에 늘어난 채 떨어져 납작 눌렸다 출렁, 발밑 먼지
 * - 핌: 별을 안은 웃는 얼굴 + 반짝임(통통 뛰기는 CSS) · 시듦·점프 다 씀: 우는 얼굴로 처짐 + 땀방울 · 판 밖: 어지러운 얼굴 + 별
 */

export type Sprite = 'idle' | 'happy' | 'dizzy' | 'sad' | 'wave'
export type Extra = 'brows' | 'sweat' | 'speed' | 'stars' | 'sparkles' | 'dust'
export type Moment = 'idle' | 'aim' | 'fly' | 'hit' | 'drop' | 'land' | 'bloom' | 'wilt' | 'lost' | 'out'

export interface Pose {
  moment: Moment
  sprite: Sprite
  /** 가로·세로 배율 */
  sx: number
  sy: number
  /** 기울기(도, 시계 방향 +) */
  rot: number
  /** 왼쪽을 본다(스프라이트는 오른쪽을 보고 그려져 있다) */
  flip: boolean
  /** 발 자리보다 위로 띄움(판 칸) */
  lift: number
  extras: readonly Extra[]
  /** 덧그림 진행 0~1(별이 도는 각도·먼지 퍼짐) */
  phase: number
  /** 비행 방향(화면 좌표 단위 벡터) — 속도선은 그 반대쪽 */
  dir?: readonly [number, number]
}

/** 집 자리 말랑이 크기(판 칸) — 예전 1.2, D7 1.5. D8은 위 여유로 배율이 2~3% 줄어든 만큼 1.55로(화면 크기 유지) */
export const HOME_SIZE = 1.55
/** 날아가는·튕겨 나오는 말랑이 크기 — 예전 0.9, D7 1.05 */
export const FLY_SIZE = 1.08
/** 이 세기부터 조준할 때 땀방울 */
export const SWEAT_POWER = 12
/** 집 자리에서 차지하는 가로 반폭·높이(카메라가 담을 영역): 가장 세게 당긴 찌그러짐·당김 쏠림·반짝임, 통통 뛰기·별까지 */
export const HOME_REACH = (HOME_SIZE / 2) * 1.28 + 0.45 + 0.3
export const HOME_TALL = HOME_SIZE * 1.15 + 0.75

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const pose = (p: Partial<Pose> & Pick<Pose, 'moment' | 'sprite'>): Pose => ({ sx: 1, sy: 1, rot: 0, flip: false, lift: 0, extras: [], phase: 0, ...p })

export const idlePose = (faceLeft: boolean): Pose => pose({ moment: 'idle', sprite: 'idle', flip: faceLeft })

/** 조준: 눌림은 예전 그대로(세기 × 0.018, 최대 0.28) */
export function aimPose(aim: Shot): Pose {
  const squish = Math.min(0.28, aim.p * 0.018)
  return pose({
    moment: 'aim',
    sprite: 'idle',
    sx: 1 + squish,
    sy: 1 - squish,
    rot: clamp((90 - aim.a) * 0.2, -12, 12),
    flip: aim.a > 90,
    extras: aim.p >= SWEAT_POWER ? ['brows', 'sweat'] : ['brows'],
  })
}

/** 비행: 엔진 속도(하위 단위/틱, 위가 +). 빠를수록 길게 늘어난다(최대 24%) */
export function flyPose(vx: number, vy: number): Pose {
  const v = Math.hypot(vx, vy)
  const s = Math.min(0.24, (v / 240) * 0.24)
  // 비행 축(방향이 아니라 축): 위를 0°로 시계 방향, [-90°, 90°)로 접는다 — 내려갈 때도 늘어나는 축이 날아가는 축을 따른다
  const raw = (Math.atan2(vx, vy) * 180) / Math.PI
  const t = ((((raw + 90) % 180) + 180) % 180) - 90
  // 축에 가까운 몸 축(세로 |t|≤45 · 가로 그 밖)과의 차이 u만큼 돌리고, 대각선(늘임 0)에서 0으로 줄여 꼭대기·대각선에서도 끊기지 않게
  const u = Math.abs(t) <= 45 ? t : t - 90 * Math.sign(t)
  const k = Math.cos((2 * u * Math.PI) / 180) // 늘임 세기: 1 = 몸 축과 나란, 0 = 대각선
  const a = s * k
  const tall = Math.abs(t) <= 45
  const dir = v > 0 ? ([vx / v, -vy / v] as const) : ([0, -1] as const)
  return pose({ moment: 'fly', sprite: 'idle', sx: tall ? 1 - a * 0.55 : 1 + a, sy: tall ? 1 + a : 1 - a * 0.55, rot: u * (1 - Math.abs(u / 45) ** 3), flip: vx < 0, extras: ['speed'], dir })
}

/** 맞고 튕겨 나옴: p = 0~1(튕김 진행). 옆면은 가로로, 위·아랫면은 세로로 눌렸다 풀리며 튕긴 쪽으로 돈다 */
export function hitPose(p: number, vert: boolean, back: number): Pose {
  const sq = 0.3 * (1 - p) ** 3
  return pose({
    moment: 'hit',
    sprite: 'dizzy',
    sx: 1 - sq * (vert ? -0.6 : 1),
    sy: 1 + sq * (vert ? -1 : 0.6),
    rot: back * 160 * p,
    // 튕겨 나가는 쪽의 반대(맞은 블록)를 본 채 뒤로 구른다
    flip: back > 0,
    extras: ['stars'],
    phase: p,
  })
}

/** 집 자리로 돌아오기(맞은 뒤·판 밖으로 나간 뒤): 잠깐 비웠다가 위에서 떨어져 납작 눌렸다 출렁 */
export const ARRIVE_DELAY_MS = 170
export const DROP_MS = 170
export const LAND_MS = 240
const DROP_LIFT = 1.1

/** 길이 끝난 순간부터 ms → 집 자리 말랑이 모습과 불투명도. 다 내려앉았으면 null(쉬는 모습) */
export function arrival(ms: number, faceLeft: boolean): { pose: Pose; alpha: number } | null {
  if (ms < ARRIVE_DELAY_MS) return { pose: pose({ moment: 'drop', sprite: 'idle', flip: faceLeft, lift: DROP_LIFT }), alpha: 0 }
  const t = ms - ARRIVE_DELAY_MS
  if (t < DROP_MS) {
    const e = t / DROP_MS
    return { pose: pose({ moment: 'drop', sprite: 'idle', sx: 0.9, sy: 1.12, flip: faceLeft, lift: DROP_LIFT * (1 - e * e) }), alpha: Math.min(1, t / 40) }
  }
  const u = t - DROP_MS
  if (u >= LAND_MS) return null
  const amt = 0.26 * Math.exp(-u / 70) * Math.cos(u / 38)
  return { pose: pose({ moment: 'land', sprite: 'idle', sx: 1 + amt, sy: 1 - amt, flip: faceLeft, extras: ['dust'], phase: u / LAND_MS }), alpha: 1 }
}

/** 판이 멈춘 뒤 모습: 핌 · 시듦 · 판 밖 · 점프 다 씀 · 아직 위(다음 점프 기다림) */
export function restPose(status: Game['status'], verdict: Verdict | undefined, faceLeft: boolean): Pose {
  if (status === 'bloom') return pose({ moment: 'bloom', sprite: 'happy', flip: faceLeft, extras: ['sparkles'] })
  if (status === 'fail' && verdict === 'lost') return pose({ moment: 'lost', sprite: 'dizzy', flip: faceLeft, extras: ['stars'], phase: 0.15 })
  if (status === 'fail') return pose({ moment: verdict === 'wilt' ? 'wilt' : 'out', sprite: 'sad', sx: 1.04, sy: 0.94, flip: faceLeft, extras: ['sweat'] })
  return idlePose(faceLeft)
}

/** 스프라이트 파일 */
export const spriteHref = (s: Sprite) => `/art/mallang-${s}.webp`
