# Dots and Boxes (`dots-and-boxes`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`02ffb65b6a7815b77a2b03e15db2333216d26159`** (`02ffb65b`, PR #952 머지 이전 원본 Before 커밋 기준 — 본 문서의 모든 `GameDotsAndBoxes.tsx`/`engine.ts`/`gardenRollout.ts` 줄 번호와 실측 수치는 `02ffb65b` 기준)
> 캡처 경로: `docs/team/quality/captures/dots-and-boxes/01.png` ~ `12.png` (12장) · 계측 로그 `docs/team/quality/captures/dots-and-boxes/dots-and-boxes-02ffb65b-before-log.json` (로컬 정적 빌드 `out/` · `/api/**` 스텁)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-23.md`)**: `dots-and-boxes`는 최근 4일(`12-20`·`12-21`·`12-22`·`12-23`) 연속 **21위 (`1명 / 1건`)**를 기록했으며(`2026-12-23` 창 `2026-12-08 01:18 ~ 2026-12-22 01:18 UTC`, 90개 미점검 대상 중 21위), 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다(`scripts/metrics-unscored-rank.mjs` 단독 CLI 실행은 로컬 자격 증명 부재로 `측정 없음(CF_ACCOUNT_ID·CF_API_TOKEN 없음)` 확인).
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 일간 지표 모두 상위 10 표 미등재(14일 누적 `1명 / 1건`).
- **기준값 판정**: `view 1`, `n = 1 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측 확인 (정상 · 무승부 주의)**: `src/components/games/GameDotsAndBoxes.tsx:102-122`에서 게임 종료 시 `resolve()`가 1회만 실행되어 `recordResult(storageKey.replace(/^best:/, ''), { won: win?.player === YOU })`(`:118`)를 호출해 `stats:dots-and-boxes` 및 `/api/hit` 비콘을 송신하고(`src/lib/games/gameMeta.ts:91` 비-endless 규약 적합), 승·패·무 기록을 `best:dots-and-boxes` JSON `{w, l, d}`(`GameDotsAndBoxes.tsx:93, 202`, `src/lib/auth/mergeRules.ts:54` `fieldsMax`)에 저장한다. 주간 리더보드는 미등재(`hasLeaderboard('dots-and-boxes') === false`). 단, 무승부(`win?.player === null`)도 `{ won: false }`로 집계되며 종료 모달 역시 `variant="lose"`(`:469`)로 렌더된다.

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성 프로브 요약 (`02ffb65b`, 프로덕션 `out/`)

- **자연 플레이 3판** (`naturalRuns`, 100% 헤드리스 Playwright · 로컬 정적 서버 `out/` · `/api/**` 404 스텁 분리 집계):

| 판 | 뷰포트 | 난이도 | 첫 준비(`firstReadyMs`) | 플레이 시간(`elapsedMs`) | 클릭 수(`playerClicks`) | 최종 점수 / 결과 | 저장(`best:dots-and-boxes`) | 비-API 콘솔 / 페이지 오류 |
|---:|---|---|---:|---:|---:|---|---|---|
| 1 | `390×844` | `easy` | 603 ms | 3559 ms | 28 | `16-0` (`dab-result-win`) | `{"w":1,"l":0,"d":0}` | `0 / 0` *(API 스텁 404: 6)* |
| 2 | `390×844` | `hard` | 597 ms | 4708 ms | 20 | `8-8` (`dab-result-tie`) | `{"w":0,"l":0,"d":1}` | `0 / 0` *(API 스텁 404: 6)* |
| 3 | `1440×900` | `hard` | 600 ms | 4093 ms | 24 | `12-4` (`dab-result-win`) | `{"w":1,"l":0,"d":0}` | `0 / 0` *(API 스텁 404: 6)* |
| **요약** | 2뷰포트 | 2난이도 | 597~603 ms | 3559~4708 ms | 20~28 | **3/3 완주** | `{w,l,d}` 정상 | **총 `0 / 0`** |

