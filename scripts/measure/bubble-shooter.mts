// bubble-shooter 측정 블록 수치(#493). 실행: npx tsx scripts/measure/bubble-shooter.mts — 스냅숏 갱신은 pnpm measure:write bubble-shooter, 대조는 pnpm measure:check.
import { measureBubbleShooter } from '../../src/lib/measure/bubbleshooter'

console.log(JSON.stringify(measureBubbleShooter(), null, 1))
