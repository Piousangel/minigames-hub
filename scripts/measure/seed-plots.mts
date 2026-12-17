// Seed Plots 공략(/guides/seed-plots, #712) 수치 재현. 실행: npx tsx scripts/measure/seed-plots.mts — 출력이 공략 표·본문 수치와 같아야 한다
// (점수 표 7/21·28/84·63/189 · 첫 줄 가로 175·세로 189·돌 지남 269일 · 첫 줄 뒤 21개에서 모양마다 최소 2번은
// src/lib/games/seedplots/copy.test.ts가 같은 계산으로 대조). 새 관문·지표 아님 — 공략 글의 재현 파일(#651 규칙).
import { applyMove, anchorOfMove, CELLS, colOf, dailySeed, generate, LINES, N, rotOfMove, rowOf, SOIL, type Color, type GameState, type Puzzle } from '../../src/lib/games/seedplots/engine'

const DATES = Array.from({ length: 364 }, (_, i) => new Date(Date.UTC(2026, 11, 26 + i)).toISOString().slice(0, 10))

/** 줄 k개(가로 0번 + 세로 0..k−2번)를 칸 하나·한 조각으로 끝내는 판 — 같은 색이면 한 색 줄, 아니면 섞인 줄. */
function harvest(k: number, pure: boolean): number {
  const cells = new Array<number>(CELLS).fill(SOIL)
  const lines = [LINES[0], ...LINES.slice(N, N + k - 1)]
  for (const line of lines) for (const c of line) cells[c] = pure ? 1 : 1 + (c % 2)
  // 조각(가로 k−1칸 곧은 조각, k = 1이면 1칸)이 들어갈 자리를 비운다: 0번 줄의 0..k−2칸(k = 1이면 0칸)
  const len = Math.max(1, k - 1)
  for (let c = 0; c < len; c++) cells[c] = SOIL
  const kind = [0, 0, 1, 2][len]
  const p: Puzzle = { stones: [], queue: [{ kind, color: 1 as Color }, { kind: 0, color: 1 as Color }] }
  const s: GameState = { cells, placed: 0, score: 0, harvests: 0, last: null, status: 'play' }
  return applyMove(p, s, 0).score
}

let row = 0
let col = 0
let stone = 0
let minShape = Infinity
for (const d of DATES) {
  const g = generate(dailySeed(d))
  const first = g.opening[0]
  const line = rotOfMove(first) === 0 ? LINES[rowOf(anchorOfMove(first))] : LINES[N + colOf(anchorOfMove(first))]
  if (rotOfMove(first) === 0) row++
  else col++
  if (line.some((c) => g.puzzle.stones.includes(c))) stone++
  const n = new Array<number>(9).fill(0)
  for (const q of g.puzzle.queue.slice(3)) n[q.kind]++
  minShape = Math.min(minShape, ...n)
}

console.log(
  JSON.stringify(
    {
      days: `${DATES[0]}..${DATES.at(-1)} (${DATES.length})`,
      scoreTable: [1, 2, 3].map((k) => [k, harvest(k, false), harvest(k, true)]),
      openingLine: { row, column: col, passesStone: stone },
      minEachShapeAfterOpening: minShape,
    },
    null,
    1,
  ),
)
