import { gameIndex } from '@/lib/games/gameIndex'
import { gameMeta } from '@/lib/games/gameMeta'
import { hashSeed, mulberry32 } from '@/lib/today'
import { MILLISECONDS_PER_DAY, nextDayUTC, prevDayUTC } from '@/lib/dailyStreak'

/**
 * "내일의 스포트라이트" 선정 — 날짜만으로 하루 한 게임을 고르는 순수 함수들.
 * 서버·저장소가 없어도 모든 브라우저가 같은 날 같은 게임을 얻는다.
 *
 * 풀(N개)을 N일 한 주기로 돌린다: 주기마다 시드 셔플한 순열을 하루씩 소비하므로
 * 정렬된 한 주기 안에서는 모든 게임이 정확히 한 번 나온다. 주기가 바뀔 때 전날과
 * 같은 게임이 이어지면 새 순열의 첫째·둘째를 맞바꾼다(N ≥ 3 에서만 보장).
 *
 * #314 후보 편입 날짜: 풀 크기가 바뀌면 순열이 통째로 달라지므로(#301 Unblock·#313 Snake 때 40일 중 39일), 날짜마다 그날의 풀을 따로 정한다.
 * - FOUNDING_SPOTLIGHT_POOL(2026-12-02 기준 33개 — #313 Snake까지)은 언제나 후보.
 * - 그 뒤 데일리가 된 게임은 gameMeta `dailySince` 날짜부터만 후보. 그래서 게임을 추가해도 그 날짜 전의 선정은 그대로다.
 * - 풀이 바뀌는 날(편입일)에는 새 순열이 전날 게임을 다시 고를 수 있어, 그때만 순열을 거슬러 다른 게임을 고른다
 *   (전날 게임·다음 날 게임과 겹치지 않게).
 * 남은 한계: FOUNDING 게임이 데일리에서 빠지면(게임 내리기) 그날부터 순열이 달라진다.
 */

/** 'YYYY-MM-DD'(UTC) → 1970-01-01부터의 일수. 형식이 틀리거나 없는 날짜면 null. */
export function dayNumberUTC(date: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const milliseconds = Date.parse(`${date}T00:00:00Z`)
  if (Number.isNaN(milliseconds)) return null
  // 2026-02-30처럼 달력에 없는 날짜가 다음 달로 넘어가 파싱되는 경우를 걸러낸다.
  if (new Date(milliseconds).toISOString().slice(0, 10) !== date) return null
  return Math.floor(milliseconds / MILLISECONDS_PER_DAY)
}

/** 주기 번호를 시드로 한 Fisher–Yates 셔플(입력은 정렬된 풀). */
function shuffledCycle(sortedPool: readonly string[], cycleIndex: number): string[] {
  const random = mulberry32(hashSeed(`spotlight:${cycleIndex}`))
  const shuffled = [...sortedPool]
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1))
    ;[shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]]
  }
  return shuffled
}

function cyclePermutation(sortedPool: readonly string[], cycleIndex: number): string[] {
  const permutation = shuffledCycle(sortedPool, cycleIndex)
  if (cycleIndex > 0 && sortedPool.length >= 3) {
    // 직전 주기의 맞바꿈은 인덱스 0·1만 건드리므로 마지막 원소는 원본 순열과 같다.
    const previousLast = shuffledCycle(sortedPool, cycleIndex - 1)[sortedPool.length - 1]
    if (permutation[0] === previousLast) {
      ;[permutation[0], permutation[1]] = [permutation[1], permutation[0]]
    }
  }
  return permutation
}

interface CycleSlot {
  permutation: string[]
  position: number
}

/** 그날이 풀 순열의 어느 자리인가. 풀이 비었거나 날짜가 틀리면 null. */
function cycleSlot(date: string, pool: readonly string[]): CycleSlot | null {
  const dayNumber = dayNumberUTC(date)
  const sortedPool = [...new Set(pool)].sort()
  if (dayNumber === null || sortedPool.length === 0) return null
  const poolSize = sortedPool.length
  const cycleIndex = Math.floor(dayNumber / poolSize)
  const position = ((dayNumber % poolSize) + poolSize) % poolSize
  return { permutation: cyclePermutation(sortedPool, cycleIndex), position }
}

/** 고정된 풀에서 그날의 게임(풀 크기 N 주기 순열). 풀이 날짜마다 다르면 pickSpotlightOn을 쓴다. */
export function pickSpotlight(date: string, pool: readonly string[]): string | null {
  const slot = cycleSlot(date, pool)
  return slot ? slot.permutation[slot.position] : null
}

