/**
 * 크롤·유입(존, 7일) — #574, D-1210-02(회의 32) 보강·문턱 사전 등록.
 *
 * - 소스: Cloudflare zone GraphQL `httpRequestsAdaptiveGroups`(표본 추정 count, requestSource=eyeball).
 *   자격 증명은 daily-metrics.mjs가 이미 쓰는 CF_API_TOKEN(metrics.yml의 CLOUDFLARE_API_TOKEN)만 쓴다. 워크플로 변경 0.
 * - 첫 쿼리: settings{httpRequestsAdaptiveGroups{enabled notOlderThan maxDuration maxPageSize availableFields}}
 *   → 보존이 7일보다 짧으면 '보존 N일'로 적고 가능한 일수만 낸다. 한 쿼리 폭은 maxDuration(≤1일) 단위로 나눈다.
 * - Googlebot = UA에 'Googlebot' ∧ ASN 15169. UA만 맞고 ASN이 다르면 '사칭 의심' 칸으로 따로 센다(판정에서 뺌).
 *   Google 계열은 나눠 센다: Mediapartners-Google(AdSense) · AdsBot · GoogleOther · Google-InspectionTool · 그 밖.
 * - 판정(7일 Googlebot이 200·304로 받은 고유 게임 경로, 분모 = registry slug 116):
 *   <15 크롤 부족 · 15~57 부분(12-17 누적·robots/sitemap 보조) · ≥58 크롤 단계 통과. 비200·304 >5% = 엣지 차단 가설.
 * - 권한·플랜 오류면 '측정 없음(권한 · 코드)' 1줄만 낸다. 오류 본문·토큰 값은 출력하지 않는다(코드만).
 *
 * 순수 함수(분류·집계·판정·서식)는 export해 scripts/metrics-crawl.test.mjs가 검사한다. crawlSection()만 네트워크를 쓴다.
 * 연결: 꺼짐(D-1212-01 새 측정 동결, #645) — daily-metrics.mjs가 더는 부르지 않는다(파일·테스트 보관). 다시 켜려면 오너 또는 결정 회의 승인 뒤.
 */

import { readFile } from 'node:fs/promises'

export const GOOGLE_ASN = '15169'
export const WINDOW_DAYS = 7
export const GAME_TOTAL = 116
/** 사전 등록 문턱(D-1210-02): 고유 게임 경로 < LOW = 크롤 부족, ≥ PASS = 크롤 단계 통과. */
export const LOW = 15
export const PASS = 58
/** 비200·304 비율이 이 값을 넘으면 엣지 차단 가설. */
export const EDGE_BLOCK_SHARE = 0.05
export const TOP_PATHS = 10
const DAY_S = 86_400

/** Google 계열 칸(표 열 순서). 앞에서부터 맞춰 본다 — Googlebot은 다른 Google UA를 먼저 거른 뒤. */
export const GOOGLE_KINDS = [
  ['Mediapartners', /Mediapartners-Google/i],
  ['AdsBot', /AdsBot-Google/i],
  ['GoogleOther', /GoogleOther/i],
  ['InspectionTool', /Google-InspectionTool/i],
  ['Googlebot', /Googlebot/i],
  ['Google 기타', /Google/i],
]
/** AI 크롤러 이름 → UA 조각. */
export const AI_BOTS = [
  ['GPTBot', /GPTBot/i],
  ['OAI-SearchBot', /OAI-SearchBot/i],
  ['ChatGPT-User', /ChatGPT-User/i],
  ['ClaudeBot', /ClaudeBot/i],
  ['Claude-User', /Claude-User/i],
  ['Claude-SearchBot', /Claude-SearchBot/i],
  ['anthropic-ai', /anthropic-ai/i],
  ['PerplexityBot', /PerplexityBot/i],
  ['Perplexity-User', /Perplexity-User/i],
  ['CCBot', /CCBot/i],
  ['Bytespider', /Bytespider/i],
  ['Meta-ExternalAgent', /meta-externalagent/i],
  ['Amazonbot', /Amazonbot/i],
]
/** GraphQL userAgent_like 필터(대소문자 그대로 — 실제 UA 표기). */
export const UA_LIKE = ['%Google%', '%bingbot%', '%GPTBot%', '%OAI-SearchBot%', '%ChatGPT-User%', '%ClaudeBot%', '%Claude-User%',
  '%Claude-SearchBot%', '%anthropic-ai%', '%PerplexityBot%', '%Perplexity-User%', '%CCBot%', '%Bytespider%', '%meta-externalagent%', '%Amazonbot%']
