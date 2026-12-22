import { describe, expect, it } from 'vitest'
import { ALL_WALLS, DIRS, WALL_DOWN, WALL_LEFT, WALL_RIGHT, WALL_UP, idx, newGame, SIZES, type MazeState } from './engine'
import {
  advanceTrail,
  adjacentDirection,
  boardViewBoxSize,
  buildWallPathD,
  cellCenter,
  cellFogStatus,
  clientPointToCell,
  computePar,
  createMazeForMode,
  createSeededRng,
  createTrailTracker,
  dailySeedFor,
  FOG_HIDDEN_OPACITY,
  FOG_SEEN_OPACITY,
  formatMazeTime,
  getDailyDateKey,
  glideStatusLabel,
  MAZE_COLORS,
  nextDifficultyTier,
  parseEdgePairKey,
  pathToSvgPoints,
  rateSolve,
  resetSameMaze,
  revealAroundPlayer,
  solveHintPath,
  solveShortestPath,
  starRatingLabel,
  stepWithAutoRun,
} from './garden'

describe('formatMazeTime', () => {
  it('formats 0.1s precision cleanly without rounding small runs to 0:00', () => {
    expect(formatMazeTime(0)).toBe('0:00.0')
    expect(formatMazeTime(100)).toBe('0:00.1')
    expect(formatMazeTime(999)).toBe('0:00.9')
    expect(formatMazeTime(14200)).toBe('0:14.2')
    expect(formatMazeTime(65850)).toBe('1:05.8')
    expect(formatMazeTime(-50)).toBe('0:00.0')
  })
})

describe('daily seeded generation', () => {
  it('produces identical mazes for the same date and difficulty, different across dates/difficulties', () => {
    const a = createMazeForMode('medium', 'daily', '2026-12-22')
    const b = createMazeForMode('medium', 'daily', '2026-12-22')
    const nextDay = createMazeForMode('medium', 'daily', '2026-12-23')
    const easy = createMazeForMode('easy', 'daily', '2026-12-22')
    expect(a.walls).toEqual(b.walls)
    expect(a.walls).not.toEqual(nextDay.walls)
    expect(easy.size).toBe(SIZES.easy)
    expect(dailySeedFor('2026-12-22', 'easy')).not.toBe(dailySeedFor('2026-12-22', 'medium'))
    expect(getDailyDateKey(new Date(2026, 11, 22))).toBe('2026-12-22')
  })
})

describe('BFS solver, Par, and Hint', () => {
  it('finds a valid connected shortest path from start to exit and computes Par >= 2*(size-1)', () => {
    for (const diff of ['easy', 'medium', 'hard'] as const) {
      const state = newGame(createSeededRng(42), SIZES[diff])
      const path = solveShortestPath(state)
      expect(path[0]).toEqual(state.start)
      expect(path[path.length - 1]).toEqual(state.exit)
      expect(computePar(state)).toBe(path.length - 1)
      expect(computePar(state)).toBeGreaterThanOrEqual(2 * (state.size - 1))
      // Verify every consecutive step is orthogonal and unobstructed
      for (let i = 1; i < path.length; i++) {
        const dir = adjacentDirection(path[i - 1], path[i])
        expect(dir).not.toBeNull()
        expect((state.walls[idx(state.size, path[i - 1].row, path[i - 1].col)] & DIRS[dir!].wall) === 0).toBe(true)
      }
    }
  })

  it('solveHintPath returns up to 3 steps ahead including current player cell', () => {
    const state = newGame(createSeededRng(7), SIZES.medium)
    const hint = solveHintPath(state, 3)
    expect(hint.length).toBe(4) // player + 3 steps
    expect(hint[0]).toEqual(state.player)
    expect(solveHintPath({ ...state, solved: true })).toEqual([])
  })
})

