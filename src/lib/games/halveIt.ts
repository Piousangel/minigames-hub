/**
 * HALVE IT — Pure deterministic 2D analytic polygon area/mass bisection engine.
 *
 * Ported from the Gate C (9.5/10) HALVE IT engine with exact Sutherland-Hodgman
 * half-plane clipping, signed shoelace area/centroid math, binary-searched 50%
 * parallel ideal cut geometry, deterministic 5-round UTC daily generator, and
 * Endless generator. Zero DOM or browser storage dependencies.
 */

export const EPOCH_UTC_MS = Date.UTC(2026, 0, 1)

export interface Vec2 {
  x: number
  y: number
}

export interface PolyBounds {
  minX: number
  maxX: number
  minY: number
  maxY: number
  cx: number
  cy: number
}

export interface LineSegment {
  a: Vec2
  b: Vec2
}

export interface WeightedCore {
  poly: Vec2[]
  density: number
  label: string
}

export interface SliceBody {
  outer: Vec2[]
  density: number
  fill: string
  stroke: string
  holes: Vec2[][]
  cores: WeightedCore[]
}

export type RoundKind = 'pure' | 'void' | 'gold' | 'orbit' | 'twin'

export interface RoundMeta {
  id: RoundKind
  roman: string
  title: string
  hint: string
  color: string
  accent: string
  icon: string
}

export interface OrbitMotion {
  omega: number
  bobAmp: number
  bobFreq: number
  phase: number
}

export interface HalveRound {
  index: number
  meta: RoundMeta
  bodies: SliceBody[]
  motion: OrbitMotion | null
}

export interface DailyBundle {
  dayKey: string
  dayNumber: number
  rounds: HalveRound[]
}

export type RankCode = 'S+' | 'S' | 'A' | 'B' | 'C'

export interface SliceRank {
  code: RankCode
  label: string
  color: string
  bars: number
  emoji: string
}

export interface InvalidSliceResult {
  valid: false
  seams?: LineSegment[]
}

export interface ValidSliceResult {
  valid: true
  p0: Vec2
  p1: Vec2
  dir: Vec2
  normal: Vec2
  massPos: number
  massNeg: number
  pctPos: number
  pctNeg: number
  score: number
  rank: SliceRank
  centroidPos: Vec2
  centroidNeg: Vec2
  seams: LineSegment[]
  idealOffset: number
}

export type SliceEvaluation = InvalidSliceResult | ValidSliceResult

export interface RoundScoreRecord {
  score: number
  pctPos: number
  pctNeg: number
  slice: ValidSliceResult
  bodies: SliceBody[]
}

export const ROUND_META: readonly RoundMeta[] = [
  {
    id: 'pure',
    roman: 'I',
    title: 'PURE FORM',
    hint: 'Drag across to slice into exact 50 / 50 halves',
    color: '#E2533B',
    accent: '#B83924',
    icon: '✂️',
  },
  {
    id: 'void',
    roman: 'II',
    title: 'HOLLOW VOID',
    hint: 'Subtract the empty cutout — slice equal solid area',
    color: '#2658D8',
    accent: '#1A3E9E',
    icon: '⭕',
  },
  {
    id: 'gold',
    roman: 'III',
    title: 'GOLD CORE',
    hint: 'Brushed gold weighs 2.5× — balance total mass!',
    color: '#158860',
    accent: '#0E6144',
    icon: '⚖️',
  },
  {
    id: 'orbit',
    roman: 'IV',
    title: 'IN ORBIT',
    hint: 'Time your cut as the sculpture slowly turns',
    color: '#7038C6',
    accent: '#502494',
    icon: '🌀',
  },
  {
    id: 'twin',
    roman: 'V',
    title: 'TWIN RELICS',
    hint: 'One straight cut splits both relics combined 50 / 50',
    color: '#222834',
    accent: '#12151C',
    icon: '✨',
  },
] as const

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
  const p = String(key).split('-').map(Number)
  return Math.max(1, Math.floor((Date.UTC(p[0], (p[1] || 1) - 1, p[2] || 1) - EPOCH_UTC_MS) / 86400000) + 1)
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
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function polySignedArea(poly: readonly Vec2[]): number {
  let s = 0
  for (let i = 0, n = poly.length; i < n; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % n]
    s += a.x * b.y - b.x * a.y
  }
  return s * 0.5
}

