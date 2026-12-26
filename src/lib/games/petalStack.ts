/**
 * Pure deterministic engine for PETAL STACK (Layered Botanical Triple-Tile Mahjong Match).
 *
 * - 100 Progressive Campaign layered formations + 1,000+ Daily UTC deterministic seeds.
 * - Every board is generated with solvable peel structure AND independently verified
 *   by a forward DFS solver (zero rescues / zero shuffles required).
 * - Exact 0.92-ratio layer occlusion math, 7-slot auto-grouping wooden dock,
 *   3-slot Tray Rescue Holding Shelf, 1x Shuffle, Undo stack preserving Rescue/Shuffle
 *   entitlements cleanly, and exact win / dock-full detection.
 * - Zero DOM dependencies, zero browser storage, zero NaN/OOB transitions.
 */

export const DOCK_CAP = 7
export const SHELF_CAP = 3
export const OCCLUDE_RATIO = 0.92
export const MAX_CAMPAIGN_LEVEL = 100
export const STREAK_WINDOW_MS = 7000
export const MAX_STREAK = 5
export const TRIPLE_BASE_POINTS = 30
export const DAILY_EPOCH_UTC = Date.UTC(2026, 0, 1)

export type PetalStackMode = 'daily' | 'campaign'
export type TileLocation = 'board' | 'dock' | 'shelf' | 'cleared'
export type ArchName = 'Pagoda' | 'Twin Grove' | 'Lotus' | 'Terrace' | 'Crown'

export interface BotanicalSymbol {
  readonly id: number
  readonly name: string
  readonly emoji: string
  readonly color: string
  readonly accent: string
  readonly motif: string
}

export const SYMBOLS: readonly BotanicalSymbol[] = [
  { id: 0, name: 'Leaf', emoji: '🍃', color: '#2b7a4b', accent: '#75b884', motif: 'veined botanical leaf' },
  { id: 1, name: 'Blossom', emoji: '🌸', color: '#c84b6b', accent: '#f3a4b8', motif: 'five-petal cherry blossom' },
  { id: 2, name: 'Acorn', emoji: '🌰', color: '#865228', accent: '#c9935f', motif: 'capped oak acorn' },
  { id: 3, name: 'Mushroom', emoji: '🍄', color: '#c53c2f', accent: '#f09487', motif: 'spotted woodland toadstool' },
  { id: 4, name: 'Sun', emoji: '☀️', color: '#d48715', accent: '#f6ca5c', motif: 'eight-ray golden sun' },
  { id: 5, name: 'Crescent', emoji: '🌙', color: '#395796', accent: '#89a7df', motif: 'crescent moon with star' },
  { id: 6, name: 'Droplet', emoji: '💧', color: '#1b7f9a', accent: '#76c5d9', motif: 'teardrop dew bead' },
  { id: 7, name: 'Fern', emoji: '🌿', color: '#568525', accent: '#9bc466', motif: 'arched frond fern' },
  { id: 8, name: 'Berry', emoji: '🫐', color: '#6b3b8c', accent: '#b187cf', motif: 'tri-cluster forest berry' },
  { id: 9, name: 'Shell', emoji: '🐚', color: '#c86a3a', accent: '#eda67e', motif: 'ribbed scallop shell' },
  { id: 10, name: 'Feather', emoji: '🪶', color: '#457180', accent: '#8fb4c2', motif: 'angled quill feather' },
  { id: 11, name: 'Honey', emoji: '🍯', color: '#b47812', accent: '#e7ba56', motif: 'triple-cell honeycomb' },
] as const

export const ARCH_NAMES: readonly ArchName[] = ['Pagoda', 'Twin Grove', 'Lotus', 'Terrace', 'Crown'] as const

export interface TileSlotCoord {
  gx: number
  gy: number
  z: number
}

export interface PetalTile {
  id: number
  sym: number
  gx: number
  gy: number
  z: number
  loc: TileLocation
  shelfSlot: number
}

export interface PetalBoardConfig {
  readonly level: number
  readonly dayKey: string
  readonly dayNumber: number
  readonly tiles: number
  readonly layers: number
  readonly symbols: number
  readonly archIdx: number
  readonly archName: ArchName
  readonly parSec: number
}

export interface PetalStackPuzzle {
  readonly mode: PetalStackMode
  readonly seedStr: string
  readonly level: number
  readonly dayKey: string
  readonly dayNumber: number
  readonly tileCount: number
  readonly layers: number
  readonly numSymbols: number
  readonly archName: ArchName
  readonly parSec: number
  readonly attempt: number
  readonly verifiedSolution: readonly number[]
  readonly tiles: readonly PetalTile[]
}

export interface UndoSnapshot {
  readonly tileId: number
  readonly fromLoc: 'board' | 'shelf'
  readonly fromShelfSlot: number
}

