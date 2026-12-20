/**
 * Snake 움직임·손맛 연출(카드 780). 화면에만 쓰인다 — 엔진(src/lib/games/snake)·틱 간격·입력 처리·충돌 판정·점수·
 * 데일리 사과 순서·저장 키·공유 문구와 무관하다. 엔진 상태는 읽기만 하고(배열을 바꾸지 않는다), 돌려주는 것은
 * 판 위 좌표(칸 단위, 칸 중심 = i + 0.5)·SVG 경로 문자열뿐이다.
 *
 * 틱 사이 이어 그리기(2차): 엔진은 예전처럼 130ms마다 한 칸 가고, 틱 N에 머리를 새 칸에 둔 뒤 그 칸에서 틱 N+1의 방향을 정한다.
 * 화면은 틱 N 동안 '직전 칸 → 엔진이 방금 둔 칸'을 이어 그려 틱 N+1에 그 칸 중심에 정확히 닿는다(뒤따라 그리기).
 * 그래서 화면 머리는 엔진이 다음 방향을 정하는 칸을 절대 지나치지 않는다 — 틱 안 어느 때 꺾어도(두 번 꺾어도) 머리가
 * 지금 가고 있는 칸 중심에서 꺾이고, 부딪히는 자리도 보이는 그 칸이다. 입력은 그 프레임에 고개(머리 기울기·눈)로 받는다.
 * (1차는 머리를 다음 칸 쪽으로 앞서 그려서, 틱 뒤쪽에 꺾으면 이미 반 칸 넘게 지난 머리가 튀어 돌아와 꺾였다 — 카드 780 리뷰.)
 *
 * 움직임 줄이기: 엔진 칸 그대로(이어 그리기·고개 기울기 없음). 출렁임·입 벌림·입자 없음. 정보(머리 방향 눈, 꺾을 쪽 눈동자,
 * 죽은 머리 ×, 부딪힌 자리, +1)는 그대로.
 */
import { tick, type Dir, type Point, type SnakeState } from '@/lib/games/snake/engine'

export type Vec = { x: number; y: number }

export const DIR_VEC: Record<Dir, Vec> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
}
const ZERO: Vec = { x: 0, y: 0 }

// ── 다음 틱 읽기 ──
export interface NextStep {
  /** 다음 틱에 엔진이 쓸 방향 */
  dir: Dir
  /** 다음 틱에 죽는다(벽·몸) — 머리는 조금만 내민다 */
  fatal: boolean
  /** 다음 틱에 사과를 먹는다 — 꼬리는 그대로 */
  grows: boolean
}

const FIXED_RNG = () => 0

/** 다음 틱에 엔진이 할 일. 순수 tick을 고정 rng로 돌려 본다(새 사과 자리 포함 결과는 버린다). 끝난 판이면 부딪힌 방향. */
export function nextStep(s: SnakeState): NextStep {
  if (s.over) return { dir: s.dir, fatal: true, grows: false }
  const n = tick(s, FIXED_RNG)
  return { dir: n.dir, fatal: n.over, grows: !n.over && n.snake.length > s.snake.length }
}

// ── 틱 진행도 ──
/** 지난 틱(또는 출발)부터 지난 시간의 비율 0..1. 다음 틱이 늦게 오면 1에서 기다린다. */
export function tickProgress(now: number, since: number, tickMs: number): number {
  if (!(tickMs > 0)) return 0
  const p = (now - since) / tickMs
  return p <= 0 ? 0 : p >= 1 ? 1 : p
}

// ── 머리·꼬리 내밀기 ──
/** 죽는 칸 쪽으로는 이만큼만 내민다(칸 비율) — 벽·몸에 코를 댄 모습. 끝난 판도 이 자리에 머문다. */
export const FATAL_NUDGE = 0.3
/** 부딪힌 틱부터 코를 대는 데 걸리는 ms — 마지막 칸까지 오던 빠르기(1칸/130ms) 그대로 들어가 멈춘다(한 프레임에 0.3칸 튀지 않게) */
export const CRASH_NUDGE_MS = 60
/** 부딪힌 뒤 경과 ms → 코 대기 진행도 0..1(처음 빠르게, 끝에 멈춤) */
export const crashNudge = (ms: number) => {
  const u = Math.min(1, Math.max(0, ms / CRASH_NUDGE_MS))
  return 1 - (1 - u) * (1 - u)
}

