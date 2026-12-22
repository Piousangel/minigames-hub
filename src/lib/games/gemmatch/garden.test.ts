import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  BOARD_SIZE,
  GARDEN_GEMS,
  GM_COLORS,
  MOVES_START,
  STAR_THRESHOLDS,
  classifySynergy,
  clientPointToBoardCell,
  createGardenGame,
  createSeededRng,
  executeGardenSwap,
  findBestHintMove,
  findMatchGroups,
  formatGemScore,
  hasGardenMove,
  isSwapValid,
  nextStarTarget,
  shuffleGardenBoard,
  starProgressPct,
  starsForScore,
  type GardenGrid,
  type GardenState,
  type GemSpecial,
  type GemTile,
} from './garden'

/** Build a deterministic test grid from string rows (0..5 = gem colors, '*' = prism). */
function gridFromRows(rows: string[], specials: Record<string, GemSpecial> = {}): GardenGrid {
  let id = 1
  return rows.map((row, r) =>
    [...row].map((ch, c) => {
      const key = `${r},${c}`
      const special = specials[key] ?? (ch === '*' ? 'prism' : 'none')
      const color = special === 'prism' ? -1 : Number(ch)
      return { id: id++, color, special } satisfies GemTile
    }),
  )
}

function makeState(rows: string[], specials: Record<string, GemSpecial> = {}, movesLeft = MOVES_START): GardenState {
  const grid = gridFromRows(rows, specials)
  return {
    grid,
    score: 0,
    movesLeft,
    over: false,
    nextId: rows.length * (rows[0]?.length ?? 0) + 10,
    stats: { maxCombo: 0, specialsCreated: 0, specialsTriggered: 0, gemsCleared: 0 },
  }
}

describe('createGardenGame & invariants', () => {
  it('generates 8x8 playable boards with zero initial matches and unique tile IDs', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const g = createGardenGame(createSeededRng(seed * 97))
      expect(g.grid).toHaveLength(BOARD_SIZE)
      expect(g.movesLeft).toBe(MOVES_START)
      expect(g.score).toBe(0)
      expect(g.over).toBe(false)
      expect(findMatchGroups(g.grid)).toHaveLength(0)
      expect(hasGardenMove(g.grid)).toBe(true)

      const ids = new Set<number>()
      for (const row of g.grid) {
        expect(row).toHaveLength(BOARD_SIZE)
        for (const tile of row) {
          expect(tile).not.toBeNull()
          ids.add(tile!.id)
        }
      }
      expect(ids.size).toBe(BOARD_SIZE * BOARD_SIZE)
    }
  })

  it('contains zero Math.random or localStorage calls in pure engine source', () => {
    const src = readFileSync(fileURLToPath(new URL('./garden.ts', import.meta.url)), 'utf8')
    expect(src.includes('Math.random')).toBe(false)
    expect(src.includes('localStorage')).toBe(false)
    expect(src.includes('sessionStorage')).toBe(false)
  })
})

