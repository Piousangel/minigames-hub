import { describe, expect, it } from 'vitest'
import {
  FORMATIONS,
  GARDEN_TITLES,
  MAX_CAMPAIGN_LEVEL,
  TILE_DEFS,
  buildLayoutSlots,
  buildShareText,
  computeRating,
  createGameState,
  createRunTimer,
  findOpenPairs,
  formatTime,
  getBestHint,
  getCampaignConfig,
  getDailyConfig,
  getFreeTiles,
  getUtcDayKey,
  isTileFree,
  solveBoardForward,
  stateApplyRescue,
  stateMatchPair,
  stateUndo,
  tilesMatch,
  updateRunTimer,
  type LayoutSlot,
  type MahjongTile,
} from './botanicalMahjong'

function assertNoSameLayerOverlap(slots: readonly LayoutSlot[], label: string): void {
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      if (slots[i].z === slots[j].z) {
        const overlap = Math.abs(slots[i].x - slots[j].x) < 2 && Math.abs(slots[i].y - slots[j].y) < 2
        expect(
          overlap,
          `${label}: same-layer overlap between (${slots[i].x},${slots[i].y},${slots[i].z}) and (${slots[j].x},${slots[j].y},${slots[j].z})`,
        ).toBe(false)
      }
    }
  }
}

function replaySolutionForward(
  tiles: readonly MahjongTile[],
  sol: Array<[number, number]> | null,
  label: string,
): void {
  expect(Array.isArray(sol), `${label}: forward solver returned null`).toBe(true)
  const steps = sol!
  expect(steps.length, `${label}: solution pair count`).toBe(tiles.length / 2)

  const copy = tiles.map((t) => ({ ...t, removed: false }))
  const byId = new Map(copy.map((t) => [t.id, t]))
  for (let step = 0; step < steps.length; step++) {
    const [idA, idB] = steps[step]
    const a = byId.get(idA)
    const b = byId.get(idB)
    expect(Boolean(a && b && !a.removed && !b.removed), `${label}: step ${step} valid tile ids`).toBe(true)
    expect(isTileFree(copy, a), `${label}: step ${step} tile A must be free`).toBe(true)
    expect(isTileFree(copy, b), `${label}: step ${step} tile B must be free`).toBe(true)
    expect(tilesMatch(a, b), `${label}: step ${step} tiles must match`).toBe(true)
    a!.removed = true
    b!.removed = true
  }
  expect(copy.filter((t) => !t.removed).length, `${label}: zero tiles left after forward replay`).toBe(0)
}

