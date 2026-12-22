/**
 * Brick Breaker 정원 종이 판 리마스터 단일 진실 공급원(SSOT):
 * - 정원 종이 판 팔레트·행별 색각 이중 부호화 패턴·WCAG 2.1 대비 수학 검산
 * - 5종 정원 테마 스테이지 + 2-HP 균열 내구도 벽돌 + Stage 5 클리어 후 속도 상승 무한 웨이브
 * - 연속 벽돌 타격 콤보 배율(×1→×2→×3→×4) + 스테이지 클리어 보너스(1,680점 천장 해체)
 * - 3종 정원 파워업(Wide 패들 확장 · Slow 감속 · Multi 멀티볼/보너스 젬)
 * - 400ms 오버레이 쉴드 · 500ms compat click 가드 · 모바일/데스크톱 분기 카피
 */

import {
  BALL_R,
  BALL_SPEED,
  BRICK_GAP,
  BRICK_H,
  BRICK_W,
  COLS,
  FIELD_H,
  FIELD_W,
  MAX_BOUNCE_ANGLE,
  PADDLE_H,
  PADDLE_W,
  PADDLE_Y,
  ROWS,
  SIDE_PAD,
  START_LIVES,
  TOP_PAD,
  brickPoints,
  type Ball,
  type Rng,
} from './engine'

/** 게임오버/승리 오버레이 직후 trailing compat click 오클릭 차단 쉴드 시간(ms) */
export const OVERLAY_SHIELD_MS = 400

/** 포인터 입력 직후 compat click 이중/오발화 차단 창(ms) */
export const POINTER_COMPAT_CLICK_MS = 500

/** 기본 투어 스테이지 수(Stage 5 클리어 시 승리 + Endless Wave 6+ 진입 가능) */
export const TOUR_STAGE_COUNT = 5

/** 최대 동시 볼 수(Multi-ball 파워업) */
export const MAX_BALLS = 3

/** 3면 아레나 벽 두께(외곽 5px + 내측 베벨 1.5px → 안전 내부 경계 7px) */
export const ARENA_WALL_INSET = 7

/** 패들 외곽선 두께(stroke lineWidth) */
export const PADDLE_STROKE_W = 1.5

/** 플로팅 팝업 가로 안전 여백(벽 내측 경계로부터 px) */
export const POPUP_SAFE_MARGIN = 6

/** 캔버스 동시 플로팅 팝업 상한 */
export const MAX_CANVAS_POPUPS = 3

/** 플로팅 팝업 수직 슬롯 최소 간격(px) */
export const POPUP_SLOT_MIN_GAP = 6

/** 모바일 슬라이드 레일 중앙 라벨 페이드아웃 데드존(논리 px) */
export const RAIL_LABEL_CENTER_DEADZONE = 8

/** 파워업 상수 (60fps 기준 틱 및 크기) */
export const WIDE_PADDLE_W = 124
export const WIDE_DURATION_TICKS = 12 * 60 // 12초
export const SLOW_DURATION_TICKS = 10 * 60 // 10초
export const SLOW_SPEED_FACTOR = 0.72
export const POWERUP_FALL_SPEED = 2.35
export const POWERUP_W = 36
export const POWERUP_H = 18
export const POWERUP_DROP_CHANCE = 0.22
export const MAX_FALLING_POWERUPS = 2
export const MULTI_OVERFLOW_BONUS = 250
export const ARMOR_CHIP_POINTS = 15
export const ARMOR_BREAK_BONUS = 20

