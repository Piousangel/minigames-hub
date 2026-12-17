/**
 * 게임 페이지 측정 블록(`<section data-measured>`, #493 · D-1206-01 조건 ②).
 * 수치는 그 게임 엔진을 실제로 돌린 결정적 측정(src/lib/measure/*, 래퍼 scripts/measure/<slug>.mts)의 출력을
 * 스냅숏(measured.snapshot.json, 값 + sha256)으로 저장한 것이고, 본문은 그 값만 끼워 쓴다.
 * - 갱신: `pnpm measure:write [slug…]`(스크립트로만, 손편집 금지 — 해시가 잡는다)
 * - 빠른 대조(pnpm test): measured.test.ts — 본문 values = 스냅숏, 해시 일치
 * - 재측정 대조(pnpm measure:check, CI 별도 잡): scripts/measure/check.mts — 측정 함수 재실행 = 스냅숏, 다르면 exit 1
 * 규약: 본문 120~200단어 영어, 원작명·상표명 0, 과장 0. 렌더는 GamePageLayout의 About section 안.
 * 독자용 글(method 포함)에 셸 명령·스크립트 경로·내부 도구 이름 0(#644, D-1212-01). 재현 명령은 각 스크립트 머리 주석에 둔다.
 */

import snapshot from './measured.snapshot.json'

