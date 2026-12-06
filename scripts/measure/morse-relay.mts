// morse-relay 측정 블록 수치(#493). 실행: npx tsx scripts/measure/morse-relay.mts — 스냅숏 갱신은 pnpm measure:write morse-relay, 대조는 pnpm measure:check.
import { measureMorseRelay } from '../../src/lib/measure/morserelay'

console.log(JSON.stringify(measureMorseRelay(), null, 1))
