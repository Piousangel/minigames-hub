# 출시 브리프 — Sprout Sums (2026-12-03 공개 — 오너 12-03 '오늘 오후 공개'로 12-05에서 당김, 파일명은 링크 유지를 위해 그대로 · 공개 전환 PR-B #413 · 앞 PR #387 G2 · 카드 #383)
상태: 확정 — 최소 양식(LAUNCH-BRIEF 2장 '급한 공개' 조항, [12-02 회의 5회차 Slack](https://w1795522162-mrs525437.slack.com/archives/C0CLG4R8VPG/p1796217416389429?thread_ts=1796155838.260929&cid=C0CLG4R8VPG), D-1202-20). 장면 파일·숫자 칸은 공개 +2일(12-05) 안에, 늦어도 첫 게시(12-07) 전에 채운다. · 양식 [LAUNCH-BRIEF](../LAUNCH-BRIEF.md)
> **숫자 칸(⟨…⟩)은 G2 `gate.test`·봇 보고 출력 값으로만 채운다.** 그 전에는 어떤 게시물에도 숫자를 쓰지 않는다. 원작(방송) 이름·'방송' 단어는 쓰지 않는다.

## 메시지
- 한 줄(영어): Find every 3-pot vine that makes today's number.
- 한 줄(한국어): 맞닿은 화분 3개를 이어서 오늘의 꽃 수를 만드는 덩굴, 전부 찾아 봐
- 사실 3개:
  1. 3-4-3 벌집 화단 화분 10개, 맞닿은 3칸 덩굴 40개. 계산은 물뿌리개의 시작 수에서 읽기 순서(위→아래, 왼→오)로 세 칸 기호를 모두 적용한다(G1 spec 3장, `src/lib/games/sproutsums/engine.ts`).
  2. 하루 한 판(UTC 날짜), 답 개수는 요일별 월·화 2 · 수·목·금 3 · 토·일 4, 실수 3번이면 끝나고 놓친 덩굴을 보여 준다(`daily.ts` `DAILY_K`).
  3. 무작위로 그어 다 찾을 확률 ⟨K=2 n% · K=4 n%⟩, 탐욕 봇 검사 수 요일별 p90 ⟨n⟩ 이하(G2 관문 출력).
- 쓰지 않는 사실: 화면에 없는 규칙 용어(점프 덩굴 등), 개인 기록 지어내기, 다른 게임과의 비교.

## 후크
- Threads(한국어, 반말 1인칭): "식을 안 쓰고 화분을 줄로 이어서 푸는 숫자 퍼즐 만들었어 🌱" / 둘째 안 "오늘 답은 딱 몇 개뿐, 실수는 3번까지야"
- Bluesky(영어): "I made a daily number puzzle where you never type an equation — you drag a vine through three pots." / 둘째 안(숫자 칸이 채워진 뒤만) "I checked that random guessing finds every answer on only ⟨n⟩% of boards."

## 채널·게시 일정 (하루 1채널, 같은 경로·채널 14일 중복 0, 같은 채널 이틀 연속 0)
| 날짜·시각(KST) | 채널 | 언어 | 방식 | URL(태그 포함) | 조건 |
|---|---|---|---|---|---|
| 12-03 목(공개) | — | — | — | — | 외부 게시 0. 홈 히어로 New는 12-03 Garden Turf, 12-04 UTC부터 Sprout Sums(#413 리뷰 ②) |
| 12-07 월 12:30 | Threads | 한국어 | 큐 PR(오너 머지 = 게시) | `https://quickminigames.site/sprout-sums?ref=threads-sprout` | 라이브 200. 이날은 UTC로도 12-07이라 K=2 판. Garden Turf가 12-07에 공개되면 12-11 이후 Threads 빈 날로 |
| 12-10 목 08:00 | Bluesky | 영어 | 큐 PR(오너 머지 = 게시) | `https://quickminigames.site/sprout-sums?ref=bluesky-sprout` | 앞뒤 날 Bluesky 없음 확인 |
- Reddit·GeekNews는 이번 2주에 쓰지 않는다.
- 12-07 주 Threads가 4건이 되면(VOICE 주 2~3회) 다른 큐(#368)의 칸 조정은 오너 몫이다.
- 공개일이 오너 결정으로 바뀌면: 첫 Threads = 공개 뒤 첫 월·화(K=2) 12:30, Bluesky = 그 +3일 08:00. 같은 규칙으로 다시 확인한다.

## 장면
| 장면 | 파일(docs/marketing/images/2026-12/) | 쓰는 곳 | alt |
|---|---|---|---|
| 풀 밖 시범 판 첫 화면(화단·물뿌리개 시작 수·오늘의 꽃 수·○○○○) | `sprout-sums-start.jpg`(공개 +2일 안) | Threads·Bluesky | A honeycomb flower bed of ten pots with a watering can showing the starting number |
| 시범 판에서 틀린 덩굴의 계산 줄("21 — 3 모자라요") | `sprout-sums-miss.jpg` | 예비 | The calculation line shows a vine that lands 3 short of today's number |
- 금지: 데일리 풀의 어떤 판(오늘·미래), 놓친 덩굴 공개 화면, 찾은 덩굴이 보이는 장면, G3 시안 캡처. 캡처는 Playwright 390×844(dpr 2), 이미지 생성 0.

## 측정
- 태그: `threads-sprout`·`bluesky-sprout`(큐 URL에 직접). 데일리 공유 링크 태그는 #344 소관.
- 기준선: sprout-sums 이벤트 0(미공개). 12-03 지표 파일 외부 태그 상위 bluesky-2048 21 · threads-unblock 20.
- 판정: 게시별 +72시간 태그 view hit ≥5(12-10·12-13). 공개 +7일(12-12)·+14일(12-19) 시작(`sprout_start`) 대비 완료(`result_sheet`) ≥50%, D1 재방문 vid ≥15%(n<30이면 '표본 부족').
- 지금 못 재는 것: 공유 유입(#344 전), 개별 덩굴 탐색 순서.

## 위험
- 사실 3의 숫자 — G2 출력 전에는 쓰지 않는다.
- 미출시 홍보: 공개 PR-B 머지·라이브 확인 전 큐 PR 머지 금지.
- 스팸: 같은 날 2채널 0, 댓글은 오너만. 말랑 미끄럼길·원작 이름 0.
- 계정·토큰: Threads 토큰 시크릿 확인 필요 가능성(12-02 지표).
