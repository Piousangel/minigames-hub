/**
 * 모종 화단(가칭 Seed Plots, 카드 #712) — 7×7 돌 화단에 모종 조각을 심고 줄을 수확하는 순수 엔진. PR-A(비공개 /tools/seed-plots)용.
 *
 * 규칙(G0 `docs/team/specs/2026-12-17-g0-seed-plots.md` 1·5·7장 그대로): 7×7 화단 + 날짜 돌 5 · 큐 24(든 조각 1 + 다음 1 미리보기)
 * · 탭 회전(90°) · 색 3 · 조각 9종(1~4칸). 빈 흙 칸 어디든 놓고, 가로·세로 줄이 차면 동시에 수확(지움)한다.
 * 돌은 흙이 아니라서 심을 수 없고, 줄이 찼는지 볼 때는 찬 칸으로 친다(수확해도 남는다).
 * 점수: 수확한 줄 하나 7점, 그 줄의 모종이 모두 한 색이면 ×3. 한 번에 n줄이면 합 × n. 낙하·중력·시간·되돌리기·아이템 0.
 * 끝: 24개를 다 심으면 'done', 든 조각을 어느 회전으로도 놓을 자리가 없으면 'stuck'(그때까지 점수 그대로).
 *
 * 결정성: 모든 값이 정수이고 실행 중 난수·시계·삼각·거듭제곱 함수를 쓰지 않는다(시드 정수 → 정수 PRNG).
 * 날짜는 'YYYY-MM-DD' 문자열을 정수 달력 계산으로 읽는다(Date 0). 같은 날짜 = 같은 판(돌 5 + 큐 24).
 *
 * 진행 저장의 바탕: 상태는 수 열(수 = 회전 × 49 + 기준 칸)을 applyMove로 접어서만 만든다 → replay(수 열) = 같은 상태.
 */

// ── 화단 ──
export const N = 7
export const CELLS = N * N
export const STONE_COUNT = 5
export const QUEUE_LEN = 24
export const COLOR_COUNT = 3
export const LINE_POINTS = 7
export const PURE_MULT = 3
export const ROTATIONS = 4
/** 수 = 회전(0~3) × CELLS + 기준 칸(돌린 조각을 감싼 상자의 왼쪽 위 칸). 0 ≤ 수 < MOVE_COUNT */
export const MOVE_COUNT = ROTATIONS * CELLS

/** 칸 값: 0 = 흙(빈칸), 1~3 = 모종 색, STONE = 돌 */
export const SOIL = 0
export const STONE = 4
export type Color = 1 | 2 | 3

export interface Piece {
  /** KINDS 순번 */
  readonly kind: number
  readonly color: Color
}
export interface Puzzle {
  /** 돌 칸 번호 오름차순 */
  readonly stones: readonly number[]
  /** 심을 순서(24개). queue[placed]가 든 조각, queue[placed + 1]이 다음 미리보기 */
  readonly queue: readonly Piece[]
}

export const cellOf = (r: number, c: number) => r * N + c
export const rowOf = (cell: number) => (cell / N) | 0
export const colOf = (cell: number) => cell % N

// ── 조각 9종(1~4칸, 5칸 이상 0) ──
export const KINDS: readonly { readonly name: string; readonly cells: readonly (readonly [number, number])[] }[] = [
  { name: 'single', cells: [[0, 0]] },
  { name: 'pair', cells: [[0, 0], [0, 1]] },
  { name: 'line of 3', cells: [[0, 0], [0, 1], [0, 2]] },
  { name: 'corner', cells: [[0, 0], [1, 0], [1, 1]] },
  { name: 'line of 4', cells: [[0, 0], [0, 1], [0, 2], [0, 3]] },
  { name: 'square', cells: [[0, 0], [0, 1], [1, 0], [1, 1]] },
  { name: 'T', cells: [[0, 0], [0, 1], [0, 2], [1, 1]] },
  { name: 'L', cells: [[0, 0], [1, 0], [2, 0], [2, 1]] },
  { name: 'S', cells: [[0, 1], [0, 2], [1, 0], [1, 1]] },
]
/** 곧은 조각(1·2·3·4칸) — 첫 줄 짜기용 */
const STRAIGHT_BY_LEN = [-1, 0, 1, 2, 4] as const

export interface Shape {
  /** 칸 [줄, 칸] — 줄 먼저 정렬, 왼쪽 위 = (0, 0) 상자 안 */
  readonly rc: readonly (readonly [number, number])[]
  readonly h: number
  readonly w: number
}