/** 이번 틱 끝에 머리·꼬리가 칸 중심에서 얼마나 밀려 있을지(칸 단위). */
export interface Lead {
  head: Vec
  tail: Vec
}
export const NO_LEAD: Lead = { head: ZERO, tail: ZERO }

export function leadFor(snake: readonly Point[], step: NextStep): Lead {
  const d = DIR_VEC[step.dir]
  if (step.fatal) return { head: { x: d.x * FATAL_NUDGE, y: d.y * FATAL_NUDGE }, tail: ZERO }
  const n = snake.length
  const tail = step.grows || n < 2 ? ZERO : { x: snake[n - 2].x - snake[n - 1].x, y: snake[n - 2].y - snake[n - 1].y }
  return { head: d, tail }
}

/** lead를 진행도만큼(0 = 직전 칸 그대로, 1 = 끝까지). */
export function scaleLead(l: Lead, k: number): Lead {
  return { head: { x: l.head.x * k, y: l.head.y * k }, tail: { x: l.tail.x * k, y: l.tail.y * k } }
}

// ── 방금 돈 틱 한 번(뒤따라 그리기) ──
/** 직전 몸(from)에서 엔진이 방금 한 일(step) — 화면은 이번 틱 동안 from + scaleLead(leadFor(from, step), p)를 그린다. */
export interface Transit {
  from: readonly Point[]
  step: NextStep
}

/**
 * 직전 엔진 몸 → 지금 엔진 상태가 한 칸 전진(먹기 포함)이면 그 이동, 아니면 null(새 판·끝난 판·한 번에 여러 칸 — 그때는 엔진 칸 그대로).
 * 진행도 1의 모습 = 지금 엔진 몸 그대로라서, 다음 틱의 진행도 0과 이음매가 없다.
 */
export function transitOf(from: readonly Point[] | null, cur: SnakeState): Transit | null {
  if (!from || from.length === 0 || cur.over) return null
  const n = from.length
  const m = cur.snake.length
  const d = DIR_VEC[cur.dir]
  const h = cur.snake[0]
  if (h.x !== from[0].x + d.x || h.y !== from[0].y + d.y) return null
  if (m !== n && m !== n + 1) return null
  if (m > 1 && (cur.snake[1].x !== from[0].x || cur.snake[1].y !== from[0].y)) return null
  return { from, step: { dir: cur.dir, fatal: false, grows: m === n + 1 } }
}

// ── 고개 돌리기(입력을 그 프레임에 받는 표시) ──
/** 다음 틱에 꺾을 쪽으로 머리를 미리 기울이는 최대 각(도)과 걸리는 시간. 꺾은 뒤에는 몸이 그만큼 돌 때까지 남겨 둔다(되돌아가지 않게). */
export const LOOK_DEG = 30
export const LOOK_MS = 70
/** 진행 방향(from)에서 다음 방향(to)으로 도는 쪽: 시계(화면 y 아래) +1, 반시계 −1, 같거나 반대면 0. */
export function turnSign(from: Dir, to: Dir): -1 | 0 | 1 {
  const a = DIR_VEC[from]
  const b = DIR_VEC[to]
  const c = a.x * b.y - a.y * b.x
  return c > 0 ? 1 : c < 0 ? -1 : 0
}
export const DIR_DEG: Record<Dir, number> = { right: 0, down: 90, left: 180, up: -90 }
/** a에서 b로 가장 짧게 도는 각(도, −180..180). */
export function angleDiff(a: number, b: number): number {
  return ((((b - a) % 360) + 540) % 360) - 180
}
/** 고개 기울기 0..1: 입력 그 프레임에 바로 LOOK_FLICK만큼 돌고(받았다는 표시), 남은 만큼은 LOOK_MS 동안 빠르게 → 천천히. */
export const LOOK_FLICK = 0.35
export const lookEase = (u: number) => {
  const t = Math.min(1, Math.max(0, u))
  return LOOK_FLICK + (1 - LOOK_FLICK) * (1 - (1 - t) * (1 - t))
}

