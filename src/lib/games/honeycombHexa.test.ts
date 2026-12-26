import { describe, expect, it } from 'vitest'
import {
  CLEAR_THRESHOLD,
  HONEYCOMB_PALETTES,
  MAX_CAMPAIGN_LEVEL,
  buildHexBoardTopology,
  buildShareText,
  computeRating,
  countOpenEmptyCells,
  createGameState,
  createRunTimer,
  findBestPlacementHint,
  findRescueTargetCell,
  formatTime,
  getCampaignConfig,
  getDailyConfig,
  getDailyNumber,
  getUtcDayKey,
  resolveCascades,
  stateApplyRescue,
  statePlaceTrayStack,
  stateUndo,
  topColor,
  topRunLen,
  totalBoardColorRuns,
  updateRunTimer,
  type HexBoardShape,
} from './honeycombHexa'

function addUtcDays(startIso: string, days: number): string {
  const [y, m, d] = startIso.split('-').map(Number)
  return getUtcDayKey(new Date(Date.UTC(y, m - 1, d + days)))
}

function boardSignature(st: ReturnType<typeof createGameState>): string {
  const locks = st.cells.map((c) => c.locked).join('')
  const stacks = st.cells.map((c) => c.stack.join(',')).join('|')
  const tray = st.tray.map((t) => (t ? t.join(',') : '-')).join('/')
  return `${st.config.shape}:${st.config.colorCount}:${st.config.goalTiles}:${locks}:${stacks}:${tray}`
}

describe('Honeycomb Hexa — Board Topology & Axial Symmetry', () => {
  it.each([
    [19, 19],
    [29, 29],
    [31, 31],
    [37, 37],
  ] as [HexBoardShape, number][])(
    'builds exact %i-cell axial hex topology with symmetric neighbor links and painter order',
    (shape, expected) => {
      const topo = buildHexBoardTopology(shape)
      expect(topo).toHaveLength(expected)

      // Neighbor symmetry and bounds
      for (const cell of topo) {
        expect(cell.neighbors.length).toBeGreaterThanOrEqual(2)
        expect(cell.neighbors.length).toBeLessThanOrEqual(6)
        for (const nbId of cell.neighbors) {
          expect(topo[nbId].neighbors).toContain(cell.id)
        }
      }

      // Deterministic back-to-front screen-Y painter ordering
      for (let i = 1; i < topo.length; i++) {
        const prevY = topo[i - 1].r + topo[i - 1].q * 0.5
        const curY = topo[i].r + topo[i].q * 0.5
        expect(curY).toBeGreaterThanOrEqual(prevY - 1e-6)
      }
    },
  )

  it('defines 7 distinct colorblind-safe botanical palettes with unique emblems', () => {
    expect(HONEYCOMB_PALETTES).toHaveLength(7)
    const glyphs = new Set(HONEYCOMB_PALETTES.map((p) => p.glyph))
    const names = new Set(HONEYCOMB_PALETTES.map((p) => p.name))
    expect(glyphs.size).toBe(7)
    expect(names.size).toBe(7)
  })
})

