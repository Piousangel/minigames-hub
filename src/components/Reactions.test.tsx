import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, waitFor, act } from '@testing-library/react'
import { Reactions } from './Reactions'

// 00시 QA 11-19: 200 응답인데 counts가 없으면 counts[emoji]에서 터져 게임 페이지 전체가
// "Application error"로 바뀌었다. 깨진 응답은 숨김 처리, 정상 응답은 그대로 보여야 한다.
function mockFetch(body: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status: 200 })))
}

describe('Reactions — 깨진 API 응답 방어', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  it('counts가 없는 200 응답이면 크래시 없이 숨긴다', async () => {
    mockFetch({})
    const { container } = render(<Reactions slug="slime-slide" />)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(container.querySelector('[data-testid="reactions"]')).toBeNull()
    const slot = container.firstElementChild
    expect(slot?.getAttribute('data-reactions-state')).toBe('unavailable')
    expect(slot?.className).toContain('h-12')
  })

  it('초기 로딩·404 오프라인 모두 동일 높이(h-12) 슬롯을 유지해 CLS를 방지한다', async () => {
    let resolveFetch!: (res: Response) => void
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>((resolve) => {
        resolveFetch = resolve
      })),
    )

    const { container } = render(<Reactions slug="2048" />)
    const slot = container.firstElementChild
    expect(slot).not.toBeNull()
    expect(slot?.getAttribute('data-reactions-state')).toBe('loading')
    expect(slot?.className).toContain('h-12')
    expect(container.querySelector('[data-testid="reactions"]')).toBeNull()

    await act(async () => {
      resolveFetch(new Response('', { status: 404 }))
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(slot?.getAttribute('data-reactions-state')).toBe('unavailable')
    expect(slot?.className).toContain('h-12')
    expect(container.querySelector('[data-testid="reactions"]')).toBeNull()
  })

  it('정상 응답이면 동일 높이 슬롯 안에 44px 버튼과 숫자를 보여 준다', async () => {
    mockFetch({ counts: { '🔥': 3, '😂': 0, '😭': 0, '💀': 0 } })
    render(<Reactions slug="slime-slide" />)
    const root = await waitFor(() => screen.getByTestId('reactions'))
    expect(root.getAttribute('data-reactions-state')).toBe('ready')
    expect(root.className).toContain('h-12')
    expect(screen.getByText('3')).toBeInTheDocument()
    const buttons = screen.getAllByRole('button')
    expect(buttons).toHaveLength(4)
    for (const btn of buttons) {
      expect(btn.className).toContain('h-11')
    }
  })

  it('slug가 바뀌면 이전 available=false·구 counts를 즉시 초기화하고 새 게임 데이터를 불러온다', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ counts: { '🔥': 7, '😂': 2, '😭': 0, '💀': 1 } }), { status: 200 }),
      )
    vi.stubGlobal('fetch', fetchMock)

    const { container, rerender } = render(<Reactions slug="2048" />)
    await waitFor(() => {
      expect(container.firstElementChild?.getAttribute('data-reactions-state')).toBe('unavailable')
    })

    rerender(<Reactions slug="tetris" />)
    const ready = await waitFor(() => screen.getByTestId('reactions'))
    expect(ready.getAttribute('data-reactions-state')).toBe('ready')
    expect(screen.getByText('7')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(String(fetchMock.mock.calls[1][0])).toContain('game=tetris')
  })
})
