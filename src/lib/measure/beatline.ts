/**
 * Beatline 측정(#493) — 실제 엔진(beatline/engine)의 차트 생성·reducer로 단계 정보와, 정규분포 타이밍 오차를 가진 플레이어의
 * 완주율을 시드 고정으로 잰다. 로직은 scripts/content-sims/beatline.ts와 같다.
 * 실행: npx tsx scripts/measure/beatline.mts
 */
import { DEFAULT_CONFIG, GOOD_WINDOW_TICKS, PERFECT_WINDOW_TICKS, TICK_MS, advanceStage, advanceTick, createGame, mulberry32, press, type BeatlineState } from '@/lib/games/beatline/engine'

/** 원 시뮬 1,000판 → 300판 */
export const N_BEAT = 300

// ---- 2. Drive the real reducer with a simulated player ----
// offsetFor(noteIndex) returns the press offset in ticks for that note (null = don't press).
function runPlayer(seed: number, offsetFor: (globalIdx: number, rng: () => number) => number | null, extraPresses = 0) {
  let s: BeatlineState = createGame(DEFAULT_CONFIG, seed)
  const rng = mulberry32(seed ^ 0xabcdef)
  let globalIdx = 0
  for (;;) {
    // Build this stage's press schedule, sorted by press tick.
    const events: { tick: number; lane: number }[] = []
    for (const n of s.chart) {
      const off = offsetFor(globalIdx++, rng)
      if (off !== null) events.push({ tick: n.tick + off, lane: n.lane })
    }
    for (let e = 0; e < extraPresses; e++) {
      // stray "ghost" taps at random points of the stage
      const last = s.chart[s.chart.length - 1].tick
      events.push({ tick: 1 + Math.floor(rng() * last), lane: Math.floor(rng() * 4) })
    }
    events.sort((a, b) => a.tick - b.tick)
    for (const ev of events) {
      if (ev.tick > s.tick) s = advanceTick(s, ev.tick)
      if (s.lost || s.stageCleared || s.won) break
      s = press(s, ev.lane)
      if (s.lost || s.stageCleared || s.won) break
    }
    if (!s.lost && !s.stageCleared && !s.won) s = advanceTick(s, s.chart[s.chart.length - 1].tick + GOOD_WINDOW_TICKS + 1)
    if (s.won || s.lost) return s
    s = advanceStage(s)
  }
}

function gauss(rng: () => number) {
  const u = Math.max(1e-12, rng())
  const v = rng()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

/** 단계 i 차트 모양(시드 1~N_BEAT): 노트 수 평균·가장 촘촘한 간격(ms)·같은 줄 연속 비율 */
function chartShape(i: number) {
  let notes = 0
  let minGap = Infinity
  let same = 0
  let pairs = 0
  for (let seed = 1; seed <= N_BEAT; seed++) {
    const chart = createGame(DEFAULT_CONFIG, seed).stageCharts[i]
    notes += chart.length
    for (let k = 1; k < chart.length; k++) {
      minGap = Math.min(minGap, chart[k].tick - chart[k - 1].tick)
      pairs++
      if (chart[k].lane === chart[k - 1].lane) same++
    }
  }
  return { bpm: DEFAULT_CONFIG.stages[i].bpm, notes: (notes / N_BEAT).toFixed(1), tightestMs: minGap * TICK_MS, sameLanePct: ((100 * same) / pairs).toFixed(1) }
}

export function measureBeatline() {
  const stages = DEFAULT_CONFIG.stages
  const perfect = runPlayer(1, () => 0)
  const good = runPlayer(1, () => PERFECT_WINDOW_TICKS + 1)
  const mid = Math.floor(perfect.perfects / 2)
  const skipMid = runPlayer(1, (i) => (i === mid ? null : 0))
  const early = runPlayer(1, (i) => (i === 5 ? -(GOOD_WINDOW_TICKS + 3) : 0))
  const bySigma = (sigmaMs: number) => {
    let wins = 0
    let stageSum = 0
    let perf = 0
    let goods = 0
    for (let seed = 1; seed <= N_BEAT; seed++) {
      const r = runPlayer(seed, (_i, rng) => Math.round((gauss(rng) * sigmaMs) / TICK_MS))
      if (r.won) wins++
      stageSum += r.stageIndex + 1
      perf += r.perfects
      goods += r.goods
    }
    return { winPct: ((100 * wins) / N_BEAT).toFixed(1), avgStage: (stageSum / N_BEAT).toFixed(2), perfectSharePct: ((100 * perf) / Math.max(1, perf + goods)).toFixed(1) }
  }
  return {
    perfectMs: PERFECT_WINDOW_TICKS * TICK_MS,
    goodMs: GOOD_WINDOW_TICKS * TICK_MS,
    stages: stages.length,
    firstBpm: stages[0].bpm,
    lastBpm: stages[stages.length - 1].bpm,
    notes: perfect.perfects,
    allPerfectScore: perfect.score,
    allGoodScore: good.score,
    skipMidCost: perfect.score - skipMid.score,
    runs: N_BEAT,
    sigma35: bySigma(35),
    sigma50: bySigma(50),
    sigma65: bySigma(65),
    sigma20: bySigma(20),
    sigma80: bySigma(80),
    stage1: chartShape(0),
    stage5: chartShape(stages.length - 1),
    earlyPressLivesLost: perfect.lives - early.lives,
  }
}
