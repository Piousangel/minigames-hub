# r/WebGames 초안 — Fence Garden 오늘의 정원 (12-20(일) 23:00 KST = 09:00 EST, 오너 계정)

> **초안이다. 게시 큐가 아니다.** 머지해도 아무 데도 올라가지 않는다. 오너가 자기 계정으로 직접 붙여 넣는다.
> 양식·검사: [COMMUNITY.md](../COMMUNITY.md). 근거·태그: [브리프](../briefs/2026-12-12-single-link-distribution.md). 승인: [한 장](../briefs/2026-12-12-single-link-approval.md).
> 날짜·게임: 12-13 오너 결정(카드 #646). 12-12 판은 12-15 Plop Landing이었다. 꽃담이 #439·#372에 막혀 있어서 첫 칸에 막힌 것이 없는 게임을 썼다. 그 판은 git `6c17996`의 `2026-12-15-plop-landing-webgames.md`에 있다.
> 사실 출처:
> - 라이브 소개문: `src/lib/games/registry.ts` fence-garden — 5×5, 두 칸까지 뛰고 울타리 1개, 최소 턴 + 2, 연습 12판, 오늘의 정원 00:00 UTC
> - 데일리 풀: `src/lib/games/fencegarden/dailyPool.ts` 머리 주석 — 시드 20,000개 중 435판(2.18%) 통과, 월·화 3턴·수~일 4턴, 상자 봇이 한도(min+2) 안에 해 0
> - 리더보드 없음(`src/lib/leaderboard.ts` 목록에 없다). 판 끝 결과 한 줄 복사(`FenceGarden.tsx` `dailyShareLine`)

## 게시 조건 (하나라도 아니면 미룬다. 새 날짜는 샌드랩 일정과 겹침을 다시 보고 #646에 제안한다)
- [ ] **#439 라이브**(착지는 PR #649(#643)가 넣는다, 머지 ≥12-14 13:07 KST(D-1212-03)): 처음 온 사람이 `?daily=1`로 들어오면 시범 뒤 오늘의 정원에 닿는다. 12-12 라이브에서는 연습 1번 판으로 간다.
- [ ] **#372 라이브**(D-1202-13의 Reddit 조건): 연습 12판에서 '꽃만 작게 감싸기'가 통하지 않는다. 판정 12-19 18:00 KST — 실행 카드 #668 마감 12-19 15:07. 미머지면 아래 B안 블록으로 게시할지·미룰지 오너가 정한다(초안 :13 규칙).
- [ ] `/fence-garden`이 라이브 200이다. 게시 태그 URL은 미리 열지 않는다.
- [ ] 그날 오너가 r/WebGames 사이드바·위키 원문을 읽는다. 이 초안은 2차 근거로 썼다.
- [ ] 아래 modmail의 답을 받았다(개인 사이트 주 1회인지, 호스팅 사이트 월 1회인지). 답이 없으면 호스팅 사이트로 보고 월 1회로 잡는다.
- [ ] 계정 관문: 계정 나이·카마가 충분하고, 최근 활동 중 자기 링크가 10% 이하다(관행). 미달이면 미룬다. 같은 계정이 12-27에 샌드랩 r/WebGames를 올린다.
- [ ] 오너가 23:00~01:00에 댓글에 답할 수 있다.
- [ ] 리듬: 12-20에 허브 다른 채널 0, 이번 주 r/WebGames 0. 같은 날 샌드랩 Threads(12:30)는 [겹침 표](../briefs/2026-12-12-single-link-approval.md)대로 한다.
- [ ] 그날 판: 12-20(UTC 일요일)은 4턴 판이다. 게시 뒤 2시간(14:00~16:00 UTC) 안에는 날짜가 바뀌지 않는다. 다음 판은 12-21 09:00 KST에 나온다.

## modmail (12-18(금) 낮까지, 게시 아님)
제목:
```
Posting my own browser game: which rule applies to my site?
```
본문:
```
Hi mods, I make small browser games and I'd like to post one of mine, Fence Garden, as a direct link to the game page.

My site (quickminigames.site) only has games I made, but there are a lot of them, including my own takes on classics. Does it count as a personal site (once a week) or a hosting site (once a month)? I'll follow whichever you say.

No sign-up, no ads on the site right now, and the game works on phones.

Thanks!
```

## 글 (링크 글)
- 유형: Link
- 제목:
```
Fence Garden — a daily 5x5 puzzle: hop, build one fence beside you, keep the flowers in and the burrs out
```
- URL:
```
https://quickminigames.site/fence-garden?daily=1&ref=reddit-fence-daily
```
- 플레어·태그: 사이드바에 모바일 표시나 플레어 규칙이 있으면 그대로 따른다. 폰과 데스크톱 모두 된다.

## 첫 댓글 (올린 직후, 제작기)
```
I made this. It's a small turn-based puzzle on a 5x5 garden: each turn Mallang (the jelly) hops up to two tiles, then builds one fence on a side of the tile it's on. A garden is done when Mallang's patch holds every flower and no burr, and you get the fewest possible turns plus two spare.

What took the longest was killing the easy way out. Early boards could be beaten by walling a tiny pen around Mallang and the flowers, so every daily board now has to beat a few bots first, including one that only ever builds that tiny pen. Out of 20,000 generated boards about 2% passed, and the daily list comes from those.

Free, no sign-up, phone or desktop. One Daily garden at 00:00 UTC, the same for everyone, plus 12 practice gardens. Tap a blue tile to hop, then drag toward a side to build (or tap the dot on that side).

How many turns did today's garden take you? I'm trying to tell whether two spare turns is too generous.
```

## B안 첫 댓글 (#372 미머지일 때만)
> 12-19 18:00 KST 판정에서 #372가 미머지인데 게시하기로 하면 위 첫 댓글 대신 이것을 그대로 붙인다. 위 첫 댓글과 다른 곳은 둘째 문단(데일리 범위 문장 1개, 숫자 출처 `dailyPool.ts` 머리 주석 — 시드 20,000개 중 435판, 2.18%)과 셋째 문단(연습 판 언급 뺌)뿐이다.
```
I made this. It's a small turn-based puzzle on a 5x5 garden: each turn Mallang (the jelly) hops up to two tiles, then builds one fence on a side of the tile it's on. A garden is done when Mallang's patch holds every flower and no burr, and you get the fewest possible turns plus two spare.

Every daily board has to beat a few simple bots before it ships; out of 20,000 generated boards about 2% passed, and the daily list comes from those.

Free, no sign-up, phone or desktop. One Daily garden at 00:00 UTC, the same for everyone. Tap a blue tile to hop, then drag toward a side to build (or tap the dot on that side).

How many turns did today's garden take you? I'm trying to tell whether two spare turns is too generous.
```
- 예상 답 1개 — 연습 판 꼼수를 묻는 댓글에만 쓴다. 본문에서 연습 판을 먼저 꺼내지 않는다.
  ```
  Fair catch: the 12 practice gardens came before the bot checks. The daily boards are the ones that have to beat them.
  ```

## 예상 질문·답 (오너가 자기 말로 고쳐 쓴다)
1. **"Isn't this the wall game from that TV show?"**
   ```
   The hop-then-build-a-fence move comes from a two-player board game, yes. I liked it and wondered whether it could work as a solo puzzle. What's mine is the puzzle side: a fixed board with flowers and burrs, a fewest-turns target, the generator and the bot checks, and the daily.
   ```
   우리가 이름을 먼저 쓰지 않는다. 상대가 이름을 대면 부정하지 않고 받되, 그 이름을 되풀이하지 않는다.
2. **"The drag doesn't register / the board is too small on my phone."**
   ```
   Thanks, which phone and browser? You can also tap the small dot on a side instead of dragging. I'll reply here once a fix is live.
   ```
   신고는 카드로 남긴다. 배포가 끝나기 전에는 "고쳤다"고 쓰지 않는다.
3. **"Is there a leaderboard? Can I compare?"**
   ```
   No leaderboard for this one. Everyone gets the same board each day, and when you finish you can copy a one-line result with your turns and the fewest.
   ```
4. **"Did you use AI to make this?"** — 오너 확인 필요. 사실대로 쓴다.
   ```
   Yes, a lot of the code was written with AI coding tools. The rules, the bot checks that decide which boards ship, and what's good enough to ship are my calls.
   ```
5. **"Is this your site? Feels like self-promo."**
   ```
   Yes, it's my site and my game. I asked the mods which posting rule applies before posting, and this is the only link I'm sharing here.
   ```

## 검사
- [x] 첫 문장에서 만든 사람임을 밝힌다("I made this").
- [x] 업보트·공유 부탁 0. 제목에 사이트 이름·광고 0.
- [x] 링크 1개: 게임 단독 URL(`daily=1`)과 `reddit-fence-daily`(18자, 소문자·`-`). 단축 URL 0. `reddit-fence`는 게시 전 7명이 잡혀(지표 12-05~12-10) 쓰지 않는다.
- [x] 숫자: 제작기 2개(20,000판·약 2%). `dailyPool.ts`가 출처다.
- [x] 원작명·방송명·상표 0. 홍보 보류 게임 0.
- [x] 스포일러 0: 데일리 판·정답·최종 울타리를 쓰지 않는다. 이미지도 없다(링크 글).
- [x] 같은 날 허브 다른 채널 0. 같은 경로·채널 14일 0(원장에 Reddit 꽃담 0건).
