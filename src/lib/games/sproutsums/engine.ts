/**
 * Sprout Sums(씨앗 탑 v1, #379·#383) 순수 엔진 — 화분 10개 3-4-3 벌집 화단, 맞닿은 화분 3개 '덩굴' 40개.
 *
 * 규칙(브리프 3장): 물뿌리개의 오늘 시작 수 S에서 출발해, 고른 덩굴의 세 화분을 **읽기 순서**(위→아래, 같은 줄은 왼→오)로
 * 왼쪽부터 차례로 적용한다(곱셈 우선 없음). 긋는 방향과 상관없이 결과가 같다. ÷는 나누어떨어질 때만.
 * `equate`의 evalTokens는 표준 우선순위라 쓰지 않는다(브리프 6장 엔지니어 반대 1). 정수만, eval 없음.
 *
 * 순수 모듈: Date·Math.random 없음. 칸 번호 0..9 = 읽기 순서(위 줄 0~2, 가운데 3~6, 아래 7~9).
 */

export type Op = '+' | '-' | 'x' | '/'
export interface Tag {
  op: Op
  n: number // 1..9
}
export interface SproutBoard {
  start: number // 오늘의 시작 수 S(1..9)
  tags: readonly Tag[] // 10개, 읽기 순서
  target: number // 오늘의 꽃 수(10..99)
}

export const CELL_COUNT = 10
export const ROW_SIZES = [3, 4, 3] as const

/** 칸 번호 → (줄, 줄 안 위치). 위·아래 줄 칸 i는 가운데 줄 i와 i+1 사이에 놓인다. */
export const CELLS: readonly { row: number; col: number }[] = ROW_SIZES.flatMap((n, row) =>
  Array.from({ length: n }, (_, col) => ({ row, col })),
)

function cellIndex(row: number, col: number): number {
  if (row < 0 || row > 2 || col < 0 || col >= ROW_SIZES[row]) return -1
  return CELLS.findIndex((c) => c.row === row && c.col === col)
}

/** 맞닿은 칸(벌집 이웃). 변 19개. */
export const ADJ: readonly (readonly number[])[] = CELLS.map(({ row, col }) => {
  const around =
    row === 1
      ? [[1, col - 1], [1, col + 1], [0, col - 1], [0, col], [2, col - 1], [2, col]]
      : [[row, col - 1], [row, col + 1], [1, col], [1, col + 1]]
  return around.map(([r, c]) => cellIndex(r, c)).filter((k) => k >= 0).sort((a, b) => a - b)
})

export function isAdjacent(a: number, b: number): boolean {
  return a >= 0 && a < CELL_COUNT && ADJ[a].includes(b)
}

export type Vine = readonly [number, number, number]

/** 서로 다른 칸 3개가 이어졌나(맞닿은 쌍이 2개 이상 — 일자·꺾임·삼각). */
export function isVineCells(cells: readonly number[]): boolean {
  if (cells.length !== 3) return false
  const [a, b, c] = cells
  if (new Set(cells).size !== 3 || cells.some((k) => !Number.isInteger(k) || k < 0 || k >= CELL_COUNT)) return false
  return Number(isAdjacent(a, b)) + Number(isAdjacent(a, c)) + Number(isAdjacent(b, c)) >= 2
}

/** 덩굴 40개, 읽기 순서로 정렬한 칸 3개 — 사전순(위 줄부터 훑는 순서 = 탐욕 봇 순서). */
export const VINES: readonly Vine[] = (() => {
  const out: Vine[] = []
  for (let a = 0; a < CELL_COUNT; a++)
    for (let b = a + 1; b < CELL_COUNT; b++)
      for (let c = b + 1; c < CELL_COUNT; c++) if (isVineCells([a, b, c])) out.push([a, b, c])
  return out
})()

/** 칸 3개(아무 순서) → 읽기 순서 정렬. */
export function canonical(cells: readonly number[]): Vine {
  const s = [...cells].sort((x, y) => x - y)
  return [s[0], s[1], s[2]]
}

/** 덩굴 번호(VINES 안 위치) — 덩굴이 아니면 -1. */
export function vineIndex(cells: readonly number[]): number {
  if (!isVineCells(cells)) return -1
  const [a, b, c] = canonical(cells)
  return VINES.findIndex((v) => v[0] === a && v[1] === b && v[2] === c)
}

export type VineShape = 'straight' | 'bent' | 'triangle'

