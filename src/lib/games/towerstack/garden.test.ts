import { describe, expect, it, vi } from 'vitest'
import { FIELD_W, MAX_WIDTH, newGame } from './engine'
import {
  ALTITUDE_BANDS,
  altitudeBandFor,
  BASE_REST_Y,
  BLOCK_H,
  BLOCK_MATERIALS,
  blockMaterialForLevel,
  cameraTargetFor,
  COMBO_PIPS_COUNT,
  computeSafeCalloutY,
  computeSafeLaneTagY,
  createTowerEffects,
  drawGardenTower,
  evaluateDropFeedback,
  feverSkyStyleFor,
  fieldToCanvasW,
  fieldToCanvasX,
  hasActiveEffects,
  lerpHex,
  milestoneTierForLevel,
  nextMilestoneFor,
  OVERLAY_SHIELD_MS,
  PAGODA_TITLE_MIN_LEVEL,
  PLAY_INSET,
  skySampleFor,
  spawnLandFeedback,
  spawnSlivers,
  stepTowerEffects,
  streakFeverTier,
  TAG_PILL_H,
  TOWER_COLORS,
  towerHintCopy,
  towerOverTitle,
  VIEW_H,
  worldTopOf,
} from './garden'

// ---- WCAG 2.1 + Machado CVD verification helpers ----

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  return [
    parseInt(h.slice(0, 2), 16) / 255,
    parseInt(h.slice(2, 4), 16) / 255,
    parseInt(h.slice(4, 6), 16) / 255,
  ]
}

