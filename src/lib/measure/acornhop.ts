/**
 * Acorn Hop 측정(#493) — 실제 엔진(acornhop/engine createGame·step·previewPath·objectsInRange)으로 시드 고정 N판을
 * 자동 조종 3종이 끝까지 둔다(엔진에 무작위 없음 — 세계는 시드로만 정해진다).
 *  - centre: 떨어지기 시작하면(vy>0) 탭, 화면 가운데 쪽으로 튄다.
 *  - collector: centre와 같되 주머니가 4개 이하면 위쪽 가장 가까운 도토리 쪽으로 튄다.
 *  - careful: collector에 더해, 두 방향의 미리보기 궤적(previewPath 30틱)이 가시덤불·폭풍 판정 반경에 닿는 쪽은 피한다.
 * 실행: npx tsx scripts/measure/acorn-hop.mts
 */
import { BAND, R, REST_EVERY, TAP_COOLDOWN, W, createGame, heightM, objX, objectsInRange, previewPath, step, type HopState, type Side } from '@/lib/games/acornhop/engine'
import { pct } from './rng'

export const N_ACORN = 300
const MAX_TICKS = 60 * 60 * 10 // 10분(게임 시간) 상한
/** 첫 쉼터 섬(밴드 REST_EVERY)의 y — 엔진 bandObjects와 같은 식 */
const FIRST_REST_Y = -(REST_EVERY + 1) * BAND + BAND / 2

type Policy = (s: HopState) => Side

const towardCentre = (s: HopState): Side => (s.x < W / 2 ? 1 : -1)

const collector: Policy = (s) => {
  if (s.ammo > 4) return towardCentre(s)
  const near = objectsInRange(s.seed, s.y - 260, s.y - 10).filter((o) => o.kind === 'acorn' && !s.taken.includes(o.id))
  if (!near.length) return towardCentre(s)
  const a = near.reduce((p, q) => (Math.abs(q.y - s.y) < Math.abs(p.y - s.y) ? q : p))
  return a.x < s.x ? -1 : 1
}

const careful: Policy = (s) => {
  const want = collector(s)
  const hazards = objectsInRange(s.seed, s.y - 300, s.y + 60).filter((o) => o.kind === 'bramble' || o.kind === 'storm')
  const hits = (side: Side) =>
    previewPath(s, side).some((p, i) => hazards.some((o) => Math.hypot(objX(o, s.tick + i + 1) - p.x, o.y - p.y) < R + (o.kind === 'storm' ? 18 : 16) + 4))
  if (!hits(want)) return want
  const other: Side = want === 1 ? -1 : 1
  return hits(other) ? want : other
}

function play(seed: number, policy: Policy) {
  let s = createGame(seed)
  s = step(s, { tap: 1 })
  while (s.phase !== 'over' && s.tick < MAX_TICKS) {
    const ready = s.tick - s.lastTapTick >= TAP_COOLDOWN
    s = step(s, ready && s.vy > 0 && !s.grounded ? { tap: policy(s) } : s.grounded ? { tap: policy(s) } : null)
  }
  return { rest: s.minY <= FIRST_REST_Y - R, height: heightM(s.minY), score: s.score, reason: s.phase === 'over' ? s.endReason : 'cap', secs: s.tick / 60, acorns: s.acorns }
}

function run(policy: Policy) {
  const rs = Array.from({ length: N_ACORN }, (_, i) => play(1 + i, policy))
  const h = rs.map((r) => r.height).sort((a, b) => a - b)
  const share = (k: string) => pct(rs.filter((r) => r.reason === k).length, N_ACORN)
  return {
    medianHeight: h[Math.floor(N_ACORN / 2)],
    p90Height: h[Math.floor(N_ACORN * 0.9)],
    meanScore: Math.round(rs.reduce((a, r) => a + r.score, 0) / N_ACORN),
    fellPct: share('fell'),
    brambledPct: share('brambled'),
    stormedPct: share('stormed'),
    cappedPct: share('cap'),
    firstRestPct: pct(rs.filter((r) => r.rest).length, N_ACORN),
    meanAcorns: (rs.reduce((a, r) => a + r.acorns, 0) / N_ACORN).toFixed(1),
    medianSec: Math.round(rs.map((r) => r.secs).sort((a, b) => a - b)[Math.floor(N_ACORN / 2)]),
  }
}

export function measureAcornHop() {
  return { runs: N_ACORN, centre: run(towardCentre), collector: run(collector), careful: run(careful) }
}
