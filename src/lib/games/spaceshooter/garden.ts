// Star Garden Observatory Space Shooter — pure gameplay engine, CVD-safe palette, and canvas renderer.
// Logical playfield: 480 × 520 with a dedicated bottom touch-offset track (y >= 472) so mobile thumbs never obscure the ship.

type Rng = () => number

export const GARDEN_FIELD_W = 480
export const GARDEN_FIELD_H = 520

const ENEMY_COLS = 7
const ENEMY_ROWS = 4
const ENEMY_W = 34
const ENEMY_H = 24
const ENEMY_HGAP = 14
const ENEMY_VGAP = 16
const FORMATION_TOP = 68
const FORMATION_W = ENEMY_COLS * ENEMY_W + (ENEMY_COLS - 1) * ENEMY_HGAP
const FORMATION_LEFT = (GARDEN_FIELD_W - FORMATION_W) / 2

const ENEMY_SPEED = 0.88
const ENEMY_DROP = 18

const PLAYER_W = 42
const PLAYER_H = 22
/** Defense line just above the starfighter; enemies reaching this line trigger a Defense Breached loss. */
const DEFENSE_Y = 434
const PLAYER_Y = 442
export const PLAYER_CY = PLAYER_Y + PLAYER_H / 2
/** Dedicated bottom thumb track below the ship (48 logical px clear below hull). */
const TOUCH_TRACK_Y = 472
export const PLAYER_SPEED = 6.2

const PLAYER_BULLET_W = 4.5
const PLAYER_BULLET_H = 17
const PLAYER_BULLET_SPEED = 9.8
const ENEMY_BULLET_R = 5.5
const ENEMY_BULLET_SPEED = 4.1

const FIRE_COOLDOWN = 11
const MAX_PLAYER_BULLETS = 9
const MAX_ENEMY_BULLETS = 5
const ENEMY_FIRE_CHANCE = 0.032

export const START_LIVES = 3
/** 1.2 seconds of invulnerability frames at 60fps — eliminates double-hit bugs. */
const INVULN_FRAMES = 72
/** 8 seconds of 3-way Spread Shot power-up at 60fps. */
export const SPREAD_DURATION_FRAMES = 480
/** 2.6 seconds to keep the kill combo alive at 60fps. */
const COMBO_WINDOW_FRAMES = 156
const MAX_COMBO_MULT = 5

const UFO_Y = 36
const UFO_W = 44
const UFO_H = 18
const UFO_SPEED = 2.15
export const UFO_POINTS = 150
const UFO_SPAWN_FRAMES = 840
/** Defense line proximity threshold (logical px above DEFENSE_Y) for danger warning. */
const DEFENSE_DANGER_DIST = 96
/** Hard cap on simultaneous in-canvas floating score popups so sprites stay clear. */
export const MAX_CANVAS_POPUPS = 4

const POWERUP_SIZE = 20
const POWERUP_FALL_SPEED = 2.1
const POWERUP_DROP_CHANCE = 0.11
const MAX_ACTIVE_POWERUPS = 2

export const OVERLAY_SHIELD_MS = 400
export const POINTER_COMPAT_CLICK_MS = 500

export type SpaceUiPhase = 'ready' | 'playing' | 'paused' | 'over'
export type OverReason = 'destroyed' | 'breach' | null
type PowerUpKind = 'spread' | 'shield'
export type EnemySilhouette = 'crown' | 'interceptor' | 'diamond' | 'scout'

/** WCAG 2.1 AA + Machado CVD (N/P/D/T) verified Star Garden Observatory tokens. */
export const SPACE_COLORS = {
  pillBg: '#fff9ee',
  pillBorder: '#8c6223',
  inkDeep: '#2d1b0c',
  inkSoft: '#5c3f24',

  btnBg: '#fff6e4',
  btnBorder: '#7a5220',
  btnInk: '#2d1b0c',
  btnActiveBg: '#1f5a38',
  btnActiveBorder: '#133a24',
  btnActiveInk: '#fffdf8',
  btnDisabledBg: '#efe5d2',
  btnDisabledBorder: '#8a7254',
  btnDisabledInk: '#59422b',

  primaryBtnBg: '#1f5a38',
  primaryBtnShadow: '#133a24',
  primaryBtnInk: '#fffdf8',

  livesLowBg: '#fde7e4',
  livesLowBorder: '#b42318',
  livesLowInk: '#8e1b14',
  dangerVignetteEdge: 'rgba(180, 35, 24, 0.72)',

  badgeBestBg: '#f6d889',
  badgeBestBorder: '#8c6223',
  badgeBestInk: '#2d1b0c',
  badgeReasonBg: '#fde7e4',
  badgeReasonBorder: '#b42318',
  badgeReasonInk: '#8e1b14',

  boardFrameBg: '#f4e6ca',
  boardOuterBorder: '#6e491c',
  boardShadow: '#4a2f16',

  panelBg: '#fbf2df',
  panelBorder: '#7a5220',
  panelRule: '#917244',
  statBoxBg: '#fffaf0',

  modalBg: '#fff7e6',
  modalBorder: '#5b3a1e',
  modalShadow: '#3a2410',
  overlayBackdrop: 'rgba(11, 16, 38, 0.72)',
  overlayGoalInk: '#7c3a12',

  readyBg: '#fff7e6',
  readyBorder: '#a8802a',
  readyShadow: '#4a2f16',
  readyInk: '#2d1b0c',
  readySubInk: '#5c3f24',

  focusRing: '#1c4f82',
  focusRingLight: '#ffe380',
  focusRingDark: '#121a3a',

  // Deep Indigo Observatory Canvas
  skyTop: '#0b1026',
  skyMid: '#121a3a',
  skyHorizon: '#1a2347',
  nebulaIndigo: 'rgba(54, 78, 162, 0.24)',
  nebulaTeal: 'rgba(32, 98, 128, 0.16)',
  nebulaBrass: 'rgba(136, 94, 42, 0.12)',
  starSoft: '#b4c8f8',
  brassReticle: 'rgba(217, 164, 65, 0.24)',
  defenseLine: 'rgba(255, 186, 73, 0.62)',
  defenseDanger: '#ff7070',
  defenseDangerGlow: 'rgba(255, 112, 112, 0.22)',
  touchTrackBg: 'rgba(10, 14, 34, 0.56)',
  touchTrackLine: 'rgba(217, 164, 65, 0.68)',

  // Mobile In-Canvas Telemetry Strip
  telemetryBg: 'rgba(11, 16, 38, 0.88)',
  telemetryBorder: '#c4963a',
  telemetryTrack: '#25315e',
  telemetryMuted: '#b4c8f8',

  // Player Starfighter & Friendly Beam
  shipHull: '#8ceeff',
  shipCore: '#f4fcff',
  shipTrim: '#289ec7',
  shipBrass: '#e5b85b',
  thrusterOuter: '#ff9e44',
  thrusterInner: '#fff8dc',
  shieldBubble: 'rgba(76, 232, 208, 0.24)',
  shieldRim: '#4ce8d0',
  invulnHalo: '#ffe380',
  playerBeam: '#ffd666',
  playerBeamCore: '#fff9dc',
  beamTrail: 'rgba(255, 214, 102, 0.48)',
  muzzleFlash: '#fff4b8',
  sparkCore: '#fffdf2',

  // Enemy Diamond Shot (distinct shape + crimson-amber + crisp white core)
  enemyShotOuter: '#ff5468',
  enemyShotRing: '#ff9e44',
  enemyShotCore: '#ffffff',

  // 4-Tier Enemies + Golden UFO
  enemyTier0: '#e85278',
  enemyTier0Hi: '#ffe4e9',
  enemyTier1: '#ffba49',
  enemyTier1Hi: '#fff1cc',
  enemyTier2: '#4ce8ad',
  enemyTier2Hi: '#d8fff0',
  enemyTier3: '#8bb8ff',
  enemyTier3Hi: '#e8f1ff',
  enemyVisor: '#121a3a',

  ufoGold: '#ffe066',
  ufoRim: '#f4a261',
  ufoDome: '#fff8dc',

  // Destructible Brass Bunkers
  bunkerIntact: '#d9a441',
  bunkerHighlight: '#f4d482',
  bunkerCracked: '#b37d2b',
  bunkerCrackLine: '#2d1b0c',

  // Power-Ups
  powerSpread: '#ffb703',
  powerSpreadRim: '#fff3c4',
  powerSpreadInk: '#241404',
  powerShield: '#4ce8d0',
  powerShieldRim: '#dcfffa',
  powerShieldInk: '#082624',

  // In-canvas score popups
  popupText: '#fff8dc',
  popupBonus: '#ffe066',
  popupStroke: '#0b1026',
} as const

