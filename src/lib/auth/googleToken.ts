/**
 * Google ID 토큰(JWT, RS256) 검증 — Worker에서 Web Crypto만으로(라이브러리 0). #418, 기획 6장.
 * 검사: 형식·크기 → 헤더(alg=RS256, kid) → JWKS 서명 → iss ∈ Google 둘 → aud = 우리 Client ID(azp도 있으면 같아야)
 *      → exp(오차 60초)·iat(미래 60초 이내) → nonce(서버가 준 1회용 값) → sub(숫자 문자열).
 * 실패 이유는 고정된 코드 문자열만 돌려준다 — 토큰·sub·이메일 같은 값은 에러·로그에 절대 넣지 않는다.
 * 토큰에 이름·이메일·사진이 들어 있어도 꺼내지 않는다: 돌려주는 것은 sub 하나.
 */

export const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'] as const
export const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs'
/** 시계 오차 허용(초). */
export const CLOCK_SKEW_SEC = 60
/** 이보다 긴 credential은 보지 않는다(Google ID 토큰은 보통 1~1.5KB). */
export const MAX_TOKEN_CHARS = 4096

export type TokenError =
  | 'malformed'
  | 'bad-header'
  | 'unknown-key'
  | 'bad-signature'
  | 'bad-issuer'
  | 'bad-audience'
  | 'expired'
  | 'not-yet-valid'
  | 'bad-nonce'
  | 'bad-subject'
  | 'no-client-id'

export type VerifyResult = { ok: true; sub: string } | { ok: false; error: TokenError }

export interface Jwk {
  kid?: string
  kty?: string
  alg?: string
  n?: string
  e?: string
  use?: string
}

/** kid → JWK 조회. 없으면 undefined(검증기는 'unknown-key'). */
export type KeyLookup = (kid: string) => Promise<Jwk | undefined>

export function base64UrlToBytes(s: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) throw new Error('b64')
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function parseJson(bytes: Uint8Array): Record<string, unknown> | null {
  try {
    const o = JSON.parse(new TextDecoder().decode(bytes)) as unknown
    return o && typeof o === 'object' && !Array.isArray(o) ? (o as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** 길이가 같지 않아도 같은 시간에 가깝게 비교(nonce·CSRF 토큰). */
export function timingSafeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length)
  let diff = a.length ^ b.length
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0)
  return diff === 0
}

export interface VerifyOptions {
  clientId: string
  /** 서버가 이번 로그인에 내준 nonce(쿠키에서 읽은 값). 비었으면 실패. */
  nonce: string
  nowMs: number
  keys: KeyLookup
}

export async function verifyGoogleIdToken(token: unknown, opts: VerifyOptions): Promise<VerifyResult> {
  if (!opts.clientId) return { ok: false, error: 'no-client-id' }
  if (typeof token !== 'string' || token.length > MAX_TOKEN_CHARS) return { ok: false, error: 'malformed' }
  const parts = token.split('.')
  if (parts.length !== 3) return { ok: false, error: 'malformed' }
  let header: Record<string, unknown> | null
  let payload: Record<string, unknown> | null
  let sig: Uint8Array
  try {
    header = parseJson(base64UrlToBytes(parts[0]))
    payload = parseJson(base64UrlToBytes(parts[1]))
    sig = base64UrlToBytes(parts[2])
  } catch {
    return { ok: false, error: 'malformed' }
  }
  if (!header || !payload) return { ok: false, error: 'malformed' }
  // alg 고정: 'none'·HS256(공개키를 HMAC 비밀로 쓰는 혼동 공격)을 받지 않는다.
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) return { ok: false, error: 'bad-header' }

  const jwk = await opts.keys(header.kid)
  if (!jwk || jwk.kty !== 'RSA' || !jwk.n || !jwk.e || (jwk.alg && jwk.alg !== 'RS256')) return { ok: false, error: 'unknown-key' }
  let valid = false
  try {
    const key = await crypto.subtle.importKey(
      'jwk',
      { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    )
    valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      sig as BufferSource,
      new TextEncoder().encode(`${parts[0]}.${parts[1]}`) as BufferSource,
    )
  } catch {
    valid = false
  }
  if (!valid) return { ok: false, error: 'bad-signature' }

  if (!GOOGLE_ISSUERS.includes(payload.iss as (typeof GOOGLE_ISSUERS)[number])) return { ok: false, error: 'bad-issuer' }
  // Google ID 토큰의 aud는 문자열 하나. 배열로 와도 정확히 우리 것 하나만 허용.
  const aud = payload.aud
  const audOk = aud === opts.clientId || (Array.isArray(aud) && aud.length === 1 && aud[0] === opts.clientId)
  if (!audOk) return { ok: false, error: 'bad-audience' }
  if (payload.azp !== undefined && payload.azp !== opts.clientId) return { ok: false, error: 'bad-audience' }

  const nowSec = Math.floor(opts.nowMs / 1000)
  if (typeof payload.exp !== 'number' || nowSec > payload.exp + CLOCK_SKEW_SEC) return { ok: false, error: 'expired' }
  // iat 필수(Google 토큰엔 늘 있다, #429 리뷰 ①-3)
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + CLOCK_SKEW_SEC) return { ok: false, error: 'not-yet-valid' }

  if (!opts.nonce || typeof payload.nonce !== 'string' || !timingSafeEqual(payload.nonce, opts.nonce)) {
    return { ok: false, error: 'bad-nonce' }
  }
  // sub: Google 계정 고유 id(숫자, 최대 255자). 이메일은 바뀔 수 있어 키로 쓰지 않는다.
  if (typeof payload.sub !== 'string' || !/^[0-9]{1,255}$/.test(payload.sub)) return { ok: false, error: 'bad-subject' }
  return { ok: true, sub: payload.sub }
}

