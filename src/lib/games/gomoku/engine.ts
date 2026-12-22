/**
 * Gomoku (Five in a Row) — pure engine, "free-style" rules.
 *
 * Two players place stones on a 15×15 grid; Black (1) moves first. The first to
 * make an unbroken line of FIVE (or more — freestyle counts overlines as a win)
 * horizontally, vertically, or diagonally wins. A full board with no five is a
 * draw. No opening restrictions, no overline ban — the common casual variant.
 *
 * PURITY: every function here is pure and total. No timers, no `Date`, and NO
 * `Math.random`. Randomness enters ONLY through the injected `Rng`, consumed
 * ONLY by `aiMove` (candidate tie-breaking / Easy jitter). `place` is a pure
 * (state) -> state transition that REJECTS illegal moves by returning the SAME
 * state reference (so callers/tests can assert a no-op with `===`). This makes
 * the whole game golden-testable from a fixed seed + a scripted move sequence.
 */

export type Rng = () => number // float in [0,1)

export type Cell = 0 | 1 | 2 // empty / black / white
export type Player = 1 | 2
export type Difficulty = 'easy' | 'medium' | 'hard'

export const SIZE = 15
export const CELLS = SIZE * SIZE // 225
export const CENTER = Math.floor(SIZE / 2) * SIZE + Math.floor(SIZE / 2) // 112

export interface State {
  board: number[] // length 225, 0 empty / 1 black / 2 white
  turn: Player // side to move (1 = black first)
  status: 'playing' | 'won' | 'draw'
  winner: Player | null
  winLine: number[] | null // the winning cells (ascending), for UI highlight
  moves: number // stones placed so far
  last: number | null // index of the most recent stone
}

// -- PRNG (byte-identical to the clusters/solitaire template's mulberry32) ----

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// -- Geometry -----------------------------------------------------------------

/** The 4 line axes: horizontal, vertical, diagonal ↘, anti-diagonal ↙. */
const AXES: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
]

export function rc(index: number): [number, number] {
  return [Math.floor(index / SIZE), index % SIZE]
}
export function idx(r: number, c: number): number {
  return r * SIZE + c
}
function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE
}

/**
 * Count contiguous `who` stones stepping (dr,dc) from (r,c) — NOT counting the
 * origin. Also reports whether the cell just past the run is an in-board empty
 * (an "open" end). No wraparound: bounds are checked per step on (r,c).
 */
function walk(
  board: number[],
  r: number,
  c: number,
  dr: number,
  dc: number,
  who: number,
): { count: number; open: boolean } {
  let count = 0
  let nr = r + dr
  let nc = c + dc
  while (inBounds(nr, nc) && board[idx(nr, nc)] === who) {
    count++
    nr += dr
    nc += dc
  }
  const open = inBounds(nr, nc) && board[idx(nr, nc)] === 0
  return { count, open }
}

// -- Win detection ------------------------------------------------------------

/**
 * Scan the 4 axes through `index` (which must already hold `player`'s stone)
 * and, if any contiguous run reaches 5+, return that run's cell indices in
 * ascending order (a "winLine"). Otherwise null. Freestyle: an overline (6+)
 * still wins and the full run is returned.
 */
export function checkWin(board: number[], index: number, player: number): number[] | null {
  const [r, c] = rc(index)
  for (const [dr, dc] of AXES) {
    const fwd = walk(board, r, c, dr, dc, player)
    const bwd = walk(board, r, c, -dr, -dc, player)
    const total = fwd.count + bwd.count + 1
    if (total >= 5) {
      const line: number[] = []
      for (let k = -bwd.count; k <= fwd.count; k++) {
        line.push(idx(r + dr * k, c + dc * k))
      }
      line.sort((a, b) => a - b)
      return line
    }
  }
  return null
}

/** True if placing `who` at empty `index` would make an unbroken 5+ line. */
function makesFive(board: number[], index: number, who: number): boolean {
  const [r, c] = rc(index)
  for (const [dr, dc] of AXES) {
    const fwd = walk(board, r, c, dr, dc, who)
    const bwd = walk(board, r, c, -dr, -dc, who)
    if (fwd.count + bwd.count + 1 >= 5) return true
  }
  return false
}

// -- Core transitions ---------------------------------------------------------

export function newGame(): State {
  return {
    board: new Array<number>(CELLS).fill(0),
    turn: 1,
    status: 'playing',
    winner: null,
    winLine: null,
    moves: 0,
    last: null,
  }
}

