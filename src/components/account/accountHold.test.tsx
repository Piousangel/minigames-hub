// #431-M5 /account 확인 상자: 다른 계정의 기록이 있는 기기에서 로그인하면 묻기 전 동기화 0, '합치기'를 눌러야 동기화.
// #431-④ Undo 문구: 병합 뒤 새로 세운 기록은 지켰다고 알린다.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, waitFor } from '@testing-library/react'
import { AccountPanel, undoMessage } from './AccountPanel'

const calls: string[] = []
beforeEach(() => {
  localStorage.clear()
  calls.length = 0
  vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
    calls.push(`${init.method ?? 'GET'} ${path}`)
    const j = (b: unknown) => new Response(JSON.stringify(b), { status: 200 })
    if (path === '/api/me') return j({ signedIn: true, csrf: 'c', sync: null })
    if (path === '/api/sync' && (init.method ?? 'GET') === 'GET') return j({ version: 1, data: { v: 1, items: { 'best:snake': '90' } } })
    if (path === '/api/sync') return j({ ok: true, version: 2 })
    return new Response('{}', { status: 404 })
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('M5 계정 확인 상자', () => {
  it('대기 중이면 묻는 상자만 — 동기화 요청 0, Undo·덮어쓰기 버튼 없음 → 합치기를 누르면 동기화하고 표지를 바꾼다', async () => {
    localStorage.setItem('best:snake', '5')
    localStorage.setItem('sync:account', 'A')
    localStorage.setItem('sync:backup', JSON.stringify({ at: 1, previous: { 'best:snake': '1' }, added: [] }))
    localStorage.setItem('sync:paused', 'account:B')
    const r = render(<AccountPanel />)
    await r.findByTestId('account-hold')
    expect(r.queryByTestId('sync-paused')).toBeNull()
    expect(r.queryByText('Undo last merge')).toBeNull()
    expect(calls.filter((c) => c.includes('/api/sync'))).toEqual([])
    fireEvent.click(r.getByText('Keep them on this device only'))
    await r.findByText(/Nothing was merged/)
    expect(calls.filter((c) => c.includes('/api/sync'))).toEqual([])
    fireEvent.click(r.getByText('Merge into this account'))
    await waitFor(() => expect(calls).toContain('GET /api/sync')) // 서버본과 같아지면 PUT은 생략(멱등)
    expect(localStorage.getItem('sync:account')).toBe('B')
    expect(localStorage.getItem('best:snake')).toBe('90')
    await waitFor(() => expect(r.queryByTestId('account-hold')).toBeNull())
  })
})

describe('M5 로그인 순간', () => {
  async function signInAs(sub: string) {
    vi.resetModules()
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_CLIENT_ID', 'test-client')
    let signedIn = false
    vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
      calls.push(`${init.method ?? 'GET'} ${path}`)
      const j = (b: unknown) => new Response(JSON.stringify(b), { status: 200 })
      if (path === '/api/me') return j(signedIn ? { signedIn: true, csrf: 'c', sync: null } : { signedIn: false })
      if (path === '/api/auth/nonce') return j({ nonce: 'n' })
      if (path === '/api/auth/google') return (signedIn = true), j({ ok: true, csrf: 'c' })
      if (path === '/api/auth/logout') return (signedIn = false), j({ ok: true })
      if (path === '/api/sync' && (init.method ?? 'GET') === 'GET') return j({ version: 1, data: { v: 1, items: { 'best:snake': '90' } } })
      if (path === '/api/sync') return j({ ok: true, version: 2 })
      return new Response('{}', { status: 404 })
    })
    let callback: ((r: { credential?: string }) => Promise<void>) | undefined
    window.google = { accounts: { id: { initialize: (o) => void (callback = o.callback as typeof callback), renderButton: () => {}, disableAutoSelect: () => {} } } }
    const { AccountPanel: Panel } = await import('./AccountPanel')
    const r = render(<Panel />)
    await waitFor(() => expect(callback).toBeDefined())
    const token = ['x', Buffer.from(JSON.stringify({ sub })).toString('base64url'), 's'].join('.')
    await callback!({ credential: token })
    return r
  }
  afterEach(() => {
    vi.unstubAllEnvs()
    delete window.google
  })

  it('앞서 다른 계정과 합친 기기 → 묻는 상자, 동기화 0 · sync:paused=account:<표지>', async () => {
    localStorage.setItem('best:snake', '5')
    localStorage.setItem('sync:account', 'someone-else-tag')
    const r = await signInAs('sub-B')
    await r.findByTestId('account-hold')
    expect(calls.filter((c) => c.includes('/api/sync'))).toEqual([])
    expect(localStorage.getItem('sync:paused')).toMatch(/^account:[A-Za-z0-9_-]{16}$/)
    expect(localStorage.getItem('best:snake')).toBe('5')
  })

  it('리뷰① M1: 다른 계정(B)의 보류가 남은 채 원래 계정(A)으로 로그인 → 보류가 풀리고 동기화, 표지는 A', async () => {
    const tagA = await (await import('@/lib/auth/syncClient')).accountTag(['x', Buffer.from(JSON.stringify({ sub: 'sub-A' })).toString('base64url'), 's'].join('.'))
    localStorage.setItem('best:snake', '5')
    localStorage.setItem('sync:account', tagA!)
    localStorage.setItem('sync:paused', 'account:tag-of-B')
    const r = await signInAs('sub-A')
    await waitFor(() => expect(localStorage.getItem('best:snake')).toBe('90'))
    expect(r.queryByTestId('account-hold')).toBeNull()
    expect(localStorage.getItem('sync:paused')).toBeNull()
    expect(localStorage.getItem('sync:account')).toBe(tagA)
  })

  it("리뷰② M-1: A 표지 기기 → B 로그인 'Keep on this device' → 로그아웃 → A 재로그인: 보류 없음·상자 없음·동기화됨·표지 A", async () => {
    const tagOf = async (sub: string) => (await import('@/lib/auth/syncClient')).accountTag(['x', Buffer.from(JSON.stringify({ sub })).toString('base64url'), 's'].join('.'))
    const tagA = (await tagOf('sub-A'))!
    localStorage.setItem('best:snake', '5')
    localStorage.setItem('sync:account', tagA)
    localStorage.setItem('sync:last', '{"at":1,"version":1}')
    const b = await signInAs('sub-B')
    await b.findByTestId('account-hold')
    expect(b.queryByText('Sync now')).toBeNull() // 리뷰② L-1: 보류 중엔 이유 없는 회색 버튼 대신 숨김
    // 리뷰② L-2. 포커스는 상자가 그려진 뒤 useEffect(passive)에서 옮겨진다 — findByTestId는 DOM 커밋만 보장하므로 조건이 될 때까지 기다린다(#581)
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Merge into this account'))
    fireEvent.click(b.getByText('Keep them on this device only'))
    await b.findByText(/Nothing was merged/)
    fireEvent.click(b.getByText('Sign out'))
    await b.findByText(/Signed out/)
    b.unmount()
    calls.length = 0
    const a = await signInAs('sub-A')
    await waitFor(() => expect(localStorage.getItem('best:snake')).toBe('90'))
    expect(a.queryByTestId('account-hold')).toBeNull()
    expect(localStorage.getItem('sync:paused')).toBeNull()
    expect(localStorage.getItem('sync:account')).toBe(tagA)
    expect(calls).toContain('GET /api/sync')
  })

  it('처음 로그인하는 기기 → 묻지 않고 바로 합치고 표지를 남긴다', async () => {
    localStorage.setItem('best:snake', '5')
    const r = await signInAs('sub-B')
    await waitFor(() => expect(localStorage.getItem('best:snake')).toBe('90'))
    expect(r.queryByTestId('account-hold')).toBeNull()
    expect(localStorage.getItem('sync:account')).toMatch(/^[A-Za-z0-9_-]{16}$/)
  })
})

