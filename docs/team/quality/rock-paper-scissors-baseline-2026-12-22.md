# Rock Paper Scissors (`rock-paper-scissors`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`e799903d7a8b83642112f85fbce740aefe394a85`** (`e799903d` — 본 문서의 모든 소스 줄 번호와 실측 수치는 `e799903d` 기준)
> 캡처 경로: `docs/team/quality/rock-paper-scissors-before-2026-12-22/01.png` ~ `12.png` (12장) · 계측 로그 `docs/team/quality/rock-paper-scissors-before-2026-12-22/rock-paper-scissors-e799903d-before-log.json` (로컬 정적 빌드 `out/` · `?ref=qa` · `/api/**` 목/차단 · `baseUrl: "static-out-bundle"`)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-23.md`)**: `rock-paper-scissors`는 최근 4일 지표에서 `12-20` **84위(`0명 / 0건`, 대상 100개)**, `12-21` **83위(`0명 / 0건`, 대상 100개)**, `12-22` **84위(`0명 / 0건`, 대상 100개)**, `12-23` **79위(`0명 / 0건`, 대상 90개)**를 기록했으며(`2026-12-23` 창 `2026-12-08 01:18 ~ 2026-12-22 01:18 UTC`, 표본 부족), 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과`·점수 등록 상위 표)**: 최근 4일 지표(`2026-12-20` ~ `2026-12-23`, 주간 외부 사람 `11→10→10→7명`) 모두 상위 표 미등재(14일 누적 `0명 / 0건`).
- **기준값 판정**: `view 0`, `n = 0 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측·저장·리더보드 계약 확인 ([치명] 무승부 비콘 `'lose'` 오집계)**:
  - `src/components/GameRenderer.tsx:123, 189`이 `storageKey="best:rock-paper-scissors"`를 전달하고, `src/components/games/GameRps.tsx:38-51, 103`이 매 라운드 판정 후 `localStorage.setItem(storageKey, JSON.stringify(next.tallies))`로 `{ wins, losses, draws }` JSON을 저장한다(`src/lib/auth/mergeRules.ts:13, 52` `'rock-paper-scissors': 'fieldsMax'`, `src/lib/leaderboard.ts:92-94, 99-110` `hasLeaderboard('rock-paper-scissors') === false`, `WINS_JSON_GAMES['rock-paper-scissors'] = 'wins'`).
  - **무승부(`draw`) 비콘 `'lose'` 오집계**: `src/lib/games/gameMeta.ts:84, 196-198`은 비-endless 승패 게임(`isEndless('rock-paper-scissors') === false`)으로 정의하고 `src/lib/gameStats.ts:72-84`의 `recordResult`는 `{ won: boolean; outcome?: 'draw' }`를 지원하지만, `GameRps.tsx:111`이 `recordResult(storageKey.replace(/^best:/, ''), { won: outcome === 'win' })`만 호출해 `outcome: 'draw'`를 누락한다. 그 결과 자연 플레이 3회 실측에서 발생한 **무승부 7/7건 전원이 `/api/hit`에 `event: "lose"`로 오집계**됐다(`event: "draw"` 0건).

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성·안전장치·모션 프로브 요약 (`e799903d`, 프로덕션 `out/`)

- **자연 플레이 3판** (`naturalPlay`, 실 `Math.random`·실 `Date.now` · 100% 헤드리스 Playwright · `/rock-paper-scissors?ref=qa` · `/api/**` 204 가로채기):

| 판 ID | 뷰포트·입력 | 첫 준비(`firstReadyMs`) | 진행 라운드(승/패/무) | 매치 결과 | `best:rock-paper-scissors` | `stats:rock-paper-scissors` | `played:all` | `/api/hit` 결과 비콘 | 리로드 보존 | 콘솔 / 페이지 오류 |
|---|---|---:|---|---|---|---|---|---|---|---|
| `nat-390-endless-and-match` | `390×844` 터치 | 602 ms | 9판 (Endless 3 + Ft3 6 · `2승 4패 3무`) | `match-lose` (`1 — 3`) | `{"wins":2,"losses":4,"draws":3}` | `{"plays":9,"wins":2}` | `["rock-paper-scissors"]` | `win: 2`, **`lose: 7` (`draw: 0`!)** | 승/패/무 보존, 매치/연승 초기화 | `0 / 0` |
| `nat-1440-match-ft3` | `1440×900` 데스크톱 | 606 ms | 8판 (Ft3 · `2승 3패 3무`) | `match-lose` (`2 — 3`) | `{"wins":2,"losses":3,"draws":3}` | `{"plays":8,"wins":2}` | `["rock-paper-scissors"]` | `win: 2`, **`lose: 6` (`draw: 0`!)** | 승/패/무 보존, 매치/연승 초기화 | `0 / 0` |
| `nat-360-match-ft3` | `360×740` 터치 | 615 ms | 6판 (Ft3 · `2승 3패 1무`) | `match-lose` (`2 — 3`) | `{"wins":2,"losses":3,"draws":1}` | `{"plays":6,"wins":2}` | `["rock-paper-scissors"]` | `win: 2`, **`lose: 4` (`draw: 0`!)** | 승/패/무 보존, 매치/연승 초기화 | `0 / 0` |
| **요약** | 3뷰포트 3회(23라운드) | 602~615 ms | **3/3 매치 완주** | 정상 | 저장·복원 정상 | 라운드 단위 누적 | 정상 | **무승부 7/7 `'lose'` 오전송** | 정상 | **총 `0 / 0`** |

- **조작·접근성·안전장치·모션·카피 프로브 (`360×740`, `390×844`, `1440×900`)**:
  - **[치명] 반직관적 승패 배너 카피 & 서스펜스 중 가짜 패·이전 연승 노출 (`02/03/05/10/11.png`)**: `GameRps.tsx:311-312`가 `{RESULT_TEXT[outcome]} — ${LABEL[last.computer]}`로 **상대(컴퓨터) 패 이름만** 뒤에 붙여, 플레이어가 보(`Paper`)로 바위(`Rock`)를 이겨도 `"You win! — Rock"`(`05/11.png`), 주먹(`Rock`)으로 가위(`Scissors`)를 이겨도 `"You win! — Scissors"`(`03.png`)로 출력돼 즉각적인 오독을 유발한다. 서스펜스(`750ms`, `:16, 170-175, 184-192`) 중에는 컴퓨터 박스가 실제 패 이모지를 130ms마다 순환해 가짜 결과처럼 보이며, 이전 연승 배지(`:318-325`, `10.png`)가 공백 결과 배너 아래 붕 뜬 채 잔류한다. 또한 상단 누적 전적(`Wins`/`Losses`/`Draw` — 단수/복수 혼용, `:202-206`)과 보드 내부 매치 점수(`You X — Y Computer`, `:264-273`)가 공존해 모드 전환 후에도 전적이 섞여 보인다(`07/12.png`).
  - **[치명] 전 뷰포트 다행 기형 HUD · 플레이 중 `+72px` 보드 점프 · 모바일 폴드 절단 & 스티키 헤더 침범**:
    - `GameRps.tsx:247-256`이 `GameShell` 기본(`compactHeader={false}`)에 `stats` 3개와 `headerExtra`(`targetToggle`)를 한 컨테이너에 밀어 넣어 `360`/`390`에서 **`138px` 3행**(`Draw 0` 2행 고아, `First to 3`/`First to 5` 2줄 깨짐, `New match` `66.3×52px` 2줄)으로 붕괴한다. `1440×900`에서도 `400×76` 2행(우측 수직 중앙 정렬 포함 JSON `hudRows: 3`, `New match` 2줄, 모드 토글 **`28px` 높이**)이며 3자리 전적 시 `400×118`(`+42px`, 좌측 3행·JSON `hudRows: 4`)으로 점프하고 콜드 로드 `CLS 0.002612`(`67ms`)가 발생한다.
    - `rps-match`(`+36px`, `:264-273`)와 `rps-streak`(`+36px`, `:318-325`)가 조건부 마운트되어 보드가 최대 **`+72px`** 출렁이며, `360×740`에서는 `First to 3` 전환 즉시 하단 힌트 **`28.5px` 폴드 절단**(`02.png` 서스펜스 1줄 힌트도 `8.5px` 반토막 절단), `2+ 연승` 시 보드 **`12.5px`**·힌트 **`64.5px`** 절단, `360×780`에서도 연승 시 힌트 **`24.5px`** 절단이 발생한다. `03.png`(`scrollY: 190`)에서는 반투명 고정 헤더가 `Wins 1`/`Losses 0` HUD를 직접 침범·절단한다.
  - **[치명] `400ms` 오버레이 쉴드 부재 · UX #8 무확인 리셋 + 모드 전환 시 `streak` 미초기화 버그 · `visibilitychange`/`blur` 미정지**:
    - **`400ms` 쉴드 실패 (`overlayShield400ms`)**: 매치 종료 오버레이 등장 즉시 `Play again`이 활성(`disabled: false`, `pointerEvents: "auto"`, `overlayPointerEvents: "auto"`), `earlyClickMs: 309ms` 클릭이 그대로 관통해 오버레이가 닫혔다(`clickPassedThroughImmediately: true`, `GameRps.tsx:353-362`).
    - **UX #8 확인 모달 실패 + 상태 잔존 버그 (`ux8ConfirmModal`)**: `You 2 — 0 Computer · first to 3`, `🔥 3 win streak` 상태에서 `New match` 1클릭 시 확인 대화상자 `0건`으로 즉시 `0 — 0` 및 연승 초기화(`:144-156`). 또한 `You 2 — 0 Computer · first to 3`, `🔥 2 win streak`에서 `First to 5` 1클릭 시에도 무확인 초기화되며, **`changeTarget`(`:158-167`)이 `state.streak`을 초기화하지 않아 `You 0 — 0 Computer · first to 5` 새 매치에 이전 `🔥 2 win streak`가 그대로 남는 버그**가 실측됐다.
    - **`blur`/`visibilitychange` 미정지 (`blurAndVisibility`)**: `GameRps.tsx:1-417`에 `visibilitychange`/`blur` 리스너 0건. 서스펜스 직후 숨김·블러 후 `911ms` 경과 시 백그라운드에서 그대로 판정·사운드 재생 완료(`resolvedWhileHidden: true`, `pausedOnHiddenOrBlur: false`).
  - **[치명] 키보드 단축키 0% · 토글 `:focus-visible` 미설계 · `ux-audit` 종료 시 배면 미차폐 · `reduced-motion` `<Confetti>` 잔존**:
    - `GameRps.tsx:1-417`에 `keydown` 리스너 **0건**(`hasKeydownListenerInComponent: false`, `hasKeydownModifierGuard: false`)으로 `r`/`p`/`s`/`1`/`2`/`3` 입력 완전 무반응(`playerHand: "❔"`).
    - `Mute sound`/`New match`/`Rock`/`Paper`/`Scissors`는 `.btn-press` 120ms 전환 후 커스텀 `2px` 링이 표시되나, **`Endless`/`First to 3`/`First to 5`(`GameRps.tsx:208-227`)는 커스텀 `focus-visible:ring-*`가 전무**하고 브라우저 기본 `1px auto rgb(153,200,255)` 아웃라인이 부모 `overflow-hidden`(`:210`)에 잘리며 활성 `#ffd966` 배경과 저대비(`1.27:1`)다.
    - `ux-audit` (`390×844` 터치): `idle` `small: []`는 토글이 **2줄로 강제 깨져 `48px` 높이가 된 부작용**이며 1줄인 `1440×900`에서는 **`28px` 높이**(`<44px`)다. `matchOver`에서는 오버레이 배면 `Rock`/`Paper`/`Scissors`가 `inert`/`aria-hidden` 미처리로 **`small: 3건`** 검출됐다(`overlaps: []`, `clipped: []`, `noFeedback: []`, `zoomInputs: []`, `touchNone: []`, `overflowX: 0`).
    - `prefers-reduced-motion: reduce` (`reducedMotion`, `390×844`): 서스펜스 생략 즉시 판정(`resolveMsReduced: 37ms`, `activeRunningAnimations: []`, 컴포넌트 애니메이션 전부 `none`)은 동작하나, 매치 승리 시 공용 `GameOverlay.tsx:157`의 `<Confetti active={show} />` 캔버스(`confettiCanvasCount: 1`, `300×150`)가 마운트된다.

- **결정적 장면 캡처 12장** (`docs/team/quality/rock-paper-scissors-before-2026-12-22/01.png` ~ `12.png`, `e799903d`, `IHDR`/`IDAT`/`IEND` 클린 청크 · `mtime 2026-12-22T00:00:00Z` · 12/12 SHA-256 일치 · 0바이트 없음 · 오류 0/0):

| 파일 | 뷰포트 (PNG 해상도 · 크기) | `scrollY` | HUD (`w×h` · JSON 행) | 보드 (`w×h`) | 장면 설명 | SHA-256 |
|---|---|---:|---|---|---|---|
| `01.png` | `360×740` (`720×1480` · `171,598 B`) | `0` | `328×138` (3행) | `328×308` | 소형 모바일 초기 화면(`Endless` 기본, `Draw 0` 고아, `First/to 3`·`New/match` 2줄, OS 3D 이모지) | `8919e6b49e4100dbee09ee3e13be455570d45196e276772de7e68188645f970b` |
| `02.png` | `360×740` (`720×1480` · `183,300 B`) | `0` | `328×138` (3행) | `328×344` (**`+36px`**) | 소형 모바일 `First to 3` 서스펜스 중(하단 `"Rock… Paper… Scissors…"` `8.5px` 반토막 클립, 3버튼 `opacity-50` 저대비) | `4fb1fbbc5f17680aa8c87dbc4add431b1088450e07f30f89a597abc860a6d52f` |
| `03.png` | `360×740` (`720×1480` · `243,689 B`) | `190` | 고정 헤더 침범·절단 | `328×344` | 소형 모바일 하단 스크롤(스티키 헤더가 `Wins 1`/`Losses 0` 침범·절단, `"You win! — Scissors"` 반직관 카피) | `d5da4d1c4265536199d59295295e8d87a29fa3cf6221c9d71a27f77df5984de1` |
| `04.png` | `390×844` (`780×1688` · `198,964 B`) | `0` | `358×138` (3행) | `358×318` | 표준 모바일 초기 화면(크림 정원 vs 다크 남보라 `14.06:1`, 3행 HUD, 저대비 테두리 `1.67:1`) | `49b7eac61efa2652631210612d8e56a24152cb8a37a44460e3b37ded0c7712ce` |
| `05.png` | `390×844` (`780×1688` · `221,583 B`) | `0` | `358×138` (3행) | `358×354` (**`+36px`**) | 표준 모바일 승리+연승(`"You win! — Rock"` 오독 카피, `🔥 2 win streak` 보드 세로 점프, 승자 카드 강조 부재) | `6ce5add8d949cd6bcddba59bd5e64350f2ba223ca486292dd46e2af0e0cb77fa` |
| `06.png` | `390×844` (`780×1688` · `224,600 B`) | `0` | `358×138` (3행) | `358×318` | 표준 모바일 무승부(`Draw — Paper`, 연승 소멸로 보드 `-36px` 축소, 선택 카드 노란 글로우 잔존) | `4548578d3b078b4643d515650c5a0e83fa8d038c98254bb86b0166b032df4c8a` |
| `07.png` | `390×844` (`780×1688` · `223,181 B`) | `0` | `358×138` (3행) | `358×354` | 표준 모바일 `First to 3` 패배(`You 2 — 1 Computer` vs 누적 `Wins 4/Losses 1/Draw 1` 혼선, `"You lose — Rock"`) | `8fb67fbd3bf4612c9e5193c6b274eff72655376d55c84d1c1425dd597a83f9de` |
| `08.png` | `390×844` (`780×1688` · `235,537 B`) | `0` | `358×138` (3행) | `358×354` | 표준 모바일 매치 승리 모달(`tone="neon"` 녹색 이중 테두리·콘페티 이탈·유령 텍스트 투과·중복 `New match`/`Play again`) | `6202db5a5a347534c1063d176a00b4bef2cf24b953afae516ca1fe414b9024db` |
| `09.png` | `1440×900` (`1440×900` · `119,792 B`) | `0` | `400×76` (좌 2행·`3`) | `400×332` | 데스크톱 초기 화면(`max-w-100` 내부 2줄 `New/match`, `28px` 소형 토글, 좌우 넓은 남보라 여백) | `b6e779d5b356583dc1cdcc58b99cc963937e22d2b671aa0025376f303f562c24` |
| `10.png` | `1440×900` (`1440×900` · `129,728 B`) | `0` | `400×76` (좌 2행·`3`) | `400×404` (**`+72px`**) | 데스크톱 `First to 5` 서스펜스 중(가짜 패 순환·이전 `🔥 2 win streak` 잔류·3버튼 `opacity-50` 저대비) | `4bdc2970b5c98f95bb68725f4a7c76cbff52f223eec40e580ee4cb3884f3567b` |
| `11.png` | `1440×900` (`1440×900` · `138,183 B`) | `0` | `400×76` (좌 2행·`3`) | `400×404` (**`+72px`**) | 데스크톱 `First to 5` 승리+3연승(`You 4 — 1 Computer`, `"You win! — Rock"`, `🔥 3 win streak`) | `713483e7fbbb3a3008d1cad5ab190e1a4bf4b54156524a236723dd39907af923` |
| `12.png` | `1440×900` (`1440×900` · `141,028 B`) | `0` | `400×76` (좌 2행·`3`) | `400×368` | 데스크톱 매치 패배 모달(`Computer won the / match` 고아 줄바꿈, 적색 네온 카드, 누적 `Wins 5/Losses 4`와 `1 — 3` 충돌) | `8d90ce080b948f6d6b80667e6347179c0ee542557fa376b20aa9e035e03a6302` |

- **레이아웃·터치·WCAG 2.1 + Machado CVD 실측 (`e799903d`, `rock-paper-scissors-e799903d-before-log.json` 기준)**:
  - **4뷰포트 레이아웃·CLS·HUD·폴드·보드 점프 (`overflowX = 0`, `overlayPanelOverflowPx = 0`, 오류 `0/0` 전 구간)**:
    - `360×740` (`firstReadyMs: 596`, `CLS: 0`): HUD `328×138` 3행(`New match` `66.3×52` 2줄, 토글 `48px` 2줄), 보드 `328×308` (`gardenFoldClipPx: 8.5px`) → `First to 3` `328×344` (`+36px`, **`hintFoldClipPx: 28.5px`**) → `2+ 연승` `328×380` (`+72px`, **`boardFoldClipPx: 12.5px` · `hintFoldClipPx: 64.5px`**) → `matchOver` `328×344` (`boardStretchPx: 0px` vs Ft3, `+36px` vs idle).
    - `360×780` (`firstReadyMs: 604`, `CLS: 0`): HUD `328×138` 3행, 보드 `328×308 → 344 → 380` (**`2+ 연승` `hintFoldClipPx: 24.5px`**) → `matchOver` `328×344`.
    - `390×844` (`firstReadyMs: 602`, `CLS: 0`): HUD `358×138` 3행, 보드 `358×318 → 354 → 390` (`foldClipPx: 0px`) → `matchOver` `358×354`.
    - `1440×900` (`firstReadyMs: 606`, **`CLS: 0.002612`** `67ms`): HUD `400×76` 좌 2행(JSON `hudRows: 3`, `New match` `66.3×52` 2줄, 토글 **`28px` 1줄**) → 3자리 승패 시 **`400×118` (`+42px`, 좌 3행·JSON `hudRows: 4`)**, 보드 `400×332 → 368 → 404` (`+72px`) → `matchOver` `400×368`.
  - **WCAG 2.1 + Machado (2009) CVD 전수 감사 (`38쌍` 검사 — 일반 시력 `13/38` FAIL · CVD 포함 `13/38` FAIL)**:
    - **세계관 단절**: 밤 정원 슬랩 `#2e2342`/`#241c4a` vs 크림 정원 `#fffaf0` = **`14.06:1` / `15.06:1`**.
    - **실패 13쌍 (비텍스트 경계 11건 + 서스펜스 비활성 라벨 2건, 정상·P/D/T 전원 실패)**:

| 대상 쌍 | 유형 (기준) | 색 (`fg` / `bg`) | Normal / Protan / Deutan / Tritan | 비고 |
|---|---|---|---|---|
| `board-surface-vs-slab-top` · `hand-box-bg-vs-board` | non-text (`3.0`) | `#2e2342`/`#2e2342` · `#2b224b`/`#2d2243` | **`1.00 / 1.00 / 1.00 / 1.00`** · **`1.00 / 1.01 / 1.00 / 1.01`** | 면 분리 사실상 불가시 |
| `board-surface-vs-slab-bot` · `choice-idle-bg` · `choice-pick-bg` | non-text (`3.0`) | `#2c2244` · `#352b4a` · `#4c3e48` | **`1.06`** · **`1.12`** · **`1.47`** *(CVD `1.04~1.49`)* | 카드 면 경계 미달 |
| `board-border` · `stat-pill-border` · `hand-box-border` · `choice-idle-border` | non-text (`3.0`) | `#514567`·`#504467` / `#2e2342`·`#2d2243` | **`1.67 / 1.66 / 1.67 / 1.67`** | 4개 `border-border` 전원 미달 |
| `overlay-win-border` · `overlay-lose-border` vs `backdrop` | non-text (`3.0`) | `#506963` · `#7d5260` / `#261e48` | **`2.59 / 2.63 / 2.56 / 2.56`** · **`2.39 / 2.20 / 2.52 / 2.37`** | `border-current/40` 미달 |
| `choice-label-disabled-suspense` · `choice-label-disabled-picked` | text (`4.5`) | `#817499`/`#352b4a` · `#8d7d98`/`#4c3e48` | **`3.06 / 3.05 / 3.07 / 3.06`** · **`2.65 / 2.68 / 2.63 / 2.66`** | 서스펜스 `opacity-50` 12px 라벨 AA 미달 |

    - **Machado CVD 의미 색상 충돌 (`ΔE76 < 15`)**: **`win-green (#8fd98a)` vs `lose-red (#ffa184)`** Normal `70.4` · Tritan `70.7` · Protan `17.8` (경계) → **Deutan `ΔE76 = 4.3`** (`You X — Y Computer` 매치 스코어·승패 배너·승패 오버레이가 적록색약에서 구분 불가, 비색각 기호 이중 부호화 부재).
    - **통과 항목 (25/38)**: 활성 텍스트(스탯 라벨 `8.39:1`·값 `10.71:1`, 활성 토글/버튼 `12.80:1`, 비활성 토글 `8.39:1`, 매치 점수 `7.50~8.75:1`, `YOU`/`COMPUTER`/`VS` `8.45:1`, 승/패/무 배너 `8.75/7.50/13.41:1`, 연승 `10.79:1`, 활성 선택 라벨 `7.52/5.77:1`, 힌트 `8.99:1`, 오버레이 제목 `8.77/7.52:1`·점수 `8.48:1`·목표 `10.82:1`·Next `10.06:1`) 및 선택 테두리(`10.79:1`)·활성 토글 배경(`10.71:1`)·Next 테두리(`3.60:1`).

- **코드 핵심 줄 번호 (`git show e799903d:<path>`, Before 커밋 `e799903d` 기준) 및 카피·자동 게이트 대조**:
  - 저장·병합·계측·메타·리더보드: `src/components/GameRenderer.tsx:123, 189`, `src/components/games/GameRps.tsx:38-51, 103, 111` (`best:rock-paper-scissors` 저장; `:111` `recordResult` `outcome: 'draw'` 누락), `src/lib/auth/mergeRules.ts:13, 52` (`fieldsMax`), `src/lib/leaderboard.ts:92-94, 99-110` (`hasLeaderboard === false`, `WINS_JSON_GAMES`), `src/lib/games/gameMeta.ts:84, 196-198` (`isEndless === false`), `src/lib/gameStats.ts:72-84`, `src/lib/gameStats.consistency.test.ts:28-37`.
  - 엔진·UI 결함 지점: `src/lib/games/rps/engine.ts:8, 11-15, 37-48, 50-72` (`MOVES`·`BEATS`·`judge`·`computerMove`·`newGame`·`play`); `src/components/games/GameRps.tsx:16-28` (`SUSPENSE_MS=750`, OS 이모지 `EMOJI`), `:53-57` (`RESULT_TEXT`), `:67-68` (`useGameSound`, `useReducedMotion`), `:90-141` (`matchOver`·`resolve`·`pick` — `visibilitychange`/`blur` 부재), `:144-167` (`newMatch`·`changeTarget` — UX #8 무확인, `changeTarget`의 `state.streak` 미초기화), `:170-194` (`shakeTick` 130ms 가짜 패 순환), `:202-227` (`stats` 단수 `Draw`·`targetToggle` `overflow-hidden`·`focus-visible:ring-*` 부재·1줄 `28px` 높이), `:231-244` (`hint`·`resultColor`·`choicesDisabled`), `:247-256` (`GameShell` `compactHeader` 미사용·`headerExtra` 과밀), `:264-273` (`rps-match` 조건부 마운트 `+36px`), `:276-298` (`Hand` 아레나), `:301-315` (`rps-result` `:311-312` 상대 패만 병기 `"You win! — Rock"`), `:318-325` (`rps-streak` 조건부 마운트 `+36px`·서스펜스 잔류), `:328-351` (`rps-choice` `disabled:opacity-50`·`keydown` 0건), `:353-362` (`GameOverlay tone="neon"`·`400ms` 쉴드 부재·배면 미차폐), `:368-417` (`Hand`·`RPS_KEYFRAMES`); `src/components/game-shell/GameShell.tsx:95-107, 137-207`, `src/components/game-shell/GameOverlay.tsx:31-44, 96-116, 157`, `src/components/game-shell/GameButton.tsx:10, 20-31`, `src/lib/sound/useGameSound.ts:117-142, 176-184`, `src/lib/games/gardenRollout.ts:59, 212-256`, `src/lib/games/loadingBox.ts:44`, `src/lib/games/registry.ts:690-717`, `src/lib/games/gameIntros.ts:53-54`, `src/lib/games/objectives.ts:21`, `src/lib/games/collections.ts:158`.
  - **카피 ↔ 코드 대조 (`consistency.mjs --strict` 모순 0)**: `registry.ts:690-717`·`gameIntros.ts:53-54`·`objectives.ts:21`의 공정 1/3 확률·Endless/First-to-3/First-to-5·2연승 배지·누적 저장 규칙은 엔진과 일치하나, UI 내부에서 `Wins`/`Losses`/`Draw`(단수) 불일치 및 `"You win! — Rock"`(상대 패 병기) 오독 문구가 존재한다.
  - **자동 게이트 현황 (`e799903d`)**: `vitest` 5파일 **146/146 통과**(`rps/engine.test.ts` 15, `gardenRollout.test.ts` 5, `gameStats.consistency.test.ts` 110, `mergeRules.test.ts` 8, `loadingBox.test.ts` 8 — 단 `GameRps.test.tsx` 부재), `pnpm build` 성공(`325/325`쪽, RPS 경고 0), `node scripts/check-routes.mjs` (118게임+54허브 OK), `pnpm check:consistency --strict` **`게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`**. `e2e/smoke.spec.ts:628-631`은 `rps-board` 가시성만 검사하므로 다행 HUD·`+72px` 보드 점프·`360` 폴드 절단·무승부 `'lose'` 비콘·WCAG/CVD 13/38 실패·Deutan `ΔE 4.3`·`400ms` 쉴드·UX #8·`changeTarget` 연승 잔존·`visibilitychange`·키보드 0%를 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`rps-blind-1-1222`, `rps-blind-2-1222`, `rps-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들, PNG `IHDR`/`IDAT`/`IEND` 클린 청크·`mtime 2026-12-22T00:00:00Z` 통일, 12/12 SHA-256 일치)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 블라인드 8축 원점수 *(첫인상·조작·피드백·모바일UX·가독성·깊이재미·마무리·브랜드)* | 8축 합계(/24) |
|---|---:|---|---|---:|
| `rps-blind-1-1222` | **3.2** | 출시 불가 | `[1, 1, 1, 0, 1, 0, 1, 0]` *(모바일UX·재미·브랜드 `0/3`)* | 5 |
| `rps-blind-2-1222` | **3.8** | 출시 불가 | `[1, 1, 1, 0, 1, 1, 1, 0]` *(모바일UX·브랜드 `0/3`)* | 6 |
| `rps-blind-3-1222` | **4.0** | 출시 불가 | `[2, 1, 1, 1, 1, 1, 1, 1]` *(첫인상 `2/3`)* | 9 |
| **집계** | **평균 `3.67` · 중앙값 `3.80` · 편차 `0.8 ≤ 2.0` (3/3 만장일치 출시 불가)** | **출시 불가** | **블라인드 8축 중앙값 `[1, 1, 1, 0, 1, 1, 1, 0]`** | **항목별 중앙값 합계 `6 / 24`** *(개인 합계 `5 / 6 / 9`, 합계 중앙값 동일 `6 / 24`)* |

- **3인 개별 핵심 지적 요약**:
  - **`rps-blind-1-1222` (`3.2 / 10.0`, `[1,1,1,0,1,0,1,0]` = `5/24`)**: `"You win! — Rock/Scissors"` 반직관적 승패 카피(`03/05/11.png`), 소형 모바일 하단 잘림+스티키 헤더 HUD 침범+다단 HUD·버튼 점프(모바일UX `0/3`), 롤링 중 가짜 패·이전 연승 노출+누적 전적 vs 매치 점수 충돌(`02/07/10/12.png`), 종료 오버레이 CSS 오정렬·유령 텍스트 투과·중복 CTA(`08/12.png`), 재미/브랜드 `0/3`.
  - **`rps-blind-2-1222` (`3.8 / 10.0`, `[1,1,1,0,1,1,1,0]` = `6/24`)**: 모바일 하단 클리핑+고정 헤더 HUD 충돌(`02/03.png`, 모바일UX `0/3`), `"You win! — Scissors/Rock"` 오독 유발 카피(`03/05/11.png`), 모드 간 누적 전적 vs 매치 점수 충돌(`07/12.png`), 결과/연승 출현 시 선택 버튼 Y좌표 점프(CLS), OS 이모지 비대칭·이중 보더 오버레이·다크 퍼플 브랜드 붕괴(`0/3`).
  - **`rps-blind-3-1222` (`4.0 / 10.0`, `[2,1,1,1,1,1,1,1]` = `9/24`)**: 따뜻한 캐주얼 포털 위 이질적 다크 OS 이모지 위젯, 뷰포트 클리핑·헤더 겹침·역직관적 승패 문구·이중 점수판 혼선, 기본 모드 목표감 부재(`Endless`), 게임오버 오버레이 마감 결함.
- **3인 공통 치명 결함 TOP 5**:
  1. **[치명] 모바일 원스크린·HUD 붕괴 (`모바일 390` 중앙값 `0/3`)**: `360`/`390` 3행 `138px` 다단 HUD(`Draw 0` 고아, `First to 3/5`·`New match` 2줄 깨짐), 매치 바·연승 배지 등장 시 보드 `+72px` 급변(선택 버튼 Y좌표 점프), `360×740` 하단 힌트·보드 폴드 절단(`02.png`), `03.png` 스크롤 시 고정 헤더 HUD 침범·절단.
  2. **[치명] 브랜드·세계관 붕괴 (`세계관` 중앙값 `0/3`)**: 따뜻한 크림 정원 포털 위 다크 남보라 슬랩(`14.06~15.06:1`), OS 3D 기본 이모지(`✊✋✌️❔🔥🔊`) 비대칭 의존, `GameOverlay tone="neon"` 이중 테두리·콘페티 이탈·유령 텍스트 투과·중복 `New match`/`Play again` CTA(`08/12.png`).
  3. **[치명] 반직관적 승패 카피 & 이중 점수판·서스펜스 혼선**: `"You win! — Rock"`처럼 상대 패 이름만 붙여 오독을 유발(`03/05/11.png`), 누적 전적(`Wins 5/Losses 4`)과 매치 점수(`1 — 3`) 충돌(`07/12.png`), 서스펜스 중 가짜 패 순환과 이전 연승 잔류(`02/10.png`).
  4. **[치명] WCAG/CVD 대비 미달 & 시맨틱 색상 충돌**: 비텍스트 경계 11건(`1.00~2.59:1`)·서스펜스 `opacity-50` 라벨 2건(`2.65~3.06:1`) 실패, Deutan 녹/적(`#8fd98a` vs `#ffa184`) **`ΔE76 = 4.3`** 충돌 및 비색각 기호 이중 부호화 부재.
  5. **[치명] 조작·안전장치·계측 계약 결함**: 무승부 7/7건 `'lose'` 비콘 오전송(`GameRps.tsx:111`), 키보드 단축키 `0%`·토글 `:focus-visible` 미설계, `400ms` 쉴드 부재(`309ms` 관통), UX #8 무확인 리셋 + `changeTarget` `streak` 미초기화 버그, `blur`/`visibilitychange` 미정지, `reduced-motion` `<Confetti>` 잔존, `Endless` 기본값의 목표감·라운드 기록 부재.

---

## 4. 장부 8항목 기준 채점 — 항목별 중앙값 합계 `6 / 24` *(개인 합계 `5 / 6 / 9`, 합계 중앙값 동일 `6 / 24`)*

> ※ 블라인드 8축 중앙값 `[1, 1, 1, 0, 1, 1, 1, 0]`(`첫인상 1, 조작 1, 피드백 1, 모바일UX 0, 가독성 1, 깊이·재미 1, 마무리 1, 브랜드 0`, 합계 `6/24`)을 장부 8개 열(`첫 10초 | 조작감 | 손맛(피드백·사운드) | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관`)에 1:1 의미 대응시켜 **`[1, 1, 1, 1, 1, 1, 0, 0]` = `6 / 24`**로 기록한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`e799903d`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `596~615ms`·가위바위보 의도는 파악되나, 진입 즉시 `360`/`390` `138px` 3행 HUD(`Draw 0` 고아, `First to 3/5`·`New match` 2줄) 및 `1440` `400×76` 2행·`CLS 0.002612`·`Endless` 기본 목표감 부재가 노출됨 (블라인드 `1·1·2`, 중앙값 `1`). |
| 2. 조작감 | **1** | 터치/클릭 3버튼 선택은 작동하나 키보드 단축키 `0%`(`keydown` 0건)·모드 토글 `:focus-visible` 부재(`overflow-hidden` 클립, 데스크톱 `28px` 높이), `400ms` 쉴드 부재(`earlyClickMs 309ms` 관통), UX #8 1클릭 무확인 리셋 + `changeTarget` `streak` 잔존 버그, `blur`/`visibilitychange` 미정지, 종료 시 배면 3버튼 `inert` 미처리(`ux-audit matchOver small=3`) (블라인드 3/3 전원 `1`). |
| 3. 손맛(피드백·사운드) | **1** | WebAudio 5종(`move`/`flip`/`win`/`lose`/`match`)과 750ms 흔들림·팝 연출은 있으나 서스펜스 중 가짜 패 순환·이전 연승 잔류(`02/10.png`), 승/패 손 카드 시각 차별화·라운드 타격 연출 부재, `reduced-motion` 시 `<Confetti>` 캔버스 1개 잔존 (블라인드 3/3 전원 `1`). |
| 4. 읽기 쉬움 | **1** | 활성 텍스트는 통과하나 **WCAG/Machado CVD `13/38` FAIL**(비텍스트 11건 `1.00~2.59:1`, 서스펜스 `opacity-50` 라벨 2건 `2.65~3.06:1`), Deutan 녹/적 **`ΔE 4.3`** 충돌, `"You win! — Rock"` 반직관 승패 카피(`03/05/11.png`), `Wins`/`Losses`/`Draw`(단수) 불일치, 누적 전적 vs 매치 점수 혼선(`07/12.png`), `"Computer won the / match"` 고아 줄바꿈(`12.png`) (블라인드 3/3 전원 `1`). |
| 5. 난이도 곡선 | **1** | 공정 1/3 RNG + `Endless`/`First to 3`/`First to 5` 토글은 존재하나 기본값이 목표 없는 `Endless`이며 매치 라운드 피프(진행 트랙)·라운드 히스토리·매치 긴장감(매치 포인트 연출)이 전무 (블라인드 `0·1·1`, 중앙값 `1`). |
| 6. 다시 하고 싶음 | **1** | 자연 3판 오류 `0/0`·`best:rock-paper-scissors` 리로드 보존은 동작하나 **무승부 7/7건 `/api/hit` `'lose'` 오집계(`GameRps.tsx:111`)**, 매치 종료 모달이 `3 — 1` 한 줄뿐이며 라운드 복기/`View board`·연승 최고 기록·결과 공유·다음 도전 동기가 전무 (블라인드 3/3 전원 `1`). |
| 7. 모바일 390 | **0** | `360`/`390` `138px` 3행 기형 HUD + 2줄 `New match`/`First to 3/5`, 모드·연승 전환 시 보드 **`+72px` 세로 급변**(선택 버튼 Y좌표 점프), `360×740` 하단 힌트 `28.5~64.5px`·보드 `12.5px` 절단(`02.png`), `360×780` 연승 시 힌트 `24.5px` 절단, `03.png` 스티키 헤더 HUD 침범·절단 (블라인드 `0·0·1`, 중앙값 `0`). |
| 8. 세계관 | **0** | 바깥 R7b 크림 정원 틀만 적용되고 **`GARDEN_PAPER_BOARD` 미편입**: 다크 남보라 슬랩(`14.06~15.06:1`), 비대칭 OS 3D 이모지(`✊✋✌️❔🔥🔊`), `GameOverlay tone="neon"` 이중 테두리·콘페티 이탈·유령 텍스트 투과로 정원 세계관과 완전 단절 (블라인드 `0·0·1`, 중앙값 `0`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, `6 → 18 / 24`, 저장 키·공용 셸 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:rock-paper-scissors` `{ wins, losses, draws }` JSON `'fieldsMax'`, `mergeRules.ts:52`, `WINS_JSON_GAMES` `leaderboard.ts:109`, `stats:rock-paper-scissors`), `src/lib/games/rps/engine.ts` 기존 export 계약(`Move`, `Outcome`, `Rng`, `MOVES`, `Round`, `Tallies`, `GameState`, `judge`, `computerMove`, `newGame`, `play` 및 `engine.test.ts` 15건 호환), `RULES.md`, `package.json`, `e2e/` 기존 테스트에는 파괴적 변경이 없다. 새 `localStorage` 키는 **0개**다.

1. **[Ha] 정원 종이 테이블탑 듀얼(`GARDEN_PAPER_BOARD` + `rps/garden.ts`) · 커스텀 보태니컬 손그림 SVG(바위·보·가위·미공개 카드) · 1행 `44px` 고정 HUD(`compactHeader` + `newGameVariant="ghost"`) · 고정 높이 보드(`+72px` 점프 `0px` · `360`/`390`/`1440` 폴드 클립 `0px` · `CLS 0`) · WCAG 2.1 + Machado CVD `0`실패**
   - **코드 근거**: `gardenRollout.ts:59, 212-256` (다크 슬랩 `14.06~15.06:1`), `GameRps.tsx:18-28, 202-273, 301-362`, `loadingBox.ts:44` (OS 3D 이모지, `360`/`390` `138px` 3행 HUD, `1440` `CLS 0.002612`·`28px` 토글·3자리 `+42px` 점프, 보드 `+72px` 점프·`360×740` 힌트 `64.5px`/보드 `12.5px` 절단, WCAG/CVD 13/38 실패·Deutan 녹/적 `ΔE 4.3`, `GameOverlay tone="neon"` 이중 테두리·유령 텍스트 투과·중복 CTA).
   - **수정 내용**: ① `rock-paper-scissors`를 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 편입하고 `src/lib/games/rps/garden.ts`에 보태니컬 테이블탑 듀얼 아레나·커스텀 SVG 바위/보/가위 손 일러스트·승/패/무 비색각 배지(`✓`/`×`/`=`)·`GameOverlay tone="cozy" compact keepSeat quietNext`로 **WCAG 2.1 + Machado CVD `0`실패** 및 Deutan `ΔE ≥ 25` 달성, ② `GameShell compactHeader readableLabels newGameVariant="ghost"` + 단수 `Draw`→`Draws` 통일 + 보드 내 고정 슬롯(모드 세그먼트·매치 피프 바·결과/연승 고정 높이 슬롯)으로 **4뷰포트 1행 `44px` HUD·보드 높이 점프 `0px`·`CLS 0`·`foldClipPx === 0px`** 달성(`loadingBox.ts:44` 재정합).
   - **사전 가설 Ha**: `세계관` **+3** (`0 → 3`) · `모바일 390` **+2** (`0 → 2`) · `읽기 쉬움` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`).

2. **[Hb] 직관적 승패 카피(`Rock beats Scissors` 등 양측 패 명시) · 정직한 서스펜스 연출(미공개 伏 카드 3박 카운트다운, 가짜 패 순환·이전 연승 잔류 제거) · 키보드 단축키(`1`/`2`/`3`, `R`/`P`/`S`, `Space`/`Enter`) + 수정자/`repeat` 가드 + 전 컨트롤 고대비 `:focus-visible` · `400ms` 오버레이 쉴드 · UX #8 확인 모달 + `changeTarget` 연승 정합 · `blur`/`visibilitychange` 타이머 안전 처리 · `reduced-motion` `0`-잔상 · `ux-audit` 전 상태 `small=0`**
   - **코드 근거**: `GameRps.tsx:16, 121-194, 208-227, 311-362` (`"You win! — Rock"` 반직관 카피, 130ms 가짜 패 순환, 서스펜스 `opacity-50` 라벨 `2.65~3.06:1`, `keydown` 0건, 토글 `focus-visible:ring-*` 부재·1440 `28px`, `earlyClickMs 309ms` 쉴드 관통, UX #8 무확인 + `changeTarget` `streak` 잔존, `blur`/`visibilitychange` 0건, `matchOver` 배면 `small: 3`, `reduced-motion` `<Confetti>` 잔존).
   - **수정 내용**: ① 결과 배너를 `"You win! Paper beats Rock"` / `"You lose — Rock beats Scissors"` / `"Draw — Both played Paper"` 등 양측 관계를 즉시 읽는 카피로 개편하고, 서스펜스 중에는 가짜 패 대신 미공개 카드 흔들림과 승자 카드 하이라이트를 제공하며 비활성 버튼 라벨 대비 `≥ 4.5:1` 유지, ② 전역 `keydown`(`1`/`2`/`3`, `R`/`P`/`S`, `Esc`, `Ctrl`/`Meta`/`Alt`/`isComposing`/`e.repeat`/포커스 가드) 및 전 컨트롤 `min-h-11` + 고대비 `:focus-visible` 링 + 오버레이 활성 시 배면 `inert`/`aria-hidden`(`ux-audit` 전 상태 `small: []`), ③ **`400ms` 오버레이 쉴드**, 진행 중 `New match`/모드 전환 **UX #8 확인 모달** + `changeTarget` 시 `streak`/`last` 정합 초기화, `visibilitychange`/`blur` 서스펜스 안전 취소/일시정지, `reduced-motion` `0`-잔상 + `warm()` 사운드 프리워밍 적용.
   - **사전 가설 Hb**: `조작감` **+2** (`1 → 3`) · `손맛(피드백·사운드)` **+1** (`1 → 2`).

3. **[Hc] 무승부 `recordResult(..., { won: false, outcome: 'draw' })` 계약 복구 · 누적 전적 vs 매치 스코어 시각 분리 · 라운드 피프/히스토리 트랙 · 매치 포인트 연출 · 완료 모달 매치 요약(`View board`·결과 공유·다음 매치 코칭)**
   - **코드 근거**: `GameRps.tsx:111, 196-206, 264-273, 353-362`, `gameStats.ts:72-84` (무승부 7/7건 `'lose'` 비콘 오전송, 누적 전적과 매치 점수 충돌, 라운드 히스토리·매치 포인트·복기·공유 부재).
   - **수정 내용**: ① `recordResult('rock-paper-scissors', outcome === 'draw' ? { won: false, outcome: 'draw' } : { won: outcome === 'win' })`로 무승부 `'draw'` 비콘 계약을 복구, ② 매치 모드(`First to 3` / `First to 5`)에서는 시각적 **승점 피프 트랙 + 매치 포인트 강조 + 최근 라운드 히스토리 칩**을 제공하고 상단 누적 전적(`All-time W/L/D`)과 시각적으로 명확히 분리(기존 `best:rock-paper-scissors` 저장 형식·공정 1/3 RNG 불변), ③ 매치 종료 모달에 매치 스코어·최고 연승·라운드 요약·`View board` 복기·텍스트 결과 공유를 제공(새 `localStorage` 키 0).
   - **사전 가설 Hc**: `난이도 곡선` **+1** (`1 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+12** (장부 **`6 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[2, 3, 2, 2, 2, 2, 2, 3]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`3.67 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.2 / 10`**, 개선폭 **`Δ ≥ +3.5`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `rock-paper-scissors` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·기존 엔진 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:rock-paper-scissors` `{ wins, losses, draws }` JSON `'fieldsMax'`, `mergeRules.ts:52`, `WINS_JSON_GAMES` `leaderboard.ts:109`, `stats:rock-paper-scissors`), `src/lib/games/rps/engine.ts` 기존 export 시그니처 및 `engine.test.ts` 15건 호환, `RULES.md`, `package.json`, `e2e/` 기존 테스트 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트·팔레트 테스트 신설 선행 (`src/components/games/GameRps.test.tsx`, `src/lib/games/rps/garden.test.ts`)**:
   - 부재한 `GameRps.test.tsx`와 `rps/garden.test.ts`를 선행 작성해 `recordResult` 무승부 `outcome: 'draw'` 계약, 직관적 양측 승패 카피, 키보드 `1`/`2`/`3`·`R`/`P`/`S` 및 수정자/`e.repeat` 가드, `400ms` 쉴드, UX #8 확인 모달 + `changeTarget` 연승 초기화, `visibilitychange`/`blur` 안전 처리, `reduced-motion` `0`-잔상, 오버레이 배면 `inert`, WCAG/CVD `0`실패가 main(`e799903d`) 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/check-routes.mjs && pnpm check:consistency --strict` 모순 0건, `rps/engine.test.ts`·`GameRps.test.tsx`·`garden.test.ts`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts`·`loadingBox.test.ts` 통과 확인, UI·카피·테이블탑 연출·조작이 바뀐 `/rock-paper-scissors` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[b] rock-paper-scissors` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `rps/garden.ts` 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`·Machado CVD 전 유형 **0실패**·승/패 색각 `ΔE ≥ 25` + `360×740`·`360×780`·`390×844`·`1440×900` 4뷰포트 1행 `44px` 고정 HUD(`CLS 0`, `foldClipPx === 0px`, 보드 높이 점프 `0px`, `boardStretchPx === 0px`, `overlayPanelOverflowPx === 0px`, 3자리 전적 `hudJump === 0px`) + `node scripts/ux-audit.mjs` 전 상태 `small: []`·`zoomInputs: []`·`noFeedback: []` + `reduced-motion` `0`-잔상 + 자연 3판 완주 오류 `0/0` + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.2 / 10`** (`Δ ≥ +3.5`) · 장부 **`6/24 → ≥18/24`** 목표 검증.