- **조작·접근성·생명주기·AI 프로브 (`390×844` 터치 + `1440×900` 데스크톱 + 500판 엔진 시뮬레이션)**:
  - **선 터치 히트 영역 극소화 (`390×844` 터치)**: `GameDotsAndBoxes.tsx:278-279`의 `track = (i % 2 === 0 ? '14px' : 'minmax(18px, 1fr)')`로 40개 선 버튼 전원의 두께가 **`14px` 고정**(`390×844` 가로선 `66×14px`·세로선 `14×66px`, `360×740` 가로선 `58.5×14px`·세로선 `14×58.5px`, `1440×900` 가로선 `88.5×14px`·세로선 `14×88.5px`). `elementFromPoint` 오프셋 프로브에서 중앙 기준 `±7px`까지만 적중하고 **`+8px`만 벗어나도 즉시 빗나감**(`hOffsetHits.dy+8px: false`, `vOffsetHits.dx+8px: false`). `ux-audit`에서 40개 선 버튼 + `easy`(`52×28px`)·`hard`(`53×28px`, `:240-255`) 총 **`small: 42건`** 실패, 선 버튼 `active:`/`btn-press` 누락으로 **`noFeedback: 12건`**(상한 절단, 실제 40개 전원).
  - **키보드 포커스 매 턴 소실·내비게이션 부재 (`1440×900`)**: 선 버튼에 포커스(`Draw horizontal line, row 1, column 1`) 후 `Enter`로 착수하면 CPU 사고 중(`536ms` 실측, `:22` `CPU_DELAY = 520`) 40개 선 버튼 전부가 `disabled={!clickable}`(`:303`)되어 포커스가 즉시 **`BODY`로 탈락**하며 CPU 응수 후에도 복원되지 않는다(`focusLostToBodyOnCpuTurn: true`). 방향키 그리드 이동 없음(`arrowRightMovesFocus: false`), `R` 리셋 단축키 없음(`keyRRestarts: false`), 전역 `keydown` 핸들러 자체가 없어 `Ctrl+R`/`Meta+A` 가로채기는 미발생(`ctrlRPrevented: false`, `metaAPrevented: false`).
  - **CPU 타이머 리셋 race · UX #8 확인 · `400ms` 오버레이 쉴드 (`1440×900`)**: CPU 사고 중 `New Game` 클릭 시 `clearTimer()`(`:190`)가 정상 취소해 700ms 대기 후에도 잔류 착수가 발생하지 않는다(`thinkingBeforeReset: true`, `cpuTimerRaceAfterReset: false`). 그러나 진행 중 `New Game`이 확인 없이 즉시 보드를 초기화하며(`restartImmediateNoConfirm: true`, UX #8 위반), 종료 모달 마운트 **`4ms` 직후 클릭이 즉시 모달을 닫고 초기화**한다(`clickedAfterMountMs: 4`, `dismissedImmediatelyWithout400msShield: true`). 최종 보드 복기(`View board`)도 없다.
  - **`prefers-reduced-motion: reduce` 및 `AudioContext` 프로브 (`390×844`)**: `AudioContext`는 제스처 전 `0`건 → 첫 착수 후 `1`건 지연 생성, 플레이어+CPU 2수 오실레이터 `2`개, 음소거 차단 정상(`mutedSilencesAudio: true`). `reduced-motion`에서 CPU 딜레이는 `227ms`(`:23` `CPU_DELAY_REDUCED = 200`)로 단축되고 선 애니메이션은 `"none"`으로 억제되나, 직전 수 표시가 220ms 등장 애니메이션(`:286, 323`)에만 의존해 **`reduced-motion` 시 CPU가 어디에 선을 그었는지 시각 단서가 0개**가 된다.
  - **AI 강도 500판 엔진 시뮬레이션 (`src/lib/games/dotsandboxes/engine.ts:238-251`)**:
    - `hard` vs `easy` (500판): `hard` **500승 0패 0무**(평균 점수차 **`+14.77`**상자) — `easy`가 완전 균등 무작위(`:242`)라 난이도 사다리가 극단적으로 단절.
    - `minChain`(최단 체인 개방 단순 휴리스틱) vs `hard` (500판): `minChain` **440승 31패 29무 (승률 88.0%, 평균 점수차 `+7.24`상자)** — `hard`가 안전 수가 소진되면 체인 길이를 세지 않고 무작위 개방(`:250`)해 긴 체인을 그대로 헌납.
    - `hard` vs `hard` (500판): 선공 233승 · 후공 191승 · 무승부 76판(평균 `+1.12`상자).

- **결정적 장면 캡처 12장** (`docs/team/quality/captures/dots-and-boxes/01.png` ~ `12.png`, `02ffb65b`):

| 파일 | 뷰포트 (파일 크기) | 헤더 (`w×h` · 스탯 행) | 보드 (`w×h` · 폴드 초과) | 모달 팽창 (`boardStretchPx`) | 장면 설명 |
|---|---|---|---|---:|---|
| `01.png` | `390×844` (`162 KB`) | `358×76` (**2행**) | `358×358` (`0px`) | — | 모바일 390 첫 진입 초기 화면(2행 HUD, 2줄 `New Game`, OS `🔊`/`👆`, 다크 네온 슬랩, 미선택 선 `1.31:1` 거의 불가시) |
| `02.png` | `390×844` (`202 KB`) | `358×76` (**2행**) | `358×358` (`0px`) | — | 모바일 390 보드·HUD·힌트·하단 `PLAY NEXT` 전체 구도 |
| `03.png` | `390×844` (`167 KB`) | `358×76` (**2행**) | `358×358` (`0px`) | — | 첫 수 + CPU 응수 + 인접 선 키보드 포커스 링(아군·CPU 선 동일 `#a5b4fc`, 소유/직전 수 구분 0) |
| `04.png` | `390×844` (`181 KB`) | `358×76` (**2행**) | `358×358` (`0px`) | — | 중반 진행(`30/40`선, `0-8`, 하단 3면 위험/캡처 가능 상자 1개 존재 — 3면 예고 표시 0) |
| `05.png` | `390×844` (`180 KB`) | `358×76` (**2행**) | `358×358` (`0px`) | — | 상자 완성(`1-8`) + 보너스 턴 유지(상자 내부 기호 0, `+1` 플로트 HUD 상단 경계 걸침, 보너스 턴/체인 배너 0) |
| `06.png` | `390×844` (`183 KB`) | `358×76` (**2행**) | `358×358` (`0px`) | — | `Easy` 전환 후반 접전(`4-3`, `31/40`선, 보드 크기·2P 모드 없음, 양측 상자 색만 20% 반투명 채움) |
| `07.png` | `360×740` (`123 KB`) | `328×116` (**3행**) | `328×328` (**힌트 `+39px` · 프레임 `+55px`**) | — | 소형 모바일 360×740 초기 화면(3행 `116px` HUD 붕괴, 하단 안내 문구 39px 폴드 절단, `58.5×14px` 선) |
| `08.png` | `390×844` (`232 KB`) | `358×76` (**2행**) | `358×358` (`0px`) | `0px` | 모바일 390 패배 종료 모달(`Computer wins`, `6-10`, 최종 보드 차폐·`View board` 부재·`tone="neon"` 다크 카드) |
| `09.png` | `390×844` (`162 KB`) | `358×76` (**2행**) | `358×358` (`0px`) | — | 종료 후 `Try again` 재도전 직후(`L 1` 반영 즉시 리셋, 중도 확인·최종 보드 확인 경로 부재) |
| `10.png` | `1440×900` (`83 KB`) | `448×74` (**2행**) | `448×448` (`0px`) | — | 데스크톱 초기 화면(넓은 화면에서도 `max-w-md` 제한으로 2행 `74px` HUD·좌우 암흑 여백·2줄 `New Game`) |
| `11.png` | `1440×900` (`93 KB`) | `448×74` (**2행**) | `448×448` (`0px`) | — | 데스크톱 중반(`7-3`, `35/40`선) + 미선택 선 호버 시안 프리뷰(점령 상자 색만 채움, 기호/패턴 0) |
| `12.png` | `1440×900` (`116 KB`) | `448×74` (**2행**) | `448×448` (`0px`) | `0px` | 데스크톱 승리 종료 모달(`You win!`, `13-3`, 콘페티 노출, `tone="neon"`, 보드 복기·스코어 요약 부재) |

