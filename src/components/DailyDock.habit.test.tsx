import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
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
})