// ---------------------------------------------------------------- JWKS 캐시

export interface JwksCacheOptions {
  fetchJwks: () => Promise<{ keys: Jwk[]; maxAgeSec: number | null }>
  now: () => number
  /** kid 미스 때 재조회 최소 간격(ms) — 아무 kid나 넣은 위조 토큰으로 Google을 두드리지 못하게. */
  missRefetchMs?: number
}

/** Cache-Control의 max-age(초). 없으면 null. */
export function maxAgeFrom(cacheControl: string | null): number | null {
  const m = /max-age=(\d+)/i.exec(cacheControl ?? '')
  return m ? Number(m[1]) : null
}

const JWKS_MIN_TTL_MS = 5 * 60_000
const JWKS_MAX_TTL_MS = 24 * 3600_000
const JWKS_DEFAULT_TTL_MS = 3600_000

/**
 * isolate 메모리 JWKS 캐시. TTL = Cache-Control max-age(5분~24시간으로 자름). kid가 없으면 마지막 조회가
 * missRefetchMs(기본 60초)보다 오래됐을 때만 한 번 다시 받는다(키 회전 대응). 조회 실패는 기존 키 유지.
 */
export function createJwksCache(opts: JwksCacheOptions): KeyLookup {
  const missRefetchMs = opts.missRefetchMs ?? 60_000
  let keys: Jwk[] = []
  let expiresAt = 0
  let fetchedAt = -Infinity
  let inflight: Promise<void> | null = null

  const refresh = () => {
    inflight ??= (async () => {
      try {
        const r = await opts.fetchJwks()
        keys = r.keys.filter((k) => typeof k.kid === 'string')
        const ttl = r.maxAgeSec == null ? JWKS_DEFAULT_TTL_MS : Math.min(Math.max(r.maxAgeSec * 1000, JWKS_MIN_TTL_MS), JWKS_MAX_TTL_MS)
        expiresAt = opts.now() + ttl
      } catch {
        // 실패: 기존 키 유지, 짧게 뒤 재시도
        expiresAt = opts.now() + 30_000
      } finally {
        fetchedAt = opts.now()
        inflight = null
      }
    })()
    return inflight
  }

  return async (kid: string) => {
    if (opts.now() >= expiresAt) await refresh()
    let k = keys.find((x) => x.kid === kid)
    if (!k && opts.now() - fetchedAt >= missRefetchMs) {
      await refresh()
      k = keys.find((x) => x.kid === kid)
    }
    return k
  }
}

/** 운영용 JWKS 조회(Google). */
export async function fetchGoogleJwks(): Promise<{ keys: Jwk[]; maxAgeSec: number | null }> {
  const res = await fetch(GOOGLE_JWKS_URL)
  if (!res.ok) throw new Error(`jwks ${res.status}`)
  const body = (await res.json()) as { keys?: Jwk[] }
  return { keys: Array.isArray(body.keys) ? body.keys : [], maxAgeSec: maxAgeFrom(res.headers.get('cache-control')) }
}
