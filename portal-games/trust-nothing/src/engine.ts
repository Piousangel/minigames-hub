import { medalScore } from './i18n'
import { FLOOR_Y, STAGES, WORLD_H, WORLD_W } from './stages'
import type {
  CalloutKey,
  ChallengeMode,
  GameProgress,
  GameState,
  InputState,
  MedalTier,
  Particle,
  Platform,
  Rect,
  RoastPopup,
  SoundEvent,
} from './types'

export const FIXED_DT = 1 / 60
export const PLAYER_BASE_SIZE = 28
export const GRAVITY = 1580
export const FALL_GRAVITY_MULT = 1.35
export const APEX_VY_THRESHOLD = 95
export const APEX_GRAVITY_MULT = 0.72
export const APEX_AIR_BOOST = 1.08
export const CORNER_NUDGE_PX = 7
export const WALL_SLIDE_MAX_VY = 220
export const MOVE_SPEED = 295
export const ICE_SPEED = 375
export const STICKY_SPEED = 148
export const JUMP_VY = -595
export const STICKY_JUMP_VY = -515
export const SPRING_VY = -870
export const WALL_JUMP_VX = 285
export const WALL_JUMP_VY = -555
export const RESPAWN_DELAY = 0.32
export const RESPAWN_MIN_LOCK = 0.08
export const HITSTOP_DURATION = 0.03
export const CLEAR_DELAY = 0.42

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

export function createEmptyProgress(): GameProgress {
  return {
    clearedStages: [],
    totalDeaths: 0,
    deathsByStage: {},
    bestTimeByStage: {},
    medalByStage: {},
    bestRunMs: null,
    bestRunDeaths: null,
    zeroTrustUnlocked: false,
    zeroTrustBestStreak: 0,
    zeroTrustBestRunMs: null,
  }
}

export function createStageState(
  stageIndex: number,
  progress: GameProgress = createEmptyProgress(),
  lastDeath: GameState['lastDeath'] = null,
  elapsedRunMs = 0,
  carryRoasts: RoastPopup[] = [],
  carryParticles: Particle[] = [],
  isRespawn = false,
  mode: ChallengeMode = 'normal',
  stageAttemptDeaths = 0,
  zeroTrustStreak = 0,
): GameState {
  const safeIndex = Math.max(0, Math.min(STAGES.length - 1, stageIndex))
  const stage = STAGES[safeIndex]

  return {
    stageIndex: safeIndex,
    stage,
    mode,
    player: {
      x: stage.spawn.x,
      y: stage.spawn.y,
      w: PLAYER_BASE_SIZE,
      h: PLAYER_BASE_SIZE,
      vx: 0,
      vy: 0,
      onGround: false,
      onWall: 0,
      facing: 1,
      scale: 1,
      gravityDir: 1,
      invertControls: false,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      surprisedTimer: 0,
      squashX: isRespawn ? 1.26 : 1,
      squashY: isRespawn ? 0.76 : 1,
      alive: true,
    },
    platforms: stage.platforms.map((p) => ({
      ...p,
      ox: p.x,
      oy: p.y,
      triggered: false,
      gone: false,
      vy: 0,
      alpha: p.kind === 'invisible' ? 0 : 1,
    })),
    hazards: stage.hazards.map((h) => ({
      ...h,
      ox: h.x,
      oy: h.y,
      landed: false,
    })),
    collectibles: (stage.collectibles ?? []).map((c) => ({
      ...c,
      ox: c.x,
      oy: c.y,
      collected: false,
    })),
    switches: (stage.switches ?? []).map((s) => ({ ...s, pressed: false })),
    door: {
      ...stage.door,
      ox: stage.door.x,
      oy: stage.door.y,
      legPhase: 0,
      runTriggered: false,
      bonkCount: 0,
      smashed: false,
    },
    shadow: stage.mirrorShadow
      ? {
          active: true,
          x: stage.mirrorShadow.x,
          y: stage.mirrorShadow.y,
          ox: stage.mirrorShadow.x,
          oy: stage.mirrorShadow.y,
          w: PLAYER_BASE_SIZE,
          h: PLAYER_BASE_SIZE,
        }
      : null,
    particles: carryParticles,
    callouts: [],
    roastPopups: carryRoasts,
    deathGhost: null,
    elapsedStageSec: 0,
    elapsedRunMs,
    stageAttemptDeaths,
    zeroTrustStreak,
    respawnTimer: 0,
    respawnPopTimer: isRespawn ? 0.22 : 0,
    clearTimer: 0,
    hitstopTimer: 0,
    screenShake: 0,
    status: 'playing',
    stageFlags: {
      skipPressed: false,
      returnPhase: false,
      teleported: false,
      chaseTimer: 0,
      doorRevealedCrown: false,
      returnCollapseTriggered: false,
      decoyTriggered: false,
      shrinkSpawned: false,
      crownSpikeTriggered: false,
      thirdSpikeTriggered: false,
    },
    lastDeath,
    progress,
    pendingSounds: [],
  }
}

function pushSound(state: GameState, sound: SoundEvent): void {
  state.pendingSounds.push(sound)
}

function spawnCubeShards(state: GameState, cx: number, cy: number): void {
  // 18 crisp tumbling cube shards (obsidian body, cream trim, crimson scarf spark)
  const colors = [
    '#231917',
    '#231917',
    '#342420',
    '#231917',
    '#FFF8EB',
    '#D93829',
  ]
  const count = 18
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + ((i * 19) % 10) * 0.045
    const speed = 155 + ((i * 53) % 175)
    state.particles.push({
      x: cx + Math.cos(angle) * 4,
      y: cy + Math.sin(angle) * 4,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 140,
      size: 5 + (i % 4) * 2.2,
      color: colors[i % colors.length],
      life: 0.44 + (i % 4) * 0.08,
      maxLife: 0.68,
      shape: 'shard',
      rot: i * 0.7,
      vrot: (i % 2 === 0 ? 1 : -1) * (8 + (i % 5) * 3.5),
      gravity: 780,
    })
  }
  state.particles.push({
    x: cx,
    y: cy,
    vx: 0,
    vy: 0,
    size: 16,
    color: '#FFF8EB',
    life: 0.22,
    maxLife: 0.22,
    shape: 'ring',
    gravity: 0,
  })
}

