/**
 * Sprout Sums 364판 풀 조립(#383) — src/lib/games/sproutsums/sproutPool.ts를 다시 쓴다.
 * 실행: pnpm dlx tsx scripts/sprout-pool.mts
 * 슬롯 i = DAILY_EPOCH(2026-12-03) + i일(UTC). 판 = generateSlot(i)(날짜 시드 mulberry32, K는 요일, 탐욕 검사 수 범위는 슬롯 밴드).
 * 같은 코드면 같은 풀(시드 고정). 풀 전체 관문은 gate.test.ts가 전수로 다시 잰다.
 */
import { writeFileSync } from 'node:fs'
import { formatBoard } from '../src/lib/games/sproutsums/engine'
import { POOL_SIZE, generateSlot } from '../src/lib/games/sproutsums/daily'

const out: string[] = []
for (let i = 0; i < POOL_SIZE; i++) {
  const b = generateSlot(i)
  if (!b) throw new Error(`slot ${i}: no board`)
  const s = formatBoard(b)
  if (out.includes(s)) throw new Error(`slot ${i}: duplicate board`)
  out.push(s)
}
const body = out.map((s) => `  '${s}',`).join('\n')
writeFileSync(
  new URL('../src/lib/games/sproutsums/sproutPool.ts', import.meta.url),
  `/**
 * Sprout Sums 오늘의 화단 364판 풀(#383) — 자동 생성 데이터, 손으로 고치지 않는다(scripts/sprout-pool.mts).
 * 판 = '시작 수|꼬리표 10개(연산+숫자, 읽기 순서)|목표'. i번 판 = 2026-12-03(DAILY_EPOCH) + i일(UTC). 9번(12-12)부터는 #411 미래 슬롯 조건(함께 쓰는 화분 ≤1·끼임 0).
 * gate.test.ts가 판마다 덩굴 40개를 전수로 다시 계산해 K·관문을 확인하고, 앞 판들을 날짜 시드로 다시 만들어 맞춘다.
 */
export const DAILY_POOL: readonly string[] = [
${body}
]
`,
)
console.log(`wrote ${out.length} boards`)
