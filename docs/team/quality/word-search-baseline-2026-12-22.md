# Word Search (`word-search`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`5c591b059dde7407019983addbffb036b5d49b0b`** (`5c591b05` — 본 문서의 모든 소스 줄 번호와 실측 수치는 `5c591b05` 기준)
> 캡처 경로: `docs/team/quality/captures/word-search/01.png` ~ `12.png` (12장) · 계측 로그 `docs/team/quality/captures/word-search/word-search-5c591b05-before-log.json` (로컬 정적 빌드 `out/` · `?ref=qa` · `/api/**` 차단 · `baseUrl: "static-out-bundle"`)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-23.md`)**: `word-search`는 최근 4일 지표에서 `12-20` **98위(`0명 / 0건`, 대상 100개)**, `12-21` **98위(`0명 / 0건`, 대상 100개)**, `12-22` **98위(`0명 / 0건`, 대상 100개)**, `12-23` **88위(`0명 / 0건`, 대상 90개)**를 기록했으며(`2026-12-23` 창 `2026-12-08 01:18 ~ 2026-12-22 01:18 UTC`, 표본 부족), 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다(`scripts/metrics-unscored-rank.mjs` 단독 CLI 실행은 로컬 Cloudflare 자격 증명 부재로 `측정 없음(CF_ACCOUNT_ID·CF_API_TOKEN 없음)` 확인).
- **7일 창 (`게임×결과`·점수 등록 상위 표)**: 최근 4일 지표(`2026-12-20` ~ `2026-12-23`, 주간 외부 사람 `11→10→10→7명`) 모두 상위 표 미등재(14일 누적 `0명 / 0건`).
- **기준값 판정**: `view 0`, `n = 0 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측·저장 계약 확인 ([치명] `recordResult` 완전 누락 및 `0`초 저장 동기화 유실 위험)**:
  - `src/components/GameRenderer.tsx:134, 212-213`이 `storageKey="best:word-search"`를 전달하고, `src/components/games/GameWordSearch.tsx:23-32, 84-86, 224-236`이 클리어 시 `localStorage.setItem(storageKey, JSON.stringify(elapsed))`로 정수 초 단위 최단 시간을 저장한다(`src/lib/auth/mergeRules.ts:11, 46` `'word-search': 'minPositive'`, `src/lib/leaderboard.ts:4-93` 리더보드 미등록 `hasLeaderboard('word-search') === false`).
  - **정수 초 `0` 저장 오염 위험**: `elapsed`가 `Math.floor((Date.now() - startRef.current) / 1000)`(`GameWordSearch.tsx:114, 215`)이라 1초 미만 클리어 시 `0`이 저장되는데, `mergeRules.ts:11, 46`의 `minPositive` 규칙은 `0`을 "기록 없음"으로 간주하므로 동기화 시 기록이 유실될 수 있다.
  - **`recordResult` 완전 누락 (CI 조용한 우회)**: `src/lib/games/gameMeta.ts:96, 196-198`은 비-endless 클리어형 퍼즐(`isEndless('word-search') === false`)로 정의하나, `GameWordSearch.tsx:1-422`에는 `recordResult`와 `recordFinish` 호출이 **0건**이다. 자연 완주 실측에서도 `stats:word-search === null`이며 `'win'` 퍼널 비콘(`src/lib/gameStats.ts:72-84` `sendHit('word-search', 'win')`)이 영구 누락된다. `src/lib/gameStats.consistency.test.ts:28-30`의 `if (!usesFinish && !usesResult) continue` 분기 때문에 자동 테스트가 이 누락을 잡지 못하고 통과한다.

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성·엔진 프로브 요약 (`5c591b05`, 프로덕션 `out/`)

- **자연 플레이 2판** (`naturalPlayCompletions`, 실 `Math.random`·실 `Date.now` · 100% 헤드리스 Playwright · `/word-search?ref=qa` · `/api/**` 차단):

| 판 ID | 뷰포트·입력 | 첫 준비(`firstReadyMs`) | 완주 단어 수 | `best:word-search` | `stats:word-search` | `played:all` | 모달 요약 / Best 칩 | 콘솔 / 페이지 오류 |
|---|---|---:|---:|---|---|---|---|---|
| `nat-390-touch` | `390×844` 터치/포인터 | 352 ms | 7 / 7 | `"1"` | **`null` (누락!)** | `["word-search"]` | `All 7 words · 00:01` / `00:01` | `0 / 0` |
| `nat-1440-desktop` | `1440×900` 데스크톱 | 357 ms | 7 / 7 | `"1"` | **`null` (누락!)** | `["word-search"]` | `All 7 words · 00:01` / `00:01` | `0 / 0` |
| **요약** | 2뷰포트 | 352~357 ms | **2/2 완주** | 저장 정상 | **2/2 누락 (`recordResult` 0)** | 정상 | 정상 | **총 `0 / 0`** |

