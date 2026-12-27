import { describe, expect, it } from 'vitest'
import {
  GARDEN_TITLES,
  MAX_CAMPAIGN_LEVEL,
  SUITS,
  TIERS,
  buildShareText,
  canExecuteMove,
  canMoveToFoundation,
  canStackOnCascade,
  collectSafeAutoFoundations,
  computeRating,
  createGameState,
  createRunTimer,
  findBestMove,
  findSmartDestination,
  formatTime,
  foundationTotal,
  getCampaignConfig,
  getDailyConfig,
  getMaxSupermove,
  getUtcDayKey,
  isSafeAutoFoundation,
  makeCard,
  stateApplyGoldCellRescue,
  stateExecuteMove,
  stateUndo,
  updateRunTimer,
  type FreecellCard,
  type FreecellState,
  type MoveDest,
  type MoveSource,
} from './meadowFreecell'

// --- Independent Automated FreeCell Best-First Solver (4 standard FreeCells, zero 5th-cell rescue) ---

interface HeapNode {
  readonly f: number
  readonly depth: number
  readonly idx: number
  readonly state: CompactState
}

interface CompactState {
  cascades: FreecellCard[][]
  freecells: (FreecellCard | null)[]
  foundations: [number, number, number, number]
  maxFreecells: number
  won: boolean
}

interface SolverWeights {
  readonly rem: number
  readonly bur: number
  readonly brk: number
  readonly ord: number
  readonly ef: number
  readonly ec: number
  readonly d: number
}

interface SolverMove {
  readonly src: MoveSource
  readonly dst: MoveDest
}

class MinHeap {
  private a: HeapNode[] = []
  get size(): number {
    return this.a.length
  }
  push(x: HeapNode): void {
    const a = this.a
    a.push(x)
    let i = a.length - 1
    while (i > 0) {
      const p = (i - 1) >> 1
      if (a[p].f <= a[i].f) break
      const t = a[p]
      a[p] = a[i]
      a[i] = t
      i = p
    }
  }
  pop(): HeapNode | null {
    const a = this.a
    if (a.length === 0) return null
    const top = a[0]
    const last = a.pop()!
    if (a.length > 0) {
      a[0] = last
      let i = 0
      const n = a.length
      while (true) {
        const l = (i << 1) + 1
        const r = l + 1
        let m = i
        if (l < n && a[l].f < a[m].f) m = l
        if (r < n && a[r].f < a[m].f) m = r
        if (m === i) break
        const t = a[i]
        a[i] = a[m]
        a[m] = t
        i = m
      }
    }
    return top
  }
}

function canonicalKey(
  cascades: readonly (readonly FreecellCard[])[],
  freecells: readonly (FreecellCard | null)[],
  foundations: readonly number[],
): string {
  const fc: number[] = []
  for (let i = 0; i < freecells.length; i++) {
    fc.push(freecells[i] ? freecells[i]!.id : -1)
  }
  fc.sort((a, b) => a - b)
  const cols = new Array<string>(8)
  for (let c = 0; c < 8; c++) {
    const col = cascades[c]
    let s = ''
    for (let i = 0; i < col.length; i++) s += (i ? ',' : '') + col[i].id
    cols[c] = s
  }
  cols.sort()
  return `${foundations[0]},${foundations[1]},${foundations[2]},${foundations[3]}|${fc.join(',')}|${cols.join(';')}`
}

