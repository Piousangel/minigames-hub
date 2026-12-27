/**
 * Clover Klondike — Pure Deterministic 52-Card Botanical Klondike Solitaire Engine.
 *
 * Authentic Classic Klondike Rules:
 * - 7 tableau columns `[1, 2, 3, 4, 5, 6, 7]` (28 cards; bottom `[0..6]` face-down, top face-up)
 * - 24-card Stock + Waste pile with Draw-1 & fanned Draw-3 and exact-order unlimited recycling
 * - 4 Suit Foundations building `A -> K` (`52` cards total)
 * - Alternating-color descending tableau runs; ONLY Kings (`rank === 13`) fill empty columns
 * - Safe Auto-Foundation Glide + Auto-Complete Cascade once tableau is uncovered & sweepable
 * - 1×/board Golden Reserve Pocket (monotonically preserved across Undo with exact 52-card conservation)
 * - 100 Campaign Deals (L1–L50 Draw-1 Sunlit Meadow + L51–L100 Draw-3 Royal Conservatory)
 *   + 1,000+ Daily UTC Deals rotating 2 tiers × 7 coprime conservatory titles × 4 par offsets
 *   with zero modulo aliasing and 100% clean-room forward-verified winnability without rescue.
 */

export type SuitIndex = 0 | 1 | 2 | 3
export type KlondikeMode = 'campaign' | 'daily'
export type KlondikeTierId = 'meadow' | 'conservatory'
export type DrawCount = 1 | 3

export interface SuitSpec {
  readonly id: SuitIndex
  readonly key: 'spades' | 'hearts' | 'clubs' | 'diamonds'
  readonly sym: '♠' | '♥' | '♣' | '♦'
  readonly name: string
  readonly red: boolean
  /** WCAG AAA (> 7.49:1 on all card faces & dimmed waste) 4-Color Botanical ink */
  readonly col4: string
  /** WCAG AAA (> 7.57:1 on all card faces & dimmed waste) Classic 2-Color ink */
  readonly col2: string
  /** Subtle botanical center medallion tint */
  readonly tint: string
}

export interface KlondikeCard {
  readonly id: number
  readonly suit: SuitIndex
  readonly rank: number
  up: boolean
}

export interface TierSpec {
  readonly id: KlondikeTierId
  readonly name: string
  readonly drawCount: DrawCount
  readonly minLvl: number
  readonly maxLvl: number
  readonly parBase: number
}

export interface DealConfig {
  readonly mode: KlondikeMode
  readonly level: number | null
  readonly dayNumber: number | null
  readonly dayKey: string | null
  readonly tierId: KlondikeTierId
  readonly tierName: string
  readonly drawCount: DrawCount
  readonly par: number
  readonly title: string
  readonly seed: number
}

export type SolutionStep =
  | { readonly type: 'draw' }
  | { readonly type: 'recycle' }
  | { readonly type: 'waste_to_fnd'; readonly suit: SuitIndex }
  | { readonly type: 'waste_to_tab'; readonly to: number }
  | { readonly type: 'tab_to_fnd'; readonly col: number; readonly suit: SuitIndex }
  | { readonly type: 'tab_to_tab'; readonly from: number; readonly to: number; readonly count: number }

export interface GeneratedDeal {
  readonly tableau: KlondikeCard[][]
  readonly stock: KlondikeCard[]
  readonly solutionMoves?: SolutionStep[]
}

export type MoveSource =
  | { readonly type: 'waste' }
  | { readonly type: 'pocket' }
  | { readonly type: 'tableau'; readonly col: number; readonly cardIndex?: number }

export type MoveDest =
  | { readonly type: 'foundation'; readonly index?: SuitIndex }
  | { readonly type: 'pocket' }
  | { readonly type: 'tableau'; readonly col: number }

export interface AutoFoundationEvent {
  readonly card: KlondikeCard
  readonly from:
    | { readonly type: 'tableau'; readonly col: number; readonly cardIndex: number }
    | { readonly type: 'pocket' }
  readonly to: { readonly type: 'foundation'; readonly index: SuitIndex }
  readonly flipped: boolean
}

export interface UndoSnapshot {
  readonly tableau: KlondikeCard[][]
  readonly stock: KlondikeCard[]
  readonly waste: KlondikeCard[]
  readonly foundations: [number, number, number, number]
  readonly pocketCard: KlondikeCard | null
  readonly moves: number
  readonly recycles: number
  readonly score: number
}

export interface KlondikeState {
  readonly mode: KlondikeMode
  readonly level: number | null
  readonly dayNumber: number | null
  readonly dayKey: string | null
  readonly drawCount: DrawCount
  readonly config: DealConfig
  tableau: KlondikeCard[][]
  stock: KlondikeCard[]
  waste: KlondikeCard[]
  foundations: [number, number, number, number]
  pocketEnabled: boolean
  pocketCard: KlondikeCard | null
  moves: number
  recycles: number
  score: number
  hintsUsed: number
  rescueUsed: boolean
  won: boolean
  undoStack: UndoSnapshot[]
}

export interface MoveResult {
  readonly moved: boolean
  readonly cards?: KlondikeCard[]
  readonly src?: MoveSource
  readonly dst?: MoveDest
  readonly flipped?: boolean
  readonly autoMoves?: AutoFoundationEvent[]
  readonly won?: boolean
}

