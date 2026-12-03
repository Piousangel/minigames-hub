/**
 * 로그인·동기화 API(#418, D-1203-09) — worker/index.ts가 /api 라우팅 맨 앞에서 부른다.
 * `AUTH_ENABLED`(wrangler var)가 'true'가 아니면 아래 경로는 메서드와 무관하게 전부 404(존재를 드러내지 않는다).
 *
 *   GET  /api/auth/nonce       로그인 1회용 nonce(D1 auth_nonces에 해시, 10분) + __Host-nonce 쿠키 — 로그인 때 DELETE…RETURNING으로 한 번만 소비
 *   POST /api/auth/google      { credential } → ID 토큰 검증 → users upsert → 새 세션(고정 방지: 들고 온 세션은 지운다)
 *   POST /api/auth/logout      세션 삭제 + 쿠키 지움(로컬 기록은 그대로)
 *   GET  /api/me               { signedIn, csrf?, sync? }
 *   GET  /api/sync             { version, data }(없으면 version 0)
 *   PUT  /api/sync             { baseVersion, data } → 버전 일치 시 저장(version+1), 불일치 409 + 서버본
 *   GET  /api/account/export   내 계정 데이터 JSON 내려받기
 *   POST /api/account/delete   { confirm: "DELETE" } → users·sessions·sync_docs 즉시 삭제
 *
 * 저장: Google `sub` + 내부 id + 시각 + 스냅샷. 이메일·이름·사진 0. 로그·에러 본문에 토큰·sub·세션 값 0.
 */
import { ACCOUNT_POLICY, policyMissing } from './policy'
import { verifyGoogleIdToken, type KeyLookup } from './googleToken'
import {
  CSRF_COOKIE,
  CSRF_HEADER,
  NONCE_COOKIE,
  NONCE_MAX_AGE_SEC,
  SESSION_COOKIE,
  clearCookie,
  csrfFor,
  csrfValid,
  isJsonContentType,
  isTokenShape,
  originAllowed,
  parseCookies,
  randomToken,
  sessionCookies,
  sessionHash,
  setCookie,
  sha256B64,
} from './session'
import { validateSnapshot } from './syncSchema'

export interface AuthStmt {
  bind(...vals: unknown[]): AuthStmt
  all<T = unknown>(): Promise<{ results: T[] }>
  run(): Promise<{ meta?: { changes?: number } }>
}
export interface AuthDb {
  prepare(query: string): AuthStmt
  batch<T = unknown>(stmts: AuthStmt[]): Promise<{ results: T[] }[]>
}
export interface AuthEnv {
  DB: AuthDb
  AUTH_ENABLED?: string
  GOOGLE_CLIENT_ID?: string
}
export interface AuthDeps {
  keys: KeyLookup
  now: () => number
  /** passCooldown(키, 간격) — 통과면 true. 키는 호출부가 IP 해시·user id로 만든다. */
  cooldown: (key: string, intervalMs: number) => Promise<boolean>
  /** 요청 IP의 해시(RATE_SALT). */
  clientKey: () => Promise<string>
  defer: (p: Promise<unknown>) => void
  /** 정리 작업을 돌릴지(기본 2% 확률). 테스트가 고정한다. */
  shouldPrune?: () => boolean
}

export const AUTH_PATHS = [
  '/api/auth/nonce',
  '/api/auth/google',
  '/api/auth/logout',
  '/api/me',
  '/api/sync',
  '/api/account/export',
  '/api/account/delete',
] as const

const DAY_MS = 86_400_000
export const SESSION_MAX_AGE_SEC = ACCOUNT_POLICY.sessionDays * 86_400
/** 미접속 파기: 약속한 개월 수보다 일찍 지우지 않게 한 달을 31일로 센다. */
export const INACTIVE_MS = ACCOUNT_POLICY.inactiveDeleteMonths * 31 * DAY_MS
export const AUTH_RATE_MS = 10_000
export const SYNC_PUT_RATE_MS = 10_000
export const NONCE_RATE_MS = 1_000
export const EXPORT_RATE_MS = 60_000
const LOGIN_MAX_BODY = 8 * 1024
const SYNC_MAX_BODY = 80 * 1024
const PRUNE_BATCH = 100

