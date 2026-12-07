// word-guess 측정 블록 수치(#493). 실행: npx tsx scripts/measure/word-guess.mts — 스냅숏 갱신은 pnpm measure:write word-guess, 대조는 pnpm measure:check.
import { measureWordGuess } from '../../src/lib/measure/wordguess'

console.log(JSON.stringify(measureWordGuess(), null, 1))