- **핵심 코드 결함 원인 (`src/components/games/GameDotsAndBoxes.tsx` · `src/lib/games/dotsandboxes/engine.ts`)**:
  1. **[치명] 선 터치 히트 영역 `14px` 극소화 · `ux-audit` `small: 42건` · `noFeedback: 12+건` (`GameDotsAndBoxes.tsx:240-255, 278-279, 306-308`)**: 그리드 트랙이 `'14px'` 고정(`:278`)이어서 40개 선 버튼 모두 44px 터치 기준의 1/3 미만(`66×14`/`14×66`, `360px`에서 `58.5×14`)이며 중심 `+8px` 이탈 시 즉시 빗나간다. `easy`/`hard` 버튼(`:247`)도 `52×28`/`53×28px`로 미달이고 선 버튼에 `:active`/`btn-press` 피드백 클래스가 없다.
  2. **[치명] 전 4뷰포트 HUD 2~3행 붕괴(`74~116px`) · `360×740` 하단 힌트 `39px` 폴드 절단 (`GameDotsAndBoxes.tsx:404-418`, `GameShell.tsx:174-209`)**: `compactHeader` 미사용 + 5개 스탯(`You`/`CPU`/`W`/`L`/`D`) + `Easy/Hard` + `Mute` + 2줄 `New Game` 과밀로 `360×740`/`360×780` 3행 `116px`, `390×844` 2행 `76px`, `1440×900` 2행 `74px`로 붕괴하며 `360×740`에서 하단 힌트가 **`39px`**(게임판 프레임 `55px`) 잘린다.
  3. **[치명] WCAG 비텍스트 대비 10/17건 실패 · 색각(Deuteranopia) 상자 완전 판별 불가(`1.00:1`, ΔRGB `2.2`) · 직전 수/소유선 구분 전무 (`GameDotsAndBoxes.tsx:49-54, 286, 292, 316-323, 384-396, 429, 440`)**: 미선택 선 `1.12~1.31:1`, 점령 상자 채움 `1.43~1.51:1`·테두리 `1.81~2.01:1`, 상자 간 대비 `1.06:1`(Deuteranopia **`1.00:1` · ΔRGB `2.2`**, Protanopia `1.13:1` · ΔRGB `18.9`)이며 상자 내부 이니셜/패턴/SVG가 전무하다. 그어진 선도 양측 동일 `#a5b4fc`(ΔRGB `0`), 직전 수는 220ms 일회성 애니메이션뿐이라 `reduced-motion` 시 CPU 착수 추적이 불가능하다.
  4. **[치명] 매 턴 키보드 포커스 `BODY` 소실 · 방향키/`R` 부재 · UX #8 무확인 리셋 · `400ms` 쉴드 부재 · 무승부 `variant="lose"` 오지정 (`GameDotsAndBoxes.tsx:132, 189-196, 303, 457-473`)**: CPU 턴마다 40개 버튼 `disabled={!clickable}`(`:303`)로 키보드 포커스가 `BODY`로 탈락하고 복원되지 않는다. 중도 `New Game` 즉시 소거(`:189-196`), 종료 모달 `4ms` 관통 클릭, 무승부 `variant="lose"`(`:469`), 미사용 변수 `completed` ESLint 경고(`:132`)가 누적된다.
  5. **[중대] 포털 세계관 단절(`GARDEN_PAPER_BOARD` 미편입) · OS 이모지 · 보너스 턴/3면 위험 피드백 부재 · AI 체인 전략 결여 (`gardenRollout.ts:95, 205-242`, `engine.ts:57, 238-251`, `collections.ts:103-106`)**: 크림 정원 포털 안 다크 네온 퍼플 슬랩과 OS `🔊`/`🔇`(`GameShell.tsx:104`)·`⬜`(`gameMeta.ts:91`)가 충돌하며, 보너스 턴·체인 콤보·3면 위험 상자 안내가 전무하다. `5×5` 단일 크기·2P 모드 부재(`collections.ts:103-106` pass-and-play 문구와 불일치)·Undo/Hint 부재, 그리고 `hard` AI의 체인 길이 미계산(`minChain`에 500판 **88.0% 패**)이 전략 깊이를 크게 깎는다.

