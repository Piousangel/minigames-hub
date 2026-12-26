'use client'

import { createContext, Suspense, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  DEFAULT_BRIEF_TITLE_ID,
  isBriefExtraTitleId,
  parseLicensingUtmSource,
  resolveLicensableTitle,
  type LicenseTierId,
  type LicensingUtmSource,
} from '@/lib/licensing/catalog'

export interface LicensingSelectionContextValue {
  /** 샌드박스에서 현재 미리보기 중인 타이틀 id(항상 유효한 비독점 카탈로그 항목) */
  activeTitleId: string
  /** 브리프 빌더의 선택 티어 */
  briefTier: LicenseTierId
  /** 브리프 빌더에서 선택된 타이틀 목록 */
  briefTitles: string[]
  /** `?game=<slug>` 또는 카탈로그 프리셋 CTA로 프리필된 타이틀 id(사용자가 수동 편집·전환하면 null로 해제) */
  prefilledTitleId: string | null
  /** 화이트리스트 검증된 `utm_source` 유입 출처(무저장 메모리 상태) */
  utmSource: LicensingUtmSource | null
  /** 샌드박스에서 타이틀을 선택 → 브리프 빌더에 즉시 동기화 */
  selectTitleFromSandbox: (titleId: string) => void
  /** 페이지 내 카탈로그/트릴로지 CTA에서 특정 타이틀(카탈로그·프라이빗 평가 팩 포함)을 브리프 빌더에 단독 프리셋 선택 */
  selectBriefPreset: (titleId: string) => void
  /** 브리프 빌더에서 타이틀 칩 토글 → 샌드박스에 즉시 동기화 */
  toggleTitleFromBrief: (titleId: string) => void
  /** 브리프 빌더에서 티어 변경 */
  setTierFromBrief: (tier: LicenseTierId) => void
}

interface SelectionState {
  activeTitleId: string
  briefTier: LicenseTierId
  briefTitles: string[]
  prefilledTitleId: string | null
  utmSource: LicensingUtmSource | null
}

const LicensingSelectionContext = createContext<LicensingSelectionContextValue | null>(null)

export interface LicensingSelectionProviderProps {
  /** 테스트·정적 마운트용 초기 게임 슬러그 */
  initialGame?: string | null
  /** 테스트·정적 마운트용 초기 utm_source */
  initialUtmSource?: string | null
  children: React.ReactNode
}

function LicensingQuerySync({
  onQueryGame,
  onQueryUtmSource,
}: {
  onQueryGame: (raw: string | null) => void
  onQueryUtmSource: (raw: string | null) => void
}) {
  const searchParams = useSearchParams()
  const gameParam = searchParams?.get('game') ?? null
  const utmParam = searchParams?.get('utm_source') ?? null
  const lastAppliedRef = useRef<string | null>(null)
  const lastUtmRef = useRef<string | null>(null)

  useEffect(() => {
    if (gameParam === lastAppliedRef.current) return
    lastAppliedRef.current = gameParam
    onQueryGame(gameParam)
  }, [gameParam, onQueryGame])

  useEffect(() => {
    if (utmParam === lastUtmRef.current) return
    lastUtmRef.current = utmParam
    onQueryUtmSource(utmParam)
  }, [utmParam, onQueryUtmSource])

  // 사용자가 수동으로 타이틀을 바꾼 뒤 같은 `/licensing?game=<slug>` 링크를 다시 눌러도 재반영한다.
  useEffect(() => {
    const handleClick = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!target) return
      const href = target.getAttribute('href')
      if (!href || (!href.includes('game=') && !href.includes('utm_source='))) return
      try {
        const parsed = new URL(href, window.location.origin)
        if (parsed.pathname !== '/licensing') return
        const clickedGame = parsed.searchParams.get('game')
        if (clickedGame) {
          lastAppliedRef.current = clickedGame
          onQueryGame(clickedGame)
        }
        const clickedUtm = parsed.searchParams.get('utm_source')
        if (clickedUtm !== null) {
          lastUtmRef.current = clickedUtm
          onQueryUtmSource(clickedUtm)
        }
      } catch {
        // 잘못된 URL은 무시
      }
    }
    const handlePopOrHash = () => {
      const params = new URLSearchParams(window.location.search)
      const current = params.get('game')
      if (current) {
        lastAppliedRef.current = current
        onQueryGame(current)
      }
      const currentUtm = params.get('utm_source')
      if (currentUtm !== lastUtmRef.current) {
        lastUtmRef.current = currentUtm
        onQueryUtmSource(currentUtm)
      }
    }
    document.addEventListener('click', handleClick)
    window.addEventListener('hashchange', handlePopOrHash)
    window.addEventListener('popstate', handlePopOrHash)
    return () => {
      document.removeEventListener('click', handleClick)
      window.removeEventListener('hashchange', handlePopOrHash)
      window.removeEventListener('popstate', handlePopOrHash)
    }
  }, [onQueryGame, onQueryUtmSource])

  return null
}

/**
 * `/licensing` 페이지의 WhiteLabelSandbox ↔ LicenseBriefBuilder ↔ `?game=<slug>` 단일 상태 원천.
 * 브라우저 저장소 없이 클라이언트 메모리로만 양방향 동기화한다.
 */
