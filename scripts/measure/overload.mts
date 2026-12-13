// overload 측정 블록 수치(#493). 실행: npx tsx scripts/measure/overload.mts — 스냅숏 갱신은 pnpm measure:write overload, 대조는 pnpm measure:check.
import { measureOverload } from '../../src/lib/measure/overload'

console.log(JSON.stringify(measureOverload(), null, 1))
