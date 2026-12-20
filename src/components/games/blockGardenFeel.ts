/**
 * Falling Blocks 손맛(카드 800 2차) — 화면 전용 순수 함수·상수. 엔진(낙하 속도·회전 규칙·줄 판정·점수·레벨)·시드·저장과 무관하다.
 * 판 상태는 읽기만 한다: 고정 순간(lastLockedCells가 새로 생김)을 직전 상태와 비교해 착지·줄 지움 연출 자료를 만든다.
 * 알갱이는 연출 번호(seq) 해시로 정해 Math.random을 쓰지 않는다 — 같은 입력이면 같은 그림.
 *
 * - 착지: 놓인 조각이 살짝 눌렸다 돌아오고(fb-land) 바닥 모서리에서 흙먼지가 옆으로 핀다. 내려찍기면 더 깊게 눌리고(fb-slam) 지나온 칸에 자국이 남는다.
 *   판·격자 자체는 움직이지 않는다(조상에 transform을 걸면 칸 좌표가 소수점으로 흔들린다 — e2e tetris-jitter).
 * - 줄 지움: 지운 줄의 재료 칸이 가운데부터 오므라들며 꽃이 핀다. 음은 이어 지우기 사슬(정원 음계)로 오른다.
 * - 여러 줄: 2줄부터 이름표('Two rows!'…)·꽃잎이 늘고 두 번째 차임이 줄 수만큼 높게 울린다. 4줄이면 판 전체에 꽃잎이 내린다.
 * - 회전 실패: 떨어지는 조각이 좌우로 짧게 떨고 낮은 소리.
 */

import { clearedRows } from '@/lib/games/tetris/garden'

/** 연출 길이(ms). CSS 키프레임(blockGardenArt FB_CSS)과 같은 값이다. */
export const FEEL_MS = {
  land: 240,
  press: 180,
  dust: 460,
  trail: 200,
  clear: 680,
  label: 1000,
  nudge: 220,
  /** 여러 줄 지움의 두 번째 차임(줄 지움 소리 뒤) */
  chime: 90,
} as const

export type GridCell = { r: number; c: number }
type Matrix = ReadonlyArray<ReadonlyArray<number>>
/** 연출이 읽는 판 상태(엔진 상태의 일부 — 읽기만 한다). */
export type BoardSnap = {
  board: Matrix
  active: { matrix: Matrix; row: number; col: number } | null
  score: number
  lastLockedCells: ReadonlyArray<GridCell>
  lastClearedCount: number
}

/** 조각 재료 id(1..7) — 엔진 판의 칸 값이 그대로 재료 번호다. 행렬에서 0이 아닌 값. */
export function pieceId(matrix: Matrix | undefined | null): number {
  if (!matrix) return 0
  for (const row of matrix) for (const v of row) if (v) return v
  return 0
}

/** 조각이 차지하는 판 칸(행렬 위치 + 좌상단). */
export function pieceCells(p: { matrix: Matrix; row: number; col: number }): GridCell[] {
  const out: GridCell[] = []
  p.matrix.forEach((row, r) => row.forEach((v, c) => v && out.push({ r: p.row + r, c: p.col + c })))
  return out
}

/** 내려찍기 자국: 열마다 조각 맨 위 칸이 출발한 행 ~ 착지한 행(그 칸 위까지). */
export type DropTrail = Array<{ c: number; from: number; to: number }>

export function dropTrail(from: { matrix: Matrix; row: number; col: number }, landedRow: number): DropTrail {
  const top = new Map<number, number>()
  from.matrix.forEach((row, r) =>
    row.forEach((v, c) => {
      if (!v) return
      const col = from.col + c
      if (!top.has(col) || r < top.get(col)!) top.set(col, r)
    }),
  )
  const dist = landedRow - from.row
  return [...top.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([c, r]) => ({ c, from: Math.max(0, from.row + r), to: Math.max(0, from.row + r + dist) }))
    .filter((t) => t.to > t.from)
}

export type ClearTier = 0 | 1 | 2 | 3 | 4

/** 고정 한 번의 연출 자료. rows·rowTiles는 지우기 전 좌표(엔진은 지운 행 번호를 주지 않아 화면에서 다시 센다). */
export type LockFx = {
  seq: number
  /** 놓인 칸(지우기 전 좌표) */
  cells: GridCell[]
  /** 놓인 조각 재료 id(모르면 0) */
  piece: number
  /** 지운 행(위 → 아래) */
  rows: number[]
  /** 지운 행마다 지우기 직전 재료(열 순서) */
  rowTiles: number[][]
  /** 이번 고정으로 오른 점수(내려찍기 칸 점수 포함) */
  points: number
  tier: ClearTier
  /** 내려찍기였으면 지나온 자국 */
  trail: DropTrail | null
}

const keyOf = (r: number, c: number) => `${r}:${c}`

