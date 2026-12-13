/**
 * 함대 격자 게임(slug battleship) 측정(#493) — 실제 엔진(randomFleet/fire/aiMove)으로 시드 고정:
 *  1) 컴퓨터 단계별(easy·normal·hard) 무작위 함대를 다 가라앉히는 데 쏜 수, 2) 무작위 배치에서 칸 위치별 배 확률,
 *  3) 가장 강한 단계가 배치 방식별(무작위·가장자리만·서로 안 닿게) 함대를 다 가라앉히는 데 쏜 수.
 * 로직은 scripts/content-sims/battleship.ts와 같다. 실행: npx tsx scripts/measure/battleship.mts
 */
import {
  FLEET,
  SIZE,
  aiMove,
  canPlace,
  cellsOf,
  createGame,
  emptyBoard,
  fire,
  mulberry32,
  randomBoard,
  randomFleet,
  type Board,
  type Difficulty,
  type Orientation,
  type Rng,
  type Ship,
} from '@/lib/games/battleship/engine'

/** 원 시뮬 2,000판 → 300판(측정 시간 단축) */
export const N_FLEET = 300

/** Shots the CPU needs to sink every ship of `ships` (CPU alone on the board). */
function shotsToClear(ships: Ship[], diff: Difficulty, rng: Rng): number {
  const board: Board = { ships: ships.map((s) => ({ ...s })), shots: emptyBoard().shots }
  let state = createGame({ ships: board.ships, shots: board.shots }, rng)
  let shots = 0
  // Only the CPU shoots; hand the turn back after each shot so the dummy player never acts.
  while (state.winner === null && shots < 100) {
    const cell = aiMove(state, diff, rng)
    if (!cell) break
    state = { ...fire(state, cell), turn: 'cpu' }
    shots++
  }
  return state.winner === 'cpu' ? shots : NaN
}

type Style = (rng: Rng) => Ship[]
function build(rng: Rng, pick: (len: number, rng: Rng, placed: Ship[]) => [number, number, Orientation][]): Ship[] {
  const ships: Ship[] = []
  for (const def of FLEET) {
    const cands = pick(def.length, rng, ships).filter(([r, c, d]) => canPlace(ships, r, c, d, def.length))
    const [r, c, d] = cands[Math.floor(rng() * cands.length)]
    ships.push({ id: def.id, name: def.name, length: def.length, row: r, col: c, dir: d, hits: 0 })
  }
  return ships
}
const allSlots = (len: number): [number, number, Orientation][] => {
  const out: [number, number, Orientation][] = []
  for (const d of ['H', 'V'] as Orientation[])
    for (let r = 0; r < SIZE; r++)
      for (let c = 0; c < SIZE; c++) {
        const er = d === 'V' ? r + len - 1 : r
        const ec = d === 'H' ? c + len - 1 : c
        if (er < SIZE && ec < SIZE) out.push([r, c, d])
      }
  return out
}
const cellsOfSlot = (s: [number, number, Orientation], len: number) =>
  cellsOf({ row: s[0], col: s[1], dir: s[2], length: len })
const depth = (r: number, c: number) => Math.min(r, c, SIZE - 1 - r, SIZE - 1 - c)
const styles: Record<string, Style> = {
  random: (rng) => randomFleet(rng),
  'all on the rim': (rng) =>
    build(rng, (len) => allSlots(len).filter((s) => cellsOfSlot(s, len).every(([r, c]) => depth(r, c) === 0))),
  'centre block': (rng) =>
    build(rng, (len) => allSlots(len).filter((s) => cellsOfSlot(s, len).every(([r, c]) => depth(r, c) >= 2))),
  'ships touching': (rng) =>
    build(rng, (len, _r, placed) => {
      const slots = allSlots(len)
      if (placed.length === 0) return slots
      const occ = new Set(placed.flatMap((p) => cellsOf(p).map(([r, c]) => r * SIZE + c)))
      const touch = slots.filter((s) =>
        cellsOfSlot(s, len).some(([r, c]) =>
          [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dr, dc]) => occ.has((r + dr) * SIZE + (c + dc))),
        ),
      )
      return touch.length ? touch : slots
    }),
  'no two ships touching': (rng) =>
    build(rng, (len, _r, placed) => {
      const occ = new Set(
        placed.flatMap((p) =>
          cellsOf(p).flatMap(([r, c]) => {
            const o: number[] = []
            for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) o.push((r + dr) * SIZE + (c + dc))
            return o
          }),
        ),
      )
      const ok = allSlots(len).filter((s) => cellsOfSlot(s, len).every(([r, c]) => !occ.has(r * SIZE + c)))
      return ok.length ? ok : allSlots(len)
    }),
}

