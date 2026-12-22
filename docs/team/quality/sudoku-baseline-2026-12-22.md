# Sudoku (`sudoku`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`c20b2a2f75b27565bf9f77be583d2b3d3df6beb3`** (`c20b2a2`, 측정 시점 `origin/main` head)
> 캡처 경로: `docs/team/quality/captures/sudoku/sudoku-c20b2a2-before-{360,390,1440}-*.png` (12장) · 계측 로그 `docs/team/quality/captures/sudoku/sudoku-c20b2a2-before-log.json` (전부 `?ref=qa`, `/api/**`·`/s/**` 차단)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-21.md` ~ `2026-12-23.md`)**: `sudoku`는 `12-21` **91위(`0명/0건`)**, `12-22` **47위(`1명/1건`)**, `12-23` **47위(`1명/1건`)**를 기록했으며, 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 3일 지표(`2026-12-21` ~ `2026-12-23`) 모두 상위 10 표 미등재(14일 누적 `1명/1건`).
- **기준값 판정**: `view 1`, `n = 1 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측 확인 (정상)**: `src/components/games/GameSudoku.tsx:17, 234-241`에서 완주(`isSolved(next)`) 시 `recordResult(storageKey.replace(/^best:/, ''), { won: true })`(`:240`)를 호출해 `stats:sudoku` (`{"plays":1,"wins":1}`) 및 `/api/hit` `'win'` 비콘을 정상 송신한다(`src/lib/games/gameMeta.ts:83` 비-endless 규약 적합, `src/lib/gameStats.ts:72-84`). 자연 플레이 완주 판에서 `'win'` 비콘 및 `stats:sudoku`·`best:sudoku` 저장이 실측 확인됨.

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성 프로브 요약 (`c20b2a2`, 프로덕션 `out/`)

- **자연 플레이 4판** (`Math.random`·`Date.now`·정상 모션 그대로, `/sudoku?ref=qa`, `/api/**`·`/s/**` 차단):

| 판 ID | 뷰포트·입력 | 첫 준비(ms) | 실측 시나리오 | `best:sudoku` / `stats:sudoku` | `/api/hit` 이벤트 | 비-API 콘솔/페이지 오류 | 특수 검증 |
|---|---|---:|---|---|---|---|---|
| `nat-390-g1-touch-full-solve-reload` | `390×844` 터치 | 613 | Easy(43단서) 고정숫자 불변·메모·비중복 오답·중복 충돌·3실수 초과(5회)·완주·새로고침 복원 | 직후 `null` (`useEffect` 지연 저장) → 리로드 `00:01` 복원 / `{"plays":1,"wins":1}` | `pageview, view, next_seen, win, next_show, dwell×2, pageview, view` | 0 / 0 *(차단 13건 제외)* | **비중복 오답(`0,4`에 `4`, 정답 `1`) 입력 시 `mistakes=1`이나 `hasRedConflictClass: false, stillBlueUserClass: true`**, 중복 충돌 시 `redCount=3`·`targetLostSelectionBg: true`·**`conflictingGivenLostBold: true`**, **3실수 종료 없음**(`mistakesPast3=5, gameOverAt3Mistakes: false`), 메모 `8px`·**동료 셀 메모 자동 소거 미작동(`peerNotesAutoCleared: false`)**·**채워진 셀 위 메모 침묵 변이(`filledCellHiddenNoteNoVisualFeedback: true`)**, 보드 팽창 `0px` (`358→358`), **`Solved!` 모달 뒤에서 `N` 키로 Notes 토글됨(`notesToggledBehindSolvedOverlay: true`)**, `storageAfterWin.bestSudoku: null`(`:317-331` `useEffect([solved])` 비동기 flush 직전 판독) 후 리로드 `bestTimeAfterReload: "00:01"` 복원 |
| `nat-390-g2-ux8-diff-mute-visibility` | `390×844` 터치 | 602 | 진행 중 `New Game` 1탭·난이도(`Hard` 28단서) 1탭 전환·Mute 토글·`visibilitychange` 타이머 | — | `pageview, view` | 0 / 0 *(차단 4건)* | **UX #8 실패 2종**(진행 중 헤더 `New Game` 1탭이 확인 없이 `mistakes 1→0`·`00:01→00:00` 즉시 초기화, `Hard` 1탭 전환도 확인 없이 즉시 초기화), Mute `"1"→"0"` 정상, **`visibilitychange` 미구현**(`document.hidden=true` 1.3s 동안 `00:00→00:01` 계속 진행) |
| `nat-1440-g3-keyboard-focusguard-aria` | `1440×900` 키보드 | 605 | 방향키(`ArrowRight`→셀 1, `ArrowDown`→셀 10)·숫자 `4`·`Backspace`·포커스 가드·수정자 단축키·ARIA 구조 | — | `pageview, view` | 0 / 0 *(차단 4건)* | **키보드 포커스/수정자 가드 부재 실증**: `Mute` 버튼 포커스 상태에서 숫자 입력(`enteredWhileMuteFocused: true`) 및 `N` 토글(`nToggledNotesWhileMuteFocused: true`)이 보드로 통과, **`Ctrl+N`이 Notes 토글로 가로채기됨(`ctrlNHijackedToNotesToggle: true`)**; 셀 `outlineStyle: "none", boxShadow: "none"`(키보드 포커스 링 0); ARIA `role="grid"` 내 **`rowCount: 0`**(`role="row"` 누락), `gridcellCount: 81`, `anyAriaSelected: false`, `anyAriaInvalid: false`, `tabbableCellCount: 81` |
| `nat-390-g4-reduced-motion` | `390×844` 터치 (`reduce`) | — | `prefers-reduced-motion: reduce` 로드·오답 입력·완주 모달 | — | `pageview, view, win, next_show` | 0 / 0 *(차단 6건)* | `boardAnimName: "none"`, `wrongEntryAnimClass: ""`, 완주 시 `canvasCount: 1, confettiDrawnPixels: 0`, `stuckAnimFloatCount: 0` (모션 억제는 정상이나 오답 시 정적 시각 피드백도 0) |

