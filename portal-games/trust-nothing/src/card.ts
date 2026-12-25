import { computeRankGrade, COPY, formatDurationMs, getWorstTrap } from './i18n'
import { STAGES } from './stages'
import type { ChallengeMode, GameProgress, Lang, MedalTier } from './types'

const STORAGE_KEY = 'trust_nothing_portal_v1'

export function loadProgressSafe(): GameProgress {
  const fallback: GameProgress = {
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
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<GameProgress>
    const clearedStages = Array.isArray(parsed.clearedStages)
      ? parsed.clearedStages.filter((n) => typeof n === 'number')
      : []
    const medalByStage: Record<number, MedalTier> = {}
    if (parsed.medalByStage && typeof parsed.medalByStage === 'object') {
      for (const [k, v] of Object.entries(parsed.medalByStage)) {
        if (v === 'gold' || v === 'silver' || v === 'bronze' || v === 'none') {
          medalByStage[Number(k)] = v
        }
      }
    }
    return {
      clearedStages,
      totalDeaths: typeof parsed.totalDeaths === 'number' ? parsed.totalDeaths : 0,
      deathsByStage:
        parsed.deathsByStage && typeof parsed.deathsByStage === 'object'
          ? parsed.deathsByStage
          : {},
      bestTimeByStage:
        parsed.bestTimeByStage && typeof parsed.bestTimeByStage === 'object'
          ? parsed.bestTimeByStage
          : {},
      medalByStage,
      bestRunMs: typeof parsed.bestRunMs === 'number' ? parsed.bestRunMs : null,
      bestRunDeaths: typeof parsed.bestRunDeaths === 'number' ? parsed.bestRunDeaths : null,
      zeroTrustUnlocked:
        Boolean(parsed.zeroTrustUnlocked) || clearedStages.length >= STAGES.length,
      zeroTrustBestStreak:
        typeof parsed.zeroTrustBestStreak === 'number' ? parsed.zeroTrustBestStreak : 0,
      zeroTrustBestRunMs:
        typeof parsed.zeroTrustBestRunMs === 'number' ? parsed.zeroTrustBestRunMs : null,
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

function getRankColors(grade: 'S' | 'A' | 'B' | 'C'): { bg: string; rim: string; text: string } {
  if (grade === 'S') return { bg: '#F5B807', rim: '#FFF2A8', text: '#24130C' }
  if (grade === 'A') return { bg: '#2E9652', rim: '#B8F7CB', text: '#FFF9EC' }
  if (grade === 'B') return { bg: '#3B82F6', rim: '#BFDBFE', text: '#FFF9EC' }
  return { bg: '#D93221', rim: '#FECACA', text: '#FFF9EC' }
}

export function renderDeathCardPngDataUrl(
  lang: Lang,
  progress: GameProgress,
  elapsedRunMs = 0,
  mode: ChallengeMode = 'normal',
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
  const displayRunMs = elapsedRunMs > 0 ? elapsedRunMs : (progress.bestRunMs ?? 0)
  const rankGrade = computeRankGrade(progress, displayRunMs)
  const rankStyle = getRankColors(rankGrade)

  // 1. Dramatic warm poster sunset gradient (deep crimson twilight in Zero-Trust Mode)
  const grad = ctx.createLinearGradient(0, 0, 0, h)
  if (mode === 'zero-trust') {
    grad.addColorStop(0, '#F6B882')
    grad.addColorStop(0.42, '#D86342')
    grad.addColorStop(0.82, '#7D221E')
    grad.addColorStop(1, '#2D0E0D')
  } else {
    grad.addColorStop(0, '#FCE6B6')
    grad.addColorStop(0.45, '#F2BE72')
    grad.addColorStop(0.82, '#C8643A')
    grad.addColorStop(1, '#5D2416')
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  // 2. Retro sunburst rays radiating behind emblem
  ctx.save()
  ctx.translate(w / 2, 224)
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
  ctx.roundRect(w / 2 - 165, 50, 330, 32, 999)
  ctx.fill()
  ctx.fillStyle = '#FFE678'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '900 13.5px system-ui, -apple-system, sans-serif'
  const headerText =
    mode === 'zero-trust' ? `${c.modeZeroTrustBadge} · ${c.cardHeadline}` : c.cardHeadline
  ctx.fillText(headerText, w / 2, 67, 304)

  ctx.font = '900 52px system-ui, -apple-system, sans-serif'
  ctx.fillStyle = '#231613'
  ctx.fillText(c.gameTitle, w / 2 + 4, 128 + 5, 456)
  ctx.strokeStyle = '#231613'
  ctx.lineWidth = 10
  ctx.lineJoin = 'round'
  ctx.strokeText(c.gameTitle, w / 2, 128, 456)
  ctx.fillStyle = '#FFF8EB'
  ctx.fillText(c.gameTitle, w / 2, 128, 456)

  // 5. Centerpiece Emblem (Cube Mascot + Crimson Scarf + Stamped S/A/B/C Rank Seal!)
  ctx.save()
  ctx.translate(w / 2 - 58, 232)
  ctx.fillStyle = '#231613'
  ctx.beginPath()
  ctx.arc(0, 0, 62, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#E03726'
  ctx.beginPath()
  ctx.arc(0, 0, 54, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#FFE678'
  ctx.lineWidth = 3.5
  ctx.beginPath()
  ctx.arc(0, 0, 47, 0, Math.PI * 2)
  ctx.stroke()

  // Cube mascot inside medallion
  ctx.fillStyle = '#231613'
  ctx.beginPath()
  ctx.roundRect(-27, -27, 54, 54, 9)
  ctx.fill()
  ctx.strokeStyle = '#FFF8EB'
  ctx.lineWidth = 3
  ctx.strokeRect(-23, -23, 46, 46)
  // Flowing crimson scarf ribbon
  ctx.fillStyle = '#E03726'
  ctx.fillRect(-26, 12, 52, 9)
  ctx.strokeStyle = '#231613'
  ctx.lineWidth = 2
  ctx.strokeRect(-26, 12, 52, 9)

  if (progress.totalDeaths > 0) {
    ctx.strokeStyle = '#FFF8EB'
    ctx.lineWidth = 3.8
    ctx.lineCap = 'round'
    for (const ex of [-10, 10]) {
      ctx.beginPath()
      ctx.moveTo(ex - 5, -12)
      ctx.lineTo(ex + 5, -2)
      ctx.moveTo(ex + 5, -12)
      ctx.lineTo(ex - 5, -2)
      ctx.stroke()
    }
  } else {
    ctx.fillStyle = '#FFF8EB'
    ctx.beginPath()
    ctx.arc(-10, -7, 7, 0, Math.PI * 2)
    ctx.arc(10, -7, 7, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#231613'
    ctx.beginPath()
    ctx.arc(-8, -7, 3, 0, Math.PI * 2)
    ctx.arc(12, -7, 3, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()

  // Stamped S / A / B / C Rank Medallion right beside mascot!
  ctx.save()
  ctx.translate(w / 2 + 78, 232)
  ctx.rotate(0.08)
  ctx.fillStyle = '#231613'
  ctx.beginPath()
  ctx.arc(4, 5, 56, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = rankStyle.bg
  ctx.beginPath()
  ctx.arc(0, 0, 54, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#231613'
  ctx.lineWidth = 4
  ctx.stroke()
  ctx.strokeStyle = rankStyle.rim
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(0, 0, 44, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = rankStyle.text
  ctx.font = '900 11px system-ui, -apple-system, sans-serif'
  ctx.fillText(c.rankLabel.toUpperCase(), 0, -24)
  ctx.font = '900 48px system-ui, -apple-system, sans-serif'
  ctx.fillText(rankGrade, 0, 10)
  ctx.restore()

  // Dynamic Rank Title ribbon beneath medallions
  const rankSubtitle = getDeathRank(lang, progress.totalDeaths)
  ctx.fillStyle = '#231613'
  ctx.beginPath()
  ctx.roundRect(66, 308, w - 132, 32, 8)
  ctx.fill()
  ctx.fillStyle = '#FFE678'
  ctx.font = '900 14.5px system-ui, -apple-system, sans-serif'
  ctx.fillText(rankSubtitle, w / 2, 325, w - 150)

  // 6. 3-Column Bold Speedrun Stat Cards (Time / Deaths / Cleared)
  const clearedCount = progress.clearedStages.length
  drawPosterStat(ctx, 48, 356, 166, 106, c.timeLabel.toUpperCase(), formatDurationMs(displayRunMs), '#B45309', 26)
  drawPosterStat(ctx, 226, 356, 126, 106, c.deathsLabel.toUpperCase(), `${progress.totalDeaths}`, '#E03726', 38)
  drawPosterStat(ctx, 364, 356, 128, 106, c.clearedLabel.toUpperCase(), `${clearedCount}/${STAGES.length}`, '#2E9652', 32)

  // 7. Most-Betrayed Stage Stamp Panel
  ctx.save()
  ctx.fillStyle = '#FFF8EB'
  ctx.beginPath()
  ctx.roundRect(48, 482, 444, 106, 12)
  ctx.fill()
  ctx.strokeStyle = '#231613'
  ctx.lineWidth = 4.5
  ctx.stroke()

  ctx.save()
  ctx.translate(154, 486)
  ctx.rotate(-0.07)
  ctx.fillStyle = '#E03726'
  ctx.beginPath()
  ctx.roundRect(-86, -15, 172, 28, 6)
  ctx.fill()
  ctx.strokeStyle = '#231613'
  ctx.lineWidth = 2.5
  ctx.stroke()
  ctx.fillStyle = '#FFF8EB'
  ctx.font = '900 12px system-ui, -apple-system, sans-serif'
  ctx.fillText(c.cardStampWorst, 0, 0, 156)
  ctx.restore()

  ctx.fillStyle = '#231613'
  ctx.font = '900 23px system-ui, -apple-system, sans-serif'
  const worstLine = worst
    ? `${c.stageLabel} ${worst.stageId} · ${c.stages[worst.stageId]?.title ?? ''} (×${worst.count})`
    : c.noDeathsYet
  ctx.fillText(worstLine, w / 2, 546, 412)
  ctx.restore()

  // 8. 4x5 Gold-Crown / Silver / Clear Progress Matrix
  const cols = 5
  const tileW = 78
  const tileH = 54
  const gap = 12
  const startX = (w - (cols * tileW + (cols - 1) * gap)) / 2
  const startY = 612

  for (let i = 0; i < STAGES.length; i++) {
    const id = i + 1
    const col = i % cols
    const row = Math.floor(i / cols)
    const tx = startX + col * (tileW + gap)
    const ty = startY + row * (tileH + gap)
    const cleared = progress.clearedStages.includes(id)
    const medal = progress.medalByStage[id] ?? (cleared ? 'bronze' : 'none')
    const deaths = progress.deathsByStage[id] ?? 0

    ctx.fillStyle =
      medal === 'gold'
        ? '#F5B807'
        : medal === 'silver'
          ? '#DCE4EE'
          : cleared
            ? '#E8B872'
            : deaths > 0
              ? '#E8B88A'
              : '#FFF8EB'
    ctx.beginPath()
    ctx.roundRect(tx, ty, tileW, tileH, 8)
    ctx.fill()
    ctx.strokeStyle = '#231613'
    ctx.lineWidth = 3
    ctx.stroke()

    ctx.fillStyle = '#231613'
    ctx.font = '900 17px system-ui, -apple-system, sans-serif'
    ctx.fillText(String(id), tx + tileW / 2, ty + 20)

    const medalIcon = medal === 'gold' ? '👑' : medal === 'silver' ? '★' : cleared ? '✓' : ''
    const subLabel =
      medalIcon && deaths > 0
        ? `${medalIcon} ×${deaths}`
        : medalIcon
          ? medalIcon
          : deaths > 0
            ? `×${deaths}`
            : ''
    if (subLabel) {
      ctx.fillStyle = medal === 'gold' ? '#5E2414' : deaths > 0 ? '#9A1F14' : '#3E2723'
      ctx.font = '800 11.5px system-ui, -apple-system, sans-serif'
      ctx.fillText(subLabel, tx + tileW / 2, ty + 40)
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
  valueFontSize = 36,
): void {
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
  ctx.font = '900 13px system-ui, -apple-system, sans-serif'
  ctx.fillText(label, x + w / 2, y + 26, w - 14)

  ctx.fillStyle = '#231613'
  ctx.font = `900 ${valueFontSize}px system-ui, -apple-system, sans-serif`
  ctx.fillText(value, x + w / 2, y + 70, w - 16)
}
