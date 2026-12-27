import { siteConfig } from '@/lib/siteConfig'

/**
 * B2B HTML5 라이선싱·화이트라벨·직접 스폰서 카탈로그 및 브리프 생성 순수 데이터·유틸.
 *
 * 독점 보호 경계: 비독점 자체 자산(허브 오리지널 5종 + 단독 초경량 번들 2종)만 수록한다.
 * 외부 독점 제출 대상 타이틀은 이 카탈로그에 절대 포함하지 않는다.
 */

export type LicenseTierId = 'embed' | 'whitelabel' | 'custom' | 'sponsor'

export type TimelineId = 'asap' | 'month' | 'flexible'

export interface TitleTechSpec {
  bundleFootprint: string
  cspOffline: string
  languages: string
  performanceA11y: string
  leadTime: string
}

export interface CatalogTitle {
  id: string
  name: string
  format: 'Live Hub Demo' | 'Standalone ZIP Bundle' | 'Live Demo & Portal ZIP'
  genre: string
  sessionLength: string
  controls: string
  bundleNote: string
  embedHighlight: string
  /** 허브 라이브 데모 경로(단독 ZIP 번들은 undefined) */
  demoHref?: string
  /** 브리프 빌더 칩 라벨(미지정 시 format 기준 자동 생성) */
  briefLabel?: string
  /** 브리프 본문/제목용 표기(미지정 시 name) */
  briefName?: string
  flower: string
  wash: string
  techSpec: TitleTechSpec
}

export interface BuyerVertical {
  id: string
  vertical: string
  recommendedPack: string
  summary: string
  highlights: string
  flower: string
}

export interface LicenseTier {
  id: LicenseTierId
  name: string
  shortLabel: string
  price: string
  minPrice: number
  maxPrice?: number
  unit: string
  badge?: string
  audience: string
  summary: string
  deliverables: string[]
  contractNote: string
  flower: string
}

export interface SponsorSlotOption {
  id: string
  label: string
}

export const PROOF_BADGES = [
  {
    label: 'Zero External Requests',
    detail: 'No third-party CDNs, web-font calls, or telemetry beacons',
  },
  {
    label: 'Sub-64 KiB Portal ZIPs',
    detail: '6-title commercial pack (16.9–57.3 KB, 162.2 KB total) · 97.4 KB Sandlab Blitz build',
  },
  {
    label: 'Mobile 390px + Desktop Ready',
    detail: 'Verified CLS 0.0000 (390×844 mobile) · 60fps+ through 1366×768+ desktop',
  },
  {
    label: 'Zero Ads / Zero Trackers',
    detail: 'No ad SDKs, no tracking cookies, reduced-motion safe',
  },
] as const

export const BUYER_VERTICALS: BuyerVertical[] = [
  {
    id: 'newsletters-editorial',
    vertical: 'Newsletters & Editorial',
    recommendedPack: 'Daily Precision Trilogy',
    summary:
      'Drive daily return habits with 90-second muted precision rounds, 9:16 spoiler-free share cards, and zero layout shift.',
    highlights: '90s muted play · 9:16 spoiler-free share card · CLS 0.0000',
    flower: 'var(--garden-lavender)',
  },
  {
    id: 'portals-telecoms',
    vertical: 'HTML5 Portals & Telecoms',
    recommendedPack: '6-Title Commercial Pack',
    summary:
      'Drop-in sub-64 KiB portal ZIPs pre-wired with QuickGamesBridge v1.1.0 (6/6 hooks) and 48-hour delivery.',
    highlights: '<64 KiB ZIPs · QuickGamesBridge v1.1.0 (6/6 hooks) · 48h delivery',
    flower: 'var(--garden-sunflower)',
  },
  {
    id: 'edtech-chromebooks',
    vertical: 'EdTech & School Chromebooks',
    recommendedPack: 'Zero-Tracker Guarantee',
    summary:
      'Safe for school networks and strict compliance reviews with zero external requests, zero cookies/PII, and offline CSP parity.',
    highlights: '0 external requests · 0 cookies/PII · strict CSP & offline-ready',
    flower: 'var(--garden-clover)',
  },
  {
    id: 'brands-webviews',
    vertical: 'Brand Campaigns & WebViews',
    recommendedPack: 'Whitelabel Reskin',
    summary:
      'Ship branded interactive promos in 1–2 weeks with EN/KO/JA copy and verified 60fps play in WKWebView and Android WebView.',
    highlights: '1–2 week delivery · EN/KO/JA localization · WKWebView/Android 60fps',
    flower: 'var(--garden-apricot)',
  },
]

