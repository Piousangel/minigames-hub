import type { GameGuide } from '../types'
import snapshot from '@/lib/games/measured.snapshot.json'

// #494(D-1208-02 R3): 수치는 측정 스냅숏(measured.snapshot.json, scripts/measure/overload.mts)에서만 읽는다.
// 규칙 상수는 엔진(overload/engine.ts: capacityOf·clearTarget·puzzleTapBudget·BASE_SCORE·파동 배수·PERFECT_STORM_BONUS·TAP_SAVE_BONUS)에서 옮겼다.
const v = snapshot['overload'].values
const L = [
  ['1', v.level1],
  ['4', v.level4],
  ['7', v.level7],
] as const

export const guide: GameGuide = {
  slug: 'overload',
  title: 'Overload Strategy: Building a Board That Sweeps Itself in One Tap',
  seoTitle: 'Overload Strategy: Plan the One-Tap Storm',
  description: `All 36 opening taps tested on ${v.boards} seeded grids at three stages. How capacity and waves really work, why the obvious tap is rarely the best one, and how a planned build beat random tapping on every stage.`,
  updated: '2026-12-08',
  sections: [
    {
      heading: 'The rules that matter',
      paragraphs: [
        'The grid is six cells by six, 36 in all. A cell overloads when its charge reaches the number of cells touching it along a side: two for a corner, three for an edge, four for the middle. At that point it empties and passes a single charge to each adjacent cell simultaneously; adjacent cells that reach their own limit fire in the following wave. Tapping is the only thing that adds charge, because a cascade merely redistributes it, so the grid only ever gets fuller as you play.',
        'Scoring rewards long chains rather than many taps. Each overload is worth 10 points times the number of the wave it happens in, so the first wave pays 10 a cell, the second 20, the fifth 50, and so on. A single tap whose chain reaches the board’s storm count is a Perfect Storm: it is worth a 500-point bonus and another 50 per unused tap, and in puzzle mode it moves you to the next board.',
        'The puzzle gets harder in three ways at once. The storm count starts at 36 on board 1 and rises by 9 a board until it reaches 90 on board 7. The tap budget is 9 on boards 1 to 3, 8 on boards 4 to 6 and 7 from board 7 on. And each new board starts sparser, so fewer cells are close to the edge of overloading.',
      ],
    },
    {
      heading: 'What every possible opening tap does',
      paragraphs: [
        `To measure the weight of the opening tap, the script generated ${v.boards} seeded boards at stages 1, 4 and 7 with the game’s own board builder and tried all 36 cells as the opening tap on each. On a board-1 grid, ${v.level1.meanCritical} cells on average sit one charge short of overloading. Tapping a random cell set off ${v.level1.firstTapMeanChain} overloads on average, while the best cell on the same board reached ${v.level1.firstTapBestChain}. On ${v.level1.oneTapStormPct}% of board-1 grids there was already a cell that would trigger a Perfect Storm straight away.`,
        `By board 7 the picture changes completely. Near-full cells drop to ${v.level7.meanCritical} on average, the mean opening chain falls to ${v.level7.firstTapMeanChain} and the best to ${v.level7.firstTapBestChain}, against a storm count of ${v.level7.target}. A one-tap storm exists on only ${v.level7.oneTapStormPct}% of fresh board-7 grids. From the middle stages on, the storm almost never exists at the start; you have to build it.`,
      ],
    },
    {
      heading: 'Random taps, greedy taps and what is left',
      paragraphs: [
        `Each board was then played to the end twice. A player tapping random cells managed a Perfect Storm on ${v.level1.randomClearPct}% of board-1 grids, ${v.level4.randomClearPct}% on board 4 and ${v.level7.randomClearPct}% on board 7. A greedy player, who always taps whichever cell gives the longest chain right now, did better at ${v.level1.greedyClearPct}%, ${v.level4.greedyClearPct}% and ${v.level7.greedyClearPct}%. Its successful boards took ${v.level1.greedyTapsWhenCleared} taps at stage 1 and ${v.level7.greedyTapsWhenCleared} at stage 7.`,
        'The gap between those two players is the value of looking before you tap. The gap between the greedy player and a perfect score is the value of planning: greed fires the biggest chain on offer, and a chain that falls short of the storm count spreads charge thinly across the board instead of packing it where the next tap needs it.',
      ],
    },
    {
      heading: 'A build-then-fire routine',
      paragraphs: ['Think of each board as two phases. Use the first taps to shape the grid, then spend one tap on the storm.'],
      list: [
        'Count the cells that are one charge from overloading and look for where they touch. A connected patch of near-full cells beats the same count spread across the grid.',
        'Prefer corners and edges when you top up. A corner needs only two charges and an edge three, so they tip easily and push the cascade inward.',
        'Tap cells that do not overload yet when you are building. A tap that starts a short chain empties the very cells you were filling.',
        'Fire from a cell whose first wave hits several near-full neighbours at once. Later waves pay more, so a chain that keeps growing outward earns most of its score at the end.',
        'Keep at least one tap in reserve on later boards. Each unused tap is worth 50 points after a storm, and the reserve is your insurance if the chain stops short.',
      ],
    },
    {
      heading: 'Endless mode',
      paragraphs: [
        'Endless mode drops the per-board budget. You start with 10 taps, every Perfect Storm adds 5 more, and running out of taps finishes the run. The same build-then-fire habit applies, with one twist: because a storm refills the pool, spending two or three taps to set up a sure storm is almost always better than spending one tap on a chain that might fall short.',
      ],
    },
    {
      heading: 'Running the board test',
      paragraphs: [
        `To regenerate the table, use npx tsx scripts/measure/overload.mts in the project folder. It builds ${v.boards} seeded grids for each of the three stages with the real board code, tries all 36 opening cells and then plays every grid out twice. The build keeps the script’s last result on file and re-checks it against fresh runs; this guide quotes that file, so the two cannot quietly disagree.`,
      ],
    },
  ],
  tables: [
    {
      caption: `Opening taps and full plays on ${v.boards} seeded boards per stage.`,
      columns: ['Board', 'Storm count', 'Taps', 'Near-full cells', 'Mean opening chain', 'Best opening chain', 'One-tap storm', 'Random clear', 'Greedy clear'],
      rows: L.map(([b, x]) => [b, String(x.target), String(x.taps), x.meanCritical, x.firstTapMeanChain, x.firstTapBestChain, `${x.oneTapStormPct}%`, `${x.randomClearPct}%`, `${x.greedyClearPct}%`]),
    },
  ],
  faq: [
    { q: 'Why does a corner cell overload so easily?', a: 'Capacity equals the number of side neighbours, and a corner has only two, so two charges are enough. Edges need three and middle cells four.' },
    { q: 'Do later waves really score more?', a: 'Yes. Every overload in wave n scores 10 × n, so the same number of overloads is worth more when the chain is long and keeps spreading.' },
    { q: 'Can the whole grid ever go back to zero?', a: 'No. Every overload hands charge to its neighbours, so some charge is always left behind. That is why a Perfect Storm is counted by the number of overloads in one tap rather than by an empty board.' },
  ],
  howTo: {
    name: 'How to set up a Perfect Storm',
    steps: [
      'Find the patch of cells that are one charge from overloading.',
      'Top up corners and edges next to that patch without setting them off.',
      'Fire the cell whose first wave reaches the most near-full neighbours.',
      'Keep a spare tap for a second attempt on later boards.',
    ],
  },
}
