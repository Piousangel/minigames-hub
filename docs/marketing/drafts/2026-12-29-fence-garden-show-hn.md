# Show HN 초안 — Fence Garden 데일리 (12-29(화) 22:00 KST = 08:00 EST, 오너 계정)

> **초안이다. 게시 큐가 아니다.** 머지해도 아무 데도 올라가지 않는다. 오너가 자기 HN 계정으로 직접 올린다.
> 양식·검사: [COMMUNITY.md](../COMMUNITY.md). 근거·태그: [브리프](../briefs/2026-12-12-single-link-distribution.md). 승인: [한 장](../briefs/2026-12-12-single-link-approval.md).
> 날짜: 12-13 오너 결정(카드 #646, D-1212-04 정정). 샌드랩이 같은 HN 계정으로 12-22 22:30에 Show HN을 올려서, 이틀 안 두 건을 피해 7일 띄웠다.
> 규칙 원문(12-12에 읽음): https://news.ycombinator.com/showhn.html
> - 직접 만들었고 바로 써 볼 수 있어야 한다. 가입 장벽이 없어야 한다.
> - non-trivial이어야 하고, 만든 사람이 토론에 있어야 한다.
> - 랜딩 페이지 금지, 업보트·댓글 부탁 금지, 제목은 "Show HN"으로 시작.
> 사실 출처:
> - 라이브 소개문: `registry.ts` fence-garden
> - 데일리 풀: `src/lib/games/fencegarden/dailyPool.ts` 머리 주석 — 시드 20,000개 중 435판(2.18%) 통과, 364판 사용, 월·화 3턴·수~일 4턴, 상자 봇이 한도(min+2) 안에 해 0
> - 작은 울타리 꼼수를 막은 경위: D-1202-11

## 게시 조건 (하나라도 아니면 미룬다. 새 날짜는 샌드랩 일정과 겹침을 다시 보고 #646에 제안한다)
- [ ] **#439 라이브**(착지는 PR #649(#643)가 넣는다, 머지 ≥12-14 13:07 KST(D-1212-03)): 처음 온 사람이 `?daily=1`로 들어오면 오늘의 정원에 닿는다. 12-12 라이브에서는 튜토리얼을 거쳐 연습 1번 판으로 간다.
- [ ] **#372 라이브**: 연습 12판에서 '꽃만 작게 감싸기'가 통하지 않는다. HN 사람들은 데일리를 하고 나서 연습 판도 연다. 12-27 21:07 KST까지 미라이브면 회의 안건. 대안 블록 없음.
- [ ] 오너가 22:00~00:30에 댓글에 답할 수 있다. 규칙상 만든 사람이 토론에 있어야 한다.
- [ ] 오너 본인 HN 계정이고, 최근 활동이 자기 홍보만은 아니다. 12-22 샌드랩 Show HN도 같은 계정이다. Show HN 신규 계정 제한(showlim)은 샌드랩이 12-20까지 확인한 결과를 따른다.
- [ ] 리듬: 12-29에 허브·샌드랩 다른 게시 0([겹침 표](../briefs/2026-12-12-single-link-approval.md)). 12-20 r/WebGames 꽃담의 +7일 창(12-27까지)과 겹치지 않고, 채널이 달라 태그로 나눠 잰다.
- [ ] 그날 판: 12-29(UTC 화요일)은 3턴 판이다. 게시 뒤 2시간(13:00~15:00 UTC) 안에는 날짜가 바뀌지 않는다. 다음 판은 12-30 09:00 KST에 나온다.

## 제출
- Title(72자):
```
Show HN: Fence Garden – a daily 5x5 puzzle where you fence the burrs out
```
  - 대안(65자): `Show HN: Fence Garden – hop, build one fence, keep every flower in`
- URL:
```
https://quickminigames.site/fence-garden?daily=1&ref=hn-fence
```
- Text 칸은 비운다(URL 글). 올린 직후 아래 첫 댓글을 단다.

## 첫 댓글 (제작기, 올린 직후)
> **12-17 결정: 첫 댓글과 답글은 오너가 직접 쓴다.** HN 가이드라인은 생성된 글과 AI로 다듬은 글을 금지한다("Don't post generated text or AI-edited text"). 그래서 아래 블록과 '예상 질문·답'은 **붙여 넣지 않는다.** 담을 사실(규칙·봇 관문·20,000판 중 약 2%·localStorage)을 확인하는 메모로만 쓴다. 샌드랩 `launch-2026-12/show-hn.md`와 같은 원칙이다. 이 게시는 게시 목록 [2026-12-17-posting-list.md](2026-12-17-posting-list.md) 16번이다.
```
Hi HN, I made this. Fence Garden is a small turn-based puzzle on a 5x5 garden. Each turn Mallang (the jelly) hops up to two tiles, then builds one fence on a side of the tile it's on. You're done when Mallang's patch holds every flower and no burr. There's one board a day at 00:00 UTC, the same for everyone, and you get the fewest possible turns plus two spare.

The part that took the longest was killing the obvious shortcut. Early on you could wall a tiny pen around Mallang and the flowers and skip the actual puzzle. So every daily board now has to beat a few bots before it ships: a bot that only ever builds the smallest pen around the flowers must fail within the turn limit, and random, burr-first and one-move-lookahead bots must fail most of their tries. Out of 20,000 generated boards about 2% passed, and the daily list comes from those.

No sign-up. Your progress and streak stay in your browser's localStorage. Tap a tile to hop and drag toward a side to build, or use a mouse.

[Optional, owner to confirm or rewrite: I built it with a lot of help from AI coding tools; the rules, the checks and what ships are my calls.]

I'd love to hear whether the drag-to-build gesture feels natural on your device, and whether today's board felt fair.
```

## 예상 질문·답 (오너가 자기 말로 고쳐 쓴다)
1. **"Isn't this the wall game from that TV show?"**
   ```
   The hop-then-build-a-fence move comes from a two-player board game, yes. I liked it and wondered whether it could work as a solo puzzle. What's mine is the puzzle side: a fixed board with flowers and burrs, a fewest-turns target, the generator and the bot checks, and the daily.
   ```
   우리가 이름을 먼저 쓰지 않는다. 상대가 이름을 대면 부정하지 않고 받되, 그 이름을 되풀이하지 않는다.
2. **"How do you know each board is solvable and not trivial?"**
   ```
   A solver finds the fewest turns for every generated board; the daily list only has 3- and 4-turn boards (Mondays and Tuesdays are the 3-turn ones). A board ships only if the pen-only bot can't finish within fewest+2 turns and the simple bots fail most of their tries.
   ```
3. **"Do you track me? Ads?"**
   ```
   No account. Your progress lives in localStorage. The site logs anonymous events like page views and game finishes so I can see what gets played (the privacy page has the details). There are no ads running right now, and if that ever changes they won't be on the board.
   ```
4. **"The drag doesn't register / the board is too small on my phone."**
   ```
   Thanks, which phone and browser? You can also tap the small dot on a side instead of dragging. I'll reply here once a fix is live.
   ```
   신고는 카드로 남긴다. 배포가 끝나기 전에는 "고쳤다"고 쓰지 않는다.
5. **"Did you use AI to build this?"** — 오너 확인 필요. 첫 댓글에 이미 밝혔다면 짧게 답한다.
   ```
   Yes, a lot of the code was written with AI coding tools. The rules, the bot checks that decide which boards ship, and the call on what's good enough are mine.
   ```

## 검사
- [x] Show HN 조건: 직접 만들었다, 바로 해 볼 수 있다, 가입 0, 랜딩 페이지 아님(게임 화면으로 바로 간다), 만든 사람이 2시간 응대한다.
- [x] 업보트·댓글 부탁 0. 지인 공유 0.
- [x] 링크 1개: 게임 단독 URL과 `hn-fence`(8자). 단축 URL 0.
- [x] 숫자: 제작기 2개(20,000판·약 2%). `dailyPool.ts`가 출처다.
- [x] 원작명·방송명·상표 0.
- [x] 스포일러 0: 데일리 판·정답·최종 울타리를 쓰지 않는다. 이미지도 없다(링크 글).
- [x] 같은 날 다른 채널 0. 허브 HN 첫 글(같은 계정의 샌드랩 Show HN 12-22 뒤 7일).
