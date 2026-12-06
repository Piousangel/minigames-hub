/**
 * 게임 페이지 측정 블록(`<section data-measured>`, #493 · D-1206-01 조건 ②).
 * 수치는 그 게임 엔진을 실제로 돌린 결정적 측정(src/lib/measure/*, 래퍼 scripts/measure/<slug>.mts)의 출력을
 * 스냅숏(measured.snapshot.json, 값 + sha256)으로 저장한 것이고, 본문은 그 값만 끼워 쓴다.
 * - 갱신: `pnpm measure:write [slug…]`(스크립트로만, 손편집 금지 — 해시가 잡는다)
 * - 빠른 대조(pnpm test): measured.test.ts — 본문 values = 스냅숏, 해시 일치
 * - 재측정 대조(pnpm measure:check, CI 별도 잡): scripts/measure/check.mts — 측정 함수 재실행 = 스냅숏, 다르면 exit 1
 * 규약: 본문 120~200단어 영어, 원작명·상표명 0, 과장 0. 렌더는 GamePageLayout의 About section 안.
 */

import snapshot from './measured.snapshot.json'

export interface MeasuredBlock {
  /** 블록 소제목(h3) */
  title: string
  /** 측정 결과 문단(영어) */
  body: string[]
  /** 측정 방법 한 줄 — `[data-method]`로 렌더, 재현 명령을 담는다 */
  method: string
  /** 측정 스크립트 경로(저장소 기준) */
  script: string
  /** 같은 수치를 다룬 공략(있을 때) */
  guide?: { href: string; label: string }
  /** 측정 스크립트 출력 그대로(테스트가 대조) */
  values: unknown
}

const REPO_BLOB = 'https://github.com/Piousangel/minigames-hub/blob/main/'

// 수치는 스냅숏에서만 읽는다 — 스냅숏은 `pnpm measure:write`(측정 스크립트)로만 쓰고 `pnpm measure:check`가 재측정으로 대조한다.
const S = snapshot
const v2048 = S['2048'].values
const vTetris = S['tetris'].values
const vUnblock = S['unblock'].values
const vMines = S['minesweeper'].values
const vYacht = S['yahtzee'].values
const vSnake = S['snake'].values
const vReversi = S['reversi'].values
const vPlop = S['plop-landing'].values
const vFence = S['fence-garden'].values
const vSprout = S['sprout-sums'].values

const n = (x: number) => x.toLocaleString('en-US')

