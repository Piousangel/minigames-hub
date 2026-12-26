import { describe, expect, it } from 'vitest'
import {
  AFTERIMAGE_PEEK_SEC,
  SAME_DAY_MIN_OKLAB_DIST,
  TWISTS,
  applyGelLight,
  colorDistanceOK,
  dateKeyUTC,
  dayNumberUTC,
  emojiForScore,
  evaluateColorPick,
  formatShareText,
  generateDailyRounds,
  generateEndlessRound,
  hsvToRgb,
  mixColorsOK,
  mulberry32,
  oklabToSrgb,
  rankForScore,
  rgbToHsv,
  scoreColorMatch,
  srgbToOklab,
  type Rgb,
} from './trueHue'

function addDaysUTC(baseDate: Date, offset: number): string {
  return dateKeyUTC(new Date(baseDate.getTime() + offset * 86_400_000))
}

function assertValidRgb(rgb: Rgb, label: string): void {
  for (const ch of [rgb.r, rgb.g, rgb.b]) {
    expect(Number.isFinite(ch), `${label}: finite channel`).toBe(true)
    expect(Number.isInteger(ch), `${label}: integer channel`).toBe(true)
    expect(ch, `${label}: >= 0`).toBeGreaterThanOrEqual(0)
    expect(ch, `${label}: <= 255`).toBeLessThanOrEqual(255)
  }
}

