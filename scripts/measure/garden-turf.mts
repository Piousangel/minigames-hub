// Garden Turf 공략(/guides/garden-turf, #342) 수치 재현. 실행: npx tsx scripts/measure/garden-turf.mts — 출력이 공략 표·엔진 상수와 같아야 한다
// (엔진 상수·개수 대조는 src/content/garden-turf.test.ts가, #423 500판 퇴화 관문은 src/lib/games/gardenturf/ai.gate.test.ts가 고정).
// 새 관문·지표 아님 — 공략 글의 재현 파일(#651 규칙).
import { BOARD_N, FLOWERS, MAX_STEP, PIECE_OWNER, edgeCount, initialState, isOver, legalMoves, applyMove, result, type Player, type TurfState } from '../../src/lib/games/gardenturf/engine'
import { EASY_RANDOM_RATE, FLOWER_WEIGHT, NORMAL_MAX_NODES, NORMAL_TOP_K, chooseMove, mulberry32, type Difficulty } from '../../src/lib/games/gardenturf/ai'
import { CHEAT_BOTS } from '../../src/lib/games/gardenturf/cheatBots'

function play(levels: [Difficulty, Difficulty], seed: number) {
  const rng = mulberry32(seed)
  let s: TurfState = initialState()
  while (!isOver(s)) s = applyMove(s, chooseMove(s, levels[s.turn], { rng })!)
  return { r: result(s), ply: s.ply }
}

let normalWins = 0
let normalLosses = 0
let normalDraws = 0
let plies = 0
for (let g = 0; g < 100; g++) {
  const side = (g % 2) as Player
  const { r, ply } = play(side === 0 ? ['normal', 'easy'] : ['easy', 'normal'], 1 + g)
  plies += ply
  if (r.winner === null) normalDraws++
  else if (r.winner === side) normalWins++
  else normalLosses++
}

let first = 0
let second = 0
let draws = 0
let byTiles = 0
let fsum = 0
for (let g = 0; g < 100; g++) {
  const { r } = play(['normal', 'normal'], 1001 + g)
  fsum += r.score[0] + r.score[1]
  if (r.winner === null) draws++
  else {
    if (r.winner === 0) first++
    else second++
    if (r.score[0] === r.score[1]) byTiles++
  }
}

const cheatEasy100: Record<string, number> = {}
for (const [name, bot] of Object.entries(CHEAT_BOTS)) {
  let w = 0
  for (let g = 0; g < 100; g++) {
    const botSide = (g % 2) as Player
    const rOpp = mulberry32(1 + g)
    const rBot = mulberry32(100_000 + g)
    let s: TurfState = initialState()
    while (!isOver(s)) s = applyMove(s, s.turn === botSide ? bot(s, rBot) : chooseMove(s, 'easy', { rng: rOpp })!)
    if (result(s).winner === botSide) w++
  }
  cheatEasy100[name] = w
}

console.log(
  JSON.stringify(
    {
      constants: {
        board: BOARD_N,
        flowers: FLOWERS.size,
        piecesPerSide: PIECE_OWNER.filter((p) => p === 0).length,
        maxStep: MAX_STEP,
        innerEdges: edgeCount(BOARD_N),
        firstMoves: legalMoves(initialState()).length,
        easyRandomRate: EASY_RANDOM_RATE,
        flowerWeight: FLOWER_WEIGHT,
        normalTopK: NORMAL_TOP_K,
        normalMaxNodes: NORMAL_MAX_NODES,
      },
      normalVsEasy100: { normalWins, normalLosses, normalDraws, avgPly: Number((plies / 100).toFixed(1)) },
      normalVsNormal100: { first, second, draws, byTiles, avgFlowersHeld: Number((fsum / 100).toFixed(2)) },
      cheatVsEasy100: cheatEasy100,
    },
    null,
    1,
  ),
)
