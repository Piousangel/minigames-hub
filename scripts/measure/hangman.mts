// hangman 측정 블록 수치(#493). 실행: npx tsx scripts/measure/hangman.mts — 스냅숏 갱신은 pnpm measure:write hangman, 대조는 pnpm measure:check.
import { measureHangman } from '../../src/lib/measure/hangman'

console.log(JSON.stringify(measureHangman(), null, 1))
