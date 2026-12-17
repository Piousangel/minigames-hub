// Rock Grove 공략(/guides/rock-grove, #711) 수치 재현. 실행: npx tsx scripts/measure/rock-grove.mts — 출력이 가이드·소개문·FAQ 수치와 같아야 한다
// (빈 판 배치 722 · 바위 자리만으로 남는 배치 최소·중앙·최대 12/93/319 · 바위 수별 날 수 표 · 바위 숫자 0~4 · 틀린 개수 최솟값 2는
// src/lib/games/rockgrove/copy.test.ts가 같은 계산으로 대조). 새 관문·지표 아님 — 공략 글의 재현 파일(#651 규칙).
import { TABLE_DAYS, todayPuzzle } from '../../src/lib/games/rockgrove/daily'
import { blindCount, SOLUTIONS, wrongCount } from '../../src/lib/games/rockgrove/engine'

const DATES = Array.from({ length: TABLE_DAYS }, (_, i) => new Date(Date.UTC(2026, 11, 23 + i)).toISOString().slice(0, 10))
const puzzles = DATES.map(todayPuzzle)
const blind = puzzles.map((p) => blindCount(p.rocks)).sort((a, b) => a - b)
const rocksPerDay = new Map<number, number>()
for (const p of puzzles) rocksPerDay.set(p.rocks.length, (rocksPerDay.get(p.rocks.length) ?? 0) + 1)
const nums = puzzles.flatMap((p) => p.rocks.map((k) => k.n))
let minWrong = Infinity
for (const a of SOLUTIONS) for (const b of SOLUTIONS) if (a !== b) minWrong = Math.min(minWrong, wrongCount(b, a))

console.log(
  JSON.stringify(
    {
      days: `${DATES[0]}..${DATES.at(-1)} (${DATES.length})`,
      emptyBoardLayouts: SOLUTIONS.length,
      blindLayouts: { min: blind[0], median: (blind[blind.length / 2 - 1] + blind[blind.length / 2]) / 2, max: blind.at(-1) },
      rocksPerDay: Object.fromEntries([...rocksPerDay.entries()].sort((a, b) => a[0] - b[0])),
      rockNumbers: { min: Math.min(...nums), max: Math.max(...nums) },
      minWrongCount: minWrong,
    },
    null,
    1,
  ),
)