function srgbToLin(c: number): number {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function linToSrgb(c: number): number {
  const cl = Math.max(0, Math.min(1, c))
  return cl <= 0.0031308 ? 12.92 * cl : 1.055 * cl ** (1 / 2.4) - 0.055
}

function relLum([r, g, b]: [number, number, number]): number {
  return 0.2126 * srgbToLin(r) + 0.7152 * srgbToLin(g) + 0.0722 * srgbToLin(b)
}

function contrastRgb(a: [number, number, number], b: [number, number, number]): number {
  const l1 = relLum(a)
  const l2 = relLum(b)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

function contrastRatio(hex1: string, hex2: string): number {
  return contrastRgb(hexToRgb(hex1), hexToRgb(hex2))
}

const MACHADO: Record<'protan' | 'deutan' | 'tritan', number[][]> = {
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritan: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
}

function simCvd(rgb: [number, number, number], mode: 'normal' | 'protan' | 'deutan' | 'tritan'): [number, number, number] {
  if (mode === 'normal') return rgb
  const m = MACHADO[mode]
  const lin = rgb.map(srgbToLin)
  return [
    linToSrgb(m[0][0] * lin[0] + m[0][1] * lin[1] + m[0][2] * lin[2]),
    linToSrgb(m[1][0] * lin[0] + m[1][1] * lin[1] + m[1][2] * lin[2]),
    linToSrgb(m[2][0] * lin[0] + m[2][1] * lin[1] + m[2][2] * lin[2]),
  ]
}

function rgbToLab(rgb: [number, number, number]): [number, number, number] {
  const [r, g, b] = rgb.map(srgbToLin)
  const x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047
  const y = r * 0.2126729 + g * 0.7151522 + b * 0.072175
  const z = (r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const fx = f(x)
  const fy = f(y)
  const fz = f(z)
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)]
}

function deltaE(a: [number, number, number], b: [number, number, number]): number {
  const [l1, a1, b1] = rgbToLab(a)
  const [l2, a2, b2] = rgbToLab(b)
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
}

describe('Tower Stack Garden Sky Pagoda — palette, WCAG 2.1 & Machado CVD', () => {
  it('guarantees adjacent block ΔE ≥ 18 across Normal, Protan, Deutan, and Tritan', () => {
    const modes: ('normal' | 'protan' | 'deutan' | 'tritan')[] = ['normal', 'protan', 'deutan', 'tritan']
    for (let i = 0; i < BLOCK_MATERIALS.length; i++) {
      const a = blockMaterialForLevel(i)
      const b = blockMaterialForLevel(i + 1)
      for (const mode of modes) {
        const de = deltaE(simCvd(hexToRgb(a.faceTop), mode), simCvd(hexToRgb(b.faceTop), mode))
        expect(de, `${a.id} -> ${b.id} (${mode})`).toBeGreaterThanOrEqual(18)
      }
    }
  })

  it('meets WCAG AA text (≥4.5:1) and non-text UI (≥3.0:1) contrast on all DOM & canvas tokens', () => {
    const textPairs: [string, string, string][] = [
      ['inkDeep on pillBg', TOWER_COLORS.inkDeep, TOWER_COLORS.pillBg],
      ['inkSoft on pillBg', TOWER_COLORS.inkSoft, TOWER_COLORS.pillBg],
      ['btnInk on btnBg', TOWER_COLORS.btnInk, TOWER_COLORS.btnBg],
      ['btnDisabledInk on btnDisabledBg', TOWER_COLORS.btnDisabledInk, TOWER_COLORS.btnDisabledBg],
      ['primaryBtnInk on primaryBtnBg', TOWER_COLORS.primaryBtnInk, TOWER_COLORS.primaryBtnBg],
      ['dangerBtnInk on dangerBtnBg', TOWER_COLORS.dangerBtnInk, TOWER_COLORS.dangerBtnBg],
      ['badgeBestInk on badgeBestBg', TOWER_COLORS.badgeBestInk, TOWER_COLORS.badgeBestBg],
      ['badgeWideInk on badgeWideBg', TOWER_COLORS.badgeWideInk, TOWER_COLORS.badgeWideBg],
      ['comboPipGlowInk on comboPipGlowBg', TOWER_COLORS.comboPipGlowInk, TOWER_COLORS.comboPipGlowBg],
      ['overlayGoalInk on modalBg', TOWER_COLORS.overlayGoalInk, TOWER_COLORS.modalBg],
      ['overlayAccentInk on cozy #f3d9aa', TOWER_COLORS.overlayAccentInk, '#f3d9aa'],
      ['overlaySuccessInk on cozy #f3d9aa', TOWER_COLORS.overlaySuccessInk, '#f3d9aa'],
      ['submitDisabledInk on submitDisabledBg', TOWER_COLORS.submitDisabledInk, TOWER_COLORS.submitDisabledBg],
    ]
    const cvdModes: ('normal' | 'protan' | 'deutan' | 'tritan')[] = ['normal', 'protan', 'deutan', 'tritan']
    for (const [label, fg, bg] of textPairs) {
      for (const mode of cvdModes) {
        expect(contrastRgb(simCvd(hexToRgb(fg), mode), simCvd(hexToRgb(bg), mode)), `${label} (${mode})`).toBeGreaterThanOrEqual(4.5)
      }
    }

    const uiPairs: [string, string, string][] = [
      ['pillBorder on paperBg', TOWER_COLORS.pillBorder, TOWER_COLORS.paperBg],
      ['btnDisabledBorder on paperBg', TOWER_COLORS.btnDisabledBorder, TOWER_COLORS.paperBg],
      ['btnDisabledBorder on btnDisabledBg', TOWER_COLORS.btnDisabledBorder, TOWER_COLORS.btnDisabledBg],
      ['focusRing on paperBg', TOWER_COLORS.focusRing, TOWER_COLORS.paperBg],
      ['focusRingDark on modalBg', TOWER_COLORS.focusRingDark, TOWER_COLORS.modalBg],
      ['comboPipFilled on pillBg', TOWER_COLORS.comboPipFilled, TOWER_COLORS.pillBg],
      ['cardSubBorder on modalBg', TOWER_COLORS.cardSubBorder, TOWER_COLORS.modalBg],
      ['cardSubBorder on cardSubBg', TOWER_COLORS.cardSubBorder, TOWER_COLORS.cardSubBg],
    ]
    for (const [label, fg, bg] of uiPairs) {
      expect(contrastRatio(fg, bg), label).toBeGreaterThanOrEqual(3.0)
    }
    expect(contrastRatio(TOWER_COLORS.cardSubBorder, TOWER_COLORS.modalBg)).toBeGreaterThanOrEqual(4.4)

    // Bounce wall guides, alpha src-over rulerLine, BEST line/border, wide border, tagBorder & dark block rim
    // across all 4 skies × 3 stops × 4 CVD modes — BOTH plain AND under Tier 3 max fever aura + sunbeam ray overlap
    const compRgb = (fg: [number, number, number], a: number, bg: [number, number, number]): [number, number, number] => [
      fg[0] * a + bg[0] * (1 - a),
      fg[1] * a + bg[1] * (1 - a),
      fg[2] * a + bg[2] * (1 - a),
    ]
    const rgbaOverRgb = (rgbaStr: string, bgRgb: [number, number, number]): [number, number, number] => {
      const m = rgbaStr.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/)
      if (!m) return hexToRgb(rgbaStr)
      const fg: [number, number, number] = [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255]
      const a = m[4] === undefined ? 1 : Number(m[4])
      return compRgb(fg, a, bgRgb)
    }
    const modes: ('normal' | 'protan' | 'deutan' | 'tritan')[] = ['normal', 'protan', 'deutan', 'tritan']
    for (const band of ALTITUDE_BANDS) {
      expect(contrastRatio(band.tagInk, band.tagBg), `${band.id} tagInk vs tagBg`).toBeGreaterThanOrEqual(4.5)
      const fever = feverSkyStyleFor(3, band.isDark)
      const auraRgb = hexToRgb(fever.auraHex)
      const rayRgb = hexToRgb(fever.rayHex)
      const auraA = fever.maxAuraAlpha * fever.auraStopAlpha
      const rayA = fever.maxAuraAlpha * fever.rayAlphaScale
      for (const skyHex of [band.skyTop, band.skyMid, band.skyBot]) {
        const plainRgb = hexToRgb(skyHex)
        const auraCompRgb = compRgb(auraRgb, auraA, plainRgb)
        const feverMaxRgb = compRgb(rayRgb, rayA, auraCompRgb)
        for (const [stateName, bgRgb] of [
          ['plain', plainRgb],
          ['fever3Max', feverMaxRgb],
        ] as const) {
          const rulerRgb = rgbaOverRgb(band.rulerLine, bgRgb)
          for (const mode of modes) {
            const bgSim = simCvd(bgRgb, mode)
            expect(contrastRgb(simCvd(hexToRgb(band.wallGuide), mode), bgSim), `${band.id} ${stateName} wallGuide (${mode})`).toBeGreaterThanOrEqual(3.0)
            expect(contrastRgb(simCvd(rulerRgb, mode), bgSim), `${band.id} ${stateName} rulerLine (${mode})`).toBeGreaterThanOrEqual(3.0)
            expect(contrastRgb(simCvd(hexToRgb(band.bestLine), mode), bgSim), `${band.id} ${stateName} bestLine (${mode})`).toBeGreaterThanOrEqual(3.0)
            expect(contrastRgb(simCvd(hexToRgb(band.bestTagBorder), mode), bgSim), `${band.id} ${stateName} bestTagBorder (${mode})`).toBeGreaterThanOrEqual(3.0)
            expect(contrastRgb(simCvd(hexToRgb(band.wideCalloutBorder), mode), bgSim), `${band.id} ${stateName} wideCalloutBorder (${mode})`).toBeGreaterThanOrEqual(3.0)
            expect(contrastRgb(simCvd(hexToRgb(band.tagBorder), mode), bgSim), `${band.id} ${stateName} tagBorder (${mode})`).toBeGreaterThanOrEqual(3.0)
            if (band.isDark) {
              expect(contrastRgb(simCvd(hexToRgb(band.darkBlockRim), mode), bgSim), `${band.id} ${stateName} darkBlockRim (${mode})`).toBeGreaterThanOrEqual(5.0)
            }
          }
        }
      }
    }
  })

  it('enforces game over shield ≥ 400ms', () => {
    expect(OVERLAY_SHIELD_MS).toBeGreaterThanOrEqual(400)
  })
})

