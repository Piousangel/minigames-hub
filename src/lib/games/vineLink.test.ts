import { describe, expect, it } from 'vitest'
import {
  GARDEN_NAMES,
  MAX_CAMPAIGN_LEVEL,
  VINE_PALETTES,
  buildShareText,
  computeStarsAndScore,
  createPuzzleState,
  createRunTimer,
  formatTime,
  generateCampaignPuzzle,
  generateDailyPuzzle,
  getDailyNumber,
  getUtcDayKey,
  stateApplyHint,
  stateBeginStroke,
  stateCommitStroke,
  stateMoveTowardCell,
  stateRestart,
  stateStepStroke,
  stateUndo,
  updateRunTimer,
  verifyPuzzleFullCover,
  type VineGridSize,
  type VinePair,
  type VinePuzzle,
} from './vineLink'
import {
  computeVineLayout,
  drawVineLinkStage,
  hitTestVineCell,
  roundRectPath,
  type VineAnimStore,
} from './vineLinkCanvas'

/**
 * Independent full-cover non-crossing Numberlink validator.
 * Checks every mathematical invariant independently of verifyPuzzleFullCover.
 */
function independentValidateBoard(puzzle: VinePuzzle, expectedSize: VineGridSize) {
  const n = puzzle.size
  expect(n).toBe(expectedSize)
  const N = n * n
  const k = puzzle.pairs.length
  expect(k).toBeGreaterThanOrEqual(5)
  expect(k).toBeLessThanOrEqual(9)
  expect(puzzle.solution).toHaveLength(k)

  const owner = new Int8Array(N).fill(-1)
  const usedEndpoints = new Set<number>()

  for (let i = 0; i < k; i++) {
    const pair = puzzle.pairs[i]
    const seg = puzzle.solution[i]
    expect(seg.length, `Pair ${i} path too short`).toBeGreaterThanOrEqual(3)

    const ra = Math.floor(pair.a / n)
    const ca = pair.a % n
    const rb = Math.floor(pair.b / n)
    const cb = pair.b % n
    const manh = Math.abs(ra - rb) + Math.abs(ca - cb)
    expect(manh, `Pair ${i} adjacent endpoints`).toBeGreaterThanOrEqual(2)

    expect(seg[0]).toBe(pair.a)
    expect(seg[seg.length - 1]).toBe(pair.b)
    expect(usedEndpoints.has(pair.a)).toBe(false)
    expect(usedEndpoints.has(pair.b)).toBe(false)
    usedEndpoints.add(pair.a)
    usedEndpoints.add(pair.b)

    for (let j = 0; j < seg.length; j++) {
      const c = seg[j]
      expect(c).toBeGreaterThanOrEqual(0)
      expect(c).toBeLessThan(N)
      expect(owner[c], `Overlap on cell ${c}`).toBe(-1)
      owner[c] = i

      if (j > 0) {
        const p = seg[j - 1]
        const stepDist =
          Math.abs(Math.floor(c / n) - Math.floor(p / n)) + Math.abs((c % n) - (p % n))
        expect(stepDist).toBe(1)
      }

      // Strictly chordless: no non-consecutive orthogonal self-adjacency
      const r1 = Math.floor(c / n)
      const c1 = c % n
      for (let m = j + 2; m < seg.length; m++) {
        const cm = seg[m]
        const d = Math.abs(r1 - Math.floor(cm / n)) + Math.abs(c1 - (cm % n))
        expect(d, `Self-chord in pair ${i}`).not.toBe(1)
      }
    }
  }

  // 100% full-cover: 0 empty cells
  for (let c = 0; c < N; c++) {
    expect(owner[c], `Cell ${c} uncovered`).not.toBe(-1)
  }

  // Zero 2x2 self-loops
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const o = owner[r * n + c]
      const is2x2 =
        o === owner[r * n + c + 1] &&
        o === owner[(r + 1) * n + c] &&
        o === owner[(r + 1) * n + c + 1]
      expect(is2x2, `2x2 self-loop at (${r},${c})`).toBe(false)
    }
  }
}