function normalize(rc: readonly (readonly [number, number])[]): Shape {
  let minR = N
  let minC = N
  for (const [r, c] of rc) {
    if (r < minR) minR = r
    if (c < minC) minC = c
  }
  const out = rc.map(([r, c]) => [r - minR, c - minC] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1])
  let h = 0
  let w = 0
  for (const [r, c] of out) {
    if (r + 1 > h) h = r + 1
    if (c + 1 > w) w = c + 1
  }
  return { rc: out, h, w }
}

/** SHAPES[kind][rot]: rot번 시계 방향 90° 돌린 모양(탭 한 번 = rot + 1). */
export const SHAPES: readonly (readonly Shape[])[] = KINDS.map((k) => {
  const out: Shape[] = []
  let cur = normalize(k.cells)
  for (let rot = 0; rot < ROTATIONS; rot++) {
    out.push(cur)
    const h = cur.h
    cur = normalize(cur.rc.map(([r, c]) => [c, h - 1 - r] as const))
  }
  return out
})

const shapeKey = (s: Shape) => s.rc.map(([r, c]) => r * N + c).join(',')
/** 모양이 서로 다른 회전만(봇·자리 찾기에서 같은 자리를 두 번 세지 않게). */
export const UNIQUE_ROTS: readonly (readonly number[])[] = SHAPES.map((rots) => {
  const seen = new Set<string>()
  const out: number[] = []
  rots.forEach((s, rot) => {
    const k = shapeKey(s)
    if (!seen.has(k)) {
      seen.add(k)
      out.push(rot)
    }
  })
  return out
})

export const moveOf = (rot: number, anchor: number) => rot * CELLS + anchor
export const rotOfMove = (move: number) => (move / CELLS) | 0
export const anchorOfMove = (move: number) => move % CELLS

/** 조각이 덮을 칸(화단 밖으로 나가면 null). 흙인지는 보지 않는다. */
export function placementCells(kind: number, rot: number, anchor: number): number[] | null {
  const s = SHAPES[kind][((rot % ROTATIONS) + ROTATIONS) % ROTATIONS]
  const r0 = rowOf(anchor)
  const c0 = colOf(anchor)
  if (r0 + s.h > N || c0 + s.w > N) return null
  return s.rc.map(([r, c]) => cellOf(r0 + r, c0 + c))
}

function fitsAt(cells: readonly number[], kind: number, rot: number, anchor: number): boolean {
  const s = SHAPES[kind][rot]
  const r0 = rowOf(anchor)
  const c0 = colOf(anchor)
  if (r0 + s.h > N || c0 + s.w > N) return false
  for (const [r, c] of s.rc) if (cells[cellOf(r0 + r, c0 + c)] !== SOIL) return false
  return true
}

/** 놓을 수 있는 수 전부 — 기준 칸 줄 먼저(왼쪽 위부터), 같은 칸에서는 회전 순. 모양이 같은 회전은 하나만. */
export function legalMoves(cells: readonly number[], kind: number): number[] {
  const out: number[] = []
  for (let a = 0; a < CELLS; a++) for (const rot of UNIQUE_ROTS[kind]) if (fitsAt(cells, kind, rot, a)) out.push(moveOf(rot, a))
  return out
}

/** SHAPE_ROWS[kind][rot][i] = 모양 i번째 줄의 열 비트마스크(비트 c = c열). */
const SHAPE_ROWS: readonly (readonly (readonly number[])[])[] = SHAPES.map((rots) =>
  rots.map((sh) => {
    const rows = new Array<number>(sh.h).fill(0)
    for (const [r, c] of sh.rc) rows[r] |= 1 << c
    return rows
  }),
)

/** 줄마다 흙(빈칸) 비트마스크. */
function soilRows(cells: readonly number[]): number[] {
  const out = new Array<number>(N).fill(0)
  for (let c = 0; c < CELLS; c++) if (cells[c] === SOIL) out[rowOf(c)] |= 1 << colOf(c)
  return out
}

/** 흙 마스크에서 이 조각이 들어갈 자리가 있나(줄 단위 비트 연산 — 기준 칸 49개를 하나씩 보지 않는다). */
function fitsSomewhere(soil: readonly number[], kind: number): boolean {
  for (const rot of UNIQUE_ROTS[kind]) {
    const sh = SHAPES[kind][rot]
    const rows = SHAPE_ROWS[kind][rot]
    const anchors = (1 << (N - sh.w + 1)) - 1
    for (let r0 = 0; r0 + sh.h <= N; r0++) {
      let ok = anchors
      for (let i = 0; i < sh.h && ok; i++) for (let v = rows[i]; v; v &= v - 1) ok &= soil[r0 + i] >> (31 - Math.clz32(v & -v))
      if (ok) return true
    }
  }
  return false
}

