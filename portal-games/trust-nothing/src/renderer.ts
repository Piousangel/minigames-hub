import { COPY } from './i18n'
import { WORLD_H, WORLD_W } from './stages'
import type { GameState, Lang, Platform } from './types'

const PALETTE = {
  sandTop: '#F7E9C8',
  sandBottom: '#EBD3A2',
  duneFar: '#E3C58D',
  duneNear: '#D9B679',
  terracotta: '#B85D3B',
  terracottaTop: '#D4764E',
  ink: '#231917',
  cream: '#FFF8EB',
  danger: '#D93829',
  gold: '#F2B705',
  goldLight: '#FFE066',
  ice: '#9ED8DB',
  iceTop: '#D4F2F4',
  sticky: '#59334B',
  stickyTop: '#7D4B6B',
  spring: '#E07A22',
  doorWood: '#5C2E1F',
  doorInner: '#FFF4DC',
  switchGreen: '#2D8A4E',
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  lang: Lang,
  reducedMotion: boolean,
): void {
  ctx.save()

  // Subtle screen shake on death / heavy impact (disabled for reduced motion)
  if (!reducedMotion && state.screenShake > 0.2) {
    const sx = Math.sin(state.elapsedRunMs * 0.17) * state.screenShake * 0.7
    const sy = Math.cos(state.elapsedRunMs * 0.23) * state.screenShake * 0.7
    ctx.translate(sx, sy)
  }

  drawDesertBackdrop(ctx, state)
  drawStageHeaderBadge(ctx, state, lang)
  drawPlatforms(ctx, state, lang, reducedMotion)
  drawSwitches(ctx, state, lang)
  drawCollectibles(ctx, state)
  drawDoor(ctx, state)
  drawHazards(ctx, state, lang, reducedMotion)
  if (state.shadow && state.shadow.active) {
    drawShadow(ctx, state)
  }
  if (state.player.alive) {
    drawPlayer(ctx, state)
  }
  drawParticles(ctx, state, reducedMotion)
  drawCallouts(ctx, state, lang)

  // Stage 9 subtle left-wall hint arrow after 3.5s or 1 death on stage 9
  if (
    state.stage.mechanic === 'backwards-exit' &&
    (state.elapsedStageSec > 2.5 || (state.progress.deathsByStage[9] ?? 0) > 0)
  ) {
    ctx.save()
    ctx.globalAlpha = 0.42
    ctx.fillStyle = PALETTE.ink
    ctx.font = '700 18px system-ui, -apple-system, sans-serif'
    ctx.fillText('←', 16, 398)
    ctx.restore()
  }

  ctx.restore()
}

function drawDesertBackdrop(ctx: CanvasRenderingContext2D, state: GameState): void {
  const grad = ctx.createLinearGradient(0, 0, 0, WORLD_H)
  grad.addColorStop(0, PALETTE.sandTop)
  grad.addColorStop(1, PALETTE.sandBottom)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, WORLD_W, WORLD_H)

  // Minimal desert sun
  ctx.fillStyle = 'rgba(255, 248, 235, 0.55)'
  ctx.beginPath()
  ctx.arc(790, 108, 46, 0, Math.PI * 2)
  ctx.fill()

  // Soft geometric dunes
  ctx.fillStyle = PALETTE.duneFar
  ctx.beginPath()
  ctx.moveTo(0, 410)
  ctx.quadraticCurveTo(220, 325, 470, 385)
  ctx.quadraticCurveTo(720, 435, WORLD_W, 355)
  ctx.lineTo(WORLD_W, WORLD_H)
  ctx.lineTo(0, WORLD_H)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = PALETTE.duneNear
  ctx.beginPath()
  ctx.moveTo(0, 440)
  ctx.quadraticCurveTo(310, 370, 620, 420)
  ctx.quadraticCurveTo(810, 450, WORLD_W, 395)
  ctx.lineTo(WORLD_W, WORLD_H)
  ctx.lineTo(0, WORLD_H)
  ctx.closePath()
  ctx.fill()

  // Subtle stage watermark in background
  ctx.fillStyle = 'rgba(35, 25, 23, 0.055)'
  ctx.font = '900 120px system-ui, -apple-system, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(String(state.stage.id).padStart(2, '0'), WORLD_W / 2, 230)
  ctx.textAlign = 'left'
}

