import { groupXml, xmlResponse } from '@/lib/seo/sitemapXml'

// 정적 export: 빌드 때 out/sitemap-guides.xml로 생성된다(/sitemap.xml index가 가리킨다).
export const dynamic = 'force-static'

export function GET() {
  return xmlResponse(groupXml('guides'))
}
