import { describe, expect, it } from 'vitest'
import { gamePages } from '@/lib/games/registry'
import { allContent, articlesForGame, guideForGame } from './index'
import { moreGuidesForGame, moreGuidesForGuide } from './related'

const content = allContent()
const slugs = content.map((c) => c.entry.slug)

describe("'More guides' 고르기(#662)", () => {
  it('게임 쪽: 3개, 서로 다르고, 그 게임 자신의 공략·기사(Go deeper에 이미 있는 것)는 없다', () => {
    for (const g of gamePages) {
      const more = moreGuidesForGame(g.slug).map((l) => l.slug)
      const own = [guideForGame(g.slug)?.slug, ...articlesForGame(g.slug).map((a) => a.slug)].filter(Boolean)
      expect(more, g.slug).toHaveLength(3)
      expect(new Set(more).size, g.slug).toBe(3)
      for (const s of own) expect(more, `${g.slug} → 자기 글 ${s}`).not.toContain(s)
      for (const s of more) expect(slugs).toContain(s)
    }
  })

  it('가이드 쪽: 3개, 서로 다르고, 자기 자신은 없다', () => {
    for (const s of slugs) {
      const more = moreGuidesForGuide(s).map((l) => l.slug)
      expect(more, s).toHaveLength(3)
      expect(new Set(more).size, s).toBe(3)
      expect(more, s).not.toContain(s)
    }
    expect(moreGuidesForGuide('no-such-guide')).toEqual([])
  })

  it('가이드·기사마다 유입 쪽 ≥10(자기 게임 쪽 + 다른 게임 쪽 More guides + 다른 가이드 쪽 + /guides 허브, 푸터 제외)', () => {
    const inbound = new Map(slugs.map((s) => [s, new Set<string>(['/guides'])]))
    for (const g of gamePages) {
      const own = [guideForGame(g.slug)?.slug, ...articlesForGame(g.slug).map((a) => a.slug)].filter((s): s is string => Boolean(s))
      for (const s of [...own, ...moreGuidesForGame(g.slug).map((l) => l.slug)]) inbound.get(s)!.add(`/${g.slug}`)
    }
    for (const s of slugs) for (const l of moreGuidesForGuide(s)) inbound.get(l.slug)!.add(`/guides/${s}`)
    const low = slugs.filter((s) => inbound.get(s)!.size < 10).map((s) => `${s}=${inbound.get(s)!.size}`)
    expect(low).toEqual([])
  })

  it('링크 글은 검색용 짧은 제목(seoTitle)이 있으면 그것', () => {
    const l = moreGuidesForGuide('sudoku').concat(moreGuidesForGame('2048'))
    for (const x of l) {
      const c = content.find((e) => e.entry.slug === x.slug)!
      expect(x.title).toBe(c.entry.seoTitle ?? c.entry.title)
    }
  })
})
