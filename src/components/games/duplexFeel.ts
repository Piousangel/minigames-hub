/**
 * Duplex 끝나는 순간(카드 826): 두 토큰이 목표 고리에 함께 앉은 모습을 판 위에 먼저 보이고, 결과 창은 RESULT_DELAY_MS 뒤.
 * 화면 전용 상수 — 엔진 상태는 건드리지 않는다(엔진·레벨·별·저장 diff 0).
 */
import {
  DELTAS,
  MIRROR,
  goalSatisfaction,
  isWon,
  mirror,
  resolveMove,
  type Cell,
  type Direction,
  type GameState,
  type MirrorMode,
} from '@/lib/games/duplex/engine'

/** 끝 → 결과 창(ms). 두 목표 고리가 함께 빛나는 연출(HOME_MS)이 끝난 뒤 */
export const RESULT_DELAY_MS = 1000

/** 두 목표 고리가 함께 커졌다 돌아오며 빛나는 시간(ms) — CSS dux-home과 같다 */
export const HOME_MS = 900

// ───────── 2차(카드 826): 거울 연못 정원 — 미끄러지는 두 고슴도치·막힘·화분·꽃 ─────────
// 모두 화면 전용 순수 함수·상수다. 엔진(resolveMove·MIRROR)을 읽기만 하고, Math.random·Date를 쓰지 않아 같은 수면 같은 그림이다.

/** 한 칸 미끄러지는 시간(ms) — 칸 사이를 순간이동하지 않는다 */
export const GLIDE_MS = 150
/** 얼음 위로 한 칸 더 갈 때마다 더하는 시간(ms) */
export const GLIDE_PER_CELL_MS = 60
/** 미끄러짐 상한(ms) — 긴 얼음길도 이 안에 앉는다 */
export const GLIDE_MAX_MS = 420
/** 미끄러짐 곡선: 빨리 떠나 살짝 늦게 앉는다 */
export const GLIDE_EASE = 'cubic-bezier(.22,.8,.32,1)'

/** cells칸 미끄러지는 시간(ms). 0칸(제자리)은 0 */
export function glideMs(cells: number): number {
  if (!(cells > 0)) return 0
  return Math.min(GLIDE_MAX_MS, GLIDE_MS + (cells - 1) * GLIDE_PER_CELL_MS)
}

/** 연출 길이(ms) — CSS 애니메이션 길이와 같다 */
export const FEEL_MS = {
  /** 막힌 쪽이 벽에 코를 박고 돌아오는 시간 */
  bump: 240,
  /** 부딪힌 생울타리 잎이 흔들리며 밝아지는 시간 */
  wall: 340,
  /** 꽃씨를 주운 자리 터짐 */
  seed: 440,
  /** 화분 새싹이 톡 올라오는 시간(꽃씨·자기 화분 도착) */
  sprout: 420,
  /** 풀었을 때 화분에서 꽃이 피는 시간 */
  bloom: 460,
  /** 꽃잎이 흩어지는 시간 */
  petals: 500,
  /** 연못 수면 물결(고리 둘, 두 번째는 RIPPLE_GAP_MS 뒤) */
  ripple: 440,
} as const

/** 판 위 보상 순서(ms, 푼 순간부터): 0 두 고슴도치가 화분에 앉음 · 150 꽃 · 400 꽃잎·물결 — 모두 결과 창(RESULT_DELAY_MS) 전에 끝난다 */
export const BLOOM_AT_MS = 150
export const PETALS_AT_MS = 400
/** 작은 꽃이 큰 꽃 뒤에 피는 간격·두 번째 물결 고리 간격(ms) */
export const SECOND_BLOOM_MS = 90
export const RIPPLE_GAP_MS = 100

/** 막힌 쪽 '톡' — 공용 'tick'(300Hz 삼각파 45ms)의 배율. 둘 다 막히면 공용 'bump'(낮은 쿵) */
export const BUMP_PITCH = 1.8

