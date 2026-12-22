/**
 * Whack-a-Mole 정원 종이 판 리마스터 — 크림 종이 정원 화단 팔레트·WCAG 2.1 대비 검증·
 * 3×3 키보드(1~9/Numpad1~9) 매핑·난이도 페이즈(Warm-up/Fast/Rush)·연속 적중 피치·
 * 정확도/다음 목표 코칭·전 상태 동기화 힌트 순수 헬퍼.
 * 엔진(`engine.ts`) 규칙 및 기존 저장 키 형식은 변경하지 않는다.
 */

import { HOLES, MISS_PENALTY_MS, ROUND_MS } from './engine'

export type WhackPhase = 'idle' | 'running' | 'paused' | 'over'

export type PaceStage = 'steady' | 'fast' | 'rush'

export const MISS_PENALTY_SEC = MISS_PENALTY_MS / 1000

/** 타격(bonk) / 빈 구멍(miss) 시각 피드백 유지 시간(ms) — 타이머 기반 정리(reduced-motion 누수 0) */
export const BONK_FEEDBACK_MS = 280
export const MISS_FEEDBACK_MS = 380

/** 정원 화단 팔레트 (모든 텍스트 ≥ 4.5:1, 비텍스트 핵심 UI ≥ 3.0:1 수학 검증 대상) */
export const WAM_COLORS = {
  /** 크림 종이 바탕(상단 노을 ~ 하단 종이) */
  paperTop: '#ffe6cc',
  paperBg: '#fffaf0',

  /** 정원 화단 카드 & 나무 테두리 */
  boardRim: '#5b3a1e',
  boardRushRim: '#a6261d',
  boardShadow: '#3a2410',
  meadowBg: '#d5e8a6',
  meadowAccent: '#b8d37b',

  /** 보드 내장 상단 HUD 띠 & 타이머 바 */
  hudStripBg: '#fff8ea',
  hudStripBorder: '#5b3a1e',
  timerTrack: '#3a2410',
  timerSteady: '#5ec94a',
  timerFast: '#f2b938',
  timerRush: '#ff7b54',

  /** 3×3 흙굴 & 앞쪽 흙더미 림 */
  burrowBg: '#24150b',
  burrowRim: '#5b3a1e',
  burrowFocusRing: '#b3431f',
  moundLip: '#b67b3e',
  moundLipHighlight: '#d49b57',
  moundLipBorder: '#3a2410',

  /** 커스텀 SVG 두더지 (burrowBg 대비 ≥ 3.0:1) */
  moleFur: '#a86c3d',
  moleFurLight: '#c98c56',
  moleOutline: '#24150b',
  moleSnout: '#f7e2be',
  moleNose: '#d9534f',
  moleCheek: '#f08a7a',
  moleEye: '#1c1109',
  moleShine: '#fffdf7',
  moleStar: '#ffd954',
  moleImpactRing: '#6ee799',
  dustPuff: '#ebd5b0',

  /** 타격(+1) / 미스(-1s) 배지 & 데스크톱 키캡 */
  hitBadgeBg: '#1b6b3a',
  hitBadgeInk: '#fffdf7',
  missBadgeBg: '#a6261d',
  missBadgeInk: '#fffdf7',
  badgeBorder: '#fffdf7',
  keycapBg: '#fff8ea',
  keycapInk: '#3a2410',
  keycapBorder: '#5b3a1e',

  /** 상태/러시/콤보 칩 */
  badgeReadyBg: '#efe1c6',
  badgeReadyInk: '#3a2410',
  badgePlayBg: '#1f6a3b',
  badgePlayInk: '#fffdf7',
  badgeFastBg: '#7c3b0c',
  badgeFastInk: '#fffdf7',
  badgeRushBg: '#a6261d',
  badgeRushInk: '#fffdf7',
  badgeComboBg: '#6d250d',
  badgeComboInk: '#fffdf7',

  /** 정원 잉크 & 헤더·버튼·확인 바 */
  inkDeep: '#3a2410',
  ink: '#5b3a1e',
  inkSoft: '#6b4423',
  headerPillBg: '#fffdf7',
  headerPillBorder: '#6b4423',
  newGameDisabledBg: '#f7ecd8',
  newGameDisabledBorder: '#8c7253',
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
 * 전역 키보드 → 3×3 구멍 인덱스(0~8) 매핑.
 * 숫자키 1~9 및 Numpad1~Numpad9를 좌상(1=0)→우하(9=8) 순서로 매핑한다.
 */
export function keyToHole(key: string, code?: string): number | null {
  if (key.length === 1 && key >= '1' && key <= '9') {
    const idx = Number(key) - 1
    return idx >= 0 && idx < HOLES ? idx : null
  }
  if (code && /^Numpad[1-9]$/.test(code)) {
    const idx = Number(code.slice(6)) - 1
    return idx >= 0 && idx < HOLES ? idx : null
  }
  return null
}

/** 남은 시간(ms) 기준 난이도 가속 페이즈 판정 (30s→18s steady, 18s→10s fast, ≤10s rush) */
export function paceStage(timeLeftMs: number): PaceStage {
  if (timeLeftMs <= 10_000) return 'rush'
  if (timeLeftMs <= 18_000) return 'fast'
  return 'steady'
}

/** 연속 적중(streak)에 따른 타격음 피치 배율 (1.00 ~ 1.48) */
export function comboPitch(streak: number): number {
  const clamped = Math.max(1, Math.min(streak, 13))
  return Number((1 + (clamped - 1) * 0.04).toFixed(2))
}

export interface PhaseBadgeSpec {
  label: string
  bg: string
  ink: string
  timerColor: string
}

/** 현재 페이즈/가속 구간에 맞는 상단 HUD 배지 및 타이머 바 색상 */
export function phaseBadge(phase: WhackPhase, timeLeftMs: number): PhaseBadgeSpec {
  if (phase === 'idle') {
    return {
      label: `${Math.round(ROUND_MS / 1000)}s ROUND`,
      bg: WAM_COLORS.badgeReadyBg,
      ink: WAM_COLORS.badgeReadyInk,
      timerColor: WAM_COLORS.timerSteady,
    }
  }
  if (phase === 'paused') {
    return {
      label: 'PAUSED',
      bg: WAM_COLORS.badgeReadyBg,
      ink: WAM_COLORS.badgeReadyInk,
      timerColor: WAM_COLORS.timerFast,
    }
  }
  if (phase === 'over') {
    return {
      label: 'FINISHED',
      bg: WAM_COLORS.badgeReadyBg,
      ink: WAM_COLORS.badgeReadyInk,
      timerColor: WAM_COLORS.timerRush,
    }
  }
  const stage = paceStage(timeLeftMs)
  if (stage === 'rush') {
    return {
      label: 'RUSH!',
      bg: WAM_COLORS.badgeRushBg,
      ink: WAM_COLORS.badgeRushInk,
      timerColor: WAM_COLORS.timerRush,
    }
  }
  if (stage === 'fast') {
    return {
      label: 'FASTER',
      bg: WAM_COLORS.badgeFastBg,
      ink: WAM_COLORS.badgeFastInk,
      timerColor: WAM_COLORS.timerFast,
    }
  }
  return {
    label: 'BONK!',
    bg: WAM_COLORS.badgePlayBg,
    ink: WAM_COLORS.badgePlayInk,
    timerColor: WAM_COLORS.timerSteady,
  }
}

export interface HintCopy {
  /** 모바일(<sm) 전용 1줄 터치 문구 (360px 기준 1줄, 고아 단어 줄바꿈 0, 키보드·Click 문구 0) */
  touch: string
  /** 데스크톱(sm:) 전용 마우스+키보드 문구 (Tap 문구 0, 400px 기준 1줄) */
  desktop: string
}

/** 전 상태 동기화 하단 힌트 (over에 stale "press Start" 0건, 모바일/데스크톱 카피 정합) */
export function statusHintCopy(phase: WhackPhase): HintCopy {
  switch (phase) {
    case 'idle':
      return {
        touch: `Tap Start to bonk moles (−${MISS_PENALTY_SEC}s on miss).`,
        desktop: `Click Start or press Space (−${MISS_PENALTY_SEC}s on miss).`,
      }
    case 'running':
      return {
        touch: `Tap moles fast! Empty holes cost ${MISS_PENALTY_SEC}s.`,
        desktop: `Click or press 1–9 fast! Misses cost ${MISS_PENALTY_SEC}s.`,
      }
    case 'paused':
      return {
        touch: 'Paused — tap Resume to continue.',
        desktop: 'Paused — click Resume or press Space.',
      }
    case 'over':
      return {
        touch: 'Round complete — tap Play again.',
        desktop: 'Round complete — click Play again or Space.',
      }
  }
}

/** 라운드 종료 시 점수·신기록·정확도 구간별 동적 코칭 1줄 */
export function resultCoaching(
  score: number,
  best: number,
  acc: number | null,
  isNewBest = false,
): string {
  if (score >= 40) {
    return isNewBest
      ? 'New meadow record — lightning-fast reflexes!'
      : 'Meadow Master — lightning-fast reflexes!'
  }
  if (score >= 30) {
    return isNewBest
      ? 'New best! Sharp bonker — push for 40+ next!'
      : 'Sharp Bonker — push for 40+ next!'
  }
  if (score >= 20) {
    return isNewBest
      ? 'New best! Quick paws — aim for 30+ next!'
      : 'Quick Paws — aim for 30+ next round!'
  }
  if (isNewBest && score > 0) {
    if (score >= 10) return 'New record! Keep clean hits to break 20+.'
    return 'First record set! Catch the rhythm to hit 10+.'
  }
  if (score === 0) {
    return 'Watch for popping moles and bonk as soon as they appear.'
  }
  if (acc !== null && acc < 0.7) {
    return `Watch empty holes — each miss costs ${MISS_PENALTY_SEC}s.`
  }
  if (best > score && best - score <= 5) {
    return `${best - score} away from your best (${best}) — try again!`
  }
  if (score >= 10) {
    return 'Solid pace — stay clean to break 20+ next!'
  }
  return 'Build a steady rhythm — aim for 10+ without misses.'
}

/** 구멍 접근성 라벨 (기존 'Mole up — whack it' / 'Empty hole' 계약 유지) */
export function holeAriaLabel(up: boolean): string {
  return up ? 'Mole up — whack it' : 'Empty hole'
}