export const CATALOG_TITLES: CatalogTitle[] = [
  {
    id: 'halve-it',
    name: 'HALVE IT',
    format: 'Live Demo & Portal ZIP',
    genre: 'Daily 50/50 Precision Geometry Slice',
    sessionLength: '1–2 min',
    controls: 'Draw one straight slice (touch/mouse)',
    bundleNote: 'Verified 23.2 KB portal ZIP (22.64 KiB · QuickGamesBridge v1.1.0, 6/6 hooks) · 0 external calls',
    embedHighlight:
      'Draw one clean cut to split irregular silhouettes into an exact 50/50 area balance — fast daily precision loop built for portals and editorial newsletters.',
    demoHref: '/halve-it',
    briefLabel: 'HALVE IT (23.2 KB ZIP)',
    briefName: 'HALVE IT (23.2 KB Portal ZIP)',
    flower: 'var(--garden-lavender)',
    wash: '#f1eafd',
    techSpec: {
      bundleFootprint: '23.2 KB portal ZIP (22.64 KiB · QuickGamesBridge v1.1.0, 6/6 hooks)',
      cspOffline: '0 external CDN · 0 trackers · strict CSP & offline-ready',
      languages: 'EN built-in · KO / JA reskin-ready',
      performanceA11y: '60fps · CLS 0.0000 · Touch ≥44px · WCAG keyboard',
      leadTime: '48h embed · 1–2 wk whitelabel',
    },
  },
  {
    id: 'packforge',
    name: 'PACKFORGE',
    format: 'Standalone ZIP Bundle',
    genre: 'Backpack Synergy Merge Autobattler',
    sessionLength: '4–7 min',
    controls: 'Tap or drag grid placement',
    bundleNote:
      'Verified 57.3 KB portal ZIP (55.94 KiB · QuickGamesBridge v1.1.0, 6/6 hooks) · 52.4 KB standalone build · 0 external requests',
    embedHighlight:
      'Arrange weapons, relics, and adjacency buffs inside a compact inventory grid before each wave resolves. Ships with QuickGamesBridge v1.1.0 (6/6 portal hooks), built-in EN/KO toggle, daily seed support, and an offline SVG build proof card.',
    flower: 'var(--garden-apricot)',
    wash: '#ffeedd',
    techSpec: {
      bundleFootprint: '57.3 KB portal ZIP (QuickGamesBridge v1.1.0, 6/6 hooks) · 52.4 KB standalone build',
      cspOffline: '0 external CDN · 0 trackers · strict CSP & offline-ready',
      languages: 'EN / KO built-in · JA reskin-ready',
      performanceA11y: '60fps · Touch ≥44px · WCAG keyboard',
      leadTime: '48h embed · 1–2 wk whitelabel',
    },
  },
  {
    id: 'true-hue',
    name: 'TRUE HUE',
    format: 'Live Demo & Portal ZIP',
    genre: 'Daily 5-Round Perceptual OKLab Color Lab',
    sessionLength: '1–2 min',
    controls: 'Touch sliders, mouse, or keyboard',
    bundleNote: 'Verified 21.5 KB portal ZIP (21.04 KiB · QuickGamesBridge v1.1.0, 6/6 hooks) · 0 external calls',
    embedHighlight:
      'Tune lightness, chroma, and hue in perceptual OKLab space across five daily rounds — zero dependencies and instant visual delight for design-savvy audiences.',
    demoHref: '/true-hue',
    briefLabel: 'TRUE HUE (21.5 KB ZIP)',
    briefName: 'TRUE HUE (21.5 KB Portal ZIP)',
    flower: 'var(--garden-sunflower)',
    wash: '#fff5d6',
    techSpec: {
      bundleFootprint: '21.5 KB portal ZIP (21.04 KiB · QuickGamesBridge v1.1.0, 6/6 hooks)',
      cspOffline: '0 external CDN · 0 trackers · strict CSP & offline-ready',
      languages: 'EN built-in · KO / JA reskin-ready',
      performanceA11y: '60fps · CLS 0.0000 · Touch ≥44px · WCAG keyboard',
      leadTime: '48h embed · 1–2 wk whitelabel',
    },
  },
  {
    id: 'dead-level',
    name: 'DEAD LEVEL',
    format: 'Live Demo & Portal ZIP',
    genre: 'Daily 5-Round Equilibrium Precision Lab',
    sessionLength: '1–2 min',
    controls: 'Tap/drag balance beam or arrow keys',
    bundleNote: 'Verified 24.8 KB portal ZIP (24.22 KiB · QuickGamesBridge v1.1.0, 6/6 hooks) · 0 external calls',
    embedHighlight:
      'Nudge tilted beams back to dead-zero equilibrium across five brisk daily rounds with crisp tactile feedback and full offline compatibility.',
    demoHref: '/dead-level',
    briefLabel: 'DEAD LEVEL (24.8 KB ZIP)',
    briefName: 'DEAD LEVEL (24.8 KB Portal ZIP)',
    flower: 'var(--garden-clover)',
    wash: '#eef7e6',
    techSpec: {
      bundleFootprint: '24.8 KB portal ZIP (24.22 KiB · QuickGamesBridge v1.1.0, 6/6 hooks)',
      cspOffline: '0 external CDN · 0 trackers · strict CSP & offline-ready',
      languages: 'EN built-in · KO / JA reskin-ready',
      performanceA11y: '60fps · CLS 0.0000 · Touch ≥44px · WCAG keyboard',
      leadTime: '48h embed · 1–2 wk whitelabel',
    },
  },
  {
    id: 'sunflower-drop',
    name: 'Sunflower Drop',
    format: 'Live Hub Demo',
    genre: 'Physics Tower Puzzle',
    sessionLength: '1–3 min',
    controls: 'Tap, drag-to-aim, or keyboard',
    bundleNote: 'Verified 16.9 KB portal ZIP (16.51 KiB · 9-tier cozy garden drop & merge · QuickGamesBridge v1.1.0, 6/6 hooks)',
    embedHighlight:
      'Play the live garden physics demo in-browser, or license our verified 16.9 KB (16.51 KiB) 9-tier cozy garden drop & merge puzzle portal ZIP with QuickGamesBridge v1.1.0 (6/6 hooks), 60fps canvas play, and zero external requests.',
    demoHref: '/sunflower-drop',
    flower: 'var(--garden-sunflower)',
    wash: '#fff5d6',
    techSpec: {
      bundleFootprint: '16.9 KB portal ZIP (16.51 KiB · QuickGamesBridge v1.1.0, 6/6 hooks) · Custom standalone build (zero external CDN)',
      cspOffline: '0 external CDN · 0 trackers · strict CSP & offline-ready',
      languages: 'EN built-in · KO / JA reskin-ready',
      performanceA11y: '60fps · Touch ≥44px · WCAG keyboard',
      leadTime: '48h embed · 1–2 wk whitelabel',
    },
  },
  {
    id: 'fence-garden',
    name: 'Fence Garden',
    format: 'Live Hub Demo',
    genre: 'Turn-Based Spatial Puzzle',
    sessionLength: '2–4 min',
    controls: 'Tap, click, or arrow keys',
    bundleNote: 'Pure deterministic engine · 12 handcrafted gardens',
    embedHighlight:
      'Hop across a 5x5 plot and place one fence per turn to enclose every flower while locking burrs out. Readable without sound and naturally suited to daily-puzzle newsletters or editorial sites.',
    demoHref: '/fence-garden',
    flower: 'var(--garden-lavender)',
    wash: '#f1eafd',
    techSpec: {
      bundleFootprint: 'Custom standalone build (zero external CDN)',
      cspOffline: '0 external CDN · 0 trackers · strict CSP & offline-ready',
      languages: 'EN built-in · KO / JA reskin-ready',
      performanceA11y: '60fps · Touch ≥44px · WCAG keyboard',
      leadTime: '48h embed · 1–2 wk whitelabel',
    },
  },
  {
    id: 'plop-landing',
    name: 'Plop Landing',
    format: 'Live Hub Demo',
    genre: 'One-Tap Hold-Charge Sunset Sky Arcade',
    sessionLength: '1–2 min',
    controls: 'Press & hold or Spacebar',
    bundleNote: 'Verified 18.5 KB portal ZIP (18.06 KiB · QuickGamesBridge v1.1.0, 6/6 hooks) · dynamic wind arcs',
    embedHighlight:
      'Charge a jump, read the wind banner, and stick the landing before the cloud island sinks. Ships as a verified 18.5 KB portal-adapted ZIP with single-input accessibility ideal for event kiosks, mobile promos, and short retention loops.',
    demoHref: '/plop-landing',
    flower: 'var(--garden-apricot)',
    wash: '#ffeedd',
    techSpec: {
      bundleFootprint: '18.5 KB portal ZIP (QuickGamesBridge v1.1.0, 6/6 hooks) · Custom standalone build (zero external CDN)',
      cspOffline: '0 external CDN · 0 trackers · strict CSP & offline-ready',
      languages: 'EN built-in · KO / JA reskin-ready',
      performanceA11y: '60fps · Touch ≥44px · WCAG keyboard',
      leadTime: '48h embed · 1–2 wk whitelabel',
    },
  },
  {
    id: 'slime-slide',
    name: 'Slime Slide',
    format: 'Live Hub Demo',
    genre: 'Single-Stroke Path Puzzle',
    sessionLength: '2–3 min',
    controls: 'Draw one continuous line (touch/mouse)',
    bundleNote: '6 structured stages · effortless thumb play',
    embedHighlight:
      'Sketch a single smooth route to collect stars and steer clear of hazards on the way to the golden flower. One-finger drawing feels native inside iOS and Android in-app webviews.',
    demoHref: '/slime-slide',
    flower: 'var(--garden-clover)',
    wash: '#eef7e6',
    techSpec: {
      bundleFootprint: 'Custom standalone build (zero external CDN)',
      cspOffline: '0 external CDN · 0 trackers · strict CSP & offline-ready',
      languages: 'EN built-in · KO / JA reskin-ready',
      performanceA11y: '60fps · Touch ≥44px · WCAG keyboard',
      leadTime: '48h embed · 1–2 wk whitelabel',
    },
  },
  {
    id: 'moss-isle',
    name: 'Moss Isle',
    format: 'Live Hub Demo',
    genre: 'Orbit Merge Puzzle',
    sessionLength: '3–5 min',
    controls: 'Tap or click to drop from orbit ring',
    bundleNote: 'Deterministic 30-piece daily deck · chain merges',
    embedHighlight:
      'Drop matching garden pieces onto a mossy island to chain them into higher stages before space runs out. Shared daily piece order drives friendly leaderboard and newsletter competition.',
    demoHref: '/moss-isle',
    flower: 'var(--garden-lavender)',
    wash: '#f1eafd',
    techSpec: {
      bundleFootprint: 'Custom standalone build (zero external CDN)',
      cspOffline: '0 external CDN · 0 trackers · strict CSP & offline-ready',
      languages: 'EN built-in · KO / JA reskin-ready',
      performanceA11y: '60fps · Touch ≥44px · WCAG keyboard',
      leadTime: '48h embed · 1–2 wk whitelabel',
    },
  },
  {
    id: 'sandlab-blitz',
    name: 'Sandlab Blitz',
    format: 'Standalone ZIP Bundle',
    genre: 'Chain-Reaction Physics Arcade',
    sessionLength: '2–4 min',
    controls: 'Touch or mouse aim and trigger',
    bundleNote: 'Verified 97.4 KB ZIP · 0 external requests',
    embedHighlight:
      'Trigger cascading granular physics reactions under a brisk round timer. Built for zero-latency cold starts inside embedded webviews, museum screens, and strict corporate firewalls.',
    flower: 'var(--garden-sunflower)',
    wash: '#fff5d6',
    techSpec: {
      bundleFootprint: '97.4 KB verified standalone ZIP',
      cspOffline: '0 external CDN · 0 trackers · strict CSP & offline-ready',
      languages: 'EN built-in · KO / JA reskin-ready',
      performanceA11y: '60fps · Touch ≥44px · WCAG keyboard',
      leadTime: '48h embed · 1–2 wk whitelabel',
    },
  },
]

