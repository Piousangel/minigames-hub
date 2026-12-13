// mahjong 측정 블록 수치(#493). 실행: npx tsx scripts/measure/mahjong.mts — 스냅숏 갱신은 pnpm measure:write mahjong, 대조는 pnpm measure:check.
import { measureMahjong } from '../../src/lib/measure/mahjong'

console.log(JSON.stringify(measureMahjong(), null, 1))