/**
 * 직전 상태 → 지금 상태가 '고정'이면 연출 자료, 아니면 null.
 * 지운 행은 clearedRows(직전 판 + 놓인 칸으로 꽉 찬 행, 어긋나면 놓인 칸의 아래쪽 행부터 — 연출 위치만 다를 뿐 판·점수와 무관).
 */
export function lockFx(prev: BoardSnap | null, next: BoardSnap, seq: number, trail: DropTrail | null = null): LockFx | null {
  const locked = next.lastLockedCells
  if (!locked.length || (prev && prev.lastLockedCells === locked)) return null
  const piece = pieceId(prev?.active?.matrix)
  const cleared = Math.max(0, Math.min(4, next.lastClearedCount))
  const lockedSet = new Set(locked.map((p) => keyOf(p.r, p.c)))
  const width = next.board[0]?.length ?? 0
  const rows = clearedRows(prev?.board ?? null, locked, cleared)
  const rowTiles = rows.map((r) =>
    Array.from({ length: width }, (_, c) => (lockedSet.has(keyOf(r, c)) ? piece : (prev?.board[r]?.[c] ?? 0)) || piece),
  )
  return {
    seq,
    cells: locked.map((p) => ({ r: p.r, c: p.c })),
    piece,
    rows,
    rowTiles,
    points: Math.max(0, next.score - (prev?.score ?? next.score)),
    tier: cleared as ClearTier,
    trail,
  }
}

/** 여러 줄 지움 이름표(2줄부터). 1줄은 꽃 피움과 점수만. */
export function tierLabel(tier: ClearTier): string | null {
  return tier === 2 ? 'Two rows!' : tier === 3 ? 'Three rows!' : tier === 4 ? 'Full bloom!' : null
}

/** 여러 줄 두 번째 차임 음 높이 — 줄 수만큼 장조 5음으로 한 단계씩(1줄은 차임 없음 = 0). */
export function tierChime(tier: ClearTier): number {
  return tier === 2 ? 1 : tier === 3 ? 1.125 : tier === 4 ? 1.335 : 0
}

/** 진동(지원 기기·소리 켬일 때만 부르는 쪽이 건다): 내려찍기 착지 짧게, 여러 줄은 줄 수만큼 길게, 막힘은 두 번. */
export function buzzFor(kind: 'hard' | 'clear' | 'over', tier: ClearTier = 0): number | number[] | null {
  if (kind === 'hard') return 8
  if (kind === 'over') return [30, 60, 40]
  if (tier >= 2) return [14, 40, 14 + tier * 6]
  return null
}

/** 입력 한 번에 대한 반응: 옆으로 움직였으면 '똑', 돌렸으면 '휙', 돌리려 했는데 막혔으면 떨림. */
export type InputCue = 'tick' | 'turn' | 'nudge' | null
export type InputKind = 'left' | 'right' | 'rotate' | 'soft' | 'hard'

export function inputCue(kind: InputKind, prev: Pick<BoardSnap, 'active'>, next: Pick<BoardSnap, 'active'>): InputCue {
  if (!prev.active || !next.active) return null
  if (kind === 'rotate') return next.active === prev.active ? 'nudge' : 'turn'
  if (kind === 'left' || kind === 'right') return next.active !== prev.active ? 'tick' : null
  return null
}

/** 회전 실패 떨림을 이 조각 자리에만 건다(조각이 움직이면 사라진다). 키 = 행·열·모양. */
export function pieceKey(p: { matrix: Matrix; row: number; col: number } | null | undefined): string {
  return p ? `${p.row}:${p.col}:${p.matrix.map((r) => r.join('')).join('/')}` : ''
}

// ---------- 알갱이(결정적) ----------