export const LICENSE_TIERS: LicenseTier[] = [
  {
    id: 'embed',
    name: 'Non-Exclusive Embed License',
    shortLabel: 'Embed License ($500–$900)',
    price: '$500–$900',
    minPrice: 500,
    maxPrice: 900,
    unit: 'per game',
    audience: 'HTML5 game portals, education platforms, newsletters, and corporate intranets',
    summary:
      'Host a verified, self-contained HTML5 build on your own domain with zero third-party network calls, zero ads, and predictable instant loading.',
    deliverables: [
      'Self-hosted static ZIP bundle (sub-100KB standalone builds or cleanly extracted hub title)',
      'Non-exclusive deployment rights for 1 production domain (annual or perpetual option)',
      'Zero external requests, zero third-party cookies, and zero ad SDK dependencies',
      'Responsive 390px mobile touch through desktop layout with prefers-reduced-motion support',
      'Concise integration README covering iframe sandboxing and CSP headers',
    ],
    contractNote: 'Non-exclusive · compiled production bundle · typical delivery 48 hours',
    flower: 'var(--garden-clover)',
  },
  {
    id: 'whitelabel',
    name: 'Branded Whitelabel Reskin',
    shortLabel: 'Whitelabel Reskin ($1,500–$2,500)',
    price: '$1,500–$2,500',
    minPrice: 1500,
    maxPrice: 2500,
    unit: 'per campaign',
    badge: 'Popular for Campaigns',
    audience: 'Startups, marketing teams, product launches, and in-app retention widgets',
    summary:
      'Turn a proven game mechanic into a branded interactive experience with your visual identity, end-screen call to action, and shareable social card.',
    deliverables: [
      'Everything in the Non-Exclusive Embed License, delivered ready for self-hosting',
      'Custom logo placement, brand color palette, and art/icon reskin for game elements',
      'Branded end-of-round CTA button and 9:16 shareable result card frame',
      'Localization support for English, Korean, and Japanese (EN / KO / JA) copy',
      'Private staging preview URL for stakeholder review before final ZIP handoff',
    ],
    contractNote: 'Campaign or domain-scoped license · typical delivery 1–2 weeks',
    flower: 'var(--garden-sunflower)',
  },
  {
    id: 'custom',
    name: 'Custom Interactive + API Hook',
    shortLabel: 'Custom + API Hook ($3,000+)',
    price: '$3,000+',
    minPrice: 3000,
    unit: 'per project',
    audience: 'EdTech products, media publishers, and B2B SaaS loyalty or promo programs',
    summary:
      'Commission tailored rules, bespoke level packs, and a clean host-page event bridge for scores, completion states, or coupon unlock flows.',
    deliverables: [
      'Custom rules tuning, branded stage progression, or bespoke mini-game design',
      'Typed window.postMessage bridge for score, round-end, and reward callback hooks',
      'Verification inside iOS/Android in-app webviews and strict Content-Security-Policy setups',
      'Cross-browser QA summary covering 390x844 mobile and 1366x768+ desktop viewports',
      'Direct communication with the studio engineer who wrote the engine',
    ],
    contractNote: '50% deposit / 50% on final delivery · typical timeline 2–4 weeks',
    flower: 'var(--garden-lavender)',
  },
]

