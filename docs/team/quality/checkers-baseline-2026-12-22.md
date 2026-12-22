# Checkers (`checkers`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`47812084aac4b5ba361035458d3730ad97a66e07`** (`47812084`, 측정 시점 `origin/main` head — 본 문서의 모든 `GameCheckers.tsx`/`engine.ts` 줄 번호와 실측 수치는 `47812084` 기준)
> 캡처 경로: `docs/team/quality/captures/checkers/01.png` ~ `12.png` (12장) · 계측 로그 `docs/team/quality/captures/checkers/checkers-47812084-before-log.json` (로컬 정적 빌드 `out/` · `/api/**` 스텁)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-23.md`, `scripts/metrics-unscored-rank.mjs`)**: `checkers`는 `12-20` **52위(`0명/0건`)**, `12-21` **52위(`0명/0건`)**, `12-22` **54위(`0명/0건`)**, `12-23` **53위/90개(`0명/0건`, 창 `2026-12-08 01:18 ~ 2026-12-22 01:18 UTC`)**를 기록했으며, 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동 제외된다. 단독 CLI(`node scripts/metrics-unscored-rank.mjs`)는 로컬 자격 증명 미설정으로 `측정 없음(CF_ACCOUNT_ID·CF_API_TOKEN 없음)`을 반환한다.
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 4일 지표(`2026-12-20` ~ `2026-12-23`) 모두 상위 10 표 미등재(14일 누적 `0명/0건`).
- **기준값 판정**: `view 0`, `n = 0 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측·저장 확인 (정상)**: `src/components/games/GameCheckers.tsx:21, 130-146`에서 게임 종료(`winner(s)`) 시 `bumpRecord('w'|'l')`(`:115-127`, `best:checkers` `{w,l}` JSON, `src/lib/leaderboard.ts:102`, `src/lib/auth/mergeRules.ts:58` `fieldsMax`) 및 `recordResult(storageKey.replace(/^best:/, ''), { won: win === PLAYER })`(`:142`)를 호출해 `stats:checkers` 및 `/api/hit` `'win'`/`'lose'` 비콘을 정상 송신한다(`src/lib/games/gameMeta.ts:93` 비-endless 규약 적합, `src/lib/gameStats.ts:72-84`). 주간 리더보드는 미등재(`hasLeaderboard('checkers') === false`, `src/lib/leaderboard.ts:92-94`).

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성 프로브 요약 (`47812084`, 프로덕션 `out/`)

- **자연 플레이 3판** (`naturalRuns`, 100% 헤드리스 Playwright · 로컬 정적 서버 `out/` · `/api/**` 스텁):

| 판 | 뷰포트·난이도 | 첫 준비(`firstReadyMs`) | 소요(`elapsedMs`) | 플레이어 턴 | 결과 | 저장 (`best:checkers` / `stats:checkers`) | 콘솔/페이지 오류 |
|---:|---|---:|---:|---:|---|---|---|
| 1 | `1440×900` · `easy` | 375 ms | 15,727 ms | 21 | `win` | `{"w":1,"l":0}` / `{"plays":1,"wins":1}` | `0 / 0` |
| 2 | `390×844` 터치 · `easy` | 360 ms | 14,571 ms | 20 | `win` | `{"w":1,"l":0}` / `{"plays":1,"wins":1}` | `0 / 0` |
| 3 | `390×844` 터치 · `hard` | 373 ms | 15,963 ms | 21 | `lose` | `{"w":0,"l":1}` / `{"plays":1,"wins":0}` | `0 / 0` |
| **요약** | 3판 (`2승 1패`) | `360~375 ms` | `14,571~15,963 ms` | 20 · 21 · 21 | **3/3 완주** | 승·패 영구 저장 정상 | **총 `0 / 0`** |