function spawnDustPuff(
  state: GameState,
  cx: number,
  cy: number,
  count: number,
  spreadVx = 95,
  color = '#EAD09F',
): void {
  for (let i = 0; i < count; i++) {
    const side = count === 1 ? 0 : (i / (count - 1)) * 2 - 1
    state.particles.push({
      x: cx + side * 6,
      y: cy - 2,
      vx: side * spreadVx * (0.55 + ((i * 29) % 10) * 0.07),
      vy: -28 - ((i * 17) % 42),
      size: 4.5 + (i % 3) * 2.2,
      color,
      life: 0.24 + (i % 3) * 0.06,
      maxLife: 0.36,
      shape: 'dust',
      gravity: -35,
    })
  }
}

function spawnSlamExplosion(state: GameState, cx: number, cy: number, width: number): void {
  for (let i = 0; i < 14; i++) {
    const t = (i / 13) * 2 - 1
    state.particles.push({
      x: cx + t * (width * 0.45),
      y: cy - 3,
      vx: t * (160 + (i % 3) * 45),
      vy: -65 - (i % 4) * 28,
      size: 7 + (i % 3) * 3.5,
      color: i % 3 === 0 ? '#D48A5A' : '#F3DFB4',
      life: 0.38 + (i % 3) * 0.08,
      maxLife: 0.54,
      shape: 'dust',
      gravity: 160,
    })
  }
  state.particles.push({
    x: cx,
    y: cy - 8,
    vx: 0,
    vy: 0,
    size: 28,
    color: '#F2B705',
    life: 0.24,
    maxLife: 0.24,
    shape: 'ring',
    gravity: 0,
  })
}

function spawnBurst(
  state: GameState,
  cx: number,
  cy: number,
  color: string,
  count: number,
  speed = 240,
): void {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (i % 3) * 0.17
    const mag = speed * (0.45 + ((i * 37) % 100) / 160)
    state.particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(angle) * mag,
      vy: Math.sin(angle) * mag - 70,
      size: 4 + (i % 4) * 2,
      color,
      life: 0.35 + (i % 3) * 0.08,
      maxLife: 0.45,
      shape: 'spark',
      rot: angle,
      vrot: 6,
      gravity: 520,
    })
  }
}

function addCallout(
  state: GameState,
  key: CalloutKey,
  x: number,
  y: number,
  color = '#D93829',
): void {
  state.callouts.push({ key, x, y, life: 1.05, maxLife: 1.05, color })
}

export function killPlayer(state: GameState, reasonKey: string): void {
  if (!state.player.alive || state.status !== 'playing') return
  const p = state.player
  p.alive = false
  state.status = 'respawning'
  state.respawnTimer = RESPAWN_DELAY
  state.hitstopTimer = HITSTOP_DURATION
  state.screenShake = 11

  const stageId = state.stage.id
  state.progress.totalDeaths += 1
  state.progress.deathsByStage[stageId] = (state.progress.deathsByStage[stageId] ?? 0) + 1
  state.stageAttemptDeaths += 1
  if (state.mode === 'zero-trust') {
    state.zeroTrustStreak = 0
  }
  state.lastDeath = {
    stageId,
    reasonKey,
    deathsTotal: state.progress.totalDeaths,
  }

  const cx = p.x + p.w / 2
  const inPit = p.y > WORLD_H - 12
  const cy = inPit ? WORLD_H - 18 : p.y + p.h / 2

  state.deathGhost = {
    x: p.x,
    y: inPit ? WORLD_H - p.h - 4 : p.y,
    w: p.w,
    h: p.h,
    facing: p.facing,
    timer: 0.085,
  }

  spawnCubeShards(state, cx, cy)
  if (inPit) {
    for (const pt of state.particles) {
      if (pt.shape === 'shard') {
        pt.vy -= 260
      }
    }
  }

  const roastX = Math.max(125, Math.min(WORLD_W - 180, cx))
  const roastY = Math.max(125, Math.min(FLOOR_Y - 64, cy - 36))
  state.roastPopups = [
    {
      reasonKey,
      x: roastX,
      y: roastY,
      life: 1.25,
      maxLife: 1.25,
    },
  ]

  if (reasonKey === 'fake-banner') {
    pushSound(state, 'fake-victory')
  }
  pushSound(state, 'death')
}

export function evaluateStageMedal(
  elapsedStageSec: number,
  attemptDeaths: number,
  parTimeSec: number,
  parDeaths: number,
): MedalTier {
  if (attemptDeaths <= parDeaths && elapsedStageSec <= parTimeSec) {
    return 'gold'
  }
  if (attemptDeaths <= parDeaths + 1 || elapsedStageSec <= parTimeSec * 1.65) {
    return 'silver'
  }
  return 'bronze'
}

