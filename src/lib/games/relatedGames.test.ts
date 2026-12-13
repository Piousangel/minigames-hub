import { describe, expect, it } from 'vitest'
import { DEFAULT_META, gameMeta } from './gameMeta'
import { gamePages } from './registry'
import { pickRelated, slugHash } from './relatedGames'

/**
 * #511 관련 게임 결정론 순환 — ① 같은 입력 → 같은 출력 ② 카테고리 안 노출 균등(어떤 카드도 그 카테고리 쪽의 30% 초과 금지)
 * + 자기 제외·카드 수 6·같은 카테고리 ≥3장.
 */
const N = 6
const pool = gamePages.map((g) => ({ slug: g.slug, category: (gameMeta[g.slug] ?? DEFAULT_META).category }))
const cat = (slug: string) => (gameMeta[slug] ?? DEFAULT_META).category

describe('pickRelated (#511)', () => {
  it('① 같은 입력 → 같은 출력(두 번 불러도, 풀 순서를 뒤집어도)', () => {
    const reversed = [...pool].reverse()
    for (const g of pool) {
      const a = pickRelated(g.slug, pool, N).map((x) => x.slug)
      expect(pickRelated(g.slug, pool, N).map((x) => x.slug)).toEqual(a)
      expect(pickRelated(g.slug, reversed, N).map((x) => x.slug)).toEqual(a)
    }
  })

  it('자기 제외 · 카드 수 6 · 중복 없음 · 같은 카테고리 ≥3장', () => {
    for (const g of pool) {
      const r = pickRelated(g.slug, pool, N).map((x) => x.slug)
      expect(r).toHaveLength(N)
      expect(r).not.toContain(g.slug)
      expect(new Set(r).size).toBe(N)
      expect(r.filter((s) => cat(s) === g.category).length).toBeGreaterThanOrEqual(3)
    }
  })

  it('② 카테고리 안 노출: 어떤 카드도 그 카테고리 쪽의 30% 초과 등장 안 함, 편차 ≤1', () => {
    const cats = [...new Set(pool.map((g) => g.category))]
    for (const c of cats) {
      const pages = pool.filter((g) => g.category === c)
      const count = new Map(pages.map((g) => [g.slug, 0]))
      for (const g of pages) for (const x of pickRelated(g.slug, pool, N)) if (x.category === c) count.set(x.slug, count.get(x.slug)! + 1)
      const vals = [...count.values()]
      expect(Math.max(...vals), `${c}: 최대 노출`).toBeLessThanOrEqual(Math.floor(pages.length * 0.3))
      expect(Math.max(...vals) - Math.min(...vals), `${c}: 노출 편차`).toBeLessThanOrEqual(1)
    }
  })

  it('예전 고정(첫 6장)과 달리 같은 카테고리 쪽들이 같은 6장을 공유하지 않는다', () => {
    const puzzle = pool.filter((g) => g.category === 'Puzzle')
    const sets = new Set(puzzle.map((g) => pickRelated(g.slug, pool, N).map((x) => x.slug).sort().join(',')))
    expect(sets.size).toBe(puzzle.length)
  })

  it('작은 풀: 같은 카테고리가 모자라면 다른 카테고리로 채우고, 모르는 slug도 결정론', () => {
    const tiny = [
      { slug: 'a', category: 'X' },
      { slug: 'b', category: 'X' },
      { slug: 'c', category: 'Y' },
      { slug: 'd', category: 'Y' },
      { slug: 'e', category: 'Z' },
    ]
    const r = pickRelated('a', tiny, 3).map((x) => x.slug)
    expect(r[0]).toBe('b')
    expect(r).toHaveLength(3)
    expect(r).not.toContain('a')
    expect(pickRelated('zz', tiny, 3)).toEqual(pickRelated('zz', tiny, 3))
    expect(pickRelated('a', tiny, 0)).toEqual([])
    expect(slugHash('2048')).toBe(slugHash('2048'))
  })
})
