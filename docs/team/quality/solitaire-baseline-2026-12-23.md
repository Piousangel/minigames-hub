# Solitaire (`solitaire`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`894602dbd0623b2366a296a841e28f67a40f22de`** (`894602db` — PR #1004 리마스터 직전 기준본; 본 문서의 모든 소스 줄 번호와 실측 수치는 `894602db` 기준)
> 캡처 경로: `docs/team/quality/solitaire-baseline-2026-12-23/01.png` ~ `12.png` (12장) · 계측 로그 `docs/team/quality/solitaire-baseline-2026-12-23/solitaire-894602db-before-log.json` (로컬 정적 빌드 `out/` · `?ref=qa` · `/api/**` 204 목 · `baseUrl: "static-out-bundle"`)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-23.md`)**: `solitaire`는 최근 4일 지표에서 `12-20` **11위(`1명 / 2건`, 대상 100개)**, `12-21` **11위(`1명 / 2건`, 대상 100개)**, `12-22` **10위(`1명 / 2건`, 대상 100개)**, `12-23` **전체 12위(`1명 / 2건`, 대상 70개 — 1~4위 `duplex`·`morse-relay`·`stackpot`·`bisect` 및 6~11위 `overload`·`ricochet`·`strata`·`decant`·`overdub`·`siteswap`은 모두 비클래식 오리지널, 5위 `gomoku`는 기준 채점 완료 PR #1006 제외·`freecell`은 기완료 제외이므로 현재 미점검 클래식 최상위 #1**, 차순위 클래식은 16위 `chess` `1명 / 1건`, `2026-12-23` 창 `2026-12-08 19:26 ~ 2026-12-22 19:26 UTC`, 표본 부족)를 기록했으며, 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과`·점수 등록 상위 표)**: `2026-12-20.md` 7일 상위 표에 `view 2 · 결과 0`으로 1회 등재되었으며 `2026-12-21` ~ `2026-12-23`은 상위 표 미등재(14일 누적 `1명 / 2건`).
- **기준값 판정**: `view 1` (`14일`), `n = 1 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측·저장·리더보드 계약 확인 (`best:solitaire`·`recordResult` 연결 정상, 패배 모달 `Best` 허위 표기 및 고정 승리 점수 `7200` 결함)**:
  - `src/components/GameRenderer.tsx:52, 282-283`이 `storageKey="best:solitaire"`를 전달하고, `src/components/games/GameSolitaire.tsx:336-353`의 `persistWin`이 승리 시 `localStorage.setItem(storageKey, String(s))`로 평문 양의 정수를 저장하며(`src/lib/auth/mergeRules.ts:10, 33, 39` `'solitaire': 'max'`, `src/lib/leaderboard.ts:24, 92-94` `'solitaire': { label: 'Score' }` / `hasLeaderboard('solitaire') === true`), 승리 시 `recordResult(slug, { won: true })`(`GameSolitaire.tsx:350`)·수동 종료 시 `recordResult(slug, { won: false })`(`GameSolitaire.tsx:408`)를 호출해 `stats:solitaire` 저장 및 `'win'`/`'lose'` 비콘(`src/lib/gameStats.ts:72-84`)을 전송한다(`src/lib/games/gameMeta.ts:131, 196-197` `isEndless('solitaire') === false`, `src/lib/gameStats.consistency.test.ts:20-44` 통과).
  - **계약·표시 결함 2건**: ① `endNoMoves`(`GameSolitaire.tsx:401-410`)는 `best:solitaire`를 저장하지 않으면서(`localStorage.getItem('best:solitaire') === null`, HUD `Best 0`), `GameOverlay`(`GameSolitaire.tsx:1012`)가 `Math.max(best, score)`를 렌더링해 **종료 모달에 `Best 200`/`400`/`700`을 허위 표기**하며(`04/08/12.png`, `bestDesyncDetected: true`), `New deal` 직후 HUD `Best`가 `0`으로 돌아가고 `OverlayScoreSubmit`도 미노출된다. ② `src/lib/games/solitaire/engine.ts:351-354`의 `score(state)`가 `foundationCardCount(state) * 100 + (state.status === 'won' ? 2000 : 0)`으로 고정되어 수·시간과 무관하게 **모든 승리가 항상 `7200`점**으로 귀결된다(`registry.ts:1993` `"finish quickly ... for a higher score"` 문구와 불일치).

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성·안전장치·모션 프로브 요약 (`894602db`, 프로덕션 `out/`)

- **자연 플레이 3판** (`naturalGames`, 실 `Math.random`·실 `Date.now` · 100% 헤드리스 Playwright · `/solitaire?ref=qa` · `/api/**` 204 목):

| 판 ID | 뷰포트·입력 | 최종 점수 / 수 | 기초 / 태블로 / 스톡 | 최종 시간 | 결과 | `best:solitaire` / HUD `Best` | `stats:solitaire` | 드래그·특이사항 | 콘솔 / 페이지 오류 |
|---|---|---:|---|---|---|---|---|---|---|
| `nat-1-390-touch` | `390×844` 터치 | `700` / `47` | 7 / 16 / 22 | `0:14` | `Round ended` (`No moves left`) | `null` / HUD `0` *(모달 `Best 700` 모순)* | `{"plays":1,"wins":0}` | mid-drag 고스트 `1`·드롭 힌트 `1` 캡처(`07.png`) | `0 / 0` |
| `nat-2-1440-desktop` | `1440×900` 마우스 | `400` / `46` *(+스톡 소진 6 → 52)* | 4 / 12 / 30 | `0:13` *(종료 `0:14`)* | `Round ended` (`No moves left`) | `null` / HUD `0` *(모달 `Best 400` 모순)* | `null` *(`naturalGames[1]` 기록값; `Score 400` 종료 프로브 `bestStorageDesync.localStorageStats`는 `{"plays":1,"wins":0}`)* | 실 드래그 성공·`New deal` 후 HUD `Best 0` 복귀 확인 | `0 / 0` |
| `nat-3-360-touch` | `360×740` 터치 | `200` / `28` | 2 / 16 / 10 | `0:09` *(종료 `0:10`)* | `Round ended` (`No moves left`) | `null` / HUD `0` *(모달 `Best 200` 모순)* | `null` *(`naturalGames[2]` 기록값; 종료 후 별도 `stats` 미기록)* | 5장 런 선택·스크롤 스티키 헤더 충돌 캡처(`02~04.png`) | `0 / 0` |
| **요약** | 3뷰포트 3판 | **3/3 완주** | 합계 13 / 44 / 62 | `0:09~0:14` | 수동 종료·오버레이·드래그 전 경로 검증 | 3판 모두 HUD `Best 0` vs 모달 `Best=Score` 불일치 | `nat-1` `{"plays":1,"wins":0}` · `nat-2·3` `null` (`bestStorageDesync`·`statsAfterEndAndUndo` `{"plays":1,"wins":0}`) | 카드 이동·뒤집기·버림 팬·드래그 정상 동작 | **총 `0 / 0`** |

- **조작·접근성·안전장치·모션 프로브 (`360×740`, `390×844`, `768×1024`, `1440×900`)**:
  - **[치명 버그] 보드 `onKeyDown`의 `Enter`/`Space` 버블링 하이재킹 (`keyboard`) & 수정키 미가드·방향키/`P` 미지원**:
    - `GameSolitaire.tsx:708-740, 805`의 `onKeyDown`이 `[data-testid="solitaire-board"]`에서 자식 `<button>`으로부터 버블링된 `Enter`/`Space`를 구분하지 않고 `e.preventDefault(); onStock();`을 실행한다.
    - 실측: ① `Undo` 버튼 포커스 후 `Enter` → 되돌리기 대신 스톡 3장 뽑기(`before: 1 → after: 2`, `hijacked: true`). ② 앞면 태블로 카드 포커스 후 `Space` → 카드 미선택(`selected: "false"`) + 스톡 3장 뽑기(`before: 2 → after: 3`, `hijacked: true`). ③ **`Round ended` 오버레이 안 `New deal` 버튼 포커스 후 `Enter` → 모달이 닫히지 않고(`stillOpen: true`) 뒤쪽 보드에서 스톡 3장 뽑기(`before: 1 → after: 2`, `hijacked: true`)**.
    - 수정자 키/반복 키 가드(`ctrlKey`/`metaKey`/`altKey`/`repeat`)가 없어 **`Control+U`가 Undo를 발동**(`before: 3 → after: 2`, `triggered: true`)하며, 화살표 키·`P` 일시정지는 무반응(`arrowAndPNoOpActiveEl: "solitaire-board"`).
  - **[치명 버그] 0수 타이머 선시작 · `Round ended` 오버레이 중 타이머 계속 증가 · `blur`/`visibilitychange` 미정지**:
    - `GameSolitaire.tsx:222, 233-242`가 마운트 즉시 `startRef.current = Date.now()`로 카운트를 시작해 첫 수 전에도 `0:00 → 0:02`(`autoStarts: true`, `01/05/09/10.png` 모두 `Moves 0`에 `Time 0:01` 노출)로 흐른다.
    - `const playing = state?.status === 'playing'`(`GameSolitaire.tsx:233`)에 `!manuallyEnded`가 빠져 **`No moves left`로 `Round ended` 오버레이가 열린 뒤에도 `Time`이 `0:01 → 0:03`으로 실시간 증가**(`stillTicking: true`, 오버레이 내부 `Time` 텍스트까지 갱신 `overlaySnippetChanged: true`). `blur`/`visibilitychange` 일시정지 리스너는 0건이다.
  - **[치명 버그] 종료 모달-HUD `Best 0` 불일치 · 배면 `Undo` 활성 잔존 · `U` 키 오버레이 우회 이탈**:
    - `GameSolitaire.tsx:336-353, 1012`: `Score 400` 종료 시 HUD `Best 0` vs 모달 `Best 400`, `localStorage.getItem('best:solitaire') === null`, `New deal` 후 HUD `Best 0`(`bestDesyncDetected: true`, `04/08/12.png`).
    - `GameSolitaire.tsx:976-984, 990-1016`: `Round ended` 표시 중에도 하단 `Undo` 버튼이 활성 외형으로 잔존하고(`04/08/12.png`), `U` 키 입력 시 `undo()`(`:412-430`, `:425` `setManuallyEnded(false)`)가 이미 `stats:solitaire = {"plays":1,"wins":0}` 패배를 영구 기록한 뒤 모달을 닫아 버린다(`uKeyDismissedRoundEnded: true`).
  - **[높음] UX #8 무확인 파괴 · `400ms` 게임오버 쉴드 미달/부재**:
    - 진행 중 `New deal` 클릭(`newDealImmediateReset: true`, 확인 모달(dialog) 미노출 0건), `N` 키(`keyNImmediateReset: true`), `No moves left` 클릭(`endRoundNoConfirm: true`) 모두 확인 없이 즉시 초기화하거나 패배를 기록한다(`GameSolitaire.tsx:388-410, 721-725, 981`).
    - 승리 시 `RESULT_ARM_MS = 250ms`(`solitaireFeel.ts:39`)로 400ms 표준 미달이며 `reduced-motion` 승리(`GameSolitaire.tsx:306-310`)와 수동 종료(`:401-410`)는 `0ms`로 **`40ms` 후 오버레이 `New deal` 클릭이 즉시 관통**한다(`manualEndShieldBlockedAt40ms: false`).
  - **[높음] 모바일 2행 HUD 붕괴 · `3+1→2+2` 재배치 · `360px` 힌트 절단 · 스티키 헤더 투과 겹침 · 드래그 와이어프레임/타깃 차폐 · 웨이스트 팬/K 아트 구분 저하**:
    - `GameSolitaire.tsx:769-799`: `compactHeader` 미적용으로 `360×740`·`390×844` 모두 HUD 높이 `76px`(2행, `New deal` 2줄 `53.7×52px`), `390×844`는 초기 `3+1`(`05/06/07.png`)에서 점수 증가 시 `2+2`(`08.png`)로 재배치된다.
    - `360×740`에서 3줄 힌트 하단이 **`15.5px` 폴드 절단**(`bottom 755.5 > 740`, `01/02/04.png`), `scrollY=220` 시 반투명 스티키 헤더가 HUD 1행을 투과·절단한다(`03.png`).
    - `360×740` 카드 폭 `42.8px < 44px`(33개), 전 뷰포트 겹친 앞면 카드 노출 세로 탭 영역 `--sol-up = 21px`(데스크톱 압축 시 `19px`, `solitaireArt.tsx:32,34`), `GameOverlay.tsx:209` `See this week's leaderboard` 링크 `12px`·높이 `<44px`(단 `Undo`/`No moves left`는 시각 `34px`이나 `.hit-44::after` `globals.css:323-334`로 포인터 히트 높이 `44px` 확보).
    - 드래그 시 `DROP_HINT`(`solitaireArt.tsx:71-72`, `GameSolitaire.tsx:924`)가 `[data-testid="tableau-col"]` 전체에 적용되어 열 전체를 감싸는 초대형 노란 와이어프레임 박스를 그리고 드래그 카드가 타깃 카드(`2♣`)를 직접 가린다(`07.png`).
    - 웨이스트 3장 팬(`--sol-fan: calc(var(--sol-w)*0.45)`, `solitaireArt.tsx:36`, `GameSolitaire.tsx:853-871`)에서 뒤 2장의 무늬가 앞 카드에 잘려 가독성이 떨어지고(`06/07/11.png`), 궁정 카드 `K`(`solitaireArt.tsx:159-168`)가 4무늬 모두 동일한 노란 해바라기를 그려 흑(`K♠`)·적(`K♦`/`K♥`) 즉시 구분이 약화된다(`09/10.png`).
  - **[정상 작동 확인(정직 기록)]**: `rAF` 아이들 공회전 전 구간 **`0 calls / 1500ms` (`0 fps`)**(Ready 4뷰포트 · `Round ended` · `reduced-motion`), `prefers-reduced-motion: reduce`에서 스톡 넘기기 `[data-fly]` `0건` 및 `.anim-float` 고착 `0건`(`float: 'above'` 정상), 가로 오버플로 4뷰포트 모두 `0px`, 콘솔/페이지 오류 전 구간 **`0 / 0`**.

- **결정적 장면 캡처 12장** (`docs/team/quality/solitaire-baseline-2026-12-23/01.png` ~ `12.png`, `894602db`, `IHDR`/`IDAT`/`IEND` 클린 청크 전용 · 메타데이터 청크 `0건` · 12/12 SHA-256 일치 · 오류 `0/0`):

| 파일 | 뷰포트 (PNG 해상도 · 크기) | `scrollY` | HUD (`w×h` · 행) | 보드 (`w×h`) | 장면 설명 *(PNG 실측 기준)* | SHA-256 |
|---|---|---:|---|---|---|---|
| `01.png` | `360×740` (`720×1480` · `139,640 B`) | `0` | `328×76` (2행 `2+2`) | `328×370` | 360×740 초기 진입(`Score 0/Best 0/Moves 0/Time 0:01` 0수 선시작, 2줄 `New deal`, 카드 폭 `42.8px`, 힌트 3번째 줄 `15.5px` 폴드 절단) | `02a055379b6885e8253e0539b00f41f8bc3690a5ca9f54fdd0248f3e2987d542` |
| `02.png` | `360×740` (`720×1480` · `158,462 B`) | `0` | `328×76` (2행 `2+2`) | `328×370` | 360×740 플레이 중(`Score 200/Best 0/Moves 28/Time 0:09`, 기초 `A♠/A♣`, 1열 5장 런 선택 해바라기 링/틴트, 2열 8장 적층, 웨이스트 2장) | `1eb122c1b18d59e3ec2df90715438a1c88b877c4b7ef67b67f7fe97b8948c216` |
| `03.png` | `360×740` (`720×1480` · `204,907 B`) | `220` | 스티키 투과 겹침 | `328×370` | 360×740 하단 스크롤(`Score 200/Moves 28/Time 0:09`, 반투명 스티키 헤더가 HUD 1행 투과 겹침·절단, `Undo`/`No moves left`·3줄 힌트·PLAY NEXT) | `418ba15b58a0de5ed5d3bdd53147c5d0c0451bc86e07603c2241efdbd63151d0` |
| `04.png` | `360×740` (`720×1480` · `160,157 B`) | `0` | `328×76` (2행 `2+2`) | `328×370` | 360×740 종료 오버레이(`Round ended cozy peek=8px`, **HUD `Best 0` vs 모달 `Best 200` 모순**, `Moves 28/Time 0:10`, 배면 `Undo` 활성 잔존, `more?` 고아 줄, 이중 코랄 `New deal`) | `cc948b61412d9e613c6f65b490585358d797a1e69505d5ee5ec8428ba6842d36` |
| `05.png` | `390×844` (`780×1688` · `157,031 B`) | `0` | `358×76` (2행 `3+1`) | `358×373.8` | 390×844 초기 진입(`Score 0/Best 0/Moves 0/Time 0:01` 0수 선시작, 비대칭 `3+1` HUD `Time` 단독 2행 낙하, OS 3D 스피커 `🔊`, 2줄 `New deal`, 힌트 3줄) | `0885c9974626bbd7797a6f810d80a3c97aa15349460617359baf7c15bafca6e6` |
| `06.png` | `390×844` (`780×1688` · `160,550 B`) | `0` | `358×76` (2행 `3+1`) | `358×373.8` | 390×844 활성 플레이(`Score 0/Moves 1/Time 0:00`, 웨이스트 3장 팬 뒤 카드 무늬 가림, 3열 `A♦` 선택, 합법 대상 하이라이트·스톡 잔여 장수 배지 부재) | `2001ad4d5f2d2b19e7424b00b4771fb396378a595f26d60eee050c08fc3a93ca` |
| `07.png` | `390×844` (`780×1688` · `167,559 B`) | `0` | `358×76` (2행 `3+1`) | `358×373.8` | 390×844 드래그 중(`Score 0/Moves 1/Time 0:00`, 3열 `A♦` 리프트 고스트가 **타깃 `2♣` 직접 가림**, 5열 전체 초대형 노란 와이어프레임 박스, 웨이스트 3장 팬) | `7fc42524ea3d282cf9ae1d3920d705d8abea1a46d20c117e2ab65ffb69b70fe1` |
| `08.png` | `390×844` (`780×1688` · `169,189 B`) | `0` | `358×76` (2행 `2+2`) | `358×373.8` | 390×844 종료 오버레이(`Round ended`, HUD `3+1→2+2` 재배치, **Score 700 · HUD `Best 0` vs 모달 `Best 700` 모순**, `Moves 47/Time 0:14`, 배면 `Undo` 활성, 이중 코랄 `New deal`) | `8d4b9e3d32a4bdcdaf2af6f7f6c14b5a37baaff8754b3bbb80f7701065fe3541` |
| `09.png` | `768×1024` (`768×1024` · `122,647 B`) | `0` | `640×44` (1행) | `640×382.8` | 768×1024 태블릿 초기 진입(`Score 0/Moves 0/Time 0:01`, 1행 HUD, `82×114.8px` 카드, **`K♠`(4열)·`K♦`(6열) 동일 노란 해바라기**로 흑/적 구분 약화, 콜드 `CLS 0.02106`) | `9cf7aab84246d176f4c87dc12ffbfa6270ef26b814d329c4fa4026ab1a532eba` |
| `10.png` | `1440×900` (`1440×900` · `130,293 B`) | `0` | `640×44` (1행) | `640×382.8` | 1440×900 데스크톱 초기 진입(`Score 0/Moves 0/Time 0:01`, 1행 4필 HUD, OS 3D 스피커 `🔊`, 코랄 `New deal`, **`K♠`(3열)·`K♥`(4열) 동일 노란 해바라기**, 2줄 힌트) | `dc4cd4132fe1717f9fa23e0a406358e761e4d48ad7ea1debe66a9dce1f1a6495` |
| `11.png` | `1440×900` (`1440×900` · `133,140 B`) | `0` | `640×44` (1행) | `640×403.6` | 1440×900 데스크톱 활성 플레이(`Score 400/Best 0/Moves 52/Time 0:14`, 스톡 소진 `↻`·빈 1열 점선 `2.81:1`, 웨이스트 3장 팬 무늬 가림, 2열 5장 런 선택) | `17f0a9da78b4d5b882839b224d2f04d426cff130fcbf88bc20a71c7558c2f017` |
| `12.png` | `1440×900` (`1440×900` · `143,435 B`) | `0` | `640×44` (1행) | `640×403.6` | 1440×900 데스크톱 종료 오버레이(`Round ended`, **Score 400 · HUD `Best 0` vs 모달 `Best 400` 및 `localStorage null` 모순**, `Moves 52/Time 0:14`, 배면 `Undo` 활성 잔존) | `2d4b4c19a5e9a0e89378834e15ce412e98c1c92d9d90c7bbeeb14dd3de2b14bc` |

- **4뷰포트 레이아웃·CLS 및 WCAG 2.1 + Machado (2009) CVD 전수 감사 (`894602db`, `solitaire-894602db-before-log.json` 기준)**:
  - **4뷰포트 콜드 로드 실측 (`overflowX = 0`, `rAF idle = 0 calls / 1500ms`, 콘솔/페이지 오류 `0/0`)**:
    - `360×740` (`firstReadyMs: 402`, 콜드 `CLS: 0`): HUD `328×76`(2행 `2+2`, `New deal` `53.7×52`), 보드 `328×370`, 카드 `42.8×60`(폭 `<44px` 33건), 힌트 `bottom 755.5`(`15.5px` 폴드 절단).
    - `390×844` (`firstReadyMs: 367`, 콜드 `CLS: 0`): HUD `358×76`(초기 `3+1` → 플레이 `2+2`, `New deal` `53.7×52`), 보드 `358×373.8`, 카드 `45.6×63.8`, 힌트 `bottom 759.3`(`0px` 절단).
    - `768×1024` (`firstReadyMs: 367`, 콜드 **`CLS: 0.02106`** [`0.01829`+`0.00083`+`0.00194`]): HUD `640×44`(1행), 보드 `640×382.8`, 카드 `82×114.8`, `loadingBox.ts:89` `d: 483`과 실 마운트 높이(`490.8px`) 편차.
    - `1440×900` (`firstReadyMs: 364`, 콜드 **`CLS: 0.00237`** [`0.00194`+`0.00043`]): HUD `640×44`(1행), 보드 `640×382.8`, 카드 `82×114.8`.
  - **WCAG 2.1 + Machado (2009) CVD 전수 감사 (`47쌍` — 일반 시력 `17/47` FAIL · Any-CVD `19/47` FAIL, 알파 `src-over` 및 CSS `color-mix(in srgb)` 정밀 계산)**:

| 대상 쌍 (근거 `894602db`) | 유형 (기준) | 색 (`fg` / `bg`) | Normal / Protan / Deutan / Tritan | 판정 |
|---|---|---|---|---|
| `card_back_vs_felt_top` · `felt_bot` (`solitaireArt.tsx:64,112`) | ui (`3.0`) | `#c65a3a` / `#607643` (`#566036`) | **`1.18 / 1.06 / 1.35 / 1.19`** · **`1.57 / 1.27 / 1.77 / 1.57`** | 전 유형 FAIL (2쌍) |
| `slot_border_vs_felt_top` (`solitaireArt.tsx:64,76`) | ui (`3.0`) | `#c3c3a2` / `#607643` | **`2.81 / 2.75 / 2.85 / 2.82`** | 전 유형 FAIL |
| `slot_bg_vs_felt_top` (`solitaireArt.tsx:64,77`) | ui (`3.0`) | `#576237` / `#607643` | **`1.29 / 1.31 / 1.29 / 1.29`** | 전 유형 FAIL |
| `picked_ring_sunflower_vs_card_cream` (`solitaireArt.tsx:92`) | ui (`3.0`) | `#ffd966` / `#fff3dc` | **`1.24 / 1.30 / 1.21 / 1.30`** | 전 유형 FAIL |
| `court_leaf_light_on_cream` (`solitaireArt.tsx:135,145`) | ui (`3.0`) | `#7cc26a` / `#fff3dc` | **`1.95 / 1.84 / 2.04 / 1.95`** | 전 유형 FAIL |
| `court_sun_petals_on_cream` · `on_picked` (`solitaireArt.tsx:162,84`) | ui (`3.0`) | `#ffc933` / `#fff3dc` (`#ffebb2`) | **`1.40 / 1.50 / 1.34 / 1.49`** · **`1.30 / 1.38 / 1.26 / 1.37`** | 전 유형 FAIL (2쌍) |
| `hud_value_accent_on_pill_top` (`GameShell.tsx:75`, `GameSolitaire.tsx:773`) | text (`4.5`) | `#b3431f` / `#fff0d9` | `5.02` / `6.27` / **`4.45`** / `4.96` | Deutan FAIL |
| `hud_pill_border` · `bg` · `btn_ghost_border` (`GameShell.tsx:57`, `GameButton.tsx:13`, `globals.css:1522`) | ui (`3.0`) | `#dbc0a6`·`#dbd0c2`·`#fff0d9` / `#ffe6cc`·`#fffaf0` | **`1.08~1.46 / 1.09~1.48 / 1.07~1.46 / 1.08~1.46`** | 전 유형 FAIL (4쌍) |
| `btn_ghost_disabled_text` · `border` (`GameButton.tsx:28`, `GameSolitaire.tsx:977`) | text/ui (`4.5`/`3.0`) | `#ad967d` / `#fff3dc` · `#ede5d9` / `#fffaf0` | **`2.56 / 2.61 / 2.52 / 2.53`** · **`1.20 / 1.21 / 1.20 / 1.20`** | 전 유형 FAIL (2쌍) |
| `overlay_goal_hint_on_shade` (`GameOverlay.tsx:169`) | text (`4.5`) | `#a0561b` / `#f3d9aa` | **`3.99 / 4.49 / 3.73 / 4.00`** | 전 유형 FAIL |
| `overlay_submit_disabled_on_cream2` (`OverlayScoreSubmit.tsx:190`) | text (`4.5`) | `#ab9375` / `#fbeccc` | **`2.51 / 2.56 / 2.48 / 2.49`** | 전 유형 FAIL |
| `overlay_submit_done_leaf_on_shade` (`OverlayScoreSubmit.tsx:62`) | text (`4.5`) | `#2f6b4f` / `#f3d9aa` | `4.59` / **`4.18`** / `4.89` / `4.59` | Protan FAIL |
| `overlay_submit_rank_coral_on_shade` (`OverlayScoreSubmit.tsx:63`) | text (`4.5`) | `#b3431f` / `#f3d9aa` | **`4.10`** / `5.02` / **`3.67`** / **`4.10`** | N/D/T FAIL |

    - **색각 변별(`ΔE76`)**: **이끼 탁자 상단(`#607643`) ↔ 테라코타 카드 뒷면(`#c65a3a`) Protan `ΔE76 = 3.4` (`CR 1.06:1`)**로 적색맹에서 바탕과 뒷면이 사실상 동일 색으로 합쳐지며, 빨강(`#b8283c`)↔검정(`#3a2410`) 무늬도 **Protan `ΔE76 = 18.6` (`CR 1.82:1`)**(4색 덱 토글 부재), 일반 면(`#fffaf0`)↔선택 면(`#ffebb2`) **Tritan `ΔE76 = 10.6` (`CR 1.17:1`)**로 약화된다.
    - **통과 핵심 (`28/47`)**: 카드 앞면 빨강/검정 텍스트 on 크림/선택 면(`4.54~14.49:1` 전 CVD 통과), 카드 앞면 vs 이끼 탁자(`4.10~6.15:1` 전 CVD 통과), 스톡 `↻` 기호(`4.83:1`), 빈 기초 무늬(`3.74:1`), `DROP_HINT` 해바라기 vs 탁자(`3.43~5.09:1`), 활성 Ghost/Accent 버튼·오버레이 제목(`5.11~9.24:1`).

- **코드 핵심 줄 번호 (`git show 894602db:<path>`, Before 커밋 `894602db` 기준) 및 카피·자동 게이트 대조**:
  - 저장·병합·계측·메타·리더보드: `src/components/GameRenderer.tsx:52, 282-283`, `src/components/games/GameSolitaire.tsx:336-353, 401-410` (`persistWin`·`endNoMoves` — 승리 전용 `best:solitaire`·승/패 `recordResult`), `src/lib/auth/mergeRules.ts:10, 33, 39` (`max`), `src/lib/leaderboard.ts:24, 92-94` (`hasLeaderboard === true`), `src/lib/games/gameMeta.ts:131, 196-197` (`isEndless === false`), `src/lib/gameStats.ts:72-84`, `src/lib/gameStats.consistency.test.ts:20-44`.
  - 엔진·UI 결함 지점: `src/lib/games/solitaire/engine.ts:339-343` (`canAutoFinish` — 스톡/웨이스트 비고 전면 공개 시에만), `:351-354` (`score` — 수·시간 무관 승리 고정 `7200`); `src/components/games/GameSolitaire.tsx:119` (`WASTE_FAN = 3`), `:218-227` (마운트 즉시 `startRef.current = Date.now()`), `:233-242` (`playing = state?.status === 'playing'` — `manuallyEnded`·`blur`/`visibilitychange` 미정지), `:304-327` (`celebrate` — RM `0ms`, 일반 `RESULT_ARM_MS = 250ms`), `:336-353` (`persistWin` — 승리만 `best:solitaire` 저장), `:388-410` (`newDeal`·`endNoMoves` — UX #8 무확인·`0ms` 쉴드), `:412-430` (`undo` — `:425` `setManuallyEnded(false)` 패배 후 모달 닫힘), `:432-472` (`doAutoFinish`), `:708-740` (`onKeyDown` — `:714-719` `Enter`/`Space` 버블링 하이재킹, 수정키·`e.repeat` 미가드, 화살표/`P` 부재), `:742-749` (`!state` `h-80` 플레이스홀더), `:763-767` (3줄 영어 힌트), `:769-784` (`headerExtra` 4스탯 래핑), `:787-799` (`GameShell` `compactHeader`·`newGameVariant="ghost"` 미사용), `:805` (보드 `onKeyDown`), `:828-830` (`↻` 리사이클 슬롯), `:853-871` (웨이스트 3장 팬), `:896` (빈 기초 `SuitIcon opacity-80`), `:924` (열 전체 `DROP_HINT`), `:947` (`"${RANK_LABEL} of ${card.suit}"` 약자 `aria-label`), `:976-984` (`Undo`·`Auto-finish`·`No moves left` — `Undo` 옆 항복 버튼 배치 및 종료 중 `Undo` 활성 잔존), `:990-1016` (`GameOverlay tone="cozy" compact peek="8px"`, `:1012` `Math.max(best, score)` 허위 `Best`, `:1015` 이중 `New deal`); `src/components/games/solitaireArt.tsx:30-36` (`SOL_VARS` 360px `42.8px`·`--sol-up: 21px`·`--sol-fan: 0.45`), `:55-56` (`SOL_RED`·`SOL_BLACK`), `:64-68` (`FELT`·`TABLE_STYLE`), `:71-80` (`DROP_HINT`·`SLOT_STYLE`), `:82-92` (`FACE_BG`·`FACE_PICKED`·`PICKED_RING`), `:95-116` (`BACK_SVG`·`CARD_BACK_STYLE` `#c65a3a`), `:134-170` (`CourtArt` — `:159-168` `K` 전 무늬 동일 노란 해바라기); `src/components/games/solitaireFeel.ts:39` (`RESULT_ARM_MS = 250`); `src/components/game-shell/GameShell.tsx:44-49, 57, 65, 75, 83, 95-106, 211`, `src/components/game-shell/GameOverlay.tsx:157, 160-165, 169, 178, 209`, `src/components/game-shell/GameButton.tsx:10, 13, 28`, `src/components/game-shell/OverlayScoreSubmit.tsx:62-63, 190`, `src/app/globals.css:323-334, 1515-1539`, `src/lib/games/gardenRollout.ts:22, 225`, `src/lib/games/loadingBox.ts:89`, `src/lib/games/registry.ts:1975-2001`, `src/lib/games/gameIntros.ts:17`, `src/lib/games/objectives.ts:68`.
  - **카피 ↔ 코드 대조 (`consistency.mjs --strict` 모순 0)**: `registry.ts:1975-2001`·`gameIntros.ts:17`·`objectives.ts:68`의 Klondike Draw-3 기본 규칙은 일치하나, `registry.ts:1993`의 `"finish quickly once the board is all face-up for a higher score"`와 달리 `engine.ts:351-354`는 시간 보너스가 전혀 없는 고정 `7200`점이다.
  - **자동 게이트 현황 (`894602db`)**: `vitest` 7파일 **145/145 통과**(`solitaire/engine.test.ts` 64, `solitaireFeel.test.ts` 15, `solitaireDrag.test.ts` 15, `GameSolitaire.art.test.tsx` 5, `GameSolitaire.drag.test.tsx` 14, `GameSolitaire.feel.test.tsx` 14, `scripts/metrics-unscored-rank.test.mjs` 18), `pnpm build` 성공(`325/325`쪽), `node scripts/check-routes.mjs` (118게임+54허브 OK), `pnpm check:consistency --strict` **`게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`**. `e2e/smoke.spec.ts:945-948` 및 `e2e/solitaire.spec.ts`는 카드 날아오기·기본 대비·드래그만 검증해 `Enter`/`Space` 버블링 하이재킹·종료 `Best` 불일치·0수/종료 후 타이머 진행·UX #8·`400ms` 쉴드·모바일 2행 HUD/스티키 투과·드래그 초대형 와이어프레임·WCAG/CVD 19/47 실패를 미검출한다.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`sol-blind-1-1223`, `sol-blind-2-1223`, `sol-blind-3-1223`)에게 **익명 PNG 12장(격리 블라인드 번들, PNG `IHDR`/`IDAT`/`IEND` 클린 청크 전용 · 메타데이터 0건 · 12/12 SHA-256 일치)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫10초 | 조작감 | 손맛·피드백 | 읽기쉬움 | 난이도·깊이 | 재플레이 | 모바일390 | 세계관·브랜드 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `sol-blind-1-1223` | **4.1** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 2 | 9 |
| `sol-blind-2-1223` | **4.2** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 2 | 9 |
| `sol-blind-3-1223` | **3.9** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 2 | 9 |
| **집계** | **평균 `4.07` · 중앙값 `4.10` · 편차 `0.3 ≤ 2.0` (3/3 만장일치 출시 불가)** | **출시 불가** | **3/3 전원 `1`** | **3/3 전원 `1`** | **3/3 전원 `1`** | **3/3 전원 `1`** | **3/3 전원 `1`** | **3/3 전원 `1`** | **3/3 전원 `1`** | **3/3 전원 `2`** | **3/3 전원 동일 `9 / 24`** *(항목별 중앙값 합계 = 개인 합계 중앙값 `9 / 24`)* |

- **3인 개별 핵심 지적 요약**:
  - **`sol-blind-1-1223` (`4.1 / 10.0`, `[1,1,1,1,1,1,1,2]` = `9/24`, 출시 불가)**: 정원 크림 종이·이끼 탁자 톤 방향은 양호(`세계관 2`)하나, `04/08/12.png` 종료 모달의 `Best=Score` vs HUD `Best 0` 직접 모순과 배면 `Undo` 활성 잔존·0수 타이머 선시작(`01/05/09/10.png`), `03.png` 모바일 스티키 헤더 투과 겹침, `07.png` 드래그 시 열 전체 초대형 노란 와이어프레임과 `2♣` 차폐, `06/07/11.png` 웨이스트 팬 무늬 가림·`09/10.png` K 동일 해바라기, Draw-1/3·Hint·Replay 부재 및 `Undo` 옆 항복 버튼 배치로 출시 불가.
  - **`sol-blind-2-1223` (`4.2 / 10.0`, `[1,1,1,1,1,1,1,2]` = `9/24`, 출시 불가)**: 종이 정원 카드 테이블 콘셉트는 일관성이 있으나(`세계관 2`), `08/12.png` 모달-HUD `Best` 불일치와 종료 뒤 남은 `Undo`·0수부터 흐르는 타이머, `03.png` 스크롤 시 스티키 헤더 충돌, `07.png` 과대한 드롭 박스 및 타깃 카드 가림, `05→08.png` 모바일 HUD `3+1→2+2` 재배치·과다한 상단 크롬, `09/10.png` 흑/적 K 구분 상실 및 웨이스트 3장 팬 가림, 클래식 필수 편의(Hint·Draw-1/3·Auto-complete·Replay) 부재로 출시 불가.
  - **`sol-blind-3-1223` (`3.9 / 10.0`, `[1,1,1,1,1,1,1,2]` = `9/24`, 출시 불가)**: 정원 이끼 테이블과 크림 카드 톤은 어울리나(`세계관 2`), `04/08/12.png` `Best 0` vs 모달 `Best` 신뢰 붕괴·배면 `Undo` 활성·0수 타이머 선시작, `03.png` 스티키 헤더 HUD 침범, `07.png` 열 전체 노란 프레임과 타깃 차폐, `09/10.png` K 동일 해바라기·웨이스트 팬 가림, `01.png` 360px 힌트 절단·상단 크롬 과다·`Undo` 바로 옆 `No moves left` 항복 버튼 및 Draw-1/3·Hint 부재로 출시 불가.
- **3인 만장일치 5대 결함 (`3/3` 전원 공통 지적)**:
  1. **[치명] 종료 모달-HUD `Best 0` 불일치 + 배면 `Undo` 활성 잔존 + `0수` 타이머 선시작 (`01/04/08/12.png`)**: `Score 200/400/700` 종료 시 HUD `Best 0`과 모달 `Best 200/400/700`이 정면 충돌하고, 종료 오버레이 아래 `Undo`가 활성 상태로 남아 있으며, 0수 초기 화면부터 타이머가 선시작(`Time 0:01`)하고 종료 후에도 계속 증가함.
  2. **[치명] 모바일 스크롤 스티키 헤더 투과 겹침 (`03.png`)**: `360×740` 하단 스크롤 시 반투명 사이트 스티키 헤더가 2행 HUD 1행(`Score`/`Best`/`New deal`)을 그대로 투과·절단함.
  3. **[치명] 드래그 시 열 전체 초대형 노란 와이어프레임 박스 + 타깃 `2♣` 가림 (`07.png`)**: 드롭 힌트 테두리가 빈 탁자 바닥까지 열 전체를 둘러싸고, 끌린 카드가 놓을 타깃 카드(`2♣`)를 가려 착지 판단을 방해함.
  4. **[치명] 웨이스트 3장 팬 무늬 가림 + 모든 `K` 동일 노란 해바라기 흑/적 구분 상실 (`06/07/09/10/11.png`)**: 웨이스트 뒤 2장의 무늬가 겹쳐 가려지고, `K♠`·`K♦`·`K♥`·`K♣` 전원이 같은 노란 해바라기 일러스트라 흑/적 즉각 판독이 무너짐.
  5. **[치명] 상단 크롬 과다 · HUD `3+1→2+2` 재배치 · `Hint`/`Auto-complete`/`Draw 1·3`/`Replay` 부재 · `Undo` 옆 항복 버튼 (`01/05/08.png`)**: 모바일 2행 `76px` HUD와 2줄 `New deal`·3줄 긴 힌트가 첫 화면을 압박(`360` `15.5px` 절단)하고, 390 HUD가 `3+1→2+2`로 흔들리며, `Undo` 바로 옆에 무확인 `No moves left` 항복 버튼이 붙어 오탭 위험이 크고 클래식 핵심 편의 기능이 부재함.

---

## 4. 장부 8항목 기준 채점 — 3인 전원 완전 동일 `9 / 24`

> ※ 블라인드 8축 3/3 완전 동일 `[1, 1, 1, 1, 1, 1, 1, 2]`(합계 `9/24`)을 장부 8개 열(`첫 10초 | 조작감 | 손맛(피드백·사운드) | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관`)에 1:1 의미 대응시켜 **`[1, 1, 1, 1, 1, 1, 1, 2]` = `9 / 24`**로 기록한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`894602db`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `364~402ms`·7열 클론다이크 구조는 보이나, 진입 즉시 0수 타이머가 `0:01`로 선시작(`01/05/09/10.png`)하고, 모바일 `76px` 2행 HUD(`3+1` 비대칭·2줄 `New deal`)·긴 3줄 힌트(`360×740` `15.5px` 폴드 절단)·태블릿/데스크톱 콜드 `CLS`(`0.02106`/`0.00237`)가 첫인상을 저해함 (블라인드 3/3 전원 `1`). |
| 2. 조작감 | **1** | 드래그·탭·더블탭·Undo 기본 동작은 있으나, **보드 `onKeyDown`의 `Enter`/`Space` 버블링 하이재킹으로 `Undo`·태블로 카드·오버레이 `New deal` 키보드 활성화가 100% 차단**되고 스톡 뽑기로 오작동, `Ctrl+U` 미가드·화살표/`P` 미지원, UX #8 `New deal`/`N`/`No moves left` 무확인, `Undo` 바로 옆 항복 버튼 오탭 위험, `400ms` 쉴드 미달(`250ms`)/수동 종료 `0ms`(`40ms` 관통), `Round ended` 중 `U` 키 우회, 겹친 앞면 노출 `21px`(`19px` 압축) (블라인드 3/3 전원 `1`). |
| 3. 손맛(피드백·사운드) | **1** | Web Animations 카드 이동/뒤집기·`0-spin rAF`(`0/1500ms`)·`reduced-motion` 준수(`fly=0`, `.anim-float=0`)는 양호하나, **드래그 시 열 전체 초대형 노란 와이어프레임 박스와 타깃 `2♣` 가림(`07.png`)**, 탭 선택 시 합법 목적지 하이라이트 전무(`06.png`), 스톡 잔여 장수 시각 배지 부재, 종료 뒤에도 흐르는 타이머·활성 잔존 `Undo`로 마무리가 어긋남 (블라인드 3/3 전원 `1`). |
| 4. 읽기 쉬움 | **1** | 카드 앞면 빨강/검정 텍스트 대비(`4.54~14.49:1`)는 통과하나 **WCAG 2.1 + Machado CVD `17/47` 일반 FAIL · `19/47` CVD FAIL**(테라코타 뒷면 vs 이끼 탁자 `1.18:1`·Protan `1.06:1`/`ΔE76 3.4`, 빈 슬롯 점선 `2.81:1`, HUD 강조값 Deutan `4.45:1`, pill/Ghost 테두리 `1.44~1.46:1`, 비활성 `Undo` `2.56:1`, 오버레이 목표/순위 `3.99`/`4.10:1`), **웨이스트 3장 팬 무늬 가림(`06/07/11.png`)**, **모든 `K` 동일 노란 해바라기 흑/적 구분 약화(`09/10.png`)**, **`Round ended` HUD `Best 0` vs 모달 `Best 200/400/700` 모순(`04/08/12.png`)**, `03.png` 스티키 헤더 투과, `"6 of S"` 약자 `aria-label` (블라인드 3/3 전원 `1`). |
| 5. 난이도 곡선 | **1** | 순수 Klondike Draw-3 엔진은 안정적이나 **Draw-1 / Draw-3 모드 선택 부재**, 힌트(`Hint`)·안전 자동 승격·자동 교착(No moves) 감지·스톡 패스/남은 장수 안내가 전무해 입문자 진입 장벽과 막판 피로도가 높음 (블라인드 3/3 전원 `1`). |
| 6. 다시 하고 싶음 | **1** | 자연 3판 오류 `0/0`·`recordResult`→`stats:solitaire` 연동은 정상이나, **종료 모달-HUD `Best 0` 불일치(`localStorage null`)**, **승리 점수 시간/수 무관 고정 `7200`**, 같은 딜 재도전(`Restart deal`)·`View board` 복기·결과 공유 부재, 이중 코랄 `New deal` 경합으로 재도전 동기가 약함 (블라인드 3/3 전원 `1`). |
| 7. 모바일 390 | **1** | `overflowX: 0`·`390` 카드 폭 `45.6px`은 확보됐으나, **`390` `3+1→2+2` HUD 재배치(`05→08.png`)·`76px` 2행 HUD·2줄 `New deal`**, **`03.png` 스티키 헤더 투과 겹침**, **`360×740` 카드 폭 `42.8px < 44px` 및 힌트 `15.5px` 폴드 절단(`01.png`)**, `04.png` `more?` 고아 줄, `07.png` 드래그 와이어프레임·타깃 가림이 집중됨 (블라인드 3/3 전원 `1`). |
| 8. 세계관 | **2** | 카드 776으로 `GARDEN_PAPER_BOARD` 크림 종이 판·이끼 탁자·보태니컬 궁정 카드·테라코타 새싹 뒷면·`GameOverlay tone="cozy"`가 이미 편입되어 톤 방향은 양호하나, OS 3D 스피커(`🔊`)·`K` 4무늬 동일 해바라기·테라코타 뒷면 Protan `ΔE 3.4`·드래그 노란 와이어프레임·2행 잡동사니 HUD로 완성도가 미흡함 (블라인드 3/3 전원 `2`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, `9 → 18 / 24`, 저장 키·공용 셸 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:solitaire` 평문 양의 정수 `'max'`, `mergeRules.ts:33`, `recordResult('solitaire', { won })` → `stats:solitaire`, `leaderboard.ts:24`), `src/lib/games/solitaire/engine.ts` 기존 export 계약(`SUITS`, `TABLEAU_COLS`, `RANK_KING`, `RANK_ACE`, `isRed`, `color`, `suitIndex`, `mulberry32`, `dailySeed`, `makeDeck`, `shuffle`, `deal`, `createGame`, `canStackTableau`, `canGoFoundation`, `isValidRun`, `isWon`, `drawFromStock`, `wasteToTableau`, `wasteToFoundation`, `tableauToFoundation`, `tableauToTableau`, `autoToFoundation`, `canAutoFinish`, `score` 및 `engine.test.ts` 64건 호환), `RULES.md`, `package.json`, `e2e/` 기존 테스트에는 파괴적 변경이 없다. 새 `localStorage` 키는 **0개**다.

1. **[Ha] 정원 보태니컬 카드 테이블 완성(WCAG 2.1 + Machado CVD `0`실패 · 뒷면 Protan 분리 · `K` 흑/적 색각 구분 · 웨이스트 팬 무늬 가독성) · 1행 `44px` 고정 HUD(`compactHeader` + `newGameVariant="ghost"` + `loadingBox.ts:89` 콜드 CLS 0) · 모바일 스티키 헤더/360 폴드 절단 해소 · 정교한 드롭 타깃 강조**
   - **코드 근거**: `solitaireArt.tsx:30-36, 55-116, 134-170`, `GameSolitaire.tsx:742-749, 763-799, 853-871, 924, 976-984, 990-1016`, `loadingBox.ts:89`, `GameShell.tsx:57, 75, 104`, `GameButton.tsx:13, 28`, `GameOverlay.tsx:169, 209`, `OverlayScoreSubmit.tsx:62-63, 190` (WCAG/CVD `17/47`·`19/47` FAIL, 뒷면 vs 탁자 Protan `1.06:1`/`ΔE 3.4`, 빈 슬롯 `2.81:1`, `K` 동일 해바라기, 웨이스트 팬 무늬 가림, 2행 `76px` HUD & `3+1→2+2` 재배치, `360` `15.5px` 절단, `03.png` 스티키 투과, `07.png` 열 전체 노란 와이어프레임·타깃 가림, `768`/`1440` 콜드 CLS `0.02106`/`0.00237`, OS 3D `🔊`).
   - **수정 내용**: ① 포레스트 펠트·고대비 슬롯 점선(`≥3.0:1`)·색각 분리 카드 뒷면(Protan `≥3.0:1`, `ΔE ≥ 25`)·`K` 흑/적 색각 이중 부호화 + 4색 덱 토글·웨이스트 3장 팬 간격/모서리 배치를 개선해 **WCAG 2.1 + Machado CVD `0`실패** 및 무늬 즉각 판독 달성, ② `compactHeader` 1행 `44px` 고정 HUD + `newGameVariant="ghost"` + `loadingBox.ts:89` 정합 + 컴팩트 1줄 힌트로 **`360`/`390` 1행 HUD(`3+1→2+2` 점프 0)·`360` 힌트 절단 `0px`·4뷰포트 `CLS ≤ 0.001`** 달성, ③ 드롭 힌트를 열 전체 와이어프레임 대신 실제 착지 카드/슬롯 앵커 강조로 교체해 `2♣` 타깃 가림 해소 및 스톡 잔여 장수 배지 추가.
   - **사전 가설 Ha**: `세계관` **+1** (`2 → 3`) · `읽기 쉬움` **+1** (`1 → 2`) · `모바일 390` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`).

2. **[Hb] `Enter`/`Space` 버블링 하이재킹 제거 + 전역 단축키/수정자/`e.repeat`/화살표 탐색 · 첫 수 시작 & 종료/`blur`/`visibilitychange` 타이머 정지 · `400ms` 쉴드(일반/RM/수동종료 통합) · UX #8 확인 모달 & 항복 버튼 격리 · 종료 시 배면 `Undo` 비활성/차단 및 탭 선택 합법 대상 하이라이트**
   - **코드 근거**: `GameSolitaire.tsx:222, 233-242, 304-327, 388-430, 708-740, 805, 947, 976-984`, `solitaireFeel.ts:39` (`Enter`/`Space` 모든 보드 내 버튼 하이재킹, `Ctrl+U` 미가드, 0수 타이머 선시작·종료 후 계속 증가·`blur` 미정지, `250ms`/`0ms` 쉴드, UX #8 무확인, `Undo` 옆 항복 버튼·종료 중 배면 `Undo` 활성 및 `U` 키 우회, 탭 선택 합법 대상 표시 부재, `"6 of S"` 약자 `aria-label`).
   - **수정 내용**: ① 보드 `onKeyDown`이 자식 버튼 `Enter`/`Space`를 가로채지 않도록 수정해 `Undo`/카드/오버레이 `New deal` 키보드 활성화를 100% 복구하고, `ctrlKey`/`metaKey`/`altKey`/`isComposing`/`e.repeat` 가드·로빙 포커스/화살표 탐색·완전 수트명 `aria-label` 적용, ② 타이머를 첫 수에서 시작하고 `won || manuallyEnded || paused` 및 `blur`/`visibilitychange`에서 즉시 일시정지, ③ 일반·RM·수동종료 공통 `400ms` 오버레이 쉴드·UX #8 `New deal`/`No moves left` 확인 모달·종료 시 배면 `inert`/`Undo` 비활성(`U` 키 차단)·항복 버튼 위치 분리 및 탭 선택 시 합법 대상 하이라이트 제공(`0-spin rAF`·RM 0고착 유지).
   - **사전 가설 Hb**: `조작감` **+2** (`1 → 3`) · `손맛(피드백·사운드)` **+1** (`1 → 2`).

3. **[Hc] `Draw 1 / Draw 3` 모드 전환 · `Hint` & 교착 자동 감지 · `Best` HUD/모달/`localStorage` 100% 동기화 · `Restart same deal` · `View board` 복기 & 공유**
   - **코드 근거**: `GameSolitaire.tsx:336-353, 401-410, 1012`, `src/lib/games/solitaire/engine.ts:205-223, 339-354`, `registry.ts:1993` (Draw-3 단일 모드, Hint/교착 감지 부재, `Round ended` `Best` 허위 표기 vs `localStorage null`, `Restart deal`/`View board`/공유 부재).
   - **수정 내용**: ① `Draw 1` / `Draw 3` 모드 토글(기존 엔진 기본 `drawFromStock` 3장 호환 유지), 합법 수 `Hint` 강조 및 유효 수 0 자동 교착 알림을 도입, ② `Round ended` 모달에서 미저장 점수를 `Best`로 부풀리는 `Math.max(best, score)` 모순을 제거해 HUD === 모달 === `best:solitaire` 정합성 100% 확보(기존 평문 정수 `'max'` 저장 계약과 `engine.test.ts` 64건 유지, 새 `localStorage` 키 0), ③ 같은 딜 재도전(`Restart deal`)·`View board` 복기 토글·결과 요약/공유 제공.
   - **사전 가설 Hc**: `난이도 곡선` **+1** (`1 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+9** (장부 **`9 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[2, 3, 2, 2, 2, 2, 2, 3]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`4.07 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.2 / 10`**, 개선폭 **`Δ ≥ +3.1`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `solitaire` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·기존 엔진 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:solitaire` 평문 양의 정수 `'max'`, `mergeRules.ts:33`, `recordResult('solitaire', { won })` → `stats:solitaire`, `leaderboard.ts:24`), `src/lib/games/solitaire/engine.ts` 기존 export 시그니처 및 `engine.test.ts` 64건 호환, `RULES.md`, `package.json`, `e2e/` 기존 테스트 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트·엔진·팔레트 테스트 강화 선행 (`GameSolitaire.*.test.tsx`, `solitaire/engine.test.ts`, `solitaire/garden.test.ts`)**:
   - `Enter`/`Space` 자식 버튼 활성화·수정자/`e.repeat` 가드, 0수 타이머 정지·종료/`blur`/`visibilitychange` 타이머 동결, `400ms` 쉴드(일반/RM/수동종료), UX #8 확인 모달, 종료 중 배면 `Undo` 비활성 및 `U` 키 차단, HUD===모달===`best:solitaire` 동기화, `Draw 1/3`·`Hint`·교착 감지·`View board`, WCAG 2.1 + Machado CVD `0`실패가 기준본(`894602db`) 빨강 → 수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/check-routes.mjs && pnpm check:consistency --strict` 모순 0건, `solitaire` 전체 vitest·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts`·`loadingBox.test.ts` 통과 확인, UI·조작·연출이 바뀐 `/solitaire` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/solitaire.spec.ts`·`e2e/garden-frame.spec.ts`·`e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`·Machado CVD 전 유형 **0실패** + 4뷰포트(`360×740`·`390×844`·`768×1024`·`1440×900`) 1행 `44px` 고정 HUD(`3+1→2+2` 점프 `0px`, `360` 힌트 절단 `0px`, `overflowX === 0`, `CLS ≤ 0.001`) + `0-spin rAF`·`reduced-motion` `0`-고착 + 자연 3판 완주 오류 `0/0` + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.2 / 10`** (`Δ ≥ +3.1`) · 장부 **`9/24 → ≥18/24`** 목표 검증.
