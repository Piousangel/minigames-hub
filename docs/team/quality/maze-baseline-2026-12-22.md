# Maze (`maze`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`c6db6f2ed6c85b221a8095195cb36cab7614249a`** (`c6db6f2e` — 본 문서의 모든 소스 줄 번호와 실측 수치는 `c6db6f2e` 기준)
> 캡처 경로: `docs/team/quality/captures/maze/01.png` ~ `12.png` (12장) · 계측 로그 `docs/team/quality/captures/maze/maze-c6db6f2e-before-log.json` (로컬 정적 빌드 `out/` · `/api/**` 스텁 · `baseUrl: "static-out-bundle"`)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-23.md`)**: `maze`는 최근 4일 지표에서 `12-20` **71위(`0명 / 0건`)**, `12-21` **71위(`0명 / 0건`)**, `12-22` **72위(`0명 / 0건`)**, `12-23` **34위(`1명 / 1건`)**를 기록했으며(`2026-12-23` 창 `2026-12-08 01:18 ~ 2026-12-22 01:18 UTC`, 90개 미점검 대상 중 34위, 1위 `duplex` `4명/4건`·동률 판정 `connect-four`), 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다(`scripts/metrics-unscored-rank.mjs` 단독 CLI 실행은 로컬 Cloudflare 자격 증명 부재로 `측정 없음` 반환 확인).
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 4일 지표(`2026-12-20` ~ `2026-12-23`) 모두 상위 10 표 미등재(14일 누적 최대 `1명 / 1건`).
- **기준값 판정**: `view 1`, `n = 1 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측·저장 계약 결함 (`recordResult`/`recordFinish` 완전 미호출)**:
  - `src/components/GameRenderer.tsx:36, 208-209`가 `storageKey="best:maze"`를 전달하고, `src/components/games/GameMaze.tsx:46-48, 103-109, 151-155`는 난이도별 최단 완주 시간(`ms` 양의 정수)을 `best:maze:{easy|medium|hard}:bestMs`에 저장한다(`src/lib/auth/mergeRules.ts:72, 98` `maze: 'local'` · `/^best:maze:[a-z0-9-]+:bestMs$/: 'minPositive'`; `hasBestEasyKey: true`, 단 `localStorage` `try/catch` 방어 없음).
  - **[치명 계약 결함]** `src/lib/games/gameMeta.ts:94`는 `maze`를 비-endless 퍼즐(`isEndless('maze') === false`)로 정의하나, `src/components/games/GameMaze.tsx:146-155` 클리어 분기는 **`recordResult`도 `recordFinish`도 일체 호출하지 않는다**. 이로 인해 `stats:maze`가 단 한 번도 기록되지 않고(`hasStatsMazeKey: false`) `/api/hit` `'win'` 비콘도 전송되지 않으며(`winBeaconSent: false`), `src/lib/gameStats.consistency.test.ts:28-30`의 `if (!usesFinish && !usesResult) continue` 분기가 `maze`를 조용히 건너뛰어 자동 테스트에서도 누락되었다. 주간 리더보드는 미등재(`hasLeaderboard('maze') === false`).

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성 프로브 요약 (`c6db6f2e`, 프로덕션 `out/`)

- **자연 플레이 3판** (`naturalPlay3Rounds`, 100% 헤드리스 Playwright · 로컬 정적 빌드 `out/` · `/api/**` 스텁):

| 판 | 뷰포트·입력 | 난이도 (격자) | 첫 준비(`firstReadyMs`) | 최적 수 / 이동 수 | 완주 | `best:maze:*:bestMs` (표시) | `stats:maze` | 콘솔 / 페이지 오류 |
|---:|---|---|---:|---:|---|---:|---|---|
| 1 | `1440×900` `keyboard-arrows` | Easy (`8×8`) | 342 ms | 32 / 32 | `true` | `1565 ms` (`0:01`) | `false` (미저장) | `0 / 0` |
| 2 | `390×844` `dpad-taps` | Easy (`8×8`) | 341 ms | 26 / 26 | `true` | `1335 ms` (`0:01`) | `false` (미저장) | `0 / 0` |
| 3 | `390×844` `keyboard-wasd` | Medium (`12×12`) | 353 ms | 34 / 34 | `true` | `1656 ms` (`0:01`) | `false` (미저장) | `0 / 0` |
| **요약** | 2뷰포트 · 3입력 | 2난이도 | 341~353 ms | 26~34수 | **3/3 완주** | 난이도별 저장 정상 | **3/3 미기록** | **총 `0 / 0`** |

