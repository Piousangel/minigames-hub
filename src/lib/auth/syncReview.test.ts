// #430 리뷰 ① B3·M4 재현: 409 재시도가 백업을 덮음 · 되돌린 뒤 다음 동기화가 다시 덮음 · 시계 늦은 기기가 서버 키를 지움.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { syncNow } from './syncClient'
import { undoLastMerge } from './snapshot'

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
  } as unknown as Storage
}

function server(doc: { version: number; items: Record<string, string> }, conflictOnce?: { version: number; items: Record<string, string> }) {
  let conflict = conflictOnce
  const puts: { baseVersion: number; data: { items: Record<string, string> } }[] = []
  vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
    const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status })
    if ((init.method ?? 'GET') === 'GET') return j({ version: doc.version, data: doc.version ? { v: 1, items: doc.items } : null })
    const body = JSON.parse(String(init.body))
    puts.push(body)
    if (conflict) {
      doc = conflict
      conflict = undefined
      return j({ error: 'version-mismatch', version: doc.version, data: { v: 1, items: doc.items } }, 409)
    }
    if (body.baseVersion !== doc.version) return j({ version: doc.version, data: { v: 1, items: doc.items } }, 409)
    doc = { version: doc.version + 1, items: body.data.items }
    return j({ ok: true, version: doc.version })
  })
  return { puts, get doc() {
    return doc
  } }
}
afterEach(() => vi.unstubAllGlobals())
const NOW = () => Date.parse('2026-12-03T10:00:00Z')

describe('B3 되돌리기', () => {
  it('409 재시도가 있어도 Undo는 첫 병합 직전 로컬로 돌아간다', async () => {
    server({ version: 1, items: { 'best:2048': '200' } }, { version: 2, items: { 'best:2048': '200', 'best:tetris': '50' } })
    const store = mem({ 'best:2048': '100', 'best:tetris': '10' })
    await syncNow('c', store, NOW)
    expect(store.getItem('best:2048')).toBe('200')
    undoLastMerge(store)
    expect(store.getItem('best:2048')).toBe('100')
    expect(store.getItem('best:tetris')).toBe('10')
  })

  it('되돌린 뒤에는 동기화가 멈추고(서버본으로 다시 덮지 않음), 이 기기 값으로 서버를 덮을 수 있다', async () => {
    const s = server({ version: 1, items: { 'best:2048': '200' } })
    const store = mem({ 'best:2048': '100' })
    await syncNow('c', store, NOW)
    undoLastMerge(store)
    const again = await syncNow('c', store, NOW)
    expect(again.ok).toBe(false)
    expect(again.error).toBe('paused')
    expect(store.getItem('best:2048')).toBe('100')
    const { overwriteServer } = await import('./syncClient')
    const r = await overwriteServer('c', store, NOW)
    expect(r.ok).toBe(true)
    expect(s.doc.items['best:2048']).toBe('100')
    expect((await syncNow('c', store, NOW)).ok).toBe(true) // 덮은 뒤 재개
  })
})

describe('M4 시계가 늦은 기기', () => {
  it('서버의 미래 날짜 키는 로컬에 쓰지 않되 PUT에서 지우지도 않는다', async () => {
    const s = server({ version: 1, items: { 'quest:2026-12-06': '["snake"]', 'best:snake': '3' } })
    const store = mem({ 'best:snake': '5' })
    await syncNow('c', store, NOW)
    expect(store.getItem('quest:2026-12-06')).toBeNull()
    expect(s.doc.items['quest:2026-12-06']).toBe('["snake"]')
    expect(s.doc.items['best:snake']).toBe('5')
  })
})

describe('리뷰 ② M-1 게임 페이지 자동 백업은 업로드만', () => {
  it('applyLocal=false: 서버 200·로컬 100 → 로컬은 그대로 100(열린 게임이 101~199로 낮춰 쓰지 않게), 서버는 200 유지', async () => {
    const s = server({ version: 1, items: { 'best:snake': '200', 'best:2048': '5' } })
    const store = mem({ 'best:snake': '100', 'best:2048': '900' })
    const r = await syncNow('c', store, NOW, { applyLocal: false })
    expect(r.ok).toBe(true)
    expect(store.getItem('best:snake')).toBe('100')
    expect(store.getItem('sync:backup')).toBeNull()
    expect(s.doc.items).toMatchObject({ 'best:snake': '200', 'best:2048': '900' })
  })
})

describe('리뷰 ② L-2 자동 백업 백오프', () => {
  it('실패 시도 뒤 30분, 401 뒤 하루 쉰다', async () => {
    const { shouldAutoSync } = await import('@/components/account/AccountAutoSync')
    const t = 1_000_000_000
    expect(shouldAutoSync(null, t)).toBe(true)
    expect(shouldAutoSync(JSON.stringify({ tried: t }), t + 60_000)).toBe(false)
    expect(shouldAutoSync(JSON.stringify({ tried: t }), t + 31 * 60_000)).toBe(true)
    expect(shouldAutoSync(JSON.stringify({ tried: t, until: t + 24 * 3600_000 }), t + 2 * 3600_000)).toBe(false)
    expect(shouldAutoSync(JSON.stringify({ tried: t, until: t + 24 * 3600_000 }), t + 25 * 3600_000)).toBe(true)
  })
})
