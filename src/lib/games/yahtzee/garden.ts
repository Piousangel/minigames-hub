/**
 * Yacht Dice 정원 리마스터(#480) — 노을 정원 나무/크림 팔레트·대비 검증·상단 63 보너스 진행·결과 요약.
 * 점수 계산(`engine.ts`)·저장 형식(`best:yahtzee` PLAIN NUMBER)·`recordFinish`는 일체 변경하지 않으며,
 * 새 브라우저 저장 키도 0개다.
 */

import { UPPER_BONUS_THRESHOLD, UPPER_CATEGORIES, type State, type UpperCategory } from './engine'

export const YZ_COLORS = {
  /** 크림 정원 카드 보드 바탕 */
  boardBg: '#fff3dc',
  /** 보드 외곽선 (정원 잉크) */
  boardBorder: '#5b3a1e',
  /** 보드 아래 입체 그림자 */
  boardShadow: '#3a2410',

  /** 호두나무 주사위 트레이 바탕 — 크림 주사위와 8.1:1 */
  trayBg: '#6d4423',
  /** 주사위 트레이 안쪽 그늘/윤곽 */
  trayBorder: '#472a13',
  /** 주사위 트레이 상단 밝은 나무결 하이라이트 */
  trayHighlight: '#8b5a31',

  /** 일반 주사위(크림 아이보리) — 트레이와 8.1:1 */
  dieCream: '#fffaf0',
  /** 일반 주사위 아래 입체 턱 */
  dieCreamShade: '#d8b688',
  /** 주사위 눈금 잉크 — 크림과 13.4:1, YACHT 골드와 10.3:1 */
  pipInk: '#3a2410',

  /** 홀드 주사위(정원 잎사귀 초록) — 크림 주사위와 7.28:1, 눈금(#fffaf0)과 7.28:1 */
  dieHeldBg: '#255c2e',
  /** 홀드 주사위 아래 입체 턱 */
  dieHeldShade: '#183f1f',
  /** 홀드 주사위 테두리(해바라기 골드) — 트레이와 5.98:1 */
  dieHeldBorder: '#f6d878',
  /** 홀드 주사위 눈금(크림) */
  dieHeldPip: '#fffaf0',
  /** HELD 전용 슬롯 배지 바탕 — 글자(#fffaf0)와 8.96:1 */
  heldBadgeBg: '#1e4e26',
  /** HELD 전용 슬롯 배지 글자 */
  heldBadgeInk: '#fffaf0',

  /** 굴리기 전 대기 주사위 슬롯 바탕 (오목한 나무 홈) */
  dieReadyBg: '#5a361a',
  /** 대기 주사위 슬롯 점선 테두리/씨앗 점 — 트레이와 5.52:1 */
  dieReadyBorder: '#e8cfa6',

  /** YACHT! 축하 주사위(해바라기 금빛) */
  dieYachtBg: '#ffd966',
  /** YACHT! 축하 주사위 아래 입체 턱 */
  dieYachtShade: '#d99e18',

  /** 스코어카드: 선택 가능(활성) 칸 바탕 */
  rowOpenBg: '#fffdf7',
  /** 선택 가능 칸 테두리 */
  rowOpenBorder: '#8c6239',
  /** 선택 가능 칸 아래 입체선 */
  rowOpenShade: '#d2b48c',
  /** 선택 가능 칸(>0점) 미리보기 배지 바탕 — 글자와 7.85:1 */
  previewPosBg: '#e2f1d6',
  /** 선택 가능 칸(>0점) 미리보기 배지 테두리 */
  previewPosBorder: '#3c7a42',
  /** 선택 가능 칸(>0점) 미리보기 글자 */
  previewPosInk: '#1e4e26',
  /** 선택 가능 칸(0점 스크래치) 미리보기 배지 바탕 — 글자와 7.72:1 */
  previewZeroBg: '#f0e1c6',
  /** 선택 가능 칸(0점 스크래치) 미리보기 글자 */
  previewZeroInk: '#5b3a1e',

  /** 스코어카드: 잠긴(완료) 칸 바탕 — 차분한 리넨 톤 */
  rowUsedBg: '#efe0c4',
  /** 잠긴 칸 테두리 */
  rowUsedBorder: '#cbb490',
  /** 잠긴 칸 보조 글자 — 바탕과 7.16:1 */
  rowUsedInk: '#5c4028',

  /** 스코어카드: 미굴림 대기 칸 바탕 */
  rowWaitBg: '#faf0dc',
  /** 대기 칸 테두리 */
  rowWaitBorder: '#d9c29f',

  /** 정원 잉크 계열 */
  inkDeep: '#3a2410',
  ink: '#5b3a1e',
  inkSoft: '#6b4423',

  /** 상단 63 보너스 진행 바 트랙/채움 — 4.30:1(≥3.0) */
  bonusTrack: '#e6d3b3',
  bonusFill: '#2d6a36',
  bonusEarnedBg: '#e2f1d6',
  bonusEarnedBorder: '#2d6a36',

  /** ROLL 주 CTA 버튼(해바라기 금빛) — inkDeep와 9.07:1 */
  rollBtnBg: '#ffc933',
  /** 굴림 잔여 점(정원 산호) — boardBg와 5.45:1 */
  rollDotActive: '#b3431f',
  /** 굴림 소진 점 */
  rollDotUsed: '#d8c3a3',

  /** 진행 중 리셋 확인 파괴적 버튼 — 글자(#fffaf0)와 6.12:1 */
  dangerBg: '#b83227',
  dangerInk: '#fffaf0',
} as const

