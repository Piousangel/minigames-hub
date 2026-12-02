# 꽃담 정원(Fence Garden) 외부 홍보 초안 — 2026-12-02 (#326)

> **게시하지 않은 초안이다.** 오너 지시(12-02 "꽃담 정원도 홍보 많이 해 달라") + 외부 게시는 오너의 명시적 승인 뒤에만(SHIFT 9장). 이 문서는 사람이 직접 올리거나 승인할 때 쓰는 재료다.
> - `docs/marketing/queue/*.json`(머지 뒤 Actions 자동 게시)에는 **넣지 않았다** — 넣으면 머지가 곧 게시라 승인 없는 게시가 된다. 오너가 승인하면 Bluesky·Threads 항목만 큐 PR로 옮긴다(OPS 5장 형식·채널당 하루 1건·같은 URL 14일 중복 금지).
> - 오너 보류 '말랑 미끄럼길(Slime Slide) 홍보'(NORTH-STAR 3장)에 걸리지 않게 **Slime Slide는 어떤 초안에도 넣지 않았다.** 말랑이는 꽃담 정원의 주인공으로만 나온다.
> - 모든 수치는 게임 엔진·솔버로 확인한 것(공략 글 `/guides/fence-garden`과 같은 값). 과장·가짜 후기 금지(OPS 5장).
> - 링크마다 `?ref=<채널>`을 붙여 지표 파일 '유입 태그'에서 채널별 유입을 본다(`entryTag`: 영문·숫자·`_-` 20자 이하).

## 0. 한 줄 소개(공통 사실)
- Fence Garden: 5×5 정원에서 젤리 말랑이가 매 턴 최대 2칸 뛰고, **자기 칸 옆에만** 울타리 하나를 세운다. 말랑이가 있는 구역에 꽃은 모두, 가시덤불(burr)은 하나도 없게 만들면 클리어.
- 12판(1~6판 최소 3턴, 7~12판 최소 4턴, 한도 = 최소 + 2턴). 무료·가입 없음·광고는 게임 화면 밖.
- 솔버 수치: 12판 합계 첫 수 341개 중 최소 턴을 지키는 수 45개(13%), 1번 판은 29개 중 1개. 무작위 봇 해결률은 판마다 7% 미만.
- 링크: 게임 `https://quickminigames.site/fence-garden`, 공략 `https://quickminigames.site/guides/fence-garden`

## 1. Reddit
### r/WebGames (게임 자체 소개)
- 제목: `Fence Garden — a 5×5 puzzle where you can only build the fence right next to yourself`
- 링크 게시물 URL: `https://quickminigames.site/fence-garden?ref=reddit`
- 본문(텍스트 게시물로 올릴 때 또는 첫 댓글):

> I made this small browser puzzle. Each turn Mallang (a jelly) hops up to two tiles, then builds one fence on a side of the tile it's standing on. You win when Mallang's patch holds every flower and no burr.
>
> The catch is that your own fences block your hops, so the answer is an order of moves, not just a set of walls. There are 12 gardens; the first six need 3 turns, the rest 4, and you get two spare turns.
>
> I ran a solver over every opening move: across the 12 gardens only 45 of 341 first moves still allow the fewest-turn finish. Garden 1 has exactly one.
>
> Free, no sign-up, works on phone and desktop. Feedback on the difficulty curve is very welcome.

### r/puzzles (퍼즐로서 소개 — 게임 홍보보다 '퍼즐 하나'를 내놓는 형식)
- 제목: `[Original] Fence the flowers in, keep the burrs out — but you can only build next to yourself`
- 본문:

> 5×5 grid. Each turn: move up to 2 tiles (fences and burrs block movement), then build one fence on any side of the tile you're on. Goal: the region you stand in contains every flower and no burr.
>
> Garden 1 can be done in 3 turns, and a solver says only one of the 29 legal opening moves keeps that possible. Can you find it?
>
> Playable version (my own site, free, no account): https://quickminigames.site/fence-garden?ref=reddit
> A written strategy with solutions for gardens 1–3 is here — **spoilers**: https://quickminigames.site/guides/fence-garden?ref=reddit

