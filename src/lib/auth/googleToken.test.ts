// Google ID 토큰 검증 오답 검사(#418): 위조·만료·aud 불일치·iss·nonce·alg 혼동이 하나라도 통과하면 실패.
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { bytesToBase64Url, createJwksCache, maxAgeFrom, timingSafeEqual, verifyGoogleIdToken, type Jwk } from './googleToken'
import { TEST_CLIENT_ID, TEST_SUB, claims, makeKey, signJwt, type TestKey } from './testJwt'

const NOW = Date.parse('2026-12-03T12:00:00Z')
const NONCE = 'n'.repeat(43)
let good: TestKey
let evil: TestKey // 같은 kid로 서명한 공격자 키

beforeAll(async () => {
  good = await makeKey('kid-1')
  evil = await makeKey('kid-1')
})

const keys = async (kid: string): Promise<Jwk | undefined> => (kid === good.kid ? good.jwk : undefined)
const verify = (token: unknown, over: Partial<Parameters<typeof verifyGoogleIdToken>[1]> = {}) =>
  verifyGoogleIdToken(token, { clientId: TEST_CLIENT_ID, nonce: NONCE, nowMs: NOW, keys, ...over })

describe('verifyGoogleIdToken', () => {
  it('올바른 토큰 → sub만 돌려준다(이메일·이름 없음)', async () => {
    const r = await verify(await signJwt(good, claims(NOW, NONCE)))
    expect(r).toEqual({ ok: true, sub: TEST_SUB })
  })

  it('위조: 다른 키로 서명(같은 kid) → bad-signature', async () => {
    expect(await verify(await signJwt(evil, claims(NOW, NONCE)))).toEqual({ ok: false, error: 'bad-signature' })
  })

  it('위조: 서명은 그대로 두고 payload의 sub만 바꿈 → bad-signature', async () => {
    const [h, , s] = (await signJwt(good, claims(NOW, NONCE))).split('.')
    const p = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(claims(NOW, NONCE, { sub: '1' }))))
    expect(await verify(`${h}.${p}.${s}`)).toEqual({ ok: false, error: 'bad-signature' })
  })

  it("alg 혼동: alg 'none'·HS256 → bad-header", async () => {
    const p = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(claims(NOW, NONCE))))
    const none = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'none', kid: 'kid-1' })))
    expect(await verify(`${none}.${p}.`)).toEqual({ ok: false, error: 'bad-header' })
    expect(await verify(await signJwt(good, claims(NOW, NONCE), { alg: 'HS256' }))).toEqual({ ok: false, error: 'bad-header' })
  })

  it('모르는 kid → unknown-key', async () => {
    expect(await verify(await signJwt(good, claims(NOW, NONCE), { kid: 'other' }))).toEqual({ ok: false, error: 'unknown-key' })
  })

  it('만료: exp+60초 넘으면 expired, 60초 안은 통과(시계 오차)', async () => {
    const t = await signJwt(good, claims(NOW, NONCE, { exp: Math.floor(NOW / 1000) - 61 }))
    expect(await verify(t)).toEqual({ ok: false, error: 'expired' })
    const t2 = await signJwt(good, claims(NOW, NONCE, { exp: Math.floor(NOW / 1000) - 30 }))
    expect((await verify(t2)).ok).toBe(true)
    const t3 = await signJwt(good, claims(NOW, NONCE, { exp: undefined }))
    expect(await verify(t3)).toEqual({ ok: false, error: 'expired' })
  })

  it('iat가 미래(60초 넘게)거나 없으면 → not-yet-valid', async () => {
    const t = await signJwt(good, claims(NOW, NONCE, { iat: Math.floor(NOW / 1000) + 120 }))
    expect(await verify(t)).toEqual({ ok: false, error: 'not-yet-valid' })
    expect(await verify(await signJwt(good, claims(NOW, NONCE, { iat: undefined })))).toEqual({ ok: false, error: 'not-yet-valid' })
  })

  it('aud 불일치(다른 앱용 Google 토큰) → bad-audience, azp 불일치도', async () => {
    expect(await verify(await signJwt(good, claims(NOW, NONCE, { aud: 'other.apps.googleusercontent.com' })))).toEqual({ ok: false, error: 'bad-audience' })
    expect(await verify(await signJwt(good, claims(NOW, NONCE, { aud: [TEST_CLIENT_ID, 'other'] })))).toEqual({ ok: false, error: 'bad-audience' })
    expect(await verify(await signJwt(good, claims(NOW, NONCE, { azp: 'other' })))).toEqual({ ok: false, error: 'bad-audience' })
  })

  it('iss가 Google이 아니면 bad-issuer', async () => {
    expect(await verify(await signJwt(good, claims(NOW, NONCE, { iss: 'https://evil.example' })))).toEqual({ ok: false, error: 'bad-issuer' })
  })

  it('nonce: 다르거나 없거나, 서버 쪽 기대값이 비었으면 bad-nonce', async () => {
    expect(await verify(await signJwt(good, claims(NOW, 'x'.repeat(43))))).toEqual({ ok: false, error: 'bad-nonce' })
    expect(await verify(await signJwt(good, claims(NOW, NONCE, { nonce: undefined })))).toEqual({ ok: false, error: 'bad-nonce' })
    expect(await verify(await signJwt(good, claims(NOW, NONCE)), { nonce: '' })).toEqual({ ok: false, error: 'bad-nonce' })
  })

  it('sub가 숫자 문자열이 아니면 bad-subject', async () => {
    expect(await verify(await signJwt(good, claims(NOW, NONCE, { sub: 'player@example.com' })))).toEqual({ ok: false, error: 'bad-subject' })
  })

  it('Client ID가 비었으면(오너 전달 전) 어떤 토큰도 통과하지 않는다', async () => {
    expect(await verify(await signJwt(good, claims(NOW, NONCE)), { clientId: '' })).toEqual({ ok: false, error: 'no-client-id' })
  })

  it('형식: 문자열 아님·조각 수·너무 긺·base64 아님 → malformed', async () => {
    for (const t of [null, 42, 'a.b', 'a.b.c.d', 'x'.repeat(5000), '!!.??.##']) {
      expect(await verify(t)).toEqual({ ok: false, error: 'malformed' })
    }
  })
})

