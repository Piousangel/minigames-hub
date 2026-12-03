// /account(#418). 파일 확장자가 `.auth.tsx`라 next.config.ts의 pageExtensions가 AUTH_ENABLED일 때만 라우트로 본다 —
// 꺼진 빌드에는 out/account*가 아예 없다(scripts/checks/auth-off.mjs가 확인).
import type { Metadata } from 'next'
import Link from 'next/link'
import { ProsePage } from '@/components/ProsePage'
import { AccountPanel } from '@/components/account/AccountPanel'
import { siteConfig } from '@/lib/siteConfig'

export const metadata: Metadata = {
  title: 'Account',
  alternates: { canonical: '/account' },
  description: `Optional sign-in for ${siteConfig.name}: back up your scores, streaks and gardens and pick them up on another device.`,
  // 콘텐츠 없는 기능 페이지 — 색인·사이트맵 제외, 광고 없음(AdSense non-content page)
  robots: { index: false, follow: true },
}

export default function AccountPage() {
  return (
    <ProsePage page="account" kicker="Optional" title="Account">
      <AccountPanel />
      <p>
        What signing in stores, and how to delete it, is in the <Link href="/privacy">privacy policy</Link>.
      </p>
    </ProsePage>
  )
}