export function polyArea(poly: readonly Vec2[]): number {
  return Math.abs(polySignedArea(poly))
}

export function ensureCCW(poly: readonly Vec2[]): Vec2[] {
  return polySignedArea(poly) < 0 ? poly.slice().reverse() : poly.slice()
}

export function polyCentroid(poly: readonly Vec2[]): Vec2 {
  let sa = 0
  let cx = 0
  let cy = 0
  const n = poly.length
  for (let i = 0; i < n; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % n]
    const cr = a.x * b.y - b.x * a.y
    sa += cr
    cx += (a.x + b.x) * cr
    cy += (a.y + b.y) * cr
  }
  if (Math.abs(sa) < 1e-9) {
    let sx = 0
    let sy = 0
    for (let i = 0; i < n; i++) {
      sx += poly[i].x
      sy += poly[i].y
    }
    return n ? { x: sx / n, y: sy / n } : { x: 0, y: 0 }
  }
  return { x: cx / (3 * sa), y: cy / (3 * sa) }
}

export function polyBounds(poly: readonly Vec2[]): PolyBounds {
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]
    if (p.x < minX) minX = p.x
    if (p.x > maxX) maxX = p.x
    if (p.y < minY) minY = p.y
    if (p.y > maxY) maxY = p.y
  }
  return { minX, maxX, minY, maxY, cx: (minX + maxX) * 0.5, cy: (minY + maxY) * 0.5 }
}

export function transformPoly(poly: readonly Vec2[], dx = 0, dy = 0, ang = 0, sc = 1): Vec2[] {
  const c = Math.cos(ang)
  const s = Math.sin(ang)
  return poly.map((p) => {
    const x = p.x * sc
    const y = p.y * sc
    return { x: x * c - y * s + dx, y: x * s + y * c + dy }
  })
}

export function pointInPoly(pt: Vec2, poly: readonly Vec2[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x
    const yi = poly[i].y
    const xj = poly[j].x
    const yj = poly[j].y
    if ((yi > pt.y) !== (yj > pt.y) && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi || 1e-12) + xi) {
      inside = !inside
    }
  }
  return inside
}

export function minDistToEdges(pt: Vec2, poly: readonly Vec2[]): number {
  let best = Infinity
  for (let i = 0, n = poly.length; i < n; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % n]
    const vx = b.x - a.x
    const vy = b.y - a.y
    const t = Math.max(0, Math.min(1, ((pt.x - a.x) * vx + (pt.y - a.y) * vy) / (vx * vx + vy * vy || 1e-12)))
    const d = Math.hypot(pt.x - (a.x + vx * t), pt.y - (a.y + vy * t))
    if (d < best) best = d
  }
  return best
}

export function makeCirclePoly(cx: number, cy: number, r: number, segs = 36): Vec2[] {
  const pts: Vec2[] = []
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r })
  }
  return pts
}

export function makeChamferBox(cx: number, cy: number, w: number, h: number, ch: number, ang = 0): Vec2[] {
  const hw = w * 0.5
  const hh = h * 0.5
  const k = Math.min(ch, hw * 0.45, hh * 0.45)
  return transformPoly(
    [
      { x: -hw + k, y: -hh },
      { x: hw - k, y: -hh },
      { x: hw, y: -hh + k },
      { x: hw, y: hh - k },
      { x: hw - k, y: hh },
      { x: -hw + k, y: hh },
      { x: -hw, y: hh - k },
      { x: -hw, y: -hh + k },
    ],
    cx,
    cy,
    ang,
    1,
  )
}

