// flow 측정 블록 수치(#493). 실행: npx tsx scripts/measure/flow.mts — 스냅숏 갱신은 pnpm measure:write flow, 대조는 pnpm measure:check.
import { measureFlow } from '../../src/lib/measure/flow'

console.log(JSON.stringify(measureFlow(), null, 1))
