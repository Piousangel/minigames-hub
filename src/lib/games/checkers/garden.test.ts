import { describe, expect, it } from 'vitest'
import {
  applyMove,
  legalMoves,
  newGame,
  SIZE,
  type Board,
  type Cell,
  type Color,
  type GameState,
} from './engine'
import {
  buildSquareAriaLabel,
  CHECKERS_COLORS,
  chooseAiMove,
  COL_LABELS,
  computeChainHint,
  computeHint,
  contrast,
  coordKey,
  cvdContrast,
  DEFAULT_DIFFICULTY,
  DIFFICULTIES,
  DIFFICULTY_CONFIGS,
  formatCoord,
  formatEndBannerText,
  formatEndReason,
  getCapturedCounts,
  getForcedCapturePieceKeys,
  getJumpTargetKeys,
  nextDifficultyTier,
  normalAiMove,
  popUndoSnapshot,
  pushUndoSnapshot,
  ROW_LABELS,
  stepCoord,
  type CvdType,
  type TurnSnapshot,
} from './garden'

function parseBoard(rows: string[]): Board {
  return rows.map((line) =>
    [...line].map<Cell>((ch) => {
      if (ch === 'r') return { color: 'r', king: false }
      if (ch === 'R') return { color: 'r', king: true }
      if (ch === 'b') return { color: 'b', king: false }
      if (ch === 'B') return { color: 'b', king: true }
      return null
    }),
  )
}

const EMPTY = Array<string>(SIZE).fill('........')
const makeState = (rows: string[], turn: Color = 'r'): GameState => ({ board: parseBoard(rows), turn })

describe('algebraic coordinates, keyboard stepping & ARIA labels', () => {
  it('defines A–H columns and 8–1 rows so a1 is bottom-left dark (7,0)', () => {
    expect(COL_LABELS).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'])
    expect(ROW_LABELS).toEqual(['8', '7', '6', '5', '4', '3', '2', '1'])
    expect(formatCoord(7, 0)).toBe('A1')
    expect(formatCoord(5, 0)).toBe('A3')
    expect(formatCoord(4, 1)).toBe('B4')
    expect(formatCoord(0, 7)).toBe('H8')
  })

  it('steps keyboard coordinates cleanly within 0..7 bounds', () => {
    expect(stepCoord([0, 0], 'ArrowUp')).toEqual([0, 0])
    expect(stepCoord([0, 0], 'ArrowLeft')).toEqual([0, 0])
    expect(stepCoord([0, 0], 'ArrowDown')).toEqual([1, 0])
    expect(stepCoord([0, 0], 'ArrowRight')).toEqual([0, 1])
    expect(stepCoord([7, 7], 'ArrowDown')).toEqual([7, 7])
    expect(stepCoord([7, 7], 'ArrowRight')).toEqual([7, 7])
    expect(stepCoord([3, 4], 'Home')).toEqual([3, 0])
    expect(stepCoord([3, 4], 'End')).toEqual([3, 7])
    expect(stepCoord([3, 4], 'KeyU')).toBeNull()
  })

  it('produces accurate WAI-ARIA labels without ever saying "move here" on friendly pieces', () => {
    const friendly = buildSquareAriaLabel({
      r: 5,
      c: 0,
      cell: { color: 'r', king: false },
      isSelected: false,
      isDest: false,
      isCaptureDest: false,
      isForcedPiece: false,
      isJumpTarget: false,
    })
    expect(friendly).toBe('A3, your piece')
    expect(friendly).not.toMatch(/move here/i)

    expect(
      buildSquareAriaLabel({
        r: 4,
        c: 1,
        cell: null,
        isSelected: false,
        isDest: true,
        isCaptureDest: false,
        isForcedPiece: false,
        isJumpTarget: false,
      }),
    ).toBe('B4, valid move')

    expect(
      buildSquareAriaLabel({
        r: 3,
        c: 2,
        cell: null,
        isSelected: false,
        isDest: true,
        isCaptureDest: true,
        isForcedPiece: false,
        isJumpTarget: false,
      }),
    ).toBe('C5, capture move')

    expect(
      buildSquareAriaLabel({
        r: 2,
        c: 3,
        cell: { color: 'b', king: true },
        isSelected: false,
        isDest: false,
        isCaptureDest: false,
        isForcedPiece: false,
        isJumpTarget: true,
      }),
    ).toBe('D6, computer king, jump target')

    expect(
      buildSquareAriaLabel({
        r: 0,
        c: 0,
        cell: null,
        isSelected: false,
        isDest: false,
        isCaptureDest: false,
        isForcedPiece: false,
        isJumpTarget: false,
      }),
    ).toBe('A8, light square')
  })
})

