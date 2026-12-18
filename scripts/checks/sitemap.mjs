// check-seo 보조: 빌드된 sitemap(out/sitemap.xml index + 하위 사이트맵) 오답 검사.
// 12-02 Search Console에서 허브 sitemap '마지막으로 읽은 날짜'가 07-16에 멈춰 있었고, 144 URL 중 121개에 lastmod가 없었다.
// 실패: index 형식이 아님 · 하위 파일 없음 · lastmod 없음/형식 오류/미래/사이트 개설 전 · loc 중복 · loc ≠ 그 쪽 canonical ·
// loc가 색인 대상 HTML이 아님(noindex·없는 쪽) · 색인 대상 HTML이 sitemap에 빠짐 · index lastmod ≠ 하위 최신 ·
// 모든 lastmod가 한 값(빌드 날짜로 덮은 흔적).
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

/** 사이트(저장소) 개설일 — 이보다 이른 lastmod는 버그(1970 등). */
export const SITE_START = '2026-07-13'
/** 빌드 머신 시계 차이 허용(분). */
const FUTURE_SKEW_MS = 10 * 60 * 1000

const W3C = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/

const tagAll = (xml, tag) => [...xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => m[1])
const tag = (xml, t) => xml.match(new RegExp(`<${t}>([^<]*)</${t}>`))?.[1]?.trim()
const unesc = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&apos;/g, "'").replace(/&quot;/g, '"')

/** lastmod 문자열 검사 → 오류 문구 또는 null. */
export function lastmodError(lastmod, now = Date.now()) {
  if (!lastmod) return 'lastmod 없음'
  if (!W3C.test(lastmod)) return `lastmod 형식 오류 ${lastmod}`
  const t = Date.parse(lastmod)
  if (Number.isNaN(t)) return `lastmod 날짜 아님 ${lastmod}`
  if (t > now + FUTURE_SKEW_MS) return `lastmod 미래 ${lastmod}`
  if (lastmod.slice(0, 10) < SITE_START) return `lastmod ${lastmod} < 사이트 개설 ${SITE_START}`
  return null
}

/**
 * @param {object} o
 * @param {string} o.outDir 빌드 산출물 폴더(out)
 * @param {string} o.origin https://quickminigames.site
 * @param {Map<string,string|undefined>} o.indexable 색인 대상 HTML의 URL → canonical(check-seo가 모은 것)
 * @param {number} [o.now]
 * @returns {{ errors: string[], urls: number, lastmods: Map<string, string> }}
 */
