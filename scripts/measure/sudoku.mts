// sudoku 측정 블록 수치(#493). 실행: npx tsx scripts/measure/sudoku.mts — 스냅숏 갱신은 pnpm measure:write sudoku, 대조는 pnpm measure:check.
import { measureSudoku } from '../../src/lib/measure/sudoku'

console.log(JSON.stringify(measureSudoku(), null, 1))
