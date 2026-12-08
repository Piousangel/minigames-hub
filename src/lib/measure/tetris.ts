/**
 * Falling Blocks 측정(#493) — 실제 엔진(tetris/engine)의 조각 순서·낙하 속도·줄 점수를 잰다.
 * 실행: npx tsx scripts/measure/tetris.mts
 */
import { emptyBoard, gravityMs, hardDrop, HEIGHT, lockPiece, newGame, WIDTH, type TetrisState } from '@/lib/games/tetris/engine'
import { mulberry32 } from './rng'

export const SPAWNS_TETRIS = 70_000
export const SEED_TETRIS = 20261009

/** 한 판을 이어서 하드드롭(매번 판을 비워 끝나지 않게) — 엔진이 내는 조각 순서를 그대로 기록 */
function sequence() {
  const r = mulberry32(SEED_TETRIS)
  let st = newGame(r)
  let since = -1
  let gapSum = 0
  let gapN = 0
  let maxGap = 0
  let szRun = 0
  let maxSZ = 0
  for (let i = 0; i < SPAWNS_TETRIS; i++) {
    const t = st.active!.type
    if (t === 'I') {
      if (since >= 0) {
        gapSum += since
        gapN++
        maxGap = Math.max(maxGap, since)
      }
      since = 0
    } else if (since >= 0) since++
    szRun = t === 'S' || t === 'Z' ? szRun + 1 : 0
    maxSZ = Math.max(maxSZ, szRun)
    st = { ...hardDrop(st, r), board: emptyBoard() }
  }
  return { meanIGap: (gapSum / gapN).toFixed(2), maxIGap: maxGap, maxSZRun: maxSZ }
}

/** n줄을 한 번에 지울 때 점수(lockPiece로 직접 잰다) */
function clearScore(n: number, level: number): number {
  const board = emptyBoard()
  for (let r = HEIGHT - n; r < HEIGHT; r++) for (let c = 0; c < WIDTH - 1; c++) board[r][c] = 2
  const base = newGame(mulberry32(1))
  const st: TetrisState = {
    ...base,
    board,
    level,
    lines: (level - 1) * 10,
    score: 0,
    active: { type: 'I', matrix: [[1], [1], [1], [1]], row: HEIGHT - 4, col: WIDTH - 1 },
  }
  return lockPiece(st, mulberry32(2)).score
}

/** 낙하 간격이 더 줄지 않는 첫 레벨 */
function floorLevel() {
  let L = 1
  while (gravityMs(L + 1) < gravityMs(L)) L++
  return L
}

/** 같은 시드 수열에서 조각별 등장 수의 최소·최대(7종 고르게 나오나) */
function seqCounts() {
  const r = mulberry32(SEED_TETRIS)
  let st = newGame(r)
  const c = new Map<string, number>()
  for (let i = 0; i < SPAWNS_TETRIS; i++) {
    const t = st.active!.type
    c.set(t, (c.get(t) ?? 0) + 1)
    st = { ...hardDrop(st, r), board: emptyBoard() }
  }
  const v = [...c.values()]
  return { min: Math.min(...v), max: Math.max(...v) }
}

export function measureTetris() {
  const fall = (L: number) => ((gravityMs(L) * (HEIGHT - 1)) / 1000).toFixed(1)
  return {
    spawns: SPAWNS_TETRIS,
    ...sequence(),
    fallSecLevel1: fall(1),
    fallSecLevel5: fall(5),
    fallSecLevel10: fall(10),
    singleL1: clearScore(1, 1),
    doubleL1: clearScore(2, 1),
    tripleL1: clearScore(3, 1),
    fourLineL1: clearScore(4, 1),
    fourLineL5: clearScore(4, 5),
    singleL5: clearScore(1, 5),
    floorLevel: floorLevel(),
    floorMs: gravityMs(floorLevel()),
    fallSecFloor: fall(floorLevel()),
    pieceCountMin: seqCounts().min,
    pieceCountMax: seqCounts().max,
  }
}