### Reddit 자기 홍보 주의점
- 올리기 전에 각 서브레딧 **사이드바 규칙과 고정 글을 다시 읽는다**(규칙은 바뀐다 — 이 초안은 규칙 원문을 확인하지 못한 상태에서 썼다).
- r/WebGames: 브라우저에서 바로 되는 게임(다운로드·가입 없음)만 받는 곳. 같은 게임 반복 게시·같은 날 여러 게임 묶음 게시를 피하고, 제목은 과장 없이 게임 설명으로. 개발자임을 본문에 밝힌다.
- r/puzzles: 퍼즐 토론 커뮤니티라 '내 사이트 홍보'로 보이면 삭제될 수 있다. 자작 퍼즐 표기(`[Original]` 등 서브 규칙의 태그 형식 확인), **해답·공략 링크는 스포일러 표시**, 홍보성 게시가 허용되는지 모드 규칙 확인(필요하면 모드 메일로 먼저 문의 — 사람이 할 일).
- 레딧 전체: 계정 활동의 대부분이 자기 링크면 스팸으로 분류된다. 한 계정으로 여러 서브에 같은 날 교차 게시하지 않는다(하루 1곳).
- 댓글·DM 답장은 에이전트가 하지 않는다(OPS 5장) — 사람이 직접.

## 2. X / Threads 짧은 글 3개
(X는 영어, Threads는 OPS 5장대로 한국어로 다시 쓴 판을 함께 둔다. 해시태그 1~2개.)

1. 규칙 한 줄형
   - EN: `New puzzle: fence the flowers in, keep the burrs out — but you can only build the fence right next to yourself. 12 gardens, free, no sign-up. https://quickminigames.site/fence-garden?ref=x #puzzlegame`
   - KO(Threads): `새 퍼즐 '꽃담 정원': 꽃은 안에, 가시덤불은 밖에 두도록 울타리를 치는데, 울타리는 말랑이가 서 있는 칸 옆에만 세울 수 있어요. 12판, 무료·가입 없음. https://quickminigames.site/fence-garden?ref=threads #퍼즐게임`
2. 솔버 수치형
   - EN: `I ran a solver over every opening move in Fence Garden: only 45 of 341 first moves still allow the fewest-turn finish. Garden 1 has exactly one. Can you find it? https://quickminigames.site/fence-garden?ref=x`
   - KO: `꽃담 정원 12판의 첫 수 341개를 솔버로 전부 돌려 봤더니, 최소 턴으로 끝낼 수 있는 첫 수는 45개뿐이었어요. 1번 판은 딱 1개. 찾아보실래요? https://quickminigames.site/fence-garden?ref=threads`
3. 공략 글형(검색·AI 노출용 공략 페이지로 보낸다)
   - EN: `Stuck on Fence Garden? Solve it backwards: find the last fence first. Strategy guide with solutions for gardens 1–3 and the mistakes a solver keeps finding: https://quickminigames.site/guides/fence-garden?ref=x`
   - KO: `꽃담 정원 막혔다면 거꾸로 풀어 보세요 — 마지막 울타리부터. 1~3판 풀이와 솔버가 찾은 실수 패턴을 정리했어요: https://quickminigames.site/guides/fence-garden?ref=threads`

### X·Threads 주의점
- 채널당 하루 1건, 같은 URL 같은 채널 14일 안 중복 금지(큐 스크립트 규칙). 3개를 같은 날 다 올리지 말고 1 → 2 → 3을 다른 주에.
- 같은 주 한 채널에 게임 홍보 연속 금지(OPS 5장) — 다른 게임 홍보와 겹치면 미룬다.
- 이미지는 아래 3장 장면 목록에서 1장. 이미지 생성 API로 만든 그림을 쓰지 않는다.

## 3. 한국어 커뮤니티 1개 — GeekNews 'Show GN'(직접 만든 것 소개 게시판)
- 제목: `Show GN: 꽃담 정원 – 내 옆에만 울타리를 칠 수 있는 5×5 턴제 퍼즐`
- URL: `https://quickminigames.site/fence-garden?ref=gn`
- 본문:

