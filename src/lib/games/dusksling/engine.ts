/**
 * 노을 새총(가칭) — 결정적 '격자 붕괴' 순수 엔진. 비공개 go/no-go 시제품(#421, D-1209-01)용.
 *
 * 명세: docs/team/specs/2026-11-27-dusk-sling-g1.md 12장(규칙 v2). 참조 시뮬 docs/team/specs/tools/dusk_sling_refsim.py와
 * 같은 결과를 내는지 engine.test.ts의 골든 숫자(탑 1 맞힘 48·성공 43, 탑 5 28·12)로 맞춘다.
 *
 * 차별 메커닉(규칙 v2.1, G1-2 재채점 [상] 1): **심을 자리** — 판마다 정원 띠에 화분 자리(열)가 있고,
 * 해바라기가 그 열에 떨어져 멈춰야 핀다. 목표가 '부수기'가 아니라 '꽃을 정한 자리로 떨어뜨리기(낙하 경로 설계)'다.
 * `pots`가 빈 판은 v2 규칙(가장 낮은 턱 아래 어디든)으로 판정한다 — 참조 시뮬 골든 전용.
 *
 * 결정성: 정수 덧셈·곱셈·시프트만. 실행 중 삼각함수·Math.random·시계 없음. 입력은 (각도°, 세기) 정수 쌍.
 */

// ── 상수(명세 12장 ②) ──
export const S = 256 // 하위 단위 / 칸
export const W = 15 // 판 가로 칸
export const H = 18 // 판 세로 칸(y 0 = 흙 줄)
export const G = 8 // 중력 / 틱²
export const K = 16 // 속도 = K × 세기
export const LAUNCH_X = 7 * S + S / 2
export const LAUNCH_Y = 1 * S + S / 2
export const MAX_TICKS = 600
export const A_MIN = 10
export const A_MAX = 170
export const P_MIN = 3
export const P_MAX = 15
export const MAX_DEPTH = 8
export const SHOTS_PER_BOARD = 3

/** round(1024·cos a°), a = 0..180 — 참조 시뮬과 같은 표(파이썬 round로 만든 값을 그대로 박음). */
// prettier-ignore
export const COS = [1024,1024,1023,1023,1022,1020,1018,1016,1014,1011,1008,1005,1002,998,994,989,984,979,974,968,962,956,949,943,935,928,920,912,904,896,887,878,868,859,849,839,828,818,807,796,784,773,761,749,737,724,711,698,685,672,658,644,630,616,602,587,573,558,543,527,512,496,481,465,449,433,416,400,384,367,350,333,316,299,282,265,248,230,213,195,178,160,143,125,107,89,71,54,36,18,0,-18,-36,-54,-71,-89,-107,-125,-143,-160,-178,-195,-213,-230,-248,-265,-282,-299,-316,-333,-350,-367,-384,-400,-416,-433,-449,-465,-481,-496,-512,-527,-543,-558,-573,-587,-602,-616,-630,-644,-658,-672,-685,-698,-711,-724,-737,-749,-761,-773,-784,-796,-807,-818,-828,-839,-849,-859,-868,-878,-887,-896,-904,-912,-920,-928,-935,-943,-949,-956,-962,-968,-974,-979,-984,-989,-994,-998,-1002,-1005,-1008,-1011,-1014,-1016,-1018,-1020,-1022,-1023,-1023,-1024,-1024]
// prettier-ignore
export const SIN = [0,18,36,54,71,89,107,125,143,160,178,195,213,230,248,265,282,299,316,333,350,367,384,400,416,433,449,465,481,496,512,527,543,558,573,587,602,616,630,644,658,672,685,698,711,724,737,749,761,773,784,796,807,818,828,839,849,859,868,878,887,896,904,912,920,928,935,943,949,956,962,968,974,979,984,989,994,998,1002,1005,1008,1011,1014,1016,1018,1020,1022,1023,1023,1024,1024,1024,1023,1023,1022,1020,1018,1016,1014,1011,1008,1005,1002,998,994,989,984,979,974,968,962,956,949,943,935,928,920,912,904,896,887,878,868,859,849,839,828,818,807,796,784,773,761,749,737,724,711,698,685,672,658,644,630,616,602,587,573,558,543,527,512,496,481,465,449,433,416,400,384,367,350,333,316,299,282,265,248,230,213,195,178,160,143,125,107,89,71,54,36,18,0]