describe('TRUE HUE pure OKLab engine & deterministic generator', () => {
  it('generates 1,000 consecutive UTC days deterministically with 0 NaN/OOB and same-day OKLab d >= 0.08 uniqueness', () => {
    const base = new Date(Date.UTC(2026, 0, 1))

    for (let d = 0; d < 1000; d++) {
      const key = addDaysUTC(base, d)
      const bundle = generateDailyRounds(key)
      expect(bundle.dayKey).toBe(key)
      expect(bundle.dayNumber).toBe(d + 1)
      expect(bundle.rounds).toHaveLength(5)

      for (let i = 0; i < 5; i++) {
        const round = bundle.rounds[i]
        expect(round.twistId).toBe(TWISTS[i].id)
        assertValidRgb(round.target, `${key} R${i} target`)
        expect(Number.isFinite(round.startHsv.h) && round.startHsv.h >= 0 && round.startHsv.h < 360).toBe(true)
        expect(Number.isFinite(round.startHsv.s) && round.startHsv.s >= 0 && round.startHsv.s <= 1).toBe(true)
        expect(Number.isFinite(round.startHsv.v) && round.startHsv.v >= 0 && round.startHsv.v <= 1).toBe(true)

        if (round.twistId === 'afterimage') {
          expect(round.meta.peekSec).toBe(AFTERIMAGE_PEEK_SEC)
        } else if (round.twistId === 'albers') {
          expect(round.meta.surround).toBeDefined()
          assertValidRgb(round.meta.surround!, `${key} R${i} surround`)
        } else if (round.twistId === 'mix') {
          expect(round.meta.colA).toBeDefined()
          expect(round.meta.colB).toBeDefined()
          assertValidRgb(round.meta.colA!, `${key} R${i} colA`)
          assertValidRgb(round.meta.colB!, `${key} R${i} colB`)
          expect(round.meta.ratioA).toBeGreaterThanOrEqual(0.35)
          expect(round.meta.ratioA).toBeLessThanOrEqual(0.65)
        } else if (round.twistId === 'lamp') {
          expect(round.meta.gel).toBeDefined()
          expect(round.meta.litTarget).toBeDefined()
          assertValidRgb(round.meta.gel!, `${key} R${i} gel`)
          assertValidRgb(round.meta.litTarget!, `${key} R${i} litTarget`)
        }

        // Same-day OKLab uniqueness guard: every pair of targets on the same day has d >= 0.08
        for (let j = 0; j < i; j++) {
          const dist = colorDistanceOK(round.target, bundle.rounds[j].target)
          expect(Number.isFinite(dist), `${key} R${i}/R${j} finite distance`).toBe(true)
          expect(dist, `${key} R${i}/R${j} OKLab d >= 0.08`).toBeGreaterThanOrEqual(SAME_DAY_MIN_OKLAB_DIST)
        }
      }
    }

    // Exact determinism verification
    expect(generateDailyRounds('2026-12-27')).toEqual(generateDailyRounds('2026-12-27'))
    expect(dayNumberUTC('2026-01-01')).toBe(1)
    expect(dayNumberUTC('2026-12-27')).toBe(361)
  })

  it('round-trips sRGB <-> OKLab accurately across primaries, neutrals, and 200 seeded samples', () => {
    const anchors: Rgb[] = [
      { r: 0, g: 0, b: 0 },
      { r: 255, g: 255, b: 255 },
      { r: 255, g: 0, b: 0 },
      { r: 0, g: 255, b: 0 },
      { r: 0, g: 0, b: 255 },
      { r: 255, g: 255, b: 0 },
      { r: 0, g: 255, b: 255 },
      { r: 255, g: 0, b: 255 },
      { r: 128, g: 128, b: 128 },
      { r: 215, g: 112, b: 74 },
    ]
    const rng = mulberry32(424242)
    for (let i = 0; i < 200; i++) {
      anchors.push({
        r: Math.floor(rng() * 256),
        g: Math.floor(rng() * 256),
        b: Math.floor(rng() * 256),
      })
    }

    for (const c of anchors) {
      const lab = srgbToOklab(c)
      expect(Number.isFinite(lab.L) && lab.L >= -0.001 && lab.L <= 1.001).toBe(true)
      expect(Number.isFinite(lab.a) && Number.isFinite(lab.b)).toBe(true)

      const back = oklabToSrgb(lab)
      expect(Math.abs(back.r - c.r)).toBeLessThanOrEqual(1)
      expect(Math.abs(back.g - c.g)).toBeLessThanOrEqual(1)
      expect(Math.abs(back.b - c.b)).toBeLessThanOrEqual(1)
      expect(colorDistanceOK(c, back)).toBeLessThan(0.005)

      const hsv = rgbToHsv(c)
      const backHsv = hsvToRgb(hsv.h, hsv.s, hsv.v)
      expect(Math.abs(backHsv.r - c.r)).toBeLessThanOrEqual(1)
      expect(Math.abs(backHsv.g - c.g)).toBeLessThanOrEqual(1)
      expect(Math.abs(backHsv.b - c.b)).toBeLessThanOrEqual(1)
    }
  })

  it('scores perceptual OKLab accuracy monotonically and assigns expected ranks & share text', () => {
    const target: Rgb = { r: 210, g: 98, b: 76 }
    const exact = scoreColorMatch(target, target)
    const close = scoreColorMatch(target, { r: 214, g: 102, b: 79 })
    const mid = scoreColorMatch(target, { r: 170, g: 120, b: 95 })
    const far = scoreColorMatch(target, { r: 30, g: 195, b: 220 })

    expect(exact).toBe(100)
    expect(close).toBeGreaterThan(94)
    expect(close).toBeGreaterThan(mid)
    expect(mid).toBeGreaterThan(far)
    expect(far).toBeLessThan(50)

    expect(rankForScore(95).grade).toBe('S+')
    expect(rankForScore(89).grade).toBe('S')
    expect(rankForScore(82).grade).toBe('A')
    expect(rankForScore(70).grade).toBe('B')
    expect(rankForScore(55).grade).toBe('C')

    expect(emojiForScore(96)).toBe('🟩')
    expect(emojiForScore(86)).toBe('🟨')
    expect(emojiForScore(74)).toBe('🟧')
    expect(emojiForScore(60)).toBe('🟥')

    const bundle = generateDailyRounds('2026-12-27')
    const perfectResults = bundle.rounds.map((r) => evaluateColorPick(r, r.target))
    expect(perfectResults.every((r) => r.score === 100 && r.rank === 'S+')).toBe(true)

    const share = formatShareText(bundle.dayKey, bundle.dayNumber, perfectResults)
    expect(share).toContain('TRUE HUE #361 · 2026-12-27')
    expect(share).toContain('🟩🟩🟩🟩🟩 100.0% (S+ MASTER EYE)')
    expect(share).toContain('I 100.0%')
    expect(share).toContain('https://quickminigames.site/true-hue')
  })

  it('mixes pigments in OKLab, applies bounded gel lighting, and generates deterministic Endless rounds', () => {
    const a: Rgb = { r: 230, g: 80, b: 60 }
    const b: Rgb = { r: 50, g: 165, b: 210 }
    expect(colorDistanceOK(mixColorsOK(a, b, 1), a)).toBeLessThan(0.005)
    expect(colorDistanceOK(mixColorsOK(a, b, 0), b)).toBeLessThan(0.005)
    const mid = mixColorsOK(a, b, 0.5)
    assertValidRgb(mid, 'oklab midpoint')
    expect(colorDistanceOK(mid, a)).toBeGreaterThan(0.05)
    expect(colorDistanceOK(mid, b)).toBeGreaterThan(0.05)

    const lit = applyGelLight(a, { r: 255, g: 184, b: 74 }, 0.52)
    assertValidRgb(lit, 'gel light')

    const e0 = generateEndlessRound('2026-12-27', 0)
    const e0Again = generateEndlessRound('2026-12-27', 0)
    const e1 = generateEndlessRound('2026-12-27', 1)
    expect(e0).toEqual(e0Again)
    expect(e0.twistId).toBe('pure')
    expect(e1.twistId).toBe('afterimage')
  })
})
