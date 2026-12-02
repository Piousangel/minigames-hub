/**
 * Garden Turf 결과 화면 문구·영역 표시(순수). 스펙: docs/team/specs/2026-12-01-garden-turf.md
 * - shareLine: 공유 문구 `Garden Turf · Mallang 28–21 Tori`(편 이름 고정 — 컴퓨터전이어도 말랑이 = 사람).
 * - verdictLine: 승패 한 줄(꽃 차 / 꽃이 같으면 넓이 / 무승부).
 * - regionLabels: 꽃이 있는 주인 영역마다 꽃 수를 놓을 칸 하나(말·꽃이 없는 칸 중 판 가운데에 가장 가까운 칸).
 */
import { PIECE_OWNER, isFlower, step, territory, type Cell, type Side, type Player, type TurfResult, type TurfState } from './engine'

export const SIDE_NAMES: readonly [string, string] = ['Mallang', 'Tori']

export type ShareMode = { kind: 'duo' } | { kind: 'cpu'; level: 'easy' | 'normal' }

/** 공유 한 줄. 점수 사이는 en dash(–). 컴퓨터전은 뒤에 난이도를 붙인다. */
export function shareLine(score: readonly [number, number], mode: ShareMode = { kind: 'duo' }): string {
  const base = `Garden Turf · ${SIDE_NAMES[0]} ${score[0]}–${score[1]} ${SIDE_NAMES[1]}`
  return mode.kind === 'cpu' ? `${base} · vs computer (${mode.level === 'easy' ? 'Easy' : 'Normal'})` : base
}

const moreFlowers = (k: number) => `${k} more ${k === 1 ? 'flower' : 'flowers'}`

/** 승패 한 줄(제목 'X wins!' 아래). 꽃 차가 있으면 차와 점수, 꽃이 같으면 넓이로 가른 근거. names = 화면 이름(컴퓨터전이면 ['You', 'Tori']). */
export function verdictLine(res: Pick<TurfResult, 'score' | 'tiles' | 'winner'>, names: readonly [string, string]): string {
  const { score, tiles, winner } = res
  if (winner === null) return `Same flowers (${score[0]}) and same turf (${tiles[0]} tiles) — a draw.`
  const w = names[winner]
  const verb = w === 'You' ? 'win' : 'wins'
  if (score[0] !== score[1]) return `${w === 'You' ? 'You fenced in' : `${w} fenced in`} ${moreFlowers(Math.abs(score[0] - score[1]))} — ${score[winner]} to ${score[(1 - winner) as Player]}.`
  return `Same flowers (${score[0]}) — ${w} ${verb} on bigger turf, ${tiles[winner]} tiles to ${tiles[(1 - winner) as Player]}.`
}

/** size = 그 영역의 꽃 수(점수에 들어가는 값). */
export type RegionLabel = { region: number; owner: Player; size: number; cell: Cell }

/** 꽃이 있는 주인 영역(한 편 말만)마다 꽃 수 자리. 말·꽃이 없는 칸을 먼저 고른다(꽃 그림을 가리지 않게). */
export function regionLabels(s: TurfState): RegionLabel[] {
  const t = territory(s)
  const n = s.n
  const mid = (n - 1) / 2
  const occupied = new Set(s.pieces)
  const best = new Map<number, { cell: Cell; key: number }>()
  for (let c = 0; c < n * n; c++) {
    const r = t.region[c]
    const o = t.owner[r]
    if ((o !== 0 && o !== 1) || t.flowers[r] === 0) continue
    // 말이 없는 칸 우선, 꽃 없는 칸 우선, 그다음 판 가운데에 가까운 칸, 같으면 작은 번호
    const key = (occupied.has(c) ? 1000 : 0) + (isFlower(n, c) ? 100 : 0) + Math.abs(Math.floor(c / n) - mid) + Math.abs((c % n) - mid)
    const prev = best.get(r)
    if (!prev || key < prev.key) best.set(r, { cell: c, key })
  }
  const out: RegionLabel[] = []
  for (const [region, { cell }] of best) out.push({ region, owner: t.owner[region] as Player, size: t.flowers[region], cell })
  return out.sort((a, b) => a.region - b.region)
}


/**
 * 진행 중 '지금 기세': 울타리를 따라 각 편 말이 더 가까운 꽃 수(같은 거리는 아무 편도 아님).
 * 이미 갈린 영역의 꽃은 그 편 말만 닿으니 확정 점수가 그대로 들어간다 — 끝난 판에서는 점수와 같다.
 */
export function nearFlowers(s: TurfState): [number, number] {
  const lean = flowerLean(s)
  const out: [number, number] = [0, 0]
  for (const p of lean) if (p === 0 || p === 1) out[p]++
  return out
}

/** 칸마다(꽃 칸만) 울타리를 따라 더 가까운 편, 같거나 꽃이 아니면 null. 판의 꽃 밑 고리 색과 '+k likely' 숫자의 정본. */
export function flowerLean(s: TurfState): (Player | null)[] {
  const cells = s.n * s.n
  const dist = ([0, 1] as const).map((who) => {
    const d = new Int16Array(cells).fill(999)
    const q: number[] = []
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
  })
  return Array.from({ length: cells }, (_, c) => (!isFlower(s.n, c) ? null : dist[0][c] < dist[1][c] ? 0 : dist[1][c] < dist[0][c] ? 1 : null))
}
