// chess 측정 블록 수치(#493). 실행: npx tsx scripts/measure/chess.mts — 스냅숏 갱신은 pnpm measure:write chess, 대조는 pnpm measure:check.
import { measureChess } from '../../src/lib/measure/chess'

console.log(JSON.stringify(measureChess(), null, 1))
