import type { GameGuide } from '../types'

// 수치 출처(#712): 엔진(src/lib/games/seedplots/engine.ts — 줄 7점·한 색 ×3·동시 n줄 ×n)과 생성기(오늘의 판 2026-12-26~2027-12-24 364일).
// 점수 표·첫 줄 가로/세로/돌 날 수·모양 최소 2번은 src/lib/games/seedplots/copy.test.ts가 같은 계산으로 대조한다(값이 바뀌면 실패).
// 재현: scripts/measure/seed-plots.mts. 오늘·미래 판의 돌 자리·큐 순서는 쓰지 않는다 — 규칙과 계획하는 순서만.
export const guide: GameGuide = {
  slug: 'seed-plots',
  title: 'Seed Plots Guide: How Harvests Score and How to Plan 24 Seedlings',
  seoTitle: 'Seed Plots Guide and Scoring Tips',
  description:
    'How Seed Plots scores rows and columns, why one-color lines and double harvests matter most, how the free first line works, and how to keep room so all 24 seedlings fit.',
  updated: '2026-12-26',
  sections: [
    {
      heading: 'The short answer',
      paragraphs: [
        'Seed Plots rewards planning, not speed. A mixed line is worth 7 points, a one-color line is worth 21, and finishing two lines with one seedling doubles their total, so the big scores come from building lines of one color and closing two of them together. Nothing is timed and the next seedling is always shown, so every placement can be thought through.',
        'The only way to lose points is to run out of room. The bed ends the moment the seedling in your hand fits nowhere, and every seedling left in the queue then scores nothing, so a good plan keeps space open as carefully as it chases colors.',
      ],
    },
    {
      heading: 'How a harvest is scored',
      paragraphs: ['After every planting the game checks all fourteen lines, seven rows and seven columns, and harvests every full one at the same moment:'],
      list: [
        'A stone counts as a filled square and never moves, so a line with a stone fills up with six squares of seedlings. Stones are ignored when the game looks at colors.',
        'Each harvested line is worth 7 points, or 21 if all of its seedlings share one color.',
        'The line points are added and then multiplied by the number of lines harvested, so one seedling that finishes a one-color row and a one-color column scores (21 + 21) × 2 = 84.',
        'Harvested squares bloom and turn back into open soil, ready for more seedlings. A seedling that sits where a row and a column cross is harvested once, even when both lines go.',
      ],
    },
    {
      heading: 'The free first line',
      paragraphs: [
        'The first three seedlings of every bed are straight pieces, one to four squares long, all in one color, and together they fill exactly the open squares of one row or column. Plant them in that line and the third one harvests it for 21 points, so every bed starts with a one-color harvest within seconds.',
        'Across the first year of daily beds, from 2026-12-26 to 2027-12-24, that free line runs across a row on 175 days and down a column on 189 days. On 269 of the 364 days it passes a stone, so the three pieces cover six squares instead of seven.',
      ],
    },
    {
      heading: 'Planning the other 21 seedlings',
      paragraphs: ['After the first three, the seedlings come from shuffled sets of the nine shapes, and each seedling gets one of the three colors. A few habits make most of the difference:'],
      list: [
        'Every shape arrives at least twice in the remaining 21 seedlings, so a gap shaped for an L or a square will usually be filled before the bed ends.',
        'Give each color its own rows or columns. A line that already holds two colors can only ever be worth 7, so keep mixed squares together in one line rather than spreading them across several.',
        'Look for squares where a nearly full row meets a nearly full column. A seedling that finishes both doubles the total, and two one-color lines at once are the biggest common harvest in the game.',
        'Keep at least one open two-by-two space for as long as you can. The square, S, T and L shapes need room in two directions, and a bed of scattered single gaps ends early.',
      ],
    },
    {
      heading: 'Today’s bed and Practice',
      paragraphs: [
        'Today’s bed is the same for everyone and changes at 00:00 UTC: the same five stones and the same 24 seedlings in the same order. Your seedlings are saved in this browser as you plant, so reloading the page or visiting Practice and coming back keeps your bed exactly as it was. Every planting is final, which is what makes the daily score comparable.',
        'Practice deals a new random bed whenever you want one and keeps its own progress, which makes it the place to try a riskier plan, such as holding three rows for one color.',
      ],
    },
  ],
  tables: [
    {
      caption: 'Points for one seedling’s harvest: line points added, then multiplied by the number of lines harvested together.',
      columns: ['Lines harvested together', 'All mixed', 'All one color'],
      rows: [
        ['1', '7', '21'],
        ['2', '28', '84'],
        ['3', '63', '189'],
      ],
    },
  ],
  faq: [
    { q: 'Is a one-color line always worth waiting for?', a: 'Usually, but not at any cost. A one-color line is worth 21 instead of 7, yet a bed crowded with half-finished one-color lines can end early, and an unplanted seedling scores nothing. When the next seedlings are the wrong color, a mixed harvest that frees space is often the better move.' },
    { q: 'Do stones help or hurt?', a: 'Both. A stone counts as a filled square, so its row and column need only six squares of seedlings, but nothing can be planted on it, which leaves narrow gaps beside it that the bigger shapes cannot use.' },
    { q: 'Why are the first three seedlings always straight?', a: 'So that every bed starts with a harvest. The bed picks one row or column and splits its open squares into three straight pieces of one color, which is why the first 21 points arrive within seconds on every bed.' },
  ],
  howTo: {
    name: 'How to plan a Seed Plots bed',
    steps: [
      'Plant the first three straight seedlings in the one line they fill exactly.',
      'Give each color its own rows or columns, and keep mixed squares in one line.',
      'Aim seedlings at squares where a nearly full row meets a nearly full column.',
      'Keep an open two-by-two space until the last few seedlings.',
    ],
  },
}