describe('Botanical Mahjong — formations & authentic 2.5D occlusion rules', () => {
  it('verifies all 6 formations (Campaign 72..144 & Daily 108): exact counts & zero same-layer overlaps', () => {
    const expectedCampaign: Record<string, number> = {
      seedbed: 72,
      greenhouse: 84,
      lotus: 96,
      bridge: 108,
      pagoda: 120,
      turtle: 144,
    }
    expect(FORMATIONS).toHaveLength(6)
    expect(GARDEN_TITLES).toHaveLength(7)
    expect(TILE_DEFS).toHaveLength(42)

    for (const f of FORMATIONS) {
      const campSlots = buildLayoutSlots(f.id, false)
      expect(campSlots.length).toBe(expectedCampaign[f.id])
      expect(campSlots.length).toBe(f.campaignTiles)
      assertNoSameLayerOverlap(campSlots, `Campaign ${f.id}`)

      const dailySlots = buildLayoutSlots(f.id, true)
      expect(dailySlots.length).toBe(108)
      expect(dailySlots.length).toBe(f.dailyTiles)
      assertNoSameLayerOverlap(dailySlots, `Daily ${f.id}`)
    }
  })

  it('enforces exact 2.5D half-unit occlusion: top z+1 overlap & left/right edge half-unit blocking', () => {
    const mk = (id: number, x: number, y: number, z: number): MahjongTile => ({
      id,
      x,
      y,
      z,
      ...TILE_DEFS[0],
      removed: false,
    })

    // 1. Alone -> free
    const single = mk(1, 4, 4, 0)
    expect(isTileFree([single], single)).toBe(true)

    // 2. Blocked on BOTH left (x=2, y=3 half-offset) and right (x=6, y=5 half-offset) -> blocked
    {
      const c = mk(1, 4, 4, 0)
      const l = mk(2, 2, 3, 0)
      const r = mk(3, 6, 5, 0)
      expect(isTileFree([c, l, r], c)).toBe(false)
      l.removed = true
      expect(isTileFree([c, l, r], c)).toBe(true)
    }

    // 3. Corner-touching neighbor at |dy|=2 does NOT block left edge
    {
      const c = mk(1, 4, 4, 0)
      const lAbove = mk(2, 2, 2, 0)
      const r = mk(3, 6, 4, 0)
      expect(isTileFree([c, lAbove, r], c)).toBe(true)
    }

    // 4. Top z+1 tile overlapping even a single half-unit corner (5,5,1) blocks underlying tile
    {
      const c = mk(1, 4, 4, 0)
      const top = mk(2, 5, 5, 1)
      expect(isTileFree([c, top], c)).toBe(false)
      expect(isTileFree([c, top], top)).toBe(true)
      top.removed = true
      expect(isTileFree([c, top], c)).toBe(true)
    }
  })

  it('enforces pair-matching rules: exact suits/winds/dragons + wildcard Seasons S1-S4 & Blossoms F1-F4', () => {
    const mk = (id: number, d: (typeof TILE_DEFS)[number]): MahjongTile => ({
      id,
      x: 0,
      y: 0,
      z: 0,
      ...d,
      removed: false,
    })

    const b1a = mk(1, TILE_DEFS.find((d) => d.suit === 'bamboo' && d.rank === 1)!)
    const b1b = mk(2, TILE_DEFS.find((d) => d.suit === 'bamboo' && d.rank === 1)!)
    const b2 = mk(3, TILE_DEFS.find((d) => d.suit === 'bamboo' && d.rank === 2)!)
    const s1 = mk(4, TILE_DEFS.find((d) => d.suit === 'seeds' && d.rank === 1)!)

    expect(tilesMatch(b1a, b1b)).toBe(true)
    expect(tilesMatch(b1a, b1a)).toBe(false)
    expect(tilesMatch(b1a, b2)).toBe(false)
    expect(tilesMatch(b1a, s1)).toBe(false)

    const seasons = TILE_DEFS.filter((d) => d.suit === 'season').map((d, i) => mk(10 + i, d))
    const flowers = TILE_DEFS.filter((d) => d.suit === 'flower').map((d, i) => mk(20 + i, d))
    expect(seasons).toHaveLength(4)
    expect(flowers).toHaveLength(4)

    for (let i = 0; i < 4; i++) {
      for (let j = i + 1; j < 4; j++) {
        expect(tilesMatch(seasons[i], seasons[j])).toBe(true)
        expect(tilesMatch(flowers[i], flowers[j])).toBe(true)
      }
      expect(tilesMatch(seasons[i], flowers[i])).toBe(false)
    }
  })
})

