// check:live(#491, D-1206-01 ⑧) 오답 검사: 404 URL 하나·noindex·정책 링크 누락·placeholder·ads.txt pub 불일치·robots 전체 차단은 FAIL,
// /api/**는 요청 전에 멈춘다. 연속일은 KST 날짜·schedule만(D-1206-02).
import http from 'node:http'
import { describe, expect, it } from 'vitest'
import { LIVE_RULES, USER_AGENT, adsTxtError, assertSafeUrl, checkLive, liveStreak, pageErrors, parseSitemap, pubFromSiteConfig, robotsErrors, withRef } from './live.mjs'

const PUB = 'pub-1234567890'
const FOOT = '<footer><a href="/about">About</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/contact">Contact</a></footer>'
const page = (body = '', head = '') => `<html><head>${head}</head><body><main>${body}</main>${FOOT}</body></html>`

/** 가짜 사이트 — routes 덮어쓰기로 오답을 만든다. 받은 요청 경로·UA를 기록 */
function fakeSite(over = {}) {
  const seen = []
  let base = ''
  const routes = () => ({
    '/robots.txt': [200, 'User-Agent: *\nAllow: /\nDisallow: /tools/\n'],
    '/ads.txt': [200, `google.com, ${PUB}, DIRECT, f08c47fec0942fa0\n`],
    '/sitemap.xml': [200, `<sitemapindex><sitemap><loc>${base}/sitemap-a.xml</loc></sitemap></sitemapindex>`],
    '/sitemap-a.xml': [200, `<urlset>${['/', '/snake', '/about'].map((p) => `<url><loc>${base}${p === '/' ? '' : p}</loc><lastmod>2026-12-01</lastmod></url>`).join('')}</urlset>`],
    '/': [200, page('home')],
    '/snake': [200, page('snake')],
    '/about': [200, page('about')],
    ...over,
  })
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x')
    seen.push({ path: u.pathname, ref: u.searchParams.get('ref'), ua: req.headers['user-agent'], method: req.method })
    const r = routes()[u.pathname]
    if (!r) return res.writeHead(404).end('nope')
    const [status, body, headers = {}] = r
    res.writeHead(status, headers).end(body.replaceAll('BASE', base))
  })
  return {
    seen,
    start: () => new Promise((ok) => server.listen(0, '127.0.0.1', () => ok((base = `http://127.0.0.1:${server.address().port}`)))),
    stop: () => new Promise((ok) => server.close(ok)),
  }
}
const run = async (over, opts = {}) => {
  const s = fakeSite(over)
  const base = await s.start()
  try {
    return { r: await checkLive({ base, pub: PUB, delay: 0, now: Date.parse('2026-12-08T00:00:00Z'), ...opts }), seen: s.seen, base }
  } finally {
    await s.stop()
  }
}

