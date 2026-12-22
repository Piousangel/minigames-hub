# Code Breaker / Mastermind (`mastermind`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`d9f74c64d9cfef43ac4e4e1df5bfff592e9f034c`** (`d9f74c6`, 측정 시점 `origin/main` head)
> 캡처 경로: `docs/team/quality/captures/mastermind/mastermind-d9f74c6-before-{360,390,1440}-*.png` (12장) · 계측 로그 `docs/team/quality/captures/mastermind/mastermind-d9f74c6-before-log.json` (전부 `?ref=qa`, `/api/**`·`/s/**` 차단)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-21.md` ~ `2026-12-23.md`)**: `mastermind`는 `12-21` **70위(`0명/0건`)**, `12-22` **34위(`1명/1건`)**, `12-23` **33위(`1명/1건`)**를 기록했으며(`12-20`도 70위 `0명/0건`), 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 3일 지표(`2026-12-21` ~ `2026-12-23`) 모두 상위 10 표 미등재(14일 누적 `1명/1건`).
- **기준값 판정**: `view 1`, `n = 1 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측 확인 (정상)**: `src/components/games/GameMastermind.tsx:17, 167-174`에서 게임 종료(`next.status !== 'playing'`) 시 `recordResult(storageKey.replace(/^best:/, ''), { won: next.status === 'won', bucket: next.guesses.length })`(`:170-173`)를 호출해 `stats:mastermind` (`{"plays":1,"wins":1,"dist":{"6":1}}` / 패배 시 `{"plays":1,"wins":0,"dist":{"10":1}}`) 및 `/api/hit` `'win'`/`'lose'` 비콘을 정상 송신한다(`src/lib/games/gameMeta.ts:87` 비-endless 규약 적합, `src/lib/gameStats.ts:72-84`). 승리 시 `best:mastermind` (`{"wins":1}`) 영구 저장 및 `src/lib/auth/mergeRules.ts:60` (`mastermind: 'fieldsMax'`)·`src/lib/leaderboard.ts:108` (`mastermind: 'wins'`) 연동이 자연 플레이 3판 전 판에서 실측 확인됨.

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성 프로브 요약 (`d9f74c6`, 프로덕션 `out/`)

- **자연 플레이 3판** (`Math.random`·`Date.now`·정상 모션 그대로, `/mastermind?ref=qa`, `/api/**`·`/s/**` 차단):

| 판 ID | 뷰포트·입력 | 첫 준비(ms) | 실측 시나리오 | `best:mastermind` / `stats:mastermind` | `/api/hit` 이벤트 | 비-API 콘솔/페이지 오류 | 특수 검증 |
|---|---|---:|---|---|---|---|---|
| `nat-390-g1-touch-win-reload-win2` | `390×844` 터치 | 351 | 자연 추리 6수 완주(`Code cracked!`) → 새로고침 복원(`Wins 1`, 빈 보드 `Left 10`) → 2판째 5수 완주 | `{"wins":1}` (`dist:{"6":1}`) → 리로드 복원 → `{"wins":2}` / `{"plays":2,"wins":2,"dist":{"5":1,"6":1}}` | `pageview, view, next_seen, win, next_show, dwell×2, pageview, view, next_seen, win, next_show` | 0 / 0 | `best:mastermind` (`{wins}`) 누적·리로드 복원 및 `stats:mastermind` 추측 횟수 분포 저장·`'win'` 비콘 정상 |
| `nat-390-g2-touch-ux8-mute-lose-reload` | `390×844` 터치 | 369 | 3회 추측 진행 중 헤더 `New Game` 1탭 · Mute 토글 · 10회 오답 패배(`Out of guesses`, 정답 4페그 공개) · 리로드 복원 | `null` (패배 시 `best:mastermind` 미증가) / `{"plays":1,"wins":0,"dist":{"10":1}}` | `pageview, view, next_seen, lose, next_show, dwell×2, pageview, view, next_seen` | 0 / 0 | **UX #8 실패**(3회 진행 중 헤더 `New Game` 1탭이 확인 없이 `rows 3→0`·`Left 7→10` 즉시 초기화), Mute `"1"→"0"` 정상, 패배 모달 `mastermind-reveal` 4페그 노출 및 `'lose'` 비콘 정상 |
| `nat-1440-g3-desktop-win-reload` | `1440×900` 마우스 | 354 | 자연 추리 4수 완주 → 새로고침 복원(`Wins 1`, `Left 10`) | `{"wins":1}` / `{"plays":1,"wins":1,"dist":{"4":1}}` | `pageview, view, next_seen, win, next_show, dwell×2, pageview, view, next_seen` | 0 / 0 | 데스크톱 완주·저장·리로드 복원 정상 |

