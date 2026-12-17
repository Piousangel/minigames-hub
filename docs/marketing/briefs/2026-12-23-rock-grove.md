# 출시 브리프 — Rock Grove (2026-12-23 수 10:07 KST 공개, 공개 PR-B · 앞 PR #717(G1)·#719(PR-A) · 카드 #711 · D-1217-03)
상태: 초안 — 머지 전 마케팅 회의에서 확정(LAUNCH-BRIEF 2장). 외부 게시는 큐 PR(오너 머지 = 게시)만.
> 공개 이름은 G1 5장 1안(Rock Grove / `rock-grove`). 아직 확정되지 않았다. 상표 조회는 오너 몫이고, 조회 전 외부 게시는 0이다. 원작 상용 퍼즐 이름과 그 이름의 일부 단어는 어디에도 쓰지 않는다(`copy.test.ts`가 공개 글을 검사). 제목·글에는 일반 명사 'tree placement logic puzzle'·'daily logic puzzle'만 쓴다.

## 메시지
- 한 줄(영어): Plant two trees in every row and column of a 6×6 grove, never side by side — each rock counts the trees around it, and fewer checks is better.
- 한 줄(한국어): 6×6 숲에 줄·칸마다 나무 두 그루, 나란히는 안 되고, 바위 숫자는 둘레 나무 수 — 확인을 적게 할수록 좋은 매일 논리 퍼즐
- 사실 3개(PR과 같은 값, 출처):
  1. UTC 날짜마다 모두 같은 판이 하나 있고, 답은 하나뿐이다. 12-23부터 364일 판을 미리 계산해 두었고, 날마다 답이 하나인지와 같은 판이 없는지를 테스트가 확인한다(`daily.ts` DAILY_ROCKS·`daily.test.ts`·`engine.test.ts`).
  2. Check는 틀린 나무의 '개수'만 알려 주고, 어느 나무인지는 알려 주지 않는다. 점수는 확인 횟수다. 틀린 개수가 1인 경우는 없고 가장 작은 값이 2다(나무 넷이 직사각형으로 자리를 바꾼 경우 — `copy.test.ts`가 722×722 쌍 전수로 증명).
  3. 바위 자리만 보면 남는 배치가 12~319개(전형적인 날 93개)라서 숫자를 읽어야 좁혀진다(`copy.test.ts`). 계수기만 맞추는 봇의 3확인 성공률은 10.7%, 숫자를 읽는 사람형은 99.5%다(G1 4장, `engine.test.ts` '퇴화 봇 vs 사람형').
- 함께 쓸 수 있는 사실: 놓은 나무와 확인 횟수는 이 브라우저에 저장된다. 새로 고침해도, Today↔Practice를 오가도 점수가 리셋되지 않는다(저장 키 `best:rock-grove` 1개, 계정 없음). 연습 판은 무제한이다.
- 쓰지 않는 사실: 오늘·미래 판의 바위 자리·답, 사람 기록 지어내기, 다른 게임과의 비교, '세계 최초' 같은 주장.

## 후크
- Threads(한국어, 반말 1인칭): "줄마다 나무 두 그루, 바위 숫자는 둘레 나무 수. 확인 버튼은 몇 그루 틀렸는지만 알려 줘 🌲" / 둘째 안 "틀린 나무가 딱 1그루인 경우는 없더라. 최소 2그루야"
- Bluesky(영어): "A 6×6 logic puzzle where Check only tells you how many trees are wrong — never which ones." / 둘째 안 "One grove a day, the same for everyone. Your score is how many checks you needed."

## 채널·게시 일정 (하루 1채널, 같은 URL·채널 14일 중복 0, 같은 채널 이틀 연속 0)
| 날짜·시각(KST) | 채널 | 언어 | 방식 | URL(태그 포함) | 조건 |
|---|---|---|---|---|---|
| 12-23 수 10:07(공개) | — | — | — | — | 외부 게시 0. 홈 New 칸·NEW 뱃지만 |
| 회의에서 정함 | Threads | 한국어 | 큐 PR(오너 머지 = 게시) | `https://quickminigames.site/rock-grove?ref=threads-grove` | 라이브 200, 상표 조회 뒤, Moss Isle 게시와 이틀 이상 간격 |
| 회의에서 정함 | Bluesky | 영어 | 큐 PR(오너 머지 = 게시) | `https://quickminigames.site/rock-grove?ref=bluesky-grove` | 앞뒤 날 Bluesky 없음 |

## 장면
| 장면 | 파일 | 쓰는 곳 | alt |
|---|---|---|---|
| 표지(규칙 칩 3개 + 판 4행까지 나무 8그루) | `public/art/rock-grove-cover.webp`·OG `src/lib/og/assets/cover-rock-grove.jpg`(PR-B, 실제 판 DOM 캡처 — 연습 판 시드 2027) | OG·홈 New 칸·게시 | A 6×6 grove with numbered rocks and eight trees planted, beside three rule chips |
| 홈 썸네일 512·144 | `public/art/thumb-rock-grove.webp`·`-144.webp`(같은 판) | 홈 Today 카드 | — (장식, alt 빈 값) |
| 첫 Check(틀린 개수 문구) | 공개 뒤 Playwright 390×844 연습 판 캡처 | 예비 | A message under the grove says how many trees are wrong |
- 금지: 오늘·미래 오늘의 판 장면(바위 자리·답 노출), 이미지 생성. 연습 판(무작위 시드)만.

## 측정
- 태그: `threads-grove`·`bluesky-grove`(큐 URL에 직접). 결과 시트 Copy 링크는 `?ref=share-copy`(게임 코드 `tagShareUrl`).
- 이벤트(같은 배포): `grove_start`·`grove_first_check`·`finish`·`result_sheet`·`share_copy`(오늘의 판·연습 각 판마다 한 번). WATCH_SLUGS `publicAt`은 머지 뒤 공개 deploy 성공 시각으로 1줄 넣는다.
- 기준선: 공개 전 0(새 slug). 판정: D+7(12-30)에 first_check·finish·share_copy distinct vid를 본다(n<30이면 '표본 부족'). 사람 테스트(`?ref=pt-N`)는 카드 '공개 뒤' 절.

## 위험
- 공개 이름 상표 조회(오너). 조회 전 외부 게시 0. 이름이 바뀌면 slug·공유 URL이 바뀌므로 공개(머지) 전에 정해야 한다.
- 위험 1(G1 4장): 바위를 안 보고 개수 피드백만으로 후보를 거르는 봇은 3확인 56%(사람형의 0.56배)다. 메인 판단 (a) 그대로 둔다. 게시 글에 '찍어서는 못 푼다'를 공정성 근거로 내세우지 않는다.
- 연휴(12-24~25) 앞뒤라 게시 반응 기준선이 평소와 다를 수 있다.
