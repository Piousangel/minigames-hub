import type { Collection } from './collections'

/**
 * 클라이언트용 가벼운 컬렉션 색인(카드 808). 원천은 `collections.ts`이고, 이 파일은 클라이언트가 실제로 읽는 것
 * (지금은 nextGame.ts가 오리지널 판정에 쓰는 'original-games'의 `games`)만 같은 순서로 옮긴 사본이다.
 * collections.ts를 값으로 import하면 컬렉션 13개의 title·metaDescription·intro·faq 본문이 게임 쪽 첫 JS에 통째로 실린다.
 * 서버 컴포넌트·페이지(/collection/*, CollectionLinks 등)는 지금처럼 collections.ts를 읽는다(여기서는 타입만 가져와 번들에 안 들어간다).
 * collections.ts의 'original-games' 멤버를 고치면 여기도 같은 자리를 고친다 — 어긋나면 collectionIndex.test.ts가 실패한다.
 */
export type CollectionIndexEntry = Readonly<Pick<Collection, 'games'>>

export const collectionIndex: Readonly<Record<string, CollectionIndexEntry>> = {
  'original-games': {
    games: [
      'slime-slide', 'plop-landing', 'acorn-hop', 'fence-garden', 'sprout-sums', 'sunflower-drop', 'moss-isle', 'halve-it', 'true-hue', 'dead-level', 'tile-bloom', 'nectar-pour', 'petal-stack', 'meadow-peaks', 'nonogram-bloom', 'vine-link', 'honeycomb-hexa', 'dewdrop-pop', 'bloom-cascade', 'botanical-mahjong', 'meadow-freecell', 'spider-bloom', 'meadow-sudoku', 'clover-klondike', 'meadow-2048',
      'ricochet', 'splice', 'quarry', 'decant', 'duplex', 'pinwheel', 'overfold', 'sonar', 'latch', 'flywheel',
      'overdub', 'deepdive', 'umbra', 'reactor', 'cleave', 'fuse', 'polytap', 'ripple', 'ticker', 'backspace',
      'stackpot', 'zero-hour', 'overload', 'prospector', 'flapjack', 'interlock', 'handful',
    ],
  },
}
