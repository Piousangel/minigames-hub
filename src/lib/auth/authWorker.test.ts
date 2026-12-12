// 워커 전체(default export)를 진짜 SQLite(node:sqlite) 위에서 돌리는 로그인·동기화 오답 검사(#418).
// 그럴듯하지만 틀린 결과: 꺼진 플래그에서 응답함 · 위조/만료/aud 불일치 토큰으로 세션이 생김 · 다른 출처나 CSRF 헤더 없이 쓰기가 통과
// · 들고 온 세션 쿠키를 그대로 씀(고정) · 쿠키가 HttpOnly/Secure/__Host- 규칙을 어김 · 화이트리스트 밖 키·미래 날짜·64KB 초과가 저장됨
// · 버전 불일치가 덮어씀 · 이메일·이름이 DB에 남음 · 로그·에러에 토큰/sub가 찍힘 · AE에 계정 id가 들어감.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import worker from '../../../worker/index'

// 서버 스위치는 처리방침 칸이 채워져야 켜진다(authEnabled) — 이 파일은 '채워진' 상태로 본다. 빈 칸 → 404는 authGate.test.ts.
vi.mock('./policy', async (orig) => {
  const m = (await orig()) as typeof import('./policy')
  return { ...m, ACCOUNT_POLICY: { ...m.ACCOUNT_POLICY, privacyOfficer: 'Officer', privacyContactEmail: 'privacy@example.com', inactiveDeleteConfirmed: true, legalReviewed: true } }
})
import { AUTH_PATHS, INACTIVE_MS, pruneStatements, scheduledPrune, type AuthDb } from './handlers'
import { SYNC_MAX_BYTES } from './syncSchema'
import { TEST_CLIENT_ID, TEST_SUB, claims, makeKey, signJwt, type TestKey } from './testJwt'

type Row = Record<string, unknown>
interface SqliteDb {
  exec(sql: string): void
  prepare(sql: string): { all(...v: unknown[]): Row[]; run(...v: unknown[]): { changes: number | bigint } }
}
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as { DatabaseSync: new (p: string) => SqliteDb }

const ORIGIN = 'https://quickminigames.site'
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
let key: TestKey
let attacker: TestKey

beforeAll(async () => {
  key = await makeKey('test-kid')
  attacker = await makeKey('test-kid')
})