- **레이아웃·터치·대비·UX 실측 (`02ffb65b`, `dots-and-boxes-02ffb65b-before-log.json` 기준)**:
  - **4뷰포트 레이아웃·폴드·모달 (`overflowX = 0`, `CLS = 0`, `boardStretchPx = 0`, `overlayScrollOverflow = false`, `panelScrollOverflow = false` 전 구간)**:
    - `360×740` (`firstReadyMs: 604ms`, `CLS: 0`): HUD **3행 `116px`**, 보드 `328×328`, 힌트 **`foldClipPx: 39px`**(게임 프레임 `55px`), 선 `58.5×14`/`14×58.5px`, `boardStretchPx: 0px`.
    - `360×780` (`firstReadyMs: 602ms`, `CLS: 0`): HUD **3행 `116px`**, 보드 `328×328`, 힌트 `foldClipPx: 0px`(게임 프레임 `15px`), 선 `58.5×14`/`14×58.5px`, `boardStretchPx: 0px`.
    - `390×844` (`firstReadyMs: 610ms`, `CLS: 0`): HUD **2행 `76px`**, 보드 `358×358`, `foldClipPx: 0px`, 선 `66×14`/`14×66px`, `boardStretchPx: 0px`.
    - `1440×900` (`firstReadyMs: 606ms`, `CLS: 0`): HUD **2행 `74px`**, 보드 `448×448`, `foldClipPx: 0px`, 선 `88.5×14`/`14×88.5px`, `boardStretchPx: 0px`.
  - **`ux-audit` (`390×844` 터치)**:
    - **`small`: 42건** — `easy`(`52×28`), `hard`(`53×28`), 보드 40개 선 버튼 전원(`66×14` 20건 + `14×66` 20건).
    - **`noFeedback`: 12건** — 스크립트 상한 12건 표출(실제 40개 선 버튼 전원 활성 피드백 클래스 없음).
    - `zoomInputs: 0`, `overflowX: 0`, `meta: "width=device-width, initial-scale=1"`, `noSelectCallout: 0`, `touchNone: []`.
  - **대비 실측 (WCAG 2.1, `390×844`) — 텍스트 0건 실패 / 비텍스트 10/17건 실패**:
    - **텍스트 통과**: `main` 92건 실패 `0` (최저 `5.01:1`), `board` 16건 실패 `0` (최저 `7.67:1`), `overlay` 4건 실패 `0` (최저 `8.77:1`).
    - **비텍스트 실패 (10/17건, `< 3.0:1`, 최저 `1.06:1`)**: ① `you-box-fill-vs-cpu-box-fill` `#2c4664`/`#533467` = **`1.06:1`**, ② `undrawn-edge-disabled-vs-surface` `#362b4d`/`#2e2342` = **`1.12:1`**, ③ `undrawn-edge-clickable-vs-surface` `#3f365a`/`#2e2342` = **`1.31:1`**, ④ `cpu-box-fill-vs-surface` `#533467`/`#2e2342` = **`1.43:1`**, ⑤ `you-box-fill-vs-surface` `#2c4664`/`#2e2342` = **`1.51:1`**, ⑥ `stat-pill-border-vs-bg` `#514566`/`#2e2342` = **`1.67:1`**, ⑦ `cpu-box-inset-border-vs-surface` `#6a3f7d`/`#2e2342` = **`1.81:1`**, ⑧ `you-box-inset-border-vs-surface` `#2a5b79`/`#2e2342` = **`2.01:1`**, ⑨ `turn-dot-cpu-inactive-vs-bg` `#78458b`/`#2e2342` = **`2.12:1`**, ⑩ `turn-dot-you-inactive-vs-bg` `#296987`/`#2e2342` = **`2.43:1`** *(통과 7건: `dot` `4.92:1`, `turn-dot-cpu-active` `5.95:1`, `drawn-edge` `7.34:1`, `you-hover-line` `8.10:1`, `turn-dot-you-active` `8.10:1`, `focus-ring` `9.01~9.65:1`)*.
  - **색각 이상(Machado 2009 CVD)·형태 구분**: `anyBoxHasText: false`, `anyBoxHasSvgOrPattern: false`.
    - `you-box-fill` (`#2c4664`) vs `cpu-box-fill` (`#533467`): 정상 `1.06:1`(ΔRGB `43.6`) → Protanopia `1.13:1`(Δ `18.9`), **Deuteranopia `1.00:1`(Δ `2.2`)**, Tritanopia `1.05:1`(Δ `72.6`).
    - `you-box-border` (`#2a5b79`) vs `cpu-box-border` (`#6a3f7d`): 정상 `1.11:1`(Δ `69.7`) → Protanopia `1.24:1`(Δ `31.7`), **Deuteranopia `1.03:1`(Δ `5.7`)**, Tritanopia `1.12:1`(Δ `108.4`).
    - `drawn-edge(YOU)` vs `drawn-edge(CPU)`: 전 시야 동일 `#a5b4fc`(`1.00:1`, Δ `0`).

