import { describe, expect, it } from 'vitest'
import { aiMove, drawEdge, isOver, newGame, totalBoxes, totalEdges, type Edge, type Rng } from './engine'
import {
  applyGardenMove,
  BOARD_SIZES,
  computeCaptureCenterPct,
  contrast,
  createGardenSession,
  cvdContrast,
  DOTS_COLORS,
  edgeKey,
  formatEdgeAriaLabel,
  formatGameOverSummary,
  gardenAiMove,
  hardAiMove,
  popUndoTarget,
  pushHistory,
  remainingEdgeCount,
  sacrificeChainLength,
  stepEdge,
  type CvdType,
} from './garden'

const CVD_TYPES: readonly CvdType[] = ['protanopia', 'deuteranopia', 'tritanopia']

function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

describe('WCAG 2.1 + Machado CVD contrast verification (0 failures)', () => {
  const C = DOTS_COLORS

  const textPairs: ReadonlyArray<[string, string, string]> = [
    ['inkDeep on gardenPaper', C.inkDeep, C.gardenPaper],
    ['ink on gardenPaper', C.ink, C.gardenPaper],
    ['inkSoft on gardenPaper', C.inkSoft, C.gardenPaper],
    ['inkDeep on frameBg', C.inkDeep, C.frameBg],
    ['inkSoft on frameBg', C.inkSoft, C.frameBg],
    ['inkDeep on panelBg', C.inkDeep, C.panelBg],
    ['inkSoft on panelBg', C.inkSoft, C.panelBg],
    ['inkDeep on pillBg', C.inkDeep, C.pillBg],
    ['inkSoft on pillBg', C.inkSoft, C.pillBg],
    ['p1BoxInk on p1BoxBg', C.p1BoxInk, C.p1BoxBg],
    ['p2BoxInk on p2BoxBg', C.p2BoxInk, C.p2BoxBg],
    ['segmentActiveInk on segmentActiveBg', C.segmentActiveInk, C.segmentActiveBg],
    ['segmentInactiveInk on segmentInactiveBg', C.segmentInactiveInk, C.segmentInactiveBg],
    ['primaryBtnInk on primaryBtnBg', C.primaryBtnInk, C.primaryBtnBg],
    ['tealBtnInk on tealBtnBg', C.tealBtnInk, C.tealBtnBg],
    ['btnInk on btnBg', C.btnInk, C.btnBg],
    ['btnDisabledInk on btnDisabledBg', C.btnDisabledInk, C.btnDisabledBg],
    ['turnP1Ink on turnP1Bg', C.turnP1Ink, C.turnP1Bg],
    ['turnP2Ink on turnP2Bg', C.turnP2Ink, C.turnP2Bg],
    ['turnNeutralInk on turnNeutralBg', C.turnNeutralInk, C.turnNeutralBg],
    ['comboInk on comboBg', C.comboInk, C.comboBg],
    ['comboCpuInk on comboCpuBg', C.comboCpuInk, C.comboCpuBg],
    ['confirmInk on confirmBg', C.confirmInk, C.confirmBg],
    ['inkDeep on overlayStatBg', C.inkDeep, C.overlayStatBg],
    ['p1BoxInk on overlayStatBg', C.p1BoxInk, C.overlayStatBg],
    ['p2BoxInk on overlayStatBg', C.p2BoxInk, C.overlayStatBg],
    ['p1BoxInk on panelBg', C.p1BoxInk, C.panelBg],
    ['p2BoxInk on panelBg', C.p2BoxInk, C.panelBg],
    ['lastMoveBadgeInk on lastMoveBadgeBg', C.lastMoveBadgeInk, C.lastMoveBadgeBg],
  ]

  const nonTextPairs: ReadonlyArray<[string, string, string]> = [
    ['guideEdge on boardBg', C.guideEdge, C.boardBg],
    ['dotPeg on boardBg', C.dotPeg, C.boardBg],
    ['p1Line on boardBg', C.p1Line, C.boardBg],
    ['p2Line on boardBg', C.p2Line, C.boardBg],
    ['p2LineStripe on p2Line', C.p2LineStripe, C.p2Line],
    ['p1Line vs p2Line direct separation', C.p1Line, C.p2Line],
    ['p1BoxBorder on boardBg', C.p1BoxBorder, C.boardBg],
    ['p1BoxBorder on p1BoxBg', C.p1BoxBorder, C.p1BoxBg],
    ['p2BoxBorder on boardBg', C.p2BoxBorder, C.boardBg],
    ['p2BoxBorder on p2BoxBg', C.p2BoxBorder, C.p2BoxBg],
    ['p1BoxInk symbol on p1BoxBg', C.p1BoxInk, C.p1BoxBg],
    ['p2BoxInk symbol on p2BoxBg', C.p2BoxInk, C.p2BoxBg],
    ['comboBg on boardBg', C.comboBg, C.boardBg],
    ['comboBg on p1BoxBg', C.comboBg, C.p1BoxBg],
    ['comboCpuBg on boardBg', C.comboCpuBg, C.boardBg],
    ['comboCpuBg on p2BoxBg', C.comboCpuBg, C.p2BoxBg],
    ['btnDisabledBorder on btnDisabledBg', C.btnDisabledBorder, C.btnDisabledBg],
    ['btnDisabledBorder on gardenPaper', C.btnDisabledBorder, C.gardenPaper],
    ['guideEdgeHoverP1 on boardBg', C.guideEdgeHoverP1, C.boardBg],
    ['guideEdgeHoverP2 on boardBg', C.guideEdgeHoverP2, C.boardBg],
    ['lastMoveRing on boardBg', C.lastMoveRing, C.boardBg],
    ['focusOuter on boardBg', C.focusOuter, C.boardBg],
    ['focusOuter on lastMoveRing', C.focusOuter, C.lastMoveRing],
    ['focusOuter on p2Line', C.focusOuter, C.p2Line],
    ['focusOuter on p1BoxBg', C.focusOuter, C.p1BoxBg],
    ['focusOuter on p2BoxBg', C.focusOuter, C.p2BoxBg],
    ['focusInner on focusOuter', C.focusInner, C.focusOuter],
    ['focusInner on boardBg', C.focusInner, C.boardBg],
    ['focusInner on p1Line', C.focusInner, C.p1Line],
    ['focusRing on gardenPaper', C.focusRing, C.gardenPaper],
    ['frameBorder on gardenPaper', C.frameBorder, C.gardenPaper],
    ['panelBorder on panelBg', C.panelBorder, C.panelBg],
  ]

  it('passes >= 4.5:1 AA contrast for every text pair across normal and all 3 CVD modes', () => {
    for (const [label, fg, bg] of textPairs) {
      expect(contrast(fg, bg), `${label} (normal)`).toBeGreaterThanOrEqual(4.5)
      for (const cvd of CVD_TYPES) {
        expect(cvdContrast(fg, bg, cvd), `${label} (${cvd})`).toBeGreaterThanOrEqual(4.5)
      }
    }
  })

  it('passes >= 3.0:1 UI/graphic contrast for every non-text pair across normal and P/D/T CVD', () => {
    for (const [label, fg, bg] of nonTextPairs) {
      expect(contrast(fg, bg), `${label} (normal)`).toBeGreaterThanOrEqual(3.0)
      for (const cvd of CVD_TYPES) {
        expect(cvdContrast(fg, bg, cvd), `${label} (${cvd})`).toBeGreaterThanOrEqual(3.0)
      }
    }
  })

  it('keeps p2LineStripe >= 3.5:1 against p2Line across normal and all 3 CVD modes', () => {
    expect(contrast(C.p2LineStripe, C.p2Line)).toBeGreaterThanOrEqual(3.5)
    for (const cvd of CVD_TYPES) {
      expect(cvdContrast(C.p2LineStripe, C.p2Line, cvd), `p2LineStripe (${cvd})`).toBeGreaterThanOrEqual(3.5)
    }
  })
})