describe('Altitude bands, milestones, camera & sky interpolation', () => {
  it('maps levels 0–9, 10–19, 20–29, 30+ to the 4 garden sky bands', () => {
    expect(altitudeBandFor(0).id).toBe('morning')
    expect(altitudeBandFor(9).id).toBe('morning')
    expect(altitudeBandFor(10).id).toBe('golden')
    expect(altitudeBandFor(19).id).toBe('golden')
    expect(altitudeBandFor(20).id).toBe('twilight')
    expect(altitudeBandFor(29).id).toBe('twilight')
    expect(altitudeBandFor(30).id).toBe('stratosphere')
    expect(altitudeBandFor(85).id).toBe('stratosphere')
  })

  it('computes next 10-floor altitude milestone cleanly', () => {
    expect(nextMilestoneFor(0)).toEqual({ target: 10, label: 'Golden Sunset' })
    expect(nextMilestoneFor(9)).toEqual({ target: 10, label: 'Golden Sunset' })
    expect(nextMilestoneFor(10)).toEqual({ target: 20, label: 'Twilight Sky' })
    expect(nextMilestoneFor(27)).toEqual({ target: 30, label: 'Starlight Canopy' })
    expect(nextMilestoneFor(35)).toEqual({ target: 40, label: 'Starlight Canopy' })
  })

  it('smoothly interpolates sky colors and introduces stars at twilight+', () => {
    expect(lerpHex('#000000', '#ffffff', 0)).toBe('#000000')
    expect(lerpHex('#000000', '#ffffff', 1)).toBe('#ffffff')
    const s0 = skySampleFor(0)
    const s9 = skySampleFor(9)
    const s30 = skySampleFor(30)
    expect(s0.starAlpha).toBe(0)
    expect(s9.skyTop).not.toBe(s0.skyTop)
    expect(s30.starAlpha).toBe(1)
  })

  it('grounds the base block on the stone pedestal at start and rises smoothly afterward', () => {
    expect(cameraTargetFor(1)).toBe(-BASE_REST_Y)
    expect(worldTopOf(0) - cameraTargetFor(1)).toBe(BASE_REST_Y)
    expect(cameraTargetFor(12)).toBeLessThan(-BASE_REST_Y)
    expect(BLOCK_H).toBe(24)
    expect(VIEW_H).toBe(416)
  })
})

