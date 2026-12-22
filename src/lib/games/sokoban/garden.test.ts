import { describe, expect, it } from 'vitest'
import { isSolved, keyOf, LEVELS, loadLevel, move, parseLevel, type GameState } from './engine'
import {
  chapterThemeOf,
  computeDeadSquares,
  contrast,
  countInternalWalls,
  countTargetsPlaced,
  createHistoryStacks,
  findDeadlockedBoxes,
  findTapPath,
  formatMoves,
  formatPushes,
  GARDEN_CHAPTERS,
  GARDEN_LEVELS,
  levelClearStatus,
  levelSpecOf,
  popRedoSnapshot,
  popUndoSnapshot,
  pushUndoSnapshot,
  SOKOBAN_COLORS,
  solveLevelBfs,
  statusHintCopy,
  wallNeighbors,
  type SokobanSnapshot,
} from './garden'

function stateFromRows(rows: string[]): GameState {
  const p = parseLevel(rows)
  return {
    levelIndex: 0,
    width: p.width,
    height: p.height,
    walls: p.walls,
    targets: p.targets,
    boxes: new Set(p.boxes),
    player: p.player,
    moves: 0,
  }
}

describe('GARDEN_LEVELS — handcrafted 18-level pack & monotonic Par curve', () => {
  it('provides 18 curated levels matching engine LEVELS 1:1 with unique ids and names', () => {
    expect(GARDEN_LEVELS.length).toBeGreaterThanOrEqual(16)
    expect(GARDEN_LEVELS.length).toBe(LEVELS.length)
    const ids = new Set<string>()
    const names = new Set<string>()
    for (let i = 0; i < GARDEN_LEVELS.length; i++) {
      const lv = GARDEN_LEVELS[i]
      expect(lv.index).toBe(i)
      expect(lv.rows).toBe(LEVELS[i])
      expect(ids.has(lv.id), `duplicate id ${lv.id}`).toBe(false)
      expect(names.has(lv.name), `duplicate name ${lv.name}`).toBe(false)
      ids.add(lv.id)
      names.add(lv.name)
    }
    expect(levelSpecOf(-1).index).toBe(GARDEN_LEVELS.length - 1)
    expect(levelSpecOf(GARDEN_LEVELS.length).index).toBe(0)
  })

  it('every level from Lv 3 onward has genuine internal walls (not empty rectangles)', () => {
    // Lv 1~2 warm-up are 3~6 moves; Lv 3~18 all feature interior walls/corridors.
    expect(GARDEN_LEVELS[0].par).toBeGreaterThanOrEqual(3)
    expect(GARDEN_LEVELS[0].par).toBeLessThanOrEqual(6)
    expect(GARDEN_LEVELS[1].par).toBeGreaterThanOrEqual(3)
    expect(GARDEN_LEVELS[1].par).toBeLessThanOrEqual(6)
    for (let i = 2; i < GARDEN_LEVELS.length; i++) {
      expect(
        countInternalWalls(GARDEN_LEVELS[i].rows),
        `Level ${i + 1} (${GARDEN_LEVELS[i].name}) internal wall count`,
      ).toBeGreaterThanOrEqual(2)
    }
  })

  it('every level is BFS-solvable with exact optimal Par and strictly rising difficulty curve', () => {
    let prevPar = 0
    for (const lv of GARDEN_LEVELS) {
      const start = loadLevel(lv.index)
      expect(isSolved(start), `Level ${lv.index + 1} must not start solved`).toBe(false)
      expect(findDeadlockedBoxes(start).boxes.size, `Level ${lv.index + 1} start deadlocks`).toBe(0)

      const sol = solveLevelBfs(lv.rows)
      expect(sol, `Level ${lv.index + 1} (${lv.name}) BFS solution`).not.toBeNull()
      expect(sol!.moves, `Level ${lv.index + 1} (${lv.name}) exact par`).toBe(lv.par)
      expect(sol!.pushes, `Level ${lv.index + 1} (${lv.name}) pushes`).toBe(lv.parPushes)
      expect(lv.par, `Level ${lv.index + 1} strictly increasing par`).toBeGreaterThan(prevPar)
      prevPar = lv.par

      // Replay the optimal BFS solution and prove zero false-positive deadlocks along the way.
      let cur = start
      for (const dir of sol!.directions) {
        cur = move(cur, dir)
        expect(
          findDeadlockedBoxes(cur).boxes.size,
          `Level ${lv.index + 1} move ${cur.moves} false deadlock`,
        ).toBe(0)
      }
      expect(isSolved(cur), `Level ${lv.index + 1} replay solved`).toBe(true)
    }
    expect(prevPar).toBeGreaterThanOrEqual(35)
  })
})

