/**
 * DEAD LEVEL — Pure deterministic torque & center-of-mass equilibrium engine.
 *
 * Implements exact 2D area/centroid/mass integration (including exact shoelace
 * pentagon area 0.7936 * w * h for tethered hanging brass bobs), deterministic
 * 5-round UTC daily set generation enforcing |startU - fulcrumU| >= 0.22 on
 * Round V and zero NaN/OOB/base-overlap across 1,000+ days, Endless round
 * generation, tilt physics, and spoiler-free result formatting. Zero DOM deps.
 */

export const EPOCH_UTC_MS = Date.UTC(2026, 0, 1)
export const TOTAL_ROUNDS = 5
export const BEAM_MM = 200
export const DEAD_LEVEL_MM = 1.5
export const DEAD_LEVEL_DELTA = DEAD_LEVEL_MM / BEAM_MM
export const VEIL_MEMORIZE_MS = 2800
export const MIN_COUNTERWEIGHT_FULCRUM_GAP = 0.22
export const CURSOR_MIN_U = 0.06
export const CURSOR_MAX_U = 0.94

export const HANG_BOB_VERTS: readonly (readonly [number, number])[] = [
  [-0.38, 0],
  [0.38, 0],
  [0.52, 0.72],
  [0, 1],
  [-0.52, 0.72],
] as const

export function polygonAreaFactor(verts: readonly (readonly [number, number])[]): number {
  let sum = 0
  for (let i = 0; i < verts.length; i++) {
    const [x1, y1] = verts[i]
    const [x2, y2] = verts[(i + 1) % verts.length]
    sum += x1 * y2 - x2 * y1
  }
  return Math.abs(sum) * 0.5
}

/** Exact shoelace factor for the hanging brass bob pentagon (0.7936). */
export const HANG_BOB_AREA_FACTOR = polygonAreaFactor(HANG_BOB_VERTS)

export const ROMAN = ['I', 'II', 'III', 'IV', 'V'] as const

export type DeadLevelRoundKey = 'pure' | 'cantilever' | 'alloy' | 'veil' | 'counter'
export type DeadLevelMechanic = 'fulcrum' | 'counterweight'
export type DeadLevelMaterialId = 'cork' | 'clay' | 'slate' | 'brass' | 'iron'
export type DeadLevelShape = 'rect' | 'triL' | 'triR' | 'disc' | 'hang'
export type DeadLevelGradeKey = 'dead' | 'poised' | 'tilted' | 'toppled'
export type DeadLevelPhase = 'memorize' | 'aim' | 'settling' | 'result'

export interface DeadLevelRoundMeta {
  key: DeadLevelRoundKey
  name: string
  hint: string
  mechanic: DeadLevelMechanic
  veilMs: number
}

export const ROUND_META: readonly DeadLevelRoundMeta[] = [
  {
    key: 'pure',
    name: 'PURE FORM',
    hint: 'Slide fulcrum under the true center of mass',
    mechanic: 'fulcrum',
    veilMs: 0,
  },
  {
    key: 'cantilever',
    name: 'CANTILEVER',
    hint: 'Account for stacked towers & sloped wedges',
    mechanic: 'fulcrum',
    veilMs: 0,
  },
  {
    key: 'alloy',
    name: 'ALLOY',
    hint: 'Brushed Brass (3×) weighs 3× more than Cork (1×)',
    mechanic: 'fulcrum',
    veilMs: 0,
  },
  {
    key: 'veil',
    name: 'VEIL',
    hint: 'Memorize mass distribution before the linen veil drops',
    mechanic: 'fulcrum',
    veilMs: VEIL_MEMORIZE_MS,
  },
  {
    key: 'counter',
    name: 'COUNTER',
    hint: 'Fulcrum is pinned — slide the 3× brass poise weight',
    mechanic: 'counterweight',
    veilMs: 0,
  },
] as const

export interface DeadLevelMaterialSpec {
  id: DeadLevelMaterialId
  density: number
  label: string
  name: string
  fill: string
  hi: string
  lo: string
  ink: string
  hatch: 'stipple' | 'matte' | 'diag' | 'metal' | 'chamfer'
}

