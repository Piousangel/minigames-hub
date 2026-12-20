import { ogImage } from '@/lib/og/ogImage'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { allContent, contentBySlug, publishedOn, readingMinutes } from '@/content'
import { moreGuidesForGuide } from '@/content/related'
import { ContentBody } from '@/components/ContentBody'
import { GardenHubHead, GardenHubPage, gardenLink, gardenPlayButton, gardenProse } from '@/components/garden-hub/GardenHub'
import { gamePages } from '@/lib/games/registry'
import { lastmodOf } from '@/lib/seo/sitemapXml'
import { siteConfig } from '@/lib/siteConfig'

export const dynamicParams = false

export function generateStaticParams() {
  return allContent().map((c) => ({ slug: c.entry.slug }))
}

function ogCard(c: NonNullable<ReturnType<typeof contentBySlug>>) {
  return ogImage(gamePages.find((g) => g.slug === (c.type === 'guide' ? c.entry.slug : c.entry.relatedGames?.[0]))?.slug)
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const c = contentBySlug(slug)
  if (!c) return {}
  const { title, description, seoTitle } = c.entry
  return {
    title: { absolute: `${seoTitle ?? title} — ${siteConfig.name}` },
    description,
    alternates: { canonical: `/guides/${slug}` },
    // 공략·기사는 다루는 게임의 카드(공략 = 그 게임, 기사 = 첫 관련 게임), 없으면 홈 카드
    openGraph: { title, description, url: `/guides/${slug}`, siteName: siteConfig.name, type: 'article', images: ogCard(c) },
    twitter: { card: 'summary_large_image', title, description, images: ogCard(c) },
  }
}

const KIND_LABEL = { guide: 'Strategy guide', 'design-notes': "Designer's notes", data: 'Data deep-dive' } as const

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const c = contentBySlug(slug)
  if (!c) notFound()

  const { entry } = c
  // 발행일은 처음 낸 날로 고정, 고친 날은 이 쪽 sitemap lastmod의 날짜 부분(UTC) — 화면·JSON-LD·sitemap이 한 출처(카드 809).
  // 발행일(한국 날짜로 적는다)보다 이르면 발행일로 본다: 한국 오전(UTC 전날)에 머지한 새 글이 '발행 전에 고침'으로 보이지 않게
  const published = publishedOn(c)
  const lastmodDay = lastmodOf(`/guides/${slug}`).slice(0, 10)
  const modified = lastmodDay < published ? published : lastmodDay
  const gameSlugs = c.type === 'guide' ? [c.entry.slug] : c.entry.relatedGames
  const games = gameSlugs
    .map((s) => gamePages.find((g) => g.slug === s))
    .filter((g): g is NonNullable<typeof g> => Boolean(g))
  const label = c.type === 'guide' ? KIND_LABEL.guide : KIND_LABEL[c.entry.kind]
  // 같은 카테고리 다른 가이드 3(#662) — 가이드끼리 서로 링크해 쪽마다 유입을 늘린다
  const more = moreGuidesForGuide(slug)

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: entry.title,
    description: entry.description,
    datePublished: published,
    dateModified: modified,
    author: { '@type': 'Person', name: siteConfig.author },
    publisher: { '@type': 'Organization', name: siteConfig.name },
    mainEntityOfPage: `${siteConfig.url}/guides/${slug}`,
    image: `${siteConfig.url}${ogCard(c)[0].url}`,
  }
  // 공략에 FAQ·푸는 순서가 있으면 FAQPage·HowTo도(#326). 화면에 보이는 글과 같은 내용만 싣는다.
  const faq = c.type === 'guide' ? c.entry.faq : undefined
  const howTo = c.type === 'guide' ? c.entry.howTo : undefined
  const extraJsonLd = [
    faq?.length && {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faq.map(({ q, a }) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    },
    howTo && {
      '@context': 'https://schema.org',
      '@type': 'HowTo',
      name: howTo.name,
      step: howTo.steps.map((text, i) => ({ '@type': 'HowToStep', position: i + 1, text })),
    },
  ].filter(Boolean)

  return (
    <GardenHubPage page="guide-article" width="prose">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      {extraJsonLd.map((j, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(j).replace(/</g, '\\u003c') }} />
      ))}
      <GardenHubHead crumbs={[{ href: '/guides', label: 'Guides' }, { label }]} title={entry.title}>
        <p className="text-garden-ink">{entry.description}</p>
        <p className="text-[13px] leading-5 text-garden-ink-soft sm:text-[14px]">
          By {siteConfig.author} ·{' '}
          {c.type === 'article' && (
            <>
              Published <time dateTime={published}>{published}</time>
              {modified !== published && ' · '}
            </>
          )}
          {(c.type === 'guide' || modified !== published) && (
            <>
              Updated <time dateTime={modified}>{modified}</time>
            </>
          )}{' '}
          · {readingMinutes(entry)} min read
        </p>
        {games.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-2">
            {games.map((g) => (
              <Link key={g.slug} href={`/${g.slug}`} className={gardenPlayButton}>
                ▶ Play {g.h1}
              </Link>
            ))}
          </div>
        )}
      </GardenHubHead>
      <ContentBody sections={entry.sections} tables={entry.tables} />
      {howTo && (
        <section className={`${gardenProse} mt-12 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6`} aria-labelledby="guide-steps">
          <h2 id="guide-steps">{howTo.name}</h2>
          <ol>
            {howTo.steps.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ol>
        </section>
      )}
      {faq && faq.length > 0 && (
        <section className={`${gardenProse} mt-12 [&_h3]:mt-6 [&_h3]:font-semibold [&_h3]:text-garden-ink`} aria-labelledby="guide-faq">
          <h2 id="guide-faq">Questions</h2>
          {faq.map(({ q, a }) => (
            <div key={q}>
              <h3>{q}</h3>
              <p>{a}</p>
            </div>
          ))}
        </section>
      )}
      {more.length > 0 && (
        <section className={`${gardenProse} mt-12`} aria-labelledby="more-guides">
          <h2 id="more-guides">More guides</h2>
          <ul>
            {more.map((g) => (
              <li key={g.slug}>
                {/* 목록 링크라 인라인 예외(WCAG 2.5.8)가 아니다 — 누르는 높이 44px */}
                <Link href={`/guides/${g.slug}`} className="inline-flex min-h-11 items-center">
                  {g.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="mt-14 border-t-2 border-dashed border-garden-ink/30 pt-6 text-[15px] leading-[24px] text-garden-ink-soft">
        Every number on this page comes from the game&apos;s own code or from simulations run against it. Spotted
        something that doesn&apos;t match how the game plays?{' '}
        <Link href="/contact" className={gardenLink}>
          Let me know
        </Link>
        .
      </p>
    </GardenHubPage>
  )
}