describe('Perfect combo pips, width expansion feedback & device-split hints', () => {
  it('signals width regrowth and combo pips accurately', () => {
    const normal = evaluateDropFeedback({ prevWidth: 120, placedWidth: 100, perfect: false, comboAfter: 0 })
    expect(normal.grew).toBe(false)
    expect(normal.canGrowNext).toBe(true)
    expect(normal.pipsFilled).toBe(0)
    expect(normal.calloutText).toBe('+1')
    expect(normal.calloutTone).toBe('normal')

    const grew = evaluateDropFeedback({ prevWidth: 100, placedWidth: 106, perfect: true, comboAfter: 1 })
    expect(grew.grew).toBe(true)
    expect(grew.growthPx).toBe(6)
    expect(grew.pipsFilled).toBe(1)
    expect(grew.calloutText).toBe('PERFECT · WIDE +')
    expect(grew.calloutTone).toBe('wide')

    const streak3 = evaluateDropFeedback({ prevWidth: MAX_WIDTH, placedWidth: MAX_WIDTH, perfect: true, comboAfter: COMBO_PIPS_COUNT })
    expect(streak3.grew).toBe(false)
    expect(streak3.canGrowNext).toBe(false)
    expect(streak3.pipsFilled).toBe(COMBO_PIPS_COUNT)
    expect(streak3.calloutText).toBe('PERFECT ×3')
    expect(streak3.calloutTone).toBe('perfect')
  })

  it('never leaks Space/click into mobile hints or contradictory New Game copy on game over', () => {
    for (const phase of ['ready', 'playing', 'paused', 'over'] as const) {
      for (const canGrow of [false, true]) {
        const copy = towerHintCopy(phase, canGrow)
        expect(copy.mobile).not.toMatch(/Space|click/i)
        if (phase === 'over') {
          expect(copy.mobile).not.toMatch(/New Game/i)
          expect(copy.desktop).not.toMatch(/New Game/i)
        }
      }
    }
  })
})

