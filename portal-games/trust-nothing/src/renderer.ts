import { COPY } from './i18n'
import { FLOOR_Y, WORLD_H, WORLD_W } from './stages'
import type { GameState, Lang, Platform } from './types'

export interface CameraState {
  x: number
  initialized: boolean
  stageId: number
  ambientTime: number
}

export interface RenderViewport {
  viewW: number
  viewH: number
  dpr: number
}

export interface RenderOptions {
  lang: Lang
  reducedMotion: boolean
  titleMode: boolean
  camera: CameraState
  viewport: RenderViewport
  dt: number
}

const PALETTE = {
  skyZenith: '#FCE9BE',
  skyMid: '#F6CF8C',
  skyHorizon: '#EBBA72',
  sunCore: '#FFFDF5',
  ruinFar: '#DDA966',
  ruinMid: '#CC914F',
  duneNear: '#BE7F40',
  chasmTop: '#4A241A',
  chasmBottom: '#1F0E0A',
  terracotta: '#B85432',
  terracottaLight: '#D97349',
  bedrockDeep: '#7A301B',
  bedrockDarker: '#5A2112',
  sandTrim: '#F3D192',
  sandTrimShade: '#D7A35B',
  ink: '#24130C',
  cream: '#FFF9EC',
  cloudTop: '#FFF9E8',
  cloudShade: '#F2D29B',
  plaqueTop: '#FFF8E2',
  plaqueBot: '#EDD098',
  plaqueTrim: '#C97A2E',
  danger: '#E03726',
  dangerDark: '#9A1F14',
  gold: '#F5B807',
  goldLight: '#FFE678',
  goldDeep: '#B57800',
  steelLight: '#E8ECF0',
  steelMid: '#9EA8B4',
  steelDark: '#515A66',
  ice: '#86CFD6',
  iceTop: '#DCF8FA',
  iceDeep: '#55A1AB',
  sticky: '#5B2E4E',
  stickyTop: '#884774',
  spring: '#DF6E1E',
  doorWood: '#5E2B19',
  doorGlow: '#FFF4D4',
  switchGreen: '#2E9652',
}

export function createCameraState(): CameraState {
  return {
    x: WORLD_W / 2,
    initialized: false,
    stageId: -1,
    ambientTime: 0,
  }
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  options: RenderOptions,
): void {
  const { lang, reducedMotion, titleMode, camera, viewport, dt } = options
  const { viewW, viewH, dpr } = viewport

  camera.ambientTime += reducedMotion ? dt * 0.2 : dt

  const aspect = viewW / Math.max(1, viewH)
  const isPortrait = aspect < 0.85

  let scale = 1
  let offsetX = 0
  let offsetY = 0
  let visibleWorldW = WORLD_W

  if (!isPortrait) {
    // Desktop / Landscape / Square embeds (aspect >= 0.85): full 960x540 stage visible with seamless sky & bedrock!
    scale = Math.min(viewW / WORLD_W, viewH / WORLD_H)
    offsetX = (viewW - WORLD_W * scale) / 2
    offsetY = (viewH - WORLD_H * scale) / 2
    visibleWorldW = viewW / scale
    camera.x = WORLD_W / 2
    camera.initialized = true
    camera.stageId = state.stage.id
  } else {
    // Mobile 9:16 portrait (aspect < 0.85): ~1.85x dynamic zoomed camera with smooth lookahead & 0% empty margins!
    const rawVisibleW = Math.min(WORLD_W, Math.max(460, Math.min(540, WORLD_W * aspect * 1.12)))
    const maxPortraitScale = Math.max(viewW / WORLD_W, (viewH * 0.655 - 68) / FLOOR_Y)
    scale = Math.min(viewW / rawVisibleW, maxPortraitScale)
    visibleWorldW = Math.min(WORLD_W, viewW / scale)
    const halfVis = visibleWorldW / 2

    let targetCamX = WORLD_W / 2
    if (titleMode) {
      targetCamX =
        WORLD_W * 0.5 + (reducedMotion ? 0 : Math.sin(camera.ambientTime * 0.35) * 95)
    } else {
      const p = state.player
      const lookahead = p.facing * 78
      targetCamX = p.x + p.w / 2 + lookahead
      if (state.stage.mechanic === 'closing-walls') {
        targetCamX = targetCamX * 0.55 + (WORLD_W / 2) * 0.45
      } else if (state.door.runTriggered && state.door.hasLegs) {
        targetCamX = targetCamX * 0.65 + (state.door.x + state.door.w / 2) * 0.35
      }
    }
    targetCamX = Math.max(halfVis, Math.min(WORLD_W - halfVis, targetCamX))

    const snap =
      !camera.initialized ||
      camera.stageId !== state.stage.id ||
      state.respawnPopTimer > 0.19 ||
      reducedMotion
    if (snap) {
      camera.x = targetCamX
      camera.initialized = true
      camera.stageId = state.stage.id
    } else {
      const blend = 1 - Math.exp(-8.5 * Math.max(dt, 1 / 120))
      camera.x += (targetCamX - camera.x) * blend
    }
    // Always re-clamp after lerp or viewport resize so camera never drifts past world bounds
    camera.x = Math.max(halfVis, Math.min(WORLD_W - halfVis, camera.x))

    offsetX = viewW / 2 - camera.x * scale
    // Place FLOOR_Y at ~65.5% height while guaranteeing Stage 11 ceiling (y=52) never clips above top HUD
    offsetY = Math.max(viewH * 0.655 - FLOOR_Y * scale, 68 - 52 * scale)
  }

  // Screen-space shake offset
  let shakeX = 0
  let shakeY = 0
  if (!reducedMotion && state.screenShake > 0.15) {
    const t = state.elapsedRunMs * 0.19 + camera.ambientTime * 55
    shakeX = Math.sin(t * 1.3) * state.screenShake * 0.9 * scale
    shakeY = Math.cos(t * 1.7) * state.screenShake * 0.8 * scale
  }

  const worldLeft = -offsetX / scale - 20
  const worldRight = (viewW - offsetX) / scale + 20
  const worldBottom = (viewH - offsetY) / scale + 20

  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  // 1. Full-screen atmospheric desert sky + sun + volumetric god rays + parallax ruins
  drawFullBleedDesertBackdrop(
    ctx,
    state,
    viewW,
    viewH,
    camera,
    isPortrait,
    reducedMotion,
    titleMode,
  )

  // 2. Transform into world space for stage geometry, bedrock, entities & comedy juice
  ctx.save()
  ctx.translate(offsetX + shakeX, offsetY + shakeY)
  ctx.scale(scale, scale)

  // Deep chasm backdrop behind floor gaps (extends to bottom of viewport!)
  drawChasmBackdrop(ctx, worldLeft, worldRight, worldBottom)

  // Extended bedrock edges left/right for ultra-wide screens
  drawOuterWorldWalls(ctx, state, worldLeft, worldRight, worldBottom)

  // Platforms with masonry bricks, bevels, sand trim, shadows & seamless subterranean strata
  drawPlatforms(ctx, state, lang, reducedMotion, worldBottom)

  drawSwitches(ctx, state, lang, camera.ambientTime)
  drawCollectibles(ctx, state, camera.ambientTime, reducedMotion)
  drawDoor(ctx, state, camera.ambientTime)
  drawHazards(ctx, state, lang, reducedMotion, camera.ambientTime)

  if (state.shadow && state.shadow.active) {
    drawShadow(ctx, state)
  }

  // Brief X_X death freeze ghost before shatter
  if (state.deathGhost) {
    drawDeathGhost(ctx, state.deathGhost)
  }

  if (state.player.alive) {
    drawPlayer(ctx, state, camera.ambientTime, titleMode, reducedMotion)
  }

  drawParticles(ctx, state, reducedMotion)
  drawCallouts(ctx, state, lang)
  drawRoastPopups(ctx, state, lang)

  // Stage 9 cheeky misdirection "EXIT ->" wooden signpost + post-death/delayed left-wall arrow
  if (!titleMode && state.stage.mechanic === 'backwards-exit') {
    drawMisdirectionSign(ctx, lang, 585, FLOOR_Y)
    if (state.elapsedStageSec > 2.2 || (state.progress.deathsByStage[9] ?? 0) > 0) {
      ctx.save()
      const pulse = reducedMotion ? 0.55 : 0.4 + Math.sin(camera.ambientTime * 5) * 0.25
      ctx.globalAlpha = pulse
      ctx.fillStyle = PALETTE.ink
      ctx.font = '900 22px system-ui, -apple-system, sans-serif'
      ctx.fillText('←', 14, 396)
      ctx.restore()
    }
  }

  ctx.restore()

  // 3. Screen-space diegetic stage title & hint in upper sky (cleanly clear of HUD on both 16:9 & 9:16!)
  if (!titleMode) {
    drawFloatingStageTitle(ctx, state, lang, viewW, viewH, isPortrait)
  }

  // Subtle warm atmospheric edge vignette (very gentle so world stays bright & vivid)
  drawSoftVignette(ctx, viewW, viewH)

  ctx.restore()
}

