import { GARDEN_ORIGINALS } from './gardenRollout'

// 홈페이지 카드 + 게임별 비주얼 아이덴티티(레트로 네온). registry(SEO/게임로직)와 분리.
// accent는 globals.css의 --neon-* 토큰 키. category는 홈 필터 탭.

export type NeonAccent =
  | 'cyan'
  | 'magenta'
  | 'lime'
  | 'amber'
  | 'purple'
  | 'blue'
  | 'red'
  | 'green'

export type GameCategory = 'Puzzle' | 'Arcade' | 'Classic' | 'Skill'

// 언어독립 조작 글리프(DOMAIN.md P3 잔여 항목) — 글로벌·모바일 낯선 유저가 텍스트 없이도
// "이걸 어떻게 조작하는지" 즉시 이해하게 한다. registry.ts의 howToPlay 원문(게임별 실제
// 조작 설명, 이미 정확함)을 근거로 89종 전부 분류 — 애매한 카드류(솔리테어 계열)는
// 실제 컴포넌트의 이벤트 핸들러(onClick vs onDragStart)까지 확인해서 정했다.
export type ControlScheme = 'arrows' | 'tap' | 'type' | 'drag' | 'point'

export const CONTROL_GLYPH: Record<ControlScheme, { icon: string; label: string }> = {
  arrows: { icon: '↑↓←→', label: 'Arrow keys' },
  tap: { icon: '👆', label: 'Tap or click' },
  type: { icon: '⌨️', label: 'Type' },
  drag: { icon: '✋', label: 'Drag' },
  // 🖱️(마우스 이모지)는 브라우저/폰트 환경에 따라 빈 사각형으로 깨져서 렌더링 확인 중
  // 발견(스크린샷 검증) — 이모지 대신 플레인 유니코드 화살표(arrows와 같은 계열, 폰트
  // 의존성 없음)로 대체.
  point: { icon: '↔', label: 'Move mouse/finger' },
}

export interface GameMeta {
  icon: string // 이모지
  accent: NeonAccent
  category: GameCategory
  /** 매일 같은 판이 주어지는 Daily 모드가 있는 게임. 홈의 Daily 필터가 이걸 읽는다. */
  daily?: true
  /**
   * 데일리가 된 뒤 '오늘의 스포트라이트' 후보로 들어가는 날짜 'YYYY-MM-DD'(UTC, #314). 이 날짜 전의 선정은 바뀌지 않는다.
   * 2026-12-02 이후 `daily: true`를 다는 게임은 반드시 적는다 — **머지 예정일 + 2일 이상**(어제 본 '내일의 스포트라이트'
   * 예고·오늘 선정이 그대로 남게). 없으면 스포트라이트 후보에서 빠지고 spotlight 테스트가 실패한다.
   * 그 전부터 데일리였던 33개(spotlight.ts FOUNDING_SPOTLIGHT_POOL)에는 달지 않는다.
   */
  dailySince?: string
  /** 추가된 날짜 'YYYY-MM-DD'(UTC). 최근이면 홈 'New games' 행 + NEW 뱃지(자동 만료). */
  addedDate?: string
  /** 홈 최상단 '최신 출시' 카드용 커버(16:9, public/ 아래 경로). 없으면 아이콘 그라데이션 카드. 새 게임은 Gemini로 만들어 넣는다(docs/team/GEMINI.md). */
  cover?: string
  /** 엄선(Featured) — 잘 만든/찾는 게임. 홈 최상단 Featured 레일 + 추천 가중. 첫인상=체류. */
  featured?: true
  /** 주 조작 방식(최대 2개, 우선순위 순). ObjectiveBanner가 아이콘으로 표시. */
  controls?: ControlScheme[]
  /**
   * 승리 조건이 없는 게임(끝없는 런/스코어 어택 — 판이 '끝날' 뿐 이기거나 지지 않음).
   * recordResult가 won을 무시하고 중립 완주로 기록하며(analytics 'finish'), 개인 기록
   * 패널은 Win %를 숨기고, Champion(승수) 목표는 이 게임들의 stats를 세지 않는다.
   */
  endless?: true
}

