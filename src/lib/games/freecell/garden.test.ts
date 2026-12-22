import { describe, expect, it } from 'vitest'
import {
  CASCADE_COLS,
  FREE_CELLS,
  SUITS,
  createGame,
  type Card,
  type State,
  type Suit,
} from './engine'
import {
  DESKTOP_CASCADE_LAYOUT,
  FREECELL_COLORS,
  MOBILE_CASCADE_LAYOUT,
  computeCascadeHeightPx,
  computeCascadeStepPx,
  computeGardenScore,
  computeHint,
  computeScoreBreakdown,
  findSmartMove,
  formatCardName,
  formatTime,
  freshDealNumber,
  getLegalTargets,
  getSupermoveCapacity,
  isAutoFinishReady,
  isDeadlocked,
  movableRunLength,
  rankLabel,
  suitColor,
  suitName,
  toSpecificFreeCell,
} from './garden'

// ── Test-local WCAG 2.1 + Alpha Src-Over + Machado (2009) CVD helpers ────────

type CvdType = 'protanopia' | 'deuteranopia' | 'tritanopia'

const MACHADO_MATRICES: Record<CvdType, readonly [number, number, number][]> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  return [
    parseInt(full.slice(0, 2), 16) / 255,
    parseInt(full.slice(2, 4), 16) / 255,
    parseInt(full.slice(4, 6), 16) / 255,
  ]
}

