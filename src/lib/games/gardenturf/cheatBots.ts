/**
 * Garden Turf 꼼수 봇 3종(#423 퇴화 관문) — 사람이 '생각 없이 이기는 법'으로 시도할 만한 단순 전략.
 * 테스트·시뮬 전용(화면에서 쓰지 않는다). 순수 함수, 난수는 인자로 받은 rng만(동점 가르기).
 *  - mirror(따라두기·대칭): 판을 좌우 또는 상하로 접었을 때 두 편이 똑같아지는 수. 시작 판이 대칭이라 후공이면 상대 수를 그대로 베낀다.
 *  - flowerGreedy(꽃 탐욕): 한 수 앞만 보고 '내 말이 더 가까운 꽃' 수를 최대로(넓이는 안 본다).
 *  - edgeWall(가장자리 벽): 판 테두리에 붙은 곧은 울타리 줄을 가장 길게 잇는 수 — 테두리에서 벽을 곧게 뻗어 판을 가르려 한다.
 * 동점은 '내 말이 더 가까운 꽃' 수로 가른다(엉터리 허수아비가 아니게 — 셋 다 무작위 수를 50% 넘게 이긴다, ai.gate.test).
 */
import { PIECE_OWNER, applyFast, isFlower, legalMoves, result, step, type Cell, type EdgeId, type Player, type Side, type TurfMove, type TurfState } from './engine'
import type { Rng } from './ai'

export type Bot = (s: TurfState, rng: Rng) => TurfMove

function argmax(moves: TurfMove[], score: (m: TurfMove) => number, rng: Rng): TurfMove {
  let best = -Infinity
  let bestMoves: TurfMove[] = []
  for (const m of moves) {
    const v = score(m)
    if (v > best) {
      best = v
      bestMoves = [m]
    } else if (v === best) bestMoves.push(m)
  }
  return bestMoves[Math.floor(rng() * bestMoves.length)]
}

// ── 따라두기 ────────────────────────────────────────────────

export type Axis = 'lr' | 'ud'

function mirrorCell(n: number, c: Cell, axis: Axis): Cell {
  const r = Math.floor(c / n)
  const col = c % n
  return axis === 'lr' ? r * n + (n - 1 - col) : (n - 1 - r) * n + col
}

function mirrorEdge(n: number, e: EdgeId, axis: Axis): EdgeId {
  const hCount = n * (n - 1)
  if (e < hCount) {
    const r = Math.floor(e / n)
    const c = e % n
    return axis === 'lr' ? r * n + (n - 1 - c) : (n - 2 - r) * n + c
  }
  const k = e - hCount
  const r = Math.floor(k / (n - 1))
  const c = k % (n - 1)
  return axis === 'lr' ? hCount + r * (n - 1) + (n - 2 - c) : hCount + (n - 1 - r) * (n - 1) + c
}

/** 접었을 때 어긋난 정도: 울타리 유무가 다른 쌍 수 + 상대 말 자리에 내 말이 없는 수. 0 = 완전 대칭. */
export function asymmetry(s: TurfState, axis: Axis, me: Player): number {
  let d = 0
  for (let e = 0; e < s.fences.length; e++) {
    const m = mirrorEdge(s.n, e, axis)
    if (m > e && (s.fences[e] === -1) !== (s.fences[m] === -1)) d++
  }
  const mine = new Set<Cell>()
  s.pieces.forEach((c, i) => PIECE_OWNER[i] === me && mine.add(c))
  s.pieces.forEach((c, i) => {
    if (PIECE_OWNER[i] !== me && !mine.has(mirrorCell(s.n, c, axis))) d++
  })
  return d
}

export const mirror: Bot = (s, rng) => {
  const me = s.turn
  return argmax(
    legalMoves(s),
    (m) => {
      const after = applyFast(s, m)
      return -10_000 * Math.min(asymmetry(after, 'lr', me), asymmetry(after, 'ud', me)) + flowerValue(after, me)
    },
    rng,
  )
}

// ── 꽃 탐욕 ────────────────────────────────────────────────

function dist(s: TurfState, who: Player): Int16Array {
  const cells = s.n * s.n
  const d = new Int16Array(cells).fill(999)
  const q: Cell[] = []
  s.pieces.forEach((c, i) => {
    if (PIECE_OWNER[i] === who) {
      d[c] = 0
      q.push(c)
    }
  })
  for (let h = 0; h < q.length; h++) {
    const c = q[h]
    for (let side = 0 as Side; side < 4; side = (side + 1) as Side) {
      const nb = step(s.n, s.fences, c, side)
      if (nb !== null && d[nb] > d[c] + 1) {
        d[nb] = d[c] + 1
        q.push(nb)
      }
    }
  }
  return d
}

/** 꽃만 센 판 값: 끝났으면 실제 꽃 차, 아니면 내 말이 더 가까운 꽃 − 상대가 더 가까운 꽃. */
function flowerValue(s: TurfState, me: Player): number {
  const r = result(s)
  if (r.over) return 100 * (r.score[me] - r.score[1 - me])
  const a = dist(s, me)
  const b = dist(s, (1 - me) as Player)
  let v = 0
  for (let c = 0; c < s.n * s.n; c++) {
    if (!isFlower(s.n, c)) continue
    if (a[c] < b[c]) v++
    else if (b[c] < a[c]) v--
  }
  return v
}

export const flowerGreedy: Bot = (s, rng) => {
  const me = s.turn
  return argmax(legalMoves(s), (m) => flowerValue(applyFast(s, m), me), rng)
}

// ── 가장자리 벽 ────────────────────────────────────────────

/** 울타리 e가 놓인 곧은 선(가로선·세로선)에서, e를 포함해 판 테두리에 붙은 연속 울타리 길이. 테두리에 안 닿으면 0. */
export function borderRun(n: number, fences: Int8Array, e: EdgeId): number {
  const hCount = n * (n - 1)
  // 같은 선 위 pos번째 울타리 id
  const at =
    e < hCount
      ? ((line: number) => (pos: number) => line * n + pos)(Math.floor(e / n))
      : ((line: number) => (pos: number) => hCount + pos * (n - 1) + line)((e - hCount) % (n - 1))
  const pos = e < hCount ? e % n : Math.floor((e - hCount) / (n - 1))
  let lo = pos
  let hi = pos
  while (lo > 0 && fences[at(lo - 1)] !== -1) lo--
  while (hi < n - 1 && fences[at(hi + 1)] !== -1) hi++
  return lo === 0 || hi === n - 1 ? hi - lo + 1 : 0
}

export const edgeWall: Bot = (s, rng) => {
  const me = s.turn
  return argmax(
    legalMoves(s),
    (m) => {
      const after = applyFast(s, m)
      return 10_000 * borderRun(s.n, after.fences, m.fence) + flowerValue(after, me)
    },
    rng,
  )
}

export const CHEAT_BOTS = { mirror, flowerGreedy, edgeWall } as const
export type CheatBotName = keyof typeof CHEAT_BOTS
