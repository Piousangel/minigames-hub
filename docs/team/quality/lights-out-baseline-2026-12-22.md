# Lights Out (`lights-out`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`756d56304c7e010a7ab142ae77bf139f6009c524`** (`756d563`, 측정 시점 `origin/main` head)
> 캡처 경로: `docs/team/quality/captures/lights-out/lights-out-756d563-before-{360,390,1440}-*.png` (12장) · 계측 로그 `docs/team/quality/captures/lights-out/lights-out-756d563-before-log.json` (전부 `?ref=qa`, `/api/**`·`/s/**` 차단)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-21.md` ~ `2026-12-23.md`)**: `lights-out`은 `12-21` **31위(`1명/1건`)**, `12-22` **31위(`1명/1건`)**, `12-23` **30위(`1명/1건`)**를 기록했으며(`12-20`도 31위 `1명/1건`), 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 3일 지표(`2026-12-21` ~ `2026-12-23`) 모두 상위 10 표 미등재(14일 누적 `1명/1건`).
- **기준값 판정**: `view 1`, `n = 1 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측 확인 (정상)**: `src/components/games/GameLightsOut.tsx:13, 62-71`에서 모든 불이 꺼졌을 때(`next.solved`) `recordResult(storageKey.replace(/^best:/, ''), { won: true, bucket: next.moves })`(`:71`)를 호출해 `stats:lights-out` (`{"plays":1,"wins":1,"dist":{"6":1}}`) 및 `/api/hit` `'win'` 비콘을 정상 송신한다(`src/lib/games/gameMeta.ts:86` 비-endless 규약 적합, `src/lib/gameStats.ts:72-84`). 자연 플레이 3판 전 판에서 `'win'` 비콘 및 `stats:lights-out`·`best:lights-out` 저장이 실측 확인됨.

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성 프로브 요약 (`756d563`, 프로덕션 `out/`)

- **자연 플레이 3판** (`Math.random`·`Date.now`·정상 모션 그대로, `/lights-out?ref=qa`, `/api/**`·`/s/**` 차단):

| 판 ID | 뷰포트·입력 | 첫 준비(ms) | 실측 시나리오 | `best:lights-out` / `stats:lights-out` | `/api/hit` 이벤트 | 비-API 콘솔/페이지 오류 | 특수 검증 |
|---|---|---:|---|---|---|---|---|
| `nat-390-g1-touch-solve-reload-minbest` | `390×844` 터치 | 388 | 초기 `Moves 0 · Best 0 · Lit 14` → GF(2) 최소해 6수 완주 → 새로고침 복원 → 2판째 8수(더 나쁜 기록) 완주 | `"6"` (리로드 후 `"6"` 복원 · 8수 완주 후 `"6"` 보존) / `{"plays":2,"wins":2,"dist":{"6":1,"8":1}}` | `pageview, view, next_seen, win, next_show, dwell×2, pageview, view, next_seen, win, next_show` | 0 / 0 *(차단 16건 제외)* | 초기 미플레이 상태에서 `Best 0` 노출, 보드 팽창 `0px` (`358→358`), 승리 모달 `Lights out!` + `best:lights-out` (`minPositive`) 영구 저장·열화 기록 미덮어쓰기 정상 |
| `nat-390-g2-touch-ux8-mute-mobilecopy-solve` | `390×844` 터치 | 363 | 모바일 카피 감사 · 3수 진행 후 헤더 `New Game` 1탭 · Mute 토글 · 2수 완주 및 새로고침 복원 | `"2"` (리로드 후 `"2"` 복원) | `pageview, view, next_seen, win, next_show, dwell×2, pageview, view, next_seen` | 0 / 0 *(차단 14건)* | **UX #8 실패**(3수 진행 중 헤더 `New Game` 1탭이 확인 없이 `Moves 3→0`·새 판으로 즉시 초기화), **모바일 `Clicking` 문구 잔존**(`"Turn every light off. Clicking a cell flips it and its 4 neighbours."` + GOAL `"Turn every light off. · 👆"` 중복), Mute `"1"→"0"` 정상 |
| `nat-1440-g3-desktop-keyboard-aria-audio-solve` | `1440×900` 마우스+키보드 | 376 | ARIA 구조 · `Tab`/방향키/수정자/`isComposing`/`Enter` 홀드 반복 · 완주 뒤 배경 탭 · SPA 언마운트 `AudioContext` · 리로드 복원 | `"10"` (리로드 후 `"10"` 복원) | `pageview, view, next_seen, win, next_show, dwell×2, pageview, view, next_seen, dwell×2, pageview` | 0 / 0 *(차단 19건)* | **키보드 격자 이동 부재**(`arrowKeyNavWorks: false`, `hasGlobalKeydownShortcuts: false`), `focus-visible` 시안 링 정상(`#8fd3ff` on `#241c4a`), 수정자(`Ctrl+R`/`Alt+ArrowRight`/`Ctrl+Z`)·`isComposing`·`Enter` 홀드 반복(`+1`수) 가로채기 없음; **ARIA `role="grid"`/`role="row"`/`aria-live` 부재**, **승리 모달 뒤 25셀 `disabled: 0`·`tabbable: 25` 방치**; SPA 언마운트 시 `AudioContext` `1/1 close` (`leaked: 0`) |