/** 재질: 꽃잎 묶음(약)·흙덩이(중)·토분(강). [밀기 문턱 P, 깨기 문턱 B] */
export type Mat = 'petal' | 'earth' | 'clay'
export const MAT: Record<Mat, readonly [number, number]> = { petal: [1, 14], earth: [3, 20], clay: [6, 28] }
export type Kind = 'block' | 'pillar' | 'lying' | 'sun'

export type Cell = readonly [number, number]
export interface Body {
  id: number
  kind: Kind
  mat: Mat | null
  cells: Cell[]
}
export interface BodySpec {
  kind: Kind
  mat: Mat | null
  cells: Cell[]
}
export interface Board {
  id: string
  name: string
  /** 한 줄 힌트(화면용) */
  hint: string
  /** 고정 칸(구름 턱). y 0 흙 줄은 언제나 고정이라 적지 않는다. */
  fixed: Cell[]
  bodies: BodySpec[]
  /** 심을 자리(화분) 열. 비면 v2 판정(가장 낮은 턱 아래 어디든). */
  pots: number[]
}

export type Shot = { a: number; p: number }
export type Face = 'side' | 'vert'
export type Hit =
  | { type: 'fixed'; cell: Cell; face: Face; vx: number; vy: number; t: number }
  | { type: 'body'; id: number; kind: Kind; cell: Cell; face: Face; vx: number; vy: number; t: number; impact: number }
export type LogEntry =
  | { e: 'break'; id: number }
  | { e: 'vert_nothing'; id: number; impact: number }
  | { e: 'nopush'; id: number; impact: number }
  | { e: 'blocked_fixed' }
  | { e: 'transfer'; id: number; impact: number }
  | { e: 'out'; id: number; kind: Kind }
  | { e: 'topple'; id: number }
  | { e: 'topple_fixed' }

/** 한 틱의 비행 점(하위 단위). */
export interface Pt {
  x: number
  y: number
}

export type Verdict = 'bloom' | 'wilt' | 'lost' | 'none'

export interface ShotResult {
  shot: Shot
  trace: Pt[]
  hit: Hit | null
  log: LogEntry[]
  /** 애니메이션용: [쏘기 전, 충돌 해소 직후(밀기·넘어짐·깨기), 정착 뒤] */
  frames: Body[][]
  /** 이 발 뒤 상태 */
  bodies: Body[]
  /** 이 발 뒤 판정. bloom = 화분 자리에 핌 · wilt = 정원 띠에 떨어졌지만 화분 밖 · lost = 판 밖 · none = 아직 위 */
  verdict: Verdict
}

export interface Game {
  board: Board
  bodies: Body[]
  shots: ShotResult[]
  status: 'aim' | 'bloom' | 'fail'
}

// ── 기본 ──

export function velocity(a: number, p: number): { vx: number; vy: number } {
  const v = K * p
  const c = COS[a]
  const mag = (v * Math.abs(c)) >> 10
  return { vx: c >= 0 ? mag : -mag, vy: (v * SIN[a]) >> 10 }
}

/** 유효 샷 분모: 161각 × 13세기 = 2,093 */
export function allShots(): Shot[] {
  const out: Shot[] = []
  for (let a = A_MIN; a <= A_MAX; a++) for (let p = P_MIN; p <= P_MAX; p++) out.push({ a, p })
  return out
}

const key = (x: number, y: number) => x * 64 + y

function cloneBodies(bodies: readonly Body[]): Body[] {
  return bodies.map((b) => ({ id: b.id, kind: b.kind, mat: b.mat, cells: b.cells.map((c) => [c[0], c[1]] as const) }))
}

export function initialBodies(board: Board): Body[] {
  return board.bodies.map((b, id) => ({ id, kind: b.kind, mat: b.mat, cells: b.cells.map((c) => [c[0], c[1]] as const) }))
}

export function newGame(board: Board): Game {
  return { board, bodies: initialBodies(board), shots: [], status: 'aim' }
}

