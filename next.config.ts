import type { NextConfig } from 'next'

// 구글 로그인(#418) 빌드 스위치. 값을 빌드 때 고정해(env) 꺼진 빌드에서 켜진 분기가 번들에서 접혀 사라지게 하고,
// /account 페이지 파일(`page.auth.tsx`)은 켜진 빌드에서만 라우트로 본다(pageExtensions). 꺼진 빌드 검사: scripts/checks/auth-off.mjs.
const authEnabled = process.env.NEXT_PUBLIC_AUTH_ENABLED === 'true'

const nextConfig: NextConfig = {
  output: 'export',
  env: {
    NEXT_PUBLIC_AUTH_ENABLED: authEnabled ? 'true' : 'false',
    NEXT_PUBLIC_GOOGLE_CLIENT_ID: authEnabled ? (process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '') : '',
  },
  pageExtensions: authEnabled ? ['auth.tsx', 'tsx', 'ts', 'jsx', 'js'] : ['tsx', 'ts', 'jsx', 'js'],
}

export default nextConfig
