// 허브 리디자인 v2 R7(계획서 3장 R7a~f, D7·D8): 113개 게임을 「노을 정원」 틀로 20개씩 옮기는 배치 목록.
//
// - 오리지널 3종 밖의 게임 페이지는 `main[data-world="garden"]`으로 렌더된다(GamePageLayout — R8에서 네온 갈래 삭제).
//   그 스코프 안에서만 --neon-*·--fg 등 토큰을 다시 매핑한다(globals.css 'R7 정원 틀'). 전역 토큰은 그대로.
// - 바깥 틀(제목·목표·리액션·다음 게임·하단 섹션) = 크림·ink, 게임판(`[data-garden-board]`) = 밤 정원 남보라(D8).
// - 배치 순서·선정 이유는 docs/plans/2026-11-19-hub-redesign-v2.md 6장. R7 동안의 되돌리기(slug 1줄 삭제 → 네온 화면)는
//   R8(네온 갈래 삭제)로 없어졌다 — 목록은 이제 '전 게임이 정원 틀 대상인지' 장부(gardenPending)와 e2e·캡처 스크립트용.
// - 선정 규칙(R7a에서 정함): 캔버스로 직접 그리는 게임(getContext)과 하드코딩 색 20개 이상인 게임은 뒤 배치,
//   그 밖에서 퀄리티 장부 점검 끝난 게임(R7a 때 2048·2048-animals·snake 3개 — 전부 넣음) + 트래픽(docs/daily/metrics) 상위 순.
//   e2e/garden-frame.spec.ts 대비 검사(게임판 안 포함)에서 실패가 나는 게임은 그 게임의 결함을 고친 뒤 넣는다
//   (R7a 때 chess — 좌표 8px fg-muted/70, mahjong — 막힌 패 #b9bccb 위 색 글자: 둘 다 예전부터 있던 게임 안 하드코딩).

/** 오리지널 3종: 자기 '방'(하늘·섬)을 직접 그리는 게임. 정원 제목만 쓰고 틀 매핑은 아직 하지 않는다(R7 뒤 배치에서 따로). */
export const GARDEN_ORIGINALS = ['plop-landing', 'acorn-hop', 'slime-slide'] as const

