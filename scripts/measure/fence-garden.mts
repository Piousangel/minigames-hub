// fence-garden 측정 블록 수치(#493). 실행: npx tsx scripts/measure/fence-garden.mts — 출력이 src/lib/games/measured.ts 값과 같아야 한다(measured.test.ts).
import { measureFenceGarden } from '../../src/lib/measure/fencegarden'

console.log(JSON.stringify(measureFenceGarden(), null, 1))