/** 사람 표에서 빼는 일반 봇 UA(위 목록 밖 봇 포함). */
const GENERIC_BOT = /bot\b|bot\/|crawl|spider|slurp|preview|fetch|headless|python-|curl\/|wget|go-http|okhttp|axios|node-fetch/i
/** 표 열(일별 표). */
export const COLUMNS = ['Googlebot', 'Mediapartners', 'AdsBot', 'GoogleOther', 'InspectionTool', 'Google 기타', 'Googlebot 사칭 의심', 'Bingbot', 'AI 봇']
/** 사람 유입 표에서 보는 referrer 호스트 계열. */
export const REF_FAMILIES = [
  ['google', /(^|\.)google\.[a-z.]+$/],
  ['bing', /(^|\.)bing\.com$/],
  ['threads', /(^|\.)threads\.(net|com)$/],
  ['bsky', /(^|\.)bsky\.app$/],
]

/**
 * UA·ASN → { kind, ai? } 또는 null(봇 아님·관심 밖).
 * kind: GOOGLE_KINDS 이름 | 'Googlebot 사칭 의심' | 'Bingbot' | 'AI 봇'(ai = 이름).
 */
export function classifyUA(ua, asn) {
  const s = String(ua ?? '')
  if (!s) return null
  for (const [kind, re] of GOOGLE_KINDS) {
    if (!re.test(s)) continue
    if (kind === 'Googlebot' && String(asn ?? '').trim() !== GOOGLE_ASN) return { kind: 'Googlebot 사칭 의심' }
    return { kind }
  }
  if (/bingbot/i.test(s)) return { kind: 'Bingbot' }
  for (const [ai, re] of AI_BOTS) if (re.test(s)) return { kind: 'AI 봇', ai }
  return null
}

/** UA∧ASN 검증된 Googlebot인가. */
export const isVerifiedGooglebot = (ua, asn) => classifyUA(ua, asn)?.kind === 'Googlebot'

/** 사람 행인가(분류된 크롤러·일반 봇 UA·빈 UA가 아님). */
export const isHumanUA = (ua) => !!String(ua ?? '').trim() && !classifyUA(ua, '') && !GENERIC_BOT.test(String(ua))

/** 경로 정규화: 쿼리·끝 슬래시 제거(루트 '/'는 그대로). */
export function normPath(p) {
  const s = String(p ?? '').split('?')[0] || '/'
  return s.length > 1 ? s.replace(/\/+$/, '') || '/' : s
}

/** HTML 쪽 경로인가(확장자 없음 또는 .html). /_next·/api 제외. */
export function isHtmlPath(p) {
  const s = normPath(p)
  if (/^\/(_next|api|cdn-cgi)(\/|$)/.test(s)) return false
  const last = s.split('/').pop() ?? ''
  return !last.includes('.') || /\.html?$/i.test(last)
}

export const isRobotsPath = (p) => normPath(p) === '/robots.txt'
export const isSitemapPath = (p) => /^\/sitemap[^/]*\.xml$/i.test(normPath(p))

/** registry.ts 글 → 게임 slug 집합(ready.mjs registrySlugs와 같은 규칙). */
export const registrySlugs = (text) => new Set([...String(text ?? '').matchAll(/^\s+slug: '([a-z0-9-]+)'/gm)].map((m) => m[1]))

