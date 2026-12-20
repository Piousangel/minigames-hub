import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { Leaderboard } from './Leaderboard'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

type Call = { url: string; init?: RequestInit }

/** /api/leaderboard(GET)·/api/score(POST)·/api/hit를 URL로 나눠 흉내 낸다. 부른 기록을 돌려준다. */
function mockApi({ top, afterSubmit }: { top: { name: string; score: number }[]; afterSubmit?: { name: string; score: number }[] }) {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), init })
      if (String(url).startsWith('/api/leaderboard')) return jsonResponse({ week: '2026-W51', top })
      if (String(url) === '/api/score') return jsonResponse({ week: '2026-W51', top: afterSubmit ?? [] })
      return new Response(null, { status: 204 })
    }),
  )
  return calls
}

const SUBMIT_LINE = /then submit it to the board/

describe('Leaderboard(#730 빈 주간 보드 접기)', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('서버 HTML(첫 상태)은 머리 한 줄 — 안내 문구·Loading 없음', () => {
    const html = renderToString(<Leaderboard slug="2048" />)
    expect(html).toContain('Weekly Top 10')
    expect(html).not.toMatch(SUBMIT_LINE)
    expect(html).not.toMatch(/Loading/)
    expect(html).not.toContain('<ol')
    expect(html).toContain('aria-expanded="false"')
  })

  it('이번 주 기록 0 + 올릴 기록 없음 → 접힌 한 줄(표·안내 문구 없음)', async () => {
    mockApi({ top: [] })
    render(<Leaderboard slug="2048" />)
    const toggle = await screen.findByRole('button', { name: /Show board/ })
    await waitFor(() => expect(screen.getByRole('region', { name: 'Weekly Top 10' })).toHaveAttribute('data-board', 'collapsed'))
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('heading', { level: 2, name: 'Weekly Top 10' })).toBeInTheDocument()
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryByText(SUBMIT_LINE)).toBeNull()
    expect(screen.queryByText(/No scores yet/)).toBeNull()
  })

  it('접힌 한 줄을 누르면 지금 보드가 펼쳐지고, 다시 누르면 접힌다', async () => {
    mockApi({ top: [] })
    render(<Leaderboard slug="2048" />)
    await waitFor(() => expect(screen.getByRole('region', { name: 'Weekly Top 10' })).toHaveAttribute('data-board', 'collapsed'))
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Show board/ }))
    const toggle = screen.getByRole('button', { name: /Hide board/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('No scores yet this week — be the first!')).toBeInTheDocument()
    expect(screen.getByText(SUBMIT_LINE)).toBeInTheDocument()
    await user.click(toggle)
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.getByRole('button', { name: /Show board/ })).toHaveAttribute('aria-expanded', 'false')
  })

  it('기록 1건 이상 → 지금 화면 그대로(표·주차·안내 문구, 접기 버튼 없음)', async () => {
    mockApi({ top: [{ name: 'Ann', score: 4096 }, { name: 'Bo', score: 2048 }] })
    render(<Leaderboard slug="2048" />)
    const list = await screen.findByRole('list')
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('01')
    expect(items[0]).toHaveTextContent('Ann')
    expect(items[0]).toHaveTextContent('4,096')
    expect(screen.getByText('2026-W51')).toBeInTheDocument()
    expect(screen.getByText('Play to set a score, then submit it to the board.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /board/ })).toBeNull()
    expect(screen.getByRole('region', { name: 'Weekly Top 10' })).not.toHaveAttribute('data-board')
  })

  it('이번 주 기록 0이어도 이 기기에 올릴 기록이 있으면 펼친 채 제출 경로를 그대로 둔다(/api/score 계약 그대로)', async () => {
    localStorage.setItem('best:2048', '512')
    localStorage.setItem('lb:name', 'Ann')
    const calls = mockApi({ top: [], afterSubmit: [{ name: 'Ann', score: 512 }] })
    render(<Leaderboard slug="2048" />)
    const submit = await screen.findByRole('button', { name: 'Submit Score 512' })
    expect(screen.queryByRole('button', { name: /Show board/ })).toBeNull()
    const user = userEvent.setup()
    await user.click(submit)
    await screen.findByText('Submitted! Beat your best to climb higher.')
    const score = calls.filter((c) => c.url === '/api/score')
    expect(score).toHaveLength(1)
    expect(score[0].init?.method).toBe('POST')
    expect(JSON.parse(String(score[0].init?.body))).toEqual({ game: '2048', name: 'Ann', score: 512 })
    expect(within(screen.getByRole('list')).getByText('Ann')).toBeInTheDocument()
    expect(localStorage.getItem('submitted:2048')).toBe('512')
  })

  it('API가 없으면 아무것도 그리지 않는다(지금과 같음)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('network'))))
    const { container } = render(<Leaderboard slug="2048" />)
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })
})
