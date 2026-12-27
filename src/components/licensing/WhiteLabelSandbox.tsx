'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  CATALOG_TITLES,
  DEFAULT_BRIEF_TITLE_ID,
  parseLicensingUtmSource,
  resolveLicensableTitle,
  type CatalogTitle,
} from '@/lib/licensing/catalog'
import {
  MAX_SDK_LOG_ENTRIES,
  VIEWPORT_PRESETS,
  WHITELABEL_THEMES,
  appendSdkLogEntry,
  buildEmbedSnippet,
  createSimulatedSdkPayload,
  getViewportPreset,
  getWhitelabelTheme,
  parseSdkPostMessage,
  type SdkEventLogEntry,
  type SdkEventType,
  type ViewportPresetId,
  type WhitelabelThemeId,
} from '@/lib/licensing/sandbox'
import { useLicensingSelection } from '@/components/licensing/LicensingSelectionContext'
import { siteConfig } from '@/lib/siteConfig'

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-garden-ink focus-visible:ring-offset-2 focus-visible:ring-offset-garden-paper'

const CHIP_BASE = `inline-flex min-h-11 items-center justify-center rounded-xl border-2 border-garden-ink px-3.5 py-2 text-[14px] font-semibold transition-colors ${FOCUS_RING}`

/** PACKFORGE 5x4 백팩 시너지 그리드 미니 비주얼 데이터(순수 정적 UI, 외부 에셋 0건) */
const PACKFORGE_GRID_CELLS: { label: string; kind: 'weapon' | 'relic' | 'buff' | 'empty'; bonus?: string }[] = [
  { label: 'SWD', kind: 'weapon', bonus: '+2' },
  { label: 'SWD', kind: 'weapon' },
  { label: 'GEM', kind: 'buff', bonus: 'x2' },
  { label: 'SHD', kind: 'relic' },
  { label: '', kind: 'empty' },
  { label: 'ORB', kind: 'buff', bonus: '+3' },
  { label: 'AXE', kind: 'weapon', bonus: '+4' },
  { label: 'AXE', kind: 'weapon' },
  { label: 'SHD', kind: 'relic', bonus: '+2' },
  { label: 'POT', kind: 'relic' },
  { label: '', kind: 'empty' },
  { label: 'RUN', kind: 'buff', bonus: '+1' },
  { label: 'DAG', kind: 'weapon', bonus: '+2' },
  { label: '', kind: 'empty' },
  { label: 'KEY', kind: 'relic' },
  { label: 'BOW', kind: 'weapon' },
  { label: 'BOW', kind: 'weapon', bonus: '+3' },
  { label: '', kind: 'empty' },
  { label: 'GEM', kind: 'buff' },
  { label: '', kind: 'empty' },
]

/** Sandlab Blitz 5x4 원소 반응 매트릭스 전용 데이터(PACKFORGE 셀과 완전 분리, 외부 에셋 0건) */
const SANDLAB_REACTION_CELLS: { label: string; kind: 'thermal' | 'fluid' | 'solid' | 'empty'; metric?: string }[] = [
  { label: 'STEAM', kind: 'fluid', metric: '100°C' },
  { label: 'SPARK', kind: 'thermal', metric: 'IGN' },
  { label: '', kind: 'empty' },
  { label: 'SEED', kind: 'solid', metric: 'GROW' },
  { label: 'ICE', kind: 'fluid', metric: '0°C' },
  { label: 'FIRE', kind: 'thermal', metric: '600°C' },
  { label: 'OIL', kind: 'fluid', metric: 'BURN' },
  { label: 'WATER', kind: 'fluid', metric: 'H2O' },
  { label: 'SAND', kind: 'solid', metric: 'SiO2' },
  { label: 'GLASS', kind: 'solid', metric: 'FUSE' },
  { label: 'LAVA', kind: 'thermal', metric: '950°C' },
  { label: 'ACID', kind: 'thermal', metric: 'pH 1' },
  { label: 'SAND', kind: 'solid' },
  { label: 'WATER', kind: 'fluid' },
  { label: '', kind: 'empty' },
  { label: 'STONE', kind: 'solid' },
  { label: 'ASH', kind: 'solid', metric: 'COOL' },
  { label: 'SAND', kind: 'solid' },
  { label: 'PLANT', kind: 'solid', metric: '+O2' },
  { label: 'STONE', kind: 'solid' },
]

