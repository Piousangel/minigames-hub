import { describe, expect, it } from 'vitest'
import {
  ARCH_NAMES,
  DAILY_EPOCH_UTC,
  DOCK_CAP,
  MAX_CAMPAIGN_LEVEL,
  MAX_STREAK,
  OCCLUDE_RATIO,
  SHELF_CAP,
  STREAK_WINDOW_MS,
  SYMBOLS,
  TRIPLE_BASE_POINTS,
  buildShareText,
  clamp,
  computeStars,
  countRemaining,
  createPuzzleState,
  findDockTriple,
  formatTime,
  generateCampaignLevel,
  generateDailyPuzzle,
  getCampaignConfig,
  getDailyNumber,
  getFreeTiles,
  getUtcDayKey,
  insertIntoDockGrouped,
  isTileFree,
  isTileOccluded,
  solveBoard,
  starString,
  statePickTile,
  stateRestart,
  stateShuffleBoard,
  stateTrayRescue,
  stateUndo,
  utcDayKeyAtOffset,
  verifySolutionReplay,
  type PetalTile,
} from './petalStack'
import { computePetalLayout, getTileRect, hitTestPetalTile, roundRectPath } from './petalStackCanvas'

describe('petalStack pure deterministic engine', () => {
  it('defines 12 colorblind-safe distinct botanical emblems with unique IDs, names, colors, and motifs', () => {
    expect(SYMBOLS).toHaveLength(12)
    expect(new Set(SYMBOLS.map((s) => s.id)).size).toBe(12)
    expect(new Set(SYMBOLS.map((s) => s.name)).size).toBe(12)
    expect(new Set(SYMBOLS.map((s) => s.color)).size).toBe(12)
    expect(new Set(SYMBOLS.map((s) => s.motif)).size).toBe(12)
    expect(ARCH_NAMES).toHaveLength(5)
  })

  it('enforces exact 0.92-ratio layered occlusion math across z-levels', () => {
    const tiles: PetalTile[] = [
      { id: 0, sym: 0, gx: 0, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 1, sym: 1, gx: 0.5, gy: 0.5, z: 1, loc: 'board', shelfSlot: -1 }, // overlaps id 0 (< 0.92 in both axes)
      { id: 2, sym: 2, gx: 1.0, gy: 0, z: 1, loc: 'board', shelfSlot: -1 }, // dx=1.0 >= 0.92 -> does NOT occlude id 0
      { id: 3, sym: 3, gx: 0, gy: 0, z: 0, loc: 'shelf', shelfSlot: 0 }, // shelf tile always free
    ]

    expect(isTileOccluded(tiles[0], tiles)).toBe(true)
    expect(isTileFree(tiles[0], tiles)).toBe(false)
    expect(isTileOccluded(tiles[1], tiles)).toBe(false)
    expect(isTileFree(tiles[1], tiles)).toBe(true)
    expect(isTileFree(tiles[2], tiles)).toBe(true)
    expect(isTileFree(tiles[3], tiles)).toBe(true)

    // Removing the upper blocker unblocks tile 0 immediately
    tiles[1].loc = 'dock'
    expect(isTileOccluded(tiles[0], tiles)).toBe(false)
    expect(isTileFree(tiles[0], tiles)).toBe(true)
    expect(OCCLUDE_RATIO).toBe(0.92)
  })

  it('auto-inserts matching symbols together in the 7-slot dock and triple-clears with streak bonus', () => {
    const tiles: PetalTile[] = [
      { id: 0, sym: 0, gx: 0, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 1, sym: 1, gx: 1, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 2, sym: 0, gx: 2, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 3, sym: 0, gx: 3, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 4, sym: 1, gx: 4, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 5, sym: 1, gx: 5, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
    ]
    const puzzle = {
      mode: 'campaign' as const,
      seedStr: 'unit-dock',
      level: 1,
      dayKey: '',
      dayNumber: 0,
      tileCount: 6,
      layers: 1,
      numSymbols: 2,
      archName: 'Pagoda' as const,
      parSec: 30,
      attempt: 0,
      verifiedSolution: [0, 1, 2, 3, 4, 5],
      tiles,
    }
    const st = createPuzzleState(puzzle)

    // Pick sym 0, then sym 1, then sym 0 -> dock should group [0, 2, 1]
    statePickTile(st, 0, 1000)
    statePickTile(st, 1, 1500)
    const r2 = statePickTile(st, 2, 2000)!
    expect(r2.blocked).toBe(false)
    if (!r2.blocked) {
      expect(r2.insertAt).toBe(1) // inserted right next to tile 0
    }
    expect(st.dock).toEqual([0, 2, 1])

    // 3rd sym 0 completes triple #1 -> streak x1 (+30), leaving only [1] in dock
    const r3 = statePickTile(st, 3, 2500)!
    expect(r3.blocked).toBe(false)
    if (!r3.blocked) {
      expect(r3.triple?.sym).toBe(0)
      expect(r3.clearedIds).toEqual([0, 2, 3])
      expect(r3.pointsEarned).toBe(TRIPLE_BASE_POINTS)
      expect(r3.streak).toBe(1)
    }
    expect(st.dock).toEqual([1])
    expect(st.score).toBe(30)

    // Complete sym 1 within STREAK_WINDOW_MS -> streak x2 (+60) and win!
    statePickTile(st, 4, 3000)
    const r5 = statePickTile(st, 5, 2500 + STREAK_WINDOW_MS - 100)!
    expect(r5.blocked).toBe(false)
    if (!r5.blocked) {
      expect(r5.streak).toBe(2)
      expect(r5.pointsEarned).toBe(TRIPLE_BASE_POINTS * 2)
      expect(r5.solved).toBe(true)
      expect(r5.failed).toBe(false)
    }
    expect(st.score).toBe(90)
    expect(st.maxStreak).toBe(2)
    expect(countRemaining(st)).toBe(0)
    expect(MAX_STREAK).toBe(5)
  })

  it('detects 7th-slot triple save vs exact 7/7 dock-full loss cleanly', () => {
    // 9 tiles: 3 of sym 0, 3 of sym 1, 3 of sym 2
    const tiles: PetalTile[] = [
      { id: 0, sym: 0, gx: 0, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 1, sym: 0, gx: 1, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 2, sym: 1, gx: 2, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 3, sym: 1, gx: 3, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 4, sym: 2, gx: 4, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 5, sym: 2, gx: 5, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 6, sym: 0, gx: 6, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 7, sym: 1, gx: 7, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 8, sym: 2, gx: 8, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
    ]
    const puzzle = {
      mode: 'campaign' as const,
      seedStr: 'unit-7th-save',
      level: 1,
      dayKey: '',
      dayNumber: 0,
      tileCount: 9,
      layers: 1,
      numSymbols: 3,
      archName: 'Lotus' as const,
      parSec: 30,
      attempt: 0,
      verifiedSolution: [0, 1, 6, 2, 3, 7, 4, 5, 8],
      tiles,
    }

    // 7th tile completes a triple -> must NOT fail!
    const stSave = createPuzzleState(puzzle)
    for (const id of [0, 1, 2, 3, 4, 5]) statePickTile(stSave, id, 1000)
    expect(stSave.dock).toHaveLength(6)
    const rSave = statePickTile(stSave, 6, 1500)!
    expect(rSave.blocked).toBe(false)
    expect(stSave.failed).toBe(false)
    expect(stSave.dock).toHaveLength(4)

    // Now construct a 7/7 non-triple dock -> exact failed === true
    const tilesFail: PetalTile[] = [
      { id: 0, sym: 0, gx: 0, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 1, sym: 0, gx: 1, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 2, sym: 1, gx: 2, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 3, sym: 1, gx: 3, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 4, sym: 2, gx: 4, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 5, sym: 2, gx: 5, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 6, sym: 3, gx: 6, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 7, sym: 3, gx: 7, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
      { id: 8, sym: 3, gx: 8, gy: 0, z: 0, loc: 'board', shelfSlot: -1 },
    ]
    const stFail = createPuzzleState({ ...puzzle, tiles: tilesFail })
    for (const id of [0, 1, 2, 3, 4, 5, 6]) statePickTile(stFail, id, 1000)
    expect(stFail.dock).toHaveLength(DOCK_CAP)
    expect(stFail.failed).toBe(true)

    // Undo recovers cleanly from dock-full failure
    const u = stateUndo(stFail)
    expect(u).not.toBeNull()
    expect(stFail.failed).toBe(false)
    expect(stFail.dock).toHaveLength(DOCK_CAP - 1)
  })

  it('preserves 1x Tray Rescue, Holding Shelf tiles, and 1x Shuffle entitlements cleanly across Undo', () => {
    const puzzle = generateCampaignLevel(1)
    const st = createPuzzleState(puzzle)

    // Pick 4 free tiles without clearing a triple (pick distinct symbols where possible)
    const picked: number[] = []
    while (st.dock.length < 4) {
      const free = getFreeTiles(st.tiles)
      const cand =
        free.find((t) => st.dock.filter((id) => st.tiles[id].sym === t.sym).length < 2) ?? free[0]
      statePickTile(st, cand.id, 1000 + picked.length * 100)
      picked.push(cand.id)
    }

    // Activate 1x Tray Rescue -> moves first 3 dock tiles to Holding Shelf, 1 tile remains in dock
    const rescue = stateTrayRescue(st)
    expect(rescue).not.toBeNull()
    expect(rescue!.ejectedIds).toHaveLength(SHELF_CAP)
    expect(st.rescueUsed).toBe(true)
    expect(st.dock).toHaveLength(1)
    expect(st.shelf.filter((id) => id !== null)).toHaveLength(SHELF_CAP)

    // Second Rescue attempt is rejected
    expect(stateTrayRescue(st)).toBeNull()

    // Pick one rescued tile from shelf slot 0 into dock, then Undo it -> must return to shelf slot 0!
    const shelfTile0 = st.shelf[0]!
    const resShelfPick = statePickTile(st, shelfTile0, 3000)
    expect(resShelfPick && !resShelfPick.blocked).toBe(true)
    if (resShelfPick && !resShelfPick.blocked && !resShelfPick.triple) {
      expect(st.shelf[0]).toBeNull()
      const u1 = stateUndo(st)
      expect(u1).toEqual({ tileId: shelfTile0, restoredLoc: 'shelf', restoredShelfSlot: 0 })
      expect(st.shelf[0]).toBe(shelfTile0)
      expect(st.rescueUsed).toBe(true)
    }

    // Now use 1x Shuffle, then Undo the remaining pre-rescue dock tile -> rescueUsed & shuffleUsed stay true, shelf intact!
    expect(stateShuffleBoard(st)).toBe(true)
    expect(st.shuffleUsed).toBe(true)
    expect(stateShuffleBoard(st)).toBe(false)

    // Drain undoStack completely: must NEVER pull any rescued tile off the Holding Shelf!
    while (stateUndo(st) !== null) {
      // keep undoing remaining non-rescued dock tiles
    }
    expect(st.rescueUsed).toBe(true)
    expect(st.shuffleUsed).toBe(true)
    for (let s = 0; s < SHELF_CAP; s++) {
      expect(st.shelf[s]).toBe(rescue!.ejectedIds[s])
      expect(st.tiles[rescue!.ejectedIds[s]].loc).toBe('shelf')
    }

    // Restart cleanly restores original board and resets 1x Rescue & 1x Shuffle entitlements
    stateRestart(st)
    expect(st.rescueUsed).toBe(false)
    expect(st.shuffleUsed).toBe(false)
    expect(st.dock).toHaveLength(0)
    expect(st.shelf).toEqual([null, null, null])
    expect(countRemaining(st)).toBe(puzzle.tileCount)
  })

  it('is 100% deterministic and handles invalid/NaN/OOB inputs without throwing', () => {
    const c1 = generateCampaignLevel(42)
    const c2 = generateCampaignLevel(42)
    expect(c1.tiles).toEqual(c2.tiles)
    expect(c1.verifiedSolution).toEqual(c2.verifiedSolution)

    const d1 = generateDailyPuzzle('2027-01-06')
    const d2 = generateDailyPuzzle('2027-01-06')
    expect(d1.tiles).toEqual(d2.tiles)
    expect(d1.verifiedSolution).toEqual(d2.verifiedSolution)
    expect(d1.dayNumber).toBe(getDailyNumber('2027-01-06'))

    const st = createPuzzleState(c1)
    expect(statePickTile(st, -1)).toBeNull()
    expect(statePickTile(st, 9999)).toBeNull()
    expect(statePickTile(st, Number.NaN)).toBeNull()
    expect(getCampaignConfig(Number.NaN).level).toBe(1)
    expect(getCampaignConfig(999).level).toBe(MAX_CAMPAIGN_LEVEL)
    expect(clamp(Number.NaN, 0, 1)).toBe(0)
    expect(formatTime(-5)).toBe('0:00')
    expect(formatTime(Number.NaN)).toBe('0:00')
    expect(computeStars(Number.NaN, 0, false, 0)).toBe(3)
    expect(starString(3)).toBe('★★★')
    expect(starString(2)).toBe('★★☆')
    expect(starString(1)).toBe('★☆☆')
    expect(findDockTriple([], st.tiles)).toBeNull()
    expect(insertIntoDockGrouped([], 0, st.tiles)).toBe(0)

    const share = buildShareText(st, 74, 3)
    expect(share).toContain('Petal Stack · Level 42')
    expect(share).toContain('quickminigames.site/petal-stack')
    expect(getUtcDayKey(new Date(DAILY_EPOCH_UTC))).toBe('2026-01-01')
  })

  it('verifies ALL 100 progressive Campaign levels are 100% solver-replay solvable with valid occlusion & triple counts', () => {
    for (let lvl = 1; lvl <= MAX_CAMPAIGN_LEVEL; lvl++) {
      const p = generateCampaignLevel(lvl)
      expect(p.level, `L${lvl} level`).toBe(lvl)
      expect(p.tileCount % 3, `L${lvl} multiple of 3`).toBe(0)
      expect(p.tiles.length, `L${lvl} tile count`).toBe(p.tileCount)

      // Every symbol count must be a multiple of 3
      const counts = new Map<number, number>()
      for (const t of p.tiles) counts.set(t.sym, (counts.get(t.sym) ?? 0) + 1)
      for (const [sym, c] of counts) {
        expect(c % 3, `L${lvl} sym ${sym} count ${c}`).toBe(0)
      }

      // Must have at least 1 free tile initially
      const initialFree = getFreeTiles(p.tiles)
      expect(initialFree.length, `L${lvl} initial free`).toBeGreaterThan(0)

      // Verified solution replays 100% legally through statePickTile with zero rescues/shuffles
      expect(verifySolutionReplay(p, p.verifiedSolution), `L${lvl} replay`).toBe(true)

      // Independent solveBoard check on sample levels (and all levels verified in generateBoard)
      if (lvl <= 20 || lvl % 10 === 0) {
        const solved = solveBoard(p.tiles, DOCK_CAP, 4000)
        if (solved) {
          expect(verifySolutionReplay(p, solved), `L${lvl} independent solveBoard replay`).toBe(true)
        }
      }
    }
  }, 30_000)

  it('verifies 1,000 consecutive Daily UTC seeds are 100% solver-replay solvable with exact triple integrity', () => {
    for (let dayOffset = 0; dayOffset < 1000; dayOffset++) {
      const dayKey = utcDayKeyAtOffset(dayOffset)
      const p = generateDailyPuzzle(dayKey)
      expect(p.mode).toBe('daily')
      expect(p.dayKey).toBe(dayKey)
      expect(p.dayNumber).toBe(dayOffset + 1)
      expect(p.tileCount % 3).toBe(0)
      expect(verifySolutionReplay(p, p.verifiedSolution), `Daily ${dayKey} replay`).toBe(true)
    }
  }, 60_000)

  it('guards canvas layout bounds across 360px phone to 520px desktop and roundRectPath safety', () => {
    const p100 = generateCampaignLevel(100) // largest 96-tile 4-layer board
    const st = createPuzzleState(p100)

    for (const [w, h] of [
      [304, 354], // 360px mobile stage
      [350, 354], // 390px mobile stage
      [500, 410], // desktop stage
    ]) {
      const L = computePetalLayout(w, h, st.tiles)
      expect(L.dockSlots).toHaveLength(DOCK_CAP)
      expect(L.shelfSlots).toHaveLength(SHELF_CAP)
      expect(L.dockX).toBeGreaterThanOrEqual(0)
      expect(L.dockX + L.dockW).toBeLessThanOrEqual(w)
      expect(L.dockY + L.dockH).toBeLessThanOrEqual(h)
      expect(L.shelfY + L.shelfH).toBeLessThan(L.dockY)

      // Topmost free tile hit-tests cleanly back to its own ID
      const topTile = [...st.tiles].sort((a, b) => b.z - a.z || b.gy - a.gy || b.gx - a.gx)[0]
      const r = getTileRect(L, topTile)
      expect(hitTestPetalTile(L, st, r.x + r.w / 2, r.y + r.h / 2)).toBe(topTile.id)
    }

    // Wave 14 roundRectPath safety against negative, zero, and NaN sizes/radii
    const fakeCtx = {
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      quadraticCurveTo: () => {},
      closePath: () => {},
    } as unknown as CanvasRenderingContext2D
    expect(roundRectPath(fakeCtx, 0, 0, -10, 20, 5)).toBe(false)
    expect(roundRectPath(fakeCtx, 0, 0, 20, 0, 5)).toBe(false)
    expect(roundRectPath(fakeCtx, Number.NaN, 0, 20, 20, 5)).toBe(false)
    expect(roundRectPath(fakeCtx, 0, 0, 20, 20, -4)).toBe(true)
    expect(roundRectPath(fakeCtx, 0, 0, 20, 20, 999)).toBe(true)
  })
})