- **결정적 장면 캡처 12장** (`-det`, 각 장면 독립 브라우저 컨텍스트, 고정 `mulberry32(20261222)` · `Date=2026-12-22T12:00:00Z`, `scrollY = 0`):

| 블라인드 | 파일 접미사 | 폭 (PNG 해상도) | 보드 카드(`y` · 폴드 초과) | 헤더 · 보드 · 셀 · 패드 · 조작부 초과 | 장면 설명 |
|---|---|---|---|---|---|
| `01.png` | `360-1first` | `360×740` (`720×1480`) | `360×726.8` (`206.5..933.3`, **`+193.3px`**) | 헤더 `328×74` (2행) · 보드 `328×328` (셀 `36×36`) · 패드 `328×128.8` (`bottom 821.3`) · `Erase` `865.3` (**`+125.3px`**) | 소형 모바일 첫 화면 (Easy, 하단 `6~9` 패드 및 `Notes`/`Erase` 폴드 완전 이탈, `New Game` 2줄 `63×52`) |
| `02.png` | `360-2play-det` | `360×740` (`720×1480`) | `360×726.8` (`206.5..933.3`, **`+193.3px`**) | 헤더 `328×74` (3행) · 보드 `328×328` (셀 `36×36`) · 패드 `bottom 821.3` · 조작부 **`+125.3px`** | 소형 모바일 진행 중 (`01:42`, 셀 선택·충돌 빨강·`8px` 메모·다 쓴 숫자 1, 하단 조작부 절단) |
| `03.png` | `390-1first` | `390×844` (`780×1688`) | `390×768.8` (`206.5..975.3`, **`+131.3px`**) | 헤더 `358×74` (3행) · 보드 `358×358` (셀 `39.3×39.3`) · 패드 `358×140.8` (`bottom 863.3`) · `Erase` `907.3` (**`+63.3px`**) | 모바일 390 첫 화면 (크림 정원 셸 속 남보라 네온 판 `14.06:1`, 3행 헤더, 무테두리 `Time`/`Best`/난이도/패드, `Notes`/`Erase` 폴드 밖) |
| `04.png` | `390-2select-det` | `390×844` (`780×1688`) | `390×768.8` (`+131.3px`) | 헤더 `358×74` (3행) · 보드 `358×358` · 패드 `68.4×68.4` · 조작부 **`+63.3px`** | 모바일 390 셀 선택·동일 숫자 하이라이트·다 쓴 숫자 1 페이드 (`cell-selected-digit` `3.98:1` FAIL) |
| `05.png` | `390-3conflict-det` | `390×844` (`780×1688`) | `390×768.8` (`+131.3px`) | 헤더 `358×74` (3행) · 보드 `358×358` · 조작부 **`+63.3px`** | 모바일 390 행 중복 충돌 (`Mistakes 1`, 충돌 given `font-bold` 상실·선택 셀 강조 소실) |
| `06.png` | `390-4notes-det` | `390×844` (`780×1688`) | `390×768.8` (`+131.3px`) | 헤더 `358×74` (3행) · 보드 `358×358` · 조작부 **`+63.3px`** | 모바일 390 Notes 모드 활성 (`8px` 극소 후보 숫자, `✏️ Notes` 버튼 자체가 폴드 아래로 이탈) |
| `07.png` | `390-5hard-det` | `390×844` (`780×1688`) | `390×768.8` (`+131.3px`) | 헤더 `358×74` (3행) · 보드 `358×358` · 조작부 **`+63.3px`** | 모바일 390 Hard 난이도 전환 (28단서·확인 없이 1탭 즉시 초기화) |
| `08.png` | `390-6solved-det` | `390×844` (`780×1688`) | `390×768.8` (`+131.3px`) | 보드 `358×358` (팽창 `0px`) · 오버레이 `354×354` · `New Game` `104.5×36` | 모바일 390 `Solved!` 승리 모달 (`Easy · 02:18`, 콘페티 경계 절단·이중 테두리·`36px` CTA·비활성 패드 `3.23:1`) |
| `09.png` | `390-7reduced-det` | `390×844` (`780×1688`) | `390×768.8` (`+131.3px`) | 보드 `358×358` · 오버레이 `354×354` · `New Game` `104.5×36` | 모바일 390 `prefers-reduced-motion: reduce` `Solved!` 모달 (콘페티 0px·애니메이션 억제 정상) |
| `10.png` | `1440-1first` | `1440×900` (`1440×900`) | `768×827.6` (`201.4..1029`, **`+129px`**) | 헤더 `400×74` (3행) · 보드 `400×400` (셀 `44×44`) · 패드 `400×157.6` (`76.8×76.8`, `bottom 917`) · `Erase` `961` (**`+61px`**) | 데스크톱 첫 화면 (크림 정원 속 남보라 박스 `14.06:1`, 400px 좁은 보드, 5열 패드 10번째 빈칸, `6~9`·`Notes`/`Erase` 폴드 이탈) |
| `11.png` | `1440-2play-det` | `1440×900` (`1440×900`) | `768×827.6` (`+129px`) | 헤더 `400×74` (3행) · 보드 `400×400` · 조작부 **`+61px`** | 데스크톱 진행 중 (`01:42`, 충돌·`8px` 메모·다 쓴 숫자 1, 하단 조작부 이탈) |
| `12.png` | `1440-3solved-det` | `1440×900` (`1440×900`) | `768×827.6` (`+129px`) | 보드 `400×400` (팽창 `0px`) · 오버레이 `396×396` · `New Game` `104.5×36` | 데스크톱 `Solved!` 승리 모달 (이중 `New Game`·콘페티 클리핑·다음 난이도 유도 부재) |

