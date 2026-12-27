// #574 크롤·유입(존, 7일) 집계(scripts/metrics-crawl.mjs) 오답 검사.
// 오답 검사: Googlebot UA라도 ASN≠15169면 판정에서 빠짐 · 고유 게임 경로 14→'크롤 부족', 15→'부분', 57→'부분', 58→'크롤 단계 통과'
// · Googlebot UA 행이 사람 referrer 표에 안 섞임 · 권한 오류면 '측정 없음(권한 · 코드)' 1줄이고 토큰 값 0.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  GAME_TOTAL,
  aggregateBots,
  classifyUA,
  crawlSection,
  crawlVerdict,
  edgeBlock,
  flattenGroups,
  formatCrawl,
  gameSlug,
  isHtmlPath,
  isSitemapPath,
  isVerifiedGooglebot,
  planWindow,
  referrerLanding,
  registrySlugs,
} from './metrics-crawl.mjs'

const REGISTRY = readFileSync(new URL('../src/lib/games/registry.ts', import.meta.url), 'utf8')
const SLUGS = registrySlugs(REGISTRY)
const SLUG_LIST = [...SLUGS]

const UA = {
  googlebot: 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.204 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  googlebotDesktop: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  adsense: 'Mediapartners-Google',
  adsbot: 'AdsBot-Google (+http://www.google.com/adsbot.html)',
  other: 'Mozilla/5.0 (compatible; GoogleOther)',
  inspection: 'Mozilla/5.0 (compatible; Google-InspectionTool/1.0;)',
  bing: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0.1938.76 Safari/537.36',
  gpt: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot',
  claude: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)',
  chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
}
const row = (o) => ({ date: '2026-12-10', ua: UA.googlebot, asn: '15169', path: '/snake', status: 200, n: 1, ...o })
/** Googlebot(검증)이 slug k개를 200으로 받은 행. */
const crawled = (k, extra = {}) => SLUG_LIST.slice(0, k).map((s) => row({ path: `/${s}`, ...extra }))

describe('registry', () => {
  it('분모 136 = registry slug 수(#655 Sunflower Drop·#680 Moss Isle·Halve It·True Hue·Dead Level·Tile Bloom·Nectar Pour·Petal Stack·Meadow Peaks·Nonogram Bloom·Vine Link·Honeycomb Hexa·Dewdrop Pop·Bloom Cascade·Botanical Mahjong·Meadow FreeCell·Spider Bloom·Meadow Sudoku·Clover Klondike·Meadow 2048 포함)', () => {
    expect(SLUGS.size).toBe(GAME_TOTAL)
    expect(SLUGS.has('fence-garden')).toBe(true)
    expect(SLUGS.has('sunflower-drop')).toBe(true)
    expect(SLUGS.has('moss-isle')).toBe(true)
    expect(SLUGS.has('halve-it')).toBe(true)
    expect(SLUGS.has('true-hue')).toBe(true)
    expect(SLUGS.has('dead-level')).toBe(true)
    expect(SLUGS.has('tile-bloom')).toBe(true)
    expect(SLUGS.has('nectar-pour')).toBe(true)
    expect(SLUGS.has('petal-stack')).toBe(true)
    expect(SLUGS.has('meadow-peaks')).toBe(true)
    expect(SLUGS.has('nonogram-bloom')).toBe(true)
    expect(SLUGS.has('vine-link')).toBe(true)
    expect(SLUGS.has('honeycomb-hexa')).toBe(true)
    expect(SLUGS.has('dewdrop-pop')).toBe(true)
    expect(SLUGS.has('bloom-cascade')).toBe(true)
    expect(SLUGS.has('botanical-mahjong')).toBe(true)
    expect(SLUGS.has('meadow-freecell')).toBe(true)
    expect(SLUGS.has('spider-bloom')).toBe(true)
    expect(SLUGS.has('meadow-sudoku')).toBe(true)
    expect(SLUGS.has('clover-klondike')).toBe(true)
    expect(SLUGS.has('meadow-2048')).toBe(true)
  })
})

