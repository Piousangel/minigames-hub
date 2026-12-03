/**
 * 테스트 전용: RS256 키쌍과 Google ID 토큰 모양의 JWT를 만든다(운영 코드는 이 파일을 import하지 않는다).
 * 실제 Google 키·토큰은 쓰지 않는다.
 */
import { bytesToBase64Url, type Jwk } from './googleToken'

export const TEST_CLIENT_ID = 'test-client.apps.googleusercontent.com'
export const TEST_SUB = '109876543210987654321'

export interface TestKey {
  kid: string
  privateKey: CryptoKey
  jwk: Jwk
}

export async function makeKey(kid: string): Promise<TestKey> {
  const pair = (await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair
  const pub = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as JsonWebKey
  return { kid, privateKey: pair.privateKey, jwk: { kid, kty: 'RSA', alg: 'RS256', use: 'sig', n: pub.n, e: pub.e } }
}

const enc = (o: unknown) => bytesToBase64Url(new TextEncoder().encode(JSON.stringify(o)))

export async function signJwt(key: TestKey, payload: Record<string, unknown>, header: Record<string, unknown> = {}): Promise<string> {
  const h = enc({ alg: 'RS256', typ: 'JWT', kid: key.kid, ...header })
  const p = enc(payload)
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key.privateKey, new TextEncoder().encode(`${h}.${p}`))
  return `${h}.${p}.${bytesToBase64Url(new Uint8Array(sig))}`
}

/** 그럴듯한 Google ID 토큰 클레임(이메일·이름·사진 포함 — 서버가 이것들을 버리는지 보려고). */
export function claims(nowMs: number, nonce: string, over: Record<string, unknown> = {}): Record<string, unknown> {
  const now = Math.floor(nowMs / 1000)
  return {
    iss: 'https://accounts.google.com',
    azp: TEST_CLIENT_ID,
    aud: TEST_CLIENT_ID,
    sub: TEST_SUB,
    email: 'player@example.com',
    email_verified: true,
    name: 'Test Player',
    picture: 'https://example.com/p.png',
    nonce,
    iat: now - 5,
    exp: now + 3600,
    ...over,
  }
}