/** seq·i → [0, 1) 해시(같은 연출 번호면 같은 알갱이). */
export function hash01(seq: number, i: number): number {
  let h = Math.imul(seq ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(i + 0x632be5ab, 0xc2b2ae35)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

/** 판 단위 = 칸 하나 10(판 100×200). 알갱이: 시작점(x, y)·이동(dx, dy)·크기 r·늦춤 delay(ms)·종류 k. */
export type Particle = { x: number; y: number; dx: number; dy: number; r: number; delay: number; k: number }
export const UNIT = 10

/** 흙먼지: 놓인 조각의 바닥 모서리(아래가 비었거나 다른 칸인 칸)마다 양옆으로 피는 먼지. 내려찍기면 더 많고 멀리. */
export function dustPuffs(fx: Pick<LockFx, 'seq' | 'cells' | 'trail'>): Particle[] {
  const set = new Set(fx.cells.map((p) => keyOf(p.r, p.c)))
  const bottoms = fx.cells.filter((p) => !set.has(keyOf(p.r + 1, p.c)))
  const hard = !!fx.trail
  const per = hard ? 3 : 2
  const out: Particle[] = []
  bottoms.forEach((p, b) => {
    for (let k = 0; k < per; k++) {
      const i = b * per + k
      const side = k % 2 === 0 ? -1 : 1
      const u = hash01(fx.seq, i)
      const v = hash01(fx.seq, i + 97)
      out.push({
        x: p.c * UNIT + UNIT / 2 + side * (1.5 + u * 2.5),
        y: (p.r + 1) * UNIT - 1,
        dx: side * ((hard ? 7 : 4.5) + u * (hard ? 7 : 4)),
        dy: -((hard ? 3 : 2) + v * (hard ? 6 : 3.5)),
        r: (hard ? 2.4 : 1.8) + v * 1.4,
        delay: Math.round(u * 40),
        k: i % 3,
      })
    }
  })
  return out
}

/** 꽃잎: 지운 줄마다 줄 수에 따라 늘어난다. 4줄이면 판 위쪽에서도 내린다(rain). 종류 k = 꽃 색 0..4. */
export function petals(fx: Pick<LockFx, 'seq' | 'rows' | 'tier'>): Particle[] {
  const per = [0, 7, 10, 12, 14][fx.tier]
  const out: Particle[] = []
  fx.rows.forEach((r, ri) => {
    for (let k = 0; k < per; k++) {
      const i = ri * 31 + k
      const u = hash01(fx.seq, i + 500)
      const v = hash01(fx.seq, i + 900)
      const x = ((k + 0.5) / per) * 10 * UNIT + (u - 0.5) * 6
      out.push({
        x,
        y: r * UNIT + UNIT / 2,
        dx: (u - 0.5) * (8 + fx.tier * 5),
        dy: -(8 + v * (10 + fx.tier * 6)),
        r: 1.6 + v * (1 + fx.tier * 0.35),
        delay: Math.round(Math.abs(x - 50) * 1.6 + v * 40),
        k: (i + fx.seq) % 5,
      })
    }
  })
  if (fx.tier === 4) {
    for (let k = 0; k < 18; k++) {
      const u = hash01(fx.seq, k + 1300)
      const v = hash01(fx.seq, k + 1700)
      out.push({ x: 4 + u * 92, y: -4 - v * 20, dx: (v - 0.5) * 14, dy: 60 + u * 70, r: 1.8 + v * 1.4, delay: Math.round(120 + k * 22), k: k % 5 })
    }
  }
  return out
}

/** 지운 줄의 칸이 오므라드는 순서(가운데부터 바깥으로) — 칸마다 늦춤(ms). */
export function crumbleDelay(c: number, width = 10): number {
  return Math.round(Math.abs(c + 0.5 - width / 2) * 34)
}

/** 지운 줄에 피는 꽃 종류(꽃 그림 1..7, 칸·줄마다 번갈아). */
export function bloomKind(r: number, c: number): number {
  return ((r * 3 + c * 2) % 7) + 1
}

// ---------- 판 칸 그림 클래스 ----------

/**
 * 같은 조각 이음: 칸마다 오른쪽·아래 이웃이 같은 무리면 그 변을 잇는다(안쪽 윤곽을 지워 조각이 한 덩어리로 읽히게).
 * groups[i] = 무리 키(고정 칸은 재료 id, 떨어지는 조각은 'a'+id, 빈 칸·고스트는 null). 반환 = 칸마다 이음 클래스.
 */
export function joinEdges(groups: ReadonlyArray<string | null>, width: number): string[] {
  return groups.map((g, i) => {
    if (g === null) return ''
    const c = i % width
    const right = c < width - 1 && groups[i + 1] === g
    const below = groups[i + width] === g
    const out: string[] = []
    if (right) out.push('fb-jr')
    if (c > 0 && groups[i - 1] === g) out.push('fb-jl')
    if (below) out.push('fb-jb')
    if (i - width >= 0 && groups[i - width] === g) out.push('fb-jt')
    if (right && below && groups[i + width + 1] === g) out.push('fb-jc')
    return out.join(' ')
  })
}

/**
 * 화단 흙 칸 결: 칸 번호로 정하는 무늬 — 바둑판 2톤 + 조약돌·새싹·고랑·씨앗 자국. 무늬는 대략 8칸에 1칸.
 */
const SOIL_MARK = ['a', '', '', '', '', 'b', '', '', '', 'c', '', '', '', '', '', 'd', '', '', '', '', '', '', '', ''] as const
export function soilClass(index: number, width: number): string {
  const r = Math.floor(index / width)
  const c = index % width
  const tone = (r + c) % 2 === 0 ? 'fb-soil' : 'fb-soil fb-soil-alt'
  const k = SOIL_MARK[(r * 5 + c * 7 + ((r * c) % 3)) % SOIL_MARK.length]
  return k ? `${tone} fb-mark-${k}` : tone
}