/**
 * Place the side-to-move's stone at `index`. Pure. Returns the SAME reference
 * (a no-op) if the game is over, `index` is out of range, or the cell is taken.
 * On success returns a fresh state with a copied board, win/draw resolved, and
 * the turn advanced only while play continues.
 */
export function place(state: State, index: number): State {
  if (state.status !== 'playing') return state
  if (!Number.isInteger(index) || index < 0 || index >= CELLS) return state
  if (state.board[index] !== 0) return state

  const player = state.turn
  const board = state.board.slice()
  board[index] = player

  const winLine = checkWin(board, index, player)
  const moves = state.moves + 1

  if (winLine) {
    return { board, turn: player, status: 'won', winner: player, winLine, moves, last: index }
  }
  if (moves >= CELLS) {
    return { board, turn: player, status: 'draw', winner: null, winLine: null, moves, last: index }
  }
  return {
    board,
    turn: player === 1 ? 2 : 1,
    status: 'playing',
    winner: null,
    winLine: null,
    moves,
    last: index,
  }
}

// -- AI -----------------------------------------------------------------------

/**
 * Empty cells within Chebyshev distance 2 of any stone (ascending index). This
 * bounds the search near live play for speed. Empty board → [] (handled by the
 * caller as the center opening).
 */
export function candidateCells(board: number[]): number[] {
  const out: number[] = []
  for (let i = 0; i < CELLS; i++) {
    if (board[i] !== 0) continue
    const [r, c] = rc(i)
    let near = false
    for (let dr = -2; dr <= 2 && !near; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        if (dr === 0 && dc === 0) continue
        const nr = r + dr
        const nc = c + dc
        if (inBounds(nr, nc) && board[idx(nr, nc)] !== 0) {
          near = true
          break
        }
      }
    }
    if (near) out.push(i)
  }
  return out
}

/** Tactical pattern summary for placing `who` at an empty intersection. */
interface CellThreat {
  five: number
  openFour: number
  closedFour: number
  openThree: number
  closedThree: number
  openTwo: number
  closedTwo: number
  score: number
}

/**
 * Inspect one axis through `(r, c)` assuming `who` is placed at `(r, c)`.
 * Recognizes contiguous runs AND 1-gap threats (e.g. `XXX_X`, `XX_XX`, `_XX_X_`)
 * inside a 9-cell window `[-4..+4]`, returning the highest threat tier on this axis.
 */
function evalAxis(
  board: number[],
  r: number,
  c: number,
  dr: number,
  dc: number,
  who: number,
): { tier: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7; score: number } {
  // Sample 11 cells [-5..+5]: 0 = empty, 1 = who, 2 = opp or out-of-bounds.
  const line = new Int8Array(11)
  for (let k = -5; k <= 5; k++) {
    if (k === 0) {
      line[5] = 1
      continue
    }
    const nr = r + dr * k
    const nc = c + dc * k
    if (!inBounds(nr, nc)) {
      line[k + 5] = 2
    } else {
      const v = board[idx(nr, nc)]
      line[k + 5] = v === 0 ? 0 : v === who ? 1 : 2
    }
  }

  // Contiguous run through center (index 5).
  let left = 5
  while (left > 0 && line[left - 1] === 1) left--
  let right = 5
  while (right < 10 && line[right + 1] === 1) right++
  const run = right - left + 1
  const openLeft = left > 0 && line[left - 1] === 0
  const openRight = right < 10 && line[right + 1] === 0
  const openEnds = (openLeft ? 1 : 0) + (openRight ? 1 : 0)

  if (run >= 5) return { tier: 7, score: 100000 }
  if (run === 4 && openEnds === 2) return { tier: 6, score: 18000 }

  // Scan all 5-cell windows covering center (starts 1..5 in 11-cell buffer).
  let liveFourWindows = 0
  let liveThreeWindows = 0
  let liveTwoWindows = 0
  let openThreeFound = false

  for (let start = 1; start <= 5; start++) {
    let mine = 0
    let blocked = false
    for (let j = 0; j < 5; j++) {
      const cell = line[start + j]
      if (cell === 2) {
        blocked = true
        break
      }
      if (cell === 1) mine++
    }
    if (blocked) continue
    if (mine === 4) {
      liveFourWindows++
    } else if (mine === 3) {
      liveThreeWindows++
      // Open three: 3 stones inside a 4-cell span with empty cells on both flanks (can form _XXXX_).
      if (line[start] === 0 && line[start + 4] === 0) {
        openThreeFound = true
      } else if (
        start > 0 &&
        line[start - 1] === 0 &&
        line[start + 4] === 0 &&
        line[start] === 1 &&
        line[start + 3] === 1
      ) {
        openThreeFound = true
      } else if (
        start + 5 <= 10 &&
        line[start] === 0 &&
        line[start + 5] === 0 &&
        line[start + 1] === 1 &&
        line[start + 4] === 1
      ) {
        openThreeFound = true
      }
    } else if (mine === 2) {
      liveTwoWindows++
    }
  }

  if (liveFourWindows >= 2) return { tier: 6, score: 16000 } // double-four on one line (e.g. X_XXX_X)
  if (liveFourWindows === 1) return { tier: 5, score: 1100 }
  if (openThreeFound || (run === 3 && openEnds === 2 && (left >= 2 && line[left - 2] === 0 || right <= 8 && line[right + 2] === 0))) {
    return { tier: 4, score: 1650 }
  }
  if (liveThreeWindows > 0) return { tier: 3, score: 210 + Math.min(liveThreeWindows - 1, 2) * 40 }
  if (run === 2 && openEnds === 2) return { tier: 2, score: 140 + Math.min(liveTwoWindows, 3) * 22 }
  if (liveTwoWindows >= 2) return { tier: 2, score: 105 + Math.min(liveTwoWindows - 2, 2) * 18 }
  if (liveTwoWindows === 1) return { tier: 1, score: 25 }
  return { tier: 0, score: openEnds === 2 ? 6 : openEnds === 1 ? 2 : 0 }
}

