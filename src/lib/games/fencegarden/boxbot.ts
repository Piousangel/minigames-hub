/**
 * 꽃담 정원 — 일반화 상자 봇(#371, D-1202-11). 퇴화 전략 '꽃만 작게 감싸기'를 판 생성 단계에서 거른다.
 *  - S = 모든 꽃을 잇는 최소 칸 수(격자 위 스타이너 트리의 칸 수, 잡초·울타리는 보지 않음). 꽃 1송이면 1.
 *  - 상자 봇 = 목표 상태 중 '정원(말랑이 영역) 넓이 ≤ S + 1'인 것만 목표로 인정하는 너비 우선 솔버.
 *    꽃 1송이면 '≤2칸 상자'와 같다. 턴 한도 안에 해를 찾으면 그 판은 관문 탈락.
 *  - 수는 규칙 엔진의 legalMoves·applyMove만 쓴다(엔진 규칙 그대로). 상자가 아닌 목표에 닿은 상태는 거기서 판이 끝나므로 더 펼치지 않는다.
 *  - 가지치기(정확성 보존): 넓이 ≤ S+1이고 꽃을 모두 담고 잡초가 없는 연결 칸 집합 R마다 '아직 안 막힌 R 경계 안쪽 변 수'가
 *    남은 턴보다 많으면 그 R은 불가능하다(울타리는 한 턴에 1개, 지워지지 않음). 모든 R이 불가능하면 그 상태를 버린다.
 * DOM·시계·Math.random 없음.
 */
import { applyMove, cellSides, edgeCells, edgeCount, hopGoal, initialState, legalMoves, regions, type Cell, type HopMove, type HopPuzzle, type HopState } from './engine'

const neighbors = (n: number, c: Cell): Cell[] => {
  const r = Math.floor(c / n)
  const col = c % n
  const out: Cell[] = []
  if (r > 0) out.push(c - n)
  if (col < n - 1) out.push(c + 1)
  if (r < n - 1) out.push(c + n)
  if (col > 0) out.push(c - 1)
  return out
}

const manhattan = (n: number, a: Cell, b: Cell) => Math.abs(Math.floor(a / n) - Math.floor(b / n)) + Math.abs((a % n) - (b % n))

/** 모든 꽃을 잇는 최소 연결 칸 수(드레퓌스-바그너, 칸 가중치). 꽃 0송이면 0. */
export function flowerSpan(p: Pick<HopPuzzle, 'n' | 'flowers'>): number {
  const { n, flowers } = p
  const k = flowers.length
  if (k === 0) return 0
  const N = n * n
  const full = (1 << k) - 1
  // dp[mask][v] = mask의 꽃과 칸 v를 모두 담는 연결 칸 집합의 최소 칸 수
  const dp: number[][] = Array.from({ length: full + 1 }, () => new Array<number>(N).fill(Infinity))
  for (let i = 0; i < k; i++) for (let v = 0; v < N; v++) dp[1 << i][v] = manhattan(n, flowers[i], v) + 1
  for (let mask = 1; mask <= full; mask++) {
    if ((mask & (mask - 1)) === 0) continue
    const row = dp[mask]
    for (let sub = (mask - 1) & mask; sub > 0; sub = (sub - 1) & mask) {
      const a = dp[sub]
      const b = dp[mask ^ sub]
      for (let v = 0; v < N; v++) if (a[v] + b[v] - 1 < row[v]) row[v] = a[v] + b[v] - 1
    }
    // 칸 하나씩 이어 붙이기(모든 칸 가중치 1 → 너비 우선과 같은 완화를 N번)
    for (let changed = true; changed; ) {
      changed = false
      for (let v = 0; v < N; v++)
        for (const u of neighbors(n, v))
          if (row[v] + 1 < row[u]) {
            row[u] = row[v] + 1
            changed = true
          }
    }
  }
  return Math.min(...dp[full])
}

/** 상자 봇이 인정하는 정원 넓이 상한 = S + 1. */
export function boxLimit(p: Pick<HopPuzzle, 'n' | 'flowers'>): number {
  return flowerSpan(p) + 1
}

/** 말랑이 영역(정원)의 칸 수. */
export function gardenArea(p: Pick<HopPuzzle, 'n'>, s: HopState): number {
  const reg = regions(p.n, s.fences)
  const mine = reg[s.pos]
  let a = 0
  for (let i = 0; i < reg.length; i++) if (reg[i] === mine) a++
  return a
}

/** 상자 목표: 규칙 목표(hopGoal) + 정원 넓이 ≤ S + 1. */
export function isBoxGoal(p: HopPuzzle, s: HopState, limit = boxLimit(p)): boolean {
  return hopGoal(p, s) && gardenArea(p, s) <= limit
}

// --- 울타리 비트 집합(30비트 단어 배열) ---------------------------------------
const W = 30
const words = (n: number) => Math.ceil(edgeCount(n) / W)

