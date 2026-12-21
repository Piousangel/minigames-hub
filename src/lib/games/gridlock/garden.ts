/**
 * Gridlock 정원 리마스터 — 노을 정원 교차로 팔레트·대비 검증·차량 방향·대기 게이지·결과 요약.
 * 점수 계산(`engine.ts`)·틱 간격·저장 형식(PLAIN NUMBER)·완료 집계는 일체 변경하지 않으며,
 * 새 브라우저 저장 키도 0개다.
 */

import type { GridlockConfig, Lane, Vehicle } from './engine'

export const GL_COLORS = {
  /** 크림 정원 카드 보드 바탕 */
  boardBg: '#fff3dc',
  /** 보드 외곽선 (정원 잉크) — boardBg와 9.6:1 */
  boardBorder: '#5b3a1e',
  /** 보드 아래 입체 그림자 */
  boardShadow: '#3a2410',

  /** 교차로 모서리 정원 잔디 화단(장식) */
  meadowBg: '#dfeccf',
  meadowBorder: '#b7cca0',
  meadowLeaf: '#527c40',
  meadowFlower: '#d96b43',
  meadowPetal: '#ffc933',

  /** 일반 흙길 차선 바탕 */
  roadBg: '#f4e8d2',
  /** 일반 차선 돌담 테두리 — boardBg·roadBg와 ≥6.5:1 */
  roadBorder: '#6b4726',
  /** 일반 차선 빈 칸 돌 표식 — roadBg와 ≥5.0:1 */
  roadSlot: '#7a5430',

  /** 활성(초록 신호) 차선 바탕 */
  roadActiveBg: '#dff2d0',
  /** 활성 차선 테두리 — boardBg·roadActiveBg와 ≥6.0:1 */
  roadActiveBorder: '#1f642c',
  /** 활성 차선 진행 표식 — roadActiveBg와 ≥4.9:1 */
  roadActiveSlot: '#2c7038',

  /** 사고/시간초과 실패 차선 바탕 */
  roadFailBg: '#fbe0d8',
  /** 실패 차선 테두리 — boardBg·roadFailBg와 ≥4.9:1 */
  roadFailBorder: '#b5281e',

  /** 중앙 교차점 돌길 바탕 */
  centerBg: '#e9d8bc',
  /** 중앙 교차점 테두리 — centerBg와 ≥7.0:1 */
  centerBorder: '#5b3a1e',
  /** 중앙 교차점 횡단보도/돌무늬 — centerBg와 ≥4.8:1 */
  centerMark: '#74502d',
  /** 중앙 교차점 점유(통과 중 위험) 바탕 */
  centerBusyBg: '#ffe8b6',
  /** 중앙 교차점 점유 테두리 — boardBg·centerBusyBg와 ≥5.2:1 */
  centerBusyBorder: '#9c4a00',
  /** 중앙 교차점 충돌 바탕 */
  centerCrashBg: '#fbd9d3',
  /** 중앙 교차점 충돌 테두리 — centerCrashBg와 ≥4.7:1 */
  centerCrashBorder: '#b5281e',

  /** 차량 4상태 (이중 부호화: 색 + 형태/문양, 빨간 차/경고 충돌 0) */
  /** 1) 접근(approach): 차분한 하늘빛 정원 수레 */
  carApproachBody: '#cfe3f5',
  carApproachInk: '#1f4166',
  /** 2) 진행(active): 잎사귀 초록 정원 수레 */
  carActiveBody: '#b8e6a8',
  carActiveInk: '#174f21',
  /** 3) 정지선 대기(waiting): 해바라기 호박색 + 대기 게이지 */
  carWaitBody: '#ffd86b',
  carWaitInk: '#6b3b00',
  /** 4) 긴박(urgent): 진홍 경고 차체 + 크림 `!` 표식 + 가득 찬 게이지 */
  carUrgentBody: '#c92a20',
  carUrgentInk: '#fffaf0',
  carUrgentRim: '#5c110b',

  /** 정지선 신호등 */
  signalGo: '#1f642c',
  signalGoLamp: '#3ca34b',
  signalStop: '#9e2e1d',
  stopLine: '#fffdf7',

  /** 정지선 대기 진행 게이지 (트랙 vs 채움 ≥4.0:1) */
  gaugeTrack: '#e4d1b0',
  gaugeWaitFill: '#8f4700',
  gaugeUrgentFill: '#b5281e',

  /** 정원 잉크 글자 */
  inkDeep: '#3a2410',
  ink: '#5b3a1e',
  inkSoft: '#6b4423',

  /** 상단 상태 띠 / 일시정지 / 신기록 배지 / 리셋 확인 */
  statusReadyBg: '#e2f1d6',
  statusReadyInk: '#1b5125',
  statusReadyBorder: '#2c7038',

  statusBusyBg: '#ffebc2',
  statusBusyInk: '#783c00',
  statusBusyBorder: '#9c4a00',

  statusPauseBg: '#ffdf8c',
  statusPauseInk: '#4d2b00',
  statusPauseBorder: '#7a4400',

  statusFailBg: '#fbd9d3',
  statusFailInk: '#8c1d15',
  statusFailBorder: '#b5281e',

  newBestBg: '#ffe28a',
  newBestInk: '#4a2b00',
  newBestBorder: '#8c5a00',

  dangerBg: '#b83227',
  dangerInk: '#fffaf0',
  keepBg: '#fffdf7',

  /** 차선 끝 입력 키캡 (배경·테두리·잉크 대비 ≥ 4.5:1, 도로 진행 화살표와 시각 분리) */
  keycapBg: '#fffdf7',
  keycapBorder: '#6b4726',
  keycapInk: '#3a2410',
  keycapActiveBg: '#f2fae8',
  keycapActiveBorder: '#1f642c',
  keycapActiveInk: '#174f21',
  keycapFailBg: '#fff4f0',
  keycapFailBorder: '#b5281e',
  keycapFailInk: '#8c1d15',

  /** 보드 내부 교차로 중앙 +1 득점 팝업 배지 (ink vs bg ≥ 10:1) */
  scoreFloatBg: '#ffe28a',
  scoreFloatBorder: '#5b3a1e',
  scoreFloatInk: '#3a2410',
} as const