const q = (a: number[], p: number) => a[Math.min(a.length - 1, Math.floor(a.length * p))]
const mean1 = (a: number[]) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1)

function shotsStats(make: (rng: Rng) => Ship[], diff: Difficulty, seed: number) {
  const rng = mulberry32(seed)
  const xs: number[] = []
  for (let i = 0; i < N_FLEET; i++) {
    let fleet: Ship[]
    try {
      fleet = make(rng)
    } catch {
      continue
    }
    const v = shotsToClear(fleet, diff, rng)
    if (!Number.isNaN(v)) xs.push(v)
  }
  xs.sort((a, b) => a - b)
  return { n: xs.length, mean: mean1(xs), median: q(xs, 0.5), p90: q(xs, 0.9) }
}

/** 가장 강한 단계끼리(Hard vs Hard) — 먼저 쏘는 쪽(player 자리) 승률 */
function firstMover() {
  const rng = mulberry32(4242)
  let wins = 0
  for (let i = 0; i < N_FLEET; i++) {
    let state = createGame(randomBoard(rng), rng)
    while (state.winner === null) {
      const cell = state.turn === 'cpu' ? aiMove(state, 'hard', rng) : aiMove({ ...state, playerBoard: state.cpuBoard }, 'hard', rng)
      if (!cell) break
      state = fire(state, cell)
    }
    if (state.winner === 'player') wins++
  }
  return ((100 * wins) / N_FLEET).toFixed(1)
}

export function measureFleet() {
  const byLevel = Object.fromEntries(
    (['easy', 'normal', 'hard'] as Difficulty[]).map((d) => [d, shotsStats((r) => randomFleet(r), d, 1000 + d.length)]),
  )
  const rng = mulberry32(7)
  const cnt = new Float64Array(SIZE * SIZE)
  const M = N_FLEET * 5
  for (let i = 0; i < M; i++) for (const s of randomFleet(rng)) for (const [r, c] of cellsOf(s)) cnt[r * SIZE + c]++
  const region: Record<string, [number, number]> = { corner: [0, 0], edge: [0, 0], ring2: [0, 0], centre: [0, 0] }
  for (let r = 0; r < SIZE; r++)
    for (let c = 0; c < SIZE; c++) {
      const d = Math.min(r, c, SIZE - 1 - r, SIZE - 1 - c)
      const corner = (r === 0 || r === SIZE - 1) && (c === 0 || c === SIZE - 1)
      const k = corner ? 'corner' : d === 0 ? 'edge' : d === 1 ? 'ring2' : 'centre'
      region[k][0] += cnt[r * SIZE + c]
      region[k][1]++
    }
  const occ = Object.fromEntries(Object.entries(region).map(([k, [sum, n]]) => [k, ((sum / n / M) * 100).toFixed(1)]))
  return {
    games: N_FLEET,
    fleetCells: FLEET.reduce((a, s) => a + s.length, 0),
    byLevel,
    occupancyPct: occ,
    strongestVsRandom: shotsStats(styles['random'], 'hard', 99),
    strongestVsRim: shotsStats(styles['all on the rim'], 'hard', 99),
    strongestVsApart: shotsStats(styles['no two ships touching'], 'hard', 99),
    strongestVsTouching: shotsStats(styles['ships touching'], 'hard', 99),
    hardFirstMoverWinPct: firstMover(),
  }
}