const logs: string[] = []
beforeEach(() => {
  logs.length = 0
  // Google JWKS 조회를 테스트 키로 바꾼다(실제 네트워크 0)
  vi.stubGlobal('fetch', async (url: string) => {
    if (String(url).startsWith('https://www.googleapis.com/oauth2/v3/certs')) {
      return new Response(JSON.stringify({ keys: [key.jwk] }), { headers: { 'cache-control': 'public, max-age=20000' } })
    }
    throw new Error('unexpected fetch')
  })
  for (const m of ['log', 'warn', 'error', 'info'] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void logs.push(a.map(String).join(' ')))
  }
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function setup(vars: Record<string, string> = { AUTH_ENABLED: 'true', GOOGLE_CLIENT_ID: TEST_CLIENT_ID }, opts: { accounts?: boolean } = {}) {
  const raw = new DatabaseSync(':memory:')
  // 0003 이전 운영 상태를 재현하려면 schema.sql에서 0003 부분을 빼고 만든다
  const schema = readFileSync(new URL('../../../db/schema.sql', import.meta.url), 'utf8')
  raw.exec(opts.accounts === false ? schema.split('-- 구글 로그인 계정·세션·동기화')[0] : schema)
  if (opts.accounts !== false) raw.exec(readFileSync(new URL('../../../db/migrations/0003_accounts.sql', import.meta.url), 'utf8'))
  const stmt = (q: string, vals: unknown[] = []) => ({
    q,
    vals,
    bind: (...v: unknown[]) => stmt(q, v),
    all: async () => ({ results: raw.prepare(q).all(...vals) }),
    run: async () => ({ meta: { changes: Number(raw.prepare(q).run(...vals).changes) } }),
  })
  const db = {
    prepare: (q: string) => stmt(q),
    batch: async (list: ReturnType<typeof stmt>[]) => {
      raw.exec('BEGIN')
      try {
        const out = list.map((s) => ({ results: /^\s*(SELECT|INSERT[^;]*RETURNING)/i.test(s.q) ? raw.prepare(s.q).all(...s.vals) : (raw.prepare(s.q).run(...s.vals), []) }))
        raw.exec('COMMIT')
        return out
      } catch (e) {
        raw.exec('ROLLBACK')
        throw e
      }
    },
  }
  const hits: { blobs?: (string | null)[] }[] = []
  const env = { ASSETS: { fetch: async () => new Response('asset') }, DB: db, ANALYTICS: { writeDataPoint: (e: { blobs?: (string | null)[] }) => void hits.push(e) }, ...vars }
  const pending: Promise<unknown>[] = []
  const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p) }
  let ip = 0
  const call = async (path: string, init: RequestInit & { cookie?: string; origin?: string | null; csrf?: string } = {}) => {
    const headers = new Headers(init.headers)
    headers.set('cf-connecting-ip', `203.0.113.${++ip % 250}`) // 요청마다 다른 IP(로그인 쿨다운을 테스트마다 피함)
    // 사람 브라우저처럼 UA를 싣는다 — UA 없는 /api/hit 비콘은 AE에 봇 표식(blob8='bot', #642)이 붙어 칸 수가 달라진다
    if (!headers.has('user-agent')) headers.set('user-agent', BROWSER_UA)
    if (init.cookie) headers.set('cookie', init.cookie)
    if (init.origin !== null && init.method && init.method !== 'GET') headers.set('origin', init.origin ?? ORIGIN)
    if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json')
    if (init.csrf) headers.set('x-csrf-token', init.csrf)
    const res = await worker.fetch(new Request(`${ORIGIN}${path}`, { method: init.method ?? 'GET', headers, body: init.body }), env as never, ctx)
    while (pending.length) await pending.shift()
    return res
  }
  const rows = (q: string) => raw.prepare(q).all()
  return { call, rows, raw, db: db as unknown as AuthDb, hits }
}

function setCookies(res: Response): string[] {
  return (res.headers as unknown as { getSetCookie(): string[] }).getSetCookie()
}
function cookieValue(res: Response, name: string): string | undefined {
  const c = setCookies(res).find((s) => s.startsWith(`${name}=`))
  return c?.slice(name.length + 1).split(';')[0]
}

/** nonce → 로그인까지. 돌려주는 cookie는 브라우저가 이후에 보낼 쿠키 문자열. */
async function login(env: ReturnType<typeof setup>, opts: { token?: (nonce: string) => Promise<string>; extraCookie?: string } = {}) {
  const n = await env.call('/api/auth/nonce')
  const nonce = cookieValue(n, '__Host-nonce')!
  const token = opts.token ? await opts.token(nonce) : await signJwt(key, claims(Date.now(), nonce))
  const cookie = [`__Host-nonce=${nonce}`, opts.extraCookie].filter(Boolean).join('; ')
  const res = await env.call('/api/auth/google', { method: 'POST', cookie, body: JSON.stringify({ credential: token }) })
  const sid = cookieValue(res, '__Host-sid')
  const csrf = cookieValue(res, '__Host-csrf')
  return { res, sid, csrf, token, cookie: sid ? `__Host-sid=${sid}; __Host-csrf=${csrf}` : '' }
}

