import { BUBBLE_H, BUBBLE_MAX_W } from './guide'
import { BOARD_W, CONST, type Pt, type Rect, type Stage } from './types'

/**
 * 판 위 HUD와 손맛 연출의 상태·자리 계산(카드 760). 전부 화면 전용이다 — 엔진·점수·시도 규칙·저장·서버 검증과 무관하고,
 * 엔진이 낸 결과와 재생 궤적을 읽기만 한다. SlimeProto 렌더 루프가 이 함수들로 그릴 것과 낼 소리를 정한다. 좌표는 보드 390×560.
 *
 * - 별 목표 카운터: 판 왼쪽 위 알약(☆☆☆ 0/3). 별을 먹으면 그 자리에서 카운터 칸으로 날아가 채워진다. 착지하면 못 먹은 칸은 회색 윤곽,
 *   3/3이면 칸이 차례로 터진다. 실패하면 먹은 칸이 흐려진다(점수에 들어가지 않으니까).
 * - 잉크 띠: 판 윗변 바로 안쪽(예전 판 위 별도 막대). 말풍선 맨 위(y 14)보다 위라 겹치지 않는다.
 * - 둘 다 위쪽 스크롤 띠(판 높이 8% = 44.8) 안에 있어 선 긋는 자리를 뺏지 않는다.
 * - 움직임 줄이기(calm): 날기·튀기·출렁임·빨려 듦 같은 큰 움직임은 빼고, 칸이 차고 회색이 되는 정보는 그대로 보인다.
 */

const clamp01 = (q: number) => Math.max(0, Math.min(1, q))

// ── 자리 ────────────────────────────────────────────────────────────────
/** 잉크 띠(판 윗변 안쪽). */
export const INK_STRIP: Rect = { x0: 12, y0: 2, x1: BOARD_W - 12, y1: 7 }
/** 별 카운터 알약(왼쪽 위): 칸 3개 + 'n/3' 글자. */
export const COUNTER = { x: 10, y: 9, h: 24, padX: 6, slot: 20, gap: 1, textW: 26 } as const
export function counterRect(): Rect {
  const w = COUNTER.padX * 2 + 3 * COUNTER.slot + 2 * COUNTER.gap + COUNTER.textW
  return { x0: COUNTER.x, y0: COUNTER.y, x1: COUNTER.x + w, y1: COUNTER.y + COUNTER.h }
}
/** k번째 칸(0부터) 가운데. */
export const slotCenter = (k: number): Pt => ({ x: COUNTER.x + COUNTER.padX + COUNTER.slot / 2 + k * (COUNTER.slot + COUNTER.gap), y: COUNTER.y + COUNTER.h / 2 })

function bubbleBand(o: { cy: number; left?: number; right?: number }): { left: number; right: number; hits: boolean } {
  const left0 = o.left ?? 8
  const right = o.right ?? BOARD_W - 8
  const c = counterRect()
  const hits = o.cy - BUBBLE_H / 2 < c.y1 && o.cy + BUBBLE_H / 2 > c.y0
  return { left: hits ? Math.max(left0, c.x1 + 6) : left0, right, hits }
}

/** 두 줄 말풍선 높이(한 줄 32). */
export const BUBBLE2_H = 50
/** 한 줄로 이만큼(실제 폭 대비)보다 더 좁혀야 하면 두 줄로 접는다. */
const SQUEEZE_MIN = 0.85
const BUBBLE_PAD = 28
export interface TopBubble {
  cx: number
  cy: number
  w: number
  h: number
  lines: string[]
}
/**
 * 판 위쪽 말풍선 배치(카드 760 리뷰): 카운터 옆으로 비켜 선 자리가 너무 좁으면(Redraw가 오른쪽에 있는 실패·착지 화면) 글자를 옆으로 짓누르지 않고
 * 두 줄로 접는다. 윗변은 한 줄일 때와 같고 아래로만 18px 늘어난다 — 카운터 오른쪽(x ≥ 카운터 끝 + 6)이라 말랑이(시작 자리 x ≤ 104)를 덮지 않는다.
 * wrap = false(시작 말풍선 — STAGE 카드가 한 줄 자리를 피해 놓인다)면 예전처럼 한 줄로 좁힌다. measure = 글자 폭(캔버스 measureText).
 */