- **핵심 코드 결함 원인 (`src/components/games/GameSudoku.tsx` · `src/lib/games/sudoku/engine.ts`)**:
  1. **[치명] 전 해상도(`360`/`390`/`1440`) 키패드 `6~9`·`Notes`/`Erase` 폴드 절단 + 3행 헤더/`New Game` 2줄 래핑 + 5열 패드 빈칸 (`GameSudoku.tsx:363-378, 407-419, 499-541`)**: `GameShell`에 `compactHeader`를 쓰지 않고 무테두리 `timeChip`/`bestChip`(`:363-378`)을 `headerExtra`로 넣어 전 해상도에서 헤더가 `74px`(2~3행)로 무너지고 `New Game` 버튼이 2줄(`63~83.7×52`)로 깨진다. 숫자 패드는 `grid-cols-5 aspect-square`(`:500-511`)로 9개 버튼을 2행에 배치해 10번째 빈칸을 만들고 세로 `128.8~157.6px`를 점유해 `360` `+125.3px`·`390` `+63.3px`·`1440` `+61px`로 `Notes`/`Erase`가 화면 밖으로 완전히 밀려난다.
  2. **[치명] `ux-audit` 소형 터치 타깃 86건 + 승리 모달 `New Game` `36px` (`GameSudoku.tsx:353, 468, 492, 525, 536`)**: 난이도 버튼 `Easy`(`55.7×32`)·`Medium`(`78×32`)·`Hard`(`56.9×32`) 3건(`:353`), 9×9 보드 셀 81건(`360`: `36×36`, `390`: `39.3×39.3`, `:468`), 하단 `✏️ Notes`(`93.5×36`, `:525`)·`⌫ Erase`(`87.4×36`, `:536`) 2건, 승리 모달 `New Game`(`104.5×36`, `:492`)이 모두 `<44px`다.
  3. **[치명] 오답·충돌·하이라이트 시각 분열 + 다 쓴 숫자 카운트 오류 (`GameSudoku.tsx:214-218, 333-340, 433-458, 503`)**: `:214`는 `d === gm.solution[r][c]`로 실수를 세지만, `:333` `conflicts = findConflicts(grid)`는 행·열·박스 중복만 탐지한다. 그 결과 **비중복 오답 입력 시 `mistakes`만 오르고 셀은 파란색(`text-sky-300`) 정상 입력처럼 남는다**(Run 1 실증: `cell 0,4` `hasRedConflictClass: false, stillBlueUserClass: true`). 중복 충돌 시 `:448`이 `isSel`(`:449`)을 덮어 선택 셀이 사라지고, `:453-457`에서 `conflict` 분기가 `given`의 `font-bold`를 지워 고정 숫자와 입력 숫자 구분이 깨진다. 또한 피어 배경 `bg-white/[0.06]`(`1.19:1`)·동일 숫자 `bg-accent/15`(`1.38:1`)·3×3 경계선 `border-white/30`(`2.63:1`)이 지나치게 약하고, `:336-340, 503` `digitCounts[d] >= 9`는 오답 배치까지 합산한다.
  4. **[치명] UX #8 위반(진행 중 `New Game`/난이도 전환 1탭 무확인 초기화) + `visibilitychange` 타이머 미정지 + 키보드 수정자/포커스/종료 가드·포커스 링·ARIA `role="row"` 누락 (`GameSudoku.tsx:154-160, 174-175, 274-307, 351, 415, 425, 463-468`)**: `startNewGame`(`:174`)·`chooseDifficulty`(`:175`)가 확인 없이 진행 중인 판을 즉시 초기화하고, `:154-160` 타이머는 `visibilitychange`를 듣지 않아 탭 숨김 중에도 흐른다. `:274-307` 전역 `keydown`은 `isTypingTarget`만 검사해 `Ctrl/Meta/Alt`·`isComposing`·외부 버튼 포커스·`solvedRef.current`를 막지 않아 `Ctrl+N`이 Notes를 토글하고 `Solved!` 모달 뒤에서도 상태가 변한다. `:468` `outline-none`에는 `focus-visible:ring`이 없고, `:425, 463` `role="grid"`에 `role="row"`·`aria-selected`·`aria-invalid`·roving `tabIndex`가 모두 빠져 있다.
  5. **[치명] Notes 결함(`8px` 초소형·동료 메모 자동 소거 미작동·채워진 셀 뒤 침묵 변이) + Undo/Hint/Pause 부재 + 포털 세계관 파탄 (`GameSudoku.tsx:189-197, 208-211, 243, 475, 488-495`, `gardenRollout.ts:36, 197-226`)**: 메모 글꼴이 `text-[0.5rem]`(`8px`, `:475`)로 극소하고, 숫자 확정 시 `:208-211`이 본인 셀 메모만 비워 동료 행·열·박스의 후보 메모가 그대로 남으며(`peerNotesAutoCleared: false`), 이미 채워진 셀에서 Notes 입력 시 `:189-197`이 보이지 않는 `notes[i]`만 변이시키고 `'flip'` 음을 낸다. `Undo`·`Hint`·`Pause`와 숫자 패드 남은 개수 표시가 없으며, `GARDEN_PAPER_BOARD` 미편입(`14.06:1`)·OS 3D 이모지(`✏️`/`🔊`)·`GameOverlay tone="neon"` 이중 테두리·`:243` `useCallback` `storageKey` 의존성 누락(빌드 ESLint 경고)이 남아 있다.

