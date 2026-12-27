import { describe, expect, it } from 'vitest'
import {
  BOARD_W_U,
  DANGER_ROW,
  DEWDROP_FORMATIONS,
  DEWDROP_PALETTES,
  EVEN_COLS,
  MAX_ANGLE,
  MAX_CAMPAIGN_LEVEL,
  MAX_ROWS,
  MIN_ANGLE,
  ODD_COLS,
  SHOOTER_X,
  SHOOTER_Y,
  applyCeilingDrop,
  buildShareText,
  cellCenter,
  clampAngle,
  colsInRow,
  computeRating,
  countBoardOrbs,
  createGameState,
  createRunTimer,
  findColorCluster,
  findFloatingCells,
  formatTime,
  getCampaignConfig,
  getDailyConfig,
  getDailyNumber,
  getNeighbors,
  getRemainingColors,
  getUtcDayKey,
  hasDangerOrb,
  isAnchoredEmpty,
  isOddRow,
  makeEmptyGrid,
  stateApplyRescue,
  stateShoot,
  stateSwapOrbs,
  stateUndo,
  traceShotPath,
  updateRunTimer,
} from './dewdropPop'

function addUtcDays(startIso: string, days: number): string {
  const [y, m, d] = startIso.split('-').map(Number)
  return getUtcDayKey(new Date(Date.UTC(y, m - 1, d + days)))
}

function boardSignature(st: ReturnType<typeof createGameState>): string {
  const rows = st.grid.map((row) => row.join(',')).join('|')
  return `${st.config.formation}:${st.config.colorCount}:${st.config.initRows}:${st.config.foulLimit}:${st.rowParity}:${st.currentColor}:${st.nextColor}:${rows}`
}

describe('Dewdrop Pop — Offset Hex Geometry & Palettes', () => {
  it('defines 7 colorblind-safe botanical palettes with unique names and emblems', () => {
    expect(DEWDROP_PALETTES).toHaveLength(7)
    expect(new Set(DEWDROP_PALETTES.map((p) => p.name)).size).toBe(7)
    expect(new Set(DEWDROP_PALETTES.map((p) => p.glyph)).size).toBe(7)
    expect(DEWDROP_FORMATIONS).toHaveLength(6)
  })

  it('maintains symmetric offset hex neighbors across both rowParity 0 and 1', () => {
    for (const par of [0, 1]) {
      for (let r = 0; r < MAX_ROWS; r++) {
        const cols = colsInRow(r, par)
        expect(cols).toBe(isOddRow(r, par) ? ODD_COLS : EVEN_COLS)
        for (let c = 0; c < cols; c++) {
          const nbs = getNeighbors(r, c, par)
          expect(nbs.length).toBeGreaterThanOrEqual(2)
          expect(nbs.length).toBeLessThanOrEqual(6)
          for (const [nr, nc] of nbs) {
            const back = getNeighbors(nr, nc, par)
            expect(back.some(([br, bc]) => br === r && bc === c)).toBe(true)
          }
        }
      }
    }
  })

  it('preserves exact X coordinates of existing orbs when ceiling drops toggle rowParity', () => {
    const st = createGameState(getCampaignConfig(1))
    const beforePositions: { r: number; c: number; x: number; color: number }[] = []
    for (let r = 0; r < MAX_ROWS - 1; r++) {
      for (let c = 0; c < st.grid[r].length; c++) {
        if (st.grid[r][c] >= 0) {
          beforePositions.push({
            r,
            c,
            x: cellCenter(r, c, st.rowParity).x,
            color: st.grid[r][c],
          })
        }
      }
    }

    const dropped = applyCeilingDrop(st)
    expect(dropped).toBe(true)
    expect(st.rowParity).toBe(1)

    for (const item of beforePositions) {
      expect(st.grid[item.r + 1][item.c]).toBe(item.color)
      expect(cellCenter(item.r + 1, item.c, st.rowParity).x).toBe(item.x)
    }
  })
})