function analyzeCell(board: number[], index: number, who: number): CellThreat {
  const [r, c] = rc(index)
  let five = 0
  let openFour = 0
  let closedFour = 0
  let openThree = 0
  let closedThree = 0
  let openTwo = 0
  let closedTwo = 0
  let score = 0

  for (const [dr, dc] of AXES) {
    const res = evalAxis(board, r, c, dr, dc, who)
    score += res.score
    if (res.tier === 7) five++
    else if (res.tier === 6) openFour++
    else if (res.tier === 5) closedFour++
    else if (res.tier === 4) openThree++
    else if (res.tier === 3) closedThree++
    else if (res.tier === 2) openTwo++
    else if (res.tier === 1) closedTwo++
  }

  // Multi-axis tactical combinations (4-4, 4-3, 3-3, 3-2)
  if (closedFour >= 2) score += 16000
  else if (closedFour >= 1 && openThree >= 1) score += 14000
  else if (openThree >= 2) score += 6500
  else if (openThree >= 1 && openTwo >= 1) score += 320
  else if (openTwo >= 2) score += 160

  return { five, openFour, closedFour, openThree, closedThree, openTwo, closedTwo, score }
}

function isUnstoppable(t: CellThreat): boolean {
  return t.openFour >= 1 || t.closedFour >= 2 || (t.closedFour >= 1 && t.openThree >= 1)
}

function centerBonus(index: number): number {
  const [r, c] = rc(index)
  const mid = (SIZE - 1) / 2
  const dist = Math.abs(r - mid) + Math.abs(c - mid)
  return Math.max(0, 14 - dist) * 2
}

function pickTie(cells: number[], rng: Rng): number {
  if (cells.length === 1) return cells[0]
  const i = Math.min(cells.length - 1, Math.floor(rng() * cells.length))
  return cells[i]
}

function pickBest(cells: number[], score: (c: number) => number, rng: Rng): number {
  let best = -Infinity
  let top: number[] = []
  for (const c of cells) {
    const s = score(c)
    if (s > best) {
      best = s
      top = [c]
    } else if (s === best) {
      top.push(c)
    }
  }
  return pickTie(top, rng)
}

/**
 * Check if playing `move` creates a 2-step forced win (VCF-lite):
 * after `who` plays `move` making a four, `opp` must block the winning square;
 * if `who` then immediately has an unstoppable open-four / 4-3 / 4-4, return true.
 */
function hasTwoStepForcedWin(work: number[], move: number, who: Player, opp: Player): boolean {
  work[move] = who
  // Find all cells where `who` now threatens an immediate 5.
  const winSquares: number[] = []
  const [mr, mc] = rc(move)
  for (let dr = -4; dr <= 4; dr++) {
    for (let dc = -4; dc <= 4; dc++) {
      const nr = mr + dr
      const nc = mc + dc
      if (!inBounds(nr, nc)) continue
      const ni = idx(nr, nc)
      if (work[ni] === 0 && makesFive(work, ni, who)) winSquares.push(ni)
    }
  }
  if (winSquares.length >= 2) {
    work[move] = 0
    return true
  }
  if (winSquares.length === 1) {
    const reply = winSquares[0]
    // If opponent's forced block wins for opponent immediately, this fails.
    if (makesFive(work, reply, opp)) {
      work[move] = 0
      return false
    }
    work[reply] = opp
    const followCands = candidateCells(work)
    let forced = false
    for (const fc of followCands) {
      const ft = analyzeCell(work, fc, who)
      if (ft.five > 0 || isUnstoppable(ft)) {
        // Ensure opponent doesn't already have a 5 threat on board from their reply.
        let oppHasFive = false
        for (const oc of followCands) {
          if (makesFive(work, oc, opp)) {
            oppHasFive = true
            break
          }
        }
        if (!oppHasFive) {
          forced = true
          break
        }
      }
    }
    work[reply] = 0
    work[move] = 0
    return forced
  }
  work[move] = 0
  return false
}