- **코드 핵심 줄 번호 (`nl -ba`, Before 커밋 `02ffb65b` 기준) 및 카피 대조**:
  - 저장·병합: `GameRenderer.tsx:202-203` (`storageKey="best:dots-and-boxes"`), `GameDotsAndBoxes.tsx:93, 202` (`localStorage.setItem`/`getItem` `{w,l,d}` JSON), `mergeRules.ts:54` (`'dots-and-boxes': 'fieldsMax'`).
  - 계측: `GameDotsAndBoxes.tsx:102-122` (`resolve`, `:118` `recordResult(storageKey.replace(/^best:/, ''), { won: win?.player === YOU })`), `gameMeta.ts:91`.
  - 규칙·엔진·UI 결함 지점: `engine.ts:57` (`DEFAULT_DOTS = 5`), `:67-77` (`newGame`), `:166-188` (`drawEdge`, `:186` 보너스 턴), `:191-201` (`isOver`/`winner`), `:210-226` (`completesBox`/`givesAwayBox`), `:238-251` (`aiMove` — `:242` easy 균등 무작위, `:250` 체인 미계산 무작위 개방); `GameDotsAndBoxes.tsx:22-23` (`CPU_DELAY 520`/`200`), `:49-54` (20% 반투명 색), `:125-140` (`doDraw`, `:132` 미사용 `completed` 경고, `:135` `setLastEdge`), `:143-168` (`runCpu`), `:189-196` (`restart` 즉시 초기화), `:228-238` (`hint`), `:240-255` (`difficultyToggle` `28px`), `:278-279` (`14px` 선 트랙), `:282-340` (`renderEdge`, `:286` `justDrawn`, `:292` `#a5b4fc`, `:303` `disabled={!clickable}`, `:316-320` 저대비 미선택 선, `:323` 220ms 애니메이션), `:348-356` (점), `:376-399` (빈 점령 상자), `:404-418` (`GameShell` `compactHeader` 미사용), `:421-445` (차례 표시 0.4 opacity 점), `:447-455` (`dab-board`), `:457-473` (`GameOverlay` `tone="neon"`, `:469` 무승부 `variant="lose"`); `gardenRollout.ts:95, 205-242`, `loadingBox.ts:49`, `GameShell.tsx:104, 174-209`, `GameOverlay.tsx:92-116, 150-227`.
  - **카피 ↔ 코드 대조 (`consistency.mjs --strict` 모순 0, 컬렉션 불일치 1건)**: `registry.ts:885-909`, `gameIntros.ts:67-68`, `objectives.ts:28`은 5×5 격자·16상자·40선·Easy/Hard AI·보너스 턴·`{w,l,d}` 저장과 일치하나, `collections.ts:103-106`은 해당 컬렉션 게임들이 1기기 pass-and-play를 지원한다고 서술하는 반면 `dots-and-boxes`에는 2P 모드가 없다.
- **자동 게이트 현황 (`02ffb65b`)**:
  - `vitest`: `src/lib/games/dotsandboxes/engine.test.ts` **16/16 통과** *(단 `GameDotsAndBoxes.test.tsx` 부재)*.
  - `node scripts/checks/consistency.mjs --strict`: **`게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`**.
  - `pnpm build` 경고: `GameDotsAndBoxes.tsx:132:13` (`'completed' is assigned a value but never used`).
  - `e2e/smoke.spec.ts:664-667` (`dots-and-boxes`: 보드 가시성만 검증), `e2e/garden-frame.spec.ts:186, 191-192` (`[d] dots-and-boxes`: 정원 틀·초기 텍스트 대비만 검사)이므로 14px 선 터치 타깃·4뷰포트 HUD 2~3행 붕괴·`360×740` 39px 폴드 절단·비텍스트 10/17 실패·Deuteranopia `1.00:1` 상자 구분 불가·매 턴 포커스 탈락·`400ms` 쉴드/UX #8 부재·Hard AI 체인 취약은 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`dab-blind-1-1222`, `dab-blind-2-1222`, `dab-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들, PNG `IHDR`/`IDAT`/`IEND` 클린 청크·`mtime 2026-12-22T00:00:00.000Z` 통일, 12/12 SHA-256 일치)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫 10초 | 조작감 | 손맛(피드백·사운드) | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `dab-blind-1-1222` | **4.8** | 출시 불가 | 2 | 1 | 1 | 1 | 1 | 2 | 1 | 1 | 10 |
| `dab-blind-2-1222` | **4.7** | 출시 불가 | 2 | 1 | 1 | 1 | 1 | 2 | 1 | 1 | 10 |
| `dab-blind-3-1222` | **4.8** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 2 | 1 | 1 | 9 |
| **집계** | **평균 4.77** · **편차 0.1 ≤ 2.0 (3/3 전원 출시 불가 · 판독 확정)** | **출시 불가** | **중앙값 2** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 2** | **3/3 전원 1** | **3/3 전원 1** | **중앙값 10** |

