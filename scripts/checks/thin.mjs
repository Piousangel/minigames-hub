#!/usr/bin/env node
/**
 * check:thin — 게임 페이지 얇은 콘텐츠 검사(#490, D-1206-01 조건 ①②③④). 빌드 산출물(out/) 기준.
 * 샌드랩 check:thin(Piousangel/sandlab scripts/checks/thin.mjs)의 단어·shingle·Jaccard 계산식을 그대로 쓴다.
 *
 * 게임 페이지 = out/*.html 중 JSON-LD VideoGame이 있는 쪽(no-placeholder.mjs의 isGamePage, 12-06 116쪽).
 *
 * 편집 본문(선택자 정의, 조건 ①):
 *   `<main data-game-page>` 안의 `<section>` 중 첫 `<h2>` 글이 `About …` · `How to play` · `Strategy & tips` · `FAQ`인
 *   것 4종만, 그 section 안 글 전부(하위 h3·li·p, 안에 든 `<section data-measured>` 포함). 위젯(ObjectiveBanner·Reactions·
 *   NextRail·GameSwitcher·GameStats·DailyDock·Share·Leaderboard·Comments·Go deeper·CollectionLinks·RelatedGames)은
 *   이 4개 section 밖이라 세지 않는다. 글 = 태그·주석·script·style·template을 뺀 서버 HTML 글(hidden 포함, 크롤러가 읽는다).
 * 단어 = 글자·숫자가 하나라도 있는 공백 단위 토큰(샌드랩과 같음 — '—'·'·' 같은 기호만인 토큰은 빼므로 12-06 진행자 실측
 *   (공백 토큰 전부, `<main>` 466·529·573)보다 3~4% 작다. 같은 빌드를 공백 토큰으로 세면 466·532·577로 ±1% 안). p25·중앙 = 선형 보간 백분위(numpy 기본과 같음).
 *
 * 관문(D-1206-01 기준값 그대로, 완화 금지) — 기본은 '보고'(exit 0), `--strict`에서 미달이면 exit 1:
 *   ① 편집 본문 최소 ≥500 · p25 ≥550 · 편집 본문 section 없는 게임 0
 *   ② `<section data-measured>` 통과 게임 ≥25
 *   ③ 틀 5-gram 비율 게임별 ≤10% — 틀 5-gram = 게임 30% 이상의 `<main>`에 나오는 5-gram, 비율 = 그 게임 `<main>`
 *      5-gram(집합) 중 틀 5-gram 몫. 12-06 기준값(최대 18%)과 같은 `<main>` 범위로 잰다(편집 본문 범위 값도 보고).
 * 항상 FAIL(이미 충족한 조건): 게임 페이지 0쪽(검사 무효) · ④ placeholder('Loading…'·'coming soon'·TODO·lorem) 1건 이상.
 * 보고(관문 아님): 상위 20 편집 본문 ≥800(목록 파일 있을 때, '데이터 근거 문단 ≥300'은 기계 판정 불가라 보고) · 게임 간 Jaccard 최대 · 고유 문장 비율 · About 앞 위젯 단어 수 · `<main>` 단어 수(12-06 진행자 실측 대조용).
 * ② 판정: section 안에 숫자 ≥1 + 측정 방법 한 줄(`[data-method]` 요소에 글 ≥3단어) + 출처 링크(`<a href>`) ≥1.
 *
 * 실행: pnpm build && pnpm check:thin [outDir] [--json] [--strict] [--top20 <slug 배열 JSON 파일>]
 *   상위 20 목록 기본 경로: scripts/checks/thin-top20.json — ["slug", …] 또는 { games: [{ slug, basis }] }(트래픽 순, 근거 포함, #493).
 *   없으면 그 항목은 '목록 없음'. 표 아래에 상위 20 줄(800 미만 게임·measured 여부)을 보고한다(관문 아님).
 * 관문별 래칫(#513, D-1208-02): `--strict=②④`·`--strict=2,4`처럼 고르면 그 관문만 exit 1, 나머지 미달은 '보고'로 찍는다.
 *   값 없는 `--strict`는 하위 호환으로 #490 정의(①③④ — ②는 그때 보고였다)다. CI는 번호를 명시한다(ci.yml). 관문을 충족한 날 CI 줄에 그 번호를 더한다(1줄 PR, 기준값 변경 금지 — D-1206-01 선택 6).
 *   LIMITS는 thinLimits.test.mjs가 D-1206-01 값과 대조한다(값을 바꾸면 CI 빨강).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PLACEHOLDERS, isGamePage } from './no-placeholder.mjs'

export const LIMITS = Object.freeze({
  editorialMin: 500,
  editorialP25: 550,
  top20Min: 800,
  templateMax: 0.1,
  templateDf: 0.3,
  measuredGoal: 25,
  shingle: 5,
})

/** 관문 번호(D-1206-01 ①~④) */
export const GATE_IDS = ['①', '②', '③', '④']
/** 값 없는 `--strict`(#490 정의 — ②는 보고였다). 하위 호환용, 새 게이트는 번호로 켠다 */
export const LEGACY_STRICT = ['①', '③', '④']
const ASCII_GATE = { 1: '①', 2: '②', 3: '③', 4: '④' }

