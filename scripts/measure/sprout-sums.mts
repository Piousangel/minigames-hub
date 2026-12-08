// sprout-sums 측정 블록 수치(#493). 실행: npx tsx scripts/measure/sprout-sums.mts — 출력이 src/lib/games/measured.ts 값과 같아야 한다(measured.test.ts).
import { measureSproutSums } from '../../src/lib/measure/sproutsums'

console.log(JSON.stringify(measureSproutSums(), null, 1))
