import { describe, expect, it } from 'vitest'
import { createGame, emptyBoard, fire, FLEET, mulberry32, placeShip, type Ship } from './engine'
import {
  BATTLESHIP_COLORS,
  buildHullMap,
  COL_LABELS,
  computeBoardStats,
  computePlacementPreview,
  contrast,
  coordKey,
  DIFFICULTIES,
  DIFFICULTY_CONFIGS,
  formatCoord,
  getBattleRoster,
  getPlacementRoster,
  hullPartForIndex,
  hullSegmentInset,
  removeShip,
  ROW_LABELS,
  stepCoord,
} from './garden'

describe('naval coordinates & keyboard stepping', () => {
  it('defines A-J columns and 1-10 rows and formats naval coordinates', () => {
    expect(COL_LABELS).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'])
    expect(ROW_LABELS).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'])
    expect(formatCoord(0, 0)).toBe('A1')
    expect(formatCoord(0, 9)).toBe('J1')
    expect(formatCoord(9, 0)).toBe('A10')
    expect(formatCoord(9, 9)).toBe('J10')
    expect(formatCoord(2, 4)).toBe('E3')
  })

  it('steps keyboard focus within 0..9 bounds and ignores non-navigation keys', () => {
    expect(stepCoord([0, 0], 'ArrowUp')).toEqual([0, 0])
    expect(stepCoord([0, 0], 'ArrowLeft')).toEqual([0, 0])
    expect(stepCoord([0, 0], 'ArrowDown')).toEqual([1, 0])
    expect(stepCoord([0, 0], 'ArrowRight')).toEqual([0, 1])
    expect(stepCoord([9, 9], 'ArrowDown')).toEqual([9, 9])
    expect(stepCoord([9, 9], 'ArrowRight')).toEqual([9, 9])
    expect(stepCoord([4, 5], 'Home')).toEqual([4, 0])
    expect(stepCoord([4, 5], 'End')).toEqual([4, 9])
    expect(stepCoord([4, 5], 'KeyR')).toBeNull()
  })
})

describe('connected hull segments & placement preview', () => {
  it('assigns bow, mid, stern parts cleanly for horizontal and vertical ships', () => {
    expect(hullPartForIndex(0, 1)).toBe('single')
    expect(hullPartForIndex(0, 2)).toBe('bow')
    expect(hullPartForIndex(1, 2)).toBe('stern')
    expect(hullPartForIndex(0, 5)).toBe('bow')
    expect(hullPartForIndex(2, 5)).toBe('mid')
    expect(hullPartForIndex(4, 5)).toBe('stern')

    let ships: Ship[] = []
    ships = placeShip(ships, FLEET[0], 0, 0, 'H')! // Carrier (0,0)..(0,4)
    ships = placeShip(ships, FLEET[4], 1, 0, 'H')! // Destroyer touching right below at (1,0)..(1,1)

    const hull = buildHullMap(ships)
    expect(hull.size).toBe(7)
    expect(hull.get(coordKey(0, 0))?.part).toBe('bow')
    expect(hull.get(coordKey(0, 2))?.part).toBe('mid')
    expect(hull.get(coordKey(0, 4))?.part).toBe('stern')
    expect(hull.get(coordKey(1, 0))?.ship.id).toBe('destroyer')
    expect(hull.get(coordKey(1, 0))?.part).toBe('bow')
    expect(hull.get(coordKey(1, 1))?.part).toBe('stern')

    // Touching ships remain separate vessels with outer margins separating their rows.
    const topMid = hullSegmentInset('mid', 'H')
    expect(topMid.bottom).toBe('2px')
    expect(topMid.top).toBe('2px')
    expect(topMid.left).toBe('0px')
    expect(topMid.right).toBe('0px')
  })

  it('computes valid, colliding, and partially off-grid placement previews', () => {
    const carrier = placeShip([], FLEET[0], 2, 2, 'H')!
    const okPreview = computePlacementPreview(carrier, [0, 0], 'H', FLEET[1])
    expect(okPreview?.ok).toBe(true)
    expect(okPreview?.cells.size).toBe(4)
    expect(okPreview?.cells.get(coordKey(0, 0))?.part).toBe('bow')
    expect(okPreview?.cells.get(coordKey(0, 3))?.part).toBe('stern')

    // Colliding with carrier at (2, 2)
    const badCollision = computePlacementPreview(carrier, [1, 2], 'V', FLEET[1])
    expect(badCollision?.ok).toBe(false)
    expect(badCollision?.cells.size).toBe(4)

    // Extending off right edge: still highlights in-bounds partial footprint as invalid
    const badEdge = computePlacementPreview(carrier, [0, 8], 'H', FLEET[1])
    expect(badEdge?.ok).toBe(false)
    expect(badEdge?.cells.size).toBe(2)
    expect(badEdge?.cells.has(coordKey(0, 8))).toBe(true)
    expect(badEdge?.cells.has(coordKey(0, 9))).toBe(true)
  })

  it('removes a single ship for relocation without disturbing other ships', () => {
    let ships: Ship[] = []
    ships = placeShip(ships, FLEET[0], 0, 0, 'H')!
    ships = placeShip(ships, FLEET[1], 2, 0, 'H')!
    const next = removeShip(ships, 'carrier')
    expect(next).toHaveLength(1)
    expect(next[0].id).toBe('battleship')
  })
})