- **조작·타이머·접근성·생명주기 프로브 (`390×844` 터치 + `1440×900` 데스크톱)**:
  - **[치명] 플레이어와 출구가 완전히 동일한 초록 원(`#8fd98a` vs `#8fd98a`, 대비 `1.00:1`, 거리 `0.00`)**: `src/lib/games/gameMeta.ts:94`가 `accent: 'green'`을 지정해 `[data-garden-board]` 스코프에서 `--accent`가 `--neon-green`(`#8fd98a`)과 동일해진다. 그 결과 `GameMaze.tsx:296` 출구(`bg-neon-green`)와 `GameMaze.tsx:309` 플레이어(`bg-accent`)가 **정상 시야와 Machado 제1/제2/제3 색각 이상 전부에서 대비 `1.00:1`·sRGB 거리 `0.00`인 동일 색·동일 원형**으로 그려진다(차이는 `inset-[8%]` vs `inset-[18%]`와 글로우/펄스 애니메이션뿐). 안내 문구(`GameMaze.tsx:192`)는 `"glowing exit"`를 지칭하지만 실제 강한 글로우(`mz-player-glow`, `:52-55`)는 플레이어 쪽에 달려 문구와 시각이 정면 모순된다.
  - **[치명] `setInterval` 의존성 배열 버그로 연속 이동 시 타이머 `0:00` 정지 및 `0:00` 기록 오염 (`rapidMoveTimerFreezeBug`)**: `GameMaze.tsx:128-134`의 타이머 `useEffect`가 `[state, state?.solved]`에 의존해 **한 칸 움직일 때마다 `setInterval(..., 250)`을 해제·재생성**한다. `120ms` 간격으로 12수 연속 이동한 프로브에서 실제 **`1579 ms`** 경과 시점까지 화면 표시가 계속 **`"0:00"`**에 고정되었다가 `350ms` 멈춘 뒤에야 `"0:01"`로 튀었다(`stayedZeroForOver1s: true`, `lastSampleDuringRapid: { elapsedRealMs: 1579, displayed: "0:00" }`, `timeAfter350msPause: "0:01"`). 또한 `formatTime`(`:39-44`)이 `Math.floor(ms / 1000)` 정수 초만 표시해 1초 미만 클리어 시 `12.png`(34수 `0:00`)처럼 `Best 0:00`으로 기록된다.
  - **`visibilitychange` / `blur` 일시정지 전무 (`visibilityBlurPause`)**: 경과 시간이 `Date.now() - startedAtRef.current`(`:131, 147`)로만 계산돼 탭 숨김 + `window.blur` `2200ms` 구간에도 **`0:01 → 0:04`**로 계속 흘러간다(`pausesOnHiddenOrBlur: false`).
  - **`400ms` 오버레이 관통 쉴드 부재 및 포커스 미이동 (`overlayShield400ms`)**: 클리어 직후 `8ms`에 모달이 뜬 뒤 **`9ms`** 시점의 `New Game` 조기 클릭이 즉시 모달을 닫고 새 게임을 시작한다(`has400msShield: false`, `overlayStillVisibleAfterEarlyClick: false`, `focusInsideOverlayOnWin: false`).
  - **키보드 수정자 가로채기 · UX #8 무확인 초기화 (`shortcutsAndLifecycle`)**: `GameMaze.tsx:163-174`의 `onKey` 핸들러가 `isTypingTarget(e.target)`(`:165`)만 검사하고 `e.ctrlKey || e.metaKey || e.altKey || e.isComposing`을 막지 않아 **`Ctrl` 조합·`Meta` 조합 모두 `defaultPrevented: true` 및 플레이어 이동(`ctrlModMovedPlayer: true`, `metaModMovedPlayer: true`)**을 실행한다. `R` 리셋 단축키는 미지원(`keyRRestarts: false`). 진행 중 헤더 `New Game`(`:244`)과 난이도 전환(`:202, 123-125`) 모두 확인 없이 즉시 보드를 초기화한다(`ux8NewGameImmediateNoConfirm: true`, `ux8DifficultySwitchImmediateNoConfirm: true`).
  - **벽 충돌 무피드백 · D-pad 포커스 고착 · 터치/스와이프 (`touchAndAudio`)**: `GameMaze.tsx:140`의 `if (!canMove(s, dir)) return`이 막힌 벽 충돌을 무음·무연출로 삼킨다(`blockedDir: "up"`, `movesAfterBump: 0`, `wallBumpPlaysAudio: false` — `src/lib/sound/useGameSound.ts:109-113`에 `bump` 사운드가 이미 있으나 미사용). D-pad 버튼(`:334-351`)과 난이도 버튼(`:194-209`)에 포커스 해제 처리가 없어 탭 후 초록 포커스 링이 영구 고착된다(`dpadRetainedFocusAfterClick: "Move up"`). CDP 터치 스와이프는 짧은 스와이프(`<24px`) 무시(`shortSwipeIgnored: true`), 상단 가장자리 `PlayZone` 외부 무시(`edgeSwipeIgnored: true`), 중앙 스와이프 1칸 이동(`centerSwipeMoved: true`)만 지원하며 탭-투-무브·연속 드래그·교차로 자동 질주는 없다(`tapToMoveSupported: false`). `AudioContext`는 제스처 전 `0`, 첫 유효 이동 후 `created: 1, osc: 1`, 승리 시 `oscillatorsOnWin: 4`, 음소거 저장·차단 정상(`mutePersisted: true`, `mutedSilencesAudio: true`).
  - **`prefers-reduced-motion: reduce` `+1` 플로트 5개 DOM 고착 (`reducedMotion`)**: 컴포넌트 인라인 애니메이션(`mz-step`, `mz-player-glow`, `mz-exit-pulse`, `mz-trail-in`)은 `useReducedMotion()`(`:91, 286, 297-301, 310-316`)으로 억제된다(`playerAnimationName: "none"`, `exitAnimationName: "none"`). 그러나 `GameMaze.tsx:237`이 `Moves` 스탯에 `float: 'above'` 대신 **`float: true`**를 넘겨 `src/components/game-shell/GameShell.tsx:44-49`의 `skipFloat` 분기(`float === 'above'`)를 우회하고, CSS 애니메이션 정지로 `onAnimationEnd`가 불리지 않아 5수 이동 뒤 **`stuckFloatsCount: 5`**가 DOM에 영구 고착된다. 클리어 오버레이 `<canvas>` 콘페티도 그대로 마운트된다(`confettiCanvasPresentUnderReduced: true`).

- **결정적 장면 캡처 12장** (`docs/team/quality/captures/maze/01.png` ~ `12.png`, `c6db6f2e`, `IHDR`/`IDAT`/`IEND` 클린 · 12/12 SHA-256 일치 · 빈 화면 0 · 오류 0/0):