export const SPONSOR_SLOT_OPTIONS: SponsorSlotOption[] = [
  { id: 'site-card', label: 'Static Site-Wide Sponsor Card' },
  { id: 'guides-slot', label: 'Strategy Guides Section Sponsor' },
  { id: 'multi-week', label: 'Multi-Week Launch Bundle' },
]

export const TIMELINES: { id: TimelineId; label: string }[] = [
  { id: 'asap', label: 'ASAP (48h–1 week)' },
  { id: 'month', label: '2–4 weeks' },
  { id: 'flexible', label: 'Next quarter / flexible' },
]

export interface SpecComparisonRow {
  metric: string
  ours: string
  typical: string
}

export interface PrivateEvalTitle {
  id: string
  name: string
  genre: string
  zipSizeKb: string
  zipSizeKib: string
  zipBytes: number
  bridgeNote: string
  highlight: string
  flower: string
  wash: string
  /** Optional live playable hub demo route */
  demoHref?: string
}

/**
 * 6종 비독점 상업 포털 포트폴리오(합계 162.2 KB / 158.42 KiB, 전 타이틀 <64 KiB, QuickGamesBridge v1.1.0 6/6 hooks) 중
 * 프라이빗 평가 ZIP으로 제공되는 Daily Precision Trilogy 3종.
 */
