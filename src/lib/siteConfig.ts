export const siteConfig = {
  name: 'Quick MiniGames', // 브랜드명
  url: 'https://quickminigames.site', // 커스텀 도메인
  description:
    'Hand-coded free browser games — original daily puzzles, quick arcade games, and classics. Instant play: no downloads, no sign-up, no third-party trackers.',
  // 발급된 AdSense 퍼블리셔 ID. 사이트 소유권 확인용 메타 태그(layout.tsx)와
  // public/ads.txt가 이 값을 쓰므로 승인 전에도 채워져 있어야 한다.
  adsenseClientId: 'ca-pub-9363381710674627',
  // 광고 게재 스위치. 승인 전에는 false 유지(재심사 신청 금지). 슬롯 ID는 components/ads/adSlots.ts(AD_SLOTS) —
  // 홈 2곳(home-about·home-footer)은 실제 단위 연결됨(11-20), 게임 페이지(game-incontent)는 단위 미생성이라 켜도 안 그림.
  // EU 트래픽엔 인증 CMP도 필요.
  adsenseEnabled: false,
  // AdSense 콘솔이 코드 스니펫 검증을 요구할 때만 true(슬롯 노출 없이 로더만 주입). 메타 태그 단독 인증 시 false 유지.
  adsenseVerificationScript: false,
  // 후원(선택) — Ko-fi 페이지. 위젯 스크립트가 아니라 단순 외부 링크로만 연결(외부 JS·추적기
  // 금지 원칙 유지). 비우면 후원 링크가 안 뜬다.
  kofiUrl: 'https://ko-fi.com/piousangel',
  // 편집 콘텐츠(/guides) 바이라인·Article JSON-LD 저자. About 페이지와 같은 필명.
  author: 'Pious Angel',
  // 공식 연락 이메일(/contact · /licensing 브리프 mailto).
  contactEmail: 'hello@quickminigames.site',
  // AdSense 심사 기간 스위치(low-value-content 대응). true면 얇은 목록/허브 페이지
  // (/category/*, /collection/*, /collections, /leaderboards, /unblocked)에 robots noindex(follow 유지)를
  // 걸고 sitemap.xml에서 뺀다. 페이지 자체와 내부 링크는 그대로 둔다.
  // ⚠️ AdSense 승인 후 false로 되돌릴 것 — 이 한 줄만 바꾸면 noindex·sitemap이 함께 복구된다.
  thinPagesNoindex: true,
}

/**
 * 얇은 목록/허브 페이지용 robots 메타. thinPagesNoindex가 꺼지면 undefined(= 기본 index,follow).
 * 대상 페이지의 metadata에 `robots: thinPageRobots` 로 붙인다.
 */
export const thinPageRobots = siteConfig.thinPagesNoindex
  ? { index: false, follow: true }
  : undefined

