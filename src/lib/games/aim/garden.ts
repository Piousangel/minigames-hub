/**
 * Aim Trainer 정원 종이 판 리마스터 — 크림 종이 정원 양궁장 팔레트·WCAG 2.1 대비 검증·
 * 경계 안전 좌표 정규화·구간 페이스(Warm-up/Steady/Final 10)·연속 적중 피치·
 * 결과 코칭·전 상태 동기화 힌트 순수 헬퍼.
 * 엔진(`engine.ts`) 규칙 및 기존 기록 형식은 변경하지 않는다.
 */

import { DEFAULT_TARGET_COUNT, MARGIN } from './engine'

export type AimStatus = 'idle' | 'running' | 'paused' | 'done'

export type AimPaceStage = 'warm' | 'steady' | 'final'

/** 적중 버스트 / 미스 X 마커 유지 시간(ms) — 타이머 기반 자동 정리(reduced-motion 누수 0) */
export const HIT_FEEDBACK_MS = 320
export const MISS_FEEDBACK_MS = 420

/** 포인터 입력 직후 브라우저 compat click 이중 발화 차단 창(ms) */
export const POINTER_COMPAT_CLICK_MS = 500

/** 정원 양궁장 팔레트 (모든 텍스트 ≥ 4.5:1, 핵심 비텍스트 UI ≥ 3.0:1 수학 검증 대상) */
export const AIM_COLORS = {
  /** 크림 종이 바탕(상단 노을 ~ 하단 종이) */
  paperTop: '#ffe6cc',
  paperBg: '#fffaf0',

  /** 양궁장 나무 프레임 카드 & 내부 캔버스 */
  boardBg: '#f4e8ce',
  boardRim: '#5b3a1e',
  boardMissRim: '#a6261d',
  boardShadow: '#3a2410',
  arenaBg: '#fff8ea',
  arenaBorder: '#5b3a1e',
  arenaGrid: '#e5d5b5',
  arenaMark: '#c9b38c',

  /** 상단 진행 띠 & 30타깃 진행 바 */
  hudStripBg: '#fffdf7',
  hudStripBorder: '#5b3a1e',
  progressTrack: '#3a2410',
  progressWarm: '#5ec94a',
  progressSteady: '#f2b938',
  progressFinal: '#ff7b54',

  /** 손그림 SVG 동심원 불스아이 과녁 (arenaBg 대비 및 링 경계 전부 ≥ 3.0:1) */
  targetOuterRim: '#3a2410',
  targetRingRed: '#c42b23',
  targetRingCream: '#fffdf7',
  targetBullGold: '#ffc933',
  targetBullCenter: '#3a2410',
  targetFocusRing: '#b3431f',

  /** 적중(Hit) 링·파티클·반응 ms 칩 */
  hitRing: '#1b6b3a',
  hitSpark: '#b3431f',
  hitBadgeBg: '#1b6b3a',
  hitBadgeInk: '#fffdf7',
  hitBadgeBorder: '#fffdf7',

  /** 미스(Miss) 적색 X 마커 */
  missCross: '#a6261d',
  missHalo: '#fffdf7',

  /** 상태·구간·콤보 칩 */
  badgeIdleBg: '#efe1c6',
  badgeIdleInk: '#3a2410',
  badgeWarmBg: '#1f6a3b',
  badgeWarmInk: '#fffdf7',
  badgeSteadyBg: '#7c3b0c',
  badgeSteadyInk: '#fffdf7',
  badgeFinalBg: '#a6261d',
  badgeFinalInk: '#fffdf7',
  badgeComboBg: '#6d250d',
  badgeComboInk: '#fffdf7',

  /** 정원 잉크 & 헤더·버튼·확인 바 */
  inkDeep: '#3a2410',
  ink: '#5b3a1e',
  inkSoft: '#6b4423',
  headerPillBg: '#fffdf7',
  headerPillBorder: '#6b4423',
  restartDisabledBg: '#f5e7cb',
  restartDisabledBorder: '#6b4423',
  restartDisabledInk: '#5b3a1e',
  confirmBg: '#fff3dc',
  secondaryBtnBg: '#fffdf7',
  startBtnBg: '#b3431f',
  startBtnInk: '#fffdf7',
  startBtnShadow: '#6d250d',

  /** GameOverlay cozy 패널 양 끝 + 보정 색 (비활성 Submit·목표 힌트 대비 ≥ 4.5:1) */
  cozyPanelTop: '#fff3dc',
  cozyPanelBottom: '#f3d9aa',
  overlayGoalInk: '#7c3b0c',
  submitDisabledBg: '#eedbb9',
  overlayBackdrop: 'rgba(36, 22, 11, 0.9)',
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
 * 엔진 좌표([MARGIN, 1 - MARGIN])를 안전 내부 스테이지의 [0, 1] 비율로 선형 매핑·클램프한다.
 * `engine.ts`의 `MARGIN = 0.08` 불변을 유지하면서 전 해상도 타깃·리플 경계 클리핑 0px를 보장한다.
 */
export function normalizeTargetCoord(coord: number): number {
  const span = 1 - 2 * MARGIN
  if (span <= 0) return 0.5
  const u = (coord - MARGIN) / span
  return Math.max(0, Math.min(1, u))
}

/** 현재 적중 수(0..targetCount) 기준 30타깃 구간 페이즈 */
export function paceStage(hits: number, targetCount: number = DEFAULT_TARGET_COUNT): AimPaceStage {
  const remaining = Math.max(0, targetCount - hits)
  if (remaining <= 10) return 'final'
  if (hits >= 10) return 'steady'
  return 'warm'
}

/** 연속 적중(streak)에 따른 타격음 피치 배율 (1.00 ~ 1.40) */
export function comboPitch(streak: number): number {
  const clamped = Math.max(1, Math.min(streak, 11))
  return Number((1 + (clamped - 1) * 0.04).toFixed(2))
}

export interface AimBadgeSpec {
  label: string
  bg: string
  ink: string
  barColor: string
}

/** 상태 및 구간에 맞는 상단 진행 띠 배지·막대 색 */
export function statusBadge(
  status: AimStatus,
  hits: number,
  targetCount: number = DEFAULT_TARGET_COUNT,
): AimBadgeSpec {
  if (status === 'idle') {
    return {
      label: `${targetCount} TARGETS`,
      bg: AIM_COLORS.badgeIdleBg,
      ink: AIM_COLORS.badgeIdleInk,
      barColor: AIM_COLORS.progressWarm,
    }
  }
  if (status === 'paused') {
    return {
      label: 'PAUSED',
      bg: AIM_COLORS.badgeIdleBg,
      ink: AIM_COLORS.badgeIdleInk,
      barColor: AIM_COLORS.progressSteady,
    }
  }
  if (status === 'done') {
    return {
      label: 'CLEARED!',
      bg: AIM_COLORS.badgeWarmBg,
      ink: AIM_COLORS.badgeWarmInk,
      barColor: AIM_COLORS.progressWarm,
    }
  }
  const stage = paceStage(hits, targetCount)
  if (stage === 'final') {
    return {
      label: 'FINAL 10!',
      bg: AIM_COLORS.badgeFinalBg,
      ink: AIM_COLORS.badgeFinalInk,
      barColor: AIM_COLORS.progressFinal,
    }
  }
  if (stage === 'steady') {
    return {
      label: 'MID PACE',
      bg: AIM_COLORS.badgeSteadyBg,
      ink: AIM_COLORS.badgeSteadyInk,
      barColor: AIM_COLORS.progressSteady,
    }
  }
  return {
    label: 'WARM-UP',
    bg: AIM_COLORS.badgeWarmBg,
    ink: AIM_COLORS.badgeWarmInk,
    barColor: AIM_COLORS.progressWarm,
  }
}

export interface AimHintCopy {
  /** 모바일/전 뷰포트 공통 1줄 터치 문구 (360px 1줄, Click/Space 단어 0건) */
  touch: string
  /** 데스크톱(sm:) 전용 추가 안내 */
  desktopExtra: string
}

/** 전 상태 동기화 하단 힌트 — 모바일에서 Click·press Space 완전 숨김 */
export function statusHintCopy(status: AimStatus): AimHintCopy {
  switch (status) {
    case 'idle':
      return {
        touch: `Tap Start, then hit ${DEFAULT_TARGET_COUNT} targets fast.`,
        desktopExtra: ' Or press Space.',
      }
    case 'running':
      return {
        touch: 'Hit each bullseye — misses lower acc.',
        desktopExtra: ' Aim cleanly to build pace.',
      }
    case 'paused':
      return {
        touch: 'Paused — tap Resume to continue.',
        desktopExtra: ' Or press Space.',
      }
    case 'done':
      return {
        touch: 'Run complete — tap Play again.',
        desktopExtra: ' Or press Space.',
      }
  }
}

/** 완주 시 속도(t/s)·정확도(%) 기반 등급/목표 코칭 1줄 */
export function resultCoaching(tps: number, accuracyPct: number): string {
  if (tps >= 4.0 && accuracyPct >= 95) return 'Grandmaster Archer — blazing speed & precision!'
  if (tps >= 3.0) return 'Sharpshooter — aim for 4.0 t/s next run!'
  if (tps >= 2.0) return 'Steady Archer — push past 3.0 t/s next!'
  if (accuracyPct < 85) return 'Ease your pace slightly — clean hits beat spray.'
  return 'Good warm-up — aim for 2.0+ t/s next run!'
}

/** 과녁 버튼 접근성 라벨 (디바이스 중립) */
export function targetAriaLabel(hitIndex: number, targetCount: number = DEFAULT_TARGET_COUNT): string {
  return `Target ${hitIndex + 1} of ${targetCount}`
}
