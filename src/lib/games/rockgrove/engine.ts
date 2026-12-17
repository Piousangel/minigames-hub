/**
 * 바위 셈 숲(가칭 Rock Grove, 카드 #711) — 6×6 나무 심기 논리 퍼즐 순수 엔진. PR-A(비공개 /tools/rock-grove)용.
 *
 * 규칙(G0 `docs/team/specs/2026-12-17-g0-rock-grove.md` 1·5장 그대로): 6×6 고정 · 줄·칸마다 나무 2그루 ·
 * 나무끼리 위아래옆 닿기 금지(대각 허용) · 바위 숫자 = 둘레 8칸의 나무 수. 바위 칸에는 나무를 심을 수 없다.
 * 확인 피드백은 틀린 나무 '개수'만 준다(위치 0 — G0 4장).
 *
 * 생성: 빈 판 해(줄·칸 2그루 + 닿기 금지) 722개 표에서 날짜로 해 하나를 고르고 회전·반사(8가지)를 입힌 뒤,
 * 해의 빈칸을 시드 순서로 바위로 바꿔 가며 해가 하나가 될 때까지 넣고, 빼도 하나인 바위(군더더기)를 뺀다.
 *
 * 결정성: 모든 값이 정수(줄마다 6비트 마스크)이고 실행 중 난수·시계·삼각·거듭제곱 함수를 쓰지 않는다.
 * 날짜는 'YYYY-MM-DD' 문자열을 정수 달력 계산으로 읽는다(Date 0). 같은 날짜 = 같은 판이다.
 *
 * 진행 저장의 바탕: 상태는 수 열(탭 칸 0~35, 확인 = CHECK)을 applyMove로 접어서만 만든다 → replay(수 열) = 같은 상태.
 */

// ── 판 ──
export const N = 6
export const CELLS = N * N
export const PER_LINE = 2
export const TREES = N * PER_LINE
/** 수 열에서 '확인'을 뜻하는 값(탭은 칸 번호 0~35) */
export const CHECK = CELLS
const FULL = (1 << N) - 1

/** 나무 배치: 줄마다 6비트 마스크(비트 c = c열). 칸 번호 = r·6 + c. */
export type Layout = readonly number[]
export interface Rock {
  readonly cell: number
  readonly n: number
}
export interface Puzzle {
  /** 칸 번호 오름차순 */
  readonly rocks: readonly Rock[]
  /** 숨은 답(유일해) */
  readonly solution: Layout
}

export const cellOf = (r: number, c: number) => r * N + c
export const rowOf = (cell: number) => (cell / N) | 0
export const colOf = (cell: number) => cell % N

export function hasTree(rows: Layout, cell: number): boolean {
  return ((rows[rowOf(cell)] >> colOf(cell)) & 1) === 1
}

function bits(x: number): number {
  let n = 0
  for (let v = x; v; v &= v - 1) n++
  return n
}

/** 한 줄에 놓을 수 있는 2그루 마스크 10개(옆으로 붙지 않음) — 왼쪽 먼저 순서. */
export const ROW_OPTIONS: readonly number[] = (() => {
  const out: number[] = []
  for (let a = 0; a < N; a++) for (let b = a + 2; b < N; b++) out.push((1 << a) | (1 << b))
  return out
})()

/** 둘레 8칸 마스크: NEIGHBOR8[cell] = [위 줄, 같은 줄, 아래 줄] 마스크(자기 칸 제외). */
const NEIGHBOR8: readonly (readonly [number, number, number])[] = Array.from({ length: CELLS }, (_, cell) => {
  const c = colOf(cell)
  const span = ((7 << c) >> 1) & FULL // c-1..c+1
  return [span, span & ~(1 << c), span] as const
})

/** 바위 둘레 8칸의 나무 수. */
export function aroundCount(rows: Layout, cell: number): number {
  const r = rowOf(cell)
  const [up, mid, down] = NEIGHBOR8[cell]
  let n = bits(rows[r] & mid)
  if (r > 0) n += bits(rows[r - 1] & up)
  if (r < N - 1) n += bits(rows[r + 1] & down)
  return n
}

function rockRowMasks(rocks: readonly Rock[]): number[] {
  const m = new Array<number>(N).fill(0)
  for (const k of rocks) m[rowOf(k.cell)] |= 1 << colOf(k.cell)
  return m
}