/**
 * Independent Numberlink full-cover backtracking solver using ONLY (size, pairs) — ignores puzzle.solution.
 */
function independentSolveFromEndpoints(
  size: number,
  pairs: readonly VinePair[],
  maxNodes = 80000,
): boolean {
  const n = size
  const N = n * n
  const k = pairs.length
  const nbrs = Array.from({ length: N }, (_, idx) => {
    const r = (idx / n) | 0
    const c = idx % n
    const out: number[] = []
    if (r > 0) out.push(idx - n)
    if (r < n - 1) out.push(idx + n)
    if (c > 0) out.push(idx - 1)
    if (c < n - 1) out.push(idx + 1)
    return out
  })

  const owner = new Int8Array(N).fill(-1)
  const head = new Int16Array(k)
  const target = new Int16Array(k)
  const done = new Uint8Array(k)
  for (let i = 0; i < k; i++) {
    owner[pairs[i].a] = i
    owner[pairs[i].b] = i
    head[i] = pairs[i].a
    target[i] = pairs[i].b
  }

  let occupied = k * 2
  let remainingPairs = k
  let nodes = 0

  function hasDeadEmptyCell(): boolean {
    for (let cell = 0; cell < N; cell++) {
      if (owner[cell] !== -1) continue
      let freeDeg = 0
      const adj = nbrs[cell]
      for (let i = 0; i < adj.length; i++) {
        const nb = adj[i]
        const o = owner[nb]
        if (o === -1) freeDeg++
        else if (!done[o] && (nb === head[o] || nb === target[o])) freeDeg++
      }
      if (freeDeg < 2) return true
    }
    return false
  }

  function dfs(): boolean {
    if (++nodes > maxNodes) return false
    if (remainingPairs === 0) return occupied === N
    if (hasDeadEmptyCell()) return false

    let bestP = -1
    let bestMoves: number[] | null = null
    for (let p = 0; p < k; p++) {
      if (done[p]) continue
      const h = head[p]
      const t = target[p]
      const moves: number[] = []
      const adj = nbrs[h]
      for (let i = 0; i < adj.length; i++) {
        const nb = adj[i]
        if (nb === t || owner[nb] === -1) moves.push(nb)
      }
      if (moves.length === 0) return false
      if (!bestMoves || moves.length < bestMoves.length) {
        bestP = p
        bestMoves = moves
        if (moves.length === 1) break
      }
    }

    if (bestP === -1 || !bestMoves) return false
    const t = target[bestP]
    const tr = (t / n) | 0
    const tc = t % n
    bestMoves.sort((a, b) => {
      if (a === t) return -1
      if (b === t) return 1
      const da = Math.abs(((a / n) | 0) - tr) + Math.abs((a % n) - tc)
      const db = Math.abs(((b / n) | 0) - tr) + Math.abs((b % n) - tc)
      return da - db
    })

    const oldHead = head[bestP]
    for (let i = 0; i < bestMoves.length; i++) {
      const nxt = bestMoves[i]
      if (nxt === t) {
        done[bestP] = 1
        head[bestP] = t
        remainingPairs--
        if (dfs()) return true
        remainingPairs++
        head[bestP] = oldHead
        done[bestP] = 0
      } else {
        owner[nxt] = bestP
        head[bestP] = nxt
        occupied++
        if (dfs()) return true
        occupied--
        head[bestP] = oldHead
        owner[nxt] = -1
      }
    }
    return false
  }

  return dfs()
}

