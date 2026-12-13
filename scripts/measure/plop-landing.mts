// plop-landing 측정 블록 수치(#493). 실행: npx tsx scripts/measure/plop-landing.mts — 출력이 src/lib/games/measured.ts 값과 같아야 한다(measured.test.ts).
import { measurePlop } from '../../src/lib/measure/plop'

console.log(JSON.stringify(measurePlop(), null, 1))