export const gameMeta: Record<string, GameMeta> = {
  '2048': { icon: '🔢', accent: 'amber', category: 'Puzzle', featured: true, controls: ['arrows'] },
  '2048-animals': { icon: '🐾', accent: 'lime', category: 'Puzzle', controls: ['arrows'] },
  snake: { icon: '🐍', accent: 'green', category: 'Arcade', featured: true, daily: true, cover: '/art/snake-cover.webp', controls: ['arrows'], endless: true },
  minesweeper: { icon: '💣', accent: 'red', category: 'Puzzle', featured: true, controls: ['tap'] },
  'memory-game': { icon: '🧠', accent: 'purple', category: 'Skill', controls: ['tap'] },
  'typing-test': { icon: '⌨️', accent: 'cyan', category: 'Skill', controls: ['type'], endless: true },
  // Falling Blocks 오늘의 화단(#422 B1 EPOCH 12-17): Play next 첫 칸·스포트라이트 편입 dailySince 12-19(#704 B2, D-1209-06 — 12-18까지 선정 변화 0).
  tetris: { icon: '🧱', accent: 'blue', category: 'Arcade', featured: true, cover: '/art/tetris-cover.webp', controls: ['arrows'], endless: true, daily: true, dailySince: '2026-12-19' },
  'sliding-puzzle': { icon: '🔀', accent: 'cyan', category: 'Puzzle', controls: ['tap', 'arrows'] },
  breakout: { icon: '🧱', accent: 'magenta', category: 'Arcade', controls: ['point', 'arrows'] },
  'word-guess': { icon: '🔤', accent: 'lime', category: 'Puzzle', daily: true, controls: ['type'] },
  'tic-tac-toe': { icon: '⭕', accent: 'cyan', category: 'Classic', controls: ['tap'] },
  'reaction-time': { icon: '⚡', accent: 'amber', category: 'Skill', controls: ['tap'], endless: true },
  'connect-four': { icon: '🔴', accent: 'red', category: 'Classic', controls: ['tap'] },
  hangman: { icon: '🔡', accent: 'purple', category: 'Puzzle', controls: ['tap', 'type'] },
  simon: { icon: '🎵', accent: 'magenta', category: 'Skill', controls: ['tap'], endless: true },
  'whack-a-mole': { icon: '🔨', accent: 'lime', category: 'Arcade', controls: ['tap'], endless: true },
  'aim-trainer': { icon: '🎯', accent: 'red', category: 'Skill', controls: ['tap'], endless: true },
  sudoku: { icon: '9️⃣', accent: 'blue', category: 'Puzzle', controls: ['tap', 'type'] },
  'rock-paper-scissors': { icon: '✊', accent: 'amber', category: 'Classic', controls: ['tap'] },
  pong: { icon: '🏓', accent: 'cyan', category: 'Arcade', controls: ['point', 'arrows'] },
  'lights-out': { icon: '💡', accent: 'amber', category: 'Puzzle', controls: ['tap'] },
  mastermind: { icon: '🎨', accent: 'purple', category: 'Puzzle', controls: ['tap'] },
  'bubble-shooter': { icon: '🫧', accent: 'cyan', category: 'Arcade', controls: ['point', 'tap'] },
  nonogram: { icon: '🖼️', accent: 'blue', category: 'Puzzle', controls: ['tap'] },
  sokoban: { icon: '📦', accent: 'amber', category: 'Puzzle', controls: ['arrows'] },
  'dots-and-boxes': { icon: '⬜', accent: 'magenta', category: 'Classic', controls: ['tap'] },
  flappy: { icon: '🐤', accent: 'lime', category: 'Arcade', controls: ['tap'], endless: true },
  checkers: { icon: '⚫', accent: 'red', category: 'Classic', controls: ['tap'] },
  maze: { icon: '🌀', accent: 'green', category: 'Puzzle', controls: ['arrows'] },
  'number-memory': { icon: '🔟', accent: 'purple', category: 'Skill', controls: ['type'], endless: true },
  'word-search': { icon: '🔍', accent: 'cyan', category: 'Puzzle', controls: ['drag'] },
  reversi: { icon: '🔵', accent: 'green', category: 'Classic', controls: ['tap'] },
  'gem-match': { icon: '💎', accent: 'magenta', category: 'Puzzle', controls: ['tap', 'drag'], endless: true },
  'space-shooter': { icon: '🚀', accent: 'purple', category: 'Arcade', controls: ['arrows', 'tap'], endless: true },
  'tower-stack': { icon: '🗼', accent: 'amber', category: 'Arcade', controls: ['tap'], endless: true },
  prospector: { icon: '⛏️', accent: 'amber', category: 'Skill', controls: ['tap'] },
  'zero-hour': { icon: '⏳', accent: 'red', category: 'Puzzle', controls: ['tap'], endless: true },
  overload: { icon: '⚡', accent: 'magenta', category: 'Puzzle', controls: ['tap'] },
  ricochet: { icon: '↗️', accent: 'cyan', category: 'Puzzle', daily: true, controls: ['tap'] },
  stackpot: { icon: '🪙', accent: 'amber', category: 'Arcade', daily: true, controls: ['tap'], endless: true },
  flywheel: { icon: '🎡', accent: 'lime', category: 'Skill', controls: ['tap'], endless: true },
  ripple: { icon: '🌊', accent: 'cyan', category: 'Arcade', controls: ['tap'], endless: true },
  ticker: { icon: '📈', accent: 'green', category: 'Skill', controls: ['tap'] },
  overfold: { icon: '📄', accent: 'purple', category: 'Puzzle', daily: true, controls: ['tap'] },
  splice: { icon: '✂️', accent: 'cyan', category: 'Puzzle', daily: true, controls: ['tap'] },
  quarry: { icon: '🔦', accent: 'blue', category: 'Puzzle', daily: true, controls: ['tap'], endless: true },
  latch: { icon: '🪝', accent: 'cyan', category: 'Skill', controls: ['tap'], endless: true },
  decant: { icon: '🧪', accent: 'magenta', category: 'Puzzle', daily: true, controls: ['tap'] },
  backspace: { icon: '⏪', accent: 'red', category: 'Arcade', controls: ['arrows', 'tap'], endless: true },
  duplex: { icon: '🪞', accent: 'blue', category: 'Puzzle', daily: true, controls: ['arrows'] },
  overdub: { icon: '🥁', accent: 'lime', category: 'Skill', controls: ['tap'], endless: true },
  pinwheel: { icon: '🌀', accent: 'purple', category: 'Puzzle', controls: ['tap'] },
  cleave: { icon: '⚖️', accent: 'amber', category: 'Puzzle', controls: ['tap'], endless: true },
  umbra: { icon: '🌑', accent: 'purple', category: 'Skill' , addedDate: '2026-07-16', controls: ['tap'], endless: true },
  fuse: { icon: '🧨', accent: 'red', category: 'Puzzle' , addedDate: '2026-07-16', controls: ['tap'], endless: true },
  polytap: { icon: '🥁', accent: 'cyan', category: 'Skill' , addedDate: '2026-07-16', controls: ['tap'], endless: true },
  deepdive: { icon: '🤿', accent: 'cyan', category: 'Skill', daily: true , addedDate: '2026-07-17', controls: ['tap', 'arrows'] },
  sonar: { icon: '📡', accent: 'blue', category: 'Puzzle', daily: true , addedDate: '2026-07-17', controls: ['tap'] },
  handful: { icon: '🧺', accent: 'lime', category: 'Arcade', daily: true , addedDate: '2026-07-17', controls: ['tap', 'arrows'], endless: true },
  flapjack: { icon: '🥞', accent: 'cyan', category: 'Puzzle', daily: true , addedDate: '2026-07-18', controls: ['tap'] },
  interlock: { icon: '⛓️', accent: 'magenta', category: 'Puzzle', daily: true , addedDate: '2026-07-18', controls: ['tap'] },
  clusters: { icon: '🔠', accent: 'lime', category: 'Puzzle', daily: true , addedDate: '2026-07-19', featured: true, controls: ['tap'] },
  quadle: { icon: '🔡', accent: 'cyan', category: 'Puzzle', daily: true, addedDate: '2026-07-20', featured: true, controls: ['type'] },
  equate: { icon: '🔢', accent: 'purple', category: 'Puzzle', daily: true, addedDate: '2026-07-20', featured: true, controls: ['type'] },
  reactor: { icon: '⚡', accent: 'green', category: 'Arcade', addedDate: '2026-07-20', featured: true, controls: ['tap'], endless: true },
  solitaire: { icon: '🃏', accent: 'green', category: 'Classic', addedDate: '2026-07-20', featured: true, controls: ['tap'] },
  freecell: { icon: '🎴', accent: 'cyan', category: 'Classic', addedDate: '2026-07-20', controls: ['tap'] },
  spider: { icon: '🕷️', accent: 'purple', category: 'Classic', addedDate: '2026-07-20', controls: ['tap'] },
  pyramid: { icon: '🔺', accent: 'amber', category: 'Classic', addedDate: '2026-07-20', controls: ['tap'] },
  tripeaks: { icon: '⛰️', accent: 'green', category: 'Classic', addedDate: '2026-07-20', controls: ['tap'] },
  mahjong: { icon: '🐉', accent: 'red', category: 'Puzzle', addedDate: '2026-07-20', featured: true, controls: ['tap'] },
  chess: { icon: '♟️', accent: 'cyan', category: 'Classic', addedDate: '2026-07-20', featured: true, controls: ['tap'] },
  'golf-solitaire': { icon: '⛳', accent: 'green', category: 'Classic', addedDate: '2026-07-20', controls: ['tap'] },
  dominoes: { icon: '🎲', accent: 'amber', category: 'Classic', addedDate: '2026-07-20', controls: ['tap'] },
  jigsaw: { icon: '🧩', accent: 'magenta', category: 'Puzzle', addedDate: '2026-07-21', featured: true, controls: ['tap'] },
  'yukon-solitaire': { icon: '🃏', accent: 'blue', category: 'Classic', addedDate: '2026-07-21', controls: ['tap'] },
  gomoku: { icon: '⚫', accent: 'cyan', category: 'Classic', addedDate: '2026-07-22', controls: ['tap'] },
  flow: { icon: '🔗', accent: 'cyan', category: 'Puzzle', addedDate: '2026-07-23', featured: true, controls: ['drag'] },
  unblock: { icon: '🚗', accent: 'red', category: 'Puzzle', addedDate: '2026-07-23', featured: true, daily: true, controls: ['drag'] },
  yahtzee: { icon: '🎲', accent: 'amber', category: 'Classic', addedDate: '2026-07-23', featured: true, controls: ['tap'], endless: true },
  mancala: { icon: '🪙', accent: 'lime', category: 'Classic', addedDate: '2026-07-23', featured: true, controls: ['tap'] },
  battleship: { icon: '🚢', accent: 'blue', category: 'Classic', addedDate: '2026-07-24', featured: true, controls: ['tap'] },
  kakuro: { icon: '🧮', accent: 'blue', category: 'Puzzle', addedDate: '2026-07-29', controls: ['tap', 'type'] },
  beatline: { icon: '🎧', accent: 'magenta', category: 'Skill', addedDate: '2026-08-04', featured: true, daily: true, controls: ['tap'] },
  skew: { icon: '📐', accent: 'lime', category: 'Puzzle', addedDate: '2026-08-04', controls: ['tap'], endless: true },
  turntile: { icon: '🔄', accent: 'purple', category: 'Puzzle', addedDate: '2026-08-04', daily: true, controls: ['tap'] },
  stakehouse: { icon: '🏺', accent: 'amber', category: 'Arcade', addedDate: '2026-08-10', controls: ['tap'] },
  grasp: { icon: '🤏', accent: 'red', category: 'Skill', addedDate: '2026-08-10', daily: true, controls: ['tap'] },
  countcircle: { icon: '💺', accent: 'blue', category: 'Arcade', addedDate: '2026-08-10', controls: ['tap'], endless: true },
  offbeat: { icon: '🔇', accent: 'magenta', category: 'Skill', addedDate: '2026-08-10', controls: ['tap'], endless: true },
  hogline: { icon: '🥌', accent: 'blue', category: 'Puzzle', addedDate: '2026-08-10', daily: true, controls: ['drag', 'arrows'] },
  prismbox: { icon: '🌈', accent: 'lime', category: 'Puzzle', addedDate: '2026-08-10', daily: true, controls: ['tap', 'arrows'] },
  gravwell: { icon: '🪐', accent: 'purple', category: 'Puzzle', addedDate: '2026-08-10', daily: true, controls: ['drag', 'arrows'] },
  loopgrid: { icon: '🔁', accent: 'cyan', category: 'Puzzle', addedDate: '2026-08-10', daily: true, controls: ['tap'] },
  bisect: { icon: '✂️', accent: 'magenta', category: 'Skill', addedDate: '2026-08-10', controls: ['tap'], endless: true },
  slotter: { icon: '🎰', accent: 'amber', category: 'Skill', addedDate: '2026-08-11', controls: ['tap', 'arrows'], endless: true },
  carousel: { icon: '🎠', accent: 'blue', category: 'Puzzle', addedDate: '2026-08-11', controls: ['tap', 'arrows'], endless: true },
  gridlock: { icon: '🚦', accent: 'red', category: 'Arcade', addedDate: '2026-08-11', controls: ['arrows'], endless: true },
  bearing: { icon: '🧭', accent: 'amber', category: 'Puzzle', addedDate: '2026-08-11', daily: true, controls: ['tap', 'arrows'] },
  strata: { icon: '🧊', accent: 'cyan', category: 'Puzzle', addedDate: '2026-08-19', daily: true, controls: ['tap', 'arrows'] },
  bankshot: { icon: '🎱', accent: 'green', category: 'Puzzle', addedDate: '2026-08-19', daily: true, controls: ['drag', 'arrows'] },
  'morse-relay': { icon: '📡', accent: 'red', category: 'Skill', addedDate: '2026-08-19', controls: ['tap'], endless: true },
lagline: { icon: '⏳', accent: 'purple', category: 'Arcade', addedDate: '2026-10-09', controls: ['arrows', 'tap'] },
'acorn-hop': { icon: '🐿️', accent: 'amber', category: 'Arcade', addedDate: '2026-11-17', cover: '/art/acorn-hop-cover.webp', daily: true, controls: ['tap', 'arrows'], endless: true },
'slime-slide': { icon: '🌼', accent: 'cyan', category: 'Puzzle', addedDate: '2026-11-20', cover: '/art/slime-slide-cover.webp', daily: true, controls: ['drag'] },
'plop-landing': { icon: '🫧', accent: 'magenta', category: 'Skill', addedDate: '2026-11-17', cover: '/art/plop-landing-cover.webp', daily: true, controls: ['tap'], endless: true },
recoil: { icon: '🚀', accent: 'cyan', category: 'Skill', addedDate: '2026-10-09', daily: true, controls: ['point', 'drag', 'arrows'] },
hunch: { icon: '🃏', accent: 'purple', category: 'Puzzle', addedDate: '2026-10-09', daily: true, controls: ['tap', 'arrows'] },
fizzbeat: { icon: '🥁', accent: 'lime', category: 'Skill', addedDate: '2026-10-10', controls: ['tap', 'arrows'], endless: true },
siteswap: { icon: '🤹', accent: 'lime', category: 'Skill', addedDate: '2026-10-10', endless: true, controls: ['tap', 'type'] },
shadowfit: { icon: '🧊', accent: 'cyan', category: 'Puzzle', addedDate: '2026-10-10', cover: '/art/shadowfit-cover.webp', endless: true, controls: ['arrows', 'tap', 'drag'] },
slosh: { icon: '🥛', accent: 'blue', category: 'Skill', addedDate: '2026-10-10', cover: '/art/slosh-cover.webp', controls: ['arrows', 'tap'] },
polarity: { icon: '🧲', accent: 'magenta', category: 'Arcade', addedDate: '2026-10-10', cover: '/art/polarity-cover.webp', controls: ['tap'], endless: true },
// 꽃담 정원 오늘의 정원(#333): EPOCH 12-10, 스포트라이트 편입 dailySince 12-16(허브 회의 5회차 — 머지 12-10 + 2 이상, 12-15까지 선정 변화 0).
'fence-garden': { icon: '🌷', accent: 'lime', category: 'Puzzle', addedDate: '2026-12-01', daily: true, dailySince: '2026-12-16', controls: ['tap', 'drag'] },
'garden-turf': { icon: '🌱', accent: 'green', category: 'Classic', addedDate: '2026-12-03', cover: '/art/garden-turf-cover.webp', controls: ['tap', 'drag'] },
// Sprout Sums(#388): 공개 PR-B 머지 12-03(오너 '오늘 오후 공개') → dailySince = 머지일 + 2(12-05). 머지가 늦어지면 함께 미룬다.
'sprout-sums': { icon: '🪴', accent: 'lime', category: 'Puzzle', addedDate: '2026-12-03', daily: true, dailySince: '2026-12-05', controls: ['tap', 'drag'] },
// Sunflower Drop(#655, D-1212-03 — #421 시제품의 공개판): addedDate = 실제 공개일 12-14(리뷰 #665 ①, 홈 'New' 칸 21일 창·NEW 뱃지의 기준).
// 홈 New 칸은 #549 꽃담 덮어쓰기(~12-16 KST) 동안 꽃담 — #649 머지 뒤엔 sunflower-drop. NEW 뱃지·GameNav 새 게임 우선은 12-14부터.
'sunflower-drop': { icon: '🌻', accent: 'amber', category: 'Skill', addedDate: '2026-12-14', cover: '/art/sunflower-drop-cover.webp', controls: ['drag'] },
// Moss Isle(#680, D-1214-01 — 신작 2번째): addedDate = 공개일 12-19(홈 New 칸 21일 창·NEW 뱃지의 기준). addedDate는 미래 날짜를 거르지 않으므로
// 이 줄이 든 PR은 12-19 10:07 KST 전에 머지하지 않는다(카드 일정). 오늘의 판(UTC 날짜 시드 30개)이 있어 daily, dailySince = 머지 예정일 + 2(12-21) —
// 머지가 늦어지면 addedDate·dailySince를 함께 미룬다(Sprout Sums #388 규칙).
'moss-isle': { icon: '🍄', accent: 'lime', category: 'Puzzle', addedDate: '2026-12-19', daily: true, dailySince: '2026-12-21', cover: '/art/moss-isle-cover.webp', controls: ['drag', 'tap'] },
'halve-it': { icon: '✂️', accent: 'amber', category: 'Puzzle', addedDate: '2026-12-26', daily: true, dailySince: '2027-01-01', controls: ['drag', 'arrows'] },
'true-hue': { icon: '🎨', accent: 'amber', category: 'Puzzle', addedDate: '2026-12-27', daily: true, dailySince: '2027-01-02', controls: ['drag', 'arrows'] },
'dead-level': { icon: '⚖️', accent: 'amber', category: 'Puzzle', addedDate: '2026-12-27', daily: true, dailySince: '2027-01-03', controls: ['drag', 'arrows'] },
'tile-bloom': { icon: '🌸', accent: 'amber', category: 'Puzzle', addedDate: '2026-12-27', daily: true, dailySince: '2027-01-04', controls: ['drag', 'arrows'] },
'nectar-pour': { icon: '🧪', accent: 'amber', category: 'Puzzle', addedDate: '2026-12-27', daily: true, dailySince: '2027-01-05', controls: ['tap', 'arrows'] },
'petal-stack': { icon: '🍃', accent: 'amber', category: 'Puzzle', addedDate: '2026-12-27', daily: true, dailySince: '2027-01-06', controls: ['tap', 'arrows'] },
'meadow-peaks': { icon: '⛰️', accent: 'amber', category: 'Classic', addedDate: '2026-12-27', daily: true, dailySince: '2027-01-07', controls: ['tap', 'arrows'] },
'nonogram-bloom': { icon: '🌺', accent: 'amber', category: 'Puzzle', addedDate: '2026-12-27', daily: true, dailySince: '2027-01-08', controls: ['drag', 'tap', 'arrows'] },
'vine-link': { icon: '🌿', accent: 'amber', category: 'Puzzle', addedDate: '2026-12-27', daily: true, dailySince: '2027-01-09', controls: ['drag', 'tap', 'arrows'] },
'honeycomb-hexa': { icon: '🍯', accent: 'amber', category: 'Puzzle', addedDate: '2026-12-27', daily: true, dailySince: '2027-01-10', controls: ['drag', 'tap', 'arrows'] },
'dewdrop-pop': { icon: '💧', accent: 'amber', category: 'Arcade', addedDate: '2026-12-27', daily: true, dailySince: '2027-01-11', controls: ['drag', 'tap', 'arrows'] },
'bloom-cascade': { icon: '🌸', accent: 'amber', category: 'Puzzle', addedDate: '2026-12-27', daily: true, dailySince: '2027-01-12', controls: ['drag', 'tap', 'arrows'] },
'botanical-mahjong': { icon: '🀄', accent: 'amber', category: 'Puzzle', addedDate: '2026-12-27', daily: true, dailySince: '2027-01-13', controls: ['tap', 'arrows'] },
'meadow-freecell': { icon: '🃏', accent: 'amber', category: 'Classic', addedDate: '2026-12-27', daily: true, dailySince: '2027-01-14', controls: ['drag', 'tap', 'arrows'] },
'spider-bloom': { icon: '🕷️', accent: 'amber', category: 'Classic', addedDate: '2026-12-27', daily: true, dailySince: '2027-01-15', controls: ['drag', 'tap', 'arrows'] },
'meadow-sudoku': { icon: '🌿', accent: 'amber', category: 'Puzzle', addedDate: '2026-12-27', daily: true, dailySince: '2027-01-16', controls: ['tap', 'arrows', 'type'] },
'clover-klondike': { icon: '🍀', accent: 'amber', category: 'Classic', addedDate: '2026-12-27', daily: true, dailySince: '2027-01-17', controls: ['drag', 'tap', 'arrows'] },
'meadow-2048': { icon: '🌼', accent: 'amber', category: 'Puzzle', addedDate: '2026-12-27', daily: true, dailySince: '2027-01-18', controls: ['arrows', 'drag'] },
}

