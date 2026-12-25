import { siteConfig } from '@/lib/siteConfig'
import {
  CATALOG_TITLES,
  normalizeLicensingGameSlug,
  resolveLicensableTitle,
  type CatalogTitle,
} from '@/lib/licensing/catalog'

/**
 * 화이트라벨 컨테이너 시뮬레이터 순수 프리셋·postMessage 검증·임베드 스니펫 생성기.
 *
 * 브라우저 저장소나 외부 네트워크 호출 없이 순수 메모리 데이터로만 동작한다.
 */

export type ViewportPresetId = 'mobile' | 'tablet' | 'desktop'

export interface ViewportPreset {
  id: ViewportPresetId
  label: string
  ratioLabel: string
  sizeHint: string
  maxWidthPx: number | null
  stageHeightPx: number
  iframeWidthAttr: string
  iframeHeightAttr: string
}

export const VIEWPORT_PRESETS: ViewportPreset[] = [
  {
    id: 'mobile',
    label: 'Mobile',
    ratioLabel: '9:16',
    sizeHint: '390px',
    maxWidthPx: 390,
    stageHeightPx: 540,
    iframeWidthAttr: '390',
    iframeHeightAttr: '693',
  },
  {
    id: 'tablet',
    label: 'Tablet',
    ratioLabel: '4:3',
    sizeHint: '768px',
    maxWidthPx: 768,
    stageHeightPx: 500,
    iframeWidthAttr: '768',
    iframeHeightAttr: '576',
  },
  {
    id: 'desktop',
    label: 'Desktop',
    ratioLabel: '16:9',
    sizeHint: '100%',
    maxWidthPx: null,
    stageHeightPx: 520,
    iframeWidthAttr: '100%',
    iframeHeightAttr: '540',
  },
]

export type WhitelabelThemeId = 'studio-clean' | 'newsroom-editorial' | 'edtech-calm' | 'dark-brand'

export interface WhitelabelThemePreset {
  id: WhitelabelThemeId
  name: string
  brandMonogram: string
  brandName: string
  brandTagline: string
  ctaLabel: string
  bezelBg: string
  bezelBorder: string
  headerBg: string
  headerText: string
  mutedText: string
  accentBg: string
  accentText: string
  stageBg: string
  badgeBg: string
  badgeText: string
  isDark: boolean
}

export const WHITELABEL_THEMES: WhitelabelThemePreset[] = [
  {
    id: 'studio-clean',
    name: 'Studio Clean',
    brandMonogram: 'AC',
    brandName: 'ACME STUDIO',
    brandTagline: 'Branded Instant Arcade',
    ctaLabel: 'Claim 15% Partner Perk',
    bezelBg: '#fffdf8',
    bezelBorder: '#2a241f',
    headerBg: '#f6efe0',
    headerText: '#231d17',
    mutedText: '#5e5347',
    accentBg: '#f6c945',
    accentText: '#1e1914',
    stageBg: '#f2eadb',
    badgeBg: '#fff6d6',
    badgeText: '#2b2217',
    isDark: false,
  },
  {
    id: 'newsroom-editorial',
    name: 'Newsroom Editorial',
    brandMonogram: 'DB',
    brandName: 'THE DAILY BRIEF',
    brandTagline: 'Morning Puzzle Desk',
    ctaLabel: 'Subscribe to Daily Puzzles',
    bezelBg: '#faf7f0',
    bezelBorder: '#1f2937',
    headerBg: '#efe9dc',
    headerText: '#111827',
    mutedText: '#4b5563',
    accentBg: '#991b1b',
    accentText: '#ffffff',
    stageBg: '#e9e2d3',
    badgeBg: '#fee2e2',
    badgeText: '#7f1d1d',
    isDark: false,
  },
  {
    id: 'edtech-calm',
    name: 'EdTech Calm',
    brandMonogram: 'NL',
    brandName: 'NORTHSTAR LEARN',
    brandTagline: 'Classroom Focus Break',
    ctaLabel: 'Return to Lesson Module',
    bezelBg: '#f2faf8',
    bezelBorder: '#134e4a',
    headerBg: '#dff2ee',
    headerText: '#0f3d39',
    mutedText: '#2e5d58',
    accentBg: '#0f766e',
    accentText: '#ffffff',
    stageBg: '#e2f1ed',
    badgeBg: '#ccfbf1',
    badgeText: '#115e59',
    isDark: false,
  },
  {
    id: 'dark-brand',
    name: 'Dark Brand',
    brandMonogram: 'NV',
    brandName: 'NOVA APP',
    brandTagline: 'In-App Rewards Widget',
    ctaLabel: 'Unlock Member Reward',
    bezelBg: '#111827',
    bezelBorder: '#38bdf8',
    headerBg: '#1e293b',
    headerText: '#f8fafc',
    mutedText: '#cbd5e1',
    accentBg: '#38bdf8',
    accentText: '#082f49',
    stageBg: '#0f172a',
    badgeBg: '#0c4a6e',
    badgeText: '#e0f2fe',
    isDark: true,
  },
]

export const SDK_EVENT_TYPES = [
  'qg:ready',
  'qg:session_start',
  'qg:score_update',
  'qg:session_complete',
] as const

export type SdkEventType = (typeof SDK_EVENT_TYPES)[number]

export const MAX_SDK_LOG_ENTRIES = 20

export interface SdkMessagePayload {
  type: SdkEventType
  game: string
  score?: number
  durationMs?: number
  version: '1.0'
}

export interface SdkEventLogEntry {
  id: number
  type: SdkEventType
  game: string
  source: 'iframe' | 'simulator'
  score?: number
  durationMs?: number
  timestamp: string
}

