# Nonogram (`nonogram`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`a1ce56831c0edd7de09830842db1e2fa5a10ac84`** (`a1ce568`, 측정 시점 `origin/main` head)
> 캡처 경로: `docs/team/quality/captures/nonogram/01.png` ~ `12.png` (12장) · 계측 로그 `docs/team/quality/captures/nonogram/nonogram-a1ce568-before-log.json` (전부 `?ref=qa`, `/api/**`·`/s/**` 차단)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-21.md` ~ `2026-12-23.md`)**: `nonogram`은 `12-21` **34위(`1명/1건`)**, `12-22` **35위(`1명/1건`)**, `12-23` **35위(`1명/1건`)**를 기록했으며, 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 3일 지표(`2026-12-21` ~ `2026-12-23`) 모두 상위 10 표 미등재(14일 누적 `1명/1건`).
- **기준값 판정**: `view 1`, `n = 1 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측 확인 (정상)**: `src/components/games/GameNonogram.tsx:22, 169-175`에서 완주(`isSolved(next)`) 시 `recordResult(storageKey.replace(/^best:/, ''), { won: true })`(`:174`)를 호출해 `stats:nonogram` (`{"plays":1,"wins":1}`) 및 `/api/hit` `'win'` 비콘을 정상 송신한다(`src/lib/games/gameMeta.ts:89` 비-endless 규약 적합, `src/lib/gameStats.ts:72-84`). 자연 플레이 3판 전원(`nat-390-g1`, `nat-390-g2`, `nat-1440-g3`)에서 `'win'`·`'next_show'` 비콘과 `stats:nonogram`·`best:nonogram` 저장이 실측 확인됨.

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성 프로브 요약 (`a1ce568`, 프로덕션 `out/`)

- **자연 플레이 3판** (`Math.random`·`Date.now`·정상 모션 그대로, `/nonogram?ref=qa`, `/api/**`·`/s/**` 차단):

| 판 ID | 뷰포트·입력 | 첫 준비(ms) | 실측 시나리오 | `best:nonogram` / `stats:nonogram` | `/api/hit` 이벤트 | 비-API 콘솔/페이지 오류 | 특수 검증 |
|---|---|---:|---|---|---|---|---|
| `nat-390-g1-touch-easy-solve-reload` | `390×844` 터치 | 604 | Easy 5×5 오답 1칸 채움 → `Check` (`wrongCountOnCheck: 1`, `Checks 1`) → 정답 수정·완주 → 새로고침 복원 | `{"easy":1}` (리로드 후 `00:01` 복원) / `{"plays":1,"wins":1}` | `pageview, view, win, next_show, dwell×2, pageview, view` | 0 / 0 *(차단 제외)* | `best:nonogram`·`stats:nonogram` 즉시/정착 저장 및 리로드 복원 정상; 단 `Check` 직후 오답 표식이 순수 빨간 배경뿐이며 비색각 기호·`aria-invalid` 전무 |
| `nat-390-g2-touch-hard-10x10-solve` | `390×844` 터치 | 601 | `Hard 10×10` 전환(생성 `69ms`) → Mark 모드 X 배치 → Fill 모드 전환 후 10×10 완주 | `{"hard":0}` / `{"plays":1,"wins":1}` | `pageview, view, win, next_show` | 0 / 0 *(차단 제외)* | 10×10 유일해 생성(`69ms`) 및 X 마크 무영향 완주 정상; 단 모바일 셀 크기 `28.3×28.3px`(360px `25.3×25.3px`)로 100칸 전부 `<44px` |
| `nat-1440-g3-desktop-easy-solve` | `1440×900` 마우스 | 604 | Easy 5×5 마우스 클릭 완주 | `{"easy":0}` / `{"plays":1,"wins":1}` | `pageview, view, win, next_show` | 0 / 0 *(차단 제외)* | 완주·저장·비콘 정상; 단 `Solved!` 오버레이가 완성 보드를 블러로 덮어 결과 그림 확인 불가 |

