import { describe, expect, it } from 'vitest'
import {
  BLOOM_PALETTES,
  FROST_PATTERNS,
  GARDEN_TITLES,
  GRID_SIZE,
  MAX_CAMPAIGN_LEVEL,
  MAX_UNDO_HISTORY,
  SPECIAL,
  buildFrostGrid,
  buildShareText,
  computeRating,
  countFrostLayers,
  createGameState,
  createRunTimer,
  findMatchRuns,
  findValidMoves,
  formatTime,
  getCampaignConfig,
  getDailyConfig,
  getDailyNumber,
  getGoalProgress,
  getUtcDayKey,
  hasAnyMatch,
  isAdjacent,
  isGoalComplete,
  isSpecialPairSwap,
  makeTile,
  shuffleBoard,
  stateApplyRescue,
  stateSwap,
  stateUndo,
  updateRunTimer,
  type BloomGrid,
  type BloomState,
} from './bloomCascade'

function addUtcDays(startIso: string, days: number): string {
  const [y, m, d] = startIso.split('-').map(Number)
  return getUtcDayKey(new Date(Date.UTC(y, m - 1, d + days)))
}

function boardSignature(st: BloomState): string {
  const rows = st.grid
    .map((row) => row.map((t) => (t ? `${t.color}:${t.special}` : '_')).join(','))
    .join('|')
  const frostSig = st.frost.map((row) => row.join('')).join('/')
  const petalsSig = st.config.petalTargets
    ? st.config.petalTargets.map((p) => `${p.color}=${p.target}`).join(',')
    : ''
  return `${st.config.goalType}:${st.config.title}:${st.config.colorCount}:${st.config.moves}:${st.config.scoreTarget}:${petalsSig}:${frostSig}:${rows}`
}

function makePatternGrid(rows: readonly string[]): BloomGrid {
  let id = 1
  return rows.map((line) =>
    line.split('').map((ch) => makeTile(Number(ch), SPECIAL.NONE, id++)),
  )
}

function countNonNullTiles(grid: BloomGrid): number {
  let n = 0
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c] !== null) n++
    }
  }
  return n
}

describe('Bloom Cascade — Palettes, Frost Patterns & Geometry', () => {
  it('defines 6 colorblind-safe botanical palettes, 6 frost patterns, and 6 garden titles', () => {
    expect(BLOOM_PALETTES).toHaveLength(6)
    expect(new Set(BLOOM_PALETTES.map((p) => p.name)).size).toBe(6)
    expect(new Set(BLOOM_PALETTES.map((p) => p.glyph)).size).toBe(6)
    expect(FROST_PATTERNS).toHaveLength(6)
    expect(GARDEN_TITLES).toHaveLength(6)
  })

  it('builds valid 1-layer and 2-layer thick frost patterns', () => {
    for (const pat of FROST_PATTERNS) {
      const thin = buildFrostGrid(pat.id, false)
      const thick = buildFrostGrid(pat.id, true)
      const thinCount = countFrostLayers(thin)
      const thickCount = countFrostLayers(thick)
      expect(thinCount).toBeGreaterThanOrEqual(12)
      expect(thickCount).toBeGreaterThan(thinCount)
    }
  })

  it('validates orthogonal adjacency within 8x8 bounds', () => {
    expect(isAdjacent(0, 0, 0, 1)).toBe(true)
    expect(isAdjacent(3, 4, 4, 4)).toBe(true)
    expect(isAdjacent(3, 3, 4, 4)).toBe(false)
    expect(isAdjacent(0, 0, -1, 0)).toBe(false)
    expect(isAdjacent(7, 7, 7, 8)).toBe(false)
  })
})