describe('Vine Link — 100 Campaign Gardens & 1,000 Daily UTC 7×7 boards', () => {
  it('validates ALL 100 Campaign Gardens (5×5 L1–20, 6×6 L21–45, 7×7 L46–75, 8×8 L76–100) for full-cover Hamiltonian partition, chordlessness, and determinism', { timeout: 20_000 }, () => {
    const signatures = new Set<string>()
    for (let lvl = 1; lvl <= MAX_CAMPAIGN_LEVEL; lvl++) {
      const expectedSize: VineGridSize = lvl <= 20 ? 5 : lvl <= 45 ? 6 : lvl <= 75 ? 7 : 8
      const p = generateCampaignPuzzle(lvl)
      expect(p.level).toBe(lvl)
      expect(p.mode).toBe('campaign')
      expect(verifyPuzzleFullCover(p).ok, `Core verifier failed L${lvl}`).toBe(true)
      independentValidateBoard(p, expectedSize)

      const sig = `${p.size}:${p.pairs.map((pr) => `${Math.min(pr.a, pr.b)}-${Math.max(pr.a, pr.b)}`).sort().join(',')}`
      signatures.add(sig)
    }
    // Zero modulo aliasing across all 100 campaign gardens
    expect(signatures.size).toBe(MAX_CAMPAIGN_LEVEL)

    // Determinism spot check across all 4 tiers
    for (const lvl of [1, 15, 21, 45, 46, 75, 76, 100]) {
      const a = generateCampaignPuzzle(lvl)
      const b = generateCampaignPuzzle(lvl)
      expect(a.pairs).toEqual(b.pairs)
      expect(a.solution).toEqual(b.solution)
    }
  })

  it('validates ALL 1,000 consecutive Daily UTC 7×7 boards with 0 duplicate consecutive seeds and 0 modulo aliasing', { timeout: 30_000 }, () => {
    const startUtc = Date.UTC(2026, 0, 1)
    let prevSig = ''
    const allSigs = new Set<string>()

    for (let i = 0; i < 1000; i++) {
      const dt = new Date(startUtc + i * 86400000)
      const key = getUtcDayKey(dt)
      const p = generateDailyPuzzle(key)
      expect(p.mode).toBe('daily')
      expect(p.dayNumber).toBe(i + 1)
      expect(getDailyNumber(key)).toBe(i + 1)
      expect(verifyPuzzleFullCover(p).ok, `Core verifier failed Daily ${key}`).toBe(true)
      independentValidateBoard(p, 7)

      const sig = p.pairs
        .map((pr) => `${Math.min(pr.a, pr.b)}-${Math.max(pr.a, pr.b)}`)
        .sort()
        .join(',')
      expect(sig, `Duplicate consecutive Daily board at ${key}`).not.toBe(prevSig)
      prevSig = sig
      allSigs.add(sig)
    }

    // All 1,000 daily boards should be unique (0 modulo aliasing!)
    expect(allSigs.size).toBe(1000)

    // Determinism check
    const d1 = generateDailyPuzzle('2026-12-27')
    const d2 = generateDailyPuzzle('2026-12-27')
    expect(d1.pairs).toEqual(d2.pairs)
    expect(d1.solution).toEqual(d2.solution)
  })

  it('independent endpoints-only backtracking solver confirms solvability without reading puzzle.solution', () => {
    for (const lvl of [1, 5, 12, 20, 21, 30, 45, 46, 60]) {
      const p = generateCampaignPuzzle(lvl)
      expect(independentSolveFromEndpoints(p.size, p.pairs), `Campaign L${lvl}`).toBe(true)
    }
    for (const dayKey of ['2026-01-01', '2026-06-15', '2026-12-27']) {
      const d = generateDailyPuzzle(dayKey)
      expect(independentSolveFromEndpoints(d.size, d.pairs), `Daily ${dayKey}`).toBe(true)
    }
  })
})

