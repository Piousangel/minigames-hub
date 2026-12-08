// reactor 측정 블록 수치(#493). 실행: npx tsx scripts/measure/reactor.mts — 스냅숏 갱신은 pnpm measure:write reactor, 대조는 pnpm measure:check.
import { measureReactor } from '../../src/lib/measure/reactor'

console.log(JSON.stringify(measureReactor(), null, 1))
