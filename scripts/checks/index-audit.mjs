#!/usr/bin/env node
/**
 * 색인·미리보기 라이브 점검 — 경고 모드(#575, 회의 29). 수정 0·측정만. **exit 0 고정**(관문 아님 — check:live·R2 정의와 무관).
 * 예약 실행: `.github/workflows/metrics.yml`에 continue-on-error 단계로 붙여 요약 1줄을 그날 지표 파일에 붙인다(`--line`).
 *  워크플로 파일 수정은 workflow 권한이 필요해 #575 PR 본문의 단계 조각을 오너가 붙인다.
 *
 * 쪽마다 보는 열(sitemap.xml → 하위 sitemap 전 URL, check:live와 같은 요청 규칙)
 *  - 상태(200 아니면 결함) · noindex(meta robots/googlebot·X-Robots-Tag) · canonical == sitemap loc(`?ref` 제거)
 *  - title·description 길이(>60·>160) · JSON-LD 파싱·@type·image 유무
 *  - og 필드(og:title·og:description·og:url·og:image·og:image:alt) · og:image GET 200·바이트 · 표지/범용(COVER_SLUGS 대조)
 *  - og:image:alt 고유성(같은 문구를 쓰는 가장 큰 무리의 쪽 수)
 * 호스트 변형(http→https, 끝 슬래시, /index.html) 상태 코드는 기록만 하고 기준선과 다르면 경고.
 *
 * 기준선: scripts/checks/index-audit.baseline.json(12-09 첫 실행). 지표마다 '나쁜 쪽 수'이고, 기준선보다 커지면(호스트 변형은 달라지면)
 *  경고 1건. 기준선보다 좋아지면 '개선'으로만 적는다(기준선 갱신은 `--write-baseline`으로 사람이 PR에서).
 *
 * 요청 규칙(live.mjs와 같음): GET만, 같은 호스트만, `/api/**` 0(assertSafeUrl), 쪽 URL에 `?ref=qa`, 동시 ≤4, 요청 사이 지연,
 *  네트워크 오류·5xx·429만 재시도 1회, 일반 봇 UA. og:image는 크롤러가 받는 그대로(쿼리 포함) GET — 이미지라 분석 비콘이 없다.
 *
 * 실행: node scripts/checks/index-audit.mjs [--base URL] [--json 파일] [--summary 파일] [--line 파일] [--add-url /path …]
 *        [--baseline 파일] [--write-baseline] [--concurrency 4] [--delay 250] [--no-images]
 *   --summary: 표·경고 md를 덧붙인다(GITHUB_STEP_SUMMARY 등) · --line: 요약 1줄 + 경고 목록만 덧붙인다(지표 파일)
 *   --add-url: 점검 목록에 URL을 더한다(오답 검사용 — 없는 쪽을 넣으면 '200 아님' 경고가 나야 한다).
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_BASE, LIVE_RULES, USER_AGENT, parseSitemap, withRef } from './live.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const BASELINE_PATH = path.join(ROOT, 'scripts/checks/index-audit.baseline.json')
export const LIMITS = Object.freeze({ title: 60, description: 160 })
export const OG_FIELDS = ['og:title', 'og:description', 'og:url', 'og:image', 'og:image:alt']

/**
 * 지표 정의 — 전부 '나쁜 쪽 수'(작을수록 좋음). label은 요약·경고 문구.
 * 앞 4개가 색인을 막는 결함(기준선 0), 나머지는 미리보기·클릭 품질 빈 곳(기준선 = 지금 값).
 */
export const METRICS = Object.freeze([
  ['non200', '200 아님'],
  ['noindex', 'noindex'],
  ['canonicalMismatch', 'canonical 불일치'],
  ['jsonldParseFail', 'JSON-LD 파싱 실패'],
  ['jsonldMissing', 'JSON-LD 없음'],
  ['jsonldNoImage', 'JSON-LD image 없음'],
  ['ogMissing', 'og 필드 누락'],
  ['ogImageBad', 'og:image 200 아님·0바이트'],
  ['ogAltDupMax', 'og:image:alt 같은 문구 최대 무리'],
  ['titleOver60', 'title >60자'],
  ['descOver160', 'description >160자'],
])
export const HOST_KEYS = ['http', 'trailingSlash', 'indexHtml']

// ── 순수 함수(테스트 대상) ──