/**
 * 눈동자 위치(머리 기준 좌표, +x = 앞, +y = 시계 방향).
 * - 큐 0개(또는 끝난 판): 정면 (0, 0)
 * - 큐 1개: 꺾을 쪽(queue[0])으로 옆 눈길 (0, ±0.06)
 * - 큐 2개(한 틱 안 두 번째 입력 — 카드 780 마감, PR 804 리뷰 B 후속):
 *   고개는 다음 틱 방향(queue[0])을 유지하면서 눈동자를 queue 마지막 방향 쪽으로 즉시 돌려,
 *   음소거·진동 미지원 기기에서도 두 번째 입력이 들어간 그 프레임에 시각 반응을 준다.
 */
export function pupilOffset(headDir: Dir, s: SnakeState): Vec {
  if (s.over) return ZERO
  const q = s.queue ? s.queue : s.pendingDir !== s.dir ? [s.pendingDir] : []
  if (q.length === 0) return ZERO
  const s1 = turnSign(headDir, q[0])
  if (q.length === 1) return { x: 0, y: s1 * 0.06 }
  const last = q[q.length - 1]
  const a = DIR_VEC[headDir]
  const b = DIR_VEC[last]
  const dot = a.x * b.x + a.y * b.y
  if (dot < 0) return { x: -0.05, y: s1 * 0.06 } // U턴(예: 위→왼→아래): 뒤쪽으로 당겨 본다
  if (dot > 0) return { x: 0.03, y: s1 * 0.03 } // 지그재그(예: 위→오른→위): 앞·옆으로 본다
  return { x: 0, y: turnSign(headDir, last) * 0.06 }
}

// ── 빠른 연속 먹기 꽃 키우기(카드 780 D4 — 화면 연출만, 저장 0) ──
/** 이 시간(ms) 안에 연달아 사과를 먹으면 꽃이 한 단계 더 크게 핀다(3초 내 2개 이상). */
export const FAST_EAT_WINDOW_MS = 3000
/** 연속 먹기 꽃 크기 단계 상한(0 = 보통, 1~3 = 빠른 연속). */
export const MAX_BLOOM_STREAK = 3
const BLOOM_SCALES = [1, 1.16, 1.28, 1.38] as const

/** 직전 먹기와의 틱 간격 → 이번 꽃의 빠른 연속 먹기 단계(0~MAX_BLOOM_STREAK). */
export function nextBloomStreak(prev: number, gapTicks: number | null, tickMs = 130): number {
  const maxTicks = Math.floor(FAST_EAT_WINDOW_MS / tickMs)
  if (gapTicks === null || gapTicks > maxTicks) return 0
  return Math.min(prev + 1, MAX_BLOOM_STREAK)
}

/** 빠른 연속 먹기 단계 → 판 위 꽃 배율(보통 1, 3초 내 2개 1.16, 3개 1.28, 4개+ 1.38). */
export function bloomScale(streak: number): number {
  const i = Math.max(0, Math.min(MAX_BLOOM_STREAK, Math.floor(streak)))
  return BLOOM_SCALES[i]
}

/** 먹은 자리 '+1' 세로 오프셋(칸): 맨 윗줄(y=0, 중심 0.5)은 위 테두리 밖으로 나가지 않게 아래쪽에 띄운다. */
export function plusOffsetY(y: number): number {
  return y < 1.2 ? 1.05 : -0.62
}

// ── 몸 중심선 ──
const lerp = (a: Vec, b: Vec, k: number): Vec => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k })

/** 몸 중심선 꼭짓점(머리부터). 칸 중심을 잇고, 머리·꼬리만 lead만큼 밀린다. 겹친 점은 하나로. */
export function spinePoints(snake: readonly Point[], lead: Lead): Vec[] {
  const out: Vec[] = []
  const push = (v: Vec) => {
    const last = out[out.length - 1]
    if (!last || Math.hypot(v.x - last.x, v.y - last.y) > 1e-6) out.push(v)
  }
  const n = snake.length
  if (n === 0) return out
  push({ x: snake[0].x + 0.5 + lead.head.x, y: snake[0].y + 0.5 + lead.head.y })
  for (let i = 0; i < n - 1; i++) push({ x: snake[i].x + 0.5, y: snake[i].y + 0.5 })
  push({ x: snake[n - 1].x + 0.5 + lead.tail.x, y: snake[n - 1].y + 0.5 + lead.tail.y })
  return out
}

/** 꺾이는 마디의 둥근 반지름(칸). 이웃 마디와 반씩 나눠 쓴다(1칸 = 0.5 + 0.5). */
export const CORNER_R = 0.5
const ARC_STEPS = 6

