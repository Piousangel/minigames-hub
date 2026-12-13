// Falling Blocks 측정 블록 수치(#493). 실행: npx tsx scripts/measure/tetris.mts — 출력이 src/lib/measure/measured.ts 값과 같아야 한다(measured.test.ts).
import { measureTetris } from '../../src/lib/measure/tetris'

console.log(JSON.stringify(measureTetris(), null, 1))