function drawFullBleedDesertBackdrop(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  viewW: number,
  viewH: number,
  camera: CameraState,
  isPortrait: boolean,
  reducedMotion: boolean,
  titleMode: boolean,
): void {
  const skyGrad = ctx.createLinearGradient(0, 0, 0, viewH)
  if (state.mode === 'zero-trust') {
    skyGrad.addColorStop(0, '#FAD4A2')
    skyGrad.addColorStop(0.42, '#E89264')
    skyGrad.addColorStop(0.74, '#C85E40')
    skyGrad.addColorStop(1, '#842E25')
  } else {
    skyGrad.addColorStop(0, PALETTE.skyZenith)
    skyGrad.addColorStop(0.45, PALETTE.skyMid)
    skyGrad.addColorStop(0.74, PALETTE.skyHorizon)
    skyGrad.addColorStop(1, '#C9894C')
  }
  ctx.fillStyle = skyGrad
  ctx.fillRect(0, 0, viewW, viewH)

  const horizonY = isPortrait ? viewH * 0.655 : viewH * 0.78
  const parallaxShift = (camera.x - WORLD_W / 2) * (isPortrait ? 0.45 : 0.2)
  const t = camera.ambientTime

  // Radiant desert sun with layered warm halos
  const sunX = isPortrait ? viewW * 0.78 - parallaxShift * 0.08 : viewW * 0.81
  const sunY = isPortrait ? viewH * 0.19 : viewH * 0.21
  const sunR = isPortrait ? Math.min(viewW, viewH) * 0.11 : Math.min(viewW, viewH) * 0.085

  const glow = ctx.createRadialGradient(sunX, sunY, sunR * 0.3, sunX, sunY, sunR * 4.2)
  glow.addColorStop(0, 'rgba(255, 252, 232, 0.82)')
  glow.addColorStop(0.32, 'rgba(255, 234, 178, 0.38)')
  glow.addColorStop(0.7, 'rgba(247, 198, 120, 0.12)')
  glow.addColorStop(1, 'rgba(247, 198, 120, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, viewW, viewH)

  // Soft diagonal volumetric sun rays
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const rayDrift = reducedMotion ? 0 : Math.sin(t * 0.35) * 18
  for (let i = 0; i < 4; i++) {
    const rx = sunX - 240 + i * 115 + rayDrift
    const rw = 42 + (i % 2) * 26
    const rayGrad = ctx.createLinearGradient(rx, 0, rx - 150, horizonY)
    rayGrad.addColorStop(0, 'rgba(255, 250, 224, 0.14)')
    rayGrad.addColorStop(0.65, 'rgba(255, 236, 186, 0.06)')
    rayGrad.addColorStop(1, 'rgba(255, 236, 186, 0)')
    ctx.fillStyle = rayGrad
    ctx.beginPath()
    ctx.moveTo(rx, 0)
    ctx.lineTo(rx + rw, 0)
    ctx.lineTo(rx + rw - 170, horizonY + 20)
    ctx.lineTo(rx - 170, horizonY + 20)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()

  // Crisp sun disc
  ctx.fillStyle = PALETTE.sunCore
  ctx.beginPath()
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2)
  ctx.fill()

  // Stylized drifting cartoon desert clouds (high sky, soft warm shading)
  drawCartoonClouds(ctx, viewW, horizonY, t, parallaxShift, isPortrait, reducedMotion)

  // Far parallax layer: distant pyramids & sandstone canyon mesas (matching AAA key art!)
  const farShift = -parallaxShift * 0.16
  ctx.fillStyle = PALETTE.ruinFar
  drawPyramid(ctx, viewW * 0.15 + farShift, horizonY - 10, isPortrait ? 135 : 205, isPortrait ? 86 : 126)
  drawPyramid(ctx, viewW * 0.29 + farShift, horizonY - 6, isPortrait ? 92 : 142, isPortrait ? 58 : 86)
  drawSandstoneMesa(ctx, viewW * 0.77 + farShift, horizonY - 8, isPortrait ? 78 : 118, isPortrait ? 64 : 92)
  drawSandstoneMesa(ctx, viewW * 0.92 + farShift, horizonY - 12, isPortrait ? 86 : 132, isPortrait ? 52 : 76)

  // Far rolling dune ridge
  ctx.fillStyle = '#E2B472'
  ctx.beginPath()
  ctx.moveTo(0, horizonY)
  for (let x = -40; x <= viewW + 40; x += 40) {
    const wx = x + parallaxShift * 0.22
    const dy = Math.sin(wx * 0.0055) * 22 + Math.cos(wx * 0.011) * 10
    ctx.lineTo(x, horizonY - 28 + dy)
  }
  ctx.lineTo(viewW + 40, viewH)
  ctx.lineTo(-40, viewH)
  ctx.closePath()
  ctx.fill()

  // Mid parallax layer: weathered desert ruin arches, broken pillars & fluttering flags
  const midShift = -parallaxShift * 0.34
  ctx.fillStyle = PALETTE.ruinMid
  drawRuinArch(ctx, viewW * 0.12 + midShift, horizonY - 6, isPortrait ? 0.72 : 0.95, t, reducedMotion, true)
  drawBrokenPillar(ctx, viewW * 0.56 + midShift, horizonY - 4, isPortrait ? 0.68 : 0.9)
  drawRuinArch(ctx, viewW * 0.87 + midShift, horizonY - 8, isPortrait ? 0.64 : 0.84, t, reducedMotion, true)

  // Near dune ridge with golden sunlit crest
  ctx.fillStyle = PALETTE.duneNear
  ctx.beginPath()
  ctx.moveTo(0, horizonY + 12)
  for (let x = -40; x <= viewW + 40; x += 36) {
    const wx = x + parallaxShift * 0.52
    const dy = Math.sin(wx * 0.007 + 1.4) * 16 + Math.cos(wx * 0.015) * 7
    ctx.lineTo(x, horizonY - 4 + dy)
  }
  ctx.lineTo(viewW + 40, viewH)
  ctx.lineTo(-40, viewH)
  ctx.closePath()
  ctx.fill()

  // Monumental engraved stage numeral watermark (subtle, behind action)
  if (!titleMode) {
    ctx.save()
    ctx.fillStyle = 'rgba(104, 48, 22, 0.075)'
    const numSize = isPortrait ? Math.round(viewW * 0.34) : Math.round(viewH * 0.25)
    ctx.font = `900 ${numSize}px system-ui, -apple-system, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(
      String(state.stage.id).padStart(2, '0'),
      viewW * 0.5,
      isPortrait ? viewH * 0.34 : viewH * 0.42,
    )
    ctx.restore()
  }

  // Drifting golden desert dust motes
  if (!reducedMotion) {
    ctx.save()
    for (let i = 0; i < 18; i++) {
      const seed = i * 97.31
      const mx = (((seed * 13 + t * (16 + (i % 4) * 7)) % (viewW + 60)) + (viewW + 60)) % (viewW + 60) - 30
      const my =
        ((seed * 7) % Math.max(120, horizonY - 20)) +
        Math.sin(t * 1.1 + i) * 12
      const r = 1.4 + (i % 3) * 1.1
      ctx.globalAlpha = 0.25 + (i % 4) * 0.1
      ctx.fillStyle = '#FFF7DB'
      ctx.beginPath()
      ctx.arc(mx, my, r, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
}

function drawPyramid(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  w: number,
  h: number,
): void {
  // Lit left slope
  ctx.fillStyle = '#E5B977'
  ctx.beginPath()
  ctx.moveTo(cx, baseY - h)
  ctx.lineTo(cx - w * 0.52, baseY)
  ctx.lineTo(cx + w * 0.06, baseY)
  ctx.closePath()
  ctx.fill()

  // Shaded right slope
  ctx.fillStyle = '#CE9A57'
  ctx.beginPath()
  ctx.moveTo(cx, baseY - h)
  ctx.lineTo(cx + w * 0.06, baseY)
  ctx.lineTo(cx + w * 0.52, baseY)
  ctx.closePath()
  ctx.fill()
}

function drawSandstoneMesa(
  ctx: CanvasRenderingContext2D,
  cx: number,
  baseY: number,
  w: number,
  h: number,
): void {
  // Stepped canyon mesa silhouette matching the key art desert horizon
  ctx.fillStyle = '#D99E5D'
  ctx.beginPath()
  ctx.moveTo(cx - w * 0.52, baseY)
  ctx.lineTo(cx - w * 0.42, baseY - h * 0.46)
  ctx.lineTo(cx - w * 0.3, baseY - h * 0.5)
  ctx.lineTo(cx - w * 0.24, baseY - h)
  ctx.lineTo(cx + w * 0.22, baseY - h)
  ctx.lineTo(cx + w * 0.3, baseY - h * 0.56)
  ctx.lineTo(cx + w * 0.44, baseY - h * 0.48)
  ctx.lineTo(cx + w * 0.52, baseY)
  ctx.closePath()
  ctx.fill()

  // Shaded right face of mesa
  ctx.fillStyle = '#C48546'
  ctx.beginPath()
  ctx.moveTo(cx + w * 0.05, baseY - h)
  ctx.lineTo(cx + w * 0.22, baseY - h)
  ctx.lineTo(cx + w * 0.3, baseY - h * 0.56)
  ctx.lineTo(cx + w * 0.44, baseY - h * 0.48)
  ctx.lineTo(cx + w * 0.52, baseY)
  ctx.lineTo(cx + w * 0.08, baseY)
  ctx.closePath()
  ctx.fill()
}

function drawMisdirectionSign(
  ctx: CanvasRenderingContext2D,
  lang: Lang,
  x: number,
  groundY: number,
): void {
  ctx.save()
  // Wooden signpost stake
  ctx.fillStyle = '#6E3921'
  ctx.fillRect(x - 4, groundY - 58, 8, 58)
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 2.5
  ctx.strokeRect(x - 4, groundY - 58, 8, 58)

  // Pointed arrow board pointing right toward fake door
  ctx.fillStyle = '#F5B807'
  ctx.beginPath()
  ctx.moveTo(x - 38, groundY - 64)
  ctx.lineTo(x + 28, groundY - 64)
  ctx.lineTo(x + 44, groundY - 50)
  ctx.lineTo(x + 28, groundY - 36)
  ctx.lineTo(x - 38, groundY - 36)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 2.8
  ctx.stroke()

  ctx.fillStyle = PALETTE.ink
  ctx.font = '900 13px system-ui, -apple-system, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(COPY[lang].exitSignText, x - 2, groundY - 49)
  ctx.restore()
}

function drawCartoonClouds(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  horizonY: number,
  t: number,
  parallaxShift: number,
  isPortrait: boolean,
  reducedMotion: boolean,
): void {
  const clouds = [
    { baseX: 0.14, yFrac: 0.24, w: isPortrait ? 102 : 148, speed: 6.5 },
    { baseX: 0.48, yFrac: 0.18, w: isPortrait ? 86 : 124, speed: 4.8 },
    { baseX: 0.64, yFrac: 0.42, w: isPortrait ? 88 : 126, speed: 5.4 },
  ]
  const wrapW = viewW + 240
  ctx.save()
  for (let i = 0; i < clouds.length; i++) {
    const cl = clouds[i]
    const drift = reducedMotion ? 0 : t * cl.speed
    const rawX = cl.baseX * viewW + drift - parallaxShift * 0.08
    const cx = (((rawX + 120) % wrapW) + wrapW) % wrapW - 120
    const cy = Math.max(88, horizonY * cl.yFrac)
    const cw = cl.w
    const ch = cw * 0.27

    ctx.save()
    ctx.translate(cx, cy)

    // Cartoon flat-bottomed desert cloud silhouette
    ctx.beginPath()
    ctx.moveTo(-cw * 0.44, ch * 0.45)
    ctx.arc(-cw * 0.28, ch * 0.14, ch * 0.46, Math.PI * 0.6, Math.PI * 1.65)
    ctx.arc(-cw * 0.04, -ch * 0.08, ch * 0.62, Math.PI * 1.05, Math.PI * 1.92)
    ctx.arc(cw * 0.22, ch * 0.06, ch * 0.5, Math.PI * 1.15, Math.PI * 1.95)
    ctx.arc(cw * 0.36, ch * 0.22, ch * 0.32, Math.PI * 1.4, Math.PI * 0.45)
    ctx.closePath()

    ctx.globalAlpha = 0.72
    ctx.fillStyle = PALETTE.cloudTop
    ctx.fill()

    // Warm sunlit flat bottom rim shadow
    ctx.clip()
    ctx.fillStyle = PALETTE.cloudShade
    ctx.fillRect(-cw * 0.55, ch * 0.26, cw * 1.1, ch * 0.4)

    ctx.restore()
  }
  ctx.restore()
}

function drawDesertPennant(
  ctx: CanvasRenderingContext2D,
  poleX: number,
  poleBaseY: number,
  poleH: number,
  t: number,
  reducedMotion: boolean,
): void {
  const topY = poleBaseY - poleH
  const wave1 = reducedMotion ? 2 : Math.sin(t * 4.2 + poleX * 0.05) * 4.5
  const wave2 = reducedMotion ? -1.5 : Math.cos(t * 4.8 + poleX * 0.05) * 5.2

  // Wooden flagpole with golden finial
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(poleX, poleBaseY)
  ctx.lineTo(poleX, topY)
  ctx.stroke()

  ctx.fillStyle = PALETTE.gold
  ctx.beginPath()
  ctx.arc(poleX, topY - 2, 3.8, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 1.6
  ctx.stroke()

  // Fluttering crimson swallowtail pennant
  ctx.fillStyle = PALETTE.danger
  ctx.beginPath()
  ctx.moveTo(poleX + 1.5, topY + 2)
  ctx.quadraticCurveTo(poleX + 18, topY + 2 + wave1, poleX + 35, topY + 6 + wave2)
  ctx.lineTo(poleX + 27, topY + 11.5 + wave2 * 0.7)
  ctx.lineTo(poleX + 34, topY + 17 + wave2)
  ctx.quadraticCurveTo(poleX + 17, topY + 17 + wave1 * 0.8, poleX + 1.5, topY + 17)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 1.8
  ctx.stroke()

  // Gold pennant accent stripe
  ctx.strokeStyle = PALETTE.goldLight
  ctx.lineWidth = 2.4
  ctx.beginPath()
  ctx.moveTo(poleX + 4, topY + 9.5)
  ctx.quadraticCurveTo(poleX + 16, topY + 9.5 + wave1 * 0.8, poleX + 25, topY + 11.5 + wave2 * 0.65)
  ctx.stroke()
}

function drawRuinArch(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  s: number,
  t: number,
  reducedMotion: boolean,
  withFlag = false,
): void {
  ctx.save()
  ctx.translate(x, baseY)
  ctx.scale(s, s)
  ctx.fillStyle = '#C98F4D'
  // Left & right columns
  ctx.fillRect(-38, -72, 16, 72)
  ctx.fillRect(22, -72, 16, 72)
  // Broken lintel beam
  ctx.beginPath()
  ctx.moveTo(-46, -84)
  ctx.lineTo(44, -84)
  ctx.lineTo(42, -68)
  ctx.lineTo(-44, -68)
  ctx.closePath()
  ctx.fill()
  // Sunlit edge
  ctx.fillStyle = '#E1AA6B'
  ctx.fillRect(-38, -72, 5, 72)
  ctx.fillRect(22, -72, 5, 72)
  ctx.fillRect(-46, -84, 90, 4.5)
  // Shaded right edge
  ctx.fillStyle = '#B0743A'
  ctx.fillRect(-26, -72, 4, 72)
  ctx.fillRect(34, -72, 4, 72)
  ctx.fillRect(-44, -72, 86, 4)

  // Subtle cartoon stone seams & weathered cracks
  ctx.strokeStyle = 'rgba(72, 34, 16, 0.34)'
  ctx.lineWidth = 1.8
  ctx.beginPath()
  ctx.moveTo(-38, -48)
  ctx.lineTo(-22, -48)
  ctx.moveTo(-38, -24)
  ctx.lineTo(-22, -24)
  ctx.moveTo(22, -52)
  ctx.lineTo(38, -52)
  ctx.moveTo(22, -28)
  ctx.lineTo(38, -28)
  // Small lintel crack
  ctx.moveTo(8, -84)
  ctx.lineTo(4, -76)
  ctx.lineTo(10, -68)
  ctx.stroke()

  // Warm cartoon outer contour
  ctx.strokeStyle = 'rgba(72, 34, 16, 0.36)'
  ctx.lineWidth = 2
  ctx.strokeRect(-38, -72, 16, 72)
  ctx.strokeRect(22, -72, 16, 72)
  ctx.strokeRect(-45, -84, 89, 16)

  if (withFlag) {
    drawDesertPennant(ctx, 30, -84, 34, t, reducedMotion)
  }
  ctx.restore()
}

function drawBrokenPillar(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  s: number,
): void {
  ctx.save()
  ctx.translate(x, baseY)
  ctx.scale(s, s)
  ctx.fillStyle = '#C68B4A'
  ctx.beginPath()
  ctx.moveTo(-12, 0)
  ctx.lineTo(-12, -56)
  ctx.lineTo(-3, -64)
  ctx.lineTo(5, -52)
  ctx.lineTo(12, -58)
  ctx.lineTo(12, 0)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#E0A869'
  ctx.fillRect(-12, -56, 4.5, 56)
  ctx.fillStyle = '#AE7238'
  ctx.fillRect(8, -58, 4, 58)

  // Stone block seams & diagonal fracture line
  ctx.strokeStyle = 'rgba(72, 34, 16, 0.35)'
  ctx.lineWidth = 1.8
  ctx.beginPath()
  ctx.moveTo(-12, -34)
  ctx.lineTo(12, -34)
  ctx.moveTo(-12, -16)
  ctx.lineTo(12, -16)
  ctx.moveTo(-2, -58)
  ctx.lineTo(3, -44)
  ctx.lineTo(-3, -36)
  ctx.stroke()
  ctx.restore()
}

function drawChasmBackdrop(
  ctx: CanvasRenderingContext2D,
  worldLeft: number,
  worldRight: number,
  worldBottom: number,
): void {
  const chasmH = Math.max(180, worldBottom - FLOOR_Y + 40)
  const grad = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y + chasmH)
  grad.addColorStop(0, PALETTE.chasmTop)
  grad.addColorStop(0.35, '#311710')
  grad.addColorStop(1, PALETTE.chasmBottom)
  ctx.fillStyle = grad
  ctx.fillRect(worldLeft, FLOOR_Y + 2, worldRight - worldLeft, chasmH)

  // Subtle rocky strata streaks inside deep pits
  ctx.fillStyle = 'rgba(138, 62, 34, 0.14)'
  for (let y = FLOOR_Y + 34; y < worldBottom; y += 44) {
    ctx.fillRect(worldLeft, y, worldRight - worldLeft, 10)
  }
}

function drawOuterWorldWalls(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  worldLeft: number,
  worldRight: number,
  worldBottom: number,
): void {
  const extH = Math.max(140, worldBottom - FLOOR_Y + 20)
  if (worldLeft < 0) {
    const hasLeftFloor = state.platforms.some(
      (pl) => !pl.gone && pl.x <= 4 && pl.y <= FLOOR_Y + 4 && pl.y + pl.h >= FLOOR_Y + 20,
    )
    if (hasLeftFloor) {
      drawMasonryBlock(ctx, worldLeft, FLOOR_Y, -worldLeft + 6, extH, true, false, true, true)
    }
  }
  if (worldRight > WORLD_W) {
    const hasRightFloor = state.platforms.some(
      (pl) =>
        !pl.gone &&
        pl.x + pl.w >= WORLD_W - 4 &&
        pl.y <= FLOOR_Y + 4 &&
        pl.y + pl.h >= FLOOR_Y + 20,
    )
    if (hasRightFloor) {
      drawMasonryBlock(ctx, WORLD_W - 6, FLOOR_Y, worldRight - WORLD_W + 6, extH, true, false, true, true)
    }
  }
}

function drawPlatforms(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  lang: Lang,
  reducedMotion: boolean,
  worldBottom: number,
): void {
  for (const pl of state.platforms) {
    if (pl.gone) continue
    drawPlatform(ctx, state, pl, state.stage.id, lang, reducedMotion, worldBottom)
  }
}

function drawPlatform(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  pl: Platform,
  stageId: number,
  lang: Lang,
  reducedMotion: boolean,
  worldBottom: number,
): void {
  ctx.save()

  if (pl.kind === 'invisible') {
    const a = pl.alpha ?? 0
    if (a <= 0.02) {
      ctx.restore()
      return
    }
    ctx.globalAlpha = a
    ctx.fillStyle = 'rgba(255, 248, 235, 0.82)'
    ctx.beginPath()
    ctx.roundRect(pl.x, pl.y, pl.w, pl.h, 6)
    ctx.fill()
    ctx.strokeStyle = PALETTE.terracotta
    ctx.lineWidth = 3
    ctx.setLineDash([8, 6])
    ctx.stroke()
    ctx.setLineDash([])
    // Shimmer inner bevel
    ctx.fillStyle = 'rgba(245, 184, 7, 0.35)'
    ctx.fillRect(pl.x + 6, pl.y + 4, pl.w - 12, 4)
    ctx.restore()
    return
  }

  if (pl.kind === 'ui-badge') {
    // Drop shadow
    ctx.fillStyle = 'rgba(35, 22, 19, 0.32)'
    ctx.beginPath()
    ctx.roundRect(pl.x + 4, pl.y + 7, pl.w, pl.h, 10)
    ctx.fill()

    // Sleek obsidian-gold diegetic HUD platform with corner rivets
    const grad = ctx.createLinearGradient(pl.x, pl.y, pl.x, pl.y + pl.h)
    grad.addColorStop(0, '#3C2822')
    grad.addColorStop(1, '#1E1310')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.roundRect(pl.x, pl.y, pl.w, pl.h, 10)
    ctx.fill()

    // Metallic rim
    ctx.strokeStyle = PALETTE.gold
    ctx.lineWidth = 3.5
    ctx.stroke()

    // Top specular line
    ctx.fillStyle = 'rgba(255, 230, 120, 0.4)'
    ctx.fillRect(pl.x + 12, pl.y + 3, pl.w - 24, 3)

    // Rivets
    ctx.fillStyle = PALETTE.gold
    for (const rx of [pl.x + 12, pl.x + pl.w - 12]) {
      ctx.beginPath()
      ctx.arc(rx, pl.y + pl.h / 2, 3, 0, Math.PI * 2)
      ctx.fill()
    }

    ctx.fillStyle = PALETTE.cream
    ctx.font = '900 18px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(`${COPY[lang].stageLabel} ${stageId}`, pl.x + pl.w / 2, pl.y + pl.h / 2 + 1)
    ctx.restore()
    return
  }

  // Jitter for triggered vanishing stone
  if (pl.kind === 'vanish' && pl.triggered && !reducedMotion) {
    ctx.translate(Math.sin((pl.timer ?? 0) * 72) * 3.2, 0)
  }

  // Determine whether this platform extends down into subterranean bedrock strata
  const isGroundedFloor =
    pl.y + pl.h >= WORLD_H - 12 &&
    !(pl.kind === 'collapse' && pl.triggered) &&
    pl.kind !== 'closing-left' &&
    pl.kind !== 'closing-right'
  const drawH = isGroundedFloor ? Math.max(pl.h, worldBottom - pl.y + 16) : pl.h

  if (pl.kind === 'ice') {
    drawIceBlock(ctx, pl.x, pl.y, pl.w, drawH, isGroundedFloor)
  } else if (pl.kind === 'sticky') {
    drawStickyBlock(ctx, pl.x, pl.y, pl.w, drawH, isGroundedFloor)
  } else if (pl.kind === 'spring') {
    drawSpringPlatform(ctx, pl)
  } else if (pl.kind === 'closing-left' || pl.kind === 'closing-right') {
    drawCrusherWall(ctx, pl)
  } else {
    // Seamlessly blend adjacent floor slabs (including untriggered collapse traps for true Level Devil stealth!)
    const seamlessLeft =
      isGroundedFloor &&
      (pl.x <= 2 ||
        state.platforms.some(
          (o) =>
            o !== pl &&
            !o.gone &&
            !(o.kind === 'collapse' && o.triggered) &&
            Math.abs(o.y - pl.y) < 4 &&
            Math.abs(o.x + o.w - pl.x) < 4,
        ))
    const seamlessRight =
      isGroundedFloor &&
      (pl.x + pl.w >= WORLD_W - 2 ||
        state.platforms.some(
          (o) =>
            o !== pl &&
            !o.gone &&
            !(o.kind === 'collapse' && o.triggered) &&
            Math.abs(o.y - pl.y) < 4 &&
            Math.abs(pl.x + pl.w - o.x) < 4,
        ))
    drawMasonryBlock(
      ctx,
      pl.x,
      pl.y,
      pl.w,
      drawH,
      isGroundedFloor,
      Boolean((pl.kind === 'collapse' || pl.kind === 'vanish') && pl.triggered),
      seamlessLeft,
      seamlessRight,
    )
  }

  ctx.restore()
}

function drawMasonryBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  isGroundedFloor: boolean,
  cracked: boolean,
  seamlessLeft = false,
  seamlessRight = false,
): void {
  // Cast drop shadow beneath floating platforms
  if (!isGroundedFloor) {
    ctx.fillStyle = 'rgba(35, 22, 19, 0.25)'
    ctx.fillRect(x + 4, y + 6, w, h)
  }

  // Base terracotta gradient (gets deeper underground for rich 9:16 lower-third strata!)
  const grad = ctx.createLinearGradient(0, y, 0, y + Math.min(h, 420))
  grad.addColorStop(0, PALETTE.terracotta)
  grad.addColorStop(0.28, '#9F4426')
  grad.addColorStop(0.65, PALETTE.bedrockDeep)
  grad.addColorStop(1, PALETTE.bedrockDarker)
  ctx.fillStyle = grad
  ctx.fillRect(x, y, w, h)

  // Clip inside block for crisp brick courses & subterranean strata
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()

  const brickH = 22
  const brickW = 46
  const startRow = 0
  const maxRows = Math.min(26, Math.ceil(h / brickH))

  for (let row = startRow; row < maxRows; row++) {
    const by = y + 10 + row * brickH
    if (by > y + h) break
    const rowOffset = (row % 2) * (brickW * 0.5)

    // Subtle geological strata band deeper underground
    if (row >= 5 && row % 4 === 0) {
      ctx.fillStyle = 'rgba(35, 16, 10, 0.18)'
      ctx.fillRect(x, by, w, brickH)
    }

    const colStart = Math.floor((x - rowOffset) / brickW)
    const colEnd = Math.ceil((x + w - rowOffset) / brickW)

    for (let col = colStart; col <= colEnd; col++) {
      const bx = col * brickW + rowOffset
      const hash = Math.abs((col * 73 + row * 37) % 11)

      // Subtle per-brick tonal variation
      if (hash < 3) {
        ctx.fillStyle = 'rgba(255, 188, 128, 0.08)'
        ctx.fillRect(bx + 2, by + 2, brickW - 4, brickH - 4)
      } else if (hash > 7) {
        ctx.fillStyle = 'rgba(35, 16, 10, 0.14)'
        ctx.fillRect(bx + 2, by + 2, brickW - 4, brickH - 4)
      }

      // Top inner brick highlight bevel
      ctx.fillStyle = 'rgba(255, 214, 168, 0.14)'
      ctx.fillRect(bx + 2, by + 1.5, brickW - 5, 2.5)

      // Vertical mortar joint
      ctx.fillStyle = 'rgba(56, 20, 10, 0.42)'
      ctx.fillRect(bx, by, 2, brickH)
    }

    // Horizontal mortar seam
    ctx.fillStyle = 'rgba(56, 20, 10, 0.45)'
    ctx.fillRect(x, by, w, 2)
  }

  // Top sunlit sand-stone trim & sculpted capstone lip
  ctx.fillStyle = PALETTE.terracottaLight
  ctx.fillRect(x, y, w, Math.min(12, h))
  ctx.fillStyle = PALETTE.sandTrim
  ctx.fillRect(x, y, w, Math.min(6, h))

  // Organic sandy overhang tufts & world-aligned sunlit sand powder grains (100% seamless across traps!)
  ctx.fillStyle = PALETTE.sandTrimShade
  for (let sx = Math.floor(x / 28) * 28; sx < x + w; sx += 28) {
    const tuftW = 10 + (Math.abs(sx) % 9)
    const tuftH = 3 + (Math.abs(sx * 3) % 4)
    ctx.fillRect(sx + 4, y + 5, tuftW, tuftH)
  }
  ctx.fillStyle = 'rgba(255, 250, 232, 0.72)'
  for (let gx = Math.floor(x / 20) * 20; gx < x + w; gx += 20) {
    const seed = Math.abs((gx * 17) % 13)
    const pw = 3 + (seed % 4)
    ctx.fillRect(gx + (seed % 9), y + 1.5, pw, 2)
    if (seed % 3 === 0) {
      ctx.fillStyle = 'rgba(138, 62, 24, 0.34)'
      ctx.fillRect(gx + 11, y + 6.5, 2.5, 2)
      ctx.fillStyle = 'rgba(255, 250, 232, 0.72)'
    }
  }

  // Left highlight & right/bottom bevel shadows (skip internal seamless joins!)
  if (!seamlessLeft) {
    ctx.fillStyle = 'rgba(255, 232, 188, 0.22)'
    ctx.fillRect(x + 2, y + 6, 4, h - 6)
  }
  if (!seamlessRight) {
    ctx.fillStyle = 'rgba(35, 16, 10, 0.28)'
    ctx.fillRect(x + w - 5, y + 6, 5, h - 6)
  }
  if (!isGroundedFloor) {
    ctx.fillRect(x, y + h - 5, w, 5)
  }

  // Jagged betrayal cracks when collapse/vanish is triggered
  if (cracked) {
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(x + w * 0.28, y)
    ctx.lineTo(x + w * 0.38, y + 16)
    ctx.lineTo(x + w * 0.31, y + 32)
    ctx.lineTo(x + w * 0.45, y + Math.min(h, 54))
    ctx.moveTo(x + w * 0.68, y)
    ctx.lineTo(x + w * 0.61, y + 20)
    ctx.lineTo(x + w * 0.72, y + Math.min(h, 42))
    ctx.stroke()
  }

  ctx.restore()

  // Crisp Level Devil style bold dark outline (omitting seamless internal joins!)
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 3
  ctx.beginPath()
  // Top edge
  ctx.moveTo(x, y)
  ctx.lineTo(x + w, y)
  // Right edge
  if (!seamlessRight) {
    ctx.moveTo(x + w, y)
    ctx.lineTo(x + w, y + h)
  }
  // Bottom edge
  if (!isGroundedFloor) {
    ctx.moveTo(x, y + h)
    ctx.lineTo(x + w, y + h)
  }
  // Left edge
  if (!seamlessLeft) {
    ctx.moveTo(x, y)
    ctx.lineTo(x, y + h)
  }
  ctx.stroke()
}

function drawIceBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  isGroundedFloor: boolean,
): void {
  const grad = ctx.createLinearGradient(0, y, 0, y + Math.min(h, 300))
  grad.addColorStop(0, PALETTE.ice)
  grad.addColorStop(0.5, PALETTE.iceDeep)
  grad.addColorStop(1, '#2D5E66')
  ctx.fillStyle = grad
  ctx.fillRect(x, y, w, h)

  // Diagonal crystal specular sheen
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)'
  for (let sx = x - 20; sx < x + w + 40; sx += 54) {
    ctx.beginPath()
    ctx.moveTo(sx, y)
    ctx.lineTo(sx + 18, y)
    ctx.lineTo(sx - 18, y + 95)
    ctx.lineTo(sx - 36, y + 95)
    ctx.closePath()
    ctx.fill()
  }
  ctx.fillStyle = PALETTE.iceTop
  ctx.fillRect(x, y, w, 9)
  ctx.restore()

  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 3
  ctx.strokeRect(x, y, w, h)
  if (!isGroundedFloor) {
    ctx.fillStyle = PALETTE.iceTop
    ctx.fillRect(x + 4, y + h, 6, 8)
  }
}

function drawStickyBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  isGroundedFloor: boolean,
): void {
  const grad = ctx.createLinearGradient(0, y, 0, y + Math.min(h, 300))
  grad.addColorStop(0, PALETTE.sticky)
  grad.addColorStop(1, '#301529')
  ctx.fillStyle = grad
  ctx.fillRect(x, y, w, h)

  // Glossy sticky goo cap & drips
  ctx.fillStyle = PALETTE.stickyTop
  ctx.fillRect(x, y, w, 10)
  for (let gx = x + 12; gx < x + w - 10; gx += 24) {
    const dripH = 8 + (Math.abs(Math.round(gx)) % 12)
    ctx.beginPath()
    ctx.roundRect(gx, y + 6, 8, dripH, 4)
    ctx.fill()
  }
  // Glossy goo highlights
  ctx.fillStyle = 'rgba(255, 210, 240, 0.35)'
  ctx.fillRect(x + 8, y + 3, w - 16, 3)

  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 3
  ctx.strokeRect(x, y, w, h)
  void isGroundedFloor
}

function drawSpringPlatform(ctx: CanvasRenderingContext2D, pl: Platform): void {
  // Base metal plate
  ctx.fillStyle = PALETTE.steelDark
  ctx.fillRect(pl.x + 6, pl.y + pl.h - 7, pl.w - 12, 7)

  // Coiled bronze springs
  ctx.strokeStyle = PALETTE.gold
  ctx.lineWidth = 4
  ctx.beginPath()
  for (let sx = pl.x + 16; sx < pl.x + pl.w - 14; sx += 26) {
    ctx.moveTo(sx, pl.y + 9)
    ctx.lineTo(sx + 11, pl.y + pl.h - 6)
    ctx.lineTo(sx + 22, pl.y + 9)
  }
  ctx.stroke()

  // Top bumper pad
  const topGrad = ctx.createLinearGradient(0, pl.y, 0, pl.y + 12)
  topGrad.addColorStop(0, PALETTE.goldLight)
  topGrad.addColorStop(1, PALETTE.spring)
  ctx.fillStyle = topGrad
  ctx.beginPath()
  ctx.roundRect(pl.x, pl.y, pl.w, 12, 5)
  ctx.fill()
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 3
  ctx.stroke()
}

function drawCrusherWall(ctx: CanvasRenderingContext2D, pl: Platform): void {
  drawMasonryBlock(ctx, pl.x, pl.y, pl.w, pl.h, false, false)
  // Bold yellow/black temple warning stripes on inner crushing face
  const faceX = pl.kind === 'closing-left' ? pl.x + pl.w - 14 : pl.x + 2
  ctx.save()
  ctx.beginPath()
  ctx.rect(faceX, pl.y + 4, 12, pl.h - 8)
  ctx.clip()
  ctx.fillStyle = PALETTE.gold
  ctx.fillRect(faceX, pl.y + 4, 12, pl.h - 8)
  ctx.fillStyle = PALETTE.ink
  for (let sy = pl.y; sy < pl.y + pl.h + 24; sy += 24) {
    ctx.beginPath()
    ctx.moveTo(faceX, sy)
    ctx.lineTo(faceX + 12, sy - 8)
    ctx.lineTo(faceX + 12, sy + 2)
    ctx.lineTo(faceX, sy + 10)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

function drawSwitches(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  lang: Lang,
  ambientTime: number,
): void {
  for (const sw of state.switches) {
    ctx.save()
    const isSkip = sw.id === 'skip-btn'
    const pressOffset = sw.pressed ? 7 : 0

    // Base metallic housing
    ctx.fillStyle = PALETTE.steelDark
    ctx.fillRect(sw.x - 4, sw.y + sw.h - 5, sw.w + 8, 6)

    // Button plunger
    const btnGrad = ctx.createLinearGradient(0, sw.y + pressOffset, 0, sw.y + sw.h)
    if (isSkip) {
      btnGrad.addColorStop(0, '#FF5A49')
      btnGrad.addColorStop(1, PALETTE.dangerDark)
    } else if (sw.pressed) {
      btnGrad.addColorStop(0, '#4ED17B')
      btnGrad.addColorStop(1, PALETTE.switchGreen)
    } else {
      btnGrad.addColorStop(0, PALETTE.goldLight)
      btnGrad.addColorStop(1, PALETTE.goldDeep)
    }
    ctx.fillStyle = btnGrad
    ctx.beginPath()
    ctx.roundRect(sw.x, sw.y + pressOffset, sw.w, sw.h - pressOffset, [5, 5, 0, 0])
    ctx.fill()
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 2.5
    ctx.stroke()

    if (isSkip) {
      const bob = sw.pressed ? 0 : Math.sin(ambientTime * 6) * 2.5
      ctx.fillStyle = PALETTE.ink
      ctx.beginPath()
      ctx.roundRect(sw.x + 2, sw.y - 30 + bob, sw.w - 4, 22, 6)
      ctx.fill()
      ctx.fillStyle = PALETTE.goldLight
      ctx.font = '900 12px system-ui, -apple-system, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(
        lang === 'ko' ? '스킵 버튼' : 'SKIP STAGE',
        sw.x + sw.w / 2,
        sw.y - 19 + bob,
      )
    }
    ctx.restore()
  }
}

function drawCollectibles(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  ambientTime: number,
  reducedMotion: boolean,
): void {
  const bob = reducedMotion ? 0 : Math.sin(ambientTime * 5.5) * 4.5

  for (const c of state.collectibles) {
    if (c.collected) continue
    if (c.kind === 'crown' && !state.stageFlags.doorRevealedCrown) continue

    ctx.save()
    if (c.kind === 'coin') {
      const cx = c.x + c.w / 2
      const cy = c.y + c.h / 2 + bob
      const spinScale = reducedMotion ? 1 : 0.72 + Math.abs(Math.cos(ambientTime * 4)) * 0.28

      // Soft golden halo
      ctx.fillStyle = 'rgba(245, 184, 7, 0.28)'
      ctx.beginPath()
      ctx.arc(cx, cy, c.w * 0.72, 0, Math.PI * 2)
      ctx.fill()

      ctx.translate(cx, cy)
      ctx.scale(spinScale, 1)

      const grad = ctx.createRadialGradient(-3, -4, 2, 0, 0, c.w / 2)
      grad.addColorStop(0, PALETTE.goldLight)
      grad.addColorStop(0.7, PALETTE.gold)
      grad.addColorStop(1, PALETTE.goldDeep)
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.arc(0, 0, c.w / 2, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = PALETTE.ink
      ctx.lineWidth = 3
      ctx.stroke()

      // Inner coin stamp
      ctx.strokeStyle = PALETTE.goldDeep
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(0, 0, c.w * 0.3, 0, Math.PI * 2)
      ctx.stroke()
    } else if (c.kind === 'mushroom') {
      // Ground shadow
      ctx.fillStyle = 'rgba(35, 22, 19, 0.22)'
      ctx.beginPath()
      ctx.ellipse(c.x + c.w / 2, c.y + c.h + 1, c.w * 0.45, 4, 0, 0, Math.PI * 2)
      ctx.fill()

      // Stem
      ctx.fillStyle = PALETTE.cream
      ctx.beginPath()
      ctx.roundRect(c.x + 7, c.y + 13, c.w - 14, c.h - 13, 4)
      ctx.fill()
      ctx.strokeStyle = PALETTE.ink
      ctx.lineWidth = 2.5
      ctx.stroke()

      // Red mushroom cap
      const capGrad = ctx.createRadialGradient(
        c.x + c.w * 0.38,
        c.y + 7,
        2,
        c.x + c.w / 2,
        c.y + 14,
        c.w * 0.6,
      )
      capGrad.addColorStop(0, '#FF5C4B')
      capGrad.addColorStop(1, PALETTE.dangerDark)
      ctx.fillStyle = capGrad
      ctx.beginPath()
      ctx.arc(c.x + c.w / 2, c.y + 15, c.w / 2 + 1, Math.PI, 0)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      ctx.fillStyle = PALETTE.cream
      ctx.beginPath()
      ctx.arc(c.x + c.w * 0.34, c.y + 9, 3.2, 0, Math.PI * 2)
      ctx.arc(c.x + c.w * 0.66, c.y + 10, 2.6, 0, Math.PI * 2)
      ctx.fill()
    } else if (c.kind === 'shrink') {
      const cx = c.x + c.w / 2
      const cy = c.y + c.h / 2 + bob * 0.8
      // Azure aura
      ctx.fillStyle = 'rgba(56, 189, 248, 0.32)'
      ctx.beginPath()
      ctx.arc(cx, cy, c.w * 0.82, 0, Math.PI * 2)
      ctx.fill()
      // Cork & neck
      ctx.fillStyle = '#C98A4B'
      ctx.fillRect(cx - 4, cy - 16, 8, 6)
      ctx.strokeStyle = PALETTE.ink
      ctx.lineWidth = 2.2
      ctx.strokeRect(cx - 4, cy - 16, 8, 6)
      // Glowing blue shrink potion flask
      const flaskGrad = ctx.createRadialGradient(cx - 3, cy - 2, 2, cx, cy + 2, 13)
      flaskGrad.addColorStop(0, '#BAE6FD')
      flaskGrad.addColorStop(0.55, '#38BDF8')
      flaskGrad.addColorStop(1, '#0284C7')
      ctx.fillStyle = flaskGrad
      ctx.beginPath()
      ctx.arc(cx, cy + 2, 11.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = PALETTE.ink
      ctx.lineWidth = 2.6
      ctx.stroke()
      // Mini downward arrow inside flask
      ctx.fillStyle = PALETTE.cream
      ctx.font = '900 12px system-ui, -apple-system, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('↓', cx, cy + 3)
    } else if (c.kind === 'crown') {
      const cy = c.y + bob
      // Radiant victory aura
      const aura = ctx.createRadialGradient(
        c.x + c.w / 2,
        cy + c.h / 2,
        4,
        c.x + c.w / 2,
        cy + c.h / 2,
        c.w * 1.1,
      )
      aura.addColorStop(0, 'rgba(255, 236, 128, 0.72)')
      aura.addColorStop(1, 'rgba(255, 236, 128, 0)')
      ctx.fillStyle = aura
      ctx.beginPath()
      ctx.arc(c.x + c.w / 2, cy + c.h / 2, c.w * 1.1, 0, Math.PI * 2)
      ctx.fill()

      const crownGrad = ctx.createLinearGradient(c.x, cy, c.x, cy + c.h)
      crownGrad.addColorStop(0, PALETTE.goldLight)
      crownGrad.addColorStop(0.55, PALETTE.gold)
      crownGrad.addColorStop(1, PALETTE.goldDeep)
      ctx.fillStyle = crownGrad
      ctx.beginPath()
      ctx.moveTo(c.x, cy + c.h)
      ctx.lineTo(c.x + 2, cy + 8)
      ctx.lineTo(c.x + c.w * 0.28, cy + 20)
      ctx.lineTo(c.x + c.w * 0.5, cy)
      ctx.lineTo(c.x + c.w * 0.72, cy + 20)
      ctx.lineTo(c.x + c.w - 2, cy + 8)
      ctx.lineTo(c.x + c.w, cy + c.h)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = PALETTE.ink
      ctx.lineWidth = 3
      ctx.stroke()

      // Crown jewels
      ctx.fillStyle = PALETTE.danger
      ctx.beginPath()
      ctx.arc(c.x + c.w * 0.5, cy + c.h - 9, 4, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }
}

function drawDoor(ctx: CanvasRenderingContext2D, state: GameState, ambientTime: number): void {
  const d = state.door
  if (!d.visible) return

  ctx.save()

  // Warm inviting light glow behind unlocked door
  if (!d.locked) {
    const glow = ctx.createRadialGradient(
      d.x + d.w / 2,
      d.y + d.h / 2,
      8,
      d.x + d.w / 2,
      d.y + d.h / 2,
      54,
    )
    glow.addColorStop(0, 'rgba(255, 240, 175, 0.52)')
    glow.addColorStop(1, 'rgba(255, 240, 175, 0)')
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(d.x + d.w / 2, d.y + d.h / 2, 54, 0, Math.PI * 2)
    ctx.fill()
  }

  // Subtle lean & comedic running legs + sneakers when Stage 2 / 20 door escapes!
  const runningBounce = d.hasLegs ? Math.abs(Math.sin(d.legPhase)) * -5 : 0
  if (d.hasLegs) {
    const swing = Math.sin(d.legPhase) * 13
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 4.5
    ctx.lineCap = 'round'

    // Left leg & sneaker
    const lx = d.x + 12 + swing
    const ly = d.y + d.h + 13
    ctx.beginPath()
    ctx.moveTo(d.x + 14, d.y + d.h - 2 + runningBounce)
    ctx.lineTo(lx, ly)
    ctx.stroke()
    ctx.fillStyle = PALETTE.danger
    ctx.beginPath()
    ctx.ellipse(lx - 3, ly, 6.5, 4, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 2
    ctx.stroke()

    // Right leg & sneaker
    const rx = d.x + d.w - 12 - swing
    const ry = d.y + d.h + 13
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 4.5
    ctx.beginPath()
    ctx.moveTo(d.x + d.w - 14, d.y + d.h - 2 + runningBounce)
    ctx.lineTo(rx, ry)
    ctx.stroke()
    ctx.fillStyle = PALETTE.danger
    ctx.beginPath()
    ctx.ellipse(rx - 3, ry, 6.5, 4, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 2
    ctx.stroke()

    // Speed lines trailing behind fleeing door
    ctx.strokeStyle = 'rgba(255, 248, 235, 0.75)'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.moveTo(d.x + d.w + 6, d.y + 14)
    ctx.lineTo(d.x + d.w + 26, d.y + 14)
    ctx.moveTo(d.x + d.w + 10, d.y + 30)
    ctx.lineTo(d.x + d.w + 34, d.y + 30)
    ctx.moveTo(d.x + d.w + 6, d.y + 46)
    ctx.lineTo(d.x + d.w + 22, d.y + 46)
    ctx.stroke()
  }

  ctx.translate(0, runningBounce)

  // Drop shadow on wall
  ctx.fillStyle = 'rgba(35, 22, 19, 0.25)'
  ctx.fillRect(d.x + 4, d.y + 3, d.w, d.h)

  // Architectural outer doorframe with stone lintel cap
  ctx.fillStyle = d.locked ? '#5E5652' : PALETTE.doorWood
  ctx.fillRect(d.x - 3, d.y - 5, d.w + 6, 8)
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 2.5
  ctx.strokeRect(d.x - 3, d.y - 5, d.w + 6, 8)

  ctx.fillStyle = d.locked ? '#6F6560' : PALETTE.doorWood
  ctx.fillRect(d.x, d.y, d.w, d.h)

  // Recessed illuminated door panel
  const innerGrad = ctx.createLinearGradient(d.x, d.y, d.x + d.w, d.y + d.h)
  if (d.locked) {
    innerGrad.addColorStop(0, '#A79B94')
    innerGrad.addColorStop(1, '#7D716B')
  } else {
    innerGrad.addColorStop(0, PALETTE.doorGlow)
    innerGrad.addColorStop(1, '#F2D8A3')
  }
  ctx.fillStyle = innerGrad
  ctx.fillRect(d.x + 6, d.y + 6, d.w - 12, d.h - 6)

  // Subtle recessed wood panel lines
  ctx.strokeStyle = d.locked ? 'rgba(35, 22, 19, 0.35)' : 'rgba(133, 66, 41, 0.4)'
  ctx.lineWidth = 2
  ctx.strokeRect(d.x + 10, d.y + 11, d.w - 20, 18)
  ctx.strokeRect(d.x + 10, d.y + 34, d.w - 20, 20)

  // Outer door border
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 3
  ctx.strokeRect(d.x, d.y, d.w, d.h)

  // Stage 17 cracked doorframe feedback on bonk 1-2, or wide-open smashed splinters on bonk 3!
  if (d.bonkCount && d.bonkCount > 0 && !d.smashed) {
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 2.4
    ctx.beginPath()
    ctx.moveTo(d.x, d.y + 10)
    ctx.lineTo(d.x + 12, d.y + 16)
    ctx.lineTo(d.x + 7, d.y + 26)
    if (d.bonkCount >= 2) {
      ctx.moveTo(d.x + d.w, d.y + 14)
      ctx.lineTo(d.x + d.w - 13, d.y + 22)
      ctx.lineTo(d.x + d.w - 8, d.y + 34)
    }
    ctx.stroke()
  }

  // Golden brass knob with specular highlight (or lock padlock!)
  if (d.locked) {
    // Iron lock chain bar
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(d.x + 2, d.y + d.h * 0.55)
    ctx.lineTo(d.x + d.w - 2, d.y + d.h * 0.55)
    ctx.stroke()
    ctx.fillStyle = PALETTE.danger
    ctx.fillRect(d.x + d.w / 2 - 7, d.y + d.h * 0.55 - 6, 14, 13)
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 2
    ctx.strokeRect(d.x + d.w / 2 - 7, d.y + d.h * 0.55 - 6, 14, 13)
  } else {
    const kx = d.x + d.w - 11
    const ky = d.y + d.h * 0.56
    const gleam = 0.85 + Math.sin(ambientTime * 5) * 0.15
    ctx.fillStyle = PALETTE.gold
    ctx.beginPath()
    ctx.arc(kx, ky, 4.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = `rgba(255, 255, 255, ${gleam})`
    ctx.beginPath()
    ctx.arc(kx - 1.3, ky - 1.3, 1.5, 0, Math.PI * 2)
    ctx.fill()
  }

  // Smug cheeky troll face on runaway door!
  if (d.hasLegs || d.runTriggered) {
    const fx = d.x + d.w / 2
    const fy = d.y + 23
    // Sly half-lidded eyes
    ctx.fillStyle = PALETTE.ink
    ctx.beginPath()
    ctx.arc(fx - 7, fy, 3.2, 0, Math.PI * 2)
    ctx.arc(fx + 7, fy, 3.2, 0, Math.PI * 2)
    ctx.fill()
    // Mischievous angled eyebrows
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 2.4
    ctx.beginPath()
    ctx.moveTo(fx - 12, fy - 6)
    ctx.lineTo(fx - 3, fy - 3)
    ctx.moveTo(fx + 12, fy - 6)
    ctx.lineTo(fx + 3, fy - 3)
    ctx.stroke()
    // Wide smug grin
    ctx.beginPath()
    ctx.arc(fx, fy + 5, 8, 0.12 * Math.PI, 0.88 * Math.PI)
    ctx.stroke()
  }

  ctx.restore()
}

function drawHazards(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  lang: Lang,
  reducedMotion: boolean,
  ambientTime: number,
): void {
  for (const h of state.hazards) {
    if (!h.active && !h.landed) continue
    ctx.save()

    if (h.kind === 'spike-up' || h.kind === 'decoy-spike') {
      drawMetallicSpikeRow(ctx, h.x, h.y, h.w, h.h, 'up')
    } else if (h.kind === 'spike-down' || h.kind === 'spike-ceiling-drop') {
      drawMetallicSpikeRow(ctx, h.x, h.y, h.w, h.h, 'down')
    } else if (h.kind === 'fake-banner') {
      drawFakeVictoryBanner(ctx, h, lang, reducedMotion)
    } else if (h.kind === 'anvil') {
      drawHeavyAnvil(ctx, h)
    } else if (h.kind === 'saw') {
      drawMetallicSaw(ctx, h, reducedMotion, ambientTime)
    } else if (h.kind === 'fake-door-trap') {
      drawFakeDoorTrap(ctx, h, lang)
    }

    ctx.restore()
  }
}

function drawFakeVictoryBanner(
  ctx: CanvasRenderingContext2D,
  h: GameState['hazards'][number],
  lang: Lang,
  reducedMotion: boolean,
): void {
  // Ground anticipation shadow growing as banner plummets!
  const groundY = (h.landY ?? FLOOR_Y - h.h) + h.h
  const distFromGround = Math.max(0, groundY - (h.y + h.h))
  const shadowRatio = Math.max(0.2, 1 - distFromGround / 460)
  ctx.fillStyle = `rgba(35, 22, 19, ${0.38 * shadowRatio})`
  ctx.beginPath()
  ctx.ellipse(
    h.x + h.w / 2,
    groundY + 2,
    (h.w * 0.48) * shadowRatio,
    7 * shadowRatio,
    0,
    0,
    Math.PI * 2,
  )
  ctx.fill()

  const cx = h.x + h.w / 2
  const cy = h.y + h.h / 2
  // Cheeky crooked tilt while falling, snaps crooked-solid on impact!
  const tilt = reducedMotion
    ? 0
    : h.landed
      ? -0.028
      : h.triggered
        ? Math.min(0.11, h.vy * 0.00014)
        : 0

  ctx.translate(cx, cy)
  ctx.rotate(tilt)

  const bx = -h.w / 2
  const by = -h.h / 2

  // Twin steel suspension rods/chains extending upward (matching AAA key art!)
  if (!h.landed || h.triggered) {
    const rodH = Math.max(240, cy + 120)
    for (const rx of [bx + 20, bx + h.w - 28]) {
      ctx.fillStyle = PALETTE.steelMid
      ctx.fillRect(rx, by - rodH, 8, rodH + 4)
      ctx.fillStyle = PALETTE.steelLight
      ctx.fillRect(rx + 1.5, by - rodH, 2.5, rodH + 4)
      ctx.strokeStyle = PALETTE.ink
      ctx.lineWidth = 2.4
      ctx.strokeRect(rx, by - rodH, 8, rodH + 4)
    }
  }

  // Heavy cast shadow
  ctx.fillStyle = 'rgba(35, 22, 19, 0.35)'
  ctx.beginPath()
  ctx.roundRect(bx + 6, by + 8, h.w, h.h, 10)
  ctx.fill()

  // Gilded heavy trophy plaque
  const grad = ctx.createLinearGradient(0, by, 0, by + h.h)
  grad.addColorStop(0, PALETTE.goldLight)
  grad.addColorStop(0.5, PALETTE.gold)
  grad.addColorStop(1, PALETTE.goldDeep)
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.roundRect(bx, by, h.w, h.h, 10)
  ctx.fill()

  // Inner embossed plaque border
  ctx.strokeStyle = PALETTE.cream
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.roundRect(bx + 6, by + 6, h.w - 12, h.h - 12, 6)
  ctx.stroke()

  // Thick dark ink outline
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 4.5
  ctx.beginPath()
  ctx.roundRect(bx, by, h.w, h.h, 10)
  ctx.stroke()

  // Corner iron rivets
  ctx.fillStyle = PALETTE.ink
  for (const rx of [bx + 13, bx + h.w - 13]) {
    for (const ry of [by + 13, by + h.h - 13]) {
      ctx.beginPath()
      ctx.arc(rx, ry, 3, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  // Bold celebratory text ("STAGE CLEAR!" or "NOT YET!")
  const textKey = h.labelKey ?? 'calloutFakeClear'
  ctx.fillStyle = PALETTE.ink
  ctx.font = `900 ${h.w < 140 ? 18 : 22}px system-ui, -apple-system, sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(COPY[lang][textKey], 0, 1, h.w - 22)
}

function drawHeavyAnvil(ctx: CanvasRenderingContext2D, h: GameState['hazards'][number]): void {
  // Ground shadow
  const groundY = (h.landY ?? FLOOR_Y - h.h) + h.h
  const dist = Math.max(0, groundY - (h.y + h.h))
  const s = Math.max(0.25, 1 - dist / 460)
  ctx.fillStyle = `rgba(35, 22, 19, ${0.35 * s})`
  ctx.beginPath()
  ctx.ellipse(h.x + h.w / 2, groundY + 2, (h.w * 0.5) * s, 6 * s, 0, 0, Math.PI * 2)
  ctx.fill()

  // Forged iron body
  const bodyGrad = ctx.createLinearGradient(h.x, h.y, h.x + h.w, h.y + h.h)
  bodyGrad.addColorStop(0, '#6B7280')
  bodyGrad.addColorStop(0.5, '#434852')
  bodyGrad.addColorStop(1, '#262930')
  ctx.fillStyle = bodyGrad
  ctx.fillRect(h.x + 4, h.y + 14, h.w - 8, h.h - 14)

  // Top anvil lip
  ctx.fillStyle = '#858E9E'
  ctx.beginPath()
  ctx.roundRect(h.x - 6, h.y, h.w + 12, 18, 4)
  ctx.fill()

  // Specular metallic highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
  ctx.fillRect(h.x - 2, h.y + 3, h.w + 4, 4)

  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 3
  ctx.strokeRect(h.x + 4, h.y + 14, h.w - 8, h.h - 14)
  ctx.beginPath()
  ctx.roundRect(h.x - 6, h.y, h.w + 12, 18, 4)
  ctx.stroke()

  ctx.fillStyle = PALETTE.cream
  ctx.font = '900 16px system-ui, -apple-system, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('10T', h.x + h.w / 2, h.y + 42)
}

function drawMetallicSaw(
  ctx: CanvasRenderingContext2D,
  h: GameState['hazards'][number],
  reducedMotion: boolean,
  ambientTime: number,
): void {
  // Recessed dark rail groove on floor
  if (h.minX !== undefined && h.maxX !== undefined) {
    ctx.fillStyle = 'rgba(35, 22, 19, 0.55)'
    ctx.beginPath()
    ctx.roundRect(h.minX, FLOOR_Y - 3, h.maxX - h.minX + h.w, 6, 3)
    ctx.fill()
  }

  const cx = h.x + h.w / 2
  const cy = h.y + h.h / 2
  const r = h.w / 2 + 2
  ctx.translate(cx, cy)
  if (!reducedMotion) {
    ctx.rotate(ambientTime * 16)
  }

  // Metallic outer blade with 12 curved saw teeth
  const bladeGrad = ctx.createRadialGradient(-4, -4, 3, 0, 0, r)
  bladeGrad.addColorStop(0, PALETTE.steelLight)
  bladeGrad.addColorStop(0.65, PALETTE.steelMid)
  bladeGrad.addColorStop(1, PALETTE.steelDark)
  ctx.fillStyle = bladeGrad
  ctx.beginPath()
  const teeth = 12
  for (let i = 0; i < teeth * 2; i++) {
    const rad = i % 2 === 0 ? r : r * 0.68
    const ang = (Math.PI * i) / teeth
    const px = Math.cos(ang) * rad
    const py = Math.sin(ang) * rad
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 2.5
  ctx.stroke()

  // Crimson danger core ring
  ctx.fillStyle = PALETTE.danger
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.4, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 2
  ctx.stroke()

  // Center bolt
  ctx.fillStyle = PALETTE.cream
  ctx.beginPath()
  ctx.arc(0, 0, 4, 0, Math.PI * 2)
  ctx.fill()
}

function drawFakeDoorTrap(
  ctx: CanvasRenderingContext2D,
  h: GameState['hazards'][number],
  lang: Lang,
): void {
  ctx.fillStyle = PALETTE.danger
  ctx.beginPath()
  ctx.roundRect(h.x, h.y, h.w, h.h, 6)
  ctx.fill()
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 3.5
  ctx.stroke()
  // Jaws / spikes framing fake door
  ctx.fillStyle = PALETTE.cream
  ctx.font = '900 17px system-ui, -apple-system, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(COPY[lang].calloutFakeDoor, h.x + h.w / 2, h.y + h.h / 2)
}

function drawMetallicSpikeRow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  dir: 'up' | 'down',
): void {
  const step = 18
  const count = Math.max(1, Math.floor(w / step))
  const sw = w / count

  // Metallic riveted base plate
  ctx.fillStyle = PALETTE.steelDark
  const baseH = 5
  const baseY = dir === 'up' ? y + h - baseH : y
  ctx.fillRect(x, baseY, w, baseH)

  for (let i = 0; i < count; i++) {
    const sx = x + i * sw
    const midX = sx + sw / 2
    const tipY = dir === 'up' ? y : y + h
    const rootY = dir === 'up' ? y + h - 2 : y + 2

    // Lit left metallic bevel
    ctx.fillStyle = PALETTE.steelLight
    ctx.beginPath()
    ctx.moveTo(sx, rootY)
    ctx.lineTo(midX, tipY)
    ctx.lineTo(midX, rootY)
    ctx.closePath()
    ctx.fill()

    // Shaded crimson-steel right bevel (instant danger read!)
    ctx.fillStyle = PALETTE.danger
    ctx.beginPath()
    ctx.moveTo(midX, tipY)
    ctx.lineTo(sx + sw, rootY)
    ctx.lineTo(midX, rootY)
    ctx.closePath()
    ctx.fill()

    // Sharp dark outline
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 2.2
    ctx.beginPath()
    ctx.moveTo(sx, rootY)
    ctx.lineTo(midX, tipY)
    ctx.lineTo(sx + sw, rootY)
    ctx.closePath()
    ctx.stroke()
  }
}

function drawShadow(ctx: CanvasRenderingContext2D, state: GameState): void {
  const s = state.shadow
  if (!s) return
  ctx.save()
  ctx.globalAlpha = 0.72
  ctx.fillStyle = '#3B282E'
  ctx.beginPath()
  ctx.roundRect(s.x, s.y, s.w, s.h, 6)
  ctx.fill()
  ctx.strokeStyle = PALETTE.goldLight
  ctx.lineWidth = 2.5
  ctx.stroke()
  // Glowing golden mirror eyes
  ctx.fillStyle = PALETTE.goldLight
  ctx.beginPath()
  ctx.arc(s.x + 9, s.y + 11, 3.2, 0, Math.PI * 2)
  ctx.arc(s.x + 19, s.y + 11, 3.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawDeathGhost(
  ctx: CanvasRenderingContext2D,
  ghost: NonNullable<GameState['deathGhost']>,
): void {
  ctx.save()
  const cx = ghost.x + ghost.w / 2
  const cy = ghost.y + ghost.h / 2
  ctx.translate(cx, cy)
  ctx.rotate(ghost.facing * -0.18)

  const rx = -ghost.w / 2
  const ry = -ghost.h / 2

  // High-impact red-flash cube body with X_X face
  ctx.fillStyle = PALETTE.danger
  ctx.beginPath()
  ctx.roundRect(rx - 2, ry - 2, ghost.w + 4, ghost.h + 4, 7)
  ctx.fill()

  ctx.fillStyle = PALETTE.ink
  ctx.beginPath()
  ctx.roundRect(rx, ry, ghost.w, ghost.h, 6)
  ctx.fill()

  // Crisp X_X eyes
  ctx.strokeStyle = PALETTE.cream
  ctx.lineWidth = 2.6
  ctx.lineCap = 'round'
  const ey = ry + ghost.h * 0.38
  for (const ex of [rx + ghost.w * 0.31, rx + ghost.w * 0.69]) {
    const d = ghost.w * 0.11
    ctx.beginPath()
    ctx.moveTo(ex - d, ey - d)
    ctx.lineTo(ex + d, ey + d)
    ctx.moveTo(ex + d, ey - d)
    ctx.lineTo(ex - d, ey + d)
    ctx.stroke()
  }

  // Dizzy wavy mouth
  ctx.beginPath()
  ctx.arc(0, ry + ghost.h * 0.72, ghost.w * 0.13, Math.PI, 0)
  ctx.stroke()

  ctx.restore()
}

function drawPlayer(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  ambientTime: number,
  titleMode: boolean,
  reducedMotion: boolean,
): void {
  const p = state.player
  ctx.save()

  const cx = p.x + p.w / 2
  const bottomY = p.gravityDir === 1 ? p.y + p.h : p.y

  // Ground contact shadow
  if (p.onGround && p.gravityDir === 1) {
    ctx.fillStyle = 'rgba(35, 22, 19, 0.25)'
    ctx.beginPath()
    ctx.ellipse(cx, bottomY + 1, p.w * 0.48 * p.squashX, 4, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  // Golden respawn pop-in halo
  if (state.respawnPopTimer > 0) {
    const rProg = 1 - state.respawnPopTimer / 0.22
    ctx.save()
    ctx.globalAlpha = (1 - rProg) * 0.85
    ctx.strokeStyle = PALETTE.goldLight
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(cx, p.y + p.h / 2, p.w * (0.55 + rProg * 0.75), 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  ctx.translate(cx, bottomY)

  // Subtle dynamic velocity lean & stride bob
  const speedRatio = Math.max(-1, Math.min(1, p.vx / 290))
  const runLean = reducedMotion ? 0 : speedRatio * 0.085
  const strideBob =
    !reducedMotion && p.onGround && Math.abs(p.vx) > 40
      ? Math.abs(Math.sin(ambientTime * 22)) * -2.2
      : 0

  ctx.translate(0, strideBob)
  ctx.rotate(runLean)
  ctx.scale(p.squashX, p.squashY * p.gravityDir)

  const rx = -p.w / 2
  const ry = -p.h

  // 1. Flowing crimson scarf/muffler tail trailing behind the hero!
  const scarfDir = -p.facing
  const scarfWave1 = reducedMotion ? 0 : Math.sin(ambientTime * 14 + p.x * 0.05) * (2.5 + Math.abs(speedRatio) * 3.2)
  const scarfWave2 = reducedMotion ? 0 : Math.cos(ambientTime * 16 + p.x * 0.05) * (3.2 + Math.abs(speedRatio) * 3.8)
  const tailLen = p.w * (0.48 + Math.abs(speedRatio) * 0.34)
  const neckY = ry + p.h * 0.72
  const neckX = scarfDir > 0 ? rx + p.w - 2 : rx + 2

  ctx.save()
  ctx.fillStyle = PALETTE.danger
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 2.2
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(neckX, neckY - 3)
  ctx.quadraticCurveTo(
    neckX + scarfDir * tailLen * 0.5,
    neckY - 4 + scarfWave1,
    neckX + scarfDir * tailLen,
    neckY - 1 + scarfWave2,
  )
  ctx.lineTo(neckX + scarfDir * (tailLen * 0.86), neckY + 4 + scarfWave2 * 0.8)
  ctx.quadraticCurveTo(
    neckX + scarfDir * tailLen * 0.45,
    neckY + 5 + scarfWave1 * 0.8,
    neckX,
    neckY + 4,
  )
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()

  // 2. Cute cartoon stubby running feet (and panicked waving arms matching AAA key art!)
  const stridePhase = reducedMotion ? 0 : ambientTime * 20
  const running = Math.abs(p.vx) > 25 && p.onGround
  const leftFootY = running ? Math.sin(stridePhase) * 2.4 : !p.onGround ? -2 : 0
  const rightFootY = running ? -Math.sin(stridePhase) * 2.4 : !p.onGround ? 1.5 : 0
  ctx.fillStyle = PALETTE.ink
  ctx.beginPath()
  ctx.ellipse(rx + p.w * 0.28, leftFootY, p.w * 0.14, 3.2, 0, 0, Math.PI * 2)
  ctx.ellipse(rx + p.w * 0.72, rightFootY, p.w * 0.14, 3.2, 0, 0, Math.PI * 2)
  ctx.fill()

  if (p.surprisedTimer > 0) {
    const wave = reducedMotion ? 0 : Math.sin(ambientTime * 34) * 4
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 3.2
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(rx + 1, ry + p.h * 0.56)
    ctx.lineTo(rx - 7, ry + p.h * 0.34 + wave)
    ctx.moveTo(rx + p.w - 1, ry + p.h * 0.56)
    ctx.lineTo(rx + p.w + 7, ry + p.h * 0.34 - wave)
    ctx.stroke()
  }

  // 3. Chunky glossy charcoal-obsidian cube hero matching AAA key art!
  const bodyGrad = ctx.createLinearGradient(rx, ry, rx + p.w, 0)
  bodyGrad.addColorStop(0, '#444650')
  bodyGrad.addColorStop(0.55, '#25262C')
  bodyGrad.addColorStop(1, '#14151A')
  ctx.fillStyle = bodyGrad
  ctx.beginPath()
  ctx.roundRect(rx, ry, p.w, p.h, 6.5)
  ctx.fill()

  // Diagonal glossy highlight bevel on top-left corner
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)'
  ctx.beginPath()
  ctx.roundRect(rx + 3, ry + 3, p.w * 0.58, p.h * 0.24, 3.5)
  ctx.fill()

  // Crisp cream inner rim & bold ink outline
  ctx.strokeStyle = PALETTE.cream
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(rx + 2, ry + 2, p.w - 4, p.h - 4, 4.5)
  ctx.stroke()

  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 2.6
  ctx.beginPath()
  ctx.roundRect(rx, ry, p.w, p.h, 6.5)
  ctx.stroke()

  // Snug crimson muffler collar wrap near bottom of cube
  ctx.fillStyle = PALETTE.danger
  ctx.fillRect(rx + 1.5, neckY - 2, p.w - 3, 5.5)
  ctx.fillStyle = PALETTE.goldLight
  ctx.fillRect(rx + 4, neckY, p.w - 8, 1.5)
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 1.6
  ctx.strokeRect(rx + 1.5, neckY - 2, p.w - 3, 5.5)

  // 4. Smart eye pupil tracking (tracks nearby active hazards, or door/velocity!)
  let targetDx = p.facing * 60
  let targetDy = p.vy * 0.08
  if (titleMode) {
    targetDx = Math.sin(ambientTime * 2.2) * 80
    targetDy = Math.cos(ambientTime * 1.7) * 35
  } else {
    let closestDist = 210
    for (const h of state.hazards) {
      if (!h.active || (h.solidWhenLanded && h.landed)) continue
      const hx = h.x + h.w / 2 - cx
      const hy = h.y + h.h / 2 - (p.y + p.h / 2)
      const dist = Math.hypot(hx, hy)
      if (dist < closestDist) {
        closestDist = dist
        targetDx = hx
        targetDy = hy
      }
    }
    if (closestDist >= 210 && state.door.visible) {
      targetDx = state.door.x + state.door.w / 2 - cx
      targetDy = state.door.y + state.door.h / 2 - (p.y + p.h / 2)
    }
  }
  const len = Math.max(1, Math.hypot(targetDx, targetDy))
  const lookX = (targetDx / len) * 2.8
  const lookY = (targetDy / len) * 2.2
  const eyeY = ry + p.h * 0.36
  const leftEyeX = rx + p.w * 0.31 + lookX * 0.55
  const rightEyeX = rx + p.w * 0.69 + lookX * 0.55

  if (p.surprisedTimer > 0) {
    // Surprised O_O eyes + raised panic brows + gasped mouth + flying comic sweat drops!
    const eyeR = p.w * 0.17
    ctx.fillStyle = PALETTE.cream
    ctx.beginPath()
    ctx.arc(leftEyeX, eyeY, eyeR, 0, Math.PI * 2)
    ctx.arc(rightEyeX, eyeY, eyeR, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = PALETTE.ink
    ctx.beginPath()
    ctx.arc(leftEyeX + lookX * 0.35, eyeY + lookY * 0.35, p.w * 0.055, 0, Math.PI * 2)
    ctx.arc(rightEyeX + lookX * 0.35, eyeY + lookY * 0.35, p.w * 0.055, 0, Math.PI * 2)
    ctx.fill()

    // Raised panicked eyebrows
    ctx.strokeStyle = PALETTE.cream
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(leftEyeX - 4, eyeY - eyeR - 1.5)
    ctx.lineTo(leftEyeX + 3, eyeY - eyeR - 3.5)
    ctx.moveTo(rightEyeX - 3, eyeY - eyeR - 3.5)
    ctx.lineTo(rightEyeX + 4, eyeY - eyeR - 1.5)
    ctx.stroke()

    // Open O gasp mouth
    ctx.fillStyle = PALETTE.danger
    ctx.strokeStyle = PALETTE.cream
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.ellipse(rx + p.w / 2 + lookX * 0.35, ry + p.h * 0.61, p.w * 0.11, p.w * 0.1, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()

    // Comic flying sweat drops!
    const sweatShift = (0.75 - Math.min(0.75, p.surprisedTimer)) * 18
    const sx = rx + (p.facing > 0 ? -5 : p.w + 5)
    const sy = ry - 2 - sweatShift * 0.4
    ctx.fillStyle = '#6CE1FF'
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(sx, sy - 6)
    ctx.quadraticCurveTo(sx + 5, sy + 2, sx, sy + 5)
    ctx.quadraticCurveTo(sx - 5, sy + 2, sx, sy - 6)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  } else {
    const blinkCycle = ambientTime % 3.4
    const isBlinking = !reducedMotion && blinkCycle > 3.28

    if (isBlinking) {
      ctx.strokeStyle = PALETTE.cream
      ctx.lineWidth = 2.4
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(leftEyeX - 3, eyeY)
      ctx.lineTo(leftEyeX + 3, eyeY)
      ctx.moveTo(rightEyeX - 3, eyeY)
      ctx.lineTo(rightEyeX + 3, eyeY)
      ctx.stroke()
    } else {
      ctx.fillStyle = PALETTE.cream
      ctx.beginPath()
      ctx.arc(leftEyeX, eyeY, p.w * 0.13, 0, Math.PI * 2)
      ctx.arc(rightEyeX, eyeY, p.w * 0.13, 0, Math.PI * 2)
      ctx.fill()

      ctx.fillStyle = PALETTE.ink
      ctx.beginPath()
      ctx.arc(leftEyeX + lookX * 0.5, eyeY + lookY * 0.45, p.w * 0.06, 0, Math.PI * 2)
      ctx.arc(rightEyeX + lookX * 0.5, eyeY + lookY * 0.45, p.w * 0.06, 0, Math.PI * 2)
      ctx.fill()

      // Tiny specular eye glint
      ctx.fillStyle = '#FFFFFF'
      ctx.beginPath()
      ctx.arc(leftEyeX + lookX * 0.5 - 1.2, eyeY + lookY * 0.45 - 1.2, 1.1, 0, Math.PI * 2)
      ctx.arc(rightEyeX + lookX * 0.5 - 1.2, eyeY + lookY * 0.45 - 1.2, 1.1, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  ctx.restore()
}

function drawParticles(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  reducedMotion: boolean,
): void {
  const limit = reducedMotion ? 4 : state.particles.length
  for (let i = 0; i < Math.min(limit, state.particles.length); i++) {
    const pt = state.particles[i]
    const alpha = Math.max(0, Math.min(1, pt.life / pt.maxLife))
    ctx.save()
    ctx.globalAlpha = alpha

    if (pt.shape === 'ring') {
      ctx.strokeStyle = pt.color
      ctx.lineWidth = Math.max(1.5, 4 * alpha)
      ctx.beginPath()
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2)
      ctx.stroke()
    } else if (pt.shape === 'dust') {
      ctx.fillStyle = pt.color
      ctx.beginPath()
      ctx.arc(pt.x, pt.y, pt.size * (0.65 + (1 - alpha) * 0.5), 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.translate(pt.x, pt.y)
      if (pt.rot !== undefined) ctx.rotate(pt.rot)
      ctx.fillStyle = pt.color
      ctx.fillRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size)
      if (pt.shape === 'shard') {
        ctx.strokeStyle = 'rgba(255, 248, 235, 0.35)'
        ctx.lineWidth = 1
        ctx.strokeRect(-pt.size / 2, -pt.size / 2, pt.size, pt.size)
      }
    }
    ctx.restore()
  }
}

function drawCallouts(ctx: CanvasRenderingContext2D, state: GameState, lang: Lang): void {
  const c = COPY[lang]
  for (const co of state.callouts) {
    const label = c[co.key]
    ctx.save()
    ctx.globalAlpha = Math.max(0, Math.min(1, co.life / co.maxLife))
    ctx.font = '900 18px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 5
    ctx.strokeStyle = PALETTE.ink
    ctx.strokeText(label, co.x, co.y)
    ctx.fillStyle = co.color === '#D93829' ? '#FFE678' : co.color
    ctx.fillText(label, co.x, co.y)
    ctx.restore()
  }
}

function drawRoastPopups(ctx: CanvasRenderingContext2D, state: GameState, lang: Lang): void {
  const c = COPY[lang]
  for (const rp of state.roastPopups) {
    const label = c.deathRoasts[rp.reasonKey] ?? c.deathReasons[rp.reasonKey] ?? rp.reasonKey
    const age = rp.maxLife - rp.life
    const popScale = age < 0.08 ? 0.6 + (age / 0.08) * 0.55 : age < 0.16 ? 1.15 - ((age - 0.08) / 0.08) * 0.15 : 1
    const alpha = Math.max(0, Math.min(1, rp.life / 0.32))

    ctx.save()
    ctx.translate(rp.x, rp.y)
    ctx.scale(popScale, popScale)
    ctx.globalAlpha = alpha

    ctx.font = '900 18px system-ui, -apple-system, sans-serif'
    const textW = ctx.measureText(label).width
    const padX = 14
    const boxW = textW + padX * 2
    const boxH = 34

    // Comic angled roast badge
    ctx.rotate(-0.04)
    ctx.fillStyle = PALETTE.ink
    ctx.beginPath()
    ctx.roundRect(-boxW / 2 + 3, -boxH / 2 + 4, boxW, boxH, 9)
    ctx.fill()

    ctx.fillStyle = PALETTE.danger
    ctx.beginPath()
    ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 9)
    ctx.fill()

    ctx.strokeStyle = PALETTE.cream
    ctx.lineWidth = 2.5
    ctx.stroke()

    // Little comic pointer tail at bottom
    ctx.fillStyle = PALETTE.danger
    ctx.beginPath()
    ctx.moveTo(-6, boxH / 2 - 1)
    ctx.lineTo(0, boxH / 2 + 8)
    ctx.lineTo(6, boxH / 2 - 1)
    ctx.closePath()
    ctx.fill()

    ctx.fillStyle = PALETTE.cream
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, 0, 1)

    ctx.restore()
  }
}

function drawFloatingStageTitle(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  lang: Lang,
  viewW: number,
  viewH: number,
  isPortrait: boolean,
): void {
  const meta = COPY[lang].stages[state.stage.id]
  if (!meta) return

  const cx = viewW / 2
  const compactTopRow = viewW < 880 || isPortrait
  const titleText = `1-${state.stage.id} · ${meta.title}`
  const displayTitle = lang === 'en' ? titleText.toUpperCase() : titleText
  // Spoiler-free design: reveal witty roast/clue ribbon ONLY after 1+ deaths on this stage!
  const stageDeaths = state.progress.deathsByStage[state.stage.id] ?? 0
  const showHintRibbon = stageDeaths >= 1
  const hintText = meta.hint

  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  const titleFontSize = compactTopRow ? 14 : 16
  const hintFontSize = compactTopRow ? 11.5 : 12.5
  const titleFont = `900 ${titleFontSize}px "Arial Rounded MT Bold", system-ui, -apple-system, sans-serif`
  const hintFont = `800 ${hintFontSize}px "Arial Rounded MT Bold", system-ui, -apple-system, sans-serif`

  ctx.font = titleFont
  const measuredTitleW = ctx.measureText(displayTitle).width
  const maxPlaqueW = compactTopRow
    ? Math.min(350, viewW - 24)
    : Math.min(430, Math.max(220, viewW - 600))
  const plaqueW = Math.min(maxPlaqueW, Math.max(190, measuredTitleW + 42))
  const plaqueH = compactTopRow ? 32 : 35
  const plaqueY = compactTopRow ? 62 : 10
  const plaqueX = cx - plaqueW / 2

  if (showHintRibbon) {
    ctx.font = hintFont
    const measuredHintW = ctx.measureText(hintText).width
    const maxRibbonW = Math.min(Math.max(plaqueW + 40, 260), viewW - 44)
    const ribbonW = Math.min(maxRibbonW, Math.max(150, measuredHintW + 30))
    const ribbonH = compactTopRow ? 23 : 24
    const ribbonY = plaqueY + plaqueH + 1
    const ribbonX = cx - ribbonW / 2

    // 1. Hanging Crimson Subtitle Ribbon (revealed ONLY after 1+ deaths!)
    const tailW = 13
    ctx.fillStyle = PALETTE.dangerDark
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 2.5
    ctx.lineJoin = 'round'

    ctx.beginPath()
    ctx.moveTo(ribbonX + 4, ribbonY + 4)
    ctx.lineTo(ribbonX - tailW, ribbonY + 4)
    ctx.lineTo(ribbonX - tailW + 5, ribbonY + ribbonH / 2 + 2)
    ctx.lineTo(ribbonX - tailW, ribbonY + ribbonH + 2)
    ctx.lineTo(ribbonX + 4, ribbonY + ribbonH + 2)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    ctx.beginPath()
    ctx.moveTo(ribbonX + ribbonW - 4, ribbonY + 4)
    ctx.lineTo(ribbonX + ribbonW + tailW, ribbonY + 4)
    ctx.lineTo(ribbonX + ribbonW + tailW - 5, ribbonY + ribbonH / 2 + 2)
    ctx.lineTo(ribbonX + ribbonW + tailW, ribbonY + ribbonH + 2)
    ctx.lineTo(ribbonX + ribbonW - 4, ribbonY + ribbonH + 2)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    ctx.fillStyle = PALETTE.ink
    ctx.beginPath()
    ctx.roundRect(ribbonX, ribbonY + 3, ribbonW, ribbonH, 7)
    ctx.fill()

    const ribGrad = ctx.createLinearGradient(0, ribbonY, 0, ribbonY + ribbonH)
    ribGrad.addColorStop(0, '#E84632')
    ribGrad.addColorStop(1, PALETTE.dangerDark)
    ctx.fillStyle = ribGrad
    ctx.beginPath()
    ctx.roundRect(ribbonX, ribbonY, ribbonW, ribbonH, 7)
    ctx.fill()
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 2.5
    ctx.stroke()

    ctx.font = hintFont
    ctx.fillStyle = PALETTE.ink
    ctx.fillText(hintText, cx, ribbonY + ribbonH / 2 + 2, ribbonW - 18)
    ctx.fillStyle = PALETTE.cream
    ctx.fillText(hintText, cx, ribbonY + ribbonH / 2 + 0.5, ribbonW - 18)
  }

  // 2. Main Sculpted Parchment & Gold-Wood Stage Plaque
  // Hard 3D ink thickness shadow
  ctx.fillStyle = PALETTE.ink
  ctx.beginPath()
  ctx.roundRect(plaqueX, plaqueY + 4, plaqueW, plaqueH, 11)
  ctx.fill()

  // Warm parchment board gradient
  const boardGrad = ctx.createLinearGradient(0, plaqueY, 0, plaqueY + plaqueH)
  boardGrad.addColorStop(0, PALETTE.plaqueTop)
  boardGrad.addColorStop(1, PALETTE.plaqueBot)
  ctx.fillStyle = boardGrad
  ctx.beginPath()
  ctx.roundRect(plaqueX, plaqueY, plaqueW, plaqueH, 11)
  ctx.fill()

  // Inner carved amber-wood trim & top gloss shine
  ctx.strokeStyle = PALETTE.plaqueTrim
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(plaqueX + 3.5, plaqueY + 3.5, plaqueW - 7, plaqueH - 7, 8)
  ctx.stroke()

  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)'
  ctx.beginPath()
  ctx.roundRect(plaqueX + 12, plaqueY + 4, plaqueW - 24, 4, 2)
  ctx.fill()

  // Thick dark ink outline
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.roundRect(plaqueX, plaqueY, plaqueW, plaqueH, 11)
  ctx.stroke()

  // Tiny brass corner rivets
  ctx.fillStyle = PALETTE.gold
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 1.4
  for (const rx of [plaqueX + 10, plaqueX + plaqueW - 10]) {
    ctx.beginPath()
    ctx.arc(rx, plaqueY + plaqueH / 2, 2.8, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }

  // Bold cartoon stage title inside plaque
  ctx.font = titleFont
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)'
  ctx.fillText(displayTitle, cx, plaqueY + plaqueH / 2 + 2, plaqueW - 34)
  ctx.fillStyle = PALETTE.ink
  ctx.fillText(displayTitle, cx, plaqueY + plaqueH / 2 + 0.5, plaqueW - 34)

  ctx.restore()
  void viewH
}

function drawSoftVignette(ctx: CanvasRenderingContext2D, viewW: number, viewH: number): void {
  const rad = Math.max(viewW, viewH) * 0.72
  const grad = ctx.createRadialGradient(
    viewW / 2,
    viewH * 0.45,
    rad * 0.45,
    viewW / 2,
    viewH * 0.5,
    rad,
  )
  grad.addColorStop(0, 'rgba(35, 18, 12, 0)')
  grad.addColorStop(1, 'rgba(35, 18, 12, 0.18)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, viewW, viewH)
}