describe('3-tier AI (Easy / Normal / Hard) & Hint evaluator', () => {
  it('defaults to normal difficulty and exposes clear progression tiers', () => {
    expect(DEFAULT_DIFFICULTY).toBe('normal')
    expect(DIFFICULTIES).toEqual(['easy', 'normal', 'hard'])
    expect(nextDifficultyTier('easy')).toBe('normal')
    expect(nextDifficultyTier('normal')).toBe('hard')
    expect(nextDifficultyTier('hard')).toBeNull()
    for (const d of DIFFICULTIES) {
      expect(DIFFICULTY_CONFIGS[d].label.length).toBeGreaterThan(0)
      expect(DIFFICULTY_CONFIGS[d].description.length).toBeGreaterThan(15)
    }
  })

  it('normal 2-ply AI returns legal moves, captures when forced, and avoids walking into immediate capture', () => {
    const start = newGame()
    const move = chooseAiMove(start, 'normal', () => 0)
    expect(move).not.toBeNull()
    expect(legalMoves(start)).toContainEqual(move)

    // Black has two moves: (2,1)->(3,2) walks straight into capture by red at (4,3),
    // whereas (2,5)->(3,6) stays completely safe. Normal 2-ply must pick the safe move!
    const rows = [...EMPTY]
    rows[2] = '.b...b..' // black men at (2,1) and (2,5)
    rows[4] = '...r....' // red man at (4,3) threatens (3,2)
    rows[7] = 'r.......' // anchor red piece
    const state = makeState(rows, 'b')
    const chosen = normalAiMove(state, () => 0)
    expect(chosen).not.toBeNull()
    const dest = chosen!.path[chosen!.path.length - 1]
    expect(dest).not.toEqual([3, 2])
  })

  it('normal AI returns null when stalemated and delegates easy/hard cleanly', () => {
    const stuck = [...EMPTY]
    stuck[7] = '.......b'
    expect(normalAiMove(makeState(stuck, 'b'), () => 0)).toBeNull()

    const opening = newGame()
    expect(legalMoves(opening)).toContainEqual(chooseAiMove(opening, 'easy', () => 0))
    expect(legalMoves(opening)).toContainEqual(chooseAiMove(opening, 'hard', () => 0))
  })

  it('computeHint prioritizes mandatory captures, multi-jump chains, and king promotions', () => {
    // Forced multi-jump chain: red at (5,2) jumps (4,3) -> (3,4) -> jumps (2,3) -> (1,2)
    const rows = [...EMPTY]
    rows[5] = '..r.....'
    rows[4] = '...b....'
    rows[2] = '...b....'
    const s = makeState(rows, 'r')
    const hint = computeHint(s)
    expect(hint).not.toBeNull()
    expect(hint!.from).toEqual([5, 2])
    expect(hint!.nextHop).toEqual([3, 4])
    expect(hint!.finalDest).toEqual([1, 2])
    expect(hint!.captures).toHaveLength(2)
    expect(hint!.message).toContain('2× chain')

    // Mid-chain hint continues from (3,4) to (1,2)
    const chains = legalMoves(s)
    const stepTwoBoard = applyMove(
      { ...s, board: s.board },
      { from: [5, 2], path: [[3, 4]], captures: [[4, 3]] },
    ).board
    const cont = computeChainHint([3, 4], chains, 1, { board: stepTwoBoard, turn: 'r' })
    expect(cont?.nextHop).toEqual([1, 2])

    // Promotion hint mentions crowning a King
    const promoRows = [...EMPTY]
    promoRows[1] = '..r.....'
    promoRows[7] = 'b.......'
    const promoHint = computeHint(makeState(promoRows, 'r'))
    expect(promoHint?.isPromotion).toBe(true)
    expect(promoHint?.message).toMatch(/King/)
  })
})

