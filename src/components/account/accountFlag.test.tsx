// 플래그 꺼짐 = 노출 0 오답 검사(#418): 꺼진 빌드에서 푸터·GameStats·DailyDock·결과 시트 링크가 하나라도 보이면 실패.
// 켜진 경우 조건(plays>0 · 연속 ≥3 · 30일 숨김)도 함께 본다.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, fireEvent, waitFor } from '@testing-library/react'

vi.mock('next/navigation', () => ({ usePathname: () => '/snake' }))

const today = new Date().toISOString().slice(0, 10)

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('stats:snake', JSON.stringify({ plays: 4, wins: 0 }))
  localStorage.setItem('site:streak', JSON.stringify({ lastDate: today, streak: 5 }))
})
afterEach(() => {
  vi.unstubAllEnvs()
})

async function load(enabled: boolean) {
  vi.resetModules()
  vi.stubEnv('NEXT_PUBLIC_AUTH_ENABLED', enabled ? 'true' : '')
  const [{ SiteFooter }, { GameStats }, { DailyDock }, links] = await Promise.all([
    import('@/components/site-chrome/SiteFooter'),
    import('@/components/GameStats'),
    import('@/components/DailyDock'),
    import('./AccountLinks'),
  ])
  return { SiteFooter, GameStats, DailyDock, links }
}

const accountLinks = (c: HTMLElement) => c.querySelectorAll('a[href="/account"]').length

describe('AUTH_ENABLED 꺼짐', () => {
  it('푸터·GameStats·DailyDock 어디에도 /account 링크가 없다', async () => {
    const { SiteFooter, GameStats, DailyDock } = await load(false)
    const { container } = render(
      <>
        <SiteFooter />
        <GameStats slug="snake" />
        <DailyDock />
      </>,
    )
    await new Promise((r) => setTimeout(r, 0))
    expect(accountLinks(container)).toBe(0)
  })
})

describe('AUTH_ENABLED 켜짐', () => {
  it('푸터 1·GameStats(plays>0) 1·DailyDock(연속 ≥3) 1', async () => {
    const { SiteFooter, GameStats, DailyDock } = await load(true)
    const f = render(<SiteFooter />)
    expect(accountLinks(f.container)).toBe(1)
    const g = render(<GameStats slug="snake" />)
    await waitFor(() => expect(accountLinks(g.container)).toBe(1))
    const d = render(<DailyDock />)
    await waitFor(() => expect(accountLinks(d.container)).toBe(1))
  })

  it('조건 미달이면 숨김: plays 0 → GameStats 없음, 연속 2 → DailyDock 없음', async () => {
    localStorage.setItem('stats:snake', JSON.stringify({ plays: 0, wins: 0 }))
    localStorage.setItem('site:streak', JSON.stringify({ lastDate: today, streak: 2 }))
    const { GameStats, DailyDock } = await load(true)
    const { container } = render(
      <>
        <GameStats slug="snake" />
        <DailyDock />
      </>,
    )
    await new Promise((r) => setTimeout(r, 0))
    expect(accountLinks(container)).toBe(0)
  })

  it('결과 시트 넛지: 연속 ≥3에서만, Not now → 30일 숨김(쿠키 아님)', async () => {
    const { links } = await load(true)
    expect(render(<links.AccountNudge streak={2} />).container.textContent).toBe('')
    const r = render(<links.AccountNudge streak={3} />)
    fireEvent.click(await r.findByText('Not now'))
    expect(r.queryByTestId('account-nudge')).toBeNull()
    expect(document.cookie).toBe('')
    expect(links.nudgeHidden(localStorage.getItem(links.NUDGE_HIDE_KEY), Date.now())).toBe(true)
    expect(links.nudgeHidden(localStorage.getItem(links.NUDGE_HIDE_KEY), Date.now() + links.NUDGE_HIDE_MS + 1)).toBe(false)
  })
})