describe('Dewdrop Pop — All 100 Botanical Campaign Levels', () => {
  it('generates all 100 deterministic campaign conservatories with valid progression, zero floating orbs, and valid shooter queue', () => {
    const seeds = new Set<number>()
    const signatures = new Set<string>()

    for (let lvl = 1; lvl <= MAX_CAMPAIGN_LEVEL; lvl++) {
      const cfg = getCampaignConfig(lvl)
      const cfg2 = getCampaignConfig(lvl)
      expect(cfg).toEqual(cfg2)
      seeds.add(cfg.seed)

      const expectedColors = lvl <= 20 ? 4 : lvl <= 45 ? 5 : lvl <= 75 ? 6 : 7
      const expectedRows = lvl <= 15 ? 4 : lvl <= 40 ? 5 : lvl <= 70 ? 6 : 7
      const expectedFoul = lvl <= 25 ? 6 : lvl <= 65 ? 5 : 4
      expect(cfg.colorCount).toBe(expectedColors)
      expect(cfg.initRows).toBe(expectedRows)
      expect(cfg.foulLimit).toBe(expectedFoul)

      const st = createGameState(cfg)
      const st2 = createGameState(cfg)
      expect(boardSignature(st)).toBe(boardSignature(st2))
      signatures.add(boardSignature(st))

      expect(st.orbsLeft).toBeGreaterThanOrEqual(12)
      expect(st.orbsLeft).toBe(countBoardOrbs(st.grid))
      expect(findFloatingCells(st.grid, st.rowParity)).toHaveLength(0)
      expect(hasDangerOrb(st.grid)).toBe(false)

      const rem = getRemainingColors(st.grid)
      expect(rem.length).toBeGreaterThanOrEqual(2)
      expect(rem.length).toBeLessThanOrEqual(expectedColors)
      expect(rem).toContain(st.currentColor)
      expect(rem).toContain(st.nextColor)
    }

    expect(seeds.size).toBe(100)
    expect(signatures.size).toBe(100)
  })
})

describe('Dewdrop Pop — All 1,000 Consecutive Daily UTC Boards (Zero Modulo Aliasing)', () => {
  it('generates 1,000 consecutive deterministic Daily UTC boards with zero seed or board aliasing', () => {
    const seeds = new Set<number>()
    const signatures = new Set<string>()

    for (let d = 0; d < 1000; d++) {
      const dayKey = addUtcDays('2026-01-01', d)
      expect(getDailyNumber(dayKey)).toBe(d + 1)

      const cfg = getDailyConfig(dayKey)
      const cfgRepeat = getDailyConfig(dayKey)
      expect(cfg).toEqual(cfgRepeat)
      expect(cfg.colorCount).toBeGreaterThanOrEqual(5)
      expect(cfg.colorCount).toBeLessThanOrEqual(6)
      expect(cfg.initRows).toBeGreaterThanOrEqual(5)
      expect(cfg.initRows).toBeLessThanOrEqual(6)
      expect(cfg.foulLimit).toBe(5)

      const st = createGameState(cfg)
      expect(st.orbsLeft).toBeGreaterThanOrEqual(12)
      expect(findFloatingCells(st.grid, st.rowParity)).toHaveLength(0)
      expect(hasDangerOrb(st.grid)).toBe(false)

      const rem = getRemainingColors(st.grid)
      expect(rem).toContain(st.currentColor)
      expect(rem).toContain(st.nextColor)

      seeds.add(cfg.seed)
      signatures.add(boardSignature(st))
    }

    expect(seeds.size).toBe(1000)
    expect(signatures.size).toBe(1000)
  })
})

