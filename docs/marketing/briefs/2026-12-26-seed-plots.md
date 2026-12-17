# 출시 브리프 — Seed Plots (2026-12-26 토 10:07 KST 공개, 공개 PR-B · 앞 PR #722(G1)·#723(PR-A) · 카드 #712 · D-1217-03)
상태: 초안 — 머지 전 마케팅 회의에서 확정(LAUNCH-BRIEF 2장). 외부 게시는 큐 PR(오너 머지 = 게시)만.
> 공개 이름은 G1 5장 1안(Seed Plots / `seed-plots`). 아직 확정되지 않았다. 상표 조회는 오너 몫이고, 조회 전 외부 게시는 0이다. 상용 블록 퍼즐 이름과 그 이름의 일부 단어('Block' 포함)는 어디에도 쓰지 않는다(`copy.test.ts`가 공개 글을 검사). 제목·글에는 일반 명사 'daily garden puzzle'·'daily puzzle'만 쓴다.

## 메시지
- 한 줄(영어): Plant 24 flower seedlings on a 7×7 bed with five stones — full rows and columns harvest, one-color lines score triple, and lines harvested together multiply.
- 한 줄(한국어): 돌 다섯 개가 박힌 7×7 화단에 모종 24개 — 줄을 채우면 수확, 한 색 줄은 3배, 한 번에 여러 줄이면 곱절인 매일 정원 퍼즐
- 사실 3개(PR과 같은 값, 출처):
  1. UTC 날짜마다 모두 같은 판(돌 5개·모종 24개 순서)이 하나 있고, 첫 세 모종은 늘 한 줄을 정확히 채워 첫 수확(21점)이 몇 초 안에 난다. 12-26부터 364일 중 가로 줄 175일·세로 줄 189일, 돌을 지나는 날 269일(`copy.test.ts`·`scripts/measure/seed-plots.mts`).
  2. 점수는 줄 7점, 한 색이면 21점, 한 모종으로 n줄을 끝내면 줄 점수 합 × n이다. 한 색 두 줄을 한 번에 끝내면 84점(공략 표 — `copy.test.ts`가 엔진으로 대조).
  3. 깊이 관문(G1 4장): 점수만 보는 탐욕 봇 중앙값 91 ÷ 계획하는 사람형 206.5 = 0.44(관문 ≤0.5). 배수를 없앤 변이(줄마다 7점)에서는 1.00이 되어 관문이 빨강으로 바뀐다 — 깊이는 색 ×3과 동시 ×n이 만든다(`engine.test.ts` '퇴화 봇 vs 사람형').
- 함께 쓸 수 있는 사실: 심은 모종은 이 브라우저에 바로 저장된다. 새로 고침해도, Today↔Practice를 오가도 판이 리셋되지 않는다(저장 키 `best:seed-plots` 1개, 계정 없음). 시간 제한·되돌리기 없음. 연습 판은 무제한이다.
- 쓰지 않는 사실: 오늘·미래 판의 돌 자리·모종 순서, 사람 기록 지어내기, 다른 게임과의 비교, '세계 최초' 같은 주장, 상용 블록 퍼즐 이름.

## 후크
- Threads(한국어, 반말 1인칭): "화단 한 줄을 같은 색 꽃으로 채우면 3배야. 두 줄을 한 번에 끝내면 또 곱절 🌸" / 둘째 안 "모종 24개, 되돌리기 없음. 마지막 모종이 들어갈 자리를 남겨 두는 게 제일 어렵더라"
- Bluesky(영어): "A daily garden puzzle: 24 seedlings, a 7×7 bed, five stones. One-color rows score triple." / 둘째 안 "One bed a day, the same for everyone. No timer, no undo — just where the next seedling goes."

## 채널·게시 일정 (하루 1채널, 같은 URL·채널 14일 중복 0, 같은 채널 이틀 연속 0)
| 날짜·시각(KST) | 채널 | 언어 | 방식 | URL(태그 포함) | 조건 |
|---|---|---|---|---|---|
| 12-26 토 10:07(공개) | — | — | — | — | 외부 게시 0. 홈 New 칸·NEW 뱃지만 |
| 회의에서 정함 | Threads | 한국어 | 큐 PR(오너 머지 = 게시) | `https://quickminigames.site/seed-plots?ref=threads-plots` | 라이브 200, 상표 조회 뒤, Rock Grove 게시와 이틀 이상 간격 |
| 회의에서 정함 | Bluesky | 영어 | 큐 PR(오너 머지 = 게시) | `https://quickminigames.site/seed-plots?ref=bluesky-plots` | 앞뒤 날 Bluesky 없음 |

## 장면
| 장면 | 파일 | 쓰는 곳 | alt |
|---|---|---|---|
| 표지(규칙 칩 3개 + 12수 둔 화단, 한 색 줄·수확 자리 꽃·든 모종 미리보기) | `public/art/seed-plots-cover.webp`·OG `src/lib/og/assets/cover-seed-plots.jpg`(PR-B, 실제 판 DOM 캡처 — 연습 판 시드 2027) | OG·홈 New 칸·게시 | A 7×7 flower bed with stones and lavender, apricot and sunflower seedlings, beside three rule chips |
| 홈 썸네일 512·144 | `public/art/thumb-seed-plots.webp`·`-144.webp`(같은 판) | 홈 Today 카드 | — (장식, alt 빈 값) |
| 한 색 두 줄 동시 수확(84점 문구) | 공개 뒤 Playwright 390×844 연습 판 캡처 | 예비 | Two lavender lines bloom at once and the score jumps by 84 |
- 금지: 오늘·미래 오늘의 판 장면(돌 자리·모종 순서 노출), 이미지 생성. 연습 판(무작위 시드)만.

## 측정
- 태그: `threads-plots`·`bluesky-plots`(큐 URL에 직접). 결과 시트 Copy 링크는 `?ref=share-copy`(게임 코드 `tagShareUrl`).
- 이벤트(같은 배포): `plots_start`(첫 모종)·`plots_first_clear`(첫 수확)·`finish`(다 심음·막힘)·`result_sheet`·`share_copy`(오늘의 판·연습 각 판마다 한 번). WATCH_SLUGS `publicAt`은 머지 뒤 공개 deploy 성공 시각으로 1줄 넣는다.
- 기준선: 공개 전 0(새 slug). 판정: D+7(01-02)에 first_clear·finish·share_copy distinct vid를 본다(n<30이면 '표본 부족'). 사람 테스트(`?ref=pt-N`)는 카드 '공개 뒤' 절. G1 위험 2(사람형은 휴리스틱 근사)의 실제 비율도 이 값으로 본다.

## 위험
- 공개 이름 상표 조회(오너). 조회 전 외부 게시 0. 이름이 바뀌면 slug·공유 URL이 바뀌므로 공개(머지) 전에 정해야 한다.
- 위험 1(G1 4장): 돌을 없앤 변이에서도 탐욕 ÷ 사람형이 0.44로 그대로다(G0 0.56 재현 안 됨). 메인 판단 (a) — 오답 검사 뒷절을 '배수 0' 변이로 하고, 돌의 역할은 '날마다 다른 판·첫 줄 보장'으로 적는다(카드 12-17 01:58). 12-21 회의에서 뒤집히면 공개 글의 돌 설명을 다시 맞춘다. 게시 글에 '돌이 깊이를 만든다'를 내세우지 않는다.
- 12-23 Rock Grove 공개 사흘 뒤·주말이라 게시 반응 기준선이 평소와 다를 수 있다.
