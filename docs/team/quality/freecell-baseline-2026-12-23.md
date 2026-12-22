# FreeCell (`freecell`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`9f42a4ae0021adf049f9095c7d2cd07cd942c965`** (`9f42a4ae` — PR #996 리마스터 직전 기준본; 본 문서의 모든 소스 줄 번호와 실측 수치는 `9f42a4ae` 기준)
> 캡처 경로: `docs/team/quality/freecell-baseline-2026-12-23/01.png` ~ `12.png` (12장) · 계측 로그 `docs/team/quality/freecell-baseline-2026-12-23/freecell-9f42a4ae-before-log.json` (로컬 정적 빌드 `out/` · `?ref=qa` · `/api/**` 204 목 · `baseUrl: "static-out-bundle"`)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-23.md`)**: `freecell`은 최근 4일 지표에서 `12-20` **26위(`1명 / 1건`, 대상 100개)**, `12-21` **26위(`1명 / 1건`, 대상 100개)**, `12-22` **26위(`1명 / 1건`, 대상 100개)**, `12-23` **전체 4위(`2명 / 2건`, 대상 90개 — 1~3위 `duplex`·`morse-relay`·`stackpot`은 모두 비클래식 오리지널이므로 미점검 클래식 최상위 #1**, 공동 `2명 / 2건`인 5위 `gomoku` 대비 순위표·장부 `#67` vs `#77` 모두 상위, `2026-12-23` 창 `2026-12-08 01:18 ~ 2026-12-22 01:18 UTC`, 표본 부족)를 기록했으며, 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과`·점수 등록 상위 표)**: 최근 4일 지표(`2026-12-20` ~ `2026-12-23`) 모두 상위 표 미등재(14일 누적 `2명 / 2건`).
- **기준값 판정**: `view 2`, `n = 2 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측·저장·리더보드 계약 확인 (`best:freecell`·`recordResult` 연결 정상, 고정 승리 점수 `7200` 및 패배 모달 `Best` 허위 표기 결함)**:
  - `src/components/GameRenderer.tsx:53, 284-285`가 `storageKey="best:freecell"`을 전달하고, `src/components/games/GameFreecell.tsx:136-153`의 `persistWin`이 승리 시 `localStorage.setItem(storageKey, String(s))`로 평문 양의 정수를 저장하며(`src/lib/auth/mergeRules.ts:10, 33, 39` `'freecell': 'max'`, `src/lib/leaderboard.ts:26, 92-94` `'freecell': { label: 'Score' }` / `hasLeaderboard('freecell') === true`), 승리 시 `recordResult(slug, { won: true })`(`GameFreecell.tsx:150`)·수동 종료 시 `recordResult(slug, { won: false })`(`GameFreecell.tsx:202`)를 호출해 `stats:freecell` 저장 및 `'win'`/`'lose'` 비콘(`src/lib/gameStats.ts:72-84`)을 전송한다(`src/lib/games/gameMeta.ts:132, 196-198` `isEndless('freecell') === false`, `src/lib/gameStats.consistency.test.ts:20-44` 통과).
  - **계약·표시 결함 2건**: ① `src/lib/games/freecell/engine.ts:343-346`의 `score(state)`가 `foundationCardCount(state) * 100 + (status === 'won' ? 2000 : 0)`으로 고정되어 수(Moves)·시간(Time)과 무관하게 **모든 승리가 항상 정확히 `7200`점**을 산출해 리더보드 변별력이 없다. ② `endNoMoves`(`GameFreecell.tsx:196-204`)는 `best:freecell`을 저장하지 않으면서(`localStorage` `null`, HUD `Best 0`), `GameOverlay`(`GameFreecell.tsx:583`)가 `Math.max(best, score)`를 렌더링해 **패배 모달에 `Best 1100`을 허위 표기**한다(`08.png`, `bestMismatchBug: true`).

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성·안전장치·모션·엔진 프로브 요약 (`9f42a4ae`, 프로덕션 `out/`)

- **자연 플레이 3판** (`naturalPlay`, 실 `Math.random`·실 `Date.now` · 100% 헤드리스 Playwright · `/freecell?ref=qa` · `/api/**` 204 목):

| 판 ID | 뷰포트·입력 | 첫 준비(`firstReadyMs`) | 최종 점수 / 수 | 결과 | `best:freecell` | `stats:freecell` | `played:all` | `/api/hit` 이벤트 | 긴 프레임 (>50ms) | 콘솔 / 페이지 오류 |
|---|---|---:|---|---|---|---|---|---|---:|---|
| `nat-1-390-touch` | `390×844` 터치 | 366 ms | `1100` / `44` | `Round ended` (`No moves left`) | `null` *(모달 `Best 1100` 허위 표기)* | `{"plays":1,"wins":0}` | `["freecell"]` | `pageview, view, next_seen, lose, next_show` | `1건 (최대 83 ms)` | `0 / 0` |
| `nat-2-390-touch-retry` | `390×844` `New deal` 연전+Undo | — | `0` / `2` | `Round ended` (`No moves left`) | `null` | `{"plays":2,"wins":0}` | `["freecell"]` | `lose, next_show` | — | `0 / 0` |
| `nat-3-1440-desktop-win` | `1440×900` 마우스 자연 완주(52/52) | 360 ms | **`7200`** / `128` | **`You win!`** | `"7200"` | `{"plays":1,"wins":1}` | `["freecell"]` | `pageview, view, next_seen, win, next_show` | `0` | `0 / 0` |
| **요약** | 2뷰포트 3판 | 360~366 ms | **3/3 완주 (자연 승리 포함)** | 승·패 양 경로 검증 | 승리만 `"7200"` 저장 | `plays 1→2` · `wins 1` 정상 | 정상 | 전 이벤트 정상 | **1건 (최대 83 ms)** | **총 `0 / 0`** |

- **조작·접근성·안전장치·모션·엔진 프로브 (`360×740`, `360×780`, `390×844`, `1440×900`)**:
  - **[치명 버그] 보드 `onKeyDown`의 `Enter`/`Space` 버블링 하이재킹 (`enterSpaceBubblingHijack`) & 미포커스 전역 단축키 불능·수정키 미가드**:
    - `GameFreecell.tsx:341-367, 427`의 `onKeyDown`이 `[data-testid="freecell-board"]` 컨테이너에서 자식 버튼으로부터 버블링된 `Enter`/`Space`에 무조건 `e.preventDefault(); doAuto()`를 실행한다.
    - 실측: 캐스케이드 카드 포커스 후 `Enter` → 선택 불가(`cardSelectedAfterEnter: "false"`, `cardActivationBlockedByBoardKeyDown: true`), `Undo` 포커스 후 `Enter`/`Space` → 실행 불가(`movesAfterUndoEnter: 1`, `movesAfterUndoSpace: 1`, `undoBlockedByBoardKeyDown: true`), 심지어 **`GameOverlay` 내부 `New deal` 버튼 포커스 후 `Enter` → 모달이 닫히지 않음(`overlayNewDealStillOpenAfterEnter: true`)**.
    - 반대로 보드 미포커스 상태에서는 `U`/`N` 전역 단축키가 전혀 동작하지 않고(`worksWithoutBoardFocus: false`), `e.ctrlKey`/`e.metaKey`/`e.altKey` 가드가 없어 **`Ctrl+U`가 Undo를 발동**한다(`ctrlUBypassedModifierGuard: true`).
  - **[치명 버그] 빠른 플레이 중 `Time 0:00` 영구 동결 (`rapidMovesTimerFreeze`) · 종료 후 배면 계속 진행 (`timerAfterManualEnd`) · `blur`/`visibilitychange` 미정지**:
    - `GameFreecell.tsx:128-134`의 `useEffect(..., [state])`가 매 수마다 `setInterval(..., 1000)`을 해제·재생성하여 1초 미만 간격으로 6수(`rapidElapsedRealMs: 2935ms`)를 두어도 **`Time`이 `0:00`에 영구 고정**된다(`timerFrozeDuringRapidPlay: true`; 자연 128수 완주 `12.png`조차 `Time 0:00`!).
    - 반대로 `No moves left`(`manuallyEnded = true`) 후에는 `state.status === 'playing'` 조건이 그대로 남아 **오버레이 뒤에서 타이머가 `0:07 → 0:09`로 계속 증가**한다(`timerKeptRunningBehindRoundEndedOverlay: true`).
    - `window.blur` + `document.hidden = true` (`visibilitychange`) 전환 시에도 타이머가 `0:00 → 0:05`로 멈추지 않는다(`timerPausedOnHidden: false`).
  - **[치명] `prefers-reduced-motion: reduce`에서 `.anim-float` `+100` 52개 DOM 영구 고착 + `<Confetti>` 잔존 (`reducedMotion`)**:
    - `GameFreecell.tsx:412`가 `float: true`(`'above'` 미사용)를 전달해 `GameShell.tsx:44-53`의 모션 축소 우회를 타지 못하며, `animation-duration: 0s`에서 `onAnimationEnd`(`GameShell.tsx:83`)가 발화하지 않아 52장 자연 완주 후 **`1200ms` 경과 시점에도 `.anim-float` `+100` 스팬 `52개`가 Score pill 위에 영구 고착**된다(`stuckAnimFloatCountAfter1200ms: 52`).
    - 승리 오버레이에서도 `GameOverlay.tsx:157`의 `<Confetti>` `<canvas>` 1개가 마운트 잔존한다(`confettiCanvasesMountedOnWinUnderRM: 1`). 단 `rAF` 자체는 플레이 중 `0 / 2000ms`, 게임오버 `0 / 2000ms`, RM 승리 `0 / 1000ms`로 `zeroSpinCompliant: true`를 충족한다.
  - **[치명] 프리셀 클릭 대상 슬롯 무시 (`freeCellTargetSlotBug`) · `U` 키 패배 모달 탈출 (`undoClosesRoundEndedOverlay`)**:
    - `GameFreecell.tsx:244`가 클릭한 `cell` 인덱스를 버리고 `toFreeCell(s, col)`(`engine.ts:209-221`, `:214` `indexOf(null)`)을 호출해 4번 프리셀(`cell=3`) 클릭 시에도 1번 프리셀(`cell=0`)에 강제 배치된다(`droppedIntoWrongCell0InsteadOf3: true`).
    - `Round ended` 오버레이 상태에서 `U` 키를 누르면 `undo()`(`GameFreecell.tsx:206-217`, `:212` `setManuallyEnded(false)`)가 이미 `stats:freecell = {"plays":1,"wins":0}` 패배를 기록한 뒤 모달을 닫고 플레이를 재개한다(`overlayOpenAfterU: false`).
  - **[치명] `400ms` 쉴드 부재 · UX #8 무확인 파괴 · 배면 `inert` 미처리 · `aria-label` 약자 노출**:
    - **`overlayShield400ms`**: 게임오버 마운트 `earlyCheckMs: 24ms` 시점 `disabledAtMount: false`, `pointerEventsAtMount: "auto"`, 즉시 클릭 관통(`clickPassedThroughImmediately: true`).
    - **`ux8MidGameReset`**: 진행 중 `New deal` 버튼(`confirmDialogsNewDeal: 0`, `wipedWithoutConfirm: true`)·`N` 키(`nKeyWipedWithoutConfirm: true`)·`No moves left`(`noMovesLeftImmediateWithoutConfirm: true`) 모두 확인 없이 즉시 판을 초기화하거나 패배를 기록한다.
    - **배면 `inert` 미처리**: 오버레이 표시 중 `backgroundHasInert: false`, 배면 카드 `backgroundCardTabIndex: 0`.
    - **`aria-label` 및 포커스 링**: 카드 `aria-label`이 `"8 of S"`, `"9 of D"`, `"3 of C"` 등 단일 알파벳 약자(`GameFreecell.tsx:534`)로 읽히며, 프리셀/파운데이션/카드 버튼은 커스텀 `:focus-visible` 링 없이 브라우저 기본 `outline: auto 1px`에만 의존한다.

- **결정적 장면 캡처 12장** (`docs/team/quality/freecell-baseline-2026-12-23/01.png` ~ `12.png`, `9f42a4ae`, `IHDR`/`IDAT`/`IEND` 클린 청크 · `mtime 2026-12-23T00:00:00Z` · 12/12 SHA-256 일치 · 0바이트 없음 · 오류 0/0):

| 파일 | 뷰포트 (PNG 해상도 · 크기) | `scrollY` | HUD (`w×h` · 행 수) | 보드 (`w×h`) | 장면 설명 | SHA-256 |
|---|---|---:|---|---|---|---|
| `01.png` | `360×740` (`720×1480` · `198,176 B`) | `0` | `328×76` (2행) | `328×311.2` | 360×740 초기 진입(`Score 0/Best 0/Moves 0/Time 0:00`, 2줄 `New deal`, 8열 `♣` 파운데이션·우측 열 보드 밖 `6.4px` 돌출, `Auto-finish` 시안 버튼 경합, 3줄 영어 힌트) | `4001a9879ab914d5fcf5b26a8f14952563689a42235eab5f96decafc64572fbe` |
| `02.png` | `360×740` (`720×1480` · `188,437 B`) | `0` | `328×76` (2행) | `328×331.2` | 360×740 플레이 중(`Score 200/Moves 10/Time 0:00` 동결, 4프리셀 점유·`A♠/A♥` 적재, 선택 `5♠` 회색 `dim(#c7c9d6)`+호박 테두리, 우측 열 압착) | `1cebce2a9ae1313c162f61c5021b84ef6cf45b700c0103bd89de4bb00fb7f19f` |
| `03.png` | `360×740` (`720×1480` · `221,912 B`) | `240` | `328×76` (스티키 헤더 충돌) | `328×331.2` | 360×740 스크롤 중반(`scrollY=240`, 반투명 스티키 헤더가 `Score 200·Moves 10·New deal` HUD 직접 침범·겹침, `Undo`·`No moves left`·3줄 힌트·PLAY NEXT 노출) | `49e394bdab85ba072a75e0ab48cd7760cdfb741a7a9390cbf997b07990b594ed` |
| `04.png` | `390×844` (`780×1688` · `251,753 B`) | `0` | `358×76` (2행 3+1) | `358×311.2` | 390×844 초기 진입(비대칭 3+1행 HUD `Time` 고아 배치, 2줄 `New deal`, 8열 `36.8×51.2px` 소형 카드·`20px` 세로 겹침, 저대비 빨강 `♥/♦` `2.91:1`) | `30a194d0bcabb26fcad6a7c13dadfe113c270ba917263af2483a910efd072854` |
| `05.png` | `390×844` (`780×1688` · `255,528 B`) | `0` | `358×76` (2행 2+2) | `358×311.2` | 390×844 플레이 초반(`Score 300/Moves 10/Time 0:00` 동결, HUD 3+1→2+2 재배치, `+100` 플로트 남보라 상단 절단, 선택 `J♥` 회색 `dim`+빨강 `3.05:1`) | `b51db88fa28420db952a1c9d4a797da8cb55b9b662b31a1b21e474bb68562a2c` |
| `06.png` | `390×844` (`780×1688` · `210,776 B`) | `0` | `358×76` (2행) | `358×371.2` | 390×844 중반·특수 상태(`Score 600/Moves 24/Time 0:00`, 3장 연속 런 `K♦-Q♠-J♥` 선택 회색 `dim`+호박 테두리, 6번 빈 열 점선 `1.67:1` 거의 비가시, 2번 열 10장 세로 신장) | `7c2e7258f186947a69552a44a99cdbf92941b56796ef044f70166d80e2d82fa9` |
| `07.png` | `390×844` (`780×1688` · `214,637 B`) | `0` | `358×76` (2행) | `358×371.2` | 390×844 고난도·위기 상태(`Score 1100/Moves 44/Time 0:00`, 프리셀 4/4 전원 포화·3번 빈 열 저대비 점선, `Auto-finish` 시안 버튼 경합, `+100` 상단 절단, 교착 경고 부재) | `3a0ed1690dc0b9f3876b58d74ea4a7d1efd6d6f758f2e5eba5d91927a65e91b0` |
| `08.png` | `390×844` (`780×1688` · `284,318 B`) | `0` | `358×76` (2행) | `358×371.2` | 390×844 게임오버(`Round ended` 네온 레드 오버레이, `Score 1100·Moves 44·Time 0:00`, **HUD `Best 0` vs 모달 `Best 1100` 허위 표기 충돌**, `Daily Three` `more?` 고아, 보드 신장) | `663f33d9189eb6ebab2829f464ce79190e78015b8017ce0add11a6633b8efafb` |
| `09.png` | `1440×900` (`1440×900` · `145,497 B`) | `0` | `720×44` (1행) | `720×336.8` | 1440×900 데스크톱 초기 진입(크림 정원 바탕 위 남보라 슬랩 `14.06:1` 단절, 넓은 여백 대비 `49.6×68.8px` 소형 카드, 상단 4+4 슬롯 vs 하단 8열 수직 축 불일치) | `f137b2ed19b4d01f8b98a6f40b8a0af39f0f77a4e85a34dbc63489eb152b85cb` |
| `10.png` | `1440×900` (`1440×900` · `137,044 B`) | `0` | `720×44` (1행) | `720×356.8` | 1440×900 데스크톱 플레이 초반(`Score 700/Moves 33/Time 0:00` 동결, `6♣` 선택 회색 `dim`+호박 테두리, `+100` 상단 절단, 5·7번 열 긴 스택 확장) | `0391b7092486e4d15419933c4a8c83796fa16b54233222abef97b54d087fe988` |
| `11.png` | `1440×900` (`1440×900` · `143,261 B`) | `0` | `720×44` (1행) | `720×316.8` | 1440×900 데스크톱 중후반(`Score 2600/Moves 84/Time 0:00`, `K♠·4♥·8♦·A♣` 파운데이션 누적, 6·7번 빈 열 저대비 `1.67:1`, `Auto-finish` 경합, `+100` 다중 상단 절단) | `228b91b05255be69f18c3ede4de9a12f26377996e2c4eddf6a611b2b7459ef0e` |
| `12.png` | `1440×900` (`1440×900` · `148,926 B`) | `0` | `720×44` (1행) | `720×450` | 1440×900 데스크톱 자연 승리(`You win!` 52/52 완주 고정 `7200`점·`Moves 128·Time 0:00`, `Best 7200`, 네온 그린 오버레이+컨페티 이탈, 저대비 비활성 `Submit 3.21:1`, `+2100` 상단 절단) | `d5b01d7f8a731f48de61dab75da4ebe235cd9ef41b6f8f6cfff75583e4c2453e` |

- **레이아웃·`ux-audit`·SSR `loadingBox`·WCAG 2.1 + Machado CVD 실측 (`9f42a4ae`, `freecell-9f42a4ae-before-log.json` 기준)**:
  - **4뷰포트 레이아웃·CLS·HUD·보드 넘침/신장 (`overflowX = 0`, `foldClipPx = 0`, 오류 `0/0` 전 구간)**:
    - `360×740` (`firstReadyMs: 364`, 콜드/플레이 `CLS: 0`): SSR `loadingBoxH: 483.4px`(`gardenBoardH: 515.4px`), HUD `328×76`(2행, `New deal` `53.9×52` 2줄), **보드 내부 가로 넘침 `boardInnerOverflowX: 6px` · 우측 카드 돌출 `cardsRightOverflowBoardPx: 6.4px`** (`sampleCardSize: 36.8×51.2px`), 보드 `328×311.2 → 328×390` (**`boardStretchPx: +78.8px`**, `overlayPanelOverflowPx: 0.1px`).
    - `360×780` (`firstReadyMs: 362`, 콜드/플레이 `CLS: 0`): SSR `loadingBoxH: 483.4px`, HUD `328×76`(2행, `New deal` `53.9×52` 2줄), **보드 내부 가로 넘침 `6px` · 우측 카드 돌출 `6.4px`**, 보드 `328×311.2 → 328×390` (**`boardStretchPx: +78.8px`**, `overlayPanelOverflowPx: 0.1px`).
    - `390×844` (`firstReadyMs: 360`, 콜드/플레이 `CLS: 0`): SSR `loadingBoxH: 475.6px`(`gardenBoardH: 507.6px`), HUD `358×76`(초기 3+1 비대칭→플레이 중 2+2 재배치, `New deal` `53.9×52` 2줄), 보드 `358×311.2 → 358×390` (**`boardStretchPx: +78.8px`**, `overlayPanelOverflowPx: 0.1px`).
    - `1440×900` (`firstReadyMs: 357`, 콜드/플레이 **`CLS: 0.004251`**): SSR `loadingBoxH: 445.0px`(`gardenBoardH: 477.0px`), HUD `720×44`(1행, `New deal` `86.1×44`), 카드 `49.6×68.8px`, 보드 `720×336.8 → 720×370` (**`boardStretchPx: +33.2px`**, `overlayPanelOverflowPx: 0px`).
    - **3~5자리 `Best` HUD 래핑 (`best = 0 / 500 / 7200 / 99999`)**: `360`/`390` 전 구간 `76px` 2행·`New deal` `52px` 2줄 고착, `1440` `44px` 1행 유지(`overflowX: 0`).
  - **공식 `scripts/ux-audit.mjs` (`390×844` 터치)**:
    - **`small: 60개` (전부 `board` 내부)** — 프리셀 4 + 파운데이션 4 + 캐스케이드 52장 전원이 폭 `37px < 44px` 미달(`37×51px`)이며, 비최하단 캐스케이드 카드는 `top: i * 20`(`GameFreecell.tsx:508`)로 노출 띠가 **`20px`뿐**이라 중앙 탭 시 아래 카드가 포인터 이벤트를 가로챔.
    - **`noFeedback: 12개`**(프리셀·파운데이션·카드 버튼에 `active:`/`btn-press` 피드백 클래스 부재), `zoomInputs: []`, `overflowX: 0`, `touchNone: []`, `noSelectCallout: 0`, `meta: "width=device-width, initial-scale=1"`.
  - **WCAG 2.1 + Machado (2009) CVD 전수 감사 (`37쌍` 검사 — 일반 시력 `15/37` FAIL · CVD 포함 `16/37` FAIL)**:
    - **세계관 단절**: 밤 정원 남보라 슬랩 `#2e2342` vs 크림 정원 바탕 `#fffaf0` = **`14.06:1`** (`P 13.94 / D 14.11 / T 13.84`).
    - **실패 16쌍 (구조 비텍스트 7건 + 카드/파운데이션 텍스트 3건 + 비활성 컨트롤 2건 + 오버레이 4건)**:

| 대상 쌍 | 유형 (기준) | 색 (`fg` / `bg`) | Normal / Protan / Deutan / Tritan | 판정 |
|---|---|---|---|---|
| `struct:hud-pill-bg-vs-slab` · `struct:board-wrap-vs-slab` | non-text (`3.0`) | `#2e2342` / `#2e2342` | **`1.00 / 1.00 / 1.00 / 1.00`** | 전 유형 FAIL |
| `struct:board-wrap-vs-slab-bot` | non-text (`3.0`) | `#2e2342` / `#241c4a` | **`1.07 / 1.05 / 1.08 / 1.07`** | 전 유형 FAIL |
| `struct:hud-pill-border-vs-slab` · `struct:empty-col-dashed-border-vs-board` | non-text (`3.0`) | `#514567` / `#2e2342` | **`1.67 / 1.66 / 1.67 / 1.67`** | 전 유형 FAIL |
| `struct:card-border-vs-card-face` | non-text (`3.0`) | `#b7b8bc` / `#f4f5fb` | **`1.82 / 1.83 / 1.82 / 1.82`** | 전 유형 FAIL |
| `struct:selected-ring-amber-vs-card-dim` | non-text (`3.0`) | `#ffd966` / `#c7c9d6` | **`1.21 / 1.12 / 1.26 / 1.13`** | 전 유형 FAIL |
| `board:foundation-red-suit-vs-board` | text (`4.5`) | `#d81f3a` / `#2e2342` | **`2.91 / 1.99 / 3.51 / 3.22`** | 전 유형 FAIL |
| `card:red-suit-vs-face` | text (`4.5`) | `#d81f3a` / `#f4f5fb` | `4.62` / `6.75` / **`3.82`** / **`4.14`** | Deutan·Tritan FAIL |
| `card:red-suit-vs-selected-dim` | text (`4.5`) | `#d81f3a` / `#c7c9d6` | **`3.05 / 4.48 / 2.52 / 2.74`** | 전 유형 FAIL |
| `ctrl:ghost-disabled-text-vs-board` | text (`4.5`) | `#968b8f` / `#2e2342` | **`4.46 / 4.39 / 4.49 / 4.42`** | 전 유형 FAIL |
| `ctrl:ghost-disabled-border-vs-board` | non-text (`3.0`) | `#3f3454` / `#2e2342` | **`1.28 / 1.28 / 1.28 / 1.28`** | 전 유형 FAIL |
| `overlay:win-border-vs-panel` · `overlay:lose-border-vs-panel` | non-text (`3.0`) | `#526a66`/`#29214f` · `#7f5464`/`#29214f` | **`2.55 / 2.59 / 2.52 / 2.51`** · **`2.36 / 2.17 / 2.48 / 2.33`** | 전 유형 FAIL |
| `overlay:submit-disabled-text-vs-btn` | text (`4.5`) | `#5f7eab` / `#2f2958` | **`3.21 / 3.33 / 3.12 / 3.20`** | 전 유형 FAIL |
| `overlay:submit-disabled-border-vs-panel` | non-text (`3.0`) | `#485684` / `#29214f` | **`2.07 / 2.13 / 2.03 / 2.07`** | 전 유형 FAIL |

    - **UI 슬롯·상태 색각 구분 붕괴 (`ΔE76 < 15`)**: **`freecell_cyan_border (#8fd3ff)` ↔ `foundation_purple_border (#c9b6f2)`** **Protan `ΔE 8.1` · Deutan `ΔE 4.5`**(프리셀·파운데이션 영역 경계 구분 불능), `card_dim_selected (#c7c9d6)` ↔ `foundation_purple_border (#c9b6f2)` **Tritan `ΔE 7.4`**, `card_face` ↔ `card_dim_selected` `ΔE 15.5~16.0`(저변별).
    - **통과 항목 (`21/37`)**: HUD 라벨(`8.39:1`)·값(`9.01:1`), `New deal`(`10.77:1`), 힌트(`8.99:1`), 검은 수트 카드(`14.77:1`, 선택 `dim` `9.76:1`), 빈 검은 파운데이션(`9.01:1`), 활성 `Undo`/`No moves left`(`13.31:1`), 오버레이 제목(`You win!` `8.77:1`, `Round ended` `7.52:1`)·본문(`13.45:1`)·`Next`(`10.06:1`).

- **코드 핵심 줄 번호 (`git show 9f42a4ae:<path>`, Before 커밋 `9f42a4ae` 기준) 및 카피·자동 게이트 대조**:
  - 저장·병합·계측·메타·리더보드: `src/components/GameRenderer.tsx:53, 284-285`, `src/components/games/GameFreecell.tsx:136-153, 196-204` (`best:freecell` 승리 저장·`recordResult` 승/패 호출), `src/lib/auth/mergeRules.ts:10, 33, 39` (`max`), `src/lib/leaderboard.ts:26, 92-94` (`hasLeaderboard === true`), `src/lib/games/gameMeta.ts:132, 196-198` (`isEndless === false`), `src/lib/gameStats.ts:72-84`, `src/lib/gameStats.consistency.test.ts:20-44`.
  - 엔진·UI 결함 지점: `src/lib/games/freecell/engine.ts:184-189` (`maxSupermove`), `:209-221` (`toFreeCell` — `:214` 첫 빈 칸 강제 배치), `:314-335` (`autoToFoundations` — 안전 이동 판정 없이 모든 가능 카드 즉시 승격), `:343-346` (`score` — 승리 고정 `7200`); `src/components/games/GameFreecell.tsx:56-77` (`CardFace` — `:62` 선택 `dim #c7c9d6`, `:63` 테두리 `rgba(0,0,0,0.25)`, `:64` 빨강 `#d81f3a`), `:80-81` (`CARD_W = w-[2.3rem] sm:w-[3.1rem]`, `CARD_H = h-[3.2rem] sm:h-[4.3rem]`), `:128-134` (`useEffect(..., [state])` 매 수 타이머 리셋 및 `manuallyEnded`/`blur`/`visibilitychange` 미처리), `:185-194` (`newDeal` UX #8 무확인), `:196-204` (`endNoMoves` UX #8 무확인), `:206-217` (`undo` — `:212` `setManuallyEnded(false)` 패배 후 모달 닫힘), `:227-251` (`onFreeCell` — `:244` 클릭 슬롯 무시), `:341-367` (`onKeyDown` — `:345-349` `Enter`/`Space` 버블링 하이재킹, 수정키·`e.repeat` 미가드), `:388-390` (3줄 영어 힌트), `:392-407` (`headerExtra` 4개 스탯 래핑), `:410-422` (`GameShell` `compactHeader` 미사용·`:412` `float: true` RM 52개 고착), `:423-430` (보드 포커스 전용 `onKeyDown`), `:432-503` (상단 4+4 vs `:506` 하단 8열 `justify-between` 축 불일치, `:493` 빨강 수트 `#d81f3a` 저대비), `:508-549` (`i * 20` 20px 노출 띠·`:534` `"8 of S"` 약자 `aria-label`·`:543` 호박 링), `:558-566` (`Auto-finish` 시안 주버튼 경합·`end-round`), `:568-587` (`GameOverlay tone="neon"`·`400ms` 쉴드 부재·`:583` `Math.max(best, score)` 패배 모달 `Best` 허위 표기); `src/components/game-shell/GameShell.tsx:44-53, 83`, `src/components/game-shell/GameOverlay.tsx:92-116, 157`, `src/components/game-shell/OverlayScoreSubmit.tsx:58, 190`, `src/lib/games/gardenRollout.ts:51, 216-264`, `src/lib/games/loadingBox.ts:90`, `src/lib/games/registry.ts:2003-2028`, `src/lib/games/gameIntros.ts:147-148`, `src/lib/games/objectives.ts:69`.
  - **카피 ↔ 코드 대조 (`consistency.mjs --strict` 모순 0)**: `registry.ts:2003-2028`·`gameIntros.ts:147-148`·`objectives.ts:69`의 기본 규칙(52장 오픈·8열·4프리셀·4파운데이션)은 일치하나, `registry.ts:2018`의 `"each free card doubles how big a run you can move"`는 수학적으로 부정확하고(빈 프리셀은 `+1` 선형 증가, 빈 열이 `2^empties` 배수), UI `hint`(`:390`)의 `"Auto-finish sweeps safe cards"`와 달리 `engine.ts:314-335`는 안전 조건 없이 가능한 모든 카드를 올리며, `Auto-finish` 버튼이 초기 화면(`01/09.png`)부터 과잉 점등된다.
  - **자동 게이트 현황 (`9f42a4ae`)**: `vitest` 5파일 **185/185 통과**(`freecell/engine.test.ts` 53, `gameStats.consistency.test.ts` 111, `gardenRollout.test.ts` 5, `mergeRules.test.ts` 8, `loadingBox.test.ts` 8 — 단 전용 `GameFreecell.test.tsx` 부재), `pnpm build` 성공(`325/325`쪽, FreeCell 경고 0), `node scripts/check-routes.mjs` (118게임+54허브 OK), `node scripts/checks/consistency.mjs --strict` **`게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`**. `e2e/smoke.spec.ts:950-953`는 보드 가시성만 확인하므로 `Enter`/`Space` 버블링 하이재킹·`Time 0:00` 동결·`reduced-motion` `+100` 52개 고착·360px `6.4px` 돌출·390px `ux-audit` 60개 소형 타깃·`Best` 허위 표기·WCAG/CVD 16/37 실패를 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`fc-blind-1-1223`, `fc-blind-2-1223`, `fc-blind-3-1223`)에게 **익명 PNG 12장(격리 블라인드 번들, PNG `IHDR`/`IDAT`/`IEND` 클린 청크·`mtime 2026-12-23T00:00:00Z` 통일, 12/12 SHA-256 일치)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫10초 | 조작감 | 손맛·피드백 | 읽기쉬움 | 난이도·깊이 | 재플레이 | 모바일390 | 세계관·브랜드 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `fc-blind-1-1223` | **4.0** | 출시 불가 | 2 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 9 |
| `fc-blind-2-1223` | **4.2** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 7 |
| `fc-blind-3-1223` | **4.6** | 출시 보류 *(출시 불가 권고)* | 2 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 9 |
| **집계** | **평균 `4.27` · 중앙값 `4.20` · 편차 `0.6 ≤ 2.0` (3/3 만장일치 출시 불가/보류)** | **출시 불가/보류** | **중앙값 `2`** *(2·1·2)* | **3/3 전원 `1`** | **3/3 전원 `1`** | **3/3 전원 `1`** | **3/3 전원 `1`** | **3/3 전원 `1`** | **중앙값 `1`** *(1·0·1)* | **3/3 전원 `1`** | **항목별 중앙값 합계 `9 / 24`** *(개별 `9·7·9`, 합계 중앙값 동일 `9 / 24`)* |

- **3인 개별 핵심 지적 요약**:
  - **`fc-blind-1-1223` (`4.0 / 10.0`, `[2,1,1,1,1,1,1,1]` = `9/24`, 출시 불가)**: 12장 전 구간 `Time 0:00` 영구 정지, `08.png` 모달 `Best 1100` vs HUD `Best 0` 직접 모순, `03.png` 모바일 스크롤 스티키 헤더-HUD 충돌·`01/02.png` 360px 8열 우측 넘침·`04→05.png` 3+1↔2+2 HUD 점프, `+100`/`+2100` 상단 클리핑, `Auto-finish` 과잉 점등·이중 시안 CTA 경합, 회색 `dim` 선택 카드·다크 네온 브랜드 단절.
  - **`fc-blind-2-1223` (`4.2 / 10.0`, `[1,1,1,1,1,1,0,1]` = `7/24`, 출시 불가)**: `01~03.png` 360px 우측 카드 보드 돌출 및 `03.png` 스티키 헤더 HUD 침범, `04~08.png` 390px 초소형 카드·20px 세로 겹침·비대칭 HUD 재배치(`모바일 390: 0`), 전 구간 `Time 0:00` 고착 및 `08.png` `Best` 불일치, 빈 빨강 파운데이션·빈 열 점선·비활성 `Submit` 저대비, 데스크톱 4+4↔8열 축 불일치 및 다크 남보라 슬랩 단절.
  - **`fc-blind-3-1223` (`4.6 / 10.0`, `[2,1,1,1,1,1,1,1]` = `9/24`, 출시 보류/출시 불가 권고)**: 프리셀 기본 규칙은 읽히나 `Time 0:00` 전면 고장·`Best 0` vs `Best 1100` 신뢰 훼손·모바일 스크롤 헤더 충돌·360px 우측 넘침·`+100` 상단 클리핑·`Auto-finish` 시안 버튼 경합·선택 카드 회색 `dim` 가독성 저하·고정 `7200`점 및 다크 네온 슬랩으로 현행 출시 보류(출시 불가 권고).
- **3인 공통 치명 결함 TOP 5**:
  1. **[치명] 전 구간 `Time 0:00` 영구 정지 (`useEffect([state])`)**: `02/05/06/07/08/10/11/12.png` 전부 수십~128수를 진행해도 `Time 0:00`에 고착되어 핵심 계측 신뢰를 상실함(반면 `Round ended` 뒤와 `blur`/`hidden`에서는 계속 진행).
  2. **[치명] `Round ended` 모달(`Best 1100`) vs HUD(`Best 0`) 모순 & 고정 `7200`점**: `08.png`에서 미저장 점수를 `Best`로 허위 표기하고, 승리(`12.png`)는 항상 `7200`점 고정이라 재도전·리더보드 동기가 붕괴함.
  3. **[치명] 모바일 스크롤 스티키 헤더-HUD 충돌 · `3+1↔2+2` HUD 점프 · `360px` `6.4px` 오버플로 · `ux-audit` 60개 소형 타깃**: `03.png` 스티키 헤더 침범, `04→05.png` HUD 행 재배치, `01~03.png` 8열 `♣` 보드 밖 `6.4px` 돌출, 390px 카드 60개 전부 `37px < 44px` 및 `20px` 겹침 띠.
  4. **[치명] `Auto-finish` 과잉 점등/점프 · 무확인 `No moves left`/`New deal` · FreeCell 타깃 셀 무시 · `Enter`/`Space` 버블링 하이재킹**: 시작 직후부터 시안 `Auto-finish`가 `New deal`과 경합하고, 클릭한 프리셀 슬롯을 무시하며, 보드 `onKeyDown`이 카드·`Undo`·오버레이 `New deal` 키보드 활성화를 100% 차단함.
  5. **[치명] `+100` 상단 클리핑 · RM 52개 고착 · 다크 네온 브랜드 단절 · WCAG/CVD `15/37`·`16/37` 실패**: `+100`/`+2100`이 남보라 상단에서 절단되고 RM에서 52개 영구 고착되며, 밤 정원 슬랩(`14.06:1`)·빈 빨강 `♥/♦`(`2.91/1.99:1`)·선택 `dim` 빨강(`3.05/2.52:1`)·프리셀/파운데이션 Deutan `ΔE 4.5` 충돌이 겹침.

---

## 4. 장부 8항목 기준 채점 — 항목별 중앙값 합계 `9 / 24` *(개별 `9·7·9`, 합계 중앙값 동일 `9 / 24`)*

> ※ 블라인드 8축 중앙값 `[2, 1, 1, 1, 1, 1, 1, 1]`(합계 `9/24`)을 장부 8개 열(`첫 10초 | 조작감 | 손맛(피드백·사운드) | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관`)에 1:1 의미 대응시켜 **`[2, 1, 1, 1, 1, 1, 1, 1]` = `9 / 24`**로 기록한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`9f42a4ae`) |
|---|---:|---|
| 1. 첫 10초 | **2** | 첫 준비 `357~364ms`·52장 오픈 8열/4프리셀/4파운데이션 구조는 즉시 인식되나(`fc-blind-1/3` `2`, `fc-blind-2` `1`), 진입 즉시 `360px` 8열 `6.4px` 우측 돌출·`390px` 3+1 비대칭 HUD·`1440px` `CLS 0.004251`·`Auto-finish` 초기 과잉 점등·3줄 영어 힌트가 노출됨 (블라인드 중앙값 `2`). |
| 2. 조작감 | **1** | 탭 선택/드롭·더블탭·Undo는 있으나 **보드 `onKeyDown`의 `Enter`/`Space` 버블링 하이재킹으로 카드·`Undo`·오버레이 `New deal` 키보드 활성화 100% 차단**, 미포커스 전역 단축키 0%·`Ctrl+U` 미가드, **프리셀 클릭 대상 슬롯 무시(`cell=3 → cell=0`)**, `400ms` 쉴드 부재(`earlyCheckMs 24ms` 관통), UX #8 `New deal`/`N`/`No moves left` 무확인, `U` 키 패배 후 모달 닫힘, 배면 `inert` 미처리, `ux-audit` 60개 소형 타깃 (`20px` 겹침 띠) (블라인드 3/3 전원 `1`). |
| 3. 손맛(피드백·사운드) | **1** | WebAudio 6종(`move`/`match`/`flip`/`win`/`lose`/`error`)과 `0-spin rAF`(`0/2000ms`)는 있으나, 선택 카드가 회색 `dim(#c7c9d6)`으로 죽어 피드백이 둔탁하고 `noFeedback 12개`, `+100`/`+2100` 플로트가 남보라 상단에서 절단(`05/07/10/11/12.png`), **`prefers-reduced-motion: reduce`에서 `.anim-float` 52개 영구 고착 + `<Confetti>` 1개 잔존**, 카드 드롭/자동 승격 트레일·합법 목적지 하이라이트 부재 (블라인드 3/3 전원 `1`). |
| 4. 읽기 쉬움 | **1** | **WCAG 2.1 + Machado CVD `15/37` 일반 FAIL · `16/37` CVD FAIL**(빈 빨강 `♥/♦` `2.91/1.99:1`, 선택 빨강 `dim` `3.05/2.52:1`, 일반 빨강 카드 Deutan `3.82:1`, 빈 열 점선 `1.67:1`, 카드 테두리 `1.82:1`, 비활성 `Undo` `4.46:1`·`Submit` `3.21:1`), 프리셀 시안↔파운데이션 보라 **Deutan `ΔE 4.5`**, 전 구간 **`Time 0:00` 동결**, **`08.png` HUD `Best 0` vs 모달 `Best 1100` 모순**, 데스크톱 상단 4+4 vs 하단 8열 축 불일치, `aria-label` `"8 of S"` 약자 노출 (블라인드 3/3 전원 `1`). |
| 5. 난이도 곡선 | **1** | 표준 52장 셔플·슈퍼무브 계산(`maxSupermove`) 엔진은 순수·정확하나, 시드/딜 번호·난이도 선택(입문/표준/데일리)·현재 슈퍼무브 한도 표시·이동 가능 수 힌트·교착 자동 감지(`07.png` 프리셀 4/4 포화 시 무경고)가 전무하고 `autoToFoundations`가 안전 승격 없이 무조건 올려 전략 판단을 훼손함 (블라인드 3/3 전원 `1`). |
| 6. 다시 하고 싶음 | **1** | 자연 3판 오류 `0/0`·`best:freecell`·`stats:freecell`(`plays 1→2`, `wins 1`)·`/api/hit` 비콘 연동은 정상이나, **승리 점수가 수·시간 무관 항상 고정 `7200`**이라 재도전·리더보드 변별력이 없고, `Round ended` 모달이 미저장 `Best`를 허위 표기(`08.png`)하며, 같은 딜 재도전(`Restart deal`)·클리어 복기·결과 공유가 전무함 (블라인드 3/3 전원 `1`). |
| 7. 모바일 390 | **1** | `360×740`/`360×780`에서 **8열 `♣` 파운데이션·우측 열 보드 밖 `6.4px` 돌출(`01~03.png`)**, `03.png` 스크롤 시 스티키 헤더 HUD 직접 충돌, `390×844` 초기 3+1→플레이 2+2 HUD 재배치(`04→05.png`)·`New deal` 2줄 `52px`·종료 보드 신장 `+78.8px`, **`ux-audit` 보드 내 `44px` 미달 타깃 60개**(`37×51px`, 겹침 `20px`) (블라인드 중앙값 `1`: `1·0·1`). |
| 8. 세계관 | **1** | 바깥 R7b 크림 정원 틀만 적용되고 **`GARDEN_PAPER_BOARD` 미편입**: 크림 정원 포털 속 다크 남보라 슬랩(`14.06:1`)·네온 시안/보라/호박 점선·OS 3D 스피커(`🔊`)·`GameOverlay tone="neon"` 이중 글로우 테두리·데스크톱 넓은 빈 여백으로 정원 세계관과 단절됨 (블라인드 3/3 전원 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, `9 → 18 / 24`, 저장 키·공용 셸 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:freecell` 평문 양의 정수 `'max'`, `mergeRules.ts:33`, `recordResult('freecell', { won })` → `stats:freecell`, `leaderboard.ts:26`), `src/lib/games/freecell/engine.ts` 기존 export 계약(`SUITS`, `CASCADE_COLS`, `FREE_CELLS`, `createGame`, `deal`, `canStackCascade`, `canGoFoundation`, `isSequence`, `maxSupermove`, `toFreeCell`, `freeCellToFoundation`, `freeCellToCascade`, `cascadeToFoundation`, `cascadeToCascade`, `autoToFoundations`, `score` 및 `engine.test.ts` 53건 호환), `RULES.md`, `package.json`, `e2e/` 기존 테스트에는 파괴적 변경이 없다. 새 `localStorage` 키는 **0개**다.

1. **[Ha] 정원 종이 카드 테이블(`GARDEN_PAPER_BOARD` + 보태니컬 펠트/크림 카드) · WCAG 2.1 + Machado CVD `0`실패 · 8열 수직 축 정렬 & `360px` `0px` 가로 넘침 · 1행 `44px` 고정 HUD(`compactHeader` + `newGameVariant="ghost"`) · `GameOverlay tone="cozy" compact keepSeat quietNext`**
   - **코드 근거**: `gardenRollout.ts:51, 216-264` (다크 슬랩 `14.06:1`), `GameFreecell.tsx:56-81, 392-422, 432-566, 568-587`, `loadingBox.ts:90` (WCAG/CVD `15/37`·`16/37` FAIL, 빈 빨강 `♥/♦` `2.91/1.99:1`, 선택 `dim` 빨강 `3.05/2.52:1`, 일반 빨강 Deutan `3.82:1`, 빈 열 `1.67:1`, 프리셀/파운데이션 Deutan `ΔE 4.5`, `360px` `6.4px` 보드 돌출, `390px` 3+1↔2+2 HUD 재배치·보드 `+78.8px` 신장, `1440px` 4+4↔8열 축 불일치·`CLS 0.004251`, `+100` 상단 클리핑, `Auto-finish` 시안 버튼 경합, OS 3D `🔊`).
   - **수정 내용**: ① `freecell`을 `GARDEN_PAPER_BOARD` 크림 종이 정원 보태니컬 카드 테이블로 편입하고, 고대비 크림 카드·딥 크림슨/포레스트 잉크 수트(4시각 `≥4.5:1`)·명확한 선택 상승/브래스 링(회색 `dim` 제거)·프리셀 vs 파운데이션 형태/라벨/색상 이중 부호화로 **WCAG 2.1 + Machado CVD `0`실패** 달성, ② 상단 4+4 슬롯과 하단 8열을 단일 8열 그리드(`grid-cols-8`)로 정렬해 `360px` 우측 돌출 `0px`·`1440px` 수직 축 정렬을 복구하고, 모바일 카드 폭·세로 간격·터치 히트 영역을 재설계해 `ux-audit` 소형 타깃·오터치를 대폭 해소, ③ `GameShell compactHeader readableLabels newGameVariant="ghost"` + `loadingBox.ts:90` 정합 + `float="above"`(또는 인보드 피드백)으로 **4뷰포트 1행 `44px` 고정 HUD · `CLS ≤ 0.001` · `boardStretchPx === 0px` · `+100` 상단 클리핑 0** 달성, ④ `GameOverlay tone="cozy" compact keepSeat quietNext` 적용 및 `Auto-finish` 보조 버튼 위계 정리.
   - **사전 가설 Ha**: `세계관` **+2** (`1 → 3`) · `읽기 쉬움` **+1** (`1 → 2`) · `모바일 390` **+1** (`1 → 2`).

2. **[Hb] `Enter`/`Space` 버블링 하이재킹 제거 + 전역 단축키/수정키/`e.repeat` 가드 · `Time` 타이머 정상화(`useEffect` 의존성 분리 + `blur`/`visibilitychange`/종료 정지) · 프리셀 클릭 슬롯 정확 배치 · `400ms` 오버레이 쉴드 · UX #8 확인 모달 · 배면 `inert` · RM `0`-고착 & `0-spin rAF` 유지**
   - **코드 근거**: `GameFreecell.tsx:128-134, 185-217, 227-251, 341-367, 412, 534, 568-587`, `engine.ts:209-221`, `GameShell.tsx:44-53, 83`, `GameOverlay.tsx:157` (`Enter`/`Space` 모든 자식 버튼 차단, `Time 0:00` 영구 동결·종료/숨김 중 진행, 프리셀 `cell=3→0` 무시, `U` 키 패배 모달 탈출, `earlyCheckMs 24ms` 쉴드 부재, UX #8 무확인, `reduced-motion` `.anim-float` 52개 고착 + `<Confetti>` 1개, `"8 of S"` 약자 `aria-label`).
   - **수정 내용**: ① 보드 `onKeyDown`의 버튼 `Enter`/`Space` 가로채기를 제거해 카드·`Undo`·`No moves left`·오버레이 `New deal`의 네이티브 키보드 활성화를 100% 복구하고, `window` 전역 단축키(`U`/`Z` Undo, `A` Auto, `N` New deal, `Escape` 선택 해제)에 `ctrlKey`/`metaKey`/`altKey`/`isComposing`/`e.repeat` 가드와 가시적 `:focus-visible` 링을 적용, ② 타이머 `useEffect`를 `[state]`에서 분리해 플레이 중 1초마다 정확히 증가하고 `won || manuallyEnded || paused` 및 `blur`/`visibilitychange`에서 즉시 일시정지하도록 수정, ③ 지정 프리셀 슬롯 배치(`cell` 인덱스 전달)·`400ms` 게임오버 쉴드·UX #8 `New deal`/`No moves left` 확인 모달·오버레이 배면 `inert`·종료 후 `U` 키 차단·완전 수트명 `aria-label`(`"8 of Spades"`)·`reduced-motion` `+100` 고착 `0` 및 컨페티 비마운트 달성.
   - **사전 가설 Hb**: `조작감` **+2** (`1 → 3`) · `손맛(피드백·사운드)` **+1** (`1 → 2`).

3. **[Hc] 안전 자동 승격(`safeAutoToFoundations`) · 슈퍼무브 용량/합법 목적지/교착 감지 표시 · `Best` 허위 표기 제거 및 `Restart same deal` · 정직한 승리/종료 요약 & 공유**
   - **코드 근거**: `engine.ts:184-189, 314-335, 343-346`, `GameFreecell.tsx:136-153, 380, 562, 583`, `registry.ts:2018` (`autoToFoundations` 무차별 승격·초기 `Auto-finish` 과잉 점등, 교착/남은 수 경고 부재, `Round ended` 모달 `Best` 허위 표기, `Restart deal`/공유 부재).
   - **수정 내용**: ① 안전 자동 승격 조건(반대 색 양 파운데이션 최솟값 기준)과 합법 목적지 하이라이트·현재 슈퍼무브 가능 장수·교착(유효 수 0) 자동 감지를 도입해 전략 깊이와 공정성을 높이고 `Auto-finish`를 안전/완주 가능 조건에서만 점등, ② `Round ended` 패배 모달에서 미저장 점수를 `Best`로 부풀리는 `Math.max(best, score)` 오류를 제거해 HUD와 100% 일치시키며, 같은 딜 재도전(`Restart deal`)·완료 수/시간/효율 요약·텍스트 공유를 제공(기존 `best:freecell` 평문 저장 계약과 `engine.test.ts` 53건 유지, 새 `localStorage` 키 0).
   - **사전 가설 Hc**: `난이도 곡선` **+1** (`1 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+9** (장부 **`9 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[2, 3, 2, 2, 2, 2, 2, 3]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`4.27 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.2 / 10`**, 개선폭 **`Δ ≥ +2.9`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `freecell` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·기존 엔진 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:freecell` 평문 양의 정수 `'max'`, `mergeRules.ts:33`, `recordResult('freecell', { won })` → `stats:freecell`, `leaderboard.ts:26`), `src/lib/games/freecell/engine.ts` 기존 export 시그니처 및 `engine.test.ts` 53건 호환, `RULES.md`, `package.json`, `e2e/` 기존 테스트 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트·팔레트 테스트 신설 선행 (`src/components/games/GameFreecell.test.tsx`, `src/lib/games/freecell/garden.test.ts`)**:
   - 부재한 `GameFreecell.test.tsx`와 `freecell/garden.test.ts`를 선행 작성해 `Enter`/`Space` 자식 버튼 키보드 활성화·수정자/`e.repeat` 가드, 타이머 빠른 이동 중 정상 진행·`blur`/`visibilitychange`/종료 정지, 지정 프리셀 슬롯 배치, `400ms` 오버레이 쉴드, UX #8 확인 모달, `Round ended` `Best` 정직 표기, `reduced-motion` `+100` 고착 0, WCAG 2.1 + Machado CVD `0`실패가 main(`9f42a4ae`) 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/check-routes.mjs && node scripts/checks/consistency.mjs --strict` 모순 0건, `freecell/engine.test.ts`·`GameFreecell.test.tsx`·`garden.test.ts`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts`·`loadingBox.test.ts` 통과 확인, UI·조작·연출이 바뀐 `/freecell` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[b] freecell` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `freecell/garden.ts` 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`·Machado CVD 전 유형 **0실패** + `360×740`·`360×780`·`390×844`·`1440×900` 4뷰포트 1행 `44px` 고정 HUD(`boardInnerOverflowX === 0px`, `cardsRightOverflowBoardPx === 0px`, `overflowX === 0`, `CLS ≤ 0.001`, `boardStretchPx === 0px`, `overlayPanelOverflowPx === 0px`) + `0-spin rAF`·`reduced-motion` `0`-고착 + 자연 3판 완주 오류 `0/0` + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.2 / 10`** (`Δ ≥ +2.9`) · 장부 **`9/24 → ≥18/24`** 목표 검증.
