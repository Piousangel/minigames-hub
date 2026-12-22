/**
 * Flappy 정원 하늘 종이 판 리마스터 단일 진실 공급원(SSOT):
 * - 크림·보태니컬 정원 종이 판 팔레트(DOM·HUD·메달·오버레이) 및 WCAG 2.1 + Machado CVD 대비 검산
 * - 4시간대 정원 하늘 전환 (0–9 아침 정원 → 10–19 골든 아워 → 20–29 보랏빛 황혼 → 30+ 별빛 정원 밤)
 * - 4단계 순수 메달 티어 (Bronze 5+ · Silver 15+ · Gold 30+ · Platinum 50+)
 * - 완만한 점진 난이도 곡선 (초반 넉넉한 갭 → 15+ 완만한 상하 리듬 기둥 → 공정한 상한 캡)
 * - 반응형 논리 가로 시야(데스크톱 520×400 · 모바일 360×400), 파티클·스파클 링·캔버스 일러스트 렌더러
 */

import {
  BIRD_R,
  FIELD_H,
  FLAP_IMPULSE,
  GRAVITY,
  MAX_FALL,
  PIPE_W,
  type Rng,
} from './engine'

/** 게임오버 직후 오탭 재시작 차단 오버레이 쉴드(ms) */
export const OVERLAY_SHIELD_MS = 400

/** 포인터 입력 직후 compat click 이중/오발화 차단 창(ms) */
export const POINTER_COMPAT_CLICK_MS = 500

/** 프레임 드롭·탭 전환 순간이동 방지 dt 클램프 (60fps 기준 최대 2프레임 ≈ 33.3ms) */
export const MAX_DT_FRAMES = 2.0

/** 논리 세로 높이(engine.ts FIELD_H와 일치) 및 데스크톱/모바일 논리 가로 폭 */
export const GARDEN_FIELD_H = FIELD_H // 400
export const GARDEN_DESKTOP_W = 540
export const GARDEN_MOBILE_W = 340
export const GARDEN_MIN_W = 320

/** 상단 정원 격자 천장 경계 & 하단 잔디·돌담 지면 */
export const CEILING_Y = 8
export const GROUND_H = 38
export const GROUND_Y = GARDEN_FIELD_H - GROUND_H // 362

/** 새 외형 반경 및 공정한 아케이드 충돌 판정 반경 */
export const GARDEN_BIRD_R = BIRD_R // 13
export const GARDEN_HITBOX_R = 11
export const GARDEN_PIPE_W = PIPE_W // 58

/** 파이프 갭 안전 여백 및 연속 파이프 간 최대 수직 편차(불가능한 점프 방지) */
export const GARDEN_GAP_MARGIN = 36
export const MAX_GAP_DELTA = 118

/** 반응형 논리 폭 기준 새의 가로 위치 (데스크톱에서 전방 2.5~3개 기둥 시야 확보) */
export function birdXForWidth(fieldW: number): number {
  return fieldW >= 460 ? 118 : 94
}

/** DOM · HUD · 보드 액자 · 버튼 · 오버레이 정원 종이 판 팔레트 (GameFlappy.tsx 내 하드코딩 색 0건) */
export const FLAPPY_COLORS = {
  /** 종이 판 배경 & 보드 나무 액자 */
  paperBg: '#fffaf0',
  boardFrameBg: '#ead9b7',
  boardOuterBorder: '#4a2e16',
  boardShadow: '#3a2410',

  /** 정원 잉크 & 상단 44px 1행 HUD 칩 */
  inkDeep: '#3a2410',
  ink: '#5b3a1e',
  inkSoft: '#633d1e',
  pillBg: '#fffdf7',
  pillBorder: '#5b3a1e',

  /** 버튼 & 포커스 링 */
  btnBg: '#fffdf7',
  btnBorder: '#5b3a1e',
  btnInk: '#3a2410',
  btnActiveBg: '#f3d9aa',
  btnActiveBorder: '#4a2e16',
  btnActiveInk: '#3a2410',
  btnDisabledBg: '#efe2c7',
  btnDisabledBorder: '#6b4423',
  btnDisabledInk: '#4a2e16',
  primaryBtnBg: '#b3431f',
  primaryBtnInk: '#fffdf7',
  primaryBtnShadow: '#6d250d',
  focusRing: '#b3431f',
  focusRingLight: '#fffaf0',
  focusRingDark: '#1c1209',

  /** 배지 & 오버레이 */
  badgeBestBg: '#8c2d19',
  badgeBestInk: '#fffdf7',
  readyPillBg: '#fffaf0',
  readyPillBorder: '#4a2e16',
  readyPillShadow: '#3a2410',
  readyPillInk: '#3a2410',
  readyPillSubInk: '#633d1e',
  overlayBackdrop: 'rgba(30, 19, 10, 0.56)',
  overlayGoalInk: '#7c3b0c',
  modalBg: '#fff8ea',
  modalBorder: '#4a2e16',
  modalShadow: '#3a2410',
  cardSubBg: '#f7ecda',
  cardSubBorder: '#d6be92',

  /** 메달 티어별 칩 팔레트 (전 티어 텍스트 ≥ 4.5:1 · 아이콘 ≥ 3.5:1 on pillBg & badgeBg, Normal+CVD) */
  medalNoneBg: '#efe2c7',
  medalNoneBorder: '#6b4423',
  medalNoneInk: '#3a2410',
  medalNoneIcon: '#8c4716',

  medalBronzeBg: '#f7e2cc',
  medalBronzeBorder: '#8c4716',
  medalBronzeInk: '#4a2208',
  medalBronzeIcon: '#8f4714',

  medalSilverBg: '#e8edf2',
  medalSilverBorder: '#475569',
  medalSilverInk: '#1e293b',
  medalSilverIcon: '#475569',

  medalGoldBg: '#fef0c3',
  medalGoldBorder: '#855508',
  medalGoldInk: '#422804',
  medalGoldIcon: '#7d4d03',

  medalPlatinumBg: '#e0f2fe',
  medalPlatinumBorder: '#1d5b85',
  medalPlatinumInk: '#0f2e47',
  medalPlatinumIcon: '#1d5b85',

  /** 게임오버 축하 정원 꽃잎·별빛 장식 (모달 배경 대비 ≥ 3.0:1, Normal+CVD) */
  celebrationCoral: '#c24927',
  celebrationGold: '#9c6306',
  celebrationLeaf: '#2e6b4a',
  celebrationSky: '#2b6cb0',

  /** 충돌 임팩트 기본 링(테마별 crashRing/crashRingOuter 우선 사용) */
  crashRing: '#9e1914',
  crashFlash: '#fffaf0',
} as const

export type TimeOfDayId = 'morning' | 'golden' | 'twilight' | 'night'

