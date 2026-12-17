import type { GameGuide } from '../types'

// 수치 출처(#711): 엔진(src/lib/games/rockgrove/engine.ts — 빈 판 해 722·blindCount)과 오늘의 판 미리 계산 표(daily.ts, 2026-12-23~2027-12-21 364일).
// 바위 수 표·후보 12/93/319·숫자 0~4는 src/lib/games/rockgrove/copy.test.ts가 같은 계산으로 대조한다(값이 바뀌면 실패).
// 오늘·미래 판의 바위 자리·답은 쓰지 않는다 — 규칙과 생각하는 순서만.
export const guide: GameGuide = {
  slug: 'rock-grove',
  title: 'Rock Grove Guide: How to Read the Rocks and Solve in One Check',
  seoTitle: 'Rock Grove Guide and Tips',
  description:
    'How the rock numbers, the two-per-line rule and the no-touching rule work together in Rock Grove, a routine that finds the trees without guessing, and how many rocks a daily grove has.',
  updated: '2026-12-23',
  sections: [
    {
      heading: 'The short answer',
      paragraphs: [
        'Rock Grove is solved by reading, not by checking. Every grove has exactly one way to place twelve trees so that each row and column has two, no trees touch side by side or above and below, and every rock number matches the trees in the eight squares around it. If you place each tree because the clues force it, your first check is also your last.',
        'Guessing is slow because a check only gives a count. Across the first year of daily groves, the rock positions alone still leave between 12 and 319 possible layouts, 93 on a typical day, and being told that two trees are wrong does not say which two. The numbers on the rocks are what cut that list down to a single grove.',
      ],
    },
    {
      heading: 'What the rocks tell you',
      paragraphs: ['A rock counts the trees in its ring of eight squares, corners included, and it never holds a tree itself. A few facts follow straight from that:'],
      list: [
        'A 0 is the most useful rock on the board: all eight squares around it are grass, which often settles a whole row or column at once.',
        'A rock on an edge has only five neighbours, and a rock in a corner has three, so the same number is much tighter there than in the middle.',
        'Two trees can never sit side by side or one above the other, so the three squares on one side of a rock hold at most two trees, at both ends. A high number therefore needs trees spread around the rock, not bunched on one side.',
        'Rocks next to each other share squares. A tree between two rocks counts for both, which is often the quickest way to place it.',
        'In the first year of daily groves every rock shows a number from 0 to 4. Most show a 2 or a 3.',
      ],
    },
    {
      heading: 'A routine that works',
      paragraphs: ['Work from certainty to certainty. Each step below only marks a square when the rules leave no other choice:'],
      list: [
        'Clear the ring around every 0 first, then look for rows and columns that now have only two or three open squares left.',
        'Fill rocks whose number equals the open squares around them, keeping in mind that those trees may not touch each other.',
        'When a row or column has its two trees, treat the rest of that line as grass and see which rocks that finishes.',
        'Before you check, read every rock once more. Its number turns green when the trees around it match and red when there are too many, so a single plain number tells you something is still missing.',
      ],
    },
    {
      heading: 'Checks, score and today’s grove',
      paragraphs: [
        'Check opens only when every row and column has two trees and no trees touch, and it stays closed right after a check until your trees differ from the layout you just checked. The answer is a count of wrong trees and nothing else, so your score is simply how many checks you used. One check is a perfect day.',
        'Today’s grove is the same for everyone and changes at 00:00 UTC. Your trees and your check count are saved in this browser, so reloading the page or visiting Practice and coming back keeps your progress. Practice deals a new random grove whenever you want one, which makes it the place to try a riskier line of reasoning.',
      ],
    },
  ],
  tables: [
    {
      caption: 'How many rocks a daily grove has, across the first year of daily groves (2026-12-23 to 2027-12-21, 364 days).',
      columns: ['Rocks', 'Days'],
      rows: [
        ['2', '3'],
        ['3', '35'],
        ['4', '103'],
        ['5', '117'],
        ['6', '66'],
        ['7', '26'],
        ['8', '12'],
        ['9', '1'],
        ['10', '1'],
      ],
    },
  ],
  faq: [
    { q: 'Do fewer rocks make a grove easier?', a: 'Not always. With only two or three rocks each number has to do more work, so those groves often need longer chains of reasoning, while a grove with many rocks gives you more places to start.' },
    { q: 'Can two rocks give the same information?', a: 'No. Every rock in a daily grove is needed: taking any one away would leave more than one way to place the trees.' },
    { q: 'What does a count of 2 mean?', a: 'A rectangle. Because every row and column holds exactly two trees, a count of 1 can never happen, and a count of 2 always means two of your trees sit on opposite corners of a rectangle and belong on its other two corners. Look for the pair you placed with the least reason.' },
  ],
  howTo: {
    name: 'How to solve a Rock Grove without guessing',
    steps: [
      'Clear the eight squares around every rock showing 0.',
      'Place trees where a rock’s number equals its open neighbours.',
      'Mark the rest of any row or column that already has two trees as grass.',
      'Read every rock number again, then check once.',
    ],
  },
}