interface EnemyTierSpec {
  row: number
  silhouette: EnemySilhouette
  name: string
  points: number
  fill: string
}

export const ENEMY_TIER_SPECS: readonly EnemyTierSpec[] = [
  {
    row: 0,
    silhouette: 'crown',
    name: 'Crown Commander',
    points: 40,
    fill: SPACE_COLORS.enemyTier0,
  },
  {
    row: 1,
    silhouette: 'interceptor',
    name: 'Twin-Wing Interceptor',
    points: 30,
    fill: SPACE_COLORS.enemyTier1,
  },
  {
    row: 2,
    silhouette: 'diamond',
    name: 'Diamond Guard',
    points: 20,
    fill: SPACE_COLORS.enemyTier2,
  },
  {
    row: 3,
    silhouette: 'scout',
    name: 'Orb Scout',
    points: 10,
    fill: SPACE_COLORS.enemyTier3,
  },
] as const

interface GardenEnemy {
  col: number
  row: number
  x: number
  y: number
  alive: boolean
}

interface GardenBullet {
  x: number
  y: number
  vx: number
  vy: number
}

interface EnemyBullet {
  x: number
  y: number
  vx: number
  vy: number
  spin: number
}

interface BunkerCell {
  bunkerIndex: number
  col: number
  row: number
  x: number
  y: number
  w: number
  h: number
  hp: number // 2 intact, 1 cracked, 0 destroyed
}

interface BonusUfo {
  active: boolean
  x: number
  y: number
  dir: 1 | -1
  points: number
}

interface PowerUpDrop {
  x: number
  y: number
  kind: PowerUpKind
}

interface KillEvent {
  x: number
  y: number
  row: number
  points: number
  comboMult: number
}

interface GardenFrameEvents {
  fired: boolean
  kills: KillEvent[]
  ufoKilled: { x: number; y: number; points: number; comboMult: number } | null
  bunkerHits: { x: number; y: number }[]
  powerUpCollected: { x: number; y: number; kind: PowerUpKind } | null
  shieldBroken: boolean
  lostLife: boolean
  waveCleared: boolean
  waveBonus: number
  over: boolean
  overReason: OverReason
}

export interface GardenSpaceState {
  playerX: number
  bullets: GardenBullet[]
  enemyBullets: EnemyBullet[]
  enemies: GardenEnemy[]
  bunkers: BunkerCell[]
  ufo: BonusUfo
  ufoTimer: number
  powerUps: PowerUpDrop[]
  dir: 1 | -1
  marchAccum: number
  animFrame: 0 | 1
  fireCooldown: number
  muzzleFlash: number
  invulnFrames: number
  spreadFrames: number
  shieldActive: boolean
  comboCount: number
  comboTimer: number
  maxComboMult: number
  score: number
  lives: number
  wave: number
  killsTotal: number
  shotsFired: number
  over: boolean
  overReason: OverReason
  events: GardenFrameEvents
}

interface GardenStepInput {
  dt?: number
  moveDir?: -1 | 0 | 1
  fire?: boolean
}

interface CanvasPopup {
  x: number
  y: number
  text: string
  life: number
  maxLife: number
  accent: boolean
}

interface ShockwaveRing {
  x: number
  y: number
  r: number
  maxR: number
  color: string
  life: number
}

interface StarParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  life: number
  kind: 'spark' | 'ember'
}

interface StarFieldDot {
  x: number
  y: number
  r: number
  alpha: number
  speed: number
  layer: 0 | 1 | 2
  twinkleOffset: number
}

export interface RenderFx {
  stars: StarFieldDot[]
  particles: StarParticle[]
  rings: ShockwaveRing[]
  popups: CanvasPopup[]
  shakeX: number
  shakeY: number
  tick: number
}

const NO_EVENTS: GardenFrameEvents = {
  fired: false,
  kills: [],
  ufoKilled: null,
  bunkerHits: [],
  powerUpCollected: null,
  shieldBroken: false,
  lostLife: false,
  waveCleared: false,
  waveBonus: 0,
  over: false,
  overReason: null,
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)
const HALF_PLAYER = PLAYER_W / 2

export function enemyTierForRow(row: number): EnemyTierSpec {
  const idx = clamp(Math.floor(row), 0, ENEMY_TIER_SPECS.length - 1)
  return ENEMY_TIER_SPECS[idx]
}

export function comboMultiplierFor(comboCount: number): number {
  if (comboCount >= 15) return MAX_COMBO_MULT
  if (comboCount >= 10) return 4
  if (comboCount >= 6) return 3
  if (comboCount >= 3) return 2
  return 1
}

function buildGardenEnemies(wave = 1): GardenEnemy[] {
  const topOffset = Math.min(28, (wave - 1) * 7)
  const enemies: GardenEnemy[] = []
  for (let row = 0; row < ENEMY_ROWS; row++) {
    for (let col = 0; col < ENEMY_COLS; col++) {
      enemies.push({
        col,
        row,
        x: FORMATION_LEFT + col * (ENEMY_W + ENEMY_HGAP) + ENEMY_W / 2,
        y: FORMATION_TOP + topOffset + row * (ENEMY_H + ENEMY_VGAP) + ENEMY_H / 2,
        alive: true,
      })
    }
  }
  return enemies
}

/** 3 symmetrical Observatory Brass Arch Bunkers (each 5×3 grid with center bottom arch cutout = 12 cells). */
function buildBunkers(): BunkerCell[] {
  const centers = [104, 240, 376]
  const cellW = 12
  const cellH = 8
  const topY = 382
  const cells: BunkerCell[] = []
  for (let bi = 0; bi < centers.length; bi++) {
    const startX = centers[bi] - (5 * cellW) / 2
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 5; c++) {
        // Cut bottom-center arch opening so it reads as an Observatory Bunker
        if (r === 2 && (c === 1 || c === 2 || c === 3)) continue
        cells.push({
          bunkerIndex: bi,
          col: c,
          row: r,
          x: startX + c * cellW,
          y: topY + r * cellH,
          w: cellW,
          h: cellH,
          hp: 2,
        })
      }
    }
  }
  return cells
}

export function createGardenSpaceGame(): GardenSpaceState {
  return {
    playerX: GARDEN_FIELD_W / 2,
    bullets: [],
    enemyBullets: [],
    enemies: buildGardenEnemies(1),
    bunkers: buildBunkers(),
    ufo: { active: false, x: -UFO_W, y: UFO_Y, dir: 1, points: UFO_POINTS },
    ufoTimer: Math.round(UFO_SPAWN_FRAMES * 0.65),
    powerUps: [],
    dir: 1,
    marchAccum: 0,
    animFrame: 0,
    fireCooldown: 0,
    muzzleFlash: 0,
    invulnFrames: 0,
    spreadFrames: 0,
    shieldActive: false,
    comboCount: 0,
    comboTimer: 0,
    maxComboMult: 1,
    score: 0,
    lives: START_LIVES,
    wave: 1,
    killsTotal: 0,
    shotsFired: 0,
    over: false,
    overReason: null,
    events: NO_EVENTS,
  }
}

function formationSpeed(wave: number, aliveCount: number, total: number): number {
  const waveFactor = 1 + (wave - 1) * 0.24
  const killed = total - aliveCount
  const clearFactor = 1 + (total > 0 ? killed / total : 0) * 0.85
  return ENEMY_SPEED * waveFactor * clearFactor
}

export function snapPlayerToward(curX: number, targetX: number, maxStep: number): number {
  const clamped = clamp(targetX, HALF_PLAYER + 4, GARDEN_FIELD_W - HALF_PLAYER - 4)
  const diff = clamped - curX
  if (Math.abs(diff) <= maxStep) return clamped
  return curX + Math.sign(diff) * maxStep
}

function clampPopupPosition(x: number, y: number): { x: number; y: number } {
  return {
    x: clamp(x, 38, GARDEN_FIELD_W - 38),
    y: clamp(y, 26, DEFENSE_Y - 14),
  }
}