- **조작·접근성·생명주기 프로브 (`390×844` 터치 + `1440×900` 데스크톱)**:
  - **키보드·ARIA·우클릭·드래그·애니메이션 (`1440×900`)**:
    - **키보드 조작 완전 불가**: 셀 버튼이 `onPointerDown` 전용(`GameNonogram.tsx:509`)이고 `onClick`·`onKeyDown`이 전무해, 셀 `(0,0)` 포커스 후 `Enter`(`enterActivatedCell: false`)·`Space`(`spaceActivatedCell: false`) 모두 무반응. `ArrowRight`(`arrowRightMovedFocus: false`, 포커스 `"0,0"` 고착)·`X`(`xKeyToggledMarkMode: false`) 등 방향키·단축키가 0건이며, `outline-none`(`:512`)에 `focus-visible:ring`이 없어 포커스 링이 `outlineStyle: "none", boxShadow: "none"`으로 완전히 보이지 않음.
    - **ARIA `role="grid"` 규격 위반**: `nonogram-board`는 `role="grid"`(`:435`)이나 행 래퍼 `RowFragment`(`:473, 544-546`)가 React Fragment `<>`라 **`role="row"` `0`건**(`gridcellRoleCount: 25`, `tabbableCellCount: 25` roving `tabIndex` 부재, `anyAriaSelected: false`, `anyAriaInvalid: false`).
    - **우클릭 오동작 및 데드 코드**: `onCellPointerDown`(`:186-209`)이 `e.button`을 검사하지 않아 Fill 모드에서 우클릭 시 X 마크 대신 셀이 **채워짐**(`valAfterRightClickInFillMode: "filled"`). `toggleMode`(`:133-139`)는 미사용 데드 코드로 빌드 시 ESLint 경고(`@typescript-eslint/no-unused-vars`) 발생.
    - **드래그 페인트·팝 애니메이션 결함**: 마우스 드래그 채우기(`dragFillRow1: ["filled","filled","filled","filled","empty"]`)·X 마크 드래그(`dragMarkRow2: ["marked","marked"]`)는 동작하나, `nono-cell-fill` 팝 애니메이션(`:54, 514-519`)이 `bg-accent`가 없는 빈 `<span>`(`backgroundColor: "rgba(0, 0, 0, 0)"`, `hasChildContent: false`)에 적용되어 **시각적으로 100% 무효**(`isVisuallyInvisibleEmptySpan: true`).
    - **편의 도구·힌트·`Check` 피드백 공백**: `Undo`·`Hint`·`Auto-X`·`Pause` 버튼 전무(`hasUndoControl: false`, `hasHintControl: false`, `hasAutoXControl: false`, `hasPauseControl: false`). 0행 완성 시 `row0ClueDimmed: true`이나 빈칸 자동 X 없음(`row0AutoXApplied: false`, `remainingEmptyInRow0: 3`), 개별 런 단위 취소선 없음. 오답 0건 상태에서 `Check` 클릭 시 `Checks 1`만 올라가고 `check-result` `aria-live`는 빈 문자열(`""`)·가시 토스트 0건(`:428-430`).
  - **모바일 터치·UX #8·`visibilitychange` (`390×844` 터치)**:
    - 행별 `touch-action`: 상·하단 끝 행(`r=0`, `r=size-1`) `pan-y`, 내부 행(`r=1..size-2`) `none`(`:510`, Easy 15칸·Hard 80칸). Easy 5×5에서 `r=0,4`는 전체의 40%로 수직 드래그가 스크롤(`pointercancel`)에 취소됨.
    - **UX #8 실패 2종**: 진행 중(1칸 채움) 헤더 `New Game` 1탭이 확인 없이 즉시 초기화(`filledBefore: 1 → filledAfter1Tap: 0`, `wipedWithoutConfirm: true`, `:131, 379`), 진행 중 `Hard 10×10` 1탭 전환도 확인 없이 즉시 초기화(`filledBefore: 1 → filledAfter1Tap: 0`, `wipedWithoutConfirm: true`, `:132, 301`).
    - **`visibilitychange` 타이머 미정지**: `document.hidden = true` + `visibilitychange` 발행 후 `1.4s` 동안 타이머가 `00:00 → 00:02`로 계속 흐름(`pausedWhenHidden: false`, `:122-129`).
  - **`prefers-reduced-motion: reduce` 프로브 (`390×844` 터치)**: `boardAnimName: "none"`, `boardSolvedAnimName: "none"`, `hasSolvedFlashClass: false`, `confettiCanvasCount: 1`, `confettiDrawnPixels: 0`으로 모션 억제는 정상.
  - **`AudioContext` 프로브 (`1440×900`)**: 제스처 전 생성 `0`건(`created: 0, resumed: 0, oscillators: 0`), 인터랙션 후 `created: 1, resumed: 8, oscillators: 8`, 음소거(`minigames:muted = "1"`) 후 탭 시 `oscillatorsCreatedOnMutedTap: 0`으로 지연 생성·음소거 정상.

- **결정적 장면 캡처 12장** (각 장면 독립 브라우저 컨텍스트, 고정 `mulberry32(20261222)` · `Date=2026-12-22T12:00:00Z`, `scrollY = 0`):

| 파일 | 장면 ID | 뷰포트 (DPR) | 보드 (`w×h` · 폴드 초과) | 정원 카드 폴드 초과 | 헤더 (`w×h` · 행 · `New Game` 줄) | 셀 크기 | 장면 설명 |
|---|---|---|---|---:|---|---|---|
| `01.png` | `360-easy-initial` | `360×740` (2) | `328×351.3` (**`+9.8px`**) | **`+117.8px`** | `328×74` (2행 · 2줄) | `56.2×56.2` | 소형 모바일 첫 화면 (Easy 5×5, 보드 하단 `+9.8px`·힌트 `+101.8px` 폴드 절단, 2행 `74px` HUD·2줄 `New Game`, 다크 네온 슬랩 `14.06:1`) |
| `02.png` | `390-easy-initial` | `390×844` (2) | `352×375.2` (`-70.3px`) | **`+37.7px`** | `352×74` (2행 · 2줄) | `61×61` | 모바일 390 첫 화면 (Easy 5×5, 2행 HUD·무테두리 칩/버튼 `1.00:1` 융합, OS 3D `🔊`, 하단 장문 힌트 `+21.7px` 초과) |
| `03.png` | `390-easy-fill-clue-done` | `390×844` (2) | `352×375.2` (`-70.3px`) | **`+37.7px`** | `352×74` (2행 · 2줄) | `61×61` | 모바일 390 채우기 진행 (`00:37`, 인접 채움 셀 사이 1px 구분선 소실·단색 덩어리화, 완성 행 힌트 미약한 디밍만 적용·취소선/체크 0) |
| `04.png` | `390-easy-mark-x` | `390×844` (2) | `352×375.2` (`-70.3px`) | `-2.3px` | `352×74` (2행 · 2줄) | `61×61` | 모바일 390 Mark 모드 (`00:52`, `✕ Mark` 활성·`✕` 마크 배치, Auto-X·Undo·Hint 부재) |
| `05.png` | `390-easy-wrong-check` | `390×844` (2) | `352×375.2` (`-70.3px`) | **`+37.7px`** | `352×74` (2행 · 2줄) | `61×61` | 모바일 390 오답 Check (`01:08`, `Checks 1`, 순수 빨강 `#d22a38` 단색만 표기 — 비색각 기호 0·대비 `2.63:1`/`2.75:1` FAIL) |
| `06.png` | `390-hard-10x10-initial` | `390×844` (2) | `358×370.8` (`-74.7px`) | **`+33.3px`** | `358×74` (2행 · 2줄) | **`28.4×28.4`** | 모바일 390 Hard 10×10 전환 초기 (확인 없이 1탭 전환, 100칸 전부 `<44px` 초소형 셀, 5×5 구분선 `2.22:1` 미약) |
| `07.png` | `390-hard-10x10-midplay` | `390×844` (2) | `358×370.8` (`-74.7px`) | `-6.7px` | `358×74` (2행 · 2줄) | **`28.4×28.4`** | 모바일 390 Hard 10×10 중반 (`02:14`, `Checks 1`, 채움 덩어리 내부 격자선 및 5×5 중앙 굵은 기준선 소실, 크로스헤어 0) |
| `08.png` | `390-easy-solved` | `390×844` (2) | `352×375.2` (`-70.3px`, 팽창 `0px`) | **`+37.7px`** | `352×74` (2행 · 2줄) | `61×61` | 모바일 390 `Solved!` 승리 모달 (`01:25`, 모달 블러가 완성 보드를 영구 은폐·`View picture` 0, 추상 노이즈, `New Game` `36.2px`·이중 테두리) |
| `09.png` | `390-easy-solved-reduced` | `390×844` (2) | `352×375.2` (`-70.3px`, 팽창 `0px`) | **`+37.7px`** | `352×74` (2행 · 2줄) | `61×61` | 모바일 390 `prefers-reduced-motion: reduce` `Solved!` 모달 (콘페티 `0px`·애니메이션 억제 정상) |
| `10.png` | `1440-easy-initial` | `1440×900` (1) | `352×375.2` (`-131.4px`) | `-23.4px` | `352×74` (2행 · 2줄) | `61×61` | 데스크톱 첫 화면 (Easy 5×5, `max-w-[22rem]` 좁은 보드 속에서도 2행 HUD·2줄 `New Game`, 크림 포털 vs 남보라 박스 `14.06:1`·좌우 넓은 암흑 공백) |
| `11.png` | `1440-hard-play-kbd-focus` | `1440×900` (1) | `544×556.9` (**`+20.3px`**) | **`+68.3px`** | `544×44` (1행 · 2줄) | `47×47` | 데스크톱 Hard 10×10 중반 (`02:22`, 10행 하단 `+20.3px` 폴드 절단, 셀 `(4,4)` 키보드 포커스에도 `outline-none`으로 포커스 링 0, 채움 셀 경계/5×5 기준선 소실) |
| `12.png` | `1440-easy-solved` | `1440×900` (1) | `352×375.2` (`-131.4px`, 팽창 `0px`) | `-23.4px` | `352×74` (2행 · 2줄) | `61×61` | 데스크톱 `Solved!` 승리 모달 (헤더·모달 `New Game` 중복, 완성 그림 은폐, 비활성 `Check` `4.46:1` FAIL) |