/** 이 조각을 어느 회전으로든 놓을 자리가 하나라도 있나. */
export function canPlaceAny(cells: readonly number[], kind: number): boolean {
  return fitsSomewhere(soilRows(cells), kind)
}

/** 9종 중 들어갈 자리가 있는 종류의 비트마스크(비트 k = 종류 k). */
export function fitMask(cells: readonly number[]): number {
  const soil = soilRows(cells)
  let m = 0
  for (let k = 0; k < KINDS.length; k++) if (fitsSomewhere(soil, k)) m |= 1 << k
  return m
}

/** 줄 14개: 0~6 = 가로 줄, 7~13 = 세로 줄. */
export const LINES: readonly (readonly number[])[] = [
  ...Array.from({ length: N }, (_, r) => Array.from({ length: N }, (_, c) => cellOf(r, c))),
  ...Array.from({ length: N }, (_, c) => Array.from({ length: N }, (_, r) => cellOf(r, c))),
]

// ── 정수 난수·날짜 ──
export function hashStr(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** mulberry32의 정수판: 상태 → [다음 상태, 32비트 값] */
export function next32(state: number): [number, number] {
  const a = (state + 0x6d2b79f5) | 0
  let t = Math.imul(a ^ (a >>> 15), 1 | a)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return [a >>> 0, (t ^ (t >>> 14)) >>> 0]
}

/** 시드에서 정수 난수 함수(0..2^32-1). */
export function rng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    const [ns, u] = next32(s)
    s = ns
    return u
  }
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

/** 'YYYY-MM-DD' → 1970-01-01부터의 날 수(정수 달력 계산, Date 0). 형식이 틀리거나 없는 날(2월 30일 등)이면 null. */
export function dayNumber(date: string): number | null {
  const m = DATE_RE.exec(date)
  if (!m) return null
  let y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
  const monthDays = mo === 2 ? (leap ? 29 : 28) : mo === 4 || mo === 6 || mo === 9 || mo === 11 ? 30 : 31
  if (mo < 1 || mo > 12 || d < 1 || d > monthDays) return null
  y -= mo <= 2 ? 1 : 0
  const era = Math.floor(y / 400)
  const yoe = y - era * 400
  const mp = (mo + 9) % 12
  const doy = (((153 * mp + 2) / 5) | 0) + d - 1
  const doe = yoe * 365 + ((yoe / 4) | 0) - ((yoe / 100) | 0) + doy
  return era * 146097 + doe - 719468
}

// ── 생성기 ──
function shuffle<T>(xs: T[], rand: () => number): T[] {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = rand() % (i + 1)
    const t = xs[i]
    xs[i] = xs[j]
    xs[j] = t
  }
  return xs
}

/** 길이 len인 칸 묶음을 1~4칸 조각 k개로 나누는 방법 전부(왼쪽부터 길이 열). */
function splits(len: number, k: number): number[][] {
  if (k === 1) return len >= 1 && len <= 4 ? [[len]] : []
  const out: number[][] = []
  for (let a = 1; a <= 4 && a < len; a++) for (const rest of splits(len - a, k - 1)) out.push([a, ...rest])
  return out
}

/**
 * 첫 줄(15초 첫 수확): 줄 하나의 흙 칸(돌로 끊긴 토막)을 곧은 조각 3개로 정확히 덮는 방법을 고른다.
 * 돌려주는 값 = 그 3조각의 [곧은 조각 길이, 수] — 수는 그 조각을 그 자리에 놓는 수(가로 줄 회전 0, 세로 줄 회전 1).
 */
