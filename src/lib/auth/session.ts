/**
 * 세션·쿠키·CSRF 도우미(#418). 순수 함수만 — Worker(`src/lib/auth/handlers.ts`)가 쓴다.
 * - 세션: `__Host-sid` = 32바이트 난수(base64url). HttpOnly·Secure·SameSite=Lax·Path=/, Domain 없음(__Host- 규칙).
 *   D1에는 SHA-256 해시만 저장한다(DB가 새도 쿠키를 만들 수 없게).
 * - CSRF(이중 확인): `__Host-csrf` 쿠키(JS가 읽는다) = SHA-256('csrf|'+sid). 상태를 바꾸는 요청은
 *   ① Origin이 정확히 우리 출처 ② Content-Type: application/json ③ 헤더 X-CSRF-Token = csrf 쿠키 = sid에서 다시 계산한 값.
 *   다른 사이트는 우리 쿠키를 읽지 못하므로 헤더를 맞출 수 없고, sid에 묶여 있어 쿠키 주입으로 맞춰 넣을 수도 없다.
 * - nonce: 로그인 직전 서버가 발급해 D1(auth_nonces)에 해시·만료를 남기고 `__Host-nonce`(HttpOnly·Strict·10분)로도 준다.
 *   로그인은 토큰 nonce = 쿠키 nonce(같은 브라우저, 로그인 CSRF 방지) + D1에서 DELETE…RETURNING 1행(1회용, 재전송 방지)일 때만.
 */
import { bytesToBase64Url, timingSafeEqual } from './googleToken'

export const SESSION_COOKIE = '__Host-sid'
export const CSRF_COOKIE = '__Host-csrf'
export const NONCE_COOKIE = '__Host-nonce'
export const CSRF_HEADER = 'X-CSRF-Token'
export const NONCE_MAX_AGE_SEC = 600

export function randomToken(bytes = 32): string {
  const b = new Uint8Array(bytes)
  crypto.getRandomValues(b)
  return bytesToBase64Url(b)
}

export async function sha256B64(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return bytesToBase64Url(new Uint8Array(buf))
}

/** 세션 토큰 → D1 키. */
export function sessionHash(token: string): Promise<string> {
  return sha256B64(`sid|${token}`)
}

/** 세션 토큰 → CSRF 값(쿠키·헤더). 해시라 CSRF 값으로 세션을 되살릴 수 없다. */
export function csrfFor(token: string): Promise<string> {
  return sha256B64(`csrf|${token}`)
}

export function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {}
  if (!header) return out
  for (const part of header.split(';')) {
    const i = part.indexOf('=')
    if (i <= 0) continue
    const k = part.slice(0, i).trim()
    const v = part.slice(i + 1).trim()
    // 같은 이름이 두 번 오면 첫 값(브라우저는 경로가 긴 쿠키를 먼저 보낸다 — __Host-는 Path=/만 가능)
    if (k && !(k in out)) out[k] = v
  }
  return out
}

/** 쿠키 값으로 받아들일 토큰 모양(base64url 43자 = 32바이트). 그 밖은 무시. */
export function isTokenShape(v: string | undefined): v is string {
  return typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v)
}

interface CookieOpts {
  maxAgeSec: number
  httpOnly: boolean
  sameSite: 'Lax' | 'Strict'
}

export function setCookie(name: string, value: string, o: CookieOpts): string {
  return [`${name}=${value}`, 'Path=/', 'Secure', o.httpOnly ? 'HttpOnly' : '', `SameSite=${o.sameSite}`, `Max-Age=${o.maxAgeSec}`]
    .filter(Boolean)
    .join('; ')
}

export function clearCookie(name: string, httpOnly = true): string {
  return setCookie(name, '', { maxAgeSec: 0, httpOnly, sameSite: 'Lax' })
}

export function sessionCookies(token: string, csrf: string, maxAgeSec: number): string[] {
  return [
    setCookie(SESSION_COOKIE, token, { maxAgeSec, httpOnly: true, sameSite: 'Lax' }),
    setCookie(CSRF_COOKIE, csrf, { maxAgeSec, httpOnly: false, sameSite: 'Strict' }),
  ]
}

/** Origin 헤더가 요청 URL의 출처와 정확히 같은가(없거나 'null'이면 거절). */
export function originAllowed(headers: { get(n: string): string | null }, requestUrl: string): boolean {
  const origin = headers.get('origin')
  if (!origin || origin === 'null') return false
  return origin === new URL(requestUrl).origin
}

export function isJsonContentType(headers: { get(n: string): string | null }): boolean {
  return /^application\/json(\s*;|$)/i.test(headers.get('content-type') ?? '')
}

/** 이중 확인: 헤더 = 쿠키 = sid에서 계산한 값. */
export async function csrfValid(headerValue: string | null, cookieValue: string | undefined, sid: string): Promise<boolean> {
  if (!headerValue || !cookieValue) return false
  const expected = await csrfFor(sid)
  // 세 값을 모두 비교(단락 평가 없이)
  const a = timingSafeEqual(headerValue, cookieValue)
  const b = timingSafeEqual(cookieValue, expected)
  return a && b
}
