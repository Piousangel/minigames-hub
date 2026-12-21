/**
 * 꽃담 정원 slice-1(#281) — 화면이 쓰는 순수 함수. DOM·시계·Math.random 없음.
 *  - 12판(#372): 판은 생성기(R3_OPTS)에서, 최소 턴은 미리 계산해 싣는다(렌더 중 동기 솔버 금지).
 *  - 입력 판정(스펙 13장 G3-3 '입력 경계 확정'): 한 번 누름 = 한 동작.
 *  - 실패 숫자: 목표까지 더 필요한 울타리 = 말랑이 영역 최소 절단(뛰기 제약 무시).
 *  - 결과 한 줄: `Fence Garden #1 — 3 turns (fewest: 3)` (별·이모지 없음, 스펙 13장).
 */
import { cellSides, edgeCount, edgeCells, hopGoal, regions, type Cell, type EdgeId, type HopPuzzle, type HopState } from './engine'
import { FENCE_SET_SEEDS, R3_OPTS, generateHop } from './generator'

// ---------------------------------------------------------------------------
// 12판 세트(#372, R3 + 상자 봇 0) — FENCE_SET_SEEDS 순서. min은 solveHop 결과를 미리 적은 값(렌더 중 솔버 금지).
// gardenSet.test가 12판 모두 솔버 값과 같고 그 턴 수로 실제로 풀림을 지킨다.
// ---------------------------------------------------------------------------

export type GardenDef = { no: number; seed: number; min: number }

const SET_MINS = [3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4] as const

export const GARDEN_SET: readonly GardenDef[] = FENCE_SET_SEEDS.map((seed, i) => ({ no: i + 1, seed, min: SET_MINS[i] }))

/** 1번 판 = GARDEN_SET[0](시드 6211). */
export const GARDEN_ONE = GARDEN_SET[0]

/** i번째(0부터) 판 = gradeHop(generateHop(seed, R3_OPTS)).puzzle과 같은 판(턴 한도 = 최소 + 2). 생성기는 솔버를 돌리지 않아 빠르다. */
export function gardenPuzzleAt(i: number): HopPuzzle {
  const g = GARDEN_SET[i]
  const p = generateHop(g.seed, R3_OPTS)
  return { ...p, turns: g.min + 2, min: g.min }
}

/** 1번 판(#284 호환). */
export function gardenPuzzle(): HopPuzzle {
  return gardenPuzzleAt(0)
}

// ---------------------------------------------------------------------------
// 입력 판정 — 화면 px(CSS px) 기준. 변 번호는 cellSides 순서(위0·오른1·아래2·왼3).
// ---------------------------------------------------------------------------

export type Side = 0 | 1 | 2 | 3

/** 이 거리 미만으로 움직이면 탭(뛰기), 울타리 단계에서는 '처음 누른 점으로 돌아옴'(취소). */
export const TAP_PX = 12
/** 울타리 단계에서 이 거리부터 끈 방향을 본다. */
export const DRAG_PX = 24
/** 주축에서 이 각도 안이어야 방향으로 친다(대각선은 미리보기 없음). */
export const AXIS_DEG = 30

const TAN_AXIS = Math.tan((AXIS_DEG * Math.PI) / 180)

/** 누른 점에서 (dx, dy)만큼 끌었을 때의 변. 화면 아래가 +y. 24px 미만이거나 대각선이면 null. */
export function dragSide(dx: number, dy: number): Side | null {
  if (Math.hypot(dx, dy) < DRAG_PX) return null
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  if (ax >= ay) {
    if (ay > ax * TAN_AXIS) return null
    return dx > 0 ? 1 : 3
  }
  if (ax > ay * TAN_AXIS) return null
  return dy > 0 ? 2 : 0
}

/** ① 뛰기 단계 누름. 한 번이라도 TAP_PX 이상 움직이면 그 누름은 취소(돌아와 떼도). */
export type HopPress = { cancelled: boolean }