// ── 유일해 솔버(정수만, 빈 판 표와 독립인 줄 단위 되추적) ──
/**
 * 바위 조건을 모두 맞는 해의 수(limit에서 멈춤). 줄마다 ROW_OPTIONS 10개를 시도하고
 * 바위 칸·위 줄과 세로 닿음·칸 3그루째를 끊고, 바위 줄 + 1까지 놓이면 그 바위 숫자를 맞춰 본다.
 */
export function countSolutions(rocks: readonly Rock[], limit = 2): number {
  const block = rockRowMasks(rocks)
  /** doneAt[r] = 줄 r까지 놓이면 숫자가 확정되는 바위들(바위 줄 + 1, 마지막 줄 바위는 마지막 줄) */
  const doneAt: Rock[][] = Array.from({ length: N }, () => [])
  for (const k of rocks) doneAt[Math.min(rowOf(k.cell) + 1, N - 1)].push(k)
  const rows = new Array<number>(N).fill(0)
  const colN = new Array<number>(N).fill(0)
  let found = 0

  const go = (r: number): void => {
    if (found >= limit) return
    if (r === N) {
      found++
      return
    }
    // 남은 줄 수로 칸마다 2그루를 채울 수 있어야 한다
    const left = N - r
    for (let c = 0; c < N; c++) if (PER_LINE - colN[c] > left) return
    for (const opt of ROW_OPTIONS) {
      if (opt & block[r]) continue
      if (r > 0 && opt & rows[r - 1]) continue
      let ok = true
      for (let v = opt; v; v &= v - 1) {
        const c = 31 - Math.clz32(v & -v)
        if (colN[c] >= PER_LINE) ok = false
      }
      if (!ok) continue
      rows[r] = opt
      for (let v = opt; v; v &= v - 1) colN[31 - Math.clz32(v & -v)]++
      // 이 줄로 숫자가 확정되는 바위 확인(아직 안 놓인 아래 줄은 0이라 부분합 = 확정값)
      for (const k of doneAt[r]) if (aroundCount(rows, k.cell) !== k.n) ok = false
      // 아직 확정 전인 바위(이 줄·다음 줄 바위)의 부분합이 숫자를 넘으면 끊는다
      if (ok && r < N - 1) for (const k of rocks) if (rowOf(k.cell) === r + 1 || rowOf(k.cell) === r) if (aroundCount(rows, k.cell) > k.n) ok = false
      if (ok) go(r + 1)
      for (let v = opt; v; v &= v - 1) colN[31 - Math.clz32(v & -v)]--
      rows[r] = 0
      if (found >= limit) return
    }
  }
  go(0)
  return found
}

/** 바위 조건을 맞는 해 하나(없으면 null). 사람형 봇·화면 QA용 — 유일해 판에서는 답 그 자체. */
export function solveOne(rocks: readonly Rock[]): Layout | null {
  for (const s of SOLUTIONS) if (fits(s, rocks)) return s
  return null
}

// ── 빈 판 해 표 ──
/** 바위 없는 판의 해 전부(줄 단위 왼쪽 먼저 순서). 722개 [G0 5장 측정, vitest 고정]. */
export const SOLUTIONS: readonly Layout[] = (() => {
  const out: Layout[] = []
  const rows = new Array<number>(N).fill(0)
  const col = new Array<number>(N).fill(0)
  const go = (r: number) => {
    if (r === N) {
      out.push(rows.slice())
      return
    }
    for (const opt of ROW_OPTIONS) {
      if (r > 0 && opt & rows[r - 1]) continue
      let ok = true
      for (let c = 0; c < N; c++) if ((opt >> c) & 1 && col[c] >= PER_LINE) ok = false
      if (!ok) continue
      rows[r] = opt
      for (let c = 0; c < N; c++) if ((opt >> c) & 1) col[c]++
      go(r + 1)
      for (let c = 0; c < N; c++) if ((opt >> c) & 1) col[c]--
    }
  }
  go(0)
  return out
})()

/** 배치가 바위 조건(바위 칸 비움 + 숫자 일치)을 맞는가. 줄·칸·닿기 규칙은 따로(structural). */
export function fits(rows: Layout, rocks: readonly Rock[]): boolean {
  for (const k of rocks) if (hasTree(rows, k.cell) || aroundCount(rows, k.cell) !== k.n) return false
  return true
}

/** 줄·칸 2그루 + 닿기 금지를 모두 맞는가. */
export function isStructural(rows: Layout): boolean {
  const col = new Array<number>(N).fill(0)
  for (let r = 0; r < N; r++) {
    if (bits(rows[r]) !== PER_LINE || rows[r] & (rows[r] << 1)) return false
    if (r > 0 && rows[r] & rows[r - 1]) return false
    for (let c = 0; c < N; c++) col[c] += (rows[r] >> c) & 1
  }
  return col.every((n) => n === PER_LINE)
}

