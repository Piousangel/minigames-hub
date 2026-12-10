/**
 * Snake 측정(#493) — 실제 엔진(snake/engine)으로 자동 조종 2종을 시드 고정 N판씩 돌린다.
 *  - chase: 먹이까지 맨해튼 거리를 줄이는 방향(바로 죽는 칸은 피함).
 *  - space: chase와 같되, 그 칸에서 갈 수 있는 빈칸이 몸 길이보다 적으면 그 방향을 버린다(공간 확인).
 * 실행: npx tsx scripts/measure/snake.mts
 */
import { GRID, changeDir, newSnakeGame, tick, type Dir, type Point, type SnakeState } from '@/lib/games/snake/engine'
import { mulberry32, pct } from './rng'

export const N_SNAKE = 300
/** 공간 확인 조종은 판이 길어(평균 약 2,500틱) 표본을 줄인다 */
export const N_SNAKE_SPACE = 40
export const SEED_SNAKE = 1
const MAX_TICKS = 40_000
const DIRS: Dir[] = ['up', 'right', 'down', 'left']
const D: Record<Dir, Point> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }
const OPP: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' }

const k = (p: Point) => p.y * GRID + p.x
const inside = (p: Point) => p.x >= 0 && p.y >= 0 && p.x < GRID && p.y < GRID

/** 다음 칸이 벽·몸(꼬리는 비켜 줌)에 막히지 않나 */
function safe(s: SnakeState, d: Dir): Point | null {
  const h = s.snake[0]
  const n = { x: h.x + D[d].x, y: h.y + D[d].y }
  if (!inside(n)) return null
  const eats = n.x === s.food.x && n.y === s.food.y
  const body = eats ? s.snake : s.snake.slice(0, -1)
  return body.some((p) => p.x === n.x && p.y === n.y) ? null : n
}

/** n에서 갈 수 있는 빈칸 수(머리가 n으로 간 뒤 몸 기준). blocked = 꼬리 뺀 몸 칸(틱마다 한 번 만든다) */
function room(blocked: Uint8Array, n: Point): number {
  const seen = new Uint8Array(GRID * GRID)
  const q = [k(n)]
  seen[q[0]] = 1
  for (let h = 0; h < q.length; h++) {
    const x = q[h] % GRID
    const y = (q[h] - x) / GRID
    for (const d of DIRS) {
      const m = { x: x + D[d].x, y: y + D[d].y }
      if (!inside(m)) continue
      const mk = k(m)
      if (!blocked[mk] && !seen[mk]) {
        seen[mk] = 1
        q.push(mk)
      }
    }
  }
  return q.length
}

function choose(s: SnakeState, space: boolean): Dir {
  const opts = DIRS.filter((d) => d !== OPP[s.dir])
    .map((d) => ({ d, n: safe(s, d) }))
    .filter((o): o is { d: Dir; n: Point } => o.n !== null)
  if (!opts.length) return s.dir
  const dist = (p: Point) => Math.abs(p.x - s.food.x) + Math.abs(p.y - s.food.y)
  let pool = opts
  if (space) {
    const blocked = new Uint8Array(GRID * GRID)
    for (const p of s.snake.slice(0, -1)) blocked[k(p)] = 1
    const rooms = new Map(opts.map((o) => [o.d, room(blocked, o.n)]))
    const roomy = opts.filter((o) => rooms.get(o.d)! >= s.snake.length)
    if (roomy.length) pool = roomy
    else return opts.reduce((a, b) => (rooms.get(b.d)! > rooms.get(a.d)! ? b : a)).d
  }
  return pool.reduce((a, b) => (dist(b.n) < dist(a.n) ? b : a)).d
}

function play(space: boolean, seed: number) {
  const rng = mulberry32(seed)
  let s = newSnakeGame(rng)
  let t = 0
  let wall = false
  while (!s.over && t < MAX_TICKS) {
    const next = tick(changeDir(s, choose(s, space)), rng)
    if (next.over) {
      // 끝난 수: 머리가 다음 칸으로 가지 못한 이유(벽 밖이면 벽, 아니면 몸)
      const h = s.snake[0]
      const n = { x: h.x + D[next.dir].x, y: h.y + D[next.dir].y }
      wall = !inside(n)
    }
    s = next
    t++
  }
  return { score: s.score, ticks: t, capped: !s.over, wall, length: s.snake.length }
}

function run(space: boolean, N: number) {
  const rs = Array.from({ length: N }, (_, i) => play(space, SEED_SNAKE + i))
  const sc = rs.map((r) => r.score).sort((a, b) => a - b)
  return {
    meanScore: (sc.reduce((a, b) => a + b, 0) / N).toFixed(1),
    medianScore: sc[Math.floor(N / 2)],
    maxScore: sc[N - 1],
    over50Pct: pct(sc.filter((x) => x >= 50).length, N),
    meanTicks: Math.round(rs.reduce((a, r) => a + r.ticks, 0) / N),
    capped: rs.filter((r) => r.capped).length,
    wallDeathPct: pct(rs.filter((r) => r.wall).length, N),
    movesPerFood: (rs.reduce((a, r) => a + r.ticks, 0) / Math.max(1, rs.reduce((a, r) => a + r.score, 0))).toFixed(1),
    maxFillPct: pct(Math.max(...rs.map((r) => r.length)), GRID * GRID),
  }
}

export function measureSnake() {
  return { chaseGames: N_SNAKE, spaceGames: N_SNAKE_SPACE, grid: GRID, chase: run(false, N_SNAKE), space: run(true, N_SNAKE_SPACE) }
}
