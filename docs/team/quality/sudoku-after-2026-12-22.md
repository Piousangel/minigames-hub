# Sudoku (`sudoku`) PR #922 사후 이중 블라인드 X/Y 채점 및 장부 실측 Δ 확정

> 단계: 사후 검증 문서 전용 PR (게임 코드·엔진·`RULES.md`·`package.json` 변경 **0**) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 리마스터 구현 PR: **PR #922** (`ca32f68843c2c9b35802d4c0e46f56477d52ef87`, `ca32f68`)
> After 실측·캡처 기준 SHA: **`ca32f68843c2c9b35802d4c0e46f56477d52ef87`** (`ca32f68`, PR #922 머지 커밋)
> Before 비교 기준 SHA: **`c20b2a2f75b27565bf9f77be583d2b3d3df6beb3`** (`c20b2a2`, PR #921, [기준 채점 보고서](sudoku-baseline-2026-12-22.md))
> 캡처 경로: `docs/team/quality/captures/sudoku/sudoku-ca32f68-after-{360,390,1440}-*.png` (12장) · 계측 로그 `docs/team/quality/captures/sudoku/sudoku-ca32f68-after-log.json` (전부 프로덕션 `out/`, `/sudoku?ref=qa`, `/api/**`·`/s/**` 차단)

---

## 1. Before (`c20b2a2`) vs After (`ca32f68`, PR #922) 실측 비교

프로덕션 정적 빌드(`pnpm build` → `out/`, 325/325 정적 페이지)를 로컬 정적 서버로 띄우고 Before(`c20b2a2`)와 동일한 1:1 조건(`360×740`·`390×844` 터치 `dpr=2`, `1440×900` 데스크톱 `dpr=1`, 정상 모션 + `390` `prefers-reduced-motion: reduce`, 고정 시드 `mulberry32(20261222)` · `Date=2026-12-22T12:00:00Z`, `scrollY = 0`, `/sudoku?ref=qa`, `/api/**`·`/s/**` 차단)에서 실측·캡처했다(`360×780` 원스크린 레이아웃 별도 병행 실측). 결정적 12장면의 해상도(`720×1480`·`780×1688`·`1440×900`)·난이도·시점(`00:00`·`01:05`·`01:21`·`01:34`·`01:42`·`02:18`)은 Before 12장과 1:1로 동일하다.

### 1-1. 레이아웃·터치·조작·대비·접근성·`reduced-motion`·자동 게이트 실측

| 항목 | Before (`c20b2a2`) | After (`ca32f68`, PR #922) | 변화·판정 |
|---|---|---|---|
| **정원 종이 판 · 3×3 경계 · 시각 위계** | `GARDEN_PAPER_BOARD` 미편입 남보라 네온 판(`14.06:1`), 3×3 경계 `border-white/30` (`2.63:1`), 피어 `1.19:1`·동일 숫자 `1.38:1`, OS `✏️` 이모지 | **`GARDEN_PAPER_BOARD` 크림 종이 정원 판 + `sudoku/garden.ts` 토큰, 3×3 굵은 에스프레소 경계 `3px`(`boxRightPx: 3, boxBottomPx: 3`, 대비 `12.19:1`) vs 1×1 선 `1px`(`4.09:1`), 피어 20칸(`#ecddb9`)·동일 숫자(`#d6e8d0`)·선택(`#fbd98b`+`3px` 링 `#9e3816`), 커스텀 SVG 도구 아이콘(`Undo`/`Notes`/`Hint`/`Erase`/`Pause`)** | **세계관·가독 위계 전면 해소** |
| **1행 `44px` HUD · `360`/`390`/`1440` 레이아웃 · `Solved!` 신장** | 전 해상도 2~3행 `74px` 헤더(`New Game` 2줄 `63~83.7×52`), 5열 패드 10번째 빈칸, 조작부 폴드 초과 `360×740` **`+125.3px`**·`390×844` **`+63.3px`**·`1440×900` **`+61px`** | **전 4뷰포트(`360×740`·`360×780`·`390×844`·`1440×900`) 1행 `44px` 고정 HUD(`headerRowCount: 1`, `headerSingleRow44px: true`, `confirmClsPx: 0`, `headerClsPx: 0`, `New` `46×44`/`64×44`), `Solved!` `boardStretchPx: 0px`, `1440×900` 2컬럼(`isTwoColumn: true`, 보드 `406×406`+우측 `284px` 조작부), 조작부 클리핑 `360×780` `0px`(하단 힌트 `+20.5px`)·`390×844` `0px`(힌트 `0px`)·`1440×900` `0px`(힌트 `0px`)** *(단 `360×740`은 키패드 2행 `+39.5px`, `1440×900` 도구바 `Notes OFF` 폭 빡빡함은 1-2·4절 참고 기록)* | **헤더·360×780·390·1440 원스크린 해소 (`360×740` `+125.3→+39.5px` 대폭 개선)** |
| **`ux-audit` (`390×844` 터치) · 가로 넘침 · 기기별 카피 분기** | `smallTotal: 86`(난이도 `32px` 3건·셀 `39×39` 81건·`Notes`/`Erase` `36px` 2건, 모달 `New Game` `36px`), `overflowX: 0`, `noFeedback: []` | **`smallTotal: 0` (`86 → 0`), `overflowX: 0`, `noFeedback: []`, `zoomInputs: []`, `noSelectCallout: 0`, `touchNone: []`, 모바일(`360×740`·`360×780`·`390×844`) 4상태 가시 `Click`/`Space` `0건`, 데스크톱(`1440×900`) 4상태 가시 `Tap` `0건`** *(9×9 `<div role="gridcell">` 물리 셀 크기 `360`: `30.7×30.7px`, `390`: `34.2×34.2px`, `1440`: `44.4×44.4px`)* | **터치 타깃 86→0 · 기기별 카피 분기 0오류** |
| **오답·충돌·메모·보조 도구 (`Undo`/`Hint`/`Pause`/남은 개수)** | 비중복 오답 파란색 유지(`hasRedConflictClass: false`), 충돌 시 given 볼드·선택 배경 소실, 동료 메모 자동 소거 미작동, `8px` 극소 메모, 채워진 셀 뒤 침묵 메모 변이, 오답 포함 다 쓴 숫자 카운트, `Undo`/`Hint`/`Pause` 부재 | **비중복 오답 즉시 오류(`data-error="true"`, `aria-invalid="true"`, 비색각 점) + 동료 메모 보존(`peerNotesPreserved: true`) + 남은 개수 미감소(`remainingUnchangedOnWrong: true`), 중복 충돌 시 선택 링·given `fontWeight: 800` 보존, 정답 시 동료 메모 자동 소거(`GameSudoku.tsx:661`, `peerNoteCleared: true`, 비동료 메모 보존), `10px`(데스크톱 `11px`) 메모, 채워진 셀 뒤 메모 변이 차단(`blockedNotesBehindFilledCell: true`), `Undo` 복원·`Hint`·`Pause` 커튼·남은 개수 배지(`✓`) 전항 PASS** | **스도쿠 핵심 인지·조작 결함 전면 해소** |
| **UX #8 · `visibilitychange` · 키보드/ARIA · `500ms` 가드 · `AudioContext`** | `New Game`/난이도 1탭 무확인 초기화, `visibilitychange` 미정지, `Ctrl+N` Notes 가로채기·`Mute` 포커스 통과·`Solved!` 뒤 `N` 변조, `outline-none` 포커스 링 0, ARIA `rowCount: 0`·`tabbableCellCount: 81` | **UX #8 2탭 `New`/난이도 확인(`confirmClsPx: 0`), `Pause` 및 `visibilitychange` 타이머 정지·Resume 연속성 PASS(`pauseResumeDeltaSec: 1`, `hiddenResumeDeltaSec: 1`, 이중 누적 `0`), `Ctrl+N`/`Alt+N`·`Mute` 포커스·`Solved!` 뒤 키보드 차단 PASS, 셀/버튼 `:focus-visible` 링 PASS, ARIA `role="grid"`/`rowCount: 9`/`gridcellCount: 81`/`tabbableCellCount: 1`(Pause·Solved `0`), `500ms` 오버레이 compat-click 가드 PASS(`immediateClickDtMs: 43ms` 차단→550ms 후 `Medium` 전환), SPA 언마운트 `AudioContext` `1/1 close`(`zeroLeak: true`)** | **조작 안전·타이머·접근성·메모리 전항 PASS** |
| **WCAG 2.1 대비 (`390×844` DOM 실측) & `reduced-motion`** | 텍스트 **3쌍 실패**(`3.98`/`3.23`/`4.46:1`), 비텍스트 **16쌍 실패**(`1.00~2.63:1`), `reduced-motion` 정적 오답 피드백 0 | **텍스트 39쌍 `0실패`(최저 `5.11:1` `solved-next-cta` `#fff3dc`/`#b3431f`, `solved-goal-hint` `6.16:1`, `cell-selected-user-digit` `6.52:1`, `cell-error-user-digit` `6.96:1`, `cell-conflict-given-digit` `8.09:1`, `numpad-done-digit` `8.58:1`, `tool-erase-disabled` `7.91:1`), 비텍스트 10쌍 `0실패`(최저 `4.09:1` `cell-thin-border`, 3×3 경계 `12.19:1`, 선택 링 `5.08~5.53:1`), `reduced-motion` 애니메이션 `none`·콘페티 `0px`·고착 `0건`·정적 오답 표시 유지(`staticErrorVisible: true`)** | **WCAG 텍스트 3→0 · 비텍스트 16→0 완전 해소** |
| **자동 게이트 (`build`·`vitest`·`typecheck`·`lint`)** | `vitest` 181/181(`GameSudoku.test.tsx`·`garden.test.ts` 부재), `GameSudoku.tsx:243` `exhaustive-deps` 경고 | **`pnpm build`(325/325, Sudoku ESLint 경고 0) · `vitest` 8스위트 195/195(`sudoku/engine` 20 + `sudoku/garden` 7 + `GameSudoku` 7 + `gardenRollout` 5 + `gameStats.consistency` 110 + `strategyClaims` 32 + `trademarkNames` 6 + `mergeRules` 8) · `pnpm typecheck` · `pnpm lint` · `pnpm check:docs` · `metrics-unscored-rank.test.mjs` 전항 통과** | **전항 통과** |

### 1-2. 자연 플레이 4판 및 핵심 기능 프로브 실측 (`ca32f68`, 프로덕션 `out/`, `/sudoku?ref=qa`, `/api/**`·`/s/**` 차단)

| 판 ID | 뷰포트·입력 | 첫 준비(ms) | 실측 시나리오 | `best:sudoku` / `stats:sudoku` | `/api/hit` 이벤트 | 비-API 콘솔/페이지 오류 | 특수 검증 |
|---|---|---:|---|---|---|---|---|
| `nat-390-g1-touch-full-solve-reload` | `390×844` 터치 | 759 | Easy(43단서) 3×3 경계·고정 숫자 불변·피어/동일 숫자·Notes·비중복 오답·채워진 셀 메모 차단·중복 충돌·Undo·정답 동료 메모 소거·Hint·완주·리로드 복원 | `"{\"easy\":2}"` / `"{\"plays\":1,\"wins\":1}"` → 리로드 `bestTimeAfterReload: "00:02"` | `pageview, view, win, next_show, dwell×2, pageview, view` | 0 / 0 *(차단 12건)* | `boxRightPx: 3`/`boxBottomPx: 3`, `peerCount: 20`/`sameNumberCount: 4`, `fontSizePx: 10`, 비중복 오답 `dataError: true`·`ariaInvalid: true`·`hasColorblindDot: true`·`peerNotesPreserved: true`(`"26"`)·`remainingUnchangedOnWrong: true`, `blockedNotesBehindFilledCell: true`, 중복 충돌 `givenFontWeight: 800`·선택 링 보존, `undoRestoredEmpty: true`, 정답 시 `peerNoteCleared: true`·비동료 메모 보존·`remainingDecremented: true`, `hintWorked: true`, `boardStretchDeltaPx: 0` (`314→314`), `notesBlockedBehindSolved: true` |
| `nat-390-g2-ux8-pause-visibility-mute-audio` | `390×844` 터치 | 747 | 진행 중 `New`/난이도 2탭 확인·Pause/Resume·`visibilitychange` 자동 일시정지·Mute·SPA 언마운트 `AudioContext` 정리 | — | `pageview, view, dwell×2, pageview` | 0 / 0 *(차단 9건)* | **UX #8 PASS**(`New` 1탭 확인 바 노출·셀 보존·Cancel 닫힘·2탭 리셋, `Hard` 1탭 43단서 유지→2탭 28단서 전환), **Pause/Resume PASS**(`00:01→00:01` 정지→재개 `00:02`, `pauseResumeDeltaSec: 1`, `noDoubleAccumulation: true`), **`visibilitychange` PASS**(`curtainOnHidden: true`, `00:02→00:02` 정지→재개 `00:03`, `hiddenResumeDeltaSec: 1`, `noDoubleAccumulation: true`), Mute `"1"→"0"`, **`AudioContext` `1/1 close` (`zeroLeak: true`)** |
| `nat-1440-g3-keyboard-focusguard-aria-compat` | `1440×900` 키보드 | 744 | 방향키·숫자/`Backspace`·`Ctrl+N`/`Alt+N`·`Mute` 포커스 가드·`:focus-visible`·ARIA·`Escape` 재개·`500ms` 오버레이 compat-click 가드 | — | `pageview, view, next_seen, win, next_show` | 0 / 0 *(차단 7건)* | 셀·`Notes` 버튼 `:focus-visible` 링 확인(`hasVisibleRing: true`), `ctrlNBlocked: true`·`altNBlocked: true`, `Mute` 포커스 중 `4`/`N`/`P` 차단 PASS, ARIA `boardRole: "grid"`·`rowCount: 9`·`gridcellCount: 81`·`selectedCount: 1`·`invalidCount: 1`·`readonlyCount: 43`·`tabbableCellCount: 1`(Pause/Solved `0`), `resumedByEscape: true`, **`500ms` compat-click 가드 PASS**(`immediateClickDtMs: 43ms` 차단→550ms 후 클릭 시 `Medium` 전환) |
| `nat-390-g4-reduced-motion` | `390×844` 터치 (`reduce`) | — | `prefers-reduced-motion: reduce` 오답 입력 및 완주 모달 | — | `pageview, view, win, next_show` | 0 / 0 *(차단 6건)* | `boardAnimName: "none"`, `wrongEntryAnimClass: ""`, `wrongEntryAnimName: "none"`, **`staticErrorVisible: true`**, `canvasCount: 1`, `confettiDrawnPixels: 0`, `stuckAnimFloatCount: 0` |

- **불변 경계 확인**: 4판 전 판 비-API 콘솔·페이지 오류 **0/0**, `overflowX = 0`, 기존 저장 형식(`best:sudoku` `{easy,medium,hard}` JSON, `stats:sudoku` `{"plays":1,"wins":1}`, `recordResult` `GameSudoku.tsx:697`) 및 엔진(`src/lib/games/sudoku/engine.ts`) 불변, 새 `localStorage` 키 **0개**다.
- **실측 참고 2건 (후속 S 폴리시 PR 해결 예정)**:
  1. **`360×740` 초소형 모바일 키패드 2행 폴드 걸침 (`GameSudoku.tsx:1073`)**: `360×780`에서는 조작부 전부가 1화면 수용(`controlsBottomOverFold: 0px`, 하단 힌트만 `+20.5px`)되나, Before `01.png`/`02.png`와 동일한 `360×740` 높이에서는 키패드 2행(`6~9`·`Erase`, `padGroup.bottom = 779.5`)이 **`+39.5px`** 폴드 아래로 걸린다(Before `+125.3px` 대비 대폭 개선; `390×844`·`1440×900`은 조작부·힌트 모두 `0px`).
  2. **`1440×900` 데스크톱 도구바 `Notes OFF` 버튼 폭 빡빡함 (`GameSudoku.tsx:1385-1427`)**: 우측 조작 컬럼(폭 `284px`, 3열 균등 분할 각 `~91px`)의 `Notes OFF` 버튼 내부(연필 아이콘+`Notes`+`OFF` 배지)가 `px-2` 안에서 좌우 테두리에 밀착해 `truncatedVisible: ["NotesOFF"]`(`scrollWidth > clientWidth`)가 검출됐다.

### 1-3. 결정적 장면 캡처 12장 (Before `c20b2a2` 12장면과 1:1 대응)

| 번호 (`01`~`12`) | 파일 접미사 (`sudoku-ca32f68-after-*.png`) | 뷰포트 (PNG 픽셀) | 바이트 (청크) | 보드 크기 · 헤더 · 조작부 폴드 초과 | 장면 요약 (`scrollY=0`, `overflowX=0`, `headerRowCount=1`) |
|---:|---|---|---:|---|---|
| `01` | `360-1first` | `360×740` (`720×1480`) | `121,891` (`IHDR/IDAT/IEND`) | 보드 `282×282` (셀 `30.7×30.7`) · 헤더 `328×44` · **`+39.5px`** *(360×780 `0px`)* | 소형 모바일 첫 화면 (Easy `00:00`, 정원 종이 판·1행 `44px` HUD·도구바·키패드 1행 가시, 2행 `+39.5px` 걸침) |
| `02` | `360-2play-det` | `360×740` (`720×1480`) | `129,312` (`IHDR/IDAT/IEND`) | 보드 `282×282` · 헤더 `328×44` · **`+39.5px`** | 소형 모바일 진행 중 (`01:42`, `Mistakes 1`, 중복 충돌 선택 링/given 볼드 보존·동료 메모 `1` 자동 소거·다 쓴 숫자 `1 ✓`) |
| `03` | `390-1first` | `390×844` (`780×1688`) | `141,484` (`IHDR/IDAT/IEND`) | 보드 `314×314` (셀 `34.2×34.2`) · 헤더 `358×44` · **`0px`** (힌트 `0px`) | 모바일 390 첫 화면 (정원 종이 판·3×3 `3px` 경계·1행 HUD·도구바·5×2 키패드+`Erase`·모바일 `Tap` 힌트 1화면 완결) |
| `04` | `390-2select-det` | `390×844` (`780×1688`) | `145,740` (`IHDR/IDAT/IEND`) | 보드 `314×314` · 헤더 `358×44` · **`0px`** | 모바일 390 셀 선택 (`01:05`, `(0,4)=5` 선택 링·20칸 피어 음영·동일 숫자 `5` 민트 강조·완료 숫자 `1 ✓` 디밍) |
| `05` | `390-3conflict-det` | `390×844` (`780×1688`) | `144,375` (`IHDR/IDAT/IEND`) | 보드 `314×314` · 헤더 `358×44` · **`0px`** | 모바일 390 행 중복 충돌 (`01:34`, `Mistakes 1`, `(4,1)=4` 선택 링·우상단 비색각 점·충돌 given `(4,0)` `800` 볼드 유지) |
| `06` | `390-4notes-det` | `390×844` (`780×1688`) | `147,603` (`IHDR/IDAT/IEND`) | 보드 `314×314` · 헤더 `358×44` · **`0px`** | 모바일 390 Notes 모드 활성 (`01:21`, 녹색 `Notes ON` 배지·`10px` 후보 숫자·동기화 `Notes ON` 힌트) |
| `07` | `390-5hard-det` | `390×844` (`780×1688`) | `140,767` (`IHDR/IDAT/IEND`) | 보드 `314×314` · 헤더 `358×44` · **`0px`** | 모바일 390 Hard 난이도 전환 (28단서·테라코타 활성 세그먼트·숫자별 남은 개수 배지) |
| `08` | `390-6solved-det` | `390×844` (`780×1688`) | `196,260` (`IHDR/IDAT/IEND`) | 보드 `314×314` (**`boardStretchPx: 0px`**) · 헤더 `358×44` · **`0px`** | 모바일 390 `Solved!` 승리 모달 (`02:18`, `Flawless · 0 mistakes`·`New best!` 배지·`Try Medium`+`Play Easy again`·콘페티 수납) |
| `09` | `390-7reduced-det` | `390×844` (`780×1688`) | `193,297` (`IHDR/IDAT/IEND`) | 보드 `314×314` (**`boardStretchPx: 0px`**) · 헤더 `358×44` · **`0px`** | 모바일 390 `prefers-reduced-motion: reduce` `Solved!` 모달 (콘페티 `0px`·애니메이션 0고착) |
| `10` | `1440-1first` | `1440×900` (`1440×900`) | `124,418` (`IHDR/IDAT/IEND`) | 보드 `406×406` (셀 `44.4×44.4`) · 헤더 `736×44` · 2컬럼 · **`0px`** | 데스크톱 첫 화면 (정원 종이 판·2컬럼 배치·3×3 패드+전폭 `Erase`·`Keyboard shortcuts` 카드·데스크톱 `Click` 힌트) |
| `11` | `1440-2play-det` | `1440×900` (`1440×900`) | `129,030` (`IHDR/IDAT/IEND`) | 보드 `406×406` · 헤더 `736×44` · 2컬럼 · **`0px`** | 데스크톱 진행 중 (`01:42`, 충돌 선택 링/given 볼드·동료 메모 `1` 자동 소거·`1 ✓` 완료·`4` 일치 강조) |
| `12` | `1440-3solved-det` | `1440×900` (`1440×900`) | `161,838` (`IHDR/IDAT/IEND`) | 보드 `406×406` (**`boardStretchPx: 0px`**) · 헤더 `736×44` · **`0px`** | 데스크톱 `Solved!` 모달 (정원 `cozy` 카드·`Flawless`/`New best!`·`Try Medium`·헤더 `New` 비활성 분리) |

---

## 2. 순서반전 이중 블라인드 X/Y 3인 확정 집계 (D-1210-07 정본)

작성·구현 세션과 분리된 **신규 독립 블라인드 리뷰어 3명**에게 중립 파일명(`01.png`~`12.png`)·PNG 메타 청크 0(`IHDR`/`IDAT`/`IEND`만 유지)·동일 `mtime`(`2026-12-22T00:00:00.000Z`)·12/12 해상도 일치 및 12/12 SHA-256 대칭 교차 일치(`bundle-ab/X === bundle-ba/Y`, `bundle-ab/Y === bundle-ba/X`) 검증을 거친 순서반전 X/Y 번들(`sudoku-xy-blind-1222`: `bundle-ab` `X=Before, Y=After` / `bundle-ba` `X=After, Y=Before`)만 전달해 단독 비교 채점한 결과다.

| 리뷰어 | 번들(순서) | 원본 승자 | After (/10) | Before (/10) | 페어 Δ (/10) | After 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | Before 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | 8축 Δ |
|---|---|---|---:|---:|---:|---|---|---:|
| `sudoku-xy-1-1222` | `bundle-ab` (X=Before `c20b2a2`, Y=After `ca32f68`) | **Y (After)** | **7.3** | 3.2 | **+4.1** | `2 · 2 · 2 · 2 · 2 · 2 · 1 · 3` = **16** | `1 · 0 · 1 · 1 · 1 · 1 · 0 · 0` = **5** | **+11** |
| `sudoku-xy-2-1222` | `bundle-ba` (X=After `ca32f68`, Y=Before `c20b2a2` · 순서반전) | **X (After)** | **7.3** | 4.0 | **+3.3** | `2 · 2 · 2 · 3 · 2 · 2 · 1 · 3` = **17** | `1 · 1 · 1 · 1 · 1 · 1 · 0 · 0` = **6** | **+11** |
| `sudoku-xy-3-1222` | `bundle-ab` (X=Before `c20b2a2`, Y=After `ca32f68`) | **Y (After)** | **7.6** | 3.8 | **+3.8** | `2 · 2 · 2 · 3 · 3 · 2 · 1 · 3` = **18** | `1 · 1 · 1 · 1 · 2 · 1 · 0 · 0` = **7** | **+11** |
| **확정 집계** | **순서반전 포함 3/3 만장일치 (13연속 전원일치 · 3인 전원 정확히 `+11/24` 격차)** | **3/3 After 승** | **평균 7.40** *(편차 0.3 ≤ 2.0)* | **평균 3.67** *(편차 0.8 ≤ 2.0)* | **+3.73** *(기준 단독 3.60 대비 +3.80)* | **각 축 중앙값 합계 17 / 24** (`2·2·2·3·2·2·1·3`, **개별 합계 `16·17·18` 중앙값 17/24 완전 일치**) | **각 축 중앙값 합계 6 / 24** (`1·1·1·1·1·1·0·0`, **개별 합계 `5·6·7` 중앙값 6/24 완전 일치**) | **+11 (3/3 전원 +11)** |

- **산술 교차 검산**:
  - After 평균: `(7.3 + 7.3 + 7.6) / 3 = 22.2 / 3 = 7.40 / 10.0` (편차 `7.6 - 7.3 = 0.3 ≤ 2.0`)
  - Before 평균: `(3.2 + 4.0 + 3.8) / 3 = 11.0 / 3 = 3.67 / 10.0` (편차 `4.0 - 3.2 = 0.8 ≤ 2.0`)
  - 페어 평균 Δ: `(4.1 + 3.3 + 3.8) / 3 = 11.2 / 3 = +3.73` (PR #921 기준 단독 `3.60` 대비 `7.40 - 3.60 = +3.80`)
- **D-1210-07 판정**: **통과 확정** — After 평균 **`7.40 / 10.0`**이 같은 회차 Before 평균(**`3.67 / 10.0`**, 페어 Δ **`+3.73`**) 및 기준 채점 단독 전 점수(**`3.60 / 10.0`**, Δ **`+3.80`**)를 모두 목표 개선폭(`Δ ≥ +2.5`) 이상으로 크게 초과했으며, 3인 편차 `0.3 ≤ 2.0`, 순서반전(`bundle-ba`) 포함 **3/3 만장일치 After(PR #922) 승(13연속 전원일치)**이다.

---

## 3. 사전 가설 (`Ha · Hb · Hc`) 실측 Δ 비교 및 장부 갱신 (`8 / 24 → 17 / 24`)

> **총괄 및 산술 정합**: 장부 8축은 **각 축 중앙값 `[2, 2, 2, 3, 2, 2, 1, 3]` = 합계 `17 / 24`**(개별 리뷰어 합계 `16·17·18`의 중앙값 `17 / 24`와 100% 일치, `읽기 쉬움`·`세계관` 2축 만점 **`3/3`**)로 확정해 기존 기준 장부(PR #921, `c20b2a2`) **`8 / 24`**(`[1, 1, 1, 1, 2, 1, 0, 1]`) 대비 **실제 장부 Δ `+9`**(사전 가설 **Δ `+9`**, 목표 `8 → 17/24` 정확히 달성 · X/Y Before 중앙값 `6/24` 대비 **Δ `+11`**)을 산술 100% 일치시킨다. X/Y 페어 기준으로는 **8개 가설 축 전원 3/3 만장일치 상향**했으며, 장부 축별로는 `세계관`(+2)·`읽기 쉬움`(+2) 초과 달성이 `모바일 390`(+1, 목표 +2 부분 미달)·`난이도 곡선`(0, 기준 `2` 유지로 3점 보류) 미달분을 상쇄해 총합 정확히 목표 **`17 / 24`**에 도달했다.

| 가설 | 대상 축 (사전 가설) | 기준 장부 (PR #921) | 사후 장부 (PR #922) | 장부 실측 Δ | 블라인드 페어 3인 (Before → After) | 판정 및 근거 |
|---|---|---:|---:|---:|---|---|
| **Ha** | 세계관 (+1) | 1 | **3** | **+2 (초과 달성·만점)** | `0→3`, `0→3`, `0→3` (3/3 상향, 만장일치 만점 `3`) | **초과 달성 (+2, 만점 `3/3`)** — `GARDEN_PAPER_BOARD` 크림 종이 정원 판 + 3×3 에스프레소 경계선 + 커스텀 SVG 도구 아이콘 + `GameOverlay tone="cozy"` |
| **Ha** | 읽기 쉬움 (+1) | 1 | **3** | **+2 (초과 달성·만점)** | `1→2`, `1→3`, `1→3` (3/3 상향, 중앙값 만점 `3`) | **초과 달성 (+2, 만점 `3/3`)** — WCAG 2.1 DOM 실측 텍스트 39쌍 `0실패`(최저 `5.11:1`)·비텍스트 10쌍 `0실패`(최저 `4.09:1`, 3×3 경계 `12.19:1`), 피어 20칸·동일 숫자 민트·선택 링·충돌 given `800` 볼드 보존·비중복 오답 즉시 오류 및 비색각 점·`10~11px` 메모·남은 개수 배지 |
| **Ha** | 첫 10초 (+1) | 1 | **2** | **+1** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성** — 1행 `44px` 고정 HUD(`CLS 0px`), 3×3 명확한 구획·난이도 세그먼트·`390`/`1440` 1화면 완결 *(360×740 키패드 2행 `+39.5px` 및 데스크톱 `Notes OFF` 폭 빡빡함으로 3점 보류)* |
| **Ha** | 모바일 390 (+2) | 0 | **1** | **+1 (부분 달성 · 목표 +2 미달)** | `0→1`, `0→1`, `0→1` (3/3 상향, 만장일치 `1`) | **부분 달성 (+1, 목표 `+2` 미달)** — `390×844`·`360×780` 조작부 클리핑 `0px`, `ux-audit` `smallTotal` `86→0`, 1행 `44px` HUD, 모바일 `Click`/`Space` `0건`, `boardStretchPx: 0px` 해소했으나, **`360×740`(`01.png`/`02.png`) 키패드 2행(`6~9`·`Erase`) `+39.5px` 하단 잘림**을 3인 전원이 지적해 `1`점 보류(후속 S 폴리시로 `360×740` 0px 해결 예정) |
| **Hb** | 조작감 (+1) | 1 | **2** | **+1** | `0→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성** — `Undo`/`Notes ON·OFF`/`Hint`/`Pause` 추가, UX #8 2탭 `New`/난이도 확인, `visibilitychange`/Pause 타이머 정지(이중 누적 0), `Ctrl+N`/`Mute` 포커스/`Solved!` 키보드 가드, `:focus-visible`, ARIA `grid`/`9 row`/`81 gridcell`·roving `tabIndex`, `500ms` compat-click 가드 전항 PASS *(숫자 우선 잠금·데스크톱 `Notes OFF` 폭 협소로 3점 보류)* |
| **Hb** | 손맛 (+1) | 1 | **2** | **+1** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성** — 비중복 오답 즉시 오류+동료 메모 보존, 정답 시 동료 메모 자동 소거, 채워진 셀 뒤 메모 변이 차단, `Solved!` 콘페티 내부 수납·`reduced-motion` 0고착/정적 오류 유지, `AudioContext` `1/1 close` |
| **Hc** | 다시 하고 싶음 (+1) | 1 | **2** | **+1** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성** — `Solved!` 정원 `cozy` 카드에 `Flawless · 0 mistakes`·`New best!` 배지, `Try Medium`/`Play Easy again` CTA 분리, `best:sudoku`/`stats:sudoku`/`'win'` 비콘 정상 *(완료 후 보드 복기/공유/누적 통계 부재로 3점 보류)* |
| **Hc** | 난이도 곡선 (+1) | 2 | **2** | **0 (장부 3점 보류)** | `1→2`, `1→2`, `2→3` (3/3 페어 상향, 중앙값 `2`) | **장부 3점 보류** — 블라인드 페어에서는 `Try Medium` 승격 유도·28단서 Hard 시각 위계 개선으로 3/3 상향했으나 기존 기준 장부가 이미 `2`였고 사후 중앙값이 `2`에 머물러 목표 `2→3` 미달 |
| **합계** | **8축 총합** | **8 / 24** | **17 / 24** | **+9** *(가설 +9)* | **각 축 중앙값 `17/24` (개별 `16·17·18` 중앙값 `17/24`, X/Y Before 중앙값 `6/24` Δ `+11`)** | **목표 `17/24` 정확히 달성 (`세계관`·`읽기 쉬움` 만점 `3/3` 초과 달성 · 페어 8축 전원 3/3 상향)** |

---

## 4. 승자(After) 3인 공통 잔존 약점 TOP 3 및 실측 참고 2건 (후속 S 폴리시 후보)

이번 사후 채점은 **통과·확정(`7.40/10.0`, 페어 Δ `+3.73`, 13연속 3/3 전원일치, 3인 전원 `+11/24` 격차, 장부 `17/24`)**이며, 독립 블라인드 리뷰어 3명이 공통으로 지적한 TOP 3과 실측 참고 2건은 후속 소규모(S) 폴리시 PR에서 해결할 예정이다(본 PR은 문서 전용, 코드 수정 0).

1. **`360×740` 초소형 모바일 키패드 2행(`6~9`·`Erase`) 하단 잘림 (`01.png`/`02.png`, `GameSudoku.tsx:1073`)**: `360×780`(`controlsBottomOverFold: 0px`)·`390×844`(`0px`)·`1440×900`(`0px`)에서는 조작부 전체가 1화면 안에 들어오나, `360×740` 높이에서는 키패드 2행(`6~9`·`Erase`)이 **`+39.5px`** 폴드 아래로 잘린다(3인 전원 `모바일 390` `1`점 보류의 직접 원인). 후속 S 폴리시에서 `360px` 미만 높이/폭 브레이크포인트의 보드 상한 및 수직 간격을 미세 축소해 `360×740`에서도 `0px` 원스크린을 달성할 예정이다.
2. **데스크톱 `Notes OFF` 버튼 아이콘 밀착 · 중복 단축키 안내 · 비활성 스타일 불일치 · 공용 셸 OS 스피커 (`10~12.png`, `GameSudoku.tsx:1385-1427, 1519-1531`)**: `1440×900` 우측 도구바(폭 `284px`, 3열 각 `~91px`)에서 `Notes OFF` 버튼 내부 연필 아이콘·배지가 테두리에 밀착해 `truncatedVisible: ["NotesOFF"]`가 검출됐으며, 우측 `Keyboard shortcuts` 카드와 하단 1줄 단축키 힌트가 중복되고, 완료 후 헤더 `New` 버튼 점선 테두리가 다른 비활성 버튼과 스타일이 다르며, 공용 `GameShell` 헤더의 OS 3D 스피커 이모지(공용 셸 무침범 범위)가 함께 지적됐다.
3. **선택 셀(`r4c4`) 메모 상단 테두리 밀착 및 완료 후 복기/공유/숫자 우선 잠금 부재 (`06·08·12.png`, `GameSudoku.tsx:1229-1231`)**: 선택 셀 내부 `3px` 인셋 링과 `p-[1px]` `cell-notes` 그리드가 겹쳐 상단 후보 숫자(`1 2 3`)가 링 테두리에 밀착되며, 완료 모달에서 완성 보드 복기(`View board`)/결과 공유 및 플레이 중 숫자 우선 잠금(digit-first input) 편의 기능이 부재하다.
