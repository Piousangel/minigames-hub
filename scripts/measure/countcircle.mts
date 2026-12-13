// countcircle 측정 블록 수치(#493). 실행: npx tsx scripts/measure/countcircle.mts — 스냅숏 갱신은 pnpm measure:write countcircle, 대조는 pnpm measure:check.
import { measureCountcircle } from '../../src/lib/measure/countcircle'

console.log(JSON.stringify(measureCountcircle(), null, 1))
