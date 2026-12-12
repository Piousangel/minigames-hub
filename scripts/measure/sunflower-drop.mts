// Sunflower Drop 공략 표(/guides/sunflower-drop, #655) 재현. 실행: npx tsx scripts/measure/sunflower-drop.mts — 출력이 공략 표 행과 같아야 한다
// (src/lib/games/sunflowerdrop/boards.test.ts '공략 표' 테스트가 같은 계산으로 대조). 새 관문·지표 아님 — 공략 글의 재현 파일(#651 규칙).
import { DROP_BOARDS } from '../../src/lib/games/sunflowerdrop/boards'
import { oneShotStats } from '../../src/lib/games/dusksling/measure'

const rows = DROP_BOARDS.map((b, i) => {
  const s = oneShotStats(b)
  const v2 = oneShotStats({ ...b, pots: [] })
  return [`${i + 1}. ${b.name}`, s.hits, s.blooms, s.wilts, v2.blooms]
})
console.log(JSON.stringify(rows, null, 1))