function completeStage(state: GameState, isFinalVictory = false): void {
  if (state.status !== 'playing') return
  const stageId = state.stage.id
  if (!state.progress.clearedStages.includes(stageId)) {
    state.progress.clearedStages.push(stageId)
    state.progress.clearedStages.sort((a, b) => a - b)
  }

  const stageMs = Math.max(1, Math.round(state.elapsedStageSec * 1000))
  const prevBest = state.progress.bestTimeByStage[stageId]
  if (prevBest === undefined || stageMs < prevBest) {
    state.progress.bestTimeByStage[stageId] = stageMs
  }

  const earned = evaluateStageMedal(
    state.elapsedStageSec,
    state.stageAttemptDeaths,
    state.stage.parTimeSec,
    state.stage.parDeaths,
  )
  const prevMedal = state.progress.medalByStage[stageId] ?? 'none'
  if (medalScore(earned) > medalScore(prevMedal)) {
    state.progress.medalByStage[stageId] = earned
  }

  if (state.progress.clearedStages.length >= STAGES.length) {
    state.progress.zeroTrustUnlocked = true
  }

  if (state.mode === 'zero-trust') {
    state.zeroTrustStreak += 1
    if (state.zeroTrustStreak > state.progress.zeroTrustBestStreak) {
      state.progress.zeroTrustBestStreak = state.zeroTrustStreak
    }
  }

  spawnBurst(
    state,
    state.player.x + state.player.w / 2,
    state.player.y + state.player.h / 2,
    '#F2B705',
    18,
    260,
  )

  if (isFinalVictory || state.stageIndex >= STAGES.length - 1) {
    const runMs = Math.max(1, Math.round(state.elapsedRunMs))
    if (state.progress.bestRunMs === null || runMs < state.progress.bestRunMs) {
      state.progress.bestRunMs = runMs
    }
    if (
      state.progress.bestRunDeaths === null ||
      state.progress.totalDeaths < state.progress.bestRunDeaths
    ) {
      state.progress.bestRunDeaths = state.progress.totalDeaths
    }
    if (
      state.mode === 'zero-trust' &&
      (state.progress.zeroTrustBestRunMs === null || runMs < state.progress.zeroTrustBestRunMs)
    ) {
      state.progress.zeroTrustBestRunMs = runMs
    }
    state.status = 'victory'
    pushSound(state, 'victory')
  } else {
    state.status = 'stage-clear'
    state.clearTimer = CLEAR_DELAY
    pushSound(state, 'clear')
  }
}

export function resetCurrentStage(state: GameState): GameState {
  const carryRoasts = state.roastPopups.filter((r) => r.life > 0.05)
  const carryParticles = state.particles.filter(
    (pt) => pt.shape === 'shard' && pt.life > 0.05,
  )
  const next = createStageState(
    state.stageIndex,
    state.progress,
    state.lastDeath,
    state.elapsedRunMs,
    carryRoasts,
    carryParticles,
    true,
    state.mode,
    state.stageAttemptDeaths,
    state.zeroTrustStreak,
  )
  if ((state.progress.deathsByStage[state.stage.id] ?? 0) === 3 && state.status === 'playing') {
    addCallout(next, 'calloutRetryBanter', next.player.x + 56, next.player.y - 22, '#F2B705')
  }
  return next
}

function getSolidRects(state: GameState): Array<{ rect: Rect; platform?: Platform }> {
  const solids: Array<{ rect: Rect; platform?: Platform }> = []
  for (const p of state.platforms) {
    if (p.gone) continue
    solids.push({ rect: p, platform: p })
  }
  for (const h of state.hazards) {
    if (h.solidWhenLanded && h.landed) {
      solids.push({ rect: h })
    }
  }
  return solids
}

function rectHitsAny(candidate: Rect, solids: Array<{ rect: Rect }>, ignore?: Rect): boolean {
  for (const s of solids) {
    if (ignore && s.rect === ignore) continue
    if (rectsOverlap(candidate, s.rect)) return true
  }
  return false
}

