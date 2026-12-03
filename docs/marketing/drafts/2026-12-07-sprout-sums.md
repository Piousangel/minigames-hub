# 커뮤니티 글 초안 — Sprout Sums (공개 12-03 오후 또는 12-05 저녁, 오너 결정)

> **초안이다. 게시 큐가 아니다.** 머지해도 아무 데도 올라가지 않는다. Threads·Bluesky 글은 게시일에 마케팅 루틴이 큐 PR로 옮기고 오너가 머지해야 올라간다. 수동 채널은 오너 계정으로 직접. 양식·검사: [COMMUNITY.md](../COMMUNITY.md), 결정 `D-1203-07`·`D-1203-08`.
> 공개 시각이 12-03 오후로 당겨져도 외부 첫 게시는 그대로다: Threads 12-07(월) 12:30(UTC로도 월요일 → 덩굴 2개 판), Bluesky 12-10(목) 08:00(브리프 '공개일이 바뀌면' 규칙, D-1203-05).
> 사실 출처: 엔진 `src/lib/games/sproutsums/engine.ts`(읽기 순서 적용·곱셈 우선 없음), `daily.ts` `DAILY_K`(월·화 2 · 수~금 3 · 토·일 4), `gate.test.ts:55-59`(무작위로 다 찾을 확률 K=2 0.77% · K=3 0.10% · K=4 0.016%), PR #413 how-to·가이드 문구(공개 PR 머지 뒤 라이브 문구와 다시 대조). 쓰지 않는 것: 원작·'방송', 화면에 없는 규칙 용어, 데일리 풀의 어떤 판, 튜토리얼 예시 판의 답, 찾은·놓친 덩굴 화면.

| 채널 | 언제 | 상태 |
|---|---|---|
| Threads | 12-07(월) 12:30 | 이 초안 → 그날 큐 PR. 조건: `/sprout-sums` 라이브 200, 장면 파일 준비, 같은 날 다른 채널 0 |
| Bluesky | 12-10(목) 08:00 | 이 초안 → 그날 큐 PR. Threads와 채널이 달라 72h 창이 겹쳐도 태그로 나눠 잰다 |
| Reddit r/puzzles | 이번 2주 0. 2주차 지표(12-19 +14일 판정) 뒤 | **단독 글 금지 — 'Promo Weekly' 고정 글 안 댓글만.** 수동 채널 2주 1건 칸이 비어 있을 때 |
| GeekNews Show GN | 이번 2주 0 | 12-11 꽃담 GN 반응·재게시 제한 판단 뒤 |
| 카페·디스코드 | 이번 2주 0 | 오너가 활동하는 곳의 홍보 게시판만 |

## 장면 (아직 파일 없음 — 공개 뒤 찍는다)
- 주 장면: `docs/marketing/images/2026-12/sprout-sums-miss.jpg` — **풀 밖 시범 판**에서 틀린 덩굴의 계산 줄이 보이는 화면(실패 화면). 4:5 1080×1350, 판 세로 ≥60%, 헤더·하단 버튼 잘라 냄, Playwright 실제 캡처만.
- 예비: `sprout-sums-start.jpg`(같은 시범 판 첫 화면).
- 금지: 데일리 풀 판(오늘·미래·지난 판), 첫 방문 안내의 예시 판(가이드에 답이 공개됨), 찾은·놓친 덩굴 공개 화면.
- alt(한국어): "벌집 모양 화단에서 맞닿은 화분 세 개를 이었지만 계산 줄이 오늘의 꽃 숫자에 못 미쳐 잎 하나가 시든 연습 판" / (영어) "A practice garden where a three-pot vine falls short of the bloom number and one leaf wilts"