/** 배치별 목록(a~f, R7f로 113개 전부 — 오리지널 3 + 정원 틀 110). 새 게임은 마지막 배치에 넣거나 새 키를 늘린다. */
export const GARDEN_BATCHES = {
  a: [
    '2048',
    '2048-animals',
    'snake',
    'solitaire',
    'battleship',
    'polarity',
    'beatline',
    'quarry',
    'bearing',
    'hogline',
    'countcircle',
    'mancala',
    'typing-test',
    'aim-trainer',
    'minesweeper',
    'sokoban',
    'word-guess',
    'sudoku',
    'flow',
    'clusters',
  ],
  // R7b(11-20): chess·mahjong(대비 결함 수정 뒤 투입) + 캔버스 없음·하드코딩 색 <20인 고전 18개.
  // 트래픽은 chess·mahjong 말고 전부 0(11-15~21 지표)이라 HANDOFF R7a 후보 8개 + 레지스트리 앞쪽 고전 10개
  // (보드 checkers·reversi는 chess와 묶음 — mastermind·dots-and-boxes·maze 등은 R7c 첫 순서, DECISIONS R7b).
  b: [
    'chess',
    'mahjong',
    'memory-game',
    'tetris',
    'tic-tac-toe',
    'connect-four',
    'yahtzee',
    'freecell',
    'spider',
    'jigsaw',
    'sliding-puzzle',
    'reaction-time',
    'hangman',
    'simon',
    'whack-a-mole',
    'rock-paper-scissors',
    'lights-out',
    'nonogram',
    'checkers',
    'reversi',
  ],
  // R7c(11-20): 트래픽 0인 남은 DOM 후보를 레지스트리 순으로 20개(R7b가 넘긴 mastermind·maze 먼저).
  // 전부 getContext 0·하드코딩 색 <20(gem-match 12 — DOM 보석 그리드라 넣음). duplex는 잠긴 팩 글자 대비만 고쳐 넣음.
  // dots-and-boxes(차례 표시 opacity 0.4)·decant(밴드 숫자 hsl 52%/12%)는 대비 수정이 게임 표현을 바꿔 R7d로 미룸
  // → 레지스트리 다음 DOM polytap·deepdive로 채움(DECISIONS R7c, 장부).
  c: [
    'mastermind',
    'maze',
    'number-memory',
    'word-search',
    'gem-match',
    'prospector',
    'zero-hour',
    'overload',
    'ricochet',
    'stackpot',
    'overfold',
    'splice',
    'duplex',
    'overdub',
    'pinwheel',
    'cleave',
    'umbra',
    'fuse',
    'polytap',
    'deepdive',
  ],
  // R7d(11-20): 남은 DOM 게임 레지스트리 순 20개(getContext 0·하드코딩 색 <20, ticker 25·unblock 20은 R7f).
  // R7c가 미룬 dots-and-boxes(쉬는 쪽 차례 글자 opacity 0.4 → muted 색, 점만 흐림)·decant(밴드 숫자 흰/짙은 글자 선택,
  // 같은 bandColor의 interlock도)는 색만 바꾸는 수정으로 넣음(DECISIONS R7d).
  d: [
    'dots-and-boxes',
    'decant',
    'sonar',
    'handful',
    'flapjack',
    'interlock',
    'quadle',
    'equate',
    'reactor',
    'pyramid',
    'tripeaks',
    'golf-solitaire',
    'dominoes',
    'yukon-solitaire',
    'gomoku',
    'kakuro',
    'skew',
    'turntile',
    'stakehouse',
    'grasp',
  ],
  // R7e(11-20): 남은 DOM 게임 18개 전부(getContext 0·하드코딩 색 <20 — 20 미만이라 한 배치로 끝, R7d 인계).
  // loopgrid·carousel은 decant와 같은 색 밴드 숫자 결함이라 bandInk로 색만 고쳐 넣음(DECISIONS R7e).
  // 남는 것: ticker(색 25)·unblock(색 20) + 캔버스 10종 = R7f.
  e: [
    'offbeat',
    'prismbox',
    'gravwell',
    'loopgrid',
    'bisect',
    'slotter',
    'carousel',
    'gridlock',
    'strata',
    'bankshot',
    'morse-relay',
    'lagline',
    'recoil',
    'hunch',
    'fizzbeat',
    'siteswap',
    'shadowfit',
    'slosh',
  ],
  // R7f(11-20, 마지막 배치): 하드코딩 색이 많은 DOM 2개(ticker 25·unblock 20) + 캔버스로 직접 그리는 10종.
  // 캔버스 게임은 판 밖 틀(배경·헤더·버튼·GOAL — DOM)만 정원으로 바뀌고, 캔버스 안 그림은 원칙상 그대로다(D8: 판은 밤 정원이라
  // 예전 어두운 바탕 기준 색이 그대로 읽힌다). 캔버스 안 글자 대비는 DOM 게이트가 못 보므로 scripts/garden-canvas-contrast.mjs로 잰다.
  f: [
    'ticker',
    'unblock',
    'breakout',
    'pong',
    'bubble-shooter',
    'flappy',
    'space-shooter',
    'tower-stack',
    'flywheel',
    'ripple',
    'latch',
    'backspace',
  ],
  // 12-01(#289): 꽃담 정원 — 정원 틀 바깥은 그대로, 게임판은 밤 정원 대신 종이 정원(GARDEN_PAPER_BOARD).
  g: ['fence-garden'],
  // 12-03(#294, #331 조건 충족 뒤 오너 12-02 지시로 공개): Garden Turf — 꽃담 정원과 같은 종이 정원 판(2인 영역 대전, SVG).
  h: ['garden-turf'],
  // 12-05(#388): Sprout Sums — 처음부터 크림 종이·ink로 그린 판(스프라이트 화분)이라 종이 판.
  i: ['sprout-sums'],
  // #655(D-1212-03, 공개 전 draft): Sunflower Drop — 크림 종이 셸(종이 판) 안에 노을 하늘 SVG 판. 판 밖 띠·버튼은 garden 토큰.
  j: ['sunflower-drop'],
  // #680(D-1214-01): Moss Isle — 크림 종이 셸(종이 판) 안에 새벽 그라디언트 캔버스 판(글자 0 — fillText 없음). 판 밖 띠·버튼은 garden 토큰.
  k: ['moss-isle'],
  // Halve It: tactile botanical studio canvas board inside paper garden frame
  l: ['halve-it'],
  // True Hue: D65 darkroom OKLab color lab canvas inside paper garden frame
  m: ['true-hue'],
  // Dead Level: botanical brass-and-wood torque equilibrium canvas inside paper garden frame
  n: ['dead-level'],
  // Tile Bloom: 8x8 botanical block-blast combo studio canvas inside paper garden frame
  o: ['tile-bloom'],
  // Nectar Pour: botanical apothecary liquid-sort glass vial studio canvas inside paper garden frame
  p: ['nectar-pour'],
  // Petal Stack: layered botanical triple-tile mahjong studio canvas inside paper garden frame
  q: ['petal-stack'],
  // Meadow Peaks: botanical 52-card TriPeaks solitaire studio canvas inside paper garden frame
  r: ['meadow-peaks'],
  // Nonogram Bloom: zero-guessing botanical picross studio canvas inside paper garden frame
  s: ['nonogram-bloom'],
  // Vine Link: botanical full-cover Numberlink connect studio canvas inside paper garden frame
  t: ['vine-link'],
  // Honeycomb Hexa: 2.5D botanical hexa stack-sort & flip-cascade merge canvas inside paper garden frame
  u: ['honeycomb-hexa'],
  // Dewdrop Pop: botanical offset-hex bubble shooter canvas inside paper garden frame
  v: ['dewdrop-pop'],
  // Bloom Cascade: botanical 8x8 swap match-3 & cascade combo canvas inside paper garden frame
  w: ['bloom-cascade'],
  // Botanical Mahjong: 2.5D botanical Shanghai mahjong solitaire canvas inside paper garden frame
  x: ['botanical-mahjong'],
  // Meadow FreeCell: 52-card botanical FreeCell solitaire canvas inside paper garden frame
  y: ['meadow-freecell'],
  // Spider Bloom: 104-card botanical Spider Solitaire canvas inside paper garden frame
  z: ['spider-bloom'],
  // Meadow Sudoku: 9x9 pure-logic zero-guessing botanical Sudoku canvas inside paper garden frame
  aa: ['meadow-sudoku'],
  // Clover Klondike: 52-card botanical Draw-1/Draw-3 Klondike Solitaire canvas inside paper garden frame
  ab: ['clover-klondike'],
  // Meadow 2048: botanical 2048 goal-ladder merge puzzle canvas inside paper garden frame
  ac: ['meadow-2048'],
} as const satisfies Record<string, readonly string[]>