export interface Spine {
  /** 머리부터 촘촘한 중심선 점 */
  pts: Vec[]
  /** 각 점까지의 길이(칸) */
  at: number[]
  len: number
}

/** 꼭짓점을 둥근 모서리로 이은 뒤 일정 간격(step 칸)으로 다시 찍는다. 같은 모양이면 같은 점(결정적). */
export function sampleSpine(v: readonly Vec[], step = 0.25): Spine {
  if (v.length < 2) return { pts: v.map((p) => ({ ...p })), at: v.map(() => 0), len: 0 }
  const dense: Vec[] = [v[0]]
  const m = v.length
  const segLen = (i: number) => Math.hypot(v[i + 1].x - v[i].x, v[i + 1].y - v[i].y)
  // 마디 i가 쓸 수 있는 반지름: 양 끝 마디(머리·꼬리)에 붙은 선분은 통째로, 가운데 선분은 반만
  const allow = (seg: number) => (seg === 0 || seg === m - 2 ? segLen(seg) : segLen(seg) / 2)
  for (let i = 1; i < m - 1; i++) {
    const a = { x: v[i].x - v[i - 1].x, y: v[i].y - v[i - 1].y }
    const b = { x: v[i + 1].x - v[i].x, y: v[i + 1].y - v[i].y }
    const la = Math.hypot(a.x, a.y)
    const lb = Math.hypot(b.x, b.y)
    const cross = a.x * b.y - a.y * b.x
    const r = Math.min(CORNER_R, allow(i - 1), allow(i))
    if (Math.abs(cross) < 1e-9 * la * lb || r < 1e-6) {
      dense.push(v[i])
      continue
    }
    const p0 = { x: v[i].x - (a.x / la) * r, y: v[i].y - (a.y / la) * r }
    const p2 = { x: v[i].x + (b.x / lb) * r, y: v[i].y + (b.y / lb) * r }
    for (let k = 0; k <= ARC_STEPS; k++) {
      const t = k / ARC_STEPS
      const u = 1 - t
      dense.push({ x: u * u * p0.x + 2 * u * t * v[i].x + t * t * p2.x, y: u * u * p0.y + 2 * u * t * v[i].y + t * t * p2.y })
    }
  }
  dense.push(v[m - 1])
  // 누적 길이 → 일정 간격으로 다시 찍기(끝점 포함)
  const cum = [0]
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y))
  const len = cum[cum.length - 1]
  const pts: Vec[] = []
  const at: number[] = []
  let j = 0
  const count = Math.max(1, Math.ceil(len / step - 1e-9))
  for (let k = 0; k <= count; k++) {
    const s = k === count ? len : k * step
    while (j < dense.length - 2 && cum[j + 1] < s) j++
    const seg = cum[j + 1] - cum[j]
    const t = seg > 0 ? (s - cum[j]) / seg : 0
    pts.push(lerp(dense[j], dense[j + 1], Math.min(1, Math.max(0, t))))
    at.push(s)
  }
  return { pts, at, len }
}

/** 중심선 위 길이 s(칸) 자리의 점. */
export function pointAt(sp: Spine, s: number): Vec {
  const { pts, at } = sp
  if (pts.length === 0) return { ...ZERO }
  if (s <= 0 || pts.length === 1) return { ...pts[0] }
  if (s >= sp.len) return { ...pts[pts.length - 1] }
  let i = 1
  while (i < at.length - 1 && at[i] < s) i++
  const t = (s - at[i - 1]) / (at[i] - at[i - 1] || 1)
  return lerp(pts[i - 1], pts[i], t)
}

// ── 몸 굵기 ──
/** 몸 반폭(칸). 머리 반폭은 HEAD_RY. */
export const BODY_W = 0.39
export const HEAD_RX = 0.53
export const HEAD_RY = 0.48
/** 먹은 사과가 목에서 꼬리로 내려가는 혹 — 반폭 배율·반경(칸)·속도(칸/ms) */
export const BULGE_GAIN = 0.42
export const BULGE_SPAN = 0.6
export const BULGE_SPEED = 1 / 70
export const BULGE_START = 0.45

/** 꼬리 쪽 가늘어지는 길이(칸) — 짧은 뱀은 몸의 1/3까지만(첫 3칸 뱀이 당근처럼 보이지 않게). */
export const taperLen = (len: number) => Math.min(1.8, len * 0.34)

