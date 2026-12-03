/**
 * Garden Turf(정원 땅따먹기) — 2인 영역 대전 순수 규칙 엔진. 스펙: docs/team/specs/2026-12-01-garden-turf.md
 * DOM·시계·Math.random 없음. 칸 = r*n + c. 판 테두리는 늘 막혀 있다.
 *
 * 울타리(edge) id — 이웃한 두 칸 사이의 안쪽 선만:
 *  - 가로 H(r,c): (r,c)와 (r+1,c) 사이 → id = r*n + c            (r ∈ [0,n-2])
 *  - 세로 V(r,c): (r,c)와 (r,c+1) 사이 → id = n*(n-1) + r*(n-1) + c (c ∈ [0,n-2])
 *
 * 한 턴 = 내 말 하나를 0~2칸 곧게(상하좌우 한 방향) 옮김(울타리·말 통과 불가) → 그 말이 선 칸의 네 변 중 빈 안쪽 변 하나에 울타리.
 * 종료 = 어느 영역에도 두 편의 말이 함께 있지 않을 때.
 * 점수(정원 고유 규칙, #331) = 내 말이 있는 영역 안 **꽃** 수. 동점이면 그 영역들의 넓이 합, 그것도 같으면 무승부.
 */

export type Player = 0 | 1
export type Cell = number
export type EdgeId = number
/** 위·오른·아래·왼 */
export type Side = 0 | 1 | 2 | 3

export const BOARD_N = 7
/** 말 i의 주인. 0·1 = 말랑이 편, 2·3 = 토리 편. */
export const PIECE_OWNER: readonly Player[] = [0, 0, 1, 1]
/** 시작 칸(7×7): 말랑이 (1,1)·(5,5), 토리 (1,5)·(5,1) — 대각 대칭. */
export const START_PIECES: readonly Cell[] = [1 * 7 + 1, 5 * 7 + 5, 1 * 7 + 5, 5 * 7 + 1]
/**
 * 꽃 칸 9개(7×7): 가운데 열 3(1·3·5행), 가운데 행 양끝 쪽 2((3,1)·(3,5)), 네 모서리 4. 좌우·상하 대칭이라 두 편 시작이 같은 조건.
 * 다른 크기 판(테스트용)에는 꽃이 없다 — 그때는 넓이로만 가른다.
 */
export const FLOWERS: ReadonlySet<Cell> = new Set([0, 6, 10, 22, 24, 26, 38, 42, 48])
export function isFlower(n: number, c: Cell): boolean {
  return n === BOARD_N && FLOWERS.has(c)
}
/** 한 번에 옮길 수 있는 최대 칸 수. */
export const MAX_STEP = 2

export type TurfState = {
  readonly n: number
  /** 말 위치(인덱스 = 말 번호, 주인은 PIECE_OWNER). */
  readonly pieces: readonly Cell[]
  /** 울타리: -1 없음, 0·1 = 세운 편. 길이 edgeCount(n). */
  readonly fences: Int8Array
  readonly turn: Player
  /** 지금까지 둔 수(패스 제외). */
  readonly ply: number
}

export type TurfMove = { piece: number; to: Cell; fence: EdgeId }

export function edgeCount(n: number): number {
  return 2 * n * (n - 1)
}
export function hEdge(n: number, r: number, c: number): EdgeId {
  return r * n + c
}
export function vEdge(n: number, r: number, c: number): EdgeId {
  return n * (n - 1) + r * (n - 1) + c
}

/** 울타리의 두 끝점(격자점, 칸 단위). 그리기용. */
export function edgeSegment(n: number, e: EdgeId): { x1: number; y1: number; x2: number; y2: number } {
  const hCount = n * (n - 1)
  if (e < hCount) {
    const r = Math.floor(e / n)
    const c = e % n
    return { x1: c, y1: r + 1, x2: c + 1, y2: r + 1 }
  }
  const k = e - hCount
  const r = Math.floor(k / (n - 1))
  const c = k % (n - 1)
  return { x1: c + 1, y1: r, x2: c + 1, y2: r + 1 }
}

/** 칸의 네 변(위·오른·아래·왼) 울타리 id. 판 테두리 쪽은 null. */
export function cellSides(n: number, cell: Cell): [EdgeId | null, EdgeId | null, EdgeId | null, EdgeId | null] {
  const r = Math.floor(cell / n)
  const c = cell % n
  return [r > 0 ? hEdge(n, r - 1, c) : null, c < n - 1 ? vEdge(n, r, c) : null, r < n - 1 ? hEdge(n, r, c) : null, c > 0 ? vEdge(n, r, c - 1) : null]
}

/** cell에서 side 쪽 이웃 칸. 테두리 밖이거나 울타리로 막히면 null. */
export function step(n: number, fences: Int8Array, cell: Cell, side: Side): Cell | null {
  const e = cellSides(n, cell)[side]
  if (e === null || fences[e] !== -1) return null
  return side === 0 ? cell - n : side === 1 ? cell + 1 : side === 2 ? cell + n : cell - 1
}

export function initialState(n = BOARD_N, pieces: readonly Cell[] = START_PIECES): TurfState {
  return { n, pieces: [...pieces], fences: new Int8Array(edgeCount(n)).fill(-1), turn: 0, ply: 0 }
}

/** 말이 갈 수 있는 칸(제자리 포함, 0~2칸 한 방향 직선). 울타리·다른 말이 있으면 그 앞에서 멈춘다. */
export function reachable(s: TurfState, piece: number): Cell[] {
  const from = s.pieces[piece]
  const out: Cell[] = [from]
  for (let side = 0 as Side; side < 4; side = (side + 1) as Side) {
    let cur = from
    for (let k = 0; k < MAX_STEP; k++) {
      const next = step(s.n, s.fences, cur, side)
      if (next === null || s.pieces.includes(next)) break
      out.push(next)
      cur = next
    }
  }
  return out
}