export function topBubbleLayout(text: string, measure: (s: string) => number, o: { cy: number; left?: number; right?: number; center?: boolean; wrap?: boolean }): TopBubble {
  const { left, right, hits } = bubbleBand(o)
  const band = Math.max(60, right - left)
  const natural = Math.min(BUBBLE_MAX_W, measure(text) + BUBBLE_PAD)
  const place = (w: number) => ((o.center ?? true) ? Math.min(right - w / 2, Math.max(left + w / 2, BOARD_W / 2)) : left + w / 2)
  const words = text.split(' ')
  if (!o.wrap || !hits || natural <= band / SQUEEZE_MIN || words.length < 2) {
    const w = Math.min(natural, band)
    return { cx: place(w), cy: o.cy, w, h: BUBBLE_H, lines: [text] }
  }
  // 두 줄: 두 줄 중 긴 줄이 가장 짧아지는 띄어쓰기에서 나눈다
  let best: [string, string] = [text, '']
  let bestW = Infinity
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ')
    const b = words.slice(i).join(' ')
    const m = Math.max(measure(a), measure(b))
    if (m < bestW) {
      bestW = m
      best = [a, b]
    }
  }
  const w = Math.min(band, bestW + BUBBLE_PAD)
  return { cx: place(w), cy: o.cy - BUBBLE_H / 2 + BUBBLE2_H / 2, w, h: BUBBLE2_H, lines: best }
}

// ── 별 카운터 상태 ───────────────────────────────────────────────────────
/** 먹은 별이 카운터 칸까지 나는 시간. */
export const FLY_MS = 520
/** 3/3 착지 연출: 칸이 하나씩 터지는 간격. */
export const PERFECT_STEP_MS = 200
const POP_MS = 260
const BURST_MS = 320
const GREY_MS = 280

export interface Flight {
  slot: number
  from: Pt
  t0: number
}
export interface StarHud {
  /** 카운터로 날아가는 중인 별. */
  flights: Flight[]
  /** 칸 k가 찬 시각(아직 안 찬 칸은 비어 있다 — 날던 별보다 뒤 칸이 먼저 찰 수 있다: 재생 중 움직임 줄이기를 켠 경우). */
  filledAt: (number | undefined)[]
  /** 재생이 끝난 결과. shown = 판에 보여 주는 별 수(힌트 상한 적용, guide.shownStars). */
  end: { kind: 'land' | 'fail'; at: number; shown: number } | null
  /** 3/3 연출에서 이미 터진 칸 수. */
  burstsFired: number
}
export const newStarHud = (): StarHud => ({ flights: [], filledAt: [], end: null, burstsFired: 0 })

/** 별을 먹었다. 다음 빈 칸으로 날아간다(calm이면 날지 않고 바로 찬다 — 그때만 바로 찬 칸 번호를 돌려준다, 효과음용). */
export function collectStar(h: StarHud, from: Pt, now: number, calm: boolean): number | null {
  const slot = filledCount(h) + h.flights.length // 먹은 별 수 = 찬 칸 + 날고 있는 별
  if (slot >= 3) return null
  if (calm) {
    h.filledAt[slot] = now // 날고 있는 별이 있으면 그 별의 칸은 비워 두고 다음 칸을 채운다
    return slot
  }
  h.flights.push({ slot, from: { x: from.x, y: from.y }, t0: now })
  return null
}
/**
 * 돌려줄 칸 번호가 없는 프레임(거의 모든 프레임)은 이 빈 배열을 다시 쓴다 — 렌더 루프가 매 프레임 부르는 함수들이 새 배열을 만들지 않게(카드 760 후속).
 * 얼려 두어 받는 쪽이 고칠 수 없다.
 */