- **조작·접근성·안전장치·모션·엔진 프로브 (`390×844` 터치 + `1440×900` 데스크톱 + 엔진 200시드)**:
  - **[치명] 단절된 사각 셀 하이라이트·교차 1색 덮어쓰기·드래그 실시간 철자 프리뷰 부재**: `GameWordSearch.tsx:341-366`은 찾은 단어를 `rounded-[3px]` 개별 사각 셀(`hsl(hue 70% 45% / 0.55)`)로만 칠해 대각선 단어가 모자이크처럼 끊어져 보이며(`06/07/11.png`), `:241-252`의 `if (!map.has(cellKey(cell))) map.set(cellKey(cell), hue)`(`:248`)는 두 단어가 교차할 때 먼저 찾은 1개 색상만 남겨 뒤 단어 경로를 끊는다. 드래그 중에는 하늘색 `--accent`(`#8fd3ff`)에 노란 글로우(`boxShadow: '0 0 10px rgba(251,191,36,0.6)'`, `:346-347`)가 어긋나게 겹치고, 현재 긁고 있는 철자열을 보여 주는 프리뷰 배지가 전혀 없다(`02/05/10.png`).
  - **[치명] 엄격 45° 비스냅 드래그 · 0행/10행 `touch-action: pan-y` 충돌 · 우연 중복 스펠링 오답**: `src/lib/games/wordsearch/engine.ts:87-102`의 `lineBetween(anchor, end)`는 `rowDist === 0 || colDist === 0 || rowDist === colDist` 정확 일치만 허용해 대각선 드래그가 1칸만 어긋나도 `null`을 반환, `GameWordSearch.tsx:135`에서 `[anchor]` 1칸으로 즉시 풀려 버린다. 또한 `:343`이 0행과 10행에 `touchAction: 'pan-y'`를 지정해(실측 `row0: "pan-y"`, `row5: "none"`, `row10: "pan-y"`), 200시드 중 **193/200판(96.5%)·436단어**가 접촉하는 상·하단 끝 줄에서 세로/대각선 터치 드래그가 브라우저 스크롤(`onPointerCancel`, `:171-182`)로 끊길 위험이 크다. `engine.ts:203-214` `checkSelection`은 배치 좌표 일치만 인정해 랜덤 채움 글자에서 우연히 생성된 동일 스펠링(200시드 중 **10/200판(5.0%)·12건**)을 드래그하면 오답 처리된다.
  - **[치명] `400ms` 오버레이 쉴드 부재 · UX #8 무확인 초기화 · `visibilitychange`/`blur` 타이머 미정지**:
    - **`400ms` 쉴드 실패 (`overlayShield400ms`)**: 클리어 직후 **`earlyCheckMs: 62ms`**에 모달 `New Game` 버튼을 클릭하자 `buttonDisabledImmediately: false`, `clickPassedThroughImmediately: true`로 즉시 모달이 닫히고 `found: "0"`으로 초기화됐다(`GameWordSearch.tsx:378-385`).
    - **UX #8 확인 모달 실패 (`ux8ConfirmModal`)**: 단어 2개 발견(`foundBeforeNewGame: "2"`) 상태에서 헤더 `New Game` 1클릭 시 확인 대화상자 `0건`(`confirmDialogVisibleCount: 0`)으로 즉시 `foundAfter1ClickNewGame: "0"` 초기화됐다(`:119, 313`).
    - **타이머 일시정지 실패 (`visibilityAndBlurTimerPause`)**: `timeBeforeHide: "00:01"`에서 `document.hidden = true` + `visibilitychange` + `window.blur` 후 `2,300ms` 대기 뒤 복귀하자 **`timeAfterHide: "00:04"`**로 계속 증가했다(`pausedOnHiddenOrBlur: false`, `:111-117` 벽시계 감산 전용).
  - **[치명] 키보드 접근성 0% · `:focus-visible` 완전 실종 · 121개 Tab 지옥 (`keyboardAndFocusVisible`)**:
    - `GameWordSearch.tsx:1-422`에 `keydown` 리스너가 **0건**(`hasKeydownListenerInComponent: false`, `hasKeydownModifierGuard: false`)이라 `ArrowRight`·`Enter` 입력이 완전 무반응(`activeR: "0"`, `activeC: "0"`, `selectionHighlightedCount: 0`)이다.
    - 121개 `<button role="gridcell">` 전원이 `tabIndex=0`(`totalGridCellTabStops: 121`, roving tabindex 부재)이며 `:365`가 `outline-none`만 두고 `focus-visible:ring-*`를 누락해 키보드 포커스 링이 아예 보이지 않는다(`cellOutlineStyle: "none"`, `cellBoxShadow: "none"`).
  - **`prefers-reduced-motion` (`reducedMotion`, `390×844`)**: `GameWordSearch.tsx:47-50, 67, 208, 330, 369`에서 `.ws-cell-pop`(`popClassCount: 0`), `.ws-strike-line`(`strikeAnim: "none"`, `strikeWidth: "52.7812px"`), `.ws-solved-flash`(`hasSolvedFlash: false`), `foundSpanAnim: "none"`은 정상 정지하나, 승리 시 공용 `GameOverlay.tsx:157`의 `<Confetti active={show} />` 캔버스(`confettiCount: 1`)가 마운트된다.
  - **엔진 200시드 프로브 (`engineProbe`, `src/lib/games/wordsearch/engine.ts:47-174`)**:
    - 7개 테마(`animals` 15 · `food` 14 · `space` 12 · `nature` 14 · `color` 12 · `tech` 13 · `misc` 12 = 원시 92단어, `OLIVE`/`CLOUD` 중복 2건 → 고유 **90단어**, 길이 **3~6글자** — 주석 `:51`의 `3–8 letters`와 실제 최장 6글자 불일치).
    - 200/200판 전원 7단어 배치 성공(`avgWordsPlaced: 7`), 8방향 분포 `0,1: 210` · `0,-1: 186` · `1,0: 207` · `-1,0: 156` · `1,1: 157` · `1,-1: 158` · `-1,1: 173` · `-1,-1: 153` (자연 순방향 3종 574건 / 역·상향 5종 826건).
    - 교차 발생 `60/200판(30.0%)`(평균 `0.38`교차, 최대 `3`교차), 0행·10행 접촉 `193/200판(96.5%)`, 우연 중복 스펠링 `10/200판(5.0%)`(12건).
    - UI는 `THEMES`를 전혀 노출하지 않고 매번 혼합 풀 고정 11×11·7단어만 출제하며, **테마 선택·난이도(격자 크기)·힌트·일일 시드(Daily)·일시정지·`View board`·`New Best!`가 전무**하다(결정적 캡처 시드 6의 판은 우연히 6/7 대각선·1/7 세로·0가로·0교차 편향이 그대로 노출됨).

- **결정적 장면 캡처 12장** (`docs/team/quality/captures/word-search/01.png` ~ `12.png`, `5c591b05`, `IHDR`/`IDAT`/`IEND` 클린 청크 · `mtime 2026-12-22T00:00:00Z` · 12/12 SHA-256 일치 · 0바이트 없음 · 오류 0/0):

