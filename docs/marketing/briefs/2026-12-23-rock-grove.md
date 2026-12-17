# 출시 브리프 — Rock Grove (2026-12-23 수 10:07 KST 공개, PR #733 · 앞 PR #717(G1)·#719(PR-A) · 카드 #711 · D-1217-03)
상태: 확정 (12-17 마케팅 회의 https://w1795522162-mrs525437.slack.com/archives/C0CLG4R8VPG/p1797486980745489?thread_ts=1797451974.940249&cid=C0CLG4R8VPG) — 외부 게시는 큐 PR(오너 머지 = 게시)만.
> 공개 이름은 G1 5장 1안(Rock Grove / `rock-grove`)이고 아직 확정되지 않았다. 상표 조회는 오너 몫이고, 조회 전 외부 게시는 0이다. 원작 상용 퍼즐 이름과 그 이름의 일부 단어는 어디에도 쓰지 않는다(`copy.test.ts`가 공개 글을 검사). 제목·글에는 일반 명사 'tree placement logic puzzle'·'daily logic puzzle'만 쓴다. 상용 게임명 겹침(12-17 회의 검색): Steam·웹·앱스토어에서 같은 제목 0. 참고로 붙여 쓴 'Rockgrove'는 다른 온라인 게임 안의 지역 이름이고(게임 제목 아님), 비슷한 이름 'Rock Garden'(Flipline 퍼즐)이 있다. 상표 조회·이름 확정은 오너 몫이고, 기한은 머지(12-23 10:07 KST) 전이다. 이름이 바뀌면 slug·저장 키·태그·공유 줄이 함께 바뀐다.

## 메시지
- 한 줄(영어): Plant two trees in every row and column of a 6×6 grove — they may not touch side by side or above and below — and each rock counts the trees in the eight squares around it. Fewer checks is better.
- 한 줄(한국어): 6×6 숲에 줄·칸마다 나무 두 그루, 위아래옆으로는 붙으면 안 되고(대각은 됨), 바위 숫자는 둘레 8칸의 나무 수 — 확인을 적게 할수록 좋은 매일 논리 퍼즐
- 사실 3개(PR과 같은 값, 출처):
  1. UTC 날짜마다 모두 같은 판이 하나 있고, 답은 하나뿐이다. 12-23부터 364일 판을 미리 계산해 두었고, 날마다 답이 하나인지와 같은 판이 없는지를 테스트가 확인한다(`daily.ts` DAILY_ROCKS·`daily.test.ts`·`engine.test.ts`).
  2. Check는 틀린 나무의 '개수'만 알려 주고, 어느 나무인지는 알려 주지 않는다. 점수는 확인 횟수다. Check는 줄·칸이 모두 2그루이고 위아래옆으로 붙은 나무가 없을 때만 열린다. 답도 줄·칸마다 2그루라서 틀린 개수는 1이 될 수 없고, 0이 아니면 가장 작은 값은 2다. 2일 때 틀린 두 그루는 직사각형의 맞은편 두 모서리에 있고, 제자리는 나머지 두 모서리다(`copy.test.ts`가 722×722 쌍 전수로 확인, 공략 FAQ와 같은 내용).
  3. 바위 자리만 보면 규칙에 맞는 배치가 12~319개(전형적인 날 93개) 남고, 바위 숫자까지 읽으면 하나로 좁혀진다(`copy.test.ts`가 364일 최소·중앙·최대를 고정, 유일해는 `engine.test.ts`).
- 함께 쓸 수 있는 사실: 놓은 나무와 확인 횟수는 이 브라우저에 저장된다. 새로 고침해도, Today↔Practice를 오가도 점수가 리셋되지 않는다(저장 키 `best:rock-grove` 1개, 계정 필요 없음). 연습 판은 한 판을 끝내면 결과 시트에서 새 판을 열 수 있다(횟수 제한 없음, `RockGrove.tsx` openPractice — 끝내기 전 Practice 버튼은 하던 판을 다시 연다).
- 쓰지 않는 사실: 오늘·미래 판의 바위 자리·답, 사람 기록 지어내기, 다른 게임과의 비교, '세계 최초' 같은 주장. 봇 성공률(고정 7.1%·탐욕 10.7%·사람형 99.5% — G1 4장 측정값, 테스트는 경계만 고정, 사람형은 답을 아는 상한). '모두 같은 판(same for everyone)'으로 여는 첫 문장(최근 같은 계정 글과 같은 틀). '몇 번/몇 턴'처럼 횟수를 묻는 끝 질문(12-20·12-28 글과 같은 구조).

## 후크
- Threads(한국어, 반말 1인칭, 01-06 후보 전문): "나무 심기 퍼즐 만들었어 🌲 / 틀린 나무가 딱 1그루인 경우는 없더라, 최소 2그루야 / 한 판 해 보고 2가 뜨면 어느 쌍부터 의심했는지 알려줘 / #퍼즐" — VOICE 4장: 반말·이모지 1(첫 줄)·`~` 0·괄호 0·태그 줄 따로. 끝 질문 구조는 12-23·12-28 Threads와 다름(큐 PR 때 다시 대조).
- Bluesky(영어, 보관용 — 이번 브리프 게시 0): "I made a 6×6 tree puzzle where Check tells you how many trees are wrong, never which, and the count is never one. #webgames #puzzle"

## 채널·게시 일정 (하루 1채널, 같은 URL·채널 14일 중복 0, 같은 채널 이틀 연속 0)
| 날짜·시각(KST) | 채널 | 언어 | 방식 | 태그 | 조건 |
|---|---|---|---|---|---|
| 12-23 수 10:07(공개) ~ 12-30 | — | — | — | — | 외부 게시 0. 홈 New 칸·NEW 뱃지만(공개 주, D+7 판정 창 보호) |
| 2027-01-06 수 12:30 (후보 — 01-05에 메인이 확정/취소) | Threads | 한국어 | 방식 A: 당일 staged → queue `git mv` draft PR, 오너 머지 = 게시 | `threads-grove` | ① 오너 상표 조회 끝·이름 확정 ② 12-30 D+7 판정 기록됨 ③ 같은 계정(허브+샌드랩) Threads: 앞 글 72h 창이 01-06 12:30 전에 끝남(12-28 꽃담 → 12-31 Moss Isle → 01-03 샌드랩 배치 기준)·01-05·01-07 Threads 0·01-04 주 ≤3건 ④ 그날 허브·샌드랩 다른 채널 게시 0 ⑤ 라이브 200(`?ref=qa`로만) ⑥ 4:5 연습 판 캡처·alt 준비 ⑦ 게시 뒤 posted.json `at` 기록. 하나라도 아니면 게시 0 |
| — | Bluesky | 영어 | — | — | 게시 0. 같은 계정 주 1건 칸이 12-21(Sunflower Drop)·12-30(오늘의 블록 후보)로 차 있고, 성과 판정에서 빠지며(D-1202-23) 팔로워 0(analysis/2026-12-02-traffic.md:91) |
- 반대 의견(그로스, 12-17 회의 — 채택 안 됨, 기록): 게시 후보를 01-04로 당기고 판정 기준을 ≥5로 하자는 의견. 회의는 01-06·≥3으로 정했다.

## 장면
| 장면 | 파일 | 쓰는 곳 | alt |
|---|---|---|---|
| 표지(규칙 칩 3개 + 판 4행까지 나무 8그루) | `public/art/rock-grove-cover.webp`·OG `src/lib/og/assets/cover-rock-grove.jpg`(실제 판 DOM 캡처 — 연습 판 시드 2027) | OG(공유 카드)만 — 게시 이미지로 쓰지 않음 | A 6×6 grove with five numbered rocks and eight trees in the top four rows, beside three rule chips |
| 홈 썸네일 512·144 | `public/art/thumb-rock-grove.webp`·`-144.webp`(같은 판) | 홈 썸네일 칸(THUMB_SLUGS) | — (장식, alt 빈 값) |
| 첫 Check(틀린 개수 문구) | 공개 뒤 Playwright 390×844·DPR 3 연습 판(무작위 시드, 오늘·미래 판 아님) 첫 Check 뒤 캡처 → 1080×1350으로 자르기만(판 세로 60% 이상, 헤더·Play next 잘라냄) | Threads 게시 1장 | A message under the grove says "2 trees are wrong. Move some and check again." (화면 숫자와 같게, `RockGrove.tsx:293`) |
- 표지 판(연습 판 시드 2027)이 바위 5개·1~4행 나무 8그루이고 오늘의 판 364일과 회전·반사 포함 겹침 0인 것은 `copy.test.ts`가 고정한다.
- 금지: 오늘·미래 오늘의 판 장면(바위 자리·답 노출), 이미지 생성. 연습 판(무작위 시드)만.

## 측정
- 태그: `threads-grove`(13자, hit.ts 정규식 통과·기존 태그와 겹침 0). `bluesky-grove`는 이번 게시 0이라 쓰지 않음. 게시 전 태그 URL 열기 0(점검은 `?ref=qa`). 결과 시트 Copy 링크는 `?ref=share-copy`(게임 코드 `tagShareUrl`, 모든 게임 공용이라 Rock Grove 몫은 이벤트로만 본다).
- 이벤트(같은 배포): `grove_start`·`grove_first_check`·`finish`·`result_sheet`·`share_copy`(판마다 한 번. 오늘의 판·연습 이벤트 이름이 같아 집계는 합산된다 — '오늘의 판 완주'로 읽지 않는다, `RockGroveGame.tsx:27`). WATCH_SLUGS `publicAt`은 공개 deploy 성공 시각(UTC 분 내림)으로 **12-24 10:07 KST까지** 후속 PR 1줄. 늦으면 조회 창(8일) 밖으로 첫 주가 빠진다(꽃담 선례, 2026-12-18.md:104).
- 기준선: 공개 전 0(새 slug). 비교: 첫 주 start distinct vid Sprout 2·Turf 0·Sunflower Drop 1(2026-12-10.md:97·104, 2026-12-18.md:131). 판정(D+7): `docs/daily/metrics/2026-12-30.md` 마지막 커밋의 '감시 게임 vid 퍼널' rock-grove '주(기준선 제외)' 행(창 12-24 00:00Z~파일 기준 시각 약 12-29 20시Z, 약 5.8일, 연휴 2일 포함 표기, 12-23 잘린 날은 참고만). grove_start <3 → '도달 부족'(판정 보류) · **grove_first_check ≥3 → '신호 있음'** · start ≥3인데 first_check 0 → '규칙 장벽'(후속 카드) · finish·share_copy는 관찰만. +14: `2027-01-06.md` 같은 행(게시 전 기준선 — 01-06 03:30Z 게시는 이 창 밖). 게시하면: **`threads-grove` 게시 `at` 뒤 72h distinct vid ≥3이면 '효과'**, 미달은 '표본 부족'으로 숫자만(at+72h 뒤 첫 커밋 파일의 게시 태그 표). 사람 테스트(`?ref=pt-N`)는 퍼널에서 빠지지 않으니 12-30 판정 뒤에.

## 위험
- 공개 이름 상표 조회(오너). 조회 전 외부 게시 0. 이름이 바뀌면 slug·공유 URL이 바뀌므로 공개(머지) 전에 정해야 한다. 오너 지원 요청(12-17 회의): 상표 조회(KIPRIS·USPTO 등)와 이름 확정을 12-23 10:07 머지 전까지.
- 위험 1(G1 4장): 바위를 안 보고 개수 피드백만으로 후보를 거르는 봇은 3확인 56%(사람형의 0.56배)다. 메인 판단 (a) 그대로 둔다. 게시 글에 '찍어서는 못 푼다'를 공정성 근거로 내세우지 않는다(공개 글에서도 뺐다 — `copy.test.ts` '찍기 주장 0'). 같은 이유로 게시 글·alt에 봇 수치를 쓰지 않는다.
- 연휴(12-24~25·12-31~01-01)가 판정 창과 게시 후보 앞에 있다. 12-30 판정 창(12-24~29)에 연휴 2일이 들어 있음을 숫자 옆에 적는다.
- 같은 계정 상한 충돌(총괄 조정): 샌드랩 `docs/marketing/launch-2026-12/sns.md` '12-28 주부터 매주 Bluesky 3·Threads 3 하한'이 허브 COMMUNITY 5장(Threads 주 2~3, Bluesky 주 1)과 맞지 않는다. 조정 전에는 01-06 후보의 조건 ③을 확인할 수 없다.
