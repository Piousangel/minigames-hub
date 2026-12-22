# Gem Match (`gem-match`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`f46007c4664443a3e24106401ad2af2113af039b`** (`f46007c4` — 본 문서의 모든 소스 줄 번호와 실측 수치는 `f46007c4` 기준)
> 캡처 경로: `docs/team/quality/gem-match-before-2026-12-22/01.png` ~ `12.png` (12장) · 계측 로그 `docs/team/quality/gem-match-before-2026-12-22/gem-match-f46007c4-before-log.json` (로컬 정적 빌드 `out/` · `?ref=qa` · `/api/**` 204 목 · `baseUrl: "static-out-bundle"`)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-23.md`)**: `gem-match`는 최근 4일 지표에서 `12-20` **27위(`1명 / 1건`, 대상 100개)**, `12-21` **27위(`1명 / 1건`, 대상 100개)**, `12-22` **27위(`1명 / 1건`, 대상 100개)**, `12-23` **26위(`1명 / 1건`, 대상 90개)**를 기록했으며(`2026-12-23` 창 `2026-12-08 01:18 ~ 2026-12-22 01:18 UTC`, 표본 부족), 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다(`scripts/metrics-unscored-rank.mjs` 단독 CLI 실행은 로컬 Cloudflare 자격 증명 부재로 `측정 없음(CF_ACCOUNT_ID·CF_API_TOKEN 없음)` 확인).
- **7일 창 (`게임×결과`·점수 등록 상위 표)**: 최근 4일 지표(`2026-12-20` ~ `2026-12-23`, 주간 외부 사람 `11→10→10→7명`, 점수 등록 상위 `slime-slide=5 · plop-landing=1`) 모두 상위 표 미등재(14일 누적 `1명 / 1건`).
- **기준값 판정**: `view 1`, `n = 1 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측·저장·리더보드 계약 확인 (저장·`recordFinish` 정상, `prevBest` 판정 취약 구조)**:
  - `src/components/GameRenderer.tsx:33, 216-217`이 `storageKey="best:gem-match"`를 전달하고, `src/components/games/GameGemMatch.tsx:16, 112-119, 139-148, 200-208`가 매 수 종료 시 `localStorage.setItem(storageKey, String(score))`로 평문 정수 최고점을 저장하며(`src/lib/auth/mergeRules.ts:10, 31, 39` `'gem-match': 'max'`, `src/lib/leaderboard.ts:42, 92-94` `hasLeaderboard('gem-match') === true`), 이동 소진(`over`) 시 `recordFinish(storageKey.replace(/^best:/, ''))`(`:207`)를 호출해 `stats:gem-match` (`{ plays, wins: 0 }`) 저장 및 `'finish'` 비콘(`src/lib/gameStats.ts:90-94`) 전송을 수행한다(`src/lib/games/gameMeta.ts:98, 196-198` `isEndless('gem-match') === true`, `src/lib/gameStats.consistency.test.ts:20-40` 실검증 통과).
  - **부수 주의 (`prevBest` 기준선)**: `registerBest(finalScore)`가 매 수마다 `bestRef.current`를 덮어써(`:139-148, 200`), 30수 종료 시점의 `prevBest`는 런 시작 시 최고점이 아니라 29수 직전 값(`:154`)만 비교하며, 첫 판에서도 1수 직후 `Best` 칩이 실시간 점수와 같아져 기존 기준선이 사라진다.

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성·엔진 프로브 요약 (`f46007c4`, 프로덕션 `out/`)

- **자연 플레이 3판** (`naturalPlayCompletions`, 실 `Math.random`·실 `Date.now` · 100% 헤드리스 Playwright · `/gem-match?ref=qa` · `/api/**` 204 목):

| 판 ID | 뷰포트·입력 | 첫 준비(`firstReadyMs`) | 실행 수 | 최종 점수 | `best:gem-match` | `stats:gem-match` | `played:all` | 모달 제목 / 요약 | 콘솔 / 페이지 오류 |
|---|---|---:|---:|---:|---|---|---|---|---|
| `nat-1-390-touch` | `390×844` 터치 | 372 ms | 30 / 30 | `1760` | `"1760"` | `{"plays":1,"wins":0}` | `["gem-match"]` | `New best!` / `Final score: 1760` | `0 / 0` |
| `nat-2-390-touch` | `390×844` 터치(연속) | 0 ms | 30 / 30 | `1630` | `"1760"` | `{"plays":2,"wins":0}` | `["gem-match"]` | `Out of moves` / `Final score: 1630` | `0 / 0` |
| `nat-3-1440-desktop` | `1440×900` 데스크톱 | 369 ms | 30 / 30 | `2680` | `"2680"` | `{"plays":1,"wins":0}` | `["gem-match"]` | `New best!` / `Final score: 2680` | `0 / 0` |
| **요약** | 2뷰포트 3판 | 369~372 ms | **3/3 완주** | `1630~2680` | 저장 정상 | `plays 1→2` 정상 | 정상 | 정상 | **총 `0 / 0`** |

