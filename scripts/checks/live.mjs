#!/usr/bin/env node
/**
 * check:live — 라이브 quickminigames.site 매일 점검(#491, D-1206-01 ⑧). `.github/workflows/check-live.yml`이 하루 1회 부른다(D-1212-01 — 연속일은 보고용).
 * 빌드가 아니라 '지금 크롤러가 받는 HTML'을 sitemap 전 URL에서 본다. 샌드랩 check:live(scripts/check-live.mjs)의 요청 규칙을 따른다.
 *
 * 관문(하나라도 걸리면 exit 1 → 워크플로 실패. 연속일은 check:ready R2 참고 — 비활성·보고용, D-1212-01)
 *  - robots.txt 200 · `User-agent: *` 그룹이 `Disallow: /`(전체 차단) 아님 · `Allow: /` 있음
 *  - ads.txt 200 · `google.com, pub-<siteConfig adsenseClientId의 pub>, DIRECT` 줄 있음
 *  - sitemap.xml(index) → 하위 sitemap 전부 200 · URL ≥1 · URL마다 lastmod(형식·미래·개설 전 — sitemap.mjs lastmodError)
 *  - sitemap URL마다 응답 200(리다이렉트도 실패) · noindex 0(meta robots/googlebot·X-Robots-Tag)
 *    · 정책 4쪽(/about·/privacy·/terms·/contact) 링크 전부 · placeholder('Loading…'·'coming soon'·TODO) 0
 * 요청 규칙: GET만, 같은 origin만, `/api/**` 0(코드로 막는다 — assertSafeUrl), 쪽 URL에는 `?ref=qa`, 동시 ≤4, 요청 사이 지연,
 *  네트워크 오류·5xx·429만 재시도 1회. User-Agent는 일반 봇 이름(개인정보 0). JS를 실행하지 않으므로 분석 비콘도 나가지 않는다.
 *
 * 연속(D-1206-02와 같은 규칙, D-1208-02 R2): KST 날짜 7일 연속. 그 날짜에 schedule run ≥1이고 실패 0. run이 없는 날이 있으면
 *  0부터. 수동 실행(workflow_dispatch)은 세지 않는다. 오늘 아직 run이 없으면 오늘은 '진행 중'으로 보고 어제부터 센다.
 *
 * 실행: pnpm check:live [--base https://quickminigames.site] [--summary 파일] [--json 파일] [--add-url /path …]
 *       [--concurrency 4] [--delay 250]
 *       pnpm check:live --streak   — gh run list로 연속일만 출력(읽기 전용)
 *   --add-url: 점검 목록에 URL을 더한다(오답 검사용 — 없는 쪽을 넣으면 실패해야 한다).
 */
import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PLACEHOLDERS } from './no-placeholder.mjs'
import { lastmodError } from './sitemap.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
export const USER_AGENT = 'Mozilla/5.0 (compatible; check-live-bot/1.0)'
export const LIVE_RULES = Object.freeze({ maxConcurrency: 4, streakDays: 7, policyPaths: ['/about', '/privacy', '/terms', '/contact'] })
export const DEFAULT_BASE = 'https://quickminigames.site'
const REPO = 'Piousangel/minigames-hub'

// ── 순수 함수(테스트 대상) ──

/** 같은 origin·`/api/**` 아님이 아니면 throw — 분석·쓰기 엔드포인트 호출을 코드로 막는다 */
export function assertSafeUrl(url, base) {
  const u = new URL(url)
  if (u.origin !== new URL(base).origin) throw new Error(`다른 origin 요청 금지: ${url}`)
  if (/^\/api(\/|$)/.test(u.pathname)) throw new Error(`/api/** 요청 금지: ${url}`)
  return u.toString()
}

/** 쪽 URL에 ?ref=qa(이미 있으면 그대로) */
export function withRef(url) {
  const u = new URL(url)
  if (!u.searchParams.has('ref')) u.searchParams.set('ref', 'qa')
  return u.toString()
}