function evalHeuristic(
  cascades: readonly (readonly FreecellCard[])[],
  freecells: readonly (FreecellCard | null)[],
  foundations: readonly number[],
  w: SolverWeights,
): number {
  const rem = 52 - (foundations[0] + foundations[1] + foundations[2] + foundations[3])
  if (rem === 0) return 0
  let emptyFree = 0
  let emptyCasc = 0
  let ordered = 0
  let buried = 0
  let seqBreaks = 0
  for (let i = 0; i < freecells.length; i++) {
    if (freecells[i] === null) emptyFree++
  }
  for (let c = 0; c < 8; c++) {
    const col = cascades[c]
    const len = col.length
    if (len === 0) {
      emptyCasc++
      continue
    }
    for (let i = 0; i < len; i++) {
      const card = col[i]
      if (i < len - 1) {
        if (canStackOnCascade(card, col[i + 1])) ordered++
        else seqBreaks++
      }
      const need = foundations[card.suit] + 1
      if (card.rank === need) buried += len - 1 - i
      else if (card.rank === need + 1) buried += (len - 1 - i) * 0.45
    }
  }
  return (
    rem * w.rem +
    buried * w.bur +
    seqBreaks * w.brk -
    ordered * w.ord -
    emptyFree * w.ef -
    emptyCasc * w.ec
  )
}

function cloneCompact(
  cascades: readonly (readonly FreecellCard[])[],
  freecells: readonly (FreecellCard | null)[],
  foundations: readonly number[],
): CompactState {
  return {
    cascades: cascades.map((col) => col.slice()),
    freecells: freecells.slice(),
    foundations: [foundations[0], foundations[1], foundations[2], foundations[3]],
    maxFreecells: freecells.length,
    won: false,
  }
}

