/**
 * 브라우저 쪽 로그인·동기화 호출(#418). /account 페이지와 AccountAutoSync만 import한다(꺼진 빌드엔 둘 다 없다).
 * 동기화 = GET 서버본 → mergeItems(로컬, 서버) → 바뀐 키만 로컬에 쓰기(병합 전 사본 보관) → PUT(base=서버 버전).
 * 409면 받은 서버본으로 다시 병합해 재전송(최대 3회), 429면 Retry-After만큼 기다린다. 서버가 로컬을 일방적으로 덮는 경로는 없다.
 */
import { CSRF_COOKIE, CSRF_HEADER } from './session'
import { mergeItems, type Items } from './merge'
import { ACCOUNT_HOLD_PREFIX, ACCOUNT_KEY, applyMerged, BACKUP_KEY, LAST_SYNC_KEY, PAUSED_KEY, readLocal, syncableKey, toSnapshot } from './snapshot'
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

/** 되돌린 뒤: 이 기기가 다루는 키는 이 기기 값으로 서버를 덮고(병합 없음) 동기화를 다시 켠다. 다루지 않는 서버 키는 그대로 둔다. */
export async function overwriteServer(csrf: string, store: Storage = localStorage, now: () => number = Date.now): Promise<SyncResult> {
  const got = await req<{ version: number; data: SyncSnapshot | null }>('/api/sync')
  if (got.status !== 200) return { ok: false, changed: 0, version: 0, error: String(got.status) }
  const today = todayUTC(now())
  // 이 기기가 다루지 않는 서버 키(미래 날짜·모르는 키·never)는 남긴다 — syncNow와 같은 passThrough(#431-③)
  const items = { ...passThrough(got.body.data?.items ?? {}, today), ...readLocal(store, today) }
  const put = await req<{ version?: number; error?: string }>('/api/sync', {
    method: 'PUT',
    csrf,
    body: JSON.stringify({ baseVersion: got.body.version, data: toSnapshot(items) }),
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

// -- 다른 계정의 기록이 있는 기기(#431-M5) ------------------------------------------------------------------------
// 기획 5장: '다른 계정 데이터가 로컬에 있을 때 로그인: 합치기 / 이 기기만 유지 묻기'. 묻는 동안(답하기 전 페이지를 떠나도)
// 어떤 동기화도 일어나지 않게 sync:paused에 'account:<표지>'를 남긴다 — 게임 페이지의 자동 백업(syncNow)도 멈춘다.

function b64urlDecode(s: string): string {
  const b = s.replace(/-/g, '+').replace(/_/g, '/')
  return atob(b + '='.repeat((4 - (b.length % 4)) % 4))
}

/**
 * 로그인 응답 ID 토큰의 sub → 계정 표지(SHA-256 앞 16자, base64url). 서명 검증은 서버가 이미 했다 — 여기선 '같은 계정인가'만 본다.
 * sub 자체·이메일·이름은 저장하지 않는다. 읽을 수 없으면 null(그때는 묻지 않고 예전처럼 합친다 — 서버 로그인 성공 뒤라 계정은 있다).
 */
export async function accountTag(credential: string): Promise<string | null> {
  try {
    const payload = JSON.parse(b64urlDecode(credential.split('.')[1] ?? '')) as { sub?: unknown }
    if (typeof payload.sub !== 'string' || !payload.sub) return null
    const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`qmg-account|${payload.sub}`)))
    return btoa(String.fromCharCode(...d)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 16)
  } catch {
    return null
  }
}

/**
 * 이 기기에 다른 계정의 기록이 있나: 동기화할 기록이 있고, ① 마지막으로 합친 계정 표지가 지금 계정과 다르거나
 * ② 표지 없이 동기화 흔적(sync:last·sync:backup)만 있으면(누구 것인지 모름) 묻는다. 처음 로그인하는 기기(흔적 없음)는 묻지 않는다.
 */
export function needsAccountConfirm(store: Storage, tag: string, today: string = todayUTC(Date.now())): boolean {
  try {
    if (!Object.keys(readLocal(store, today)).length) return false
    const prev = store.getItem(ACCOUNT_KEY)
    if (prev) return prev !== tag
    return store.getItem(LAST_SYNC_KEY) != null || store.getItem(BACKUP_KEY) != null
  } catch {
    return false
  }
}

/** 확인을 기다리는 동안 동기화를 멈춘다. */
export function holdForAccount(store: Pick<Storage, 'setItem'>, tag: string): void {
  try {
    store.setItem(PAUSED_KEY, ACCOUNT_HOLD_PREFIX + tag)
  } catch {
    // 저장 불가면 표지도 못 남긴다 — 동기화는 어차피 sync:last를 못 쓴다
  }
}

/** 계정 확인 대기 중이면 그 계정 표지, 아니면 null. */
export function accountHold(store: Pick<Storage, 'getItem'> = localStorage): string | null {
  try {
    const v = store.getItem(PAUSED_KEY)
    return v?.startsWith(ACCOUNT_HOLD_PREFIX) ? v.slice(ACCOUNT_HOLD_PREFIX.length) : null
  } catch {
    return null
  }
}

/** 이 기기 기록을 이 계정과 합친다고 기록(로그인 직후 묻지 않아도 될 때, 또는 '합치기'를 고른 뒤). */
export function markAccount(store: Pick<Storage, 'setItem'>, tag: string): void {
  try {
    store.setItem(ACCOUNT_KEY, tag)
  } catch {
    // 무시
  }
}

/**
 * 계정 확인 보류를 푼다(Undo로 멈춘 것은 그대로). 로그아웃·계정 삭제·묻지 않는 로그인·세션 없음에서 부른다 —
 * 보류는 '지금 로그인한 계정'에만 유효하다(#436 리뷰 ①-M1: B 보류가 남아 A 재로그인 뒤 B 표지로 합쳐지던 문제).
 */
export function clearAccountHold(store: Pick<Storage, 'getItem' | 'removeItem'> = localStorage): void {
  try {
    if (accountHold(store) != null) store.removeItem(PAUSED_KEY)
  } catch {
    // 무시
  }
}

/**
 * '합치기'를 골랐다: currentTag = 지금 로그인한 계정 표지. 보류 표지와 같을 때만 표지를 바꾸고 멈춤을 푼다(다르면 낡은 보류 — false).
 * 앞 계정과의 병합 사본은 버린다 — 남겨 두면 Undo가 새 계정 병합을 넘어 앞 계정 병합 전까지 되돌린다. 성공하면 true.
 */
export function confirmAccountMerge(store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, currentTag: string): boolean {
  const tag = accountHold(store)
  if (!tag || tag !== currentTag) return false
  try {
    store.setItem(ACCOUNT_KEY, tag)
    store.removeItem(BACKUP_KEY)
    store.removeItem(PAUSED_KEY)
    return true
  } catch {
    return false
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
