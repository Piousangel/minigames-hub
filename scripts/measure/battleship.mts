// battleship 측정 블록 수치(#493). 실행: npx tsx scripts/measure/battleship.mts — 스냅숏 갱신은 pnpm measure:write battleship, 대조는 pnpm measure:check.
import { measureFleet } from '../../src/lib/measure/battleship'

console.log(JSON.stringify(measureFleet(), null, 1))