function rgbToHex(r: number, g: number, b: number): string {
  const toByte = (v: number) =>
    Math.round(Math.max(0, Math.min(1, v)) * 255)
      .toString(16)
      .padStart(2, '0')
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`
}

function srgbToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

function linearToSrgb(c: number): number {
  const clamped = Math.max(0, Math.min(1, c))
  return clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055
}

function compositeOver(fgHex: string, alpha: number, bgHex: string): string {
  const [fr, fg, fb] = hexToRgb(fgHex)
  const [br, bg, bb] = hexToRgb(bgHex)
  const a = Math.max(0, Math.min(1, alpha))
  return rgbToHex(fr * a + br * (1 - a), fg * a + bg * (1 - a), fb * a + bb * (1 - a))
}

function brightenHex(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex)
  return rgbToHex(Math.min(1, r * factor), Math.min(1, g * factor), Math.min(1, b * factor))
}

function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map(srgbToLinear)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

function cvdHex(hex: string, type: CvdType): string {
  const [r, g, b] = hexToRgb(hex).map(srgbToLinear)
  const m = MACHADO_MATRICES[type]
  const nr = linearToSrgb(m[0][0] * r + m[0][1] * g + m[0][2] * b)
  const ng = linearToSrgb(m[1][0] * r + m[1][1] * g + m[1][2] * b)
  const nb = linearToSrgb(m[2][0] * r + m[2][1] * g + m[2][2] * b)
  return rgbToHex(nr, ng, nb)
}

function cvdContrast(a: string, b: string, type: CvdType): number {
  return contrast(cvdHex(a, type), cvdHex(b, type))
}

function c(rank: number, suit: Suit): Card {
  return { rank, suit }
}

function mkState(over: Partial<State> = {}): State {
  return {
    cascades: Array.from({ length: CASCADE_COLS }, () => []),
    freeCells: Array.from({ length: FREE_CELLS }, () => null),
    foundations: [[], [], [], []],
    status: 'playing',
    moves: 0,
    ...over,
  }
}

function foundationPile(suit: Suit, upToRank: number): Card[] {
  const out: Card[] = []
  for (let r = 1; r <= upToRank; r++) out.push(c(r, suit))
  return out
}

describe('FreeCell Garden — WCAG 2.1 + Alpha Src-Over + Machado CVD Palette Audit', () => {
  const CVD_MODES: readonly CvdType[] = ['protanopia', 'deuteranopia', 'tritanopia']
  const PAPER_BG = '#fffaf0'
  const COZY_OVERLAY_BOTTOM = '#f3d9aa'

  const TEXT_PAIRS: readonly [string, string, string][] = [
    ['zoneLabelInk on feltTop', FREECELL_COLORS.zoneLabelInk, FREECELL_COLORS.feltTop],
    ['zoneLabelInk on feltBottom', FREECELL_COLORS.zoneLabelInk, FREECELL_COLORS.feltBottom],
    ['zoneLabelInk on feltDeep', FREECELL_COLORS.zoneLabelInk, FREECELL_COLORS.feltDeep],
    ['suitSpade on cardBg', FREECELL_COLORS.suitSpade, FREECELL_COLORS.cardBg],
    ['suitHeart on cardBg', FREECELL_COLORS.suitHeart, FREECELL_COLORS.cardBg],
    ['suitDiamond4 on cardBg', FREECELL_COLORS.suitDiamond4, FREECELL_COLORS.cardBg],
    ['suitClub4 on cardBg', FREECELL_COLORS.suitClub4, FREECELL_COLORS.cardBg],
    ['suitSpade on cardBgBottom', FREECELL_COLORS.suitSpade, FREECELL_COLORS.cardBgBottom],
    ['suitHeart on cardBgBottom', FREECELL_COLORS.suitHeart, FREECELL_COLORS.cardBgBottom],
    ['suitDiamond4 on cardBgBottom', FREECELL_COLORS.suitDiamond4, FREECELL_COLORS.cardBgBottom],
    ['suitClub4 on cardBgBottom', FREECELL_COLORS.suitClub4, FREECELL_COLORS.cardBgBottom],
    ['suitSpade on homeMatBg', FREECELL_COLORS.suitSpade, FREECELL_COLORS.homeMatBg],
    ['suitHeart on homeMatBg', FREECELL_COLORS.suitHeart, FREECELL_COLORS.homeMatBg],
    ['suitDiamond4 on homeMatBg', FREECELL_COLORS.suitDiamond4, FREECELL_COLORS.homeMatBg],
    ['suitClub4 on homeMatBg', FREECELL_COLORS.suitClub4, FREECELL_COLORS.homeMatBg],
    ['suitSpade on legalCardBg', FREECELL_COLORS.suitSpade, FREECELL_COLORS.legalCardBg],
    ['suitHeart on legalCardBg', FREECELL_COLORS.suitHeart, FREECELL_COLORS.legalCardBg],
    ['suitDiamond4 on legalCardBg', FREECELL_COLORS.suitDiamond4, FREECELL_COLORS.legalCardBg],
    ['suitClub4 on legalCardBg', FREECELL_COLORS.suitClub4, FREECELL_COLORS.legalCardBg],
    ['suitSpade on legalCardBgBottom', FREECELL_COLORS.suitSpade, FREECELL_COLORS.legalCardBgBottom],
    ['suitHeart on legalCardBgBottom', FREECELL_COLORS.suitHeart, FREECELL_COLORS.legalCardBgBottom],
    ['suitDiamond4 on legalCardBgBottom', FREECELL_COLORS.suitDiamond4, FREECELL_COLORS.legalCardBgBottom],
    ['suitClub4 on legalCardBgBottom', FREECELL_COLORS.suitClub4, FREECELL_COLORS.legalCardBgBottom],
    ['suitSpade on courtAccentBg', FREECELL_COLORS.suitSpade, FREECELL_COLORS.courtAccentBg],
    ['suitHeart on courtAccentBg', FREECELL_COLORS.suitHeart, FREECELL_COLORS.courtAccentBg],
    ['suitDiamond4 on courtAccentBg', FREECELL_COLORS.suitDiamond4, FREECELL_COLORS.courtAccentBg],
    ['suitClub4 on courtAccentBg', FREECELL_COLORS.suitClub4, FREECELL_COLORS.courtAccentBg],
    ['supermoveInk on supermoveBg', FREECELL_COLORS.supermoveInk, FREECELL_COLORS.supermoveBg],
    ['inkDeep on pillBg', FREECELL_COLORS.inkDeep, FREECELL_COLORS.pillBg],
    ['inkSoft on pillBg', FREECELL_COLORS.inkSoft, FREECELL_COLORS.pillBg],
    ['statAccentInk on pillBg', FREECELL_COLORS.statAccentInk, FREECELL_COLORS.pillBg],
    ['deltaInk on pillBg', FREECELL_COLORS.deltaInk, FREECELL_COLORS.pillBg],
    ['statAccentInk on cozyOverlayBottom', FREECELL_COLORS.statAccentInk, COZY_OVERLAY_BOTTOM],
    ['deltaInk on cozyOverlayBottom', FREECELL_COLORS.deltaInk, COZY_OVERLAY_BOTTOM],
    ['primaryBtnInk on primaryBtnBg', FREECELL_COLORS.primaryBtnInk, FREECELL_COLORS.primaryBtnBg],
    ['primaryBtnInk on primaryBtnBg hover(1.08)', FREECELL_COLORS.primaryBtnInk, brightenHex(FREECELL_COLORS.primaryBtnBg, 1.08)],
    ['forestBtnInk on forestBtnBg', FREECELL_COLORS.forestBtnInk, FREECELL_COLORS.forestBtnBg],
    ['disabledBtnInk on disabledBtnBg', FREECELL_COLORS.disabledBtnInk, FREECELL_COLORS.disabledBtnBg],
    ['deadlockInk on deadlockBg', FREECELL_COLORS.deadlockInk, FREECELL_COLORS.deadlockBg],
    ['inkDeep on modalBg', FREECELL_COLORS.inkDeep, FREECELL_COLORS.modalBg],
    ['inkSoft on modalBg', FREECELL_COLORS.inkSoft, FREECELL_COLORS.modalBg],
    ['hintBannerInk on hintBannerBg', FREECELL_COLORS.hintBannerInk, FREECELL_COLORS.hintBannerBg],
    ['deltaInk on deltaBg', FREECELL_COLORS.deltaInk, FREECELL_COLORS.deltaBg],
  ]

  const UI_PAIRS: readonly [string, string, string][] = [
    ['slotBorder on feltTop', FREECELL_COLORS.slotBorder, FREECELL_COLORS.feltTop],
    ['slotBorder on feltBottom', FREECELL_COLORS.slotBorder, FREECELL_COLORS.feltBottom],
    ['slotBorder on slotBg', FREECELL_COLORS.slotBorder, FREECELL_COLORS.slotBg],
    ['brassDivider on feltTop', FREECELL_COLORS.brassDivider, FREECELL_COLORS.feltTop],
    ['homeMatBorder on homeMatBg', FREECELL_COLORS.homeMatBorder, FREECELL_COLORS.homeMatBg],
    ['homeMatBg on feltTop', FREECELL_COLORS.homeMatBg, FREECELL_COLORS.feltTop],
    ['cardBg on feltTop', FREECELL_COLORS.cardBg, FREECELL_COLORS.feltTop],
    ['cardBorder on cardBg', FREECELL_COLORS.cardBorder, FREECELL_COLORS.cardBg],
    ['selectedRing on feltTop', FREECELL_COLORS.selectedRing, FREECELL_COLORS.feltTop],
    ['legalRing on feltTop', FREECELL_COLORS.legalRing, FREECELL_COLORS.feltTop],
    ['legalRing on legalSlotBg', FREECELL_COLORS.legalRing, FREECELL_COLORS.legalSlotBg],
    ['hintRing on feltTop', FREECELL_COLORS.hintRing, FREECELL_COLORS.feltTop],
    ['boardFocusRing on feltTop', FREECELL_COLORS.boardFocusRing, FREECELL_COLORS.feltTop],
    ['boardFocusRing on feltBottom', FREECELL_COLORS.boardFocusRing, FREECELL_COLORS.feltBottom],
    ['pillBorder on paperBg', FREECELL_COLORS.pillBorder, PAPER_BG],
    ['disabledBtnBorder on paperBg', FREECELL_COLORS.disabledBtnBorder, PAPER_BG],
    ['deadlockBorder on deadlockBg', FREECELL_COLORS.deadlockBorder, FREECELL_COLORS.deadlockBg],
    ['focusRing on paperBg', FREECELL_COLORS.focusRing, PAPER_BG],
    ['modalRule on modalBg', FREECELL_COLORS.modalRule, FREECELL_COLORS.modalBg],
    ['modalRule on pillBg', FREECELL_COLORS.modalRule, FREECELL_COLORS.pillBg],
    ['modalRule on courtAccentBg', FREECELL_COLORS.modalRule, FREECELL_COLORS.courtAccentBg],
    ['courtGold on courtAccentBg', FREECELL_COLORS.courtGold, FREECELL_COLORS.courtAccentBg],
    ['courtLeaf on courtAccentBg', FREECELL_COLORS.courtLeaf, FREECELL_COLORS.courtAccentBg],
    ['courtGold on legalCardBg', FREECELL_COLORS.courtGold, FREECELL_COLORS.legalCardBg],
    ['supermoveBorder on supermoveBg', FREECELL_COLORS.supermoveBorder, FREECELL_COLORS.supermoveBg],
    ['supermoveBorder on feltTop', FREECELL_COLORS.supermoveBorder, FREECELL_COLORS.feltTop],
    ['deltaBorder on paperBg', FREECELL_COLORS.deltaBorder, PAPER_BG],
    ['deltaBorder on pillBg', FREECELL_COLORS.deltaBorder, FREECELL_COLORS.pillBg],
  ]

  it('every text pair meets WCAG AA (>= 4.5:1) in normal vision and all 3 Machado CVD modes', () => {
    for (const [label, fg, bg] of TEXT_PAIRS) {
      expect(contrast(fg, bg), `${label} normal`).toBeGreaterThanOrEqual(4.5)
      for (const cvd of CVD_MODES) {
        expect(cvdContrast(fg, bg, cvd), `${label} ${cvd}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('every non-text UI boundary/ring/slot/court pair meets WCAG (>= 3.0:1) in normal and CVD modes', () => {
    for (const [label, fg, bg] of UI_PAIRS) {
      expect(contrast(fg, bg), `${label} normal`).toBeGreaterThanOrEqual(3.0)
      for (const cvd of CVD_MODES) {
        expect(cvdContrast(fg, bg, cvd), `${label} ${cvd}`).toBeGreaterThanOrEqual(3.0)
      }
    }
  })

  it('alpha src-over compositeOver blends modal backdrop and maintains high contrast', () => {
    const backdropOverFelt = compositeOver('#102018', 0.72, FREECELL_COLORS.feltTop)
    expect(luminance(backdropOverFelt)).toBeLessThan(luminance(FREECELL_COLORS.feltTop))
    expect(contrast(FREECELL_COLORS.modalBg, backdropOverFelt)).toBeGreaterThanOrEqual(10)
  })

  it('2-Color vs 4-Color suitColor returns distinct botanical inks in 4-Color mode', () => {
    expect(suitColor('S', '2-color')).toBe(suitColor('C', '2-color'))
    expect(suitColor('H', '2-color')).toBe(suitColor('D', '2-color'))
    const four = new Set(SUITS.map((s) => suitColor(s, '4-color')))
    expect(four.size).toBe(4)
  })
})

