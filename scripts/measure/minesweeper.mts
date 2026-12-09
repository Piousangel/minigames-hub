// 9×9 지뢰 판 측정 블록 수치(#493). 실행: npx tsx scripts/measure/minesweeper.mts — 출력이 src/lib/measure/measured.ts 값과 같아야 한다(measured.test.ts).
import { measureMinesweeper } from '../../src/lib/measure/minesweeper'

console.log(JSON.stringify(measureMinesweeper(), null, 1))