/**
 * 정원 틀 안에서 게임판을 '밤 정원' 남보라 대신 크림 종이로 두는 게임(#289). 처음부터 --garden-* 토큰(크림 종이·ink)으로
 * 그린 게임이라 남보라 판 위에 올리면 글자가 묻힌다. GamePageLayout이 `data-garden-board="paper"`로 그리고 globals.css가
 * 토큰을 크림으로 되돌린다. garden-frame e2e(대비·광고 150px)는 다른 정원 틀 게임과 똑같이 돈다.
 */
// 12-02(#360): Unblock도 처음부터 garden 토큰(ink·크림·정원 조각)으로 그린 판이라 종이 판으로(#289 규칙).
// 12-18(카드 776 3차): Solitaire — 2차에서 탁자·카드를 처음부터 garden 토큰(이끼 탁자·크림 카드)으로 다시 그려, 밤 남보라 틀이
// 이끼 탁자를 한 번 더 감싸 판이 두 겹으로 보였다. 종이 판으로 두면 크림 틀 위 탁자 한 겹(이 게임 페이지만 바뀐다).
// 12-18(카드 796 2차): Recoil — 판을 garden 토큰(크림 카드·낮 하늘 상자·ink 윤곽, recoilArt)으로 다시 그려 네온 남보라 틀 대신 종이 판으로.
// 12-18(카드 797 2차): Lagline — 판을 garden 토큰(크림 씨앗 칸·흙밭·ink 윤곽, laglineArt)으로 다시 그려 네온 남보라 틀 대신 종이 판으로.
// 12-18(카드 798 2차): Hunch — 판·카드·HUD를 garden 토큰(크림 카드·괘선 공책·정원 무늬, hunchArt)으로 다시 그려 네온 남보라 틀 대신 종이 판으로.
// 12-18(카드 799 2차): FizzBeat — 판을 garden 토큰(크림 카드·정원 북·꽃 화단 패드, fizzbeatArt)으로 다시 그려 종이 판으로.
// 12-18(카드 800 2차): Falling Blocks — 화단·재료 블록·HUD를 garden 토큰(blockGardenArt)으로 다시 그려 네온 남보라 틀 대신 종이 판으로.
// 12-18(카드 828 2차): Gomoku — 판을 나무 틀·흙 바닥·광택 돌(gomokuArt)으로 다시 그려 네온 남보라 틀 대신 종이 판으로.
// 12-18(카드 825 2차): Strata — 흙 칸·알뿌리 단면·질의 칩을 garden 토큰(strataArt)으로 다시 그려 네온 남보라 틀 대신 종이 판으로.
// 12-18(카드 826 2차): Duplex — 판을 garden 토큰(잔디·흙길·생울타리·연못 선·고슴도치·화분, duplexArt)으로 다시 그려 네온 남보라 틀 대신 종이 판으로.
// 12-20(카드 827 2차): Sliding Puzzle — 나무 틀·흙 빈칸·정원 풍경 나무 조각(slidingArt)으로 다시 그려 네온 남보라 틀 대신 종이 판으로.
// 12-20(카드 824 2차): Morse Relay — 정원 우편 송신대(나무 받침·놋쇠 키·종이 리본·크림 쪽지, morseArt)로 다시 그려 네온 남보라 틀 대신 종이 판으로.
// 12-20(카드 779 마감): Flow — 흙·풀 화단 칸과 씨앗/꽃 끝점(flowArt)으로 다시 그려 네온 남보라 틀 대신 종이 판으로.
// 12-21(#480): Yacht Dice — 노을 정원 나무 주사위 트레이·크림 주사위·잎사귀 홀드·크림 스코어카드로 리마스터해 종이 판으로.
// 12-22(#544): Minesweeper — 크림 종이 판(#fff3dc) + 이끼 잔디 닫힌 칸 + 크림 기준 숫자 1~8·손그림 대비 재설계로 종이 판으로.
// 12-22(Gridlock): 노을 정원 흙길·돌길 교차로·방향별 손그림 SVG 차량/신호등·크림 덮개로 리마스터해 종이 판으로.
// 12-22(Word Guess): 노을 정원 크림/샌드 타일 보드·고대비 키보드·색각 심볼·크림 덮개로 리마스터해 종이 판으로.
// 12-22(Tic-Tac-Toe): 노을 정원 크림 나무/돌 3×3 보드·손그림 SVG X/O 기물·3목 스트라이크·크림 덮개로 리마스터해 종이 판으로.
// 12-22(#584 후속): Four in a Row — 크림 종이 판(#fffaf0) 위 꿀참나무 나무 판·에스프레소 구멍·비색각 SVG 문양·크림 덮개로 일원화해 종이 판으로.
// 12-22(Hangman): 크림 종이 판(#fffaf0) 위 정원 스케치북 교수대·완전 원형 행맨·6칸 목숨 핍·색각 이중 부호화 키보드·크림 덮개로 리마스터해 종이 판으로.
// 12-22(Color Sequence): 크림 종이 판(#fffaf0) 위 호두나무 정원 다이얼·불투명 실시간 허브·4패드 색각 이중 부호화·크림 덮개로 리마스터해 종이 판으로.
// 12-22(Whack-a-Mole): 크림 종이 판(#fffaf0) 위 정원 잔디 화단·3×3 입체 흙굴·커스텀 SVG 두더지(OS 이모지 폐기)·크림 덮개로 리마스터해 종이 판으로.
// 12-22(Reaction Time): 크림 종이 판(#fffaf0) 위 정원 정밀 스톱워치 패드·0ms 즉시 신호 전환·색각 이중 부호화 5상태·5회 블록 트랙·크림 덮개로 리마스터해 종이 판으로.
// 12-22(Aim Trainer): 크림 종이 판(#fffaf0) 위 정원 양궁장 보드·동심원 SVG 불스아이 과녁·안전 패딩·크림 덮개로 리마스터해 종이 판으로.
// 12-22(Sudoku): 크림 종이 판(#fffaf0) 위 굵은 3×3 에스프레소 보드·피어/동일숫자/오답 구분·메모 자동소거·크림 덮개로 리마스터해 종이 판으로.
// 12-22(Lights Out): 크림 종이 판(#fffaf0) 위 정원 랜턴 5×5 타일·색각 이중 부호화 SVG·GF(2) Par/Hint·크림 덮개로 리마스터해 종이 판으로.
// 12-22(Code Breaker / Mastermind): 크림 종이 판(#fffaf0) 위 색각 6색 이중 단서 페그·1:1 범례↔보드 피드백 핀·고정 높이 10행 보드·크림 덮개로 리마스터해 종이 판으로.
// 12-22(Brick Breaker): 크림 종이 판(#fffaf0) 위 정원 나무 액자·해질녘 올리브 코트·5스테이지 2-HP 벽돌·콤보·파워업·1행 44px HUD로 리마스터해 종이 판으로.
// 12-22(Nonogram): 크림 종이 판(#fffaf0) 위 5×5·7×7·10×10 큐레이션 정원 픽셀아트·5×5 구분선·개별 단서 취소선·Auto-X·컬러 리빌·크림 덮개로 리마스터해 종이 판으로.
// 12-22(Sokoban): 크림 종이 판(#fffaf0) 위 18개 정원 창고 레벨·연속 입체 석재 벽·색각 이중 부호화 상자/타깃·실시간 교착 감지·모바일 탭 길찾기·1행 44px HUD로 리마스터해 종이 판으로.
// 12-22(Sea Battle / Battleship): 크림 종이 판(#fffaf0) 위 정원 해도(Nautical Paper Chart)·연결 선체·A-J/1-10 좌표·5척 함종 트래커·색각 SVG 마커·크림 덮개로 리마스터해 종이 판으로.
// 12-22(Checkers): 크림 종이 판(#fffaf0) 위 정원 원목·양피지 8×8 판·A-H/1-8 좌표·색각 이중 부호화 원목 기물·2단 킹 왕관·강제 점프/직전 수/Undo/Hint·1행 44px HUD로 리마스터해 종이 판으로.
// 12-22(Dots and Boxes): 크림 종이 판(#fffaf0) 위 정원 노트 종이 판·고대비 소유자 이중 부호화(포레스트 틸/테라코타)·44px 보로노이 히트 타깃·3×3/4×4/5×5·2P·min-chain Hard AI·1행 44px HUD로 리마스터해 종이 판으로.
// 12-22(Flappy): 크림 종이 판(#fffaf0) 위 4시간대 정원 하늘·입체 석조/테라코타 기둥·정원 새·메달 4티어·점진 난이도 곡선·1행 44px HUD·0-스핀 rAF로 리마스터해 종이 판으로.
// 12-22(Paddle Ball / Pong): 크림 종이 판(#fffaf0) 위 정원 탁구 코트·서브스텝 0터널링 물리·스핀·3단계 AI·2P 로컬·1행 44px HUD·0-스핀 rAF로 리마스터해 종이 판으로.
// 12-22(Maze): 크림 종이 판(#fffaf0) 위 정원 울타리 미궁·연속 라운드 조인 SVG 울타리·색각 이중 부호화 탐험가/황금 아치 출구·Par/힌트/교차로 자동질주/Lantern/Daily·0.1초 타이머·1행 44px HUD로 리마스터해 종이 판으로.
// 12-22(Bubble Shooter): 크림 종이 판(#fffaf0) 위 정원 이슬방울 온실·5색 색각 이중부호화·11행 보드·위험선 분리·벽반사 조준·고스트 스냅·스왑·천장 하강·콤보·1행 44px HUD·0-스핀 rAF로 리마스터해 종이 판으로.
// 12-22(Word Search): 크림 종이 판(#fffaf0) 위 정원 종이 낱말찾기·연속 라운드 SVG 형광펜 캡슐·8방향 각도 스냅 드래그·8종 테마/Daily·3단계 크기·실시간 철자 프리뷰·힌트·1행 44px HUD로 리마스터해 종이 판으로.
// 12-22(Gem Match): 크림 종이 판(#fffaf0) 위 정원 보태니컬 보석함·6종 입체 패싯 SVG 보석(색각 3중 부호화)·4매치 라인/L·T 폭탄/5매치 프리즘+조합 시너지·1~3성 게이지·1행 44px HUD·0-스핀 rAF로 리마스터해 종이 판으로.
// 12-22(Number Memory): 크림 종이 판(#fffaf0) 위 정원 종이(Botanical Study Desk) 기억력 카드·고정 높이 5단계·3~4자리 청킹·자릿수별 색각 Diff·인지 백분위·1행 44px HUD로 리마스터해 종이 판으로.
// 12-22(Rock Paper Scissors): 크림 종이 판(#fffaf0) 위 정원 테이블탑 듀얼(Botanical Duel Table)·좌우 대칭 SVG 손 패 3종·표정 변화 가드너 AI 3성향·1-2-3 슛 동시 공개·무승부 연승 유지·1행 44px HUD로 리마스터해 종이 판으로.
// 12-22(Space Shooter): 크림 종이 판(#fffaf0) 위 정원 스타가든 천문대(Brass Frame + Deep Indigo Starfield)·4티어 고유 실루엣·피아 탄환 분리·1.2s i-frame·파괴형 엄폐물·보너스 UFO·파워업·콤보·1행 44px HUD·0-스핀 rAF로 리마스터해 종이 판으로.
// 12-22(Tower Stack): 크림 종이 판(#fffaf0) 위 정원 석탑(Garden Sky Pagoda)·2.5D 세라믹/목재/테라코타/옥빛 블록·석재 기단·4구간 고도 스카이·컬러 회전 절단 조각·전체 타워 줌아웃 리캡·1행 44px HUD·0-스핀 rAF로 리마스터해 종이 판으로.
// 12-23(FreeCell): 크림 종이 판(#fffaf0) 위 정원 보태니컬 카드 테이블(포레스트 펠트·호두나무/황동 테두리)·아이보리 리넨 카드·4색 덱 토글·4+4 1:1 8열 정렬·합법 타깃 하이라이트·힌트·안전 자동마무리·자동 교착 감지·1행 44px HUD로 리마스터해 종이 판으로.
// 12-23(Chess): 크림 종이 판(#fffaf0) 위 정원 월넛·세이지 응접실 체스판(호두나무 프레임·크림/세이지 8×8·외곽 좌표·커스텀 Staunton SVG·이중 링 체크·인라인 승진·SAN 기보·1행 44px HUD)으로 리마스터해 종이 판으로.
// 12-23(Mancala): 크림 종이 판(#fffaf0) 위 정원 티크 원목·강자갈 응접실 보드(세로 2×6 포트레이트/가로 6×2 랜드스케이프 반응형·전 피트 상시 숫자 배지·착지/포획 프리뷰·직전 수 궤적·Undo·규칙 모달·1행 44px HUD)로 리마스터해 종이 판으로.
export const GARDEN_PAPER_BOARD: ReadonlySet<string> = new Set([
  'fence-garden',
  'garden-turf',
  'unblock',
  'sprout-sums',
  'sunflower-drop',
  'moss-isle',
  'solitaire',
  'recoil',
  'lagline',
  'hunch',
  'fizzbeat',
  'tetris',
  'gomoku',
  'strata',
  'duplex',
  'sliding-puzzle',
  'morse-relay',
  'flow',
  'yahtzee',
  'minesweeper',
  'gridlock',
  'word-guess',
  'tic-tac-toe',
  'connect-four',
  'hangman',
  'simon',
  'whack-a-mole',
  'reaction-time',
  'aim-trainer',
  'sudoku',
  'lights-out',
  'mastermind',
  'breakout',
  'nonogram',
  'sokoban',
  'battleship',
  'checkers',
  'dots-and-boxes',
  'flappy',
  'pong',
  'maze',
  'bubble-shooter',
  'word-search',
  'gem-match',
  'number-memory',
  'rock-paper-scissors',
  'space-shooter',
  'tower-stack',
  'freecell',
  'chess',
  'mancala',
  'halve-it',
  'true-hue',
  'dead-level',
  'tile-bloom',
  'nectar-pour',
  'petal-stack',
  'meadow-peaks',
  'nonogram-bloom',
  'vine-link',
  'honeycomb-hexa',
  'dewdrop-pop',
  'bloom-cascade',
  'botanical-mahjong',
  'meadow-freecell',
  'spider-bloom',
  'meadow-sudoku',
  'clover-klondike',
  'meadow-2048',
])