describe('Bloom Cascade — All 100 Botanical Campaign Gardens', () => {
  it('generates all 100 deterministic campaign boards with 0 pre-existing matches, >= 1 valid opening swap, and 100 unique signatures', () => {
    const seeds = new Set<number>()
    const signatures = new Set<string>()
    const frostPatternsSeen = new Set<string>()
    let thickFrostLevels = 0

    for (let lvl = 1; lvl <= MAX_CAMPAIGN_LEVEL; lvl++) {
      const cfg = getCampaignConfig(lvl)
      const cfgRepeat = getCampaignConfig(lvl)
      expect(cfg).toEqual(cfgRepeat)

      expect(cfg.level).toBe(lvl)
      expect(cfg.colorCount).toBe(lvl <= 24 ? 5 : 6)
      expect(cfg.moves).toBeGreaterThanOrEqual(20)
      expect(cfg.moves).toBeLessThanOrEqual(26)

      const expectedGoal = (['frost', 'petals', 'score'] as const)[(lvl - 1) % 3]
      expect(cfg.goalType).toBe(expectedGoal)

      if (cfg.goalType === 'frost') {
        frostPatternsSeen.add(cfg.title)
        expect(cfg.frostTotal).toBeGreaterThanOrEqual(12)
        if (cfg.frostGrid.some((row) => row.some((v) => v === 2))) {
          thickFrostLevels++
        }
      } else if (cfg.goalType === 'petals') {
        expect(cfg.petalTargets).toHaveLength(2)
        expect(cfg.petalTargets![0].color).not.toBe(cfg.petalTargets![1].color)
        expect(cfg.petalTargets![0].target).toBeGreaterThanOrEqual(14)
      } else {
        expect(cfg.scoreTarget).toBeGreaterThanOrEqual(1800)
      }

      const st = createGameState(cfg)
      const stRepeat = createGameState(cfg)
      expect(boardSignature(st)).toBe(boardSignature(stRepeat))
      expect(countNonNullTiles(st.grid)).toBe(GRID_SIZE * GRID_SIZE)
      expect(hasAnyMatch(st.grid)).toBe(false)
      expect(findValidMoves(st.grid).length).toBeGreaterThanOrEqual(1)
      expect(isGoalComplete(st)).toBe(false)

      seeds.add(cfg.seed)
      signatures.add(boardSignature(st))
    }

    expect(seeds.size).toBe(100)
    expect(signatures.size).toBe(100)
    expect(frostPatternsSeen.size).toBe(6)
    expect(thickFrostLevels).toBe(23)
  })
})

describe('Bloom Cascade — All 1,000 Consecutive Daily UTC Boards (Zero Modulo Aliasing)', () => {
  it('generates 1,000 consecutive deterministic Daily UTC boards with zero seed or board aliasing and guaranteed valid starts', () => {
    const seeds = new Set<number>()
    const signatures = new Set<string>()
    let thickFrostDays = 0

    for (let d = 0; d < 1000; d++) {
      const dayKey = addUtcDays('2026-01-01', d)
      expect(getDailyNumber(dayKey)).toBe(d + 1)

      const cfg = getDailyConfig(dayKey)
      const cfgRepeat = getDailyConfig(dayKey)
      expect(cfg).toEqual(cfgRepeat)
      expect(cfg.colorCount).toBeGreaterThanOrEqual(5)
      expect(cfg.colorCount).toBeLessThanOrEqual(6)
      expect(cfg.moves).toBeGreaterThanOrEqual(20)
      expect(cfg.moves).toBeLessThanOrEqual(23)

      if (cfg.goalType === 'frost' && cfg.frostGrid.some((row) => row.some((v) => v === 2))) {
        thickFrostDays++
      }

      const st = createGameState(cfg)
      expect(countNonNullTiles(st.grid)).toBe(GRID_SIZE * GRID_SIZE)
      expect(hasAnyMatch(st.grid)).toBe(false)
      expect(findValidMoves(st.grid).length).toBeGreaterThanOrEqual(1)
      expect(isGoalComplete(st)).toBe(false)

      seeds.add(cfg.seed)
      signatures.add(boardSignature(st))
    }

    expect(seeds.size).toBe(1000)
    expect(signatures.size).toBe(1000)
    expect(thickFrostDays).toBe(167)
  })
})