/** 각 차선에서 차량이 교차로를 향해 바라보는 SVG 회전각(0° = 위쪽/북향 기준) */
export const LANE_TRAVEL_DEG: Record<Lane, number> = {
  N: 180, // 북쪽 차선 → 아래(남)로 진입
  S: 0, // 남쪽 차선 → 위(북)로 진입
  W: 90, // 서쪽 차선 → 오른쪽(동)으로 진입
  E: 270, // 동쪽 차선 → 왼쪽(서)으로 진입
}

/** `W`(West) vs `WASD` 인지 충돌을 없애는 방향 화살표 표기 */
export const LANE_ARROW: Record<Lane, string> = {
  N: '↑',
  S: '↓',
  W: '←',
  E: '→',
}

/** 차선 전환 시 방향별 미세 피치 변화 */
export const LANE_PITCH: Record<Lane, number> = {
  N: 1.08,
  E: 1.02,
  S: 0.94,
  W: 0.98,
}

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

/** 정지선 대기 진행률 (0..100%). 정지선 밖이면 0. */
export function waitProgressPercent(v: Pick<Vehicle, 'distance' | 'waitTicks'>, cfg: Pick<GridlockConfig, 'maxWaitTicks'>): number {
  if (v.distance !== 1 || cfg.maxWaitTicks <= 0) return 0
  if (v.waitTicks <= 0) return 0
  return Math.min(100, Math.round((v.waitTicks / cfg.maxWaitTicks) * 100))
}

/** 이전 최고점 대비 격차 1줄 (React state prevBest만 사용, 새 저장 키 0) */
export function bestDeltaLine(score: number, prevBest: number): string {
  if (prevBest <= 0) {
    return score > 0 ? `First record set · Best ${score}` : 'First run — let a car cross to set a best'
  }
  if (score > prevBest) return `+${score - prevBest} over previous best (${prevBest})`
  if (score === prevBest) return `Tied your best (${prevBest})`
  return `${prevBest - score} behind best (${prevBest})`
}

const SCORE_MILESTONES = [10, 25, 50, 100] as const

export type GridlockFailCause = 'crash' | 'timeout' | null

/** 패배 원인별 맞춤 코칭 1줄 (충돌 vs 대기 시간 초과 모순 방지) */
export function coachingTip(failCause: GridlockFailCause): string {
  if (failCause === 'timeout') {
    return 'Switch to urgent lanes before their wait bar runs out.'
  }
  return 'Wait for the crossing to clear before switching lanes.'
}

/**
 * 다음 목표 + 패배 원인 맞춤 코칭 1줄.
 * - 기존 최고점 이하(미달/동점)일 때는 기존 기록보다 낮은 과거 구간(예: Best 25인데 10+)을 제시하지 않고
 *   항상 `prevBest + 1` 신기록 목표를 제시한다.
 * - `failCause`가 주어지면 원인(crash vs timeout)에 맞는 코칭 문구로 분기한다.
 */
export function nextGoalLine(score: number, prevBest: number, failCause?: GridlockFailCause): string {
  const tip = failCause ? coachingTip(failCause) : null

  if (prevBest > 0 && score <= prevBest) {
    const need = prevBest - score + 1
    return tip
      ? `Next goal: ${need} more for a new best (${prevBest + 1}) — ${tip}`
      : `Next goal: ${need} more for a new best (${prevBest + 1}).`
  }

  for (const target of SCORE_MILESTONES) {
    if (score < target) {
      const diff = target - score
      if (tip) return `Next goal: ${target}+ (${diff} more) — ${tip}`
      if (target === 10) return `Next goal: 10+ (${diff} more) — Wait for the crossing to clear before switching lanes.`
      if (target === 25) return `Next goal: 25+ (${diff} more) — Switch to urgent lanes before their wait bar runs out.`
      if (target === 50) return `Next goal: 50+ (${diff} more) — Traffic speeds up every 5 cars.`
      return `Next goal: 100+ (${diff} more) — Stay calm at top spawn pace.`
    }
  }

  return tip
    ? `100+ crossing run — Top ${score}: ${tip}`
    : `100+ crossing run — see if you can top ${score}!`
}
