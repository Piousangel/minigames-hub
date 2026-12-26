/**
 * TRUE HUE — Pure deterministic OKLab perceptual color matching engine.
 *
 * Implements exact sRGB <-> Linear RGB <-> OKLab conversion, Delta-E perceptual
 * distance and exponential accuracy scoring, deterministic 5-round UTC daily
 * generation with same-day OKLab uniqueness guard (d >= 0.08), Endless mode
 * generation, and spoiler-free result formatting. Zero DOM dependencies.
 */

export const EPOCH_UTC_MS = Date.UTC(2026, 0, 1)
export const TOTAL_ROUNDS = 5
export const AFTERIMAGE_PEEK_SEC = 1.8
export const SAME_DAY_MIN_OKLAB_DIST = 0.08

export const ROMAN = ['I', 'II', 'III', 'IV', 'V'] as const

export type TwistId = 'pure' | 'afterimage' | 'albers' | 'mix' | 'lamp'

export interface TwistMeta {
  id: TwistId
  name: string
  cue: string
}

export const TWISTS: readonly TwistMeta[] = [
  { id: 'pure', name: 'PURE SWATCH', cue: 'Match the target pigment by eye' },
  { id: 'afterimage', name: 'AFTERIMAGE', cue: 'Memorize before the darkroom shutter closes' },
  { id: 'albers', name: 'ALBERS TRAP', cue: 'Ignore the deceptive surround frame' },
  { id: 'mix', name: 'PIGMENT MIX', cue: 'Intuit the true blend of both droplets' },
  { id: 'lamp', name: 'GEL LAMP', cue: 'Judge true daylight color under tinted light' },
] as const

const HUE_PIGMENTS: readonly (readonly [string, string])[] = [
  ['Vermilion', 'Cinnabar'],
  ['Terracotta', 'Sienna'],
  ['Saffron', 'Ochre'],
  ['Chartreuse', 'Verdant'],
  ['Viridian', 'Emerald'],
  ['Jade', 'Celadon'],
  ['Teal', 'Beryl'],
  ['Cerulean', 'Azure'],
  ['Cobalt', 'Ultramarine'],
  ['Indigo', 'Amethyst'],
  ['Orchid', 'Plum'],
  ['Garnet', 'Carnation'],
] as const

export interface Rgb {
  r: number
  g: number
  b: number
}

export interface Oklab {
  L: number
  a: number
  b: number
}

export interface Hsv {
  h: number
  s: number
  v: number
}

export interface TrueHueRoundMeta {
  peekSec?: number
  surround?: Rgb
  colA?: Rgb
  colB?: Rgb
  ratioA?: number
  gel?: Rgb
  gelName?: 'AMBER GEL' | 'CYAN GEL'
  litTarget?: Rgb
}

export interface TrueHueRound {
  index: number
  roman: string
  twistId: TwistId
  twistName: string
  cue: string
  pigmentName: string
  target: Rgb
  meta: TrueHueRoundMeta
  startHsv: Hsv
}

export interface TrueHueDailyBundle {
  dayKey: string
  dayNumber: number
  rounds: TrueHueRound[]
}

export type TrueHueGrade = 'S+' | 'S' | 'A' | 'B' | 'C'

export interface TrueHueRank {
  grade: TrueHueGrade
  title: string
  color: string
}

export interface TrueHueRoundResult {
  index: number
  roman: string
  twistId: TwistId
  twistName: string
  pigmentName: string
  target: Rgb
  pick: Rgb
  deltaE: number
  score: number
  rank: TrueHueGrade
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

export function dateKeyUTC(date?: Date): string {
  const d = date instanceof Date ? date : new Date()
  return (
    d.getUTCFullYear() +
    '-' +
    String(d.getUTCMonth() + 1).padStart(2, '0') +
    '-' +
    String(d.getUTCDate()).padStart(2, '0')
  )
}

export function dayNumberUTC(key: string): number {
  const parts = String(key).split('-').map(Number)
  const t = Date.UTC(parts[0], (parts[1] || 1) - 1, parts[2] || 1)
  return Math.max(1, Math.floor((t - EPOCH_UTC_MS) / 86_400_000) + 1)
}

export function hashSeed(str: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function srgbToLin(c: number): number {
  const x = clamp(c, 0, 255) / 255
  return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4)
}

export function linToSrgb(x: number): number {
  const c = clamp(x, 0, 1)
  const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
  return Math.round(clamp(s * 255, 0, 255))
}

export function srgbToOklab(rgb: Rgb): Oklab {
  const r = srgbToLin(rgb.r)
  const g = srgbToLin(rgb.g)
  const b = srgbToLin(rgb.b)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  }
}

export function oklabToSrgb(lab: Oklab): Rgb {
  const l_ = lab.L + 0.3963377774 * lab.a + 0.2158037573 * lab.b
  const m_ = lab.L - 0.1055613458 * lab.a - 0.0638541728 * lab.b
  const s_ = lab.L - 0.0894841775 * lab.a - 1.291485548 * lab.b
  const l = l_ * l_ * l_
  const m = m_ * m_ * m_
  const s = s_ * s_ * s_
  return {
    r: linToSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: linToSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: linToSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  }
}