describe('findDeadlockedBoxes — corner, wall-line & 2x2 block detection', () => {
  it('flags a box pushed into a non-target corner', () => {
    const s = stateFromRows([
      '######',
      '#$  .#',
      '# @  #',
      '######',
    ])
    const report = findDeadlockedBoxes(s)
    expect(report.boxes.has(keyOf(1, 1))).toBe(true)
    expect(report.reasons.get(keyOf(1, 1))).toBe('corner')
  })

  it('does NOT flag a box resting in a corner that IS a target', () => {
    const s = stateFromRows([
      '######',
      '#*   #',
      '# @  #',
      '######',
    ])
    expect(findDeadlockedBoxes(s).boxes.size).toBe(0)
  })

  it('flags a box trapped along a wall-line with no target on that wall', () => {
    const s = stateFromRows([
      '#######',
      '#  $  #',
      '#  @  #',
      '#  .  #',
      '#######',
    ])
    const report = findDeadlockedBoxes(s)
    expect(report.boxes.has(keyOf(1, 3))).toBe(true)
    expect(report.reasons.get(keyOf(1, 3))).toBe('wall')
  })

  it('does NOT flag a box along a wall that DOES contain a target', () => {
    const s = stateFromRows([
      '#######',
      '# $ . #',
      '#  @  #',
      '#######',
    ])
    expect(findDeadlockedBoxes(s).boxes.size).toBe(0)
  })

  it('flags a frozen 2x2 box+wall block when a box in it is off-target', () => {
    const s = stateFromRows([
      '#######',
      '#  . .#',
      '#  $$ #',
      '#  ## #',
      '#  @  #',
      '#######',
    ])
    const report = findDeadlockedBoxes(s)
    expect(report.boxes.has(keyOf(2, 3))).toBe(true)
    expect(report.boxes.has(keyOf(2, 4))).toBe(true)
  })

  it('computeDeadSquares marks corners and targetless wall strips accurately', () => {
    const p = parseLevel([
      '######',
      '#    #',
      '# .  #',
      '#  @ #',
      '######',
    ])
    const dead = computeDeadSquares(p.walls, p.targets)
    expect(dead[1][1]).toBe(true)
    expect(dead[1][2]).toBe(true)
    expect(dead[2][2]).toBe(false)
    expect(dead[2][3]).toBe(false)
  })
})

describe('findTapPath — mobile tap-to-walk & tap-to-push BFS', () => {
  it('computes shortest walk path around walls and boxes', () => {
    const s = stateFromRows([
      '#######',
      '#@ #$ #',
      '#     #',
      '#   . #',
      '#######',
    ])
    const plan = findTapPath(s, 1, 5)
    expect(plan).not.toBeNull()
    expect(plan!.kind).toBe('walk')
    expect(plan!.directions).toEqual(['down', 'right', 'right', 'right', 'right', 'up'])
    // Replay walk lands exactly on (1, 5)
    let cur = s
    for (const d of plan!.directions) cur = move(cur, d)
    expect(cur.player).toEqual({ row: 1, col: 5 })
  })

  it('pushes an orthogonally adjacent box away from the player', () => {
    const s = stateFromRows([
      '######',
      '#@$ .#',
      '######',
    ])
    const plan = findTapPath(s, 1, 2)
    expect(plan).toEqual({
      kind: 'push',
      directions: ['right'],
      cells: [{ row: 1, col: 2 }],
    })
  })

  it('returns null for walls, self cell, non-adjacent boxes, and blocked unreachable floor', () => {
    const s = stateFromRows([
      '#######',
      '#@ # .#',
      '#  # $#',
      '#######',
    ])
    expect(findTapPath(s, 0, 0)).toBeNull()
    expect(findTapPath(s, 1, 1)).toBeNull()
    expect(findTapPath(s, 2, 5)).toBeNull()
    expect(findTapPath(s, 1, 4)).toBeNull()
  })
})