/**
 * 서버 스위치. wrangler var만 켜고 처리방침 칸(오너 자리표시자)이 비어 있으면 꺼진 것으로 본다 —
 * 처리방침이 '준비 중'인데 서버만 로그인을 받는 상태를 막는다(#426 리뷰 ①-10). 클라이언트 빌드 가드와 같은 조건.
 */
export function authEnabled(env: { AUTH_ENABLED?: string }): boolean {
  return env.AUTH_ENABLED === 'true' && policyMissing(ACCOUNT_POLICY).length === 0
}

function json(data: unknown, status = 200, cookies: string[] = [], extra: Record<string, string> = {}): Response {
  const headers = new Headers({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra })
  for (const c of cookies) headers.append('Set-Cookie', c)
  return new Response(JSON.stringify(data), { status, headers })
}

/** 본문을 max바이트까지만 읽는다 — content-length를 먼저 보고, 없거나 거짓이면 스트림을 max에서 끊는다(#429 리뷰 ①-2). */
async function readLimited(request: Request, max: number): Promise<string | null> {
  const declared = Number(request.headers.get('content-length') ?? NaN)
  if (Number.isFinite(declared) && declared > max) return null
  if (!request.body) return ''
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > max) {
      await reader.cancel().catch(() => undefined)
      return null
    }
    chunks.push(value)
  }
  const all = new Uint8Array(size)
  let off = 0
  for (const c of chunks) {
    all.set(c, off)
    off += c.byteLength
  }
  return new TextDecoder().decode(all)
}

async function readBody(request: Request, max: number): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; res: Response }> {
  const text = await readLimited(request, max).catch(() => '')
  if (text === null) return { ok: false, res: json({ error: 'too-large' }, 413) }
  try {
    const o = JSON.parse(text) as unknown
    if (o && typeof o === 'object' && !Array.isArray(o)) return { ok: true, body: o as Record<string, unknown> }
  } catch {
    // 아래로
  }
  return { ok: false, res: json({ error: 'bad-json' }, 400) }
}

interface Session {
  sid: string
  userId: string
}

async function readSession(request: Request, env: AuthEnv, deps: AuthDeps): Promise<Session | null> {
  const sid = parseCookies(request.headers.get('cookie'))[SESSION_COOKIE]
  if (!isTokenShape(sid)) return null
  const now = deps.now()
  const { results } = await env.DB.prepare('SELECT user_id FROM sessions WHERE token_hash=? AND expires_at>?')
    .bind(await sessionHash(sid), now)
    .all<{ user_id: string }>()
  const userId = results[0]?.user_id
  if (!userId) return null
  // 최근 접속 시각(미접속 파기 기준) — 한 시간에 한 번만 쓴다. 응답 뒤.
  deps.defer(
    env.DB.prepare('UPDATE users SET last_seen_at=? WHERE id=? AND last_seen_at<?')
      .bind(now, userId, now - 3_600_000)
      .run()
      .catch(() => undefined),
  )
  return { sid, userId }
}

/** 상태를 바꾸는 요청: Origin 정확 일치 + JSON + 세션 + CSRF 이중 확인. 통과면 null. */
async function guardMutation(request: Request, session: Session | null): Promise<Response | null> {
  if (!originAllowed(request.headers, request.url)) return json({ error: 'forbidden' }, 403)
  if (!isJsonContentType(request.headers)) return json({ error: 'unsupported' }, 415)
  if (!session) return json({ error: 'unauthorized' }, 401)
  const cookies = parseCookies(request.headers.get('cookie'))
  if (!(await csrfValid(request.headers.get(CSRF_HEADER), cookies[CSRF_COOKIE], session.sid))) return json({ error: 'forbidden' }, 403)
  return null
}

function clearSessionCookies(): string[] {
  return [clearCookie(SESSION_COOKIE), clearCookie(CSRF_COOKIE, false)]
}