describe('Honeycomb Hexa — All 100 Botanical Campaign Levels', () => {
  it('generates all 100 deterministic campaign levels with 19 -> 29 -> 31 -> 37 progression and valid opening states', () => {
    const seeds = new Set<number>()
    const signatures = new Set<string>()

    for (let lvl = 1; lvl <= MAX_CAMPAIGN_LEVEL; lvl++) {
      const cfg = getCampaignConfig(lvl)
      const cfg2 = getCampaignConfig(lvl)
      expect(cfg).toEqual(cfg2)
      seeds.add(cfg.seed)

      // Exact board cell progression
      const expectedShape: HexBoardShape =
        lvl >= 76 ? 37 : lvl >= 56 ? 31 : lvl >= 31 ? 29 : 19
      expect(cfg.shape).toBe(expectedShape)

      // Exact color progression
      const expectedColors = lvl >= 81 ? 7 : lvl >= 51 ? 6 : lvl >= 16 ? 5 : 4
      expect(cfg.colorCount).toBe(expectedColors)

      const st = createGameState(cfg)
      const st2 = createGameState(cfg)
      expect(boardSignature(st)).toBe(boardSignature(st2))
      signatures.add(boardSignature(st))

      expect(st.cells).toHaveLength(expectedShape)
      expect(st.tray.every((t) => Array.isArray(t) && t.length >= 3 && t.length <= 6)).toBe(true)

      // Calm opening guarantee: zero adjacent starter stacks share a top color
      for (const cell of st.cells) {
        if (cell.locked > 0 || cell.stack.length === 0) continue
        const tc = topColor(cell.stack)
        expect(tc).toBeGreaterThanOrEqual(0)
        expect(tc).toBeLessThan(cfg.colorCount)
        for (const nbId of cell.neighbors) {
          const nb = st.cells[nbId]
          if (nb.locked === 0 && nb.stack.length > 0) {
            expect(topColor(nb.stack)).not.toBe(tc)
          }
        }
      }

      // Frost cells are strictly placed on outer ring (dist >= 2) and never lock center
      const lockedCells = st.cells.filter((c) => c.locked > 0)
      expect(lockedCells.length).toBe(cfg.frostCount)
      for (const lc of lockedCells) {
        expect(lc.dist).toBeGreaterThanOrEqual(2)
        expect(lc.stack).toHaveLength(0)
      }

      // Plenty of open space to play immediately
      expect(countOpenEmptyCells(st)).toBeGreaterThanOrEqual(10)

      // Fair tray guarantee: slot 0 top color matches an active starter stack top color
      const boardTopColors = new Set(
        st.cells.filter((c) => c.locked === 0 && c.stack.length > 0).map((c) => topColor(c.stack)),
      )
      expect(boardTopColors.has(topColor(st.tray[0]!))).toBe(true)
    }

    expect(seeds.size).toBe(100)
    expect(signatures.size).toBe(100)
  })
})

describe('Honeycomb Hexa — All 1,000 Consecutive Daily UTC Boards (Zero Modulo Aliasing)', () => {
  it('generates 1,000 consecutive deterministic Daily UTC boards with zero seed or board aliasing', () => {
    const seeds = new Set<number>()
    const signatures = new Set<string>()

    for (let d = 0; d < 1000; d++) {
      const dayKey = addUtcDays('2026-01-01', d)
      expect(getDailyNumber(dayKey)).toBe(d + 1)

      const cfg = getDailyConfig(dayKey)
      const cfgRepeat = getDailyConfig(dayKey)
      expect(cfg).toEqual(cfgRepeat)
      expect(cfg.shape).toBe(19)
      expect(cfg.colorCount).toBeGreaterThanOrEqual(5)
      expect(cfg.colorCount).toBeLessThanOrEqual(6)
      expect(cfg.frostCount).toBe(2)

      const st = createGameState(cfg)
      const sig = boardSignature(st)
      expect(st.cells).toHaveLength(19)
      expect(countOpenEmptyCells(st)).toBe(13) // 19 - 2 frost - 4 starter stacks
      expect(st.tray.every((t) => Array.isArray(t) && t.length >= 3)).toBe(true)

      seeds.add(cfg.seed)
      signatures.add(sig)
    }

    // 100% unique seeds and starting board+tray signatures across 1,000 consecutive UTC days
    expect(seeds.size).toBe(1000)
    expect(signatures.size).toBe(1000)
  })
})

