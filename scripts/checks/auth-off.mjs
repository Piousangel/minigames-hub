#!/usr/bin/env node
// 구글 로그인 꺼진 빌드 검사(#418): NEXT_PUBLIC_AUTH_ENABLED가 'true'가 아닌 빌드의 out/에
//   ① /account 페이지 파일이 없고 ② 어떤 HTML에도 /account 링크가 없고 ③ 어떤 파일에도 Google 로그인 스크립트 주소·
//   로그인 API 경로가 없어야 한다(_headers의 /account CSP 규칙 포함, #431). 하나라도 있으면 exit 1. 켜진 빌드에서는 검사를 건너뛴다.
// 사용: node scripts/checks/auth-off.mjs [outDir]  (pnpm verify·CI가 build 뒤에 부른다)
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { join, relative } from 'node:path'

export const FORBIDDEN = [
  { what: 'Google 로그인 스크립트', re: /accounts\.google\.com\/gsi/ },
  { what: '로그인 API', re: /\/api\/(auth\/|account\/|sync\b|me\b)/ },
  { what: '/account 경로 문자열', re: /["'`]\/account["'`/?#]/ },
  // 로그인 기능이 새로 쓰는 저장 키 — 꺼진 빌드에서는 쓰기 코드 자체가 없어야 한다(#430 리뷰 ①-L2)
  { what: '로그인 저장 키', re: /sync:backup|sync:last|sync:paused|sync:account|account:nudge-hide/ },
  // 로그인 UI 문구·테스트 id — 꺼진 빌드 번들에 조각도 남지 않아야 한다(#430 리뷰 ②-L-1)
  { what: '로그인 UI 조각', re: /Keep your streak|Keep your scores|account-link|account-nudge|AccountPanel/ },
]

export function findAuthLeaks(outDir) {
  const leaks = []
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name)
      const rel = relative(outDir, p)
      if (statSync(p).isDirectory()) {
        if (rel === 'account') leaks.push(`${rel}/ — /account 디렉터리`)
        walk(p)
        continue
      }
      if (/^account(\.html|\.txt|\/)/.test(rel)) leaks.push(`${rel} — /account 페이지 파일`)
      if (!/\.(html|js|txt|json)$/.test(name) && name !== '_headers') continue
      const text = readFileSync(p, 'utf8')
      // _headers(Cloudflare 헤더 규칙)에 /account 규칙(켜진 빌드의 CSP, #431)이 남으면 안 된다
      if (name === '_headers' && /^\/account\b/m.test(text)) leaks.push(`${rel} — /account 헤더 규칙`)
      if (name.endsWith('.html') && /href="\/account["/?#]/.test(text)) leaks.push(`${rel} — /account 링크`)
      for (const f of FORBIDDEN) if (f.re.test(text)) leaks.push(`${rel} — ${f.what}`)
    }
  }
  walk(outDir)
  return leaks
}

const isMain = process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href
if (isMain) {
  const outDir = process.argv[2] ?? 'out'
  if (process.env.NEXT_PUBLIC_AUTH_ENABLED === 'true') {
    console.log('auth-off: 켜진 빌드 — 건너뜀')
    process.exit(0)
  }
  if (!existsSync(outDir)) {
    console.error(`auth-off: ${outDir}이 없다(먼저 pnpm build)`)
    process.exit(1)
  }
  const leaks = findAuthLeaks(outDir)
  if (leaks.length) {
    console.error(`auth-off 실패 — 꺼진 빌드에 로그인 흔적 ${leaks.length}건:\n` + leaks.slice(0, 40).map((l) => `  ${l}`).join('\n'))
    process.exit(1)
  }
  console.log('auth-off OK — 꺼진 빌드에 /account·로그인 스크립트·로그인 API 흔적 0')
}
