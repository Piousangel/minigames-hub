/**
 * Garden Table-Tennis Court single source of truth (SSOT):
 * - Warm botanical paper-board & dark sage court palette with WCAG 2.1 + Machado CVD verification
 * - Fixed-substep continuous swept physics (0 paddle tunneling even at high dt/speed)
 * - Paddle-velocity English spin, rally acceleration, serve countdown & direction arrow
 * - 3-tier AI (Easy Casual · Normal Club · Hard Pro predictive) + 2P local play
 * - Canvas court renderer (table grain, chalk lines, woven net, dual-encoded paddles, sparks)
 */

import { WIN_SCORE as ENGINE_WIN_SCORE, type Rng } from './engine'

export const WIN_SCORE = ENGINE_WIN_SCORE // 7

/** Post-match overlay shield duration (ms) to block accidental tap-through restarts. */
export const OVERLAY_SHIELD_MS = 400

/** Compat-click guard window (ms) after board pointer interactions. */
export const POINTER_COMPAT_CLICK_MS = 500

/** Serve preparation hold (ms) before ball launch (both paddles move freely). */
export const SERVE_HOLD_MS = 900

/** Maximum frame delta clamp (60fps frame units) to prevent tab-return jumps. */
export const MAX_DT_FRAMES = 2.5

/** Maximum ball travel distance per physics substep (< paddle thickness → 0 tunneling). */
export const MAX_SUBSTEP_DIST = 3.2

/** Logical court dimensions (uniform 1:1 scale via dynamic logical width). */
export const COURT_H = 400
export const COURT_DESKTOP_W = 640
export const COURT_MOBILE_W = 420
export const COURT_MIN_W = 400
export const COURT_MAX_W = 640

/** Top/bottom wooden rail inset and playable bounds. */
export const COURT_PAD_Y = 14
export const PADDLE_H = 74
export const PADDLE_W = 14
export const PADDLE_MARGIN_X = 24
export const BALL_R = 7.5

export const PADDLE_MIN_Y = COURT_PAD_Y + PADDLE_H / 2 + 2
export const PADDLE_MAX_Y = COURT_H - COURT_PAD_Y - PADDLE_H / 2 - 2

/** Ball speed, rally ramp, and English spin parameters. */
export const BASE_BALL_SPEED = 6.2
export const MAX_BALL_SPEED = 12.6
export const RALLY_SPEEDUP = 1.045
export const SERVE_MAX_ANGLE = (Math.PI / 180) * 28
export const MAX_BOUNCE_ANGLE = (Math.PI / 180) * 54
export const SPIN_TRANSFER = 0.24
export const SPIN_CURVE_ACCEL = 0.055
export const SPIN_DECAY = 0.992
export const MAX_SPIN = 2.4

/** Keyboard paddle speed (logical units per 60fps frame). */
export const KEY_PADDLE_SPEED = 7.8

export type GardenDifficulty = 'easy' | 'normal' | 'hard'
export type GameMode = 'cpu' | '2p'
export type CourtSide = 'player' | 'cpu'
export type PongUiPhase = 'ready' | 'running' | 'paused' | 'countdown' | 'over'

export const DEFAULT_DIFFICULTY: GardenDifficulty = 'normal'
export const DEFAULT_MODE: GameMode = 'cpu'
export const GARDEN_DIFFICULTIES: readonly GardenDifficulty[] = ['easy', 'normal', 'hard']

export interface DifficultySpec {
  id: GardenDifficulty
  label: string
  tag: string
  speed: number
  errorAmp: number
  predict: boolean
  description: string
}

export const DIFFICULTY_CONFIGS: Record<GardenDifficulty, DifficultySpec> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    tag: 'Casual',
    speed: 3.4,
    errorAmp: 24,
    predict: false,
    description: 'Relaxed tracking with generous openings for learning angles and spin.',
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    tag: 'Club',
    speed: 5.1,
    errorAmp: 10,
    predict: false,
    description: 'Balanced club rallies — steady returns that reward sharp corners and spin.',
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    tag: 'Pro',
    speed: 6.9,
    errorAmp: 3,
    predict: true,
    description: 'Reads wall rebounds early and defends corners — mix spin and pace to score.',
  },
}

export function nextDifficultyTier(d: GardenDifficulty): GardenDifficulty | null {
  if (d === 'easy') return 'normal'
  if (d === 'normal') return 'hard'
  return null
}

/**
 * Garden Table-Tennis Court color tokens (WCAG 2.1 + Machado P/D/T verified).
 * Zero hardcoded hex/rgba in GamePong.tsx — all styles pull from here.
 */
