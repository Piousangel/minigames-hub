import type { GameGuide } from '../types'

// 수치 출처(#326 방법, #372 새 12판 — R3 생성기·상자 봇 0): 엔진 `solveHop`(전수 탐색)·`legalMoves`·`botRate`·`solveBox`로 12판 모두 계산.
// 첫 수 305개 각각에 대해 남은 턴 안에 풀리는지 솔버로 다시 풀었다(최소 턴 유지 16, 한도 안 불가능 4). 꽃 옆 첫 수 48개 중 유지 1·불가능 3,
// 잡초 옆 첫 수 8개 중 유지 2. 봇은 판마다 400·1,000·2,000회 × 시드 7개(1·7·11·42·101·2026·12345)와 측정 절 규약으로 반복 측정: 무작위 최고 0.1~0.5%, 한 수 앞 탐욕 0%는 늘 6·12번·최고 21.3~25.5%. 시드 하나의 상한 대신 어림으로 쓴다. 상자 봇 = 한도 안 해 0판.
export const guide: GameGuide = {
  slug: 'fence-garden',
  title: 'Fence Garden Strategy: Solve It Backwards From the Last Fence',
  seoTitle: 'Fence Garden Strategy and Solutions',
  description:
    'A solver checked all 305 opening moves across Fence Garden’s 12 gardens: only 16 keep the fewest turns. How the puzzles work, how to solve gardens 1 to 3, and the mistakes that cost turns.',
  updated: '2026-12-14',
  sections: [
    {
      heading: 'The short answer',
      paragraphs: [
        'Fence Garden is solved backwards: find the one line that finally separates the flowers from the burrs, then work out which tile Mallang must stand on to close it, and only then pick your first hop. Each turn Mallang hops up to two tiles and then builds exactly one fence on a side of the tile it is standing on. A garden is done when the patch Mallang is in holds every flower and not a single burr.',
        'Every garden has two or three flowers set far apart, so a tiny pen around one flower never works; the line you want usually shuts the burrs out instead. Order matters too. I ran the game’s own solver over all 305 legal first moves in the 12 gardens: only 16, about 5%, still lead to a fewest-turn finish.',
      ],
    },
    {
      heading: 'How the 12 gardens are built',
      paragraphs: [
        'Every garden is a 5×5 board with two or three flowers at least three steps apart, one to three burrs and up to four stone wall pieces. The board edge always counts as a wall, and stone pieces count exactly like your fences. Gardens 1 to 6 can be fenced in 3 turns and gardens 7 to 12 in 4; you always get two spare turns on top.',
        'Most gardens have very few right answers. Counting distinct final sets of fences that finish in the fewest turns, eight of the 12 gardens have exactly one, and none has more than three. Guessing does not work either. A bot that plays random moves (but never cuts a flower away from Mallang) wins well under 1% of the time on every garden, a bot that greedily closes burr sides each turn wins 0% on two gardens and about one game in four at best, and a bot that only tries the tightest pen joining the flowers never finishes any garden within the turn limit.',
      ],
    },
    {
      heading: 'Gardens 1 to 3, step by step',
      paragraphs: [
        'Garden 1 has two flowers far apart, on the left edge of the second row and in the fourth column of the third, and one burr in the second column of the fourth row. Shut the burr out: a stone wall already runs under the left tile of the third row, and three more fences close off the 2×2 bottom-left corner. From the bottom-right start, hop two tiles left and fence your left side, hop up one and fence left again, then hop up and left onto the tile above the burr and fence below you. Only that first move, out of 18, keeps the 3-turn finish.',
        'Garden 2 has three flowers and one burr in the top row, sitting on a stone wall. One fence on each side shuts it into its own tile, but Mallang cannot hop through a burr, so it takes three turns. Hop up and left beside the burr and fence between you. Spend turn two walking round: hop down and left and fence your right side, which cuts nothing off. Then hop to the top-left corner and fence the burr’s other side.',
        'Garden 3 uses a bigger corner. The burr sits on the left edge of the second row, and a stone wall runs under the second tile of the top row. Hop two tiles left along the top row onto the flower and fence your left side, hop down and left to stand beside the burr and fence between you, then hop down and left again to the edge and fence above you. The burr ends up in an L-shaped corner of three tiles, and both flowers stay in Mallang’s patch.',
      ],
    },
    {
      heading: 'Fence the burrs out',
      paragraphs: [
        'The flowers are too far apart for a small pen, so in every garden the solver’s answer is a line that hugs a corner or an edge, usually shutting the burrs out. Count the open sides of the smallest corner or edge strip that holds the burrs, using stone pieces and the board edge, and compare that with the fewest turns shown. When they match, only the order is left.',
      ],
    },
    {
      heading: 'Mistakes the solver keeps finding',
      paragraphs: [
        'The most tempting opener is also the worst. Of the 48 first moves that put a fence right against a flower, only 1 keeps the fewest turns and 3 lose the garden outright. Fencing a flower feels safe, but with the flowers this far apart that pen never closes in time. Fences next to a burr do far better: 2 of the 8 such first moves keep the fewest, about five times the rate of first moves overall.',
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
        ['1', '3', '2', '1', '3', '18', '1'],
        ['2', '3', '3', '1', '4', '34', '1'],
        ['3', '3', '2', '1', '4', '17', '1'],
        ['4', '3', '2', '1', '2', '18', '1'],
        ['5', '3', '2', '2', '4', '24', '1'],
        ['6', '3', '2', '2', '4', '38', '2'],
        ['7', '4', '2', '2', '1', '38', '1'],
        ['8', '4', '2', '1', '2', '26', '3'],
        ['9', '4', '3', '2', '1', '34', '1'],
        ['10', '4', '2', '1', '2', '15', '1'],
        ['11', '4', '2', '2', '4', '24', '2'],
        ['12', '4', '2', '3', '2', '19', '1'],
      ],
    },
  ],
  howTo: {
    name: 'How to solve a Fence Garden puzzle',
    steps: [
      'Find the boundary: trace the shortest line of fences, stone walls and board edge that puts every flower on one side and every burr on the other.',
      'Count it: the flowers are always far apart, so the short line usually shuts the burrs into a corner or along an edge rather than penning a flower.',
      'Pick the last fence first: decide which tile Mallang must stand on to build the final fence, and check it will still be reachable.',
      'Build far to near: place the fences furthest from that last tile first, so your own fences never block the hops you still need.',
      'Use every turn: each turn builds one fence, so on a turn spent walking round a burr, put the fence where it cuts nothing off.',
    ],
  },
  faq: [
    { q: 'Can you lose Fence Garden on the first move?', a: 'Yes, though it is rare in this set: 4 of the 305 legal first moves leave no way to finish within the turn limit, two of them in garden 2. Undo is always available, so you can take the move back.' },
    { q: 'How many solutions does each garden have?', a: 'Very few at the fewest turn count. Counting distinct final fence layouts, eight gardens have exactly one and none has more than three.' },
    { q: 'Can I just fence a small pen around one flower?', a: 'No. Every garden has two or three flowers at least three steps apart, and Mallang’s patch has to hold all of them. A bot that only tries the tightest pen joining the flowers never finishes any of the 12 gardens within the turn limit, so look for a line that shuts the burrs out instead.' },
    { q: 'Why can’t Mallang hop to a tile two squares away?', a: 'Hops follow open paths only. A fence or a burr in the way blocks the hop even if the tile is two squares away in a straight line, so plan fences so they do not cut your own route.' },
  ],
}
