#!/usr/bin/env node
// 서버 HTML 미완성 문구 검사(#489, D-1206-01 조건 ④·⑥): out/의 게임 페이지(JSON-LD VideoGame) HTML 전체에
//   'Loading…'·'Loading...'·'coming soon'·'TODO'가 하나라도 있으면 exit 1. 크롤러가 받는 HTML에 미완성 인상을 남기지 않는다.
// 사용: node scripts/checks/no-placeholder.mjs [outDir]  (pnpm verify가 build 뒤에 부른다)
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

export const PLACEHOLDERS = [
  { what: 'Loading…', re: /Loading(…|\.\.\.)/ },
  { what: 'coming soon', re: /coming soon/i },
  { what: 'TODO', re: /\bTODO\b/ },
]

export const isGamePage = (html) => html.includes('"@type":"VideoGame"')

export function findPlaceholders(outDir) {
  const games = []
  const hits = []
  for (const name of readdirSync(outDir)) {
    if (!name.endsWith('.html')) continue
    const html = readFileSync(join(outDir, name), 'utf8')
    if (!isGamePage(html)) continue
    games.push(name)
    for (const { what, re } of PLACEHOLDERS) if (re.test(html)) hits.push(`${name} — ${what}`)
  }
  return { games, hits }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const outDir = process.argv[2] ?? 'out'
  if (!existsSync(outDir)) {
    console.error(`no-placeholder: ${outDir} 없음 — 먼저 pnpm build`)
    process.exit(1)
  }
  const { games, hits } = findPlaceholders(outDir)
  const pages = new Set(hits.map((h) => h.split(' — ')[0]))
  console.log(`no-placeholder: 게임 페이지 ${games.length}개, 미완성 문구 있는 페이지 ${pages.size}개`)
  if (games.length === 0) {
    console.error('no-placeholder: 게임 페이지를 하나도 못 찾음(VideoGame JSON-LD) — 검사 자체가 무효')
    process.exit(1)
  }
  if (hits.length) {
    for (const h of hits.slice(0, 20)) console.error(`  ${h}`)
    if (hits.length > 20) console.error(`  … 외 ${hits.length - 20}건`)
    process.exit(1)
  }
}