function fixedSet(board: Board): Set<number> {
  return new Set(board.fixed.map(([x, y]) => key(x, y)))
}
function isFixed(fixed: Set<number>, x: number, y: number): boolean {
  return y <= 0 || fixed.has(key(x, y))
}
function occ(bodies: readonly Body[]): Map<number, Body> {
  const m = new Map<number, Body>()
  for (const b of bodies) for (const [x, y] of b.cells) m.set(key(x, y), b)
  return m
}

export function ledgeMin(board: Board): number {
  let m = H
  for (const [, y] of board.fixed) m = Math.min(m, y)
  return m
}

// ── 비행 ──

export function flight(board: Board, bodies: readonly Body[], shot: Shot): { trace: Pt[]; hit: Hit | null } {
  const fixed = fixedSet(board)
  let x = LAUNCH_X
  let y = LAUNCH_Y
  const v0 = velocity(shot.a, shot.p)
  const vx = v0.vx
  let vy = v0.vy
  const m = occ(bodies)
  const trace: Pt[] = [{ x, y }]
  for (let t = 1; t <= MAX_TICKS; t++) {
    const cx0 = Math.floor(x / S)
    const cy0 = Math.floor(y / S)
    x += vx
    y += vy
    const cx1 = Math.floor(x / S)
    const cy1 = Math.floor(y / S)
    trace.push({ x, y })
    if (x < 0 || x >= W * S) return { trace, hit: null }
    let cand: [number, number, Face][] = []
    if (cx1 !== cx0 && cy1 !== cy0)
      cand = [
        [cx1, cy0, 'side'],
        [cx0, cy1, 'vert'],
        [cx1, cy1, 'side'],
      ]
    else if (cx1 !== cx0) cand = [[cx1, cy1, 'side']]
    else if (cy1 !== cy0) cand = [[cx1, cy1, 'vert']]
    for (const [cx, cy, face] of cand) {
      if (isFixed(fixed, cx, cy)) return { trace, hit: { type: 'fixed', cell: [cx, cy], face, vx, vy, t } }
      const b = m.get(key(cx, cy))
      if (b) {
        const impact = Math.floor((Math.abs(vx) + Math.abs(vy)) / 16)
        return { trace, hit: { type: 'body', id: b.id, kind: b.kind, cell: [cx, cy], face, vx, vy, t, impact } }
      }
    }
    vy -= G
  }
  return { trace, hit: null }
}

// ── 해소(명세 ①·④) ──

interface Ctx {
  bodies: Body[]
  fixed: Set<number>
  log: LogEntry[]
}

function supportsOf(b: Body, m: Map<number, Body>, fixed: Set<number>): { sup: Set<Body>; fix: boolean } {
  const sup = new Set<Body>()
  let fix = false
  const own = new Set(b.cells.map(([x, y]) => key(x, y)))
  for (const [x, y] of b.cells) {
    if (own.has(key(x, y - 1))) continue
    if (isFixed(fixed, x, y - 1)) fix = true
    else {
      const o = m.get(key(x, y - 1))
      if (o && o !== b) sup.add(o)
    }
  }
  return { sup, fix }
}

function carried(b: Body, ctx: Ctx): Set<Body> {
  const grp = new Set<Body>([b])
  let changed = true
  while (changed) {
    changed = false
    const m = occ(ctx.bodies)
    for (const o of ctx.bodies) {
      if (grp.has(o)) continue
      const { sup, fix } = supportsOf(o, m, ctx.fixed)
      if (sup.size > 0 && !fix && [...sup].every((s) => grp.has(s))) {
        grp.add(o)
        changed = true
      }
    }
  }
  return grp
}

function thresholds(b: Body): readonly [number, number] {
  return b.kind === 'sun' || !b.mat ? [1, Number.MAX_SAFE_INTEGER] : MAT[b.mat]
}

function push(b: Body, I: number, d: 1 | -1, ctx: Ctx, depth = 0): boolean {
  const [P] = thresholds(b)
  if (I < P) {
    ctx.log.push({ e: 'nopush', id: b.id, impact: I })
    return false
  }
  const steps = b.kind === 'sun' || I < P + 8 ? 1 : 2
  const grp = carried(b, ctx)
  let moved = false
  for (let s = 0; s < steps; s++) {
    if (!step(grp, d, I, ctx, depth)) break
    moved = true
  }
  return moved
}