| 파일 | 뷰포트 (PNG 해상도 · 크기) | HUD (`w×h` · 행 수) | 보드 (`w×h` · 폴드 초과) | 장면 설명 |
|---|---|---|---|---|
| `01.png` | `390×844` (`780×1688` · `136 KB`) | `358×76` (**2행** · 2줄 `New Game` `52px`) | `358×358` (힌트 `36.5px` 절단) | 모바일 390 초기 진입(Easy `8×8`, 플레이어·출구 동일 초록 원 `#8fd98a`, 남보라 슬랩, OS `🔊`) |
| `02.png` | `390×844` (`780×1688` · `173 KB`) | 스크롤(`scrollY=380`)로 상단 이탈 | 미로 상단 3줄+HUD 절단 | 모바일 390 하단 스크롤(D-pad·크로스 플랫폼 힌트·`HOW WAS IT?`·`PLAY NEXT` 노출) |
| `03.png` | `390×844` (`780×1688` · `134 KB`) | `358×76` (**2행**) | `358×358` | 모바일 390 초반 이동(`4` moves · `0:01`, D-pad 조작, 저대비 방문 흔적 `1.38:1`·`(0,0)` 소형 시작점 `1.77:1`) |
| `04.png` | `390×844` (`780×1688` · `137 KB`) | `358×76` (**2행**) | `358×358` | 모바일 390 중반 탐색+벽 충돌(`11` moves · `0:02` · `down` 벽 충돌 무피드백, D-pad `↓` 포커스 고착) |
| `05.png` | `390×844` (`780×1688` · `135 KB`) | `358×76` (**2행**) | `358×358` | 모바일 390 출구 1칸 인접(`21` moves · `0:02`, 동일 초록 원 2개 나란히 노출, `+1` 플로트 카드 상단 이탈) |
| `06.png` | `390×844` (`780×1688` · `132 KB`) | `358×76` (**2행**) | `358×358` | 모바일 390 Hard `16×16` 중반(`12` moves · `0:00` 타이머 동결, 과밀 4px 이중 벽, `Hard` 포커스 고착) |
| `07.png` | `360×740` (`720×1480` · `122 KB`) | `328×76` (**2행** · `New Game` `63.5×52`) | `328×328` (D-pad **`58.5px`**·힌트 **`110.5px`** 절단) | 좁은 모바일 `360×740` 진입(D-pad 하단 `← ↓ →` 완전 절단으로 한 화면 플레이 불가) |
| `08.png` | `390×844` (`780×1688` · `216 KB`) | `358×76` (**2행**) | `358×358` (`ovlPanel` `358×294`) | 모바일 390 클리어 모달(`Solved!`, `22 moves · 0:03`, `Best 0:03`, 콘페티 직선 클리핑, 타 게임 홍보 과잉) |
| `09.png` | `390×844` (`780×1688` · `133 KB`) | `358×76` (**2행**) | `358×358` | 모바일 390 `New Game` 재시작 직후(`Moves 0`, `Time 0:00`, `Best 0:03` 유지) |
| `10.png` | `1440×900` (`1440×900` · `92 KB`) | `400×76` (**2행!** · `New Game` `89.5×52`) | `400×400` (`foldClipPx: 0`) | 데스크톱 초기 진입(D-pad 숨김이나 힌트는 `"D-pad"` 오안내, 2행 HUD, 좌우 암흑 공백, 하단 `HOW WAS IT?` 반절 절단) |
| `11.png` | `1440×900` (`1440×900` · `92 KB`) | `400×76` (**2행**) | `400×400` | 데스크톱 플레이(Medium `12×12`, `10` moves · `0:00` 동결) + `New Game` 키보드 포커스 |
| `12.png` | `1440×900` (`1440×900` · `131 KB`) | `400×76` (**2행**) | `400×400` (`ovlPanel` `376.2×274`) | 데스크톱 클리어 모달(`Solved!`, `34 moves · 0:00`, `Best 0:00` 오염, 콘페티 이탈) |

