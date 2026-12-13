// Yacht Dice 측정 블록 수치(#493). 실행: npx tsx scripts/measure/yahtzee.mts — 출력이 src/lib/measure/measured.ts 값과 같아야 한다(measured.test.ts).
import { measureYacht } from '../../src/lib/measure/yacht'

console.log(JSON.stringify(measureYacht(), null, 1))
