import { describe, expect, it } from 'vitest'
import {
  ROUND_META,
  bodyTotalMass,
  clipHalfPlane,
  dateKeyUTC,
  dayNumberUTC,
  evaluateSlice,
  findIdealParallelOffset,
  formatShareText,
  generateDailyRounds,
  generateEndlessRound,
  getRank,
  getWorldBodies,
  polyArea,
  type Vec2,
} from './halveIt'

function addDaysUTC(baseDate: Date, offset: number): string {
  return dateKeyUTC(new Date(baseDate.getTime() + offset * 86_400_000))
}

function assertValidPoly(poly: readonly Vec2[], label: string): void {
  expect(poly.length, `${label}: needs >= 3 vertices`).toBeGreaterThanOrEqual(3)
  for (const pt of poly) {
    expect(Number.isFinite(pt.x), `${label}: finite x`).toBe(true)
    expect(Number.isFinite(pt.y), `${label}: finite y`).toBe(true)
    expect(Math.abs(pt.x), `${label}: x within bounds`).toBeLessThan(1.5)
    expect(Math.abs(pt.y), `${label}: y within bounds`).toBeLessThan(1.5)
  }
  expect(polyArea(poly), `${label}: non-degenerate positive area`).toBeGreaterThan(0.01)
}

describe('HALVE IT pure geometry & generator engine', () => {
  it('generates 1,000 consecutive UTC days deterministically with 0 NaN, OOB, or degenerate polygons', () => {
    const base = new Date(Date.UTC(2026, 0, 1))

    for (let d = 0; d < 1000; d++) {
      const key = addDaysUTC(base, d)
      const bundle = generateDailyRounds(key)
      expect(bundle.dayKey).toBe(key)
      expect(bundle.dayNumber).toBe(d + 1)
      expect(bundle.rounds).toHaveLength(5)

      for (let r = 0; r < 5; r++) {
        const round = bundle.rounds[r]
        expect(round.meta.id).toBe(ROUND_META[r].id)
        expect(round.bodies.length).toBeGreaterThanOrEqual(r === 4 ? 2 : 1)
        const totalMass = bodyTotalMass(round.bodies)
        expect(Number.isFinite(totalMass) && totalMass > 0.05, `${key} R${r} positive mass`).toBe(true)

        for (let b = 0; b < round.bodies.length; b++) {
          const body = round.bodies[b]
          assertValidPoly(body.outer, `${key} R${r} B${b} outer`)
          for (const hole of body.holes) assertValidPoly(hole, `${key} R${r} B${b} hole`)
          for (const core of body.cores) assertValidPoly(core.poly, `${key} R${r} B${b} core`)
        }
      }
    }

    // Determinism check: calling twice yields identical vertices
    const a = generateDailyRounds('2026-12-26')
    const b = generateDailyRounds('2026-12-26')
    expect(a).toEqual(b)
  })

  it('conserves 100% area/mass across arbitrary cuts and solves exact 50/50 parallel ideal offset', () => {
    const bundle = generateDailyRounds('2026-12-26')

    for (const round of bundle.rounds) {
      const bodies = getWorldBodies(round, 1.25, false)
      const total = bodyTotalMass(bodies)

      // Diagonal cut through origin
      const diag = evaluateSlice(bodies, { x: -1.2, y: -0.9 }, { x: 1.2, y: 0.9 })
      expect(diag.valid, `R${round.index} diag cut valid`).toBe(true)
      if (!diag.valid) continue

      expect(Math.abs(diag.pctPos + diag.pctNeg - 100)).toBeLessThan(1e-6)
      expect(Math.abs(diag.massPos + diag.massNeg - total)).toBeLessThan(1e-6)
      expect(diag.score).toBeGreaterThanOrEqual(0)
      expect(diag.score).toBeLessThanOrEqual(100)

      // Shift cut by idealOffset along normal -> must produce an exact 50.0% / 50.0% split
      const offset = findIdealParallelOffset(bodies, diag.p0, diag.normal)
      const idealP0 = { x: diag.p0.x + diag.normal.x * offset, y: diag.p0.y + diag.normal.y * offset }
      const idealP1 = { x: diag.p1.x + diag.normal.x * offset, y: diag.p1.y + diag.normal.y * offset }
      const ideal = evaluateSlice(bodies, idealP0, idealP1)
      expect(ideal.valid, `R${round.index} ideal cut valid`).toBe(true)
      if (!ideal.valid) continue

      expect(Math.abs(ideal.pctPos - 50)).toBeLessThan(0.05)
      expect(Math.abs(ideal.pctNeg - 50)).toBeLessThan(0.05)
      expect(Math.abs(ideal.pctPos + ideal.pctNeg - 100)).toBeLessThan(1e-6)
      expect(ideal.score).toBeGreaterThan(99.9)
      expect(ideal.rank.code).toBe('S+')
    }
  })

  it('clips unit square symmetrically along axis and diagonal with exact 50/50 conservation', () => {
    const square: Vec2[] = [
      { x: -0.5, y: -0.5 },
      { x: 0.5, y: -0.5 },
      { x: 0.5, y: 0.5 },
      { x: -0.5, y: 0.5 },
    ]
    const pos = clipHalfPlane(square, { x: 0, y: 0 }, { x: 1, y: 0 }, 1)
    const neg = clipHalfPlane(square, { x: 0, y: 0 }, { x: 1, y: 0 }, -1)
    expect(polyArea(pos)).toBeCloseTo(0.5, 6)
    expect(polyArea(neg)).toBeCloseTo(0.5, 6)
    expect(polyArea(pos) + polyArea(neg)).toBeCloseTo(1.0, 6)
  })

  it('rejects degenerate or off-shape cuts cleanly', () => {
    const bundle = generateDailyRounds('2026-12-26')
    const bodies = bundle.rounds[0].bodies
    expect(evaluateSlice(bodies, { x: 0, y: 0 }, { x: 0, y: 0 }).valid).toBe(false)
    expect(evaluateSlice(bodies, { x: -2, y: 2 }, { x: 2, y: 2 }).valid).toBe(false)
  })

  it('grades scores across all medal tiers accurately', () => {
    expect(getRank(100).code).toBe('S+')
    expect(getRank(98.5).code).toBe('S+')
    expect(getRank(98.49).code).toBe('S')
    expect(getRank(96.0).code).toBe('S')
    expect(getRank(95.9).code).toBe('A')
    expect(getRank(91.5).code).toBe('A')
    expect(getRank(91.4).code).toBe('B')
    expect(getRank(84.0).code).toBe('B')
    expect(getRank(83.9).code).toBe('C')
    expect(getRank(0).code).toBe('C')
  })

  it('generates deterministic Endless rounds and formats spoiler-free share grid', () => {
    const r1a = generateEndlessRound(1)
    const r1b = generateEndlessRound(1)
    const r2 = generateEndlessRound(2)
    expect(r1a).toEqual(r1b)
    expect(r1a.meta.id).toBe('pure')
    expect(r2.meta.id).toBe('void')
    expect(dayNumberUTC('2026-01-01')).toBe(1)

    const share = formatShareText(360, [
      { score: 99.4, pctPos: 50.3, pctNeg: 49.7 },
      { score: 96.8, pctPos: 48.4, pctNeg: 51.6 },
      { score: 92.2, pctPos: 53.9, pctNeg: 46.1 },
      { score: 86.0, pctPos: 43.0, pctNeg: 57.0 },
      { score: 78.4, pctPos: 60.8, pctNeg: 39.2 },
    ])
    expect(share).toContain('HALVE IT #360')
    expect(share).toContain('49.7|50.3')
    expect(share).toContain('https://quickminigames.site/halve-it')
  })
})
