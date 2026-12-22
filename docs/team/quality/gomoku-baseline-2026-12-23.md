# Gomoku (`gomoku`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`27e9d412f3574c11bae715809ecdec27a29b3832`** (`27e9d412` — PR #1000 리마스터 직전 기준본; 본 문서의 모든 소스 줄 번호와 실측 수치는 `27e9d412` 기준)
> 캡처 경로: `docs/team/quality/gomoku-baseline-2026-12-23/01.png` ~ `12.png` (12장) · 계측 로그 `docs/team/quality/gomoku-baseline-2026-12-23/gomoku-27e9d412-before-log.json` (로컬 정적 빌드 `out/` · `?ref=qa` · `/api/**` 204 목 · `baseUrl: "static-out-bundle"`)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-23.md`)**: `gomoku`는 최근 4일 지표에서 `12-20` **6위(`2명 / 2건`)**, `12-21` **6위(`2명 / 2건`)**, `12-22` **5위(`2명 / 2건`)**, `12-23` **전체 5위(`2명 / 2건`, 대상 90개 — 1~3위 `duplex`·`morse-relay`·`stackpot`은 오리지널, 4위 `freecell`은 기준 채점·리마스터 완료 제외이므로 현재 미점검 클래식 최상위 #1**, 차순위 클래식은 12위 `solitaire` `1명 / 2건`, `2026-12-23` 창 `2026-12-08 01:18 ~ 2026-12-22 01:18 UTC`, 표본 부족)를 기록했으며, 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과`·점수 등록 상위 표)**: 최근 4일 지표(`2026-12-20` ~ `2026-12-23`) 모두 상위 표 미등재(14일 누적 `2명 / 2건`).
- **기준값 판정**: `view 2`, `n = 2 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측·저장·리더보드 계약 확인 (`best:gomoku`·`stats:gomoku`·2인용 격리 정상, 난이도 무결성·시드 재사용 결함)**:
  - `src/components/GameRenderer.tsx:63, 304-305`가 `storageKey="best:gomoku"`를 전달하고, `src/components/games/GameGomoku.tsx:111-120`의 `bumpWins`가 vs-CPU 승리 시에만 `localStorage.setItem(storageKey, String(next))`로 누적 승수 정수를 저장하며(`src/lib/auth/mergeRules.ts:10, 34, 39` `'gomoku': 'max'`, `src/lib/leaderboard.ts:86, 92` `'gomoku': { label: 'Wins' }` / `hasLeaderboard('gomoku') === true`), `resolve`(`GameGomoku.tsx:123-139`)가 vs-CPU 종료 시에만 `recordResult(slug, { won: humanWon })`(`:136`)을 호출해 `stats:gomoku` 저장 및 `'win'`/`'lose'` 비콘(`src/lib/gameStats.ts:72-84`)을 전송하고 2인 로컬 대전(`mode === 'two'`, `:129-132`)은 `best:gomoku`와 `stats:gomoku`에서 격리한다(`src/lib/games/gameMeta.ts:142, 196` `isEndless('gomoku') === false`, `src/lib/gameStats.consistency.test.ts:20-44` 통과).
  - **기록·표시·공정성 결함 3건**: ① `changeDifficulty`(`GameGomoku.tsx:306-310`)가 대국 중에도 보드를 초기화하지 않고 난이도를 전환해 Easy/Medium/Hard 승수가 단일 평면 `Wins`에 혼재된다(`difficultySwitchMidGameKeepsBoard: true`). ② `2 Player` 모드 전환 시에도 vs-CPU 누적 `Wins 0` 배지가 HUD 좌상단에 고아로 남는다(`04.png`, `GameGomoku.tsx:461-466`). ③ `GameGomoku.tsx:740`의 무승부 오버레이가 `variant="lose"`로 하드코딩되어 있다.

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성·안전장치·모션·엔진 프로브 요약 (`27e9d412`, 프로덕션 `out/`)

- **자연 플레이 3판** (`naturalPlay`, 실 `Math.random`·실 `Date.now` · 100% 헤드리스 Playwright · `/gomoku?ref=qa` · `/api/**` 204 목):

| 판 ID | 뷰포트·모드 | 첫 준비(`firstReadyMs`) | 최종 착수 수 | 결과 | `best:gomoku` | 비고 (리로드·Undo·오버레이) | 콘솔 / 페이지 오류 |
|---|---|---:|---:|---|---|---|---|
| `nat-1-390-mobile-cpu-win` | `390×844` 터치 · vs CPU (Easy) | 779 ms | `91` | **승리 (`You win!`)** | `"1"` | `Wins` `1` → 리로드 후 `1` 유지 정상 | `0 / 0` |
| `nat-2-360-mobile-cpu-loss` | `360×740` 터치 · vs CPU (Hard) | 776 ms | `10` | **패배 (`Computer wins`)** | `null` | 오버레이 패널 `top 531.5 ~ bottom 731.5 (h 200px)` | `0 / 0` |
| `nat-3-1440-desktop-cpu-win` | `1440×900` 마우스 · vs CPU (Easy) + Undo | 768 ms | `85` | **승리 (`You win!`)** | `"1"` | `Undo` `6 → 4`수 1쌍 정상 복구 후 자연 승 | `0 / 0` |
| **요약** | 3뷰포트 3판 | 768~779 ms | **3/3 완주** | 승 2 · 패 1 검증 | 승리 시 `"1"` 저장·보존 | 별도 스토리지 프로브에서 `stats:gomoku` `{"plays":1,"wins":0}` 및 2P 격리 확인 | **총 `0 / 0`** |

- **조작·접근성·안전장치·모션·엔진 프로브 (`360×740`, `390×844`, `768×1024`, `1440×900`)**:
  - **[치명] 초대형 다중행 HUD (`150px` 5행 / `112px` 4행) · 모드 전환 `-76px` 보드 점프 · 4뷰포트 `<44px` 타깃 8건**:
    - `GameGomoku.tsx:348-399, 461-472`가 `GameShell`에 `compactHeader`를 쓰지 않고 3개 토글 그룹(`vs CPU|2 Player`, `Black|White`, `Easy|Medium|Hard`)을 전부 `headerExtra`에 배치해, `360×740`·`390×844`에서 헤더가 **`150px`(5행)**, `768×1024`·`1440×900`에서도 `max-w-lg` 내부 **`112px`(4행)**로 무너진다(`New Game` 버튼 `61.6×52px` 2줄 래핑).
    - `vs CPU` → `2 Player` 전환 시 헤더가 `150px → 74px`(`Δ -76px`, 모바일) / `112px → 44px`(`Δ -68px`, 태블릿·데스크톱)로 급축소되며 판 전체가 위로 뛴다(`02.png` vs `04.png`).
    - `360×740` 초기 화면에서 `Undo`(`bottom 775.5px > 740`)·힌트(`807.5px > 740`)가 첫 화면 밖으로 절단(`01.png`)되고, `1440×900`에서도 힌트(`929.4px > 900`)가 접힌 아래로 밀린다(`09.png`).
    - 전 4뷰포트에서 토글 7버튼 전부 높이 **`28px`**, `Undo` 버튼(`GameGomoku.tsx:751`) 높이 **`32px`**로 `44px` 미달 컨트롤 **`8개`**가 존재하며(`smallControlsCount: 8`), 15×15 격자 버튼은 `360px`에서 **`22.2×22.2px`**(`gridPitchPx: 22.19`), `390px`에서 **`24.1×24.1px`**(`gridPitchPx: 24.13`)에 불과하다.
  - **[치명] 터치·포인터 드래그 조준 잠금 함정 (`touchDragAimTrap`)**:
    - `GameGomoku.tsx:323-346`의 `onBoardPointerDown`이 `aimRef.current`에 최초 누름 좌표만 기록하고 `onPointerMove` 핸들러가 없어, `(6,6)`(`idx=80`)을 누른 뒤 `(6,9)`(`idx=83`)로 손가락을 옮겨 떼어도 조준이 `80`에 고정(`aimIgnoredPointerMove: true`)되고 **`(6,6)`에 강제 착수**된다(`placedAtDownCellInsteadOfUp: true`).
  - **[치명] 키보드 보드 탐색 불능(225 탭 스톱) · 수정자 키 미가드 · 토글 `:focus-visible` `0/7` · 배면 `inert` 부재 (`keyboardAndFocus`)**:
    - 15×15 셀이 roving `tabIndex` 없이 **`tabbableCellsInBoard: 225`**로 노출되고 화살표 키 탐색을 지원하지 않는다(`arrowRightMovedFocus: false`).
    - `GameGomoku.tsx:352-394` 토글 7버튼 전부 `focus-visible:ring-*` 클래스가 `0개`다(`toggleButtonsWithFocusVisibleRing: 0`).
    - `GameGomoku.tsx:275-292`의 전역 `keydown`에 `ctrlKey`/`metaKey`/`altKey`/`isComposing`/`e.repeat` 가드가 없어 **`Ctrl+N`이 판을 즉시 초기화(`ctrlNTriggeredRestart: true`)**, **`Ctrl+U`가 무르기를 발동(`ctrlUTriggeredUndo: true`)**한다.
    - 결과 오버레이 개방 중에도 배면 보드에 `inert`/`aria-hidden`이 적용되지 않는다(`boardInertWhenOverlayOpen: false`).
  - **[치명] UX #8 무확인 파괴 (`ux8ResetConfirm`) · `400ms` 쉴드 미달(`250ms`, `overlayShield400ms`) · `blur`/`visibilitychange` 미처리**:
    - 진행 중 `New Game` 1클릭(`confirmDialogCount: 0`, `resetImmediatelyWithoutConfirm: true`) 및 `2 Player`/`White` 전환(`modeToggleWipesWithoutConfirm: true`) 시 확인 없이 즉시 보드를 초기화한다(`GameGomoku.tsx:207-223, 294-305`).
    - `endReveal.ts:16`의 `RESULT_ARM_MS`가 **`250ms`**로 400ms 기준에 못 미쳐 오버레이 마운트 후 **`358ms`** 클릭이 즉시 관통·닫힘(`passedThroughBefore400ms: true`)되었고, 1000ms 승리 연출 지연 중 `N` 키 입력 시 즉시 판이 초기화된다(`nKeyWipesDuringRevealDelay: true`).
    - `GameGomoku.tsx:162-176`은 `blur`/`visibilitychange` 리스너가 없어 탭 숨김 중에도 CPU가 백그라운드 착수한다(`cpuPlayedWhileTabHidden: true`). 단 `requestAnimationFrame` 루프를 쓰지 않아 `rafIdleSpin`은 초기·플레이·종료 후 모두 **`0 / 1500ms`**(`zero-spin` 충족)다.
  - **[치명] `prefers-reduced-motion: reduce`에서 `Wins` `+1` 영구 고착 + `<Confetti>` 캔버스 마운트 (`reducedMotion`)**:
    - `GameGomoku.tsx:463`이 `float: true`(`'above'` 미사용)를 전달해 `GameShell.tsx:44-52`의 모션 축소 우회(`float === 'above'`)를 타지 못하며, `onAnimationEnd`(`GameShell.tsx:83`) 미발화로 승리 후 `1200ms` 경과 시점에도 **`.anim-float` `+1`이 `Wins 1` 숫자 위에 겹쳐 영구 고착**된다(`stuckAnimFloatCount: 1`, `12.png`). 승리 오버레이에서도 `GameOverlay.tsx:157`의 `<Confetti>` 캔버스 `1개`가 마운트된다(`confettiCanvasMountedCount: 1`; 단 `sparkleCount: 0`, `petalCount: 0`, `winLineDashOffset: "0"`은 정상).
  - **[치명] `restart()` 시드 미갱신 (`storageAndSeedDeterminism`) & 1-ply 휴리스틱 AI 무승부 폭증·난이도 변별력 붕괴 (`engineProbe`)**:
    - `GameGomoku.tsx:248`의 `seedRef.current`가 마운트 시 1회만 생성되고 `restart()`(`:207-223`)에서 갱신되지 않아, `New Game` 3회 연속 같은 수 `(8,8)`에 CPU가 **`[127, 127, 127]` 동일 수만 반복**한다(`restartReusesSameSeed: true`).
    - `src/lib/games/gomoku/engine.ts:278-328` 30판 자가 대국 실측: **`Hard(B) vs Easy(W)` = 19승 8패(Easy 27% 승!) 3무(평균 71.3수)**, `Easy(B) vs Hard(W)` = 6승 14패 10무(평균 110.5수), `Hard vs Medium` = 10승 7패 **13무(43%, 평균 142.2수)**, **`Hard vs Hard` = 7승 9패 14무(47%가 225수 무승부, 평균 151.5수)**, `Medium vs Medium` = 4승 10패 **16무(53%, 평균 149.8수)**. `Easy`조차 `defW=0.5 × shapeValue(4,2)=5000 >> jitter 400`이라 모든 열린 3/4을 방어해 85~91수 장기전을 유발한다.

- **결정적 장면 캡처 12장** (`docs/team/quality/gomoku-baseline-2026-12-23/01.png` ~ `12.png`, `27e9d412`, `IHDR`/`IDAT`/`IEND` 클린 청크 전용 · 메타데이터 청크 `0건` · 12/12 SHA-256 일치 · 오류 `0/0`):

| 파일 | 뷰포트 (PNG 해상도 · 크기) | HUD (`w×h` · 행) | 보드 (`w×h` · 피치) | 장면 설명 | SHA-256 |
|---|---|---|---|---|---|
| `01.png` | `360×740` (`360×740` · `91,790 B`) | `328×150` (5행) | `344×344` (`22.19px`) | 모바일 360 콜드 초기 진입: 150px 5행 HUD, 2줄 `New Game`, `Undo`(`775.5px`)·힌트(`807.5px`) 하단 절단, 무좌표 15×15 보드 | `d5f35999a984b0682d78a26a808371e83da90dc3713b746207191a70ebb1a719` |
| `02.png` | `390×844` (`390×844` · `103,134 B`) | `358×150` (5행) | `374×374` (`24.13px`) | 모바일 390 콜드 초기 진입: 150px 다중행 HUD, 28px 토글 7개·32px `Undo`(`<44px` 8건), OS 3D 스피커(`🔊`)·손가락(`👆`) | `f486572258583745196e460fbce8fda0ef0fc46d7703d70e8a6744455e1d0f36` |
| `03.png` | `390×844` (`390×844` · `108,661 B`) | `358×150` (5행) | `374×374` (`24.13px`) | 모바일 390 vs CPU Easy 중반(`Moves 6`, 흑 3·백 3 총 6돌): `Undo` 활성, 보이는 직전 수 `gm-ripple`·중앙 점 미표시 | `a4ab74a68c8197b02f52be23bd247ad2b1890cd5fdd9804df0d6eee282db3396` |
| `04.png` | `390×844` (`390×844` · `103,582 B`) | `358×74` (2행) | `374×374` (`24.13px`) | 모바일 390 `2 Player` 전환: 헤더 `150 → 74px` (`-76px`) 급축소로 보드 상향 점프, 2인용 무관 고아 `Wins 0` 잔류 | `b36ed608295b6288cb83060dc1351f883f610485f0227354e5381e1238be8e88` |
| `05.png` | `390×844` (`390×844` · `116,970 B`) | 스티키 투과 겹침 | `374×374` (`24.13px`) | 모바일 390 스크롤(`scrollY=320`): 반투명 스티키 헤더 뒤 `Easy/Medium/Hard` 투과 겹침, `03.png`(미표시)와 달리 우측 백돌 위 확장 중인 `gm-ripple`·중앙 직전 수 점 노출, 하단 `Undo`/힌트/Play Next | `41fb5a40b47359f1fe84b29599a106745a8739ac5d76fce54c00615d522e3734` |
| `06.png` | `390×844` (`390×844` · `93,273 B`) | `358×150` (5행) | `374×374` (`24.13px`) | 모바일 390 vs CPU 승리(`Moves 91`·`Wins 1`): 노란 가로 5목선은 코지 `peek` 오버레이 아래에 완전 노출(`overlayOverlapsWinLine=false`), 단 `View board` 부재 및 하단 `ResultStrip` 입력창 절반 절단 | `0d20b923f50c45ebdceb7b2e9d529973025e9ddc3fc461c36a158e495b504b66` |
| `07.png` | `360×740` (`360×740` · `73,393 B`) | `328×150` (5행) | `344×344` (`22.19px`) | 모바일 360 vs CPU Hard 패배(`Moves 10`): 1행 외곽 흑돌이 나무 틀 경계 침범/이탈, 산호 5목선 + 좁은 360×740 `Computer wins` 오버레이 | `46d9011ad3ded1872c6d7abd4214bed2d6dc372fcef8d852e89ffaaba62241fb` |
| `08.png` | `768×1024` (`768×1024` · `153,960 B`) | `512×112` (4행) | `512×512` (`33.03px`) | 태블릿 768 콜드 초기 진입: `max-w-lg` 내부 112px 4행 HUD, 2줄 `New Game`, `28px` 토글·`32px` `Undo` | `ebe8e7974d0b46858c82e0a9e66db852f0961b8b726c2ec9b998f7c05be5dd81` |
| `09.png` | `1440×900` (`1440×900` · `162,236 B`) | `512×112` (4행) | `512×512` (`33.03px`) | 데스크톱 1440 콜드 초기 진입: 넓은 화면에도 `max-w-lg` 112px 다중행 HUD·2줄 `New Game`, 하단 힌트(`929.4px`) 뷰포트 절단, 무좌표 보드 | `9b65ea58f9f7733944334e0fa6a173a712268fd7ce03f1d660d242afed2ddb80` |
| `10.png` | `1440×900` (`1440×900` · `177,017 B`) | `512×112` (4행) | `512×512` (`33.03px`) | 데스크톱 1440 중반(`Moves 6`): 대각선 흑/백 전개 + 50% 알파 저대비(`1.96:1`) 호버 고스트 돌 | `982aedacac4d5e1f2955304d9b1b324f02ad5e57e14b8f6afb64a8b7bc8d7101` |
| `11.png` | `1440×900` (`1440×900` · `182,339 B`) | `512×112` (4행) | `512×512` (`33.03px`) | 데스크톱 1440 vs CPU 승리(`Moves 85`·`Wins 1`): `You win!` 코지 오버레이가 수직 승리 5목선 하단 돌 2개를 직접 가림, 85수 장기전 | `7f332fd39749b0471f15e00d7d4f924d0738fddad94c3232381dd1dc574dff02` |
| `12.png` | `390×844` (`390×844` · `90,887 B`) | `358×150` (5행) | `374×374` (`24.13px`) | 모바일 390 `prefers-reduced-motion: reduce` 승리(`Moves 67`·`Wins 1`): **`Wins 1` 위 `.anim-float` `+1` 영구 고착 충돌**, 승리 5목선 상단 차폐, 하단 입력창 절단 | `f8b727b550977ebe23f731205c8dacaa0c4821a6a01d33babe7494a198cb6557` |

- **4뷰포트 레이아웃·CLS 및 WCAG 2.1 + Machado (2009) CVD 전수 감사 (`27e9d412`, `gomoku-27e9d412-before-log.json` 기준)**:
  - **4뷰포트 실측 (`overflowX = false`, 콜드 `CLS = 0`, 콘솔/페이지 오류 `0/0`, `gardenBoardAttr = "paper"`)**:
    - `360×740` (`firstReadyMs: 773`): HUD `328×150`(5행) → 2P `74px`(`Δ -76px`), 보드 `344×344`(`bottom 731.5`), `Undo` `775.5px`(절단), 힌트 `807.5px`(절단), 격자 피치 `22.19px`, `<44px` 컨트롤 `8건`.
    - `390×844` (`firstReadyMs: 776`): HUD `358×150`(5행) → 2P `74px`(`Δ -76px`), 보드 `374×374`(`bottom 741.5`), `Undo` `785.5px`, 힌트 `817.5px`, 격자 피치 `24.13px`, `<44px` 컨트롤 `8건`.
    - `768×1024` (`firstReadyMs: 768`): HUD `512×112`(4행) → 2P `44px`(`Δ -68px`), 보드 `512×512`(`bottom 845.4`), `Undo` `889.4px`, 힌트 `921.4px`, 격자 피치 `33.03px`, `<44px` 컨트롤 `8건`.
    - `1440×900` (`firstReadyMs: 769`): HUD `512×112`(4행) → 2P `44px`(`Δ -68px`), 보드 `512×512`(`bottom 853.4`), `Undo` `897.4px`, 힌트 `929.4px`(절단), 격자 피치 `33.03px`, `<44px` 컨트롤 `8건`.
  - **WCAG 2.1 + Machado (2009) CVD 전수 감사 (`46` 활성 쌍 + 비활성 참고 1쌍 — 일반 시력 `17/46` FAIL · CVD 포함 `19/46` FAIL)**:

| 대상 쌍 (근거 `27e9d412`) | 유형 (기준) | 색 (`fg` / `bg`) | Normal / Protan / Deutan / Tritan | 판정 |
|---|---|---|---|---|
| `Overlay goal hint` (`GameOverlay.tsx:169`) | text (`4.5`) | `#a0561b` / `#f3d9aa` | **`3.99 / 4.48 / 3.73 / 3.99`** | 전 유형 FAIL |
| `HUD Stat value (Wins/Moves)` (`GameShell.tsx:72-78`) | text (`4.5`) | `#b3431f` / `#fff0d9` | `5.01` / `6.26` / **`4.42`** / `4.97` | Deutan FAIL |
| `HUD Stat / Mute / Toggle border (ink 22%)` (`GameShell.tsx:57,102`, `GameGomoku.tsx:350,366,382`, `globals.css:1522`) | ui (`3.0`) | `#dbc0a6` / `#ffe6cc` (`#fff0d9`) | **`1.44~1.55 / 1.46~1.58 / 1.44~1.53 / 1.41~1.53`** | 전 유형 FAIL (4쌍) |
| `Toggle group bg vs paper top` (`GameGomoku.tsx:350`) | ui (`3.0`) | `#fff3dc` / `#ffe6cc` | **`1.10 / 1.11 / 1.08 / 1.11`** | 전 유형 FAIL |
| `White stone swatch on inactive toggle` (`GameGomoku.tsx:377`) | ui (`3.0`) | `#f7f0e2` / `#fff3dc` | **`1.03 / 1.03 / 1.03 / 1.02`** | 전 유형 FAIL |
| `Black stone swatch on active toggle` (`GameGomoku.tsx:377`) | ui (`3.0`) | `#2a2420` / `#b3431f` | **`2.73 / 2.17`** / `3.09` / **`2.70`** | N/P/T FAIL |
| `Wood frame vs paper` (`gomokuArt.tsx:20`) | ui (`3.0`) | `#dcae74` / `#fffaf0` | **`1.95 / 2.08 / 1.88 / 1.96`** | 전 유형 FAIL |
| `Black stone highlight vs SOIL_HI` (`gomokuArt.tsx:28`) | ui (`3.0`) | `#6a625a` / `#a3754b` | **`1.48 / 1.38 / 1.55 / 1.48`** | 전 유형 FAIL |
| `White stone rim vs SOIL_HI` (`gomokuArt.tsx:29`) | ui (`3.0`) | `#ece1ca` / `#a3754b` | `3.11` / `3.35` / **`2.97`** / `3.13` | Deutan FAIL |
| `Hover ghost Black / White (50% alpha)` (`GameGomoku.tsx:525`) | ui (`3.0`) | `#664c36`·`#cdb296` / `#a3754b` | **`1.96 / 1.89 / 2.02 / 1.95`** · **`2.00 / 2.10 / 1.94 / 2.01`** | 전 유형 FAIL (2쌍) |
| `Aim ghost Black / White (70% alpha)` (`GameGomoku.tsx:652-653`) | ui (`3.0`) | `#4e3c2d`·`#decbb5` / `#a3754b` | **`2.59 / 2.45 / 2.68 / 2.59`** · **`2.56 / 2.73 / 2.47 / 2.57`** | 전 유형 FAIL (2쌍) |
| `Win line Mine / CPU direct vs SOIL_HI` (`gomokuArt.tsx:154`) | ui (`3.0`) | `#ffd966`·`#ff8a6a` / `#a3754b` | **`2.95`** / `3.03` / **`2.90 / 2.78`** · **`1.75 / 1.59 / 1.83 / 1.57`** | FAIL (2쌍) |
| `Cell focus-visible ring vs White stone` (`GameGomoku.tsx:520`) | ui (`3.0`) | `#fff3dc` / `#f7f0e2` | **`1.03 / 1.03 / 1.03 / 1.02`** | 전 유형 FAIL |
| *(참고)* `Disabled Undo (opacity-50)` (`GameGomoku.tsx:751`, `GameButton.tsx:28`) | text-disabled | `#ecc8b2` / `#d99e88` | `1.46 / 1.54 / 1.43 / 1.47` | 비활성 저가독 |

    - **색각 변별(`ΔE76`)**: 흑돌↔백돌(`80.38`, P `80.33`, D `80.17`, T `80.07`)은 우수하나, **백돌(`#f7f0e2`)↔조준선(`#fff3dc`) `ΔE 5.10`(Tritan `1.49`)**, **흑돌(`#2a2420`)↔고랑(`#2e1c0c`) `ΔE 11.04`(Protan `9.33`)**, **승리 선 내 줄(`#ffd966`)↔CPU 줄(`#ff8a6a`) Deutan `ΔE 24.81`**(일반 `50.68` 대비 절반 하락, 패턴/아이콘 이중 부호화 부재)로 약점이 존재한다.
    - **통과 핵심 (`27/46`)**: 본문/힌트(`6.28:1`), 비활성 토글 텍스트(`5.95:1`), 활성 토글·CTA 텍스트(`5.11:1`, D `4.50`), `Thinking…` 배지(`9.24:1`), 오버레이 제목(`7.40~9.24:1`), `Next` 버튼(`9.59:1`), 흑돌 본체/흙(`3.40~3.79:1`), 백돌 본체/흙(`3.56~3.97:1`), 고랑/흙(`3.62~4.04:1`), 직전 수 점(`8.95~13.93:1`), 승리 선 vs 짙은 잉크 하부 띠(`7.06~11.94:1`).

- **코드 핵심 줄 번호 (`git show 27e9d412:<path>`, Before 커밋 `27e9d412` 기준) 및 카피·자동 게이트 대조**:
  - 저장·병합·계측·메타·리더보드: `src/components/GameRenderer.tsx:63, 304-305`, `src/components/games/GameGomoku.tsx:111-139` (`bumpWins`·`resolve` — vs-CPU 전용 `best:gomoku`·`recordResult`, 2P 격리), `src/lib/auth/mergeRules.ts:10, 34, 39` (`max`), `src/lib/leaderboard.ts:86, 92` (`hasLeaderboard === true`), `src/lib/games/gameMeta.ts:142, 196` (`isEndless === false`), `src/lib/gameStats.ts:72-84`, `src/lib/gameStats.consistency.test.ts:20-44`.
  - 엔진·UI 결함 지점: `src/lib/games/gomoku/engine.ts:75-93` (`walk` 연속 칸만 집계), `:103-130` (`checkWin`·`makesFive`), `:211-245` (`shapeValue`·`patternValue`·`strongAxes`), `:278-328` (`aiMove` 1-ply 휴리스틱·`Easy` `defW=0.5`/`jitter=400`); `src/components/games/GameGomoku.tsx:130, 134, 151-152, 191` (WebAudio 5종 `move`/`tick`/`error`/`win`/`lose`), `:162-176` (`scheduleCpu` `blur`/`visibilitychange` 미처리), `:207-223` (`restart` UX #8 무확인·`seedRef` 미갱신), `:248` (`seedRef` 마운트 1회 초기화), `:275-292` (전역 `keydown` 수정자·`e.repeat` 미가드·화살표 미지원), `:294-310` (`changeMode`·`changeColor` 무확인 초기화, `changeDifficulty` 중도 무리셋 전환), `:314` (`useEndReveal` `RESULT_DELAY_MS = 1000`), `:323-346` (`onBoardPointerDown`/`onBoardClick` — `onPointerMove` 부재로 드래그 조준 잠금), `:348-399` (`controls` 3개 토글 그룹 `px-2 py-1` 28px·`:focus-visible` 0/7·`:377` 소형 돌 스와치), `:402-405` (`seatClass`·`boardBoxClass`·`boardFrame`), `:456` (`resultPeek` `46%`/`3%`), `:461-472` (`GameShell` `compactHeader` 미사용·`:463` `float: true` RM `+1` 고착·2P `Wins` 잔류), `:520-527` (셀 `focus-visible:ring-[#fff3dc]` 백돌 `1.03:1`·호버 `opacity-50`), `:531-541` (`gm-ripple`), `:595-606` (직전 수 점), `:642-658` (조준 십자선·70% 고스트), `:691-703` (`Thinking…`), `:709-745` (`armGuard`·`GameOverlay tone="cozy" compact peek noBoard`·`:740` 무승부 `variant="lose"`), `:750-760` (`Undo` `32px`·`ResultStrip`); `src/components/games/gomokuArt.tsx:17-30, 62, 154` (`SOIL_HI`/`SOIL_LO`/`WOOD_HI`/`FURROW`/`STONE`/`FRAME=0.3`/`WIN_LINE`), `src/components/games/gomokuFeel.ts:14, 34` (`RESULT_DELAY_MS=1000`, `EDGE_UNITS=0.75`), `src/components/games/endReveal.ts:14, 16, 80` (`RESULT_ARM_MS=250`), `src/components/game-shell/GameShell.tsx:44-52, 57, 61-78, 83, 95-106, 211`, `src/components/game-shell/GameOverlay.tsx:157, 160-165, 169, 177-178, 189-191`, `src/components/game-shell/GameButton.tsx:28`, `src/components/games/ResultStrip.tsx:108`, `src/app/globals.css:1515-1541`, `src/lib/games/gardenRollout.ts:109, 230`, `src/lib/games/loadingBox.ts:99`, `src/lib/games/registry.ts:2284-2310`, `src/lib/games/gameIntros.ts:165`, `src/lib/games/objectives.ts:79`.
  - **카피 ↔ 코드 대조 (`consistency.mjs --strict` 모순 0)**: `registry.ts:2284-2310`·`gameIntros.ts:165`·`objectives.ts:79`의 15×15 규칙·vs CPU 3난이도·2인 로컬 설명은 엔진과 일치하나, `registry.ts:2306`의 `"plays a real game"` 대비 실제 AI는 1-ply 휴리스틱으로 `Hard vs Hard` 47%가 225수 무승부에 빠지고 `Easy`가 `Hard`를 27% 이기는 역전이 발생한다.
  - **자동 게이트 현황 (`27e9d412`)**: `vitest` 5파일 **73/73 통과**(`gomoku/engine.test.ts` 34, `gomokuFeel.test.ts` 13, `GameGomoku.feel.test.tsx` 6, `GameGomoku.test.tsx` 2, `scripts/metrics-unscored-rank.test.mjs` 18), `pnpm build` 성공(`325/325`쪽), `node scripts/check-routes.mjs` (118게임+54허브 OK), `pnpm check:consistency --strict` **`게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`**. `e2e/smoke.spec.ts:1000-1003`와 `e2e/gomoku.spec.ts`는 390/1366 기본 대비·오착만 검사해 150px 5행 HUD·-76px 모드 점프·28px 토글·드래그 조준 함정·225 탭 스톱·`Ctrl+N`/`U`·UX #8·250ms 쉴드·RM `+1` 고착·`restart()` 시드 재사용·승리 5목 차폐·WCAG/CVD 19/46 실패를 미검출한다.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`gm-blind-1-1223`, `gm-blind-2-1223`, `gm-blind-3-1223`)에게 **익명 PNG 12장(격리 블라인드 번들, PNG `IHDR`/`IDAT`/`IEND` 클린 청크 전용 · 메타데이터 0건 · 12/12 SHA-256 일치)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫10초 | 조작감 | 손맛·피드백 | 읽기쉬움 | 난이도·깊이 | 재플레이 | 모바일390 | 세계관·브랜드 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `gm-blind-1-1223` | **3.6** | 출시 불가 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 2 | 8 |
| `gm-blind-2-1223` | **4.2** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 2 | 9 |
| `gm-blind-3-1223` | **3.8** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 2 | 9 |
| **집계** | **평균 `3.87` · 중앙값 `3.80` · 편차 `0.6 ≤ 2.0` (3/3 만장일치 출시 불가)** | **출시 불가** | **3/3 전원 `1`** | **3/3 전원 `1`** | **3/3 전원 `1`** | **중앙값 `1`** *(0·1·1)* | **3/3 전원 `1`** | **3/3 전원 `1`** | **3/3 전원 `1`** | **3/3 전원 `2`** | **항목별 중앙값 합계 `9 / 24`** *(개별 `8·9·9`, 합계 중앙값 동일 `9 / 24`)* |

- **3인 개별 핵심 지적 요약**:
  - **`gm-blind-1-1223` (`3.6 / 10.0`, `[1,1,1,0,1,1,1,2]` = `8/24`, 출시 불가)**: 정원 목재/흙 톤은 양호(`세계관 2`)하나, `11/12.png` 승리 모달이 5목 라인을 직접 가리고 `View board`가 없으며, 모바일 `150px` 5행·데스크톱 `112px` HUD 벽이 전 해상도 첫 화면의 턴·`Undo`·리더보드 입력창을 절단하고, `05.png` 스티키 헤더 투과 겹침·`07.png` 1행 외곽 돌 프레임 이탈·`12.png` `Wins 1` 위 `+1` 충돌로 읽기 쉬움 `0`점 판정.
  - **`gm-blind-2-1223` (`4.2 / 10.0`, `[1,1,1,1,1,1,1,2]` = `9/24`, 출시 불가)**: 정원 보드 팔레트는 통일감이 있으나(`세계관 2`), 모바일 15×15 `~22~24px` 초소형 교차점에 정밀 착수 보조(확대/2단계 확인)가 없고, `02→04.png` 2P 전환 `-76px` 보드 점프와 2P 고아 `Wins 0`, `03 vs 05.png` 직전 수 마커 불일치, `11/12.png` 승리 5목 차폐 및 `06/12.png` 하단 입력창 절단, OS 3D 스피커(`🔊`) 이질감으로 출시 불가.
  - **`gm-blind-3-1223` (`3.8 / 10.0`, `[1,1,1,1,1,1,1,2]` = `9/24`, 출시 불가)**: 종이 정원 나무 틀 방향은 맞으나(`세계관 2`), 5행 모바일 HUD와 4행 데스크톱 HUD가 보드 위 공간을 과점해 `360`/`1440` 힌트·`Undo`가 잘리고, `11/12.png` 결과 모달의 5목 가림, `05.png` 스티키 헤더 투과, `07.png` 상단 행 돌 프레임 이탈, `12.png` `+1` 숫자 충돌, 무좌표 보드·28px 소형 토글로 출시 불가.
- **3인 공통 치명 결함 TOP 5**:
  1. **[치명] 승리 모달 5목 라인 차폐 + `View board` 불가 (`11/12.png`)**: 결과 카드가 승리 5목 돌·선 일부를 직접 덮고(`11.png` 수직 5목 하단 2돌·`12.png` 대각선 5목 상단 돌; 참고로 `06.png` 가로 5목은 모달 아래 노출되나 `View board` 토글 부재) 보드만 다시 보는 토글이 없어 결승 수 복기가 불가능함.
  2. **[치명] 모바일 `150px` 5행 / 데스크톱 `112px` HUD 벽 · 전 해상도 절단 · 2P `-76px` 점프 (`01/02/04/06/09.png`)**: 3개 토글 그룹과 2줄 `New Game`이 상단을 점령해 `360` `Undo`/힌트·`1440` 힌트·`390` 종료 리더보드 입력창을 자르고 모드 전환 시 보드가 `-76px` 뜀.
  3. **[치명] 모바일 15×15 `22~24px` 초소형 교차점 정밀 착수 보조 부재 · 드래그 조준 잠금 함정 · 직전 수 마커 불일치 (`03 vs 05.png`)**: 확대/드래그-추적/확인 착수 없이 `pointerdown`에 조준이 고착되어 손가락 보정이 불가능하며, `gm-ripple` 잔상으로 `03`/`05.png` 직전 수 표식이 들쭉날쭉함.
  4. **[치명] 시각 깨짐 3종 — 스티키 헤더 투과 겹침(`05.png`) · 1행 외곽 돌 프레임 이탈(`07.png`) · `Wins` `+1` 숫자 충돌(`12.png`)**: 스크롤 시 헤더 뒤 토글이 겹쳐 보이고, 1행 외곽 돌이 나무 틀 경계를 넘어가며, `reduced-motion`에서 `+1`이 `Wins 1` 위에 영구 고착됨.
  5. **[치명] 접근성·안전장치·AI·대비 결함 다발**: 225 탭 스톱·화살표 미지원·`Ctrl+N/U` 미가드·UX #8 무확인 리셋·`250ms` 쉴드·`restart()` 시드 재사용·`Hard vs Hard` 47% 무승부·WCAG/CVD `19/46` 실패·2P 고아 `Wins 0`·OS 3D 스피커(`🔊`).

---

## 4. 장부 8항목 기준 채점 — 항목별 중앙값 합계 `9 / 24` *(개별 `8·9·9`, 합계 중앙값 동일 `9 / 24`)*

> ※ 블라인드 8축 중앙값 `[1, 1, 1, 1, 1, 1, 1, 2]`(합계 `9/24`)을 장부 8개 열(`첫 10초 | 조작감 | 손맛(피드백·사운드) | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관`)에 1:1 의미 대응시켜 **`[1, 1, 1, 1, 1, 1, 1, 2]` = `9 / 24`**로 기록한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`27e9d412`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 콜드 `CLS 0`·첫 준비 `768~779ms`·15×15 바둑판은 인지되나, 진입 즉시 모바일 `150px` 5행 / 데스크톱 `112px` 4행 HUD 벽과 2줄 `New Game`(`61.6×52px`)이 시선을 막고 `360×740` `Undo`/힌트·`1440×900` 힌트가 첫 화면 밖으로 절단됨 (`01/02/08/09.png`, 블라인드 3/3 전원 `1`). |
| 2. 조작감 | **1** | `nearestPoint`·`Undo`는 있으나 **드래그 조준 잠금 함정(`onPointerMove` 부재로 `(6,6)→(6,9)` 드래그 시 `(6,6)` 강제 착수)**, 모바일 `22.2~24.1px` 초소형 교차점 정밀 착수 보조 부재, 225 탭 스톱·화살표 키 미지원·토글 `:focus-visible` `0/7`, `Ctrl+N/U` 미가드, UX #8 무확인 리셋, `250ms` 쉴드(`358ms` 관통)·지연 중 `N` 키 초기화, 배면 `inert` 미처리, `blur`/`visibilitychange` CPU 미정지, `<44px` 컨트롤 8건 (블라인드 3/3 전원 `1`). |
| 3. 손맛(피드백·사운드) | **1** | WebAudio 5종(`move`/`tick`/`error`/`win`/`lose`)·흙 고리/알갱이·`0-spin rAF`(`0/1500ms`)는 동작하나, **`prefers-reduced-motion: reduce`에서 `Wins` `+1` 영구 고착(`stuckAnimFloatCount: 1`, `12.png`) + `<Confetti>` 캔버스 1개 잔존**, `03 vs 05.png` 직전 수 마커 불일치, `11/12.png` 승리 5목 차폐 오버레이로 결승 손맛이 반감됨 (블라인드 3/3 전원 `1`). |
| 4. 읽기 쉬움 | **1** | **WCAG 2.1 + Machado CVD `17/46` 일반 FAIL · `19/46` CVD FAIL**(`Overlay goal hint` `3.99/3.73:1`, `HUD Stat value` Deutan `4.42:1`, `--border` `1.44~1.55:1`, White/Black 스와치 `1.03/2.73:1`, 백돌 포커스 링 `1.03:1`, 호버/조준 고스트 `1.96~2.59:1`, 흰 돌 rim Deutan `2.97:1`, 승리 선 내/CPU Deutan `ΔE 24.81`), 보드 좌표(`A–O`/`1–15`) 전무, `05.png` 스티키 헤더 투과 겹침, `07.png` 1행 돌 프레임 이탈, `12.png` `+1` 숫자 충돌, `04.png` 2P 고아 `Wins 0` (블라인드 중앙값 `1`: `0·1·1`). |
| 5. 난이도 곡선 | **1** | 15×15 자유 규칙·3단계 토글은 있으나 **1-ply 휴리스틱 AI가 `Hard vs Hard` 47%(14/30) 225수 무승부(평균 151.5수), `Hard(B) vs Easy(W)` Easy 27% 승(8/30)**로 난이도 변별력이 붕괴했고, `Easy`도 모든 열린 3/4을 방어해 85~91수 장기전을 유발하며, 중도 난이도 전환 시 리셋 없이 승수에 혼입됨 (블라인드 3/3 전원 `1`). |
| 6. 다시 하고 싶음 | **1** | 자연 3판 오류 `0/0`·`best:gomoku` 리로드 보존·`stats:gomoku`·2P 격리는 정상이나, **`restart()`가 `seedRef`를 미갱신해 연판 `[127, 127, 127]` 동일 응수 반복**, 승리 모달의 5목 가림(`11/12.png`)+`View board` 부재(`06/11/12.png`), 난이도별 구분 없는 평면 `Wins`, 대국 요약/복기/공유 부재 (블라인드 3/3 전원 `1`). |
| 7. 모바일 390 | **1** | `overflowX: false`·`390×844` 판 폭 `374px`은 확보됐으나, `150px` 5행 HUD 벽·2P 전환 `-76px` 보드 점프(`02→04.png`), `360×740` `Undo`/힌트 절단(`01.png`), `390×844` 종료 시 하단 `ResultStrip` 입력창 절반 절단(`06/12.png`), `05.png` 스티키 헤더 투과, `07.png` 1행 외곽 돌 프레임 이탈, `<44px` 컨트롤 8건 + `22.2~24.1px` 교차점 정밀 보조 부재 (블라인드 3/3 전원 `1`). |
| 8. 세계관 | **2** | 카드 828 2차로 `GARDEN_PAPER_BOARD` 크림 종이 판·꿀빛 나무 틀·흙 고랑·조약돌 돌·`GameOverlay tone="cozy"`가 이미 편입되어 톤 방향은 양호하나, OS 3D 스피커(`🔊`)·손가락(`👆`) 이모지 혼재, 무좌표 평면 보드, 1행 외곽 돌 프레임 이탈(`07.png`), 스티키 헤더 투과(`05.png`), 5행 잡동사니 HUD로 완성도가 미흡함 (블라인드 3/3 전원 `2`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, `9 → 18 / 24`, 저장 키·공용 셸 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:gomoku` 평문 양의 정수 `'max'`, `mergeRules.ts:34`, `recordResult('gomoku', { won })` → `stats:gomoku`, `leaderboard.ts:86`, 2P 격리 규칙), `src/lib/games/gomoku/engine.ts` 기존 export 계약(`SIZE`, `CELLS`, `CENTER`, `mulberry32`, `rc`, `idx`, `checkWin`, `newGame`, `place`, `candidateCells`, `aiMove` 및 `engine.test.ts` 34건 호환), `RULES.md`, `package.json`, `e2e/` 기존 테스트에는 파괴적 변경이 없다. 새 `localStorage` 키는 **0개**다.

1. **[Ha] 정원 카야 다실 바둑판(`A–O`/`1–15` 좌표·외곽 여유 프레임) · 1행 `44px` 고정 HUD(`compactHeader` + 설정 바 분리, 2P `-76px` 점프 0 & 2P 고아 `Wins` 제거) · WCAG 2.1 + Machado CVD `0`실패 · `View board` 토글 & 5목 비차폐 결과 오버레이**
   - **코드 근거**: `GameGomoku.tsx:348-405, 456, 461-472, 520-527, 642-658, 709-760`, `gomokuArt.tsx:17-30, 62, 154`, `gomokuFeel.ts:34`, `GameOverlay.tsx:169`, `GameShell.tsx:57, 72-78, 102`, `globals.css:1522` (`150px` 5행 / `112px` 4행 HUD, 2P `-76px` 점프, 2P 고아 `Wins 0`, `360`/`1440` 하단 절단, `07.png` 1행 돌 프레임 이탈, `11/12.png` 5목 차폐, WCAG/CVD `19/46` FAIL, OS 3D `🔊`).
   - **수정 내용**: ① 보드 외곽 여백을 확보해 1행/15행 외곽 돌 프레임 이탈을 `0px`로 해소하고 고대비 `A–O`/`1–15` 좌표와 다실 정원 목재/바둑판 질감을 완성, ② `compactHeader` 기반 1행 `44px` HUD와 안정적인 컨트롤 바로 재편해 4뷰포트 첫 화면 완결·2P 전환 보드 점프 `0px`·2P 고아 `Wins` 제거·모든 버튼 `≥44px` 달성, ③ 경계선·돌 스와치·호버/조준 프리뷰·백돌 포커스 링·승리 선(패턴+아이콘 이중 부호화)·오버레이 텍스트를 **WCAG 2.1 + Machado CVD `0`실패**로 교정, ④ 결과 모달에 `View board` 토글과 5목 비차폐 배치·`variant="draw"` 정정·하단 `ResultStrip` 절단 해소를 적용.
   - **사전 가설 Ha**: `세계관` **+1** (`2 → 3`) · `읽기 쉬움` **+1** (`1 → 2`) · `모바일 390` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`).

2. **[Hb] 실시간 드래그 추적 조준(`onPointerMove` + 모바일 정밀 착수 확인/취소) · 키보드 roving `tabIndex` + 화살표 탐색 + 수정자/`e.repeat` 가드 · `400ms` 오버레이 쉴드 · UX #8 확인 모달 · 배면 `inert` · `blur`/`visibilitychange` CPU 일시정지 · RM `+1` 고착 `0` & 일관된 직전 수 마커**
   - **코드 근거**: `GameGomoku.tsx:162-176, 207-223, 275-305, 323-346, 463, 520, 531-541, 595-606, 709-745`, `endReveal.ts:16`, `GameShell.tsx:44-52, 83`, `GameOverlay.tsx:157` (드래그 조준 잠금 함정, 225 탭 스톱·화살표 미지원·토글 `:focus-visible` `0/7`·`Ctrl+N/U` 관통, UX #8 무확인, `250ms` 쉴드 `358ms` 관통·지연 중 `N` 키 초기화, `blur` 백그라운드 착수, RM `.anim-float` `+1` 영구 고착 + `<Confetti>` 잔존, `03 vs 05.png` 직전 수 표식 불일치).
   - **수정 내용**: ① `onPointerMove` 실시간 조준 추적 + 판 밖 드래그 취소(또는 모바일 2단계 확인/오프셋 확대 조준)로 `22~24px` 교차점 오착과 드래그 잠금을 근절, ② 보드 roving `tabIndex` + `Arrow` 4방향 탐색 + `Enter`/`Space` 착수 + 토글 7종 `:focus-visible` 링 + 전역 단축키 `ctrlKey`/`metaKey`/`altKey`/`isComposing`/`e.repeat` 가드 적용, ③ `400ms` 게임오버 쉴드(지연 중 `N` 키 차단 포함)·UX #8 `New Game`/모드/색상 변경 확인 모달·오버레이 배면 `inert`·`blur`/`visibilitychange` 시 CPU 일시정지 도입, ④ `float: 'above'` 또는 인보드 피드백·RM 컨페티 억제·안정적 직전 수 마커로 RM `+1` 고착 `0` 및 일관된 피드백 달성.
   - **사전 가설 Hb**: `조작감` **+2** (`1 → 3`) · `손맛(피드백·사운드)` **+1** (`1 → 2`).

3. **[Hc] `restart()` 매판 시드 갱신 · 난이도별 변별력 있는 AI(Easy 입문 완화 / Medium 균형 / Hard 2-ply·VCF·끊긴 패턴 평가로 47% 무승부 해소) · 중도 난이도 전환 정책 정립 · 대국 요약·복기·공유**
   - **코드 근거**: `GameGomoku.tsx:207-223, 248, 306-310`, `src/lib/games/gomoku/engine.ts:75-93, 211-245, 278-328` (`restart()` 동일 시드 `[127,127,127]` 반복, `Hard vs Hard` 47% 무승부·평균 151.5수, `Hard vs Easy` Easy 27% 승, 중도 난이도 무리셋 혼입).
   - **수정 내용**: ① `restart()`마다 `seedRef.current`를 새 시드로 갱신해 연판 오프닝 다양성을 복구, ② `engine.ts`에 끊긴 3/4 패턴 평가와 난이도별 탐색 깊이/방어 가중치 차별화를 적용해 `Easy < Medium < Hard` 승률 단조 증가 및 225수 무승부율 대폭 축소(기존 `engine.test.ts` 34건 100% 호환), ③ 진행 중 난이도 변경 시 확인 후 새 판 시작으로 기록 무결성을 지키고, 종료 카드에 총 수·난이도·승리 방향 요약과 `View board`/공유를 제공(새 `localStorage` 키 0).
   - **사전 가설 Hc**: `난이도 곡선` **+1** (`1 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+9** (장부 **`9 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[2, 3, 2, 2, 2, 2, 2, 3]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`3.87 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.2 / 10`**, 개선폭 **`Δ ≥ +3.3`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `gomoku` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·기존 엔진 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:gomoku` 평문 양의 정수 `'max'`, `mergeRules.ts:34`, `recordResult('gomoku', { won })` → `stats:gomoku`, `leaderboard.ts:86`, 2P 격리), `src/lib/games/gomoku/engine.ts` 기존 export 시그니처 및 `engine.test.ts` 34건 호환, `RULES.md`, `package.json`, `e2e/` 기존 테스트 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트·엔진·팔레트 테스트 강화 선행 (`GameGomoku.test.tsx`, `gomoku/engine.test.ts`, `gomokuFeel.test.ts`)**:
   - 드래그 추적 조준(`onPointerMove`)·화살표 roving `tabIndex`·토글 `:focus-visible`·`Ctrl+N/U` 수정자 가드·`400ms` 쉴드·UX #8 확인 모달·`blur`/`visibilitychange` CPU 일시정지·RM `+1` 고착 `0`·`restart()` 시드 갱신·`View board` 토글·WCAG 2.1 + Machado CVD `0`실패·난이도별 승률 분리가 기준본(`27e9d412`) 빨강 → 수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/check-routes.mjs && pnpm check:consistency --strict` 모순 0건, `gomoku` 전체 vitest·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts`·`loadingBox.test.ts` 통과 확인, UI·조작·연출이 바뀐 `/gomoku` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/gomoku.spec.ts`·`e2e/garden-frame.spec.ts`·`e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`·Machado CVD 전 유형 **0실패** + 4뷰포트(`360×740`·`390×844`·`768×1024`·`1440×900`) 1행 `44px` 고정 HUD(모드 전환 점프 `0px`, `<44px` 컨트롤 `0건`, 1행 돌 프레임 이탈 `0px`, `overflowX === false`, `CLS ≤ 0.001`) + `0-spin rAF`·`reduced-motion` `0`-고착 + 자연 3판 완주 오류 `0/0` + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.2 / 10`** (`Δ ≥ +3.3`) · 장부 **`9/24 → ≥18/24`** 목표 검증.
