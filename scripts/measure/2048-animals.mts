// 2048-animals 측정 블록 수치(#493). 실행: npx tsx scripts/measure/2048-animals.mts — 스냅숏 갱신은 pnpm measure:write 2048-animals, 대조는 pnpm measure:check.
import { measureAnimals } from '../../src/lib/measure/animals'

console.log(JSON.stringify(measureAnimals(), null, 1))