describe('AUTH_ENABLED 꺼짐', () => {
  it('모든 로그인 경로가 메서드와 무관하게 404, DB를 건드리지 않는다', async () => {
    for (const vars of [{}, { AUTH_ENABLED: 'false', GOOGLE_CLIENT_ID: TEST_CLIENT_ID }, { AUTH_ENABLED: '1' }]) {
      const env = setup(vars as Record<string, string>)
      for (const p of AUTH_PATHS) {
        for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
          const res = await env.call(p, { method, body: method === 'GET' ? undefined : '{}' })
          expect([p, method, res.status]).toEqual([p, method, 404])
          expect(setCookies(res)).toEqual([])
        }
      }
      expect(env.rows('SELECT * FROM users')).toEqual([])
    }
  })

  it('AE 이벤트에 로그인 여부 칸을 붙이지 않는다(형식 그대로)', async () => {
    const env = setup({})
    await env.call('/api/hit', { method: 'POST', body: JSON.stringify({ slug: 'snake', event: 'view', vid: 'v' }), cookie: `__Host-sid=${'a'.repeat(43)}` })
    expect(env.hits[0].blobs).toHaveLength(5)
  })
})

describe('로그인', () => {
  it('정상: 세션 쿠키는 __Host-·HttpOnly·Secure·SameSite=Lax·Path=/·Domain 없음·30일, DB엔 sub와 해시만', async () => {
    const env = setup()
    const { res, sid } = await login(env)
    expect(res.status).toBe(200)
    const sc = setCookies(res).find((c) => c.startsWith('__Host-sid='))!
    expect(sc).toMatch(/; HttpOnly/)
    expect(sc).toMatch(/; Secure/)
    expect(sc).toMatch(/; SameSite=Lax/)
    expect(sc).toMatch(/; Path=\//)
    expect(sc).toMatch(/; Max-Age=2592000/)
    expect(sc).not.toMatch(/Domain/i)
    const csrfCookie = setCookies(res).find((c) => c.startsWith('__Host-csrf='))!
    expect(csrfCookie).not.toMatch(/HttpOnly/) // 이중 확인용 — JS가 읽는다
    expect(csrfCookie).toMatch(/SameSite=Strict/)
    expect(setCookies(res).some((c) => /^__Host-nonce=;.*Max-Age=0/.test(c))).toBe(true) // nonce 1회용
    const users = env.rows('SELECT * FROM users')
    expect(users).toHaveLength(1)
    expect(Object.keys(users[0]).sort()).toEqual(['created_at', 'id', 'last_seen_at', 'sub'])
    expect(users[0].sub).toBe(TEST_SUB)
    const dump = JSON.stringify([env.rows('SELECT * FROM users'), env.rows('SELECT * FROM sessions')])
    expect(dump).not.toMatch(/player@example\.com|Test Player|example\.com\/p\.png/)
    expect(dump).not.toContain(sid!) // 세션 원문 없음
    expect(env.rows('SELECT * FROM sessions')).toHaveLength(1)
  })

  it('같은 Google 계정으로 다시 로그인하면 같은 사용자 행(새 세션)', async () => {
    const env = setup()
    await login(env)
    await login(env)
    expect(env.rows('SELECT * FROM users')).toHaveLength(1)
    expect(env.rows('SELECT * FROM sessions')).toHaveLength(2)
  })

  const rejects: [string, (nonce: string) => Promise<string>][] = [
    ['위조 서명(같은 kid, 다른 키)', (n) => signJwt(attacker, claims(Date.now(), n))],
    ['만료', (n) => signJwt(key, claims(Date.now(), n, { exp: Math.floor(Date.now() / 1000) - 3600 }))],
    ['aud 불일치', (n) => signJwt(key, claims(Date.now(), n, { aud: 'other.apps.googleusercontent.com', azp: 'other.apps.googleusercontent.com' }))],
    ['iss 불일치', (n) => signJwt(key, claims(Date.now(), n, { iss: 'https://evil.example' }))],
    ['nonce 불일치(다른 로그인의 토큰 재사용)', () => signJwt(key, claims(Date.now(), 'z'.repeat(43)))],
  ]
  for (const [name, token] of rejects) {
    it(`거부: ${name} → 401, 세션·사용자 0, 로그·본문에 토큰/sub 0`, async () => {
      const env = setup()
      const r = await login(env, { token })
      expect(r.res.status).toBe(401)
      expect(r.sid).toBeUndefined()
      expect(env.rows('SELECT * FROM users')).toEqual([])
      expect(env.rows('SELECT * FROM sessions')).toEqual([])
      const body = await r.res.text()
      for (const s of [body, ...logs]) {
        expect(s).not.toContain(r.token.split('.')[1])
        expect(s).not.toContain(TEST_SUB)
      }
    })
  }

  it('nonce 쿠키 없이 → 400, 다른 출처·Origin 없음 → 403, JSON 아님 → 415', async () => {
    const env = setup()
    const token = await signJwt(key, claims(Date.now(), 'n'.repeat(43)))
    const body = JSON.stringify({ credential: token })
    expect((await env.call('/api/auth/google', { method: 'POST', body })).status).toBe(400)
    const cookie = `__Host-nonce=${'n'.repeat(43)}`
    expect((await env.call('/api/auth/google', { method: 'POST', body, cookie, origin: 'https://evil.example' })).status).toBe(403)
    expect((await env.call('/api/auth/google', { method: 'POST', body, cookie, origin: null })).status).toBe(403)
    expect((await env.call('/api/auth/google', { method: 'POST', body, cookie, headers: { 'content-type': 'text/plain' } })).status).toBe(415)
    expect(env.rows('SELECT * FROM users')).toEqual([])
  })

  it('Client ID가 비었으면 503(오너 전달 전) — 세션 0', async () => {
    const env = setup({ AUTH_ENABLED: 'true' })
    const r = await login(env)
    expect(r.res.status).toBe(503)
    expect(env.rows('SELECT * FROM sessions')).toEqual([])
  })

  it('세션 고정 방지: 들고 온 세션 쿠키는 버리고 새 토큰을 발급, 옛 세션 행은 지운다', async () => {
    const env = setup()
    const first = await login(env)
    const second = await login(env, { extraCookie: `__Host-sid=${first.sid}` })
    expect(second.sid).toBeDefined()
    expect(second.sid).not.toBe(first.sid)
    expect(env.rows('SELECT * FROM sessions')).toHaveLength(1)
    const me = await (await env.call('/api/me', { cookie: first.cookie })).json()
    expect(me).toEqual({ signedIn: false })
  })

  it('재전송: 정상 로그인에 쓴 토큰+nonce를 공격자가 쿠키를 직접 붙여 다시 보내면 401(서버 nonce 1회용)', async () => {
    const env = setup()
    const first = await login(env)
    expect(first.res.status).toBe(200)
    const nonce = JSON.parse(Buffer.from(first.token.split('.')[1], 'base64url').toString()).nonce as string
    const replay = await env.call('/api/auth/google', { method: 'POST', cookie: `__Host-nonce=${nonce}`, body: JSON.stringify({ credential: first.token }) })
    expect(replay.status).toBe(401)
    expect(env.rows('SELECT * FROM sessions')).toHaveLength(1)
  })

  it('서버가 발급하지 않은 nonce(쿠키·토큰을 공격자가 맞춰 만든 값) → 401', async () => {
    const env = setup()
    const n = 'q'.repeat(43)
    const token = await signJwt(key, claims(Date.now(), n))
    const r = await env.call('/api/auth/google', { method: 'POST', cookie: `__Host-nonce=${n}`, body: JSON.stringify({ credential: token }) })
    expect(r.status).toBe(401)
  })

  it('만료된 nonce(10분 넘음) → 401', async () => {
    const env = setup()
    const r = await login(env, {
      token: async (nonce) => {
        vi.setSystemTime(Date.now() + 11 * 60_000)
        return signJwt(key, claims(Date.now(), nonce))
      },
    })
    expect(r.res.status).toBe(401)
  })

  it('성공한 로그인은 쿨다운을 쓰지 않는다(같은 IP 연속 로그인 200·200), 실패 뒤 10초는 429', async () => {
    const env = setup()
    const go = async (credential: (n: string) => Promise<string>) => {
      vi.setSystemTime(Date.now() + 1_100) // nonce 발급 IP당 1초
      const n = await worker.fetch(new Request(`${ORIGIN}/api/auth/nonce`, { headers: { 'cf-connecting-ip': '198.51.100.7' } }), envOf(env) as never)
      const nonce = cookieValue(n, '__Host-nonce')!
      const headers = { 'cf-connecting-ip': '198.51.100.7', origin: ORIGIN, 'content-type': 'application/json', cookie: `__Host-nonce=${nonce}` }
      return worker.fetch(new Request(`${ORIGIN}/api/auth/google`, { method: 'POST', headers, body: JSON.stringify({ credential: await credential(nonce) }) }), envOf(env) as never)
    }
    expect((await go((n) => signJwt(key, claims(Date.now(), n)))).status).toBe(200)
    expect((await go((n) => signJwt(key, claims(Date.now(), n)))).status).toBe(200)
    expect((await go((n) => signJwt(attacker, claims(Date.now(), n)))).status).toBe(401)
    expect((await go((n) => signJwt(key, claims(Date.now(), n)))).status).toBe(429)
  })

  it('본문 크기: content-length가 크면 읽기 전에 413', async () => {
    const env = setup()
    const r = await env.call('/api/auth/google', { method: 'POST', cookie: `__Host-nonce=${'n'.repeat(43)}`, headers: { 'content-length': String(10_000_000) }, body: '{}' })
    expect(r.status).toBe(413)
  })

  it('IP당 10초 쿨다운(RATE_SALT 해시 키) → 429', async () => {
    const env = setup()
    const n = await env.call('/api/auth/nonce')
    const nonce = cookieValue(n, '__Host-nonce')!
    const go = async () => {
      const headers = { 'cf-connecting-ip': '198.51.100.9', origin: ORIGIN, 'content-type': 'application/json', cookie: `__Host-nonce=${nonce}` }
      return worker.fetch(new Request(`${ORIGIN}/api/auth/google`, { method: 'POST', headers, body: JSON.stringify({ credential: 'x.y.z' }) }), { ...envOf(env) } as never)
    }
    expect((await go()).status).toBe(401)
    expect((await go()).status).toBe(429)
  })
})

// setup이 만든 env 객체를 꺼내기 위한 작은 우회: call 클로저 대신 직접 worker.fetch를 쓸 때.
function envOf(env: ReturnType<typeof setup>) {
  return { ASSETS: { fetch: async () => new Response('') }, DB: env.db, AUTH_ENABLED: 'true', GOOGLE_CLIENT_ID: TEST_CLIENT_ID }
}

describe('CSRF·세션이 필요한 쓰기', () => {
  const snap = (items: Record<string, string>) => JSON.stringify({ baseVersion: 0, data: { v: 1, items } })

  it('PUT /api/sync: 헤더 없음·헤더≠쿠키·쿠키와 헤더를 공격자 값으로 맞춤·다른 출처 → 모두 403, 저장 0', async () => {
    const env = setup()
    const s = await login(env)
    const body = snap({ 'best:snake': '12' })
    expect((await env.call('/api/sync', { method: 'PUT', cookie: s.cookie, body })).status).toBe(403)
    expect((await env.call('/api/sync', { method: 'PUT', cookie: s.cookie, body, csrf: 'nope' })).status).toBe(403)
    const forged = 'f'.repeat(43)
    expect((await env.call('/api/sync', { method: 'PUT', cookie: `__Host-sid=${s.sid}; __Host-csrf=${forged}`, body, csrf: forged })).status).toBe(403)
    expect((await env.call('/api/sync', { method: 'PUT', cookie: s.cookie, body, csrf: s.csrf, origin: 'https://evil.example' })).status).toBe(403)
    expect(env.rows('SELECT * FROM sync_docs')).toEqual([])
    expect((await env.call('/api/sync', { method: 'PUT', cookie: s.cookie, body, csrf: s.csrf })).status).toBe(200)
  })

  it('세션 없이 쓰기 → 401, 계정 삭제도 CSRF가 맞아야', async () => {
    const env = setup()
    expect((await env.call('/api/sync', { method: 'PUT', body: snap({}) })).status).toBe(401)
    const s = await login(env)
    expect((await env.call('/api/account/delete', { method: 'POST', cookie: s.cookie, body: JSON.stringify({ confirm: 'DELETE' }) })).status).toBe(403)
    expect(env.rows('SELECT * FROM users')).toHaveLength(1)
  })
})

describe('동기화 API', () => {
  async function signedIn() {
    const env = setup()
    const s = await login(env)
    // 쓰기 쿨다운(10초)을 넘기도록 PUT마다 시계를 11초 민다
    const put = (baseVersion: number, items: Record<string, string>, advance = true) =>
      (advance && vi.setSystemTime(Date.now() + 11_000),
      env.call('/api/sync', { method: 'PUT', cookie: s.cookie, csrf: s.csrf, body: JSON.stringify({ baseVersion, data: { v: 1, items } }) }))
    return { env, s, put }
  }

  it('버전: 0→1→2, 낡은 base는 409 + 서버본(덮어쓰지 않음)', async () => {
    const { env, s, put } = await signedIn()
    expect((await put(0, { 'best:snake': '10' })).status).toBe(200)
    const stale = await put(0, { 'best:snake': '3' })
    expect(stale.status).toBe(409)
    expect(await stale.json()).toMatchObject({ version: 1, data: { v: 1, items: { 'best:snake': '10' } } })
    expect((await put(1, { 'best:snake': '11' })).status).toBe(200)
    expect((await put(1, { 'best:snake': '1' })).status).toBe(409)
    const got = await (await env.call('/api/sync', { cookie: s.cookie })).json()
    expect(got).toMatchObject({ version: 2, data: { items: { 'best:snake': '11' } } })
  })

  it('같은 사용자의 연속 쓰기는 10초 쿨다운 → 429(Retry-After), 낡은 base는 쿨다운 없이 409', async () => {
    const { put } = await signedIn()
    expect((await put(0, { 'best:snake': '1' })).status).toBe(200)
    expect((await put(0, { 'best:snake': '2' }, false)).status).toBe(409)
    const fast = await put(1, { 'best:snake': '2' }, false)
    expect(fast.status).toBe(429)
    expect(fast.headers.get('retry-after')).toBe('10')
  })

  it('화이트리스트 밖 키(favorites·lb:name·vid·recent:games·snake:muted) → 400', async () => {
    for (const k of ['favorites', 'lb:name', 'vid', 'recent:games', 'snake:muted', 'spotlight:seen']) {
      const { put } = await signedIn()
      const r = await put(0, { [k]: '1' })
      expect([k, r.status]).toEqual([k, 400])
    }
  })

  it('미래 날짜(키·값) → 400, 내일까지는 허용', async () => {
    const today = new Date().toISOString().slice(0, 10)
    const add = (n: number) => new Date(Date.parse(today) + n * 86_400_000).toISOString().slice(0, 10)
    const cases: Record<string, string>[] = [{ [`quest:${add(2)}`]: '[]' }, { 'site:streak': JSON.stringify({ lastDate: add(5), streak: 9 }) }, { 'sonar:daily': JSON.stringify({ date: add(3) }) }]
    for (const items of cases) {
      const { put } = await signedIn()
      expect((await put(0, items)).status).toBe(400)
    }
    const { put } = await signedIn()
    expect((await put(0, { [`quest:${add(1)}`]: '["snake"]' })).status).toBe(200)
  })

  it('64KB 넘으면 413', async () => {
    const { put } = await signedIn()
    const items: Record<string, string> = {}
    for (let i = 0; i < 80; i++) items[`best:g${i}`] = 'x'.repeat(1000)
    expect(JSON.stringify(items).length).toBeGreaterThan(SYNC_MAX_BYTES)
    expect((await put(0, items)).status).toBe(413)
  })

  it('내보내기: 내 데이터(sub 포함, 이메일 없음)·첨부 파일, 삭제: 세 표에서 즉시 사라지고 쿠키를 지운다', async () => {
    const { env, s, put } = await signedIn()
    await put(0, { 'stats:snake': '{"plays":3,"wins":0}' })
    const ex = await env.call('/api/account/export', { cookie: s.cookie })
    expect(ex.headers.get('content-disposition')).toMatch(/attachment/)
    const body = await ex.json()
    expect(body.account.googleAccountId).toBe(TEST_SUB)
    expect(body.syncedRecords.data.items['stats:snake']).toBe('{"plays":3,"wins":0}')
    expect(JSON.stringify(body)).not.toMatch(/example\.com|Test Player/)
    expect((await env.call('/api/account/export', { cookie: s.cookie })).status).toBe(429)

    expect((await env.call('/api/account/delete', { method: 'POST', cookie: s.cookie, csrf: s.csrf, body: JSON.stringify({ confirm: 'nope' }) })).status).toBe(400)
    const del = await env.call('/api/account/delete', { method: 'POST', cookie: s.cookie, csrf: s.csrf, body: JSON.stringify({ confirm: 'DELETE' }) })
    expect(del.status).toBe(200)
    expect(setCookies(del).some((c) => /^__Host-sid=;.*Max-Age=0/.test(c))).toBe(true)
    for (const t of ['users', 'sessions', 'sync_docs']) expect(env.rows(`SELECT * FROM ${t}`)).toEqual([])
    expect(await (await env.call('/api/me', { cookie: s.cookie })).json()).toEqual({ signedIn: false })
  })

  it('로그아웃: 그 세션만 지우고 쿠키를 지운다', async () => {
    const { env, s } = await signedIn()
    const out = await env.call('/api/auth/logout', { method: 'POST', cookie: s.cookie, csrf: s.csrf, body: '{}' })
    expect(out.status).toBe(200)
    expect(env.rows('SELECT * FROM sessions')).toEqual([])
    expect(env.rows('SELECT * FROM users')).toHaveLength(1)
  })

  it('/api/me: 로그인이면 csrf·동기화 요약, 아니면 signedIn false', async () => {
    const { env, s, put } = await signedIn()
    await put(0, { 'played:all': '["snake"]' })
    const me = await (await env.call('/api/me', { cookie: s.cookie })).json()
    expect(me).toMatchObject({ signedIn: true, csrf: s.csrf, sync: { version: 1 } })
    expect(JSON.stringify(me)).not.toContain(TEST_SUB)
  })

  it('AE /api/hit: 로그인 여부 0/1만(계정 id·sub 없음)', async () => {
    const { env, s } = await signedIn()
    await env.call('/api/hit', { method: 'POST', body: JSON.stringify({ slug: 'snake', event: 'view', vid: 'v' }), cookie: s.cookie })
    await env.call('/api/hit', { method: 'POST', body: JSON.stringify({ slug: 'snake', event: 'view', vid: 'v' }) })
    expect(env.hits.map((h) => h.blobs?.[5])).toEqual(['1', '0'])
    expect(JSON.stringify(env.hits)).not.toContain(TEST_SUB)
  })

  it("AE /api/hit: 로그인 켜짐 + 내부 점검(#391)이면 blob6 로그인 0/1 그대로, blob7='internal'", async () => {
    const { env, s } = await signedIn()
    await env.call('/api/hit', { method: 'POST', body: JSON.stringify({ slug: 'snake', event: 'view', vid: 'v', internal: 1 }), cookie: s.cookie })
    await env.call('/api/hit', { method: 'POST', body: JSON.stringify({ slug: 'snake', event: 'view', vid: 'v', internal: 1 }) })
    expect(env.hits.map((h) => h.blobs?.slice(5))).toEqual([
      ['1', 'internal'],
      ['0', 'internal'],
    ])
  })
})

describe('표가 없을 때(0003 미적용인데 켬)', () => {
  it('로그인·me·sync가 500 대신 503 JSON, 로그는 분류만(토큰·sub 0), 기존 라우트는 그대로', async () => {
    const env = setup(undefined, { accounts: false })
    expect((await env.call('/api/auth/nonce')).status).toBe(503)
    const n = 'n'.repeat(43)
    const token = await signJwt(key, claims(Date.now(), n))
    const res = await env.call('/api/auth/google', { method: 'POST', cookie: `__Host-nonce=${n}`, body: JSON.stringify({ credential: token }) })
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: 'unavailable' })
    const r = { token }
    expect((await env.call('/api/me', { cookie: `__Host-sid=${'a'.repeat(43)}` })).status).toBe(503)
    expect(logs.some((l) => /tables missing/.test(l))).toBe(true)
    for (const l of logs) {
      expect(l).not.toContain(TEST_SUB)
      expect(l).not.toContain(r.token.split('.')[1])
    }
    expect((await env.call('/api/hit', { method: 'POST', body: JSON.stringify({ slug: 'snake', event: 'view' }) })).status).toBe(204)
  })
})