describe('special gem creation (4-match Line, L/T Bomb, 5-match Prism)', () => {
  it('spawns a horizontal Line Gem on a horizontal 4-match', () => {
    // Swap (0,3) and (1,3) -> row 0 becomes 0,0,0,0
    const state = makeState([
      '000123',
      '123045',
      '234501',
      '345012',
      '450123',
      '501234',
    ])
    const res = executeGardenSwap(state, { row: 0, col: 3 }, { row: 1, col: 3 }, createSeededRng(11))
    expect(res.valid).toBe(true)
    expect(res.steps[0].spawnedSpecials).toHaveLength(1)
    expect(res.steps[0].spawnedSpecials[0].tile.special).toBe('line-h')
    expect(res.steps[0].spawnedSpecials[0].tile.color).toBe(0)
    expect(res.finalState.stats.specialsCreated).toBeGreaterThanOrEqual(1)
  })

  it('spawns a Bloom Bomb on an L/T 5-gem intersection', () => {
    // Swap (0,0) and (0,1):
    // Row 0: 1 0 0 0 4 5 -> after swap (0,0) with (0,1)? Wait: let's build clean T shape:
    // Row 0: 0 0 1 0 2 3 (swap (0,2)=1 with (1,2)=0 -> row 0 has 0,0,0,0? That's 4; let's make exact T:
    // Row 0: 2 0 1 0 3 4 -> wait: (0,1)=0, (0,2)=1, (0,3)=0; col 2: (1,2)=0, (2,2)=0, (3,2)=0? No, col 2 has 1,0,0 -> swap (0,2)=1 with (1,2)=0 -> (0,2)=0 gives row0(1..3)=000 and col2(0..2) needs 0,0,0:
    // Easier: Row 0: '201034', Row 1: '340512', Row 2: '450123', Row 3: '512340' -> if (0,2) swaps with (1,2), row0 gets 0 at (0,2) -> (0,1)(0,2)(0,3), but (1,2) becomes 1 so col2 breaks!
    // Instead swap from LEFT into intersection:
    // Row 0: '100234', Row 1: '023451', Row 2: '204513', Row 3: '305124' -> swap (1,0)=0 with (1,1)=2? No:
    // Put 0 at (0,2),(0,3) [need (0,1)], and (1,1),(2,1) [need (0,1)], and swap (0,0)=0 into (0,1)!
    const state = makeState([
      '050034',
      '204512',
      '305123',
      '421345',
      '532451',
      '143512',
    ])
    // Swap (0,0)=0 with (0,1)=5 -> (0,1)=0 forms horizontal (0,1)(0,2)(0,3) AND vertical (0,1)(1,1)(2,1)!
    const res = executeGardenSwap(state, { row: 0, col: 0 }, { row: 0, col: 1 }, createSeededRng(23))
    expect(res.valid).toBe(true)
    expect(res.steps[0].spawnedSpecials).toHaveLength(1)
    expect(res.steps[0].spawnedSpecials[0].tile.special).toBe('bomb')
    expect(res.steps[0].spawnedSpecials[0].row).toBe(0)
    expect(res.steps[0].spawnedSpecials[0].col).toBe(1)
  })

  it('spawns a Prism Bloom on a straight 5-match', () => {
    // Row 0: 0 0 1 0 0 2, Row 1: 3 4 0 5 1 3 -> swap (0,2) and (1,2) -> Row 0 has five 0s!
    const state = makeState([
      '001002',
      '340513',
      '452134',
      '513245',
      '124350',
      '235401',
    ])
    const res = executeGardenSwap(state, { row: 0, col: 2 }, { row: 1, col: 2 }, createSeededRng(37))
    expect(res.valid).toBe(true)
    expect(res.steps[0].spawnedSpecials).toHaveLength(1)
    expect(res.steps[0].spawnedSpecials[0].tile.special).toBe('prism')
    expect(res.steps[0].spawnedSpecials[0].tile.color).toBe(-1)
  })
})

