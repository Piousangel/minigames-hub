// ricochet 측정 블록 수치(#493). 실행: npx tsx scripts/measure/ricochet.mts — 스냅숏 갱신은 pnpm measure:write ricochet, 대조는 pnpm measure:check.
import { measureRicochet } from '../../src/lib/measure/ricochet'

console.log(JSON.stringify(measureRicochet(), null, 1))
