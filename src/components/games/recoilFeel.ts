/**
 * Recoil 끝나는 순간(카드 796): 마지막 별을 먹은 배·멈춘 배를 판 위에 먼저 보이고 결과 창은 RESULT_DELAY_MS 뒤.
 * 화면 전용 순수 함수 — 엔진 상태를 읽기만 한다(엔진·점수·저장 diff 0).
 */

/** 끝 → 결과 창(ms). 별 버스트(0.4초)와 배 고리(0.6초)가 끝난 뒤 */
export const RESULT_DELAY_MS = 700

/** 카드 796: 움직임 줄이기에서는 끝 결과 창 지연도 0으로 둔다(즉시 정적 전환). */
export function recoilResultDelay(reduced: boolean): number {
  return reduced ? 0 : RESULT_DELAY_MS
}

/**
 * 카드 796 (R5): 헤더 다시 시작 버튼 문구(동작은 그대로).
 * 아직 끝낸 판이 없는 Daily 첫 시도에는 'Replay Daily' 대신 'Restart'를 쓴다.
 */
export function newGameButtonLabel(opts: {
  challenge: boolean
  over: boolean
  mode: 'daily' | 'practice'
  dailyDone: boolean
}): string {
  if (opts.challenge) return opts.over ? 'Rematch' : 'Restart'
  if (opts.over) return 'Play again'
  if (opts.mode === 'daily') return opts.dailyDone ? 'Replay Daily' : 'Restart'
  return 'New Board'
}

export type RecoilEndKind = 'win' | 'stalled' | 'drifted'

export interface RecoilEndMark {
  kind: RecoilEndKind
  /** 판 좌표(엔진 단위 / FP) */
  x: number
  y: number
  /** 배 옆 이름표 */
  label: string
  /** 이름표를 배 아래에 둘지(배가 판 위끝 가까이면 위로 두면 잘린다) */
  below: boolean
}

/** 이름표를 아래로 내리는 배 높이(판 좌표). 이름표 높이 ≈ 판 높이의 12% */
const LABEL_FLIP_Y = 34

/** 카드 796: 판 위끝 가까이에서 먹은 별의 '+100' 팝업은 탄창 줄을 가리지 않게 아래로 띄운다. */
export function floatDown(y: number): boolean {
  return y < LABEL_FLIP_Y
}

/**
 * 끝난 판의 표시: 이기면 배 자리(마지막 별을 먹은 곳)에 별 개수, 지면 멈춤/떠내려감.
 * phase가 끝이 아니면 null.
 */
export function endMark(
  phase: string,
  endReason: string | null | undefined,
  x: number,
  y: number,
  collected: number,
  total: number,
): RecoilEndMark | null {
  if (phase !== 'won' && phase !== 'lost') return null
  const kind: RecoilEndKind = phase === 'won' ? 'win' : endReason === 'stalled' ? 'stalled' : 'drifted'
  const label = kind === 'win' ? `★ ${collected}/${total}` : kind === 'stalled' ? 'Stalled' : 'Drifted out'
  return { kind, x, y, label, below: y < LABEL_FLIP_Y }
}

// ───────── 2차(카드 796): 쏘기·튕김·별 먹기 손맛 ─────────
// 모두 화면 전용 순수 함수·상수다. 엔진 상태를 읽기만 하고, Math.random·Date를 쓰지 않아 같은 사건이면 같은 그림이 나온다.

/** 연출 길이(ms) — CSS 애니메이션 길이와 같다 */
export const FEEL_MS = {
  /** 쏜 순간 몸이 조준 쪽으로 눌렸다 갈 쪽으로 늘어나는 스쿼시 */
  fire: 220,
  /** 벽·판 가장자리에 부딪혀 납작해졌다 돌아오는 스쿼시 */
  bounce: 170,
  /** 분사구에서 꽃가루가 퍼지는 시간 */
  puff: 360,
  /** 먹은 별이 젤리 쪽으로 빨려 들며 작아지는 시간 + 조각 */
  pop: 420,
  /** 부딪힌 자리 먼지 */
  dust: 300,
  /** 먹은 자리 '+100' 떠오름(움직임 줄이기면 같은 시간 동안 제자리에 보였다 사라진다) */
  float: 900,
} as const

