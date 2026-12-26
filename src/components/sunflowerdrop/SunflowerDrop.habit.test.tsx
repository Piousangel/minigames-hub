import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { GameNavProvider } from '@/components/GameNav'
import { recordDoneInBrowser } from '@/lib/daily/result'
import { SunflowerDrop } from './SunflowerDrop'

const sendHit = vi.hoisted(() => vi.fn())
vi.mock('@/lib/hit', () => ({ sendHit }))

const realMatchMedia = window.matchMedia
const DAY = '2026-12-20'

function aimAndJump(a: number, p: number) {
  const pad = screen.getByTestId('drop-pad')
  pad.focus()
  fireEvent.keyDown(pad, { key: 'ArrowUp' })
  fireEvent.keyDown(pad, { key: 'ArrowDown' })
  const m = /Angle (\d+)° · Power (\d+)/.exec(screen.getByTestId('drop-status').textContent ?? '')!
  const [a0, p0] = [Number(m[1]), Number(m[2])]
  for (let i = a0; i < a; i++) fireEvent.keyDown(pad, { key: 'ArrowLeft' })
  for (let i = a0; i > a; i--) fireEvent.keyDown(pad, { key: 'ArrowRight' })
  for (let i = p0; i < p; i++) fireEvent.keyDown(pad, { key: 'ArrowUp' })
  for (let i = p0; i > p; i--) fireEvent.keyDown(pad, { key: 'ArrowDown' })
  fireEvent.keyDown(pad, { key: 'Enter' })
}

function finishAllDailies() {
  localStorage.setItem('best:unblock:daily', JSON.stringify({ date: DAY, moves: 9 }))
  localStorage.setItem('best:snake:daily', JSON.stringify({ date: DAY, score: 3 }))
  for (const slug of ['acorn-hop', 'plop-landing', 'tetris', 'fence-garden']) {
    recordDoneInBrowser({ slug, day: DAY, primary: { label: 'points', value: 1 } })
  }
  localStorage.setItem('sprout-sums:daily:v1', JSON.stringify({ date: DAY, found: [], tries: [], done: true, won: true, startMs: 1, endMs: 2 }))
}

describe('SunflowerDrop — spoiler-free grid, manual textarea fallback & Next-Daily Continuum', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(`${DAY}T12:00:00Z`))
    localStorage.clear()
    sessionStorage.clear()
    sendHit.mockClear()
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
  })
  afterEach(() => {
    vi.useRealTimers()
    window.matchMedia = realMatchMedia
    vi.restoreAllMocks()
  })

  it('shows 5-garden emoji grid, strips duplicate Today’s prefix on Next Daily, and renders selectable textarea when clipboard is blocked', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('blocked')) },
      configurable: true,
    })
    ;(document as unknown as { execCommand: unknown }).execCommand = vi.fn().mockReturnValue(false)

    render(
      <GameNavProvider slug="sunflower-drop">
        <SunflowerDrop />
      </GameNavProvider>,
    )
    aimAndJump(80, 12)
    expect(screen.getByTestId('drop-share-grid')).toHaveTextContent('🌻🌱🌱🌱🌱')
    const nextDaily = screen.getByTestId('drop-next-daily')
    expect(nextDaily.className).toContain('min-h-11')
    expect(nextDaily.getAttribute('href')).toMatch(/^\/[a-z0-9-]+\?ref=next&daily=1$/)
    expect(nextDaily.textContent).not.toMatch(/Next Daily:\s+Today['’]s/i)

    fireEvent.click(screen.getByTestId('drop-share'))
    await vi.waitFor(() => expect(screen.getByTestId('drop-share')).toHaveTextContent('Copy failed — retry'))
    const manual = screen.getByTestId('drop-share-manual') as HTMLTextAreaElement
    expect(manual.tagName).toBe('TEXTAREA')
    expect(manual.value).toContain('🌻🌱🌱🌱🌱')
    expect(manual.value).toContain('https://quickminigames.site/sunflower-drop?ref=share-copy')
    expect(screen.getByTestId('drop-share-status')).toHaveTextContent('Clipboard blocked. Copy the result below.')
    expect(screen.getByTestId('drop-share-status')).toHaveAttribute('role', 'status')
    expect(screen.getByTestId('drop-share-status')).toHaveAttribute('aria-live', 'polite')
  })

  it('shows all-dailies-complete link to /daily when all daily puzzles are finished', () => {
    finishAllDailies()
    render(
      <GameNavProvider slug="sunflower-drop">
        <SunflowerDrop />
      </GameNavProvider>,
    )
    aimAndJump(80, 12)
    expect(screen.queryByTestId('drop-next-daily')).toBeNull()
    const allDone = screen.getByTestId('drop-all-dailies')
    expect(allDone).toHaveAttribute('href', '/daily')
    expect(allDone).toHaveTextContent('All dailies complete')
  })
})
