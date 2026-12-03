/**
 * 브라우저 쪽 로그인·동기화 호출(#418). /account 페이지와 AccountAutoSync만 import한다(꺼진 빌드엔 둘 다 없다).
 * 동기화 = GET 서버본 → mergeItems(로컬, 서버) → 바뀐 키만 로컬에 쓰기(병합 전 사본 보관) → PUT(base=서버 버전).
 * 409면 받은 서버본으로 다시 병합해 재전송(최대 3회), 429면 Retry-After만큼 기다린다. 서버가 로컬을 일방적으로 덮는 경로는 없다.
 */
import { CSRF_COOKIE, CSRF_HEADER } from './session'
import { mergeItems, type Items } from './merge'
import { applyMerged, BACKUP_KEY, LAST_SYNC_KEY, PAUSED_KEY, readLocal, syncableKey, toSnapshot } from './snapshot'
import { addDaysUTC, hasFutureDate } from './syncSchema'
import { isExpiredDone } from './merge'
import { ruleFor } from './mergeRules'
import type { SyncSnapshot } from './syncSchema'

export type Me = { signedIn: false } | { signedIn: true; csrf: string; sync: { version: number; bytes: number; updatedAt: number } | null }

/** 로그인했을 때만 있는 JS-가시 쿠키(__Host-csrf). 없으면 비로그인 — 네트워크 요청을 하지 않는다. */
export function csrfCookie(doc: Pick<Document, 'cookie'> = document): string | null {
  const m = new RegExp(`(?:^|;\\s*)${CSRF_COOKIE}=([A-Za-z0-9_-]+)`).exec(doc.cookie)
  return m ? m[1] : null
}

async function req<T>(path: string, init: RequestInit & { csrf?: string } = {}): Promise<{ status: number; body: T; retryAfter: number }> {
  const headers = new Headers(init.headers)
  if (init.body) headers.set('content-type', 'application/json')
  if (init.csrf) headers.set(CSRF_HEADER, init.csrf)
  const res = await fetch(path, { ...init, headers, credentials: 'same-origin', cache: 'no-store' })
  const body = (await res.json().catch(() => ({}))) as T
  return { status: res.status, body, retryAfter: Number(res.headers.get('retry-after') ?? 0) }
}

export const getMe = () => req<Me>('/api/me').then((r) => (r.status === 200 ? r.body : ({ signedIn: false } as Me)))
export const getNonce = () =>
  req<{ nonce?: string }>('/api/auth/nonce').then((r) => {
    // 실패(503·429 등)면 GIS를 띄우지 않고 'could not load' 경로로(#430 리뷰 ②-L-3)
    if (r.status !== 200 || typeof r.body.nonce !== 'string') throw new Error('nonce')
    return r.body.nonce
  })
export const signIn = (credential: string) => req<{ ok?: boolean; csrf?: string; error?: string }>('/api/auth/google', { method: 'POST', body: JSON.stringify({ credential }) })
export const signOut = (csrf: string) => req('/api/auth/logout', { method: 'POST', csrf, body: '{}' })
export const deleteAccount = (csrf: string) => req('/api/account/delete', { method: 'POST', csrf, body: JSON.stringify({ confirm: 'DELETE' }) })
export const EXPORT_URL = '/api/account/export'

export interface SyncResult {
  ok: boolean
  changed: number
  version: number
  error?: string
}

function sameItems(a: Items, b: Items): boolean {
  const ka = Object.keys(a)
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k])
}

function markSynced(store: Storage, at: number, version: number) {
  try {
    store.setItem(LAST_SYNC_KEY, JSON.stringify({ at, version }))
  } catch {
    // 저장 실패 무시
  }
}

/** 되돌린 뒤: 이 기기 값으로 서버를 덮고(병합 없음) 동기화를 다시 켠다. */
export async function overwriteServer(csrf: string, store: Storage = localStorage, now: () => number = Date.now): Promise<SyncResult> {
  const got = await req<{ version: number }>('/api/sync')
  if (got.status !== 200) return { ok: false, changed: 0, version: 0, error: String(got.status) }
  const put = await req<{ version?: number; error?: string }>('/api/sync', {
    method: 'PUT',
    csrf,
    body: JSON.stringify({ baseVersion: got.body.version, data: toSnapshot(readLocal(store, todayUTC(now()))) }),
  })
  if (put.status !== 200) return { ok: false, changed: 0, version: got.body.version, error: put.body.error ?? String(put.status) }
  try {
    store.removeItem(PAUSED_KEY)
    store.removeItem(BACKUP_KEY)
  } catch {
    // 무시
  }
  markSynced(store, now(), put.body.version ?? got.body.version + 1)
  return { ok: true, changed: 0, version: put.body.version ?? got.body.version + 1 }
}