function solveFreeCellPass(
  initialState: Pick<FreecellState, 'cascades' | 'freecells' | 'foundations'>,
  maxNodes: number,
  w: SolverWeights,
): { solved: boolean; moves: SolverMove[] | null; expanded: number } {
  const root = cloneCompact(initialState.cascades, initialState.freecells, initialState.foundations)
  collectSafeAutoFoundations(root)
  if (foundationTotal(root.foundations) === 52) return { solved: true, moves: [], expanded: 0 }

  const heap = new MinHeap()
  const visited = new Set<string>()
  const nodes: Array<{ parent: number; move: SolverMove | null }> = []
  visited.add(canonicalKey(root.cascades, root.freecells, root.foundations))
  nodes.push({ parent: -1, move: null })
  heap.push({
    f: evalHeuristic(root.cascades, root.freecells, root.foundations, w),
    depth: 0,
    idx: 0,
    state: root,
  })

  let expanded = 0
  while (heap.size > 0 && expanded < maxNodes) {
    const cur = heap.pop()!
    expanded++
    const st = cur.state

    const moves: SolverMove[] = []
    const firstEmptyFc = st.freecells.indexOf(null)
    let firstEmptyCol = -1
    for (let c = 0; c < 8; c++) {
      if (st.cascades[c].length === 0) {
        firstEmptyCol = c
        break
      }
    }

    for (let f = 0; f < st.freecells.length; f++) {
      const card = st.freecells[f]
      if (!card) continue
      if (canMoveToFoundation(st.foundations, card)) {
        moves.push({ src: { type: 'freecell', index: f }, dst: { type: 'foundation', index: card.suit } })
      }
      for (let dc = 0; dc < 8; dc++) {
        const dCol = st.cascades[dc]
        if (dCol.length > 0 && canStackOnCascade(dCol[dCol.length - 1], card)) {
          moves.push({ src: { type: 'freecell', index: f }, dst: { type: 'cascade', index: dc } })
        }
      }
      if (firstEmptyCol >= 0) {
        moves.push({ src: { type: 'freecell', index: f }, dst: { type: 'cascade', index: firstEmptyCol } })
      }
    }

    const capNonEmpty = getMaxSupermove(st, -1)
    const capEmpty = firstEmptyCol >= 0 ? getMaxSupermove(st, firstEmptyCol) : 0
    for (let sc = 0; sc < 8; sc++) {
      const col = st.cascades[sc]
      if (col.length === 0) continue
      const top = col[col.length - 1]
      if (canMoveToFoundation(st.foundations, top)) {
        moves.push({
          src: { type: 'cascade', index: sc, cardIndex: col.length - 1 },
          dst: { type: 'foundation', index: top.suit },
        })
      }

      let runStart = col.length - 1
      while (runStart > 0 && canStackOnCascade(col[runStart - 1], col[runStart])) runStart--
      for (let idx = runStart; idx < col.length; idx++) {
        const runLen = col.length - idx
        const head = col[idx]
        for (let dc = 0; dc < 8; dc++) {
          if (dc === sc) continue
          const dCol = st.cascades[dc]
          if (dCol.length > 0 && runLen <= capNonEmpty && canStackOnCascade(dCol[dCol.length - 1], head)) {
            moves.push({
              src: { type: 'cascade', index: sc, cardIndex: idx },
              dst: { type: 'cascade', index: dc },
            })
          }
        }
        if (firstEmptyCol >= 0 && idx > 0 && runLen <= capEmpty) {
          moves.push({
            src: { type: 'cascade', index: sc, cardIndex: idx },
            dst: { type: 'cascade', index: firstEmptyCol },
          })
        }
      }
      if (firstEmptyFc >= 0) {
        moves.push({
          src: { type: 'cascade', index: sc, cardIndex: col.length - 1 },
          dst: { type: 'freecell', index: firstEmptyFc },
        })
      }
    }

    for (let m = 0; m < moves.length; m++) {
      const mv = moves[m]
      const nxt = cloneCompact(st.cascades, st.freecells, st.foundations)
      let moved: FreecellCard[]
      if (mv.src.type === 'freecell') {
        moved = [nxt.freecells[mv.src.index]!]
        nxt.freecells[mv.src.index] = null
      } else {
        moved = nxt.cascades[mv.src.index].splice(mv.src.cardIndex ?? nxt.cascades[mv.src.index].length - 1)
      }
      if (mv.dst.type === 'foundation') nxt.foundations[moved[0].suit] = moved[0].rank
      else if (mv.dst.type === 'freecell') nxt.freecells[mv.dst.index] = moved[0]
      else for (let k = 0; k < moved.length; k++) nxt.cascades[mv.dst.index].push(moved[k])

      collectSafeAutoFoundations(nxt)
      const nodeIdx = nodes.length
      if (foundationTotal(nxt.foundations) === 52) {
        const pathMoves: SolverMove[] = [mv]
        let p = cur.idx
        while (p > 0) {
          pathMoves.push(nodes[p].move!)
          p = nodes[p].parent
        }
        pathMoves.reverse()
        return { solved: true, moves: pathMoves, expanded }
      }

      const key = canonicalKey(nxt.cascades, nxt.freecells, nxt.foundations)
      if (visited.has(key)) continue
      visited.add(key)
      nodes.push({ parent: cur.idx, move: mv })
      const h = evalHeuristic(nxt.cascades, nxt.freecells, nxt.foundations, w)
      heap.push({ f: h + (cur.depth + 1) * w.d, depth: cur.depth + 1, idx: nodeIdx, state: nxt })
    }
  }
  return { solved: false, moves: null, expanded }
}

const SOLVER_PASSES: readonly { max: number; w: SolverWeights }[] = [
  { max: 3500, w: { rem: 12, bur: 4.2, brk: 0, ord: 1.9, ef: 2.4, ec: 4.2, d: 0.35 } },
  { max: 12000, w: { rem: 10, bur: 6.0, brk: 1.8, ord: 1.0, ef: 4.0, ec: 8.5, d: 0.15 } },
  { max: 35000, w: { rem: 8, bur: 2.0, brk: 3.2, ord: 2.2, ef: 6.0, ec: 14.0, d: 0.04 } },
  { max: 45000, w: { rem: 14, bur: 8.0, brk: 0.5, ord: 0.5, ef: 3.0, ec: 6.0, d: 0.5 } },
]

function solveFreeCell(initialState: FreecellState) {
  for (const pass of SOLVER_PASSES) {
    const res = solveFreeCellPass(initialState, pass.max, pass.w)
    if (res.solved) return res
  }
  return { solved: false, moves: null, expanded: 0 }
}

