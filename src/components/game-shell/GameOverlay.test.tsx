import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { GameOverlay } from './GameOverlay'
import { GameNavProvider } from '@/components/GameNav'

const RUN_KEY = 'run:count'

function renderOverlay(seedRunCount: number) {
  if (seedRunCount > 0) sessionStorage.setItem(RUN_KEY, String(seedRunCount))
  return render(
    <GameNavProvider slug="snake">
      <GameOverlay show variant="lose" title="Game over" testId="game-over" />
    </GameNavProvider>,
  )
}

describe('GameOverlay — support-the-site nudge', () => {
  beforeEach(() => {
    sessionStorage.clear()
    localStorage.clear()
  })

  it('shows the support link on a RUN milestone (3rd game in a row)', () => {
    renderOverlay(2) // provider bumps this to 3 on mount — a milestone
    expect(screen.getByTestId('overlay-support')).toBeInTheDocument()
    expect(screen.getByTestId('overlay-support')).toHaveAttribute(
      'href',
      expect.stringContaining('ko-fi.com'),
    )
  })

  it('does not show the support link on a non-milestone run (e.g. the 4th game)', () => {
    renderOverlay(3) // bumps to 4 — not a milestone
    expect(screen.queryByTestId('overlay-support')).not.toBeInTheDocument()
  })

  it('does not show the support link on the very first game of a session', () => {
    renderOverlay(0) // bumps to 1
    expect(screen.queryByTestId('overlay-support')).not.toBeInTheDocument()
  })
})

describe('GameOverlay — leaderboard discovery nudge', () => {
  beforeEach(() => {
    sessionStorage.clear()
    localStorage.clear()
  })

  it('shows a leaderboard link for a game with a leaderboard (snake), even on the first game', () => {
    renderOverlay(0) // bumps to 1 — not a RUN milestone, but leaderboard link isn't gated on that
    const link = screen.getByTestId('overlay-leaderboard')
    expect(link).toBeInTheDocument()
    expect(link).toHaveAttribute('href', '#leaderboard')
  })

  it('does not show a leaderboard link for a game without one', () => {
    sessionStorage.setItem(RUN_KEY, '0')
    render(
      <GameNavProvider slug="no-such-leaderboard-game">
        <GameOverlay show variant="lose" title="Game over" testId="game-over" />
      </GameNavProvider>,
    )
    expect(screen.queryByTestId('overlay-leaderboard')).not.toBeInTheDocument()
  })
})

describe('GameOverlay — noBoard (opt-in, #422 B1)', () => {
  beforeEach(() => {
    sessionStorage.clear()
    localStorage.clear()
  })

  it('hides only the leaderboard submit and link; the goal nudge stays', () => {
    localStorage.setItem('best:snake', '500') // 기본이면 제출 칸이 뜨는 상태
    render(
      <GameNavProvider slug="snake">
        <GameOverlay show variant="win" title="Daily done" testId="game-over" noBoard />
      </GameNavProvider>,
    )
    expect(screen.queryByTestId('overlay-leaderboard')).not.toBeInTheDocument()
    expect(screen.queryByText(/put it on the board/)).not.toBeInTheDocument()
    expect(screen.getByTestId('overlay-goal-hint')).toHaveTextContent('Daily Three')
  })

  it('default (no noBoard) still shows the submit row and link', () => {
    localStorage.setItem('best:snake', '500')
    render(
      <GameNavProvider slug="snake">
        <GameOverlay show variant="win" title="Daily done" testId="game-over" />
      </GameNavProvider>,
    )
    expect(screen.getByTestId('overlay-leaderboard')).toBeInTheDocument()
    expect(screen.getByText(/put it on the board/)).toBeInTheDocument()
  })
})

describe('GameOverlay — compact (opt-in)', () => {
  const panel = () => screen.getByText('Game over').parentElement!

  it('keeps the default spacing when compact is not passed', () => {
    render(<GameOverlay show variant="lose" title="Game over" tone="cozy" />)
    expect(panel()).toHaveClass('gap-4', 'mx-3', 'px-6', 'py-5')
    expect(screen.getByText('Game over')).toHaveClass('text-[1.7rem]')
  })

  it('tightens the panel when compact', () => {
    render(<GameOverlay show variant="lose" title="Game over" tone="cozy" compact />)
    expect(panel()).toHaveClass('gap-2', 'mx-2', 'px-4', 'py-2.5')
    expect(panel()).not.toHaveClass('gap-4')
    expect(screen.getByText('Game over')).toHaveClass('text-[1.4rem]')
  })
})

