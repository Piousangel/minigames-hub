/**
 * Tic-Tac-Toe 측정(#493) — 실제 엔진(tictactoe/engine applyMove·aiMove)으로 1) 빈 판에서 가능한 모든 게임을 전수 열거하고,
 * 2) 무작위로 두는 사람(X, 선공)과 최선의 수를 두는 사람이 컴퓨터 두 단계와 시드 고정 N판씩 둔다. 'hard'는 엔진 aiMove와 같은 bestMove를 판별로 기억해 쓴다.
 * 실행: npx tsx scripts/measure/tic-tac-toe.mts
 */
import { aiMove, applyMove, bestMove, newGame, randomMove, type Difficulty, type GameState } from '@/lib/games/tictactoe/engine'
import { mulberry32, pct } from './rng'

export const N_TTT = 5000

function enumerate(s: GameState, acc: { games: number; x: number; o: number; draw: number }) {
  if (s.over) {
    acc.games++
    if (s.winner === 'X') acc.x++
    else if (s.winner === 'O') acc.o++
    else acc.draw++
    return
  }
  for (let i = 0; i < 9; i++) if (s.board[i] === null) enumerate(applyMove(s, i), acc)
}

/** bestMove는 같은 판이면 같은 수(결정적) — 판별로 기억해 엔진 minimax를 다시 돌리지 않는다 */
const memo = new Map<string, number>()
const best = (s: GameState) => {
  const k = s.board.map((c) => c ?? '-').join('') + s.turn
  let m = memo.get(k)
  if (m === undefined) memo.set(k, (m = bestMove(s)))
  return m
}

function vs(player: 'random' | 'best', level: Difficulty, seed: number) {
  const rng = mulberry32(seed)
  let w = 0
  let l = 0
  let d = 0
  const n = player === 'best' && level === 'hard' ? 1 : N_TTT
  for (let g = 0; g < n; g++) {
    let s = newGame()
    while (!s.over) s = applyMove(s, s.turn === 'X' ? (player === 'best' ? best(s) : randomMove(s, rng)) : level === 'hard' ? best(s) : aiMove(s, level, rng))
    if (s.winner === 'X') w++
    else if (s.winner === 'O') l++
    else d++
  }
  return { games: n, winPct: pct(w, n), lossPct: pct(l, n), drawPct: pct(d, n) }
}

export function measureTicTacToe() {
  const acc = { games: 0, x: 0, o: 0, draw: 0 }
  enumerate(newGame(), acc)
  return {
    allGames: acc.games,
    xWins: acc.x,
    oWins: acc.o,
    draws: acc.draw,
    randomVsEasy: vs('random', 'easy', 1),
    randomVsHard: vs('random', 'hard', 2),
    bestVsEasy: vs('best', 'easy', 3),
    bestVsHard: vs('best', 'hard', 4),
  }
}
