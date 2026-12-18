// sitemap 오답 검사(checks/sitemap.mjs)가 '틀렸을 때 실패'하는지 — 12-02 라이브 sitemap(121 URL lastmod 없음)과 같은 입력 포함.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkSitemap, contentDateErrors, lastmodError, uniformLastmodError } from './sitemap.mjs'

const O = 'https://example.test'
const NOW = Date.parse('2026-12-02T03:00:00Z')

const url = (loc, lastmod) => `<url>\n<loc>${loc}</loc>\n${lastmod ? `<lastmod>${lastmod}</lastmod>\n` : ''}</url>`
const urlset = (...urls) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`
const index = (...maps) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${maps
    .map(([f, l]) => `<sitemap>\n<loc>${O}/${f}</loc>\n<lastmod>${l}</lastmod>\n</sitemap>`)
    .join('\n')}\n</sitemapindex>\n`

function out(files) {
  const dir = mkdtempSync(path.join(tmpdir(), 'sitemap-check-'))
  for (const [f, text] of Object.entries(files)) writeFileSync(path.join(dir, f), text)
  return dir
}
const indexable = (...urls) => new Map(urls.map((u) => [u, u]))

const good = () => ({
  'sitemap.xml': index(['sitemap-a.xml', '2026-12-01T00:00:00Z'], ['sitemap-b.xml', '2026-11-20T00:00:00Z']),
  'sitemap-a.xml': urlset(url(O, '2026-12-01T00:00:00Z'), url(`${O}/x`, '2026-10-09T07:14:37Z')),
  'sitemap-b.xml': urlset(url(`${O}/y`, '2026-11-20T00:00:00Z')),
})

