# 월요일 타깃 질의 검토 — 12-14 (#686)

대상: #655 Sunflower Drop(#665 공개, #689 첫 개선) · #680 원형 중력 합치기(가칭, 12-19 공개) · #678 · #422 Falling Blocks 오늘의 화단.
Falling Blocks의 기존 slug·경로는 `tetris`(식별자로만 씀, 질의 아님).
겹침 = 질의의 핵심 명사가 `src/lib/games/registry.ts` gamePages의 title·metaDescription·faq 줄에 있는 게임(줄 단위, 대소문자 무시). 117쪽 전부 읽힘(`meta '.'` → 117).

```sh
# 저장소 루트에서. 출력 = 겹침 slug 수: slug 목록
meta() { awk -v p="$1" '/^export const gamePages/{on=1} on && /^    [a-zA-Z0-9]+:/{split($1,k,":"); key=k[1]; if(key=="slug"){split($0,a,"\047"); s=a[2]}} on && (key=="title"||key=="metaDescription"||key=="faq") && tolower($0) ~ p {print s}' src/lib/games/registry.ts | sort -u | tr '\n' ' ' | awk '{print NF": "$0} END{if(NR==0)print "0:"}'; }
```

## 결과 표 (main e89c53b)

| 카드 | 질의 | 명령 → 겹침 | 맡는 쪽 | 판정 |
|---|---|---|---|---|
| #655 | tower puzzle game online | `meta 'tower puzzle'` → 1: sunflower-drop · `meta 'tower'` → 2: sunflower-drop tower-stack | sunflower-drop. tower-stack title은 'Block Stacking Game' | 확정 |
| #655 | sunflower puzzle game | `meta 'sunflower'` → 1: sunflower-drop | sunflower-drop | 확정 |
| #655 | (뺌) physics puzzle game | `meta 'physics puzzle\|puzzle.*physics\|physics.*puzzle'` → 1: bankshot | bankshot. SD는 겨냥하지 않는다 | 제외 |
| #680 | merge puzzle game online free | `meta 'merge puzzle'` → 0 · `meta 'merg'` → 3: 2048 2048-animals decant · `meta 'merge game'` → 1: 2048-animals | #680. 2048-animals는 'animal merge game', 2048은 '2048' | 확정 |
| #680 | daily merge puzzle | `meta 'daily.*merg\|merg.*daily'` → 1: decant | #680. decant의 merging은 붓기 묘사, 핵심은 'test tube color sorting' | 확정 |
| #680 | drop and merge game no download | `meta 'drop.*merg\|merg.*drop'` → 0 · `grep -c "^    title:.*[Dd]rop" src/lib/games/registry.ts` → 1(Sunflower Drop 이름) | #680. 공개 이름에 Drop 0(카드 이름 규칙 유지) | 확정 |
| #680 | (뺌) gravity puzzle | `meta 'gravity'` → 2: gravwell recoil | gravwell·recoil. #680 title에 gravity 0 | 제외 |
| #678 | 자체 질의 0 | `git show --name-only --format= e89c53b \| grep -c -E "registry\.ts\|gameIntros\.ts\|gameMeta\.ts\|content/guides\|llms\|sitemap\|seo"` → 0 | #655 질의 그대로 | 해당 없음 |
| #422 | daily falling blocks puzzle | `meta 'falling block'` → 1: tetris · `meta 'falling blocks? daily\|daily falling'` → 0 · `meta 'daily'` → 24(tetris 없음) | Falling Blocks | 확정 |
| #422 | same blocks every day game → **falling blocks daily challenge** | `meta 'blocks? .*every day\|every day.*block'` → 1: unblock · `meta 'block puzzle'` → 2: tetris unblock · `meta 'daily challenge'` → 1: beatline | unblock이 '매일 같은 block puzzle'을 맡는다. #422 질의엔 늘 'falling blocks' | 수정 |
| #422×#680 | merge/drop | `meta 'merg'` 3개에 tetris 0 · `meta 'drop.*merg\|merg.*drop'` → 0 | 겹침 0. Falling Blocks의 drop은 조작어(hard-drop) | OK |