// ── 회전·반사(8가지) ──
/** 변환 t(0~7)가 칸 (r,c)를 보내는 칸. 0 그대로 · 1~3 시계 90·180·270° · 4 좌우 · 5 상하 · 6 주대각 · 7 반대각. */
export function mapCell(t: number, cell: number): number {
  const r = rowOf(cell)
  const c = colOf(cell)
  const m = N - 1
  switch (t & 7) {
    case 0:
      return cellOf(r, c)
    case 1:
      return cellOf(c, m - r)
    case 2:
      return cellOf(m - r, m - c)
    case 3:
      return cellOf(m - c, r)
    case 4:
      return cellOf(r, m - c)
    case 5:
      return cellOf(m - r, c)
    case 6:
      return cellOf(c, r)
    default:
      return cellOf(m - c, m - r)
  }
}

export function transformLayout(rows: Layout, t: number): Layout {
  const out = new Array<number>(N).fill(0)
  for (let cell = 0; cell < CELLS; cell++) {
    if (!hasTree(rows, cell)) continue
    const to = mapCell(t, cell)
    out[rowOf(to)] |= 1 << colOf(to)
  }
  return out
}

export function transformRocks(rocks: readonly Rock[], t: number): Rock[] {
  return rocks.map((k) => ({ cell: mapCell(t, k.cell), n: k.n })).sort((a, b) => a.cell - b.cell)
}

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
/**
 * 날짜 판의 출발 해 목록: 빈 판 해를 회전·반사 궤도로 묶어 '대표 해 rep + 변환 t'로 적는다(궤도마다 서로 다른 그림만,
 * j = 궤도 안 순번). 722개 표가 8방향으로 닫혀 있어(vitest) 이 목록도 722개이고 그림이 모두 다르다.
 */
export const ORBIT_IMAGES: readonly { readonly rep: number; readonly t: number; readonly j: number }[] = (() => {
  const key = (l: Layout) => l.join(',')
  const index = new Map(SOLUTIONS.map((s, i) => [key(s), i]))
  const seen = new Set<number>()
  const out: { rep: number; t: number; j: number }[] = []
  SOLUTIONS.forEach((s, rep) => {
    if (seen.has(rep)) return
    let j = 0
    for (let t = 0; t < 8; t++) {
      const i = index.get(key(transformLayout(s, t)))
      if (i === undefined || seen.has(i)) continue
      seen.add(i)
      out.push({ rep, t, j: j++ })
    }
  })
  return out
})()

/** 날짜 → 출발 그림 걸음(722와 서로소) — 이어진 722일은 모두 다른 그림(답)에서 출발한다. */
const DAY_STEP = 263
const DAY_OFFSET = 101

/**
 * 해 + 시드 → 판. 해의 빈칸 24개를 시드 순서로 바위로 바꾸며 유일해가 될 때까지 넣고(바위는 해의 빈칸에만 놓이니
 * 답은 늘 그 해다), 넣은 순서대로 하나씩 빼 보며 빼도 유일한 바위(군더더기)를 뺀다.
 */
export function makePuzzle(solution: Layout, seed: number): Puzzle {
  const empty: number[] = []
  for (let cell = 0; cell < CELLS; cell++) if (!hasTree(solution, cell)) empty.push(cell)
  let s = seed >>> 0
  for (let i = empty.length - 1; i > 0; i--) {
    const [ns, u] = next32(s)
    s = ns
    const j = u % (i + 1)
    const tmp = empty[i]
    empty[i] = empty[j]
    empty[j] = tmp
  }
  const rockAt = (cell: number): Rock => ({ cell, n: aroundCount(solution, cell) })
  let rocks: Rock[] = []
  for (const cell of empty) {
    rocks.push(rockAt(cell))
    if (countSolutions(rocks, 2) === 1) break
  }
  for (const k of rocks.slice()) {
    const without = rocks.filter((x) => x !== k)
    if (countSolutions(without, 2) === 1) rocks = without
  }
  return { rocks: rocks.slice().sort((a, b) => a.cell - b.cell), solution: solution.slice() }
}

/** 규칙만 지키고 바위 칸을 비운 배치 수 — 바위 숫자를 안 읽고도 남는 후보. */
export function blindCount(rocks: readonly Rock[]): number {
  let n = 0
  for (const s of SOLUTIONS) if (rocks.every((k) => !hasTree(s, k.cell))) n++
  return n
}

