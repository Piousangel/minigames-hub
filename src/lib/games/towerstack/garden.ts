/**
 * Tower Stack 'Garden Sky Pagoda' 리마스터 단일 진실 공급원(SSOT):
 * - Quick MiniGames 크림·세피아·보태니컬 정원 팔레트 (DOM·HUD·오버레이·캔버스) 및 WCAG 2.1 + Machado CVD 준수
 * - 8종 세라믹·목재·테라코타·옥빛 정원 블록(인접 층 Normal/Protan/Deutan/Tritan ΔE ≥ 45)
 * - 4구간 고도 스카이(아침 정원 0–9 → 골든 노을 10–19 → 황혼 라벤더 20–29 → 별빛 성층권 30+)
 * - 2.5D 석재 기단(Foundation Pedestal), 컬러 회전 절단 조각, 골든 쇼크웨이브, 확장 글로우, 게임오버 전체 타워 줌아웃 리캡
 */

import { FIELD_W, MAX_WIDTH, type Block, type Slice, type StackState } from './engine'

export const VIEW_H = 416
export const BLOCK_H = 24
const GROUND_H = 56
const PEDESTAL_H = 26
export const BASE_REST_Y = VIEW_H - GROUND_H - PEDESTAL_H - BLOCK_H // 310
const ANCHOR_Y = 148
const CAM_LERP = 0.16
const MAX_DT_FRAMES = 2.0

/** 게임오버 직후 오탭/compat-click 관통 차단 쉴드(ms) */
export const OVERLAY_SHIELD_MS = 450
export const POINTER_COMPAT_CLICK_MS = 550

/** 연속 퍼펙트 콤보 시각 피프 개수 & 고도 눈금 간격 */
export const COMBO_PIPS_COUNT = 3
export const PAGODA_TITLE_MIN_LEVEL = 10
export const TAG_PILL_H = 19
const ALTITUDE_STEP = 10
const WALL_RAIL_W = 4
const WALL_RAIL_X = 2.5
const WALL_RAIL_INSET_Y = 14
export const PLAY_INSET = 12
const PLAY_SCALE_X = (FIELD_W - PLAY_INSET * 2) / FIELD_W
const MOVING_CLEAR_GAP = 6

export function fieldToCanvasX(x: number): number {
  return PLAY_INSET + x * PLAY_SCALE_X
}

export function fieldToCanvasW(w: number): number {
  return w * PLAY_SCALE_X
}

export function milestoneTierForLevel(level: number): 0 | 5 | 10 | 20 {
  if (level <= 0 || level % 5 !== 0) return 0
  if (level % 20 === 0) return 20
  if (level % 10 === 0) return 10
  return 5
}

export function streakFeverTier(combo: number): 0 | 1 | 2 | 3 {
  if (combo >= 8) return 3
  if (combo >= 5) return 2
  if (combo >= 3) return 1
  return 0
}

export interface FeverSkyStyle {
  readonly auraHex: string
  readonly auraStopAlpha: number
  readonly maxAuraAlpha: number
  readonly rayHex: string
  readonly rayAlphaScale: number
}

/**
 * 고도 스카이(명/암)별 피버 오라·광선 상한 SSOT.
 * 다크 스카이(twilight/stratosphere)에서는 Tier 3 최대 오라+광선 중첩 시에도
 * rulerLine/tagBorder ≥ 3.0:1, darkBlockRim ≥ 5.0:1 (4 CVD 전 유형) 유지하도록 알파·명도를 캡핑한다.
 */
export function feverSkyStyleFor(tier: 1 | 2 | 3, isDark: boolean): FeverSkyStyle {
  if (isDark) {
    return {
      auraHex: '#b88628',
      auraStopAlpha: 0.85,
      maxAuraAlpha: tier === 3 ? 0.06 : tier === 2 ? 0.045 : 0.03,
      rayHex: '#c99a3c',
      rayAlphaScale: 0.35,
    }
  }
  return {
    auraHex: tier === 3 ? '#ffe894' : '#f9d66b',
    auraStopAlpha: tier === 3 ? 0.95 : 0.9,
    maxAuraAlpha: tier === 3 ? 0.24 : tier === 2 ? 0.18 : 0.12,
    rayHex: '#fff5d1',
    rayAlphaScale: 0.5,
  }
}

export function towerOverTitle(score: number, newBest: boolean): string {
  if (newBest) return 'New best!'
  return score >= PAGODA_TITLE_MIN_LEVEL ? 'Pagoda complete' : 'Run complete'
}

export function computeSafeLaneTagY(naturalY: number, movingTop: number | null): number {
  if (movingTop === null) return naturalY
  const half = TAG_PILL_H / 2
  const minBlocked = movingTop - half - MOVING_CLEAR_GAP
  const maxBlocked = movingTop + BLOCK_H + half + MOVING_CLEAR_GAP
  if (naturalY <= minBlocked || naturalY >= maxBlocked) return naturalY
  const movingMid = movingTop + BLOCK_H / 2
  if (naturalY <= movingMid) {
    return minBlocked >= 14 ? minBlocked : maxBlocked
  }
  return maxBlocked <= VIEW_H - 18 ? maxBlocked : minBlocked
}

export function computeSafeCalloutY(calloutY: number, movingTop: number | null): number {
  if (movingTop === null) return Math.max(18, calloutY)
  const maxCenterY = movingTop - TAG_PILL_H / 2 - MOVING_CLEAR_GAP - 2
  return Math.max(18, Math.min(calloutY, maxCenterY))
}

export type TowerPhase = 'ready' | 'playing' | 'paused' | 'over'

/** DOM · HUD · 보드 액자 · 버튼 · 오버레이 정원 팔레트 (GameTowerStack.tsx 하드코딩 색 0건) */
export const TOWER_COLORS = {
  paperBg: '#fffaf0',
  boardFrameBg: '#ead9b7',
  boardOuterBorder: '#4a2e16',
  boardShadow: '#3a2410',

  inkDeep: '#3a2410',
  inkSoft: '#5c381a',
  pillBg: '#fffdf7',
  pillBorder: '#5b3a1e',

  btnBg: '#fffdf7',
  btnBorder: '#5b3a1e',
  btnInk: '#3a2410',
  btnActiveBg: '#f3d9aa',
  btnActiveBorder: '#4a2e16',
  btnActiveInk: '#3a2410',
  btnDisabledBg: '#efe2c7',
  btnDisabledBorder: '#7d5632',
  btnDisabledInk: '#5c381a',

  primaryBtnBg: '#a93b1a',
  primaryBtnInk: '#fffdf7',
  primaryBtnShadow: '#68210b',

  dangerBtnBg: '#8c2d19',
  dangerBtnInk: '#fffdf7',
  dangerBtnBorder: '#5a1a0d',

  focusRing: '#a93b1a',
  focusRingLight: '#fffaf0',
  focusRingDark: '#1c1209',

  comboPipEmpty: '#d6c3a1',
  comboPipBorder: '#5b3a1e',
  comboPipFilled: '#9c5a06',
  comboPipGlowBg: '#f7d87c',
  comboPipGlowInk: '#3a2410',

  badgeBestBg: '#8c2d19',
  badgeBestInk: '#fffdf7',
  badgeWideBg: '#1d5c4c',
  badgeWideInk: '#fffdf7',

  readyPillBg: '#fffaf0',
  readyPillBorder: '#4a2e16',
  readyPillShadow: '#3a2410',
  readyPillInk: '#3a2410',
  readyPillSubInk: '#5c381a',

  overlayBackdrop:
    'linear-gradient(180deg, rgba(30, 19, 10, 0.04) 0%, rgba(30, 19, 10, 0.22) 34%, rgba(30, 19, 10, 0.42) 100%)',
  pausedBackdrop: 'rgba(30, 19, 10, 0.56)',
  overlayGoalInk: '#78350f',
  overlayAccentInk: '#7a2210',
  overlaySuccessInk: '#184e3f',
  modalBg: '#fff8ea',
  modalBorder: '#4a2e16',
  modalShadow: '#3a2410',
  cardSubBg: '#f7ecda',
  cardSubBorder: '#6b4423',

  submitDisabledBg: '#efe2c7',
  submitDisabledBorder: '#6b4423',
  submitDisabledInk: '#4a2e16',
} as const

