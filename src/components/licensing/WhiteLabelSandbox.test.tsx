import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import Link from 'next/link'
import { WhiteLabelSandbox } from './WhiteLabelSandbox'
import { LicenseBriefBuilder } from './LicenseBriefBuilder'
import { LicensingSelectionProvider } from './LicensingSelectionContext'
import { EmbedModeBridge } from './EmbedModeBridge'
import {
  MAX_SDK_LOG_ENTRIES,
  buildEmbedSnippet,
  getViewportPreset,
  getWhitelabelTheme,
  parseSdkPostMessage,
} from '@/lib/licensing/sandbox'
import { CATALOG_TITLES } from '@/lib/licensing/catalog'

describe('WhiteLabelSandbox & bidirectional licensing sync', () => {
  const originalClipboard = navigator.clipboard

  afterEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: originalClipboard,
    })
    document.documentElement.removeAttribute('data-embed')
    window.history.replaceState({}, '', '/')
  })

  it('defaults to playable HALVE IT live iframe, keeps PACKFORGE as tab #2 (ZIP Spec) with 5x4 synergy grid, and exposes zero Trust Nothing (M1/L2)', () => {
    render(<WhiteLabelSandbox />)

    // Playable-first default: HALVE IT live iframe loads immediately on entry
    expect(screen.getByTestId('whitelabel-frame').getAttribute('data-game')).toBe('halve-it')
    expect(screen.getByTestId('sandbox-live-iframe').getAttribute('src')).toBe('/halve-it?embed=1')
    expect(screen.queryByTestId('sandbox-zip-preview')).toBeNull()

    // PACKFORGE is tab #2 with "ZIP Spec" badge
    const titleButtons = screen.getAllByTestId(/^sandbox-title-/)
    expect(titleButtons[0].getAttribute('data-testid')).toBe('sandbox-title-halve-it')
    expect(titleButtons[1].getAttribute('data-testid')).toBe('sandbox-title-packforge')
    expect(titleButtons[1].textContent).toContain('ZIP Spec')

    // Selecting PACKFORGE shows the 5x4 synergy grid ZIP Spec preview cleanly
    fireEvent.click(screen.getByTestId('sandbox-title-packforge'))
    expect(screen.getByTestId('whitelabel-frame').getAttribute('data-game')).toBe('packforge')
    const zipPreview = screen.getByTestId('sandbox-zip-preview')
    expect(zipPreview).toBeInTheDocument()
    expect(screen.getByTestId('sandbox-zip-visual')).toBeInTheDocument()
    expect(screen.getByTestId('sandbox-zip-visual').textContent).toContain('5×4 Backpack Synergy Grid')
    expect(screen.queryByTestId('sandbox-live-iframe')).toBeNull()

    // M1: ZIP stage container uses minHeight without fixed height or overflow-hidden clipping
    const stageWrapper = zipPreview.parentElement!
    expect(stageWrapper.style.minHeight).toBe('360px')
    expect(stageWrapper.style.height).toBe('')
    expect(stageWrapper.className).not.toContain('overflow-hidden')

    const specs = screen.getByTestId('sandbox-tech-specs').textContent ?? ''
    expect(specs).toContain('57.3 KB portal ZIP')
    expect(specs).toContain('QuickGamesBridge v1.1.0')
    expect(specs).toContain('52.4 KB standalone build')
    expect(specs).toContain('0 external CDN')
    expect(specs).toContain('60fps')
    expect(specs).toContain('48h embed')
    expect(document.body.textContent ?? '').not.toMatch(/trust nothing/i)

    // L2: 1-click "Try live iframe (Sunflower Drop)" CTA switches immediately to live ?embed=1 iframe
    fireEvent.click(screen.getByTestId('sandbox-try-live-cta'))
    expect(screen.getByTestId('sandbox-live-iframe').getAttribute('src')).toBe('/sunflower-drop?embed=1')
  })

  it('mounts a live ?embed=1 same-origin iframe for Daily Precision Trilogy (HALVE IT, TRUE HUE, DEAD LEVEL) and all 5 hub originals without unverified ~KB estimates (M2/M3)', () => {
    render(<WhiteLabelSandbox />)

    for (const slug of ['halve-it', 'true-hue', 'dead-level']) {
      fireEvent.click(screen.getByTestId(`sandbox-title-${slug}`))
      const iframe = screen.getByTestId('sandbox-live-iframe')
      expect(iframe.getAttribute('src')).toBe(`/${slug}?embed=1`)
      expect(screen.queryByTestId('sandbox-zip-preview')).toBeNull()
      const specText = screen.getByTestId('sandbox-tech-specs').textContent ?? ''
      expect(specText).toContain('QuickGamesBridge v1.1.0')
      expect(specText).toContain('CLS 0.0000')
    }

    for (const slug of ['sunflower-drop', 'fence-garden', 'plop-landing', 'slime-slide', 'moss-isle']) {
      fireEvent.click(screen.getByTestId(`sandbox-title-${slug}`))
      const iframe = screen.getByTestId('sandbox-live-iframe')
      expect(iframe.getAttribute('src')).toBe(`/${slug}?embed=1`)
      expect(screen.queryByTestId('sandbox-zip-preview')).toBeNull()

      const specText = screen.getByTestId('sandbox-tech-specs').textContent ?? ''
      expect(specText).toContain('Custom standalone build (zero external CDN)')
      expect(specText).not.toMatch(/~\d+\s*KB/i)
    }

    fireEvent.click(screen.getByTestId('sandbox-title-sandlab-blitz'))
    expect(screen.getByTestId('sandbox-zip-preview')).toBeInTheDocument()
    expect(screen.queryByTestId('sandbox-live-iframe')).toBeNull()
    expect(screen.getByTestId('sandbox-tech-specs').textContent).toContain('97.4 KB')

    // Wave 3 PR #1021 residual Low 1 regression: Sandlab Blitz must render its own Granular Reaction Matrix, never PACKFORGE_GRID_CELLS
    const visual = screen.getByTestId('sandbox-zip-visual')
    expect(visual.getAttribute('data-matrix-kind')).toBe('sandlab-blitz')
    const visualText = visual.textContent ?? ''
    expect(visualText).toContain('Granular Reaction Matrix')
    expect(visualText).toContain('14 Elements · 60fps')
    for (const elem of ['SAND', 'WATER', 'FIRE', 'STEAM', 'SEED', 'OIL', 'LAVA', 'ACID', 'ICE', 'GLASS']) {
      expect(visualText, `missing Sandlab element ${elem}`).toContain(elem)
    }
    for (const packforgeLabel of ['SWD', 'AXE', 'SHD', 'BOW', 'POT', 'KEY', 'GEM', 'ORB', 'RUN', 'DAG']) {
      expect(visualText, `PACKFORGE label ${packforgeLabel} leaked into Sandlab Blitz`).not.toContain(packforgeLabel)
    }
  })

  it('shows contextual utm_source=hub_game sandbox banner cleanly and ignores direct or XSS utm values', () => {
    const { unmount } = render(
      <LicensingSelectionProvider initialGame="sunflower-drop" initialUtmSource="hub_game">
        <WhiteLabelSandbox />
      </LicensingSelectionProvider>,
    )
    const banner = screen.getByTestId('sandbox-utm-banner')
    expect(banner.textContent).toContain('Arrived from a live game page')
    expect(banner.textContent).toContain('Sunflower Drop')
    unmount()

    const { unmount: unmountCatalog } = render(
      <LicensingSelectionProvider initialUtmSource="hub_game">
        <WhiteLabelSandbox />
      </LicensingSelectionProvider>,
    )
    expect(screen.getByTestId('sandbox-utm-banner').textContent).toContain('Arrived from Quick MiniGames')
    unmountCatalog()

    for (const raw of [null, 'other', '<script>alert(1)</script>', 'trust-nothing']) {
      const { unmount: unmountOther } = render(
        <LicensingSelectionProvider initialGame="sunflower-drop" initialUtmSource={raw}>
          <WhiteLabelSandbox />
        </LicensingSelectionProvider>,
      )
      expect(screen.queryByTestId('sandbox-utm-banner')).toBeNull()
      expect(document.body.innerHTML).not.toContain('<script>')
      unmountOther()
    }
  })

  it('switches viewports (Mobile 9:16, Tablet 4:3, Desktop 16:9) and whitelabel themes live', () => {
    render(<WhiteLabelSandbox initialGame="sunflower-drop" />)

    fireEvent.click(screen.getByTestId('sandbox-viewport-mobile'))
    const frame = screen.getByTestId('whitelabel-frame')
    expect(frame.getAttribute('data-viewport')).toBe('mobile')
    expect(frame.style.maxWidth).toBe('390px')
    expect(screen.getByTestId('sandbox-embed-snippet').textContent).toContain('max-width:390px')

    fireEvent.click(screen.getByTestId('sandbox-viewport-tablet'))
    expect(frame.getAttribute('data-viewport')).toBe('tablet')
    expect(frame.style.maxWidth).toBe('768px')

    fireEvent.click(screen.getByTestId('sandbox-viewport-desktop'))
    expect(frame.getAttribute('data-viewport')).toBe('desktop')
    expect(frame.style.maxWidth).toBe('100%')

    fireEvent.click(screen.getByTestId('sandbox-theme-dark-brand'))
    expect(frame.getAttribute('data-theme')).toBe('dark-brand')
    expect(screen.getByTestId('whitelabel-header').textContent).toContain('NOVA APP')
    expect(screen.getByTestId('sandbox-embed-snippet').textContent).toContain('Dark Brand')

    fireEvent.click(screen.getByTestId('sandbox-theme-newsroom-editorial'))
    expect(frame.getAttribute('data-theme')).toBe('newsroom-editorial')
    expect(screen.getByTestId('whitelabel-header').textContent).toContain('THE DAILY BRIEF')

    fireEvent.click(screen.getByTestId('sandbox-theme-edtech-calm'))
    expect(frame.getAttribute('data-theme')).toBe('edtech-calm')
    expect(screen.getByTestId('whitelabel-header').textContent).toContain('NORTHSTAR LEARN')
  })

  it('logs simulated SDK events, caps in-memory log at 20 entries, and enforces strict same-origin postMessage', () => {
    render(<WhiteLabelSandbox initialGame="sunflower-drop" />)

    // Honest SDK adapter notice is displayed
    expect(screen.getByTestId('sdk-event-console').textContent).toContain('QuickGamesBridge')

    fireEvent.click(screen.getByTestId('sdk-sim-play'))
    fireEvent.click(screen.getByTestId('sdk-sim-score'))
    fireEvent.click(screen.getByTestId('sdk-sim-complete'))

    const logText = screen.getByTestId('sdk-event-log').textContent ?? ''
    expect(logText).toContain('qg:session_start')
    expect(logText).toContain('qg:score_update')
    expect(logText).toContain('score=150')
    expect(logText).toContain('qg:session_complete')

    // Valid same-origin postMessage is accepted
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: window.location.origin,
          data: { type: 'qg:score_update', game: 'sunflower-drop', score: 999 },
        }),
      )
    })
    expect(screen.getByTestId('sdk-event-log').textContent).toContain('score=999')

    // Cross-origin postMessage is strictly rejected
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: 'https://evil.example',
          data: { type: 'qg:score_update', game: 'sunflower-drop', score: 77777 },
        }),
      )
    })
    expect(screen.getByTestId('sdk-event-log').textContent).not.toContain('77777')

    // Trust Nothing & XSS payloads are strictly rejected even from same-origin
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: window.location.origin,
          data: { type: 'qg:score_update', game: 'trust-nothing', score: 88888 },
        }),
      )
    })
    expect(screen.getByTestId('sdk-event-log').textContent).not.toContain('88888')
    expect(screen.getByTestId('sdk-event-log').textContent).not.toMatch(/trust.?nothing/i)

    // Cap at MAX_SDK_LOG_ENTRIES (20)
    for (let i = 0; i < 25; i++) {
      fireEvent.click(screen.getByTestId('sdk-sim-score'))
    }
    expect(screen.getByTestId('sdk-event-log').querySelectorAll('li')).toHaveLength(MAX_SDK_LOG_ENTRIES)

    // Reset clears back to a single qg:ready entry
    fireEvent.click(screen.getByTestId('sdk-sim-reset'))
    const resetItems = screen.getByTestId('sdk-event-log').querySelectorAll('li')
    expect(resetItems).toHaveLength(1)
    expect(resetItems[0].textContent).toContain('qg:ready')
  })

  it('copies the honest licensed-bundle embed snippet to clipboard and handles clipboard unavailability cleanly', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    render(<WhiteLabelSandbox initialGame="fence-garden" />)
    fireEvent.click(screen.getByTestId('sandbox-copy-snippet'))

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1)
    })
    const copied = writeText.mock.calls[0][0] as string
    expect(copied).toContain('https://your-domain.example/licensed-bundle/fence-garden/index.html')
    expect(copied).toContain('QuickGamesBridge')
    expect(copied).toContain('window.addEventListener("message"')
    expect(copied).toContain('qg:session_complete')

    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    // Copy Live ?embed=1 Test URL button copies active live game's ?embed=1 URL
    fireEvent.click(screen.getByTestId('sandbox-copy-embed-url'))
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(2)
    })
    expect(writeText.mock.calls[1][0]).toBe('https://quickminigames.site/fence-garden?embed=1')
    expect(screen.getByRole('status').textContent).toContain('https://quickminigames.site/fence-garden?embed=1')

    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    })
    fireEvent.click(screen.getByTestId('sandbox-copy-snippet'))
    expect(screen.getByRole('status').textContent).toContain('Clipboard unavailable')
  })

  it('synchronizes WhiteLabelSandbox and LicenseBriefBuilder bidirectionally, clears stale Prefilled badge, and re-applies same ?game= link click (L1)', () => {
    render(
      <LicensingSelectionProvider initialGame="sunflower-drop">
        <WhiteLabelSandbox />
        <LicenseBriefBuilder />
        <Link data-testid="same-game-catalog-link" href="/licensing?game=sunflower-drop#brief-builder">
          License Sunflower Drop again
        </Link>
      </LicensingSelectionProvider>,
    )

    // Both start synced to Sunflower Drop with Prefilled badge visible
    expect(screen.getByTestId('sandbox-live-iframe').getAttribute('src')).toBe('/sunflower-drop?embed=1')
    expect(screen.getByTestId('brief-subject').textContent).toContain('— Sunflower Drop')
    expect(screen.getByTestId('brief-prefill-note').textContent).toContain('Prefilled: Sunflower Drop')

    // Sandbox -> Brief Builder sync (and clears stale Prefilled badge)
    fireEvent.click(screen.getByTestId('sandbox-title-moss-isle'))
    expect(screen.getByTestId('sandbox-live-iframe').getAttribute('src')).toBe('/moss-isle?embed=1')
    expect(screen.getByTestId('brief-subject').textContent).toContain('— Moss Isle')
    expect(decodeURIComponent(screen.getByTestId('brief-mailto').getAttribute('href') ?? '')).toContain('Moss Isle')
    expect(screen.queryByTestId('brief-prefill-note')).toBeNull()

    // L1: Clicking the same ?game=sunflower-drop link after manual switch re-selects Sunflower Drop
    fireEvent.click(screen.getByTestId('same-game-catalog-link'))
    expect(screen.getByTestId('sandbox-live-iframe').getAttribute('src')).toBe('/sunflower-drop?embed=1')
    expect(screen.getByTestId('brief-subject').textContent).toContain('— Sunflower Drop')
    expect(screen.getByTestId('brief-prefill-note').textContent).toContain('Prefilled: Sunflower Drop')

    // Brief Builder -> Sandbox sync
    fireEvent.click(screen.getByRole('button', { name: 'Plop Landing' }))
    expect(screen.getByTestId('sandbox-live-iframe').getAttribute('src')).toBe('/plop-landing?embed=1')
    expect(screen.getByTestId('brief-preview').textContent).toContain('Sunflower Drop, Plop Landing')
  })

  it('EmbedModeBridge toggles data-embed="1" and posts strict same-origin qg:ready only when ?embed=1 (M2)', () => {
    const postMessageSpy = vi.fn()
    const originalParent = window.parent
    Object.defineProperty(window, 'parent', {
      configurable: true,
      value: { postMessage: postMessageSpy },
    })

    try {
      // Without ?embed=1: does nothing
      window.history.replaceState({}, '', '/sunflower-drop')
      const { unmount } = render(<EmbedModeBridge slug="sunflower-drop" />)
      expect(document.documentElement.getAttribute('data-embed')).toBeNull()
      expect(postMessageSpy).not.toHaveBeenCalled()
      unmount()

      // With ?embed=1: enables data-embed="1" and posts qg:ready to window.location.origin (never "*")
      window.history.replaceState({}, '', '/sunflower-drop?embed=1')
      const { unmount: unmountEmbed } = render(<EmbedModeBridge slug="sunflower-drop" />)
      expect(document.documentElement.getAttribute('data-embed')).toBe('1')
      expect(postMessageSpy).toHaveBeenCalledTimes(1)
      expect(postMessageSpy).toHaveBeenCalledWith(
        { type: 'qg:ready', game: 'sunflower-drop', version: '1.0' },
        window.location.origin,
      )
      expect(postMessageSpy.mock.calls[0][1]).not.toBe('*')
      unmountEmbed()
      expect(document.documentElement.getAttribute('data-embed')).toBeNull()
    } finally {
      Object.defineProperty(window, 'parent', {
        configurable: true,
        value: originalParent,
      })
    }
  })

  it('pure parseSdkPostMessage and buildEmbedSnippet defend against cross-origin, XSS, and trust-nothing', () => {
    const origin = 'https://quickminigames.site'
    expect(parseSdkPostMessage({ type: 'qg:ready', game: 'sunflower-drop' }, origin, origin)).toEqual({
      type: 'qg:ready',
      game: 'sunflower-drop',
      version: '1.0',
    })
    expect(parseSdkPostMessage({ type: 'qg:ready', game: 'sunflower-drop' }, 'https://evil.com', origin)).toBeNull()
    expect(parseSdkPostMessage({ type: 'qg:ready', game: 'trust-nothing' }, origin, origin)).toBeNull()
    expect(parseSdkPostMessage({ type: 'qg:ready', game: 'TRUST_NOTHING' }, origin, origin)).toBeNull()
    expect(parseSdkPostMessage({ type: 'evil:exec', game: 'sunflower-drop' }, origin, origin)).toBeNull()
    expect(parseSdkPostMessage('<script>alert(1)</script>', origin, origin)).toBeNull()
    expect(parseSdkPostMessage(['qg:ready'], origin, origin)).toBeNull()

    const snippet = buildEmbedSnippet({
      title: CATALOG_TITLES.find((c) => c.id === 'sunflower-drop')!,
      theme: getWhitelabelTheme('dark-brand'),
      viewport: getViewportPreset('mobile'),
    })
    expect(snippet).toContain('src="https://your-domain.example/licensed-bundle/sunflower-drop/index.html"')
    expect(snippet).toContain('QuickGamesBridge')
    expect(snippet).toContain('max-width:390px')
    expect(snippet).toContain('Dark Brand')
    expect(snippet).not.toMatch(/trust.?nothing/i)
  })
})