function frontEnemies(enemies: GardenEnemy[]): GardenEnemy[] {
  const byCol = new Map<number, GardenEnemy>()
  for (const e of enemies) {
    if (!e.alive) continue
    const cur = byCol.get(e.col)
    if (!cur || e.y > cur.y) byCol.set(e.col, e)
  }
  return [...byCol.values()]
}

function boxOverlaps(
  ax: number,
  ay: number,
  ahw: number,
  ahh: number,
  bx: number,
  by: number,
  bhw: number,
  bhh: number,
): boolean {
  return Math.abs(ax - bx) <= ahw + bhw && Math.abs(ay - by) <= ahh + bhh
}

export function stepGardenSpace(state: GardenSpaceState, input: GardenStepInput, rng: Rng): GardenSpaceState {
  if (state.over) return state

  const dt = clamp(input.dt ?? 1, 0, 2.5)
  const moveDir = input.moveDir ?? 0
  const events: GardenFrameEvents = {
    fired: false,
    kills: [],
    ufoKilled: null,
    bunkerHits: [],
    powerUpCollected: null,
    shieldBroken: false,
    lostLife: false,
    waveCleared: false,
    waveBonus: 0,
    over: false,
    overReason: null,
  }

  // 1) Timers
  const playerX = clamp(
    state.playerX + moveDir * PLAYER_SPEED * dt,
    HALF_PLAYER + 4,
    GARDEN_FIELD_W - HALF_PLAYER - 4,
  )
  let fireCooldown = Math.max(0, state.fireCooldown - dt)
  let muzzleFlash = Math.max(0, state.muzzleFlash - dt)
  let invulnFrames = Math.max(0, state.invulnFrames - dt)
  const spreadFrames = Math.max(0, state.spreadFrames - dt)
  let shieldActive = state.shieldActive
  let comboCount = state.comboCount
  let comboTimer = Math.max(0, state.comboTimer - dt)
  if (comboTimer <= 0) comboCount = 0
  let maxComboMult = state.maxComboMult
  let shotsFired = state.shotsFired
  let killsTotal = state.killsTotal
  let score = state.score

  // 2) Player firing (single beam or 3-way Spread fan)
  let bullets = state.bullets
  const spreadOn = spreadFrames > 0
  const shotsNeeded = spreadOn ? 3 : 1
  if (input.fire && fireCooldown <= 0 && bullets.length + shotsNeeded <= MAX_PLAYER_BULLETS) {
    const originY = PLAYER_Y - PLAYER_BULLET_H / 2 + 2
    if (spreadOn) {
      bullets = [
        ...bullets,
        { x: playerX, y: originY, vx: 0, vy: -PLAYER_BULLET_SPEED },
        { x: playerX - 6, y: originY + 3, vx: -2.15, vy: -PLAYER_BULLET_SPEED * 0.96 },
        { x: playerX + 6, y: originY + 3, vx: 2.15, vy: -PLAYER_BULLET_SPEED * 0.96 },
      ]
    } else {
      bullets = [...bullets, { x: playerX, y: originY, vx: 0, vy: -PLAYER_BULLET_SPEED }]
    }
    fireCooldown = FIRE_COOLDOWN
    muzzleFlash = 4.5
    shotsFired += 1
    events.fired = true
  }

  // 3) Advance player bullets
  bullets = bullets
    .map((b) => ({ ...b, x: b.x + b.vx * dt, y: b.y + b.vy * dt }))
    .filter((b) => b.y + PLAYER_BULLET_H / 2 > 0 && b.x > -10 && b.x < GARDEN_FIELD_W + 10)

  // 4) Advance enemy bullets
  let enemyBullets = state.enemyBullets
    .map((b) => ({ ...b, x: b.x + b.vx * dt, y: b.y + b.vy * dt, spin: b.spin + 0.14 * dt }))
    .filter((b) => b.y - ENEMY_BULLET_R < TOUCH_TRACK_Y + 4)

  // 5) Formation march + 2-frame animation
  let enemies = state.enemies
  let dir = state.dir
  let marchAccum = state.marchAccum
  let animFrame = state.animFrame
  const aliveList = enemies.filter((e) => e.alive)
  if (aliveList.length > 0) {
    const speed = formationSpeed(state.wave, aliveList.length, enemies.length)
    let minX = Infinity
    let maxX = -Infinity
    for (const e of aliveList) {
      if (e.x < minX) minX = e.x
      if (e.x > maxX) maxX = e.x
    }
    const delta = dir * speed * dt
    marchAccum += Math.abs(delta)
    if (marchAccum >= 18) {
      marchAccum -= 18
      animFrame = animFrame === 0 ? 1 : 0
    }
    const hitEdge =
      (dir === 1 && maxX + ENEMY_W / 2 + delta > GARDEN_FIELD_W - 8) ||
      (dir === -1 && minX - ENEMY_W / 2 + delta < 8)
    if (hitEdge) {
      dir = dir === 1 ? -1 : 1
      enemies = enemies.map((e) => (e.alive ? { ...e, y: e.y + ENEMY_DROP } : e))
    } else {
      enemies = enemies.map((e) => (e.alive ? { ...e, x: e.x + delta } : e))
    }
  }

  // 6) Bonus Golden UFO lifecycle
  let ufo = state.ufo
  let ufoTimer = state.ufoTimer
  if (ufo.active) {
    const nextX = ufo.x + ufo.dir * UFO_SPEED * dt
    if ((ufo.dir === 1 && nextX - UFO_W / 2 > GARDEN_FIELD_W + 12) || (ufo.dir === -1 && nextX + UFO_W / 2 < -12)) {
      ufo = { ...ufo, active: false }
      ufoTimer = UFO_SPAWN_FRAMES
    } else {
      ufo = { ...ufo, x: nextX }
    }
  } else {
    ufoTimer = Math.max(0, ufoTimer - dt)
    if (ufoTimer <= 0 && aliveList.length > 3) {
      const spawnDir: 1 | -1 = rng() < 0.5 ? 1 : -1
      ufo = {
        active: true,
        x: spawnDir === 1 ? -UFO_W / 2 : GARDEN_FIELD_W + UFO_W / 2,
        y: UFO_Y,
        dir: spawnDir,
        points: UFO_POINTS,
      }
      ufoTimer = UFO_SPAWN_FRAMES
    }
  }

  // 7) Enemy firing
  const waveFireScale = 1 + Math.min(0.65, (state.wave - 1) * 0.14)
  if (enemyBullets.length < MAX_ENEMY_BULLETS && rng() < ENEMY_FIRE_CHANCE * waveFireScale * dt) {
    const front = frontEnemies(enemies)
    if (front.length > 0) {
      const shooter = front[Math.min(front.length - 1, Math.floor(rng() * front.length))]
      enemyBullets = [
        ...enemyBullets,
        { x: shooter.x, y: shooter.y + ENEMY_H / 2 + 2, vx: 0, vy: ENEMY_BULLET_SPEED, spin: 0 },
      ]
    }
  }

  // 8) Collisions: Player bullets ↔ UFO & Enemies
  let enemiesChanged = false
  let powerUps = state.powerUps
  const survivingBullets: GardenBullet[] = []
  for (const b of bullets) {
    let hit = false
    if (ufo.active && boxOverlaps(b.x, b.y, PLAYER_BULLET_W / 2, PLAYER_BULLET_H / 2, ufo.x, ufo.y, UFO_W / 2, UFO_H / 2)) {
      comboCount += 1
      comboTimer = COMBO_WINDOW_FRAMES
      const mult = comboMultiplierFor(comboCount)
      if (mult > maxComboMult) maxComboMult = mult
      const gained = ufo.points * mult
      score += gained
      killsTotal += 1
      events.ufoKilled = { x: ufo.x, y: ufo.y, points: gained, comboMult: mult }
      if (powerUps.length < MAX_ACTIVE_POWERUPS) {
        const dropKind: PowerUpKind = shieldActive ? 'spread' : rng() < 0.5 ? 'spread' : 'shield'
        powerUps = [...powerUps, { x: clamp(ufo.x, 36, GARDEN_FIELD_W - 36), y: ufo.y + 8, kind: dropKind }]
      }
      ufo = { ...ufo, active: false }
      ufoTimer = UFO_SPAWN_FRAMES
      hit = true
    }

    if (!hit) {
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i]
        if (!e.alive) continue
        if (boxOverlaps(b.x, b.y, PLAYER_BULLET_W / 2, PLAYER_BULLET_H / 2, e.x, e.y, ENEMY_W / 2, ENEMY_H / 2)) {
          if (!enemiesChanged) {
            enemies = enemies.slice()
            enemiesChanged = true
          }
          enemies[i] = { ...e, alive: false }
          comboCount += 1
          comboTimer = COMBO_WINDOW_FRAMES
          const mult = comboMultiplierFor(comboCount)
          if (mult > maxComboMult) maxComboMult = mult
          const pts = enemyTierForRow(e.row).points * mult
          score += pts
          killsTotal += 1
          events.kills.push({ x: e.x, y: e.y, row: e.row, points: pts, comboMult: mult })
          if (powerUps.length < MAX_ACTIVE_POWERUPS && rng() < POWERUP_DROP_CHANCE) {
            const dropKind: PowerUpKind = rng() < 0.55 ? 'spread' : 'shield'
            powerUps = [...powerUps, { x: clamp(e.x, 36, GARDEN_FIELD_W - 36), y: e.y, kind: dropKind }]
          }
          hit = true
          break
        }
      }
    }
    if (!hit) survivingBullets.push(b)
  }
  bullets = survivingBullets

  // 9) Destructible Bunkers: eroded by enemy bullets & crushed by descending enemies
  let bunkers = state.bunkers
  let bunkersChanged = false
  const afterBunkerEnemyBullets: EnemyBullet[] = []
  for (const b of enemyBullets) {
    let absorbed = false
    for (let i = 0; i < bunkers.length; i++) {
      const c = bunkers[i]
      if (c.hp <= 0) continue
      if (boxOverlaps(b.x, b.y, ENEMY_BULLET_R, ENEMY_BULLET_R, c.x + c.w / 2, c.y + c.h / 2, c.w / 2, c.h / 2)) {
        if (!bunkersChanged) {
          bunkers = bunkers.slice()
          bunkersChanged = true
        }
        bunkers[i] = { ...c, hp: c.hp - 1 }
        events.bunkerHits.push({ x: c.x + c.w / 2, y: c.y + c.h / 2 })
        absorbed = true
        break
      }
    }
    if (!absorbed) afterBunkerEnemyBullets.push(b)
  }
  enemyBullets = afterBunkerEnemyBullets

  // Crush bunker cells touched by descending invaders
  for (let i = 0; i < bunkers.length; i++) {
    const c = bunkers[i]
    if (c.hp <= 0) continue
    for (const e of enemies) {
      if (!e.alive) continue
      if (boxOverlaps(e.x, e.y, ENEMY_W / 2, ENEMY_H / 2, c.x + c.w / 2, c.y + c.h / 2, c.w / 2, c.h / 2)) {
        if (!bunkersChanged) {
          bunkers = bunkers.slice()
          bunkersChanged = true
        }
        bunkers[i] = { ...c, hp: 0 }
        break
      }
    }
  }

  // 10) Advance & collect falling Power-Ups
  let nextSpreadFrames = spreadFrames
  const remainingPowerUps: PowerUpDrop[] = []
  for (const p of powerUps) {
    const ny = p.y + POWERUP_FALL_SPEED * dt
    if (ny - POWERUP_SIZE / 2 > TOUCH_TRACK_Y) continue
    if (boxOverlaps(p.x, ny, POWERUP_SIZE / 2, POWERUP_SIZE / 2, playerX, PLAYER_CY, HALF_PLAYER + 4, PLAYER_H / 2 + 4)) {
      if (p.kind === 'spread') {
        nextSpreadFrames = SPREAD_DURATION_FRAMES
      } else {
        shieldActive = true
      }
      events.powerUpCollected = { x: p.x, y: ny, kind: p.kind }
      continue
    }
    remainingPowerUps.push({ ...p, y: ny })
  }
  powerUps = remainingPowerUps

  // 11) Collisions: Enemy bullets ↔ Player (with 1.2s i-frame invulnerability + Shield absorb)
  let lives = state.lives
  const keptEnemyBullets: EnemyBullet[] = []
  let hitThisFrame = false
  for (const b of enemyBullets) {
    const hitsShip = boxOverlaps(
      b.x,
      b.y,
      ENEMY_BULLET_R,
      ENEMY_BULLET_R,
      playerX,
      PLAYER_CY,
      HALF_PLAYER - 3,
      PLAYER_H / 2 - 2,
    )
    if (hitsShip) {
      if (invulnFrames > 0 || hitThisFrame) {
        // Invulnerable: bullet passes harmlessly / cleared cleanly with ZERO double-hit!
        continue
      }
      hitThisFrame = true
      invulnFrames = INVULN_FRAMES
      if (shieldActive) {
        shieldActive = false
        events.shieldBroken = true
      } else {
        lives -= 1
        comboCount = 0
        comboTimer = 0
        events.lostLife = true
      }
      continue
    }
    keptEnemyBullets.push(b)
  }
  enemyBullets = keptEnemyBullets

  // 12) Check Ship Destroyed (lives <= 0)
  if (lives <= 0) {
    events.over = true
    events.overReason = 'destroyed'
    return {
      ...state,
      playerX,
      bullets,
      enemyBullets,
      enemies,
      bunkers,
      ufo,
      ufoTimer,
      powerUps,
      dir,
      marchAccum,
      animFrame,
      fireCooldown,
      muzzleFlash,
      invulnFrames,
      spreadFrames: nextSpreadFrames,
      shieldActive,
      comboCount: 0,
      comboTimer: 0,
      maxComboMult,
      score,
      lives: 0,
      killsTotal,
      shotsFired,
      over: true,
      overReason: 'destroyed',
      events,
    }
  }

  // 13) Check Defense Breached (any alive enemy reaches defense line)
  const breached = enemies.some((e) => e.alive && e.y + ENEMY_H / 2 >= DEFENSE_Y)
  if (breached) {
    events.over = true
    events.overReason = 'breach'
    return {
      ...state,
      playerX,
      bullets,
      enemyBullets,
      enemies,
      bunkers,
      ufo,
      ufoTimer,
      powerUps,
      dir,
      marchAccum,
      animFrame,
      fireCooldown,
      muzzleFlash,
      invulnFrames,
      spreadFrames: nextSpreadFrames,
      shieldActive,
      comboCount,
      comboTimer,
      maxComboMult,
      score,
      lives,
      killsTotal,
      shotsFired,
      over: true,
      overReason: 'breach',
      events,
    }
  }

  // 14) Wave Cleared → advance wave, award wave bonus, repair bunkers slightly
  const anyAlive = enemies.some((e) => e.alive)
  if (!anyAlive) {
    const nextWave = state.wave + 1
    const bonus = state.wave * 100
    score += bonus
    events.waveCleared = true
    events.waveBonus = bonus
    const repairedBunkers = bunkers.map((c) => (c.hp > 0 ? { ...c, hp: 2 } : c))
    const intactCount = repairedBunkers.filter((c) => c.hp > 0).length
    return {
      ...state,
      playerX,
      bullets: [],
      enemyBullets: [],
      enemies: buildGardenEnemies(nextWave),
      bunkers: intactCount < 10 ? buildBunkers() : repairedBunkers,
      ufo: { active: false, x: -UFO_W, y: UFO_Y, dir: 1, points: UFO_POINTS },
      ufoTimer: Math.round(UFO_SPAWN_FRAMES * 0.7),
      powerUps,
      dir: 1,
      marchAccum: 0,
      animFrame: 0,
      fireCooldown,
      muzzleFlash,
      invulnFrames,
      spreadFrames: nextSpreadFrames,
      shieldActive,
      comboCount,
      comboTimer,
      maxComboMult,
      score,
      lives,
      wave: nextWave,
      killsTotal,
      shotsFired,
      over: false,
      overReason: null,
      events,
    }
  }

  return {
    ...state,
    playerX,
    bullets,
    enemyBullets,
    enemies,
    bunkers,
    ufo,
    ufoTimer,
    powerUps,
    dir,
    marchAccum,
    animFrame,
    fireCooldown,
    muzzleFlash,
    invulnFrames,
    spreadFrames: nextSpreadFrames,
    shieldActive,
    comboCount,
    comboTimer,
    maxComboMult,
    score,
    lives,
    killsTotal,
    shotsFired,
    over: false,
    overReason: null,
    events,
  }
}

