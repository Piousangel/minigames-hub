// memory-game 측정 블록 수치(#493). 실행: npx tsx scripts/measure/memory-game.mts — 스냅숏 갱신은 pnpm measure:write memory-game, 대조는 pnpm measure:check.
import { measureMemory } from '../../src/lib/measure/memory'

console.log(JSON.stringify(measureMemory(), null, 1))