/** WCAG 상대 휘도 */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
}

/** WCAG 대비비 */
export function contrast(a: string, b: string): number {
  const x = luminance(a)
  const y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

const UPPER_PAR: Record<UpperCategory, number> = {
  ones: 3,
  twos: 6,
  threes: 9,
  fours: 12,
  fives: 15,
  sixes: 18,
}

/** 상단 63 보너스 진행률(0~100%) */
export function upperBonusProgress(upper: number): number {
  if (upper <= 0) return 0
  return Math.min(100, Math.round((upper / UPPER_BONUS_THRESHOLD) * 100))
}

/**
 * 채운 상단 칸 기준 3-of-each(63 보너스) 페이스 편차.
 * 상단 칸이 아직 0개면 null, 1개 이상이면 `실제 합계 - (채운 칸의 3배 기준 합)`.
 */
export function upperPace(state: State): number | null {
  let filled = 0
  let actual = 0
  let par = 0
  for (const cat of UPPER_CATEGORIES) {
    const val = state.scores[cat]
    if (val !== null) {
      filled++
      actual += val
      par += UPPER_PAR[cat]
    }
  }
  return filled === 0 ? null : actual - par
}

/** 이전 최고점 대비 격차 1줄(React state prevBest만 사용, 새 저장 키 0) */
export function bestDeltaLine(total: number, prevBest: number): string {
  if (prevBest <= 0) return `First record set · Best ${total}`
  if (total > prevBest) return `+${total - prevBest} over previous best (${prevBest})`
  if (total === prevBest) return `Tied your best (${prevBest})`
  return `${prevBest - total} behind best (${prevBest})`
}

/** 다음 목표 1줄 — 기존 최고점 미달 시 이미 넘은 구간 대신 개인 최고점 돌파를 안내한다. */
export function nextGoalLine(
  total: number,
  upper: number,
  bonus: number,
  prevBest: number | null = null,
): string {
  const hasBest = typeof prevBest === 'number' && prevBest > 0
  const belowBest = hasBest && total < prevBest

  if (bonus === 0 && upper >= 45) {
    const shy = UPPER_BONUS_THRESHOLD - upper
    if (belowBest) {
      return `Only ${shy} shy of 63 for the +35 upper bonus — grab it to beat your best (${prevBest})!`
    }
    return `Only ${shy} shy of 63 for the +35 upper bonus — chase 63 next!`
  }

  if (belowBest) {
    return bonus > 0
      ? `Next goal: beat your best (${prevBest}) — hold pairs toward Full House or Yacht.`
      : `Next goal: beat your best (${prevBest}) — chase the +35 upper bonus.`
  }

  if (total < 150) {
    return `Next goal: 150+ (${150 - total} pts away) — aim for 3 of each upper face.`
  }
  if (total < 200) {
    return `Next goal: 200+ (${200 - total} pts away) — lock the +35 upper bonus early.`
  }
  if (total < 250) {
    return `Next goal: 250+ (${250 - total} pts away) — hold pairs toward Full House or Yacht.`
  }
  return `Strong 250+ scorecard — see if you can top ${total}!`
}