export function overReasonCopy(reason: OverReason): { badge: string; detail: string } {
  if (reason === 'breach') {
    return {
      badge: 'Defense Breached',
      detail: 'Invaders crossed the observatory defense line.',
    }
  }
  return {
    badge: 'Ship Destroyed',
    detail: 'Hull integrity failed under enemy fire.',
  }
}

export function statusHintCopy(phase: SpaceUiPhase): { mobile: string; desktop: string } {
  if (phase === 'over') {
    return {
      mobile: 'Tap Play Again to launch a new run',
      desktop: 'Click Play Again to launch a new run',
    }
  }
  if (phase === 'paused') {
    return {
      mobile: 'Game paused — tap Resume to continue',
      desktop: 'Paused — press P or click Resume to continue',
    }
  }
  return {
    mobile: 'Drag to move · Auto-fire',
    desktop: '← → / A D move · Space fire · P pause',
  }
}

export function seedStarField(rng: Rng = Math.random): StarFieldDot[] {
  const stars: StarFieldDot[] = []
  for (let i = 0; i < 72; i++) {
    const z = rng()
    const layer: 0 | 1 | 2 = z < 0.5 ? 0 : z < 0.84 ? 1 : 2
    stars.push({
      x: rng() * GARDEN_FIELD_W,
      y: rng() * GARDEN_FIELD_H,
      r: layer === 0 ? 0.55 + rng() * 0.45 : layer === 1 ? 0.9 + rng() * 0.55 : 1.35 + rng() * 0.65,
      alpha: layer === 0 ? 0.14 + rng() * 0.1 : layer === 1 ? 0.24 + rng() * 0.14 : 0.38 + rng() * 0.18,
      speed: layer === 0 ? 0.14 + rng() * 0.14 : layer === 1 ? 0.34 + rng() * 0.24 : 0.64 + rng() * 0.34,
      layer,
      twinkleOffset: rng() * Math.PI * 2,
    })
  }
  return stars
}