/** 스포트라이트 후보: slug + 후보가 되는 날짜(없으면 처음부터 후보). */
export interface SpotlightCandidate {
  slug: string
  since?: string
}

/** 그날의 풀(정렬·중복 제거). since는 'YYYY-MM-DD'라 문자열 비교가 곧 날짜 비교다. */
function poolOn(date: string, candidates: readonly SpotlightCandidate[]): string[] {
  const pool = candidates.filter((candidate) => candidate.since === undefined || candidate.since <= date).map((c) => c.slug)
  return [...new Set(pool)].sort()
}

function samePool(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((slug, index) => slug === b[index])
}

/**
 * 날짜마다 풀이 다를 수 있는 선정(#314). 풀이 전날과 같으면 pickSpotlight와 똑같다 — 그래서 후보를 늘려도
 * 그 후보의 since 전 날짜는 바뀌지 않는다. 풀이 바뀐 날만, 순열이 고른 게임이 전날 게임이나 다음 날 게임과 같으면
 * 순열을 한 칸씩 거슬러 겹치지 않는 게임을 고른다(풀 3개 이상).
 */
export function pickSpotlightOn(date: string, candidates: readonly SpotlightCandidate[]): string | null {
  const pool = poolOn(date, candidates)
  const slot = cycleSlot(date, pool)
  if (!slot) return null
  const picked = slot.permutation[slot.position]
  const previousDate = prevDayUTC(date)
  if (pool.length < 3 || samePool(pool, poolOn(previousDate, candidates))) return picked
  // 편입일: 전날 게임(전날도 편입일일 수 있어 재귀 — 편입일이 이어지는 만큼만 거슬러 간다)과 다음 날 순열 게임을 피한다.
  const previousPick = pickSpotlightOn(previousDate, candidates)
  // 다음 날 게임은 '그날 풀이 다음 날에도 그대로라면'으로 계산한다 — 다음 날 풀(D+1 편입 게임)에 기대면, 나중에 D+1 편입
  // 게임을 추가할 때 이미 예고된 D 선정이 바뀐다. 다음 날도 편입일이면 그쪽이 previousPick으로 D를 피한다.
  const nextPick = pickSpotlight(nextDayUTC(date), pool)
  // 거슬러 가는 자리(position-1 … 0)는 편입 전 날짜라 새 순열로는 안 나온 게임이다. position이 0 근처면 순열 끝으로
  // 넘어가 그 주기 뒤쪽 날과 한 번 겹칠 수 있다(전날·다음 날과는 겹치지 않는다) — 편입일 하루짜리 예외.
  for (let back = 0; back < pool.length; back++) {
    const slug = slot.permutation[(slot.position - back + pool.length) % pool.length]
    if (slug !== previousPick && slug !== nextPick) return slug
  }
  return picked
}

/** 2026-12-02 기준 데일리 후보 33개(#313 Snake 포함) — 편입 날짜 없이 언제나 후보. 이 목록을 고치면 지난 선정이 통째로 바뀐다. */
export const FOUNDING_SPOTLIGHT_POOL: readonly string[] = [
  'acorn-hop', 'bankshot', 'bearing', 'beatline', 'clusters', 'decant', 'deepdive', 'duplex',
  'equate', 'flapjack', 'grasp', 'gravwell', 'handful', 'hogline', 'hunch', 'interlock',
  'loopgrid', 'overfold', 'plop-landing', 'prismbox', 'quadle', 'quarry', 'recoil', 'ricochet',
  'slime-slide', 'snake', 'sonar', 'splice', 'stackpot', 'strata', 'turntile', 'unblock', 'word-guess',
]

/** 데일리 모드가 있는 게임 slug(registry 순서). */
export function dailyGameSlugs(): string[] {
  return gameIndex.map((page) => page.slug).filter((slug) => gameMeta[slug]?.daily === true)
}

/**
 * 실제 후보: 데일리 게임 중 FOUNDING이거나 dailySince가 있는 게임. dailySince 없이 새로 데일리가 된 게임은
 * 후보에서 뺀다(지난 선정을 바꾸지 않도록) — spotlight 테스트가 그 누락을 잡는다.
 */
export function spotlightCandidates(): SpotlightCandidate[] {
  const founding = new Set(FOUNDING_SPOTLIGHT_POOL)
  return dailyGameSlugs().flatMap((slug): SpotlightCandidate[] => {
    if (founding.has(slug)) return [{ slug }]
    const since = gameMeta[slug]?.dailySince
    return since ? [{ slug, since }] : []
  })
}

export function spotlightFor(date: string): string | null {
  return pickSpotlightOn(date, spotlightCandidates())
}
