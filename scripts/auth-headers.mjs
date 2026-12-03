#!/usr/bin/env node
// /account 한정 CSP(#431-⑥, 기획 6장). 켜진 빌드(NEXT_PUBLIC_AUTH_ENABLED=true)에서만 out/_headers 끝에 /account 규칙을 붙인다.
// 꺼진 빌드에서는 아무것도 쓰지 않는다 — out/에 /account·GIS 주소 흔적 0(scripts/checks/auth-off.mjs가 _headers까지 본다).
// 'unsafe-inline': 정적 export(Next)가 인라인 부트스트랩 스크립트를 쓰고 nonce를 붙일 서버가 없다. 이 CSP가 막는 것은
// 제3자 스크립트 출처(AdSense 로더 포함 — 이 페이지는 광고 없음)·다른 사이트의 iframe 삽입(클릭재킹)·폼 전송·플러그인이다.
// 주의(#436 리뷰 ②): public/_headers에 나중에 `/*` 전역 CSP를 넣으면 Cloudflare가 /account에 두 정책을 모두 적용해(교집합)
// GIS가 막힌다 — 전역 CSP에도 GIS 출처를 넣거나 /account를 빼야 한다.
// 사용: node scripts/auth-headers.mjs [outDir]  (package.json build가 next build 뒤에 부른다)
import { appendFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

export const ACCOUNT_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/client",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  'frame-src https://accounts.google.com/gsi/',
  "connect-src 'self' https://accounts.google.com/gsi/",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

export function accountHeadersBlock() {
  const rule = (p) => `${p}\n  Content-Security-Policy: ${ACCOUNT_CSP}\n`
  return `\n# /account 한정 CSP(#431) — 켜진 빌드에서만 scripts/auth-headers.mjs가 붙인다\n${rule('/account')}${rule('/account/')}`
}

/** 켜졌으면 out/_headers에 붙이고 true. */
export function writeAccountHeaders(outDir, enabled) {
  if (!enabled) return false
  appendFileSync(join(outDir, '_headers'), accountHeadersBlock())
  return true
}

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href
if (isMain) {
  const outDir = process.argv[2] ?? 'out'
  const enabled = process.env.NEXT_PUBLIC_AUTH_ENABLED === 'true'
  if (enabled && !existsSync(outDir)) {
    console.error(`auth-headers: ${outDir}이 없다(먼저 next build)`)
    process.exit(1)
  }
  console.log(writeAccountHeaders(outDir, enabled) ? 'auth-headers: /account CSP 추가' : 'auth-headers: 꺼진 빌드 — 건너뜀')
}