| 파일 | 뷰포트 (PNG 해상도 · 크기) | `scrollY` | HUD (`w×h` · 행 수) | 보드 (`w×h` · 셀/글리프) | 장면 설명 |
|---|---|---:|---|---|---|
| `01.png` | `360×740` (`720×1480` · `168,685 B`) | `0` | `328×74` (2행, `New Game` 2줄) | `328×328.1` (`28.4px` / `11.2px`) | 소형 모바일 초기 화면(`0/7`, 분리 `[Found 0] of 7` 배지, 하단 힌트 `10.6px` 폴드 절단) |
| `02.png` | `360×740` (`720×1480` · `191,177 B`) | `0` | `328×74` (2행) | `328×328.1` | 소형 모바일 드래그 중(`STORM`, 하늘색 `--accent` + 노란 글로우 불일치, 철자 프리뷰 0) |
| `03.png` | `360×740` (`720×1480` · `202,766 B`) | `190` | 고정 헤더와 충돌·상단 절단 | `328×328.1` | 소형 모바일 하단 스크롤(`2/7` 발견 `STORM`+`RIDDLE` 취소선·힌트·`PLAY NEXT`, 스티키 헤더 HUD 침범) |
| `04.png` | `390×844` (`780×1688` · `181,651 B`) | `0` | `358×74` (2행, `New Game` 2줄) | `358×358` (`31.1px` / `11.2px`) | 표준 모바일 초기 화면(`0/7`, `11.2px` 소형 글리프, 다크 남보라 슬랩 vs 크림 셸) |
| `05.png` | `390×844` (`780×1688` · `207,991 B`) | `0` | `358×74` (2행) | `358×358` | 표준 모바일 45° 대각선 드래그 중(`FOREST`, 단절 사각 타일, 철자 프리뷰 부재) |
| `06.png` | `390×844` (`780×1688` · `185,248 B`) | `0` | `358×74` (2행) | `358×358` | 표준 모바일 `3/7` 발견(`FOREST`, `STORM`, `RIDDLE` 저대비 보라 `1.30:1`·모자이크화) |
| `07.png` | `390×844` (`780×1688` · `188,265 B`) | `0` | `358×74` (2행) | `358×358` | 표준 모바일 `6/7` 발견(6색 밀집, `RIDDLE`↔`LASER` 혼동, `MODEM` 보드 올리브 vs 목록 골드 불일치) |
| `08.png` | `390×844` (`780×1688` · `248,453 B`) | `0` | `358×74` (2행) | `358×358` (`stretch 0px`) | 표준 모바일 `Solved!` 클리어 모달(`tone="neon"`, 이중 테두리·중복 `New Game`·OS 이모지) |
| `09.png` | `1440×900` (`1440×900` · `104,445 B`) | `0` | `544×44` (1행) | `544×544` (`48.0px` / `16.8px`) | 데스크톱 초기 화면(크림 정원 vs 남보라 밤판 `14.06:1`, 최하단 힌트 `5.4px` 폴드 절단) |
| `10.png` | `1440×900` (`1440×900` · `116,447 B`) | `0` | `544×44` (1행) | `544×544` | 데스크톱 `1/7` 발견(`STORM`) + 대각선 드래그 중(`FOREST`, 철자 프리뷰 0) |
| `11.png` | `1440×900` (`1440×900` · `109,846 B`) | `0` | `544×44` (1행) | `544×544` | 데스크톱 `5/7` 발견(`STORM`, `FOREST`, `RIDDLE`, `SNAKE`, `MODEM` 다중 색상·취소선) |
| `12.png` | `1440×900` (`1440×900` · `176,252 B`) | `0` | `544×44` (1행) | `544×544` (`stretch 0px`) | 데스크톱 `Solved!` 클리어 모달(`All 7 words · 00:02`, `Best 00:02`, `View board`/공유 부재) |

- **레이아웃·터치·WCAG 2.1 + Machado CVD 실측 (`5c591b05`, `word-search-5c591b05-before-log.json` 기준)**:
  - **4뷰포트 레이아웃·CLS·HUD·폴드 (`overflowX = 0`, `CLS = 0`, `boardStretchPx = 0`, `overlayPanelOverflowPx = 0` 전 구간)**:
    - `360×740` (`firstReadyMs: 372`): HUD `328×74` **2행**(`New Game` `63×52px` 2줄 줄바꿈), 보드 `328×328.1`(셀 `28.4px`, 글리프 **`11.2px`**), 단어 목록 `328×46`, 힌트 `328×60`(**하단 `10.6px` 폴드 절단**), 오버레이 `324×298`.
    - `360×780` (`firstReadyMs: 353`): HUD `328×74` **2행**(`New Game` `63×52px` 2줄), 보드 `328×328.1`(셀 `28.4px`, 글리프 **`11.2px`**), `foldClipPx: 0`.
    - `390×844` (`firstReadyMs: 370`): HUD `358×74` **2행**(`New Game` `63×52px` 2줄), 보드 `358×358`(셀 `31.1px`, 글리프 **`11.2px`**), 단어 목록 `358×46`, 힌트 `358×40`(`foldClipPx: 0`), 오버레이 `354×298`.
    - `1440×900` (`firstReadyMs: 357`): HUD `544×44` 1행(`New Game` `96.5×44`), 보드 `544×544`(셀 `48.0px`, 글리프 `16.8px`), 단어 목록 `544×20`, 힌트 `544×40`(**하단 `5.4px` 폴드 절단**), 오버레이 `376.2×278`.
  - **`scripts/ux-audit.mjs` (`390×844` 터치)**: `small`: **121건**(11×11 격자 `<button>` 셀 `31×31px` 전원 `<44px`), `touchNone`: **99건**(내부 9×11 셀), `noFeedback: []`, `zoomInputs: []`, `overflowX: 0`.
  - **WCAG 2.1 + Machado (2009) CVD 전수 감사 (`37쌍` 검사 — 일반 시력 `13/37` FAIL · CVD 포함 `15/37` FAIL)**:
    - **세계관 단절**: 밤 정원 슬랩 `#2e2342`/`#241c4a` vs 크림 정원 `#fffaf0` = **`14.06:1` / `15.06:1`**.
    - **구조 비텍스트 FAIL (3건, 기준 `≥ 3.0:1`)**: `board-surface vs slab-top` (`#2e2342` on `#2e2342`) **`1.00:1`**, `default-cell-bg` (`white/0.03` → `#342a48`) vs `board-surface` **`1.09:1`**, `board-border` (`white/25` → `#625a71`) vs `slab-top` **`2.24:1`** (정상·P/D/T 전원 실패).
    - **발견 셀 배경 `FOUND_HUES` 8색 전원 비텍스트 FAIL (`8/8`, 기준 `≥ 3.0:1`, 정상·P/D/T 전원 실패)** + **발견 단어 목록 4/8 텍스트 FAIL (기준 `≥ 4.5:1`)**:

| Hue (`FOUND_HUES`) | 발견 셀 배경 (`#342a48` 대비 N / P / D / T) | 발견 셀 흰 글자 (`#fff` 대비 N / P / D / T) | 발견 단어 목록 (`#241c4a` 대비 N / P / D / T) | 판정 |
|---:|---|---|---|---|
| `150` (초록) | `#277b5d` — **`2.60` / `2.77` / `2.47` / `2.58`** | `5.15` / `4.82` / `5.42` / `5.15` | `#5ae29e` — `9.56` / `10.18` / `9.13` / `9.37` | 셀 비텍스트 FAIL |
| `190` (시안) | `#276c89` — **`2.29` / `2.48` / `2.17` / `2.37`** | `5.85` / `5.39` / `6.15` / `5.59` | `#5acbe2` — `8.27` / `8.95` / `7.82` / `8.36` | 셀 비텍스트 FAIL |
| `275` (보라) | `#5b2289` — **`1.30` / `1.33` / `1.32` / `1.33`** | `10.32` / `10.05` / `10.08` / `9.94` | `#a95ae2` — **`3.92` / `3.73` / `4.07` / `4.05`** | **셀 + 목록 전원 FAIL** |
| `330` (핑크) | `#80225d` — **`1.47` / `1.25` / `1.61` / `1.47`** | `9.11` / `10.66` / `8.29` / `8.99` | `#e25a9e` — `4.62` / **`3.70`** / `5.22` / `4.62` | **셀 FAIL + 목록 Protan FAIL** |
| `45` (올리브/골드) | `#806530` — **`2.43` / `2.29` / `2.53` / `2.39`** | `5.49` / `5.84` / `5.28` / `5.54` | `#e2c05a` — `8.90` / `8.21` / `9.29` / `8.66` | 셀 비텍스트 FAIL + 색감 괴리 |
| `220` (파랑) | `#274089` — **`1.39` / `1.50` / `1.33` / `1.48`** | `9.63` / `8.92` / `10.05` / `8.98` | `#5a87e2` — **`4.48`** / `4.86` / **`4.24`** / `4.61` | **셀 + 목록 N/Deutan FAIL** |
| `15` (코랄) | `#803930` — **`1.62` / `1.40` / `1.76` / `1.60`** | `8.25` / `9.58` / `7.60` / `8.30` | `#e27c5a` — `5.42` / **`4.46`** / `6.01` / `5.33` | **셀 FAIL + 목록 Protan FAIL** |
| `100` (연두) | `#457b30` — **`2.63` / `2.73` / `2.53` / `2.58`** | `5.09` / `4.89` / `5.27` / `5.14` | `#87e25a` — `9.74` / `10.06` / `9.49` / `9.43` | 셀 비텍스트 FAIL |

    - **발견 셀 8색 간 Machado CVD 쌍별 치명 충돌 (`ΔE76 < 15`)**: 정상 `0쌍`, **Protan `2쌍`**(`275 vs 220` `ΔE=8.6` · `45 vs 100` `ΔE=8.6`), **Deutan `4쌍`**(`275 vs 220` **`ΔE=0.7` 사실상 동일** · `45 vs 100` **`ΔE=2.1`** · `15 vs 100` `ΔE=12.8` · `45 vs 15` `ΔE=14.2`), **Tritan `4쌍`**(`150 vs 190` `ΔE=7.1` · `330 vs 15` `ΔE=7.9` · `150 vs 100` `ΔE=11.0` · `190 vs 100` `ΔE=11.7`).
    - **통과 항목**: 기본 셀 글자(`12.16:1`), 드래그 선택(`#1c1917` on `#8fd3ff` `10.77:1`, 비텍스트 `8.23:1`), `New Game` 버튼(`10.77:1`), 미발견 단어 목록(`14.26:1`), 힌트(`8.99:1`), 승리 제목(`9.30:1`), `Next` 버튼(`11.54:1`), 발견 셀 흰 글자 8색 전원(`5.09~10.32:1`).