export function halfWidth(s: number, len: number, bulges: readonly number[]): number {
  let w = BODY_W
  const T = taperLen(len)
  if (T > 0 && s > len - T) {
    const u = Math.max(0, (len - s) / T)
    w *= 0.32 + 0.68 * Math.pow(u, 0.75)
  }
  let bump = 0
  for (const b of bulges) {
    const d = Math.abs(s - b) / BULGE_SPAN
    if (d < 1) bump = Math.max(bump, Math.pow(Math.cos((d * Math.PI) / 2), 2))
  }
  return w * (1 + BULGE_GAIN * bump)
}

/** 먹은 시각들 → 지금 혹 자리(중심선 길이). 꼬리를 지난 것은 뺀다. 움직임 줄이기면 없음. */
export function bulgePositions(eatTimes: readonly number[], now: number, len: number): number[] {
  const out: number[] = []
  for (const t of eatTimes) {
    const s = BULGE_START + (now - t) * BULGE_SPEED
    if (now >= t && s < len + BULGE_SPAN) out.push(s)
  }
  return out
}

const f = (n: number) => (Math.round(n * 1000) / 1000).toString()

/** 굵기가 변하는 몸 윤곽(머리부터 왼쪽 → 꼬리 둥근 끝 → 오른쪽 → 머리 둥근 끝). 비거나 점 하나면 원. */
export function outlinePath(sp: Spine, bulges: readonly number[]): string {
  const { pts, at, len } = sp
  if (pts.length === 0) return ''
  if (pts.length === 1 || len < 1e-6) {
    const p = pts[0]
    const w = BODY_W
    return `M${f(p.x - w)} ${f(p.y)}a${f(w)} ${f(w)} 0 1 0 ${f(2 * w)} 0a${f(w)} ${f(w)} 0 1 0 ${f(-2 * w)} 0Z`
  }
  const L: string[] = []
  const R: string[] = []
  let w0 = 0
  let wn = 0
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const tl = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const nx = -(b.y - a.y) / tl
    const ny = (b.x - a.x) / tl
    const w = halfWidth(at[i], len, bulges)
    if (i === 0) w0 = w
    if (i === pts.length - 1) wn = w
    L.push(`${f(pts[i].x + nx * w)} ${f(pts[i].y + ny * w)}`)
    R.push(`${f(pts[i].x - nx * w)} ${f(pts[i].y - ny * w)}`)
  }
  R.reverse()
  return `M${L.join('L')}A${f(wn)} ${f(wn)} 0 0 0 ${R[0]}L${R.join('L')}A${f(w0)} ${f(w0)} 0 0 0 ${L[0]}Z`
}

/** 중심선의 [from, to] 구간을 폴리라인 경로로(무늬·하이라이트용). offset이면 빛(왼쪽 위) 쪽으로 반폭 × offset만큼 비킨다. */
export function centerPath(sp: Spine, from: number, to: number, offset = 0, bulges: readonly number[] = []): string {
  const { pts, at, len } = sp
  if (pts.length < 2 || to - from < 0.05) return ''
  const out: string[] = []
  const LX = -0.5
  const LY = -0.85
  const add = (p: Vec, i: number, s: number) => {
    if (!offset) {
      out.push(`${f(p.x)} ${f(p.y)}`)
      return
    }
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    const tl = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const nx = -(b.y - a.y) / tl
    const ny = (b.x - a.x) / tl
    const k = offset * halfWidth(s, len, bulges) * (nx * LX + ny * LY)
    out.push(`${f(p.x + nx * k)} ${f(p.y + ny * k)}`)
  }
  const first = pointAt(sp, from)
  let i0 = 1
  while (i0 < at.length && at[i0] <= from) i0++
  add(first, Math.max(0, i0 - 1), from)
  for (let i = i0; i < at.length && at[i] < to; i++) add(pts[i], i, at[i])
  let iEnd = 1
  while (iEnd < at.length - 1 && at[iEnd] < to) iEnd++
  add(pointAt(sp, to), iEnd, to)
  return `M${out.join('L')}`
}

// ── 머리 ──
export interface HeadPose {
  x: number
  y: number
  /** 바라보는 방향(도, 오른쪽 0 · 시계 방향 +) */
  angle: number
}