describe('JWKS 캐시', () => {
  it('max-age 동안 재조회하지 않고, 지나면 다시 받는다', async () => {
    let t = 0
    const fetchJwks = vi.fn(async () => ({ keys: [{ kid: 'a', kty: 'RSA', n: 'x', e: 'AQAB' }], maxAgeSec: 3600 }))
    const look = createJwksCache({ fetchJwks, now: () => t })
    expect((await look('a'))?.kid).toBe('a')
    t = 3_599_000
    await look('a')
    expect(fetchJwks).toHaveBeenCalledTimes(1)
    t = 3_600_001
    await look('a')
    expect(fetchJwks).toHaveBeenCalledTimes(2)
  })

  it('kid 미스는 60초에 한 번만 재조회(위조 kid로 Google을 두드리지 못함)', async () => {
    let t = 0
    const fetchJwks = vi.fn(async () => ({ keys: [{ kid: 'a', kty: 'RSA', n: 'x', e: 'AQAB' }], maxAgeSec: 3600 }))
    const look = createJwksCache({ fetchJwks, now: () => t })
    await look('a')
    for (let i = 0; i < 20; i++) expect(await look(`fake-${i}`)).toBeUndefined()
    expect(fetchJwks).toHaveBeenCalledTimes(1)
    t = 60_000
    await look('fake-x')
    expect(fetchJwks).toHaveBeenCalledTimes(2)
  })

  it('키 회전: 새 kid가 나타나면 미스 재조회로 찾는다', async () => {
    let t = 0
    let rotated = false
    const fetchJwks = vi.fn(async () => ({ keys: [{ kid: rotated ? 'b' : 'a', kty: 'RSA', n: 'x', e: 'AQAB' }], maxAgeSec: 3600 }))
    const look = createJwksCache({ fetchJwks, now: () => t })
    await look('a')
    rotated = true
    t = 61_000
    expect((await look('b'))?.kid).toBe('b')
  })

  it('maxAgeFrom', () => {
    expect(maxAgeFrom('public, max-age=19302, must-revalidate, no-transform')).toBe(19302)
    expect(maxAgeFrom(null)).toBeNull()
  })

  it('timingSafeEqual', () => {
    expect(timingSafeEqual('abc', 'abc')).toBe(true)
    expect(timingSafeEqual('abc', 'abd')).toBe(false)
    expect(timingSafeEqual('abc', 'ab')).toBe(false)
    expect(timingSafeEqual('', '')).toBe(true)
  })
})
