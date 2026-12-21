import type { Article, ContentSection, ContentTable, GameGuide } from './types'
import { article as designingMorseRelay } from './articles/designing-morse-relay'
import { article as designingPolytap } from './articles/designing-polytap'
import { article as designingPinwheel } from './articles/designing-pinwheel'
import { guide as guideMinesweeper } from './guides/minesweeper'
import { guide as guideMorseRelay } from './guides/morse-relay'
import { guide as guideReactor } from './guides/reactor'
import { guide as guideSudoku } from './guides/sudoku'
import { guide as guideUnblock } from './guides/unblock'
import { guide as guide2048 } from './guides/2048'
import { guide as guideBeatline } from './guides/beatline'
import { guide as guideFlow } from './guides/flow'
import { guide as guideMahjong } from './guides/mahjong'
import { guide as guideQuarry } from './guides/quarry'
import { article as connectFourFirstPlayerVsOurAi } from './articles/connect-four-first-player-vs-our-ai'
import { article as wordGuessBestOpeningWords } from './articles/word-guess-best-opening-words'
import { article as yahtzee300000GamesThreeStrategies } from './articles/yahtzee-300000-games-three-strategies'
import { guide as guideBattleship } from './guides/battleship'
import { guide as guideBisect } from './guides/bisect'
import { guide as guideClusters } from './guides/clusters'
import { guide as guideOverfold } from './guides/overfold'
import { guide as guidePrismbox } from './guides/prismbox'
import { guide as guideTetris } from './guides/tetris'
import { guide as guideFenceGarden } from './guides/fence-garden'
import { guide as guideGardenTurf } from './guides/garden-turf'
import { guide as guideSproutSums } from './guides/sprout-sums'
import { guide as guideSunflowerDrop } from './guides/sunflower-drop'
import { guide as guideMossIsle } from './guides/moss-isle'
import { guide as guideSlimeSlide } from './guides/slime-slide'
import { guide as guideReversi } from './guides/reversi'
import { guide as guideSnake } from './guides/snake'
import { guide as guidePlopLanding } from './guides/plop-landing'
import { guide as guideOverload } from './guides/overload'
import { guide as guideRicochet } from './guides/ricochet'

// 새 공략/기사는 여기에 등록해야 /guides·sitemap·게임 페이지 링크에 나타난다.
export const GUIDES: GameGuide[] = [
  guideMinesweeper,
  guideMorseRelay,
  guideReactor,
  guideSudoku,
  guideUnblock,
  guide2048,
  guideBeatline,
  guideFlow,
  guideMahjong,
  guideQuarry,
  guideBisect,
  guideClusters,
  guideOverfold,
  guidePrismbox,
  guideTetris,
  guideBattleship,
  guideFenceGarden,
  guideGardenTurf, // #342 Garden Turf 공략
  guideSproutSums,
  guideSunflowerDrop, // #655 Sunflower Drop 공략(12-14 공개)
  guideMossIsle, // #680 Moss Isle 공략(12-19 공개)
  // #494(D-1208-02 R3): 트래픽 상위 20 중 공략 없는 게임, 수치는 측정 스냅숏에서만
  guideSlimeSlide,
  guideReversi,
  guideSnake,
  guidePlopLanding,
  guideOverload,
  guideRicochet,
]

export const ARTICLES: Article[] = [
  designingMorseRelay,
  designingPolytap,
  designingPinwheel,
  connectFourFirstPlayerVsOurAi,
  wordGuessBestOpeningWords,
  yahtzee300000GamesThreeStrategies,
]

export type ContentEntry =
  | { type: 'guide'; entry: GameGuide }
  | { type: 'article'; entry: Article }

export function allContent(): ContentEntry[] {
  return [
    ...GUIDES.map((entry) => ({ type: 'guide' as const, entry })),
    ...ARTICLES.map((entry) => ({ type: 'article' as const, entry })),
  ]
}

export function contentBySlug(slug: string): ContentEntry | undefined {
  return allContent().find((c) => c.entry.slug === slug)
}

/** 처음 낸 날(JSON-LD datePublished). 공략은 예전 이름 그대로 `updated` 칸에 있다(types.ts). 고친 날은 sitemap lastmod. */
export function publishedOn(c: ContentEntry): string {
  return c.type === 'guide' ? c.entry.updated : c.entry.published
}

export function guideForGame(gameSlug: string): GameGuide | undefined {
  return GUIDES.find((g) => g.slug === gameSlug)
}

export function articlesForGame(gameSlug: string): Article[] {
  return ARTICLES.filter((a) => a.relatedGames.includes(gameSlug))
}

/** 대략적 읽기 시간(분) — 영어 기준 230 wpm. 표(캡션·셀)도 읽는 분량에 포함. */
export function readingMinutes(entry: { sections: ContentSection[]; tables?: ContentTable[] }): number {
  const words = [
    ...entry.sections.flatMap((s) => [s.heading, ...s.paragraphs, ...(s.list ?? [])]),
    ...(entry.tables ?? []).flatMap((t) => [t.caption, ...t.columns, ...t.rows.flat()]),
  ]
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length
  return Math.max(1, Math.round(words / 230))
}