/** 정원 종이 판 팔레트 (전 텍스트 ≥ 4.5:1, 전 핵심 비텍스트 ≥ 3.0:1 수학 검산 대상) */
export const BREAKOUT_COLORS = {
  /** 크림 종이 바탕(상단 노을 ~ 하단 종이) */
  paperTop: '#ffe6cc',
  paperBg: '#fffaf0',

  /** 보드 액자 (따뜻한 정원 나무 트레이) */
  boardFrameBg: '#ead9b7',
  boardOuterBorder: '#4a2e16',
  boardShadow: '#3a2410',

  /** 정원 잉크 & 상단 HUD 칩 */
  inkDeep: '#3a2410',
  ink: '#5b3a1e',
  inkSoft: '#633d1e',
  pillBg: '#fffdf7',
  pillBorder: '#5b3a1e',

  /** 목숨 하트 & 위기 강조(1 목숨 남음) */
  livesHeart: '#b82e24',
  livesEmpty: '#d4be98',
  livesLowBg: '#fde8e4',
  livesLowBorder: '#9e1c14',
  livesLowInk: '#7d140e',

  /** 해질녘 정원 코트 캔버스 아레나 (딥 올리브·포레스트 슬레이트 — 네온 퍼플 제거) */
  arenaTop: '#182822',
  arenaBottom: '#121f1a',
  arenaWall: '#e2b870',
  arenaWallInner: '#9e7232',
  arenaGridLine: 'rgba(226, 184, 112, 0.08)',
  arenaDangerLine: '#e87a5d',

  /** 공·조준선·패들 */
  ballFill: '#fffaf0',
  ballRim: '#f6c445',
  ballTrail: '#fde68a',
  aimLine: '#fde68a',
  paddleTop: '#f4a261',
  paddleBottom: '#e07a3f',
  paddleHighlight: '#fff3dc',
  paddleBorder: '#3a2410',
  paddleWideTop: '#5ec985',
  paddleWideBottom: '#3ba363',
  paddleFlash: '#fff3dc',

  /** 2-HP 내구도 벽돌 장식·균열 */
  armorTrim: '#fffaf0',
  armorBezel: '#23170d',
  crackInk: '#1c1209',
  crackGlow: '#fffaf0',

  /** 캔버스 내 프롬프트·타격점 팝업 배지 */
  canvasPromptBg: '#1c140c',
  canvasPromptBorder: '#e2b870',
  canvasPromptInk: '#fffaf0',
  popupBg: '#1e140b',
  popupScrim: 'rgba(18, 30, 24, 0.80)',
  popupOutline: '#121f1a',
  popupBorder: '#e2b870',
  popupBorderSoft: 'rgba(226, 184, 112, 0.58)',
  popupComboBorderSoft: 'rgba(253, 224, 71, 0.82)',
  popupScoreInk: '#fffaf0',
  popupComboInk: '#fde047',
  brickFlashCore: '#fffaf0',

  /** 모바일 엄지 조작 레일 */
  railTrackBg: '#f3e4c6',
  railBorder: '#5b3a1e',
  railGroove: '#d6be92',
  railThumbBg: '#b3431f',
  railThumbBorder: '#4a2e16',
  railThumbInk: '#fffdf7',
  railHintInk: '#5b3a1e',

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
  confirmDangerBg: '#9e1c14',
  confirmDangerInk: '#fffdf7',
  focusRing: '#b3431f',

  /** 우측 데스크톱 상태 카드 & 진행 바 */
  panelBg: '#fffdf7',
  panelBorder: '#5b3a1e',
  cardSubBg: '#f7ecda',
  progressTrack: '#e2d0ae',
  progressFill: '#2a7a4b',

  /** 배지 & 오버레이 */
  badgeWinBg: '#1b5e34',
  badgeWinInk: '#fffdf7',
  badgeBestBg: '#8c2d19',
  badgeBestInk: '#fffdf7',
  comboBadgeBg: '#7c3b0c',
  comboBadgeInk: '#fffdf7',
  comboIdleBg: '#efe2c7',
  comboIdleInk: '#4a2e16',
  cozyPanelTop: '#fff3dc',
  cozyPanelBottom: '#f3d9aa',
  overlayGoalInk: '#7c3b0c',
  overlayBackdrop: 'rgba(30, 19, 10, 0.86)',
  modalBg: '#fff8ea',
  modalBorder: '#4a2e16',
  modalShadow: '#3a2410',
} as const

export type BrickPattern = 'diamond' | 'dots' | 'chevron' | 'clover' | 'wave' | 'stitch'

export interface BrickRowStyle {
  name: string
  fill: string
  highlight: string
  border: string
  patternInk: string
  pattern: BrickPattern
}

/** 6개 행별 정원 보태니컬 팔레트 + 색각 이중 부호화 패턴 (전 행 아레나 대비 ≥ 3.5:1) */
export const BRICK_ROW_PALETTE: readonly BrickRowStyle[] = [
  {
    name: 'Terracotta',
    fill: '#e87058',
    highlight: '#f7a696',
    border: '#4f1b11',
    patternInk: '#2b0d07',
    pattern: 'diamond',
  },
  {
    name: 'Marigold',
    fill: '#f2a541',
    highlight: '#fad089',
    border: '#593307',
    patternInk: '#361d03',
    pattern: 'dots',
  },
  {
    name: 'Honey',
    fill: '#e8cf58',
    highlight: '#f7e79c',
    border: '#4f4209',
    patternInk: '#2e2504',
    pattern: 'chevron',
  },
  {
    name: 'Meadow',
    fill: '#6ec47a',
    highlight: '#a7dfb0',
    border: '#15401c',
    patternInk: '#0d2b12',
    pattern: 'clover',
  },
  {
    name: 'Pond',
    fill: '#58b9c4',
    highlight: '#96dae2',
    border: '#103b40',
    patternInk: '#092427',
    pattern: 'wave',
  },
  {
    name: 'Periwinkle',
    fill: '#8fa6e8',
    highlight: '#bccbf5',
    border: '#1d2b54',
    patternInk: '#111a36',
    pattern: 'stitch',
  },
] as const

export type PowerUpKind = 'wide' | 'slow' | 'multi'

export interface PowerUpSpec {
  kind: PowerUpKind
  code: 'W' | 'S' | 'M'
  label: string
  shortDesc: string
  pillBg: string
  pillBorder: string
  pillInk: string
  chipBg: string
  chipBorder: string
  chipInk: string
}

export const POWERUP_KINDS: readonly PowerUpKind[] = ['wide', 'slow', 'multi']

export const POWERUP_SPECS: Record<PowerUpKind, PowerUpSpec> = {
  wide: {
    kind: 'wide',
    code: 'W',
    label: 'Wide Paddle',
    shortDesc: 'Wider paddle for 12s',
    pillBg: '#2a7a4b',
    pillBorder: '#d8f3dc',
    pillInk: '#fffdf7',
    chipBg: '#d8f3dc',
    chipBorder: '#1b5e34',
    chipInk: '#134726',
  },
  slow: {
    kind: 'slow',
    code: 'S',
    label: 'Dew Slow',
    shortDesc: 'Slower ball for 10s',
    pillBg: '#1f6e7a',
    pillBorder: '#cff0f5',
    pillInk: '#fffdf7',
    chipBg: '#daf1f5',
    chipBorder: '#195a64',
    chipInk: '#103e47',
  },
  multi: {
    kind: 'multi',
    code: 'M',
    label: 'Split Seed',
    shortDesc: 'Extra balls (+250 if full)',
    pillBg: '#9a5210',
    pillBorder: '#fef0c7',
    pillInk: '#fffdf7',
    chipBg: '#fef0c7',
    chipBorder: '#7c3b0c',
    chipInk: '#4d2504',
  },
}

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