- **코드 핵심 줄 번호 (`nl -ba`, Before 커밋 `5c591b05` 기준) 및 카피·자동 게이트 대조**:
  - 저장·병합·계측·메타: `src/components/GameRenderer.tsx:134, 212-213`, `src/components/games/GameWordSearch.tsx:23-32, 84-86, 224-236` (`best:word-search` 저장; `recordResult`/`recordFinish` 0건), `src/lib/auth/mergeRules.ts:11, 46` (`minPositive`), `src/lib/games/gameMeta.ts:96, 196-198` (`isEndless === false`), `src/lib/leaderboard.ts:4-93` (`hasLeaderboard === false`), `src/lib/gameStats.ts:22-28, 59, 72-84, 90`, `src/lib/gameStats.consistency.test.ts:20-37` (`:30` 우회).
  - 엔진·UI 결함 지점: `src/lib/games/wordsearch/engine.ts:33-42` (`DIRECTIONS`), `:47-48` (`DEFAULT_SIZE=11`, `DEFAULT_WORD_COUNT=7`), `:51-65` (`THEMES` 7종 92→고유 90단어, 3~6글자), `:87-102` (`lineBetween` 엄격 45° 비스냅), `:116-144` (`tryPlaceWord`), `:151-174` (`newGame`), `:203-214` (`checkSelection` 좌표 일치 전용); `src/components/games/GameWordSearch.tsx:35` (`FOUND_HUES`), `:40-51` (`SCOPED_CSS`), `:66-67` (`useGameSound`, `useReducedMotion`), `:111-117` (벽시계 `setInterval` — `visibilitychange`/`blur` 부재), `:119` (`startNewGame` UX #8 무확인), `:122-221` (`cellFromPoint`·`updateSelection`·`onCellPointerDown`·`onBoardPointerMove`·`cancelDrag`·`endDrag`), `:203, 207, 217` (사운드 `error`/`match`/`eat`/`win`), `:241-252` (`foundCellHue` 교차 1색 덮어쓰기), `:277-318` (`GameShell` `compactHeader` 미사용·분리 `of 7` 칩), `:341-366` (`touchAction` 0/10행 `pan-y`, 하늘색 `--accent` + 노란 글로우, `rounded-[3px]` 단절 타일, `outline-none` 포커스 링 누락, 121개 `tabIndex=0`), `:378-385` (`GameOverlay tone="neon"`, `400ms` 쉴드 부재), `:389-419` (단어 목록 `hsl(hue 70% 62%)`); `src/components/game-shell/GameShell.tsx:44-49, 95-107, 150-200`, `src/components/game-shell/GameOverlay.tsx:31-37, 157`, `src/components/game-shell/GameButton.tsx:9-10`, `src/lib/sound/useGameSound.ts:18, 79, 101, 176`, `src/lib/games/gardenRollout.ts:73, 210-252`, `src/lib/games/loadingBox.ts:54`, `src/lib/games/registry.ts:47, 1024-1047`, `src/lib/games/gameIntros.ts:77-78`, `src/lib/games/objectives.ts:33`, `src/lib/games/collections.ts:32, 50, 86`.
  - **카피 ↔ 코드 대조 (`consistency.mjs --strict` 모순 0, 미세 불일치 2건)**: `registry.ts:1024-1047`·`gameIntros.ts:77-78`·`objectives.ts:33`의 11×11·7단어·90단어 풀·8방향·좌표 일치 규칙은 일치하나, `registry.ts:1032` `"sits beside a grid"`(실제는 항상 보드 아래 배치) 및 `engine.ts:51` 주석 `3–8 letters`(실제는 3~6글자)가 미세 불일치한다.
  - **자동 게이트 현황 (`5c591b05`)**: `vitest` 5파일 **152/152 통과**(`wordsearch/engine.test.ts` 21, `gardenRollout.test.ts` 5, `gameStats.consistency.test.ts` 110, `mergeRules.test.ts` 8, `loadingBox.test.ts` 8 — 단 `GameWordSearch.test.tsx` 부재), `pnpm build` 성공(Word Search 경고 0), `node scripts/check-routes.mjs` (118게임+54허브 OK), `node scripts/checks/consistency.mjs --strict` **`게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`**. `e2e/smoke.spec.ts:689-691`와 `e2e/garden-frame.spec.ts:186`은 초기 로드 가시성·초기 텍스트 대비만 확인하므로 `recordResult` 누락·WCAG/CVD 15/37 실패·`400ms` 쉴드·UX #8·타이머 미정지·키보드/포커스 링 부재·`ux-audit small=121`을 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`ws-blind-1-1222`, `ws-blind-2-1222`, `ws-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들, PNG `IHDR`/`IDAT`/`IEND` 클린 청크·`mtime 2026-12-22T00:00:00Z` 통일, 12/12 SHA-256 일치)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫10초 | 조작감 | 시각완성 | 가독성 | 피드백 | 깊이·재미 | 모바일390 | 마무리 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `ws-blind-1-1222` | **4.2** | 출시 불가 | 2 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 9 |
| `ws-blind-2-1222` | **3.6** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 0 | 0 | 1 | 6 |
| `ws-blind-3-1222` | **3.2** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 7 |
| **집계** | **평균 `3.67` · 중앙값 `3.60` · 편차 `1.0 ≤ 2.0` (3/3 만장일치 출시 불가)** | **출시 불가** | **중앙값 1** *(2·1·1)* | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **중앙값 1** *(1·0·1)* | **중앙값 0** *(1·0·0)* | **3/3 전원 1** | **항목별 중앙값 합계 `7 / 24`** *(개인 합계 `9 / 6 / 7`, 합계 중앙값 동일 `7 / 24`)* |

- **3인 개별 핵심 지적 요약**:
  - **`ws-blind-1-1222` (`4.2 / 10.0`, `[2,1,1,1,1,1,1,1]` = `9/24`)**: 단절된 사각 타일 하이라이트(연속 형광펜 캡슐+드래그 중 철자 프리뷰 부재), `03.png` 스크롤 스티키 헤더 HUD 충돌, 모바일·데스크톱 하단 안내 폴드 잘림(`01/02/09~12.png`), `[Found 0] of 7` 분리 배지·2줄 `New Game`, 색약/저대비 팔레트(`MODEM` 보드-목록 색 불일치), 6/7 대각 편향·테마/난이도/힌트/일시정지/`View board`/`New Best!` 부재.
  - **`ws-blind-2-1222` (`3.6 / 10.0`, `[1,1,1,1,1,0,0,1]` = `6/24`)**: `03.png` 모바일 스크롤 헤더 HUD 충돌·절단, 연속 캡슐/실시간 철자 프리뷰 전무(`02/05/10.png`), 전 뷰포트 하단 폴드 잘림, 테마·난이도·힌트·교차 전무 및 6/7 대각 편향, 색약/대비 취약·`MODEM` 색상 불일치, 기형 HUD·3D OS 이모지·모달 이중 테두리.
  - **`ws-blind-3-1222` (`3.2 / 10.0`, `[1,1,1,1,1,1,0,1]` = `7/24`)**: `03.png` 스티키 헤더 HUD 침범, 모바일·데스크톱 폴드 잘림, 단절 사각 타일 모자이크화·교차 덮어쓰기 위험·프리뷰 부재, 색약 대비 붕괴·찾은 단어 네온 위계 역전, 무테마 7단어·6/7 대각·0가로·0교차, 중복 `New Game`·완료 보드 보기/공유 부재.
- **3인 공통 치명 결함 TOP 5**:
  1. **[치명] 단절된 사각 타일 하이라이트 + 실시간 철자 프리뷰 부재 + 교차 덮어쓰기**: 연속 형광펜 캡슐 없이 낱개 사각형만 칠해져 대각선 단어가 모자이크로 분절되고(`05/06/07/10/11.png`), 드래그 중 긁고 있는 단어를 확인할 프리뷰 바가 없으며, 교차 칸은 1색으로 덮여 경로가 끊김.
  2. **[치명] 모바일 원스크린·HUD 붕괴 (`모바일 390` 중앙값 `0/3`)**: 2행 `74px` 기형 HUD(`[Found 0]` 테두리 배지와 테두리 없는 `of 7` 분리, 2줄 `New Game`), `11.2px` 소형 글리프, `03.png` 스크롤 시 고정 헤더가 HUD를 침범·절단, `360×740`(`10.6px`)·`1440×900`(`5.4px`) 하단 안내 폴드 잘림.
  3. **[치명] 색약(CVD)·WCAG 대비 붕괴 및 보드↔목록 색상 괴리**: 발견 셀 8색 전원 비텍스트 실패(`1.30~2.63:1`), 단어 목록 4/8색 AA/CVD 실패(`3.70~4.48:1`), Deutan `275 vs 220` `ΔE=0.7` 충돌, `MODEM` 보드 올리브(`#806530`) vs 목록 골드(`#e2c05a`) 불일치, 찾은 단어가 남은 단어보다 더 튀는 네온 위계 역전.
  4. **[치명] 콘텐츠·생성 깊이 전무 및 대각 편향**: 테마 선택·난이도(격자 크기)·힌트·일일 시드·일시정지가 전혀 없고, 7단어 고정 판이 6/7 대각·0가로·0교차 편향까지 그대로 노출됨.
  5. **[치명] `GARDEN_PAPER_BOARD` 미편입 세계관 단절 & 완료 경험 미완성**: 크림 정원 포털 속 다크 남보라 슬랩(`14.06~15.06:1`)·하늘색 버튼+노란 글로우 충돌·3D OS 이모지(`🔊`/`🔇`)·모달 이중 테두리·상단/모달 `New Game` 중복·`View board`/`New Best!`/공유 부재·`recordResult` 누락.

---

## 4. 장부 8항목 기준 채점 — 항목별 중앙값 합계 `7 / 24` *(개인 합계 `9 / 6 / 7`, 합계 중앙값 동일 `7 / 24`)*

> ※ 블라인드 8축 중앙값 `[1, 1, 1, 1, 1, 1, 0, 1]`(`첫10초 1, 조작감 1, 시각완성 1, 가독성 1, 피드백 1, 깊이·재미 1, 모바일390 0, 마무리 1`, 합계 `7/24`)을 장부 8개 열(`첫 10초 | 조작감 | 손맛(피드백·사운드) | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관`)에 1:1 의미 대응시켜 **`[1, 1, 1, 1, 1, 1, 0, 1]` = `7 / 24`**로 기록한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`5c591b05`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `353~372ms`·격자와 단어 목록 의도는 명확하나, 진입 즉시 `[Found 0] of 7` 분리 배지·2행 `74px` HUD·2줄 `New Game`·`11.2px` 소형 글리프·`360×740`(`10.6px`) 및 `1440×900`(`5.4px`) 힌트 폴드 잘림·하늘색 버튼+노란 글로우 충돌이 노출됨 (블라인드 `2·1·1`, 중앙값 `1`). |
| 2. 조작감 | **1** | 마우스/포인터 8방향 직선 드래그는 동작하나, `lineBetween` 엄격 45° 비스냅(1칸 어긋나면 1칸 리셋), 0행·10행 `pan-y` 터치 스크롤 충돌(200시드 중 96.5% 판 접촉), 실시간 철자 프리뷰 0, 키보드 탐색/선택 0%·`:focus-visible` 실종·121 Tab stop, `400ms` 쉴드 부재(`earlyCheckMs=62ms` 즉시 관통), UX #8 1클릭 무확인 리셋, `visibilitychange`/`blur` 일시정지 부재 (블라인드 3/3 전원 `1`). |
| 3. 손맛(피드백·사운드) | **1** | 4종 WebAudio(`flip`/`match`·`eat`/`error`/`win`)와 셀 팝·취소선 애니메이션은 존재하나, 드래그 중 연속 형광펜 캡슐·글자 증가 피치 스케일·실시간 철자 프리뷰가 없고, 우연 중복 스펠링(5% 판)을 이유 없이 부저로 거부하며, `reduced-motion`에서도 승리 `<Confetti>` 캔버스 1개 잔존 (블라인드 `피드백` 3/3 전원 `1`). |
| 4. 읽기 쉬움 | **1** | 기본 글자(`12.16:1`)·드래그 선택(`10.77:1`)은 통과하나, **WCAG/Machado CVD 13/37 일반 실패·15/37 CVD 실패**: 발견 셀 8색 전원 비텍스트 실패(`1.30~2.63:1`), 단어 목록 4/8색 AA/CVD 실패(`3.70~4.48:1`), 보드 표면(`1.00:1`)·칸 배경(`1.09:1`)·테두리(`2.24:1`) 실패, Deutan `275 vs 220` `ΔE=0.7` 충돌, 교차 1색 덮어쓰기, `MODEM` 보드-목록 색 불일치, 찾은 단어 네온 위계 역전 (블라인드 `가독성` 3/3 전원 `1`). |
| 5. 난이도 곡선 | **1** | 90단어 풀·8방향 랜덤 배치 자체는 200/200판 완결되나, `engine.ts:54-62`의 7개 테마가 UI에 전혀 노출되지 않고 단일 11×11·7단어 모드뿐이며 난이도(격자 크기)·힌트·일일 시드·방향/교차 균형 보장이 전무해 6/7 대각·0가로 편향 판이 그대로 노출됨 (블라인드 `깊이·재미` `1·0·1`, 중앙값 `1`). |
| 6. 다시 하고 싶음 | **1** | 자연 2판 완주 오류 `0/0`·`best:word-search` 저장은 동작하나, **`recordResult` 완전 미호출(`stats:word-search = null`·`'win'` 비콘 누락, `gameStats.consistency.test.ts:30` 우회)**, 정수 초 `0` 저장 시 `minPositive` 동기화 유실 위험, `View board` 복기·`New Best!` 배지·결과 공유·일일 퍼즐 루프 전무 (블라인드 `마무리` 3/3 전원 `1`). |
| 7. 모바일 390 | **0** | 콜드 `CLS 0`·`overflowX 0`·`boardStretchPx 0`이나 **3인 중 2인 `0/3`(중앙값 `0`)**: `360`/`390` 2행 `74px` 기형 HUD + 2줄 `New Game`(`63×52px`), `11.2px` 소형 글리프 + `ux-audit small=121`·`touchNone=99`, `03.png` 스크롤 시 고정 헤더 HUD 침범·절단, `360×740` 하단 힌트 `10.6px` 폴드 절단, 0/10행 `pan-y` 터치 드래그 취소 위험 (블라인드 `1·0·0`, 중앙값 `0`). |
| 8. 세계관 | **1** | 바깥 R7c 크림 정원 틀은 적용됐으나 `GARDEN_PAPER_BOARD` 미편입 다크 남보라 슬랩(`14.06~15.06:1`)·하늘색 버튼+노란 글로우 충돌·OS 3D 이모지(`🔊`/`🔇`)·`GameOverlay tone="neon"` 이중 테두리·단절 사각 네온 타일로 정원 세계관과 단절됨 (블라인드 `시각완성` 3/3 전원 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, `7 → 18 / 24`, 저장 키·공용 셸 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:word-search` 평문 양의 정수 초 `minPositive`, `mergeRules.ts:46`), `src/lib/games/wordsearch/engine.ts` 기존 export 계약(`DIRECTIONS`, `DEFAULT_SIZE`, `DEFAULT_WORD_COUNT`, `THEMES`, `WORD_POOL`, `shuffle`, `lineBetween`, `tryPlaceWord`, `newGame`, `readLetters`, `checkSelection`, `isComplete`, `foundCount` 및 `engine.test.ts` 21건 호환), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 테스트에는 파괴적 변경이 없다. 새 `localStorage` 키는 **0개**다(기존 `best:word-search`·표준 `recordResult('word-search', { won: true })` → `stats:word-search` 계약 복구만 사용).

1. **[Ha] 정원 종이 판(`GARDEN_PAPER_BOARD` + `wordsearch/garden.ts`) · 연속 라운드 SVG 형광펜 캡슐+교차 중첩 블렌딩 · 드래그 실시간 철자 프리뷰 바 · 1행 `44px` 고정 HUD(`[0/7]` 통합) · 4뷰포트 `0px` 폴드 수용 · 색약 안전 팔레트 WCAG+CVD `0`실패 · `11.2px` 소형 글자 해소**
   - **코드 근거**: `gardenRollout.ts:73, 210-252` (다크 슬랩 `14.06~15.06:1`), `GameWordSearch.tsx:35, 241-252, 277-318, 341-419`, `loadingBox.ts:54` (발견 셀 8/8 비텍스트 실패 `1.30~2.63:1`, 목록 4/8 AA/CVD 실패, Deutan `ΔE=0.7` 충돌, 교차 1색 덮어쓰기, `MODEM` 색 괴리, 단절 사각 타일, 프리뷰 바 0, 2행 `74px` HUD·분리 `of 7`·2줄 `New Game`, `11.2px` 글리프, `360`/`1440` 힌트 폴드 절단, `03.png` 스크롤 헤더 충돌, OS 이모지 `🔊`/`🔇`, `GameOverlay tone="neon"`).
   - **수정 내용**: ① `word-search`를 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 편입하고 `src/lib/games/wordsearch/garden.ts` 보태니컬 팔레트·플랫 SVG 아이콘·`GameOverlay tone="cozy" compact keepSeat quietNext`로 세계관을 통일, ② 단절 사각 셀 대신 **연속 라운드 SVG 형광펜 캡슐 스트로크**(교차 시 반투명 레이어 블렌딩+공유 글자 최상단 선명 잉크 유지)와 보드↔목록 1:1 색감·위계(찾은 단어는 차분한 뮤트+취소선·체크, 남은 단어는 선명한 잉크)를 구현해 **WCAG 2.1 + Machado CVD `0`실패** 달성, ③ 보드 상단 고정 높이의 **실시간 드래그 철자 프리뷰 바**를 배치(손가락 가림 방지), ④ `GameShell compactHeader` + `Found 0/7` 통합 칩 + `newGameVariant="ghost"` + `loadingBox.ts:54` 정합으로 **4뷰포트(`360×740`, `360×780`, `390×844`, `1440×900`) 1행 `44px` 고정 HUD·`CLS 0`·`foldClipPx === 0px`·`14px+` 모바일 격자 글리프**를 보장.
   - **사전 가설 Ha**: `세계관` **+2** (`1 → 3`) · `모바일 390` **+2** (`0 → 2`) · `읽기 쉬움` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`).

2. **[Hb] 8방향 부드러운 각도 스냅 드래그 + `PlayZone` `0`인셋(전 행 안전한 터치 드래그) + 키보드 화살표/WASD/Enter 선택 + roving tabindex(`ux-audit small=0`) · `400ms` 쉴드 · `blur`/`visibilitychange` 타이머 일시정지 · UX #8 확인 모달 · `keydown` 수정자 가드 · `reduced-motion` `0`-잔상 · 사운드 피치 스케일**
   - **코드 근거**: `engine.ts:87-102, 203-214`, `GameWordSearch.tsx:66-67, 111-221, 343, 355-385`, `useGameSound.ts:18, 79, 101, 176` (`lineBetween` 엄격 45° 비스냅, 0/10행 `pan-y` 터치 충돌 96.5% 판, 우연 중복 스펠링 오답 5% 판, `ux-audit small=121`·`touchNone=99`, 키보드 0%·`:focus-visible` `outline: none`·121 Tab stop, `earlyCheckMs=62ms` 쉴드 관통, `visibilitychange`/`blur` 타이머 미정지, UX #8 1클릭 리셋, `reduced-motion` `<Confetti>` 잔존).
   - **수정 내용**: ① 포인터 좌표를 앵커 기준 **8방향 최근접 45° 각도로 부드럽게 스냅**하고, 0행·10행 포함 보드 전 영역에서 터치 드래그가 스크롤로 끊기지 않게 처리하며(`PlayZone` 0인셋 또는 보드 포인터 캡처), 스펠링 일치 우연 중복 판정도 자연스럽게 수용, ② 보드 셀에 **roving `tabIndex` + 고대비 `:focus-visible` 링 + 화살표/WASD 이동·Enter/Space 시작/확정·Esc 취소** 키보드 완전 지원을 추가하고, 터치 감사에서 개별 31px `<button>` 121개 대신 접근 가능한 `role="grid"` + 44px 액션 버튼 구조로 **`ux-audit` `small: []`·`noFeedback: []`** 달성, ③ **`400ms` 오버레이 `pointer-events-none` 쉴드**, `visibilitychange`/`window.blur` 자동 타이머 일시정지 + 수동 일시정지(보드 글자 가림), 진행 중 `New Game`/모드 전환 **UX #8 확인 모달**, `keydown` `Ctrl`/`Meta`/`Alt`/`isComposing` 수정자 가드, `reduced-motion` `0`-잔상, 드래그 글자 연장 시 `tick` 상승 피치 + `warm()` 프리워밍을 적용.
   - **사전 가설 Hb**: `조작감` **+2** (`1 → 3`) · `손맛(피드백·사운드)` **+1** (`1 → 2`).

3. **[Hc] 주제별 테마 단어 팩 · Easy/Normal/Hard 난이도+방향/교차 균형 생성 · 힌트(첫 글자/방향) · 데일리 고정 시드 · `View board` · `New Best!` · 결과 공유 · `recordResult` 계약 복구 & `0`초 저장 방지**
   - **코드 근거**: `engine.ts:47-65, 151-174`, `GameWordSearch.tsx:114, 215, 224-236, 378-385`, `mergeRules.ts:11, 46`, `gameStats.ts:72-84` (테마·난이도·힌트·Daily·`View board`·`New Best!`·공유 부재, 6/7 대각·0가로 편향 가능, `recordResult` 누락으로 `stats:word-search=null`·`'win'` 비콘 0, `0`초 저장 시 `minPositive` 유실 위험).
   - **수정 내용**: ① `THEMES` 7개 주제 팩 선택(전체 혼합 + 개별 테마)과 **Easy(8×8·5단어, 순방향 위주) / Normal(11×11·7단어, 8방향 균형) / Hard(13×13·10단어, 역방향·대각 강화)** 난이도 및 **가로·세로·대각·교차 최소 균형 생성기**를 도입(기존 `newGame(rng)` 기본 시그니처·계약 100% 보존), ② **힌트 버튼(미발견 단어의 첫 글자 펄스/방향 안내)**과 UTC 날짜 기반 **Daily 고정 시드** 모드를 추가, ③ 클리어 시 **`recordResult('word-search', { won: true })`** 계약을 복구하고, `Math.max(1, finalSeconds)` 또는 소수 0.1초 표시와 `≥1` 정수 초 저장으로 `minPositive` 유실을 방지하며, 완료 모달에 **`View board` 복기 토글·`New Best!` 배지·텍스트 결과 공유**를 제공(새 `localStorage` 키 0).
   - **사전 가설 Hc**: `난이도 곡선` **+1** (`1 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+11** (장부 **`7 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[2, 3, 2, 2, 2, 2, 2, 3]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`3.67 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.2 / 10`**, 개선폭 **`Δ ≥ +3.5`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `word-search` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·기존 엔진 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:word-search` 평문 양의 정수 초 `minPositive`, `mergeRules.ts:46`), `src/lib/games/wordsearch/engine.ts` 기존 export 계약 및 `engine.test.ts` 21건 호환, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 테스트 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트·엔진 테스트 신규 작성 및 `recordResult` 계약 복구 선행 (`src/components/games/GameWordSearch.test.tsx`)**:
   - 현재 부재한 `GameWordSearch.test.tsx`와 `wordsearch/garden.test.ts`를 선행 작성하고 `engine.test.ts`를 확장해 `recordResult('word-search', { won: true })` 호출(`stats:word-search` 기록 + `gameStats.consistency.test.ts` 실검증 편입)과 새 단언(8방향 각도 스냅 드래그, 연속 SVG 캡슐+교차 중첩, 실시간 철자 프리뷰 바, 키보드 화살표/WASD/Enter+roving tabindex+`:focus-visible`, `400ms` 쉴드, `visibilitychange`/`blur` 타이머 정지, UX #8 확인 모달, `keydown` 수정자 가드, `reduced-motion` `0`-잔상, 테마/난이도/균형 생성/힌트/Daily/`View board`/`New Best!`/공유, `0`초 저장 방지)이 main 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/check-routes.mjs && node scripts/checks/consistency.mjs --strict` 모순 0건, `wordsearch/engine.test.ts`·`GameWordSearch.test.tsx`·`garden.test.ts`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts`·`loadingBox.test.ts` 통과 확인, UI·테마·난이도·힌트·조작이 바뀐 `/word-search` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[c] word-search` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `wordsearch/garden.ts` 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`·Machado CVD 전 유형 **0실패** + 연속 라운드 SVG 형광펜 캡슐(교차 중첩 가독성) + 실시간 철자 프리뷰 바 + `360×740`·`360×780`·`390×844`·`1440×900` 4뷰포트 1행 `44px` 고정 HUD(`[0/7]` 통합, `CLS 0`, `foldClipPx === 0px`, `boardStretchPx === 0px`, `overlayPanelOverflowPx === 0px`, 모바일 격자 글리프 `≥14px`) + `node scripts/ux-audit.mjs` `/word-search` `small: []`·`zoomInputs: []`·`noFeedback: []` + `reduced-motion` `0`-잔상 + 자연 완주 오류 `0/0` + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.2 / 10`** (`Δ ≥ +3.5`) · 장부 **`7/24 → ≥18/24`** 목표 검증.