export function clipHalfPlane(poly: readonly Vec2[], p0: Vec2, n: Vec2, side: 1 | -1): Vec2[] {
  if (!poly || poly.length < 3) return []
  const out: Vec2[] = []
  for (let i = 0, len = poly.length; i < len; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % len]
    const da = ((a.x - p0.x) * n.x + (a.y - p0.y) * n.y) * side
    const db = ((b.x - p0.x) * n.x + (b.y - p0.y) * n.y) * side
    const aIn = da >= -1e-9
    const bIn = db >= -1e-9
    if (aIn && bIn) {
      out.push(b)
    } else if (aIn && !bIn) {
      const t = da / (da - db)
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
    } else if (!aIn && bIn) {
      const t = da / (da - db)
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, b)
    }
  }
  return out
}

export function linePolySegments(poly: readonly Vec2[], p0: Vec2, dir: Vec2): LineSegment[] {
  const n = { x: -dir.y, y: dir.x }
  const ts: number[] = []
  for (let i = 0, len = poly.length; i < len; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % len]
    const da = (a.x - p0.x) * n.x + (a.y - p0.y) * n.y
    const db = (b.x - p0.x) * n.x + (b.y - p0.y) * n.y
    if ((da >= 0 && db < 0) || (da < 0 && db >= 0)) {
      const f = da / (da - db)
      ts.push((a.x + (b.x - a.x) * f - p0.x) * dir.x + (a.y + (b.y - a.y) * f - p0.y) * dir.y)
    }
  }
  ts.sort((u, v) => u - v)
  const segs: LineSegment[] = []
  for (let i = 0; i + 1 < ts.length; i += 2) {
    if (ts[i + 1] - ts[i] > 1e-4) {
      segs.push({
        a: { x: p0.x + dir.x * ts[i], y: p0.y + dir.y * ts[i] },
        b: { x: p0.x + dir.x * ts[i + 1], y: p0.y + dir.y * ts[i + 1] },
      })
    }
  }
  return segs
}

export function bodyTotalMass(bodies: readonly SliceBody[]): number {
  let total = 0
  for (let b = 0; b < bodies.length; b++) {
    const body = bodies[b]
    const d = body.density || 1
    total += polyArea(body.outer) * d
    for (let h = 0; h < body.holes.length; h++) {
      total -= polyArea(body.holes[h]) * d
    }
    for (let j = 0; j < body.cores.length; j++) {
      total += polyArea(body.cores[j].poly) * ((body.cores[j].density || 2.5) - d)
    }
  }
  return Math.max(0, total)
}

export function measureMassSplit(
  bodies: readonly SliceBody[],
  p0: Vec2,
  normal: Vec2,
  withCentroids = false,
): { mp: number; mn: number; cxp: number; cyp: number; cxn: number; cyn: number } {
  let mp = 0
  let mn = 0
  let cxp = 0
  let cyp = 0
  let cxn = 0
  let cyn = 0

  const addPoly = (poly: readonly Vec2[], weight: number) => {
    const cp = clipHalfPlane(poly, p0, normal, 1)
    const cn = clipHalfPlane(poly, p0, normal, -1)
    const ap = polyArea(cp)
    const an = polyArea(cn)
    if (ap > 1e-9) {
      const m = ap * weight
      mp += m
      if (withCentroids) {
        const c = polyCentroid(cp)
        cxp += c.x * m
        cyp += c.y * m
      }
    }
    if (an > 1e-9) {
      const m = an * weight
      mn += m
      if (withCentroids) {
        const c = polyCentroid(cn)
        cxn += c.x * m
        cyn += c.y * m
      }
    }
  }

  for (let b = 0; b < bodies.length; b++) {
    const body = bodies[b]
    const d = body.density || 1
    addPoly(body.outer, d)
    for (let h = 0; h < body.holes.length; h++) addPoly(body.holes[h], -d)
    for (let j = 0; j < body.cores.length; j++) addPoly(body.cores[j].poly, (body.cores[j].density || 2.5) - d)
  }

  return { mp: Math.max(0, mp), mn: Math.max(0, mn), cxp, cyp, cxn, cyn }
}