/** 게임 경로면 slug, 아니면 null. */
export function gameSlug(p, slugs) {
  const m = /^\/([a-z0-9-]+)$/.exec(normPath(p))
  return m && slugs.has(m[1]) ? m[1] : null
}

/** GraphQL 그룹 → 평평한 행 { date, ua, asn, path, status, n, ref? }. */
export function flattenGroups(groups) {
  return (groups ?? []).map((g) => {
    const d = g.dimensions ?? {}
    return {
      date: d.date ?? '',
      ua: d.userAgent ?? '',
      asn: d.clientAsn == null ? '' : String(d.clientAsn),
      path: d.clientRequestPath ?? '',
      status: Number(d.edgeResponseStatus ?? 0),
      ref: d.clientRefererHost ?? '',
      n: Number(g.count ?? 0),
    }
  })
}

const add = (m, k, n) => m.set(k, (m.get(k) ?? 0) + n)
const top = (m, limit) => [...m].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, limit)

/**
 * 봇 행 → 집계.
 * { days: Map<date, Map<kind, n>>, ai: Map<name, n>, paths: Map<group, Map<path, n>>, googlebot: { requests, status: Map, gamePaths: Set, robots, sitemap }, robots: Map<kind,n>, sitemap: Map<kind,n> }
 */
export function aggregateBots(rows, slugs) {
  const days = new Map()
  const ai = new Map()
  const paths = new Map([['Googlebot', new Map()], ['Bingbot', new Map()], ['AI 봇', new Map()]])
  const robots = new Map()
  const sitemap = new Map()
  const googlebot = { requests: 0, status: new Map(), gamePaths: new Set(), robots: 0, sitemap: 0 }
  for (const r of rows ?? []) {
    const c = classifyUA(r.ua, r.asn)
    if (!c || !(r.n > 0)) continue
    if (!days.has(r.date)) days.set(r.date, new Map())
    add(days.get(r.date), c.kind, r.n)
    if (c.ai) add(ai, c.ai, r.n)
    if (paths.has(c.kind) && isHtmlPath(r.path)) add(paths.get(c.kind), normPath(r.path), r.n)
    if (isRobotsPath(r.path)) add(robots, c.kind, r.n)
    if (isSitemapPath(r.path)) add(sitemap, c.kind, r.n)
    if (c.kind !== 'Googlebot') continue
    googlebot.requests += r.n
    add(googlebot.status, r.status, r.n)
    if (isRobotsPath(r.path)) googlebot.robots += r.n
    if (isSitemapPath(r.path)) googlebot.sitemap += r.n
    const slug = gameSlug(r.path, slugs)
    if (slug && (r.status === 200 || r.status === 304)) googlebot.gamePaths.add(slug)
  }
  return { days, ai, paths, robots, sitemap, googlebot }
}

/** 고유 게임 경로 수 → 판정 문구(사전 등록 문턱). */
export function crawlVerdict(unique) {
  if (unique < LOW) return '크롤 부족'
  if (unique >= PASS) return '크롤 단계 통과'
  return '부분'
}

/** Googlebot 응답 코드 분포 → { share, blocked } (비200·304 비율). */
export function edgeBlock(status) {
  let total = 0
  let bad = 0
  for (const [code, n] of status ?? []) {
    total += n
    if (code !== 200 && code !== 304) bad += n
  }
  return { total, bad, share: total ? bad / total : 0, blocked: total > 0 && bad / total > EDGE_BLOCK_SHARE }
}