function openingFor(stones: readonly number[], line: number, rand: () => number): { len: number; move: number }[] {
  const cells = LINES[line]
  const vertical = line >= N
  const runs: number[][] = []
  let cur: number[] = []
  for (const c of cells) {
    if (stones.includes(c)) {
      if (cur.length) runs.push(cur)
      cur = []
    } else cur.push(c)
  }
  if (cur.length) runs.push(cur)
  // 토막마다 몇 조각으로 나눌지(합 3) × 토막 안 나누기
  const plans: number[][][] = []
  const go = (i: number, left: number, acc: number[][]) => {
    if (i === runs.length) {
      if (left === 0) plans.push(acc)
      return
    }
    for (let k = 1; k <= left; k++) for (const sp of splits(runs[i].length, k)) go(i + 1, left - k, [...acc, sp])
  }
  go(0, 3, [])
  const plan = plans[rand() % plans.length]
  const out: { len: number; move: number }[] = []
  plan.forEach((sp, i) => {
    let at = 0
    for (const len of sp) {
      out.push({ len, move: moveOf(vertical ? 1 : 0, runs[i][at]) })
      at += len
    }
  })
  return out
}

export interface Generated {
  readonly puzzle: Puzzle
  /** 큐 앞 3개로 줄 하나를 채우는 수 3개(생성기가 짠 증거, vitest가 재생해 확인) */
  readonly opening: readonly number[]
}

/**
 * 시드(정수) → 판. 돌 5개는 줄·칸이 모두 다르게(줄마다 돌 ≤ 1). 큐 앞 3개 = 줄 하나를 정확히 덮는 곧은 조각 3개(한 색),
 * 나머지 21개 = 9종 주머니(섞은 9개씩)에서 차례로 · 색은 3색 균등. 되뽑기 없음 — 어느 시드든 PRNG 호출 62번(vitest 고정)이라
 * 최악 생성 시간 = 평균 생성 시간이다. rand는 테스트가 호출 수를 셀 때만 넘긴다.
 */
export function generate(seed: number, rand: () => number = rng(seed)): Generated {
  const rows = shuffle([0, 1, 2, 3, 4, 5, 6], rand).slice(0, STONE_COUNT)
  const cols = shuffle([0, 1, 2, 3, 4, 5, 6], rand).slice(0, STONE_COUNT)
  const stones = rows.map((r, i) => cellOf(r, cols[i])).sort((a, b) => a - b)
  const line = rand() % LINES.length
  const segs = shuffle(openingFor(stones, line, rand), rand)
  const openColor = (1 + (rand() % COLOR_COUNT)) as Color
  const queue: Piece[] = segs.map((s) => ({ kind: STRAIGHT_BY_LEN[s.len], color: openColor }))
  let bag: number[] = []
  while (queue.length < QUEUE_LEN) {
    if (!bag.length) bag = shuffle(KINDS.map((_, i) => i), rand)
    queue.push({ kind: bag.pop() as number, color: (1 + (rand() % COLOR_COUNT)) as Color })
  }
  return { puzzle: { stones, queue }, opening: segs.map((s) => s.move) }
}

/** 날짜 시드(정수) = 날 수의 해시. */
export function dailySeed(date: string): number {
  const day = dayNumber(date)
  if (day === null) throw new Error(`bad date ${date}`)
  return seedOfDay(day)
}
export const seedOfDay = (day: number) => hashStr(`seed-plots/${day}`)

/** 오늘의 판(UTC 날짜 'YYYY-MM-DD'). 모두 같은 판. */
export function dailyPuzzle(date: string): Puzzle {
  return generate(dailySeed(date)).puzzle
}

/** 연습 판(무작위 시드 — 화면이 crypto로 뽑아 넘긴다). */
export function practicePuzzle(seed: number): Puzzle {
  return generate(seed).puzzle
}

function fnv(h: number, v: number): number {
  return Math.imul(h ^ (v & 0xff), 0x01000193)
}

/** 판 지문(FNV-1a): 돌 + 큐(종류·색). 골든·같은 판 검사용. */
export function puzzleHash(p: Puzzle): string {
  let h = 0x811c9dc5
  for (const s of p.stones) h = fnv(h, s)
  h = fnv(h, 0xff)
  for (const q of p.queue) h = fnv(h, q.kind * 4 + q.color)
  return (h >>> 0).toString(16).padStart(8, '0')
}

// ── 놀이 상태(수 열 → 상태, 순수) ──
export type Status = 'play' | 'done' | 'stuck'
export interface Harvest {
  /** 수확한 줄 번호(LINES 순번) */
  readonly lines: readonly number[]
  /** 이번 수로 얻은 점수 = (줄마다 7, 한 색이면 21의 합) × 줄 수 */
  readonly points: number
  /** 한 색 줄 수 */
  readonly pure: number
  /** 꽃이 핀 칸과 그 색(수확되어 흙으로 돌아간 칸) */
  readonly bloom: readonly (readonly [number, Color])[]
}
export interface GameState {
  /** 칸 49개: SOIL · 1~3 모종 색 · STONE */
  readonly cells: readonly number[]
  /** 심은 조각 수 = 든 조각의 큐 순번 */
  readonly placed: number
  readonly score: number
  /** 지금까지 수확한 줄 수 */
  readonly harvests: number
  /** 바로 앞 수의 수확(없으면 null) */
  readonly last: Harvest | null
  readonly status: Status
}

