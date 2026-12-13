#!/usr/bin/env node
/**
 * check:consistency — 게임 편집 본문과 엔진 코드의 사실 주장 대조 점검표(#492, D-1206-01 조건 ⑤). 빌드 산출물(out/) 기준.
 *
 * 편집 본문 = check:thin과 같은 정의(`<main data-game-page>` 안 h2가 About … · How to play · Strategy & tips · FAQ인 section 4종).
 * 코드 = GameRenderer.tsx에서 registry `game` 값이 가리키는 컴포넌트(dynamic import 경로 — components/games/Game*.tsx 한 파일,
 *   그 밖 폴더면 폴더 전체) + 그 컴포넌트가 import하는 `@/lib/games/<dir>/…` 폴더의 비테스트 .ts 전부. slug→game·h1은 registry.ts에서 정규식으로 읽는다.
 *
 * 주장 추출(결정적): 문장 단위로 아래 범주 중 하나라도 맞으면 주장 1건 —
 *   수치(숫자·first to N·N×N) · 난이도(Easy/Medium/Hard/Expert) · 조작(arrow keys·space·swipe·WASD·mouse·tap) ·
 *   상대 모델(random·probability·anticipate·predict) · 저장(saves·tracks·best ·kept).
 * 대조 규칙(모순 = 규칙이 확정한 것만, 사람이 '판정' 칸에서 최종 확인):
 *   C1 다른 게임 소개 — About이 자기 h1을 한 번도 안 쓰고 첫 문장에 다른 게임 h1을 쓴다.
 *   C2 난이도 — 본문이 말한 난이도 이름이 코드 어디에도 없다.
 *   C3 상대 모델 — 본문이 컴퓨터를 무작위(equal/independent/random)라고 하면서 다른 문장이 상대 패턴을 노리라고 한다
 *      (anticipate·exploit·easy prey·punish — 그 낱말 앞 40자 안에 부정어 no/never/cannot가 없을 때).
 *   C4 연속 기록 저장 — 본문이 best/longest streak을 기록한다고 하는데 코드에 best·max·longest streak이 없다.
 *   C5 first to N — 본문의 N이 코드 숫자 리터럴에 없다.
 *   C6 조작 — arrow keys/space/swipe/WASD를 말하는데 코드에 해당 키·터치 처리가 없다.
 *
 * 실행: pnpm build && pnpm check:consistency [outDir] [--write] [--json] [--strict]
 *   --write: docs/team/quality/consistency-116.md 재생성. --strict: 모순 1건 이상이면 exit 1. 기본은 보고(exit 0).
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { isGamePage } from './no-placeholder.mjs'
import { EDITORIAL_HEADINGS, mainHtml, textOf, topSections } from './thin.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 }
const LEVELS = ['Easy', 'Medium', 'Hard', 'Expert']

/** 수정 기록(코드 근거 줄 번호) — 표 아래에 그대로 싣는다 */
export const FIX_LOG = [
  {
    slug: 'rock-paper-scissors',
    where: 'src/lib/games/gameIntros.ts:54 (About)',
    rules: 'C3 ×2 · C4 · 사람 판독 1(coin-flip)',
    before:
      '"even coin-flip"(사람 판독) · "after a loss most players switch … which you can anticipate"(C3) · "a predictable human is easy prey"(C3) · "tracks your best streak between games"(C4)',
    after:
      '컴퓨터는 매 판 세 수를 1/3씩 독립 무작위로 뽑고 이력을 안 봄 → 패턴 읽기는 사람 상대 연습으로 한정 · 연속 승은 2연승부터 화면 표시 · 저장은 누적 승·패·무만',
    evidence:
      'src/lib/games/rps/engine.ts:8 (수 3개) · :44-48 (computerMove = floor(rng×3), 이전 판 미참조) · :70 (streak은 패·무에서 0) · src/components/games/GameRps.tsx:97 (rng = Math.random) · :83 (불러올 때 streak 0) · :103 (localStorage엔 tallies만) · :318-323 (streak ≥2일 때만 표시) · :30·:214 (first to 3/5)',
  },
]