/** 누르고 끄는 동안(당김) 몸 스쿼시: 조준 축으로 눌리고 옆으로 퍼진다. 분사구는 몸 쪽으로 당겨진다. */
export const PULL = { along: 0.8, across: 1.14, nozzleBack: 2.4 } as const

/** 튕김 소리 음 높이(공용 'flag' 배율) — 예전 440Hz 딱 → 낮고 둥근 퐁 */
export const BOUNCE_PITCH = 0.7
/** 끄는 동안 조준이 한 칸 바뀔 때 '똑'(공용 'tick' 배율) */
export const AIM_TICK_PITCH = 1.6

/** 연달아 먹은 별의 음 높이 배율(장조 펜타토닉: 도 레 미 솔 라 …). i = 이번 판에서 몇 번째 별(0부터) */
const STAR_STEPS = [0, 2, 4, 7, 9, 12, 14]
export function starPitch(i: number): number {
  const k = STAR_STEPS[Math.max(0, Math.min(STAR_STEPS.length - 1, Math.floor(i)))]
  return 2 ** (k / 12)
}

export type FeelEvent = 'fire' | 'bounce' | 'star' | 'bank' | 'win' | 'lose' | 'dry'
/** 진동 패턴(지원 기기만, 음소거면 부르지 않는다). 0 = 진동 없음 */
export const BUZZ: Record<FeelEvent, number | readonly number[]> = {
  fire: 10,
  bounce: 6,
  star: 14,
  bank: [10, 30, 14],
  win: [20, 40, 30],
  lose: 60,
  dry: 0,
}