export function hopPressStart(): HopPress {
  return { cancelled: false }
}

export function hopPressMove(st: HopPress, dx: number, dy: number): HopPress {
  return st.cancelled || Math.hypot(dx, dy) < TAP_PX ? st : { cancelled: true }
}

export function hopPressRelease(st: HopPress, dx: number, dy: number): 'tap' | 'cancel' {
  return hopPressMove(st, dx, dy).cancelled ? 'cancel' : 'tap'
}

/**
 * ② 울타리 단계 누름. dot = 열린 변 점을 눌렀으면 그 변(같은 미리보기), 아니면 null.
 * moved = 한 번이라도 TAP_PX 밖으로 나갔는지. side = 지금 미리보기(떼면 확정할 변).
 */
export type FencePress = { dot: Side | null; moved: boolean; side: Side | null }

export function fencePressStart(dot: Side | null): FencePress {
  return { dot, moved: false, side: dot }
}

/**
 * 누른 점에서 (dx, dy). ≥ DRAG_PX면 끈 방향(대각선이면 미리보기 없음), < TAP_PX면 처음 그대로(움직인 적 있으면 취소),
 * 그 사이(12~24px)는 앞 판정을 유지한다. 판 밖 좌표여도 방향만 본다(판 밖 취소는 G3-3에서 폐기).
 */
export function fencePressMove(st: FencePress, dx: number, dy: number): FencePress {
  const d = Math.hypot(dx, dy)
  const moved = st.moved || d >= TAP_PX
  if (d >= DRAG_PX) return { dot: st.dot, moved, side: dragSide(dx, dy) }
  if (d < TAP_PX) return { dot: st.dot, moved, side: moved ? null : st.dot }
  return { dot: st.dot, moved, side: st.side }
}

// ---------------------------------------------------------------------------
// 실패 숫자 — 최소 절단
// ---------------------------------------------------------------------------

/**
 * 뛰기 제약을 무시하면 말랑이는 지금 영역 안 어디로든 갈 수 있다 → 꽃 영역(꽃이 없으면 말랑이 칸)이 잡초 없이
 * 한 영역이면 목표에 닿을 수 있다. 꽃은 늘 말랑이의 처음 영역 안에서 고른다(cutEdges가 먼저 확인).
 */
function anchor(p: HopPuzzle, s: HopState): Cell {
  return p.flowers.length ? p.flowers[0] : s.pos
}
function regionOk(p: HopPuzzle, s: HopState, fences: ReadonlySet<EdgeId>): boolean {
  return hopGoal(p, { pos: anchor(p, s), fences })
}

/** 열린 안쪽 변 목록(울타리 없는 변). */
function openEdges(n: number, fences: ReadonlySet<EdgeId>): EdgeId[] {
  const out: EdgeId[] = []
  for (let e = 0; e < edgeCount(n); e++) if (!fences.has(e)) out.push(e)
  return out
}

/**
 * 꽃(출발 쪽, 꽃이 없으면 말랑이 칸)과 잡초(도착 쪽) 사이 최소 절단(열린 변 용량 1, 최대 흐름). 절단으로 생긴 말랑이 영역이
 * 목표를 만족하면 그 변들, 아니면(출발 쪽이 둘로 갈라짐 등) 변 4개까지 전수로 찾는다. 불가능하면 null.
 */
export function cutEdges(p: HopPuzzle, s: HopState): EdgeId[] | null {
  return cutReport(p, s).cut
}

/**
 * cutEdges가 null인 이유(카드 621) — 판정·탐색은 cutEdges와 같고 이유만 더한다.
 *  - 'severed': 꽃이 이미 말랑이 영역 밖(울타리는 치울 수 없다) → '꽃 잘림'이 사실.
 *  - 'overCap': 꽃은 말랑이 영역 안인데 울타리 4개(bruteCut 상한)로는 잡초를 못 끊음 → 꽃 잘림이 아니라 '가시가 아직 닿음'.
 *  - 'blocked': 꽃 칸이 잡초이거나 끊을 수 없음(생성기 판에서는 나오지 않음) → 옛 문구 그대로.
 */