/**
 * `--strict` 인자 → 게이트로 켤 관문 번호 배열. 없으면 [], 값 없는 `--strict`는 LEGACY_STRICT.
 * `--strict=②④` · `--strict=2,4` · `--strict=①,③` 모두 받는다. 모르는 번호는 throw(오타로 게이트가 조용히 꺼지지 않게).
 */
export function parseStrict(args) {
  const found = args.filter((a) => a === '--strict' || a.startsWith('--strict='))
  if (found.length === 0) return []
  const set = new Set()
  for (const a of found) {
    if (a === '--strict') LEGACY_STRICT.forEach((g) => set.add(g))
    else {
      const spec = a.slice('--strict='.length)
      const toks = [...spec.replace(/[\s,]+/g, '')]
      if (toks.length === 0) throw new Error(`--strict= 값이 비었음 (예: --strict=②④ 또는 --strict=2,4)`)
      for (const t of toks) {
        const g = ASCII_GATE[t] ?? (GATE_IDS.includes(t) ? t : null)
        if (!g) throw new Error(`--strict 관문 번호를 모름: '${t}' (①②③④ 또는 1~4)`)
        set.add(g)
      }
    }
  }
  return GATE_IDS.filter((g) => set.has(g))
}

export const THIN_PLACEHOLDERS = [...PLACEHOLDERS, { what: 'lorem', re: /\blorem\b/i }]

/** 편집 본문 section의 h2 — 이 4종만 센다 */
export const EDITORIAL_HEADINGS = [/^About\b/, /^How to play$/i, /^Strategy & tips$/i, /^FAQ$/i]