- **3인 공통 치명 결함 TOP 5**:
  1. **[치명] 극소 `14px` 선 터치 타깃·`28px` 난이도 토글 · 저대비 미선택 선(`1.12~1.31:1`)**: 모바일에서 40개 선 모두가 14px 극세선 히트 영역이라 오터치 위험이 크고, 미선택 선이 배경에 묻혀 눌러야 할 위치가 한눈에 안 보임(`01`~`07.png`, `GameDotsAndBoxes.tsx:278-279, 316-320`).
  2. **[치명] 전 4뷰포트 HUD 2~3행 붕괴(`74~116px`) · `360×740` 39px 폴드 절단**: `You`/`CPU`/`W`/`L`/`D`+`Easy/Hard`+2줄 `New Game`이 `360px`에서 3행 `116px`까지 깨지며 하단 안내 문구가 폴드 아래로 잘림(`01`, `07`, `10.png`, `GameDotsAndBoxes.tsx:404-418`).
  3. **[치명] 색각 취약 점령 상자(Deuteranopia `1.00:1`, ΔRGB `2.2`, 내부 기호 0) · 동일 `#a5b4fc` 선 · 직전 수 영구 마커 부재**: 점령 상자에 이니셜/패턴 없이 20% 반투명 색만 써 적록색맹이 아군·적군 상자를 구분할 수 없고, 아군/CPU 선 구분 및 CPU 직전 수 추적이 불가(`03`~`06`, `11.png`, `GameDotsAndBoxes.tsx:49-54, 286, 292, 384-396`).
  4. **[치명] 보너스 턴/체인 콤보/3면 위험 피드백 부재 · 매 턴 키보드 포커스 탈락 · `400ms` 쉴드/UX #8 확인/최종 보드 복기 부재**: 상자 완성 후 보너스 턴·체인 연출과 3면 위험 상자 안내가 없고, 종료 모달이 보드를 가린 채 복기 버튼·관통 쉴드 없이 즉시 리셋됨(`04`, `05`, `08`, `09`, `12.png`).
  5. **[중대] 크림 정원 포털 vs 다크 네온 슬랩 충돌(`GARDEN_PAPER_BOARD` 미편입) · OS 이모지 · 단일 `5×5`·AI 체인 전략 부족**: 정원 포털 안에 남보라 네온 보드와 OS `🔊`/`👆`가 이질적으로 놓이고, 5×5 고정·2P/Undo/Hint 부재 및 Hard AI의 체인 길이 미계산으로 전략 깊이가 제한됨(`01`~`12.png`, `gardenRollout.ts:95, 205-242`, `engine.ts:57, 238-251`).

---

## 4. 장부 8항목 기준 채점 — 총합 `10 / 24`

