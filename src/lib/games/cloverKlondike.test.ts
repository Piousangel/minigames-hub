import { describe, expect, it } from 'vitest'
import { KLONDIKE_PALETTE } from './cloverKlondikeCanvas'
import {
  CONSERVATORY_TITLES,
  MAX_CAMPAIGN_LEVEL,
  SUITS,
  buildShareText,
  canAutoComplete,
  canExecuteMove,
  canMoveToFoundation,
  canStackOnTableau,
  computeBoardScore,
  computeRating,
  countTotalCards,
  createGameState,
  createRunTimer,
  findBestMove,
  findSmartDestination,
  formatHintText,
  formatTime,
  foundationTotal,
  generateDeal,
  getCampaignConfig,
  getDailyConfig,
  isSafeAutoFoundation,
  makeCard,
  stateApplyGoldenPocketRescue,
  stateDrawStock,
  stateExecuteMove,
  stateUndo,
  stepAutoComplete,
  updateRunTimer,
  type DrawCount,
  type GeneratedDeal,
  type KlondikeCard,
  type KlondikeState,
  type SolutionStep,
  type SuitIndex,
} from './cloverKlondike'

function verifyDeck52State(
  st: Pick<KlondikeState, 'tableau' | 'stock' | 'waste' | 'foundations' | 'pocketCard'>,
  label: string,
) {
  expect(st.tableau.length, `${label}: 7 tableau columns`).toBe(7)
  expect(st.foundations.length, `${label}: 4 foundations`).toBe(4)
  const seen = new Set<number>()
  for (let s = 0; s < 4; s++) {
    expect(st.foundations[s], `${label}: valid foundation rank`).toBeGreaterThanOrEqual(0)
    expect(st.foundations[s], `${label}: valid foundation rank`).toBeLessThanOrEqual(13)
    for (let r = 1; r <= st.foundations[s]; r++) {
      const id = s * 13 + (r - 1)
      expect(seen.has(id), `${label}: duplicate foundation card ${id}`).toBe(false)
      seen.add(id)
    }
  }
  const addCard = (c: KlondikeCard) => {
    expect(c.suit, `${label}: valid suit`).toBeGreaterThanOrEqual(0)
    expect(c.suit, `${label}: valid suit`).toBeLessThanOrEqual(3)
    expect(c.rank, `${label}: valid rank`).toBeGreaterThanOrEqual(1)
    expect(c.rank, `${label}: valid rank`).toBeLessThanOrEqual(13)
    const id = c.suit * 13 + (c.rank - 1)
    expect(c.id, `${label}: card id match`).toBe(id)
    expect(seen.has(id), `${label}: duplicate card ${id}`).toBe(false)
    seen.add(id)
  }
  for (let c = 0; c < 7; c++) for (const card of st.tableau[c]) addCard(card)
  for (const card of st.stock) addCard(card)
  for (const card of st.waste) addCard(card)
  if (st.pocketCard) addCard(st.pocketCard)

  expect(seen.size, `${label}: exact 52 unique cards`).toBe(52)
  expect(countTotalCards(st), `${label}: countTotalCards === 52`).toBe(52)
}

function verifyInitialShape(deal: GeneratedDeal, label: string) {
  expect(deal.tableau.length, `${label}: 7 columns`).toBe(7)
  for (let c = 0; c < 7; c++) {
    expect(deal.tableau[c].length, `${label}: col ${c} length`).toBe(c + 1)
    for (let i = 0; i <= c; i++) {
      expect(deal.tableau[c][i].up, `${label}: col ${c} idx ${i} up`).toBe(i === c)
    }
  }
  expect(deal.stock.length, `${label}: stock 24`).toBe(24)
  for (const card of deal.stock) expect(card.up, `${label}: stock face-down`).toBe(false)
  verifyDeck52State(
    { tableau: deal.tableau, stock: deal.stock, waste: [], foundations: [0, 0, 0, 0], pocketCard: null },
    label,
  )
}

