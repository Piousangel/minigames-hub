// #431 로그인 켜기 전 후속 — 재현 테스트(수정 전 main에서 실패 확인).
// 그럴듯하지만 틀린 결과: ③ 'Use this device's records'가 서버의 미래 날짜·모르는 키를 지움 · ④ Undo가 병합 뒤 새로 세운 기록까지 되돌림
// · ⑤ 프리즈로 비운 날을 하루 더 셈(bumpStreak 규칙은 31인데 32).
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bumpStreak, type DailyStreak } from '@/lib/dailyStreak'
import { mergeItems } from './merge'
import { ACCOUNT_KEY, applyMerged, BACKUP_KEY, LAST_SYNC_KEY, PAUSED_KEY, undoLastMerge, undoMerge } from './snapshot'
import { accountHold, accountTag, confirmAccountMerge, holdForAccount, markAccount, needsAccountConfirm, overwriteServer, syncNow } from './syncClient'
import { mergeRuns } from './merge'
import { mulberry32 } from '@/lib/today'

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

function server(doc: { version: number; items: Record<string, string> }) {
  vi.stubGlobal('fetch', async (_path: string, init: RequestInit = {}) => {
    const j = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status })
    if ((init.method ?? 'GET') === 'GET') return j({ version: doc.version, data: doc.version ? { v: 1, items: doc.items } : null })
    const body = JSON.parse(String(init.body))
    if (body.baseVersion !== doc.version) return j({ version: doc.version, data: { v: 1, items: doc.items } }, 409)
    doc = { version: doc.version + 1, items: body.data.items }
    return j({ ok: true, version: doc.version })
  })
  return {
    get doc() {
      return doc
    },
  }
}
afterEach(() => vi.unstubAllGlobals())
const NOW = () => Date.parse('2026-12-03T10:00:00Z')
const TODAY = '2026-12-03'

describe('③ overwriteServer도 이 기기가 다루지 않는 서버 키를 남긴다', () => {
  it("서버의 미래 날짜 키·이 버전이 모르는 키는 'Use this device's records' 뒤에도 서버에 남는다", async () => {
    const s = server({
      version: 2,
      items: { 'quest:2026-12-06': '["snake"]', 'best:tetris:combo': '9', 'best:2048': '500', 'best:snake': '3' },
    })
    const store = mem({ 'best:snake': '5', 'sync:paused': '1' })
    const r = await overwriteServer('c', store, NOW)
    expect(r.ok).toBe(true)
    expect(s.doc.items['quest:2026-12-06']).toBe('["snake"]')
    expect(s.doc.items['best:tetris:combo']).toBe('9')
    // 이 기기가 다루는 키는 이 기기 값으로 덮는다(병합 없음) — 이 기기에 없는 best:2048은 사라진다
    expect(s.doc.items['best:snake']).toBe('5')
    expect(s.doc.items['best:2048']).toBeUndefined()
  })
})

describe('④ Undo는 병합 뒤 새로 세운 기록을 지킨다', () => {
  it('병합으로 200을 받고 그 뒤 250을 세웠으면 Undo 뒤에도 250, 병합 뒤 손대지 않은 키만 되돌린다', async () => {
    server({ version: 1, items: { 'best:snake': '200', 'best:2048': '900', 'best:tetris': '40' } })
    const store = mem({ 'best:snake': '100', 'best:2048': '300' })
    await syncNow('c', store, NOW)
    expect(store.getItem('best:snake')).toBe('200')
    store.setItem('best:snake', '250') // 병합 뒤 이 기기에서 새 기록
    store.setItem('best:tetris', '55') // 병합으로 들어온 키에서도 새 기록
    undoLastMerge(store)
    expect(store.getItem('best:snake')).toBe('250')
    expect(store.getItem('best:tetris')).toBe('55')
    expect(store.getItem('best:2048')).toBe('300') // 병합값 그대로였던 키는 병합 전으로
  })

  it('병합 뒤 그대로인 키만 있으면 예전처럼 전부 되돌린다', () => {
    const s = mem({ 'best:snake': '10' })
    applyMerged(s, { 'best:snake': '10' }, { 'best:snake': '25', 'played:all': '["snake"]' }, 1)
    expect(undoLastMerge(s)).toBe(2)
    expect(s.getItem('best:snake')).toBe('10')
    expect(s.getItem('played:all')).toBeNull()
  })
})

