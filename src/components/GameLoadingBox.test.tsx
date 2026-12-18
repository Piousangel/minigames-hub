import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { GameLoadingBox } from './GameLoadingBox'

describe('GameLoadingBox — 게임별 로딩 자리(카드 807)', () => {
  it('표에 있는 게임은 폰·640·1024 높이 식을 CSS 변수로 싣고, 바깥 칸은 @container(칸 폭 100cqw)다', () => {
    const { container } = render(<GameLoadingBox slug="slotter" />)
    const outer = container.firstElementChild as HTMLElement
    const inner = outer.firstElementChild as HTMLElement
    expect(outer).toHaveAttribute('data-game-loading')
    expect(outer).toHaveAttribute('aria-hidden', 'true')
    expect(outer.className.split(/\s+/)).toContain('@container')
    expect(inner.className).toContain('animate-pulse') // e2e garden-frame이 '로딩 끝'을 보는 표식
    expect(inner.className).toContain('min-h-[var(--lb-m)] sm:min-h-[var(--lb-d)] lg:min-h-[var(--lb-l)]')
    expect(inner.style.getPropertyValue('--lb-m')).toBe('308px')
    expect(inner.style.getPropertyValue('--lb-d')).toBe('256px')
    expect(inner.textContent).toBe('') // 서버 HTML에 'Loading…' 같은 글자를 싣지 않는다(check:thin ④)
  })

  it('표에 없는 게임은 예전 420px', () => {
    const { container } = render(<GameLoadingBox slug="no-such-game" />)
    const inner = container.firstElementChild!.firstElementChild as HTMLElement
    expect(inner.style.minHeight).toBe('420px')
    expect(inner.className).not.toContain('--lb-m')
  })
})