export interface TimeTheme {
  id: TimeOfDayId
  label: string
  minScore: number
  isDark: boolean
  skyTop: string
  skyMid: string
  skyBot: string
  celestialFill: string
  celestialGlow: string
  starColor: string
  cloudFill: string
  cloudShade: string
  hillFar: string
  hillMid: string
  ceilingFill: string
  ceilingAccent: string
  pipeBody: string
  pipeHighlight: string
  pipeShade: string
  pipeCap: string
  pipeCapHighlight: string
  pipeOutline: string
  vineLeaf: string
  birdBody: string
  birdHighlight: string
  birdBelly: string
  birdWing: string
  birdBeak: string
  birdOutline: string
  birdEyeBg: string
  birdPupil: string
  groundGrass: string
  groundGrassHighlight: string
  groundTopEdge: string
  groundSoil: string
  groundStone: string
  groundMortar: string
  scoreInk: string
  scoreOutline: string
  scorePillBg: string
  scorePillBorder: string
  scorePillShadow: string
  crashRing: string
  crashRingOuter: string
  sparkleColor: string
  sparkleAccent: string
  featherColor: string
}

/** 4단계 정원 하늘 테마 (0–9 아침 → 10–19 골든 아워 → 20–29 보랏빛 황혼 → 30+ 별빛 밤) */
export const TIME_THEMES: readonly TimeTheme[] = [
  {
    id: 'morning',
    label: 'Morning',
    minScore: 0,
    isDark: false,
    skyTop: '#cfe8f5',
    skyMid: '#e7f2e6',
    skyBot: '#faf0d7',
    celestialFill: '#ffe58f',
    celestialGlow: 'rgba(255, 229, 143, 0.35)',
    starColor: '#fffaf0',
    cloudFill: '#fffdf7',
    cloudShade: '#dce9ee',
    hillFar: '#d2e7d0',
    hillMid: '#bed9bc',
    ceilingFill: '#4a2e16',
    ceilingAccent: '#7c5330',
    pipeBody: '#23593e',
    pipeHighlight: '#367856',
    pipeShade: '#183f2b',
    pipeCap: '#8f3317',
    pipeCapHighlight: '#b84c2a',
    pipeOutline: '#1c1209',
    vineLeaf: '#68b874',
    birdBody: '#174f8f',
    birdHighlight: '#245fa3',
    birdBelly: '#fffaf0',
    birdWing: '#0f3666',
    birdBeak: '#f59e0b',
    birdOutline: '#122033',
    birdEyeBg: '#fffdf7',
    birdPupil: '#121212',
    groundGrass: '#23593e',
    groundGrassHighlight: '#3b8059',
    groundTopEdge: '#1a2e1f',
    groundSoil: '#7a5233',
    groundStone: '#996c48',
    groundMortar: '#5c3c22',
    scoreInk: '#241509',
    scoreOutline: '#fffaf0',
    scorePillBg: '#fffaf0',
    scorePillBorder: '#5b3a1e',
    scorePillShadow: 'rgba(36, 21, 9, 0.22)',
    crashRing: '#9e1914',
    crashRingOuter: '#fffaf0',
    sparkleColor: '#9e3514',
    sparkleAccent: '#854d0e',
    featherColor: '#245fa3',
  },
  {
    id: 'golden',
    label: 'Golden Hour',
    minScore: 10,
    isDark: false,
    skyTop: '#f6c286',
    skyMid: '#fae0b0',
    skyBot: '#fef0d2',
    celestialFill: '#fff5cc',
    celestialGlow: 'rgba(255, 245, 204, 0.45)',
    starColor: '#fffaf0',
    cloudFill: '#fff7e6',
    cloudShade: '#f5d9b0',
    hillFar: '#fae1b4',
    hillMid: '#f2cf94',
    ceilingFill: '#3d210e',
    ceilingAccent: '#734424',
    pipeBody: '#1f543a',
    pipeHighlight: '#317352',
    pipeShade: '#153b28',
    pipeCap: '#7a2912',
    pipeCapHighlight: '#a64123',
    pipeOutline: '#1c1209',
    vineLeaf: '#85c97a',
    birdBody: '#154a87',
    birdHighlight: '#1e5899',
    birdBelly: '#fffaf0',
    birdWing: '#0d315c',
    birdBeak: '#f59e0b',
    birdOutline: '#122033',
    birdEyeBg: '#fffdf7',
    birdPupil: '#121212',
    groundGrass: '#1f543a',
    groundGrassHighlight: '#377a54',
    groundTopEdge: '#1a2e1f',
    groundSoil: '#6e4529',
    groundStone: '#8c5d3b',
    groundMortar: '#4d2f1a',
    scoreInk: '#241509',
    scoreOutline: '#fffaf0',
    scorePillBg: '#fffaf0',
    scorePillBorder: '#4a2e16',
    scorePillShadow: 'rgba(36, 21, 9, 0.22)',
    crashRing: '#961712',
    crashRingOuter: '#fffaf0',
    sparkleColor: '#8c2d19',
    sparkleAccent: '#154a87',
    featherColor: '#1e5899',
  },
  {
    id: 'twilight',
    label: 'Twilight',
    minScore: 20,
    isDark: true,
    skyTop: '#342754',
    skyMid: '#49345e',
    skyBot: '#583b66',
    celestialFill: '#fff3cc',
    celestialGlow: 'rgba(255, 243, 204, 0.25)',
    starColor: '#fff6d6',
    cloudFill: '#785a87',
    cloudShade: '#5d426b',
    hillFar: '#3b2a52',
    hillMid: '#291d3b',
    ceilingFill: '#f0d5a8',
    ceilingAccent: '#c9a671',
    pipeBody: '#e0c79b',
    pipeHighlight: '#f2dfb8',
    pipeShade: '#cfb382',
    pipeCap: '#f5d89a',
    pipeCapHighlight: '#fff0c9',
    pipeOutline: '#1f1526',
    vineLeaf: '#8cc78a',
    birdBody: '#f7d060',
    birdHighlight: '#ffe899',
    birdBelly: '#fffaf0',
    birdWing: '#d99a1e',
    birdBeak: '#e85d2a',
    birdOutline: '#241509',
    birdEyeBg: '#fffdf7',
    birdPupil: '#1a120a',
    groundGrass: '#bed9a0',
    groundGrassHighlight: '#d9ecc2',
    groundTopEdge: '#f0f5e1',
    groundSoil: '#4a3628',
    groundStone: '#6b513e',
    groundMortar: '#2e2017',
    scoreInk: '#fffaf0',
    scoreOutline: '#1b1129',
    scorePillBg: '#1b1129',
    scorePillBorder: '#f2dfb8',
    scorePillShadow: 'rgba(10, 8, 22, 0.45)',
    crashRing: '#ffb8a8',
    crashRingOuter: '#1c1209',
    sparkleColor: '#ffe082',
    sparkleAccent: '#fffaf0',
    featherColor: '#ffe899',
  },
  {
    id: 'night',
    label: 'Starry Night',
    minScore: 30,
    isDark: true,
    skyTop: '#141d38',
    skyMid: '#1f2e54',
    skyBot: '#2e426e',
    celestialFill: '#fff7d6',
    celestialGlow: 'rgba(255, 247, 214, 0.28)',
    starColor: '#fff9e0',
    cloudFill: '#2f436e',
    cloudShade: '#223254',
    hillFar: '#1d2d45',
    hillMid: '#132033',
    ceilingFill: '#ebd2a0',
    ceilingAccent: '#bfa06b',
    pipeBody: '#e0c79b',
    pipeHighlight: '#f2dfb8',
    pipeShade: '#cfb382',
    pipeCap: '#f5d89a',
    pipeCapHighlight: '#fff0c9',
    pipeOutline: '#0d1424',
    vineLeaf: '#88c990',
    birdBody: '#f7d060',
    birdHighlight: '#ffe899',
    birdBelly: '#fffaf0',
    birdWing: '#d99a1e',
    birdBeak: '#e85d2a',
    birdOutline: '#1c1209',
    birdEyeBg: '#fffdf7',
    birdPupil: '#1a120a',
    groundGrass: '#a8d494',
    groundGrassHighlight: '#c8ebb8',
    groundTopEdge: '#e6f5dc',
    groundSoil: '#362a22',
    groundStone: '#544337',
    groundMortar: '#211914',
    scoreInk: '#fffaf0',
    scoreOutline: '#0b1021',
    scorePillBg: '#0e152b',
    scorePillBorder: '#f2dfb8',
    scorePillShadow: 'rgba(6, 10, 22, 0.5)',
    crashRing: '#ffb8a8',
    crashRingOuter: '#0d1424',
    sparkleColor: '#ffe082',
    sparkleAccent: '#fffaf0',
    featherColor: '#ffe899',
  },
] as const

