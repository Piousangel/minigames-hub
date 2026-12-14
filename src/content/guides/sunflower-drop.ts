import type { GameGuide } from '../types'

// 수치 출처(#655): 엔진 전수 계산 — 각 정원에서 가능한 점프 2,093개(각도 161 × 세기 13)를 모두 시뮬레이션한 값.
// 표의 숫자는 src/lib/games/sunflowerdrop/boards.test.ts '공략 표' 테스트가 고정한다(판이나 규칙을 바꾸면 거기서 먼저 깨진다).
// 정답 각도·세기는 쓰지 않는다 — 규칙과 생각하는 순서만.
export const guide: GameGuide = {
  slug: 'sunflower-drop',
  title: 'Sunflower Drop Guide: How to Land the Flower in the Pot',
  seoTitle: 'Sunflower Drop Guide and Tips',
  description:
    'Why hitting the tower is not enough in Sunflower Drop, how far a light or hard bump slides a block, which layer to push, and how to use your last paths to fix a near miss.',
  updated: '2026-12-12',
  sections: [
    {
      heading: 'The short answer',
      paragraphs: [
        'Sunflower Drop is not about knocking the tower down. It is about moving the right block the right number of tiles so that the sunflower on top drops into one particular column — the glowing pot. A jump that topples everything but leaves the flower one tile off is a miss, and a jump that throws the flower over the edge loses it.',
        'That changes how you aim. In the first garden, 48 of the 2,093 possible jumps touch the tower at all. If any landing spot counted, 43 of those would succeed. Because only the pot counts, 30 do — and in the second garden, where the pot is one tile farther, the same 48 tower hits plant the flower only 13 times, while 30 jumps drop it into the garden strip just beside the pot.',
      ],
    },
    {
      heading: 'How blocks move',
      paragraphs: [
        'Everything happens on a grid of tiles, and Mallang’s jump is computed in whole numbers, so the same angle and power always give exactly the same result. When Mallang strikes the side of a block, three things can happen depending on how hard it hits:'],
      list: [
        'Too soft: the block does not move. Petal bundles move from the lightest touch, earth clods need a firmer hit and clay pots need a strong one.',
        'Just right: the block slides one tile, carrying everything stacked on it. A clearly harder hit slides it two tiles.',
        'Too hard: the block breaks apart and disappears, and whatever sat on it falls straight down where it was.',
        'Hitting the top or bottom face of a block never pushes it — only side hits slide things, though a very hard hit still breaks a block from any side.',
        'A tall earth pillar works differently: hit it above its base and it tips over into a three-tile log, shoving whatever lies in its way.',
        'If a sliding block runs into another block, part of the push carries on into the next one, a little weaker each time.',
      ],
    },
    {
      heading: 'A routine that works',
      paragraphs: ['Most misses come from aiming at the tower instead of aiming at the landing column. This order keeps it simple:'],
      list: [
        'Count the gap. How many tiles does the sunflower have to travel sideways before it is above the glowing column? One tile wants a gentle bump, two tiles a firm one.',
        'Pick the layer. Sliding a lower block moves everything above it, so the whole stack shifts together. Sliding the top block moves only what sits on that tile. If a heavy clay pot is the only block you can reach, hit it firmly: a sliding block passes the push along to the blocks beside it.',
        'Check the path. While you drag, the dotted line shows only the first part of Mallang’s jump, so follow its curve on toward the block you chose and aim for that block’s side, not its top.',
        'Read the miss. After a try, the last paths stay on the board as faint dotted lines. If the flower wilted one tile short, you needed a harder hit; if a block broke, you needed a softer one; if Mallang landed on top of the tower, lower the angle.',
      ],
    },
    {
      heading: 'The five gardens',
      paragraphs: [
        'First Pot teaches the basic nudge: a petal tower, one tile from the pot. Two Tiles Over is the same tower with the pot one tile farther, so you learn the hard hit. Tipping Pillar adds an earth pillar that falls sideways when hit high and shoves a petal block along the ledge. Layer Cake alternates earth and petal layers, so the question becomes which layer to slide. Clay Wall puts a heavy clay pot in front of two petal blocks, so the clay is the only side you can reach: hit it firmly enough to slide it, and the push runs along the row and carries the flower’s block over the edge.',
        'Random jumping almost never works. With three random jumps, the chance of planting the flower is about 4% in the first garden and around 1% to 2% in the others, so every garden asks for a plan rather than a lucky shot.',
      ],
    },
  ],
  tables: [
    {
      caption: 'All 2,093 possible jumps in each garden, simulated exactly. The last column shows how many jumps would win if the flower could land in any column.',
      columns: ['Garden', 'Jumps that hit the tower', 'Plant the flower in the pot', 'Land beside the pot', 'Would win in any column'],
      rows: [
        ['1. First Pot', '48', '30', '13', '43'],
        ['2. Two Tiles Over', '48', '13', '30', '43'],
        ['3. Tipping Pillar', '28', '12', '0', '12'],
        ['4. Layer Cake', '36', '9', '23', '32'],
        ['5. Clay Wall', '33', '9', '1', '10'],
      ],
    },
  ],
  faq: [
    { q: 'Can I knock the sunflower straight into the pot?', a: 'Sometimes, by hitting the flower itself, but those jumps are rare in most gardens and easy to overdo. Moving the block under the flower is usually the more reliable plan.' },
    { q: 'What happens if Mallang misses everything?', a: 'The jump still uses one of your three, but nothing on the board changes. Its path stays as a faint line, so a clean miss still tells you how to adjust the angle.' },
    { q: 'Do broken blocks come back?', a: 'Only when you start the garden again. Within one try, a broken block is gone for good, which can open a gap the flower falls through.' },
  ],
  howTo: {
    name: 'How to plant the sunflower',
    steps: [
      'Count how many tiles the flower must move to sit above the glowing pot.',
      'Choose the block layer to slide: lower layers move the whole stack.',
      'Drag back on the pull pad and follow the dotted line’s curve on to that block’s side, then let go.',
      'If you miss, use the faint path of your last jump to adjust the angle or power.',
    ],
  },
}