describe('FreeCell Garden — Labels, Formatting & Deal Numbers', () => {
  it('formats card names, ranks, suits, times, and deterministic deal numbers', () => {
    expect(rankLabel(1)).toBe('A')
    expect(rankLabel(10)).toBe('10')
    expect(rankLabel(11)).toBe('J')
    expect(rankLabel(12)).toBe('Q')
    expect(rankLabel(13)).toBe('K')
    expect(suitName('S')).toBe('Spades')
    expect(suitName('H')).toBe('Hearts')
    expect(formatCardName(c(12, 'H'))).toBe('Q of Hearts')
    expect(formatTime(0)).toBe('0:00')
    expect(formatTime(65)).toBe('1:05')
    expect(formatTime(-10)).toBe('0:00')

    const lo = freshDealNumber(() => 0)
    const hi = freshDealNumber(() => 0.999999)
    expect(lo).toBe(1000)
    expect(hi).toBe(99999)
  })
})

describe('FreeCell Garden — Targeted FreeCell Placement & Legal Targets', () => {
  it('toSpecificFreeCell places top card into exact clicked FreeCell #2 or #3', () => {
    const state = mkState({
      cascades: [[c(9, 'S'), c(5, 'H')], [], [], [], [], [], [], []],
    })
    const toCell2 = toSpecificFreeCell(state, 0, 2)
    expect(toCell2).not.toBe(state)
    expect(toCell2.freeCells[0]).toBeNull()
    expect(toCell2.freeCells[1]).toBeNull()
    expect(toCell2.freeCells[2]).toEqual(c(5, 'H'))
    expect(toCell2.freeCells[3]).toBeNull()
    expect(toCell2.cascades[0]).toEqual([c(9, 'S')])
    expect(toCell2.moves).toBe(1)

    const toCell3 = toSpecificFreeCell(toCell2, 0, 3)
    expect(toCell3.freeCells[2]).toEqual(c(5, 'H'))
    expect(toCell3.freeCells[3]).toEqual(c(9, 'S'))
    expect(toCell3.moves).toBe(2)

    expect(toSpecificFreeCell(toCell2, 0, 2)).toBe(toCell2)
    expect(toSpecificFreeCell(toCell2, 1, 0)).toBe(toCell2)
  })

  it('getLegalTargets highlights valid foundations, cascades, and empty free cells', () => {
    const state = mkState({
      cascades: [
        [c(7, 'S'), c(1, 'H')],
        [c(2, 'S')],
        [c(8, 'D')],
        [],
        [c(6, 'C')],
        [c(5, 'D')],
        [c(4, 'S')],
        [c(3, 'H')],
      ],
      freeCells: [c(10, 'C'), null, null, c(9, 'D')],
    })
    const targets = getLegalTargets(state, { kind: 'cascade', col: 0, index: 1 })
    expect([...targets.foundations]).toEqual([1])
    expect([...targets.freeCells].sort()).toEqual([1, 2])
    expect(targets.cascades.has(1)).toBe(true)
    expect(targets.cascades.has(3)).toBe(true)
    expect(targets.cascades.has(2)).toBe(false)

    const runState = mkState({
      cascades: [[c(8, 'S'), c(7, 'H')], [c(9, 'D')], [], [], [], [], [], []],
    })
    expect(movableRunLength(runState, 0, 0)).toBe(2)
    const runTargets = getLegalTargets(runState, { kind: 'cascade', col: 0, index: 0 })
    expect(runTargets.freeCells.size).toBe(0)
    expect(runTargets.foundations.size).toBe(0)
    expect(runTargets.cascades.has(1)).toBe(true)
    expect(runTargets.cascades.has(2)).toBe(true)
  })
})