- **레이아웃·터치·대비·CVD 실측 (`c6db6f2e`, `maze-c6db6f2e-before-log.json` 기준)**:
  - **4뷰포트 레이아웃·HUD·폴드·CLS·모달 (`overflowX = 0`, `boardStretchPx = 0px` 전 구간)**:
    - `360×740` (`firstReadyMs: 361`, 콜드 `CLS: 0`): HUD **2행 `76px`**(`New Game` `63.5×52px` 2줄), 난이도 버튼 `34px` 높이, 보드 `328×328`, `[data-garden-board]` 높이 `660px`(`loadingBox.ts:53` 식 `628px` 대비 `+32px`), D-pad 노출(`46.9×46px`), **`dpadFoldClipPx: 58.5px` · `hintFoldClipPx: 110.5px`**(`foldClipPx: 110.5px`), 모달 `overlayPanelOverflowPx: 0.2px`(패널 `328.3×294.3`).
    - `360×780` (`firstReadyMs: 343`, 콜드 `CLS: 0`): HUD **2행 `76px`**, 보드 `328×328`, D-pad 노출, **`dpadFoldClipPx: 18.5px` · `hintFoldClipPx: 70.5px`**(`foldClipPx: 70.5px`), 모달 `overlayPanelOverflowPx: 0.1px`(패널 `328.2×294.2`).
    - `390×844` (`firstReadyMs: 347`, 콜드 `CLS: 0`): HUD **2행 `76px`**(`New Game` `74.3×52px` 2줄), 난이도 버튼 `Easy 55.7×34` · `Medium 80×34` · `Hard 58.9×34`, 보드 `358×358`, `[data-garden-board]` 높이 `690px`(`loadingBox.ts:53` `658px` 대비 `+32px`), D-pad 노출(`46.9×46px` 4개, `dpadFoldClipPx: 0px`), **`hintFoldClipPx: 36.5px`**, 모달 `overlayPanelOverflowPx: 0.2px`(패널 `358.4×294.3`).
    - `1440×900` (`firstReadyMs: 346`, **콜드 `CLS: 0.0064`**): HUD **2행 `76px`**(`New Game` `89.5×52px` 2줄 — 데스크톱도 2행 붕괴), 보드 `400×400`, `[data-garden-board]` 높이 `618px`(`loadingBox.ts:53` `586px` 대비 `+32px`로 콜드 CLS 유발), **D-pad 숨김(`dpadVisible: false`, `sm:hidden`)**에도 힌트에 `"D-pad"` 잔류, `foldClipPx: 0px`, 모달 `overlayPanelOverflowPx: 0px`(패널 `376.6×274.3`).
  - **`scripts/ux-audit.mjs` (`390×844` 터치)**: `small: []`, `zoomInputs: []`, `overflowX: 0`, `noFeedback: []`, `noSelectCallout: 0`, `touchNone: ["div 358x272"]`, `meta: "width=device-width, initial-scale=1"` *(참고: 난이도 3버튼 시각 높이는 `34px`이나 `.hit-44` 확장으로 `elementFromPoint` 통과)*.
  - **WCAG 2.1 + Machado (2009) CVD 실측 (`390×844`) — 텍스트 `0`실패 / 비텍스트 `10 / 17` 실패 (`< 3.0:1`)**:
    - **텍스트 통과**: `play390 textMain` `60/60` (최저 `5.11:1` `Goal`), `play390 textBoard` `16/16` (최저 `8.40:1` `Moves`), `overlay390 textOverlay` `5/5` (최저 `8.48:1` 결과 요약) — 실패 `0`.
    - **비텍스트 실패 (`10 / 17`, 정상·Machado P/D/T 전원 `< 3.0:1`)**:
      1. `maze-player-vs-exit` `#8fd98a` vs `#8fd98a` = **`1.00:1`** (sRGB 거리 `0.00`, P `1.00` / D `1.00` / T `1.00`)
      2. `maze-board-vs-garden-slab` `#2e2342` vs `#292046` = **`1.04:1`** (P `1.03` / D `1.04` / T `1.03`)
      3. `maze-trail-vs-board` `#3c3e4d` vs `#2e2342` = **`1.38:1`** (거리 `32.32`, P `1.40` / D `1.37` / T `1.38`)
      4. `dpad-button-border-vs-bg` `#4b406c` vs `#261d49` = **`1.66:1`** (P `1.66` / D `1.67` / T `1.66`)
      5. `diff-inactive-border-vs-bg` `#504468` vs `#2c2243` = **`1.67:1`** (P `1.66` / D `1.67` / T `1.67`)
      6. `mute-button-border-vs-bg` `#504467` vs `#2d2243` = **`1.67:1`** (P `1.66` / D `1.67` / T `1.67`)
      7. `chip-border-vs-bg` `#504467` vs `#2d2243` = **`1.67:1`** (P `1.66` / D `1.67` / T `1.67`)
      8. `maze-start-vs-board` `#465054` vs `#2e2342` = **`1.77:1`** (거리 `54.50`, P `1.80` / D `1.75` / T `1.76`)
      9. `maze-player-vs-wall` `#8fd98a` vs `#4d8fa7` = **`2.14:1`** (P `2.07` / D `2.18` / T `2.10`)
      10. `maze-exit-vs-wall` `#8fd98a` vs `#4d8fa7` = **`2.14:1`** (P `2.07` / D `2.18` / T `2.10`)
    - *(통과 7건: `maze-wall-vs-board` `4.06:1`, `maze-player-vs-board` `8.68:1`, `maze-exit-vs-board` `8.68:1`, `focus-ring-accent-vs-garden-slab` `9.00:1`, `diff-active-bg-vs-garden-slab` `9.00:1`, `focus-ring-cyan-vs-garden-slab` `9.34:1`, `garden-slab-vs-cream-page` `14.58:1` — 단 벽선은 인접 셀 `border 2px+2px = 4px` 이중 두께 vs 외곽 `2px` 불균형과 교차점 노치 결함이 존재)*.