export function initialState(p: Puzzle): GameState {
  const cells = new Array<number>(CELLS).fill(SOIL)
  for (const s of p.stones) cells[s] = STONE
  const status: Status = p.queue.length === 0 ? 'done' : canPlaceAny(cells, p.queue[0].kind) ? 'play' : 'stuck'
  return { cells, placed: 0, score: 0, harvests: 0, last: null, status }
}

/** 줄 하나의 모종 색(돌 제외). 다 찬 줄인지와 한 색인지 판정용. */
function lineColors(cells: readonly number[], line: number): { full: boolean; planted: number; colors: number } {
  let full = true
  let planted = 0
  let mask = 0
  for (const c of LINES[line]) {
    const v = cells[c]
    if (v === SOIL) full = false
    else if (v !== STONE) {
      planted++
      mask |= 1 << v
    }
  }
  let colors = 0
  for (let v = mask; v; v &= v - 1) colors++
  return { full, planted, colors }
}

/**
 * 수 하나를 적용한 새 상태(입력 상태는 바꾸지 않음). 수 = 든 조각을 그 회전·기준 칸에 심기.
 * 화단 밖·돌·모종 위·정수 아닌 수·끝난 판은 같은 상태를 그대로 돌려준다.
 */
export function applyMove(p: Puzzle, s: GameState, move: number): GameState {
  if (s.status !== 'play') return s
  if (!Number.isInteger(move) || move < 0 || move >= MOVE_COUNT) return s
  const piece = p.queue[s.placed]
  const placedCells = placementCells(piece.kind, rotOfMove(move), anchorOfMove(move))
  if (!placedCells) return s
  for (const c of placedCells) if (s.cells[c] !== SOIL) return s
  const cells = s.cells.slice()
  for (const c of placedCells) cells[c] = piece.color

  const full: number[] = []
  let sum = 0
  let pure = 0
  for (let line = 0; line < LINES.length; line++) {
    const l = lineColors(cells, line)
    if (!l.full || l.planted === 0) continue
    full.push(line)
    if (l.colors === 1) {
      sum += LINE_POINTS * PURE_MULT
      pure++
    } else sum += LINE_POINTS
  }
  let last: Harvest | null = null
  if (full.length) {
    const bloom: [number, Color][] = []
    const seen = new Set<number>()
    for (const line of full)
      for (const c of LINES[line])
        if (cells[c] !== STONE && !seen.has(c)) {
          seen.add(c)
          bloom.push([c, cells[c] as Color])
        }
    bloom.sort((a, b) => a[0] - b[0])
    for (const [c] of bloom) cells[c] = SOIL
    last = { lines: full, points: sum * full.length, pure, bloom }
  }
  const placed = s.placed + 1
  const status: Status = placed >= p.queue.length ? 'done' : canPlaceAny(cells, p.queue[placed].kind) ? 'play' : 'stuck'
  return { cells, placed, score: s.score + (last ? last.points : 0), harvests: s.harvests + full.length, last, status }
}

/** 수 열 → 상태(처음부터 순수 재생). 진행 저장(PR-B)은 이 수 열(≤24 + 무시된 수)만 저장하면 된다. */
export function replay(p: Puzzle, moves: readonly number[]): GameState {
  let s = initialState(p)
  for (const m of moves) s = applyMove(p, s, m)
  return s
}

/** 상태 지문(FNV-1a): 판 지문 + 칸 49 + 심은 수 + 점수 + 수확 줄 수 + 끝 여부. */
export function stateHash(p: Puzzle, s: GameState): string {
  let h = parseInt(puzzleHash(p), 16) >>> 0
  for (const v of s.cells) h = fnv(h, v)
  h = fnv(h, s.placed)
  for (let i = 0; i < 4; i++) h = fnv(h, s.score >>> (8 * i))
  h = fnv(h, s.harvests)
  h = fnv(h, s.status === 'play' ? 0 : s.status === 'done' ? 1 : 2)
  return (h >>> 0).toString(16).padStart(8, '0')
}