export const MEASURED: Record<string, MeasuredBlock> = {
  '2048': {
    title: `What ${n(v2048.games)} simulated games per strategy show`,
    body: [
      `We ran ${n(v2048.games)} seeded games of this exact board for each of three fixed move rules, using the same tile-spawn code the page runs. Pressing a legal direction at random averaged ${n(v2048.random.meanScore)} points over ${v2048.random.meanMoves} moves, and only ${v2048.random.reach256}% of those games ever built a 256 tile. A strict corner rule (down first, then left, then right, and up only when nothing else moves) more than doubled that to ${n(v2048.corner.meanScore)} points, with ${v2048.corner.reach256}% of games reaching 256 and ${v2048.corner.reach512}% reaching 512.`,
      `Adding one move of lookahead, which scores each resulting board by a snake-shaped weighting toward the bottom-left corner plus a bonus for empty squares, lifted the average to ${n(v2048.snake.meanScore)} points (median ${n(v2048.snake.medianScore)}) and the 512 rate to ${v2048.snake.reach512}%. Even so, only ${v2048.snake.reach1024}% of those games touched 1024, and ${v2048.snake.reach2048}% reached the 2048 tile. Corner discipline is the cheapest large gain, but the title tile needs deeper planning than any single-step rule provides.`,
    ],
    method: `npx tsx scripts/measure/2048.mts: ${n(v2048.games)} games per rule, seeds 1000 to 1999, real game engine.`,
    script: 'scripts/measure/2048.mts',
    guide: { href: '/guides/2048', label: 'Strategy guide with deeper lookahead tests' },
    values: v2048,
  },
  tetris: {
    title: 'Measured from the engine: piece order, speed and scoring',
    body: [
      `We measured the piece sequence and speed curve straight from this game's engine. Over ${n(vTetris.spawns)} pieces dropped in one seeded session, the long four-cell bar never stayed away for more than ${vTetris.maxIGap} pieces in a row, and on average ${vTetris.meanIGap} other pieces fell between two bars. That ceiling comes from how the engine deals shapes: all seven appear once per shuffled set, so a long wait is always followed by a bar soon after. The S and Z shapes never arrived more than ${vTetris.maxSZRun} times in a row.`,
      `Speed changes the game more than luck does. A piece takes ${vTetris.fallSecLevel1} seconds to fall 19 rows at level 1, ${vTetris.fallSecLevel5} seconds at level 5 and ${vTetris.fallSecLevel10} seconds at level 10. Scoring rewards patience: at level 1 a single line pays ${vTetris.singleL1} points, while four lines at once pay ${n(vTetris.fourLineL1)}, which is ${vTetris.fourLineL1 / (4 * vTetris.singleL1)} times as much as four separate singles. Keeping one column open for the bar is worth it early, while the stack is low and the fall is slow.`,
    ],
    method: `npx tsx scripts/measure/tetris.mts: ${n(vTetris.spawns)} spawns from seed 20261009, plus speed and score read from the engine.`,
    script: 'scripts/measure/tetris.mts',
    guide: { href: '/guides/tetris', label: 'Guide to the piece order, speed curve and scoring' },
    values: vTetris,
  },
  unblock: {
    title: `Every reachable position in all ${vUnblock.levels} levels, counted`,
    body: [
      `We solved each of the ${vUnblock.levels} levels in this game by exploring every position its board can reach, using the same slide rules as the page, where one move means one block pushed any distance. Together the levels hold ${n(vUnblock.totalPositions)} distinct reachable positions, and the largest single level has ${n(vUnblock.maxPositions)}. Shortest solutions run from ${vUnblock.parMin} moves to ${vUnblock.parMax}, with a median of ${vUnblock.parMedian}, and ${vUnblock.parMatchesPinned} of ${vUnblock.levels} match the par shown in the game.`,
      `Opening choices are narrower than they look. Across all levels there are ${vUnblock.openingMoves} legal first moves, but only ${vUnblock.optimalOpeningMoves} of them (${vUnblock.optimalOpeningPct}%) keep a shortest solution available, and on ${vUnblock.singleOptimalOpeningLevels} levels exactly one first move does. Wandering is costly too: the farthest reachable position sits ${vUnblock.worstDistance} moves from a solved board, so a scrambled position can need more work than the level's par. When a level stalls, ask which blocks actually cross the bee's row before sliding pieces just to see what opens up.`,
    ],
    method: `npx tsx scripts/measure/unblock.mts: full search of all ${vUnblock.levels} levels with the game's own slide rules, no randomness.`,
    script: 'scripts/measure/unblock.mts',
    guide: { href: '/guides/unblock', label: 'Guide to par, openings and all 35 levels' },
    values: vUnblock,
  },
  minesweeper: {
    title: `How often logic alone clears this board: ${n(vMines.boardsPerStart)} boards per start`,
    body: [
      `We played ${n(vMines.boardsPerStart)} seeded boards per opening square on this exact ${vMines.size}×${vMines.size} grid with ${vMines.mines} mines. Our test player works out the exact mine probability of every hidden square from the visible numbers and the total mine count, opens only squares that are certainly safe, and guesses the lowest-risk square only when nothing is certain. Opening in a corner, the first click uncovered an open area ${vMines.corner.firstClickOpensPct}% of the time, and ${vMines.corner.noGuessPct}% of boards were cleared without a single guess.`,
      `Opening in the centre, those figures fell to ${vMines.center.firstClickOpensPct}% and ${vMines.center.noGuessPct}%, because a centre square has eight neighbours that must all be clear before the board opens up. Even with exact logic the win rate was ${vMines.corner.winPct}% from the corner and ${vMines.center.winPct}% from the centre, and when a guess could not be avoided the player still won ${vMines.corner.winWhenGuessPct}% of those boards from the corner. Start in a corner, and when you are stuck, compare probabilities instead of picking the square that merely feels safe.`,
    ],
    method: `npx tsx scripts/measure/minesweeper.mts: ${n(vMines.boardsPerStart)} seeded boards from the corner and from the centre, real game engine.`,
    script: 'scripts/measure/minesweeper.mts',
    guide: { href: '/guides/minesweeper', label: 'Guide to first clicks and forced guesses' },
    values: vMines,
  },
  yahtzee: {
    title: `Three bots, ${n(vYacht.games)} games each: where the points come from`,
    body: [
      `We played ${n(vYacht.games)} seeded games of this exact scorecard with three fixed bots, each using the same dice code as the page. A bot that rolls once and takes whichever box scores most averaged ${vYacht.oneRoll.mean} points and earned the upper-section bonus in ${vYacht.oneRoll.upperBonusPct}% of games. Spending every reroll on the most common face raised the average to ${vYacht.chaseKind.mean} and filled the five-of-a-kind box in ${vYacht.chaseKind.fiveKindPct}% of games, yet only ${vYacht.chaseKind.over200Pct}% of those games reached 200.`,
      `A situational bot, which chases straights while those boxes are open and compares each box against a typical value before scoring it, averaged ${vYacht.situational.mean} with a median of ${vYacht.situational.median}, and ${vYacht.situational.over200Pct}% of its games reached 200 or more. It scored five of a kind less often than the chaser (${vYacht.situational.fiveKindPct}%), so that box is not where most points come from. The upper bonus stayed rare for all three bots, ${vYacht.situational.upperBonusPct}% at most, which leaves room for a player who plans the top section on purpose.`,
    ],
    method: `npx tsx scripts/measure/yahtzee.mts: ${n(vYacht.games)} games per bot, engine seeds 20261009 upward, real game engine.`,
    script: 'scripts/measure/yahtzee.mts',
    guide: { href: '/guides/yahtzee-300000-games-three-strategies', label: 'Full write-up of the three-bot experiment' },
    values: vYacht,
  },
  snake: {
    title: 'Two autopilots, one extra check: what keeps a snake alive',
    body: [
      `We let two simple autopilots play this exact ${vSnake.grid}×${vSnake.grid} board, using the page's own movement and food code. The first chases the food along the shortest route and only refuses a square that would end the game on the spot. Over ${vSnake.chaseGames} seeded games it averaged ${vSnake.chase.meanScore} points (median ${vSnake.chase.medianScore}, best ${vSnake.chase.maxScore}) and passed 50 in ${vSnake.chase.over50Pct}% of games.`,
      `The second autopilot is identical except for one check: before each turn it counts the empty squares it could still reach from the new head and rejects any turn that leaves fewer squares than the snake is long. Over ${vSnake.spaceGames} seeded games that single check lifted the average to ${vSnake.space.meanScore} points (median ${vSnake.space.medianScore}, best ${vSnake.space.maxScore}), and ${vSnake.space.over50Pct}% of its games passed 50. Its runs lasted ${n(vSnake.space.meanTicks)} moves on average against ${vSnake.chase.meanTicks} for the plain chaser. Before turning toward the food, look at how much open space you are leaving behind; in these runs that habit was worth about three times the score.`,
    ],
    method: `npx tsx scripts/measure/snake.mts: ${vSnake.chaseGames} games for the chaser and ${vSnake.spaceGames} for the space check (fewer, because its games run long), seeds from 1.`,
    script: 'scripts/measure/snake.mts',
    values: vSnake,
  },
  reversi: {
    title: 'The computer against itself: corners decide most games',
    body: [
      `We set the computer's two levels against each other through this page's own move code. Across ${vReversi.mixedGames} games with colours alternated, the stronger level, which searches three moves ahead and weights corners heavily, won ${vReversi.hardWinPct}% and finished ahead by ${vReversi.hardMeanMargin} discs on average, holding ${vReversi.hardMeanCorners} of the four corners per game.`,
      `We then played ${n(vReversi.easyGames)} games of the lighter level, which picks any legal move, against itself. The side that moves first won ${vReversi.easyDarkWinPct}% of those games and ${vReversi.easyTiePct}% ended level, so moving first gives no clear edge. Games averaged ${vReversi.easyMeanMoves} moves before neither side could play. Corners stood out: when one side ended with more corners than the other, that side won ${vReversi.cornerLeadWinPct}% of the time. A corner disc can never be flipped, so it anchors whole edges. Against either level, accept a smaller disc count early if it keeps the squares next to an empty corner free, and take a corner whenever one is offered.`,
    ],
    method: `npx tsx scripts/measure/reversi.mts: ${vReversi.mixedGames} games between the two levels (a small sample, since the stronger level searches every move) and ${n(vReversi.easyGames)} games of the lighter level, seeds from 7.`,
    script: 'scripts/measure/reversi.mts',
    values: vReversi,
  },
  'plop-landing': {
    title: 'How far a steady hand gets you: three simulated players',
    body: [
      `We ran ${vPlop.games} seeded games per bot through this game's own jump, wind and island code. Each bot knows the right moment to release the gauge but misses it by a steady timing error. With an error of about 20 milliseconds, close to a very practised player, the median run reached ${vPlop.jitter20.medianIslands} islands, one run in ten stopped by island ${vPlop.jitter20.p10}, and a median run lasted ${vPlop.jitter20.medianSec} seconds.`,
      `Doubling the error to 40 milliseconds, roughly an average player, cut the median to ${vPlop.jitter40.medianIslands} islands. An 80-millisecond error, closer to a casual first try, cut it to ${vPlop.jitter80.medianIslands}, with a median run of ${vPlop.jitter80.medianSec} seconds. Perfect landings next to the flower stayed between ${vPlop.jitter80.perfectPct}% and ${vPlop.jitter40.perfectPct}% of all landings for every bot, so a larger timing error showed up as more missed jumps rather than fewer flower landings. All three bots passed the first five islands in ${vPlop.jitter80.reach5Pct}% of runs. Practise one steady release rhythm: consistency moved the result far more than any single lucky landing.`,
    ],
    method: `npx tsx scripts/measure/plop-landing.mts: ${vPlop.games} games per bot with 20, 40 and 80 ms timing error, runs capped at 80 islands.`,
    script: 'scripts/measure/plop-landing.mts',
    values: vPlop,
  },
  'fence-garden': {
    title: `All ${vFence.gardens} gardens, solved and tested by two automatic players`,
    body: [
      `We checked all ${vFence.gardens} gardens in this set with the game's own solver and two automatic players. The solver confirms that every garden needs ${vFence.minTurnsLow} or ${vFence.minTurnsHigh} turns at minimum, matching the turn counts shown in the game for ${vFence.pinnedMinMatches} of ${vFence.gardens}, and each garden allows two spare turns beyond that.`,
      `A player that hops and fences at random, while never cutting a flower off from Mallang, fenced a garden in only ${vFence.randomMeanPct}% of ${vFence.trials} tries on average, never above ${vFence.randomMaxPct}% on any garden, and stayed under 5% on ${vFence.gardensRandomUnder5} of ${vFence.gardens}. A greedier player that looks one move ahead and closes the most open sides around burrs in Mallang's patch did better, at ${vFence.greedyMeanPct}% on average, but even its best garden came in at ${vFence.greedyMaxPct}%. Closing the nearest gap is not a plan here. Before you hop, trace the path each burr could take into Mallang's patch, then decide which side has to close last and work backwards from it.`,
    ],
    method: `npx tsx scripts/measure/fence-garden.mts: solver on all ${vFence.gardens} gardens, ${vFence.trials} tries per garden for each automatic player, seeds from 11.`,
    script: 'scripts/measure/fence-garden.mts',
    guide: { href: '/guides/fence-garden', label: 'Guide to solving from the last fence' },
    values: vFence,
  },
  'sprout-sums': {
    title: `Every board in the ${vSprout.poolSize}-day pool, worked out exactly`,
    body: [
      `We worked through all ${vSprout.poolSize} boards in this game's daily pool with its own solver, so these figures are exact rather than sampled. Each bed has ${vSprout.vines} possible vines of three touching pots. Guessing blindly with three leaves to spare, the chance of finding every vine is ${vSprout.k2.randomClearPct}% on a two-vine day, ${vSprout.k3.randomClearPct}% on a three-vine day and ${vSprout.k4.randomClearPct}% on a four-vine day.`,
      `Tapping vines in a fixed order without doing the sums cleared ${vSprout.k2.blindTapPct}% of boards on every day type, so the leaves do their job. Working the sums one vine at a time in reading order always succeeds, but slowly: the median is ${vSprout.k2.greedyMedianChecks}, ${vSprout.k3.greedyMedianChecks} and ${vSprout.k4.greedyMedianChecks} vines checked for two, three and four-vine days, and one four-vine board in ten needs ${vSprout.k4.greedyP90Checks} of the ${vSprout.vines}. Jump vines, where the water hops between two pots that do not touch, made up ${vSprout.k2.jumpSolutionPct}% to ${vSprout.k3.jumpSolutionPct}% of the answers, so do not skip them. Start from pots whose tags move the Start number toward the Bloom number, and you will check far fewer vines.`,
    ],
    method: `npx tsx scripts/measure/sprout-sums.mts: exact count over all ${vSprout.poolSize} daily boards with the game's solver, no sampling.`,
    script: 'scripts/measure/sprout-sums.mts',
    guide: { href: '/guides/sprout-sums', label: 'Guide to finding every vine without guessing' },
    values: vSprout,
  },
}

export const measuredScriptUrl = (m: MeasuredBlock) => REPO_BLOB + m.script
