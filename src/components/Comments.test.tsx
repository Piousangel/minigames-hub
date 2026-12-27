import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Comments } from './Comments'

function mockFetchSequence(handlers: Array<(url: string, init?: RequestInit) => Response | Promise<Response>>) {
  let i = 0
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const h = handlers[Math.min(i, handlers.length - 1)]
      i++
      return h(url, init)
    }),
  )
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

describe('Comments', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders existing comments and posts a new one', async () => {
    mockFetchSequence([
      () => jsonResponse({ comments: [{ name: 'Alice', text: 'fun game', createdAt: 1 }] }),
      () =>
        jsonResponse({
          comments: [
            { name: 'Bob', text: 'me too', createdAt: 2 },
            { name: 'Alice', text: 'fun game', createdAt: 1 },
          ],
        }),
    ])

    render(<Comments slug="snake" />)
    await screen.findByTestId('comments')
    expect(screen.getByText('fun game')).toBeInTheDocument()
    // 댓글 1건 이상 = 지금 화면 그대로(폼이 펼쳐져 있고 접기 버튼 없음, #730)
    expect(screen.getByLabelText('Your comment')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Leave a comment/ })).toBeNull()

    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Your name'), 'Bob')
    await user.type(screen.getByLabelText('Your comment'), 'me too')
    await user.click(screen.getByRole('button', { name: 'Post' }))

    await waitFor(() => expect(screen.getByText('me too')).toBeInTheDocument())
    // 제출 폼이 비워짐
    expect(screen.getByLabelText('Your comment')).toHaveValue('')
  })

  it('shows a rate-limit message on 429 without clearing the draft', async () => {
    mockFetchSequence([
      () => jsonResponse({ comments: [] }),
      () => jsonResponse({ error: 'slow down' }, 429),
    ])

    render(<Comments slug="snake" />)
    await screen.findByTestId('comments')

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Leave a comment/ })) // 0건은 접힌 한 줄(#730)
    await user.type(screen.getByLabelText('Your comment'), 'again')
    await user.click(screen.getByRole('button', { name: 'Post' }))

    await screen.findByRole('alert')
    expect(screen.getByLabelText('Your comment')).toHaveValue('again')
  })

  it('shows a link-specific message when the server rejects a link', async () => {
    mockFetchSequence([
      () => jsonResponse({ comments: [] }),
      () => jsonResponse({ error: 'links not allowed' }, 400),
    ])

    render(<Comments slug="snake" />)
    await screen.findByTestId('comments')

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Leave a comment/ })) // 0건은 접힌 한 줄(#730)
    await user.type(screen.getByLabelText('Your comment'), 'visit www.spam.com')
    await user.click(screen.getByRole('button', { name: 'Post' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Links aren’t allowed')
  })

  it('shows a friendly server moderation message on 400 and renders a 1-click mailto Report link on each comment', async () => {
    mockFetchSequence([
      () => jsonResponse({ comments: [{ name: 'Alice', text: 'fun game', createdAt: 1 }] }),
      () =>
        jsonResponse(
          { error: 'profanity', message: 'Please keep comments friendly — profanity is not allowed.' },
          400,
        ),
    ])

    render(<Comments slug="snake" />)
    await screen.findByTestId('comments')

    const reportLink = screen.getByRole('link', { name: 'Report comment by Alice' })
    expect(reportLink).toHaveTextContent('Report')
    const href = reportLink.getAttribute('href') ?? ''
    expect(href).toMatch(/^mailto:hello@quickminigames\.site\?subject=Report%20comment%20/)
    expect(decodeURIComponent(href)).toContain('/snake')
    expect(decodeURIComponent(href)).toContain('fun game')

    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Your comment'), 'bad words')
    await user.click(screen.getByRole('button', { name: 'Post' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Please keep comments friendly — profanity is not allowed.')
  })

  it('0건이면 목록·폼을 접고 버튼 한 줄만 둔다(No comments yet 없음, #730)', async () => {
    mockFetchSequence([() => jsonResponse({ comments: [] })])
    render(<Comments slug="snake" />)
    const section = await screen.findByTestId('comments')
    expect(screen.getByRole('heading', { level: 2, name: 'Comments' })).toBeInTheDocument()
    const toggle = screen.getByRole('button', { name: /Leave a comment/ })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByLabelText('Your comment')).toBeNull()
    expect(screen.queryByLabelText('Your name')).toBeNull()
    expect(screen.queryByRole('list')).toBeNull()
    expect(section).not.toHaveTextContent('No comments yet')
  })

  it('버튼을 누르면 폼이 열리고(글 칸에 포커스) 첫 댓글을 올리면 목록이 보인다', async () => {
    let posted: RequestInit | undefined
    mockFetchSequence([
      () => jsonResponse({ comments: [] }),
      (_url, init) => {
        posted = init
        return jsonResponse({ comments: [{ name: 'Anon', text: 'first!', createdAt: 1 }] })
      },
    ])
    render(<Comments slug="snake" />)
    await screen.findByTestId('comments')

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Leave a comment/ }))
    expect(screen.getByRole('button', { name: /Leave a comment/ })).toHaveAttribute('aria-expanded', 'true')
    const box = screen.getByLabelText('Your comment')
    expect(box).toHaveFocus()
    expect(screen.queryByText(/No comments yet/)).toBeNull()

    await user.type(box, 'first!')
    await user.click(screen.getByRole('button', { name: 'Post' }))
    await waitFor(() => expect(screen.getByText('first!')).toBeInTheDocument())
    // /api/comment 요청 계약 그대로
    expect(posted?.method).toBe('POST')
    expect(JSON.parse(String(posted?.body))).toEqual({ game: 'snake', name: '', text: 'first!', hp: '' })
    // 1건이 생기면 지금 화면(폼 + 목록), 접기 버튼 없음
    expect(screen.getByLabelText('Your comment')).toHaveValue('')
    expect(screen.queryByRole('button', { name: /Leave a comment/ })).toBeNull()
  })

  it('does not render when the comments API is unavailable', async () => {
    mockFetchSequence([() => Promise.reject(new Error('network error'))])
    const { container } = render(<Comments slug="snake" />)
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })
})
