import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { GameNavProvider } from '@/components/GameNav'
import { SunflowerDrop } from './SunflowerDrop'

const sendHit = vi.hoisted(() => vi.fn())
vi.mock('@/lib/hit', () => ({ sendHit }))

const realMatchMedia = window.matchMedia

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

describe('SunflowerDrop — spoiler-free grid, aria-live copy fallback & Next-Daily Continuum', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-20T12:00:00Z'))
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

  it('shows spoiler-free 5-garden emoji grid, Next-Daily continuum CTA, and aria-live copy feedback on bloom', async () => {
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

    fireEvent.click(screen.getByTestId('drop-share'))
    await vi.waitFor(() => expect(screen.getByTestId('drop-share')).toHaveTextContent('Copy failed — retry'))
    expect(screen.getByTestId('drop-share-status')).toHaveTextContent('Clipboard blocked. Please try again.')
    expect(screen.getByTestId('drop-share-status')).toHaveAttribute('role', 'status')
    expect(screen.getByTestId('drop-share-status')).toHaveAttribute('aria-live', 'polite')
  })
})