function step(grp: Set<Body>, d: 1 | -1, I: number, ctx: Ctx, depth: number): boolean {
  for (let attempt = 0; attempt < 2; attempt++) {
    const m = occ(ctx.bodies)
    // 아래 줄부터, 같은 줄은 밀린 방향 앞 칸부터
    const cells = [...grp].flatMap((b) => b.cells).sort((p, q) => p[1] - q[1] || -p[0] * d - -q[0] * d)
    const fixBlk = cells.some(([x, y]) => x + d >= 0 && x + d < W && isFixed(ctx.fixed, x + d, y))
    if (fixBlk) {
      ctx.log.push({ e: 'blocked_fixed' })
      return false
    }
    let blocker: Body | null = null
    for (const [x, y] of cells) {
      const o = m.get(key(x + d, y))
      if (o && !grp.has(o)) {
        blocker = o
        break
      }
    }
    if (!blocker) {
      for (const b of grp) b.cells = b.cells.map(([x, y]) => [x + d, y] as const)
      for (const b of [...grp]) {
        if (b.cells.some(([x]) => x < 0 || x >= W)) {
          ctx.log.push({ e: 'out', id: b.id, kind: b.kind })
          ctx.bodies.splice(ctx.bodies.indexOf(b), 1)
          grp.delete(b)
        }
      }
      return true
    }
    if (attempt === 1 || depth >= MAX_DEPTH) return false
    const I2 = Math.floor((I * 7) / 10)
    ctx.log.push({ e: 'transfer', id: blocker.id, impact: I2 })
    if (!push(blocker, I2, d, ctx, depth + 1)) return false
  }
  return false
}

function topple(p: Body, I: number, d: 1 | -1, ctx: Ctx): boolean {
  const x = p.cells[0][0]
  const y = Math.min(...p.cells.map((c) => c[1]))
  for (let attempt = 0; attempt < 2; attempt++) {
    const m = occ(ctx.bodies)
    const tg: Cell[] = [1, 2, 3].map((k) => [x + d * k, y] as const)
    let blk: Body | null = null
    for (const [tx, ty] of tg) {
      if (tx < 0 || tx >= W || isFixed(ctx.fixed, tx, ty)) {
        ctx.log.push({ e: 'topple_fixed' })
        return false
      }
      const o = m.get(key(tx, ty))
      if (o && o !== p) {
        blk = o
        break
      }
    }
    if (!blk) {
      p.cells = tg.map((c) => [c[0], c[1]] as const)
      p.kind = 'lying'
      ctx.log.push({ e: 'topple', id: p.id })
      return true
    }
    if (attempt === 1) return false
    const I2 = Math.floor((I * 7) / 10)
    ctx.log.push({ e: 'transfer', id: blk.id, impact: I2 })
    push(blk, I2, d, ctx, 1)
  }
  return false
}

/** 받침 없는 몸을 1칸씩 내린다. (가장 낮은 y, 가장 왼쪽 x) 순으로 한 바퀴, 변화가 없을 때까지. */
export function settle(bodies: Body[], fixed: Set<number>): void {
  let moved = true
  while (moved) {
    moved = false
    const order = [...bodies].sort(
      (a, b) => Math.min(...a.cells.map((c) => c[1])) - Math.min(...b.cells.map((c) => c[1])) || Math.min(...a.cells.map((c) => c[0])) - Math.min(...b.cells.map((c) => c[0])),
    )
    for (const b of order) {
      const m = occ(bodies)
      const { sup, fix } = supportsOf(b, m, fixed)
      if (sup.size === 0 && !fix) {
        b.cells = b.cells.map(([x, y]) => [x, y - 1] as const)
        moved = true
      }
    }
  }
}

