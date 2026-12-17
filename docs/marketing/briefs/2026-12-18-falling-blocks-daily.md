# 출시 브리프 — Falling Blocks '오늘의 블록' Play next·스포트라이트 편입 (2026-12-19 편입, PR #724(카드 #704) B2 · 앞 #422·#579)
상태: 확정 ([12-17 마케팅 회의](https://w1795522162-mrs525437.slack.com/archives/C0CLG4R8VPG/p1797476023025029?thread_ts=1797451974.940249&cid=C0CLG4R8VPG)) · 양식 [LAUNCH-BRIEF](../LAUNCH-BRIEF.md)
> 이 출시는 **새 경로 0**이다. `/tetris?daily=1`은 B1(#579, `DAILY_EPOCH` 12-17)로 이미 열려 있고, B2는 12-19(UTC)부터 Play next 첫 칸 후보(맨 끝)·스포트라이트 후보에 넣을 뿐이다. 엔진·점수·저장 키 변경 0.

## 메시지
- 한 줄(영어): Falling Blocks has a daily board: everyone gets the same order of falling blocks today, and a new order starts at midnight UTC.
- 한 줄(한국어): Falling Blocks에 하루 한 판 '오늘의 블록'을 넣었다 — 같은 UTC 날짜면 모두 같은 순서로 블록이 떨어지고, UTC 자정에 새 순서가 온다.
- 사실 3개(출처 = 코드·테스트 그대로):
  1. 같은 UTC 날짜면 모두 같은 조각 순서 — 7-bag 셔플에 날짜 시드만 넣고 엔진은 그대로(`src/lib/games/tetris/daily.ts`, #422).
  2. 날마다 운 차이가 작다 — 출시일부터 364일 전수, '낮고 평평하고 구멍 적은 자리'를 고르는 1수 탐욕 봇(판마다 최대 150조각)의 줄 수 p90/p10 ≤ 1.5(vitest `daily.test.ts`). 12-17 재측정(`BLOCKS_DIST=1`): p10 53 · p50 57 · p90 59줄(≈1.11). 150조각이면 최대 60줄이라 p90은 천장 근처다. 내부 근거로만 쓰고, 게시물·alt에는 봇 수치·'364일'·'1년 치'를 넣지 않는다.
  3. Daily 한 판이 끝나면 결과 시트에 'n lines cleared · Longest bloom ×n'과 lines·points·days in a row가 나온다. 꽃 0~3송이(5·15·30줄)는 'Share today’s blocks' 공유 글에만 있다(`daily.ts` dailyShareText). 연속은 하루 한 번 센다(`garden:done:<UTC>:tetris`·`garden:streak:tetris`). Classic 최고 점수(`best:tetris`)는 Daily 판에서 읽지도 쓰지도 않는다.
- 쓰지 않는 사실: '세계 최초·유일' 같은 비교, 리더보드(데일리 리더보드 없음), 'Tetris' 이름(상표 — 게시물은 'Falling Blocks'만).

## 후크
- Bluesky(영어): "I gave Falling Blocks a daily board: today everyone gets the same order of blocks, and a new one starts at midnight UTC. How many lines can you clear? #webgames #puzzle"
- Threads(한국어, VOICE 반말 1인칭, 예비 — 이번 일정 Threads 0): "내가 만든 블록 정원 Falling Blocks에 하루 한 판을 넣었어 🌱 / 같은 날이면 다들 같은 순서로 블록을 받아 / 그래서 오늘 무너지면 순서 탓은 못 해 / 다 같은 순서로 하는 거, 더 긴장돼 아니면 오히려 편해? / #웹게임"

## 채널·게시 일정 (하루 1채널, 같은 URL·채널 14일 중복 0, 같은 채널 이틀 연속 금지)
| 날짜·시각(KST) | 채널 | 언어 | 방식 | URL | 조건 |
|---|---|---|---|---|---|
| 12-30(수) 23:00 | Bluesky | 영어 | 큐 PR(당일 방식 A, 오너 머지 = 게시) | `https://quickminigames.site/tetris?daily=1&ref=bluesky-blocks-daily` | B2 머지·라이브 `/tetris?daily=1` 200(`?ref=qa`로만 확인) · 12-28~01-03 주 샌드랩 Bluesky 0(같은 계정) · posted.json `at` 기록 · 판정 밖(기록만) |
- 태그는 `bluesky-blocks-daily`(20자, 상한 안). 옛 `threads-blocks`와 문자열이 달라 섞이지 않는다.
- Threads 0 — 12-21~01-03 Threads 칸은 12-23·12-28 글의 72시간 창·이틀 연속 금지에 막히고, 12-20 샌드·12-28 꽃담과 같은 '다 같은 판' 틀이 겹친다.

## 장면
| 장면 | 파일(docs/marketing/images/2026-12/) | 쓰는 곳 | alt |
|---|---|---|---|
| Daily 판 첫 화면(토글 'Daily ✓', 안내 줄 'Today’s blocks · Daily #n · same pieces for everyone', 0줄) | `falling-blocks-daily-start.jpg` — 라이브 12-19 뒤, 게시일과 다른 UTC 날짜의 판을 Playwright 390×844 dpr 2.77(가로 1080)로 찍어 1080×1350으로 자르기만(판 세로 60% 이상) | 게시 1장 | Falling Blocks daily mode at the start: the Daily toggle is on, the line reads “Today’s blocks · Daily #n · same pieces for everyone”, and 0 lines are cleared. |
| 결과 시트(n lines cleared · Longest bloom) | 전날 판으로만 | 예비 | |
- 금지: 당일 판의 조각 순서 전체가 보이는 녹화(오늘 판 스포일러), 이미지 생성.

## 측정
- 태그: Play next 첫 칸·오버레이·시트 Next = `/tetris?ref=next&daily=1`(`next`는 모든 게임 공통). 게시 태그 `bluesky-blocks-daily`. 게시 시 posted.json `at` 필수(없으면 태그 vid가 전부 '게시 전'으로 빠짐).
- 기준선: tetris 퍼널의 12-17·12-18 UTC 일별 행 `blocks_daily_start`·`blocks_daily_done` distinct vid. 12-19 00:00 UTC 뒤 수집본(2026-12-20.md 최종본, 없으면 12-21.md)에서 읽는다. B2 머지 시각(UTC)을 적고 그 뒤는 'Daily 필터 노출 포함'으로 표시.
- 판정: 2026-12-27.md의 12-19~25 UTC 일별 행 한 번(주 행은 쓰지 않음). `blocks_daily_done` distinct vid가 3명 이상이고 기준선 일평균×7보다 크면 '신호 있음', 아니면 숫자와 '표본 부족'만 적는다(실패 아님). Play next 몫 = 페이지 주소에 `tetris?ref=next&daily=1`가 든 start vid — 지표 줄을 추가하기 전에는 '측정 불가'. `next_daily`는 쓰지 않는다(출발 페이지 slug). 12-26 이후(12-30 스포트라이트·게시)는 판정에 넣지 않고 게시 태그의 '게시 뒤' vid만 기록한다.

## 위험
- 상표: 게시물·alt에 'Tetris' 0(slug `tetris`는 URL에만).
- 게시물·alt에 '화단'·봇 수치·'364일'·'1년 치' 0.
- 미출시 홍보: B2 머지·12-19 라이브 확인 전 큐 PR 머지 금지.
- 오너 보류 항목 해당 없음(말랑 미끄럼길 0).
