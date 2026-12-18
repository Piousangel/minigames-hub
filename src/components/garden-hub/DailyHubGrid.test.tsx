import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { gamePages } from '@/lib/games/registry'
import { gameMeta } from '@/lib/games/gameMeta'
import { ORIGINAL_SLUGS } from '@/lib/games/nextGame'
import { dailyHubWindows } from '@/lib/games/dailyHubFirst'
import { GardenGameGrid, categoryOf } from './GardenHub'
import { DailyHubGrid } from './DailyHubGrid'

// /daily 격자(카드 593): 기간 밖이면 예전 GardenGameGrid와 같은 출력, 기간 안이면 꽃담 첫 칸 + 그 링크에만 ?ref=daily-hub.
const at = (iso: string) => Date.parse(iso)
const games = gamePages.filter((g) => gameMeta[g.slug]?.daily)
const cards = games.map((g) => ({ slug: g.slug, h1: g.h1, shortDescription: g.shortDescription, category: categoryOf(g.slug) }))
const windows = dailyHubWindows(gameMeta, ORIGINAL_SLUGS)
const grid = (builtAt: number) => <DailyHubGrid games={cards} label="Daily games" windows={windows} builtAt={builtAt} />
const hrefs = (root: ParentNode) => [...root.querySelectorAll('li > div > a')].map((a) => a.getAttribute('href'))
const html = (s: string) => {
  const d = document.createElement('div')
  d.innerHTML = s
  return d
}

beforeEach(() => vi.useFakeTimers({ toFake: ['Date'] }))
afterEach(() => vi.useRealTimers())

describe('DailyHubGrid(/daily 첫 칸, 카드 593)', () => {
  it('기간 밖 diff 0: 01-07(꽃담 dailySince 12-16 + 21일 다음 날) 빌드의 정적 HTML이 GardenGameGrid와 글자까지 같다', () => {
    vi.setSystemTime(new Date('2027-01-07T00:00:00Z'))
    expect(renderToStaticMarkup(grid(at('2027-01-07T00:00:00Z')))).toBe(renderToStaticMarkup(<GardenGameGrid games={games} label="Daily games" />))
    // 마운트 뒤(클라이언트 시계)도 그대로
    const { container } = render(grid(at('2027-01-07T00:00:00Z')))
    const { container: before } = render(<GardenGameGrid games={games} label="Daily games" />)
    expect(container.innerHTML).toBe(before.innerHTML)
  })

  it('기간 안 빌드: 정적 HTML 첫 칸이 꽃담이고 그 링크에만 ?ref=daily-hub, 카드 수·나머지 순서는 그대로', () => {
    vi.setSystemTime(new Date('2026-12-20T03:00:00Z'))
    const root = html(renderToStaticMarkup(grid(at('2026-12-20T03:00:00Z'))))
    const h = hrefs(root)
    expect(h).toHaveLength(cards.length)
    expect(h[0]).toBe('/fence-garden?ref=daily-hub')
    expect(h.filter((x) => x?.includes('ref=')).length).toBe(1)
    expect(h.slice(1)).toEqual(cards.filter((c) => c.slug !== 'fence-garden').map((c) => `/${c.slug}`))
    expect(cards[0].slug).not.toBe('fence-garden') // 예전 순서에서는 맨 앞이 아니었다(옮긴 게 보이는 검사)
  })

  it('클라이언트 시계로 다시 고른다: 빌드가 기간 안(12-20)이어도 지금이 01-07이면 마운트 뒤 예전 순서·태그 0', () => {
    vi.setSystemTime(new Date('2027-01-07T00:00:00Z'))
    const { container } = render(grid(at('2026-12-20T00:00:00Z')))
    expect(hrefs(container)).toEqual(cards.map((c) => `/${c.slug}`))
  })

  it('빌드가 기간 전(12-15)이어도 지금이 12-19면 마운트 뒤 꽃담이 첫 칸', () => {
    vi.setSystemTime(new Date('2026-12-19T01:00:00Z'))
    const { container } = render(grid(at('2026-12-15T12:00:00Z')))
    expect(hrefs(container)[0]).toBe('/fence-garden?ref=daily-hub')
  })
})