describe('check:live 라이브 관문(#491)', () => {
  it('정상 사이트는 통과 — GET만, 쪽 URL에 ?ref=qa, 일반 봇 UA, /api 요청 0', async () => {
    const { r, seen } = await run()
    expect(r.ok, JSON.stringify(r.gates)).toBe(true)
    expect(r.pages).toBe(3)
    expect(seen.every((x) => x.method === 'GET' && x.ua === USER_AGENT)).toBe(true)
    expect(seen.filter((x) => ['/', '/snake', '/about'].includes(x.path)).every((x) => x.ref === 'qa')).toBe(true)
    expect(seen.some((x) => x.path.startsWith('/api'))).toBe(false)
  })

  it('오답: 404 URL 하나를 목록에 넣으면 FAIL', async () => {
    const { r } = await run({}, { addUrls: ['/no-such-page'] })
    expect(r.ok).toBe(false)
    expect(r.gates.find((g) => g.name.startsWith('쪽 응답 200')).detail).toMatch(/\/no-such-page 응답 404/)
  })

  it('오답: 리다이렉트도 200이 아니라 FAIL', async () => {
    const { r } = await run({ '/snake': [301, '', { location: '/snake/' }] })
    expect(r.ok).toBe(false)
  })

  it('오답: noindex(meta·X-Robots-Tag)·정책 링크 누락·Loading…·coming soon → 각 관문 FAIL', async () => {
    const cases = [
      [{ '/snake': [200, page('x', '<meta name="robots" content="noindex,follow">')] }, 'noindex 0'],
      [{ '/snake': [200, page('x'), { 'x-robots-tag': 'noindex' }] }, 'noindex 0'],
      [{ '/snake': [200, page('x').replace('<a href="/terms">Terms</a>', '')] }, '정책 4쪽 링크'],
      [{ '/snake': [200, page('<p>Loading…</p>')] }, "placeholder('Loading…'·'coming soon'·TODO) 0"],
      [{ '/snake': [200, page('<p>Coming soon</p>')] }, "placeholder('Loading…'·'coming soon'·TODO) 0"],
    ]
    for (const [over, gate] of cases) {
      const { r } = await run(over)
      expect(r.ok, gate).toBe(false)
      expect(r.gates.find((g) => g.name === gate).ok, gate).toBe(false)
    }
  })

  it('오답: ads.txt pub 불일치·robots 전체 차단·lastmod 없음·sitemap 404 → FAIL', async () => {
    expect((await run({ '/ads.txt': [200, 'google.com, pub-999, DIRECT\n'] })).r.gates.find((g) => g.name === 'ads.txt pub 일치').ok).toBe(false)
    expect((await run({ '/robots.txt': [200, 'User-Agent: *\nDisallow: /\n'] })).r.ok).toBe(false)
    const noLm = await run({ '/sitemap-a.xml': [200, '<urlset><url><loc>BASE/snake</loc></url></urlset>'] })
    expect(noLm.r.ok).toBe(false)
    expect((await run({ '/sitemap.xml': [404, ''] })).r.ok).toBe(false)
  })

  it('/api/** URL은 요청하기 전에 throw(sitemap에 섞여도)', async () => {
    await expect(run({}, { addUrls: ['/api/visit'] })).rejects.toThrow(/\/api\/\*\* 요청 금지/)
    expect(() => assertSafeUrl('https://evil.example/x', 'https://quickminigames.site')).toThrow(/다른 origin/)
    expect(() => assertSafeUrl('https://quickminigames.site/api', 'https://quickminigames.site')).toThrow()
    expect(assertSafeUrl('https://quickminigames.site/apiary', 'https://quickminigames.site')).toBe('https://quickminigames.site/apiary')
  })
})

describe('check:live 순수 함수', () => {
  it('기준값: 동시 ≤4 · 7일 · 정책 4쪽', () => {
    expect({ ...LIVE_RULES, policyPaths: [...LIVE_RULES.policyPaths] }).toStrictEqual({ maxConcurrency: 4, streakDays: 7, policyPaths: ['/about', '/privacy', '/terms', '/contact'] })
    expect(USER_AGENT).not.toMatch(/@|https?:/) // 연락처·개인정보 없는 일반 이름
  })
  it('withRef·parseSitemap·robots·ads.txt·pageErrors', () => {
    expect(withRef('https://a.site/x')).toBe('https://a.site/x?ref=qa')
    expect(withRef('https://a.site/x?ref=y')).toBe('https://a.site/x?ref=y')
    expect(parseSitemap('<url><loc>https://a/x</loc><lastmod>2026-12-01</lastmod></url>').urls).toEqual([{ loc: 'https://a/x', lastmod: '2026-12-01' }])
    expect(robotsErrors('User-Agent: GPTBot\nDisallow: /\n\nUser-Agent: *\nAllow: /\n')).toEqual([])
    expect(robotsErrors('User-Agent: *\nAllow: /\nDisallow: /\n')).toHaveLength(1)
    expect(adsTxtError('google.com, pub-1, DIRECT, f08c', 'pub-1')).toBe(null)
    expect(adsTxtError('google.com, pub-1, RESELLER', 'pub-1')).toMatch(/없음/)
    expect(pageErrors({ status: 200, html: page('ok') })).toEqual([])
    expect(pageErrors({ status: 500 })).toEqual(['응답 500'])
  })
  it('pubFromSiteConfig는 실제 siteConfig와 public/ads.txt가 같은 pub', async () => {
    const { readFileSync } = await import('node:fs')
    const pub = pubFromSiteConfig(readFileSync(new URL('../../src/lib/siteConfig.ts', import.meta.url), 'utf8'))
    expect(adsTxtError(readFileSync(new URL('../../public/ads.txt', import.meta.url), 'utf8'), pub)).toBe(null)
  })
})

