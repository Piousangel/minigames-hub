/**
 * 노을 새총 시제품 측정(G2 지표 v2의 축소판, 명세 12장 ⑥). 전부 결정적 — 난수는 mulberry32(시드).
 * go/no-go 판정표(PR 본문)의 숫자는 measure.test.ts가 이 함수로 낸다.
 */
import { mulberry32 } from '@/lib/games/plop/engine'
import { allShots, fire, initialBodies, newGame, simulate, type Board, type Game, type Shot } from './engine'

export interface OneShotStats {
  /** 유효 샷 분모 2,093 중 몸을 맞힌 샷 */
  hits: number
  /** 1발에 핀 샷 */
  blooms: number
  /** 화분 밖 정원 띠에 떨어진 샷(아깝게 빗나감) */
  wilts: number
  /** 맞힌 샷 중 핀 비율(G1-2 재채점 [상] 2 '맞힌 샷 지표') */
  bloomPerHit: number
  /** 해바라기를 직접 맞혀 핀 비율(저격 비율) */
  snipeShare: number
  /** σ 떨림에서 가장 좋은 조준점의 1발 성공 확률과 그 조준점 */
  pStar: number
  best: Shot | null
}

function phi(z: number): number {
  // Abramowitz–Stegun 7.1.26 (측정용, 게임 판정에는 안 씀)
  const t = 1 / (1 + 0.3275911 * Math.abs(z / Math.SQRT2))
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2)
  return z >= 0 ? (1 + y) / 2 : (1 - y) / 2
}

const sk = (a: number, p: number) => a * 32 + p

/** 1발 전수(2,093샷). sigmaPx = 엄지 떨림(명세 6px). */
export function oneShotStats(board: Board, sigmaPx = 6): OneShotStats {
  const b0 = initialBodies(board)
  const ok = new Set<number>()
  let hits = 0
  let wilts = 0
  let snipes = 0
  for (const s of allShots()) {
    const r = simulate(board, b0, s)
    if (r.hit?.type === 'body') hits++
    if (r.verdict === 'bloom') {
      ok.add(sk(s.a, s.p))
      if (r.hit?.type === 'body' && r.hit.kind === 'sun') snipes++
    }
    if (r.verdict === 'wilt') wilts++
  }
  let pStar = 0
  let best: Shot | null = null
  for (const s of allShots()) {
    const L = s.p * 10
    const sa = (Math.atan(sigmaPx / L) * 180) / Math.PI
    const sp = sigmaPx / 10
    let pr = 0
    for (let da = -8; da <= 8; da++)
      for (let dp = -2; dp <= 2; dp++) {
        if (!ok.has(sk(s.a + da, s.p + dp))) continue
        pr += (phi((da + 0.5) / sa) - phi((da - 0.5) / sa)) * (phi((dp + 0.5) / sp) - phi((dp - 0.5) / sp))
      }
    if (pr > pStar) {
      pStar = pr
      best = s
    }
  }
  return { hits, blooms: ok.size, wilts, bloomPerHit: hits ? ok.size / hits : 0, snipeShare: ok.size ? snipes / ok.size : 0, pStar, best }
}

/** 무작위 봇: 유효 샷 균등, 상태 이어서 3발. 클리어 비율. */
export function randomBot(board: Board, runs = 3000, seed = 1): number {
  const rnd = mulberry32(seed)
  const shots = allShots()
  let win = 0
  for (let i = 0; i < runs; i++) {
    let g = newGame(board)
    while (g.status === 'aim') g = fire(g, shots[Math.floor(rnd() * shots.length)])
    if (g.status === 'bloom') win++
  }
  return win / runs
}

function gauss(rnd: () => number): number {
  const u = Math.max(1e-9, rnd())
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd())
}

export interface HumanRun {
  clear: boolean
  shots: number
  /** 추정 시간(초): 조준 생각 + 비행·정착 연출 */
  seconds: number
  /** 실패했는데 해바라기가 화분 1칸 옆에 떨어졌거나(아깝다) 몸을 맞혔다 */
  nearMiss: boolean
}