export const MATERIALS: Readonly<Record<DeadLevelMaterialId, DeadLevelMaterialSpec>> = {
  cork: {
    id: 'cork',
    density: 1,
    label: '1×',
    name: 'CORK',
    fill: '#cfa97b',
    hi: '#e3c59b',
    lo: '#a67f52',
    ink: '#46331e',
    hatch: 'stipple',
  },
  clay: {
    id: 'clay',
    density: 1,
    label: '1×',
    name: 'CLAY',
    fill: '#c66142',
    hi: '#dc7c5d',
    lo: '#984127',
    ink: '#fff6ee',
    hatch: 'matte',
  },
  slate: {
    id: 'slate',
    density: 2,
    label: '2×',
    name: 'SLATE',
    fill: '#3a4657',
    hi: '#526176',
    lo: '#242c37',
    ink: '#eef3f9',
    hatch: 'diag',
  },
  brass: {
    id: 'brass',
    density: 3,
    label: '3×',
    name: 'BRASS',
    fill: '#c49032',
    hi: '#e8c778',
    lo: '#8c6218',
    ink: '#1d1609',
    hatch: 'metal',
  },
  iron: {
    id: 'iron',
    density: 4,
    label: '4×',
    name: 'IRON',
    fill: '#23262e',
    hi: '#434856',
    lo: '#111318',
    ink: '#f2efe8',
    hatch: 'chamfer',
  },
}

export interface BeamElement {
  shape: DeadLevelShape
  x: number
  y: number
  w: number
  h: number
  mat: DeadLevelMaterialId
  density: number
  showBadge: boolean
  drop?: number
  hang?: boolean
}

export interface CounterweightSpec {
  w: number
  h: number
  mat: DeadLevelMaterialId
  density: number
  mass: number
}

export interface DeadLevelRound {
  roundIdx: number
  roman: string
  key: DeadLevelRoundKey
  name: string
  hint: string
  mechanic: DeadLevelMechanic
  veilMs: number
  elements: BeamElement[]
  targetU: number
  fulcrumU: number | null
  counterweight: CounterweightSpec | null
  startU: number
  materials: DeadLevelMaterialId[]
  mixed: boolean
}

export interface DeadLevelDailySet {
  dayKey: string
  dayNumber: number
  rounds: DeadLevelRound[]
}

export interface DeadLevelGrade {
  key: DeadLevelGradeKey
  label: string
  emoji: string
  medal: string
}