/**
 * Choose a move for `aiPlayer`:
 *   1. take an immediate win if one exists;
 *   2. otherwise block an opponent's immediate win (four → five);
 *   3. Easy: blocks imminent open-four threats (opponent's open-3) so beginners
 *      cannot click five straight cells unchallenged, while keeping loose
 *      mid-game heuristics and large jitter for winnable, forgiving matches;
 *   4. Medium: spots open-fours and balances attack/defense;
 *   5. Hard: prioritizes unstoppable threats (open-4, 4-3, double-3), detects
 *      2-step forced four-chains (VCF-lite), and applies offensive 2-ply
 *      lookahead on top candidates to avoid passive mirror draws.
 * Deterministic given a fixed `rng`. Always returns a legal empty cell.
 */
export function aiMove(state: State, aiPlayer: Player, difficulty: Difficulty, rng: Rng): number {
  const board = state.board

  // Opening: empty board → center.
  let hasStone = false
  for (let i = 0; i < CELLS; i++) {
    if (board[i] !== 0) {
      hasStone = true
      break
    }
  }
  if (!hasStone) return CENTER

  const cands = candidateCells(board)
  if (cands.length === 0) {
    for (let i = 0; i < CELLS; i++) if (board[i] === 0) return i
    return -1
  }

  const opp: Player = aiPlayer === 1 ? 2 : 1

  // 1. Immediate win (all difficulties).
  const wins = cands.filter((c) => makesFive(board, c, aiPlayer))
  if (wins.length) return pickTie(wins, rng)

  // 2. Block the opponent's immediate win (all difficulties).
  const blocks = cands.filter((c) => makesFive(board, c, opp))
  if (blocks.length) return pickBest(blocks, (c) => analyzeCell(board, c, aiPlayer).score + centerBonus(c), rng)

  // Analyze all candidates once.
  const myThreats = new Map<number, CellThreat>()
  const oppThreats = new Map<number, CellThreat>()
  for (const c of cands) {
    myThreats.set(c, analyzeCell(board, c, aiPlayer))
    oppThreats.set(c, analyzeCell(board, c, opp))
  }

  // Easy: takes/blocks immediate 5s (steps 1-2) and defends imminent open-4 threats
  // (opponent's open-3 becoming unstoppable _XXXX_), otherwise plays loosely with
  // light defense and large jitter so beginners win comfortably via simple forks.
  if (difficulty === 'easy') {
    const oppOpenFours = cands.filter((c) => oppThreats.get(c)!.openFour >= 1)
    if (oppOpenFours.length) {
      return pickBest(oppOpenFours, (c) => oppThreats.get(c)!.score + centerBonus(c), rng)
    }
    let best = -Infinity
    let top: number[] = []
    for (const c of cands) {
      const my = myThreats.get(c)!
      const op = oppThreats.get(c)!
      const myCap = Math.min(my.score, 900)
      const opCap = Math.min(op.score, 600)
      const s = myCap * 0.75 + opCap * 0.25 + centerBonus(c) + rng() * 1400
      if (s > best) {
        best = s
        top = [c]
      } else if (s === best) {
        top.push(c)
      }
    }
    return pickTie(top, rng)
  }

  // 3. Immediate unstoppable attack (open-4 / 4-4 / 4-3) for Medium & Hard.
  const myUnstoppable = cands.filter((c) => isUnstoppable(myThreats.get(c)!))
  if (myUnstoppable.length) {
    return pickBest(myUnstoppable, (c) => myThreats.get(c)!.score + oppThreats.get(c)!.score * 0.3, rng)
  }

  // 4. Hard: check 2-step forced four-chain (VCF-lite) before defending lower threats.
  const work = difficulty === 'hard' ? board.slice() : null
  if (work) {
    const fourMakers = cands.filter((c) => myThreats.get(c)!.closedFour >= 1)
    for (const c of fourMakers) {
      if (hasTwoStepForcedWin(work, c, aiPlayer, opp)) return c
    }
  }

  // 5. Block opponent's unstoppable threats (open-4 / 4-4 / 4-3).
  const oppUnstoppable = cands.filter((c) => isUnstoppable(oppThreats.get(c)!))
  if (oppUnstoppable.length) {
    return pickBest(
      oppUnstoppable,
      (c) => oppThreats.get(c)!.score + myThreats.get(c)!.score * 1.15 + centerBonus(c),
      rng,
    )
  }

  // Medium: solid club player — sees open-4s and balances attack/defense with modest jitter.
  if (difficulty === 'medium') {
    let best = -Infinity
    let top: number[] = []
    for (const c of cands) {
      const my = myThreats.get(c)!
      const op = oppThreats.get(c)!
      const s = my.score * 1.05 + op.score * 0.82 + centerBonus(c) + rng() * 320
      if (s > best) {
        best = s
        top = [c]
      } else if (s === best) {
        top.push(c)
      }
    }
    return pickTie(top, rng)
  }

  // Hard: double-three attack takes priority when opponent has no immediate open-4.
  const myDoubleThree = cands.filter((c) => myThreats.get(c)!.openThree >= 2)
  if (myDoubleThree.length) {
    return pickBest(myDoubleThree, (c) => myThreats.get(c)!.score + oppThreats.get(c)!.score * 0.5, rng)
  }

  // Block opponent's double-three threats.
  const oppDoubleThree = cands.filter((c) => oppThreats.get(c)!.openThree >= 2)
  if (oppDoubleThree.length) {
    return pickBest(oppDoubleThree, (c) => oppThreats.get(c)!.score + myThreats.get(c)!.score * 1.25, rng)
  }

  // Hard: true 2-ply reply simulation on top 10 candidates —
  // for each candidate `c`, simulate opponent's best reply `r` and score our best follow-up after `r`.
  // Moves that create dual threats opponent cannot neutralize in one reply surge to the top,
  // breaking passive mirror defense and cutting draw rate dramatically.
  const ranked = cands
    .map((c) => {
      const my = myThreats.get(c)!
      const op = oppThreats.get(c)!
      return {
        c,
        base: my.score * 1.28 + op.score * 0.96 + centerBonus(c),
      }
    })
    .sort((a, b) => b.base - a.base)

  const beam = ranked.slice(0, Math.min(10, ranked.length))
  let bestVal = -Infinity
  let bestMoves: number[] = []

  for (const item of beam) {
    const c = item.c
    work![c] = aiPlayer

    // Find opponent's strongest single reply `bestReply` (blocking our new threat or launching their own).
    let bestReply = -1
    let bestReplyScore = -Infinity
    let oppImmediateWin = false
    for (const other of cands) {
      if (other === c) continue
      const ot = analyzeCell(work!, other, opp)
      if (ot.five > 0) {
        oppImmediateWin = true
        break
      }
      const mt = analyzeCell(work!, other, aiPlayer)
      // Opponent values making their own threat AND blocking our immediate/unstoppable threat.
      const rScore =
        (isUnstoppable(ot) ? 25000 : ot.score * 1.15) +
        (mt.five > 0 ? 40000 : isUnstoppable(mt) ? 22000 : mt.score * 0.95)
      if (rScore > bestReplyScore) {
        bestReplyScore = rScore
        bestReply = other
      }
    }

    let val: number
    if (oppImmediateWin) {
      val = -50000
    } else if (bestReply >= 0) {
      work![bestReply] = opp
      let myBestAfter = 0
      let oppBestAfter = 0
      for (const other of cands) {
        if (other === c || other === bestReply) continue
        const mt = analyzeCell(work!, other, aiPlayer)
        const mVal = mt.five > 0 ? 35000 : isUnstoppable(mt) ? 16000 : mt.openThree >= 2 ? 7000 : mt.score
        if (mVal > myBestAfter) myBestAfter = mVal
        const ot = analyzeCell(work!, other, opp)
        const oVal = ot.five > 0 ? 35000 : isUnstoppable(ot) ? 16000 : ot.openThree >= 2 ? 7000 : ot.score
        if (oVal > oppBestAfter) oppBestAfter = oVal
      }
      work![bestReply] = 0
      val = item.base * 0.45 + myBestAfter * 0.85 - oppBestAfter * 0.82
    } else {
      val = item.base
    }
    work![c] = 0

    if (val > bestVal) {
      bestVal = val
      bestMoves = [c]
    } else if (val === bestVal) {
      bestMoves.push(c)
    }
  }

  return pickTie(bestMoves, rng)
}