export interface MeasuredBlock {
  /** 블록 소제목(h3) */
  title: string
  /** 측정 결과 문단(영어) */
  body: string[]
  /** 상위 20 보강 문단(#493 남은 일 1, 선택) — body와 같은 측정 값만 쓴다. body + detail ≥300단어 */
  detail?: string[]
  /** 측정 방법 한 줄(독자용 평문) — `[data-method]`로 렌더. 셸 명령·경로는 쓰지 않는다(#644) — 재현 명령은 script 파일 머리 주석 */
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
const vFleet = S['battleship'].values
const vWord = S['word-guess'].values
const vSudoku = S['sudoku'].values
const vFlow = S['flow'].values
const vMahjong = S['mahjong'].values
const vClusters = S['clusters'].values
const vBisect = S['bisect'].values
const vQuarry = S['quarry'].values
const vBeat = S['beatline'].values
const vMorse = S['morse-relay'].values
const vReactor = S['reactor'].values
const vTtt = S['tic-tac-toe'].values
const vLights = S['lights-out'].values
const vMem = S['memory-game'].values
const vHang = S['hangman'].values
const vAcorn = S['acorn-hop'].values
const vOver = S['overload'].values
const vRico = S['ricochet'].values
const vCount = S['countcircle'].values
const vAnimals = S['2048-animals'].values
const vBubble = S['bubble-shooter'].values
const vChess = S['chess'].values
const vSlime = S['slime-slide'].values
const cellName = (rc: string) => {
  const [r, c] = rc.split(',').map(Number)
  return `row ${r + 1}, column ${c + 1}`
}

const n = (x: number) => x.toLocaleString('en-US')

export const MEASURED: Record<string, MeasuredBlock> = {
  '2048': {
    title: `What ${n(v2048.games)} simulated games per strategy show`,
    body: [
      `We ran ${n(v2048.games)} seeded games of this exact board for each of three fixed move rules, using the same tile-spawn code the page runs. Pressing a legal direction at random averaged ${n(v2048.random.meanScore)} points over ${v2048.random.meanMoves} moves, and only ${v2048.random.reach256}% of those games ever built a 256 tile. A strict corner rule (down first, then left, then right, and up only when nothing else moves) more than doubled that to ${n(v2048.corner.meanScore)} points, with ${v2048.corner.reach256}% of games reaching 256 and ${v2048.corner.reach512}% reaching 512.`,
      `A snake-weighted player, which scores the board each move would leave by a snake-shaped weighting toward the bottom-left corner plus a bonus for empty squares but never considers where the next tile will land, lifted the average to ${n(v2048.snake.meanScore)} points (median ${n(v2048.snake.medianScore)}) and the 512 rate to ${v2048.snake.reach512}%. Even so, only ${v2048.snake.reach1024}% of those games touched 1024, and ${v2048.snake.reach2048}% reached the 2048 tile. Corner discipline is the cheapest large gain, but the title tile needs planning around the next tile, which no single-step rule provides.`,
    ],
    detail: [
      `Smaller numbers from the same runs explain the gap. The corner rule was forced to press up only ${v2048.corner.upPerGame} times per game on average and the snake-weighted player ${v2048.snake.upPerGame} times, against ${v2048.random.upPerGame} for the random presser, so under both rules the biggest tile almost never left its corner. Across every move, ${v2048.snake.fourSpawnPct}% of new tiles were 4s and the rest 2s, so about one spawn in ten arrives already doubled and can take a square you meant to merge into. Most runs still stopped well short of the title tile. The most common final top tile was ${v2048.random.endTileMode} for the random presser (${v2048.random.endTileModePct}% of its games), ${v2048.corner.endTileMode} for the corner rule (${v2048.corner.endTileModePct}%) and ${v2048.snake.endTileMode} for the snake-weighted player (${v2048.snake.endTileModePct}%). The first real wall is turning a 256 into a 512 while the rest of the board is crowded, so keep the row beside your corner tile in descending order and every merge will have a partner waiting.`,
    ],
    method: `We played ${n(v2048.games)} games per rule on the page's own move and tile-spawn code, with the same fixed random seeds for every rule and separate from the larger study in the strategy guide.`,
    script: 'scripts/measure/2048.mts',
    guide: { href: '/guides/2048', label: 'Strategy guide with deeper lookahead tests' },
    values: v2048,
  },
  tetris: {
    title: 'Measured from the engine: piece order, speed and scoring',
    body: [
      `We measured the piece sequence and speed curve straight from this game's engine. Over ${n(vTetris.spawns)} pieces dropped in one seeded session, the long four-cell bar never stayed away for more than ${vTetris.maxIGap} pieces in a row, and on average ${vTetris.meanIGap} other pieces fell between two bars. That ceiling comes from how the engine deals shapes: all seven appear once per shuffled set, so a long wait is always followed by a bar soon after. The S and Z shapes never arrived more than ${vTetris.maxSZRun} times in a row.`,
      `Speed changes the game more than luck does. A piece takes ${vTetris.fallSecLevel1} seconds from spawning to locking on the floor at level 1 (18 rows of falling plus the lock tick), ${vTetris.fallSecLevel5} seconds at level 5 and ${vTetris.fallSecLevel10} seconds at level 10. Scoring rewards patience: at level 1 a single line pays ${vTetris.singleL1} points, while four lines at once pay ${n(vTetris.fourLineL1)}, which is ${vTetris.fourLineL1 / (4 * vTetris.singleL1)} times as much as four separate singles. Keeping one column open for the bar is worth it early, while the stack is low and the fall is slow.`,
    ],
    detail: [
      `The same engine gives a few more anchors. At level 1 a double pays ${vTetris.doubleL1} points and a triple ${vTetris.tripleL1}, so each extra line in one clear is worth more than the one before. Every value scales with the level: at level 5 a single pays ${vTetris.singleL5} and four lines pay ${n(vTetris.fourLineL5)}. The fall keeps speeding up until level ${vTetris.floorLevel}, where a row takes ${vTetris.floorMs} milliseconds and a full drop from spawn to lock (18 rows plus the lock tick) about ${vTetris.fallSecFloor} seconds; after that it stops getting faster. A new level starts every 10 lines, so that ceiling arrives after ${(vTetris.floorLevel - 1) * 10} cleared lines. Clearing four lines at a time does not change that pace, because the level follows lines cleared, not points scored, so bigger clears buy score without speeding the fall. The supply of shapes is exactly even over a long session: each of the seven appeared ${n(vTetris.pieceCountMin)} times in the ${n(vTetris.spawns)} pieces we dropped. Waiting for one particular shape is therefore a short gamble at worst, while a ragged stack costs more time at every level you climb, so keep the surface flat and save the risky plays for the slow early levels.`,
    ],
    method: `We dropped ${n(vTetris.spawns)} pieces in one session from a fixed random seed, then read the fall speed and the points for each clear straight from the game's own rules.`,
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
    detail: [
      `The seven newest levels, ${vUnblock.newestFrom} to ${vUnblock.levels}, were measured the same way. Between them they reach ${n(vUnblock.newestPositions)} positions, each starts with ${vUnblock.newestBlocksMin} to ${vUnblock.newestBlocksMax} blocks on the board, and only ${vUnblock.newestOptimalOpeningPct}% of their legal first moves keep a shortest solution, below the ${vUnblock.optimalOpeningPct}% figure for the whole set. The worst position reachable in any of them is ${vUnblock.newestWorstMax} moves from solved. They also sit on the recommended path rather than off to the side, and five of the seven come within its first ten stops, so anyone who follows the Next button meets these tighter openings early. Across all ${vUnblock.levels} levels, ${vUnblock.worstOverTwicePar} contain reachable positions at least twice their par away from a solved board. That is why a run that has drifted well past par is usually cheaper to restart than to repair: from the far corners of those levels, even perfect play needs more moves than solving from the start.`,
    ],
    method: `A computer search tried every possible slide on all ${vUnblock.levels} levels with the game's own slide rules; nothing is random, so every count is exact.`,
    script: 'scripts/measure/unblock.mts',
    guide: { href: '/guides/unblock', label: `Guide to par, openings and all ${vUnblock.levels} levels` },
    values: vUnblock,
  },
  minesweeper: {
    title: `How often logic alone clears this board: ${n(vMines.boardsPerStart)} boards per start`,
    body: [
      `We played ${n(vMines.boardsPerStart)} seeded boards per opening square on this exact ${vMines.size}×${vMines.size} grid with ${vMines.mines} mines. Our test player works out the exact mine probability of every hidden square from the visible numbers and the total mine count, opens only squares that are certainly safe, and guesses the lowest-risk square only when nothing is certain. Opening in a corner, the first click uncovered an open area ${vMines.corner.firstClickOpensPct}% of the time, and ${vMines.corner.noGuessPct}% of boards were cleared without a single guess.`,
      `Opening in the centre, those figures fell to ${vMines.center.firstClickOpensPct}% and ${vMines.center.noGuessPct}%, because a centre square has eight neighbours that must all be clear before the board opens up. Even with exact logic the win rate was ${vMines.corner.winPct}% from the corner and ${vMines.center.winPct}% from the centre, and when a guess could not be avoided the player still won ${vMines.corner.winWhenGuessPct}% of those boards from the corner. Start in a corner, and when you are stuck, compare probabilities instead of picking the square that merely feels safe.`,
    ],
    method: `We generated ${n(vMines.boardsPerStart)} boards for each opening square, corner and centre, with fixed random seeds and the page's own mine-placement and reveal code.`,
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
    detail: [
      `Box by box, the same ${n(vYacht.games)} games show where the situational bot finds its edge. It filled the large straight in ${vYacht.situational.largeStraightPct}% of games, against ${vYacht.chaseKind.largeStraightPct}% for the bot that only chases matching faces, and the full house in ${vYacht.situational.fullHousePct}% against ${vYacht.chaseKind.fullHousePct}%. It also left fewer boxes at zero, ${vYacht.situational.zeroBoxes} per game against ${vYacht.chaseKind.zeroBoxes}. The one-roll bot shows the other side of the same lesson: it filled the large straight in ${vYacht.oneRoll.largeStraightPct}% of games just by taking one whenever it appeared, yet still left ${vYacht.oneRoll.zeroBoxes} boxes at zero per game. The upper section averaged ${vYacht.situational.upperAvg} points for the situational bot and ${vYacht.chaseKind.upperAvg} for the chaser, both well short of the 63 needed for the bonus, which is why the bonus stayed rare for every bot. Taking a straight when the dice offer one and keeping the scorecard free of zeros adds more over a game than any single lucky roll.`,
    ],
    method: `Each bot played ${n(vYacht.games)} games on the page's own dice code with fixed random seeds, a smaller rerun of the 100,000-games-per-bot study in the full write-up.`,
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
    detail: [
      `The same runs show where the time goes. The plain chaser spent ${vSnake.chase.movesPerFood} moves per piece of food and the space-checking autopilot ${vSnake.space.movesPerFood}, because it often takes the long way round to keep an escape route open. That detour is the price of survival, and the score shows it is worth paying: the longest space-checking run filled ${vSnake.space.maxFillPct}% of the ${vSnake.grid}×${vSnake.grid} board with snake, against ${vSnake.chase.maxFillPct}% for the best plain chase. The endings differ as well. Only ${vSnake.chase.wallDeathPct}% of plain chases ended at a wall, and the rest ran into their own body, while ${vSnake.space.wallDeathPct}% of the space-checking runs ended at a wall once the board was too full to keep every option open. If you copy one habit, check the free space behind a turn before the distance to the food; the autopilot that did so survived ${(vSnake.space.meanTicks / vSnake.chase.meanTicks).toFixed(1)} times as many moves.`,
    ],
    method: `The plain chaser played ${vSnake.chaseGames} games and the space-checking autopilot ${vSnake.spaceGames} (fewer, because its games run much longer), with food placed from fixed random seeds.`,
    script: 'scripts/measure/snake.mts',
    values: vSnake,
  },
  reversi: {
    title: 'The computer against itself: corners decide most games',
    body: [
      `We set the easiest and hardest of the computer's three levels against each other through this page's own move code. Across ${vReversi.mixedGames} games with colours alternated, Hard, which searches three moves ahead and weights corners heavily, won ${vReversi.hardWinPct}% and finished ahead by ${vReversi.hardMeanMargin} discs on average, holding ${vReversi.hardMeanCorners} of the four corners per game.`,
      `We then played ${n(vReversi.easyGames)} games of Easy, which picks any legal move, against itself. The side that moves first won ${vReversi.easyDarkWinPct}% of those games and ${vReversi.easyTiePct}% ended level, so moving first gives no clear edge. Games averaged ${vReversi.easyMeanMoves} moves before neither side could play. Corners stood out: when one side ended with more corners than the other, that side won ${vReversi.cornerLeadWinPct}% of the time. A corner disc can never be flipped, so it anchors whole edges. Against any level, accept a smaller disc count early if it keeps the squares next to an empty corner free, and take a corner whenever one is offered.`,
    ],
    detail: [
      `Easy's ${n(vReversi.easyGames)} self-play games also show how little the disc count means early on. After ${vReversi.midPly} moves, the side with more discs went on to win only about half the time: in ${vReversi.midLeaderNotWinPct}% of those games the midgame leader lost or tied. Discs change hands in large blocks right up to the end, so a big lead at move ${vReversi.midPly} is mostly a count of discs the other side can still flip. Winners finished with ${vReversi.meanWinnerDiscs} of the 64 discs on average, a clear but not crushing majority. In ${vReversi.passGamesPct}% of games at least one side had no legal move and had to pass, which usually happens when one player holds the edges and the other has nowhere safe left to play. Only ${vReversi.earlyEndPct}% of games ended with empty squares still on the board, so nearly every game runs to a full board and the last few moves are worth counting with care. Together with the corner figures above, the practical rule is to judge a position by stable discs and safe replies rather than by the running score: fewer, well-placed discs and more options for your next move usually beat a large but fragile lead. Hard's habit of taking corners, measured above, is the same idea applied from the opening onward.`,
    ],
    method: `Easy and Hard played ${vReversi.mixedGames} games against each other (a small sample, because Hard searches before every move), plus ${n(vReversi.easyGames)} games of Easy against itself, all from fixed seeds. Medium, which looks one move ahead, was not part of these runs.`,
    script: 'scripts/measure/reversi.mts',
    values: vReversi,
  },
  'plop-landing': {
    title: 'How far a steady hand gets you: three simulated players',
    body: [
      `We ran ${vPlop.games} seeded games per bot through this game's own jump, wind and island code. Each bot knows the right moment to release the gauge but misses it by a steady timing error. With an error of about 20 milliseconds, close to a very practised player, the median run reached ${vPlop.jitter20.medianIslands} islands, one run in ten stopped by island ${vPlop.jitter20.p10}, and a median run lasted ${vPlop.jitter20.medianSec} seconds.`,
      `Doubling the error to 40 milliseconds, roughly an average player, cut the median to ${vPlop.jitter40.medianIslands} islands. An 80-millisecond error, closer to a casual first try, cut it to ${vPlop.jitter80.medianIslands}, with a median run of ${vPlop.jitter80.medianSec} seconds. Perfect landings next to the flower stayed between ${vPlop.jitter80.perfectPct}% and ${vPlop.jitter40.perfectPct}% of all landings for every bot, so a larger timing error showed up as more missed jumps rather than fewer flower landings. All three bots passed the first five islands in ${vPlop.jitter80.reach5Pct}% of runs. Practise one steady release rhythm: consistency moved the result far more than any single lucky landing.`,
    ],
    method: `Each of the three simulated players, missing the ideal release by about 20, 40 or 80 milliseconds, made ${vPlop.games} seeded runs, and every run stopped at 80 islands.`,
    script: 'scripts/measure/plop-landing.mts',
    values: vPlop,
  },
  'fence-garden': {
    title: `All ${vFence.gardens} gardens, solved and tested by two automatic players`,
    body: [
      `We checked all ${vFence.gardens} gardens in this set with the game's own solver and two automatic players. The solver confirms that every garden needs ${vFence.minTurnsLow} or ${vFence.minTurnsHigh} turns at minimum, matching the turn counts shown in the game for ${vFence.pinnedMinMatches} of ${vFence.gardens}, and each garden allows two spare turns beyond that.`,
      `A player that hops and fences at random, while never cutting a flower off from Mallang, fenced a garden in only ${vFence.randomMeanPct}% of ${vFence.trials} tries on average, never above ${vFence.randomMaxPct}% on any garden, and stayed under 5% on ${vFence.gardensRandomUnder5} of ${vFence.gardens}. A greedier player that looks one move ahead and closes the most open sides around burrs in Mallang's patch did better, at ${vFence.greedyMeanPct}% on average, but even its best garden came in at ${vFence.greedyMaxPct}%. Closing the nearest gap is not a plan here. Before you hop, trace the path each burr could take into Mallang's patch, then decide which side has to close last and work backwards from it.`,
    ],
    method: `The game's own solver checked all ${vFence.gardens} gardens, then each automatic player tried every garden ${vFence.trials} times with fixed random seeds.`,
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
    method: `The game's own solver worked through all ${vSprout.poolSize} boards in the daily pool, so these are exact counts rather than a sample.`,
    script: 'scripts/measure/sprout-sums.mts',
    guide: { href: '/guides/sprout-sums', label: 'Guide to finding every vine without guessing' },
    values: vSprout,
  },
  battleship: {
    title: 'Where ships sit and how long the computer takes to find them',
    body: [
      `We let the computer clear ${vFleet.games} seeded random fleets at each setting, using this page's own placement and targeting code, with nobody shooting back. On Normal it needed ${vFleet.byLevel.normal.mean} shots on average (median ${vFleet.byLevel.normal.median}) to sink all ${vFleet.fleetCells} ship squares on the 100-square grid, and on Hard it needed ${vFleet.byLevel.hard.mean} (median ${vFleet.byLevel.hard.median}, one game in ten above ${vFleet.byLevel.hard.p90}). Random placement does not spread ships evenly: a centre square held part of a ship ${vFleet.occupancyPct.centre}% of the time, the ring just inside the edge ${vFleet.occupancyPct.ring2}%, an edge square ${vFleet.occupancyPct.edge}% and a corner only ${vFleet.occupancyPct.corner}%.`,
      `Placement style changes how long Hard takes. In a separate run of the same size, it averaged ${vFleet.strongestVsRandom.mean} shots against random fleets. Fleets placed entirely on the outer rim held out longest, at ${vFleet.strongestVsRim.mean} shots (median ${vFleet.strongestVsRim.median}), while fleets with no two ships touching fell slightly faster, at ${vFleet.strongestVsApart.mean}. When you place your own ships, the rim buys a few extra turns; when you hunt, start near the centre, where ships sit most often.`,
    ],
    detail: [
      `Two more measurements fill in the picture. Fleets built so that every ship touches another took Hard ${vFleet.strongestVsTouching.mean} shots on average, almost exactly what random fleets took (${vFleet.strongestVsRandom.mean}), so clustering your ships neither helps nor hurts against it. Normal needed ${vFleet.byLevel.normal.p90} shots or more in one game out of ten, against ${vFleet.byLevel.hard.p90} for Hard. Hard's slowest games also differed by placement: one game in ten passed ${vFleet.strongestVsApart.p90} shots against fleets kept apart and ${vFleet.strongestVsRim.p90} against fleets on the rim. When Hard played Hard over ${vFleet.games} seeded games, the side that fired first won ${vFleet.hardFirstMoverWinPct}% of the time, a modest edge for an otherwise even contest. Ships cover ${vFleet.fleetCells} of the 100 squares, so most shots in any game are misses. Once you hit a ship, finish it before you return to searching, because the centre-heavy odds above only describe squares you know nothing about yet.`,
    ],
    method: `The computer cleared ${vFleet.games} seeded fleets for each setting and placement style, a smaller sample than the 2,000 per setting in the strategy guide.`,
    script: 'scripts/measure/battleship.mts',
    guide: { href: '/guides/battleship', label: 'Guide to placement and search patterns' },
    values: vFleet,
  },
  'word-guess': {
    title: `Every accepted opener scored against all ${vWord.answers} answers`,
    body: [
      `We scored all ${n(vWord.accepted)} words this game accepts as a first guess against all ${vWord.answers} words on its answer list, using its own colour rules. The strongest opener by this measure is ${vWord.best.word.toUpperCase()}: after it, ${vWord.best.expLeft} possible answers remain on average, and never more than ${vWord.best.worst}. SLATE ranks ${vWord.slate.rank} (${vWord.slate.expLeft} left on average) and CRANE ranks ${vWord.crane.rank} (${vWord.crane.expLeft}). AUDIO, a popular vowel-heavy opener, ranks ${vWord.audio.rank} of ${n(vWord.accepted)}, leaving ${vWord.audio.expLeft} answers on average and up to ${vWord.audio.worst}.`,
      `We then played every answer to the end. A casual player who always guesses some word that fits every clue so far won ${vWord.casualSlate.winPct}% of ${n(vWord.casualSlate.games)} games in ${vWord.casualSlate.avg} guesses on average when opening with SLATE, and ${vWord.casualAudio.winPct}% in ${vWord.casualAudio.avg} when opening with AUDIO. A careful player who picks, among fitting words, the one that splits the remaining answers best won ${vWord.plannerBest.winPct}% in ${vWord.plannerBest.avg} guesses after opening with ${vWord.best.word.toUpperCase()}. Vowels alone are not enough; common consonants such as R, T, S and L narrow the list faster.`,
    ],
    method: `Every accepted opener was scored exactly against the whole answer list and played out against every answer; the casual player used 20 fixed random seeds.`,
    script: 'scripts/measure/word-guess.mts',
    guide: { href: '/guides/word-guess-best-opening-words', label: 'Full write-up on the best opening words' },
    values: vWord,
  },
  sudoku: {
    title: `${vSudoku.puzzlesPerLevel} puzzles per level, solved the way a person would`,
    body: [
      `We generated ${vSudoku.puzzlesPerLevel} seeded puzzles at each level with this page's own generator and solved each one with a step-by-step solver that applies human techniques in order of difficulty, recording the hardest step each puzzle needed. Easy puzzles start with ${vSudoku.easy.givens} clues, Medium with ${vSudoku.medium.givens} and Hard with ${vSudoku.hard.givens}. On Easy, ${vSudoku.easy.nakedSinglesOnlyPct}% of puzzles fell to naked singles alone, where a square has only one possible digit left. On Medium that figure was ${vSudoku.medium.nakedSinglesOnlyPct}%, and ${vSudoku.medium.hiddenSinglePct}% needed at least one hidden single, where a digit fits only one square in a row, column or box.`,
      `Hard is a different puzzle. Only ${vSudoku.hard.nakedSinglesOnlyPct}% could be finished with naked singles, ${vSudoku.hard.hiddenSinglePct}% had hidden singles as their hardest step (${vSudoku.hard.meanHiddenSingles} of them per puzzle on average), and ${vSudoku.hard.needsMorePct}% could not be finished with any technique up to naked triples. If you stall on Hard, scan each box for a digit that fits only one square before you start filling in pencil marks.`,
    ],
    method: `We generated ${vSudoku.puzzlesPerLevel} puzzles per level with the game's own generator and fixed seeds, then solved each one with human techniques, easiest first.`,
    script: 'scripts/measure/sudoku.mts',
    guide: { href: '/guides/sudoku', label: 'Guide to the techniques each level needs' },
    values: vSudoku,
  },
  flow: {
    title: `All ${vFlow.levels} levels searched: how many answers each one has`,
    body: [
      `We searched every one of the ${vFlow.levels} levels in this game exhaustively, using its own level data, and counted every way to link all pairs while filling every square. The bank has ${vFlow.bySize['5x5']} levels at 5×5, ${vFlow.bySize['6x6']} at 6×6 and ${vFlow.bySize['7x7']} at 7×7. ${vFlow.uniqueSolutionLevels === 0 ? 'No level has' : `${vFlow.uniqueSolutionLevels} levels have`} a single unique answer: the counts run from ${vFlow.minSolutions} to ${vFlow.maxSolutions} complete solutions, with a median of ${vFlow.medianSolutions}, so a full board with every pair linked is correct even when it differs from someone else's.`,
      `Endpoints sit on the outer border ${vFlow.borderEndpointPct}% of the time, which is why working inward from the walls pays off: a dot on the edge has fewer directions to go, so its pipe is easier to pin down. In ${vFlow.levelsWithTouchingPair} of the ${vFlow.levels} levels at least one colour's two dots touch each other directly; that pair still has to be linked with a pipe of its own, and the two-square link is not always part of an answer: on some boards the pair must loop out to fill squares no other colour can reach. Trace the pipes that hug the walls and corners first, and leave touching pairs and the open middle for last.`,
    ],
    method: `A computer search went through all ${vFlow.levels} levels exhaustively and counted complete solutions up to 10,000 per level; nothing here is random.`,
    script: 'scripts/measure/flow.mts',
    guide: { href: '/guides/flow', label: 'Guide to solving from the edges in' },
    values: vFlow,
  },
  mahjong: {
    title: `${vMahjong.deals} deals, three habits: what actually clears the board`,
    body: [
      `We dealt ${vMahjong.deals} seeded layouts of ${vMahjong.tiles} tiles with this page's own generator, which only deals layouts that can be cleared, and played each to the end with three habits. At the start, ${vMahjong.openingFreeTiles} tiles are free and ${vMahjong.openingPairs} matching pairs are available on average. Taking any available pair cleared ${vMahjong.random.noShuffle.clearedPct}% of deals without shuffling, and always taking the first pair the hint shows cleared only ${vMahjong.hint.noShuffle.clearedPct}%. A planned habit (clear a face when all its remaining copies are free, otherwise take the pair that frees the most new tiles, then prefer higher layers) cleared ${vMahjong.planned.noShuffle.clearedPct}%.`,
      `The three rescue shuffles mattered more than any habit: with them, the same three players cleared ${vMahjong.random.shuffles.clearedPct}%, ${vMahjong.hint.shuffles.clearedPct}% and ${vMahjong.planned.shuffles.clearedPct}% of deals, and planned boards that still got stuck had ${vMahjong.planned.shuffles.tilesLeftWhenStuck} tiles left on average instead of ${vMahjong.planned.noShuffle.tilesLeftWhenStuck}. Every deal can be cleared, so a stuck board comes from earlier choices. Before taking a pair, check whether it frees anything new, and keep your shuffles for when no pair is left.`,
    ],
    method: `We dealt ${vMahjong.deals} seeded layouts per habit, once with shuffles allowed and once without, a smaller sample than the 500 deals in the strategy guide.`,
    script: 'scripts/measure/mahjong.mts',
    guide: { href: '/guides/mahjong', label: 'Guide to safe pairs and shuffles' },
    values: vMahjong,
  },
  clusters: {
    title: `The bank, ${vClusters.days} daily boards and all ${n(vClusters.firstGuesses)} first guesses`,
    body: [
      `We checked this game's whole puzzle bank and its board generator directly. The bank holds ${vClusters.groups} groups, ${vClusters.perTier[0]} at each of four difficulty tiers, and across ${n(vClusters.boards)} seeded boards ${vClusters.onePerTierPct}% drew exactly one group from each tier, so every board has the same spread from plain to tricky. That allows ${n(vClusters.combos)} different combinations of four groups. Over ${vClusters.days} consecutive daily boards, all ${vClusters.groupsUsed} groups appeared, each between ${vClusters.appearMin} and ${vClusters.appearMax} times (median ${vClusters.appearMedian}).`,
      `Repeats are common at short range: ${vClusters.repeatYesterdayPct}% of days shared at least one group with the day before, and ${vClusters.repeatWeekPct}% shared one with the previous seven days, so a group you met recently is a fair first suspect. Guessing blindly is hopeless. Of all ${n(vClusters.firstGuesses)} ways to pick four of the sixteen tiles, only ${vClusters.firstCorrect} are a complete group, and ${vClusters.firstOneAwayPct}% are one tile away. Look for the four tiles that can only belong together before spending a life on a broad category.`,
    ],
    method: `We drew ${n(vClusters.boards)} seeded boards (the strategy guide used 100,000), checked ${vClusters.days} daily boards from 2026-10-09 on, and scored every possible first guess.`,
    script: 'scripts/measure/clusters.mts',
    guide: { href: '/guides/clusters', label: 'Guide to reading the four tiers' },
    values: vClusters,
  },
  bisect: {
    title: 'What a fixed tap rhythm is worth, graded exactly',
    body: [
      `Each round's interval is drawn evenly from ${vBisect.intervals} possible lengths between ${vBisect.minSec} and ${vBisect.maxSec} seconds, so we graded every tap delay against every length with this game's own scoring code. A player who ignores the round and always taps at the same delay earns the most at ${vBisect.bestPtsSec} seconds after the start flash, ${vBisect.bestPts} base points per round on average, and avoids a miss most often at ${vBisect.bestHitSec} seconds (${vBisect.bestHitPct}% of rounds). Tapping at half a second avoids a miss in only ${vBisect.halfSecondHitPct}% of rounds.`,
      `We then played ${n(vBisect.runs)} seeded three-life runs through the real round logic. Tapping exactly ${vBisect.bestPtsSec} seconds after every start flash averaged ${vBisect.steadyAtBest.meanScore} points over ${vBisect.steadyAtBest.meanRounds} rounds, and adding a 10% timing wobble cost little, at ${vBisect.noisy10AtBest.meanScore} points over ${vBisect.noisy10AtBest.meanRounds} rounds. The same wobble around a half-second habit averaged only ${vBisect.noisy10AtHalfSecond.meanScore} points over ${vBisect.noisy10AtHalfSecond.meanRounds} rounds. No round shows its length before your tap is due, so a steady tap near one second is a safer habit than a quick half-second one.`,
    ],
    method: `Every tap delay was graded against every interval length, plus ${n(vBisect.runs)} seeded full runs per rhythm (the strategy guide used 20,000).`,
    script: 'scripts/measure/bisect.mts',
    guide: { href: '/guides/bisect', label: 'Guide to timing the halfway tap' },
    values: vBisect,
  },
  quarry: {
    title: 'Every starting cell played out: which probes catch it fastest',
    body: [
      `Each probe's result is fixed once the quarry's starting cell is known, so we played every possible starting cell with this game's own probe and flee rules instead of sampling. On the ${vQuarry.level1.size}×${vQuarry.level1.size} board, opening in the centre leaves ${vQuarry.level1.centreLeft} possible cells on average, while the best opening probe, at ${cellName(vQuarry.level1.bestOpening)}, leaves only ${vQuarry.level1.bestOpeningLeft}. A simple player who probes the centre and then the first remaining candidate needed ${vQuarry.level1.naive.meanProbes} probes on average and earned three stars from ${vQuarry.level1.naive.threeStarPct}% of starts.`,
      `A player who always picks the probe that splits the remaining candidates most evenly needed ${vQuarry.level1.greedy.meanProbes} probes against a best possible average of ${vQuarry.level1.optimal.meanProbes}, and earned three stars from ${vQuarry.level1.greedy.threeStarPct}% of starts. On the ${vQuarry.level3.size}×${vQuarry.level3.size} board the simple player needed ${vQuarry.level3.naive.meanProbes} probes against ${vQuarry.level3.greedy.meanProbes} for the splitter, and the best opening at ${cellName(vQuarry.level3.bestOpening)} leaves ${vQuarry.level3.bestOpeningLeft} candidates against ${vQuarry.level3.centreLeft} from the centre. Probe near a wall early: a quarry pinned against it has fewer places to run.`,
    ],
    method: 'We played out every possible starting cell on both board sizes with three probing strategies, so there is no sampling and no randomness.',
    script: 'scripts/measure/quarry.mts',
    guide: { href: '/guides/quarry', label: 'Guide to openings and wall pins' },
    values: vQuarry,
  },
  beatline: {
    title: 'How much timing spread a full run can absorb',
    body: [
      `We drove this game's own chart generator and hit judgement with simulated players. A run has ${vBeat.stages} stages rising from ${vBeat.firstBpm} to ${vBeat.lastBpm} beats per minute, with ${vBeat.notes} notes on the seeded chart we checked. A hit within ${vBeat.perfectMs} milliseconds of the line is Perfect and within ${vBeat.goodMs} is Good. Hitting every note Perfect scores ${n(vBeat.allPerfectScore)}, hitting every note Good, just outside the Perfect window, scores only ${n(vBeat.allGoodScore)}, and skipping a single note in the middle of the run costs ${n(vBeat.skipMidCost)} points because it resets the combo.`,
      `Over ${vBeat.runs} seeded runs each, a player whose timing wanders by about 35 milliseconds finished ${vBeat.sigma35.winPct}% of runs, with ${vBeat.sigma35.perfectSharePct}% of hits Perfect. At 50 milliseconds the finish rate fell to ${vBeat.sigma50.winPct}%, and at 65 milliseconds to ${vBeat.sigma65.winPct}%, with runs ending around stage ${vBeat.sigma65.avgStage} on average. A few milliseconds of consistency decide whether a run survives, so practise holding a steady pulse instead of reacting late to each note.`,
    ],
    detail: [
      `The charts change shape as the run goes on. Stage 1 averages ${vBeat.stage1.notes} notes at ${vBeat.stage1.bpm} beats per minute, never closer than ${vBeat.stage1.tightestMs} milliseconds apart, and ${vBeat.stage1.sameLanePct}% of notes repeat the previous lane. Stage 5 packs ${vBeat.stage5.notes} notes at ${vBeat.stage5.bpm} beats per minute, as close as ${vBeat.stage5.tightestMs} milliseconds apart, and only ${vBeat.stage5.sameLanePct}% repeat a lane, so the final stage asks for quick changes between lanes more than quick repeats. It also carries ${(Number(vBeat.stage5.notes) / Number(vBeat.stage1.notes)).toFixed(1)} times as many notes as stage 1, so any weakness in your timing is tested far more often by the end of a run. A tight 20-millisecond player finished ${vBeat.sigma20.winPct}% of runs with ${vBeat.sigma20.perfectSharePct}% of hits Perfect; at 80 milliseconds no run finished and runs ended at stage ${vBeat.sigma80.avgStage} on average. Pressing far too early hurts as well: a single press 150 milliseconds ahead of a note cost ${vBeat.earlyPressLivesLost} lives in our test.`,
    ],
    method: `We played ${vBeat.runs} seeded runs per timing spread (the strategy guide used 1,000), with the spread measured as one standard deviation in milliseconds.`,
    script: 'scripts/measure/beatline.mts',
    guide: { href: '/guides/beatline', label: 'Guide to windows, combos and lives' },
    values: vBeat,
  },
  'morse-relay': {
    title: 'How steady your keying has to be at each level',
    body: [
      `We fed a modelled keyer into this game's own scoring code: every press and gap has its ideal length times a random spread, on a 100-millisecond base unit. At level 1, with a timing tolerance of ${vMorse.level1Tolerance}, a keyer with 10% spread keyed ${vMorse.level1.s10.cleanWordsPct}% of ${vMorse.words} words with no mistakes, a 20% spread managed ${vMorse.level1.s20.cleanWordsPct}%, and a 30% spread only ${vMorse.level1.s30.cleanWordsPct}%. At level 4 the tolerance tightens to ${vMorse.level4Tolerance}, and the same three keyers managed ${vMorse.level4.s10.cleanWordsPct}%, ${vMorse.level4.s20.cleanWordsPct}% and ${vMorse.level4.s30.cleanWordsPct}%, losing ${vMorse.level4.s30.livesLostPerWord} lives per word at the widest spread.`,
      `The first press of each word sets the speed for the rest, so we also tested a keyer with perfect timing except for that first press. At level 1 every word in the level's list still went through cleanly when the first press was anywhere from ${vMorse.firstPressLevel1.low} to ${vMorse.firstPressLevel1.high} times its ideal length; at level 6 that range narrowed to ${vMorse.firstPressLevel6.low} to ${vMorse.firstPressLevel6.high}. Get the opening dot or dash right, then hold the whole word at that same speed.`,
    ],
    method: `We keyed ${vMorse.words} seeded words per level and spread (the strategy guide used 2,000), plus an exact sweep of the first press.`,
    script: 'scripts/measure/morse-relay.mts',
    guide: { href: '/guides/morse-relay', label: 'Guide to keying speed and gaps' },
    values: vMorse,
  },
  reactor: {
    title: `Time to the first Reboot under three buying habits`,
    body: [
      `We ran this game's own production, tapping and purchase code in 100-millisecond steps, with no randomness, to see how long a fresh save takes to earn the ${n(vReactor.threshold)} lifetime charge that unlocks the first Reboot. Tapping three times a second throughout, buying whichever module is cheapest took ${vReactor.cheapestMin} minutes. Buying the module with the lowest price per unit of output, and waiting for it, took ${vReactor.paybackMin} minutes and ended at ${vReactor.paybackEndRate} charge per second against ${vReactor.cheapestEndRate}. Buying only the first module took ${(vReactor.capOnlyMin / 60).toFixed(1)} hours.`,
      `Buying well matters more than tapping: with the price-per-output habit, tapping only until the first purchase and then leaving the game idle still reached the threshold in ${vReactor.paybackIdleMin} minutes. After one Reboot, the cheapest-first and price-per-output habits needed ${vReactor.secondRunCheapestMin} and ${vReactor.secondRunPaybackMin} minutes to earn another ${n(vReactor.threshold)}. At base output, the first level of each of the ${vReactor.modules} modules pays for itself in ${vReactor.firstLevelPaybackSec[0]} to ${vReactor.firstLevelPaybackSec[vReactor.firstLevelPaybackSec.length - 1]} seconds. Before each purchase, compare price divided by output rather than price alone.`,
    ],
    method: 'We stepped the game forward 100 milliseconds at a time for each buying habit and tap rate; nothing is random, so every time is exact.',
    script: 'scripts/measure/reactor.mts',
    guide: { href: '/guides/reactor', label: 'Guide to module payback and Reboots' },
    values: vReactor,
  },
  'tic-tac-toe': {
    title: `All ${n(vTtt.allGames)} possible games, and how each computer level plays`,
    body: [
      `We enumerated every possible game on this board with the page's own move rules: ${n(vTtt.allGames)} distinct games, of which X wins ${n(vTtt.xWins)}, O wins ${n(vTtt.oWins)} and ${n(vTtt.draws)} end in a draw. That count only shows that X has more ways to complete a line; it does not mean the first player wins with good play. We then played ${n(vTtt.randomVsEasy.games)} seeded games as X against each computer level. Moving at random, X beat Easy in ${vTtt.randomVsEasy.winPct}% of games, lost ${vTtt.randomVsEasy.lossPct}% and drew ${vTtt.randomVsEasy.drawPct}%.`,
      `Against Hard the same random X won ${vTtt.randomVsHard.winPct}% of games, losing ${vTtt.randomVsHard.lossPct}% and drawing ${vTtt.randomVsHard.drawPct}%. Playing the best move every turn, X beat Easy in ${vTtt.bestVsEasy.winPct}% of games and drew ${vTtt.bestVsEasy.drawPct}%, while against Hard the game was a draw, because Hard also plays the best move. A loss against Hard therefore always comes from a mistake on your side, and the realistic goal there is a draw. Against Easy, take the centre or a corner and look for a move that creates two threats at once.`,
    ],
    method: `We listed every possible game, then played ${n(vTtt.randomVsEasy.games)} seeded games per matchup; best play against Hard always follows the same line, so that matchup is one game.`,
    script: 'scripts/measure/tic-tac-toe.mts',
    values: vTtt,
  },
  'lights-out': {
    title: `${n(vLights.boards)} boards solved exactly: how short the answer really is`,
    body: [
      `Each new board is made by pressing ${vLights.scramblePresses} random squares on a dark 5×5 grid, so every board can be solved. We generated ${n(vLights.boards)} seeded boards with this game's own code and found every solution by trying all 32 top-row patterns and then chasing lights downward, which is exact on this size. Each board had exactly ${vLights.solutionsPerBoard} solutions. Boards start with ${vLights.meanLit} lights on average, and the shortest solution took ${vLights.meanMinPresses} presses on average, ${vLights.commonMinPresses} most often and never more than ${vLights.maxMinPresses}.`,
      `Because pressing a square twice cancels out, ${vLights.underScramblePct}% of boards could be cleared in fewer presses than were used to scramble them. Chasing alone is not enough: pressing the square below every lit square, row by row from the top, cleared only ${vLights.chaseAlonePct}% of boards outright. On the rest, the pattern left in the bottom row tells you which top-row squares to press before chasing again. If a board is taking more than ${vLights.maxMinPresses} presses, a shorter route exists.`,
    ],
    method: `We generated ${n(vLights.boards)} boards with the game's own scrambler and fixed random seeds, then found every solution of each board exactly.`,
    script: 'scripts/measure/lights-out.mts',
    values: vLights,
  },
  'memory-game': {
    title: 'Three players, three memories: what it costs to forget',
    body: [
      `We dealt ${n(vMem.games)} seeded games of this ${vMem.perfectMoves * 2}-card grid with the page's own shuffle and matching code, played by three automatic players that differ only in memory. A perfect game takes ${vMem.perfectMoves} moves. A player who remembers every card it has seen, and always turns over an unseen card first, finished in ${vMem.perfect.mean} moves on average (median ${vMem.perfect.median}, never worse than ${vMem.perfect.worst}), and ${vMem.perfect.under14Pct}% of its games came in under 14 moves.`,
      `A player who remembers only the last four cards it saw needed ${vMem.recent4.mean} moves on average and got under 14 in just ${vMem.recent4.under14Pct}% of games. With no memory at all, turning over two unseen cards at a time without recalling anything, the average rose to ${vMem.none.mean} moves and the worst game took ${vMem.none.worst}. Most of the gap comes from remembering positions rather than from luck, so name each card and its place as it is shown, and reveal an unseen card before guessing at a half-remembered one.`,
    ],
    method: `Each automatic player played ${n(vMem.games)} deals, shuffled from fixed random seeds by the page's own shuffle and matching code.`,
    script: 'scripts/measure/memory-game.mts',
    values: vMem,
  },
  hangman: {
    title: `Every word in the list played out: ${vHang.words} words, three guessers`,
    body: [
      `We played every one of the ${vHang.words} words in this game's list to the end with its own guessing rules and ${vHang.maxMisses} allowed misses, so these figures are exact. Olive is listed under both Food and Color, so it was played once under each hint. Words run from ${vHang.minLen} to ${vHang.maxLen} letters across ${vHang.categories} categories. Calling letters in a fixed order of common English usage (E, T, A, O, I, N and so on) solved only ${vHang.frequency.winPct}% of games and averaged ${vHang.frequency.meanMisses} misses, because that order ignores everything the board has already revealed.`,
      `Using the board changes everything. A player who keeps track of which listed words still fit the revealed letters and the misses so far, and calls the letter found in the most of them, solved ${vHang.candidates.winPct}% of games with ${vHang.candidates.meanMisses} misses on average. Narrowing the list by the category hint as well cut that to ${vHang.category.meanMisses} misses per game. Read the hint and the word length first, think of words that fit both, and call the letter most of them share.`,
    ],
    method: 'Three guessers played every word in the list to the end, so each figure is an exact count with no randomness involved.',
    script: 'scripts/measure/hangman.mts',
    values: vHang,
  },
  'acorn-hop': {
    title: `Three autopilots, ${vAcorn.runs} runs each: how high a plan gets you`,
    body: [
      `We let three simple autopilots play ${vAcorn.runs} seeded runs each through this game's own physics and world code, which builds every course from its seed alone. The first only reacts to gravity: whenever Tori starts to fall, it fires and kicks back toward the middle of the sky. Its median run reached ${vAcorn.centre.medianHeight} metres, and ${vAcorn.centre.firstRestPct}% of runs got as far as the first mossy rest island. The second does the same until the pouch drops to four acorns, then steers toward the nearest floating acorn above. That lifted the median to ${vAcorn.collector.medianHeight} metres and the rest-island rate to ${vAcorn.collector.firstRestPct}%.`,
      `The third adds one more check before each shot: it traces the next half-second of flight on both sides and avoids the side whose path would clip a bramble or a storm cloud. Its median run climbed to ${vAcorn.careful.medianHeight} metres, one run in ten passed ${vAcorn.careful.p90Height}, and ${vAcorn.careful.firstRestPct}% reached the first rest island. Planning the arc, not tapping faster, made the difference.`,
    ],
    detail: [
      `How the runs ended explains most of that gap. For the gravity-only player, ${vAcorn.centre.brambledPct}% of runs ended in a bramble, ${vAcorn.centre.stormedPct}% in a storm cloud and ${vAcorn.centre.fellPct}% by falling off the bottom. Looking ahead cut bramble endings to ${vAcorn.careful.brambledPct}%, storm endings went up rather than down, from ${vAcorn.centre.stormedPct}% to ${vAcorn.careful.stormedPct}%, and a larger share of careful runs ended by falling (${vAcorn.careful.fellPct}%). Acorn pickups rose from ${vAcorn.centre.meanAcorns} to ${vAcorn.careful.meanAcorns} per run, and the median run lasted ${vAcorn.careful.medianSec} seconds against ${vAcorn.centre.medianSec}. Scores followed: the careful autopilot averaged ${vAcorn.careful.meanScore} points against ${vAcorn.collector.meanScore} for the acorn collector and ${vAcorn.centre.meanScore} for the gravity-only player, since every metre climbed and every star collected along the way adds to the total. Before each tap, glance along the arc Tori is about to fly, not only at the next acorn, and keep enough acorns in the pouch to recover from a dodge.`,
    ],
    method: `Each autopilot made ${vAcorn.runs} runs; every course is built from a fixed random seed and nothing else, so any run can be replayed exactly.`,
    script: 'scripts/measure/acorn-hop.mts',
    values: vAcorn,
  },
  overload: {
    title: `Every opening tap tried on ${vOver.boards} boards per level`,
    body: [
      `We generated ${vOver.boards} seeded boards at three points in the puzzle sequence with this game's own board builder and cascade code, then tried every one of the 36 cells as an opening tap. On board 1 a fresh grid holds ${vOver.level1.meanCritical} cells one charge away from overloading, an average tap sets off a chain of ${vOver.level1.firstTapMeanChain} overloads, and the best tap reaches ${vOver.level1.firstTapBestChain}. A single tap is enough for a Perfect Storm (${vOver.level1.target} overloads) on ${vOver.level1.oneTapStormPct}% of those boards. By board 7 the target rises to ${vOver.level7.target}, the budget falls to ${vOver.level7.taps} taps, the best opening chain averages only ${vOver.level7.firstTapBestChain}, and a one-tap storm exists on ${vOver.level7.oneTapStormPct}% of boards.`,
      `We then played every board to the end twice. Tapping cells at random cleared ${vOver.level1.randomClearPct}% of board-1 grids, ${vOver.level4.randomClearPct}% at board 4 and ${vOver.level7.randomClearPct}% at board 7. Always tapping the cell with the longest immediate chain cleared ${vOver.level1.greedyClearPct}%, ${vOver.level4.greedyClearPct}% and ${vOver.level7.greedyClearPct}%.`,
    ],
    detail: [
      `Those results say two things about how to play. The longest chain right now is a strong habit but not a complete plan: even the greedy player failed on ${(100 - Number(vOver.level7.greedyClearPct)).toFixed(1)}% of board-7 grids. When it did clear a board it needed ${vOver.level1.greedyTapsWhenCleared} taps on board 1 and ${vOver.level7.greedyTapsWhenCleared} on board 7, which leaves only one or two spare taps on later boards. The gap between an average tap and the best tap is also large everywhere: ${vOver.level1.firstTapMeanChain} against ${vOver.level1.firstTapBestChain} overloads on board 1, ${vOver.level4.firstTapMeanChain} against ${vOver.level4.firstTapBestChain} on board 4, and ${vOver.level7.firstTapMeanChain} against ${vOver.level7.firstTapBestChain} on board 7. Taps add charge while a cascade only moves it around, so every tap that falls short of a storm leaves the grid fuller for the next one. Look first for corners and edges sitting one charge short, since they tip with fewer neighbours, and use early taps to build a block of nearly full cells side by side instead of firing the first chain you see. Save the tap that sets the block off for when the chain can plausibly reach the target. The share of boards with a one-tap storm drops from ${vOver.level1.oneTapStormPct}% on board 1 to ${vOver.level4.oneTapStormPct}% by board 4, so a quick scan for an instant storm is worth it early and rarely pays off later.`,
    ],
    method: `We built ${vOver.boards} seeded boards each at boards 1, 4 and 7, tried every opening tap and played each board through twice.`,
    script: 'scripts/measure/overload.mts',
    values: vOver,
  },
  ricochet: {
    title: `All 49 opening shots on ${n(vRico.boards)} boards, and what greed is worth`,
    body: [
      `We built ${n(vRico.boards)} seeded starting boards with this game's own tile generator and fired every one of the 49 tiles on each as an opening shot. An average tap clears ${vRico.meanChain} tiles, ${vRico.singleHopPct}% of taps clear exactly one, and ${vRico.offboardPct}% of chains end with the bolt flying off the edge rather than landing on an empty cell. The best tap on a fresh board clears ${vRico.meanBestChain} tiles on average, and ${vRico.best6Pct}% of boards hold at least one chain of six or more.`,
      `Because a chain of n tiles scores 1 + 2 + … + n points, length matters far more than count. Over ${vRico.runs} seeded sessions of ${vRico.runTaps} taps, always firing the tile with the longest chain averaged ${vRico.longest.meanScore} points, against ${vRico.random.meanScore} for tapping at random, with longest single chains of ${vRico.longest.meanLongest} and ${vRico.random.meanLongest} tiles. Every cleared tile is replaced from above, so a long chain also reshapes a large part of the board for the next shot.`,
    ],
    detail: [
      `Later boards are harder to read. After 40 refills the tile generator favours threes and fours over ones and twos, and on boards built at that stage an average tap clears only ${vRico.lateMeanChain} tiles while the best tap averages ${vRico.lateMeanBestChain}, down from ${vRico.meanChain} and ${vRico.meanBestChain} on a fresh board. Bigger numbers send the bolt farther, so it leaves the 7×7 grid sooner. That makes the opening taps of a session the best moment for long chains, and it makes edges worth watching: a tile near an edge with its arrow pointing outward ends almost any chain that reaches it. Before you tap, follow the arrows two or three hops ahead and prefer a start whose path stays in the middle of the board. A chain of eight is worth 36 points, more than a dozen single-tile taps put together, so a little tracing before each shot pays for itself many times over. In our sessions the longest-chain player's best single chain was only about one tile longer than the random tapper's, yet it scored ${(vRico.longest.meanScore / vRico.random.meanScore).toFixed(1)} times as much, because it found a decent chain on almost every tap instead of relying on one lucky shot.`,
    ],
    method: `We built ${n(vRico.boards)} seeded boards and fired every opening shot on each, then played ${vRico.runs} sessions of ${vRico.runTaps} taps per player.`,
    script: 'scripts/measure/ricochet.mts',
    values: vRico,
  },
  countcircle: {
    title: 'Standing still against sliding away: the count, measured',
    body: [
      `We played ${n(vCount.games)} seeded games with this game's own counting code, which draws every jump size from the seed at the start and nothing else. A player who never moves survived a median of ${vCount.stillMedianSurvived} eliminations (mean ${vCount.stillMeanSurvived}) before the count landed on them, and only ${vCount.stillClearRound1Pct}% of those games got through the first circle of ${vCount.startSeats} seats. Standing still is a losing plan almost from the start.`,
      `A player who slides one seat to the left whenever the pulsing ring lands on them lost ${vCount.escapeDiedPct}% of ${n(vCount.games)} games over ${vCount.escapeRounds} full circles and averaged ${n(vCount.escapeMeanScore)} points. The danger is real but intermittent: across those circles the ring targeted that player at the start of ${vCount.escapeDangerPct}% of countdowns, and in the first, smallest circle at ${vCount.escapeDangerRound1Pct}%.`,
    ],
    detail: [
      `What changes over a run is the pace. The countdown window starts at ${vCount.windowStart} ticks and loses a tick every four eliminations until it bottoms out at ${vCount.windowMin} ticks after ${vCount.windowMinAfter} eliminations, so the same one-seat slide has to happen in less than half the time. Circles also grow by three seats each round, reaching ${vCount.seatsRound10} seats by the tenth, which is why the share of countdowns aimed at you falls as the run goes on: more seats spread the risk. An escape made after being targeted earns a clutch bonus on top of the regular points, so the best runs come from reacting cleanly every time rather than moving early. Keep your eyes on the ring rather than on the count, and move only when it is actually on your seat, because a needless slide can carry you straight into the seat that is about to be eliminated. The still player's numbers show how quickly a small circle closes in: a median of ${vCount.stillMedianSurvived} eliminations is all it takes before the count reaches someone who never moves, while the sliding player faced the ring at the start of roughly one countdown in ${Math.round(100 / Number(vCount.escapeDangerPct))} across the whole run.`,
    ],
    method: `We played ${n(vCount.games)} games per player; every jump size comes from a fixed random seed set at the start, so each game can be replayed exactly.`,
    script: 'scripts/measure/countcircle.mts',
    values: vCount,
  },
  '2048-animals': {
    title: 'The Friend chain and the animal collection, measured',
    body: [
      `This board runs on the same sliding and merging code as the number version, so instead of repeating those results we measured what belongs to this game alone: the Friend chain and the animal collection. We played ${vAnimals.players} simulated players through ${vAnimals.gamesEach} seeded games each, all using a snake-shaped corner strategy that looks one move ahead. The Friend chain grows by one for every merge on consecutive moves, or by two when one slide merges two pairs, and it breaks on the first move without a merge. On ${vAnimals.chainedMovePct}% of moves the chain was already longer than one, the median game's longest chain was ${vAnimals.medianLongestChain}, and the best reached ${vAnimals.maxLongestChain}.`,
      `The collection fills quickly and then slows down. ${vAnimals.lionPlayersPct}% of players met the Lion within ${vAnimals.gamesEach} games, most of them in their very first game, and the Tiger arrived after a median of ${vAnimals.medianGamesToTiger} games (${vAnimals.tigerPlayersPct}% of players). The Bear is the real wall: only ${vAnimals.bearPlayersPct}% of players met it in ${vAnimals.gamesEach} games, and ${vAnimals.dragonPlayersPct}% reached the Dragon.`,
    ],
    detail: [
      `Each player saw ${vAnimals.newFriendsPerPlayer} New friend moments on average across those games, one for every animal met for the first time; after that the collection only grows when a game beats your best animal so far, which is why progress feels fast early and slow later. Reaching the Bear means merging two Tigers, so you need two strong animals side by side in the bottom row while the smaller ones are built up behind them. Long Friend chains come from the same habit: when the board stays sorted, one merge tends to set up the next, and the chain keeps climbing without special effort. Chasing a long chain for its own sake is risky, because the move that extends it is not always the move that keeps your strongest animal in its corner. Treat a growing chain as a sign that your rows are in order, and let the Bear and the Dragon come from patient corner play rather than from a lucky streak. The median longest chain of ${vAnimals.medianLongestChain} also gives a simple check while you play: if your chains keep breaking after two or three merges, the board is scattered and it is time to rebuild a corner.`,
    ],
    method: `We had ${vAnimals.players} simulated players play ${vAnimals.gamesEach} seeded games each, using seeds kept separate from the ones that tested the number version.`,
    script: 'scripts/measure/2048-animals.mts',
    values: vAnimals,
  },
  'bubble-shooter': {
    title: `${vBubble.games} boards, two aiming styles: what clears the ceiling`,
    body: [
      `We dealt ${vBubble.games} seeded boards with this game's own grid, colour picker and shot physics. Each starts with ${vBubble.startBubbles} bubbles in ${vBubble.colors} colours, and a group of ${vBubble.minMatch} or more of one colour pops. Two aiming bots played every board to the end. Firing at a random angle within the launcher's range lost ${vBubble.random.overPct}% of games after ${vBubble.random.meanShots} shots on average, and only ${vBubble.random.scoringShotPct}% of its shots popped anything. A bot that tests ${vBubble.angles} angles before each shot and fires where the most bubbles would pop or fall lasted ${vBubble.greedy.meanShots} shots on average, popped something on ${vBubble.greedy.scoringShotPct}% of them, and cleared the board in ${vBubble.greedy.clearPct}% of games.`,
      `Average scores were ${vBubble.random.meanScore} for random aiming and ${n(vBubble.greedy.meanScore)} for the aiming bot. Bubbles that fall because the bubbles holding them up were popped made up ${vBubble.greedy.dropSharePct}% of the aiming bot's points, even though a popped cluster is only the trigger for them.`,
    ],
    detail: [
      `Even the aiming bot lost ${vBubble.greedy.overPct}% of its games, so looking only one shot ahead is not enough on this board. Roughly two thirds of its shots popped nothing: they added a bubble somewhere and waited, and those waiting shots are where games are won or lost. Every unmatched bubble lowers the stack, and the game ends as soon as a bubble reaches the bottom line, so a shot that cannot pop should at least go where it builds toward a group instead of starting a new island of colour. A fallen bubble scores twice as much as a popped one, which makes small groups sitting under a larger hanging mass the most valuable targets: popping a few bubbles at the neck can bring down many more. The launcher only offers colours that are still on the board, so clearing a whole colour early makes the remaining ones arrive more often and planning easier. Use the side walls too, since a banked shot reaches pockets a straight shot cannot, and the guide line shows where the bubble will stop. Random aiming lasted only ${vBubble.random.meanShots} shots because most of its bubbles landed far from a matching colour, while the aiming bot survived about ${Math.round(Number(vBubble.greedy.meanShots) / Number(vBubble.random.meanShots))} times as many shots simply by matching more often. A shot that matches is worth far more than a hopeful one.`,
    ],
    method: `Each bot played ${vBubble.games} seeded boards, a modest number because the aiming bot test-fires ${vBubble.angles} angles before every shot.`,
    script: 'scripts/measure/bubble-shooter.mts',
    values: vBubble,
  },
  chess: {
    title: 'The move generator and all three computer levels, tested',
    body: [
      `We checked this game's move generator and its three computer levels directly. Counting every legal move sequence from the starting setup gives ${vChess.perft1} after one move, ${vChess.perft2} after two and ${n(vChess.perft3)} after three, the standard reference counts, which confirms that the rules are generated correctly to that depth. Those totals include every capture and check reachable in three moves, so a missing or extra rule would show up as a wrong number. The levels search one, two and three moves ahead. Easy beat a player making random legal moves in ${vChess.easyVsRandom.winPct}% of ${vChess.easyVsRandom.games} games without losing any, Medium beat Easy in ${vChess.mediumVsEasy.winPct}% of ${vChess.mediumVsEasy.games}, and Hard beat Medium in ${vChess.hardVsMedium.winPct}% of ${vChess.hardVsMedium.games}; the rest were draws or reached our limit of 200 half-moves.`,
      `Checkmate came after ${vChess.easyVsRandom.meanMovesToMate} moves on average when Easy beat the random player, ${vChess.mediumVsEasy.meanMovesToMate} when Medium beat Easy, and ${vChess.hardVsMedium.meanMovesToMate} when Hard beat Medium.`,
    ],
    detail: [
      `Two things stand out. Each level is clearly stronger than the one below it, and the lower level did not win a single game in any of these matches, so moving up a level is a real step rather than a cosmetic one. Easy also chooses among several moves that are nearly as good as its best, which is why it sometimes leaves a piece loose that a careful player can take advantage of. Games against stronger opposition also ended sooner: Medium mated Easy in fewer moves than Easy needed against random play, because a side that looks further ahead converts an advantage into a forced finish more quickly. Against Easy, develop your pieces, castle early and look for undefended targets. Against Hard, which sees three moves ahead, check every capture and every check your opponent could make before you commit to a move, since a single unprotected piece is usually found and won. In our ${vChess.hardVsMedium.games} games against Medium, Hard never lost, so even a draw against it is a sign of steady play. Easy, by contrast, needed ${vChess.easyVsRandom.meanMovesToMate} moves on average to finish off random play, which leaves a newer player plenty of time to practise endgames.`,
    ],
    method: `We counted every legal move sequence up to three moves long, then played ${vChess.easyVsRandom.games}, ${vChess.mediumVsEasy.games} and ${vChess.hardVsMedium.games} seeded games per pairing (fewer at higher levels, which search deeper).`,
    script: 'scripts/measure/chess.mts',
    values: vChess,
  },
  'slime-slide': {
    title: 'Random lines against the recommended route, on all six stages',
    body: [
      `We ran today's ${vSlime.stagesCount} stages through this game's own drawing pipeline and physics with two kinds of simulated players. The first draws random lines anywhere on the board, three to five points each, processed exactly as the game would process a real stroke. Out of ${n(vSlime.randomLines)} random lines per stage, only ${vSlime.stages[0].randomPct}% reached the flower on stage 1, and ${vSlime.stages[1].randomPct}%, ${vSlime.stages[2].randomPct}%, ${vSlime.stages[3].randomPct}%, ${vSlime.stages[4].randomPct}% and ${vSlime.stages[5].randomPct}% on stages 2 to 6. Guessing does not work here.`,
      `The second follows the recommended route the game shows after two failed tries, with a hand that wobbles by a set number of pixels at every point. With a 6-pixel wobble it reached the flower in ${vSlime.stages[0].steady6Pct}% of ${vSlime.humanRuns} tries on stage 1 and ${vSlime.stages[4].steady6Pct}% on stage 5, where a teal pad bounces Mallang into a cave. With a 20-pixel wobble those figures were ${vSlime.stages[0].wobbly20Pct}% and ${vSlime.stages[4].wobbly20Pct}%, and stage 4, a bridge from stone steps over a gap, fell from ${vSlime.stages[3].steady6Pct}% to ${vSlime.stages[3].wobbly20Pct}%. On stages 4 and 5 a calm hand matters as much as the right idea, so draw the bridge and the bounce slowly; on the early stages, knowing the shape of the route matters far more than drawing it perfectly.`,
    ],
    method: `We drew ${n(vSlime.randomLines)} random lines and ${vSlime.humanRuns} wobbly tracings per stage from fixed random seeds and ran each through the game's own drawing and physics code.`,
    script: 'scripts/measure/slime-slide.mts',
    values: vSlime,
  },
}

export const measuredScriptUrl = (m: MeasuredBlock) => REPO_BLOB + m.script