- **조작·접근성·생명주기·규칙 프로브 (`390×844` 터치 + `1440×900` 데스크톱)**:
  - **강제 잡기·다중 점프·AI·규칙 (`src/lib/games/checkers/engine.ts`, `GameCheckers.tsx`)**:
    - 엔진(`engine.ts:138-205`)은 8×8 어두운 칸(`isDark`, `:71`), 12v12 초기 배치(`newGame`, `:82-92`), 강제 잡기(`legalMoves`, `:174-200`), 최대 연쇄 다중 점프(`jumpChains`, `:138-168`), 점프 중 킹 승급 시 즉시 턴 종료(`:153-157`) 규칙을 정확히 구현한다(`engine.test.ts` **21/21 통과**).
    - **강제 잡기 안내 누락**: `engine.ts:203-205`가 `hasCapture()`를 export하지만 `GameCheckers.tsx:4-18`에서 임포트하지 않는다. 강제 잡기가 발생한 첫 턴에서도 하단 힌트(`:336-346`)가 일반 턴 문구(`"Your turn — tap one of your pieces."`)를 그대로 유지하고, 이동 가능 링(`:471-476`, `ring-neon-cyan/40`)도 일반 이동과 동일해 왜 다른 기물이 눌리지 않는지 안내하지 않는다(`04.png`). 다중 점프 2타 이후(`chain`, `:343`)에만 `"Keep jumping — you must finish the capture."`가 표시된다(`05.png`).
    - **AI 강도·무승부 부재**: `easy`는 합법 수 중 완전 균일 무작위(`engine.ts:299-302`), `hard`는 깊이 4 알파-베타 미니맥스(`HARD_DEPTH = 4`, `:242, 265-293, 304-321`)로 Quiescence 탐색이 없어 수평선 효과에 취약하며, `winner()`(`:228-235`)에 40수 무잡기/3회 반복 무승부 판정이 없다.
  - **CPU 턴 타이머·리셋·난이도 전환·오버레이 쉴드**:
    - CPU 턴(`CPU_DELAY = 620ms`, `CPU_DELAY_REDUCED = 240ms`, `GameCheckers.tsx:28-29, 177-198`) 도중 `New Game`을 클릭하면 `clearTimer()`(`:108-113, 283`)가 예약 타이머를 정상 취소해 고아 타이머 레이스는 발생하지 않는다(`orphanCpuTimerFiredAfter900ms: false`).
    - **UX #8 즉시 초기화**: 진행 중 상단 `New Game`(`:282-290, 395`)은 확인 없이 즉시 판을 초기화한다(`ux8NewGameImmediateWipeNoConfirm: true`, `resetDuringCpuThinkImmediateNoConfirm: true`).
    - **난이도 무음 전환**: 진행 중 `Easy`/`Hard` 토글(`:309-311, 353`)을 누르면 확인·판 초기화 없이 `difficultyRef`만 무음 갱신된다(`midGameDifficultySilentSwitch: true`).
    - **400ms 오버레이 쉴드 부재**: 종료 오버레이(`:506-516`) 등장 직후 `New Game`/`Try again` 버튼이 즉시 클릭 가능 상태다(`overlayShieldMissing: true`).
  - **ARIA 그리드·키보드·포커스·기능 부재 (`1440×900`)**:
    - `checkers-board`는 `role="grid"`(`GameCheckers.tsx:405`) 아래 **`role="row"` 래퍼 0개**로 64개 `role="gridcell"`을 직접 나열해 ARIA 그리드 구조를 위반한다(`invalidAriaGridMissingRows: true`, `rowWrappersCount: 0`, `gridcellsCount: 64`). `aria-live` 영역도 전무하다(`hasAriaLiveRegion: false`).
    - 화살표 키 내비게이션 리스너가 전혀 없고(`ArrowUp`/`Down`/`Left`/`Right` 모두 `prevented: false`, `movedFocus: false`), 키보드 `Enter`로 착수한 직후 출발/도착 칸 버튼이 `disabled`(`:493`)로 바뀌며 **포커스가 `document.body`로 유실**된다(`focusLostToBodyAfterMove: true`, `activeElementAfterMove: "BODY"`).
    - 자기 기물 칸 버튼(`:492`)의 `aria-label`도 `"Row 6, column 1, your man — move here"`처럼 출발 기물에 `"— move here"`를 잘못 덧붙인다.
    - 전역 `keydown` 리스너가 없어 `Ctrl+R`·`Meta+R`·`Ctrl+Z` 수정자 단축키는 가로채지 않는다(`defaultPrevented: false`).
    - **핵심 편의·피드백 기능 전면 부재**: `Undo`, `Hint`, 보드 시각 좌표(`A–H`/`1–8`, `hasBoardCoordinates: false`), 잡힌 기물/킹 카운터(HUD에 잔여 `Red`/`Black`만 표시), 킹 승급 텍스트/배너(유니코드 `♔` `:466` + 360ms 애니메이션만), 종료 후 보드 복기 토글이 모두 없다.
  - **오디오·모션 줄이기 (`AudioContext` · `prefers-reduced-motion: reduce`)**:
    - `AudioContext`는 제스처 전 `0`건 → 첫 유효 착수 후 `1`건 지연 생성(`lazyInitPass: true`), 음소거 토글 정상(`muteTogglePressed: true`). 단 `GameShell.tsx:104`가 OS 이모지 `🔊`/`🔇`를 직접 출력한다(`usesOsEmojiInMute: true`).
    - `prefers-reduced-motion: reduce` 환경에서 CPU 응답은 `302ms`(정상 `620ms` 대비 `CPU_DELAY_REDUCED = 240ms` 적용)로 단축되고 인라인 착지 애니메이션이 생략된다(`inlineLandingAnimOmitted: true`). 단 `GameCheckers.tsx:94, 389`가 반응형 상태 대신 `reducedRef.current`만 읽고 `<style>{CHK_STYLE}</style>`(`:49-68, 401`)에 `@media (prefers-reduced-motion: reduce)` 폴백이 없다.

- **결정적 장면 캡처 12장** (`docs/team/quality/captures/checkers/01.png` ~ `12.png`, `47812084`):