describe('④ Undo 문구', () => {
  it('지킨 기록 수를 알린다', () => {
    expect(undoMessage(2, 0)).toMatch(/^Restored this device/)
    expect(undoMessage(2, 1)).toContain('1 record you set after the merge was kept.')
    expect(undoMessage(0, 3)).toContain('3 records you set after the merge were kept.')
    expect(undoMessage(0, 0)).toBe('Nothing to undo.')
  })
})

describe('리뷰① M1 /account에서 보류 해제', () => {
  it('B 보류 중 로그아웃하면 보류가 풀린다(표지는 A 그대로)', async () => {
    localStorage.setItem('best:snake', '5')
    localStorage.setItem('sync:account', 'A')
    localStorage.setItem('sync:paused', 'account:B')
    const r = render(<AccountPanel />)
    await r.findByTestId('account-hold')
    vi.stubGlobal('fetch', async (path: string) => {
      calls.push(path)
      return new Response(JSON.stringify(path === '/api/me' ? { signedIn: false } : { ok: true }), { status: 200 })
    })
    fireEvent.click(r.getByText('Sign out'))
    await r.findByText(/Signed out/)
    expect(localStorage.getItem('sync:paused')).toBeNull()
    expect(localStorage.getItem('sync:account')).toBe('A')
  })
})
