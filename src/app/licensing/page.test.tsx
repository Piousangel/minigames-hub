import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import LicensingPage from './page'
import ContactPage from '@/app/contact/page'
import { siteConfig } from '@/lib/siteConfig'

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

    // Structured JSON-LD contains Service, FAQPage, BreadcrumbList
    const ldNode = doc.querySelector('script[type="application/ld+json"]')
    expect(ldNode).not.toBeNull()
    const ld = JSON.parse(ldNode!.textContent!) as { '@graph': { '@type': string }[] }
    const types = ld['@graph'].map((n) => n['@type'])
    expect(types).toContain('Service')
    expect(types).toContain('FAQPage')
    expect(types).toContain('BreadcrumbList')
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
