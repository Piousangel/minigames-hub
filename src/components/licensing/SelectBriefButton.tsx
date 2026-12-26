'use client'

import type { LicenseTierId } from '@/lib/licensing/catalog'
import { useLicensingSelection } from '@/components/licensing/LicensingSelectionContext'

export interface SelectBriefButtonProps {
  /** 브리프 빌더에서 프리셋 선택할 타이틀 id (예: 'daily-precision-trilogy') */
  titleId?: string
  /** 브리프 빌더에서 프리셋 선택할 티어 id (예: 'embed' | 'whitelabel' | 'custom' | 'sponsor') */
  tierId?: LicenseTierId
  /** 이동 대상 섹션 id (기본 'brief-builder') */
  targetId?: string
  className?: string
  'data-testid'?: string
  children: React.ReactNode
}

/**
 * `/licensing` 카드의 "Select in brief builder" / "Configure in builder" CTA를 실제 상태 프리셋 선택 + 부드러운 스크롤로 연결한다.
 * reduced-motion 환경에서는 즉시 스크롤하며, 저장소나 외부 요청을 전혀 쓰지 않는다.
 */
export function SelectBriefButton({
  titleId,
  tierId,
  targetId = 'brief-builder',
  className,
  'data-testid': testId,
  children,
}: SelectBriefButtonProps) {
  const shared = useLicensingSelection()

  const handleClick = () => {
    if (titleId) shared?.selectBriefPreset(titleId)
    if (tierId) shared?.setTierFromBrief(tierId)
    if (typeof document === 'undefined') return
    const target = document.getElementById(targetId)
    if (!target) return
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'start' })
    }
  }

  return (
    <button type="button" data-testid={testId} onClick={handleClick} className={className}>
      {children}
    </button>
  )
}