- **코드 핵심 줄 번호 (`nl -ba`, Before 커밋 `c6db6f2e` 기준) 및 카피·자동 게이트 대조**:
  - 저장·병합·계측: `src/components/GameRenderer.tsx:36, 208-209`, `src/components/games/GameMaze.tsx:46-48, 103-109, 146-155`, `src/lib/auth/mergeRules.ts:72, 98`, `src/lib/games/gameMeta.ts:94`, `src/lib/gameStats.ts:72-94`, `src/lib/gameStats.consistency.test.ts:20-40`.
  - 규칙·엔진·UI 결함 지점: `src/lib/games/maze/engine.ts:10-16` (`WALL_*`, `SIZES: { easy: 8, medium: 12, hard: 16 }`), `:23-34` (`MazeState`), `:58-60` (`hasWall`), `:66-97` (`carve` DFS 재귀 백트래커 — BFS 최단거리/Par/힌트/안개/일일 시드 부재), `:99-115` (`newGame`), `:118-125` (`canMove`), `:131-140` (`move`), `:142-144` (`isSolved`); `src/components/games/GameMaze.tsx:21-34` (`KEY_DIRS`), `:36-37` (`DIFFS`/`DIFF_LABELS`), `:39-44` (`formatTime` 정수 초 내림), `:51-69` (`MAZE_STYLES`), `:71-80` (`Chip`), `:111-125` (`restart`·난이도 `useEffect` 무확인 초기화), `:128-134` (`setInterval(..., 250)` `[state, state?.solved]` 재설정 버그 및 `visibilitychange`/`blur` 부재), `:136-161` (`doMove` · `:140` 무음 벽 충돌 · `:146-155` `recordResult` 누락), `:163-174` (`onKey` 수정자/IME 가드 누락), `:176-190` (`onTouchStart`/`onTouchEnd`), `:192` (`hint` 크로스 플랫폼 불일치 및 `"glowing exit"` 모순), `:194-209` (`diffSelector` `34px`·포커스 고착), `:211-231` (`maze-loading`), `:236-248` (`GameShell` 2행 HUD·`:237` `float: true`), `:252-261` (`maze-board` `role="grid"` ARIA 누락·`<PlayZone />`), `:268, 282-291` (`isTrail` `1.38:1`·`isStart` `1.77:1`), `:271-278` (하드코딩 네온 시안 `rgba(103,232,249,0.55)` `2px` 셀별 이중 벽선), `:292-318` (`isExit` `bg-neon-green` vs `isPlayer` `bg-accent` 동일 `#8fd98a` 원), `:323-330` (`GameOverlay` `tone="neon"`·`400ms` 쉴드 부재·포커스 미이동), `:334-351` (`sm:hidden` 모바일 D-pad 포커스 고착·`360px` 절단); `src/lib/sound/useGameSound.ts:109-113` (`bump` 미사용), `src/components/game-shell/GameShell.tsx:44-53, 95-107, 174-213`, `src/components/game-shell/GameOverlay.tsx:31-72, 146-161`, `src/components/game-shell/PlayZone.tsx:24-34`, `src/lib/games/gardenRollout.ts:71, 208-248`, `src/lib/games/objectives.ts:31`, `src/lib/games/loadingBox.ts:53`.
  - **카피 ↔ 코드 대조 (`consistency.mjs --strict` 모순 0, 시각·플랫폼 불일치 2건)**: `src/lib/games/registry.ts:966-991`, `src/lib/games/gameIntros.ts:73-74`, `src/lib/games/objectives.ts:31`, `src/lib/games/collections.ts:158`은 8×8/12×12/16×16 완전 미로·벽 무료 충돌·첫 이동 시 타이머 시작과 일치하나, `GameMaze.tsx:192`의 `"glowing exit"` 문구가 실제 플레이어 글로우(`:52-55, 314`)와 충돌하고 데스크톱(`sm:hidden` D-pad 숨김)에서도 `"D-pad"`를 안내한다.
  - **자동 게이트 현황 (`c6db6f2e`)**: `vitest` `src/lib/games/maze/engine.test.ts` **12/12 통과**, `src/lib/gameStats.consistency.test.ts` **110/110 통과** *(단 `:30`이 `maze`를 건너뜀; `GameMaze.test.tsx` 부재)*, `pnpm build` (325/325) 및 `node scripts/checks/consistency.mjs --strict` **`게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`**. `e2e/smoke.spec.ts:679-681`과 `e2e/garden-frame.spec.ts:186, 191-192`는 보드 가시성·텍스트 대비만 검사하므로 플레이어/출구 동일 색(`1.00:1`)·비텍스트 10/17 실패·`360px` D-pad 절단·`setInterval` 타이머 동결·`recordResult` 누락·`400ms` 쉴드 부재·`reduced-motion` `+1` 고착을 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`mz-blind-1-1222`, `mz-blind-2-1222`, `mz-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들, PNG `IHDR`/`IDAT`/`IEND` 클린 청크·`mtime 2026-12-22T00:00:00.000Z` 통일, 12/12 SHA-256 일치)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫 10초 | 조작감 | 손맛(피드백·사운드) | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `mz-blind-1-1222` | **3.8** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 7 |
| `mz-blind-2-1222` | **3.2** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 0 | 0 | 6 |
| `mz-blind-3-1222` | **3.5** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 0 | 0 | 1 | 6 |
| **집계** | **평균 `3.50` · 중앙값 `3.50` · 편차 `0.6 ≤ 2.0` (3/3 만장일치 출시 불가)** | **출시 불가** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **중앙값 1** *(1·1·0)* | **3/3 만장일치 0** | **중앙값 1** *(1·0·1)* | **항목별 중앙값 합계 `7 / 24`** *(개인 합계 `7 / 6 / 6`, 합계 중앙값 `6 / 24`)* |

- **3인 개별 핵심 지적 요약**:
  - **`mz-blind-1-1222` (`3.8 / 10.0`, `[1,1,1,1,1,1,0,1]` = `7/24`)**: 모바일 D-pad(`← ↓ →`) 절단 및 스크롤 시 미로 상단 가림(`07.png`, `02.png`), 플레이어·출구 동일 초록 원 + `"glowing exit"` 문구 모순(`01/02/05/07/10.png`), `Time 0:00`/`Best 0:00` 타이머 버그(`06/11/12.png`), 벽 교차점 노치·외곽선 얇음(`01/06/10.png`), `+1` 카드 밖 이탈(`05.png`), `(0,0)` 소형 방문 사각형(`03~06/11.png`), 데스크톱 2행 HUD·D-pad 오안내·포커스 고착·컨페티 직선 클리핑(`04/05/08/10~12.png`).
  - **`mz-blind-2-1222` (`3.2 / 10.0`, `[1,1,1,1,1,1,0,0]` = `6/24`)**: 좁은 모바일 한 화면 플레이 불가(`07/02.png`), 플레이어·출구 동일 녹색 원·색약 실패·문구 모순(`01/05/06/07/10.png`), 34수 `Best 0:00` 영구 오염(`06/11/12.png`), 벽 마디 패임·16×16 과밀 노이즈, 데스크톱 2행 HUD·빈 여백·`HOW WAS IT?` 반절 절단, 플랫폼 불일치 안내·포커스 고착·OS 이모지(`🔊`)·기믹 전무.
  - **`mz-blind-3-1222` (`3.5 / 10.0`, `[1,1,1,1,1,0,0,1]` = `6/24`)**: 플레이어·출구 시각 동일성+문구 모순(`01/02/05/06/10.png`), D-pad 절단·스크롤 시 상단 3줄+HUD 절단(`01/02/07.png`), 깊이·기믹 전무(`0/3`) 및 타 게임 이탈 유도(`08/12.png`), 교차점 벽선 노치, `0:00`/`Best 0:00`, 데스크톱 허위 D-pad 문구·2행 HUD·`HOW WAS IT?` 절단, `+1` 누출·컨페티 클리핑·포커스 고착·3D OS 이모지(`🔊`, `📅`, `🪧`).
- **3인 공통 치명 결함 TOP 5**:
  1. **[치명] 모바일 원스크린 붕괴 (`모바일 390` 3/3 만장일치 `0/3`)**: `360×740`에서 D-pad 하단 3키가 `58.5px`(힌트 `110.5px`) 잘려 한 화면 플레이가 불가하고, `390×844`도 힌트가 `36.5px` 잘리며 스크롤 시 미로 상단 3줄과 HUD가 화면 밖으로 이탈(`01/02/07.png`).
  2. **[치명] 플레이어·출구 동일 초록 원(`#8fd98a` vs `#8fd98a`, `1.00:1`) 및 `"glowing exit"` 문구 모순**: 색·형태가 완전히 동일해 색각 여부와 무관하게 출발·도착 구분이 불가능하며 글로우는 오히려 플레이어에 달려 문구와 모순(`01/05/07/10.png`, `GameMaze.tsx:192, 296, 309`, `gameMeta.ts:94`).
  3. **[치명] `setInterval([state])` 타이머 `0:00` 동결 및 34수 `Best 0:00` 오염**: 연속 이동 시 `1579ms` 동안 `0:00`에 얼고 1초 미만 완주가 `Best 0:00`으로 저장되며 `visibilitychange`/`blur` 일시정지도 전무(`06/11/12.png`, `GameMaze.tsx:39-44, 128-134`).
  4. **[치명] 벽 교차점 노치·4px 이중 내부벽 vs 2px 외곽선·저대비 흔적(`1.38:1`)·16×16 과밀·전 뷰포트 2행 `76px` HUD**: 셀별 `border` 구현으로 교차점이 패이고, 16×16에서 시인성이 무너지며, 데스크톱(`1440×900`)까지 2행 HUD + 2줄 `New Game` + 허위 D-pad 안내 + 포커스 고착 + `+1`/콘페티 이탈이 노출됨(`01/04/05/06/08/10~12.png`).
  5. **[치명] 깊이·기믹 전무(`Par`/힌트/안개/일일 시드/교차로 질주 0) · `recordResult` 미호출(`stats:maze`·`'win'` 비콘 0) · 다크 네온 슬랩 단절**: 순수 3크기 미로 외 재도전 장치가 없고, 승리 기록·분석 비콘 계약 자체가 끊겨 있으며, 크림 정원 포털 안에 다크 네온 슬랩과 OS 3D 이모지가 이질적으로 놓임.