> ※ 장부 8항목 `[2, 1, 1, 1, 1, 2, 1, 1]` = 총합 **`10 / 24`**는 3인 블라인드 각 축 중앙값 `[2, 1, 1, 1, 1, 2, 1, 1]` 및 개별 합계 중앙값(`10·10·9` → `10 / 24`)과 **100% 완벽 일치**한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`02ffb65b`) |
|---|---:|---|
| 1. 첫 10초 | **2** | 첫 준비 `597~610ms`, `GOAL` 한 줄과 점 격자·`You`/`CPU` 턴 표시로 기본 규칙은 비교적 빠르게 파악되나, 초기부터 2~3행 HUD 붕괴(`74~116px`)·미선택 선 `1.31:1` 저대비·`360×740` 39px 폴드 절단이 첫인상을 깎음 (블라인드 `2·2·1`, 중앙값 `2`). |
| 2. 조작감 | **1** | **`ux-audit` `small: 42건`**(40개 선 전원 `14px` 두께, `+8px` 이탈 시 빗나감 + `easy`/`hard` `28px`)·`noFeedback: 12+건`, **매 CPU 턴 40개 버튼 `disabled`로 키보드 포커스 `BODY` 탈락**, 방향키/`R`·UX #8 2탭 확인·`400ms` 오버레이 쉴드(`4ms` 관통 닫힘)·Undo/Hint 부재 (블라인드 3/3 전원 `1`). |
| 3. 손맛 | **1** | `AudioContext` 지연 생성(`0→1`)·음소거·220ms/320ms 등장 애니메이션은 동작하나, 상자 완성 보너스 턴/체인 콤보 배너·음계·3면 위험 예고가 전무하고 `+1` 플로트가 HUD 상단 경계에 걸치며 `reduced-motion` 시 CPU 직전 수 단서가 0개임 (블라인드 3/3 전원 `1`). |
| 4. 읽기 쉬움 | **1** | 텍스트 대비(`main 5.01:1`, `board 7.67:1`, `overlay 8.77:1`, 실패 0)는 통과하나 **WCAG 비텍스트 10/17건 실패**(최저 `1.06:1`, 미선택 선 `1.12~1.31:1`, 상자 채움 `1.43~1.51:1`), **Deuteranopia 상자 구분 불가(`1.00:1`, ΔRGB `2.2`)·내부 기호 0**, 아군/CPU 선 동일 `#a5b4fc`(ΔRGB `0`), 무승부 `variant="lose"` 오지정 (블라인드 3/3 전원 `1`). |
| 5. 난이도 곡선 | **1** | `Easy`/`Hard` 2단계는 제공되나 500판 시뮬레이션에서 `hard` vs `easy` **500–0(`+14.77`)**로 단절되어 있고, `hard` 역시 체인 길이·더블크로스 계산이 없어 단순 `minChain`에 **440–31–29 (88.0% 패)**로 무너지며 `5×5` 단일 크기 고정·2P 모드 부재 (블라인드 3/3 전원 `1`). |
| 6. 다시 하고 싶음 | **2** | `{w, l, d}` 누적 전적(`best:dots-and-boxes`), `stats:dots-and-boxes`, 빠른 재도전 루프(`3.5~4.7s` 자동 완주·자연 3판 오류 `0/0`)는 안정적이나 최종 보드 복기(`View board`)·스코어 마진/체인 통계·`Try Hard` 승격 유도·크기/2P 변주가 부재해 3점 보류 (블라인드 3/3 전원 `2`). |
| 7. 모바일 390 | **1** | `overflowX = 0`·`CLS = 0`·`boardStretchPx = 0`이나 **`ux-audit` `small: 42건`·`noFeedback: 12+건`**, `390×844` 2행 `76px`·`360×740` **3행 `116px` HUD 붕괴 + 하단 힌트 `39px` 폴드 절단**, `14px` 선 오터치 위험이 겹침 (블라인드 3/3 전원 `1`). |
| 8. 세계관 | **1** | 크림 정원 포털 안에 `GARDEN_PAPER_BOARD` 미편입 다크 네온 퍼플 슬랩(`#2e2342`/`#241c4a`)과 OS `🔊`/`👆` 이모지·추상 네온 선/상자가 놓여 정원 세계관과 충돌 (블라인드 3/3 전원 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, `10 → 18 / 24`, 공용 셸·저장 키 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`GameDotsAndBoxes.tsx:93, 202`, `best:dots-and-boxes` `{w,l,d}` JSON 및 `mergeRules.ts:54` `fieldsMax`), `recordResult` 호출 줄(`GameDotsAndBoxes.tsx:118` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/dotsandboxes/engine.ts` 기존 export 계약(`DEFAULT_DOTS`/`edgeKey`/`newGame`/`totalBoxes`/`totalEdges`/`inBounds`/`isDrawn`/`isLegal`/`legalEdges`/`boxEdges`/`boxSides`/`adjacentBoxes`/`drawEdge`/`isOver`/`winner`/`aiMove`) 및 단위 테스트 16건 호환, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 계약에는 파괴적 변경이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] 정원 종이 화단 판(`GARDEN_PAPER_BOARD` + `dotsandboxes/garden.ts`) · 아군/AI 구분 선 + 점령 상자 색각 이중 부호화(이니셜/문양 SVG) + 직전 수 영구 마커 · 4뷰포트 1행 `44px` 고정 HUD(`CLS 0`, `360×740` `0px` 클리핑) · `tone="cozy"` + 무승부 `variant="draw"` · WCAG `0`실패**
   - **코드 근거**: `gardenRollout.ts:95, 205-242` (다크 네온 단절), `GameDotsAndBoxes.tsx:49-54, 286, 292, 316-323, 384-396, 404-418, 429, 440, 457-473` (4뷰포트 2~3행 `74~116px` HUD, `360×740` 39px 폴드 절단, 비텍스트 10/17 실패, Deuteranopia 상자 `1.00:1` ΔRGB `2.2`·내부 기호 0, 동일 `#a5b4fc` 선, `reduced-motion` 직전 수 0, 무승부 `variant="lose"`, OS 이모지).
   - **수정 내용**: ① `dots-and-boxes`를 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 편입하고 `src/lib/games/dotsandboxes/garden.ts` 토큰(전 상태 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`, Machado CVD 전 시야 고대비 구분, WCAG **0실패**) + 정원 울타리/말뚝(점) + 아군/AI 소유 색상·패턴 구분 선 + 점령 상자 내부 고대비 이니셜/꽃·도토리 SVG 이중 부호화 + 직전 수 영구 마커(`reduced-motion` 포함) 적용, ② `GameShell compactHeader` + `newGameVariant="ghost"` 및 `loadingBox.ts:49` 정합으로 4뷰포트(`360×740`/`360×780`/`390×844`/`1440×900`) **1행 `44px` 고정 HUD(`CLS 0`)**·`0px` 폴드 클리핑·데스크톱 균형 레이아웃 달성, ③ `GameOverlay tone="cozy" compact keepSeat quietNext` 적용 및 무승부 `variant="draw"` 교정, `GameDotsAndBoxes.tsx:132` 미사용 `completed` 경고 제거.
   - **사전 가설 Ha**: `세계관` **+2** (`1 → 3`) · `읽기 쉬움` **+1** (`1 → 2`) · `모바일 390` **+1** (`1 → 2`) · `첫 10초` **+1** (`2 → 3`).

2. **[Hb] `≥44px` 선 터치 히트 영역 확장(`ux-audit` `small: 0`, `noFeedback: 0`) · 3면 위험/캡처 예고 & 보너스 턴/체인 콤보 피드백 · 키보드 방향키 그리드 내비게이션 & 턴 간 포커스 보존 · UX #8 2탭 리셋 확인 · `400ms` 오버레이 쉴드**
   - **코드 근거**: `GameDotsAndBoxes.tsx:189-196, 240-255, 278-279, 303, 306-308, 457-473` (40개 선 `14px` 히트·`+8px` 이탈 미스, `easy`/`hard` `28px`, `noFeedback` 40건, CPU 턴 `disabled`로 포커스 `BODY` 소실, 방향키/`R` 부재, UX #8 무확인 리셋, `4ms` 모달 관통, 보너스 턴/체인/3면 위험 안내 0).
   - **수정 내용**: ① 보드 선 버튼의 시각 선 두께는 유지하되 보이지 않는 확장 히트 영역(또는 최근접 선 스냅 + 44px 확장 패딩/오버레이)으로 **모든 선과 난이도/모드 버튼을 `≥44px`**로 확장하고 눌림 피드백(`active:`/`btn-press`)을 부여해 `ux-audit` **`small: []`, `noFeedback: []`** 달성, ② 3면이 채워진 상자에 은은한 캡처/위험 힌트(고대비 점선/배지)와 상자 완성 시 **보너스 턴 + `Chain ×N` 콤보 배너/상승 음계** 피드백 추가, ③ 보드 방향키 그리드 이동(`Arrow*`/`Enter`/`Space`/`R`) + `e.ctrlKey || e.metaKey || e.altKey || e.isComposing` 가드 + CPU 턴 중 `aria-disabled` 유지(DOM `disabled` 제거로 **포커스 `BODY` 탈락 0**) 구현, ④ 진행 중 `New Game` **UX #8 2탭 확인** + 종료 모달 **`400ms` `pointer-events-none` 관통 방어 쉴드** 적용.
   - **사전 가설 Hb**: `조작감` **+1** (`1 → 2`) · `손맛` **+1** (`1 → 2`).

3. **[Hc] 체인 길이 계산·최단 체인 개방·더블크로스 대응 Hard AI 고도화 + 보드 크기(`4×4`/`5×5`/`6×6`)·2P 패스앤플레이 + `View board`/`Show result` 복기·스코어 마진·`Try Hard` CTA**
   - **코드 근거**: `engine.ts:57, 238-251` (`5×5` 단일 크기, `hard` AI 체인 미계산으로 `minChain`에 500판 88.0% 패, `easy` 500-0 단절), `collections.ts:103-106` (pass-and-play 문구 불일치), `GameDotsAndBoxes.tsx:457-473` (최종 보드 차폐·스코어 요약/복기 부재).
   - **수정 내용**: ① 기존 `aiMove(state, difficulty, rng)` 호환 시그니처를 유지하면서 `hard` AI가 안전 수 소진 시 **체인 길이를 시뮬레이션해 최단 체인을 우선 개방하고 더블크로스(2상자 양보로 긴 체인 선점)를 판단**하도록 고도화(`minChain` 상대로 승률 역전 검증), ② `4×4`(9상자 퀵) · `5×5`(16상자 기본, `DEFAULT_DOTS=5` 불변) · `6×6`(25상자 확장) 크기 선택과 로컬 **2P Pass & Play** 모드를 추가(2P 승패는 기존 CPU `{w,l,d}` 전적·`recordResult`에 오염되지 않도록 분리, 새 `localStorage` 키 0), ③ 종료 모달에 최종 점수(`You N – M CPU`), 최대 체인, `View board`/`Show result` 복기 토글, `Easy` 승 시 원탭 `Try Hard` CTA 제공.
   - **사전 가설 Hc**: `난이도 곡선` **+1** (`1 → 2`).

- **가설 총 Δ**: **+8** (장부 **`10 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[3, 2, 2, 2, 2, 2, 2, 3]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`4.77 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.3 / 10`**, 개선폭 **`Δ ≥ +2.5`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `dots-and-boxes` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·`recordResult`·기존 엔진 export 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`GameDotsAndBoxes.tsx:93, 202`, `best:dots-and-boxes` `{w,l,d}` 및 `mergeRules.ts:54` `fieldsMax`), `recordResult` 호출 줄(`GameDotsAndBoxes.tsx:118` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/dotsandboxes/engine.ts` 기존 export 계약(`DEFAULT_DOTS`/`newGame`/`drawEdge`/`aiMove` 등) 및 기존 16건 테스트 호환, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 계약 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **엔진·컴포넌트 테스트 확장 및 2방향 오답 검사 선행 (`src/components/games/GameDotsAndBoxes.test.tsx`)**:
   - `engine.test.ts`에 `hard` AI 최단 체인 개방·더블크로스 판단·500판 대 `minChain` 우세 검증 테스트를 추가하고, 신규 `GameDotsAndBoxes.test.tsx`를 선행 작성해 새 단언(1행 `44px` HUD, 선 `≥44px` 확장 히트·난이도/크기/2P 토글, CPU 턴 중 키보드 포커스 유지·방향키/`R`·`Ctrl/Meta/Alt` 가드, 3면 위험/보너스 턴/체인 콤보, 직전 수 영구 마커·`reduced-motion` 유지, UX #8 2탭 리셋, `400ms` 오버레이 쉴드, `variant="draw"`, `View board`/`Show result`)이 main 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/checks/consistency.mjs --strict` 모순 0건, `GameDotsAndBoxes.tsx:132` 미사용 `completed` 경고 해소(빌드 경고 0), `dotsandboxes/engine.test.ts`·`GameDotsAndBoxes.test.tsx`·`strategyClaims.test.ts`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts` 통과 확인, UI·AI·모드가 바뀐 `/dots-and-boxes` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[d] dots-and-boxes` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `dotsandboxes/garden.ts` 전 상태 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`(WCAG **0실패**) + 색각 이중 부호화(아군/AI 구분 선 + 상자 내부 이니셜/문양 SVG + Machado Protan/Deutan/Tritan 전원 뚜렷한 구분) + 플랫 SVG + `360×740`·`360×780`·`390×844`·`1440×900` 4뷰포트 1행 `44px` 고정 HUD(`CLS 0`)·`0px` 폴드 클리핑·`boardStretchPx === 0px` + `node scripts/ux-audit.mjs` `/dots-and-boxes` `small: []`·`zoomInputs: []`·`noFeedback: []` + `AudioContext` 0누수 + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.3 / 10`** (`Δ ≥ +2.5`) · 장부 **`10/24 → ≥18/24`** 목표 검증.
