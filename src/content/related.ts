import { DEFAULT_META, gameMeta, type GameCategory } from '@/lib/games/gameMeta'
import { gamePages } from '@/lib/games/registry'
import { allContent, type ContentEntry } from '.'
import type { Article } from './types'

/**
 * '다른 가이드' 고르기(#662). 가이드 30쪽은 쪽당 유입이 2쪽(자기 게임 + /guides)뿐이었다 — 게임 쪽 'More guides'와
 * 가이드 쪽 끝 'More guides'로 같은 카테고리의 다른 공략·기사를 건다.
 * - 카테고리 = 그 글이 다루는 게임(공략 = 그 게임, 기사 = relatedGames[0])의 gameMeta 카테고리.
 * - 결정론(빌드마다 같음) + 고르게: 게임 쪽은 카테고리 안 i번째 게임이 목록의 i×n번째부터 n개, 가이드 쪽은 목록의 바로 뒤 n개.
 *   한 가이드로 몰리지 않는다(쪽마다 유입 ≥10은 related.test.ts가 지킨다).
 * - 같은 카테고리 글이 모자라면 전체 목록에서 같은 방식으로 채운다.
 */
export type GuideLink = { slug: string; title: string; kind: 'guide' | Article['kind'] }

const categoryOf = (gameSlug: string): GameCategory => (gameMeta[gameSlug] ?? DEFAULT_META).category
const gamesOf = (c: ContentEntry): string[] => (c.type === 'guide' ? [c.entry.slug] : c.entry.relatedGames)
const contentCategory = (c: ContentEntry): GameCategory => categoryOf(gamesOf(c)[0] ?? '')

/** 링크 글 = 검색용 짧은 제목(seoTitle)이 있으면 그것, 없으면 제목 */
const toLink = (c: ContentEntry): GuideLink => ({
  slug: c.entry.slug,
  title: c.entry.seoTitle ?? c.entry.title,
  kind: c.type === 'guide' ? 'guide' : c.entry.kind,
})

/** list를 start부터 한 바퀴 돌며 skip이 아닌 글을 picked에 n개까지 채운다 */
function fill(picked: ContentEntry[], list: ContentEntry[], start: number, n: number, skip: (c: ContentEntry) => boolean) {
  for (let k = 0; k < list.length && picked.length < n; k++) {
    const c = list[(start + k) % list.length]
    if (!skip(c) && !picked.includes(c)) picked.push(c)
  }
}

/** 게임 쪽 'More guides' — 그 게임 자신의 공략·기사(이미 'Go deeper'에 있는 것)는 뺀다 */
export function moreGuidesForGame(gameSlug: string, n = 3, content: ContentEntry[] = allContent()): GuideLink[] {
  const cat = categoryOf(gameSlug)
  const own = (c: ContentEntry) => gamesOf(c).includes(gameSlug)
  const peers = gamePages.filter((p) => categoryOf(p.slug) === cat)
  const i = Math.max(0, peers.findIndex((p) => p.slug === gameSlug))
  const picked: ContentEntry[] = []
  fill(picked, content.filter((c) => contentCategory(c) === cat), i * n, n, own)
  fill(picked, content, Math.max(0, gamePages.findIndex((p) => p.slug === gameSlug)) * n, n, own)
  return picked.map(toLink)
}

/** 가이드 쪽 끝 'More guides' — 같은 카테고리 목록에서 자기 바로 뒤 n개 */
export function moreGuidesForGuide(slug: string, n = 3, content: ContentEntry[] = allContent()): GuideLink[] {
  const self = content.find((c) => c.entry.slug === slug)
  if (!self) return []
  const sameCat = content.filter((c) => contentCategory(c) === contentCategory(self))
  const picked: ContentEntry[] = []
  const isSelf = (c: ContentEntry) => c === self
  fill(picked, sameCat, sameCat.indexOf(self) + 1, n, isSelf)
  fill(picked, content, content.indexOf(self) + 1, n, isSelf)
  return picked.map(toLink)
}