export const PRIVATE_EVAL_TRILOGY: PrivateEvalTitle[] = [
  {
    id: 'halve-it',
    name: 'HALVE IT',
    genre: 'Daily 50/50 Precision Geometry Slice',
    zipSizeKb: '23.2 KB',
    zipSizeKib: '22.64 KiB',
    zipBytes: 23184,
    bridgeNote: 'QuickGamesBridge v1.1.0 · 6/6 hooks · >=60 FPS · 0 external calls',
    highlight:
      'Draw one clean cut to split irregular silhouettes into an exact 50/50 area balance — fast daily precision loop built for portals and editorial newsletters.',
    flower: 'var(--garden-lavender)',
    wash: '#f1eafd',
    demoHref: '/halve-it',
  },
  {
    id: 'true-hue',
    name: 'TRUE HUE',
    genre: 'Daily 5-Round Perceptual OKLab Color Lab',
    zipSizeKb: '21.5 KB',
    zipSizeKib: '21.04 KiB',
    zipBytes: 21543,
    bridgeNote: 'QuickGamesBridge v1.1.0 · 6/6 hooks · >=60 FPS · 0 external calls',
    highlight:
      'Tune lightness, chroma, and hue in perceptual OKLab space across five daily rounds — zero dependencies and instant visual delight for design-savvy audiences.',
    flower: 'var(--garden-sunflower)',
    wash: '#fff5d6',
    demoHref: '/true-hue',
  },
  {
    id: 'dead-level',
    name: 'DEAD LEVEL',
    genre: 'Daily 5-Round Equilibrium Precision Lab',
    zipSizeKb: '24.8 KB',
    zipSizeKib: '24.22 KiB',
    zipBytes: 24804,
    bridgeNote: 'QuickGamesBridge v1.1.0 · 6/6 hooks · >=60 FPS · 0 external calls',
    highlight:
      'Nudge tilted beams back to dead-zero equilibrium across five brisk daily rounds with crisp tactile feedback and full offline compatibility.',
    flower: 'var(--garden-clover)',
    wash: '#eef7e6',
    demoHref: '/dead-level',
  },
]

