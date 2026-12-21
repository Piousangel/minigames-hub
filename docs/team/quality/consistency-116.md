# 편집 본문 ↔ 엔진 모순 점검표 (116쪽)

> 생성: `pnpm build && node scripts/checks/consistency.mjs --write` (#492, D-1206-01 조건 ⑤). 손으로 고치지 말고 재생성한다. 표본 판정은 이 파일이 아니라 `consistency-sample.md`에 적는다(재생성에 지워지지 않게, D-1209-02).
> 주장 = 편집 본문 4종(About·How to play·Strategy & tips·FAQ) 문장 중 수치·난이도·조작·상대 모델·저장 범주에 걸린 문장 수. 대조 = 규칙 C1~C6 중 적용된 검사 수.
> 규칙과 코드 범위는 `scripts/checks/consistency.mjs` 머리 주석. 규칙이 못 잡는 모순(문장 뜻)은 독립 표본 20쪽 판정(`consistency-sample.md`)으로 잡는다.

요약: 게임 페이지 118쪽 · 주장 1309건 · 대조 243건 · 모순 게임 0쪽(0건) · 코드 미연결 0쪽

| # | slug | 주장 수 | 엔진 대조 | 모순 목록 |
|---|---|---|---|---|
| 1 | 2048-animals | 23 | 3건 · 코드 5파일 | 0 |
| 2 | 2048 | 26 | 3건 · 코드 5파일 | 0 |
| 3 | acorn-hop | 23 | 2건 · 코드 2파일 | 0 |
| 4 | aim-trainer | 15 | 1건 · 코드 2파일 | 0 |
| 5 | backspace | 10 | 3건 · 코드 2파일 | 0 |
| 6 | bankshot | 7 | 3건 · 코드 2파일 | 0 |
| 7 | battleship | 24 | 3건 · 코드 2파일 | 0 |
| 8 | bearing | 5 | 4건 · 코드 2파일 | 0 |
| 9 | beatline | 19 | 2건 · 코드 2파일 | 0 |
| 10 | bisect | 19 | 2건 · 코드 2파일 | 0 |
| 11 | breakout | 9 | 2건 · 코드 2파일 | 0 |
| 12 | bubble-shooter | 16 | 1건 · 코드 2파일 | 0 |
| 13 | carousel | 6 | 3건 · 코드 2파일 | 0 |
| 14 | checkers | 8 | 3건 · 코드 2파일 | 0 |
| 15 | chess | 16 | 4건 · 코드 2파일 | 0 |
| 16 | cleave | 4 | 1건 · 코드 2파일 | 0 |
| 17 | clusters | 12 | 1건 · 코드 2파일 | 0 |
| 18 | connect-four | 14 | 3건 · 코드 3파일 | 0 |
| 19 | countcircle | 9 | 1건 · 코드 2파일 | 0 |
| 20 | decant | 10 | 1건 · 코드 2파일 | 0 |
| 21 | deepdive | 6 | 3건 · 코드 2파일 | 0 |
| 22 | dominoes | 7 | 1건 · 코드 2파일 | 0 |
| 23 | dots-and-boxes | 8 | 4건 · 코드 2파일 | 0 |
| 24 | duplex | 2 | 4건 · 코드 2파일 | 0 |
| 25 | equate | 7 | 1건 · 코드 2파일 | 0 |
| 26 | fence-garden | 18 | 1건 · 코드 15파일 | 0 |
| 27 | fizzbeat | 13 | 2건 · 코드 2파일 | 0 |
| 28 | flapjack | 4 | 1건 · 코드 2파일 | 0 |
| 29 | flappy | 11 | 2건 · 코드 2파일 | 0 |
| 30 | flow | 12 | 2건 · 코드 2파일 | 0 |
| 31 | flywheel | 18 | 1건 · 코드 2파일 | 0 |
| 32 | freecell | 3 | 1건 · 코드 2파일 | 0 |
| 33 | fuse | 11 | 1건 · 코드 2파일 | 0 |
| 34 | garden-turf | 16 | 2건 · 코드 12파일 | 0 |
| 35 | gem-match | 2 | 1건 · 코드 2파일 | 0 |
| 36 | golf-solitaire | 4 | 1건 · 코드 2파일 | 0 |
| 37 | gomoku | 9 | 4건 · 코드 2파일 | 0 |
| 38 | grasp | 5 | 3건 · 코드 2파일 | 0 |
| 39 | gravwell | 9 | 5건 · 코드 2파일 | 0 |
| 40 | gridlock | 6 | 3건 · 코드 2파일 | 0 |
| 41 | handful | 8 | 1건 · 코드 2파일 | 0 |
| 42 | hangman | 15 | 1건 · 코드 2파일 | 0 |
| 43 | hogline | 5 | 4건 · 코드 2파일 | 0 |
| 44 | hunch | 19 | 1건 · 코드 2파일 | 0 |
| 45 | interlock | 6 | 1건 · 코드 2파일 | 0 |
| 46 | jigsaw | 9 | 1건 · 코드 2파일 | 0 |
| 47 | kakuro | 6 | 1건 · 코드 2파일 | 0 |
| 48 | lagline | 12 | 5건 · 코드 2파일 | 0 |
| 49 | latch | 8 | 1건 · 코드 2파일 | 0 |
| 50 | lights-out | 17 | 1건 · 코드 2파일 | 0 |
| 51 | loopgrid | 3 | 2건 · 코드 2파일 | 0 |
| 52 | mahjong | 12 | 1건 · 코드 2파일 | 0 |
| 53 | mancala | 2 | 4건 · 코드 2파일 | 0 |
| 54 | mastermind | 6 | 1건 · 코드 2파일 | 0 |
| 55 | maze | 13 | 5건 · 코드 2파일 | 0 |
| 56 | memory-game | 14 | 1건 · 코드 2파일 | 0 |
| 57 | minesweeper | 18 | 1건 · 코드 3파일 | 0 |
| 58 | morse-relay | 8 | 2건 · 코드 2파일 | 0 |
| 59 | moss-isle | 13 | 3건 · 코드 10파일 | 0 |
| 60 | nonogram | 12 | 2건 · 코드 2파일 | 0 |
| 61 | number-memory | 6 | 1건 · 코드 2파일 | 0 |
| 62 | offbeat | 13 | 2건 · 코드 2파일 | 0 |
| 63 | overdub | 12 | 2건 · 코드 2파일 | 0 |
| 64 | overfold | 4 | 1건 · 코드 2파일 | 0 |
| 65 | overload | 25 | 1건 · 코드 2파일 | 0 |
| 66 | pinwheel | 6 | 1건 · 코드 2파일 | 0 |
| 67 | plop-landing | 12 | 2건 · 코드 31파일 | 0 |
| 68 | polarity | 10 | 2건 · 코드 2파일 | 0 |
| 69 | polytap | 7 | 1건 · 코드 2파일 | 0 |
| 70 | pong | 17 | 6건 · 코드 2파일 | 0 |
| 71 | prismbox | 7 | 2건 · 코드 2파일 | 0 |
| 72 | prospector | 7 | 1건 · 코드 2파일 | 0 |
| 73 | pyramid | 9 | 1건 · 코드 2파일 | 0 |
| 74 | quadle | 4 | 2건 · 코드 3파일 | 0 |
| 75 | quarry | 14 | 1건 · 코드 2파일 | 0 |
| 76 | reaction-time | 15 | 3건 · 코드 2파일 | 0 |
| 77 | reactor | 18 | 2건 · 코드 2파일 | 0 |
| 78 | recoil | 13 | 4건 · 코드 2파일 | 0 |
| 79 | reversi | 16 | 4건 · 코드 3파일 | 0 |
| 80 | ricochet | 19 | 1건 · 코드 2파일 | 0 |
| 81 | ripple | 9 | 1건 · 코드 2파일 | 0 |
| 82 | rock-paper-scissors | 14 | 10건 · 코드 2파일 | 0 |
| 83 | shadowfit | 14 | 3건 · 코드 2파일 | 0 |
| 84 | simon | 8 | 1건 · 코드 2파일 | 0 |
| 85 | siteswap | 16 | 1건 · 코드 2파일 | 0 |
| 86 | skew | 7 | 3건 · 코드 2파일 | 0 |
| 87 | sliding-puzzle | 13 | 2건 · 코드 2파일 | 0 |
| 88 | slime-slide | 13 | 2건 · 코드 29파일 | 0 |
| 89 | slosh | 9 | 2건 · 코드 2파일 | 0 |
| 90 | slotter | 10 | 2건 · 코드 2파일 | 0 |
| 91 | snake | 19 | 3건 · 코드 4파일 | 0 |
| 92 | sokoban | 5 | 2건 · 코드 2파일 | 0 |
| 93 | solitaire | 5 | 1건 · 코드 2파일 | 0 |
| 94 | sonar | 4 | 1건 · 코드 2파일 | 0 |
| 95 | space-shooter | 10 | 3건 · 코드 2파일 | 0 |
| 96 | spider | 7 | 1건 · 코드 2파일 | 0 |
| 97 | splice | 4 | 1건 · 코드 2파일 | 0 |
| 98 | sprout-sums | 21 | 1건 · 코드 13파일 | 0 |
| 99 | stackpot | 10 | 1건 · 코드 2파일 | 0 |
| 100 | stakehouse | 10 | 1건 · 코드 2파일 | 0 |
| 101 | strata | 9 | 3건 · 코드 2파일 | 0 |
| 102 | sudoku | 17 | 4건 · 코드 2파일 | 0 |
| 103 | sunflower-drop | 4 | 2건 · 코드 18파일 | 0 |
| 104 | tetris | 17 | 3건 · 코드 4파일 | 0 |
| 105 | tic-tac-toe | 16 | 3건 · 코드 2파일 | 0 |
| 106 | ticker | 10 | 1건 · 코드 2파일 | 0 |
| 107 | tower-stack | 9 | 2건 · 코드 2파일 | 0 |
| 108 | tripeaks | 8 | 1건 · 코드 2파일 | 0 |
| 109 | turntile | 9 | 3건 · 코드 2파일 | 0 |
| 110 | typing-test | 16 | 2건 · 코드 2파일 | 0 |
| 111 | umbra | 13 | 1건 · 코드 3파일 | 0 |
| 112 | unblock | 19 | 2건 · 코드 5파일 | 0 |
| 113 | whack-a-mole | 11 | 1건 · 코드 2파일 | 0 |
| 114 | word-guess | 14 | 1건 · 코드 2파일 | 0 |
| 115 | word-search | 3 | 1건 · 코드 2파일 | 0 |
| 116 | yahtzee | 23 | 1건 · 코드 2파일 | 0 |
| 117 | yukon-solitaire | 5 | 1건 · 코드 2파일 | 0 |
| 118 | zero-hour | 12 | 1건 · 코드 2파일 | 0 |

## 수정 기록 (본문을 엔진에 맞춤 — 엔진·판·점수·저장 키 불변)

| slug | 위치 | 규칙 | 수정 전 | 수정 후 | 코드 근거 |
|---|---|---|---|---|---|
| rock-paper-scissors | src/lib/games/gameIntros.ts:54 (About) | C3 ×2 · C4 · 사람 판독 1(coin-flip) | "even coin-flip"(사람 판독) · "after a loss most players switch … which you can anticipate"(C3) · "a predictable human is easy prey"(C3) · "tracks your best streak between games"(C4) | 컴퓨터는 매 판 세 수를 1/3씩 독립 무작위로 뽑고 이력을 안 봄 → 패턴 읽기는 사람 상대 연습으로 한정 · 연속 승은 2연승부터 화면 표시 · 저장은 누적 승·패·무만 | src/lib/games/rps/engine.ts:8 (수 3개) · :44-48 (computerMove = floor(rng×3), 이전 판 미참조) · :70 (streak은 패·무에서 0) · src/components/games/GameRps.tsx:97 (rng = Math.random) · :83 (불러올 때 streak 0) · :103 (localStorage엔 tallies만) · :318-323 (streak ≥2일 때만 표시) · :30·:214 (first to 3/5) |