/** 만료 세션·미접속 계정 정리(가끔, 응답 뒤). 한 번에 PRUNE_BATCH개. */
export function pruneStatements(db: AuthDb, now: number): AuthStmt[] {
  const cutoff = now - INACTIVE_MS
  const pick = 'SELECT id FROM users WHERE last_seen_at<? ORDER BY last_seen_at, id LIMIT ?'
  return [
    db.prepare(`DELETE FROM sessions WHERE rowid IN (SELECT rowid FROM sessions WHERE expires_at<=? LIMIT ?)`).bind(now, PRUNE_BATCH * 5),
    db.prepare(`DELETE FROM auth_nonces WHERE rowid IN (SELECT rowid FROM auth_nonces WHERE expires_at<=? LIMIT ?)`).bind(now, PRUNE_BATCH * 10),
    db.prepare(`DELETE FROM sync_docs WHERE user_id IN (${pick})`).bind(cutoff, PRUNE_BATCH),
    db.prepare(`DELETE FROM sessions WHERE user_id IN (${pick})`).bind(cutoff, PRUNE_BATCH),
    db.prepare(`DELETE FROM users WHERE id IN (${pick})`).bind(cutoff, PRUNE_BATCH),
  ]
}

/**
 * 하루 1회 cron 정리(#431-⑥, 트리거는 wrangler triggers.crons — 별도 PR에서 등록). 로그인 요청 2% 확률 정리만으로는 로그인이 드물 때 처리방침이 약속한
 * 미접속 파기 시점을 넘길 수 있다. 꺼져 있으면(AUTH_ENABLED≠true 또는 처리방침 칸 빔) D1을 한 번도 건드리지 않는다 —
 * 운영 D1에 0003 표가 없어도 오류 0. 돌렸으면 true. 실패는 분류만 로그(쿼리 값 0)하고 false.
 */
export async function scheduledPrune(env: { DB: AuthDb; AUTH_ENABLED?: string }, now: number): Promise<boolean> {
  if (!authEnabled(env)) return false
  try {
    await env.DB.batch(pruneStatements(env.DB, now))
    return true
  } catch (e) {
    const msg = String((e as Error)?.message ?? e)
    console.warn(/no such table/i.test(msg) ? 'auth cron: tables missing — apply db/migrations/0003_accounts.sql' : 'auth cron: prune failed')
    return false
  }
}

export function nonceHash(n: string): Promise<string> {
  return sha256B64(`nonce|${n}`)
}

/** 서버가 발급한 nonce만 로그인에 쓸 수 있다(D1에 해시·만료). 쿠키는 같은 브라우저 확인용(로그인 CSRF). */
async function nonce(env: AuthEnv, deps: AuthDeps): Promise<Response> {
  if (!(await deps.cooldown(`nonce:${await deps.clientKey()}`, NONCE_RATE_MS))) {
    return json({ error: 'slow-down' }, 429, [], { 'retry-after': '1' })
  }
  const n = randomToken()
  await env.DB.prepare('INSERT INTO auth_nonces (hash, expires_at) VALUES (?,?)')
    .bind(await nonceHash(n), deps.now() + NONCE_MAX_AGE_SEC * 1000)
    .run()
  return json({ nonce: n }, 200, [setCookie(NONCE_COOKIE, n, { maxAgeSec: NONCE_MAX_AGE_SEC, httpOnly: true, sameSite: 'Strict' })])
}

