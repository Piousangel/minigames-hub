import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'

let pathname = '/daily'
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => pathname }))
vi.mock('@/lib/hit', async (orig) => ({ ...(await orig<typeof import('@/lib/hit')>()), sendHit: vi.fn() }))

import { gamePages } from '@/lib/games/registry'
import { gameMeta } from '@/lib/games/gameMeta'
import { ORIGINAL_SLUGS } from '@/lib/games/nextGame'
import { DAILY_URL_SLUGS } from '@/lib/games/dailyFirst'
import { dailyHubFirst, dailyHubWindows } from '@/lib/games/dailyHubFirst'
import { GARDEN_DONE_EVENT, doneKey } from '@/lib/daily/result'
import { GARDEN_SLUGS } from '@/lib/home/garden'
import { entryTag } from '@/lib/hit'
import { SiteHeader } from '@/components/site-chrome/SiteHeader'
import { DAILY_TODAY_REF, DailyTodayRow } from './DailyTodayRow'

// 카드 823: /daily 맨 위 '오늘의 정원' 줄. 헤더 pill과 같은 판정(useTodayGarden → readGarden)으로 기록 0·1·3 상태를 그리고,
// 정적 HTML은 늘 first 모양이다. 시계는 Date만 가짜(타이머는 진짜).
const windows = dailyHubWindows(gameMeta, ORIGINAL_SLUGS)
const rowSlugs = new Set<string>([...GARDEN_SLUGS, ...windows.map((w) => w.slug)])
const titles = Object.fromEntries(gamePages.filter((g) => rowSlugs.has(g.slug)).map((g) => [g.slug, g.h1]))
// page.tsx와 같은 props
const row = (builtAt: number) => <DailyTodayRow titles={titles} windows={windows} builtAt={builtAt} dailyParamSlugs={DAILY_URL_SLUGS} />

// 기간 밖(02-04 — Botanical Mahjong dailySince 01-13 + 21일 다음 날): 새 데일리 칸 없이 정원 3칸만 보는 기본 시계
const OUT = new Date('2027-02-04T12:00:00Z')
const IN = new Date('2026-12-20T03:00:00Z')

/** 테스트 환경의 현지 날짜(말랑 키는 현지 자정 기준) */
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const utcDay = (d: Date) => d.toISOString().slice(0, 10)

/** R5 완료 기록(결과 시트가 남기는 것) — 말랑은 현지 날짜, 나머지는 UTC 날짜 키. */
function markDone(slug: string, now: Date, day = slug === 'slime-slide' ? localDay(now) : utcDay(now)) {
  localStorage.setItem(doneKey(day, slug), JSON.stringify({ slug, day, primary: { label: 'points', value: 7 }, streak: 1, bloomed: true }))
}

const cell = (slug: string) => screen.getByTestId(`daily-today-${slug}`)
const states = () => GARDEN_SLUGS.map((s) => cell(s).getAttribute('data-state'))

const prevTZ = process.env.TZ
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(OUT)
  localStorage.clear()
  pathname = '/daily'
})
afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
  if (prevTZ === undefined) delete process.env.TZ
  else process.env.TZ = prevTZ
})

describe('DailyTodayRow — 정적 HTML(카드 823)', () => {
  it('정적 HTML은 저장소와 무관하게 first 모양: 정원 3칸 모두 Play, 윗줄은 pill 첫 방문 글, 링크는 오늘 판(?ref=daily-today)', () => {
    for (const s of GARDEN_SLUGS) markDone(s, OUT) // 서버 렌더는 저장소를 읽지 않는다
    const html = renderToStaticMarkup(row(OUT.getTime()))
    const d = document.createElement('div')
    d.innerHTML = html
    const nav = d.querySelector('[data-testid="daily-today"]')!
    expect(nav.getAttribute('data-state')).toBe('first')
    expect(d.querySelector('[data-testid="daily-today-summary"]')!.textContent).toBe('3 free daily puzzles · pick one')
    const links = [...d.querySelectorAll('a')]
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/slime-slide?ref=daily-today', '/plop-landing?ref=daily-today', '/acorn-hop?ref=daily-today'])
    expect(links.map((a) => a.getAttribute('data-state'))).toEqual(['unplayed', 'unplayed', 'unplayed'])
    expect(links.map((a) => a.textContent)).toEqual(['Slime Slide Play', 'Plop Landing Play', 'Acorn Hop Play'])
    // 그리드 첫 칸 태그(daily-hub)와 섞이지 않는다 — e2e가 daily-hub 링크를 1개로 센다
    expect(html).not.toContain('daily-hub')
    expect(entryTag(`?ref=${DAILY_TODAY_REF}`)).toBe(DAILY_TODAY_REF)
  })
})

