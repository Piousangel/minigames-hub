// bisect 측정 블록 수치(#493). 실행: npx tsx scripts/measure/bisect.mts — 스냅숏 갱신은 pnpm measure:write bisect, 대조는 pnpm measure:check.
import { measureBisect } from '../../src/lib/measure/bisect'

console.log(JSON.stringify(measureBisect(), null, 1))
