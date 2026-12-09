import { describe, expect, it, vi } from 'vitest'
import { renderToString } from 'react-dom/server'
import { act, render, screen } from '@testing-library/react'

/**
 * #456 ①: `/tools/slime-proto`는 정적 내보내기라 서버 렌더 HTML이 빌드한 날 구워진다. 시험판(plan 없음)이 서버 렌더 중에
 * 날짜·판을 고르면 빌드일 ≠ 방문일에 하이드레이션이 어긋난다 → 서버 렌더에서는 날짜를 읽지 않고, 마운트 뒤 그날 판을 고른다.
 */
const calls = vi.hoisted(() => ({ today: 0, plan: 0 }))
vi.mock('@/lib/dailyDate', async (orig) => {
  const m = await orig<typeof import('@/lib/dailyDate')>()
  return {
    ...m,
    todayLocal: () => {
      calls.today++
      return '2026-12-14'
    },
  }
})
vi.mock('@/lib/games/slime/plan', async (orig) => {
  const m = await orig<typeof import('@/lib/games/slime/plan')>()
  return {
    ...m,
    planForDay: (d: string) => {
      calls.plan++
      return m.planForDay(d)
    },
  }
})
vi.mock('@/lib/hit', () => ({ sendHit: () => {}, visitorId: () => 'v' }))

import { SlimeProto } from './SlimeProto'

describe('SlimeProto 시험판 — 서버 렌더에서 날짜·판을 고르지 않는다(#456 ①)', () => {
  it('서버 렌더(빌드 시점)는 todayLocal·planForDay를 부르지 않고 자리만 둔다', () => {
    calls.today = calls.plan = 0
    const html = renderToString(<SlimeProto />)
    expect(calls.today).toBe(0)
    expect(calls.plan).toBe(0)
    expect(html).toContain('aria-busy="true"')
    expect(html).not.toContain('slime-canvas')
  })
  it('마운트 뒤에는 오늘 판으로 보드가 뜬다', async () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    calls.today = calls.plan = 0
    await act(async () => {
      render(<SlimeProto />)
    })
    expect(calls.today).toBeGreaterThan(0)
    expect(screen.getByTestId('slime-canvas')).toBeInTheDocument()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })
})