function formatClock(): string {
  const now = new Date()
  return [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}

export interface WhiteLabelSandboxProps {
  /** 컨텍스트 없이 단독 렌더할 때 초기 게임 슬러그 */
  initialGame?: string | null
  /** 컨텍스트 없이 단독 렌더할 때 초기 utm_source */
  initialUtmSource?: string | null
}

/**
 * B2B 바이어용 인터랙티브 화이트라벨 컨테이너 시뮬레이터.
 * - 라이브 허브 오리지널 5종: same-origin 실시간 iframe 프리뷰(한 번에 1개만 마운트해 LCP/성능 보호)
 * - 단독 ZIP 번들 2종(PACKFORGE, Sandlab Blitz): 깨진 iframe 없이 인터랙티브 기술 프리뷰 카드 + SDK 시뮬레이터
 * - 뷰포트 3종(Mobile 9:16 / Tablet 4:3 / Desktop 16:9), 화이트라벨 테마 4종, postMessage SDK 콘솔, 스니펫 복사
 */
export function WhiteLabelSandbox({
  initialGame = null,
  initialUtmSource = null,
}: WhiteLabelSandboxProps = {}) {
  const shared = useLicensingSelection()
  const [localTitleId, setLocalTitleId] = useState<string>(
    () => resolveLicensableTitle(initialGame)?.id ?? DEFAULT_BRIEF_TITLE_ID,
  )

  const activeTitleId = shared ? shared.activeTitleId : localTitleId
  const activeTitle: CatalogTitle =
    resolveLicensableTitle(activeTitleId) ?? CATALOG_TITLES[0]
  const utmSource = shared ? shared.utmSource : parseLicensingUtmSource(initialUtmSource)
  const hasPrefilledGame = Boolean(shared ? shared.prefilledTitleId : resolveLicensableTitle(initialGame))

  const [viewportId, setViewportId] = useState<ViewportPresetId>('desktop')
  const [themeId, setThemeId] = useState<WhitelabelThemeId>('studio-clean')
  const [simScore, setSimScore] = useState(0)
  const [simStage, setSimStage] = useState<'ready' | 'playing' | 'complete'>('ready')
  const [sdkLog, setSdkLog] = useState<SdkEventLogEntry[]>([
    {
      id: 1,
      type: 'qg:ready',
      game: activeTitle.id,
      source: 'simulator',
      timestamp: '00:00:00',
    },
  ])
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle')
  const [embedUrlCopyState, setEmbedUrlCopyState] = useState<'idle' | 'copied' | 'error'>('idle')

  const nextLogIdRef = useRef(2)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const embedUrlTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const activeTitleIdRef = useRef(activeTitle.id)
  activeTitleIdRef.current = activeTitle.id

  const viewport = getViewportPreset(viewportId)
  const theme = getWhitelabelTheme(themeId)
  const embedSnippet = buildEmbedSnippet({ title: activeTitle, theme, viewport })
  const liveEmbedTestUrl = `${siteConfig.url}${activeTitle.demoHref ?? '/halve-it'}?embed=1`

  const pushLogEntry = useCallback(
    (
      type: SdkEventType,
      game: string,
      source: 'iframe' | 'simulator',
      extras?: { score?: number; durationMs?: number },
    ) => {
      const entry: SdkEventLogEntry = {
        id: nextLogIdRef.current++,
        type,
        game,
        source,
        timestamp: formatClock(),
      }
      if (extras?.score !== undefined) entry.score = extras.score
      if (extras?.durationMs !== undefined) entry.durationMs = extras.durationMs
      setSdkLog((prev) => appendSdkLogEntry(prev, entry))
    },
    [],
  )

  // 동일 출처(same-origin) postMessage 엄격 검증 리스너
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const expectedOrigin = typeof window !== 'undefined' ? window.location.origin : ''
      const parsed = parseSdkPostMessage(
        event.data,
        event.origin,
        expectedOrigin,
        activeTitleIdRef.current,
      )
      if (!parsed) return
      pushLogEntry(parsed.type, parsed.game, 'iframe', {
        score: parsed.score,
        durationMs: parsed.durationMs,
      })
    }
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [pushLogEntry])

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      if (embedUrlTimerRef.current) clearTimeout(embedUrlTimerRef.current)
    }
  }, [])

  // 타이틀이 바뀌면 시뮬레이터 상태를 깨끗하게 초기화
  const prevTitleRef = useRef(activeTitle.id)
  useEffect(() => {
    if (prevTitleRef.current !== activeTitle.id) {
      prevTitleRef.current = activeTitle.id
      setSimScore(0)
      setSimStage('ready')
      pushLogEntry('qg:ready', activeTitle.id, 'simulator')
    }
  }, [activeTitle.id, pushLogEntry])

  const handleSelectTitle = (id: string) => {
    const resolved = resolveLicensableTitle(id)
    if (!resolved) return
    if (shared) {
      shared.selectTitleFromSandbox(resolved.id)
    } else {
      setLocalTitleId(resolved.id)
    }
  }

  const handleSimulate = (action: 'play' | 'score' | 'complete' | 'reset') => {
    if (action === 'reset') {
      setSimScore(0)
      setSimStage('ready')
      setSdkLog([
        {
          id: nextLogIdRef.current++,
          type: 'qg:ready',
          game: activeTitle.id,
          source: 'simulator',
          timestamp: formatClock(),
        },
      ])
      return
    }

    if (action === 'play') {
      setSimScore(0)
      setSimStage('playing')
      const payload = createSimulatedSdkPayload('qg:session_start', activeTitle.id, 0, 0)
      pushLogEntry(payload.type, payload.game, 'simulator')
      return
    }

    if (action === 'score') {
      const next = simScore + 150
      setSimScore(next)
      setSimStage('playing')
      const payload = createSimulatedSdkPayload('qg:score_update', activeTitle.id, next, 0)
      pushLogEntry(payload.type, payload.game, 'simulator', { score: payload.score })
      return
    }

    const finalScore = simScore > 0 ? simScore : 450
    setSimScore(finalScore)
    setSimStage('complete')
    const payload = createSimulatedSdkPayload('qg:session_complete', activeTitle.id, finalScore, 42000)
    pushLogEntry(payload.type, payload.game, 'simulator', {
      score: payload.score,
      durationMs: payload.durationMs,
    })
  }

  const handleCopySnippet = async () => {
    setEmbedUrlCopyState('idle')
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(embedSnippet)
        setCopyState('copied')
      } else {
        setCopyState('error')
      }
    } catch {
      setCopyState('error')
    }
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    copyTimerRef.current = setTimeout(() => setCopyState('idle'), 2600)
  }

  const handleCopyEmbedUrl = async () => {
    setCopyState('idle')
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(liveEmbedTestUrl)
        setEmbedUrlCopyState('copied')
      } else {
        setEmbedUrlCopyState('error')
      }
    } catch {
      setEmbedUrlCopyState('error')
    }
    if (embedUrlTimerRef.current) clearTimeout(embedUrlTimerRef.current)
    embedUrlTimerRef.current = setTimeout(() => setEmbedUrlCopyState('idle'), 2600)
  }

  const specItems = [
    { label: 'Bundle Footprint', value: activeTitle.techSpec.bundleFootprint },
    { label: 'Offline & CSP', value: activeTitle.techSpec.cspOffline },
    { label: 'Languages', value: activeTitle.techSpec.languages },
    { label: 'Performance & A11y', value: activeTitle.techSpec.performanceA11y },
    { label: 'Delivery Lead Time', value: activeTitle.techSpec.leadTime },
  ]

  return (
    <div
      data-testid="whitelabel-sandbox"
      className="rounded-[18px] border-2 border-garden-ink bg-garden-cream p-4 shadow-[var(--garden-highlight),var(--garden-shadow-seed)] sm:p-6"
    >
      {utmSource === 'hub_game' && (
        <div
          data-testid="sandbox-utm-banner"
          className="mb-4 rounded-xl border border-garden-ink/35 bg-garden-paper px-3.5 py-2.5 text-[13px] leading-[20px] text-garden-ink-deep"
        >
          {hasPrefilledGame ? (
            <p>
              <strong className="font-semibold text-garden-ink">Arrived from a live game page:</strong>{' '}
              previewing <strong className="font-semibold text-garden-ink">{activeTitle.name}</strong> in
              the white-label sandbox below. Switch viewports, test themes, or copy the embed snippet.
            </p>
          ) : (
            <p>
              <strong className="font-semibold text-garden-ink">Arrived from Quick MiniGames:</strong>{' '}
              explore our non-exclusive white-label catalog below, test live embeds across viewports, or
              build a 10-second inquiry brief.
            </p>
          )}
        </div>
      )}

      {/* Top Controls: Title Picker */}
      <div className="space-y-4">
        <fieldset>
          <legend className="text-[12px] font-semibold uppercase tracking-[0.08em] text-garden-coral-text">
            1. Choose a Licensable Title (Synced with Brief Builder)
          </legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {CATALOG_TITLES.map((item) => {
              const active = item.id === activeTitle.id
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`sandbox-title-${item.id}`}
                  aria-pressed={active}
                  onClick={() => handleSelectTitle(item.id)}
                  className={`${CHIP_BASE} gap-2 ${
                    active
                      ? 'bg-garden-sun text-garden-ink shadow-[var(--garden-shadow-button)]'
                      : 'bg-garden-paper text-garden-ink hover:bg-garden-cream-2'
                  }`}
                >
                  <span>{item.name}</span>
                  <span className="rounded-full border border-garden-ink/30 bg-garden-cream-2 px-2 py-0.5 text-[11px] font-semibold text-garden-ink-deep">
                    {item.demoHref ? 'Live' : 'ZIP Spec'}
                  </span>
                </button>
              )
            })}
          </div>
        </fieldset>

        {/* Viewport & Theme Toggles */}
        <div className="grid gap-4 lg:grid-cols-2">
          <fieldset>
            <legend className="text-[12px] font-semibold uppercase tracking-[0.08em] text-garden-coral-text">
              2. Viewport Container Ratio
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {VIEWPORT_PRESETS.map((preset) => {
                const active = preset.id === viewport.id
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`sandbox-viewport-${preset.id}`}
                    aria-pressed={active}
                    onClick={() => setViewportId(preset.id)}
                    className={`${CHIP_BASE} gap-1.5 ${
                      active
                        ? 'bg-garden-sun text-garden-ink shadow-[var(--garden-shadow-button)]'
                        : 'bg-garden-paper text-garden-ink hover:bg-garden-cream-2'
                    }`}
                  >
                    <span>
                      {preset.label} {preset.ratioLabel}
                    </span>
                    <span className="text-[12px] font-medium text-garden-ink-soft">
                      ({preset.sizeHint})
                    </span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-[12px] font-semibold uppercase tracking-[0.08em] text-garden-coral-text">
              3. Whitelabel Theme Preset
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {WHITELABEL_THEMES.map((preset) => {
                const active = preset.id === theme.id
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`sandbox-theme-${preset.id}`}
                    aria-pressed={active}
                    onClick={() => setThemeId(preset.id)}
                    className={`${CHIP_BASE} gap-2 ${
                      active
                        ? 'bg-garden-sun text-garden-ink shadow-[var(--garden-shadow-button)]'
                        : 'bg-garden-paper text-garden-ink hover:bg-garden-cream-2'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="inline-block h-3.5 w-3.5 shrink-0 rounded-full border border-garden-ink/60"
                      style={{ backgroundColor: preset.accentBg }}
                    />
                    <span>{preset.name}</span>
                  </button>
                )
              })}
            </div>
          </fieldset>
        </div>
      </div>

      {/* Live Whitelabel Device Frame */}
      <div className="mt-5 rounded-2xl border-2 border-dashed border-garden-ink/35 bg-garden-cream-2/70 p-3 sm:p-5">
        <div
          data-testid="whitelabel-frame"
          data-game={activeTitle.id}
          data-viewport={viewport.id}
          data-theme={theme.id}
          className="mx-auto w-full max-w-full overflow-hidden rounded-[18px] border-2 transition-[max-width,background-color,border-color] duration-200"
          style={{
            maxWidth: viewport.maxWidthPx ? `${viewport.maxWidthPx}px` : '100%',
            backgroundColor: theme.bezelBg,
            borderColor: theme.bezelBorder,
          }}
        >
          {/* Custom Brand Header Slot */}
          <div
            data-testid="whitelabel-header"
            className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2.5 sm:px-4"
            style={{
              backgroundColor: theme.headerBg,
              borderColor: theme.bezelBorder,
              color: theme.headerText,
            }}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                aria-hidden="true"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold tracking-wider"
                style={{ backgroundColor: theme.accentBg, color: theme.accentText }}
              >
                {theme.brandMonogram}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] leading-4 font-bold tracking-[0.04em]">
                  {theme.brandName}
                </p>
                <p className="truncate text-[11px] leading-4" style={{ color: theme.mutedText }}>
                  {theme.brandTagline} · Custom Logo Slot
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                style={{ backgroundColor: theme.badgeBg, color: theme.badgeText }}
              >
                {viewport.label} {viewport.ratioLabel}
              </span>
              {activeTitle.demoHref && (
                <Link
                  href={activeTitle.demoHref}
                  className="inline-flex min-h-11 items-center rounded-full px-3 text-[12px] font-semibold underline underline-offset-2"
                  style={{ color: theme.headerText }}
                >
                  Full screen
                </Link>
              )}
            </div>
          </div>

          {/* Stage: Live Same-Origin Iframe (?embed=1) OR Standalone ZIP Interactive Tech Preview */}
          <div
            className={activeTitle.demoHref ? 'relative w-full overflow-hidden' : 'relative w-full'}
            style={
              activeTitle.demoHref
                ? {
                    backgroundColor: theme.stageBg,
                    height: `${viewport.stageHeightPx}px`,
                  }
                : {
                    backgroundColor: theme.stageBg,
                    minHeight: '360px',
                  }
            }
          >
            {activeTitle.demoHref ? (
              <iframe
                key={activeTitle.id}
                data-testid="sandbox-live-iframe"
                src={`${activeTitle.demoHref}?embed=1`}
                title={`${activeTitle.name} live whitelabel preview`}
                loading="lazy"
                className="block h-full w-full border-0"
              />
            ) : (
              <div
                data-testid="sandbox-zip-preview"
                className="flex w-full flex-col justify-between gap-4 p-4 sm:p-6"
                style={{ color: theme.headerText }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center rounded-full px-3 py-1 text-[12px] font-semibold"
                    style={{ backgroundColor: theme.badgeBg, color: theme.badgeText }}
                  >
                    Standalone ZIP Evaluation Preview · Zero External Calls
                  </span>
                  <span
                    className="text-[12px] font-semibold"
                    style={{ color: theme.mutedText }}
                  >
                    {activeTitle.techSpec.bundleFootprint}
                  </span>
                </div>

                <div className="grid gap-5 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] md:items-center">
                  <div className="min-w-0 space-y-3">
                    <p
                      className="text-[12px] font-semibold uppercase tracking-[0.08em]"
                      style={{ color: theme.mutedText }}
                    >
                      {activeTitle.genre} · {activeTitle.sessionLength}
                    </p>
                    <h3 className="font-display text-[24px] leading-[30px] font-semibold sm:text-[30px] sm:leading-[36px]">
                      {activeTitle.name}
                    </h3>
                    <p className="text-[14px] leading-[22px]" style={{ color: theme.mutedText }}>
                      {activeTitle.embedHighlight}
                    </p>

                    {/* Interactive SDK State Readout for Standalone ZIP */}
                    <div
                      className="grid grid-cols-3 gap-2 rounded-xl border p-3 text-center"
                      style={{
                        backgroundColor: theme.bezelBg,
                        borderColor: theme.bezelBorder,
                      }}
                    >
                      <div>
                        <p className="text-[11px] font-semibold uppercase" style={{ color: theme.mutedText }}>
                          SDK State
                        </p>
                        <p className="mt-0.5 text-[14px] font-bold capitalize">{simStage}</p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase" style={{ color: theme.mutedText }}>
                          Sim Score
                        </p>
                        <p className="mt-0.5 text-[14px] font-bold">{simScore}</p>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase" style={{ color: theme.mutedText }}>
                          Runtime
                        </p>
                        <p className="mt-0.5 text-[14px] font-bold">Offline ZIP</p>
                      </div>
                    </div>
                  </div>

                  {/* Mini Visual Blueprint Preview (PACKFORGE 5x4 Backpack Synergy Grid / Sandlab Reaction Matrix) */}
                  <div
                    data-testid="sandbox-zip-visual"
                    data-matrix-kind={activeTitle.id === 'packforge' ? 'packforge' : 'sandlab-blitz'}
                    className="min-w-0 rounded-2xl border p-3 sm:p-4"
                    style={{
                      backgroundColor: theme.bezelBg,
                      borderColor: theme.bezelBorder,
                    }}
                  >
                    <div className="mb-2.5 flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-[0.06em]">
                      <span>
                        {activeTitle.id === 'packforge' ? '5×4 Backpack Synergy Grid' : 'Granular Reaction Matrix'}
                      </span>
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px]"
                        style={{ backgroundColor: theme.badgeBg, color: theme.badgeText }}
                      >
                        {activeTitle.id === 'packforge' ? 'Adjacency +14' : '14 Elements · 60fps'}
                      </span>
                    </div>
                    <div
                      className="grid grid-cols-5 gap-1.5"
                      aria-label={
                        activeTitle.id === 'packforge'
                          ? 'PACKFORGE 5 by 4 backpack synergy preview'
                          : 'Sandlab Blitz granular element reaction matrix preview'
                      }
                    >
                      {activeTitle.id === 'packforge'
                        ? PACKFORGE_GRID_CELLS.map((cell, idx) => {
                            const isFilled = cell.kind !== 'empty'
                            const cellBg =
                              cell.kind === 'weapon'
                                ? theme.accentBg
                                : cell.kind === 'buff'
                                  ? theme.badgeBg
                                  : cell.kind === 'relic'
                                    ? theme.headerBg
                                    : 'transparent'
                            const cellColor =
                              cell.kind === 'weapon'
                                ? theme.accentText
                                : cell.kind === 'buff'
                                  ? theme.badgeText
                                  : theme.headerText
                            return (
                              <div
                                key={idx}
                                className="flex aspect-square flex-col items-center justify-center rounded-lg border text-center"
                                style={{
                                  backgroundColor: cellBg,
                                  borderColor: isFilled ? theme.bezelBorder : `${theme.bezelBorder}44`,
                                  color: cellColor,
                                }}
                              >
                                {isFilled ? (
                                  <>
                                    <span className="text-[10px] leading-none font-bold">{cell.label}</span>
                                    {cell.bonus && (
                                      <span className="mt-0.5 text-[9px] leading-none font-semibold opacity-90">
                                        {cell.bonus}
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-[10px] opacity-30">·</span>
                                )}
                              </div>
                            )
                          })
                        : SANDLAB_REACTION_CELLS.map((cell, idx) => {
                            const isFilled = cell.kind !== 'empty'
                            const cellBg =
                              cell.kind === 'thermal'
                                ? theme.accentBg
                                : cell.kind === 'fluid'
                                  ? theme.badgeBg
                                  : cell.kind === 'solid'
                                    ? theme.headerBg
                                    : 'transparent'
                            const cellColor =
                              cell.kind === 'thermal'
                                ? theme.accentText
                                : cell.kind === 'fluid'
                                  ? theme.badgeText
                                  : theme.headerText
                            return (
                              <div
                                key={idx}
                                className="flex aspect-square flex-col items-center justify-center rounded-lg border text-center"
                                style={{
                                  backgroundColor: cellBg,
                                  borderColor: isFilled ? theme.bezelBorder : `${theme.bezelBorder}44`,
                                  color: cellColor,
                                }}
                              >
                                {isFilled ? (
                                  <>
                                    <span className="text-[9px] leading-none font-bold">{cell.label}</span>
                                    {cell.metric && (
                                      <span className="mt-0.5 text-[8px] leading-none font-semibold opacity-90">
                                        {cell.metric}
                                      </span>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-[10px] opacity-30">·</span>
                                )}
                              </div>
                            )
                          })}
                    </div>
                  </div>
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-3 border-t pt-3.5"
                  style={{ borderColor: theme.bezelBorder }}
                >
                  <p className="text-[12px]" style={{ color: theme.mutedText }}>
                    Self-contained static ZIP — no hub dependency required.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid="sandbox-try-live-cta"
                      onClick={() => handleSelectTitle('sunflower-drop')}
                      className="inline-flex min-h-11 items-center justify-center rounded-full border-2 px-4 text-[13px] font-semibold transition-opacity hover:opacity-90"
                      style={{
                        borderColor: theme.bezelBorder,
                        backgroundColor: theme.bezelBg,
                        color: theme.headerText,
                      }}
                    >
                      Try live iframe (Sunflower Drop)
                    </button>
                    <a
                      href="#brief-builder"
                      data-testid="sandbox-request-zip-cta"
                      className="inline-flex min-h-11 items-center justify-center rounded-full px-4 text-[13px] font-semibold"
                      style={{ backgroundColor: theme.accentBg, color: theme.accentText }}
                    >
                      Request ZIP build
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Branded Campaign Footer Bar */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-t px-3.5 py-2.5 sm:px-4"
            style={{
              backgroundColor: theme.headerBg,
              borderColor: theme.bezelBorder,
              color: theme.headerText,
            }}
          >
            <p className="text-[12px] font-medium" style={{ color: theme.mutedText }}>
              End-screen CTA slot · <strong style={{ color: theme.headerText }}>{activeTitle.name}</strong>
            </p>
            <a
              href="#brief-builder"
              className="inline-flex min-h-11 items-center rounded-full px-4 text-[12px] font-bold"
              style={{ backgroundColor: theme.accentBg, color: theme.accentText }}
            >
              {theme.ctaLabel}
            </a>
          </div>
        </div>
      </div>

      {/* Per-Game Technical Spec Sheet Badges */}
      <div data-testid="sandbox-tech-specs" className="mt-5">
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-garden-leaf-text">
          Technical Spec Sheet — {activeTitle.name}
        </h3>
        <dl className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {specItems.map((spec) => (
            <div
              key={spec.label}
              className="rounded-xl border border-garden-ink/30 bg-garden-paper px-3 py-2.5"
            >
              <dt className="text-[11px] font-semibold uppercase tracking-[0.05em] text-garden-ink-soft">
                {spec.label}
              </dt>
              <dd className="mt-1 text-[13px] leading-[18px] font-semibold text-garden-ink">
                {spec.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {/* SDK Event Console + 1-Click Embed Snippet */}
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {/* Standard postMessage SDK Event Console */}
        <div
          data-testid="sdk-event-console"
          className="flex min-w-0 flex-col rounded-2xl border-2 border-garden-ink bg-garden-paper p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-garden-coral-text">
              postMessage SDK Event Console
            </h3>
            <span className="text-[12px] font-medium text-garden-ink-soft">
              Same-origin · Max {MAX_SDK_LOG_ENTRIES} · In-memory
            </span>
          </div>
          <p className="mt-1.5 text-[12px] leading-[17px] text-garden-ink-soft">
            Live <code className="font-mono font-semibold">?embed=1</code> previews emit real{' '}
            <code className="font-mono font-semibold">qg:ready</code> events. Full{' '}
            <code className="font-mono">qg:session_start</code> /{' '}
            <code className="font-mono">qg:score_update</code> /{' '}
            <code className="font-mono">qg:session_complete</code> hooks ship in the licensed bundle
            (<strong className="text-garden-ink">QuickGamesBridge</strong> adapter) — test payloads below.
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="sdk-sim-play"
              onClick={() => handleSimulate('play')}
              className={`${CHIP_BASE} bg-garden-sun text-garden-ink shadow-[var(--garden-shadow-button)]`}
            >
              Play
            </button>
            <button
              type="button"
              data-testid="sdk-sim-score"
              onClick={() => handleSimulate('score')}
              className={`${CHIP_BASE} bg-garden-cream text-garden-ink hover:bg-garden-cream-2`}
            >
              Score +150
            </button>
            <button
              type="button"
              data-testid="sdk-sim-complete"
              onClick={() => handleSimulate('complete')}
              className={`${CHIP_BASE} bg-garden-cream text-garden-ink hover:bg-garden-cream-2`}
            >
              Complete
            </button>
            <button
              type="button"
              data-testid="sdk-sim-reset"
              onClick={() => handleSimulate('reset')}
              className={`${CHIP_BASE} bg-garden-paper text-garden-ink-soft hover:bg-garden-cream-2`}
            >
              Reset
            </button>
          </div>

          <ul
            data-testid="sdk-event-log"
            aria-label="SDK event log"
            className="mt-3 max-h-52 flex-1 space-y-1.5 overflow-y-auto rounded-xl border border-garden-ink/25 bg-garden-cream-2 p-2.5 font-mono text-[12px] leading-[18px] text-garden-ink-deep"
          >
            {sdkLog.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg bg-garden-paper px-2.5 py-1.5"
              >
                <span className="font-semibold text-garden-ink">
                  {entry.type}{' '}
                  <span className="font-normal text-garden-ink-soft">
                    game=&quot;{entry.game}&quot;
                    {entry.score !== undefined ? ` score=${entry.score}` : ''}
                    {entry.durationMs !== undefined ? ` durationMs=${entry.durationMs}` : ''}
                  </span>
                </span>
                <span className="text-[11px] text-garden-ink-soft">
                  {entry.source} · {entry.timestamp}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* 1-Click Copy Embed + SDK Code Snippet */}
        <div className="flex min-w-0 flex-col rounded-2xl border-2 border-garden-ink bg-garden-paper p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[13px] font-semibold uppercase tracking-[0.06em] text-garden-leaf-text">
              Standard Embed &amp; SDK Snippet
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="sandbox-copy-embed-url"
                onClick={handleCopyEmbedUrl}
                className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-sun px-3.5 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${FOCUS_RING}`}
              >
                {embedUrlCopyState === 'copied' ? 'Copied ?embed=1 URL' : 'Copy Live ?embed=1 Test URL'}
              </button>
              <button
                type="button"
                data-testid="sandbox-copy-snippet"
                onClick={handleCopySnippet}
                className={`inline-flex min-h-11 items-center justify-center rounded-full border-2 border-garden-ink bg-garden-cream px-4 text-[13px] font-semibold text-garden-ink shadow-[var(--garden-shadow-button)] transition-colors hover:bg-garden-cream-2 ${FOCUS_RING}`}
              >
                {copyState === 'copied' ? 'Copied snippet' : 'Copy embed snippet'}
              </button>
            </div>
          </div>

          <pre
            data-testid="sandbox-embed-snippet"
            className="mt-3 max-h-52 flex-1 overflow-auto rounded-xl border border-garden-ink/25 bg-garden-cream-2 p-3 font-mono text-[12px] leading-[18px] text-garden-ink-deep"
          >
            <code>{embedSnippet}</code>
          </pre>

          <p
            role="status"
            aria-live="polite"
            className="mt-2 min-h-[20px] text-[12px] font-semibold text-garden-leaf-text"
          >
            {copyState === 'copied' && 'Embed iframe + postMessage snippet copied to clipboard.'}
            {copyState === 'error' && 'Clipboard unavailable — select and copy the snippet above.'}
            {embedUrlCopyState === 'copied' && `Live test URL copied: ${liveEmbedTestUrl}`}
            {embedUrlCopyState === 'error' && `Clipboard unavailable — test ${liveEmbedTestUrl} directly.`}
          </p>
        </div>
      </div>
    </div>
  )
}