| 파일 | 뷰포트 (PNG 해상도) | 헤더 (`h` · 스탯 행) | 보드 (`w×h` · 칸 크기 · 폴드 초과) | 모달 팽창 (`boardStretchPx`) | 장면 설명 |
|---|---|---|---|---:|---|
| `01.png` | `390×844` (`780×1688`) | `116px` (**3행**) | `358×358` (`44.50px` · `0px`) | — | 모바일 390 초기 진입(3행 HUD, `New Game` 2줄 `63×52px`, `1.05:1` 암흑 격자, 흑돌 `1.27:1` 묻힘, 다크 퍼플 단절, OS `🔊`) |
| `02.png` | `390×844` (`780×1688`) | `116px` (**3행**) | `358×358` (`44.50px` · `0px`) | — | 모바일 390 보드·HUD·힌트·하단 리액션/Play Next 전체 구도 |
| `03.png` | `390×844` (`780×1688`) | `116px` (**3행**) | `358×358` (`44.50px` · `0px`) | — | 모바일 390 기물 선택`(5,2)` 시안 링 + 이동 가능 초록 점 2개 |
| `04.png` | `390×844` (`780×1688`) | `116px` (**3행**) | `358×358` (`44.50px` · `0px`) | — | 모바일 390 첫 수 이동 + CPU 응수 직후(강제 잡기 1기물만 활성인데 힌트·링에 강제 잡기 안내 누락) |
| `05.png` | `390×844` (`780×1688`) | `116px` (**3행**) | `358×358` (`44.50px` · `0px`) | — | 모바일 390 다중 점프 중간 상태(`Keep jumping — you must finish the capture.`, 2연속 잡기 2타 목적지 점) |
| `06.png` | `390×844` (`780×1688`) | `116px` (**3행**) | `358×358` (`44.50px` · `0px`) | — | 모바일 390 중반 진행(적 킹 `♔` 승급 · Red 9 vs Black 7 · `Easy` 전환, 적 킹 왕관 저시인성) |
| `07.png` | `360×740` (`720×1480`) | `116px` (**3행**) | `328×328` (`40.75px` · `0px`) | — | 소형 모바일 360 초기 화면(3행 HUD `116px`, 하단 여유 `13px`, 칸 크기 `40.75px < 44px`, `Easy`/`Hard` `28px`) |
| `08.png` | `390×844` (`780×1688`) | `76px` (**2행 점프**) | `358×358` (`44.50px` · `0px`) | `0px` | 모바일 390 승리 모달(`You win!`, 카운트 1자리 축소로 HUD가 3→2행 `40px` 점프, 패널 폭 `358px` 꽉 참, 콘페티 상하 이탈) |
| `09.png` | `390×844` (`780×1688`) | `116px` (**3행 복귀**) | `358×358` (`44.50px` · `0px`) | — | 모바일 390 종료 후 `New Game` 재시작(`Wins 1` 누적 · 12v12 복구, 다시 3행 `116px`로 `40px` 팽창) |
| `10.png` | `1440×900` (`1440×900`) | `76px` (시각 **2행**, JSON `rowCount=3`) | `448×448` (`55.75px` · `0px`) | — | 데스크톱 1440 초기 화면(넓은 화면에서도 `max-w-md` 시각 2행 `76px` HUD·JSON `rowCount=3`, `New Game` 2줄, 좌우 광활한 남보라 공백) |
| `11.png` | `1440×900` (`1440×900`) | `76px` (시각 **2행**, JSON `rowCount=3`) | `448×448` (`55.75px` · `0px`) | — | 데스크톱 1440 중반 킹 선택(Red 11/1K vs Black 9, `Black 9` 1행 상승으로 `Easy/Hard` 외톨이 2행) |
| `12.png` | `1440×900` (`1440×900`) | `76px` (시각 **2행**, JSON `rowCount=3`) | `448×448` (`55.75px` · `0px`) | `0px` | 데스크톱 1440 승리 모달(`You win!`, 턴 수·잡힌 기물·보드 복기 토글 부재, 네온 `GameOverlay`) |

- **핵심 코드 결함 원인 (`src/components/games/GameCheckers.tsx` · `src/lib/games/checkers/engine.ts`)**:
  1. **[치명] 체크무늬(`1.05:1`)·흑돌(`1.16~2.03:1`) 붕괴 및 비텍스트 WCAG 7/15건 실패 · 색각(CVD) 취약 (`GameCheckers.tsx:420, 444-446, 457-476`)**: 어두운 남보라(`#2e2342`) 위에 `bg-surface/40` vs `bg-bg/70`(`:420`)를 올려 밝은 칸(`#2e2342`)과 어두운 칸(`#271e48`) 대비가 **`1.05:1`**로 사실상 평탄화되었고, 컴퓨터 흑돌(`from-slate-600 to-slate-900`, `:445`)이 어두운 칸과 **`1.16~2.03:1`**로 묻힌다. 이동 가능 링(`ring-neon-cyan/40`, `:474`) `2.69:1`, 적 킹 왕관(`#fde68a` on `#f87171`, `:459`) `2.22:1`, 보드 외곽선 `1.67:1`이 모두 실패하며, 제1색맹(Protanopia)에서 적돌 vs 흑돌 대비가 **`2.34:1`**로 무너진다(형태·문양 이중 부호화 0).
  2. **[치명] 4뷰포트 전 구간 다행 HUD(`116px` 3행 / `1440` 시각 2행 `76px`·JSON `rowCount=3`) · 플레이 중 `40px` 동적 점프 · `ux-audit` `<44px` 2건 (`GameCheckers.tsx:348-400`, `GameShell.tsx:174-209`)**: `compactHeader` 미사용 + 4개 스탯(`Wins`/`Losses`/`Red`/`Black`, `:365-370`)과 `difficultyToggle`(`:348-363`) 혼합으로 모바일 `360`/`390`에서 **3행 `116px`**, 데스크톱 `1440`에서도 **시각 2행 `76px`**(DOM `top: 217·233·259/260px` 버킷으로 JSON `rowCount=3` 기록)으로 붕괴한다. 또한 `390×844` 플레이 중 기물 수가 2자리(`12`)→1자리(`≤9`)로 줄어들면 `116px`(3행)→`76px`(2행)으로 **`40px` 동적 보드 점프**가 발생한다(JSON 별도 스칼라가 아닌 `01.png`/`02.png`↔`08.png` 캡처 및 DOM 레이아웃 변화 비교 실측). `easy`(`52×28px`)·`hard`(`53×28px`)는 44px 터치 기준 미달(`ux-audit` `small: 2`)이며 `360×740` 보드 칸도 `40.75px`로 44px 미만이다.
  3. **[치명] 포털 세계관 단절(`GARDEN_PAPER_BOARD` 미편입) · 네온 오버레이 · OS 이모지 (`gardenRollout.ts:62, 205-242`, `GameCheckers.tsx:466, 506-516`, `GameShell.tsx:104`, `gameMeta.ts:93`)**: 크림 노을 정원 셸(`#fffaf0`) 안에 구형 밤 정원 남보라 슬랩(`#2e2342→#241c4a`)과 기본 `tone="neon"` `GameOverlay`가 놓이고, `🔊`/`🔇`·`⚫` OS 이모지와 단조로운 `♔` 텍스트 문자를 사용한다.
  4. **[치명] 강제 잡기 안내 누락(`hasCapture` 미사용) · Undo/Hint/좌표/잡힌 기물 트래커/복기 부재 · UX #8·400ms 쉴드 누락 (`GameCheckers.tsx:4-18, 282-290, 309-311, 336-346, 506-516`, `engine.ts:203-205, 228-242`)**: 강제 점프 첫 턴에 별도 안내·시각 강조가 없어 비활성 기물이 버그처럼 느껴지며, `Undo`·`Hint`·`A–H/1–8` 좌표·잡힌 기물 카운터·킹 승급 알림·UX #8 2탭 리셋 확인·400ms 오버레이 쉴드·종료 후 보드 복기가 전무하다.
  5. **[중대] ARIA 그리드 구조 위반(`role="row"` 0개) · 키보드 화살표 탐색 0 · 착수 후 포커스 `BODY` 유실 · 오라벨 (`GameCheckers.tsx:403-408, 480-501`)**: `role="grid"` 아래 `role="row"` 래퍼가 없고 화살표 키 탐색이 불가하며, 착수 직후 칸 버튼 비활성화(`:493`)로 포커스가 `BODY`로 탈락하고, 자기 기물 버튼에도 `"— move here"`(`:492`)가 붙는다.