function drawStageHeaderBadge(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  lang: Lang,
): void {
  const meta = COPY[lang].stages[state.stage.id]
  if (!meta) return
  ctx.save()
  ctx.fillStyle = 'rgba(35, 25, 23, 0.78)'
  ctx.font = '800 22px system-ui, -apple-system, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(`${COPY[lang].stageLabel} ${state.stage.id} — ${meta.title}`, WORLD_W / 2, 34)
  ctx.fillStyle = 'rgba(35, 25, 23, 0.62)'
  ctx.font = '700 17px system-ui, -apple-system, sans-serif'
  ctx.fillText(meta.hint, WORLD_W / 2, 58)
  ctx.restore()
}

function drawPlatforms(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  lang: Lang,
  reducedMotion: boolean,
): void {
  for (const pl of state.platforms) {
    if (pl.gone) continue
    drawPlatform(ctx, pl, state.stage.id, lang, reducedMotion)
  }
}

function drawPlatform(
  ctx: CanvasRenderingContext2D,
  pl: Platform,
  stageId: number,
  lang: Lang,
  reducedMotion: boolean,
): void {
  ctx.save()
  if (pl.kind === 'invisible') {
    const a = pl.alpha ?? 0
    if (a <= 0.02) {
      ctx.restore()
      return
    }
    ctx.globalAlpha = a
    ctx.fillStyle = PALETTE.cream
    ctx.strokeStyle = PALETTE.terracotta
    ctx.lineWidth = 3
    ctx.setLineDash([8, 6])
    ctx.fillRect(pl.x, pl.y, pl.w, pl.h)
    ctx.strokeRect(pl.x, pl.y, pl.w, pl.h)
    ctx.restore()
    return
  }

  if (pl.kind === 'ui-badge') {
    ctx.fillStyle = PALETTE.ink
    ctx.beginPath()
    ctx.roundRect(pl.x, pl.y, pl.w, pl.h, 8)
    ctx.fill()
    ctx.strokeStyle = PALETTE.gold
    ctx.lineWidth = 3
    ctx.stroke()

    ctx.fillStyle = PALETTE.cream
    ctx.font = '900 18px system-ui, -apple-system, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(`${COPY[lang].stageLabel} ${stageId}`, pl.x + pl.w / 2, pl.y + pl.h / 2 + 1)
    ctx.restore()
    return
  }

  let body = PALETTE.terracotta
  let top = PALETTE.terracottaTop
  if (pl.kind === 'ice') {
    body = PALETTE.ice
    top = PALETTE.iceTop
  } else if (pl.kind === 'sticky') {
    body = PALETTE.sticky
    top = PALETTE.stickyTop
  } else if (pl.kind === 'spring') {
    body = PALETTE.spring
    top = PALETTE.goldLight
  } else if (pl.kind === 'vanish' && pl.triggered && !reducedMotion) {
    ctx.translate(Math.sin((pl.timer ?? 0) * 65) * 3, 0)
  }

  ctx.fillStyle = body
  ctx.fillRect(pl.x, pl.y, pl.w, pl.h)

  // Top highlight strip
  ctx.fillStyle = top
  ctx.fillRect(pl.x, pl.y, pl.w, Math.min(8, pl.h))

  // Spring coil detail
  if (pl.kind === 'spring') {
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 2.5
    ctx.beginPath()
    for (let sx = pl.x + 14; sx < pl.x + pl.w - 10; sx += 24) {
      ctx.moveTo(sx, pl.y + 8)
      ctx.lineTo(sx + 10, pl.y + pl.h - 4)
      ctx.lineTo(sx + 20, pl.y + 8)
    }
    ctx.stroke()
  }

  // Subtle crack lines on triggered collapse/vanish
  if ((pl.kind === 'collapse' || pl.kind === 'vanish') && pl.triggered) {
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(pl.x + pl.w * 0.3, pl.y)
    ctx.lineTo(pl.x + pl.w * 0.4, pl.y + 14)
    ctx.lineTo(pl.x + pl.w * 0.35, pl.y + 26)
    ctx.stroke()
  }

  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 3
  ctx.strokeRect(pl.x, pl.y, pl.w, pl.h)
  ctx.restore()
}

