import type { GameGuide } from '../types'

// 수치 출처(#680): 엔진 상수(src/lib/games/mossisle/engine.ts RADII·STAGE_POINTS·R_RING)와 엔진 vitest(engine.test.ts) —
// 사람형 봇 중앙 318·고정 각도 연타 중앙 6은 '공개 글 수치' 테스트가, 고정 각도 봇 5~9개째 고리 끝과 글의 숫자·규칙은 mossisle/copy.test.ts가,
// 정착 99% 이상은 '투하 99% 이상이 90틱 안에 정착' 관문이 고정한다.
// 오늘의 판 정답 각도는 쓰지 않는다 — 규칙과 생각하는 순서만.
export const guide: GameGuide = {
  slug: 'moss-isle',
  title: 'Moss Isle Guide: How to Keep the Pile Inside the Ring',
  seoTitle: 'Moss Isle Guide and Tips',
  description:
    'How pieces move on the round Moss Isle board, why dropping in one spot ends the game within nine pieces, which stage is worth what, and a simple routine for longer chains.',
  updated: '2026-12-19',
  sections: [
    {
      heading: 'The short answer',
      paragraphs: [
        'Moss Isle is won by where you drop, not how fast. The island pulls every piece toward its centre, so the pile grows outward in all directions, and a game ends early when a piece comes to rest partly past the dashed ring. Spread pieces around the island, drop each one next to a twin when you can, and the pile stays low for a long time.',
        'Dropping everything in one spot ends a game fast. In our engine tests, a bot that dropped every piece at the same angle built a single tower that crossed the ring within five to nine pieces, for a median score of 6, while a bot that picked its spots scored a median of 318 across 20 daily boards.',
      ],
    },
    {
      heading: 'How pieces move',
      paragraphs: ['The board runs on fixed physics steps, sixty a second, and the aim moves in whole degrees, so the same angles always give the same board. A few rules decide everything:'],
      list: [
        'A piece starts on the outer orbit at your aim point and falls straight toward the centre along the guide line. The pull is the same for every piece, big or small.',
        'Pieces do not bounce. They push each other apart and slide, and friction lets a piece rest on a slope of up to about 27 degrees, so a steep side of the pile slides down while a gentle one holds.',
        'Two pieces of the same stage that touch merge at once. The new piece appears between them and grows to its full size; if it then touches another piece of its new stage, they merge again.',
        'A merged piece starts slowly, but as it grows to its new size it pushes its neighbours aside, and a small piece at the edge of the pile can end up past the dashed ring. The ring is checked only after the whole board has stopped, so a piece that is still moving never ends the game.',
        'More than 99% of drops come to rest within a second and a half. If you let go while the board is still moving, your angle is kept and the piece drops the moment everything settles.',
      ],
    },
    {
      heading: 'A routine that works',
      paragraphs: ['Building up one side brings it to the ring quickly — in our tests the one-spot bot never placed more than nine pieces. This order keeps the pile round and low:'],
      list: [
        'Look at the piece you hold and the Next box before you aim — together they let you plan two drops ahead.',
        'Find a twin on the outside of the pile and drop straight onto it, so the merge happens on the surface instead of deep inside.',
        'If there is no twin, drop on the lowest side of the island, away from the big pieces, so small ones do not get buried between large ones.',
        'Watch the dashed ring on the side you are building. Once a side is close to it, build on the opposite side instead.',
      ],
    },
    {
      heading: 'Today’s board and Practice',
      paragraphs: [
        'Each day (UTC) gives everyone the same 30 pieces in the same order. The first two are always a pair of Seeds, so two drops in the same spot make your first merge, and the first eight pieces are no bigger than a Clover. After that, pieces up to a Mushroom can arrive.',
        'Only your first finished game of the day is recorded. You can replay today’s board afterwards to try a better line, but the replay does not change your score for the day. Practice deals a new random queue every time and never runs out, which makes it the place to try a new opening.',
      ],
    },
  ],
  tables: [
    {
      caption: 'The seven stages. Points are scored when a merge creates a stage; dropping a piece scores nothing. Size is the radius in board units (the dashed ring is 115 from the centre).',
      columns: ['Stage', 'Size', 'Points when made'],
      rows: [
        ['Seed', '10.5', '—'],
        ['Leaf', '13', '2'],
        ['Clover', '16.5', '4'],
        ['Pinecone', '20.5', '8'],
        ['Mushroom', '25', '16'],
        ['Wildflower', '30.5', '32'],
        ['Stump', '35.5', '64'],
        ['Two Stumps meet', '— (both clear)', '128'],
      ],
    },
  ],
  faq: [
    { q: 'Why did my game end when the pile looked fine?', a: 'One piece came to rest just past the dashed ring — for example, a small piece pushed outward when a merge made a bigger one. The end screen marks that piece so you can see which side grew too far.' },
    { q: 'Does today’s queue change if I replay it?', a: 'No. A replay gives you exactly the same 30 pieces in the same order, which is why only the first finished game of the day counts as your score.' },
    { q: 'Do bigger pieces fall faster?', a: 'No. Every piece is pulled toward the centre with the same strength. Bigger pieces simply take more room, so where they land shapes the rest of the pile.' },
  ],
  howTo: {
    name: 'How to keep the pile inside the ring',
    steps: [
      'Check the piece you hold and the Next piece before aiming.',
      'Drop onto a matching piece on the outside of the pile when you can.',
      'Otherwise drop on the lowest side, away from the biggest pieces.',
      'When one side nears the dashed ring, build on the opposite side.',
    ],
  },
}
