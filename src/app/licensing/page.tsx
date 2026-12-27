import type { Metadata } from 'next'
import Link from 'next/link'
import { ogImage } from '@/lib/og/ogImage'
import { siteConfig } from '@/lib/siteConfig'
import { gamePages } from '@/lib/games/registry'
import {
  GardenChipNav,
  GardenFaq,
  GardenHubHead,
  GardenHubPage,
  HAESSI_SKY,
  gardenChip,
  gardenLink,
  gardenPlayButton,
  gardenRing,
} from '@/components/garden-hub/GardenHub'
import { LicenseBriefBuilder } from '@/components/licensing/LicenseBriefBuilder'
import { LicensingSelectionProvider } from '@/components/licensing/LicensingSelectionContext'
import { SelectBriefButton } from '@/components/licensing/SelectBriefButton'
import { WhiteLabelSandbox } from '@/components/licensing/WhiteLabelSandbox'
import {
  BUYER_VERTICALS,
  CATALOG_TITLES,
  LICENSE_TIERS,
  LICENSING_FAQ,
  PORTAL_PORTFOLIO_SUMMARY,
  PRIVATE_EVAL_TRILOGY,
  PROOF_BADGES,
  SPEC_COMPARISON,
  buildMailtoHref,
} from '@/lib/licensing/catalog'
import {
  OFFLINE_VAULT_FILE_SIZE,
  OFFLINE_VAULT_LICENSING_CTA_URL,
  OFFLINE_VAULT_LICENSING_STORE_URL,
  OFFLINE_VAULT_NAME,
  OFFLINE_VAULT_PRICE_VALID_UNTIL,
  OFFLINE_VAULT_REGULAR_PRICE,
  OFFLINE_VAULT_SALE_PRICE,
  OFFLINE_VAULT_SALE_URL,
  OFFLINE_VAULT_STORE_URL,
} from '@/lib/vault'

const LIVE_CATALOG_COUNT = gamePages.length

const H1 = 'Zero-Bloat HTML5 Games Built for Instant Embeds & Branded Campaigns'
const TITLE = 'HTML5 Game Licensing & Whitelabel Embeds'
const META_DESC =
  'License zero-bloat HTML5 browser games (<64 KiB ZIP, zero external calls, zero trackers) for instant embeds, whitelabel reskins, or static sponsorships.'

export const metadata: Metadata = {
  title: TITLE,
  description: META_DESC,
  alternates: { canonical: '/licensing' },
  openGraph: {
    title: TITLE,
    description: META_DESC,
    url: '/licensing',
    siteName: siteConfig.name,
    type: 'website',
    images: ogImage(),
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: META_DESC,
  },
}

const cardSurface =
  'rounded-[18px] border-2 border-garden-ink bg-garden-cream shadow-[var(--garden-highlight),var(--garden-shadow-seed)]'

