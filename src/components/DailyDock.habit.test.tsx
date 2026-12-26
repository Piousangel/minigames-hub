import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { DailyDock } from './DailyDock'
import { GameNavProvider } from '@/components/GameNav'
import { doneKey } from '@/lib/daily/result'

const sendHit = vi.hoisted(() => vi.fn())
vi.mock('@/lib/hit', () => ({ sendHit, visitorId: () => 'v' }))
vi.mock('next/navigation', () => ({ usePathname: () => '/2048' }))

describe('DailyDock — Daily Set progress & Next-Daily Continuum', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-20T12:00:00Z'))
    localStorage.clear()
    sessionStorage.clear()
    sendHit.mockClear()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('shows Daily Set progress from existing keys and provides 1-tap Next Daily Challenge CTA (44px+)', () => {
    localStorage.setItem(
      doneKey('2026-12-20', 'acorn-hop'),
      JSON.stringify({ slug: 'acorn-hop', day: '2026-12-20', primary: { label: 'points', value: 12 }, streak: 1, bloomed: true }),
    )
    render(
      <GameNavProvider slug="2048">
        <DailyDock />
      </GameNavProvider>,
    )
    expect(screen.getByTestId('dock-daily-set')).toHaveTextContent('1/4')
    const nextBtn = screen.getByTestId('dock-next-daily')
    expect(nextBtn.className).toContain('min-h-11')
    expect(nextBtn.getAttribute('href')).toMatch(/^\/[a-z0-9-]+\?ref=next&daily=1$/)
    expect(nextBtn).toHaveTextContent(/Next Daily Challenge:/)
    expect(nextBtn.textContent).not.toMatch(/→/)
    expect(nextBtn.querySelector('svg[data-glyph="chevron"]')).not.toBeNull()
    fireEvent.click(nextBtn)
    expect(sendHit).toHaveBeenCalledWith('2048', 'next_daily')
  })

  it('shows All Dailies Complete! badge when 4/4 cleared and copies spoiler-free daily run digest', async () => {
    for (const slug of ['fence-garden', 'slime-slide', 'plop-landing', 'acorn-hop']) {
      localStorage.setItem(
        doneKey('2026-12-20', slug),
        JSON.stringify({ slug, day: '2026-12-20', primary: { label: 'points', value: 12 }, streak: 1, bloomed: true }),
      )
    }
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

    render(
      <GameNavProvider slug="2048">
        <DailyDock />
      </GameNavProvider>,
    )

    expect(screen.getByTestId('dock-daily-set')).toHaveTextContent('4/4')
    expect(screen.getByTestId('dock-daily-complete')).toHaveTextContent('All Dailies Complete!')
    const copyBtn = screen.getByTestId('dock-copy-daily')
    expect(copyBtn.className).toContain('min-h-11')

    await act(async () => {
      fireEvent.click(copyBtn)
    })

    expect(writeText).toHaveBeenCalledTimes(1)
    const digest = writeText.mock.calls[0][0] as string
    expect(digest).toContain('🌻🌻🌻🌻 4/4 Daily Gardens Cleared — All Dailies Complete!')
    expect(digest).toContain('https://quickminigames.site/daily')
    expect(screen.getByTestId('dock-copy-status')).toHaveTextContent(/Copied spoiler-free daily run/i)
  })

  it('falls back to readonly textarea when clipboard copy is blocked in DailyDock', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('blocked')) },
      configurable: true,
    })
    document.execCommand = vi.fn().mockReturnValue(false)

    render(
      <GameNavProvider slug="2048">
        <DailyDock />
      </GameNavProvider>,
    )

    await act(async () => {
      fireEvent.click(screen.getByTestId('dock-copy-daily'))
    })

    const ta = screen.getByTestId('dock-copy-fallback') as HTMLTextAreaElement
    expect(ta.readOnly).toBe(true)
    expect(ta.value).toContain('0/4 Daily Gardens Cleared')
    expect(ta.value).toContain('https://quickminigames.site/daily')
    expect(screen.getByTestId('dock-copy-status')).toHaveTextContent(/Clipboard unavailable/i)
  })
})
