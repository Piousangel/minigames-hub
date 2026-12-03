// 동기화 클라이언트 오답 검사(#418): 서버가 로컬을 덮음 · 409 무한 반복 · 같은 내용을 매번 PUT(버전 부풀림) · 비로그인인데 요청.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { csrfCookie, syncNow } from './syncClient'

function mem(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init))
  return {
    get length() {
      return m.size
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    dump: () => Object.fromEntries(m),
  } as unknown as Storage & { dump(): Record<string, string> }
}

function server(doc: { version: number; items: Record<string, string> }, opts: { conflictOnce?: { version: number; items: Record<string, string> } } = {}) {
  const puts: unknown[] = []
  let conflict = opts.conflictOnce
  vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
    const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status })
    if (path === '/api/sync' && (init.method ?? 'GET') === 'GET') return j({ version: doc.version, data: doc.version ? { v: 1, items: doc.items } : null })
    if (path === '/api/sync' && init.method === 'PUT') {
      const body = JSON.parse(String(init.body))
      puts.push(body)
      if (conflict) {
        const c = conflict
        conflict = undefined
        doc = c
        return j({ error: 'version-mismatch', version: c.version, data: { v: 1, items: c.items } }, 409)
      }
      if (body.baseVersion !== doc.version) return j({ error: 'version-mismatch', version: doc.version, data: { v: 1, items: doc.items } }, 409)
      doc = { version: doc.version + 1, items: body.data.items }
      return j({ ok: true, version: doc.version })
    }
    return j({}, 404)
  })
  return { puts, get doc() {
    return doc
  } }
}

afterEach(() => vi.unstubAllGlobals())
const NOW = () => Date.parse('2026-12-03T10:00:00Z')

describe('syncNow', () => {
  it('서버 기록이 더 좋으면 로컬을 올리고, 로컬이 더 좋으면 서버를 올린다(어느 쪽도 줄지 않음)', async () => {
    const s = server({ version: 3, items: { 'best:snake': '40', 'best:2048': '100' } })
    const store = mem({ 'best:snake': '10', 'best:2048': '900', favorites: '["x"]' })
    const r = await syncNow('csrf', store, NOW)
    expect(r.ok).toBe(true)
    expect(store.getItem('best:snake')).toBe('40')
    expect(store.getItem('best:2048')).toBe('900')
    expect(s.doc.items).toEqual({ 'best:snake': '40', 'best:2048': '900' }) // favorites는 올라가지 않음
    expect(store.getItem('sync:backup')).not.toBeNull()
  })

  it('409면 받은 서버본으로 다시 병합해 재전송(다른 기기 기록도 잃지 않음)', async () => {
    const s = server({ version: 1, items: { 'best:snake': '5' } }, { conflictOnce: { version: 2, items: { 'best:snake': '5', 'best:tetris': '77' } } })
    const store = mem({ 'best:snake': '9' })
    const r = await syncNow('csrf', store, NOW)
    expect(r).toMatchObject({ ok: true, version: 3 })
    expect(s.doc.items).toEqual({ 'best:snake': '9', 'best:tetris': '77' })
    expect(store.getItem('best:tetris')).toBe('77')
  })

  it('서버본과 같으면 PUT하지 않는다(멱등 — 반복 동기화가 버전을 부풀리지 않음)', async () => {
    const s = server({ version: 4, items: { 'best:snake': '9' } })
    const store = mem({ 'best:snake': '9' })
    await syncNow('csrf', store, NOW)
    await syncNow('csrf', store, NOW)
    expect(s.puts).toHaveLength(0)
    expect(s.doc.version).toBe(4)
  })

  it('csrfCookie: 쿠키가 없으면 null(비로그인 = 요청 0의 판별)', () => {
    expect(csrfCookie({ cookie: '' })).toBeNull()
    expect(csrfCookie({ cookie: 'a=1; __Host-csrf=abc_DEF-1' })).toBe('abc_DEF-1')
  })
})
