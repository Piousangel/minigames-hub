import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { WhiteLabelSandbox } from './WhiteLabelSandbox'
import { LicenseBriefBuilder } from './LicenseBriefBuilder'
import { LicensingSelectionProvider } from './LicensingSelectionContext'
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
  })

  it('renders PACKFORGE standalone ZIP preview by default with tech specs and zero broken iframes or Trust Nothing', () => {
    render(<WhiteLabelSandbox />)

    expect(screen.getByTestId('whitelabel-frame').getAttribute('data-game')).toBe('packforge')
    expect(screen.getByTestId('sandbox-zip-preview')).toBeInTheDocument()
    expect(screen.queryByTestId('sandbox-live-iframe')).toBeNull()

    const specs = screen.getByTestId('sandbox-tech-specs').textContent ?? ''
    expect(specs).toContain('52.4 KB verified standalone ZIP')
    expect(specs).toContain('0 external CDN')
    expect(specs).toContain('60fps')
    expect(specs).toContain('48h embed')
    expect(document.body.textContent ?? '').not.toMatch(/trust nothing/i)
  })

  it('mounts a live same-origin iframe for all 5 hub originals and ZIP preview card for standalone bundles', () => {
    render(<WhiteLabelSandbox />)

    for (const slug of ['sunflower-drop', 'fence-garden', 'plop-landing', 'slime-slide', 'moss-isle']) {
      fireEvent.click(screen.getByTestId(`sandbox-title-${slug}`))
      const iframe = screen.getByTestId('sandbox-live-iframe')
      expect(iframe.getAttribute('src')).toBe(`/${slug}`)
      expect(screen.queryByTestId('sandbox-zip-preview')).toBeNull()
    }

    fireEvent.click(screen.getByTestId('sandbox-title-sandlab-blitz'))
    expect(screen.getByTestId('sandbox-zip-preview')).toBeInTheDocument()
    expect(screen.queryByTestId('sandbox-live-iframe')).toBeNull()
    expect(screen.getByTestId('sandbox-tech-specs').textContent).toContain('97.4 KB')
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

  it('copies the embed snippet to clipboard and handles clipboard unavailability cleanly', async () => {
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
    expect(copied).toContain('/fence-garden')
    expect(copied).toContain('window.addEventListener("message"')
    expect(copied).toContain('qg:session_complete')

    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    })
    fireEvent.click(screen.getByTestId('sandbox-copy-snippet'))
    expect(screen.getByRole('status').textContent).toContain('Clipboard unavailable')
  })

  it('synchronizes WhiteLabelSandbox and LicenseBriefBuilder bidirectionally and clears stale Prefilled badge on manual edit', () => {
    render(
      <LicensingSelectionProvider initialGame="sunflower-drop">
        <WhiteLabelSandbox />
        <LicenseBriefBuilder />
      </LicensingSelectionProvider>,
    )

    // Both start synced to Sunflower Drop with Prefilled badge visible
    expect(screen.getByTestId('sandbox-live-iframe').getAttribute('src')).toBe('/sunflower-drop')
    expect(screen.getByTestId('brief-subject').textContent).toContain('— Sunflower Drop')
    expect(screen.getByTestId('brief-prefill-note').textContent).toContain('Prefilled: Sunflower Drop')

    // Sandbox -> Brief Builder sync (and clears stale Prefilled badge)
    fireEvent.click(screen.getByTestId('sandbox-title-moss-isle'))
    expect(screen.getByTestId('sandbox-live-iframe').getAttribute('src')).toBe('/moss-isle')
    expect(screen.getByTestId('brief-subject').textContent).toContain('— Moss Isle')
    expect(decodeURIComponent(screen.getByTestId('brief-mailto').getAttribute('href') ?? '')).toContain('Moss Isle')
    expect(screen.queryByTestId('brief-prefill-note')).toBeNull()

    // Brief Builder -> Sandbox sync
    fireEvent.click(screen.getByRole('button', { name: 'Plop Landing' }))
    expect(screen.getByTestId('sandbox-live-iframe').getAttribute('src')).toBe('/plop-landing')
    expect(screen.getByTestId('brief-preview').textContent).toContain('Moss Isle, Plop Landing')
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
    expect(snippet).toContain('src="https://quickminigames.site/sunflower-drop"')
    expect(snippet).toContain('max-width:390px')
    expect(snippet).toContain('Dark Brand')
    expect(snippet).not.toMatch(/trust.?nothing/i)
  })
})
