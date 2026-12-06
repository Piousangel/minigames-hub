# 편집 본문 ↔ 엔진 모순 점검표 (116쪽)

> 생성: `pnpm build && node scripts/checks/consistency.mjs --write` (#492, D-1206-01 조건 ⑤). 손으로 고치지 말고 재생성한다 — 단 **판정** 칸은 사람이 채운다(재생성 전 옮겨 둘 것).
> 주장 = 편집 본문 4종(About·How to play·Strategy & tips·FAQ) 문장 중 수치·난이도·조작·상대 모델·저장 범주에 걸린 문장 수. 대조 = 규칙 C1~C6 중 적용된 검사 수.
> 규칙과 코드 범위는 `scripts/checks/consistency.mjs` 머리 주석. 규칙이 못 잡는 모순(문장 뜻)은 사람 표본 20쪽에서 판정 칸으로 잡는다.

요약: 게임 페이지 116쪽 · 주장 811건 · 대조 229건 · 모순 게임 0쪽(0건) · 코드 미연결 0쪽

| # | slug | 주장 수 | 엔진 대조 | 모순 목록 | 판정 |
|---|---|---|---|---|---|
| 1 | 2048-animals | 16 | 3건 · 코드 5파일 | 0 |  |
| 2 | 2048 | 16 | 3건 · 코드 5파일 | 0 |  |
| 3 | acorn-hop | 13 | 2건 · 코드 2파일 | 0 |  |
| 4 | aim-trainer | 15 | 1건 · 코드 2파일 | 0 |  |
| 5 | backspace | 6 | 3건 · 코드 2파일 | 0 |  |
| 6 | bankshot | 7 | 3건 · 코드 2파일 | 0 |  |
| 7 | battleship | 9 | 2건 · 코드 2파일 | 0 |  |
| 8 | bearing | 5 | 4건 · 코드 2파일 | 0 |  |
| 9 | beatline | 8 | 2건 · 코드 2파일 | 0 |  |
| 10 | bisect | 10 | 2건 · 코드 2파일 | 0 |  |
| 11 | breakout | 6 | 2건 · 코드 2파일 | 0 |  |
| 12 | bubble-shooter | 7 | 1건 · 코드 2파일 | 0 |  |
| 13 | carousel | 6 | 3건 · 코드 2파일 | 0 |  |
| 14 | checkers | 6 | 3건 · 코드 2파일 | 0 |  |
| 15 | chess | 6 | 4건 · 코드 2파일 | 0 |  |
| 16 | cleave | 1 | 1건 · 코드 2파일 | 0 |  |
| 17 | clusters | 5 | 1건 · 코드 2파일 | 0 |  |
| 18 | connect-four | 7 | 3건 · 코드 2파일 | 0 |  |
| 19 | countcircle | 1 | 1건 · 코드 2파일 | 0 |  |
| 20 | decant | 5 | 1건 · 코드 2파일 | 0 |  |
| 21 | deepdive | 3 | 3건 · 코드 2파일 | 0 |  |
| 22 | dominoes | 5 | 1건 · 코드 2파일 | 0 |  |
| 23 | dots-and-boxes | 4 | 3건 · 코드 2파일 | 0 |  |
| 24 | duplex | 2 | 4건 · 코드 2파일 | 0 |  |
| 25 | equate | 1 | 1건 · 코드 2파일 | 0 |  |
| 26 | fence-garden | 12 | 1건 · 코드 8파일 | 0 |  |
| 27 | fizzbeat | 13 | 2건 · 코드 2파일 | 0 |  |
| 28 | flapjack | 1 | 1건 · 코드 2파일 | 0 |  |
| 29 | flappy | 6 | 2건 · 코드 2파일 | 0 |  |
| 30 | flow | 6 | 1건 · 코드 2파일 | 0 |  |
| 31 | flywheel | 12 | 1건 · 코드 2파일 | 0 |  |
| 32 | freecell | 1 | 1건 · 코드 2파일 | 0 |  |
| 33 | fuse | 7 | 1건 · 코드 2파일 | 0 |  |
| 34 | garden-turf | 16 | 2건 · 코드 9파일 | 0 |  |
| 35 | gem-match | 1 | 1건 · 코드 2파일 | 0 |  |
| 36 | golf-solitaire | 2 | 1건 · 코드 2파일 | 0 |  |
| 37 | gomoku | 8 | 4건 · 코드 2파일 | 0 |  |
| 38 | grasp | 5 | 3건 · 코드 2파일 | 0 |  |
| 39 | gravwell | 5 | 5건 · 코드 2파일 | 0 |  |
| 40 | gridlock | 3 | 3건 · 코드 2파일 | 0 |  |
| 41 | handful | 5 | 1건 · 코드 2파일 | 0 |  |
| 42 | hangman | 9 | 1건 · 코드 2파일 | 0 |  |
| 43 | hogline | 5 | 4건 · 코드 2파일 | 0 |  |
| 44 | hunch | 19 | 1건 · 코드 2파일 | 0 |  |
| 45 | interlock | 1 | 1건 · 코드 2파일 | 0 |  |
| 46 | jigsaw | 6 | 1건 · 코드 2파일 | 0 |  |
| 47 | kakuro | 6 | 1건 · 코드 2파일 | 0 |  |
| 48 | lagline | 12 | 5건 · 코드 2파일 | 0 |  |
| 49 | latch | 3 | 1건 · 코드 2파일 | 0 |  |
| 50 | lights-out | 8 | 1건 · 코드 2파일 | 0 |  |
| 51 | loopgrid | 3 | 2건 · 코드 2파일 | 0 |  |
| 52 | mahjong | 6 | 1건 · 코드 2파일 | 0 |  |
| 53 | mancala | 1 | 4건 · 코드 2파일 | 0 |  |
| 54 | mastermind | 2 | 1건 · 코드 2파일 | 0 |  |
| 55 | maze | 10 | 5건 · 코드 2파일 | 0 |  |
| 56 | memory-game | 8 | 1건 · 코드 2파일 | 0 |  |
| 57 | minesweeper | 12 | 1건 · 코드 2파일 | 0 |  |
| 58 | morse-relay | 3 | 2건 · 코드 2파일 | 0 |  |
| 59 | nonogram | 8 | 2건 · 코드 2파일 | 0 |  |
| 60 | number-memory | 6 | 1건 · 코드 2파일 | 0 |  |
| 61 | offbeat | 9 | 2건 · 코드 2파일 | 0 |  |
| 62 | overdub | 7 | 2건 · 코드 2파일 | 0 |  |
| 63 | overfold | 2 | 1건 · 코드 2파일 | 0 |  |
| 64 | overload | 12 | 1건 · 코드 2파일 | 0 |  |
| 65 | pinwheel | 2 | 1건 · 코드 2파일 | 0 |  |
| 66 | plop-landing | 4 | 2건 · 코드 3파일 | 0 |  |
| 67 | polarity | 10 | 2건 · 코드 2파일 | 0 |  |
| 68 | polytap | 3 | 1건 · 코드 2파일 | 0 |  |
| 69 | pong | 17 | 6건 · 코드 2파일 | 0 |  |
| 70 | prismbox | 3 | 2건 · 코드 2파일 | 0 |  |
| 71 | prospector | 4 | 1건 · 코드 2파일 | 0 |  |
| 72 | pyramid | 6 | 1건 · 코드 2파일 | 0 |  |
| 73 | quadle | 1 | 1건 · 코드 3파일 | 0 |  |
| 74 | quarry | 9 | 1건 · 코드 2파일 | 0 |  |
| 75 | reaction-time | 12 | 3건 · 코드 2파일 | 0 |  |
| 76 | reactor | 10 | 1건 · 코드 2파일 | 0 |  |
| 77 | recoil | 13 | 4건 · 코드 2파일 | 0 |  |
| 78 | reversi | 2 | 1건 · 코드 2파일 | 0 |  |
| 79 | ricochet | 8 | 1건 · 코드 2파일 | 0 |  |
| 80 | ripple | 5 | 1건 · 코드 2파일 | 0 |  |
| 81 | rock-paper-scissors | 14 | 10건 · 코드 2파일 | 0 |  |
| 82 | shadowfit | 14 | 3건 · 코드 2파일 | 0 |  |
| 83 | simon | 5 | 1건 · 코드 2파일 | 0 |  |
| 84 | siteswap | 16 | 1건 · 코드 2파일 | 0 |  |
| 85 | skew | 7 | 3건 · 코드 2파일 | 0 |  |
| 86 | sliding-puzzle | 11 | 2건 · 코드 2파일 | 0 |  |
| 87 | slime-slide | 4 | 2건 · 코드 27파일 | 0 |  |
| 88 | slosh | 9 | 2건 · 코드 2파일 | 0 |  |
| 89 | slotter | 7 | 2건 · 코드 2파일 | 0 |  |
| 90 | snake | 9 | 3건 · 코드 4파일 | 0 |  |
| 91 | sokoban | 4 | 2건 · 코드 2파일 | 0 |  |
| 92 | solitaire | 3 | 1건 · 코드 2파일 | 0 |  |
| 93 | sonar | 1 | 1건 · 코드 2파일 | 0 |  |
| 94 | space-shooter | 8 | 3건 · 코드 2파일 | 0 |  |
| 95 | spider | 4 | 1건 · 코드 2파일 | 0 |  |
| 96 | splice | 2 | 1건 · 코드 2파일 | 0 |  |
| 97 | sprout-sums | 14 | 1건 · 코드 10파일 | 0 |  |
| 98 | stackpot | 7 | 1건 · 코드 2파일 | 0 |  |
| 99 | stakehouse | 10 | 1건 · 코드 2파일 | 0 |  |
| 100 | strata | 9 | 3건 · 코드 2파일 | 0 |  |
| 101 | sudoku | 9 | 4건 · 코드 2파일 | 0 |  |
| 102 | tetris | 5 | 3건 · 코드 4파일 | 0 |  |
| 103 | tic-tac-toe | 8 | 3건 · 코드 2파일 | 0 |  |
| 104 | ticker | 6 | 1건 · 코드 2파일 | 0 |  |
| 105 | tower-stack | 6 | 2건 · 코드 2파일 | 0 |  |
| 106 | tripeaks | 4 | 1건 · 코드 2파일 | 0 |  |
| 107 | turntile | 9 | 3건 · 코드 2파일 | 0 |  |
| 108 | typing-test | 12 | 2건 · 코드 2파일 | 0 |  |
| 109 | umbra | 7 | 1건 · 코드 3파일 | 0 |  |
| 110 | unblock | 8 | 1건 · 코드 5파일 | 0 |  |
| 111 | whack-a-mole | 10 | 1건 · 코드 2파일 | 0 |  |
| 112 | word-guess | 7 | 1건 · 코드 2파일 | 0 |  |
| 113 | word-search | 1 | 1건 · 코드 2파일 | 0 |  |
| 114 | yahtzee | 11 | 1건 · 코드 2파일 | 0 |  |
| 115 | yukon-solitaire | 3 | 1건 · 코드 2파일 | 0 |  |
| 116 | zero-hour | 7 | 1건 · 코드 2파일 | 0 |  |

## 수정 기록 (본문을 엔진에 맞춤 — 엔진·판·점수·저장 키 불변)

| slug | 위치 | 규칙 | 수정 전 | 수정 후 | 코드 근거 |
|---|---|---|---|---|---|
| rock-paper-scissors | src/lib/games/gameIntros.ts:54 (About) | C3 ×2 · C4 · 사람 판독 1(coin-flip) | "even coin-flip"(사람 판독) · "after a loss most players switch … which you can anticipate"(C3) · "a predictable human is easy prey"(C3) · "tracks your best streak between games"(C4) | 컴퓨터는 매 판 세 수를 1/3씩 독립 무작위로 뽑고 이력을 안 봄 → 패턴 읽기는 사람 상대 연습으로 한정 · 연속 승은 2연승부터 화면 표시 · 저장은 누적 승·패·무만 | src/lib/games/rps/engine.ts:8 (수 3개) · :44-48 (computerMove = floor(rng×3), 이전 판 미참조) · :70 (streak은 패·무에서 0) · src/components/games/GameRps.tsx:97 (rng = Math.random) · :83 (불러올 때 streak 0) · :103 (localStorage엔 tallies만) · :318-323 (streak ≥2일 때만 표시) · :30·:214 (first to 3/5) |