async function login(request: Request, env: AuthEnv, deps: AuthDeps): Promise<Response> {
  if (!originAllowed(request.headers, request.url)) return json({ error: 'forbidden' }, 403)
  if (!isJsonContentType(request.headers)) return json({ error: 'unsupported' }, 415)
  if (!env.GOOGLE_CLIENT_ID) return json({ error: 'not-configured' }, 503)
  const cookies = parseCookies(request.headers.get('cookie'))
  const expectedNonce = cookies[NONCE_COOKIE]
  if (!isTokenShape(expectedNonce)) return json({ error: 'no-nonce' }, 400)
  const parsed = await readBody(request, LOGIN_MAX_BODY)
  if (!parsed.ok) return parsed.res
  const now = deps.now()
  // 쿨다운은 '실패한 시도'만 센다(#429 리뷰 ①-4): 최근 실패가 10초 안이면 429, 성공은 기록하지 않는다.
  const rateKey = `auth:${await deps.clientKey()}`
  const { results: recent } = await env.DB.prepare('SELECT last_at FROM comment_rate_limits WHERE ip=?').bind(rateKey).all<{ last_at: number }>()
  if (recent[0] && now - Number(recent[0].last_at) < AUTH_RATE_MS) {
    return json({ error: 'slow-down' }, 429, [], { 'retry-after': String(AUTH_RATE_MS / 1000) })
  }
  const clearNonce = setCookie(NONCE_COOKIE, '', { maxAgeSec: 0, httpOnly: true, sameSite: 'Strict' })
  const reject = async (code: string) => {
    console.warn('auth: token rejected', code) // 이유 코드만(토큰·sub 없음)
    await deps.cooldown(rateKey, AUTH_RATE_MS)
    return json({ error: 'invalid-token' }, 401, [clearNonce])
  }
  const v = await verifyGoogleIdToken(parsed.body.credential, { clientId: env.GOOGLE_CLIENT_ID, nonce: expectedNonce, nowMs: now, keys: deps.keys })
  if (!v.ok) return reject(v.error)
  // nonce 1회용(#429 리뷰 ①-1): 서버가 발급했고 만료 전인 것을 원자적으로 한 번만 소비한다. 재전송은 여기서 0행 → 401.
  const { results: used } = await env.DB.prepare('DELETE FROM auth_nonces WHERE hash=? AND expires_at>? RETURNING hash')
    .bind(await nonceHash(expectedNonce), now)
    .all<{ hash: string }>()
  if (used.length !== 1) return reject('nonce-replayed-or-unknown')
  const { results } = await env.DB.prepare(
    'INSERT INTO users (id, sub, created_at, last_seen_at) VALUES (?,?,?,?) ' +
      'ON CONFLICT(sub) DO UPDATE SET last_seen_at=excluded.last_seen_at RETURNING id',
  )
    .bind(randomToken(16), v.sub, now, now)
    .all<{ id: string }>()
  const userId = results[0]?.id
  if (!userId) return json({ error: 'server' }, 500, [clearNonce])
  // 세션 고정 방지: 들고 온 세션 쿠키가 무엇이든 그 행을 지우고 항상 새 토큰을 발급한다.
  const stmts: AuthStmt[] = []
  const oldSid = cookies[SESSION_COOKIE]
  if (isTokenShape(oldSid)) stmts.push(env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sessionHash(oldSid)))
  const sid = randomToken()
  stmts.push(
    env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?,?,?,?)').bind(
      await sessionHash(sid),
      userId,
      now,
      now + SESSION_MAX_AGE_SEC * 1000,
    ),
  )
  await env.DB.batch(stmts)
  if ((deps.shouldPrune ?? (() => Math.random() < 0.02))()) {
    deps.defer(env.DB.batch(pruneStatements(env.DB, now)).catch((e: unknown) => console.warn('auth prune failed', String((e as Error)?.message ?? e))))
  }
  const csrf = await csrfFor(sid)
  return json({ ok: true, csrf }, 200, [...sessionCookies(sid, csrf, SESSION_MAX_AGE_SEC), clearNonce])
}

async function logout(request: Request, env: AuthEnv, deps: AuthDeps): Promise<Response> {
  if (!originAllowed(request.headers, request.url)) return json({ error: 'forbidden' }, 403)
  if (!isJsonContentType(request.headers)) return json({ error: 'unsupported' }, 415)
  const session = await readSession(request, env, deps)
  if (session) {
    const denied = await guardMutation(request, session)
    if (denied) return denied
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sessionHash(session.sid)).run()
  }
  return json({ ok: true }, 200, clearSessionCookies())
}

interface SyncRow {
  version: number
  data: string
  bytes: number
  updated_at: number
}

async function syncRow(env: AuthEnv, userId: string): Promise<SyncRow | undefined> {
  const { results } = await env.DB.prepare('SELECT version, data, bytes, updated_at FROM sync_docs WHERE user_id=?').bind(userId).all<SyncRow>()
  return results[0]
}