describe('Bloom Cascade — Match Creation, Boosters, Special+Special Combos & Cascades', () => {
  function baseCleanState(): BloomState {
    const cfg = getCampaignConfig(3) // score goal so single test swap doesn't end early
    const st = createGameState(cfg)
    // Deterministic match-free checkerboard base with 5 colors
    st.grid = makePatternGrid([
      '01234012',
      '23401234',
      '40123401',
      '12340123',
      '34012340',
      '01234012',
      '23401234',
      '40123401',
    ])
    expect(hasAnyMatch(st.grid)).toBe(false)
    return st
  }

  it('rejects invalid swaps without spending moves or polluting undoStack', () => {
    const st = baseCleanState()
    const movesBefore = st.movesLeft
    const res = stateSwap(st, 0, 0, 0, 1)
    expect(res.swapped).toBe(false)
    expect(res.invalid).toBe(true)
    expect(st.movesLeft).toBe(movesBefore)
    expect(st.movesUsed).toBe(0)
    expect(st.undoStack).toHaveLength(0)
  })

  it('creates a Striped Petal on a 4-in-a-row match and awards +120 creation bonus', () => {
    const st = baseCleanState()
    // Row 4: [0,0,_,0] -> swap (4,2) with (3,2)=0 to form 4-in-a-row at row 4 cols 0..3
    st.grid[4][0]!.color = 0
    st.grid[4][1]!.color = 0
    st.grid[4][2]!.color = 1
    st.grid[4][3]!.color = 0
    st.grid[3][2]!.color = 0
    expect(hasAnyMatch(st.grid)).toBe(false)

    const res = stateSwap(st, 3, 2, 4, 2)
    expect(res.swapped).toBe(true)
    expect(res.createdSpecials?.some((s) => s.special === SPECIAL.STRIPED_V)).toBe(true)
    expect(res.points).toBeGreaterThanOrEqual(4 * 20 + 120)
    expect(countNonNullTiles(st.grid)).toBe(64)
  })

  it('creates a Blossom Bomb on an L/T intersecting match', () => {
    const st = baseCleanState()
    // T-shape centered at (4,2): (4,0)=0, (4,1)=0, (4,2)=1, (5,2)=0, (6,2)=0; swap (4,2) with (3,2)=0
    st.grid[4][0]!.color = 0
    st.grid[4][1]!.color = 0
    st.grid[4][2]!.color = 1
    st.grid[3][2]!.color = 0
    st.grid[5][2]!.color = 0
    st.grid[6][2]!.color = 0
    expect(hasAnyMatch(st.grid)).toBe(false)

    const res = stateSwap(st, 3, 2, 4, 2)
    expect(res.swapped).toBe(true)
    expect(res.createdSpecials?.some((s) => s.special === SPECIAL.BOMB)).toBe(true)
    expect(res.points).toBeGreaterThanOrEqual(5 * 20 + 180)
  })

  it('creates a Rainbow Sunburst on a 5-in-a-row match', () => {
    const st = baseCleanState()
    // Row 5: [2,2,1,2,2] with (4,2)=2 -> swap (4,2) and (5,2)
    st.grid[5][0]!.color = 2
    st.grid[5][1]!.color = 2
    st.grid[5][2]!.color = 1
    st.grid[5][3]!.color = 2
    st.grid[5][4]!.color = 2
    st.grid[4][2]!.color = 2
    expect(hasAnyMatch(st.grid)).toBe(false)

    const res = stateSwap(st, 4, 2, 5, 2)
    expect(res.swapped).toBe(true)
    expect(res.createdSpecials?.some((s) => s.special === SPECIAL.SUNBURST)).toBe(true)
    expect(res.points).toBeGreaterThanOrEqual(5 * 20 + 300)
  })

  it('executes all 6 Special+Special booster combos accurately', () => {
    const cases: readonly {
      s1: (typeof SPECIAL)[keyof typeof SPECIAL]
      s2: (typeof SPECIAL)[keyof typeof SPECIAL]
      label: string
      minCleared: number
    }[] = [
      { s1: SPECIAL.STRIPED_H, s2: SPECIAL.STRIPED_V, label: 'PETAL CROSS!', minCleared: 15 },
      { s1: SPECIAL.STRIPED_H, s2: SPECIAL.BOMB, label: 'MEGA CROSS!', minCleared: 35 },
      { s1: SPECIAL.BOMB, s2: SPECIAL.BOMB, label: 'SUPER BLOSSOM 5×5!', minCleared: 25 },
      { s1: SPECIAL.SUNBURST, s2: SPECIAL.NONE, label: 'RAINBOW SUNBURST!', minCleared: 8 },
      { s1: SPECIAL.SUNBURST, s2: SPECIAL.STRIPED_H, label: 'SUNBURST STRIPES!', minCleared: 20 },
      { s1: SPECIAL.SUNBURST, s2: SPECIAL.BOMB, label: 'SUNBURST BOMBS!', minCleared: 20 },
      { s1: SPECIAL.SUNBURST, s2: SPECIAL.SUNBURST, label: 'SOLAR SWEEP!', minCleared: 64 },
    ]

    for (const c of cases) {
      const st = baseCleanState()
      st.grid[3][3] = makeTile(0, c.s1, 9001)
      st.grid[3][4] = makeTile(1, c.s2, 9002)
      expect(isSpecialPairSwap(st.grid[3][3], st.grid[3][4])).toBe(true)

      const res = stateSwap(st, 3, 3, 3, 4)
      expect(res.swapped).toBe(true)
      expect(res.comboLabel).toBe(c.label)
      expect(res.clearedCount).toBeGreaterThanOrEqual(c.minCleared)
      expect(countNonNullTiles(st.grid)).toBe(64)
      expect(findMatchRuns(st.grid).hRuns).toHaveLength(0)
      expect(findMatchRuns(st.grid).vRuns).toHaveLength(0)
    }
  })

  it('clears frost layers, conserves moves/undo, and supports deterministic anti-deadlock shuffle preserving specials', () => {
    const st = createGameState(getCampaignConfig(1)) // frost goal
    st.grid[2][2] = makeTile(0, SPECIAL.BOMB, 7001)
    const shuffled = shuffleBoard(st)
    expect(shuffled).toBe(true)
    expect(st.shuffles).toBe(1)
    expect(st.grid[2][2]?.special).toBe(SPECIAL.BOMB)
    expect(hasAnyMatch(st.grid)).toBe(false)
    expect(findValidMoves(st.grid).length).toBeGreaterThanOrEqual(1)

    // Execute a real valid move and undo it cleanly
    const mv = findValidMoves(st.grid)[0]
    const movesBefore = st.movesLeft
    const scoreBefore = st.score
    const frostBefore = st.frostLeft
    const res = stateSwap(st, mv.r1, mv.c1, mv.r2, mv.c2)
    expect(res.swapped).toBe(true)
    expect(st.movesLeft).toBe(movesBefore - 1)
    expect(st.score).toBeGreaterThan(scoreBefore)

    const undone = stateUndo(st)
    expect(undone).toEqual({ undone: true, rescueUsed: false })
    expect(st.movesLeft).toBe(movesBefore)
    expect(st.score).toBe(scoreBefore)
    expect(st.frostLeft).toBe(frostBefore)
  })

  it('applies +5 Moves & Blossom Bomb rescue once, clears pre-rescue undo, and transitions win/out-of-moves cleanly', () => {
    const st = createGameState(getCampaignConfig(3))
    // Exhaust moves down to 1 and make a valid non-winning move
    st.movesLeft = 1
    const mv = findValidMoves(st.grid)[0]
    const res = stateSwap(st, mv.r1, mv.c1, mv.r2, mv.c2)
    expect(res.swapped).toBe(true)
    expect(st.won).toBe(false)
    expect(st.outOfMoves).toBe(true)
    expect(st.undoStack.length).toBe(1)

    const rescue = stateApplyRescue(st)
    expect(rescue).not.toBeNull()
    expect(rescue!.addedMoves).toBe(5)
    expect(st.movesLeft).toBe(5)
    expect(st.rescueUsed).toBe(true)
    expect(st.outOfMoves).toBe(false)
    expect(st.undoStack).toHaveLength(0)
    expect(st.grid[rescue!.bombPos.r][rescue!.bombPos.c]?.special).toBe(SPECIAL.BOMB)

    // Second rescue blocked
    expect(stateApplyRescue(st)).toBeNull()
    // Undo cannot revert rescue
    expect(stateUndo(st)).toBeNull()

    // Caps undo history to MAX_UNDO_HISTORY
    st.movesLeft = 20
    for (let i = 0; i < MAX_UNDO_HISTORY + 3; i++) {
      const m = findValidMoves(st.grid)[0]
      if (!m || st.won) break
      stateSwap(st, m.r1, m.c1, m.r2, m.c2)
    }
    expect(st.undoStack.length).toBeLessThanOrEqual(MAX_UNDO_HISTORY)
  })

  it('computes goal progress, star ratings, share text, and pause-safe accumulating timer without jumps', () => {
    const st = createGameState(getDailyConfig('2026-12-27'))
    const progress = getGoalProgress(st)
    expect(progress.pct).toBe(0)

    st.score = 3400
    st.movesLeft = 6
    st.bestCascade = 4
    const rating = computeRating(st)
    expect(rating.stars).toBe(3)
    expect(rating.moveBonus).toBe(900)
    expect(rating.score).toBe(3400 + 900 + 250)

    const share = buildShareText(st, 65, rating)
    expect(share).toContain('Bloom Cascade · Daily #')
    expect(share).toContain('★★★')
    expect(share).toContain('1:05')
    expect(share).toContain('quickminigames.site/bloom-cascade')

    // Pause-safe accumulating timer
    const timer = createRunTimer(1000)
    expect(updateRunTimer(timer, 4000, false)).toBe(0)
    expect(updateRunTimer(timer, 4000, true)).toBe(0)
    expect(updateRunTimer(timer, 7500, true)).toBe(3)
    // Pause during Help modal for 20 seconds -> 0s jump!
    expect(updateRunTimer(timer, 7500, false)).toBe(3)
    expect(updateRunTimer(timer, 27500, false)).toBe(3)
    // Resume cleanly
    expect(updateRunTimer(timer, 27500, true)).toBe(3)
    expect(updateRunTimer(timer, 29500, true)).toBe(5)
    expect(formatTime(65)).toBe('1:05')
  })
})