/** 모양: 세 칸이 서로 다 맞닿으면 삼각, 한 직선 위면 일자, 나머지 꺾임. 일자 = 가로 4 + 대각 4. */
export function vineShape(v: Vine): VineShape {
  const [a, b, c] = v
  if (isAdjacent(a, b) && isAdjacent(a, c) && isAdjacent(b, c)) return 'triangle'
  const x = (k: number) => CELLS[k].col + (CELLS[k].row === 1 ? 0 : 0.5)
  const y = (k: number) => CELLS[k].row
  const cross = (x(b) - x(a)) * (y(c) - y(a)) - (y(b) - y(a)) * (x(c) - x(a))
  return cross === 0 ? 'straight' : 'bent'
}

/** 읽기 순서로 이웃이 아닌 쌍이 있으면 '점프'(물이 점선으로 건너뜀, 브리프 3장 — 40개 중 8개). */
export function isJumpVine(v: Vine): boolean {
  return !isAdjacent(v[0], v[1]) || !isAdjacent(v[1], v[2])
}

export interface Eval {
  /** 시작 수 다음 각 칸을 지난 값. 나누어떨어지지 않으면 그 칸에서 끊긴다(steps가 짧아짐). */
  steps: number[]
  /** 끝 값. ÷가 나누어떨어지지 않으면 null. */
  value: number | null
}

export function applyTag(acc: number, t: Tag): number | null {
  switch (t.op) {
    case '+':
      return acc + t.n
    case '-':
      return acc - t.n
    case 'x':
      return acc * t.n
    case '/':
      return acc % t.n === 0 ? acc / t.n : null
  }
}

/** 시작 수에서 덩굴을 읽기 순서로 계산(긋는 순서는 무시). */
export function evalVine(start: number, tags: readonly Tag[], cells: readonly number[]): Eval {
  const steps: number[] = []
  let acc = start
  for (const k of canonical(cells)) {
    const next = applyTag(acc, tags[k])
    if (next === null) return { steps, value: null }
    acc = next
    steps.push(acc)
  }
  return { steps, value: acc }
}

/** 정확 솔버: 덩굴 40개 전수 → 결과값별 덩굴 번호 목록. */
export function valueMap(start: number, tags: readonly Tag[]): Map<number, number[]> {
  const m = new Map<number, number[]>()
  VINES.forEach((v, i) => {
    const { value } = evalVine(start, tags, v)
    if (value === null) return
    const list = m.get(value)
    if (list) list.push(i)
    else m.set(value, [i])
  })
  return m
}

/** 판의 정답 덩굴 번호(오름차순) — 전수 탐색. */
export function solve(board: SproutBoard): number[] {
  return valueMap(board.start, board.tags).get(board.target) ?? []
}

export type Verdict =
  | { kind: 'not-vine' } // 맞닿지 않음 — 실수 아님
  | { kind: 'found'; vine: number; eval: Eval }
  | { kind: 'again'; vine: number; eval: Eval } // 이미 찾은 덩굴 — 실수 아님
  | { kind: 'no-divide'; vine: number; eval: Eval } // 나눌 수 없어요 — 실수 1
  | { kind: 'miss'; vine: number; eval: Eval; diff: number } // diff = 값 − 목표(음수면 모자람) — 실수 1

/** 판정(브리프 3-1). `found` = 이미 찾은 덩굴 번호 집합. */
export function judge(board: SproutBoard, cells: readonly number[], found: ReadonlySet<number> = new Set()): Verdict {
  const vine = vineIndex(cells)
  if (vine < 0) return { kind: 'not-vine' }
  const e = evalVine(board.start, board.tags, VINES[vine])
  if (found.has(vine)) return { kind: 'again', vine, eval: e }
  if (e.value === null) return { kind: 'no-divide', vine, eval: e }
  if (e.value === board.target) return { kind: 'found', vine, eval: e }
  return { kind: 'miss', vine, eval: e, diff: e.value - board.target }
}

export const MAX_WILTS = 3

// -- 저장 형식(풀 데이터) -------------------------------------------------------------
// 'S|태그 20글자|목표' — 예: '5|+4x3-2/2+1x5-3+7x2/3|24'. 연산 + - x /, 숫자 1..9.

const BOARD_RE = /^([1-9])\|((?:[-+x/][1-9]){10})\|(\d{2})$/

export function parseBoard(s: string): SproutBoard {
  const m = BOARD_RE.exec(s)
  if (!m) throw new Error(`bad sprout board: ${s}`)
  const tags: Tag[] = []
  for (let i = 0; i < 20; i += 2) tags.push({ op: m[2][i] as Op, n: Number(m[2][i + 1]) })
  return { start: Number(m[1]), tags, target: Number(m[3]) }
}

export function formatBoard(b: SproutBoard): string {
  return `${b.start}|${b.tags.map((t) => t.op + t.n).join('')}|${b.target}`
}

/** 화면 기호(× ÷ −). */
export function opSymbol(op: Op): string {
  return op === 'x' ? '×' : op === '/' ? '÷' : op === '-' ? '−' : '+'
}
