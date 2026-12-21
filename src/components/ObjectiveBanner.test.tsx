import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ObjectiveBanner } from './ObjectiveBanner'
import { OBJECTIVES } from '@/lib/games/objectives'

describe('ObjectiveBanner', () => {
  it('renders the objective and a primary control glyph for a game with both', () => {
    render(<ObjectiveBanner slug="snake" />)
    expect(screen.getByTestId('objective')).toBeInTheDocument()
    const glyph = screen.getByTestId('controls-glyph')
    expect(glyph).toHaveTextContent('↑↓←→')
    expect(glyph).toHaveAttribute('aria-label', 'Controls: Arrow keys')
  })

  it('shows a combined aria-label when a game lists two control schemes', () => {
    render(<ObjectiveBanner slug="breakout" />)
    const glyph = screen.getByTestId('controls-glyph')
    expect(glyph).toHaveAttribute('aria-label', 'Controls: Move mouse/finger or Arrow keys')
  })

  it('keeps the dot and glyph glued to the last word (no orphan line) and draws drag as an ink SVG, not ✋ (#359)', () => {
    render(<ObjectiveBanner slug="unblock" />)
    const glyph = screen.getByTestId('controls-glyph')
    const glued = glyph.parentElement!
    expect(glued).toHaveClass('whitespace-nowrap')
    expect(glued.textContent?.startsWith(OBJECTIVES.unblock.split(' ').pop()!)).toBe(true)
    expect(glyph.textContent).not.toMatch(/\p{Extended_Pictographic}/u)
    expect(glyph.querySelector('svg[data-glyph="drag"][aria-hidden="true"]')).not.toBeNull()
    expect(glyph).toHaveAttribute('aria-label', 'Controls: Drag')
    expect(screen.getByRole('img', { name: 'Controls: Drag' })).toBe(glyph)
  })

  it('renders nothing for a slug with no objective text', () => {
    const { container } = render(<ObjectiveBanner slug="no-such-game" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('supports compact opt-in for tight mobile banners with 13px Goal label while keeping default games unchanged', () => {
    const { rerender } = render(<ObjectiveBanner slug="unblock" />)
    expect(screen.getByTestId('objective')).toHaveClass('mb-4', 'py-2')
    expect(screen.getByText('Goal')).toHaveClass('font-pixel', 'text-[9px]')

    rerender(<ObjectiveBanner slug="unblock" compact />)
    expect(screen.getByTestId('objective')).toHaveClass('mb-2', 'py-1', 'leading-tight')
    expect(screen.getByText('Goal')).toHaveClass('text-[13px]')
    expect(screen.getByText('Goal')).not.toHaveClass('font-pixel')
    const glyph = screen.getByTestId('controls-glyph')
    expect(glyph.parentElement).toHaveClass('whitespace-nowrap')
  })
})