describe('classifyUA — UA∧ASN·Google 계열 분리', () => {
  it('Googlebot은 UA와 ASN 15169가 함께 맞아야 검증', () => {
    expect(classifyUA(UA.googlebot, '15169')).toEqual({ kind: 'Googlebot' })
    expect(classifyUA(UA.googlebotDesktop, 15169)).toEqual({ kind: 'Googlebot' })
    expect(classifyUA(UA.googlebot, '16509')).toEqual({ kind: 'Googlebot 사칭 의심' })
    expect(classifyUA(UA.googlebot, '')).toEqual({ kind: 'Googlebot 사칭 의심' })
    expect(isVerifiedGooglebot(UA.googlebot, '15169')).toBe(true)
    expect(isVerifiedGooglebot(UA.googlebot, '8075')).toBe(false)
    // ASN만 맞고 UA가 사람 브라우저면 Googlebot 아님(Google 사무실·클라우드 사람).
    expect(isVerifiedGooglebot(UA.chrome, '15169')).toBe(false)
  })
  it('Google 계열 UA를 나눠 센다(Googlebot으로 합치지 않음)', () => {
    expect(classifyUA(UA.adsense, '15169').kind).toBe('Mediapartners')
    expect(classifyUA(UA.adsbot, '15169').kind).toBe('AdsBot')
    expect(classifyUA(UA.other, '15169').kind).toBe('GoogleOther')
    expect(classifyUA(UA.inspection, '15169').kind).toBe('InspectionTool')
  })
  it('Bingbot·AI 봇·사람', () => {
    expect(classifyUA(UA.bing, '8075').kind).toBe('Bingbot')
    expect(classifyUA(UA.gpt, '8075')).toEqual({ kind: 'AI 봇', ai: 'GPTBot' })
    expect(classifyUA(UA.claude, '16509')).toEqual({ kind: 'AI 봇', ai: 'ClaudeBot' })
    expect(classifyUA(UA.chrome, '4766')).toBeNull()
    expect(classifyUA('', '15169')).toBeNull()
  })
})

describe('경로', () => {
  it('게임 경로 = /<registry slug>, 끝 슬래시·쿼리 무시, 가이드·자산 제외', () => {
    expect(gameSlug('/snake', SLUGS)).toBe('snake')
    expect(gameSlug('/snake/', SLUGS)).toBe('snake')
    expect(gameSlug('/snake?ref=qa', SLUGS)).toBe('snake')
    expect(gameSlug('/guides/snake', SLUGS)).toBeNull()
    expect(gameSlug('/not-a-game', SLUGS)).toBeNull()
    expect(isHtmlPath('/snake')).toBe(true)
    expect(isHtmlPath('/_next/static/x.js')).toBe(false)
    expect(isHtmlPath('/robots.txt')).toBe(false)
    expect(isSitemapPath('/sitemap-games.xml')).toBe(true)
    expect(isSitemapPath('/sitemap.xml')).toBe(true)
    expect(isSitemapPath('/guides/sitemap.xml')).toBe(false)
  })
})