export function stepGame(state: GameState, input: InputState, dt = FIXED_DT): GameState {
  state.pendingSounds = []
  state.screenShake = Math.max(0, state.screenShake - dt * 40)
  state.respawnPopTimer = Math.max(0, state.respawnPopTimer - dt)
  if (state.deathGhost) {
    state.deathGhost.timer -= dt
    if (state.deathGhost.timer <= 0) state.deathGhost = null
  }

  // Update particles, callouts, and roast popups regardless of status
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i]
    pt.x += pt.vx * dt
    pt.y += pt.vy * dt
    pt.vy += (pt.gravity ?? 520) * dt
    if (pt.rot !== undefined && pt.vrot !== undefined) {
      pt.rot += pt.vrot * dt
    }
    if (pt.shape === 'ring') {
      pt.size += 220 * dt
    }
    pt.life -= dt
    if (pt.life <= 0) state.particles.splice(i, 1)
  }
  for (let i = state.callouts.length - 1; i >= 0; i--) {
    const co = state.callouts[i]
    co.y -= 28 * dt
    co.life -= dt
    if (co.life <= 0) state.callouts.splice(i, 1)
  }
  for (let i = state.roastPopups.length - 1; i >= 0; i--) {
    const rp = state.roastPopups[i]
    rp.y -= 20 * dt
    rp.life -= dt
    if (rp.life <= 0) state.roastPopups.splice(i, 1)
  }

  if (state.status === 'respawning') {
    state.respawnTimer -= dt
    // 0ms skip-respawn on any fresh directional/jump press after brief 80ms visual beat
    if (
      state.respawnTimer <= 0 ||
      (input.skipRespawn && state.respawnTimer <= RESPAWN_DELAY - RESPAWN_MIN_LOCK)
    ) {
      return resetCurrentStage(state)
    }
    return state
  }

  if (state.status === 'stage-clear') {
    state.clearTimer -= dt
    if (state.clearTimer <= 0) {
      return createStageState(
        state.stageIndex + 1,
        state.progress,
        state.lastDeath,
        state.elapsedRunMs,
        [],
        [],
        false,
        state.mode,
        0,
        state.zeroTrustStreak,
      )
    }
    return state
  }

  if (state.status === 'victory') {
    return state
  }

  state.elapsedStageSec += dt
  state.elapsedRunMs += dt * 1000

  const p = state.player
  p.surprisedTimer = Math.max(0, p.surprisedTimer - dt)
  p.squashX += (1 - p.squashX) * Math.min(1, dt * 15)
  p.squashY += (1 - p.squashY) * Math.min(1, dt * 15)

  // Determine surface under player
  let standingKind: Platform['kind'] | null = null
  let standingPlatform: Platform | null = null
  if (p.onGround) {
    const probeY = p.gravityDir === 1 ? p.y + p.h + 2 : p.y - 3
    const probe: Rect = { x: p.x + 2, y: probeY, w: p.w - 4, h: 3 }
    for (const pl of state.platforms) {
      if (!pl.gone && rectsOverlap(probe, pl)) {
        standingKind = pl.kind
        standingPlatform = pl
        break
      }
    }
  }

  // Controls (possibly inverted on Stage 5!)
  const prevFacing = p.facing
  const rawMove = (input.right ? 1 : 0) - (input.left ? 1 : 0)
  const moveDir = p.invertControls ? -rawMove : rawMove
  if (moveDir !== 0) {
    p.facing = moveDir > 0 ? 1 : -1
    if (p.onGround && prevFacing !== p.facing && Math.abs(p.vx) > 65) {
      const footY = p.gravityDir === 1 ? p.y + p.h : p.y
      spawnDustPuff(state, p.x + p.w / 2, footY, 4, 70, '#E8CA94')
    }
  }

  // Horizontal acceleration / friction with subtle Celeste jump-apex air boost
  const nearApex = !p.onGround && Math.abs(p.vy) < APEX_VY_THRESHOLD
  if (standingKind === 'ice') {
    const accel = 540
    if (moveDir !== 0) {
      p.vx += moveDir * accel * dt
      p.vx = Math.max(-ICE_SPEED, Math.min(ICE_SPEED, p.vx))
    } else {
      p.vx *= Math.pow(0.85, dt * 60)
      if (Math.abs(p.vx) < 6) p.vx = 0
    }
  } else if (standingKind === 'sticky') {
    p.vx = moveDir * STICKY_SPEED
  } else {
    const targetVx = moveDir * MOVE_SPEED * (nearApex ? APEX_AIR_BOOST : 1)
    const lerp = p.onGround ? 0.48 : nearApex ? 0.34 : 0.29
    p.vx += (targetVx - p.vx) * Math.min(1, lerp * dt * 60)
    if (Math.abs(p.vx) < 4 && moveDir === 0) p.vx = 0
  }

  // Coyote (90ms) & Jump buffer (100ms)
  if (p.onGround) {
    p.coyoteTimer = 0.09
  } else {
    p.coyoteTimer = Math.max(0, p.coyoteTimer - dt)
  }
  if (input.jumpPressed) {
    p.jumpBufferTimer = 0.1
  } else {
    p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt)
  }

  // Execute Jump (or Gravity Flip on Stage 11, or Wall Jump on Stage 19!)
  if (p.jumpBufferTimer > 0) {
    const footY = p.gravityDir === 1 ? p.y + p.h : p.y
    if (state.stage.mechanic === 'gravity-flip' && p.coyoteTimer > 0) {
      p.gravityDir = p.gravityDir === 1 ? -1 : 1
      p.vy = p.gravityDir * 140
      p.onGround = false
      p.coyoteTimer = 0
      p.jumpBufferTimer = 0
      p.squashX = 0.76
      p.squashY = 1.26
      spawnDustPuff(state, p.x + p.w / 2, footY, 5, 90)
      pushSound(state, 'jump')
    } else if (p.coyoteTimer > 0) {
      const jumpPower = standingKind === 'sticky' ? STICKY_JUMP_VY : JUMP_VY
      p.vy = jumpPower * p.gravityDir
      p.onGround = false
      p.coyoteTimer = 0
      p.jumpBufferTimer = 0
      p.squashX = 0.76
      p.squashY = 1.26
      spawnDustPuff(state, p.x + p.w / 2, footY, 5, 95)
      pushSound(state, 'jump')
    } else if (p.onWall !== 0) {
      p.vx = -p.onWall * WALL_JUMP_VX
      p.vy = WALL_JUMP_VY * p.gravityDir
      p.facing = p.onWall === 1 ? -1 : 1
      p.jumpBufferTimer = 0
      p.squashX = 0.74
      p.squashY = 1.28
      spawnDustPuff(
        state,
        p.onWall === 1 ? p.x + p.w : p.x,
        p.y + p.h / 2,
        5,
        70,
      )
      pushSound(state, 'jump')
    }
  }

  // Variable jump height cut when releasing jump early (preserve spring launches & gravity flip!)
  if (
    !input.jump &&
    state.stage.mechanic !== 'gravity-flip' &&
    state.stage.mechanic !== 'bounce-trap'
  ) {
    if (p.gravityDir === 1 && p.vy < -210) {
      p.vy *= 0.74
    } else if (p.gravityDir === -1 && p.vy > 210) {
      p.vy *= 0.74
    }
  }

  // Asymmetric Celeste-style gravity: crisp 1.35x fall gravity + soft apex hang-time relief
  const isFalling = p.vy * p.gravityDir > 0
  let gravMult = 1
  if (isFalling) {
    gravMult = FALL_GRAVITY_MULT
  } else if (nearApex && input.jump && state.stage.mechanic !== 'gravity-flip') {
    gravMult = APEX_GRAVITY_MULT
  }
  p.vy += GRAVITY * gravMult * p.gravityDir * dt
  p.vy = Math.max(-940, Math.min(940, p.vy))

  // Update dynamic platforms BEFORE resolving player collisions
  updatePlatforms(state, standingPlatform, dt)

  const solids = getSolidRects(state)

  // Move X & resolve horizontal collisions
  p.x += p.vx * dt
  p.onWall = 0
  for (const s of solids) {
    if (rectsOverlap(p, s.rect)) {
      if (p.vx > 0) {
        p.x = s.rect.x - p.w
        p.vx = 0
        p.onWall = 1
      } else if (p.vx < 0) {
        p.x = s.rect.x + s.rect.w
        p.vx = 0
        p.onWall = -1
      } else {
        // Pushed by closing wall
        if (s.platform?.kind === 'closing-left') {
          p.x = s.rect.x + s.rect.w
          p.onWall = -1
        } else if (s.platform?.kind === 'closing-right') {
          p.x = s.rect.x - p.w
          p.onWall = 1
        }
      }
    }
  }

  // Detect wall proximity for wall-sliding & responsive wall-jumping
  if (!p.onGround && p.onWall === 0) {
    const leftProbe: Rect = { x: p.x - 3, y: p.y + 4, w: 3, h: p.h - 8 }
    const rightProbe: Rect = { x: p.x + p.w, y: p.y + 4, w: 3, h: p.h - 8 }
    for (const s of solids) {
      if (rectsOverlap(leftProbe, s.rect)) {
        p.onWall = -1
        break
      }
      if (rectsOverlap(rightProbe, s.rect)) {
        p.onWall = 1
        break
      }
    }
  }

  // Controlled wall-slide friction (clamps fall speed & puffs subtle dust)
  if (!p.onGround && p.onWall !== 0 && p.vy * p.gravityDir > WALL_SLIDE_MAX_VY) {
    p.vy = WALL_SLIDE_MAX_VY * p.gravityDir
    if (Math.floor(state.elapsedStageSec * 15) !== Math.floor((state.elapsedStageSec - dt) * 15)) {
      spawnDustPuff(
        state,
        p.onWall === 1 ? p.x + p.w : p.x,
        p.y + p.h * 0.4,
        1,
        25,
        '#EAD09F',
      )
    }
  }

  // Clamp horizontal bounds (except Stage 9 secret left exit!)
  if (state.door.secretLeftExit && p.x <= 16) {
    completeStage(state)
    return state
  }
  if (p.x < 0) {
    p.x = 0
    p.vx = 0
  } else if (p.x + p.w > WORLD_W) {
    p.x = WORLD_W - p.w
    p.vx = 0
  }

  // Move Y & resolve vertical collisions (with Celeste ceiling corner-nudge auto-correction!)
  const wasOnGround = p.onGround
  const preLandVy = Math.abs(p.vy)
  p.y += p.vy * dt
  p.onGround = false
  let landedPlatform: Platform | undefined

  for (const s of solids) {
    if (rectsOverlap(p, s.rect)) {
      if (p.vy > 0) {
        if (p.gravityDir === -1) {
          // Moving upward in inverted gravity -> corner nudge
          const leftOverlap = p.x + p.w - s.rect.x
          const rightOverlap = s.rect.x + s.rect.w - p.x
          if (leftOverlap > 0 && leftOverlap <= CORNER_NUDGE_PX) {
            const candidate = { ...p, x: s.rect.x - p.w }
            if (candidate.x >= 0 && !rectHitsAny(candidate, solids, s.rect)) {
              p.x = candidate.x
              continue
            }
          } else if (rightOverlap > 0 && rightOverlap <= CORNER_NUDGE_PX) {
            const candidate = { ...p, x: s.rect.x + s.rect.w }
            if (candidate.x + p.w <= WORLD_W && !rectHitsAny(candidate, solids, s.rect)) {
              p.x = candidate.x
              continue
            }
          }
        }
        p.y = s.rect.y - p.h
        p.vy = 0
        if (p.gravityDir === 1) {
          p.onGround = true
          landedPlatform = s.platform
        }
      } else if (p.vy < 0) {
        if (p.gravityDir === 1) {
          // Moving upward in normal gravity -> Celeste ceiling corner nudge
          const leftOverlap = p.x + p.w - s.rect.x
          const rightOverlap = s.rect.x + s.rect.w - p.x
          if (leftOverlap > 0 && leftOverlap <= CORNER_NUDGE_PX) {
            const candidate = { ...p, x: s.rect.x - p.w }
            if (candidate.x >= 0 && !rectHitsAny(candidate, solids, s.rect)) {
              p.x = candidate.x
              continue
            }
          } else if (rightOverlap > 0 && rightOverlap <= CORNER_NUDGE_PX) {
            const candidate = { ...p, x: s.rect.x + s.rect.w }
            if (candidate.x + p.w <= WORLD_W && !rectHitsAny(candidate, solids, s.rect)) {
              p.x = candidate.x
              continue
            }
          }
        }
        p.y = s.rect.y + s.rect.h
        p.vy = 0
        if (p.gravityDir === -1) {
          p.onGround = true
          landedPlatform = s.platform
        }
      }
    }
  }

  if (p.onGround && !wasOnGround) {
    p.squashX = 1.3
    p.squashY = 0.72
    if (preLandVy > 150) {
      const footY = p.gravityDir === 1 ? p.y + p.h : p.y
      spawnDustPuff(state, p.x + p.w / 2, footY, 6, 115)
      pushSound(state, 'land')
    }
  }

  // Spring platform bounce (Stage 18)
  if (landedPlatform && landedPlatform.kind === 'spring') {
    p.vy = SPRING_VY
    p.onGround = false
    p.surprisedTimer = 0.65
    p.squashX = 0.66
    p.squashY = 1.38
    landedPlatform.triggered = true
    spawnDustPuff(state, p.x + p.w / 2, landedPlatform.y, 7, 130, '#FFE066')
    pushSound(state, 'spring')
  }

  // Closing walls crush check (Stage 19)
  if (state.stage.mechanic === 'closing-walls') {
    const wl = state.platforms.find((pl) => pl.kind === 'closing-left')
    const wr = state.platforms.find((pl) => pl.kind === 'closing-right')
    if (wl && wr && wr.x - (wl.x + wl.w) < p.w - 2 && p.y + p.h > wl.y + 4) {
      killPlayer(state, 'crush')
      return state
    }
  }

  // Pit fall death
  if (p.y > WORLD_H + 30 || p.y + p.h < -80) {
    const reason = state.stage.mechanic === 'moving-goalpost' ? 'chase' : 'pit'
    killPlayer(state, reason)
    return state
  }

  // Update stage-specific betrayals, hazards, switches, shadow, collectibles, door
  updateStageMechanics(state, dt)

  return state
}