export function checkSitemap({ outDir, origin, indexable, now = Date.now() }) {
  const errors = []
  const read = (rel) => {
    const p = path.join(outDir, rel)
    return existsSync(p) ? readFileSync(p, 'utf8') : undefined
  }
  const index = read('sitemap.xml')
  if (!index) return { errors: ['sitemap.xml 없음'], urls: 0, lastmods: new Map() }
  if (!/<sitemapindex[\s>]/.test(index)) return { errors: ['sitemap.xml이 sitemap index가 아님'], urls: 0, lastmods: new Map() }

  const seen = new Set()
  const lastmods = []
  /** URL → lastmod(공략·기사 쪽 날짜 대조용) */
  const byUrl = new Map()
  for (const block of tagAll(index, 'sitemap')) {
    const loc = unesc(tag(block, 'loc') ?? '')
    const indexLastmod = tag(block, 'lastmod')
    if (!loc.startsWith(`${origin}/`)) {
      errors.push(`index: 하위 sitemap loc ${loc || '(없음)'}가 ${origin} 밖`)
      continue
    }
    const rel = loc.slice(origin.length + 1)
    const child = read(rel)
    if (!child) {
      errors.push(`index: 하위 sitemap ${rel} 파일 없음`)
      continue
    }
    if (!/<urlset[\s>]/.test(child)) errors.push(`${rel}: urlset이 아님`)
    const ie = lastmodError(indexLastmod, now)
    if (ie) errors.push(`index ${rel}: ${ie}`)

    let newest = ''
    const urls = tagAll(child, 'url')
    if (urls.length === 0) errors.push(`${rel}: URL 0개`)
    for (const u of urls) {
      const url = unesc(tag(u, 'loc') ?? '')
      const lastmod = tag(u, 'lastmod')
      const where = `${rel} ${url || '(loc 없음)'}`
      if (!url) {
        errors.push(`${where}: loc 없음`)
        continue
      }
      if (seen.has(url)) errors.push(`${where}: loc 중복`)
      seen.add(url)
      const le = lastmodError(lastmod, now)
      if (lastmod) {
        lastmods.push(lastmod)
        byUrl.set(url, lastmod)
      }
      if (le) errors.push(`${where}: ${le}`)
      else if (Date.parse(lastmod) > Date.parse(newest || '1970-01-01')) newest = lastmod
      if (!indexable.has(url)) errors.push(`${where}: 색인 대상 HTML이 아님(noindex이거나 없는 쪽)`)
      else {
        const canonical = indexable.get(url)
        const same = canonical === url || (url === origin && canonical === `${origin}/`)
        if (!same) errors.push(`${where}: canonical ${canonical ?? '없음'} ≠ loc`)
      }
    }
    if (!ie && newest && Date.parse(indexLastmod) !== Date.parse(newest)) {
      errors.push(`index ${rel}: lastmod ${indexLastmod} ≠ 하위 최신 ${newest}`)
    }
  }

  for (const url of indexable.keys()) if (!seen.has(url)) errors.push(`sitemap에 빠진 색인 대상 ${url}`)
  if (seen.size !== indexable.size) errors.push(`sitemap URL ${seen.size}개 ≠ 색인 대상 ${indexable.size}개`)

  const ue = uniformLastmodError(lastmods)
  if (ue) errors.push(ue)
  return { errors, urls: seen.size, lastmods: byUrl }
}

/**
 * 카드 809: 공략·기사 쪽의 고친 날 세 값 — 화면 날짜·JSON-LD dateModified·sitemap lastmod(날짜 부분, UTC) — 이 같아야 한다.
 * lastmod 날이 발행일(한국 날짜로 적는다)보다 이르면(한국 오전에 머지한 새 글) 고친 날은 발행일이다 — 고친 날 < 발행일은 없다.
 * @param {Map<string, { shown?: string, shownPublished?: string, published?: string, modified?: string }>} pages
 *   URL → 화면 고친 날('Updated', 없으면 'Published')·화면 'Published'·JSON-LD datePublished·dateModified
 * @param {Map<string, string>} lastmods URL → sitemap lastmod
 */
export function contentDateErrors(pages, lastmods) {
  const errors = []
  for (const [url, { shown, shownPublished, published, modified }] of pages) {
    const day = lastmods.get(url)?.slice(0, 10)
    if (!day) continue // sitemap에 없거나 lastmod 없음은 checkSitemap이 이미 실패로 낸다
    if (!published) {
      errors.push(`${url}: JSON-LD datePublished 없음`)
      continue
    }
    const want = published > day ? published : day
    const why = want === day ? `sitemap lastmod ${day}` : `발행일 ${published}(lastmod ${day}이 더 이름)`
    if (modified !== want) errors.push(`${url}: JSON-LD dateModified ${modified ?? '없음'} ≠ ${why}`)
    if (shown !== want) errors.push(`${url}: 화면 날짜 ${shown ?? '없음'} ≠ ${why}`)
    if (shownPublished !== undefined && shownPublished !== published) errors.push(`${url}: 화면 Published ${shownPublished} ≠ JSON-LD datePublished ${published}`)
  }
  return errors
}

/** 모든 URL lastmod가 한 값이면 빌드 날짜로 덮은 것으로 본다. */
export function uniformLastmodError(lastmods) {
  if (lastmods.length > 1 && new Set(lastmods).size === 1) return `lastmod ${lastmods.length}개가 전부 ${lastmods[0]} — 빌드 날짜로 덮은 흔적`
  return null
}
