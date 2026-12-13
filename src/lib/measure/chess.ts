/**
 * Chess 측정(#493) — 실제 엔진(chess/engine legalMoves·applyMove·bestMove·perft)으로
 *  1) 시작 위치 perft(수 생성 정확성: 깊이 1~3 노드 수), 2) 컴퓨터 단계끼리·무작위 상대와의 시드 고정 대국.
 * bestMove는 rng를 동점 깨기에만 쓴다. 대국은 색을 번갈아 두고, 200수(반수) 넘으면 무승부로 센다.
 * 실행: npx tsx scripts/measure/chess.mts
 */
import { applyMove, bestMove, createGame, legalMoves, outcome, perft, type Difficulty } from '@/lib/games/chess/engine'
import { mulberry32, pct } from './rng'

/** 단계가 높을수록 한 수가 무거워 표본을 줄인다 */
export const N_CHESS = { easyVsRandom: 100, mediumVsEasy: 30, hardVsMedium: 8 }
const PLY_CAP = 200

type Side = Difficulty | 'random'

function game(white: Side, black: Side, seed: number) {
  const rng = mulberry32(seed)
  let s = createGame()
  let ply = 0
  while (!outcome(s) && ply < PLY_CAP) {
    const side = s.turn === 'w' ? white : black
    const m = side === 'random' ? (() => { const l = legalMoves(s); return l[Math.floor(rng() * l.length)] })() : bestMove(s, side, rng)
    if (!m) break
    s = applyMove(s, m)
    ply++
  }
  const o = outcome(s)
  // 체크메이트면 둘 차례인 쪽이 졌다
  const winner = o === 'checkmate' ? (s.turn === 'w' ? 'b' : 'w') : null
  return { winner, ply, mate: o === 'checkmate' }
}

function match(a: Side, b: Side, n: number, seed0: number) {
  let wins = 0
  let losses = 0
  let mateMoves = 0
  let mates = 0
  for (let i = 0; i < n; i++) {
    const aWhite = i % 2 === 0
    const r = game(aWhite ? a : b, aWhite ? b : a, seed0 + i)
    const aColor = aWhite ? 'w' : 'b'
    if (r.winner === aColor) wins++
    else if (r.winner) losses++
    if (r.mate && r.winner === aColor) {
      mates++
      mateMoves += Math.ceil(r.ply / 2)
    }
  }
  return { games: n, winPct: pct(wins, n), lossPct: pct(losses, n), drawPct: pct(n - wins - losses, n), meanMovesToMate: (mateMoves / Math.max(1, mates)).toFixed(1) }
}

export function measureChess() {
  const start = createGame()
  return {
    perft1: perft(start, 1),
    perft2: perft(start, 2),
    perft3: perft(start, 3),
    easyVsRandom: match('easy', 'random', N_CHESS.easyVsRandom, 1),
    mediumVsEasy: match('medium', 'easy', N_CHESS.mediumVsEasy, 1000),
    hardVsMedium: match('hard', 'medium', N_CHESS.hardVsMedium, 2000),
  }
}