/** 100% independent clean-room forward Klondike verifier (zero shared move helpers). */
function cleanRoomVerifyWinnable(deal: GeneratedDeal, drawCount: DrawCount, label: string) {
  const isRed = (c: { suit: number }) => c.suit === 1 || c.suit === 3
  const tab = deal.tableau.map((col) => col.map((c) => ({ id: c.id, suit: c.suit, rank: c.rank, up: c.up })))
  const stock = deal.stock.map((c) => ({ id: c.id, suit: c.suit, rank: c.rank, up: false }))
  const waste: Array<{ id: number; suit: SuitIndex; rank: number; up: boolean }> = []
  const fnd = [0, 0, 0, 0]

  const steps: SolutionStep[] = deal.solutionMoves ?? []
  expect(steps.length, `${label}: solutionMoves >= 52`).toBeGreaterThanOrEqual(52)

  for (let step = 0; step < steps.length; step++) {
    const mv = steps[step]
    if (mv.type === 'draw') {
      expect(stock.length, `${label}: step ${step} draw stock`).toBeGreaterThan(0)
      const cnt = Math.min(drawCount, stock.length)
      for (let i = 0; i < cnt; i++) {
        const c = stock.shift()!
        c.up = true
        waste.push(c)
      }
    } else if (mv.type === 'recycle') {
      expect(stock.length, `${label}: step ${step} recycle empty stock`).toBe(0)
      expect(waste.length, `${label}: step ${step} recycle waste`).toBeGreaterThan(0)
      while (waste.length > 0) {
        const c = waste.shift()!
        c.up = false
        stock.push(c)
      }
    } else if (mv.type === 'waste_to_fnd') {
      expect(waste.length, `${label}: step ${step} waste_to_fnd`).toBeGreaterThan(0)
      const c = waste.pop()!
      expect(c.suit, `${label}: step ${step} suit`).toBe(mv.suit)
      expect(c.rank, `${label}: step ${step} rank`).toBe(fnd[c.suit] + 1)
      fnd[c.suit] = c.rank
    } else if (mv.type === 'waste_to_tab') {
      expect(waste.length, `${label}: step ${step} waste_to_tab`).toBeGreaterThan(0)
      const c = waste.pop()!
      const dst = tab[mv.to]
      if (dst.length === 0) {
        expect(c.rank, `${label}: step ${step} King-only empty col`).toBe(13)
      } else {
        const top = dst[dst.length - 1]
        expect(top.up).toBe(true)
        expect(isRed(top)).not.toBe(isRed(c))
        expect(top.rank).toBe(c.rank + 1)
      }
      dst.push(c)
    } else if (mv.type === 'tab_to_fnd') {
      const col = tab[mv.col]
      expect(col.length, `${label}: step ${step} tab_to_fnd`).toBeGreaterThan(0)
      const c = col.pop()!
      expect(c.up).toBe(true)
      expect(c.suit).toBe(mv.suit)
      expect(c.rank).toBe(fnd[c.suit] + 1)
      fnd[c.suit] = c.rank
      if (col.length > 0 && !col[col.length - 1].up) col[col.length - 1].up = true
    } else if (mv.type === 'tab_to_tab') {
      const src = tab[mv.from]
      const dst = tab[mv.to]
      expect(mv.from).not.toBe(mv.to)
      expect(mv.count).toBeGreaterThanOrEqual(1)
      expect(mv.count).toBeLessThanOrEqual(src.length)
      const start = src.length - mv.count
      for (let i = start; i < src.length; i++) {
        expect(src[i].up).toBe(true)
        if (i > start) {
          expect(isRed(src[i - 1])).not.toBe(isRed(src[i]))
          expect(src[i - 1].rank).toBe(src[i].rank + 1)
        }
      }
      if (dst.length === 0) {
        expect(src[start].rank, `${label}: step ${step} King-only run on empty col`).toBe(13)
      } else {
        const top = dst[dst.length - 1]
        expect(top.up).toBe(true)
        expect(isRed(top)).not.toBe(isRed(src[start]))
        expect(top.rank).toBe(src[start].rank + 1)
      }
      const moved = src.splice(start, mv.count)
      if (src.length > 0 && !src[src.length - 1].up) src[src.length - 1].up = true
      for (const c of moved) dst.push(c)
    }
  }

  expect(fnd, `${label}: all 4 foundations K`).toEqual([13, 13, 13, 13])
  expect(stock.length).toBe(0)
  expect(waste.length).toBe(0)
  expect(tab.reduce((a, c) => a + c.length, 0)).toBe(0)
}

function dealSignature(deal: GeneratedDeal): string {
  return (
    deal.tableau.map((c) => c.map((x) => x.id).join(',')).join('|') +
    '#' +
    deal.stock.map((x) => x.id).join(',')
  )
}