/** 막은 것 */
export type Blocker = 'wall' | 'edge' | 'gate'

/** 한 토큰이 이번 수에 한 일 */
export type TokenFeel =
  | { kind: 'move'; dir: Direction; from: Cell; to: Cell; cells: number; ms: number }
  | { kind: 'bump'; dir: Direction; at: Cell; into: Cell; blocker: Blocker }

/** 한 수의 화면 연출 재료(엔진 결과를 읽기만 한다) */
export interface MoveFeel {
  /** 수마다 늘어나는 번호 — 같은 연출을 다시 틀 때 키로 쓴다 */
  seq: number
  dir: Direction
  you: TokenFeel
  echo: TokenFeel
  /** 이번 수에 주운 꽃씨 칸(주인별) */
  seeds: { you: Cell[]; echo: Cell[] }
  /** 이번 수에 자기 화분에 새로 앉았나(이긴 수 포함) */
  arrived: { you: boolean; echo: boolean }
  won: boolean
}

function blockerAt(s: GameState, into: Cell, dir: Direction): Blocker {
  if (into.row < 0 || into.row >= s.height || into.col < 0 || into.col >= s.width) return 'edge'
  if (s.walls[into.row][into.col]) return 'wall'
  const gate = s.arrows[into.row][into.col]
  return gate !== null && gate !== dir ? 'gate' : 'wall'
}

/** from에서 dir로 누른 결과(엔진 resolveMove 그대로): 움직였으면 미끄러짐, 아니면 막힌 칸 */
export function tokenFeel(s: GameState, from: Cell, dir: Direction): TokenFeel {
  const m = resolveMove(s, from, dir)
  if (m.path.length > 0) return { kind: 'move', dir, from, to: m.rest, cells: m.path.length, ms: glideMs(m.path.length) }
  const d = DELTAS[dir]
  const into = { row: from.row + d.row, col: from.col + d.col }
  return { kind: 'bump', dir, at: from, into, blocker: blockerAt(s, into, dir) }
}

function pelletsOnPath(set: ReadonlySet<string>, s: GameState, from: Cell, dir: Direction): Cell[] {
  return resolveMove(s, from, dir).path.filter((c) => set.has(`${c.row},${c.col}`))
}

/** before에서 dir를 눌렀을 때의 연출 재료. after는 엔진 step(before, dir)의 결과(같은 참조면 둘 다 막힘) */
export function moveFeel(before: GameState, after: GameState, dir: Direction, seq: number): MoveFeel {
  const echoDir = mirror(dir, before.mode)
  const g0 = goalSatisfaction(before)
  const g1 = goalSatisfaction(after)
  return {
    seq,
    dir,
    you: tokenFeel(before, before.you, dir),
    echo: tokenFeel(before, before.echo, echoDir),
    seeds: {
      you: pelletsOnPath(before.youPellets, before, before.you, dir),
      echo: pelletsOnPath(before.echoPellets, before, before.echo, echoDir),
    },
    arrived: { you: before.youGoal !== null && g1.you && !g0.you, echo: before.echoGoal !== null && g1.echo && !g0.echo },
    won: after !== before && isWon(after),
  }
}

/** 토큰 상자(한 칸 크기)를 (row, col) 칸에 놓는 transform — % 는 상자 자기 크기 = 한 칸 */
export function cellTransform(c: Cell): string {
  return `translate(${c.col * 100}%, ${c.row * 100}%)`
}

/** 막힌 쪽이 벽으로 코를 박는 거리(칸 비율) — 예전엔 판 전체가 6px 흔들려 0·80·200ms 캡처가 같았다 */
export const BUMP_REACH = 0.16

/** 바라보는 쪽(1 = 오른쪽, -1 = 왼쪽): 좌우로 누르면 그쪽을, 위아래면 그대로 */
export function facingAfter(prev: 1 | -1, dir: Direction): 1 | -1 {
  return dir === 'right' ? 1 : dir === 'left' ? -1 : prev
}