async function me(request: Request, env: AuthEnv, deps: AuthDeps): Promise<Response> {
  const session = await readSession(request, env, deps)
  if (!session) return json({ signedIn: false })
  const row = await syncRow(env, session.userId)
  return json({
    signedIn: true,
    csrf: await csrfFor(session.sid),
    sync: row ? { version: Number(row.version), bytes: Number(row.bytes), updatedAt: Number(row.updated_at) } : null,
  })
}

async function getSync(request: Request, env: AuthEnv, deps: AuthDeps): Promise<Response> {
  const session = await readSession(request, env, deps)
  if (!session) return json({ error: 'unauthorized' }, 401)
  const row = await syncRow(env, session.userId)
  return json(row ? { version: Number(row.version), data: JSON.parse(row.data) as unknown, updatedAt: Number(row.updated_at) } : { version: 0, data: null })
}

function conflict(row: SyncRow | undefined): Response {
  return json({ error: 'version-mismatch', version: row ? Number(row.version) : 0, data: row ? (JSON.parse(row.data) as unknown) : null }, 409)
}

async function putSync(request: Request, env: AuthEnv, deps: AuthDeps): Promise<Response> {
  const session = await readSession(request, env, deps)
  const denied = await guardMutation(request, session)
  if (denied || !session) return denied ?? json({ error: 'unauthorized' }, 401)
  const parsed = await readBody(request, SYNC_MAX_BODY)
  if (!parsed.ok) return parsed.res
  const base = parsed.body.baseVersion
  if (typeof base !== 'number' || !Number.isInteger(base) || base < 0) return json({ error: 'bad-version' }, 400)
  const now = deps.now()
  const v = validateSnapshot(parsed.body.data, new Date(now).toISOString().slice(0, 10))
  if (!v.ok) return json({ error: v.error }, v.error === 'too-large' ? 413 : 400)
  // 낡은 base는 쿨다운을 쓰기 전에 409로 돌려보낸다 — 클라이언트가 병합해 바로 다시 보낼 수 있게(읽기 1번).
  const current = await syncRow(env, session.userId)
  if ((current ? Number(current.version) : 0) !== base) return conflict(current)
  if (!(await deps.cooldown(`sync:${session.userId}`, SYNC_PUT_RATE_MS))) {
    return json({ error: 'slow-down' }, 429, [], { 'retry-after': String(SYNC_PUT_RATE_MS / 1000) })
  }
  const data = JSON.stringify(v.snapshot)
  // 버전 비교와 쓰기를 한 문장으로(동시 PUT 둘이 같은 base로 와도 하나만 이긴다)
  const res =
    base === 0
      ? await env.DB.prepare('INSERT INTO sync_docs (user_id, version, data, bytes, updated_at) VALUES (?,1,?,?,?) ON CONFLICT(user_id) DO NOTHING')
          .bind(session.userId, data, v.bytes, now)
          .run()
      : await env.DB.prepare('UPDATE sync_docs SET version=version+1, data=?, bytes=?, updated_at=? WHERE user_id=? AND version=?')
          .bind(data, v.bytes, now, session.userId, base)
          .run()
  // 사이에 다른 기기가 먼저 썼으면 조건부 쓰기가 0행 — 같은 409
  if ((res.meta?.changes ?? 0) === 0) return conflict(await syncRow(env, session.userId))
  return json({ ok: true, version: base + 1, updatedAt: now })
}

