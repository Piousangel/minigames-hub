import { describe, expect, it, vi, afterEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { LicenseBriefBuilder } from './LicenseBriefBuilder'
import { GameLicensingBridge } from './GameLicensingBridge'
import {
  CATALOG_TITLES,
  buildLicenseBrief,
  buildMailtoHref,
  isLicensableHubGame,
  licensingHrefForGame,
  normalizeLicensingGameSlug,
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

  it('builds a valid prefilled mailto brief by default with zero Trust Nothing references', () => {
    render(<LicenseBriefBuilder />)

    const mailto = screen.getByTestId('brief-mailto')
    const href = mailto.getAttribute('href') ?? ''
    expect(href).toMatch(new RegExp(`^mailto:${siteConfig.contactEmail.replace('.', '\\.')}\\?subject=`))
    expect(decodeURIComponent(href)).toContain('[HTML5 Licensing] Embed License ($500–$900) — PACKFORGE')
    expect(screen.getByTestId('brief-preview').textContent).toContain('Interested Title(s): PACKFORGE')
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
    expect(preview).toContain('PACKFORGE, Fence Garden')
    expect(preview).toContain('Target Timeline: ASAP (48h–1 week)')
    expect(preview).toContain('Company / Project: Acme Studio')
    expect(preview).toContain('Target Domain / Surface: play.acme.test')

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

  it('shows a helpful fallback status when clipboard API is unavailable', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    })

    render(<LicenseBriefBuilder />)
    fireEvent.click(screen.getByTestId('brief-copy'))

    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain(siteConfig.contactEmail)
    })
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

  it('prefills valid catalog titles from initialGame (including case/whitespace variants)', () => {
    const { rerender } = render(<LicenseBriefBuilder initialGame="sunflower-drop" />)
    expect(screen.getByTestId('brief-prefill-note').textContent).toContain('Sunflower Drop')
    expect(screen.getByTestId('brief-subject').textContent).toContain('— Sunflower Drop')
    expect(screen.getByTestId('brief-preview').textContent).toContain('Interested Title(s): Sunflower Drop')

    rerender(<LicenseBriefBuilder initialGame="  FENCE-GARDEN  " />)
    expect(screen.getByTestId('brief-prefill-note').textContent).toContain('Fence Garden')
    expect(screen.getByTestId('brief-subject').textContent).toContain('— Fence Garden')
  })

  it('blocks trust-nothing variants and unknown/XSS inputs, safely falling back to default PACKFORGE', () => {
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
      expect(screen.getByTestId('brief-subject').textContent).toContain('— PACKFORGE')
      expect(document.body.textContent ?? '').not.toMatch(/trust nothing/i)
      expect(document.body.innerHTML).not.toContain('<script>')
      expect(document.body.innerHTML).not.toContain('onerror=')
      unmount()
    }

    expect(normalizeLicensingGameSlug('trust-nothing')).toBe('')
    expect(isLicensableHubGame('trust-nothing')).toBe(false)
    expect(licensingHrefForGame('trust-nothing')).toBeNull()
  })

  it('GameLicensingBridge renders /licensing?game=<slug> only for live licensable hub originals', () => {
    for (const slug of ['sunflower-drop', 'fence-garden', 'plop-landing', 'slime-slide', 'moss-isle']) {
      const { unmount } = render(<GameLicensingBridge slug={slug} />)
      const link = screen.getByTestId('game-licensing-link')
      expect(link.getAttribute('href')).toBe(`/licensing?game=${slug}`)
      unmount()
    }

    for (const nonHub of ['trust-nothing', '2048', 'packforge', 'nonexistent']) {
      const { container, unmount } = render(<GameLicensingBridge slug={nonHub} />)
      expect(container.firstChild).toBeNull()
      unmount()
    }
  })
})
