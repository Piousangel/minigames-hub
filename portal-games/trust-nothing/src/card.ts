import { COPY, getWorstTrap } from './i18n'
import { STAGES } from './stages'
import type { GameProgress, Lang } from './types'

const STORAGE_KEY = 'trust_nothing_portal_v1'

export function loadProgressSafe(): GameProgress {
  const fallback: GameProgress = {
    clearedStages: [],
    totalDeaths: 0,
    deathsByStage: {},
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<GameProgress>
    return {
      clearedStages: Array.isArray(parsed.clearedStages)
        ? parsed.clearedStages.filter((n) => typeof n === 'number')
        : [],
      totalDeaths: typeof parsed.totalDeaths === 'number' ? parsed.totalDeaths : 0,
      deathsByStage:
        parsed.deathsByStage && typeof parsed.deathsByStage === 'object'
          ? parsed.deathsByStage
          : {},
    }
  } catch {
    return fallback
  }
}

export function saveProgressSafe(progress: GameProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress))
  } catch {
    // Incognito / sandboxed iframe — safely ignore
  }
}

function getDeathRank(lang: Lang, totalDeaths: number): string {
  const c = COPY[lang]
  if (totalDeaths === 0) return c.cardRankClean
  if (totalDeaths < 8) return c.cardRankMild
  if (totalDeaths < 25) return c.cardRankHigh
  return c.cardRankChaos
}

