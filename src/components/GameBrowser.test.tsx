import { describe, it, expect, vi, afterEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { GameBrowser, type BrowseItem } from './GameBrowser'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const items: BrowseItem[] = [
  { slug: '2048', title: '2048', description: 'Merge tiles', category: 'Puzzle' },
  { slug: 'snake', title: 'Snake', description: 'Eat apples', category: 'Arcade' },
]

/**
 * 헤더 검색·All games 버튼은 다른 페이지에서 홈 앵커(/#search, /#all-games)로 보낸다(R2).
 * 도착 후 맞춤 스크롤·포커스는 GameBrowser 몫 — 여기서 깨지면 헤더 검색이 '홈 맨 위'로만 간다.
 */
describe('GameBrowser 해시 도착', () => {
  afterEach(() => {
    vi.useRealTimers()
    window.history.replaceState(null, '', '/')
  })

  function setup(hash: string) {
    vi.useFakeTimers()
    window.history.replaceState(null, '', `/${hash}`)
    const scroll = vi.fn()
    Element.prototype.scrollIntoView = scroll
    render(<GameBrowser items={items} />)
    return scroll
  }

  it('#search: 입력에 포커스하고, 늦게 커지는 위쪽 콘텐츠를 따라 몇 번 다시 맞춘다', () => {
    const scroll = setup('#search')
    expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Search games' }))
    act(() => vi.advanceTimersByTime(2000))
    expect(scroll.mock.calls.length).toBeGreaterThanOrEqual(3)
    expect(scroll).toHaveBeenLastCalledWith({ block: 'center' })
  })

  it('#all-games: 목록 머리로 맞추고, 사용자가 스크롤하면 그만둔다', () => {
    const scroll = setup('#all-games')
    act(() => vi.advanceTimersByTime(10))
    expect(scroll).toHaveBeenLastCalledWith({ block: 'start' })
    const n = scroll.mock.calls.length
    window.dispatchEvent(new Event('wheel'))
    act(() => vi.advanceTimersByTime(2000))
    expect(scroll.mock.calls.length).toBe(n)
  })

  it('해시가 없으면 아무것도 하지 않는다', () => {
    const scroll = setup('')
    act(() => vi.advanceTimersByTime(2000))
    expect(scroll).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(document.body)
  })
})

/** R4 씨앗 도서관: 접혀도 링크는 전부 HTML에, 'My games' 필터가 예전 My Games 레일(즐겨찾기)을 대신한다. */
describe('GameBrowser 씨앗 도서관(R4)', () => {
  const many: BrowseItem[] = Array.from({ length: 30 }, (_, i) => ({
    slug: `g${i}`,
    title: `Game ${i}`,
    description: `d${i}`,
    category: (['Puzzle', 'Arcade', 'Classic', 'Skill'] as const)[i % 4],
    daily: i % 5 === 0,
  }))

  afterEach(() => localStorage.clear())

  it('접힌 상태: 30개 링크가 모두 있고 그리드는 data-collapsed, Show all 30으로 편다', () => {
    const { container } = render(<GameBrowser items={many} />)
    expect(container.querySelectorAll('[data-testid="library-grid"] a[href^="/g"]')).toHaveLength(30)
    const grid = screen.getByTestId('library-grid')
    expect(grid).toHaveAttribute('data-collapsed', 'true')
    expect(grid.querySelectorAll('li.hidden')).toHaveLength(6) // 24개 뒤만 접힘
    // 모바일(md 미만)은 13~24번째도 CSS로만 접는다 — 링크는 그대로 DOM에
    const lis = [...grid.querySelectorAll('li')]
    expect(lis.map((li, i) => [i, li.className]).filter(([, c]) => c === 'max-md:hidden').map(([i]) => i)).toEqual(
      Array.from({ length: 12 }, (_, k) => 12 + k),
    )
    expect(lis.slice(0, 12).every((li) => li.className === '')).toBe(true)
    const toggle = screen.getByTestId('library-toggle')
    expect(toggle).toHaveTextContent('Show all 30')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    act(() => toggle.click())
    expect(grid).not.toHaveAttribute('data-collapsed')
    expect(grid.querySelectorAll('li.hidden')).toHaveLength(0)
    expect(grid.querySelectorAll('li[class~="max-md:hidden"]')).toHaveLength(0)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
  })

  it('13~24개면 모바일에서만 접힌다: 토글은 md 이상에서 숨김(md:hidden), md 이상 접힘(hidden) 0', () => {
    render(<GameBrowser items={many.slice(0, 20)} />)
    const grid = screen.getByTestId('library-grid')
    expect(grid.querySelectorAll('li.hidden')).toHaveLength(0)
    expect(grid.querySelectorAll('li[class~="max-md:hidden"]')).toHaveLength(8)
    expect(screen.getByTestId('library-toggle').parentElement).toHaveClass('md:hidden')
  })

  it("'My games' 필터: 비었으면 안내 문구, 하트로 담으면 바로 결과에 나온다(최근에 담은 순)", () => {
    render(<GameBrowser items={many} />)
    act(() => screen.getByRole('button', { name: /My games/ }).click())
    expect(screen.getByText(/No saved games yet/)).toBeInTheDocument()
    // 빈 상태 안내자: 생각하는 해씨 80px 1마리(R6)
    expect(screen.getByTestId('browse-empty').querySelectorAll('img[data-mascot="haessi-think"]')).toHaveLength(1)
    act(() => screen.getByRole('button', { name: 'All' }).click())
    act(() => screen.getByRole('button', { name: 'Add Game 3 to My Games' }).click())
    act(() => screen.getByRole('button', { name: 'Add Game 12 to My Games' }).click())
    act(() => screen.getByRole('button', { name: /My games/ }).click())
    const titles = Array.from(screen.getByTestId('browse-results').querySelectorAll('h3')).map((h) => h.textContent)
    expect(titles).toEqual(['Game 12', 'Game 3'])
  })

  it('필터 칩·하트는 44px(h-11, bugs Q2)', () => {
    render(<GameBrowser items={many} />)
    expect(screen.getByRole('button', { name: 'Daily' }).className).toMatch(/\bh-11\b/)
    expect(screen.getAllByRole('button', { name: /to My Games$/ })[0].className).toMatch(/\bh-11\b/)
  })

  it('deferChrome: 접힌 카드(i >= 24)는 링크를 유지하되 장식 SVG·하트를 생략하고, Show all 클릭 시 즉시 복원한다', () => {
    render(<GameBrowser items={many} />)
    const grid = screen.getByTestId('library-grid')
    const lis = [...grid.querySelectorAll('li')]
    expect(lis).toHaveLength(30)

    // 앞 24개: 전체 카드(GameIcon SVG + FavoriteHeart 버튼)
    for (const li of lis.slice(0, 24)) {
      expect(li.querySelector('a[href^="/g"]')).not.toBeNull()
      expect(li.querySelectorAll('svg').length).toBeGreaterThanOrEqual(2)
      expect(li.querySelector('button[aria-label$="to My Games"]')).not.toBeNull()
    }
    // 25~30번째(접힌 카드): 크롤 가능한 <a href>는 남기고 장식 SVG·하트 생략
    for (const li of lis.slice(24)) {
      expect(li.querySelector('a[href^="/g"]')).not.toBeNull()
      expect(li.querySelectorAll('svg')).toHaveLength(0)
      expect(li.querySelector('button')).toBeNull()
    }

    // Show all 클릭 시 모든 카드에 아이콘·하트 즉시 복원
    act(() => screen.getByTestId('library-toggle').click())
    for (const li of [...grid.querySelectorAll('li')]) {
      expect(li.querySelectorAll('svg').length).toBeGreaterThanOrEqual(2)
      expect(li.querySelector('button[aria-label$="to My Games"]')).not.toBeNull()
    }
  })

  it('deferChrome + NewBadge 일관성: addedDate가 있는 신작은 접힌 상태에서도 new-badge를 유지하고 addedDate가 없는 카드는 불필요한 마운트를 생략한다', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-20T12:00:00Z'))
    const mixed: BrowseItem[] = [
      ...many.slice(0, 26),
      { slug: 'sunflower-drop', title: 'Sunflower Drop', description: 'Drop seeds', category: 'Skill' },
    ]
    const { container } = render(<GameBrowser items={mixed} />)
    // sunflower-drop(addedDate: 2026-12-14)는 접힌 상태에서도 NewBadge를 노출한다(e2e/sunflower-drop.spec.ts 계약)
    const sfCard = container.querySelector('div:has(> a[href="/sunflower-drop"])')!
    expect(sfCard.querySelector('[data-testid="new-badge"]')).toHaveTextContent('New')
    expect(sfCard.querySelectorAll('svg')).toHaveLength(0)
    // addedDate가 없는 접힌 카드는 NewBadge 래퍼 span 자체를 렌더하지 않는다
    const deferredWithoutDate = container.querySelector('div:has(> a[href="/g25"])')!
    expect(deferredWithoutDate.querySelector('span')).toBeNull()
    vi.useRealTimers()
  })
})