describe('Game-over summary & on-board capture center helpers', () => {
  it('formats unambiguous final banner summaries for win, loss, and draw in CPU & 2P modes', () => {
    expect(formatGameOverSummary(0, [12, 4], 'cpu')).toBe('You win! 12–4')
    expect(formatGameOverSummary(1, [0, 16], 'cpu')).toBe('CPU wins · 0–16')
    expect(formatGameOverSummary(null, [8, 8], 'cpu')).toBe('Draw · 8–8')
    expect(formatGameOverSummary(0, [10, 6], '2p')).toBe('Player 1 wins! 10–6')
    expect(formatGameOverSummary(1, [5, 11], '2p')).toBe('Player 2 wins! 5–11')
    expect(formatGameOverSummary(null, [8, 8], '2p')).toBe('Draw · 8–8')
  })

  it('computes centered coordinates inside the square playfield for 1-box and 2-box captures', () => {
    expect(computeCaptureCenterPct([], 4)).toBeNull()
    expect(computeCaptureCenterPct([[0, 0]], 4)).toEqual({ xPct: 12.5, yPct: 12.5 })
    expect(computeCaptureCenterPct([[1, 1], [1, 2]], 4)).toEqual({ xPct: 50, yPct: 37.5 })
  })
})

describe('3×3, 4×4, 5×5 board presets, edge ownership, chains & Undo', () => {
  it('initializes 3×3 (9 boxes), 4×4 (16 boxes), and 5×5 (25 boxes) cleanly', () => {
    for (const cfg of BOARD_SIZES) {
      const s = createGardenSession(cfg.id)
      expect(s.state.dots).toBe(cfg.dots)
      expect(totalBoxes(s.state.dots)).toBe(cfg.boxes)
      expect(remainingEdgeCount(s.state)).toBe(totalEdges(cfg.dots))
      expect(s.moveCount).toBe(0)
    }
  })

  it('records per-edge owner, tracks box chains & bestChain, and formats ARIA labels', () => {
    let s = createGardenSession('3x3')
    // Set up 3 sides of box (0,0) across alternating turns: P0, P1, P0 -> P1 closes it!
    s = applyGardenMove(s, { type: 'h', r: 0, c: 0 }) // P0
    expect(s.edgeOwners['h0-0']).toBe(0)
    expect(formatEdgeAriaLabel({ type: 'h', r: 0, c: 0 }, s.state, s.edgeOwners, 'cpu')).toBe(
      'Horizontal edge row 1 col 1, drawn by you',
    )
    expect(formatEdgeAriaLabel({ type: 'v', r: 0, c: 0 }, s.state, s.edgeOwners, 'cpu')).toBe(
      'Vertical edge row 1 col 1, available',
    )

    s = applyGardenMove(s, { type: 'v', r: 0, c: 0 }) // P1
    expect(s.edgeOwners['v0-0']).toBe(1)
    expect(formatEdgeAriaLabel({ type: 'v', r: 0, c: 0 }, s.state, s.edgeOwners, 'cpu')).toBe(
      'Vertical edge row 1 col 1, drawn by CPU',
    )
    expect(formatEdgeAriaLabel({ type: 'v', r: 0, c: 0 }, s.state, s.edgeOwners, '2p')).toBe(
      'Vertical edge row 1 col 1, drawn by Player 2',
    )

    // Set up box (0,1) to also have 2 sides so P1 can chain 2 boxes!
    s = applyGardenMove(s, { type: 'h', r: 0, c: 1 }) // P0
    s = applyGardenMove(s, { type: 'h', r: 1, c: 1 }) // P1
    s = applyGardenMove(s, { type: 'v', r: 0, c: 2 }) // P0 -> box (0,1) now has 3 sides, P1's turn!
    // P1 completes box (0,1) via v(0,1), then finishes box (0,0) via h(1,0) -> 2-box chain!
    s = applyGardenMove(s, { type: 'v', r: 0, c: 1 })
    expect(s.lastCapturedBoxes).toEqual([[0, 1]])
    expect(s.currentChain).toBe(1)
    expect(s.state.current).toBe(1)

    s = applyGardenMove(s, { type: 'h', r: 1, c: 0 })
    expect(s.lastCapturedBoxes).toEqual([[0, 0]])
    expect(s.currentChain).toBe(2)
    expect(s.bestChain).toEqual([0, 2])
  })

  it('rewinds to human turn in CPU mode and single step in 2P mode via popUndoTarget', () => {
    const s0 = createGardenSession('3x3') // P0's turn
    const s1 = applyGardenMove(s0, { type: 'h', r: 0, c: 0 }) // P0 drew -> P1's turn
    const s2 = applyGardenMove(s1, { type: 'v', r: 0, c: 0 }) // P1 drew -> P0's turn

    let stack = pushHistory([], s0)
    stack = pushHistory(stack, s1)

    // In 2P mode, pops s1 (last move only)
    const undo2p = popUndoTarget(stack, '2p')
    expect(undo2p?.target).toBe(s1)
    expect(undo2p?.remaining).toHaveLength(1)

    // In CPU mode, skips s1 (P1's turn) and pops s0 (P0's decision before CPU moved)
    const undoCpu = popUndoTarget(stack, 'cpu')
    expect(undoCpu?.target).toBe(s0)
    expect(undoCpu?.remaining).toHaveLength(0)

    // Extra sanity: s2 moved count is 2
    expect(s2.moveCount).toBe(2)
  })
})

