# Threads 초안 — Fence Garden 매일 정원 (#474 새 전문 · 12-28(월) 12:30 KST · `staged/2026-12-28.json`)

> **초안이다. 게시 큐가 아니다.** 머지해도 게시는 0이다. `marketing-post.yml`은 `docs/marketing/queue/**`가 push될 때만 돌고, `scripts/post-social.mjs`는 `queue/`만 읽는다.
> 게시하는 법: 당일 메인 세션이 `git mv docs/marketing/staged/2026-12-28.json docs/marketing/queue/2026-12-28.json` 한 커밋으로 draft PR을 연다. 제목은 `[오너 승인·머지=게시]`로 시작하고 라벨은 붙이지 않는다. 오너가 12:30에 그 PR을 머지한다. 게시 목록 [2026-12-17-posting-list.md](2026-12-17-posting-list.md) 14번이다.
> 옛 #474 문구('오늘 판은 이번 주 제일 어려운 판', 12-13 판 기준)는 쓰지 않는다. 이 글은 특정 날짜 판의 난이도를 약속하지 않는다.

## 사실 출처 (12-17 08시대 KST 라이브 GET `https://quickminigames.site/fence-garden?ref=qa`, curl만 사용, JS·`/api/**` 호출 0)
- 5×5 정원이다. 한 턴은 두 단계다. 말랑이가 두 칸까지 뛰고, 선 칸의 한 변에 울타리를 하나 친다(소개문 'Each turn has two steps').
- 말랑이가 있는 땅에 꽃이 전부 들어 있고 덤불이 하나도 없으면 끝난다(How to play).
- '내가 친 울타리가 내 길도 막는다', '마지막 울타리부터 계획하라'(소개문 'The catch is…', Strategy & tips 첫 줄).
- 오늘의 정원: 매일 UTC 자정에 새 정원이 하나 나오고, 모두 같은 판을 받는다(How to play 'Daily garden').
- `?daily=1` 착지: main `FenceGarden.tsx`:10·144에 있다(`wantsDailyFromUrl`, PR #649 머지 12-14). 다시 온 사람은 바로, 처음 온 사람은 시범을 보거나 Skip한 뒤 오늘의 정원이 열린다.
- 링크 미리보기는 `/fence-garden/opengraph-image`(라이브 og:image)를 쓴다. 이미지는 붙이지 않는다. 데일리 판 캡처는 스포일러이고(COMMUNITY 2장 5), 연습 판 캡처는 #372가 판을 바꾸면 옛 판이 된다.

## 글 (Threads, 한국어)
```
내가 만든 울타리 퍼즐 Fence Garden에 매일 새 정원이 열려 🌷
말랑이가 폴짝 뛰고 바로 옆에 울타리를 하나 쳐. 꽃은 다 담고 덤불은 밖으로
근데 내가 친 울타리가 내 길도 막아서, 마지막에 닫을 쪽부터 거꾸로 생각하게 돼
그날은 다들 같은 정원을 받아. 한 판 해 봐, 몇 턴 걸렸어?
#퍼즐
```
- 링크: `https://quickminigames.site/fence-garden?daily=1&ref=threads-fence-daily` (게시 전에는 열지 않는다)
- 글자 수: 링크 포함 245/500(`post-social.mjs` `withUrl`과 같은 셈: 본문 + 2 + URL, JS length)

## 게시 조건 (하나라도 아니면 미룬다. 새 날짜는 게시 목록 겹침 칸을 다시 본다)
- [ ] **#372 라이브**(실행 카드 #668): 연습 12판이 새 판으로 바뀌어 있다. D-1203-14 'Threads 12-21 이후, 옛 세트 대체본 금지'를 따른다. 미라이브면 미루고 다음 주 Threads 칸으로 옮긴다.
- [ ] 라이브 `/fence-garden?ref=qa`가 200이고, 소개문의 한 턴 규칙(두 칸까지 뛰고 울타리 1개)과 'Daily garden' 문장이 그대로다. 바뀌었으면 2·4줄을 고친다.
- [ ] 같은 날 허브의 다른 채널 게시가 0이다. 12-28 주 Threads는 같은 계정(샌드랩 포함)으로 이 글까지 3건 이하다. 샌드랩 12-28 주 SNS 초안(목요일 S2)은 이 칸을 세어야 한다.
- [ ] 허브 Threads 토큰이 유효하다. 지표 파일 '갱신' 줄로 본다. 시크릿 확인은 오너 몫이다.

## 검사 (VOICE 4장·COMMUNITY 7장)
- 반말·1인칭('내가 만든'), 문장 끝 `요.`·`요?`·`니다` 0, 이모지는 첫 줄 🌷 1개(gameMeta 아이콘), `~` 0, 마지막 줄 `#퍼즐` 하나.
- 본문 4줄, 가장 긴 줄 45자. 영어 UI 용어 0('Today' 버튼 이름을 쓰지 않음), 괄호 설명 0. 숫자 0.
- 끝 문장 '한 판 해 봐, 몇 턴 걸렸어?'(행동 + 질문)는 직전 Threads인 12-23 Sunflower Drop '한 줄만 답글로 남겨줘~ 다 깼으면 그것도 알려줘'와 구조가 다르다.
- 태그 `threads-fence-daily`(19자)는 `^[a-z0-9-]{1,20}$`에 맞고, 12-17 main에서 git grep 0이다. `threads-fence`는 게시 전 기저선 5가 잡혀 있어 쓰지 않는다(#474 D-1209-05 코멘트).
- 14일 같은 채널·같은 경로 0: 원장의 Threads `/fence-garden`이 0건이다. 같은 경로의 r/WebGames(12-20)·Show HN(12-29)은 채널이 달라 태그로 나눠 잰다.
- 금지어 grep 0: 원작·방송 이름과 원작 연상어(VOICE 4장·#665 금지 목록), `방송`, 과장어. 스포일러 0(판·정답·울타리 위치 없음). 난이도 약속 0.

## 측정
- 게시 시각(`at`) 뒤 72시간 동안 `threads-fence-daily`로 들어온 외부 사람(#647 정의)을 센다. 꽃담 문턱은 3명이다(D-1202-24). 못 미치면 '표본 부족'으로 적는다.
- 다음 날 12-29 Show HN(`hn-fence`)과 창이 겹친다. 채널과 태그가 달라 따로 센다.