- **레이아웃·터치·대비·색각 실측 (`47812084`, `checkers-47812084-before-log.json` 기준)**:
  - **4뷰포트 레이아웃·폴드·모달 (`overflowX = 0` 전 구간)**:
    - `360×740` (`firstReadyMs: 372`, `CLS: 0`): HUD **3행 `116px`**(`>44px`), 보드 `328×328`(칸 `40.75px`), `foldClipPx: 0/0/0`(프레임 하단 `727px`, 여유 `13px`), 모달 `boardStretchPx: 0px` · `panelInternalOverflowY: 0px`.
    - `360×780` (`firstReadyMs: 360`, `CLS: 0`): HUD **3행 `116px`**, 보드 `328×328`(칸 `40.75px`), `foldClipPx: 0/0/0`, 모달 `boardStretchPx: 0px` · `panelInternalOverflowY: 0px`.
    - `390×844` (`firstReadyMs: 373`, `CLS: 0`): 초기 HUD **3행 `116px`**(`rowCount=3`; 플레이 중 카운트 1자리 축소 시 `01.png`/`02.png`↔`08.png` 캡처·DOM 레이아웃 비교 실측상 2행 `76px`로 **`40px` 동적 점프** — JSON 별도 스칼라가 아닌 DOM 실측 관찰), 보드 `358×358`(칸 `44.50px`), `foldClipPx: 0/0/0`, 모달 `boardStretchPx: 0px` · `panelInternalOverflowY: 0px`(패널 폭 `358px` 꽉 참).
    - `1440×900` (`firstReadyMs: 368`, `CLS: 0.00277`): HUD **시각 2행 `76px`**(`>44px`, DOM `top: 217·233·259/260px` 1px 차 및 우측 컨트롤 버킷으로 JSON `rowCount=3` 기록), 보드 `448×448`(칸 `55.75px`), `foldClipPx: 0/0/0`, 모달 `boardStretchPx: 0px` · `panelInternalOverflowY: 0px`.
  - **`ux-audit` (`390×844` 터치)**: `small: 2`(`easy` `52×28px`, `hard` `53×28px`), `zoomInputs: []`, `overflowX: 0`, `noSelectCallout: 0`, `touchNone: []`, `noFeedback: []`, `meta: "width=device-width, initial-scale=1"`.
  - **DOM WCAG 2.1 대비 실측 (`390×844`·`1440×900`) — 텍스트 12/12 통과 / 비텍스트 7/15 실패**:
    - **텍스트 통과 (12/12, 실패 `0`)**: `page-h1` `9.76:1`, `goal-text` `5.95:1`, `hud-stat-label` `8.45:1`, `hud-stat-value` `7.50:1`, `difficulty-active` `8.90:1`, `difficulty-inactive` `8.39:1`, `new-game-btn` `8.90:1`, `hint-text` `8.99:1`, `overlay-title` `8.79:1`, `overlay-goal-hint` `10.84:1`, `overlay-next-game` `8.06:1`, `overlay-primary-btn` `8.90:1`.
    - **비텍스트 실패 (7/15건, `< 3.0:1`, 최저 `1.05:1`)**: ① `light-square vs dark-square` `#2e2342`/`#271e48` = **`1.05:1`**, ② `black-piece(dark-edge) vs dark-square` `#0f172a`/`#271e48` = **`1.16:1`**, ③ `black-piece(mid) vs dark-square` `#2b364a`/`#271e48` = **`1.27:1`**, ④ `board-border(22%) vs night-garden-bg` `#4d436a`/`#292046` = **`1.67:1`**, ⑤ `black-piece(light-top) vs dark-square` `#475569`/`#271e48` = **`2.03:1`**, ⑥ `king-crown(amber-200) vs red-piece(light)` `#fde68a`/`#f87171` = **`2.22:1`**, ⑦ `movable-ring(cyan/40) vs dark-square` `#516691`/`#271e48` = **`2.69:1`** *(통과 8건: `king-crown vs red-piece(mid)` `3.00:1`, `red-piece(dark-edge) vs dark-square` `3.18:1`, `red-piece(mid) vs black-piece(mid)` `3.25:1`, `red-piece(mid) vs dark-square` `4.12:1`, `dest-dot(green/80) vs dark-square` `6.32:1`, `selected-ring` `9.47:1`, `focus-ring` `9.47:1`, `king-crown vs black-piece(mid)` `9.76:1`)*.
  - **Machado (2009) 색각 시뮬레이션 (CVD, severity=1.0)**:
    - `red-piece(mid) vs black-piece(mid)`: 정상 `3.25:1`(`ΔRGB 192.2`) → **Protanopia `2.34:1`(`ΔRGB 90.9`, `<3.0` 실패)**, Deuteranopia `3.88:1`, Tritanopia `3.18:1`.
    - `red-piece(mid) vs dark-square`: 정상 `4.12:1` → **Protanopia `2.99:1`(`<3.0` 실패)**.
    - `king-crown(amber-200) vs red-piece(mid)`: 정상 `3.00:1` → **Deuteranopia `2.62:1`**, **Tritanopia `2.91:1`** (둘 다 `<3.0` 실패).
    - `light-square vs dark-square`: 전 유형 `1.04~1.06:1`(`ΔRGB 10.2~17.2`). `black-piece(mid) vs dark-square`: 전 유형 `1.25~1.28:1`. `movable-ring(cyan/40) vs dark-square`: 전 유형 `2.62~2.80:1`.

