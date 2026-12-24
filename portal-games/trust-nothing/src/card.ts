import { COPY, getWorstTrap } from './i18n'
import { STAGES } from './stages'
import type { GameProgress, Lang } from './types'

const STORAGE_KEY = 'trust_nothing_portal_v1'

export function loadProgressSafe(): GameProgress {
  const fallback: GameProgress = {
    clearedStages: [],
    totalDeaths: 0,
    deathsByStage: {},
    bestTimeMs: null,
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
      bestTimeMs: typeof parsed.bestTimeMs === 'number' ? parsed.bestTimeMs : null,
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

  // Warm desert poster background
  const grad = ctx.createLinearGradient(0, 0, 0, h)
  grad.addColorStop(0, '#F7E9C8')
  grad.addColorStop(1, '#E6C68C')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  // Outer terracotta border
  ctx.strokeStyle = '#231917'
  ctx.lineWidth = 10
  ctx.strokeRect(24, 24, w - 48, h - 48)
  ctx.strokeStyle = '#B85D3B'
  ctx.lineWidth = 4
  ctx.strokeRect(36, 36, w - 72, h - 72)

  // Header
  ctx.fillStyle = '#231917'
  ctx.textAlign = 'center'
  ctx.font = '900 18px system-ui, -apple-system, sans-serif'
  ctx.fillText(c.cardHeadline, w / 2, 92)

  ctx.font = '900 46px system-ui, -apple-system, sans-serif'
  ctx.fillText(c.gameTitle, w / 2, 152)

  // Cute surprised cube mascot
  const mx = w / 2 - 42
  const my = 190
  ctx.fillStyle = '#231917'
  ctx.beginPath()
  ctx.roundRect(mx, my, 84, 84, 14)
  ctx.fill()
  ctx.fillStyle = '#FFF8EB'
  ctx.beginPath()
  ctx.arc(mx + 27, my + 32, 11, 0, Math.PI * 2)
  ctx.arc(mx + 57, my + 32, 11, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#231917'
  ctx.beginPath()
  ctx.arc(mx + 27, my + 32, 4.5, 0, Math.PI * 2)
  ctx.arc(mx + 57, my + 32, 4.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#FFF8EB'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.arc(mx + 42, my + 60, 8, 0, Math.PI * 2)
  ctx.stroke()

  // Stat cards
  const clearedCount = progress.clearedStages.length
  drawStatBox(ctx, 58, 312, 200, 118, c.clearedLabel.toUpperCase(), `${clearedCount}/${STAGES.length}`)
  drawStatBox(ctx, 282, 312, 200, 118, c.deathsLabel.toUpperCase(), `${progress.totalDeaths}`)

  // Worst trap box (spoiler-free: stage number + title only!)
  ctx.fillStyle = '#FFF8EB'
  ctx.fillRect(58, 454, 424, 112)
  ctx.strokeStyle = '#231917'
  ctx.lineWidth = 4
  ctx.strokeRect(58, 454, 424, 112)

  ctx.fillStyle = '#B85D3B'
  ctx.font = '800 16px system-ui, -apple-system, sans-serif'
  ctx.fillText(c.worstTrapLabel.toUpperCase(), w / 2, 490)

  ctx.fillStyle = '#231917'
  ctx.font = '900 24px system-ui, -apple-system, sans-serif'
  const worstLine = worst
    ? `${c.stageLabel} ${worst.stageId} · ${c.stages[worst.stageId]?.title ?? ''} (${worst.count}💀)`
    : c.noDeathsYet
  ctx.fillText(worstLine, w / 2, 534)

  // 20-stage grid (spoiler-free progress tiles)
  const cols = 5
  const tileW = 72
  const tileH = 52
  const gap = 14
  const startX = (w - (cols * tileW + (cols - 1) * gap)) / 2
  const startY = 598

  for (let i = 0; i < STAGES.length; i++) {
    const id = i + 1
    const col = i % cols
    const row = Math.floor(i / cols)
    const tx = startX + col * (tileW + gap)
    const ty = startY + row * (tileH + gap)
    const cleared = progress.clearedStages.includes(id)
    const deaths = progress.deathsByStage[id] ?? 0

    ctx.fillStyle = cleared ? '#B85D3B' : deaths > 0 ? '#E8C59E' : '#FFF8EB'
    ctx.fillRect(tx, ty, tileW, tileH)
    ctx.strokeStyle = '#231917'
    ctx.lineWidth = 3
    ctx.strokeRect(tx, ty, tileW, tileH)

    ctx.fillStyle = cleared ? '#FFF8EB' : '#231917'
    ctx.font = '900 18px system-ui, -apple-system, sans-serif'
    ctx.fillText(String(id), tx + tileW / 2, ty + 32)
  }

  // Footer
  ctx.fillStyle = '#5C2E1F'
  ctx.font = '800 15px system-ui, -apple-system, sans-serif'
  ctx.fillText(c.cardFooter, w / 2, 902)

  return canvas.toDataURL('image/png')
}

function drawStatBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
): void {
  ctx.fillStyle = '#FFF8EB'
  ctx.fillRect(x, y, w, h)
  ctx.strokeStyle = '#231917'
  ctx.lineWidth = 4
  ctx.strokeRect(x, y, w, h)

  ctx.fillStyle = '#B85D3B'
  ctx.font = '800 15px system-ui, -apple-system, sans-serif'
  ctx.fillText(label, x + w / 2, y + 36)

  ctx.fillStyle = '#231917'
  ctx.font = '900 42px system-ui, -apple-system, sans-serif'
  ctx.fillText(value, x + w / 2, y + 88)
}