interface BlockMaterial {
  readonly id: string
  readonly kind: 'clay' | 'stone' | 'ceramic' | 'wood'
  readonly faceTop: string
  readonly faceBot: string
  readonly topBevel: string
  readonly sideShade: string
  readonly bottomLip: string
  readonly outline: string
  readonly grain: string
  readonly isLight: boolean
}

/**
 * 8종 보태니컬 세라믹·목재·테라코타·옥빛 정원 블록.
 * 인접 블록 간 명도(어둠↔밝음)와 색상(난색↔한색)을 교차해
 * Normal / Protan / Deutan / Tritan 전 모드에서 인접 ΔE ≥ 45 보장.
 */
export const BLOCK_MATERIALS: readonly BlockMaterial[] = [
  {
    id: 'terracotta',
    kind: 'clay',
    faceTop: '#c4583c',
    faceBot: '#9e3b24',
    topBevel: '#e0896d',
    sideShade: '#7d2c19',
    bottomLip: '#6b2313',
    outline: '#3e180e',
    grain: 'rgba(255, 232, 212, 0.16)',
    isLight: false,
  },
  {
    id: 'limestone',
    kind: 'stone',
    faceTop: '#f5e7cc',
    faceBot: '#dfd0b0',
    topBevel: '#fff8e8',
    sideShade: '#c2ae89',
    bottomLip: '#a9946e',
    outline: '#4f3a22',
    grain: 'rgba(91, 58, 30, 0.12)',
    isLight: true,
  },
  {
    id: 'jade',
    kind: 'ceramic',
    faceTop: '#296e61',
    faceBot: '#1b4e44',
    topBevel: '#5aa091',
    sideShade: '#133b33',
    bottomLip: '#0e2d27',
    outline: '#0d2620',
    grain: 'rgba(220, 250, 240, 0.16)',
    isLight: false,
  },
  {
    id: 'cedar',
    kind: 'wood',
    faceTop: '#e9b45a',
    faceBot: '#cc8f32',
    topBevel: '#f7d492',
    sideShade: '#ab7220',
    bottomLip: '#8c5a15',
    outline: '#4c2e0a',
    grain: 'rgba(92, 50, 12, 0.16)',
    isLight: true,
  },
  {
    id: 'indigo',
    kind: 'stone',
    faceTop: '#39517d',
    faceBot: '#253759',
    topBevel: '#6782b0',
    sideShade: '#1b2944',
    bottomLip: '#141e33',
    outline: '#101829',
    grain: 'rgba(220, 232, 255, 0.15)',
    isLight: false,
  },
  {
    id: 'apricot',
    kind: 'ceramic',
    faceTop: '#f5c7a8',
    faceBot: '#e3a57f',
    topBevel: '#ffe3ce',
    sideShade: '#c4835d',
    bottomLip: '#a86a46',
    outline: '#59311d',
    grain: 'rgba(255, 248, 240, 0.24)',
    isLight: true,
  },
  {
    id: 'walnut',
    kind: 'wood',
    faceTop: '#6b422b',
    faceBot: '#4c2c1b',
    topBevel: '#946347',
    sideShade: '#381e11',
    bottomLip: '#2a150b',
    outline: '#211008',
    grain: 'rgba(255, 226, 198, 0.15)',
    isLight: false,
  },
  {
    id: 'celadon',
    kind: 'ceramic',
    faceTop: '#c4dfd1',
    faceBot: '#9fc4b2',
    topBevel: '#e2f3ea',
    sideShade: '#7ea593',
    bottomLip: '#668c7a',
    outline: '#274236',
    grain: 'rgba(255, 255, 255, 0.25)',
    isLight: true,
  },
] as const

export function blockMaterialForLevel(level: number): BlockMaterial {
  const n = BLOCK_MATERIALS.length
  return BLOCK_MATERIALS[((Math.floor(level) % n) + n) % n]
}

type AltitudeBandId = 'morning' | 'golden' | 'twilight' | 'stratosphere'

interface AltitudeBand {
  readonly id: AltitudeBandId
  readonly label: string
  readonly minLevel: number
  readonly isDark: boolean
  readonly skyTop: string
  readonly skyMid: string
  readonly skyBot: string
  readonly cloudFill: string
  readonly cloudShade: string
  readonly wallGuide: string
  readonly wallGuideAccent: string
  readonly rulerLine: string
  readonly bestLine: string
  readonly bestTagBorder: string
  readonly wideCalloutBorder: string
  readonly darkBlockRim: string
  readonly tagBg: string
  readonly tagInk: string
  readonly tagBorder: string
  readonly celestialFill: string
  readonly celestialHalo: string
}

export const ALTITUDE_BANDS: readonly AltitudeBand[] = [
  {
    id: 'morning',
    label: 'Morning Garden',
    minLevel: 0,
    isDark: false,
    skyTop: '#f7f0dc',
    skyMid: '#e8efe2',
    skyBot: '#d2e2d4',
    cloudFill: '#fffdf5',
    cloudShade: '#e3e8dc',
    wallGuide: '#6b4c2e',
    wallGuideAccent: '#4a2e16',
    rulerLine: 'rgba(74, 46, 22, 0.66)',
    bestLine: '#8c2d19',
    bestTagBorder: '#4a2e16',
    wideCalloutBorder: '#0f362c',
    darkBlockRim: '#3a2410',
    tagBg: '#fffaf0',
    tagInk: '#3a2410',
    tagBorder: '#5b3a1e',
    celestialFill: '#f9d877',
    celestialHalo: 'rgba(249, 216, 119, 0.28)',
  },
  {
    id: 'golden',
    label: 'Golden Sunset',
    minLevel: 10,
    isDark: false,
    skyTop: '#f6d7ac',
    skyMid: '#eba97c',
    skyBot: '#dc8d6a',
    cloudFill: '#fff1db',
    cloudShade: '#e5b28c',
    wallGuide: '#4f2814',
    wallGuideAccent: '#381a0c',
    rulerLine: 'rgba(58, 30, 14, 0.76)',
    bestLine: '#731e0d',
    bestTagBorder: '#381a0c',
    wideCalloutBorder: '#0f362c',
    darkBlockRim: '#3a2410',
    tagBg: '#fffaf0',
    tagInk: '#3a2410',
    tagBorder: '#5b3a1e',
    celestialFill: '#ffe3a3',
    celestialHalo: 'rgba(255, 227, 163, 0.32)',
  },
  {
    id: 'twilight',
    label: 'Twilight Sky',
    minLevel: 20,
    isDark: true,
    skyTop: '#40365e',
    skyMid: '#5f4870',
    skyBot: '#7d5773',
    cloudFill: '#a8849b',
    cloudShade: '#795a73',
    wallGuide: '#fff3dc',
    wallGuideAccent: '#f2dec0',
    rulerLine: 'rgba(255, 243, 220, 0.86)',
    bestLine: '#ffe27a',
    bestTagBorder: '#fff3dc',
    wideCalloutBorder: '#fff3dc',
    darkBlockRim: '#fff3dc',
    tagBg: '#2a1d12',
    tagInk: '#fff8e8',
    tagBorder: '#fff3dc',
    celestialFill: '#fff3cc',
    celestialHalo: 'rgba(255, 243, 204, 0.22)',
  },
  {
    id: 'stratosphere',
    label: 'Starlight Canopy',
    minLevel: 30,
    isDark: true,
    skyTop: '#192038',
    skyMid: '#232c4c',
    skyBot: '#2f3557',
    cloudFill: '#465078',
    cloudShade: '#323a5c',
    wallGuide: '#f2dec0',
    wallGuideAccent: '#e8cfa3',
    rulerLine: 'rgba(255, 243, 220, 0.82)',
    bestLine: '#ffd966',
    bestTagBorder: '#fff3dc',
    wideCalloutBorder: '#fff3dc',
    darkBlockRim: '#fff3dc',
    tagBg: '#2a1d12',
    tagInk: '#fff8e8',
    tagBorder: '#fff3dc',
    celestialFill: '#fde9a6',
    celestialHalo: 'rgba(253, 233, 166, 0.2)',
  },
] as const