export const PORTAL_PORTFOLIO_SUMMARY = {
  totalTitles: 6,
  combinedZipKb: '162.2 KB',
  combinedZipKib: '158.42 KiB',
  combinedZipBytes: 162218,
  bridgeVersion: 'QuickGamesBridge v1.1.0',
  hooksSummary: '6/6 hooks',
} as const

export const BRIEF_EXTRA_TITLE_OPTIONS: { id: string; label: string; briefName: string }[] = [
  {
    id: 'daily-precision-trilogy',
    label: 'Daily Precision Trilogy (3 ZIPs)',
    briefName: 'Daily Precision Trilogy (HALVE IT, TRUE HUE, DEAD LEVEL)',
  },
  {
    id: 'commercial-6-pack',
    label: 'Full 6-Title Commercial Pack',
    briefName: 'Full 6-Title Commercial Pack (162.2 KB combined ZIPs)',
  },
]

const BRIEF_EXTRA_TITLE_MAP = new Map(BRIEF_EXTRA_TITLE_OPTIONS.map((item) => [item.id, item]))

export function isBriefExtraTitleId(id: string): boolean {
  return BRIEF_EXTRA_TITLE_MAP.has(id)
}

export const SPEC_COMPARISON: SpecComparisonRow[] = [
  {
    metric: 'Standalone & Portal ZIP Size',
    ours: '16.9 KB – 57.3 KB verified 6-title portal ZIPs (162.2 KB combined; <64 KiB each) · 97.4 KB Sandlab Blitz build',
    typical: '3 MB – 25 MB+ engine runtimes and unoptimized media',
  },
  {
    metric: 'External Network Requests',
    ours: '0 external calls — runs fully offline and behind strict firewalls',
    typical: '10 – 40+ calls to external CDNs, font hosts, and telemetry',
  },
  {
    metric: 'Ads & Behavioral Trackers',
    ours: 'Zero ads, zero tracking cookies, zero third-party ad SDKs',
    typical: 'Bundled ad networks and consent-banner dependencies',
  },
  {
    metric: 'Mobile & In-App WebViews',
    ours: 'Verified 390x844 touch to 1366x768+ desktop at 60fps+',
    typical: 'Desktop-first canvases that clip or stall in mobile webviews',
  },
  {
    metric: 'Accessibility & Motion',
    ours: 'Keyboard + touch parity, 44px+ hit targets, prefers-reduced-motion',
    typical: 'Mouse-only controls and unthrottled motion effects',
  },
  {
    metric: 'Engineering Support',
    ours: 'Direct inbox with the single developer who wrote the code',
    typical: 'Multi-layer brokers and slow third-party ticket queues',
  },
]

export const LICENSING_FAQ: { q: string; a: string }[] = [
  {
    q: 'What rights are included in a non-exclusive license?',
    a: 'A non-exclusive license grants your organization the right to self-host and embed the compiled HTML5 game build on the agreed domain or app surface, without ads or external calls. The studio retains underlying IP and may license the core mechanic to other non-competing partners. Source code ownership or category exclusivity can be quoted separately under a Custom project.',
  },
  {
    q: 'Do the games run offline and inside iOS or Android in-app webviews?',
    a: 'Yes. Because our standalone bundles make zero external network requests and require no third-party SDKs, they boot cleanly inside WKWebView, Android WebView, Electron, corporate intranets, and strict Content-Security-Policy environments. Every build is tested across 390x844 mobile viewports and desktop browsers at 60fps+.',
  },
  {
    q: 'How fast can you deliver an embed ZIP or a branded reskin?',
    a: 'Tier 1 Non-Exclusive Embed packages for existing catalog titles typically ship within 48 hours of agreement and payment. Tier 2 Branded Whitelabel Reskins take 1 to 2 weeks including a staging review round. Tier 3 Custom Interactive projects with API hooks typically take 2 to 4 weeks depending on stage count and QA requirements.',
  },
  {
    q: 'How do contracts, invoicing, and payment work?',
    a: 'After you send a brief, you receive a concise one-page scope and license summary with fixed pricing and delivery dates. Invoices are settled in USD via bank transfer or Merchant-of-Record invoice checkout for global VAT/GST compliance. Tier 1 embeds are billed upfront; Tier 2 and Tier 3 projects are billed 50% at kickoff and 50% upon delivery.',
  },
  {
    q: 'Are your licensed games GDPR-friendly and safe for schools or enterprise intranets?',
    a: 'Yes. Licensed builds ship with zero third-party analytics, zero behavioral cookies, zero ad pixels, and zero outbound beacons. Any optional on-device preference or high score stays strictly on the user device unless you explicitly request a host-page postMessage callback under Tier 3.',
  },
  {
    q: 'Can we connect game scores or completion events to our own backend or coupon flow?',
    a: 'Yes. Under Tier 3 (Custom Interactive + API Hook), we wire a lightweight, documented window.postMessage interface so your parent page receives structured round-start, score, and completion events without adding external scripts to the game bundle.',
  },
  {
    q: 'Can we get a W-8BEN, security/CSP checklist, and sample 1-page license before PO approval?',
    a: 'Yes. Send your target game(s) and domain and we reply within one business day with a one-page written scope, sample non-exclusive license agreement, Zero-Tracker Security & CSP checklist, and W-8BEN tax form so procurement and legal can approve your PO smoothly.',
  },
]

