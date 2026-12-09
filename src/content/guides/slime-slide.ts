import type { GameGuide } from '../types'
import snapshot from '@/lib/games/measured.snapshot.json'

// #494(D-1208-02 R3): 수치는 측정 스냅숏(measured.snapshot.json, scripts/measure/slime-slide.mts)에서만 읽는다.
// 단계 순서·이름은 slime/stages.ts SLIME_STAGES(g-slide·c-meadow·g-wall·s-wall-b·s-bounce·j-hollow)와 strings.ts 영어 팁,
// 점수·힌트 규칙은 게임 페이지 규칙과 같은 엔진 동작에서 옮겼다.
const v = snapshot['slime-slide'].values
const S = v.stages
const NAMES = ['slope', 'poison flowers', 'tall post', 'low post', 'bounce pads', 'Jelly Hollow'] // 화면에 단계 이름이 없어 설명 꼬리표(6단계만 게임 안 이름)

export const guide: GameGuide = {
  slug: 'slime-slide',
  title: 'Slime Slide Strategy: Stage-by-Stage Lines That Reach the Flower',
  seoTitle: 'Slime Slide Strategy: All Six Stages',
  description: `Per stage, ${v.randomLines.toLocaleString('en-US')} random strokes and ${v.humanRuns} wobbly tracings of the recommended route per stage, on the game’s own physics. Which stages reward the right idea, which reward a steady hand, and how to draw each one.`,
  updated: '2026-12-08',
  sections: [
    {
      heading: 'Why guessing fails and ideas win',
      paragraphs: [
        `The measuring script drew ${v.randomLines.toLocaleString('en-US')} random lines on each of the ${v.stagesCount} stages, three to five points each, fed through exactly the same stroke handling and physics as a real drawing. Random lines reached the flower on ${S[0].randomPct}% of tries on stage 1 and on less than ${Math.ceil(Math.max(...S.slice(1).map((s) => Number(s.randomPct))))}% on every later stage. A scribble almost never works, so the first job on each stage is to understand what the line has to do.`,
        `The second test is the opposite: a simulated hand traces the recommended route, the dotted guide that appears after a second failed try in a row, with every point nudged by a set wobble. With a 6-pixel wobble, about the size of a careful finger, the route held on most stages; with a 20-pixel wobble, a hurried swipe, it held less often. The route existed and worked on all ${v.stagesCount} stages. The gap between the two tests is the whole game: knowing the shape is most of the work, and drawing it calmly is the rest.`,
      ],
    },
    {
      heading: 'How Mallang moves',
      paragraphs: [
        'Once the stroke ends, Mallang pauses briefly, falls straight down and slides along whatever it lands on. It cannot climb a post, it slows when it bumps a wall, and a steep line throws it far. Lines cannot begin inside the small ring drawn around the jelly, and ink is limited, so a long detour costs bonus points at the end. Stars along the way are worth 100 each, and ink left over adds up to 100 more.',
        'Most failed tries come from three mistakes: starting the line beside Mallang so it misses the line entirely, ending the line in mid-air above the flower so Mallang flies over it, and wobbling the line so it has small bumps that kick Mallang off at speed. The board shows where Mallang stopped after a failure, which usually tells you which of the three it was.',
        'Two habits follow from that. Start the line just below or just behind Mallang so it lands on the line instead of next to it, and plan for the spot where the slime picks up the most speed, because that is where a gentle curve matters most.',
      ],
    },
    {
      heading: 'Stage by stage',
      paragraphs: ['The six stages are the same every day, in this order. The percentages are from the table below.'],
      list: [
        `Stage 1, ${NAMES[0]}: a plain slope from Mallang to the flower. Steady tracings succeeded ${S[0].steady6Pct}% of the time and wobbly ones ${S[0].wobbly20Pct}%. Keep the slope gentle and finish close to the flower rather than above it.`,
        `Stage 2, ${NAMES[1]}: purple flowers end the try on contact. Random lines got through ${S[1].randomPct}% of the time; steady tracings ${S[1].steady6Pct}%. Draw the curve wide around the poison rather than threading close to it, because a fast slime drifts outward on bends.`,
        `Stage 3, ${NAMES[2]}: a post blocks the way and Mallang cannot climb it. The line has to lift Mallang over the top, so build speed before the post and curve upward just in front of it. Steady tracings managed ${S[2].steady6Pct}%; wobbly ones ${S[2].wobbly20Pct}%.`,
        `Stage 4, ${NAMES[3]}: a lower post that looks easier and is not. Steady tracings succeeded ${S[3].steady6Pct}% of the time and wobbly ones ${S[3].wobbly20Pct}%, so a shaky hop is roughly a coin toss. Draw this one slowly.`,
        `Stage 5, ${NAMES[4]}: red pads throw Mallang back out. Even the steady hand on the recommended route reached the flower only ${S[4].steady6Pct}% of the time, and the wobbly hand ${S[4].wobbly20Pct}%. Plan where Mallang goes after the bounce, not just how it reaches the pad, and expect to use your tries.`,
        `Stage 6, ${NAMES[5]}: the line itself is jelly, so the slime rebounds from it rather than gliding, and the ink bar only stretches to a stubby pad. Lay a short, almost flat pad over the hollow beneath Mallang. Steady tracings scored ${S[5].steady6Pct}%, wobbly ones ${S[5].wobbly20Pct}%.`,
      ],
    },
    {
      heading: 'Using your three tries',
      paragraphs: [
        'In the Daily, each stage gives you three tries, and the day total adds up the top result from every stage. One failure leaves a marker where the slime came to rest plus a suggested starting ring; after two in a row the dotted route appears, but a clear that follows it is capped at two stars and flagged when you share the result. That makes the first try the one to spend on a clear idea, and the second the one to adjust using the marker.',
        'If a stage still feels out of reach, Practice lets you replay it without touching the Daily, the least costly way to learn the bounce on stage 5 or the pad on stage 6.',
      ],
    },
    {
      heading: 'How to repeat the test',
      paragraphs: [
        `Typing npx tsx scripts/measure/slime-slide.mts in the project folder redraws all ${v.randomLines.toLocaleString('en-US')} random lines and ${v.humanRuns} wobbly tracings per stage at 6, 12 and 20 pixels with fixed seeds. The site stores that output and compares it on each check; the percentages here come straight from the stored copy.`,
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
    { q: 'Which stage is the hardest?', a: `Stage 5 with the red bounce pads. Even a steady tracing of the recommended route reached the flower only ${S[4].steady6Pct}% of the time in the measured runs.` },
    { q: 'Is the recommended route always possible?', a: `Yes. It was checked on all ${v.stagesCount} stages, and a steady tracing reached the flower on every one of them, though not every time.` },
    { q: 'Do the stages change from day to day?', a: 'The six stage designs stay the same and run in the same order, so what you learn on one day carries over to the next.' },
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
