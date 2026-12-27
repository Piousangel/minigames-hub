import { describe, expect, it, vi, afterEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LicenseBriefBuilder } from './LicenseBriefBuilder'
import { LicensingSelectionProvider } from './LicensingSelectionContext'
import { SelectBriefButton } from './SelectBriefButton'
import { GameLicensingBridge } from './GameLicensingBridge'
import {
  CATALOG_TITLES,
  buildLicenseBrief,
  buildMailtoHref,
  hasGameLicensingBridge,
  isAdditionalFlagshipBridgeGame,
  isLicensableHubGame,
  licensingCatalogBridgeHref,
  licensingHrefForGame,
  licensingSandboxHrefForGame,
  normalizeLicensingGameSlug,
  parseLicensingUtmSource,
  resolveLicensableTitle,
} from '@/lib/licensing/catalog'
import { siteConfig } from '@/lib/siteConfig'

describe('LicenseBriefBuilder', () => {
  const originalClipboard = navigator.clipboard

  afterEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: originalClipboard,
    })
  })

  it('builds a valid prefilled mailto, Gmail Web, and Outlook Web brief by default with zero Trust Nothing references', () => {
    render(<LicenseBriefBuilder />)

    const mailto = screen.getByTestId('brief-mailto')
    const href = mailto.getAttribute('href') ?? ''
    expect(href).toMatch(new RegExp(`^mailto:${siteConfig.contactEmail.replace('.', '\\.')}\\?subject=`))
    expect(decodeURIComponent(href)).toContain('[HTML5 Licensing] Embed License ($500–$900) — HALVE IT (23.2 KB Portal ZIP)')
    expect(screen.getByTestId('brief-preview').textContent).toContain('Interested Title(s): HALVE IT (23.2 KB Portal ZIP)')

    const gmail = screen.getByTestId('brief-gmail')
    expect(gmail.getAttribute('target')).toBe('_blank')
    expect(gmail.getAttribute('rel')).toBe('noopener noreferrer')
    const gmailHref = gmail.getAttribute('href') ?? ''
    expect(gmailHref).toContain('https://mail.google.com/mail/?view=cm&fs=1&to=')
    expect(decodeURIComponent(gmailHref)).toContain(siteConfig.contactEmail)
    expect(decodeURIComponent(gmailHref)).toContain('HALVE IT (23.2 KB Portal ZIP)')

    const outlook = screen.getByTestId('brief-outlook')
    expect(outlook.getAttribute('target')).toBe('_blank')
    expect(outlook.getAttribute('rel')).toBe('noopener noreferrer')
    const outlookHref = outlook.getAttribute('href') ?? ''
    expect(outlookHref).toContain('https://outlook.office.com/mail/deeplink/compose?to=')
    expect(decodeURIComponent(outlookHref)).toContain(siteConfig.contactEmail)
    expect(decodeURIComponent(outlookHref)).toContain('HALVE IT (23.2 KB Portal ZIP)')

    expect(document.body.textContent ?? '').not.toMatch(/trust nothing/i)
  })

  it('switches tiers, toggles titles, and updates optional company/domain live', () => {
    render(<LicenseBriefBuilder />)

    fireEvent.click(screen.getByRole('button', { name: /Branded Whitelabel Reskin/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Fence Garden' }))
    fireEvent.click(screen.getByRole('button', { name: 'ASAP (48h–1 week)' }))
    fireEvent.change(screen.getByLabelText(/Company or project/i), { target: { value: 'Acme Studio' } })
    fireEvent.change(screen.getByLabelText(/Target domain or app/i), { target: { value: 'play.acme.test' } })

    const preview = screen.getByTestId('brief-preview').textContent ?? ''
    expect(screen.getByTestId('brief-subject').textContent).toContain('Whitelabel Reskin ($1,500–$2,500)')
    expect(preview).toContain('HALVE IT (23.2 KB Portal ZIP), Fence Garden')
    expect(preview).toContain('Target Timeline: ASAP (48h–1 week)')
    expect(preview).toContain('Company / Project: Acme Studio')
    expect(preview).toContain('Target Domain / Surface: play.acme.test')
    expect(decodeURIComponent(screen.getByTestId('brief-gmail').getAttribute('href') ?? '')).toContain('Acme Studio')
    expect(decodeURIComponent(screen.getByTestId('brief-outlook').getAttribute('href') ?? '')).toContain('play.acme.test')

    // Direct Sponsor mode swaps title chips for static sponsor slot options
    fireEvent.click(screen.getByRole('button', { name: /Direct Sponsor/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Strategy Guides Section Sponsor' }))
    expect(screen.getByTestId('brief-subject').textContent).toContain('[Direct Sponsor] Strategy Guides Section Sponsor — Acme Studio')
    expect(screen.getByTestId('brief-preview').textContent).toContain('static, tracker-free direct sponsorship')
  })

  it('copies the full brief to clipboard and announces confirmation', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    render(<LicenseBriefBuilder />)
    fireEvent.click(screen.getByTestId('brief-copy'))

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1)
    })
    const copied = writeText.mock.calls[0][0] as string
    expect(copied).toContain(`To: ${siteConfig.contactEmail}`)
    expect(copied).toContain('Subject: [HTML5 Licensing]')
    expect(screen.getByRole('status').textContent).toContain('Brief copied to your clipboard')
  })

  it('shows a helpful fallback status and read-only textarea when clipboard API is unavailable or rejects', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    })

    render(<LicenseBriefBuilder />)
    expect(screen.getByTestId('brief-copy').textContent).toBe('Copy Ready-to-Send Email Brief')
    fireEvent.click(screen.getByTestId('brief-copy'))

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain(siteConfig.contactEmail)
    })
    const fallback = screen.getByTestId('brief-copy-fallback') as HTMLTextAreaElement
    expect(fallback).toBeInTheDocument()
    expect(fallback.readOnly).toBe(true)
    expect(fallback.value).toContain(`To: ${siteConfig.contactEmail}`)
    expect(fallback.value).toContain('Subject: [HTML5 Licensing]')
  })

  it('SelectBriefButton pre-selects daily-precision-trilogy in LicenseBriefBuilder, exits sponsor tier, and scrolls smoothly', () => {
    const scrollIntoView = vi.fn()
    render(
      <LicensingSelectionProvider>
        <SelectBriefButton titleId="daily-precision-trilogy" data-testid="trilogy-select-brief">
          Select in brief builder
        </SelectBriefButton>
        <section id="brief-builder">
          <LicenseBriefBuilder />
        </section>
      </LicensingSelectionProvider>,
    )

    const target = document.getElementById('brief-builder')!
    target.scrollIntoView = scrollIntoView

    // Even if user was on Direct Sponsor tier, clicking Trilogy CTA switches back to licensing and selects the Trilogy
    fireEvent.click(screen.getByRole('button', { name: /Direct Sponsor/i }))
    expect(screen.getByTestId('brief-subject').textContent).toContain('[Direct Sponsor]')

    fireEvent.click(screen.getByTestId('trilogy-select-brief'))

    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('brief-prefill-note').textContent).toContain('Daily Precision Trilogy')
    expect(screen.getByTestId('brief-subject').textContent).toContain(
      'Daily Precision Trilogy (HALVE IT, TRUE HUE, DEAD LEVEL)',
    )
    expect(screen.getByTestId('brief-preview').textContent).toContain(
      'Interested Title(s): Daily Precision Trilogy (HALVE IT, TRUE HUE, DEAD LEVEL)',
    )
    const trilogyChip = screen.getByRole('button', { name: 'Daily Precision Trilogy (3 ZIPs)' })
    expect(trilogyChip.getAttribute('aria-pressed')).toBe('true')
  })

  it('SelectBriefButton pre-selects pricing tiers and direct sponsor in LicenseBriefBuilder and scrolls smoothly', () => {
    const scrollIntoView = vi.fn()
    render(
      <LicensingSelectionProvider>
        <SelectBriefButton tierId="whitelabel" data-testid="tier-select-brief-whitelabel">
          Select in brief builder
        </SelectBriefButton>
        <SelectBriefButton tierId="custom" data-testid="tier-select-brief-custom">
          Select in brief builder
        </SelectBriefButton>
        <SelectBriefButton tierId="embed" data-testid="tier-select-brief-embed">
          Select in brief builder
        </SelectBriefButton>
        <SelectBriefButton tierId="sponsor" data-testid="sponsor-select-brief">
          Configure in builder
        </SelectBriefButton>
        <section id="brief-builder">
          <LicenseBriefBuilder />
        </section>
      </LicensingSelectionProvider>,
    )

    const target = document.getElementById('brief-builder')!
    target.scrollIntoView = scrollIntoView

    fireEvent.click(screen.getByTestId('tier-select-brief-whitelabel'))
    expect(screen.getByTestId('brief-subject').textContent).toContain('Whitelabel Reskin ($1,500–$2,500)')
    expect(screen.getByRole('button', { name: /Branded Whitelabel Reskin/i }).getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(screen.getByTestId('tier-select-brief-custom'))
    expect(screen.getByTestId('brief-subject').textContent).toContain('Custom + API Hook ($3,000+)')
    expect(screen.getByRole('button', { name: /Custom Interactive \+ API Hook/i }).getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(screen.getByTestId('sponsor-select-brief'))
    expect(screen.getByTestId('brief-subject').textContent).toContain('[Direct Sponsor]')
    expect(screen.getByRole('button', { name: /Direct Sponsor/i }).getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(screen.getByTestId('tier-select-brief-embed'))
    expect(screen.getByTestId('brief-subject').textContent).toContain('Embed License ($500–$900)')
    expect(screen.getByRole('button', { name: /Embed License/i }).getAttribute('aria-pressed')).toBe('true')

    expect(scrollIntoView).toHaveBeenCalledTimes(4)
  })

  it('syncs sunflower-drop binary KiB notation (16.51 KiB) in catalog metadata', () => {
    const sunflower = CATALOG_TITLES.find((item) => item.id === 'sunflower-drop')!
    expect(sunflower.bundleNote).toContain('16.9 KB')
    expect(sunflower.bundleNote).toContain('16.51 KiB')
    expect(sunflower.techSpec.bundleFootprint).toContain('16.51 KiB')
  })

  it('catalog & pure brief helpers never expose Trust Nothing and encode mailto cleanly', () => {
    expect(CATALOG_TITLES.map((c) => c.name.toLowerCase()).join(' ')).not.toContain('trust nothing')
    const brief = buildLicenseBrief({
      tier: 'custom',
      titles: ['sunflower-drop', 'moss-isle'],
      sponsorSlot: 'site-card',
      timeline: 'flexible',
      company: 'EduCorp',
      domain: 'edu.example',
    })
    const href = buildMailtoHref(brief.subject, brief.body)
    expect(href.startsWith(`mailto:${siteConfig.contactEmail}?subject=`)).toBe(true)
    expect(brief.body).toContain('Sunflower Drop, Moss Isle')
  })

  it('maps "Recommend best fit" (id recommend) to a human label in mailto subject and body', () => {
    render(<LicenseBriefBuilder />)

    fireEvent.click(screen.getByRole('button', { name: 'Recommend best fit' }))

    const subject = screen.getByTestId('brief-subject').textContent ?? ''
    const preview = screen.getByTestId('brief-preview').textContent ?? ''
    const decodedHref = decodeURIComponent(screen.getByTestId('brief-mailto').getAttribute('href') ?? '')

    expect(subject).toContain('— Recommend best fit')
    expect(subject).not.toMatch(/— recommend\b/)
    expect(preview).toContain('Interested Title(s): Recommend best fit')
    expect(preview).not.toContain('Interested Title(s): recommend')
    expect(decodedHref).toContain('— Recommend best fit')
    expect(decodedHref).toContain('Interested Title(s): Recommend best fit')
    expect(decodedHref).not.toMatch(/\brecommend\b/)
  })

  it('supports selecting Daily Precision Trilogy private evaluation ZIP options in the brief builder', () => {
    render(<LicenseBriefBuilder />)

    fireEvent.click(screen.getByRole('button', { name: 'Daily Precision Trilogy (3 ZIPs)' }))
    fireEvent.click(screen.getByRole('button', { name: 'TRUE HUE (21.5 KB ZIP)' }))

    const preview = screen.getByTestId('brief-preview').textContent ?? ''
    expect(preview).toContain('Daily Precision Trilogy (HALVE IT, TRUE HUE, DEAD LEVEL)')
    expect(preview).toContain('HALVE IT (23.2 KB Portal ZIP)')
    expect(preview).toContain('TRUE HUE (21.5 KB Portal ZIP)')
    expect(document.body.textContent ?? '').not.toMatch(/trust nothing/i)
  })

  it('prefills valid catalog titles from initialGame (including case/whitespace variants)', () => {
    const { rerender } = render(<LicenseBriefBuilder initialGame="sunflower-drop" />)
    expect(screen.getByTestId('brief-prefill-note').textContent).toContain('Sunflower Drop')
    expect(screen.getByTestId('brief-subject').textContent).toContain('— Sunflower Drop')
    expect(screen.getByTestId('brief-preview').textContent).toContain('Interested Title(s): Sunflower Drop')

    rerender(<LicenseBriefBuilder initialGame="  FENCE-GARDEN  " />)
    expect(screen.getByTestId('brief-prefill-note').textContent).toContain('Fence Garden')
    expect(screen.getByTestId('brief-subject').textContent).toContain('— Fence Garden')
  })

  it('blocks trust-nothing variants and unknown/XSS inputs, safely falling back to default HALVE IT', () => {
    const blockedOrInvalid = [
      'trust-nothing',
      'TRUST-NOTHING',
      'trust_nothing',
      'Trust Nothing',
      'unknown-game-999',
      '<script>alert(1)</script>',
      '"><img src=x onerror=alert(1)>',
    ]

    for (const raw of blockedOrInvalid) {
      expect(resolveLicensableTitle(raw), `should reject ${raw}`).toBeNull()
      const { unmount } = render(<LicenseBriefBuilder initialGame={raw} />)
      expect(screen.queryByTestId('brief-prefill-note')).toBeNull()
      expect(screen.getByTestId('brief-subject').textContent).toContain('— HALVE IT (23.2 KB Portal ZIP)')
      expect(document.body.textContent ?? '').not.toMatch(/trust nothing/i)
      expect(document.body.innerHTML).not.toContain('<script>')
      expect(document.body.innerHTML).not.toContain('onerror=')
      unmount()
    }

    expect(normalizeLicensingGameSlug('trust-nothing')).toBe('')
    expect(isLicensableHubGame('trust-nothing')).toBe(false)
    expect(licensingHrefForGame('trust-nothing')).toBeNull()
  })

  it('GameLicensingBridge renders direct sandbox CTA for 5 catalog originals, catalog CTA for 3 flagship originals, and nothing for Trust Nothing or other games', () => {
    for (const slug of ['sunflower-drop', 'fence-garden', 'plop-landing', 'slime-slide', 'moss-isle']) {
      expect(hasGameLicensingBridge(slug)).toBe(true)
      expect(licensingSandboxHrefForGame(slug)).toBe(`/licensing?game=${slug}&utm_source=hub_game#sandbox`)
      const { unmount } = render(<GameLicensingBridge slug={slug} />)
      expect(screen.getByTestId('game-licensing-bridge').getAttribute('data-bridge-variant')).toBe('direct')
      const link = screen.getByTestId('game-licensing-link')
      expect(link.getAttribute('href')).toBe(`/licensing?game=${slug}&utm_source=hub_game#sandbox`)
      expect(link.textContent).toContain('Embed / White-Label This Game')
      expect(screen.getByTestId('game-licensing-trust-badge').textContent).toBe(
        'Zero CDN · Offline-ready · White-label sandbox',
      )
      expect(document.body.textContent ?? '').not.toMatch(/trust nothing/i)
      unmount()
    }

    for (const slug of ['garden-turf', 'sprout-sums', 'acorn-hop']) {
      expect(isLicensableHubGame(slug)).toBe(false)
      expect(isAdditionalFlagshipBridgeGame(slug)).toBe(true)
      expect(hasGameLicensingBridge(slug)).toBe(true)
      expect(licensingCatalogBridgeHref(slug)).toBe('/licensing?utm_source=hub_game#sandbox')
      const { unmount } = render(<GameLicensingBridge slug={slug} />)
      expect(screen.getByTestId('game-licensing-bridge').getAttribute('data-bridge-variant')).toBe('catalog')
      const link = screen.getByTestId('game-licensing-link')
      expect(link.getAttribute('href')).toBe('/licensing?utm_source=hub_game#sandbox')
      expect(link.textContent).toContain('Explore White-Label Catalog')
      expect(screen.getByTestId('game-licensing-trust-badge').textContent).toBe(
        'Zero CDN · Offline-ready · White-label sandbox',
      )
      expect(document.body.textContent ?? '').not.toMatch(/trust nothing/i)
      unmount()
    }

    for (const nonHub of [
      'trust-nothing',
      'TRUST-NOTHING',
      'trust_nothing',
      'Trust Nothing',
      '<script>alert(1)</script>',
      '2048',
      'packforge',
      'nonexistent',
    ]) {
      expect(hasGameLicensingBridge(nonHub), `should exclude ${nonHub}`).toBe(false)
      expect(licensingSandboxHrefForGame(nonHub)).toBeNull()
      expect(licensingCatalogBridgeHref(nonHub)).toBeNull()
      const { container, unmount } = render(<GameLicensingBridge slug={nonHub} />)
      expect(container.firstChild).toBeNull()
      unmount()
    }
  })

  it('parseLicensingUtmSource whitelists only hub_game and rejects arbitrary or XSS strings', () => {
    expect(parseLicensingUtmSource('hub_game')).toBe('hub_game')
    expect(parseLicensingUtmSource('  HUB_GAME  ')).toBe('hub_game')
    for (const bad of [
      null,
      undefined,
      '',
      'google',
      'trust-nothing',
      '<script>alert(1)</script>',
      'hub_game"><img src=x onerror=alert(1)>',
    ]) {
      expect(parseLicensingUtmSource(bad), `should reject utm_source=${String(bad)}`).toBeNull()
    }
  })
})