export const DEFAULT_BRIEF_TITLE_ID = 'halve-it'

/**
 * 외부 독점 제출 대상(예: Trust Nothing)은 어떤 변형·쿼리로 들어와도 절대 노출·수용하지 않는다.
 */
const BLOCKED_LICENSING_RE = /trust[\s_-]*nothing/i

/**
 * `/licensing` 유입 출처(`utm_source`) 화이트리스트.
 * 임의 문자열·XSS 페이로드는 모두 null로 폐기하며 브라우저 저장소를 쓰지 않는다.
 */
export const ALLOWED_LICENSING_UTM_SOURCES = ['hub_game'] as const
export type LicensingUtmSource = (typeof ALLOWED_LICENSING_UTM_SOURCES)[number]

export function parseLicensingUtmSource(raw: string | null | undefined): LicensingUtmSource | null {
  if (typeof raw !== 'string') return null
  const normalized = raw.trim().toLowerCase()
  if (normalized === 'hub_game') return 'hub_game'
  return null
}

/**
 * 카탈로그 5종 외에 허브 8대 주력 오리지널 중 B2B 카탈로그 안내 링크만 은은하게 연결하는 3종.
 * 독점 대상(trust-nothing)은 절대 포함하지 않는다.
 */
export const ADDITIONAL_FLAGSHIP_BRIDGE_SLUGS = ['garden-turf', 'sprout-sums', 'acorn-hop'] as const

const ADDITIONAL_FLAGSHIP_BRIDGE_SET = new Set<string>(ADDITIONAL_FLAGSHIP_BRIDGE_SLUGS)

/**
 * `/licensing?game=<slug>` 쿼리 파라미터를 안전하게 정규화한다.
 * 영문 소문자·숫자·하이픈만 남기고, 차단 타이틀이나 빈 값은 빈 문자열로 반환한다.
 */
export function normalizeLicensingGameSlug(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return ''
  const trimmed = raw.trim().toLowerCase()
  if (!trimmed || BLOCKED_LICENSING_RE.test(trimmed)) return ''
  const cleaned = trimmed.replace(/[^a-z0-9-]+/g, '')
  if (!cleaned || BLOCKED_LICENSING_RE.test(cleaned)) return ''
  return cleaned
}

/**
 * 정규화된 쿼리 파라미터로 라이선스 가능 카탈로그 항목을 찾는다.
 * 미지원·미등록·차단 슬러그(예: trust-nothing)는 null을 반환해 기본값으로 안전 폴백하게 한다.
 */
