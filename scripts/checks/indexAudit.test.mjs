// 색인·미리보기 점검(#575) 오답 검사: noindex 쪽·canonical 다른 쪽·깨진 JSON-LD·sitemap 밖 404(--add-url)·og:image 깨짐·
// alt 같은 문구 늘어남 → 각각 기준선 대비 경고. 정상이면 경고 0. 경고 모드라 throw는 /api·다른 호스트 요청뿐.
import http from 'node:http'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { USER_AGENT } from './live.mjs'
import { BASELINE_PATH, METRICS, analyzePage, assertSameHost, auditIndex, compareBaseline, coverSlugsFrom, decode, formatLine, normUrl, summarize, summaryLine } from './index-audit.mjs'

const head = (p, { title = `T ${p}`, desc = 'short desc', alt = `alt ${p}`, ld = '{"@context":"https://schema.org","@type":"VideoGame","name":"x","image":"BASE/og.png"}', canonical } = {}) =>
  [
    `<title>${title}</title>`,
    `<meta name="description" content="${desc}"/>`,
    `<link rel="canonical" href="BASE${canonical ?? p}"/>`,
    `<meta property="og:title" content="${title}"/>`,
    `<meta property="og:description" content="${desc}"/>`,
    `<meta property="og:url" content="BASE${p}"/>`,
    `<meta property="og:image" content="BASE${p === '/' ? '' : p}/opengraph-image?abc"/>`,
    `<meta property="og:image:alt" content="${alt}"/>`,
    ld == null ? '' : `<script type="application/ld+json">${ld}</script>`,
  ].join('')
const page = (p, o) => `<html><head>${head(p, o)}</head><body>${p}</body></html>`
const PATHS = ['/', '/snake', '/2048']
const PNG = 'x'.repeat(2048)