- **조작·접근성·안전장치·모션·버그·엔진 프로브 (`390×844` 터치 + `1440×900` 데스크톱 + 엔진 200시드)**:
  - **[치명 버그] `dropKey` 64셀 전역 리마운트 (`dropKeyAllCellsRemount`)**: `GameGemMatch.tsx:69, 187, 197, 322, 342`에서 단 3개 젬만 매치되어도 `setDropKey(k => k + 1)`이 64개 보석 `<span>` 전체의 `key`를 교체해, 정지해 있어야 할 보석까지 **전원 `64/64` 셀이 `.gm-drop`(`translateY(-42%)`)을 동시 재생**한다(`maxCellsWithGmDropOnSingleMove: 64`, `06.png`에서 낙하 아이콘 셀 이탈·겹침으로 직접 포착됨).
  - **[치명 버그] 캐스케이드 중 `New Game` 비동기 상태 덮어쓰기 레이스 (`restartMidCascadeRace`)**: `GameGemMatch.tsx:101-110, 150-212`의 `restart()`가 `busyRef.current = false`만 내리고 진행 중인 `attemptSwap` `async` 루프를 취소하지 않아(세대 토큰 `runIdRef` 부재), 스왑 도중 `New Game` 클릭 시 `movesRightAfterRestart: 30`으로 초기화됐다가 `1.2초` 뒤 이전 판의 `attemptSwap`이 깨어나 **`movesAfterOldCascadeResumes: 29`, `scoreAfterOldCascadeResumes: 90`으로 새 게임을 오염**시킨다(`oldCascadeOverwroteNewGame: true`).
  - **[치명] `:focus-visible` 포커스 링 완전 불가시 · 키보드 탐색 0% · 64 Tab 지옥 (`keyboardAndFocusVisible`)**:
    - `GameGemMatch.tsx:332`에 `focus:outline-none focus-visible:ring-2 focus-visible:ring-neon-cyan`을 선언했으나, `:337`의 인라인 `style={{ boxShadow: ... }}`가 Tailwind `ring-2`(`box-shadow`)를 완전히 덮어써 키보드 `Tab` 포커스 시 **`outlineStyle: "none"`, `boxShadow: "rgba(244, 114, 182, 0.333) 0px 0px 0px 1px inset"`**로 포커스 링이 아예 보이지 않는다.
    - `GameGemMatch.tsx:1-396`에 `keydown` 리스너가 **0건**(`hasKeydownListenerInComponent: false`, `hasKeydownModifierGuard: false`)이라 `ArrowRight` 입력이 무반응(`arrowRightMovedFocus: false`)이며, 64개 `<button>` 전원이 `tabIndex=0`(`totalGemTabStops: 64`, roving tabindex 부재)이다.
  - **[치명] `400ms` 오버레이 쉴드 부재 · UX #8 무확인 초기화 · `visibilitychange`/`blur` 리스너 0건**:
    - **`400ms` 쉴드 실패 (`overlayShield400ms`)**: 게임오버 직후 **`earlyCheckMs: 14ms`**에 `Play again`을 클릭하자 `buttonDisabledImmediately: false`, `clickPassedThroughImmediately: true`로 즉시 오버레이가 닫히고 `movesAfterEarlyClick: 30`으로 초기화됐다(`GameGemMatch.tsx:383-388`).
    - **UX #8 확인 모달 실패 (`ux8ConfirmModal`)**: 진행 중(`scoreBeforeNewGame: 30`, `movesBeforeNewGame: 29`) 헤더 `New Game` 1클릭 시 확인 대화상자 `0건`(`confirmDialogVisibleCount: 0`)으로 즉시 `0 / 30` 초기화됐다(`:101-110, 289`).
    - **`visibilitychange`/`blur` (`visibilityAndBlurPause`)**: 수 제한 게임으로 타이머는 없으나(`hasTimer: false`), `visibilitychange`/`blur` 리스너가 `0건`(`hasVisibilityOrBlurListenerInComponent: false`, `pauseUiVisibleOnHiddenOrBlur: false`)이다.
  - **[치명] `prefers-reduced-motion` HUD `+N` float 우회 및 `<Confetti>` 잔존 (`reducedMotion`, `390×844`)**: `GameGemMatch.tsx:56-58, 76, 92-99, 168, 322, 373`의 `.gm-drop`(`0`), `.gm-combo`(`0`)는 정상 정지하나, `:285`가 `float: true`(not `'above'`)를 전달해 `GameShell.tsx:44-49`의 `skipFloat` 조건(`float === 'above'`)을 우회 → **reduced-motion에서도 `.anim-float` `+N` 스팬이 `49회` 렌더**되며, `New best!` 시 `GameOverlay.tsx:157`의 `<Confetti>` 캔버스 `1개`가 마운트된다.
  - **0행·7행 `pan-y` 터치 충돌 · 실시간 드래그 프리뷰/입력 버퍼 부재 · `rAF` idle 스핀 `0`**:
    - `GameGemMatch.tsx:335`가 0행과 7행에 `touchAction: 'pan-y'`를 지정해(`row0: "pan-y"`, `row3: "none"`, `row7: "pan-y"`), 200시드 중 **187/200판(93.5%)·초기 유효 수의 21.6%**가 접촉하는 상·하단 끝 줄에서 세로 스와이프가 스크롤로 끊길 위험이 있다. `onPointerMove` 핸들러가 없어 드래그 중 이동 미리보기가 0이며, 캐스케이드 중 입력 버퍼링·`aria-busy`도 없다.
    - **`rAF` idle 스핀 (`rafIdleSpin`)**: `0 calls / 2000ms` (`0 fps`, DOM 전용으로 정상).
  - **엔진 200시드 프로브 (`engineProbe`, `src/lib/games/gemmatch/engine.ts:19-306`)**:
    - 8×8, 6색, 30수, `GEM_SCORE = 10` 고정. 200/200판 초기 무매치 보장, 초기 유효 수 평균 `13.83`(최소 `6`, 최대 `24`).
    - 6,000수 시뮬레이션 결과 30수 최종 점수 중앙값 `1,950`(평균 `1,961.5`, 범위 `1,180~3,600`), 수당 평균 캐스케이드 `1.354`단계(최대 `7`연쇄; `1×: 4,431 · 2×: 1,153 · 3×: 314 · 4×+: 102`), 매치 길이(`3: 8,366 · 4: 990 · 5+: 54`), L/T 교차 `598`회, 교착 셔플 `1/200`판(`shuffleFallbackToNewBoard: 0`, 단 `engine.ts:295` 60회 실패 폴백 `makeBoard(rng)`는 `hasPossibleMove` 미재검증).
    - **4·5매치/L·T 특수 보석 0종, 4/5매치 배율 보너스 없음, 무입력 힌트 없음, 잔여 수 경고 없음, 목표/별점/데일리/셔플 안내 토스트 전무**.

- **결정적 장면 캡처 12장** (`docs/team/quality/gem-match-before-2026-12-22/01.png` ~ `12.png`, `f46007c4`, `IHDR`/`IDAT`/`IEND` 클린 청크 · `mtime 2026-12-22T00:00:00Z` · 12/12 SHA-256 일치 · 0바이트 없음 · 오류 0/0):