const decode = (s) =>
  s
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&(amp|lt|gt|quot|#39|#x27|apos);/g, (m) => ({ '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#x27;': "'", '&apos;': "'" })[m])
    .replace(/&[a-z#0-9]+;/gi, ' ')

const stripCode = (html) =>
  html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<template[\s\S]*?<\/template>/gi, ' ')

/** HTML 조각 → 읽히는 글 */
export const textOf = (html) => decode(stripCode(html).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()

/** 샌드랩과 같은 단어 정의 */
export function words(text) {
  return text
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((w) => /[\p{L}\p{N}]/u.test(w))
}

export function shingles(ws, k = LIMITS.shingle) {
  const s = new Set()
  for (let i = 0; i + k <= ws.length; i++) s.add(ws.slice(i, i + k).join(' '))
  return s
}

export function jaccard(a, b) {
  if (a.size === 0 && b.size === 0) return 0
  let inter = 0
  for (const x of a) if (b.has(x)) inter++
  return inter / (a.size + b.size - inter)
}

/** 선형 보간 백분위(numpy 기본) */
export function percentile(values, p) {
  if (values.length === 0) return 0
  const s = [...values].sort((a, b) => a - b)
  const i = (s.length - 1) * p
  const lo = Math.floor(i)
  const hi = Math.ceil(i)
  return s[lo] + (s[hi] - s[lo]) * (i - lo)
}

/** `<main>` 안 HTML(주석·코드 제거 뒤). main이 없으면 null */
export function mainHtml(html) {
  const clean = stripCode(html)
  const m = clean.match(/<main(?=[\s>])[^>]*>([\s\S]*)<\/main>/i)
  return m ? m[1] : null
}

/** 최상위 `<section …>…</section>` 블록(중첩 section 포함)을 순서대로 → [{ open, inner, start, end }] */
export function topSections(html) {
  const re = /<(\/?)section(?=[\s>])[^>]*>/gi
  const out = []
  let depth = 0
  let cur = null
  for (let m; (m = re.exec(html)); ) {
    if (!m[1]) {
      if (depth === 0) cur = { open: m[0], start: m.index, innerStart: re.lastIndex }
      depth++
    } else if (depth > 0) {
      depth--
      if (depth === 0 && cur) {
        out.push({ open: cur.open, inner: html.slice(cur.innerStart, m.index), start: cur.start, end: re.lastIndex })
        cur = null
      }
    }
  }
  return out
}

const headingOf = (inner) => {
  const h = inner.match(/<h2(?=[\s>])[^>]*>([\s\S]*?)<\/h2>/i)
  return h ? textOf(h[1]) : ''
}

/** `<section data-measured>` 블록(어디에 있든) — 중첩 깊이를 맞춰 자른다 */
export function measuredSections(html) {
  const out = []
  const re = /<section(?=[\s>])[^>]*\bdata-measured\b[^>]*>/gi
  for (let m; (m = re.exec(html)); ) {
    const tail = html.slice(m.index)
    const sec = topSections(tail)[0]
    if (sec) out.push(sec.inner)
  }
  return out
}

/** ② 판정: 숫자 ≥1 + 측정 방법 한 줄([data-method] 글 ≥3단어) + 출처 링크 ≥1 */
export function measuredPass(inner) {
  const hasNumber = /\d/.test(textOf(inner))
  const method = inner.match(/<([a-z0-9]+)(?=[\s>])[^>]*\bdata-method\b[^>]*>([\s\S]*?)<\/\1>/i)
  const hasMethod = !!method && words(textOf(method[2])).length >= 3
  const hasSource = /<a(?=[\s>])[^>]*\bhref\s*=\s*["']?[^"'\s>]+/i.test(inner)
  return { pass: hasNumber && hasMethod && hasSource, hasNumber, hasMethod, hasSource }
}

/** 문장 나누기(고유 문장 비율용) — 소문자·공백 정규화, 4단어 미만 조각은 뺀다 */
export function sentences(text) {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => words(s).join(' '))
    .filter((s) => s.split(' ').length >= 4)
}

/** 게임 페이지 1쪽 → 측정값(집합은 뒤 교차 계산용) */
export function measurePage(name, html) {
  const main = mainHtml(html) ?? ''
  const secs = topSections(main)
  const editorial = secs.filter((s) => EDITORIAL_HEADINGS.some((re) => re.test(headingOf(s.inner))))
  const edText = editorial.map((s) => textOf(s.inner)).join(' ')
  const edWords = words(edText)
  const mainWords = words(textOf(main))
  const about = secs.find((s) => /^About\b/.test(headingOf(s.inner)))
  const widgetBeforeAbout = about ? words(textOf(main.slice(0, about.start))).length : null
  const measured = measuredSections(main).map(measuredPass)
  const placeholders = THIN_PLACEHOLDERS.filter(({ re }) => re.test(html)).map((p) => p.what)
  return {
    page: name,
    slug: name.replace(/\.html$/, ''),
    editorialWords: edWords.length,
    editorialSections: editorial.map((s) => headingOf(s.inner)),
    mainWords: mainWords.length,
    widgetBeforeAbout,
    measuredBlocks: measured.length,
    measuredPass: measured.some((m) => m.pass),
    placeholders,
    _mainSh: shingles(mainWords),
    _edSh: shingles(edWords),
    _sent: new Set(sentences(edText)),
  }
}

const templateRatios = (sets, df) => {
  const count = new Map()
  for (const s of sets) for (const g of s) count.set(g, (count.get(g) ?? 0) + 1)
  const min = Math.max(1, Math.ceil(sets.length * df))
  const tmpl = new Set([...count].filter(([, c]) => c >= min).map(([g]) => g))
  return sets.map((s) => {
    if (s.size === 0) return 0
    let n = 0
    for (const g of s) if (tmpl.has(g)) n++
    return n / s.size
  })
}

const summary = (vals) => ({ min: Math.min(...vals), p25: percentile(vals, 0.25), median: percentile(vals, 0.5), max: Math.max(...vals) })

/**
 * pages: [{ name, html }] (게임 페이지만), top20: slug 배열 또는 null
 * → { rows, stats, gates, reports, failures(항상), strictFailures(--strict) }
 */
export function analyze(pages, { top20 = null, limits = LIMITS } = {}) {
  const rows = pages.map(({ name, html }) => measurePage(name, html))
  const failures = []
  if (rows.length === 0) failures.push('게임 페이지(VideoGame JSON-LD)를 하나도 못 찾음 — 검사 무효')
  const ph = rows.filter((r) => r.placeholders.length)
  if (ph.length) failures.push(`④ placeholder ${ph.length}쪽: ${ph.slice(0, 10).map((r) => `${r.slug}(${r.placeholders.join('·')})`).join(', ')}`)
  if (rows.length === 0) return { rows: [], stats: null, gates: [], reports: [], failures, gateFailures: [], strictFailures: [] }

  const tMain = templateRatios(rows.map((r) => r._mainSh), limits.templateDf)
  const tEd = templateRatios(rows.map((r) => r._edSh), limits.templateDf)
  rows.forEach((r, i) => {
    r.templateMain = tMain[i]
    r.templateEditorial = tEd[i]
  })
  // 게임 간 Jaccard(최대 쌍) — `<main>`·편집 본문
  let jMain = { j: 0 }
  let jEd = { j: 0 }
  for (let i = 0; i < rows.length; i++)
    for (let k = i + 1; k < rows.length; k++) {
      const a = jaccard(rows[i]._mainSh, rows[k]._mainSh)
      if (a > jMain.j) jMain = { j: a, a: rows[i].slug, b: rows[k].slug }
      const e = jaccard(rows[i]._edSh, rows[k]._edSh)
      if (e > jEd.j) jEd = { j: e, a: rows[i].slug, b: rows[k].slug }
    }
  // 고유 문장 비율 — 다른 게임 편집 본문에 없는 문장 몫
  const sentCount = new Map()
  for (const r of rows) for (const s of r._sent) sentCount.set(s, (sentCount.get(s) ?? 0) + 1)
  for (const r of rows) {
    const n = r._sent.size
    r.uniqueSentences = n ? [...r._sent].filter((s) => sentCount.get(s) === 1).length / n : 0
  }

  const ed = summary(rows.map((r) => r.editorialWords))
  const main = summary(rows.map((r) => r.mainWords))
  const tm = summary(rows.map((r) => r.templateMain))
  const te = summary(rows.map((r) => r.templateEditorial))
  const uniq = summary(rows.map((r) => r.uniqueSentences))
  const wb = rows.map((r) => r.widgetBeforeAbout).filter((v) => v != null)
  const measuredGames = rows.filter((r) => r.measuredPass).map((r) => r.slug)
  const noEditorial = rows.filter((r) => r.editorialSections.length === 0).map((r) => r.slug)
  const overTemplate = rows.filter((r) => r.templateMain > limits.templateMax)

  let top20Rows = null
  if (top20) {
    const bySlug = new Map(rows.map((r) => [r.slug, r]))
    top20Rows = top20.slice(0, 20).map((slug) => ({ slug, editorialWords: bySlug.get(slug)?.editorialWords ?? null, measured: bySlug.get(slug)?.measuredPass ?? false }))
  }

  const pct = (v) => `${(v * 100).toFixed(1)}%`
  const gates = [
    { id: '①', name: '편집 본문 최소', limit: `≥${limits.editorialMin}`, value: ed.min, ok: ed.min >= limits.editorialMin },
    { id: '①', name: '편집 본문 p25', limit: `≥${limits.editorialP25}`, value: Math.round(ed.p25), ok: ed.p25 >= limits.editorialP25 },
    { id: '①', name: '편집 본문 section 없는 게임', limit: '0', value: noEditorial.length, ok: noEditorial.length === 0 },
    { id: '②', name: 'data-measured 통과 게임', limit: `≥${limits.measuredGoal}`, value: measuredGames.length, ok: measuredGames.length >= limits.measuredGoal },
    { id: '③', name: '틀 5-gram 비율 게임별 최대(<main>)', limit: `≤${pct(limits.templateMax)}`, value: pct(tm.max), ok: overTemplate.length === 0, note: `초과 ${overTemplate.length}쪽` },
    { id: '④', name: 'placeholder 쪽 수', limit: '0', value: ph.length, ok: ph.length === 0 },
  ]
  const reports = [
    { id: '①', name: '편집 본문 중앙', value: Math.round(ed.median) },
    {
      id: '①',
      name: `상위 20 편집 본문 ≥${limits.top20Min}`,
      value: top20Rows ? `${top20Rows.filter((r) => (r.editorialWords ?? 0) >= limits.top20Min).length}/${top20Rows.length}` : '목록 파일 없음',
    },
    { id: '③', name: '틀 5-gram 중앙(<main>)', value: pct(tm.median) },
    { id: '③', name: '틀 5-gram 최대·중앙(편집 본문)', value: `${pct(te.max)} · ${pct(te.median)}` },
    { id: '-', name: '게임 간 Jaccard 최대(<main>)', value: `${jMain.j.toFixed(3)} (${jMain.a} ↔ ${jMain.b})` },
    { id: '-', name: '게임 간 Jaccard 최대(편집 본문)', value: `${jEd.j.toFixed(3)} (${jEd.a} ↔ ${jEd.b})` },
    { id: '-', name: '고유 문장 비율 최소·중앙', value: `${pct(uniq.min)} · ${pct(uniq.median)}` },
    { id: '-', name: 'About 앞 위젯 단어 중앙', value: wb.length ? Math.round(percentile(wb, 0.5)) : '-' },
    { id: '-', name: '<main> 단어 최소·p25·중앙', value: `${main.min} · ${Math.round(main.p25)} · ${Math.round(main.median)}` },
  ]
  if (noEditorial.length) reports.push({ id: '①', name: '편집 본문 section 없는 게임 목록', value: noEditorial.join(', ') })
  const gateFailures = gates.filter((g) => !g.ok).map((g) => ({ id: g.id, msg: `${g.id} ${g.name} ${g.value} (기준 ${g.limit}${g.note ? `, ${g.note}` : ''})` }))
  const strictFailures = gateFailures.map((f) => f.msg)

  const clean = rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith('_'))))
  return {
    rows: clean,
    stats: { editorial: ed, main, templateMain: tm, templateEditorial: te, uniqueSentences: uniq, jaccardMain: jMain, jaccardEditorial: jEd, measuredGames, top20: top20Rows },
    gates,
    reports,
    failures,
    gateFailures,
    strictFailures,
  }
}