- **레이아웃·터치·대비·UX 실측 (`c20b2a2`)**:
  - **가로 넘침·가시 말줄임**: `360`·`390`·`1440` 전 상태 `overflowX = 0`, `truncatedVisible = []`, 승리 모달 시 보드 세로 팽창 `0px` (`358→358` / `400→400`).
  - **터치 타깃 `< 44px` 및 `scripts/ux-audit.mjs` (`390×844` 터치)**:
    - `small`: **86건** — 난이도 3건(`Easy 56×32`, `Medium 78×32`, `Hard 57×32`), 보드 셀 81건(`39×39`), 액션 2건(`✏️ Notes 93×36`, `Erase 87×36`). *(승리 모달 `New Game 104.5×36` 별도 `<44px`)*
    - `zoomInputs: []`, `meta: "width=device-width, initial-scale=1"`, `overflowX: 0`, `noSelectCallout: 0`, `touchNone: []`, `noFeedback: []`.
  - **대비 실측 (WCAG 2.1, `390×844`, `[data-garden-board]` `#2e2342` 기준) — 텍스트 3쌍 + 비텍스트 16쌍 실패**:
    - 판 vs 바깥 크림 종이 `#fffaf0`: **`14.06:1`** (정원 세계관 단절).
    - **텍스트 실패 (3쌍, `< 4.5:1`)**: ① `cell-selected-digit` (`#74d4ff` on `#585984`, `20px w=600`) = **`3.98:1` FAIL**, ② 완료 후 비활성 `numpad-digit-done-exhausted` (`#7e7095` on `#2e2342`, `18px w=700`) = **`3.23:1` FAIL** *(진행 중 다 쓴 숫자는 `#a597bf` on `#2e2342` `5.40:1`)*, ③ 완료 후 비활성 `erase-btn` (`#978b8f` on `#2e2342`, `14px w=600`) = **`4.46:1` FAIL** *(통과: `cell-given-digit` `13.31`, `cell-entered-digit` `8.78`/`7.37`, `cell-conflict-digit` `5.90`, `cell-pencil-notes-8px` 피어 위 `7.04` [단 8px 극소], `mistakes-label` `8.39`, `mistakes-value` `7.92`, `time/best/numpad/notes/erase` 활성 `13.31`, `header-new-game`/`difficulty-active`/`notes-btn-active` `9.47`)*.
    - **비텍스트 실패 (16쌍, `< 3.0:1`)**: 배경 융합 **`1.00:1`** 6쌍(`stat-pill-bg`, `time-chip-bg`, `best-chip-bg`, `difficulty-inactive-bg`, `board-bg`, `numpad-btn-bg` vs `#2e2342`), 테두리·하이라이트·패널 10쌍(`stat-pill-border` `1.67`, `mute-btn-border` `1.67`, `board-outer-border` `2.63`, `cell-3x3-border` `2.63`, `cell-thin-border` `1.37`, `cell-selected-bg` `2.21`, `cell-same-number-bg` `1.38`, `cell-peer-bg` `1.19`, `cell-conflict-bg` `1.29`, `overlay-panel-bg` `1.06`) *(통과: `overlay-panel-border` `#fff3dc` `13.31:1`)*.