const SDK_EVENT_SET = new Set<string>(SDK_EVENT_TYPES)

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function clampNonNegativeInt(value: unknown, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  if (value < 0) return 0
  return Math.min(Math.round(value), max)
}

/**
 * 엄격한 same-origin + 스키마 화이트리스트 기반 postMessage 검증.
 * 교차 출처·임의 객체·XSS 문자열·독점 차단 타이틀(trust-nothing)은 모두 null로 폐기한다.
 */
export function parseSdkPostMessage(
  rawData: unknown,
  eventOrigin: string,
  expectedOrigin: string,
  fallbackGameId?: string,
): SdkMessagePayload | null {
  if (!expectedOrigin || eventOrigin !== expectedOrigin) return null
  if (!isPlainRecord(rawData)) return null

  const rawType = rawData.type
  if (typeof rawType !== 'string' || !SDK_EVENT_SET.has(rawType)) return null

  let resolvedGame = ''
  if (typeof rawData.game === 'string') {
    const normalized = normalizeLicensingGameSlug(rawData.game)
    if (!normalized) return null
    const catalogMatch = resolveLicensableTitle(normalized)
    if (!catalogMatch) return null
    resolvedGame = catalogMatch.id
  } else if (fallbackGameId) {
    const fallbackMatch = resolveLicensableTitle(fallbackGameId)
    if (!fallbackMatch) return null
    resolvedGame = fallbackMatch.id
  } else {
    return null
  }

  const score = clampNonNegativeInt(rawData.score, 10_000_000)
  const durationMs = clampNonNegativeInt(rawData.durationMs, 86_400_000)

  const payload: SdkMessagePayload = {
    type: rawType as SdkEventType,
    game: resolvedGame,
    version: '1.0',
  }
  if (score !== undefined) payload.score = score
  if (durationMs !== undefined) payload.durationMs = durationMs

  return payload
}

export function createSimulatedSdkPayload(
  type: SdkEventType,
  gameId: string,
  score: number,
  durationMs: number,
): SdkMessagePayload {
  const safeTitle = resolveLicensableTitle(gameId) ?? CATALOG_TITLES[0]
  const base: SdkMessagePayload = {
    type,
    game: safeTitle.id,
    version: '1.0',
  }
  if (type === 'qg:score_update') {
    base.score = Math.max(0, Math.round(score))
  } else if (type === 'qg:session_complete') {
    base.score = Math.max(0, Math.round(score))
    base.durationMs = Math.max(1000, Math.round(durationMs))
  }
  return base
}

export function appendSdkLogEntry(
  prev: SdkEventLogEntry[],
  entry: SdkEventLogEntry,
): SdkEventLogEntry[] {
  return [entry, ...prev].slice(0, MAX_SDK_LOG_ENTRIES)
}

export function getViewportPreset(id: ViewportPresetId): ViewportPreset {
  return VIEWPORT_PRESETS.find((v) => v.id === id) ?? VIEWPORT_PRESETS[2]
}

export function getWhitelabelTheme(id: WhitelabelThemeId): WhitelabelThemePreset {
  return WHITELABEL_THEMES.find((t) => t.id === id) ?? WHITELABEL_THEMES[0]
}

export interface EmbedSnippetOptions {
  title: CatalogTitle
  theme: WhitelabelThemePreset
  viewport: ViewportPreset
  origin?: string
}

/**
 * 선택된 타이틀·화이트라벨 테마·뷰포트 설정을 반영한 표준 iframe + postMessage 스니펫을 생성한다.
 */
export function buildEmbedSnippet({
  title,
  theme,
  viewport,
  origin = siteConfig.url,
}: EmbedSnippetOptions): string {
  const safeTitle = resolveLicensableTitle(title.id) ?? CATALOG_TITLES[0]
  const cleanOrigin = origin.replace(/\/+$/, '')
  const embedSrc = safeTitle.demoHref
    ? `${cleanOrigin}${safeTitle.demoHref}`
    : `https://your-domain.example/games/${safeTitle.id}/index.html`
  const expectedOrigin = safeTitle.demoHref ? cleanOrigin : 'https://your-domain.example'
  const maxWidthRule = viewport.maxWidthPx ? `max-width:${viewport.maxWidthPx}px;` : 'width:100%;'

  return [
    `<!-- ${safeTitle.name} · ${theme.name} (${viewport.label} ${viewport.ratioLabel}) -->`,
    `<div style="${maxWidthRule}margin:0 auto;border:2px solid ${theme.bezelBorder};border-radius:16px;overflow:hidden;background:${theme.bezelBg};">`,
    `  <iframe`,
    `    id="qg-frame-${safeTitle.id}"`,
    `    src="${embedSrc}"`,
    `    title="${safeTitle.name} HTML5 Game"`,
    `    width="${viewport.iframeWidthAttr}"`,
    `    height="${viewport.iframeHeightAttr}"`,
    `    loading="lazy"`,
    `    sandbox="allow-scripts allow-same-origin"`,
    `    style="display:block;width:100%;border:0;background:${theme.stageBg};"`,
    `  ></iframe>`,
    `</div>`,
    `<script>`,
    `  window.addEventListener("message", function (event) {`,
    `    if (event.origin !== "${expectedOrigin}") return;`,
    `    var data = event.data;`,
    `    if (!data || typeof data !== "object") return;`,
    `    switch (data.type) {`,
    `      case "qg:ready":`,
    `      case "qg:session_start":`,
    `      case "qg:score_update":`,
    `      case "qg:session_complete":`,
    `        console.info("[QuickMiniGames SDK]", data.type, data);`,
    `        break;`,
    `    }`,
    `  });`,
    `</script>`,
  ].join('\n')
}