function verifyDeck52(cascades: readonly (readonly FreecellCard[])[], label: string): void {
  expect(cascades.length, `${label}: 8 cascades`).toBe(8)
  const expectedLens = [7, 7, 7, 7, 6, 6, 6, 6]
  const seen = new Set<number>()
  for (let c = 0; c < 8; c++) {
    expect(cascades[c].length, `${label}: cascade ${c} length`).toBe(expectedLens[c])
    for (const card of cascades[c]) {
      expect(card.suit >= 0 && card.suit <= 3 && card.rank >= 1 && card.rank <= 13, `${label}: valid card`).toBe(true)
      const k = card.suit * 13 + (card.rank - 1)
      expect(card.id, `${label}: card id`).toBe(k)
      expect(seen.has(k), `${label}: duplicate card ${k}`).toBe(false)
      seen.add(k)
    }
  }
  expect(seen.size, `${label}: 52 unique cards`).toBe(52)
}

function dealSignature(cascades: readonly (readonly FreecellCard[])[]): string {
  return cascades.map((col) => col.map((c) => c.id).join(',')).join('|')
}

function replayMovesForward(freshState: FreecellState, moves: readonly SolverMove[], label: string): void {
  collectSafeAutoFoundations(freshState)
  for (let i = 0; i < moves.length; i++) {
    const res = stateExecuteMove(freshState, moves[i].src, moves[i].dst)
    expect(res.moved, `${label}: solver move ${i} rejected by engine`).toBe(true)
  }
  expect(foundationTotal(freshState.foundations), `${label}: did not finish all 52 foundations`).toBe(52)
}