describe('Physics slivers, effects lifecycle & renderer smoke', () => {
  it('spawns colored rotating slivers and settles cleanly to inactive (0fps rAF stop)', () => {
    const fx = createTowerEffects(cameraTargetFor(1))
    spawnSlivers(fx, [{ x: 225, width: 24 }], 3, 280, false, 160, false)
    expect(fx.slivers).toHaveLength(1)
    expect(fx.slivers[0].level).toBe(3)
    expect(fx.slivers[0].vrot).toBeGreaterThan(0)

    const fb = evaluateDropFeedback({ prevWidth: 110, placedWidth: 116, perfect: true, comboAfter: 2 })
    spawnLandFeedback(fx, { placed: { x: 102, width: 116 }, level: 4, screenY: 250, feedback: fb }, false)
    expect(fx.ripples).toHaveLength(1)
    expect(fx.callouts).toHaveLength(1)
    expect(fx.sparks.length).toBeGreaterThan(0)
    expect(hasActiveEffects(fx, true)).toBe(true)

    let active = true
    for (let i = 0; i < 120 && active; i++) {
      active = stepTowerEffects(fx, cameraTargetFor(1), 1, true, false)
    }
    expect(active).toBe(false)
    expect(fx.slivers).toHaveLength(0)
    expect(fx.recapZoom).toBe(1)
  })

  it('suppresses particles/slivers/callouts and settles instantly under reduced-motion', () => {
    const fx = createTowerEffects(cameraTargetFor(1))
    spawnSlivers(fx, [{ x: 225, width: 24 }], 2, 280, true, 160, true)
    const fb = evaluateDropFeedback({ prevWidth: 110, placedWidth: 116, perfect: true, comboAfter: 1 })
    spawnLandFeedback(fx, { placed: { x: 102, width: 116 }, level: 2, screenY: 250, feedback: fb }, true)
    expect(fx.slivers).toHaveLength(0)
    expect(fx.callouts).toHaveLength(0)
    expect(fx.ripples).toHaveLength(0)

    const active = stepTowerEffects(fx, cameraTargetFor(5), 1, true, true)
    expect(active).toBe(false)
    expect(fx.recapZoom).toBe(1)
    expect(fx.camera).toBe(cameraTargetFor(5))
  })

  it('renders Garden Sky Pagoda canvas without throwing in gameplay & recap zoom states', () => {
    const ctx = {
      clearRect: vi.fn(),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      arcTo: vi.fn(),
      arc: vi.fn(),
      ellipse: vi.fn(),
      closePath: vi.fn(),
      clip: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      setLineDash: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      rotate: vi.fn(),
      fillText: vi.fn(),
      measureText: vi.fn((t: string) => ({ width: t.length * 7 })),
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      globalAlpha: 1,
      font: '',
      textAlign: 'left',
      textBaseline: 'alphabetic',
    } as unknown as CanvasRenderingContext2D

    const state = newGame()
    const fx = createTowerEffects(cameraTargetFor(state.tower.length))
    drawGardenTower(ctx, state, fx, { phase: 'ready', best: 12, reduced: false })
    expect(ctx.fillRect).toHaveBeenCalled()
    expect(FIELD_W).toBe(320)

    fx.recapZoom = 1
    drawGardenTower(ctx, { ...state, over: true, moving: null }, fx, {
      phase: 'over',
      best: 12,
      reduced: false,
    })
    expect(ctx.scale).toHaveBeenCalled()

    // Dark sky (stratosphere level 32) uses bright rim & bright BEST line
    const strokes: string[] = []
    const darkCtx = {
      ...ctx,
      set strokeStyle(v: string) {
        strokes.push(v)
      },
      get strokeStyle() {
        return strokes[strokes.length - 1] ?? ''
      },
    } as unknown as CanvasRenderingContext2D
    const tallTower = Array.from({ length: 33 }, () => ({ x: 95, width: 130 }))
    const tallFx = createTowerEffects(cameraTargetFor(tallTower.length))
    drawGardenTower(
      darkCtx,
      { ...state, tower: tallTower, score: 32 },
      tallFx,
      { phase: 'playing', best: 32, reduced: false },
    )
    expect(strokes).toContain('#ffd966')
    expect(strokes).toContain('#fff3dc')
  })

  it('enforces safe canvas inset, 0px BEST/callout vs moving-block overlap, milestone tiers, fever tiers & contextual over titles', () => {
    // 1. Safe horizontal inset keeps ready & bouncing blocks well clear of left/right rails
    expect(fieldToCanvasX(0)).toBe(PLAY_INSET)
    expect(fieldToCanvasX(0)).toBeGreaterThanOrEqual(10)
    expect(fieldToCanvasX(FIELD_W - 130) + fieldToCanvasW(130)).toBeCloseTo(FIELD_W - PLAY_INSET, 5)

    // 2. BEST / 10F tags and callouts never overlap moving block [movingTop, movingTop + BLOCK_H]
    const movingTop = 180
    const movingBot = movingTop + BLOCK_H
    const halfPill = TAG_PILL_H / 2
    for (const naturalY of [movingTop - 10, movingTop, movingTop + 12, movingBot, movingBot + 10]) {
      const safeY = computeSafeLaneTagY(naturalY, movingTop)
      const overlaps = safeY + halfPill > movingTop && safeY - halfPill < movingBot
      expect(overlaps, `tag naturalY=${naturalY} -> safeY=${safeY}`).toBe(false)
    }

    const fx = createTowerEffects(cameraTargetFor(5))
    const fb3 = evaluateDropFeedback({ prevWidth: 110, placedWidth: 116, perfect: true, comboAfter: 3 })
    expect(fb3.feverTier).toBe(1)
    spawnLandFeedback(fx, { placed: { x: 100, width: 116 }, level: 5, screenY: 204, feedback: fb3 }, false)
    // Next moving block is at 204 - 24 = 180; callout bottom must stay strictly above 180
    expect(fx.callouts[0].y + halfPill).toBeLessThan(180)
    expect(computeSafeCalloutY(190, 180) + halfPill).toBeLessThan(180)

    // 3. Tiered fever ripples & sparks for 3/5/8 streaks, and strict 0 under reduced-motion
    expect(streakFeverTier(2)).toBe(0)
    expect(streakFeverTier(3)).toBe(1)
    expect(streakFeverTier(5)).toBe(2)
    expect(streakFeverTier(8)).toBe(3)
    expect(fx.ripples.length).toBeGreaterThanOrEqual(2)
    expect(fx.feverGlow).toBe(1)

    const fx8 = createTowerEffects(cameraTargetFor(9))
    const fb8 = evaluateDropFeedback({ prevWidth: 110, placedWidth: 116, perfect: true, comboAfter: 8 })
    spawnLandFeedback(fx8, { placed: { x: 100, width: 116 }, level: 9, screenY: 204, feedback: fb8 }, false)
    expect(fx8.ripples).toHaveLength(3)
    expect(fx8.feverTier).toBe(3)

    const fxReduced = createTowerEffects(cameraTargetFor(9))
    spawnLandFeedback(fxReduced, { placed: { x: 100, width: 116 }, level: 9, screenY: 204, feedback: fb8 }, true)
    expect(fxReduced.ripples).toHaveLength(0)
    expect(fxReduced.sparks).toHaveLength(0)
    expect(fxReduced.feverTier).toBe(0)
    expect(fxReduced.feverGlow).toBe(0)

    // 4. Architectural milestone tiers (5F / 10F / 20F)
    expect(milestoneTierForLevel(0)).toBe(0)
    expect(milestoneTierForLevel(4)).toBe(0)
    expect(milestoneTierForLevel(5)).toBe(5)
    expect(milestoneTierForLevel(10)).toBe(10)
    expect(milestoneTierForLevel(15)).toBe(5)
    expect(milestoneTierForLevel(20)).toBe(20)

    // 5. Contextual game-over title (<10F vs >=10F vs new best)
    expect(PAGODA_TITLE_MIN_LEVEL).toBe(10)
    expect(towerOverTitle(0, false)).toBe('Run complete')
    expect(towerOverTitle(9, false)).toBe('Run complete')
    expect(towerOverTitle(10, false)).toBe('Pagoda complete')
    expect(towerOverTitle(24, false)).toBe('Pagoda complete')
    expect(towerOverTitle(3, true)).toBe('New best!')
  })
})
