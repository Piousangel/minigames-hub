# 출시 브리프 — Falling Blocks '오늘의 화단' Play next·스포트라이트 편입 (2026-12-19 편입, PR #704 B2 · 앞 #422·#579)
상태: 초안 — 머지 전 마케팅 회의 확정 필요(LAUNCH-BRIEF 2번) · 양식 [LAUNCH-BRIEF](../LAUNCH-BRIEF.md)
> 이 출시는 **새 경로 0**이다. `/tetris?daily=1`은 B1(#579, `DAILY_EPOCH` 12-17)로 이미 열려 있고, B2는 12-19(UTC)부터 Play next 첫 칸 후보(맨 끝)·스포트라이트 후보에 넣을 뿐이다. 엔진·점수·저장 키 변경 0.

## 메시지
- 한 줄(영어): Falling Blocks has a daily board: everyone gets the same order of falling blocks today, and a new order starts at midnight UTC.
- 한 줄(한국어): Falling Blocks에 오늘의 화단이 생겼다 — 오늘은 모두 같은 순서로 블록이 떨어지고, UTC 자정에 새 순서가 온다.
- 사실 3개(출처 = 코드·테스트 그대로):
  1. 같은 UTC 날짜면 모두 같은 조각 순서 — 7-bag 셔플에 날짜 시드만 넣고 엔진은 그대로(`src/lib/games/tetris/daily.ts`, #422).
  2. 날 운 편차가 작다 — 364일 전수 '가장 낮은 곳 탐욕 봇' 줄 수 p90/p10 ≤ 1.5(vitest `daily.test.ts`). 12-17 재측정(`BLOCKS_DIST=1`, 판마다 150조각): p10 53 · p50 57 · p90 59줄 → 59/53 ≈ 1.11. 게시물엔 '날마다 운 차이가 작다' 수준으로만, 봇 줄 수를 사람 기록처럼 쓰지 않는다.
  3. 한 판이 끝나면 결과 시트에 줄 수·점수·꽃 0~3송이(5·15·30줄), 연속 기록은 그날 첫 끝부터(`garden:done:<UTC>:tetris`·`garden:streak:tetris`). Classic 최고 점수(`best:tetris`)는 Daily 판과 섞이지 않는다.
- 쓰지 않는 사실: '세계 최초·유일' 같은 비교, 리더보드(데일리 리더보드 없음), 'Tetris' 이름(상표 — 게시물은 'Falling Blocks'만).

## 후크
- Bluesky(영어): "Same falling blocks for everyone today. How many lines can you clear before the bed fills up?"
- Threads(한국어, VOICE 반말 1인칭): "오늘은 다 같은 순서로 블록이 떨어져. 나는 몇 줄까지 갔는지 비교해 보자."

## 채널·게시 일정 (하루 1채널, 같은 URL·채널 14일 중복 0, 같은 채널 이틀 연속 금지)
| 날짜·시각(KST) | 채널 | 언어 | 방식 | URL | 조건 |
|---|---|---|---|---|---|
| 회의가 정함(후보: 12-22 이후 빈 칸) | Bluesky 또는 Threads | 영어/한국어 | 큐 PR(오너 머지 = 게시) | `https://quickminigames.site/tetris?daily=1&ref=<채널>-blocks-daily` | B2 머지·라이브 `/tetris?daily=1` 200 · 12-19~21 Sunflower Drop·원형 중력(12-19 공개) 게시와 같은 날·같은 채널 0 |
- 12-02 큐에 `threads-blocks`(쿼리 없는 /tetris)가 이미 있었다 → 태그는 `-blocks-daily`로 새로 쓴다(옛 태그 오염 방지).
- 게시 0도 허용: 데일리 편입은 재방문 기능이라 자체 노출(Play next·스포트라이트)이 본 채널이다.

## 장면
| 장면 | 파일(docs/marketing/images/2026-12/) | 쓰는 곳 | alt |
|---|---|---|---|
| Daily 판 첫 화면(토글 'Today’s blocks', 블록 0줄) | `falling-blocks-daily-start.jpg` — 라이브 12-19 이후 Playwright 390×844 dpr2 | 게시 1장 | Falling Blocks daily board at the start, with the Today’s blocks toggle on |
| 결과 시트(줄 수·꽃) | 전날 판으로만 | 예비 | |
- 금지: 당일 판의 조각 순서 전체가 보이는 녹화(오늘 판 스포일러), 이미지 생성.

## 측정
- 태그: `?ref=next`(Play next, 기존 `next_daily` 이벤트) · 게시 태그 `<채널>-blocks-daily`.
- 기준선: 12-18 지표 파일의 `blocks_daily_start`·`blocks_daily_done`(B1 12-17 공개 뒤 이틀, Play next 노출 전).
- 판정: 12-19 +7일(12-26)·+14일(01-02) — Play next 첫 칸 tetris 착지(`next_daily` 중 tetris)·`blocks_daily_done` distinct vid. n<30이면 '표본 부족'.

## 위험
- 상표: 게시물·alt에 'Tetris' 0(slug `tetris`는 URL에만).
- 미출시 홍보: B2 머지·12-19 라이브 확인 전 큐 PR 머지 금지.
- 오너 보류 항목 해당 없음(말랑 미끄럼길 0).
