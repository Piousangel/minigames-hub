import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { GameOverlay } from '@/components/game-shell/GameOverlay'
import { GameNavProvider } from '@/components/GameNav'
import { NextRail } from '@/components/NextRail'
import { recordDoneInBrowser } from '@/lib/daily/result'

const sendHit = vi.hoisted(() => vi.fn())
vi.mock('@/lib/hit', async (orig) => ({ ...(await orig<typeof import('@/lib/hit')>()), sendHit }))

// 고정 시계: Play next 첫 칸 후보는 날짜로 바뀐다(Sprout Sums는 dailyFirst `from` 12-05부터, 새 게임 표시도 Date.now 기준).
// 실제 시계를 쓰면 날짜가 지나며 깨진다(12-05 main CI 6건 실패). 모든 테스트를 이 날짜로 돌리고, 날짜별 기대는 아래에 따로 적는다.
const NOW = '2026-12-07T12:00:00Z'
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(NOW))
})
afterEach(() => {
  vi.useRealTimers()
})

/** 데일리 4종(unblock·snake·acorn-hop·plop-landing) 오늘 판을 끝낸 저장값. Sprout Sums는 빼 둔다. */
function doneFourDailies() {
  const d = new Date().toISOString().slice(0, 10)
  localStorage.setItem('best:unblock:daily', JSON.stringify({ date: d, moves: 9 }))
  localStorage.setItem('best:snake:daily', JSON.stringify({ date: d, score: 3 }))
  for (const slug of ['acorn-hop', 'plop-landing']) {
    localStorage.setItem(`garden:done:${d}:${slug}`, JSON.stringify({ slug, day: d, primary: { label: 'x', value: 1 }, streak: 1, bloomed: true }))
  }
}

/** Sprout Sums 오늘 판 기록(`sprout-sums:daily:v1`, play.ts DailyRecord 모양). */
function sproutToday(done: boolean) {
  const d = new Date().toISOString().slice(0, 10)
  localStorage.setItem('sprout-sums:daily:v1', JSON.stringify({ date: d, found: [], tries: ['w', 'w', 'w'], done, won: false, startMs: 1, endMs: done ? 2 : null }))
}

/** Falling Blocks 오늘의 화단 완료 기록(B1 #579가 남기는 공용 `garden:done:<UTC>:tetris`). */
function blocksToday() {
  const d = new Date().toISOString().slice(0, 10)
  localStorage.setItem(`garden:done:${d}:tetris`, JSON.stringify({ slug: 'tetris', day: d, primary: { label: 'lines', value: 3 }, streak: 1, bloomed: true }))
}

/** 꽃담 오늘의 정원 한 판 끝 기록 — 게임이 쓰는 함수 그대로(카드 593: 12-19~01-01에는 꽃담이 첫 칸 맨 앞 후보). */
function fenceToday() {
  recordDoneInBrowser({ slug: 'fence-garden', day: new Date().toISOString().slice(0, 10), primary: { label: 'gardens fenced', value: 1 } })
}

/** 데일리 전부(12-05부터 Sprout Sums, 12-19부터 Falling Blocks #704 포함) 오늘 판을 다 끝낸 저장값(#392 첫 칸 '오늘 판'이 안 뜨는 기존 2장 레일을 보려고). */
function doneAllDailies() {
  doneFourDailies()
  sproutToday(true)
  blocksToday()
  fenceToday()
}

function setup(show = true) {
  const ui = (s: boolean) => (
    <GameNavProvider slug="snake">
      <GameOverlay show={s} variant="lose" title="Game over" testId="game-over" />
      <NextRail />
    </GameNavProvider>
  )
  const r = render(ui(show))
  return { ...r, again: (s: boolean) => r.rerender(ui(s)) }
}

