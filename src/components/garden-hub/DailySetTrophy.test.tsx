import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'
import { GARDEN_DONE_EVENT, doneKey } from '@/lib/daily/result'
import { DailySetTrophy } from './DailySetTrophy'

vi.mock('next/navigation', () => ({ usePathname: () => '/daily' }))

const NOW = new Date('2026-12-26T12:00:00Z')

function markDone(slug: string, day = '2026-12-26') {
  localStorage.setItem(
    doneKey(day, slug),
    JSON.stringify({ slug, day, primary: { label: 'points', value: 10 }, streak: 1, bloomed: true }),
  )
}

function stubAudio() {
  const start = vi.fn()
  const stop = vi.fn()
  const connect = vi.fn().mockReturnThis()
  const mockCtx = {
    state: 'running',
    currentTime: 0,
    destination: {},
    close: vi.fn().mockResolvedValue(undefined),
    createGain: vi.fn(() => ({
      gain: { value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect,
    })),
    createOscillator: vi.fn(() => ({
      type: 'sine',
      frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect,
      start,
      stop,
    })),
  }
  vi.stubGlobal('AudioContext', vi.fn(() => mockCtx))
  return { start, stop, mockCtx }
}

describe('DailySetTrophy', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('renders SSR-safe static markup with 0/4 count, 4 stamp slots, UTC placeholder, and 44px Copy Daily Run button', () => {
    markDone('fence-garden')
    const html = renderToStaticMarkup(<DailySetTrophy />)
    expect(html).toContain('0/4')
    expect(html).toContain('Daily Gardens Cleared')
    expect(html).toContain('--:--:--')
    expect(html).toContain('Copy Daily Run')
    expect(html).toContain('min-h-11')
  })

  it('hydrates cleanly with zero React hydration mismatches and zero storage writes', async () => {
    markDone('fence-garden')
    markDone('acorn-hop')
    const html = renderToString(<DailySetTrophy />)
    const container = document.createElement('div')
    container.innerHTML = html
    document.body.appendChild(container)
    const setSpy = vi.spyOn(Storage.prototype, 'setItem')
    const recoverable: unknown[] = []
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    let root: ReturnType<typeof hydrateRoot> | undefined
    try {
      await act(async () => {
        root = hydrateRoot(container, <DailySetTrophy />, { onRecoverableError: (e) => recoverable.push(e) })
      })
      expect(recoverable).toEqual([])
      expect(errors.mock.calls.filter((c) => /hydrat/i.test(String(c[0])))).toEqual([])
      expect(setSpy).not.toHaveBeenCalled()
      expect(container.querySelector('[data-testid="daily-trophy-count"]')?.textContent).toBe('2/4')
    } finally {
      await act(async () => root?.unmount())
      setSpy.mockRestore()
      errors.mockRestore()
      container.remove()
    }
  })

  it('shows All Dailies Complete! celebration state when all 4 daily gardens are cleared', () => {
    for (const slug of ['fence-garden', 'slime-slide', 'plop-landing', 'acorn-hop']) markDone(slug)
    render(<DailySetTrophy />)
    expect(screen.getByTestId('daily-set-trophy')).toHaveAttribute('data-complete', 'true')
    expect(screen.getByTestId('daily-trophy-count')).toHaveTextContent('4/4')
    expect(screen.getByTestId('daily-trophy-badge')).toHaveTextContent('All Dailies Complete!')
    expect(screen.getByTestId('daily-stamp-fence-garden')).toHaveAttribute('data-done', 'true')
    expect(screen.getByTestId('daily-stamp-acorn-hop')).toHaveAttribute('data-done', 'true')
    expect(screen.getByTestId('daily-trophy-countdown')).toHaveTextContent(/UTC reset in \d\d:\d\d:\d\d/)
  })

  it('copies spoiler-free digest + /daily URL on click, plays micro-chime, and updates live toast', async () => {
    markDone('fence-garden')
    markDone('plop-landing')
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const { start } = stubAudio()

    render(<DailySetTrophy />)
    await act(async () => {
      fireEvent.click(screen.getByTestId('daily-copy-run'))
    })

    expect(writeText).toHaveBeenCalledTimes(1)
    const copied = writeText.mock.calls[0][0] as string
    expect(copied).toContain('Quick MiniGames Daily Run · 2026-12-26')
    expect(copied).toContain('🌻🌱🌻🌱 2/4 Daily Gardens Cleared')
    expect(copied).toContain('https://quickminigames.site/daily')
    expect(screen.getByTestId('daily-copy-status')).toHaveTextContent(/Copied spoiler-free daily run/i)
    expect(start).toHaveBeenCalledTimes(2)
  })

  it('respects existing mute preference read-only when copying or advancing milestones', async () => {
    localStorage.setItem('minigames:muted', '1')
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const { start } = stubAudio()
    const setSpy = vi.spyOn(Storage.prototype, 'setItem')

    render(<DailySetTrophy />)
    await act(async () => {
      fireEvent.click(screen.getByTestId('daily-copy-run'))
    })
    expect(start).not.toHaveBeenCalled()
    expect(setSpy).not.toHaveBeenCalled()
    setSpy.mockRestore()
  })

  it('shows readonly textarea fallback containing digest + /daily URL when clipboard is blocked', async () => {
    markDone('slime-slide')
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    })
    document.execCommand = vi.fn().mockReturnValue(false)

    render(<DailySetTrophy />)
    await act(async () => {
      fireEvent.click(screen.getByTestId('daily-copy-run'))
    })

    const ta = screen.getByTestId('daily-copy-fallback') as HTMLTextAreaElement
    expect(ta.readOnly).toBe(true)
    expect(ta.value).toContain('🌱🌻🌱🌱 1/4 Daily Gardens Cleared')
    expect(ta.value).toContain('https://quickminigames.site/daily')
    expect(screen.getByTestId('daily-copy-status')).toHaveTextContent(/Clipboard unavailable/i)
  })

  it('plays milestone chime on in-tab progress increment via garden:done event', () => {
    const { start } = stubAudio()
    render(<DailySetTrophy />)
    expect(start).not.toHaveBeenCalled()
    act(() => {
      markDone('acorn-hop')
      window.dispatchEvent(new CustomEvent(GARDEN_DONE_EVENT))
    })
    expect(screen.getByTestId('daily-trophy-count')).toHaveTextContent('1/4')
    expect(start).toHaveBeenCalledTimes(3)
  })
})