- **핵심 코드 결함 원인 (`src/components/games/GameNonogram.tsx` · `src/lib/games/nonogram/engine.ts`)**:
  1. **[치명] 전 뷰포트 폴드 절단 + 2행 HUD/2줄 `New Game` 붕괴 + 모바일 Hard `25.3~28.4px` 초소형 셀 (`GameNonogram.tsx:296-383, 432-525`)**: `GameShell`에 `compactHeader`를 쓰지 않고 무테두리 `timeChip`/`bestChip`(`:313-328`)을 `headerExtra`로 넣어 `360`/`390` 전 상태 및 `1440` Easy에서 헤더가 2행 `74px`로 붕괴하고 `New Game`이 2줄(`63~71.1×52px`)로 래핑된다. 보드 폭 `max-w-[22rem]`/`max-w-[34rem]`(`:337`)과 3단 상단 컨트롤(헤더+난이도+모드/Check) 때문에 `360×740` Easy 보드 하단 **`+9.8px`**(힌트 `+101.8px`, 가든 카드 `+117.8px`)과 `1440×900` Hard 10행 하단 **`+20.3px`**(힌트 `+92.3px`, 가든 카드 `+108.3px`)이 폴드 아래로 잘리며, `390×844` Hard 10×10은 100칸이 모두 `28.3~28.4px`(360px `25.3px`)로 추락한다.
  2. **[치명] 채워진 셀 간 1px 내부 구분선 및 5×5 중앙 굵은 기준선 소실 + 크로스헤어/드래그 카운터/개별 힌트 취소선 부재 (`GameNonogram.tsx:447-522`)**: 채움 배경 `bg-accent`(`:495`)와 셀 테두리 `border-r-white/10`·`border-r-2 border-r-white/25`(`:490-491`)가 밝은 파란 채움 블록 위에서 완전히 묻혀 인접한 채움 칸의 개수(예: 4칸 vs 5칸)와 5×5 경계가 판별되지 않는다. `hover` 크로스헤어는 마우스 진입 시에만 약한 `bg-accent/10`(`:487, 496`)을 칠할 뿐 터치·키보드에서 작동하지 않으며, 드래그 길이 카운터나 개별 힌트 런 취소선도 전무하다(`:457, 477`은 줄 전체 `text-fg-muted/75`만 적용).
  3. **[치명] 키보드 조작 완전 불가 · ARIA `role="row"` 누락 · 우클릭 오동작 · UX #8 1탭 초기화 · `visibilitychange` 미정지 · `Undo`/`Hint`/`Auto-X`/`Pause` 전무 (`GameNonogram.tsx:122-265, 301, 379, 428-435, 509-520, 544-546`)**: 셀이 `onPointerDown` 전용(`:509`)이라 키보드 `Enter`/`Space`가 전혀 작동하지 않고 방향키/단축키·`focus-visible` 링(`:512` `outline-none`)·`role="row"`(`:544-546`)가 전무하다. `onCellPointerDown`은 `e.button`을 무시해 우클릭이 셀을 채우며, `toggleMode`(`:133-139`)는 데드 코드, `nono-cell-fill`(`:54, 514-519`)은 빈 투명 `<span>` 위 무효 애니메이션이다. 진행 중 `New Game`·난이도 1탭 전환이 무확인 초기화되고 타이머(`:122-129`)는 탭 숨김 시에도 계속 흐르며, 오답 0건 `Check`는 침묵한다(`:428-430`).
  4. **[치명] GOAL 그림 공개 약속 위반(무작위 노이즈 + 2난이도) · 승리 모달 블러 영구 은폐 (`engine.ts:20-26, 75-84, 196-214`, `GameNonogram.tsx:527-537`, `objectives.ts:26`, `registry.ts:836`)**: `objectives.ts:26`("reveal the picture") 및 `registry.ts:836`("reveal a hidden picture")와 달리 `randomSolution`(`engine.ts:75-84`)은 무작위 픽셀 노이즈만 생성하고 5×5/10×10 2단계뿐(중간 7×7 계단 부재)이며, 클리어 순간 `GameOverlay`(`:527-537`)가 보드 전체를 `bg-bg/75`로 덮어 완성 그림 컬러 리빌이나 `View picture` 복기조차 불가능하다.
  5. **[치명] 포털 세계관 정면 충돌(`14.06:1`) · WCAG 비텍스트 17건+텍스트 1건 실패 · 색각 오답 미대응 · OS 3D 이모지 (`gardenRollout.ts:61, 201-234`, `GameNonogram.tsx:495, 527-537`, `GameShell.tsx:96`)**: `GARDEN_PAPER_BOARD` 미편입으로 크림 포털(`#fffaf0`) 안에 다크 네온 남보라 슬랩(`#2e2342`, `14.06:1`)과 OS 3D `🔊`/`🔇`·`tone="neon"` 이중 테두리가 놓이고, 비텍스트 17건(`1.00~2.75:1`)·텍스트 1건(완료 후 비활성 `Check` `4.46:1`)이 WCAG 2.1 FAIL이며, 오답 셀 `#d22a38`은 비색각 표식 없이 색만 바뀌어 적색맹 시 빈칸 대비 **`1.85:1`**, 녹색맹 시 채움 대비 **`2.24:1`**로 붕괴한다.

