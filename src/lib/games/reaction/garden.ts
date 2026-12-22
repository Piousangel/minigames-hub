/**
 * Reaction Time 정원 종이 판 리마스터 — 크림 종이 정원 팔레트·WCAG 2.1 대비 검증·
 * 5상태 색각 이중 부호화(색상+휘도 도약+도형/패턴)·5회 블록 진행 트랙·속도 티어·
 * 직전/최고 대비 델타·전 상태 동기화 모바일 네이티브 힌트 순수 헬퍼.
 * 엔진(`engine.ts`) 규칙 및 기존 저장 형식은 변경하지 않는다.
 */

import type { Phase } from './engine'

/** 최근 이동 평균 및 연습 블록 크기 (engine.ts average 기본값 5와 동일) */
export const BLOCK_SIZE = 5

export type SpeedTierId = 'lightning' | 'fast' | 'steady' | 'warmup'

export interface SpeedTierSpec {
  id: SpeedTierId
  label: string
  bg: string
  ink: string
}

/**
 * 정원 종이 판 팔레트 (전 텍스트 ≥ 4.5:1, 비텍스트 핵심 UI ≥ 3.0:1 수학 검증 대상).
 * waiting(#9b241c) → ready(#32c763) 휘도 도약 ≥ 3.5:1로 전색맹/적록색약도 즉시 신호를 인지한다.
 */
export const REACTION_COLORS = {
  /** 크림 종이 바탕(상단 노을 ~ 하단 종이) */
  paperTop: '#ffe6cc',
  paperBg: '#fffaf0',

  /** 정원 종이 카드 하우징 & 호두나무 프레임 */
  cardBg: '#f6e7c8',
  boardRim: '#5b3a1e',
  boardShadow: '#3a2410',

  /** 정원 잉크 계열 */
  inkDeep: '#3a2410',
  ink: '#5b3a1e',
  inkSoft: '#6b4423',

  /** 상단 헤더 스탯·버튼·확인 바·포커스 링 */
  headerPillBg: '#fffdf7',
  headerPillBorder: '#6b4423',
  disabledBg: '#eedbb9',
  confirmBg: '#fff3dc',
  secondaryBtnBg: '#fffdf7',
  focusRing: '#b3431f',

  /** 상·하단 고정 스트립(5회 블록 진행 & 최근 5회 기록) */
  stripBg: '#fffdf7',
  stripBorder: '#5b3a1e',
  pipEmptyBg: '#e5d1ad',
  pipEmptyBorder: '#6b4423',
  pipFilledBg: '#1b6b3a',
  slotBg: '#f6e7c8',
  slotBorder: '#6b4423',
  slotBestBg: '#1b6b3a',
  slotBestInk: '#fffdf7',

  /** 1) idle (크림 스톱워치 패드) */
  idlePadBg: '#fffdf7',
  idlePadBorder: '#5b3a1e',
  idleInk: '#3a2410',
  idleSubInk: '#6b4423',
  idleAccent: '#b3431f',
  idleBadgeBg: '#efe1c6',
  idleBadgeInk: '#3a2410',

  /** 2) waiting (깊은 정원 테라코타-크림슨 + 모래시계/정지 SVG + 미세 도트 패턴) */
  waitPadBg: '#9b241c',
  waitPattern: '#7d1b15',
  waitPadBorder: '#4f0f0b',
  waitInk: '#fffdf7',
  waitSubInk: '#fff3dc',
  waitBadgeBg: '#7d1b15',
  waitBadgeInk: '#fffdf7',

  /** 3) ready (선명한 정원 에메랄드 + 번개/체크 SVG + 이중 링 — waiting 대비 휘도 3.5× 도약) */
  readyPadBg: '#32c763',
  readyPadBorder: '#0d3b1e',
  readyInnerRing: '#0d3b1e',
  readyInk: '#092914',
  readySubInk: '#0d3b1e',
  readyBadgeBg: '#1b6b3a',
  readyBadgeInk: '#fffdf7',

  /** 4) early (줄무늬 황금 앰버 경고 카드 + X SVG — waiting 크림슨과 색상·휘도·형태 완전 분리) */
  earlyPadBg: '#f6d265',
  earlyStripeBg: '#e2b63b',
  earlyPadBorder: '#7c3b0c',
  earlyInk: '#2b1808',
  earlySubInk: '#4a290c',
  earlyBadgeBg: '#7c3b0c',
  earlyBadgeInk: '#fffdf7',

  /** 5) result (크림 결과 카드 + 속도 티어 배지) */
  resultPadBg: '#fffdf7',
  resultPadBorder: '#1b6b3a',
  resultInk: '#3a2410',
  resultSubInk: '#6b4423',
  tierLightningBg: '#1b6b3a',
  tierLightningInk: '#fffdf7',
  tierFastBg: '#1d5885',
  tierFastInk: '#fffdf7',
  tierSteadyBg: '#7c3b0c',
  tierSteadyInk: '#fffdf7',
  tierWarmupBg: '#5b3a1e',
  tierWarmupInk: '#fffdf7',

  /** GameOverlay cozy 패널 양 끝 + 불투명 고스트 투과 차단 백드롭 */
  cozyPanelTop: '#fff3dc',
  cozyPanelBottom: '#f3d9aa',
  overlayGoalInk: '#7c3b0c',
  overlayBackdrop: '#2a1a0c',
} as const