export function findIdealParallelOffset(bodies: readonly SliceBody[], p0: Vec2, normal: Vec2): number {
  let lo = -2
  let hi = 2
  for (let b = 0; b < bodies.length; b++) {
    const pts = bodies[b].outer
    for (let i = 0; i < pts.length; i++) {
      const proj = (pts[i].x - p0.x) * normal.x + (pts[i].y - p0.y) * normal.y
      if (proj < lo) lo = proj
      if (proj > hi) hi = proj
    }
  }
  lo -= 0.05
  hi += 0.05
  for (let iter = 0; iter < 26; iter++) {
    const mid = (lo + hi) * 0.5
    const q = { x: p0.x + normal.x * mid, y: p0.y + normal.y * mid }
    const r = measureMassSplit(bodies, q, normal, false)
    if (r.mp - r.mn > 0) lo = mid
    else hi = mid
  }
  return (lo + hi) * 0.5
}

export function getRank(score: number): SliceRank {
  if (score >= 98.5) return { code: 'S+', label: 'RAZOR', color: '#12805A', bars: 5, emoji: '🟩' }
  if (score >= 96.0) return { code: 'S', label: 'SURGICAL', color: '#219A6E', bars: 4, emoji: '🟩' }
  if (score >= 91.5) return { code: 'A', label: 'SHARP', color: '#C48414', bars: 3, emoji: '🟨' }
  if (score >= 84.0) return { code: 'B', label: 'STEADY', color: '#D46624', bars: 2, emoji: '🟧' }
  return { code: 'C', label: 'OFF-CUT', color: '#C94436', bars: 1, emoji: '🟥' }
}

export function evaluateSlice(bodies: readonly SliceBody[], p0: Vec2, p1: Vec2): SliceEvaluation {
  const dx = p1.x - p0.x
  const dy = p1.y - p0.y
  const len = Math.hypot(dx, dy)
  if (len < 1e-6) return { valid: false }
  const dir = { x: dx / len, y: dy / len }
  const normal = { x: -dir.y, y: dir.x }
  const seams: LineSegment[] = []
  for (let b = 0; b < bodies.length; b++) {
    seams.push(...linePolySegments(bodies[b].outer, p0, dir))
  }
  const m = measureMassSplit(bodies, p0, normal, true)
  const total = m.mp + m.mn
  if (total <= 1e-6 || m.mp / total < 0.004 || m.mn / total < 0.004) {
    return { valid: false, seams }
  }
  const pctPos = (m.mp / total) * 100
  const pctNeg = 100 - pctPos
  const score = Math.max(0, Math.min(100, 100 - Math.abs(pctPos - 50) * 2))
  return {
    valid: true,
    p0: { x: p0.x, y: p0.y },
    p1: { x: p1.x, y: p1.y },
    dir,
    normal,
    massPos: m.mp,
    massNeg: m.mn,
    pctPos,
    pctNeg,
    score,
    rank: getRank(score),
    centroidPos: { x: m.cxp / m.mp, y: m.cyp / m.mp },
    centroidNeg: { x: m.cxn / m.mn, y: m.cyn / m.mn },
    seams,
    idealOffset: findIdealParallelOffset(bodies, p0, normal),
  }
}

/* === SCULPTURAL SHAPE GENERATOR === */

export function normalizePoly(raw: readonly Vec2[], targetR = 0.78): Vec2[] {
  const ccw = ensureCCW(raw)
  const b = polyBounds(ccw)
  let maxR = 1e-4
  const cen = ccw.map((p) => {
    const q = { x: p.x - b.cx, y: p.y - b.cy }
    maxR = Math.max(maxR, Math.hypot(q.x, q.y))
    return q
  })
  const sc = targetR / Math.max(maxR, (b.maxX - b.minX) * 0.5, (b.maxY - b.minY) * 0.5)
  return cen.map((p) => ({ x: p.x * sc, y: p.y * sc }))
}

