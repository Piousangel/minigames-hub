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
  FREECELL_COLORS,
  MAX_DEAL_NUMBER,
  MIN_DEAL_NUMBER,
  compositeOver,
  computeGardenScore,
  computeHint,
  computeScoreBreakdown,
  contrast,
  cvdContrast,
  findSmartMove,
  formatCardName,
  formatTime,
  freshDealNumber,
  getLegalTargets,
  hasAnyLegalMove,
  isAutoFinishReady,
  isDeadlocked,
  isSafeFoundationCard,
  luminance,
  movableRunLength,
  rankLabel,
  safeAutoToFoundations,
  suitColor,
  suitName,
  toSpecificFreeCell,
  type CvdType,
} from './garden'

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
    ['inkDeep on pillBg', FREECELL_COLORS.inkDeep, FREECELL_COLORS.pillBg],
    ['inkSoft on pillBg', FREECELL_COLORS.inkSoft, FREECELL_COLORS.pillBg],
    ['statAccentInk on pillBg', FREECELL_COLORS.statAccentInk, FREECELL_COLORS.pillBg],
    ['primaryBtnInk on primaryBtnBg', FREECELL_COLORS.primaryBtnInk, FREECELL_COLORS.primaryBtnBg],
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
    ['pillBorder on paperBg', FREECELL_COLORS.pillBorder, FREECELL_COLORS.paperBg],
    ['disabledBtnBorder on paperBg', FREECELL_COLORS.disabledBtnBorder, FREECELL_COLORS.paperBg],
    ['deadlockBorder on deadlockBg', FREECELL_COLORS.deadlockBorder, FREECELL_COLORS.deadlockBg],
    ['focusRing on paperBg', FREECELL_COLORS.focusRing, FREECELL_COLORS.paperBg],
  ]

  it('every text pair meets WCAG AA (>= 4.5:1) in normal vision and all 3 Machado CVD modes', () => {
    for (const [label, fg, bg] of TEXT_PAIRS) {
      expect(contrast(fg, bg), `${label} normal`).toBeGreaterThanOrEqual(4.5)
      for (const cvd of CVD_MODES) {
        expect(cvdContrast(fg, bg, cvd), `${label} ${cvd}`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('every non-text UI boundary/ring/slot pair meets WCAG (>= 3.0:1) in normal and CVD modes', () => {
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
    expect(lo).toBe(MIN_DEAL_NUMBER)
    expect(hi).toBe(MAX_DEAL_NUMBER)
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

    // Illegal: occupied cell or empty column returns identical reference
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
    // Ace of Hearts at col 0 index 1 -> Hearts foundation (1), col 1 (2♠), empty col 3, free cells 1 & 2
    const targets = getLegalTargets(state, { kind: 'cascade', col: 0, index: 1 })
    expect([...targets.foundations]).toEqual([1])
    expect([...targets.freeCells].sort()).toEqual([1, 2])
    expect(targets.cascades.has(1)).toBe(true)
    expect(targets.cascades.has(3)).toBe(true)
    expect(targets.cascades.has(2)).toBe(false)

    // Multi-card run cannot enter freeCells or foundations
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

describe('FreeCell Garden — Safe Foundation, Auto-Finish, Smart Move & Hint', () => {
  it('isSafeFoundationCard allows Aces/Twos always and Rank >= 3 only when opposite foundations >= rank-1', () => {
    const s1 = mkState({
      foundations: [foundationPile('S', 2), foundationPile('H', 1), foundationPile('D', 1), foundationPile('C', 2)],
    })
    expect(isSafeFoundationCard(s1, c(2, 'H'))).toBe(true) // rank 2 always safe
    expect(isSafeFoundationCard(s1, c(3, 'S'))).toBe(false) // H & D are only at 1 (< 2)

    const s2 = mkState({
      foundations: [foundationPile('S', 2), foundationPile('H', 2), foundationPile('D', 2), foundationPile('C', 2)],
    })
    expect(isSafeFoundationCard(s2, c(3, 'S'))).toBe(true) // both red foundations >= 2
  })

  it('safeAutoToFoundations sweeps safe cards without grabbing unsafe high cards', () => {
    const state = mkState({
      cascades: [[c(1, 'S')], [c(3, 'H')], [], [], [], [], [], []],
      foundations: [[], foundationPile('H', 2), [], []],
    })
    const swept = safeAutoToFoundations(state)
    expect(swept.foundations[0]).toHaveLength(1) // A♠ swept
    expect(swept.foundations[1]).toHaveLength(2) // 3♥ held back because C foundation is 0
  })

  it('isAutoFinishReady is false on fresh deals (even with top Ace) and true ONLY when sweep wins 52/52', () => {
    // Check 20 initial deals — none should light up Auto-finish at move 0
    for (let seed = 1000; seed < 1020; seed++) {
      expect(isAutoFinishReady(createGame(seed)), `seed ${seed}`).toBe(false)
    }

    // Endgame with 2 cards left on cascades that sweep directly to win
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
    // A♠ goes to Foundation first
    const m1 = findSmartMove(state, { kind: 'cascade', col: 0, index: 0 })
    expect(m1?.to).toEqual({ kind: 'foundation', fi: 0 })

    // 7♥ goes onto 8♠ (non-empty cascade) before empty column or freeCell
    const m2 = findSmartMove(state, { kind: 'cascade', col: 1, index: 0 })
    expect(m2?.to).toEqual({ kind: 'cascade', col: 2 })
  })

  it('computeHint prioritizes safe foundation moves over cascade shuffles', () => {
    const state = mkState({
      cascades: [[c(1, 'D')], [c(6, 'S')], [c(7, 'H')], [], [], [], [], []],
    })
    const hint = computeHint(state)
    expect(hint).not.toBeNull()
    expect(hint?.to).toEqual({ kind: 'foundation', fi: 2 })
    expect(hint?.card).toEqual(c(1, 'D'))
  })
})

describe('FreeCell Garden — Exact Deadlock Detection & Efficiency Scoring', () => {
  it('isDeadlocked detects true zero-move stalemate and returns false when any move exists', () => {
    // All 4 freeCells occupied, all 8 cascades occupied with non-stackable high cards of incompatible ranks, no foundation moves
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
    expect(hasAnyLegalMove(dead)).toBe(false)
    expect(isDeadlocked(dead)).toBe(true)
    expect(computeHint(dead)).toBeNull()

    // Add one empty free cell -> immediately no longer deadlocked
    const alive = { ...dead, freeCells: [null, c(13, 'C'), c(12, 'S'), c(12, 'C')] }
    expect(hasAnyLegalMove(alive)).toBe(true)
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
    expect(slowBreak.total).toBe(7200) // never below legacy 7,200 win score
    expect(computeGardenScore(wonFast, 90)).toBeGreaterThan(computeGardenScore(wonSlow, 700))
  })
})
