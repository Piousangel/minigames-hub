# 게시 목록 12-17 — 허브·샌드랩 외부 게시 12-18~12-29 (12-17 승인: Threads 제외, 실제 게시 0)

## 승인 결과 (12-17 21:3x KST, 오너가 샌드랩·허브 팀 채팅에 직접 씀)
> 승인은 하는데, 스레드 올리는거 대신 조금만 더 제대로 만들어서 나가면안돼? 샌드랩, 미니게임허브 더 디벨롭할게 많은거같아서 스레드 빼고는 다 올려도되는데

- **승인(11건)**: 1·3(모드메일) · 4(샌드 Bluesky 12-19) · 6(허브 r/WebGames, #372 미머지면 B안) · 7(허브 Bluesky 12-21) · 8(itch) · 9(샌드 Show HN) · 11·12·13(샌드 Reddit) · 16(허브 Show HN). SNS 4·7은 방식 A이고, 대기열 PR 머지는 총괄이 그 시각에 대신한다(총괄 안내 문장 그대로 승인).
- **보류(Threads 4건)**: 2·5(샌드) · 10·14(허브). 오너 뜻: 더 제대로 만들어서 나간다. 팀이 Threads 글을 다시 만들고(마케팅 회의) 새로 승인받기 전에는 `queue/`로 옮기지 않는다. 이 표의 날짜는 무효다.
- **제외**: 15(procgen, 원래 'later'). 후보 17·18·19는 이번 승인 밖이다(18·19는 Threads라 위 보류와 함께 다시 정한다).


> 오너가 번호로 승인한다(아래 '승인 문장'). 같은 표가 두 저장소에 있다. 허브는 `docs/marketing/drafts/2026-12-17-posting-list.md`, 샌드랩은 `docs/marketing/launch-2026-12/posting-list-1217.md`다.
> - **같은 계정**: Threads·Bluesky·HN·Reddit은 두 저장소가 같은 오너 계정을 쓴다(허브 #679 본문). 그래서 겹침은 두 저장소를 합쳐 센다. 각 게시 스크립트는 자기 원장만 보므로 저장소 사이의 겹침은 이 표로만 막는다.
> - **SNS(Threads·Bluesky) = 방식 A**: 당일에만 메인 세션이 staged·sns 파일 하나를 `docs/marketing/queue/`로 `git mv`하는 draft PR을 연다(제목 `[오너 승인·머지=게시]`, 라벨 0). 오너가 그 시각에 머지하면 게시된다. `queue/`는 머지가 곧 게시라서 미리 만들지 않는다.
> - **수동(Reddit·HN·itch·모드메일)**: 오너가 자기 계정으로 직접 올리고, 1시간 안에 메인 세션에 알린다(원장 기록).
> - 샌드랩 12-15 Bluesky·12-16 Threads·12-17 Bluesky는 올리지 못했고 뺀다(두 원장 모두 12월 게시 0건). 목록은 12-18 칸부터다.
> - 착지 URL은 **게시 전에 열지 않는다**. 태그가 오염되기 때문이다. 자동 링크가 되지 않게 코드 글꼴로 적었다. 라이브 확인은 `?ref=qa`로만 했다(12-17, 아래 '확인').

## 목록
겹침 칸: **채널 n** = 그날 그 채널 건수(두 저장소 합) · **Th주 n/3** = 그 주(월~일) Threads 건수/VOICE 상한 · **경로 0** = 같은 채널 14일 안 같은 경로 중복 · **직접 n** = 그날 오너 직접 게시 수(A로 올리는 SNS는 0으로 셈).

| # | 날짜 | KST | 저장소 | 채널 | 무엇 | 전문 위치 | 착지 URL | 겹침 점검 |
|---|---|---|---|---|---|---|---|---|
| 1 | 12-18(금) | ~12:00 | 허브 | Reddit 모드메일(r/WebGames) | 6번 전 규칙 문의: 개인 사이트(주 1회)인지 호스팅(월 1회)인지. 게시 아님 | 허브 `drafts/2026-12-20-fence-garden-webgames.md` '## modmail' | 없음 | 게시 아님 · 직접 0 |
| 2 | 12-18(금) | 12:30 | 샌드랩 | Threads | 재료 글: 용암+물(**반말 수정본**) + 이미지 | 샌드 `launch-2026-12/sns/2026-12-18.json` | `https://sandlab.app/materials/lava?ref=threads` | 채널 1 · Th주 1/3 · 경로 0 · 직접 0 · **보류(오너 12-17, Threads 다시 만들기)** |
| 3 | 12-18(금) | 세션 B, 늦어도 12-23 | 샌드랩 | Reddit 모드메일(r/webgpu) | 12번 허락 요청. 규칙이 사전 허락을 요구할 때만 보낸다. 게시 아님 | 샌드 `launch-2026-12/reddit.md` 2절 '모드메일' | 없음 | 게시 아님 · 직접 0 |
| 4 | 12-19(토) | 23:00 | 샌드랩 | Bluesky | 데일리 소개 + 이미지 | 샌드 `launch-2026-12/sns/2026-12-19.json` | `https://sandlab.app/daily?ref=bluesky` | 채널 1 · 경로 0(직전 Bluesky `/daily`는 11-17, 32일 전) · 직접 0 |
| 5 | 12-20(일) | 12:30 | 샌드랩 | Threads | 데일리 소개(**반말 수정본**) + 이미지 | 샌드 `launch-2026-12/sns/2026-12-20.json` | `https://sandlab.app/daily?ref=threads` | 채널 1 · Th주 2/3 · 경로 0 · 직접 0. **A 필수**(같은 날 6번이 직접 게시) · **보류(오너 12-17, Threads 다시 만들기)** |
| 6 | 12-20(일) | 23:00 | 허브 | Reddit r/WebGames | Fence Garden 데일리 링크 글 + 첫 댓글 | 허브 `drafts/2026-12-20-fence-garden-webgames.md` | `https://quickminigames.site/fence-garden?daily=1&ref=reddit-fence-daily` | 채널 1 · 경로 0 · 직접 1 · 허브 수동 주 1/1 |
| 7 | 12-21(월) | 08:00 | 허브 | Bluesky | Sunflower Drop 테스터 모집 (b, 영어) | 허브 `staged/2026-12-21.json` | `https://quickminigames.site/sunflower-drop?ref=bluesky-sunflower` | 채널 1 · 4번과 이틀 띄움 · 경로 0 · 직접 0 · 허브 Bluesky 주 1/1 |
| 8 | 12-21(월) | 22:00 | 샌드랩 | itch.io | 페이지 공개(한 번만, 외부 링크 방식 A) | 샌드 `launch-2026-12/itch.md` | `https://sandlab.app/?ref=itch` | 채널 1 · 직접 1 |
| 9 | 12-22(화) | 22:30 | 샌드랩 | Hacker News | Show HN 제출(제목·URL). **첫 댓글·답글은 오너가 직접 쓴다** | 샌드 `launch-2026-12/show-hn.md`(제목 1안·사실 메모) | `https://sandlab.app/?ref=hn` | 채널 1 · 직접 1 · 같은 HN 계정의 16번과 7일 간격 |
| 10 | 12-23(수) | 12:30 | 허브 | Threads | Sunflower Drop 테스터 모집 (**b-KO 수정본**) | 허브 `staged/2026-12-23.json` | `https://quickminigames.site/sunflower-drop?ref=threads-sunflower` | 채널 1 · Th주 1/3 · 경로 0 · 직접 0(A. 같은 날 11번이 직접) · **보류(오너 12-17, Threads 다시 만들기)** |
| 11 | 12-23(수) | 22:00 | 샌드랩 | Reddit r/cellular_automata | 영상 글 + 기술 첫 댓글 | 샌드 `launch-2026-12/reddit.md` 1절 | 댓글 `https://sandlab.app/learn/margolus-falling-sand?ref=reddit` · `https://sandlab.app/?ref=reddit` | 채널 1 · 직접 1 |
| 12 | 12-26(토) | 23:00 | 샌드랩 | Reddit r/webgpu | 기술 글. **모더레이터 허락이 있을 때만** | 샌드 `launch-2026-12/reddit.md` 2절 | 본문 링크 11번과 같음 | 채널 1 · 직접 1 · 링크 경로가 11번과 같다(서브가 다르고, 게시 링크가 아닌 본문 링크) |
| 13 | 12-27(일) | 23:00 | 샌드랩 | Reddit r/WebGames | 퍼즐 링크 글 + 첫 댓글 | 샌드 `launch-2026-12/reddit.md` 3절 | `https://sandlab.app/play?ref=reddit` | 채널 1 · 직접 1 · 허브 6번과 7일 간격 |
| 14 | 12-28(월) | 12:30 | 허브 | Threads | Fence Garden 매일 정원(**#474 새 전문**) | 허브 `staged/2026-12-28.json` · `drafts/2026-12-28-fence-garden-threads.md` | `https://quickminigames.site/fence-garden?daily=1&ref=threads-fence-daily` | 채널 1 · Th주 1/3 · 경로 0 · 직접 0 · **보류(오너 12-17, Threads 다시 만들기)** |
| 15 | 12-28(월) | 22:00 | 샌드랩 | Reddit r/proceduralgeneration | **보류('later')**: 11~13번 반응을 보고 따로 정한다. 이번 승인에서 뺀다 | 샌드 `launch-2026-12/reddit.md` 4절 | `https://sandlab.app/?ref=reddit` | 올리면 채널 1 · 직접 1(14번은 A라 0) |
| 16 | 12-29(화) | 22:00 | 허브 | Hacker News | Show HN 제출(제목·URL). **첫 댓글·답글은 오너가 직접 쓴다** | 허브 `drafts/2026-12-29-fence-garden-show-hn.md`(제목·URL·사실 메모) | `https://quickminigames.site/fence-garden?daily=1&ref=hn-fence` | 채널 1 · 직접 1 · 허브 수동 주 1/1 |

## 번호별 조건 (하나라도 아니면 그 번호만 미룬다)
- **2·5**: 샌드랩 Threads는 아직 한 번도 올라간 적이 없다(11-17은 자격증명이 없어 건너뜀). 오늘 세션 A1에서 `THREADS_ACCESS_TOKEN`을 확인한다. 실패하면 2는 B(앱에서 직접)로 올린다. 5는 같은 날 6번이 있어 B로 올리면 직접 게시가 2건이 된다. 그래서 5는 미룬다.
- **2·5 반말 수정본**: 같은 Threads 계정의 말투 기준은 오너 11-17 지시('일상 반말체')다. 오너는 12-02 존댓말 공지체 글을 지적했다(허브 `VOICE.md`). 사실·링크·이미지는 그대로이고, 원문은 git 이력에 있다.
- **6**: r/WebGames 초안의 '게시 조건'을 따른다. #439 착지는 PR #649로 12-14에 머지됐다. #372(#668)는 12-19 18:00에 판정하고, 미머지면 B안 첫 댓글로 올린다(승인 문장에 포함). 1번 답이 없으면 호스팅 사이트(월 1회)로 본다. 그날 오너가 규칙 원문을 확인한다(AI 글 금지 여부 포함). 계정 관문, 23:00~01:00 응대 가능도 조건이다.
- **7·10**: 상표 조건은 끝났다(오너 '이 이름으로 공개' 12-13). 라이브는 200이다(12-17). 10번 첫 줄은 '오늘 공개한'에서 '얼마 전에 공개한'으로만 바꿨다.
- **(a)·(b-KO) 추천 = (b-KO)**: 오너 답이 testers 'sns'이고, 답글은 Threads에서만 나왔다(11-17 💬4). (a)의 '오늘 공개했어'는 12-14가 지나 사실과 맞지 않는다.
- **8**: 세션 B에서 itch 페이지를 Draft로 먼저 저장한다. 라이선스 'none'이라 FAQ 9·F24는 그대로다.
- **9**: showlim은 오늘 세션 A2에서 본다. 제한이면 같은 시각에 일반 제출로 바꾼다(show-hn.md '막혔을 때', 이 승인에 포함). 사정이 생기면 APPROVAL 대비안(12-26)으로 옮긴다. 그러면 12·13번이 하루씩 밀리므로 총괄이 오너에게 한 줄로 확인한다.
- **9·16**: HN 글은 오너가 직접 쓴다(HN 가이드라인 AI 글 금지). 초안 문장은 사실 메모로만 쓴다. 허브 Show HN 초안에도 같은 경고를 넣었다.
- **11·12·13**: 세션 B에서 서브 규칙을 확인한다(reddit.md 체크칸). 어긋나는 서브는 건너뛴다. 12는 허락이 없으면 건너뛴다.
- **14**: #372가 라이브여야 한다(D-1203-14 '12-21 이후, 옛 세트 대체본 금지'). 아니면 다음 주 Threads 칸으로 미룬다.
- **16**: #372가 12-27 21:07까지 라이브가 아니면 회의 안건으로 올린다. showlim은 9번 결과를 따른다.

## 겹침 점검 결과
- **채널당 하루 1건: 위반 0.** 같은 날 두 건인 12-20(Threads·Reddit), 12-21(Bluesky·itch), 12-23(Threads·Reddit)은 채널이 다르다.
- **Threads 주 3건: 위반 0.** 12-14~20 주 2건(2·5), 12-21~27 주 1건(10), 12-28~01-03 주 1건(14). 샌드랩 12-28 주 SNS 초안은 14번을 세어 Threads 2건 이하로 잡는다.
- **14일 같은 경로: 위반 0.** 원장의 마지막 게시는 허브 Threads `/garden-turf`(12-03), 허브 Bluesky `/garden-turf`(12-04), 샌드 Bluesky `/daily`(11-17)다. Reddit 게시 링크는 `/fence-garden`(허브)과 `/play`(샌드)뿐이다. 11·12(·15)의 댓글·본문 링크는 같은 learn 글을 가리키지만, 서브가 다르고 하루 한 서브라서 스크립트 규칙 밖이다.
- **같은 날 오너 직접 게시 1건 이하: 위반 0.** 단, 5·10은 A로 올릴 때만이다(같은 날 6·11이 직접 게시).
- 참고: 허브 COMMUNITY 5장 '같은 채널 이틀 연속 0'에 걸리는 것은 Reddit 12·13(12-26·27)뿐이다. 오너가 이미 정한 샌드랩 일정이고 서브가 달라 그대로 둔다.

## 날짜를 옮긴 것
- 허브 Sunflower Drop Threads: 12-14 21:00 (a) → **12-23(수) 12:30 (b-KO)**. 12-14~20 주에 남은 칸은 12-19뿐인데, 그러면 Threads가 사흘 연속(18·19·20)이 되고 4번 Bluesky와 같은 날이 된다. 12-21은 7번과 같은 날이라 허브가 하루 2채널이 된다. 12-22는 HN 날이다.
- 허브 꽃담 Threads(#474): 12-13 → **12-28(월) 12:30**, 새 전문. 12-21 이후이고 #372 뒤다. 10번과 72시간 넘게 떨어져 있고, 허브 12-26 주간 판정도 피했다.
- 샌드랩 12-15 Bluesky·12-16 Threads·12-17 Bluesky는 뺐다(못 올렸고 되살리지 않음).
- 나머지는 원래 날짜 그대로다(7번 Bluesky 12-21 08:00 포함).
- 목록 밖: 허브 #474 Bluesky(허브 Bluesky는 주 1건이고 12-21 주는 7번이 쓴다), 허브 itch·CrazyGames(포털 빌드 카드 뒤, 미정).

## 확인 (12-17 08시대 KST, curl GET만, `?ref=qa`)
- 200: `quickminigames.site/fence-garden`, `/fence-garden?daily=1`, `/sunflower-drop`, 홈. `sandlab.app/materials/lava`, `/daily`, `/`, `/play`, `/learn/margolus-falling-sand`.
- 글자 수(본문 + 2 + URL, 스크립트 `withUrl`과 같은 셈): 2번 201/500, 5번 195/500, 4번 263/300, 7번 291/300, 10번 226/500, 14번 245/500.
- 태그 `^[a-z0-9-]{1,20}$`: 6개 SNS 태그와 `reddit-fence-daily`·`hn-fence`·`itch`·`hn`·`reddit` 모두 맞다. 새 태그 `threads-fence-daily`·`threads-sunflower`·`bluesky-sunflower`는 허브 main에서 git grep 0이다.
- 금지어 grep 0(새로 쓰거나 고친 4건 + 7·4번): 원작·방송 이름과 원작 연상어(허브 VOICE 4장·#665 금지 목록), `방송`, 경쟁작 이름, 샌드 facts.md '쓰면 안 되는 표현' 3개, 과장어·느낌표. 검사 단어 목록은 원작명이 들어 있어 이 문서에 옮기지 않는다.
- VOICE 4장(Threads 2·5·10·14): 문장 끝 `요.`·`요?`·`니다` 0, 이모지 1개, `~` 1개 이하, 괄호 0, 마지막 줄 해시태그 1개. 끝 문장 구조는 2→5→10→14 순서로 서로 다르다.

## 승인 문장 (오너가 이 팀 채팅에 한 줄)
```
게시 목록 1~16 승인(단 15 제외, 6은 #372 미머지면 B안)
```
- 바꿔 칠 때: 샌드랩 Threads를 존댓말 원문으로 → `…(단 15 제외, 6은 #372 미머지면 B안, 2·5는 원문)`. 특정 번호를 빼려면 `단 15·N 제외`.