- **`prefers-reduced-motion: reduce` 프로브 (`390×844` 터치)**: `boardAnimName: "none"`, 셀 클릭 시 `inlineAnimation: ""` · `computedAnimName: "none"` (`transitionDuration: "0.2s"` 유지), 완주 시 `canvasCount: 1, confettiDrawnPixels: 0, stuckAnimFloatCount: 0` (모션 억제 및 고착 0 정상).

- **결정적 장면 캡처 12장** (`-det`, 각 장면 독립 브라우저 컨텍스트, 고정 `mulberry32(20261222)` · `Date=2026-12-22T12:00:00Z`, `scrollY = 0`, 시작 보드 최소해 `4수`):

| 블라인드 | 파일 접미사 | 폭 (PNG 해상도) | 보드 카드(`y` · 폴드 초과) | 헤더 · 보드 · 셀 · 모달 | 장면 설명 |
|---|---|---|---|---|---|
| `01.png` | `360-1first` | `360×780` (`720×1560`) | `360×468` (`186.5..654.5`, `0px`) | 헤더 `328×44` (1행) · 보드 `328×328` (셀 `56×56`) · `CLS 0` | 소형 모바일 첫 화면 (`Moves 0 · Best 0 · Lit 12`, 크림 정원 속 남보라 네온 판 `14.06:1`, 무테두리 보드/오프 셀, 모바일 `Clicking` 오표기) |
| `02.png` | `360-2play-det` | `360×780` (`720×1560`) | `360×468` (`0px`) | 헤더 `328×44` (1행) · 보드 `328×328` (셀 `56×56`) | 소형 모바일 1수 진행 (`Moves 1 · Best 0 · Lit 13`, Undo·현재판 Reset·Hint·`Lit` 카운터·십자 프리뷰 전무) |
| `03.png` | `390-1first` | `390×844` (`780×1688`) | `390×498` (`186.5..684.5`, `0px`) | 헤더 `358×44` (1행) · 보드 `358×358` (셀 `62×62`) · `CLS 0` | 모바일 390 첫 화면 (`Moves 0 · Best 0 · Lit 12`, OS 3D `🔊`, GOAL `· 👆` 및 하단 힌트 문구 이중 반복) |
| `04.png` | `390-2midplay-det` | `390×844` (`780×1688`) | `390×498` (`0px`) | 헤더 `358×44` (1행) · 보드 `358×358` (셀 `62×62`) | 모바일 390 중반 (`Moves 2 · Best 0 · Lit 8`, ON/OFF 동일 평면 원형 점 타일·저대비 오프 셀 `1.19:1`) |
| `05.png` | `390-3nearwin-det` | `390×844` (`780×1688`) | `390×498` (`0px`) | 헤더 `358×44` (1행) · 보드 `358×358` (셀 `62×62`) | 모바일 390 승리 1수 직전 (`Moves 3 · Best 0 · Lit 3`, 우하단 3불만 남았으나 진행·임박 피드백 0) |
| `06.png` | `390-4reset-ux8-det` | `390×844` (`780×1688`) | `390×498` (`0px`) | 헤더 `358×44` (1행) · 보드 `358×358` (셀 `62×62`) | 모바일 390 진행 중 헤더 `New Game` 1탭 직후 (`Moves 0 · Best 0 · Lit 16`, UX #8 확인 없이 즉시 초기화·복구 불가) |
| `07.png` | `390-5solved-det` | `390×844` (`780×1688`) | `390×498` (`0px`) | 보드 `358×358` (팽창 `0px`) · 카드 `358×290` · `Play again` `100.8×36` | 모바일 390 `Lights out!` 승리 모달 (`Solved in 4 moves`, `Best 4`, 네온 이중 테두리·`36px` CTA·`more?` 고아 줄바꿈·무테두리 보드 위 콘페티 산란·Par/New Best 보상 부재) |
| `08.png` | `390-6best-nextgame-det` | `390×844` (`780×1688`) | `390×498` (`0px`) | 헤더 `358×44` (1행) · 보드 `358×358` (셀 `62×62`) | 모바일 390 `Play again` 후 다음 판 + 음소거(`🔇`) (`Moves 0 · Best 4 · Lit 11`, 난이도·레벨 승급 없는 동일 8스크램블 반복) |
| `09.png` | `390-7reduced-det` | `390×844` (`780×1688`) | `390×498` (`0px`) | 보드 `358×358` (팽창 `0px`) · 카드 `358×290` · `Play again` `100.8×36` | 모바일 390 `prefers-reduced-motion: reduce` 승리 모달 (콘페티 `0px` 정상 억제, 동일 네온 카드·`36px` CTA) |
| `10.png` | `1440-1first` | `1440×900` (`1440×900`) | `768×540` (`201.4..741.4`, `0px`) | 헤더 `400×44` (1행) · 보드 `400×400` (셀 `70.4×70.4`) · `CLS 0.0007` | 데스크톱 첫 화면 (크림 정원 속 `768px` 남보라 박스 안 좁은 `400px` 보드·좌우 약 45% 공백, `Best 0`) |
| `11.png` | `1440-2play-focus-det` | `1440×900` (`1440×900`) | `768×540` (`0px`) | 헤더 `400×44` (1행) · 보드 `400×400` (셀 `70.4×70.4`) · `CLS 0.0004` | 데스크톱 중반 + 중앙 셀 `(2,2)` 키보드 `Tab` 포커스 링 (`#8fd3ff` 정상 표시, 단 방향키 이동·십자 프리뷰 불가) |
| `12.png` | `1440-3solved-det` | `1440×900` (`1440×900`) | `768×540` (`0px`) | 보드 `400×400` (팽창 `0px`) · 카드 `376.2×270` · `Play again` `100.8×36` | 데스크톱 `Lights out!` 승리 모달 (헤더 `New Game` vs 모달 `Play again` 충돌, `36px` CTA, 콘페티 산란·다음 단계 부재) |

- **핵심 코드 결함 원인 (`src/components/games/GameLightsOut.tsx` · `src/lib/games/lightsout/engine.ts`)**:
  1. **[치명] 난이도·레벨·`Par`(최소 해 수) 부재 + 미플레이 `Best 0` 오표기 (`GameLightsOut.tsx:21, 47-50, 87, 107`, `engine.ts:4, 74-88`)**: `engine.ts:4`의 `SCRAMBLE_PRESSES = 8` 단일 모드만 제공해 난이도 곡선이 **0/3**이다(5,000판 실측: 최소해 평균 `6.10`수·최빈 `6`수·8수 미만 `72.2%`, 결정론 시드는 `4`수). 미플레이 상태에서 `best`가 `0`으로 표시되어(`Best 0`) "최소 이동 수" 게임에서 달성 불가능한 0수 기록처럼 오인된다.
  2. **[치명] 퍼즐 핵심 조작 4종(`Undo`·현재 판 `Reset`·`Hint`·십자 `+` 프리뷰) 전면 결여 + UX #8 위반 (`GameLightsOut.tsx:39-43, 53-78, 109, 138-167`)**: 한 번 실수해도 되돌리기(`Undo`)나 현재 보드 처음부터 다시 풀기(`Reset`)가 없고, 호버/포커스 시 토글될 5칸 `+` 이웃 미리보기·GF(2) 1수 `Hint`·남은 켜진 불(`Lit`) 카운터가 전무하다. 진행 중 헤더 `New Game`(`:109`) 1탭이 확인 없이 즉시 새 판을 생성해(`UX #8` 실패) 풀이 중인 보드를 복구 불가하게 날려 버린다.
  3. **[치명] WCAG 2.1 비텍스트 대비 7~9건 실패 + 포털 세계관 단절(`14.06:1`) + 프로토타입 타일·데스크톱 45% 공백 (`GameLightsOut.tsx:104-170`, `gardenRollout.ts:60, 198-228`, `GameShell.tsx:57, 102-104, 149`)**: `lights-out`이 `GARDEN_PAPER_BOARD` 미편입이라 크림 정원(`#fffaf0`) 안에 남보라 네온 박스(`#2e2342`, `14.06:1`)가 이질적으로 놓이고, `GameShell` 기본 `max-w-100`(`400px`) 때문에 `1440px`에서 `768px` 박스 좌우 약 45%가 빈 여백으로 남는다. 보드(`bg-surface`, `1.00:1`)·스탯 칩(`1.00:1`, 테두리 `1.67:1`)·음소거 버튼(`1.00:1`, 테두리 `1.67:1`)·오프 셀(`bg-white/[0.06]`, `1.19:1`)·오프 점(`bg-white/20`, `1.86:1`)·승리 카드(`1.00:1`, 테두리 `2.57:1`)가 모두 `<3.0:1` FAIL이며, ON/OFF 셀 모두 동일한 `8×8px` 원형 점(`:160-165`)만 써 비색각 이중 단서가 약하고 헤더에 OS 3D 스피커(`🔊`/`🔇`)가 노출된다.
  4. **[치명] 키보드 격자 내비게이션·ARIA `role="grid"`/`row`·승리 모달 뒤 비활성화 부재 + 모바일 `Clicking` 오표기 (`GameLightsOut.tsx:80, 121-145, 172-180`)**: 전역 키보드 단축키·방향키 이동(`Arrow*`)이 전혀 없고(`arrowKeyNavWorks: false`), `lightsout-board`에 `role="grid"`/`role="row"`/`aria-live`가 없으며, `state.solved === true`일 때도 뒤쪽 25개 셀이 `disabled`/`tabIndex=-1` 처리되지 않아 25개 전부 탭 포커스 가능하다(`tabbableCellCountWhileSolved: 25`). 모바일에서도 `:80` 힌트가 `"Turn every light off. Clicking a cell flips it and its 4 neighbours."`로 고정 노출되어 상단 `GOAL` 문구와 중복된다.
  5. **[치명] 빈약한 클리어 페이오프 · `<44px` `Play again` (`100.8×36`) · 중복 CTA · 콘페티 산란 (`GameLightsOut.tsx:122, 172-180`)**: `GameOverlay`가 `tone="neon"`·`compact`/`keepSeat`/`quietNext` 미설정으로 렌더되어 `Play again` 버튼이 `100.8×36px`(`<44px`)이고, 헤더 형광 `New Game`과 모달 `Play again`이 시각 충돌하며, `lightsout-board`에 `overflow-hidden`·테두리가 없어 콘페티가 어두운 여백에 흩날리고, `Par` 달성/`New Best!` 배지나 다음 도전 유도가 없다.

- **레이아웃·터치·대비·UX 실측 (`756d563`)**:
  - **가로 넘침·CLS·폴드 클리핑·모달 팽창**: `360×780`·`390×844`·`1440×900` 전 상태 `overflowX = 0`, `hudRows = 1` (`44px`), `gardenBoardFoldClipPx = 0px`, `boardFoldClipPx = 0px`, `modalBoardStretchPx = 0px` (`328→328`, `358→358`, `400→400`), `CLS`: `360`/`390` `0`, `1440` `0.0004~0.0007`.
  - **터치 타깃 `< 44px` 및 `scripts/ux-audit.mjs` (`390×844` 터치)**:
    - 공식 `scripts/ux-audit.mjs` (초기 화면): `small: []` (`0건`), `zoomInputs: []`, `meta: "width=device-width, initial-scale=1"`, `overflowX: 0`, `noSelectCallout: 0`, `touchNone: []`, `noFeedback: []`.
    - 승리 모달 상태 실측: `Play again` 버튼 **`100.8×36px`** (`< 44px` FAIL, `GameLightsOut.tsx:177`).
  - **대비 실측 (WCAG 2.1, `390×844`, `[data-garden-board]` `#2e2342` 기준) — 텍스트 0건 + 비텍스트 7건(플레이)/9건(승리) 실패**:
    - 판 vs 바깥 크림 종이 `#fffaf0`: **`14.06:1`** (정원 세계관 단절).
    - **텍스트 실패 (0건)**: 전항 통과 (`moves-label`/`best-label`/`hint-text` `#cdbde8` on `#2e2342` `8.39:1`, `moves-value`/`best-value` `#ffd966` `10.71:1`, `header-new-game` `#1c1917` on `#ffd966` `12.8:1`; 승리 모달 `overlay-title` `#8fd98a` on `#2a214f` `8.72:1` [30px], `overlay-solved-summary` `8.43:1`, `overlay-solved-moves-accent`/`overlay-goal-hint` `10.76:1`, `overlay-play-again` `12.8:1`, `overlay-next-link` `10.06:1`).
    - **비텍스트 실패 (플레이 7건 / 승리 9건, `< 3.0:1`)**: ① `stat-pill-bg-vs-garden-board` `#2e2342`/`#2e2342` = **`1.00:1`**, ② `stat-pill-border-vs-garden-board` `#514567`/`#2e2342` = **`1.67:1`**, ③ `mute-btn-bg-vs-garden-board` `#2e2342`/`#2e2342` = **`1.00:1`**, ④ `mute-btn-border-vs-garden-board` `#514567`/`#2e2342` = **`1.67:1`**, ⑤ `lightsout-board-bg-vs-garden-board` `#2e2342`/`#2e2342` = **`1.00:1`**, ⑥ `cell-off-bg-vs-board-bg` `#3a304d`/`#2e2342` = **`1.19:1`**, ⑦ `cell-off-dot-vs-cell-off-bg` `#615971`/`#3a304d` = **`1.86:1`**, ⑧ *(승리)* `overlay-card-bg-vs-board` `#2a214f`/`#2e2342` = **`1.00:1`**, ⑨ *(승리)* `overlay-card-border-vs-board` `#546c5f`/`#2e2342` = **`2.57:1`** *(통과: `cell-on-bg-vs-board-bg` `10.71:1`, `cell-on-bg-vs-cell-off-bg` `8.99:1`, `cell-on-dot-vs-cell-on-bg` `5.54:1`)*.

- **5,000판 엔진 수치 측정 (`src/lib/measure/lightsout.ts` · `scripts/measure/lights-out.mts`)**:
  - `boards: 5000`, `scramblePresses: 8`, `meanLit: 11.9`, `solutionsPerBoard: 4`, `meanMinPresses: 6.10`, `maxMinPresses: 8`, `commonMinPresses: 6`, `underScramblePct: 72.2%`, `chaseAlonePct: 24.7%`.

- **코드 핵심 줄 번호 (`nl -ba`, `756d563` 기준) 및 카피 대조**:
  - 저장·병합·리더보드: `GameRenderer.tsx:120, 192-193` (`storageKey="best:lights-out"`), `GameLightsOut.tsx:45-51` (`:47` `localStorage.getItem`), `:62-71` (`:68` `localStorage.setItem`), `mergeRules.ts:44` (`'lights-out': 'minPositive'`), `leaderboard.ts` 미등재(`hasLeaderboard('lights-out') === false`).
  - 계측: `GameLightsOut.tsx:13, 71` (`recordResult(storageKey.replace(/^best:/, ''), { won: true, bucket: next.moves })`), `gameMeta.ts:86`, `gameStats.ts:72-84`.
  - 규칙·엔진·UI 결함 지점: `engine.ts:1-4` (`SIZE=5`, `SCRAMBLE_PRESSES=8`), `:16-52` (`emptyGrid`/`crossCells`/`toggle`/`isSolved`), `:58-66` (`press`), `:74-88` (`newGame`), `GameLightsOut.tsx:16` (`RIPPLE_STEP=45`), `:20-27` (상태·`reducedRef`), `:39-43` (`restart` UX #8 1탭 무확인 초기화), `:53-78` (`handlePress`), `:80` (`Clicking a cell` 모바일 오표기·목표 중복), `:82-98` (로딩 상태 `Best 0`), `:100-113` (`GameShell`, `compactHeader`/`newGameVariant` 미사용, `Best 0`), `:114-125` (`lo-ripple`·`lightsout-board` `bg-surface` 무테두리·`overflow-hidden`·`role="grid"` 누락), `:126-170` (`lightsout-cell` `bg-white/[0.06]` 오프 셀·동일 `h-2 w-2` 원형 점·`disabled` 미처리), `:172-180` (`GameOverlay` `tone="neon"`·`100.8×36` `Play again`), `GameShell.tsx:55-60, 95-107, 137-214`, `GameOverlay.tsx:31-73, 155-230`, `gardenRollout.ts:60, 198-228`, `loadingBox.ts:42`.
  - **카피 ↔ 코드 대조 (규칙 모순 0건)**: `registry.ts:750-775`, `gameIntros.ts:57-58`, `objectives.ts:23`, `collections.ts:194`, `src/lib/measure/lightsout.ts` 모두 `5×5` 격자·8회 스크램블·상하좌우 토글·항상 해 존재·24.7% 아래로 쫓기 측정치·최소 이동 수 저장과 일치한다.
- **자동 게이트 현황 (`756d563`)**:
  - `vitest`: `lightsout/engine.test.ts` (11), `gameStats.consistency.test.ts` (110), `metrics-unscored-rank.test.mjs` (18), `GameShell.test.tsx` (11), `strategyClaims.test.ts` (32), `trademarkNames.test.ts` (6), `gardenRollout.test.ts` (5), `mergeRules.test.ts` (8) → **201/201 통과** *(단 `GameLightsOut.test.tsx` 부재)*.
  - `node scripts/checks/consistency.mjs`: `게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`.
  - `e2e/smoke.spec.ts:638-642` (`lights-out`: 보드 표시·25칸만 검증), `e2e/garden-frame.spec.ts` `[b] lights-out`: 초기 글자 대비·광고 150px만 검사하므로 비텍스트 7~9건 실패·`Play again` `36px`·UX #8 1탭 초기화·키보드/ARIA 공백·모바일 `Clicking`·난이도/Par/Undo 부재는 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`lo-blind-1-1222`, `lo-blind-2-1222`, `lo-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들 `lo-blind-1222`, PNG `IHDR/IDAT/IEND`만 유지·`mtime 2026-12-22T00:00:00.000Z` 통일)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫 10초 | 조작감 | 손맛 | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `lo-blind-1-1222` | **3.8** | 출시 불가 | 1 | 1 | 1 | 1 | 0 | 1 | 2 | 1 | 8 |
| `lo-blind-2-1222` | **3.8** | 출시 불가 | 1 | 1 | 1 | 1 | 0 | 1 | 2 | 1 | 8 |
| `lo-blind-3-1222` | **3.8** | 출시 불가 | 2 | 1 | 1 | 1 | 0 | 1 | 2 | 1 | 9 |
| **집계** | **평균 3.80** · **편차 0.0 ≤ 2.0 (3/3 전원 출시 불가 · 완전 만장일치)** | **출시 불가** | **중앙값 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 만장일치 0** | **3/3 전원 1** | **3/3 전원 2** | **3/3 전원 1** | **중앙값 8** |

- **3인 공통 핵심 결함 TOP 5**:
  1. **[치명] 난이도·레벨·`Par`(최소 해 수) 구조 전무 + 미플레이 `Best 0` 기록 설계 붕괴**: 모든 판이 고정 8회 스크램블(실제 최소해 4~8수 편차) 단일 모드라 난이도 곡선이 **3/3 만장일치 `0/3`**이고, 첫 판부터 `Best 0`이 노출되어 최소 이동 수 기록이 무의미해짐(`01~06`/`10.png`, `GameLightsOut.tsx:21, 87, 107`, `engine.ts:4`).
  2. **[치명] 퍼즐 필수 조작 4종(`Undo`·현재 판 `Reset`·`Hint`·십자 `+` 프리뷰) 전면 결여 + UX #8 1탭 무확인 초기화**: 실수 되돌리기·같은 판 다시 풀기·힌트·클릭 전 5칸 영향 범위 미리보기가 모두 없고, 헤더 `New Game` 1탭이 진행 중인 판을 확인 없이 날려 버림(`02`/`04`/`05`/`06.png`, `GameLightsOut.tsx:39-43, 109`).
  3. **[치명] 포털 테마 단절(`14.06:1`) · 평면 원형 점 프로토타입 타일 · OS 3D 이모지(`🔊`/`🔇`) · 데스크톱 45% 빈 여백**: 크림 정원 포털 속에 남보라 네온 박스가 이질적으로 놓이고, ON/OFF 셀 모두 단순 `8px` 원형 점이며 오프 셀 대비(`1.19:1`)가 극도로 낮고, `1440px`에서 `768px` 박스 안 `400px` 보드 양옆이 거대한 암흑 공백으로 남음(`01~12.png`, `gardenRollout.ts:60, 198-228`).
  4. **[치명] 빈약한 클리어 페이오프 · CTA 충돌(`New Game` vs `Play again`) · `36px` 버튼 · 콘페티 산란 · `more?` 고아 줄바꿈**: 승리 모달이 `Solved in 4 moves` 1줄만 제시하고 Par/신기록 보상·다음 단계가 없으며, 헤더 형광 `New Game`과 모달 `Play again`(`100.8×36px`)이 충돌하고 무테두리 보드 위 콘페티가 여백에 흩날림(`07`/`09`/`12.png`, `GameLightsOut.tsx:122, 172-180`).
  5. **[치명] 카피·온보딩 결함(GOAL `· 👆` 깨짐 · 모바일 `Clicking` 잔존 · 문구 이중 반복)**: 터치 기기에서도 `"Clicking a cell"`이 고정 노출되고, 상단 `GOAL: Turn every light off. · 👆`와 하단 힌트 첫 문장이 그대로 중복됨(`01~08.png`, `GameLightsOut.tsx:80`, `objectives.ts:23`).
  - **[코드·실측 추가 확정 결함]**: WCAG 비텍스트 7건(플레이)/9건(승리) 실패(`1.00~2.57:1`), 방향키 격자 내비게이션·전역 단축키 부재, ARIA `role="grid"`/`role="row"`/`aria-live` 부재, 승리 모달 뒤 25셀 `tabbable` 방치(`disabled: 0`).

---

## 4. 장부 8항목 기준 채점 — 총합 `8 / 24`

> ※ 장부 8항목 `[1, 1, 1, 1, 0, 1, 2, 1]` = 총합 **`8 / 24`**는 3인 블라인드 각 축 중앙값 `[1, 1, 1, 1, 0, 1, 2, 1]` 및 개별 합계 중앙값(`8·8·9` → `8 / 24`)과 **100% 일치**한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`756d563`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `363~388ms`·5×5 조명 규칙은 빠르게 읽히나, 미플레이 `Best 0` 오표기, GOAL `· 👆` 깨짐 + 하단 힌트 문구 이중 반복, 모바일 `Clicking` 오표기, 십자(`+`) 토글 규칙 시각 미리보기 부재가 첫 10초 이해를 깎음 (블라인드 중앙값 `1`). |
| 2. 조작감 | **1** | 5×5 셀 크기(`56`/`62`/`70.4px`)·`ux-audit` 초기 `small: []`/`noFeedback: []`·`focus-visible` 시안 링·수정자/`isComposing`/`repeat` 무충돌은 양호. 치명 감점: **`Undo`·같은 판 `Reset`·`Hint`·십자 `+` 프리뷰 전면 부재**, **UX #8 실패**(진행 중 `New Game` 1탭 무확인 초기화), **방향키 격자 이동 부재**, ARIA `role="grid"`/`row` 누락·승리 모달 뒤 25셀 `tabbable` 방치, 승리 `Play again` `100.8×36px` (`<44px`) (블라인드 전원 `1`). |
| 3. 손맛 | **1** | `lo-ripple` 맨해튼 지연(`45ms/step`)·`useGameSound` `'flip'`/`'win'`·`reduced-motion` 억제(콘페티 `0px`·고착 `0`)·SPA 언마운트 `AudioContext` `1/1 close` 누수 0은 정상. 감점: 십자 프리뷰·승리 임박(1수 남음) 고조 연출·Par 달성 보상 연출이 없고, 무테두리 보드 위 콘페티가 어두운 여백에 흩날림 (블라인드 전원 `1`). |
| 4. 읽기 쉬움 | **1** | 텍스트 대비는 전항 통과(`8.39~12.8:1`)이나 **WCAG 비텍스트 7건(플레이)/9건(승리) 실패**(`stat-pill`/`mute`/`board`/`overlay-card` 배경 `1.00:1`, 테두리 `1.67~2.57:1`, 오프 셀 `1.19:1`, 오프 점 `1.86:1`). ON/OFF 모두 동일 원형 점으로 비색각 이중 단서가 약하고, `Lit` 남은 불 수·`Par`·`Best —` 구분 부재, 모바일 `Clicking`·`more?` 고아 줄바꿈 잔존 (블라인드 전원 `1`). |
| 5. 난이도 곡선 | **0** | **3인 만장일치 `0/3`**: `SCRAMBLE_PRESSES = 8` 단일 고정 모드만 존재하며 난이도 선택·단계별 레벨·`Par`(최소 해 수) 기준이 전무해 첫 판(4수)과 다음 판 사이의 성장·난이도 곡선이 전혀 형성되지 않음 (블라인드 전원 `0`). |
| 6. 다시 하고 싶음 | **1** | `best:lights-out` (`minPositive`) 영구 저장·열화 기록 미덮어쓰기·리로드 복원 및 `stats:lights-out`/`'win'` 비콘 정상. 감점: 미플레이 `Best 0` 오표기, `Solved in N moves` 1줄만 띄우는 빈약한 승리 보상(Par 달성/`New best!` 차별화·다음 난이도 유도 부재), 헤더 `New Game`과 모달 `Play again` 충돌 (블라인드 전원 `1`). |
| 7. 모바일 390 | **2** | `360×780`·`390×844` 모두 1행 `44px` HUD, `CLS 0`, `overflowX = 0`, 폴드 클리핑 `0px`, 모달 팽창 `0px`, `ux-audit` 초기 `small: []`·`56~62px` 넉넉한 터치 셀로 기본 모바일 레이아웃이 안정적. 감점(3점 미달): 승리 모달 `Play again` `100.8×36px` (`<44px`), 모바일 `Clicking` 오표기, UX #8 오탭 위험, `more?` 고아 줄바꿈 (블라인드 전원 `2`). |
| 8. 세계관 | **1** | 상단 R7b 크림 노을 정원 셸은 유지되나, 내부가 `GARDEN_PAPER_BOARD` 미편입 남보라 네온 판(`14.06:1`) + 평면 노란 사각형·원형 점 + OS 3D 스피커(`🔊`/`🔇`) + `GameOverlay tone="neon"` + 데스크톱 45% 암흑 공백으로 정원 세계관과 단절됨 (블라인드 전원 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, 모두 엔진·저장 키·공용 셸 밖)

> **무침범·범위 경계 확인**: `src/lib/games/lightsout/engine.ts`(`SIZE=5`, `SCRAMBLE_PRESSES=8`, `emptyGrid`/`crossCells`/`toggle`/`isSolved`/`press`/`newGame`), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 줄·키(`GameLightsOut.tsx:47, 68`, `best:lights-out` 평문 양의 정수 `minPositive` 및 `mergeRules.ts:44`), `recordResult` 줄(`GameLightsOut.tsx:71` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/`에는 수정이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] 정원 랜턴/타일 종이 판(`GARDEN_PAPER_BOARD` + `lightsout/garden.ts`) · WCAG 0실패 · 1행 `44px` HUD · `Best —` · 데스크톱 2열 · 모바일 `Tap` 카피**
   - **코드 근거**: `gardenRollout.ts:60, 198-228` (`GARDEN_PAPER_BOARD` 미편입 → `14.06:1` 단절), `GameLightsOut.tsx:80, 87, 104-170` (비텍스트 7~9건 `1.00~2.57:1` 실패, ON/OFF 동일 `8px` 점, `Best 0` 오표기, 데스크톱 `400px` 협소·좌우 45% 공백, 모바일 `Clicking` 오표기·목표 중복).
   - **수정 내용**: ① `lights-out`을 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 편입하고 `src/lib/games/lightsout/garden.ts` 토큰(전 텍스트 `≥4.5:1`, 전 비텍스트 `≥3.0:1`, WCAG **0실패**) + 정원 랜턴/석판 타일 이중 단서(ON: 따뜻한 호박빛 랜턴+불꽃/빛살 SVG vs OFF: 뚜렷한 테두리의 고대비 석판+꺼진 심지 SVG, 색각 무관 즉시 판별) 구현, ② `GameShell compactHeader` + `newGameVariant="ghost"`로 1행 `44px` 고정 HUD(`CLS 0px`) 구성 및 미플레이 `Best —` 표시, ③ `1440×900` 데스크톱은 보드+조작·통계 사이드 패널 2열 균형 배치로 좌우 공백 해소, `360×780`·`390×844`·`1440×900` 전 뷰포트 1화면 `0px` 클리핑 달성, ④ OS 이모지 없이 커스텀 SVG 아이콘 적용 및 포인터/터치 기기별 모바일 `Tap` / 데스크톱 `Click` 1줄 간결 안내.
   - **사전 가설 Ha**: `세계관` **+2** (`1 → 3`) · `읽기 쉬움` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`) · `모바일 390` **+1** (`2 → 3`).

2. **[Hb] 퍼즐 핵심 조작(`Undo`·같은 판 `Reset`·`Hint`·십자 `+` 프리뷰) · UX #8 2탭 · 화살표 키보드/가드 · ARIA `grid/row` · `500ms` compat-click 가드 · `Play again ≥44px`**
   - **코드 근거**: `GameLightsOut.tsx:39-43, 53-78, 109, 121-179` (`Undo`/같은 판 `Reset`/`Hint`/십자 `+` 프리뷰/`Lit` 카운터 부재, UX #8 1탭 무확인 초기화, 방향키 이동·전역 단축키 부재, ARIA `role="grid"`/`row`/`aria-live` 부재, 승리 모달 뒤 25셀 `tabbable` 방치, `Play again` `100.8×36px`).
   - **수정 내용**: ① 현재 판 `Undo`(직전 수 취소)·같은 판 `Reset`(처음 배치로 복원)·GF(2) 최소해 기반 1칸 `Hint`(시각 하이라이트)·호버/포커스 십자(`+`) 5칸 프리뷰·남은 불 `Lit` 실시간 카운터 제공(모두 UI/뷰 계층 구현, `engine.ts` 불변), ② 진행 중 `New Game`·난이도 전환에 UX #8 2탭 확인 적용, ③ 화살표(`ArrowUp/Down/Left/Right`)·`WASD` 격자 포커스 이동 + `Ctrl/Meta/Alt` 수정자·`isComposing`·`repeat`·외부 포커스·종료(`solved`) 가드 구현, ④ `role="grid"`/`role="row"`/`role="gridcell"`/`aria-live="polite"` 완비 및 승리 모달 표시 시 배경 25셀 `disabled`·`tabIndex=-1` 잠금, ⑤ 터치→마우스 중복 클릭 방지 `500ms` compat-click 가드 및 `Play again` 포함 전 인터랙티브 타깃 `≥44px`(`ux-audit` `small: []`, `noFeedback: []`).
   - **사전 가설 Hb**: `조작감` **+1** (`1 → 2`) · `손맛` **+1** (`1 → 2`).

3. **[Hc] 난이도 3단계 + 정확한 GF(2) `Par` · `Solved!` Par/New Best 차별화 보상 · `GameOverlay tone="cozy" compact keepSeat quietNext`**
   - **코드 근거**: `GameLightsOut.tsx:21, 122, 172-180`, `engine.ts:4, 74-88` (단일 8스크램블 고정 모드·`Par` 부재·`Solved in N moves` 1줄 빈약 보상·`tone="neon"` 이중 테두리·콘페티 산란·헤더 `New Game`과 모달 `Play again` 충돌).
   - **수정 내용**: ① `engine.ts` 불변을 유지한 채 UI 계층에서 난이도 3단계(`Easy` 4회 · `Classic` `newGame` 기본 8회 · `Master` 12회 스크램블, 기본 `Classic`의 `best:lights-out` `minPositive` 저장 계약 100% 보존)와 GF(2) 정확한 최소 해 수 **`Par`** 표시(실시간 `Moves / Par` 진행 감각), ② `lightsout-board` `overflow-hidden` + `GameOverlay tone="cozy" compact keepSeat quietNext`(`boardStretchPx === 0px`, 콘페티 보드 내부 수납, 헤더 `ghost` `New Game`과 위계 정리), ③ `Solved!` 모달에 `Optimal! (Par)` / `New Best!` 차별화 배지, `Moves vs Par` 요약, 다음 난이도 도전 또는 `Play again`(`≥44px`) 루프 및 `prefers-reduced-motion` 정적 피드백·`AudioContext` 0누수 유지.
   - **사전 가설 Hc**: `난이도 곡선` **+2** (`0 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+10** (장부 **`8 → 18 / 24`**, 목표 **`≥ 17 / 24`** `[2, 2, 2, 2, 2, 2, 3, 3]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`3.80 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.5 / 10`**, 개선폭 **`Δ ≥ +2.5`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `lights-out` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (엔진·공용 셸·저장 키·문서·e2e diff 0)**:
   - `src/lib/games/lightsout/engine.ts`(`SIZE=5`, `SCRAMBLE_PRESSES=8`, `emptyGrid`/`crossCells`/`toggle`/`isSolved`/`press`/`newGame`), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 줄·키(`GameLightsOut.tsx:47, 68`, `best:lights-out` 평문 양의 정수 `minPositive`), `recordResult` 줄(`GameLightsOut.tsx:71` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 변경 **0**, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트 테스트 신규 작성 및 2방향 오답 검사 선행 (`src/components/games/GameLightsOut.test.tsx`)**:
   - 현재 부재한 `GameLightsOut.test.tsx`를 선행 작성해 기존 계약(5×5 토글·완주 시 `best:lights-out`/`stats:lights-out` 저장·열화 기록 미덮어쓰기)을 통과 유지하면서 새 단언(미플레이 `Best —`, `Undo`/같은 판 `Reset`/`Hint`/십자 `+` 프리뷰, 정확한 GF(2) `Par` 표시 및 난이도 3단계 전환, UX #8 2탭 `New Game`/난이도 확인, 화살표 키보드 이동 및 수정자/`isComposing`/`repeat`/종료 가드, ARIA `role="grid"`/`row` 및 모달 뒤 `tabIndex=-1`, `500ms` compat-click 가드, `Play again ≥44px`, `Solved!` Par/New Best 배지, 모바일 `Tap`/데스크톱 `Click` 구분)이 main 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/checks/consistency.mjs` 모순 0건, `lightsout/engine.test.ts`·`GameLightsOut.test.tsx`·`strategyClaims.test.ts`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts` 통과 확인, UI·문구가 바뀐 `/lights-out` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[b] lights-out` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `lightsout/garden.ts` 전 상태 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`(WCAG **0실패**) + `360×780`·`390×844`·`1440×900` 전 뷰포트 1행 `44px` 고정 HUD(`CLS 0px`)·데스크톱 2열·1화면 `0px` 클리핑·`boardStretchPx === 0px`·콘페티 보드 내부 수납 + `node scripts/ux-audit.mjs` `/lights-out`(초기·플레이·승리) `small: []`·`noFeedback: []` + `reduced-motion` 0고착·`AudioContext` 0누수 + 머지 후 사후 3인 역순 이중 블라인드 `≥ 7.5 / 10` (`Δ ≥ +2.5`) · 장부 `8/24 → ≥17/24` 목표 검증.