- **레이아웃·터치·대비·UX 실측 (`a1ce568`)**:
  - **4뷰포트 레이아웃·폴드·모달 팽창 (`overflowX = 0` 전 상태)**:
    - `360×740`: Easy 보드 폴드 초과 **`+9.8px`**(힌트 `+101.8px`, 가든 카드 `+117.8px`), Hard 보드 `-0.6px`(힌트 `+91.3px`, 가든 카드 `+107.3px`, 셀 **`25.3×25.3px`**), HUD 2행 `74px`·`New Game` 2줄, `boardStretchPx = 0px`.
    - `360×780`: Easy 보드 `-30.2px`(힌트 `+61.8px`, 가든 카드 `+77.8px`), Hard 보드 `-40.6px`(힌트 `+51.3px`, 가든 카드 `+67.3px`, 셀 **`25.4×25.4px`**), HUD 2행 `74px`, `boardStretchPx = 0px`.
    - `390×844`: Easy 보드 `-70.3px`(힌트 `+21.7px`, 가든 카드 `+37.7px`), Hard 보드 `-74.6px`(힌트 `+17.3px`, 가든 카드 `+33.3px`, 셀 **`28.3×28.3px`**), HUD 2행 `74px`, `boardStretchPx = 0px`(단 모달 `New Game` CTA `105×36.2px < 44px`).
    - `1440×900`: Easy 보드 `-131.4px`(가든 카드 `-23.4px`, HUD 2행 `74px`), Hard 보드 폴드 초과 **`+20.3px`**(힌트 `+92.3px`, 가든 카드 `+108.3px`, HUD 1행 `44px`·`New Game` 2줄, 셀 `46.9×46.9px`), `boardStretchPx = 0px`.
  - **터치 타깃 `< 44px` 및 `ux-audit` (`390×844` 터치)**:
    - Easy 초기: `smallTotal: 4건`(`Easy 5×5` `86×32`, `Hard 10×10` `101×32`, `■ Fill` `68×32`, `✕ Mark` `80×32`), `noFeedbackCount: 25건`(5×5 셀 전부), `touchNoneCount: 15건`(내부 3행), `zoomInputs: []`, `overflowX: 0`.
    - Hard 10×10 초기: **`smallTotal: 104건`**(컨트롤 4건 + 보드 셀 100건 `28×28`), **`noFeedbackCount: 100건`**, `touchNoneCount: 80건`(내부 8행), `overflowX: 0`.
    - Easy 클리어 모달: 모달 CTA `New Game` `105×36.2px` `<44px` (배경 셀 25건 오버레이 차폐 포함 `smallTotal: 29건`).
  - **대비 실측 (WCAG 2.1, `390×844`, `oklab/oklch` 픽셀 정밀 측정, `[data-garden-board]` `#2e2342` 기준) — 텍스트 1건 + 비텍스트 17건 실패**:
    - 판 vs 바깥 크림 종이 `#fffaf0`: **`14.06:1`** (정원 세계관 단절).
    - **텍스트 실패 (1/35건, `< 4.5:1`)**: ① 완료 후 비활성 `nonogram-check` (`#978b8f` on `#2e2342`, `14px w=600`) = **`4.46:1`** FAIL *(통과: `clue:done` `#a697be`/`#2e2342` `5.43:1`, `cell-mark:✕` `#cdbde8`/`#352a48` `7.66:1`, `checks` 값 `7.92:1`, `hint`/라벨 `8.39:1`, `Solved!` `8.58:1`, 활성 버튼 `#1c1917`/`#a7bdff` `9.47:1`, 활성 힌트·칩 `#fff3dc`/`#2e2342` `13.31:1`)*.
    - **비텍스트 실패 (17/19건, `< 3.0:1`)**: ①~⑥ 배경 완전 융합 **`1.00:1`** 6쌍(`stat-pill-bg`, `time-chip-bg`, `best-chip-bg`, `difficulty-inactive-bg`, `mode-inactive-bg`, `grid-surface` vs `#2e2342`), ⑦ `overlay-panel-bg-vs-backdrop` (`#29214f`/`#271e47`, **`1.04:1`**), ⑧ `empty-cell-bg-vs-grid` (`#352a48`/`#2e2342`, **`1.10:1`**), ⑨ `cell-thin-border-vs-cell` (`#49405b`/`#352a48`, **`1.37:1`**), ⑩~⑫ `stat-pill`/`mode-group`/`mute-btn` 테두리 (`#514566`/`#2e2342`, **`1.67:1`**), ⑬ `cell-5x5-thick-border-vs-cell` (`#675f76`/`#352a48`, **`2.22:1`**), ⑭ `grid-outer-border-vs-board` (`#625a71`/`#2e2342`, **`2.25:1`**), ⑮ `overlay-panel-border-vs-backdrop` (`#506962`/`#271e47`, **`2.59:1`**), ⑯ **`wrong-cell-vs-empty-cell`** (`#d22a38`/`#352a48`, **`2.63:1`**), ⑰ **`wrong-cell-vs-filled-cell`** (`#d22a38`/`#a7bdff`, **`2.75:1`**) *(통과 2건: `filled-cell-vs-empty-cell` `7.23:1`, `difficulty-active-bg-vs-board` `7.92:1`)*.
  - **색각 이상(CVD) 시뮬레이션**: `wrongHasNonColorCue: false`, `wrongHasAriaInvalid: false`, `doneClueHasIconOrStrike: false`. 적색맹(Protanopia) `wrong` `#5f5737` vs `empty` `#232f49` = **`1.85:1`**, 녹색맹(Deuteranopia) `wrong` `#887b32` vs `filled` `#a0bbfd` = **`2.24:1`**, 청황색맹(Tritanopia) `wrong` `#e70031` vs `filled` `#8dcad4` = **`2.60:1`** / vs `empty` `#322f35` = **`2.79:1`**.

