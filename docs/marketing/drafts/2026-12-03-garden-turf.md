# 커뮤니티 글 초안 — Garden Turf (12-03 공개)

> **초안이다. 게시 큐가 아니다.** 머지해도 아무 데도 올라가지 않는다. 자동 채널 글은 이미 큐 PR #348·#349(오너 승인 대기)에 있고, 수동 채널 글은 오너가 자기 계정으로 직접 올린다. 양식·검사: [COMMUNITY.md](../COMMUNITY.md), 결정 `D-1203-07`·`D-1203-08`.
> 사실 출처: `src/lib/games/gameIntros.ts`(garden-turf 소개문), DECISIONS 'Garden Turf 정원 고유 규칙 = 꽃 점수'(#331), 브리프 [2026-12-03-garden-turf](../briefs/2026-12-03-garden-turf.md). 쓰지 않는 사실: '보통이 쉬움을 100판 중 98판 이김'(브리프), 원작 이름.

| 채널 | 언제 | 상태 |
|---|---|---|
| Threads | 12-03(목) 12:30 | **#348 그대로**(아래는 참고 사본). 12:30을 넘기면 12-04 12:30(D-1203-05) |
| Bluesky | 12-04(금) 08:00 | **#349 그대로**(참고 사본) |
| Reddit r/WebGames | 이번 2주 0. 가장 이르면 꽃담 Reddit(12-19 이후) +2주 | 조건: #343 결과 이벤트로 컴퓨터 Normal 사람 승률 n≥30·30~60% 확인, 오너 계정 관문 |
| GeekNews Show GN | 이번 2주 0. 12-11 꽃담 GN 반응을 본 뒤 회의 | 조건: GN 재게시 제한(같은 도메인) 판단, 오너가 그날 댓글 응대 |
| 카페·디스코드 | 이번 2주 0 | 조건: 오너가 실제로 활동하는 곳의 홍보 게시판, 그날 공지 확인 |

## 1. Threads (한국어, 반말) — #348 사본
```
말랑이랑 토리가 땅따먹기 하는 게임 만들었어 🌼
한 턴에 말 하나 옮기고, 그 옆에 울타리 하나 치는 게 전부야
근데 땅 넓이가 아니라 울타리 안 꽃 개수로 이겨서, 넓게 먹고도 지는 판이 은근 나와. 사진이 딱 그 판이야 (4대 3)
폰 하나로 둘이 해도 되고 컴퓨터랑 해도 돼. 한 판 해보고 몇 대 몇 나왔는지 알려줘~
#보드게임
```
- 링크 `https://quickminigames.site/garden-turf?ref=threads-turf` · 이미지 `garden-turf-result-2p.jpg`
- 검사 메모(고치지 않음 — 오너 승인 몫): "(4대 3)" 괄호 1개가 COMMUNITY 7장 '괄호 설명 0'에 걸린다(경미). 고친다면 "사진이 딱 그 판인데 4대 3이야". 이미지는 780×1688이라 4:5가 아니다 → 오너 지원 요청(크롭본 교체 여부).

## 2. Bluesky (영어) — #349 사본
```
I made a two-player garden game where the bigger turf can lose: you score flowers fenced into your side, not tiles. Here Mallang held 22 tiles to Tori's 14 and still lost, 3 flowers to 4. #boardgame #webgames
```
- 링크 `https://quickminigames.site/garden-turf?ref=bluesky-turf` · 이미지 같은 파일(4:5 아님, 위와 같은 요청).

## 3. Reddit r/WebGames (영어, 수동) — 예비
제목:
```
Garden Turf: a two-player fence-and-flowers board game for one phone or against the computer
```
본문(텍스트 글, 또는 링크 글의 첫 댓글):
```
I made this small browser board game. On your turn you move one piece up to two tiles in a straight line, then you must build one fence next to where it stands.

When the two sides are fenced apart, whoever's pieces hold more of the nine flowers wins, so a small patch with two flowers can beat a big empty field.

Free, works on phone and desktop. You can pass one device between two players or play the computer on Easy or Normal. Does Normal feel fair to you, or too easy to wall in?
```
- 링크 `https://quickminigames.site/garden-turf?ref=reddit-turf`
- 이미지(이미지 글로 올릴 때): 4:5 크롭본만. 원본 780×1688·GIF는 쓰지 않는다.
- 하지 않을 것: 업보트 부탁, 같은 날 다른 서브, 컴퓨터 승률 수치(검증 전).

## 4. GeekNews Show GN (한국어, 평서체, 수동) — 예비
제목:
```
Show GN: Garden Turf - 폰 하나로 둘이 하는 정원 울타리 땅따먹기
```
본문:
```
제가 만든 2인용 보드게임입니다. 설치 없이 브라우저에서 바로 되고, 폰 하나를 번갈아 넘기거나 컴퓨터와 둘 수 있어요.

7×7 정원에서 말 하나를 일직선으로 두 칸까지 옮긴 뒤, 그 칸 옆에 울타리를 꼭 하나 칩니다. 울타리는 양쪽 모두를 막아서 판이 조금씩 갈라지고, 두 편이 완전히 갈리면 내 말이 있는 구역의 꽃 수로 승부가 납니다.

점수를 넓이로 할지 꽃으로 할지 고민하다 꽃 9송이를 양쪽에 똑같이 고정해 두고 꽃 수로 이기게 정했습니다. 그러자 가운데가 진짜 싸움터가 되고, 넓게 먹고도 지는 판이 나오더군요. 넓이는 동점일 때만 씁니다.

컴퓨터 보통 난이도는 두 수 앞을 봅니다. 사람이 상대하기에 너무 쉬운지, 첫 수 안내가 충분한지 의견을 듣고 싶습니다.
```
- 링크 `https://quickminigames.site/garden-turf?ref=gn-turf`(GN은 링크 글 — 이미지 대신 `/garden-turf` og:image 확인)

## 5. 카페·디스코드 (한국어, 평서체, 수동) — 예비
```
제가 만든 2인용 웹 보드게임 하나 소개해요. 말을 옮기고 그 옆에 울타리를 치면서 정원을 나눠 갖는 게임인데, 넓이가 아니라 울타리 안 꽃 수로 이겨서 넓게 먹고도 지는 판이 꽤 나와요.
폰 하나로 둘이 번갈아 하거나 컴퓨터랑 할 수 있어요. 해 보시면 몇 대 몇 나왔는지 궁금해요.
https://quickminigames.site/garden-turf?ref=cafe-turf
```
- 디스코드면 태그를 `discord-turf`로. 카페·서버 이름은 원장 `note`에만.

## 검사 (COMMUNITY 7장, 12-03 진행자)
- 태그 길이: threads-turf 12 · bluesky-turf 12 · reddit-turf 11 · gn-turf 7 · cafe-turf 9 · discord-turf 12 (모두 ≤20, 소문자·`-`)
- 원작명 0 · 과장어 0 · 데일리 없음(스포일러 해당 없음) · 수치는 소개문 값(7×7·두 칸·9송이)만
- 수동 채널 글은 이번 2주 게시 0 — 리듬 칸(수동 합계 같은 주 1건, 2주 1건)은 12-11 꽃담 GN이 쓴다