describe('Vine Link — Gameplay Mechanics, Hint-Locked Undo Safety & Pause-Safe Timer', () => {
  it('supports drag drawing, smooth backtracking, 2-cell fast swipe, cross-cut truncation, tap-to-clear & 100%-cover win gate', () => {
    const p = generateCampaignPuzzle(1) // 5x5
    const st = createPuzzleState(p)

    const s0 = p.solution[0]
    const st0 = stateBeginStroke(st, s0[0])
    expect(st0 && 'active' in st0 && st0.active).toBe(true)
    if (!st0 || !('active' in st0)) throw new Error('Expected active stroke')

    stateStepStroke(st, 0, s0[1])
    stateStepStroke(st, 0, s0[2])
    expect(st.paths[0]).toHaveLength(3)

    // Smooth backtrack
    const bt = stateStepStroke(st, 0, s0[1])
    expect(bt.moved).toBe(true)
    expect(bt.backtracked).toBe(true)
    expect(st.paths[0]).toHaveLength(2)

    for (let i = 2; i < s0.length; i++) stateStepStroke(st, 0, s0[i])
    const c0 = stateCommitStroke(st, st0)
    expect(c0.changed).toBe(true)
    expect(st.connectedPairs[0]).toBe(1)
    expect(st.moves).toBe(1)

    // Cross-cut truncation on unlocked vine
    let cutTested = false
    for (let other = 1; other < p.pairs.length && !cutTested; other++) {
      const ep = p.pairs[other].a
      const r = (ep / p.size) | 0
      const c = ep % p.size
      for (const [dr, dc] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const nr = r + dr
        const nc = c + dc
        if (nr < 0 || nr >= p.size || nc < 0 || nc >= p.size) continue
        const nb = nr * p.size + nc
        const hitIdx = s0.indexOf(nb)
        if (hitIdx > 0 && hitIdx < s0.length - 1) {
          const stroke = stateBeginStroke(st, ep)
          expect(stroke && 'active' in stroke).toBe(true)
          const step = stateStepStroke(st, other, nb)
          expect(step.moved).toBe(true)
          expect(step.cutPair).toBe(0)
          expect(st.connectedPairs[0]).toBe(0)
          if (stroke && 'active' in stroke) stateCommitStroke(st, stroke)
          cutTested = true
          break
        }
      }
    }
    expect(cutTested).toBe(true)

    // Fast straight 2-cell swipe interpolation
    const stFast = createPuzzleState(p)
    let fastTested = false
    for (let i = 0; i < p.pairs.length && !fastTested; i++) {
      const seg = p.solution[i]
      if (seg.length >= 3) {
        const a = seg[0]
        const c = seg[2]
        const ra = (a / p.size) | 0
        const ca = a % p.size
        const rc = (c / p.size) | 0
        const cc = c % p.size
        if ((ra === rc || ca === cc) && Math.abs(ra - rc) + Math.abs(ca - cc) === 2) {
          const s = stateBeginStroke(stFast, a)
          expect(s && 'active' in s).toBe(true)
          const steps = stateMoveTowardCell(stFast, i, c)
          expect(steps).toHaveLength(2)
          expect(steps[0].moved).toBe(true)
          expect(steps[1].moved).toBe(true)
          expect(stFast.paths[i]).toEqual([seg[0], seg[1], seg[2]])
          fastTested = true
        }
      }
    }
    expect(fastTested).toBe(true)

    // Tap completed endpoint to clear
    const stReset = createPuzzleState(p)
    const full0 = stateBeginStroke(stReset, s0[0])
    if (!full0 || !('active' in full0)) throw new Error('Expected active stroke')
    for (let i = 1; i < s0.length; i++) stateStepStroke(stReset, 0, s0[i])
    stateCommitStroke(stReset, full0)
    expect(stReset.connectedPairs[0]).toBe(1)
    const tap = stateBeginStroke(stReset, s0[0])
    if (!tap || !('active' in tap)) throw new Error('Expected active stroke')
    const tapEnd = stateCommitStroke(stReset, tap)
    expect(tapEnd.changed).toBe(true)
    expect(stReset.paths[0]).toHaveLength(0)
    expect(stReset.connectedPairs[0]).toBe(0)

    // Full-cover win gate
    const stWin = createPuzzleState(p)
    for (let i = 0; i < p.pairs.length; i++) {
      const sol = p.solution[i]
      const s = stateBeginStroke(stWin, sol[0])
      if (!s || !('active' in s)) throw new Error('Expected active stroke')
      for (let j = 1; j < sol.length; j++) stateStepStroke(stWin, i, sol[j])
      stateCommitStroke(stWin, s)
    }
    expect(stWin.connectedCount).toBe(p.pairs.length)
    expect(stWin.coveragePct).toBe(100)
    expect(stWin.won).toBe(true)

    // Restart clears cleanly
    stateRestart(stWin)
    expect(stWin.won).toBe(false)
    expect(stWin.moves).toBe(0)
    expect(stWin.coveragePct).toBe(0)
    expect(stWin.undoStack).toHaveLength(0)
  })

  it('preserves gold-clasp Hint-locked vine across Undo and pushes 0 no-op undo entries', () => {
    const p = generateCampaignPuzzle(25) // 6x6
    const st = createPuzzleState(p)

    const probe = createPuzzleState(p)
    const probeHint = stateApplyHint(probe)
    expect(probeHint).not.toBeNull()
    const hintPair = probeHint!.pairIdx
    const otherPair = hintPair === 0 ? 1 : 0

    // Player draws otherPair cleanly (Move 1)
    const sOther = p.solution[otherPair]
    const m1 = stateBeginStroke(st, sOther[0])
    if (!m1 || !('active' in m1)) throw new Error('Expected active stroke')
    for (let i = 1; i < sOther.length; i++) stateStepStroke(st, otherPair, sOther[i])
    stateCommitStroke(st, m1)
    expect(st.undoStack).toHaveLength(1)

    // Apply Reveal Vine Hint -> locks hintPair
    const h = stateApplyHint(st)
    expect(h?.applied).toBe(true)
    expect(st.hintUsed).toBe(true)
    expect(st.lockedPairs[h!.pairIdx]).toBe(1)
    const lockedSnapshot = st.paths[h!.pairIdx].slice()

    // Second hint is rejected
    expect(stateApplyHint(st)).toBeNull()

    // Trying to begin stroke on locked endpoint returns blocked and pushes 0 undo entries
    const beforeUndoLen = st.undoStack.length
    const beforeMoves = st.moves
    const blk = stateBeginStroke(st, p.pairs[h!.pairIdx].a)
    expect(blk).toEqual({ blocked: 'locked', pairIdx: h!.pairIdx })
    expect(st.undoStack).toHaveLength(beforeUndoLen)
    expect(st.moves).toBe(beforeMoves)

    // Tapping an undrawn endpoint without moving pushes 0 undo entries
    const undrawnPair = [0, 1, 2, 3, 4].find((i) => i !== h!.pairIdx && i !== otherPair)!
    const noopTap = stateBeginStroke(st, p.pairs[undrawnPair].a)
    if (!noopTap || !('active' in noopTap)) throw new Error('Expected active stroke')
    const noopCommit = stateCommitStroke(st, noopTap)
    expect(noopCommit.changed).toBe(false)
    expect(st.undoStack).toHaveLength(beforeUndoLen)
    expect(st.moves).toBe(beforeMoves)

    // Undo all unlocked moves -> hint-locked vine stays 100% intact
    while (st.undoStack.length > 0) {
      const u = stateUndo(st)
      expect(u?.undone).toBe(true)
    }
    expect(st.hintUsed).toBe(true)
    expect(st.lockedPairs[h!.pairIdx]).toBe(1)
    expect(st.paths[h!.pairIdx]).toEqual(lockedSnapshot)
    expect(st.paths[otherPair]).toHaveLength(0)
  })

  it('pauses and resumes run timer with 0s wall-clock jump across modals', () => {
    const tm = createRunTimer(1000)
    expect(updateRunTimer(tm, 1000, true)).toBe(0)
    expect(updateRunTimer(tm, 5200, true)).toBe(4)
    // Open Info modal for 30s
    expect(updateRunTimer(tm, 5200, false)).toBe(4)
    expect(updateRunTimer(tm, 20200, false)).toBe(4)
    expect(updateRunTimer(tm, 35200, false)).toBe(4)
    // Close Info modal -> zero jump
    expect(updateRunTimer(tm, 35200, true)).toBe(4)
    expect(updateRunTimer(tm, 37200, true)).toBe(6)
    expect(formatTime(6)).toBe('0:06')
    expect(formatTime(125)).toBe('2:05')
  })

  it('computes accurate 12 unique botanical emblems, scoring, stars, and spoiler-free share cards', () => {
    expect(VINE_PALETTES).toHaveLength(12)
    expect(new Set(VINE_PALETTES.map((p) => p.glyph)).size).toBe(12)
    expect(new Set(VINE_PALETTES.map((p) => p.hex)).size).toBe(12)
    expect(GARDEN_NAMES).toHaveLength(20)

    const d = generateDailyPuzzle('2026-12-27')
    const st = createPuzzleState(d)
    for (let i = 0; i < d.pairs.length; i++) {
      const sol = d.solution[i]
      const s = stateBeginStroke(st, sol[0])
      if (!s || !('active' in s)) throw new Error('Expected active stroke')
      for (let j = 1; j < sol.length; j++) stateStepStroke(st, i, sol[j])
      stateCommitStroke(st, s)
    }

    const rating = computeStarsAndScore(st, 42)
    expect(rating.stars).toBe(3)
    expect(rating.score).toBe(1600 + 400 + 300 + 250)

    const share = buildShareText(st, 42, rating)
    expect(share).toContain(`VINE LINK · Daily #${d.dayNumber} (7×7)`)
    expect(share).toContain('★★★ · 0:42')
    expect(share).toContain('100% cover')
    expect(share).toContain('quickminigames.site/vine-link')
  })
})