async function exportData(request: Request, env: AuthEnv, deps: AuthDeps): Promise<Response> {
  const session = await readSession(request, env, deps)
  if (!session) return json({ error: 'unauthorized' }, 401)
  if (!(await deps.cooldown(`export:${session.userId}`, EXPORT_RATE_MS))) {
    return json({ error: 'slow-down' }, 429, [], { 'retry-after': String(EXPORT_RATE_MS / 1000) })
  }
  const [users, sessions] = await env.DB.batch([
    env.DB.prepare('SELECT sub, created_at, last_seen_at FROM users WHERE id=?').bind(session.userId),
    env.DB.prepare('SELECT created_at, expires_at FROM sessions WHERE user_id=? ORDER BY created_at').bind(session.userId),
  ])
  const u = (users?.results as { sub: string; created_at: number; last_seen_at: number }[] | undefined)?.[0]
  if (!u) return json({ error: 'unauthorized' }, 401)
  const row = await syncRow(env, session.userId)
  const iso = (ms: number) => new Date(Number(ms)).toISOString()
  const body = {
    exportedAt: iso(deps.now()),
    about: 'Everything Quick MiniGames stores on its server for your account. Records on your device are not included.',
    account: { googleAccountId: u.sub, createdAt: iso(u.created_at), lastUsedAt: iso(u.last_seen_at) },
    sessions: ((sessions?.results ?? []) as { created_at: number; expires_at: number }[]).map((s) => ({ createdAt: iso(s.created_at), expiresAt: iso(s.expires_at) })),
    syncedRecords: row ? { version: Number(row.version), updatedAt: iso(row.updated_at), data: JSON.parse(row.data) as unknown } : null,
  }
  return json(body, 200, [], { 'content-disposition': 'attachment; filename="quickminigames-account.json"' })
}

async function deleteAccount(request: Request, env: AuthEnv, deps: AuthDeps): Promise<Response> {
  const session = await readSession(request, env, deps)
  const denied = await guardMutation(request, session)
  if (denied || !session) return denied ?? json({ error: 'unauthorized' }, 401)
  const parsed = await readBody(request, 1024)
  if (!parsed.ok) return parsed.res
  if (parsed.body.confirm !== 'DELETE') return json({ error: 'confirm' }, 400)
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sync_docs WHERE user_id=?').bind(session.userId),
    env.DB.prepare('DELETE FROM sessions WHERE user_id=?').bind(session.userId),
    env.DB.prepare('DELETE FROM users WHERE id=?').bind(session.userId),
  ])
  return json({ ok: true }, 200, clearSessionCookies())
}

/** 로그인 경로면 응답, 아니면 null(다음 라우트로). */
export async function handleAuth(request: Request, env: AuthEnv, deps: AuthDeps): Promise<Response | null> {
  const path = new URL(request.url).pathname
  if (!(AUTH_PATHS as readonly string[]).includes(path)) return null
  if (!authEnabled(env)) return json({ error: 'not found' }, 404)
  try {
    return await route(path, request, env, deps)
  } catch (e) {
    // 표가 없거나(0003 미적용) D1 장애 — 500/1101 대신 503 JSON. 로그는 분류만(토큰·sub·쿠키 값 0).
    const msg = String((e as Error)?.message ?? e)
    console.warn(/no such table/i.test(msg) ? 'auth: tables missing — apply db/migrations/0003_accounts.sql' : 'auth: server error', path)
    return json({ error: 'unavailable' }, 503, [], { 'retry-after': '60' })
  }
}

async function route(path: string, request: Request, env: AuthEnv, deps: AuthDeps): Promise<Response> {
  const m = request.method
  if (path === '/api/auth/nonce' && m === 'GET') return nonce(env, deps)
  if (path === '/api/auth/google' && m === 'POST') return login(request, env, deps)
  if (path === '/api/auth/logout' && m === 'POST') return logout(request, env, deps)
  if (path === '/api/me' && m === 'GET') return me(request, env, deps)
  if (path === '/api/sync' && m === 'GET') return getSync(request, env, deps)
  if (path === '/api/sync' && m === 'PUT') return putSync(request, env, deps)
  if (path === '/api/account/export' && m === 'GET') return exportData(request, env, deps)
  if (path === '/api/account/delete' && m === 'POST') return deleteAccount(request, env, deps)
  return json({ error: 'method' }, 405)
}

/** /api/hit용: 로그인 여부 0/1(AE에는 이것만 — 계정 id 0). 쿠키 모양만 본다(DB 조회 없음). */
export function loggedInFlag(env: { AUTH_ENABLED?: string }, cookieHeader: string | null): '0' | '1' | null {
  if (!authEnabled(env)) return null
  return isTokenShape(parseCookies(cookieHeader)[SESSION_COOKIE]) ? '1' : '0'
}