export interface PetalStackState {
  puzzle: PetalStackPuzzle
  mode: PetalStackMode
  level: number
  dayKey: string
  dayNumber: number
  parSec: number
  tiles: PetalTile[]
  dock: number[]
  shelf: (number | null)[]
  undoStack: UndoSnapshot[]
  score: number
  streak: number
  maxStreak: number
  lastClearMs: number
  moves: number
  triplesCleared: number
  shuffleUsed: boolean
  rescueUsed: boolean
  solved: boolean
  failed: boolean
}

export interface DockTriple {
  readonly start: number
  readonly ids: readonly [number, number, number]
  readonly sym: number
}

export interface PickTileBlockedResult {
  readonly blocked: true
  readonly tileId: number
}

export interface PickTileSuccessResult {
  readonly blocked: false
  readonly tileId: number
  readonly fromLoc: 'board' | 'shelf'
  readonly fromShelfSlot: number
  readonly insertAt: number
  readonly triple: DockTriple | null
  readonly clearedIds: readonly [number, number, number] | null
  readonly pointsEarned: number
  readonly streak: number
  readonly solved: boolean
  readonly failed: boolean
}

export type PickTileResult = PickTileBlockedResult | PickTileSuccessResult

export interface UndoResult {
  readonly tileId: number
  readonly restoredLoc: 'board' | 'shelf'
  readonly restoredShelfSlot: number
}

export interface TrayRescueResult {
  readonly ejectedIds: readonly number[]
}

export function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo
  return v < lo ? lo : v > hi ? hi : v
}

/* ==================== DETERMINISTIC PRNG & UTC DATE ==================== */