function updatePlatforms(
  state: GameState,
  standingPlatform: Platform | null,
  dt: number,
): void {
  const p = state.player
  const trapMult = state.mode === 'zero-trust' ? 1.2 : 1

  for (const pl of state.platforms) {
    if (pl.kind === 'collapse') {
      if (pl.triggerX !== undefined && !pl.triggered && p.x + p.w > pl.triggerX) {
        pl.triggered = true
        p.surprisedTimer = 0.65
        state.screenShake = Math.max(state.screenShake, 4.5)
        spawnDustPuff(state, pl.x + pl.w / 2, pl.y + 4, 8, 120, '#D48A5A')
        pushSound(state, 'trap')
      }
      if (pl.triggered && !pl.gone) {
        pl.vy = (pl.vy ?? 0) + 1520 * trapMult * dt
        pl.y += pl.vy * dt
        if (pl.y > WORLD_H + 80) {
          pl.gone = true
        }
      }
    } else if (pl.kind === 'vanish') {
      if (standingPlatform && standingPlatform.id === pl.id && !pl.triggered) {
        pl.triggered = true
        p.surprisedTimer = 0.45
        spawnDustPuff(state, pl.x + pl.w / 2, pl.y + 4, 5, 85, '#E3C58D')
        pushSound(state, 'trap')
        if (pl.id === 'v3') {
          const v4 = state.platforms.find((x) => x.id === 'v4')
          if (v4 && v4.slideToX !== undefined) {
            v4.triggered = false
            v4.slideSpeed = Math.abs(v4.slideSpeed ?? 190)
          }
        }
      }
      if (pl.id === 'v4' && pl.slideToX !== undefined) {
        const v3 = state.platforms.find((x) => x.id === 'v3')
        if (v3?.triggered && pl.x > pl.slideToX) {
          const dx = Math.min(pl.x - pl.slideToX, (pl.slideSpeed ?? 190) * trapMult * dt)
          pl.x -= dx
          if (standingPlatform?.id === pl.id) {
            p.x -= dx
          }
        }
      }
      if (pl.triggered && !pl.gone) {
        pl.timer = (pl.timer ?? 0.4) - dt * trapMult
        if (pl.timer <= 0) {
          pl.gone = true
        }
      }
    } else if (pl.kind === 'invisible') {
      const targetAlpha = p.onGround ? 0.04 : 0.92
      pl.alpha = (pl.alpha ?? 0) + (targetAlpha - (pl.alpha ?? 0)) * Math.min(1, dt * 12)
    } else if (pl.kind === 'closing-left') {
      const maxX = 365
      if (pl.x < maxX) {
        pl.x = Math.min(maxX, pl.x + 26 * trapMult * dt)
      }
    } else if (pl.kind === 'closing-right') {
      const minX = 485
      if (pl.x > minX) {
        pl.x = Math.max(minX, pl.x - 26 * trapMult * dt)
      }
    }
  }
}

