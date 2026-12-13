# 브리프 — 게임 하나 단독 링크 유통 (Show HN · r/WebGames · itch.io · CrazyGames) · 카드 #646 · D-1212-01 ⑤

상태: 날짜는 12-13 오너 결정(r/WebGames 12-20 꽃담 · Show HN 12-29 · itch·CrazyGames 미정), 문안은 오너 승인 대기 — 승인 한 장은 [2026-12-12-single-link-approval.md](2026-12-12-single-link-approval.md)에 있다.
초안 4건은 `drafts/`에 둔다: [r/WebGames](../drafts/2026-12-20-fence-garden-webgames.md) · [Show HN](../drafts/2026-12-29-fence-garden-show-hn.md) · [itch.io](../drafts/tbd-itch-plop-fence.md) · [CrazyGames](../drafts/tbd-crazygames-plop-landing.md).
> 에이전트는 게시·가입·로그인·업로드를 하지 않는다(COMMUNITY.md). 이 문서의 게시 태그 URL은 아무것도 미리 열지 않았다. 라이브 점검은 `?ref=qa`로 했고, `/api/**`와 GET 외 요청은 막았다.

## 0. 왜 바꾸나
- 외부 게시는 13건이었고, 12-04부터는 0건이다. 12-02 하루 외부 사람은 17명이었다(#647 새 정의 기준선, IP 방문 75).
- 그날 방식은 사이트 링크 여러 개를 소셜 계정에 한꺼번에 뿌리는 것이었다. 게시 1건당 한 자릿수가 왔고, 대부분 바로 나갔다.
- 지금 주간 외부 사람은 6명이다(#647). 오너 기기를 빼면 약 5명이다.
- 그래서 바꾼다. 청중과 링크가 남는 곳에 **게임 하나**를 단독 링크로 올린다. 게시는 오너 계정으로 한다.

## 1. 첫 단독 링크 후보 — Fence Garden(데일리) · Plop Landing
| | Fence Garden `/fence-garden` | Plop Landing `/plop-landing` |
|---|---|---|
| 오리지널 | 이름·말랑이·1인 퍼즐 규칙(꽃은 안, 덤불은 밖, 최소 턴)·데일리 풀은 우리 것이다. 다만 '뛰고 울타리 1개' 수는 2인 보드게임 계열에서 왔다. 그 이름은 쓰지 않는다(이름 조사 11-19, D-1202-02 공통 규칙). 그래서 HN 질문에 대비해야 한다 | 말랑이·바람 깃발·가라앉는 섬·별 섬 건너뛰기는 우리 것이다. 누르고 떼서 뛰는 동작은 오래된 장르 동작이다 |
| 지표 | 반응 누적 5(전 게임 2위 동률, 12-13 지표 파일)<br>7일 win 14(전 게임 1위)<br>게임별 이벤트 49(게임 중 3위)<br>Play next 첫 추천 93건 중 49건(#326)<br>홈 '오늘의 퍼즐' 지정(D-1212-01) | 출시 7일 view 132·점수 등록 4. 같은 날 나온 Acorn Hop은 view 84였다(`docs/team/portfolio.md`)<br>반응 누적 5(2위 동률)<br>7일 next 9·finish 2<br>NORTH-STAR A층 유입 경로 상위 |
| 모바일 | 390 첫 화면에 판 전체와 버튼이 들어온다(캡처). 탭으로 뛰고 드래그로 울타리를 친다. 칸은 약 66px이다 | 390 첫 화면에 판 전체가 들어온다(캡처). 한 손가락으로 누르고 뗀다 |
| 만든 이야기 | 생성한 2만 판 중 약 2%만 관문을 통과했다. 데일리 364판은 거기서 골랐다(`dailyPool.ts` 머리 주석). '작은 울타리 꼼수를 솔버로 막았다'는 HN에 맞는 이야기다 | 사람처럼 오차를 내는 봇이 실력별로 1,000판씩 돈다. 센 바람 점프의 사망률이 약한 바람의 1.4배 이하일 때만 낸다(`balance.test.ts`) |
| 막는 것 | **#439 미머지**: `?daily=1` 첫 방문 착지. #441은 닫혔다<br>**#372 미머지**: 연습 12판의 작은 울타리 꼼수 제거<br>꽃담 퍼널 계측 #467 미배포 | 품질 장부 '미점검'<br>1366×768에서 판 아래쪽이 첫 화면 밖으로 나간다(플레이에는 지장 없음) |
| 채널 | Show HN(데일리), r/WebGames(12-13~), itch | itch, CrazyGames Basic Launch |

- 12-12 판은 r/WebGames를 Plop으로 잡았다. 첫 칸(12-15)에 꽃담은 #439·#372에 막혀 있었고 Plop은 막힌 것이 없었다. 12-13 오너 결정으로 칸이 12-20으로 가면서 꽃담으로 바꿨다. D-1202-13의 'Reddit 꽃담은 12-19 이후(#372 라이브 + 계정 관문)'와 맞고, 조건은 HN과 같다.

뺀 후보:
- 홍보 보류 게임(COMMUNITY 2장 6, 오너 보류): 품질 10/24.
- Garden Turf·Sprout Sums: 방송 게임 계열이라 원작 비교 위험이 꽃담보다 크다. Turf는 2인 게임이다.
- Acorn Hop: 예비로 둔다. 11-17 Threads에서 외부 유입을 만든 적이 있다.
- 클래식 클론: HN의 'non-trivial' 기준과 r/WebGames 호스팅 사이트 규칙에 맞지 않는다.

## 2. 링크·태그 규칙 (COMMUNITY 3장에 반영)
- `?ref=`만 쓴다. 사이트는 `ref`만 읽는다(`src/lib/hit.ts` `entryTag`, 20자 이하). `utm_*`는 어디에도 집계되지 않는다.
- 형식: `https://quickminigames.site/<slug>?ref=<채널>-<게임>`. 꽃담은 #439가 라이브된 뒤 `daily=1`을 함께 붙인다.

| 채널 | 앞말 | 태그 | posted.json `channel` | `ref` 칸 |
|---|---|---|---|---|
| Hacker News | `hn` | `hn-fence` | `hn` | HN item id(점수 자동 조회 없음, +24h에 note) |
| r/WebGames | `reddit` | `reddit-fence-daily` | `reddit`(note에 `r/WebGames`) | `t3_<글 id>` → `marketing-stats.mjs` 점수 자동 조회 |
| itch.io 설명 안 링크 | `itch` | `itch-plop` · `itch-fence` | `itch` | 생략, `link` = 페이지 주소 |
| CrazyGames | — | 링크 없음(플레이 가능한 웹 버전으로 가는 링크 금지) | `crazygames`, `url` 없음 | 생략. 성과는 CG 대시보드 값을 note에 |

카드 예시(`hn-fg`·`rwg-fg`)와 다르게 정한 이유:
- 게임 낱말은 이미 쓰는 `threads-fence`·`bluesky-fence`와 같은 `fence`·`plop`로 맞췄다. 그래야 채널을 가로질러 게임별로 묶인다.
- r/WebGames 앞말은 `reddit-`로 뒀다. COMMUNITY 3장(서브레딧 이름은 원장에 쓴다)을 따르고, `reddit` 점수 자동 조회를 그대로 쓰기 위해서다.
- 네 태그 모두 저장소·지표 파일에 한 번도 나온 적이 없다(12-12 grep 0, `reddit-fence-daily`는 12-13 grep 0). `reddit-fence`처럼 게시 전 7명이 잡힌 오염이 없다. 그래서 꽃담 r/WebGames는 `reddit-fence`가 아니라 `reddit-fence-daily`(18자)다. 게임 낱말 `fence`는 그대로다.

원장 기록:
- 게시 1시간 안에 남긴다. 오너가 시각과 글 주소를 알려 주면 메인 세션이 PR로 넣는다.
- **`channel` = 태그 앞말**로 쓴다(`postTagSplit`이 원장 channel을 앞말로 본다).
```json
{ "id": "2026-12-20#0", "date": "2026-12-20", "channel": "reddit", "at": "<UTC ISO>",
  "url": "https://quickminigames.site/<slug>?ref=<태그>", "link": "<글 주소>", "ref": "t3_<id>",
  "status": "posted", "note": "r/WebGames · 오너 계정 · modmail 답 요약" }
```

## 3. 세로 클립 2개 (저장소 밖)
- 위치: 작업 사본 `.clips/plop-landing.mp4`·`.clips/fence-garden.mp4`와 각 `.srt`. 커밋하지 않는다.
- 사양:
  - 1080×1920(9:16), 15.0초(카드 8~15초와 지시 15~30초가 겹치는 값), 30fps, H.264, 소리 없음.
  - 자막 1줄을 mov_text 트랙과 `.srt` 파일로 넣었다. 화면에 글자를 얹지 않았다.
- 녹화 방법:
  - 라이브 `?ref=qa`에서 `/api/**`와 GET 외 요청을 abort했다.
  - 실제 dpr 3 화면을 500px 폭 모바일 배치로 띄우고 CDP screencast로 받았다. 머리와 Play next는 잘랐다. 글자·로고를 얹지 않았다.
- Plop Landing:
  - 내용: 데일리(12-12 UTC) 판에서 6섬을 연속 착지했다(Good 1·Perfect 5). 마지막 장면은 'Perfect +4'와 바람 깃발이다.
  - 자막: "Hold to charge, let go to jump — read the wind, land on the flower."
- Fence Garden:
  - 내용: 시범 1/2 → 2/2 → Try it 1턴 판을 푼다(시범이 답을 보여 주는 판이다). 'That's the whole game'이 뜨고 Garden 1로 가서 한 번 뛰고 울타리를 하나 친다(풀이는 하지 않는다).
  - 데일리 풀 판과 정답 화면은 0이다.
  - 자막: "Hop, then build one fence beside you — flowers in, burrs out."
- 쓰는 곳: Shorts·Reels, itch 페이지 영상.
- CrazyGames 미리보기 영상은 16:9·2:3이라 이 클립을 쓸 수 없다. 포털 빌드에서 다시 찍는다.

## 4. 채널 규칙 근거 (12-12에 읽음)
- **Show HN** https://news.ycombinator.com/showhn.html (원문 직접)
  - 직접 만들었고 바로 써 볼 수 있어야 한다. 가입·이메일 장벽은 없어야 한다.
  - non-trivial이어야 하고, 만든 사람이 토론에 있어야 한다.
  - 랜딩 페이지는 안 된다. 업보트·댓글 부탁도 안 된다. 제목은 "Show HN"으로 시작한다.
- **r/WebGames 위키**: 이 환경에서 reddit.com이 막혀 검색 요약과 미러(2차)로만 봤다.
  - 게임 하나로 가는 직접 링크만 올릴 수 있다. 제목에 사이트를 광고하면 안 된다.
  - 자기 게임만 있는 개인 사이트는 주 1회다(재게시 규칙도 적용).
  - 대량 호스팅 사이트는 먼저 modmail을 보내고 월 1회다.
  - 광고가 과하거나 스팸인 사이트는 블랙리스트에 오른다.
  - **우리는 116개(클래식 포함) 사이트라 어느 쪽인지 modmail로 먼저 묻는다.**
- **itch.io** https://itch.io/docs/creators/html5 · https://itch.io/docs/creators/getting-indexed (원문 직접)
  - zip 안에 `index.html`이 있어야 한다. 압축을 푼 파일은 1,000개 이하, 전체 500MB 이하다.
  - 색인되려면 공개 상태, 커버 이미지, 브라우저에서 플레이 가능(또는 다운로드·구매)이 모두 필요하다.
  - 외부 링크만 있는 페이지는 색인되지 않는다(2차, 창업자 발언).
- **CrazyGames** https://docs.crazygames.com/requirements/intro/ 외 4쪽(원문 직접): 세부는 CrazyGames 초안의 체크리스트에 있다.

## 5. 위험
- **원작 비교**: 꽃담은 방송 보드게임 계열이라 HN에서 그 이름이 나올 수 있다.
  - 숨기지 않는다. "2인 보드게임에서 가져온 수를 1인 퍼즐로 만들었다"고 답한다.
  - 우리가 이름을 먼저 쓰지 않고, 상대가 쓴 이름을 따라 쓰지도 않는다.
- **AI 제작 질문**: 사실대로 답한다. 답은 오너가 고친다. 들킨 뒤에 해명하는 것이 가장 나쁘다.
- **착지**: #439 전에는 HN 링크가 튜토리얼을 거쳐 옛 연습 1번 판으로 간다. 그 판은 작은 울타리로 풀린다(12-12 라이브 확인). 그래서 HN·r/WebGames(꽃담)는 #439(PR #649, 머지 ≥12-17)·#372 뒤로 미룬다. #372는 12-11에 `ready`를 뗐다(선행 체인 CLOSED, 복구는 오너 몫).
- **계정**: 모두 오너 몫이다.
  - Reddit 계정 관문: 계정 나이·카마, 최근 활동 중 자기 링크 10% 이하.
  - HN 계정.
  - itch·CrazyGames 개발자 계정.
- **포털 빌드**: itch와 CrazyGames는 사이트 셸 없는 게임 단독 HTML5 빌드가 있어야 한다. 이 카드 범위 밖이다(별도 카드 제안).
- **측정**:
  - 채널별 1판 완료율은 지금 표로 낼 수 없다. 태그는 진입 이벤트에만 붙고, 새 쿼리는 동결이다(D-1212-01). 그래서 게임별 결과 표로 대신한다.
  - 꽃담은 #467 전까지 '측정 불가'다.