describe('Botanical Mahjong — 100 Campaign Gardens & 1,000 Daily UTC Deals (100% Solvable)', () => {
  it('verifies ALL 100 Campaign Gardens: 100% forward-solvable, deterministic, exact tile conservation, 0 modulo aliasing', () => {
    const formCounts = new Map<string, number>()
    const titleCounts = new Map<string, number>()
    const pairCombos = new Set<string>()

    for (let lvl = 1; lvl <= MAX_CAMPAIGN_LEVEL; lvl++) {
      const cfg = getCampaignConfig(lvl)
      formCounts.set(cfg.formationId, (formCounts.get(cfg.formationId) || 0) + 1)
      titleCounts.set(cfg.title, (titleCounts.get(cfg.title) || 0) + 1)
      pairCombos.add(`${cfg.formationId}|${cfg.title}`)

      const st = createGameState(cfg)
      expect(st.tiles.length).toBe(cfg.tileCount)
      expect(st.totalTiles).toBe(cfg.tileCount)
      expect(st.tilesLeft).toBe(cfg.tileCount)
      expect(findOpenPairs(st.tiles).length).toBeGreaterThanOrEqual(3)

      // Exact pair conservation: every matchKey appears an even number of times
      const keyCounts = new Map<string, number>()
      for (const t of st.tiles) keyCounts.set(t.matchKey, (keyCounts.get(t.matchKey) || 0) + 1)
      for (const [k, cnt] of keyCounts) {
        expect(cnt % 2, `Campaign L${lvl} matchKey ${k} must be even`).toBe(0)
      }

      const sol = solveBoardForward(st.tiles, 64)
      replaySolutionForward(st.tiles, sol, `Campaign L${lvl} (${cfg.formationId})`)
    }

    expect(formCounts.size).toBe(6)
    for (const v of formCounts.values()) {
      expect(v).toBeGreaterThanOrEqual(16)
      expect(v).toBeLessThanOrEqual(17)
    }
    expect(titleCounts.size).toBe(7)
    for (const v of titleCounts.values()) {
      expect(v).toBeGreaterThanOrEqual(14)
      expect(v).toBeLessThanOrEqual(15)
    }
    expect(pairCombos.size).toBe(42)

    // Determinism spot checks
    for (const lvl of [1, 6, 42, 73, 100]) {
      const a = createGameState(getCampaignConfig(lvl))
      const b = createGameState(getCampaignConfig(lvl))
      const sig = (tiles: MahjongTile[]) => tiles.map((u) => `${u.x},${u.y},${u.z}:${u.defId}`).join('|')
      expect(sig(a.tiles)).toBe(sig(b.tiles))
    }
  })

  it('verifies ALL 1,000 consecutive Daily UTC 108-tile deals: 100% forward-solvable, 0 consecutive duplicates, even distribution', () => {
    const startUtc = Date.UTC(2026, 0, 1)
    const formCounts = new Map<string, number>()
    const titleCounts = new Map<string, number>()
    let prevSig = ''

    for (let i = 0; i < 1000; i++) {
      const dt = new Date(startUtc + i * 86400000)
      const key = getUtcDayKey(dt)
      const cfg = getDailyConfig(key)
      expect(cfg.dayNumber).toBe(i + 1)
      expect(cfg.tileCount).toBe(108)
      formCounts.set(cfg.formationId, (formCounts.get(cfg.formationId) || 0) + 1)
      titleCounts.set(cfg.title, (titleCounts.get(cfg.title) || 0) + 1)

      const st = createGameState(cfg)
      expect(st.tiles.length).toBe(108)
      expect(findOpenPairs(st.tiles).length).toBeGreaterThanOrEqual(3)

      const sig = st.tiles.map((u) => u.defId).join(',')
      expect(sig).not.toBe(prevSig)
      prevSig = sig

      const sol = solveBoardForward(st.tiles, 64)
      replaySolutionForward(st.tiles, sol, `Daily #${i + 1} ${key} (${cfg.formationId})`)
    }

    expect(formCounts.size).toBe(6)
    for (const v of formCounts.values()) {
      expect(v).toBeGreaterThanOrEqual(166)
      expect(v).toBeLessThanOrEqual(167)
    }
    expect(titleCounts.size).toBe(7)
    for (const v of titleCounts.values()) {
      expect(v).toBeGreaterThanOrEqual(142)
      expect(v).toBeLessThanOrEqual(143)
    }
  }, 30_000)
})