describe('special gem detonation & synergies', () => {
  it('line + line synergy triggers Cross Beam clearing entire row and column', () => {
    const state = makeState(
      [
        '012345',
        '123450',
        '234501',
        '345012',
        '450123',
        '501234',
      ],
      { '2,2': 'line-h', '2,3': 'line-v' },
    )
    expect(classifySynergy(state.grid[2][2], state.grid[2][3])).toBe('line-line')
    expect(isSwapValid(state.grid, { row: 2, col: 2 }, { row: 2, col: 3 })).toBe(true)
    const res = executeGardenSwap(state, { row: 2, col: 2 }, { row: 2, col: 3 }, createSeededRng(41))
    expect(res.valid).toBe(true)
    expect(res.steps[0].synergyLabel).toBe('Cross Beam!')
    // 6 cells in row 2 + 6 cells in col 3 - 1 overlap = 11 cells
    expect(res.steps[0].cleared).toHaveLength(11)
    expect(res.finalState.stats.specialsTriggered).toBeGreaterThanOrEqual(2)
  })

  it('line + bomb synergy triggers Mega Cross clearing 3 rows and 3 columns', () => {
    const state = makeState(
      [
        '012345',
        '123450',
        '234501',
        '345012',
        '450123',
        '501234',
      ],
      { '2,2': 'line-h', '2,3': 'bomb' },
    )
    const res = executeGardenSwap(state, { row: 2, col: 2 }, { row: 2, col: 3 }, createSeededRng(43))
    expect(res.valid).toBe(true)
    expect(res.steps[0].synergyLabel).toBe('Mega Cross!')
    // 3 rows * 6 + 3 cols * 6 - 9 overlap = 27 cells
    expect(res.steps[0].cleared).toHaveLength(27)
  })

  it('prism + regular gem clears every gem of the swapped color', () => {
    const state = makeState(
      [
        '012345',
        '1*0450',
        '234501',
        '345012',
        '450123',
        '501234',
      ],
    )
    // Swap prism at (1,1) with color 0 at (1,2)
    const res = executeGardenSwap(state, { row: 1, col: 1 }, { row: 1, col: 2 }, createSeededRng(53))
    expect(res.valid).toBe(true)
    expect(res.steps[0].synergyLabel).toBe('Prism Bloom!')
    // All color-0 tiles (7 tiles) + the prism itself = 8 cleared
    expect(res.steps[0].cleared).toHaveLength(8)
  })

  it('prism + prism triggers Supernova clearing the entire board', () => {
    const state = makeState([
      '012345',
      '1**450',
      '234501',
      '345012',
      '450123',
      '501234',
    ])
    const res = executeGardenSwap(state, { row: 1, col: 1 }, { row: 1, col: 2 }, createSeededRng(61))
    expect(res.valid).toBe(true)
    expect(res.steps[0].synergyLabel).toBe('Prism Supernova!')
    expect(res.steps[0].cleared).toHaveLength(36)
  })

  it('bomb + bomb triggers Grand Bloom 5x5 blast and prism + bomb detonates all matching color', () => {
    const state = makeState(
      [
        '012345',
        '123450',
        '234501',
        '345012',
        '450123',
        '501234',
      ],
      { '2,2': 'bomb', '2,3': 'bomb' },
    )
    const res = executeGardenSwap(state, { row: 2, col: 2 }, { row: 2, col: 3 }, createSeededRng(67))
    expect(res.valid).toBe(true)
    expect(res.steps[0].synergyLabel).toBe('Grand Bloom!')
    // 5x5 centered at (2,3) inside 6x6 board: rows 0..4 (5) x cols 1..5 (5) = 25 cells
    expect(res.steps[0].cleared).toHaveLength(25)

    const pbState = makeState(
      [
        '012345',
        '1*0450',
        '234501',
        '345012',
        '450123',
        '501234',
      ],
      { '1,2': 'bomb' },
    )
    const pbRes = executeGardenSwap(pbState, { row: 1, col: 1 }, { row: 1, col: 2 }, createSeededRng(73))
    expect(pbRes.valid).toBe(true)
    expect(pbRes.steps[0].synergyLabel).toBe('Prism Bloom Storm!')
    expect(pbRes.steps[0].cleared.length).toBeGreaterThan(15)
    // Exact special count: 1 prism + 7 color-0 tiles converted to bombs (no double-count of swapped bomb!)
    expect(pbRes.steps[0].specialsTriggered).toBe(8)

    const plState = makeState(
      [
        '012345',
        '1*0450',
        '234501',
        '345012',
        '450123',
        '501234',
      ],
      { '1,2': 'line-h' },
    )
    const plRes = executeGardenSwap(plState, { row: 1, col: 1 }, { row: 1, col: 2 }, createSeededRng(83))
    expect(plRes.valid).toBe(true)
    expect(plRes.steps[0].synergyLabel).toBe('Prism Line Storm!')
    // Exact special count: 1 prism + 7 color-0 tiles converted to line gems = 8 (no +1 overcount!)
    expect(plRes.steps[0].specialsTriggered).toBe(8)
  })

  it('matching an existing Line Gem inside a 3-match chain-detonates its entire row', () => {
    // Swap (0,3)=1 with (1,3)=0 -> row 0 has 0,0,0,0 (actually let's make exact 3-match at cols 0..2 with line-h at (0,0))
    const state = makeState(
      [
        '001234',
        '120345',
        '234510',
        '345120',
        '451232',
        '512343',
      ],
      { '0,0': 'line-h' },
    )
    const res = executeGardenSwap(state, { row: 0, col: 2 }, { row: 1, col: 2 }, createSeededRng(79))
    expect(res.valid).toBe(true)
    // Line-h at (0,0) detonates all 6 cells of row 0!
    expect(res.steps[0].cleared.length).toBeGreaterThanOrEqual(6)
    expect(res.steps[0].effects.some((e) => e.kind === 'beam-h' && e.row === 0)).toBe(true)
  })
})

