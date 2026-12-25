import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { GamePageLayout } from '@/components/GamePageLayout'
import { GameErrorBoundary } from '@/components/GameErrorBoundary'
import { GameLoadingBox } from '@/components/GameLoadingBox'
import { loadingBoxVars } from '@/lib/games/loadingBox'
import { GameRenderer } from '@/components/GameRenderer'
import { PlopPoster } from '@/components/games/PlopPoster'
import { gamePages } from '@/lib/games/registry'
import { buildGameJsonLd } from '@/lib/seo/gameJsonLd'
import { siteConfig } from '@/lib/siteConfig'
import { ogImage } from '@/lib/og/ogImage'

export const dynamicParams = false

export function generateStaticParams() {
  return gamePages.map(({ slug }) => ({ slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const page = gamePages.find((g) => g.slug === slug)
  if (!page) return {}
  return {
    title: { absolute: page.title },
    description: page.metaDescription,
    alternates: { canonical: `/${page.slug}` },
    openGraph: {
      title: page.title,
      description: page.metaDescription,
      url: `/${page.slug}`,
      siteName: siteConfig.name,
      type: 'website',
      images: ogImage(page.slug),
    },
    twitter: {
      card: 'summary_large_image',
      title: page.title,
      description: page.metaDescription,
      images: ogImage(page.slug),
    },
  }
}

export default async function GamePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const page = gamePages.find((g) => g.slug === slug)
  if (!page) notFound()

  const { videoGame: jsonLd, faqPage: faqJsonLd, breadcrumbList: breadcrumbJsonLd } = buildGameJsonLd(page)

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replace(/</g, '\\u003c') }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd).replace(/</g, '\\u003c') }}
      />
      <GamePageLayout page={page}>
        {/* 경계는 게임 칸만(#731) — 게임 예외·지운 청크에도 제목·About·FAQ는 경계 밖이라 남는다 */}
        <GameErrorBoundary slug={page.slug} box={loadingBoxVars(page.slug)}>
          {/* 로딩 자리는 서버 HTML부터 그 게임 판 칸 높이(카드 807), 뿅 착지는 첫 판 그림(카드 759) — 둘 다 이 페이지에만 실린다 */}
          <GameRenderer page={page} poster={page.game === 'plop-landing' ? <PlopPoster /> : <GameLoadingBox slug={page.slug} />} />
        </GameErrorBoundary>
      </GamePageLayout>
    </>
  )
}