describe('Botanical Mahjong — Hint, Undo, Rescue, Win/Deadlock & Pause-Safe Timer', () => {
  it('handles Hint, Undo, Shuffle & Reveal (deadlock + vertical tower), monotonic rescueUsed, and full win flow', () => {
    const st = createGameState(getCampaignConfig(1))

    // No-op match (blocked tile) must not push to undoStack
    const free = getFreeTiles(st.tiles)
    const blocked = st.tiles.find((t) => !isTileFree(st.tiles, t))
    expect(blocked).toBeDefined()
    expect(stateMatchPair(st, free[0].id, blocked!.id).matched).toBe(false)
    expect(st.undoStack).toHaveLength(0)

    // Best Hint returns valid open pair
    const hint = getBestHint(st)
    expect(hint).not.toBeNull()
    expect(tilesMatch(hint![0], hint![1])).toBe(true)

    // Match 1 valid pair & undo
    const m1 = stateMatchPair(st, hint![0].id, hint![1].id)
    expect(m1.matched).toBe(true)
    expect(st.tilesLeft).toBe(st.totalTiles - 2)
    expect(st.pairsCleared).toBe(1)
    expect(st.streak).toBe(1)
    expect(st.undoStack).toHaveLength(1)

    const u1 = stateUndo(st)
    expect(u1?.undone).toBe(true)
    expect(st.tilesLeft).toBe(st.totalTiles)
    expect(st.pairsCleared).toBe(0)
    expect(st.score).toBe(0)
    expect(st.undoStack).toHaveLength(0)

    // Match 3 pairs, then apply once-per-board Sunbeam Shuffle & Reveal rescue
    for (let k = 0; k < 3; k++) {
      const p = findOpenPairs(st.tiles)[0]
      expect(stateMatchPair(st, p[0].id, p[1].id).matched).toBe(true)
    }
    const tilesBeforeRescue = st.tilesLeft
    const rRes = stateApplyRescue(st)
    expect(rRes?.rescued).toBe(true)
    expect(rRes?.rescueUsed).toBe(true)
    expect(st.rescueUsed).toBe(true)
    expect(st.tilesLeft).toBe(tilesBeforeRescue)
    expect(rRes!.openPairsCount).toBeGreaterThanOrEqual(1)
    expect(rRes!.revealedPair).not.toBeNull()
    expect(st.undoStack).toHaveLength(0)

    // Post-rescue board must be 100% forward-solvable
    const remActive = st.tiles.filter((t) => !t.removed)
    const solAfterRescue = solveBoardForward(remActive, 64)
    replaySolutionForward(remActive, solAfterRescue, 'Post-Rescue Board')

    // Second rescue attempt is cleanly rejected
    expect(stateApplyRescue(st)).toBeNull()

    // Immediate undo after rescue is a safe no-op
    expect(stateUndo(st)).toBeNull()
    expect(st.rescueUsed).toBe(true)

    // Match 1 pair AFTER rescue, then Undo -> must preserve rescueUsed === true
    const postRescueSnap = JSON.stringify(st.tiles.map((t) => [t.id, t.defId, t.removed]))
    const openAfterR = findOpenPairs(st.tiles)[0]
    expect(stateMatchPair(st, openAfterR[0].id, openAfterR[1].id).matched).toBe(true)
    expect(st.tilesLeft).toBe(tilesBeforeRescue - 2)
    const uAfterR = stateUndo(st)
    expect(uAfterR?.undone).toBe(true)
    expect(uAfterR?.rescueUsed).toBe(true)
    expect(st.rescueUsed).toBe(true)
    expect(st.tilesLeft).toBe(tilesBeforeRescue)
    expect(JSON.stringify(st.tiles.map((t) => [t.id, t.defId, t.removed]))).toBe(postRescueSnap)

    // Play out the full forward solution to reach won === true
    const finalSol = solveBoardForward(st.tiles.filter((t) => !t.removed), 64)!
    for (const [idA, idB] of finalSol) {
      const r = stateMatchPair(st, idA, idB)
      expect(r.matched).toBe(true)
    }
    expect(st.won).toBe(true)
    expect(st.tilesLeft).toBe(0)
    expect(stateUndo(st)).toBeNull()

    const rating = computeRating(st, 95)
    expect(rating.pureBonus).toBe(0) // rescue was used
    expect(rating.stars).toBe(2) // hintsUsed === 0 <= 3 -> 2 stars when rescueUsed
    const share = buildShareText(st, 95, rating)
    expect(share).toContain('Botanical Mahjong')
    expect(share).toContain('quickminigames.site/botanical-mahjong')

    // Pathological vertical-stack deadlock (only 2 tiles left, stacked at (4,4,0) and (4,4,1))
    const stStack = createGameState(getCampaignConfig(1))
    for (const t of stStack.tiles) t.removed = true
    stStack.tiles[0].removed = false
    stStack.tiles[0].x = 4
    stStack.tiles[0].y = 4
    stStack.tiles[0].z = 0
    stStack.tiles[1].removed = false
    stStack.tiles[1].x = 4
    stStack.tiles[1].y = 4
    stStack.tiles[1].z = 1
    const d0 = TILE_DEFS[0]
    for (const t of [stStack.tiles[0], stStack.tiles[1]]) {
      t.defId = d0.defId
      t.suit = d0.suit
      t.rank = d0.rank
      t.matchKey = d0.matchKey
    }
    stStack.tilesLeft = 2
    expect(findOpenPairs(stStack.tiles)).toHaveLength(0)
    const stackRes = stateApplyRescue(stStack)
    expect(stackRes?.rescued).toBe(true)
    expect(stackRes?.openPairsCount).toBe(1)
  })

  it('maintains pause-safe timer with 0s jump across pauses and exact time formatting', () => {
    const tm = createRunTimer(1000)
    expect(updateRunTimer(tm, 1000, true)).toBe(0)
    expect(updateRunTimer(tm, 4500, true)).toBe(3)
    expect(updateRunTimer(tm, 4500, false)).toBe(3)
    expect(updateRunTimer(tm, 14500, false)).toBe(3)
    expect(updateRunTimer(tm, 14500, true)).toBe(3)
    expect(updateRunTimer(tm, 16500, true)).toBe(5)
    expect(formatTime(0)).toBe('0:00')
    expect(formatTime(65)).toBe('1:05')
  })
})