describe('Hard AI — min-chain sacrifice, double-cross & dominance over legacy Hard AI', () => {
  it('chooses the minimum-chain sacrifice when no safe moves remain', () => {
    // 3×3 dots = 2×2 boxes: (0,0), (0,1), (1,0), (1,1).
    // Isolate box (0,0) as a 1-box chain (draw its bottom h(1,0) and right v(0,1)).
    // Leave (0,1), (1,0), (1,1) connected in a 3-box L-chain:
    //   box (0,1) open at h(1,1)
    //   box (1,1) open at h(1,1) and v(1,1)
    //   box (1,0) open at v(1,1)
    // Draw all outer borders of (0,1), (1,1), (1,0) and two sides of (0,0) so EVERY
    // remaining edge is a giveaway:
    //   - h(0,0) or v(0,0) surrenders ONLY 1 box ((0,0))!
    //   - h(1,1) or v(1,1) surrenders ALL 3 boxes ((0,1)+(1,1)+(1,0))!
    let s = newGame(3)
    const setup: Edge[] = [
      // Separators isolating (0,0)
      { type: 'h', r: 1, c: 0 },
      { type: 'v', r: 0, c: 1 },
      // Outer walls of (0,1) except bottom h(1,1) -> 2 sides drawn (top, right) + v(0,1) already drawn = 3?
      // Wait: keep (0,1) at 2 sides: draw only top h(0,1) + v(0,1), leave right v(0,2) open?
      // Better: draw right v(0,2), leave top h(0,1) and bottom h(1,1) open -> (0,1) has 2 sides!
      { type: 'v', r: 0, c: 2 },
      // Box (1,1) has right v(1,2) and bottom h(2,1) -> 2 sides (open: h(1,1) and v(1,1))
      { type: 'v', r: 1, c: 2 },
      { type: 'h', r: 2, c: 1 },
      // Box (1,0) has left v(1,0) and h(1,0) (already drawn) -> 2 sides (open: h(2,0) and v(1,1))
      { type: 'v', r: 1, c: 0 },
    ]
    for (const e of setup) s = drawEdge(s, e)

    // Verify chain lengths: h(0,0) gives 1 box; h(1,1) gives 3 boxes!
    expect(sacrificeChainLength(s, { type: 'h', r: 0, c: 0 })).toBe(1)
    expect(sacrificeChainLength(s, { type: 'v', r: 0, c: 0 })).toBe(1)
    expect(sacrificeChainLength(s, { type: 'h', r: 1, c: 1 })).toBe(3)
    expect(sacrificeChainLength(s, { type: 'v', r: 1, c: 1 })).toBe(3)

    // Hard AI MUST pick one of the 1-box sacrifices (never the 3-box chain!) across 20 seeds.
    const optimal = new Set(['h0-0', 'v0-0'])
    for (let seed = 1; seed <= 20; seed++) {
      const move = hardAiMove(s, mulberry32(seed))
      expect(move).not.toBeNull()
      expect(optimal.has(edgeKey(move!)), `seed ${seed} picked ${edgeKey(move!)}`).toBe(true)
    }
  })

  it('executes a double-cross handout to force the opponent to open a larger chain', () => {
    // 3×3 dots = 2×2 boxes:
    // Top row: 2-box open chain (0,0)-(0,1) where (0,0) has 3 sides (open v(0,1)) and (0,1) has 2 sides (open v(0,1) and v(0,2)).
    // Bottom row: 2-box? Use 4×3? No, use 4×4 dots (3×3 boxes) where top-left has a 2-box open chain
    // and the remaining 7 boxes form a closed 7-box chain!
    // Even simpler: 3×3 boxes (dots = 4):
    //   Chain A (open, 2 boxes): (0,0) has 3 sides (h0-0, v0-0, h1-0), (0,1) has 2 sides (h0-1, h1-1).
    //     Shared edge is v(0,1). Outer edge of (0,1) is v(0,2).
    //     Wait: to separate (0,1) from (0,2), draw v(0,2)? No, make (0,2) separate by drawing h(1,2) and leaving v(0,2) as the outer wall of (0,1) — wait, v(0,2) borders (0,2)!
    //     So put the 2-box chain at the TOP-RIGHT: (0,1) has 3 sides (h0-1, v0-1, h1-1) and (0,2) has 2 sides (h0-2, h1-2), outer wall v(0,3)!
    //     Then v(0,3) ONLY borders (0,2), so drawing v(0,3) hands over EXACTLY 2 boxes ((0,1) and (0,2))!
    //   Remaining 7 boxes: make a single 4-box chain along row 1+2 with all other boxes already claimed or isolated!
    let s = newGame(4) // 3×3 = 9 boxes
    // Claim boxes (0,0), (1,0), (2,0) — just fill column 0 completely (3 boxes) so board is clean:
    // Actually easiest: draw all edges of col 0 + row 1/2 separator so bottom 4 boxes (1,1),(1,2),(2,2),(2,1) form a 4-box loop!
    const edgesToDraw: Edge[] = [
      // Close col 0 boxes: (0,0), (1,0), (2,0)
      { type: 'h', r: 0, c: 0 },
      { type: 'h', r: 1, c: 0 },
      { type: 'h', r: 2, c: 0 },
      { type: 'h', r: 3, c: 0 },
      { type: 'v', r: 0, c: 0 },
      { type: 'v', r: 1, c: 0 },
      { type: 'v', r: 2, c: 0 },
      { type: 'v', r: 0, c: 1 },
      { type: 'v', r: 1, c: 1 },
      { type: 'v', r: 2, c: 1 },
      // Top-right 2-box open chain: (0,1) has 3 sides (v0-1 already, plus h0-1, h1-1); (0,2) has 2 sides (h0-2, h1-2).
      // Remaining edges of this 2-box chain: v(0,2) [captures (0,1)] and v(0,3) [double-cross handout!].
      { type: 'h', r: 0, c: 1 },
      { type: 'h', r: 1, c: 1 },
      { type: 'h', r: 0, c: 2 },
      { type: 'h', r: 1, c: 2 },
      // Bottom-right 4-box loop: (1,1), (1,2), (2,2), (2,1).
      // Outer walls already drawn: v(1,1), v(2,1), h(1,1), h(1,2).
      // Draw remaining outer walls: v(1,3), v(2,3), h(3,1), h(3,2).
      // Now all 4 boxes have 2 sides each, connected by internal edges v(1,2), h(2,2), v(2,2), h(2,1)!
      // Any move inside this loop gives away ALL 4 boxes!
      { type: 'v', r: 1, c: 3 },
      { type: 'v', r: 2, c: 3 },
      { type: 'h', r: 3, c: 1 },
      { type: 'h', r: 3, c: 2 },
    ]
    for (const e of edgesToDraw) s = drawEdge(s, e)

    // Hard AI MUST play the double-cross v(0,3) instead of greedily capturing v(0,2),
    // handing 2 boxes to opponent so Hard sweeps the 4-box loop (net +2 boxes)!
    const move = hardAiMove(s, mulberry32(42))
    expect(move).toEqual({ type: 'v', r: 0, c: 3 })
  })

  it('decisively outperforms legacy engine Hard AI over a 60-game head-to-head benchmark', () => {
    // Legacy engine.aiMove('hard') picks a random edge when forced to sacrifice.
    // Our new gardenAiMove('hard') uses min-chain + double-cross and should win > 80% of matches!
    let gardenWins = 0
    let legacyWins = 0
    const games = 60

    for (let i = 0; i < games; i++) {
      const rng = mulberry32(1000 + i * 37)
      let s = newGame(5) // classic 4×4 boxes
      // Alternate who moves first so first-mover advantage cancels out
      const gardenPlayer = i % 2
      let guard = 100
      while (!isOver(s) && guard-- > 0) {
        const edge =
          s.current === gardenPlayer
            ? gardenAiMove(s, 'hard', rng)
            : aiMove(s, 'hard', rng)
        if (!edge) break
        s = drawEdge(s, edge)
      }
      const gScore = s.scores[gardenPlayer]
      const lScore = s.scores[1 - gardenPlayer]
      if (gScore > lScore) gardenWins++
      else if (lScore > gScore) legacyWins++
    }

    expect(gardenWins).toBeGreaterThan(legacyWins * 3)
    expect(gardenWins / games).toBeGreaterThanOrEqual(0.8)
  })
})