export function makeArchetypePoly(rng: () => number, family: number, targetR = 0.78): Vec2[] {
  const f = ((family % 7) + 7) % 7
  let pts: Vec2[] = []
  if (f === 0) {
    const w1 = 0.42 + rng() * 0.22
    const h1 = 0.36 + rng() * 0.24
    const toe = 0.55 + rng() * 0.25
    pts = [
      [-0.65, -0.78],
      [-0.65 + w1, -0.78],
      [-0.57 + w1, 0.7 - h1],
      [-0.65 + w1 + toe, 0.78 - h1],
      [-0.59 + w1 + toe, 0.78],
      [-0.58, 0.78],
    ].map(([x, y]) => ({ x, y }))
  } else if (f === 1) {
    const a1 = 0.14 + rng() * 0.12
    const p1 = rng() * 6.283
    const a2 = 0.09 + rng() * 0.1
    const p2 = rng() * 6.283
    const a3 = 0.06 + rng() * 0.08
    const p3 = rng() * 6.283
    for (let i = 0; i < 28; i++) {
      const th = (i / 28) * Math.PI * 2
      const r = Math.max(0.32, 0.72 + a1 * Math.cos(th + p1) + a2 * Math.cos(2 * th + p2) + a3 * Math.cos(3 * th + p3))
      pts.push({ x: Math.cos(th) * r, y: Math.sin(th) * r })
    }
  } else if (f === 2) {
    const sp = 0.92 + rng() * 0.26
    const tk = 0.3 + rng() * 0.1
    const sk = 0.18 + rng() * 0.22
    pts = [
      [-0.78, -0.25],
      [-0.15, -0.76],
      [0.76 + sk * 0.4, -0.34],
      [0.58, -0.02 + tk * 0.35],
      [-0.08, -0.32 + tk * 0.55],
      [-0.42, 0.28 * sp],
      [-0.76, 0.12],
    ].map(([x, y]) => ({ x, y }))
  } else if (f === 3) {
    const n = 7 + Math.floor(rng() * 3)
    const bias = rng() * Math.PI * 2
    for (let i = 0; i < n; i++) {
      const th = (i / n) * Math.PI * 2 + (rng() - 0.5) * 0.26
      const r = 0.46 + rng() * 0.34 + 0.22 * Math.max(0, Math.cos(th - bias))
      pts.push({ x: Math.cos(th) * r, y: Math.sin(th) * r })
    }
  } else if (f === 4) {
    const s1 = 0.26 + rng() * 0.18
    const s2 = 0.34 + rng() * 0.22
    pts = [
      [-0.72, 0.65],
      [0.78, 0.65],
      [0.78, 0.12 - s1 * 0.4],
      [0.28, 0.12 - s1 * 0.4],
      [0.28, -0.38],
      [-0.18 + s2 * 0.3, -0.38],
      [-0.18 + s2 * 0.3, -0.78],
      [-0.72, -0.72],
    ].map(([x, y]) => ({ x, y }))
  } else if (f === 5) {
    const no = 0.22 + rng() * 0.16
    pts = [
      [-0.74, -0.52],
      [0.12, -0.78],
      [0.78, -0.36],
      [0.46, 0.04],
      [0.74, 0.56],
      [-0.05, 0.76],
      [-0.32, 0.36 - no * 0.3],
      [-0.76, 0.44],
    ].map(([x, y]) => ({ x, y }))
  } else {
    const hd = 0.42 + rng() * 0.2
    const st = 0.24 + rng() * 0.12
    pts = [
      [-0.78, -0.72],
      [0.74, -0.58],
      [0.68, -0.58 + hd],
      [st, -0.52 + hd],
      [st + 0.08, 0.76],
      [-st - 0.12, 0.76],
      [-st - 0.04, -0.62 + hd],
      [-0.72, -0.66 + hd],
    ].map(([x, y]) => ({ x, y }))
  }
  return normalizePoly(transformPoly(pts, 0, 0, rng() * Math.PI * 2, 1), targetR)
}