/** ci.yml 글 → check:thin 줄이 게이트로 켠 관문 번호(없으면 []). 줄이 없으면 null */
export function ciThinGates(yml) {
  const line = yml.split('\n').find((l) => /^\s*-?\s*run:\s*node scripts\/checks\/thin\.mjs\b/.test(l))
  if (!line) return null
  return parseStrict(line.trim().split(/\s+/))
}

/** 관문별 래칫: gated(관문 번호 배열)에 든 미달만 exit 1 대상, 나머지 미달은 보고 */
export function splitByGate(gateFailures, gated) {
  return {
    blocking: gateFailures.filter((f) => gated.includes(f.id)).map((f) => f.msg),
    reportOnly: gateFailures.filter((f) => !gated.includes(f.id)).map((f) => f.msg),
  }
}

/** 상위 20 목록 파일 → slug 배열. 배열(slug 문자열) 또는 { games: [{ slug }] } 둘 다 받는다 */
export function top20Slugs(raw) {
  const list = Array.isArray(raw) ? raw : raw?.games
  if (!Array.isArray(list)) throw new Error('thin-top20: slug 배열 또는 { games: [{ slug }] }가 아님')
  return list.map((x) => (typeof x === 'string' ? x : x.slug))
}

export function loadGamePages(outDir) {
  if (!existsSync(outDir)) throw new Error(`${outDir} 없음 — 먼저 pnpm build`)
  return readdirSync(outDir)
    .filter((n) => n.endsWith('.html'))
    .sort()
    .map((name) => ({ name, html: readFileSync(path.join(outDir, name), 'utf8') }))
    .filter(({ html }) => isGamePage(html))
}