// R7f: 판이 짧아 상자가 덮개보다 크면 덮개 자리(부모) 최소 높이를 상자 + 24px로 — 들어가면 아무것도 안 바꾼다(R7e 함정 ③)
describe('GameOverlay — 짧은 판에서 상자가 판 밖으로 넘치지 않게', () => {
  function layout(panelH: number, overlayH: number) {
    const off = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight')!
    const client = Object.getOwnPropertyDescriptor(Element.prototype, 'clientHeight')!
    const offParent = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent')!
    Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
      configurable: true,
      get(this: HTMLElement) {
        return this.parentElement
      },
    })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get(this: HTMLElement) {
        return this.hasAttribute('data-overlay-panel') ? panelH : 0
      },
    })
    Object.defineProperty(Element.prototype, 'clientHeight', {
      configurable: true,
      get(this: Element) {
        return this.getAttribute('role') === 'alertdialog' ? overlayH : 0
      },
    })
    return () => {
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', off)
      Object.defineProperty(Element.prototype, 'clientHeight', client)
      Object.defineProperty(HTMLElement.prototype, 'offsetParent', offParent)
    }
  }
  const ui = (show: boolean) => (
    <div data-testid="seat" style={{ minHeight: '10px' }}>
      <GameOverlay show={show} variant="lose" title="Game over" testId="game-over" />
    </div>
  )

  it('상자(440) > 덮개(168): 부모 최소 높이 464px, 닫으면 원래 값으로', () => {
    const restore = layout(440, 168)
    try {
      const { rerender } = render(ui(true))
      expect(screen.getByTestId('seat').style.minHeight).toBe('464px')
      rerender(ui(false))
      expect(screen.getByTestId('seat').style.minHeight).toBe('10px')
    } finally {
      restore()
    }
  })

  it('같은 자리에 덮개 둘이 동시에 떠도 마지막이 닫힐 때 원래 값으로', () => {
    const restore = layout(440, 168)
    const two = (a: boolean, b: boolean) => (
      <div data-testid="seat" style={{ minHeight: '10px' }}>
        <GameOverlay show={a} variant="lose" title="A" />
        <GameOverlay show={b} variant="win" title="B" />
      </div>
    )
    try {
      const { rerender } = render(two(true, false))
      rerender(two(true, true))
      expect(screen.getByTestId('seat').style.minHeight).toBe('464px')
      rerender(two(false, true))
      expect(screen.getByTestId('seat').style.minHeight).toBe('464px')
      rerender(two(false, false))
      expect(screen.getByTestId('seat').style.minHeight).toBe('10px')
    } finally {
      restore()
    }
  })

  it('상자가 들어가면(252 ≤ 386) 부모를 건드리지 않는다', () => {
    const restore = layout(252, 386)
    try {
      render(ui(true))
      expect(screen.getByTestId('seat').style.minHeight).toBe('10px')
    } finally {
      restore()
    }
  })

  // 카드 778 opt-in keepSeat: 2048 390에서 상자(≈413)가 정사각 판(352)보다 커도 판을 늘리지 않는다 — 상자는 판 아래로 넘친다
  it('keepSeat: 상자(413) > 덮개(352)여도 부모 최소 높이를 건드리지 않는다(기본값은 위처럼 늘린다)', () => {
    const restore = layout(413, 352)
    const seat = (keep: boolean) => (
      <div data-testid="seat" style={{ minHeight: '10px' }}>
        <GameOverlay show variant="lose" title="Game over" testId="game-over" keepSeat={keep} />
      </div>
    )
    try {
      const a = render(seat(true))
      expect(screen.getByTestId('seat').style.minHeight).toBe('10px')
      a.unmount()
      render(seat(false))
      expect(screen.getByTestId('seat').style.minHeight).toBe('437px')
    } finally {
      restore()
    }
  })
})