- **코드 핵심 줄 번호 (`nl -ba`, `a1ce568` 기준) 및 카피 대조**:
  - 저장·병합·리더보드: `GameRenderer.tsx:198-199` (`storageKey="best:nonogram"`), `GameNonogram.tsx:38-48` (`loadBest`, `:40` `localStorage.getItem`), `:280-294` (`:287` `localStorage.setItem`), `mergeRules.ts:49` (`nonogram: 'fieldsMin'`), `leaderboard.ts` 미등재(`hasLeaderboard('nonogram') === false`).
  - 계측: `GameNonogram.tsx:22, 174` (`recordResult(storageKey.replace(/^best:/, ''), { won: true })`), `gameMeta.ts:89`, `gameStats.ts:72-84`.
  - 규칙·엔진·UI 결함 지점: `engine.ts:12-26` (`EMPTY`/`FILLED`/`MARKED`, `Difficulty = 'easy' | 'hard'`, `SIZES = { easy: 5, hard: 10 }`, `DENSITY = { easy: 0.55, hard: 0.5 }`), `:40-84` (`emptyGrid`/`lineToClue`/`deriveClues`/`randomSolution`), `:100-191` (`solveLine`/`isLineSolvable`), `:193-214` (`MAX_GEN_ATTEMPTS = 500`, `newGame`), `:217-276` (`setCell`/`nextInCycle`/`toggleCell`/`isSolved`/`findMistakes`/`hasMistakes`/`rowFilledClue`/`colFilledClue`/`clueEquals`); `GameNonogram.tsx:25-26` (`DIFFICULTIES`/`DIFF_LABEL`), `:51-59` (`SCOPED_CSS` `:54` `nono-cell-fill`), `:100-119` (클라이언트 생성 effect), `:122-129` (타이머, `visibilitychange` 미구현), `:131-139` (`startNewGame`/`chooseDifficulty` UX #8 1탭 리셋 · `:133-139` 미사용 `toggleMode` ESLint 경고), `:146-178` (`paintCell`, `:174` `recordResult`), `:186-255` (`onCellPointerDown` `e.button` 미검사·`onBoardPointerMove`·`cancelDrag`·`endDrag`), `:258-265` (`checkAnswer`), `:268-275` (`rowDone`/`colDone`), `:296-311` (`difficultyBar` `32px`), `:313-328` (무테두리 `timeChip`/`bestChip`), `:330-337` (장문 `hint`·`boardWidth`), `:369-384` (`GameShell`, `compactHeader` 미사용), `:388-430` (`■ Fill`/`✕ Mark` `32px`·`Check`·`:428-430` 빈 `check-result`), `:432-525` (`nonogram-board` `:435` `role="grid"`·`:457, 477` `text-fg-muted/75`·`:490-491` 5칸 구분선·`:495` `bg-red-500/80`·`:509` `onPointerDown` 전용·`:510` 끝행 `pan-y`·`:512` `outline-none`·`:514-519` 빈 `<span>` `nono-cell-fill`), `:527-537` (`GameOverlay` `tone="neon"`·`36.2px` `New Game`), `:544-546` (`RowFragment` `role="row"` 누락); `GameShell.tsx:96, 174-208`, `GameOverlay.tsx:92-116, 149-227`, `gardenRollout.ts:61, 201-234`, `loadingBox.ts:46`.
  - **카피 ↔ 코드 대조**: `registry.ts:830-856`, `gameIntros.ts:63-64`, `objectives.ts:26`, `collections.ts:191-194, 212`는 5×5/10×10·유일해·Mark X·on-demand Check·크기별 최고 시간 규칙과 부합하나, `objectives.ts:26`("reveal the picture")·`registry.ts:836`("reveal a hidden picture")의 그림 공개 약속은 무작위 노이즈 생성(`engine.ts:75-84`) 및 `Solved!` 모달 블러 차폐(`GameNonogram.tsx:527-537`)로 체감상 어긋남(`gameIntros.ts:64`에는 "Pictures are random rather than drawn" 명시).
- **자동 게이트 현황 (`a1ce568`)**:
  - `vitest`: `nonogram/engine.test.ts` (21), `GameNonogram.test.tsx` (3), `gameStats.consistency.test.ts` (110), `strategyClaims.test.ts` (32), `trademarkNames.test.ts` (6), `gardenRollout.test.ts` (5), `mergeRules.test.ts` (8) → **185/185 통과**.
  - `node scripts/checks/consistency.mjs --strict`: `게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`.
  - `e2e/smoke.spec.ts:654-656` (`nonogram`: 보드 가시성만 검증), `e2e/garden-frame.spec.ts:186, 203` (`[b] nonogram`: 초기 텍스트 대비·정원 틀만 검사)이므로 키보드 불가·`role="row"` 0·폴드 초과·`ux-audit` 104건·WCAG 비텍스트 17건/비활성 `Check` `4.46:1`·색각 오답 `1.85:1`·UX #8·`visibilitychange` 미정지는 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`ng-blind-1-1222`, `ng-blind-2-1222`, `ng-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들 `ng-blind-1222`, PNG `IHDR`/`IDAT`/`IEND` 청크만 유지·`mtime 2026-12-22T00:00:00.000Z` 통일)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫 10초 | 조작감 | 손맛 | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `ng-blind-1-1222` | **3.8** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 0 | 7 |
| `ng-blind-2-1222` | **3.9** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 0 | 7 |
| `ng-blind-3-1222` | **4.2** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 8 |
| **집계** | **평균 3.97** · **편차 0.4 ≤ 2.0 (3/3 전원 출시 불가 · 판독 확정)** | **출시 불가** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **중앙값 0** | **중앙값 7** |

- **3인 공통 핵심 결함 TOP 5**:
  1. **[치명] 모바일 `01.png` 5×5 하단 잘림(`+9.8px`) · 데스크톱 `11.png` 10×10 10행 잘림(`+20.3px`) · 5×5 HUD 2줄 깨짐(`74px` · `New Game` 2줄)**: 3단 상단 컨트롤과 `compactHeader` 미사용 때문에 소형 모바일과 데스크톱 10×10 모두 보드가 폴드 아래로 절단되고 헤더가 2줄로 무너짐(`01~12.png`, `GameNonogram.tsx:296-383`).
  2. **[치명] 채워진 셀 간 1px 내부 구분선 및 5×5 중앙 굵은 기준선 소실**: 채워진 셀이 단색 덩어리로 합쳐져 연속 칸 수와 5×5 구획 경계가 사라져 노노그램 핵심 카운팅 가독성이 붕괴(`03`/`04`/`05`/`07`/`11.png`, `GameNonogram.tsx:490-496`).
  3. **[치명] `Undo`·`Hint`·`Auto-X`·크로스헤어 전무 및 모바일 10×10 `~26~28px` 과소 셀(`ux-audit` 104건 `<44px`)**: 논리 퍼즐 필수 보조 도구가 전무하고 모바일 10×10 셀이 `25.3~28.4px`로 오탭 위험이 극심함(`06`/`07.png`, `GameNonogram.tsx:337, 388-427, 485-522`).
  4. **[치명] GOAL 그림 공개 약속 위반(추상 노이즈 패턴 + `Solved!` 모달이 완성 보드를 블러로 영구 은폐)**: 무작위 노이즈 퍼즐이라 완성 쾌감이 없고, 클리어 순간에도 반투명 오버레이가 보드를 가려 완성 그림을 볼 수 없음(`08`/`09`/`12.png`, `engine.ts:75-84`, `GameNonogram.tsx:527-537`, `objectives.ts:26`).
  5. **[치명] 크림 포털과 다크 네온 보드 정면 충돌(세계관 중앙값 `0/3`, `14.06:1`) · OS 3D 스피커 이모지 · 오답 빨간 단색 색각 미대응**: 정원 세계관과 전면 단절되며, 오답 표식이 빨간 단색뿐이라 비색각 단서가 0(`01~12.png`, `gardenRollout.ts:61, 201-234`, `GameNonogram.tsx:495`).
  - **[코드·실측 추가 확정 치명 결함]**: 키보드 `Enter`/`Space` 완전 무반응(`onPointerDown` 전용)·방향키/단축키 0·`outline-none` 포커스 링 0·ARIA `role="row"` 0·우클릭 채움 오동작, 데드 `toggleMode` ESLint 경고 및 빈 `<span>` 무효 `nono-cell-fill` 애니메이션, WCAG 텍스트 1건(`4.46:1`) + 비텍스트 17건(`1.00~2.75:1`, 적색맹 오답 `1.85:1`), UX #8 1탭 `New Game`/난이도 초기화, `visibilitychange` 타이머 미정지, 오답 0건 `Check` 침묵.

---

## 4. 장부 8항목 기준 채점 — 총합 `7 / 24`

> ※ 장부 8항목 `[1, 1, 1, 1, 1, 1, 1, 0]` = 총합 **`7 / 24`**는 3인 블라인드 각 축 중앙값 `[1, 1, 1, 1, 1, 1, 1, 0]` 및 개별 합계 중앙값(`7·7·8` → `7 / 24`)과 **100% 일치**한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`a1ce568`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `601~604ms`·5×5 격자와 행/열 숫자 단서 구조는 인지되나, 로드 직후 `360×740` 보드 하단 `+9.8px` 절단·2행 `74px` HUD·2줄 `New Game`·무테두리 칩/버튼(`1.00:1`)·3줄 장문 힌트가 첫인상을 저해 (블라인드 3/3 전원 `1`). |
| 2. 조작감 | **1** | 터치/마우스 탭·드래그 채우기 및 X 마크 기본 루프는 작동. 치명 감점: **키보드 `Enter`/`Space` 완전 무반응(`onPointerDown` 전용)**·방향키/단축키 0·`outline-none` 포커스 링 0·ARIA `role="row"` 0·우클릭 Fill 오동작, **`ux-audit` 소형 타깃 Easy 4건(`32px`)/Hard 104건(`25.3~28.4px` 셀)**·`noFeedback` 25/100건, **`Undo`/`Hint`/`Auto-X`/`Pause` 전무**, **UX #8 실패**(진행 중 `New Game`·난이도 1탭 무확인 초기화), **`visibilitychange` 타이머 미정지** (블라인드 3/3 전원 `1`). |
| 3. 손맛 | **1** | `useGameSound`·`AudioContext` 지연 생성/음소거·`reduced-motion` 억제(콘페티 `0px`)는 정상. 감점: **`nono-cell-fill` 팝 애니메이션이 빈 투명 `<span>`에 걸려 시각 무효**, 드래그 길이 카운터·줄 완성 축하/자동 X·오답 0건 `Check` 토스트 부재, 클리어 시 완성 그림 컬러 리빌 없이 블러 오버레이로 보드 은폐 (블라인드 3/3 전원 `1`). |
| 4. 읽기 쉬움 | **1** | **채워진 셀 간 1px 내부 구분선 및 5×5 중앙 굵은 기준선 소실**, **WCAG 텍스트 1건(완료 후 비활성 `Check` `4.46:1`) + 비텍스트 17건(`1.00~2.75:1`, 5×5 선 `2.22:1`·오답 vs 빈칸 `2.63:1`·오답 vs 채움 `2.75:1`) 실패**, **오답 비색각 표식·`aria-invalid` 전무**(적색맹 `1.85:1`·녹색맹 `2.24:1`), 완성 힌트 취소선/체크 부재, 크로스헤어 부재 (블라인드 3/3 전원 `1`). |
| 5. 난이도 곡선 | **1** | `Easy 5×5`와 `Hard 10×10` 2단계 유일해 엔진(`engine.ts:20-26, 196-214`, `engine.test.ts` 21/21 통과)은 동작. 감점: 5×5에서 10×10으로 급격히 뛰는 중간 계단(`7×7`) 부재, 무작위 노이즈뿐인 추상 퍼즐로 난이도별 주제/진행감 부재 (블라인드 3/3 전원 `1`). |
| 6. 다시 하고 싶음 | **1** | `best:nonogram` 크기별 최고 시간 저장/리로드 복원·`stats:nonogram`·`'win'` 비콘 정상. 감점: 무작위 노이즈 패턴이 GOAL "reveal the picture" 기대를 배반하고, `Solved!` 모달이 완성 보드를 영구 은폐(`View picture` 0)·이중 `New Game` 충돌·무검사/신기록 배지·다음 난이도 유도 부재 (블라인드 3/3 전원 `1`). |
| 7. 모바일 390 | **1** | `overflowX = 0`·비-API 오류 `0/0`·모달 `boardStretchPx = 0px`은 유지되나, **`360×740` 보드 하단 `+9.8px`(가든 카드 `+117.8px`) 잘림**, **`390×844` Hard 10×10 100칸 `28.3×28.3px`(`ux-audit` 104건 `<44px`)**, 2행 `74px` HUD·`32px` 난이도/모드 버튼·`36.2px` 모달 CTA, 끝 행 `pan-y` 40% 드래그 간섭, UX #8 오탭 위험이 겹침 (블라인드 3/3 전원 `1`). |
| 8. 세계관 | **0** | **블라인드 중앙값 `0/3`** (`0·0·1`): 크림 정원 포털(`#fffaf0`)과 `GARDEN_PAPER_BOARD` 미편입 다크 네온 남보라 보드(`#2e2342`, `14.06:1`)가 정면 충돌하며, OS 3D `🔊`/`🔇`·`GameOverlay tone="neon"` 이중 테두리·`1440px` 좌우 암흑 공백이 정원 톤을 완전히 단절 (블라인드 `0·0·1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, 엔진·저장 키·공용 셸 불변)

> **무침범·범위 경계 확인**: `src/lib/games/nonogram/engine.ts`의 기존 export 계약(`EMPTY`/`FILLED`/`MARKED`/`SIZES`/`emptyGrid`/`lineToClue`/`deriveClues`/`randomSolution`/`isLineSolvable`/`newGame`/`setCell`/`nextInCycle`/`toggleCell`/`isSolved`/`findMistakes`/`hasMistakes`/`rowFilledClue`/`colFilledClue`/`clueEquals`) 및 단위 테스트 21건, `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`GameNonogram.tsx:40, 287`, `best:nonogram` `{easy, hard}` JSON 및 `mergeRules.ts:49` `fieldsMin` — `7×7` 추가 시 기존 `easy`/`hard` 키와 완전 하위 호환), `recordResult` 줄(`GameNonogram.tsx:174` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 계약에는 파괴적 변경이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] 정원 종이 판 테마(`GARDEN_PAPER_BOARD` + `nonogram/garden.ts`) · 1행 `44px` HUD(`CLS 0`) · 4뷰포트 `0px` 클리핑 · 1px 내부 구분선 + 5×5 최상위 굵은 기준선 · WCAG `0`실패**
   - **코드 근거**: `gardenRollout.ts:61, 201-234` (`GARDEN_PAPER_BOARD` 미편입 `14.06:1`, 세계관 `0/3`), `GameNonogram.tsx:296-383, 490-496, 512` (`360×740` Easy `+9.8px`·`1440×900` Hard `+20.3px` 폴드 절단, 2행 `74px` HUD·2줄 `New Game`, 채움 셀 경계 및 5×5 중앙 기준선 소실, WCAG 텍스트 1건 `4.46:1` + 비텍스트 17건 `1.00~2.75:1` 실패, OS 3D `🔊`).
   - **수정 내용**: ① `nonogram`을 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 편입하고 `src/lib/games/nonogram/garden.ts` 토큰(전 상태 텍스트 `≥4.5:1`, 전 비텍스트 `≥3.0:1`, WCAG **0실패**) + 플랫 SVG 아이콘(OS 3D 스피커/이모지 폐기) 적용, ② `GameShell compactHeader` + `newGameVariant="ghost"`로 `360×740`/`360×780`/`390×844`/`1440×900` 전 뷰포트에서 **1행 `44px` 고정 HUD(`CLS 0`)** 및 `0px` 폴드 클리핑(보드+컨트롤+힌트 전 구간 1화면 완결, 데스크톱 균형 배치) 달성, ③ 채워진 셀 안쪽/사이 **1px 고대비 내부 구분선**과 채움 블록 위에도 묻히지 않는 **5×5 최상위 굵은 기준선(z-index 오버레이/보더)** 구현으로 5×5·7×7·10×10 전 크기에서 칸 수와 구획 경계를 즉시 판독 가능하게 복구.
   - **사전 가설 Ha**: `세계관` **+2** (`0 → 2`) · `읽기 쉬움` **+2** (`1 → 3`) · `첫 10초` **+1** (`1 → 2`) · `모바일 390` **+1** (`1 → 2`).

2. **[Hb] 크로스헤어·드래그 카운터·개별 힌트 취소선 · `Undo`/`Hint`/`Auto-X`/`Check` 토스트 + 색각 오답 이중 부호화 · 완전 키보드/ARIA grid/`visibilitychange` 멱등 타이머/UX #8 2탭 모달/`400ms` 오버레이 쉴드**
   - **코드 근거**: `GameNonogram.tsx:54, 122-265, 301, 379, 388-435, 457, 477, 495, 509-520, 544-546` (키보드 `Enter`/`Space` 무반응·방향키 0·`outline-none` 0px·`role="row"` 0·우클릭 Fill 오동작, 데드 `toggleMode` 경고·빈 `<span>` 무효 팝 애니메이션, `Undo`/`Hint`/`Auto-X`/`Pause` 부재, 오답 색각 미대응 적색맹 `1.85:1`·`aria-invalid` 0, 오답 0건 `Check` 침묵, UX #8 1탭 초기화, `visibilitychange` 미정지, `ux-audit` 소형 타깃 4/104건·`noFeedback` 25/100건).
   - **수정 내용**: ① 활성/포커스/드래그 행·열 **크로스헤어**·연속 드래그 칸 수를 표시하는 **드래그 카운터**·완성된 개별 힌트 런에 대한 **취소선/체크 이중 표식** 구현 및 실제 채움 블록에 살아있는 팝 애니메이션 적용(데드 `toggleMode` 경고 제거), ② `Undo`(실행 취소 스택)·`Hint`(논리 1칸 공개)·`Auto-X`(완성 줄 자동 X 마크 토글)·`Check` 결과 가시 토스트 + `aria-live`("No wrong fills" / "N wrong fills") 및 **색각 오답 이중 부호화**(고대비 테두리+대각선/경고 SVG 심볼+`aria-invalid="true"`) 구현, ③ 완전 키보드 조작(`Arrow*` 이동·`Enter`/`Space` 채움·`X` 마크·`M` 모드 전환·`Z` Undo·`H` Hint·`P` Pause + `Ctrl/Meta/Alt`/`isComposing`/외부 포커스/종료 가드 + `focus-visible` 링) + 우클릭 X 마크 + ARIA `role="grid"` 내 실제 `role="row"`·roving `tabIndex` 완비, ④ `Pause` 버튼 + **`visibilitychange` 멱등 타이머**(탭 숨김/재개 시 시간 정지·누적 오차 0), 진행 중 `New Game`/난이도 전환 **UX #8 2탭/확인 모달**, 클리어 직후 **`400ms` 오버레이 관통 방어 쉴드**, 상단 컨트롤·모달 CTA 전 타깃 `≥44px` 및 모바일 10×10 터치 정밀도 개선(`noFeedback: []`).
   - **사전 가설 Hb**: `조작감` **+1** (`1 → 2`) · `손맛` **+1** (`1 → 2`).

3. **[Hc] 큐레이션 정원 픽셀아트 팩 + `5×5`/`7×7`/`10×10` 3난이도 계단 + 클리어 컬러 리빌·`View picture` 복기 + `GameOverlay tone="cozy" compact keepSeat quietNext`**
   - **코드 근거**: `engine.ts:20-26, 75-84, 196-214`, `GameNonogram.tsx:25-26, 527-537`, `objectives.ts:26` (무작위 추상 노이즈·2난이도 단차·클리어 시 블러로 완성 그림 영구 은폐·`tone="neon"` 이중 테두리·이중 `New Game`·`36.2px` CTA).
   - **수정 내용**: ① 기존 `engine.ts`의 유일해 `newGame` 계약을 유지하면서 UI/퍼즐 팩 계층(`src/lib/games/nonogram/puzzles.ts`)에 **큐레이션 정원 픽셀아트 팩**(꽃·잎·버섯·새·물뿌리개·달팽이 등 전부 `isLineSolvable` 검증된 유일해 도안 + 소진 시 유일해 랜덤 폴백)과 **`Easy 5×5` · `Medium 7×7` · `Hard 10×10` 3난이도 계단**을 도입, ② 클리어 시 단색 격자가 **컬러 정원 픽셀아트 + 도안 이름**으로 리빌되고, `GameOverlay tone="cozy" compact keepSeat quietNext`(`boardStretchPx === 0px`, 전 CTA `≥44px`)에서 **`View picture` 토글**(모달을 접어 완성 그림 감상·복기 후 복귀), 무검사(`Pure solve`)·신기록(`New best`) 배지, 다음 퍼즐/다음 난이도 승급 유도 제공.
   - **사전 가설 Hc**: `난이도 곡선` **+2** (`1 → 3`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+11** (장부 **`7 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[2, 2, 2, 3, 3, 2, 2, 2]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`3.97 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.5 / 10`**, 개선폭 **`Δ ≥ +2.5`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `nonogram` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (기존 엔진 계약·공용 셸·저장 키·`recordResult`·문서·e2e diff 0)**:
   - `src/lib/games/nonogram/engine.ts` 기존 export 및 단위 테스트 21건 호환, `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 줄·키(`GameNonogram.tsx:40, 287`, `best:nonogram` `{easy, hard}` JSON 및 `mergeRules.ts:49` `fieldsMin` 하위 호환), `recordResult` 줄(`GameNonogram.tsx:174` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 계약 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트 테스트 확장 및 2방향 오답 검사 선행 (`src/components/games/GameNonogram.test.tsx`)**:
   - 기존 3개 테스트(오답 라이브 카운터 미노출·on-demand Check·완주 승리)를 통과 유지하면서 새 단언(큐레이션 정원 픽셀아트 `isLineSolvable` 전수 검증·5×5/7×7/10×10 3난이도·완성 컬러 리빌/`View picture`, 1px 내부선+5×5 최상위 기준선·크로스헤어·드래그 카운터·개별 힌트 취소선, `Undo`/`Hint`/`Auto-X`/`Check` 0오답 토스트·색각 오답 이중 부호화+`aria-invalid`, 키보드 `Arrow*`/`Enter`/`Space`/`X`/`Z`/`H`/`P`+수정자/포커스/종료 가드+`focus-visible`·우클릭 X마크·ARIA `role="row"`/roving `tabIndex`, `visibilitychange` 멱등 타이머·UX #8 2탭 확인 모달·`400ms` 오버레이 쉴드)이 main 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/checks/consistency.mjs --strict` 모순 0건(`GameNonogram.tsx:133` `toggleMode` 미사용 ESLint 경고 해소 포함), `nonogram/engine.test.ts`·`GameNonogram.test.tsx`·`strategyClaims.test.ts`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts` 통과 확인, UI·문구가 바뀐 `/nonogram` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[b] nonogram` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `nonogram/garden.ts` 전 상태 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`(WCAG **0실패**) + 색각 오답 이중 부호화 + 플랫 SVG + `360×740`·`360×780`·`390×844`·`1440×900` 4뷰포트 1행 `44px` 고정 HUD(`CLS 0`)·`0px` 폴드 클리핑·`boardStretchPx === 0px` + `node scripts/ux-audit.mjs` `/nonogram` 컨트롤·모달 CTA 전 타깃 `≥44px`·`noFeedback: []` + `reduced-motion` 0고착 + `AudioContext` 0누수 + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.5 / 10`** (`Δ ≥ +2.5`) · 장부 **`7/24 → ≥18/24`** 목표 검증.