/** 되돌린 뒤: 덮지 않고 다시 병합 동기화로 돌아간다(되돌린 키는 서버의 더 좋은 값으로 다시 합쳐진다). */
export function resumeSync(store: Pick<Storage, 'removeItem'> = localStorage): void {
  try {
    store.removeItem(PAUSED_KEY)
  } catch {
    // 무시
  }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const todayUTC = (now: number) => new Date(now).toISOString().slice(0, 10)

export function isPaused(store: Pick<Storage, 'getItem'> = localStorage): boolean {
  try {
    return !!store.getItem(PAUSED_KEY)
  } catch {
    return false
  }
}

/**
 * 서버에만 있고 이 기기가 다루지 않는 키(시계가 늦어 '미래'로 보이는 날짜 키, 이 버전이 모르는·never 키)는
 * 로컬에 쓰지 않되 PUT에서 지우지도 않는다(#430 리뷰 ①-M4). 단 보존 기간이 끝난 garden:done은 버린다(M2).
 */
export function passThrough(remote: Items, today: string): Items {
  const limit = addDaysUTC(today, 1)
  const out: Items = {}
  for (const [k, v] of Object.entries(remote)) {
    if (isExpiredDone(k, today)) continue
    if (hasFutureDate(k, v, limit) || !syncableKey(k) || ruleFor(k) === 'never') out[k] = v
  }
  return out
}

/**
 * applyLocal=false(게임 페이지 등 자동 백업): 서버에는 병합본을 올리되 로컬은 한 글자도 쓰지 않는다 — 열려 있는 게임이 메모리에 든
 * 옛 best와 비교해 기록을 낮춰 쓰는 일을 막는다(#430 리뷰 ②-M-1). 서버→로컬 병합은 /account에서만.
 */
export async function syncNow(csrf: string, store: Storage = localStorage, now: () => number = Date.now, opts: { applyLocal?: boolean } = {}): Promise<SyncResult> {
  const applyLocal = opts.applyLocal ?? true
  if (isPaused(store)) return { ok: false, changed: 0, version: 0, error: 'paused' }
  const got = await req<{ version: number; data: SyncSnapshot | null }>('/api/sync')
  if (got.status !== 200) return { ok: false, changed: 0, version: 0, error: String(got.status) }
  let version = got.body.version
  let remote: Items = got.body.data?.items ?? {}
  let changed = 0
  for (let attempt = 0; attempt < 4; attempt++) {
    const before = readLocal(store, todayUTC(now()))
    const merged = mergeItems(before, remote, todayUTC(now()))
    if (applyLocal) changed += applyMerged(store, before, merged, now())
    const snapshot = toSnapshot({ ...passThrough(remote, todayUTC(now())), ...(applyLocal ? readLocal(store, todayUTC(now())) : merged) })
    // 서버본과 같으면 쓰지 않는다(버전·쿨다운을 아끼고 30분 자동 백업이 버전을 부풀리지 않게)
    if (version > 0 && sameItems(snapshot.items, remote)) {
      markSynced(store, now(), version)
      return { ok: true, changed, version }
    }
    const put = await req<{ version?: number; data?: SyncSnapshot | null; error?: string }>('/api/sync', {
      method: 'PUT',
      csrf,
      body: JSON.stringify({ baseVersion: version, data: snapshot }),
    })
    if (put.status === 200) {
      version = put.body.version ?? version + 1
      markSynced(store, now(), version)
      return { ok: true, changed, version }
    }
    if (put.status === 409) {
      version = put.body.version ?? 0
      remote = put.body.data?.items ?? {}
      continue
    }
    if (put.status === 429 && attempt < 3) {
      await wait(Math.min(put.retryAfter || 5, 10) * 1000)
      continue
    }
    return { ok: false, changed, version, error: put.body.error ?? String(put.status) }
  }
  return { ok: false, changed, version, error: 'conflict' }
}