- **조작·접근성·모션·오디오·색각 심층 프로브 (`d9f74c6`)**:
  - **색각 이상자(Colorblind) 이중 단서 감사 — 치명 실패**: `ColorPeg`(`GameMastermind.tsx:43-77`) 6개 전부 `visibleText: ""`, `childElementCount: 0`, `hasSvg: false`, 순수 `radial-gradient` 원형(`allPureColorRadialCircles: true`)으로 시각적 번호·문자·도형·패턴이 **0개**다(스크린리더 전용 `aria-label`만 존재). Machado 2009 색각 시뮬레이션 기준:
    - **제1색맹(Protanopia)**: **`Magenta vs Violet` 거리 `4.0` (휘도비 `1.01`)**, `Lime vs Amber` `60.0` (`1.25`) — 거리 `<80` 2쌍, 휘도비 `<1.3` 6쌍.
    - **제2색맹(Deuteranopia)**: **`Lime vs Amber` 거리 `36.4` (휘도비 `1.02`)**, `Magenta vs Violet` `54.7` (`1.19`), `Cyan vs Magenta` `55.2` (`1.18`) — 거리 `<80` 3쌍, 휘도비 `<1.3` 8쌍.
    - **제3색맹(Tritanopia)**: **`Magenta vs Amber` 거리 `77.5` (`1.33`)**, `Magenta vs Rose` `121.1` (`1.23`) — 거리 `<80` 1쌍, 휘도비 `<1.3` 6쌍.
    - 페그 상대휘도(대 `#2e2342`): `Cyan #22d3ee` (`0.531`, `8.10:1`), `Magenta #e879f9` (`0.377`, `5.95:1`), `Lime #a3e635` (`0.646`, `9.70:1`), `Amber #fbbf24` (`0.579`, `8.76:1`), `Rose #fb7185` (`0.340`, `5.44:1`), `Violet #a78bfa` (`0.336`, `5.38:1`).
  - **키보드·포커스·ARIA·카피 프로브 (`1440×900`)**:
    - **WCAG 2.4.7 포커스 표시 완전 파괴**: `ColorPeg` 버튼(`:66-73`)이 `focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neon-cyan`을 선언했으나 인라인 `style={{ boxShadow: ... }}`(`:61, 72`)가 Tailwind `box-shadow` 기반 링을 덮어써 `Tab` 포커스 시 `outlineStyle: "none"` + `boxShadow` 무변화(가시 포커스 링 **0**).
    - **전역 키보드 단축키 부재**: `1-6`·`Arrow*`·`Enter`·`Backspace` 모두 `draftBeforeKeys: 0 → draftAfterKeys: 0`, `historyAfterKeys: 0`(`hasGlobalKeydownShortcuts: false`). 수정자(`Ctrl+1`, `Alt+ArrowRight`)·`isComposing`·`repeat` 가로채기 없음.
    - **드래프트 삭제 시 좌측 당김(shift)**: 앞쪽 페그 클릭 삭제 시 `cur.filter((_, i) => i !== index)`(`:144`)로 뒤 슬롯이 좌측으로 밀려 특정 슬롯 교체 불가; `Clear`/`Undo` 버튼 및 난이도 선택기 전무(`hasClearOrUndoButton: false`, `hasDifficultySelector: false`).
    - **ARIA 결함**: `mastermind-board`에 `role`/`aria-label` 부재, `<ol data-testid="mastermind-history">`가 `list-style-type: none`이라 행 번호(`1..10`) 미표시, `EmptySlot` 2~4개가 `role` 없이 `aria-label="Empty slot"`만 부착(`emptySlotsMissingRole: 2`), 게임 결과/피드백 전용 `aria-live` 부재, **종료 모달 뒤 팔레트 6개 버튼 `disabled: 0`·`tabbable: 6` 방치**.
    - **카피 감사**: `main` 내 `Click` `0건`·`Space` `0건`으로 모바일 데스크톱 조작 오표기는 없으나, 상단 `GOAL`/본문 영국식 `colour`(29회) vs 보드 하단 힌트 미국식 `color`(2회, `"Pick 4 pegs, then Guess. ● right color & spot, ○ right color, wrong spot."`) 철자 혼용 및 `GOAL` 끝 `· ☝️` 잔존.
  - **`prefers-reduced-motion: reduce` 프로브 (`390×844` 터치)**: `boardAnimName: "none"`, `draftAnim: { hasMmPopClass: false, computedAnimName: "none" }`, `fbAnim: { hasMmRevealClass: false, computedAnimName: "none" }`, 완주 시 `canvasCount: 1, confettiDrawnPixels: 0, stuckAnimFloatCount: 0` (모션 억제 정상).
  - **`AudioContext` 누수 프로브 (`1440×900`)**: 플레이 중 `created: 1, closed: 0` → `Next:` SPA 이동 언마운트 후 `created: 1, closed: 1, leaked: 0` (누수 0 정상).

- **결정적 장면 캡처 12장** (`-det`, 각 장면 독립 브라우저 컨텍스트, 고정 `mulberry32(20261222)` · `Date=2026-12-22T12:00:00Z`, `scrollY = 0`, 결정론 정답 `[5, 5, 4, 4]` = Violet·Violet·Rose·Rose):

| 블라인드 | 파일 접미사 | 폭 (PNG 해상도) | 보드 카드(`y` · 폴드 초과) | 헤더 · 보드 · 모달 · `CLS` | 장면 설명 |
|---|---|---|---|---|---|
| `01.png` | `360-1first` | `360×740` (`720×1480`) | `360×284` (`206.5..490.5`, `0px`) | 헤더 `328×44` (1행) · 보드 `328×144` · `CLS 0` | 소형 모바일 첫 화면 (`Wins 0 · Left 10`, 크림 정원 속 남보라 네온 판 `14.06:1`, 6색 무표식 페그 `36×36`, `Guess 74×36`, 중복 색 허용 미고지) |
| `02.png` | `360-2midplay-det` | `360×780` (`720×1560`) | `360×484` (`206.5..690.5`, `0px`) | 헤더 `328×44` (1행) · 보드 `328×344` · `CLS 0` | 소형 모바일 중반 (4회 추측 + 3개 드래프트 페그, 행 번호 전무, 보드 세로 누적 확장 `144→344px`, Undo/Clear 부재) |
| `03.png` | `390-1first` | `390×844` (`780×1688`) | `390×284` (`206.5..490.5`, `0px`) | 헤더 `358×44` (1행) · 보드 `358×144` · `CLS 0` | 모바일 390 첫 화면 (`Wins 0 · Left 10`, OS 3D `🔊`, `GOAL` `four-colour` + `· ☝️` vs 힌트 `color` 불일치, 보드 범례 `●` 보라색 vs 실제 흰색 점 불일치) |
| `04.png` | `390-2draft-det` | `390×844` (`780×1688`) | `390×284` (`206.5..490.5`, `0px`) | 헤더 `358×44` (1행) · 보드 `358×144` · `CLS 0` | 모바일 390 4페그 입력 완료 (`Guess` 활성, `32×32` 드래프트 페그 4개 + `36×36` 팔레트 6개 = `ux-audit` 소형 타깃 10건, 색각 이중 단서 0) |
| `05.png` | `390-3midfeedback-det` | `390×844` (`780×1688`) | `390×536` (`206.5..742.5`, `0px`) | 헤더 `358×44` (1행) · 보드 `358×396` · `CLS 0` | 모바일 390 중반 5회 피드백 + 2페그 드래프트 (행 번호 없음, 빈 피드백 점 `1.37:1` 저시인성, Lime/Amber·Magenta/Violet 색각 혼동) |
| `06.png` | `390-4lastguess-det` | `390×844` (`780×1688`) | `390×744` (`206.5..950.5`, **`+106.5px`**) | 헤더 `358×44` (1행) · 보드 `358×604` (초과 **`+38.5px`**) · 팔레트 초과 **`+25.5px`** | 모바일 390 9회 추측(`Left 1`, 최종 기회) — 무제한 세로 확장으로 **하단 팔레트 반잘림(`+25.5px`)**, 10턴 진행도/긴장 피드백 전무 |
| `07.png` | `390-5win-det` | `390×844` (`780×1688`) | `390×458` (`206.5..664.5`, `0px`) | 보드 `358×226` · 카드 `358×294` · `New Game` `104.5×36` | 모바일 390 `Code cracked!` 승리 모달 (3회 해결, 정답 코드 미표시·헤더/모달 `New Game` 충돌·`36px` CTA·`more?` 고아 줄바꿈·콘페티 카드 밖 산란) |
| `08.png` | `390-6lose-det` | `390×844` (`780×1688`) | `390×730` (`206.5..936.5`, **`+92.5px`**) | 보드 `358×590` (초과 **`+24.5px`**) · 카드 `358×334` · `Try again` `94.1×36` | 모바일 390 `Out of guesses` 패배 모달 (10회 종료, 정답 4페그 색상 단독 표시·배경 이력 블러로 복기 차단·`36px` CTA·폴드 하단 이탈) |
| `09.png` | `390-7reduced-det` | `390×844` (`780×1688`) | `390×458` (`206.5..664.5`, `0px`) | 보드 `358×174` · 카드 `358×294` · `New Game` `104.5×36` | 모바일 390 `prefers-reduced-motion: reduce` 승리 모달 + 음소거(`🔇`) (콘페티 `0px` 억제 정상, 동일 네온 카드·`36px` CTA) |
| `10.png` | `1440-1first` | `1440×900` (`1440×900`) | `768×284` (`201.4..485.4`, `0px`) | 헤더 `384×44` (1행) · 보드 `384×144` · `CLS 0.017` | 데스크톱 첫 화면 (크림 정원 속 `768px` 남보라 박스 안 협소한 `384×144px` 보드·좌우 50%+ 암흑 공백) |
| `11.png` | `1440-2play-focus-det` | `1440×900` (`1440×900`) | `768×536` (`201.4..737.4`, `0px`) | 헤더 `384×44` (1행) · 보드 `384×396` · `CLS 0.017` | 데스크톱 중반 (5회 추측 + 3페그 드래프트 + `Tab` 포커스 상태 — 인라인 `boxShadow`가 링을 덮어 **포커스 링 0px** 실증) |
| `12.png` | `1440-3win-det` | `1440×900` (`1440×900`) | `768×418` (`201.4..619.4`, `0px`) | 보드 `384×278` · 카드 `376.2×274` · `New Game` `104.5×36` | 데스크톱 `Code cracked!` 승리 모달 (4회 해결, 이중 `New Game` 충돌·정답 코드 미표시·`36px` CTA·난이도/통계/공유 부재) |

