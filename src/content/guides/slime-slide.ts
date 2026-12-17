import type { GameGuide } from '../types'
import snapshot from '@/lib/games/measured.snapshot.json'

// #494(D-1208-02 R3): 수치는 측정 스냅숏(measured.snapshot.json, scripts/measure/slime-slide.mts)에서만 읽는다.
// 단계 순서는 12-14 교체 뒤 판(plan.ts planForDay(CUTOVER_START): g-slide·c-meadow·g-wall·s-steps·b-isle·j-hollow, #473 — 측정도 같은 판),
// 4·5단계 설명은 stage4Candidate·stage5Candidate 설계 주석과 strings.ts 영어 팁, 점수·힌트 규칙은 게임 페이지 규칙과 같은 엔진 동작에서 옮겼다.
const v = snapshot['slime-slide'].values
const S = v.stages
const NAMES = ['slope', 'poison flowers', 'tall post', 'Stone Steps', 'Bounce Isle', 'Jelly Hollow'] // 1~3단계는 설명 꼬리표, 4~6단계는 게임 안 카드 이름(theme.ts stageName)
/** 어느 손에 가장 어려운가: 추천 길 6px(차분한 손)·20px(서두른 손) 도착률이 가장 낮은 단계(0부터). 문장이 스냅숏 수치와 어긋나지 않게 계산한다. */
const lowest = (k: 'steady6Pct' | 'wobbly20Pct') => S.reduce((m, s, i) => (Number(s[k]) < Number(S[m][k]) ? i : m), 0)
const HARD_STEADY = lowest('steady6Pct')
const HARD_WOBBLY = lowest('wobbly20Pct')