| 파일 | 뷰포트 (PNG 해상도 · 크기) | `scrollY` | HUD (`w×h` · 행 수) | 보드 (`w×h` · 셀/글리프) | 장면 설명 | SHA-256 |
|---|---|---:|---|---|---|---|
| `01.png` | `360×740` (`720×1480` · `296,752 B`) | `0` | `328×76` (2행, `New Game` 2줄) | `328×328` (`33.8px` / `18.9px`) | 소형 모바일 초기 화면(`Score 0, Moves 30, Best 0`, 상단 2행 HUD·핫핑크 2줄 `New Game`·다크 보드) | `691af506ce11f576bc91fe59760e9f81b53cd64707ceb2ebec02e67b531837e2` |
| `02.png` | `360×740` (`720×1480` · `301,494 B`) | `0` | `328×76` (2행) | `328×328` | 소형 모바일 초반 진행·보석 선택(`Score 100, Moves 27`, 선택 글로우 링) | `da22e4428636abb45e1389f86fb923aba37c5bf0302b6d141ca394e24c69c8c1` |
| `03.png` | `360×740` (`720×1480` · `345,709 B`) | `180` | 스티키 헤더와 충돌·상단 절단 | `328×328` | 소형 모바일 하단 스크롤(고정 헤더가 `Score 100`/`Moves 27` HUD 상단 침범·절단, 힌트·`PLAY NEXT`) | `dd7e87661a61124c40393cfbb198b3cfd52b05c4c0731817dfc2cd46683ade8e` |
| `04.png` | `390×844` (`780×1688` · `308,964 B`) | `0` | `358×76` (2행, `New Game` 2줄) | `358×358` (`37.5px` / `21.0px`) | 표준 모바일 초기 화면(크림 정원 포털 속 다크 남보라 슬랩, 6종 평면 유니코드 글리프) | `cfc88f42b89783a36a5d9848ab717e33946dec6dbc2859e993fae156018901ce` |
| `05.png` | `390×844` (`780×1688` · `319,838 B`) | `0` | `358×76` (2행) | `358×358` | 표준 모바일 보석 선택(1탭 활성 확대+글로우 링, 유효 스왑 미리보기 부재) | `23761e804cbf18396fb9b09843b4acb11858646be0507e024a59300e60301779` |
| `06.png` | `390×844` (`780×1688` · `334,243 B`) | `0` | `358×76` (2행) | `358×358` | 표준 모바일 라이브 캐스케이드(`Combo ×2` 무배경 분홍 텍스트가 활성 타일 가림, `dropKey` 전역 낙하 이탈) | `018ad2df1f333045fd9aabdb2e094977a77107e5b1dcb1cd51faf3828847e49a` |
| `07.png` | `390×844` (`780×1688` · `324,447 B`) | `0` | `358×76` (2행) | `358×358` | 표준 모바일 후반 진행(`Score 1140, Moves 8`, 저턴 긴장 경고 전무, `Best` 동시 갱신) | `b6d31df236f4340d27a228ed6d714019e292785eaa6825ba4128fffa1452d93e` |
| `08.png` | `390×844` (`780×1688` · `259,352 B`) | `0` | `358×76` (2행) | `358×430` (**`stretch +72px`**) | 표준 모바일 `New best!` 종료 모달(`1480`/`1,480` 혼용, `Play again` vs `press New Game` 모순, 컨페티 하단 누수) | `fe2b202e4400cb2ed84ec9f3d72a31975b62d4b5c5b6242f738fad3c8ed0605d` |
| `09.png` | `1440×900` (`1440×900` · `186,841 B`) | `0` | `400×76` (2행, `New Game` 2줄) | `400×400` (`42.8px` / `23.9px`) | 데스크톱 초기 화면(데스크톱에서도 `Best` 2행·2줄 `New Game`, GOAL `out.` 고아 줄바꿈, 좌우 50% 공백) | `e5035acab48374ddfe99992a26114f16bdbe96f5a9163735a72f48c29d665b8e` |
| `10.png` | `1440×900` (`1440×900` · `190,091 B`) | `0` | `400×76` (2행) | `400×400` | 데스크톱 중반 선택(`Score 250, Moves 24`, 선택 보석 강조) | `a29872a0ae77b80ab88965cbd4bd2755376acc521cf7166cb7ecfd33b041e08b` |
| `11.png` | `1440×900` (`1440×900` · `194,687 B`) | `0` | `400×76` (2행) | `400×400` | 데스크톱 라이브 캐스케이드(`Combo ×2`, `Score 440, Moves 18`, 무배경 텍스트 보드 침범) | `53ed4e7cb086bbebace6c054e86f755ceb56d5faeba392bdfdeb09c905fa6074` |
| `12.png` | `1440×900` (`1440×900` · `158,869 B`) | `0` | `400×76` (2행) | `400×400` (`stretch 0px`) | 데스크톱 `New best!` 종료 모달(`Final score: 1230` vs `Your best 1,230`, 네온 카드+LB폼) | `18ab81ae65abcf6f8be4ae28d72c44205d7e71bda73bd86086be41d3fdaac304` |