---

## 4. 장부 8항목 기준 채점 — 항목별 중앙값 합계 `7 / 24` *(개인 합계 `7 / 6 / 6`, 합계 중앙값 `6 / 24`)*

> ※ 장부 8항목 `[1, 1, 1, 1, 1, 1, 0, 1]` = **항목별 중앙값 합계 `7 / 24`** (개인 리뷰어 합계 `7 / 6 / 6`, 합계 중앙값 `6 / 24`).

| 항목 | 점수 | 수치·캡처·코드 근거 (`c6db6f2e`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `341~361ms`·미로 기본 형태는 보이나, 진입 즉시 **플레이어와 출구가 동일한 초록 원(`1.00:1`)**으로 구분 불가하고 `"glowing exit"` 문구가 모순되며, 전 뷰포트 2행 `76px` HUD·2줄 `New Game`·데스크톱 허위 `"D-pad"` 안내가 첫인상을 크게 훼손 (블라인드 3/3 전원 `1`). |
| 2. 조작감 | **1** | 화살표·WASD·`PlayZone` 중앙 스와이프·`46.9×46` D-pad는 동작. 치명 감점: **`Ctrl`/`Meta` 수정자 단축키 가로채기**, **`400ms` 오버레이 쉴드 부재(`9ms` 즉시 닫힘)**, **UX #8 1클릭 무확인 초기화(`New Game`·난이도 전환)**, D-pad/난이도 버튼 포커스 고착, `R` 단축키·탭 이동·직접 드래그·교차로 자동 질주 부재, `visibilitychange`/`blur` 일시정지 부재 (블라인드 3/3 전원 `1`). |
| 3. 손맛(피드백·사운드) | **1** | `useGameSound` 지연 `AudioContext`(`0→1`, 이동 `1`·승리 `4` 오실레이터, 음소거 저장)는 동작. 감점: **벽 충돌 무음·무연출(`GameMaze.tsx:140` 침묵, `bump` 미사용)**, `setInterval([state])` 연속 이동 `0:00` 동결, **`prefers-reduced-motion` `+1` 5개 DOM 고착** 및 `05.png` `+1` 카드 상단 이탈, 콘페티 직선 클리핑 (블라인드 3/3 전원 `1`). |
| 4. 읽기 쉬움 | **1** | 텍스트 대비(`main 5.11:1`, `board 8.40:1`, `overlay 8.48:1`)는 통과하나 **비텍스트 `10 / 17` 실패**: **플레이어 vs 출구 `1.00:1` (`0.00` 거리, 정상·Machado P/D/T 전원 1.00)**, 보드 vs 슬랩 `1.04:1`, 방문 흔적 `1.38:1`(막다른 길 미구분), 버튼/칩 테두리 `1.66~1.67:1`, 시작점 `1.77:1`, 플레이어/출구 vs 벽 `2.14:1`. 셀별 2px 테두리 교차점 노치·4px 이중 내부벽 vs 2px 외곽선·`16×16` 과밀·`role="grid"` ARIA 누락 (블라인드 3/3 전원 `1`). |
| 5. 난이도 곡선 | **1** | `Easy(8×8)`·`Medium(12×12)`·`Hard(16×16)` 3크기 완전 미로는 존재하나, BFS 최단경로 `Par`·효율 별점·안개(Fog) 모드·일일 시드·힌트·다음 난이도 승격 유도 등 퍼즐 깊이·기믹이 전무하며 난이도 전환 시 진행 중 판을 확인 없이 즉시 삭제함 (블라인드 3/3 전원 `1`). |
| 6. 다시 하고 싶음 | **1** | 난이도별 `best:maze:{diff}:bestMs` 저장은 동작하나 **`recordResult` 완전 미호출로 `stats:maze`와 `'win'` 비콘이 영구 누락**되고, 정수 초 내림으로 `34수 Best 0:00` 기록 오염이 발생하며, `New Best!` 축하·`Par`/효율 평가·다음 난이도 CTA 없이 타 게임 배너가 이탈을 유도함 (블라인드 `1·1·0`, 중앙값 `1`). |
| 7. 모바일 390 | **0** | **3인 만장일치 `0 / 3`**: `360×740`에서 D-pad 하단 `← ↓ →` **`58.5px`**·힌트 **`110.5px`** 절단, `360×780`에서 D-pad **`18.5px`**·힌트 **`70.5px`** 절단, `390×844`에서도 힌트 **`36.5px`** 절단으로 한 화면 완결 플레이가 불가능하며, 스크롤 시 미로 상단 3줄과 HUD가 잘리고 2행 `76px` HUD + 2줄 `New Game` + 모바일 키보드 문구가 노출됨 (블라인드 `0·0·0`). |
| 8. 세계관 | **1** | 상단 R7c 크림 정원 셸은 적용되어 있으나 내부가 `GARDEN_PAPER_BOARD` 미편입 다크 네온 퍼플 슬랩(`#2e2342`/`#241c4a`, `14.58:1`) + 하드코딩 네온 시안 벽선 + OS 3D 이모지(`🔊`, `📅`, `🪧`) + `GameOverlay tone="neon"`으로 정원 생울타리 미로 세계관과 단절됨 (블라인드 `1·0·1`, 중앙값 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, `7 → 18 / 24`, 저장 키·공용 셸 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`GameMaze.tsx:46-48, 105, 151-154`, `best:maze:{easy|medium|hard}:bestMs` 양의 정수 `ms`, `mergeRules.ts:72, 98` `minPositive`), `src/lib/games/maze/engine.ts` 기존 export 계약(`WALL_*`/`ALL_WALLS`/`SIZES`/`DIRS`/`idx`/`hasWall`/`newGame`/`canMove`/`move`/`isSolved`) 및 `engine.test.ts` 12건 호환, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 계약에는 파괴적 변경이 없다. 새 `localStorage` 키는 **0개**(단 기존 공용 `stats:maze`는 `recordResult` 표준 계약 복구 대상).

1. **[Ha] 정원 종이 판 생울타리 미로(`GARDEN_PAPER_BOARD` + `maze/garden.ts`) · 1행 `44px` 고정 HUD & `360`/`390` 원스크린 D-pad `0px` 클리핑 · 플레이어/출구 색각 이중 부호화(`≥4.5:1`) · 연속 라운드 조인 벽 · `setInterval([state])` 타이머 버그 수정**
   - **코드 근거**: `gardenRollout.ts:71, 208-248` (다크 네온 단절), `GameMaze.tsx:51-69, 128-134, 192-209, 236-248, 271-351`, `gameMeta.ts:94`, `loadingBox.ts:53` (플레이어/출구 동일 `#8fd98a` `1.00:1`, 비텍스트 `10/17` 실패, 4px 이중 벽·교차점 노치, 4뷰포트 2행 `76px` HUD + 2줄 `New Game`, `360×740` D-pad `58.5px`/힌트 `110.5px` 및 `390×844` 힌트 `36.5px` 절단, `1440×900` 콜드 CLS `0.0064`, 데스크톱 허위 `"D-pad"` 안내, `setInterval([state])` 타이머 `0:00` 동결).
   - **수정 내용**: ① `maze`를 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 편입하고 `src/lib/games/maze/garden.ts` 생울타리/석재 미로 테마 + **연속 라운드 조인 SVG/Canvas 벽**(교차점 노치·외곽/내부 두께 불균형 제거, `16×16` 선명도 확보) 적용, ② **플레이어(방향성 정원 탐험가/씨앗 아이콘 + 딥 틸/코랄 고대비 `≥4.5:1`) vs 출구(정원 아치/깃발/별 마크 + 골드/리프 이중 부호화)**로 정상·Machado P/D/T 전원 `≥3.0:1`(주요 요소 `≥4.5:1`)·WCAG **0실패** 달성, ③ `GameShell compactHeader` + `newGameVariant="ghost"` + 보드/D-pad 높이 최적화 + `loadingBox.ts:53` 정합으로 **4뷰포트(`360×740`·`360×780`·`390×844`·`1440×900`) 1행 `44px` HUD(`CLS 0`, `overflowX 0`, `foldClipPx 0px`, D-pad `0px` 클리핑)** 및 플랫폼별 입력 안내 분기·플랫 SVG 교체, ④ 타이머 `useEffect` 의존성을 `[running]`으로 분리해 연속 이동 중 `0:00` 동결을 완전 제거하고 `GameOverlay tone="cozy" compact keepSeat quietNext` 적용.
   - **사전 가설 Ha**: `세계관` **+2** (`1 → 3`) · `모바일 390` **+2** (`0 → 2`) · `읽기 쉬움` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`).

2. **[Hb] `0.1초` 정밀 계측 · 교차로 자동 질주/직접 드래그/탭 이동 · 벽 충돌 촉각/사운드 피드백 · 연속 경로선 vs 막다른 길 구분 · `400ms` 쉴드 & `blur`/`visibilitychange` 일시정지 · UX #8 2탭 확인 · `reduced-motion` `0`-잔상**
   - **코드 근거**: `GameMaze.tsx:39-44, 111-125, 136-190, 237, 268, 282-291, 323-351`, `useGameSound.ts:109-113`, `GameShell.tsx:44-53` (`formatTime` 정수 초 `Best 0:00` 오염, 벽 충돌 무음·무연출, `visited` 1.38:1 막다른 길 미구분, `9ms` 모달 관통, `visibilitychange`/`blur` 타이머 미정지, UX #8 무확인 초기화, `Ctrl`/`Meta` 가로채기, D-pad/난이도 포커스 고착, `float: true` `reduced-motion` 5개 고착).
   - **수정 내용**: ① `0.1초` 단위(`mm:ss.d` / `ss.ds`) 정밀 표시로 `Best 0:00` 오염을 제거하고 `visibilitychange`·`window.blur` 시 타이머를 자동 일시정지(누적 오프셋 보정), ② 키보드/스와이프/D-pad에 **교차로 자동 질주(복도 끝·갈림길까지 매끄럽게 이동)** + 모바일 **직접 드래그·인접/가시 경로 탭 이동**을 지원하고 `Ctrl`/`Meta`/`Alt`/`isComposing` 가드·`R` 리셋·D-pad/난이도 포커스 해제를 적용, ③ 벽 충돌 시 미세 흔들림/범프 하이라이트 + `bump` 효과음 재생, ④ 현재 유효 경로(연속 선)와 되돌아 나온 막다른 길(흐린 점선/배지)을 시각적으로 분리, ⑤ **`400ms` 오버레이 `pointer-events-none` 쉴드** + 모달 포커스 이동 + 진행 중 `New Game`/난이도 전환 **UX #8 2탭 확인** + `float: 'above'` 또는 자체 정적 카운터로 **`reduced-motion` `0`-잔상**·콘페티 내부 수납 보장.
   - **사전 가설 Hb**: `조작감` **+2** (`1 → 3`) · `손맛(피드백·사운드)` **+1** (`1 → 2`).

3. **[Hc] BFS 최단경로 `Par` 3성 평가 · 안개(Fog)/일일 시드/힌트/재도전 · 다음 난이도 승급 CTA · `New Best!` 축하 · `recordResult` 계약 복구**
   - **코드 근거**: `engine.ts:66-140`, `GameMaze.tsx:146-155, 323-330`, `gameMeta.ts:94`, `gameStats.consistency.test.ts:28-30` (Par/최단경로·힌트·안개·일일 시드 부재, `New Best!`·승급 CTA 부재, `recordResult` 미호출로 `stats:maze`·`'win'` 비콘 누락).
   - **수정 내용**: ① `engine.ts` 기존 export 계약을 100% 보존하면서 BFS 최단경로(`shortestPath`/`optimalSteps`) 계산 유틸을 추가해 **실시간/결과 `Par` 대비 효율 3성(꽃/별) 평가**와 **1회/단계별 힌트(다음 분기 안내)**를 제공, ② 선택형 **안개(Fog of War) 토글** 및 UTC 날짜 기반 결정론 **오늘의 미로(Daily Seed)**·같은 미로 재도전(`Replay same maze`)으로 리플레이 깊이를 확보(새 `localStorage` 키 0), ③ 클리어 모달에 **`New Best!` 축하 배지**, `Moves / Par`·정밀 시간 요약, Easy→Medium / Medium→Hard **다음 난이도 승급 CTA**를 배치, ④ 완주 시 `recordResult('maze', { won: true })`를 정식 호출해 `stats:maze` 및 `/api/hit` `'win'` 비콘 계약을 복구.
   - **사전 가설 Hc**: `난이도 곡선` **+1** (`1 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+11** (장부 **`7 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[2, 3, 2, 2, 2, 2, 2, 3]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`3.50 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.2 / 10`**, 개선폭 **`Δ ≥ +3.5`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `maze` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·기존 엔진 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`GameMaze.tsx:46-48, 105, 151-154`, `best:maze:{easy|medium|hard}:bestMs` 양의 정수 `ms`, `mergeRules.ts:72, 98` `minPositive` — `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 `localStorage`/`storageKey` 줄 무침범 유지), `src/lib/games/maze/engine.ts` 기존 export 계약 및 `engine.test.ts` 12건 호환, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 테스트 무침범, 새 `localStorage` 키 **0**(`recordResult` 표준 `stats:maze` 복구 제외), `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트·엔진 테스트 신규 작성 및 2방향 오답 검사 선행 (`src/components/games/GameMaze.test.tsx`)**:
   - 현재 부재한 `GameMaze.test.tsx`를 선행 작성하고 `engine.test.ts`를 확장해 기존 계약(`8×8`/`12×12`/`16×16` 완전 미로·벽 차단·`best:maze:*:bestMs`)을 유지하면서 새 단언(플레이어/출구 이중 부호화 분리, `setInterval` 연속 이동 정상 카운트 + `0.1초` 표시, `visibilitychange`/`blur` 일시정지, `recordResult('maze', { won: true })` 호출, `400ms` 오버레이 쉴드, `Ctrl`/`Meta`/`Alt`/`isComposing` 가드, UX #8 2탭 리셋/난이도 전환, 벽 충돌 범프 피드백, 교차로 자동 질주/드래그/탭 이동, 연속 경로 vs 막다른 길, BFS `Par` 3성/힌트/안개/일일 시드, `reduced-motion` `0`-잔상, 모바일/데스크톱 안내 분기)이 main 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/checks/consistency.mjs --strict` 모순 0건, `maze/engine.test.ts`·`GameMaze.test.tsx`·`gameStats.consistency.test.ts`(이제 `maze`가 스킵되지 않고 실제 검증 통과)·`gardenRollout.test.ts`·`mergeRules.test.ts` 통과 확인, UI·타이머·기믹이 바뀐 `/maze` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[c] maze` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `maze/garden.ts` 전 상태 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`(WCAG **0실패**) + 플레이어/출구 색각 이중 부호화(정상·Machado P/D/T 전원 `≥4.5:1`) + 연속 라운드 조인 벽 + 플랫 SVG + `360×740`·`360×780`·`390×844`·`1440×900` 4뷰포트 1행 `44px` 고정 HUD(`CLS 0`, `0px` D-pad/힌트 폴드 클리핑, `boardStretchPx === 0px`, `overlayPanelOverflowPx === 0px`) + `node scripts/ux-audit.mjs` `/maze`(초기·플레이·종료) `small: []`·`zoomInputs: []`·`noFeedback: []` + `reduced-motion` `0`-잔상 + `AudioContext` 0누수 + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.2 / 10`** (`Δ ≥ +3.5`) · 장부 **`7/24 → ≥18/24`** 목표 검증.