function resolve(hit: Hit | null, ctx: Ctx): void {
  if (!hit || hit.type === 'fixed') return
  const b = ctx.bodies.find((o) => o.id === hit.id)!
  const I = hit.impact
  const d: 1 | -1 = hit.vx > 0 ? 1 : -1
  if (b.kind !== 'sun' && b.mat) {
    const [, B] = MAT[b.mat]
    if (I >= B) {
      ctx.bodies.splice(ctx.bodies.indexOf(b), 1)
      ctx.log.push({ e: 'break', id: b.id })
      return
    }
  }
  if (hit.face !== 'side') {
    ctx.log.push({ e: 'vert_nothing', id: b.id, impact: I })
    return
  }
  const bottom = Math.min(...b.cells.map((c) => c[1]))
  if (b.kind === 'pillar' && b.mat && hit.cell[1] >= bottom + 1 && I >= MAT[b.mat][0]) topple(b, I, d, ctx)
  else push(b, I, d, ctx)
}

/** 해바라기 판정. */
export function verdictOf(board: Board, bodies: readonly Body[]): Verdict {
  const sun = bodies.find((b) => b.kind === 'sun')
  if (!sun) return 'lost'
  const [x, y] = sun.cells[0]
  if (y >= ledgeMin(board)) return 'none'
  if (board.pots.length === 0) return 'bloom'
  return board.pots.includes(x) ? 'bloom' : 'wilt'
}

/** 한 발 시뮬(순수). 들어온 bodies는 건드리지 않는다. */
export function simulate(board: Board, bodies: readonly Body[], shot: Shot): ShotResult {
  const before = cloneBodies(bodies)
  const work = cloneBodies(bodies)
  const { trace, hit } = flight(board, work, shot)
  const ctx: Ctx = { bodies: work, fixed: fixedSet(board), log: [] }
  resolve(hit, ctx)
  const mid = cloneBodies(work)
  settle(work, ctx.fixed)
  return { shot, trace, hit, log: ctx.log, frames: [before, mid, cloneBodies(work)], bodies: work, verdict: verdictOf(board, work) }
}

/**
 * 게임 진행(순수). 판당 3발. 핌 → 'bloom', 해바라기가 판 밖 또는 화분 밖 정원 띠에 눕거나(시듦) 3발을 다 쓰면 → 'fail'.
 * 화분 밖에 떨어진 꽃도 다음 발로 밀어 넣을 수 있게 하려면 wilt를 즉시 실패로 두지 않는다 — 시제품은 '시듦 = 끝'(한 번의 낙하 설계에 집중).
 */
export function fire(game: Game, shot: Shot): Game {
  if (game.status !== 'aim') return game
  const r = simulate(game.board, game.bodies, shot)
  const shots = [...game.shots, r]
  let status: Game['status'] = 'aim'
  if (r.verdict === 'bloom') status = 'bloom'
  else if (r.verdict === 'lost' || r.verdict === 'wilt' || shots.length >= SHOTS_PER_BOARD) status = 'fail'
  return { board: game.board, bodies: r.bodies, shots, status }
}

// ── 입력(명세 ③) ──

/**
 * 끈 벡터(누른 점 → 손가락, 화면 px, 아래가 +y)를 (각도, 세기)로. 발사 방향은 끈의 반대.
 * `unit` = 1세기에 해당하는 px(기본 10px — 26px 칸 기준). 큰 화면에서는 칸 크기에 비례해 키운다.
 * 길이 < 2.5세기(25px)면 취소(null). 각도는 1° 단위, 10~170으로 자른다.
 */
export function shotFromDrag(dx: number, dy: number, unit = 10): Shot | null {
  const L = Math.hypot(dx, dy)
  if (L < 2.5 * unit) return null
  const p = Math.min(P_MAX, Math.max(P_MIN, Math.round(L / unit)))
  // 발사 방향 = (−dx, −dy) 화면 → 위가 +y인 수학 좌표 (−dx, dy)
  let a = Math.round((Math.atan2(dy, -dx) * 180) / Math.PI)
  if (a < 0) a = -dx >= 0 ? A_MIN : A_MAX // 아래로 쏘는 방향은 가까운 끝 각도로 자른다
  a = Math.min(A_MAX, Math.max(A_MIN, a))
  return { a, p }
}

/** 미리보기: 처음 n틱만(명세 '궤적 앞부분만'). 충돌 전까지. */
export function preview(board: Board, bodies: readonly Body[], shot: Shot, n: number): Pt[] {
  return flight(board, bodies, shot).trace.slice(0, n + 1)
}