export type CutReason = 'severed' | 'overCap' | 'blocked'
export type CutReport = { cut: EdgeId[]; reason: null } | { cut: null; reason: CutReason }

/** bruteCut 상한 — 이 수보다 많이 필요하면 'overCap'. */
export const CUT_CAP = 4

export function cutReport(p: HopPuzzle, s: HopState): CutReport {
  const n = p.n
  const N = n * n
  const reg0 = regions(n, s.fences)
  // 울타리는 치울 수 없다: 꽃이 이미 말랑이 영역 밖이면 불가능
  if (p.flowers.some((f) => reg0[f] !== reg0[s.pos])) return { cut: null, reason: 'severed' }
  if (regionOk(p, s, s.fences)) return { cut: [], reason: null }
  const open = openEdges(n, s.fences)
  // 잔여 용량: 칸 쌍(무방향 변 = 양방향 호 각 1) + 가상 출발(N)·도착(N+1)
  const SRC = N
  const SNK = N + 1
  const V = N + 2
  const cap = new Map<number, number>()
  const adj: number[][] = Array.from({ length: V }, () => [])
  const key = (a: number, b: number) => a * V + b
  const addArc = (a: number, b: number, c: number) => {
    if (!cap.has(key(a, b))) {
      adj[a].push(b)
      adj[b].push(a)
      if (!cap.has(key(b, a))) cap.set(key(b, a), 0)
    }
    cap.set(key(a, b), (cap.get(key(a, b)) ?? 0) + c)
  }
  const BIG = 1000
  for (const e of open) {
    const [a, b] = edgeCells(n, e)
    addArc(a, b, 1)
    addArc(b, a, 1)
  }
  const weeds = new Set(p.weeds)
  for (const c of p.flowers.length ? p.flowers : [s.pos]) {
    if (weeds.has(c)) return { cut: null, reason: 'blocked' }
    addArc(SRC, c, BIG)
  }
  for (const w of p.weeds) addArc(w, SNK, BIG)
  let flow = 0
  for (;;) {
    const prev = new Int32Array(V).fill(-1)
    prev[SRC] = SRC
    const q = [SRC]
    while (q.length && prev[SNK] === -1) {
      const u = q.shift()!
      for (const v of adj[u]) if (prev[v] === -1 && (cap.get(key(u, v)) ?? 0) > 0) {
        prev[v] = u
        q.push(v)
      }
    }
    if (prev[SNK] === -1) break
    for (let v = SNK; v !== SRC; v = prev[v]) {
      const u = prev[v]
      cap.set(key(u, v), cap.get(key(u, v))! - 1)
      cap.set(key(v, u), cap.get(key(v, u))! + 1)
    }
    flow++
    if (flow >= BIG) return { cut: null, reason: 'blocked' } // 출발 쪽과 잡초가 붙어 있음(끊을 수 없음)
  }
  // 출발 쪽 = 잔여 그래프에서 SRC가 닿는 칸
  const side = new Uint8Array(V)
  side[SRC] = 1
  const q = [SRC]
  while (q.length) {
    const u = q.shift()!
    for (const v of adj[u]) if (!side[v] && (cap.get(key(u, v)) ?? 0) > 0) {
      side[v] = 1
      q.push(v)
    }
  }
  const cut = open.filter((e) => {
    const [a, b] = edgeCells(n, e)
    return side[a] !== side[b]
  })
  if (regionOk(p, s, new Set([...s.fences, ...cut]))) return { cut, reason: null }
  const brute = bruteCut(p, s, open, CUT_CAP)
  return brute ? { cut: brute, reason: null } : { cut: null, reason: 'overCap' }
}