describe('stepWithAutoRun (junction snap)', () => {
  function makeCorridorMaze(): MazeState {
    // 3x3 maze with an L-shaped corridor (0,0)->(0,1)->(0,2)->(1,2) leading to a T-junction at (1,2)
    // opening both down to (2,2) and left to (1,1).
    const size = 3
    const walls = new Array<number>(size * size).fill(ALL_WALLS)
    const open = (r1: number, c1: number, dir: keyof typeof DIRS) => {
      const info = DIRS[dir]
      walls[idx(size, r1, c1)] &= ~info.wall
      walls[idx(size, r1 + info.dr, c1 + info.dc)] &= ~info.opposite
    }
    open(0, 0, 'right')
    open(0, 1, 'right')
    open(0, 2, 'down')
    open(1, 2, 'down') // to exit (2,2)
    open(1, 2, 'left') // branch at (1,2) making it a 3-way junction
    return {
      size,
      walls,
      start: { row: 0, col: 0 },
      player: { row: 0, col: 0 },
      exit: { row: 2, col: 2 },
      moves: 0,
      visited: [true, false, false, false, false, false, false, false, false],
      solved: false,
    }
  }

  it('glides around forced bends and stops cleanly at a 3-way junction', () => {
    const state = makeCorridorMaze()
    const res = stepWithAutoRun(state, 'right', true)
    expect(res.moved).toBe(true)
    expect(res.nextState.player).toEqual({ row: 1, col: 2 })
    expect(res.nextState.moves).toBe(3)
    expect(res.steps.map((s) => s.pos)).toEqual([
      { row: 0, col: 1 },
      { row: 0, col: 2 },
      { row: 1, col: 2 },
    ])
    expect(res.lastDir).toBe('down')
  })

  it('steps exactly 1 cell when autoRun is disabled', () => {
    const state = makeCorridorMaze()
    const res = stepWithAutoRun(state, 'right', false)
    expect(res.moved).toBe(true)
    expect(res.nextState.player).toEqual({ row: 0, col: 1 })
    expect(res.nextState.moves).toBe(1)
  })

  it('returns moved=false when blocked by wall without changing state', () => {
    const state = makeCorridorMaze()
    const res = stepWithAutoRun(state, 'down', true)
    expect(res.moved).toBe(false)
    expect(res.nextState).toBe(state)
    expect(res.steps).toEqual([])
  })

  it('stops immediately upon reaching exit even if corridor continues', () => {
    const state = makeCorridorMaze()
    const atJunction = stepWithAutoRun(state, 'right', true).nextState
    const solved = stepWithAutoRun(atJunction, 'down', true)
    expect(solved.nextState.solved).toBe(true)
    expect(solved.nextState.player).toEqual({ row: 2, col: 2 })
  })
})

describe('trail tracking & backtracking', () => {
  it('separates active simple path from backtracked dead-end edges', () => {
    let t = createTrailTracker({ row: 0, col: 0 })
    t = advanceTrail(t, [{ pos: { row: 0, col: 1 } }, { pos: { row: 0, col: 2 } }])
    expect(t.activePath).toEqual([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
      { row: 0, col: 2 },
    ])
    expect(t.backtrackEdges).toHaveLength(0)

    // Backtrack from (0,2) -> (0,1)
    t = advanceTrail(t, [{ pos: { row: 0, col: 1 } }])
    expect(t.activePath).toEqual([
      { row: 0, col: 0 },
      { row: 0, col: 1 },
    ])
    expect(t.backtrackEdges).toEqual(['0,1-0,2'])
    expect(parseEdgePairKey(t.backtrackEdges[0])).toEqual([
      { row: 0, col: 1 },
      { row: 0, col: 2 },
    ])

    // Re-entering clears backtrack mark
    t = advanceTrail(t, [{ pos: { row: 0, col: 2 } }])
    expect(t.backtrackEdges).toHaveLength(0)
  })
})

