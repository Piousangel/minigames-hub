// slime-slide 측정 블록 수치(#493). 실행: npx tsx scripts/measure/slime-slide.mts — 스냅숏 갱신은 pnpm measure:write slime-slide, 대조는 pnpm measure:check.
import { measureSlime } from '../../src/lib/measure/slime'

console.log(JSON.stringify(measureSlime(), null, 1))