/** 꽃을 모두 담고 잡초가 없는, 넓이 ≤ limit인 연결 칸 집합마다 '경계 안쪽 변' 비트 집합. 가지치기용. */
export function boxCandidates(p: HopPuzzle, limit = boxLimit(p)): Int32Array[] {
  const { n, flowers } = p
  if (!flowers.length) return []
  const weeds = new Set(p.weeds)
  if (flowers.some((f) => weeds.has(f))) return []
  const seen = new Set<number>()
  const out: Int32Array[] = []
  const nw = words(n)
  const grow = (set: Cell[]) => {
    const key = set.reduce((acc, c) => acc + 2 ** c, 0)
    if (seen.has(key)) return
    seen.add(key)
    const inSet = new Set(set)
    // 남은 꽃까지 최소 거리 합으로 넓이 상한을 넘으면 그만(꽃 사이 거리는 공유될 수 있어 최댓값만 쓴다 — 보수적)
    let need = 0
    for (const f of flowers) {
      if (inSet.has(f)) continue
      let d = Infinity
      for (const c of set) d = Math.min(d, manhattan(n, c, f))
      need = Math.max(need, d)
    }
    if (set.length + need > limit) return
    if (need === 0) {
      const mask = new Int32Array(nw)
      for (const c of set) {
        for (const e of cellSides(n, c)) {
          if (e === null) continue
          const [a, b] = edgeCells(n, e)
          if (inSet.has(a) !== inSet.has(b)) mask[(e / W) | 0] |= 1 << e % W
        }
      }
      out.push(mask)
    }
    if (set.length >= limit) return
    for (const c of set) for (const u of neighbors(n, c)) if (!inSet.has(u) && !weeds.has(u)) grow([...set, u])
  }
  grow([flowers[0]])
  return out
}

const popcount = (x: number) => {
  x -= (x >>> 1) & 0x55555555
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333)
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
}

export type BoxResult = { line: HopMove[] | null; turns: number | null; states: number }

/**
 * 상자 봇: maxTurns 안에 '정원 ≤ S+1' 목표에 닿는 가장 짧은 수순. 없으면 line·turns null.
 * 관문은 maxTurns = 최소 턴 + 2(판의 턴 한도)로 부른다. limit은 측정·테스트용(기본 S + 1, 회의의 '≤2칸 상자'는 2).
 */
export function solveBox(p: HopPuzzle, maxTurns: number, limit = boxLimit(p)): BoxResult {
  const start = initialState(p)
  if (isBoxGoal(p, start, limit)) return { line: [], turns: 0, states: 1 }
  if (hopGoal(p, start)) return { line: null, turns: null, states: 1 }
  const cands = boxCandidates(p, limit)
  if (!cands.length) return { line: null, turns: null, states: 1 }
  const nw = words(p.n)
  const bits = (fs: Iterable<number>) => {
    const m = new Int32Array(nw)
    for (const e of fs) m[(e / W) | 0] |= 1 << e % W
    return m
  }
  /** 가장 가까운 상자까지 더 놓아야 할 울타리 수의 하한. */
  const need = (m: Int32Array) => {
    let best = Infinity
    for (const c of cands) {
      let k = 0
      for (let i = 0; i < nw; i++) k += popcount(c[i] & ~m[i])
      if (k < best) best = k
    }
    return best
  }
  type Node = { s: HopState; m: Int32Array; line: HopMove[] }
  // 키 = 위치·울타리 비트를 한 수(5×5: 40비트 + 위치 < 2^53). 더 큰 판은 문자열.
  const E = edgeCount(p.n)
  const numeric = E + Math.ceil(Math.log2(p.n * p.n)) <= 53
  const keyOf = (pos: number, m: Int32Array): number | string => {
    if (!numeric) return `${pos}|${m.join(',')}`
    let k = pos * 2 ** E
    for (let i = 0; i < nw; i++) k += (m[i] >>> 0) * 2 ** (W * i)
    return k
  }
  const m0 = bits(start.fences)
  if (need(m0) > maxTurns) return { line: null, turns: null, states: 1 }
  let layer: Node[] = [{ s: start, m: m0, line: [] }]
  const seen = new Set<number | string>([keyOf(start.pos, m0)])
  let states = 1
  for (let t = 1; t <= maxTurns; t++) {
    const left = maxTurns - t
    const next: Node[] = []
    for (const node of layer) {
      for (const mv of legalMoves(p, node.s)) {
        const s2 = applyMove(node.s, mv)
        if (hopGoal(p, s2)) {
          if (gardenArea(p, s2) <= limit) return { line: [...node.line, mv], turns: t, states }
          continue // 상자가 아닌 목표 — 판이 여기서 끝난다
        }
        const m2 = Int32Array.from(node.m)
        m2[(mv.fence / W) | 0] |= 1 << mv.fence % W
        const k = keyOf(s2.pos, m2)
        if (seen.has(k)) continue
        seen.add(k)
        if (need(m2) > left) continue
        states++
        next.push({ s: s2, m: m2, line: [...node.line, mv] })
      }
    }
    layer = next
    if (!layer.length) break
  }
  return { line: null, turns: null, states }
}
