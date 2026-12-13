// snake 측정 블록 수치(#493). 실행: npx tsx scripts/measure/snake.mts — 출력이 src/lib/games/measured.ts 값과 같아야 한다(measured.test.ts).
import { measureSnake } from '../../src/lib/measure/snake'

console.log(JSON.stringify(measureSnake(), null, 1))
