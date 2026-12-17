import type { GameGuide } from '../types'
import snapshot from '@/lib/games/measured.snapshot.json'

// #494(D-1208-02 R3): 수치는 측정 스냅숏(measured.snapshot.json, scripts/measure/plop-landing.mts)에서만 읽는다.
// 규칙 상수는 엔진(plop/engine.ts: PING_MS·PING_FAST·MIN_P·SAFE_ISLANDS·WIND_FROM·SINK_*·PERFECT_FRAC·PERFECT_BONUS_MS·
// HALFW_START·HALFW_FLOOR·PREVIEW_FRAC_*)과 봇 설정(plop/sim.ts BOTS.c20·c40·c80)에서 옮겼다.
const v = snapshot['plop-landing'].values
const bots = [
  ['20 ms', v.jitter20],
  ['40 ms', v.jitter40],
  ['80 ms', v.jitter80],
] as const

export const guide: GameGuide = {
  slug: 'plop-landing',
  title: 'Plop Landing Strategy: Timing, Wind and the Sinking Clock',
  seoTitle: 'Plop Landing Strategy: Timing and Wind',
  description: `${v.games} simulated runs per player at three levels of timing error on the real jump, wind and island code. How far a steady release takes you, what changes as the islands get small, and where the time pressure comes from.`,
  updated: '2026-12-08',
  sections: [
    {
      heading: 'How a jump is decided',
      paragraphs: [
        'Holding fills a ring gauge that sweeps up and back down again; letting go launches Mallang along a fixed angle, and the gauge level at that moment sets the distance. At the start one sweep takes 1.3 seconds in each direction. From the early islands the sweep gradually speeds up until, by about island 30, it takes only 0.6 seconds. Releasing below 8% of the gauge does nothing, which is a safe way to abandon a bad charge besides dragging upward to cancel.',
        'The first three islands are large and calm. Starting at island five, wind bends every flight, and the island under you starts to sink if you wait too long before charging. Islands also shrink as you go: their half-width starts at 110 pixels and narrows steadily towards 18 pixels around the fortieth island. A landing counts as Perfect when it is within 30% of that half-width from the flower, so the Perfect zone shrinks with the island.',
      ],
    },
    {
      heading: 'The measured runs',
      paragraphs: [
        `The test runs ${v.games} seeded games for each of three simulated players. Each one knows the ideal release moment but misses it by a random timing error: 20 milliseconds for an expert hand, 40 for a typical one and 80 for a newcomer. Each also pauses between 0.4 and 1.5 seconds before charging, like a person reading the next island, and every run stops at 80 islands.`,
        `With a 20-millisecond error the median run reached island ${v.jitter20.medianIslands}; the weakest tenth of runs ended by island ${v.jitter20.p10}, and the strongest tenth hit the cap of ${v.jitter20.p90}. With 40 milliseconds the median fell to ${v.jitter40.medianIslands}, and with 80 milliseconds to ${v.jitter80.medianIslands}. All three got past island five in ${v.jitter80.reach5Pct}% of their runs, so the opening is a warm-up for everyone.`,
      ],
    },
    {
      heading: 'Steadiness matters more than Perfects',
      paragraphs: [
        `The share of landings that were Perfect hardly moved between the three players: ${v.jitter20.perfectPct}% for the steadiest, ${v.jitter40.perfectPct}% for the middle one and ${v.jitter80.perfectPct}% for the least steady. What changed was how often a jump missed the island altogether. A larger timing error does not mean fewer flower landings; it means more jumps that drop into the clouds once the islands are narrow and the gauge is fast.`,
        'The score leans the same way. Each Good adds a single point and knocks the Perfect streak back a step. A Perfect is worth 2 points times a streak multiplier that starts at 1 and rises by 0.25 with every consecutive Perfect, topping out at 3 after nine in a row. Long runs of steady Goods therefore beat short runs full of risky Perfects, and a Perfect streak only pays off once it has lasted several islands.',
        `Runs were short in real time too. The median run lasted ${v.jitter20.medianSec} seconds for the 20-millisecond player, ${v.jitter40.medianSec} for the 40-millisecond player and ${v.jitter80.medianSec} for the 80-millisecond player. The difference grows as a run goes on, because the gauge sweeps faster, the dotted preview gets shorter and the islands get smaller with every island you pass.`,
      ],
    },
    {
      heading: 'Using the sinking clock and the preview',
      paragraphs: [
        'The sinking timer only counts while you are not holding. Around the fifth island you get about 4.6 seconds before an island goes under, falling to about 2.7 seconds by island 15 and 1.5 seconds deep into a run. Pressing straight away stops the clock, so the best habit is to land, press at once, and do your reading while the gauge sweeps. A Perfect landing also adds half a second to the timer of the island you just landed on.',
        'The dotted arc shows the start of the real flight, wind included, but it gets shorter as you progress: early on it covers about 40% of the flight, later only about 18%. Use it while it is long to learn how far each gauge level carries you, so that when it shrinks you are relying on a feel you have already built.',
      ],
    },
    {
      heading: 'A practice routine',
      list: [
        'Pick one release habit and keep it: let go while the ring is filling on the way up, not sometimes on the way up and sometimes on the way down.',
        'Press the instant you land. Reading the wind while charging costs nothing; reading it before charging costs sinking time.',
        'On a headwind, release a touch later; on a tailwind, a touch earlier. Check the little flag ahead for its direction.',
        'After a miss, read the percentage the game shows and correct by that amount only. Large corrections turn one miss into two.',
        'Do not chase the flower on a tiny island late in a run. A Good landing keeps the run alive and only lowers the streak multiplier by one step.',
      ],
      paragraphs: ['Practice mode deals a fresh course each run, which is ideal for building the release habit before trying the Daily course.'],
    },
    {
      heading: 'Where these runs come from',
      paragraphs: [
        `Each simulated player made ${v.games} seeded runs through the real jump, wind and sinking code, so replaying them gives exactly the same table. The results are stored with the site and compared against fresh runs once a day, and the figures in this guide are read from that stored copy.`,
      ],
    },
  ],
  tables: [
    {
      caption: `Simulated runs by timing error, ${v.games} seeded runs each, capped at 80 islands.`,
      columns: ['Timing error', 'Median islands', 'Worst 10% stop by', 'Best 10% reach', 'Perfect share', 'Median run (s)'],
      rows: bots.map(([label, x]) => [label, String(x.medianIslands), String(x.p10), String(x.p90), `${x.perfectPct}%`, String(x.medianSec)]),
    },
  ],
  faq: [
    { q: 'Does the gauge always move at the same speed?', a: 'No. Each sweep takes 1.3 seconds at the start and speeds up over the run until it takes about 0.6 seconds, so the same release habit needs a slightly earlier cue later on.' },
    { q: 'How near the flower does a landing have to be for a Perfect?', a: 'Within 30% of the island’s half-width from the flower. Because islands shrink, the Perfect zone shrinks with them.' },
    { q: 'Are the first islands ever windy?', a: 'No. The first three islands are large with no wind and no sinking; wind and the sinking timer start from the fifth island.' },
  ],
  howTo: {
    name: 'How to go further in Plop Landing',
    steps: [
      'Press as soon as you land to stop the sinking timer.',
      'Read the wind flag and the dotted arc while the gauge sweeps.',
      'Release at the point on the ring that matches the gap, a fuller ring for a farther island, adjusted slightly for wind.',
      'After a miss, correct by the percentage shown and no more.',
    ],
  },
}
