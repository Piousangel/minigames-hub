# Number Memory (`number-memory`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`217c3258028be245c82c1f66a6206271cd0843ed`** (`217c3258` — 본 문서의 모든 소스 줄 번호와 실측 수치는 `217c3258` 기준)
> 캡처 경로: `docs/team/quality/number-memory-before-2026-12-22/01.png` ~ `12.png` (12장) · 계측 로그 `docs/team/quality/number-memory-before-2026-12-22/number-memory-217c3258-before-log.json` (로컬 정적 빌드 `out/` · `?ref=qa` · `/api/**` 목/차단 · `baseUrl: "static-out-bundle"`)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-23.md`)**: `number-memory`는 최근 4일 지표에서 `12-20` **73위(`0명 / 0건`, 대상 100개)**, `12-21` **72위(`0명 / 0건`, 대상 100개)**, `12-22` **73위(`0명 / 0건`, 대상 100개)**, `12-23` **69위(`0명 / 0건`, 대상 90개)**를 기록했으며(`2026-12-23` 창 `2026-12-08 01:18 ~ 2026-12-22 01:18 UTC`, 표본 부족), 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과`·점수 등록 상위 표)**: 최근 4일 지표(`2026-12-20` ~ `2026-12-23`, 주간 외부 사람 `11→10→10→7명`) 모두 상위 표 미등재(14일 누적 `0명 / 0건`).
- **기준값 판정**: `view 0`, `n = 0 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측·저장·리더보드 계약 확인 (저장·`recordFinish`·리더보드 정상)**:
  - `src/components/GameRenderer.tsx:40, 210-211`이 `storageKey="best:number-memory"`를 전달하고, `src/components/games/GameNumberMemory.tsx:107-111, 127-151`이 정답 통과 및 종료 시 `localStorage.setItem(storageKey, String(next.reached))`로 평문 정수 최고 도달 레벨을 저장한다(`src/lib/auth/mergeRules.ts:10, 27, 32, 39` `'number-memory': 'max'`, `src/lib/leaderboard.ts:45, 92-94` `'number-memory': { label: 'Level' }` 등록 · `hasLeaderboard('number-memory') === true`).
  - 오답 종료(`next.over`) 시 `recordFinish(storageKey.replace(/^best:/, ''))`(`GameNumberMemory.tsx:127`)를 호출해 `stats:number-memory` (`{ plays, wins: 0 }`) 누적 저장 및 `'finish'` 비콘(`src/lib/gameStats.ts:90-94`)을 전송한다(`src/lib/games/gameMeta.ts:95, 196-198` `isEndless('number-memory') === true`, `src/lib/gameStats.consistency.test.ts:20-37` 통과).

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성·모션·오버플로 프로브 요약 (`217c3258`, 프로덕션 `out/`)

- **자연 플레이 3판** (`naturalPlay`, 실 `Math.random`·실 `Date.now` · 100% 헤드리스 Playwright · `/number-memory?ref=qa` · `/api/**` 목/차단):

| 판 ID | 뷰포트·입력 | 첫 준비(`firstReadyMs`) | 통과 레벨 → 종료 | `best:number-memory` | `stats:number-memory` | `played:all` | 모달 제목 / 내 오답 표시 | 재도전 | 콘솔 / 페이지 오류 |
|---|---|---:|---|---|---|---|---|---|---|
| `nat-390-touch` | `390×844` 터치 키패드 | 353 ms | Lv 1→3 통과 · Lv 4 오답 | `"3"` | `{"plays":1,"wins":0}` | `["number-memory"]` | `New best! Level 3` / **없음 (`false`)** | `Play again` 정상 | `0 / 0` |
| `nat-360-touch` | `360×740` 터치 키패드 (2연속) | 356 ms | 1판 Lv 1→2 · Lv 3 오답 / 2판 Lv 1 오답 | `"2"` | `{"plays":1→2,"wins":0}` | `["number-memory"]` | `New best! Level 2` · `Reached level 0` / **없음 (`false`)** | 정상 | `0 / 0` |
| `nat-1440-desktop-kbd` | `1440×900` 물리 키보드 | 351 ms | Lv 1→4 통과 · Lv 5 오답 | `"4"` | `{"plays":1,"wins":0}` | `["number-memory"]` | `New best! Level 4` / **없음 (`false`)** | `Enter` 재시작 정상 | `0 / 0` |
| **요약** | 3뷰포트 3판(+재시도) | 351~356 ms | **3/3 완주·재도전 정상** | 저장 정상 | `plays 1→2` 정상 | 정상 | **3/3 내 오답 Diff 누락** | 정상 | **총 `0 / 0`** |

- **조작·접근성·안전장치·모션·고레벨 오버플로 프로브 (`360×740`, `390×844`, `1440×900`)**:
  - **[치명] 키보드 포커스 버튼 `Enter` 하이재킹 (`enterOnFocusedDigitButtonHijackedAsSubmit: true`)**: `GameNumberMemory.tsx:168-194` 전역 `window` `keydown` 리스너가 `isTypingTarget(e.target)`만 검사해 `<button>`을 통과시킨다(`:180, 187-189`). 키보드 사용자가 `Tab`으로 `Digit 1`에 포커스를 두고 `Enter`를 누르면 숫자 `1` 입력 대신 `e.preventDefault()` 후 **`doSubmit()`이 강제 호출되어 즉시 게임오버**된다.
  - **[치명] `keydown` 수정자 키(`Ctrl`/`Meta`/`Alt`) 및 `e.repeat` 가드 완전 누락**: `input` 단계에서 `Ctrl+1` → **`"1"` 입력 누수**, `Meta+2`(`Cmd+2` 탭 전환) → **`"2"` 입력 누수 + `e.preventDefault()` 가로채기** 실측(`ctrl1LeakedDigit: true`, `meta2LeakedDigit: true`). `over` 단계에서 `Enter` `repeat: true` 발화 시 즉시 오버레이가 닫히고 새 판이 시작됐다(`repeatEnterRestartedOver: true`).
  - **[치명] `400ms` 오버레이 쉴드 부재 · UX #8 무확인 리셋 · `visibilitychange`/`blur` 리스너 0건**:
    - **`400ms` 쉴드 실패 (`overlayShield400ms.passed: false`)**: 오답 제출 직후 **`earlyCheckMs: 53ms`**에 `Try again` 클릭 시 `overlayPointerEvents: "auto"`, `buttonDisabledImmediately: false`, **`clickPassedThroughImmediately: true`**로 즉시 모달이 닫히고 새 판으로 넘어갔다(`GameNumberMemory.tsx:345-373`).
    - **UX #8 확인 모달 실패 (`ux8ConfirmModal.passed: false`)**: Level 3 입력 중 상단 `New Game` 1클릭 시 확인 대화상자 `0건`(`confirmDialogVisibleCount: 0`)으로 즉시 Level 1 초기화(`levelAfter1ClickNewGame: "1"`, `:96, 219`).
    - **`visibilitychange`/`blur` 미정지 (`visibilityAndBlurPause.pausedOnHiddenOrBlur: false`)**: Level 3(`showDurationMs: 1900ms`, `:29-31`) 노출 중 `document.hidden = true` + `visibilitychange` + `window.blur` 후 `2300ms` 대기 시 타이머가 멈추지 않아 숨김 상태에서 이미 `input` 단계로 전환됐다(`inputNowVisibleWhileHidden: true`).
  - **[치명] `prefers-reduced-motion: reduce` 잔여 애니메이션 3종 실측 (`reducedMotion`, `390×844`)**:
    - **카운트다운 바 계속 애니메이션**: `.nm-bar-run`이 `GameNumberMemory.tsx:26, 269`와 `globals.css` `prefers-reduced-motion` 블록 모두에서 누락되어 `barAnimationName: "nm-shrink"`, `barAnimationDuration: "1.3s"`, `barRunningAnimationsCount: 1`로 계속 동작한다.
    - **헤더 `+1` 영구 고착 (`stuckFloatsAfter2Levels.count: 2`)**: `GameNumberMemory.tsx:216`이 `float: true`(`'above'` 미사용)를 넘겨 `GameShell.tsx:44-49`의 `skipFloat`을 우회 → 레벨업 2회 후 `"+1"` DOM 2개가 `opacity: 1`, `animationName: "none"`으로 영구 고착된다(정상 모션에서도 `GameShell.tsx:85` `-top-1` 위치로 인해 `06.png`처럼 `+1`이 `Level 6` 숫자 `6`과 직접 겹침).
    - **승리 `<Confetti>` 캔버스 마운트**: `New best!` (`variant="win"`) 시 `GameOverlay.tsx:157`의 `<Confetti>` 캔버스 `1개`가 마운트된다(`confettiCanvasCount: 1`).
  - **[치명] 고레벨(12자리) 입력창 경계 돌파 오버플로 & 임의 `break-all` 줄바꿈 (`07.png`, `11.png`)**:
    - `GameNumberMemory.tsx:283-288` 입력창 `max-w-72`(`288px`) + `text-4xl`(`36px`)에 동적 폰트 축소/줄바꿈이 없어 Level 12 (`453200545508`) 입력 시 `boxScrollWidth > boxClientWidth`(`overflowPx: 2`, `11.png`에서 `4`와 `8`이 입력창 좌우 테두리를 뚫고 돌출).
    - 노출 단계(`:260-264`, `07.png`)에서도 12자리 숫자가 3~4자리 청킹 없이 `453200545` / `508` (9+3) 2줄로 기형 `break-all` 줄바꿈된다.
  - **[치명] 매 라운드 세로 보드 높이 급변 + 모바일 입력창 포커스/키패드·카피 불일치**:
    - `GameNumberMemory.tsx:233`이 `phase === 'over' ? 'min-h-[26rem]' : 'aspect-[4/3]'`만 두고 `input` 키패드 높이(`354px`)를 고정하지 않아 매 라운드 `show` ↔ `input`에서 보드 높이가 **`+54 ~ +108px`**, `over`에서 **`+116 ~ +170px`** 급변한다.
    - `[data-testid="numbermemory-input"]`는 `<div role="textbox">`이며 `tabIndex === null`이라 탭해도 포커스가 이동하지 않고(`isActiveElement: false`, Tab 순회 누락) 시스템 가상 키패드가 열리지 않으며, `input` 단계 보드 내부 Tab stop이 13개(roving tabindex 부재)다. `GameButton` 포커스 링은 `120ms` `.btn-press` 트랜지션 후 `#c9b6f2` `2px` 링이 표시된다(`focusRingAfterTransition250ms.ringVisible: true`).
    - Tailwind v4 캐스케이드에서 `GameButton.tsx:28` 기본 `text-sm`이 `GameNumberMemory.tsx:300, 309, 317, 325`의 `text-lg`를 덮어써 키패드 숫자가 `18px` 대신 **`14px`**로 축소 렌더된다.
    - 카피·상태 모순: `over` 힌트가 `"Press Start to play again."`(`:206`, 실제 버튼 `Play again`/`Try again`/`New Game`), `input` 힌트가 모바일에서도 `"press Enter."`(`:204`), `feedback === 'correct'` 300ms 동안 이미 `phase === 'show'`라 힌트가 `"Memorize the number…"`(`:202`, `06.png`)로 선노출되며, HUD `Level 12`와 모달 `New best! Level 11`(`08.png`)·`Level 6`과 `Reached level 5`(`12.png`)가 1레벨 어긋나 혼선을 유발한다.

- **결정적 장면 캡처 12장** (`docs/team/quality/number-memory-before-2026-12-22/01.png` ~ `12.png`, `217c3258`, `IHDR`/`IDAT`/`IEND` 클린 청크 · `mtime 2026-12-22T00:00:00Z` · 12/12 SHA-256 일치 · 0바이트 없음 · 오류 0/0):

| 파일 | 뷰포트 (PNG 해상도 · 크기) | `scrollY` | HUD (`w×h` · 행 수) | 보드 (`w×h`) | 장면 설명 | SHA-256 |
|---|---|---:|---|---|---|---|
| `01.png` | `360×740` (`720×1480` · `162,226 B`) | `0` | `328×44` (1행) | `328×246` | 소형 모바일 초기 화면(`idle`, 중복 `Start` + 노란 글로우, 남보라 슬랩, `Best 0`) | `3308a75204fc99b45dcfcc950e81dcee7c90a0121e1f0fcaf0db2b741c65a725` |
| `02.png` | `360×740` (`720×1480` · `140,048 B`) | `0` | `328×44` (1행) | `328×246` | 소형 모바일 Level 3 숫자 노출(`745`, 카운트다운 빈 트랙 `1.00:1` 불가시) | `e3cba43a3df7461223522e3847b0b96755955f1a9f504f5755f87c5573c3d74a` |
| `03.png` | `360×740` (`720×1480` · `178,129 B`) | `190` | 고정 헤더 침범·절단 | `328×354` | 소형 모바일 하단 스크롤(`input` `42`, 스티키 헤더가 HUD `Level 3/Best 2/New Game` 절단) | `7493140bb7a81f7cabe35d24b045b9fe72fc0cf679d00ce886d5407cc6fd315f` |
| `04.png` | `390×844` (`780×1688` · `223,217 B`) | `0` | `358×44` (1행) | `358×268.5` | 표준 모바일 초기 화면(`idle`, 중복 `Start`, 크림 정원 vs 남보라 밤판 `14.06:1`) | `8958c80ca34a0d981647cfe0d4bf02ad24a83f04c75f3e4205e916328ceece7a` |
| `05.png` | `390×844` (`780×1688` · `169,387 B`) | `0` | `358×44` (1행) | `358×354` (**`+85.5px`**) | 표준 모바일 Level 5 입력(`662`, 보드 세로 급팽창, 자릿수 슬롯 0, `press Enter` 힌트) | `0437791fe7ac482a63473f0b21d9c16269d049203fbcab3bf56c97c52d3debe0` |
| `06.png` | `390×844` (`780×1688` · `190,347 B`) | `0` | `358×44` (1행) | `358×268.5` | 표준 모바일 Level 5→6 정답 플래시(`+1` 플로트가 `Level 6` 숫자 `6`에 직접 겹침, `Memorize` 선노출) | `676580af8e8575cab9a4e9b78aeea302da5bb96eb35bfab023fdbd94915ade60` |
| `07.png` | `390×844` (`780×1688` · `201,685 B`) | `0` | `358×44` (1행) | `358×268.5` | 표준 모바일 Level 12 노출(`453200545` / `508` 9+3 기형 `break-all` 줄바꿈, 청킹 부재) | `c1aba609d6088918479ff085b81e55fccd9592fb405c6b6f28a1665c9f7e2714` |
| `08.png` | `390×844` (`780×1688` · `232,654 B`) | `0` | `358×44` (1행) | `358×416` (**`+147.5px`**) | 표준 모바일 `New best! Level 11` 종료 모달(보드 급팽창, 오답 Diff 0, `Level 12`/`11` 어긋남, `Press Start`) | `3762835273b98dd17e68892612b84c7e360ae6b116119f5dd11000ecd6177389` |
| `09.png` | `1440×900` (`1440×900` · `117,798 B`) | `0` | `400×44` (1행) | `400×300` | 데스크톱 초기 화면(크림 정원 속 넓은 남보라 여백, 중복 `Start` CTA) | `52faefb7ee28db9de3bf4e4e037574db55af769ecdff239f2a47e979deaa296d` |
| `10.png` | `1440×900` (`1440×900` · `108,063 B`) | `0` | `400×44` (1행) | `400×300` | 데스크톱 Level 7 숫자 노출(`5250080`, 덩어리 미구분, 카운트다운 빈 트랙 불가시) | `89ad365f99d1afd4518342c0f4e0fe10bfd6d67c2c0f02c794ff654e76585c2d` |
| `11.png` | `1440×900` (`1440×900` · `117,227 B`) | `0` | `400×44` (1행) | `400×354` (**`+54.0px`**) | 데스크톱 Level 12 입력(`453200545508`이 `max-w-72` 입력창 좌우 경계 밖으로 돌출!) | `1c933b7dc3fccf68404a0b21d8b1297833299ae1b9349bff23bd084495a51c0c` |
| `12.png` | `1440×900` (`1440×900` · `115,780 B`) | `0` | `400×44` (1행) | `400×416` (**`+116.0px`**) | 데스크톱 `Reached level 5` 패배 모달(`tone="neon"` 코랄 이중 테두리, 비활성 `Submit` `3.02:1`, 오답 Diff 0, `Press Start`) | `e8c0ec8e4977a11b5d08dfddd6f336ad6b92edaa94e3318854ae79a614a72c54` |

- **레이아웃·터치·WCAG 2.1 + Machado CVD 실측 (`217c3258`, `number-memory-217c3258-before-log.json` 기준)**:
  - **4뷰포트 레이아웃·CLS·HUD·보드 신장 (`overflowX = 0`, `foldClipPx = 0`, `overlayPanelOverflowPx = 0`, 오류 `0/0` 전 구간)**:
    - `360×740` (`firstReadyMs: 381`, `CLS: 0`, `ssrH 386 → hydH 386`): HUD `328×44` 1행(`0px` 점프), 보드 `328×246` (`idle`/`show`) → `328×354` (`input`, **`+108.0px`**) → `328×416` (`over`, **`+170.0px`**).
    - `360×780` (`firstReadyMs: 373`, `CLS: 0`, `ssrH 386 → hydH 386`): HUD `328×44` 1행, 보드 `328×246 → 354 (+108.0px) → 416 (+170.0px)`.
    - `390×844` (`firstReadyMs: 361`, `CLS: 0`, `ssrH 408.3 → hydH 408.5`): HUD `358×44` 1행, 보드 `358×268.5 → 354 (+85.5px) → 416 (+147.5px)`.
    - `1440×900` (`firstReadyMs: 363`, **`CLS: 0.01517`** 하단 섹션 `0.0065`+`0.00867`, `ssrH 440 → hydH 440`): HUD `400×44` 1행, 보드 `400×300 → 354 (+54.0px) → 416 (+116.0px)`.
  - **`scripts/ux-audit.mjs` (`390×844` 터치) 및 4페이즈 확장 감사**: 공식 `ux-audit.mjs`(초기) `small: []`, `zoomInputs: []`, `overflowX: 0`, `touchNone: []`, `noFeedback: []`; 4페이즈 확장 감사 `over` 단계에서 **`small: 1건`** (`overlay-leaderboard` `177×16px`, `<44px` 미달).
  - **WCAG 2.1 + Machado (2009) CVD 전수 감사 (`41쌍` 검사 — 일반 시력 `16/41` FAIL · CVD 포함 `16/41` FAIL)**:
    - **세계관 단절**: 밤 정원 슬랩 `#2e2342`/`#241c4a` vs 크림 정원 `#fffaf0` = **`14.06:1` / `15.06:1`**.
    - **실패 16쌍 (비텍스트 구조 14건 + 비활성 버튼 텍스트 2건, 정상·P/D/T 전원 실패)**:

| 대상 쌍 | 유형 (기준) | 색 (`fg` / `bg`) | Normal / Protan / Deutan / Tritan | 비고 |
|---|---|---|---|---|
| `board-surface vs slab-top` · `stat-pill-bg` · `keypad-ghost-bg` | non-text (`3.0`) | `#2e2342` / `#2e2342` | **`1.00 / 1.00 / 1.00 / 1.00`** | 3개 면 모두 슬랩과 동일 |
| `input-box-bg` · `countdown-track` vs `board-surface` | non-text (`3.0`) | `#2a2150` / `#2e2342` | **`1.00 / 1.01 / 1.01 / 1.00`** | 카운트다운 빈 트랙 사실상 불가시(`02/07/10.png`) |
| `board-border` · `stat-pill-border` · `input-box-border` · `keypad-ghost-border` | non-text (`3.0`) | `#514567` / `#2e2342` | **`1.67 / 1.66 / 1.67 / 1.67`** | 4개 경계선 전원 미달 |
| `overlay-panel vs backdrop` · `overlay-lb-input-bg` · `overlay-lb-input-border` | non-text (`3.0`) | `#29214f` / `#261e48` 등 | **`1.04` · `1.01` · `1.68`** | 모달·리더보드 입력창 경계 미달 |
| `overlay-win-border` · `overlay-lose-border` vs `backdrop` | non-text (`3.0`) | `#506962` · `#7d5260` | **`2.59 / 2.64 / 2.56 / 2.56`** · **`2.39 / 2.20 / 2.51 / 2.37`** | `current/40` 테두리 미달 |
| `submit-disabled-text vs disabled-bg` | text (`4.5`) | `#251e2d` / `#7c6d9a` | **`3.44 / 3.46 / 3.44 / 3.48`** | 키패드 비활성 `✓` (`opacity-50`) AA 미달 |
| `overlay-lb-submit-disabled-text vs bg` | text (`4.5`) | `#5c7aa7` / `#2c2a58` | **`3.02 / 3.13 / 2.94 / 3.01`** | 리더보드 비활성 `Submit` AA 미달 |

    - **Machado CVD 의미 색상 충돌 (`ΔE76 < 15`)**: `correct_green400 (#4ade80)` vs `lose_neonred (#ffa184)` Normal `91.5` → **Deutan `ΔE=2.6`**, `win_neongreen (#8fd98a)` vs `lose_neonred (#ffa184)` Normal `70.4` → **Deutan `ΔE=4.3`**, `accent_lavender (#c9b6f2)` vs `muted_lavender (#cdbde8)` Normal **`ΔE=9.4`** · Protan `8.5` · Deutan `8.3` · **Tritan `ΔE=2.6`**. 라벤더 버튼(`#c9b6f2`)에 노란 앰버 글로우(`rgba(251,191,36,0.45)`, `GameButton.tsx:10`)가 충돌.
    - **통과 항목 (25/41)**: HUD 라벨(`8.39:1`)·값(`7.98:1`), 활성 버튼 텍스트(`9.54:1`), 노출 숫자(`7.98:1`), 입력 숫자(`13.34:1`), 키패드 글자(`13.31:1`), 힌트(`8.99:1`), 오버레이 승/패 제목(`10.02/7.70:1`).

- **코드 핵심 줄 번호 (`nl -ba`, Before 커밋 `217c3258` 기준) 및 카피·자동 게이트 대조**:
  - 저장·병합·계측·메타·리더보드: `src/components/GameRenderer.tsx:40, 210-211`, `src/components/games/GameNumberMemory.tsx:107-111, 127-151`, `src/lib/auth/mergeRules.ts:10, 27, 32, 39`, `src/lib/games/gameMeta.ts:95, 196-198`, `src/lib/leaderboard.ts:45, 92-94`, `src/lib/gameStats.ts:90-94`, `src/lib/gameStats.consistency.test.ts:20-37`.
  - 엔진·UI 결함 지점: `src/lib/games/numbermemory/engine.ts:1, 16-26, 35-42, 45-53, 59-65, 74-85, 88-90` (`generateNumber`·`newGame`·`nextNumber`·`submit`·`isCorrect`); `src/components/games/GameNumberMemory.tsx:17-26` (`NM_STYLE` `.nm-bar-run` reduced-motion 누락), `:29-31` (`showDurationMs`), `:33` (`DIGIT_KEYS`), `:77-94` (`reveal`·`visibilitychange`/`blur` 부재), `:96-101` (`start` UX #8 무확인), `:116-154` (`doSubmit`·`recordFinish` `:127`·오답 비교 상태 미보존), `:168-194` (`keydown` 수정자/`e.repeat`/포커스 버튼 `Enter` 하이재킹), `:200-207` (`hint` 선노출·`press Enter`·`Press Start` 불일치), `:214-224` (`GameShell` `float: true` `:216`·중복 `Start` `:220`), `:226-237` (`aspect-[4/3]` vs `min-h-[26rem]` 보드 요요), `:238-274` (`correct` 플래시·`break-all` `:260`·`.nm-bar-run` `:269`), `:277-328` (`role="textbox"` `tabIndex` 부재 `:283-289`·`max-w-72` `text-4xl` 오버플로·키패드 `text-lg` `:300, 309, 317, 325`), `:330-343` (중복 `Start` CTA), `:345-373` (`GameOverlay tone="neon"`·`400ms` 쉴드 부재·내 오답 Diff 0); `src/components/game-shell/GameShell.tsx:44-52, 79-90, 158-170`, `src/components/game-shell/GameOverlay.tsx:31-44, 157-166`, `src/components/game-shell/GameButton.tsx:9-13, 28`, `src/components/game-shell/OverlayScoreSubmit.tsx:51-60, 173-190`, `src/lib/sound/useGameSound.ts:18, 65, 75, 79, 93, 98, 176`, `src/lib/games/gardenRollout.ts:69, 72, 212-256`, `src/lib/games/loadingBox.ts:52`, `src/lib/games/registry.ts:46, 992-1022`, `src/lib/games/gameIntros.ts:75-76`, `src/lib/games/objectives.ts:32`, `src/lib/games/collections.ts:158, 175-176, 212`, `src/lib/games/strategyClaims.test.ts:107-110`.
  - **카피 ↔ 코드 대조 (`consistency.mjs --strict` 모순 0)**: `registry.ts:992-1022`·`gameIntros.ts:75-76`·`objectives.ts:32`·`strategyClaims.test.ts:107-110`의 `1s + 0.3s/digit`(최대 6초)·선행 0 금지·레벨 자릿수 상한 규칙은 엔진과 일치하나, 게임 UI 내부에서 `Press Start to play again.`(`:206`)과 실제 버튼 `Play again`/`Try again`/`New Game`, 모바일 `press Enter.`(`:204`)와 온스크린 `✓` 버튼, `CORRECT — LEVEL 6`과 `"Memorize the number…"`(`:202`)가 상호 불일치한다.
  - **자동 게이트 현황 (`217c3258`)**: `vitest` 7파일 **178/178 통과**(`numbermemory/engine.test.ts` 13, `GameNumberMemory.test.tsx` 2, `gardenRollout.test.ts` 5, `gameStats.consistency.test.ts` 110, `mergeRules.test.ts` 8, `loadingBox.test.ts` 8, `strategyClaims.test.ts` 32), `pnpm build` 성공(`325/325`쪽, Number Memory 경고 0), `node scripts/check-routes.mjs` (118게임+54허브 OK), `pnpm check:consistency --strict` **`게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`**. `e2e/smoke.spec.ts:684-686`와 `e2e/garden-frame.spec.ts:186-192`는 초기 로드·초기 대비만 검사하므로 매 라운드 보드 급팽창·Level 12 입력창 돌출·WCAG/CVD 16/41 실패·`Enter` 버튼 하이재킹·`Ctrl`/`Meta` 누수·`400ms` 쉴드·UX #8·`visibilitychange`·`reduced-motion` 3종 잔여 애니메이션을 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`nm-blind-1-1222`, `nm-blind-2-1222`, `nm-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들, PNG `IHDR`/`IDAT`/`IEND` 클린 청크·`mtime 2026-12-22T00:00:00Z` 통일, 12/12 SHA-256 일치)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0, 상용 기준: Human Benchmark·Lumosity·Peak·Elevate = 8.5~9.5점)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 블라인드 8축 원점수 | 8축 합계(/24) |
|---|---:|---|---|---:|
| `nm-blind-1-1222` | **3.6** | 출시 불가 | `[1, 1, 1, 1, 1, 1, 1, 0]` *(브랜드 `0/3`)* | 7 |
| `nm-blind-2-1222` | **4.2** | 출시 불가 | `[1, 1, 1, 0, 1, 1, 1, 1]` *(모바일UX `0/3`)* | 7 |
| `nm-blind-3-1222` | **4.5** | 출시 불가 | `[2, 1, 1, 1, 1, 1, 1, 1]` *(첫 인상 `2/3`)* | 9 |
| **집계** | **평균 `4.10` · 중앙값 `4.20` · 편차 `0.9 ≤ 2.0` (3/3 만장일치 출시 불가)** | **출시 불가** | **8축 중앙값 `[1, 1, 1, 1, 1, 1, 1, 1]`** | **항목별 중앙값 합계 `8 / 24`** *(개인 합계 `7 / 7 / 9`, 합계 중앙값 `7 / 24`)* |

- **3인 개별 핵심 지적 요약**:
  - **`nm-blind-1-1222` (`3.6 / 10.0`, `[1,1,1,1,1,1,1,0]` = `7/24`)**: 소형 모바일 입력 단계 고정 헤더 HUD 절단(`03.png`), 게임오버 내 입력값·자리별 Diff 완전 누락+레벨 표기 모순(`06/08/12.png`), 12자리 모바일 9+3 줄바꿈(`07.png`)·데스크톱 입력창 패딩 0px 오버플로우 임박(`11.png`), 정답 화면 `Memorize` 선노출·`Press Start` 유령 카피·`+1`/`6` 겹침(`06.png`)·중복 `Start` 2개·브랜드 `0/3`.
  - **`nm-blind-2-1222` (`4.2 / 10.0`, `[1,1,1,0,1,1,1,1]` = `7/24`)**: 모바일 입력 전환 시 스티키 헤더 HUD 클리핑(`03.png`)+매 페이즈 높이 점프(모바일UX `0/3`), 게임오버 오답 Diff 비교 부재(`08/12.png`), 숫자 청킹 부재·12자리 9+3 줄바꿈(`07.png`)·입력창 패딩 소멸(`11.png`), `+1` 배지 숫자 `6` 겹침(`06.png`)·중복 `Start`·`Press Start`/`Enter` 문구 모순·HUD/결과 1레벨 어긋남, 다크 퍼플 브랜드 단절·트랙/`Submit` 저대비.
  - **`nm-blind-3-1222` (`4.5 / 10.0`, `[2,1,1,1,1,1,1,1]` = `9/24`)**: 모바일 입력 화면 스티키 헤더 HUD 침범(`03.png`), 12자리 9+3 기형 줄바꿈(`07.png`)·데스크톱 입력창 경계 충돌(`11.png`), 게임오버 오답 Diff 전면 누락(`08/12.png`), `+1`/`6` 겹침·정답 화면 `Memorize` 선노출·`Press Start` 오류·모바일 `press Enter`·1레벨 오차 혼동(`06/08/12.png`), 결과 과밀·저대비 `Submit`·브랜드 단절.
- **3인 공통 치명 결함 TOP 5**:
  1. **[치명] 게임오버 내 입력값·자릿수별 오답 Diff 전면 누락 (`08/12.png`)**: 정답 숫자만 보여 주고 플레이어가 무엇을 어디서 틀렸는지 비교(일치/오류 자리 하이라이트)가 전혀 없어 인지 테스트 핵심 학습·재도전 동기가 증발함.
  2. **[치명] 모바일 스티키 헤더 HUD 절단(`03.png`) & 매 라운드 보드 높이 요요(`+54~170px`)**: `360×740` 스크롤 시 고정 헤더가 `Level`/`Best`/`New Game`을 자르고, `show` ↔ `input` ↔ `over` 전환마다 보드가 54~170px씩 들썩여 모바일 UX 붕괴.
  3. **[치명] 고레벨(12자리) 숫자 청킹 부재·9+3 기형 줄바꿈(`07.png`)·입력창 경계 돌파(`11.png`)**: 12자리 노출이 `453200545 / 508`로 임의 절단되고, 입력창은 `max-w-72` `text-4xl`로 좌우 테두리를 뚫고 돌출.
  4. **[치명] 상태·카피·피드백 모순 다발 (`01/04/06/08/12.png`)**: `+1` 플로트가 `Level 6` 숫자 `6`과 직접 겹침(`06.png`), 정답 화면에 `"Memorize the number…"` 선노출, 종료 시 `"Press Start to play again."` 유령 카피, 모바일 `"press Enter."`, `idle` 중복 `Start` 2개, HUD `Level 12` vs `New best! Level 11` 1레벨 어긋남.
  5. **[치명] 브랜드 단절·WCAG/CVD 16/41 FAIL & 조작/안전장치 결함**: 크림 정원 포털 속 다크 퍼플 슬랩(`14.06~15.06:1`), 불가시 카운트다운 빈 트랙(`1.00:1`), 저대비 `Submit`(`3.02:1`)·비활성 `✓`(`3.44:1`), Deutan 정답↔오답 `ΔE=2.6`, 포커스 버튼 `Enter` 하이재킹·`Ctrl`/`Meta` 누수·`400ms` 쉴드·UX #8·`visibilitychange`·`reduced-motion` 3종 누락.

---

## 4. 장부 8항목 기준 채점 — 항목별 중앙값 합계 `8 / 24` *(개인 합계 `7 / 7 / 9`, 합계 중앙값 `7 / 24`)*

> ※ 블라인드 8축 중앙값 `[1, 1, 1, 1, 1, 1, 1, 1]`(합계 `8/24`; 리뷰어 #1 브랜드 `0/3`, 리뷰어 #2 모바일UX `0/3`, 리뷰어 #3 첫 인상 `2/3`)을 장부 8개 열(`첫 10초 | 조작감 | 손맛(피드백·사운드) | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관`)에 1:1 의미 대응시켜 **`[1, 1, 1, 1, 1, 1, 1, 1]` = `8 / 24`**로 기록한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`217c3258`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `351~381ms`·규칙 의도는 즉각 파악되나, 진입 즉시 상단 HUD와 보드 중앙에 동일한 라벤더+노란 글로우 `Start` CTA가 2개 중복(`idleStartButtonCount: 2`, `01/04/09.png`)되고 `Best 0`·`1440×900` 콜드 `CLS 0.01517`·넓은 남보라 빈 여백이 노출됨 (블라인드 `1·1·2`, 중앙값 `1`). |
| 2. 조작감 | **1** | 키보드 숫자/`Backspace`/`Enter`와 온스크린 3×4 키패드는 동작하나, 포커스된 숫자 버튼 `Enter`가 `doSubmit()`으로 하이재킹돼 즉시 게임오버(`enterOnFocusedDigitButtonHijackedAsSubmit: true`), `Ctrl+1`/`Meta+2` 숫자 누수, `e.repeat` 즉시 재시작, `400ms` 쉴드 부재(`earlyCheckMs=53ms` 관통), UX #8 1클릭 무확인 리셋, `visibilitychange`/`blur` 타이머 미정지, `role="textbox"` `tabIndex` 누락·13 Tab stops, 키패드 `text-lg → 14px` 덮어쓰기 (블라인드 3/3 전원 `1`). |
| 3. 손맛(피드백·사운드) | **1** | WebAudio 4종(`flip`/`merge`/`win`/`error`+`lose`)과 300ms 체크 플래시는 있으나, `+1` 플로트가 `Level 6` 숫자 `6`에 직접 겹치고(`06.png`), `reduced-motion`에서 `.nm-bar-run` 계속 실행·`+1` 2개 영구 고착·`<Confetti>` 1개 잔존, 정답 화면 `"Memorize the number…"` 선노출, 키 입력/자릿수 채움 피드백·`warm()` 프리워밍 부재 (블라인드 3/3 전원 `1`). |
| 4. 읽기 쉬움 | **1** | **WCAG/Machado CVD `16/41` FAIL**(카운트다운 빈 트랙 `1.00:1` 불가시, 보드/입력창/키패드 면 `1.00:1`·테두리 `1.67:1`, 비활성 `✓` `3.44:1`·`Submit` `3.02:1`), Deutan 정답↔오답 `ΔE=2.6`·강조↔보조 라벤더 `ΔE=9.4`(`T 2.6`), Level 12 9+3 임의 `break-all` 줄바꿈(`07.png`)·입력창 좌우 돌파(`11.png`), `Press Start`/`press Enter`·`Level 12` vs `Level 11` 1레벨 어긋남 (블라인드 3/3 전원 `1`). |
| 5. 난이도 곡선 | **1** | 1자리→N자리 및 `min(6000, 1000 + level*300)` 기본 곡선은 작동하나, 자릿수 슬롯/진행도(`3/5`), 청킹 보조(3~4자리 그룹핑), 연습/역순(Reverse)/데일리 시드 등 모드·벤치마크 백분위 피드백이 전무하고 후반 10자리+에서 표시·입력 UX가 무너짐 (블라인드 3/3 전원 `1`). |
| 6. 다시 하고 싶음 | **1** | 자연 3판 오류 `0/0`·`best:number-memory`·`recordFinish`→`stats:number-memory`·리더보드 연동은 정상이나, **게임오버 시 내 입력값과 정답의 자리별 오답 Diff 비교가 완전 누락**(`08/12.png`, `showsPlayerWrongGuessInOverlay: false`), 결과 카드 과밀·결과 공유/다음 목표 코칭·데일리 챌린지 부재 (블라인드 3/3 전원 `1`). |
| 7. 모바일 390 | **1** | 1행 `44px` HUD·초기 `CLS 0`·`overflowX 0`이나 `03.png` 스크롤 시 스티키 헤더가 HUD를 침범·절단, 매 라운드 보드 높이 요요(`360` `+108/+170px`·`390` `+85.5/+147.5px`), 모바일 `"press Enter."` 안내, `over` 단계 `ux-audit` `small: 1` (`overlay-leaderboard` `177×16px`) (블라인드 `1·0·1`, 중앙값 `1`). |
| 8. 세계관 | **1** | 바깥 R7c 크림 정원 틀은 적용됐으나 **`GARDEN_PAPER_BOARD` 미편입**: 다크 남보라 슬랩(`14.06~15.06:1`)·라벤더 버튼+노란 글로우 충돌·OS 3D 이모지(`🔊`/`🔇`)·`GameOverlay tone="neon"` 이중 테두리로 정원 브랜드와 단절 (블라인드 `0·1·1`, 중앙값 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, `8 → 18 / 24`, 저장 키·공용 셸 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:number-memory` 평문 양의 정수 `'max'`, `mergeRules.ts:32`, `recordFinish('number-memory')` → `stats:number-memory`, `leaderboard.ts:45`), `src/lib/games/numbermemory/engine.ts` 기존 export 계약(`Rng`, `Phase`, `NumberMemoryState`, `generateNumber`, `newGame`, `nextNumber`, `submit`, `isCorrect` 및 `engine.test.ts` 13건 호환), `RULES.md`, `package.json`, `e2e/` 기존 테스트에는 파괴적 변경이 없다. 새 `localStorage` 키는 **0개**다.

1. **[Ha] 정원 종이 판(`GARDEN_PAPER_BOARD` + `numbermemory/garden.ts`) · 고정 높이 원스크린 보드(매 라운드 보드 요요 `0px` · `1440` `CLS 0`) · 고레벨 3~4자리 청킹 표시 & 동적 폰트/슬롯 입력창(오버플로 `0px`) · WCAG 2.1 + Machado CVD `0`실패 · 중복 `Start`/카피 모순/1레벨 혼선 일소**
   - **코드 근거**: `gardenRollout.ts:72, 212-256` (다크 슬랩 `14.06~15.06:1`), `GameNumberMemory.tsx:200-237, 260-373`, `GameButton.tsx:9-10, 28`, `loadingBox.ts:52` (WCAG/CVD 16/41 실패, 카운트다운 빈 트랙 `1.00:1`, 비활성 `✓` `3.44:1`·`Submit` `3.02:1`, Deutan `ΔE=2.6`, 매 라운드 보드 높이 `+54~170px` 요요, `1440` `CLS 0.01517`, Level 12 9+3 줄바꿈 `07.png`·입력창 좌우 돌파 `11.png`, 중복 `Start`, `Best 0`, `Press Start`/`press Enter`/`Memorize` 선노출, HUD `Level 12` vs `New best! Level 11` 혼선, OS 3D 스피커 이모지, `GameOverlay tone="neon"`).
   - **수정 내용**: ① `number-memory`를 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 편입하고 `src/lib/games/numbermemory/garden.ts`(정원 메모 카드·명확한 카운트다운 트랙·색각 이중부호화 팔레트·플랫 SVG 아이콘·`GameOverlay tone="cozy" compact keepSeat quietNext`)로 **WCAG 2.1 + Machado CVD `0`실패** 달성, ② `idle`/`show`/`input`/`over` 전 페이즈의 **보드 최소 높이를 단일 고정값으로 통일**(`boardStretchPx === 0px`, `loadingBox.ts:52` 재정합으로 4뷰포트 `CLS 0`·`foldClipPx === 0px`·`03.png` 스크롤 없이 한 화면 수용), ③ 6자리 이상 노출·입력 시 **3~4자리 시각 청킹(공백 그룹핑) + 반응형 폰트 축소 + 자릿수 진행 슬롯/카운터(`3 / 5 digits`)**를 적용해 Level 15+에서도 `overflowPx === 0`, ④ `idle` 중복 `Start` 제거(`newGameVariant="ghost"` + `newGameDisabled={phase === 'idle'}`), 미플레이 `Best —`, 모바일/데스크톱·페이즈별 정확한 힌트 분기 및 HUD/결과 레벨 표기 통일(`Cleared Level 11 · Failed on 12 digits`).
   - **사전 가설 Ha**: `세계관` **+2** (`1 → 3`) · `읽기 쉬움` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`) · `모바일 390` **+1** (`1 → 2`).

2. **[Hb] 키보드 포커스 버튼 `Enter` 하이재킹 차단 · `keydown` 수정자/`e.repeat`/`isComposing` 가드 · `400ms` 오버레이 쉴드 · UX #8 확인 모달 · `visibilitychange`/`blur` 노출 타이머 안전 일시정지 · `prefers-reduced-motion` `float="above"` & `0`-잔상 · 키패드 `18px+` 복구 & `ux-audit small=0`**
   - **코드 근거**: `GameNumberMemory.tsx:17-26, 77-101, 168-194, 216, 269, 283-328, 345-373`, `GameShell.tsx:44-52, 85`, `GameButton.tsx:28`, `useGameSound.ts:18, 176` (`Enter` 버튼 하이재킹 즉시 게임오버, `Ctrl+1`/`Meta+2` 숫자 누수, `e.repeat` 즉시 재시작, `earlyCheckMs=53ms` 쉴드 관통, UX #8 무확인 리셋, `visibilitychange`/`blur` 숨김 중 페이즈 전환, `reduced-motion` `.nm-bar-run` 실행·`+1` 2개 영구 고착·`<Confetti>` 마운트, `06.png` `+1`/`6` 겹침, 키패드 `14px` 축소, `over` `overlay-leaderboard` `177×16px` small).
   - **수정 내용**: ① 전역 `keydown`에 `e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.repeat` 가드와 포커스된 `<button>`/`<a>` 위 `Enter`/`Space` 비가로채기 가드를 추가하고, `role="textbox"` 입력창을 접근 가능한 포커스/스크린리더 구조로 정비, ② **`400ms` 오버레이 `pointer-events-none` 및 키보드 재시작 쉴드**, 진행 중 `New Game` **UX #8 확인 모달**, `visibilitychange`/`window.blur` 시 노출 카운트다운 일시정지(복귀 시 안전 재개/재확인)를 구현, ③ `float="above"` 전환(`+1`/`6` 겹침 및 `reduced-motion` 영구 고착 동시 해결) + `reduced-motion` 시 `.nm-bar-run` 정적 상태바/숫자 카운트다운 전환 및 `0`-잔상 달성, ④ 키패드 숫자 `18px+` 복구(`!text-lg` 또는 전용 스타일) + `over` 링크 `min-h-11` 터치 영역 확보(`ux-audit` 전 페이즈 `small: []`) + 키 입력 `tick`/레벨업 상승 피치 & `warm()` 프리워밍 적용.
   - **사전 가설 Hb**: `조작감` **+2** (`1 → 3`) · `손맛(피드백·사운드)` **+1** (`1 → 2`).

3. **[Hc] 게임오버 자릿수별 오답 Diff 비교 카드(정답 vs 내 입력 · 첫 오류 자리 강조) · 인지 구간 배지/다음 목표 코칭 · 숫자 청킹 토글 · 완료 결과 공유(텍스트 격자) · `Show` 즉시 건너뛰기("I'm ready") 옵션**
   - **코드 근거**: `GameNumberMemory.tsx:116-154, 249-274, 345-373`, `registry.ts:1007, 1016-1020` (오답 종료 시 플레이어 입력값 미보존·Diff 0, `08/12.png` 학습 피드백 전무, 4~6초 후반 대기 시 준비 완료 스킵 불가, 결과 공유·인지 구간 마일스톤 부재).
   - **수정 내용**: ① 오답 종료 시 마지막 입력 `lastGuess`를 보존해 **`Your answer` vs `Correct number` 자릿수별 정렬 Diff**(일치/오류/누락 자리를 색상+아이콘·밑줄 이중 부호화로 표시, `12+`자리도 줄바꿈·오버플로 없이 가독)를 모달 핵심 영역에 배치, ② Human Memory span 기준 구간 피드백(예: `7 digits — average span`, `10+ — strong recall`) 및 `Next goal` 코칭·결과 공유 버튼(새 `localStorage` 키 0)을 제공, ③ 노출 중 숫자를 다 외운 플레이어를 위한 선택적 `Ready` 스킵(또는 `Space`)과 선택적 청킹 표시 보조를 기존 엔진 계약(`generateNumber`/`submit`/`showDurationMs`) 불변 범위 안에서 제공.
   - **사전 가설 Hc**: `난이도 곡선` **+1** (`1 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+10** (장부 **`8 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[2, 3, 2, 2, 2, 2, 2, 3]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`4.10 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.2 / 10`**, 개선폭 **`Δ ≥ +3.1`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `number-memory` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·기존 엔진 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:number-memory` 평문 정수 `'max'`, `mergeRules.ts:32`, `recordFinish('number-memory')` → `stats:number-memory`, `leaderboard.ts:45`), `src/lib/games/numbermemory/engine.ts` 기존 export 시그니처 및 `engine.test.ts` 13건 호환, `RULES.md`, `package.json`, `e2e/` 기존 테스트 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트·팔레트 테스트 확장 선행 (`src/components/games/GameNumberMemory.test.tsx`, `src/lib/games/numbermemory/garden.test.ts`)**:
   - 기존 `GameNumberMemory.test.tsx`(2건)를 확장하고 `numbermemory/garden.test.ts`를 신설해 포커스 버튼 `Enter` 비하이재킹, `Ctrl`/`Meta`/`Alt`/`e.repeat` 가드, `400ms` 쉴드, UX #8 확인 모달, `visibilitychange`/`blur` 일시정지, `reduced-motion` `float="above"`·`.nm-bar-run` 정지·`0`-잔상, 게임오버 자리별 오답 Diff, Level 12+ 청킹·무오버플로, 중복 `Start`/유령 카피 제거가 main 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/check-routes.mjs && node scripts/checks/consistency.mjs --strict` 모순 0건, `numbermemory/engine.test.ts`·`GameNumberMemory.test.tsx`·`garden.test.ts`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts`·`loadingBox.test.ts`·`strategyClaims.test.ts` 통과 확인, UI·청킹·오답 Diff·조작이 바뀐 `/number-memory` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[c] number-memory` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `numbermemory/garden.ts` 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`·Machado CVD 전 유형 **0실패** + `360×740`·`360×780`·`390×844`·`1440×900` 4뷰포트 1행 `44px` 고정 HUD(`CLS 0`, `foldClipPx === 0px`, `boardStretchPx === 0px`, `overlayPanelOverflowPx === 0px`, Level 12+ `inputOverflowX === 0px`) + `node scripts/ux-audit.mjs` 및 전 페이즈 `small: []`·`zoomInputs: []`·`noFeedback: []` + `reduced-motion` `0`-잔상 + 자연 3판 완주 오류 `0/0` + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.2 / 10`** (`Δ ≥ +3.1`) · 장부 **`8/24 → ≥18/24`** 목표 검증.