export function formatTable(r, limits = LIMITS, gated = null) {
  const lines = []
  lines.push(`check:thin — 게임 페이지 ${r.rows.length}쪽 (D-1206-01)${gated ? ` · 게이트 ${gated.length ? gated.join('') : '없음(보고 모드)'}` : ''}`)
  lines.push('')
  lines.push(`| # | 관문 | 기준 | 현재 | 판정 |${gated ? ' 모드 |' : ''}`)
  lines.push(`|---|---|---|---|---|${gated ? '---|' : ''}`)
  for (const g of r.gates)
    lines.push(
      `| ${g.id} | ${g.name} | ${g.limit} | ${g.value}${g.note ? ` (${g.note})` : ''} | ${g.ok ? '충족' : '미달'} |${gated ? ` ${gated.includes(g.id) ? '게이트' : '보고'} |` : ''}`,
    )
  lines.push('')
  lines.push('| # | 보고 항목 | 현재 |')
  lines.push('|---|---|---|')
  for (const x of r.reports) lines.push(`| ${x.id} | ${x.name} | ${x.value} |`)
  if (r.rows.length) {
    lines.push('')
    const thin = [...r.rows].sort((a, b) => a.editorialWords - b.editorialWords).slice(0, 10)
    lines.push(`편집 본문 하위 10: ${thin.map((x) => `${x.slug} ${x.editorialWords}`).join(' · ')}`)
    const top = r.stats?.top20
    if (top) {
      const under = top.filter((x) => (x.editorialWords ?? 0) < limits.top20Min)
      lines.push(
        `상위 20 (≥${limits.top20Min} ${top.length - under.length}/${top.length}, 측정 블록 ${top.filter((x) => x.measured).length}/${top.length}) — ${limits.top20Min} 미만: ${under.map((x) => `${x.slug} ${x.editorialWords ?? '없음'}`).join(' · ') || '없음'}`,
      )
    }
    const tm = [...r.rows].sort((a, b) => b.templateMain - a.templateMain).filter((x) => x.templateMain > limits.templateMax)
    lines.push(`틀 5-gram >${limits.templateMax * 100}% (${tm.length}쪽): ${tm.slice(0, 10).map((x) => `${x.slug} ${(x.templateMain * 100).toFixed(1)}%`).join(' · ') || '없음'}${tm.length > 10 ? ' …' : ''}`)
  }
  return lines.join('\n')
}