/** 진동을 건다(지원 기기·탭이 보일 때만). 걸었으면 true */
export function buzz(pattern: number | readonly number[]): boolean {
  if (pattern === 0 || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false
  if (typeof document !== 'undefined' && document.hidden) return false
  try {
    return navigator.vibrate(typeof pattern === 'number' ? pattern : [...pattern])
  } catch {
    return false
  }
}

/**
 * 화면 좌표 → 판 좌표(엔진 단위 / FP). 판 SVG의 화면 사각형 비율만 쓰므로 화면 배율·판 크기(390의 334px, 1366의 576px)가
 * 달라도 같은 상대 위치면 같은 판 좌표다. 크기가 0이면 null.
 */
export function clientToArena(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  arenaW: number,
  arenaH: number,
): { x: number; y: number } | null {
  if (rect.width === 0 || rect.height === 0) return null
  return { x: ((clientX - rect.left) * arenaW) / rect.width, y: ((clientY - rect.top) * arenaH) / rect.height }
}

/** 16방위(0 = 오른쪽, 4 = 아래) → 각도(도) */
export const dirDeg = (d: number): number => d * 22.5

/**
 * 젤리 눈이 볼 쪽(단위 벡터): 움직이면 속도 방향, 멈춰 있으면 조준 반대쪽(쏘면 갈 쪽).
 * aimVec = 엔진 DIRS[aim](×256).
 */
export function lookVector(vx: number, vy: number, aimVec: readonly [number, number]): [number, number] {
  let x = vx
  let y = vy
  if (x === 0 && y === 0) {
    x = -aimVec[0]
    y = -aimVec[1]
  }
  const m = Math.hypot(x, y)
  return m === 0 ? [0, 0] : [x / m, y / m]
}

/**
 * 튕긴 축: 이번 프레임에 가로 속도 부호가 뒤집혔으면 0(좌우 벽 — 몸을 가로로 누른다), 세로가 뒤집혔으면 90.
 * 둘 다 아니면(한 프레임에 여러 틱이 돌아 다시 같은 부호) 가까운 판 가장자리 쪽으로 정한다.
 */
export function bounceAxis(
  prev: { vx: number; vy: number },
  next: { x: number; y: number; vx: number; vy: number },
  arenaW: number,
  arenaH: number,
): 0 | 90 {
  const flipX = prev.vx !== 0 && Math.sign(prev.vx) === -Math.sign(next.vx)
  const flipY = prev.vy !== 0 && Math.sign(prev.vy) === -Math.sign(next.vy)
  if (flipX && !flipY) return 0
  if (flipY && !flipX) return 90
  const dx = Math.min(next.x, arenaW - next.x)
  const dy = Math.min(next.y, arenaH - next.y)
  return dx <= dy ? 0 : 90
}

/** 부딪힌 자리(몸 가장자리): 축 0이면 튕기기 전 가로로 가던 쪽, 90이면 세로로 가던 쪽 */
export function contactPoint(axis: 0 | 90, x: number, y: number, prev: { vx: number; vy: number }, r: number): { x: number; y: number } {
  if (axis === 0) return { x: x + Math.sign(prev.vx || 1) * r, y }
  return { x, y: y + Math.sign(prev.vy || 1) * r }
}

/** 닿아 눌린 몸 한 장: deg = 닿은 면 쪽(도), k = 그 방향 배율, spread = 옆 배율 */
export interface Squish {
  deg: number
  k: number
  spread: number
}

/**
 * 몸이 판 가장자리·벽에 닿아 있으면 닿은 쪽으로 눌린 모양(그림만 — 위치·엔진은 그대로).
 * 그림 몸 반지름 r(JELLY_R)이 판정 반지름(SHIP_R)보다 커서, 그대로 그리면 닿을 때마다 몸이 벽돌·틀 안으로 박혀 보인다.
 * 가장 가까운 면까지 거리 d가 r보다 작으면 그 방향으로 k = max(minK, d/r)배 눌러 몸 가장자리가 면에 딱 붙게 하고, 옆으로 조금 퍼진다.
 * 움직임이 아니라 자리에 따른 모양이라 움직임 줄이기에서도 같다. walls는 엔진 좌표(÷ unit = 판 단위).
 */
export function contactSquish(
  x: number,
  y: number,
  walls: readonly { x: number; y: number; w: number; h: number }[],
  arenaW: number,
  arenaH: number,
  r: number,
  unit = 1,
  minK = 0.55,
): Squish | null {
  let d = x
  let deg = 180
  const edges: Array<[number, number]> = [
    [arenaW - x, 0],
    [y, -90],
    [arenaH - y, 90],
  ]
  for (const [dist, a] of edges) {
    if (dist < d) {
      d = dist
      deg = a
    }
  }
  for (const w of walls) {
    const wx = w.x / unit
    const wy = w.y / unit
    const px = Math.min(Math.max(x, wx), wx + w.w / unit)
    const py = Math.min(Math.max(y, wy), wy + w.h / unit)
    const dist = Math.hypot(px - x, py - y)
    if (dist > 0 && dist < d) {
      d = dist
      deg = (Math.atan2(py - y, px - x) * 180) / Math.PI
    }
  }
  if (d >= r) return null
  const k = Math.max(minK, d / r)
  return { deg, k, spread: 1 + (1 - k) * 0.5 }
}

export interface Particle {
  /** 끝 위치(시작점 기준, 판 단위) */
  dx: number
  dy: number
  r: number
  delay: number
}

/** seq·i로 정해지는 0~1 값(Math.random 대신 — 같은 사건이면 같은 그림) */
function jitter(seq: number, i: number): number {
  const v = Math.sin(seq * 12.9898 + i * 78.233) * 43758.5453
  return v - Math.floor(v)
}

/**
 * 부채꼴로 퍼지는 알갱이 n개: baseDeg 쪽으로 ±spread/2, 거리 dist·(0.65~1), 반지름 r·(0.7~1.2).
 * 꽃가루(쏘기)·별 조각(먹기)·먼지(튕김)가 같이 쓴다.
 */
export function spray(seq: number, n: number, baseDeg: number, spreadDeg: number, dist: number, r: number): Particle[] {
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1)
    const a = ((baseDeg + (t - 0.5) * spreadDeg + (jitter(seq, i) - 0.5) * (spreadDeg / Math.max(1, n))) * Math.PI) / 180
    const d = dist * (0.65 + 0.35 * jitter(seq, i + 17))
    return {
      dx: +(Math.cos(a) * d).toFixed(2),
      dy: +(Math.sin(a) * d).toFixed(2),
      r: +(r * (0.7 + 0.5 * jitter(seq, i + 31))).toFixed(2),
      delay: Math.round(jitter(seq, i + 47) * 40),
    }
  })
}

/** 먹은 자리 떠오르는 글: 은행 샷이면 '+150'(별 100 + 은행 50)에 'BANK' */
export function floatText(starPts: number, bankPts: number, bank: boolean): string {
  return bank ? `BANK +${starPts + bankPts}` : `+${starPts}`
}
