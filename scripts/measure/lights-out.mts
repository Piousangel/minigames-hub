// lights-out 측정 블록 수치(#493). 실행: npx tsx scripts/measure/lights-out.mts — 스냅숏 갱신은 pnpm measure:write lights-out, 대조는 pnpm measure:check.
import { measureLightsOut } from '../../src/lib/measure/lightsout'

console.log(JSON.stringify(measureLightsOut(), null, 1))