describe('Vine Link Canvas — Wave 14 Render-Loop Safety', () => {
  it('guards roundRectPath, hitTest, and drawVineLinkStage against negative/zero/NaN dimensions and t0 > now', () => {
    const calls: string[] = []
    const stubGrad = { addColorStop: () => {} }
    const stubCtx = {
      save: () => {},
      restore: () => {},
      setTransform: () => {},
      clearRect: () => {},
      fillRect: () => {},
      createRadialGradient: () => stubGrad,
      beginPath: () => {},
      closePath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      quadraticCurveTo: () => {},
      bezierCurveTo: () => {},
      arc: (_x: number, _y: number, r: number) => {
        if (!Number.isFinite(r) || r < 0) throw new RangeError(`IndexSizeError: radius ${r}`)
        calls.push('arc')
      },
      ellipse: (_x: number, _y: number, rx: number, ry: number) => {
        if (!Number.isFinite(rx) || rx < 0 || !Number.isFinite(ry) || ry < 0) {
          throw new RangeError(`IndexSizeError: ellipse ${rx},${ry}`)
        }
        calls.push('ellipse')
      },
      fill: () => {},
      stroke: () => {},
      translate: () => {},
      rotate: () => {},
    } as unknown as CanvasRenderingContext2D

    expect(roundRectPath(stubCtx, 0, 0, -10, 20, 5)).toBe(false)
    expect(roundRectPath(stubCtx, 0, 0, 0, 20, 5)).toBe(false)
    expect(roundRectPath(stubCtx, Number.NaN, 0, 20, 20, 5)).toBe(false)
    expect(roundRectPath(stubCtx, 0, 0, 20, 20, -4)).toBe(true)

    const layout = computeVineLayout(360, 352, 7)
    expect(hitTestVineCell(layout, Number.NaN, 10)).toBe(-1)
    expect(hitTestVineCell(layout, -50, -50)).toBe(-1)

    const p = generateDailyPuzzle('2026-12-27')
    const st = createPuzzleState(p)
    stateApplyHint(st)
    const anims: VineAnimStore = {
      bloomStartMs: 999999, // t0 > now!
      pulses: [{ cell: 0, color: '#55b97d', t0: 999999, dur: 520 }],
      particles: [{ x: 100, y: 100, vx: 20, vy: -20, r: 3, color: '#247848', t0: 999999, dur: 500 }],
    }

    const res = drawVineLinkStage({
      ctx: stubCtx,
      layout,
      dpr: 2,
      now: 100, // strictly less than t0!
      state: st,
      activePairIdx: 0,
      kbActive: true,
      kbR: 0,
      kbC: 0,
      kbDrawing: true,
      reduced: false,
      anims,
    })
    expect(res.needsMore).toBe(true)
    expect(calls.length).toBeGreaterThan(0)
  })
})