export default function LicensingPage() {
  const standaloneTitles = CATALOG_TITLES.filter((item) => item.format === 'Standalone ZIP Bundle')
  const hubOriginalTitles = CATALOG_TITLES.filter((item) => item.format === 'Live Hub Demo')
  const trilogyMailto = buildMailtoHref(
    '[HTML5 Licensing] Private Evaluation Pack — Daily Precision Trilogy (6-Title Catalog)',
    [
      'Hi Pious Angel,',
      '',
      'I would like to request private evaluation ZIPs for the Daily Precision Trilogy (HALVE IT, TRUE HUE, DEAD LEVEL) and the 6-title non-exclusive commercial portal portfolio (162.2 KB combined ZIPs, QuickGamesBridge v1.1.0).',
      '',
      'Company / Portal: ',
      'Target Domain / Platform: ',
      'Interested Title(s): Daily Precision Trilogy (HALVE IT, TRUE HUE, DEAD LEVEL)',
      '',
      'Thanks!',
    ].join('\n'),
  )
  const sponsorMailto = buildMailtoHref(
    '[Direct Sponsor] Weekly Static Sponsorship Inquiry',
    [
      'Hi Pious Angel,',
      '',
      'I would like to inquire about a weekly static, tracker-free direct sponsorship on Quick MiniGames.',
      '',
      'Brand / Product: ',
      'Destination URL: ',
      'Preferred timing: ',
      '',
      'Could you share upcoming slot availability and a recent weekly traffic snapshot?',
    ].join('\n'),
  )

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: siteConfig.url },
          { '@type': 'ListItem', position: 2, name: 'Licensing', item: `${siteConfig.url}/licensing` },
        ],
      },
      {
        '@type': 'Service',
        name: 'HTML5 Game Licensing, Whitelabel Reskins & Direct Sponsorship',
        serviceType: 'HTML5 Browser Game Licensing',
        description: META_DESC,
        url: `${siteConfig.url}/licensing`,
        areaServed: 'Worldwide',
        provider: {
          '@type': 'Person',
          name: siteConfig.author,
          url: `${siteConfig.url}/about`,
        },
        hasOfferCatalog: {
          '@type': 'OfferCatalog',
          name: 'B2B HTML5 Licensing & Sponsorship Packages',
          itemListElement: [
            ...LICENSE_TIERS.map((tier) => ({
              '@type': 'Offer',
              name: tier.name,
              description: tier.summary,
              url: `${siteConfig.url}/licensing#pricing`,
              price: String(tier.minPrice),
              priceCurrency: 'USD',
              availability: 'https://schema.org/InStock',
              priceSpecification: {
                '@type': 'PriceSpecification',
                minPrice: tier.minPrice,
                ...(tier.maxPrice !== undefined ? { maxPrice: tier.maxPrice } : {}),
                priceCurrency: 'USD',
              },
              category: tier.price,
            })),
            {
              '@type': 'Offer',
              name: 'Static Direct Sponsorship',
              description:
                'Weekly flat-rate static sponsorship slot with zero third-party tracker scripts and rel="sponsored noopener" links.',
              url: `${siteConfig.url}/licensing#sponsor`,
              price: '50',
              priceCurrency: 'USD',
              availability: 'https://schema.org/InStock',
              priceSpecification: {
                '@type': 'UnitPriceSpecification',
                minPrice: 50,
                maxPrice: 200,
                priceCurrency: 'USD',
                unitCode: 'WEE',
                unitText: 'week',
              },
              category: '$50–$200/week',
            },
          ],
        },
      },
      {
        '@type': ['SoftwareApplication', 'Product'],
        '@id': `${siteConfig.url}/licensing#offline-vault`,
        name: OFFLINE_VAULT_NAME,
        description: `All 24 ad-free offline HTML5 games in one ${OFFLINE_VAULT_FILE_SIZE} ZIP archive (double-click index.html, no Wi-Fi, no account, Windows/macOS/Linux/Chromebook) with a free 3-game browser demo on itch.io.`,
        applicationCategory: 'GameApplication',
        operatingSystem: 'Windows, macOS, Linux, ChromeOS, Web Browser',
        fileSize: OFFLINE_VAULT_FILE_SIZE,
        url: OFFLINE_VAULT_STORE_URL,
        image: `${siteConfig.url}${ogImage()[0].url}`,
        brand: {
          '@type': 'Brand',
          name: siteConfig.name,
        },
        author: {
          '@type': 'Person',
          name: siteConfig.author,
          url: `${siteConfig.url}/about`,
        },
        offers: {
          '@type': 'Offer',
          name: `Personal / Offline Classroom Vault — Launch Week (-50%, reg. $${OFFLINE_VAULT_REGULAR_PRICE})`,
          url: OFFLINE_VAULT_SALE_URL,
          price: OFFLINE_VAULT_SALE_PRICE,
          priceCurrency: 'USD',
          priceValidUntil: OFFLINE_VAULT_PRICE_VALID_UNTIL,
          availability: 'https://schema.org/InStock',
          seller: {
            '@type': 'Person',
            name: siteConfig.author,
            url: `${siteConfig.url}/about`,
          },
        },
      },
      {
        '@type': 'FAQPage',
        mainEntity: LICENSING_FAQ.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      },
    ],
  }

  return (
    <GardenHubPage page="licensing">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />

      {/* 1. Hero & Technical Proof */}
      <GardenHubHead
        crumbs={[{ href: '/', label: 'Home' }, { label: 'Licensing' }]}
        kicker="B2B HTML5 Licensing · Whitelabel · Direct Sponsors"
        title={H1}
        art={{ mascot: 'haessi-guide', wash: HAESSI_SKY }}
      >
        <p>
          Most commercial HTML5 game catalogs ship multi-megabyte bundles weighed down by third-party ad
          SDKs, external font requests, and fragile mobile layouts. {siteConfig.name} takes the opposite
          engineering path: every title is written in-house by one independent studio ({siteConfig.author})
          with pure deterministic game logic, sub-100KB standalone ZIP packaging, zero external network
          calls, and verified 60fps+ play from 390x844 mobile touchscreens to 1366x768+ desktop monitors.
        </p>
        <p>
          Whether you operate a web portal, a newsletter, an education platform, or a branded campaign
          inside an iOS or Android webview, you work directly with the engineer who built the engine—no
          brokers, no surprise trackers, and no bloated runtime overhead.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <a href="#sandbox" className={`${gardenPlayButton} px-5`}>
            Try whitelabel sandbox
          </a>
          <a href="#brief-builder" className={gardenChip}>
            Build an inquiry brief
          </a>
          <a href="#catalog" className={gardenChip}>
            Explore live demos
          </a>
          <a
            href="#offline-vault"
            data-testid="hero-offline-vault-chip"
            className={gardenChip}
          >
            Offline 24-Game Vault ($4.99)
          </a>
        </div>
      </GardenHubHead>

      {/* Measured Technical Proof Badges */}
      <section aria-label="Measured technical guarantees" className="pb-12">
        <h2 className="sr-only">Measured technical guarantees</h2>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PROOF_BADGES.map((badge) => (
            <li key={badge.label} className={`${cardSurface} px-4 py-3.5`}>
              <p className="text-[15px] leading-5 font-semibold text-garden-ink">{badge.label}</p>
              <p className="mt-1 text-[13px] leading-[19px] text-garden-ink-soft">{badge.detail}</p>
            </li>
          ))}
        </ul>
      </section>

      <LicensingSelectionProvider>
      {/* 1.5 Interactive Whitelabel Container Simulator */}
      <section id="sandbox" aria-labelledby="sandbox-heading" className="scroll-mt-20 pb-14">
        <div className="max-w-3xl">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-garden-coral-text">
            Live Whitelabel Container Simulator
          </p>
          <h2
            id="sandbox-heading"
            className="font-display mt-1 text-[26px] leading-[32px] font-semibold tracking-[-0.015em] text-garden-ink sm:text-[32px] sm:leading-[38px]"
          >
            Preview Games in Your Brand Frame, Viewport &amp; postMessage SDK
          </h2>
          <p className="mt-2.5 text-[16px] leading-[26px] text-garden-ink-deep">
            Evaluate how our zero-bloat HTML5 builds look inside your own product before sending an
            email. Switch between live same-origin hub embeds and sub-100KB standalone ZIP specs,
            test mobile 9:16 through desktop 16:9 containers, toggle four whitelabel brand themes,
            and inspect the standard postMessage event stream—all synced live with the inquiry brief
            builder below.
          </p>
        </div>

        <div className="mt-6">
          <WhiteLabelSandbox />
        </div>
      </section>

      {/* 2. Licensable Catalog Showcase */}
      <section id="catalog" aria-labelledby="catalog-heading" className="scroll-mt-20 pb-14">
        <div className="max-w-3xl">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-garden-coral-text">
            Non-Exclusive Curated Catalog
          </p>
          <h2
            id="catalog-heading"
            className="font-display mt-1 text-[26px] leading-[32px] font-semibold tracking-[-0.015em] text-garden-ink sm:text-[32px] sm:leading-[38px]"
          >
            Licensable Originals &amp; Sub-100KB Standalone Bundles
          </h2>
          <p className="mt-2.5 text-[16px] leading-[26px] text-garden-ink-deep">
            Every title below is 100% studio-owned and cleared for non-exclusive embeds and branded
            whitelabel reskins. Test our five live hub originals right in your browser, or request
            private evaluation ZIPs across our 6-title non-exclusive commercial portal portfolio
            ({PORTAL_PORTFOLIO_SUMMARY.combinedZipKb} combined ZIPs, all &lt;64 KiB,{' '}
            {PORTAL_PORTFOLIO_SUMMARY.bridgeVersion}) and Sandlab Blitz (97.4 KB). Titles committed to
            exclusive web distribution are kept strictly separate and never offered here.
          </p>
        </div>

        {/* Flagship Standalone Sub-100KB ZIP Bundles — 2-column balanced row */}
        <h3 className="mt-7 text-[13px] font-semibold uppercase tracking-[0.08em] text-garden-leaf-text">
          Flagship Standalone ZIP Bundles (Sub-100KB · Zero External Calls)
        </h3>
        <ul className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
          {standaloneTitles.map((item) => (
            <li
              key={item.id}
              className={`relative flex flex-col overflow-hidden px-5 pt-6 pb-5 ${cardSurface}`}
            >
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1.5 border-b-[1.5px] border-garden-ink"
                style={{ background: item.flower }}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="inline-flex items-center rounded-full border border-garden-ink/40 px-2.5 py-0.5 text-[12px] font-semibold text-garden-ink-deep"
                  style={{ background: item.wash }}
                >
                  {item.format}
                </span>
                <span className="text-[12px] font-semibold text-garden-ink-soft">{item.sessionLength}</span>
              </div>

              <h4 className="font-display mt-3 text-[22px] leading-[28px] font-semibold tracking-[-0.01em] text-garden-ink">
                {item.name}
              </h4>
              <p className="mt-0.5 text-[13px] font-semibold text-garden-coral-text">{item.genre}</p>
              <p className="mt-2.5 text-[14px] leading-[22px] text-garden-ink-deep">{item.embedHighlight}</p>

              <dl className="mt-4 space-y-1.5 border-t border-dashed border-garden-ink/30 pt-3 text-[13px] leading-[19px]">
                <div className="flex gap-2">
                  <dt className="shrink-0 font-semibold text-garden-ink">Controls:</dt>
                  <dd className="text-garden-ink-soft">{item.controls}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="shrink-0 font-semibold text-garden-ink">Packaging:</dt>
                  <dd className="text-garden-ink-soft">{item.bundleNote}</dd>
                </div>
              </dl>

              <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                <Link
                  href={`/licensing?game=${item.id}#brief-builder`}
                  className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
                >
                  Request ZIP demo
                </Link>
                <Link
                  href={`/licensing?game=${item.id}#brief-builder`}
                  className={`inline-flex min-h-11 items-center justify-center rounded-full px-3 text-[13px] font-semibold text-garden-ink underline decoration-garden-coral-text/70 decoration-2 underline-offset-[3px] hover:text-garden-coral-text ${gardenRing}`}
                >
                  License this
                </Link>
              </div>
            </li>
          ))}
        </ul>

        {/* Private Evaluation Pack: Daily Precision Trilogy (Completing the 6-Title Commercial Portfolio) */}
        <div
          id="daily-precision-trilogy"
          data-testid="private-eval-trilogy"
          className={`relative mt-8 overflow-hidden p-5 sm:p-6 ${cardSurface}`}
        >
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1.5 border-b-[1.5px] border-garden-ink"
            style={{ background: 'var(--garden-lavender)' }}
          />
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="max-w-3xl">
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-garden-coral-text">
                6-Title Non-Exclusive Commercial Catalog · {PORTAL_PORTFOLIO_SUMMARY.combinedZipKb} Combined ZIPs
              </p>
              <h3 className="font-display mt-1 text-[22px] leading-[28px] font-semibold tracking-[-0.01em] text-garden-ink sm:text-[25px] sm:leading-[31px]">
                Private Evaluation Pack: Daily Precision Trilogy
              </h3>
              <p className="mt-2 text-[14px] leading-[22px] text-garden-ink-deep">
                Alongside <strong className="font-semibold text-garden-ink">PACKFORGE</strong> (57.3 KB),{' '}
                <strong className="font-semibold text-garden-ink">Sunflower Drop</strong> (16.9 KB), and{' '}
                <strong className="font-semibold text-garden-ink">Plop Landing</strong> (18.5 KB), three
                additional &lt;64 KiB zero-dependency daily precision titles ship with{' '}
                <strong className="font-semibold text-garden-ink">
                  {PORTAL_PORTFOLIO_SUMMARY.bridgeVersion}
                </strong>{' '}
                ({PORTAL_PORTFOLIO_SUMMARY.hooksSummary}), &gt;=60 FPS canvas rendering, and 0 external
                calls. Together they complete our{' '}
                <strong className="font-semibold text-garden-ink">
                  {PORTAL_PORTFOLIO_SUMMARY.totalTitles}-title non-exclusive commercial catalog
                </strong>{' '}
                ({PORTAL_PORTFOLIO_SUMMARY.combinedZipKb} / {PORTAL_PORTFOLIO_SUMMARY.combinedZipKib}{' '}
                combined ZIPs)—available as private evaluation ZIPs on request via{' '}
                <a href={`mailto:${siteConfig.contactEmail}`} className={gardenLink}>
                  {siteConfig.contactEmail}
                </a>
                .
              </p>
            </div>
            <span className="inline-flex items-center rounded-full border border-garden-ink/40 bg-garden-sun px-3 py-1 text-[12px] font-semibold text-garden-ink-deep">
              All 6 ZIPs &lt; 64 KiB · 6/6 Bridge Hooks
            </span>
          </div>

          <ul className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {PRIVATE_EVAL_TRILOGY.map((item) => (
              <li
                key={item.id}
                className="flex flex-col rounded-2xl border-2 border-garden-ink/85 bg-garden-paper p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center rounded-full border border-garden-ink/40 px-2.5 py-0.5 text-[12px] font-semibold text-garden-ink-deep"
                    style={{ background: item.wash }}
                  >
                    Private Eval ZIP
                  </span>
                  <span className="text-[12px] font-bold text-garden-ink">
                    {item.zipSizeKb} ({item.zipSizeKib})
                  </span>
                </div>
                <h4 className="font-display mt-2.5 text-[20px] leading-[26px] font-semibold tracking-[-0.01em] text-garden-ink">
                  {item.name}
                </h4>
                <p className="mt-0.5 text-[13px] font-semibold text-garden-coral-text">{item.genre}</p>
                <p className="mt-2 text-[13px] leading-[20px] text-garden-ink-deep">{item.highlight}</p>
                <p className="mt-auto border-t border-dashed border-garden-ink/25 pt-2.5 text-[12px] font-semibold text-garden-leaf-text">
                  {item.bridgeNote}
                </p>
                {item.demoHref && (
                  <div className="mt-3">
                    <Link
                      href={item.demoHref}
                      data-testid={`trilogy-demo-${item.id}`}
                      className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-sun px-4 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
                    >
                      Play Live Demo
                    </Link>
                  </div>
                )}
              </li>
            ))}
          </ul>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <a href={trilogyMailto} className={`${gardenPlayButton} justify-center px-5`}>
              Request private evaluation ZIPs
            </a>
            <SelectBriefButton
              titleId="daily-precision-trilogy"
              data-testid="trilogy-select-brief"
              className={gardenChip}
            >
              Select in brief builder
            </SelectBriefButton>
          </div>
        </div>

        {/* Live Hub Originals — 5 playable demos + 1 custom/catalog card = balanced 3x2 grid */}
        <h3 className="mt-8 text-[13px] font-semibold uppercase tracking-[0.08em] text-garden-leaf-text">
          Live Hub Originals (Playable In-Browser Demos)
        </h3>
        <ul className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {hubOriginalTitles.map((item) => (
            <li
              key={item.id}
              className={`relative flex flex-col overflow-hidden px-5 pt-6 pb-5 ${cardSurface}`}
            >
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1.5 border-b-[1.5px] border-garden-ink"
                style={{ background: item.flower }}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className="inline-flex items-center rounded-full border border-garden-ink/40 px-2.5 py-0.5 text-[12px] font-semibold text-garden-ink-deep"
                  style={{ background: item.wash }}
                >
                  {item.format}
                </span>
                <span className="text-[12px] font-semibold text-garden-ink-soft">{item.sessionLength}</span>
              </div>

              <h4 className="font-display mt-3 text-[21px] leading-[27px] font-semibold tracking-[-0.01em] text-garden-ink">
                {item.name}
              </h4>
              <p className="mt-0.5 text-[13px] font-semibold text-garden-coral-text">{item.genre}</p>
              <p className="mt-2.5 text-[14px] leading-[22px] text-garden-ink-deep">{item.embedHighlight}</p>

              <dl className="mt-4 space-y-1.5 border-t border-dashed border-garden-ink/30 pt-3 text-[13px] leading-[19px]">
                <div className="flex gap-2">
                  <dt className="shrink-0 font-semibold text-garden-ink">Controls:</dt>
                  <dd className="text-garden-ink-soft">{item.controls}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="shrink-0 font-semibold text-garden-ink">Packaging:</dt>
                  <dd className="text-garden-ink-soft">{item.bundleNote}</dd>
                </div>
              </dl>

              <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                <Link
                  href={item.demoHref!}
                  className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
                >
                  Play live demo
                </Link>
                <Link
                  href={`/licensing?game=${item.id}#brief-builder`}
                  className={`inline-flex min-h-11 items-center justify-center rounded-full px-3 text-[13px] font-semibold text-garden-ink underline decoration-garden-coral-text/70 decoration-2 underline-offset-[3px] hover:text-garden-coral-text ${gardenRing}`}
                >
                  License this
                </Link>
              </div>
            </li>
          ))}
          <li className="relative flex flex-col overflow-hidden rounded-[18px] border-2 border-dashed border-garden-ink bg-garden-cream-2 px-5 pt-6 pb-5 shadow-[var(--garden-shadow-seed)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center rounded-full border border-garden-ink/40 bg-garden-paper px-2.5 py-0.5 text-[12px] font-semibold text-garden-ink-deep">
                Multi-Title &amp; Bespoke
              </span>
              <span className="text-[12px] font-semibold text-garden-ink-soft">Custom scope</span>
            </div>
            <h4 className="font-display mt-3 text-[21px] leading-[27px] font-semibold tracking-[-0.01em] text-garden-ink">
              Need a Different Mechanic?
            </h4>
            <p className="mt-0.5 text-[13px] font-semibold text-garden-coral-text">
              {LIVE_CATALOG_COUNT}+ Live Browser Games &amp; Custom Builds
            </p>
            <p className="mt-2.5 text-[14px] leading-[22px] text-garden-ink-deep">
              Browse the full free browser catalog for classic board, word, logic, and arcade engines
              that can be extracted as clean static builds, or commission a tailored mini-game built
              specifically for your campaign.
            </p>
            <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
              <a
                href="#brief-builder"
                className={`${gardenPlayButton} justify-center px-4 text-[14px]`}
              >
                Ask for a recommendation
              </a>
              <Link
                href="/tile-bloom"
                data-testid="licensing-tile-bloom-demo"
                className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
              >
                Play Tile Bloom Demo
              </Link>
              <Link
                href="/nectar-pour"
                data-testid="licensing-nectar-pour-demo"
                className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
              >
                Play Nectar Pour Demo
              </Link>
              <Link
                href="/petal-stack"
                data-testid="licensing-petal-stack-demo"
                className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
              >
                Play Petal Stack Demo
              </Link>
              <Link
                href="/meadow-peaks"
                data-testid="licensing-meadow-peaks-demo"
                className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
              >
                Play Meadow Peaks Demo
              </Link>
              <Link
                href="/nonogram-bloom"
                data-testid="licensing-nonogram-bloom-demo"
                className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
              >
                Play Nonogram Bloom Demo
              </Link>
              <Link
                href="/vine-link"
                data-testid="licensing-vine-link-demo"
                className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
              >
                Play Vine Link Demo
              </Link>
              <Link
                href="/honeycomb-hexa"
                data-testid="licensing-honeycomb-hexa-demo"
                className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
              >
                Play Honeycomb Hexa Demo
              </Link>
              <Link
                href="/dewdrop-pop"
                data-testid="licensing-dewdrop-pop-demo"
                className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
              >
                Play Dewdrop Pop Demo
              </Link>
              <Link
                href="/bloom-cascade"
                data-testid="licensing-bloom-cascade-demo"
                className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
              >
                Play Bloom Cascade Demo
              </Link>
              <Link
                href="/botanical-mahjong"
                data-testid="licensing-botanical-mahjong-demo"
                className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
              >
                Play Botanical Mahjong Demo
              </Link>
              <Link
                href="/meadow-freecell"
                data-testid="licensing-meadow-freecell-demo"
                className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
              >
                Play Meadow FreeCell Demo
              </Link>
              <Link
                href="/spider-bloom"
                data-testid="licensing-spider-bloom-demo"
                className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
              >
                Play Spider Bloom Demo
              </Link>
              <Link
                href="/meadow-sudoku"
                data-testid="licensing-meadow-sudoku-demo"
                className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
              >
                Play Meadow Sudoku Demo
              </Link>
              <Link
                href="/clover-klondike"
                data-testid="licensing-clover-klondike-demo"
                className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
              >
                Play Clover Klondike Demo
              </Link>
              <Link
                href="/meadow-2048"
                data-testid="licensing-meadow-2048-demo"
                className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`}
              >
                Play Meadow 2048 Demo
              </Link>
              <Link
                href="/"
                className={`inline-flex min-h-11 items-center justify-center rounded-full px-3 text-[13px] font-semibold text-garden-ink underline decoration-garden-coral-text/70 decoration-2 underline-offset-[3px] hover:text-garden-coral-text ${gardenRing}`}
              >
                Browse full hub
              </Link>
            </div>
          </li>
        </ul>
      </section>

      {/* 2.5 Buyer Verticals */}
      <section id="verticals" aria-labelledby="verticals-heading" className="scroll-mt-20 pb-14">
        <div className="max-w-3xl">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-garden-coral-text">
            Built for Four Core Buyer Verticals
          </p>
          <h2
            id="verticals-heading"
            className="font-display mt-1 text-[26px] leading-[32px] font-semibold tracking-[-0.015em] text-garden-ink sm:text-[32px] sm:leading-[38px]"
          >
            Match Your Surface to the Right Zero-Bloat Package
          </h2>
        </div>

        <ul
          data-testid="buyer-verticals"
          className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          {BUYER_VERTICALS.map((item) => (
            <li
              key={item.id}
              className={`relative flex flex-col overflow-hidden px-4 pt-5 pb-4 ${cardSurface}`}
            >
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1.5 border-b-[1.5px] border-garden-ink"
                style={{ background: item.flower }}
              />
              <h3 className="font-display text-[19px] leading-[24px] font-semibold text-garden-ink">
                {item.vertical}
              </h3>
              <p className="mt-1 text-[12px] font-semibold text-garden-coral-text">
                {item.recommendedPack}
              </p>
              <p className="mt-2 text-[13px] leading-[20px] text-garden-ink-deep">{item.summary}</p>
              <p className="mt-auto border-t border-dashed border-garden-ink/25 pt-2.5 text-[12px] font-semibold text-garden-leaf-text">
                {item.highlights}
              </p>
            </li>
          ))}
        </ul>
      </section>

      {/* 3. Transparent 4-Option B2B Licensing & Sponsorship Pricing */}
      <section id="pricing" aria-labelledby="pricing-heading" className="scroll-mt-20 pb-14">
        <div className="max-w-3xl">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-garden-coral-text">
            Transparent B2B Pricing
          </p>
          <h2
            id="pricing-heading"
            className="font-display mt-1 text-[26px] leading-[32px] font-semibold tracking-[-0.015em] text-garden-ink sm:text-[32px] sm:leading-[38px]"
          >
            Four Transparent Commercial Options — No Hidden Revenue Splits
          </h2>
          <p className="mt-2.5 text-[16px] leading-[26px] text-garden-ink-deep">
            Every license and sponsorship slot is priced upfront in USD with clear deliverables and
            fixed turnaround windows. You host static builds directly on your own infrastructure with
            full control over uptime, privacy, and page performance.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {LICENSE_TIERS.map((tier) => (
            <article
              key={tier.id}
              className={`relative flex flex-col overflow-hidden px-5 pt-6 pb-5 ${cardSurface}`}
            >
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-1.5 border-b-[1.5px] border-garden-ink"
                style={{ background: tier.flower }}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-[21px] leading-[27px] font-semibold tracking-[-0.01em] text-garden-ink">
                  {tier.name}
                </h3>
                {tier.badge && (
                  <span className="inline-flex items-center rounded-full border border-garden-ink bg-garden-sun px-2.5 py-0.5 text-[12px] font-semibold text-garden-ink-deep">
                    {tier.badge}
                  </span>
                )}
              </div>

              <p className="mt-3 flex items-baseline gap-2">
                <span className="font-display text-[30px] leading-[34px] font-semibold text-garden-ink">
                  {tier.price}
                </span>
                <span className="text-[14px] font-medium text-garden-ink-soft">/ {tier.unit}</span>
              </p>

              <p className="mt-2 text-[13px] font-semibold text-garden-leaf-text">{tier.audience}</p>
              <p className="mt-2 text-[14px] leading-[22px] text-garden-ink-deep">{tier.summary}</p>

              <ul className="mt-4 list-disc space-y-2 border-t border-dashed border-garden-ink/30 pt-4 pl-5 text-[14px] leading-[21px] text-garden-ink-deep marker:text-garden-coral-text">
                {tier.deliverables.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>

              <p className="mt-4 text-[12px] font-semibold text-garden-ink-soft">{tier.contractNote}</p>

              <div className="mt-auto pt-4">
                <SelectBriefButton
                  tierId={tier.id}
                  data-testid={`tier-select-brief-${tier.id}`}
                  className={
                    tier.id === 'whitelabel'
                      ? `${gardenPlayButton} w-full justify-center`
                      : `inline-flex min-h-11 w-full items-center justify-center rounded-full border-2 border-garden-ink bg-garden-paper px-4 text-[14px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${gardenRing}`
                  }
                >
                  Select in brief builder
                </SelectBriefButton>
              </div>
            </article>
          ))}
        </div>

        {/* Option 4: Weekly Static Direct Sponsor Summary + Multi-Title Bundle Savings Anchor */}
        <div
          data-testid="pricing-bundle-anchor"
          className={`mt-4 flex flex-col gap-3 px-5 py-4 ${cardSurface}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-garden-ink/30 pb-3">
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-garden-ink">
                Option 4 — Weekly Static Direct Sponsor:{' '}
                <span className="text-garden-coral-text">$50–$200 / week</span>
              </p>
              <p className="mt-0.5 text-[13px] leading-[20px] text-garden-ink-deep">
                Pure static HTML card on {siteConfig.name} with 0 third-party scripts and{' '}
                <code className="rounded bg-garden-cream-2 px-1 py-0.5 text-[12px] font-semibold text-garden-ink">
                  rel=&quot;sponsored noopener&quot;
                </code>
                .
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a href="#sponsor" className={gardenChip}>
                View media spec
              </a>
              <SelectBriefButton tierId="sponsor" className={gardenChip}>
                Configure sponsor slot
              </SelectBriefButton>
            </div>
          </div>
          <p className="text-[14px] leading-[22px] text-garden-ink-deep">
            <strong className="font-semibold text-garden-ink">Multi-Title Savings:</strong> Daily
            Precision Trilogy (3 ZIPs):{' '}
            <strong className="font-semibold text-garden-ink">$1,200–$1,900 (Save ~25%)</strong> · Full
            6-Title Commercial Pack ({PORTAL_PORTFOLIO_SUMMARY.combinedZipKb}):{' '}
            <strong className="font-semibold text-garden-ink">$2,200–$3,600 (Save ~35%)</strong> — 48h
            ZIP delivery.
          </p>
        </div>

        {/* Self-Serve Tier Card: Personal / Offline Classroom Vault */}
        <article
          id="offline-vault"
          data-testid="licensing-offline-vault-card"
          className={`relative mt-4 scroll-mt-20 overflow-hidden p-5 sm:p-6 ${cardSurface}`}
        >
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1.5 border-b-[1.5px] border-garden-ink"
            style={{ background: 'var(--garden-clover)' }}
          />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-garden-coral-text">
                  Self-Serve Offline Edition
                </p>
                <span className="inline-flex items-center rounded-full border border-garden-ink bg-garden-sun px-2.5 py-0.5 text-[12px] font-semibold text-garden-ink-deep">
                  Launch Week -50%
                </span>
              </div>
              <h3 className="font-display mt-1.5 text-[22px] leading-[28px] font-semibold tracking-[-0.01em] text-garden-ink sm:text-[26px] sm:leading-[32px]">
                Personal / Offline Classroom Vault
              </h3>
              <p className="mt-0.5 text-[14px] font-semibold text-garden-leaf-text">
                {OFFLINE_VAULT_NAME}
              </p>
              <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="font-display text-[30px] leading-[34px] font-semibold text-garden-ink">
                  ${OFFLINE_VAULT_SALE_PRICE}
                </span>
                <span className="text-[14px] font-medium text-garden-ink-soft">
                  Launch Week (-50%, reg. ${OFFLINE_VAULT_REGULAR_PRICE}) on itch.io · through Jan 4, 2027
                </span>
              </p>
              <ul className="mt-4 list-disc space-y-2 border-t border-dashed border-garden-ink/30 pt-4 pl-5 text-[14px] leading-[21px] text-garden-ink-deep marker:text-garden-coral-text">
                <li>
                  All 24 ad-free HTML5 games in one <strong className="font-semibold text-garden-ink">{OFFLINE_VAULT_FILE_SIZE}</strong>{' '}
                  offline ZIP (double-click <code className="rounded bg-garden-cream-2 px-1 py-0.5 text-[12px] font-semibold text-garden-ink">index.html</code>, no Wi-Fi, no account, Windows/macOS/Linux/Chromebook)
                </li>
                <li>Free 3-game browser demo included on the store page before buying</li>
                <li>
                  Instant self-serve checkout on itch.io (no B2B invoice wait; personal &amp; single-classroom offline use)
                </li>
              </ul>
            </div>

            <div className="min-w-0 rounded-2xl border-2 border-garden-ink bg-garden-paper p-4 sm:p-5">
              <p className="text-[14px] leading-[21px] text-garden-ink-deep">
                For individuals, teachers, offline travelers, and indie supporters who want all 24
                offline HTML5 games right away without a $500+ B2B commercial invoice.
              </p>
              <div className="mt-4 flex flex-col gap-2">
                <a
                  href={OFFLINE_VAULT_LICENSING_CTA_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="licensing-vault-primary-cta"
                  className={`garden-jelly inline-flex min-h-11 w-full items-center justify-center rounded-full border-2 border-garden-ink bg-garden-sun px-4 py-2.5 text-center text-[15px] leading-snug font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] ${gardenRing}`}
                >
                  Get 24-Game Offline Vault ($4.99, -50%) →
                </a>
                <a
                  href={OFFLINE_VAULT_LICENSING_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="licensing-vault-secondary-link"
                  className={`inline-flex min-h-11 w-full items-center justify-center rounded-md px-2 text-center text-[13px] leading-[19px] font-semibold text-garden-ink underline decoration-garden-coral-text/60 decoration-2 underline-offset-[3px] hover:text-garden-coral-text hover:decoration-garden-coral-text ${gardenRing}`}
                >
                  View 24-game roster &amp; free demo on itch.io
                </a>
              </div>
            </div>
          </div>
        </article>
      </section>

      {/* 4. Interactive One-Click Brief Builder */}
      <section id="brief-builder" aria-labelledby="brief-builder-heading" className="scroll-mt-20 pb-14">
        <div className="max-w-3xl">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-garden-coral-text">
            10-Second Inquiry Brief
          </p>
          <h2
            id="brief-builder-heading"
            className="font-display mt-1 text-[26px] leading-[32px] font-semibold tracking-[-0.015em] text-garden-ink sm:text-[32px] sm:leading-[38px]"
          >
            Build &amp; Send Your Licensing or Sponsor Brief
          </h2>
          <p className="mt-2.5 text-[16px] leading-[26px] text-garden-ink-deep">
            Pick a tier, choose the game(s) you have in mind, and pick a rough timeline. This tool runs
            strictly in your browser memory—no form scripts, no CRM trackers, and nothing stored. Open
            the prefilled brief directly in your mail app, Gmail Web, or Outlook Web, or copy it in
            one click. Replies come directly from {siteConfig.contactEmail} within one business day.
          </p>
        </div>

        <p
          data-testid="procurement-trust-bar"
          className="mt-5 rounded-xl border-2 border-garden-ink bg-garden-paper px-4 py-3 text-[13px] leading-[20px] font-semibold text-garden-ink shadow-[var(--garden-shadow-seed)]"
        >
          Procurement Ready: 1-Business-Day Written Scope · USD Wire or MoR Invoice (VAT/GST) · W-8BEN
          Ready · Zero-Tracker Security Sheet Included
        </p>

        <div className="mt-4">
          <LicenseBriefBuilder />
        </div>
      </section>

      {/* 5. Direct Sponsor Media Spec Card */}
      <section id="sponsor" aria-labelledby="sponsor-heading" className="scroll-mt-20 pb-14">
        <div className={`relative overflow-hidden p-5 sm:p-7 ${cardSurface}`}>
          <span
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1.5 border-b-[1.5px] border-garden-ink"
            style={{ background: 'var(--garden-apricot)' }}
          />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-center">
            <div className="min-w-0">
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-garden-coral-text">
                Direct Sponsorship · Zero Ad Tech
              </p>
              <h2
                id="sponsor-heading"
                className="font-display mt-1 text-[24px] leading-[30px] font-semibold tracking-[-0.015em] text-garden-ink sm:text-[28px] sm:leading-[34px]"
              >
                Static, Tracker-Free Direct Sponsor Slots ($50–$200 / week)
              </h2>
              <p className="mt-2.5 text-[15px] leading-[24px] text-garden-ink-deep">
                For developer tools, indie games, newsletters, keyboards, and educational products that
                want clean visibility without programmatic ad networks. Sponsors get a single static
                card rendered in plain HTML—zero external JavaScript, zero tracking pixels, zero layout
                shift, and standard{' '}
                <code className="rounded bg-garden-cream-2 px-1.5 py-0.5 text-[13px] font-semibold text-garden-ink">
                  rel=&quot;sponsored noopener&quot;
                </code>{' '}
                links.
              </p>
              <p className="mt-2.5 text-[14px] leading-[22px] text-garden-ink-soft">
                We never publish inflated reach numbers. {siteConfig.name} is a growing independent
                catalog of {LIVE_CATALOG_COUNT}+ live browser games and data-backed strategy guides;
                email to request an honest weekly analytics snapshot and open dates before committing.
              </p>
            </div>

            <div className="min-w-0 rounded-2xl border-2 border-garden-ink bg-garden-paper p-4 sm:p-5">
              <h3 className="text-[15px] font-semibold text-garden-ink">Media Spec Summary</h3>
              <dl className="mt-3 space-y-2 text-[14px] leading-[21px]">
                <div className="flex justify-between gap-3 border-b border-dashed border-garden-ink/25 pb-2">
                  <dt className="font-semibold text-garden-ink-soft">Weekly Flat Rate</dt>
                  <dd className="font-semibold text-garden-ink">$50 – $200 / week</dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-dashed border-garden-ink/25 pb-2">
                  <dt className="font-semibold text-garden-ink-soft">Creative Format</dt>
                  <dd className="text-right font-semibold text-garden-ink">Static logo + 1–2 line copy + CTA</dd>
                </div>
                <div className="flex justify-between gap-3 border-b border-dashed border-garden-ink/25 pb-2">
                  <dt className="font-semibold text-garden-ink-soft">Third-Party Scripts</dt>
                  <dd className="font-semibold text-garden-leaf-text">0 (Pure static HTML)</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="font-semibold text-garden-ink-soft">Link Attribute</dt>
                  <dd className="font-semibold text-garden-ink">rel=&quot;sponsored noopener&quot;</dd>
                </div>
              </dl>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <a href={sponsorMailto} className={`${gardenPlayButton} justify-center px-4`}>
                  Inquire about sponsorship
                </a>
                <SelectBriefButton
                  tierId="sponsor"
                  data-testid="sponsor-select-brief"
                  className={gardenChip}
                >
                  Configure in builder
                </SelectBriefButton>
              </div>
            </div>
          </div>
        </div>
      </section>
      </LicensingSelectionProvider>

      {/* 6. Technical Specification Comparison */}
      <section id="specs" aria-labelledby="specs-heading" className="scroll-mt-20 pb-6">
        <div className="max-w-3xl">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-garden-coral-text">
            Engineering Comparison
          </p>
          <h2
            id="specs-heading"
            className="font-display mt-1 text-[26px] leading-[32px] font-semibold tracking-[-0.015em] text-garden-ink sm:text-[32px] sm:leading-[38px]"
          >
            Why Ultra-Light Indie Builds Outperform Heavy Portal Bundles
          </h2>
          <p className="mt-2.5 text-[16px] leading-[26px] text-garden-ink-deep">
            In branded campaigns and mobile webviews, every extra megabyte and third-party script
            costs player drop-off before the first tap. Here is how our verified engineering envelope
            compares against standard commercial HTML5 game packages.
          </p>
        </div>

        {/* Mobile stacked comparison cards — zero horizontal scrolling */}
        <ul className="mt-6 space-y-3 md:hidden">
          {SPEC_COMPARISON.map((row) => (
            <li key={row.metric} className={`${cardSurface} p-4`}>
              <p className="text-[15px] font-semibold text-garden-ink">{row.metric}</p>
              <dl className="mt-2.5 space-y-2 text-[14px] leading-[20px]">
                <div className="rounded-xl border border-garden-ink/25 bg-garden-paper px-3 py-2">
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-garden-leaf-text">
                    {siteConfig.name} Bundles
                  </dt>
                  <dd className="mt-0.5 font-medium text-garden-ink-deep">{row.ours}</dd>
                </div>
                <div className="rounded-xl border border-dashed border-garden-ink/25 bg-garden-cream-2 px-3 py-2">
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-garden-ink-soft">
                    Typical Legacy Portal Builds
                  </dt>
                  <dd className="mt-0.5 text-garden-ink-soft">{row.typical}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>

        {/* Desktop comparison table */}
        <div className={`mt-6 hidden overflow-x-auto md:block ${cardSurface}`}>
          <table className="w-full border-collapse text-left text-[14px] leading-[21px]">
            <thead>
              <tr className="border-b-2 border-garden-ink bg-garden-cream-2 text-[13px] uppercase tracking-[0.04em] text-garden-ink">
                <th scope="col" className="px-4 py-3.5 font-semibold">
                  Technical Criterion
                </th>
                <th scope="col" className="px-4 py-3.5 font-semibold text-garden-leaf-text">
                  {siteConfig.name} Bundles
                </th>
                <th scope="col" className="px-4 py-3.5 font-semibold text-garden-ink-soft">
                  Typical Legacy Portal Builds
                </th>
              </tr>
            </thead>
            <tbody>
              {SPEC_COMPARISON.map((row) => (
                <tr key={row.metric} className="border-b border-dashed border-garden-ink/30 last:border-b-0">
                  <th scope="row" className="px-4 py-3.5 align-top font-semibold text-garden-ink">
                    {row.metric}
                  </th>
                  <td className="px-4 py-3.5 align-top font-medium text-garden-ink-deep">{row.ours}</td>
                  <td className="px-4 py-3.5 align-top text-garden-ink-soft">{row.typical}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 7. Practical FAQ */}
      <GardenFaq id="licensing-faq" title="Licensing & Sponsorship FAQ" items={LICENSING_FAQ} />

      {/* Closing cross-links */}
      <section aria-label="Direct contact note" className="mt-12 max-w-3xl">
        <p className="text-[15px] leading-[25px] text-garden-ink-deep">
          Have a custom brief, procurement questionnaire, or technical security review? Email{' '}
          <a href={`mailto:${siteConfig.contactEmail}`} className={gardenLink}>
            {siteConfig.contactEmail}
          </a>{' '}
          directly, visit the{' '}
          <Link href="/contact" className={gardenLink}>
            contact page
          </Link>{' '}
          and{' '}
          <Link href="/about" className={gardenLink}>
            about page
          </Link>{' '}
          to learn how the studio builds and tests every game, or review our{' '}
          <Link href="/privacy" className={gardenLink}>
            privacy policy
          </Link>{' '}
          for our zero-tracker guarantee.
        </p>
      </section>

      <GardenChipNav
        label="Explore more of the site"
        title="Explore more"
        links={[
          { href: '/contact', label: 'Contact studio' },
          { href: '/about', label: 'About Quick MiniGames' },
          { href: '/daily', label: 'Daily puzzles' },
          { href: '/guides', label: 'Strategy guides' },
        ]}
      />
    </GardenHubPage>
  )
}
