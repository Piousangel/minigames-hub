/**
 * Memory Game 측정(#493) — 실제 엔진(memory/engine newMemoryGame·flip)으로 시드 고정 N판을 기억력이 다른 봇 3종이 끝까지 둔다.
 *  - perfect: 본 카드를 전부 기억(짝을 아는 카드가 나오면 바로 맞춤, 첫 장은 늘 처음 보는 카드).
 *  - recent4: 가장 최근에 본 카드 4장만 기억. - none: 아무것도 기억 못 하고 뒤집힌 적 없는 카드 중 무작위 두 장.
 * 실행: npx tsx scripts/measure/memory-game.mts
 */
import { PERFECT_MOVES, clearMismatch, flip, newMemoryGame, type MemoryState } from '@/lib/games/memory/engine'
import { mulberry32 } from './rng'

export const N_MEMORY = 5000

function play(seed: number, capacity: number) {
  const deal = mulberry32(seed)
  const pick = mulberry32(seed ^ 0x9e3779b9)
  let s: MemoryState = newMemoryGame(deal)
  const seen: number[] = [] // 최근 본 카드(뒤쪽이 최신)
  const remember = (i: number) => {
    const k = seen.indexOf(i)
    if (k >= 0) seen.splice(k, 1)
    seen.push(i)
    while (seen.length > capacity) seen.shift()
  }
  const open = () => s.cards.map((c, i) => i).filter((i) => !s.cards[i].matched)
  const knownPair = () => {
    for (const a of seen)
      for (const b of seen) if (a < b && !s.cards[a].matched && s.cards[a].kind === s.cards[b].kind) return [a, b]
    return null
  }
  while (!s.won && s.moves < 500) {
    const pair = knownPair()
    if (pair) {
      s = clearMismatch(flip(flip(s, pair[0]), pair[1]))
      continue
    }
    const fresh = open().filter((i) => !seen.includes(i))
    const pool = fresh.length ? fresh : open()
    const a = pool[Math.floor(pick() * pool.length)]
    s = flip(s, a)
    remember(a)
    const match = seen.find((b) => b !== a && !s.cards[b].matched && s.cards[b].kind === s.cards[a].kind)
    let b: number
    if (match !== undefined) b = match
    else {
      const rest = open().filter((i) => i !== a && !seen.includes(i))
      const pool2 = rest.length ? rest : open().filter((i) => i !== a)
      b = pool2[Math.floor(pick() * pool2.length)]
    }
    s = flip(s, b)
    remember(b)
    s = clearMismatch(s)
  }
  return s.moves
}

function run(capacity: number) {
  const xs = Array.from({ length: N_MEMORY }, (_, i) => play(1 + i, capacity)).sort((a, b) => a - b)
  return {
    mean: (xs.reduce((a, b) => a + b, 0) / N_MEMORY).toFixed(1),
    median: xs[Math.floor(N_MEMORY / 2)],
    best: xs[0],
    worst: xs[N_MEMORY - 1],
    under14Pct: ((100 * xs.filter((x) => x < 14).length) / N_MEMORY).toFixed(1),
  }
}

export function measureMemory() {
  return { games: N_MEMORY, perfectMoves: PERFECT_MOVES, perfect: run(16), recent4: run(4), none: run(0) }
}
