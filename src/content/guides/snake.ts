import type { GameGuide } from '../types'
import snapshot from '@/lib/games/measured.snapshot.json'

// #494(D-1208-02 R3): 수치는 측정 스냅숏(measured.snapshot.json, scripts/measure/snake.mts)에서만 읽는다.
// 규칙 상수는 엔진(snake/engine.ts GRID·QUEUE_MAX, GameSnake.tsx TICK_MS)에서 옮겼다.
const v = snapshot['snake'].values
const TICK_MS = 130
const sec = (ticks: number) => Math.round((ticks * TICK_MS) / 1000)
const ratio = (Number(v.space.meanScore) / Number(v.chase.meanScore)).toFixed(1)

export const guide: GameGuide = {
  slug: 'snake',
  title: 'Snake Strategy: Why Open Space Beats Chasing Every Apple',
  seoTitle: 'Snake Strategy: Space Beats Speed',
  description: `Two autopilots on this site's real ${v.grid}×${v.grid} board: one races to each apple, one checks free space first. The space check averaged ${v.space.meanScore} points against ${v.chase.meanScore}. What that means for your own runs.`,
  updated: '2026-12-08',
  sections: [
    {
      heading: 'What this guide is built on',
      paragraphs: [
        `The board here is a ${v.grid}-by-${v.grid} grid, ${v.grid * v.grid} squares in all. Your snake starts three squares long at the centre of the grid heading right, moves one square every ${TICK_MS} milliseconds whatever its length, and grows by one square for every apple. Each apple is worth one point and pops up on a free square chosen at random, so the score is simply the number of apples eaten. The pace never rises, which means a long run is not lost to speed: it is lost to geometry, when the body closes off the room the head needs.`,
        `Every figure below comes from two seeded autopilots playing the actual movement and apple code of this page, with no shortcuts. The first, the chaser, always heads for the apple by the most direct path, rejecting a step only when it would die immediately. It played ${v.chaseGames} games. The second, the space checker, plays the same way but first counts how many empty squares are still reachable from the square it is about to enter, and refuses the move if that number is smaller than its own length. It played ${v.spaceGames} games, fewer because its games run far longer.`,
      ],
    },
    {
      heading: 'The one check that tripled the score',
      paragraphs: [
        `The chaser averaged ${v.chase.meanScore} apples, with a median of ${v.chase.medianScore} and a best of ${v.chase.maxScore}. The space checker averaged ${v.space.meanScore}, with a median of ${v.space.medianScore} and a best of ${v.space.maxScore}; every one of its games passed 50, while only ${v.chase.over50Pct}% of chaser games did. That is about ${ratio} times the score from a single rule, and the rule is cheap: before you turn, ask whether the head is heading into a pocket smaller than the snake.`,
        `The chaser is what most of us do by instinct. It looks fine early, because a short snake fits almost anywhere. Its runs lasted ${v.chase.meanTicks} moves on average, roughly ${sec(v.chase.meanTicks)} seconds of play at this speed, and the typical death is a turn into a dead end that its own body built a few moves earlier. The space checker lasted ${v.space.meanTicks} moves, about ${sec(v.space.meanTicks)} seconds, because it refuses exactly those turns.`,
      ],
    },
    {
      heading: 'Detours are the price, and they are worth paying',
      paragraphs: [
        `Staying safe costs moves. The chaser needed ${v.chase.movesPerFood} moves per apple and the space checker ${v.space.movesPerFood}, since it often takes a wider loop so that an exit stays open behind it. Those extra steps are not wasted: at its longest, the space checker's snake covered ${v.space.maxFillPct}% of the board, while the best chase reached ${v.chase.maxFillPct}%. A snake that fills a third of the grid has to be organised, and organisation means taking the route that keeps the empty area in one piece rather than the route that reaches the apple first.`,
        `How the runs end tells the same story from another side. Only ${v.chase.wallDeathPct}% of chaser games ended against a wall; the rest ended inside the snake's own body. The space checker hit a wall in ${v.space.wallDeathPct}% of its games, but its games run several times longer, and on a crowded board the wall is often the last open direction left. In practice, worry about your body long before you worry about the walls.`,
      ],
    },
    {
      heading: 'A routine you can copy',
      paragraphs: ['You do not need to count squares exactly. These habits approximate what the space checker does:'],
      list: [
        'Before each turn toward an apple, glance at the side of the snake you are about to seal. If the gap is narrower than the snake is long, take the other way round.',
        'Keep the empty area in one block. Two half-sized holes are far more dangerous than one large one, because the head can only be in one of them.',
        'Use the walls as a guide rail early on. Running along an edge keeps the open middle for later, when the body is long.',
        'Remember that the tail moves. A square that the tail is about to leave will be free by the time you arrive, so a gap of exactly the right length is safe unless you are eating an apple on that very move.',
        'Queue turns deliberately. The game remembers up to two pending turns, so a quick up-then-left in one beat is kept, but a panicked third press is ignored.',
      ],
    },
    {
      heading: 'Daily runs and reading your own score',
      paragraphs: [
        `Daily mode places the apples on the same squares for everyone that day, so a friend's score is a fair comparison. The movement rules and speed are identical to the classic game. As a rough yardstick from the runs above, a score near ${v.chase.medianScore} means you are playing like the chaser, and a score past 50 means you are already keeping space in mind. Scores near ${v.space.medianScore} come from snakes that fill a large share of the board, and those runs are decided by the last few turns, so slow down mentally even though the snake does not.`,
      ],
    },
    {
      heading: 'Checking these figures yourself',
      paragraphs: [
        `Everything in the table can be regenerated with one command, npx tsx scripts/measure/snake.mts, typed in the project folder. Seeds count up from 1, so the ${v.chaseGames} chaser games and ${v.spaceGames} space-checking games come out identical on any machine. The site keeps a stored copy of that output and fails its own checks if the game ever drifts from it, which is also where this guide takes its numbers.`,
      ],
    },
  ],
  tables: [
    {
      caption: `Two autopilots on the ${v.grid}×${v.grid} board (seeded, ${v.chaseGames} and ${v.spaceGames} games).`,
      columns: ['Measure', 'Chaser', 'Space checker'],
      rows: [
        ['Mean score', v.chase.meanScore, v.space.meanScore],
        ['Median score', String(v.chase.medianScore), String(v.space.medianScore)],
        ['Best score', String(v.chase.maxScore), String(v.space.maxScore)],
        ['Games past 50', `${v.chase.over50Pct}%`, `${v.space.over50Pct}%`],
        ['Mean moves survived', String(v.chase.meanTicks), String(v.space.meanTicks)],
        ['Moves per apple', v.chase.movesPerFood, v.space.movesPerFood],
        ['Games ended at a wall', `${v.chase.wallDeathPct}%`, `${v.space.wallDeathPct}%`],
        ['Largest share of board filled', `${v.chase.maxFillPct}%`, `${v.space.maxFillPct}%`],
      ],
    },
  ],
  faq: [
    { q: 'Does the snake get faster as it grows?', a: `No. It moves one square every ${TICK_MS} milliseconds from the first apple to the last, so long runs are limited by space, not reaction time.` },
    { q: 'Where does the next apple appear?', a: 'On a random empty square that the snake does not cover. In Daily mode the sequence of spots is fixed for the day, so everyone sees the same apples.' },
    { q: 'Why did my second quick turn work but the third did not?', a: 'The game keeps at most two turns waiting and applies one per move, so a fast double turn is kept while extra presses beyond that are dropped.' },
  ],
  howTo: {
    name: 'How to keep a long snake alive',
    steps: [
      'Run along the walls while the snake is short.',
      'Before turning toward an apple, check the size of the area you would seal off.',
      'Take the longer route when the short one splits the empty space in two.',
      'Count on the tail moving away when a gap is exactly the right length.',
    ],
  },
}