/** 캔버스(getContext)로 판을 직접 그리는 게임 — 정원 틀은 판 밖 DOM만 바꾼다. gardenRollout.test.ts가 소스와 대조한다. */
export const GARDEN_CANVAS = [
  'breakout',
  'pong',
  'bubble-shooter',
  'flappy',
  'space-shooter',
  'tower-stack',
  'flywheel',
  'ripple',
  'latch',
  'backspace',
  'moss-isle', // #680: 판 그림만 캔버스(components/mossisle/MossIsle.tsx·draw.ts), 캔버스 안 글자 0
  'halve-it',
  'true-hue',
  'dead-level',
  'tile-bloom',
  'nectar-pour',
  'petal-stack',
  'meadow-peaks',
  'nonogram-bloom',
  'vine-link',
  'honeycomb-hexa',
  'dewdrop-pop',
  'bloom-cascade',
  'botanical-mahjong',
  'meadow-freecell',
  'spider-bloom',
  'meadow-sudoku',
  'clover-klondike',
  'meadow-2048',
] as const

export type GardenBatch = keyof typeof GARDEN_BATCHES

/** 정원 틀(크림 바깥 + 밤 정원 게임판)을 적용하는 게임 전체. */
export const GARDEN_FRAMED: ReadonlySet<string> = new Set(Object.values(GARDEN_BATCHES).flat())