/** 스테이지 설계도: '0' = 빈칸, '1' = 1-HP 벽돌, '2' = 2-HP 균열 내구도 벽돌 */
export interface StageBlueprint {
  id: number
  name: string
  subtitle: string
  rows: readonly string[] // 6행 × 8열
}

export const STAGE_BLUEPRINTS: readonly StageBlueprint[] = [
  {
    id: 1,
    name: 'Sunlit Terrace',
    subtitle: 'Reinforced stone crest atop warm garden rows',
    rows: [
      '11222211',
      '11111111',
      '11122111',
      '11111111',
      '01111110',
      '00111100',
    ],
  },
  {
    id: 2,
    name: 'Clover Arch',
    subtitle: 'Bank shots through the open garden gate',
    rows: [
      '02222220',
      '21111112',
      '11000011',
      '11022011',
      '11111111',
      '10111101',
    ],
  },
  {
    id: 3,
    name: 'Honeycomb Beds',
    subtitle: 'Staggered pockets built for chain combos',
    rows: [
      '20202020',
      '12121212',
      '01211210',
      '10122101',
      '11011011',
      '01100110',
    ],
  },
  {
    id: 4,
    name: 'Lantern Columns',
    subtitle: 'Twin stone pillars guarding the center lane',
    rows: [
      '22011022',
      '21022012',
      '11011011',
      '12011021',
      '11022011',
      '11100111',
    ],
  },
  {
    id: 5,
    name: 'Terracotta Fortress',
    subtitle: 'Armored ramparts protecting high-value rows',
    rows: [
      '22222222',
      '12111121',
      '11222211',
      '21111112',
      '12211221',
      '01122110',
    ],
  },
] as const

export interface GardenBrick {
  id: number
  x: number
  y: number
  row: number
  col: number
  hp: 1 | 2
  maxHp: 1 | 2
  alive: boolean
}

export interface FallingPowerUp {
  id: number
  kind: PowerUpKind
  x: number
  y: number
  vy: number
}

export interface BrickHitEvent {
  x: number
  y: number
  row: number
  points: number
  combo: number
  multiplier: number
  crackedOnly: boolean
}

export interface GardenFrameEvents {
  brickHits: BrickHitEvent[]
  paddleHit: boolean
  wallHit: boolean
  lostLife: boolean
  caughtPowerUp: { kind: PowerUpKind; x: number; y: number; bonusPoints: number } | null
  stageCleared: { stage: number; bonus: number; tourCompleted: boolean } | null
  gameOver: boolean
}

export interface GardenBreakoutState {
  stage: number
  waveLoop: number // 0 for stages 1..5, 1 for 6..10, etc.
  endlessMode: boolean
  balls: Ball[]
  paddleX: number
  bricks: GardenBrick[]
  totalBricksInStage: number
  powerUps: FallingPowerUp[]
  nextPowerUpId: number
  wideTicks: number
  slowTicks: number
  comboCount: number
  maxCombo: number
  score: number
  lives: number
  launched: boolean
  won: boolean // true when Stage 5 tour cleared (awaiting Endless or Play again)
  over: boolean
  events: GardenFrameEvents
}

