// 측정 스냅숏 재측정 대조(#493 오답 검사) — 측정 함수를 다시 돌려 src/lib/games/measured.snapshot.json과 값·sha256이 같은지 본다.
// 다르거나 빠진 게임이 있으면 exit 1. 게임별 소요 시간을 찍는다. 긴 동기 시뮬이라 vitest가 아닌 순수 node 스크립트(워커 RPC 타임아웃 회피).
// 실행: pnpm measure:check [slug …]   다르면: 엔진이 바뀐 것 → pnpm measure:write로 스냅숏을 다시 쓰고 본문(measured.ts) 문장을 새 값으로 읽어 본다.
import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { MEASURES } from '../../src/lib/measure/index'
import { measuredHash } from '../../src/lib/measure/hash'
// 예산 경보(#513, D-1208-03): 잡 >300초 또는 게임별 >30초면 경고·job summary(실패 아님)
import { reportBudget } from '../checks/measure-budget.mjs'

const file = new URL('../../src/lib/games/measured.snapshot.json', import.meta.url)
const snap: Record<string, { sha256: string; values: unknown }> = JSON.parse(readFileSync(file, 'utf8'))
const only = process.argv.slice(2)
const fails: string[] = []

const extra = Object.keys(snap).filter((s) => !(s in MEASURES))
if (extra.length) fails.push(`스냅숏에만 있는 slug: ${extra.join(', ')}`)
const t00 = Date.now()
const timings: { slug: string; ms: number }[] = []
for (const slug of Object.keys(MEASURES)) {
  if (only.length && !only.includes(slug)) continue
  const t0 = Date.now()
  const values = MEASURES[slug]()
  const ms = Date.now() - t0
  timings.push({ slug, ms })
  const s = snap[slug]
  let verdict = 'OK'
  if (!s) verdict = 'FAIL 스냅숏 없음'
  else if (!isDeepStrictEqual(values, s.values)) verdict = `FAIL 값 다름 — 측정 ${JSON.stringify(values)}`
  else if (measuredHash(values) !== s.sha256) verdict = 'FAIL sha256 다름(스냅숏 손편집?)'
  if (verdict !== 'OK') fails.push(`${slug}: ${verdict}`)
  console.log(`${slug.padEnd(14)} ${String(ms).padStart(6)}ms  ${verdict}`)
}
const totalMs = Date.now() - t00
console.log(`합계 ${totalMs}ms`)
reportBudget(timings, totalMs)
if (fails.length) {
  console.error(`measure:check FAIL (${fails.length})\n` + fails.map((f) => '  - ' + f).join('\n'))
  process.exit(1)
}
console.log('measure:check OK — 스냅숏 = 재측정 출력')