/** 같은 호스트(http/https)·`/api/**` 아님이 아니면 throw — 호스트 변형(http) 요청을 위해 live.mjs보다 프로토콜만 넓다 */
export function assertSameHost(url, base) {
  const u = new URL(url)
  if (u.hostname !== new URL(base).hostname || !/^https?:$/.test(u.protocol)) throw new Error(`다른 호스트 요청 금지: ${url}`)
  if (/^\/api(\/|$)/.test(u.pathname)) throw new Error(`/api/** 요청 금지: ${url}`)
  return u.toString()
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
export const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) =>
    e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENT[e.toLowerCase()] ?? m),
  )

/** 태그 글 → 속성 맵(이름 소문자) */
export function attrs(tag) {
  const out = {}
  for (const m of tag.matchAll(/([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) out[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? '')
  return out
}

/** 비교용 URL: `ref` 쿼리 제거, 루트 끝 슬래시 제거 */
export function normUrl(u) {
  try {
    const x = new URL(u)
    x.searchParams.delete('ref')
    x.hash = ''
    const s = x.toString()
    return x.pathname === '/' && !x.search ? s.replace(/\/$/, '') : s
  } catch {
    return String(u)
  }
}

/** JSON-LD 블록 하나(또는 @graph·배열) → 노드 배열 */
const ldNodes = (v) => (Array.isArray(v) ? v.flatMap(ldNodes) : v && typeof v === 'object' ? [v, ...(Array.isArray(v['@graph']) ? v['@graph'].flatMap(ldNodes) : [])] : [])

/** 쪽 하나(상태·헤더·HTML)와 sitemap loc → 열 객체 */
export function analyzePage({ loc, status, headers = {}, html = '' }) {
  const row = { url: new URL(loc).pathname, status }
  if (status !== 200) return row
  const metas = [...html.matchAll(/<meta\b[^>]*>/gi)].map((m) => attrs(m[0]))
  const meta = (k) => metas.find((a) => a.property === k || a.name === k)?.content
  const xr = headers['x-robots-tag'] ?? ''
  row.noindex = /noindex/i.test(xr) || metas.some((a) => /^(robots|googlebot)$/i.test(a.name ?? '') && /noindex/i.test(a.content ?? ''))
  const canon = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => attrs(m[0])).find((a) => (a.rel ?? '').toLowerCase().split(/\s+/).includes('canonical'))?.href ?? null
  row.canonical = canon
  row.canonicalOk = canon != null && normUrl(new URL(canon, loc).toString()) === normUrl(loc)
  const title = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]
  row.titleLen = title == null ? null : [...decode(title).trim()].length
  const desc = meta('description')
  row.descLen = desc == null ? null : [...desc.trim()].length
  const blocks = [...html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1])
  row.jsonld = { blocks: blocks.length, parseFail: 0, types: [], image: false }
  for (const b of blocks) {
    let v
    try {
      v = JSON.parse(b)
    } catch {
      row.jsonld.parseFail++
      continue
    }
    for (const n of ldNodes(v)) {
      for (const t of [n['@type']].flat().filter((t) => typeof t === 'string')) if (!row.jsonld.types.includes(t)) row.jsonld.types.push(t)
      if (n.image != null && n.image !== '') row.jsonld.image = true
    }
  }
  row.og = Object.fromEntries(OG_FIELDS.map((k) => [k, meta(k) ?? null]))
  row.ogMissing = OG_FIELDS.filter((k) => !row.og[k])
  return row
}

