import { indexXml, xmlResponse } from '@/lib/seo/sitemapXml'

// 정적 export: 빌드 때 out/sitemap.xml(sitemap index)로 생성된다. Search Console에 제출된 경로라 바꾸지 않는다.
// 하위 사이트맵(pages·games·guides)과 lastmod 규칙은 src/lib/seo/sitemapEntries.ts.
export const dynamic = 'force-static'

export function GET() {
  return xmlResponse(indexXml())
}