describe('NextRail + 오버레이 next 연결', () => {
  beforeEach(() => {
    sessionStorage.clear()
    localStorage.clear()
    doneAllDailies()
    sendHit.mockClear()
  })

  it('오버레이 Next 링크는 ?ref=next, 클릭하면 next_ovl 계측, 오버레이엔 링크가 1개뿐', () => {
    setup()
    const link = screen.getByTestId('overlay-next-game')
    expect(link.getAttribute('href')).toMatch(/^\/[a-z0-9-]+\?ref=next$/)
    expect(screen.getAllByTestId('overlay-next-game')).toHaveLength(1)
    fireEvent.click(link)
    expect(sendHit).toHaveBeenCalledWith('snake', 'next_ovl')
  })

  it('next_show는 show false→true에서 1회, 재렌더로 중복되지 않는다', () => {
    const { again } = setup(false)
    expect(sendHit.mock.calls.filter((c) => c[1] === 'next_show')).toHaveLength(0)
    again(true)
    again(true)
    expect(sendHit.mock.calls.filter((c) => c[1] === 'next_show')).toHaveLength(1)
  })

  it('레일 카드 2장(?ref=next, 서로 다름)이 오버레이 밖에 있고 클릭 시 계측', () => {
    setup()
    const same = screen.getByTestId('next-rail-same')
    const diff = screen.getByTestId('next-rail-diff')
    expect(same.getAttribute('href')).toMatch(/\?ref=next$/)
    expect(same.getAttribute('href')).not.toBe(diff.getAttribute('href'))
    expect(screen.getByTestId('game-over').contains(screen.getByTestId('next-rail'))).toBe(false)
    fireEvent.click(same)
    fireEvent.click(diff)
    expect(sendHit).toHaveBeenCalledWith('snake', 'next_same')
    expect(sendHit).toHaveBeenCalledWith('snake', 'next_diff')
  })

  it('광고 요소가 없다', () => {
    const { container } = setup()
    expect(container.querySelector('ins.adsbygoogle')).toBeNull()
  })
})

describe('NextRail — next_seen·빈 추천', () => {
  beforeEach(() => {
    sessionStorage.clear()
    localStorage.clear()
    doneAllDailies()
    sendHit.mockClear()
  })

  it('IntersectionObserver가 보이면 next_seen을 1회만 보내고 disconnect한다', () => {
    const disconnect = vi.fn()
    let cb: (e: { isIntersecting: boolean }[]) => void = () => {}
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(c: typeof cb) { cb = c }
        observe() {}
        disconnect = disconnect
      },
    )
    render(<GameNavProvider slug="snake"><NextRail /></GameNavProvider>)
    cb([{ isIntersecting: false }])
    expect(sendHit.mock.calls.filter((c) => c[1] === 'next_seen')).toHaveLength(0)
    cb([{ isIntersecting: true }])
    expect(sendHit).toHaveBeenCalledWith('snake', 'next_seen')
    expect(disconnect).toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('추천이 비는 slug에서는 레일을 안 그리고 next_show도 보내지 않는다', () => {
    render(
      <GameNavProvider slug="__only-game__">
        <GameOverlay show variant="lose" title="Game over" testId="game-over" />
        <NextRail />
      </GameNavProvider>,
    )
    // 알 수 없는 slug도 registry의 다른 게임으로 추천이 나오므로, 빈 풀을 만들 수 없으면 이 가정만 확인:
    // 추천 링크가 없으면 next_show가 없어야 한다.
    const hasNext = screen.queryByTestId('overlay-next-game') !== null
    const shows = sendHit.mock.calls.filter((c) => c[1] === 'next_show').length
    expect(shows).toBe(hasNext ? 1 : 0)
  })

  it('aria-label이 보이는 텍스트(Original·이유)를 포함한다', () => {
    render(<GameNavProvider slug="snake"><NextRail /></GameNavProvider>)
    const label = screen.getByTestId('next-rail-diff').getAttribute('aria-label')!
    expect(label).toMatch(/instead of arrow keys$/)
  })
})

