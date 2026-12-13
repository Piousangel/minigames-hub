// tic-tac-toe 측정 블록 수치(#493). 실행: npx tsx scripts/measure/tic-tac-toe.mts — 스냅숏 갱신은 pnpm measure:write tic-tac-toe, 대조는 pnpm measure:check.
import { measureTicTacToe } from '../../src/lib/measure/tictactoe'

console.log(JSON.stringify(measureTicTacToe(), null, 1))