export const PONG_COLORS = {
  /** Paper board & warm oak/walnut frame */
  paperBg: '#fffaf0',
  boardFrameBg: '#e6cfa8',
  boardOuterBorder: '#4a2e16',
  boardShadow: '#3a2410',
  panelBg: '#fbf3e2',
  panelBorder: '#5b3a1e',
  panelRule: '#d8c096',

  /** Ink & 44px 1-row HUD pills */
  inkDeep: '#3a2410',
  ink: '#4d3118',
  inkSoft: '#5e3b1c',
  pillBg: '#fffdf7',
  pillBorder: '#5b3a1e',

  /** Color-linked score pills (Teal P1 vs Terracotta CPU/P2) */
  p1PillBg: '#e2f4ef',
  p1PillBorder: '#0f5c52',
  p1PillInk: '#0a423b',
  p2PillBg: '#fdebe2',
  p2PillBorder: '#9c3518',
  p2PillInk: '#6e210c',

  /** Buttons, segmented controls & dual focus rings */
  btnBg: '#fffdf7',
  btnBorder: '#5b3a1e',
  btnInk: '#3a2410',
  btnActiveBg: '#0f5c52',
  btnActiveBorder: '#083831',
  btnActiveInk: '#fffdf7',
  btnDisabledBg: '#efe2c7',
  btnDisabledBorder: '#6b4423',
  btnDisabledInk: '#4a2e16',
  segmentTrackBg: '#efe2c7',
  segmentBorder: '#5b3a1e',
  primaryBtnBg: '#a83b18',
  primaryBtnInk: '#fffdf7',
  primaryBtnShadow: '#66210c',
  tealBtnBg: '#0f5c52',
  tealBtnInk: '#fffdf7',
  tealBtnShadow: '#083831',
  focusRing: '#a83b18',
  focusRingLight: '#fffaf0',
  focusRingDark: '#14261c',

  /** Overlays, scrims & cards (no blur bleed) */
  readyPillBg: '#fffaf0',
  readyPillBorder: '#4a2e16',
  readyPillShadow: '#3a2410',
  readyPillInk: '#3a2410',
  readyPillSubInk: '#5e3b1c',
  overlayBackdrop: 'rgba(22, 34, 26, 0.78)',
  modalBg: '#fff8ea',
  modalBorder: '#4a2e16',
  modalShadow: '#3a2410',
  statBoxBg: '#fffdf7',
  statBoxBorder: '#5b3a1e',
  overlayGoalInk: '#7c3b0c',

  /** Canvas Garden Table-Tennis Court */
  courtBgTop: '#1d4435',
  courtBgBot: '#17382b',
  courtStripe: '#224d3c',
  courtLine: '#f7edd6',
  courtNet: '#fff7e4',
  courtNetPost: '#d9b98c',
  courtRail: '#734522',
  courtRailHi: '#b8834d',
  courtScoreInk: '#e8f3e9',
  courtRallyBg: '#fff8ea',
  courtRallyInk: '#3a2410',
  courtRallyBorder: '#4a2e16',

  /** Dual-encoded Paddles on dark sage court (Teal solid vs Terracotta striped) */
  p1PaddleFill: '#7de3e6',
  p1PaddleEdge: '#c5faf8',
  p1PaddleMark: '#0b2b29',
  p2PaddleFill: '#ffb082',
  p2PaddleEdge: '#ffe0cc',
  p2PaddleStripe: '#59200e',
  p2PaddleMark: '#421507',

  /** Ball, serve cue & impact juice */
  ballFill: '#fffdf4',
  ballOutline: '#14261c',
  ballTrail: '#d8f5ee',
  serveArrow: '#ffe58f',
  sparkP1: '#8ef0f2',
  sparkP2: '#ffc199',
  sparkWall: '#fff4cc',
} as const

// ── WCAG 2.1 + Machado 2009 CVD (severity 1.0) contrast utilities ────────────

export type CvdType = 'protanopia' | 'deuteranopia' | 'tritanopia'

export const MACHADO_CVD_MATRICES: Record<CvdType, readonly [readonly number[], readonly number[], readonly number[]]> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

function linearToSrgb(c: number): number {
  const clamped = Math.max(0, Math.min(1, c))
  return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ]
}