/** 열 배열 → 지표(METRICS 키 → 나쁜 쪽 수) + og:image:alt 무리 */
export function summarize(rows) {
  const ok = rows.filter((r) => r.status === 200)
  const altGroups = new Map()
  for (const r of ok) {
    const a = r.og?.['og:image:alt']
    if (a) altGroups.set(a, (altGroups.get(a) ?? 0) + 1)
  }
  const topAlt = [...altGroups].sort((a, b) => b[1] - a[1])[0] ?? null
  const metrics = {
    non200: rows.length - ok.length,
    noindex: ok.filter((r) => r.noindex).length,
    canonicalMismatch: ok.filter((r) => !r.canonicalOk).length,
    jsonldParseFail: ok.filter((r) => r.jsonld.parseFail > 0).length,
    jsonldMissing: ok.filter((r) => r.jsonld.blocks === 0).length,
    jsonldNoImage: ok.filter((r) => !r.jsonld.image).length,
    ogMissing: ok.filter((r) => r.ogMissing.length).length,
    ogImageBad: ok.filter((r) => r.ogImage && (r.ogImage.status !== 200 || !r.ogImage.bytes)).length,
    // 같은 문구를 2쪽 이상이 쓸 때만 센다(1이면 전부 고유)
    ogAltDupMax: topAlt && topAlt[1] > 1 ? topAlt[1] : 0,
    titleOver60: ok.filter((r) => r.titleLen != null && r.titleLen > LIMITS.title).length,
    descOver160: ok.filter((r) => r.descLen != null && r.descLen > LIMITS.description).length,
  }
  return { metrics, topAlt: topAlt && topAlt[1] > 1 ? { text: topAlt[0], pages: topAlt[1] } : null, uniqueAlts: altGroups.size }
}

/** 지금 값 vs 기준선 → { warnings: [문구], improved: [문구] }. 기준선에 없는 지표는 0으로 본다 */
export function compareBaseline(cur, base) {
  const warnings = []
  const improved = []
  const bm = base?.metrics ?? {}
  for (const [k, label] of METRICS) {
    const b = bm[k] ?? 0
    const c = cur.metrics[k]
    if (c > b) warnings.push(`${label} ${b}→${c}`)
    else if (c < b) improved.push(`${label} ${b}→${c}`)
  }
  const bh = base?.hosts ?? {}
  for (const k of HOST_KEYS) {
    if (cur.hosts?.[k] === undefined || bh[k] === undefined) continue
    if (String(cur.hosts[k]) !== String(bh[k])) warnings.push(`호스트 변형 ${k} ${bh[k]}→${cur.hosts[k]}`)
  }
  return { warnings, improved }
}

/** 요약 1줄(카드 #575 형식) */
export function summaryLine(r) {
  const m = r.metrics
  return `색인 점검: 200 ${r.pages - m.non200}/${r.pages} · noindex ${m.noindex} · canonical 불일치 ${m.canonicalMismatch} · JSON-LD 실패 ${m.jsonldParseFail} · 경고 ${r.warnings.length}`
}

export function formatLine(r) {
  const lines = ['', `${summaryLine(r)} (${r.at} KST, 기준선 ${r.baselineAt ?? '없음'} 대비 · 경고 모드)`]
  for (const w of r.warnings) lines.push(`- ⚠️ ${w}`)
  return lines.join('\n') + '\n'
}

export function formatSummary(r) {
  const lines = [`### 색인·미리보기 점검(#575, 경고 모드) — ${r.base} (${r.at} KST)`, '', summaryLine(r), '']
  lines.push('| 지표(나쁜 쪽 수) | 기준선 | 지금 |', '|---|---:|---:|')
  for (const [k, label] of METRICS) lines.push(`| ${label} | ${r.baseline?.metrics?.[k] ?? '—'} | ${r.metrics[k]} |`)
  for (const k of HOST_KEYS) lines.push(`| 호스트 변형 ${k} 상태 | ${r.baseline?.hosts?.[k] ?? '—'} | ${r.hosts[k] ?? '—'} |`)
  if (r.topAlt) lines.push('', `og:image:alt 최대 무리: ${r.topAlt.pages}쪽 "${r.topAlt.text}" (고유 문구 ${r.uniqueAlts}개)`)
  lines.push('', `og:image 표지 ${r.ogImages.cover}쪽 · 범용 ${r.ogImages.generic}쪽 · 평균 ${r.ogImages.avgKB}KB · 요청 ${r.requests}회`)
  lines.push('', r.warnings.length ? `경고 ${r.warnings.length}건(기준선보다 나빠짐):` : '경고 0 — 기준선 이하')
  for (const w of r.warnings) lines.push(`- ${w}`)
  if (r.improved.length) lines.push('', `개선(기준선 갱신 후보): ${r.improved.join(' · ')}`)
  const bad = r.rows.filter((x) => x.status !== 200 || x.noindex || !x.canonicalOk || x.jsonld?.parseFail)
  for (const b of bad.slice(0, 30)) lines.push(`- ${b.url}: ${b.status !== 200 ? `응답 ${b.status}` : [b.noindex && 'noindex', !b.canonicalOk && `canonical ${b.canonical}`, b.jsonld.parseFail && 'JSON-LD 파싱 실패'].filter(Boolean).join(' · ')}`)
  return lines.join('\n') + '\n'
}