describe('fleet dock, battle roster & accuracy stats', () => {
  it('tracks placement dock statuses and highlights the active ship', () => {
    const placed = placeShip([], FLEET[0], 0, 0, 'H')!
    const roster = getPlacementRoster(placed, 'battleship')
    expect(roster).toHaveLength(5)
    expect(roster[0]).toMatchObject({ id: 'carrier', placed: true, active: false })
    expect(roster[1]).toMatchObject({ id: 'battleship', placed: false, active: true })
  })

  it('tracks battle stats, accuracy %, and sunk status accurately', () => {
    const player = emptyBoard()
    player.ships = [
      { id: 'carrier', name: 'Carrier', length: 5, row: 0, col: 0, dir: 'H', hits: 0 },
    ]
    let g = createGame(player, mulberry32(42))
    g = {
      ...g,
      cpuBoard: {
        ships: [
          { id: 'destroyer', name: 'Destroyer', length: 2, row: 0, col: 0, dir: 'H', hits: 0 },
          { id: 'cruiser', name: 'Cruiser', length: 3, row: 4, col: 0, dir: 'H', hits: 0 },
        ],
        shots: emptyBoard().shots,
      },
    }

    expect(computeBoardStats(g.cpuBoard)).toEqual({
      shots: 0,
      hits: 0,
      misses: 0,
      accuracyPct: 0,
      shipsSunk: 0,
      shipsAlive: 2,
      totalShips: 2,
    })

    g = fire(g, [0, 0]) // hit
    g = { ...g, turn: 'player' }
    g = fire(g, [9, 9]) // miss
    g = { ...g, turn: 'player' }
    g = fire(g, [0, 1]) // sunk destroyer

    expect(computeBoardStats(g.cpuBoard)).toEqual({
      shots: 3,
      hits: 2,
      misses: 1,
      accuracyPct: 67,
      shipsSunk: 1,
      shipsAlive: 1,
      totalShips: 2,
    })

    const roster = getBattleRoster(g.cpuBoard)
    expect(roster.find((s) => s.id === 'destroyer')?.sunk).toBe(true)
    expect(roster.find((s) => s.id === 'cruiser')?.sunk).toBe(false)
  })

  it('provides concise AI difficulty labels and explanations for all 3 tiers', () => {
    for (const d of DIFFICULTIES) {
      expect(DIFFICULTY_CONFIGS[d].label.length).toBeGreaterThan(0)
      expect(DIFFICULTY_CONFIGS[d].aiSummary.length).toBeGreaterThan(0)
      expect(DIFFICULTY_CONFIGS[d].description.length).toBeGreaterThan(10)
    }
  })
})