describe('SVG wall geometry & pointer mapping', () => {
  it('merges wall runs and keeps perimeter intact', () => {
    const state = newGame(createSeededRng(10), SIZES.easy)
    const d = buildWallPathD(state)
    expect(d.length).toBeGreaterThan(20)
    // Outer top border starts at (12, 12) and spans full width 12 + 8*32 = 268
    expect(d).toContain('M12 12H268')
    expect(d).toContain('M12 268H268')
    expect(d).toContain('M12 12V268')
    expect(d).toContain('M268 12V268')
    expect(boardViewBoxSize(8)).toBe(280)
  })

  it('maps client coordinates to grid cells accurately', () => {
    const vb = boardViewBoxSize(8)
    const rect = { left: 100, top: 200, width: vb, height: vb }
    const c00 = cellCenter(0, 0)
    expect(clientPointToCell(100 + c00.x, 200 + c00.y, rect, 8)).toEqual({ row: 0, col: 0 })
    const c77 = cellCenter(7, 7)
    expect(clientPointToCell(100 + c77.x, 200 + c77.y, rect, 8)).toEqual({ row: 7, col: 7 })
    expect(clientPointToCell(100, 200, rect, 8)).toBeNull() // inside outer pad
    expect(pathToSvgPoints([{ row: 0, col: 0 }, { row: 0, col: 1 }])).toBe('28,28 60,28')
  })
})

describe('Lantern fog, ratings, resetSameMaze, and helpers', () => {
  it('reveals cells around player and retains seen memory', () => {
    let rev = revealAroundPlayer(null, 8, { row: 0, col: 0 }, 2.35)
    expect(cellFogStatus(0, 0, { row: 0, col: 0 }, 8, rev, 2.35)).toBe('lit')
    expect(cellFogStatus(7, 7, { row: 0, col: 0 }, 8, rev, 2.35)).toBe('hidden')

    rev = revealAroundPlayer(rev, 8, { row: 5, col: 5 }, 2.35)
    expect(cellFogStatus(0, 0, { row: 5, col: 5 }, 8, rev, 2.35)).toBe('seen')
    expect(cellFogStatus(5, 5, { row: 5, col: 5 }, 8, rev, 2.35)).toBe('lit')
  })

  it('rates solve efficiency into 3/2/1 stars and resets same maze preserving walls', () => {
    expect(rateSolve(20, 20)).toMatchObject({ stars: 3, isOptimal: true, extraMoves: 0 })
    expect(rateSolve(22, 20)).toMatchObject({ stars: 3, isOptimal: false, extraMoves: 2 })
    expect(rateSolve(28, 20)).toMatchObject({ stars: 2 })
    expect(rateSolve(40, 20)).toMatchObject({ stars: 1 })
    expect(nextDifficultyTier('easy')).toBe('medium')
    expect(nextDifficultyTier('medium')).toBe('hard')
    expect(nextDifficultyTier('hard')).toBeNull()

    const s = newGame(createSeededRng(5), SIZES.easy)
    const moved = stepWithAutoRun(s, (['right', 'down'] as const).find((d) => (s.walls[0] & DIRS[d].wall) === 0)!, false).nextState
    expect(moved.moves).toBe(1)
    const reset = resetSameMaze(moved)
    expect(reset.walls).toBe(moved.walls)
    expect(reset.moves).toBe(0)
    expect(reset.player).toEqual({ row: 0, col: 0 })
    expect(reset.solved).toBe(false)
    expect(MAZE_COLORS.playerFill).toMatch(/^#[0-9a-f]{6}$/i)
    expect(WALL_UP | WALL_RIGHT | WALL_DOWN | WALL_LEFT).toBe(ALL_WALLS)
  })

  it('enforces 100% opaque unseen fog, brand focus tokens, and unified status labels', () => {
    expect(FOG_HIDDEN_OPACITY).toBe(1)
    expect(FOG_SEEN_OPACITY).toBeGreaterThan(0.2)
    expect(FOG_SEEN_OPACITY).toBeLessThan(0.4)
    expect(starRatingLabel(0)).toBe('Target')
    expect(starRatingLabel(1)).toBe('Current')
    expect(starRatingLabel(12)).toBe('Current')
    expect(glideStatusLabel(true)).toBe('Glide: ON')
    expect(glideStatusLabel(false)).toBe('Glide: OFF')
    expect(MAZE_COLORS.focusRingDark).not.toBe(MAZE_COLORS.playerFill)
    expect(MAZE_COLORS.focusRingLight).toMatch(/^#[0-9a-f]{6}$/i)
  })
})