describe('Undo history & forced-capture inspection helpers', () => {
  it('pushes and pops deep-cloned undo snapshots without mutation leakage', () => {
    const initial = newGame()
    const snap: TurnSnapshot = {
      state: initial,
      lastMove: null,
      playerMoves: 0,
      playerKingsCrowned: 0,
    }
    const history = pushUndoSnapshot([], snap, 2)
    // Mutate source board after pushing to ensure deep clone protected snapshot.
    initial.board[5][0] = null
    const popped = popUndoSnapshot(history)
    expect(popped).not.toBeNull()
    expect(popped!.snapshot.state.board[5][0]).toEqual({ color: 'r', king: false })
    expect(popped!.rest).toHaveLength(0)
    expect(popUndoSnapshot([])).toBeNull()

    // Respects max history limit
    let h: TurnSnapshot[] = []
    for (let i = 0; i < 4; i++) {
      h = pushUndoSnapshot(h, { ...snap, playerMoves: i }, 2)
    }
    expect(h).toHaveLength(2)
    expect(h[0].playerMoves).toBe(2)
    expect(h[1].playerMoves).toBe(3)
  })

  it('identifies forced-capture pieces, jump targets, and captured piece counts', () => {
    const rows = [...EMPTY]
    rows[4] = '...r....' // red at (4,3)
    rows[3] = '....b...' // black at (3,4) — jumpable
    rows[5] = 'r.......' // red at (5,0) — cannot jump
    const s = makeState(rows, 'r')

    const forced = getForcedCapturePieceKeys(s)
    expect(forced.has(coordKey(4, 3))).toBe(true)
    expect(forced.has(coordKey(5, 0))).toBe(false)

    const moves = legalMoves(s)
    const targets = getJumpTargetKeys(moves, 0)
    expect(targets.has(coordKey(3, 4))).toBe(true)
    expect(targets.size).toBe(1)

    expect(getCapturedCounts(s.board)).toEqual({
      capturedByPlayer: 11,
      capturedByCpu: 10,
    })
  })

  it('distinguishes blocked wins/losses from piece-elimination wins/losses', () => {
    // Elimination win (0 enemy pieces left)
    expect(
      formatEndBannerText({ won: true, viewingBoard: false, enemyPiecesLeft: 0, playerPiecesLeft: 3 }),
    ).toBe('You win! All enemy pieces defeated')
    expect(formatEndReason({ won: true, enemyPiecesLeft: 0, playerPiecesLeft: 3 })).toBe(
      'All enemy pieces defeated',
    )

    // Blocked win (enemy still has pieces left, but zero legal moves)
    expect(
      formatEndBannerText({ won: true, viewingBoard: false, enemyPiecesLeft: 2, playerPiecesLeft: 4 }),
    ).toBe('You win! Opponent blocked — no legal moves left')
    expect(formatEndReason({ won: true, enemyPiecesLeft: 2, playerPiecesLeft: 4 })).toBe(
      'Opponent blocked — no legal moves left',
    )

    // Blocked loss vs elimination loss
    expect(
      formatEndBannerText({ won: false, viewingBoard: false, enemyPiecesLeft: 5, playerPiecesLeft: 1 }),
    ).toBe('Computer wins — no legal moves left')
    expect(formatEndReason({ won: false, enemyPiecesLeft: 5, playerPiecesLeft: 1 })).toBe(
      'No legal moves left',
    )
    expect(
      formatEndBannerText({ won: false, viewingBoard: false, enemyPiecesLeft: 5, playerPiecesLeft: 0 }),
    ).toBe('Computer wins — try another round')
    expect(formatEndReason({ won: false, enemyPiecesLeft: 5, playerPiecesLeft: 0 })).toBe(
      'All your pieces were captured',
    )

    // Reviewing final board
    expect(
      formatEndBannerText({ won: true, viewingBoard: true, enemyPiecesLeft: 2, playerPiecesLeft: 4 }),
    ).toBe('Victory! Reviewing final board')
    expect(
      formatEndBannerText({ won: false, viewingBoard: true, enemyPiecesLeft: 2, playerPiecesLeft: 0 }),
    ).toBe('Computer wins · Reviewing final board')
  })
})