describe('WCAG 2.1 contrast mathematical verification (0 failures)', () => {
  const C = BATTLESHIP_COLORS
  const GARDEN_PAPER_BG = '#fffaf0'

  const textPairs: ReadonlyArray<[string, string, string]> = [
    ['inkDeep on garden paper', C.inkDeep, GARDEN_PAPER_BG],
    ['ink on garden paper', C.ink, GARDEN_PAPER_BG],
    ['inkSoft on garden paper', C.inkSoft, GARDEN_PAPER_BG],
    ['inkDeep on chartFrameBg', C.inkDeep, C.chartFrameBg],
    ['coordInk on chartFrameBg', C.coordInk, C.chartFrameBg],
    ['inkSoft on panelBg', C.inkSoft, C.panelBg],
    ['inkDeep on pillBg', C.inkDeep, C.pillBg],
    ['inkSoft on pillBg', C.inkSoft, C.pillBg],
    ['segmentActiveInk on segmentActiveBg', C.segmentActiveInk, C.segmentActiveBg],
    ['segmentInactiveInk on segmentInactiveBg', C.segmentInactiveInk, C.segmentInactiveBg],
    ['primaryBtnInk on primaryBtnBg', C.primaryBtnInk, C.primaryBtnBg],
    ['sageBtnInk on sageBtnBg', C.sageBtnInk, C.sageBtnBg],
    ['btnInk on btnBg', C.btnInk, C.btnBg],
    ['btnDisabledInk on btnDisabledBg', C.btnDisabledInk, C.btnDisabledBg],
    ['turnPlayerInk on turnPlayerBg', C.turnPlayerInk, C.turnPlayerBg],
    ['turnCpuInk on turnCpuBg', C.turnCpuInk, C.turnCpuBg],
    ['turnNeutralInk on turnNeutralBg', C.turnNeutralInk, C.turnNeutralBg],
    ['flashGoodInk on flashGoodBg', C.flashGoodInk, C.flashGoodBg],
    ['flashBadInk on flashBadBg', C.flashBadInk, C.flashBadBg],
    ['rosterSunkInk on rosterSunkBg', C.rosterSunkInk, C.rosterSunkBg],
    ['inkDeep on rosterActiveBg', C.inkDeep, C.rosterActiveBg],
    ['confirmInk on confirmBg', C.confirmInk, C.confirmBg],
    ['overlayGoalInk on garden paper', C.overlayGoalInk, GARDEN_PAPER_BG],
  ]

  it('all text pairs meet WCAG AA (>= 4.5:1)', () => {
    for (const [name, fg, bg] of textPairs) {
      const ratio = contrast(fg, bg)
      expect(ratio, `${name} (${fg} on ${bg}) = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
    }
  })

  const nonTextPairs: ReadonlyArray<[string, string, string]> = [
    ['chartFrameBorder vs garden paper', C.chartFrameBorder, GARDEN_PAPER_BG],
    ['seaOuterBorder vs chartFrameBg', C.seaOuterBorder, C.chartFrameBg],
    ['seaUnfiredBg vs seaGridLine', C.seaUnfiredBg, C.seaGridLine],
    ['seaHoverBg vs seaGridLine', C.seaHoverBg, C.seaGridLine],
    ['seaMissBg vs seaGridLine', C.seaMissBg, C.seaGridLine],
    ['seaHitBg vs seaGridLine', C.seaHitBg, C.seaGridLine],
    ['seaSunkBg vs seaGridLine', C.seaSunkBg, C.seaGridLine],
    ['shipHullFill vs seaUnfiredBg', C.shipHullFill, C.seaUnfiredBg],
    ['shipHullBorder vs shipHullFill', C.shipHullBorder, C.shipHullFill],
    ['revealHullFill vs seaUnfiredBg', C.revealHullFill, C.seaUnfiredBg],
    ['missRingInk vs seaMissBg', C.missRingInk, C.seaMissBg],
    ['hitBurstBg vs seaHitBg', C.hitBurstBg, C.seaHitBg],
    ['hitBurstBg vs seaUnfiredBg (minimap)', C.hitBurstBg, C.seaUnfiredBg],
    ['hitBurstInk vs hitBurstBg', C.hitBurstInk, C.hitBurstBg],
    ['hitOnShipBg vs shipHullFill', C.hitOnShipBg, C.shipHullFill],
    ['hitOnShipBg vs revealHullFill (revealed enemy hit)', C.hitOnShipBg, C.revealHullFill],
    ['hitOnShipInk vs hitOnShipBg', C.hitOnShipInk, C.hitOnShipBg],
    ['sunkHullBorder vs seaSunkBg', C.sunkHullBorder, C.seaSunkBg],
    ['sunkHullBorder vs sunkHullFill', C.sunkHullBorder, C.sunkHullFill],
    ['sunkCrossInk vs sunkHullFill', C.sunkCrossInk, C.sunkHullFill],
    ['miniSunkFill vs seaUnfiredBg (minimap sunk)', C.miniSunkFill, C.seaUnfiredBg],
    ['seaOuterBorder vs miniSunkFill (minimap sunk X)', C.seaOuterBorder, C.miniSunkFill],
    ['rosterPipEmpty vs rosterCardBg (unplaced pip)', C.rosterPipEmpty, C.rosterCardBg],
    ['rosterPipEmpty vs rosterActiveBg (active dock pip)', C.rosterPipEmpty, C.rosterActiveBg],
    ['previewOkFill vs seaUnfiredBg', C.previewOkFill, C.seaUnfiredBg],
    ['previewOkBorder vs previewOkFill', C.previewOkBorder, C.previewOkFill],
    ['previewBadFill vs seaUnfiredBg', C.previewBadFill, C.seaUnfiredBg],
    ['previewBadInk vs previewBadFill', C.previewBadInk, C.previewBadFill],
    ['segmentBorder vs garden paper', C.segmentBorder, GARDEN_PAPER_BG],
    ['segmentBorder vs segmentTrackBg', C.segmentBorder, C.segmentTrackBg],
    ['btnBorder vs garden paper', C.btnBorder, GARDEN_PAPER_BG],
    ['btnDisabledBorder vs btnDisabledBg', C.btnDisabledBorder, C.btnDisabledBg],
    ['focusRing vs garden paper', C.focusRing, GARDEN_PAPER_BG],
    ['focusRing vs chartFrameBg', C.focusRing, C.chartFrameBg],
    ['seaFocusRing vs seaUnfiredBg (dark sea focus)', C.seaFocusRing, C.seaUnfiredBg],
    ['seaFocusRing vs seaFocusOuter (dual focus ring)', C.seaFocusRing, C.seaFocusOuter],
    ['seaFocusOuter vs shipHullFill (dual focus on hull)', C.seaFocusOuter, C.shipHullFill],
    ['seaFocusOuter vs previewOkFill (dual focus on valid preview)', C.seaFocusOuter, C.previewOkFill],
    ['seaFocusOuter vs previewBadFill (dual focus on invalid preview)', C.seaFocusOuter, C.previewBadFill],
    ['lastShotRing vs seaMissBg', C.lastShotRing, C.seaMissBg],
  ]

  it('all non-text UI, grid, hull, marker, minimap, and dual focus ring pairs meet WCAG 1.4.11 (>= 3.0:1)', () => {
    for (const [name, fg, bg] of nonTextPairs) {
      const ratio = contrast(fg, bg)
      expect(ratio, `${name} (${fg} on ${bg}) = ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(3.0)
    }
  })
})
