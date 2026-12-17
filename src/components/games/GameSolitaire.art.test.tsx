import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
vi.mock('@/lib/sound/useGameSound', () => ({ useGameSound: () => ({ play: vi.fn(), warm: vi.fn(), muted: false, toggleMuted: vi.fn() }) }))

import { GameSolitaire } from './GameSolitaire'
import { CARD_BACK_STYLE, RANK_LABEL } from './solitaireArt'
import { createGame, type State } from '@/lib/games/solitaire/engine'

// 카드 776 2차(아트·읽기 쉬움) — 그림만 바뀌고 딜·판정·기록은 그대로인지, 결과 창이 판 안에 드는지.
const KEY = 'best:solitaire'
const NOW = 1_766_000_000_000

/** 컴포넌트의 새 판 시드(freshSeed)와 같은 식 — 이 식이 바뀌면 같은 시각·같은 난수에서 다른 딜이 나온다 */
const seedOf = (now: number, r: number) => (now ^ (r * 2 ** 31)) >>> 0

/** 화면에 그려진 판을 엔진 판 모양으로 읽는다(앞면은 이름, 뒷면은 '#') */
function readBoard() {
  const cols = screen.getAllByTestId('tableau-col').map((col) =>
    within(col)
      .queryAllByTestId('tableau-card')
      .map((b) => b.getAttribute('aria-label')),
  )
  const stock = Number(/Stock, (\d+) cards/.exec(screen.getByTestId('stock').getAttribute('aria-label') ?? '')?.[1] ?? 0)
  return { cols, stock }
}
function expected(s: State) {
  return {
    cols: s.tableau.map((col) => col.map((c) => (c.faceUp ? `${RANK_LABEL(c.rank)} of ${c.suit}` : 'Face-down card'))),
    stock: s.stock.length,
  }
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('딜 불변 — 같은 시드면 같은 딜(그림만 바뀜)', () => {
  it('첫 판과 New deal 판이 각각 freshSeed 식의 시드로 만든 엔진 판과 카드 하나하나 같다', () => {
    const rand = vi.spyOn(Math, 'random').mockReturnValue(0.25)
    render(<GameSolitaire storageKey={KEY} />)
    expect(readBoard()).toEqual(expected(createGame(seedOf(NOW, 0.25))))

    rand.mockReturnValue(0.625)
    vi.setSystemTime(NOW + 4321)
    fireEvent.click(screen.getByRole('button', { name: 'New deal' }))
    expect(readBoard()).toEqual(expected(createGame(seedOf(NOW + 4321, 0.625))))
    // 같은 시드를 다시 넣으면 같은 판(엔진 결정성 — 그림 바꿈과 무관)
    expect(createGame(seedOf(NOW, 0.25))).toEqual(createGame(seedOf(NOW, 0.25)))
  })
})

describe('카드 그림', () => {
  it('뒷면은 직접 그린 SVG 한 장(data URI, 외부 요청 0) — 화면의 뒷면과 연출의 접히는 뒷면이 같은 값', () => {
    expect(CARD_BACK_STYLE.backgroundImage).toMatch(/^url\("data:image\/svg\+xml,/)
    expect(CARD_BACK_STYLE.backgroundImage).not.toMatch(/https?%3A%2F%2F(?!www\.w3\.org)/)
    render(<GameSolitaire storageKey={KEY} />)
    const back = screen.getByTestId('stock').querySelector<HTMLElement>('div')!
    expect(back.style.backgroundImage).toContain('data:image/svg+xml')
  })

  it('앞면 모서리 글자는 순위 하나뿐(무늬는 aria-hidden SVG) — 접근성 이름은 예전 그대로', () => {
    render(<GameSolitaire storageKey={KEY} />)
    const top = screen.getAllByTestId('tableau-col')[0].querySelector('[data-testid="tableau-card"]')!
    const label = top.getAttribute('aria-label')!
    expect(label).toMatch(/^(A|[2-9]|10|J|Q|K) of [SHDC]$/)
    expect(top.textContent).toBe(label.split(' ')[0])
    for (const svg of top.querySelectorAll('svg')) expect(svg.getAttribute('aria-hidden')).toBe('true')
    // 빈 기초는 글리프 대신 무늬 그림, 이름은 그대로
    const f = screen.getByRole('button', { name: '♠ foundation, empty' })
    expect(f.textContent).toBe('')
    expect(f.querySelector('svg')).not.toBeNull()
  })
})

describe('결과 창 — 들어가면 판 그대로, 자라면 판이 늘어 넘치지 않는다', () => {
  // jsdom엔 레이아웃이 없다: 판 안 덮개 374px(390 판 높이)와 상자 높이를 흉내 낸다
  function endWithPanel(panelH: number) {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.hasAttribute('data-overlay-panel') ? panelH : 0
    })
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(374)
    vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) {
      return this.closest('[data-testid="solitaire-board"]')
    })
    render(<GameSolitaire storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('end-round'))
    expect(screen.getByTestId('game-over')).toBeTruthy()
    return screen.getByTestId('solitaire-board').style.minHeight
  }
  it('기본 상자(390 ≈ 361px)는 판 안에 들어 판 최소 높이를 건드리지 않는다', () => {
    expect(endWithPanel(361)).toBe('')
  })
  it('점수 제출 칸·넛지로 상자가 판보다 커지면 판이 상자 + 24px로 늘어 상자가 판 밖으로 넘치지 않는다', () => {
    expect(endWithPanel(500)).toBe('524px')
  })
})