describe('판정 문턱(사전 등록 D-1210-02)', () => {
  it.each([
    [0, '크롤 부족'],
    [14, '크롤 부족'],
    [15, '부분'],
    [57, '부분'],
    [58, '크롤 단계 통과'],
    [136, '크롤 단계 통과'],
  ])('고유 게임 경로 %i → %s', (n, v) => {
    expect(crawlVerdict(n)).toBe(v)
  })

  it.each([
    [14, '크롤 부족'],
    [15, '부분'],
    [57, '부분'],
    [58, '크롤 단계 통과'],
  ])('집계 경유: 검증 Googlebot이 %i개 게임을 받음 → %s', (k, v) => {
    // 같은 경로 반복·끝 슬래시는 1개로 센다.
    const rows = [...crawled(k), ...crawled(k, { n: 3 }), ...crawled(k).map((r) => ({ ...r, path: `${r.path}/` }))]
    const agg = aggregateBots(rows, SLUGS)
    expect(agg.googlebot.gamePaths.size).toBe(k)
    expect(crawlVerdict(agg.googlebot.gamePaths.size)).toBe(v)
  })

  it('사칭(ASN≠15169)·404·Google 다른 봇·가이드 경로는 고유 게임 경로에 안 들어간다', () => {
    const rows = [
      ...crawled(14),
      ...SLUG_LIST.slice(14, 40).map((s) => row({ path: `/${s}`, asn: '16509' })),
      ...SLUG_LIST.slice(40, 60).map((s) => row({ path: `/${s}`, status: 404 })),
      ...SLUG_LIST.slice(60, 80).map((s) => row({ path: `/${s}`, ua: UA.adsense })),
      ...SLUG_LIST.slice(80, 100).map((s) => row({ path: `/guides/${s}` })),
      row({ path: `/${SLUG_LIST[0]}`, status: 304 }),
    ]
    const agg = aggregateBots(rows, SLUGS)
    expect(agg.googlebot.gamePaths.size).toBe(14)
    expect(crawlVerdict(agg.googlebot.gamePaths.size)).toBe('크롤 부족')
    expect(agg.days.get('2026-12-10').get('Googlebot 사칭 의심')).toBe(26)
    expect(agg.days.get('2026-12-10').get('Mediapartners')).toBe(20)
  })
})

describe('응답 코드·robots·sitemap', () => {
  it('비200·304 >5%만 엣지 차단 가설(정확히 5%는 아님)', () => {
    expect(edgeBlock(new Map([[200, 90], [304, 5], [403, 5]])).blocked).toBe(false)
    expect(edgeBlock(new Map([[200, 94], [403, 6]])).blocked).toBe(true)
    expect(edgeBlock(new Map()).blocked).toBe(false)
  })
  it('Googlebot 응답 코드 분포와 robots·sitemap 요청 수', () => {
    const agg = aggregateBots(
      [row({ status: 200, n: 7 }), row({ status: 403, n: 2 }), row({ path: '/robots.txt', n: 3 }), row({ path: '/sitemap-games.xml', n: 4 }),
        row({ ua: UA.bing, asn: '8075', path: '/robots.txt', n: 5 })],
      SLUGS,
    )
    expect(Object.fromEntries(agg.googlebot.status)).toEqual({ 200: 14, 403: 2 })
    expect(agg.googlebot.robots).toBe(3)
    expect(agg.googlebot.sitemap).toBe(4)
    expect(agg.robots.get('Bingbot')).toBe(5)
  })
})

describe('사람 referrer × 착지 표', () => {
  it('Googlebot·Bingbot·일반 봇 UA 행은 사람 표에 안 섞인다', () => {
    const rows = [
      { ref: 'www.google.com', path: '/snake', ua: UA.googlebot, n: 50 },
      { ref: 'www.bing.com', path: '/2048', ua: UA.bing, n: 40 },
      { ref: 'www.google.com', path: '/tetris', ua: 'python-requests/2.31', n: 30 },
      { ref: 'www.google.com', path: '/sudoku', ua: UA.chrome, n: 2 },
      { ref: 'www.google.co.kr', path: '/sudoku/', ua: UA.chrome, n: 1 },
      { ref: 'bsky.app', path: '/', ua: UA.chrome, n: 1 },
      { ref: 'news.ycombinator.com', path: '/', ua: UA.chrome, n: 9 },
      { ref: 'www.google.com', path: '/_next/static/a.js', ua: UA.chrome, n: 9 },
    ]
    expect(referrerLanding(rows)).toEqual([
      { host: 'www.google.com', path: '/sudoku', n: 2 },
      { host: 'bsky.app', path: '/', n: 1 },
      { host: 'www.google.co.kr', path: '/sudoku', n: 1 },
    ])
  })
})