describe('정리(만료 세션·미접속 계정)', () => {
  it('미접속 기간이 지난 계정만 세 표에서 지우고, 최근 계정은 남긴다', async () => {
    const env = setup()
    const now = Date.now()
    env.raw.exec(`INSERT INTO users VALUES ('old','1',0,${now - INACTIVE_MS - 1000}), ('new','2',0,${now})`)
    env.raw.exec(`INSERT INTO sessions VALUES ('h1','old',0,${now - 1}), ('h2','new',0,${now + 1000})`)
    env.raw.exec(`INSERT INTO sync_docs VALUES ('old',1,'{}',2,0), ('new',1,'{}',2,0)`)
    await env.db.batch(pruneStatements(env.db, now))
    expect(env.rows('SELECT id FROM users')).toEqual([{ id: 'new' }])
    expect(env.rows('SELECT token_hash FROM sessions')).toEqual([{ token_hash: 'h2' }])
    expect(env.rows('SELECT user_id FROM sync_docs')).toEqual([{ user_id: 'new' }])
  })
})

describe('cron 정리(#431-⑥)', () => {
  it('꺼짐(AUTH_ENABLED≠true)이면 D1을 한 번도 건드리지 않는다 — 0003 표가 없는 운영 D1에서도 오류 0', async () => {
    let touched = 0
    const db = { prepare: () => (touched++, {}) as never, batch: async () => (touched++, []) }
    await worker.scheduled({}, { DB: db, AUTH_ENABLED: 'false' } as never)
    await worker.scheduled({}, { DB: db } as never)
    expect(touched).toBe(0)
  })

  it('켜짐이면 미접속 계정·만료 세션을 지운다', async () => {
    const env = setup()
    const now = Date.now()
    env.raw.exec(`INSERT INTO users VALUES ('old','1',0,${now - INACTIVE_MS - 1000}), ('new','2',0,${now})`)
    env.raw.exec(`INSERT INTO sessions VALUES ('h1','old',0,${now - 1}), ('h2','new',0,${now + 1000})`)
    expect(await scheduledPrune({ DB: env.db, AUTH_ENABLED: 'true' }, now)).toBe(true)
    expect(env.rows('SELECT id FROM users')).toEqual([{ id: 'new' }])
    expect(env.rows('SELECT token_hash FROM sessions')).toEqual([{ token_hash: 'h2' }])
  })

  it('켰는데 표가 없으면 throw 대신 false + 분류 로그', async () => {
    const env = setup(undefined, { accounts: false })
    expect(await scheduledPrune({ DB: env.db, AUTH_ENABLED: 'true' }, Date.now())).toBe(false)
    expect(logs.some((l) => /tables missing/.test(l))).toBe(true)
  })

})