describe('2D keyboard edge navigation', () => {
  it('navigates horizontally and vertically across both H and V edges without leaving bounds', () => {
    const dots = 5 // 4×4 boxes
    expect(stepEdge(dots, { type: 'h', r: 0, c: 0 }, 'ArrowRight')).toEqual({ type: 'h', r: 0, c: 1 })
    expect(stepEdge(dots, { type: 'h', r: 0, c: 0 }, 'ArrowDown')).toEqual({ type: 'v', r: 0, c: 0 })
    expect(stepEdge(dots, { type: 'v', r: 0, c: 0 }, 'ArrowDown')).toEqual({ type: 'h', r: 1, c: 0 })
    expect(stepEdge(dots, { type: 'v', r: 0, c: 0 }, 'ArrowRight')).toEqual({ type: 'v', r: 0, c: 1 })
    expect(stepEdge(dots, { type: 'h', r: 0, c: 3 }, 'ArrowRight')).toEqual({ type: 'v', r: 0, c: 4 })
    expect(stepEdge(dots, { type: 'h', r: 0, c: 2 }, 'Home')).toEqual({ type: 'h', r: 0, c: 0 })
    expect(stepEdge(dots, { type: 'h', r: 0, c: 0 }, 'End')).toEqual({ type: 'h', r: 0, c: 3 })
    expect(stepEdge(dots, { type: 'h', r: 0, c: 0 }, 'KeyX')).toBeNull()
  })
})