- **핵심 코드 결함 원인 (`src/components/games/GameMastermind.tsx` · `src/lib/games/mastermind/engine.ts`)**:
  1. **[치명] 색각 이상(Colorblind) 이중 부호화 0% + WCAG 2.1 비텍스트 15쌍·텍스트 1종 실패 (`GameMastermind.tsx:20-29, 43-87, 222-289, 330-357`)**: `ColorPeg`가 시각적 문양·번호·패턴 없이 6색 `radial-gradient` 원형만 그려 제1색맹(`Magenta/Violet` 거리 `4.0`)·제2색맹(`Lime/Amber` `36.4`, `Magenta/Violet` `54.7`, `Cyan/Magenta` `55.2`)에서 코드 추리가 불가능하다. `GARDEN_PAPER_BOARD` 미편입(`gardenRollout.ts:70, 200-232`)으로 크림 정원(`#fffaf0`)과 남보라 판(`#2e2342`)이 `14.06:1`로 단절되며, 비활성 `Guess` 텍스트(`2.00:1`) 및 보드/칩/빈 슬롯/이력 행/빈 피드백 점/모달 테두리 등 15쌍이 `<3.0:1` FAIL이다.
  2. **[치명] 턴 누적 무제한 세로 확장 → 후반 턴 팔레트 반잘림 + 조기 승리 모달 `+174px` 팽창 (`GameMastermind.tsx:189, 208, 225-290, 292-323`)**: `<ol>`이 제출된 행만 동적 추가하므로 보드 높이가 `144px`(0턴) → `604px`(9턴)으로 매 턴 늘어나며, 9턴(`Left 1`)에 `360×740`(`+210.5px`, 팔레트 `+129.5px`)·`360×780`(`+170.5px`, 팔레트 `+89.5px`)·`390×844`(`+106.5px`, 팔레트 `+25.5px`)·`1440×900`(`+45.4px`)에서 폴드를 초과한다. 반대로 1수 조기 승리 시 `GameOverlay`(`keepSeat` 미설정)가 짧은 보드 자리를 **`+174px` (모바일 `144→318`) / `+154px` (데스크톱 `144→298`)** 강제 팽창시킨다.
  3. **[치명] `ux-audit` 소형 터치 타깃 6~10건 + `focus-visible` 링 파괴 + 키보드/ARIA/UX #8 전면 결함 (`GameMastermind.tsx:61, 71-72, 80-87, 104-107, 139-147, 204, 255, 270, 283, 301, 320`)**: 팔레트 페그 `h-9 w-9`(`36×36px`, 6건)·드래프트 제거 페그 `h-8 w-8`(`32×32px`, 4건)·`Guess` (`74×36px`)·모달 `New Game`/`Try again` (`104.5×36` / `94.1×36`)이 모두 `<44px`다. `ColorPeg` 인라인 `style.boxShadow`가 `focus-visible:ring-2`를 덮어쓰고 `focus-visible:outline-none`이 기본 외곽선을 제거해 키보드 포커스가 완전히 보이지 않으며, 전역 키보드 단축키·`Clear`/`Undo`·활성 슬롯 선택·ARIA `aria-live`/행 번호·종료 모달 뒤 팔레트 비활성화(`tabbable: 6`)·UX #8 확인(`New Game` 1탭 즉시 초기화)이 모두 부재하다.
  4. **[치명] 난이도·모드·통계·공유 부재 + 승/패 복기·보상 빈약 + 중복 CTA (`GameMastermind.tsx:6, 199-209, 292-323`, `engine.ts:11-13`)**: `CODE_LENGTH=4, NUM_COLORS=6, MAX_GUESSES=10` 단일 모드만 제공해 난이도 곡선이 **0/3**이다. 승리 모달이 정답 코드를 보여주지 않고 `Solved in N guesses` 1줄과 헤더 중복 `New Game`(`36px`)만 띄우며, 패배 모달은 블러 배경으로 본인의 10턴 추리 이력 복기를 차단한다. `GameMastermind.tsx:6`에 `MAX_GUESSES` 미사용 ESLint 경고가 잔존한다.
  5. **[치명] 카피·온보딩 결함(중복 허용 미고지 · `colour`/`color` 혼용 · 범례/보드 핀 색 불일치 · OS 3D `🔊` · 데스크톱 50%+ 공백) (`GameMastermind.tsx:177, 208`, `objectives.ts:24`, `GameShell.tsx:95-107`)**: 게임 화면 어디에도 "색상 중복 허용(repeats allowed)" 규칙이 보이지 않고, `GOAL`은 영국식 `four-colour`+`· ☝️`인데 힌트는 미국식 `color`이며 보라색 `●` 문자가 실제 보드의 밝은 흰색(`bg-white`) 정확 핀과 어긋난다. `max-w-[24rem]`(`384px`) 고정 폭 때문에 `1440px` 데스크톱에서 `768px` 남보라 박스의 절반 이상이 빈 여백으로 남는다.