const NO_SLOTS: readonly number[] = Object.freeze([])

/** 칸에 닿은 비행을 채우고, 이번에 찬 칸 번호들을 돌려준다(효과음·고리용). */
export function settleFlights(h: StarHud, now: number): readonly number[] {
  let due = false
  for (let i = 0; i < h.flights.length && !due; i++) due = now - h.flights[i].t0 >= FLY_MS
  if (!due) return NO_SLOTS
  const done = h.flights.filter((f) => now - f.t0 >= FLY_MS)
  h.flights = h.flights.filter((f) => now - f.t0 < FLY_MS)
  for (const f of done.sort((a, b) => a.slot - b.slot)) h.filledAt[f.slot] = f.t0 + FLY_MS
  return done.map((f) => f.slot)
}
/** 찬 칸 수(빈자리는 세지 않는다). 매 프레임 불려서 배열을 만들지 않고 센다. */
export function filledCount(h: StarHud): number {
  let n = 0
  for (let k = 0; k < h.filledAt.length; k++) if (h.filledAt[k] !== undefined) n++
  return n
}
export function endRun(h: StarHud, kind: 'land' | 'fail', now: number, shown: number): void {
  h.end = { kind, at: now, shown }
}
/** 3/3 연출 시작 시각: 착지했고 날던 별이 모두 칸에 닿은 뒤. 3/3이 아니면 null. */
export function burstStart(h: StarHud): number | null {
  if (!h.end || h.end.kind !== 'land' || h.end.shown < 3) return null
  // 착지·날던 별 도착·칸이 찬 시각 중 가장 늦은 때(착지 뒤 매 프레임 칸마다 불려서 펼친 배열 없이 고른다)
  let s = h.end.at
  for (let i = 0; i < h.flights.length; i++) s = Math.max(s, h.flights[i].t0 + FLY_MS)
  for (let k = 0; k < h.filledAt.length; k++) {
    const at = h.filledAt[k]
    if (at !== undefined) s = Math.max(s, at)
  }
  return s + 120
}
/** 이번 프레임에 터질 칸 번호들(차례로 한 번씩). */
export function dueBursts(h: StarHud, now: number): readonly number[] {
  const s = burstStart(h)
  if (s === null || h.burstsFired >= 3 || now < s + h.burstsFired * PERFECT_STEP_MS) return NO_SLOTS
  const out: number[] = []
  while (h.burstsFired < 3 && now >= s + h.burstsFired * PERFECT_STEP_MS) out.push(h.burstsFired++)
  return out
}

export type SlotState = 'empty' | 'filled' | 'missed' | 'lost'
export interface SlotLook {
  state: SlotState
  /** 크기 배율(찰 때·터질 때 튐). calm이면 늘 1. */
  scale: number
  /** 빛(0~1): 찰 때·터질 때 반짝임. 색 변화라 calm에서도 남는다. */
  glow: number
  /** 회색으로 바뀌는 정도(0~1, 못 먹은 칸·실패). */
  grey: number
}
const bump = (age: number, ms: number) => (age >= 0 && age < ms ? Math.sin((age / ms) * Math.PI) : 0)

/** 칸 k의 모습. */
export function slotLook(h: StarHud, k: number, now: number, calm: boolean): SlotLook {
  const at = h.filledAt[k]
  const filled = at !== undefined
  const end = h.end
  let state: SlotState = filled ? 'filled' : 'empty'
  let grey = 0
  if (end?.kind === 'land' && k >= end.shown) {
    state = 'missed'
    grey = calm ? 1 : clamp01((now - end.at) / GREY_MS)
  } else if (end?.kind === 'fail' && filled) {
    state = 'lost'
    grey = calm ? 1 : clamp01((now - Math.max(end.at, at)) / GREY_MS)
  }
  let pop = filled && state === 'filled' ? bump(now - at, POP_MS) : 0
  const s = burstStart(h)
  const burst = s !== null ? bump(now - (s + k * PERFECT_STEP_MS), BURST_MS) : 0
  pop = Math.max(pop * 0.45, burst * 0.7)
  return { state, scale: calm ? 1 : 1 + pop, glow: Math.max(filled ? bump(now - at, POP_MS) : 0, burst), grey }
}
/** 카운터 글자 'n/3'의 n: 찬 칸 수(착지 뒤에는 보여 주는 별 수를 넘지 않는다). */
export function counterValue(h: StarHud): number {
  const n = filledCount(h)
  return h.end?.kind === 'land' ? Math.min(n, h.end.shown) : n
}