describe('FreeCell Garden — Auto-Finish, Smart Move & Tactical Hint', () => {
  it('isAutoFinishReady is false on fresh deals (even with top Ace) and true ONLY when sweep wins 52/52', () => {
    for (let seed = 1000; seed < 1020; seed++) {
      expect(isAutoFinishReady(createGame(seed)), `seed ${seed}`).toBe(false)
    }

    const endgame = mkState({
      foundations: [
        foundationPile('S', 12),
        foundationPile('H', 12),
        foundationPile('D', 13),
        foundationPile('C', 13),
      ],
      cascades: [[c(13, 'S')], [c(13, 'H')], [], [], [], [], [], []],
    })
    expect(isAutoFinishReady(endgame)).toBe(true)
  })

  it('findSmartMove prioritizes Foundation -> non-empty Cascade -> empty Cascade -> empty FreeCell', () => {
    const state = mkState({
      cascades: [[c(1, 'S')], [c(7, 'H')], [c(8, 'S')], [c(11, 'D'), c(10, 'C')], [], [], [], []],
    })
    const m1 = findSmartMove(state, { kind: 'cascade', col: 0, index: 0 })
    expect(m1?.to).toEqual({ kind: 'foundation', fi: 0 })

    const m2 = findSmartMove(state, { kind: 'cascade', col: 1, index: 0 })
    expect(m2?.to).toEqual({ kind: 'cascade', col: 2 })
  })

  it('computeHint prioritizes safe foundation moves over unsafe higher foundation moves and cascade shuffles', () => {
    const state = mkState({
      foundations: [[], foundationPile('H', 2), [], []],
      cascades: [[c(3, 'H')], [c(1, 'D')], [c(6, 'S')], [c(7, 'H')], [], [], [], []],
    })
    const hint = computeHint(state)
    expect(hint).not.toBeNull()
    // Safe Ace of Diamonds beats unsafe 3 of Hearts (Club foundation is still 0)
    expect(hint?.to).toEqual({ kind: 'foundation', fi: 2 })
    expect(hint?.reason).toContain('A of Diamonds')
  })
})