export function resolveLicensableTitle(raw: string | null | undefined): CatalogTitle | null {
  const slug = normalizeLicensingGameSlug(raw)
  if (!slug) return null
  return (
    CATALOG_TITLES.find(
      (item) => item.id === slug || (item.demoHref ? item.demoHref.replace(/^\//, '') === slug : false),
    ) ?? null
  )
}

/**
 * 허브 게임 페이지 중 B2B 라이선스 마이크로 브리지를 노출할 수 있는 라이브 오리지널인지 판별한다.
 */
export function isLicensableHubGame(slug: string): boolean {
  const title = resolveLicensableTitle(slug)
  return Boolean(title?.demoHref)
}

/**
 * 8대 주력 오리지널 중 카탈로그 직행 대신 카탈로그 탐색 링크를 노출하는 3종인지 판별한다.
 */
export function isAdditionalFlagshipBridgeGame(slug: string): boolean {
  const normalized = normalizeLicensingGameSlug(slug)
  if (!normalized) return false
  return ADDITIONAL_FLAGSHIP_BRIDGE_SET.has(normalized)
}

/**
 * 게임 페이지 하단 B2B 브리지를 렌더해야 하는 8대 주력 오리지널인지 판별한다.
 * Trust Nothing 등 차단·미등록 슬러그는 항상 false.
 */
export function hasGameLicensingBridge(slug: string): boolean {
  return isLicensableHubGame(slug) || isAdditionalFlagshipBridgeGame(slug)
}

/**
 * 라이선스 가능한 허브 게임 페이지에서 `/licensing?game=<slug>` 로 연결하는 기본 경로를 반환한다.
 * 미지원·차단 슬러그는 null.
 */
export function licensingHrefForGame(slug: string): string | null {
  const title = resolveLicensableTitle(slug)
  if (!title?.demoHref) return null
  return `/licensing?game=${encodeURIComponent(title.id)}`
}

/**
 * 카탈로그 5종 허브 오리지널에서 라이브 화이트라벨 샌드박스로 직행하는 경로를 반환한다.
 */
export function licensingSandboxHrefForGame(slug: string): string | null {
  const title = resolveLicensableTitle(slug)
  if (!title?.demoHref) return null
  return `/licensing?game=${encodeURIComponent(title.id)}&utm_source=hub_game#sandbox`
}

/**
 * 나머지 3종 주력 오리지널에서 화이트라벨 카탈로그 샌드박스로 연결하는 경로를 반환한다.
 */
export function licensingCatalogBridgeHref(slug: string): string | null {
  if (!isAdditionalFlagshipBridgeGame(slug)) return null
  return '/licensing?utm_source=hub_game#sandbox'
}

export interface BriefInput {
  tier: LicenseTierId
  titles: string[]
  sponsorSlot: string
  timeline: TimelineId
  company: string
  domain: string
}

export function tierLabelOf(tier: LicenseTierId): string {
  if (tier === 'sponsor') return 'Direct Sponsor ($50–$200/wk)'
  return LICENSE_TIERS.find((t) => t.id === tier)?.shortLabel ?? 'Embed License ($500–$900)'
}

export function timelineLabelOf(timeline: TimelineId): string {
  return TIMELINES.find((t) => t.id === timeline)?.label ?? '2–4 weeks'
}

export function buildLicenseBrief(input: BriefInput): { subject: string; body: string } {
  const tierLabel = tierLabelOf(input.tier)
  const timelineLabel = timelineLabelOf(input.timeline)
  const company = input.company.trim() || '[Your company or project]'
  const domain = input.domain.trim() || '[Target website, app, or newsletter]'

  if (input.tier === 'sponsor') {
    const slotLabel =
      SPONSOR_SLOT_OPTIONS.find((s) => s.id === input.sponsorSlot)?.label ?? SPONSOR_SLOT_OPTIONS[0].label
    const subject = `[Direct Sponsor] ${slotLabel} — ${company}`
    const body = [
      'Hi Pious Angel,',
      '',
      'I would like to inquire about a static, tracker-free direct sponsorship on Quick MiniGames.',
      '',
      `Package: ${tierLabel}`,
      `Preferred Slot: ${slotLabel}`,
      `Target Timing: ${timelineLabel}`,
      `Brand / Project: ${company}`,
      `Destination URL: ${domain}`,
      '',
      'Could you share upcoming weekly availability and a recent traffic snapshot?',
      '',
      'Thanks!',
    ].join('\n')
    return { subject, body }
  }

  const titleLabel = (id: string) => {
    if (id === 'recommend') return 'Recommend best fit'
    const extra = BRIEF_EXTRA_TITLE_MAP.get(id)
    if (extra) return extra.briefName
    const cat = CATALOG_TITLES.find((c) => c.id === id)
    return cat ? (cat.briefName ?? cat.name) : id
  }
  const chosenNames = input.titles.length ? input.titles.map(titleLabel) : ['Recommend best fit']

  const subject = `[HTML5 Licensing] ${tierLabel} — ${chosenNames[0]}`
  const body = [
    'Hi Pious Angel,',
    '',
    'I would like to discuss licensing an HTML5 game from Quick MiniGames.',
    '',
    `License Tier: ${tierLabel}`,
    `Interested Title(s): ${chosenNames.join(', ')}`,
    `Target Timeline: ${timelineLabel}`,
    `Company / Project: ${company}`,
    `Target Domain / Surface: ${domain}`,
    '',
    'Additional notes (reskin scope, localization, or postMessage needs):',
    '- ',
    '',
    'Thanks!',
  ].join('\n')

  return { subject, body }
}

export function buildMailtoHref(subject: string, body: string, email = siteConfig.contactEmail): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

export function buildGmailWebHref(subject: string, body: string, email = siteConfig.contactEmail): string {
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

export function buildOutlookWebHref(subject: string, body: string, email = siteConfig.contactEmail): string {
  return `https://outlook.office.com/mail/deeplink/compose?to=${encodeURIComponent(email)}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}
