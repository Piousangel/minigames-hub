// 2048 측정 블록 수치(#493). 실행: npx tsx scripts/measure/2048.mts — 출력이 src/lib/measure/measured.ts의 값과 같아야 한다(measured.test.ts).
import { measure2048 } from '../../src/lib/measure/g2048'

console.log(JSON.stringify(measure2048(), null, 1))