export function timeThemeForScore(score: number): TimeTheme {
  if (score >= 30) return TIME_THEMES[3]
  if (score >= 20) return TIME_THEMES[2]
  if (score >= 10) return TIME_THEMES[1]
  return TIME_THEMES[0]
}

export type MedalTier = 'bronze' | 'silver' | 'gold' | 'platinum'

export interface MedalSpec {
  tier: MedalTier
  label: string
  shortLabel: string
  threshold: number
  bg: string
  border: string
  ink: string
  icon: string
}

export const MEDAL_TIERS: readonly MedalSpec[] = [
  {
    tier: 'bronze',
    label: 'Bronze',
    shortLabel: 'BRZ',
    threshold: 5,
    bg: FLAPPY_COLORS.medalBronzeBg,
    border: FLAPPY_COLORS.medalBronzeBorder,
    ink: FLAPPY_COLORS.medalBronzeInk,
    icon: FLAPPY_COLORS.medalBronzeIcon,
  },
  {
    tier: 'silver',
    label: 'Silver',
    shortLabel: 'SLV',
    threshold: 15,
    bg: FLAPPY_COLORS.medalSilverBg,
    border: FLAPPY_COLORS.medalSilverBorder,
    ink: FLAPPY_COLORS.medalSilverInk,
    icon: FLAPPY_COLORS.medalSilverIcon,
  },
  {
    tier: 'gold',
    label: 'Gold',
    shortLabel: 'GLD',
    threshold: 30,
    bg: FLAPPY_COLORS.medalGoldBg,
    border: FLAPPY_COLORS.medalGoldBorder,
    ink: FLAPPY_COLORS.medalGoldInk,
    icon: FLAPPY_COLORS.medalGoldIcon,
  },
  {
    tier: 'platinum',
    label: 'Platinum',
    shortLabel: 'PLT',
    threshold: 50,
    bg: FLAPPY_COLORS.medalPlatinumBg,
    border: FLAPPY_COLORS.medalPlatinumBorder,
    ink: FLAPPY_COLORS.medalPlatinumInk,
    icon: FLAPPY_COLORS.medalPlatinumIcon,
  },
] as const

/** 현재 점수로 획득한 최고 메달 (5점 미만이면 null) */
export function medalForScore(score: number): MedalSpec | null {
  for (let i = MEDAL_TIERS.length - 1; i >= 0; i--) {
    if (score >= MEDAL_TIERS[i].threshold) return MEDAL_TIERS[i]
  }
  return null
}

export interface NextMedalInfo {
  spec: MedalSpec
  remaining: number
}

/** 다음 목표 메달과 남은 점수 (50점 이상 Platinum 달성 시 null) */
export function nextMedalForScore(score: number): NextMedalInfo | null {
  for (const spec of MEDAL_TIERS) {
    if (score < spec.threshold) {
      return { spec, remaining: spec.threshold - score }
    }
  }
  return null
}

export interface DifficultyProfile {
  gap: number
  speed: number
  spacing: number
  oscAmp: number
  oscSpeed: number
}

function lerp(a: number, b: number, t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return a + (b - a) * c
}

/**
 * 점수 기반 완만한 점진 난이도 곡선:
 * - 0–4점: 초보자 친화적 넉넉한 갭(138px), 안정 속도(2.55)
 * - 5–14점: 갭 138→122px, 속도 2.55→2.95 완만 상승
 * - 15–29점: 갭 122→112px, 속도 2.95→3.35 + 완만한 상하 리듬 기둥(최대 ±16px)
 * - 30–50+: 갭 112→106px 캡, 속도 3.35→3.65 캡, 리듬 진폭 22px 캡
 */
export function difficultyForScore(score: number): DifficultyProfile {
  const s = Math.max(0, score)
  if (s < 5) {
    return { gap: 138, speed: 2.55, spacing: 205, oscAmp: 0, oscSpeed: 0 }
  }
  if (s < 15) {
    const t = (s - 5) / 10
    return {
      gap: Math.round(lerp(138, 122, t)),
      speed: Number(lerp(2.55, 2.95, t).toFixed(3)),
      spacing: Math.round(lerp(205, 198, t)),
      oscAmp: 0,
      oscSpeed: 0,
    }
  }
  if (s < 30) {
    const t = (s - 15) / 15
    return {
      gap: Math.round(lerp(122, 112, t)),
      speed: Number(lerp(2.95, 3.35, t).toFixed(3)),
      spacing: Math.round(lerp(198, 192, t)),
      oscAmp: Number(lerp(6, 16, t).toFixed(1)),
      oscSpeed: 0.022,
    }
  }
  const t = Math.min(1, (s - 30) / 20)
  return {
    gap: Math.round(lerp(112, 106, t)),
    speed: Number(lerp(3.35, 3.65, t).toFixed(3)),
    spacing: Math.round(lerp(192, 188, t)),
    oscAmp: Number(lerp(16, 22, t).toFixed(1)),
    oscSpeed: 0.026,
  }
}

export interface GardenPipe {
  x: number
  baseGapY: number
  gapY: number
  gap: number
  scored: boolean
  oscAmp: number
  oscPhase: number
  oscSpeed: number
}