describe('⑤ 프리즈로 이은 연속은 bumpStreak 규칙대로 센다', () => {
  const k = 'best:snake:streak'
  const a = JSON.stringify({ lastDate: '2026-12-01', streak: 30, freezes: 1, maxStreak: 30 })
  const b = JSON.stringify({ lastDate: '2026-12-03', streak: 1, freezes: 0, maxStreak: 1 })

  it('{12-01, 30, 프리즈 1} + {12-03, 1} → 31 (bumpStreak 재생과 같음), 양방향·멱등', () => {
    // 같은 날짜들을 한 기기에서 했다면: 11-02~12-01 연속 30, 12-02 빠짐(프리즈), 12-03 → 31
    let s: DailyStreak = { lastDate: '2026-12-01', streak: 30, freezes: 1 }
    s = bumpStreak(s, '2026-12-03')
    expect(s.streak).toBe(31)
    for (const [L, R] of [[a, b], [b, a]]) {
      const m = mergeItems({ [k]: L }, { [k]: R }, TODAY)
      expect(JSON.parse(m[k])).toMatchObject({ lastDate: '2026-12-03', streak: 31 })
      expect(mergeItems(m, { [k]: L }, TODAY)).toEqual(m)
      expect(mergeItems(m, { [k]: R }, TODAY)).toEqual(m)
    }
  })
})

describe('⑤ property: 프리즈가 섞인 구간 병합도 줄지 않고 멱등·교환', () => {
  it('5,000쌍', () => {
    const rng = mulberry32(431)
    const back = (n: number) => new Date(Date.parse(TODAY + 'T00:00:00Z') - n * 86_400_000).toISOString().slice(0, 10)
    const run = () => ({ last: back(Math.floor(rng() * 10)), n: 1 + Math.floor(rng() * 40), freezes: Math.floor(rng() * 3) })
    for (let i = 0; i < 5000; i++) {
      const a = run()
      const b = run()
      const m = mergeRuns(a, b)
      const ctx = JSON.stringify({ i, a, b, m })
      expect(m.n, ctx).toBeGreaterThanOrEqual(a.last === m.last ? a.n : 0)
      expect(m.n, ctx).toBeGreaterThanOrEqual(b.last === m.last ? b.n : 0)
      expect(mergeRuns(b, a).n, ctx).toBe(m.n) // 교환
      expect(mergeRuns(m, a), ctx).toEqual(m) // 멱등
      expect(mergeRuns(m, b), ctx).toEqual(m)
    }
  })
})

describe('④ Undo 결과 수', () => {
  it('되돌린 키·지킨 키를 나눠 센다, 아무것도 안 되돌렸으면 동기화를 멈추지 않는다', () => {
    const s = mem({ 'best:snake': '10' })
    applyMerged(s, { 'best:snake': '10' }, { 'best:snake': '25' }, 1)
    s.setItem('best:snake', '30')
    expect(undoMerge(s, TODAY)).toEqual({ restored: 0, kept: 1 })
    expect(s.getItem('best:snake')).toBe('30')
    expect(s.getItem(PAUSED_KEY)).toBeNull()
    expect(s.getItem(BACKUP_KEY)).toBeNull()
  })

  it('wrote가 없는 옛 사본은 예전처럼 전부 되돌린다', () => {
    const s = mem({ 'best:snake': '30', [BACKUP_KEY]: JSON.stringify({ at: 1, previous: { 'best:snake': '10' }, added: [] }) })
    expect(undoLastMerge(s, TODAY)).toBe(1)
    expect(s.getItem('best:snake')).toBe('10')
  })
})

// 가짜 ID 토큰(서명 없음 — accountTag는 서버가 검증한 뒤의 sub만 읽는다)
const tok = (sub: string) => ['x', Buffer.from(JSON.stringify({ sub })).toString('base64url'), 'sig'].join('.')

describe('M5 다른 계정의 기록이 있는 기기', () => {
  it('accountTag: 같은 sub → 같은 16자 표지, 다른 sub → 다름, sub 원문은 담지 않음, 깨진 토큰은 null', async () => {
    const a = await accountTag(tok('1234567890'))
    expect(a).toMatch(/^[A-Za-z0-9_-]{16}$/)
    expect(await accountTag(tok('1234567890'))).toBe(a)
    expect(await accountTag(tok('999'))).not.toBe(a)
    expect(a).not.toContain('1234567890')
    expect(await accountTag('garbage')).toBeNull()
  })

  it('묻는 경우: 기록이 있고 표지가 다를 때, 또는 표지 없이 동기화 흔적만 있을 때. 처음 로그인·기록 없음·같은 계정은 묻지 않는다', () => {
    expect(needsAccountConfirm(mem({ 'best:snake': '5' }), 'B', TODAY)).toBe(false) // 처음
    expect(needsAccountConfirm(mem({ 'best:snake': '5', [ACCOUNT_KEY]: 'A' }), 'A', TODAY)).toBe(false)
    expect(needsAccountConfirm(mem({ 'best:snake': '5', [ACCOUNT_KEY]: 'A' }), 'B', TODAY)).toBe(true)
    expect(needsAccountConfirm(mem({ 'best:snake': '5', [LAST_SYNC_KEY]: '{"at":1,"version":2}' }), 'B', TODAY)).toBe(true)
    expect(needsAccountConfirm(mem({ favorites: '["x"]', [ACCOUNT_KEY]: 'A' }), 'B', TODAY)).toBe(false) // 동기화할 기록 없음
  })

  it('답하기 전엔 어떤 동기화도 없다(게임 페이지 자동 백업 포함) → 합치기를 고르면 표지가 바뀌고 앞 계정 병합 사본은 버린 뒤 동기화된다', async () => {
    const s = server({ version: 1, items: { 'best:snake': '90' } })
    const store = mem({ 'best:snake': '5', [ACCOUNT_KEY]: 'A', [BACKUP_KEY]: JSON.stringify({ at: 1, previous: { 'best:snake': '1' }, added: [] }) })
    holdForAccount(store, 'B')
    expect(accountHold(store)).toBe('B')
    for (const applyLocal of [true, false]) expect(await syncNow('c', store, NOW, { applyLocal })).toMatchObject({ ok: false, error: 'paused' })
    expect(s.doc.version).toBe(1)
    // Undo도 계정 대기 표지를 지우지 않는다
    undoLastMerge(store, TODAY)
    expect(accountHold(store)).toBe('B')
    store.setItem(BACKUP_KEY, JSON.stringify({ at: 1, previous: { 'best:snake': '1' }, added: [] }))
    expect(confirmAccountMerge(store, 'B')).toBe(true)
    expect(store.getItem(ACCOUNT_KEY)).toBe('B')
    expect(store.getItem(BACKUP_KEY)).toBeNull()
    expect(accountHold(store)).toBeNull()
    expect((await syncNow('c', store, NOW)).ok).toBe(true)
    expect(store.getItem('best:snake')).toBe('90')
    markAccount(store, 'B')
    expect(needsAccountConfirm(store, 'B', TODAY)).toBe(false)
  })
})