/** 사람 행(referrer 있음) → 계열×경로 상위. 봇 UA 행·자기 호스트·관심 밖 계열·비HTML은 뺀다. */
export function referrerLanding(rows, limit = TOP_PATHS) {
  const m = new Map()
  for (const r of rows ?? []) {
    if (!isHumanUA(r.ua) || !isHtmlPath(r.path) || !(r.n > 0)) continue
    const host = String(r.ref ?? '').toLowerCase()
    const fam = REF_FAMILIES.find(([, re]) => re.test(host))
    if (!fam) continue
    add(m, `${host}\t${normPath(r.path)}`, r.n)
  }
  return top(m, limit).map(([k, n]) => {
    const [host, path] = k.split('\t')
    return { host, path, n }
  })
}

/**
 * settings 노드 → 쿼리 창. { enabled, days, from, chunks: [[geq, lt]], limit, retentionNote, missing }
 * now: epoch ms. notOlderThan·maxDuration: 초.
 */
export function planWindow(settings, now, required = []) {
  const s = settings ?? {}
  const enabled = s.enabled !== false
  const keep = Number(s.notOlderThan) > 0 ? Number(s.notOlderThan) : WINDOW_DAYS * DAY_S
  // 보존 끝은 몇 분 여유를 둔다(경계에서 'too old' 오류 방지).
  const spanS = Math.min(WINDOW_DAYS * DAY_S, Math.max(0, keep - 600))
  const days = Math.min(WINDOW_DAYS, Math.floor(keep / DAY_S))
  const step = Math.min(DAY_S, Number(s.maxDuration) > 0 ? Number(s.maxDuration) : DAY_S) * 1000
  const from = now - spanS * 1000
  const chunks = []
  const iso = (t) => new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z')
  for (let t = from; t < now; t += step) chunks.push([iso(t), iso(Math.min(now, t + step))])
  const limit = Math.min(10_000, Number(s.maxPageSize) > 0 ? Number(s.maxPageSize) : 10_000)
  const avail = Array.isArray(s.availableFields) ? s.availableFields.map((f) => String(f).toLowerCase()) : []
  const has = (f) => avail.some((a) => a === f.toLowerCase() || a.endsWith(`_${f.toLowerCase()}`) || a.endsWith(`.${f.toLowerCase()}`))
  const missing = avail.length ? required.filter((f) => !has(f)) : []
  const retentionNote = days < WINDOW_DAYS ? `보존 ${days}일` : ''
  return { enabled, days, from, chunks, limit, retentionNote, missing }
}

/** 오류 → 코드 문자열(본문·토큰 미포함). */
export function errorCode(e) {
  if (e?.status) return `HTTP ${e.status}`
  const codes = (e?.gql ?? []).map((g) => g?.extensions?.code ?? g?.code).filter(Boolean)
  if (codes.length) return `GraphQL ${[...new Set(codes)].join(',')}`
  return e?.code ? String(e.code) : 'fetch'
}

/** 권한 오류인가(HTTP 401·403 또는 GraphQL authz·권한 코드). */
export function isPermissionError(e) {
  if (e?.status === 401 || e?.status === 403) return true
  return (e?.gql ?? []).some((g) => /authz|unauthori[sz]ed|forbidden|permission|10000/i.test(String(g?.extensions?.code ?? g?.code ?? '')))
}

export const SECTION = '크롤·유입(존, 7일, #574)'

/** 측정 없음 1줄. kind: 권한 | 플랜 | 오류 | 자격 증명. */
export const unavailableLine = (kind, code) => `\n${SECTION}: 측정 없음(${kind}${code ? ` · ${code}` : ''})`

const fmtMap = (m, limit = TOP_PATHS) => top(m, limit).map(([k, n]) => `${k}=${n}`).join(' · ') || '없음'
const pct = (x) => `${(x * 100).toFixed(1)}%`