- **코드 핵심 줄 번호 (`nl -ba`, Before 커밋 `47812084` 기준) 및 카피 대조**:
  - 저장·병합·계측: `GameRenderer.tsx:206-207` (`storageKey="best:checkers"`), `GameCheckers.tsx:21, 115-127` (`bumpRecord`, `:121` `localStorage.setItem`), `:130-146` (`resolve`, `:142` `recordResult`), `:293-307` (`:296` `localStorage.getItem`), `mergeRules.ts:58` (`checkers: 'fieldsMax'`), `leaderboard.ts:92-94, 102` (`checkers: 'w'`, `hasLeaderboard === false`), `gameMeta.ts:93`, `gameStats.ts:72-84`.
  - UI·레이아웃·접근성 결함 지점: `GameCheckers.tsx:4-18` (`hasCapture` 미임포트), `:25-29` (`CPU_DELAY=620`, `CPU_DELAY_REDUCED=240`), `:49-68` (`CHK_STYLE`), `:85, 93-94` (기본 `'hard'`, `reducedRef`), `:177-198` (`scheduleCpu`/`startCpuTurn`), `:202-251` (`stepPlayer`), `:254-280` (`onSquare`), `:282-290` (`restart` 무확인), `:309-311` (`difficultyRef` 무음 전환), `:319-334` (`destKeys`/`movableKeys`), `:336-346` (`hint`), `:348-363` (`difficultyToggle` `:355` `28px`), `:365-370` (`stats` 4칩), `:372-400` (`GameShell` `compactHeader` 미사용 · `max-w-md`), `:401-408` (`checkers-board` `:405` `role="grid"` `role="row"` 누락), `:420` (`bg-bg/70` vs `bg-surface/40`), `:429-437` (`isDest`), `:438-470` (`:444-446` 기물·선택 링, `:457-468` `♔`), `:471-476` (`isMovable` `ring-neon-cyan/40`), `:480-501` (`:492` `— move here` 오라벨, `:493` `disabled` 포커스 유실), `:506-516` (`GameOverlay` `tone="neon"` · 400ms 쉴드 부재); `GameShell.tsx:104, 174-209`, `GameOverlay.tsx:92-116, 150-227`, `gardenRollout.ts:62, 205-242`, `loadingBox.ts:51`, `objectives.ts:30`.
  - 엔진 (`src/lib/games/checkers/engine.ts`): `:19` (`SIZE=8`), `:71` (`isDark`), `:82-92` (`newGame`), `:138-168` (`jumpChains`), `:174-200` (`legalMoves`), `:203-205` (`hasCapture`), `:211-222` (`applyMove`), `:228-235` (`winner`), `:239-242` (`MAN_VALUE`/`KING_VALUE`/`HARD_DEPTH=4`), `:245-263` (`evaluate`), `:265-293` (`search`), `:299-330` (`easyMove`/`hardMove`/`aiMove`).
  - 카피 대조: `registry.ts:939-964`, `gameIntros.ts:71-72`, `objectives.ts:30`은 8×8·적 선공·강제 잡기·다중 점프·킹 승급 시 턴 종료·Easy(무작위)/Hard(4-ply 미니맥스) 구현과 정확히 일치한다. (참고: `collections.ts:103`은 2인 컬렉션 공통 소개에서 패스앤플레이를 언급하나 Checkers 단일 게임은 vs Computer 전용.)
