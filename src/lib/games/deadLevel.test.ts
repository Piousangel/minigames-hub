import { describe, expect, it } from 'vitest'
import {
  BEAM_MM,
  DEAD_LEVEL_MM,
  HANG_BOB_AREA_FACTOR,
  HANG_BOB_VERTS,
  MIN_COUNTERWEIGHT_FULCRUM_GAP,
  TOTAL_ROUNDS,
  computeNetTorque,
  computeSystemStats,
  elementArea,
  elementCentroidX,
  elementMass,
  evaluateAttempt,
  fitsBeam,
  formatShareText,
  generateDailySet,
  generateEndlessRound,
  getDayNumber,
  hasBaseOverlap,
  isPhaseInputLocked,
  polygonAreaFactor,
  rankFromAverage,
  scoreFromDelta,
} from './deadLevel'

function addDaysUtc(baseMs: number, offsetDays: number): string {
  const d = new Date(baseMs + offsetDays * 86_400_000)
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

describe('deadLevel pure torque & equilibrium engine', () => {
  it('computes exact shoelace pentagon area factor 0.7936 for hanging brass bob', () => {
    expect(polygonAreaFactor(HANG_BOB_VERTS)).toBeCloseTo(0.7936, 10)
    expect(HANG_BOB_AREA_FACTOR).toBeCloseTo(0.7936, 10)
    const bob = {
      shape: 'hang' as const,
      x: 0.2,
      y: 0,
      w: 0.062,
      h: 0.074,
      mat: 'brass' as const,
      density: 3,
      showBadge: true,
    }
    expect(elementArea(bob)).toBeCloseTo(0.7936 * 0.062 * 0.074, 12)
    expect(elementMass(bob)).toBeCloseTo(0.7936 * 0.062 * 0.074 * 3, 12)
    expect(elementCentroidX(bob)).toBe(0.2)
  })

  it('computes exact center of mass sum(m_i * x_i) / sum(m_i) across shapes and densities', () => {
    const els = [
      { shape: 'rect' as const, x: 0.2, y: 0, w: 0.1, h: 0.1, mat: 'cork' as const, density: 1, showBadge: true }, // area 0.01, m=0.01, cx=0.2
      { shape: 'triR' as const, x: 0.6, y: 0, w: 0.12, h: 0.1, mat: 'slate' as const, density: 2, showBadge: true }, // area 0.006, m=0.012, cx=0.62
      { shape: 'disc' as const, x: 0.8, y: 0, w: 0.1, h: 0.1, mat: 'brass' as const, density: 3, showBadge: true }, // area pi*0.0025, m=3*area, cx=0.8
    ]
    const m1 = 0.01
    const m2 = 0.012
    const m3 = Math.PI * 0.05 * 0.05 * 3
    const expectedCentroid = (m1 * 0.2 + m2 * (0.6 + 0.12 / 6) + m3 * 0.8) / (m1 + m2 + m3)
    const stats = computeSystemStats(els)
    expect(stats.totalMass).toBeCloseTo(m1 + m2 + m3, 12)
    expect(stats.centroid).toBeCloseTo(expectedCentroid, 12)
  })

  it('is 100% deterministic across repeated daily calls and spans 1,000 UTC days cleanly', () => {
    const startMs = Date.UTC(2026, 0, 1)
    const day0a = generateDailySet('2026-12-27')
    const day0b = generateDailySet('2026-12-27')
    expect(day0a).toEqual(day0b)
    expect(day0a.rounds).toHaveLength(TOTAL_ROUNDS)
    expect(day0a.dayNumber).toBe(getDayNumber('2026-12-27'))

    for (let offset = 0; offset < 1000; offset++) {
      const key = addDaysUtc(startMs, offset)
      const set = generateDailySet(key)
      expect(set.rounds).toHaveLength(TOTAL_ROUNDS)

      for (let i = 0; i < set.rounds.length; i++) {
        const r = set.rounds[i]
        expect(Number.isFinite(r.targetU), `${key} R${i} targetU`).toBe(true)
        expect(Number.isFinite(r.startU), `${key} R${i} startU`).toBe(true)
        expect(r.targetU, `${key} R${i} targetU bounds`).toBeGreaterThanOrEqual(0.15)
        expect(r.targetU, `${key} R${i} targetU bounds`).toBeLessThanOrEqual(0.85)
        expect(fitsBeam(r.elements), `${key} R${i} fitsBeam`).toBe(true)
        expect(hasBaseOverlap(r.elements, 0.018), `${key} R${i} no overlap`).toBe(false)

        // Exact torque equilibrium at targetU
        expect(Math.abs(computeNetTorque(r, r.targetU)), `${key} R${i} equilibrium`).toBeLessThan(1e-12)

        // Round V pinned fulcrum clearance: |startU - fulcrumU| >= 0.22 on 1,000/1,000 days
        if (i === 4) {
          expect(r.mechanic).toBe('counterweight')
          expect(r.fulcrumU).not.toBeNull()
          expect(Math.abs(r.startU - (r.fulcrumU as number)), `${key} R5 clearance`).toBeGreaterThanOrEqual(
            MIN_COUNTERWEIGHT_FULCRUM_GAP - 1e-12,
          )
          expect(Math.abs(r.targetU - (r.fulcrumU as number)), `${key} R5 arm`).toBeGreaterThanOrEqual(0.14 - 1e-12)
        } else {
          expect(r.mechanic).toBe('fulcrum')
          expect(r.fulcrumU).toBeNull()
        }

        // Same-day target diversity
        for (let j = i + 1; j < set.rounds.length; j++) {
          expect(Math.abs(r.targetU - set.rounds[j].targetU), `${key} R${i}/R${j} distinct`).toBeGreaterThanOrEqual(
            0.042 - 1e-12,
          )
        }
      }
    }
  })

  it('grades tilt direction, millimeter error, DEAD LEVEL <= 1.5mm lock, and ranks accurately', () => {
    const daily = generateDailySet('2026-12-27')
    const fulcrumRound = daily.rounds[0]
    const cwRound = daily.rounds[4]

    // Exact hit -> 100.0%, 0.0 mm, 0.0 deg, DEAD LEVEL
    const exact = evaluateAttempt(fulcrumRound, fulcrumRound.targetU)
    expect(exact.score).toBe(100)
    expect(exact.errorMm).toBe(0)
    expect(exact.tiltDeg).toBe(0)
    expect(exact.isDeadLevel).toBe(true)
    expect(exact.grade.key).toBe('dead')

    // Within 1.5 mm threshold -> locked dead level at 0.0 deg
    const nearDead = evaluateAttempt(fulcrumRound, fulcrumRound.targetU + (DEAD_LEVEL_MM - 0.3) / BEAM_MM)
    expect(nearDead.isDeadLevel).toBe(true)
    expect(nearDead.tiltDeg).toBe(0)
    expect(nearDead.grade.key).toBe('dead')

    // Fulcrum left of CoM -> clockwise (+) tilt; right of CoM -> counter-clockwise (-) tilt
    const leftErr = evaluateAttempt(fulcrumRound, fulcrumRound.targetU - 0.12)
    expect(leftErr.tiltDeg).toBeGreaterThan(0)
    expect(leftErr.isDeadLevel).toBe(false)
    const rightErr = evaluateAttempt(fulcrumRound, fulcrumRound.targetU + 0.12)
    expect(rightErr.tiltDeg).toBeLessThan(0)

    // Counterweight right of target -> clockwise (+) tilt; left of target -> counter-clockwise (-) tilt
    const cwRight = evaluateAttempt(cwRound, cwRound.targetU + 0.1)
    expect(cwRight.tiltDeg).toBeGreaterThan(0)
    const cwLeft = evaluateAttempt(cwRound, cwRound.targetU - 0.1)
    expect(cwLeft.tiltDeg).toBeLessThan(0)

    // Score monotonicity & rank ladder
    expect(scoreFromDelta(0)).toBe(100)
    expect(scoreFromDelta(0.01)).toBeGreaterThan(scoreFromDelta(0.05))
    expect(scoreFromDelta(0.05)).toBeGreaterThan(scoreFromDelta(0.2))
    expect(rankFromAverage(98)).toBe('MASTER EQUILIBRIST')
    expect(rankFromAverage(94)).toBe('GALLERY ARCHITECT')
    expect(rankFromAverage(88)).toBe('KEEN CALIBRATOR')
    expect(rankFromAverage(78)).toBe('STEADY HAND')
    expect(rankFromAverage(50)).toBe('GRAVITY APPRENTICE')
  })

  it('generates valid Endless rounds, enforces input lock phases, and formats spoiler-free share text', () => {
    for (let i = 0; i < 20; i++) {
      const r = generateEndlessRound(i, '2026-12-27')
      expect(fitsBeam(r.elements)).toBe(true)
      expect(hasBaseOverlap(r.elements, 0.018)).toBe(false)
      expect(Math.abs(computeNetTorque(r, r.targetU))).toBeLessThan(1e-12)
      if (r.mechanic === 'counterweight' && r.fulcrumU !== null) {
        expect(Math.abs(r.startU - r.fulcrumU)).toBeGreaterThanOrEqual(MIN_COUNTERWEIGHT_FULCRUM_GAP - 1e-12)
      }
    }

    expect(isPhaseInputLocked('aim')).toBe(false)
    expect(isPhaseInputLocked('memorize')).toBe(true)
    expect(isPhaseInputLocked('settling')).toBe(true)
    expect(isPhaseInputLocked('result')).toBe(true)

    const set = generateDailySet('2026-12-27')
    const results = set.rounds.map((r) => evaluateAttempt(r, r.targetU))
    const text = formatShareText(set.dayKey, set.dayNumber, results)
    expect(text).toContain(`DEAD LEVEL #${set.dayNumber}`)
    expect(text).toContain('100.0%')
    expect(text).toContain('MASTER EQUILIBRIST')
    expect(text).toContain('https://quickminigames.site/dead-level')
  })
})
