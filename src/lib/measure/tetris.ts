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

export function measureTetris() {
  const fall = (L: number) => ((gravityMs(L) * (HEIGHT - 1)) / 1000).toFixed(1)
  return {
    spawns: SPAWNS_TETRIS,
    ...sequence(),
    fallSecLevel1: fall(1),
    fallSecLevel5: fall(5),
    fallSecLevel10: fall(10),
    singleL1: clearScore(1, 1),
    fourLineL1: clearScore(4, 1),
  }
}