- **자동 게이트 현황 (`47812084`)**:
  - `vitest`: `src/lib/games/checkers/engine.test.ts` **21/21 통과** *(단 `GameCheckers.test.tsx` 부재)*.
  - `e2e/smoke.spec.ts:674-677` (`checkers`: 보드 가시성만 검증), `e2e/garden-frame.spec.ts:186-192` (`[b] checkers`: 정원 틀·초기 텍스트 대비만 검사)이므로 비텍스트 7/15 실패·3행 `116px` HUD 및 `40px` 동적 점프·`ux-audit` `small=2`·강제 잡기 미안내·ARIA `role="row"` 누락·포커스 유실은 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`ck-blind-1-1222`, `ck-blind-2-1222`, `ck-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들, 12/12 SHA-256 일치 검증)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫 10초 | 조작감 | 손맛 | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `ck-blind-1-1222` | **5.2** | 출시 불가 | 2 | 1 | 1 | 1 | 1 | 2 | 1 | 1 | 10 |
| `ck-blind-2-1222` | **4.8** | 출시 불가 | 2 | 1 | 1 | 1 | 1 | 1 | 2 | 1 | 10 |
| `ck-blind-3-1222` | **4.5** | 출시 불가 | 2 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 9 |
| **집계** | **평균 4.83** · **편차 0.7 ≤ 2.0 (3/3 전원 출시 불가 · 판독 확정)** | **출시 불가** | **3/3 전원 2** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **중앙값 1** | **중앙값 1** | **3/3 전원 1** | **각 축 중앙값 합 9** *(개별 `10·10·9`)* |

- **3인 공통 치명 결함 TOP 5**:
  1. **[치명] 체크무늬(`1.05:1`)·흑돌(`1.16~2.03:1`) 극저대비 및 색각 취약(`2.34:1`)**: 밤 정원 남보라 보드에서 밝은 칸과 어두운 칸 구분이 거의 불가능하고 컴퓨터 흑돌이 배경에 묻히며, 적 킹 `♔` 가독성과 색각 안전성이 떨어짐(`01~12.png`, `GameCheckers.tsx:420, 444-476`).
  2. **[치명] 전 구간 다행 HUD(`116px` 3행 / `1440` 시각 2행 `76px`·JSON `rowCount=3`) · 플레이 중 `40px` 보드 점프 · `28px` 난이도 버튼**: 모바일에서 3행으로 팽창하고 `New Game`이 2줄로 깨지며 기물 수가 1자리가 될 때 보드가 `40px` 튀고(`01`/`02`↔`08.png` DOM 비교), `Easy`/`Hard`가 `28px`로 44px 터치 기준 미달(`01`/`07`/`08`/`10.png`).
  3. **[치명] 강제 잡기 미안내 · Undo/Hint/좌표/잡힌 기물/복기 전무 · UX #8·400ms 쉴드 부재**: 강제 점프 시 왜 다른 기물이 선택되지 않는지 알려주지 않고(`04.png`), 현대적 체커 기본 편의(Undo·Hint·A–H/1–8 좌표·잡힌 기물 표시·보드 복기)와 오조작 방어(2탭 리셋·400ms 쉴드)가 전무.
  4. **[치명] 크림 정원 포털과 다크 네온 보드·오버레이 톤 단절 및 OS 이모지**: 따뜻한 크림 정원 틀 안에 구형 다크 퍼플 박스와 네온 `GameOverlay`, OS `🔊` 이모지가 혼재(`01~12.png`, `gardenRollout.ts:62, 205-242`).
  5. **[중대] 키보드·스크린리더 접근성 결함**: `role="grid"` 내 `role="row"` 누락, 화살표 키 탐색 0, 착수 직후 포커스 `BODY` 유실, 자기 기물 `"— move here"` 오라벨, `aria-live` 부재(`GameCheckers.tsx:405, 480-501`).

---

## 4. 장부 8항목 기준 채점 — 총합 `9 / 24`

> ※ 장부 8항목 `[2, 1, 1, 1, 1, 1, 1, 1]` = 총합 **`9 / 24`**는 3인 블라인드 각 축 중앙값 `[2, 1, 1, 1, 1, 1, 1, 1]` 합계 **`9 / 24`**(개별 합계 `10·10·9`, 평균 `4.83/10`)와 **100% 일치**한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`47812084`) |
|---|---:|---|
| 1. 첫 10초 | **2** | 첫 준비 `360~375ms`·선택 링(`9.47:1`)과 초록 이동 점(`6.32:1`)으로 첫 수 착수가 즉각 이해되고 4뷰포트 모두 `foldClipPx = 0`. 다만 3행 `116px` HUD, 거의 안 보이는 `1.05:1` 체크무늬, 흑돌 묻힘, 강제 잡기 미안내가 첫인상을 깎음 (블라인드 3/3 전원 `2`). |
| 2. 조작감 | **1** | 탭 선택·이동·다중 점프 단계 입력·CPU 타이머 정리는 동작. 치명 감점: **`ux-audit` `small=2`(`easy` `52×28px`, `hard` `53×28px`)** 및 `360px` 칸 `40.75px`, **강제 잡기 첫 턴 무안내**, **`Undo`/`Hint` 부재**, **UX #8 `New Game` 무확인 즉시 초기화**, **난이도 진행 중 무음 전환**, **400ms 오버레이 쉴드 부재**, **ARIA `role="row"` 누락·화살표 키 탐색 0·착수 후 포커스 `BODY` 유실·자기 기물 `"— move here"` 오라벨** (블라인드 3/3 전원 `1`). |
| 3. 손맛 | **1** | `AudioContext` 지연 생성(`0→1`)·음소거·착지 슬라이드·`reduced-motion` CPU 응답 단축(`302ms`)은 동작. 감점: 강제 점프·직전 수 출발/도착 궤적 강조 부재, 잡기·킹 승급 시 텍스트/배너/피드백 미약(유니코드 `♔` 1개), 콘페티 보드 상하 이탈(`08.png`), `CHK_STYLE` reduced-motion CSS 폴백·반응형 `reduced` 구독 누락 (블라인드 3/3 전원 `1`). |
| 4. 읽기 쉬움 | **1** | 텍스트 대비 12/12 통과(`5.95~10.84:1`)이나 **비텍스트 WCAG 7/15건 실패** — 밝은 칸 vs 어두운 칸 **`1.05:1`**, 흑돌 vs 어두운 칸 **`1.16~2.03:1`**, 이동 가능 링 **`2.69:1`**, 적 킹 왕관 상단 **`2.22:1`**, 보드 테두리 **`1.67:1`**. **색각(CVD) 실패**: Protanopia 적 vs 흑 **`2.34:1`**, Deuteranopia 적 킹 왕관 **`2.62:1`**. `A–H/1–8` 좌표·잡힌 기물/킹 카운터 전무 (블라인드 3/3 전원 `1`). |
| 5. 난이도 곡선 | **1** | `engine.ts`의 강제 잡기·다중 점프·킹 승급 규칙(`vitest` 21/21 통과)과 `Easy`(무작위)/`Hard`(4-ply 미니맥스) 2단계는 동작하나, 중간 단계 부재·`Hard` Quiescence 탐색 및 무승부(40수/3회 반복) 규칙 부재·진행 중 난이도 무음 전환 허용으로 학습/도전 곡선이 거침 (블라인드 3/3 전원 `1`). |
| 6. 다시 하고 싶음 | **1** | `best:checkers` `{w,l}` 누적·`stats:checkers`·`'win'/'lose'` 비콘 정상. 감점: 종료 모달에 턴 수·잡힌 기물·난이도 요약·`View board` 복기 토글·난이도별 다음 목표 코칭이 없고 `Next:` 버튼이 본 CTA보다 과도하게 크며, `Undo`/기록 복기가 없어 리플레이 동기 약화 (블라인드 `2·1·1`, 중앙값 `1`). |
| 7. 모바일 390 | **1** | `overflowX = 0`·`CLS = 0`·`foldClipPx = 0`·`boardStretchPx = 0px`·비-API 오류 `0/0`은 양호하나, **3행 `116px` 과대 HUD**·**`New Game` 2줄(`63×52px`)**·**플레이 중 카운트 1자리 축소 시 `40px` 보드 점프**·**`ux-audit` `small=2`(`28px`)**·`360×740` 칸 `40.75px`·모달 패널 폭 `358px` 여백 0이 중첩 (블라인드 `1·2·1`, 중앙값 `1`). |
| 8. 세계관 | **1** | `GARDEN_BATCHES.b` 바깥 틀은 정원 셸이나 **`GARDEN_PAPER_BOARD` 미편입**으로 다크 네온 남보라 보드·네온 `GameOverlay`·OS `🔊` 이모지가 크림 정원 세계관과 충돌하고, 추상 그라디언트 원·텍스트 `♔`만으로는 따뜻한 정원 목재 보드 감성이 부족 (블라인드 3/3 전원 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, 공용 셸·저장 키 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`GameCheckers.tsx:121, 296`, `best:checkers` `{w,l}` JSON 및 `mergeRules.ts:58` `fieldsMax`, `leaderboard.ts:102` `checkers: 'w'`), `recordResult` 호출 줄(`GameCheckers.tsx:142` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/checkers/engine.ts` 기존 export 계약(`SIZE`/`isDark`/`newGame`/`countPieces`/`counts`/`legalMoves`/`hasCapture`/`applyMove`/`winner`/`aiMove`) 및 기존 단위 테스트 21건 호환, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 계약에는 파괴적 변경이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] 크림 종이 정원 목재 체커 판(`GARDEN_PAPER_BOARD` + `checkers/garden.ts`) · 고대비 8×8 체크무늬·`A–H/1–8` 좌표 · 색각 이중 부호화 SVG 기물/킹 · 1행 `44px` 고정 HUD(`CLS 0`, `40px` 동적 점프 제거) · `GameOverlay tone="cozy"` · WCAG `0`실패**
   - **코드 근거**: `gardenRollout.ts:62, 205-242` (다크 퍼플 단절), `GameCheckers.tsx:348-400, 420, 444-476, 506-516` (3행 `116px`/시각 2행 `76px`·JSON `rowCount=3` HUD, `40px` 동적 점프, `New Game` 2줄, 비텍스트 WCAG 7/15 실패·체크무늬 `1.05:1`·흑돌 `1.16~2.03:1`·적 킹 `2.22:1`·Protanopia `2.34:1`, 네온 오버레이, 좌표 부재).
   - **수정 내용**: ① `checkers`를 `GARDEN_PAPER_BOARD`로 편입하고 `src/lib/games/checkers/garden.ts` 정원 팔레트(따뜻한 크림/올리브·호두나무 8×8 체크무늬 `≥3.5:1`, 짙은 적갈/에스프레소 입체 SVG 기물 + 색각 이중 부호화 문양·고대비 왕관 SVG, 전 상태 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`·CVD `≥3.0:1`, WCAG **0실패**) 적용, ② `A–H`/`1–8` 보드 좌표와 `GameShell compactHeader` + `newGameVariant="ghost"`로 4뷰포트(`360×740`/`360×780`/`390×844`/`1440×900`) **1행 `44px` 고정 HUD(`CLS 0`, 동적 점프 `0px`)** 및 `New Game` 1줄화 달성, ③ `GameOverlay tone="cozy" compact keepSeat quietNext` + 콘페티 `overflow-hidden` 내부 수납 적용.
   - **사전 가설 Ha**: `세계관` **+2** (`1 → 3`) · `읽기 쉬움` **+1** (`1 → 2`) · `모바일 390` **+1** (`1 → 2`) · `첫 10초` **+1** (`2 → 3`).

2. **[Hb] 강제 잡기(`hasCapture`)·다중 점프 실시간 배지/링 구분 · `Undo`·`Hint` · UX #8 2탭 리셋 확인 · `400ms` 오버레이 쉴드 · 완전 ARIA 그리드(`role="row"`+화살표 키+포커스 복원+정확한 `aria-label`+`aria-live`) · `≥44px` 난이도/액션 컨트롤(`small: []`)**
   - **코드 근거**: `GameCheckers.tsx:4-18, 282-290, 309-311, 336-363, 405, 480-516`, `engine.ts:203-205` (`hasCapture` 미사용, `easy`/`hard` `28px`, Undo/Hint 부재, UX #8 무확인, 400ms 쉴드 부재, `role="row"` 0개, 화살표 탐색 0, 착수 후 포커스 `BODY` 유실, 자기 기물 `"— move here"` 오라벨, `CHK_STYLE` reduced-motion 누락).
   - **수정 내용**: ① `hasCapture(state)`를 연결해 강제 잡기 턴에 전용 배지·고대비 점프 링·`aria-live="polite"` 안내와 직전 수 출발/도착 궤적·킹 승급 토스트를 제공, ② 1수 `Undo`(플레이어+CPU 1라운드 복원, 진행 중 비활성 가드) 및 최적 수 `Hint` 추가, ③ 난이도 토글·액션 버튼을 전부 `≥44px`(`ux-audit` `small: []`)로 정비하고 진행 중 `New Game`/난이도 전환에 **UX #8 2탭 확인** 및 종료 시 **`400ms` 오버레이 쉴드** 적용, ④ 8개 `role="row"` 래퍼·화살표 키 2D 로빙 탭인덱스·착수 후 포커스 보존·정확한 `aria-label`(출발 기물 `"select"` vs 목적지 `"move here"`/`"jump here"`)·반응형 `reduced` 구독 및 `@media (prefers-reduced-motion: reduce)` CSS 폴백 구현.
   - **사전 가설 Hb**: `조작감` **+1** (`1 → 2`) · `손맛` **+1** (`1 → 2`).

3. **[Hc] AI 탐색/평가 고도화(Quiescence·기동성/후방 방어 평가 + 무승부 안전 가드) · 잡힌 기물/킹 트래커 · 종료 요약·`View board` 복기·난이도별 재도전 코칭 루프**
   - **코드 근거**: `engine.ts:228-293, 304-321` (`HARD_DEPTH=4` 수평선 효과, 무승부 판정 부재), `GameCheckers.tsx:365-370, 506-516` (잡힌 기물/킹 트래커 부재, 종료 모달 요약·복기·코칭 부재).
   - **수정 내용**: ① 기존 `aiMove`/`legalMoves`/`winner` 테스트 호환을 지키면서 `hard` 평가·Quiescence(연속 잡기 안정화) 보강 및 장기 반복/40수 무진전 교착 안전 가드 추가, ② 보드 상/하단에 잡힌 기물·보유 킹 뱃지 트래커를 배치해 전황 가독성 강화, ③ 종료 모달에 턴 수·포획 수·킹 수 요약, `View board`/`Show result`(`Escape`) 복기 토글, `Easy` 승 시 원탭 `Try Hard` 등 난이도별 코칭 루프를 추가(새 저장 키 **0**).
   - **사전 가설 Hc**: `난이도 곡선` **+1** (`1 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+9** (장부 **`9 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[3, 2, 2, 2, 2, 2, 2, 3]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`4.83 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.3 / 10`**, 개선폭 **`Δ ≥ +2.5`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `checkers` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·`recordResult`·기존 엔진 export 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`GameCheckers.tsx:121, 296`, `best:checkers` `{w,l}` JSON 및 `mergeRules.ts:58` `fieldsMax`, `leaderboard.ts:102`), `recordResult` 호출 줄(`GameCheckers.tsx:142` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/checkers/engine.ts` 기존 export 계약 및 기존 테스트 21건, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 계약 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **엔진·컴포넌트 테스트 확장 및 2방향 오답 검사 선행 (`src/components/games/GameCheckers.test.tsx`)**:
   - `engine.test.ts` 기존 21건 + Quiescence/무승부 가드 단위 테스트 통과, 신규 `GameCheckers.test.tsx`를 선행 작성해 새 단언(1행 `44px` HUD·강제 잡기 `hasCapture` 배지/안내·Undo/Hint·UX #8 2탭 리셋/난이도 전환·`400ms` 오버레이 쉴드·ARIA `role="row"` 8행·화살표 키 탐색·착수 후 포커스 보존·정확한 `aria-label`·`Ctrl/Meta` 미가로채기·`View board` 복기·`reduced-motion` 억제)이 main 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/checks/consistency.mjs --strict` 모순 0건, `checkers/engine.test.ts`·`GameCheckers.test.tsx`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts` 통과 확인, UI·조작이 바뀐 `/checkers` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[b] checkers` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `checkers/garden.ts` 전 상태 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`·Machado CVD `≥3.0:1`(WCAG **0실패**) + 색각 이중 부호화 SVG 기물/킹 + `A–H/1–8` 좌표 + `360×740`·`360×780`·`390×844`·`1440×900` 4뷰포트 1행 `44px` 고정 HUD(`CLS 0`, 동적 점프 `0px`)·`0px` 폴드 클리핑·`boardStretchPx === 0px` + `node scripts/ux-audit.mjs` `/checkers` `small: []`·`zoomInputs: []`·`noFeedback: []` + `AudioContext` 0누수 + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.3 / 10`** (`Δ ≥ +2.5`) · 장부 **`9/24 → ≥18/24`** 목표 검증.