/**
 * 화분에 앉은 Echo는 거꾸로·옆으로 눕지 않고 바로 선다(거꾸로 선 고슴도치가 화분에 머리를 박은 것처럼 보였다).
 * 보는 쪽만 거울을 따른다: You가 보는 쪽(오른쪽·왼쪽)을 이 판의 거울로 비춘 방향이 좌우면 그쪽, 위아래면 You와 같은 쪽.
 */
export function echoFacing(mode: MirrorMode, facing: 1 | -1): 1 | -1 {
  const e = MIRROR[mode][facing === 1 ? 'right' : 'left']
  return e === 'right' ? 1 : e === 'left' ? -1 : facing
}

/**
 * Echo 그림 = You 그림을 그 판의 거울 축으로 비춘 것(CSS matrix(a,b,c,d,0,0): (x,y) → (ax + cy, bx + dy), y는 아래로).
 * 이 행렬로 방향 벡터를 비추면 엔진 MIRROR와 같다(duplexFeel.test.ts가 다섯 축 × 네 방향을 잰다) — 그림만 봐도 규칙이 읽힌다.
 */
export const REFLECT: Record<MirrorMode, readonly [number, number, number, number]> = {
  horizontal: [-1, 0, 0, 1],
  vertical: [1, 0, 0, -1],
  point: [-1, 0, 0, -1],
  diagonal: [0, 1, 1, 0],
  antidiagonal: [0, -1, -1, 0],
}

export function reflectCss(mode: MirrorMode): string {
  const [a, b, c, d] = REFLECT[mode]
  return `matrix(${a},${b},${c},${d},0,0)`
}

/** 방향 벡터(가로 x, 세로 y — 아래가 +)를 거울 축으로 비춘 것 */
export function reflectVec(mode: MirrorMode, x: number, y: number): [number, number] {
  const [a, b, c, d] = REFLECT[mode]
  return [a * x + c * y, b * x + d * y]
}

/** 엔진 MIRROR 그대로(그림 행렬과 대조용) */
export function echoDirOf(mode: MirrorMode, dir: Direction): Direction {
  return MIRROR[mode][dir]
}

/** 연못 수면 선(거울 축): 판 그림 단위(한 칸 = 1). 가로·세로·대각은 선, 점 거울은 판 가운데 소용돌이 */
export type PondAxis = { kind: 'line'; x1: number; y1: number; x2: number; y2: number } | { kind: 'point'; cx: number; cy: number }

export function pondAxis(mode: MirrorMode, w: number, h: number): PondAxis {
  switch (mode) {
    case 'horizontal':
      return { kind: 'line', x1: w / 2, y1: 0, x2: w / 2, y2: h }
    case 'vertical':
      return { kind: 'line', x1: 0, y1: h / 2, x2: w, y2: h / 2 }
    case 'point':
      return { kind: 'point', cx: w / 2, cy: h / 2 }
    case 'diagonal':
      return { kind: 'line', x1: 0, y1: 0, x2: w, y2: h }
    case 'antidiagonal':
      return { kind: 'line', x1: w, y1: 0, x2: 0, y2: h }
  }
}

/** 화분 옆 새싹 수 = 이번 판에 주운 그 주인의 꽃씨 수(최대 3) */
export function sproutCount(total: number, left: number): number {
  return Math.max(0, Math.min(3, total - left))
}

/** 꽃잎 조각(화분 가운데 기준, 칸 단위 거리·각도·지연). 같은 판이면 같은 그림 */
export function petalBits(n = 8): { angle: number; dist: number; delay: number }[] {
  return Array.from({ length: n }, (_, k) => ({
    angle: +((k / n) * 360 - 90 + (k % 2 ? 12 : -6)).toFixed(1),
    dist: +(0.55 + (k % 3) * 0.14).toFixed(2),
    delay: (k % 3) * 30,
  }))
}