function main() {
  const args = process.argv.slice(2)
  const flag = (f) => args.includes(f)
  const ti = args.indexOf('--top20')
  const top20Path = ti >= 0 ? args[ti + 1] : path.join(path.dirname(fileURLToPath(import.meta.url)), 'thin-top20.json')
  const outDir = args.find((a, i) => !a.startsWith('--') && !(ti >= 0 && i === ti + 1)) ?? 'out'
  const top20 = existsSync(top20Path) ? top20Slugs(JSON.parse(readFileSync(top20Path, 'utf8'))) : null
  const r = analyze(loadGamePages(outDir), { top20 })
  let gated
  try {
    gated = parseStrict(args)
  } catch (e) {
    console.error(`check:thin: ${e.message}`)
    process.exit(2)
  }
  const strict = gated.length > 0
  const { blocking, reportOnly } = splitByGate(r.gateFailures, gated)
  if (flag('--json')) {
    console.log(JSON.stringify({ strict, gated, gates: r.gates, reports: r.reports, stats: r.stats, rows: r.rows, failures: r.failures, strictFailures: r.strictFailures, blocking }, null, 1))
  } else {
    console.log(formatTable(r, LIMITS, gated))
  }
  if (r.failures.length) {
    console.error(`FAIL (${r.failures.length})\n` + r.failures.map((f) => '  - ' + f).join('\n'))
    process.exit(1)
  }
  if (reportOnly.length) {
    const head = `보고 모드(게이트 밖 관문 미달, exit 0 — 충족한 날 --strict=${gated.join('') || ''}… 에 번호를 더한다)`
    ;(flag('--json') ? console.error : console.log)(`${head} (${reportOnly.length})\n` + reportOnly.map((f) => '  - ' + f).join('\n'))
  }
  if (blocking.length) {
    console.error(`FAIL --strict=${gated.join('')} (${blocking.length})\n` + blocking.map((f) => '  - ' + f).join('\n'))
    process.exit(1)
  }
  if (!flag('--json')) console.log(r.gateFailures.length ? `OK — 게이트 ${gated.join('') || '없음'} 충족(보고 관문 미달 ${reportOnly.length})` : 'OK — 관문 전부 충족')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