// ---------------------------------------------------------------------------
// Canvas Renderer — Star Garden Observatory
// ---------------------------------------------------------------------------

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

function drawCrownCommander(ctx: CanvasRenderingContext2D, cx: number, cy: number, frame: 0 | 1) {
  const wingDrop = frame === 0 ? 1 : -2
  // Majestic 3-pointed crown crest + flared royal wings
  ctx.fillStyle = SPACE_COLORS.enemyTier0
  ctx.beginPath()
  ctx.moveTo(cx - 15, cy - 1)
  ctx.lineTo(cx - 11, cy - 10)
  ctx.lineTo(cx - 5, cy - 5)
  ctx.lineTo(cx, cy - 12)
  ctx.lineTo(cx + 5, cy - 5)
  ctx.lineTo(cx + 11, cy - 10)
  ctx.lineTo(cx + 15, cy - 1)
  ctx.lineTo(cx + 17, cy + 7 + wingDrop)
  ctx.lineTo(cx + 8, cy + 9)
  ctx.lineTo(cx, cy + 5)
  ctx.lineTo(cx - 8, cy + 9)
  ctx.lineTo(cx - 17, cy + 7 + wingDrop)
  ctx.closePath()
  ctx.fill()

  // Crown jewel highlight
  ctx.fillStyle = SPACE_COLORS.enemyTier0Hi
  ctx.beginPath()
  ctx.moveTo(cx, cy - 8)
  ctx.lineTo(cx + 3.5, cy - 2)
  ctx.lineTo(cx, cy + 2)
  ctx.lineTo(cx - 3.5, cy - 2)
  ctx.closePath()
  ctx.fill()

  // Dark twin visors
  ctx.fillStyle = SPACE_COLORS.enemyVisor
  ctx.fillRect(cx - 8, cy - 1, 3.5, 3)
  ctx.fillRect(cx + 4.5, cy - 1, 3.5, 3)
}

function drawTwinWingInterceptor(ctx: CanvasRenderingContext2D, cx: number, cy: number, frame: 0 | 1) {
  const spread = frame === 0 ? 0 : 2.5
  // Swept twin-blade crescent interceptor
  ctx.fillStyle = SPACE_COLORS.enemyTier1
  ctx.beginPath()
  ctx.moveTo(cx, cy - 10)
  ctx.lineTo(cx + 6, cy - 4)
  ctx.lineTo(cx + 16 + spread, cy - 7)
  ctx.lineTo(cx + 13, cy + 6)
  ctx.lineTo(cx + 6, cy + 2)
  ctx.lineTo(cx, cy + 10)
  ctx.lineTo(cx - 6, cy + 2)
  ctx.lineTo(cx - 13, cy + 6)
  ctx.lineTo(cx - 16 - spread, cy - 7)
  ctx.lineTo(cx - 6, cy - 4)
  ctx.closePath()
  ctx.fill()

  // Central golden spine
  ctx.fillStyle = SPACE_COLORS.enemyTier1Hi
  ctx.beginPath()
  ctx.moveTo(cx, cy - 7)
  ctx.lineTo(cx + 3.5, cy + 1)
  ctx.lineTo(cx, cy + 6)
  ctx.lineTo(cx - 3.5, cy + 1)
  ctx.closePath()
  ctx.fill()

  // Slanted eyes
  ctx.fillStyle = SPACE_COLORS.enemyVisor
  ctx.fillRect(cx - 7.5, cy - 2, 3, 2.5)
  ctx.fillRect(cx + 4.5, cy - 2, 3, 2.5)
}

function drawDiamondGuard(ctx: CanvasRenderingContext2D, cx: number, cy: number, frame: 0 | 1) {
  const ant = frame === 0 ? -1 : 1.5
  // Armored hex-diamond hull
  ctx.fillStyle = SPACE_COLORS.enemyTier2
  ctx.beginPath()
  ctx.moveTo(cx, cy - 11)
  ctx.lineTo(cx + 11, cy - 4)
  ctx.lineTo(cx + 15, cy + 2)
  ctx.lineTo(cx + 8, cy + 10)
  ctx.lineTo(cx - 8, cy + 10)
  ctx.lineTo(cx - 15, cy + 2)
  ctx.lineTo(cx - 11, cy - 4)
  ctx.closePath()
  ctx.fill()

  // Side antenna nubs
  ctx.fillRect(cx - 15, cy - 7 + ant, 3, 4)
  ctx.fillRect(cx + 12, cy - 7 + ant, 3, 4)

  // Center diamond plate
  ctx.fillStyle = SPACE_COLORS.enemyTier2Hi
  ctx.beginPath()
  ctx.moveTo(cx, cy - 7)
  ctx.lineTo(cx + 6, cy + 1)
  ctx.lineTo(cx, cy + 6)
  ctx.lineTo(cx - 6, cy + 1)
  ctx.closePath()
  ctx.fill()

  // Visor slit
  ctx.fillStyle = SPACE_COLORS.enemyVisor
  ctx.fillRect(cx - 4.5, cy - 1.5, 9, 2.8)
}

function drawOrbScout(ctx: CanvasRenderingContext2D, cx: number, cy: number, frame: 0 | 1) {
  const podShift = frame === 0 ? 0 : 2
  // Rounded domed scout hull
  ctx.fillStyle = SPACE_COLORS.enemyTier3
  ctx.beginPath()
  ctx.arc(cx, cy - 1, 10.5, Math.PI, 0)
  ctx.lineTo(cx + 14, cy + 4)
  ctx.quadraticCurveTo(cx, cy + 8, cx - 14, cy + 4)
  ctx.closePath()
  ctx.fill()

  // Dual wiggle pods
  ctx.fillRect(cx - 9 - podShift * 0.5, cy + 5, 4, 5)
  ctx.fillRect(cx + 5 + podShift * 0.5, cy + 5, 4, 5)

  // Dome sheen
  ctx.fillStyle = SPACE_COLORS.enemyTier3Hi
  ctx.beginPath()
  ctx.arc(cx - 3, cy - 5, 3.2, 0, Math.PI * 2)
  ctx.fill()

  // Twin scout lenses
  ctx.fillStyle = SPACE_COLORS.enemyVisor
  ctx.beginPath()
  ctx.arc(cx - 4.5, cy + 0.5, 2, 0, Math.PI * 2)
  ctx.arc(cx + 4.5, cy + 0.5, 2, 0, Math.PI * 2)
  ctx.fill()
}

