import type { GameGuide } from '../types'
import snapshot from '@/lib/games/measured.snapshot.json'

// #494(D-1208-02 R3, 30편째): 수치는 측정 스냅숏(measured.snapshot.json, scripts/measure/ricochet.mts)에서만 읽는다.
// 규칙 상수는 엔진(ricochet/engine.ts: SIZE·MIN/MAX_VALUE·valueWeights·pickDir·resolveChain 점수식·ignite의 refill 시계·
// DAILY_TAPS·dailyPar)에서 옮겼다.
const v = snapshot['ricochet'].values
const tri = (n: number) => (n * (n + 1)) / 2
const times = (v.longest.meanScore / v.random.meanScore).toFixed(1)

export const guide: GameGuide = {
  slug: 'ricochet',
  title: 'Ricochet Strategy: Tracing the Bolt Before You Tap',
  seoTitle: 'Ricochet Strategy: Trace Before You Tap',
  description: `Every one of the 49 opening shots measured on ${v.boards.toLocaleString('en-US')} seeded boards, plus ${v.runs} twenty-tap sessions for two styles of play. Why one long trail outscores a pile of short ones, and how the board gets harder as it refills.`,
  updated: '2026-12-09',
  sections: [
    {
      heading: 'The board and the scoring rule',
      paragraphs: [
        'The board is a seven-by-seven grid of 49 tiles. Each tile carries a number from 1 to 4 and one of four arrows, and the arrow on a fresh tile is equally likely to point up, down, left or right. Firing a tile launches a bolt as many cells as its number, in the direction its arrow shows; the tile it lands on is cleared, and that tile’s own number and arrow decide the next hop. The trail stops the moment the bolt would leave the grid or comes down on a cell that is already empty.',
        `Points grow with the triangle numbers: clearing n tiles in one trail pays the sum of every whole number up to n. Three tiles earn ${tri(3)}, five earn ${tri(5)}, eight earn ${tri(8)} and ten earn ${tri(10)}. Doubling the length roughly quadruples the reward, so what you are really hunting for is the one tap that keeps the bolt on the board longest.`,
      ],
    },
    {
      heading: 'What a fresh board offers',
      paragraphs: [
        `To see what is normally available, the measuring script built ${v.boards.toLocaleString('en-US')} seeded opening boards with the real tile generator and fired each of the 49 tiles in turn. The typical shot cleared ${v.meanChain} tiles. In ${v.singleHopPct}% of shots the bolt cleared a single tile and stopped, and in ${v.offboardPct}% the trail ended by leaving the grid rather than by hitting a gap, so the edges, not the holes, are what usually kill a trail.`,
        `The good news is that a strong option nearly always exists. The longest trail on a fresh board averaged ${v.meanBestChain} tiles, and ${v.best6Pct}% of boards contained at least one start worth six tiles or more. Most of the skill is simply finding it among the 49 choices.`,
      ],
    },
    {
      heading: 'Greedy tapping against random tapping',
      paragraphs: [
        `Two simulated players then played ${v.runs} sessions apiece, ${v.runTaps} taps per session, from fixed seeds. One always fired the tile with the longest immediate trail; the other picked tiles at random. The greedy player averaged ${v.longest.meanScore} points per session, the random one ${v.random.meanScore}, about ${times} times less. The gap did not come from one spectacular shot: the greedy player’s single best trail averaged ${v.longest.meanLongest} tiles against ${v.random.meanLongest}. It came from finding a decent trail on nearly every tap instead of wasting most of them on one or two tiles.`,
      ],
    },
    {
      heading: 'Why later boards are harder',
      paragraphs: [
        'Each tap counts as one refill, and the tile generator shifts its odds as refills pile up. On a fresh board a new tile is a 1 with probability 40%, a 2 with 34%, a 3 with 18% and a 4 with 8%. Over the first forty refills those odds slide steadily until 1s are down to 16%, 2s to 28%, 3s up to 32% and 4s up to 24%, and they stay there.',
        `Bigger numbers throw the bolt farther, so it reaches an edge sooner. On boards generated at that later stage the typical shot cleared only ${v.lateMeanChain} tiles and the best shot ${v.lateMeanBestChain}, against ${v.meanChain} and ${v.meanBestChain} when the board was new. Long trails are easiest early in an endless session, and later you will be working harder for shorter ones.`,
      ],
    },
    {
      heading: 'How to find the long trail',
      paragraphs: ['Tracing every start is slow, so narrow the search first:'],
      list: [
        'Skip tiles near an edge whose arrow points outward. A 3 or 4 aimed at a nearby edge ends the trail on its first hop.',
        'Look for small numbers in the middle. A 1 or 2 pointing inward lands on another tile almost every time, which buys a second hop for free.',
        'Follow the chain three hops ahead before tapping. If the third landing is still near the centre, the trail is usually worth taking.',
        'Watch for trails that turn back on themselves. A bolt that zigzags through a crowded block keeps landing on live tiles, while one that runs straight heads for an edge.',
        'After each tap, rescan. Cleared tiles are filled from above, so the columns you just hit are reshuffled and often hide the next good start.',
      ],
    },
    {
      heading: 'Daily boards and endless play',
      paragraphs: [
        'In the Daily every player shares one board per UTC date and gets five taps in total, with a par trail between 8 and 14 tiles set by that day’s seed. With so few taps, spend the first one on the best trail you can find rather than on setting something up. Endless mode has no tap limit, which suits a more patient style: early in a session, when the board is full of 1s and 2s, it is worth the time to trace several candidates before every shot.',
      ],
    },
    {
      heading: 'Running the measurement',
      paragraphs: [
        `Every number here can be regenerated with npx tsx scripts/measure/ricochet.mts from the project folder. It fixes the seeds, fires all 49 starts on each of the ${v.boards.toLocaleString('en-US')} test boards and plays the ${v.runs} sessions for each player through the same chain and refill code the game uses. A saved copy of that output is re-verified on every check, and this guide takes its figures from the saved copy.`,
      ],
    },
  ],
  tables: [
    {
      caption: `Opening shots on fresh and late boards, ${v.boards.toLocaleString('en-US')} seeded boards each.`,
      columns: ['Board', 'Typical shot (tiles)', 'Best shot (tiles)'],
      rows: [
        ['Fresh board', v.meanChain, v.meanBestChain],
        ['After 40 refills', v.lateMeanChain, v.lateMeanBestChain],
      ],
    },
    {
      caption: `Session results per player (${v.runs} sessions from fixed seeds, ${v.runTaps} taps each).`,
      columns: ['Player', 'Mean score', 'Mean longest trail'],
      rows: [
        ['Always the longest trail', String(v.longest.meanScore), v.longest.meanLongest],
        ['Random tiles', String(v.random.meanScore), v.random.meanLongest],
      ],
    },
  ],
  faq: [
    { q: 'How many points is a trail of eight tiles worth?', a: `${tri(8)}. Points follow the triangle numbers, so the ninth tile alone adds nine and the tenth adds ten.` },
    { q: 'Are the arrows weighted toward any direction?', a: 'No. Every new tile gets one of the four directions with equal chance; only the numbers change their odds as the session goes on.' },
    { q: 'What is the par on the Daily?', a: 'A trail length between 8 and 14 tiles, fixed by the day’s seed, to aim for within your five taps.' },
  ],
  howTo: {
    name: 'How to fire a long Ricochet trail',
    steps: [
      'Rule out edge tiles pointing outward.',
      'Start from small numbers in the middle that point inward.',
      'Trace three hops ahead and keep the trail near the centre.',
      'Rescan the refilled columns after every tap.',
    ],
  },
}