export function findInteriorSpot(
  poly: readonly Vec2[],
  pref: Vec2 | null,
  minR: number,
  maxR: number,
): { x: number; y: number; r: number } | null {
  const b = polyBounds(poly)
  let best: { x: number; y: number; r: number } | null = null
  let bestS = -1
  for (let ix = 0; ix < 11; ix++) {
    for (let iy = 0; iy < 11; iy++) {
      const pt = {
        x: b.minX + (b.maxX - b.minX) * ((ix + 0.5) / 11),
        y: b.minY + (b.maxY - b.minY) * ((iy + 0.5) / 11),
      }
      if (!pointInPoly(pt, poly)) continue
      const dist = minDistToEdges(pt, poly)
      if (dist < minR + 0.07) continue
      const sc = dist * 1.15 + Math.hypot(pt.x, pt.y) * 0.85 + (pref ? (pt.x * pref.x + pt.y * pref.y) * 0.45 : 0)
      if (sc > bestS) {
        bestS = sc
        best = { x: pt.x, y: pt.y, r: Math.min(maxR, dist - 0.075) }
      }
    }
  }
  return best
}

export function buildRound(idx: number, rng: () => number): HalveRound {
  const meta = ROUND_META[((idx % 5) + 5) % 5]
  const bodies: SliceBody[] = []
  let motion: OrbitMotion | null = null

  if (meta.id === 'pure') {
    const fam = [0, 2, 3, 4, 5, 6][Math.floor(rng() * 6)]
    bodies.push({
      outer: makeArchetypePoly(rng, fam, 0.78),
      density: 1,
      fill: meta.color,
      stroke: meta.accent,
      holes: [],
      cores: [],
    })
  } else if (meta.id === 'void') {
    const outer = makeArchetypePoly(rng, rng() < 0.65 ? 1 : 3, 0.8)
    const ang = rng() * Math.PI * 2
    const spot = findInteriorSpot(outer, { x: Math.cos(ang), y: Math.sin(ang) }, 0.16, 0.25) ?? {
      x: 0.14,
      y: 0.08,
      r: 0.17,
    }
    bodies.push({
      outer,
      density: 1,
      fill: meta.color,
      stroke: meta.accent,
      holes: [ensureCCW(makeCirclePoly(spot.x, spot.y, spot.r, rng() < 0.7 ? 32 : 6))],
      cores: [],
    })
  } else if (meta.id === 'gold') {
    const outer = makeArchetypePoly(rng, rng() < 0.55 ? 1 : 4, 0.8)
    const ang = rng() * Math.PI * 2
    const spot = findInteriorSpot(outer, { x: Math.cos(ang), y: Math.sin(ang) }, 0.17, 0.26) ?? {
      x: -0.14,
      y: 0.1,
      r: 0.18,
    }
    const cp =
      rng() < 0.55
        ? ensureCCW(makeChamferBox(spot.x, spot.y, spot.r * 1.65, spot.r * 1.45, spot.r * 0.28, rng() * Math.PI))
        : ensureCCW(makeCirclePoly(spot.x, spot.y, spot.r, 28))
    bodies.push({
      outer,
      density: 1,
      fill: meta.color,
      stroke: meta.accent,
      holes: [],
      cores: [{ poly: cp, density: 2.5, label: '2.5×' }],
    })
  } else if (meta.id === 'orbit') {
    const fam = [0, 2, 5, 6][Math.floor(rng() * 4)]
    bodies.push({
      outer: makeArchetypePoly(rng, fam, 0.75),
      density: 1,
      fill: meta.color,
      stroke: meta.accent,
      holes: [],
      cores: [],
    })
    motion = {
      omega: (rng() < 0.5 ? 1 : -1) * (0.48 + rng() * 0.18),
      bobAmp: 0.035,
      bobFreq: 1.15,
      phase: rng() * Math.PI * 2,
    }
  } else {
    const axis = rng() * Math.PI * 2
    const ux = Math.cos(axis)
    const uy = Math.sin(axis)
    const bigPoly = transformPoly(makeArchetypePoly(rng, rng() < 0.5 ? 1 : 3, 0.43), -ux * 0.39, -uy * 0.39, 0, 1)
    const spot = findInteriorSpot(bigPoly, { x: -ux, y: -uy }, 0.09, 0.15)
    const cores: WeightedCore[] = spot
      ? [{ poly: ensureCCW(makeCirclePoly(spot.x, spot.y, spot.r, 24)), density: 2.0, label: '2×' }]
      : []
    const smallPoly = transformPoly(makeArchetypePoly(rng, rng() < 0.5 ? 2 : 5, 0.31), ux * 0.51, uy * 0.51, 0, 1)
    bodies.push(
      { outer: bigPoly, density: 1, fill: '#232936', stroke: '#12161E', holes: [], cores },
      { outer: smallPoly, density: 1, fill: '#E2533B', stroke: '#A83521', holes: [], cores: [] },
    )
  }

  return { index: idx, meta, bodies, motion }
}