function drawBonusUfo(ctx: CanvasRenderingContext2D, ufo: BonusUfo, tick: number, reduced: boolean) {
  const { x, y } = ufo
  // Glass observatory dome
  ctx.fillStyle = SPACE_COLORS.ufoDome
  ctx.beginPath()
  ctx.arc(x, y - 2, 10, Math.PI, 0)
  ctx.closePath()
  ctx.fill()

  // Golden saucer body
  ctx.fillStyle = SPACE_COLORS.ufoGold
  ctx.beginPath()
  ctx.ellipse(x, y + 1, 21, 7, 0, 0, Math.PI * 2)
  ctx.fill()

  // Brass rim stripe
  ctx.strokeStyle = SPACE_COLORS.ufoRim
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x - 19, y + 1)
  ctx.lineTo(x + 19, y + 1)
  ctx.stroke()

  // Three porthole lights
  const lit = reduced ? 1 : Math.floor(tick / 10) % 3
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i === lit ? SPACE_COLORS.enemyVisor : SPACE_COLORS.ufoDome
    ctx.beginPath()
    ctx.arc(x - 10 + i * 10, y + 1, 2.2, 0, Math.PI * 2)
    ctx.fill()
  }
}

function drawPlayerStarfighter(
  ctx: CanvasRenderingContext2D,
  state: GardenSpaceState,
  tick: number,
  reduced: boolean,
) {
  const cx = state.playerX
  const cy = PLAYER_CY
  const invuln = state.invulnFrames > 0
  const blinkSkip = invuln && !reduced && Math.floor(state.invulnFrames / 4) % 2 === 0

  // Static high-contrast invulnerability ring when reduced-motion is enabled (or subtle halo otherwise)
  if (invuln) {
    ctx.save()
    ctx.strokeStyle = SPACE_COLORS.invulnHalo
    ctx.lineWidth = reduced ? 2.4 : 1.8
    ctx.setLineDash(reduced ? [] : [5, 4])
    ctx.beginPath()
    ctx.ellipse(cx, cy, PLAYER_W * 0.62, PLAYER_H * 0.85, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  if (!blinkSkip) {
    // Animated twin thruster flames
    const flicker = reduced ? 6 : 5 + ((tick * 1.7) % 5)
    ctx.fillStyle = SPACE_COLORS.thrusterOuter
    ctx.beginPath()
    ctx.moveTo(cx - 9, cy + 9)
    ctx.lineTo(cx - 5, cy + 9)
    ctx.lineTo(cx - 7, cy + 12 + flicker)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(cx + 5, cy + 9)
    ctx.lineTo(cx + 9, cy + 9)
    ctx.lineTo(cx + 7, cy + 12 + flicker)
    ctx.closePath()
    ctx.fill()

    ctx.fillStyle = SPACE_COLORS.thrusterInner
    ctx.beginPath()
    ctx.moveTo(cx - 8, cy + 9)
    ctx.lineTo(cx - 6, cy + 9)
    ctx.lineTo(cx - 7, cy + 10 + flicker * 0.55)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(cx + 6, cy + 9)
    ctx.lineTo(cx + 8, cy + 9)
    ctx.lineTo(cx + 7, cy + 10 + flicker * 0.55)
    ctx.closePath()
    ctx.fill()

    // Outer swept observatory wings
    ctx.fillStyle = SPACE_COLORS.shipHull
    ctx.beginPath()
    ctx.moveTo(cx, cy - 13)
    ctx.lineTo(cx + 7, cy - 3)
    ctx.lineTo(cx + 21, cy + 8)
    ctx.lineTo(cx + 15, cy + 11)
    ctx.lineTo(cx + 7, cy + 7)
    ctx.lineTo(cx + 4, cy + 10)
    ctx.lineTo(cx - 4, cy + 10)
    ctx.lineTo(cx - 7, cy + 7)
    ctx.lineTo(cx - 15, cy + 11)
    ctx.lineTo(cx - 21, cy + 8)
    ctx.lineTo(cx - 7, cy - 3)
    ctx.closePath()
    ctx.fill()

    // Brass wing accents
    ctx.fillStyle = SPACE_COLORS.shipBrass
    ctx.fillRect(cx - 14, cy + 4, 4, 4)
    ctx.fillRect(cx + 10, cy + 4, 4, 4)

    // Luminous ivory center fuselage
    ctx.fillStyle = SPACE_COLORS.shipCore
    ctx.beginPath()
    ctx.moveTo(cx, cy - 12)
    ctx.lineTo(cx + 5, cy + 2)
    ctx.lineTo(cx + 3, cy + 8)
    ctx.lineTo(cx - 3, cy + 8)
    ctx.lineTo(cx - 5, cy + 2)
    ctx.closePath()
    ctx.fill()

    // Cockpit canopy
    ctx.fillStyle = SPACE_COLORS.shipTrim
    ctx.beginPath()
    ctx.ellipse(cx, cy - 2, 2.8, 4.6, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  // Crisp multi-layer muzzle flash flare on fire
  if (state.muzzleFlash > 0 && !reduced) {
    const t = clamp(state.muzzleFlash / 4.5, 0, 1)
    const flashY = PLAYER_Y - 3
    ctx.save()
    ctx.globalAlpha = 0.35 + t * 0.65
    // Soft warm amber halo
    const glowR = 7 + t * 7
    ctx.fillStyle = SPACE_COLORS.playerBeam
    ctx.beginPath()
    ctx.arc(cx, flashY, glowR, 0, Math.PI * 2)
    ctx.fill()
    // Crisp directional starburst + bright white-gold core
    ctx.fillStyle = SPACE_COLORS.sparkCore
    ctx.beginPath()
    ctx.moveTo(cx, flashY - 10 * t - 3)
    ctx.lineTo(cx + 2.6, flashY - 2)
    ctx.lineTo(cx + 7 * t + 2, flashY)
    ctx.lineTo(cx + 2.4, flashY + 2.2)
    ctx.lineTo(cx, flashY + 4)
    ctx.lineTo(cx - 2.4, flashY + 2.2)
    ctx.lineTo(cx - 7 * t - 2, flashY)
    ctx.lineTo(cx - 2.6, flashY - 2)
    ctx.closePath()
    ctx.fill()
    if (state.spreadFrames > 0) {
      ctx.fillStyle = SPACE_COLORS.muzzleFlash
      ctx.beginPath()
      ctx.arc(cx - 8, flashY + 3, 2.5 + t * 2, 0, Math.PI * 2)
      ctx.arc(cx + 8, flashY + 3, 2.5 + t * 2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  // Active 1-Hit Energy Shield Bubble
  if (state.shieldActive) {
    ctx.save()
    ctx.fillStyle = SPACE_COLORS.shieldBubble
    ctx.strokeStyle = SPACE_COLORS.shieldRim
    ctx.lineWidth = 2.2
    ctx.beginPath()
    ctx.ellipse(cx, cy - 1, PLAYER_W * 0.66, PLAYER_H * 0.92, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }
}

export function drawGardenSpaceBoard(
  ctx: CanvasRenderingContext2D,
  state: GardenSpaceState,
  fx: RenderFx,
  opts: {
    canvasW: number
    canvasH: number
    reduced: boolean
  },
): void {
  const { canvasW, canvasH, reduced } = opts
  const scale = Math.min(canvasW / GARDEN_FIELD_W, canvasH / GARDEN_FIELD_H)
  const ox = (canvasW - GARDEN_FIELD_W * scale) / 2
  const oy = (canvasH - GARDEN_FIELD_H * scale) / 2

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)

  // Full-bleed Deep Indigo Observatory Sky
  const sky = ctx.createLinearGradient(0, 0, 0, canvasH)
  sky.addColorStop(0, SPACE_COLORS.skyTop)
  sky.addColorStop(0.55, SPACE_COLORS.skyMid)
  sky.addColorStop(1, SPACE_COLORS.skyHorizon)
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, canvasW, canvasH)

  // Transform into uniform 480×520 logical space
  ctx.translate(ox + (reduced ? 0 : fx.shakeX * scale), oy + (reduced ? 0 : fx.shakeY * scale))
  ctx.scale(scale, scale)

  // Subtle multi-layer parallax nebula clouds (static when reduced-motion is enabled)
  const driftA = reduced ? 0 : Math.sin(fx.tick * 0.008) * 14
  const driftB = reduced ? 0 : Math.cos(fx.tick * 0.006) * 12
  const nebulaSpecs: readonly [number, number, number, string][] = [
    [118 + driftA, 128 + driftB * 0.6, 148, SPACE_COLORS.nebulaIndigo],
    [364 - driftA * 0.8, 224 + driftB, 134, SPACE_COLORS.nebulaTeal],
    [244 + driftB * 0.7, 352 - driftA * 0.5, 122, SPACE_COLORS.nebulaBrass],
  ]
  for (const [nx, ny, nr, nColor] of nebulaSpecs) {
    const grad = ctx.createRadialGradient(nx, ny, nr * 0.08, nx, ny, nr)
    grad.addColorStop(0, nColor)
    grad.addColorStop(1, 'rgba(11, 16, 38, 0)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(nx, ny, nr, 0, Math.PI * 2)
    ctx.fill()
  }

  // Subtle Observatory corner brass reticle ticks
  ctx.strokeStyle = SPACE_COLORS.brassReticle
  ctx.lineWidth = 1.25
  const tickLen = 14
  const pad = 8
  ctx.beginPath()
  // TL
  ctx.moveTo(pad, pad + tickLen)
  ctx.lineTo(pad, pad)
  ctx.lineTo(pad + tickLen, pad)
  // TR
  ctx.moveTo(GARDEN_FIELD_W - pad - tickLen, pad)
  ctx.lineTo(GARDEN_FIELD_W - pad, pad)
  ctx.lineTo(GARDEN_FIELD_W - pad, pad + tickLen)
  // BL
  ctx.moveTo(pad, TOUCH_TRACK_Y - tickLen)
  ctx.lineTo(pad, TOUCH_TRACK_Y - 4)
  ctx.lineTo(pad + tickLen, TOUCH_TRACK_Y - 4)
  // BR
  ctx.moveTo(GARDEN_FIELD_W - pad - tickLen, TOUCH_TRACK_Y - 4)
  ctx.lineTo(GARDEN_FIELD_W - pad, TOUCH_TRACK_Y - 4)
  ctx.lineTo(GARDEN_FIELD_W - pad, TOUCH_TRACK_Y - tickLen)
  ctx.stroke()

  // Multi-layer parallax starfield (low-contrast so projectiles stand out clearly; static when reduced)
  for (const s of fx.stars) {
    const twinkle =
      reduced || s.layer === 0 ? 1 : 0.78 + 0.22 * Math.sin(fx.tick * (s.layer === 2 ? 0.075 : 0.045) + s.twinkleOffset)
    ctx.globalAlpha = s.alpha * twinkle
    ctx.fillStyle = s.layer === 2 ? SPACE_COLORS.popupText : SPACE_COLORS.starSoft
    ctx.beginPath()
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2)
    ctx.fill()
    if (s.layer === 2 && s.r > 1.65) {
      const arm = s.r * 2.4
      ctx.strokeStyle = SPACE_COLORS.popupText
      ctx.lineWidth = 0.75
      ctx.beginPath()
      ctx.moveTo(s.x - arm, s.y)
      ctx.lineTo(s.x + arm, s.y)
      ctx.moveTo(s.x, s.y - arm)
      ctx.lineTo(s.x, s.y + arm)
      ctx.stroke()
    }
  }
  ctx.globalAlpha = 1

  // Defense Breach Horizon Line (red proximity warning when invaders near DEFENSE_Y; static under reduced-motion)
  let lowestEnemyBottom = 0
  for (const e of state.enemies) {
    if (e.alive && e.y + ENEMY_H / 2 > lowestEnemyBottom) {
      lowestEnemyBottom = e.y + ENEMY_H / 2
    }
  }
  const defenseDanger = lowestEnemyBottom >= DEFENSE_Y - DEFENSE_DANGER_DIST
  ctx.save()
  if (defenseDanger) {
    const proximity = clamp((lowestEnemyBottom - (DEFENSE_Y - DEFENSE_DANGER_DIST)) / DEFENSE_DANGER_DIST, 0, 1)
    const pulse = reduced ? 0.88 : 0.56 + 0.42 * (0.5 + 0.5 * Math.sin(fx.tick * 0.22))
    // Subtle crimson horizon warning band
    ctx.fillStyle = SPACE_COLORS.defenseDangerGlow
    ctx.globalAlpha = reduced ? 0.75 : pulse * (0.65 + 0.35 * proximity)
    ctx.fillRect(12, DEFENSE_Y - 5, GARDEN_FIELD_W - 24, 10)
    // High-contrast crimson dashed defense line
    ctx.globalAlpha = pulse
    ctx.strokeStyle = SPACE_COLORS.defenseDanger
    ctx.lineWidth = reduced ? 2 : 1.8 + proximity * 0.8
    ctx.setLineDash([7, 5])
    ctx.beginPath()
    ctx.moveTo(12, DEFENSE_Y)
    ctx.lineTo(GARDEN_FIELD_W - 12, DEFENSE_Y)
    ctx.stroke()
    ctx.setLineDash([])
    // Edge warning chevrons pointing down to defense line
    ctx.fillStyle = SPACE_COLORS.defenseDanger
    for (const edgeX of [16, GARDEN_FIELD_W - 16]) {
      ctx.beginPath()
      ctx.moveTo(edgeX - 4, DEFENSE_Y - 7)
      ctx.lineTo(edgeX + 4, DEFENSE_Y - 7)
      ctx.lineTo(edgeX, DEFENSE_Y - 1.5)
      ctx.closePath()
      ctx.fill()
    }
  } else {
    ctx.strokeStyle = SPACE_COLORS.defenseLine
    ctx.lineWidth = 1.25
    ctx.setLineDash([6, 6])
    ctx.beginPath()
    ctx.moveTo(12, DEFENSE_Y)
    ctx.lineTo(GARDEN_FIELD_W - 12, DEFENSE_Y)
    ctx.stroke()
  }
  ctx.restore()

  // Dedicated Bottom Touch Track (gives mobile thumbs 48 logical px below ship hull)
  ctx.fillStyle = SPACE_COLORS.touchTrackBg
  ctx.fillRect(0, TOUCH_TRACK_Y, GARDEN_FIELD_W, GARDEN_FIELD_H - TOUCH_TRACK_Y)
  ctx.strokeStyle = SPACE_COLORS.touchTrackLine
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(0, TOUCH_TRACK_Y)
  ctx.lineTo(GARDEN_FIELD_W, TOUCH_TRACK_Y)
  ctx.stroke()

  // Subtle brass tracking slider caret aligned to player X
  const trackCy = TOUCH_TRACK_Y + (GARDEN_FIELD_H - TOUCH_TRACK_Y) / 2
  ctx.strokeStyle = SPACE_COLORS.brassReticle
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(44, trackCy)
  ctx.lineTo(GARDEN_FIELD_W - 44, trackCy)
  ctx.stroke()
  ctx.fillStyle = SPACE_COLORS.shipBrass
  ctx.beginPath()
  ctx.moveTo(state.playerX, trackCy - 6)
  ctx.lineTo(state.playerX + 7, trackCy + 4)
  ctx.lineTo(state.playerX - 7, trackCy + 4)
  ctx.closePath()
  ctx.fill()

  // Destructible Brass Bunkers
  for (const c of state.bunkers) {
    if (c.hp <= 0) continue
    ctx.fillStyle = c.hp >= 2 ? SPACE_COLORS.bunkerIntact : SPACE_COLORS.bunkerCracked
    roundRectPath(ctx, c.x + 0.5, c.y + 0.5, c.w - 1, c.h - 1, 2)
    ctx.fill()
    if (c.hp >= 2) {
      ctx.fillStyle = SPACE_COLORS.bunkerHighlight
      ctx.fillRect(c.x + 1.5, c.y + 1, c.w - 3, 2)
    } else {
      // Scorch crack lines for damaged brass block
      ctx.strokeStyle = SPACE_COLORS.bunkerCrackLine
      ctx.lineWidth = 1.3
      ctx.beginPath()
      ctx.moveTo(c.x + 2, c.y + 2)
      ctx.lineTo(c.x + c.w * 0.55, c.y + c.h * 0.55)
      ctx.lineTo(c.x + c.w - 2, c.y + c.h - 2)
      ctx.stroke()
    }
  }

  // Bonus Golden UFO
  if (state.ufo.active) {
    drawBonusUfo(ctx, state.ufo, fx.tick, reduced)
  }

  // 4-Tier Unique Silhouette Enemies
  for (const e of state.enemies) {
    if (!e.alive) continue
    const spec = enemyTierForRow(e.row)
    if (spec.silhouette === 'crown') drawCrownCommander(ctx, e.x, e.y, state.animFrame)
    else if (spec.silhouette === 'interceptor') drawTwinWingInterceptor(ctx, e.x, e.y, state.animFrame)
    else if (spec.silhouette === 'diamond') drawDiamondGuard(ctx, e.x, e.y, state.animFrame)
    else drawOrbScout(ctx, e.x, e.y, state.animFrame)
  }

  // Falling Power-Up Capsules (CVD dual-encoded shape + emblem)
  for (const p of state.powerUps) {
    const isSpread = p.kind === 'spread'
    ctx.save()
    ctx.translate(p.x, p.y)
    if (isSpread) {
      // Rounded amber-gold capsule with 'S' / triple-chevron badge
      ctx.fillStyle = SPACE_COLORS.powerSpread
      ctx.strokeStyle = SPACE_COLORS.powerSpreadRim
      ctx.lineWidth = 1.8
      roundRectPath(ctx, -10, -10, 20, 20, 6)
      ctx.fill()
      ctx.stroke()
      ctx.fillStyle = SPACE_COLORS.powerSpreadInk
      ctx.font = '800 12px system-ui, -apple-system, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('S', 0, 0.5)
    } else {
      // Hexagonal cyan-emerald barrier with '+' emblem
      ctx.fillStyle = SPACE_COLORS.powerShield
      ctx.strokeStyle = SPACE_COLORS.powerShieldRim
      ctx.lineWidth = 1.8
      ctx.beginPath()
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2
        const px = Math.cos(a) * 11
        const py = Math.sin(a) * 11
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.strokeStyle = SPACE_COLORS.powerShieldInk
      ctx.lineWidth = 2.4
      ctx.beginPath()
      ctx.moveTo(-4.5, 0)
      ctx.lineTo(4.5, 0)
      ctx.moveTo(0, -4.5)
      ctx.lineTo(0, 4.5)
      ctx.stroke()
    }
    ctx.restore()
  }

  // Friendly Player Beams (Tall golden-cream lance + luminous wake trail)
  for (const b of state.bullets) {
    ctx.save()
    ctx.translate(b.x, b.y)
    const angle = Math.atan2(b.vx, -b.vy)
    ctx.rotate(angle)
    // Luminous wake trail behind projectile
    const trailLen = reduced ? 7 : 15
    const trailGrad = ctx.createLinearGradient(0, PLAYER_BULLET_H / 2 - 2, 0, PLAYER_BULLET_H / 2 + trailLen)
    trailGrad.addColorStop(0, SPACE_COLORS.beamTrail)
    trailGrad.addColorStop(1, 'rgba(255, 214, 102, 0)')
    ctx.fillStyle = trailGrad
    ctx.beginPath()
    ctx.moveTo(-PLAYER_BULLET_W * 0.52, PLAYER_BULLET_H / 2 - 2)
    ctx.lineTo(PLAYER_BULLET_W * 0.52, PLAYER_BULLET_H / 2 - 2)
    ctx.lineTo(0, PLAYER_BULLET_H / 2 + trailLen)
    ctx.closePath()
    ctx.fill()
    // Outer golden lance
    ctx.fillStyle = SPACE_COLORS.playerBeam
    roundRectPath(ctx, -PLAYER_BULLET_W / 2, -PLAYER_BULLET_H / 2, PLAYER_BULLET_W, PLAYER_BULLET_H, 2.2)
    ctx.fill()
    // Bright ivory core
    ctx.fillStyle = SPACE_COLORS.playerBeamCore
    roundRectPath(ctx, -1.2, -PLAYER_BULLET_H / 2 + 1.5, 2.4, PLAYER_BULLET_H - 3, 1.2)
    ctx.fill()
    ctx.restore()
  }

  // Enemy Shots (High-contrast Crimson/Amber Diamond-Ring + Crisp White Core)
  for (const b of state.enemyBullets) {
    ctx.save()
    ctx.translate(b.x, b.y)
    // Outer warning ring
    ctx.strokeStyle = SPACE_COLORS.enemyShotRing
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.arc(0, 0, ENEMY_BULLET_R + 1.6, 0, Math.PI * 2)
    ctx.stroke()
    // Rotating crimson diamond
    ctx.rotate(reduced ? 0 : b.spin)
    ctx.fillStyle = SPACE_COLORS.enemyShotOuter
    ctx.beginPath()
    ctx.moveTo(0, -ENEMY_BULLET_R - 0.8)
    ctx.lineTo(ENEMY_BULLET_R + 0.8, 0)
    ctx.lineTo(0, ENEMY_BULLET_R + 0.8)
    ctx.lineTo(-ENEMY_BULLET_R - 0.8, 0)
    ctx.closePath()
    ctx.fill()
    // Pure white core diamond
    ctx.fillStyle = SPACE_COLORS.enemyShotCore
    ctx.beginPath()
    ctx.moveTo(0, -2.8)
    ctx.lineTo(2.8, 0)
    ctx.lineTo(0, 2.8)
    ctx.lineTo(-2.8, 0)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  // Crisp Core Flash + Solid Expanding Shockwave Rings + Multi-Layer Spark/Ember Shards
  if (!reduced) {
    for (const r of fx.rings) {
      ctx.save()
      // Bright initial core flash on impact
      if (r.life > 0.55) {
        const coreT = (r.life - 0.55) / 0.45
        ctx.globalAlpha = coreT * 0.92
        ctx.fillStyle = SPACE_COLORS.sparkCore
        ctx.beginPath()
        ctx.arc(r.x, r.y, Math.max(2, r.maxR * 0.42 * coreT), 0, Math.PI * 2)
        ctx.fill()
      }
      // Crisp solid outer ring
      ctx.globalAlpha = Math.max(0, r.life * 0.9)
      ctx.strokeStyle = r.color
      ctx.lineWidth = 2.4 * r.life + 0.6
      ctx.beginPath()
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }

    // Multi-layer spark streaks & colored ember shards
    for (const p of fx.particles) {
      ctx.save()
      ctx.globalAlpha = Math.max(0, p.life)
      if (p.kind === 'spark') {
        const tail = 2.4 + p.life * 2.2
        ctx.strokeStyle = p.color
        ctx.lineWidth = Math.max(1.2, p.size * 0.85)
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(p.x - p.vx * tail, p.y - p.vy * tail)
        ctx.lineTo(p.x, p.y)
        ctx.stroke()
        ctx.fillStyle = SPACE_COLORS.sparkCore
        ctx.beginPath()
        ctx.arc(p.x, p.y, Math.max(0.9, p.size * 0.52 * p.life), 0, Math.PI * 2)
        ctx.fill()
      } else {
        const rad = Math.max(1, p.size * p.life)
        ctx.fillStyle = p.color
        ctx.beginPath()
        ctx.moveTo(p.x, p.y - rad)
        ctx.lineTo(p.x + rad, p.y)
        ctx.lineTo(p.x, p.y + rad)
        ctx.lineTo(p.x - rad, p.y)
        ctx.closePath()
        ctx.fill()
      }
      ctx.restore()
    }
  }

  // Player Starfighter
  drawPlayerStarfighter(ctx, state, fx.tick, reduced)

  // Clamped In-Canvas Score Popups (crisp outline, short rise, clean fade, hard count cap)
  if (!reduced) {
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    for (const pop of fx.popups) {
      const clamped = clampPopupPosition(pop.x, pop.y)
      const ratio = pop.maxLife > 0 ? clamp(pop.life / pop.maxLife, 0, 1) : clamp(pop.life, 0, 1)
      ctx.globalAlpha = ratio > 0.45 ? 1 : ratio / 0.45
      ctx.font = pop.accent
        ? '800 14px system-ui, -apple-system, sans-serif'
        : '800 12.5px system-ui, -apple-system, sans-serif'
      ctx.lineWidth = 4.5
      ctx.strokeStyle = SPACE_COLORS.popupStroke
      ctx.strokeText(pop.text, clamped.x, clamped.y)
      ctx.fillStyle = pop.accent ? SPACE_COLORS.popupBonus : SPACE_COLORS.popupText
      ctx.fillText(pop.text, clamped.x, clamped.y)
    }
    ctx.restore()
  }

  ctx.restore()
}