const EMPTY_EVENTS: GardenFrameEvents = {
  brickHits: [],
  paddleHit: false,
  wallHit: false,
  lostLife: false,
  caughtPowerUp: null,
  stageCleared: null,
  gameOver: false,
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

/** 연속 타격 수에 따른 콤보 배율 (×1 → ×2 → ×3 → ×4 상한) */
export function comboMultiplierFor(comboCount: number): number {
  if (comboCount >= 7) return 4
  if (comboCount >= 4) return 3
  if (comboCount >= 2) return 2
  return 1
}

/** 스테이지 번호(1-based)에 해당하는 설계도 반환 (6+는 5종 순환) */
export function stageBlueprintFor(stage: number): StageBlueprint {
  const idx = ((Math.max(1, stage) - 1) % STAGE_BLUEPRINTS.length + STAGE_BLUEPRINTS.length) % STAGE_BLUEPRINTS.length
  return STAGE_BLUEPRINTS[idx]
}

/** 스테이지 및 감속 파워업에 따른 목표 볼 속도 */
export function stageBallSpeed(stage: number, slowActive: boolean): number {
  const stageScale = Math.min(1.45, 1 + (Math.max(1, stage) - 1) * 0.06)
  return BALL_SPEED * stageScale * (slowActive ? SLOW_SPEED_FACTOR : 1)
}

/** 스테이지 클리어 보너스(스테이지 보너스 + 잔여 목숨 보너스) */
export function stageClearBonus(stage: number, lives: number): number {
  return stage * 150 + Math.max(0, lives) * 100
}

/** 현재 활성 패들 너비(Wide 파워업 반영) */
export function activePaddleWidth(state: Pick<GardenBreakoutState, 'wideTicks'>): number {
  return state.wideTicks > 0 ? WIDE_PADDLE_W : PADDLE_W
}

/** 패들 중심 X를 아레나 내측 벽 경계([wallInset + halfW, arenaWidth - wallInset - halfW]) 안으로 엄격히 클램핑 */
export function clampPaddleCenterX(
  x: number,
  paddleWidth: number,
  arenaWidth = FIELD_W,
  wallInset = ARENA_WALL_INSET,
): number {
  const half = paddleWidth / 2
  const minX = wallInset + half
  const maxX = arenaWidth - wallInset - half
  if (minX > maxX) return arenaWidth / 2
  return clamp(x, minX, maxX)
}

export interface PaddleRenderBounds {
  centerX: number
  left: number
  right: number
  width: number
  strokeLeft: number
  strokeRight: number
  strokeWidthInner: number
  outerLeft: number
  outerRight: number
}

/**
 * 패들 캔버스 렌더 좌표(채우기 + 외곽선/캡 포함 전체 영역이 [wallInset, arenaWidth - wallInset]에서 0px 돌출).
 * 물리 클램프(clampPaddleCenterX)와 동일한 단일 진실 공급원(SSOT)을 사용한다.
 */
export function paddleRenderBounds(
  paddleX: number,
  paddleWidth: number,
  arenaWidth = FIELD_W,
  wallInset = ARENA_WALL_INSET,
  strokeWidth = PADDLE_STROKE_W,
): PaddleRenderBounds {
  const centerX = clampPaddleCenterX(paddleX, paddleWidth, arenaWidth, wallInset)
  const left = centerX - paddleWidth / 2
  const right = centerX + paddleWidth / 2
  const halfStroke = strokeWidth / 2
  const strokeLeft = left + halfStroke
  const strokeWidthInner = Math.max(0, paddleWidth - strokeWidth)
  const strokeRight = strokeLeft + strokeWidthInner
  const outerLeft = strokeLeft - halfStroke
  const outerRight = strokeRight + halfStroke
  return {
    centerX,
    left,
    right,
    width: paddleWidth,
    strokeLeft,
    strokeRight,
    strokeWidthInner,
    outerLeft,
    outerRight,
  }
}

/** 플로팅 팝업 중심 X를 측정된 텍스트 폭 기준 안전 여백([wallInset + halfW + safeMargin, arenaWidth - wallInset - halfW - safeMargin]) 안으로 클램핑 */
export function clampPopupCenterX(
  rawX: number,
  halfW: number,
  arenaWidth = FIELD_W,
  wallInset = ARENA_WALL_INSET,
  safeMargin = POPUP_SAFE_MARGIN,
): number {
  const minX = wallInset + halfW + safeMargin
  const maxX = arenaWidth - wallInset - halfW - safeMargin
  if (minX > maxX) return arenaWidth / 2
  return clamp(rawX, minX, maxX)
}

export interface PopupLayoutInput {
  x: number
  y: number
  width: number
  height: number
}

export interface PopupLayoutRect {
  centerX: number
  left: number
  right: number
  top: number
  bottom: number
  width: number
  height: number
}

export interface PopupLayoutOptions {
  arenaWidth?: number
  wallInset?: number
  safeMargin?: number
  minTopY?: number
  maxBottomY?: number
  verticalGap?: number
}

/**
 * 캔버스 플로팅 팝업 배치 해결기:
 * - 각 팝업의 X 좌표를 [wallInset + halfW + safeMargin, arenaWidth - wallInset - halfW - safeMargin]으로 엄격히 클램핑
 * - 동시 활성 팝업(최대 3개)의 수직 슬롯을 최소 verticalGap 이상 분리해 중첩 0건 보장
 */
export function resolvePopupLayout(
  popups: readonly PopupLayoutInput[],
  options: PopupLayoutOptions = {},
): PopupLayoutRect[] {
  if (popups.length === 0) return []
  const arenaWidth = options.arenaWidth ?? FIELD_W
  const wallInset = options.wallInset ?? ARENA_WALL_INSET
  const safeMargin = options.safeMargin ?? POPUP_SAFE_MARGIN
  const minTopY = options.minTopY ?? 38
  const maxBottomY = options.maxBottomY ?? PADDLE_Y - 14
  const verticalGap = options.verticalGap ?? POPUP_SLOT_MIN_GAP

  const entries = popups.map((p, idx) => {
    const halfW = p.width / 2
    const centerX = clampPopupCenterX(p.x, halfW, arenaWidth, wallInset, safeMargin)
    const desiredTop = clamp(p.y - p.height / 2, minTopY, Math.max(minTopY, maxBottomY - p.height))
    return {
      idx,
      centerX,
      left: centerX - halfW,
      right: centerX + halfW,
      width: p.width,
      height: p.height,
      top: desiredTop,
    }
  })

  // 원하는 Y 오름차순(위쪽/오래된 팝업 우선 상승) 정렬 후 3-패스 1D 슬롯 패킹
  const sorted = [...entries].sort((a, b) => a.top - b.top || a.idx - b.idx)

  // Pass 1: 아래→위 (새 팝업은 타격점 유지, 위쪽 팝업을 위로 밀어 올림)
  for (let i = sorted.length - 2; i >= 0; i--) {
    const maxAllowedTop = sorted[i + 1].top - verticalGap - sorted[i].height
    if (sorted[i].top > maxAllowedTop) sorted[i].top = maxAllowedTop
  }

  // Pass 2: 위→아래 (상단 경계 minTopY 이탈 보정)
  if (sorted[0].top < minTopY) sorted[0].top = minTopY
  for (let i = 1; i < sorted.length; i++) {
    const minAllowedTop = sorted[i - 1].top + sorted[i - 1].height + verticalGap
    if (sorted[i].top < minAllowedTop) sorted[i].top = minAllowedTop
  }

  // Pass 3: 하단 경계 maxBottomY 이탈 최종 보정
  const last = sorted[sorted.length - 1]
  if (last.top + last.height > maxBottomY) {
    last.top = Math.max(minTopY, maxBottomY - last.height)
    for (let i = sorted.length - 2; i >= 0; i--) {
      const maxAllowedTop = sorted[i + 1].top - verticalGap - sorted[i].height
      if (sorted[i].top > maxAllowedTop) sorted[i].top = Math.max(minTopY, maxAllowedTop)
    }
  }

  const out: PopupLayoutRect[] = new Array(popups.length)
  for (const e of sorted) {
    out[e.idx] = {
      centerX: e.centerX,
      left: e.left,
      right: e.right,
      top: e.top,
      bottom: e.top + e.height,
      width: e.width,
      height: e.height,
    }
  }
  return out
}

/** 모바일 슬라이드 레일 좌/우 SLIDE·PADDLE 라벨 숨김 여부(드래그 중이거나 노브가 중앙을 벗어나면 페이드아웃) */
export function shouldHideRailLabels(
  paddleX: number,
  isDragging: boolean,
  arenaWidth = FIELD_W,
  deadzone = RAIL_LABEL_CENTER_DEADZONE,
): boolean {
  return isDragging || Math.abs(paddleX - arenaWidth / 2) > deadzone
}

/** 스테이지 번호로 벽돌 격자 생성 (웨이브 2+에서는 일부 1-HP 상단 벽돌을 2-HP로 강화) */
export function buildStageBricks(stage: number): GardenBrick[] {
  const bp = stageBlueprintFor(stage)
  const loop = Math.floor((Math.max(1, stage) - 1) / STAGE_BLUEPRINTS.length)
  const bricks: GardenBrick[] = []
  let id = 1

  for (let row = 0; row < ROWS; row++) {
    const patternRow = bp.rows[row] ?? ''
    for (let col = 0; col < COLS; col++) {
      const ch = patternRow[col] ?? '0'
      if (ch === '0') continue
      const upgraded = loop >= 1 && ch === '1' && row < Math.min(ROWS, loop + 1) && (row + col) % 2 === 0
      const maxHp: 1 | 2 = ch === '2' || upgraded ? 2 : 1
      bricks.push({
        id: id++,
        x: SIDE_PAD + col * (BRICK_W + BRICK_GAP),
        y: TOP_PAD + row * (BRICK_H + BRICK_GAP),
        row,
        col,
        hp: maxHp,
        maxHp,
        alive: true,
      })
    }
  }
  return bricks
}

function serveBall(paddleX: number): Ball {
  return { x: paddleX, y: PADDLE_Y - BALL_R, vx: 0, vy: 0 }
}

/** 최소 수직 속도 보장(수평 무한 왕복 방지) */
function enforceMinVerticalSpeed(vx: number, vy: number, speed: number): { vx: number; vy: number } {
  const minVy = speed * 0.24
  if (Math.abs(vy) >= minVy) {
    const mag = Math.hypot(vx, vy) || speed
    return { vx: (vx / mag) * speed, vy: (vy / mag) * speed }
  }
  const signY = vy >= 0 ? 1 : -1
  const signX = vx >= 0 ? 1 : -1
  const nextVy = signY * minVy
  const nextVx = signX * Math.sqrt(Math.max(0.01, speed * speed - nextVy * nextVy))
  return { vx: nextVx, vy: nextVy }
}

/** 발사 전 조준각(패들 위치에 따라 자연스럽게 기울어짐, 정중앙은 살짝 우측 상단) */
export function serveLaunchAngle(paddleX: number): number {
  const offset = (paddleX - FIELD_W / 2) / (FIELD_W / 2) // -1..1
  return clamp(offset * 0.42 + 0.22, -0.58, 0.58)
}

export function createGardenGame(stage = 1): GardenBreakoutState {
  const paddleX = FIELD_W / 2
  const bricks = buildStageBricks(stage)
  return {
    stage,
    waveLoop: Math.floor((Math.max(1, stage) - 1) / STAGE_BLUEPRINTS.length),
    endlessMode: stage > TOUR_STAGE_COUNT,
    balls: [serveBall(paddleX)],
    paddleX,
    bricks,
    totalBricksInStage: bricks.length,
    powerUps: [],
    nextPowerUpId: 1,
    wideTicks: 0,
    slowTicks: 0,
    comboCount: 0,
    maxCombo: 1,
    score: 0,
    lives: START_LIVES,
    launched: false,
    won: false,
    over: false,
    events: EMPTY_EVENTS,
  }
}

export function moveGardenPaddleTo(state: GardenBreakoutState, x: number): GardenBreakoutState {
  if (state.over || state.won) return state
  const paddleX = clampPaddleCenterX(x, activePaddleWidth(state))
  if (paddleX === state.paddleX) return state
  const balls = state.launched ? state.balls : [serveBall(paddleX)]
  return { ...state, paddleX, balls }
}

export function moveGardenPaddleBy(state: GardenBreakoutState, dx: number): GardenBreakoutState {
  return moveGardenPaddleTo(state, state.paddleX + dx)
}

export function launchGardenBall(state: GardenBreakoutState, rng: Rng = Math.random): GardenBreakoutState {
  if (state.launched || state.over || state.won) return state
  const baseAngle = serveLaunchAngle(state.paddleX)
  const jitter = (rng() * 2 - 1) * 0.08
  const angle = clamp(baseAngle + jitter, -0.65, 0.65)
  const speed = stageBallSpeed(state.stage, state.slowTicks > 0)
  return {
    ...state,
    launched: true,
    balls: [
      {
        x: state.paddleX,
        y: PADDLE_Y - BALL_R,
        vx: speed * Math.sin(angle),
        vy: -speed * Math.cos(angle),
      },
    ],
    events: EMPTY_EVENTS,
  }
}

/** Stage 5 클리어 후 Endless Wave 6+로 이어서 플레이 */
export function continueEndlessFromVictory(state: GardenBreakoutState): GardenBreakoutState {
  if (!state.won) return state
  const nextStage = state.stage + 1
  const bricks = buildStageBricks(nextStage)
  const paddleX = FIELD_W / 2
  return {
    ...state,
    stage: nextStage,
    waveLoop: Math.floor((nextStage - 1) / STAGE_BLUEPRINTS.length),
    endlessMode: true,
    balls: [serveBall(paddleX)],
    paddleX,
    bricks,
    totalBricksInStage: bricks.length,
    powerUps: [],
    comboCount: 0,
    launched: false,
    won: false,
    over: false,
    events: EMPTY_EVENTS,
  }
}

export interface GardenStepOptions {
  dt?: number
  rng?: Rng
}

function maybeDropPowerUp(
  x: number,
  y: number,
  currentCount: number,
  nextId: number,
  rng: Rng,
): { drop: FallingPowerUp | null; nextId: number } {
  if (currentCount >= MAX_FALLING_POWERUPS) return { drop: null, nextId }
  if (rng() >= POWERUP_DROP_CHANCE) return { drop: null, nextId }
  const kind = POWERUP_KINDS[Math.floor(rng() * POWERUP_KINDS.length) % POWERUP_KINDS.length]
  return {
    drop: {
      id: nextId,
      kind,
      x: clamp(x, POWERUP_W / 2 + 8, FIELD_W - POWERUP_W / 2 - 8),
      y,
      vy: POWERUP_FALL_SPEED,
    },
    nextId: nextId + 1,
  }
}

function spawnSplitBalls(balls: Ball[], speed: number): Ball[] {
  if (balls.length >= MAX_BALLS) return balls
  const source = balls[0]
  if (!source) return balls
  const baseAngle = Math.atan2(source.vx, -source.vy)
  const deltas = [-0.42, 0.42]
  const out = [...balls]
  for (const delta of deltas) {
    if (out.length >= MAX_BALLS) break
    const a = clamp(baseAngle + delta, -1.15, 1.15)
    const adj = enforceMinVerticalSpeed(speed * Math.sin(a), -Math.abs(speed * Math.cos(a)), speed)
    out.push({ x: source.x, y: source.y, vx: adj.vx, vy: adj.vy })
  }
  return out
}

function rescaleBalls(balls: Ball[], targetSpeed: number): Ball[] {
  return balls.map((b) => {
    const mag = Math.hypot(b.vx, b.vy)
    if (mag < 0.001) return b
    const ratio = targetSpeed / mag
    return { ...b, vx: b.vx * ratio, vy: b.vy * ratio }
  })
}

function stepSingleSubtick(
  state: GardenBreakoutState,
  dt: number,
  rng: Rng,
  events: GardenFrameEvents,
): GardenBreakoutState {
  let wideTicks = Math.max(0, state.wideTicks - dt)
  let slowTicks = Math.max(0, state.slowTicks - dt)
  const wasSlow = state.slowTicks > 0
  const nowSlow = slowTicks > 0

  const activePaddleW = wideTicks > 0 ? WIDE_PADDLE_W : PADDLE_W
  let halfPaddle = activePaddleW / 2
  let paddleX = clampPaddleCenterX(state.paddleX, activePaddleW)
  const targetSpeed = stageBallSpeed(state.stage, nowSlow)

  let bricks = state.bricks
  let score = state.score
  let comboCount = state.comboCount
  let maxCombo = state.maxCombo
  let powerUps = state.powerUps
  let nextPowerUpId = state.nextPowerUpId

  const balls = wasSlow !== nowSlow ? rescaleBalls(state.balls, targetSpeed) : state.balls.map((b) => ({ ...b }))
  const survivingBalls: Ball[] = []
  const r = BALL_R

  for (const ball of balls) {
    let { x, y, vx, vy } = ball
    x += vx * dt
    y += vy * dt

    // 좌우 벽
    if (x - r < 0) {
      x = r
      vx = Math.abs(vx)
      events.wallHit = true
    } else if (x + r > FIELD_W) {
      x = FIELD_W - r
      vx = -Math.abs(vx)
      events.wallHit = true
    }
    // 천장
    if (y - r < 0) {
      y = r
      vy = Math.abs(vy)
      events.wallHit = true
    }

    // 패들 충돌
    const left = paddleX - halfPaddle
    const right = paddleX + halfPaddle
    if (vy > 0 && y + r >= PADDLE_Y && y - r <= PADDLE_Y + PADDLE_H && x >= left - r * 0.85 && x <= right + r * 0.85) {
      y = PADDLE_Y - r
      const rel = clamp((x - paddleX) / halfPaddle, -1, 1)
      const angle = rel * MAX_BOUNCE_ANGLE
      vx = targetSpeed * Math.sin(angle)
      vy = -targetSpeed * Math.cos(angle)
      events.paddleHit = true
      comboCount = 0
    }

    // 벽돌 충돌 (볼당 서브틱 1개: 최소 침투 축 AABB 분리 + 외향 속도 부호 강제)
    for (let i = 0; i < bricks.length; i++) {
      const b = bricks[i]
      if (!b.alive) continue
      const nx = clamp(x, b.x, b.x + BRICK_W)
      const ny = clamp(y, b.y, b.y + BRICK_H)
      const dx = x - nx
      const dy = y - ny
      if (dx * dx + dy * dy > r * r) continue

      const cx = b.x + BRICK_W / 2
      const cy = b.y + BRICK_H / 2
      const sepEps = 0.01
      const penLeft = x + r - b.x
      const penRight = b.x + BRICK_W - (x - r)
      const penTop = y + r - b.y
      const penBottom = b.y + BRICK_H - (y - r)
      const overlapX = Math.min(penLeft, penRight)
      const overlapY = Math.min(penTop, penBottom)

      if (overlapX < overlapY) {
        if (penLeft <= penRight) {
          x = b.x - r - sepEps
          vx = -Math.max(Math.abs(vx), 0.1)
        } else {
          x = b.x + BRICK_W + r + sepEps
          vx = Math.max(Math.abs(vx), 0.1)
        }
      } else if (penTop <= penBottom) {
        y = b.y - r - sepEps
        vy = -Math.max(Math.abs(vy), 0.1)
      } else {
        y = b.y + BRICK_H + r + sepEps
        vy = Math.max(Math.abs(vy), 0.1)
      }

      // 분리 후에도 아레나 벽 범위 경계 유지
      x = clamp(x, r, FIELD_W - r)
      y = Math.max(r, y)

      const safeV = enforceMinVerticalSpeed(vx, vy, targetSpeed)
      vx = safeV.vx
      vy = safeV.vy

      comboCount += 1
      const mult = comboMultiplierFor(comboCount)
      if (mult > maxCombo) maxCombo = mult

      if (bricks === state.bricks) bricks = bricks.slice()
      if (b.hp > 1) {
        const gained = ARMOR_CHIP_POINTS * mult
        bricks[i] = { ...b, hp: 1 }
        score += gained
        events.brickHits.push({
          x: cx,
          y: cy,
          row: b.row,
          points: gained,
          combo: comboCount,
          multiplier: mult,
          crackedOnly: true,
        })
      } else {
        const basePts = brickPoints(b.row) + (b.maxHp === 2 ? ARMOR_BREAK_BONUS : 0)
        const gained = basePts * mult
        bricks[i] = { ...b, alive: false }
        score += gained
        events.brickHits.push({
          x: cx,
          y: cy,
          row: b.row,
          points: gained,
          combo: comboCount,
          multiplier: mult,
          crackedOnly: false,
        })
        const { drop, nextId } = maybeDropPowerUp(cx, cy, powerUps.length, nextPowerUpId, rng)
        nextPowerUpId = nextId
        if (drop) {
          powerUps = powerUps === state.powerUps ? [...powerUps, drop] : [...powerUps, drop]
        }
      }
      break
    }

    if (y - r <= FIELD_H) {
      survivingBalls.push({ x, y, vx, vy })
    }
  }

  // 파워업 낙하 & 패들 수집
  const nextPowerUps: FallingPowerUp[] = []
  let activeBalls = survivingBalls
  for (const pu of powerUps) {
    const ny = pu.y + pu.vy * dt
    const halfW = POWERUP_W / 2
    const halfH = POWERUP_H / 2
    const hitsPaddle =
      ny + halfH >= PADDLE_Y &&
      ny - halfH <= PADDLE_Y + PADDLE_H &&
      pu.x + halfW >= paddleX - halfPaddle &&
      pu.x - halfW <= paddleX + halfPaddle

    if (hitsPaddle) {
      let bonusPoints = 0
      if (pu.kind === 'wide') {
        wideTicks = WIDE_DURATION_TICKS
        halfPaddle = WIDE_PADDLE_W / 2
        paddleX = clampPaddleCenterX(paddleX, WIDE_PADDLE_W)
      } else if (pu.kind === 'slow') {
        slowTicks = SLOW_DURATION_TICKS
        activeBalls = rescaleBalls(activeBalls, stageBallSpeed(state.stage, true))
      } else if (pu.kind === 'multi') {
        if (activeBalls.length >= MAX_BALLS) {
          bonusPoints = MULTI_OVERFLOW_BONUS
          score += bonusPoints
        } else {
          activeBalls = spawnSplitBalls(activeBalls, stageBallSpeed(state.stage, slowTicks > 0))
        }
      }
      events.caughtPowerUp = { kind: pu.kind, x: pu.x, y: PADDLE_Y - 12, bonusPoints }
    } else if (ny - halfH <= FIELD_H) {
      nextPowerUps.push({ ...pu, y: ny })
    }
  }

  // 모든 볼 낙하 → 생명 감소
  if (activeBalls.length === 0) {
    const lives = state.lives - 1
    events.lostLife = true
    if (lives <= 0) {
      events.gameOver = true
      return {
        ...state,
        paddleX,
        balls: [],
        bricks,
        powerUps: [],
        nextPowerUpId,
        wideTicks: 0,
        slowTicks: 0,
        comboCount: 0,
        maxCombo,
        score,
        lives: 0,
        launched: true,
        over: true,
        events,
      }
    }
    return {
      ...state,
      paddleX,
      balls: [serveBall(paddleX)],
      bricks,
      powerUps: [],
      nextPowerUpId,
      wideTicks: 0,
      slowTicks: 0,
      comboCount: 0,
      maxCombo,
      score,
      lives,
      launched: false,
      events,
    }
  }

  // 스테이지 전멸 판정
  const anyAlive = bricks.some((b) => b.alive)
  if (!anyAlive) {
    const bonus = stageClearBonus(state.stage, state.lives)
    const totalScore = score + bonus
    const tourCompleted = !state.endlessMode && state.stage === TOUR_STAGE_COUNT
    events.stageCleared = { stage: state.stage, bonus, tourCompleted }

    if (tourCompleted) {
      return {
        ...state,
        paddleX,
        balls: [serveBall(paddleX)],
        bricks,
        powerUps: [],
        nextPowerUpId,
        wideTicks,
        slowTicks,
        comboCount: 0,
        maxCombo,
        score: totalScore,
        launched: false,
        won: true,
        events,
      }
    }

    // 다음 스테이지로 자동 전환(발사 대기 상태)
    const nextStage = state.stage + 1
    const nextBricks = buildStageBricks(nextStage)
    const nextPaddleX = FIELD_W / 2
    return {
      ...state,
      stage: nextStage,
      waveLoop: Math.floor((nextStage - 1) / STAGE_BLUEPRINTS.length),
      paddleX: nextPaddleX,
      balls: [serveBall(nextPaddleX)],
      bricks: nextBricks,
      totalBricksInStage: nextBricks.length,
      powerUps: [],
      nextPowerUpId,
      wideTicks,
      slowTicks,
      comboCount: 0,
      maxCombo,
      score: totalScore,
      launched: false,
      events,
    }
  }

  return {
    ...state,
    paddleX,
    balls: activeBalls,
    bricks,
    powerUps: nextPowerUps,
    nextPowerUpId,
    wideTicks,
    slowTicks,
    comboCount,
    maxCombo,
    score,
    events,
  }
}

/** 물리 프레임 전진 (큰 dt는 서브스텝 분할로 터널링 방지) */
export function stepGarden(state: GardenBreakoutState, options: GardenStepOptions = {}): GardenBreakoutState {
  if (state.over || state.won) return state
  if (!state.launched) {
    return { ...state, balls: [serveBall(state.paddleX)], events: EMPTY_EVENTS }
  }

  const dt = Math.min(2.5, Math.max(0.05, options.dt ?? 1))
  const rng = options.rng ?? Math.random
  const events: GardenFrameEvents = {
    brickHits: [],
    paddleHit: false,
    wallHit: false,
    lostLife: false,
    caughtPowerUp: null,
    stageCleared: null,
    gameOver: false,
  }

  const steps = dt > 1.2 ? 2 : 1
  const subDt = dt / steps
  let cur = state
  for (let i = 0; i < steps; i++) {
    cur = stepSingleSubtick(cur, subDt, rng, events)
    if (!cur.launched || cur.over || cur.won) break
  }
  return { ...cur, events }
}

/** 남은 벽돌 개수 */
export function remainingBricks(bricks: readonly GardenBrick[]): number {
  let n = 0
  for (const b of bricks) if (b.alive) n++
  return n
}

export type BreakoutHintPhase = 'idle' | 'serve' | 'playing' | 'paused' | 'won' | 'over'

export interface BreakoutHintCopy {
  /** 모바일 전용 1줄 안내 — mouse/click/Space 단어 0건 */
  mobile: string
  /** 데스크톱 전용 1줄 안내 — Tap 단어 0건 */
  desktop: string
}

/** 전 상태 동기화 안내 문구 (모바일: Tap/Drag 전용 1줄 ≤44자, 데스크톱: Mouse/Keyboard 전용) */
export function statusHintCopy(phase: BreakoutHintPhase): BreakoutHintCopy {
  switch (phase) {
    case 'paused':
      return {
        mobile: 'Paused · Tap Resume above to continue.',
        desktop: 'Paused — press P or click Resume to keep playing.',
      }
    case 'won':
      return {
        mobile: 'Tour cleared · Continue or play again above.',
        desktop: 'Garden tour cleared — enter Endless Wave or play again above.',
      }
    case 'over':
      return {
        mobile: 'Out of lives · Try again in the card above.',
        desktop: 'Out of lives — choose Try again in the card above.',
      }
    case 'playing':
      return {
        mobile: 'Slide rail to steer · Catch W, S, M drops.',
        desktop: 'Move with mouse or ← → / A D · P to pause · Catch W, S, M capsules.',
      }
    case 'serve':
      return {
        mobile: 'Aim with rail · Tap board to launch.',
        desktop: 'Aim with mouse or ← → · Click or press Space to launch.',
      }
    case 'idle':
    default:
      return {
        mobile: 'Drag rail to steer · Tap board to launch.',
        desktop: 'Move with mouse or ← → / A D · Click or press Space to launch.',
      }
  }
}

/** 캔버스 발사 대기 프롬프트 문구 (모바일/데스크톱 자동 분기) */
export function launchPromptCopy(isCoarsePointer: boolean, stage: number): { title: string; cue: string } {
  const bp = stageBlueprintFor(stage)
  return {
    title: `Stage ${stage} · ${bp.name}`,
    cue: isCoarsePointer ? 'Tap to launch' : 'Space or click to launch',
  }
}