export function hsvToRgb(h: number, s: number, v: number): Rgb {
  const hh = ((h % 360) + 360) % 360
  const ss = clamp(s, 0, 1)
  const vv = clamp(v, 0, 1)
  const c = vv * ss
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1))
  const m = vv - c
  let r1 = 0
  let g1 = 0
  let b1 = 0
  if (hh < 60) {
    r1 = c
    g1 = x
  } else if (hh < 120) {
    r1 = x
    g1 = c
  } else if (hh < 180) {
    g1 = c
    b1 = x
  } else if (hh < 240) {
    g1 = x
    b1 = c
  } else if (hh < 300) {
    r1 = x
    b1 = c
  } else {
    r1 = c
    b1 = x
  }
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  }
}

export function rgbToHsv(rgb: Rgb): Hsv {
  const r = clamp(rgb.r, 0, 255) / 255
  const g = clamp(rgb.g, 0, 255) / 255
  const b = clamp(rgb.b, 0, 255) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d > 1e-6) {
    if (max === r) h = 60 * (((g - b) / d) % 6)
    else if (max === g) h = 60 * ((b - r) / d + 2)
    else h = 60 * ((r - g) / d + 4)
  }
  if (h < 0) h += 360
  return { h, s: max === 0 ? 0 : d / max, v: max }
}

export function rgbStr(c: Rgb): string {
  return `rgb(${c.r},${c.g},${c.b})`
}

export function mixColorsOK(a: Rgb, b: Rgb, ratioA: number): Rgb {
  const la = srgbToOklab(a)
  const lb = srgbToOklab(b)
  const t = clamp(ratioA, 0, 1)
  return oklabToSrgb({
    L: la.L * t + lb.L * (1 - t),
    a: la.a * t + lb.a * (1 - t),
    b: la.b * t + lb.b * (1 - t),
  })
}

export function applyGelLight(target: Rgb, gel: Rgb, strength: number): Rgb {
  const tr = srgbToLin(target.r)
  const tg = srgbToLin(target.g)
  const tb = srgbToLin(target.b)
  const gr = srgbToLin(gel.r)
  const gg = srgbToLin(gel.g)
  const gb = srgbToLin(gel.b)
  const k = clamp(strength, 0, 1)
  const mr = tr * (1 - k + k * (gr * 1.45))
  const mg = tg * (1 - k + k * (gg * 1.45))
  const mb = tb * (1 - k + k * (gb * 1.45))
  return {
    r: linToSrgb(clamp(mr * 0.86 + gr * k * 0.16, 0, 1)),
    g: linToSrgb(clamp(mg * 0.86 + gg * k * 0.16, 0, 1)),
    b: linToSrgb(clamp(mb * 0.86 + gb * k * 0.16, 0, 1)),
  }
}

export function colorDistanceOK(c1: Rgb, c2: Rgb): number {
  const a = srgbToOklab(c1)
  const b = srgbToOklab(c2)
  const dL = a.L - b.L
  const da = a.a - b.a
  const db = a.b - b.b
  return Math.sqrt(dL * dL + da * da + db * db)
}

export function scoreColorMatch(target: Rgb, pick: Rgb): number {
  const d = colorDistanceOK(target, pick)
  const raw = 100 * Math.exp(-Math.pow(d / 0.24, 1.35))
  return Math.round(clamp(raw, 0, 100) * 10) / 10
}

export function rankForScore(sc: number): TrueHueRank {
  if (sc >= 94) return { grade: 'S+', title: 'MASTER EYE', color: '#E5BE67' }
  if (sc >= 88) return { grade: 'S', title: 'CHROMATIST', color: '#3AD186' }
  if (sc >= 80) return { grade: 'A', title: 'ARTISAN', color: '#64B5F6' }
  if (sc >= 68) return { grade: 'B', title: 'OBSERVER', color: '#F0B94A' }
  return { grade: 'C', title: 'APPRENTICE', color: '#EB6262' }
}

export function emojiForScore(sc: number): string {
  if (sc >= 94) return '🟩'
  if (sc >= 84) return '🟨'
  if (sc >= 70) return '🟧'
  return '🟥'
}

export function pigmentNameForRgb(rgb: Rgb, rng: () => number): string {
  const hsv = rgbToHsv(rgb)
  const sector = Math.floor(((hsv.h + 15) % 360) / 30) % 12
  const pair = HUE_PIGMENTS[sector]
  const base = hsv.s < 0.22 ? (hsv.v > 0.65 ? 'Chalk' : 'Slate') : pair[Math.floor(rng() * pair.length)]
  return `${base} #${10 + Math.floor(rng() * 89)}`
}