describe('cascades, per-tile fallDistances, deadlock shuffle, and hints', () => {
  it('tracks fallDistances only for falling/spawned tiles and resolves cascades', () => {
    const state = makeState([
      '123450',
      '234501',
      '345012',
      '005123',
      '450234',
      '512345',
    ])
    // Swap (3,2)=5 with (4,2)=0 -> row 3 cols 0..2 become 0,0,0
    const res = executeGardenSwap(state, { row: 3, col: 2 }, { row: 4, col: 2 }, createSeededRng(71))
    expect(res.valid).toBe(true)
    const step0 = res.steps[0]
    // Bottom-right untouched gem (5,5) must NOT have a fall distance
    const untouchedId = state.grid[5][5]!.id
    expect(step0.fallDistances[untouchedId]).toBeUndefined()
    // Falling tiles in columns 0..2 above row 3 must have fall distance 1
    expect(step0.fallDistances[state.grid[2][0]!.id]).toBe(1)
  })

  it('detects deadlocked board and shuffles into a valid playable board', () => {
    const deadlocked = gridFromRows([
      '012012',
      '201201',
      '120120',
      '012012',
      '201201',
      '120120',
    ])
    expect(hasGardenMove(deadlocked)).toBe(false)
    expect(findBestHintMove(deadlocked)).toBeNull()
    const shuffled = shuffleGardenBoard(deadlocked, createSeededRng(99), 500)
    expect(findMatchGroups(shuffled.grid)).toHaveLength(0)
    expect(hasGardenMove(shuffled.grid)).toBe(true)
  })
})

describe('scoring, stars, pointer mapping, and palette tokens', () => {
  it('formats 5+ digit scores consistently with en-US commas and maps star milestones', () => {
    expect(STAR_THRESHOLDS).toEqual([2500, 5500, 9000])
    expect(formatGemScore(0)).toBe('0')
    expect(formatGemScore(1480)).toBe('1,480')
    expect(formatGemScore(12345)).toBe('12,345')
    expect(starsForScore(0)).toBe(0)
    expect(starsForScore(2499)).toBe(0)
    expect(starsForScore(STAR_THRESHOLDS[0])).toBe(1)
    expect(starsForScore(STAR_THRESHOLDS[1])).toBe(2)
    expect(starsForScore(STAR_THRESHOLDS[2])).toBe(3)
    expect(starProgressPct(STAR_THRESHOLDS[2])).toBe(100)
    expect(nextStarTarget(1000)).toEqual({ stars: 1, target: 2500, remaining: 1500 })
    expect(nextStarTarget(3000)).toEqual({ stars: 2, target: 5500, remaining: 2500 })
    expect(nextStarTarget(6000)).toEqual({ stars: 3, target: 9000, remaining: 3000 })
    expect(nextStarTarget(9500)).toBeNull()
  })

  it('maps client pointer coordinates onto 8x8 cells accurately', () => {
    const rect = { left: 100, top: 200, width: 320, height: 320 }
    expect(clientPointToBoardCell(105, 205, rect)).toEqual({ row: 0, col: 0 })
    expect(clientPointToBoardCell(419, 519, rect)).toEqual({ row: 7, col: 7 })
    expect(clientPointToBoardCell(99, 205, rect)).toBeNull()
  })

  it('defines 6 unique gem shapes and verified palette tokens', () => {
    expect(GARDEN_GEMS).toHaveLength(6)
    expect(new Set(GARDEN_GEMS.map((g) => g.shape)).size).toBe(6)
    expect(new Set(GARDEN_GEMS.map((g) => g.body)).size).toBe(6)
    expect(GM_COLORS.paper).toBe('#fffaf0')
  })
})