function drawSwitches(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  lang: Lang,
): void {
  for (const sw of state.switches) {
    ctx.save()
    const isSkip = sw.id === 'skip-btn'
    const pressOffset = sw.pressed ? 6 : 0
    ctx.fillStyle = isSkip
      ? PALETTE.danger
      : sw.pressed
        ? PALETTE.switchGreen
        : PALETTE.gold
    ctx.fillRect(sw.x, sw.y + pressOffset, sw.w, sw.h - pressOffset)
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 2.5
    ctx.strokeRect(sw.x, sw.y + pressOffset, sw.w, sw.h - pressOffset)

    if (isSkip) {
      ctx.fillStyle = PALETTE.ink
      ctx.font = '900 12px system-ui, -apple-system, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(
        lang === 'ko' ? '스킵 버튼' : 'SKIP STAGE',
        sw.x + sw.w / 2,
        sw.y - 6,
      )
    }
    ctx.restore()
  }
}

function drawCollectibles(ctx: CanvasRenderingContext2D, state: GameState): void {
  const bob = Math.sin(state.elapsedStageSec * 5.5) * 4

  for (const c of state.collectibles) {
    if (c.collected) continue
    if (c.kind === 'crown' && !state.stageFlags.doorRevealedCrown) continue

    ctx.save()
    if (c.kind === 'coin') {
      const cx = c.x + c.w / 2
      const cy = c.y + c.h / 2 + bob
      ctx.fillStyle = PALETTE.gold
      ctx.beginPath()
      ctx.arc(cx, cy, c.w / 2, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = PALETTE.ink
      ctx.lineWidth = 3
      ctx.stroke()
      ctx.fillStyle = PALETTE.goldLight
      ctx.beginPath()
      ctx.arc(cx - 3, cy - 3, 4, 0, Math.PI * 2)
      ctx.fill()
    } else if (c.kind === 'mushroom') {
      // Cute red-spotted mushroom
      ctx.fillStyle = PALETTE.cream
      ctx.fillRect(c.x + 8, c.y + 14, c.w - 16, c.h - 14)
      ctx.strokeStyle = PALETTE.ink
      ctx.lineWidth = 2.5
      ctx.strokeRect(c.x + 8, c.y + 14, c.w - 16, c.h - 14)

      ctx.fillStyle = PALETTE.danger
      ctx.beginPath()
      ctx.arc(c.x + c.w / 2, c.y + 15, c.w / 2, Math.PI, 0)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()

      ctx.fillStyle = PALETTE.cream
      ctx.beginPath()
      ctx.arc(c.x + c.w * 0.36, c.y + 9, 3, 0, Math.PI * 2)
      ctx.arc(c.x + c.w * 0.65, c.y + 10, 2.5, 0, Math.PI * 2)
      ctx.fill()
    } else if (c.kind === 'crown') {
      const cy = c.y + bob
      ctx.fillStyle = PALETTE.gold
      ctx.beginPath()
      ctx.moveTo(c.x, cy + c.h)
      ctx.lineTo(c.x + 3, cy + 8)
      ctx.lineTo(c.x + c.w * 0.28, cy + 20)
      ctx.lineTo(c.x + c.w * 0.5, cy)
      ctx.lineTo(c.x + c.w * 0.72, cy + 20)
      ctx.lineTo(c.x + c.w - 3, cy + 8)
      ctx.lineTo(c.x + c.w, cy + c.h)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = PALETTE.ink
      ctx.lineWidth = 3
      ctx.stroke()
    }
    ctx.restore()
  }
}

function drawDoor(ctx: CanvasRenderingContext2D, state: GameState): void {
  const d = state.door
  if (!d.visible) return

  ctx.save()
  // Cute running legs when escaping!
  if (d.hasLegs) {
    const swing = Math.sin(d.legPhase) * 10
    ctx.strokeStyle = PALETTE.ink
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(d.x + 12, d.y + d.h)
    ctx.lineTo(d.x + 12 + swing, d.y + d.h + 14)
    ctx.moveTo(d.x + d.w - 12, d.y + d.h)
    ctx.lineTo(d.x + d.w - 12 - swing, d.y + d.h + 14)
    ctx.stroke()
  }

  // Door frame
  ctx.fillStyle = d.locked ? '#7A6B63' : PALETTE.doorWood
  ctx.fillRect(d.x, d.y, d.w, d.h)
  ctx.fillStyle = d.locked ? '#B4A79E' : PALETTE.doorInner
  ctx.fillRect(d.x + 6, d.y + 6, d.w - 12, d.h - 6)
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 3
  ctx.strokeRect(d.x, d.y, d.w, d.h)

  // Knob or lock
  ctx.fillStyle = d.locked ? PALETTE.danger : PALETTE.gold
  ctx.beginPath()
  ctx.arc(d.x + d.w - 12, d.y + d.h * 0.55, 4, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.restore()
}

function drawHazards(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  lang: Lang,
  reducedMotion: boolean,
): void {
  for (const h of state.hazards) {
    if (!h.active && !h.landed) continue
    ctx.save()

    if (h.kind === 'spike-up') {
      drawSpikeRow(ctx, h.x, h.y, h.w, h.h, 'up')
    } else if (h.kind === 'spike-down' || h.kind === 'spike-ceiling-drop') {
      drawSpikeRow(ctx, h.x, h.y, h.w, h.h, 'down')
    } else if (h.kind === 'fake-banner') {
      ctx.fillStyle = PALETTE.gold
      ctx.fillRect(h.x, h.y, h.w, h.h)
      ctx.strokeStyle = PALETTE.ink
      ctx.lineWidth = 4
      ctx.strokeRect(h.x, h.y, h.w, h.h)
      ctx.fillStyle = PALETTE.ink
      ctx.font = '900 22px system-ui, -apple-system, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(COPY[lang].calloutFakeClear, h.x + h.w / 2, h.y + h.h / 2)
    } else if (h.kind === 'anvil') {
      ctx.fillStyle = '#4A474D'
      ctx.fillRect(h.x, h.y, h.w, h.h)
      ctx.fillStyle = '#6B6770'
      ctx.fillRect(h.x - 6, h.y, h.w + 12, 18)
      ctx.strokeStyle = PALETTE.ink
      ctx.lineWidth = 3
      ctx.strokeRect(h.x, h.y, h.w, h.h)
      ctx.strokeRect(h.x - 6, h.y, h.w + 12, 18)
      ctx.fillStyle = PALETTE.cream
      ctx.font = '900 13px system-ui, -apple-system, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('10T', h.x + h.w / 2, h.y + 48)
    } else if (h.kind === 'saw') {
      const cx = h.x + h.w / 2
      const cy = h.y + h.h / 2
      const r = h.w / 2
      ctx.translate(cx, cy)
      if (!reducedMotion) {
        ctx.rotate(state.elapsedStageSec * 14)
      }
      ctx.fillStyle = PALETTE.danger
      ctx.beginPath()
      const teeth = 10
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
      ctx.fillStyle = PALETTE.cream
      ctx.beginPath()
      ctx.arc(0, 0, 5, 0, Math.PI * 2)
      ctx.fill()
    } else if (h.kind === 'fake-door-trap') {
      ctx.fillStyle = PALETTE.danger
      ctx.fillRect(h.x, h.y, h.w, h.h)
      ctx.strokeStyle = PALETTE.ink
      ctx.lineWidth = 3
      ctx.strokeRect(h.x, h.y, h.w, h.h)
      ctx.fillStyle = PALETTE.cream
      ctx.font = '900 16px system-ui, -apple-system, sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(COPY[lang].calloutFakeDoor, h.x + h.w / 2, h.y + h.h / 2 + 5)
    }

    ctx.restore()
  }
}

function drawSpikeRow(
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
  ctx.fillStyle = PALETTE.danger
  ctx.strokeStyle = PALETTE.ink
  ctx.lineWidth = 2
  ctx.beginPath()
  for (let i = 0; i < count; i++) {
    const sx = x + i * sw
    if (dir === 'up') {
      ctx.moveTo(sx, y + h)
      ctx.lineTo(sx + sw / 2, y)
      ctx.lineTo(sx + sw, y + h)
    } else {
      ctx.moveTo(sx, y)
      ctx.lineTo(sx + sw / 2, y + h)
      ctx.lineTo(sx + sw, y)
    }
  }
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
}

function drawShadow(ctx: CanvasRenderingContext2D, state: GameState): void {
  const s = state.shadow
  if (!s) return
  ctx.save()
  ctx.globalAlpha = 0.6
  ctx.fillStyle = '#3B2F2F'
  ctx.fillRect(s.x, s.y, s.w, s.h)
  ctx.strokeStyle = PALETTE.cream
  ctx.lineWidth = 2
  ctx.strokeRect(s.x, s.y, s.w, s.h)
  // Glowing mirror eyes
  ctx.fillStyle = PALETTE.goldLight
  ctx.fillRect(s.x + 6, s.y + 8, 5, 5)
  ctx.fillRect(s.x + 17, s.y + 8, 5, 5)
  ctx.restore()
}

function drawPlayer(ctx: CanvasRenderingContext2D, state: GameState): void {
  const p = state.player
  ctx.save()

  const cx = p.x + p.w / 2
  const bottomY = p.gravityDir === 1 ? p.y + p.h : p.y
  ctx.translate(cx, bottomY)
  ctx.scale(p.squashX, p.squashY * p.gravityDir)

  const rx = -p.w / 2
  const ry = -p.h

  // Minimal expressive ink cube hero
  ctx.fillStyle = PALETTE.ink
  ctx.beginPath()
  ctx.roundRect(rx, ry, p.w, p.h, 5)
  ctx.fill()

  // Warm rim highlight
  ctx.strokeStyle = PALETTE.cream
  ctx.lineWidth = 2
  ctx.strokeRect(rx + 2, ry + 2, p.w - 4, p.h - 4)

  // Eyes tracking movement direction + surprised O_O on trap!
  const lookX = p.facing * 2.5
  const eyeY = ry + p.h * 0.36
  const leftEyeX = rx + p.w * 0.32 + lookX
  const rightEyeX = rx + p.w * 0.68 + lookX

  if (p.surprisedTimer > 0) {
    // Surprised wide eyes + small O mouth
    ctx.fillStyle = PALETTE.cream
    ctx.beginPath()
    ctx.arc(leftEyeX, eyeY, p.w * 0.14, 0, Math.PI * 2)
    ctx.arc(rightEyeX, eyeY, p.w * 0.14, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = PALETTE.ink
    ctx.beginPath()
    ctx.arc(leftEyeX, eyeY, p.w * 0.055, 0, Math.PI * 2)
    ctx.arc(rightEyeX, eyeY, p.w * 0.055, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = PALETTE.cream
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(rx + p.w / 2 + lookX * 0.5, ry + p.h * 0.7, p.w * 0.1, 0, Math.PI * 2)
    ctx.stroke()
  } else {
    // Expressive eyes looking where player moves
    ctx.fillStyle = PALETTE.cream
    ctx.beginPath()
    ctx.arc(leftEyeX, eyeY, p.w * 0.11, 0, Math.PI * 2)
    ctx.arc(rightEyeX, eyeY, p.w * 0.11, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = PALETTE.ink
    ctx.beginPath()
    ctx.arc(leftEyeX + p.facing * 1.5, eyeY, p.w * 0.055, 0, Math.PI * 2)
    ctx.arc(rightEyeX + p.facing * 1.5, eyeY, p.w * 0.055, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.restore()
}

function drawParticles(
  ctx: CanvasRenderingContext2D,
  state: GameState,
  reducedMotion: boolean,
): void {
  const maxCount = reducedMotion ? 4 : state.particles.length
  for (let i = 0; i < Math.min(maxCount, state.particles.length); i++) {
    const pt = state.particles[i]
    ctx.save()
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife)
    ctx.fillStyle = pt.color
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size)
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
    ctx.fillStyle = PALETTE.ink
    ctx.fillText(label, co.x + 1.5, co.y + 1.5)
    ctx.fillStyle = co.color
    ctx.fillText(label, co.x, co.y)
    ctx.restore()
  }
}