export interface GardenParticle {
  x: number
  y: number
  vx: number
  vy: number
  life: number // 1 → 0
  size: number
  rot: number
  vrot: number
  kind: 'feather' | 'puff' | 'sparkle'
}

export interface ScoreRing {
  x: number
  y: number
  life: number // 1 → 0
  radius: number
}

export interface GardenFlappyEvents {
  scored: boolean
  crashed: boolean
  flapped: boolean
}

export interface GardenFlappyState {
  fieldW: number
  birdX: number
  y: number
  vy: number
  pipes: GardenPipe[]
  nextPipeIndex: number
  score: number
  over: boolean
  scroll: number
  tick: number
  wingTimer: number
  scorePop: number
  particles: GardenParticle[]
  rings: ScoreRing[]
  events: GardenFlappyEvents
}

const NO_EVENTS: GardenFlappyEvents = { scored: false, crashed: false, flapped: false }

/** 연속 파이프 간 도달 가능성·상하 진동 여유를 모두 보장하는 갭 위치 생성 */
export function pickGardenGapY(
  gap: number,
  oscAmp: number,
  prevBaseGapY: number | null,
  rng: Rng,
): number {
  const minY = CEILING_Y + GARDEN_GAP_MARGIN + oscAmp
  const maxY = GROUND_Y - GARDEN_GAP_MARGIN - gap - oscAmp
  if (maxY <= minY) return Math.round((CEILING_Y + GROUND_Y - gap) / 2)

  let lo = minY
  let hi = maxY
  if (prevBaseGapY !== null) {
    lo = Math.max(minY, prevBaseGapY - MAX_GAP_DELTA)
    hi = Math.min(maxY, prevBaseGapY + MAX_GAP_DELTA)
  }
  return lo + rng() * Math.max(0, hi - lo)
}

export function spawnGardenPipe(
  x: number,
  score: number,
  pipeIndex: number,
  prevBaseGapY: number | null,
  rng: Rng,
): GardenPipe {
  const diff = difficultyForScore(score)
  // 15점 이상에서 단조 증가 pipeIndex 기준 홀수 기둥에만 결정론적 교차 위상(0 ↔ π) 상하 리듬 부여
  const oscillates = diff.oscAmp > 0 && pipeIndex % 2 === 1
  const amp = oscillates ? diff.oscAmp : 0
  const baseGapY = pickGardenGapY(diff.gap, amp, prevBaseGapY, rng)
  const oscPhase = oscillates ? (Math.floor(pipeIndex / 2) % 2 === 0 ? 0 : Math.PI) : 0
  const gapY = baseGapY + (amp > 0 ? Math.sin(oscPhase) * amp : 0)
  return {
    x,
    baseGapY,
    gapY,
    gap: diff.gap,
    scored: false,
    oscAmp: amp,
    oscPhase,
    oscSpeed: oscillates ? diff.oscSpeed : 0,
  }
}

export function createGardenFlappy(fieldW: number = GARDEN_DESKTOP_W): GardenFlappyState {
  const safeW = Math.max(GARDEN_MIN_W, Math.round(fieldW))
  const birdX = birdXForWidth(safeW)
  const midY = Math.round((CEILING_Y + GROUND_Y) / 2)
  // 초기 ready 화면에서도 전방에 정원 기둥 실루엣이 자연스럽게 보이도록 첫 기둥을 여유 거리에 미리 배치
  const previewPipe: GardenPipe = {
    x: safeW - 72,
    baseGapY: midY - 69,
    gapY: midY - 69,
    gap: 138,
    scored: false,
    oscAmp: 0,
    oscPhase: 0,
    oscSpeed: 0,
  }
  return {
    fieldW: safeW,
    birdX,
    y: midY,
    vy: 0,
    pipes: [previewPipe],
    nextPipeIndex: 1,
    score: 0,
    over: false,
    scroll: 0,
    tick: 0,
    wingTimer: 0,
    scorePop: 0,
    particles: [],
    rings: [],
    events: NO_EVENTS,
  }
}

export function resizeGardenField(state: GardenFlappyState, nextFieldW: number): GardenFlappyState {
  const safeW = Math.max(GARDEN_MIN_W, Math.round(nextFieldW))
  if (safeW === state.fieldW) return state
  const nextBirdX = birdXForWidth(safeW)
  if (state.tick === 0 && state.pipes.length === 1 && !state.over) {
    return {
      ...state,
      fieldW: safeW,
      birdX: nextBirdX,
      pipes: [{ ...state.pipes[0], x: safeW - 72 }],
    }
  }
  const dx = nextBirdX - state.birdX
  return {
    ...state,
    fieldW: safeW,
    birdX: nextBirdX,
    pipes: state.pipes.map((p) => ({ ...p, x: p.x + dx })),
  }
}

function hitsGardenPipe(birdX: number, y: number, pipe: GardenPipe): boolean {
  const overlapsX = birdX + GARDEN_HITBOX_R > pipe.x && birdX - GARDEN_HITBOX_R < pipe.x + GARDEN_PIPE_W
  if (!overlapsX) return false
  const throughGap = y - GARDEN_HITBOX_R >= pipe.gapY && y + GARDEN_HITBOX_R <= pipe.gapY + pipe.gap
  return !throughGap
}

export interface GardenStepInput {
  dt: number
  flap: boolean
  reducedMotion?: boolean
}