describe('FreeCell Garden — Exact Deadlock Detection & Efficiency Scoring', () => {
  it('isDeadlocked detects true zero-move stalemate and returns false when any move exists', () => {
    const dead = mkState({
      freeCells: [c(13, 'S'), c(13, 'C'), c(12, 'S'), c(12, 'C')],
      cascades: [
        [c(10, 'S')],
        [c(10, 'C')],
        [c(8, 'S')],
        [c(8, 'C')],
        [c(6, 'S')],
        [c(6, 'C')],
        [c(4, 'S')],
        [c(4, 'C')],
      ],
    })
    expect(isDeadlocked(dead)).toBe(true)
    expect(computeHint(dead)).toBeNull()

    const alive = { ...dead, freeCells: [null, c(13, 'C'), c(12, 'S'), c(12, 'C')] }
    expect(isDeadlocked(alive)).toBe(false)
  })

  it('computeGardenScore rewards faster, lower-move wins above legacy 7,200 baseline', () => {
    const wonFast = mkState({
      foundations: [
        foundationPile('S', 13),
        foundationPile('H', 13),
        foundationPile('D', 13),
        foundationPile('C', 13),
      ],
      status: 'won',
      moves: 60,
    })
    const wonSlow = { ...wonFast, moves: 160 }

    const fastBreak = computeScoreBreakdown(wonFast, 90)
    const slowBreak = computeScoreBreakdown(wonSlow, 700)

    expect(fastBreak.foundation).toBe(5200)
    expect(fastBreak.clearBonus).toBe(2000)
    expect(fastBreak.moveBonus).toBeGreaterThan(0)
    expect(fastBreak.timeBonus).toBeGreaterThan(0)
    expect(fastBreak.total).toBeGreaterThan(7200)
    expect(slowBreak.total).toBe(7200)
    expect(computeGardenScore(wonFast, 90)).toBeGreaterThan(computeGardenScore(wonSlow, 700))
  })
})