describe('빈 데이터·보존 창', () => {
  it('행 0이면 0/136 크롤 부족, 표는 비어도 절은 나온다', () => {
    const plan = planWindow({ enabled: true, notOlderThan: 2_678_400, maxDuration: 86_400, maxPageSize: 10_000 }, Date.UTC(2026, 11, 12, 11, 15))
    const md = formatCrawl({ agg: aggregateBots([], SLUGS), refs: [], refNote: '', plan, capped: false })
    expect(md).toContain('0/136 → **크롤 부족**')
    expect(md).toContain('행 0')
    expect(md).toContain('Googlebot 응답 코드(0건): 없음 · 비200·304 —')
    expect(md).not.toContain('엣지 차단 가설')
  })
  it('보존 31일·1일 폭이면 7개 1일 조각, 보존 3일이면 보존 3일 표기·3조각', () => {
    const now = Date.UTC(2026, 11, 12, 11, 15)
    const p7 = planWindow({ enabled: true, notOlderThan: 2_678_400, maxDuration: 259_200, maxPageSize: 10_000 }, now)
    expect(p7.days).toBe(7)
    expect(p7.chunks).toHaveLength(7)
    expect(p7.retentionNote).toBe('')
    expect(p7.chunks.at(-1)[1]).toBe('2026-12-12T11:15:00Z')
    const p3 = planWindow({ enabled: true, notOlderThan: 259_200, maxDuration: 86_400, maxPageSize: 5000 }, now)
    expect(p3.days).toBe(3)
    expect(p3.retentionNote).toBe('보존 3일')
    expect(p3.chunks).toHaveLength(3)
    expect(p3.limit).toBe(5000)
  })
  it('availableFields에 없는 필드를 알려 준다(형식: 이름·접두 경로 둘 다)', () => {
    const p = planWindow({ availableFields: ['date', 'dimensions_userAgent', 'clientRequestPath'] }, 0, ['userAgent', 'clientAsn', 'date'])
    expect(p.missing).toEqual(['clientAsn'])
    expect(planWindow({}, 0, ['clientAsn']).missing).toEqual([])
  })
})

// ---------- crawlSection(가짜 fetch) ----------
const TOKEN = 'tok-SECRET-should-never-print'
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body })
const zones = res(200, { success: true, errors: [], result: [{ id: 'zone123' }] })
const settings = (s) => res(200, { data: { viewer: { zones: [{ settings: { httpRequestsAdaptiveGroups: s } }] } } })
const groups = (g) => res(200, { data: { viewer: { zones: [{ httpRequestsAdaptiveGroups: g }] } } })

function fakeFetch(handlers) {
  const calls = []
  const fn = async (url, init) => {
    calls.push({ url, body: init?.body ? JSON.parse(init.body).query : '' })
    const h = handlers.shift()
    return typeof h === 'function' ? h(url, init) : h
  }
  fn.calls = calls
  return fn
}
const NOW = Date.UTC(2026, 11, 12, 11, 15)
const oneLine = (s) => s.trim().split('\n').length === 1