export function stepGardenFlappy(
  state: GardenFlappyState,
  input: GardenStepInput,
  rng: Rng,
): GardenFlappyState {
  if (state.over) return state
  const dt = Math.max(0, Math.min(MAX_DT_FRAMES, input.dt))
  const reduced = Boolean(input.reducedMotion)
  const diff = difficultyForScore(state.score)

  // 물리 적분 (classic Flappy 리듬 유지)
  let vy = input.flap ? -FLAP_IMPULSE : state.vy
  vy += GRAVITY * dt
  if (vy > MAX_FALL) vy = MAX_FALL

  const y = state.y + vy * dt
  const tick = state.tick + dt
  const scroll = state.scroll + diff.speed * dt

  // 파이프 스크롤 + 상하 리듬 갱신 + 좌측 퇴장 정리
  let pipes: GardenPipe[] = state.pipes
    .map((p) => {
      const nextPhase = p.oscPhase + p.oscSpeed * dt
      const gapY = p.oscAmp > 0 ? p.baseGapY + Math.sin(nextPhase) * p.oscAmp : p.baseGapY
      return {
        ...p,
        x: p.x - diff.speed * dt,
        oscPhase: nextPhase,
        gapY,
      }
    })
    .filter((p) => p.x + GARDEN_PIPE_W + 8 > 0)

  // 우측 시야 채우기 (단조 증가 nextPipeIndex로 점수·퇴장 시점과 무관하게 패리티 드리프트 0)
  let nextPipeIndex = state.nextPipeIndex
  while (true) {
    const last = pipes.length > 0 ? pipes[pipes.length - 1] : null
    if (!last) {
      pipes = [...pipes, spawnGardenPipe(state.fieldW + 24, state.score, nextPipeIndex++, null, rng)]
      continue
    }
    if (last.x <= state.fieldW - diff.spacing + 36) {
      pipes = [
        ...pipes,
        spawnGardenPipe(last.x + diff.spacing, state.score, nextPipeIndex++, last.baseGapY, rng),
      ]
      continue
    }
    break
  }

  // 점수 판정 + 통과 스파클 링
  let score = state.score
  let scored = false
  let rings = state.rings
    .map((r) => ({ ...r, life: r.life - 0.038 * dt, radius: r.radius + 1.45 * dt }))
    .filter((r) => r.life > 0)

  // 깃털 · 공기 파동 · 통과 스파클 파티클 (reducedMotion 시 0개)
  let particles: GardenParticle[] = reduced
    ? []
    : state.particles
        .map((pt) => ({
          ...pt,
          x: pt.x + pt.vx * dt,
          y: pt.y + pt.vy * dt,
          vy: pt.vy + (pt.kind === 'sparkle' ? 0.035 : 0.08) * dt,
          rot: pt.rot + pt.vrot * dt,
          life: pt.life - (pt.kind === 'sparkle' ? 0.032 : 0.048) * dt,
        }))
        .filter((pt) => pt.life > 0)

  pipes = pipes.map((p) => {
    if (!p.scored && p.x + GARDEN_PIPE_W < state.birdX) {
      score += 1
      scored = true
      if (!reduced) {
        const popY = Math.max(CEILING_Y + 34, y - 6)
        rings = [...rings, { x: state.birdX, y: popY, life: 1, radius: GARDEN_BIRD_R + 4 }]
        const sparkleBurst: GardenParticle[] = Array.from({ length: 6 }, (_, i) => {
          const angle = (Math.PI * 2 * i) / 6 + (i % 2 === 0 ? 0.2 : -0.15)
          const speed = 1.85 + (i % 3) * 0.6
          return {
            x: state.birdX,
            y: popY,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 0.75,
            life: 1,
            size: i % 2 === 0 ? 6.4 : 4.8,
            rot: angle,
            vrot: (i % 2 === 0 ? 1 : -1) * 0.14,
            kind: 'sparkle',
          }
        })
        particles = [...particles, ...sparkleBurst].slice(-34)
      }
      return { ...p, scored: true }
    }
    return p
  })

  if (input.flap && !reduced) {
    const burst: GardenParticle[] = [
      {
        x: state.birdX - 10,
        y: y + 4,
        vx: -1.6 - rng() * 0.9,
        vy: 0.6 + (rng() - 0.5) * 1.4,
        life: 1,
        size: 5.5,
        rot: (rng() - 0.5) * 1.2,
        vrot: (rng() - 0.5) * 0.16,
        kind: 'feather',
      },
      {
        x: state.birdX - 8,
        y: y + 7,
        vx: -1.2 - rng() * 0.7,
        vy: 1.2 + rng() * 0.8,
        life: 0.9,
        size: 4.2,
        rot: 0,
        vrot: 0,
        kind: 'puff',
      },
      {
        x: state.birdX - 12,
        y: y + 2,
        vx: -2.0 - rng() * 0.6,
        vy: -0.3 + (rng() - 0.5) * 0.8,
        life: 0.85,
        size: 3.6,
        rot: 0,
        vrot: 0,
        kind: 'puff',
      },
    ]
    particles = [...particles, ...burst].slice(-28)
  }

  // 충돌 판정 (지면 · 천장 · 정원 기둥)
  const hitGround = y + GARDEN_HITBOX_R >= GROUND_Y
  const hitCeiling = y - GARDEN_HITBOX_R <= CEILING_Y
  const hitPipe = pipes.some((p) => hitsGardenPipe(state.birdX, y, p))
  const over = hitGround || hitCeiling || hitPipe
  const clampedY = hitGround ? GROUND_Y - GARDEN_HITBOX_R : hitCeiling ? CEILING_Y + GARDEN_HITBOX_R : y

  return {
    ...state,
    y: clampedY,
    vy,
    pipes,
    nextPipeIndex,
    score,
    over,
    scroll,
    tick,
    wingTimer: input.flap ? 9 : Math.max(0, state.wingTimer - dt),
    scorePop: scored ? 1 : Math.max(0, state.scorePop - 0.08 * dt),
    particles,
    rings,
    events: { scored, crashed: over, flapped: input.flap },
  }
}

export type FlappyUiPhase = 'ready' | 'playing' | 'paused' | 'over'

export function statusHintCopy(phase: FlappyUiPhase): { mobile: string; desktop: string } {
  switch (phase) {
    case 'ready':
      return {
        mobile: 'Medals at 5 · 15 · 30 · 50 gaps',
        desktop: 'Space, ↑, or W to flap · P pauses',
      }
    case 'playing':
      return {
        mobile: 'Tap anywhere to flap',
        desktop: 'Click, Space, or ↑ to flap · P pauses',
      }
    case 'paused':
      return {
        mobile: 'Paused · Tap Resume to continue',
        desktop: 'Paused · Press P or click Resume',
      }
    case 'over':
      return {
        mobile: 'Tap Play again for another flight',
        desktop: 'Click Play again for another flight',
      }
  }
}

// ---- Canvas rendering helpers ----

const NIGHT_STARS: readonly { fx: number; fy: number; r: number; phase: number }[] = [
  { fx: 0.08, fy: 0.14, r: 1.4, phase: 0.2 },
  { fx: 0.16, fy: 0.28, r: 1.1, phase: 1.4 },
  { fx: 0.23, fy: 0.11, r: 1.7, phase: 2.5 },
  { fx: 0.34, fy: 0.22, r: 1.2, phase: 0.7 },
  { fx: 0.68, fy: 0.15, r: 1.5, phase: 1.9 },
  { fx: 0.77, fy: 0.26, r: 1.2, phase: 3.1 },
  { fx: 0.86, fy: 0.12, r: 1.8, phase: 0.4 },
  { fx: 0.93, fy: 0.24, r: 1.3, phase: 2.2 },
  { fx: 0.42, fy: 0.34, r: 1.1, phase: 2.8 },
  { fx: 0.61, fy: 0.32, r: 1.3, phase: 1.1 },
]