const easeOut = (q: number) => 1 - (1 - q) ** 2.4
/** 나는 별의 자리·크기(위로 휘는 2차 곡선, 판의 별 크기 30 → 칸 크기 18). 빨리 떠나 칸 앞에서 천천히 앉는다. */
export function flightPos(f: Flight, now: number): { p: Pt; size: number; q: number } {
  const q = clamp01((now - f.t0) / FLY_MS)
  const e = easeOut(q)
  const to = slotCenter(f.slot)
  const d = Math.hypot(to.x - f.from.x, to.y - f.from.y)
  const c = { x: (f.from.x + to.x) / 2 + 30, y: Math.min(f.from.y, to.y) - 30 - d * 0.12 }
  const u = 1 - e
  return {
    p: { x: u * u * f.from.x + 2 * u * e * c.x + e * e * to.x, y: u * u * f.from.y + 2 * u * e * c.y + e * e * to.y },
    size: 30 + (18 - 30) * e,
    q,
  }
}

// ── 선 눌림 출렁임(그림만 — 충돌선은 그대로) ──────────────────────────────
export interface Press {
  /** 눌림 정도(감쇠 스프링, 떠날 때 0을 지나 살짝 튄다). */
  amt: number
  vel: number
  /** 마지막으로 선에 닿았던 말랑이 중심. */
  at: Pt | null
}
export const newPress = (): Press => ({ amt: 0, vel: 0, at: null })
export const PRESS_DEPTH = 4.5
export const PRESS_R = 36
/** 말랑이가 선에 닿아 있으면 1로 당기고, 떠나면 0으로 돌아가며 한두 번 출렁인다. calm이면 늘 0. */
export function stepPress(p: Press, touching: Pt | null, dt: number, calm: boolean): void {
  if (calm) {
    p.amt = 0
    p.vel = 0
    p.at = null
    return
  }
  if (touching) p.at = { x: touching.x, y: touching.y }
  const target = touching ? 1 : 0
  const h = Math.min(dt, 0.05)
  p.vel += ((target - p.amt) * 260 - p.vel * 9) * h
  p.amt += p.vel * h
  if (!touching && Math.abs(p.amt) < 0.01 && Math.abs(p.vel) < 0.05) {
    p.amt = 0
    p.vel = 0
  }
}
/** 그릴 때만 쓰는 눌린 선(새 배열). 원래 선은 바꾸지 않는다. 말랑이 반대쪽(선의 법선)으로 PRESS_DEPTH × 눌림만큼, 닿은 곳에서 멀수록 덜. */
export function pressedLine(pts: Pt[], p: Press): Pt[] {
  const at = p.at
  if (!at || Math.abs(p.amt) < 0.01 || pts.length < 2) return pts
  const n = pts.length
  const out: Pt[] = new Array(n)
  for (let i = 0; i < n; i++) {
    const q = pts[i]
    const d = Math.hypot(q.x - at.x, q.y - at.y)
    if (d >= PRESS_R) {
      out[i] = q
      continue
    }
    const f = 1 - d / PRESS_R
    const k = f * f * (3 - 2 * f)
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(n - 1, i + 1)]
    let nx = -(b.y - a.y)
    let ny = b.x - a.x
    const len = Math.hypot(nx, ny) || 1
    nx /= len
    ny /= len
    if (nx * (q.x - at.x) + ny * (q.y - at.y) < 0) {
      nx = -nx
      ny = -ny
    }
    const m = PRESS_DEPTH * k * p.amt
    out[i] = { x: q.x + nx * m, y: q.y + ny * m }
  }
  return out
}

function segDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l2 = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}
/** 말랑이 중심이 선에 닿아 있는가(guide.failReason의 '선을 탔다'와 같은 거리). */
export function onLine(p: Pt, line: Pt[]): boolean {
  for (let i = 1; i < line.length; i++) if (segDist(p, line[i - 1], line[i]) <= CONST.D0 + 4) return true
  return false
}

// ── 그리기 틱 ────────────────────────────────────────────────────────────
export const INK_TICK_PX = 22
export const INK_TICK_MIN_MS = 45
export interface InkTick {
  len: number
  at: number
}
/** 선이 INK_TICK_PX 자랄 때마다(너무 잦지 않게) 틱 하나. 돌려주는 값 = 쓴 잉크 비율(0~1) → 음 높이. 틱이 아니면 null. */
export function inkTick(s: InkTick, used: number, limit: number, now: number): number | null {
  if (used - s.len < INK_TICK_PX || now - s.at < INK_TICK_MIN_MS) return null
  s.len = used
  s.at = now
  return clamp01(used / Math.max(1, limit))
}

// ── 실패 손맛 ────────────────────────────────────────────────────────────
export interface Impact {
  /** 놓은 뒤 화면 시각(웅크림 START_VIS_MS 포함). */
  ms: number
  p: Pt
  /** 부딪히기 직전 진행 방향(단위 벡터). */
  dir: Pt
  /** 세기 0~1. */
  hard: number
}
const WALL_NEAR = CONST.D0 + 8
const nearSteep = (stage: Stage, p: Pt) => stage.terrain.some((s) => Math.abs(s.b.y - s.a.y) > Math.abs(s.b.x - s.a.x) && segDist(p, s.a, s.b) <= WALL_NEAR)
/**
 * 재생 궤적에서 가파른 지형(벽·기둥, guide.failReason의 'wall'과 같은 기준) 옆에서 확 느려진 순간들(속도 160px/s 넘게 줄어듦).
 * 궤적 한 칸 = traceMs. 0.2초 안의 연달은 충돌은 하나로 친다.
 */
export function wallImpacts(stage: Stage, trace: Pt[], traceMs = 50, startMs = 220): Impact[] {
  const v: number[] = []
  for (let i = 1; i < trace.length; i++) v.push(Math.hypot(trace[i].x - trace[i - 1].x, trace[i].y - trace[i - 1].y) / (traceMs / 1000))
  const out: Impact[] = []
  for (let i = 1; i < v.length; i++) {
    const drop = v[i - 1] - v[i]
    if (drop <= 160 || !nearSteep(stage, trace[i])) continue
    const ms = startMs + i * traceMs
    if (out.length && ms - out[out.length - 1].ms < 200) continue
    const a = trace[i - 1]
    const b = trace[i]
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1
    out.push({ ms, p: { x: b.x, y: b.y }, dir: { x: (b.x - a.x) / l, y: (b.y - a.y) / l }, hard: clamp01(drop / 600) })
  }
  return out
}

/** 판 밖으로 떨어진 실패: 가장자리에서 작아지며 돌아 사라진 뒤(빨려 듦) ✕. */
export const SUCK_MS = 420
export function suckLook(age: number, calm: boolean): { scale: number; spin: number; gone: boolean; markAge: number } {
  if (calm) return { scale: 1, spin: 0, gone: false, markAge: age } // 움직임 줄이기: 빨려 들지 않고 바로 ✕(어지러운 얼굴은 그대로)
  const q = clamp01(age / SUCK_MS)
  const e = q * q
  return { scale: 1 - e, spin: e * 5, gone: q >= 1, markAge: age - SUCK_MS }
}
