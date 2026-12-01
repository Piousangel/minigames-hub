/**
 * Garden Turf 결과 화면 문구·영역 표시(순수). 스펙: docs/team/specs/2026-12-01-garden-turf.md
 * - shareLine: 공유 문구 `Garden Turf · Mallang 28–21 Tori`(편 이름 고정 — 컴퓨터전이어도 말랑이 = 사람).
 * - verdictLine: 승패 한 줄(넓이 차 / 동점이면 가장 넓은 영역 / 무승부).
 * - regionLabels: 주인 있는 영역마다 넓이 숫자를 놓을 칸 하나(영역 안에서 판 가운데에 가장 가까운 칸).
 */
import { PIECE_OWNER, step, territory, type Cell, type Side, type Player, type TurfResult, type TurfState } from './engine'

export const SIDE_NAMES: readonly [string, string] = ['Mallang', 'Tori']

export type ShareMode = { kind: 'duo' } | { kind: 'cpu'; level: 'easy' | 'normal' }

/** 공유 한 줄. 점수 사이는 en dash(–). 컴퓨터전은 뒤에 난이도를 붙인다. */
export function shareLine(score: readonly [number, number], mode: ShareMode = { kind: 'duo' }): string {
  const base = `Garden Turf · ${SIDE_NAMES[0]} ${score[0]}–${score[1]} ${SIDE_NAMES[1]}`
  return mode.kind === 'cpu' ? `${base} · vs computer (${mode.level === 'easy' ? 'Easy' : 'Normal'})` : base
}

const moreTiles = (k: number) => `${k} more ${k === 1 ? 'tile' : 'tiles'}`

/** 승패 한 줄(제목 'X wins!' 아래). 넓이 차가 있으면 차와 점수, 동점이면 가르기 근거. names = 화면 이름(컴퓨터전이면 ['You', 'Tori']). */
export function verdictLine(res: Pick<TurfResult, 'score' | 'largest' | 'winner'>, names: readonly [string, string]): string {
  const { score, largest, winner } = res
  if (winner === null) return `Same turf (${score[0]}) and same biggest patch (${largest[0]}) — a draw.`
  const w = names[winner]
  const verb = w === 'You' ? 'win' : 'wins'
  if (score[0] !== score[1]) return `${w === 'You' ? 'You hold' : `${w} holds`} ${moreTiles(Math.abs(score[0] - score[1]))} — ${score[winner]} to ${score[(1 - winner) as Player]}.`
  return `Same turf (${score[0]}) — ${w} ${verb} on the biggest patch, ${largest[winner]} vs ${largest[(1 - winner) as Player]}.`
}

export type RegionLabel = { region: number; owner: Player; size: number; cell: Cell }

/** 주인 있는(한 편 말만 있는) 영역마다 넓이 숫자 자리. 말이 서 있지 않은 칸을 먼저 고른다. */
export function regionLabels(s: TurfState): RegionLabel[] {
  const t = territory(s)
  const n = s.n
  const mid = (n - 1) / 2
  const occupied = new Set(s.pieces)
  const best = new Map<number, { cell: Cell; key: number }>()
  for (let c = 0; c < n * n; c++) {
    const r = t.region[c]
    const o = t.owner[r]
    if (o !== 0 && o !== 1) continue
    // 말이 없는 칸 우선, 그다음 판 가운데에 가까운 칸, 같으면 작은 번호
    const key = (occupied.has(c) ? 1000 : 0) + Math.abs(Math.floor(c / n) - mid) + Math.abs((c % n) - mid)
    const prev = best.get(r)
    if (!prev || key < prev.key) best.set(r, { cell: c, key })
  }
  const out: RegionLabel[] = []
  for (const [region, { cell }] of best) out.push({ region, owner: t.owner[region] as Player, size: t.size[region], cell })
  return out.sort((a, b) => a.region - b.region)
}


/**
 * 진행 중 '지금 기세'(혹평 #2 — 끝날 때까지 Turf 0): 울타리를 따라 각 편 말에서 더 가까운 칸 수(같은 거리는 아무 편도 아님).
 * 이미 갈린 영역은 그 편 말만 닿으니 확정 넓이가 그대로 들어간다. 컴퓨터 평가 함수와 같은 셈.
 */
export function nearTiles(s: TurfState): [number, number] {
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
  const out: [number, number] = [0, 0]
  for (let c = 0; c < cells; c++) {
    if (dist[0][c] < dist[1][c]) out[0]++
    else if (dist[1][c] < dist[0][c]) out[1]++
  }
  return out
}
