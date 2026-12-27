import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'

vi.mock('next/font/local', () => ({
  default: () => ({ variable: '--font-mock' }),
}))

import {
  TRUST_PAGE_META,
  buildTrustPageJsonLd,
  serializeJsonLd,
  type TrustPageKey,
} from './trustJsonLd'
import { siteConfig } from '@/lib/siteConfig'
import { gamePages } from '@/lib/games/registry'
import AboutPage, { metadata as aboutMetadata } from '@/app/about/page'
import ContactPage, { metadata as contactMetadata } from '@/app/contact/page'
import PrivacyPage, { metadata as privacyMetadata } from '@/app/privacy/page'
import TermsPage, { metadata as termsMetadata } from '@/app/terms/page'
import { metadata as dailyMetadata } from '@/app/daily/page'
import { metadata as homeMetadata } from '@/app/page'
import { metadata as unblockedMetadata } from '@/app/unblocked/page'
import { metadata as collectionsMetadata } from '@/app/collections/page'
import { metadata as licensingMetadata } from '@/app/licensing/page'
import GuidesHub from '@/app/guides/page'
import { allContent } from '@/content'
import { metadata as layoutMetadata, viewport as layoutViewport } from '@/app/layout'

const FLAGSHIP_SLUGS = [
  'sunflower-drop',
  'fence-garden',
  'plop-landing',
  'slime-slide',
  'moss-isle',
  'garden-turf',
  'sprout-sums',
  'acorn-hop',
] as const

describe('buildTrustPageJsonLd & trust page E-E-A-T contract', () => {
  it.each([
    ['about', ['AboutPage', 'Organization', 'Person', 'BreadcrumbList']],
    ['contact', ['ContactPage', 'Organization', 'ContactPoint', 'BreadcrumbList']],
    ['privacy', ['WebPage', 'Organization', 'BreadcrumbList']],
    ['terms', ['WebPage', 'Organization', 'BreadcrumbList']],
  ] as [TrustPageKey, string[]][])(
    'builds valid @graph JSON-LD for /%s without duplicate @type or WebSite',
    (page, expectedTypes) => {
      const ld = buildTrustPageJsonLd(page)
      expect(ld['@context']).toBe('https://schema.org')
      const graph = ld['@graph'] as Record<string, unknown>[]
      const types = graph.map((n) => n['@type'])

      expect(types).toEqual(expectedTypes)
      expect(new Set(types).size).toBe(types.length)
      expect(types).not.toContain('WebSite')

      const org = graph.find((n) => n['@type'] === 'Organization')!
      expect(org.name).toBe(siteConfig.name)
      expect(org.url).toBe(siteConfig.url)
      expect(org.email).toBe(siteConfig.contactEmail)

      const crumb = graph.find((n) => n['@type'] === 'BreadcrumbList')!
      const items = crumb.itemListElement as { position: number; name: string; item: string }[]
      expect(items).toHaveLength(2)
      expect(items[0]).toEqual({ '@type': 'ListItem', position: 1, name: 'Home', item: siteConfig.url })
      expect(items[1].item).toBe(`${siteConfig.url}/${page}`)

      if (page === 'contact') {
        const cp = graph.find((n) => n['@type'] === 'ContactPoint')!
        expect(cp.email).toBe('hello@quickminigames.site')
        expect(cp.url).toBe(`${siteConfig.url}/contact`)
      }
    },
  )

  it('escapes < characters in serializeJsonLd', () => {
    const raw = serializeJsonLd({ text: '</script><img src=x>' })
    expect(raw).not.toContain('<')
    expect(raw).toContain('\\u003c/script>')
  })

  it('renders exactly one valid JSON-LD script on each of the 4 trust pages with zero Trust Nothing exposure', () => {
    const pages = [
      { key: 'about', Component: AboutPage, expectedPageType: 'AboutPage' },
      { key: 'contact', Component: ContactPage, expectedPageType: 'ContactPage' },
      { key: 'privacy', Component: PrivacyPage, expectedPageType: 'WebPage' },
      { key: 'terms', Component: TermsPage, expectedPageType: 'WebPage' },
    ] as const

    for (const { key, Component, expectedPageType } of pages) {
      const { container } = render(<Component />)
      const scripts = container.querySelectorAll('script[type="application/ld+json"]')
      expect(scripts, `/${key} JSON-LD count`).toHaveLength(1)

      const parsed = JSON.parse(scripts[0].textContent ?? '{}') as { '@graph': Record<string, unknown>[] }
      const types = parsed['@graph'].map((n) => n['@type'])
      expect(types).toContain(expectedPageType)
      expect(types).toContain('Organization')
      expect(container.textContent).not.toMatch(/trust[\s_-]*nothing/i)
    }
  })

  it('includes a clickable direct hello@quickminigames.site email link on /privacy matching /contact', () => {
    const { container } = render(<PrivacyPage />)
    const mailLinks = [...container.querySelectorAll('a[href^="mailto:"]')].map((a) => ({
      href: a.getAttribute('href'),
      text: a.textContent?.trim(),
    }))
    expect(mailLinks.length).toBeGreaterThanOrEqual(1)
    expect(mailLinks.some((l) => l.href === `mailto:${siteConfig.contactEmail}` && l.text === siteConfig.contactEmail)).toBe(true)
  })
})

