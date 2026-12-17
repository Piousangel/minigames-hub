# 출시 브리프 — 꽃담 정원 '오늘의 정원' (2026-12-10 공개 목표, PR #333 · 앞 카드 #371)
상태: 확정 ([12-02 꽃담 회의 Slack](https://w1795522162-mrs525437.slack.com/archives/C0CLG4R8VPG/p1796184887167439?thread_ts=1796155838.260929&cid=C0CLG4R8VPG), D-1202-13) · 양식 [LAUNCH-BRIEF](../LAUNCH-BRIEF.md)
> **숫자 칸(⟨…⟩)은 #333 재선정 PR의 솔버 출력 값으로만 채운다.** 그 전에는 어떤 게시물에도 숫자를 쓰지 않는다. 세트 숫자는 #372(12판 교체) 라이브 뒤에만 쓴다.

## 메시지
- 한 줄(영어): One small garden a day, the same for everyone — fence Mallang in with every flower and keep the burrs out, in as few turns as you can.
- 한 줄(한국어): 매일 모두에게 같은 정원 한 판 — 꽃은 다 담고 덤불은 밖으로, 가장 적은 턴으로.
- 사실 3개:
  1. 5×5 판, 한 턴 = 0~2칸 뛰고 → 선 칸 옆에 울타리 1개, 목표 = 말랑이 영역에 꽃 전부 + 덤불 0 (`src/lib/games/fencegarden/engine.ts` 규칙 v2, 라이브 소개문).
  2. 오늘의 정원은 UTC 날짜로 정해진 같은 판, 꽃 2~3송이가 서로 떨어져 있고 판마다 최소 턴 + 2턴 여유, 연속 기록 저장 (#333, D-1202-11·12).
  3. 풀 364판 전부 '꽃만 작게 감싸기' 솔버(정원 ≤ 꽃 잇는 최소 칸 + 1)가 턴 한도 안에 못 푼다 — 생성기 관문(#371)이 보장, 최소 턴 분포 3턴 104 · 4턴 260(월·화 3턴, 수~일 4턴), 한 수 앞 봇 최대 24.9%(#333 재선정 출력 — `scripts/fence-daily-pool.mts pick`, `check` 364판 실패 0).
- 쓰지 않는 사실: 옛 세트 수치(첫 수 341개 중 45개·1번 판 29개 중 1개·'1~6번 3턴 7~12번 4턴'), 옛 풀 수치(3턴 174·4턴 190·봇 14.7%/24.9%), '답은 순서' 문구(새 세트 #372 라이브 전).
- 새 세트 숫자(#372·#668, **라이브 확인 뒤에만**, 솔버·봇 출력 — PR 본문 판 표): 12판 모두 꽃 2~3송이·서로 3칸 이상, ≤2칸 상자가 최소 턴에 푸는 판 0/12(옛 세트 8/12), 상자 봇(정원 ≤ S+1·S+2) 한도 안 해 0/12, 첫 수 305개 중 최소 턴 유지 16개·한도 안 불가능 4개, 1번 판 첫 수 18개 중 1개, 무작위 봇 1% 미만·한 수 앞 봇 최고 약 4분의 1(시드 7개 반복 측정 21.3~25.5%, 시드 하나의 상한 숫자는 쓰지 않음).

## 후크
- Threads(한국어, VOICE 1장 반말 1인칭 — D-1202-24에서 정정): "꽃만 쏙 감싸면 울타리가 모자라 — 덤불을 가둬 봐. 오늘은 모두 같은 정원 한 판이야."
- Bluesky(영어): "A tiny pen around the flowers won't do it — fence the burrs out instead. Same garden for everyone today."
- GeekNews(한국어, 제작기): "솔버로 내 퍼즐의 '꼼수'를 찾아 막은 이야기 — 꽃담 정원 오늘의 정원"

## 채널·게시 일정 (하루 1채널, 같은 경로·채널 14일 중복 0, 같은 채널 이틀 연속 0 — 계획 D-1202-06 2주차 칸)
| 날짜·시각(KST) | 채널 | 언어 | 방식 | URL(태그 포함) | 조건 |
|---|---|---|---|---|---|
| 12-11 금 10:00 | GeekNews Show GN | 한국어 | 수동(오너) | `https://quickminigames.site/fence-garden?daily=1&ref=gn-fence` | #333(새 풀) 라이브 + `?daily=1` 착지(#439) 머지 + 오너가 그날 질문에 답할 수 있음(확인 마감 12-10 18:00). 아니면 12-18 이후 |
| ~~12-12 토~~ → 12-14 월 08:00(권고, 오너 결정 대기 — 12-10 Bluesky Sprout과 같은 주 2건 해소, D-1203-14) | Bluesky | 영어 | 큐 PR | `https://quickminigames.site/fence-garden?daily=1&ref=bluesky-fence` | #333 라이브 + #439. 대안 12-17 |
| 12-13 일 12:30 | Threads | 한국어 | 큐 PR | `https://quickminigames.site/fence-garden?daily=1&ref=threads-fence` | #333 라이브. 아니면 12-21 이후(옛 세트 대체본 쓰지 않음 — 옛 세트엔 상자 꼼수가 남음) |
| 12-05 → 12-19 이후 → **12-20 일 23:00**(12-13 오너, #646) | Reddit r/WebGames | 영어 | 수동(오너) | 태그 `reddit-fence-daily`(`reddit-fence`는 게시 전 오염). 초안 [2026-12-20](../drafts/2026-12-20-fence-garden-webgames.md) | #372(새 12판) 라이브 + 계정 관문 + #439(PR #649). `docs/marketing/2026-12-05.md`는 쓰지 않는다 |
- draft #368(연재, 오너 승인 대기)의 꽃담 3건(12-07 Threads `threads-fence`, 12-10 Bluesky `bluesky-fence`, 12-13 Bluesky `bluesky-fguide`)은 위 일정과 같은 경로·채널 14일 안에 겹치고 옛 수치를 쓰므로 승인하지 않는다(오너 지원 요청). 공략 글(`bluesky-fguide`)은 #372 공략 개정 뒤 3주차로.

## 장면
| 장면 | 파일(docs/marketing/images/2026-12/) | 쓰는 곳 | alt |
|---|---|---|---|
| 데일리 판 첫 화면(리본 `Daily · Dec N`, 울타리 0개) | `fence-garden-daily-start.jpg`(#333 빌드·라이브 캡처) | Threads·Bluesky | A jelly named Mallang on a 5×5 daily garden with two flowers far apart |
| 꽃만 감싸다 울타리가 모자란 실패 화면(덤불 경로 빨간 점선) | `fence-garden-daily-short.jpg` | GN·예비 | Red dashed path shows a burr still reaching Mallang through an open side |
| 드래그 울타리 미리보기(1턴) | `fence-garden-daily-drag.jpg` | 예비 | |
| 결과 시트 연속 띠 | `fence-garden-daily-result.jpg`(전날 판 또는 체험 판으로만) | GN 본문 | |
- 금지: 당일 데일리 판의 최종 울타리 배치, 결과 시트에 최종 배치가 보이는 장면, 1칸 상자 장면, 풀이 GIF. 캡처는 Playwright(390×844, dpr 2), 이미지 생성 0. 1366 장면은 #333의 1366 조건(판 ≥280px) 충족 뒤에만.

## 측정
- 태그: `gn-fence`·`bluesky-fence`·`threads-fence`(·`reddit-fence` 연기). 큐 URL에 직접 쓴다. 데일리 공유 링크 태그는 #344 머지 뒤.
- 기준선(12-02 지표 파일): 외부 태그 7일 0, fence-garden 게임별 이벤트 상위 10 밖(<20, 판 수 아님), share_copy 사이트 전체 7일 2.
- 판정: 게시별 +72시간 태그 distinct vid ≥3(#400 분해 쿼리, D-1202-24 — hit는 점검 이벤트로 오염된 사례가 있어 대체). 데일리 공개 +7일(12-17)·+14일(12-24): `fg_return_d1` vid ÷ 전날 `fg_daily_done` vid, 공유율 `share_copy` vid ÷ `fg_daily_done` vid. n<30이면 '표본 부족'.
- 지금 못 재는 것: 데일리 완료 판 수·재방문(결과 이벤트 #343), 공유 유입(#344 전).

## 위험
- 사실 확인 못 한 문장: 사실 3의 숫자 칸 — #333 재선정 출력 전에는 쓰지 않는다. 옛 공략(`/guides/fence-garden`)이 #372 전까지 1칸 상자 요령을 가르치므로 게시물에서 공략으로 링크하지 않는다.
- 미출시 홍보: #333 라이브 확인 전 큐 PR 머지 금지(조건 칸).
- 스팸: 같은 날 2채널 0, 경로·채널 14일 0, 댓글은 오너만. 말랑 미끄럼길 0(`slime`·`미끄럼` grep 0).
- 계정·토큰: Reddit 계정 관문 미확인, Threads 토큰 시크릿 교체 필요 가능성(12-02 지표).

## 12-03 회의 5회차 보강 (D-1203-14)
- **착지**: 쿼리 없는 `/fence-garden`은 튜토리얼 → 옛 세트 1번 판(1칸 상자로 최소 턴에 풀림)으로 간다. 모든 게시 URL은 `?daily=1&ref=<태그>`이고, #439(첫 방문자도 튜토리얼 뒤 데일리)가 머지되기 전에는 게시하지 않는다(그 채널을 미룬다).
- **숫자 칸**: #333이 '3턴 104 · 4턴 260, 한 수 앞 봇 최대 24.9%'로 채운다. 12-03 회의에서 364판 전부 재측정해 같은 값 확인(최대 slot 42·seed 11922 — 옛 풀 값과 같은 것은 우연).
- **난도 문구**: 12-11~13 판은 4턴, 한 수 앞 봇 8.0·1.0·0.0%로 그 주 가장 어렵다. '쉽다·금방' 약속 금지(한도 min+2·Undo로 깰 수 있음은 보장).
- **GN 본문**: 연습 12판은 12-15 교체(#372)라고 밝히고 공략 링크 0.
- **장면**: #333 머지 뒤 라이브(EPOCH 뒤, `?ref=qa`·`/api/**` 차단)에서 12-10 18:00까지. 4:5는 리본부터 판 아래 +16px를 clip해 1080×1350 크림 여백에 얹는다(이미지 생성 0, 화면 내용 편집 0). alt는 찍은 판에 맞춰 다시 쓴다.
- **측정**: 태그 `bluesky-fence 5`·`threads-fence 5`·`reddit-fence 7`명이 게시 전에 이미 잡혔다(12-04 지표). 게시 시각 이후, `tag=qa` vid와 게시 전 같은 태그 vid를 뺀 distinct vid로만 판정(#410). #403이 늦으면 D1·공유율 판정은 #403 머지일 +7부터.