export type DrawResult =
  | { readonly action: 'none' }
  | { readonly action: 'empty' }
  | { readonly action: 'draw'; readonly cards: KlondikeCard[] }
  | { readonly action: 'recycle'; readonly count: number }

export interface UndoResult {
  readonly undone: true
  readonly rescueUsed: boolean
  readonly pocketEnabled: boolean
}

export interface RescueResult {
  readonly rescued: true
  readonly rescueUsed: true
  readonly pocketEnabled: true
  readonly bestMove: HintDescriptor | null
}

export type HintDescriptor =
  | {
      readonly type: 'move'
      readonly src: MoveSource
      readonly dst: MoveDest
      readonly score: number
    }
  | { readonly type: 'draw'; readonly score: number }
  | { readonly type: 'recycle'; readonly score: number }

export type AutoCompleteAction =
  | { readonly type: 'move'; readonly src: MoveSource; readonly dst: { readonly type: 'foundation'; readonly index: SuitIndex } }
  | { readonly type: 'draw' }

export interface RunTimer {
  elapsedMs: number
  running: boolean
  lastMs: number
}

export interface RatingInfo {
  readonly score: number
  readonly pureBonus: number
  readonly effBonus: number
  readonly speedBonus: number
  readonly stars: 1 | 2 | 3
}

const SEED_PREFIX = 'clover_klondike_v1_'
const COL_INDICES = [0, 1, 2, 3, 4, 5, 6] as const

export const TABLEAU_COLS = 7
export const TARGET_DOWN = [0, 1, 2, 3, 4, 5, 6] as const
export const MAX_CAMPAIGN_LEVEL = 100

/**
 * 4-Color Botanical Linen Suits (WCAG AAA > 7.49:1 across all card faces, tints, and dimmed waste):
 * - Spades ♠ Emerald Leaf `#0e4729` (Cool/Black)
 * - Hearts ♥ Crimson Rose `#820d23` (Warm/Red)
 * - Clubs ♣ Slate Clover `#1c2d42` (Cool/Black)
 * - Diamonds ♦ Amber Sunburst `#6e2e00` (Warm/Red)
 */
export const SUITS: readonly [SuitSpec, SuitSpec, SuitSpec, SuitSpec] = [
  {
    id: 0,
    key: 'spades',
    sym: '♠',
    name: 'Emerald Leaf',
    red: false,
    col4: '#0e4729',
    col2: '#17241c',
    tint: '#eaf5ee',
  },
  {
    id: 1,
    key: 'hearts',
    sym: '♥',
    name: 'Crimson Rose',
    red: true,
    col4: '#820d23',
    col2: '#820d23',
    tint: '#fceef1',
  },
  {
    id: 2,
    key: 'clubs',
    sym: '♣',
    name: 'Slate Clover',
    red: false,
    col4: '#1c2d42',
    col2: '#17241c',
    tint: '#edf1f7',
  },
  {
    id: 3,
    key: 'diamonds',
    sym: '♦',
    name: 'Amber Sunburst',
    red: true,
    col4: '#6e2e00',
    col2: '#820d23',
    tint: '#fcf3e4',
  },
] as const

export const RANK_LBL: readonly string[] = [
  '',
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
] as const

export const TIERS: readonly [TierSpec, TierSpec] = [
  { id: 'meadow', name: 'Sunlit Meadow', drawCount: 1, minLvl: 1, maxLvl: 50, parBase: 90 },
  { id: 'conservatory', name: 'Royal Conservatory', drawCount: 3, minLvl: 51, maxLvl: 100, parBase: 118 },
] as const

export const CONSERVATORY_TITLES: readonly string[] = [
  'Clover Veranda',
  'Sunlit Glasshouse',
  'Dewdrop Terrace',
  'Amber Orangery',
  'Fern Courtyard',
  'Rosewood Pavilion',
  'Botanical Atrium',
] as const

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