describe('WCAG 2.1 & Machado CVD contrast verification (0 failures)', () => {
  const C = CHECKERS_COLORS
  const GARDEN_PAPER_BG = '#fffaf0'

  const textPairs: ReadonlyArray<[string, string, string]> = [
    ['inkDeep on gardenPaper', C.inkDeep, GARDEN_PAPER_BG],
    ['ink on gardenPaper', C.ink, GARDEN_PAPER_BG],
    ['inkSoft on gardenPaper', C.inkSoft, GARDEN_PAPER_BG],
    ['inkDeep on boardFrameBg', C.inkDeep, C.boardFrameBg],
    ['coordInk on boardFrameBg', C.coordInk, C.boardFrameBg],
    ['inkSoft on panelBg', C.inkSoft, C.panelBg],
    ['inkDeep on pillBg', C.inkDeep, C.pillBg],
    ['inkSoft on pillBg', C.inkSoft, C.pillBg],
    ['redStatInk on pillBg', C.redStatInk, C.pillBg],
    ['blackStatInk on pillBg', C.blackStatInk, C.pillBg],
    ['redStatInk on panelBg', C.redStatInk, C.panelBg],
    ['blackStatInk on panelBg', C.blackStatInk, C.panelBg],
    ['segmentActiveInk on segmentActiveBg', C.segmentActiveInk, C.segmentActiveBg],
    ['segmentInactiveInk on segmentInactiveBg', C.segmentInactiveInk, C.segmentInactiveBg],
    ['primaryBtnInk on primaryBtnBg', C.primaryBtnInk, C.primaryBtnBg],
    ['sageBtnInk on sageBtnBg', C.sageBtnInk, C.sageBtnBg],
    ['btnInk on btnBg', C.btnInk, C.btnBg],
    ['btnDisabledInk on btnDisabledBg', C.btnDisabledInk, C.btnDisabledBg],
    ['bannerPlayerInk on bannerPlayerBg', C.bannerPlayerInk, C.bannerPlayerBg],
    ['bannerJumpInk on bannerJumpBg', C.bannerJumpInk, C.bannerJumpBg],
    ['bannerCpuInk on bannerCpuBg', C.bannerCpuInk, C.bannerCpuBg],
    ['bannerKingInk on bannerKingBg', C.bannerKingInk, C.bannerKingBg],
    ['bannerHintInk on bannerHintBg', C.bannerHintInk, C.bannerHintBg],
    ['confirmInk on confirmBg', C.confirmInk, C.confirmBg],
    ['overlayGoalInk on gardenPaper', C.overlayGoalInk, GARDEN_PAPER_BG],
  ]

  it('all text pairs meet WCAG 2.1 AA (>= 4.5:1)', () => {
    for (const [name, fg, bg] of textPairs) {
      const ratio = contrast(fg, bg)
      expect(ratio, `${name} (${fg} on ${bg}) = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
    }
  })

  const nonTextPairs: ReadonlyArray<[string, string, string]> = [
    ['squareLight vs squareDark', C.squareLight, C.squareDark],
    ['boardFrameBorder vs gardenPaper', C.boardFrameBorder, GARDEN_PAPER_BG],
    ['gridBorder vs boardFrameBg', C.gridBorder, C.boardFrameBg],
    ['redPieceBody vs squareDark', C.redPieceBody, C.squareDark],
    ['redPieceRim vs squareDark', C.redPieceRim, C.squareDark],
    ['blackPieceRim vs squareDark', C.blackPieceRim, C.squareDark],
    ['blackPieceRim vs blackPieceBody', C.blackPieceRim, C.blackPieceBody],
    ['redPieceBody vs blackPieceBody', C.redPieceBody, C.blackPieceBody],
    ['redPieceEmblem vs redPieceBody', C.redPieceEmblem, C.redPieceBody],
    ['blackPieceEmblem vs blackPieceBody', C.blackPieceEmblem, C.blackPieceBody],
    ['redKingCrown vs redPieceBody', C.redKingCrown, C.redPieceBody],
    ['redKingStroke vs redKingCrown', C.redKingStroke, C.redKingCrown],
    ['blackKingCrown vs blackPieceBody', C.blackKingCrown, C.blackPieceBody],
    ['squareLastFromBorder vs squareLastFromBg', C.squareLastFromBorder, C.squareLastFromBg],
    ['squareLastFromMark vs squareLastFromBg', C.squareLastFromMark, C.squareLastFromBg],
    ['squareLastMoveBorder vs squareLastMove', C.squareLastMoveBorder, C.squareLastMove],
    ['squareDestSimpleDot vs squareDestSimple', C.squareDestSimpleDot, C.squareDestSimple],
    ['squareDestCaptureDot vs squareDestCapture', C.squareDestCaptureDot, C.squareDestCapture],
    ['squareHintBorder vs squareHintBg', C.squareHintBorder, C.squareHintBg],
    ['victoryGoldStroke vs victoryGoldFill', C.victoryGoldStroke, C.victoryGoldFill],
    ['victoryGoldStroke vs overlayTop', C.victoryGoldStroke, '#fff3dc'],
    ['victoryGoldStroke vs overlayBottom', C.victoryGoldStroke, '#f3d9aa'],
    ['victoryLeaf vs overlayTop', C.victoryLeaf, '#fff3dc'],
    ['victoryLeaf vs overlayBottom', C.victoryLeaf, '#f3d9aa'],
    ['victorySparkle vs overlayTop', C.victorySparkle, '#fff3dc'],
    ['victorySparkle vs overlayBottom', C.victorySparkle, '#f3d9aa'],
    ['selectedRing vs squareDark', C.selectedRing, C.squareDark],
    ['forcedJumpRing vs squareDark', C.forcedJumpRing, C.squareDark],
    ['captureTargetRing vs squareDark', C.captureTargetRing, C.squareDark],
    ['captureTargetRing vs squareLastMove', C.captureTargetRing, C.squareLastMove],
    ['hintRing vs squareDark', C.hintRing, C.squareDark],
    ['movableRing vs squareDark', C.movableRing, C.squareDark],
    ['focusRing vs gardenPaper', C.focusRing, GARDEN_PAPER_BG],
    ['boardFocusRing vs squareDark', C.boardFocusRing, C.squareDark],
    ['boardFocusOuter vs squareLight', C.boardFocusOuter, C.squareLight],
    ['boardFocusRing vs boardFocusOuter', C.boardFocusRing, C.boardFocusOuter],
    ['btnBorder vs gardenPaper', C.btnBorder, GARDEN_PAPER_BG],
    ['btnDisabledBorder vs btnDisabledBg', C.btnDisabledBorder, C.btnDisabledBg],
  ]

  it('all non-text board, piece, crown, highlight, button, and dual focus ring pairs meet WCAG 1.4.11 (>= 3.0:1)', () => {
    for (const [name, fg, bg] of nonTextPairs) {
      const ratio = contrast(fg, bg)
      expect(ratio, `${name} (${fg} on ${bg}) = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3.0)
    }
    // Black piece outer rim vs dark square exceeds >= 4.5:1 for crisp dark-on-dark separation.
    expect(contrast(C.blackPieceRim, C.squareDark)).toBeGreaterThanOrEqual(4.5)
  })

  it('maintains >= 3.0:1 Red vs Black, lastMoveFrom, victory crest, and captureTargetRing contrast under Machado Protanopia, Deuteranopia, and Tritanopia', () => {
    const types: readonly CvdType[] = ['protanopia', 'deuteranopia', 'tritanopia']
    for (const t of types) {
      const ratio = cvdContrast(C.redPieceBody, C.blackPieceBody, t)
      expect(ratio, `${t} Red vs Black = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3.0)
      const capOnDark = cvdContrast(C.captureTargetRing, C.squareDark, t)
      expect(capOnDark, `${t} captureTargetRing vs squareDark = ${capOnDark.toFixed(2)}:1`).toBeGreaterThanOrEqual(3.0)
      const capOnLast = cvdContrast(C.captureTargetRing, C.squareLastMove, t)
      expect(capOnLast, `${t} captureTargetRing vs squareLastMove = ${capOnLast.toFixed(2)}:1`).toBeGreaterThanOrEqual(3.0)
      const fromBorder = cvdContrast(C.squareLastFromBorder, C.squareLastFromBg, t)
      expect(fromBorder, `${t} squareLastFromBorder vs squareLastFromBg = ${fromBorder.toFixed(2)}:1`).toBeGreaterThanOrEqual(3.0)
      const fromMark = cvdContrast(C.squareLastFromMark, C.squareLastFromBg, t)
      expect(fromMark, `${t} squareLastFromMark vs squareLastFromBg = ${fromMark.toFixed(2)}:1`).toBeGreaterThanOrEqual(3.0)
      const leafBottom = cvdContrast(C.victoryLeaf, '#f3d9aa', t)
      expect(leafBottom, `${t} victoryLeaf vs overlayBottom = ${leafBottom.toFixed(2)}:1`).toBeGreaterThanOrEqual(3.0)
      const sparkleBottom = cvdContrast(C.victorySparkle, '#f3d9aa', t)
      expect(sparkleBottom, `${t} victorySparkle vs overlayBottom = ${sparkleBottom.toFixed(2)}:1`).toBeGreaterThanOrEqual(3.0)
    }
  })
})
