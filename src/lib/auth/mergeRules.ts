/**
 * 동기화 병합 규칙표(#418, 기획 5장) — 키마다 '더 나은 쪽'이 다르다(12-03 키 감사: 시간·수는 낮을수록, 0·MAX_SAFE_INTEGER = 없음,
 * 진행 중 판·버전 짝 키 존재). 원칙: 줄어들지 않음 · 멱등 · 합산 금지. 모르는 값은 '로컬 유지, 없으면 서버 값'.
 *
 * 새 게임이 `best:<slug>`·side 키를 추가하면 이 표에 등록해야 한다 — `mergeRules.test.ts`가 레지스트리 slug 전부와
 * 소스의 키 리터럴 전부를 대조해 빠진 것이 있으면 CI를 깨뜨린다(조용히 '로컬 유지'로 빠지지 않게).
 */

export type Rule =
  | 'max' // 숫자, 높을수록 좋음
  | 'minPositive' // 숫자, 낮을수록 좋음. 0·음수·MAX_SAFE_INTEGER·비숫자 = 기록 없음
  | 'union' // JSON 배열 합집합
  | 'fieldsMax' // JSON 객체의 숫자 필드별 max(누적 카운터 — 중첩 객체도). 합산 금지
  | 'fieldsMin' // JSON 객체의 숫자 필드별 '양수 중 min'(난이도별 최단 시간)
  | 'siteStreak' // site:streak — quest 날짜 합집합으로 bumpStreak 재생
  | 'streak' // DailyStreak 모양(날짜 이력 없음) — 같은 날 max, 다르면 늦은 쪽 + maxStreak max
  | 'dailyScoreMax' // { date, score } — 늦은 날짜, 같은 날은 score 높은 쪽(snake)
  | 'dailyMovesMin' // { date, moves } — 늦은 날짜, 같은 날은 moves 적은 쪽(unblock)
  | 'dailyTurnsMin' // { date, turns } — 늦은 날짜, 같은 날은 turns 적은 쪽(fence-garden, #447). 형식이 틀리면 로컬
  | 'mossIsleDaily' // { date, score, best, status: 'over'|'done' } | { date, status: 'play', angles } — 늦은 날짜, 같은 날 완료>진행, 진행끼리 긴 angles(moss-isle, #710)
  | 'gardenDone' // garden:done — 같은 키는 primary.value 높은 쪽
  | 'gardenStreak' // garden:streak — { last, n }: 두 기기 연속 구간을 이어 붙인다(mergeRuns)
  | 'local' // 형식이 복합(현재 연속·포인터 섞임) — 로컬 유지, 없으면 서버 값
  | 'never' // 동기화하지 않는다(진행 중 판·UI 설정·버전 짝 키)