export interface DeadLevelAttemptResult {
  roundIdx: number
  roman: string
  key: DeadLevelRoundKey
  name: string
  mechanic: DeadLevelMechanic
  playerU: number
  targetU: number
  delta: number
  errorMm: number
  tiltDeg: number
  score: number
  isDeadLevel: boolean
  grade: DeadLevelGrade
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

export function hashString(str: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  h ^= h >>> 13
  h = Math.imul(h, 0x85ebca6b) >>> 0
  h ^= h >>> 16
  return h >>> 0
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function getUtcDayKey(date?: Date): string {
  const d = date instanceof Date ? date : new Date()
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function getDayNumber(dayKey: string): number {
  const parts = String(dayKey).split('-').map(Number)
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return 1
  const ms = Date.UTC(parts[0], parts[1] - 1, parts[2])
  return Math.max(1, Math.floor((ms - EPOCH_UTC_MS) / 86_400_000) + 1)
}

export function elementArea(el: Pick<BeamElement, 'shape' | 'w' | 'h'>): number {
  if (el.shape === 'triL' || el.shape === 'triR') return 0.5 * el.w * el.h
  if (el.shape === 'disc') return Math.PI * (el.w * 0.5) * (el.w * 0.5)
  if (el.shape === 'hang') return HANG_BOB_AREA_FACTOR * el.w * el.h
  return el.w * el.h
}

export function elementCentroidX(el: Pick<BeamElement, 'shape' | 'x' | 'w'>): number {
  if (el.shape === 'triR') return el.x + el.w / 6
  if (el.shape === 'triL') return el.x - el.w / 6
  return el.x
}

export function elementMass(el: Pick<BeamElement, 'shape' | 'w' | 'h' | 'mat' | 'density'>): number {
  const mat = MATERIALS[el.mat] ?? MATERIALS.cork
  const density = Number.isFinite(el.density) ? el.density : mat.density
  return elementArea(el) * density
}

export function computeSystemStats(elements: readonly BeamElement[]): {
  totalMass: number
  moment: number
  centroid: number
} {
  let totalMass = 0
  let moment = 0
  for (let i = 0; i < elements.length; i++) {
    const m = elementMass(elements[i])
    const cx = elementCentroidX(elements[i])
    totalMass += m
    moment += m * cx
  }
  const centroid = totalMass > 0 ? moment / totalMass : 0.5
  return { totalMass, moment, centroid }
}

/** Net torque about the pivot for a candidate player placement u (zero at equilibrium). */
export function computeNetTorque(round: DeadLevelRound, playerU: number): number {
  const st = computeSystemStats(round.elements)
  if (round.mechanic === 'counterweight' && round.fulcrumU !== null && round.counterweight) {
    const tauSculpture = st.totalMass * (st.centroid - round.fulcrumU)
    const tauCounterweight = round.counterweight.mass * (playerU - round.fulcrumU)
    return tauSculpture + tauCounterweight
  }
  return st.totalMass * (st.centroid - playerU)
}

export function scoreFromDelta(delta: number): number {
  const absD = Math.abs(delta)
  if (!Number.isFinite(absD)) return 0
  if (absD <= 0.0005) return 100
  const raw = 100 * Math.exp(-Math.pow(absD / 0.145, 1.45))
  return Math.round(clamp(raw, 0, 100) * 10) / 10
}

export function gradeFromScore(score: number, absErrorMm?: number): DeadLevelGrade {
  const isDead = Number.isFinite(absErrorMm)
    ? (absErrorMm as number) <= DEAD_LEVEL_MM
    : score >= scoreFromDelta(DEAD_LEVEL_DELTA)
  if (isDead) return { key: 'dead', label: 'DEAD LEVEL', emoji: '🟩', medal: 'S+' }
  if (score >= 93.0) return { key: 'poised', label: 'POISED', emoji: '🟨', medal: 'S' }
  if (score >= 82.0) return { key: 'tilted', label: 'TILTED', emoji: '🟧', medal: 'A' }
  return { key: 'toppled', label: 'TOPPLED', emoji: '🟥', medal: 'B' }
}

export function rankFromAverage(avg: number): string {
  if (avg >= 97.5) return 'MASTER EQUILIBRIST'
  if (avg >= 93.0) return 'GALLERY ARCHITECT'
  if (avg >= 86.0) return 'KEEN CALIBRATOR'
  if (avg >= 75.0) return 'STEADY HAND'
  return 'GRAVITY APPRENTICE'
}

export function evaluateAttempt(round: DeadLevelRound, playerU: number): DeadLevelAttemptResult {
  const u = clamp(Number(playerU), 0.05, 0.95)
  const delta = u - round.targetU
  const absDelta = Math.abs(delta)
  const rawScore = scoreFromDelta(absDelta)
  const score = Number.isFinite(rawScore) ? clamp(rawScore, 0, 100) : 0
  const errorMm = Math.round(delta * BEAM_MM * 10) / 10
  const absErrorMm = Math.abs(errorMm)
  const isDeadLevel = absErrorMm <= DEAD_LEVEL_MM

  let torqueSign = 0
  if (round.mechanic === 'counterweight') {
    torqueSign = delta > 0 ? 1 : delta < 0 ? -1 : 0
  } else {
    torqueSign = delta < 0 ? 1 : delta > 0 ? -1 : 0
  }

  let tiltDeg = 0
  if (!isDeadLevel) {
    tiltDeg = clamp(torqueSign * Math.pow(absDelta * 5.2, 0.78) * 26, -26, 26)
    tiltDeg = Math.round(tiltDeg * 10) / 10
    if (tiltDeg === 0 && torqueSign !== 0) tiltDeg = torqueSign * 0.5
  }

  return {
    roundIdx: round.roundIdx,
    roman: round.roman,
    key: round.key,
    name: round.name,
    mechanic: round.mechanic,
    playerU: Math.round(u * 10000) / 10000,
    targetU: Math.round(round.targetU * 10000) / 10000,
    delta: Math.round(delta * 10000) / 10000,
    errorMm,
    tiltDeg,
    score,
    isDeadLevel,
    grade: gradeFromScore(score, absErrorMm),
  }
}

export function hasBaseOverlap(elements: readonly BeamElement[], gap = 0.02): boolean {
  const base = elements.filter((e) => e.y === 0 && !e.hang).sort((a, b) => a.x - b.x)
  for (let i = 1; i < base.length; i++) {
    const prevRight = base[i - 1].x + base[i - 1].w * 0.5
    const curLeft = base[i].x - base[i].w * 0.5
    if (curLeft < prevRight + gap) return true
  }
  return false
}

export function fitsBeam(elements: readonly BeamElement[]): boolean {
  for (let i = 0; i < elements.length; i++) {
    const e = elements[i]
    if (!Number.isFinite(e.x) || !Number.isFinite(e.w) || !Number.isFinite(e.h)) return false
    if (e.w <= 0.02 || e.h <= 0.02) return false
    if (e.x - e.w * 0.5 < 0.045 || e.x + e.w * 0.5 > 0.955) return false
  }
  return true
}

function randRange(rng: () => number, a: number, b: number): number {
  return a + (b - a) * rng()
}

function buildCandidateRound(roundIdx: number, rng: () => number, attemptSeed: number): DeadLevelRound {
  const safeIdx = ((roundIdx % TOTAL_ROUNDS) + TOTAL_ROUNDS) % TOTAL_ROUNDS
  const meta = ROUND_META[safeIdx]
  const roman = ROMAN[safeIdx]
  const elements: BeamElement[] = []
  const matsUsed = new Set<DeadLevelMaterialId>()

  if (safeIdx === 0) {
    // Round I: PURE FORM — 3 or 4 uniform 1× architectural blocks
    const count = rng() < 0.45 ? 3 : 4
    const slots: readonly (readonly [number, number])[] =
      count === 3
        ? [
            [0.1, 0.3],
            [0.39, 0.61],
            [0.7, 0.9],
          ]
        : [
            [0.08, 0.24],
            [0.31, 0.48],
            [0.54, 0.71],
            [0.77, 0.92],
          ]
    const palette: readonly DeadLevelMaterialId[] =
      rng() < 0.5 ? ['clay', 'cork', 'clay', 'cork'] : ['cork', 'clay', 'cork', 'clay']
    for (let i = 0; i < count; i++) {
      const [lo, hi] = slots[i]
      const w = randRange(rng, 0.075, Math.min(0.15, (hi - lo) * 0.82))
      const x = randRange(rng, lo + w * 0.5, hi - w * 0.5)
      const h = randRange(rng, 0.065, 0.24)
      const mat = palette[i]
      matsUsed.add(mat)
      elements.push({ shape: 'rect', x, y: 0, w, h, mat, density: 1, showBadge: false })
    }
    const st = computeSystemStats(elements)
    return {
      ...meta,
      roundIdx: safeIdx,
      roman,
      elements,
      targetU: st.centroid,
      fulcrumU: null,
      counterweight: null,
      startU: 0.5,
      materials: [...matsUsed],
      mixed: false,
    }
  }

  if (safeIdx === 1) {
    // Round II: CANTILEVER — stacked blocks + sloped wedge + optional disc (all 1×)
    const slots: readonly (readonly [number, number])[] = [
      [0.09, 0.31],
      [0.38, 0.61],
      [0.69, 0.91],
    ]
    const wedgeSlot = Math.floor(rng() * 3)
    const stackSlot = (wedgeSlot + 1 + Math.floor(rng() * 2)) % 3
    for (let i = 0; i < 3; i++) {
      const [lo, hi] = slots[i]
      if (i === wedgeSlot) {
        const w = randRange(rng, 0.13, 0.19)
        const x = randRange(rng, lo + w * 0.5, hi - w * 0.5)
        const h = randRange(rng, 0.14, 0.23)
        const shape: DeadLevelShape = rng() < 0.5 ? 'triL' : 'triR'
        elements.push({ shape, x, y: 0, w, h, mat: 'clay', density: 1, showBadge: false })
        matsUsed.add('clay')
      } else if (i === stackSlot) {
        const w1 = randRange(rng, 0.11, 0.16)
        const h1 = randRange(rng, 0.07, 0.12)
        const x1 = randRange(rng, lo + w1 * 0.5, hi - w1 * 0.5)
        elements.push({ shape: 'rect', x: x1, y: 0, w: w1, h: h1, mat: 'cork', density: 1, showBadge: false })
        const w2 = randRange(rng, 0.07, w1 * 0.88)
        const h2 = randRange(rng, 0.09, 0.17)
        const shift = randRange(rng, -0.025, 0.025)
        const x2 = clamp(x1 + shift, 0.06 + w2 * 0.5, 0.94 - w2 * 0.5)
        elements.push({ shape: 'rect', x: x2, y: h1, w: w2, h: h2, mat: 'clay', density: 1, showBadge: false })
        matsUsed.add('cork')
        matsUsed.add('clay')
      } else {
        const isDisc = rng() < 0.55
        if (isDisc) {
          const w = randRange(rng, 0.1, 0.155)
          const x = randRange(rng, lo + w * 0.5, hi - w * 0.5)
          elements.push({ shape: 'disc', x, y: 0, w, h: w, mat: 'cork', density: 1, showBadge: false })
          matsUsed.add('cork')
        } else {
          const w = randRange(rng, 0.09, 0.15)
          const h = randRange(rng, 0.08, 0.21)
          const x = randRange(rng, lo + w * 0.5, hi - w * 0.5)
          elements.push({ shape: 'rect', x, y: 0, w, h, mat: 'cork', density: 1, showBadge: false })
          matsUsed.add('cork')
        }
      }
    }
    const st = computeSystemStats(elements)
    return {
      ...meta,
      roundIdx: safeIdx,
      roman,
      elements,
      targetU: st.centroid,
      fulcrumU: null,
      counterweight: null,
      startU: 0.5,
      materials: [...matsUsed],
      mixed: false,
    }
  }

  if (safeIdx === 2) {
    // Round III: ALLOY — Mixed densities: Warm Cork (1×) vs Brushed Brass (3×)
    const useThree = rng() < 0.55
    const slots: readonly (readonly [number, number])[] = useThree
      ? [
          [0.09, 0.3],
          [0.38, 0.62],
          [0.7, 0.91],
        ]
      : [
          [0.08, 0.25],
          [0.31, 0.48],
          [0.53, 0.7],
          [0.76, 0.92],
        ]
    const count = slots.length
    const brassIdx1 = Math.floor(rng() * count)
    const useTwoBrass = !useThree && rng() < 0.4
    const brassIdx2 = useTwoBrass ? (brassIdx1 + (rng() < 0.5 ? 1 : count - 1)) % count : -1
    for (let i = 0; i < count; i++) {
      const [lo, hi] = slots[i]
      const isBrass = i === brassIdx1 || i === brassIdx2
      if (isBrass) {
        const w = randRange(rng, 0.072, 0.125)
        const h = randRange(rng, 0.085, 0.175)
        const x = randRange(rng, lo + w * 0.5, hi - w * 0.5)
        elements.push({ shape: 'rect', x, y: 0, w, h, mat: 'brass', density: 3, showBadge: true })
        matsUsed.add('brass')
      } else {
        const w = randRange(rng, 0.085, 0.15)
        const h = randRange(rng, 0.065, 0.21)
        const x = randRange(rng, lo + w * 0.5, hi - w * 0.5)
        elements.push({ shape: 'rect', x, y: 0, w, h, mat: 'cork', density: 1, showBadge: true })
        matsUsed.add('cork')
      }
    }
    const st = computeSystemStats(elements)
    return {
      ...meta,
      roundIdx: safeIdx,
      roman,
      elements,
      targetU: st.centroid,
      fulcrumU: null,
      counterweight: null,
      startU: 0.5,
      materials: ['cork', 'brass'],
      mixed: true,
    }
  }

  if (safeIdx === 3) {
    // Round IV: VEIL — Memorize for 2.8s before linen veil drops; Cork (1×) + Slate (2×)
    const slots: readonly (readonly [number, number])[] = [
      [0.09, 0.29],
      [0.38, 0.62],
      [0.71, 0.91],
    ]
    const heavySlot = rng() < 0.5 ? 0 : 2
    const secondSlate = rng() < 0.3 ? 1 : -1
    for (let i = 0; i < 3; i++) {
      const [lo, hi] = slots[i]
      const isSlate = i === heavySlot || i === secondSlate
      const w = isSlate ? randRange(rng, 0.09, 0.145) : randRange(rng, 0.08, 0.15)
      const h = isSlate ? randRange(rng, 0.11, 0.2) : randRange(rng, 0.065, 0.18)
      const x = randRange(rng, lo + w * 0.5, hi - w * 0.5)
      const shape: DeadLevelShape = !isSlate && rng() < 0.35 ? 'disc' : 'rect'
      const hh = shape === 'disc' ? w : h
      const mat: DeadLevelMaterialId = isSlate ? 'slate' : 'cork'
      elements.push({
        shape,
        x,
        y: 0,
        w,
        h: hh,
        mat,
        density: MATERIALS[mat].density,
        showBadge: true,
      })
      matsUsed.add(mat)
    }
    const capHost = elements[heavySlot]
    if (capHost && capHost.shape === 'rect' && rng() < 0.65) {
      const cw = clamp(capHost.w * 0.68, 0.065, 0.11)
      const ch = randRange(rng, 0.065, 0.11)
      elements.push({ shape: 'rect', x: capHost.x, y: capHost.h, w: cw, h: ch, mat: 'cork', density: 1, showBadge: false })
    }
    const st = computeSystemStats(elements)
    return {
      ...meta,
      roundIdx: safeIdx,
      roman,
      elements,
      targetU: st.centroid,
      fulcrumU: null,
      counterweight: null,
      startU: 0.5,
      materials: ['cork', 'slate'],
      mixed: true,
    }
  }

  // Round V: COUNTER — Pinned fulcrum + asymmetric sculpture + tethered brass bob + sliding 3× poise weight
  const heavyLeft = attemptSeed % 2 === 0 ? rng() < 0.5 : rng() >= 0.5
  const fulcrumU = randRange(rng, 0.44, 0.56)
  if (heavyLeft) {
    const w1 = randRange(rng, 0.1, 0.14)
    const h1 = randRange(rng, 0.12, 0.2)
    const x1 = randRange(rng, 0.13, Math.min(0.26, fulcrumU - 0.16))
    elements.push({ shape: 'rect', x: x1, y: 0, w: w1, h: h1, mat: 'cork', density: 1, showBadge: true })

    const w2 = randRange(rng, 0.08, 0.115)
    const h2 = randRange(rng, 0.085, 0.135)
    const x2 = clamp(x1 + w1 * 0.5 + 0.045 + w2 * 0.5, 0.26, fulcrumU - 0.06)
    elements.push({ shape: 'rect', x: x2, y: 0, w: w2, h: h2, mat: 'slate', density: 2, showBadge: true })

    const hbX = randRange(rng, 0.1, Math.max(0.14, x1 - 0.02))
    elements.push({
      shape: 'hang',
      x: hbX,
      y: 0,
      w: 0.062,
      h: 0.074,
      drop: 0.13,
      mat: 'brass',
      density: 3,
      showBadge: true,
      hang: true,
    })
  } else {
    const w1 = randRange(rng, 0.1, 0.14)
    const h1 = randRange(rng, 0.12, 0.2)
    const x1 = randRange(rng, Math.max(0.74, fulcrumU + 0.16), 0.87)
    elements.push({ shape: 'rect', x: x1, y: 0, w: w1, h: h1, mat: 'cork', density: 1, showBadge: true })

    const w2 = randRange(rng, 0.08, 0.115)
    const h2 = randRange(rng, 0.085, 0.135)
    const x2 = clamp(x1 - w1 * 0.5 - 0.045 - w2 * 0.5, fulcrumU + 0.06, 0.74)
    elements.push({ shape: 'rect', x: x2, y: 0, w: w2, h: h2, mat: 'slate', density: 2, showBadge: true })

    const hbX = randRange(rng, Math.min(0.86, x1 + 0.02), 0.9)
    elements.push({
      shape: 'hang',
      x: hbX,
      y: 0,
      w: 0.062,
      h: 0.074,
      drop: 0.13,
      mat: 'brass',
      density: 3,
      showBadge: true,
      hang: true,
    })
  }

  const st = computeSystemStats(elements)
  const tauS = st.totalMass * (st.centroid - fulcrumU)
  const desiredTarget =
    tauS < 0
      ? randRange(rng, Math.max(fulcrumU + 0.18, 0.64), 0.85)
      : randRange(rng, 0.15, Math.min(fulcrumU - 0.18, 0.36))
  const reqMass = Math.abs(tauS) / Math.max(0.12, Math.abs(desiredTarget - fulcrumU))
  const cwDensity = 3
  const reqArea = clamp(reqMass / cwDensity, 0.0055, 0.0175)
  const cwW = clamp(Math.sqrt(reqArea * 1.18), 0.075, 0.135)
  const cwH = clamp(reqArea / cwW, 0.062, 0.13)
  const cwMass = cwW * cwH * cwDensity
  const exactTargetU = fulcrumU - tauS / cwMass

  // Keep initial counterweight strictly clear of pinned fulcrum (|startU - fulcrumU| >= 0.22) and off target
  let startU: number
  if (tauS < 0) {
    startU =
      exactTargetU >= fulcrumU + 0.28
        ? fulcrumU + MIN_COUNTERWEIGHT_FULCRUM_GAP
        : clamp(exactTargetU + 0.1, fulcrumU + 0.24, 0.9)
  } else {
    startU =
      exactTargetU <= fulcrumU - 0.28
        ? fulcrumU - MIN_COUNTERWEIGHT_FULCRUM_GAP
        : clamp(exactTargetU - 0.1, 0.1, fulcrumU - 0.24)
  }

  return {
    ...meta,
    roundIdx: safeIdx,
    roman,
    elements,
    targetU: exactTargetU,
    fulcrumU,
    counterweight: { w: cwW, h: cwH, mat: 'brass', density: cwDensity, mass: cwMass },
    startU,
    materials: ['cork', 'slate', 'brass'],
    mixed: true,
  }
}

export function isValidRound(r: DeadLevelRound, usedTargets: readonly number[]): boolean {
  if (!r || !Number.isFinite(r.targetU) || !Number.isFinite(r.startU)) return false
  if (r.targetU < 0.15 || r.targetU > 0.85) return false
  if (r.startU < CURSOR_MIN_U || r.startU > CURSOR_MAX_U) return false
  if (!fitsBeam(r.elements) || hasBaseOverlap(r.elements, 0.018)) return false
  if (r.mechanic === 'fulcrum') {
    if (Math.abs(r.targetU - 0.5) < 0.045) return false
  } else {
    if (r.fulcrumU === null || !Number.isFinite(r.fulcrumU)) return false
    if (Math.abs(r.targetU - r.fulcrumU) < 0.14) return false
    if (Math.abs(r.startU - r.fulcrumU) < MIN_COUNTERWEIGHT_FULCRUM_GAP) return false
    if (Math.abs(r.targetU - r.startU) < 0.05) return false
  }
  for (let i = 0; i < usedTargets.length; i++) {
    if (Math.abs(r.targetU - usedTargets[i]) < 0.042) return false
  }
  return true
}

function generateDeterministicFallback(roundIdx: number, usedTargets: readonly number[]): DeadLevelRound {
  const safeIdx = ((roundIdx % TOTAL_ROUNDS) + TOTAL_ROUNDS) % TOTAL_ROUNDS
  const meta = ROUND_META[safeIdx]
  const roman = ROMAN[safeIdx]
  const presets = [0.24, 0.76, 0.31, 0.69, 0.38, 0.62, 0.19, 0.81, 0.43, 0.57]
  let wantU = presets[safeIdx % presets.length]
  for (let i = 0; i < presets.length; i++) {
    const cand = presets[(safeIdx + i) % presets.length]
    if (usedTargets.every((u) => Math.abs(u - cand) >= 0.045)) {
      wantU = cand
      break
    }
  }

  if (safeIdx === 4) {
    const flip = usedTargets.some((u) => Math.abs(u - 0.79) < 0.05)
    const fulcrumU = flip ? 0.52 : 0.48
    const els: BeamElement[] = flip
      ? [
          { shape: 'rect', x: 0.82, y: 0, w: 0.12, h: 0.16, mat: 'cork', density: 1, showBadge: true },
          { shape: 'rect', x: 0.67, y: 0, w: 0.09, h: 0.11, mat: 'slate', density: 2, showBadge: true },
        ]
      : [
          { shape: 'rect', x: 0.18, y: 0, w: 0.12, h: 0.16, mat: 'cork', density: 1, showBadge: true },
          { shape: 'rect', x: 0.33, y: 0, w: 0.09, h: 0.11, mat: 'slate', density: 2, showBadge: true },
        ]
    const st = computeSystemStats(els)
    const tauS = st.totalMass * (st.centroid - fulcrumU)
    const cwW = 0.1
    const cwH = 0.095
    const cwDensity = 3
    const cwMass = cwW * cwH * cwDensity
    const targetU = fulcrumU - tauS / cwMass
    return {
      ...meta,
      roundIdx: safeIdx,
      roman,
      elements: els,
      targetU,
      fulcrumU,
      counterweight: { w: cwW, h: cwH, mat: 'brass', density: cwDensity, mass: cwMass },
      startU: flip ? 0.26 : 0.74,
      materials: ['cork', 'slate', 'brass'],
      mixed: true,
    }
  }

  const frac = clamp((wantU - 0.16) / 0.68, 0.1, 0.9)
  const mat2: DeadLevelMaterialId = safeIdx === 2 ? 'brass' : safeIdx === 3 ? 'slate' : 'clay'
  const d2 = MATERIALS[mat2].density
  let h1 = 1 - frac
  let h2 = frac / d2
  const scale = 0.21 / Math.max(h1, h2)
  h1 *= scale
  h2 *= scale
  const els: BeamElement[] = [
    { shape: 'rect', x: 0.16, y: 0, w: 0.12, h: h1, mat: 'cork', density: 1, showBadge: safeIdx >= 2 },
    { shape: 'rect', x: 0.84, y: 0, w: 0.12, h: h2, mat: mat2, density: d2, showBadge: safeIdx >= 2 },
  ]
  const st = computeSystemStats(els)
  return {
    ...meta,
    roundIdx: safeIdx,
    roman,
    elements: els,
    targetU: st.centroid,
    fulcrumU: null,
    counterweight: null,
    startU: 0.5,
    materials: safeIdx >= 2 ? ['cork', mat2] : ['cork', 'clay'],
    mixed: safeIdx >= 2,
  }
}

export function generateDailySet(dayKey?: string): DeadLevelDailySet {
  const key = dayKey || getUtcDayKey()
  const rounds: DeadLevelRound[] = []
  const usedTargets: number[] = []
  for (let r = 0; r < TOTAL_ROUNDS; r++) {
    let chosen: DeadLevelRound | null = null
    for (let attempt = 0; attempt < 96; attempt++) {
      const seed = hashString(`DEAD-LEVEL-V1:${key}:R${r}:A${attempt}`)
      const rng = mulberry32(seed)
      const cand = buildCandidateRound(r, rng, attempt)
      if (isValidRound(cand, usedTargets)) {
        chosen = cand
        break
      }
    }
    if (!chosen) chosen = generateDeterministicFallback(r, usedTargets)
    usedTargets.push(chosen.targetU)
    rounds.push(chosen)
  }
  return { dayKey: key, dayNumber: getDayNumber(key), rounds }
}

export function generateEndlessRound(seqIndex: number, seedSalt: string | number = 1): DeadLevelRound {
  const safeSeq = Math.max(0, Math.floor(seqIndex))
  const r = safeSeq % TOTAL_ROUNDS
  for (let attempt = 0; attempt < 48; attempt++) {
    const seed = hashString(`DEAD-LEVEL-ENDLESS:${seedSalt}:${safeSeq}:A${attempt}`)
    const rng = mulberry32(seed)
    const cand = buildCandidateRound(r, rng, attempt)
    if (isValidRound(cand, [])) return cand
  }
  return generateDeterministicFallback(r, [])
}

export function isPhaseInputLocked(phase: DeadLevelPhase): boolean {
  return phase !== 'aim'
}

export function formatShareText(
  dayKey: string,
  dayNumber: number,
  results: readonly Pick<DeadLevelAttemptResult, 'score' | 'errorMm' | 'grade'>[],
  url = 'https://quickminigames.site/dead-level',
): string {
  const avg = results.length
    ? Math.round((results.reduce((s, r) => s + r.score, 0) / results.length) * 10) / 10
    : 0
  const lines = [`DEAD LEVEL #${dayNumber} · ${dayKey} · ${avg.toFixed(1)}%`]
  for (let i = 0; i < results.length; i++) {
    const res = results[i]
    const sign = res.errorMm > 0 ? '+' : ''
    const mmStr = `${sign}${res.errorMm.toFixed(1)}mm`
    lines.push(`${ROMAN[i % TOTAL_ROUNDS].padEnd(3, ' ')} ${res.grade.emoji} ${res.score.toFixed(1).padStart(5, ' ')}%  ${mmStr}`)
  }
  lines.push(`Rank: ${rankFromAverage(avg)}`)
  if (url) lines.push(url)
  return lines.join('\n')
}