## 첫 문단·수치

| 카드 | 첫 문단 한 문장 | 우리만 줄 수 있는 수치(재현) |
|---|---|---|
| #655 | (라이브 원문) "Sunflower Drop is a small tower puzzle about delivering a flower rather than knocking things down." | 정원 2: 탑을 맞힌 점프 48 중 핌 13(아무 칸 규칙이면 43) — `npx tsx scripts/measure/sunflower-drop.mts` → `["2.TwoTilesOver",48,13,30,43]`. 지금은 가이드에만 있음 |
| #680 | (PR-B 제안) "<Name> is a daily merge puzzle: drop garden pieces from the orbit ring onto a mossy island, and two of the same kind merge into the next stage — today's board gives everyone the same 30 pieces in the same order." | 고정 각도 연타 6점 / 사람형 318점 = 0.019(오늘의 판 20일) — `docs/team/specs/2026-12-14-moss-isle-g1.md` 36행 |
| #678 | #655와 같음(문구 변경 0) | 새 수치 0 |
| #422 | (공개 배포 제안) "Falling Blocks has a daily board: everyone gets the same order of falling blocks today, and a new order starts at midnight UTC." | 364일 탐욕 봇 줄 수 p90/p10 = 59/53 ≈ 1.11 — `BLOCKS_DIST=1 TZ=UTC pnpm vitest run src/lib/games/tetris/daily.test.ts -t "p90/p10"` → `greedy { min: 47, p10: 53, p50: 57, p90: 59, max: 60 }` |

## Sunflower Drop 라이브 (12-14 12:47 KST, GET `?ref=qa`, /api 0)
- `<title>Sunflower Drop — Tower Puzzle: Land the Flower in the Pot</title>` — 57자(경고 문턱 65)
- `<meta name="description" content="Play Sunflower Drop free online: pull back, let Mallang the jelly jump and bump a tower of petal, earth and clay blocks so the sunflower on top lands in the glowing pot. Five gardens, three jumps each."/>` — 201자. 사이트 중앙 174, 160자 초과 88/117이라 SD만의 일은 아님
- JSON-LD 3개: `"@type":"VideoGame"`(gamePlatform Web browser, price 0) · `"@type":"FAQPage"`(5문) · `"@type":"BreadcrumbList"`
- `/sitemap.xml` = index 3개. sitemap-games.xml 700행 `<loc>https://quickminigames.site/sunflower-drop</loc>`, lastmod `2026-12-14T03:31:01Z` = #689 머지 시각 → 라이브가 e89c53b 포함. sitemap-guides.xml 112행 `<loc>https://quickminigames.site/guides/sunflower-drop</loc>`
- llms.txt 130행 `- [Sunflower Drop](https://quickminigames.site/sunflower-drop): Bump the block tower so the sunflower falls into the glowing pot — three jumps per garden.` · 151행 가이드 줄
- 참고: #680은 비공개 유지(라이브 llms.txt·sitemap 3개 `grep -c -i moss` 0). 라이브 `/tetris` 본문의 daily는 0(머리 메뉴만), description `Play Falling Blocks online for free. Slide, rotate, and drop falling blocks to clear lines in this classic block puzzle. ...`

## 고칠 것 (별도 카드 초안, 이 카드 코드 0)
1. [H1] Sunflower Drop FAQ 'Is there any luck involved?'에 정원 2 수치 1문장(탑 맞힘 48 → 핌 13, 아무 칸 규칙 43) + 가이드 링크 — 2048 FAQ 방식, 출처 `scripts/measure/sunflower-drop.mts`.
2. [H1] #422 공개 배포(B2)와 같은 배포에 Falling Blocks registry description·FAQ에 daily 1줄 — 지금 그 항목 daily 0(snake FAQ 'Is there a daily Snake challenge?' 방식). 없으면 'daily falling blocks' 질의를 받을 쪽이 없다.

## 카드 코멘트
#655 issuecomment-7687053379 · #680 issuecomment-7687053741 · #678 issuecomment-7687054079 · #422 issuecomment-7687054448
