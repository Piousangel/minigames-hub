// quarry 측정 블록 수치(#493). 실행: npx tsx scripts/measure/quarry.mts — 스냅숏 갱신은 pnpm measure:write quarry, 대조는 pnpm measure:check.
import { measureQuarry } from '../../src/lib/measure/quarry'

console.log(JSON.stringify(measureQuarry(), null, 1))
