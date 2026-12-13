# itch.io 페이지 초안 — Plop Landing · Fence Garden (날짜 미정 — 포털 빌드 카드 뒤, 두 페이지는 다른 날)

> **초안이다.** 머지해도 아무 데도 올라가지 않는다. 계정 만들기·업로드·공개는 오너가 한다.
> 근거·태그: [브리프](../briefs/2026-12-12-single-link-distribution.md). 승인: [한 장](../briefs/2026-12-12-single-link-approval.md).
> 날짜: 12-13 오너 결정(카드 #646)으로 12-21에서 미뤘다. 포털 전용 빌드 카드가 끝난 뒤(12-29 Show HN 이후) 빈 날을 잡는다.
> 규칙 원문(12-12에 읽음): https://itch.io/docs/creators/html5 · https://itch.io/docs/creators/getting-indexed

## 먼저: 왜 빌드가 있어야 하나
- itch는 세 조건을 다 채운 페이지만 검색·둘러보기에 올린다(색인).
  - 공개 상태다.
  - 커버 이미지가 있다.
  - 브라우저에서 플레이할 수 있거나, 다운로드·구매할 수 있다.
- 외부 사이트로 가는 링크만 있는 페이지는 색인되지 않는다(창업자 발언, 2차).
- 그래서 **게임을 itch 안에서 돌리는 단독 HTML5 빌드**가 필요하다. 별도 카드로 만든다.
  - 빼는 것: 사이트 머리, Play next, 분석 비콘, 로그인, 리더보드, 댓글.
  - 저장은 localStorage만 쓰고, 경로는 상대 경로만 쓴다.
- 업로드 요건:
  - zip 맨 위에 `index.html`.
  - 압축을 푼 파일 1,000개 이하, 전체 500MB 이하, 파일 하나 200MB 이하.
  - 경로 길이 240자 이하. 대소문자를 구분한다.
  - 다른 도메인에 요청하면 HTTPS만 된다.

## 공통 설정
- Kind of project: HTML · Release status: Released · Pricing: No payments(무료) · Community: Comments 켬.
- Embed options:
  - Mobile friendly ✓(세로), Fullscreen button ✓, Scrollbars ✗.
  - 데스크톱은 'Embed in page'로 띄운다. 크기는 빌드에서 정한다.
  - 모바일은 itch가 전체 화면으로 띄운다.
- 커버: 630×500(편집 화면 권장값, 최소 315×250).
  - 실제 캡처만 쓰고, 글자·로고·테두리는 얹지 않는다.
  - 스크린샷 3~5장. 세로 클립에서 뽑아도 된다.
  - 영상은 선택이다. `.clips/` 클립을 YouTube에 올린 뒤 링크한다.
- 생성형 AI 공개 칸은 **사실대로** 채운다.
  - 코드·그림 중 생성형 AI 산출물이 있으면 'Yes'를 고르고 해당 하위 태그를 단다.
  - 에셋은 공개가 의무다. 게임은 해석이 갈리니, 애매하면 Yes로 한다.
- 설명 안 링크는 1개만 넣는다. 태그를 붙인 게임 단독 URL이다.
- 두 페이지는 **다른 날** 공개한다. 그날 다른 채널 게시는 0이다.

## A. Plop Landing
- Title: `Plop Landing`
- Short description:
```
Hold to charge, let go to jump. Read the wind and land on the flower before the island sinks.
```
- Genre: Action
- Tags: one-button, casual, cute, 2d, arcade, singleplayer, short. 오너가 itch 자동완성에서 고른다.
- Inputs: Mouse, Touchscreen, Keyboard
- Description:
```
I made Plop Landing, a one-button game about a jelly named Mallang hopping across a sunset sea of clouds.

Press and hold anywhere: Mallang squashes down and a ring fills and drains. Let go and it springs along the dotted arc. The ring is distance, so half full lands about half as far. Land near the flower for a Perfect and a bigger combo.

From the fifth island the wind starts blowing (watch the flag on the next island), and islands sink if you wait too long. Further on, star islands let you skip one island in a single jump for a bonus.

There's a Daily run with the same islands for everyone and a Practice run with new islands every time.

Controls: hold and release anywhere with the mouse or a finger, or hold Space. Drag up before letting go to cancel a jump.

What got you first, the wind or the sinking islands?

Also on my site, with the daily leaderboard: https://quickminigames.site/plop-landing?ref=itch-plop
```

## B. Fence Garden
- 조건: #439·#372 라이브(설명 링크의 데일리 착지, 연습 12판).
- Title: `Fence Garden`
- Short description:
```
A small daily puzzle: hop, build one fence beside you, keep every flower in and every burr out.
```
- Genre: Puzzle
- Tags: daily, logic, turn-based, grid, cute, casual, singleplayer, 2d. 오너가 itch 자동완성에서 고른다.
- Inputs: Mouse, Touchscreen
- Description:
```
I made Fence Garden, a turn-based puzzle on a 5x5 garden.

Every turn Mallang the jelly hops up to two tiles (or stays put), then builds one fence on a side of its tile. A garden is done when Mallang's patch holds every flower and no burr, in as few turns as you can, with two spare turns.

There's a Daily garden at 00:00 UTC, the same board for everyone, with a streak if you come back. Every daily board had to beat a set of bots before it shipped, including one that only builds the smallest pen around the flowers, so the tiny-box trick won't save you. There are also 12 practice gardens.

Controls: tap or click a blue tile to hop, then press anywhere and drag toward a side to build there (or tap the dot on that side). Undo takes back one step; Restart starts the garden over.

Did the daily feel fair, or did you find a shortcut I missed?

More gardens and your streak on my site: https://quickminigames.site/fence-garden?daily=1&ref=itch-fence
```

## 제작기 (itch devlog 첫 글, 선택)
devlog는 파일이 없어도 색인되지만, 빌드보다 먼저 쓰지는 않는다.
- **Plop**:
```
How I kept the wind fair: a bot with human-ish timing error plays a thousand runs per skill level, and a build only ships if strong-wind jumps fail at most 1.4 times as often as light-wind ones.
```
- **Fence**:
```
Out of 20,000 generated gardens about 2% passed the bot checks; the daily list comes from those.
```
- 숫자는 글마다 2개 이하. 출처는 `balance.test.ts`, `dailyPool.ts`다.

## 예상 질문·답 (itch 댓글)
1. **"Can I play offline / download it?"**
   ```
   Not yet, it's browser-only for now. It runs fine on a phone browser too.
   ```
   다운로드 빌드를 올리기 전에는 약속하지 않는다.
2. **"My progress disappeared."**
   ```
   Progress is saved in your browser's local storage, so private mode or clearing site data resets it. The itch version and my site keep separate saves.
   ```
3. **"Is the Daily the same on itch and on your site?"**
   ```
   Yes. The board is picked from the UTC date, so it's the same everywhere.
   ```
   빌드가 같은 엔진·같은 시드 규칙을 쓸 때만 이렇게 답한다. 빌드 카드 완료 조건에 넣는다.
4. **"Did you use AI?"** — 오너 확인 필요. AI 공개 칸과 같은 답을 한다.
   ```
   Yes, I used AI coding tools; the design and tuning are mine. (The page's AI disclosure says the same.)
   ```
5. **"It's too hard / too easy."**
   - Plop:
   ```
   The first few islands are big and calm on purpose. From the fifth the wind starts, and islands keep shrinking for a while.
   ```
   - Fence:
   ```
   Mondays and Tuesdays are the 3-turn dailies; the rest of the week is 4 turns, with two spare turns every day.
   ```

## 검사
- [x] 링크: 페이지 안 게임 1개와 설명 링크 1개(`itch-plop` 9자, `itch-fence` 10자). 단축 URL 0.
- [x] 업보트·평점·공유 부탁 0. 원작명·상표 0.
- [x] 1인칭 제작자("I made …"). 과장어 0.
- [x] 두 페이지는 다른 날 공개. 그날 다른 채널 0.