/**
 * 사람형 봇: 이전 발 결과를 보고 조준을 고친다(명세 '실패 궤적이 정보가 되는' 루프).
 * 첫 발은 '탑을 겨냥한' 샷(몸을 맞히는 샷 중 무작위 — 사람이 탑을 보고 쏘는 것), 다음 발은 지금 상태에서
 * 1발에 피우는 샷이 있으면 그중 하나를 노리되 엄지 떨림 σ(각 atan(6/L)·세기 0.6)를 얹는다. 피울 샷이 없으면 다시 탑 겨냥.
 * 첫 판 몇 번을 '배우는' 사람을 흉내 내려고 tries(같은 판 재도전 횟수)마다 첫 발 정보량을 늘린다(재도전 k번째 = 이전 실패 궤적 k개 기억).
 */
const poolCache = new WeakMap<Board, Map<string, { hitting: Shot[]; winning: Shot[] }>>()
function pools(board: Board, bodies: Game['bodies']): { hitting: Shot[]; winning: Shot[] } {
  let m = poolCache.get(board)
  if (!m) poolCache.set(board, (m = new Map()))
  const k = JSON.stringify(bodies)
  let v = m.get(k)
  if (!v) {
    v = { hitting: [], winning: [] }
    for (const s of allShots()) {
      const r = simulate(board, bodies, s)
      if (r.hit?.type === 'body') v.hitting.push(s)
      if (r.verdict === 'bloom') v.winning.push(s)
    }
    m.set(k, v)
  }
  return v
}

export function humanBot(board: Board, seed: number, sigmaPx = 6): HumanRun {
  const rnd = mulberry32(seed)
  const shots = allShots()
  let g = newGame(board)
  let nearMiss = false
  let seconds = 0
  let informed = false
  while (g.status === 'aim') {
    const { hitting, winning } = pools(board, g.bodies)
    const pool = informed && winning.length ? winning : hitting.length ? hitting : shots
    const aim = pool[Math.floor(rnd() * pool.length)]
    const L = aim.p * 10
    const a = Math.max(10, Math.min(170, Math.round(aim.a + gauss(rnd) * ((Math.atan(sigmaPx / L) * 180) / Math.PI))))
    const p = Math.max(3, Math.min(15, Math.round(aim.p + gauss(rnd) * (sigmaPx / 10))))
    g = fire(g, { a, p })
    seconds += 5 + 2 // 조준 5초 + 비행·무너짐 연출 2초(0.3초 보간 × 단계 + 비행)
    informed = true
    const last = g.shots[g.shots.length - 1]
    if (last.hit?.type === 'body') nearMiss = true
  }
  if (g.status === 'bloom') nearMiss = false
  return { clear: g.status === 'bloom', shots: g.shots.length, seconds, nearMiss }
}

export interface HumanSummary {
  clearRate: number
  /** 판당 평균 시간(초) — 클리어까지 재도전 포함(최대 5번 시도) */
  secondsPerBoard: number
  /** 실패한 시도 중 '맞혔지만 못 피움' 비율 = 재시도 의향 대리 지표 */
  nearMissShare: number
  /** 5번 안에 클리어한 비율 */
  clearWithin5: number
  meanAttempts: number
}

export function humanSummary(board: Board, people = 100, seed = 7): HumanSummary {
  let attempts = 0
  let fails = 0
  let near = 0
  let total = 0
  let within5 = 0
  let firstClear = 0
  for (let i = 0; i < people; i++) {
    let done = false
    for (let k = 0; k < 5 && !done; k++) {
      const r = humanBot(board, seed * 100003 + i * 31 + k)
      attempts++
      total += r.seconds + 2 // 다시 하기 2초
      if (r.clear) {
        done = true
        if (k === 0) firstClear++
      } else {
        fails++
        if (r.nearMiss) near++
      }
    }
    if (done) within5++
  }
  return {
    clearRate: firstClear / people,
    secondsPerBoard: total / people,
    nearMissShare: fails ? near / fails : 0,
    clearWithin5: within5 / people,
    meanAttempts: attempts / people,
  }
}