## 1. Threads (한국어, 반말) — 12-07 12:30
```
식 안 쓰고 화분을 줄로 이어서 푸는 숫자 퍼즐 만들었어 🌱
맞닿은 화분 세 개를 그으면 물뿌리개 물이 위에서부터 차례로 흘러가
오늘의 꽃 숫자에 딱 떨어지면 덩굴이 자라고, 사진처럼 어긋나면 잎이 하나 시들어
월요일 판은 덩굴이 두 개뿐이야. 몇 번 만에 다 찾았는지 궁금해
#퍼즐게임
```
- 링크 `https://quickminigames.site/sprout-sums?ref=threads-sprout`
- 끝 문장 구조: 직전 Threads(#348 "한 판 해보고 몇 대 몇 나왔는지 알려줘~")와 다르게 '궁금해'로 맺는다.
- 계산식(예: 5, +1, ×3)은 본문에 쓰지 않는다 — 장면이 보여 주고, 곱셈 순서 논쟁을 부르지 않는다(D-1203-08 ③).

## 2. Bluesky (영어) — 12-10 08:00
```
I made a daily number puzzle where you never type an equation: you drag a vine through three touching pots and the water runs top to bottom through their tags. Mondays hide two vines, weekends four. #webgames #puzzle
```
- 링크 `https://quickminigames.site/sprout-sums?ref=bluesky-sprout` · 글자 수는 URL 포함 300 이하(아래 검사)

## 3. Reddit r/puzzles — Promo Weekly 고정 글 댓글 (영어, 수동) — 예비
```
I made Sprout Sums, a daily number puzzle with no typing: join three touching pots and the water runs from the start number through their tags, top to bottom. Find every vine that lands on the day's number before three wrong vines wilt your leaves.
Is the fixed top-to-bottom order easy to read, or does it trip you up?
https://quickminigames.site/sprout-sums?ref=reddit-sprout
```
- 단독 글로 올리지 않는다. 그 주 고정 글이 없으면 올리지 않는다. 오너가 그날 사이드바·위키 원문을 다시 읽는다.

## 4. GeekNews Show GN (한국어, 평서체, 수동) — 예비
제목:
```
Show GN: Sprout Sums - 화분 세 개를 이어 오늘의 숫자를 만드는 데일리 퍼즐
```
본문:
```
제가 만든 하루 한 판 숫자 퍼즐입니다. 설치·가입 없이 브라우저에서 바로 됩니다.

화분 10개가 벌집 모양으로 놓여 있고, 화분마다 +4, ×3, ÷2 같은 표가 붙어 있습니다. 맞닿은 화분 세 개를 이으면 물뿌리개의 시작 수가 위에서 아래, 왼쪽에서 오른쪽 순서로 세 표를 차례로 거치고, 오늘의 꽃 숫자에 딱 맞으면 덩굴이 자랍니다. 식을 직접 쓰지 않는 게 이 퍼즐의 핵심이에요.

만들면서 가장 신경 쓴 건 '찍어서 깨지 않게' 하는 것이었습니다. 실수는 세 번까지라, 무작위로 눌러서 모든 덩굴을 찾을 확률을 정확히 계산해 판마다 관문으로 걸었습니다. 덩굴이 두 개뿐인 월요일 판도 1% 아래(0.77%)입니다.

덩굴 개수는 요일마다 달라서 월·화는 2개, 주말은 4개입니다. 난이도 곡선이 자연스러운지 의견을 듣고 싶습니다.
```
- 링크 `https://quickminigames.site/sprout-sums?ref=gn-sprout` · 수치 2개(0.77%, 요일별 개수) 모두 `gate.test.ts`·`daily.ts` 값

## 5. 카페·디스코드 (한국어, 평서체, 수동) — 예비
```
제가 만든 하루 한 판 숫자 퍼즐이에요. 맞닿은 화분 세 개를 이어서 오늘의 꽃 숫자를 만드는 덩굴을 전부 찾으면 되고, 계산은 물이 위에서부터 차례로 흘러가는 순서대로예요.
실수는 세 번까지라 은근 신중해져요. 해 보시면 몇 번 만에 찾으셨는지 궁금해요.
https://quickminigames.site/sprout-sums?ref=cafe-sprout
```
- 디스코드면 `discord-sprout`.

## 검사 (COMMUNITY 7장, 12-03 진행자)
- Threads VOICE 4장: `요.`·`니다` 0 · 이모지 1(🌱, 첫 줄) · `~` 0 · 마지막 줄 태그 1개 · 영어 UI 용어·괄호 0 · 숫자 낱말만('세 개'·'두 개') · 직전 Threads와 끝 구조 다름
- Bluesky: `I`로 시작 · 해시태그 2 · URL 포함 275자(본문 216 + 공백 + URL 58)
- 태그: threads-sprout 14 · bluesky-sprout 14 · reddit-sprout 13 · gn-sprout 9 · cafe-sprout 11 · discord-sprout 14 (≤20)
- 원작명·'방송' 0 · 데일리 판·답 화면 0 · 과장어 0