/** gardenCard.tsx 글 → COVER_SLUGS 배열(없으면 []) */
export function coverSlugsFrom(src) {
  const m = src.match(/COVER_SLUGS\s*=\s*\[([^\]]*)\]/)
  return m ? [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1]) : []
}

// ── 요청 ──

async function fetchOnce(url, base, binary) {
  assertSameHost(url, base)
  const res = await fetch(url, { method: 'GET', redirect: 'manual', headers: { 'user-agent': USER_AGENT, accept: binary ? 'image/*' : 'text/html,application/xml,text/plain;q=0.9' } })
  const headers = Object.fromEntries([...res.headers].map(([k, v]) => [k.toLowerCase(), v]))
  if (res.status !== 200) {
    await res.arrayBuffer()
    return { status: res.status, headers, body: '', bytes: 0 }
  }
  if (binary) return { status: 200, headers, body: '', bytes: (await res.arrayBuffer()).byteLength }
  const body = await res.text()
  return { status: 200, headers, body, bytes: Buffer.byteLength(body) }
}

async function get(url, base, counter, binary = false) {
  for (let attempt = 0; ; attempt++) {
    counter.n++
    try {
      const r = await fetchOnce(url, base, binary)
      if ((r.status >= 500 || r.status === 429) && attempt === 0) {
        await new Promise((ok) => setTimeout(ok, 1500))
        continue
      }
      return r
    } catch (e) {
      if (/금지/.test(e.message)) throw e
      if (attempt === 0) {
        await new Promise((ok) => setTimeout(ok, 1500))
        continue
      }
      return { status: `네트워크 오류(${e.cause?.code ?? e.message})`, headers: {}, body: '', bytes: 0 }
    }
  }
}

async function pool(items, n, delay, fn) {
  const out = new Array(items.length)
  let i = 0
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++
        out[k] = await fn(items[k])
        if (delay) await new Promise((ok) => setTimeout(ok, delay))
      }
    }),
  )
  return out
}