/** `best:<slug>` 평문(또는 JSON) 기록. 레지스트리의 모든 slug가 여기 있어야 한다. */
export const BEST_SLUG_RULES: Readonly<Record<string, Rule>> = {
  // 높을수록 좋은 정수(점수·도달 레벨·누적 승수). 옛 기기의 {score, daily} JSON은 'max'가 숫자가 아니면 로컬 유지로 떨어진다.
  ...Object.fromEntries(
    (
      '2048 2048-animals snake typing-test tetris breakout bubble-shooter stakehouse flappy space-shooter tower-stack gem-match ' +
      'whack-a-mole simon number-memory latch ripple polytap stackpot flywheel countcircle fuse backspace prospector quarry overload ' +
      'splice overfold ricochet equate quadle clusters solitaire freecell spider pyramid tripeaks yukon-solitaire mahjong golf-solitaire ' +
      'jigsaw yahtzee flow unblock chess gomoku pong kakuro pinwheel overdub cleave umbra bisect gridlock slotter carousel morse-relay ' +
      'fizzbeat hunch slosh recoil offbeat skew lagline shadowfit siteswap polarity sonar bearing plop-landing acorn-hop slime-slide ' +
      'ticker zero-hour beatline loopgrid hogline deepdive strata bankshot turntile prismbox decant gravwell flapjack aim-trainer'
    )
      .split(' ')
      .map((s) => [s, 'max' as Rule]),
  ),
  // 낮을수록 좋음(수·ms·초). 0 = 기록 없음
  'memory-game': 'minPositive',
  'sliding-puzzle': 'minPositive',
  'lights-out': 'minPositive',
  'reaction-time': 'minPositive',
  'word-search': 'minPositive',
  // 난이도별 최단 시간
  sudoku: 'fieldsMin',
  nonogram: 'fieldsMin',
  // 승패 누적 카운터
  'tic-tac-toe': 'fieldsMax',
  'rock-paper-scissors': 'fieldsMax',
  'connect-four': 'fieldsMax',
  'dots-and-boxes': 'fieldsMax',
  reversi: 'fieldsMax',
  mancala: 'fieldsMax',
  dominoes: 'fieldsMax',
  checkers: 'fieldsMax',
  battleship: 'fieldsMax',
  mastermind: 'fieldsMax',
  // { wins, streak } — streak는 현재 연속(패배 시 0)이라 필드 max가 틀린다
  hangman: 'local',
  'word-guess': 'local',
  // 로드 때 save:reactor 점수로 낮아진다 — 짝 없이 올리면 되돌려지고 리더보드 재제출 위험
  reactor: 'never',
  // 점수 체계 v2 버전 키(grasp:scoreVersion 등)가 없는 기기에서 한 번 지워진다 — 옛 점수가 되살아나면 안 된다
  grasp: 'never',
  handful: 'never',
  interlock: 'never',
  // best:<slug> 자체를 쓰지 않는 게임(기록은 side 키에)
  minesweeper: 'local',
  maze: 'local',
  sokoban: 'local',
  duplex: 'local',
  'fence-garden': 'local',
  'garden-turf': 'local',
  'sprout-sums': 'local',
  'sunflower-drop': 'local', // 저장 키 0(#655) — best:<slug>를 쓰지 않는다
  'moss-isle': 'mossIsleDaily', // #680·#710 best:moss-isle = 최근 오늘의 판 완료(4필드) 또는 진행(3필드) — 늦은 날짜, 같은 날 완료>진행, 진행끼리 긴 angles, 완료끼리 로컬 유지
  'halve-it': 'local', // zero custom browser storage keys
  'true-hue': 'local', // zero custom browser storage keys
  'dead-level': 'local', // zero custom browser storage keys
  'tile-bloom': 'local', // zero custom browser storage keys
  'nectar-pour': 'local', // zero custom browser storage keys
  'petal-stack': 'local', // zero custom browser storage keys
  'meadow-peaks': 'local', // zero custom browser storage keys
  'nonogram-bloom': 'local', // zero custom browser storage keys
  'vine-link': 'local', // zero custom browser storage keys
  'honeycomb-hexa': 'local', // zero custom browser storage keys
  'dewdrop-pop': 'local', // zero custom browser storage keys
  'bloom-cascade': 'local', // zero custom browser storage keys
  'botanical-mahjong': 'local', // zero custom browser storage keys
  'meadow-freecell': 'local', // zero custom browser storage keys
  'spider-bloom': 'local', // zero custom browser storage keys
  'meadow-sudoku': 'local', // zero custom browser storage keys
  'clover-klondike': 'local', // zero custom browser storage keys
  'meadow-2048': 'local', // zero custom browser storage keys
}

