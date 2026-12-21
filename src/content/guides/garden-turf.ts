import type { GameGuide } from '../types'

// 수치 출처(#342·#331·#423): 엔진 상수(src/lib/games/gardenturf/engine.ts — 7×7 판, 꽃 9, 편당 말 2, 0~2칸, 안쪽 변 84, 첫 수 52) ·
// AI 상수(src/lib/games/gardenturf/ai.ts — Easy 무작위 50%, Normal 꽃 무게 8·상위 12·노드 상한 1,000) ·
// 시뮬(scripts/measure/garden-turf.mts / scripts/turf-ai-sim.mts: Normal vs Easy 100판 98승 2패 평균 33.7수, Normal vs Normal 100판 선공 43·후공 57·넓이 결정 14·평균 꽃 7.01, #423 꼼수 봇 500판 대 Normal 6·37·2승).
export const guide: GameGuide = {
  slug: 'garden-turf',
  title: 'Garden Turf Strategy: How to Win the Flower Race',
  seoTitle: 'Garden Turf Strategy & 2-Player Fence Guide',
  description:
    'Master Garden Turf strategy for this 2 player fence board game online: why the 9 flowers beat big empty fields, how to open on the middle flower line, and how to beat the Normal computer.',
  updated: '2026-12-22',
  sections: [
    {
      heading: 'The short answer',
      paragraphs: [
        'In Garden Turf, the flower count decides who wins — not the size of your territory. This 2 player fence board game online is played on a 7×7 grid holding 9 flowers, with 2 pieces per side (Mallang the jelly and Tori the squirrel). Good Garden Turf strategy ignores empty grass and fights over the 5 flowers down the middle of the board, because a cramped patch holding two flowers beats a sprawling empty field every time.',
        'Tiles only matter when both players finish with the exact same number of flowers. Until a tie is on the table, every move and every fence should either bring a flower closer to your pieces or cut your rival’s shortest path to one.',
      ],
    },
    {
      heading: 'The rules in three lines',
      paragraphs: ['Every turn follows the same two-step rhythm across the 7×7 board:'],
      list: [
        'Move one of your 2 pieces 0 to 2 tiles in a straight line (up, down, left, or right — never diagonally, and never jumping fences or other pieces; tapping the same piece again stays put).',
        'Build 1 fence on an open inner side of the tile that piece lands on — mandatory on every turn, across the board’s 84 inner edges.',
        'When fences split the garden so no patch holds pieces from both sides, the game ends: count the flowers inside patches that hold your pieces. Most flowers wins, and tile count breaks ties.',
      ],
    },
    {
      heading: 'First move principle: head for the middle flower line',
      paragraphs: [
        'The 9 flowers are placed symmetrically so neither player begins ahead: 4 sit in the four corners, 3 run down the middle column, and 2 more sit across the middle row. Mallang starts one step diagonally inward from the top-left and bottom-right corners, while Tori starts opposite on the other two corners. Because each side already stands beside two corner flowers, those 4 corners rarely swing a match.',
        'The real contest is the 5 central flowers — especially the middle column of three. Out of the 52 legal opening moves, either of your starting pieces can step 2 tiles straight onto a middle-line flower on turn one and immediately place a fence between that flower and your rival. Opening by walling off a corner you already own wastes a tempo and lets the other player step into the centre uncontested.',
      ],
    },
    {
      heading: 'A small patch with two flowers beats a big empty field',
      paragraphs: [
        'New players often try to fence off half the board at once, leaving wide open rooms with almost no flowers inside. Consider a concrete split on the 7×7 board: suppose one of your pieces locks itself into a tight 3-tile strip along the middle column that holds two flowers (the upper middle-column flower and the centre flower), while your rival walls off a wide 20-tile empty field with zero flowers. Your rival owns nearly seven times the ground, yet your 3-tile strip wins 2 to 0. Even against a giant 18-tile patch that holds one corner flower, your small two-flower patch still leads 2 to 1.',
        'Empty patches are the other trap. A patch with no piece inside belongs to nobody, flowers included — in 100 test games between two Normal computers, an average of 7.01 of the 9 flowers were claimed, leaving roughly two flowers per game stranded in empty ground. Before you place a closing fence, check that one of your pieces is on the flower side of the wall. Flip that same rule around on defence: sealing a flower into a piece-free pocket denies your rival a point even when you cannot reach it yourself.',
      ],
    },
    {
      heading: 'Computer Easy vs Normal — and how to beat Normal',
      paragraphs: [
        'Easy and Normal play very differently under the hood. Easy flips a coin on every turn: 50% of the time it chooses a random legal move, and 50% of the time it plays a one-move greedy pick. Normal evaluates every legal move with a distance score that weights each flower 8 times as much as a plain tile, then checks its top 12 moves two plies ahead against every legal reply you can make (within a 1,000-node limit, while taking any one-move win immediately).',
        'That extra lookahead makes a huge gap. In 100 test games alternating who moves first, Normal beat Easy 98 to 2 (0 draws), with games lasting about 34 moves on average. Simple habits that crush Easy also fall apart against Normal: over 500 games each against Normal (alternating first player), copying your rival’s moves symmetrically won just 6 games (1.2%), chasing the nearest flower one step ahead won 37 (7.4%), and extending a straight wall from the board edge won 2 (0.4%).',
      ],
      list: [
        'Set up two-fence forks. Because Normal looks one reply ahead, a single-fence threat gets plugged right away. Aim for a position where a central flower can be sealed along two different sides so blocking one leaves you the other.',
        'Read the dashed flower rings. After the first move, open flowers show a dashed ring in the colour of whichever side can reach them in fewer steps along open paths, summarised by the "+N likely (ringed)" line. Drop a fence that forces your rival to walk the long way around instead of trying to close a whole room in one turn.',
        'Use a 0-tile stay to keep your spot. You never have to leave a strong central tile just to build a wall — tap the same piece to stay put and seal the side right beside you.',
        'Count tiles only when flowers look tied. In 100 Normal vs Normal games, 14 finished tied on flowers and were decided by tile count; if you see a 4–4 or 3–3 split coming, grab an extra open tile before closing the last gate.',
      ],
    },
  ],
  tables: [
    {
      caption: 'Computer benchmarks from fixed-seed engine simulations (alternating who moves first).',
      columns: ['Matchup', 'Games', 'Result', 'Takeaway'],
      rows: [
        ['Normal vs Easy', '100', '98–2 (0 draws)', 'Games averaged 33.7 moves; lookahead dominates random-greedy play'],
        ['Normal vs Normal', '100', 'First 43 · Second 57', '14 decided by tile count; 7.01 of 9 flowers claimed on average'],
        ['Mirror bot vs Normal', '500', '6 wins (1.2%)', 'Copying rival moves symmetrically fails against 2-move lookahead'],
        ['One-step flower bot vs Normal', '500', '37 wins (7.4%)', 'Chasing nearest flowers 1 move ahead beats Easy (86/100) but not Normal'],
        ['Edge-wall bot vs Normal', '500', '2 wins (0.4%)', 'Extending straight walls from the border gives up the central flowers'],
      ],
    },
  ],
  howTo: {
    name: 'How to play and win Garden Turf',
    steps: [
      'Open toward the middle flower line: step one of your 2 pieces 2 tiles straight onto a central flower and place a fence between it and your rival.',
      'Fight for the 5 central flowers first, since each side already starts right beside 2 of the 4 corner flowers.',
      'Prefer compact multi-flower patches over big empty rooms, and keep a piece inside every patch you want to score.',
      'Against Normal, threaten two ways to seal a flower at once and watch the dashed rings to see who is closer along open paths.',
      'Only shift focus to tile count when both sides are locked into an equal flower total.',
    ],
  },
  faq: [
    {
      q: 'Why did a flower inside my fences score zero points?',
      a: 'Only patches that contain at least one of your pieces score at the end of the game. If you wall off a flower with no piece left inside that patch, it belongs to nobody and adds zero to either score.',
    },
    {
      q: 'When should I stay put instead of moving one or two tiles?',
      a: 'Moving 0 tiles is legal on every turn — tap the same piece again to stay where it is and fence an open side of that tile. Staying put is best when your piece already guards a central flower or sits right beside the last gap you want to seal.',
    },
    {
      q: 'Do fences belong to the player who placed them?',
      a: 'No. The small colour dot only shows who built that fence; by the rules, every fence blocks both Mallang and Tori equally. A fence you place too early can block your own piece from reaching a flower later.',
    },
    {
      q: 'Why does mirroring the Normal computer stop working?',
      a: 'Because Normal evaluates every reply two moves ahead with flowers weighted 8× plain tiles, it breaks symmetry the moment an asymmetric fence traps one of your pieces or claims a middle flower. In 500 fixed-seed games against Normal, a strict mirror strategy won only 6 times (1.2%).',
    },
  ],
}