/** 집계 → 마크다운 절. */
export function formatCrawl({ agg, refs, refNote, plan, capped, gameTotal = GAME_TOTAL }) {
  const out = [`\n## ${SECTION}\n`]
  const dates = [...agg.days.keys()].sort()
  const range = dates.length ? `${dates[0]} ~ ${dates.at(-1)} UTC` : '행 0'
  out.push(`- 창: ${plan.days}일 · ${range}${plan.retentionNote ? ` (${plan.retentionNote} — 가능한 일수만)` : ''} · httpRequestsAdaptiveGroups 표본 추정, requestSource=eyeball`)
  if (plan.missing.length) out.push(`- 설정 availableFields에 없음: ${plan.missing.join(', ')}`)
  const g = agg.googlebot
  const u = g.gamePaths.size
  const basis = plan.days < WINDOW_DAYS ? ` (${plan.retentionNote} 기준)` : ''
  out.push(
    `- **판정(사전 등록 D-1210-02)**: Googlebot(UA∧ASN ${GOOGLE_ASN}) 200·304 고유 게임 경로 ${u}/${gameTotal} → **${crawlVerdict(u)}**${basis}` +
      ` (<${LOW} 크롤 부족 · ${LOW}~${PASS - 1} 부분 → 12-17 누적·robots/sitemap 보조 · ≥${PASS} 크롤 단계 통과)`,
  )
  const eb = edgeBlock(g.status)
  const statusText = [...g.status].sort((a, b) => a[0] - b[0]).map(([k, n]) => `${k}=${n}`).join(' · ') || '없음'
  out.push(`- Googlebot 응답 코드(${g.requests}건): ${statusText} · 비200·304 ${eb.total ? pct(eb.share) : '—'}${eb.blocked ? ` → **엣지 차단 가설**(>${EDGE_BLOCK_SHARE * 100}%)` : ''}`)
  out.push(`- robots.txt 요청: Googlebot ${g.robots} · 전체 크롤러 ${fmtMap(agg.robots)} / sitemap*.xml 요청: Googlebot ${g.sitemap} · 전체 크롤러 ${fmtMap(agg.sitemap)}`)
  if (capped) out.push(`- _(행 상한 ${plan.limit} 도달 구간 있음 — 과소 집계)_`)
  out.push(`\n| 날짜 | ${COLUMNS.join(' | ')} |\n|---|${COLUMNS.map(() => '---:').join('|')}|`)
  for (const d of dates) out.push(`| ${d} | ${COLUMNS.map((c) => agg.days.get(d).get(c) ?? 0).join(' | ')} |`)
  out.push(`\nAI 봇 내역(${plan.days}일): ${fmtMap(agg.ai, 20)}`)
  out.push(`\n봇별 상위 HTML 경로 ${TOP_PATHS}(${plan.days}일)`)
  for (const [k, m] of agg.paths) out.push(`- ${k}: ${fmtMap(m)}`)
  out.push(`\nreferrer 호스트 × 착지 HTML 경로 상위 ${TOP_PATHS}(사람 — 봇 UA 행 제외, 요청 수)`)
  if (refNote) out.push(refNote)
  else if (!refs.length) out.push('없음')
  else {
    out.push('\n| 호스트 | 경로 | 요청 |\n|---|---|---:|')
    for (const r of refs) out.push(`| ${r.host} | ${r.path} | ${r.n} |`)
  }
  return out.join('\n')
}

// ---------- 네트워크(테스트에서는 fetchImpl 주입) ----------

class CfError extends Error {
  constructor(status, gql) {
    super('cloudflare')
    this.status = status
    this.gql = gql
  }
}

