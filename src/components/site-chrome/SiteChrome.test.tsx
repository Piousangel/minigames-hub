import { readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { gamePages } from '@/lib/games/registry'
import { generateStaticParams as categoryParams } from '@/app/category/[slug]/page'
import { generateStaticParams as collectionParams } from '@/app/collection/[slug]/page'
import { allContent } from '@/content'
import { SiteHeader } from './SiteHeader'
import { SiteFooter } from './SiteFooter'
import { HeaderSearchLink } from './HeaderSearchLink'
import { OFFLINE_VAULT_FOOTER_URL } from '@/lib/vault'

let pathname = '/2048'
vi.mock('next/navigation', () => ({ usePathname: () => pathname }))

function hrefs(container: HTMLElement) {
  return new Set([...container.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')!))
}

// R2 이전 헤더·푸터에 있던 내부 링크 — 하나라도 빠지면 내부 링크 수가 줄어든 것(AdSense 필수 페이지 포함).
// #662: noindex 쪽(/leaderboards·/collections·/category/* — 아래 NOINDEX_PREFIXES)은 크롬에서 뺐다(홈 정원 안내판이 계속 링크).
const LEGACY_LINKS = ['/', '/guides', '/about', '/daily', '/privacy', '/terms', '/contact']

// noindex 쪽 경로(category·collection 허브·목록, 리더보드). 크롬은 모든 쪽에 붙으므로 여기로 보내면 크롤이 색인 대상 밖으로 샌다(#661·#662).
const NOINDEX_PREFIXES = ['/category/', '/collection/', '/collections', '/leaderboards']

// 크롬이 가리켜도 되는 라우트 = app 디렉터리에 실제로 있는 것. 정적 라우트는 page.tsx가 있는 폴더를
// 직접 훑고, 동적 라우트 category·collection은 그 페이지의 generateStaticParams로, 게임 /[slug]·가이드 /guides/[slug]는
// 그 generateStaticParams가 읽는 목록(gamePages·allContent)으로 펼친다(페이지 모듈은 폰트 로더를 끌고 와 jsdom에서 못 읽는다).
function staticRoutes(dir: string, prefix = ''): string[] {
  const out: string[] = existsSync(join(dir, 'page.tsx')) ? [prefix || '/'] : []
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    if (!d.isDirectory() || d.name.startsWith('[') || d.name.startsWith('(')) continue
    out.push(...staticRoutes(join(dir, d.name), `${prefix}/${d.name}`))
  }
  return out
}
const KNOWN_ROUTES = new Set([
  ...staticRoutes(join(process.cwd(), 'src/app')),
  ...gamePages.map((g) => `/${g.slug}`),
  ...allContent().map((c) => `/guides/${c.entry.slug}`),
  ...categoryParams().map((p) => `/category/${p.slug}`),
  ...collectionParams().map((p) => `/collection/${p.slug}`),
])

describe('사이트 크롬(헤더·푸터)', () => {
  beforeEach(() => {
    pathname = '/2048'
  })

  it('예전 헤더·푸터의 내부 링크를 하나도 잃지 않는다', () => {
    const { container } = render(
      <>
        <SiteHeader />
        <SiteFooter />
      </>,
    )
    const got = hrefs(container)
    for (const l of LEGACY_LINKS) expect(got, `잃은 링크: ${l}`).toContain(l)
  })

  it('모든 내부 링크는 실제 라우트(또는 홈 앵커)를 가리킨다', () => {
    const { container } = render(
      <>
        <SiteHeader />
        <SiteFooter />
      </>,
    )
    for (const h of hrefs(container)) {
      if (!h.startsWith('/')) continue // Ko-fi 같은 외부 링크
      const path = h.split('#')[0] || '/'
      expect(KNOWN_ROUTES, `없는 라우트: ${h}`).toContain(path)
    }
  })

  it('noindex 쪽(category·collection·collections·leaderboards)으로 가는 링크가 하나도 없다(#662)', () => {
    const { container } = render(
      <>
        <SiteHeader />
        <SiteFooter />
      </>,
    )
    const bad = [...hrefs(container)].filter((h) => NOINDEX_PREFIXES.some((p) => h.split('#')[0].startsWith(p)))
    expect(bad).toEqual([])
  })

  it('가이드 허브와 대표 가이드·인기 게임으로 간다(#662)', () => {
    const { container } = render(
      <>
        <SiteHeader />
        <SiteFooter />
      </>,
    )
    const got = hrefs(container)
    expect([...got].filter((h) => h.startsWith('/guides/')).length).toBeGreaterThanOrEqual(4)
    const games = new Set(gamePages.map((g) => g.slug))
    expect([...got].filter((h) => games.has(h.slice(1))).length).toBeGreaterThanOrEqual(2)
  })

  it('내비 3개(D12) — All games 숫자는 gamePages에서 계산', () => {
    render(<SiteHeader />)
    // lg용·모바일용 두 벌이 DOM에 있다(한 벌은 CSS로 숨김).
    expect(screen.getAllByRole('link', { name: 'Guides' })).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: `All games (${gamePages.length})` })).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: 'Solitaire' })).toHaveLength(2)
  })

  it('오늘 pill은 /daily, 접근 이름에 첫 방문 문구 전체가 들어간다', () => {
    render(<SiteHeader />)
    const pill = screen.getByRole('link', { name: '3 free daily puzzles' })
    expect(pill).toHaveAttribute('href', '/daily')
  })

  it('검색 버튼: 다른 페이지에선 가로채지 않고 /#search 로 보낸다(포커스는 도착한 홈 GameBrowser가)', () => {
    render(
      <>
        <HeaderSearchLink />
        {/* 다른 페이지에 같은 id가 있더라도 홈이 아니면 건드리지 않는다 */}
        <input id="search" aria-label="Other input" />
      </>,
    )
    const link = screen.getByRole('link', { name: 'Search games' })
    expect(link).toHaveAttribute('href', '/#search')
    fireEvent.click(link)
    expect(document.activeElement).not.toBe(screen.getByLabelText('Other input'))
  })

  it('검색 버튼: 홈에선 검색 입력으로 포커스를 옮긴다', () => {
    pathname = '/'
    render(
      <>
        <HeaderSearchLink />
        <input id="search" aria-label="Search games input" />
      </>,
    )
    const input = screen.getByLabelText('Search games input')
    input.scrollIntoView = vi.fn()
    fireEvent.click(screen.getByRole('link', { name: 'Search games' }))
    expect(document.activeElement).toBe(input)
    expect(window.location.hash).toBe('#search')
  })

  it('푸터에 24-Game Offline Vault ($4.99) 셀프서브 외부 링크가 안전 속성으로 노출된다', () => {
    const { container } = render(<SiteFooter />)
    const vaultLink = screen.getByTestId('footer-vault-link')
    expect(vaultLink).toHaveTextContent('Offline 24-Game Vault ($4.99)')
    expect(vaultLink).toHaveAttribute('href', OFFLINE_VAULT_FOOTER_URL)
    expect(vaultLink).toHaveAttribute('target', '_blank')
    expect(vaultLink).toHaveAttribute('rel', 'noopener noreferrer')
    expect(container.textContent ?? '').not.toMatch(/trust[\s_-]*nothing/i)
  })
})