describe('DailyTodayRow — 기록 0·1·3(마운트 뒤, 카드 823)', () => {
  it('기록 0: first — 3칸 모두 Play, "3 free daily puzzles · pick one"', () => {
    render(row(OUT.getTime()))
    expect(screen.getByTestId('daily-today')).toHaveAttribute('data-state', 'first')
    expect(states()).toEqual(['unplayed', 'unplayed', 'unplayed'])
    expect(screen.getByTestId('daily-today-summary')).toHaveTextContent('3 free daily puzzles · pick one')
  })

  it('기록 1(Acorn Hop): "Today 1/3 · 2 left today" — Acorn Bloomed, Slime·Plop은 Play 링크로 남는다', () => {
    markDone('acorn-hop', OUT)
    render(row(OUT.getTime()))
    expect(screen.getByTestId('daily-today')).toHaveAttribute('data-state', 'in-progress')
    expect(screen.getByTestId('daily-today-summary')).toHaveTextContent('Today 1/3 · 2 left today')
    expect(states()).toEqual(['unplayed', 'unplayed', 'bloomed'])
    expect(within(cell('acorn-hop')).getByText('Bloomed')).toBeInTheDocument()
    for (const s of ['slime-slide', 'plop-landing']) {
      expect(within(cell(s)).getByText('Play')).toBeInTheDocument()
      expect(cell(s)).toHaveAttribute('href', `/${s}?ref=daily-today`)
    }
  })

  it('기록 3: "Garden full · see you tomorrow" — 3칸 모두 Bloomed', () => {
    for (const s of GARDEN_SLUGS) markDone(s, OUT)
    render(row(OUT.getTime()))
    expect(screen.getByTestId('daily-today')).toHaveAttribute('data-state', 'complete')
    expect(screen.getByTestId('daily-today-summary')).toHaveTextContent('Garden full · see you tomorrow')
    expect(states()).toEqual(['bloomed', 'bloomed', 'bloomed'])
    expect(screen.queryAllByText('Play')).toHaveLength(0)
  })

  it('어제 기록·깨진 기록·페이지를 연 기록(quest)은 세지 않는다 — pill과 같은 R5 완료 기록만', () => {
    markDone('acorn-hop', OUT, '2027-01-22')
    localStorage.setItem(doneKey(utcDay(OUT), 'plop-landing'), '{broken')
    localStorage.setItem(`quest:${utcDay(OUT)}`, JSON.stringify(['slime-slide', 'plop-landing', 'acorn-hop']))
    render(row(OUT.getTime()))
    expect(screen.getByTestId('daily-today')).toHaveAttribute('data-state', 'first')
    expect(states()).toEqual(['unplayed', 'unplayed', 'unplayed'])
  })

  it('같은 탭에서 결과 시트가 완료를 남기면(garden:done 이벤트) 줄이 바로 바뀐다', () => {
    render(row(OUT.getTime()))
    expect(screen.getByTestId('daily-today')).toHaveAttribute('data-state', 'first')
    act(() => {
      markDone('plop-landing', OUT)
      window.dispatchEvent(new CustomEvent(GARDEN_DONE_EVENT))
    })
    expect(states()).toEqual(['unplayed', 'bloomed', 'unplayed'])
    expect(screen.getByTestId('daily-today-summary')).toHaveTextContent('Today 1/3 · 2 left today')
  })
})

describe('DailyTodayRow — 헤더 pill과 같은 판정(카드 823 수락 기준)', () => {
  it('서울 00:30 KST(UTC 전날 15:30): pill이 "Today 2/3"이면 줄도 2칸 Bloomed — 말랑은 현지 날짜, 뿅·도토리는 UTC 날짜', () => {
    process.env.TZ = 'Asia/Seoul'
    const now = new Date('2026-12-18T15:30:00Z') // 12-19 00:30 KST
    vi.setSystemTime(now)
    expect(localDay(now)).toBe('2026-12-19')
    markDone('slime-slide', now, '2026-12-19') // 현지 날짜 → 핌
    markDone('acorn-hop', now, '2026-12-18') // UTC 날짜 → 핌
    markDone('plop-landing', now, '2026-12-19') // 현지 날짜로 남은 뿅 → UTC 기준이라 안 핌
    render(
      <>
        <SiteHeader />
        {row(now.getTime())}
      </>,
    )
    const pill = screen.getByTestId('today-pill')
    expect(pill).toHaveTextContent('Today 2/3')
    expect(screen.getByTestId('daily-today')).toHaveAttribute('data-state', pill.getAttribute('data-state')!)
    expect(screen.getByTestId('daily-today-summary').textContent!.startsWith('Today 2/3')).toBe(true)
    expect(states()).toEqual(['bloomed', 'unplayed', 'bloomed'])
  })

  it.each([0, 1, 2, 3])('기록 %i개: 줄의 Bloomed 칸 수 = pill의 꽃 수(같은 상태)', (n) => {
    for (const s of GARDEN_SLUGS.slice(0, n)) markDone(s, OUT)
    render(
      <>
        <SiteHeader />
        {row(OUT.getTime())}
      </>,
    )
    const pill = screen.getByTestId('today-pill')
    expect(screen.getByTestId('daily-today')).toHaveAttribute('data-state', pill.getAttribute('data-state')!)
    expect(states().filter((s) => s === 'bloomed')).toHaveLength(n)
  })
})