export function LicensingSelectionProvider({
  initialGame = null,
  initialUtmSource = null,
  children,
}: LicensingSelectionProviderProps) {
  const [state, setState] = useState<SelectionState>(() => {
    const resolved = resolveLicensableTitle(initialGame)
    const initialId = resolved?.id ?? DEFAULT_BRIEF_TITLE_ID
    return {
      activeTitleId: initialId,
      briefTier: 'embed',
      briefTitles: [initialId],
      prefilledTitleId: resolved?.id ?? null,
      utmSource: parseLicensingUtmSource(initialUtmSource),
    }
  })

  const applyQueryGame = useCallback((raw: string | null) => {
    const resolved = resolveLicensableTitle(raw)
    if (!resolved) return
    setState((prev) => ({
      ...prev,
      activeTitleId: resolved.id,
      briefTier: prev.briefTier === 'sponsor' ? 'embed' : prev.briefTier,
      briefTitles: [resolved.id],
      prefilledTitleId: resolved.id,
    }))
  }, [])

  const applyQueryUtmSource = useCallback((raw: string | null) => {
    const parsed = parseLicensingUtmSource(raw)
    setState((prev) => (prev.utmSource === parsed ? prev : { ...prev, utmSource: parsed }))
  }, [])

  useEffect(() => {
    if (initialGame !== null) {
      applyQueryGame(initialGame)
    }
  }, [initialGame, applyQueryGame])

  useEffect(() => {
    if (initialUtmSource !== null) {
      applyQueryUtmSource(initialUtmSource)
    }
  }, [initialUtmSource, applyQueryUtmSource])

  const selectTitleFromSandbox = useCallback((titleId: string) => {
    const resolved = resolveLicensableTitle(titleId)
    if (!resolved) return
    setState((prev) => ({
      ...prev,
      activeTitleId: resolved.id,
      briefTier: prev.briefTier === 'sponsor' ? 'embed' : prev.briefTier,
      briefTitles: [resolved.id],
      prefilledTitleId: null,
    }))
  }, [])

  const selectBriefPreset = useCallback((titleId: string) => {
    const resolved = resolveLicensableTitle(titleId)
    const isExtra = isBriefExtraTitleId(titleId)
    if (!resolved && !isExtra) return
    const targetId = resolved ? resolved.id : titleId
    setState((prev) => ({
      ...prev,
      activeTitleId: resolved ? resolved.id : prev.activeTitleId,
      briefTier: prev.briefTier === 'sponsor' ? 'embed' : prev.briefTier,
      briefTitles: [targetId],
      prefilledTitleId: targetId,
    }))
  }, [])

  const toggleTitleFromBrief = useCallback((titleId: string) => {
    setState((prev) => {
      if (titleId === 'recommend') {
        return {
          ...prev,
          briefTitles: ['recommend'],
          prefilledTitleId: null,
        }
      }
      const resolved = resolveLicensableTitle(titleId)
      const isExtra = isBriefExtraTitleId(titleId)
      if (!resolved && !isExtra) return prev
      const targetId = resolved ? resolved.id : titleId

      const withoutRecommend = prev.briefTitles.filter((item) => item !== 'recommend')
      let nextTitles: string[]
      if (withoutRecommend.includes(targetId)) {
        const remaining = withoutRecommend.filter((item) => item !== targetId)
        nextTitles = remaining.length ? remaining : ['recommend']
      } else {
        nextTitles = [...withoutRecommend, targetId]
      }

      let nextActiveTitleId = prev.activeTitleId
      if (resolved && nextTitles.includes(resolved.id)) {
        nextActiveTitleId = resolved.id
      } else if (!nextTitles.includes(prev.activeTitleId)) {
        const firstCatalog = nextTitles.find((item) => Boolean(resolveLicensableTitle(item)))
        if (firstCatalog) nextActiveTitleId = firstCatalog
      }

      return {
        ...prev,
        activeTitleId: nextActiveTitleId,
        briefTitles: nextTitles,
        prefilledTitleId: null,
      }
    })
  }, [])

  const setTierFromBrief = useCallback((tier: LicenseTierId) => {
    setState((prev) => ({
      ...prev,
      briefTier: tier,
      prefilledTitleId: tier === 'sponsor' ? null : prev.prefilledTitleId,
    }))
  }, [])

  return (
    <LicensingSelectionContext.Provider
      value={{
        activeTitleId: state.activeTitleId,
        briefTier: state.briefTier,
        briefTitles: state.briefTitles,
        prefilledTitleId: state.prefilledTitleId,
        utmSource: state.utmSource,
        selectTitleFromSandbox,
        selectBriefPreset,
        toggleTitleFromBrief,
        setTierFromBrief,
      }}
    >
      <Suspense fallback={null}>
        <LicensingQuerySync onQueryGame={applyQueryGame} onQueryUtmSource={applyQueryUtmSource} />
      </Suspense>
      {children}
    </LicensingSelectionContext.Provider>
  )
}

export function useLicensingSelection(): LicensingSelectionContextValue | null {
  return useContext(LicensingSelectionContext)
}
