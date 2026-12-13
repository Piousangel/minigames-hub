// acorn-hop 측정 블록 수치(#493). 실행: npx tsx scripts/measure/acorn-hop.mts — 스냅숏 갱신은 pnpm measure:write acorn-hop, 대조는 pnpm measure:check.
import { measureAcornHop } from '../../src/lib/measure/acornhop'

console.log(JSON.stringify(measureAcornHop(), null, 1))