/** WCAG 2.1 상대 휘도 */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}

/** WCAG 2.1 대비비 */
export function contrast(a: string, b: string): number {
  const x = luminance(a)
  const y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/**
 * 상단 HUD 고정폭 ms 포맷터.
 * 미시도(null)는 '—'로 표시하고, 유효 기록은 '182ms'처럼 단위를 포함해 0→3자리 전환 CLS를 없앤다.
 */
export function formatStatMs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—'
  return `${Math.max(0, Math.round(ms))}ms`
}

/**
 * 반응 속도 티어 판정 (gameIntros·registry 기준: <150 pro/lightning, <200 fast, ≤250 steady/average, >250 warmup).
 */
export function speedTier(ms: number): SpeedTierSpec {
  if (ms < 150) {
    return {
      id: 'lightning',
      label: 'Lightning',
      bg: REACTION_COLORS.tierLightningBg,
      ink: REACTION_COLORS.tierLightningInk,
    }
  }
  if (ms < 200) {
    return {
      id: 'fast',
      label: 'Fast',
      bg: REACTION_COLORS.tierFastBg,
      ink: REACTION_COLORS.tierFastInk,
    }
  }
  if (ms <= 250) {
    return {
      id: 'steady',
      label: 'Steady',
      bg: REACTION_COLORS.tierSteadyBg,
      ink: REACTION_COLORS.tierSteadyInk,
    }
  }
  return {
    id: 'warmup',
    label: 'Warming up',
    bg: REACTION_COLORS.tierWarmupBg,
    ink: REACTION_COLORS.tierWarmupInk,
  }
}

/** 직전 시도·개인 최고 대비 비교 1줄 요약 */
export function resultDeltaText({
  lastMs,
  prevMs,
  bestMs,
  isNewBest,
  avgMs,
}: {
  lastMs: number
  prevMs: number | null
  bestMs: number
  isNewBest: boolean
  avgMs: number | null
}): string {
  if (isNewBest) {
    if (prevMs !== null && lastMs < prevMs) {
      return `New best! ${prevMs - lastMs} ms faster than last`
    }
    return 'New personal best!'
  }
  if (prevMs !== null) {
    const diff = lastMs - prevMs
    if (diff < 0) return `${Math.abs(diff)} ms faster than last`
    if (diff > 0) return `+${diff} ms vs last · Best ${bestMs} ms`
    return `Matched last try · Best ${bestMs} ms`
  }
  if (bestMs > 0 && lastMs > bestMs) {
    return `+${lastMs - bestMs} ms from best (${bestMs} ms)`
  }
  if (avgMs !== null) {
    return `5-try avg ${avgMs} ms`
  }
  return 'Tap again to build your 5-try average'
}

/** 현재 5회 연습 블록 내 완료 횟수 (0~5). 5회 완료 후 다음 라운드부터 1/5로 순환 표시. */
export function blockProgress(attemptCount: number): number {
  if (attemptCount <= 0) return 0
  const mod = attemptCount % BLOCK_SIZE
  return mod === 0 ? BLOCK_SIZE : mod
}