describe('FreeCell Garden — Dynamic Cascade Compression & Supermove Capacity', () => {
  it('compresses cascade overlap dynamically for 8+ cards while preserving minimum safe index step', () => {
    // 1-7 cards stay at full base step
    expect(computeCascadeStepPx(1, MOBILE_CASCADE_LAYOUT)).toBe(MOBILE_CASCADE_LAYOUT.baseStepPx)
    expect(computeCascadeStepPx(7, MOBILE_CASCADE_LAYOUT)).toBe(MOBILE_CASCADE_LAYOUT.baseStepPx)
    expect(computeCascadeStepPx(7, DESKTOP_CASCADE_LAYOUT)).toBe(DESKTOP_CASCADE_LAYOUT.baseStepPx)

    // 8+ cards dynamically compress monotonically down to minStepPx
    const m8 = computeCascadeStepPx(8, MOBILE_CASCADE_LAYOUT)
    const m10 = computeCascadeStepPx(10, MOBILE_CASCADE_LAYOUT)
    const m13 = computeCascadeStepPx(13, MOBILE_CASCADE_LAYOUT)
    const m16 = computeCascadeStepPx(16, MOBILE_CASCADE_LAYOUT)
    expect(m8).toBeLessThan(MOBILE_CASCADE_LAYOUT.baseStepPx)
    expect(m10).toBeLessThan(m8)
    expect(m13).toBe(MOBILE_CASCADE_LAYOUT.minStepPx)
    expect(m16).toBe(MOBILE_CASCADE_LAYOUT.minStepPx)

    const d8 = computeCascadeStepPx(8, DESKTOP_CASCADE_LAYOUT)
    const d10 = computeCascadeStepPx(10, DESKTOP_CASCADE_LAYOUT)
    const d12 = computeCascadeStepPx(12, DESKTOP_CASCADE_LAYOUT)
    expect(d8).toBeLessThan(DESKTOP_CASCADE_LAYOUT.baseStepPx)
    expect(d10).toBeLessThan(d8)
    expect(d12).toBe(DESKTOP_CASCADE_LAYOUT.minStepPx)

    // Heights stay tightly bounded on 9-11 card stacks and scale linearly once clamped at minStepPx
    expect(computeCascadeHeightPx(0, MOBILE_CASCADE_LAYOUT)).toBe(MOBILE_CASCADE_LAYOUT.cardHeightPx)
    expect(computeCascadeHeightPx(10, MOBILE_CASCADE_LAYOUT)).toBeLessThanOrEqual(MOBILE_CASCADE_LAYOUT.targetHeightPx + 0.5)
    expect(computeCascadeHeightPx(13, MOBILE_CASCADE_LAYOUT)).toBeLessThanOrEqual(240)
    expect(computeCascadeHeightPx(12, DESKTOP_CASCADE_LAYOUT)).toBeLessThanOrEqual(296)
  })

  it('computes exact supermove capacities for non-empty vs empty destination columns', () => {
    const start = createGame(12345)
    expect(getSupermoveCapacity(start)).toEqual({
      toCascade: 5,
      toEmpty: 5,
      emptyFree: 4,
      emptyCols: 0,
    })

    const oneEmptyCol = mkState({
      cascades: [[c(5, 'S')], [c(6, 'H')], [c(7, 'C')], [c(8, 'D')], [c(9, 'S')], [c(10, 'H')], [c(11, 'C')], []],
      freeCells: [c(2, 'D'), null, null, null],
    })
    expect(getSupermoveCapacity(oneEmptyCol)).toEqual({
      toCascade: 8,
      toEmpty: 4,
      emptyFree: 3,
      emptyCols: 1,
    })

    const locked = mkState({
      cascades: [[c(5, 'S')], [c(6, 'H')], [c(7, 'C')], [c(8, 'D')], [c(9, 'S')], [c(10, 'H')], [c(11, 'C')], [c(12, 'D')]],
      freeCells: [c(2, 'D'), c(3, 'D'), c(4, 'D'), c(5, 'D')],
    })
    expect(getSupermoveCapacity(locked)).toEqual({
      toCascade: 1,
      toEmpty: 1,
      emptyFree: 0,
      emptyCols: 0,
    })
  })
})
