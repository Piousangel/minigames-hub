import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import LicensingPage from './page'
import ContactPage from '@/app/contact/page'
import { siteConfig } from '@/lib/siteConfig'
import {
  OFFLINE_VAULT_FILE_SIZE,
  OFFLINE_VAULT_LICENSING_CTA_URL,
  OFFLINE_VAULT_LICENSING_STORE_URL,
  OFFLINE_VAULT_NAME,
  OFFLINE_VAULT_PRICE_VALID_UNTIL,
  OFFLINE_VAULT_SALE_PRICE,
  OFFLINE_VAULT_SALE_URL,
  OFFLINE_VAULT_STORE_URL,
} from '@/lib/vault'

function countWords(text: string): number {
  return text
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length
}

function parsePage(el: React.ReactElement) {
  const html = renderToStaticMarkup(el)
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const main = doc.querySelector('main')!
  // Strip JSON-LD script text before counting visible words
  const clone = main.cloneNode(true) as HTMLElement
  for (const s of clone.querySelectorAll('script, style')) s.remove()
  const text = (clone.textContent ?? '').replace(/\s+/g, ' ').trim()
  return { html, doc, main, text, wordCount: countWords(text) }
}

describe('/licensing B2B storefront & /contact depth', () => {
  it('/licensing renders in garden-hub world with >= 950 words, live demos, JSON-LD, and zero Trust Nothing', () => {
    const { doc, main, text, wordCount } = parsePage(<LicensingPage />)

    expect(main.getAttribute('data-world')).toBe('garden-hub')
    expect(main.getAttribute('data-hub-page')).toBe('licensing')
    expect(doc.querySelectorAll('h1')).toHaveLength(1)
    expect(wordCount).toBeGreaterThanOrEqual(950)

    // Poki 5-year exclusivity guard: Trust Nothing must never appear
    expect(text).not.toMatch(/trust nothing/i)
    // B2B surface hygiene: no Ko-fi tip framing inside /licensing <main>
    expect(text).not.toMatch(/ko-fi/i)
    // Catalog count synced dynamically (136+), zero stale "100+" copy
    expect(text).toContain('136+')
    expect(text).not.toContain('100+')
    // Verified CLS 0.0000 proof + Buyer Verticals + Pricing unification + Procurement trust bar + W-8BEN FAQ
    expect(text).toContain('Verified CLS 0.0000 (390×844 mobile) · 60fps+')
    expect(text).toContain('Four Transparent Commercial Options — No Hidden Revenue Splits')
    expect(text).toContain('Multi-Title Savings:')
    expect(text).toContain('$1,200–$1,900 (Save ~25%)')
    expect(text).toContain('$2,200–$3,600 (Save ~35%)')
    expect(text).toContain('Procurement Ready: 1-Business-Day Written Scope')
    expect(text).toContain('W-8BEN')
    expect(main.querySelectorAll('[data-testid="buyer-verticals"] > li')).toHaveLength(4)
    expect(main.querySelector('a[data-testid="brief-gmail"]')).not.toBeNull()
    expect(main.querySelector('a[data-testid="brief-outlook"]')).not.toBeNull()
    expect(main.querySelector('button[data-testid="sandbox-copy-embed-url"]')).not.toBeNull()

    // Non-exclusive curated catalog links & standalone bundles
    for (const slug of ['/fence-garden', '/sunflower-drop', '/plop-landing', '/slime-slide', '/moss-isle', '/halve-it', '/true-hue', '/dead-level', '/tile-bloom', '/nectar-pour', '/petal-stack', '/meadow-peaks', '/nonogram-bloom', '/vine-link', '/honeycomb-hexa', '/dewdrop-pop', '/bloom-cascade', '/botanical-mahjong', '/meadow-freecell', '/spider-bloom', '/meadow-sudoku', '/clover-klondike', '/meadow-2048']) {
      expect(main.querySelector(`a[href="${slug}"]`), `missing live demo link ${slug}`).not.toBeNull()
    }
    expect(text).toContain('PACKFORGE')
    expect(text).toContain('57.3 KB')
    expect(text).toContain('52.4 KB')
    expect(text).toContain('16.9 KB')
    expect(text).toContain('18.5 KB')
    expect(text).toContain('Sandlab Blitz')
    expect(text).toContain('97.4 KB')
    expect(text).toContain('Private Evaluation Pack: Daily Precision Trilogy')
    expect(text).toContain('HALVE IT')
    expect(text).toContain('23.2 KB')
    expect(text).toContain('TRUE HUE')
    expect(text).toContain('21.5 KB')
    expect(text).toContain('DEAD LEVEL')
    expect(text).toContain('24.8 KB')
    expect(text).toContain('162.2 KB')
    expect(text).toContain('QuickGamesBridge v1.1.0')

    // Prefilled mailto links point to siteConfig.contactEmail
    const mailtos = [...main.querySelectorAll('a[href^="mailto:"]')].map((a) => a.getAttribute('href')!)
    expect(mailtos.length).toBeGreaterThanOrEqual(2)
    for (const href of mailtos) expect(href).toContain(`mailto:${siteConfig.contactEmail}`)

    // Direct sponsor spec honesty & rel="sponsored noopener" mention
    expect(text).toContain('rel="sponsored noopener"')
    expect(text).toContain('$50–$200')

    // Self-serve Personal / Offline Classroom Vault tier card ($4.99 Launch Week)
    const vaultCard = main.querySelector('[data-testid="licensing-offline-vault-card"]')
    expect(vaultCard).not.toBeNull()
    const vaultText = (vaultCard!.textContent ?? '').replace(/\s+/g, ' ').trim()
    expect(vaultText).toContain('Personal / Offline Classroom Vault')
    expect(vaultText).toContain('24-Game Offline Cozy Arcade Vault')
    expect(vaultText).toContain('$4.99')
    expect(vaultText).toContain('Launch Week (-50%, reg. $9.99)')
    expect(vaultText).toContain('515 KB')
    expect(vaultText).toContain('Free 3-game browser demo included on the store page before buying')
    expect(vaultText).toContain('Instant self-serve checkout on itch.io')
    expect(vaultText).not.toMatch(/ko-fi/i)
    expect(vaultText).not.toMatch(/trust nothing/i)

    const vaultPrimaryCta = main.querySelector('a[data-testid="licensing-vault-primary-cta"]')
    expect(vaultPrimaryCta).not.toBeNull()
    expect(vaultPrimaryCta!.getAttribute('href')).toBe(OFFLINE_VAULT_LICENSING_CTA_URL)
    expect(vaultPrimaryCta!.getAttribute('target')).toBe('_blank')
    expect(vaultPrimaryCta!.getAttribute('rel')).toBe('noopener noreferrer')
    expect(vaultPrimaryCta!.textContent?.trim()).toBe('Get 24-Game Offline Vault ($4.99, -50%) →')

    const heroVaultChip = main.querySelector('a[data-testid="hero-offline-vault-chip"]')
    expect(heroVaultChip).not.toBeNull()
    expect(heroVaultChip!.getAttribute('href')).toBe('#offline-vault')
    expect(heroVaultChip!.textContent?.trim()).toBe('Offline 24-Game Vault ($4.99)')

    const vaultSecondaryLink = main.querySelector('a[data-testid="licensing-vault-secondary-link"]')
    expect(vaultSecondaryLink).not.toBeNull()
    expect(vaultSecondaryLink!.getAttribute('href')).toBe(OFFLINE_VAULT_LICENSING_STORE_URL)
    expect(vaultSecondaryLink!.getAttribute('target')).toBe('_blank')
    expect(vaultSecondaryLink!.getAttribute('rel')).toBe('noopener noreferrer')
    expect(vaultSecondaryLink!.textContent?.trim()).toBe('View 24-game roster & free demo on itch.io')

    // Structured JSON-LD contains Service, SoftwareApplication/Product Vault Offer, FAQPage, BreadcrumbList
    const ldNode = doc.querySelector('script[type="application/ld+json"]')
    expect(ldNode).not.toBeNull()
    const ld = JSON.parse(ldNode!.textContent!) as { '@graph': Record<string, unknown>[] }
    const flatTypes = ld['@graph'].flatMap((n) =>
      Array.isArray(n['@type']) ? (n['@type'] as string[]) : [String(n['@type'])],
    )
    expect(flatTypes).toContain('Service')
    expect(flatTypes).toContain('SoftwareApplication')
    expect(flatTypes).toContain('Product')
    expect(flatTypes).toContain('FAQPage')
    expect(flatTypes).toContain('BreadcrumbList')

    // Assert $4.99 Launch Week Vault Offer JSON-LD
    const vaultNode = ld['@graph'].find((n) => n['@id'] === `${siteConfig.url}/licensing#offline-vault`) as
      | Record<string, unknown>
      | undefined
    expect(vaultNode).toBeDefined()
    expect(vaultNode!.name).toBe(OFFLINE_VAULT_NAME)
    expect(vaultNode!.url).toBe(OFFLINE_VAULT_STORE_URL)
    expect(vaultNode!.fileSize).toBe(OFFLINE_VAULT_FILE_SIZE)
    const vaultOffer = vaultNode!.offers as Record<string, unknown>
    expect(vaultOffer['@type']).toBe('Offer')
    expect(vaultOffer.price).toBe(OFFLINE_VAULT_SALE_PRICE)
    expect(vaultOffer.priceCurrency).toBe('USD')
    expect(vaultOffer.priceValidUntil).toBe(OFFLINE_VAULT_PRICE_VALID_UNTIL)
    expect(vaultOffer.availability).toBe('https://schema.org/InStock')
    expect(vaultOffer.url).toBe(OFFLINE_VAULT_SALE_URL)

    // Assert structured B2B Offer prices ($500 / $1,500 / $3,000 + $50/week sponsor)
    const serviceNode = ld['@graph'].find((n) => n['@type'] === 'Service') as Record<string, unknown>
    const offerCatalog = serviceNode.hasOfferCatalog as { itemListElement: Record<string, unknown>[] }
    expect(offerCatalog.itemListElement).toHaveLength(4)
    const byName = new Map(offerCatalog.itemListElement.map((o) => [String(o.name), o]))

    const embedOffer = byName.get('Non-Exclusive Embed License')!
    expect(embedOffer.price).toBe('500')
    expect(embedOffer.priceCurrency).toBe('USD')
    expect(embedOffer.availability).toBe('https://schema.org/InStock')
    expect(embedOffer.url).toBe(`${siteConfig.url}/licensing#pricing`)
    expect(embedOffer.priceSpecification).toEqual({
      '@type': 'PriceSpecification',
      minPrice: 500,
      maxPrice: 900,
      priceCurrency: 'USD',
    })

    const whitelabelOffer = byName.get('Branded Whitelabel Reskin')!
    expect(whitelabelOffer.price).toBe('1500')
    expect(whitelabelOffer.priceCurrency).toBe('USD')
    expect(whitelabelOffer.availability).toBe('https://schema.org/InStock')
    expect(whitelabelOffer.priceSpecification).toEqual({
      '@type': 'PriceSpecification',
      minPrice: 1500,
      maxPrice: 2500,
      priceCurrency: 'USD',
    })

    const customOffer = byName.get('Custom Interactive + API Hook')!
    expect(customOffer.price).toBe('3000')
    expect(customOffer.priceCurrency).toBe('USD')
    expect(customOffer.availability).toBe('https://schema.org/InStock')
    expect(customOffer.priceSpecification).toEqual({
      '@type': 'PriceSpecification',
      minPrice: 3000,
      priceCurrency: 'USD',
    })

    const sponsorOffer = byName.get('Static Direct Sponsorship')!
    expect(sponsorOffer.price).toBe('50')
    expect(sponsorOffer.priceCurrency).toBe('USD')
    expect(sponsorOffer.availability).toBe('https://schema.org/InStock')
    expect(sponsorOffer.url).toBe(`${siteConfig.url}/licensing#sponsor`)
    expect(sponsorOffer.priceSpecification).toEqual({
      '@type': 'UnitPriceSpecification',
      minPrice: 50,
      maxPrice: 200,
      priceCurrency: 'USD',
      unitCode: 'WEE',
      unitText: 'week',
    })
  })

  it('/contact renders 450–650 words with 4 inquiry tracks, /licensing link, and mailto links', () => {
    const { doc, main, text, wordCount } = parsePage(<ContactPage />)

    expect(main.getAttribute('data-world')).toBe('garden-hub')
    expect(main.getAttribute('data-hub-page')).toBe('contact')
    expect(doc.querySelectorAll('h1')).toHaveLength(1)
    expect(wordCount).toBeGreaterThanOrEqual(450)
    expect(wordCount).toBeLessThanOrEqual(650)
    expect(text).not.toMatch(/trust nothing/i)

    expect(main.querySelector('a[href="/licensing"]')).not.toBeNull()
    expect(main.querySelector('a[href="/licensing#sponsor"]')).not.toBeNull()
    const mailtos = [...main.querySelectorAll(`a[href^="mailto:${siteConfig.contactEmail}"]`)]
    expect(mailtos.length).toBeGreaterThanOrEqual(5)
  })
})