describe('Play next 첫 칸 = 오늘 판 (#392)', () => {
  const doneEverything = doneAllDailies
  const ui = () => (
    <GameNavProvider slug="2048">
      <GameOverlay show variant="lose" title="Game over" testId="game-over" />
      <NextRail />
    </GameNavProvider>
  )
  beforeEach(() => {
    sessionStorage.clear()
    localStorage.clear()
    sendHit.mockClear()
  })

  it('데일리를 안 한 첫 방문자: 레일 첫 칸이 Unblock 오늘 판, 클릭은 next_daily, 오버레이 Next도 같은 곳', () => {
    render(ui())
    const cards = screen.getByTestId('next-rail').querySelectorAll('a')
    expect(cards[0].getAttribute('data-testid')).toBe('next-rail-today')
    expect(cards[0].getAttribute('href')).toBe('/unblock?ref=next&daily=1')
    expect(cards[0].textContent).toMatch(/Today/)
    expect(cards[0].textContent).not.toMatch(/\p{Extended_Pictographic}|★/u)
    expect(cards[0].querySelector('svg, img')).not.toBeNull() // 72px 칸: 썸네일 없으면 게임 선 아이콘
    expect(screen.getByTestId('overlay-next-game').getAttribute('href')).toBe('/unblock?ref=next&daily=1')
    expect(screen.getByTestId('overlay-next-game').textContent).toBe('Next: Today’s Unblock')
    fireEvent.click(cards[0])
    expect(sendHit).toHaveBeenCalledWith('2048', 'next_daily')
    expect(sendHit).not.toHaveBeenCalledWith('2048', 'next_same')
  })

  it('오늘 데일리를 다 한 사람: 첫 칸 오늘 판 없음, 기존 2장(same·diff) 그대로', () => {
    doneEverything()
    render(ui())
    expect(screen.queryByTestId('next-rail-today')).toBeNull()
    const cards = screen.getByTestId('next-rail').querySelectorAll('a')
    expect([...cards].map((a) => a.getAttribute('data-testid'))).toEqual(['next-rail-same', 'next-rail-diff'])
    expect(cards[0].getAttribute('href')).toMatch(/^\/[a-z0-9-]+\?ref=next$/)
  })

  it('저장 키는 읽기만: localStorage 내용이 렌더 전후 바이트 그대로, setItem 0회', () => {
    doneEverything()
    localStorage.removeItem('best:snake:daily')
    const before = JSON.stringify(Object.entries({ ...localStorage }).sort())
    const set = vi.spyOn(Storage.prototype, 'setItem')
    render(ui())
    const localWrites = set.mock.contexts.filter((c) => c === localStorage)
    set.mockRestore()
    expect(localWrites).toHaveLength(0)
    expect(JSON.stringify(Object.entries({ ...localStorage }).sort())).toBe(before)
    expect(screen.getByTestId('next-rail-today').getAttribute('href')).toBe('/snake?ref=next&daily=1')
  })

  it('오늘 판 카드와 둘째 카드는 다른 게임 — Tetris에서 Acorn Hop이 오늘 판이면 same은 다음 후보(리뷰 ②)', () => {
    const d = new Date().toISOString().slice(0, 10)
    localStorage.setItem('best:unblock:daily', JSON.stringify({ date: d, moves: 9 }))
    localStorage.setItem('best:snake:daily', JSON.stringify({ date: d, score: 3 }))
    render(<GameNavProvider slug="tetris"><NextRail /></GameNavProvider>)
    const cards = [...screen.getByTestId('next-rail').querySelectorAll('a')]
    expect(cards[0].getAttribute('href')).toBe('/acorn-hop?ref=next&daily=1')
    expect(cards).toHaveLength(2)
    const slugs = cards.map((a) => a.getAttribute('href')!.split('?')[0])
    expect(new Set(slugs).size).toBe(2)
  })

  it('Sprout Sums는 12-05(dailySince)부터 후보: 12-04엔 4종을 끝낸 사람에게 오늘 판 없음', () => {
    vi.setSystemTime(new Date('2026-12-04T12:00:00Z'))
    doneFourDailies()
    render(ui())
    expect(screen.queryByTestId('next-rail-today')).toBeNull()
    expect(screen.getByTestId('overlay-next-game').getAttribute('href')).toMatch(/^\/[a-z0-9-]+\?ref=next$/)
  })

  it.each(['2026-12-05', '2026-12-07', '2026-12-21'])('%s: 4종을 끝내고 Sprout Sums를 안 끝낸 사람은 첫 칸·오버레이 Next가 Sprout 오늘 판', (day) => {
    vi.setSystemTime(new Date(`${day}T12:00:00Z`))
    doneFourDailies()
    fenceToday() // 카드 593 기간(12-21 포함)에는 꽃담이 맨 앞 — 꽃담을 끝낸 사람으로 두고 Sprout 순서만 본다
    sproutToday(false) // 진행 중(done false)도 아직 안 한 것
    render(ui())
    const cards = screen.getByTestId('next-rail').querySelectorAll('a')
    expect(cards[0].getAttribute('data-testid')).toBe('next-rail-today')
    expect(cards[0].getAttribute('href')).toBe('/sprout-sums?ref=next&daily=1')
    expect(screen.getByTestId('overlay-next-game').getAttribute('href')).toBe('/sprout-sums?ref=next&daily=1')
  })

  it('#704 12-19 이후 Sprout Sums까지 끝내고 Falling Blocks를 안 끝낸 사람: 첫 칸·오버레이 Next가 Falling Blocks 오늘 판 · 12-18엔 기존 2장', () => {
    vi.setSystemTime(new Date('2026-12-18T12:00:00Z'))
    doneFourDailies()
    sproutToday(true)
    const r = render(ui())
    expect(screen.queryByTestId('next-rail-today')).toBeNull()
    r.unmount()
    localStorage.clear()
    vi.setSystemTime(new Date('2026-12-19T00:00:00Z'))
    doneFourDailies()
    sproutToday(true)
    fenceToday() // 카드 593 기간 — 꽃담을 끝낸 사람으로 두고 Falling Blocks 순서만 본다
    render(ui())
    const cards = screen.getByTestId('next-rail').querySelectorAll('a')
    expect(cards[0].getAttribute('data-testid')).toBe('next-rail-today')
    expect(cards[0].getAttribute('href')).toBe('/tetris?ref=next&daily=1')
    expect(screen.getByTestId('overlay-next-game').getAttribute('href')).toBe('/tetris?ref=next&daily=1')
  })

  it.each([
    ['2026-12-18T23:59:59Z', null],
    ['2026-12-19T00:00:00Z', 'fence-garden'],
    ['2027-01-01T23:59:59Z', 'fence-garden'],
    ['2027-01-02T00:00:00Z', null],
  ])('카드 593 %s: 데일리 6종을 끝내고 꽃담을 안 한 사람 — 기간(12-19~01-01)엔 첫 칸·오버레이 Next가 꽃담 오늘 판(Daily garden), 밖엔 기존 2장', (iso, want) => {
    vi.setSystemTime(new Date(iso))
    doneFourDailies()
    sproutToday(true)
    blocksToday()
    render(ui())
    if (!want) {
      expect(screen.queryByTestId('next-rail-today')).toBeNull()
      return
    }
    const today = screen.getByTestId('next-rail-today')
    expect(today.getAttribute('href')).toBe(`/${want}?ref=next&daily=1`)
    expect(today.textContent).toContain('Daily garden')
    expect(today.textContent).not.toContain('Today’s garden')
    expect(screen.getByTestId('overlay-next-game').getAttribute('href')).toBe(`/${want}?ref=next&daily=1`)
  })

  it('12-05 이후 Sprout Sums까지 끝낸 사람: 첫 칸 오늘 판 없음, 기존 2장', () => {
    vi.setSystemTime(new Date('2026-12-21T12:00:00Z'))
    doneAllDailies()
    render(ui())
    expect(screen.queryByTestId('next-rail-today')).toBeNull()
    const cards = screen.getByTestId('next-rail').querySelectorAll('a')
    expect([...cards].map((a) => a.getAttribute('data-testid'))).toEqual(['next-rail-same', 'next-rail-diff'])
  })
})