export const CATEGORIES: GameCategory[] = ['Puzzle', 'Arcade', 'Classic', 'Skill']

/** 승리 조건 없는(endless) 게임인가 — gameMeta.endless. 미등록 slug는 false. */
export function isEndless(slug: string): boolean {
  return gameMeta[slug]?.endless === true
}

export const DEFAULT_META: GameMeta = { icon: '🎮', accent: 'cyan', category: 'Arcade' }

// accent 키 → globals.css의 --neon-* CSS 변수. 인라인 color로 넣어
// .neon-box / .neon-text 가 currentColor 로 발광하도록 한다.
export const ACCENT_VAR: Record<NeonAccent, string> = {
  cyan: 'var(--neon-cyan)',
  magenta: 'var(--neon-magenta)',
  lime: 'var(--neon-lime)',
  amber: 'var(--neon-amber)',
  purple: 'var(--neon-purple)',
  blue: 'var(--neon-blue)',
  red: 'var(--neon-red)',
  green: 'var(--neon-green)',
}

export function accentVar(accent: NeonAccent): string {
  return ACCENT_VAR[accent]
}

/** 같은 세계관('노을 정원')을 공유하는 오리지널 게임: 제목·틀·강조색을 통일한다.
 *  정원 틀 배치 적용(R7) 목록은 ./gardenRollout.ts(GARDEN_BATCHES). */
export const GARDEN_GAMES: ReadonlySet<string> = new Set(GARDEN_ORIGINALS)