/** 칸의 열린 변(울타리를 세울 수 있는 쪽). */
export function openSides(s: TurfState, cell: Cell): Side[] {
  const out: Side[] = []
  cellSides(s.n, cell).forEach((e, k) => {
    if (e !== null && s.fences[e] === -1) out.push(k as Side)
  })
  return out
}

export function legalMoves(s: TurfState, who: Player = s.turn): TurfMove[] {
  const out: TurfMove[] = []
  for (let i = 0; i < s.pieces.length; i++) {
    if (PIECE_OWNER[i] !== who) continue
    for (const to of reachable(s, i)) {
      for (const e of cellSides(s.n, to)) if (e !== null && s.fences[e] === -1) out.push({ piece: i, to, fence: e })
    }
  }
  return out
}

export function isLegal(s: TurfState, m: TurfMove): boolean {
  if (PIECE_OWNER[m.piece] !== s.turn) return false
  if (!reachable(s, m.piece).includes(m.to)) return false
  return cellSides(s.n, m.to).includes(m.fence) && s.fences[m.fence] === -1
}

/**
 * 수를 두고 차례를 넘긴다. 다음 편이 둘 수 없고 게임이 안 끝났으면 다시 같은 편 차례(패스).
 * (스펙 2장: 섞인 영역의 말은 늘 둘 수 있어 실제로는 생기지 않는다 — 방어 처리.)
 */
export function applyMove(s: TurfState, m: TurfMove): TurfState {
  if (!isLegal(s, m)) throw new Error(`illegal move ${JSON.stringify(m)}`)
  const pieces = [...s.pieces]
  pieces[m.piece] = m.to
  const fences = s.fences.slice()
  fences[m.fence] = s.turn
  const next: TurfState = { n: s.n, pieces, fences, turn: (1 - s.turn) as Player, ply: s.ply + 1 }
  if (!isOver(next) && legalMoves(next).length === 0) return { ...next, turn: s.turn }
  return next
}

/** AI용: 합법성 검사 없이 빠르게 둔다(legalMoves에서 나온 수만 넣을 것). 패스 처리 없음. */
export function applyFast(s: TurfState, m: TurfMove): TurfState {
  const pieces = s.pieces.slice()
  pieces[m.piece] = m.to
  const fences = s.fences.slice()
  fences[m.fence] = s.turn
  return { n: s.n, pieces, fences, turn: (1 - s.turn) as Player, ply: s.ply + 1 }
}

/** 칸마다 영역 번호(flood fill). 울타리로 막히지 않은 상하좌우 이웃끼리 같은 영역. */
export function regions(n: number, fences: Int8Array): Int32Array {
  const out = new Int32Array(n * n).fill(-1)
  const stack: number[] = []
  let id = 0
  for (let s0 = 0; s0 < n * n; s0++) {
    if (out[s0] !== -1) continue
    out[s0] = id
    stack.push(s0)
    while (stack.length) {
      const cell = stack.pop()!
      for (let side = 0 as Side; side < 4; side = (side + 1) as Side) {
        const nb = step(n, fences, cell, side)
        if (nb !== null && out[nb] === -1) {
          out[nb] = id
          stack.push(nb)
        }
      }
    }
    id++
  }
  return out
}

/** 영역 주인: -1 = 말 없음, 0·1 = 한 편만, 2 = 섞임. */
export type RegionOwner = -1 | 0 | 1 | 2

export type Territory = {
  region: Int32Array
  owner: RegionOwner[]
  size: number[]
  /** 영역별 꽃 수. */
  flowers: number[]
}

export function territory(s: TurfState): Territory {
  const region = regions(s.n, s.fences)
  let count = 0
  for (const r of region) count = Math.max(count, r + 1)
  const owner: RegionOwner[] = Array(count).fill(-1)
  const size: number[] = Array(count).fill(0)
  const flowers: number[] = Array(count).fill(0)
  region.forEach((r, c) => {
    size[r]++
    if (isFlower(s.n, c)) flowers[r]++
  })
  s.pieces.forEach((cell, i) => {
    const r = region[cell]
    const p = PIECE_OWNER[i]
    owner[r] = owner[r] === -1 ? p : owner[r] === p ? p : 2
  })
  return { region, owner, size, flowers }
}

/** 끝났나: 두 편 말이 함께 있는 영역이 하나도 없다. */
export function isOver(s: TurfState): boolean {
  return !territory(s).owner.includes(2)
}

export type TurfResult = {
  /** 편별 점수 = 내 말이 있는 영역 안 꽃 수(섞인 영역은 어느 편도 아님). */
  score: [number, number]
  /** 편별 넓이 합(동점 가르기). */
  tiles: [number, number]
  /** 승자. null = 무승부. 진행 중이면 null. */
  winner: Player | null
  over: boolean
}

export function result(s: TurfState): TurfResult {
  const t = territory(s)
  const score: [number, number] = [0, 0]
  const tiles: [number, number] = [0, 0]
  t.owner.forEach((o, r) => {
    if (o === 0 || o === 1) {
      score[o] += t.flowers[r]
      tiles[o] += t.size[r]
    }
  })
  const over = !t.owner.includes(2)
  let winner: Player | null = null
  if (over) {
    if (score[0] !== score[1]) winner = score[0] > score[1] ? 0 : 1
    else if (tiles[0] !== tiles[1]) winner = tiles[0] > tiles[1] ? 0 : 1
  }
  return { score, tiles, winner, over }
}