/** 이 게임이 속한 배치(없으면 null). e2e·캡처 스크립트가 쓴다. */
export function gardenBatchOf(slug: string): GardenBatch | null {
  for (const [batch, slugs] of Object.entries(GARDEN_BATCHES) as [GardenBatch, readonly string[]][]) {
    if (slugs.includes(slug)) return batch
  }
  return null
}

/**
 * 아직 정원 틀도 오리지널 방도 아닌 게임 slug(레지스트리 순). R7f로 전 게임이 끝나 **빈 배열이어야 한다**
 * (gardenRollout.test.ts '전 게임 정원 틀' 한 줄 검사). 새 게임을 레지스트리에 넣으면 여기 잡혀 테스트가 배치 추가를 요구한다.
 */
export function gardenPending(allSlugs: readonly string[]): string[] {
  return allSlugs.filter((s) => gameWorld(s) === null)
}

/**
 * 게임 페이지의 세계 표시:
 * - 'room'  = 오리지널 3종(자기 방을 그림, 예전과 같은 화면)
 * - 'garden' = 정원 틀 배치 적용
 * - null    = 배치 목록에 없음(R8부터 화면은 정원 틀로 그린다 — 목록 누락은 gardenPending 테스트가 잡는다)
 */
export function gameWorld(slug: string): 'room' | 'garden' | null {
  if ((GARDEN_ORIGINALS as readonly string[]).includes(slug)) return 'room'
  if (GARDEN_FRAMED.has(slug)) return 'garden'
  return null
}
