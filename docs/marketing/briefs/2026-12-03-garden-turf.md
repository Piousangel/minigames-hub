# 출시 브리프 — Garden Turf (2026-12-03 공개, PR #300)
상태: 확정 ([12-02 마케팅 회의 Slack](https://w1795522162-mrs525437.slack.com/archives/C0CLG4R8VPG/p1796179727479209?thread_ts=1796155838.260929&cid=C0CLG4R8VPG), D-1202-06) · 양식 [LAUNCH-BRIEF](../LAUNCH-BRIEF.md)

## 메시지
- 한 줄(영어): A two-player garden board game — move, build a fence, and wall more of the nine flowers into your side than your rival. Play a friend on one phone or the computer.
- 한 줄(한국어): 폰 하나로 둘이, 또는 컴퓨터와 하는 정원 땅따먹기 — 울타리로 꽃을 더 많이 내 쪽에 가두면 이긴다.
- 사실(출처: PR #300 브랜치 `src/lib/games/gameIntros.ts`·`registry.ts`):
  1. 7×7 정원, 꽃 9송이(네 귀퉁이 4 · 가운데 세로줄 3 · 가운데 가로줄 2), 말랑이(젤리) vs 토리(다람쥐), 편당 말 2개.
  2. 한 턴 = 말 하나를 일직선으로 0~2칸 + 선 칸 옆 울타리 1개(필수). 두 편이 울타리로 완전히 갈리면 끝, 내 말이 있는 구역의 꽃 수로 승부, 동점은 넓이.
  3. 한 기기 2인(번갈아) 또는 컴퓨터 Easy·Normal. 무료.
- 쓰지 않는 사실: '보통 컴퓨터가 쉬움을 100판 중 98판 이김'(처음 보는 사람이 끌릴 문장이 아님), '가입 없이'(소개문에 없음 — 사실이지만 이번 글에는 넣지 않음). 게임 안 첫 판 예시 문구는 'Most flowers wins'(콘텐츠 확인, `GardenTurf.tsx:598`) — 후크와 충돌 없음.

## 후크
- Threads(한국어): "넓은 빈 땅보다 꽃 두 송이 든 좁은 땅이 이기기도 해요."
- Bluesky(영어) A: "A small patch with two flowers can beat a big empty field." (소개문 문장) / B(예비): "Two players, one phone, a 7×7 garden — and every move ends with a fence."

## 채널·게시 일정
| 날짜·시각(KST) | 채널 | 언어 | 방식 | URL(태그 포함) |
|---|---|---|---|---|
| 12-03 목 12:30 | Threads | 한국어 | 큐 PR(오너 머지 = 게시) | `https://quickminigames.site/garden-turf?ref=threads-turf` |
| 12-04 금 08:00 | Bluesky | 영어 | 큐 PR | `https://quickminigames.site/garden-turf?ref=bluesky-turf` |
- Reddit·GeekNews는 이번 2주에 Garden Turf로 쓰지 않는다(혼자 바로 하는 1인 게임이 아니고 사람 상대 승률이 아직 검증되지 않음 — 그로스·커뮤니티 일치). 2주차 성과를 보고 다시 정한다.
- 게시 전 확인(오너): ① #300 머지·배포 Actions 성공·`/garden-turf` 200 ② Threads 토큰 상태(12-02 지표 '새 토큰 발급 — 시크릿 교체 필요할 수 있음') ③ 큐 파일 날짜 = 머지하는 날.

## 장면
| 장면 | 파일 | 쓰는 곳 | alt(요지) |
|---|---|---|---|
| 2인 끝난 판 'Tori wins! 4 to 3'(넓은 파랑 땅 꽃 3 vs 좁은 주황 땅 꽃 4 — 후크를 그대로 보여 줌) | `docs/marketing/images/2026-12/garden-turf-result-2p.jpg` | Threads·Bluesky | 큐 파일 alt |
| 컴퓨터전 결과(꽃 2–2, 넓이로 승) | `garden-turf-result.jpg` | 예비 | |
| 메뉴(규칙 3줄·모드) | `garden-turf-menu.jpg` | 예비 | |
| 컴퓨터전 중반(울타리·'+3 likely (ringed)') | `garden-turf-mid.jpg` | 예비 | |
| GIF 컴퓨터와 몇 수 | `garden-turf-vs-computer.gif` | 수동 채널 예비(이번 2주 미사용) | |
- 캡처: PR #300 빌드(48934fa)를 Playwright로(390×844, dpr 2, 이미지 생성 0). 2인 결과는 e2e '고정 시드 2인 한 판' 수순 그대로(엔진 값 [3,4]와 화면 일치). 공개 뒤 라이브 화면이 다르면 다시 찍어 교체한다.
- og:image: `/garden-turf` OG(말랑이·토리 양쪽, PR #300 `gardenCard.tsx`). 두 게시 모두 이미지 첨부라 링크 카드에 기대지 않는다.

## 측정
- 태그: `threads-turf`·`bluesky-turf`(큐 URL에 직접 씀 — 스크립트는 ref가 있으면 덮어쓰지 않는다). 지표 파일 '유입 태그(?ref=, 7일)' 줄.
- 판정(데이터 담당): 게시당 외부 태그 hit ≥ 5(12-10 파일 = 공개 +7일). `garden-turf`는 지표 파일 '게임별 이벤트'에 view·dwell·next 합으로만 보인다 — **판 수가 아니다**(결과 이벤트 없음, PR #300 '공개 뒤 측정'). 14일 합은 12-17에 AE 직접 조회.
- 기준선: garden-turf 0(미공개), 외부 태그 7일 0(12-02 파일).
- 지금 못 재는 것: 판 수·완주·2인 선공 승률 → 카드 'Garden Turf 결과 이벤트(finish)'.

## 위험
- 스팸: 같은 날 다른 채널 0, 같은 URL·채널 14일 0. 댓글·답장은 사람(오너)만.
- 말랑 미끄럼길: 본문·장면·링크 0(말랑이는 Garden Turf 캐릭터로만).
- 공개 지연(#300 머지 실패) 시: 큐 PR을 머지하지 않고 날짜를 바꿔 다시 올린다(스크립트는 오늘·어제 파일만 게시).
