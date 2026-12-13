// beatline 측정 블록 수치(#493). 실행: npx tsx scripts/measure/beatline.mts — 스냅숏 갱신은 pnpm measure:write beatline, 대조는 pnpm measure:check.
import { measureBeatline } from '../../src/lib/measure/beatline'

console.log(JSON.stringify(measureBeatline(), null, 1))