- **레이아웃·터치·대비·UX 실측 (`d9f74c6`)**:
  - **가로 넘침·HUD·CLS·폴드 클리핑 (`scrollY = 0`)**:
    - 전 뷰포트 `overflowX = 0`, `hudRows = 1` (`44px`); `captures` 12건의 `truncatedVisible`은 모두 보드 외부 1px 숨김 텍스트 `[{"text":"Mystery game","sw":78,"cw":1}]`만 기록됨(`layouts`에는 해당 키 없음, 게임 보드 내 가시 말줄임 0건).
    - `CLS`: 모바일(`360`/`390`) `0`, 데스크톱(`1440×900`) `0.017 ~ 0.0242`.
    - 9회 추측(`Left 1`) 폴드 초과: `360×740` 보드 카드 **`+210.5px`** (보드 `+142.5px`, 팔레트 **`+129.5px`**), `360×780` **`+170.5px`** (보드 `+102.5px`, 팔레트 **`+89.5px`**), `390×844` **`+106.5px`** (보드 `+38.5px`, 팔레트 **`+25.5px`**), `1440×900` **`+45.4px`** (보드 `0px`).
    - 10회 패배(`lose10`) 폴드 초과: `360×740` **`+196.5px`** (팔레트 `+115.5px`), `360×780` **`+156.5px`** (팔레트 `+75.5px`), `390×844` **`+92.5px`** (팔레트 `+11.5px`), `1440×900` **`+31.4px`**.
    - 모달 자리 팽창(`modalStretchByViewport`): 1회 조기 승리 시 **`seatStretchPx = +174px`** (`144→318`, `gardenHeight 284→458`, `360×740`/`360×780`/`390×844`) 및 **`+154px`** (`144→298`, `gardenHeight 284→438`, `1440×900`); 10회 패배 시 작업행 숨김으로 `-14px` (`604→590`).
  - **터치 타깃 `< 44px` 및 `scripts/ux-audit.mjs` (`390×844` 터치)**:
    - 공식 `scripts/ux-audit.mjs` (초기 화면): `small: 6건` (팔레트 `Add Cyan/Magenta/Lime/Amber/Rose/Violet peg` 전부 **`36×36px`**), `zoomInputs: []`, `meta: "width=device-width, initial-scale=1"`, `overflowX: 0`, `noSelectCallout: 0`, `touchNone: []`, `noFeedback: []`.
    - 드래프트 4페그 입력 상태: `small: 10건` (드래프트 제거 페그 4개 `32×32`[팝 애니 중 `33~35px`: `34/35/35/33`] + 팔레트 6개 `36×36`).
    - 추가 실측 `<44px`: `Guess` 버튼 **`74×36px`**, 승리 모달 `New Game` **`104.5×36px`**, 패배 모달 `Try again` **`94.1×36px`**.
  - **대비 실측 (WCAG 2.1, `390×844`, `[data-garden-board]` `#2e2342` 기준) — 텍스트 1종 + 비텍스트 15쌍 실패**:
    - 판 vs 바깥 크림 종이 `#fffaf0`: **`14.06:1`** (정원 세계관 단절).
    - **텍스트 실패 (1종, `< 4.5:1`)**: ① `guess-btn-disabled` (`#4c4359` on `#7c6d9b`, `14px w=600`, 비활성 opacity 적용) = **`2.00:1` FAIL** *(통과: `stat-wins/left-label`·`hint-text` `8.39~8.43:1`, `stat-wins/left-value` `7.98:1`, `header-new-game`·`guess-btn-enabled`·`overlay-cta` `9.54:1`, `overlay-title` 승리 `8.72:1` / 패배 `7.48:1`, `overlay-body` `8.43:1`, `overlay-goal-hint` `10.76:1`, `overlay-next-link` `10.06:1`)*.
    - **비텍스트 실패 (15쌍, `< 3.0:1`)**: ① `stat-wins-bg-vs-garden-board` `#2e2342`/`#2e2342` = **`1.00:1`**, ② `stat-wins-border-vs-garden-board` `#514567`/`#2e2342` = **`1.67:1`**, ③ `stat-left-bg-vs-garden-board` **`1.00:1`**, ④ `stat-left-border-vs-garden-board` **`1.67:1`**, ⑤ `mute-btn-bg-vs-garden-board` **`1.00:1`**, ⑥ `mute-btn-border-vs-garden-board` **`1.67:1`**, ⑦ `board-bg-vs-garden-board` `#2f2343`/`#2e2342` = **`1.00:1`**, ⑧ `board-border-vs-garden-board` **`1.67:1`**, ⑨ `working-row-border-vs-board` `#4e445f`/`#2f2343` = **`1.61:1`**, ⑩ `empty-slot-bg-vs-board` `#3a2e4d`/`#2f2343` = **`1.16:1`**, ⑪ `empty-slot-border-vs-board` `#594f69`/`#2f2343` = **`1.90:1`**, ⑫ `history-row-bg-vs-board` `#2a2046`/`#2f2343` = **`1.04:1`**, ⑬ `feedback-empty-dot-border-vs-row` `#403759`/`#2a2046` = **`1.37:1`**, ⑭ `overlay-card-bg-vs-board` `#2a214f`/`#2f2343` = **`1.01:1`**, ⑮ `overlay-card-border-vs-board` 승리 `#556c5f`/`#2f2343` = **`2.56:1`** · 패배 `#82555d`/`#2f2343` = **`2.36:1`** *(통과: `guess-btn-disabled-bg` `3.13:1`, `guess-btn-enabled-bg` `7.94:1`, `feedback-exact-dot` `15.07:1`, `feedback-color-only-ring` `8.06:1`)*.