- **코드 핵심 줄 번호 (`nl -ba`, `c20b2a2` 기준) 및 카피 대조**:
  - 저장·병합·리더보드: `GameRenderer.tsx:186-187` (`storageKey="best:sudoku"`), `GameSudoku.tsx:35-45` (`loadBest`, `:37` `localStorage.getItem`), `:117-119`, `:317-331` (`:324` `localStorage.setItem`), `mergeRules.ts:48` (`sudoku: 'fieldsMin'`), `leaderboard.ts` 미등재(`hasLeaderboard('sudoku') === false`).
  - 계측: `GameSudoku.tsx:17, 240` (`recordResult(storageKey.replace(/^best:/, ''), { won: true })`), `gameMeta.ts:83`, `gameStats.ts:72-84`.
  - 규칙·엔진·UI 결함 지점: `engine.ts:10-31` (`SIZE=9`, `CLUE_TARGETS={easy:43, medium:34, hard:28}`), `:56-104` (`isValidPlacement`/`setCell`/`isComplete`/`findConflicts`/`isSolved`), `:142-256` (`countSolutions`/`solve`/`generateSolution`/`makePuzzle`/`newGame`), `GameSudoku.tsx:122-151` (클라이언트 생성 effect), `:154-160` (타이머, `visibilitychange` 미구현), `:162-172` (`setAnimFor`), `:174-175` (`startNewGame`/`chooseDifficulty` UX #8 1탭 리셋), `:178-244` (`inputDigit`, `:189-197` 채워진 셀 침묵 메모 변이·`:208-211` 피어 메모 미소거·`:214-218` 오답 처리·`:234-241` 완주 및 `recordResult`·`:243` `storageKey` 의존성 누락), `:246-261` (`eraseCell`), `:263-271` (`moveSel`), `:274-307` (전역 `keydown` 가드 부재), `:333-340` (`conflicts`/`digitCounts`), `:346-361` (`difficultyBar` `32px`), `:363-378` (무테두리 `timeChip`/`bestChip`), `:380-419` (`GameShell`, `compactHeader` 미사용), `:422-486` (`sudoku-board` `role="row"` 누락·`:444-458` 3×3 경계/충돌/피어 색·`:468` `outline-none`·`:475` `8px` 메모), `:488-495` (`GameOverlay` `tone="neon"`·`36px` `New Game`), `:499-541` (`grid-cols-5 aspect-square` 패드·`36px` `Notes`/`Erase`), `isTypingTarget.ts:1-3`, `GameShell.tsx:137-214`, `GameOverlay.tsx:31-73, 185-232`, `gardenRollout.ts:36, 197-226`, `loadingBox.ts:41`.
  - **카피 ↔ 코드 대조 (규칙 모순 0건)**: `registry.ts:663-688`, `gameIntros.ts:51-52`, `objectives.ts:20`, `collections.ts:176, 194, 212`, `src/lib/measure/sudoku.ts` 모두 `9×9`·유일해 생성·Easy(43)/Medium(34)/Hard(28) 단서·메모/충돌 표시·난이도별 최고 시간 저장과 일치한다.
- **자동 게이트 현황 (`c20b2a2`)**:
  - `vitest`: `sudoku/engine.test.ts` (20), `gameStats.consistency.test.ts` (110), `strategyClaims.test.ts` (32), `trademarkNames.test.ts` (6), `gardenRollout.test.ts` (5), `mergeRules.test.ts` (8) → **181/181 통과** *(단 `GameSudoku.test.tsx` 부재)*.
  - `node scripts/checks/consistency.mjs`: `게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`.
  - `e2e/smoke.spec.ts:623-625` (`sudoku`: 보드 표시만 검증), `e2e/garden-frame.spec.ts` `[a] sudoku`: 초기 글자 대비·광고 여백만 검사해 전 해상도 폴드 절단·`ux-audit` 86건·비텍스트 16쌍·선택 숫자 `3.98:1`·키보드 `Ctrl+N` 가로채기·비중복 오답 미표시는 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`sudoku-blind-1-1222`, `sudoku-blind-2-1222`, `sudoku-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들 `sudoku-blind-1222`, PNG 보조 청크 0건·`mtime 2026-12-22T00:00:00.000Z` 통일)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫 10초 | 조작감 | 손맛 | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `sudoku-blind-1-1222` | **3.8** | 출시 불가 | 1 | 1 | 1 | 1 | 2 | 2 | 0 | 1 | 9 |
| `sudoku-blind-2-1222` | **3.4** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 7 |
| `sudoku-blind-3-1222` | **3.6** | 출시 불가 | 1 | 1 | 1 | 1 | 2 | 1 | 0 | 1 | 8 |
| **집계** | **평균 3.60** · **편차 0.4 ≤ 2.0 (3/3 전원 출시 불가 · 판독 확정)** | **출시 불가** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **중앙값 2** | **중앙값 1** | **3/3 만장일치 0** | **3/3 전원 1** | **중앙값 8** |

- **3인 공통 핵심 결함 TOP 5**:
  1. **[치명] 모바일(`360`/`390`)·데스크톱(`1440`) 전 뷰포트에서 `6~9` 키패드 및 `Notes`/`Erase` 도구바 폴드 하단 절단**: 3행 `74px` 헤더와 `5열 aspect-square` 키패드(10번째 빈칸) 때문에 모든 해상도에서 첫 화면에 핵심 조작부가 잘려 나감(`01~07`/`10~11.png`, `+61~125.3px`, `GameSudoku.tsx:363-378, 407-419, 499-541`).
  2. **[치명] 행·열·3×3 피어 하이라이트 체감 부재 · 3×3 경계선 약화 · 충돌 시 포커스 링 및 고정 숫자 구분 상실**: `bg-white/[0.06]`(`1.19:1`) 피어 음영과 `border-white/30`(`2.63:1`) 3×3 구획선이 어두운 판에 묻히고, 충돌 시 빨강 배경이 선택 셀 표시와 given `font-bold`를 지워 버림(`04`/`05`/`11.png`, `GameSudoku.tsx:444-458`).
  3. **[치명] 메모 자동 소거 미작동(R4C2/R4C8 등) · `7~8px` 극소 저가독성 · 스도쿠 보조 4종(Notes ON/OFF 표시·남은 개수·Undo/Hint·Pause) 누락**: `8px` 메모가 가독성 한계 아래이고 숫자 배치 시 동료 셀 후보 메모가 남으며, 도구바가 화면 밖으로 밀려 Notes 상태조차 보이지 않음(`02`/`06`/`11.png`, `GameSudoku.tsx:189-211, 475, 520-540`).
  4. **[치명] 크림 정원 포털 vs 다크 퍼플 네온 판 세계관 파탄 · HUD 줄바꿈 붕괴 · `GOAL` `· 👆`·3D OS 스피커·이중 테두리 마감 미흡**: `GARDEN_PAPER_BOARD` 미편입(`14.06:1`)·무테두리 칩/패드(`1.00:1`)·`New Game` 2줄 래핑·OS 이모지(`✏️`/`🔊`)가 정원 세계관과 정면 충돌(`01~12.png`, `gardenRollout.ts:36, 197-226`).
  5. **[치명] 클리어 모달 보상 빈약 · 콘페티 클리핑 · 중복 `New Game` · 다음 난이도(`Try Medium/Hard`) 성장 루프 부재**: `Solved!` 모달에 무실수/신기록 배지나 다음 난이도 유도 없이 헤더와 중복된 `36px` `New Game`만 놓이고, 콘페티가 보드 테두리에 잘리며 일간 카운트 안내와 어긋남(`08`/`09`/`12.png`, `GameSudoku.tsx:488-495`).
  - **[코드·실측 추가 확정 치명 결함]**: `ux-audit` 소형 타깃 86건(`32~39px`), WCAG 텍스트 3쌍(`3.98`/`3.23`/`4.46:1`) + 비텍스트 16쌍(`1.00~2.63:1`) 실패, 비중복 오답 파란색 유지(지속 오류 표시 0), 채워진 셀 뒤 침묵 메모 변이, UX #8 1탭 `New Game`/난이도 초기화, `visibilitychange` 타이머 미정지, 키보드 `Ctrl+N` 가로채기·`Mute` 포커스 통과·`Solved!` 뒤 `N` 변조, `outline-none` 포커스 링 0, ARIA `role="row"` 누락.

---

## 4. 장부 8항목 기준 채점 — 총합 `8 / 24`

> ※ 장부 8항목 `[1, 1, 1, 1, 2, 1, 0, 1]` = 총합 **`8 / 24`**는 3인 블라인드 각 축 중앙값 `[1, 1, 1, 1, 2, 1, 0, 1]` 및 개별 합계 중앙값(`9·7·8` → `8 / 24`)과 **100% 일치**한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`c20b2a2`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `602~613ms`·9×9 보드와 Easy/Medium/Hard 구분은 즉시 인지되나, 로드 직후 전 해상도에서 `6~9` 키패드와 `Notes`/`Erase`가 폴드 아래로 잘리고, 3행 `74px` 헤더·2줄 `New Game`·무테두리 `Time`/`Best`/패드(`1.00:1`)·`GOAL` 끝 `· 👆`가 첫인상을 깎음 (블라인드 전원 `1`). |
| 2. 조작감 | **1** | 고정 숫자 불변·셀 탭/방향키/숫자/지우기 기본 동작은 작동. 치명 감점: **`ux-audit` 86건 `<44px`**(난이도 `32px`·`Notes`/`Erase` `36px`·모바일 셀 `36~39.3px`, 모달 `New Game` `36px`), **UX #8 실패**(진행 중 `New Game`·난이도 전환 1탭 무확인 초기화), **`visibilitychange` 타이머 미정지**, **키보드 수정자/포커스/종료 가드 부재**(`Ctrl+N` Notes 가로채기·`Mute` 포커스 통과·`Solved!` 뒤 `N` 토글), `outline-none` 포커스 링 0, ARIA `role="row"` 누락, Undo/Hint/Pause·남은 개수 배지 부재 (블라인드 전원 `1`). |
| 3. 손맛 | **1** | `anim-pop`/`anim-shake`/`anim-pulse`·행/열/박스 완성 플래시·`useGameSound`·`reduced-motion` 억제(콘페티 0px·고착 0)는 구현. 감점: **비중복 오답이 1회 흔들림 후 파란색 정상 숫자로 남아 오류 체감이 끊김**, 동료 메모 자동 소거 부재·채워진 셀 위 침묵 메모 변이, `Solved!` 콘페티 테두리 클리핑·보상 연출 빈약, `reduced-motion` 정적 오답 피드백 0 (블라인드 전원 `1`). |
| 4. 읽기 쉬움 | **1** | **WCAG 텍스트 3쌍 실패**(`cell-selected-digit` `3.98:1`, 완료 후 다 쓴 패드 `3.23:1`, 완료 후 `Erase` `4.46:1`) + **비텍스트 16쌍 실패**(무테두리 칩/난이도/패드/보드 `1.00:1`, 3×3/외곽 경계 `2.63:1`, 셀 얇은 선 `1.37:1`, 피어 `1.19:1`·동일 숫자 `1.38:1`·충돌 배경 `1.29:1`·선택 배경 `2.21:1`). `8px` 극소 메모, 충돌 시 given `font-bold` 및 선택 배경 소실, 오답 포함 다 쓴 숫자 페이드 (블라인드 전원 `1`). |
| 5. 난이도 곡선 | **2** | Easy(43)·Medium(34)·Hard(28) 3단계 유일해 생성 엔진(`engine.ts:27-31, 225-256`, `engine.test.ts` 20/20 통과, 300판 기법 측정 완료)이 명확한 난이도 계단을 제공. 감점(3점 미달): 클리어 후 다음 난이도(`Try Medium/Hard`) 유도나 단계별 도전 목표/무실수 루프 연결 부재 (블라인드 중앙값 `2`). |
| 6. 다시 하고 싶음 | **1** | `best:sudoku` 난이도별 최단 시간 저장/새로고침 복원(완주 직후 `useEffect([solved])` 비동기 flush 전 판독 `storageAfterWin.bestSudoku: null`, 리로드 후 `bestTimeAfterReload: "00:01"` 복원)·`stats:sudoku` 및 `'win'` 비콘 정상. 감점: `Solved!` 모달이 `Easy · 02:18` 1줄과 중복 `New Game`만 제시해 무실수/New Best 보상·다음 난이도 승급 유도·재도전 동기가 빈약함 (블라인드 중앙값 `1`). |
| 7. 모바일 390 | **0** | **3인 만장일치 `0/3`**: `overflowX = 0`·비-API 오류 0이나, **360(`+125.3px`)·390(`+63.3px`) 모두 첫 화면에서 `6~9` 키패드와 `Notes`/`Erase` 도구바가 폴드 아래로 잘려 스크롤 없이 플레이 불가**, `ux-audit` 소형 타깃 86건(`32~39.3px`), 3행 `74px` 헤더, UX #8 오탭 위험 (블라인드 전원 `0`). |
| 8. 세계관 | **1** | 상단 R7a 크림 노을 정원 셸과 GOAL 배너는 유지되나, 내부가 `GARDEN_PAPER_BOARD` 미편입 남보라 네온 박스(`14.06:1`) + `GameOverlay tone="neon"` 이중 테두리 + OS 3D 이모지(`✏️`/`🔊`) + 1440px 좌우 암흑 공백으로 정원 세계관과 파탄 (블라인드 전원 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, 모두 엔진·저장 키·공용 셸 밖)

> **무침범·범위 경계 확인**: `src/lib/games/sudoku/engine.ts`(`SIZE=9`, `CLUE_TARGETS={easy:43,medium:34,hard:28}`, `isValidPlacement`/`setCell`/`isComplete`/`findConflicts`/`isSolved`/`countSolutions`/`solve`/`generateSolution`/`makePuzzle`/`newGame`), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 줄·키(`GameSudoku.tsx:37, 324`, `best:sudoku` `{easy,medium,hard}` JSON 형식 및 `mergeRules.ts:48` `fieldsMin`), `recordResult` 줄(`GameSudoku.tsx:240` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/`에는 수정이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] 정원 종이 판(`GARDEN_PAPER_BOARD` + `sudoku/garden.ts`) · 3×3 굵은 에스프레소 경계선 · 1행 `44px` 고정 HUD · 360/390/1440 1화면 100% 완결**
   - **코드 근거**: `gardenRollout.ts:36, 197-226` (`GARDEN_PAPER_BOARD` 미편입 → `14.06:1` 파탄), `GameSudoku.tsx:353, 363-378, 407-419, 444-458, 499-541` (전 해상도 조작부 폴드 초과 `+61~125.3px`, 3행 `74px` 헤더/`New Game` 2줄 래핑, 5열 패드 빈칸, `ux-audit` 소형 타깃 86건, WCAG 텍스트 3쌍·비텍스트 16쌍 실패, 3×3 경계선 `2.63:1`).
   - **수정 내용**: ① `sudoku`를 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 편입하고 `src/lib/games/sudoku/garden.ts` 토큰(전 텍스트 `≥4.5:1`, 전 비텍스트 `≥3.0:1`, WCAG 0실패) + 3×3 굵은 에스프레소 경계선 + 커스텀 SVG 아이콘(OS `✏️` 제거) 적용, ② `GameShell compactHeader` + `newGameVariant="ghost"`로 1행 `44px` 고정 HUD(`CLS 0px`) 구성, ③ `360`/`390`은 컴팩트 1행(또는 슬림 2행) 1~9 키패드 + 도구바(`Undo`/`Erase`/`Notes`/`Hint`/`Pause`), `1440`은 2열/균형 배치로 전 뷰포트에서 9×9 보드+키패드+도구바를 스크롤 없이 1화면 100% 수용(`clipping === 0px`, `ux-audit` 소형 타깃 0건).
   - **사전 가설 Ha**: `세계관` **+1** (`1 → 2`) · `읽기 쉬움` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`) · `모바일 390` **+2** (`0 → 2`).

2. **[Hb] 스도쿠 핵심 조작·인지 보조(피어/동일숫자/충돌/비중복 오답·동료 메모 자동 소거·가독 메모·남은 개수) · UX #8 · `visibilitychange` · 키보드/ARIA 접근성 완비**
   - **코드 근거**: `GameSudoku.tsx:154-160, 174-175, 189-222, 274-307, 333-340, 425, 433-483, 503` (피어 `1.19:1`·동일 숫자 `1.38:1` 약화, 비중복 오답 미구분, 충돌 시 포커스 링·given 볼드 소실, 동료 메모 자동 소거 미작동, 채워진 셀 뒤 침묵 메모 변이, `8px` 극소 메모, 오답 포함 다 쓴 숫자 카운트, UX #8 1탭 리셋/난이도 전환, `visibilitychange` 미정지, 키보드 수정자/포커스/종료 가드 부재·`Ctrl+N` 가로채기, `outline-none` 포커스 링 0, ARIA `role="row"`/`aria-selected`/`aria-invalid` 누락).
   - **수정 내용**: ① 선택 셀 행·열·3×3 피어 하이라이트 + 동일 숫자 강조 + 충돌 시 포커스 링·고정 숫자 볼드 보존 + 비중복 오답 시각 구분(엔진 불변, `game.solution` 대조 표시), ② 숫자 확정 시 동료 셀 메모 자동 소거 + 채워진 셀 뒤 메모 변이 차단 + 판독성 높은 메모(`≥10~11px`, `≥4.5:1`) + `Notes ON/OFF` 명확 배지 + 숫자 패드 남은 개수 배지(정확/유효 배치 기준 완료 표시), ③ `Undo` 스택·`Hint`(빈 셀 1칸 정답 공개)·`Pause`(보드 가림+타이머 정지) 및 `visibilitychange` 자동 일시정지, ④ 진행 중 `New Game`·난이도 전환 UX #8 2탭 확인, ⑤ 전역 `keydown`에 `e.ctrlKey || e.metaKey || e.altKey`·`e.isComposing`·외부 인터랙티브 포커스·`solvedRef.current` 가드 추가 + `focus-visible:ring` 복구 + ARIA `role="row"`/`role="gridcell"`/`aria-selected`/`aria-invalid` 완비 + `:243` `useCallback` `storageKey` ESLint 경고 해소.
   - **사전 가설 Hb**: `조작감` **+1** (`1 → 2`) · `손맛` **+1** (`1 → 2`).

3. **[Hc] `Solved!` 보상·성장 루프(무실수/New Best/다음 난이도 CTA) · 중복 `New Game` 정리 · `boardStretchPx === 0` · `reduced-motion`/`AudioContext` 안전**
   - **코드 근거**: `GameSudoku.tsx:488-495` (`GameOverlay` `tone="neon"` 이중 테두리·콘페티 클리핑·`36px` 중복 `New Game`·무실수/New Best/다음 난이도 유도 부재).
   - **수정 내용**: ① `GameOverlay tone="cozy" compact keepSeat quietNext`로 정원 크림 승리 카드 통일(`boardStretchPx === 0px`, 콘페티 보드 내부 수납, 이중 테두리·중복 헤더 `New Game` 충돌 정리), ② `Solved!` 모달에 난이도·소요 시간·무실수(`Flawless!`) / 신기록(`New Best!`) 배지 요약과 다음 난이도 유도 CTA(`Try Medium` / `Try Hard` — Hard에서는 `New Hard Puzzle`, 모두 `≥44px`) 제공, ③ `prefers-reduced-motion: reduce`에서 정적 오답/완료 피드백 유지·고착 `0건` 및 SPA 언마운트 시 `AudioContext`·타이머 `0` 누수 검증.
   - **사전 가설 Hc**: `다시 하고 싶음` **+1** (`1 → 2`) · `난이도 곡선` **+1** (`2 → 3`).

- **가설 총 Δ**: **+9** (장부 **`8 → 17 / 24`** 목표 `[2, 2, 2, 2, 3, 2, 2, 2]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`3.60 / 10`)** 둘 다 초과하며 목표 개선폭(**`Δ ≥ +2.5`**)을 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `sudoku` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (엔진·공용 셸·저장 키·문서·e2e diff 0)**:
   - `src/lib/games/sudoku/engine.ts`, `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 줄·키(`GameSudoku.tsx:37, 324`, `best:sudoku` `{easy,medium,hard}` JSON 형식), `recordResult` 줄(`GameSudoku.tsx:240` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 변경 **0**, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트 테스트 신규 작성 및 2방향 오답 검사 선행 (`src/components/games/GameSudoku.test.tsx`)**:
   - 현재 부재한 `GameSudoku.test.tsx`를 선행 작성해 기존 계약(고정 숫자 불변·완주 시 `best:sudoku`/`stats:sudoku` 저장·난이도별 복원)을 통과 유지하면서 새 단언(비중복 오답 시각 구분, 충돌 시 포커스·given 볼드 보존, 숫자 확정 시 동료 셀 메모 자동 소거, 채워진 셀 뒤 메모 변이 차단, `Ctrl+N`/`Mute` 포커스/`Solved!` 뒤 키보드 가드, UX #8 2탭 `New Game`/난이도 전환 확인, `visibilitychange` 일시정지, `Undo`/`Hint`/`Pause`, ARIA `role="row"`/`gridcell`, `Solved!` 다음 난이도 CTA)이 main 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/checks/consistency.mjs` 모순 0건(`GameSudoku.tsx:243` `exhaustive-deps` 경고 해소 포함), `sudoku/engine.test.ts`·`GameSudoku.test.tsx`·`strategyClaims.test.ts`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts` 통과 확인, UI·문구가 바뀐 `/sudoku` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[a] sudoku` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `sudoku/garden.ts` 전 상태 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`(WCAG 0실패, 메모 `≥10~11px`·`≥4.5:1`) + `360×740`·`390×844`·`1440×900` 전 뷰포트 1행 `44px` 고정 HUD(`CLS 0px`)·보드+키패드+도구바 1화면 100% 수용(`clipping === 0px`)·`boardStretchPx === 0px` + `node scripts/ux-audit.mjs` `/sudoku` `small: []`·`noFeedback: []` + `reduced-motion` 0고착·`AudioContext` 0누수 + 머지 후 사후 3인 역순 이중 블라인드 `Δ ≥ +2.5` · 장부 `8/24 → ≥17/24` 목표 검증.
