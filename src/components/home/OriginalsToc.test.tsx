import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { doneKey } from '@/lib/daily/result'
import { OriginalsToc, type TocGame } from './OriginalsToc'

vi.mock('next/navigation', () => ({ usePathname: () => '/' }))

const GAMES: TocGame[] = [
  { slug: 'slime-slide', title: 'Slime Slide' },
  { slug: 'plop-landing', title: 'Plop Landing' },
  { slug: 'acorn-hop', title: 'Acorn Hop' },
]

const NOW = new Date('2026-12-20T12:00:00Z')

describe('OriginalsToc — Today’s Daily Set rhythm strip', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    localStorage.clear()
  })
  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('renders fixed-height Daily Set strip in static SSR and keeps exactly 3 links in originals-toc', () => {
    const html = renderToStaticMarkup(<OriginalsToc games={GAMES} />)
    expect(html).toContain('Today’s Daily Set:')
    expect(html).toContain('0/4')
    expect(html).toContain('--:--:--')
    expect(html).toContain('h-8')
  })

  it('reads existing Fence Garden + garden:done keys (zero writes) and updates count & countdown', () => {
    localStorage.setItem(
      doneKey('2026-12-20', 'fence-garden'),
      JSON.stringify({ slug: 'fence-garden', day: '2026-12-20', primary: { label: 'gardens fenced', value: 1 }, streak: 1, bloomed: true }),
    )
    localStorage.setItem(
      doneKey('2026-12-20', 'plop-landing'),
      JSON.stringify({ slug: 'plop-landing', day: '2026-12-20', primary: { label: 'points', value: 42 }, streak: 2, bloomed: true }),
    )
    const setSpy = vi.spyOn(Storage.prototype, 'setItem')
    render(<OriginalsToc games={GAMES} />)
    expect(setSpy).not.toHaveBeenCalled()
    expect(screen.getByTestId('home-daily-set-count')).toHaveTextContent('2/4')
    const resetEl = screen.getByTestId('home-daily-reset')
    expect(resetEl).toHaveTextContent(/UTC reset in \d\d:\d\d:\d\d/)
    expect(resetEl.getAttribute('title')).toMatch(/Slime Slide/i)
    expect(screen.getByTestId('originals-toc').querySelectorAll('a')).toHaveLength(3)
    // Narrow 360px mobile polish: compact padding/font classes prevent count truncation and horizontal overflow
    expect(screen.getByTestId('home-daily-set').className).toContain('px-2')
    expect(screen.getByTestId('home-daily-set').className).toContain('text-[11px]')
    setSpy.mockRestore()
  })
})
