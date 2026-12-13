/**
 * 관련 게임 카드 고르기(#511, D-1208-01 ②) — slug 시드 결정론 순환.
 *
 * 예전엔 `[...같은 카테고리, ...나머지].slice(0, 6)`이라 같은 카테고리의 모든 쪽에 같은 카드 6장이 나왔다
 * (Puzzle 51쪽이 같은 6장 → check:thin ③ 틀 5-gram). 지금은:
 *   1. 같은 카테고리 게임(자기 포함)을 slug 해시 순서로 둥글게 세운다(등록 순서와 무관).
 *   2. 자기 바로 다음부터 시계 방향으로 최대 n장 — 카테고리 안 각 카드가 정확히 min(n, m-1)번 나온다(노출 균등).
 *   3. 같은 카테고리가 모자라면 다른 카테고리 게임을 slug 해시 순서 + 자기 해시 오프셋으로 채운다.
 * Math.random·Date 없음 — 같은 입력이면 같은 출력(SSR·빌드 간 안정).
 */

export interface RelatedCandidate {
  slug: string
  category: string
}

/** FNV-1a 32비트 — 동기·순수(빌드·브라우저 같은 값) */
export function slugHash(slug: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < slug.length; i++) {
    h ^= slug.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

const byHash = <T extends RelatedCandidate>(a: T, b: T) =>
  slugHash(a.slug) - slugHash(b.slug) || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0)

export function pickRelated<T extends RelatedCandidate>(currentSlug: string, pool: readonly T[], n: number): T[] {
  if (n <= 0) return []
  const current = pool.find((g) => g.slug === currentSlug)
  const category = current?.category
  // 같은 카테고리 둥근 줄(자기 포함 — 자기 자리가 시작점)
  const ring = pool.filter((g) => g.category === category || g.slug === currentSlug).sort(byHash)
  const at = ring.findIndex((g) => g.slug === currentSlug)
  const same: T[] = []
  for (let i = 1; i < ring.length && same.length < n; i++) {
    const g = ring[((at < 0 ? -1 : at) + i + ring.length) % ring.length]
    if (g.slug !== currentSlug) same.push(g)
  }
  if (same.length >= n) return same
  const rest = pool.filter((g) => g.category !== category && g.slug !== currentSlug).sort(byHash)
  const fill: T[] = []
  const start = rest.length ? slugHash(currentSlug) % rest.length : 0
  for (let i = 0; i < rest.length && same.length + fill.length < n; i++) fill.push(rest[(start + i) % rest.length])
  return [...same, ...fill]
}
