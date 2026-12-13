/**
 * Reversi 측정(#493) — 실제 엔진(reversi/engine)의 컴퓨터 두 단계(aiMove easy·hard)를 서로·같은 단계끼리 시드 고정으로 둔다.
 * 실행: npx tsx scripts/measure/reversi.mts
 */
import { aiMove, applyMove, counts, isGameOver, newGame, pass, type Color, type Difficulty } from '@/lib/games/reversi/engine'
import { mulberry32, pct } from './rng'

export const N_REVERSI_MIXED = 60
export const N_REVERSI_EASY = 1000
export const SEED_REVERSI = 7

/** 중반 판정 시점(둔 수 기준) */
const MID_PLY = 30

const CORNERS: [number, number][] = [[0, 0], [0, 7], [7, 0], [7, 7]]

function play(dark: Difficulty, light: Difficulty, seed: number) {
  const rng = mulberry32(seed)
  let s = newGame()
  let plies = 0
  let passes = 0
  let midLead: Color | null = null
  while (!isGameOver(s.board)) {
    const m = aiMove(s, s.turn === 'D' ? dark : light, rng)
    s = m ? applyMove(s, m) : pass(s)
    if (m) plies++
    else passes++
    if (m && plies === MID_PLY) {
      const c = counts(s.board)
      midLead = c.D > c.L ? 'D' : c.L > c.D ? 'L' : null
    }
  }
  const c = counts(s.board)
  const corners = (col: Color) => CORNERS.filter(([r, q]) => s.board[r][q] === col).length
  return { d: c.D, l: c.L, plies, passes, midLead, cornersD: corners('D'), cornersL: corners('L') }
}

export function measureReversi() {
  // hard vs easy, 색을 번갈아
  let hardWins = 0
  let hardDraws = 0
  let margin = 0
  let hardCorners = 0
  for (let i = 0; i < N_REVERSI_MIXED; i++) {
    const hardDark = i % 2 === 0
    const r = play(hardDark ? 'hard' : 'easy', hardDark ? 'easy' : 'hard', SEED_REVERSI + i)
    const h = hardDark ? r.d : r.l
    const e = hardDark ? r.l : r.d
    if (h > e) hardWins++
    else if (h === e) hardDraws++
    margin += h - e
    hardCorners += hardDark ? r.cornersD : r.cornersL
  }
  // easy vs easy: 선공(흑) 승률·모서리 많이 잡은 쪽 승률
  let darkWins = 0
  let ties = 0
  let cornerLeadGames = 0
  let cornerLeadWins = 0
  let plies = 0
  let passGames = 0
  let earlyEnd = 0
  let midLeadGames = 0
  let midLeadLost = 0
  let winnerDiscs = 0
  for (let i = 0; i < N_REVERSI_EASY; i++) {
    const r = play('easy', 'easy', SEED_REVERSI + 100_000 + i)
    plies += r.plies
    if (r.passes > 0) passGames++
    if (r.d + r.l < 64) earlyEnd++
    winnerDiscs += Math.max(r.d, r.l)
    if (r.midLead) {
      midLeadGames++
      const winner = r.d > r.l ? 'D' : r.l > r.d ? 'L' : null
      if (winner !== r.midLead) midLeadLost++
    }
    if (r.d > r.l) darkWins++
    else if (r.d === r.l) ties++
    if (r.cornersD !== r.cornersL) {
      cornerLeadGames++
      const leadDark = r.cornersD > r.cornersL
      if ((leadDark && r.d > r.l) || (!leadDark && r.l > r.d)) cornerLeadWins++
    }
  }
  return {
    mixedGames: N_REVERSI_MIXED,
    hardWinPct: pct(hardWins, N_REVERSI_MIXED),
    hardDrawPct: pct(hardDraws, N_REVERSI_MIXED),
    hardMeanMargin: (margin / N_REVERSI_MIXED).toFixed(1),
    hardMeanCorners: (hardCorners / N_REVERSI_MIXED).toFixed(2),
    easyGames: N_REVERSI_EASY,
    easyDarkWinPct: pct(darkWins, N_REVERSI_EASY),
    easyTiePct: pct(ties, N_REVERSI_EASY),
    easyMeanMoves: (plies / N_REVERSI_EASY).toFixed(1),
    cornerLeadWinPct: pct(cornerLeadWins, cornerLeadGames),
    midPly: MID_PLY,
    midLeaderNotWinPct: pct(midLeadLost, midLeadGames),
    passGamesPct: pct(passGames, N_REVERSI_EASY),
    earlyEndPct: pct(earlyEnd, N_REVERSI_EASY),
    meanWinnerDiscs: (winnerDiscs / N_REVERSI_EASY).toFixed(1),
  }
}