function bruteCut(p: HopPuzzle, s: HopState, open: EdgeId[], cap: number): EdgeId[] | null {
  const chosen: EdgeId[] = []
  const rec = (start: number, k: number): boolean => {
    if (chosen.length === k) return regionOk(p, s, new Set([...s.fences, ...chosen]))
    for (let i = start; i < open.length; i++) {
      chosen.push(open[i])
      if (rec(i + 1, k)) return true
      chosen.pop()
    }
    return false
  }
  for (let k = 1; k <= cap; k++) {
    chosen.length = 0
    if (rec(0, k)) return [...chosen]
  }
  return null
}

/** 목표까지 더 필요한 울타리 수(뛰기 제약 무시 — 말랑이는 지금 영역 안 어디로든 간다고 본다). 목표면 0, 불가능(꽃이 이미 떨어짐 등)이면 null. */
export function fencesNeeded(p: HopPuzzle, s: HopState): number | null {
  const cut = cutEdges(p, s)
  return cut === null ? null : cut.length
}

/** 말랑이 영역에 남은 잡초마다 말랑이까지 최단 길(잡초 칸 → … → 말랑이 칸). 잡초 번호 순. */
export function leakPaths(p: HopPuzzle, s: HopState): Cell[][] {
  const n = p.n
  const reg = regions(n, s.fences)
  const mine = reg[s.pos]
  // 말랑이에서 너비 우선 — prev를 따라가면 잡초 → 말랑이 길
  const prev = new Int32Array(n * n).fill(-1)
  prev[s.pos] = s.pos
  const q = [s.pos]
  while (q.length) {
    const u = q.shift()!
    const nb = cellSides(n, u)
    const to = [u - n, u + 1, u + n, u - 1]
    for (let k = 0; k < 4; k++) {
      const e = nb[k]
      if (e === null || s.fences.has(e) || prev[to[k]] !== -1) continue
      prev[to[k]] = u
      q.push(to[k])
    }
  }
  const out: Cell[][] = []
  for (const w of [...p.weeds].sort((a, b) => a - b)) {
    if (reg[w] !== mine) continue
    const path: Cell[] = [w]
    for (let c = w; c !== s.pos; c = prev[c]) path.push(prev[c])
    out.push(path)
  }
  return out
}

// ---------------------------------------------------------------------------
// 실패 시트 문구(카드 621) — 화면(FenceGarden)에서 옮김. 이유별로 사실만 말한다.
// ---------------------------------------------------------------------------

export type FailCopy = { title: string; body: string }

/** 실패 시트 제목·본문. stuck = 둘 곳 없음(legalMoves 0), leakCount = leakPaths 수(빨간 길). */
export function failCopy(r: CutReport, stuck: boolean, leakCount: number): FailCopy {
  const reach = leakCount > 1 ? 'the burrs still reach' : 'a burr still reaches'
  if (r.cut === null && r.reason === 'overCap') {
    return {
      title: stuck ? 'Mallang is boxed in' : leakCount > 1 ? 'Burrs still reach Mallang' : 'A burr still reaches Mallang',
      body: `Your flowers are safe, but ${reach} Mallang along the red path — closing it off would take more than ${CUT_CAP} fences. Undo or try again.`,
    }
  }
  const cut = r.cut
  const title = cut === null ? (stuck ? 'Mallang is boxed in' : 'A flower got cut off') : cut.length === 1 ? 'One fence short' : `${cut.length} fences short`
  const body =
    cut && cut.length > 0
      ? `The red dash${cut.length > 1 ? 'es' : ''} would have closed it — ${reach} Mallang along the red path.`
      : 'A flower is fenced away from Mallang — undo or try again.'
  return { title, body }
}

// ---------------------------------------------------------------------------
// 결과
// ---------------------------------------------------------------------------

/** 결과 공유 한 줄. 별·%·메달·이모지 없음(스펙 13장 — 공유 차별 요소는 polish 전 결정). */
export function resultLine(no: number, turns: number, fewest: number): string {
  return `Fence Garden #${no} — ${turns} ${turns === 1 ? 'turn' : 'turns'} (fewest: ${fewest})`
}
