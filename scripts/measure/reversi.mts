// reversi 측정 블록 수치(#493). 실행: npx tsx scripts/measure/reversi.mts — 출력이 src/lib/games/measured.ts 값과 같아야 한다(measured.test.ts).
import { measureReversi } from '../../src/lib/measure/reversi'

console.log(JSON.stringify(measureReversi(), null, 1))