export function renderDeathCardPngDataUrl(
  lang: Lang,
  progress: GameProgress,
): string {
  const w = 540
  const h = 960
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''

  const c = COPY[lang]
  const worst = getWorstTrap(progress.deathsByStage)

  // 1. Dramatic warm poster sunset gradient
  const grad = ctx.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, '#FCE6B6')
  grad.addColorStop(0.45, '#F2BE72')
  grad.addColorStop(0.82, '#C8643A')
  grad.addColorStop(1, '#5D2416')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  // 2. Retro sunburst rays radiating behind emblem
  ctx.save()
  ctx.translate(w / 2, 232)
  ctx.fillStyle = 'rgba(255, 248, 224, 0.24)'
  const rays = 14
  for (let i = 0; i < rays; i++) {
    const a1 = (Math.PI * 2 * i) / rays
    const a2 = a1 + Math.PI / rays
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, 620, a1, a2)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()

  // 3. Poster outer frame & inner gold hairline
  ctx.strokeStyle = '#231613'
  ctx.lineWidth = 14
  ctx.strokeRect(18, 18, w - 36, h - 36)
  ctx.strokeStyle = '#F5B807'
  ctx.lineWidth = 4
  ctx.strokeRect(32, 32, w - 64, h - 64)

  // 4. Masthead badge + bold stacked poster typography
  ctx.fillStyle = '#231613'
  ctx.beginPath()
  ctx.roundRect(w / 2 - 140, 52, 280, 32, 999)
  ctx.fill()
  ctx.fillStyle = '#FFE678'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 14px system-ui, -apple-system, sans-serif'
  ctx.fillText(c.cardHeadline, w / 2, 69, 250)

  // Extruded poster title
  ctx.font = '900 54px system-ui, -apple-system, sans-serif'
  ctx.fillStyle = '#231613'
  ctx.fillText(c.gameTitle, w / 2 + 4, 134 + 5, 456)
  ctx.strokeStyle = '#231613'
  ctx.lineWidth = 10
  ctx.lineJoin = 'round'
  ctx.strokeText(c.gameTitle, w / 2, 134, 456)
  ctx.fillStyle = '#FFF8EB'
  ctx.fillText(c.gameTitle, w / 2, 134, 456)

  // 5. Centerpiece Emblem: Skull Crest + Shocked Cube Mascot
  ctx.save()
  ctx.translate(w / 2, 240)
  // Medallion ring
  ctx.fillStyle = '#231613'
  ctx.beginPath()
  ctx.arc(0, 0, 68, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#E03726'
  ctx.beginPath()
  ctx.arc(0, 0, 59, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#FFE678'
  ctx.lineWidth = 3.5
  ctx.beginPath()
  ctx.arc(0, 0, 52, 0, Math.PI * 2)
  ctx.stroke()

  // Shocked cube inside medallion
  ctx.fillStyle = '#231613'
  ctx.beginPath()
  ctx.roundRect(-30, -30, 60, 60, 10)
  ctx.fill()
  ctx.strokeStyle = '#FFF8EB'
  ctx.lineWidth = 3
  ctx.strokeRect(-26, -26, 52, 52)
  // X_X or O_O eyes depending on deaths
  if (progress.totalDeaths > 0) {
    ctx.strokeStyle = '#FFF8EB'
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    for (const ex of [-11, 11]) {
      ctx.beginPath()
      ctx.moveTo(ex - 6, -12)
      ctx.lineTo(ex + 6, 0)
      ctx.moveTo(ex + 6, -12)
      ctx.lineTo(ex - 6, 0)
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.arc(0, 15, 7, Math.PI, 0)
    ctx.stroke()
  } else {
    ctx.fillStyle = '#FFF8EB'
    ctx.beginPath()
    ctx.arc(-11, -6, 8, 0, Math.PI * 2)
    ctx.arc(11, -6, 8, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#231613'
    ctx.beginPath()
    ctx.arc(-9, -6, 3.5, 0, Math.PI * 2)
    ctx.arc(13, -6, 3.5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  // Dynamic Rank ribbon beneath medallion
  const rank = getDeathRank(lang, progress.totalDeaths)
  ctx.fillStyle = '#231613'
  ctx.beginPath()
  ctx.roundRect(76, 318, w - 152, 34, 8)
  ctx.fill()
  ctx.fillStyle = '#FFE678'
  ctx.font = '900 15px system-ui, -apple-system, sans-serif'
  ctx.fillText(rank, w / 2, 336, w - 170)

  // 6. Bold Stat Cards
  const clearedCount = progress.clearedStages.length
  drawPosterStat(ctx, 52, 372, 208, 114, c.clearedLabel.toUpperCase(), `${clearedCount}/${STAGES.length}`, '#2E9652')
  drawPosterStat(ctx, 280, 372, 208, 114, c.deathsLabel.toUpperCase(), `${progress.totalDeaths}`, '#E03726')

  // 7. Worst Betrayal Stamp Panel
  ctx.save()
  ctx.fillStyle = '#FFF8EB'
  ctx.beginPath()
  ctx.roundRect(52, 504, 436, 114, 12)
  ctx.fill()
  ctx.strokeStyle = '#231613'
  ctx.lineWidth = 4.5
  ctx.stroke()

  // Angled crimson rubber stamp tag in top corner
  ctx.save()
  ctx.translate(158, 508)
  ctx.rotate(-0.08)
  ctx.fillStyle = '#E03726'
  ctx.beginPath()
  ctx.roundRect(-84, -15, 168, 28, 6)
  ctx.fill()
  ctx.strokeStyle = '#231613'
  ctx.lineWidth = 2.5
  ctx.stroke()
  ctx.fillStyle = '#FFF8EB'
  ctx.font = '900 12px system-ui, -apple-system, sans-serif'
  ctx.fillText(c.cardStampWorst, 0, 0, 152)
  ctx.restore()

  ctx.fillStyle = '#231613'
  ctx.font = '900 24px system-ui, -apple-system, sans-serif'
  const worstLine = worst
    ? `${c.stageLabel} ${worst.stageId} · ${c.stages[worst.stageId]?.title ?? ''} (${worst.count})`
    : c.noDeathsYet
  ctx.fillText(worstLine, w / 2, 572, 404)
  ctx.restore()

  // 8. 4x5 Gold-Stamped Progress Matrix
  const cols = 5
  const tileW = 76
  const tileH = 52
  const gap = 12
  const startX = (w - (cols * tileW + (cols - 1) * gap)) / 2
  const startY = 640

  for (let i = 0; i < STAGES.length; i++) {
    const id = i + 1
    const col = i % cols
    const row = Math.floor(i / cols)
    const tx = startX + col * (tileW + gap)
    const ty = startY + row * (tileH + gap)
    const cleared = progress.clearedStages.includes(id)
    const deaths = progress.deathsByStage[id] ?? 0

    ctx.fillStyle = cleared ? '#F5B807' : deaths > 0 ? '#E8B88A' : '#FFF8EB'
    ctx.beginPath()
    ctx.roundRect(tx, ty, tileW, tileH, 8)
    ctx.fill()
    ctx.strokeStyle = '#231613'
    ctx.lineWidth = 3
    ctx.stroke()

    ctx.fillStyle = '#231613'
    ctx.font = '900 18px system-ui, -apple-system, sans-serif'
    ctx.fillText(String(id), tx + tileW / 2, ty + (deaths > 0 ? 20 : 27))

    if (deaths > 0) {
      ctx.fillStyle = cleared ? '#5E2414' : '#9A1F14'
      ctx.font = '800 11px system-ui, -apple-system, sans-serif'
      ctx.fillText(`×${deaths}`, tx + tileW / 2, ty + 39)
    } else if (cleared) {
      ctx.fillStyle = '#5E2414'
      ctx.font = '900 11px system-ui, -apple-system, sans-serif'
      ctx.fillText('★', tx + tileW / 2, ty + 40)
    }
  }

  // 9. Poster Footer
  ctx.fillStyle = '#FFE678'
  ctx.font = '900 14px system-ui, -apple-system, sans-serif'
  ctx.fillText(c.cardFooter, w / 2, 906, 440)

  return canvas.toDataURL('image/png')
}

function drawPosterStat(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  accent: string,
): void {
  // Chunky 3D shadow
  ctx.fillStyle = '#231613'
  ctx.beginPath()
  ctx.roundRect(x + 4, y + 5, w, h, 12)
  ctx.fill()

  ctx.fillStyle = '#FFF8EB'
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, 12)
  ctx.fill()
  ctx.strokeStyle = '#231613'
  ctx.lineWidth = 4
  ctx.stroke()

  ctx.fillStyle = accent
  ctx.font = '900 14px system-ui, -apple-system, sans-serif'
  ctx.fillText(label, x + w / 2, y + 28)

  ctx.fillStyle = '#231613'
  ctx.font = '900 46px system-ui, -apple-system, sans-serif'
  ctx.fillText(value, x + w / 2, y + 76)
}