export interface RecentSlot {
  index: number
  ms: number | null
  isFastest: boolean
}

/** 하단 최근 5회 스트립 슬롯 배열(항상 길이 5 고정 → CLS 0px) */
export function recentAttemptSlots(attempts: readonly number[]): RecentSlot[] {
  const recent = attempts.slice(-BLOCK_SIZE)
  const fastest = recent.length > 0 ? Math.min(...recent) : null
  let markedBest = false
  return Array.from({ length: BLOCK_SIZE }, (_, i) => {
    const ms = i < recent.length ? recent[i] : null
    const isFastest = !markedBest && ms !== null && fastest !== null && ms === fastest
    if (isFastest) markedBest = true
    return { index: i, ms, isFastest }
  })
}

export interface PhaseBadgeSpec {
  label: string
  bg: string
  ink: string
}

/** 상단 스트립 상태 배지 */
export function phaseBadge(phase: Phase, lastMs: number | null): PhaseBadgeSpec {
  switch (phase) {
    case 'waiting':
      return {
        label: 'WAIT',
        bg: REACTION_COLORS.waitBadgeBg,
        ink: REACTION_COLORS.waitBadgeInk,
      }
    case 'ready':
      return {
        label: 'GO!',
        bg: REACTION_COLORS.readyBadgeBg,
        ink: REACTION_COLORS.readyBadgeInk,
      }
    case 'early':
      return {
        label: 'TOO SOON',
        bg: REACTION_COLORS.earlyBadgeBg,
        ink: REACTION_COLORS.earlyBadgeInk,
      }
    case 'result': {
      if (lastMs !== null) {
        const tier = speedTier(lastMs)
        return { label: tier.label.toUpperCase(), bg: tier.bg, ink: tier.ink }
      }
      return {
        label: 'RESULT',
        bg: REACTION_COLORS.idleBadgeBg,
        ink: REACTION_COLORS.idleBadgeInk,
      }
    }
    default:
      return {
        label: 'READY',
        bg: REACTION_COLORS.idleBadgeBg,
        ink: REACTION_COLORS.idleBadgeInk,
      }
  }
}

export interface HintCopy {
  /** 모바일/전 뷰포트 공통 1줄 터치 문구 (360px 고아 줄바꿈 0, Click/Space 문구 0) */
  touch: string
  /** 데스크톱(sm:) 전용 키보드 안내 */
  desktopExtra: string
}

/** 전 상태 동기화 하단 힌트 (모달 노출 중 stale 문구 0, 모바일 Click/Space 문구 0) */
export function statusHintCopy(phase: Phase, showNewBest: boolean, tabPaused: boolean): HintCopy {
  if (showNewBest && phase === 'result') {
    return {
      touch: 'New best! Tap Play again.',
      desktopExtra: ' Or press Space.',
    }
  }
  switch (phase) {
    case 'waiting':
      return {
        touch: 'Wait for green — don’t tap yet.',
        desktopExtra: ' Stay steady.',
      }
    case 'ready':
      return {
        touch: 'Green signal — tap now!',
        desktopExtra: ' Or press Space!',
      }
    case 'early':
      return {
        touch: 'Too soon — tap to retry.',
        desktopExtra: ' Or press Space.',
      }
    case 'result':
      return {
        touch: 'Tap the pad for another try.',
        desktopExtra: ' Or press Space.',
      }
    default:
      if (tabPaused) {
        return {
          touch: 'Wait paused — tap to start.',
          desktopExtra: ' Or press Space.',
        }
      }
      return {
        touch: 'Tap the pad to start a round.',
        desktopExtra: ' Or press Space.',
      }
  }
}

/** 패드 접근성 라벨 */
export function padAriaLabel(phase: Phase): string {
  switch (phase) {
    case 'ready':
      return 'Green — tap now'
    case 'waiting':
      return 'Wait for green'
    case 'early':
      return 'Too soon — tap to retry'
    case 'result':
      return 'Reaction result — tap to try again'
    default:
      return 'Reaction pad — tap to start'
  }
}
