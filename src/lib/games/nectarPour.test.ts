import { describe, expect, it } from 'vitest'
import {
  MAX_CAMPAIGN_LEVEL,
  NECTARS,
  VIAL_CAPACITY,
  applyPour,
  buildShareText,
  canPour,
  clamp,
  computePourCount,
  computeStars,
  createPuzzleState,
  generateCampaignLevel,
  generateDailyPuzzle,
  getCampaignConfig,
  getDailyNumber,
  getUtcDayKey,
  isCompleteVial,
  isDeadlocked,
  isSolved,
  solvePuzzle,
  starString,
  stateAddSpareVial,
  statePour,
  stateRestart,
  stateUndo,
} from './nectarPour'
import { computeVialLayout, roundRectPath } from './nectarPourCanvas'

describe('nectarPour pure deterministic engine', () => {
  it('defines 12 colorblind-safe distinct botanical nectars with unique IDs and motifs', () => {
    expect(NECTARS).toHaveLength(12)
    const ids = new Set(NECTARS.map((n) => n.id))
    const emblems = new Set(NECTARS.map((n) => n.emblem))
    const names = new Set(NECTARS.map((n) => n.name))
    expect(ids.size).toBe(12)
    expect(emblems.size).toBe(12)
    expect(names.size).toBe(12)
  })

  it('enforces exact pour rules, contiguous group pouring, and cork-seal immutability', () => {
    const vials = [
      [0, 1, 2, 2],
      [2, 2],
      [1, 1, 1, 1], // already sealed
      [],
    ]
    expect(canPour(vials, 0, 1)).toBe(true)
    expect(computePourCount(vials, 0, 1)).toBe(2)
    expect(canPour(vials, 2, 3)).toBe(false) // sealed vial cannot pour
    expect(canPour(vials, 3, 1)).toBe(false) // empty vial cannot pour
    expect(canPour(vials, 0, 0)).toBe(false) // self pour forbidden
    expect(canPour(vials, -1, 1)).toBe(false) // OOB safe
    expect(canPour(vials, 0, 99)).toBe(false) // OOB safe

    const res = applyPour(vials, 0, 1)
    expect(res).not.toBeNull()
    expect(res!.count).toBe(2)
    expect(res!.vials[0]).toEqual([0, 1])
    expect(res!.vials[1]).toEqual([2, 2, 2, 2])
    expect(res!.completedTarget).toBe(true)
    expect(isCompleteVial(res!.vials[1])).toBe(true)
    expect(res!.solved).toBe(false)
  })

  it('caps pours at remaining target vial capacity', () => {
    const vials = [
      [0, 3, 3, 3],
      [1, 2, 3],
    ]
    expect(computePourCount(vials, 0, 1)).toBe(1)
    const res = applyPour(vials, 0, 1)!
    expect(res.vials[0]).toEqual([0, 3, 3])
    expect(res.vials[1]).toEqual([1, 2, 3, 3])
  })

  it('detects exact win and deadlock states cleanly', () => {
    const solved = [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [],
      [],
    ]
    expect(isSolved(solved)).toBe(true)
    expect(isDeadlocked(solved)).toBe(false)

    // Every vial full with mismatched colors -> 0 legal pours -> deadlocked
    const dead = [
      [0, 1, 0, 1],
      [1, 0, 1, 0],
    ]
    expect(isSolved(dead)).toBe(false)
    expect(isDeadlocked(dead)).toBe(true)

    // Adding a spare empty vial immediately resolves deadlock
    const st = createPuzzleState({
      mode: 'campaign',
      seedStr: 'dead-test',
      numColors: 2,
      emptyCount: 0,
      palette: [0, 1],
      vials: dead,
      par: 6,
      solutionLen: 4,
      attempt: 0,
      level: 1,
    })
    expect(st.deadlocked).toBe(true)
    expect(stateAddSpareVial(st)).toBe(true)
    expect(st.deadlocked).toBe(false)
    expect(st.vials).toHaveLength(3)
  })

  it('Wave 7 H1 invariant: Undo preserves +1 Spare Vial across pre-spare snapshots and allows re-pouring into spare', () => {
    const p = generateCampaignLevel(1)
    const st = createPuzzleState(p)
    const baseLen = st.vials.length

    // Find a legal first move BEFORE adding spare vial
    let firstFrom = -1
    let firstTo = -1
    outer: for (let i = 0; i < st.vials.length; i++) {
      for (let j = 0; j < st.vials.length; j++) {
        if (canPour(st.vials, i, j)) {
          firstFrom = i
          firstTo = j
          break outer
        }
      }
    }
    expect(firstFrom).toBeGreaterThanOrEqual(0)
    expect(statePour(st, firstFrom, firstTo)).not.toBeNull()
    expect(st.moves).toBe(1)

    // Add +1 Spare Vial (only allowed once per board)
    expect(stateAddSpareVial(st)).toBe(true)
    expect(stateAddSpareVial(st)).toBe(false)
    expect(st.spareUsed).toBe(true)
    expect(st.spareIdx).toBe(baseLen)
    expect(st.vials).toHaveLength(baseLen + 1)

    // Pour from a non-empty, non-complete vial into the spare vial
    const srcForSpare = st.vials.findIndex((v) => v.length > 0 && !isCompleteVial(v))
    expect(srcForSpare).toBeGreaterThanOrEqual(0)
    expect(statePour(st, srcForSpare, st.spareIdx)).not.toBeNull()
    expect(st.moves).toBe(2)
    expect(st.vials[st.spareIdx].length).toBeGreaterThan(0)

    // Undo move 2 (post-spare snapshot)
    expect(stateUndo(st)).toBe(true)
    expect(st.moves).toBe(1)
    expect(st.spareUsed).toBe(true)
    expect(st.vials).toHaveLength(baseLen + 1)
    expect(st.vials[st.spareIdx]).toEqual([])

    // Undo move 1 (pre-spare snapshot!) -> spare vial MUST STILL BE PRESERVED!
    expect(stateUndo(st)).toBe(true)
    expect(st.moves).toBe(0)
    expect(st.spareUsed).toBe(true)
    expect(st.spareIdx).toBe(baseLen)
    expect(st.vials).toHaveLength(baseLen + 1)
    expect(st.vials[st.spareIdx]).toEqual([])

    // Pour into the preserved spare vial again
    expect(statePour(st, firstFrom, st.spareIdx)).not.toBeNull()
    expect(st.moves).toBe(1)
    expect(st.vials[st.spareIdx].length).toBeGreaterThan(0)

    // Restart clears spare vial cleanly
    stateRestart(st)
    expect(st.spareUsed).toBe(false)
    expect(st.spareIdx).toBe(-1)
    expect(st.vials).toHaveLength(baseLen)
    expect(st.moves).toBe(0)
  })

  it('produces 100% deterministic boards across repeated calls and covers all 12 botanical nectars', () => {
    const d1 = generateDailyPuzzle('2026-12-27')
    const d2 = generateDailyPuzzle('2026-12-27')
    expect(d1).toEqual(d2)

    const c1 = generateCampaignLevel(76)
    const c2 = generateCampaignLevel(76)
    expect(c1).toEqual(c2)
    expect(c1.vials).toHaveLength(11) // 9 colors + 2 empty (becomes 12 with +1 Spare Vial)

    const seenNectars = new Set<number>()
    for (let lvl = 1; lvl <= 25; lvl++) {
      for (const id of generateCampaignLevel(lvl).palette) seenNectars.add(id)
    }
    expect(seenNectars.size).toBe(12)
  })

  it('verifies all 100 Progressive Campaign levels are 100% forward-solver solvable with valid replay', () => {
    for (let lvl = 1; lvl <= MAX_CAMPAIGN_LEVEL; lvl++) {
      const cfg = getCampaignConfig(lvl)
      const p = generateCampaignLevel(lvl)
      expect(p.level).toBe(lvl)
      expect(p.numColors).toBe(cfg.colors)
      expect(p.vials.length).toBe(cfg.colors + cfg.emptyCount)
      expect(p.solutionLen).toBeGreaterThan(0)
      expect(Number.isFinite(p.par) && p.par >= p.solutionLen).toBe(true)

      // Every color in palette must appear exactly VIAL_CAPACITY times, zero NaN/OOB
      const counts = new Map<number, number>()
      for (const vial of p.vials) {
        expect(vial.length).toBeLessThanOrEqual(VIAL_CAPACITY)
        for (const c of vial) {
          expect(Number.isInteger(c) && c >= 0 && c < NECTARS.length).toBe(true)
          counts.set(c, (counts.get(c) ?? 0) + 1)
        }
      }
      expect(counts.size).toBe(cfg.colors)
      for (const cnt of counts.values()) expect(cnt).toBe(VIAL_CAPACITY)

      // Forward solver must produce a valid sequence of legal pours reaching solved state
      const sol = solvePuzzle(p.vials, cfg.colors >= 8 ? 12000 : 6000)
      expect(sol, `Campaign level ${lvl} must be solvable`).not.toBeNull()
      const st = createPuzzleState(p)
      for (const mv of sol!) {
        const res = statePour(st, mv.from, mv.to)
        expect(res, `Campaign level ${lvl} move ${mv.from}->${mv.to}`).not.toBeNull()
      }
      expect(st.solved, `Campaign level ${lvl} replay ends solved`).toBe(true)
    }
  }, 30000)

  it('verifies 1,000 consecutive Daily UTC seeds are 100% forward-solver solvable with zero NaN/OOB', () => {
    const baseMs = Date.UTC(2026, 0, 1)
    const seenNectars = new Set<number>()
    for (let dayOffset = 0; dayOffset < 1000; dayOffset++) {
      const d = new Date(baseMs + dayOffset * 86400000)
      const dayKey = getUtcDayKey(d)
      const p = generateDailyPuzzle(dayKey)
      expect(p.mode).toBe('daily')
      expect(p.dayNumber).toBe(dayOffset + 1)
      expect(p.numColors).toBe(6)
      expect(p.vials).toHaveLength(8)
      expect(p.solutionLen).toBeGreaterThanOrEqual(8)
      expect(Number.isFinite(p.par) && p.par >= p.solutionLen).toBe(true)
      expect(p.attempt).toBeGreaterThanOrEqual(0)

      for (const id of p.palette) seenNectars.add(id)

      // Spot-replay solver on every 10th day + verify solver directly on all 1,000 (generateDailyPuzzle already solves via solvePuzzle)
      if (dayOffset % 10 === 0) {
        const sol = solvePuzzle(p.vials, 5000)
        expect(sol, `Daily ${dayKey} must be solvable`).not.toBeNull()
        const st = createPuzzleState(p)
        for (const mv of sol!) {
          expect(statePour(st, mv.from, mv.to)).not.toBeNull()
        }
        expect(st.solved).toBe(true)
      }
    }
    expect(seenNectars.size).toBe(12)
  }, 30000)

  it('handles stars, share cards, clamp, and UTC day keys cleanly without NaN', () => {
    expect(clamp(Number.NaN, 0, 1)).toBe(0)
    expect(clamp(-5, 0, 1)).toBe(0)
    expect(clamp(9, 0, 1)).toBe(1)
    expect(getDailyNumber('2026-01-01')).toBe(1)
    expect(getDailyNumber('invalid')).toBe(1)
    expect(computeStars(10, 10)).toBe(3)
    expect(computeStars(13, 10)).toBe(2)
    expect(computeStars(25, 10)).toBe(1)
    expect(starString(3)).toBe('★★★')
    expect(starString(2)).toBe('★★☆')
    expect(starString(1)).toBe('★☆☆')

    const st = createPuzzleState(generateDailyPuzzle('2026-12-27'))
    const text = buildShareText(st)
    expect(text).toContain('NECTAR POUR · Daily #361')
    expect(text).toContain('quickminigames.site/nectar-pour')
  })

  it('guarantees >= 10px bottom clearance for SPARE label on 360x740 12-vial boards and guards roundRectPath', () => {
    // 360x740 mobile stage canvas is ~308x350px; test even tighter 296x340px with 12 vials
    for (const [w, h] of [
      [296, 340],
      [308, 350],
      [338, 350],
      [516, 406],
    ]) {
      for (const n of [5, 8, 9, 11, 12]) {
        const lay = computeVialLayout(w, h, n)
        expect(lay.slots).toHaveLength(n)
        expect(lay.vialW).toBeGreaterThanOrEqual(34)
        expect(lay.vialH).toBeGreaterThanOrEqual(92)
        expect(lay.bottomClearance, `${w}x${h} n=${n} bottomClearance`).toBeGreaterThanOrEqual(10)
        for (const s of lay.slots) {
          expect(s.x).toBeGreaterThanOrEqual(0)
          expect(s.x + lay.vialW).toBeLessThanOrEqual(w)
          expect(s.y).toBeGreaterThanOrEqual(0)
          expect(s.y + lay.vialH + lay.labelOffsetY).toBeLessThanOrEqual(h - 10)
        }
      }
    }

    // Wave 14 roundRectPath guards against negative/zero/NaN dimensions
    const mockCtx = {
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      quadraticCurveTo: () => {},
      closePath: () => {},
    } as unknown as CanvasRenderingContext2D
    expect(roundRectPath(mockCtx, 0, 0, 0, 10, 4)).toBe(false)
    expect(roundRectPath(mockCtx, 0, 0, -5, 10, 4)).toBe(false)
    expect(roundRectPath(mockCtx, 0, 0, Number.NaN, 10, 4)).toBe(false)
    expect(roundRectPath(mockCtx, 0, 0, 40, 20, -3)).toBe(true)
    expect(roundRectPath(mockCtx, 0, 0, 40, 20, 999)).toBe(true)
  })
})