describe('DailyTodayRow — 하이드레이션(카드 823)', () => {
  it('기록 1이 있어도 정적 HTML(first)에 하이드레이션 경고 0, 마운트 뒤 in-progress로 바뀐다', async () => {
    markDone('slime-slide', OUT)
    const html = renderToString(row(OUT.getTime()))
    const container = document.createElement('div')
    container.innerHTML = html
    document.body.appendChild(container)
    const recoverable: unknown[] = []
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    let root: ReturnType<typeof hydrateRoot> | undefined
    try {
      expect(container.querySelector('[data-testid="daily-today"]')).toHaveAttribute('data-state', 'first')
      await act(async () => {
        root = hydrateRoot(container, row(OUT.getTime()), { onRecoverableError: (e) => recoverable.push(e) })
      })
      expect(recoverable).toEqual([])
      expect(errors.mock.calls.filter((c) => /hydrat/i.test(String(c[0])))).toEqual([])
      expect(container.querySelector('[data-testid="daily-today"]')).toHaveAttribute('data-state', 'in-progress')
      expect(container.querySelector('[data-testid="daily-today-slime-slide"]')).toHaveAttribute('data-state', 'bloomed')
    } finally {
      await act(async () => root?.unmount())
      errors.mockRestore()
      container.remove()
    }
  })
})

describe('DailyTodayRow — 기간 안 새 오리지널 데일리 한 칸(그리드 첫 칸과 같은 판정)', () => {
  it('12-20: 정적 HTML에 꽃담 칸(/fence-garden?ref=daily-today&daily=1, Play), 정원 3칸 수·상태는 그대로', () => {
    vi.setSystemTime(IN)
    const d = document.createElement('div')
    d.innerHTML = renderToStaticMarkup(row(IN.getTime()))
    const fresh = d.querySelector('[data-testid="daily-today-new"]')!
    expect(fresh.getAttribute('href')).toBe('/fence-garden?ref=daily-today&daily=1')
    expect(fresh.textContent).toBe('New daily Fence Garden Play')
    expect(d.querySelectorAll('li')).toHaveLength(3)
  })

  it('꽃담 오늘 판을 끝냈으면 "Played today" — 정원 꽃 수(pill x/3)에는 들지 않는다', () => {
    vi.setSystemTime(IN)
    markDone('fence-garden', IN)
    render(
      <>
        <SiteHeader />
        {row(IN.getTime())}
      </>,
    )
    expect(screen.getByTestId('daily-today-new')).toHaveAttribute('data-state', 'played')
    expect(screen.getByTestId('daily-today-new')).toHaveTextContent('Played today')
    expect(screen.getByTestId('daily-today')).toHaveAttribute('data-state', 'first')
    expect(screen.getByTestId('today-pill')).toHaveAttribute('data-state', 'first')
  })

  it('칸 수는 빌드 시각으로만 정한다(마운트 뒤 칸을 넣거나 빼면 아래가 밀린다): 빌드 12-20·지금 01-12이면 칸이 남고, 빌드 01-12·지금 12-20이면 칸이 없다', () => {
    vi.setSystemTime(OUT)
    const { unmount } = render(row(IN.getTime()))
    expect(screen.getByTestId('daily-today-new')).toHaveAttribute('data-slug', 'fence-garden')
    expect(screen.getAllByRole('link')).toHaveLength(4)
    unmount()
    vi.setSystemTime(IN)
    render(row(OUT.getTime()))
    expect(screen.queryByTestId('daily-today-new')).toBeNull()
    expect(screen.getAllByRole('link')).toHaveLength(3)
  })

  it('클라이언트 시계는 같은 칸 안의 게임만 바꾼다: 빌드 때 첫 칸 후보가 다른 게임이었어도 지금 기간 안 게임(12-20 꽃담)으로', () => {
    const built = Date.parse('2026-12-10T12:00:00Z')
    const builtPick = dailyHubFirst(windows, built)
    expect(builtPick).not.toBeNull()
    expect(builtPick).not.toBe('fence-garden') // 빌드 시각에는 꽃담 기간 전(dailySince 12-16)
    expect(renderToStaticMarkup(row(built))).toContain(`data-slug="${builtPick}"`)
    vi.setSystemTime(IN)
    render(row(built))
    expect(screen.getByTestId('daily-today-new')).toHaveAttribute('data-slug', 'fence-garden')
    expect(screen.getByTestId('daily-today-new')).toHaveAttribute('href', '/fence-garden?ref=daily-today&daily=1')
  })
})