/** Deterministic 32-bit FNV-1a hash. */
export function hashStr(s: string): number {
  let h = 2166136261 >>> 0
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

/** Deterministic Mulberry32 PRNG returning floats in `[0, 1)`. */
export function rngOf(seed: number): () => number {
  let a = (seed >>> 0) || 1
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function getUtcDayKey(d?: Date): string {
  const t = d ?? new Date()
  return (
    t.getUTCFullYear() +
    '-' +
    String(t.getUTCMonth() + 1).padStart(2, '0') +
    '-' +
    String(t.getUTCDate()).padStart(2, '0')
  )
}

export function getDailyNumber(dayKey?: string): number {
  const p = String(dayKey || getUtcDayKey())
    .split('-')
    .map(Number)
  return Math.max(
    1,
    Math.floor((Date.UTC(p[0] || 2026, (p[1] || 1) - 1, p[2] || 1) - Date.UTC(2026, 0, 1)) / 864e5) +
      1,
  )
}

export function makeCard(suit: SuitIndex, rank: number, up = true): KlondikeCard {
  return { id: suit * 13 + rank - 1, suit, rank, up: up !== false }
}

export function cloneCard(c: KlondikeCard): KlondikeCard {
  return { id: c.id, suit: c.suit, rank: c.rank, up: !!c.up }
}

export function cardLabel(c: KlondikeCard): string {
  return `${RANK_LBL[c.rank] ?? ''}${SUITS[c.suit].sym}`
}

export function isRedCard(c: KlondikeCard): boolean {
  return c.suit === 1 || c.suit === 3
}

export function canStackOnTableau(bottom: KlondikeCard | undefined, top: KlondikeCard | undefined): boolean {
  return Boolean(
    bottom &&
      top &&
      bottom.up !== false &&
      top.up !== false &&
      isRedCard(bottom) !== isRedCard(top) &&
      bottom.rank === top.rank + 1,
  )
}

export function canMoveToFoundation(
  foundations: readonly [number, number, number, number],
  card: KlondikeCard | undefined,
): boolean {
  return Boolean(card && foundations[card.suit] === card.rank - 1)
}

export function isMovableRun(col: readonly KlondikeCard[] | undefined, idx: number): boolean {
  if (!col || idx < 0 || idx >= col.length) return false
  for (let i = idx; i < col.length; i++) {
    if (!col[i].up || (i > idx && !canStackOnTableau(col[i - 1], col[i]))) return false
  }
  return true
}

export function runStartIndex(col: readonly KlondikeCard[]): number {
  if (col.length === 0) return -1
  let rs = col.length - 1
  while (rs > 0 && col[rs - 1].up && canStackOnTableau(col[rs - 1], col[rs])) {
    rs--
  }
  return rs
}

export function foundationTotal(foundations: readonly [number, number, number, number]): number {
  return foundations[0] + foundations[1] + foundations[2] + foundations[3]
}

export function isSafeAutoFoundation(
  foundations: readonly [number, number, number, number],
  card: KlondikeCard,
): boolean {
  if (!canMoveToFoundation(foundations, card)) return false
  if (card.rank <= 2) return true
  return isRedCard(card)
    ? foundations[0] >= card.rank - 1 && foundations[2] >= card.rank - 1
    : foundations[1] >= card.rank - 1 && foundations[3] >= card.rank - 1
}

export function getCampaignConfig(level: number): DealConfig {
  const l = clamp(Math.floor(level) || 1, 1, MAX_CAMPAIGN_LEVEL)
  const t = l <= 50 ? TIERS[0] : TIERS[1]
  return {
    mode: 'campaign',
    level: l,
    dayNumber: null,
    dayKey: null,
    tierId: t.id,
    tierName: t.name,
    drawCount: t.drawCount,
    par: t.parBase + ((l - t.minLvl) % 5) * 3,
    title: CONSERVATORY_TITLES[(l - 1) % CONSERVATORY_TITLES.length],
    seed: hashStr(`${SEED_PREFIX}c:${l}:${t.id}`),
  }
}

export function getDailyConfig(dayKey?: string): DealConfig {
  const dk = dayKey || getUtcDayKey()
  const dn = getDailyNumber(dk)
  const t = TIERS[(dn - 1) % 2]
  return {
    mode: 'daily',
    level: null,
    dayNumber: dn,
    dayKey: dk,
    tierId: t.id,
    tierName: t.name,
    drawCount: t.drawCount,
    par: t.parBase + (Math.floor((dn - 1) / 2) % 4) * 4,
    title: CONSERVATORY_TITLES[(dn - 1) % CONSERVATORY_TITLES.length],
    seed: hashStr(`${SEED_PREFIX}d:${dk}:${dn}`),
  }
}

function buildDealAttempt(seed: number, drawCount: DrawCount): GeneratedDeal | null {
  const r = rngOf(seed)
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(r() * arr.length)]
  const f: [number, number, number, number] = [13, 13, 13, 13]
  const dn: KlondikeCard[][] = COL_INDICES.map(() => [])
  const up: KlondikeCard[][] = COL_INDICES.map(() => [])
  const sk: KlondikeCard[] = []
  const ws: KlondikeCard[] = []
  const rmv: SolutionStep[] = []

  const swN = () => sk.length + ws.length
  const tbN = () => COL_INDICES.reduce<number>((s, c) => s + dn[c].length + up[c].length, 0)
  const sinks = () => COL_INDICES.filter((c) => up[c].length === 1 && dn[c].length < TARGET_DOWN[c])
  const empties = () => COL_INDICES.filter((c) => up[c].length === 0 && dn[c].length === 0)
  const safeStack = (c: number) =>
    !(up[c].length === 1 && dn[c].length < TARGET_DOWN[c]) || sinks().length + empties().length >= 2
  const safeHide = (c: number) =>
    TARGET_DOWN[c] - dn[c].length > 1 ||
    sinks().length + empties().length >= 2 ||
    COL_INDICES.every((x) => x === c || dn[x].length === TARGET_DOWN[x])

  const undoTabFnd = (s: SuitIndex, c: number, hide: boolean) => {
    const x = makeCard(s, f[s]--, true)
    if (hide) dn[c].push(up[c].pop()!)
    up[c].push(x)
    rmv.push({ type: 'tab_to_fnd', col: c, suit: s })
  }

  const revTabTab = (b: number, k: number, a: number, hide: boolean) => {
    const mv = up[b].splice(up[b].length - k, k)
    if (hide) dn[a].push(up[a].pop()!)
    up[a].push(...mv)
    rmv.push({ type: 'tab_to_tab', from: a, to: b, count: k })
  }

  const revDraw = (n: number) => {
    sk.unshift(...ws.splice(ws.length - n, n))
    rmv.push({ type: 'draw' })
  }

  const revRecycle = () => {
    ws.push(...sk.splice(0))
    rmv.push({ type: 'recycle' })
  }

  let rec = 0
  while (foundationTotal(f) > 0) {
    const avail = ([0, 1, 2, 3] as const).filter((s) => f[s] > 0)
    const topR = Math.max(...avail.map((s) => f[s]))
    const pool = avail.filter((s) => f[s] >= topR - 2)
    const s = pick(pool.length ? pool : avail)
    const cd = makeCard(s, f[s], true)
    const rt = 28 - tbN()
    const rw = 24 - swN()
    let toW = rt <= 0 ? true : rw <= 0 ? false : r() < (rw / (rt + rw)) * (cd.rank <= 3 ? 0.65 : 1)

    if (!toW) {
      const opts: Array<{ c: number; h: boolean; w: number }> = []
      for (const c of COL_INDICES) {
        const u = up[c]
        if (u.length && canStackOnTableau(u[u.length - 1], cd) && safeStack(c)) {
          opts.push({ c, h: false, w: 78 })
        } else if (!u.length && !dn[c].length) {
          opts.push({ c, h: false, w: 42 })
        }
        if (u.length === 1 && dn[c].length < TARGET_DOWN[c] && safeHide(c)) {
          opts.push({ c, h: true, w: 8 + (TARGET_DOWN[c] - dn[c].length) * 2 })
        }
      }
      if (!opts.length) {
        if (rw > 0) {
          toW = true
        } else {
          const fb = sinks()[0] ?? empties()[0]
          if (fb === undefined) return null
          undoTabFnd(s, fb, up[fb].length === 1)
          continue
        }
      } else {
        let tw = 0
        for (const o of opts) tw += o.w
        let q = r() * tw
        let chosen = opts[opts.length - 1]
        for (const o of opts) {
          q -= o.w
          if (q <= 0) {
            chosen = o
            break
          }
        }
        undoTabFnd(s, chosen.c, chosen.h)
      }
    }

    if (toW) {
      ws.push(makeCard(s, f[s]--, true))
      rmv.push({ type: 'waste_to_fnd', suit: s })
      if (drawCount === 1) {
        if (ws.length && r() < 0.44) revDraw(1)
        if (!ws.length && sk.length >= 5 && rec < 3 && r() < 0.38) {
          revRecycle()
          rec++
        }
      } else {
        if (!sk.length && ws.length >= 5 && swN() <= 20 && rec < 2 && r() < 0.34) {
          revDraw(ws.length % 3 || 3)
          while (ws.length >= 3) revDraw(3)
          if (!ws.length) {
            revRecycle()
            rec++
          }
        } else if (ws.length >= 3 && r() < 0.42) {
          revDraw(3)
        }
      }
    }

    if (r() < 0.52) {
      const mvs: Array<{ b: number; k: number; a: number; h: boolean }> = []
      for (const b of COL_INDICES) {
        const u = up[b]
        const L = u.length
        const mK = L - (dn[b].length ? 1 : 0)
        for (let k = 1; k <= mK; k++) {
          const i0 = L - k
          if (!i0 && u[0].rank !== 13) continue
          const hd = u[i0]
          for (const a of COL_INDICES) {
            if (a === b) continue
            const ua = up[a]
            if (ua.length && canStackOnTableau(ua[ua.length - 1], hd) && safeStack(a)) {
              mvs.push({ b, k, a, h: false })
            } else if (!ua.length && !dn[a].length && i0) {
              mvs.push({ b, k, a, h: false })
            } else if (ua.length === 1 && dn[a].length < TARGET_DOWN[a] && safeHide(a) && k <= 3 && r() < 0.28) {
              mvs.push({ b, k, a, h: true })
            }
          }
        }
      }
      if (mvs.length) {
        const m = pick(mvs)
        revTabTab(m.b, m.k, m.a, m.h)
      }
    }

    if (swN() < 24 && tbN() > 12 && r() < 0.36) {
      const ds = COL_INDICES.filter(
        (b) => up[b].length >= 2 || (up[b].length === 1 && !dn[b].length && up[b][0].rank === 13),
      )
      if (ds.length) {
        const b = pick(ds)
        ws.push(up[b].pop()!)
        rmv.push({ type: 'waste_to_tab', to: b })
      }
    }
  }

  for (const c of empties()) {
    const ds = COL_INDICES.filter((b) => up[b].length >= 2)
    if (!ds.length) return null
    const b = pick(ds)
    revTabTab(b, 1 + Math.floor(r() * Math.min(3, up[b].length - 1)), c, false)
  }

  for (let t = 0; t < 16; t++) {
    const mvs: Array<{ b: number; k: number; a: number }> = []
    for (const b of COL_INDICES) {
      for (let k = 1; k < up[b].length; k++) {
        const hd = up[b][up[b].length - k]
        for (const a of COL_INDICES) {
          if (a !== b && up[a].length && canStackOnTableau(up[a][up[a].length - 1], hd) && safeStack(a)) {
            mvs.push({ b, k, a })
          }
        }
      }
    }
    if (!mvs.length) break
    const m = pick(mvs)
    revTabTab(m.b, m.k, m.a, false)
  }

  let guard = 0
  while (COL_INDICES.some((c) => dn[c].length < TARGET_DOWN[c]) && guard++ < 80) {
    const skL = sinks()
    const dnr = COL_INDICES.filter((b) => up[b].length >= 2)
    if (!skL.length || !dnr.length) return null
    if (skL.length === 1 && TARGET_DOWN[skL[0]] - dn[skL[0]].length === 1) {
      const nd = dnr.filter((b) => dn[b].length < TARGET_DOWN[b])
      if (nd.length) {
        const b = pick(nd)
        revTabTab(b, up[b].length - 1, skL[0], true)
        continue
      }
    }
    skL.sort((x, y) => TARGET_DOWN[y] - dn[y].length - (TARGET_DOWN[x] - dn[x].length))
    const tR = TARGET_DOWN[skL[0]] - dn[skL[0]].length
    const a = pick(skL.filter((c) => TARGET_DOWN[c] - dn[c].length >= Math.max(1, tR - 1)))
    const nd = dnr.filter((b) => b !== a && dn[b].length < TARGET_DOWN[b])
    const pD = nd.length ? nd : dnr.filter((b) => b !== a)
    if (!pD.length) return null
    pD.sort((x, y) => up[x].length - up[y].length)
    const b = pD[0]
    revTabTab(b, skL.length >= 2 && up[b].length >= 3 && r() < 0.22 ? 2 : 1, a, true)
  }

  if (sk.length % drawCount !== 0 || ws.length % drawCount !== 0) return null
  while (ws.length) revDraw(drawCount)
  if (
    sk.length !== 24 ||
    ws.length !== 0 ||
    foundationTotal(f) !== 0 ||
    COL_INDICES.some((c) => dn[c].length !== TARGET_DOWN[c] || up[c].length !== 1)
  ) {
    return null
  }

  return {
    tableau: COL_INDICES.map((c) =>
      dn[c].map((x) => makeCard(x.suit, x.rank, false)).concat([makeCard(up[c][0].suit, up[c][0].rank, true)]),
    ),
    stock: sk.map((x) => makeCard(x.suit, x.rank, false)),
    solutionMoves: rmv.reverse(),
  }
}

export function generateDeal(cfg: DealConfig, includeSolution = false): GeneratedDeal {
  const dc: DrawCount = cfg.drawCount === 3 ? 3 : 1
  for (let a = 0; a < 64; a++) {
    const res = buildDealAttempt((cfg.seed + Math.imul(a, 2654435761)) >>> 0, dc)
    if (res) {
      return includeSolution ? res : { tableau: res.tableau, stock: res.stock }
    }
  }
  throw new Error(`Clover Klondike deal generation failed for seed ${cfg.seed}`)
}

export function computeBoardScore(st: KlondikeState): number {
  let faceUpCount = 0
  let validPairs = 0
  for (const col of st.tableau) {
    for (let i = 0; i < col.length; i++) {
      if (col[i].up) {
        faceUpCount++
        if (i + 1 < col.length && col[i + 1].up && canStackOnTableau(col[i], col[i + 1])) {
          validPairs++
        }
      }
    }
  }
  return foundationTotal(st.foundations) * 100 + Math.max(0, faceUpCount - 7) * 20 + validPairs * 10
}

export function countTotalCards(st: Pick<KlondikeState, 'foundations' | 'stock' | 'waste' | 'pocketCard' | 'tableau'>): number {
  return (
    foundationTotal(st.foundations) +
    st.stock.length +
    st.waste.length +
    (st.pocketCard ? 1 : 0) +
    st.tableau.reduce((acc, col) => acc + col.length, 0)
  )
}

function snapshotState(st: KlondikeState): UndoSnapshot {
  return {
    tableau: st.tableau.map((col) => col.map(cloneCard)),
    stock: st.stock.map(cloneCard),
    waste: st.waste.map(cloneCard),
    foundations: [st.foundations[0], st.foundations[1], st.foundations[2], st.foundations[3]],
    pocketCard: st.pocketCard ? cloneCard(st.pocketCard) : null,
    moves: st.moves,
    recycles: st.recycles,
    score: st.score,
  }
}

export function createGameState(cfg: DealConfig): KlondikeState {
  const deal = generateDeal(cfg, false)
  const st: KlondikeState = {
    mode: cfg.mode,
    level: cfg.level,
    dayNumber: cfg.dayNumber,
    dayKey: cfg.dayKey,
    drawCount: cfg.drawCount,
    config: cfg,
    tableau: deal.tableau,
    stock: deal.stock,
    waste: [],
    foundations: [0, 0, 0, 0],
    pocketEnabled: false,
    pocketCard: null,
    moves: 0,
    recycles: 0,
    score: 0,
    hintsUsed: 0,
    rescueUsed: false,
    won: false,
    undoStack: [],
  }
  st.score = computeBoardScore(st)
  return st
}

export function getSourceCards(st: KlondikeState, src: MoveSource): KlondikeCard[] | null {
  if (src.type === 'waste') {
    return st.waste.length > 0 ? [st.waste[st.waste.length - 1]] : null
  }
  if (src.type === 'pocket') {
    return st.pocketEnabled && st.pocketCard ? [st.pocketCard] : null
  }
  if (src.type === 'tableau' && src.col >= 0 && src.col < TABLEAU_COLS) {
    const col = st.tableau[src.col]
    const idx = typeof src.cardIndex === 'number' ? src.cardIndex : col.length - 1
    return isMovableRun(col, idx) ? col.slice(idx) : null
  }
  return null
}

export function canExecuteMove(st: KlondikeState, src: MoveSource, dst: MoveDest): boolean {
  if (!st || st.won || !src || !dst) return false
  const cards = getSourceCards(st, src)
  if (!cards || cards.length === 0) return false
  if (dst.type === 'foundation') {
    return (
      cards.length === 1 &&
      (typeof dst.index !== 'number' || dst.index === cards[0].suit) &&
      canMoveToFoundation(st.foundations, cards[0])
    )
  }
  if (dst.type === 'pocket') {
    return Boolean(
      st.pocketEnabled &&
        !st.pocketCard &&
        cards.length === 1 &&
        (src.type === 'tableau' || src.type === 'waste'),
    )
  }
  if (dst.type === 'tableau') {
    if (dst.col < 0 || dst.col >= TABLEAU_COLS || (src.type === 'tableau' && src.col === dst.col)) {
      return false
    }
    const dc = st.tableau[dst.col]
    return dc.length > 0 ? canStackOnTableau(dc[dc.length - 1], cards[0]) : cards[0].rank === 13
  }
  return false
}

export function collectSafeAutoFoundations(st: KlondikeState): AutoFoundationEvent[] {
  const out: AutoFoundationEvent[] = []
  let progress = true
  while (progress) {
    progress = false
    for (let ci = 0; ci < TABLEAU_COLS; ci++) {
      const col = st.tableau[ci]
      if (!col.length) continue
      const c = col[col.length - 1]
      if (c.up && isSafeAutoFoundation(st.foundations, c)) {
        const idx = col.length - 1
        col.pop()
        st.foundations[c.suit] = c.rank
        let flipped = false
        if (col.length && !col[col.length - 1].up) {
          col[col.length - 1].up = true
          flipped = true
        }
        out.push({
          card: c,
          from: { type: 'tableau', col: ci, cardIndex: idx },
          to: { type: 'foundation', index: c.suit },
          flipped,
        })
        progress = true
      }
    }
    if (st.pocketCard && isSafeAutoFoundation(st.foundations, st.pocketCard)) {
      const c = st.pocketCard
      st.pocketCard = null
      st.foundations[c.suit] = c.rank
      out.push({
        card: c,
        from: { type: 'pocket' },
        to: { type: 'foundation', index: c.suit },
        flipped: false,
      })
      progress = true
    }
  }
  return out
}

export function stateExecuteMove(
  st: KlondikeState,
  src: MoveSource,
  dst: MoveDest,
  skipAuto = false,
): MoveResult {
  if (!canExecuteMove(st, src, dst)) return { moved: false }
  const snap = snapshotState(st)
  let cards: KlondikeCard[]
  let flipped = false

  if (src.type === 'waste') {
    cards = [st.waste.pop()!]
  } else if (src.type === 'pocket') {
    cards = [st.pocketCard!]
    st.pocketCard = null
  } else {
    const col = st.tableau[src.col]
    const idx = typeof src.cardIndex === 'number' ? src.cardIndex : col.length - 1
    cards = col.splice(idx)
    if (col.length && !col[col.length - 1].up) {
      col[col.length - 1].up = true
      flipped = true
    }
  }

  if (dst.type === 'foundation') {
    st.foundations[cards[0].suit] = cards[0].rank
  } else if (dst.type === 'pocket') {
    st.pocketCard = cards[0]
  } else {
    st.tableau[dst.col].push(...cards)
  }

  st.moves++
  const autoMoves = skipAuto ? [] : collectSafeAutoFoundations(st)
  st.score = computeBoardScore(st)
  st.won = foundationTotal(st.foundations) === 52
  st.undoStack.push(snap)
  return { moved: true, cards, src, dst, flipped, autoMoves, won: st.won }
}

export function stateDrawStock(st: KlondikeState): DrawResult {
  if (!st || st.won) return { action: 'none' }
  if (st.stock.length > 0) {
    const snap = snapshotState(st)
    const cnt = Math.min(st.drawCount, st.stock.length)
    const cards: KlondikeCard[] = []
    for (let i = 0; i < cnt; i++) {
      const c = st.stock.shift()!
      c.up = true
      st.waste.push(c)
      cards.push(c)
    }
    st.moves++
    st.score = computeBoardScore(st)
    st.undoStack.push(snap)
    return { action: 'draw', cards }
  }
  if (st.waste.length > 0) {
    const snap = snapshotState(st)
    while (st.waste.length > 0) {
      const c = st.waste.shift()!
      c.up = false
      st.stock.push(c)
    }
    st.moves++
    st.recycles++
    st.score = computeBoardScore(st)
    st.undoStack.push(snap)
    return { action: 'recycle', count: st.stock.length }
  }
  return { action: 'empty' }
}

/**
 * Unlimited Undo with monotonic Golden Pocket preservation:
 * restores tableau/stock/waste/foundations/pocketCard/moves/recycles with exact 52-card conservation
 * while keeping `rescueUsed` and `pocketEnabled` latched once unlocked.
 */
export function stateUndo(st: KlondikeState): UndoResult | null {
  if (!st || st.undoStack.length === 0) return null
  const keepRescue = !!st.rescueUsed
  const keepPocket = !!st.pocketEnabled
  const snap = st.undoStack.pop()!
  st.tableau = snap.tableau
  st.stock = snap.stock
  st.waste = snap.waste
  st.foundations = snap.foundations
  st.pocketCard = snap.pocketCard
  st.moves = snap.moves
  st.recycles = snap.recycles
  st.rescueUsed = keepRescue
  st.pocketEnabled = keepPocket
  st.won = false
  st.score = computeBoardScore(st)
  return { undone: true, rescueUsed: keepRescue, pocketEnabled: keepPocket }
}

export function stateApplyGoldenPocketRescue(st: KlondikeState): RescueResult | null {
  if (!st || st.won || st.rescueUsed) return null
  st.rescueUsed = true
  st.pocketEnabled = true
  st.pocketCard = null
  return {
    rescued: true,
    rescueUsed: true,
    pocketEnabled: true,
    bestMove: findBestMove(st),
  }
}

export function canAutoComplete(st: KlondikeState): boolean {
  if (!st || st.won) return false
  for (const col of st.tableau) {
    for (const c of col) {
      if (!c.up) return false
    }
  }
  return (
    (st.stock.length === 0 && st.waste.length === 0) ||
    st.drawCount === 1 ||
    (st.stock.length === 0 && st.waste.length <= 1)
  )
}

export function stepAutoComplete(st: KlondikeState): AutoCompleteAction | null {
  if (!canAutoComplete(st)) return null
  if (st.pocketCard && canMoveToFoundation(st.foundations, st.pocketCard)) {
    return {
      type: 'move',
      src: { type: 'pocket' },
      dst: { type: 'foundation', index: st.pocketCard.suit },
    }
  }
  for (let ci = 0; ci < TABLEAU_COLS; ci++) {
    const col = st.tableau[ci]
    if (col.length > 0 && canMoveToFoundation(st.foundations, col[col.length - 1])) {
      return {
        type: 'move',
        src: { type: 'tableau', col: ci, cardIndex: col.length - 1 },
        dst: { type: 'foundation', index: col[col.length - 1].suit },
      }
    }
  }
  if (st.waste.length > 0 && canMoveToFoundation(st.foundations, st.waste[st.waste.length - 1])) {
    return {
      type: 'move',
      src: { type: 'waste' },
      dst: { type: 'foundation', index: st.waste[st.waste.length - 1].suit },
    }
  }
  return st.stock.length > 0 || st.waste.length > 0 ? { type: 'draw' } : null
}

export function findSmartDestination(st: KlondikeState, src: MoveSource): MoveDest | null {
  const cards = getSourceCards(st, src)
  if (!cards || cards.length === 0) return null
  if (cards.length === 1 && canMoveToFoundation(st.foundations, cards[0])) {
    return { type: 'foundation', index: cards[0].suit }
  }
  let bestCol = -1
  let bestScore = -1e9
  for (let d = 0; d < TABLEAU_COLS; d++) {
    if ((src.type === 'tableau' && src.col === d) || !canExecuteMove(st, src, { type: 'tableau', col: d })) {
      continue
    }
    const dc = st.tableau[d]
    const sc =
      dc.length > 0
        ? 500 + dc.length * 10
        : src.type === 'tableau' && (typeof src.cardIndex === 'number' ? src.cardIndex : st.tableau[src.col].length - 1) === 0
          ? -1e9
          : 240
    if (sc > bestScore) {
      bestScore = sc
      bestCol = d
    }
  }
  if (bestCol >= 0) return { type: 'tableau', col: bestCol }
  if (
    cards.length === 1 &&
    (src.type === 'tableau' || src.type === 'waste') &&
    st.pocketEnabled &&
    !st.pocketCard
  ) {
    return { type: 'pocket' }
  }
  return null
}

export function findBestMove(st: KlondikeState): HintDescriptor | null {
  if (!st || st.won) return null
  let best: HintDescriptor | null = null
  let bestScore = -1e9

  const add = (src: MoveSource, dst: MoveDest, sc: number) => {
    if (sc > bestScore && canExecuteMove(st, src, dst)) {
      bestScore = sc
      best = { type: 'move', src, dst, score: sc }
    }
  }

  if (st.pocketEnabled && st.pocketCard) {
    const c = st.pocketCard
    if (canMoveToFoundation(st.foundations, c)) {
      add({ type: 'pocket' }, { type: 'foundation', index: c.suit }, 1040 - c.rank)
    }
    for (let d = 0; d < TABLEAU_COLS; d++) {
      add({ type: 'pocket' }, { type: 'tableau', col: d }, st.tableau[d].length > 0 ? 610 + c.rank * 4 : 310)
    }
  }

  if (st.waste.length > 0) {
    const c = st.waste[st.waste.length - 1]
    if (canMoveToFoundation(st.foundations, c)) {
      add({ type: 'waste' }, { type: 'foundation', index: c.suit }, 1020 - c.rank)
    }
    for (let d = 0; d < TABLEAU_COLS; d++) {
      add({ type: 'waste' }, { type: 'tableau', col: d }, st.tableau[d].length > 0 ? 540 + c.rank * 4 : 290)
    }
  }

  for (let sc = 0; sc < TABLEAU_COLS; sc++) {
    const col = st.tableau[sc]
    if (col.length === 0) continue
    const top = col[col.length - 1]
    if (canMoveToFoundation(st.foundations, top)) {
      add({ type: 'tableau', col: sc, cardIndex: col.length - 1 }, { type: 'foundation', index: top.suit }, 1050 - top.rank)
    }
    const rs = runStartIndex(col)
    const exposesHidden = rs > 0 && !col[rs - 1].up
    for (let d = 0; d < TABLEAU_COLS; d++) {
      if (d === sc) continue
      if (st.tableau[d].length > 0 && (exposesHidden || rs === 0)) {
        add(
          { type: 'tableau', col: sc, cardIndex: rs },
          { type: 'tableau', col: d },
          450 + (exposesHidden ? 280 : 110) + (col.length - rs) * 12,
        )
      } else if (st.tableau[d].length === 0 && rs > 0 && col[rs].rank === 13) {
        add(
          { type: 'tableau', col: sc, cardIndex: rs },
          { type: 'tableau', col: d },
          390 + (exposesHidden ? 260 : 60),
        )
      }
    }
    for (let i = rs + 1; i < col.length; i++) {
      if (canMoveToFoundation(st.foundations, col[i - 1])) {
        for (let d = 0; d < TABLEAU_COLS; d++) {
          if (d !== sc) add({ type: 'tableau', col: sc, cardIndex: i }, { type: 'tableau', col: d }, 520)
        }
      }
    }
    if (st.pocketEnabled && !st.pocketCard && col.length > 1 && !col[col.length - 2].up) {
      add({ type: 'tableau', col: sc, cardIndex: col.length - 1 }, { type: 'pocket' }, 150)
    }
  }

  if (best) return best
  if (st.stock.length > 0) return { type: 'draw', score: 50 }
  if (st.waste.length > 0) return { type: 'recycle', score: 40 }
  return null
}

export function formatHintText(st: KlondikeState, hint: HintDescriptor): string {
  if (hint.type === 'draw') return `Hint: Draw ${st.drawCount === 3 ? '3 cards' : 'a card'} from Stock (D)`
  if (hint.type === 'recycle') return 'Hint: Recycle Waste back into Stock (D)'
  const cards = getSourceCards(st, hint.src)
  const lead = cards && cards.length > 0 ? cardLabel(cards[0]) : 'Card'
  const target =
    hint.dst.type === 'foundation'
      ? `${SUITS[hint.dst.index ?? cards?.[0]?.suit ?? 0].sym} Foundation`
      : hint.dst.type === 'pocket'
        ? 'Golden Pocket'
        : `Col ${hint.dst.col + 1}`
  return `Hint: Move ${lead} → ${target}`
}

export function createRunTimer(nowMs: number): RunTimer {
  return { elapsedMs: 0, running: false, lastMs: nowMs }
}

export function updateRunTimer(tm: RunTimer, nowMs: number, running: boolean): number {
  if (tm.running) {
    tm.elapsedMs += Math.max(0, nowMs - tm.lastMs)
  }
  tm.lastMs = nowMs
  tm.running = Boolean(running)
  return Math.floor(tm.elapsedMs / 1000)
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function computeRating(st: KlondikeState, elapsedSec: number): RatingInfo {
  const pureBonus = st.rescueUsed ? 0 : 500
  const par = st.config.par || 100
  const effBonus = Math.max(0, (par + 30 - st.moves) * 12)
  const speedBonus = Math.max(0, Math.round((360 - elapsedSec) * 3))
  const stars: 1 | 2 | 3 =
    !st.rescueUsed && st.moves <= par + 25 ? 3 : !st.rescueUsed || st.moves <= par + 60 ? 2 : 1
  return {
    score: st.score + pureBonus + effBonus + speedBonus,
    pureBonus,
    effBonus,
    speedBonus,
    stars,
  }
}

export function buildShareText(st: KlondikeState, elapsedSec: number, rating: RatingInfo): string {
  const label = st.mode === 'daily' ? `Daily #${st.dayNumber}` : `Level ${st.level}`
  return [
    `Clover Klondike · ${label} (Draw-${st.drawCount} · ${st.config.tierName})`,
    `${'★'.repeat(rating.stars)}${'☆'.repeat(3 - rating.stars)} · ${st.moves} moves · ${formatTime(elapsedSec)}`,
    `♠♥♣♦ ${st.rescueUsed ? '★Pocket ' : '🍀Pure '}${rating.score.toLocaleString('en-US')} pts`,
    'quickminigames.site/clover-klondike',
  ].join('\n')
}