- **레이아웃·터치·WCAG 2.1 + Machado CVD 실측 (`f46007c4`, `gem-match-f46007c4-before-log.json` 기준)**:
  - **4뷰포트 레이아웃·CLS·HUD·오버레이 보드 신장 (`overflowX = 0`, `CLS = 0`, `foldClipPx = 0`, `overlayPanelOverflowPx = 0`, 오류 `0/0` 전 구간)**:
    - `360×740` (`firstReadyMs: 381`): HUD `328×76` **2행**(`New Game` `66.8×52px` 2줄), 보드 `328×328`(셀 `33.8px`, 글리프 `18.9px`), 힌트 `328×40`, 종료 오버레이 `328×406` → **보드 신장 `boardStretchPx: +102px`** (`328 → 430px`).
    - `360×780` (`firstReadyMs: 377`): HUD `328×76` **2행**(`New Game` `66.8×52px` 2줄), 보드 `328×328`(셀 `33.8px`, 글리프 `18.9px`), 종료 오버레이 `328×406` → **보드 신장 `boardStretchPx: +102px`** (`328 → 430px`).
    - `390×844` (`firstReadyMs: 373`): HUD `358×76` **2행**(`New Game` `78×52px` 2줄), 보드 `358×358`(셀 `37.5px`, 글리프 `21.0px`), 힌트 `358×40`, 종료 오버레이 `358×406` → **보드 신장 `boardStretchPx: +72px`** (`358 → 430px`).
    - `1440×900` (`firstReadyMs: 375`): HUD `400×76` **2행**(`New Game` `93.6×52px` 2줄 — 데스크톱조차 1행 미수용), 보드 `400×400`(셀 `42.8px`, 글리프 `23.9px`), 종료 오버레이 `376.2×386` (`boardStretchPx: 0px`).
  - **`scripts/ux-audit.mjs` (`390×844` 터치)**: `small`: **64건**(8×8 격자 `<button data-testid="gem">` `38×38px` 전원 `<44px`), `touchNone`: **48건**(내부 6×8 셀), `noFeedback`: **12건**(상한 절단; 실제 64개 보석 버튼 전원 `active:`/`hover:`/`transition` 부재), `zoomInputs: []`, `overflowX: 0`.
  - **WCAG 2.1 + Machado (2009) CVD 전수 감사 (`26쌍` 검사 — 일반 시력 `13/26` FAIL · CVD 포함 `13/26` FAIL)**:
    - **세계관 단절**: 밤 정원 슬랩 `#2e2342` vs 크림 정원 `#fffaf0` = **`14.06:1`** (`P 13.91 / D 14.16 / T 13.88`).
    - **구조 비텍스트 FAIL (1건)**: `board-surface vs slab-top` (`#2e2342` on `#2e2342`) = **`1.00:1`**.
    - **6종 보석 셀 배경(`1f`)·테두리(`55`) 전원 비텍스트 FAIL (`12/12`, 기준 `≥ 3.0:1`, 정상·P/D/T 전원 실패)**:

| 젬 (`GEMS`) | 셀 배경 (`#2e2342` 대비 N / P / D / T) | 셀 테두리 (`#2e2342` 대비 N / P / D / T) | 글리프 (`셀 배경` 대비 N / P / D / T) | 판정 |
|---|---|---|---|---|
| `[0] ◆` cyan `#22d3ee` | `#2d3857` — **`1.27` / `1.30` / `1.24` / `1.28`** | `#296c89` — **`2.51` / `2.70` / `2.38` / `2.61`** | `6.38` / `6.92` / `6.06` / `6.76` | 셀 배경·테두리 FAIL |
| `[1] ●` pink `#f472b6` | `#462d50` — **`1.22` / `1.19` / `1.24` / `1.22`** | `#804472` — **`2.08` / `1.90` / `2.20` / `2.09`** | `4.54` / `3.89` / `4.94` / `4.46` | 셀 배경·테두리 FAIL |
| `[2] ▲` yellow `#facc15` | `#47383d` — **`1.32` / `1.28` / `1.33` / `1.31`** | `#83692f` — **`2.80` / `2.61` / `2.91` / `2.74`** | `7.26` / `6.85` / `7.52` / `6.82` | 셀 배경·테두리 FAIL |
| `[3] ★` green `#4ade80` | `#313a4a` — **`1.28` / `1.30` / `1.26` / `1.28`** | `#3a705c` — **`2.56` / `2.68` / `2.48` / `2.54`** | `6.59` / `6.96` / `6.32` / `6.49` | 셀 배경·테두리 FAIL |
| `[4] ⬢` purple `#a78bfa` | `#3d3058` — **`1.22` / `1.22` / `1.22` / `1.23`** | `#604e8e` — **`2.08` / `2.09` / `2.08` / `2.12`** | `4.40` / `4.46` / `4.38` / `4.48` | 셀 배경·테두리 FAIL |
| `[5] ♥` red `#fb7185` | `#472c4a` — **`1.21` / `1.17` / `1.23` / `1.22`** | `#83435e` — **`2.05` / `1.83` / `2.19` / `2.05`** | `4.50` / `3.71` / `4.99` / `4.06` | 셀 배경·테두리 FAIL |

    - **보석 6색 쌍별(15쌍) Machado CVD 치명 충돌 (`ΔE76 < 15`)**: 정상 `0쌍`, Protan `0쌍`(`<25` `1쌍`: `cyan ↔ pink` `ΔE=21.7`), **Deutan `1쌍`**(`green star #4ade80 ↔ red heart #fb7185` **`ΔE=12.7`**; `<25` 추가 `cyan ↔ pink` `ΔE=23.4`), **Tritan `2쌍`**(`pink circle #f472b6 ↔ red heart #fb7185` **`ΔE=9.0`** · `cyan diamond #22d3ee ↔ green star #4ade80` **`ΔE=9.7`**).
    - **통과 항목 (13/26)**: HUD 라벨(`8.39:1`)·값(`7.67:1`), `New Game`(`9.16:1`), 힌트(`8.99:1`), 오버레이 제목(`8.70:1`)·부제(`8.41:1`)·`Play again`(`9.16:1`), 보석 6종 글리프 vs 셀 배경(`4.40~7.26:1`, CVD 최저 `3.71:1`).