function updateStageMechanics(state: GameState, dt: number): void {
  const p = state.player
  const mech = state.stage.mechanic
  const trapMult = state.mode === 'zero-trust' ? 1.2 : 1

  // Stage 2: Runaway Door + Return-Trip Collapsing Pit Double-Twist!
  if (mech === 'runaway-door') {
    if (!state.door.runTriggered && p.x + p.w > 610) {
      state.door.runTriggered = true
      state.door.hasLegs = true
      p.surprisedTimer = 0.75
      spawnDustPuff(state, state.door.x + state.door.w / 2, state.door.y + state.door.h, 7, 130)
      pushSound(state, 'trap')
    }
    if (state.door.runTriggered && !state.stageFlags.returnCollapseTriggered && p.x < 462) {
      const retTrap = state.platforms.find((pl) => pl.id === 'trap2-ret')
      if (retTrap && !retTrap.triggered) {
        state.stageFlags.returnCollapseTriggered = true
        retTrap.triggered = true
        p.surprisedTimer = 0.65
        state.screenShake = Math.max(state.screenShake, 5)
        spawnDustPuff(state, retTrap.x + retTrap.w / 2, retTrap.y + 4, 8, 120, '#D48A5A')
        pushSound(state, 'trap')
      }
    }
    if (state.door.runTriggered && state.door.targetX !== undefined) {
      if (state.door.x > state.door.targetX) {
        const prevPhase = Math.floor(state.door.legPhase / Math.PI)
        state.door.x = Math.max(
          state.door.targetX,
          state.door.x - (state.door.speed ?? 540) * trapMult * dt,
        )
        state.door.legPhase += dt * 26 * trapMult
        if (Math.floor(state.door.legPhase / Math.PI) !== prevPhase) {
          spawnDustPuff(state, state.door.x + state.door.w, state.door.y + state.door.h, 2, 55)
        }
      } else {
        state.door.hasLegs = false
      }
    }
  }

  // Stage 3: Ceiling Betrayal + Cardboard Decoy Spike Double-Twist
  if (mech === 'ceiling-betrayal') {
    const spike = state.hazards.find((h) => h.kind === 'spike-ceiling-drop')
    if (spike && !spike.triggered && !p.onGround && p.vy < -60) {
      spike.triggered = true
      p.surprisedTimer = 0.7
      state.screenShake = Math.max(state.screenShake, 5)
      pushSound(state, 'trap')
    }
    if (spike && spike.triggered) {
      spike.y = Math.min(388, spike.y + 1150 * trapMult * dt)
    }

    const decoy = state.hazards.find((h) => h.kind === 'decoy-spike')
    if (decoy && decoy.active && !state.stageFlags.decoyTriggered && p.x + p.w > decoy.x + 8) {
      state.stageFlags.decoyTriggered = true
      decoy.active = false
      decoy.triggered = true
      spawnDustPuff(state, decoy.x + decoy.w / 2, decoy.y + decoy.h, 6, 90, '#F3DFB4')
      addCallout(state, 'calloutFakeJump', decoy.x + decoy.w / 2, decoy.y - 24, '#F2B705')
      pushSound(state, 'switch')
    }
  }

  // Stage 4 & Stage 20: Fake Victory Banner(s)
  if (mech === 'fake-victory' || mech === 'final-troll') {
    for (const banner of state.hazards) {
      if (banner.kind !== 'fake-banner') continue
      const triggerX = banner.triggerX ?? (mech === 'fake-victory' ? 420 : 445)
      if (!banner.triggered && p.x + p.w > triggerX) {
        banner.triggered = true
        p.surprisedTimer = 0.75
        pushSound(state, 'fake-victory')
      }
      if (banner.triggered && !banner.landed) {
        banner.vy += 2600 * trapMult * dt
        banner.y += banner.vy * dt
        const landY = banner.landY ?? 348
        if (banner.y >= landY) {
          banner.y = landY
          banner.vy = 0
          banner.landed = true
          state.screenShake = 8.5
          spawnSlamExplosion(state, banner.x + banner.w / 2, banner.y + banner.h, banner.w)
          pushSound(state, 'slam')
        }
      }
    }
  }

  // Stage 7: Skip Button -> Anvil
  if (mech === 'skip-button') {
    const sw = state.switches[0]
    const anvil = state.hazards[0]
    if (sw && !sw.pressed && rectsOverlap(p, sw)) {
      sw.pressed = true
      state.stageFlags.skipPressed = true
      if (anvil) anvil.triggered = true
      p.surprisedTimer = 0.7
      addCallout(state, 'calloutSkip', sw.x + 20, sw.y - 24, '#D93829')
      pushSound(state, 'trap')
    }
    if (anvil && anvil.triggered && !anvil.landed) {
      anvil.vy += 2400 * trapMult * dt
      anvil.y += anvil.vy * dt
      const landY = anvil.landY ?? 348
      if (anvil.y >= landY) {
        anvil.y = landY
        anvil.vy = 0
        anvil.landed = true
        state.screenShake = 8
        spawnSlamExplosion(state, anvil.x + anvil.w / 2, anvil.y + anvil.h, anvil.w + 30)
        pushSound(state, 'slam')
      }
    }
  }

  // Stage 8: Delayed Spikes + Surprise 3rd Return Spike
  if (mech === 'delayed-spikes') {
    if (!state.stageFlags.returnPhase && p.x + p.w > 690) {
      state.stageFlags.returnPhase = true
      state.door.x = 70
      for (const h of state.hazards) {
        if (h.id === 'ds3') continue
        h.active = true
        h.triggered = true
        spawnDustPuff(state, h.x + h.w / 2, h.y + h.h, 5, 90)
      }
      p.surprisedTimer = 0.7
      state.screenShake = 4.5
      pushSound(state, 'trap')
    }
    if (state.stageFlags.returnPhase && !state.stageFlags.thirdSpikeTriggered && p.x < 285) {
      const ds3 = state.hazards.find((h) => h.id === 'ds3')
      if (ds3) {
        state.stageFlags.thirdSpikeTriggered = true
        ds3.active = true
        ds3.triggered = true
        p.surprisedTimer = 0.65
        state.screenShake = 4
        spawnDustPuff(state, ds3.x + ds3.w / 2, ds3.y + ds3.h, 6, 95)
        pushSound(state, 'trap')
      }
    }
  }

  // Stage 9: Backwards Exit (Fake Door Trap)
  if (mech === 'backwards-exit') {
    const trap = state.hazards[0]
    if (trap && !trap.triggered && p.x + p.w > 665) {
      trap.triggered = true
      trap.active = true
      state.door.visible = false
      p.surprisedTimer = 0.7
      state.screenShake = 5
      pushSound(state, 'trap')
    }
  }

  // Stage 10: Stop-To-Live Saw
  if (mech === 'stop-to-live') {
    const saw = state.hazards[0]
    if (saw) {
      const playerMoving = Math.abs(p.vx) > 15
      const targetY = playerMoving ? saw.oy : saw.oy + 46
      saw.y += (targetY - saw.y) * Math.min(1, dt * 14)
      saw.active = saw.y < saw.oy + 24

      const speed = (playerMoving ? 390 : 35) * trapMult
      const dir = saw.vx >= 0 ? 1 : -1
      saw.x += dir * speed * dt
      if (saw.minX !== undefined && saw.x <= saw.minX) {
        saw.x = saw.minX
        saw.vx = Math.abs(speed)
      } else if (saw.maxX !== undefined && saw.x >= saw.maxX) {
        saw.x = saw.maxX
        saw.vx = -Math.abs(speed)
      }
    }
  }

  // Stage 13: Just Hold Right (Teleport + Collapsing Chase + Pop-Up Spikes!)
  if (mech === 'moving-goalpost') {
    if (!state.stageFlags.teleported && p.x + p.w > 735) {
      state.stageFlags.teleported = true
      p.x = state.stage.spawn.x
      p.y = state.stage.spawn.y
      p.vx = 0
      p.vy = 0
      p.surprisedTimer = 0.85
      state.screenShake = 7.5
      spawnBurst(state, p.x + p.w / 2, p.y + p.h / 2, '#F2B705', 12, 180)
      addCallout(state, 'calloutAgain', p.x + 64, p.y - 24, '#D93829')
      for (const h of state.hazards) {
        h.active = true
        h.triggered = true
        spawnDustPuff(state, h.x + h.w / 2, h.y + h.h, 6, 95)
      }
      pushSound(state, 'trap')
    }
    if (state.stageFlags.teleported) {
      state.stageFlags.chaseTimer += dt * trapMult
      const tiles = state.platforms.filter((pl) => pl.kind === 'collapse')
      for (let i = 0; i < tiles.length; i++) {
        if (state.stageFlags.chaseTimer >= 0.72 + i * 0.28 && !tiles[i].triggered) {
          tiles[i].triggered = true
          spawnDustPuff(state, tiles[i].x + tiles[i].w / 2, tiles[i].y, 4, 80, '#D48A5A')
        }
      }
    }
  }

  // Stage 14: Mirror Shadow
  if (mech === 'mirror-shadow' && state.shadow) {
    state.shadow.x = Math.max(20, Math.min(WORLD_W - 48, WORLD_W - p.x - p.w))
    state.shadow.y = p.y
    const sw = state.switches[0]
    if (sw && !sw.pressed && rectsOverlap(state.shadow, sw)) {
      sw.pressed = true
      state.door.locked = false
      addCallout(state, 'calloutUnlock', state.door.x - 10, state.door.y - 18, '#2D8A4E')
      spawnBurst(state, state.door.x + state.door.w / 2, state.door.y + 30, '#F2B705', 10, 160)
      pushSound(state, 'switch')
    }
  }

  // Stage 20: Door runs away to reveal Golden Crown + sneaky Crown Spike!
  if (mech === 'final-troll') {
    if (!state.door.runTriggered && p.x + p.w > 645) {
      state.door.runTriggered = true
      state.door.hasLegs = true
      state.stageFlags.doorRevealedCrown = true
      p.surprisedTimer = 0.75
      addCallout(state, 'calloutCrown', 845, 336, '#F2B705')
      const crownSpike = state.hazards.find((h) => h.id === 'crown-spike')
      if (crownSpike && !state.stageFlags.crownSpikeTriggered) {
        state.stageFlags.crownSpikeTriggered = true
        crownSpike.active = true
        crownSpike.triggered = true
        spawnDustPuff(state, crownSpike.x + crownSpike.w / 2, crownSpike.y + crownSpike.h, 6, 95)
      }
      pushSound(state, 'trap')
    }
    if (state.door.runTriggered && state.door.targetX !== undefined) {
      if (state.door.x > state.door.targetX) {
        state.door.x = Math.max(
          state.door.targetX,
          state.door.x - (state.door.speed ?? 580) * trapMult * dt,
        )
        state.door.legPhase += dt * 28 * trapMult
      } else {
        state.door.hasLegs = false
      }
    }
  }

  // Update Collectibles
  for (const c of state.collectibles) {
    if (c.collected) continue
    if (c.kind === 'mushroom' && c.vx !== undefined) {
      c.x += c.vx * trapMult * dt
      if (c.minX !== undefined && c.x <= c.minX) {
        c.x = c.minX
        c.vx = Math.abs(c.vx)
      } else if (c.maxX !== undefined && c.x >= c.maxX) {
        c.x = c.maxX
        c.vx = -Math.abs(c.vx)
      }
    }
    if (c.kind === 'crown' && !state.stageFlags.doorRevealedCrown) {
      continue
    }
    if (rectsOverlap(p, c)) {
      c.collected = true
      if (c.kind === 'coin') {
        p.invertControls = true
        p.surprisedTimer = 0.8
        addCallout(state, 'calloutInverted', p.x, p.y - 24, '#D93829')
        spawnBurst(state, c.x + c.w / 2, c.y + c.h / 2, '#F2B705', 10, 180)
        pushSound(state, 'coin')
      } else if (c.kind === 'mushroom') {
        const oldH = p.h
        p.scale = 2
        p.w = PLAYER_BASE_SIZE * 2
        p.h = PLAYER_BASE_SIZE * 2
        p.y = Math.max(8, p.y - (p.h - oldH))
        p.x = Math.max(0, Math.min(WORLD_W - p.w, p.x))
        p.surprisedTimer = 0.8
        addCallout(state, 'calloutTooBig', Math.min(WORLD_W - 140, Math.max(120, p.x + p.w / 2)), p.y - 24, '#D93829')
        spawnBurst(state, c.x + c.w / 2, c.y + c.h / 2, '#D93829', 10, 180)
        pushSound(state, 'trap')
      } else if (c.kind === 'shrink') {
        const oldH = p.h
        p.scale = 1
        p.w = PLAYER_BASE_SIZE
        p.h = PLAYER_BASE_SIZE
        p.y += oldH - p.h
        p.squashX = 1.25
        p.squashY = 0.78
        addCallout(state, 'calloutShrink', p.x + p.w / 2, p.y - 24, '#38BDF8')
        spawnBurst(state, c.x + c.w / 2, c.y + c.h / 2, '#38BDF8', 12, 200)
        pushSound(state, 'shrink')
      } else if (c.kind === 'crown') {
        completeStage(state, true)
        return
      }
    }
  }

  // Hazard collision check (forgiving 4px hitbox inset; decoy spikes are harmless!)
  const hurtBox: Rect = {
    x: p.x + 4,
    y: p.y + 4,
    w: Math.max(4, p.w - 8),
    h: Math.max(4, p.h - 8),
  }
  for (const h of state.hazards) {
    if (!h.active) continue
    if (h.kind === 'decoy-spike') continue
    if (h.solidWhenLanded && h.landed) continue
    if (rectsOverlap(hurtBox, h)) {
      killPlayer(state, h.deathKey)
      return
    }
  }

  // Door check (cannot enter door while it is actively running away on legs!)
  if (
    state.door.visible &&
    !state.door.locked &&
    !state.door.isFake &&
    !state.door.revealsCrown &&
    !state.door.hasLegs &&
    rectsOverlap(p, state.door)
  ) {
    // Stage 17: Enlarged anti-softlock mechanic!
    // Bonk 1 spawns a blue Shrink Potion on the left AND cracks the doorframe;
    // Bonk 3 shatters the tiny doorframe wide open so even a Giant player clears with 0 softlock!
    if (mech === 'too-big' && p.scale > 1.2 && !state.door.smashed) {
      state.door.bonkCount = (state.door.bonkCount ?? 0) + 1
      state.screenShake = Math.max(state.screenShake, 7.5)
      if (!state.stageFlags.shrinkSpawned) {
        state.stageFlags.shrinkSpawned = true
        state.collectibles.push({
          id: 'shrink-potion',
          kind: 'shrink',
          x: 260,
          y: FLOOR_Y - 30,
          w: 28,
          h: 30,
          ox: 260,
          oy: FLOOR_Y - 30,
          collected: false,
        })
        spawnBurst(state, 274, FLOOR_Y - 15, '#38BDF8', 12, 180)
      }

      if (state.door.bonkCount >= 3) {
        state.door.smashed = true
        state.door.w = 68
        state.door.h = 72
        state.door.y = FLOOR_Y - 72
        state.door.x = Math.min(WORLD_W - 84, state.door.ox - 12)
        spawnBurst(state, state.door.x + state.door.w / 2, state.door.y + state.door.h / 2, '#D97349', 16, 260)
        addCallout(state, 'calloutSmash', state.door.x + 12, state.door.y - 22, '#F2B705')
        pushSound(state, 'smash')
        completeStage(state)
      } else {
        p.vx = -210
        p.x = state.door.x - p.w - 4
        p.surprisedTimer = 0.65
        spawnDustPuff(state, state.door.x, state.door.y + state.door.h / 2, 6, 95, '#D97349')
        addCallout(state, 'calloutTooBig', Math.min(WORLD_W - 140, state.door.x - 44), state.door.y - 28, '#D93829')
        pushSound(state, 'slam')
      }
    } else {
      completeStage(state)
    }
  }
}

export { FLOOR_Y }