/** 머리 자리와 방향: 중심선 맨 앞 점, 그 뒤 0.45칸 점에서 머리로 향하는 방향(꺾는 중엔 그 사이로 돈다). */
export function headPose(sp: Spine, fallback: Dir): HeadPose {
  const h = sp.pts[0] ?? ZERO
  const back = pointAt(sp, Math.min(0.45, sp.len))
  const dx = h.x - back.x
  const dy = h.y - back.y
  const d = Math.hypot(dx, dy) > 1e-6 ? { x: dx, y: dy } : DIR_VEC[fallback]
  return { x: h.x, y: h.y, angle: (Math.atan2(d.y, d.x) * 180) / Math.PI }
}

/** 먹은 뒤 머리 한 번 부풀기(배율). 0~GULP_MS. */
export const GULP_MS = 160
export function gulpScale(sinceEat: number): number {
  if (!(sinceEat >= 0) || sinceEat >= GULP_MS) return 1
  return 1 + 0.2 * Math.sin((sinceEat / GULP_MS) * Math.PI)
}

/** 입 벌림 0..1: 다음 칸이 사과면 다가가며 벌리고(진행도), 먹은 직후 닫힌다. */
export function mouthOpen(step: NextStep, p: number): number {
  return step.grows ? Math.min(1, Math.max(0, (p - 0.15) / 0.6)) : 0
}

// ── 한 프레임 ──
export interface FrameInput {
  snake: readonly Point[]
  dir: Dir
  lead: Lead
  bulges?: readonly number[]
}
export interface Frame {
  body: string
  bands: string
  shine: string
  head: HeadPose
  len: number
}

/** 엔진 몸 + 내밀기 → 그릴 경로들. 순수(입력을 바꾸지 않는다). */
export function frameFor({ snake, dir, lead, bulges = [] }: FrameInput): Frame {
  const sp = sampleSpine(spinePoints(snake, lead))
  const T = taperLen(sp.len)
  return {
    body: outlinePath(sp, bulges),
    // 무늬 띠: 머리 밑에서 시작해 꼬리 가늘어지기 전까지(머리에서 잰 길이라 몸과 같이 흘러간다)
    bands: centerPath(sp, 0, Math.max(0, sp.len - T * 0.75)),
    shine: centerPath(sp, 0.55, Math.max(0.55, sp.len - T * 0.55), 0.5, bulges),
    head: headPose(sp, dir),
    len: sp.len,
  }
}

// ── 부딪힌 자리 ──
/** 머리 칸과 부딪힌 칸(벽 밖 포함)의 경계 — 별이 터지는 자리. */
export function crashPoint(s: SnakeState): Vec {
  const h = s.snake[0]
  const d = DIR_VEC[s.dir]
  return { x: h.x + 0.5 + d.x * 0.5, y: h.y + 0.5 + d.y * 0.5 }
}

// ── 먹기 입자(결정적 — Math.random을 쓰지 않는다: 엔진 사과 rng 순서를 건드리지 않게) ──
export const EAT_FX_MS = 650
export interface Crumb {
  dx: number
  dy: number
  r: number
  kind: 'apple' | 'leaf' | 'spark'
  rot: number
}
export function eatCrumbs(n: number, count = 9): Crumb[] {
  const out: Crumb[] = []
  const spin = ((n * 47) % 360) * (Math.PI / 180)
  for (let i = 0; i < count; i++) {
    const a = spin + (i / count) * Math.PI * 2
    const dist = 0.85 + ((i * 37 + n * 13) % 5) * 0.12
    const kind: Crumb['kind'] = i % 3 === 0 ? 'leaf' : i % 3 === 1 ? 'apple' : 'spark'
    out.push({ dx: Math.cos(a) * dist, dy: Math.sin(a) * dist, r: kind === 'spark' ? 0.12 : 0.17, kind, rot: ((i * 83 + n * 29) % 180) - 90 })
  }
  return out
}

/** 부딪힘 먼지(결정적). */
export function crashDust(d: Dir): Vec[] {
  const v = DIR_VEC[d]
  // 부딪힌 방향 반대쪽(머리 쪽)으로 부채꼴 5개
  const base = Math.atan2(-v.y, -v.x)
  return [-1.1, -0.55, 0, 0.55, 1.1].map((o, i) => ({ x: Math.cos(base + o) * (0.55 + (i % 2) * 0.2), y: Math.sin(base + o) * (0.55 + (i % 2) * 0.2) }))
}