describe('SERP metadata, Show HN positioning, and AdSense verification mode', () => {
  it('keeps all 15 audited route descriptions within 120–158 characters (<= 160 SERP cap)', () => {
    const audited: [string, string][] = [
      ['/', siteConfig.description],
      ['/daily', String(dailyMetadata.description ?? '')],
      ['/licensing', String(licensingMetadata.description ?? '')],
      ['/about', String(aboutMetadata.description ?? '')],
      ['/contact', String(contactMetadata.description ?? '')],
      ['/privacy', String(privacyMetadata.description ?? '')],
      ['/terms', String(termsMetadata.description ?? '')],
      ...FLAGSHIP_SLUGS.map((slug): [string, string] => {
        const g = gamePages.find((item) => item.slug === slug)
        return [`/${slug}`, g?.metaDescription ?? '']
      }),
    ]

    expect(audited).toHaveLength(15)
    const seen = new Set<string>()
    for (const [route, desc] of audited) {
      expect(desc.length, `${route} length (${desc.length})`).toBeGreaterThanOrEqual(120)
      expect(desc.length, `${route} length (${desc.length})`).toBeLessThanOrEqual(158)
      expect(desc, `${route} Trust Nothing check`).not.toMatch(/trust[\s_-]*nothing/i)
      expect(seen.has(desc), `${route} duplicate description`).toBe(false)
      seen.add(desc)
    }
  })

  it('positions homepage description around hand-coded originals with honest privacy wording and sets light viewport colorScheme', () => {
    expect(siteConfig.description).toMatch(/hand-coded/i)
    expect(siteConfig.description).toMatch(/original/i)
    expect(siteConfig.description).toMatch(/no third-party trackers/i)
    expect(siteConfig.description).not.toMatch(/zero trackers|zero scripts/i)
    expect(siteConfig.description).not.toMatch(/2048,\s*snake/i)
    expect(TRUST_PAGE_META.about.description).toMatch(/no third-party trackers/i)
    expect(layoutViewport.colorScheme).toBe('light')
    expect(layoutViewport.themeColor).toBe('#fff3dc')
  })

  it('keeps AdSense verification mode coherent: adsenseEnabled=false, verification meta + ads.txt pub ID matched', () => {
    expect(siteConfig.adsenseEnabled).toBe(false)
    expect(siteConfig.adsenseClientId).toBe('ca-pub-9363381710674627')
    expect(layoutMetadata.other?.['google-adsense-account']).toBe(siteConfig.adsenseClientId)

    const adsTxt = readFileSync(path.resolve(process.cwd(), 'public/ads.txt'), 'utf8').trim()
    const pubId = siteConfig.adsenseClientId.replace(/^ca-/, '')
    expect(adsTxt).toContain(`google.com, ${pubId}, DIRECT, f08c47fec0942fa0`)

    for (const key of Object.keys(TRUST_PAGE_META) as TrustPageKey[]) {
      expect(TRUST_PAGE_META[key].description.length).toBeLessThanOrEqual(158)
    }
  })

  it('keeps all 118 games and core SERP pages within title <= 60 and meta description <= 160 caps', () => {
    const titleStr = (m: { title?: unknown }) => {
      const t = m.title
      if (typeof t === 'string') return t
      if (t && typeof t === 'object' && 'absolute' in t) return String((t as { absolute: string }).absolute)
      return ''
    }

    expect([...titleStr(homeMetadata)].length).toBeLessThanOrEqual(60)
    expect([...titleStr(dailyMetadata)].length).toBeLessThanOrEqual(55)
    expect([...String(dailyMetadata.description ?? '')].length).toBeLessThanOrEqual(150)
    expect([...titleStr(unblockedMetadata)].length).toBeLessThanOrEqual(55)
    expect([...String(unblockedMetadata.description ?? '')].length).toBeLessThanOrEqual(150)
    expect(unblockedMetadata.robots).toEqual({ index: false, follow: true })
    expect([...titleStr(collectionsMetadata)].length).toBeLessThanOrEqual(60)
    expect([...String(collectionsMetadata.description ?? '')].length).toBeLessThanOrEqual(160)
    expect([...titleStr(licensingMetadata)].length).toBeLessThanOrEqual(60)
    expect([...String(licensingMetadata.description ?? '')].length).toBeLessThanOrEqual(155)
    expect([...TRUST_PAGE_META.about.description].length).toBeLessThanOrEqual(155)

    for (const g of gamePages) {
      expect([...g.title].length, `${g.slug} title`).toBeLessThanOrEqual(60)
      expect([...g.metaDescription].length, `${g.slug} metaDescription`).toBeLessThanOrEqual(155)
    }

    for (const c of allContent()) {
      const renderedTitle = `${c.entry.seoTitle ?? c.entry.title} — ${siteConfig.name}`
      expect([...renderedTitle].length, `/guides/${c.entry.slug} title`).toBeLessThanOrEqual(60)
      expect([...c.entry.description].length, `/guides/${c.entry.slug} description`).toBeLessThanOrEqual(155)
    }
  })

  it('/guides index emits valid CollectionPage + ItemList + BreadcrumbList JSON-LD matching all rendered guides', () => {
    const { container } = render(<GuidesHub />)
    const scripts = container.querySelectorAll('script[type="application/ld+json"]')
    expect(scripts).toHaveLength(1)
    const ld = JSON.parse(scripts[0].textContent ?? '{}') as { '@graph': Record<string, unknown>[] }
    const types = ld['@graph'].map((n) => n['@type'])
    expect(types).toEqual(['CollectionPage', 'ItemList', 'BreadcrumbList'])
    const list = ld['@graph'].find((n) => n['@type'] === 'ItemList')!
    const items = list.itemListElement as { position: number; name: string; url: string }[]
    expect(list.numberOfItems).toBe(allContent().length)
    expect(items).toHaveLength(allContent().length)
    expect(items[0].position).toBe(1)
    expect(items[items.length - 1].position).toBe(allContent().length)
  })
})