describe('Meadow FreeCell — Core Rules, Supermove Formula & Auto-Foundation Safety', () => {
  it('verifies exact Smart Supermove capacity formula for empty vs non-empty destination cascades', () => {
    const mk = (emptyFree: number, emptyCasc: number, totalFree = 4) => {
      const freecells: (FreecellCard | null)[] = []
      for (let i = 0; i < totalFree; i++) {
        freecells.push(i < emptyFree ? null : makeCard(0, i + 2))
      }
      const cascades: FreecellCard[][] = []
      for (let c = 0; c < 8; c++) {
        cascades.push(c < emptyCasc ? [] : [makeCard(1, c + 2)])
      }
      return { freecells, cascades, foundations: [0, 0, 0, 0] as [number, number, number, number], maxFreecells: totalFree, won: false }
    }

    const cases: Array<[number, number, number, number | null]> = [
      [0, 0, 1, null],
      [4, 0, 5, null],
      [5, 0, 6, null], // 5th Gold FreeCell active
      [2, 1, 6, 3],
      [3, 2, 16, 8],
      [4, 3, 40, 20],
      [5, 2, 24, 12],
      [0, 3, 8, 4],
    ]
    for (const [f, e, expNonEmpty, expEmpty] of cases) {
      const st = mk(f, e, Math.max(4, f))
      expect(getMaxSupermove(st, 7), `Non-empty dest F=${f}, E=${e}`).toBe(expNonEmpty)
      if (expEmpty !== null) {
        expect(getMaxSupermove(st, 0), `Empty dest F=${f}, E=${e}`).toBe(expEmpty)
      }
    }

    // Enforce supermove limit in canExecuteMove:
    // F=1, E=1 => non-empty cap = (1+1)*2^1 = 4, empty cap = (1+1)*2^0 = 2
    const st = {
      freecells: [null, makeCard(0, 13), makeCard(1, 13), makeCard(2, 13)],
      cascades: [
        [],
        [makeCard(3, 8)], // 8♦ accepts 7♠
        [makeCard(3, 12), makeCard(0, 7), makeCard(1, 6), makeCard(2, 5), makeCard(3, 4)],
        [makeCard(0, 9)],
        [makeCard(1, 9)],
        [makeCard(2, 9)],
        [makeCard(3, 9)],
        [makeCard(0, 10)],
      ],
      foundations: [0, 0, 0, 0] as [number, number, number, number],
      maxFreecells: 4,
      won: false,
    }
    expect(canExecuteMove(st, { type: 'cascade', index: 2, cardIndex: 1 }, { type: 'cascade', index: 1 })).toBe(true)
    expect(canExecuteMove(st, { type: 'cascade', index: 2, cardIndex: 1 }, { type: 'cascade', index: 0 })).toBe(false)
    expect(canExecuteMove(st, { type: 'cascade', index: 2, cardIndex: 3 }, { type: 'cascade', index: 0 })).toBe(true)
  })

  it('enforces Safe Auto-Foundation Glide rules (rank <= 2 always safe; rank >= 3 requires both opposite-color rank-1)', () => {
    expect(isSafeAutoFoundation([0, 0, 0, 0], makeCard(0, 1))).toBe(true)
    expect(isSafeAutoFoundation([1, 0, 0, 0], makeCard(0, 2))).toBe(true)
    expect(isSafeAutoFoundation([0, 0, 0, 0], makeCard(0, 2))).toBe(false)

    // 3♥ (red) needs BOTH black 2s (Spades >= 2 AND Clubs >= 2)
    expect(isSafeAutoFoundation([2, 2, 1, 0], makeCard(1, 3))).toBe(false)
    expect(isSafeAutoFoundation([1, 2, 2, 0], makeCard(1, 3))).toBe(false)
    expect(isSafeAutoFoundation([2, 2, 2, 0], makeCard(1, 3))).toBe(true)

    // 6♣ (black) needs BOTH red 5s (Hearts >= 5 AND Diamonds >= 5)
    expect(isSafeAutoFoundation([0, 5, 5, 4], makeCard(2, 6))).toBe(false)
    expect(isSafeAutoFoundation([0, 5, 5, 5], makeCard(2, 6))).toBe(true)
  })

  it('preserves 5th Gold FreeCell monotonically across Undo, keeps stored cards intact, and rejects no-op moves', () => {
    const st = createGameState(getCampaignConfig(1))
    expect(SUITS).toHaveLength(4)
    expect(st.freecells).toHaveLength(4)
    expect(st.maxFreecells).toBe(4)
    expect(st.undoStack).toHaveLength(0)

    // No-op move never pushes to undoStack
    expect(stateExecuteMove(st, { type: 'freecell', index: 0 }, { type: 'cascade', index: 0 }).moved).toBe(false)
    expect(st.undoStack).toHaveLength(0)

    // Pre-rescue move
    const m1 = stateExecuteMove(st, { type: 'cascade', index: 0, cardIndex: 6 }, { type: 'freecell', index: 0 })
    expect(m1.moved).toBe(true)
    expect(st.undoStack).toHaveLength(1)

    // Unlock 1x/board 5th Gold FreeCell Rescue
    const rescue = stateApplyGoldCellRescue(st)
    expect(rescue?.rescued).toBe(true)
    expect(st.rescueUsed).toBe(true)
    expect(st.maxFreecells).toBe(5)
    expect(st.freecells).toHaveLength(5)
    expect(st.freecells[4]).toBeNull()
    expect(rescue?.bestMove).not.toBeNull()
    expect(stateApplyGoldCellRescue(st)).toBeNull()

    // Place a card into 5th Gold FreeCell (index 4)
    const col1Top = st.cascades[1][st.cascades[1].length - 1]
    const mIntoGold = stateExecuteMove(
      st,
      { type: 'cascade', index: 1, cardIndex: st.cascades[1].length - 1 },
      { type: 'freecell', index: 4 },
      true,
    )
    expect(mIntoGold.moved).toBe(true)
    expect(st.freecells[4]?.id).toBe(col1Top.id)

    // Another move then Undo -> card in 5th Gold FreeCell stays intact
    const mOther = stateExecuteMove(
      st,
      { type: 'cascade', index: 2, cardIndex: st.cascades[2].length - 1 },
      { type: 'freecell', index: 1 },
      true,
    )
    expect(mOther.moved).toBe(true)
    const u1 = stateUndo(st)
    expect(u1?.undone).toBe(true)
    expect(st.rescueUsed).toBe(true)
    expect(st.freecells).toHaveLength(5)
    expect(st.freecells[4]?.id).toBe(col1Top.id)

    // Undo moving into 5th Gold FreeCell -> slot 4 becomes null, stays unlocked
    const u2 = stateUndo(st)
    expect(u2?.undone).toBe(true)
    expect(st.rescueUsed).toBe(true)
    expect(st.maxFreecells).toBe(5)
    expect(st.freecells[4]).toBeNull()

    // Undo back to pre-rescue state -> 5th Gold FreeCell STILL stays unlocked
    const u3 = stateUndo(st)
    expect(u3?.undone).toBe(true)
    expect(st.rescueUsed).toBe(true)
    expect(st.maxFreecells).toBe(5)
    expect(st.freecells).toHaveLength(5)
    expect(st.freecells[4]).toBeNull()
    expect(st.undoStack).toHaveLength(0)
    expect(stateUndo(st)).toBeNull()
  })

  it('provides valid smart destination, hint, pause-safe timer (0s jump), rating, and share text', () => {
    const st = createGameState(getDailyConfig('2026-12-27'))
    const best = findBestMove(st)
    expect(best).not.toBeNull()
    expect(canExecuteMove(st, best!.src, best!.dst)).toBe(true)

    const smart = findSmartDestination(st, { type: 'cascade', index: 0, cardIndex: st.cascades[0].length - 1 })
    expect(smart).not.toBeNull()
    expect(canExecuteMove(st, { type: 'cascade', index: 0, cardIndex: st.cascades[0].length - 1 }, smart!)).toBe(true)

    // Pause-safe accumulating timer: 0s jump across 10s Help pause
    const tm = createRunTimer(1000)
    expect(updateRunTimer(tm, 1000, true)).toBe(0)
    expect(updateRunTimer(tm, 4500, true)).toBe(3)
    expect(updateRunTimer(tm, 4500, false)).toBe(3)
    expect(updateRunTimer(tm, 14500, false)).toBe(3)
    expect(updateRunTimer(tm, 14500, true)).toBe(3)
    expect(updateRunTimer(tm, 16500, true)).toBe(5)
    expect(formatTime(125)).toBe('2:05')

    const ratingPure = computeRating({ score: 5200, moves: 90, rescueUsed: false }, 120)
    expect(ratingPure.pureBonus).toBe(500)
    expect(ratingPure.effBonus).toBe(250)
    expect(ratingPure.speedBonus).toBe(720)
    expect(ratingPure.stars).toBe(3)
    const share = buildShareText(st, 120, ratingPure)
    expect(share).toContain('MEADOW FREECELL')
    expect(share).toContain('quickminigames.site/meadow-freecell')

    const ratingRescue = computeRating({ score: 5200, moves: 150, rescueUsed: true }, 400)
    expect(ratingRescue.pureBonus).toBe(0)
    expect(ratingRescue.stars).toBe(1)
  })
})

