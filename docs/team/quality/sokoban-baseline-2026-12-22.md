# Sokoban (`sokoban`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`b9ac7edc46e3f2723ab5aca2a7ad648f4f240443`** (`b9ac7ed`, PR #940 머지 이전 원본 Before 커밋 기준 — 본 문서의 모든 `GameSokoban.tsx`/`engine.ts` 줄 번호와 실측 수치는 `b9ac7ed` 기준)
> 캡처 경로: `docs/team/quality/captures/sokoban/01.png` ~ `12.png` (12장) · 계측 로그 `docs/team/quality/captures/sokoban/sokoban-b9ac7ed-before-log.json` (로컬 정적 빌드 `out/` · `/api/**` 스텁)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-23.md`)**: `sokoban`은 `12-20` **87위(`0명/0건`)**, `12-21` **87위(`0명/0건`)**, `12-22` **88위(`0명/0건`)**, `12-23` **43위(`1명/1건`)**를 기록했으며, 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 3일 지표(`2026-12-21` ~ `2026-12-23`) 모두 상위 10 표 미등재(14일 누적 최대 `1명/1건`).
- **기준값 판정**: `view 1`, `n = 1 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측 확인 (정상)**: `src/components/games/GameSokoban.tsx:19, 122-127`에서 레벨 클리어(`isSolved(next)`) 시 `recordResult(storageKey.replace(/^best:/, ''), { won: true })`(`:127`)를 호출해 `stats:sokoban` 및 `/api/hit` `'win'` 비콘을 송신하고(`src/lib/games/gameMeta.ts:90` 비-endless 규약 적합, `src/lib/gameStats.ts:72-84`), 레벨별 최소 이동 수를 `best:sokoban:lvl{i}`(`GameSokoban.tsx:37, 130`, `src/lib/auth/mergeRules.ts:73, 99` `minPositive`)에 저장한다. 주간 리더보드는 미등재(`hasLeaderboard('sokoban') === false`).

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성 프로브 요약 (`b9ac7ed`, 프로덕션 `out/`)

- **자연 플레이 3판** (`naturalPlay3Rounds`, 100% 헤드리스 Playwright · 로컬 정적 서버 `out/` · `/api/**` 스텁):

| 판 | 레벨 | 뷰포트·입력 방식 | 첫 준비(`firstReadyMs`) | 이동 수(`moves`) | 완주(`solved`) | 저장(`best:sokoban:lvl{i}`) | 콘솔/페이지 오류 |
|---:|---:|---|---:|---:|---|---:|---|
| 1 | Level 1 | `1440×900` `keyboard-arrows` | 367 ms | 1 | `true` | `1` (`lvl0`) | `0 / 0` |
| 2 | Level 2 | `390×844` `dpad-taps-with-undo` | 359 ms | 2 | `true` | `2` (`lvl1`) | `0 / 0` |
| 3 | Level 3 | `390×844` `keyboard-with-undo-and-solve` | 356 ms | 4 | `true` | `4` (`lvl2`) | `0 / 0` |
| **요약** | 3레벨 | 평균 `360.7 ms` | 356~367 ms | 1 · 2 · 4 | **3/3 완주** | 레벨별 저장 정상 | **총 `0 / 0`** |

