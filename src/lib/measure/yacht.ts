/**
 * Yacht Dice 측정(#493) — 실제 엔진(yahtzee/engine)으로 전략 3종을 시드 고정 N판씩 둔다(게임 i = 엔진 시드 BASE+i).
 * 전략 로직은 scripts/content-sims/yahtzee-strategies.ts와 같다.
 * 실행: npx tsx scripts/measure/yahtzee.mts
 */
import {
  ALL_CATEGORIES,
  UPPER_CATEGORIES,
  bestCategory,
  categoryScore,
  counts,
  createGame,
  grandTotal,
  hold,
  roll,
  score,
  upperBonus,
  upperTotal,
  type Category,
  type State,
} from '@/lib/games/yahtzee/engine'
import { pct } from './rng'

export const N_YACHT = 20000
export const SEED_YACHT = 20261009

type Strategy = { name: string; play: (s: State) => State }

function setHolds(s: State, want: boolean[]): State {
  let out = s
  for (let i = 0; i < 5; i++) if (out.held[i] !== want[i]) out = hold(out, i)
  return out
}

/** A. One roll, then take whatever category scores most right now. */
const noReroll: Strategy = {
  name: 'One roll, best box',
  play: (s) => {
    const r = roll(s)
    return score(r, bestCategory(r)!)
  },
}

/** Hold every die showing the most common face (ties → higher face). */
function holdMostCommon(dice: number[]): boolean[] {
  const c = counts(dice)
  let face = 6
  for (let f = 6; f >= 1; f--) if (c[f] > c[face]) face = f
  return dice.map((d) => d === face)
}

/** B. Chase the most common face for all three rolls, then best box. */
const chaseKind: Strategy = {
  name: 'Chase of-a-kind, best box',
  play: (s) => {
    let r = roll(s)
    while (r.rollsLeft > 0) r = roll(setHolds(r, holdMostCommon(r.dice)))
    return score(r, bestCategory(r)!)
  },
}

/** Longest run of consecutive distinct faces present → the faces in it. */
function longestRun(dice: number[]): number[] {
  const c = counts(dice)
  let best: number[] = []
  let cur: number[] = []
  for (let f = 1; f <= 6; f++) {
    if (c[f] > 0) cur = [...cur, f]
    else cur = []
    if (cur.length > best.length) best = cur
  }
  return best
}

const open = (s: State, cat: Category) => s.scores[cat] === null

/** Expected-ish "par" per box: scoring below par costs future value. */
const PAR: Record<Category, number> = {
  ones: 3, twos: 6, threes: 9, fours: 12, fives: 15, sixes: 18,
  threeKind: 22, fourKind: 13, fullHouse: 20, smallStraight: 24,
  largeStraight: 26, yahtzee: 18, chance: 22,
}

function chooseBox(s: State): Category {
  let best: Category = ALL_CATEGORIES.find((c) => open(s, c))!
  let bestVal = -Infinity
  const upNow = upperTotal(s)
  for (const cat of ALL_CATEGORIES) {
    if (!open(s, cat)) continue
    const v = categoryScore(cat, s.dice)
    let value = v - PAR[cat]
    if ((UPPER_CATEGORIES as readonly string[]).includes(cat)) {
      // Crossing 63 with this box is worth the +35 bonus.
      if (upNow < 63 && upNow + v >= 63) value += 35
    }
    if (cat === 'yahtzee' && v === 50) value += 100
    if (value > bestVal) {
      bestVal = value
      best = cat
    }
  }
  return best
}

function heuristicHolds(s: State): boolean[] | null {
  const d = s.dice
  if (open(s, 'yahtzee') && categoryScore('yahtzee', d) > 0) return null
  if (open(s, 'largeStraight') && categoryScore('largeStraight', d) > 0) return null
  if (open(s, 'fullHouse') && categoryScore('fullHouse', d) > 0 && !open(s, 'yahtzee')) return null
  const c = counts(d)
  const maxCount = Math.max(...c)
  const run = longestRun(d)
  const straightsOpen = open(s, 'smallStraight') || open(s, 'largeStraight')
  if (straightsOpen && maxCount <= 2 && run.length >= 3) {
    if (run.length >= 4 && !open(s, 'largeStraight')) return null // small straight made
    const used = new Set<number>()
    return d.map((f) => (run.includes(f) && !used.has(f) ? (used.add(f), true) : false))
  }
  return holdMostCommon(d)
}

/** C. Situational: straights when they're live, par-aware box choice. */
const heuristic: Strategy = {
  name: 'Situational heuristic',
  play: (s) => {
    let r = roll(s)
    while (r.rollsLeft > 0) {
      const want = heuristicHolds(r)
      if (!want) break
      r = roll(setHolds(r, want))
    }
    return score(r, chooseBox(r))
  },
}


function run(strat: Strategy) {
  const totals: number[] = []
  let bonus = 0
  let fiveKind = 0
  let lgStraight = 0
  let fullHouse = 0
  let zeros = 0
  let upperSum = 0
  for (let i = 0; i < N_YACHT; i++) {
    let s = createGame(SEED_YACHT + i)
    while (s.status === 'playing') s = strat.play(s)
    totals.push(grandTotal(s))
    if (upperBonus(s) > 0) bonus++
    if (s.scores.yahtzee === 50) fiveKind++
    if ((s.scores.largeStraight ?? 0) > 0) lgStraight++
    if ((s.scores.fullHouse ?? 0) > 0) fullHouse++
    zeros += ALL_CATEGORIES.filter((c) => s.scores[c] === 0).length
    upperSum += upperTotal(s)
  }
  totals.sort((a, b) => a - b)
  return {
    mean: (totals.reduce((a, b) => a + b, 0) / N_YACHT).toFixed(1),
    median: totals[Math.floor(0.5 * (N_YACHT - 1))],
    over200Pct: pct(totals.filter((x) => x >= 200).length, N_YACHT),
    upperBonusPct: pct(bonus, N_YACHT),
    fiveKindPct: pct(fiveKind, N_YACHT),
    largeStraightPct: pct(lgStraight, N_YACHT),
    fullHousePct: pct(fullHouse, N_YACHT),
    zeroBoxes: (zeros / N_YACHT).toFixed(2),
    upperAvg: (upperSum / N_YACHT).toFixed(1),
  }
}

export function measureYacht() {
  return { games: N_YACHT, oneRoll: run(noReroll), chaseKind: run(chaseKind), situational: run(heuristic) }
}