export function generateRound(seedStr: string, roundIdx: number): TrueHueRound {
  const safeIdx = ((Math.floor(roundIdx) % TOTAL_ROUNDS) + TOTAL_ROUNDS) % TOTAL_ROUNDS
  const rng = mulberry32(hashSeed(`${seedStr}|r${safeIdx}`))
  const twist = TWISTS[safeIdx]

  const baseH = rng() * 360
  const baseS = 0.34 + rng() * 0.48
  const baseV = 0.42 + rng() * 0.44
  let target = hsvToRgb(baseH, baseS, baseV)
  const meta: TrueHueRoundMeta = {}

  if (twist.id === 'afterimage') {
    meta.peekSec = AFTERIMAGE_PEEK_SEC
  } else if (twist.id === 'albers') {
    const shiftDir = rng() > 0.5 ? 1 : -1
    const surH = (baseH + shiftDir * (55 + rng() * 75) + 360) % 360
    const surV = baseV > 0.62 ? 0.24 + rng() * 0.14 : 0.82 + rng() * 0.14
    const surS = 0.72 + rng() * 0.24
    meta.surround = hsvToRgb(surH, surS, surV)
  } else if (twist.id === 'mix') {
    const hA = rng() * 360
    const hB = (hA + (88 + rng() * 64) * (rng() > 0.5 ? 1 : -1) + 360) % 360
    const colA = hsvToRgb(hA, 0.62 + rng() * 0.3, 0.58 + rng() * 0.32)
    const colB = hsvToRgb(hB, 0.62 + rng() * 0.3, 0.58 + rng() * 0.32)
    const ratioA = [0.35, 0.45, 0.5, 0.55, 0.65][Math.floor(rng() * 5)]
    target = mixColorsOK(colA, colB, ratioA)
    meta.colA = colA
    meta.colB = colB
    meta.ratioA = ratioA
  } else if (twist.id === 'lamp') {
    const warm = rng() > 0.5
    const gel: Rgb = warm ? { r: 255, g: 184, b: 74 } : { r: 72, g: 218, b: 255 }
    meta.gel = gel
    meta.gelName = warm ? 'AMBER GEL' : 'CYAN GEL'
    meta.litTarget = applyGelLight(target, gel, 0.52)
  }

  const pigmentName = pigmentNameForRgb(target, rng)

  // Starting player dial sits intentionally offset from target so player must mix
  const startH = (rgbToHsv(target).h + 115 + rng() * 130) % 360
  const startS = 0.25 + rng() * 0.45
  const startV = 0.45 + rng() * 0.35

  return {
    index: safeIdx,
    roman: ROMAN[safeIdx],
    twistId: twist.id,
    twistName: twist.name,
    cue: twist.cue,
    pigmentName,
    target,
    meta,
    startHsv: { h: startH, s: startS, v: startV },
  }
}

export function generateDailyRounds(dayKey?: string): TrueHueDailyBundle {
  const key = dayKey || dateKeyUTC()
  const rounds: TrueHueRound[] = []
  for (let i = 0; i < TOTAL_ROUNDS; i++) {
    let chosen: TrueHueRound | null = null
    for (let attempt = 0; attempt < 32; attempt++) {
      const seed = attempt === 0 ? `daily:${key}` : `daily:${key}|u${attempt}`
      const cand = generateRound(seed, i)
      if (rounds.every((prev) => colorDistanceOK(cand.target, prev.target) >= SAME_DAY_MIN_OKLAB_DIST)) {
        chosen = cand
        break
      }
    }
    rounds.push(chosen ?? generateRound(`daily:${key}`, i))
  }
  return {
    dayKey: key,
    dayNumber: dayNumberUTC(key),
    rounds,
  }
}

export function generateEndlessRound(dayKey: string, endlessIdx: number): TrueHueRound {
  const safeIdx = Math.max(0, Math.floor(endlessIdx))
  return generateRound(`endless:${dayKey}:${safeIdx}`, safeIdx % TOTAL_ROUNDS)
}

export function evaluateColorPick(round: TrueHueRound, pick: Rgb): TrueHueRoundResult {
  const deltaE = colorDistanceOK(round.target, pick)
  const score = scoreColorMatch(round.target, pick)
  const rank = rankForScore(score)
  return {
    index: round.index,
    roman: round.roman,
    twistId: round.twistId,
    twistName: round.twistName,
    pigmentName: round.pigmentName,
    target: round.target,
    pick,
    deltaE,
    score,
    rank: rank.grade,
  }
}

export function formatShareText(
  dayKey: string,
  dayNumber: number,
  results: readonly Pick<TrueHueRoundResult, 'score'>[],
  url = 'https://quickminigames.site/true-hue',
): string {
  const avg =
    Math.round((results.reduce((s, r) => s + r.score, 0) / Math.max(1, results.length)) * 10) / 10
  const rk = rankForScore(avg)
  const bar = results.map((r) => emojiForScore(r.score)).join('')
  const detail = results.map((r, i) => `${ROMAN[i % TOTAL_ROUNDS]} ${r.score.toFixed(1)}%`).join(' · ')
  const lines = [
    `TRUE HUE #${dayNumber} · ${dayKey}`,
    `${bar} ${avg.toFixed(1)}% (${rk.grade} ${rk.title})`,
    detail,
  ]
  if (url) lines.push(url)
  return lines.join('\n')
}