- **조작·접근성·생명주기 프로브 (`390×844` 터치 + `1440×900` 데스크톱)**:
  - **모바일 스와이프·`PlayZone`·D-패드 (`390×844`)**:
    - `PlayZone`(`GameSokoban.tsx:273`, `PlayZone.tsx:24-27`)은 `touch-action: none`으로 보드 중앙 `76%`(`358×168px` / 보드 `358×221px`)를 덮는다. CDP 실제 터치 스와이프 검증에서 짧은 스와이프(`<24px`) 무시(`shortSwipeIgnored: true`), 상단 가장자리 스크롤 띠 스와이프 무시(`edgeSwipeIgnored: true`), 중앙 스와이프 이동(`validCenterSwipeMoved: true`)은 동작한다.
    - **D-패드 과소 타깃 및 포커스 잔존**: `DpadButton` 4개(`Move up`/`left`/`down`/`right`, `GameSokoban.tsx:417-440`)가 모두 `h-10 w-10` = **`40×40px`**(`hit-44` 누락)로 44px 터치 기준 미달이며, 클릭 후 포커스가 버튼에 그대로 남는다(`dpadRetainedFocusAfterClick: "Move right"`). 데스크톱(`1440×900`)에도 D-패드가 상시 노출된다.
  - **Undo·Restart·레벨 선택 (`1440×900`)**:
    - 초기 `Undo` 비활성(`initialUndoDisabled: true`), 초기 `Best`가 미플레이 상태에서 **`Best 0`**으로 오표기(`initialBestText: "Best 0"`, `:238`). 이동 후 `Undo` 활성화(`movesAfter3: 3` → `z` 키 `movesAfterKeyZ: 2`).
    - **클리어 후 `Z` 키 Undo 버그**: 클리어 모달이 뜬 상태에서 하단 `Undo` 버튼은 `disabled` 처리되나(`undoBtnDisabledWhenSolved: true`, `:386`), 전역 `keydown`의 `z`/`Z` 분기(`:179-183`)가 `solvedRef.current`를 검사하지 않아 **`z` 키가 승리 상태를 취소하고 오버레이를 닫아 버린다**(`keyZUndoesSolvedStateBug: true`).
    - **레벨 `<select>` 포커스 트랩**: `#sokoban-level`(`:245-257`)에서 레벨을 바꾼 뒤 blur하지 않으면 `isTypingTarget(e.target)`(`:178`)이 `<select>`를 입력 필드로 간주해 방향키 이동을 차단한다(`selectFocusTrapBlocksArrowPlay: true`). 옵션은 `Level 1`..`Level 8`만 표시하며 클리어·Par 배지가 없다(`hasClearedCheckmarksInSelect: false`).
    - **즉시 초기화·단축키 부재**: `Restart` 버튼(`:158-167, 260-261`)은 확인 없이 즉시 이력과 진행을 소거하고(`restartImmediateNoConfirm: true`, UX #8 위험), `R` 리셋 단축키가 없다(`keyRRestarts: false`).
  - **키보드·포인터·가드 (`1440×900`)**:
    - 방향키·`WASD` 동작(`wasdMoved: true`) 및 헤더 `Restart` 포인터 클릭 후 `GameShell`의 `preventPointerFocus`로 `activeAfterHeaderRestart: "BODY"` 동작.
    - **수정자 키 가로채기 버그**: `keydown` 핸들러(`GameSokoban.tsx:176-192`)에 `e.ctrlKey || e.metaKey || e.altKey` 가드가 없어 **`Ctrl+W`·`Meta+A`가 모두 `preventDefault()`되고 플레이어 이동까지 실행**된다(`ctrlWPreventedDefault: true`, `ctrlWMovedPlayer: true`, `metaAPreventedDefault: true`, `metaAMovedPlayer: true`).
    - **승리 모달 포커스 미이동**: 클리어 시 포커스가 `GameOverlay` 내부로 이동하지 않는다(`focusInsideOverlayOnWin: false`).
  - **Par·최적 이동·난이도 곡선 (`src/lib/games/sokoban/engine.ts:59-132`, BFS 전수 검증)**:
    - 엔진·UI 모두 Par/최소 이동 목표(`hasParInEngine: false`, `hasParInUI: false`), 별점(`hasStarRating: false`), Push 수 표시(`hasPushCounter: false`), 교착 감지(`hasDeadlockDetection: false`)가 전무하다.
    - 전체 8개 레벨 BFS 최적해는 **`1 → 2 → 4 → 5 → 7 → 4 → 16 → 11`수**(총 50수·21푸시)로 난이도가 비단조적(`difficultyMonotonic: false`)이다. 특히 8레벨 중 7개(1~5, 7~8)는 내부 벽이 0개인 빈 직사각형 방이며, 유일하게 내부 벽 2칸(`'# ## #'`, `engine.ts:106`)을 둔 Level 6은 단 4수·1푸시로 Level 4(5수)·Level 5(7수)보다 쉽고, 최종 Level 8(11수·4푸시)도 Level 7(16수·6푸시)보다 단순하다.
  - **`prefers-reduced-motion: reduce` 프로브 (`390×844`)**: `targetGlowAnimationName: "none"`, `stepNudgeClassesApplied: 0`, `boxPopAnimationName: "none"`으로 컴포넌트 CSS 키프레임·nudge는 억제되나, 공용 `GameOverlay`의 `Confetti` 캔버스는 마운트된다(`confettiCanvasPresentUnderReduced: true`).
  - **`AudioContext` 프로브 (`390×844`)**: 제스처 전 생성 `0`건(`createdBeforeGesture: 0`), 첫 유효 이동 후 `1`건 생성(`createdAfterFirstValidMove: 1`), 걷기당 오실레이터 `1`개(`oscillatorsPerWalkMove: 1`), 승리 시 `4`개(`oscillatorsOnWin: 4`), 음소거 저장·차단 정상(`mutePersisted: true`, `mutedSilencesAudio: true`). 단 **벽/상자 막힘 충돌 시 `next === s`로 조용히 반환해 사운드·시각 범프 피드백이 전혀 없다**(`blockedBumpCreatesOrPlaysAudio: false`, `GameSokoban.tsx:97`).

- **결정적 장면 캡처 12장** (`docs/team/quality/captures/sokoban/01.png` ~ `12.png`, `b9ac7ed`):

| 파일 | 뷰포트 (PNG 해상도) | 헤더 (`w×h` · 행) | 보드 (`w×h` · 폴드 초과) | 모달 팽창 (`boardStretchPx`) | 장면 설명 |
|---|---|---|---|---:|---|
| `01.png` | `360×740` (`720×1480`) | `328×76` (**2행**) | `328×203` (`0px`) | — | 소형 모바일 초기(Level 1 `5×3`, 2행 HUD, `Best 0`, 레벨 중복 `Level 1`+`Go Level 1`, 다크 네온 슬랩, OS `🔊`, `↩` 이모지) |
| `02.png` | `390×844` (`780×1688`) | `358×76` (**2행**) | `358×221` (`0px`) | — | 모바일 390 초기(Level 1, `Best 0`, GOAL `box/target` vs 하단 `orb/crate/ring` 용어 충돌, 모바일 `Arrow keys / WASD`·`Z` 카피) |
| `03.png` | `390×844` (`780×1688`) | `358×76` (**2행**) | `358×256` (`0px`) | — | 모바일 390 이동·상자 밀기(Level 3, `Moves 2`, `Undo` 활성, 빈 직사각형 방 내부 벽 0) |
| `04.png` | `390×844` (`780×1688`) | `358×76` (**2행**) | `358×315` (`0px`) | — | 모바일 390 목표 안착(Level 7, 1/3 상자 초록 안착 — 체크/자물쇠 기호 없이 색만 변경, 미안착 상자와 동일 사각형) |
| `05.png` | `390×844` (`780×1688`) | `358×76` (**2행**) | `358×358` (`0px`) | — | 모바일 390 Undo·레벨 선택(Level 5, `Moves 1`, `#sokoban-level` 포커스 링 노출 · `85×33px` `<44px` · `14px` iOS 줌 대상) |
| `06.png` | `390×844` (`780×1688`) | `358×76` (**2행**) | `358×256` (`0px`) | — | 모바일 390 교착(Deadlock) 상태(Level 3 상자가 우측 벽에 고착됐으나 경고·안내 0, `Restart` 확인 없음) |
| `07.png` | `390×844` (`780×1688`) | `358×76` (**2행**) | `358×315` (`0px`) | — | 모바일 390 대형 `8×7` 보드(Level 8, 4상자 단순 외곽 배치, 하단 힌트 `y=796` 폴드 근접; `360×740`에선 힌트 **`29px` 절단**) |
| `08.png` | `390×844` (`780×1688`) | `358×76` (**2행**) | `358×316` (`221→316`) | **`+95px`** *(360px **`+113px`**)* | 모바일 390 Level 1 클리어 모달(보드 세로 팽창, `"Solved in 1 moves"` 단복수 오류, 콘페티 경계 이탈, 타 게임 홍보 과잉) |
| `09.png` | `390×844` (`780×1688`) | `358×76` (**2행**) | `358×315` (`0px`) | `0px` *(360px **`+27px`**)* | 모바일 390 Level 8 최종 클리어(`All levels cleared!`, `Moves 11`, 콘페티 경계 이탈, `Play again` 단일 복귀) |
| `10.png` | `1440×900` (`1440×900`) | `400×75` (**2행**) | `400×246` (`0px`) | — | 데스크톱 초기(Level 1, 넓은 화면에서도 2행 `75px` HUD, 데스크톱 `40×40` D-패드 상시 노출, 좌우 암흑 공백) |
| `11.png` | `1440×900` (`1440×900`) | `400×75` (**2행**) | `400×352` (`0px`) | — | 데스크톱 중반(Level 7 1/3 안착) + `Undo` 키보드 포커스 링(`focus-visible` 가시) |
| `12.png` | `1440×900` (`1440×900`) | `400×75` (**2행**) | `400×304` (`0px`) | `0px` *(Level 1 **`+50px`**)* | 데스크톱 Level 4 클리어 모달(`Level solved!`, `Next Level`+`Replay`, 타 게임 배너·콘페티 이탈) |

- **핵심 코드 결함 원인 (`src/components/games/GameSokoban.tsx` · `src/lib/games/sokoban/engine.ts`)**:
  1. **[치명] 빈 직사각형 방 위주 8레벨·비단조 1~16수 급종료·Par/교착 부재 (`engine.ts:59-132`)**: Level 1(1수)·Level 2(2수)·Level 3(4수)·Level 4(5수)·Level 5(7수)·Level 6(4수, 유일한 2칸 내부 벽 `:106`)·Level 7(16수)·Level 8(11수)로, 8레벨 중 7개가 내부 벽 0개인 빈 방이며 최종 Level 8이 Level 7보다 쉽다. Par·Push 수·교착(Deadlock) 감지 로직이 전무하다.
  2. **[치명] 포털 세계관 단절(`GARDEN_PAPER_BOARD` 미편입) · OS 이모지 · GOAL vs 안내 용어 충돌 (`gardenRollout.ts:34, 202-236`, `GameSokoban.tsx:210-211, 390`, `objectives.ts:27`, `GameShell.tsx:104`)**: 크림 정원 포털 안에 다크 네온 퍼플 보드(`#2e2342`/`#241c4a`)가 놓이고 `🔊`/`🔇`·`↩` OS 이모지를 그대로 쓰며, 상단 GOAL(`objectives.ts:27`, `"Push every box onto a target square."`)과 하단 안내(`GameSokoban.tsx:210-211`, `"move the orb. Push every crate onto a glowing ring"`)가 서로 다른 3쌍의 용어(`box/target` vs `orb/crate/ring`)를 혼용한다.
  3. **[치명] 클리어 모달 보드 세로 팽창(`+113/+95/+50px`) · `"1 moves"` 문법 오류 · 타 게임 홍보 과잉 (`GameSokoban.tsx:358-378`, `GameOverlay.tsx:92-116, 150-227`)**: `GameOverlay`에 `compact`·`keepSeat`·`quietNext`·`tone="cozy"`를 넘기지 않아 짧은 보드(Level 1 `5×3`)에서 `seat.style.minHeight`가 보드를 **`+113px`(360px)/`+95px`(390px)/`+50px`(1440px)** 늘리고(Level 4 `+66/+44px`, Level 8 360px `+27px`), `:365`가 단복수 분기 없이 `"Solved in 1 moves"`를 출력하며, `Confetti`가 보드 테두리 밖으로 이탈한다.
  4. **[치명] 4뷰포트 전 구간 2줄 HUD(`75~76px`) · 레벨 중복 표기 · `Best 0` 오표기 (`GameSokoban.tsx:234-264`, `GameShell.tsx:174-209`)**: `compactHeader` 미사용 + `Level` 스탯(`:236`)과 `Go [Level N]` 셀렉트(`:240-258`) 중복 배치로 모바일(`360`/`390`)뿐 아니라 `1440×900` 데스크톱에서도 헤더가 2행(`75~76px`)으로 깨진다. 미플레이 레벨이 `Best 0`(`:238`)으로 표시되고, `360×740` Level 8에서 하단 힌트가 **`29px`** 폴드 아래로 잘린다.
  5. **[치명] 저대비 비텍스트 9/16 실패 · 색각 취약 안착 상자 · `ux-audit` `<44px` 5건+`14px` 줌 셀렉트 · 입력 가드 결함 4종 (`GameSokoban.tsx:97, 176-192, 245-257, 300-351, 386, 417-440, 445`)**:
     - 비텍스트 9/16 실패(바닥 `1.06:1`, 벽 채움 `1.17~1.71:1`·테두리 `2.70:1`, 상자 채움 `2.07~2.83:1`, D-패드/셀렉트/Undo 테두리 `1.67~1.79:1`).
     - `box`(`#ffd966`)와 `box-on-target`(`#8fd98a`)이 체크/자물쇠 없는 동일 사각형(휘도비 `1.23:1`, 적록색맹 RGB 거리 `59.4`), `player-on-target` 60% 오브가 44% 목표 링을 완전히 가림(`:303, 344`).
     - `DpadButton` 4개 `40×40px`(`:435`, 데스크톱 상주) + `#sokoban-level` `85×33px`·`14px`(`:249`, iOS 줌 유발), 모바일에 키보드(`Arrow keys / WASD`, `Z`) 카피 노출(`:211`).
     - `Ctrl/Meta/Alt` 단축키 가로채기(`:177-189`), 클리어 후 `Z` 키 Undo 버그(`:180` vs `:386`), `<select>` 포커스 트랩(`:178, 248`), 막힘 무음/무피드백(`:97`).

- **레이아웃·터치·대비·UX 실측 (`b9ac7ed`, `sokoban-b9ac7ed-before-log.json` 기준)**:
  - **4뷰포트 레이아웃·폴드·모달 팽창 (`overflowX = 0` 전 구간)**:
    - `360×740` (`firstReadyMs: 369`, `CLS: 0`): HUD 2행 `76px`, Level 1 보드 `328×203`(클리핑 `0px`), Level 8 보드 `328×289`·컨트롤 `y=697`·힌트 `y=769`(**폴드 초과 `+29px`**). 모달 팽창: Level 1 **`+113px`**(`203→316`), Level 4 **`+66px`**(`250→316`), Level 8 **`+27px`**(`289→316`).
    - `360×780` (`firstReadyMs: 362`, `CLS: 0`): HUD 2행 `76px`, Level 1·8 폴드 초과 `0px`. 모달 팽창: Level 1 **`+113px`**, Level 4 **`+66px`**, Level 8 **`+27px`**.
    - `390×844` (`firstReadyMs: 356`, `CLS: 0`): HUD 2행 `76px`, Level 1 보드 `358×221`·Level 8 보드 `358×315`(폴드 초과 `0px`). 모달 팽창: Level 1 **`+95px`**(`221→316`), Level 4 **`+44px`**(`272→316`), Level 8 `0px`(`315→315`).
    - `1440×900` (`firstReadyMs: 359`, `CLS: 0.0078`): HUD 2행 `75px`, Level 1 보드 `400×246`·Level 8 보드 `400×352`(폴드 초과 `0px`). 모달 팽창: Level 1 **`+50px`**(`246→296`), Level 4 `0px`(`304→304`), Level 8 `0px`(`352→352`).
  - **`ux-audit` (`390×844` 터치)**:
    - **`smallCount: 5`** — `#sokoban-level`(`Jump to level`, `85×33px`), `Move up`/`left`/`down`/`right` 4개(`40×40px` 각 1건).
    - **`zoomInputsCount: 1`** — `#sokoban-level` (`fontSize: 14px` `< 16px`, iOS 자동 확대 유발).
    - `meta: "width=device-width, initial-scale=1"`, `overflowX: 0`, `noSelectCallout: 0`, `touchNone: ["div[data-play-zone] 358x168"]`, `noFeedbackCount: 0`.
  - **대비 실측 (WCAG 2.1, `390×844`) — 텍스트 0건 실패 / 비텍스트 9/16건 실패**:
    - **텍스트 통과**: `main` 44건 중 실패 `0` (최저 `Goal` `#b3431f`/`#fff3dc` `5.11:1`), `board` 9건 중 실패 `0` (최저 `Level` `#cdbde8`/`#2e2342` `8.39:1`), `overlay` 7건 중 실패 `0` (최저 `Solved in ...` `#cdbde8`/`#29214f` `8.48:1`).
    - **비텍스트 실패 (9/16건, `< 3.0:1`, 최저 `1.06:1`)**: ① `floor-vs-board-surface` `#322746`/`#2e2342` = **`1.06:1`**, ② `wall-fill-bottom-vs-floor` `#393256`/`#322746` = **`1.17:1`**, ③ `select-border-vs-bg` `#514566`/`#2e2342` = **`1.67:1`**, ④ `undo-border-vs-bg` `#49406d`/`#241c4a` = **`1.67:1`**, ⑤ `wall-fill-top-vs-floor` `#4a4c7a`/`#322746` = **`1.71:1`**, ⑥ `dpad-button-border-vs-bg` `#514566`/`#241c4a` = **`1.79:1`**, ⑦ `box-fill-vs-floor` `#6b584e`/`#322746` = **`2.07:1`**, ⑧ `wall-inset-outline-vs-floor` `#6069a7`/`#322746` = **`2.70:1`**, ⑨ `box-on-target-fill-vs-floor` `#5c7764`/`#322746` = **`2.83:1`** *(통과 7건: `box-on-target-border` `8.21:1`, `player-orb-cyan` `8.52:1`, `focus-ring-cyan` `9.65:1`, `target-ring` `10.12:1`, `box-border` `10.12:1`, `focus-ring-amber` `11.47:1`, `dpad-glyph` `13.51:1`)*.
  - **색각 이상(CVD)·형태 구분**: `hasInnerGlyphInBox: false`, `hasInnerGlyphInBoxOnTarget: false`. `box-border` (`#ffd966`) vs `box-on-target-border` (`#8fd98a`) 정상 휘도비 **`1.23:1`**(적색맹 RGB 거리 `47.3`, 녹색맹 RGB 거리 `59.4`·휘도비 `1.32:1`), `box-fill` (`#6b584e`) vs `box-on-target-fill` (`#5c7764`) 정상 휘도비 **`1.37:1`**(녹색맹 RGB 거리 `33.8`), `box-border` vs `target-ring` 동일 `#ffd966`(`1.00:1`).

- **코드 핵심 줄 번호 (`nl -ba`, Before 커밋 `b9ac7ed` 원본 기준 — PR #940 머지 전) 및 카피 대조**:
  - 저장·병합: `GameRenderer.tsx:200-201` (`storageKey="best:sokoban"`), `GameSokoban.tsx:37-43` (`bestKey`/`loadBest`, `:40` `localStorage.getItem`), `:128-134` (`:130` `localStorage.setItem`), `mergeRules.ts:73, 99` (`sokoban: 'local'`, `/^best:sokoban:lvl\d+$/: 'minPositive'`).
  - 계측: `GameSokoban.tsx:19, 127` (`recordResult(storageKey.replace(/^best:/, ''), { won: true })`), `gameMeta.ts:90`, `gameStats.ts:72-84`.
  - 규칙·엔진·UI 결함 지점: `engine.ts:59-132` (`LEVELS` 8종, `:106` Level 6 유일 2칸 내부 벽, `levelCount`), `:143-170` (`parseLevel`), `:173-185` (`loadLevel`), `:188-190` (`reset`), `:206-228` (`move`), `:231-237` (`isSolved`), `:240-250` (`tileAt`); `GameSokoban.tsx:22-35` (`KEY_DIRS`), `:92-144` (`doMove`, `:97` 무음 막힘, `:127` `recordResult`, `:130` `localStorage.setItem`), `:146-156` (`undo`, `solvedRef` 미검사), `:158-167` (`restartLevel` 즉시 초기화), `:169-173` (`nextLevel`), `:176-192` (`keydown`, `:178` `isTypingTarget`, `:179-183` `Z` 클리어 후 Undo 버그, `:184-188` 수정자 키 미검사), `:194-208` (`onTouchStart`/`onTouchEnd`), `:210-211` (`hint` `orb/crate/ring` 용어 충돌·모바일 키보드 카피), `:234-264` (`GameShell` 2행 HUD · `:238` `Best 0` · `:245-257` `85×33px`/`14px` `<select>`), `:267-356` (`sokoban-board` · `:273` `PlayZone` · `:300-308` 44% 링 · `:310-319` 저대비 분리 벽 · `:321-338` 체크 없는 상자 · `:340-351` 60% 오브 링 가림), `:358-378` (`GameOverlay` `tone="neon"` · `:365` `"1 moves"`), `:382-412` (`Undo` `:386` `disabled={!canUndo || solved}` · `:390` `↩` 이모지 · `:393-411` D-패드), `:417-440` (`DpadButton` `:435` `h-10 w-10`), `:442-446` (`cellBg`), `:462-478` (`keyframes`); `GameShell.tsx:104, 174-209`, `GameOverlay.tsx:92-116, 150-227`, `PlayZone.tsx:24-27`, `gardenRollout.ts:34, 202-236`, `loadingBox.ts:48`.
  - **카피 ↔ 코드 대조 (`consistency.mjs --strict` 모순 0, 용어 불일치 1건)**: `registry.ts:858-882`, `gameIntros.ts:65`, `collections.ts:191-194`는 8레벨·최대 7×8·무제한 Undo·레벨별 최고 이동 수와 일치하나, `objectives.ts:27`("box"/"target square")와 `GameSokoban.tsx:210-211`("orb"/"crate"/"glowing ring") 간 시각 용어가 충돌하며 `registry.ts:881`("Use the on-screen D-pad")은 스와이프 지원(`GameSokoban.tsx:194-208`)을 누락한다.
- **자동 게이트 현황 (`b9ac7ed`)**:
  - `vitest`: `src/lib/games/sokoban/engine.test.ts` **30/30 통과** *(단 `GameSokoban.test.tsx` 부재)*.
  - `node scripts/checks/consistency.mjs --strict`: **`게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`**.
  - `e2e/smoke.spec.ts:659-661` (`sokoban`: 보드 가시성만 검증), `e2e/garden-frame.spec.ts:186` (`[a] sokoban`: 정원 틀·초기 텍스트 대비만 검사)이므로 HUD 2행 붕괴·모달 `+113/+95/+50px` 팽창·`ux-audit` `<44px` 5건/`14px` 줌 1건·비텍스트 9/16 실패·색각 취약·`Ctrl/Meta` 가로채기·클리어 후 `Z` 키 Undo·`<select>` 포커스 트랩은 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`sk-blind-1-1222`, `sk-blind-2-1222`, `sk-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들, PNG `IHDR`/`IDAT`/`IEND` 청크만 유지·`mtime 2026-12-22T00:00:00.000Z` 통일)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫 10초 | 조작감 | 손맛 | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `sk-blind-1-1222` | **3.2** | 출시 불가 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 7 |
| `sk-blind-2-1222` | **3.2** | 출시 불가 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 0 | 6 |
| `sk-blind-3-1222` | **3.4** | 출시 불가 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 0 | 6 |
| **집계** | **평균 3.27** · **편차 0.2 ≤ 2.0 (3/3 전원 출시 불가 · 판독 확정)** | **출시 불가** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 만장일치 0** | **3/3 전원 1** | **3/3 전원 1** | **중앙값 0** | **중앙값 6** |

- **3인 공통 치명 결함 TOP 5**:
  1. **[치명] 전체 8레벨 전부 내부 벽 0개 빈 직사각형 방·1~11수 급종료(난이도 곡선 `0/3` 만장일치)**: 캡처된 모든 방이 내부 벽 없는 단순 사각형 공간이며 Level 1(1수)·Level 8(11수) 등 전략적 경로/순서 추론이 전무해 소코반 퍼즐의 본질이 실종(`01~12.png`, `engine.ts:59-130`).
  2. **[치명] 크림 포털과 다크 네온 퍼플 단절 · OS 이모지 · GOAL(`box/target`) vs 안내(`orb/crate/ring`) 용어 충돌(포털 통일·세계관 `0/3`)**: 따뜻한 크림 정원 셸 안에 어두운 네온 퍼플 박스가 이질적으로 놓이고 `🔊`/`↩` OS 이모지가 노출되며, 상단 목표와 하단 안내의 사물 명칭이 정면 충돌(`01~12.png`, `gardenRollout.ts:34, 202-236`, `objectives.ts:27`, `GameSokoban.tsx:210-211`).
  3. **[치명] 클리어 모달 보드 세로 1.7~2배 팽창(`+113/+95/+50px`) · 콘페티 이탈 · `"1 moves"` 문법 오류 · 타 게임 홍보 과잉**: Level 1 클리어 순간 짧은 보드가 세로로 크게 늘어나 하단 공백이 생기고 콘페티가 보드 밖으로 이탈하며, `"Solved in 1 moves"` 문법 오류 및 타 게임 배너가 보상을 산만하게 함(`08`/`09`/`12.png`, `GameSokoban.tsx:358-378`).
  4. **[치명] 4뷰포트 전 구간 2줄 HUD(`75~76px`) · 레벨 중복 · `Best 0` 오표기 · Par 부재 · 교착(Deadlock) 무안내**: `Level N` 칩과 `Go Level N` 드롭다운 중복으로 데스크톱까지 2행 붕괴가 발생하고, 미플레이 `Best 0`, Par 목표 부재, 막힌 상자 교착 무안내로 퍼즐 피드백이 결여됨(`01~12.png`, `GameSokoban.tsx:235-259`).
  5. **[치명] 저대비 분리형 벽(`1.17~2.70:1`) · 색각 취약 안착 상자(`1.23:1` · 체크마크 없음) · 작은 `40px` D-패드(데스크톱 상주) · 모바일 키보드 카피 · `Ctrl/Meta` 가로채기 · 클리어 후 `Z` 키 Undo · `<select>` 포커스 트랩**: 벽과 바닥의 구분이 약하고 안착 상자가 색만으로 구분되며, 모바일 `40×40` D-패드와 `14px` 셀렉트가 터치 기준을 위반하고 입력 가드 결함이 누적됨(`01`/`04`/`05`/`10`/`11.png`).

---

## 4. 장부 8항목 기준 채점 — 총합 `6 / 24`

> ※ 장부 8항목 `[1, 1, 1, 1, 0, 1, 1, 0]` = 총합 **`6 / 24`**는 3인 블라인드 각 축 중앙값 `[1, 1, 1, 1, 0, 1, 1, 0]` 및 개별 합계 중앙값(`7·6·6` → `6 / 24`)과 **100% 완벽 일치**한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`b9ac7ed`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `356~369ms`·Level 1이 1수 만에 밀어지는 기본 규칙은 보이나, 초기부터 4뷰포트 전 구간 2행 `75~76px` HUD·`Level` 중복·미플레이 `Best 0`·GOAL(`box/target`) vs 하단(`orb/crate/ring`) 용어 충돌·모바일 키보드 안내(`Arrow keys / WASD`, `Z`)가 첫인상을 저해 (블라인드 3/3 전원 `1`). |
| 2. 조작감 | **1** | 방향키·WASD·`PlayZone` 중앙 스와이프·무제한 Undo는 동작. 치명 감점: **`DpadButton` 4개 `40×40px` + `#sokoban-level` `85×33px`(`ux-audit` `small=5`, `zoomInputs=1` `14px`)**, 데스크톱 D-패드 상주, **`Ctrl+W`/`Meta+A` 수정자 단축키 가로채기**, **클리어 후 `Z` 키 Undo 버그**, **`<select>` 포커스 트랩**, D-패드 클릭 후 포커스 잔존, `Restart` 무확인 즉시 초기화·`R` 단축키 부재, 탭-투-무브 부재 (블라인드 3/3 전원 `1`). |
| 3. 손맛 | **1** | `useGameSound` 지연 `AudioContext`(`0→1`, 음소거 정상)·이동 nudge·안착 `match`/`win` 사운드·`reduced-motion` CSS 키프레임 억제는 정상. 감점: **벽/상자 막힘 충돌 시 무음·무피드백(`next === s` 침묵)**, 교착(Deadlock) 경고·원탭 복구 부재, 클리어 콘페티 경계 이탈·`reduced-motion` 캔버스 마운트, 단순 구형 오브/네모 상자로 미는 타격감 부족 (블라인드 3/3 전원 `1`). |
| 4. 읽기 쉬움 | **1** | 텍스트 대비(`main 5.11:1`, `board 8.39:1`, `overlay 8.48:1`, 실패 `0`)는 통과하나 **비텍스트 대비 9/16건 실패**(최저 `1.06:1` 바닥, 벽 `1.17~2.70:1`, 상자 채움 `2.07~2.83:1`, 테두리 `1.67~1.79:1`). **색각 취약**: 안착 상자가 체크/자물쇠 기호 없는 동일 사각형(`1.23:1`, 적록색맹 RGB 거리 `59.4`), `player-on-target` 60% 오브가 44% 링 완전 은폐, `"1 moves"` 문법 오류, `Best 0` 오표기 (블라인드 3/3 전원 `1`). |
| 5. 난이도 곡선 | **0** | **3인 만장일치 `0/3`**: 총 8레벨 중 7개가 내부 벽 0개인 빈 직사각형 방이며 최적 이동 수가 `1→2→4→5→7→4→16→11`(비단조, 총 50수)로 급종료되고 Par·별점·순서 추론 설계가 전무함 (블라인드 3/3 전원 `0`). |
| 6. 다시 하고 싶음 | **1** | `best:sokoban:lvl{i}` 레벨별 최소 이동 저장·`stats:sokoban`·`'win'` 비콘 정상. 감점: 8레벨 단기 소진, Par/최적 목표·Push 수·레벨 선택기 클리어/별점 표시 전무, 클리어 모달 보드 팽창(`+113/+95/+50px`) 및 타 게임 홍보 과잉으로 성취 루프 약화 (블라인드 3/3 전원 `1`). |
| 7. 모바일 390 | **1** | `overflowX = 0`·비-API 오류 `0/0`·`PlayZone` 스와이프는 동작하나, **`ux-audit` `small=5`(`40×40` D-패드 4개 + `85×33` 셀렉트)·`zoomInputs=1`(`14px` iOS 줌)**, 2행 `76px` HUD, **`360×740` Level 8 힌트 `+29px` 폴드 절단**, 클리어 모달 **`boardStretchPx +95px`(390)/`+113px`(360)**, 모바일 `Arrow keys / WASD`·`Z` 카피 오표기가 겹침 (블라인드 3/3 전원 `1`). |
| 8. 세계관 | **0** | **블라인드 중앙값 `0/3`** (`1·0·0`): 크림 정원 포털(`#fffaf0`)과 `GARDEN_PAPER_BOARD` 미편입 다크 네온 퍼플 슬랩(`#2e2342`/`#241c4a`)이 정면 충돌하고, OS 3D `🔊`/`↩` 이모지·추상 네온 오브/링·GOAL(`box/target`) vs 안내(`orb/crate/ring`) 용어 분열이 정원 창고 정체성을 무너뜨림 (블라인드 `1·0·0`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, 공용 셸·저장 키 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`GameSokoban.tsx:37-43, 130`, `best:sokoban:lvl{i}` 양의 정수 및 `mergeRules.ts:73, 99` `/^best:sokoban:lvl\d+$/` `minPositive`), `recordResult` 호출 줄(`GameSokoban.tsx:127` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/sokoban/engine.ts` 기존 export 계약(`keyOf`/`LEVELS`/`levelCount`/`parseLevel`/`loadLevel`/`reset`/`move`/`isSolved`/`tileAt`) 및 단위 테스트 30건 호환, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 계약에는 파괴적 변경이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] 정원 종이 창고 테마(`GARDEN_PAPER_BOARD` + `sokoban/garden.ts`) · 연속 입체 벽·목재 상자+안착 체크/자물쇠 색각 이중 부호화·방향성 캐릭터 · 1행 `44px` 고정 HUD(`CLS 0`) · 고정 높이 모달(`boardStretchPx 0`) · 용어/단복수 통일 · WCAG `0`실패**
   - **코드 근거**: `gardenRollout.ts:34, 202-236` (다크 네온 단절, 세계관 `0/3`), `GameSokoban.tsx:210-211, 234-264, 300-378, 390, 445` (4뷰포트 2행 `75~76px` HUD, 레벨 중복, `Best 0`, `"1 moves"`, 모달 `+113/+95/+50px` 팽창, 비텍스트 9/16 실패 `1.06~2.83:1`, 색각 취약 `1.23:1` 체크마크 부재, `player-on-target` 링 가림, OS `🔊`/`↩`, `box/target` vs `orb/crate/ring` 용어 충돌).
   - **수정 내용**: ① `sokoban`을 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 편입하고 `src/lib/games/sokoban/garden.ts` 토큰(전 상태 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`, WCAG **0실패**) + 플랫 SVG 아이콘(OS `🔊`/`↩` 폐기) 적용, ② 분리형 저대비 벽을 **연속 입체 정원 돌담/목재 벽**으로, 네모 상자를 **목재 크레이트 + 목표 안착 시 고대비 체크/자물쇠 SVG 이중 부호화**(색각 안전)로, 구형 오브를 **이동 방향을 바라보는 방향성 정원사 캐릭터**(목표 위에서도 하단 목표 표식 유지)로 전면 리마스터, ③ `GameShell compactHeader` + `newGameVariant="ghost"`로 4뷰포트(`360×740`/`360×780`/`390×844`/`1440×900`) **1행 `44px` 고정 HUD(`CLS 0`)**·중복 `Level` 제거·미플레이 `Best —`·`"1 move"`/`"N moves"` 단복수 교정·`box`/`target` 용어 통일·`360×740` 힌트 `0px` 클리핑 달성, ④ `GameOverlay tone="cozy" compact keepSeat quietNext` + 보드 최소 높이를 안정적으로 고정해 모든 레벨에서 **`boardStretchPx === 0px`** 및 콘페티 내부 수납(`overflow-hidden`) 구현.
   - **사전 가설 Ha**: `세계관` **+2** (`0 → 2`) · `모바일 390` **+2** (`1 → 3`) · `읽기 쉬움` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`).

2. **[Hb] 모바일 탭-투-무브 + 스와이프 + `44px` 균형 D-패드 · 데스크톱 D-패드 숨김 · 실시간 모서리/벽면 교착 감지 + 원탭 Undo · `Ctrl/Meta/Alt` 및 클리어 `Z` 키 차단 · `<select>` 포커스 해제 · `400ms` 오버레이 쉴드**
   - **코드 근거**: `GameSokoban.tsx:97, 158-211, 245-257, 382-440` (`DpadButton` 4개 `40×40px`·데스크톱 상주, `#sokoban-level` `85×33px`/`14px` iOS 줌·포커스 트랩, `Ctrl/Meta` 단축키 가로채기, 클리어 후 `Z` 키 Undo 버그, `Restart` 무확인 즉시 소거·`R` 부재, 막힘 무음/무피드백, 교착 무안내, 모바일 키보드 카피).
   - **수정 내용**: ① 모바일 전용 **탭-투-무브(인접/경로 탭 이동) + 스와이프 + `≥44px` 균형 D-패드**를 제공하고 데스크톱(`sm:`/`pointer: fine`)에서는 불필요한 D-패드를 숨겨 보드 집중도를 높이며, 레벨 선택 UI를 `≥44px`·`≥16px`(iOS 줌 0) 컨트롤로 교체하고 변경 직후 자동 blur 처리, ② **실시간 모서리/벽면 교착(Deadlock) 감지** 엔진 유틸을 추가해 상자가 복구 불가 위치에 박히는 즉시 시각 경고 배지 + 원탭 `Undo` 강조를 제공, ③ `keydown`에 `e.ctrlKey || e.metaKey || e.altKey || e.isComposing` 가드 및 클리어 상태(`solvedRef.current`)에서 `Z` 키 차단, `R` 리셋 단축키 + 진행 중 `Restart` **UX #8 2탭 확인**, 벽/막힘 시 미세 흔들림 + `bump` 효과음 추가, ④ 클리어 오버레이 표시 직후 **`400ms` 오버레이 관통 방어 쉴드** 및 포커스 진입·모바일/데스크톱 입력 안내 분기 적용.
   - **사전 가설 Hb**: `조작감` **+2** (`1 → 3`) · `손맛` **+1** (`1 → 2`).

3. **[Hc] 내부 벽·복도·순서 추론을 갖춘 BFS 검증 `16~20`개 핸드크래프트 정원 창고 레벨 + 단조 `Par` 곡선 + 레벨별 클리어/Par 마크**
   - **코드 근거**: `engine.ts:59-132` (8레벨 중 7개 빈 직사각형 방, 비단조 `1→2→4→5→7→4→16→11`수, Par/Push/진행 마크 전무, 난이도 곡선 `0/3`).
   - **수정 내용**: ① 기존 `LEVELS` export 계약·유효성 테스트(`levelCount >= 6`, BFS 전원 해결 가능)를 만족하면서, 튜토리얼(1~2상자 코너/우회) → 중급(복도·내부 기둥·교차로·순서 추론 2~3상자) → 상급(좁은 창고·3~4상자 역순 배치)으로 이어지는 **BFS 최적해 검증 완료 `16~20`개 핸드크래프트 정원 창고 레벨**과 **단조 증가 `Par`(최적 이동 수) 메타데이터**를 구축, ② HUD/클리어 카드에 `Moves / Par` 및 Push 수·Par 달성 별/잎 배지를 표시하고, 기존 `best:sokoban:lvl{i}` 저장 값만으로 레벨 선택기에 **클리어 체크 / Par 달성 마크**를 표시(새 `localStorage` 키 **0**).
   - **사전 가설 Hc**: `난이도 곡선` **+2** (`0 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+12** (장부 **`6 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[2, 3, 2, 2, 2, 2, 3, 2]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`3.27 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.5 / 10`**, 개선폭 **`Δ ≥ +3.0`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `sokoban` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·`recordResult`·기존 엔진 export 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`GameSokoban.tsx:37-43, 130`, `best:sokoban:lvl{i}` 양의 정수 및 `mergeRules.ts:73, 99` `minPositive`), `recordResult` 호출 줄(`GameSokoban.tsx:127` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/sokoban/engine.ts` 기존 export 계약(`keyOf`/`LEVELS`/`levelCount`/`parseLevel`/`loadLevel`/`reset`/`move`/`isSolved`/`tileAt`), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 계약 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **엔진·컴포넌트 테스트 확장 및 2방향 오답 검사 선행 (`src/components/games/GameSokoban.test.tsx`)**:
   - `engine.test.ts`에서 신규 `16~20`개 전 레벨의 내부 일관성·BFS 해결 가능성·Par 최적 이동 수 일치·단조 난이도 곡선·모서리/벽면 교착 감지 단위 테스트를 통과시키고, 신규 `GameSokoban.test.tsx`를 선행 작성해 새 단언(1행 `44px` HUD·`Best —`·`"1 move"` 단복수·`box`/`target` 용어 통일, `Ctrl/Meta/Alt` 가드·클리어 후 `Z` 키 차단·레벨 선택 후 자동 blur·`R` 리셋/UX #8 2탭·`400ms` 오버레이 쉴드, 데스크톱 D-패드 숨김·모바일 탭-투-무브/스와이프/`≥44px` D-패드, 실시간 교착 경고+원탭 Undo, 막힘 범프 피드백, `reduced-motion` 억제)이 main 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/checks/consistency.mjs --strict` 모순 0건, `sokoban/engine.test.ts`·`GameSokoban.test.tsx`·`strategyClaims.test.ts`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts` 통과 확인, UI·레벨·문구가 바뀐 `/sokoban` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[a] sokoban` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `sokoban/garden.ts` 전 상태 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`(WCAG **0실패**) + 색각 이중 부호화(안착 상자 체크/자물쇠 SVG + 연속 입체 벽 + 방향성 캐릭터 + 목표 위 표식 유지) + 플랫 SVG + `360×740`·`360×780`·`390×844`·`1440×900` 4뷰포트 1행 `44px` 고정 HUD(`CLS 0`)·`0px` 폴드 클리핑·`boardStretchPx === 0px` + `node scripts/ux-audit.mjs` `/sokoban` `small: []`·`zoomInputs: []`·`noFeedback: []` + `AudioContext` 0누수 + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.5 / 10`** (`Δ ≥ +3.0`) · 장부 **`6/24 → ≥18/24`** 목표 검증.