/**
 * 바위 숫자를 안 읽어도 남는 후보가 이보다 적은 판은 다시 뽑는다. 바위 '자리'가 칸을 너무 막으면 숫자를 안 보는
 * 고정·무작위 봇이 확인 3번 안에 맞힌다(364일 고정 봇: 조건 없음 15.9% > 관문 10% · 40 → 8.5% · 50 → 7.1% · 60 → 6.9%,
 * G1 4장 [측정]).
 */
export const MIN_BLIND = 50
const MAX_TRIES = 256

/** 판을 회전·반사 t로 돌린 판. */
export function transformPuzzle(p: Puzzle, t: number): Puzzle {
  return { rocks: transformRocks(p.rocks, t), solution: transformLayout(p.solution, t) }
}

const repCache = new Map<number, Puzzle[]>()

/**
 * 대표 해 rep의 판 목록(대표 해 그림 기준, 앞에서 count개). j번째 판은 시드 hash(rep, j)에서 굴리며 후보 ≥ MIN_BLIND이고
 * 앞선 판 0..j-1과 회전·반사로도 다른 첫 판이다 → 같은 궤도의 그림 j마다 다른 판이 붙어, 722일 안에 돌려서 같은 판도 0이다.
 * j번째 판은 (rep, j, 앞선 판)만으로 정해지므로 캐시에 무엇이 먼저 들어왔든 같다. 시도 상한 안에 못 채우면 후보가 가장 많은 다른 판.
 */
function repPuzzles(rep: number, count: number): Puzzle[] {
  const got = repCache.get(rep) ?? []
  if (got.length >= count) return got
  const keys = new Set(got.map(canonicalKey))
  const base = SOLUTIONS[rep]
  while (got.length < count) {
    let s = hashStr(`rock-grove:rep:${rep}:${got.length}`)
    let best: Puzzle | null = null
    let bestN = -1
    for (let tries = 0; tries < MAX_TRIES; tries++) {
      const p = makePuzzle(base, s)
      s = next32(s)[1]
      const key = canonicalKey(p)
      if (keys.has(key)) continue
      const n = blindCount(p.rocks)
      if (n > bestN) {
        best = p
        bestN = n
      }
      if (n >= MIN_BLIND) break
    }
    if (!best) throw new Error(`rock-grove: no new puzzle for rep ${rep}`)
    keys.add(canonicalKey(best))
    got.push(best)
  }
  repCache.set(rep, got)
  return got
}

function imageAt(k: number) {
  return ORBIT_IMAGES[((k % ORBIT_IMAGES.length) + ORBIT_IMAGES.length) % ORBIT_IMAGES.length]
}

/** 오늘의 판(UTC 날짜 'YYYY-MM-DD'). 모두 같은 판. 날짜 → 그림(대표 해·변환·순번) → 그 순번의 판을 돌린 것. */
export function dailyPuzzle(date: string): Puzzle {
  const day = dayNumber(date)
  if (day === null) throw new Error(`bad date ${date}`)
  const img = imageAt(day * DAY_STEP + DAY_OFFSET)
  return transformPuzzle(repPuzzles(img.rep, img.j + 1)[img.j], img.t)
}

/** 연습 판(무작위 시드). 날짜 판 목록과 따로 — 아무 해 + 아무 변환 + 시드, 후보 ≥ MIN_BLIND까지 다시. */
export function practicePuzzle(seed: number): Puzzle {
  const [s0, u] = next32(seed >>> 0)
  let s = s0
  const img = imageAt(u)
  const solution = transformLayout(SOLUTIONS[img.rep], img.t)
  let best: Puzzle | null = null
  let bestN = -1
  for (let tries = 0; tries < MAX_TRIES; tries++) {
    const p = makePuzzle(solution, s)
    const n = blindCount(p.rocks)
    if (n > bestN) {
      best = p
      bestN = n
    }
    if (n >= MIN_BLIND) break
    s = next32(s)[1]
  }
  return best as Puzzle
}

/** 판 지문(FNV-1a): 바위(칸·숫자) + 답. 골든·같은 판 검사용. */
export function puzzleHash(p: Puzzle): string {
  let h = 0x811c9dc5
  const mix = (v: number) => {
    h ^= v & 0xff
    h = Math.imul(h, 0x01000193)
  }
  for (const k of p.rocks) {
    mix(k.cell)
    mix(k.n)
  }
  mix(0xff)
  for (const r of p.solution) mix(r)
  return (h >>> 0).toString(16).padStart(8, '0')
}