describe('crawlSection — 실패는 1줄, 시크릿 0', () => {
  it('토큰 없음', async () => {
    const out = await crawlSection({ token: '', zone: 'quickminigames.site', now: NOW, fetchImpl: fakeFetch([]) })
    expect(oneLine(out)).toBe(true)
    expect(out).toContain('측정 없음(자격 증명 · CF_API_TOKEN 없음)')
  })
  it('HTTP 403 → 측정 없음(권한 · HTTP 403) 1줄, 오류 본문·토큰 미출력', async () => {
    const f = fakeFetch([res(403, { success: false, errors: [{ code: 10000, message: `Authentication error ${TOKEN}` }] })])
    const out = await crawlSection({ token: TOKEN, zone: 'quickminigames.site', now: NOW, fetchImpl: f, registryText: REGISTRY })
    expect(oneLine(out)).toBe(true)
    expect(out.trim()).toBe('크롤·유입(존, 7일, #574): 측정 없음(권한 · HTTP 403)')
    expect(out).not.toContain(TOKEN)
  })
  it('GraphQL authz(HTTP 200 + errors) → 권한 1줄', async () => {
    const f = fakeFetch([zones, res(200, { data: null, errors: [{ message: `not authorized ${TOKEN}`, extensions: { code: 'authz' } }] })])
    const out = await crawlSection({ token: TOKEN, zone: 'quickminigames.site', now: NOW, fetchImpl: f, registryText: REGISTRY })
    expect(out.trim()).toBe('크롤·유입(존, 7일, #574): 측정 없음(권한 · GraphQL authz)')
    expect(out).not.toContain(TOKEN)
  })
  it('네트워크 예외도 throw하지 않고 1줄', async () => {
    const f = fakeFetch([() => Promise.reject(new Error(`boom ${TOKEN}`))])
    const out = await crawlSection({ token: TOKEN, zone: 'quickminigames.site', now: NOW, fetchImpl: f, registryText: REGISTRY })
    expect(out.trim()).toBe('크롤·유입(존, 7일, #574): 측정 없음(오류 · fetch)')
  })
  it('settings 비활성 → 플랜 1줄', async () => {
    const f = fakeFetch([zones, settings({ enabled: false })])
    const out = await crawlSection({ token: TOKEN, zone: 'quickminigames.site', now: NOW, fetchImpl: f, registryText: REGISTRY })
    expect(out.trim()).toBe('크롤·유입(존, 7일, #574): 측정 없음(플랜 · httpRequestsAdaptiveGroups 비활성)')
  })
  it('정상: settings 첫 쿼리 → 보존 3일이면 3조각, 사람 표 실패는 그 표만 측정 없음', async () => {
    const day = [
      { count: 4, dimensions: { date: '2026-12-11', userAgent: UA.googlebot, clientAsn: '15169', clientRequestPath: '/snake', edgeResponseStatus: 200 } },
      { count: 2, dimensions: { date: '2026-12-11', userAgent: UA.googlebot, clientAsn: '16509', clientRequestPath: '/2048', edgeResponseStatus: 200 } },
      { count: 1, dimensions: { date: '2026-12-11', userAgent: UA.adsense, clientAsn: '15169', clientRequestPath: '/tetris', edgeResponseStatus: 200 } },
    ]
    const f = fakeFetch([
      zones,
      settings({ enabled: true, notOlderThan: 259_200, maxDuration: 86_400, maxPageSize: 10_000, availableFields: [] }),
      groups(day), groups([]), groups([]),
      res(400, { errors: [{ extensions: { code: 'unknownField' } }] }),
    ])
    const out = await crawlSection({ token: TOKEN, zone: 'quickminigames.site', now: NOW, fetchImpl: f, registryText: REGISTRY })
    expect(f.calls[1].body).toContain('settings { httpRequestsAdaptiveGroups { enabled notOlderThan')
    expect(f.calls.slice(2, 5).every((c) => c.body.includes('userAgent_like'))).toBe(true)
    expect(out).toContain('보존 3일')
    expect(out).toContain('1/136 → **크롤 부족** (보존 3일 기준)')
    expect(out).toContain('| 2026-12-11 | 4 | 1 | 0 | 0 | 0 | 0 | 2 | 0 | 0 |')
    expect(out).toContain('측정 없음(오류 · HTTP 400)')
    expect(out).not.toContain(TOKEN)
    expect(f.calls.every((c) => !c.body.includes(TOKEN))).toBe(true)
  })
  it('flattenGroups: 숫자 ASN도 문자열로', () => {
    expect(flattenGroups([{ count: 1, dimensions: { clientAsn: 15169 } }])[0].asn).toBe('15169')
  })
})