describe('helpers — wallNeighbors, countTargetsPlaced, pluralization & copy', () => {
  it('computes 4-neighbor wall connectivity for continuous masonry', () => {
    const s = loadLevel(0)
    expect(wallNeighbors(s, 0, 0)).toEqual({ top: false, right: true, bottom: true, left: false })
    expect(wallNeighbors(s, 2, 3)).toEqual({ top: false, right: true, bottom: false, left: false })
    expect(wallNeighbors(s, 2, 4)).toEqual({ top: false, right: false, bottom: false, left: true })
  })

  it('counts boxes placed on targets accurately', () => {
    const s = loadLevel(0)
    expect(countTargetsPlaced(s)).toEqual({ placed: 0, total: 1 })
    const solved = move(move(move(s, 'right'), 'right'), 'right')
    expect(countTargetsPlaced(solved)).toEqual({ placed: 1, total: 1 })
  })

  it('formats singular/plural moves and pushes accurately', () => {
    expect(formatMoves(0)).toBe('0 moves')
    expect(formatMoves(1)).toBe('1 move')
    expect(formatMoves(2)).toBe('2 moves')
    expect(formatPushes(0)).toBe('0 pushes')
    expect(formatPushes(1)).toBe('1 push')
    expect(formatPushes(3)).toBe('3 pushes')
  })

  it('keeps mobile copy free of keyboard terms, desktop copy free of touch terms, and omits Next Level on all-cleared', () => {
    for (const mode of ['playing', 'deadlock', 'solved', 'all-cleared'] as const) {
      const copy = statusHintCopy(mode)
      expect(copy.mobile).not.toMatch(/arrow|wasd|\bpress z\b|\bpress r\b|click/i)
      expect(copy.desktop).not.toMatch(/\btap\b|swipe|use pad/i)
    }
    const allCleared = statusHintCopy('all-cleared')
    expect(allCleared.mobile).not.toMatch(/Next Level/i)
    expect(allCleared.desktop).not.toMatch(/Next Level/i)
    expect(allCleared.mobile).toMatch(/All 18 garden puzzles solved!/i)
    expect(allCleared.desktop).toMatch(/Garden Levels/i)
    expect(statusHintCopy('playing').desktop).toMatch(/Y Redo/i)
  })

  it('maps all 18 levels into 3 chapters and classifies At Par vs Cleared vs Idle badges', () => {
    expect(GARDEN_CHAPTERS.length).toBe(3)
    for (let i = 0; i < 6; i++) expect(chapterThemeOf(i).id).toBe('garden')
    for (let i = 6; i < 12; i++) expect(chapterThemeOf(i).id).toBe('courtyard')
    for (let i = 12; i < 18; i++) expect(chapterThemeOf(i).id).toBe('granary')

    const cleared = new Set([0, 1])
    const atPar = new Set([0])
    expect(levelClearStatus(0, cleared, atPar)).toBe('at-par')
    expect(levelClearStatus(1, cleared, atPar)).toBe('cleared')
    expect(levelClearStatus(2, cleared, atPar)).toBe('idle')
  })

  it('manages undo/redo history stacks and clears redo branch on any new move', () => {
    const stacks = createHistoryStacks()
    const snap0: SokobanSnapshot = { boxes: ['1,2'], player: { row: 1, col: 1 }, moves: 0, pushes: 0, facing: 'right' }
    const snap1: SokobanSnapshot = { boxes: ['1,3'], player: { row: 1, col: 2 }, moves: 1, pushes: 1, facing: 'right' }
    const snap2: SokobanSnapshot = { boxes: ['1,4'], player: { row: 1, col: 3 }, moves: 2, pushes: 2, facing: 'right' }

    pushUndoSnapshot(stacks, snap0)
    pushUndoSnapshot(stacks, snap1)
    expect(stacks.undo.length).toBe(2)
    expect(stacks.redo.length).toBe(0)

    // Undo from snap2 -> restores snap1, stores snap2 in redo
    expect(popUndoSnapshot(stacks, snap2)).toEqual(snap1)
    expect(stacks.undo.length).toBe(1)
    expect(stacks.redo.length).toBe(1)

    // Redo from snap1 -> restores snap2, pushes snap1 back to undo
    expect(popRedoSnapshot(stacks, snap1)).toEqual(snap2)
    expect(stacks.undo.length).toBe(2)
    expect(stacks.redo.length).toBe(0)

    // Undo once then record a brand-new move -> redo stack MUST be cleared
    expect(popUndoSnapshot(stacks, snap2)).toEqual(snap1)
    expect(stacks.redo.length).toBe(1)
    pushUndoSnapshot(stacks, snap1)
    expect(stacks.redo.length).toBe(0)
  })
})