export function generateDailyRounds(dayKey?: string): DailyBundle {
  const key = dayKey || dateKeyUTC()
  const rounds: HalveRound[] = []
  for (let i = 0; i < 5; i++) {
    rounds.push(buildRound(i, mulberry32(hashSeed(`HALVE-IT-V1|${key}|R${i}`))))
  }
  return { dayKey: key, dayNumber: dayNumberUTC(key), rounds }
}

export function generateEndlessRound(seedNum: number): HalveRound {
  const safeSeed = Math.max(1, Math.floor(seedNum))
  return buildRound(
    (safeSeed - 1) % 5,
    mulberry32(hashSeed(`HALVE-IT-ENDLESS-V1|${safeSeed}|${safeSeed * 7919}`)),
  )
}

export function getWorldBodies(round: HalveRound, tSec: number, reducedMotion: boolean): SliceBody[] {
  if (!round.motion) return round.bodies
  const m = round.motion
  const ang = m.omega * (reducedMotion ? 0.28 : 1) * tSec
  const bx = reducedMotion ? 0 : Math.cos(tSec * m.bobFreq * 0.7 + m.phase) * m.bobAmp * 0.7
  const by = reducedMotion ? 0 : Math.sin(tSec * m.bobFreq + m.phase) * m.bobAmp
  return round.bodies.map((b) => ({
    outer: transformPoly(b.outer, bx, by, ang, 1),
    density: b.density,
    fill: b.fill,
    stroke: b.stroke,
    holes: b.holes.map((h) => transformPoly(h, bx, by, ang, 1)),
    cores: b.cores.map((c) => ({
      poly: transformPoly(c.poly, bx, by, ang, 1),
      density: c.density,
      label: c.label,
    })),
  }))
}

export function formatShareText(
  dayNumber: number,
  results: readonly Pick<RoundScoreRecord, 'score' | 'pctPos' | 'pctNeg'>[],
  url = 'https://quickminigames.site/halve-it',
): string {
  const avg = results.reduce((s, r) => s + r.score, 0) / Math.max(1, results.length)
  const ov = getRank(avg)
  const lines = [`HALVE IT #${dayNumber} · ${avg.toFixed(1)}% (${ov.code})`]
  for (let i = 0; i < results.length; i++) {
    const r = results[i]
    const rk = getRank(r.score)
    const a = Math.min(r.pctPos, r.pctNeg).toFixed(1)
    const b = Math.max(r.pctPos, r.pctNeg).toFixed(1)
    lines.push(`${ROUND_META[i % 5].icon} ${rk.emoji.repeat(rk.bars)}${'⬜'.repeat(5 - rk.bars)} ${a}|${b} (${r.score.toFixed(1)}%)`)
  }
  lines.push(`Daily 50/50 Precision Slice · Rank ${ov.code}`)
  if (url) lines.push(url)
  return lines.join('\n')
}
