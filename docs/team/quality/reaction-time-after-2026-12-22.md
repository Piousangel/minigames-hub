# Reaction Time Test (`reaction-time`) PR #915 사후 이중 블라인드 X/Y 채점 및 장부 실측 Δ 확정

> 단계: 사후 검증 문서 전용 PR (게임 코드·엔진·`RULES.md`·`package.json` 변경 **0**) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 리마스터 구현 PR: **PR #915** (`c88b4b077a39b9d5e79510295f771a7878141d90`, `c88b4b0`)
> After 실측·캡처 기준 SHA: **`c88b4b077a39b9d5e79510295f771a7878141d90`** (`c88b4b0`, PR #915 머지 커밋 · 문서 브랜치는 최신 `origin/main` `67696064` 위에 리베이스, `reaction-time` 코드 diff 0)
> Before 비교 기준 SHA: **`cc26f2726e3dac398fd65f8387af00e3222a7797`** (`cc26f27`, PR #913, [기준 채점 보고서](reaction-time-baseline-2026-12-22.md))
> 캡처 경로: `docs/team/quality/captures/reaction-time/reaction-time-c88b4b0-after-{360,390,1440}-*.png` (12장) · 계측 로그 `docs/team/quality/captures/reaction-time/reaction-time-c88b4b0-after-log.json` (전부 프로덕션 `out/`, `/reaction-time?ref=qa`, `/api/**`·`/s/**` 차단)

---

## 1. Before (`cc26f27`) vs After (`c88b4b0`, PR #915) 실측 비교

프로덕션 정적 빌드(`pnpm build` → `out/`, 325/325 정적 페이지)를 로컬 정적 서버로 띄우고 Before(`cc26f27`)와 동일한 1:1 조건(`360×740`·`390×844` 터치 `dpr=2`, `1440×900` 데스크톱 `dpr=1`, 정상 모션 + `390` `prefers-reduced-motion: reduce`, `scrollY = 0`, `/reaction-time?ref=qa`, `/api/**`·`/s/**` 차단)에서 실측·캡처했다. 결정적 12장면의 해상도·페이즈(`idle`·`waiting`·`ready`·`early`·`result`·`newbest`·`reduced`)·스탯(`Last 246ms / Avg 224ms / Best 198ms`, `Last 182ms / Avg 205ms / Best 182ms`)은 Before 12장과 1:1로 동일하다.

### 1-1. 레이아웃·측정 정확도·터치·키보드·대비·`reduced-motion`·자동 게이트 실측

| 항목 | Before (`cc26f27`) | After (`c88b4b0`, PR #915) | 변화·판정 |
|---|---|---|---|
| **신호 전환 & 측정 정확도** | `200ms` CSS 색상 전환(`t=11ms #fb2c36 → 75ms #b19744 → 115ms #5ebb4d → 240ms #00c950`) + `onClick` 릴리즈 지연(`180ms` `mousedown` 유지 동안 `ready` 유지) | **`0ms` `transition: none` 즉각 전환(`t=0ms / 20ms / 59ms / 106ms / 211ms` 전부 `rgb(50, 199, 99)` `#32c763`, `transitionDuration: "0s"`) + `onPointerDown` 즉시 측정(`180ms` 홀드 중 즉시 `result`, `mouseup` 이중 발화 `0건`)** | **밀리초 측정 왜곡·릴리즈 지연 완전 해소** |
| **모바일 50ms compat click · 키보드 가드 · UX #8 · `visibilitychange`** | `Mute`/`Restart` 포커스 시 전역 `Enter`/`Space` 패드 하이재킹, `e.repeat` `Too soon!` 오발동, UX #8 1탭 무확인 리셋, `visibilitychange` 숨김 탭 타이머 발동 | **`idle→waiting` `50ms` 지연 compat click 이중 발화 `0건`(`phase: "waiting"` 유지), 전역 `keydown` 포커스 가드(`Mute` 토글·패드 비하이재킹, `Restart` 확인 바 오픈·`Escape` 닫기)·`e.repeat` 무시 PASS, UX #8 2탭 `Restart` PASS(`Cancel`/`Confirm` `44px`, `Best` 보존, 대기 타이머 취소), `visibilitychange` `3200ms` 숨김 중 타이머 취소(`Paused`, `timerFiredWhileHidden: false`), `AudioContext` 언마운트 `1/1 close`** *(※ 모바일 정중앙 `New best!` 탭 주의사항은 1-2·4절 별도 기록)* | **조작 신뢰·접근성·백그라운드 안전성 전면 해소** |
| **`360×740` 레이아웃 & `New best!` 보드 신장** | 첫 화면부터 헤더 2줄 `76px`(`Best 0` 고아), `New best!` 래퍼 `246→326px`(**`+80px`**), `gardenBoard` `418→498px`(하단 `704.5`, `PLAY NEXT` 잘림), `Play again` `36px` | **전 상태 헤더 1줄 `44px`(`statRows: 1`), 카드 `328×344`(`boardStretchPx: 0px`), 패드 `300×224`, 힌트 `328×20`(`hintClsPx: 0px`), `gardenBoard` `360×470` 하단 `676.5 ≤ 740`(클리핑 `0px`), `cozy` 패널 `304×231.2`, `<44px` 버튼 `0건`** | **헤더 2줄·`+80px` 늘어남·폴드 잘림·`<44px` 완전 해소** |
| **`390×844` 레이아웃 & 1→3자리 CLS** | 1→3자리 ms 진입 시 헤더 1→2줄(`44→76px`, **`+32px` CLS**), 하단 힌트 1↔2줄(`±20px`), `New best!` 래퍼 **`+57.5px`**(보드 합계 `+89.5px`), 모바일 `Click`/`Space` 노출 | **전 7상태 헤더 1줄 `44px`(`statRows: 1`, `headerClsPx: 0px`), 카드 `358×344`(`boardStretchPx: 0px`), 패드 `330×224`(`padStretchPx: 0px`), 힌트 `358×20`(`hintClsPx: 0px`), `gardenBoard` `390×470` 하단 `676.5 ≤ 844`, `cozy` 패널 `334×231.2`, `Play again` `44.1px`, 모바일 가시 `Click`/`Space` 문구 `0건`(`hasClickWord: false, hasSpaceWord: false`)** | **전 상태 CLS `0px` · 모바일 네이티브 카피 완비** |
| **`1440×900` 데스크톱 (`scrollY=0`)** | 남보라 네온 박스(`768×440`, `ready` `420px` `-20px`), 콘페티 이탈·모달 뒤 `182 ms` 고스트 투과, `Play again` `36px` | **전 상태 헤더 1줄 `44px`(`480×44`), 카드 `480×384`(`boardStretchPx: 0px`), 패드 `444×256`, 힌트 `480×20`(데스크톱 `Space` 안내 정상 노출), `gardenBoard` `768×504` 하단 `705.4 ≤ 900`, `cozy` 패널 `338×211.2`, `overflow: hidden` 콘페티 수납·불투명 백드롭 `rgb(42, 26, 12)`(`alpha: 1`, 고스트 투과 `0`), `<44px` 버튼 `0건`** | **전 해상도 무왜곡·고스트 투과·콘페티 이탈 0** |
| **가로 넘침 / 가시 말줄임 / `ux-audit` (390 터치)** | `overflowX: 0`, `truncatedVisible: []`, `ux-audit` `small: []` *(단 `reduced-motion`에서 `padMatchesNoFeedbackRegex: true`)* | **`overflowX: 0`, `truncatedVisible: []`, `ux-audit` `/reaction-time` `small: []` (0건), `noFeedback: []` (0건), `zoomInputs: []`, `noSelectCallout: 0`, `touchNone: []`, `reduced-motion`에서도 `padMatchesNoFeedbackRegex: false`** | **전항 통과** |
| **WCAG 2.1 텍스트 대비 (≥ 4.5:1, 390px)** | 실패 **2건** (`waiting` 부제 `"Don’t click yet"` **`2.85:1`**, `early` 부제 `"Click to retry"` **`4.01:1`**) | **실패 0건** — 7개 DOM 캡처(6상태+`reduced`, `19+19+18+19+21+23+23 =` 총 **142건**) 자동 스윕 **0실패, 최저 `5.11:1`**(`Play again`, `#fff3dc`/`#b3431f`, 차저 `5.52:1` `—` `#b3431f`/`#fffdf7`), `waiting`/`early` 부제 전항 통과 | **텍스트 대비 실패 2→0건 완전 해소** |
| **WCAG 2.1 비텍스트 대비 (≥ 3.0:1, 390px) & 색각 이중 신호** | 실패 **6종** (`idle`/`result` 패드 `1.00:1`, `stat-pill`/`overlay-panel` `1.00:1`, 테두리 `1.67~2.57:1`), `waiting`/`early` 동색 빨강·도형/심볼 `0` | **실패 0건** — 7개 DOM 캡처 총 **45건** 자동 스윕 **0실패, 최저 `3.56:1`**(`waiting` `#9b241c` → `ready` `#32c763` 색각 휘도 도약), 카드 테두리 vs 종이 `9.76:1`, 스탯·음소거 테두리 `8.15:1`, `waiting` 패드 vs 카드 `6.45:1`·테두리 `12.22:1`, `ready` 테두리 vs 패드 `5.71:1`, `result` 테두리 vs 카드 `5.35:1` + **5상태 SVG 아이콘·패턴(스톱워치 / 도트+모래시계 / 이중 링+번개 / 사선 띠+X / 티어 스파크) & 상단 배지(`READY`/`WAIT`/`GO!`/`TOO SOON`/티어)** | **비텍스트 6종 실패→0건 + 5상태 색각 이중 부호화 완비** |
| **`prefers-reduced-motion: reduce` & 세계관·진행 구조** | `padMatchesNoFeedbackRegex: true`, 5회 블록 진행·최근 기록·티어 피드백 전무, 남보라 네온 박스(`14.06:1`) 충돌 | **`padTransitionDuration: "0s"`, `padTransitionProperty: "none"`, `boardInAnimationName: "none"`, `reactionMsHasAnimPop: false`, `stuckAnimFloatCount: 0`, `statPulseAnimationNames: ["none","none","none"]`, `overlayCanvasDrawnPixels: 0`, `padMatchesNoFeedbackRegex: false` · `GARDEN_PAPER_BOARD` 크림 종이 정원 판 + 고정 `Set k/5` 진행 핍·`Last 5` 5칸 기록 스트립(최속 강조)·속도 티어(`Lightning`/`Fast`/`Steady`/`Warming up`)·직전/최고 대비 델타·`GameOverlay tone="cozy"`** | **모션 억제 무결성·정원 세계관·5회 블록 구조 통합** |
| **자동 게이트 (`build`·`vitest`·`consistency`·E2E)** | `vitest` 175/175(`garden.test.ts` 부재, `GameReaction.test.tsx` 3건) | **`pnpm build`(325/325, Reaction Time ESLint 경고 0) · `vitest` 190/190(`reaction/engine` 19 + `reaction/garden` 7 + `GameReaction` 11 + `gardenRollout` 5 + `gameStats.consistency` 110 + `strategyClaims` 32 + `trademarkNames` 6) · `consistency.mjs` 118쪽 모순 0/미연결 0 · `e2e/garden-frame` `[b] reaction-time`(3.3s, 390·1440) · `e2e/smoke` `reaction-time`(492ms) 전항 통과** | **전항 통과** |

### 1-2. 자연 플레이 5판 실측 (`c88b4b0`, `Math.random`·정상 모션, `/reaction-time?ref=qa`, `/api/**`·`/s/**` 차단)

| 판 ID | 뷰포트·입력 | 첫 준비(ms) | 시도 결과 (`Last / Avg / Best`) | 결과 모달 | `best:reaction-time` 저장 | `stats:reaction-time` | 차단 요청(`/api/**`·`/s/**`) | 비-API 콘솔/페이지 오류 | 긴 프레임(>50ms) 로드/플레이 · maxPlayMs | 특수 검증 |
|---|---|---:|---|---|---|---|---:|---|---|---|
| `nat-390-g1-touch-5rounds-newbest` | `390×844` 터치 | 608 | R1 `300` → 조기 `Too soon!` → R2 `571` → R3 `184` → R4 `377` → R5 `412` (`412ms / 369ms / 184ms`, `Set 5/5`) | R1·R3 `New best!` | `"184"` | `{"plays":5,"wins":0}` | 12 | 0 / 0 | 1 (`87ms`) / 0 · `0ms` | **`compatClickProbe` PASS**(`50ms` 지연 compat click 이중 발화 `0`, `phase: "waiting"` 유지), `earlyProbe` `TOO SOON` 시 `stats` 불변(`plays=1`), **`headerClsPx: 0` · `boardStretchPx: 0` · `padStretchPx: 0` · `hintClsPx: 0`**, `Play again` `44.1px`, `padTabIndexDuringModal: -1`, 불투명 `rgb(42, 26, 12)`·`overflow: hidden`, `Last 5` `["300","571","184","377","412"]` |
| `nat-390-g2-touch-best-reload` | `390×844` 터치 | 605 | R1 `360` → R2 `930` → 새로고침 (`— / — / 360ms`) | R1 `New best!` → R2 미노출 | `"360"` (보존) | `{"plays":2,"wins":0}` | 15 | 0 / 0 | 0 / 0 · `0ms` | 느린 2회차에서 `New best!` 억제·`best="360"` 보존·`plays=2` 정상, 새로고침 후 `Last — / Avg — / Best 360ms`·`phase="idle"`·`Restart` 비활성 복원 정상 |
| `nat-390-g3-touch-ux8-mute-visibility` | `390×844` 터치 | 592 | R1 `470` → 2탭 리셋 → 백그라운드 복귀 R2 `486` | R1 `New best!` | `"470"` (보존) | `{"plays":2,"wins":0}` | 8 | 0 / 0 | 0 / 0 · `0ms` | **UX #8 2탭 리셋 PASS**(1탭 확인 바 노출·대기 취소 `phase="idle"`·`Cancel`/`Confirm` `44px`, `Cancel` `Set 1/5` 유지, `Confirm` `Set 0/5` 초기화 및 `best="470"` 보존), Mute `"1"→"0"`, **`visibilitychange` PASS**(`3200ms` 숨김 중 `timerFiredWhileHidden: false`·`Paused` 전환) |
| `nat-1440-g4-desktop-mouse-transition-mousedown` | `1440×900` 마우스 | 594 | R1 `221` → R2 `75` → R3 `634` (`634ms / 310ms / 75ms`) | R1·R2 `New best!` → R3 미노출 | `"75"` | `{"plays":3,"wins":0}` | 10 | 0 / 0 | 0 / 0 · `0ms` | **0ms 즉각 전환 실증**(`t=0 / 20 / 59 / 106 / 211ms` 전원 `rgb(50, 199, 99)`·`transitionDuration: "0s"`), **`onPointerDown` 즉시 측정 실증**(`180ms` 홀드 중 `result`·`mouseup` 이중 발화 `0`) |
| `nat-1440-g5-desktop-keyboard-focusguard-cleanup` | `1440×900` 키보드 | 617 | `Space` 시작/반응 `507` (`507ms`) → SPA 이탈 | `New best!` | `"507"` | `{"plays":1,"wins":0}` | 12 | 0 / 0 | 0 / 0 · `0ms` | **전역 `keydown` 보호 전항 PASS**: `Mute` 포커스+`Enter` 음소거 토글·패드 비하이재킹, `waiting` 중 `e.repeat` 무시, `Restart` 포커스+`Space` 확인 바 오픈·`Escape` 닫기, SPA 언마운트 `AudioContext` `1/1 close` |

- **불변 경계 확인**: 5판 전 판에서 `overflowX = 0`, 비-API 콘솔·페이지 오류 **0/0**, 플레이 긴 프레임 **0건**(`maxPlayLongTaskMs: 0ms`), 기존 저장 형식(`best:reaction-time` 정수 문자열, `stats:reaction-time` `{"plays":N,"wins":0}`) 불변, Reaction Time 신규 `localStorage` 키 **0개**(`newReactionKeys: []`)다.
- **실측 참고 1건 (`mobileCenterTapProbe`, 후속 S 폴리시 대상)**: 모바일 `390×844` 터치에서 신기록(`New best!`) 라운드의 `ready` 패드 **정중앙**을 단일 탭하면, `pointerdown` 시 `GameOverlay`가 동기 마운트(`GameReaction.tsx:238, 657, 739`)되어 `Play again` 버튼이 손가락 바로 아래에 배치되면서 같은 탭의 `touchend` compat `click`이 `Play again`에 전달된다(`pointerdown:reaction-pad → pointerup:new-best:Play again → click:new-best:Play again`, `best: "201"` 저장은 정상이나 `New best!` 모달이 즉시 닫히고 `waiting`으로 전환). 상단/외곽 탭이나 데스크톱 마우스·키보드에서는 재현되지 않으며, 후속 S 폴리시 PR에서 모달 버튼 클릭 유예(guard)로 해결할 예정이다.

### 1-3. 결정적 장면 캡처 12장 (Before `cc26f27` 12장면과 1:1 대응)

| 번호 (`01`~`12`) | 파일 접미사 (`reaction-time-c88b4b0-after-*.png`) | 뷰포트 (PNG 픽셀) | 스탯 (`Last / Avg / Best`) | 페이즈 · 배지 · 카드 / 패드 크기 | 장면 요약 (`scrollY=0`, `overflowX=0`, `statRows=1`) |
|---:|---|---|---|---|---|
| `01` | `360-1first` | `360×740` (`720×1480`) | `— / — / —` | `idle` · `READY` · `328×344` / `300×224` | 소형 모바일 최초 진입 (1줄 `44px` 헤더, 크림 정원 종이 카드, 스톱워치 SVG, `Set 0/5`·`Last 5`, 클리핑 `0px`) |
| `02` | `360-2newbest-det` | `360×740` (`720×1480`) | `182ms / 205ms / 182ms` | `newbest` · `FAST` · **`328×344`** / `300×224` | 소형 모바일 `New best!` 모달 (보드 신장 **`0px`**, 불투명 백드롭·콘페티 수납, `PLAY NEXT` 폴드 잘림 해소, `Play again` `≥44px`) |
| `03` | `390-1first` | `390×844` (`780×1688`) | `— / — / —` | `idle` · `READY` · `358×344` / `330×224` | 모바일 터치 최초 진입 (1줄 `44px` 헤더, 미시도 `—`, 모바일 `Tap` 네이티브 문구, `Click`/`Space` 0건) |
| `04` | `390-2waiting-det` | `390×844` (`780×1688`) | `— / — / —` | `waiting` · `WAIT` · `358×344` / `330×224` | 모바일 대기 (`#9b241c` 크림슨+도트 패턴+모래시계 SVG, 부제 대비 통과, 힌트 `20px` 고정) |
| `05` | `390-3ready-det` | `390×844` (`780×1688`) | `— / — / —` | `ready` · `GO!` · `358×344` / `330×224` | 모바일 신호 (`#32c763` 에메랄드+이중 링+번개 SVG, `waiting` 대비 휘도 도약 `3.56:1`, 0ms 전환) |
| `06` | `390-4early-det` | `390×844` (`780×1688`) | `— / — / —` | `early` · `TOO SOON` · `358×344` / `330×224` | 모바일 조기 탭 오류 (`#f6d265` 황금 앰버+사선 띠+X SVG로 `waiting`과 색·휘도·형태 완전 분리) |
| `07` | `390-5result-det` | `390×844` (`780×1688`) | `246ms / 224ms / 198ms` | `result` · `STEADY` · `358×344` / `330×224` | 모바일 일반 결과 (3자리 ms 진입에도 **헤더 1줄 `44px` CLS `0px`**, `Set 3/5`, `Last 5` 최속 `198` 강조, `+48 ms vs last · Best 198 ms`) |
| `08` | `390-6newbest-det` | `390×844` (`780×1688`) | `182ms / 205ms / 182ms` | `newbest` · `FAST` · **`358×344`** / `330×224` | 모바일 `New best!` 정상 모션 (헤더·카드·힌트 **CLS `0px`**, 불투명 백드롭·콘페티 내부 수납, 동기화 힌트) |
| `09` | `390-7reduced-det` | `390×844` (`780×1688`) | `182ms / 205ms / 182ms` | `newbest` · `FAST` · **`358×344`** / `330×224` | 모바일 `prefers-reduced-motion: reduce` `New best!` (콘페티 `0px` 미렌더·`.anim-pop`·`.anim-board-in` 억제, 동일 무왜곡 레이아웃) |
| `10` | `1440-1first` | `1440×900` (`1440×900`) | `— / — / —` | `idle` · `READY` · `480×384` / `444×256` | 데스크톱 최초 진입 (`GARDEN_PAPER_BOARD` 크림 종이 판, 1줄 `44px` 헤더, `Space` 키보드 안내) |
| `11` | `1440-2ready-det` | `1440×900` (`1440×900`) | `— / — / —` | `ready` · `GO!` · `480×384` / `444×256` | 데스크톱 신호 (`#32c763`+이중 링+번개 SVG, `Or press Space!` 표시, 하단 힌트 `20px` 유지) |
| `12` | `1440-3newbest-det` | `1440×900` (`1440×900`) | `182ms / 205ms / 182ms` | `newbest` · `FAST` · **`480×384`** / `444×256` | 데스크톱 `New best!` 모달 (불투명 백드롭·콘페티 내부 수납·`cozy` 카드 `338×211.2`, 고스트 투과 `0`) |

---

## 2. 순서반전 이중 블라인드 X/Y 3인 확정 집계 (D-1210-07 정본)

작성·구현 세션과 분리된 **신규 독립 블라인드 리뷰어 3명**에게 중립 파일명(`01.png`~`12.png`)·PNG 메타 청크 0(`IHDR`/`IDAT`/`IEND`만 유지)·동일 `mtime`(`2026-12-22T00:00:00.000Z`)·SHA-256 역전 일치 12/12 검증을 거친 순서반전 X/Y 번들(`bundle-ab`: `X=Before, Y=After` / `bundle-ba`: `X=After, Y=Before`)만 전달해 단독 비교 채점한 결과다.

| 리뷰어 | 번들(순서) | 원본 승자 | After (/10) | Before (/10) | 페어 Δ (/10) | After 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | Before 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | 8축 Δ |
|---|---|---|---:|---:|---:|---|---|---:|
| `rt-xy-1-1222` | `bundle-ab` (X=Before `cc26f27`, Y=After `c88b4b0`) | **Y (After)** | **6.8** | 3.4 | **+3.4** | `2 · 2 · 2 · 2 · 1 · 2 · 2 · 3` = **16** | `1 · 1 · 1 · 1 · 0 · 1 · 1 · 0` = **6** | **+10** |
| `rt-xy-2-1222` | `bundle-ba` (X=After `c88b4b0`, Y=Before `cc26f27` · 순서반전) | **X (After)** | **7.8** | 3.2 | **+4.6** | `3 · 2 · 2 · 2 · 2 · 2 · 3 · 3` = **19** | `1 · 1 · 1 · 1 · 0 · 1 · 1 · 1` = **7** | **+12** |
| `rt-xy-3-1222` | `bundle-ab` (X=Before `cc26f27`, Y=After `c88b4b0`) | **Y (After)** | **7.3** | 2.4 | **+4.9** | `3 · 2 · 2 · 2 · 1 · 2 · 3 · 3` = **18** | `1 · 1 · 0 · 1 · 0 · 1 · 1 · 0` = **5** | **+13** |
| **확정 집계** | **순서반전 포함 3/3 만장일치 (11연속 전원일치·역대 최고 Δ 신기록)** | **3/3 After 승** | **평균 7.30** *(편차 1.0 ≤ 2.0)* | **평균 3.00** *(편차 1.0 ≤ 2.0)* | **+4.30** *(기준 단독 2.87 대비 +4.43)* | **각 축 중앙값 합계 18 / 24** (`3·2·2·2·1·2·3·3`, **개별 합계 중앙값 18/24 완전 일치**) | **각 축 중앙값 합계 6 / 24** (`1·1·1·1·0·1·1·0`, **개별 합계 중앙값 6/24 완전 일치**) | **+12 (개별 +10~+13)** |

- **D-1210-07 판정**: **통과 확정** — After 평균 **`7.30 / 10`**이 같은 회차 Before 평균(**`3.00 / 10`**, 기존 Simon `+4.23`을 경신한 역대 최고 페어 Δ **`+4.30`**) 및 기준 채점 단독 전 점수(**`2.87 / 10`**, Δ **`+4.43`**)를 모두 목표 개선폭(`Δ ≥ +2.5`) 이상으로 압도적으로 초과했으며, 3인 편차 `1.0 ≤ 2.0`, 순서반전(`bundle-ba`) 포함 **3/3 만장일치 After(PR #915) 승(11연속 전원일치)**이다.

---

## 3. 사전 가설 (`Ha · Hb · Hc`) 실측 Δ 비교 및 장부 갱신 (`7 / 24 → 18 / 24`)

> **총괄 및 산술 정합**: 장부 8축은 **각 축 중앙값 `[3, 2, 2, 2, 1, 2, 3, 3]` = 합계 `18 / 24`**(개별 리뷰어 합계 `16·19·18`의 중앙값 `18 / 24`와 100% 일치, `첫 10초`·`모바일 390`·`세계관` 3축 만점 **`3/3`**)로 확정해 기존 기준 장부(PR #913, `cc26f27`) **`7 / 24`**(`[1, 1, 1, 1, 0, 1, 1, 1]`) 대비 **실제 Δ `+11`**(사전 가설 **Δ `+9`**, 목표 `7 → 16/24` 초과 · X/Y Before 중앙값 `6/24` 대비 **Δ `+12`**)을 산술 100% 일치시킨다. **Ha·Hb·Hc 8개 가설 축 전원 100% 달성**(`세계관 +2`·`첫 10초 +2` 초과 달성 포함)으로 반증 축 **0건**을 기록했다.

| 가설 | 대상 축 (사전 가설) | 기준 장부 (PR #913) | 사후 장부 (PR #915) | 장부 실측 Δ | 블라인드 페어 3인 (Before → After) | 판정 및 근거 |
|---|---|---:|---:|---:|---|---|
| **Ha** | 세계관 (+1) | 1 | **3** | **+2 (초과 달성·만점)** | `0→3`, `1→3`, `0→3` (3/3 상향, 만장일치 만점 `3`) | **초과 달성 (+2, 만점 `3/3`)** — `GARDEN_PAPER_BOARD` 크림 종이 정원 판 + 호두나무 테두리 + 5상태 정원 SVG 아이콘/패턴 + `GameOverlay tone="cozy"` 불투명 카드 |
| **Ha** | 읽기 쉬움 (+1) | 1 | **2** | **+1** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성** — WCAG 7개 DOM 캡처 텍스트 142건 0실패(최저 `5.11:1`, `waiting`/`early` 부제 통과)·비텍스트 45건 0실패(최저 `3.56:1`), `waiting`/`ready`/`early` 색·휘도·도형 완전 분리, 불투명 백드롭으로 고스트 투과 `0` *(모달의 `SET`/`LAST 5` 차단·`182ms` vs `182 ms` 공백 불일치·`STEADY` 배지 중복으로 3점 보류)* |
| **Ha** | 첫 10초 (+1) | 1 | **3** | **+2 (초과 달성·만점)** | `1→2`, `1→3`, `1→3` (3/3 상향, 중앙값 만점 `3`) | **초과 달성 (+2, 만점 `3/3`)** — 첫 준비 `592~617ms`, 명확한 스톱워치 패드 경계·미시도 `—`·`ms` 단위·1줄 `44px` 헤더·모바일 `Tap` 네이티브 문구로 첫인상과 규칙 이해 완성 |
| **Hb** | 조작감 (+1) | 1 | **2** | **+1** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성** — `0ms` `transition: none` 즉각 전환 + `onPointerDown` 즉시 측정 + `idle→waiting` `50ms` 지연 compat click 이중 발화 `0` + 전역 `keydown` 포커스·`e.repeat` 가드 + UX #8 2탭 `Restart` + `visibilitychange` 취소 + `Play again` `44.1px` *(데스크톱 `Tap` 카피 잔류·`mobileCenterTapProbe` 정중앙 탭 모달 통과로 3점 보류)* |
| **Hb** | 모바일 390 (+2) | 1 | **3** | **+2 (달성·만점)** | `1→2`, `1→3`, `1→3` (3/3 상향, 중앙값 만점 `3`) | **달성 (+2, 만점 `3/3`)** — `360`/`390` 전 상태 1줄 `44px` 고정폭 HUD(`headerClsPx: 0`), 하단 힌트 `20px` 고정(`hintClsPx: 0`), `New best!` `boardStretchPx: 0px`·`PLAY NEXT` 폴드 잘림 해소, `ux-audit` `small: []`/`noFeedback: []`, 모바일 `Click`/`Space` 문구 `0건`, `overflowX: 0` |
| **Hc** | 손맛 (+1) | 1 | **2** | **+1** | `1→2`, `1→2`, `0→2` (3/3 상향, 만장일치 `2`) | **달성** — 0ms 즉각 전환 스냅감, 신호/성공/신기록/오류 효과음 분리·`AudioContext` `1/1 close`, 콘페티 `overflow: hidden` 내부 수납, `reduced-motion` 고착 `0`·캔버스 픽셀 `0`·`noFeedback: false`, 플레이 긴 프레임 `0건`(`maxPlayLongTaskMs: 0ms`) |
| **Hc** | 난이도 곡선 (+1) | 0 | **1** | **+1** | `0→1`, `0→2`, `0→1` (3/3 상향, 중앙값 `1`) | **달성** — `engine.ts` 1~3초 랜덤 대기·5회 이동 평균 규칙 불변 위에서 `Set k/5` 진행 핍·`Last 5` 최속 강조·4단계 속도 티어·직전 대비 델타를 가시화 *(단일 반응 루프의 페이크/변주 및 등급 컷오프 기준표 부재로 2점 보류)* |
| **Hc** | 다시 하고 싶음 (+1) | 1 | **2** | **+1** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성** — `Set k/5` + `Last 5` 복기·티어/델타 동기 부여·`quietNext`·`best:reaction-time`/`stats:reaction-time` 무결성 *(신기록 모달 시 `SET`/`LAST 5`·평균 `205ms`·다음 티어 기준 은폐로 3점 보류)* |
| **합계** | **8축 총합** | **7 / 24** | **18 / 24** | **+11** *(가설 +9)* | **각 축 중앙값 `18/24` (개별 `16·19·18` 중앙값 `18/24`, X/Y Before 중앙값 `6/24` Δ `+12`)** | **Ha·Hb·Hc 8개 가설 축 100% 달성 (`세계관 +2`·`첫 10초 +2` 초과 달성, 3축 만점 `3/3`) · 반증 0건** |

---

## 4. 승자(After) 3인 공통 잔존 약점 TOP 3 및 실측 참고 1건 (후속 S 폴리시 후보)

이번 사후 채점은 **통과·확정(`7.30/10`, 역대 최고 페어 Δ `+4.30`, 11연속 3/3 전원일치, 장부 `18/24`)**이며, 독립 블라인드 리뷰어 3명이 공통으로 지적한 3건과 실측 프로브 1건은 후속 소규모(S) 폴리시 및 공용 셸 과제로 남긴다(본 PR은 문서 전용, 코드 수정 0).

1. **`New best!` 모달의 `SET`/`LAST 5`·평균·티어 기준 은폐 및 시각 마무리 (`02·08·09·12.png`)**: 불투명 암갈색 백드롭(`#2a1a0c`)이 패드와 함께 상·하단 `Set 4/5`·`Last 5` 스트립까지 모두 가려 세트 요약·평균(`205ms`)·단축폭·다음 등급 컷오프를 확인할 수 없으며, 모달 상·하단 암갈색 여백, `2 more games for Daily Three — one more?`의 `more?` 고아 줄바꿈, 점선 밑줄 `Next:` 링크 및 파란 `FAST` 배지 톤 분리가 지적됐다.
2. **소소한 시각·카피 불일치 및 공용 셸 이질감 (`01·03·07·10~12.png`)**: 상단 HUD(`182ms`) vs 패드(`182 ms`)의 단위 공백 불일치, `result` 상태 상단 스트립과 패드 중앙의 `STEADY` 배지 중복, `idle` `Restart` 비활성 배경(베이지 vs 흰색) 의미 모호, `GOAL` 문구 끝 마침표·중점 구두점(`turns green. · 👆`), 데스크톱(`1440px`) `Tap` 카피 잔류, 공용 헤더 OS 3D 스피커 이모지 혼용이 공통으로 지적됐다.
3. **등급 컷오프·목표 시각화 및 단일 루프 난이도 곡선 평탄 (`07·10~12.png`)**: `Fast`/`Steady` 등의 ms 기준선(150/200/250ms)이나 다음 티어까지 남은 ms 목표가 화면에 드러나지 않으며, `engine.ts` 단일 반응 루프 특성상 페이크·변주 단계 없이 난이도 곡선이 평탄하다.
4. **[실측 참고 · 후속 S 폴리시 필수] 모바일 `New best!` 정중앙 탭 `Play again` 클릭-스루 (`mobileCenterTapProbe`, `GameReaction.tsx:238, 657, 739`)**: 모바일 터치에서 신기록 라운드의 `ready` 패드 정중앙을 탭할 때 `pointerdown`으로 동기 마운트된 `Play again`에 같은 탭의 `touchend` compat `click`이 전달돼 `New best!` 모달이 즉시 닫히고 `waiting`으로 전환되는 현상이 실측 확인됐다. 후속 S 폴리시 PR에서 모달 오픈 직후 짧은 클릭 유예(guard)로 해결한다.
