/**
 * 측정 블록 레지스트리(#493) — slug → 측정 함수·래퍼 스크립트. 스냅숏 쓰기(scripts/measure/snapshot.mts)와
 * 재측정 대조(pnpm measure:check → scripts/measure/check.mts)가 같은 목록을 쓴다. 게임 페이지 번들에는 넣지 않는다.
 */
import { measure2048 } from './g2048'
import { measureTetris } from './tetris'
import { measureUnblock } from './unblock'
import { measureMinesweeper } from './minesweeper'
import { measureYacht } from './yacht'
import { measureSnake } from './snake'
import { measureReversi } from './reversi'
import { measurePlop } from './plop'
import { measureFenceGarden } from './fencegarden'
import { measureSproutSums } from './sproutsums'
import { measureFleet } from './battleship'
import { measureWordGuess } from './wordguess'
import { measureSudoku } from './sudoku'
import { measureFlow } from './flow'
import { measureMahjong } from './mahjong'
import { measureClusters } from './clusters'
import { measureBisect } from './bisect'
import { measureQuarry } from './quarry'
import { measureBeatline } from './beatline'
import { measureMorseRelay } from './morserelay'
import { measureReactor } from './reactor'
import { measureTicTacToe } from './tictactoe'
import { measureLightsOut } from './lightsout'
import { measureMemory } from './memory'
import { measureHangman } from './hangman'
import { measureAcornHop } from './acornhop'
import { measureOverload } from './overload'
import { measureRicochet } from './ricochet'
import { measureCountcircle } from './countcircle'
import { measureAnimals } from './animals'
import { measureBubbleShooter } from './bubbleshooter'
import { measureChess } from './chess'
import { measureSlime } from './slime'

export const MEASURES: Record<string, () => unknown> = {
  '2048': measure2048,
  tetris: measureTetris,
  unblock: measureUnblock,
  minesweeper: measureMinesweeper,
  yahtzee: measureYacht,
  snake: measureSnake,
  reversi: measureReversi,
  'plop-landing': measurePlop,
  'fence-garden': measureFenceGarden,
  'sprout-sums': measureSproutSums,
  battleship: measureFleet,
  'word-guess': measureWordGuess,
  sudoku: measureSudoku,
  flow: measureFlow,
  mahjong: measureMahjong,
  clusters: measureClusters,
  bisect: measureBisect,
  quarry: measureQuarry,
  beatline: measureBeatline,
  'morse-relay': measureMorseRelay,
  reactor: measureReactor,
  'tic-tac-toe': measureTicTacToe,
  'lights-out': measureLightsOut,
  'memory-game': measureMemory,
  hangman: measureHangman,
  'acorn-hop': measureAcornHop,
  overload: measureOverload,
  ricochet: measureRicochet,
  countcircle: measureCountcircle,
  '2048-animals': measureAnimals,
  'bubble-shooter': measureBubbleShooter,
  chess: measureChess,
  'slime-slide': measureSlime,
}
