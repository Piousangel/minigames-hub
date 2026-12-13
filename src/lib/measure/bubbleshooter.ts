/**
 * Bubble Shooter 측정(#493) — 실제 엔진(bubbleshooter/engine newGame·shoot·traceShot)으로 시드 고정 N판을 두 조준 봇이 끝까지 쏜다.
 *  - random: 허용 각(±80°) 안에서 고르게 무작위.  - greedy: 21개 각을 미리 쏴 보고(엔진 shoot) 터뜨리고 떨어뜨리는 버블이 가장 많은 각.
 * 판 생성·다음 색만 시드, 궤적·팝·낙하는 결정적.
 * 실행: npx tsx scripts/measure/bubble-shooter.mts
 */
import { DROP_SCORE, MIN_MATCH, NUM_COLORS, POP_SCORE, newGame, shoot, type BubbleState } from '@/lib/games/bubbleshooter/engine'
import { mulberry32, pct } from './rng'

/** 조준 봇이 한 발마다 21개 각을 미리 쏴 보므로 표본을 줄인다 */
export const N_BUBBLE = 60
const MAX_SHOTS = 400
const MAX_A = (80 * Math.PI) / 180
const ANGLES = Array.from({ length: 21 }, (_, i) => -MAX_A + (2 * MAX_A * i) / 20)

function play(seed: number, greedy: boolean) {
  const rng = mulberry32(seed)
  const aim = mulberry32(seed ^ 0x5bd1e995)
  let s: BubbleState = newGame(rng)
  const start = s.grid.flat().filter((c) => c !== null).length
  let shots = 0
  let popped = 0
  let dropped = 0
  let scoring = 0
  while (!s.over && !s.cleared && shots < MAX_SHOTS) {
    let a = -MAX_A + aim() * 2 * MAX_A
    if (greedy) {
      let best = -1
      for (const t of ANGLES) {
        const e = shoot(s, t, () => 0).events
        const v = e.popped.length + 2 * e.dropped.length
        if (v > best) {
          best = v
          a = t
        }
      }
    }
    s = shoot(s, a, rng)
    shots++
    popped += s.events.popped.length
    dropped += s.events.dropped.length
    if (s.events.popped.length) scoring++
  }
  return { start, cleared: s.cleared, over: s.over, shots, popped, dropped, scoring, score: s.score }
}

function run(greedy: boolean) {
  const rs = Array.from({ length: N_BUBBLE }, (_, i) => play(1 + i, greedy))
  const sum = (f: (r: (typeof rs)[number]) => number) => rs.reduce((a, r) => a + f(r), 0)
  return {
    clearPct: pct(rs.filter((r) => r.cleared).length, N_BUBBLE),
    overPct: pct(rs.filter((r) => r.over).length, N_BUBBLE),
    meanShots: (sum((r) => r.shots) / N_BUBBLE).toFixed(1),
    scoringShotPct: pct(sum((r) => r.scoring), sum((r) => r.shots)),
    dropSharePct: pct(sum((r) => r.dropped) * DROP_SCORE, sum((r) => r.popped * POP_SCORE + r.dropped * DROP_SCORE)),
    meanScore: Math.round(sum((r) => r.score) / N_BUBBLE),
  }
}

export function measureBubbleShooter() {
  return { games: N_BUBBLE, angles: ANGLES.length, colors: NUM_COLORS, minMatch: MIN_MATCH, startBubbles: play(1, false).start, random: run(false), greedy: run(true) }
}