/** registry.ts → [{ slug, game, h1 }] */
export function readRegistry(src) {
  const out = []
  const re = /slug:\s*'([^']+)',\s*\n\s*game:\s*'([^']+)',[\s\S]*?\n\s*h1:\s*(['"])(.*?)\3,/g
  for (let m; (m = re.exec(src)); ) out.push({ slug: m[1], game: m[2], h1: m[4].replace(/\\'/g, "'") })
  return out
}

/** GameRenderer.tsx → { game: 컴포넌트 모듈 경로(src 기준, 확장자 없음) } */
export function readRenderer(src) {
  const mods = {}
  for (const m of src.matchAll(/const\s+(\w+)\s*=\s*dynamic\(\s*\(\)\s*=>\s*import\('@\/([^']+)'\)/g)) mods[m[1]] = m[2]
  const map = {}
  for (const m of src.matchAll(/case\s+'([^']+)':\s*\n\s*return\s+<(\w+)/g)) map[m[1]] = mods[m[2]] ?? `components/games/${m[2]}`
  return map
}

const listTs = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f)).map((f) => path.join(dir, f)) : [])

/** 게임 코드 파일들 → [{ file, text }]. components/games/X는 그 파일 하나, 그 밖(components/fencegarden/…)은 폴더 전체 + import한 lib/games 폴더 */
export function codeFiles(modPath, root = ROOT) {
  const comp = path.join(root, 'src', `${modPath}.tsx`)
  if (!existsSync(comp)) return []
  const files = modPath.startsWith('components/games/') ? [comp] : listTs(path.dirname(comp))
  const dirs = new Set()
  for (const f of files) for (const m of readFileSync(f, 'utf8').matchAll(/from '@\/lib\/games\/([\w-]+)\//g)) dirs.add(m[1])
  for (const d of dirs) files.push(...listTs(path.join(root, 'src/lib/games', d)))
  return [...new Set(files)].map((f) => ({ file: path.relative(root, f), text: readFileSync(f, 'utf8') }))
}

/** 편집 본문 section → { about, howto, strategy, faq } 글 */
export function editorialSections(html) {
  const main = mainHtml(html)
  const out = { about: '', howto: '', strategy: '', faq: '' }
  if (!main) return out
  const keys = ['about', 'howto', 'strategy', 'faq']
  for (const s of topSections(main)) {
    const h = s.inner.match(/<h2(?=[\s>])[^>]*>([\s\S]*?)<\/h2>/i)
    const head = h ? textOf(h[1]) : ''
    const i = EDITORIAL_HEADINGS.findIndex((re) => re.test(head))
    if (i >= 0) out[keys[i]] += ' ' + textOf(s.inner.replace(/<h2(?=[\s>])[^>]*>[\s\S]*?<\/h2>/i, ''))
  }
  for (const k of keys) out[k] = out[k].trim()
  return out
}

export const sentences = (text) =>
  text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'“])/)
    .map((s) => s.trim())
    .filter(Boolean)

const CLAIM_RES = [
  /\d/,
  /\bfirst[- ]to[- ]\w+/i,
  new RegExp(`\\b(${LEVELS.join('|')})\\b`),
  /\b(arrow keys?|space(bar)?|swipe|WASD|mouse|tap|click|keyboard)\b/i,
  /\b(random|probabilit|odds|anticipat|predict|exploit)/i,
  /\b(saves?|saved|tracks?|kept|remembers?|stored)\b/i,
]

/** 주장 문장 수 */
export const claimsOf = (text) => sentences(text).filter((s) => CLAIM_RES.some((re) => re.test(s)))

/** 코드에서 패턴이 처음 나오는 file:line */
function findLine(files, re) {
  for (const { file, text } of files) {
    const lines = text.split('\n')
    for (let i = 0; i < lines.length; i++) if (re.test(lines[i])) return `${file}:${i + 1}`
  }
  return null
}

const toNum = (w) => (/^\d+$/.test(w) ? Number(w) : NUM_WORDS[w.toLowerCase()])
const NEG = /\b(no|not|never|cannot|can't|nothing)\b/i

/**
 * 한 게임 대조 → { claims, checks, contradictions: [{ rule, claim, code }] }
 * all: [{ slug, h1 }] 전체(C1용)
 */
export function auditGame({ slug, h1, sections, files, all }) {
  const text = [sections.about, sections.howto, sections.strategy, sections.faq].join(' ')
  const code = files.map((f) => f.text).join('\n')
  const contradictions = []
  let checks = 0
  const add = (rule, claim, codeRef) => contradictions.push({ rule, claim: claim.slice(0, 160), code: codeRef })

  // C1 다른 게임 소개
  if (sections.about) {
    checks++
    const own = new RegExp(`\\b${h1.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
    const first = sentences(sections.about)[0] ?? ''
    if (!own.test(sections.about)) {
      const other = all.find(
        (g) => g.slug !== slug && g.h1.length >= 4 && !own.test(g.h1) && new RegExp(`^${g.h1.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(first),
      )
      if (other) add('C1', `About이 '${other.h1}'(/${other.slug}) 소개로 시작하고 '${h1}'은 없음: "${first}"`, '—')
    }
  }

  if (files.length === 0) return { claims: claimsOf(text).length, checks, contradictions, noCode: true }

  // C2 난이도
  for (const lv of LEVELS) {
    const re = new RegExp(`\\b${lv}\\b`)
    const s = sentences(text).find((x) => re.test(x))
    if (!s) continue
    checks++
    if (!new RegExp(`\\b${lv}\\b`, 'i').test(code)) add('C2', s, `코드 전체에 '${lv.toLowerCase()}' 없음`)
  }

  // C3 상대 모델
  const all3 = sentences(text)
  const randomClaim = all3.find((s) => /\b(equal (one-in-three )?(odds|probability)|independently|picks? (one )?at random|is (genuinely )?random)\b/i.test(s))
  if (randomClaim) {
    checks++
    const rngRef = findLine(files, /Math\.floor\(\s*rng\(\)\s*\*|Math\.random/)
    for (const s of all3) {
      const hit = [...s.matchAll(/\b(anticipate|exploit|easy prey|punish)/gi)].some((m) => !NEG.test(s.slice(Math.max(0, m.index - 40), m.index)))
      if (hit) add('C3', s, `무작위 주장("${randomClaim.slice(0, 60)}…")과 충돌 · ${rngRef ?? '코드 무작위 줄 없음'}`)
    }
  }

  // C4 연속 기록 저장
  for (const s of all3) {
    if (!/\b(best|longest) (win )?streak\b/i.test(s)) continue
    checks++
    if (!/(best|max|longest)_?\s*streak/i.test(code)) add('C4', s, `코드에 best/max/longest streak 없음 · streak 정의 ${findLine(files, /streak/i) ?? '없음'}`)
  }

  // C5 first to N
  for (const s of all3) {
    for (const m of s.matchAll(/\bfirst[- ]to[- ](\w+)/gi)) {
      const n = toNum(m[1])
      if (n == null) continue
      checks++
      if (!new RegExp(`(?<![\\w.])${n}(?![\\w.])`).test(code)) add('C5', s, `코드에 숫자 ${n} 없음`)
    }
  }

  // C6 조작
  const CONTROLS = [
    { claim: /\barrow keys?\b/i, code: /Arrow(Up|Down|Left|Right)/, name: 'Arrow 키' },
    { claim: /\b(spacebar|space bar|space key)\b|\bpress(es|ing)? (the )?space\b|\bSpace\b/, code: /' '|"Space"|'Space'|Space/, name: 'Space 키' },
    { claim: /\bswipe/i, code: /touch|pointer|swipe/i, name: '터치·포인터' },
    { claim: /\bWASD\b/, code: /['"][wW]['"]|KeyW|\b[wW]\s*:\s*['"]up['"]/, name: 'W 키' },
  ]
  for (const c of CONTROLS) {
    const s = all3.find((x) => c.claim.test(x))
    if (!s) continue
    checks++
    if (!c.code.test(code)) add('C6', s, `코드에 ${c.name} 처리 없음`)
  }

  return { claims: claimsOf(text).length, checks, contradictions }
}

export function runConsistency(outDir = path.join(ROOT, 'out'), root = ROOT) {
  const registry = readRegistry(readFileSync(path.join(root, 'src/lib/games/registry.ts'), 'utf8'))
  const renderer = readRenderer(readFileSync(path.join(root, 'src/components/GameRenderer.tsx'), 'utf8'))
  const bySlug = new Map(registry.map((g) => [g.slug, g]))
  const rows = []
  for (const f of readdirSync(outDir).filter((x) => x.endsWith('.html')).sort()) {
    const html = readFileSync(path.join(outDir, f), 'utf8')
    if (!isGamePage(html)) continue
    const slug = f.replace(/\.html$/, '')
    const reg = bySlug.get(slug)
    const files = reg && renderer[reg.game] ? codeFiles(renderer[reg.game], root) : []
    const sections = editorialSections(html)
    const r = auditGame({ slug, h1: reg?.h1 ?? slug, sections, files, all: registry })
    rows.push({ slug, game: reg?.game ?? '?', files: files.length, ...r })
  }
  return rows
}

const esc = (s) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ')

export function renderMarkdown(rows) {
  const bad = rows.filter((r) => r.contradictions.length)
  const lines = [
    '# 편집 본문 ↔ 엔진 모순 점검표 (116쪽)',
    '',
    '> 생성: `pnpm build && node scripts/checks/consistency.mjs --write` (#492, D-1206-01 조건 ⑤). 손으로 고치지 말고 재생성한다. 표본 판정은 이 파일이 아니라 `consistency-sample.md`에 적는다(재생성에 지워지지 않게, D-1209-02).',
    '> 주장 = 편집 본문 4종(About·How to play·Strategy & tips·FAQ) 문장 중 수치·난이도·조작·상대 모델·저장 범주에 걸린 문장 수. 대조 = 규칙 C1~C6 중 적용된 검사 수.',
    '> 규칙과 코드 범위는 `scripts/checks/consistency.mjs` 머리 주석. 규칙이 못 잡는 모순(문장 뜻)은 독립 표본 20쪽 판정(`consistency-sample.md`)으로 잡는다.',
    '',
    `요약: 게임 페이지 ${rows.length}쪽 · 주장 ${rows.reduce((a, r) => a + r.claims, 0)}건 · 대조 ${rows.reduce((a, r) => a + r.checks, 0)}건 · 모순 게임 ${bad.length}쪽(${bad.reduce((a, r) => a + r.contradictions.length, 0)}건) · 코드 미연결 ${rows.filter((r) => r.noCode).length}쪽`,
    '',
    '| # | slug | 주장 수 | 엔진 대조 | 모순 목록 |',
    '|---|---|---|---|---|',
  ]
  rows.forEach((r, i) => {
    const result = r.noCode ? `코드 미연결 (C1만 ${r.checks})` : `${r.checks}건 · 코드 ${r.files}파일`
    const list = r.contradictions.length ? r.contradictions.map((c) => `${c.rule}: ${esc(c.claim)} ⟂ ${esc(c.code)}`).join('<br>') : '0'
    lines.push(`| ${i + 1} | ${r.slug} | ${r.claims} | ${result} | ${list} |`)
  })
  lines.push('', '## 수정 기록 (본문을 엔진에 맞춤 — 엔진·판·점수·저장 키 불변)', '', '| slug | 위치 | 규칙 | 수정 전 | 수정 후 | 코드 근거 |', '|---|---|---|---|---|---|')
  for (const f of FIX_LOG) lines.push(`| ${f.slug} | ${esc(f.where)} | ${f.rules} | ${esc(f.before)} | ${esc(f.after)} | ${esc(f.evidence)} |`)
  lines.push('')
  return lines.join('\n')
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) {
  const args = process.argv.slice(2)
  const outDir = path.resolve(args.find((a) => !a.startsWith('--')) ?? path.join(ROOT, 'out'))
  if (!existsSync(outDir)) {
    console.error(`check:consistency: ${outDir} 없음 — pnpm build 먼저`)
    process.exit(1)
  }
  const rows = runConsistency(outDir)
  if (rows.length === 0) {
    console.error('check:consistency FAIL: 게임 페이지 0쪽(검사 무효)')
    process.exit(1)
  }
  if (args.includes('--json')) console.log(JSON.stringify(rows, null, 2))
  const bad = rows.filter((r) => r.contradictions.length)
  if (args.includes('--write')) {
    writeFileSync(path.join(ROOT, 'docs/team/quality/consistency-116.md'), renderMarkdown(rows))
    console.log('wrote docs/team/quality/consistency-116.md')
  }
  console.log(`check:consistency — 게임 ${rows.length}쪽 · 모순 게임 ${bad.length}쪽 · 코드 미연결 ${rows.filter((r) => r.noCode).length}쪽`)
  for (const r of bad) for (const c of r.contradictions) console.log(`  ✗ ${r.slug} ${c.rule}: ${c.claim.slice(0, 120)} ⟂ ${c.code}`)
  if (args.includes('--strict') && bad.length) process.exit(1)
}
