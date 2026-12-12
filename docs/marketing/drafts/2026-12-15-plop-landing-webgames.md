# r/WebGames 초안 — Plop Landing (12-15(화) 23:00 KST = 09:00 EST, 오너 계정)

> **초안이다. 게시 큐가 아니다.** 머지해도 아무 데도 올라가지 않는다. 오너가 자기 계정으로 직접 붙여 넣는다.
> 양식·검사: [COMMUNITY.md](../COMMUNITY.md). 근거·태그: [브리프](../briefs/2026-12-12-single-link-distribution.md). 승인: [한 장](../briefs/2026-12-12-single-link-approval.md).
> 사실 출처:
> - 라이브 소개문: `src/lib/games/registry.ts` plop-landing
> - 엔진: `src/lib/games/plop/engine.ts` — 바람은 다섯 번째 섬부터, 가라앉는 섬, 별 섬, 위로 끌어 취소
> - 바람 공정성 관문: `balance.test.ts` — 실력별 봇 1,000판, 센 바람 사망률 ≤ 약한 바람 × 1.4
> - 데일리: `GamePlopLanding.tsx` — UTC 날짜 시드

## 게시 조건 (하나라도 아니면 미룬다)
- [ ] `/plop-landing`이 라이브 200이다. 게시 태그 URL은 미리 열지 않는다.
- [ ] 그날 오너가 r/WebGames 사이드바·위키 원문을 읽는다. 이 초안은 2차 근거로 썼다.
- [ ] 아래 modmail의 답을 받았다(개인 사이트 주 1회인지, 호스팅 사이트 월 1회인지). 답이 없으면 호스팅 사이트로 보고 월 1회로 잡는다.
- [ ] 계정 관문: 계정 나이·카마가 충분하고, 최근 활동 중 자기 링크가 10% 이하다(관행). 미달이면 미룬다.
- [ ] 오너가 23:00~01:00에 댓글에 답할 수 있다.
- [ ] 리듬: 12-15에 다른 채널 0, 이번 주 r/WebGames 0.

## modmail (12-14 낮)
제목:
```
Posting my own browser game: which rule applies to my site?
```
본문:
```
Hi mods, I make small browser games and I'd like to post one of mine, Plop Landing, as a direct link to the game page.

My site (quickminigames.site) only has games I made, but there are a lot of them, including my own takes on classics. Does it count as a personal site (once a week) or a hosting site (once a month)? I'll follow whichever you say.

No sign-up, no ads on the site right now, and the game works on phones.

Thanks!
```

## 글 (링크 글)
- 유형: Link
- 제목:
```
Plop Landing — hold to squash a jelly, let go to jump, land on the flower before the island sinks
```
- URL:
```
https://quickminigames.site/plop-landing?ref=reddit-plop
```
- 플레어·태그: 사이드바에 모바일 표시나 플레어 규칙이 있으면 그대로 따른다. 폰과 데스크톱 모두 된다.

## 첫 댓글 (올린 직후, 제작기)
```
I made this. It's one button: press and hold anywhere, Mallang squashes down while a ring fills and drains, and when you let go it springs along the dotted arc. The ring is distance, so half full goes about half as far.

From the fifth island the wind starts (the flag on the next island shows which way), and islands sink if you stand around too long. What I fussed over most was keeping the wind from feeling like bad luck: a bot with human-ish timing error plays a thousand runs at each skill level, and a build only ships if jumps in strong wind don't fail more than 1.4 times as often as jumps in light wind.

Free, no sign-up, phone or desktop. There's a Daily (same islands for everyone, new at 00:00 UTC) and a Practice mode.

Does the hold-and-release timing feel readable to you, or does the wind still feel random?
```

## 예상 질문·답 (오너가 자기 말로 고쳐 쓴다)
1. **"This is just <a famous hold-to-jump game>."**
   ```
   Fair, hold-to-jump is an old idea and I'm not claiming I invented it. What I wanted to add was wind you can read from a flag, islands that sink if you wait, and star islands you can reach by skipping one island in a single jump.
   ```
   원작 이름은 우리가 쓰지 않는다. 상대가 이름을 대도 따라 쓰지 않는다.
2. **"It scrolls the page / my tap doesn't register on my phone."**
   ```
   Thanks for trying it. Which phone and browser? Holding in the middle of the board shouldn't scroll the page. If you drag your finger up before letting go, the jump cancels on purpose, so that might be it. I'll reply here once a fix is live.
   ```
   신고는 카드로 남긴다. 배포가 끝나기 전에는 "고쳤다"고 쓰지 않는다.
3. **"Is there a leaderboard? Can I compare runs?"**
   ```
   The Daily gives everyone the same islands, and there's a leaderboard for it on the page (a name is optional). Practice gives you new islands every time.
   ```
4. **"Did you use AI to make this?"** — 오너 확인 필요. 사실대로 쓴다.
   ```
   Yes, I used AI coding tools a lot. The design, the tuning and what ships are my calls.
   ```
5. **"Is this your site? Feels like self-promo."**
   ```
   Yes, it's my site and my game. I asked the mods which posting rule applies before posting, and this is the only link I'm sharing here.
   ```

## 검사
- [x] 첫 문장에서 만든 사람임을 밝힌다("I made this").
- [x] 업보트·공유 부탁 0. 제목에 사이트 이름·광고 0.
- [x] 링크 1개: 게임 단독 URL과 `reddit-plop`(11자, 소문자·`-`). 단축 URL 0.
- [x] 숫자: 제작기 2개(1,000판·1.4배). 둘 다 출처가 있다.
- [x] 원작명·상표 0. 홍보 보류 게임 0.
- [x] 같은 날 다른 채널 0. 같은 경로·채널 14일 0(Reddit Plop 첫 글).