describe('Clover Klondike — Pure Deterministic 52-Card Klondike Solitaire Engine', () => {
  it('enforces authentic Klondike rules: King-only empty column, alternating runs, auto-flip, Draw-3 exact recycle, Safe Auto-Foundation, and Auto-Complete', () => {
    const mk = (s: SuitIndex, r: number, up = true) => makeCard(s, r, up)
    const st: KlondikeState = {
      mode: 'campaign',
      level: 51,
      dayNumber: null,
      dayKey: null,
      drawCount: 3,
      config: getCampaignConfig(51),
      tableau: [
        [mk(0, 5, false), mk(1, 13, true), mk(0, 12, true)],
        [mk(3, 12, true)],
        [],
        [mk(2, 13, true)],
        [mk(1, 8, true)],
        [mk(0, 7, true)],
        [mk(3, 1, true)],
      ],
      stock: [mk(0, 2, false), mk(1, 3, false), mk(2, 4, false), mk(3, 5, false), mk(0, 6, false)],
      waste: [],
      foundations: [0, 0, 0, 0],
      pocketEnabled: false,
      pocketCard: null,
      moves: 0,
      recycles: 0,
      score: 0,
      hintsUsed: 0,
      rescueUsed: false,
      won: false,
      undoStack: [],
    }

    // Non-King Q♦ rejected on empty col 2
    expect(canExecuteMove(st, { type: 'tableau', col: 1, cardIndex: 0 }, { type: 'tableau', col: 2 })).toBe(false)
    expect(stateExecuteMove(st, { type: 'tableau', col: 1, cardIndex: 0 }, { type: 'tableau', col: 2 }, true).moved).toBe(false)
    expect(st.undoStack.length).toBe(0)

    // King-headed alternating run [K♥, Q♠] accepted on empty col 2 and auto-flips buried 5♠
    const mK = stateExecuteMove(st, { type: 'tableau', col: 0, cardIndex: 1 }, { type: 'tableau', col: 2 }, true)
    expect(mK.moved).toBe(true)
    expect(mK.flipped).toBe(true)
    expect(st.tableau[0][0].up).toBe(true)
    expect(st.tableau[2].length).toBe(2)

    // Same-color drop 7♠ on Q♠ rejected; alternating 7♠ on 8♥ accepted
    expect(canExecuteMove(st, { type: 'tableau', col: 5, cardIndex: 0 }, { type: 'tableau', col: 2 })).toBe(false)
    expect(canExecuteMove(st, { type: 'tableau', col: 5, cardIndex: 0 }, { type: 'tableau', col: 4 })).toBe(true)
    expect(canStackOnTableau(mk(1, 8, true), mk(0, 7, true))).toBe(true)
    expect(canStackOnTableau(mk(0, 8, true), mk(2, 7, true))).toBe(false)

    // Draw-3 exact waste order & exact-order unlimited recycle
    const origOrder = st.stock.map((c) => c.id)
    const d1 = stateDrawStock(st)
    expect(d1.action).toBe('draw')
    if (d1.action === 'draw') expect(d1.cards.length).toBe(3)
    expect(st.waste.map((c) => c.id)).toEqual(origOrder.slice(0, 3))
    expect(st.stock.length).toBe(2)

    const d2 = stateDrawStock(st)
    expect(d2.action).toBe('draw')
    if (d2.action === 'draw') expect(d2.cards.length).toBe(2)
    expect(st.waste.map((c) => c.id)).toEqual(origOrder)
    expect(st.stock.length).toBe(0)

    const rec = stateDrawStock(st)
    expect(rec.action).toBe('recycle')
    expect(st.waste.length).toBe(0)
    expect(st.stock.map((c) => c.id)).toEqual(origOrder)
    expect(st.recycles).toBe(1)

    // Safe Auto-Foundation rules
    expect(canMoveToFoundation([0, 0, 0, 0], mk(3, 1, true))).toBe(true)
    expect(isSafeAutoFoundation([0, 0, 0, 0], mk(3, 1, true))).toBe(true)
    expect(isSafeAutoFoundation([1, 0, 0, 0], mk(0, 2, true))).toBe(true)
    expect(isSafeAutoFoundation([2, 1, 2, 1], mk(0, 3, true))).toBe(false)
    expect(isSafeAutoFoundation([2, 2, 2, 2], mk(0, 3, true))).toBe(true)

    // Auto-Complete sweeps an all-face-up endgame cleanly to 52/52
    const endSt: KlondikeState = {
      mode: 'campaign',
      level: 1,
      dayNumber: null,
      dayKey: null,
      drawCount: 1,
      config: getCampaignConfig(1),
      tableau: [[mk(0, 13, true)], [mk(1, 13, true)], [mk(2, 13, true)], [mk(3, 13, true)], [], [], []],
      stock: [mk(0, 12, false)],
      waste: [],
      foundations: [11, 12, 12, 12],
      pocketEnabled: false,
      pocketCard: null,
      moves: 40,
      recycles: 0,
      score: 4700,
      hintsUsed: 0,
      rescueUsed: false,
      won: false,
      undoStack: [],
    }
    expect(canAutoComplete(endSt)).toBe(true)
    let guard = 0
    while (!endSt.won && guard++ < 20) {
      const act = stepAutoComplete(endSt)
      expect(act).not.toBeNull()
      if (act?.type === 'draw') stateDrawStock(endSt)
      else if (act?.type === 'move') stateExecuteMove(endSt, act.src, act.dst, false)
    }
    expect(endSt.won).toBe(true)
    expect(foundationTotal(endSt.foundations)).toBe(52)
    verifyDeck52State(endSt, 'autocomplete-final')
  })

  it('verifies ALL 100 Campaign deals (L1-50 Draw-1 Sunlit Meadow + L51-100 Draw-3 Royal Conservatory) are 100% unique and clean-room forward-winnable without rescue', () => {
    const sigs = new Set<string>()
    for (let lvl = 1; lvl <= MAX_CAMPAIGN_LEVEL; lvl++) {
      const cfg = getCampaignConfig(lvl)
      expect(cfg.drawCount).toBe(lvl <= 50 ? 1 : 3)
      expect(cfg.tierId).toBe(lvl <= 50 ? 'meadow' : 'conservatory')
      const deal = generateDeal(cfg, true)
      verifyInitialShape(deal, `Campaign L${lvl}`)
      cleanRoomVerifyWinnable(deal, cfg.drawCount, `Campaign L${lvl}`)
      const sig = dealSignature(deal)
      expect(sigs.has(sig), `Duplicate campaign deal at L${lvl}`).toBe(false)
      sigs.add(sig)
    }
    expect(sigs.size).toBe(100)
  })

  it('verifies ALL 1,000 consecutive Daily UTC deals have zero modulo aliasing, exact 52 cards, and 100% clean-room forward winnability without rescue', () => {
    const startMs = Date.UTC(2026, 0, 1)
    const combos = new Set<string>()
    const titleCounts = new Map<string, number>()
    const parCounts = new Map<number, number>()
    let draw1Count = 0
    let draw3Count = 0
    let prevSeed = -1

    for (let i = 0; i < 1000; i++) {
      const d = new Date(startMs + i * 86400000)
      const dk = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
      const cfg = getDailyConfig(dk)
      expect(cfg.dayNumber).toBe(i + 1)
      expect(cfg.seed).not.toBe(prevSeed)
      prevSeed = cfg.seed

      if (cfg.drawCount === 1) draw1Count++
      else draw3Count++
      combos.add(`${cfg.tierId}:${cfg.title}`)
      titleCounts.set(cfg.title, (titleCounts.get(cfg.title) ?? 0) + 1)
      parCounts.set(cfg.par, (parCounts.get(cfg.par) ?? 0) + 1)

      const deal = generateDeal(cfg, true)
      verifyInitialShape(deal, `Daily #${i + 1} (${dk})`)
      cleanRoomVerifyWinnable(deal, cfg.drawCount, `Daily #${i + 1} (${dk})`)
    }

    expect(draw1Count).toBe(500)
    expect(draw3Count).toBe(500)
    expect(combos.size).toBe(2 * CONSERVATORY_TITLES.length) // 14/14 zero aliasing
    for (const title of CONSERVATORY_TITLES) {
      const cnt = titleCounts.get(title) ?? 0
      expect(cnt).toBeGreaterThanOrEqual(142)
      expect(cnt).toBeLessThanOrEqual(143)
    }
    expect(parCounts.size).toBe(8)
    for (const par of [90, 94, 98, 102, 118, 122, 126, 130]) {
      expect(parCounts.get(par)).toBe(125)
    }
  })

  it('enforces 1× Golden Pocket monotonicity across unlimited Undo with exact 52-card conservation', () => {
    const st = createGameState(getCampaignConfig(1))
    verifyDeck52State(st, 'initial')
    expect(st.rescueUsed).toBe(false)
    expect(st.pocketEnabled).toBe(false)

    // Draw once before unlocking pocket
    expect(stateDrawStock(st).action).toBe('draw')
    verifyDeck52State(st, 'after-draw')

    // Unlock 1× Golden Pocket
    const rescue = stateApplyGoldenPocketRescue(st)
    expect(rescue).not.toBeNull()
    expect(rescue!.rescued).toBe(true)
    expect(st.rescueUsed).toBe(true)
    expect(st.pocketEnabled).toBe(true)

    // Second rescue attempt strictly blocked
    expect(stateApplyGoldenPocketRescue(st)).toBeNull()

    // Move top card of col 6 into Golden Pocket
    const topCard = st.tableau[6][st.tableau[6].length - 1]
    const mvToPocket = stateExecuteMove(
      st,
      { type: 'tableau', col: 6, cardIndex: st.tableau[6].length - 1 },
      { type: 'pocket' },
      true,
    )
    expect(mvToPocket.moved).toBe(true)
    expect(st.pocketCard?.id).toBe(topCard.id)
    verifyDeck52State(st, 'in-pocket')

    // Undo move into pocket -> card returns to col 6, 52 cards conserved, pocket stays monotonically unlocked & used!
    const u1 = stateUndo(st)
    expect(u1?.undone).toBe(true)
    expect(st.pocketCard).toBeNull()
    expect(st.rescueUsed).toBe(true)
    expect(st.pocketEnabled).toBe(true)
    expect(stateApplyGoldenPocketRescue(st)).toBeNull()
    verifyDeck52State(st, 'after-undo-1')

    // Undo earlier draw -> still 52 cards, rescueUsed remains true
    const u2 = stateUndo(st)
    expect(u2?.undone).toBe(true)
    expect(st.waste.length).toBe(0)
    expect(st.stock.length).toBe(24)
    expect(st.rescueUsed).toBe(true)
    expect(st.pocketEnabled).toBe(true)
    verifyDeck52State(st, 'after-undo-2')

    // Further undo returns null cleanly
    expect(stateUndo(st)).toBeNull()
  })

  it('provides non-mutating Smart Hint, Smart Destination, scoring/stars, share text, and pause-safe timer', () => {
    const st = createGameState(getCampaignConfig(1))
    const beforeMoves = st.moves
    const hint = findBestMove(st)
    expect(hint).not.toBeNull()
    const msg = formatHintText(st, hint!)
    expect(msg.startsWith('Hint:')).toBe(true)
    expect(st.moves).toBe(beforeMoves)

    // Smart destination handles non-movable card safely
    const dst = findSmartDestination(st, { type: 'waste' })
    expect(dst).toBeNull()

    // Scoring & rating
    st.foundations = [13, 13, 13, 13]
    st.tableau = [[], [], [], [], [], [], []]
    st.stock = []
    st.waste = []
    st.moves = 95
    st.score = computeBoardScore(st)
    expect(st.score).toBe(5200)
    const pureRating = computeRating(st, 180)
    expect(pureRating.pureBonus).toBe(500)
    expect(pureRating.stars).toBe(3)
    const share = buildShareText(st, 180, pureRating)
    expect(share).toContain('Clover Klondike · Level 1 (Draw-1 · Sunlit Meadow)')
    expect(share).toContain('quickminigames.site/clover-klondike')

    // Pause-safe timer accumulates active play only with 0s jump
    const tm = createRunTimer(1000)
    expect(updateRunTimer(tm, 1000, true)).toBe(0)
    expect(updateRunTimer(tm, 4500, true)).toBe(3)
    expect(updateRunTimer(tm, 4500, false)).toBe(3)
    expect(updateRunTimer(tm, 19500, false)).toBe(3)
    expect(updateRunTimer(tm, 19500, true)).toBe(3)
    expect(updateRunTimer(tm, 21500, true)).toBe(5)
    expect(formatTime(125)).toBe('2:05')
  })

  it('proves WCAG AAA (> 7.0:1) relative luminance contrast across EVERY suit ink, card stop, dimmed waste, felt label, badge, and DOM status strip', () => {
    const hexToRgb = (h: string): [number, number, number] => {
      const n = parseInt(h.slice(1), 16)
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    }
    const lum = ([r, g, b]: [number, number, number]) => {
      const f = (v: number) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    const ratio = (a: [number, number, number], b: [number, number, number]) => {
      const x = lum(a)
      const y = lum(b)
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
    }
    const blend = (fg: [number, number, number], bg: [number, number, number], alpha: number): [number, number, number] => [
      fg[0] * alpha + bg[0] * (1 - alpha),
      fg[1] * alpha + bg[1] * (1 - alpha),
      fg[2] * alpha + bg[2] * (1 - alpha),
    ]

    const cardStops = [KLONDIKE_PALETTE.cardTop, KLONDIKE_PALETTE.cardMid, KLONDIKE_PALETTE.cardBot]
    const dimmedWorstBg = blend(
      hexToRgb(KLONDIKE_PALETTE.cardDimOverlayHex),
      hexToRgb(KLONDIKE_PALETTE.cardBot),
      KLONDIKE_PALETTE.cardDimOverlayAlpha,
    )

    // 1. All 4-color & 2-color suit inks across every card gradient stop, own tint, and dimmed waste overlay
    for (const s of SUITS) {
      for (const bg of cardStops) {
        expect(ratio(hexToRgb(s.col4), hexToRgb(bg)), `${s.key} col4 on ${bg}`).toBeGreaterThan(7.0)
        expect(ratio(hexToRgb(s.col2), hexToRgb(bg)), `${s.key} col2 on ${bg}`).toBeGreaterThan(7.0)
      }
      expect(ratio(hexToRgb(s.col4), hexToRgb(s.tint)), `${s.key} col4 on tint`).toBeGreaterThan(7.0)
      expect(ratio(hexToRgb(s.col2), hexToRgb(s.tint)), `${s.key} col2 on tint`).toBeGreaterThan(7.0)
      expect(ratio(hexToRgb(s.col4), dimmedWorstBg), `${s.key} col4 on dimmed waste`).toBeGreaterThan(7.0)
      expect(ratio(hexToRgb(s.col2), dimmedWorstBg), `${s.key} col2 on dimmed waste`).toBeGreaterThan(7.0)
    }

    // 2. Felt labels, stock pill, unlocked Golden Pocket, and DOM status/hint tokens
    const exactPairs: Array<[string, string, string]> = [
      ['felt ivory on feltCenter', KLONDIKE_PALETTE.feltLabelIvory, KLONDIKE_PALETTE.feltCenter],
      ['felt ivory on feltMid', KLONDIKE_PALETTE.feltLabelIvory, KLONDIKE_PALETTE.feltMid],
      ['felt ivory on feltEdge', KLONDIKE_PALETTE.feltLabelIvory, KLONDIKE_PALETTE.feltEdge],
      ['felt gold on feltCenter', KLONDIKE_PALETTE.feltLabelGold, KLONDIKE_PALETTE.feltCenter],
      ['felt gold on feltMid', KLONDIKE_PALETTE.feltLabelGold, KLONDIKE_PALETTE.feltMid],
      ['stock badge fg/bg', KLONDIKE_PALETTE.stockBadgeFg, KLONDIKE_PALETTE.stockBadgeBg],
      ['pocket open fg on top', KLONDIKE_PALETTE.pocketOpenFg, KLONDIKE_PALETTE.pocketOpenTop],
      ['pocket open fg on bot', KLONDIKE_PALETTE.pocketOpenFg, KLONDIKE_PALETTE.pocketOpenBot],
      ['DOM ink on card', KLONDIKE_PALETTE.domInk, KLONDIKE_PALETTE.domCardBg],
      ['DOM soft on card', KLONDIKE_PALETTE.domSoft, KLONDIKE_PALETTE.domCardBg],
      ['DOM toast inverted', KLONDIKE_PALETTE.domCardBg, KLONDIKE_PALETTE.domInk],
      ['DOM Draw-1 pill', KLONDIKE_PALETTE.domDraw1Fg, KLONDIKE_PALETTE.domDraw1Bg],
      ['DOM Draw-3 pill', KLONDIKE_PALETTE.domDraw3Fg, KLONDIKE_PALETTE.domDraw3Bg],
    ]
    for (const [label, fg, bg] of exactPairs) {
      expect(ratio(hexToRgb(fg), hexToRgb(bg)), label).toBeGreaterThan(7.0)
    }
  })
})
