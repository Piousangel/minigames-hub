import type { GameGuide } from '../types'

// 수치 출처(#326): 엔진 `solveHop`(전수 탐색)·`legalMoves`·`botRate`로 12판 모두 계산. 첫 수 341개 각각에 대해
// 남은 턴 안에 풀리는지 솔버로 다시 풀었다(최소 턴 유지 45, 한도 안 불가능 12). 봇은 판마다 2,000회·시드 7.
export const guide: GameGuide = {
  slug: 'fence-garden',
  title: 'Fence Garden Strategy: Solve It Backwards From the Last Fence',
  seoTitle: 'Fence Garden Strategy and Solutions',
  description:
    'A solver checked all 341 opening moves across Fence Garden’s 12 gardens: only 45 keep the fewest turns. How the puzzles work, how to solve gardens 1 to 3, and the mistakes that cost turns.',
  updated: '2026-12-02',
  sections: [
    {
      heading: 'The short answer',
      paragraphs: [
        'Fence Garden is solved backwards: find the one gap that finally separates the flowers from the burrs, then work out which tile Mallang must stand on to close it, and only then pick your first hop. Each turn Mallang hops up to two tiles and then builds exactly one fence on a side of the tile it is standing on. A garden is done when the patch Mallang is in holds every flower and not a single burr.',
        'That order matters more than it looks. I ran the game’s own solver over every legal first move in all 12 gardens — 341 of them. Only 45, about 13%, still lead to a fewest-turn finish. Twelve of them make the garden impossible within the turn limit, so a careless opener can lose before you have noticed anything is wrong.',
      ],
    },
    {
      heading: 'How the 12 gardens are built',
      paragraphs: [
        'Every garden is a 5×5 board with one to three burrs, one or two flowers and up to four stone wall pieces. The board edge always counts as a wall, and stone pieces count exactly like your fences. Gardens 1 to 6 can be fenced in 3 turns and gardens 7 to 12 in 4; you always get two spare turns on top. The fewest number shown in the game is the number the solver found, so it is always reachable.',
        'Most gardens have very few right answers. Counting distinct final sets of fences that finish in the fewest turns, six of the 12 gardens have exactly one, and none has more than three. Guessing does not work either: a bot that plays random moves (but never cuts a flower away from Mallang) wins at most 6.8% of the time on any garden, and a bot that greedily closes burr sides each turn wins 0% on five gardens.',
      ],
    },
    {
      heading: 'Gardens 1 to 3, step by step',
      paragraphs: [
        'Garden 1 is the strictest board in the set: of its 29 possible first moves, exactly one keeps the 3-turn solution, and five lose the garden outright. The flower sits in the bottom-left corner and a stone wall already runs above the third tile of the left column. Hop down to that tile and fence its right side, then hop down one and fence the right side again, then once more on the bottom tile. Three fences plus the stone wall and the board edge make a narrow strip holding the flower, with both burrs outside.',
        'Garden 2 flips the idea. The flower is far away in the lower left, but the only burr is in the top row. Instead of fencing the flower in, fence the burr out: hop to the right edge just below the corner and fence above you, hop one left and fence above again, then hop up beside the burr and fence the side between you. The burr is shut into the top-right corner and everything else, flower included, is Mallang’s patch.',
        'Garden 3 has no stone walls at all, and the flower sits on the right edge. The fastest answer is the smallest patch possible: hop onto the flower tile and fence one of its open sides, then stay put twice — tapping Mallang keeps it where it is — and fence the other two. The board edge closes the fourth side.',
      ],
    },
    {
      heading: 'The single-tile trick',
      paragraphs: [
        'Garden 3 is not a one-off. In five of the 12 gardens (3, 6, 7, 11 and 12) one of the fewest-turn solutions is simply to hop onto the flower and fence every open side of that tile while staying put. Whenever there is only one flower, count its open sides first: if that number equals the fewest turns, you may already have the answer. Stone walls and the board edge lower the count, which is why an edge flower can take three turns and a middle flower four.',
      ],
    },
    {
      heading: 'Mistakes the solver keeps finding',
      paragraphs: [
        'The most tempting opener is also the worst. Of the 24 first moves that put a fence right against a burr, only 2 keep the fewest turns. A fence next to a burr feels productive, but a burr in open ground has four sides to close and you only need the shortest boundary between flowers and burrs, which often runs nowhere near the burr. The first fence belongs on that boundary.',
      ],
      list: [
        'Walling yourself out. Hops cannot cross fences or burrs, so a fence built early can leave Mallang unable to reach the tile it needs next. Build the far side of the boundary first and the near side last.',
        'Forgetting that Mallang must be inside. The win check looks at the patch Mallang is standing in, so finishing on the wrong side of your own fence does not count.',
        'Ignoring stone walls. A gap beside a stone piece often needs one fence where open ground needs two. Trace the boundary along stones and the board edge before you place anything.',
        'Adding fences after you pass the fewest. Every garden allows two spare turns, but extra fences rarely fix a bad order. Undo a step or two and try a different first hop instead.',
      ],
    },
  ],
  tables: [
    {
      caption: 'All 12 gardens: fewest turns, pieces on the board, and how many first moves keep the fewest (solver, every legal first move).',
      columns: ['Garden', 'Fewest turns', 'Flowers', 'Burrs', 'Stone pieces', 'First moves', 'Keep the fewest'],
      rows: [
        ['1', '3', '1', '2', '4', '29', '1'],
        ['2', '3', '1', '1', '3', '25', '2'],
        ['3', '3', '1', '2', '0', '36', '3'],
        ['4', '3', '1', '3', '1', '18', '1'],
        ['5', '3', '1', '2', '1', '21', '6'],
        ['6', '3', '1', '3', '3', '34', '3'],
        ['7', '4', '1', '3', '4', '29', '4'],
        ['8', '4', '2', '2', '2', '18', '4'],
        ['9', '4', '2', '3', '3', '33', '9'],
        ['10', '4', '2', '3', '4', '32', '4'],
        ['11', '4', '1', '3', '1', '36', '4'],
        ['12', '4', '1', '3', '1', '30', '4'],
      ],
    },
  ],
  howTo: {
    name: 'How to solve a Fence Garden puzzle',
    steps: [
      'Find the boundary: trace the shortest line of fences, stone walls and board edge that puts every flower on one side and every burr on the other.',
      'Count it: if the boundary needs more fences than the fewest turns shown, look for a smaller patch, such as the flower’s own tile or a corner that shuts a burr out.',
      'Pick the last fence first: decide which tile Mallang must stand on to build the final fence, and check it will still be reachable.',
      'Build far to near: place the fences furthest from that last tile first, so your own fences never block the hops you still need.',
      'Use staying put: tap Mallang to stay and fence another side of the same tile when the boundary runs around you.',
    ],
  },
  faq: [
    { q: 'Can you lose Fence Garden on the first move?', a: 'Yes. Across the 12 gardens, 12 of the 341 legal first moves leave no way to finish within the turn limit — five of them in garden 1 alone. Undo is always available, so you can take the move back.' },
    { q: 'How many solutions does each garden have?', a: 'Very few at the fewest turn count. Counting distinct final fence layouts, six gardens have exactly one and none has more than three.' },
    { q: 'What is the fastest way to solve gardens with one flower?', a: 'Check the flower’s own tile first. In gardens 3, 6, 7, 11 and 12, hopping onto the flower and fencing every open side of that tile while staying put is a fewest-turn solution.' },
    { q: 'Why can’t Mallang hop to a tile two squares away?', a: 'Hops follow open paths only. A fence or a burr in the way blocks the hop even if the tile is two squares away in a straight line, so plan fences so they do not cut your own route.' },
  ],
}