describe('Meadow FreeCell — 100 Campaign Gardens & 1,000 Daily UTC Solvability Proofs', () => {
  it('verifies ALL 100 Campaign Gardens: 52-card conservation, 0 modulo aliasing, determinism, and 100% 4-FreeCell solvability', () => {
    const tierCounts = new Map<string, number>()
    const titleCounts = new Map<string, number>()
    const comboSet = new Set<string>()
    const dealSigs = new Set<string>()

    expect(TIERS).toHaveLength(4)
    expect(GARDEN_TITLES).toHaveLength(7)

    for (let lvl = 1; lvl <= MAX_CAMPAIGN_LEVEL; lvl++) {
      const cfg = getCampaignConfig(lvl)
      tierCounts.set(cfg.tierId, (tierCounts.get(cfg.tierId) ?? 0) + 1)
      titleCounts.set(cfg.title, (titleCounts.get(cfg.title) ?? 0) + 1)
      comboSet.add(`${cfg.tierId}|${cfg.title}`)

      const st = createGameState(cfg)
      verifyDeck52(st.cascades, `Campaign L${lvl}`)
      const sig = dealSignature(st.cascades)
      expect(dealSigs.has(sig), `Duplicate Campaign deal at L${lvl}`).toBe(false)
      dealSigs.add(sig)

      const res = solveFreeCell(st)
      expect(res.solved, `Campaign L${lvl} (${cfg.tierId}) failed 4-FreeCell solver`).toBe(true)
      if (lvl % 5 === 1) {
        replayMovesForward(createGameState(cfg), res.moves!, `Campaign L${lvl}`)
      }
    }

    expect(tierCounts.size).toBe(4)
    for (const [, v] of tierCounts) expect(v).toBe(25)
    expect(titleCounts.size).toBe(7)
    for (const [, v] of titleCounts) expect(v >= 14 && v <= 15).toBe(true)
    expect(comboSet.size).toBe(28)

    for (const lvl of [1, 26, 51, 76, 100]) {
      const a = createGameState(getCampaignConfig(lvl))
      const b = createGameState(getCampaignConfig(lvl))
      expect(dealSignature(a.cascades)).toBe(dealSignature(b.cascades))
    }
  }, 60_000)

  it('verifies ALL 1,000 consecutive Daily UTC deals: 100% unique, 0 modulo aliasing, and 100% 4-FreeCell solvability', () => {
    const startUtc = Date.UTC(2026, 0, 1)
    const tierCounts = new Map<string, number>()
    const titleCounts = new Map<string, number>()
    const comboSet = new Set<string>()
    const dealSigs = new Set<string>()
    let prevSeed = -1
    let prevSig = ''

    for (let i = 0; i < 1000; i++) {
      const dt = new Date(startUtc + i * 86400000)
      const key = getUtcDayKey(dt)
      const cfg = getDailyConfig(key)
      expect(cfg.dayNumber).toBe(i + 1)
      expect(cfg.seed).not.toBe(prevSeed)
      prevSeed = cfg.seed

      tierCounts.set(cfg.tierId, (tierCounts.get(cfg.tierId) ?? 0) + 1)
      titleCounts.set(cfg.title, (titleCounts.get(cfg.title) ?? 0) + 1)
      comboSet.add(`${cfg.tierId}|${cfg.title}`)

      const st = createGameState(cfg)
      verifyDeck52(st.cascades, `Daily #${i + 1} ${key}`)
      const sig = dealSignature(st.cascades)
      expect(sig).not.toBe(prevSig)
      expect(dealSigs.has(sig), `Duplicate Daily deal at ${key}`).toBe(false)
      dealSigs.add(sig)
      prevSig = sig

      const res = solveFreeCell(st)
      expect(res.solved, `Daily #${i + 1} ${key} (${cfg.tierId}) failed 4-FreeCell solver`).toBe(true)
      if (i % 50 === 0) {
        replayMovesForward(createGameState(cfg), res.moves!, `Daily #${i + 1} ${key}`)
      }
    }

    expect(dealSigs.size).toBe(1000)
    expect(tierCounts.size).toBe(4)
    for (const [, v] of tierCounts) expect(v).toBe(250)
    expect(titleCounts.size).toBe(7)
    for (const [, v] of titleCounts) expect(v >= 142 && v <= 143).toBe(true)
    expect(comboSet.size).toBe(28)
  }, 180_000)
})