describe('check:live KST 연속일(D-1206-02 규칙)', () => {
  const s = (createdAt, conclusion = 'success', event = 'schedule') => ({ event, status: 'completed', conclusion, createdAt })
  it('KST 날짜별로 세고, 백업 cron 2회가 같은 날이면 하루', () => {
    const runs = [s('2026-12-07T22:23:00Z'), s('2026-12-08T02:23:00Z'), s('2026-12-06T22:30:00Z'), s('2026-12-05T23:00:00Z')]
    // 12-08 KST: 07:23·11:23 두 run, 12-07 KST, 12-06 KST
    expect(liveStreak(runs, '2026-12-08').streak).toBe(3)
  })
  it('오늘 아직 run이 없으면 어제부터, 빈 날이 있으면 거기서 끊긴다', () => {
    const runs = [s('2026-12-06T22:23:00Z'), s('2026-12-04T22:23:00Z')] // 12-07 KST, 12-05 KST (12-06 빈 날)
    const r = liveStreak(runs, '2026-12-08')
    expect(r.pendingToday).toBe(true)
    expect(r.streak).toBe(1)
    expect(r.brokenReason).toBe('schedule run 없음')
  })
  it('오답: 그날 실패가 하나라도 있으면 그날은 0 / 수동 실행은 빈 날을 메우지 못한다', () => {
    expect(liveStreak([s('2026-12-07T22:23:00Z'), s('2026-12-08T02:23:00Z', 'failure')], '2026-12-08').streak).toBe(0)
    const manual = [s('2026-12-07T22:23:00Z'), s('2026-12-06T23:00:00Z', 'success', 'workflow_dispatch'), s('2026-12-05T22:23:00Z')]
    expect(liveStreak(manual, '2026-12-08').streak).toBe(1)
  })
  it('KST 자정 경계: 15:00Z는 다음 KST 날짜', () => {
    expect(liveStreak([s('2026-12-08T15:00:00Z')], '2026-12-09').pendingToday).toBe(false) // 12-09 00:00 KST
    expect(liveStreak([s('2026-12-08T14:59:00Z')], '2026-12-09').pendingToday).toBe(true) // 12-08 23:59 KST
  })
})

// D-1212-01·#645: check-live는 하루 1회 스모크만 — 예약 1개, 연속일 단계 0(코드 liveStreak·--streak은 남는다). 되켜기는 오너·회의 승인 뒤(SHIFT 10장).
describe('check-live.yml = 하루 1회 스모크(#645)', () => {
  it('cron 1개 · live.mjs 스모크 단계 있음 · --streak 단계 0', async () => {
    const { readFileSync } = await import('node:fs')
    const yml = readFileSync(new URL('../../.github/workflows/check-live.yml', import.meta.url), 'utf8')
    expect(yml.match(/^\s*- cron:/gm)).toHaveLength(1)
    expect(yml).toMatch(/^\s+run: node scripts\/checks\/live\.mjs --summary "\$GITHUB_STEP_SUMMARY"$/m)
    expect(yml.split('\n').filter((l) => /^\s+(- )?run:/.test(l) && l.includes('--streak'))).toEqual([])
  })
})