function simulateCvd(rgb: [number, number, number], cvd?: CvdType): [number, number, number] {
  if (!cvd) return rgb
  const [lr, lg, lb] = rgb.map(srgbToLinear)
  const m = MACHADO_CVD_MATRICES[cvd]
  return [
    linearToSrgb(m[0][0] * lr + m[0][1] * lg + m[0][2] * lb),
    linearToSrgb(m[1][0] * lr + m[1][1] * lg + m[1][2] * lb),
    linearToSrgb(m[2][0] * lr + m[2][1] * lg + m[2][2] * lb),
  ]
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map(srgbToLinear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrastRatio(fgHex: string, bgHex: string, cvd?: CvdType): number {
  const l1 = relativeLuminance(simulateCvd(parseHexRgb(fgHex), cvd))
  const l2 = relativeLuminance(simulateCvd(parseHexRgb(bgHex), cvd))
  const hi = Math.max(l1, l2)
  const lo = Math.min(l1, l2)
  return (hi + 0.05) / (lo + 0.05)
}

// ── State Types ──────────────────────────────────────────────────────────────

export interface GardenBall {
  x: number
  y: number
  vx: number
  vy: number
  spin: number
}

export interface TrailPoint {
  x: number
  y: number
}

export interface SparkParticle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  size: number
  color: string
}

export interface ImpactRing {
  x: number
  y: number
  radius: number
  maxRadius: number
  life: number
  color: string
}

export interface WallFlash {
  edge: 'top' | 'bottom'
  x: number
  life: number
}

export interface ConfettiPetal {
  x: number
  y: number
  vx: number
  vy: number
  rot: number
  vrot: number
  size: number
  life: number
  color: string
}

export interface GardenFrameEvents {
  paddleHit: CourtSide | null
  wallHit: boolean
  scored: CourtSide | null
  serveLaunched: boolean
}

export interface GardenPongState {
  fieldW: number
  ball: GardenBall
  playerY: number
  cpuY: number
  playerVy: number
  cpuVy: number
  playerRecoil: number
  cpuRecoil: number
  playerFlash: number
  cpuFlash: number
  playerScore: number
  cpuScore: number
  rally: number
  bestRally: number
  totalHits: number
  serveHoldMs: number
  serveDir: 1 | -1
  serveAngle: number
  over: boolean
  winner: CourtSide | null
  clock: number
  trail: TrailPoint[]
  sparks: SparkParticle[]
  rings: ImpactRing[]
  wallFlashes: WallFlash[]
  petals: ConfettiPetal[]
  events: GardenFrameEvents
}

const NO_EVENTS: GardenFrameEvents = {
  paddleHit: null,
  wallHit: false,
  scored: null,
  serveLaunched: false,
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

export function clampPaddleY(y: number): number {
  return clamp(y, PADDLE_MIN_Y, PADDLE_MAX_Y)
}

export function computeCourtWidth(cssW: number, cssH: number): number {
  if (cssW <= 0 || cssH <= 0) return COURT_DESKTOP_W
  return clamp(Math.round((cssW / cssH) * COURT_H), COURT_MIN_W, COURT_MAX_W)
}

function makeServeBall(fieldW: number, dirX: 1 | -1, angle: number): GardenBall {
  return {
    x: fieldW / 2,
    y: COURT_H / 2,
    vx: dirX * BASE_BALL_SPEED * Math.cos(angle),
    vy: BASE_BALL_SPEED * Math.sin(angle),
    spin: 0,
  }
}

export function createGardenPong(fieldW: number = COURT_DESKTOP_W, rng: Rng = Math.random): GardenPongState {
  const w = clamp(Math.round(fieldW), COURT_MIN_W, COURT_MAX_W)
  const dirX: 1 | -1 = rng() < 0.5 ? -1 : 1
  const angle = (rng() * 2 - 1) * SERVE_MAX_ANGLE
  return {
    fieldW: w,
    ball: makeServeBall(w, dirX, angle),
    playerY: COURT_H / 2,
    cpuY: COURT_H / 2,
    playerVy: 0,
    cpuVy: 0,
    playerRecoil: 0,
    cpuRecoil: 0,
    playerFlash: 0,
    cpuFlash: 0,
    playerScore: 0,
    cpuScore: 0,
    rally: 0,
    bestRally: 0,
    totalHits: 0,
    serveHoldMs: SERVE_HOLD_MS,
    serveDir: dirX,
    serveAngle: angle,
    over: false,
    winner: null,
    clock: 0,
    trail: [],
    sparks: [],
    rings: [],
    wallFlashes: [],
    petals: [],
    events: NO_EVENTS,
  }
}

export function resizeGardenPong(state: GardenPongState, newFieldW: number): GardenPongState {
  const w = clamp(Math.round(newFieldW), COURT_MIN_W, COURT_MAX_W)
  if (w === state.fieldW) return state
  const ratio = w / state.fieldW
  return {
    ...state,
    fieldW: w,
    ball: {
      ...state.ball,
      x: clamp(state.ball.x * ratio, BALL_R, w - BALL_R),
    },
    trail: state.trail.map((pt) => ({ x: pt.x * ratio, y: pt.y })),
  }
}

// ── AI Logic (Easy Casual · Normal Club · Hard Pro predictive) ───────────────

/** Predicts where the ball will cross targetX after top/bottom wall reflections. */
export function predictInterceptY(ball: GardenBall, targetX: number): number {
  if (ball.vx <= 0.05) return COURT_H / 2
  const dx = targetX - ball.x
  if (dx <= 0) return clamp(ball.y, COURT_PAD_Y + BALL_R, COURT_H - COURT_PAD_Y - BALL_R)

  const minY = COURT_PAD_Y + BALL_R
  const maxY = COURT_H - COURT_PAD_Y - BALL_R
  const span = maxY - minY
  if (span <= 1) return COURT_H / 2

  const frames = dx / ball.vx
  // Approximate linear + light spin curve over flight horizon
  const rawY = ball.y + ball.vy * frames + 0.35 * ball.spin * SPIN_CURVE_ACCEL * frames * frames
  const period = span * 2
  let mod = (rawY - minY) % period
  if (mod < 0) mod += period
  return mod <= span ? minY + mod : maxY - (mod - span)
}

/** Deterministic target y for CPU paddle based on difficulty tier. */
export function computeAiTargetY(state: GardenPongState, difficulty: GardenDifficulty): number {
  const cfg = DIFFICULTY_CONFIGS[difficulty]
  const rightFront = state.fieldW - PADDLE_MARGIN_X - PADDLE_W
  const drift = Math.sin(state.clock * 0.045 + state.totalHits * 1.3) * cfg.errorAmp

  if (state.serveHoldMs > 0) {
    return clampPaddleY(COURT_H / 2 + drift * 0.4)
  }

  // Ball moving away from CPU: drift back toward center to stay positioned
  if (state.ball.vx < 0) {
    const blend = difficulty === 'hard' ? 0.78 : difficulty === 'normal' ? 0.55 : 0.35
    return clampPaddleY(COURT_H / 2 * blend + state.ball.y * (1 - blend) + drift * 0.35)
  }

  if (cfg.predict) {
    const predicted = predictInterceptY(state.ball, rightFront - BALL_R)
    // Slight intentional off-center offset to angle shots away from opponent
    const attackBias = state.playerY > COURT_H / 2 ? -10 : 10
    return clampPaddleY(predicted + attackBias + drift)
  }

  return clampPaddleY(state.ball.y + drift)
}

// ── Physics Step (Fixed Substep · 0 Tunneling · Spin · Juice) ────────────────

export interface GardenStepInput {
  dt?: number
  mode?: GameMode
  difficulty?: GardenDifficulty
  playerTargetY?: number
  p2TargetY?: number
  reducedMotion?: boolean
}

function withinPaddle(ballY: number, paddleY: number): boolean {
  const half = PADDLE_H / 2
  return ballY + BALL_R >= paddleY - half && ballY - BALL_R <= paddleY + half
}

function spawnHitJuice(
  sparks: SparkParticle[],
  rings: ImpactRing[],
  x: number,
  y: number,
  dirX: 1 | -1,
  color: string,
  reducedMotion: boolean,
) {
  if (reducedMotion) return
  rings.push({
    x,
    y,
    radius: BALL_R,
    maxRadius: 34,
    life: 1,
    color,
  })
  const count = 8
  for (let i = 0; i < count; i++) {
    const frac = (i / (count - 1)) * 2 - 1
    const angle = frac * 1.15
    const spd = 2.2 + (i % 3) * 1.3
    sparks.push({
      x,
      y,
      vx: dirX * Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd,
      life: 1,
      size: 2.2 + (i % 2) * 1.1,
      color,
    })
  }
}

function spawnVictoryPetals(fieldW: number, winner: CourtSide, reducedMotion: boolean): ConfettiPetal[] {
  if (reducedMotion) return []
  const palette =
    winner === 'player'
      ? [PONG_COLORS.p1PaddleFill, PONG_COLORS.serveArrow, PONG_COLORS.courtLine]
      : [PONG_COLORS.p2PaddleFill, PONG_COLORS.serveArrow, PONG_COLORS.courtLine]
  const petals: ConfettiPetal[] = []
  for (let i = 0; i < 24; i++) {
    const sideX = winner === 'player' ? fieldW * 0.28 : fieldW * 0.72
    const spread = ((i % 9) - 4) * 28
    petals.push({
      x: clamp(sideX + spread, 24, fieldW - 24),
      y: COURT_H * 0.25 + (i % 5) * 18,
      vx: ((i % 7) - 3) * 0.7,
      vy: -2.2 - (i % 4) * 0.65,
      rot: i * 0.55,
      vrot: (i % 2 === 0 ? 1 : -1) * 0.08,
      size: 4 + (i % 3) * 1.5,
      life: 1,
      color: palette[i % palette.length],
    })
  }
  return petals
}

export function stepGardenPong(
  state: GardenPongState,
  input: GardenStepInput = {},
): GardenPongState {
  if (state.over) return state

  const rawDt = input.dt ?? 1
  if (rawDt <= 0 || !Number.isFinite(rawDt)) return state
  const dt = Math.min(rawDt, MAX_DT_FRAMES)
  const mode = input.mode ?? DEFAULT_MODE
  const difficulty = input.difficulty ?? DEFAULT_DIFFICULTY
  const reducedMotion = Boolean(input.reducedMotion)

  const events: GardenFrameEvents = {
    paddleHit: null,
    wallHit: false,
    scored: null,
    serveLaunched: false,
  }

  let playerY = state.playerY
  let cpuY = state.cpuY
  let playerVy = state.playerVy
  let cpuVy = state.cpuVy
  let playerRecoil = Math.max(0, state.playerRecoil - 0.14 * dt)
  let cpuRecoil = Math.max(0, state.cpuRecoil - 0.14 * dt)
  let playerFlash = Math.max(0, state.playerFlash - 0.16 * dt)
  let cpuFlash = Math.max(0, state.cpuFlash - 0.16 * dt)

  // Update visual particles/effects
  const sparks = reducedMotion
    ? []
    : state.sparks
        .map((p) => ({
          ...p,
          x: p.x + p.vx * dt,
          y: p.y + p.vy * dt,
          vx: p.vx * Math.pow(0.92, dt),
          vy: p.vy * Math.pow(0.92, dt),
          life: p.life - 0.06 * dt,
        }))
        .filter((p) => p.life > 0)

  const rings = reducedMotion
    ? []
    : state.rings
        .map((r) => ({
          ...r,
          radius: r.radius + (r.maxRadius - r.radius) * Math.min(1, 0.24 * dt),
          life: r.life - 0.075 * dt,
        }))
        .filter((r) => r.life > 0)

  const wallFlashes = reducedMotion
    ? []
    : state.wallFlashes
        .map((w) => ({ ...w, life: w.life - 0.09 * dt }))
        .filter((w) => w.life > 0)

  const petals = reducedMotion
    ? []
    : state.petals
        .map((pt) => ({
          ...pt,
          x: pt.x + pt.vx * dt,
          y: pt.y + pt.vy * dt,
          vy: pt.vy + 0.08 * dt,
          rot: pt.rot + pt.vrot * dt,
          life: pt.life - 0.015 * dt,
        }))
        .filter((pt) => pt.life > 0)

  const nextClock = state.clock + dt
  const moveLeftPaddle = (subDt: number) => {
    if (input.playerTargetY === undefined) {
      playerVy *= Math.pow(0.7, subDt)
      return
    }
    const target = clampPaddleY(input.playerTargetY)
    const maxStep = 14 * subDt
    const delta = clamp(target - playerY, -maxStep, maxStep)
    playerY = clampPaddleY(playerY + delta)
    playerVy = subDt > 0 ? delta / subDt : 0
  }

  const moveRightPaddle = (subDt: number, ballSnap: GardenBall) => {
    if (mode === '2p') {
      if (input.p2TargetY === undefined) {
        cpuVy *= Math.pow(0.7, subDt)
        return
      }
      const target = clampPaddleY(input.p2TargetY)
      const maxStep = 14 * subDt
      const delta = clamp(target - cpuY, -maxStep, maxStep)
      cpuY = clampPaddleY(cpuY + delta)
      cpuVy = subDt > 0 ? delta / subDt : 0
      return
    }

    const aiTarget = computeAiTargetY(
      { ...state, ball: ballSnap, playerY, cpuY, clock: nextClock },
      difficulty,
    )
    const maxSpeed = DIFFICULTY_CONFIGS[difficulty].speed * subDt
    const diff = aiTarget - cpuY
    const dead = 2.5
    if (Math.abs(diff) <= dead) {
      cpuVy *= Math.pow(0.7, subDt)
      return
    }
    const delta = clamp(diff, -maxSpeed, maxSpeed)
    cpuY = clampPaddleY(cpuY + delta)
    cpuVy = subDt > 0 ? delta / subDt : 0
  }

  // Serve hold: ball stays poised at center while both paddles move freely
  if (state.serveHoldMs > 0) {
    moveLeftPaddle(dt)
    moveRightPaddle(dt, state.ball)
    const remaining = Math.max(0, state.serveHoldMs - dt * (1000 / 60))
    if (remaining === 0) {
      events.serveLaunched = true
    }
    return {
      ...state,
      playerY,
      cpuY,
      playerVy,
      cpuVy,
      playerRecoil,
      cpuRecoil,
      playerFlash,
      cpuFlash,
      serveHoldMs: remaining,
      clock: nextClock,
      sparks,
      rings,
      wallFlashes,
      petals,
      events,
    }
  }

  // Fixed-substep continuous swept integration → guaranteed 0 paddle tunneling
  let { x, y, vx, vy, spin } = state.ball
  let playerScore = state.playerScore
  let cpuScore = state.cpuScore
  let rally = state.rally
  let bestRally = state.bestRally
  let totalHits = state.totalHits
  let serveHoldMs = 0
  let serveDir = state.serveDir
  let serveAngle = state.serveAngle
  let over = false
  let winner: CourtSide | null = null
  let nextPetals = petals

  const speed = Math.hypot(vx, vy) || BASE_BALL_SPEED
  const substeps = Math.max(1, Math.ceil((speed * dt) / MAX_SUBSTEP_DIST))
  const subDt = dt / substeps

  const leftFront = PADDLE_MARGIN_X + PADDLE_W
  const leftBack = PADDLE_MARGIN_X
  const rightFront = state.fieldW - PADDLE_MARGIN_X - PADDLE_W
  const rightBack = state.fieldW - PADDLE_MARGIN_X
  const topWall = COURT_PAD_Y + BALL_R
  const botWall = COURT_H - COURT_PAD_Y - BALL_R

  for (let i = 0; i < substeps; i++) {
    moveLeftPaddle(subDt)
    moveRightPaddle(subDt, { x, y, vx, vy, spin })

    // Magnus curve from paddle English spin
    if (Math.abs(spin) > 0.005) {
      vy += spin * SPIN_CURVE_ACCEL * subDt
      spin *= Math.pow(SPIN_DECAY, subDt)
      const curSpd = Math.hypot(vx, vy)
      if (curSpd > MAX_BALL_SPEED) {
        const s = MAX_BALL_SPEED / curSpd
        vx *= s
        vy *= s
      }
    }

    const prevX = x
    x += vx * subDt
    y += vy * subDt

    // Top / Bottom wall reflection
    if (y < topWall) {
      y = topWall
      vy = Math.abs(vy)
      spin *= 0.72
      events.wallHit = true
      if (!reducedMotion) wallFlashes.push({ edge: 'top', x, life: 1 })
    } else if (y > botWall) {
      y = botWall
      vy = -Math.abs(vy)
      spin *= 0.72
      events.wallHit = true
      if (!reducedMotion) wallFlashes.push({ edge: 'bottom', x, life: 1 })
    }

    // Left (Player / P1) swept paddle collision
    const crossedLeft =
      vx < 0 &&
      ((prevX - BALL_R >= leftFront - 2 && x - BALL_R <= leftFront) ||
        (x - BALL_R <= leftFront && x + BALL_R >= leftBack))
    if (crossedLeft && withinPaddle(y, playerY)) {
      x = leftFront + BALL_R
      const rel = clamp((y - playerY) / (PADDLE_H / 2), -1, 1)
      spin = clamp(playerVy * SPIN_TRANSFER + rel * 0.25, -MAX_SPIN, MAX_SPIN)
      const nextSpd = Math.min((Math.hypot(vx, vy) || BASE_BALL_SPEED) * RALLY_SPEEDUP, MAX_BALL_SPEED)
      const angle = clamp(rel * MAX_BOUNCE_ANGLE + spin * 0.14, -MAX_BOUNCE_ANGLE, MAX_BOUNCE_ANGLE)
      vx = Math.abs(nextSpd * Math.cos(angle))
      vy = nextSpd * Math.sin(angle)
      rally += 1
      totalHits += 1
      if (rally > bestRally) bestRally = rally
      playerRecoil = 1
      playerFlash = 1
      events.paddleHit = 'player'
      spawnHitJuice(sparks, rings, x, y, 1, PONG_COLORS.sparkP1, reducedMotion)
    }

    // Right (CPU / P2) swept paddle collision
    const crossedRight =
      vx > 0 &&
      ((prevX + BALL_R <= rightFront + 2 && x + BALL_R >= rightFront) ||
        (x + BALL_R >= rightFront && x - BALL_R <= rightBack))
    if (crossedRight && withinPaddle(y, cpuY)) {
      x = rightFront - BALL_R
      const rel = clamp((y - cpuY) / (PADDLE_H / 2), -1, 1)
      spin = clamp(cpuVy * SPIN_TRANSFER + rel * 0.25, -MAX_SPIN, MAX_SPIN)
      const nextSpd = Math.min((Math.hypot(vx, vy) || BASE_BALL_SPEED) * RALLY_SPEEDUP, MAX_BALL_SPEED)
      const angle = clamp(rel * MAX_BOUNCE_ANGLE + spin * 0.14, -MAX_BOUNCE_ANGLE, MAX_BOUNCE_ANGLE)
      vx = -Math.abs(nextSpd * Math.cos(angle))
      vy = nextSpd * Math.sin(angle)
      rally += 1
      totalHits += 1
      if (rally > bestRally) bestRally = rally
      cpuRecoil = 1
      cpuFlash = 1
      events.paddleHit = 'cpu'
      spawnHitJuice(sparks, rings, x, y, -1, PONG_COLORS.sparkP2, reducedMotion)
    }

    // Left boundary crossed → CPU / P2 scores
    if (x + BALL_R < 0) {
      cpuScore += 1
      rally = 0
      events.scored = 'cpu'
      over = cpuScore >= WIN_SCORE
      winner = over ? 'cpu' : null
      if (over) {
        nextPetals = spawnVictoryPetals(state.fieldW, 'cpu', reducedMotion)
      } else {
        const totalPts = playerScore + cpuScore
        serveDir = -1
        serveAngle = (totalPts % 2 === 0 ? 0.42 : -0.42) * SERVE_MAX_ANGLE
        const served = makeServeBall(state.fieldW, serveDir, serveAngle)
        x = served.x
        y = served.y
        vx = served.vx
        vy = served.vy
        spin = 0
        serveHoldMs = SERVE_HOLD_MS
      }
      break
    }

    // Right boundary crossed → Player / P1 scores
    if (x - BALL_R > state.fieldW) {
      playerScore += 1
      rally = 0
      events.scored = 'player'
      over = playerScore >= WIN_SCORE
      winner = over ? 'player' : null
      if (over) {
        nextPetals = spawnVictoryPetals(state.fieldW, 'player', reducedMotion)
      } else {
        const totalPts = playerScore + cpuScore
        serveDir = 1
        serveAngle = (totalPts % 2 === 0 ? 0.42 : -0.42) * SERVE_MAX_ANGLE
        const served = makeServeBall(state.fieldW, serveDir, serveAngle)
        x = served.x
        y = served.y
        vx = served.vx
        vy = served.vy
        spin = 0
        serveHoldMs = SERVE_HOLD_MS
      }
      break
    }
  }

  let nextTrail: TrailPoint[]
  if (reducedMotion || events.scored || over) {
    nextTrail = []
  } else {
    nextTrail = [...state.trail, { x, y }]
    if (nextTrail.length > 10) nextTrail.shift()
  }

  return {
    ...state,
    ball: { x, y, vx, vy, spin },
    playerY,
    cpuY,
    playerVy,
    cpuVy,
    playerRecoil,
    cpuRecoil,
    playerFlash,
    cpuFlash,
    playerScore,
    cpuScore,
    rally,
    bestRally,
    totalHits,
    serveHoldMs,
    serveDir,
    serveAngle,
    over,
    winner,
    clock: nextClock,
    trail: nextTrail,
    sparks: sparks.slice(-36),
    rings: rings.slice(-10),
    wallFlashes: wallFlashes.slice(-6),
    petals: nextPetals,
    events,
  }
}

// ── Platform-split Hint Copy (0 desktop shortcuts on mobile · 0 duplicate goal) ──

export function statusHintCopy(phase: PongUiPhase, mode: GameMode): { mobile: string; desktop: string } {
  if (phase === 'over') {
    return {
      mobile: 'Match complete — tap Play again or View court.',
      desktop: 'Match complete — choose Play again or View court.',
    }
  }
  if (phase === 'paused') {
    return {
      mobile: 'Match paused — tap Resume to continue.',
      desktop: 'Match paused — press P or Resume to continue.',
    }
  }
  if (mode === '2p') {
    return {
      mobile: 'Drag left side for P1, right side for P2. Fast swings add spin.',
      desktop: 'P1: W / S · P2: ↑ / ↓ · Fast paddle swings curve the ball with spin · P pauses.',
    }
  }
  return {
    mobile: 'Drag anywhere on the court to move your paddle. Fast swings add spin.',
    desktop: 'Move with mouse, drag, or ↑ / ↓ (W / S) · Fast swings add spin · P pauses.',
  }
}

// ── Canvas Garden Table-Tennis Court Renderer ────────────────────────────────

export interface DrawGardenPongOpts {
  reduced: boolean
  readyMode: boolean
  mode: GameMode
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function drawGardenPaddle(
  ctx: CanvasRenderingContext2D,
  x: number,
  cy: number,
  side: CourtSide,
  flash: number,
  recoil: number,
) {
  const recoilShift = side === 'player' ? -recoil * 3.5 : recoil * 3.5
  const px = x + recoilShift
  const py = cy - PADDLE_H / 2
  const fill = side === 'player' ? PONG_COLORS.p1PaddleFill : PONG_COLORS.p2PaddleFill
  const edge = side === 'player' ? PONG_COLORS.p1PaddleEdge : PONG_COLORS.p2PaddleEdge
  const mark = side === 'player' ? PONG_COLORS.p1PaddleMark : PONG_COLORS.p2PaddleMark

  ctx.save()

  // Subtle drop shadow onto court surface
  ctx.fillStyle = PONG_COLORS.ballOutline
  ctx.globalAlpha = 0.28
  roundRectPath(ctx, px + 2, py + 3, PADDLE_W, PADDLE_H, 6)
  ctx.fill()
  ctx.globalAlpha = 1

  // Paddle base fill
  roundRectPath(ctx, px, py, PADDLE_W, PADDLE_H, 6)
  ctx.fillStyle = flash > 0.15 ? edge : fill
  ctx.fill()

  // Right paddle dual-encoding: crisp diagonal stripe texture (colorblind-safe!)
  if (side === 'cpu') {
    ctx.save()
    roundRectPath(ctx, px, py, PADDLE_W, PADDLE_H, 6)
    ctx.clip()
    ctx.strokeStyle = PONG_COLORS.p2PaddleStripe
    ctx.lineWidth = 2
    for (let sy = py - 12; sy < py + PADDLE_H + 12; sy += 10) {
      ctx.beginPath()
      ctx.moveTo(px - 2, sy)
      ctx.lineTo(px + PADDLE_W + 2, sy + 10)
      ctx.stroke()
    }
    ctx.restore()
  }

  // Crisp outer rim
  roundRectPath(ctx, px, py, PADDLE_W, PADDLE_H, 6)
  ctx.strokeStyle = PONG_COLORS.ballOutline
  ctx.lineWidth = 1.8
  ctx.stroke()

  // Inner directional chevron (› on left paddle, ‹ on right paddle)
  const cx = px + PADDLE_W / 2
  ctx.strokeStyle = mark
  ctx.lineWidth = 2.2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  if (side === 'player') {
    ctx.moveTo(cx - 2.2, cy - 6)
    ctx.lineTo(cx + 2.4, cy)
    ctx.lineTo(cx - 2.2, cy + 6)
  } else {
    ctx.moveTo(cx + 2.2, cy - 6)
    ctx.lineTo(cx - 2.4, cy)
    ctx.lineTo(cx + 2.2, cy + 6)
  }
  ctx.stroke()

  ctx.restore()
}

export function drawGardenPong(
  ctx: CanvasRenderingContext2D,
  state: GardenPongState,
  opts: DrawGardenPongOpts,
) {
  const w = state.fieldW
  const h = COURT_H

  // 1. Deep sage garden table-tennis surface
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, PONG_COLORS.courtBgTop)
  bg.addColorStop(1, PONG_COLORS.courtBgBot)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  // Subtle manicured vertical lawn/table stripes
  const stripeW = w / 8
  ctx.fillStyle = PONG_COLORS.courtStripe
  for (let i = 0; i < 8; i += 2) {
    ctx.fillRect(i * stripeW, COURT_PAD_Y, stripeW, h - COURT_PAD_Y * 2)
  }

  // 2. Top & bottom warm wooden table rails
  ctx.fillStyle = PONG_COLORS.courtRail
  ctx.fillRect(0, 0, w, COURT_PAD_Y)
  ctx.fillRect(0, h - COURT_PAD_Y, w, COURT_PAD_Y)
  ctx.fillStyle = PONG_COLORS.courtRailHi
  ctx.fillRect(0, COURT_PAD_Y - 2, w, 2)
  ctx.fillRect(0, h - COURT_PAD_Y, w, 2)

  // 3. Crisp chalk court perimeter & horizontal center service line
  ctx.save()
  ctx.strokeStyle = PONG_COLORS.courtLine
  ctx.lineWidth = 2.5
  ctx.strokeRect(10, COURT_PAD_Y + 4, w - 20, h - COURT_PAD_Y * 2 - 8)

  // Horizontal center service guide line
  ctx.lineWidth = 1.5
  ctx.globalAlpha = 0.42
  ctx.beginPath()
  ctx.moveTo(12, h / 2)
  ctx.lineTo(w - 12, h / 2)
  ctx.stroke()

  // Center court circle
  ctx.beginPath()
  ctx.arc(w / 2, h / 2, 34, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()

  // 4. Wall bounce chalk flashes
  if (!opts.reduced) {
    for (const wf of state.wallFlashes) {
      ctx.save()
      ctx.globalAlpha = Math.max(0, wf.life * 0.85)
      ctx.fillStyle = PONG_COLORS.sparkWall
      const fy = wf.edge === 'top' ? COURT_PAD_Y : h - COURT_PAD_Y - 5
      roundRectPath(ctx, clamp(wf.x - 36, 12, w - 84), fy, 72, 5, 2.5)
      ctx.fill()
      ctx.restore()
    }
  }

  // 5. Large high-contrast court scoreboard numerals (WCAG >= 4.5:1 on court)
  ctx.save()
  ctx.fillStyle = PONG_COLORS.courtScoreInk
  ctx.font = '800 54px ui-sans-serif, system-ui, -apple-system, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillText(String(state.playerScore), w * 0.27, COURT_PAD_Y + 22)
  ctx.fillText(String(state.cpuScore), w * 0.73, COURT_PAD_Y + 22)
  ctx.restore()

  // 6. Woven cream center net & wooden net posts
  ctx.save()
  ctx.strokeStyle = PONG_COLORS.courtNet
  ctx.lineWidth = 3.5
  ctx.setLineDash([8, 7])
  ctx.beginPath()
  ctx.moveTo(w / 2, COURT_PAD_Y + 4)
  ctx.lineTo(w / 2, h - COURT_PAD_Y - 4)
  ctx.stroke()
  ctx.setLineDash([])

  // Wooden net posts at top and bottom rails
  ctx.fillStyle = PONG_COLORS.courtNetPost
  ctx.strokeStyle = PONG_COLORS.ballOutline
  ctx.lineWidth = 1.5
  roundRectPath(ctx, w / 2 - 5, COURT_PAD_Y - 4, 10, 12, 3)
  ctx.fill()
  ctx.stroke()
  roundRectPath(ctx, w / 2 - 5, h - COURT_PAD_Y - 8, 10, 12, 3)
  ctx.fill()
  ctx.stroke()
  ctx.restore()

  // 7. Live Rally counter badge (appears once rally >= 2)
  if (state.rally >= 2 && !state.over) {
    ctx.save()
    const label = `RALLY ×${state.rally}`
    ctx.font = '800 12px ui-sans-serif, system-ui, sans-serif'
    const textW = ctx.measureText(label).width
    const pillW = Math.max(82, textW + 20)
    const pillH = 24
    const px = w / 2 - pillW / 2
    const py = COURT_PAD_Y + 14
    roundRectPath(ctx, px, py, pillW, pillH, 12)
    ctx.fillStyle = PONG_COLORS.courtRallyBg
    ctx.fill()
    ctx.strokeStyle = PONG_COLORS.courtRallyBorder
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = PONG_COLORS.courtRallyInk
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, w / 2, py + pillH / 2 + 0.5)
    ctx.restore()
  }

  // 8. Impact shockwave rings
  if (!opts.reduced) {
    for (const r of state.rings) {
      ctx.save()
      ctx.globalAlpha = Math.max(0, r.life * 0.78)
      ctx.strokeStyle = r.color
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }
  }

  // 9. Ball trail
  if (!opts.reduced && state.trail.length > 1) {
    const tr = state.trail
    for (let i = 0; i < tr.length; i++) {
      const ratio = (i + 1) / tr.length
      ctx.save()
      ctx.globalAlpha = ratio * 0.34
      ctx.fillStyle = PONG_COLORS.ballTrail
      ctx.beginPath()
      ctx.arc(tr[i].x, tr[i].y, BALL_R * (0.35 + ratio * 0.55), 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }

  // 10. Dual-encoded Left & Right Paddles
  drawGardenPaddle(ctx, PADDLE_MARGIN_X, state.playerY, 'player', state.playerFlash, state.playerRecoil)
  drawGardenPaddle(
    ctx,
    w - PADDLE_MARGIN_X - PADDLE_W,
    state.cpuY,
    'cpu',
    state.cpuFlash,
    state.cpuRecoil,
  )

  // 11. Serve countdown ring & direction arrow
  if (!state.over && !opts.readyMode && state.serveHoldMs > 0) {
    const progress = clamp(1 - state.serveHoldMs / SERVE_HOLD_MS, 0, 1)
    const cx = state.ball.x
    const cy = state.ball.y
    const ang = Math.atan2(state.ball.vy, state.ball.vx)
    const arrowStart = 18
    const arrowTip = 42

    ctx.save()
    // Radial progress countdown ring
    ctx.strokeStyle = PONG_COLORS.serveArrow
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(cx, cy, 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - progress))
    ctx.stroke()

    // Serve direction shaft + arrowhead
    ctx.translate(cx, cy)
    ctx.rotate(ang)
    ctx.strokeStyle = PONG_COLORS.serveArrow
    ctx.fillStyle = PONG_COLORS.serveArrow
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(arrowStart, 0)
    ctx.lineTo(arrowTip - 6, 0)
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(arrowTip, 0)
    ctx.lineTo(arrowTip - 10, -6)
    ctx.lineTo(arrowTip - 10, 6)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  // 12. Ivory Table-Tennis Ball with subtle dark rim & spin indicator
  if (!state.over) {
    ctx.save()
    // Shadow
    ctx.fillStyle = PONG_COLORS.ballOutline
    ctx.globalAlpha = 0.25
    ctx.beginPath()
    ctx.arc(state.ball.x + 2, state.ball.y + 3, BALL_R, 0, Math.PI * 2)
    ctx.fill()
    ctx.globalAlpha = 1

    // High-spin arc indicator
    if (!opts.reduced && Math.abs(state.ball.spin) > 0.65 && state.serveHoldMs === 0) {
      ctx.strokeStyle = PONG_COLORS.serveArrow
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(state.ball.x, state.ball.y, BALL_R + 3.5, 0, Math.PI * 1.15)
      ctx.stroke()
    }

    // Ball body
    ctx.fillStyle = PONG_COLORS.ballFill
    ctx.beginPath()
    ctx.arc(state.ball.x, state.ball.y, BALL_R, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = PONG_COLORS.ballOutline
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.restore()
  }

  // 13. Spark particles
  if (!opts.reduced) {
    for (const p of state.sparks) {
      ctx.save()
      ctx.globalAlpha = Math.max(0, p.life)
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }

  // 14. Victory garden celebration petals
  if (!opts.reduced && state.petals.length > 0) {
    for (const pt of state.petals) {
      ctx.save()
      ctx.globalAlpha = Math.max(0, pt.life)
      ctx.translate(pt.x, pt.y)
      ctx.rotate(pt.rot)
      ctx.fillStyle = pt.color
      ctx.beginPath()
      ctx.ellipse(0, 0, pt.size, pt.size * 0.55, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }
}