export function altitudeBandFor(level: number): AltitudeBand {
  const safe = Math.max(0, Math.floor(level))
  let chosen = ALTITUDE_BANDS[0]
  for (const band of ALTITUDE_BANDS) {
    if (safe >= band.minLevel) chosen = band
  }
  return chosen
}

export function nextMilestoneFor(score: number): { target: number; label: string } {
  const safe = Math.max(0, Math.floor(score))
  const target = (Math.floor(safe / ALTITUDE_STEP) + 1) * ALTITUDE_STEP
  const band = altitudeBandFor(target)
  return {
    target,
    label: band.label,
  }
}

function parseHex(hex: string): [number, number, number] {
  const h = hex.startsWith('#') ? hex.slice(1) : hex
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ]
}

export function lerpHex(a: string, b: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t))
  const [r1, g1, b1] = parseHex(a)
  const [r2, g2, b2] = parseHex(b)
  const r = Math.round(r1 + (r2 - r1) * clamped)
  const g = Math.round(g1 + (g2 - g1) * clamped)
  const bl = Math.round(b1 + (b2 - b1) * clamped)
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`
}

interface SkySample {
  band: AltitudeBand
  skyTop: string
  skyMid: string
  skyBot: string
  starAlpha: number
}

/** 고도에 따라 인접 스카이 구간을 2층에 걸쳐 부드럽게 보간한다. */
export function skySampleFor(altitudeLevel: number): SkySample {
  const lvl = Math.max(0, altitudeLevel)
  const cur = altitudeBandFor(lvl)
  const idx = ALTITUDE_BANDS.indexOf(cur)
  const next = ALTITUDE_BANDS[idx + 1]

  let skyTop = cur.skyTop
  let skyMid = cur.skyMid
  let skyBot = cur.skyBot

  if (next) {
    const startBlend = next.minLevel - 2
    if (lvl > startBlend) {
      const t = Math.max(0, Math.min(1, (lvl - startBlend) / 2))
      skyTop = lerpHex(cur.skyTop, next.skyTop, t)
      skyMid = lerpHex(cur.skyMid, next.skyMid, t)
      skyBot = lerpHex(cur.skyBot, next.skyBot, t)
    }
  }

  let starAlpha = 0
  if (lvl >= 18) {
    starAlpha = Math.min(1, (lvl - 18) / 12)
  }

  return { band: cur, skyTop, skyMid, skyBot, starAlpha }
}

// ---- Geometry & Camera ----

export function worldTopOf(level: number): number {
  return -level * BLOCK_H
}

export function cameraTargetFor(towerLen: number): number {
  return Math.min(-BASE_REST_Y, worldTopOf(towerLen) - ANCHOR_Y)
}

// ---- Perfect Combo & Width Growth Evaluation ----

interface DropFeedback {
  grew: boolean
  growthPx: number
  canGrowNext: boolean
  pipsFilled: number
  combo: number
  feverTier: 0 | 1 | 2 | 3
  calloutText: string
  calloutTone: 'normal' | 'perfect' | 'wide'
}

export function evaluateDropFeedback(params: {
  prevWidth: number
  placedWidth: number
  perfect: boolean
  comboAfter: number
}): DropFeedback {
  const { prevWidth, placedWidth, perfect, comboAfter } = params
  const growthPx = Math.max(0, Math.round(placedWidth - prevWidth))
  const grew = perfect && growthPx > 0
  const canGrowNext = placedWidth < MAX_WIDTH
  const pipsFilled =
    comboAfter <= 0 ? 0 : ((comboAfter - 1) % COMBO_PIPS_COUNT) + 1
  const feverTier = perfect ? streakFeverTier(comboAfter) : 0

  let calloutText = '+1'
  let calloutTone: 'normal' | 'perfect' | 'wide' = 'normal'
  if (grew) {
    calloutTone = 'wide'
    calloutText = comboAfter > 1 ? `PERFECT ×${comboAfter} · WIDE +` : 'PERFECT · WIDE +'
  } else if (perfect) {
    calloutTone = 'perfect'
    calloutText = comboAfter > 1 ? `PERFECT ×${comboAfter}` : 'PERFECT'
  }

  return {
    grew,
    growthPx,
    canGrowNext,
    pipsFilled,
    combo: comboAfter,
    feverTier,
    calloutText,
    calloutTone,
  }
}

export function towerHintCopy(
  phase: TowerPhase,
  canGrow: boolean,
): { mobile: string; desktop: string } {
  if (phase === 'over') {
    return {
      mobile: 'Tap Stack again to build a new pagoda.',
      desktop: 'Click Stack again or press Space to retry.',
    }
  }
  if (phase === 'paused') {
    return {
      mobile: 'Paused — tap Resume to continue.',
      desktop: 'Paused — click Resume or press P.',
    }
  }
  if (phase === 'ready') {
    return {
      mobile: 'Tap to start — Perfect drops widen & build streak.',
      desktop: 'Click or press Space — Perfect drops widen & build streak.',
    }
  }
  if (canGrow) {
    return {
      mobile: 'Land a Perfect drop to widen the block & build streak.',
      desktop: 'Land a Perfect drop to widen the block & build streak.',
    }
  }
  return {
    mobile: 'Tap to drop — chain 3 Perfects for Gold Streak!',
    desktop: 'Click or press Space — chain 3 Perfects for Gold Streak!',
  }
}

// ---- Visual Physics & Effects Pool (Pure, Deterministic) ----

interface GardenSliver {
  x: number
  width: number
  y: number
  vy: number
  vx: number
  rot: number
  vrot: number
  life: number
  level: number
}

interface PerfectRipple {
  x: number
  y: number
  width: number
  height: number
  progress: number // 0 → 1
  grew: boolean
  tier: 0 | 1 | 2 | 3
}

interface GardenSpark {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  life: number // 1 → 0
  color: string
  rot: number
}

interface CanvasCallout {
  x: number
  y: number
  text: string
  tone: 'normal' | 'perfect' | 'wide'
  life: number // 1 → 0
}

interface SquashPulse {
  level: number
  progress: number // 0 → 1
  expanded: boolean
}

export interface TowerEffectsState {
  camera: number
  camTarget: number
  skyTime: number
  slivers: GardenSliver[]
  ripples: PerfectRipple[]
  sparks: GardenSpark[]
  callouts: CanvasCallout[]
  squash: SquashPulse | null
  shake: number
  feverTier: 0 | 1 | 2 | 3
  feverGlow: number // 0 → 1
  recapZoom: number // 0 (gameplay) → 1 (full-tower zoom-out recap)
}

export function createTowerEffects(initialCam: number): TowerEffectsState {
  return {
    camera: initialCam,
    camTarget: initialCam,
    skyTime: 0,
    slivers: [],
    ripples: [],
    sparks: [],
    callouts: [],
    squash: null,
    shake: 0,
    feverTier: 0,
    feverGlow: 0,
    recapZoom: 0,
  }
}

export function spawnSlivers(
  effects: TowerEffectsState,
  slices: readonly Slice[],
  level: number,
  screenY: number,
  missed: boolean,
  belowCenterX: number,
  reduced: boolean,
): void {
  if (missed) {
    effects.feverTier = 0
    effects.feverGlow = 0
  }
  if (reduced) return
  for (const sl of slices) {
    const sliverCenter = sl.x + sl.width / 2
    const toRight = sliverCenter >= belowCenterX
    const dir = toRight ? 1 : -1
    effects.slivers.push({
      x: fieldToCanvasX(sl.x),
      width: fieldToCanvasW(sl.width),
      y: screenY,
      vy: missed ? 1.4 : 0.85,
      vx: missed ? dir * 0.7 : dir * 1.65,
      rot: 0,
      vrot: dir * (missed ? 0.045 : 0.068),
      life: 1,
      level,
    })
  }
}

const SPARK_COLORS = ['#f9d66b', '#fff3c4', '#e0896d', '#5aa091'] as const

export function spawnLandFeedback(
  effects: TowerEffectsState,
  params: {
    placed: Block
    level: number
    screenY: number
    feedback: DropFeedback
  },
  reduced: boolean,
): void {
  const { placed, level, screenY, feedback } = params
  effects.feverTier = reduced ? 0 : feedback.feverTier
  if (reduced) {
    effects.feverGlow = 0
    return
  }

  effects.feverGlow = feedback.feverTier > 0 ? 1 : 0
  effects.squash = {
    level,
    progress: 0,
    expanded: feedback.grew,
  }

  const visX = fieldToCanvasX(placed.x)
  const visW = fieldToCanvasW(placed.width)
  const cx = Math.max(66, Math.min(FIELD_W - 66, visX + visW / 2))
  // Spawn safely above the NEXT moving block's sweep lane (screenY - BLOCK_H) so callouts never obstruct aim.
  const nextMovingTop = screenY - BLOCK_H
  const cy = computeSafeCalloutY(nextMovingTop - 22, nextMovingTop)
  effects.callouts.push({
    x: cx,
    y: cy,
    text: feedback.calloutText,
    tone: feedback.calloutTone,
    life: 1,
  })

  if (feedback.calloutTone !== 'normal') {
    const tier = feedback.feverTier
    effects.ripples.push({
      x: visX,
      y: screenY,
      width: visW,
      height: BLOCK_H,
      progress: 0,
      grew: feedback.grew,
      tier,
    })
    if (tier >= 1) {
      effects.ripples.push({
        x: visX - 3,
        y: screenY - 2,
        width: visW + 6,
        height: BLOCK_H + 4,
        progress: -0.18,
        grew: true,
        tier,
      })
    }
    if (tier >= 3) {
      effects.ripples.push({
        x: visX - 6,
        y: screenY - 4,
        width: visW + 12,
        height: BLOCK_H + 8,
        progress: -0.34,
        grew: true,
        tier,
      })
    }

    const baseCount = feedback.grew ? 14 : 10
    const count = baseCount + tier * 4
    for (let i = 0; i < count; i++) {
      const fromRight = i % 2 === 1
      const spread = (Math.floor(i / 2) / Math.max(1, count / 2)) * 1.15
      const angle = (fromRight ? -0.35 : Math.PI + 0.35) + (fromRight ? -spread : spread)
      const speed = 1.6 + (i % 3) * 0.75 + tier * 0.22
      effects.sparks.push({
        x: fromRight ? visX + visW - 2 : visX + 2,
        y: screenY + BLOCK_H * 0.45,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.9,
        size: 3 + (i % 3) + (tier >= 2 ? 0.6 : 0),
        life: 1,
        color: tier >= 2 && i % 2 === 0 ? '#f9d66b' : SPARK_COLORS[(level + i) % SPARK_COLORS.length],
        rot: (i * 0.7) % Math.PI,
      })
    }
  }
}

export function hasActiveEffects(effects: TowerEffectsState, isOver: boolean): boolean {
  const camDiff = Math.abs(effects.camTarget - effects.camera) > 0.25
  const recapPending = isOver && effects.recapZoom < 0.99
  return (
    camDiff ||
    recapPending ||
    effects.slivers.length > 0 ||
    effects.ripples.length > 0 ||
    effects.sparks.length > 0 ||
    effects.callouts.length > 0 ||
    effects.squash !== null ||
    effects.shake > 0.05 ||
    (isOver && effects.feverGlow > 0.02)
  )
}

export function stepTowerEffects(
  effects: TowerEffectsState,
  targetCam: number,
  dt: number,
  isOver: boolean,
  reduced: boolean,
): boolean {
  const safeDt = Math.max(0, Math.min(MAX_DT_FRAMES, dt))
  effects.camTarget = targetCam

  if (reduced) {
    effects.camera = targetCam
    effects.slivers = []
    effects.ripples = []
    effects.sparks = []
    effects.callouts = []
    effects.squash = null
    effects.shake = 0
    effects.feverTier = 0
    effects.feverGlow = 0
    effects.recapZoom = isOver ? 1 : 0
    return false
  }

  effects.skyTime += safeDt
  effects.camera += (targetCam - effects.camera) * Math.min(1, CAM_LERP * safeDt)
  if (Math.abs(targetCam - effects.camera) < 0.2) effects.camera = targetCam

  if (isOver) {
    effects.recapZoom = Math.min(1, effects.recapZoom + 0.065 * safeDt)
    effects.feverGlow = Math.max(0, effects.feverGlow - 0.08 * safeDt)
    if (effects.feverGlow <= 0.02) {
      effects.feverGlow = 0
      effects.feverTier = 0
    }
  } else {
    effects.recapZoom = 0
    const floor = effects.feverTier === 0 ? 0 : 0.28 + effects.feverTier * 0.14
    if (effects.feverGlow > floor) {
      effects.feverGlow = Math.max(floor, effects.feverGlow - 0.02 * safeDt)
    } else if (effects.feverTier === 0) {
      effects.feverGlow = 0
    }
  }

  if (effects.slivers.length > 0) {
    const next: GardenSliver[] = []
    for (const s of effects.slivers) {
      const ny = s.y + s.vy * safeDt
      const life = s.life - 0.022 * safeDt
      if (life > 0 && ny < VIEW_H + 56) {
        next.push({
          ...s,
          x: s.x + s.vx * safeDt,
          y: ny,
          vy: s.vy + 0.52 * safeDt,
          rot: s.rot + s.vrot * safeDt,
          life,
        })
      }
    }
    effects.slivers = next
  }

  if (effects.ripples.length > 0) {
    effects.ripples = effects.ripples
      .map((r) => ({ ...r, progress: r.progress + 0.055 * safeDt }))
      .filter((r) => r.progress < 1)
  }

  if (effects.sparks.length > 0) {
    effects.sparks = effects.sparks
      .map((sp) => ({
        ...sp,
        x: sp.x + sp.vx * safeDt,
        y: sp.y + sp.vy * safeDt,
        vy: sp.vy + 0.14 * safeDt,
        rot: sp.rot + 0.09 * safeDt,
        life: sp.life - 0.032 * safeDt,
      }))
      .filter((sp) => sp.life > 0)
  }

  if (effects.callouts.length > 0) {
    effects.callouts = effects.callouts
      .map((c) => ({
        ...c,
        y: c.y - 0.45 * safeDt,
        life: c.life - 0.024 * safeDt,
      }))
      .filter((c) => c.life > 0)
  }

  if (effects.squash) {
    const p = effects.squash.progress + 0.11 * safeDt
    effects.squash = p >= 1 ? null : { ...effects.squash, progress: p }
  }

  if (effects.shake > 0) {
    effects.shake = Math.max(0, effects.shake - 0.55 * safeDt)
  }

  return hasActiveEffects(effects, isOver)
}

// ---- Canvas 2.5D Garden Sky Pagoda Renderer ----

const CLOUDS: readonly { baseX: number; y: number; scale: number; speed: number }[] = [
  { baseX: 42, y: 54, scale: 0.9, speed: 0.08 },
  { baseX: 196, y: 88, scale: 0.72, speed: 0.055 },
  { baseX: 118, y: 132, scale: 0.62, speed: 0.04 },
]

const STARS: readonly { x: number; y: number; r: number; phase: number }[] = [
  { x: 34, y: 36, r: 1.4, phase: 0.2 },
  { x: 78, y: 64, r: 1.1, phase: 1.3 },
  { x: 122, y: 28, r: 1.6, phase: 2.1 },
  { x: 168, y: 52, r: 1.2, phase: 0.8 },
  { x: 214, y: 32, r: 1.5, phase: 2.9 },
  { x: 266, y: 58, r: 1.3, phase: 1.7 },
  { x: 288, y: 96, r: 1.1, phase: 0.4 },
  { x: 52, y: 108, r: 1.3, phase: 2.4 },
  { x: 146, y: 94, r: 1.0, phase: 1.1 },
  { x: 238, y: 118, r: 1.4, phase: 2.7 },
]

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2))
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
  x: number,
  y: number,
  scale: number,
  fill: string,
  shade: string,
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  ctx.fillStyle = shade
  ctx.beginPath()
  ctx.ellipse(2, 6, 28, 9, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.arc(-14, 2, 11, 0, Math.PI * 2)
  ctx.arc(0, -3, 14, 0, Math.PI * 2)
  ctx.arc(15, 2, 10, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function draw25DBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  level: number,
  opts: { moving?: boolean; expandedGlow?: number; castShadow?: boolean; isDark?: boolean; darkRim?: string } = {},
): void {
  if (w < 0.8) return
  const mat = blockMaterialForLevel(level)
  const bh = h - 1.5
  const r = Math.min(4.5, w / 3)

  ctx.save()

  // Contact shadow onto block below
  if (opts.castShadow) {
    ctx.fillStyle = 'rgba(32, 18, 8, 0.24)'
    roundRectPath(ctx, x + 2, y + bh - 1, Math.max(0, w - 4), 4, 2)
    ctx.fill()
  }

  // Main front face gradient
  const grad = ctx.createLinearGradient(x, y, x, y + bh)
  grad.addColorStop(0, mat.faceTop)
  grad.addColorStop(1, mat.faceBot)
  ctx.fillStyle = grad
  roundRectPath(ctx, x, y, w, bh, r)
  ctx.fill()

  // Clip interior for 2.5D bevels & subtle tactile grain
  ctx.save()
  roundRectPath(ctx, x, y, w, bh, r)
  ctx.clip()

  // Top illuminated bevel lip
  ctx.fillStyle = mat.topBevel
  ctx.fillRect(x, y, w, 5)

  // Right depth facet (2.5D thickness cue)
  const sideW = Math.min(6, Math.max(2, w * 0.08))
  ctx.fillStyle = mat.sideShade
  ctx.fillRect(x + w - sideW, y + 4, sideW, bh - 4)

  // Bottom shadow rim
  ctx.fillStyle = mat.bottomLip
  ctx.fillRect(x, y + bh - 3.5, w, 3.5)

  // Subtle deterministic material texture (woodgrain / stone mortar / ceramic glaze)
  ctx.fillStyle = mat.grain
  if (mat.kind === 'wood') {
    ctx.fillRect(x + 6, y + 9, Math.max(0, w - 16), 1.4)
    ctx.fillRect(x + 12, y + 14.5, Math.max(0, w - 26), 1.2)
  } else if (mat.kind === 'stone') {
    const seam1 = x + w * 0.34
    const seam2 = x + w * 0.68
    if (w > 48) {
      ctx.fillRect(seam1, y + 5, 1.2, bh - 8)
      ctx.fillRect(seam2, y + 5, 1.2, bh - 8)
    }
  } else {
    // Ceramic/terracotta subtle top-left glaze sheen
    ctx.fillRect(x + 5, y + 2, Math.min(28, w * 0.32), 2)
  }

  ctx.restore()

  // Crisp botanical outline — bright cream rim on dark skies for ≥5.3:1 silhouette separation
  const useLightRim = Boolean(opts.isDark) && (!mat.isLight || Boolean(opts.moving))
  ctx.strokeStyle = useLightRim
    ? (opts.darkRim ?? '#fff3dc')
    : opts.moving
      ? '#3a2410'
      : mat.outline
  ctx.lineWidth = opts.moving || useLightRim ? 1.6 : 1.2
  roundRectPath(ctx, x + 0.5, y + 0.5, Math.max(0, w - 1), bh - 1, r)
  ctx.stroke()

  // Golden edge expansion glow when a perfect drop regrows width
  if (opts.expandedGlow && opts.expandedGlow > 0) {
    ctx.save()
    ctx.globalAlpha = opts.expandedGlow * 0.85
    ctx.strokeStyle = '#f9d66b'
    ctx.lineWidth = 3
    roundRectPath(ctx, x - 1.5, y - 1.5, w + 3, bh + 3, r + 1.5)
    ctx.stroke()
    ctx.restore()
  }

  ctx.restore()
}

function drawMilestoneOrnament(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  tier: 5 | 10 | 20,
  opts: { isDark: boolean; darkRim: string; skyTime: number; reduced: boolean },
): void {
  if (w < 24) return
  const eaveOut = tier === 20 ? 8 : tier === 10 ? 6.5 : 4.5
  const leftTip = Math.max(WALL_RAIL_X + WALL_RAIL_W + 2, x - eaveOut)
  const rightTip = Math.min(FIELD_W - WALL_RAIL_X - WALL_RAIL_W - 2, x + w + eaveOut)
  const roofH = tier === 20 ? 5.5 : tier === 10 ? 4.5 : 3.5

  ctx.save()

  // Sweeping upturned pagoda eaves cap along the top edge of the milestone floor
  ctx.fillStyle = tier === 20 ? '#5b3a1e' : '#4a2e16'
  ctx.beginPath()
  ctx.moveTo(leftTip, y + 1.5)
  ctx.quadraticCurveTo(x + 2, y + 2.5, x + 5, y - 0.5)
  ctx.lineTo(x + w - 5, y - 0.5)
  ctx.quadraticCurveTo(x + w - 2, y + 2.5, rightTip, y + 1.5)
  ctx.lineTo(rightTip - 1.5, y + roofH)
  ctx.lineTo(leftTip + 1.5, y + roofH)
  ctx.closePath()
  ctx.fill()

  ctx.strokeStyle = opts.isDark ? opts.darkRim : '#3a2410'
  ctx.lineWidth = 1.1
  ctx.stroke()

  // Warm golden roof ridge & eave finial studs
  ctx.fillStyle = '#f9d66b'
  ctx.fillRect(x + 6, y + 0.8, Math.max(0, w - 12), tier === 20 ? 2 : 1.4)
  ctx.beginPath()
  ctx.arc(leftTip + 1.5, y + 1.5, tier === 20 ? 2.1 : 1.5, 0, Math.PI * 2)
  ctx.arc(rightTip - 1.5, y + 1.5, tier === 20 ? 2.1 : 1.5, 0, Math.PI * 2)
  ctx.fill()

  // 10F & 20F hanging miniature pagoda lanterns tucked beneath the eaves
  if (tier >= 10 && w >= 34) {
    const drawMiniLantern = (lx: number) => {
      const ly = y + roofH + 1
      if (tier === 20) {
        const pulse = opts.reduced ? 0.24 : 0.18 + 0.1 * Math.sin(opts.skyTime * 0.07)
        ctx.save()
        ctx.globalAlpha = pulse
        ctx.fillStyle = '#f9d66b'
        ctx.beginPath()
        ctx.arc(lx, ly + 4, 6.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
      ctx.fillStyle = '#3a2410'
      ctx.fillRect(lx - 0.5, y + roofH - 0.5, 1, 2.2)
      ctx.fillStyle = '#9e3b24'
      roundRectPath(ctx, lx - 2.6, ly + 1, 5.2, 6.4, 2)
      ctx.fill()
      ctx.fillStyle = '#f9d66b'
      ctx.fillRect(lx - 1.3, ly + 2.4, 2.6, 3.4)
      ctx.strokeStyle = opts.isDark ? opts.darkRim : '#3a2410'
      ctx.lineWidth = 0.8
      roundRectPath(ctx, lx - 2.6, ly + 1, 5.2, 6.4, 2)
      ctx.stroke()
    }
    drawMiniLantern(leftTip + 3.2)
    drawMiniLantern(rightTip - 3.2)
  }

  ctx.restore()
}

function drawPedestalAndGarden(ctx: CanvasRenderingContext2D, baseBlock: Block, baseScreenY: number): void {
  const pedTop = baseScreenY + BLOCK_H - 1
  const groundTop = pedTop + PEDESTAL_H

  if (pedTop > VIEW_H + 80) return

  const baseVisX = fieldToCanvasX(baseBlock.x)
  const baseVisW = fieldToCanvasW(baseBlock.width)

  // Distant garden hill & foliage silhouette
  ctx.save()
  ctx.fillStyle = '#8aa884'
  ctx.beginPath()
  ctx.moveTo(0, groundTop + 8)
  ctx.quadraticCurveTo(85, groundTop - 18, 175, groundTop + 2)
  ctx.quadraticCurveTo(255, groundTop - 16, FIELD_W, groundTop + 4)
  ctx.lineTo(FIELD_W, VIEW_H + 80)
  ctx.lineTo(0, VIEW_H + 80)
  ctx.closePath()
  ctx.fill()

  // Foreground mossy garden terrace
  const grassGrad = ctx.createLinearGradient(0, groundTop - 4, 0, groundTop + GROUND_H + 40)
  grassGrad.addColorStop(0, '#5a8255')
  grassGrad.addColorStop(0.45, '#436940')
  grassGrad.addColorStop(1, '#314f2f')
  ctx.fillStyle = grassGrad
  ctx.fillRect(0, groundTop - 2, FIELD_W, GROUND_H + 90)

  // Warm stone garden path border line
  ctx.fillStyle = '#73996b'
  ctx.fillRect(0, groundTop - 2, FIELD_W, 3)

  // Decorative miniature garden bushes beside pedestal
  const cx = baseVisX + baseVisW / 2
  const pedW = baseVisW + 34
  const pedX = cx - pedW / 2

  ctx.fillStyle = '#385d37'
  ctx.beginPath()
  ctx.arc(pedX - 18, groundTop - 1, 13, Math.PI, 0)
  ctx.arc(pedX - 5, groundTop - 1, 9, Math.PI, 0)
  ctx.arc(pedX + pedW + 18, groundTop - 1, 13, Math.PI, 0)
  ctx.arc(pedX + pedW + 5, groundTop - 1, 9, Math.PI, 0)
  ctx.fill()

  // Small terracotta garden lanterns on left & right
  const drawLantern = (lx: number) => {
    ctx.fillStyle = '#9e3b24'
    roundRectPath(ctx, lx - 5, groundTop - 14, 10, 14, 2)
    ctx.fill()
    ctx.fillStyle = '#f9d66b'
    ctx.fillRect(lx - 2.5, groundTop - 11, 5, 5)
    ctx.fillStyle = '#4a2e16'
    ctx.fillRect(lx - 7, groundTop - 16, 14, 3)
  }
  drawLantern(28)
  drawLantern(FIELD_W - 28)

  // Pedestal ground cast shadow
  ctx.fillStyle = 'rgba(26, 40, 22, 0.35)'
  ctx.beginPath()
  ctx.ellipse(cx, groundTop + 2, pedW * 0.56, 6, 0, 0, Math.PI * 2)
  ctx.fill()

  // Handcrafted 2-tier Stone Foundation Pedestal
  const capW = baseVisW + 18
  const capX = cx - capW / 2

  // Upper plinth cap
  const capGrad = ctx.createLinearGradient(0, pedTop, 0, pedTop + 10)
  capGrad.addColorStop(0, '#efe1c4')
  capGrad.addColorStop(1, '#cbb692')
  ctx.fillStyle = capGrad
  roundRectPath(ctx, capX, pedTop, capW, 10, 3)
  ctx.fill()
  ctx.strokeStyle = '#4a2e16'
  ctx.lineWidth = 1.4
  ctx.stroke()

  // Lower stepped stone foundation
  const baseGrad = ctx.createLinearGradient(0, pedTop + 9, 0, groundTop + 2)
  baseGrad.addColorStop(0, '#d8c5a3')
  baseGrad.addColorStop(1, '#a9916d')
  ctx.fillStyle = baseGrad
  roundRectPath(ctx, pedX, pedTop + 9, pedW, PEDESTAL_H - 7, 3)
  ctx.fill()
  ctx.strokeStyle = '#4a2e16'
  ctx.lineWidth = 1.4
  ctx.stroke()

  // Carved stone block seams on pedestal
  ctx.strokeStyle = 'rgba(74, 46, 22, 0.32)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(pedX + pedW * 0.32, pedTop + 10)
  ctx.lineTo(pedX + pedW * 0.32, groundTop + 1)
  ctx.moveTo(pedX + pedW * 0.68, pedTop + 10)
  ctx.lineTo(pedX + pedW * 0.68, groundTop + 1)
  ctx.stroke()

  // Soft moss accents on pedestal corners
  ctx.fillStyle = '#5a8255'
  ctx.beginPath()
  ctx.ellipse(pedX + 10, groundTop + 1, 8, 3, 0, Math.PI, 0)
  ctx.ellipse(pedX + pedW - 10, groundTop + 1, 8, 3, 0, Math.PI, 0)
  ctx.fill()

  ctx.restore()
}

function drawWallGuides(ctx: CanvasRenderingContext2D, band: AltitudeBand): void {
  ctx.save()
  // Clean inset capsule rails clear of the 12px rounded-xl canvas corners (zero 1px corner seam at any DPR)
  const railTop = WALL_RAIL_INSET_Y
  const railH = VIEW_H - WALL_RAIL_INSET_Y * 2
  const leftX = WALL_RAIL_X
  const rightX = FIELD_W - WALL_RAIL_X - WALL_RAIL_W
  const r = WALL_RAIL_W / 2

  ctx.fillStyle = band.wallGuide
  roundRectPath(ctx, leftX, railTop, WALL_RAIL_W, railH, r)
  ctx.fill()
  roundRectPath(ctx, rightX, railTop, WALL_RAIL_W, railH, r)
  ctx.fill()

  ctx.strokeStyle = band.wallGuideAccent
  ctx.lineWidth = 1
  roundRectPath(ctx, leftX + 0.5, railTop + 0.5, WALL_RAIL_W - 1, railH - 1, Math.max(0.5, r - 0.5))
  ctx.stroke()
  roundRectPath(ctx, rightX + 0.5, railTop + 0.5, WALL_RAIL_W - 1, railH - 1, Math.max(0.5, r - 0.5))
  ctx.stroke()

  // Subtle architectural ruler ticks pointing inward from both capsule rails
  ctx.fillStyle = band.wallGuideAccent
  for (let y = railTop + 16; y <= VIEW_H - railTop - 16; y += 32) {
    ctx.fillRect(leftX + WALL_RAIL_W, y, 3.5, 1.5)
    ctx.fillRect(rightX - 3.5, y, 3.5, 1.5)
  }
  ctx.restore()
}

function drawPillTag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bg: string,
  ink: string,
  border: string,
  align: 'left' | 'center' | 'right',
  font = '700 11px system-ui, -apple-system, sans-serif',
): void {
  ctx.save()
  ctx.font = font
  const padX = 7
  const h = 19
  const tw = ctx.measureText(text).width
  const w = tw + padX * 2
  const px = align === 'left' ? x : align === 'right' ? x - w : x - w / 2
  const py = y - h / 2

  ctx.fillStyle = bg
  roundRectPath(ctx, px, py, w, h, 9.5)
  ctx.fill()
  ctx.strokeStyle = border
  ctx.lineWidth = 1.25
  ctx.stroke()

  ctx.fillStyle = ink
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, px + w / 2, y + 0.5)
  ctx.restore()
}

export function drawGardenTower(
  ctx: CanvasRenderingContext2D,
  state: StackState,
  effects: TowerEffectsState,
  opts: {
    phase: TowerPhase
    best: number
    reduced: boolean
  },
): void {
  const altitude = Math.max(0, state.tower.length - 1)
  const sky = skySampleFor(altitude)
  const band = sky.band

  ctx.clearRect(0, 0, FIELD_W, VIEW_H)

  // 1. Sky background gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, VIEW_H)
  skyGrad.addColorStop(0, sky.skyTop)
  skyGrad.addColorStop(0.55, sky.skyMid)
  skyGrad.addColorStop(1, sky.skyBot)
  ctx.fillStyle = skyGrad
  ctx.fillRect(0, 0, FIELD_W, VIEW_H)

  // 1b. Tiered Perfect Streak golden sky aura (3/5/8 streak fever — dark-sky contrast capped, strictly disabled under reduced-motion)
  if (!opts.reduced && effects.feverTier !== 0 && effects.feverGlow > 0.02) {
    ctx.save()
    const tier = effects.feverTier
    const style = feverSkyStyleFor(tier, band.isDark)
    const [ar, ag, ab] = parseHex(style.auraHex)
    const pulse = 0.88 + 0.12 * Math.sin(effects.skyTime * 0.08)
    const auraAlpha = style.maxAuraAlpha * effects.feverGlow * pulse
    const auraGrad = ctx.createLinearGradient(0, 0, 0, VIEW_H * 0.65)
    auraGrad.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, ${style.auraStopAlpha})`)
    auraGrad.addColorStop(1, `rgba(${ar}, ${ag}, ${ab}, 0)`)
    ctx.globalAlpha = auraAlpha
    ctx.fillStyle = auraGrad
    ctx.fillRect(0, 0, FIELD_W, VIEW_H * 0.65)

    if (tier >= 2) {
      const rayCount = tier === 3 ? 5 : 3
      ctx.globalAlpha = auraAlpha * style.rayAlphaScale
      ctx.fillStyle = style.rayHex
      for (let i = 0; i < rayCount; i++) {
        const spread = (i - (rayCount - 1) / 2) * 56
        ctx.beginPath()
        ctx.moveTo(FIELD_W / 2 + spread * 0.35 - 10, 0)
        ctx.lineTo(FIELD_W / 2 + spread * 0.35 + 10, 0)
        ctx.lineTo(FIELD_W / 2 + spread * 1.45 + 26, VIEW_H * 0.56)
        ctx.lineTo(FIELD_W / 2 + spread * 1.45 - 26, VIEW_H * 0.56)
        ctx.closePath()
        ctx.fill()
      }
    }
    ctx.restore()
  }

  // 2. Celestial body (sun / moon) & starfield
  ctx.save()
  const celX = FIELD_W - 58
  const celY = 58
  ctx.fillStyle = band.celestialHalo
  ctx.beginPath()
  ctx.arc(celX, celY, 34, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = band.celestialFill
  ctx.beginPath()
  ctx.arc(celX, celY, 17, 0, Math.PI * 2)
  ctx.fill()
  if (band.isDark) {
    // Crescent moon cutout
    ctx.fillStyle = sky.skyTop
    ctx.beginPath()
    ctx.arc(celX + 7, celY - 4, 14, 0, Math.PI * 2)
    ctx.fill()
  }

  if (sky.starAlpha > 0) {
    for (const st of STARS) {
      const twinkle = opts.reduced
        ? 0.85
        : 0.55 + 0.45 * Math.sin(effects.skyTime * 0.04 + st.phase)
      ctx.globalAlpha = sky.starAlpha * twinkle
      ctx.fillStyle = '#fff5d6'
      ctx.beginPath()
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()

  // 3. Parallax clouds
  const cloudDrift = opts.reduced ? 0 : effects.skyTime
  for (const c of CLOUDS) {
    const cx = ((c.baseX + cloudDrift * c.speed) % (FIELD_W + 76)) - 38
    drawCloud(ctx, cx, c.y, c.scale, band.cloudFill, band.cloudShade)
  }

  // 4. Camera / Shake / Full-tower zoom-out recap transform
  ctx.save()
  if (!opts.reduced && effects.shake > 0) {
    const mag = effects.shake
    const sx = Math.sin(effects.skyTime * 2.7) * mag * 0.45
    const sy = Math.cos(effects.skyTime * 3.1) * mag * 0.35
    ctx.translate(sx, sy)
  }

  const cam = effects.camera
  const screenTop = (level: number) => worldTopOf(level) - cam

  // Full-tower zoom-out on Game Over so the player sees their entire pagoda razor-sharp above the compact card
  const zoomT = opts.phase === 'over' ? effects.recapZoom : 0
  if (zoomT > 0.01 && state.tower.length > 0) {
    const totalTowerPx = state.tower.length * BLOCK_H + PEDESTAL_H + 34
    const targetAreaH = VIEW_H * 0.32
    const fitScale = Math.min(0.76, Math.max(0.22, targetAreaH / Math.max(120, totalTowerPx)))
    const curScale = 1 + (fitScale - 1) * zoomT

    // Position the zoomed pagoda cleanly in the upper sky window above the recap card
    const topScreenY = screenTop(state.tower.length - 1)
    const botScreenY = screenTop(0) + BLOCK_H + PEDESTAL_H
    const midY = (topScreenY + botScreenY) / 2
    const targetMidY = VIEW_H * 0.165
    const dy = (targetMidY - midY) * zoomT

    ctx.translate(FIELD_W / 2, midY + dy)
    ctx.scale(curScale, curScale)
    ctx.translate(-FIELD_W / 2, -midY)
  }

  // 5. Stone Foundation Pedestal & Garden Terrace
  const baseBlock = state.tower[0]
  if (baseBlock) {
    drawPedestalAndGarden(ctx, baseBlock, screenTop(0))
  }

  const activeMovingTop =
    zoomT < 0.01 && state.moving && !state.over ? screenTop(state.tower.length) : null
  const railInnerLeft = WALL_RAIL_X + WALL_RAIL_W + 4
  const railInnerRight = FIELD_W - WALL_RAIL_X - WALL_RAIL_W - 4
  const deferredAltitudeTags: { lvl: number; y: number }[] = []

  // 6. Altitude milestone ruler lines (10, 20, 30...) — pills deferred to top Z-order with sweep-lane clearance
  const minVisLevel = Math.max(
    ALTITUDE_STEP,
    Math.floor((-(cam + VIEW_H + 24)) / BLOCK_H / ALTITUDE_STEP) * ALTITUDE_STEP,
  )
  const maxVisLevel = Math.max(
    ALTITUDE_STEP,
    Math.ceil((-cam + 24) / BLOCK_H / ALTITUDE_STEP) * ALTITUDE_STEP,
  )
  for (let lvl = minVisLevel; lvl <= maxVisLevel; lvl += ALTITUDE_STEP) {
    if (lvl <= 0) continue
    const y = screenTop(lvl)
    if (y < 14 || y > VIEW_H - 18) continue
    ctx.save()
    ctx.strokeStyle = band.rulerLine
    ctx.lineWidth = 1.2
    ctx.setLineDash([5, 5])
    ctx.beginPath()
    ctx.moveTo(railInnerLeft, y)
    ctx.lineTo(railInnerRight, y)
    ctx.stroke()
    ctx.restore()
    if (zoomT < 0.01) {
      deferredAltitudeTags.push({ lvl, y })
    }
  }

  // 7. In-canvas BEST height dashed reference line (label pill rendered in top Z-order on right outer rail, clear of moving block)
  let deferredBestY: number | null = null
  if (opts.best > 0) {
    const bestY = screenTop(opts.best)
    if (bestY >= 14 && bestY <= VIEW_H - 18) {
      ctx.save()
      ctx.strokeStyle = band.bestLine
      ctx.lineWidth = 1.8
      ctx.setLineDash([6, 4])
      ctx.beginPath()
      ctx.moveTo(railInnerLeft, bestY)
      ctx.lineTo(railInnerRight, bestY)
      ctx.stroke()
      ctx.restore()
      if (zoomT < 0.01) {
        deferredBestY = bestY
      }
    }
  }

  // 8. Placed pagoda tower blocks + 5F/10F/20F architectural milestone details
  for (let i = 0; i < state.tower.length; i++) {
    const b = state.tower[i]
    const yTop = screenTop(i)
    if (zoomT < 0.01 && (yTop + BLOCK_H < -8 || yTop > VIEW_H + 8)) continue

    let squashY = 0
    let squashH = BLOCK_H
    let expandedGlow = 0
    if (effects.squash && effects.squash.level === i) {
      const p = effects.squash.progress
      const wave = Math.sin(p * Math.PI)
      squashH = BLOCK_H * (1 - 0.14 * wave)
      squashY = BLOCK_H - squashH
      if (effects.squash.expanded) {
        expandedGlow = 1 - p
      }
    }

    const bx = fieldToCanvasX(b.x)
    const bw = fieldToCanvasW(b.width)
    draw25DBlock(ctx, bx, yTop + squashY, bw, squashH, i, {
      castShadow: i > 0,
      expandedGlow,
      isDark: band.isDark,
      darkRim: band.darkBlockRim,
    })

    const mTier = milestoneTierForLevel(i)
    if (mTier !== 0) {
      drawMilestoneOrnament(ctx, bx, yTop + squashY, bw, mTier, {
        isDark: band.isDark,
        darkRim: band.darkBlockRim,
        skyTime: effects.skyTime,
        reduced: opts.reduced,
      })
    }
  }

  // 9. Moving block (rendered inside safe PLAY_INSET lane so ready/bouncing never touch or clip rails)
  if (state.moving && !state.over) {
    const level = state.tower.length
    const yTop = screenTop(level)
    draw25DBlock(
      ctx,
      fieldToCanvasX(state.moving.x),
      yTop,
      fieldToCanvasW(state.moving.width),
      BLOCK_H,
      level,
      {
        moving: true,
        isDark: band.isDark,
        darkRim: band.darkBlockRim,
      },
    )
  }

  // 10. Golden halo shockwave ripples (tiered for 3/5/8 perfect streaks)
  for (const r of effects.ripples) {
    if (r.progress < 0) continue
    const ease = 1 - (1 - r.progress) * (1 - r.progress)
    const tierBoost = r.tier * 6
    const padX = ease * ((r.grew ? 28 : 20) + tierBoost)
    const padY = ease * ((r.grew ? 11 : 8) + r.tier * 2)
    ctx.save()
    ctx.globalAlpha = Math.max(0, 1 - r.progress)
    ctx.strokeStyle = r.tier >= 2 ? '#ffe58f' : r.grew ? '#f9d66b' : '#fff3c4'
    ctx.lineWidth = r.grew || r.tier >= 2 ? 3.5 : 2.5
    roundRectPath(ctx, r.x - padX, r.y - padY, r.width + padX * 2, r.height + padY * 2, 7)
    ctx.stroke()
    ctx.restore()
  }

  // 11. Colored 2.5D rotating falling slivers (no grey bars!)
  for (const s of effects.slivers) {
    ctx.save()
    ctx.globalAlpha = Math.max(0, Math.min(1, s.life * 1.15))
    const cx = s.x + s.width / 2
    const cy = s.y + BLOCK_H / 2
    ctx.translate(cx, cy)
    ctx.rotate(s.rot)
    draw25DBlock(ctx, -s.width / 2, -BLOCK_H / 2, s.width, BLOCK_H, s.level, {
      isDark: band.isDark,
      darkRim: band.darkBlockRim,
    })
    ctx.restore()
  }

  // 12. Golden sparkle petals/stars
  for (const sp of effects.sparks) {
    ctx.save()
    ctx.globalAlpha = Math.max(0, sp.life)
    ctx.translate(sp.x, sp.y)
    ctx.rotate(sp.rot)
    ctx.fillStyle = sp.color
    ctx.beginPath()
    ctx.ellipse(0, 0, sp.size, sp.size * 0.55, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  ctx.restore() // end camera/zoom/shake

  // 13. Smooth atmospheric bottom fade mask once camera has climbed above ground
  if (zoomT < 0.05 && cam < -BASE_REST_Y - 12) {
    const fadeH = 44
    const mask = ctx.createLinearGradient(0, VIEW_H - fadeH, 0, VIEW_H)
    mask.addColorStop(0, 'rgba(255, 250, 240, 0)')
    mask.addColorStop(1, sky.skyBot)
    ctx.fillStyle = mask
    ctx.fillRect(WALL_RAIL_W, VIEW_H - fadeH, FIELD_W - WALL_RAIL_W * 2, fadeH)
  }

  // 14. Left & right bounce wall guides
  drawWallGuides(ctx, band)

  // 15. Top Z-order HUD-in-canvas reference labels (10F/20F left, BEST right) — guaranteed 0px overlap with moving block
  const placedTagYs: number[] = []
  for (const tag of deferredAltitudeTags) {
    const safeY = computeSafeLaneTagY(tag.y, activeMovingTop)
    placedTagYs.push(safeY)
    if (Math.abs(safeY - tag.y) > 2) {
      ctx.save()
      ctx.strokeStyle = band.rulerLine
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.moveTo(railInnerLeft + 10, tag.y)
      ctx.lineTo(railInnerLeft + 10, safeY)
      ctx.stroke()
      ctx.restore()
    }
    drawPillTag(
      ctx,
      railInnerLeft + 2,
      safeY,
      `${tag.lvl}F`,
      band.tagBg,
      band.tagInk,
      band.tagBorder,
      'left',
    )
  }

  if (deferredBestY !== null) {
    const safeBestY = computeSafeLaneTagY(deferredBestY, activeMovingTop)
    placedTagYs.push(safeBestY)
    if (Math.abs(safeBestY - deferredBestY) > 2) {
      ctx.save()
      ctx.strokeStyle = band.bestLine
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(railInnerRight - 10, deferredBestY)
      ctx.lineTo(railInnerRight - 10, safeBestY)
      ctx.stroke()
      ctx.restore()
    }
    drawPillTag(
      ctx,
      railInnerRight - 2,
      safeBestY,
      `BEST ${opts.best}`,
      TOWER_COLORS.badgeBestBg,
      TOWER_COLORS.badgeBestInk,
      band.bestTagBorder,
      'right',
    )
  }

  // 16. Focal in-canvas callouts (+1 / PERFECT ×N / WIDE +) — elevated cleanly above the moving block sweep lane & reference tags
  for (const c of effects.callouts) {
    if (c.life <= 0.08) continue
    let safeCalloutY = computeSafeCalloutY(c.y, activeMovingTop)
    for (const ty of placedTagYs) {
      if (Math.abs(safeCalloutY - ty) < TAG_PILL_H + 3) {
        safeCalloutY = Math.max(18, ty - TAG_PILL_H - 4)
      }
    }
    ctx.save()
    const bg =
      c.tone === 'wide'
        ? TOWER_COLORS.badgeWideBg
        : c.tone === 'perfect'
          ? TOWER_COLORS.comboPipGlowBg
          : TOWER_COLORS.paperBg
    const ink =
      c.tone === 'wide'
        ? TOWER_COLORS.badgeWideInk
        : c.tone === 'perfect'
          ? TOWER_COLORS.comboPipGlowInk
          : TOWER_COLORS.inkDeep
    const border =
      c.tone === 'wide'
        ? band.wideCalloutBorder
        : c.tone === 'perfect'
          ? band.bestTagBorder
          : band.tagBorder
    drawPillTag(
      ctx,
      c.x,
      safeCalloutY,
      c.text,
      bg,
      ink,
      border,
      'center',
      '800 12px system-ui, -apple-system, sans-serif',
    )
    ctx.restore()
  }
}