// #436 리뷰 ① 재현(수정 전 실패 확인)
describe('리뷰① M1 계정 확인 보류는 지금 로그인한 계정 것만', () => {
  it('B 보류가 남은 채 로그아웃 → A로 다시 로그인: 보류가 풀려 A 동기화가 돌고, 이후 B 로그인은 다시 묻는다', async () => {
    const { clearAccountHold } = await import('./syncClient')
    const s = server({ version: 1, items: { 'best:2048': '100' } })
    const store = mem({ [ACCOUNT_KEY]: 'tagA', [LAST_SYNC_KEY]: '{"at":1,"version":1}', 'best:2048': '100' })
    // 1. B로 로그인 → 묻는 중
    expect(needsAccountConfirm(store, 'tagB', TODAY)).toBe(true)
    holdForAccount(store, 'tagB')
    // 2. 로그아웃(보류 해제) → A로 다시 로그인: 묻지 않는 경로
    clearAccountHold(store)
    expect(needsAccountConfirm(store, 'tagA', TODAY)).toBe(false)
    markAccount(store, 'tagA')
    expect(accountHold(store)).toBeNull()
    expect((await syncNow('c', store, NOW)).ok).toBe(true)
    expect(s.doc.version).toBeGreaterThanOrEqual(1)
    // 3. 표지는 A 그대로 → 다음 B 로그인은 다시 묻는다
    expect(store.getItem(ACCOUNT_KEY)).toBe('tagA')
    expect(needsAccountConfirm(store, 'tagB', TODAY)).toBe(true)
  })

  it('confirmAccountMerge는 지금 로그인한 계정 표지를 받고, 보류 표지와 다르면 합치지 않는다', () => {
    const store = mem({ [ACCOUNT_KEY]: 'tagA', 'best:2048': '100', [PAUSED_KEY]: 'account:tagB' })
    expect(confirmAccountMerge(store, 'tagA')).toBe(false)
    expect(store.getItem(ACCOUNT_KEY)).toBe('tagA')
    expect(confirmAccountMerge(store, 'tagB')).toBe(true)
    expect(store.getItem(ACCOUNT_KEY)).toBe('tagB')
  })
})

describe('리뷰① M2 24시간 창 안 병합 두 번 사이에 세운 기록', () => {
  it('10 → 병합1(50) → 기기 60 → 병합2(70) → Undo = 60', () => {
    const s = mem({ 'best:2048': '10' })
    applyMerged(s, { 'best:2048': '10' }, { 'best:2048': '50' }, 1_000)
    s.setItem('best:2048', '60')
    applyMerged(s, { 'best:2048': '60' }, { 'best:2048': '70' }, 2_000)
    expect(undoMerge(s, TODAY)).toEqual({ restored: 1, kept: 0 })
    expect(s.getItem('best:2048')).toBe('60')
  })

  it('병합이 새로 넣은 키도: 없음 → 병합1(50) → 기기 60 → 병합2(70) → Undo = 60(지우지 않음)', () => {
    const s = mem({})
    applyMerged(s, {}, { 'best:tetris': '50' }, 1_000)
    s.setItem('best:tetris', '60')
    applyMerged(s, { 'best:tetris': '60' }, { 'best:tetris': '70' }, 2_000)
    undoMerge(s, TODAY)
    expect(s.getItem('best:tetris')).toBe('60')
  })
})
