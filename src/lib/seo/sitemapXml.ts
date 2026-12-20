import { siteConfig } from '@/lib/siteConfig'
import { resolveLastmods, type ResolvedEntry } from './gitLastmod'
import { SITEMAP_FILES, sitemapEntries, type SitemapGroup } from './sitemapEntries'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&apos;').replace(/"/g, '&quot;')
const HEAD = '<?xml version="1.0" encoding="UTF-8"?>'
const NS = 'http://www.sitemaps.org/schemas/sitemap/0.9'

export function urlsetXml(entries: Array<Pick<ResolvedEntry, 'url' | 'lastmod' | 'changeFrequency' | 'priority'>>): string {
  const urls = entries.map(
    (e) =>
      `<url>\n<loc>${esc(e.url)}</loc>\n<lastmod>${e.lastmod}</lastmod>\n<changefreq>${e.changeFrequency}</changefreq>\n<priority>${e.priority}</priority>\n</url>`,
  )
  return `${HEAD}\n<urlset xmlns="${NS}">\n${urls.join('\n')}\n</urlset>\n`
}

export function sitemapIndexXml(items: Array<{ url: string; lastmod: string }>): string {
  const maps = items.map((s) => `<sitemap>\n<loc>${esc(s.url)}</loc>\n<lastmod>${s.lastmod}</lastmod>\n</sitemap>`)
  return `${HEAD}\n<sitemapindex xmlns="${NS}">\n${maps.join('\n')}\n</sitemapindex>\n`
}

/** 하위 사이트맵의 lastmod = 그 안 URL lastmod 중 가장 최근(W3C UTC 문자열은 사전순 = 시간순). */
export function newest(entries: Array<{ lastmod: string }>): string {
  return entries.reduce((a, e) => (e.lastmod > a ? e.lastmod : a), '')
}

let cache: ResolvedEntry[] | undefined
/** 빌드 한 번에 git 이력을 한 번만 읽는다(라우트 4개가 같은 결과를 쓴다). */
export function resolvedEntries(): ResolvedEntry[] {
  cache ??= resolveLastmods(sitemapEntries())
  return cache
}

/** 한 쪽(경로)의 sitemap lastmod. 공략·기사 쪽의 화면 'Updated'·JSON-LD dateModified도 이 값을 쓴다(카드 809). */
export function lastmodOf(pathname: string): string {
  const url = `${siteConfig.url}${pathname}`
  const hit = resolvedEntries().find((e) => e.url === url)
  if (!hit) throw new Error(`lastmod: sitemap에 ${url} 없음`)
  return hit.lastmod
}

export function groupXml(group: SitemapGroup): string {
  return urlsetXml(resolvedEntries().filter((e) => e.group === group))
}

export function indexXml(): string {
  const all = resolvedEntries()
  return sitemapIndexXml(
    (Object.keys(SITEMAP_FILES) as SitemapGroup[]).map((g) => ({
      url: `${siteConfig.url}/${SITEMAP_FILES[g]}`,
      lastmod: newest(all.filter((e) => e.group === g)),
    })),
  )
}

export const xmlResponse = (body: string) => new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8' } })