/** best:<slug>:… side 키와 그 밖의 키 모양. 위에서부터 처음 맞는 것. */
export const KEY_RULES: readonly (readonly [RegExp, Rule])[] = [
  [/^site:streak$/, 'siteStreak'],
  [/^quest:\d{4}-\d{2}-\d{2}$/, 'union'],
  [/^played:all$/, 'union'],
  [/^stats:[a-z0-9-]+$/, 'fieldsMax'],
  [/^garden:done:\d{4}-\d{2}-\d{2}:[a-z0-9-]+$/, 'gardenDone'],
  [/^garden:streak:[a-z0-9-]+$/, 'gardenStreak'],
  [/^best:[a-z0-9-]+:mode$/, 'never'],
  [/^best:[a-z0-9-]+:streak$/, 'streak'],
  [/^best:word-guess:daily$/, 'never'], // 진행 중 판(recorded 플래그)
  [/^best:snake:daily$/, 'dailyScoreMax'],
  [/^best:unblock:daily$/, 'dailyMovesMin'],
  [/^best:(splice|overfold):daily$/, 'local'], // 시드별 맵(fewest* 낮을수록 + MAX_SAFE_INTEGER 센티널 + bestSolution 짝)
  [/^(sonar|recoil|hunch|bearing|beatline|grasp|loopgrid|hogline|deepdive|handful|strata|bankshot|turntile|interlock|prismbox|decant|gravwell|flapjack):daily$/, 'streak'],
  [/^best:minesweeper:time$/, 'minPositive'],
  [/^best:maze:[a-z0-9-]+:bestMs$/, 'minPositive'],
  [/^best:sokoban:lvl\d+$/, 'minPositive'],
  [/^best:duplex:lvl\d+:moves$/, 'minPositive'],
  [/^best:duplex:daily:\d{4}-\d{2}-\d{2}$/, 'minPositive'],
  [/^best:duplex:solved$/, 'union'],
  [/^best:(ricochet:chain|stackpot:combo|prospector:depth)$/, 'max'],
  [/^best:zero-hour:stats$/, 'fieldsMax'], // { score, chain } 둘 다 높을수록
  [/^best:ticker:stats$/, 'local'], // streak(현재 연속) 섞임
  [/^best:overload:boards$/, 'local'], // best 높을수록 + fewestTaps 낮을수록(센티널)
  [/^best:fence-garden:set$/, 'local'], // cur = 열린 판 포인터 — v1(옛 세트), #372 뒤 읽기만
  [/^best:fence-garden:sets$/, 'local'], // v2(#372): 시드에 묶인 기록·열림·안내 표시·legacy — 판별 필드가 섞여 로컬 유지
  [/^best:fence-garden:daily$/, 'dailyTurnsMin'], // { date, turns } 그날 가장 적은 턴(#333 → #447 정식 규칙). 연속은 best:*:streak
  // 접두사 밖 기록 키(#431-L1). 형식: GameKakuro loadTimes · GameJigsaw solvedKey · Game2048 tileKey
  [/^kakuro:times$/, 'fieldsMin'], // { <퍼즐 id>: 초 } — 퍼즐별 최단 시간, 0 = 없음
  [/^jigsaw:solved$/, 'max'], // 푼 퍼즐 수(평문 정수, 누적 카운터 — 합산 금지라 max)
  [/^bestTile:[a-z0-9-]+$/, 'max'], // 2048 테마판 평생 최고 타일(평문 정수, 도감)
]

/**
 * 화이트리스트 밖이라 동기화하지 않는 게임 저장 키 — 일부러 뺀 것을 이유와 함께 적는다(#431-L1).
 * `mergeRules.test.ts`가 소스의 '<slug>:…' 키 리터럴을 훑어, 화이트리스트에 등록되지도 여기 적히지도 않은 키가 있으면 CI를 깨뜨린다.
 */
export const NOT_SYNCED_KEYS: readonly (readonly [RegExp, string])[] = [
  [/^flow:level$/, '지금 열린 레벨 포인터 — 기록은 best:flow(도달 레벨 max)'],
  [/^unblock:progress$/, '{ best, cur } 열린 판 포인터 섞임 — 기록은 best:unblock'],
  [/^(bearing|strata|equate):daily-done$/, '오늘 판 끝냄 표시 — 다른 기기로 옮기면 그 기기의 오늘 판을 막는다'],
  [/^equate:daily-progress$/, '오늘 Daily 첫 판 진행(낸 식·recorded, 카드 755) — 새로고침·Replay 꼼수 방지용 기기별 상태. 선례 best:word-guess:daily도 never'],
  [/^recoil:daily-tried$/, '오늘 판 시도 시드 — 기기별 진행'],
  [/^sprout-sums:daily:v1$/, '오늘 판 진행(실수·시도 순서) — 새로고침 꼼수 방지용 기기별 상태'],
  [/^slime:daily2:\d{4}-\d{2}-\d{2}$/, '하루 판 진행 — 결과는 garden:done'],
  [/^(handful:scoring|grasp:scoreVersion|interlock:scoreVersion)$/, '점수 체계 버전 짝 키 — best:<slug>와 함께 never'],
  [/^(plop:played|sprout-sums:tutorial:v1)$/, '처음 안내(온보딩) 표시 — 기기별 UI'],
  [/^slime:visit$/, '방문 이벤트 중복 방지 — 기기별'],
  [/^save:reactor$/, '진행 중 판 저장'],
  [/^(slime|minigames):muted$/, '소리 설정 — 기기별 UI'],
]

/** 등록된 규칙. 표에 없으면 undefined — 호출부는 'never'로 다룬다(모르는 키는 보내지도 받지도 않는다, #430 리뷰 ①-M1). */
export function registeredRule(key: string): Rule | undefined {
  for (const [re, rule] of KEY_RULES) if (re.test(key)) return rule
  const m = /^best:([a-z0-9-]+)$/.exec(key)
  if (m) return BEST_SLUG_RULES[m[1]]
  return undefined
}

export function ruleFor(key: string): Rule {
  return registeredRule(key) ?? 'never'
}