export const guide: GameGuide = {
  slug: 'slime-slide',
  title: 'Slime Slide Strategy: Stage-by-Stage Lines That Reach the Flower',
  seoTitle: 'Slime Slide Strategy: All Six Stages',
  description: `Per stage, ${v.randomLines.toLocaleString('en-US')} random strokes and ${v.humanRuns} wobbly tracings of the recommended route per stage, on the game’s own physics. Which stages reward the right idea, which reward a steady hand, and how to draw each one.`,
  updated: '2026-12-13',
  sections: [
    {
      heading: 'Why guessing fails and ideas win',
      paragraphs: [
        `The test drew ${v.randomLines.toLocaleString('en-US')} random lines on each of the ${v.stagesCount} stages, three to five points each, fed through exactly the same stroke handling and physics as a real drawing. Random lines reached the flower on ${S[0].randomPct}% of tries on stage 1 and on less than ${Math.ceil(Math.max(...S.slice(1).map((s) => Number(s.randomPct))))}% on every later stage. A scribble almost never works, so the first job on each stage is to understand what the line has to do.`,
        `The second test is the opposite: a simulated hand traces the recommended route, the dotted guide that appears after a second failed try in a row, with every point nudged by a set wobble. With a 6-pixel wobble, about the size of a careful finger, the route held on most stages; with a 20-pixel wobble, a hurried swipe, it held less often. The route existed and worked on all ${v.stagesCount} stages. The gap between the two tests is the whole game: knowing the shape is most of the work, and drawing it calmly is the rest.`,
      ],
    },
    {
      heading: 'How Mallang moves',
      paragraphs: [
        'Once the stroke ends, Mallang pauses briefly, falls straight down and slides along whatever it lands on. It cannot climb a post, it slows when it bumps a wall, and a steep line throws it far. Lines cannot begin inside the small ring drawn around the jelly, and ink is limited, so a long detour costs bonus points at the end. Stars along the way are worth 100 each, and ink left over adds up to 100 more.',
        'Three easy mistakes to watch out for are these: starting the line beside Mallang so it misses the line entirely, ending the line in mid-air above the flower so Mallang flies over it, and wobbling the line so it has small bumps that kick Mallang off at speed. The board shows where Mallang stopped after a failure, and a short message names what went wrong, such as missing the line, sliding off its end or getting blocked by a wall.',
        'Two habits follow from that. Start the line just below or just behind Mallang so it lands on the line instead of next to it, and plan for the spot where the slime picks up the most speed, because that is where a gentle curve matters most.',
      ],
    },
    {
      heading: 'Stage by stage',
      paragraphs: ['The six stages are the same every day, in this order; stages 4 and 5 are the new designs that arrived on 14 December 2026. The percentages are from the table below.'],
      list: [
        `Stage 1, ${NAMES[0]}: a plain slope from Mallang to the flower. Steady tracings succeeded ${S[0].steady6Pct}% of the time and wobbly ones ${S[0].wobbly20Pct}%. Keep the slope gentle and finish close to the flower rather than above it.`,
        `Stage 2, ${NAMES[1]}: purple flowers end the try on contact. Random lines got through ${S[1].randomPct}% of the time; steady tracings ${S[1].steady6Pct}%. Draw the curve wide around the poison rather than threading close to it, because a fast slime drifts outward on bends.`,
        `Stage 3, ${NAMES[2]}: a post blocks the way and Mallang cannot climb it. Mallang starts far above the top of the post, so the line does not need to climb: slope it downhill to a point just above the post top and the speed Mallang builds on the way carries it over toward the flower. Steady tracings managed ${S[2].steady6Pct}%; wobbly ones ${S[2].wobbly20Pct}%.`,
        `Stage 4, ${NAMES[3]}: Mallang drops onto a high stone and rolls down onto a lower one by itself, and a wide gap separates the second stone from the flower ledge. The ink covers less than half the straight distance from Mallang to the flower, so the line alone cannot get there: let the steps do the first part and spend the ink on a short bridge across the gap. Steady tracings succeeded ${S[3].steady6Pct}% of the time but wobbly ones only ${S[3].wobbly20Pct}%, so draw the bridge slowly.`,
        `Stage 5, ${NAMES[4]}: the flower sits in a cave inside a rock island that is closed on the left and on top and open only on the right. Once Mallang is moving right, the teal pad below the island's right side is the only thing that turns it back. A short line drops Mallang onto the island's roof; it slides off the right end, lands on the pad and bounces up into the cave mouth. Steady tracings reached the flower ${S[4].steady6Pct}% of the time and wobbly ones ${S[4].wobbly20Pct}%, so aim the short line at the roof and let the pad do the turning.`,
        `Stage 6, ${NAMES[5]}: the line itself is jelly, so the slime rebounds from it rather than gliding, and the ink bar only stretches to a stubby pad. Lay a short, almost flat pad over the hollow beneath Mallang. Steady tracings scored ${S[5].steady6Pct}%, wobbly ones ${S[5].wobbly20Pct}%.`,
      ],
    },
    {
      heading: 'Using your three tries',
      paragraphs: [
        'In the Daily, each stage gives you three tries, and the day total adds up the top result from every stage. One failure leaves a marker where the slime came to rest plus a suggested starting ring; after two in a row the dotted route appears, but a clear that follows it is capped at two stars and flagged when you share the result. That makes the first try the one to spend on a clear idea, and the second the one to adjust using the marker.',
        'If a stage still feels out of reach, Practice is the least costly way to learn the bounce on stage 5 or the pad on stage 6 once today\'s Daily has opened them: it deals a random stage from the ones today\'s Daily has already opened, tapping Practice again rolls another, and nothing you do there touches the Daily.',
      ],
    },
    {
      heading: 'How the lines were tested',
      paragraphs: [
        `The test draws all ${v.randomLines.toLocaleString('en-US')} random lines and ${v.humanRuns} wobbly tracings per stage at 6, 12 and 20 pixels with fixed seeds, so a rerun produces the very same strokes. The site stores the results and compares them with a fresh rerun every day; the percentages here come straight from the stored copy.`,
      ],
    },
  ],
  tables: [
    {
      caption: `Reach rate per stage: ${v.randomLines.toLocaleString('en-US')} random lines and ${v.humanRuns} tracings of the recommended route at three wobble sizes.`,
      columns: ['Stage', 'Random line', 'Route, 6 px wobble', 'Route, 12 px wobble', 'Route, 20 px wobble'],
      rows: S.map((s, i) => [`${i + 1}. ${NAMES[i]}`, `${s.randomPct}%`, `${s.steady6Pct}%`, `${s.shaky12Pct}%`, `${s.wobbly20Pct}%`]),
    },
  ],
  faq: [
    {
      q: 'Which stage is the hardest?',
      a:
        HARD_STEADY === HARD_WOBBLY
          ? `Stage ${HARD_STEADY + 1}, ${NAMES[HARD_STEADY]}. A tracing of the recommended route reached the flower ${S[HARD_STEADY].steady6Pct}% of the time with a steady hand and ${S[HARD_STEADY].wobbly20Pct}% with a wobbly one, the lowest of the six on both counts.`
          : `It depends on your hand. With a steady hand on the recommended route, stage ${HARD_STEADY + 1}, ${NAMES[HARD_STEADY]}, was the lowest at ${S[HARD_STEADY].steady6Pct}%. With a wobbly hand, stage ${HARD_WOBBLY + 1}, ${NAMES[HARD_WOBBLY]}, was the lowest at ${S[HARD_WOBBLY].wobbly20Pct}%.`,
    },
    { q: 'Is the recommended route always possible?', a: `Yes. It was checked on all ${v.stagesCount} stages, and a steady tracing reached the flower on every one of them, though not every time.` },
    { q: 'Do the stages change from day to day?', a: 'Stages 4 and 5 were replaced with new designs, Stone Steps and Bounce Isle, on 14 December 2026. Apart from that change the six stage designs stay the same and run in the same order, so what you learn on one day carries over to the next.' },
  ],
  howTo: {
    name: 'How to clear a Slime Slide stage',
    steps: [
      'Read the one-line tip for the stage’s new idea.',
      'Start your line just under or behind Mallang.',
      'Shape the line for where Mallang will be fastest, with gentle curves.',
      'Draw slowly in one stroke, then use the failure marker to adjust.',
    ],
  },
}