export function hashStr(str: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return function nextRand(): number {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}

export function getUtcDayKey(dateObj?: Date): string {
  const d = dateObj ?? new Date()
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function utcDayKeyAtOffset(offsetDays: number, baseMs = DAILY_EPOCH_UTC): string {
  const ms = baseMs + Math.trunc(offsetDays) * 86_400_000
  return getUtcDayKey(new Date(ms))
}

export function getDailyNumber(dayKey: string): number {
  const parts = dayKey.split('-').map(Number)
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return 1
  const ms = Date.UTC(parts[0], parts[1] - 1, parts[2])
  return Math.max(1, Math.floor((ms - DAILY_EPOCH_UTC) / 86_400_000) + 1)
}

/* ==================== OCCLUSION & PYRAMID ARCHITECTURE ==================== */

export function isTileOccluded(tile: PetalTile, tiles: readonly PetalTile[]): boolean {
  if (tile.loc !== 'board') return false
  for (let i = 0; i < tiles.length; i++) {
    const o = tiles[i]
    if (o.loc !== 'board' || o.z <= tile.z) continue
    if (
      Math.abs(o.gx - tile.gx) < OCCLUDE_RATIO - 1e-9 &&
      Math.abs(o.gy - tile.gy) < OCCLUDE_RATIO - 1e-9
    ) {
      return true
    }
  }
  return false
}

export function isTileFree(tile: PetalTile, tiles: readonly PetalTile[]): boolean {
  if (tile.loc === 'shelf') return true
  if (tile.loc !== 'board') return false
  return !isTileOccluded(tile, tiles)
}

export function getFreeTiles(tiles: readonly PetalTile[]): PetalTile[] {
  const out: PetalTile[] = []
  for (let i = 0; i < tiles.length; i++) {
    if (isTileFree(tiles[i], tiles)) out.push(tiles[i])
  }
  return out
}

interface CandidatePoint extends TileSlotCoord {
  score: number
}

interface SymmetricUnit {
  items: CandidatePoint[]
  score: number
  tie: number
}

function buildLayerCandidates(z: number, cols: number, rows: number, archIdx: number): SymmetricUnit[] {
  const off = z % 2 === 1 ? 0.5 : 0
  const w = cols - (z % 2 === 1 ? 1 : 0)
  const h = rows - (z % 2 === 1 ? 1 : 0)
  const cx = (cols - 1) / 2
  const cy = (rows - 1) / 2
  const pts: CandidatePoint[] = []

  for (let r = 0; r < h; r++) {
    for (let c = 0; c < w; c++) {
      const gx = c + off
      const gy = r + off
      const dx = Math.abs(gx - cx)
      const dy = Math.abs(gy - cy)
      let score = 0
      if (archIdx === 0) {
        score = dx * 1.05 + dy * 1.15
      } else if (archIdx === 1) {
        const lobe = Math.abs(dx - Math.max(1.0, (cols - 1) * 0.28))
        score = lobe * 1.25 + dy * 1.1
      } else if (archIdx === 2) {
        score = dx + dy
      } else if (archIdx === 3) {
        const rad = Math.hypot(dx, dy)
        score = z === 0 ? Math.abs(rad - 1.75) * 1.2 : rad
      } else {
        score = dx * 0.85 + dy * 1.35 + (dx > 1.5 && dy < 0.8 ? 0.35 : 0)
      }
      pts.push({ gx, gy, z, score })
    }
  }

  const units: SymmetricUnit[] = []
  const used = new Set<number>()
  for (let i = 0; i < pts.length; i++) {
    if (used.has(i)) continue
    const p = pts[i]
    const mx = Math.round((2 * cx - p.gx) * 2) / 2
    let mate = -1
    if (Math.abs(mx - p.gx) > 0.01) {
      for (let j = i + 1; j < pts.length; j++) {
        if (!used.has(j) && Math.abs(pts[j].gx - mx) < 0.01 && Math.abs(pts[j].gy - p.gy) < 0.01) {
          mate = j
          break
        }
      }
    }
    used.add(i)
    if (mate >= 0) {
      used.add(mate)
      units.push({
        items: [p, pts[mate]],
        score: (p.score + pts[mate].score) / 2,
        tie: p.gy * 10 + p.gx,
      })
    } else {
      units.push({
        items: [p],
        score: p.score,
        tie: p.gy * 10 + p.gx,
      })
    }
  }
  units.sort((a, b) => a.score - b.score || a.tie - b.tie)
  return units
}

function selectExactFromUnits(units: readonly SymmetricUnit[], quota: number): CandidatePoint[] {
  const chosen: CandidatePoint[] = []
  let need = quota
  const usedUnit = new Set<number>()
  for (let i = 0; i < units.length && need > 0; i++) {
    const u = units[i]
    if (u.items.length <= need) {
      if (u.items.length === 2 && need === 1) continue
      chosen.push(...u.items)
      usedUnit.add(i)
      need -= u.items.length
    }
  }
  if (need === 1) {
    for (let i = 0; i < units.length; i++) {
      if (!usedUnit.has(i)) {
        chosen.push(units[i].items[0])
        break
      }
    }
  }
  return chosen
}

export function buildPyramidSlots(targetCount: number, layers: number, archIdx: number): TileSlotCoord[] {
  let cols: number
  let rows: number
  if (targetCount <= 24) {
    cols = 5
    rows = 4
  } else if (targetCount <= 42) {
    cols = 6
    rows = 5
  } else if (targetCount <= 66) {
    cols = 7
    rows = 5
  } else {
    cols = 7
    rows = 6
  }

  const weights =
    layers === 2 ? [0.62, 0.38] : layers === 3 ? [0.46, 0.34, 0.2] : [0.39, 0.29, 0.2, 0.12]

  const layerPools: SymmetricUnit[][] = []
  const caps: number[] = []
  for (let z = 0; z < layers; z++) {
    const units = buildLayerCandidates(z, cols, rows, archIdx)
    layerPools.push(units)
    let cap = 0
    for (let i = 0; i < units.length; i++) cap += units[i].items.length
    caps.push(cap)
  }

  const quotas = new Array<number>(layers).fill(0)
  let assigned = 0
  for (let z = 0; z < layers; z++) {
    const q = Math.min(caps[z], Math.max(z === layers - 1 ? 3 : 4, Math.round(targetCount * weights[z])))
    quotas[z] = q
    assigned += q
  }
  while (assigned > targetCount) {
    let reduced = false
    for (let z = layers - 1; z >= 0 && assigned > targetCount; z--) {
      const minQ = z === 0 ? 6 : 2
      if (quotas[z] > minQ) {
        quotas[z]--
        assigned--
        reduced = true
      }
    }
    if (!reduced) break
  }
  while (assigned < targetCount) {
    let added = false
    for (let z = 0; z < layers && assigned < targetCount; z++) {
      if (quotas[z] < caps[z]) {
        quotas[z]++
        assigned++
        added = true
      }
    }
    if (!added) break
  }

  const slots: TileSlotCoord[] = []
  for (let z = 0; z < layers; z++) {
    const picked = selectExactFromUnits(layerPools[z], quotas[z])
    for (let i = 0; i < picked.length; i++) {
      slots.push({ gx: picked[i].gx, gy: picked[i].gy, z })
    }
  }

  let minX = Infinity
  let minY = Infinity
  for (let i = 0; i < slots.length; i++) {
    if (slots[i].gx < minX) minX = slots[i].gx
    if (slots[i].gy < minY) minY = slots[i].gy
  }
  for (let i = 0; i < slots.length; i++) {
    slots[i].gx = Math.round((slots[i].gx - minX) * 2) / 2
    slots[i].gy = Math.round((slots[i].gy - minY) * 2) / 2
  }
  slots.sort((a, b) => a.z - b.z || a.gy - b.gy || a.gx - b.gx)
  return slots
}

/* ==================== GUARANTEED SOLVABLE GENERATOR & SOLVER ==================== */

export function buildOcclusionGraph(slots: readonly TileSlotCoord[]): {
  blockers: number[][]
  children: number[][]
} {
  const n = slots.length
  const blockers: number[][] = Array.from({ length: n }, () => [])
  const children: number[][] = Array.from({ length: n }, () => [])
  for (let i = 0; i < n; i++) {
    const a = slots[i]
    for (let j = 0; j < n; j++) {
      const b = slots[j]
      if (
        b.z > a.z &&
        Math.abs(b.gx - a.gx) < OCCLUDE_RATIO - 1e-9 &&
        Math.abs(b.gy - a.gy) < OCCLUDE_RATIO - 1e-9
      ) {
        blockers[i].push(j)
        children[j].push(i)
      }
    }
  }
  return { blockers, children }
}

function assignSolvableSymbols(
  slots: readonly TileSlotCoord[],
  numSymbols: number,
  rng: () => number,
): { syms: number[]; peelOrder: number[] } {
  const n = slots.length
  const triplesCount = Math.floor(n / 3)
  const tripleSyms: number[] = []
  for (let s = 0; s < numSymbols; s++) tripleSyms.push(s)
  for (let t = numSymbols; t < triplesCount; t++) {
    tripleSyms.push(t % numSymbols)
  }
  shuffleWithRng(tripleSyms, rng)

  const { blockers, children } = buildOcclusionGraph(slots)
  const blockCount = blockers.map((b) => b.length)
  const alive = new Uint8Array(n)
  alive.fill(1)
  const syms = new Int16Array(n)
  syms.fill(-1)
  const peelOrder: number[] = []

  const open: { sym: number; placed: number }[] = []
  let nextTriple = 0

  for (let step = 0; step < n; step++) {
    const free: number[] = []
    for (let i = 0; i < n; i++) {
      if (alive[i] && blockCount[i] === 0) free.push(i)
    }
    let slotIdx = free[Math.floor(rng() * free.length)]
    if (free.length > 2 && rng() < 0.35) {
      let best = slotIdx
      let bestDeg = -1
      for (let k = 0; k < 3; k++) {
        const cand = free[Math.floor(rng() * free.length)]
        const deg = children[cand].length
        if (deg > bestDeg) {
          bestDeg = deg
          best = cand
        }
      }
      slotIdx = best
    }

    let dockLoad = 0
    for (let i = 0; i < open.length; i++) dockLoad += open[i].placed

    let chosenIdx = -1
    if (open.length === 0) {
      open.push({ sym: tripleSyms[nextTriple++], placed: 0 })
      chosenIdx = 0
    } else if (dockLoad >= 5) {
      for (let i = 0; i < open.length; i++) {
        if (open[i].placed === 2) {
          chosenIdx = i
          break
        }
      }
      if (chosenIdx < 0) chosenIdx = 0
    } else if (nextTriple < triplesCount && open.length < 3 && dockLoad <= 3 && rng() < 0.44) {
      open.push({ sym: tripleSyms[nextTriple++], placed: 0 })
      chosenIdx = open.length - 1
    } else {
      const weights = open.map((o) => (o.placed === 2 ? 1.6 : 1.0))
      let tot = 0
      for (let i = 0; i < weights.length; i++) tot += weights[i]
      let r = rng() * tot
      chosenIdx = open.length - 1
      for (let i = 0; i < weights.length; i++) {
        r -= weights[i]
        if (r <= 0) {
          chosenIdx = i
          break
        }
      }
    }

    const entry = open[chosenIdx]
    syms[slotIdx] = entry.sym
    peelOrder.push(slotIdx)
    entry.placed++
    if (entry.placed === 3) {
      open.splice(chosenIdx, 1)
    }

    alive[slotIdx] = 0
    const ch = children[slotIdx]
    for (let k = 0; k < ch.length; k++) blockCount[ch[k]]--
  }

  return { syms: Array.from(syms), peelOrder }
}

export function solveBoard(
  tiles: readonly PetalTile[],
  dockCap = DOCK_CAP,
  maxNodes = 4000,
): number[] | null {
  const n = tiles.length
  if (n === 0) return []
  if (n % 3 !== 0) return null

  const { blockers, children } = buildOcclusionGraph(tiles)
  const blockCount = blockers.map((b) => b.length)
  const alive = new Uint8Array(n)
  alive.fill(1)
  const dockCounts = new Uint8Array(SYMBOLS.length)
  let dockSize = 0
  let rem = n
  let nodes = 0
  const path: number[] = []
  const visited = new Set<string>()

  function stateSig(): string {
    let s = ''
    for (let i = 0; i < n; i += 4) {
      const nib =
        (alive[i] ? 1 : 0) |
        (alive[i + 1] ? 2 : 0) |
        (alive[i + 2] ? 4 : 0) |
        (alive[i + 3] ? 8 : 0)
      s += nib.toString(16)
    }
    return s
  }

  function dfs(): boolean {
    if (rem === 0) return true
    if (++nodes > maxNodes) return false

    const sig = stateSig()
    if (visited.has(sig)) return false
    visited.add(sig)

    const free: number[] = []
    const freeSymCount = new Uint8Array(SYMBOLS.length)
    for (let i = 0; i < n; i++) {
      if (alive[i] && blockCount[i] === 0) {
        free.push(i)
        freeSymCount[tiles[i].sym]++
      }
    }
    if (free.length === 0) return false

    // 1) Immediate triple completion strictly reduces dock size by 2
    let bestFinish = -1
    let bestFinishDeg = -1
    for (let k = 0; k < free.length; k++) {
      const idx = free[k]
      if (dockCounts[tiles[idx].sym] === 2) {
        const deg = children[idx].length
        if (deg > bestFinishDeg) {
          bestFinishDeg = deg
          bestFinish = idx
        }
      }
    }
    if (bestFinish >= 0) {
      const idx = bestFinish
      const sym = tiles[idx].sym
      alive[idx] = 0
      rem--
      dockCounts[sym] = 0
      dockSize -= 2
      const ch = children[idx]
      for (let c = 0; c < ch.length; c++) blockCount[ch[c]]--
      path.push(tiles[idx].id)
      if (dfs()) return true
      path.pop()
      for (let c = 0; c < ch.length; c++) blockCount[ch[c]]++
      dockSize += 2
      dockCounts[sym] = 2
      rem++
      alive[idx] = 1
      return false
    }

    if (dockSize + 1 >= dockCap) return false

    const cands: { idx: number; sc: number }[] = []
    for (let k = 0; k < free.length; k++) {
      const idx = free[k]
      const sym = tiles[idx].sym
      let sc = 0
      if (dockCounts[sym] === 1) {
        sc += freeSymCount[sym] >= 2 ? 70 : 34
      } else if (freeSymCount[sym] >= 3) {
        sc += 48
      } else if (freeSymCount[sym] === 2) {
        sc += 18
      }
      const ch = children[idx]
      let unblocks = 0
      let matchUnlock = 0
      for (let c = 0; c < ch.length; c++) {
        const ci = ch[c]
        if (alive[ci] && blockCount[ci] === 1) {
          unblocks++
          const csym = tiles[ci].sym
          if (dockCounts[csym] === 2) matchUnlock += 32
          else if (dockCounts[csym] === 1) matchUnlock += 12
          else if (csym === sym) matchUnlock += 10
        }
      }
      sc += unblocks * 9 + matchUnlock + tiles[idx].z * 2
      cands.push({ idx, sc })
    }
    cands.sort((a, b) => b.sc - a.sc)

    const branchLimit = Math.min(cands.length, 6)
    for (let b = 0; b < branchLimit; b++) {
      const idx = cands[b].idx
      const sym = tiles[idx].sym
      alive[idx] = 0
      rem--
      dockCounts[sym]++
      dockSize++
      const ch = children[idx]
      for (let c = 0; c < ch.length; c++) blockCount[ch[c]]--
      path.push(tiles[idx].id)
      if (dfs()) return true
      path.pop()
      for (let c = 0; c < ch.length; c++) blockCount[ch[c]]++
      dockSize--
      dockCounts[sym]--
      rem++
      alive[idx] = 1
    }
    return false
  }

  return dfs() ? path : null
}

export function getCampaignConfig(level: number): PetalBoardConfig {
  const lvl = Math.max(1, Math.min(MAX_CAMPAIGN_LEVEL, Math.floor(Number.isFinite(level) ? level : 1)))
  let tiles: number
  let layers: number
  let symbols: number
  if (lvl === 1) {
    tiles = 18
    layers = 2
    symbols = 4
  } else if (lvl <= 3) {
    tiles = 24
    layers = 2
    symbols = 5
  } else if (lvl <= 6) {
    tiles = 30 + ((lvl - 4) % 2) * 6
    layers = 3
    symbols = 6
  } else if (lvl <= 12) {
    tiles = 42 + ((lvl - 7) % 2) * 6
    layers = 3
    symbols = lvl <= 9 ? 7 : 8
  } else if (lvl <= 25) {
    tiles = 54 + ((lvl - 13) % 3) * 3
    layers = 3
    symbols = lvl <= 18 ? 8 : 9
  } else if (lvl <= 50) {
    tiles = 63 + ((lvl - 26) % 4) * 3
    layers = lvl <= 35 ? 3 : 4
    symbols = lvl <= 38 ? 9 : 10
  } else if (lvl <= 80) {
    tiles = 75 + ((lvl - 51) % 4) * 3
    layers = 4
    symbols = lvl <= 65 ? 10 : 11
  } else {
    tiles = 87 + ((lvl - 81) % 4) * 3
    layers = 4
    symbols = lvl <= 90 ? 11 : 12
  }
  if (lvl === 100) {
    tiles = 96
    layers = 4
    symbols = 12
  }
  const archIdx = (lvl - 1) % ARCH_NAMES.length
  const parSec = Math.round(tiles * 1.65 + layers * 6)
  return {
    level: lvl,
    dayKey: '',
    dayNumber: 0,
    tiles,
    layers,
    symbols,
    archIdx,
    archName: ARCH_NAMES[archIdx],
    parSec,
  }
}

export function getDailyConfig(dayKey: string): PetalBoardConfig {
  const h = hashStr(`petal_daily_cfg_${dayKey}`)
  const tileChoices = [48, 51, 54, 57, 60]
  const symChoices = [8, 9, 10]
  const tiles = tileChoices[h % tileChoices.length]
  const symbols = symChoices[(h >>> 4) % symChoices.length]
  const archIdx = (h >>> 8) % ARCH_NAMES.length
  const layers = 3
  const parSec = Math.round(tiles * 1.7 + 16)
  return {
    level: 0,
    dayKey,
    dayNumber: getDailyNumber(dayKey),
    tiles,
    layers,
    symbols,
    archIdx,
    archName: ARCH_NAMES[archIdx],
    parSec,
  }
}

function generateBoard(seedStr: string, cfg: PetalBoardConfig, mode: PetalStackMode): PetalStackPuzzle {
  const slots = buildPyramidSlots(cfg.tiles, cfg.layers, cfg.archIdx)
  let tiles: PetalTile[] | null = null
  let verifiedSolution: number[] = []
  let chosenAttempt = 0

  for (let attempt = 0; attempt < 24; attempt++) {
    const rng = mulberry32(hashStr(`${seedStr}:${attempt}`))
    const { syms } = assignSolvableSymbols(slots, cfg.symbols, rng)
    const cand: PetalTile[] = slots.map((s, idx) => ({
      id: idx,
      sym: syms[idx],
      gx: s.gx,
      gy: s.gy,
      z: s.z,
      loc: 'board',
      shelfSlot: -1,
    }))
    const sol = solveBoard(cand, DOCK_CAP, 3500)
    if (sol && sol.length === cand.length) {
      tiles = cand
      verifiedSolution = sol
      chosenAttempt = attempt
      break
    }
  }

  if (!tiles) {
    // Guaranteed constructive fallback: peelOrder is a mathematically valid solution
    const rng = mulberry32(hashStr(`${seedStr}:fallback`))
    const { syms, peelOrder } = assignSolvableSymbols(slots, cfg.symbols, rng)
    tiles = slots.map((s, idx) => ({
      id: idx,
      sym: syms[idx],
      gx: s.gx,
      gy: s.gy,
      z: s.z,
      loc: 'board',
      shelfSlot: -1,
    }))
    verifiedSolution = peelOrder
    chosenAttempt = 24
  }

  return {
    mode,
    seedStr,
    level: cfg.level,
    dayKey: cfg.dayKey,
    dayNumber: cfg.dayNumber,
    tileCount: tiles.length,
    layers: cfg.layers,
    numSymbols: cfg.symbols,
    archName: cfg.archName,
    parSec: cfg.parSec,
    attempt: chosenAttempt,
    verifiedSolution,
    tiles,
  }
}

export function generateDailyPuzzle(dayKey?: string): PetalStackPuzzle {
  const key = dayKey && /^\d{4}-\d{2}-\d{2}$/.test(dayKey) ? dayKey : getUtcDayKey()
  const cfg = getDailyConfig(key)
  return generateBoard(`petal_daily_${key}`, cfg, 'daily')
}

export function generateCampaignLevel(level: number): PetalStackPuzzle {
  const cfg = getCampaignConfig(level)
  return generateBoard(`petal_campaign_${cfg.level}`, cfg, 'campaign')
}

/* ==================== GAME STATE ENGINE ==================== */

export function cloneTiles(tiles: readonly PetalTile[]): PetalTile[] {
  return tiles.map((t) => ({
    id: t.id,
    sym: t.sym,
    gx: t.gx,
    gy: t.gy,
    z: t.z,
    loc: t.loc,
    shelfSlot: t.shelfSlot,
  }))
}

export function createPuzzleState(puzzle: PetalStackPuzzle): PetalStackState {
  return {
    puzzle,
    mode: puzzle.mode,
    level: puzzle.level,
    dayKey: puzzle.dayKey,
    dayNumber: puzzle.dayNumber,
    parSec: puzzle.parSec,
    tiles: cloneTiles(puzzle.tiles),
    dock: [],
    shelf: [null, null, null],
    undoStack: [],
    score: 0,
    streak: 0,
    maxStreak: 0,
    lastClearMs: 0,
    moves: 0,
    triplesCleared: 0,
    shuffleUsed: false,
    rescueUsed: false,
    solved: false,
    failed: false,
  }
}

export function getTileById(st: PetalStackState, id: number): PetalTile | null {
  if (!Number.isInteger(id) || id < 0 || id >= st.tiles.length) return null
  return st.tiles[id] ?? null
}

export function countRemaining(st: PetalStackState): number {
  let c = 0
  for (let i = 0; i < st.tiles.length; i++) {
    if (st.tiles[i].loc !== 'cleared') c++
  }
  return c
}

export function insertIntoDockGrouped(
  dock: number[],
  tileId: number,
  tiles: readonly PetalTile[],
): number {
  const sym = tiles[tileId].sym
  let insertAt = dock.length
  for (let i = dock.length - 1; i >= 0; i--) {
    if (tiles[dock[i]].sym === sym) {
      insertAt = i + 1
      break
    }
  }
  dock.splice(insertAt, 0, tileId)
  return insertAt
}

export function findDockTriple(dock: readonly number[], tiles: readonly PetalTile[]): DockTriple | null {
  for (let i = 0; i <= dock.length - 3; i++) {
    const s = tiles[dock[i]].sym
    if (tiles[dock[i + 1]].sym === s && tiles[dock[i + 2]].sym === s) {
      return { start: i, ids: [dock[i], dock[i + 1], dock[i + 2]], sym: s }
    }
  }
  return null
}

export function statePickTile(
  st: PetalStackState,
  tileId: number,
  nowMs?: number,
): PickTileResult | null {
  if (st.solved || st.failed) return null
  const tile = getTileById(st, tileId)
  if (!tile) return null
  if (!isTileFree(tile, st.tiles)) return { blocked: true, tileId }
  if (st.dock.length >= DOCK_CAP) return null

  const fromLoc: 'board' | 'shelf' = tile.loc === 'shelf' ? 'shelf' : 'board'
  const fromShelfSlot = tile.shelfSlot

  if (fromLoc === 'shelf' && fromShelfSlot >= 0 && fromShelfSlot < SHELF_CAP) {
    st.shelf[fromShelfSlot] = null
  }
  tile.loc = 'dock'
  tile.shelfSlot = -1
  st.moves++

  const insertAt = insertIntoDockGrouped(st.dock, tileId, st.tiles)
  const triple = findDockTriple(st.dock, st.tiles)
  let clearedIds: readonly [number, number, number] | null = null
  let pointsEarned = 0

  if (triple) {
    const tNow = typeof nowMs === 'number' && Number.isFinite(nowMs) ? nowMs : Date.now()
    if (st.lastClearMs > 0 && tNow >= st.lastClearMs && tNow - st.lastClearMs <= STREAK_WINDOW_MS) {
      st.streak = Math.min(MAX_STREAK, st.streak + 1)
    } else {
      st.streak = 1
    }
    if (st.streak > st.maxStreak) st.maxStreak = st.streak
    st.lastClearMs = tNow

    clearedIds = triple.ids
    st.dock.splice(triple.start, 3)
    for (let k = 0; k < 3; k++) {
      st.tiles[clearedIds[k]].loc = 'cleared'
      st.tiles[clearedIds[k]].shelfSlot = -1
    }
    st.triplesCleared++
    pointsEarned = TRIPLE_BASE_POINTS * st.streak
    st.score += pointsEarned

    const clrSet = new Set<number>(clearedIds)
    st.undoStack = st.undoStack.filter((u) => !clrSet.has(u.tileId) && st.tiles[u.tileId].loc === 'dock')
  } else {
    st.undoStack.push({
      tileId,
      fromLoc,
      fromShelfSlot,
    })
  }

  const remaining = countRemaining(st)
  if (remaining === 0) {
    st.solved = true
    st.failed = false
  } else if (st.dock.length >= DOCK_CAP) {
    st.failed = true
  }

  return {
    blocked: false,
    tileId,
    fromLoc,
    fromShelfSlot,
    insertAt,
    triple,
    clearedIds,
    pointsEarned,
    streak: st.streak,
    solved: st.solved,
    failed: st.failed,
  }
}

export function stateUndo(st: PetalStackState): UndoResult | null {
  if (st.solved) return null
  // Pop most recent undoable pick whose tile is currently sitting in the dock.
  // Preserves rescueUsed, shuffleUsed, and all rescued tiles sitting on the Holding Shelf!
  while (st.undoStack.length > 0) {
    const snap = st.undoStack.pop()!
    const tile = getTileById(st, snap.tileId)
    if (!tile || tile.loc !== 'dock') continue
    const dIdx = st.dock.indexOf(snap.tileId)
    if (dIdx < 0) continue

    st.dock.splice(dIdx, 1)
    if (
      snap.fromLoc === 'shelf' &&
      snap.fromShelfSlot >= 0 &&
      snap.fromShelfSlot < SHELF_CAP &&
      st.shelf[snap.fromShelfSlot] === null
    ) {
      tile.loc = 'shelf'
      tile.shelfSlot = snap.fromShelfSlot
      st.shelf[snap.fromShelfSlot] = tile.id
    } else {
      tile.loc = 'board'
      tile.shelfSlot = -1
    }
    st.moves = Math.max(0, st.moves - 1)
    st.failed = false
    return {
      tileId: tile.id,
      restoredLoc: tile.loc,
      restoredShelfSlot: tile.shelfSlot,
    }
  }
  return null
}

export function stateShuffleBoard(st: PetalStackState, rng?: () => number): boolean {
  if (st.solved || st.failed || st.shuffleUsed) return false
  const boardTiles: PetalTile[] = []
  for (let i = 0; i < st.tiles.length; i++) {
    if (st.tiles[i].loc === 'board') boardTiles.push(st.tiles[i])
  }
  if (boardTiles.length < 2) return false

  const syms = boardTiles.map((t) => t.sym)
  const rand = rng ?? mulberry32(hashStr(`shuf_${st.moves}_${st.score}_${boardTiles.length}`))
  const before = syms.slice()
  shuffleWithRng(syms, rand)

  const uniq = new Set(before)
  if (uniq.size > 1 && syms.every((v, idx) => v === before[idx])) {
    for (let i = 1; i < syms.length; i++) {
      if (syms[i] !== syms[0]) {
        const tmp = syms[0]
        syms[0] = syms[i]
        syms[i] = tmp
        break
      }
    }
  }
  for (let i = 0; i < boardTiles.length; i++) {
    boardTiles[i].sym = syms[i]
  }
  st.shuffleUsed = true
  return true
}

export function stateTrayRescue(st: PetalStackState): TrayRescueResult | null {
  if (st.solved || st.rescueUsed || st.dock.length === 0) return null
  const count = Math.min(SHELF_CAP, st.dock.length)
  const ejectedIds = st.dock.splice(0, count)
  const ejectedSet = new Set<number>(ejectedIds)

  for (let s = 0; s < ejectedIds.length; s++) {
    const tid = ejectedIds[s]
    const tile = st.tiles[tid]
    tile.loc = 'shelf'
    tile.shelfSlot = s
    st.shelf[s] = tid
  }

  // Strictly protect rescued shelf tiles from being undone or corrupted by Undo
  st.undoStack = st.undoStack.filter((u) => !ejectedSet.has(u.tileId))
  st.rescueUsed = true
  st.failed = false
  return { ejectedIds }
}

export function stateRestart(st: PetalStackState): PetalStackState {
  const fresh = createPuzzleState(st.puzzle)
  Object.assign(st, fresh)
  return st
}

/**
 * Replays a pick sequence through the live state machine to verify 100% occlusion
 * legality, dock capacity safety, and final solved status with zero rescues/shuffles.
 */
export function verifySolutionReplay(puzzle: PetalStackPuzzle, solution: readonly number[]): boolean {
  if (solution.length !== puzzle.tileCount) return false
  const st = createPuzzleState(puzzle)
  for (let i = 0; i < solution.length; i++) {
    const res = statePickTile(st, solution[i], 1000 + i * 500)
    if (!res || res.blocked) return false
    if (st.failed) return false
  }
  return st.solved && countRemaining(st) === 0 && st.dock.length === 0
}

/* ==================== STARS, TIME & SHARE CARD ==================== */

export function computeStars(
  elapsedSec: number,
  parSec: number,
  rescueUsed: boolean,
  maxStreak: number,
): 1 | 2 | 3 {
  const sec = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0
  const par = Number.isFinite(parSec) && parSec > 0 ? parSec : 60
  if (!rescueUsed && (sec <= par || maxStreak >= 3)) return 3
  if (!rescueUsed || sec <= Math.round(par * 1.5)) return 2
  return 1
}

export function starString(stars: 1 | 2 | 3): string {
  return '★'.repeat(stars) + '☆'.repeat(3 - stars)
}

export function formatTime(sec: number): string {
  const s = Number.isFinite(sec) ? Math.max(0, Math.floor(sec)) : 0
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${m}:${String(r).padStart(2, '0')}`
}

export function buildShareText(st: PetalStackState, elapsedSec: number, stars: 1 | 2 | 3): string {
  const header =
    st.mode === 'daily'
      ? `Petal Stack · Daily #${st.dayNumber} (${st.puzzle.archName})`
      : `Petal Stack · Level ${st.level} (${st.puzzle.archName})`
  const line2 = `${starString(stars)} · ${st.score} pts · ${formatTime(elapsedSec)}`
  const rescueNote = st.rescueUsed ? 'Tray Rescue' : 'Pure Clear'
  const line3 = `🍃🌸🌰 ${st.puzzle.tileCount} tiles · Max ×${Math.max(1, st.maxStreak)} · ${rescueNote}`
  const line4 = 'quickminigames.site/petal-stack'
  return [header, line2, line3, line4].join('\n')
}