describe('Dewdrop Pop — Wall-Bounce Raycast, Match-3+ Pop, Avalanche Drop, Swap, Undo, Sunbeam Clear & Win/Loss', () => {
  it('clamps angles and computes accurate direct and wall-bounced snap targets', () => {
    expect(clampAngle(-Math.PI)).toBe(MIN_ANGLE)
    expect(clampAngle(0)).toBe(MAX_ANGLE)
    expect(clampAngle(Number.NaN)).toBe(-Math.PI / 2)

    const st = createGameState(getCampaignConfig(1))

    // Direct upward shot
    const direct = traceShotPath(st, -Math.PI / 2)
    expect(direct).not.toBeNull()
    expect(direct!.bounces).toBe(0)
    expect(isAnchoredEmpty(st.grid, st.rowParity, direct!.snapRow, direct!.snapCol)).toBe(true)

    // Left wall bank shot
    const leftBank = traceShotPath(st, -Math.PI + 0.35)
    expect(leftBank).not.toBeNull()
    expect(leftBank!.bounces).toBeGreaterThanOrEqual(1)
    expect(leftBank!.path.some((p) => p.x === 1)).toBe(true)
    expect(isAnchoredEmpty(st.grid, st.rowParity, leftBank!.snapRow, leftBank!.snapCol)).toBe(true)

    // Right wall bank shot
    const rightBank = traceShotPath(st, -0.35)
    expect(rightBank).not.toBeNull()
    expect(rightBank!.bounces).toBeGreaterThanOrEqual(1)
    expect(rightBank!.path.some((p) => p.x === BOARD_W_U - 1)).toBe(true)
    expect(isAnchoredEmpty(st.grid, st.rowParity, rightBank!.snapRow, rightBank!.snapCol)).toBe(true)
  })

  it('pops 3+ matching dewdrops and triggers 2x BFS floating-island avalanche drops', () => {
    const st = createGameState(getCampaignConfig(1))
    st.grid = makeEmptyGrid(0)
    // Ceiling anchor at (0, 4) and (0, 5) of color 0; hanging island below via (1, 4) -> (2, 4) & (2, 3)
    st.grid[0][4] = 0
    st.grid[0][5] = 0
    // Odd row 1: (1, 4) touches (0, 4) and (0, 5)
    st.grid[1][4] = 1
    // Even row 2: (2, 4) and (2, 3) hang from (1, 4) while leaving the right approach to (1, 5) clear
    st.grid[2][4] = 2
    st.grid[2][3] = 2
    st.orbsLeft = countBoardOrbs(st.grid)
    st.currentColor = 0
    st.nextColor = 1

    // Aim cleanly at (0, 6) adjacent to (0, 5)
    const target = cellCenter(0, 6, 0)
    const ang = Math.atan2(target.y - SHOOTER_Y, target.x - SHOOTER_X)
    const res = stateShoot(st, ang)
    expect(res.fired).toBe(true)
    if (!res.fired) return

    // Snapping color 0 adjacent to (0, 5) pops all three color-0 orbs, severing (1, 4), (2, 4), (2, 5)
    expect(res.popped).toHaveLength(3)
    expect(res.dropped).toHaveLength(3)
    expect(res.streak).toBe(1)
    expect(res.points).toBe(3 * 25 * 1 + 3 * 50 * 1)
    expect(res.won).toBe(true)
    expect(st.orbsLeft).toBe(0)
    expect(st.won).toBe(true)
  })

  it('tracks non-popping foul pips and triggers a ceiling drop when foulLimit is reached', () => {
    const st = createGameState(getCampaignConfig(1))
    st.grid = makeEmptyGrid(0)
    // Populate ceiling row with color 0 & 1 so color 2 will not match
    st.grid[0][5] = 0
    st.grid[0][6] = 1
    st.orbsLeft = 2
    st.foulCount = st.foulLimit - 1
    st.currentColor = 2
    st.nextColor = 2

    const res = stateShoot(st, -Math.PI / 2)
    expect(res.fired).toBe(true)
    if (!res.fired) return

    expect(res.popped).toHaveLength(0)
    expect(res.ceilingDropped).toBe(true)
    expect(st.foulCount).toBe(0)
    expect(st.ceilingDrops).toBe(1)
    expect(st.rowParity).toBe(1)
  })

  it('swaps current and next bubbles cleanly and supports undo', () => {
    const st = createGameState(getCampaignConfig(1))
    const initSig = boardSignature(st)
    const c0 = st.currentColor
    const n0 = st.nextColor

    expect(stateSwapOrbs(st)).toBe(true)
    expect(st.currentColor).toBe(n0)
    expect(st.nextColor).toBe(c0)

    // Swap back to initial state and fire once
    expect(stateSwapOrbs(st)).toBe(true)
    const res = stateShoot(st, -Math.PI / 2)
    expect(res.fired).toBe(true)
    expect(st.shots).toBe(1)

    const undone = stateUndo(st)
    expect(undone).toEqual({ undone: true, rescueUsed: false })
    expect(boardSignature(st)).toBe(initSig)
    expect(st.shots).toBe(0)
  })

  it('triggers outOfSpace when an orb reaches DANGER_ROW and rescues cleanly with Sunbeam Clear (monotonic rescueUsed)', () => {
    const st = createGameState(getCampaignConfig(1))
    st.grid = makeEmptyGrid(0)
    // Build a vertical vine from row 0 down to DANGER_ROW - 1
    for (let r = 0; r < DANGER_ROW; r++) {
      st.grid[r][5] = r % 2
    }
    // Add an extra orb hanging off row DANGER_ROW - 1 so Sunbeam clears 2 rows
    st.grid[DANGER_ROW - 1][4] = 2
    st.orbsLeft = countBoardOrbs(st.grid)
    st.currentColor = 3 // non-matching color
    st.nextColor = 0

    // Shoot straight up at col 5 -> snaps at DANGER_ROW
    const res = stateShoot(st, -Math.PI / 2)
    expect(res.fired).toBe(true)
    if (!res.fired) return
    expect(res.trace.snapRow).toBe(DANGER_ROW)
    expect(st.outOfSpace).toBe(true)
    expect(st.won).toBe(false)

    // Cannot shoot while outOfSpace
    expect(stateShoot(st, -Math.PI / 2)).toEqual({ fired: false, reason: 'ended' })

    // Invoke Sunbeam Clear: vaporizes lowest 2 occupied rows (rows 12 & 11)
    const rescue = stateApplyRescue(st)
    expect(rescue).not.toBeNull()
    expect(rescue!.rescued).toBe(true)
    expect(rescue!.rowsCleared).toEqual([DANGER_ROW, DANGER_ROW - 1])
    expect(st.outOfSpace).toBe(false)
    expect(st.rescueUsed).toBe(true)
    expect(st.undoStack).toHaveLength(0)

    // Pre-rescue undo is blocked and second rescue is blocked
    expect(stateUndo(st)).toBeNull()
    expect(stateApplyRescue(st)).toBeNull()

    // Post-rescue shot can be undone, while rescueUsed remains true
    const afterShot = stateShoot(st, -Math.PI / 2)
    expect(afterShot.fired).toBe(true)
    const uAfter = stateUndo(st)
    expect(uAfter).toEqual({ undone: true, rescueUsed: true })
    expect(st.rescueUsed).toBe(true)
  })

  it('finds connected color clusters accurately via BFS', () => {
    const grid = makeEmptyGrid(0)
    grid[0][3] = 4
    grid[0][4] = 4
    grid[1][3] = 4
    grid[1][4] = 1
    const cluster = findColorCluster(grid, 0, 0, 3)
    expect(cluster).toHaveLength(3)
  })

  it('computes ratings, share summaries, and runs a pause-safe accumulating timer', () => {
    const st = createGameState(getDailyConfig('2026-07-04'))
    st.shots = 10
    st.score = 1200
    st.bestStreak = 4
    st.won = true

    const rating = computeRating(st)
    expect(rating.stars).toBe(3)
    expect(rating.score).toBe(1200 + 400 + 250)

    const share = buildShareText(st, 65, rating)
    expect(share).toContain(`Dewdrop Pop · Daily #${st.dayNumber}`)
    expect(share).toContain('★★★')
    expect(share).toContain('1:05')
    expect(share).toContain('quickminigames.site/dewdrop-pop')

    // Pause-safe accumulating timer
    const tm = createRunTimer(1000)
    expect(updateRunTimer(tm, 1000, true)).toBe(0)
    expect(updateRunTimer(tm, 6000, true)).toBe(5)
    // Pause for 40 seconds while modal is open
    expect(updateRunTimer(tm, 6000, false)).toBe(5)
    expect(updateRunTimer(tm, 46000, false)).toBe(5)
    // Resume -> still 5s, then +3s -> 8s
    expect(updateRunTimer(tm, 46000, true)).toBe(5)
    expect(updateRunTimer(tm, 49000, true)).toBe(8)
    expect(formatTime(8)).toBe('0:08')
  })
})