- **코드 핵심 줄 번호 (`nl -ba`, `d9f74c6` / 리베이스 후 `origin/main` 교차 검증) 및 카피 대조**:
  - 저장·병합·리더보드: `GameRenderer.tsx:194-195` (`storageKey="best:mastermind"`), `GameMastermind.tsx:31-40` (`:33` `localStorage.getItem`), `:114-124` (`:118` `localStorage.setItem`), `mergeRules.ts:60` (`mastermind: 'fieldsMax'`), `leaderboard.ts:108` (`mastermind: 'wins'`).
  - 계측: `GameMastermind.tsx:17, 167-174` (`:170-173` `recordResult(storageKey.replace(/^best:/, ''), { won: next.status === 'won', bucket: next.guesses.length })`), `gameMeta.ts:87`, `gameStats.ts:72-84`.
  - 규칙·엔진·UI 결함 지점: `engine.ts:11-13` (`CODE_LENGTH=4`, `NUM_COLORS=6`, `MAX_GUESSES=10`), `:41-48` (`isValidGuess`), `:50-53` (`randomCode`), `:64-84` (`score` 비이중계산), `:86-88` (`newGame`), `:96-108` (`submitGuess`), `:110-113` (`guessesRemaining`); `GameMastermind.tsx:6` (`MAX_GUESSES` 미사용 ESLint 경고), `:22-29` (`COLORS` 6색), `:43-77` (`ColorPeg` 색각 이중 부호화 0·`:61, 71-72` 인라인 `boxShadow`가 `focus-visible:ring-2` 파괴), `:80-87` (`EmptySlot` `role` 누락), `:104-107` (`restart` UX #8 1탭 무확인 초기화), `:126-147` (`addPeg`/`removePeg`, `:144` `cur.filter` 좌측 당김), `:149-175` (`handleSubmit`), `:177` (미국식 `color` 힌트), `:179-192` (로딩 상태 `h-80 max-w-[22rem]` vs 실제 초기 `144px max-w-[24rem]` 높이 불일치), `:199-209` (`GameShell` `compactHeader`/`newGameVariant` 미사용·`:208` `max-w-[24rem]`), `:225-244` (행 번호 없는 동적 `<ol>`), `:247-275` (`h-8 w-8` 드래프트 페그·`74×36` `Guess`), `:278-289` (`h-9 w-9` 팔레트 페그·종료 후 비활성화 누락), `:292-323` (`GameOverlay` `tone="neon"`·`keepSeat` 미사용·`36px` CTA·승리 정답 미표시), `:330-357` (`FeedbackPegs` `border-white/10` 빈 점 `1.37:1`); `GameShell.tsx:55-60, 95-107, 137-214`, `GameOverlay.tsx:31-73, 155-232`, `gardenRollout.ts:70, 200-232`, `loadingBox.ts:45`.
  - **카피 ↔ 코드 대조 (규칙 모순 0건, 철자 혼용 1건)**: `registry.ts:776-802`, `gameIntros.ts:59-60`, `objectives.ts:24`, `collections.ts:176, 194, 212` 모두 4페그·6색·중복 허용·10회 추측·정확(`●`) 및 색만 일치(`○`) 비이중계산·패배 시 정답 공개와 일치한다(단 UI 힌트 `:177`만 미국식 `color`, 나머지 문서는 영국식 `colour`).
- **자동 게이트 현황 (`d9f74c6`)**:
  - `vitest`: `mastermind/engine.test.ts` (20), `gameStats.consistency.test.ts` (110), `metrics-unscored-rank.test.mjs` (18), `GameShell.test.tsx` (11), `strategyClaims.test.ts` (32), `trademarkNames.test.ts` (6), `gardenRollout.test.ts` (5), `mergeRules.test.ts` (8) → **210/210 통과** *(단 `GameMastermind.test.tsx` 부재)*.
  - `node scripts/checks/consistency.mjs`: `게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`.
  - `e2e/smoke.spec.ts:644-646` (`mastermind`: 보드 표시만 검증), `e2e/garden-frame.spec.ts` `[c] mastermind`: 초기 글자 대비·광고 150px만 검사하므로 색각 이중 단서 0·포커스 링 파괴·`ux-audit` 6~10건 `<44px`·WCAG 비텍스트 15쌍/비활성 텍스트 1종·9턴 팔레트 반잘림·조기 승리 `+174px` 팽창·UX #8 1탭 초기화·키보드/ARIA/난이도 공백은 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`mm-blind-1-1222`, `mm-blind-2-1222`, `mm-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들 `mm-blind-1222`, PNG `IHDR/IDAT/IEND`만 유지·`mtime 2026-12-22T00:00:00.000Z` 통일)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫 10초 | 조작감 | 손맛 | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `mm-blind-1-1222` | **3.8** | 출시 불가 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 7 |
| `mm-blind-2-1222` | **3.2** | 출시 불가 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 7 |
| `mm-blind-3-1222` | **3.4** | 출시 불가 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 7 |
| **집계** | **평균 3.47** · **편차 0.6 ≤ 2.0 (3/3 전원 출시 불가 · 완전 만장일치)** | **출시 불가** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 만장일치 0** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 완전 일치 7** |

- **3인 공통 핵심 결함 TOP 5**:
  1. **[치명] 모바일(`360`/`390`) 턴 누적 무제한 세로 확장 → 9~10턴 하단 팔레트 반잘림·매 턴 레이아웃 이동·조기 승리/패배 모달 왜곡**: 보드가 0턴 `144px`에서 9턴 `604px`로 늘어나 `390×844`에서 하단 팔레트가 잘리고(`+25.5px`, `360×740` `+129.5px`), 조기 승리 시 오버레이가 보드 자리를 `+174px` 강제 팽창시키며 패배 모달도 폴드 밖으로 흘러내림(`02`/`05`/`06`/`07`/`08.png`, `GameMastermind.tsx:225-323`).
  2. **[치명] 색각 이상(Colorblind) 접근성 전무 · 네온 글로우 변별 저하 · 행 번호/피드백 핀 저시인성 · 범례/보드 핀 색 불일치**: 색상 추리 게임임에도 6색 페그에 번호·문양·패턴이 0개이고(Protanopia `Magenta/Violet` 거리 `4.0`, Deuteranopia `Lime/Amber` `36.4`), 1~10 행 번호가 없으며, 2×2 빈 피드백 점이 `1.37:1`로 흐리고 하단 보라색 `●` 범례가 실제 보드의 밝은 흰색 정확 핀과 어긋남(`01~12.png`, `GameMastermind.tsx:22-77, 177, 330-357`).
  3. **[치명] `Undo`/`Clear`·활성 슬롯 선택·중복 색 허용 규칙 고지 부재 + `New Game` 위계 혼선/UX #8 1탭 초기화**: 페그 삭제 시 좌측 당김만 가능하고 `Clear`/`Undo`·활성 슬롯 포커스·중복 색 허용 고지가 없으며, 헤더 `New Game` 1탭이 진행 중인 추리 판을 확인 없이 즉시 날려 버림(`01~06`/`11.png`, `GameMastermind.tsx:104-107, 139-147, 204`).
  4. **[치명] 포털 세계관 단절(`14.06:1`) · OS 3D 이모지(`🔊`/`🔇`) · 데스크톱 50%+ 암흑 공백 · 철자/구두점 불일치**: 크림 정원 포털 속 남보라 네온 박스가 충돌하고, `1440px`에서 `384px` 좁은 보드 양옆이 거대한 빈 공간으로 남으며, `four-colour`+`· ☝️`와 `color`가 혼재함(`01~12.png`, `gardenRollout.ts:70, 200-232`).
  5. **[치명] 승/패 종료 경험 빈약(승리 시 정답 코드 숨김·패배 시 이력 복기 차단) · 난이도/모드/통계/공유 전무**: 단일 모드(4페그·6색·10턴)뿐이라 난이도 곡선이 **3/3 만장일치 `0/3`**이고, 승리 시 정답 코드와 추측 요약/공유 카드가 없으며 패배 시 블러 오버레이가 이력 복기를 막고 헤더와 모달에 `New Game`(`36px`)이 중복 충돌함(`07`/`08`/`09`/`12.png`, `GameMastermind.tsx:292-323`).
  - **[코드·실측 추가 확정 치명 결함]**: `ColorPeg` 인라인 `boxShadow`가 `focus-visible:ring-2`를 덮어써 키보드 포커스 링 **0px**(WCAG 2.4.7 실패), `ux-audit` 초기 `6건`/드래프트 `10건` `<44px` + `Guess`/`New Game`/`Try again` `36px`, WCAG 텍스트 1종(`2.00:1`) + 비텍스트 15쌍(`1.00~2.56:1`) 실패, 전역 키보드 단축키·ARIA `aria-live`·`EmptySlot` `role` 부재, 모달 뒤 팔레트 6버튼 `tabbable` 방치, `GameMastermind.tsx:6` `MAX_GUESSES` 미사용 ESLint 경고.

---

## 4. 장부 8항목 기준 채점 — 총합 `7 / 24`

> ※ 장부 8항목 `[1, 1, 1, 1, 0, 1, 1, 1]` = 총합 **`7 / 24`**는 3인 블라인드 각 축 및 개별 합계(`7·7·7`) **3/3 완전 만장일치**와 100% 일치한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`d9f74c6`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `351~369ms`·4칸 슬롯+6색 팔레트는 즉시 인지되나, **중복 색 허용 규칙 미고지**, `GOAL` 영국식 `four-colour`+`· ☝️` vs 힌트 미국식 `color` 혼용, 보라색 `●` 범례와 실제 흰색 정확 핀 불일치, 빈 10턴 슬롯 구조 부재(144px 납작한 상자)가 첫인상을 깎음 (블라인드 3/3 전원 `1`). |
| 2. 조작감 | **1** | 페그 탭 입력·제거·제출 기본 루프는 동작. 치명 감점: **`ux-audit` 소형 타깃 6건(초기)/10건(드래프트)**(`36×36` 팔레트·`32×32` 드래프트, `Guess 74×36`, 모달 CTA `36px`), **`focus-visible` 링 0px 파괴**(인라인 `boxShadow` 충돌), **UX #8 실패**(진행 중 `New Game` 1탭 무확인 초기화), `Clear`/`Undo`·활성 슬롯 선택/교체·전역 키보드 단축키(`1-6`/`Backspace`/`Enter`) 부재, 종료 모달 뒤 팔레트 6버튼 `tabbable` 방치 (블라인드 3/3 전원 `1`). |
| 3. 손맛 | **1** | `mm-pop`/`mm-reveal` 애니메이션·`useGameSound` `'flip'`/`'move'`/`'win'`/`'lose'`·`reduced-motion` 억제(콘페티 `0px`·고착 `0`)·`AudioContext` 언마운트 `1/1 close` 누수 `0`은 정상. 감점: 활성 슬롯 포커스·핀 채점 순차 연출·최종 턴(`Left 1`) 긴장감·승리 정답 공개/복기 페이오프 부재, 조기 승리 `+174px` 보드 팽창 및 콘페티 카드 밖 산란 (블라인드 3/3 전원 `1`). |
| 4. 읽기 쉬움 | **1** | **색각 이중 부호화 0%**(Protanopia `Magenta/Violet` 거리 `4.0`, Deuteranopia `Lime/Amber` `36.4`, `Magenta/Violet` `54.7`, `Cyan/Magenta` `55.2`), **WCAG 텍스트 1종(`Guess` 비활성 `2.00:1`) + 비텍스트 15쌍(`1.00~2.56:1`) 실패**, `1..10` 행 번호 전무, 2×2 빈 피드백 점 `1.37:1` 저시인성, 범례 `●` vs 실제 흰색 핀 불일치, `EmptySlot` `role`·`aria-live` 부재 (블라인드 3/3 전원 `1`). |
| 5. 난이도 곡선 | **0** | **3인 만장일치 `0/3`**: `CODE_LENGTH=4, NUM_COLORS=6, MAX_GUESSES=10` 단일 모드만 존재하며 난이도 선택(예: 중복 금지 입문 / 클래식 6색 / 고난도 제한 턴 등)·단계별 도전 목표가 전무함 (`engine.ts:11-13`). |
| 6. 다시 하고 싶음 | **1** | `best:mastermind` (`{wins}` `fieldsMax`)·`stats:mastermind` 분포·리더보드(`leaderboard.ts:108`)·`'win'`/`'lose'` 비콘 및 리로드 복원 정상. 감점: 승리 시 정답 코드·추측 수 배지·결과 공유 카드 부재, 패배 시 블러로 이력 복기 차단, 헤더와 모달의 `New Game` 중복 충돌, 난이도/연승 동기 부재 (블라인드 3/3 전원 `1`). |
| 7. 모바일 390 | **1** | `overflowX = 0`·1행 `44px` HUD·`CLS 0`·초기 화면 0클리핑은 양호. 치명 감점: **9~10턴 누적 시 하단 팔레트 반잘림(`390×844` `+25.5px`/보드 카드 `+106.5px`, `360×740` 팔레트 `+129.5px`/보드 카드 `+210.5px`)**, 조기 승리 시 보드 자리 **`+174px` 급팽창**, `ux-audit` 소형 타깃 6~10건(`32~36px`), `Guess`/`New Game`/`Try again` `36px`, UX #8 오탭 위험 (블라인드 3/3 전원 `1`). |
| 8. 세계관 | **1** | 상단 R7c 크림 노을 정원 셸은 유지되나, 내부가 `GARDEN_PAPER_BOARD` 미편입 남보라 네온 판(`14.06:1`) + 글로우 구슬 페그 + OS 3D `🔊`/`🔇` + `GameOverlay tone="neon"` + `1440px` 좌우 50%+ 암흑 공백으로 정원 세계관과 단절됨 (블라인드 3/3 전원 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, 모두 엔진·저장 키·공용 셸 밖)

> **무침범·범위 경계 확인**: `src/lib/games/mastermind/engine.ts`(`CODE_LENGTH=4`, `NUM_COLORS=6`, `MAX_GUESSES=10`, `isValidGuess`/`randomCode`/`score`/`newGame`/`submitGuess`/`guessesRemaining`), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 줄·키(`GameMastermind.tsx:33, 118`, `best:mastermind` `{wins}` JSON 및 `mergeRules.ts:60` `fieldsMax`, `leaderboard.ts:108` `'wins'`), `recordResult` 줄(`GameMastermind.tsx:170-173` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/`에는 수정이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] 정원 종이 판(`GARDEN_PAPER_BOARD` + `mastermind/garden.ts`) · 6색 색각 이중 부호화(고유 SVG 문양+숫자 1~6) · WCAG 0실패 · 10턴 고정/내부 스크롤 1화면 `0px` 클리핑 · 데스크톱 2열**
   - **코드 근거**: `gardenRollout.ts:70, 200-232` (`GARDEN_PAPER_BOARD` 미편입 `14.06:1`), `GameMastermind.tsx:22-87, 177, 189, 208, 222-289, 330-357` (색각 이중 단서 0% · Protanopia `Magenta/Violet` `4.0` · Deuteranopia `Lime/Amber` `36.4`, WCAG 텍스트 1종 + 비텍스트 15쌍 실패, 9턴 팔레트 반잘림 `+25.5~129.5px`, 데스크톱 `384px` 좁은 보드·50%+ 암흑 공백, OS 3D `🔊`, 행 번호 부재, 범례 `●` 색 불일치).
   - **수정 내용**: ① `mastermind`를 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 편입하고 `src/lib/games/mastermind/garden.ts` 토큰(전 텍스트 `≥4.5:1`, 전 비텍스트 `≥3.0:1`, WCAG **0실패**) + **6색 정원 씨앗/보석 페그 이중 부호화**(고대비 고유 색상 + 서로 다른 SVG 기하/식물 심볼 + 숫자 `1~6` 병기로 제1·2·3색맹 및 흑백에서도 100% 즉시 판별) 구현, ② 1~10번 행 번호가 붙은 고정 높이 2열/컴팩트 보드(또는 고정 높이 스크롤 이력 + 하단 고정 작업행·팔레트)로 **1턴~10턴 전 구간 레이아웃 이동 `0px`·`360×740`/`360×780`/`390×844`/`1440×900` 전 뷰포트 `0px` 폴드 클리핑** 달성, ③ `GameShell compactHeader` + `newGameVariant="ghost"`로 1행 `44px` 고정 HUD(`CLS 0px`), ④ `1440×900` 데스크톱은 좌측 10턴 추리 보드 + 우측 입력 팔레트·범례·난이도·규칙 패널 2열 균형 배치로 50%+ 공백 해소, ⑤ 범례의 정확(`●`)·색만 일치(`○`) 핀을 보드 실제 마커와 1:1 시각 일치시키고 "중복 색 허용" 명시 및 영국식/미국식 철자 통일.
   - **사전 가설 Ha**: `세계관` **+2** (`1 → 3`) · `읽기 쉬움` **+2** (`1 → 3`) · `모바일 390` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`).

2. **[Hb] `≥44px` 전 타깃(`ux-audit` 0건) · `Undo`/`Clear`·활성 슬롯 선택 · `focus-visible` 복구 · 키보드 `1-6`/`Backspace`/`Enter`/방향키+가드 · ARIA `aria-live`/모달 뒤 잠금 · UX #8 2탭**
   - **코드 근거**: `GameMastermind.tsx:6, 61, 71-72, 80-87, 104-107, 126-147, 204, 255, 270, 283, 301, 320` (`ux-audit` 소형 타깃 6~10건 + `Guess`/모달 CTA `36px`, 인라인 `boxShadow`의 `focus-visible:ring-2` 파괴, 전역 키보드 단축키 부재, `Clear`/`Undo`·활성 슬롯 교체 부재, `EmptySlot` `role`·`aria-live` 누락, 모달 뒤 팔레트 6버튼 `tabbable: 6`, UX #8 1탭 무확인 초기화, `:6` `MAX_GUESSES` 미사용 경고).
   - **수정 내용**: ① 팔레트 페그·드래프트 슬롯·`Guess`·`Undo`·`Clear`·모달 CTA 포함 전 인터랙티브 타깃 `≥44×44px`(`ux-audit` 초기/입력/승리/패배 `small: []`, `noFeedback: []`), ② `Undo`(마지막 입력 1개 취소)·`Clear`(현재 행 비우기)·특정 슬롯 탭 선택 후 제자리 교체(좌측 당김 제거) 구현, ③ 인라인 `boxShadow`와 충돌하지 않는 `focus-visible:outline-2 focus-visible:outline-offset-2` 복구(WCAG 2.4.7 100% 통과), ④ 키보드 `1-6`(페그 입력)·`ArrowLeft/Right`(슬롯 이동)·`Backspace`(지우기)·`Escape`(행 비우기)·`Enter`(제출) + `Ctrl/Meta/Alt` 수정자·`isComposing`·`repeat`·외부 포커스·종료 가드 완비, ⑤ `mastermind-board` `role="region"`·`aria-label`·`EmptySlot` `role="img"`·채점 결과 `aria-live="polite"` 안내·종료 모달 표시 시 배경 팔레트/조작 버튼 `disabled` 및 `tabIndex=-1` 잠금, ⑥ 진행 중 `New Game`/모드 전환 UX #8 2탭 확인 및 `:6` `MAX_GUESSES` ESLint 경고 해소.
   - **사전 가설 Hb**: `조작감` **+1** (`1 → 2`) · `손맛` **+1** (`1 → 2`).

3. **[Hc] 난이도 3단계(`Easy`/`Classic`/`Hard`) · 승리/패배 코드 공개+복기 보존 · `GameOverlay tone="cozy" compact keepSeat quietNext` (`boardStretchPx === 0`) · 결과 공유/통계 루프**
   - **코드 근거**: `GameMastermind.tsx:292-323`, `engine.ts:11-13` (단일 6색·10턴 모드 → 난이도 곡선 `0/3`, 조기 승리 시 보드 자리 `+174px`/`+154px` 급팽창, 승리 시 정답 코드 미표시, 패배 시 이력 복기 차단, `tone="neon"` 이중 테두리·콘페티 산란·헤더 `New Game` 중복 충돌).
   - **수정 내용**: ① `engine.ts` 불변을 유지한 채 UI 계층에서 난이도 3단계(`Easy`: 6색·중복 없음·10턴 — `Classic`: `newGame` 기본 6색·중복 허용·10턴 — `Hard`: 6색·중복 허용·8턴 제한, 기본 `Classic`의 `best:mastermind` `{wins}` 및 `stats:mastermind` 계약 100% 보존) 제공, ② `mastermind-board` `overflow-hidden` + `GameOverlay tone="cozy" compact keepSeat quietNext`로 **`boardStretchPx === 0px`·`seatStretchPx === 0px`** 및 콘페티 보드 내부 수납·헤더 `ghost` `New Game` 위계 정리, ③ 승리/패배 모달 모두 **이중 부호화된 정답 4페그 공개**, 추측 수·난이도·시도 요약(및 "보드 보기/복기" 토글 또는 시야 유지), 결과 패턴 클립보드 복사(`Copy result`), 다음 도전(`Try Hard` / `Play again` `≥44px`) 제공, ④ `prefers-reduced-motion` 정적 피드백·`AudioContext` `0` 누수 유지.
   - **사전 가설 Hc**: `난이도 곡선` **+2** (`0 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+11** (장부 **`7 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[2, 2, 2, 3, 2, 2, 2, 3]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`3.47 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.5 / 10`**, 개선폭 **`Δ ≥ +2.5`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `mastermind` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (엔진·공용 셸·저장 키·문서·e2e diff 0)**:
   - `src/lib/games/mastermind/engine.ts`(`CODE_LENGTH=4`, `NUM_COLORS=6`, `MAX_GUESSES=10`, `isValidGuess`/`randomCode`/`score`/`newGame`/`submitGuess`/`guessesRemaining`), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 줄·키(`GameMastermind.tsx:33, 118`, `best:mastermind` `{wins}` JSON 및 `mergeRules.ts:60` `fieldsMax`, `leaderboard.ts:108` `'wins'`), `recordResult` 줄(`GameMastermind.tsx:170-173` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 변경 **0**, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트 테스트 신규 작성 및 2방향 오답 검사 선행 (`src/components/games/GameMastermind.test.tsx`)**:
   - 현재 부재한 `GameMastermind.test.tsx`를 선행 작성해 기존 계약(4페그 추측·정확/색만 일치 피드백·승리 시 `best:mastermind` `{wins}` 및 `stats:mastermind` 저장·패배 시 정답 공개)을 통과 유지하면서 새 단언(6색 이중 부호화 번호/SVG 심볼 노출, `Undo`/`Clear`/활성 슬롯 교체, 난이도 3단계 전환 및 중복 금지/8턴 제한 동작, UX #8 2탭 `New Game`/난이도 확인, 키보드 `1-6`/`Arrow*`/`Backspace`/`Enter` 및 수정자/`isComposing`/`repeat`/종료 가드, `focus-visible` 아웃라인 보존, `EmptySlot` `role="img"`·`aria-live`·모달 뒤 팔레트 `disabled`/`tabIndex=-1`, 승리 모달 정답 코드 공개 및 복기/공유, `≥44px` 타깃)이 main 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/checks/consistency.mjs` 모순 0건(`GameMastermind.tsx:6` `MAX_GUESSES` 미사용 ESLint 경고 해소 포함), `mastermind/engine.test.ts`·`GameMastermind.test.tsx`·`strategyClaims.test.ts`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts` 통과 확인, UI·문구가 바뀐 `/mastermind` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[c] mastermind` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `mastermind/garden.ts` 전 상태 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`(WCAG **0실패**) + 6색 색각 이중 부호화(고유 SVG 심볼+숫자 `1~6`) + `focus-visible` 가시 링 100% + `360×740`/`360×780`/`390×844`/`1440×900` 전 뷰포트 1행 `44px` 고정 HUD(`CLS 0px`)·1~10턴 전 구간 `0px` 폴드 클리핑·데스크톱 2열·`boardStretchPx === 0px`/`seatStretchPx === 0px`·콘페티 보드 내부 수납 + `node scripts/ux-audit.mjs` `/mastermind`(초기·입력·승리·패배) `small: []`·`noFeedback: []` + `reduced-motion` 0고착·`AudioContext` 0누수 + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.5 / 10`** (`Δ ≥ +2.5`) · 장부 **`7/24 → ≥18/24`** 목표 검증.