/** 점검 본체 → 결과 객체. 예외를 던지는 건 금지 요청(/api·다른 호스트)뿐 */
export async function auditIndex({ base = DEFAULT_BASE, baseline = null, coverSlugs = [], addUrls = [], concurrency = 4, delay = 250, images = true, samplePath = '/snake', now = Date.now() } = {}) {
  base = base.replace(/\/+$/, '')
  const counter = { n: 0 }
  const urls = []
  const idx = await get(withRef(`${base}/sitemap.xml`), base, counter)
  const sitemapErrors = []
  if (idx.status !== 200) sitemapErrors.push(`sitemap.xml 응답 ${idx.status}`)
  else {
    const top = parseSitemap(idx.body)
    urls.push(...top.urls.map((u) => u.loc))
    for (const loc of top.index) {
      const sub = await get(withRef(loc), base, counter)
      if (sub.status !== 200) sitemapErrors.push(`${loc} 응답 ${sub.status}`)
      else urls.push(...parseSitemap(sub.body).urls.map((u) => u.loc))
    }
  }
  const targets = [...new Set([...urls, ...addUrls.map((p) => new URL(p, base).toString())])]
  for (const t of targets) assertSameHost(t, base) // 목록에 /api가 섞이면 요청 전에 멈춘다
  const n = Math.min(concurrency, LIVE_RULES.maxConcurrency)
  const covers = new Set(coverSlugs)
  const rows = await pool(targets, n, delay, async (loc) => {
    const r = await get(withRef(loc), base, counter)
    const row = analyzePage({ loc, status: r.status, headers: r.headers, html: r.body })
    const img = row.og?.['og:image']
    if (images && img) {
      let u = null
      try {
        u = new URL(img, loc)
      } catch {}
      if (u && u.hostname === new URL(base).hostname) {
        const ir = await get(u.toString(), base, counter, true)
        row.ogImage = { status: ir.status, bytes: ir.bytes, type: ir.headers['content-type'] ?? null }
      } else row.ogImage = { status: '다른 호스트(미요청)', bytes: 0, type: null }
      row.ogImage.cover = covers.has(row.url.replace(/^\//, ''))
    }
    return row
  })

  // 호스트 변형 — 리다이렉트를 따라가지 않고 첫 응답 상태만 본다
  // 표본 쪽: 회의 측정과 같은 /snake(없으면 첫 비루트 쪽) — 날마다 같은 쪽을 봐야 상태 비교가 뜻이 있다
  const tu = targets.map((t) => new URL(t))
  const sample = tu.find((u) => u.pathname === samplePath) ?? tu.find((u) => u.pathname !== '/') ?? new URL(`${base}/`)
  const variants = {
    http: `http://${sample.host}${sample.pathname}`,
    trailingSlash: `${sample.origin}${sample.pathname.replace(/\/?$/, '/')}`,
    indexHtml: `${sample.origin}/index.html`,
  }
  const hosts = {}
  for (const [k, u] of Object.entries(variants)) {
    if (k === 'http' && new URL(base).protocol !== 'https:') continue // 로컬 테스트 서버(http)는 http 변형이 자기 자신
    const r = await get(withRef(u), base, counter)
    hosts[k] = r.status
    if (delay) await new Promise((ok) => setTimeout(ok, delay))
  }

  const s = summarize(rows)
  const cmp = compareBaseline({ metrics: s.metrics, hosts }, baseline)
  if (sitemapErrors.length) cmp.warnings.unshift(...sitemapErrors)
  const withImg = rows.filter((r) => r.ogImage?.status === 200)
  const at = new Date(now + 9 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ')
  return {
    base,
    at,
    pages: targets.length,
    requests: counter.n,
    metrics: s.metrics,
    topAlt: s.topAlt,
    uniqueAlts: s.uniqueAlts,
    hosts,
    hostUrls: variants,
    ogImages: {
      cover: withImg.filter((r) => r.ogImage.cover).length,
      generic: withImg.filter((r) => !r.ogImage.cover).length,
      avgKB: withImg.length ? Math.round(withImg.reduce((a, r) => a + r.ogImage.bytes, 0) / withImg.length / 1024) : 0,
    },
    baseline,
    baselineAt: baseline?.at ?? null,
    warnings: cmp.warnings,
    improved: cmp.improved,
    rows,
  }
}

async function main() {
  const args = process.argv.slice(2)
  const val = (f) => {
    const i = args.indexOf(f)
    return i >= 0 ? args[i + 1] : undefined
  }
  const bpath = val('--baseline') ?? BASELINE_PATH
  let baseline = null
  try {
    baseline = JSON.parse(readFileSync(bpath, 'utf8'))
  } catch {
    console.warn(`index-audit: 기준선(${bpath}) 없음 — 비교 없이 측정만`)
  }
  let coverSlugs = []
  try {
    coverSlugs = coverSlugsFrom(readFileSync(path.join(ROOT, 'src/lib/og/gardenCard.tsx'), 'utf8'))
  } catch {}
  const r = await auditIndex({
    base: val('--base') ?? DEFAULT_BASE,
    baseline,
    coverSlugs,
    addUrls: args.flatMap((a, i) => (a === '--add-url' ? [args[i + 1]] : [])),
    concurrency: Number(val('--concurrency') ?? 4),
    delay: Number(val('--delay') ?? 250),
    images: !args.includes('--no-images'),
  })
  const md = formatSummary(r)
  console.log(md)
  if (val('--summary')) appendFileSync(val('--summary'), md)
  if (val('--line')) appendFileSync(val('--line'), formatLine(r))
  if (val('--json')) writeFileSync(val('--json'), JSON.stringify({ ...r, baseline: undefined }, null, 1))
  if (args.includes('--write-baseline')) {
    writeFileSync(bpath, JSON.stringify({ at: r.at, base: r.base, pages: r.pages, metrics: r.metrics, hosts: r.hosts, topAlt: r.topAlt }, null, 2) + '\n')
    console.log(`기준선 저장: ${path.relative(ROOT, bpath)}`)
  }
}

// 경고 모드: 어떤 경우에도 exit 0(점검 실패도 경고 1줄로 남긴다)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch((e) => {
    const msg = `색인 점검: 실행 실패(${e.message}) — 경고 모드라 exit 0`
    console.warn(msg)
    const i = process.argv.indexOf('--line')
    if (i >= 0) appendFileSync(process.argv[i + 1], `\n${msg}\n`)
  })