describe('sitemap 오답 검사', () => {
  it('올바른 index·하위 sitemap은 통과한다', () => {
    const r = checkSitemap({ outDir: out(good()), origin: O, indexable: indexable(O, `${O}/x`, `${O}/y`), now: NOW })
    expect(r.errors).toEqual([])
    expect(r.urls).toBe(3)
  })

  it('lastmod 없는 URL이 있으면 실패한다(12-02 라이브 상태)', () => {
    const f = good()
    f['sitemap-a.xml'] = urlset(url(O, '2026-12-01T00:00:00Z'), url(`${O}/x`))
    const r = checkSitemap({ outDir: out(f), origin: O, indexable: indexable(O, `${O}/x`, `${O}/y`), now: NOW })
    expect(r.errors).toContain(`sitemap-a.xml ${O}/x: lastmod 없음`)
  })

  it('미래·개설 전·형식 오류 lastmod는 실패한다', () => {
    expect(lastmodError('2026-12-03T00:00:00Z', NOW)).toMatch(/미래/)
    expect(lastmodError('1970-01-01', NOW)).toMatch(/개설/)
    expect(lastmodError('12/01/2026', NOW)).toMatch(/형식/)
    expect(lastmodError('2026-12-02T12:00:00+09:00', NOW)).toBeNull()
  })

  it('sitemap이 index가 아니면(옛 단일 urlset) 실패한다', () => {
    const r = checkSitemap({ outDir: out({ 'sitemap.xml': urlset(url(O, '2026-12-01')) }), origin: O, indexable: indexable(O), now: NOW })
    expect(r.errors).toEqual(['sitemap.xml이 sitemap index가 아님'])
  })

  it('색인 대상이 빠지거나 noindex 쪽이 들어가면 실패하고 개수를 비교한다', () => {
    const r = checkSitemap({ outDir: out(good()), origin: O, indexable: indexable(O, `${O}/x`, `${O}/z`), now: NOW })
    expect(r.errors).toContain(`sitemap-b.xml ${O}/y: 색인 대상 HTML이 아님(noindex이거나 없는 쪽)`)
    expect(r.errors).toContain(`sitemap에 빠진 색인 대상 ${O}/z`)
  })

  it('canonical이 loc와 다르면 실패한다(홈 끝 슬래시는 같은 것으로 본다)', () => {
    const idx = indexable(O, `${O}/x`, `${O}/y`)
    idx.set(O, `${O}/`)
    idx.set(`${O}/x`, `${O}/x/`)
    const r = checkSitemap({ outDir: out(good()), origin: O, indexable: idx, now: NOW })
    expect(r.errors).toEqual([`sitemap-a.xml ${O}/x: canonical ${O}/x/ ≠ loc`])
  })

  it('loc 중복·하위 파일 없음·index lastmod가 하위 최신과 다르면 실패한다', () => {
    const f = good()
    f['sitemap.xml'] = index(['sitemap-a.xml', '2026-11-01T00:00:00Z'], ['sitemap-b.xml', '2026-11-20T00:00:00Z'], ['sitemap-c.xml', '2026-11-20T00:00:00Z'])
    f['sitemap-b.xml'] = urlset(url(`${O}/y`, '2026-11-20T00:00:00Z'), url(`${O}/x`, '2026-11-20T00:00:00Z'))
    const r = checkSitemap({ outDir: out(f), origin: O, indexable: indexable(O, `${O}/x`, `${O}/y`), now: NOW })
    expect(r.errors).toContain('index sitemap-a.xml: lastmod 2026-11-01T00:00:00Z ≠ 하위 최신 2026-12-01T00:00:00Z')
    expect(r.errors).toContain(`sitemap-b.xml ${O}/x: loc 중복`)
    expect(r.errors).toContain('index: 하위 sitemap sitemap-c.xml 파일 없음')
  })

  it('URL별 lastmod를 돌려준다(공략 쪽 날짜 대조용)', () => {
    const r = checkSitemap({ outDir: out(good()), origin: O, indexable: indexable(O, `${O}/x`, `${O}/y`), now: NOW })
    expect(r.lastmods.get(`${O}/x`)).toBe('2026-10-09T07:14:37Z')
    expect(r.lastmods.size).toBe(3)
  })

  // 카드 809: 12-18 라이브 /guides/tetris — 화면·dateModified 2026-10-09, sitemap lastmod 2026-12-17T11:27:09Z
  const T = `${O}/guides/tetris`
  const at = (lastmod) => new Map([[T, lastmod]])
  const page = (p) => new Map([[T, { published: '2026-10-09', ...p }]])

  it('공략 쪽 화면 날짜·JSON-LD dateModified가 sitemap lastmod(날짜 부분)와 다르면 실패한다', () => {
    const lm = at('2026-12-17T11:27:09Z')
    expect(contentDateErrors(page({ shown: '2026-12-17', modified: '2026-12-17' }), lm)).toEqual([])
    expect(contentDateErrors(page({ shown: '2026-10-09', modified: '2026-10-09' }), lm)).toEqual([
      `${T}: JSON-LD dateModified 2026-10-09 ≠ sitemap lastmod 2026-12-17`,
      `${T}: 화면 날짜 2026-10-09 ≠ sitemap lastmod 2026-12-17`,
    ])
    expect(contentDateErrors(page({ modified: '2026-12-17' }), lm)).toEqual([`${T}: 화면 날짜 없음 ≠ sitemap lastmod 2026-12-17`])
    expect(contentDateErrors(page({ published: undefined, shown: '2026-12-17', modified: '2026-12-17' }), lm)).toEqual([`${T}: JSON-LD datePublished 없음`])
  })

  it('lastmod 날(UTC)이 발행일보다 이르면 고친 날은 발행일이다 — 한국 오전 머지, 고친 날 < 발행일 금지', () => {
    const lm = at('2026-12-18T23:30:00Z') // 한국 12-19 08:30
    const fresh = (p) => page({ published: '2026-12-19', shownPublished: '2026-12-19', ...p })
    expect(contentDateErrors(fresh({ shown: '2026-12-19', modified: '2026-12-19' }), lm)).toEqual([])
    expect(contentDateErrors(fresh({ shown: '2026-12-18', modified: '2026-12-18' }), lm)).toEqual([
      `${T}: JSON-LD dateModified 2026-12-18 ≠ 발행일 2026-12-19(lastmod 2026-12-18이 더 이름)`,
      `${T}: 화면 날짜 2026-12-18 ≠ 발행일 2026-12-19(lastmod 2026-12-18이 더 이름)`,
    ])
  })

  it('기사 화면 Published가 JSON-LD datePublished와 다르면 실패한다', () => {
    const p = page({ shown: '2026-12-17', shownPublished: '2026-10-10', modified: '2026-12-17' })
    expect(contentDateErrors(p, at('2026-12-17T11:27:09Z'))).toEqual([`${T}: 화면 Published 2026-10-10 ≠ JSON-LD datePublished 2026-10-09`])
  })

  it('모든 lastmod가 한 값이면(빌드 날짜로 덮음) 실패한다', () => {
    expect(uniformLastmodError(['2026-12-02', '2026-12-02', '2026-12-02'])).toMatch(/빌드 날짜/)
    expect(uniformLastmodError(['2026-12-02', '2026-12-01'])).toBeNull()
  })
})
