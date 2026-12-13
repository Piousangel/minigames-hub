// Unblock 측정 블록 수치(#493). 실행: npx tsx scripts/measure/unblock.mts — 출력이 src/lib/measure/measured.ts 값과 같아야 한다(measured.test.ts).
import { measureUnblock } from '../../src/lib/measure/unblock'

console.log(JSON.stringify(measureUnblock(), null, 1))
