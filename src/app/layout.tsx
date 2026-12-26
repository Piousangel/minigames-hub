import type { Metadata, Viewport } from 'next'
import { siteConfig } from '@/lib/siteConfig'
import { SiteFooter } from '@/components/site-chrome/SiteFooter'
import { SiteHeader } from '@/components/site-chrome/SiteHeader'
import { RecordPageView } from '@/components/RecordPageView'
import { displayFont, displayItalicFont, pixelFont, uiFont } from './fonts'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: { default: siteConfig.name, template: `%s | ${siteConfig.name}` },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  appleWebApp: { capable: true, title: siteConfig.name, statusBarStyle: 'black-translucent' },
  openGraph: { type: 'website', siteName: siteConfig.name },
  // AdSense 사이트 소유권 확인. 심사 중에도 살아 있어야 하므로 adsenseEnabled와 무관하게 렌더.
  other: { 'google-adsense-account': siteConfig.adsenseClientId },
}

export const viewport: Viewport = {
  // 모바일 주소창 색 = 정원 크림 헤더(11-20, 예전 네온 #08080f). iOS 26 Safari는 이 값을 무시하고 배경색을 쓴다(리서치 2)
  themeColor: '#fff3dc',
  colorScheme: 'light',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // displayFont·uiFont는 CSS 변수(--font-display·--font-ui)로 노출. R2: 헤더·푸터만 font-ui/font-display, body 전체는 R3.
  return (
    <html lang="en" className={`${pixelFont.variable} ${displayFont.variable} ${displayItalicFont.variable} ${uiFont.variable}`} suppressHydrationWarning>
      <head>
        {/* AdSense 로더 — 승인 게재(adsenseEnabled) 또는 스니펫 검증 모드(adsenseVerificationScript)에서만 로드. */}
        {(siteConfig.adsenseEnabled || siteConfig.adsenseVerificationScript) && siteConfig.adsenseClientId && (
          <>
            <script
              dangerouslySetInnerHTML={{
                __html: [
                  'window.dataLayer=window.dataLayer||[];',
                  'function gtag(){window.dataLayer.push(arguments);}',
                  "gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied',region:['AT','BE','BG','HR','CY','CZ','DK','EE','FI','FR','DE','GR','HU','IS','IE','IT','LV','LI','LT','LU','MT','NL','NO','PL','PT','RO','SK','SI','ES','SE','GB','CH'],wait_for_update:500});",
                ].join(''),
              }}
            />
            {/* React 19 hoists <script async src> ahead of inline <script> in <head>;
                defer preserves strict Consent Mode v2 default-before-loader order without blocking parsing. */}
            <script
              defer
              src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${siteConfig.adsenseClientId}`}
              crossOrigin="anonymous"
            />
          </>
        )}
      </head>
      <body className="scanlines flex min-h-screen flex-col antialiased">
        {/* Mark JS as available BEFORE first paint so the scroll-reveal hidden
            state only applies for JS-capable browsers (no FOUC; no-JS/crawlers
            always see visible content). */}
        <script
          dangerouslySetInnerHTML={{
            __html: "document.documentElement.classList.add('has-js')",
          }}
        />
        {/* Synthwave background — decorative, fixed, behind all content. */}
        <div aria-hidden="true" className="synthwave-bg" />
        <SiteHeader />
        {/* 전 페이지 조회·체류 비콘. 게임 페이지는 RecordPlay가 'view'를 따로 보내므로
            여기서는 'pageview'로 분리 기록한다(기존 'view' 집계 정의 보존). */}
        <RecordPageView />
        <div className="flex-1">{children}</div>
        <SiteFooter />
      </body>
    </html>
  )
}