function fakeSite(over = {}) {
  const seen = []
  let base = ''
  const routes = () => ({
    '/sitemap.xml': [200, `<sitemapindex><sitemap><loc>${base}/sitemap-a.xml</loc></sitemap></sitemapindex>`],
    '/sitemap-a.xml': [200, `<urlset>${PATHS.map((p) => `<url><loc>${base}${p === '/' ? '' : p}</loc></url>`).join('')}</urlset>`],
    ...Object.fromEntries(PATHS.map((p) => [p, [200, page(p)]])),
    ...Object.fromEntries(PATHS.map((p) => [`${p === '/' ? '' : p}/opengraph-image`, [200, PNG, { 'content-type': 'image/png' }]])),
    '/snake/': [307, '', { location: '/snake' }],
    '/index.html': [307, '', { location: '/' }],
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

// 정상 사이트에서 잰 기준선 — 오답은 이것보다 나빠져야 경고가 난다
let CLEAN
const run = async (over, opts = {}) => {
  const s = fakeSite(over)
  const base = await s.start()
  try {
    return { r: await auditIndex({ base, delay: 0, baseline: CLEAN, coverSlugs: ['snake'], now: Date.parse('2026-12-09T00:00:00Z'), ...opts }), seen: s.seen }
  } finally {
    await s.stop()
  }
}

describe('색인 점검(#575) — 가짜 사이트', () => {
  it('정상: 경고 0 · GET만 · 쪽 URL에 ?ref=qa · 일반 봇 UA · /api 0 · og:image 바이트·표지 구분', async () => {
    const { r, seen } = await run({}, { baseline: null })
    CLEAN = { at: 'test', metrics: r.metrics, hosts: r.hosts }
    expect(r.pages).toBe(3)
    expect(r.metrics).toMatchObject({ non200: 0, noindex: 0, canonicalMismatch: 0, jsonldParseFail: 0, jsonldNoImage: 0, ogMissing: 0, ogImageBad: 0, ogAltDupMax: 0 })
    expect(r.hosts).toEqual({ trailingSlash: 307, indexHtml: 307 }) // http 변형은 https 대상에서만
    expect(r.ogImages).toMatchObject({ cover: 1, generic: 2, avgKB: 2 })
    expect(seen.every((x) => x.method === 'GET' && x.ua === USER_AGENT)).toBe(true)
    expect(seen.filter((x) => PATHS.includes(x.path)).every((x) => x.ref === 'qa')).toBe(true)
    expect(seen.some((x) => x.path.startsWith('/api'))).toBe(false)
    const again = await run()
    expect(again.r.warnings).toEqual([])
    expect(summaryLine(again.r)).toBe('색인 점검: 200 3/3 · noindex 0 · canonical 불일치 0 · JSON-LD 실패 0 · 경고 0')
  })

  it('오답: noindex 쪽(meta·X-Robots-Tag) → noindex 경고', async () => {
    for (const over of [
      { '/snake': [200, page('/snake').replace('<title>', '<meta name="robots" content="noindex,follow"><title>')] },
      { '/snake': [200, page('/snake'), { 'x-robots-tag': 'noindex' }] },
    ]) {
      const { r } = await run(over)
      expect(r.metrics.noindex).toBe(1)
      expect(r.warnings).toContain('noindex 0→1')
      expect(summaryLine(r)).toMatch(/noindex 1 .* 경고 1$/)
    }
  })

  it('오답: canonical이 다른 쪽 → canonical 불일치 경고', async () => {
    const { r } = await run({ '/snake': [200, page('/snake', { canonical: '/2048' })] })
    expect(r.metrics.canonicalMismatch).toBe(1)
    expect(r.warnings).toContain('canonical 불일치 0→1')
  })

  it('오답: 깨진 JSON-LD → 파싱 실패 경고', async () => {
    const { r } = await run({ '/snake': [200, page('/snake', { ld: '{"@type":"VideoGame",' })] })
    expect(r.metrics.jsonldParseFail).toBe(1)
    expect(r.warnings).toContain('JSON-LD 파싱 실패 0→1')
  })

  it('오답: sitemap에 없는 URL --add-url → 404 잡힘(200 아님 경고)', async () => {
    const { r } = await run({}, { addUrls: ['/no-such-page'] })
    expect(r.pages).toBe(4)
    expect(r.rows.find((x) => x.url === '/no-such-page').status).toBe(404)
    expect(r.warnings).toContain('200 아님 0→1')
    expect(summaryLine(r)).toMatch(/^색인 점검: 200 3\/4/)
  })

  it('오답: og:image 404·og 필드 누락·alt 같은 문구·image 빠진 JSON-LD·긴 desc·호스트 변형 상태 변화 → 각각 경고', async () => {
    const cases = [
      [{ '/snake/opengraph-image': [404, ''] }, 'og:image 200 아님·0바이트 0→1'],
      [{ '/snake': [200, page('/snake').replace(/<meta property="og:image:alt"[^>]*>/, '')] }, 'og 필드 누락 0→1'],
      [{ '/snake': [200, page('/snake', { alt: 'same' })], '/2048': [200, page('/2048', { alt: 'same' })] }, 'og:image:alt 같은 문구 최대 무리 0→2'],
      [{ '/snake': [200, page('/snake', { ld: '{"@type":"VideoGame","name":"x"}' })] }, 'JSON-LD image 없음 0→1'],
      [{ '/snake': [200, page('/snake', { desc: 'd'.repeat(161) })] }, 'description >160자 0→1'],
      [{ '/snake': [200, page('/snake', { title: 't'.repeat(61) })] }, 'title >60자 0→1'],
      [{ '/snake/': [200, page('/snake')] }, '호스트 변형 trailingSlash 307→200'],
    ]
    for (const [over, w] of cases) expect((await run(over)).r.warnings, w).toContain(w)
  })

  it('경고 모드: 사이트 전체 404여도 throw 없이 경고만 · /api·다른 호스트는 요청 전에 throw', async () => {
    const { r } = await run({ '/sitemap.xml': [404, ''] })
    expect(r.warnings[0]).toMatch(/sitemap\.xml 응답 404/)
    await expect(run({}, { addUrls: ['/api/visit'] })).rejects.toThrow(/\/api\/\*\* 요청 금지/)
    expect(() => assertSameHost('https://evil.example/x', 'https://quickminigames.site')).toThrow(/다른 호스트/)
    expect(assertSameHost('http://quickminigames.site/snake', 'https://quickminigames.site')).toBe('http://quickminigames.site/snake')
  })
})

describe('색인 점검 순수 함수', () => {
  it('기준선보다 좋아지면 개선, 나빠지면 경고, 같으면 둘 다 없음', () => {
    const base = { metrics: { descOver160: 104, ogAltDupMax: 116 }, hosts: { http: 200 } }
    const cur = (m, h = { http: 200 }) => ({ metrics: { ...Object.fromEntries(METRICS.map(([k]) => [k, 0])), descOver160: 104, ogAltDupMax: 116, ...m }, hosts: h })
    expect(compareBaseline(cur({}), base)).toEqual({ warnings: [], improved: [] })
    expect(compareBaseline(cur({ descOver160: 105 }), base).warnings).toEqual(['description >160자 104→105'])
    expect(compareBaseline(cur({ ogAltDupMax: 0 }), base).improved).toEqual(['og:image:alt 같은 문구 최대 무리 116→0'])
    expect(compareBaseline(cur({}, { http: 301 }), base).warnings).toEqual(['호스트 변형 http 200→301'])
  })
  it('엔티티 해제 뒤 길이 · canonical 정규화 · alt 무리 · COVER_SLUGS 읽기', () => {
    expect(decode('Don&#x27;t &amp; &#39;x&#39;')).toBe("Don't & 'x'")
    expect(analyzePage({ loc: 'https://a.site/q', status: 200, html: '<title>Don&#x27;t</title>' }).titleLen).toBe(5)
    expect(normUrl('https://a.site/?ref=qa')).toBe('https://a.site')
    expect(normUrl('https://a.site/x/')).not.toBe(normUrl('https://a.site/x'))
    const row = (alt) => ({ status: 200, og: { 'og:image:alt': alt }, jsonld: { blocks: 1, parseFail: 0, image: true }, ogMissing: [], canonicalOk: true })
    expect(summarize([row('a'), row('a'), row('b')]).metrics.ogAltDupMax).toBe(2)
    expect(summarize([row('a'), row('b')]).metrics.ogAltDupMax).toBe(0)
    expect(coverSlugsFrom("export const COVER_SLUGS = ['a', 'b-c'] as const")).toEqual(['a', 'b-c'])
    const real = coverSlugsFrom(readFileSync(new URL('../../src/lib/og/gardenCard.tsx', import.meta.url), 'utf8'))
    expect(real).toContain('snake')
  })
  it('기준선 파일: 12-09 회의 결함 4종 0 · 알려진 빈 곳 기록 · 지표 키 전부', () => {
    const b = JSON.parse(readFileSync(BASELINE_PATH, 'utf8'))
    expect(Object.keys(b.metrics).sort()).toEqual(METRICS.map(([k]) => k).sort())
    expect(b.metrics).toMatchObject({ non200: 0, noindex: 0, canonicalMismatch: 0, jsonldParseFail: 0 })
    expect(b.metrics.jsonldNoImage).toBe(b.pages)
    expect(b.hosts.http).toBe(200)
    expect(formatLine({ ...b, warnings: ['x 0→1'], baselineAt: b.at, metrics: b.metrics })).toMatch(/색인 점검: 200 153\/153 .* 경고 1/)
  })
})
