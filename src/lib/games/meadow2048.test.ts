import { describe, expect, it } from 'vitest'
import {
  DAILY_TIERS,
  DAILY_TITLES,
  LADDER,
  MAX_CAMPAIGN_LEVEL,
  MEADOW_2048_PALETTE,
  PAR_SLACK,
  UNDO_MAX,
  boardSignature,
  buildShareText,
  canUndo,
  computeRating,
  createGameState,
  createRunTimer,
  deadCells,
  findHint,
  formatTime,
  getCampaignConfig,
  getCampaignTable,
  getDailyConfig,
  getDailyNumber,
  getEndlessConfig,
  getUtcDayKey,
  isDead,
  ladderGoalFor,
  legalDirs,
  maxOf,
  simulateMove,
  slideLine,
  stateApplySunbeamPrune,
  stateMove,
  stateUndo,
  tileInfo,
  updateRunTimer,
  validStart,
  type MoveDir,
} from './meadow2048'

describe('Meadow 2048 pure deterministic botanical merge engine', () => {
  it('enforces authentic single-merge-per-tile slide physics and Mossy Stone barriers', () => {
    // Classic 2048 double-merge prevention: [2,2,2,2] -> [4,4,0,0], NOT [8,0,0,0]
    expect(slideLine([2, 2, 2, 2])).toEqual({ out: [4, 4, 0, 0], gained: 8, merges: [0, 1] })
    expect(slideLine([2, 2, 4, 0])).toEqual({ out: [4, 4, 0, 0], gained: 4, merges: [0] })
    expect(slideLine([4, 2, 2, 0])).toEqual({ out: [4, 4, 0, 0], gained: 4, merges: [1] })

    // Mossy Stone (-1) splits a line into independent segments and never moves or merges
    expect(slideLine([2, 2, -1, 4, 4])).toEqual({ out: [4, 0, -1, 8, 0], gained: 12, merges: [0, 3] })
    expect(slideLine([0, 2, -1, 2, 0])).toEqual({ out: [2, 0, -1, 2, 0], gained: 0, merges: [] })

    // 4x4 directional moves
    const board = [
      2, 2, 0, 0,
      4, 0, 4, 0,
      0, 0, 0, 0,
      8, 8, 8, 8,
    ]
    const left = simulateMove(board, 4, 3)
    expect(left.moved).toBe(true)
    expect(left.gained).toBe(4 + 8 + 16 + 16)
    expect(left.maxMerge).toBe(16)
    expect(left.board).toEqual([
      4, 0, 0, 0,
      8, 0, 0, 0,
      0, 0, 0, 0,
      16, 16, 0, 0,
    ])

    // Mossy Stone blocks vertical merge across stone in 5x5
    const b5 = new Array<number>(25).fill(0)
    b5[2] = 4 // row 0 col 2
    b5[7] = -1 // row 1 col 2 (Mossy Stone)
    b5[12] = 4 // row 2 col 2
    const up = simulateMove(b5, 5, 0)
    expect(up.moved).toBe(false)
    expect(up.board[2]).toBe(4)
    expect(up.board[7]).toBe(-1)
    expect(up.board[12]).toBe(4)

    // Dead-board detection ONLY when 0 empty cells AND 0 adjacent equal positive tiles
    const checkerboard = [
      2, 4, 2, 4,
      4, 2, 4, 2,
      2, 4, 2, 4,
      4, 2, 4, 2,
    ]
    expect(isDead(checkerboard, 4)).toBe(true)
    expect(legalDirs(checkerboard, 4)).toEqual([])

    const almostDead = checkerboard.slice()
    almostDead[15] = 4 // adjacent to index 14 (4)
    expect(isDead(almostDead, 4)).toBe(false)
    expect(legalDirs(almostDead, 4).length).toBeGreaterThan(0)
  })

  it('verifies 100/100 Campaign boards are unique, valid, deterministic, and tier-accurate', () => {
    const table = getCampaignTable()
    expect(table).toHaveLength(MAX_CAMPAIGN_LEVEL)

    const sigs = new Set<string>()
    const titles = new Set<string>()
    for (let l = 1; l <= MAX_CAMPAIGN_LEVEL; l++) {
      const cfg = getCampaignConfig(l)
      expect(cfg.mode).toBe('campaign')
      expect(cfg.level).toBe(l)
      expect(cfg.board).not.toBeNull()
      expect(cfg.board!.length).toBe(cfg.n * cfg.n)
      expect(validStart(cfg.board!, cfg.n, cfg.target), `level ${l} validStart`).toBe(true)
      expect(deadCells(cfg.board!, cfg.n), `level ${l} deadCells`).toEqual([])

      const stones = cfg.board!.filter((v) => v < 0).length
      expect(stones).toBe(cfg.stones)

      if (l <= 25) {
        expect(cfg.tierId).toBe('meadow')
        expect(cfg.n).toBe(4)
        expect(cfg.stones).toBe(0)
        expect(cfg.target).toBe(l <= 12 ? 128 : 256)
      } else if (l <= 55) {
        expect(cfg.tierId).toBe('orchard')
        expect(cfg.n).toBe(4)
        expect(cfg.stones).toBe(0)
        expect(cfg.target).toBe(512)
      } else if (l <= 85) {
        expect(cfg.tierId).toBe('canopy')
        expect(cfg.n).toBe(5)
        expect(cfg.stones).toBe(2)
        expect(cfg.target).toBe(1024)
      } else {
        expect(cfg.tierId).toBe('master')
        expect(cfg.n).toBe(5)
        expect(cfg.stones).toBe(1)
        expect(cfg.target).toBe(2048)
      }

      sigs.add(boardSignature(cfg.n, cfg.board!))
      titles.add(cfg.title)

      // Deterministic config repeatability
      const cfg2 = getCampaignConfig(l)
      expect(cfg2.board).toEqual(cfg.board)
      expect(cfg2.par).toBe(cfg.par)
    }

    expect(sigs.size).toBe(100)
    expect(titles.size).toBe(100)
  })

  it('verifies 1,000/1,000 Daily UTC boards are valid, deterministic, and have 0 modulo aliasing', () => {
    const tierTitlePairs = new Set<string>()
    const tierSlackPairs = new Set<string>()
    const dayBoards = new Set<string>()
    const baseUtc = Date.UTC(2026, 0, 1)

    for (let i = 0; i < 1000; i++) {
      const dk = getUtcDayKey(new Date(baseUtc + i * 86_400_000))
      const cfg = getDailyConfig(dk)
      expect(cfg.mode).toBe('daily')
      expect(cfg.dayKey).toBe(dk)
      expect(cfg.dayNumber).toBe(i + 1)
      expect(getDailyNumber(dk)).toBe(i + 1)
      expect(cfg.board).not.toBeNull()
      expect(validStart(cfg.board!, cfg.n, cfg.target), `daily ${dk} validStart`).toBe(true)
      expect(deadCells(cfg.board!, cfg.n), `daily ${dk} deadCells`).toEqual([])
      expect(cfg.board!.filter((v) => v < 0).length).toBe(cfg.stones)

      tierTitlePairs.add(`${cfg.tierId}|${cfg.title}`)
      tierSlackPairs.add(`${cfg.tierId}|${cfg.slackIdx}`)
      dayBoards.add(`${dk}:${boardSignature(cfg.n, cfg.board!)}`)

      // Exact determinism check on sampled days
      if (i % 97 === 0) {
        const again = getDailyConfig(dk)
        expect(again.board).toEqual(cfg.board)
        expect(again.spawnSeed).toBe(cfg.spawnSeed)
      }
    }

    // Coprime 3 tiers × 7 titles = 21 pairs; de-aliased 3 tiers × 3 par-slack = 9 pairs
    expect(tierTitlePairs.size).toBe(DAILY_TIERS.length * DAILY_TITLES.length)
    expect(tierSlackPairs.size).toBe(DAILY_TIERS.length * PAR_SLACK.length)
    expect(dayBoards.size).toBe(1000)
  })

  it('proves multi-step Undo exact deterministic PRNG replay and Sunbeam Prune monotonic invariance', () => {
    const st = createGameState(getCampaignConfig(1))
    const initBoard = st.board.slice()
    const initRng = st.rng

    // Make 4 legal moves
    const chosenDirs: MoveDir[] = []
    for (let step = 0; step < 4; step++) {
      const dirs = legalDirs(st.board, st.n)
      expect(dirs.length).toBeGreaterThan(0)
      const d = dirs[0]
      const res = stateMove(st, d)
      expect(res.moved).toBe(true)
      chosenDirs.push(d)
    }
    const boardAfter4 = st.board.slice()
    const scoreAfter4 = st.score
    const rngAfter4 = st.rng
    expect(st.moves).toBe(4)
    expect(st.undoStack.length).toBe(4)

    // Undo all 4 moves back to exact start
    for (let step = 0; step < 4; step++) {
      expect(canUndo(st)).toBe(true)
      const u = stateUndo(st)
      expect(u?.undone).toBe(true)
    }
    expect(st.board).toEqual(initBoard)
    expect(st.rng).toBe(initRng)
    expect(st.score).toBe(0)
    expect(st.moves).toBe(0)
    expect(canUndo(st)).toBe(false)

    // Replay the exact same 4 moves -> identical board, score, and RNG state!
    for (const d of chosenDirs) {
      expect(stateMove(st, d).moved).toBe(true)
    }
    expect(st.board).toEqual(boardAfter4)
    expect(st.score).toBe(scoreAfter4)
    expect(st.rng).toBe(rngAfter4)

    // Sunbeam Prune clears ALL lowest-value tiles, latches rescueUsed=true, and acts as Undo barrier
    st.board = [
      2, 4, 2, 8,
      4, 2, 16, 4,
      8, 4, 32, 2,
      16, 8, 4, 64,
    ]
    st.maxTile = maxOf(st.board)
    const prune = stateApplySunbeamPrune(st)
    expect(prune).not.toBeNull()
    expect(prune!.rescued).toBe(true)
    expect(prune!.kind).toBe('lowest')
    expect(prune!.value).toBe(2)
    expect(prune!.count).toBe(4)
    expect(st.board.filter((v) => v === 2).length).toBe(0)
    expect(st.rescueUsed).toBe(true)
    expect(st.undoStack.length).toBe(0)
    expect(canUndo(st)).toBe(false)

    // Second Sunbeam Prune is strictly rejected
    expect(stateApplySunbeamPrune(st)).toBeNull()

    // A move made AFTER Sunbeam Prune can be undone, while rescueUsed remains monotonically true!
    const postDir = legalDirs(st.board, st.n)[0]
    expect(stateMove(st, postDir).moved).toBe(true)
    expect(canUndo(st)).toBe(true)
    const postUndo = stateUndo(st)
    expect(postUndo?.undone).toBe(true)
    expect(postUndo?.rescueUsed).toBe(true)
    expect(st.rescueUsed).toBe(true)
    expect(stateApplySunbeamPrune(st)).toBeNull()

    // Corner-tie edge case: when every active tile shares the same lowest value, only 1 tile nearest corner is removed
    const tieState = createGameState(getEndlessConfig(42))
    tieState.board = [
      0, 0, 0, 0,
      0, 2, 0, 0,
      0, 0, 2, 0,
      2, 0, 0, 0,
    ]
    const tiePrune = stateApplySunbeamPrune(tieState)
    expect(tiePrune?.kind).toBe('corner')
    expect(tiePrune?.cells).toEqual([12]) // bottom-left corner (distance 0)
    expect(tieState.board.filter((v) => v > 0).length).toBe(2)

    // Undo stack caps cleanly at UNDO_MAX
    const capState = createGameState(getEndlessConfig(77))
    for (let i = 0; i < UNDO_MAX + 15; i++) {
      const dirs = legalDirs(capState.board, capState.n)
      if (!dirs.length) break
      stateMove(capState, dirs[i % dirs.length])
    }
    expect(capState.undoStack.length).toBeLessThanOrEqual(UNDO_MAX)
  })

  it('supports Classic Endless milestones, non-mutating Smart Hint, scoring/share, and pause-safe timer', () => {
    const end = createGameState(getEndlessConfig(999))
    expect(end.mode).toBe('endless')
    expect(end.n).toBe(4)
    expect(end.board.filter((v) => v > 0).length).toBe(2)
    expect(ladderGoalFor(end)).toBe(2048)

    // Endless milestone crossing does not stop the run
    end.board = [
      1024, 1024, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
      0, 0, 0, 0,
    ]
    end.maxTile = 1024
    const msRes = stateMove(end, 3)
    expect(msRes.moved).toBe(true)
    expect(msRes.milestones).toEqual([2048])
    expect(end.won).toBe(false)
    expect(ladderGoalFor(end)).toBe(4096)

    // Smart Hint never mutates state
    const daily = createGameState(getDailyConfig('2026-12-27'))
    const snapBoard = daily.board.slice()
    const hint = findHint(daily)
    expect(hint).not.toBeNull()
    expect(hint!.message.startsWith('Hint:')).toBe(true)
    expect(daily.board).toEqual(snapBoard)
    expect(daily.moves).toBe(0)

    // Win rating & share text
    daily.score = 4200
    daily.moves = Math.max(10, daily.config.par - 15)
    daily.won = true
    const rating = computeRating(daily)
    expect(rating.stars).toBe(3)
    expect(rating.pureBonus).toBe(500)
    expect(rating.parBonus).toBe((daily.config.par - daily.moves) * 10)
    const share = buildShareText(daily, 95, rating)
    expect(share).toContain(`Meadow 2048 · Daily #${daily.dayNumber}`)
    expect(share).toContain('quickminigames.site/meadow-2048')
    expect(tileInfo(2048)?.name).toBe('Golden Lotus')

    // Pause-safe timer
    const tm = createRunTimer(1000)
    expect(updateRunTimer(tm, 1000, true)).toBe(0)
    expect(updateRunTimer(tm, 4500, true)).toBe(3)
    expect(updateRunTimer(tm, 4500, false)).toBe(3)
    expect(updateRunTimer(tm, 19500, false)).toBe(3)
    expect(updateRunTimer(tm, 19500, true)).toBe(3)
    expect(updateRunTimer(tm, 21500, true)).toBe(5)
    expect(formatTime(125)).toBe('2:05')
  })

  it('proves WCAG AAA (> 7.0:1) relative luminance contrast across EVERY botanical tile stop and HUD/status token', () => {
    const hexToRgb = (h: string): [number, number, number] => {
      const n = parseInt(h.slice(1), 16)
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    }
    const lum = ([r, g, b]: [number, number, number]) => {
      const f = (v: number) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    }
    const ratio = (fg: string, bg: string) => {
      const x = lum(hexToRgb(fg))
      const y = lum(hexToRgb(bg))
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
    }

    // 1. All 13 botanical ladder tiles across BOTH gradient stops a & b (minimum 7.80:1, maximum 14.37:1)
    let minTileRatio = Infinity
    let maxTileRatio = 0
    for (const tile of LADDER) {
      const ra = ratio(tile.ink, tile.a)
      const rb = ratio(tile.ink, tile.b)
      expect(ra, `${tile.v} ${tile.name} ink on stop a (${tile.a})`).toBeGreaterThan(7.0)
      expect(rb, `${tile.v} ${tile.name} ink on stop b (${tile.b})`).toBeGreaterThan(7.0)
      minTileRatio = Math.min(minTileRatio, ra, rb)
      maxTileRatio = Math.max(maxTileRatio, ra, rb)
    }
    expect(minTileRatio).toBeGreaterThanOrEqual(7.79)
    expect(maxTileRatio).toBeGreaterThanOrEqual(14.36)

    // 2. All DOM HUD, status/hint strip, Sunbeam gold, done pill, over-par warning, rescue prompt, and stage labels
    const pairs: Array<[string, string, string, number]> = [
      ['DOM ink on card', MEADOW_2048_PALETTE.domInk, MEADOW_2048_PALETTE.domCardBg, 15.6],
      ['DOM soft on card', MEADOW_2048_PALETTE.domSoft, MEADOW_2048_PALETTE.domCardBg, 10.3],
      ['DOM ink on bg', MEADOW_2048_PALETTE.domInk, MEADOW_2048_PALETTE.domBg, 13.5],
      ['DOM soft on bg', MEADOW_2048_PALETTE.domSoft, MEADOW_2048_PALETTE.domBg, 9.0],
      ['DOM inverted toast', MEADOW_2048_PALETTE.domCardBg, MEADOW_2048_PALETTE.domInk, 15.6],
      ['DOM Sunbeam gold pill', MEADOW_2048_PALETTE.domGoldFg, MEADOW_2048_PALETTE.domGoldBg, 10.0],
      ['DOM done/goal pill', MEADOW_2048_PALETTE.domDoneFg, MEADOW_2048_PALETTE.domDoneBg, 9.0],
      ['DOM primary forest button', MEADOW_2048_PALETTE.domForestFg, MEADOW_2048_PALETTE.domForest, 10.7],
      ['DOM over-par warning on card', MEADOW_2048_PALETTE.domWarnFg, MEADOW_2048_PALETTE.domCardBg, 10.6],
      ['DOM over-par warning on tint', MEADOW_2048_PALETTE.domWarnFg, MEADOW_2048_PALETTE.domWarnBg, 8.9],
      ['Rescue banner fg/bg', MEADOW_2048_PALETTE.rescueFg, MEADOW_2048_PALETTE.rescueBg, 14.8],
      ['Stage ivory on stageTop', MEADOW_2048_PALETTE.stageLabelIvory, MEADOW_2048_PALETTE.stageTop, 7.39],
      ['Stage ivory on stageBot', MEADOW_2048_PALETTE.stageLabelIvory, MEADOW_2048_PALETTE.stageBot, 11.3],
    ]
    for (const [label, fg, bg, floor] of pairs) {
      const cr = ratio(fg, bg)
      expect(cr, label).toBeGreaterThan(7.0)
      expect(cr, `${label} exact floor`).toBeGreaterThanOrEqual(floor)
    }
  })
})