describe('WCAG 2.1 contrast math', () => {
  const textPairs: Array<[string, string, string]> = [
    ['inkDeep on paperBg', SOKOBAN_COLORS.inkDeep, SOKOBAN_COLORS.paperBg],
    ['ink on paperBg', SOKOBAN_COLORS.ink, SOKOBAN_COLORS.paperBg],
    ['inkSoft on paperBg', SOKOBAN_COLORS.inkSoft, SOKOBAN_COLORS.paperBg],
    ['inkSoft on panelBg', SOKOBAN_COLORS.inkSoft, SOKOBAN_COLORS.panelBg],
    ['inkSoft on boardFrameBg', SOKOBAN_COLORS.inkSoft, SOKOBAN_COLORS.boardFrameBg],
    ['inkDeep on pillBg', SOKOBAN_COLORS.inkDeep, SOKOBAN_COLORS.pillBg],
    ['inkSoft on pillBg', SOKOBAN_COLORS.inkSoft, SOKOBAN_COLORS.pillBg],
    ['inkDeep on pickerBtnBg', SOKOBAN_COLORS.inkDeep, SOKOBAN_COLORS.pickerBtnBg],
    ['btnInk on btnBg', SOKOBAN_COLORS.btnInk, SOKOBAN_COLORS.btnBg],
    ['btnDisabledInk on btnDisabledBg', SOKOBAN_COLORS.btnDisabledInk, SOKOBAN_COLORS.btnDisabledBg],
    ['dpadInk on dpadBg', SOKOBAN_COLORS.dpadInk, SOKOBAN_COLORS.dpadBg],
    ['levelActiveInk on levelActiveBg', SOKOBAN_COLORS.levelActiveInk, SOKOBAN_COLORS.levelActiveBg],
    ['levelAtParInk on levelAtParBg', SOKOBAN_COLORS.levelAtParInk, SOKOBAN_COLORS.levelAtParBg],
    ['levelClearedInk on levelClearedBg', SOKOBAN_COLORS.levelClearedInk, SOKOBAN_COLORS.levelClearedBg],
    ['levelIdleInk on levelIdleBg', SOKOBAN_COLORS.levelIdleInk, SOKOBAN_COLORS.levelIdleBg],
    ['badgeParInk on badgeParBg', SOKOBAN_COLORS.badgeParInk, SOKOBAN_COLORS.badgeParBg],
    ['badgeBestInk on badgeBestBg', SOKOBAN_COLORS.badgeBestInk, SOKOBAN_COLORS.badgeBestBg],
    ['deadlockBannerInk on deadlockBannerBg', SOKOBAN_COLORS.deadlockBannerInk, SOKOBAN_COLORS.deadlockBannerBg],
    ['undoAlertInk on undoAlertBg', SOKOBAN_COLORS.undoAlertInk, SOKOBAN_COLORS.undoAlertBg],
    ['boxDeadlockBadgeInk on boxDeadlockBadgeBg', SOKOBAN_COLORS.boxDeadlockBadgeInk, SOKOBAN_COLORS.boxDeadlockBadgeBg],
    ['primaryBtnInk on primaryBtnBg', SOKOBAN_COLORS.primaryBtnInk, SOKOBAN_COLORS.primaryBtnBg],
    ['confirmInk on confirmBg', SOKOBAN_COLORS.confirmInk, SOKOBAN_COLORS.confirmBg],
    ['overlayGoalInk on confirmBg', SOKOBAN_COLORS.overlayGoalInk, SOKOBAN_COLORS.confirmBg],
  ]

  it('all text pairs meet WCAG AA (>= 4.5:1)', () => {
    for (const [label, fg, bg] of textPairs) {
      expect(contrast(fg, bg), `${label} (${fg} on ${bg})`).toBeGreaterThanOrEqual(4.5)
    }
  })

  const uiPairs: Array<[string, string, string]> = [
    ['wallBody on floorLight', SOKOBAN_COLORS.wallBody, SOKOBAN_COLORS.floorLight],
    ['wallBody on floorAlt', SOKOBAN_COLORS.wallBody, SOKOBAN_COLORS.floorAlt],
    ['boxBody on floorLight', SOKOBAN_COLORS.boxBody, SOKOBAN_COLORS.floorLight],
    ['boxBody on floorAlt', SOKOBAN_COLORS.boxBody, SOKOBAN_COLORS.floorAlt],
    ['boxFrame on floorLight', SOKOBAN_COLORS.boxFrame, SOKOBAN_COLORS.floorLight],
    ['boxSettledBody on floorLight', SOKOBAN_COLORS.boxSettledBody, SOKOBAN_COLORS.floorLight],
    ['boxSettledBody on floorAlt', SOKOBAN_COLORS.boxSettledBody, SOKOBAN_COLORS.floorAlt],
    ['boxSettledCheck on boxSettledBody', SOKOBAN_COLORS.boxSettledCheck, SOKOBAN_COLORS.boxSettledBody],
    ['boxSettledCheck on boxSettledInner', SOKOBAN_COLORS.boxSettledCheck, SOKOBAN_COLORS.boxSettledInner],
    ['targetRing on floorLight', SOKOBAN_COLORS.targetRing, SOKOBAN_COLORS.floorLight],
    ['targetRing on floorAlt', SOKOBAN_COLORS.targetRing, SOKOBAN_COLORS.floorAlt],
    ['boxDeadlockBody on floorLight', SOKOBAN_COLORS.boxDeadlockBody, SOKOBAN_COLORS.floorLight],
    ['boxDeadlockBody on floorAlt', SOKOBAN_COLORS.boxDeadlockBody, SOKOBAN_COLORS.floorAlt],
    ['playerTunic on floorLight', SOKOBAN_COLORS.playerTunic, SOKOBAN_COLORS.floorLight],
    ['playerOutline on floorLight', SOKOBAN_COLORS.playerOutline, SOKOBAN_COLORS.floorLight],
    ['focusRing on paperBg', SOKOBAN_COLORS.focusRing, SOKOBAN_COLORS.paperBg],
    ['focusRing on boardFrameBg', SOKOBAN_COLORS.focusRing, SOKOBAN_COLORS.boardFrameBg],
    ['focusRing on floorLight', SOKOBAN_COLORS.focusRing, SOKOBAN_COLORS.floorLight],
    ['boardOuterBorder on paperBg', SOKOBAN_COLORS.boardOuterBorder, SOKOBAN_COLORS.paperBg],
    ['levelAtParBorder on levelAtParBg', SOKOBAN_COLORS.levelAtParBorder, SOKOBAN_COLORS.levelAtParBg],
  ]

  it('all non-text UI elements (walls, boxes, settled boxes, targets, deadlock, player, focus ring) meet WCAG >= 3.0:1', () => {
    for (const [label, fg, bg] of uiPairs) {
      expect(contrast(fg, bg), `${label} (${fg} on ${bg})`).toBeGreaterThanOrEqual(3.0)
    }
  })

  it('all 3 chapter palettes meet WCAG text (>= 4.5:1) and board element (>= 3.0:1) contrast', () => {
    for (const ch of GARDEN_CHAPTERS) {
      expect(
        contrast(ch.badgeInk, ch.badgeBg),
        `${ch.id} badgeInk on badgeBg`,
      ).toBeGreaterThanOrEqual(4.5)
      expect(
        contrast(ch.badgeInk, SOKOBAN_COLORS.confirmBg),
        `${ch.id} badgeInk on confirmBg`,
      ).toBeGreaterThanOrEqual(4.5)
      for (const floor of [ch.floorLight, ch.floorAlt]) {
        expect(contrast(ch.wallBody, floor), `${ch.id} wallBody on ${floor}`).toBeGreaterThanOrEqual(3.0)
        expect(contrast(SOKOBAN_COLORS.boxBody, floor), `${ch.id} boxBody on ${floor}`).toBeGreaterThanOrEqual(3.0)
        expect(contrast(SOKOBAN_COLORS.boxSettledBody, floor), `${ch.id} boxSettledBody on ${floor}`).toBeGreaterThanOrEqual(3.0)
        expect(contrast(SOKOBAN_COLORS.boxDeadlockBody, floor), `${ch.id} boxDeadlockBody on ${floor}`).toBeGreaterThanOrEqual(3.0)
        expect(contrast(SOKOBAN_COLORS.targetRing, floor), `${ch.id} targetRing on ${floor}`).toBeGreaterThanOrEqual(3.0)
        expect(contrast(SOKOBAN_COLORS.playerTunic, floor), `${ch.id} playerTunic on ${floor}`).toBeGreaterThanOrEqual(3.0)
        expect(contrast(SOKOBAN_COLORS.playerOutline, floor), `${ch.id} playerOutline on ${floor}`).toBeGreaterThanOrEqual(3.0)
      }
    }
  })
})