/** sitemap 글 → { index: [loc], urls: [{ loc, lastmod }] } */
export function parseSitemap(xml) {
  const tag = (s, t) => s.match(new RegExp(`<${t}>\\s*([^<\\s]+)\\s*</${t}>`))?.[1] ?? null
  return {
    index: [...xml.matchAll(/<sitemap>([\s\S]*?)<\/sitemap>/g)].map((m) => tag(m[1], 'loc')).filter(Boolean),
    urls: [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map((m) => ({ loc: tag(m[1], 'loc'), lastmod: tag(m[1], 'lastmod') })).filter((e) => e.loc),
  }
}

/** robots.txt → 오류 문구 배열(`User-agent: *` 그룹) */
export function robotsErrors(txt) {
  const groups = []
  let cur = null
  for (const raw of txt.split('\n')) {
    const line = raw.replace(/#.*/, '').trim()
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i)
    if (!m) continue
    const [k, v] = [m[1].toLowerCase(), m[2].trim()]
    if (k === 'user-agent') {
      if (!cur || cur.rules.length) groups.push((cur = { agents: [], rules: [] }))
      cur.agents.push(v)
    } else if (cur && (k === 'allow' || k === 'disallow')) cur.rules.push([k, v])
  }
  const star = groups.find((g) => g.agents.includes('*'))
  if (!star) return ['robots.txt에 User-agent: * 그룹 없음']
  const errs = []
  if (star.rules.some(([k, v]) => k === 'disallow' && v === '/')) errs.push('robots.txt User-agent: * 전체 차단(Disallow: /)')
  if (!star.rules.some(([k, v]) => k === 'allow' && v === '/')) errs.push('robots.txt User-agent: *에 Allow: / 없음')
  return errs
}

/** ads.txt 글·기대 pub(pub-…) → 오류 문구 또는 null */
export function adsTxtError(txt, pub) {
  const ok = txt.split('\n').some((l) => {
    const c = l.replace(/#.*/, '').split(',').map((x) => x.trim().toLowerCase())
    return c[0] === 'google.com' && c[1] === pub.toLowerCase() && c[2] === 'direct'
  })
  return ok ? null : `ads.txt에 'google.com, ${pub}, DIRECT' 없음`
}

/** 쪽 하나(상태·헤더·HTML) → 오류 문구 배열 */
export function pageErrors({ status, headers = {}, html = '' }) {
  if (status !== 200) return [`응답 ${status}`]
  const errs = []
  const xr = headers['x-robots-tag'] ?? ''
  if (/noindex/i.test(xr)) errs.push(`X-Robots-Tag ${xr}`)
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const t = m[0]
    if (/name\s*=\s*["']?(robots|googlebot)["']?/i.test(t) && /content\s*=\s*["'][^"']*noindex/i.test(t)) errs.push('meta robots noindex')
  }
  const hrefs = new Set([...html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/gi)].map((m) => m[1].replace(/^https?:\/\/[^/]+/, '').replace(/[?#].*$/, '').replace(/\/+$/, '')))
  const miss = LIVE_RULES.policyPaths.filter((p) => !hrefs.has(p))
  if (miss.length) errs.push(`정책 링크 누락 ${miss.join(' ')}`)
  for (const { what, re } of PLACEHOLDERS) if (re.test(html)) errs.push(`placeholder '${what}'`)
  return errs
}

const ymd = (ms) => new Date(ms).toISOString().slice(0, 10)
/** ISO 시각 → KST 날짜 */
export const kstDate = (iso) => ymd(Date.parse(iso) + 9 * 3_600_000)

/**
 * KST 날짜 연속일(D-1206-02). runs: gh run list JSON [{ event, status, conclusion, createdAt }]
 * → { streak, days: [{ date, ok, runs }], pendingToday }
 */
export function liveStreak(runs, todayKst) {
  const byDay = new Map()
  for (const r of runs) {
    if (r.event !== 'schedule' || r.status !== 'completed') continue
    const d = kstDate(r.createdAt)
    if (!byDay.has(d)) byDay.set(d, [])
    byDay.get(d).push(r.conclusion)
  }
  const dayOk = (d) => byDay.has(d) && byDay.get(d).every((c) => c === 'success')
  let day = todayKst
  const pendingToday = !byDay.has(todayKst)
  if (pendingToday) day = ymd(Date.parse(`${todayKst}T00:00:00Z`) - 86_400_000)
  let streak = 0
  const days = []
  while (dayOk(day)) {
    streak++
    days.push({ date: day, runs: byDay.get(day).length })
    day = ymd(Date.parse(`${day}T00:00:00Z`) - 86_400_000)
  }
  return { streak, from: days.at(-1)?.date ?? null, to: days[0]?.date ?? null, pendingToday, brokenAt: day, brokenReason: byDay.has(day) ? `실패 ${byDay.get(day).filter((c) => c !== 'success').length}회` : 'schedule run 없음' }
}

export function formatSummary(r) {
  const lines = [`### check:live — ${r.base} (${r.at} KST)`, '']
  lines.push('| 관문 | 결과 |', '|---|---|')
  for (const g of r.gates) lines.push(`| ${g.name} | ${g.ok ? '충족' : `**미달** ${g.detail}`} |`)
  lines.push('', `쪽 ${r.pages}개 · 요청 ${r.requests}회 · 실패 쪽 ${r.badPages.length}개`)
  if (r.badPages.length) for (const b of r.badPages.slice(0, 30)) lines.push(`- ${b.url}: ${b.errors.join(' · ')}`)
  lines.push('', r.ok ? 'OK — 관문 전부 충족' : `FAIL — ${r.gates.filter((g) => !g.ok).length}개 관문 미달`)
  return lines.join('\n') + '\n'
}

// ── 요청 ──

async function fetchOnce(url, base) {
  assertSafeUrl(url, base)
  const res = await fetch(url, { method: 'GET', redirect: 'manual', headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xml,text/plain;q=0.9' } })
  const headers = Object.fromEntries([...res.headers].map(([k, v]) => [k.toLowerCase(), v]))
  const body = res.status === 200 ? await res.text() : (await res.arrayBuffer(), '')
  return { status: res.status, headers, body }
}

async function get(url, base, counter) {
  for (let attempt = 0; ; attempt++) {
    counter.n++
    try {
      const r = await fetchOnce(url, base)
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
      return { status: `네트워크 오류(${e.cause?.code ?? e.message})`, headers: {}, body: '' }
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

/** 라이브 점검 본체 → 결과 객체(ok·gates·badPages…) */
export async function checkLive({ base = DEFAULT_BASE, pub, addUrls = [], concurrency = 4, delay = 250, now = Date.now() } = {}) {
  base = base.replace(/\/+$/, '')
  const counter = { n: 0 }
  const gates = []
  const gate = (name, errs) => gates.push({ name, ok: errs.length === 0, detail: errs.slice(0, 5).join(' · ') + (errs.length > 5 ? ` 외 ${errs.length - 5}` : '') })

  const robots = await get(`${base}/robots.txt`, base, counter)
  gate('robots.txt 200 · 전체 허용', robots.status === 200 ? robotsErrors(robots.body) : [`robots.txt 응답 ${robots.status}`])

  const ads = await get(`${base}/ads.txt`, base, counter)
  gate('ads.txt pub 일치', ads.status === 200 ? [adsTxtError(ads.body, pub)].filter(Boolean) : [`ads.txt 응답 ${ads.status}`])

  const smErrs = []
  const urls = []
  const idx = await get(withRef(`${base}/sitemap.xml`), base, counter)
  if (idx.status !== 200) smErrs.push(`sitemap.xml 응답 ${idx.status}`)
  else {
    const top = parseSitemap(idx.body)
    urls.push(...top.urls)
    for (const loc of top.index) {
      const sub = await get(withRef(loc), base, counter)
      if (sub.status !== 200) smErrs.push(`${loc} 응답 ${sub.status}`)
      else urls.push(...parseSitemap(sub.body).urls)
    }
  }
  if (idx.status === 200 && urls.length === 0) smErrs.push('sitemap URL 0개')
  const lm = urls.map((u) => [u.loc, lastmodError(u.lastmod, now)]).filter(([, e]) => e)
  gate('sitemap 200 · URL ≥1', smErrs)
  gate('lastmod 전 URL', lm.map(([loc, e]) => `${new URL(loc).pathname} ${e}`))

  const targets = [...urls.map((u) => u.loc), ...addUrls.map((p) => new URL(p, base).toString())]
  for (const t of targets) assertSafeUrl(t, base) // 목록에 /api가 섞이면 요청 전에 멈춘다
  const results = await pool(targets, Math.min(concurrency, LIVE_RULES.maxConcurrency), delay, async (loc) => {
    const r = await get(withRef(loc), base, counter)
    return { url: new URL(loc).pathname, errors: pageErrors({ status: r.status, headers: r.headers, html: r.body }) }
  })
  const bad = results.filter((r) => r.errors.length)
  const pick = (re) => bad.filter((b) => b.errors.some((e) => re.test(e))).map((b) => `${b.url} ${b.errors.filter((e) => re.test(e)).join(' ')}`)
  gate('쪽 응답 200(리다이렉트 포함 실패)', pick(/^응답|^네트워크/))
  gate('noindex 0', pick(/noindex/))
  gate('정책 4쪽 링크', pick(/정책 링크/))
  gate("placeholder('Loading…'·'coming soon'·TODO) 0", pick(/placeholder/))

  const at = new Date(now + 9 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ')
  return { base, at, ok: gates.every((g) => g.ok), gates, pages: targets.length, requests: counter.n, badPages: bad }
}

/** siteConfig.ts adsenseClientId → pub-… */
export function pubFromSiteConfig(src) {
  const m = src.match(/adsenseClientId:\s*['"]ca-(pub-\d+)['"]/)
  if (!m) throw new Error('siteConfig.ts에서 adsenseClientId(ca-pub-…)를 못 읽음')
  return m[1]
}

/** gh run list(check-live.yml) → 연속일. 워크플로가 없거나 gh 실패면 throw */
export function streakFromGh(todayKst) {
  const raw = execFileSync('gh', ['run', 'list', '-R', REPO, '--workflow', 'check-live.yml', '--limit', '100', '--json', 'event,status,conclusion,createdAt'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  return liveStreak(JSON.parse(raw), todayKst)
}

async function main() {
  const args = process.argv.slice(2)
  const val = (f) => {
    const i = args.indexOf(f)
    return i >= 0 ? args[i + 1] : undefined
  }
  const today = kstDate(new Date().toISOString())
  if (args.includes('--streak')) {
    const s = streakFromGh(today)
    const line = `check:live 연속 ${s.streak}/${LIVE_RULES.streakDays}일(KST${s.from ? ` ${s.from}~${s.to}` : ''}${s.pendingToday ? ', 오늘 run 전' : ''}) · 끊긴 날 ${s.brokenAt}(${s.brokenReason}) — 수동 실행 제외`
    console.log(line)
    const sum = val('--summary')
    if (sum) appendFileSync(sum, `\n${line}\n`)
    return
  }
  const addUrls = args.flatMap((a, i) => (a === '--add-url' ? [args[i + 1]] : []))
  const r = await checkLive({
    base: val('--base') ?? DEFAULT_BASE,
    pub: pubFromSiteConfig(readFileSync(path.join(ROOT, 'src/lib/siteConfig.ts'), 'utf8')),
    addUrls,
    concurrency: Number(val('--concurrency') ?? 4),
    delay: Number(val('--delay') ?? 250),
  })
  const md = formatSummary(r)
  console.log(md)
  if (val('--summary')) appendFileSync(val('--summary'), md)
  if (val('--json')) writeFileSync(val('--json'), JSON.stringify(r, null, 1))
  if (!r.ok) process.exit(1)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch((e) => {
    console.error(`check:live: ${e.message}`)
    process.exit(1)
  })
