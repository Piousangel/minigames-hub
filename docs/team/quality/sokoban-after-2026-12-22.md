# Sokoban (`sokoban`) PR #940 사후 역순 블라인드 X/Y 채점 및 장부 실측 Δ 확정

> 단계: 사후 검증 문서 전용 PR (게임 코드·엔진·`RULES.md`·`package.json` 변경 **0**) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 리마스터 구현 PR: **PR #940** (`0e0cf56bb0aaf0d4c7d8828283a2f1ea60494a1b`, `0e0cf56`)
> After 실측·캡처 기준 SHA: **`0e0cf56bb0aaf0d4c7d8828283a2f1ea60494a1b`** (`0e0cf56`, PR #940 구현 기준 · 측정 워크트리 HEAD `9d23441e7a106d23d3d2e970187d3d1573b0337c`)
> Before 비교 기준 SHA: **`b9ac7edc46e3f2723ab5aca2a7ad648f4f240443`** (`b9ac7ed`, PR #943, [기준 채점 보고서](sokoban-baseline-2026-12-22.md))
> 캡처 경로: `docs/team/quality/captures/sokoban/after-01.png` ~ `after-12.png` (12장) · 계측 로그 `docs/team/quality/captures/sokoban/sokoban-0e0cf56-after-log.json` (전부 프로덕션 정적 빌드 `out/`, `/sokoban`, `/api/**` 204 스텁)

---

## 1. Before (`b9ac7ed`) vs After (`0e0cf56`, PR #940) 실측 비교

프로덕션 정적 빌드(`pnpm build` → `out/`, 325/325 정적 페이지)를 로컬 정적 서버로 띄우고 Before(`b9ac7ed`)와 동일한 1:1 조건(`360×740`·`360×780`·`390×844` 터치 `dpr=2`, `1440×900` 데스크톱 `dpr=1`, 정상 모션 + `390×844` `prefers-reduced-motion: reduce`, `scrollY = 0`, `/sokoban`, `/api/**` 204 스텁)에서 100% 헤드리스 Playwright로 실측·캡처했다. 결정적 12장면의 해상도(`720×1480`·`780×1688`·`1440×900`)·상태 흐름(소형/모바일/데스크톱 초기, 중반 상자 밀기, 목표 안착, Undo·레벨 선택, 교착 상태, 최종 대형 레벨, Level 1/중반/최종 클리어 모달, 데스크톱 `focus-visible`)은 Before 12장(`01.png`~`12.png`)과 1:1로 대응한다.

### 1-1. 레이아웃·터치·조작·대비·접근성·`reduced-motion` 실측 비교

| 항목 | Before (`b9ac7ed`) | After (`0e0cf56`, PR #940) | 변화·판정 |
|---|---|---|---|
| **정원 종이 판 · 연속 입체 벽 · 색각 이중 부호화 · 방향성 정원사 · 데스크톱 2컬럼** | `GARDEN_PAPER_BOARD` 미편입 다크 네온 퍼플 슬랩(`#2e2342`/`#241c4a`), 분리 저대비 벽(`1.17~2.70:1`), 체크마크 없는 동일 사각형 상자(휘도비 `1.23:1`), 60% 오브가 44% 링 은폐, OS 3D `🔊`/`↩`, `box/target` vs `orb/crate/ring` 용어 충돌, `1440px` 좌우 암흑 공백 + D-패드 상시 노출 | **`GARDEN_PAPER_BOARD` 크림 종이 정원 판(`#fffaf0`) + `sokoban/garden.ts` 토큰, 4방향 이웃 연결 연속 입체 석재/목재 벽(`wallNeighbors`), X-브레이스 목재 상자 + 목표 안착 에메랄드/흰색 체크마크 SVG 이중 부호화 + 교착 크림슨 `!` 배지, 방향성 정원사 캐릭터(목표 위 `inset-[4%]` 다이아몬드 타깃 유지), 플랫 인라인 SVG 아이콘(OS 이모지 `0`), `box`/`target` 용어·`"1 move"`/`"N moves"` 단복수 통일, `1440×900` 2컬럼(좌측 `422×432` 스테이지 + 우측 진행도/18레벨 그리드/단축키 카드, 데스크톱 D-패드 숨김 `dpadVisible: false`), `GameOverlay tone="cozy" compact keepSeat quietNext`** | **세계관·색각 안전·데스크톱 균형 전면 해소** |
| **4뷰포트 레이아웃 · 1행 `44px` HUD · 폴드 클리핑 · 모달 팽창** | 4뷰포트 전 구간 2행 `75~76px` HUD, `Level` 중복, 미플레이 `Best 0`, `360×740` Lv8 힌트 `+29px` 폴드 절단, 클리어 모달 `boardStretchPx` `+113px`(`360`)/`+95px`(`390`)/`+50px`(`1440`) | **4뷰포트(`360×740`·`360×780`·`390×844`·`1440×900`) 전 구간 1행 `44px` 고정 HUD(`header.heightPx: 44`, `singleRowLe44: true`, `hudWrapped: false`), 미플레이 `Best —`, `overflowX: 0`, Lv1·Lv6·Lv18 전원 `foldClipPx: 0px`, Lv1·Lv4·Lv18 클리어 모달 `boardStretchPx: 0px` · `stageStretchPx: 0px` · `overlayPanelScrollOverflowPx: 0px` (`scrolls: false`)** *(단 `loadingBox.ts` 미갱신·모바일 `:has()` 축소로 인한 SSR 선페인트 CLS 및 600ms `useHoldSlot` 일시 clip은 1-2·4절 정직 기록)* | **4뷰포트 1행 HUD·원스크린·모달 팽창 `0px` 완전 해소** |
| **`ux-audit` (`390×844` 터치) · 기기별 카피 분기** | `smallCount: 5` (`DpadButton` 4개 `40×40px` + `#sokoban-level` `85×33px`), `zoomInputsCount: 1` (`#sokoban-level` `14px` iOS 줌), 모바일 `"Arrow keys / WASD"`·`"Z"` 키보드 카피 오표기 | **`390×844` `ux-audit` 초기 및 레벨 피커 오픈 상태 모두 `smallCount: 0` (`small: []`), `zoomInputsCount: 0` (`zoomInputs: []`), `overflowX: 0`, `noFeedbackCount: 0` (`noFeedback: []`), `noSelectCallout: 0`, `touchNone: ["div[data-play-zone] 332x179"]`; D-패드 4버튼 `48×44px` (`dpadAllAtLeast44: true`); 모바일/데스크톱 안내 카피 완전 분기** | **터치 타깃·iOS 줌·모바일 카피 분기 완전 PASS** |
| **18레벨 핸드크래프트 · 단조 Par · 내부 벽 · 실시간 교착 감지** | 8레벨 중 7개 내부 벽 `0` 빈 직사각형 방, BFS 최적해 비단조 `1→2→4→5→7→4→16→11`수, Par/Push/교착 감지 전무 | **BFS 전수 검증 완료 18개 정원 창고 레벨(`Garden Gate` ~ `Master Granary`), Par 단조 상승 `3 → 47` (`parExactMatch` 18/18, `difficultyMonotonic: true`), Lv3~18 전 레벨 내부 벽 `≥ 2`칸(`allLv3To18HaveInternalWalls: true`, `minInternalWallsLv3To18: 2`), 최적 경로 오탐 교착 `0`건(`falseDeadlockCountOnOptimal: 0`), 역방향 풀(코너 `cornerDetected: true`·벽면 `wallLineDetected: true`) + 2×2 동결(`block2x2Detected: true`) 실시간 교착 감지 및 라이브 배너(`sokoban-deadlock-banner`)·`!` 배지·강조 Undo 복구(`deadlockClearedAfterUndo: true`)** | **난이도 곡선·퍼즐 깊이·교착 안내 전면 해소** |
| **모바일 탭 BFS/밀기 · 스와이프 · 키보드 가드 · `400ms` 쉴드 · UX #8 · `reduced-motion` · `AudioContext`** | `Ctrl+W`/`Meta+A` 수정자 가로채기, 클리어 후 `Z` 키 Undo 버그, `<select>` 포커스 트랩, D-패드 포커스 잔존, `Restart` 무확인 즉시 초기화·`R` 부재, 탭-투-무브 부재, 벽 막힘 무피드백 | **모바일 BFS 탭-투-워크(`(3,2)` 3수 이동·원탭 Undo 0수 복귀 `revertedToZeroOnSingleUndo: true`) + 인접 상자 탭-투-푸시(`1 push`) + `PlayZone`(`332×179`, 보드 높이 `75%`) CDP 터치 스와이프(`shortSwipeIgnored: true`, `edgeSwipeIgnored: true`, `validCenterSwipeMoved: true`) + `48×44` D-패드 클릭 후 자동 blur(`activeTag: "BODY"`), 데스크톱 방향키/WASD/`Z`/`R`/`Escape` + `Ctrl+W`/`Meta+A`/`Alt+ArrowRight` 미가로채기(`modifierKeysNotHijacked: true`, `movesAfterModifiers: 0`), `400ms` 오버레이 `pointer-events-none` 쉴드(`50ms` 차단 `pointerEvents: "none"` `blockedAt45ms: true` vs `459ms` 통과 `pointerEvents: "auto"` `passedAt455ms: true`), UX #8 진행 중 Restart 확인(0수 즉시 `confirmShownAt0: false`, 1수 확인 모달 `confirmShownAt1: true`·취소 보존·확정 초기화), 클리어 후 `Z` 키 Undo 차단(`postClearKeyZBlocked: true`), 레벨 선택 직후 자동 blur·즉시 방향키 이동(`levelPickAutoBlursAndAllowsArrow: true`), `reduced-motion` CSS 애니메이션 억제(`stepAnimationName: "none"`, `stepClassApplied: false`), `AudioContext` 제스처 전 `0`→첫 유효 이동 `1`·음소거 저장/차단 정상** | **조작·가드·생명주기 전항 PASS** *(막힘 bump SFX 부재 등 세부 관찰은 1-2절 기록)* |
| **WCAG 2.1 전 상태 DOM & 비텍스트 대비 (`390×844`·`1440×900` 실측)** | 텍스트 실패 `0`이나 비텍스트 **9/16건 실패**(최저 `1.06:1` 바닥, 벽 `1.17~2.70:1`, 상자 채움 `2.07~2.83:1`, 테두리 `1.67~1.79:1`), 색각 취약(`1.23:1` 체크마크 없음) | **DOM 텍스트 268노드 전수 `0실패`** (`mainText` 103노드 최저 `5.11:1`, `boardText` 22노드 `5.52:1`, `desktopBoardText` 55노드 `5.52:1`, `overlayText` 16노드 최저 `4.77:1` `#7a5636/#f3d9aa`, `confirmText` 8노드 `5.52:1`, `pickerText` 60노드 `5.52:1`, `deadlockText` 4노드 `9.19:1`), **비텍스트 UI 26쌍 전수 `0실패`** (최저 `4.51:1`, `focus-ring-vs-board-frame` `#b3431f/#f3e5c8`), 안착 상자 흰색 체크마크(`box-settled-check-vs-inner` `5.02:1`) 이중 부호화 | **비텍스트 9/16 실패 → 텍스트/비텍스트 0실패 완전 해소** |

- **자동 게이트 현황 (`0e0cf56`)**: `vitest` **76/76 통과** (`src/lib/games/sokoban/engine.test.ts` 50 + `src/lib/games/sokoban/garden.test.ts` 18 + `src/components/games/GameSokoban.test.tsx` 8), `node scripts/checks/consistency.mjs --strict` **게임 118쪽 · 모순 0쪽 · 미연결 0쪽**.

### 1-2. 자연 플레이 3판 및 1단계 정직 실측 관찰 사항 (`0e0cf56`, 프로덕션 `out/`, `/sokoban`, `/api/**` 204 스텁)

| 판 | 레벨 | 뷰포트·입력 | 첫 준비(`firstReadyMs`) | 소요(`elapsedMs`) | 이동 수 / Par | 완주(`solved`) | 저장(`best:sokoban:lvl{i}`) | 콘솔/페이지 오류 |
|---:|---|---|---:|---:|---:|---|---:|---|
| 1 | Lv 1 · Garden Gate | `1440×900` `keyboard-arrows` | 346 ms | 162 ms | `3 / 3` | `true` | `3` (`lvl0`) | `0 / 0` |
| 2 | Lv 2 · Seed Bench | `390×844` `dpad-taps-with-undo` | 357 ms | 781 ms | `5 / 5` | `true` | `5` (`lvl1`) | `0 / 0` |
| 3 | Lv 3 · Stone Alley | `390×844` `keyboard-with-undo-and-solve` | 345 ms | 716 ms | `8 / 8` | `true` | `8` (`lvl2`) | `0 / 0` |
| **요약** | 3레벨 | 평균 `349.3 ms` | 345~357 ms | 162~781 ms | **3/3 At Par** | **3/3 완주** | 레벨별 저장 정상 | **총 `0 / 0`** |

- **콜드 로드 CLS (`loadingBox.ts` SSR→CSR 실측)**:
  - `360×740`: 비스스로틀 CLS **`0.0038`**, SSR 선페인트(청크 250ms 지연) CLS **`0.2451`** (`ssrLoaderH: 466px` vs `mountedRootH: 521px` `+55px`, `ssrGardenBoardH: 504px` vs `mountedGardenBoardH: 541px` `+37px`).
  - `360×780`: 비스스로틀 CLS **`0.0053`**, SSR 선페인트 CLS **`0.2362`** (`ssrLoaderH: 466px` vs `mountedRootH: 521px` `+55px`, `ssrGardenBoardH: 504px` vs `mountedGardenBoardH: 541px` `+37px`).
  - `390×844`: 비스스로틀 CLS **`0.0049`**, SSR 선페인트 CLS **`0.2219`** (`ssrLoaderH: 475px` vs `mountedRootH: 521px` `+46px`, `ssrGardenBoardH: 513px` vs `mountedGardenBoardH: 541px` `+28px`).
  - `1440×900`: 비스스로틀 CLS **`0.0078`**, SSR 선페인트 CLS **`0.0055`** (`ssrLoaderH: 483px` vs `mountedRootH: 546px` `+63px`, `ssrGardenBoardH: 515px` vs `mountedGardenBoardH: 578px` `+63px`).
- **1단계 정직 실측 관찰 사항 (`uxObservations` 11건, `sokoban-0e0cf56-after-log.json` 100% 일치 — 후속 S-폴리시 PR 연계 대상)**:
  1. **[medium · `cold-load-cls` · `360×740`]** `loadingBox.ts` (`m:{a:375,b:0.278}, d:483`)가 PR #940에서 미갱신되어 `ssrLoaderH: 466px` vs `mountedRootH: 521px` (`+55px` 차이, `useHoldSlot` `HOLD_TOLERANCE_PX=24px` 초과로 마운트 직후 600ms간 하단 D-패드/프레임 일시적 `overflow: clip` 후 해제) + 모바일 `SCOPED_CSS :has([data-sokoban-root])`의 사후 H1/목표 축소(`-74px`)로 SSR 선페인트 CLS `0.2451` 발생(비스스로틀 `0.0038`).
  2. **[medium · `cold-load-cls` · `360×780`]** 동일 원인: `ssrLoaderH: 466px` vs `mountedRootH: 521px` (`+55px`, 600ms 일시 clip), 비스스로틀 CLS `0.0053`, SSR 선페인트 CLS `0.2362`.
  3. **[medium · `cold-load-cls` · `390×844`]** 동일 원인: `ssrLoaderH: 475px` vs `mountedRootH: 521px` (`+46px`, 600ms 일시 clip), 비스스로틀 CLS `0.0049`, SSR 선페인트 CLS `0.2219`.
  4. **[low · `cold-load-cls` · `1440×900`]** `ssrLoaderH: 483px` vs `mountedRootH: 546px` (`+63px`, 600ms 일시 clip), 비스스로틀 CLS `0.0078`, SSR 선페인트 CLS `0.0055`.
  5. **[low · `level-picker-scroll` · `360×740`]** 고정 `296px` 스테이지 안 모바일 18레벨 피커 그리드(6행×3열 `44px` 버튼)가 세로 `100px` 내부 스크롤(`gridScrollH: 294px` vs `gridClientH: 194px`).
  6. **[low · `level-picker-scroll` · `360×780`]** 동일 (`gridScrollH: 294px` vs `gridClientH: 194px`, `gridOverflowPx: 100px`).
  7. **[low · `level-picker-scroll` · `390×844`]** 동일 (`gridScrollH: 294px` vs `gridClientH: 194px`, `gridOverflowPx: 100px`).
  8. **[info · `desktop-target-size` · `1440×900`]** 데스크톱 우측 18레벨 그리드 버튼은 `h-10` (`35×40px`)으로 데스크톱 포인터 용도이며, 모바일 피커는 `44px+` 버튼이라 `390×844` `ux-audit` `smallCount: 0`.
  9. **[medium · `persistence` · `all`]** 레벨 선택기 `clearedLevels` 체크마크 및 `"X/18 cleared"` 카운터가 마운트 시 빈 `Set`으로 초기화되어 기존 `localStorage`의 `best:sokoban:lvl{i}` 키를 하이드레이션하지 않음(`bestLv0Saved: "3"` 저장 확인 후 새로고침 시 `"0/18 cleared"`로 표시).
  10. **[low · `audio-feedback` · `all`]** 벽/상자 막힘 충돌 시 시각적 `.sok-bump-*` 애니메이션은 정상 작동(`blockedBumpVisualApplied: true`)하나, bump 효과음은 재생되지 않음(`blockedBumpPlaysAudio: false`, 오실레이터 증가 `0`).
  11. **[info · `reduced-motion` · `390×844`]** `prefers-reduced-motion: reduce`에서 컴포넌트 CSS 애니메이션(`.sok-step-*`, `.sok-bump-*`, `.sok-pop`)은 완전 억제(`stepAnimationName: "none"`, `stepClassApplied: false`)되나 공용 `GameOverlay`의 콘페티 캔버스는 마운트됨(`confettiCanvasPresentUnderReduced: true`).

### 1-3. 결정적 장면 캡처 12장 (Before `b9ac7ed` 12장면과 1:1 대응)

| 번호 (`01`~`12`) | 파일 (`captures/sokoban/after-*.png`) | 뷰포트 (PNG 픽셀) | 바이트 (청크) | 헤더 · 스테이지 · 보드 · 폴드 클리핑 · 모달 팽창 | 장면 요약 (`scrollY=0`, `overflowX=0`, 1행 `44px` HUD, 콘솔/페이지 오류 `0/0`) |
|---:|---|---|---:|---|---|
| `01` | `after-01.png` | `360×740` (`720×1480`) | `117,288` (`IHDR/IDAT/IEND`) | 헤더 `344×44` · 스테이지 `326×296` · 보드 `306×219` · 클리핑 `0px` | 소형 모바일 초기 (Lv 1 · Garden Gate, 1행 `44px` HUD·`Best —`·연속 입체 벽·목재 상자·정원사·`48×44` D-패드·모바일 전용 힌트) |
| `02` | `after-02.png` | `390×844` (`780×1688`) | `179,230` (`IHDR/IDAT/IEND`) | 헤더 `374×44` · 스테이지 `356×296` · 보드 `336×240` · 클리핑 `0px` | 모바일 390 초기 (Lv 1 · Garden Gate, 정원 종이 판·`LV 1/18 · MOVES 0 · PAR 3 · BEST —`·플랫 SVG 음소거/Undo) |
| `03` | `after-03.png` | `390×844` (`780×1688`) | `184,403` (`IHDR/IDAT/IEND`) | 헤더 `374×44` · 스테이지 `356×296` · 클리핑 `0px` | 모바일 390 이동·상자 밀기 (Lv 3 · Stone Alley, 내부 벽 구조, `Moves 3 · 3 pushes`, `Undo` 활성) |
| `04` | `after-04.png` | `390×844` (`780×1688`) | `184,006` (`IHDR/IDAT/IEND`) | 헤더 `374×44` · 스테이지 `356×296` · 보드 `315×276` · 클리핑 `0px` | 모바일 390 목표 안착 (Lv 6 · Lantern Hall, `Boxes 1/3`, 안착 상자 에메랄드+흰색 체크마크 이중 부호화 + 내부 기둥) |
| `05` | `after-05.png` | `390×844` (`780×1688`) | `206,454` (`IHDR/IDAT/IEND`) | 헤더 `374×44` · 스테이지 `356×296` · 피커 `272px` (`100px` 내부 스크롤) | 모바일 390 Undo 활성 & 18레벨 피커 모달 (Lv 5 · Moss Path, `1/18 cleared` Lv 1 체크마크 + `P3~P29` 표기, `44px+` 버튼) |
| `06` | `after-06.png` | `390×844` (`780×1688`) | `181,426` (`IHDR/IDAT/IEND`) | 헤더 `374×44` · 스테이지 `356×296` · 클리핑 `0px` | 모바일 390 교착(Deadlock) 상태 (Lv 3 · Stone Alley `Moves 6`, 상단 `Box stuck — tap Undo` 경고 배너 + 크림슨 `!` 배지 + 빨간 강조 `Undo`) |
| `07` | `after-07.png` | `390×844` (`780×1688`) | `187,879` (`IHDR/IDAT/IEND`) | 헤더 `374×44` · 스테이지 `356×296` · 보드 `315×276` · 클리핑 `0px` | 모바일 390 최종 대형 `8×7` 보드 (Lv 18 · Master Granary, 3상자·내부 벽 다수·`Par 47`, 보드·D-패드·힌트 전항 폴드 내 수납) |
| `08` | `after-08.png` | `390×844` (`780×1688`) | `229,651` (`IHDR/IDAT/IEND`) | 헤더 `374×44` · 스테이지 `356×296` (**팽창 `0px` · 스크롤 `0px`**) | 모바일 390 Lv 1 클리어 모달 (`Level cleared!`, `At Par!`, `New best!`, `Solved in 3 moves · 3 pushes (Par 3)`, 정원 `cozy` 카드) |
| `09` | `after-09.png` | `390×844` (`780×1688`) | `235,923` (`IHDR/IDAT/IEND`) | 헤더 `374×44` · 스테이지 `356×296` (**팽창 `0px` · 스크롤 `0px`**) | 모바일 390 Lv 18 최종 클리어 모달 (`All 18 levels cleared!`, `Solved in 47 moves · 14 pushes (Par 47)`, `Play from Level 1`) |
| `10` | `after-10.png` | `1440×900` (`1440×900`) | `118,229` (`IHDR/IDAT/IEND`) | 헤더 `736×44` · 스테이지 `422×432` · 보드 `402×287` · 클리핑 `0px` | 데스크톱 초기 (Lv 1 · Garden Gate, 1행 `44px` HUD·2컬럼 균형 배치·우측 18레벨 그리드/단축키 카드·D-패드 숨김) |
| `11` | `after-11.png` | `1440×900` (`1440×900`) | `122,381` (`IHDR/IDAT/IEND`) | 헤더 `736×44` · 스테이지 `422×432` · 보드 `402×352` · 클리핑 `0px` | 데스크톱 중반 (Lv 6 · Lantern Hall, `Boxes 1/3` 안착 체크마크 + `Undo (Z)` 키보드 `focus-visible` 포커스 링) |
| `12` | `after-12.png` | `1440×900` (`1440×900`) | `145,450` (`IHDR/IDAT/IEND`) | 헤더 `736×44` · 스테이지 `422×432` (**팽창 `0px` · 스크롤 `0px`**) | 데스크톱 Lv 4 클리어 모달 (`Watering Loop`, `Solved in 11 moves · 4 pushes (Par 11)`, `Next Level`+`Replay`·`1/18 cleared`) |

---

## 2. 순서반전 이중 블라인드 X/Y 3인 확정 집계 (D-1210-07 정본)

작성·구현 세션과 분리된 **신규 독립 블라인드 리뷰어 3명**에게 중립 파일명(`01.png`~`12.png`)·PNG 메타 청크 0(`IHDR`/`IDAT`/`IEND`만 유지)·동일 `mtime`(`2026-12-22T00:00:00.000Z`)·12/12 해상도 일치·금지어 누설 0건 및 12/12 SHA-256 대칭 교차 일치(`bundle-ab/X === bundle-ba/Y`, `bundle-ab/Y === bundle-ba/X`) 검증을 거친 순서반전 X/Y 번들(`bundle-ab` `X=Before, Y=After` / `bundle-ba` `X=After, Y=Before`)만 전달해 단독 비교 채점한 결과다.

| 리뷰어 | 번들(순서) | 원본 승자 | After (/10) | Before (/10) | 페어 Δ (/10) | After 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | Before 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | 8축 Δ |
|---|---|---|---:|---:|---:|---|---|---:|
| `sk-xy-1-1222` | `bundle-ab` (X=Before `b9ac7ed`, Y=After `0e0cf56`) | **Y (After)** | **7.3** | 3.2 | **+4.1** | `3 · 2 · 2 · 2 · 2 · 2 · 2 · 3` = **18** | `1 · 1 · 1 · 1 · 0 · 1 · 2 · 0` = **7** | **+11** |
| `sk-xy-2-1222` | `bundle-ba` (X=After `0e0cf56`, Y=Before `b9ac7ed` · 순서반전) | **X (After)** | **6.9** | 3.2 | **+3.7** | `2 · 2 · 2 · 2 · 2 · 2 · 2 · 3` = **17** | `1 · 1 · 1 · 1 · 0 · 1 · 1 · 1` = **7** | **+10** |
| `sk-xy-3-1222` | `bundle-ab` (X=Before `b9ac7ed`, Y=After `0e0cf56`) | **Y (After)** | **7.2** | 3.1 | **+4.1** | `3 · 2 · 2 · 2 · 2 · 2 · 2 · 3` = **18** | `1 · 1 · 1 · 1 · 0 · 1 · 1 · 0` = **6** | **+12** |
| **확정 집계** | **순서반전 포함 3/3 만장일치 (18연속 3/3 만장일치!)** | **3/3 After 승** | **평균 7.13** *(편차 0.4 ≤ 2.0)* | **평균 3.17** *(편차 0.1 ≤ 2.0)* | **+3.97** *(기준 단독 3.27 대비 +3.86)* | **각 축 중앙값 합계 18 / 24** (`3·2·2·2·2·2·2·3`, **개별 합계 `18·17·18` 중앙값 18/24 완전 일치**) | **각 축 중앙값 합계 6 / 24** (`1·1·1·1·0·1·1·0`, **개별 합계 `7·7·6` 중앙값 7/24**) | **+12** *(+11·+10·+12)* |

- **산술 교차 검산**:
  - After 평균: `(7.3 + 6.9 + 7.2) / 3 = 21.4 / 3 = 7.1333... → 7.13 / 10.0` (편차 `7.3 - 6.9 = 0.4 ≤ 2.0`)
  - Before 평균: `(3.2 + 3.2 + 3.1) / 3 = 9.5 / 3 = 3.1667... → 3.17 / 10.0` (편차 `3.2 - 3.1 = 0.1 ≤ 2.0`)
  - 페어 평균 Δ: `(4.1 + 3.7 + 4.1) / 3 = 11.9 / 3 = +3.9667... → +3.97` (`7.1333 - 3.1667 = +3.97`; PR #943 기준 단독 `3.27` 대비 `+3.86`)
- **D-1210-07 판정**: **통과 확정 (18연속 3/3 만장일치)** — After 평균 **`7.13 / 10.0`**이 같은 회차 Before 평균(**`3.17 / 10.0`**, 페어 Δ **`+3.97`**) 및 기준 단독 전 점수(**`3.27 / 10.0`**, Δ **`+3.86`**)를 모두 목표 개선폭(`Δ ≥ +3.0`) 이상으로 크게 초과했으며, 3인 편차 `0.4 ≤ 2.0`, 순서반전(`bundle-ba`) 포함 **3/3 만장일치 After(PR #940) 승** 및 장부 8축 목표 **`18 / 24` (`Δ +12`)**를 정확히 달성했다. *(단 10점 척도 스트레치 목표 `≥ 7.5/10` 대비 `-0.37` 잔여분은 4절 3/3 만장일치 잔존 약점 TOP 3 및 1단계 `uxObservations`로 식별되어 후속 S-폴리시 PR로 즉시 연계한다.)*

---

## 3. 사전 가설 (`Ha · Hb · Hc`) 실측 Δ 비교 및 장부 갱신 (`6 / 24 → 18 / 24`)

> **총괄 및 산술 정합**: 장부 8축은 **각 축 중앙값 `[3, 2, 2, 2, 2, 2, 2, 3]` = 합계 `18 / 24`**(개별 리뷰어 합계 `18·17·18`의 중앙값 `18 / 24`와 100% 일치, `첫 10초`·`세계관` 2축 만점 **`3/3`**)로 확정해 기존 기준 장부(PR #943, `b9ac7ed`) **`6 / 24`**(`[1, 1, 1, 1, 0, 1, 1, 0]`) 대비 **실제 장부 Δ `+12`**(사전 가설 **Δ `+12`**, 목표 `6 → ≥18/24` 정확히 달성)을 산술 100% 일치시킨다. **8개 가설 축 전원 2/3~3/3 리뷰어 상향으로 반증 축 0개**(D-1210-07 기준)이며, 6개 축은 가설을 완전 달성·초과(`첫 10초` `+2` 초과 달성·만점 `3/3`, `세계관` `+3` 초과 달성·만점 `3/3`, `난이도 곡선` `+2` 달성, `손맛`/`읽기 쉬움`/`다시 하고 싶음` 각 `+1` 달성), `조작감`·`모바일 390`은 각 `+1` 부분 달성(가설 `+2` 대비 각 `-1`)했으나 `첫 10초`(+1)·`세계관`(+1) 초과 달성분이 상쇄해 총합 정확히 **`18 / 24` (+12)**에 도달했다.

| 가설 | 대상 축 (사전 가설) | 기준 장부 (PR #943) | 사후 장부 (PR #940) | 장부 실측 Δ | 블라인드 페어 3인 (Before → After) | 판정 및 근거 |
|---|---|---:|---:|---:|---|---|
| **Ha** | 세계관 (+2) | 0 | **3** | **+3 (초과 달성·만점)** | `0→3`, `1→3`, `0→3` (3/3 상향, 만장일치 만점 `3`) | **초과 달성 (+3, 만점 `3/3`)** — `GARDEN_PAPER_BOARD` 크림 종이 정원 판(`#fffaf0`)·연속 입체 석재/목재 벽·목재 X-크레이트·방향성 정원사·플랫 SVG(OS `🔊`/`↩` 0)·`box`/`target` 통일·`GameOverlay tone="cozy"` |
| **Ha** | 첫 10초 (+1) | 1 | **3** | **+2 (초과 달성·만점)** | `1→3`, `1→2`, `1→3` (3/3 상향, 중앙값 만점 `3`) | **초과 달성 (+2, 만점 `3/3`)** — 1행 `44px` 고정 HUD·`Best —`·Lv 1 `Garden Gate` 3수 온보딩·명확한 목재 상자/다이아몬드 목표/방향성 정원사·모바일 전용 안내 |
| **Ha** | 읽기 쉬움 (+1) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — WCAG 2.1 텍스트 268노드 `0실패`(최저 `4.77:1`)·비텍스트 26쌍 `0실패`(최저 `4.51:1`), 안착 상자 에메랄드+흰색 체크마크 이중 부호화, 교착 `!` 배지+배너, `"1 move"` 단복수 통일 *(데스크톱 HUD 4중 중복·`Garden Levels`/`Garden Warehouse` 명칭 혼용·중첩 프레임으로 3점 보류)* |
| **Ha** | 모바일 390 (+2) | 1 | **2** | **+1 (부분 달성)** | `2→2`, `1→2`, `1→2` (2/3 상향, 만장일치 `2` · 반증 아님) | **부분 달성 (+1, 반증 아님)** — 4뷰포트 1행 `44px` HUD·`overflowX: 0`·`foldClipPx: 0px`·`boardStretchPx: 0px`·`overlayPanel` 스크롤 `0px`·`ux-audit` `smallCount: 0`/`zoomInputsCount: 0`·`48×44` D-패드 *(모바일 피커 13~18번 비가시성·스크롤 페이드 부재·Lv18 완료 `Tap Next Level` 카피·`loadingBox.ts` SSR CLS로 3점 보류)* |
| **Hb** | 조작감 (+2) | 1 | **2** | **+1 (부분 달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2` · 반증 아님) | **부분 달성 (+1, 반증 아님)** — 모바일 BFS 탭 이동/인접 상자 밀기 + `PlayZone` 스와이프 + `48×44` D-패드 자동 blur, 데스크톱 D-패드 숨김·화살표/WASD/`Z`/`R`/`Escape`·`Ctrl/Meta/Alt` 미가로채기·`400ms` 쉴드(`50ms` 차단 vs `459ms` 통과)·UX #8 확인·클리어 후 `Z` 차단 *(Redo 부재·클리어 오버레이 뒤 D-패드 미비활성으로 3점 보류)* |
| **Hb** | 손맛 (+1) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 실시간 교착 감지(역방향 풀+2×2)+빨간 강조 `Undo` 원탭 복구, 안착 팝+`match` 사운드, 막힘 시각 `.sok-bump-*`, `AudioContext` 지연 생성·음소거 정상 *(막힘 bump SFX 부재·클리어 뒤 완성 보드 연출 약화로 3점 보류)* |
| **Hc** | 난이도 곡선 (+2) | 0 | **2** | **+2 (달성)** | `0→2`, `0→2`, `0→2` (3/3 상향, 만장일치 `2`) | **달성 (+2)** — BFS 검증 18개 핸드크래프트 레벨·단조 Par `3 → 47`·Lv 3~18 전 레벨 내부 벽 `≥ 2`칸·최적 경로 오탐 교착 `0`건 *(18레벨·최대 3상자 볼륨 천장으로 3점 보류)* |
| **Hc** | 다시 하고 싶음 (+1) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — `Moves / Par`·`Push` 수·`At Par!`·`New best!` 배지·18레벨 선택기·`best:sokoban:lvl{i}`/`stats:sokoban` 무결성 *(레벨 그리드 `At Par` 별 배지·Best 미표기·`clearedLevels` 새로고침 미하이드레이션으로 3점 보류)* |
| **합계** | **8축 총합** | **6 / 24** | **18 / 24** | **+12** *(가설 +12 정확히 달성)* | **각 축 중앙값 `18/24` (개별 `18·17·18` 중앙값 `18/24`, X/Y Before 중앙값 `6/24` Δ `+12`)** | **목표 `≥18/24`·가설 `18/24` 완벽 달성 (`첫 10초`·`세계관` 만점 `3/3`, 8/8 전축 상향 · 반증 축 0개)** |

---

## 4. 승자(After) 3/3 만장일치 잔존 약점 TOP 3 및 1단계 정직 실측 (후속 S-폴리시 PR 즉시 연계)

이번 사후 채점은 **통과·확정(`7.13/10.0`, 편차 `0.4`, 페어 Δ `+3.97`, 18연속 3/3 만장일치, 장부 `6→18/24` `+12` 목표 달성)**이며, 독립 블라인드 리뷰어 3명이 만장일치로 지적한 잔존 약점 TOP 3과 1단계 정직 실측 `uxObservations` 11건은 후속 Sokoban S-폴리시 PR에서 즉시 개선 연계한다(본 PR은 문서 전용, 코드 수정 0).

1. **모바일 레벨 선택 모달 13~18번 비가시성 · 레벨 그리드 `At Par`/Best 미표기 · Lv18 완료 하단 카피 버그 (`after-05.png`, `after-09.png`, `after-12.png`)**: 고정 `296px` 스테이지 안 18레벨 피커 그리드(`gridScrollH: 294px` vs `gridClientH: 194px`, `100px` 내부 스크롤)에 스크롤 힌트/페이드가 없어 13~18번 레벨이 숨겨져 보이고, 레벨 그리드 각 셀에 `At Par` 달성 별 배지 및 레벨별 Best 이동 수 표기가 없으며, 최종 Lv 18 완료 시에도 모바일 하단 힌트가 `"Level cleared! Tap Next Level to continue."`로 남아 버튼(`Play from Level 1`)과 불일치한다.
2. **데스크톱 HUD 4중 중복 · 명칭 혼용 · 중첩 보드 프레임/평면 단일 타일셋 (`after-01.png`, `after-07.png`, `after-10.png`~`after-12.png`)**: `1440×900` 데스크톱에서 `Restart`, 레벨명, `Boxes`, 레벨 선택기가 상단 바·상태 바·우측 사이드바에 이중·사중 노출되고, 모바일 피커(`Garden Levels`)와 데스크톱 사이드바(`Garden Warehouse`) 명칭이 혼용되며, 다중 중첩 보드 테두리 및 평면 단일 바닥 타일셋이 시각적 밀도를 무겁게 만든다.
3. **18레벨·최대 3상자 볼륨 천장 · Redo 부재 · 클리어 뒤 D-pad 미비활성/완성 보드 연출 약화 · 1단계 정직 실측 `uxObservations` (`sokoban-0e0cf56-after-log.json`)**:
   - **볼륨·조작 보강**: 18레벨·최대 3상자 상한, Redo(다시 실행) 미지원, 클리어 오버레이 표시 중 하단 모바일 D-패드 비활성/디밍 부재 및 완성 보드 감상 연출 약화.
   - **1단계 실측 수정 필수 항목**: ① `src/lib/games/loadingBox.ts` `sokoban` 식 미갱신(`466/475/483px` vs 마운트 `521/546px`, `+46~63px` 차이로 `useHoldSlot` 600ms 일시 `overflow: clip`) + 모바일 `SCOPED_CSS :has([data-sokoban-root])` 사후 축소로 SSR 선페인트 CLS **`0.2219~0.2451`** 발생(비스스로틀 `0.0038~0.0078`) ② `clearedLevels`가 마운트 시 `localStorage`의 `best:sokoban:lvl{i}`에서 미하이드레이션되어 새로고침 후 `"0/18 cleared"` 초기화 ③ 벽/상자 막힘 충돌 시 시각 `.sok-bump-*` 외 bump 효과음 미재생(`blockedBumpPlaysAudio: false`).