async function cf(fetchImpl, token, path, body) {
  const res = await fetchImpl(`https://api.cloudflare.com/client/v4${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new CfError(res.status, j.errors)
  if (j.errors?.length) throw new CfError(0, j.errors)
  return j
}

const BOT_DIMS = ['date', 'userAgent', 'clientAsn', 'clientRequestPath', 'edgeResponseStatus']
const REF_DIMS = ['clientRefererHost', 'clientRequestPath', 'userAgent']

/**
 * 절 전체(문자열). 절대 throw하지 않는다 — 실패는 '측정 없음' 1줄.
 * opts: { token, zone, now, fetchImpl = fetch, registryText? }
 */
export async function crawlSection({ token, zone, now = Date.now(), fetchImpl = globalThis.fetch, registryText } = {}) {
  if (!token) return unavailableLine('자격 증명', 'CF_API_TOKEN 없음')
  try {
    const slugs = registrySlugs(registryText ?? (await readFile(new URL('../src/lib/games/registry.ts', import.meta.url), 'utf8')))
    const zoneId = (await cf(fetchImpl, token, `/zones?name=${encodeURIComponent(zone)}`)).result?.[0]?.id
    if (!zoneId) return unavailableLine('권한', 'zone 없음')
    const gql = async (query) => (await cf(fetchImpl, token, '/graphql', { query })).data?.viewer?.zones?.[0]
    const settings = (await gql(
      `{ viewer { zones(filter:{zoneTag:"${zoneId}"}) { settings { httpRequestsAdaptiveGroups { enabled notOlderThan maxDuration maxPageSize availableFields } } } } }`,
    ))?.settings?.httpRequestsAdaptiveGroups
    const plan = planWindow(settings, now, [...BOT_DIMS, 'clientRefererHost'])
    if (!plan.enabled) return unavailableLine('플랜', 'httpRequestsAdaptiveGroups 비활성')
    const botMissing = plan.missing.filter((f) => BOT_DIMS.includes(f))
    if (botMissing.length) return unavailableLine('플랜', `필드 없음 ${botMissing.join(',')}`)

    const uaOr = UA_LIKE.map((p) => `{userAgent_like:${JSON.stringify(p)}}`).join(',')
    let capped = false
    const botRows = []
    for (const [geq, lt] of plan.chunks) {
      const groups = (await gql(
        `{ viewer { zones(filter:{zoneTag:"${zoneId}"}) { httpRequestsAdaptiveGroups(limit:${plan.limit}, filter:{datetime_geq:"${geq}", datetime_lt:"${lt}", requestSource:"eyeball", OR:[${uaOr}]}) { count dimensions { ${BOT_DIMS.join(' ')} } } } } }`,
      ))?.httpRequestsAdaptiveGroups
      if ((groups?.length ?? 0) >= plan.limit) capped = true
      botRows.push(...flattenGroups(groups))
    }
    const agg = aggregateBots(botRows, slugs)

    // 사람 유입 표(빼는 순서 ①) — 따로 실패한다. clientRefererHost가 플랜에 없으면 그렇게 적는다.
    let refs = []
    let refNote = ''
    if (plan.missing.includes('clientRefererHost')) refNote = '측정 없음(플랜 · 필드 없음 clientRefererHost)'
    else {
      try {
        const refRows = []
        for (const [geq, lt] of plan.chunks) {
          const groups = (await gql(
            `{ viewer { zones(filter:{zoneTag:"${zoneId}"}) { httpRequestsAdaptiveGroups(limit:${plan.limit}, filter:{datetime_geq:"${geq}", datetime_lt:"${lt}", requestSource:"eyeball", clientRefererHost_neq:"", clientRefererHost_notlike:"%quickminigames.site"}) { count dimensions { ${REF_DIMS.join(' ')} } } } } }`,
          ))?.httpRequestsAdaptiveGroups
          if ((groups?.length ?? 0) >= plan.limit) capped = true
          refRows.push(...flattenGroups(groups))
        }
        refs = referrerLanding(refRows)
      } catch (e) {
        refNote = `측정 없음(${isPermissionError(e) ? '권한' : '오류'} · ${errorCode(e)})`
      }
    }
    return formatCrawl({ agg, refs, refNote, plan, capped, gameTotal: slugs.size || GAME_TOTAL })
  } catch (e) {
    return unavailableLine(isPermissionError(e) ? '권한' : '오류', errorCode(e))
  }
}
