import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GameNavProvider } from '@/components/GameNav'
import { recordDoneInBrowser } from '@/lib/daily/result'
import { cellSides, solveHop } from '@/lib/games/fencegarden/engine'
import { dailyPuzzle } from '@/lib/games/fencegarden/daily'
import { progressKey } from '@/lib/games/fencegarden/progress'
import { FenceGarden } from './FenceGarden'

const sendHit = vi.hoisted(() => vi.fn())
vi.mock('@/lib/hit', () => ({ sendHit }))
vi.mock('next/navigation', () => ({ usePathname: () => '/fence-garden' }))

const realMatchMedia = window.matchMedia
const KEY = 'best:fence-garden'
const DAY = '2026-12-20'

function playLine(label: string, line: { to: number; fence: number }[]) {
  const board = screen.getByRole('img', { name: label }) as unknown as SVGSVGElement
  board.getBoundingClientRect = () => ({ left: 0, top: 0, width: 368, height: 368, right: 368, bottom: 368, x: 0, y: 0, toJSON: () => ({}) })
  const at = (cell: number) => ({ clientX: 14 + (cell % 5) * 68 + 34, clientY: 14 + Math.floor(cell / 5) * 68 + 34, pointerId: 1 })
  const DIR = [[0, -60], [60, 0], [0, 60], [-60, 0]]
  for (const m of line) {
    const p = at(m.to)
    act(() => {
      fireEvent.pointerDown(board, p)
      fireEvent.pointerUp(board, p)
    })
    const [dx, dy] = DIR[cellSides(5, m.to).indexOf(m.fence)]
    act(() => {
      fireEvent.pointerDown(board, p)
      fireEvent.pointerMove(board, { ...p, clientX: p.clientX + dx, clientY: p.clientY + dy })
      fireEvent.pointerUp(board, { ...p, clientX: p.clientX + dx, clientY: p.clientY + dy })
    })
  }
}

function finishAllOtherDailies() {
  localStorage.setItem('best:unblock:daily', JSON.stringify({ date: DAY, moves: 9 }))
  localStorage.setItem('best:snake:daily', JSON.stringify({ date: DAY, score: 3 }))
  for (const slug of ['acorn-hop', 'plop-landing', 'tetris']) {
    recordDoneInBrowser({ slug, day: DAY, primary: { label: 'points', value: 1 } })
  }
  localStorage.setItem('sprout-sums:daily:v1', JSON.stringify({ date: DAY, found: [], tries: [], done: true, won: true, startMs: 1, endMs: 2 }))
}

describe('FenceGarden DailyResult — Next-Daily Continuum & aria-live share', () => {
  beforeEach(() => {
    window.matchMedia = ((q: string) => ({
      matches: q.includes('reduce'),
      media: q,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia
    localStorage.clear()
    sessionStorage.clear()
    sendHit.mockClear()
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date(`${DAY}T12:00:00Z`))
    localStorage.setItem(progressKey(KEY), JSON.stringify({ v: 1, cur: 1, best: [3, ...Array(11).fill(null)] }))
    window.history.replaceState(null, '', '/fence-garden?daily=1')
  })

  afterEach(() => {
    vi.useRealTimers()
    window.matchMedia = realMatchMedia
    localStorage.clear()
    window.history.replaceState(null, '', '/fence-garden')
  })

  it('shows Today’s Daily Set progress, 1-tap Next Daily CTA without duplicate prefix, and aria-live copy confirmation', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

    render(
      <GameNavProvider slug="fence-garden">
        <FenceGarden storageKey={KEY} />
      </GameNavProvider>,
    )
    const p = dailyPuzzle(DAY)
    playLine('Daily garden #11 board', solveHop(p, 4).line!)

    expect(screen.getByTestId('fg-daily-set')).toHaveTextContent(/Today’s Daily Set: \d\/4/)
    const nextDaily = screen.getByTestId('fg-next-daily')
    expect(nextDaily.className).toContain('min-h-11')
    expect(nextDaily.getAttribute('href')).toMatch(/^\/[a-z0-9-]+\?ref=next&daily=1$/)
    expect(nextDaily.textContent).toMatch(/^Next Daily: /)
    expect(nextDaily.textContent).not.toMatch(/Next Daily:\s+Today['’]s/i)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy result' }))
    })
    expect(screen.getByTestId('fg-share-status')).toHaveTextContent('Daily result copied to clipboard.')
    expect(screen.getByTestId('fg-share-status')).toHaveAttribute('role', 'status')
    expect(screen.getByTestId('fg-share-status')).toHaveAttribute('aria-live', 'polite')

    fireEvent.click(nextDaily)
    expect(sendHit).toHaveBeenCalledWith('fence-garden', 'next_ovl')
  })

  it('shows All dailies complete + /daily link instead of mislabeling a non-daily game when nav.picks.today is null', () => {
    finishAllOtherDailies()
    render(
      <GameNavProvider slug="fence-garden">
        <FenceGarden storageKey={KEY} />
      </GameNavProvider>,
    )
    const p = dailyPuzzle(DAY)
    playLine('Daily garden #11 board', solveHop(p, 4).line!)

    expect(screen.getByTestId('fg-all-dailies-done')).toHaveTextContent('All dailies complete')
    const link = screen.getByTestId('fg-next-daily')
    expect(link).toHaveAttribute('href', '/daily')
    expect(link.textContent).not.toMatch(/^Next Daily:/i)
  })
})
