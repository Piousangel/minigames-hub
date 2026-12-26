import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { CelebrationBurst } from './CelebrationBurst'

const realMatchMedia = window.matchMedia

describe('CelebrationBurst', () => {
  afterEach(() => {
    window.matchMedia = realMatchMedia
    vi.restoreAllMocks()
  })

  it('renders nothing when inactive', () => {
    render(<CelebrationBurst active={false} />)
    expect(screen.queryByTestId('celebration-burst')).toBeNull()
  })

  it('renders an aria-hidden canvas with empty textContent when active and skips rAF under reduced motion', () => {
    const raf = vi.spyOn(window, 'requestAnimationFrame')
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

    render(<CelebrationBurst active />)
    const canvas = screen.getByTestId('celebration-burst')
    expect(canvas.tagName).toBe('CANVAS')
    expect(canvas).toHaveAttribute('aria-hidden', 'true')
    expect(canvas.textContent).toBe('')
    expect(raf).not.toHaveBeenCalled()
  })

  it('falls back safely to fillRect when canvas 2D context lacks ellipse()', () => {
    let cb: FrameRequestCallback | null = null
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((fn) => {
      cb = fn
      return 1
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
    const fillRect = vi.fn()
    const clearRect = vi.fn()
    const ctx = {
      setTransform: vi.fn(),
      clearRect,
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      rotate: vi.fn(),
      scale: vi.fn(),
      fillRect,
      fillStyle: '',
      globalAlpha: 1,
    } as unknown as CanvasRenderingContext2D
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx)

    const { unmount } = render(<CelebrationBurst active count={6} />)
    expect(() => cb?.(16)).not.toThrow()
    expect(fillRect).toHaveBeenCalled()
    unmount()
    expect(clearRect).toHaveBeenCalled()
  })
})