function drawSparkleStar(ctx: CanvasRenderingContext2D, r: number) {
  const inner = r * 0.38
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : inner
    const ang = (Math.PI / 4) * i
    const px = Math.cos(ang) * rad
    const py = Math.sin(ang) * rad
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function drawCloud(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  fill: string,
  shade: string,
) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(scale, scale)
  ctx.fillStyle = shade
  ctx.beginPath()
  ctx.arc(-18, 5, 13, 0, Math.PI * 2)
  ctx.arc(0, 3, 17, 0, Math.PI * 2)
  ctx.arc(19, 6, 12, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.arc(-18, 2, 13, 0, Math.PI * 2)
  ctx.arc(-3, -4, 16, 0, Math.PI * 2)
  ctx.arc(14, -1, 14, 0, Math.PI * 2)
  ctx.arc(22, 4, 10, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawHills(
  ctx: CanvasRenderingContext2D,
  fieldW: number,
  scroll: number,
  baseY: number,
  amp: number,
  period: number,
  fill: string,
) {
  const off = scroll % period
  ctx.save()
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.moveTo(-period, GROUND_Y)
  for (let x = -off - period; x <= fieldW + period; x += 24) {
    const wave = Math.sin(((x + off) / period) * Math.PI * 2) * amp
    const bump = Math.cos(((x + off) / (period * 0.5)) * Math.PI * 2) * (amp * 0.35)
    ctx.lineTo(x, baseY + wave + bump)
  }
  ctx.lineTo(fieldW + period, GROUND_Y)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function drawGardenPillar(
  ctx: CanvasRenderingContext2D,
  pipe: GardenPipe,
  theme: TimeTheme,
) {
  const capH = 18
  const capOverhang = 4
  const topBottom = pipe.gapY
  const botTop = pipe.gapY + pipe.gap

  const bodyGrad = ctx.createLinearGradient(pipe.x, 0, pipe.x + GARDEN_PIPE_W, 0)
  bodyGrad.addColorStop(0, theme.pipeShade)
  bodyGrad.addColorStop(0.28, theme.pipeHighlight)
  bodyGrad.addColorStop(0.68, theme.pipeBody)
  bodyGrad.addColorStop(1, theme.pipeShade)

  const capGrad = ctx.createLinearGradient(
    pipe.x - capOverhang,
    0,
    pipe.x + GARDEN_PIPE_W + capOverhang,
    0,
  )
  capGrad.addColorStop(0, theme.pipeCap)
  capGrad.addColorStop(0.32, theme.pipeCapHighlight)
  capGrad.addColorStop(1, theme.pipeCap)

  ctx.save()
  ctx.lineWidth = 2
  ctx.strokeStyle = theme.pipeOutline

  // 상단 기둥 몸통
  const topBodyH = Math.max(0, topBottom - CEILING_Y - capH + 2)
  if (topBodyH > 0) {
    ctx.fillStyle = bodyGrad
    ctx.fillRect(pipe.x, CEILING_Y, GARDEN_PIPE_W, topBodyH)
    ctx.strokeRect(pipe.x, CEILING_Y, GARDEN_PIPE_W, topBodyH)
  }

  // 상단 테라코타/석조 캡
  ctx.fillStyle = capGrad
  roundedRect(
    ctx,
    pipe.x - capOverhang,
    Math.max(CEILING_Y, topBottom - capH),
    GARDEN_PIPE_W + capOverhang * 2,
    capH,
    5,
  )
  ctx.fill()
  ctx.stroke()

  // 하단 기둥 몸통
  const botBodyY = botTop + capH - 2
  const botBodyH = Math.max(0, GROUND_Y - botBodyY)
  if (botBodyH > 0) {
    ctx.fillStyle = bodyGrad
    ctx.fillRect(pipe.x, botBodyY, GARDEN_PIPE_W, botBodyH)
    ctx.strokeRect(pipe.x, botBodyY, GARDEN_PIPE_W, botBodyH)
  }

  // 하단 테라코타/석조 캡
  ctx.fillStyle = capGrad
  roundedRect(
    ctx,
    pipe.x - capOverhang,
    botTop,
    GARDEN_PIPE_W + capOverhang * 2,
    capH,
    5,
  )
  ctx.fill()
  ctx.stroke()

  // 보태니컬 덩굴 잎 포인트(기둥 갭 근처)
  ctx.fillStyle = theme.vineLeaf
  ctx.beginPath()
  ctx.ellipse(pipe.x + 11, botTop + capH + 10, 6, 3.2, -0.45, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.ellipse(pipe.x + GARDEN_PIPE_W - 11, topBottom - capH - 10, 6, 3.2, 0.45, 0, Math.PI * 2)
  ctx.fill()

  ctx.restore()
}

function drawGardenBird(
  ctx: CanvasRenderingContext2D,
  state: GardenFlappyState,
  theme: TimeTheme,
  readyMode: boolean,
) {
  const tilt = readyMode ? -0.06 : Math.max(-0.48, Math.min(1.05, state.vy / 11))
  const wingAngle = state.wingTimer > 0 ? -0.68 : readyMode ? -0.15 : 0.28

  ctx.save()
  ctx.translate(state.birdX, state.y)
  ctx.rotate(tilt)

  // 꼬리 깃털
  ctx.fillStyle = theme.birdWing
  ctx.strokeStyle = theme.birdOutline
  ctx.lineWidth = 1.8
  ctx.beginPath()
  ctx.moveTo(-GARDEN_BIRD_R + 2, -2)
  ctx.lineTo(-GARDEN_BIRD_R - 7, -6)
  ctx.lineTo(-GARDEN_BIRD_R - 5, 4)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  // 몸통 (둥근 보태니컬 새 + 외곽선)
  const bodyGrad = ctx.createRadialGradient(-3, -5, 2, 0, 0, GARDEN_BIRD_R + 2)
  bodyGrad.addColorStop(0, theme.birdHighlight)
  bodyGrad.addColorStop(1, theme.birdBody)
  ctx.fillStyle = bodyGrad
  ctx.beginPath()
  ctx.ellipse(0, 0, GARDEN_BIRD_R + 1.5, GARDEN_BIRD_R, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.lineWidth = 2.2
  ctx.strokeStyle = theme.birdOutline
  ctx.stroke()

  // 밝은 크림 배털
  ctx.fillStyle = theme.birdBelly
  ctx.beginPath()
  ctx.ellipse(2, 5.2, GARDEN_BIRD_R * 0.68, GARDEN_BIRD_R * 0.44, 0.1, 0, Math.PI * 2)
  ctx.fill()

  // 머리 작은 깃털 볏
  ctx.fillStyle = theme.birdBody
  ctx.beginPath()
  ctx.ellipse(-2, -GARDEN_BIRD_R + 0.5, 4.5, 2.4, -0.4, 0, Math.PI * 2)
  ctx.fill()
  ctx.lineWidth = 1.4
  ctx.strokeStyle = theme.birdOutline
  ctx.stroke()

  // 날개 애니메이션
  ctx.save()
  ctx.translate(-3, 1.5)
  ctx.rotate(wingAngle)
  ctx.fillStyle = theme.birdWing
  ctx.beginPath()
  ctx.ellipse(0, 0, GARDEN_BIRD_R * 0.62, GARDEN_BIRD_R * 0.36, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.lineWidth = 1.6
  ctx.strokeStyle = theme.birdOutline
  ctx.stroke()
  ctx.restore()

  // 부리 (위/아래 이중 형태)
  ctx.fillStyle = theme.birdBeak
  ctx.strokeStyle = theme.birdOutline
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(GARDEN_BIRD_R - 1, -2.5)
  ctx.lineTo(GARDEN_BIRD_R + 8.5, 0.5)
  ctx.lineTo(GARDEN_BIRD_R - 1, 4.5)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  // 눈 (비행 중: 생기 있는 눈 / 충돌 시: 어지러운 × 눈)
  ctx.fillStyle = theme.birdEyeBg
  ctx.beginPath()
  ctx.arc(GARDEN_BIRD_R * 0.42, -GARDEN_BIRD_R * 0.28, 4.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.lineWidth = 1.4
  ctx.strokeStyle = theme.birdOutline
  ctx.stroke()

  if (state.over) {
    ctx.strokeStyle = theme.birdPupil
    ctx.lineWidth = 1.6
    ctx.beginPath()
    const ex = GARDEN_BIRD_R * 0.42
    const ey = -GARDEN_BIRD_R * 0.28
    ctx.moveTo(ex - 2, ey - 2)
    ctx.lineTo(ex + 2, ey + 2)
    ctx.moveTo(ex + 2, ey - 2)
    ctx.lineTo(ex - 2, ey + 2)
    ctx.stroke()
  } else {
    ctx.fillStyle = theme.birdPupil
    ctx.beginPath()
    ctx.arc(GARDEN_BIRD_R * 0.5, -GARDEN_BIRD_R * 0.28, 2.1, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = theme.birdEyeBg
    ctx.beginPath()
    ctx.arc(GARDEN_BIRD_R * 0.56, -GARDEN_BIRD_R * 0.36, 0.85, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.restore()
}

export interface DrawOptions {
  reduced: boolean
  readyMode: boolean
  showScoreOverlay: boolean
}

/** 4시간대 정원 하늘 · 패럴랙스 언덕/구름 · 입체 기둥 · 잔디/돌담 · 새 · 중앙 대형 점수 캔버스 렌더러 */
export function drawGardenFlappy(
  ctx: CanvasRenderingContext2D,
  state: GardenFlappyState,
  opts: DrawOptions,
) {
  const { fieldW } = state
  const theme = timeThemeForScore(state.score)
  const scroll = opts.reduced ? 0 : state.scroll

  ctx.clearRect(0, 0, fieldW, GARDEN_FIELD_H)

  // 1. 4시간대 정원 하늘 그라디언트
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y)
  sky.addColorStop(0, theme.skyTop)
  sky.addColorStop(0.55, theme.skyMid)
  sky.addColorStop(1, theme.skyBot)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, fieldW, GROUND_Y)

  // 2. 해/달 & 별빛 (황혼·밤)
  const celX = fieldW * 0.82
  const celY = theme.id === 'golden' ? 112 : 76
  ctx.save()
  ctx.fillStyle = theme.celestialGlow
  ctx.beginPath()
  ctx.arc(celX, celY, 34, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = theme.celestialFill
  ctx.beginPath()
  ctx.arc(celX, celY, 18, 0, Math.PI * 2)
  ctx.fill()
  if (theme.id === 'twilight') {
    // 초승달 컷아웃
    ctx.fillStyle = theme.skyTop
    ctx.beginPath()
    ctx.arc(celX + 7, celY - 4, 15, 0, Math.PI * 2)
    ctx.fill()
  }
  if (theme.isDark) {
    ctx.fillStyle = theme.starColor
    for (const st of NIGHT_STARS) {
      const alpha = opts.reduced ? 0.8 : 0.45 + 0.5 * Math.abs(Math.sin(state.tick * 0.03 + st.phase))
      ctx.globalAlpha = alpha
      ctx.beginPath()
      ctx.arc(st.fx * fieldW, CEILING_Y + st.fy * (GROUND_Y - 120), st.r, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }
  ctx.restore()

  // 3. 패럴랙스 구름 (상단 점수 존 y < 74 비켜 배치 → 항상 고대비 보장)
  const cloudWrap = fieldW + 140
  const cloudOff = (scroll * 0.18) % cloudWrap
  drawCloud(ctx, ((90 - cloudOff) % cloudWrap + cloudWrap) % cloudWrap - 60, 108, 0.9, theme.cloudFill, theme.cloudShade)
  drawCloud(ctx, ((280 - cloudOff) % cloudWrap + cloudWrap) % cloudWrap - 60, 138, 0.72, theme.cloudFill, theme.cloudShade)
  drawCloud(ctx, ((460 - cloudOff) % cloudWrap + cloudWrap) % cloudWrap - 60, 96, 0.84, theme.cloudFill, theme.cloudShade)

  // 4. 2중 패럴랙스 원경/중경 정원 언덕
  drawHills(ctx, fieldW, scroll * 0.14, GROUND_Y - 62, 16, 260, theme.hillFar)
  drawHills(ctx, fieldW, scroll * 0.32, GROUND_Y - 34, 11, 180, theme.hillMid)

  // 5. 입체 정원 석조/테라코타 기둥 파이프
  for (const p of state.pipes) {
    drawGardenPillar(ctx, p, theme)
  }

  // 6. 상단 정원 격자 천장 경계선 (뚜렷한 충돌 경계)
  ctx.fillStyle = theme.ceilingFill
  ctx.fillRect(0, 0, fieldW, CEILING_Y)
  ctx.fillStyle = theme.ceilingAccent
  ctx.fillRect(0, CEILING_Y - 2, fieldW, 2)

  // 7. 하단 잔디 + 스크롤 정원 돌담 지면
  ctx.fillStyle = theme.groundSoil
  ctx.fillRect(0, GROUND_Y, fieldW, GROUND_H)

  // 스크롤 돌담 무늬
  const brickW = 28
  const brickOff = scroll % brickW
  ctx.fillStyle = theme.groundStone
  ctx.strokeStyle = theme.groundMortar
  ctx.lineWidth = 1.4
  for (let x = -brickOff - brickW; x < fieldW + brickW; x += brickW) {
    roundedRect(ctx, x + 2, GROUND_Y + 14, brickW - 4, 10, 2)
    ctx.fill()
    ctx.stroke()
    roundedRect(ctx, x + 14, GROUND_Y + 26, brickW - 4, 10, 2)
    ctx.fill()
    ctx.stroke()
  }

  // 잔디 띠 + 상단 뚜렷한 경계선
  ctx.fillStyle = theme.groundGrass
  ctx.fillRect(0, GROUND_Y, fieldW, 11)
  ctx.fillStyle = theme.groundGrassHighlight
  for (let x = -(scroll % 20) - 20; x < fieldW + 20; x += 20) {
    ctx.fillRect(x, GROUND_Y + 2, 10, 4)
  }
  ctx.fillStyle = theme.groundTopEdge
  ctx.fillRect(0, GROUND_Y, fieldW, 2.5)

  // 8. 파이프 통과 +1 스파클 팝 버스트 & 날갯짓 깃털/공기 파동 파티클
  if (!opts.reduced) {
    for (const ring of state.rings) {
      const alpha = Math.max(0, Math.min(1, ring.life))
      const rise = (1 - ring.life) * 26
      const popScale = 1 + Math.sin(ring.life * Math.PI) * 0.24

      ctx.save()
      ctx.globalAlpha = alpha * 0.85
      ctx.strokeStyle = theme.scoreOutline
      ctx.lineWidth = 4.5
      ctx.beginPath()
      ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2)
      ctx.stroke()

      ctx.strokeStyle = theme.sparkleColor
      ctx.lineWidth = 2.2
      ctx.beginPath()
      ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()

      // 경쾌한 +1 플로팅 팝 (4시간대 하늘/언덕 대비 ≥ 3.0:1 + 고대비 외곽선)
      ctx.save()
      ctx.globalAlpha = Math.min(1, alpha * 1.15)
      ctx.translate(ring.x + 2, Math.max(CEILING_Y + 24, ring.y - 12 - rise))
      ctx.scale(popScale, popScale)
      ctx.font = '900 18px system-ui, -apple-system, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.lineJoin = 'round'
      ctx.lineWidth = 4.2
      ctx.strokeStyle = theme.scoreOutline
      ctx.strokeText('+1', 0, 0)
      ctx.fillStyle = theme.sparkleColor
      ctx.fillText('+1', 0, 0)
      ctx.restore()
    }

    for (const pt of state.particles) {
      ctx.save()
      ctx.globalAlpha = Math.max(0, pt.life)
      ctx.translate(pt.x, pt.y)
      ctx.rotate(pt.rot)
      if (pt.kind === 'sparkle') {
        drawSparkleStar(ctx, pt.size)
        ctx.fillStyle = pt.vrot > 0 ? theme.sparkleColor : theme.sparkleAccent
        ctx.fill()
        ctx.lineWidth = 1.2
        ctx.strokeStyle = theme.scoreOutline
        ctx.stroke()
      } else if (pt.kind === 'feather') {
        ctx.fillStyle = theme.featherColor
        ctx.beginPath()
        ctx.ellipse(0, 0, pt.size, pt.size * 0.44, 0, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.fillStyle = theme.cloudFill
        ctx.beginPath()
        ctx.arc(0, 0, pt.size * 0.65, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }
  }

  // 9. 정원 새
  drawGardenBird(ctx, state, theme, opts.readyMode)

  // 10. 충돌 지점 고대비 이중 표시 링 (4시간대 전 배경·CVD ≥ 3.0:1, Game Over 배경에서도 충돌 지점 명확)
  if (state.over) {
    ctx.save()
    ctx.strokeStyle = theme.crashRingOuter
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.arc(state.birdX, state.y, GARDEN_BIRD_R + 7, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = theme.crashRing
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(state.birdX, state.y, GARDEN_BIRD_R + 7, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  // 11. 상단 중앙 대형 점수 카운터 (반투명 소프트 필 백드롭 + 테두리 + 외곽선: 4시간대 기둥/하늘 대비 ≥ 7.0:1)
  if (opts.showScoreOverlay) {
    const scoreText = String(state.score)
    const scalePop = opts.reduced ? 1 : 1 + state.scorePop * 0.16
    ctx.save()
    ctx.translate(fieldW / 2, 42)
    ctx.scale(scalePop, scalePop)
    ctx.font = '800 30px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    const textW = ctx.measureText(scoreText).width
    const pillW = Math.max(54, textW + 28)
    const pillH = 40

    // 소프트 헤일로 섀도
    ctx.fillStyle = theme.scorePillShadow
    roundedRect(ctx, -pillW / 2 - 2, -pillH / 2 + 2, pillW + 4, pillH + 2, pillH / 2 + 2)
    ctx.fill()

    // 반투명 크림/야경 소프트 필 백드롭
    ctx.save()
    ctx.globalAlpha = 0.92
    ctx.fillStyle = theme.scorePillBg
    roundedRect(ctx, -pillW / 2, -pillH / 2, pillW, pillH, pillH / 2)
    ctx.fill()
    ctx.globalAlpha = 0.96
    ctx.lineWidth = 2
    ctx.strokeStyle = theme.scorePillBorder
    ctx.stroke()
    ctx.restore()

    // 고대비 점수 숫자
    ctx.lineJoin = 'round'
    ctx.lineWidth = 4
    ctx.strokeStyle = theme.scoreOutline
    ctx.strokeText(scoreText, 0, 1)
    ctx.fillStyle = theme.scoreInk
    ctx.fillText(scoreText, 0, 1)
    ctx.restore()
  }
}

// ---- WCAG 2.1 + Machado(2009) CVD 대비 수학 검산 헬퍼 ----

type Rgb = readonly [number, number, number]
type Matrix3 = readonly [Rgb, Rgb, Rgb]

export const MACHADO_CVD_MATRICES: Readonly<Record<'protan' | 'deutan' | 'tritan', Matrix3>> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
}

function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '')
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ]
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function linearToSrgb(c: number): number {
  const clamped = Math.max(0, Math.min(1, c))
  return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055
}

function relativeLuminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map(srgbToLinear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function simulateCvd(rgb: Rgb, mat: Matrix3): Rgb {
  const [r, g, b] = rgb.map(srgbToLinear)
  return [
    linearToSrgb(mat[0][0] * r + mat[0][1] * g + mat[0][2] * b),
    linearToSrgb(mat[1][0] * r + mat[1][1] * g + mat[1][2] * b),
    linearToSrgb(mat[2][0] * r + mat[2][1] * g + mat[2][2] * b),
  ]
}

export function blendHex(fgHex: string, bgHex: string, alpha: number): string {
  const f = hexToRgb(fgHex)
  const b = hexToRgb(bgHex)
  const a = Math.max(0, Math.min(1, alpha))
  const toByte = (v: number) =>
    Math.round(Math.max(0, Math.min(1, v)) * 255)
      .toString(16)
      .padStart(2, '0')
  return `#${toByte(a * f[0] + (1 - a) * b[0])}${toByte(a * f[1] + (1 - a) * b[1])}${toByte(a * f[2] + (1 - a) * b[2])}`
}

export function contrastRatio(fgHex: string, bgHex: string, cvd?: keyof typeof MACHADO_CVD_MATRICES): number {
  let c1 = hexToRgb(fgHex)
  let c2 = hexToRgb(bgHex)
  if (cvd) {
    const mat = MACHADO_CVD_MATRICES[cvd]
    c1 = simulateCvd(c1, mat)
    c2 = simulateCvd(c2, mat)
  }
  const l1 = relativeLuminance(c1)
  const l2 = relativeLuminance(c2)
  const hi = Math.max(l1, l2)
  const lo = Math.min(l1, l2)
  return (hi + 0.05) / (lo + 0.05)
}