- **코드 핵심 줄 번호 (`nl -ba`, Before 커밋 `f46007c4` 기준) 및 카피·자동 게이트 대조**:
  - 저장·병합·계측·메타·리더보드: `src/components/GameRenderer.tsx:33, 216-217`, `src/components/games/GameGemMatch.tsx:16, 112-119, 139-148, 200-208` (`best:gem-match` 저장·`recordFinish` 정상), `src/lib/auth/mergeRules.ts:10, 31, 39` (`max`), `src/lib/games/gameMeta.ts:98, 196-198` (`isEndless === true`), `src/lib/leaderboard.ts:42, 92-94` (`hasLeaderboard === true`), `src/lib/gameStats.ts:90-94`, `src/lib/gameStats.consistency.test.ts:20-40`.
  - 엔진·UI 결함 지점: `src/lib/games/gemmatch/engine.ts:19-25` (`SIZE=8`, `COLORS=6`, `MIN_MATCH=3`, `MOVES_START=30`, `GEM_SCORE=10`), `:85-121` (`findMatches` — 특수 보석/4·5매치 보너스 0), `:174-197` (`resolveSteps`), `:220-229` (`swap`), `:234-250` (`hasPossibleMove`), `:271-296` (`shuffleBoard` — `:295` 폴백 `makeBoard(rng)` 미재검증); `src/components/games/GameGemMatch.tsx:26-33` (`GEMS` 하드코딩 6색+단색 유니코드 글리프), `:43-59` (`STYLES`), `:69, 187, 197, 322, 342` (`dropKey` 64셀 전역 리마운트), `:75, 159, 167, 174, 181, 206` (사운드 — `warm()`·캐스케이드 피치 상승 부재), `:101-110, 150-212` (`restart()` 비동기 레이스·UX #8 무확인·`prevBest` 기준선 `:154`), `:231-254` (`onPointerMove` 미리보기 부재), `:283-294` (`GameShell` `compactHeader` 미사용·`float: true` `:285` reduced-motion 우회·`onNewGame` `:289`), `:332-338` (`touchAction` 0/7행 `pan-y` `:335`·인라인 `boxShadow` `:337`의 `focus-visible:ring-2` `:332` 덮어쓰기·64 Tab stops·`keydown` 0건), `:373-388` (무배경 `Combo ×N` `:373-381`·`GameOverlay tone="neon"` 비-`compact`·`400ms` 쉴드 부재 `:383-388`); `src/components/game-shell/GameShell.tsx:44-52, 104, 150-210`, `src/components/game-shell/GameOverlay.tsx:19, 37, 92-116, 119-133, 157-166` (`seat minHeight` `:92-116`, `peek` `:119-133`), `src/components/game-shell/GameButton.tsx:9-10`, `src/lib/sound/useGameSound.ts:18, 159-184`, `src/lib/games/gardenRollout.ts:66, 74, 211-254`, `src/lib/games/loadingBox.ts:56`, `src/lib/games/registry.ts:49, 1078-1102`, `src/lib/games/gameIntros.ts:81-82`, `src/lib/games/objectives.ts:35`, `src/lib/games/collections.ts:68`.
  - **카피 ↔ 코드 대조 (`consistency.mjs --strict` 모순 0)**: `registry.ts:1078-1102`·`gameIntros.ts:81-82`·`objectives.ts:35`·`metaDescriptionNumbers.test.ts:65-67`의 8×8·6색·30수·특수 보석 없음 규칙은 현재 코드와 일치하나, 게임오버 모달의 `Play again` 버튼과 하단 힌트 `Out of moves — press New Game to play again.` 및 `Final score: 1480` vs `Your best 1,480` 표기가 UI 내부에서 상호 불일치한다.
  - **자동 게이트 현황 (`f46007c4`)**: `vitest` 6파일 **161/161 통과**(`gemmatch/engine.test.ts` 20, `gameStats.consistency.test.ts` 110, `gardenRollout.test.ts` 5, `mergeRules.test.ts` 8, `loadingBox.test.ts` 8, `metaDescriptionNumbers.test.ts` 10 — 단 `GameGemMatch.test.tsx` 부재), `pnpm build` 성공(Gem Match 경고 0), `node scripts/check-routes.mjs` (118게임+54허브 OK), `node scripts/checks/consistency.mjs --strict` **`게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`**. `e2e/smoke.spec.ts:699-702`는 보드 가시성만 확인하므로 `boardStretchPx +102/+72px`·WCAG/CVD 13/26 실패·`:focus-visible` 불가시·`dropKey` 64셀 리마운트·`restart()` 비동기 레이스·`400ms` 쉴드·UX #8·`ux-audit small=64`를 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`gm-blind-1-1222`, `gm-blind-2-1222`, `gm-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들, PNG `IHDR`/`IDAT`/`IEND` 클린 청크·`mtime 2026-12-22T00:00:00Z` 통일, 12/12 SHA-256 일치)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0, 상용 기준: Bejeweled Classic·Candy Crush Saga·Royal Match = 8.5~9.5점)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫10초 | 조작감 | 손맛·피드백 | 읽기쉬움 | 난이도·깊이 | 재플레이 | 모바일390 | 세계관·브랜드 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `gm-blind-1-1222` | **3.8** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 2 | 0 | 8 |
| `gm-blind-2-1222` | **3.6** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 0 | 7 |
| `gm-blind-3-1222` | **4.2** | 출시 불가 | 2 | 1 | 1 | 1 | 1 | 1 | 2 | 1 | 10 |
| **집계** | **평균 `3.87` · 중앙값 `3.80` · 편차 `0.6 ≤ 2.0` (3/3 만장일치 출시 불가)** | **출시 불가** | **중앙값 1** *(1·1·2)* | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **중앙값 2** *(2·1·2)* | **중앙값 0** *(0·0·1)* | **항목별 중앙값 합계 `8 / 24`** *(개인 합계 `8 / 7 / 10`, 합계 중앙값 동일 `8 / 24`)* |

- **3인 개별 핵심 지적 요약**:
  - **`gm-blind-1-1222` (`3.8 / 10.0`, `[1,1,1,1,1,1,2,0]` = `8/24`)**: 따뜻한 포털 속 다크 네온 프로토타입(브랜드 `0/3`), 모바일 스크롤 시 Sticky 헤더 HUD 절단(`03.png`), 상단 35~40% 과다 점유+2줄 HUD+핫핑크 `New Game` 과강조, 특수 젬·타격감 전무+낙하 아이콘 셀 이탈(`06.png`)+무배경 분홍 `Combo ×2` 보드 가림, 핑크 원/코랄 하트 유사색·보라 육각형 저대비·스피커/Submit 대비 미달, `1480`/`1,480` 혼용·`Play again` vs `press New Game` 모순·컨페티 누수(`08.png`).
  - **`gm-blind-2-1222` (`3.6 / 10.0`, `[1,1,1,1,1,1,1,0]` = `7/24`)**: 30수 기본 루프 프로토타입(브랜드 `0/3`), 모바일 스크롤 HUD 절단(`03.png`)+GOAL `· 👆`·데스크톱 고아 `out.`, `06.png` 낙하 타일 겹침+무배경 `Combo ×2`, 6도형이나 두꺼운 셀 테두리+작은 육각형+분홍/코랄 혼동+스피커 ON/OFF 불명확+저대비 Submit+`1480`/`1,480` 불일치, 4/5매치 특수 젬·목표 별점·`Moves 8`(`07.png`) 경고 전무, 게임오버 `Play again`/`New Game` 충돌·컨페티 누수(`08.png`).
  - **`gm-blind-3-1222` (`4.2 / 10.0`, `[2,1,1,1,1,1,2,1]` = `10/24`)**: 30턴 기본 3매치 프로토타입(다크 네온 박스 브랜드 충돌 `1/3`), 모바일 스크롤 고정 헤더 HUD 절단(`03.png`), 4/5/L/T 특수 젬·목표 별점·저턴 경고(`07.png`) 전무, 무배경 분홍 `Combo ×2` 활성 타일 침범·스피커/Submit WCAG 미달·`1480`/`1,480` 불일치, 데스크톱 좌우 50% 데드스페이스+`Best` 2줄 래핑+연쇄 아이콘 어긋남(`06.png`)+컨페티 누수+`Play again`/`New Game` 모순 카피.
- **3인 공통 치명 결함 TOP 5**:
  1. **[치명] 브랜드·세계관 완전 충돌 (`세계관` 중앙값 `0/3`, 3명 중 2명 `0`)**: 따뜻한 크림 정원 포털 속에 다크 네온 슬랩(`14.06:1`)·핫핑크 `New Game` 과강조·평면 단색 유니코드 기호·OS 3D 이모지(`🔊`/`🔇`, GOAL `· 👆`)가 이질적으로 얹혀 프로토타입 인상.
  2. **[치명] 모바일 스크롤 HUD 절단·전 뷰포트 2줄 HUD·종료 보드 신장 & 컨페티 누수**: `03.png` 스크롤 시 스티키 헤더가 `Score`/`Moves` HUD를 절단, `360`/`390`뿐 아니라 `1440×900` 데스크톱까지 `Best` 2줄·`New Game` 2줄 붕괴, `08.png` 모바일 게임오버 보드 `+72px`/`+102px` 신장·컨페티 하단 누수, `1480` vs `1,480` 숫자 표기 불일치 및 `Play again` vs `press New Game` 카피 모순.
  3. **[치명] 캐스케이드 낙하 이탈·무배경 `Combo ×2` 침범·타격감 부족**: `dropKey` 전역 리마운트로 `06.png` 낙하 아이콘이 셀을 벗어나 겹치고, 무배경 분홍 `Combo ×2`가 활성 보석 위를 그대로 가려 가독성을 해침.
  4. **[치명] 4/5/L/T 특수 젬·목표 별점·저턴 긴장 경고·힌트 전무**: 30수 단순 3매치 루프뿐이라 `Moves 8`(`07.png`)에서도 긴장 연출이 없고, 4·5매치/L·T를 만들어도 보상·전략 깊이가 빈약함.
  5. **[치명] 색약(CVD)·WCAG 대비 미달 & 조작/안전장치 결함**: 보석 셀 배경·테두리 12/12 비텍스트 실패, Deutan(`초록↔빨강 ΔE 12.7`)·Tritan(`핑크↔빨강 ΔE 9.0`, `시안↔초록 ΔE 9.7`) 충돌, 작은 보라 육각형(`⬢`), 저대비 스피커/Submit, `:focus-visible` 불가시, `400ms` 쉴드·UX #8 확인 모달 부재, `restart()` 비동기 레이스.

---

## 4. 장부 8항목 기준 채점 — 항목별 중앙값 합계 `8 / 24` *(개인 합계 `8 / 7 / 10`, 합계 중앙값 동일 `8 / 24`)*

> ※ 블라인드 8축 중앙값 `[1, 1, 1, 1, 1, 1, 2, 0]`(합계 `8/24`)을 장부 8개 열(`첫 10초 | 조작감 | 손맛(피드백·사운드) | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관`)에 1:1 의미 대응시켜 **`[1, 1, 1, 1, 1, 1, 2, 0]` = `8 / 24`**로 기록한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`f46007c4`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `369~381ms`·8×8 매치3 의도는 파악되나, 진입 즉시 `360`/`390`/`1440` 전 뷰포트에서 2행 `76px` HUD(`Best` 2줄)·2줄 핫핑크 `New Game`(`52px`)·GOAL `· 👆` 및 데스크톱 고아 `out.`·상단 35~40% 과다 점유가 노출됨 (블라인드 `1·1·2`, 중앙값 `1`). |
| 2. 조작감 | **1** | 탭-탭·스와이프 기본 스왑과 무효 반동(`gm-slide-back`)은 있으나, `onPointerMove` 드래그 미리보기 0, 0/7행 `pan-y` 터치 충돌(93.5% 판·21.6% 수), 키보드 탐색 0%·64 Tab stops·인라인 `boxShadow`에 의한 `:focus-visible` 링 완전 불가시, `400ms` 쉴드 부재(`earlyCheckMs=14ms` 관통), UX #8 1클릭 무확인 리셋, 캐스케이드 중 `New Game` 비동기 덮어쓰기 레이스(`30→29`), `visibilitychange`/`blur` 리스너 0건 (블라인드 3/3 전원 `1`). |
| 3. 손맛(피드백·사운드) | **1** | 7종 WebAudio와 팝·버스트·`Combo ×N`은 있으나, `dropKey` 전역 리마운트(`64/64` 셀 동시 낙하·`06.png` 셀 이탈), 무배경 분홍 `Combo ×2`의 활성 타일 침범, 캐스케이드 피치 상승·`warm()` 프리워밍 부재, `reduced-motion`에서 HUD `+N` float `49회` 및 `<Confetti>` 1개 잔존 (블라인드 3/3 전원 `1`). |
| 4. 읽기 쉬움 | **1** | 글리프 대비(`4.40~7.26:1`)·HUD 텍스트(`7.67~9.16:1`)는 통과하나, **WCAG/Machado CVD `13/26` 비텍스트 실패**(보드 표면 `1.00:1`, 6종 셀 배경 `1.21~1.32:1`·테두리 `2.05~2.80:1`), Deutan(`초록↔빨강 ΔE 12.7`)·Tritan(`핑크↔빨강 ΔE 9.0`, `시안↔초록 ΔE 9.7`) 충돌, 유독 작은 `⬢` 글리프, 스피커 상태 불명확·저대비 Submit, `1480` vs `1,480` 숫자 표기 불일치 및 `Play again` vs `press New Game` 모순 카피 (블라인드 3/3 전원 `1`). |
| 5. 난이도 곡선 | **1** | 200시드 초기 무매치·유효 수 평균 `13.83`·교착 자동 셔플은 동작하나, 30수 단순 3매치 단일 루프뿐이며 4·5매치/L·T 특수 보석·보너스 배율·무입력 힌트·저턴(`≤5`) 긴장 경고·목표 별점·셔플 안내가 전무하고 `shuffleBoard` 폴백(`engine.ts:295`)은 `hasPossibleMove` 미재검증 (블라인드 3/3 전원 `1`). |
| 6. 다시 하고 싶음 | **1** | 자연 3판 완주 오류 `0/0`·`best:gem-match`·`recordFinish`→`stats:gem-match`(`plays 1→2`)·리더보드 연동은 정상이나, 매 수마다 `bestRef`를 덮어써 런 기준선이 사라지고 `View board`·결과 공유·목표/등급·일일 시드가 부재하며 게임오버 카드 컨페티 누수·모순 카피가 완결성을 저해함 (블라인드 3/3 전원 `1`). |
| 7. 모바일 390 | **2** | 콜드 `CLS 0`·`overflowX 0`·초기 `foldClipPx 0`로 초기 한 화면에 8×8 판과 힌트가 수용되어 블라인드 3인 중 2명이 `2`를 부여했으나, `03.png` 스크롤 시 스티키 헤더 HUD 절단·2행 `76px` HUD·`360`/`390` 게임오버 보드 **`+102px`/`+72px` 강제 신장**·`ux-audit small=64`·`touchNone=48`·`noFeedback=12+`가 잔존함 (블라인드 `2·1·2`, 중앙값 `2`). |
| 8. 세계관 | **0** | 바깥 R7c 크림 정원 틀만 적용되고 **`GARDEN_PAPER_BOARD` 미편입**: 다크 남보라 슬랩(`14.06:1`)·핫핑크 `New Game`에 앰버 글로우 충돌·평면 단색 유니코드 기호·OS 3D 이모지(`🔊`/`🔇`, GOAL `· 👆`)·`GameOverlay tone="neon"`으로 정원 세계관과 완전 단절 (블라인드 `0·0·1`, 중앙값 `0`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, `8 → 18 / 24`, 저장 키·공용 셸 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:gem-match` 평문 양의 정수 `'max'`, `mergeRules.ts:31`, `recordFinish('gem-match')` → `stats:gem-match`, `leaderboard.ts:42`), `src/lib/games/gemmatch/engine.ts` 기존 export 계약(`SIZE`, `COLORS`, `EMPTY`, `MIN_MATCH`, `MOVES_START`, `GEM_SCORE`, `cloneGrid`, `areAdjacent`, `swapCells`, `findMatches`, `clearMatches`, `applyGravity`, `refill`, `resolveSteps`, `resolveBoard`, `swap`, `hasPossibleMove`, `makeBoard`, `shuffleBoard`, `newGame` 및 `engine.test.ts` 20건 호환), `RULES.md`, `package.json`, `e2e/` 기존 테스트에는 파괴적 변경이 없다. 새 `localStorage` 키는 **0개**다.

1. **[Ha] 정원 종이 판(`GARDEN_PAPER_BOARD` + `gemmatch/garden.ts`) · 커팅 패싯 SVG 정원 보석 6종 + 색약 이중부호화 WCAG/Machado CVD `0`실패 · 1행 `44px` 고정 HUD(`compactHeader` + `newGameVariant="ghost"`) · `GameOverlay tone="cozy" compact keepSeat` 보드 신장 `0px` · 표기/카피 정합**
   - **코드 근거**: `gardenRollout.ts:66, 74, 211-254` (다크 슬랩 `14.06:1`), `GameGemMatch.tsx:26-33, 283-294, 332-388`, `GameButton.tsx:9-10`, `loadingBox.ts:56` (WCAG/CVD 13/26 실패, Deutan `ΔE=12.7`·Tritan `ΔE=9.0/9.7` 충돌, 작은 `⬢`, 전 4뷰포트 2행 `76px` HUD·2줄 핫핑크 `New Game`, `360`/`390` 종료 보드 `+102px`/`+72px` 신장, 컨페티 누수, `1480`/`1,480`·`Play again`/`New Game` 카피 충돌).
   - **수정 내용**: ① `gem-match`를 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 편입하고 `src/lib/games/gemmatch/garden.ts`에 6종 보석(고유 실루엣+내부 커팅 패싯+광택 하이라이트 커스텀 SVG, 6색 간 Machado CVD 전 유형 `ΔE ≥ 25` 및 WCAG 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1` `0`실패)과 플랫 SVG 음소거·UI 아이콘을 구현, ② `GameShell compactHeader readableLabels newGameVariant="ghost"` + `loadingBox.ts:56` 정합으로 **4뷰포트(`360×740`, `360×780`, `390×844`, `1440×900`) 1행 `44px` HUD·`CLS 0`·`foldClipPx === 0px`** 달성, ③ `GameOverlay tone="cozy" compact keepSeat quietNext`로 **`360`/`390` `boardStretchPx === 0px`·컨페티 카드 내부 클립·`toLocaleString()` 통일·모순 카피 해소**를 구현.
   - **사전 가설 Ha**: `세계관` **+2** (`0 → 2`) · `읽기 쉬움` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`) · `모바일 390` **+1** (`2 → 3`).

2. **[Hb] 개별 셀 낙하(전역 `dropKey` 64셀 리마운트 제거) · `runIdRef` 비동기 레이스 차단 · 실시간 드래그 스왑 미리보기 + 전 행 터치 스와이프 · 키보드 화살표/WASD/Enter+roving tabindex+`:focus-visible` 복구(`ux-audit small=0`) · `400ms` 쉴드 · UX #8 확인 모달 · `visibilitychange`/`blur` 핸들링 · `keydown` 수정자 가드 · `reduced-motion` `float="above"` & `0`-잔상 · 불투명 배지 `Combo ×N` & 캐스케이드 피치 스케일**
   - **코드 근거**: `GameGemMatch.tsx:69, 75, 101-110, 150-254, 285, 289, 322, 332-388`, `GameShell.tsx:44-52`, `useGameSound.ts:18, 159-184` (`64/64` 셀 전역 `.gm-drop` 리마운트·`06.png` 이탈, `restart()` 비동기 덮어쓰기 레이스, `onPointerMove` 부재, 0/7행 `pan-y` 충돌 93.5% 판, `ux-audit small=64`/`noFeedback=12+`, 인라인 `boxShadow`의 `focus-visible:ring-2` 덮어쓰기·키보드 0%·64 Tab stops, `earlyCheckMs=14ms` 쉴드 관통, UX #8 무확인, `visibilitychange`/`blur` 0건, `reduced-motion` HUD `+N` float 49회 & `<Confetti>` 잔존, 무배경 `Combo ×2` 침범).
   - **수정 내용**: ① 안정 셀 ID 또는 낙하 거리 기반 개별 셀 애니메이션으로 교체해 실제 이동·리필된 보석만 부드럽게 낙하시키고, `runIdRef` 세대 토큰으로 `restart()` 시 진행 중 캐스케이드의 상태 오염을 원천 차단, ② `onPointerMove` 드래그 방향 미리보기·전 행 안전한 스와이프·캐스케이드 직후 1수 입력 버퍼링 추가, ③ 보드 셀에 **roving `tabIndex` + 화살표/WASD 커서 이동·Enter/Space 선택/스왑·Esc 취소 + 인라인 `boxShadow`와 분리된 고대비 `:focus-visible` 아웃라인**을 적용하고 `role="grid"` + 44px 액션 구조로 **`ux-audit` `small: []`·`noFeedback: []`** 달성, ④ **`400ms` 오버레이 쉴드**, 진행 중 `New Game` **UX #8 확인 모달**, `visibilitychange`/`blur` 애니메이션 안전 정지, `keydown` 수정자 가드, `float="above"` 전환 + `reduced-motion` `0`-잔상, 가독성 높은 크림/우드 배지형 `Combo ×N` + 캐스케이드 배수별 상승 피치 & `warm()` 프리워밍 적용.
   - **사전 가설 Hb**: `조작감` **+2** (`1 → 3`) · `손맛(피드백·사운드)` **+1** (`1 → 2`).

3. **[Hc] 무입력 힌트(유효 스왑 펄스) · 4/5매치 및 L/T 전략 깊이 보강 · 잔여 수 `≤ 5` 긴장 연출 · 막힘 자동 셔플 안내 토스트 & 폴백 재검증 · `runStartBest` 정확한 `New Best!` · 목표 별점/마일스톤 · `View board` 복기 · 결과 공유**
   - **코드 근거**: `engine.ts:85-121, 174-197, 271-296`, `GameGemMatch.tsx:139-154, 195-208, 383-388` (특수 보석/4·5매치 보상·무입력 힌트·저턴 경고·목표 별점·셔플 안내·`View board`·공유 전무, `shuffleBoard` 폴백 `makeBoard` 미재검증, `prevBest` 기준선 소실).
   - **수정 내용**: ① 5초 무입력 시 유효 스왑 쌍을 부드럽게 펄스 안내하는 **힌트 시스템**과 잔여 수 `≤ 5` 시 Moves 칩 긴장 강조 연출 추가, ② 기존 `engine.ts` 순수 export 계약을 보존하면서 4·5매치/L·T 생성 시 전략적 보상(라인 클리어/폭탄/컬러 클리어 또는 명확한 보너스 규칙 — 규칙·카피 변경 시 `registry.ts`/`gameIntros.ts` 동시 동기화 및 `consistency.mjs --strict` 0모순 유지) 및 `shuffleBoard` 폴백 `hasPossibleMove` 재검증·셔플 토스트 추가, ③ 런 시작 최고점 `runStartBest` 기준 정확한 `New Best!` 판정·목표 별점/마일스톤 게이지·완료 모달 **`View board` 복기 토글 및 텍스트 결과 공유** 제공(새 `localStorage` 키 0).
   - **사전 가설 Hc**: `난이도 곡선` **+1** (`1 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+10** (장부 **`8 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[2, 3, 2, 2, 2, 2, 3, 2]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`3.87 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.2 / 10`**, 개선폭 **`Δ ≥ +3.3`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `gem-match` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·기존 엔진 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:gem-match` 평문 정수 `'max'`, `mergeRules.ts:31`, `recordFinish('gem-match')` → `stats:gem-match`, `leaderboard.ts:42`), `src/lib/games/gemmatch/engine.ts` 기존 export 시그니처 및 `engine.test.ts` 20건 호환, `RULES.md`, `package.json`, `e2e/` 기존 테스트 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트·엔진 테스트 신규 선행 작성 (`src/components/games/GameGemMatch.test.tsx`, `src/lib/games/gemmatch/garden.test.ts`)**:
   - 현재 부재한 `GameGemMatch.test.tsx`와 `gemmatch/garden.test.ts`를 선행 작성하고 `engine.test.ts`를 확장해 `dropKey` 비전역 개별 낙하, `restart()` 중 비동기 레이스 차단, 키보드 화살표/WASD/Enter+roving tabindex+`:focus-visible` 복구, `400ms` 쉴드, UX #8 확인 모달, `visibilitychange`/`blur` 핸들링, `keydown` 수정자 가드, `reduced-motion` `float="above"` & `0`-잔상, 무입력 힌트·저턴 경고·셔플 안내·`runStartBest` 정확한 `New Best!`·`View board`·공유가 main 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/check-routes.mjs && node scripts/checks/consistency.mjs --strict` 모순 0건, `gemmatch/engine.test.ts`·`GameGemMatch.test.tsx`·`garden.test.ts`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts`·`loadingBox.test.ts`·`metaDescriptionNumbers.test.ts` 통과 확인, UI·특수 보석·힌트·조작이 바뀐 `/gem-match` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[c] gem-match` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `gemmatch/garden.ts` 6종 커팅 SVG 보석 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`·Machado CVD 전 유형 **0실패** (`ΔE ≥ 25`) + `360×740`·`360×780`·`390×844`·`1440×900` 4뷰포트 1행 `44px` 고정 HUD(`CLS 0`, `foldClipPx === 0px`, `boardStretchPx === 0px`, `overlayPanelOverflowPx === 0px`) + `node scripts/ux-audit.mjs` `/gem-match` `small: []`·`zoomInputs: []`·`noFeedback: []` + `reduced-motion` `0`-잔상 + 자연 3판 완주 오류 `0/0` + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.2 / 10`** (`Δ ≥ +3.3`) · 장부 **`8/24 → ≥18/24`** 목표 검증.
