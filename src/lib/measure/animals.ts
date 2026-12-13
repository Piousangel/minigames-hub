/**
 * 2048 Animals 측정(#493) — 2048과 같은 엔진(g2048/engine)이라 2048 측정과 겹치지 않는 이 게임 고유 장치만 잰다:
 *  - Friend chain(garden.nextChain: 합치기가 이어진 이동 수, 한 번에 2개 합치면 +2)
 *  - 동물 도감(friends.ts: 평생 최고 타일까지의 동물 = 만남, 'New friend!' = 평생 첫 만남)
 * 뱀 가중 1수 앞보기 조종(g2048 측정과 같은 정책)으로 2048 측정과 다른 시드 구간을 둔다. 플레이어 P명 × 한 명당 G판.
 * 실행: npx tsx scripts/measure/2048-animals.mts
 */
import { applyMove, move, newGame } from '@/lib/games/g2048/engine'
import { nextChain } from '@/lib/games/g2048/garden'
import { LADDER, friendMeet } from '@/lib/games/g2048/friends'
import { snakePolicy } from './g2048'
import { mulberry32, pct } from './rng'

export const ANIMAL_PLAYERS = 50
export const ANIMAL_GAMES = 20
const SEED0 = 50_000

const tiles = (b: number[][]) => b.flat().filter((v) => v > 0).length

function play(seed: number, lifetime: number) {
  const rng = mulberry32(seed)
  let s = newGame(rng)
  let chain = 0
  let longest = 0
  let moves = 0
  let chained = 0
  let roundMax = Math.max(...s.board.flat())
  let life = lifetime
  let newFriends = 0
  while (!s.over && moves < 100000) {
    const d = snakePolicy(s, rng)
    const slid = applyMove(s.board, d)
    const n = move(s, d, rng)
    if (n === s) break
    const merges = tiles(s.board) - tiles(slid.board)
    chain = nextChain(chain, merges)
    if (chain > 1) chained++
    longest = Math.max(longest, chain)
    // 이번 이동에 합쳐서 만든 최고 값 — 밀린 판의 최고 중 이전 판에 없던 값(합치기만, 스폰 제외)
    const mergedMax = merges > 0 ? Math.max(...slid.board.flat()) : 0
    const meet = friendMeet(roundMax, mergedMax, life)
    if (meet?.kind === 'lifetime') newFriends++
    if (meet) roundMax = meet.value
    life = Math.max(life, roundMax)
    s = n
    moves++
  }
  return { longest, chainedShare: chained / Math.max(1, moves), maxTile: Math.max(...s.board.flat()), newFriends }
}

export function measureAnimals() {
  const longest: number[] = []
  let chainedSum = 0
  const firstLion: number[] = []
  const firstTiger: number[] = []
  let metTiger = 0
  let metBear = 0
  let metDragon = 0
  let friends = 0
  for (let p = 0; p < ANIMAL_PLAYERS; p++) {
    let life = 0
    let lion = -1
    let tiger = -1
    for (let g = 0; g < ANIMAL_GAMES; g++) {
      const r = play(SEED0 + p * ANIMAL_GAMES + g, life)
      longest.push(r.longest)
      chainedSum += r.chainedShare
      friends += r.newFriends
      life = Math.max(life, r.maxTile)
      if (lion < 0 && life >= 256) lion = g + 1
      if (tiger < 0 && life >= 512) tiger = g + 1
    }
    if (lion > 0) firstLion.push(lion)
    if (tiger > 0) firstTiger.push(tiger)
    if (life >= 512) metTiger++
    if (life >= 1024) metBear++
    if (life >= 2048) metDragon++
  }
  longest.sort((a, b) => a - b)
  firstLion.sort((a, b) => a - b)
  firstTiger.sort((a, b) => a - b)
  const games = ANIMAL_PLAYERS * ANIMAL_GAMES
  return {
    players: ANIMAL_PLAYERS,
    gamesEach: ANIMAL_GAMES,
    animals: LADDER.length,
    medianLongestChain: longest[Math.floor(games / 2)],
    maxLongestChain: longest[games - 1],
    chainedMovePct: ((100 * chainedSum) / games).toFixed(1),
    medianGamesToLion: firstLion[Math.floor(firstLion.length / 2)] ?? -1,
    lionPlayersPct: pct(firstLion.length, ANIMAL_PLAYERS),
    medianGamesToTiger: firstTiger[Math.floor(firstTiger.length / 2)] ?? -1,
    tigerPlayersPct: pct(metTiger, ANIMAL_PLAYERS),
    bearPlayersPct: pct(metBear, ANIMAL_PLAYERS),
    dragonPlayersPct: pct(metDragon, ANIMAL_PLAYERS),
    newFriendsPerPlayer: (friends / ANIMAL_PLAYERS).toFixed(1),
  }
}