describe('GameOverlay — quietNext (#364)', () => {
  beforeEach(() => {
    sessionStorage.clear()
    localStorage.clear()
  })

  const renderNext = (quietNext?: boolean) =>
    render(
      <GameNavProvider slug="snake">
        <GameOverlay show variant="win" title="Done" testId="game-over" tone="cozy" quietNext={quietNext} />
      </GameNavProvider>,
    )

  it('기본은 예전 그대로 버튼 모양(테두리·text-sm)', async () => {
    renderNext()
    const next = await screen.findByTestId('overlay-next-game')
    expect(next.className).toContain('border-2')
    expect(next.className).toContain('text-sm')
    expect(next).not.toHaveAttribute('data-quiet')
  })

  it('quietNext면 글 링크 크기(text-xs·밑줄, 테두리 없음) — href·이름 그대로', async () => {
    renderNext(true)
    const next = await screen.findByTestId('overlay-next-game')
    expect(next.className).toContain('text-xs')
    expect(next.className).toContain('underline')
    expect(next.className).not.toContain('border-2')
    expect(next).toHaveAttribute('data-quiet')
    expect(next.getAttribute('href')).toMatch(/\?ref=next/)
    expect(next.textContent).toMatch(/^Next: /)
  })
})

// 카드 769: Unblock 전용 opt-in peek(밝은 덮개·아래쪽 상자). 다른 게임(기본값)의 덮개는 클래스 그대로여야 한다.
describe('GameOverlay — peek (opt-in)', () => {
  beforeEach(() => {
    sessionStorage.clear()
    localStorage.clear()
  })

  it('기본값: 예전 덮개 그대로(흐림 애니메이션·가운데·cozy 밤색 70%), data-peek 없음', () => {
    render(
      <GameNavProvider slug="unblock">
        <GameOverlay show variant="win" title="Escaped!" testId="game-over" tone="cozy" compact />
      </GameNavProvider>,
    )
    const root = screen.getByTestId('game-over')
    expect(root.className).toBe(
      'anim-backdrop-in absolute inset-0 z-10 flex flex-col items-center justify-center-safe gap-3 rounded-xl bg-[#14123a]/70',
    )
    expect(root).not.toHaveAttribute('data-peek')
  })

  it('peek: 크림 35%·흐림 0·상자는 준 높이 아래부터, 상자 등장 애니메이션은 그대로', () => {
    render(
      <GameNavProvider slug="unblock">
        <GameOverlay show variant="win" title="Escaped!" testId="game-over" tone="cozy" compact peek="42%" />
      </GameNavProvider>,
    )
    const root = screen.getByTestId('game-over')
    expect(root).toHaveAttribute('data-peek')
    expect(root.className).toContain('bg-[#fff3dc]/35')
    expect(root.className).toContain('justify-start')
    expect(root.style.paddingTop).toBe('42%')
    expect(root.className).not.toMatch(/anim-backdrop-in|14123a|blur/)
    expect(root.querySelector('[data-overlay-panel]')!.className).toContain('anim-overlay-in')
  })

  it('peek: 상자가 화면 아래로 넘치면 넘친 만큼만 윗여백을 줄인다(0까지), 넘치지 않으면 그대로', () => {
    const h0 = window.innerHeight
    Object.defineProperty(window, 'innerHeight', { value: 700, configurable: true })
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(290)
    const at = (top: number) => {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top } as DOMRect)
      const { unmount } = render(
        <GameNavProvider slug="unblock">
          <GameOverlay show variant="win" title="Escaped!" testId="game-over" tone="cozy" compact peek="140px" />
        </GameNavProvider>,
      )
      const pad = screen.getByTestId('game-over').style.paddingTop
      unmount()
      return pad
    }
    try {
      expect(at(200)).toBe('140px') // 200 + 140 + 290 + 8 = 638 ≤ 700
      expect(at(400)).toBe('2px') // 138px 넘침 → 140 − 138
      expect(at(600)).toBe('0px') // 넘침이 여백보다 크면 판 위쪽부터(예전처럼)
    } finally {
      Object.defineProperty(window, 'innerHeight', { value: h0, configurable: true })
      vi.restoreAllMocks()
    }
  })
})
