import type { GameGuide } from '../types'

// 수치 출처(#383·#387·#388): 엔진 전수 계산(덩굴 40개, 모양별 개수), G2 관문 테스트 gate.test.ts(무작위 정확 확률·요일 K),
// 화면 규칙(play.ts·SproutSums.tsx). 데일리 판의 답은 쓰지 않는다 — 예시는 풀 밖 예시 판(TUTORIAL_BOARD)만.
export const guide: GameGuide = {
  slug: 'sprout-sums',
  title: 'Sprout Sums Strategy: How to Find Every Vine Without Guessing',
  seoTitle: 'Sprout Sums Strategy and Tips',
  description:
    'Every Sprout Sums garden has exactly 40 possible vines. How the water order works, which pots to check first, why ÷ tags are your friend, and how the weekday sets the number of vines.',
  updated: '2026-12-03',
  sections: [
    {
      heading: 'The short answer',
      paragraphs: [
        'Sprout Sums rewards a calm scan, not luck. A garden is a honeycomb of 10 pots in rows of three, four and three, and three pots that touch make a vine. Counting every line, bend and little triangle, there are exactly 40 vines in any garden — 22 bends, 10 triangles and 8 straight lines. Your job is to find the 2, 3 or 4 of them whose sum lands on the Bloom number before three wrong vines wilt your leaves.',
        'Random tapping does not work. With three leaves you get at most the number of vines plus two attempts, so even on a two-vine Monday a random tapper clears the garden less than 1% of the time, and on a four-vine weekend fewer than 2 times in 10,000.',
      ],
    },
    {
      heading: 'Water order: top to bottom, left to right',
      paragraphs: [
        'The water starts at the watering can’s Start number and passes through the three tags in reading order — the top row first, and left to right within a row — applying each tag in turn. There is no times-first rule: 5, then +1, then ×3 is 18, not 8. Because the order never depends on how you tap, every vine has exactly one sum, and the numbered badges on the pots always show the same order for everyone.',
        'In the example garden of the first-visit walkthrough (Start 9, Bloom 10), the vine through ×4, ÷3 and −2 runs 9 → 36 → 12 → 10 and sprouts, while the vine through +3, −4 and +1 runs 9 → 12 → 8 → 9 and misses by one.',
      ],
    },
    {
      heading: 'A scanning routine that works',
      paragraphs: ['Forty vines sounds like a lot, but most of them can be ruled out at a glance. This order keeps the mental arithmetic short:'],
      list: [
        'Look at the Bloom number first. Large targets usually need a × tag in the vine; small targets close to the Start number usually come from + and − tags. That alone rules out half the board.',
        'Check ÷ pots early. A ÷ only works when the running total divides evenly, so most vines through a ÷ pot fail on the spot — and the few that survive are quick to confirm.',
        'Scan from the top row down. The top row is always applied first, so working downwards keeps your arithmetic in the same order as the game.',
        'Keep going after a find. Vines may share pots, so the pots around a vine you just found are still worth checking.',
        'Use the miss line. A wrong vine shows its sum and how far it landed from the target, which often points straight at the tag you need to swap.',
      ],
    },
    {
      heading: 'How the week is built',
      paragraphs: [
        'The number of vines depends on the day of the week in UTC: Mondays and Tuesdays hide 2, Wednesday to Friday 3, and Saturdays and Sundays 4. Every daily garden is generated in advance and checked by a solver that recounts all 40 vines, so the number of vines shown is always exact. The generator also rejects gardens where one pot sits in every answer, where two answers use the same set of tags, or where only × vines or only straight lines win.',
      ],
    },
  ],
  tables: [
    {
      caption: 'Chance of clearing a garden by tapping random vines (exact, 40 vines, 3 leaves).',
      columns: ['Days', 'Vines to find', 'Random clear chance'],
      rows: [
        ['Mon–Tue', '2', '0.77%'],
        ['Wed–Fri', '3', '0.10%'],
        ['Sat–Sun', '4', '0.016%'],
      ],
    },
  ],
  faq: [
    { q: 'Do pots have to touch along a side?', a: 'Yes. Two pots touch when their hexagon sides meet; a vine is any three pots where at least two of the pairs touch. While you pick, the pots you can still reach stay bright and the rest fade.' },
    { q: 'What happens when a ÷ does not divide evenly?', a: 'The vine stops at that pot and counts as a miss, so one leaf wilts. The calculation line shows where it stopped.' },
    { q: 'Are there practice gardens?', a: 'There is no separate practice mode — Sprout Sums is a daily-only puzzle with one shared garden per day. However, the first-visit walkthrough lets you try a winning vine and a miss on a separate example garden without touching your daily leaves or streak, and you can reopen it anytime with the ? button.' },
  ],
  howTo: {
    name: 'How to solve a Sprout Sums garden',
    steps: [
      'Read the Start and Bloom numbers.',
      'Pick three touching pots; the water runs top to bottom, left to right.',
      'Check the sum on the calculation line; a match sprouts the vine.',
      'Keep scanning — vines may share pots — until every vine is found.',
    ],
  },
}