/** 회전·반사 8가지 중 가장 작은 바위 문자열 — 돌려도 같은 판인지 가르는 정규형. */
export function canonicalKey(p: Puzzle): string {
  let best = ''
  for (let t = 0; t < 8; t++) {
    const key = transformRocks(p.rocks, t)
      .map((k) => `${k.cell}:${k.n}`)
      .join(',')
    if (t === 0 || key < best) best = key
  }
  return best
}

// ── 놀이 상태(수 열 → 상태, 순수) ──
export type Status = 'play' | 'solved'
export interface GameState {
  /** 놓은 나무(줄 마스크) */
  readonly rows: Layout
  /** 확인 횟수 = 점수(적을수록 좋음) */
  readonly checks: number
  /** 마지막 확인의 틀린 나무 수(확인 전 null) */
  readonly lastWrong: number | null
  readonly status: Status
}

export function initialState(): GameState {
  return { rows: new Array<number>(N).fill(0), checks: 0, lastWrong: null, status: 'play' }
}

export function rowCount(rows: Layout, r: number): number {
  return bits(rows[r])
}
export function colCount(rows: Layout, c: number): number {
  let n = 0
  for (let r = 0; r < N; r++) n += (rows[r] >> c) & 1
  return n
}

/** 위아래옆으로 다른 나무와 닿은 나무 칸(규칙 위반 표시용 — 답 정보 0). */
export function touchingCells(rows: Layout): number[] {
  const out: number[] = []
  for (let r = 0; r < N; r++) {
    const side = (rows[r] << 1) | (rows[r] >> 1)
    const vert = (r > 0 ? rows[r - 1] : 0) | (r < N - 1 ? rows[r + 1] : 0)
    const hit = rows[r] & (side | vert) & FULL
    for (let c = 0; c < N; c++) if ((hit >> c) & 1) out.push(cellOf(r, c))
  }
  return out
}

/** 확인 가능 = 줄·칸이 모두 2그루이고 닿은 나무가 없다(규칙만 — 바위 숫자는 보지 않는다). */
export function canCheck(s: GameState): boolean {
  return s.status === 'play' && isStructural(s.rows)
}

/** 틀린 나무 수 = 놓은 나무 중 답에 없는 것. 확인 피드백은 이 '개수'뿐이다. */
export function wrongCount(solution: Layout, rows: Layout): number {
  let n = 0
  for (let r = 0; r < N; r++) n += bits(rows[r] & ~solution[r])
  return n
}

function isRock(p: Puzzle, cell: number): boolean {
  for (const k of p.rocks) if (k.cell === cell) return true
  return false
}

/**
 * 수 하나를 적용한 새 상태(입력 상태는 바꾸지 않음). 탭 = 나무 ↔ 비움(바위 칸·끝난 판은 무시).
 * 확인 = 확인 가능할 때만 횟수 +1, 틀린 수 0이면 끝. 못 쓰는 수는 같은 상태를 그대로 돌려준다.
 */
export function applyMove(p: Puzzle, s: GameState, move: number): GameState {
  if (s.status !== 'play') return s
  if (move === CHECK) {
    if (!canCheck(s)) return s
    const wrong = wrongCount(p.solution, s.rows)
    return { rows: s.rows, checks: s.checks + 1, lastWrong: wrong, status: wrong === 0 ? 'solved' : 'play' }
  }
  if (!Number.isInteger(move) || move < 0 || move >= CELLS || isRock(p, move)) return s
  const rows = s.rows.slice()
  rows[rowOf(move)] ^= 1 << colOf(move)
  return { rows, checks: s.checks, lastWrong: s.lastWrong, status: 'play' }
}

/** 수 열 → 상태(처음부터 순수 재생). 진행 저장(PR-B)은 이 수 열만 저장하면 된다. */
export function replay(p: Puzzle, moves: readonly number[]): GameState {
  let s = initialState()
  for (const m of moves) s = applyMove(p, s, m)
  return s
}

/** 상태 지문(FNV-1a): 판 지문 + 놓은 나무 + 확인 횟수 + 마지막 피드백 + 끝 여부. */
export function stateHash(p: Puzzle, s: GameState): string {
  let h = parseInt(puzzleHash(p), 16) >>> 0
  const mix = (v: number) => {
    h ^= v & 0xff
    h = Math.imul(h, 0x01000193)
  }
  for (const r of s.rows) mix(r)
  mix(s.checks)
  mix(s.lastWrong === null ? 0xff : s.lastWrong)
  mix(s.status === 'solved' ? 1 : 0)
  return (h >>> 0).toString(16).padStart(8, '0')
}
