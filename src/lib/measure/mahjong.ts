/**
 * Mahjong Solitaire 측정(#493) — 실제 엔진(mahjong/engine)의 시드 고정 판(createGame(seed), 모두 풀 수 있게 생성)을
 * 짝 고르는 습관 3종 × 섞기 0회/최대 3회로 끝까지 둔다. 로직은 scripts/content-sims/mahjong.ts와 같다.
 * 실행: npx tsx scripts/measure/mahjong.mts
 */
import { LAYOUT, availableMatches, createGame, freeTiles, mulberry32, removePair, shuffle, type State } from '@/lib/games/mahjong/engine'
import { pct } from './rng'

/** 한 판이 수십 ms라 표본을 줄인다(원 시뮬 500판) */
export const N_MAHJONG = 120

type Policy = (s: State, rng: () => number) => [number, number]

const randomPick: Policy = (s, rng) => {
  const m = availableMatches(s)
  return m[Math.floor(rng() * m.length)]
}
// What the in-game Hint button highlights: availableMatches(s)[0].
const hintPick: Policy = (s) => availableMatches(s)[0]

const zOf = (i: number) => LAYOUT[i].z
// Heuristic: (1) if all remaining copies of a face are free, clear them (can't hurt);
// (2) otherwise prefer the pair that frees the most new tiles; (3) then higher layers;
// (4) then tiles at the ends of long rows (smaller "|x - centre|" penalty reversed).
const keyOf = (s: State, i: number) => {
  const t = s.tiles[i]!
  return t.kind === 'flower' || t.kind === 'season' ? t.kind : `${t.kind}:${t.value}`
}
const smartPick: Policy = (s) => {
  const m = availableMatches(s)
  const free = new Set(freeTiles(s))
  const remain = new Map<string, number>()
  const freeCount = new Map<string, number>()
  s.tiles.forEach((t, i) => {
    if (!t) return
    const k = keyOf(s, i)
    remain.set(k, (remain.get(k) ?? 0) + 1)
    if (free.has(i)) freeCount.set(k, (freeCount.get(k) ?? 0) + 1)
  })
  let best = m[0]
  let bestScore = -Infinity
  for (const [i, j] of m) {
    const k = keyOf(s, i)
    const safe = remain.get(k) === freeCount.get(k) ? 1000 : 0
    const after = removePair(s, i, j)
    const newlyFree = freeTiles(after).filter((x) => !free.has(x)).length
    const score = safe + newlyFree * 10 + zOf(i) + zOf(j)
    if (score > bestScore) {
      bestScore = score
      best = [i, j]
    }
  }
  return best
}

interface Outcome { cleared: boolean; tilesLeft: number; shufflesUsed: number }

function play(seed: number, policy: Policy, useShuffles: boolean): Outcome {
  const rng = mulberry32(seed ^ 0x5bd1e995)
  let s = createGame(seed)
  let shufflesUsed = 0
  if (!useShuffles) s = { ...s, shufflesLeft: 0 }
  for (;;) {
    if (s.status === 'won') return { cleared: true, tilesLeft: 0, shufflesUsed }
    const m = availableMatches(s)
    if (m.length === 0) {
      if (useShuffles && s.shufflesLeft > 0) {
        s = shuffle(s, rng)
        shufflesUsed++
        continue
      }
      return { cleared: false, tilesLeft: s.tiles.filter(Boolean).length, shufflesUsed }
    }
    const [i, j] = policy(s, rng)
    s = removePair(s, i, j)
  }
}


export function measureMahjong() {
  let freeSum = 0
  let matchSum = 0
  for (let seed = 1; seed <= N_MAHJONG; seed++) {
    const s = createGame(seed)
    freeSum += freeTiles(s).length
    matchSum += availableMatches(s).length
  }
  const run = (policy: Policy, useShuffles: boolean) => {
    let cleared = 0
    let left = 0
    for (let seed = 1; seed <= N_MAHJONG; seed++) {
      const o = play(seed, policy, useShuffles)
      if (o.cleared) cleared++
      else left += o.tilesLeft
    }
    return { clearedPct: pct(cleared, N_MAHJONG), tilesLeftWhenStuck: (left / Math.max(1, N_MAHJONG - cleared)).toFixed(1) }
  }
  return {
    deals: N_MAHJONG,
    tiles: LAYOUT.length,
    openingFreeTiles: (freeSum / N_MAHJONG).toFixed(1),
    openingPairs: (matchSum / N_MAHJONG).toFixed(1),
    random: { noShuffle: run(randomPick, false), shuffles: run(randomPick, true) },
    hint: { noShuffle: run(hintPick, false), shuffles: run(hintPick, true) },
    planned: { noShuffle: run(smartPick, false), shuffles: run(smartPick, true) },
  }
}
