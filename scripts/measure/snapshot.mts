// 측정 스냅숏 쓰기(#493) — 모든 측정 함수를 돌려 src/lib/games/measured.snapshot.json을 다시 쓴다(스냅숏 갱신은 이 스크립트로만).
// 실행: pnpm measure:write [slug …]  (slug를 주면 그 게임만 다시 잰다). 대조는 pnpm measure:check.
import { readFileSync, writeFileSync } from 'node:fs'
import { MEASURES } from '../../src/lib/measure/index'
import { measuredHash } from '../../src/lib/measure/hash'

const file = new URL('../../src/lib/games/measured.snapshot.json', import.meta.url)
const prev: Record<string, unknown> = (() => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return {}
  }
})()
const only = process.argv.slice(2)
const out: Record<string, unknown> = {}
for (const slug of Object.keys(MEASURES)) {
  if (only.length && !only.includes(slug)) {
    out[slug] = prev[slug]
    continue
  }
  const t0 = Date.now()
  const values = MEASURES[slug]()
  out[slug] = { script: `scripts/measure/${slug}.mts`, sha256: measuredHash(values), values }
  console.log(`${slug} ${Date.now() - t0}ms`)
}
writeFileSync(file, JSON.stringify(out, null, 1) + '\n')