describe('Honeycomb Hexa — Cascade Merge, >=10 Bloom Clear, Frost Shatter, Undo, Hint, Rescue & Win/Fail', () => {
  it('merges adjacent same-color top runs, clears >= 10 matching tiles, shatters adjacent frost, and awards combo score', () => {
    const st = createGameState(getCampaignConfig(25)) // 19 hexes, 1 frost hex
    // Reset all stacks cleanly for deterministic test
    for (const c of st.cells) {
      c.stack = []
      c.locked = 0
    }
    const center = st.cells.find((c) => c.q === 0 && c.r === 0)!
    const nb1 = st.cells[center.neighbors[0]]
    const nb2 = st.cells[center.neighbors[1]]
    const frostNb = st.cells[center.neighbors[2]]

    nb1.stack = [0, 0, 0, 0, 0, 0] // 6 Honey tiles
    frostNb.locked = 1
    st.tray = [[0, 0, 0, 0], [1, 1, 1], [2, 2, 2]] // slot 0 adds 4 Honey tiles -> total 10!

    const res = statePlaceTrayStack(st, 0, center.id)
    expect(res.placed).toBe(true)
    if (!res.placed) return

    expect(res.cleared).toBe(CLEAR_THRESHOLD)
    expect(res.points).toBe(100)
    expect(res.maxCombo).toBe(1)
    expect(st.clearedTiles).toBe(10)
    expect(st.score).toBe(100)
    expect(res.trace.some((e) => e.type === 'transfer')).toBe(true)
    const clearEv = res.trace.find((e) => e.type === 'clear')
    expect(clearEv).toBeDefined()
    if (clearEv && clearEv.type === 'clear') {
      // Clear happens on nb1 (larger initial run 6 > 4) or center; ensure frost adjacent to clearing cell unlocks
      if (nb1.neighbors.includes(frostNb.id)) {
        expect(frostNb.locked).toBe(0)
      }
    }

    // Explicitly verify frost adjacent to center shatters when center clears
    nb2.stack = [1, 1, 1, 1, 1, 1, 1]
    frostNb.locked = 1
    st.cells[center.id].stack = [1, 1, 1, 1, 1, 1, 1, 1] // 8 > 7 so center is destination
    const cas = resolveCascades(st, center.id)
    expect(cas.cleared).toBe(15)
    expect(frostNb.locked).toBe(0)
    expect(totalBoardColorRuns(st.cells)).toBe(0)
  })

  it('supports multi-step chain cascades with increasing combo multipliers', () => {
    const st = createGameState(getCampaignConfig(1))
    for (const c of st.cells) {
      c.stack = []
      c.locked = 0
    }
    const center = st.cells.find((c) => c.q === 0 && c.r === 0)!
    const nb1 = st.cells[center.neighbors[0]]
    const nb2 = st.cells[center.neighbors[1]]

    // Center holds [2,2,2,2,2,2, 0,0,0,0,0,0], nb1 holds 5 of color 0, nb2 holds 5 of color 2
    // Placing color 0 triggers 11x color-0 clear on center (combo 1), exposing color 2 which then merges with nb2 for 11x color-2 clear (combo 2)!
    center.stack = [2, 2, 2, 2, 2, 2, 0, 0, 0, 0, 0, 0]
    nb2.stack = [2, 2, 2, 2, 2]
    st.tray = [[0, 0, 0, 0, 0], [1, 1, 1], [3, 3, 3]]

    const res = statePlaceTrayStack(st, 0, nb1.id)
    expect(res.placed).toBe(true)
    if (!res.placed) return

    expect(res.maxCombo).toBe(2)
    expect(res.cleared).toBe(22)
    expect(res.points).toBe(11 * 10 * 1 + 11 * 10 * 2)
    expect(st.bestCombo).toBe(2)
  })

  it('refills the 3-stack tray automatically after all 3 slots are placed', () => {
    const st = createGameState(getCampaignConfig(1))
    const empties = st.cells.filter((c) => c.locked === 0 && c.stack.length === 0).map((c) => c.id)

    const r0 = statePlaceTrayStack(st, 0, empties[0])
    expect(r0.placed && !r0.refilled).toBe(true)
    const r1 = statePlaceTrayStack(st, 1, empties[1])
    expect(r1.placed && !r1.refilled).toBe(true)
    const r2 = statePlaceTrayStack(st, 2, empties[2])
    expect(r2.placed && r2.refilled).toBe(true)
    expect(st.tray.every((t) => Array.isArray(t) && t.length >= 3)).toBe(true)
    expect(st.traySeq).toBe(2)
  })

  it('supports Undo cleanly and enforces strict Undo-after-Rescue safety', () => {
    const st = createGameState(getCampaignConfig(1))
    const initialSig = boardSignature(st)
    const emptyId = st.cells.findIndex((c) => c.locked === 0 && c.stack.length === 0)

    const p = statePlaceTrayStack(st, 0, emptyId)
    expect(p.placed).toBe(true)
    expect(st.moves).toBe(1)

    const u = stateUndo(st)
    expect(u).toEqual({ undone: true, rescueUsed: false })
    expect(boardSignature(st)).toBe(initialSig)
    expect(st.moves).toBe(0)

    // Place again, then apply Honey Clear rescue
    statePlaceTrayStack(st, 0, emptyId)
    const target = findRescueTargetCell(st)
    expect(target).toBeGreaterThanOrEqual(0)

    const rescue = stateApplyRescue(st)
    expect(rescue?.rescued).toBe(true)
    expect(st.rescueUsed).toBe(true)
    expect(st.undoStack).toHaveLength(0)

    // Cannot undo pre-rescue move or revert rescueUsed
    expect(stateUndo(st)).toBeNull()
    // Cannot use rescue a second time
    expect(stateApplyRescue(st)).toBeNull()

    // Post-rescue move CAN be undone, while rescueUsed remains true
    const emptyAfter = st.cells.findIndex((c) => c.locked === 0 && c.stack.length === 0)
    statePlaceTrayStack(st, 1, emptyAfter)
    const uAfter = stateUndo(st)
    expect(uAfter).toEqual({ undone: true, rescueUsed: true })
    expect(st.rescueUsed).toBe(true)
  })

  it('computes pure side-effect-free tactical hints preferring immediate bursts and matches', () => {
    const st = createGameState(getCampaignConfig(1))
    for (const c of st.cells) {
      c.stack = []
      c.locked = 0
    }
    const center = st.cells.find((c) => c.q === 0 && c.r === 0)!
    center.stack = [0, 0, 0, 0, 0, 0, 0] // 7 Honey tiles
    st.tray = [[1, 1, 1], [0, 0, 0, 0], [2, 2, 2]] // slot 1 triggers 11-tile burst next to center!

    const beforeSig = boardSignature(st)
    const hint = findBestPlacementHint(st)
    expect(boardSignature(st)).toBe(beforeSig) // strictly side-effect free!
    expect(hint).not.toBeNull()
    expect(hint!.slotIdx).toBe(1)
    expect(center.neighbors).toContain(hint!.cellIdx)
    expect(hint!.expectedCleared).toBe(11)
    expect(hint!.expectedCombo).toBe(1)
  })

  it('detects win condition, out-of-space game over, stars, and share text cleanly', () => {
    const st = createGameState(getDailyConfig('2026-12-27'))
    // Proper 3-coloring of axial hex grid ensures zero adjacent same-color stacks
    for (const c of st.cells) {
      if (c.locked === 0) {
        const col = (((c.q - c.r) % 3) + 3) % 3
        c.stack = [col, col]
      }
    }
    // Leave 1 open cell empty and place a distinct color (4) that matches zero neighbors
    const lastEmpty = st.cells.find((c) => c.locked === 0)!
    lastEmpty.stack = []
    st.tray = [[4, 4, 4], [1, 1, 1], [2, 2, 2]]

    const failRes = statePlaceTrayStack(st, 0, lastEmpty.id)
    expect(failRes.placed).toBe(true)
    if (failRes.placed) {
      expect(failRes.outOfSpace).toBe(true)
      expect(failRes.won).toBe(false)
    }

    // Honey Clear rescues out-of-space state
    const rescue = stateApplyRescue(st)
    expect(rescue?.rescued).toBe(true)
    expect(st.outOfSpace).toBe(false)

    // Trigger win condition cleanly
    st.clearedTiles = st.goalTiles - 5
    const winCell = st.cells.find((c) => c.locked === 0 && c.stack.length === 0)!
    const nb = st.cells[winCell.neighbors.find((n) => st.cells[n].locked === 0)!]
    nb.stack = [0, 0, 0, 0, 0, 0]
    st.tray = [[0, 0, 0, 0], [1, 1, 1], [2, 2, 2]]
    const winRes = statePlaceTrayStack(st, 0, winCell.id)
    expect(winRes.placed && winRes.won).toBe(true)
    expect(topRunLen([0, 0, 0])).toBe(3)

    const rating = computeRating(st, 42)
    expect(rating.stars).toBeGreaterThanOrEqual(1)
    expect(rating.stars).toBeLessThanOrEqual(3)
    const share = buildShareText(st, 42, rating)
    expect(share).toContain(`Daily #${st.dayNumber}`)
    expect(share).toContain('quickminigames.site/honeycomb-hexa')
  })

  it('tracks pause-safe accumulating run timer without wall-clock jumps across modal pauses', () => {
    const tm = createRunTimer(1000)
    expect(updateRunTimer(tm, 1000, true)).toBe(0)
    expect(updateRunTimer(tm, 6000, true)).toBe(5)
    // Open Info modal -> pause at t=6000ms
    expect(updateRunTimer(tm, 6000, false)).toBe(5)
    // User spends 45 seconds reading rules modal -> still 5s!
    expect(updateRunTimer(tm, 51000, false)).toBe(5)
    // Close Info modal -> resume at t=51000ms
    expect(updateRunTimer(tm, 51000, true)).toBe(5)
    // 4 seconds later -> 9s (never jumps by 45s!)
    expect(updateRunTimer(tm, 55000, true)).toBe(9)
    expect(formatTime(65)).toBe('1:05')
  })
})