> 혼자 운영하는 무료 미니게임 사이트에 새 퍼즐을 올렸습니다.
>
> 규칙: 젤리 말랑이가 매 턴 최대 2칸 뛰고, 서 있는 칸의 한 변에 울타리를 하나 세웁니다. 말랑이가 있는 구역에 꽃은 모두 있고 가시덤불은 없으면 클리어. 내가 세운 울타리가 내 이동도 막아서, 답이 '울타리 모양'이 아니라 '놓는 순서'가 됩니다.
>
> 판은 시드 생성기로 만들고 너비 우선 전수 탐색 솔버로 최소 턴을 확인해 12판을 골랐습니다(1~6판 3턴, 7~12판 4턴). 첫 수 341개를 다시 풀어 보니 최소 턴을 지키는 첫 수는 45개였고, 무작위로 두는 봇은 어느 판도 7%를 못 넘었습니다.
>
> 가입·설치 없이 폰·PC 브라우저에서 됩니다. 난이도 곡선에 대한 의견 환영합니다.

### 국내 커뮤니티 주의점
- Show GN은 '직접 만든 것' 소개용이라 형식은 맞지만, 기술·제작 과정 이야기가 있어야 반응이 있다(위 솔버 문단이 그 역할). 광고 문구·과장 금지.
- 다른 커뮤니티(클리앙·루리웹 등)는 게시판마다 자기 홍보 금지·레벨 제한이 다르다 — 올리기 전에 게시판 공지 확인. 같은 글 여러 곳 동시 게시 금지.
- 댓글 답장은 사람이 직접.

## 4. GIF·스크린샷에 쓸 장면 목록
| 장면 | 쓰는 곳 | 파일(있는 것) / 만드는 법 |
|---|---|---|
| 1번 판 첫 화면(말랑이·꽃·덤불 2·돌담, 'Garden 1 of 12') | Reddit·Show GN 대표 이미지 | `docs/team/quality/captures/fence-garden/289-390-1-first.png`, 데스크톱 `289-1440-1-first.png` |
| 울타리 끌기 미리보기(노란 선) | X·Threads 1번 글 | `docs/team/quality/captures/fence-garden/289-390-2-play.png` |
| 결과 시트 'Fence Garden #1 — 3 turns (fewest: 3)' | X·Threads 2번 글 | `docs/team/quality/captures/fence-garden/289-390-3-result.png` |
| 판 고르기 시트(12판 진행) | 12판 소개 | `docs/team/quality/captures/fence-garden/289-390-5-picker.png` |
| 정사각 썸네일(말랑이·덩굴 울타리·덤불·꽃) | 정사각 카드·프로필 | `public/art/thumb-fence-garden.webp`(512, 게임 화면 캡처 #326) |
| **GIF(새로 녹화)**: 1번 판 3턴 풀이(뛰기 → 오른쪽 끌기 ×3 → 결과) 6~8초 | Reddit·X | 로컬 빌드 `/fence-garden`에서 Playwright `recordVideo`(390×844) → ffmpeg로 GIF. 순서는 e2e `fence-garden.spec.ts` '1번 판 최소 해 3수'(칸 10→15→20, 각 오른쪽 변)와 같다. **1번 판 정답이 드러나므로 r/puzzles에는 쓰지 않는다** |
| 공략 페이지 상단(제목·Play 버튼·첫 문단) | X·Threads 3번 글 | 머지 뒤 라이브 `/guides/fence-garden` 390 캡처 |

## 5. 측정(게시했을 때)
- 지표 파일 `docs/daily/metrics/`의 '유입 태그(?ref=)' 줄에서 `reddit`·`x`·`threads`·`gn` 수, '게임별 이벤트'에서 `fence-garden`.
- 게시 +7일 월요일 회고에서 채널별 유입 비교. 한 채널 반응·유입 0이 이어지면 OPS 5장 규칙대로 중단 제안.
