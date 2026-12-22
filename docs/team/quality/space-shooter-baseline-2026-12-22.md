# Space Shooter (`space-shooter`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`7bc8be352f0e8a47501ecf5a1d61debfb94d5b07`** (`7bc8be35` — 본 문서의 모든 소스 줄 번호와 실측 수치는 `7bc8be35` 기준)
> 캡처 경로: `docs/team/quality/space-shooter-before-2026-12-22/01.png` ~ `12.png` (12장) · 계측 로그 `docs/team/quality/space-shooter-before-2026-12-22/space-shooter-7bc8be35-before-log.json` (로컬 정적 빌드 `out/` · `?ref=qa` · `/api/**` 204 목 · `baseUrl: "static-out-bundle"`)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-23.md`)**: `space-shooter`는 최근 4일 지표에서 `12-20` **45위(`1명 / 1건`, 대상 100개)**, `12-21` **45위(`1명 / 1건`, 대상 100개)**, `12-22` **46위(`1명 / 1건`, 대상 100개)**, `12-23` **45위(`1명 / 1건`, 대상 90개)**를 기록했으며(`2026-12-23` 창 `2026-12-08 01:18 ~ 2026-12-22 01:18 UTC`, 표본 부족), 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과`·점수 등록 상위 표)**: 최근 4일 지표(`2026-12-20` ~ `2026-12-23`, 주간 외부 사람 `11→10→10→7명`, 점수 등록 상위 `slime-slide=5 · plop-landing=1`) 모두 상위 표 미등재(14일 누적 `1명 / 1건`).
- **기준값 판정**: `view 1`, `n = 1 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측·저장·리더보드 계약 확인 (저장·`recordFinish` 정상, `bestRef` 기준선 및 종료 타이틀 오표시 취약)**:
  - `src/components/GameRenderer.tsx:115, 218-219`가 `storageKey="best:space-shooter"`를 전달하고, `src/components/games/GameSpaceShooter.tsx:89-104`가 점수 경신 시마다 `localStorage.setItem(storageKey, String(s.score))`로 평문 양의 정수 최고점을 저장하며(`src/lib/auth/mergeRules.ts:10, 31, 39` `'space-shooter': 'max'`, `src/lib/leaderboard.ts:38, 92-94` `hasLeaderboard('space-shooter') === true`), 게임오버 시 `recordFinish(storageKey.replace(/^best:/, ''))`(`GameSpaceShooter.tsx:281-285`)를 호출해 `stats:space-shooter` (`{ plays, wins: 0 }`) 저장 및 `'finish'` 비콘(`src/lib/gameStats.ts:90-94`) 전송을 수행한다(`src/lib/games/gameMeta.ts:99, 196-198` `isEndless('space-shooter') === true`, `src/lib/gameStats.consistency.test.ts:20-44` 통과).
  - **부수 결함 (`bestRef` 실시간 덮어쓰기 및 패배 시 초록 `New best!`)**: `syncHud`(`:97-101`)가 매 킬마다 `bestRef.current`를 덮어써 첫 판에서는 `Score`와 `Best`가 실시간 동일 숫자로 함께 상승해 런 기준선이 사라지며, 적이 바닥에 닿아 `Lives 2`가 남은 채 패배(`08.png`)하거나 잔기 0 피격 패배(`12.png`) 시에도 `s.score >= bestRef.current`(`:283, 482-483`)만으로 `Game over` 맥락 없이 초록 **`New best!` + 컨페티**가 출력된다.

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성·안전장치·모션·엔진 프로브 요약 (`7bc8be35`, 프로덕션 `out/`)

- **자연 플레이 3판** (`naturalPlay`, 실 `Math.random`·실 `Date.now` · 100% 헤드리스 Playwright · `/space-shooter?ref=qa` · `/api/**` 204 목):

| 판 ID | 뷰포트·입력 | 첫 준비(`firstReadyMs`) | 최종 점수 | 웨이브 / 잔기 | `best:space-shooter` | `stats:space-shooter` | `played:all` | 모달 제목 / 요약 | 긴 프레임 (>50ms) | 콘솔 / 페이지 오류 |
|---|---|---:|---:|---|---|---|---|---|---|---|
| `nat-1-390-touch` | `390×844` 터치/드래그 | 348 ms | `440` | Wave 1 / Lives `2` (바닥 도달) | `"440"` | `{"plays":1,"wins":0}` | `["space-shooter"]` | `New best!` / `Score: 440 · Wave 1` | `0` | `0 / 0` |
| `nat-2-390-touch-retry` | `390×844` `Play again` 연전 | — *(게이트 스킵)* | `200` | Wave 1 / Lives `0` (피격) | `"440"` *(최고 유지)* | `{"plays":2,"wins":0}` | `["space-shooter"]` | `Game over` / `Score: 200 · Wave 1` | — | `0 / 0` |
| `nat-3-1440-desktop` | `1440×900` 키보드(`← →`+`Space`+`P`) | 353 ms | `400` | Wave 1 / Lives `0` (피격) | `"400"` | `{"plays":1,"wins":0}` | `["space-shooter"]` | `New best!` / `Score: 400 · Wave 1` | `0` | `0 / 0` |
| **요약** | 2뷰포트 3판 | 348~353 ms | **3/3 완주** | 피격·바닥 도달 검증 | 저장·유지 정상 | `plays 1→2` 정상 | 정상 | 종료 사유 누락·카피 충돌 | **0건** | **총 `0 / 0`** |

- **조작·접근성·안전장치·모션·엔진 프로브 (`360×740`, `360×780`, `390×844`, `1440×900` + 엔진 200시드)**:
  - **[치명] 모바일 교전 중 HUD 2행→3행 폭발 (`+42px` 수직 점프) · 보드 신장 (`+102px`/`+72px`) · 스티키 헤더 절단**:
    - `GameSpaceShooter.tsx:436-449`가 `GameShell`에 `compactHeader`를 쓰지 않아 진입 즉시 4뷰포트 모두 2행(`76px`)·2줄 `New Game`(`63×52px`)으로 렌더되며, `360`/`390`에서 점수가 3자리(`Score 210`/`370`)에 도달하면 스탯 바가 **3행(`118px`)으로 붕괴해 게임판이 손가락 아래로 `+42px` 급강하**한다(`02.png`, `05.png`, `07.png`, 플레이 후 `CLS`: `360×740` `0.0051`, `360×780` `0.0111`, `390×844` `0.0148`).
    - `GameOverlay`(`:480-492`)가 `compact`/`keepSeat` 미사용으로 `360`에서 `328→430px`(`+102px`), `390`에서 `358→430px`(`+72px`)으로 보드가 세로 신장(`08.png`)되고 컨페티가 카드 밖으로 이탈한다. `03.png`(`360×740`, `scrollY=180`)에서는 스티키 헤더가 `Score 240` HUD 상단을 직접 절단한다.
    - `GameSpaceShooter.tsx:438`의 `float: true`로 인해 `+20`/`+30`/`+40` 팝업이 `Score 440` 숫자 위를 직접 덮거나(`05.png`, `07.png`) 보드 슬랩 상단 경계 밖으로 유출·클리핑된다(`02.png`, `11.png`).
  - **[치명] `0-spin rAF` 전면 위반 & `prefers-reduced-motion: reduce` 잔여 애니메이션 (`reducedMotionAndZeroSpinRaf`, `390×844`)**:
    - `GameSpaceShooter.tsx:233-239, 312-313`이 `ready`·`paused`·`over`에서도 무조건 `draw()` + `requestAnimationFrame(frame)`을 매 프레임 무한 재호출해 `reducedMotion: 'reduce'`에서 2000ms당 **`ready = 241회` · `paused = 240회` · `over = 241회`**(`zeroSpinCompliant: false`) 공회전한다.
    - `float: true`(`:438`)가 `GameShell.tsx:44-52`의 `skipFloat`(`float === 'above'`) 조건을 우회해 `reduced-motion`에서도 `.anim-float` `+N` 스팬 **`14회` 렌더**, `New best!` 시 `GameOverlay.tsx:157` `<Confetti>` 캔버스 **`1개` 마운트**, 반대로 캔버스 스타필드는 정적 별까지 전부 소거(`:162-170`)되어 민무늬 검정 사각형이 된다.
  - **[치명] `400ms` 오버레이 쉴드 부재 · UX #8 무확인 초기화 · `window.blur` 미정지 · `▶ Play` 드래그 삼킴**:
    - **`400ms` 쉴드 실패 (`overlayShield400ms`)**: 게임오버 마운트 직후 **`earlyCheckMs: 41ms`** 클릭 시 `disabledAtMount: false`, `pointerEventsAtMount: "auto"`, **`clickPassedThroughImmediately: true`**로 즉시 새 판이 시작된다(`:480-492`).
    - **UX #8 확인 모달 실패 (`ux8MidGameReset`)**: 진행 중(`scoreBeforeNewGame: 220`) 헤더 `New Game` 1클릭 시 확인 대화상자 `0건`으로 즉시 `scoreAfterNewGame: 0` 초기화(`wipedWithoutConfirm: true`, `:333-346, 444`).
    - **`window.blur` 미정지 (`blurPause`)**: `GameSpaceShooter.tsx:76-85`와 `useGameGate.ts:44, 151-155`의 `onBlur`가 키만 비우고 일시정지하지 않아 `blur` 후에도 적과 탄환이 계속 진행(`pausedOnBlur: false`, `canvasKeptAnimatingAfterBlur: true`, `score 140 → 220`). 반면 `visibilitychange(hidden)`는 정상 일시정지(`pausedOnHidden: true`, `stayedPausedOnVisible: true`).
    - **`▶ Play` 버튼 위 드래그 시작 삼킴 (`dragOnPlayBtnSwallowed: true`)**: `GatePanel.tsx:61-89`의 `▶ Play` 버튼(`:74-86`)이 `z-10 pointer-events-auto`로 중앙 `PlayZone`(`zIndex: 3`) 위를 덮어, 안내(`"Drag to steer — holding fires"`)대로 중앙에서 드래그를 시작하면 `onClick`이 발화하지 않고 `PlayZone`에도 전달되지 않아 게임이 시작되지 않는다(`top12StartedGame: false`, `shipLaneStartedGame: true`).
  - **키보드 · 포커스 링 · 조작 카피 모순 · `ux-audit` (`390×844`)**:
    - `ux-audit` (`390×844`, 공식 `scripts/ux-audit.mjs` + 3상태 확장): `small: []`, `overlap: []`, `clipped: []`, `noFeedback: []`, `zoomInputs: []`, `overflowX: 0`, `touchNone: ["div 358x315"]`(`PlayZone` `top: 12%`..`100%`).
    - 헤더 버튼(`Mute`/`Pause`/`New Game`)·`GatePanel`(`▶ Play`/`▶ Resume`)은 `.btn-press` 120ms 전환 후 `focus-visible:ring-2` 표시(`06.png` `▶ Resume` 육안 확인, `P` 일시정지/카운트다운 재개 정상 `pausedByP: true, resumeFocused: true, countdownByP: true, resumedAfterCountdown: true`). 단 `canvas`는 `tabIndex: null`, **`A`/`D` 미지원**(`adKeysSupported: false`), `onKeyDown`(`:406-418`)에 **`ctrlKey`/`metaKey`/`altKey`/`isComposing`/`e.repeat` 수정자 가드 부재**(`ctrlArrowBypassedModifierGuard: true`), `Enter` 시작은 `e.target === document.body` 한정(`:414`).
    - 카피 충돌: GOAL 배너가 좌우 이동 전용 게임에 **`↑↓←→`**(상하 포함)을 오표기(`gameMeta.ts:99` `controls: ['arrows', 'tap']`), 모바일(`01`/`04`/`06.png`)에 `"Keys: ←\n→ move, Space fires, P pauses."`·`"Press P to resume"` 노출, 데스크톱(`09.png`)에 `"Tap or press ← → to launch"` 노출, 게임오버 모달 **`Play again`** vs 하단 힌트 **`Press New Game to play again.`**(`:430-433, 489-491`) 상호 모순.
  - **엔진 200시드 프로브 (`src/lib/games/spaceshooter/engine.ts:9-345`)**:
    - 480×480 논리 필드, 7×4=28기(`enemyPoints`: 40/30/20/10, 웨이브 완파 700점), `START_LIVES=3`, 속도 `0.9 → 1.68`(W1), `1.40`(W3), `1.91 → 3.56`(W5).
    - **피격 무적 프레임(i-frames) 0 (`hasInvulnerabilityFrames: false`, `:257-273`)**: 연속 2프레임 적탄 충돌 시 `3 → 2 → 1` 즉시 2목숨 소실(200시드 중 0.5초 내 연속 피격: 방치 `50회`, 활성 봇 `32회`). 방치 중앙값 `10.4초`(최소 `1.4초`, 최대 `36.5초`, 탄환 사망 `199/200`), 활성 봇 중앙값 `4,860점 / Wave 7 / 90.5초`(탄환 사망 `184`, 바닥 도달 `16`).
    - 4행 전원 동일 1-HP 실루엣(`drawInvader`, `GameSpaceShooter.tsx:522-538`), 피격 깜빡임·체력 1 위기 경고·웨이브 전환 배너/휴지 비트·방어 엄폐물(벙커)·보너스 UFO·파워업 전무.

- **결정적 장면 캡처 12장** (`docs/team/quality/space-shooter-before-2026-12-22/01.png` ~ `12.png`, `7bc8be35`, `IHDR`/`IDAT`/`IEND` 클린 청크 · `mtime 2026-12-22T00:00:00Z` · 12/12 SHA-256 일치 · 0바이트 없음 · 오류 0/0):

| 파일 | 뷰포트 (PNG 해상도 · 크기) | `scrollY` | HUD (`w×h` · 행 수) | 보드 (`w×h`) | 장면 설명 | SHA-256 |
|---|---|---:|---|---|---|---|
| `01.png` | `360×740` (`720×1480` · `229,110 B`) | `0` | `328×76` (2행, `New Game` 2줄) | `328×328` | 소형 모바일 콜드 로드 `ready` 게이트(블러 배경, GOAL `↑↓←→` 오표기, `←`/`→` 줄바꿈 분리) | `9f8013f52b8c65c72c7033b305f42a30e56d10cecb1e09beb87b63ab471b0c88` |
| `02.png` | `360×740` (`720×1480` · `192,215 B`) | `0` | `328×118` (**3행, `+42px` 점프**) | `328×328` | 소형 모바일 교전 중(`Score 210`, HUD 3단 리플로우, `+20` 상단 유출, 레이저·적탄) | `be6754863340091891a2da6361b7422136d901504e45b00b3776eedd63792831` |
| `03.png` | `360×740` (`720×1480` · `223,197 B`) | `180` | 스티키 헤더 침범·절단 | `328×328` | 소형 모바일 하단 스크롤(스티키 헤더가 `Score 240` HUD 상단 침범·절단, `PLAY NEXT`) | `3bd9fc6c537e41f2d69d84a3757cea7e00a79ef42e07fa2ef2a021ebf7f64715` |
| `04.png` | `390×844` (`780×1688` · `281,582 B`) | `0` | `358×76` (2행, `New Game` 2줄) | `358×358` | 표준 모바일 콜드 로드 `ready` 게이트(크림 정원 속 다크 남보라 슬랩 `14.06:1`, 3D `🔊`) | `3f4d60844f78ec0c26fac240b2f17d107f4204ab7704cf6904b6e977647f0efa` |
| `05.png` | `390×844` (`780×1688` · `197,776 B`) | `0` | `358×118` (**3행, `+42px` 점프**) | `358×358` | 표준 모바일 교전·폭발(`Score 370`, HUD 3단 리플로우, `+40`/`+20` 중첩, OS 3D `⏸`/`🔊`) | `016c8f60c18f102b167b3890f557148644dfb81f8f8cb64238d9c4750be8b354` |
| `06.png` | `390×844` (`780×1688` · `223,207 B`) | `0` | `358×118` (3행) | `358×358` | 표준 모바일 일시정지(`Paused`, 모바일에 키보드 전용 `Press P to resume` 노출, `▶ Resume` 포커스 링) | `55fafbad7e0b28eb8bdda16b6e752e977d4c45cd3884f56819f3cdd214612bcc` |
| `07.png` | `390×844` (`780×1688` · `179,129 B`) | `0` | `358×118` (3행) | `358×358` | 표준 모바일 피격/위기(`Lives 2`, `+30` 팝업이 `Score 440` 직접 덮음, 피격/위기 연출 부재) | `ebb008b583ce003a3a0a5ed836fa3818d1cf234de3933bd1c21f811fa21539ec` |
| `08.png` | `390×844` (`780×1688` · `216,476 B`) | `0` | `358×118` (3행) | `358×430` (**`stretch +72px`**) | 표준 모바일 게임오버(`Lives 2` 패배인데 사유 없이 초록 `New best!`+컨페티 이탈, 모순 카피) | `af40d9f0b24676d1c73b6f963418ca0af757f5f3a12f14356f33895f7eccda3f` |
| `09.png` | `1440×900` (`1440×900` · `139,094 B`) | `0` | `400×76` (2행, `New Game` 2줄) | `400×400` | 데스크톱 콜드 로드 `ready` 게이트(데스크톱도 2행 HUD·2줄 `New Game`, 좌우 남보라 여백, `Tap` 안내) | `4503a63df783386b9e59c7482901f3c2036b0c35ea54190c4c14167a9a518165` |
| `10.png` | `1440×900` (`1440×900` · `125,527 B`) | `0` | `400×76` (2행) | `400×400` | 데스크톱 키보드 전투(`Score 400`, `Lives 1` 무경고, 4행 동일 실루엣 적·극소 알약 탄환) | `a91e57f7d9c3f81663d1a3f74f5d5322a893e89cfa327bcbe65e49ef6dfc27ae` |
| `11.png` | `1440×900` (`1440×900` · `125,655 B`) | `0` | `400×76` (2행) | `400×400` | 데스크톱 교전 중(`Score 270`, `Lives 3`, `+20` 상단 카드 테두리 클리핑, 폭발 파티클) | `3f91932af1fce825d0edf968ca61b872b056908ca81d692bb8befff6578d3667` |
| `12.png` | `1440×900` (`1440×900` · `135,581 B`) | `0` | `400×76` (2행) | `400×400` (`stretch 0px`) | 데스크톱 게임오버(`Lives 0` 패배인데 초록 `New best!`+컨페티, `Play again` vs `Press New Game` 모순) | `8829549927be6d9a56471306cea92d81d4e885f4c1ea45dc591613582f28552b` |

- **레이아웃·SSR `loadingBox`·WCAG 2.1 + Machado CVD 실측 (`7bc8be35`, `space-shooter-7bc8be35-before-log.json` 기준)**:
  - **4뷰포트 레이아웃·CLS·HUD·보드 신장 (`overflowX = 0`, `foldClipPx = 0`, `overlayPanelOverflowPx = 0`, 오류 `0/0` 전 구간)**:
    - `360×740` (`firstReadyMs: 383`, 콜드 `CLS: 0`, 플레이 후 **`CLS: 0.0051`**): SSR `loadingBox` `473.6px`, HUD `328×76`(2행) → 교전 중 **`328×118`(3행, `+42px` 점프)**, `New Game` `63×52`(2줄), 보드 `328×328 → 328×430` (**`boardStretchPx: +102px`**).
    - `360×780` (`firstReadyMs: 360`, 콜드 `CLS: 0`, 플레이 후 **`CLS: 0.0111`**): HUD `328×76`(2행) → **`328×118`(3행, `+42px` 점프)**, 보드 `328×328 → 328×430` (**`boardStretchPx: +102px`**).
    - `390×844` (`firstReadyMs: 357`, 콜드 `CLS: 0`, 플레이 후 **`CLS: 0.0148`**): SSR `loadingBox` `494.4px`, HUD `358×76`(2행) → **`358×118`(3행, `+42px` 점프)**, 보드 `358×358 → 358×430` (**`boardStretchPx: +72px`**).
    - `1440×900` (`firstReadyMs: 357`, 콜드 `CLS: 0`, 플레이 후 `CLS: 0.0004`): SSR `loadingBox` `520px`, HUD `400×76`(2행, `New Game` `63×52` 2줄, `hudJumpPx: 0px`), 보드 `400×400 → 400×400` (`boardStretchPx: 0px`).
  - **WCAG 2.1 + Machado (2009) CVD 전수 감사 (`27쌍` 검사 — 일반 시력 `6/27` FAIL · CVD 포함 `7/27` FAIL)**:
    - **세계관 단절**: 밤 정원 슬랩 `#2e2342` vs 크림 정원 바탕 `#fffaf0` = **`14.06:1`** (`P 13.94 / D 14.11 / T 13.84`).
    - **실패 7쌍 (구조 비텍스트 5건 + 비활성 Submit 1건 + Row 0 인베이더 눈 Protan 1건)**:

| 대상 쌍 | 유형 (기준) | 색 (`fg` / `bg`) | Normal / Protan / Deutan / Tritan | 판정 |
|---|---|---|---|---|
| `struct:hud-pill-bg-vs-slab` · `struct:board-wrap-vs-slab` | non-text (`3.0`) | `#2e2342` / `#2e2342` | **`1.00 / 1.00 / 1.00 / 1.00`** | 전 유형 FAIL |
| `struct:hud-pill-border-vs-slab` | non-text (`3.0`) | `#514567` / `#2e2342` | **`1.67 / 1.66 / 1.67 / 1.67`** | 전 유형 FAIL |
| `struct:canvas-top-vs-slab` · `struct:canvas-bot-vs-slab` | non-text (`3.0`) | `#1e162f`/`#2e2342` · `#110e1e`/`#241c4a` | **`1.19 / 1.19 / 1.19 / 1.19`** · **`1.21 / 1.23 / 1.21 / 1.23`** | 전 유형 FAIL |
| `overlay:submit-disabled-vs-accent` | text (`4.5`) | `#231d33` / `#796ba0` | **`3.44 / 3.46 / 3.43 / 3.47`** | 전 유형 FAIL |
| `canvas:invader-eye-vs-row0` | non-text (`3.0`) | `#6c1e52` / `#f042b6` | `3.17` / **`2.80`** / `3.38` / `3.19` | Protan FAIL |

    - **캔버스 엔티티 7종(21쌍) Machado CVD 충돌 (동일 실루엣 적 + 동일 직사각 알약 탄환)**:
      - **치명 충돌 (`ΔE76 < 15`, 4쌍)**: `row2_cyan_20pt (#42c9f0)` ↔ `player_bullet (#7dd3fc)` (**Normal `10.1` · Protan `4.4` · Deutan `6.2` · Tritan `3.9`**), `row3_green_10pt (#42f05f)` ↔ `player_ship (#5eead4)` (**Tritan `8.1`**), `player_ship (#5eead4)` ↔ `player_bullet (#7dd3fc)` (**Tritan `10.6`**), `row2_cyan_20pt (#42c9f0)` ↔ `player_ship (#5eead4)` (**Tritan `11.0`**).
      - **주의 충돌 (`ΔE76 < 25`, 핵심 위험 쌍)**: **`player_ship (#5eead4)` ↔ `enemy_bullet (#fca5a5)`** (**Protan `15.8` · Deutan `21.6`**), `row2_cyan` ↔ `row3_green` (`Tritan 16.4`), `row0_magenta` ↔ `row2_cyan` (`Deutan 20.6`).
    - **통과 항목 (20/27)**: HUD 라벨(`8.39:1`)·값(`7.98:1`), `New Game`/`▶ Play`(`9.54:1`), 힌트(`8.99:1`), 게이트 제목(`15.58:1`)·안내(`9.82/9.60:1`), 오버레이 제목(`7.52/8.77:1`)·부제(`8.47:1`)·Next(`10.06:1`)·목표(`10.82:1`), 적 4행(`3.10~12.01:1`)·함선(`12.87:1`)·아군탄(`10.91:1`)·적탄(`9.58:1`) vs 캔버스 배경.

- **코드 핵심 줄 번호 (`git show 7bc8be35:<path>`, Before 커밋 `7bc8be35` 기준) 및 카피·자동 게이트 대조**:
  - 저장·병합·계측·메타·리더보드: `src/components/GameRenderer.tsx:115, 218-219`, `src/components/games/GameSpaceShooter.tsx:89-104, 281-285` (`best:space-shooter` 저장·`recordFinish` 정상), `src/lib/auth/mergeRules.ts:10, 31, 39` (`max`), `src/lib/leaderboard.ts:38, 92-94` (`hasLeaderboard === true`), `src/lib/games/gameMeta.ts:99, 196-198` (`isEndless === true`, `controls: ['arrows', 'tap']`), `src/lib/gameStats.ts:90-94`, `src/lib/gameStats.consistency.test.ts:20-44`.
  - 엔진·UI 결함 지점: `src/lib/games/spaceshooter/engine.ts:9-51` (상수 `FIELD_W=480`, `ENEMY_COLS=7`, `ENEMY_ROWS=4`, `ENEMY_SPEED=0.9`, `START_LIVES=3`), `:105-148` (`enemyPoints`·`buildEnemies`·`newGame`·`formationSpeed`), `:257-330` (적탄 충돌 i-frames 0 `:257-273`, 생명 소진 `:275-291`, 바닥 도달 `:293-310`, 웨이브 즉시 재생성 `:312-330`); `src/components/games/GameSpaceShooter.tsx:47-49` (`rowHue`), `:58` (`useGameSound()` `warm` 미수신), `:76-85` (`useGameGate` `onBlur` 미정지 `:84`), `:89-104` (`syncHud` 실시간 `bestRef` 덮어쓰기 `:97-101`), `:162-170` (`reduced-motion` 스타필드 완전 소거), `:229-316` (`frame` `ready`/`paused`/`over` rAF 무한 공회전 `:233-239, 312-313`, 사운드 `warm()` 부재 `:58, 266-285`, 패배 시 `setIsBest` `:283`), `:333-346` (`restart` UX #8 무확인), `:378-402` (포인터 드래그), `:405-428` (`onKeyDown` `A`/`D` 미지원·수정자 가드 부재·`Enter` `document.body` 한정), `:430-433` (`Press New Game to play again.` 모순 힌트), `:436-449` (`GameShell` `compactHeader` 미사용·`float: true` `:438`), `:462-479` (`PlayZone`·`GatePanel` `passThrough` 위 `▶ Play` 드래그 삼킴·모바일 키보드 문구), `:480-492` (`GameOverlay tone="neon"` 비-`compact`/비-`keepSeat`·`400ms` 쉴드 부재·`New best!` 혼선), `:507-538` (`drawShip`·단일 실루엣 `drawInvader`); `src/components/game-shell/GameShell.tsx:44-52, 95-107, 137-214`, `src/components/game-shell/GameOverlay.tsx:92-116, 157`, `src/components/game-shell/GatePanel.tsx:61-89, 98-117`, `src/components/game-shell/GameButton.tsx:9-10, 20-31`, `src/lib/useGameGate.ts:44, 151-155`, `src/lib/sound/useGameSound.ts:18, 159-184`, `src/lib/games/gardenRollout.ts:142-155, 214-275`, `src/lib/games/loadingBox.ts:57`, `src/lib/games/registry.ts:50, 1104-1130`, `src/lib/games/gameIntros.ts:83-84`, `src/lib/games/objectives.ts:36`, `src/lib/games/collections.ts:140`.
  - **카피 ↔ 코드 대조 (`consistency.mjs --strict` 모순 0)**: `registry.ts:1104-1130`·`gameIntros.ts:83-84`·`objectives.ts:36`의 7×4=28기·행별 40/30/20/10(웨이브 700점)·3목숨·최전열 발사·가속 곡선 규칙은 엔진과 일치하나, UI 내부에서 GOAL `↑↓←→`(상하 미사용)·모바일 `Press P to resume`·모달 `Play again` vs 하단 `Press New Game to play again.` 불일치가 존재한다.
  - **자동 게이트 현황 (`7bc8be35`)**: `vitest` 6파일 **161/161 통과**(`spaceshooter/engine.test.ts` 17, `arcadeGate.test.tsx` 12, `gameStats.consistency.test.ts` 111, `gardenRollout.test.ts` 5, `mergeRules.test.ts` 8, `loadingBox.test.ts` 8 — 단 전용 `GameSpaceShooter.test.tsx` 부재), `pnpm build` 성공(`325/325`쪽, Space Shooter 경고 0), `node scripts/check-routes.mjs` (118게임+54허브 OK), `pnpm check:consistency --strict` **`게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`**. `e2e/smoke.spec.ts:704-707, 1759, 1777`는 캔버스 가시성과 게이트 기본만 확인하므로 교전 중 HUD `+42px` 3행 붕괴·보드 `+102px`/`+72px` 신장·`0-spin rAF` 위반(`240~241회/2s`)·`400ms` 쉴드·UX #8·`blur` 미정지·`▶ Play` 드래그 삼킴·i-frames 0·WCAG/CVD 7/27 실패·CVD 충돌을 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`ss-blind-1-1222`, `ss-blind-2-1222`, `ss-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들, PNG `IHDR`/`IDAT`/`IEND` 클린 청크·`mtime 2026-12-22T00:00:00Z` 통일, 12/12 SHA-256 일치)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 블라인드 8축 원점수 *(첫인상·조작·피드백·모바일UX·가독성·깊이재미·마무리안정성·브랜드)* | 8축 합계(/24) |
|---|---:|---|---|---:|
| `ss-blind-1-1222` | **3.4** | 출시 불가 | `[1, 1, 1, 0, 1, 1, 0, 1]` *(모바일UX·마무리안정성 `0/3`)* | 6 |
| `ss-blind-2-1222` | **3.2** | 출시 불가 | `[1, 1, 1, 0, 1, 1, 0, 1]` *(모바일UX·마무리안정성 `0/3`)* | 6 |
| `ss-blind-3-1222` | **2.8** | 출시 불가 | `[1, 1, 1, 0, 1, 1, 1, 0]` *(모바일UX·브랜드 `0/3`)* | 6 |
| **집계** | **평균 `3.13` · 중앙값 `3.20` · 편차 `0.6 ≤ 2.0` (3/3 만장일치 출시 불가)** | **출시 불가** | **블라인드 8축 중앙값 `[1, 1, 1, 0, 1, 1, 0, 1]`** | **항목별 중앙값 합계 `6 / 24`** *(3인 전원 동일 `6 / 24`)* |

- **3인 개별 핵심 지적 요약**:
  - **`ss-blind-1-1222` (`3.4 / 10.0`, `[1,1,1,0,1,1,0,1]` = `6/24`)**: `Lives 2` 잔존 종료에 `Game Over` 사유 없이 초록 `New best!`+컨페티 누출(`08/12.png`, 안정성·상태 `0/3`), 교전 중 HUD 3단 리플로우·`+20/+30/+40` 점수 덮음·스티키 헤더 `Score 240` 절단(`03/05/07.png`, 모바일UX `0/3`), GOAL `↑↓←→` 거짓 안내·모바일 `Press P`, 아군/적 극소 알약 탄환 혼동·단일 스프라이트 적·`Lives 1` 무경고(`10.png`).
  - **`ss-blind-2-1222` (`3.2 / 10.0`, `[1,1,1,0,1,1,0,1]` = `6/24`)**: 모바일 HUD 2단→3단 점프(CLS)+스티키 헤더 `Score 240` 절단(`03.png`, 모바일UX `0/3`), `Lives 2` 잔존 종료 시 사유 없이 초록 `New best!`+컨페티(`08/12.png`, 안정성·상태 `0/3`), `+30` 팝업 `Score 440` 덮음(`07.png`)·상단 유출(`02/11.png`), 하단 밀착 기체 엄지 가림·GOAL `↑↓←→` 오표기·모바일 `Press P`, 4줄 동일 실루엣 적·극소 탄환·`Lives 1` 무경고(`10.png`).
  - **`ss-blind-3-1222` (`2.8 / 10.0`, `[1,1,1,0,1,1,1,0]` = `6/24`)**: 1978년 원조보다 빈약한 1종 색놀이 프로토타입 위 치명적 모바일 스크롤·HUD 붕괴·상태 불일치·접근성 결함·GOAL `↑↓←→` 오기 및 3중 조작 중복·다크 네온 브랜드 단절(`0/3`).
- **3인 공통 치명 결함 TOP 5**:
  1. **[치명] 모바일 HUD 3단 폭발·스크롤 절단·보드 신장 (`모바일 390` 3/3 만장일치 `0/3`)**: 교전 중 3자리 점수에서 HUD가 2행(`76px`)→3행(`118px`, `+42px` 점프)으로 붕괴하고(`02/05/07.png`), `+20/+30/+40` 플로트가 점수를 덮거나 상단 유출되며, `03.png` 스티키 헤더가 `Score 240`을 절단하고, `08.png` 게임오버 시 보드가 `+72px`(`360` `+102px`) 신장되며 하단 밀착 기체가 엄지에 가린다.
  2. **[치명] 패배 상태 불일치 (`다시 하고 싶음` / 안정성·마무리 중앙값 `0/3`)**: 적이 바닥에 닿아 `Lives 2` 남은 종료(`08.png`)나 잔기 0 패배(`12.png`) 모두 종료 사유·`Game Over` 제목 없이 초록 `New best!`+컨페티 이탈을 표시하고, 모달 `Play again`과 하단 `Press New Game to play again.`이 충돌한다.
  3. **[치명] 1종 색놀이 프로토타입·탄환/위기 시인성 결함 & 브랜드 단절**: 4행 전원이 동일 `drawInvader` 실루엣이고 아군/적 탄환이 극소 직사각 알약으로 CVD 충돌(`row2_cyan ↔ player_bullet` `ΔE 3.9~10.1`, `ship ↔ enemy_bullet` Protan `15.8`)을 일으키며 `Lives 1` 위기 경고(`10.png`)·엄폐물·보너스 타깃이 전무하고, 크림 정원 위 다크 남보라 슬랩(`14.06:1`)·OS 3D 이모지(`⏸`/`🔊`)가 세계관을 단절한다.
  4. **[치명] 거짓/중복 조작 안내 & 모바일 키보드 카피 누출**: GOAL 배너 `↑↓←→`(상하 미사용) 오표기, `←`/`→` 줄바꿈 분리, 모바일 `Press P to resume` 및 키보드 안내 중복, 데스크톱 `Tap` 안내 잔존.
  5. **[치명] 런타임 안전장치·성능·엔진 결함**: `0-spin rAF` 전면 위반(`ready/paused/over` `240~241회/2s`) + `reduced-motion` `+N` 14회/`<Confetti>` 잔존, `400ms` 쉴드 부재(`41ms` 관통), UX #8 무확인 리셋, `window.blur` 미정지, `▶ Play` 드래그 삼킴, `A`/`D` 미지원·수정자 가드 부재, 엔진 피격 무적 프레임 0(0.5초 내 연속 피격 32~50회/200시드).

---

## 4. 장부 8항목 기준 채점 — 항목별 중앙값 합계 `6 / 24` *(3인 전원 동일 `6 / 24`)*

> ※ 블라인드 8축 중앙값 `[1, 1, 1, 0, 1, 1, 0, 1]`(`첫인상 1, 조작 1, 피드백 1, 모바일UX 0, 가독성 1, 깊이·재미 1, 마무리·안정성 0, 브랜드 1`, 합계 `6/24`)을 장부 8개 열(`첫 10초 | 조작감 | 손맛(피드백·사운드) | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관`)에 1:1 의미 대응시켜 **`[1, 1, 1, 1, 1, 0, 0, 1]` = `6 / 24`**로 기록한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`7bc8be35`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `348~383ms`·콜드 `CLS 0`·슈팅 의도는 파악되나, 진입 즉시 4뷰포트 모두 2행 `76px` HUD·2줄 `New Game`(`63×52px`), 블러 뭉개진 초기 보드, GOAL `↑↓←→` 오표기, 3중 조작 카피 중복 및 `←`/`→` 줄바꿈 분리가 노출됨 (블라인드 3/3 전원 `1`). |
| 2. 조작감 | **1** | 드래그/키보드 이동·사격·`P` 일시정지·`PlayZone` 상단 12% 스크롤 띠(`ux-audit small=[]`)는 동작하나, `▶ Play` 위 드래그 시작 삼킴(`dragOnPlayBtnSwallowed: true`), 하단 밀착 기체 엄지 가림, `400ms` 쉴드 부재(`41ms` 관통), UX #8 1클릭 무확인 초기화, `window.blur` 미정지, `A`/`D` 미지원·`keydown` 수정자 가드 부재(`Ctrl+ArrowRight` 발동) (블라인드 3/3 전원 `1`). |
| 3. 손맛(피드백·사운드) | **1** | WebAudio 6종(`flip`/`move`/`eat`/`merge`/`lose`/`win`)과 폭발 파티클·화면 흔들림은 있으나, 피격 무적 프레임/깜빡임 0(0.5초 내 연속 피격 32~50회), `Lives 1` 위기 경고 부재(`10.png`), 웨이브 전환 연출 0, `0-spin rAF` 전면 위반(`240~241회/2s`) 및 `reduced-motion` `.anim-float` 14회·`<Confetti>` 1개 잔존·정적 별 소거 (블라인드 3/3 전원 `1`). |
| 4. 읽기 쉬움 | **1** | 활성 HUD/오버레이 텍스트(`7.52~15.58:1`)는 통과하나 **WCAG/Machado CVD `7/27` FAIL**(구조 비텍스트 5건 `1.00~1.67:1`, 비활성 `Submit` `3.44:1`, Row 0 인베이더 눈 Protan `2.80:1`), 4행 동일 실루엣 + 극소 탄환 CVD 충돌(`row2_cyan ↔ player_bullet` `ΔE 3.9~10.1`, `ship ↔ enemy_bullet` Protan `15.8`), `+20/+30/+40` 점수 덮음·유출(`02/05/07/11.png`), GOAL `↑↓←→`·모바일 `Press P`·`Play again`/`New Game` 모순 (블라인드 3/3 전원 `1`). |
| 5. 난이도 곡선 | **1** | 28기 7×4 포메이션과 웨이브(+28%)·잔여 수(최대 ×1.9) 이중 가속 곡선(`engine.ts:143-148`)은 존재하나, 4행 모두 1-HP 동일 행동·동일 실루엣이며 방어 엄폐물(벙커)·보너스 UFO·특수 패턴·웨이브 전환 휴지 비트가 전무해 1978년 원조보다 얕음 (블라인드 3/3 전원 `1`). |
| 6. 다시 하고 싶음 | **0** | 자연 3판 완주 오류 `0/0`·`best:space-shooter`·`recordFinish`→`stats:space-shooter`(`plays 1→2`)·리더보드 연동은 정상이나, **`Lives 2` 바닥 도달 패배(`08.png`)·`Lives 0` 패배(`12.png`) 모두 종료 사유와 `Game Over` 없이 초록 `New best!`+컨페티 이탈**을 출력해 상태 정합성이 붕괴되고 `bestRef` 실시간 덮어쓰기·모순 힌트·복기/공유 부재가 잔존함 (블라인드 `0·0·1`, 중앙값 `0`). |
| 7. 모바일 390 | **0** | **`360`/`390` 교전 중 3자리 점수에서 HUD 2행(`76px`)→3행(`118px`, `+42px` 급강하, `CLS 0.0051~0.0148`)**, `03.png` 스티키 헤더 `Score 240` 절단, `08.png` 게임오버 보드 **`+72px`(`360` `+102px`) 강제 신장**, `+20/+30/+40` 점수 덮음·유출, 하단 밀착 기체 엄지 가림, 모바일 `Press P to resume` 노출 (블라인드 3/3 만장일치 `0`). |
| 8. 세계관 | **1** | 바깥 R7f 크림 정원 틀만 적용되고 **`GARDEN_PAPER_BOARD` 미편입**: 다크 남보라 슬랩(`14.06:1`)·좌우 광활한 빈 여백(`09.png`)·1종 단색 인베이더 색놀이·OS 3D 이모지(`⏸`/`🔊`)·`GameOverlay tone="neon"`으로 정원 세계관과 불협화음 (블라인드 `1·1·0`, 중앙값 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, `6 → 18 / 24`, 저장 키·공용 셸 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:space-shooter` 평문 양의 정수 `'max'`, `mergeRules.ts:31`, `recordFinish('space-shooter')` → `stats:space-shooter`, `leaderboard.ts:38`), `src/lib/games/spaceshooter/engine.ts` 기존 export 계약(`FIELD_W`, `FIELD_H`, `ENEMY_COLS`, `ENEMY_ROWS`, `ENEMY_W`, `ENEMY_H`, `ENEMY_SPEED`, `ENEMY_DROP`, `PLAYER_W`, `PLAYER_H`, `PLAYER_Y`, `PLAYER_CY`, `PLAYER_SPEED`, `BULLET_W`, `BULLET_H`, `BULLET_SPEED`, `ENEMY_BULLET_W`, `ENEMY_BULLET_H`, `ENEMY_BULLET_SPEED`, `FIRE_COOLDOWN`, `MAX_PLAYER_BULLETS`, `MAX_ENEMY_BULLETS`, `ENEMY_FIRE_CHANCE`, `START_LIVES`, `enemyPoints`, `buildEnemies`, `newGame`, `formationSpeed`, `step` 및 `engine.test.ts` 17건·`arcadeGate.test.tsx` 12건 호환), `RULES.md`, `package.json`, `e2e/` 기존 테스트에는 파괴적 변경이 없다. 새 `localStorage` 키는 **0개**다.

1. **[Ha] 정원 종이 액자(`GARDEN_PAPER_BOARD` + `spaceshooter/garden.ts`) · 4행별 고유 실루엣(40/30/20/10pt) + 색각 이중부호화 탄환(아군 화살/별빛 볼트 vs 적 지그재그 스파이크) WCAG 2.1 + Machado CVD `0`실패 · 1행 `44px` 고정 HUD(`compactHeader` + `newGameVariant="ghost"`) · 하단 엄지 조종 레일 · `GameOverlay tone="cozy" compact keepSeat` 보드 신장 `0px` · 카피/GOAL 정합**
   - **코드 근거**: `gardenRollout.ts:149, 214-275` (다크 슬랩 `14.06:1`), `GameSpaceShooter.tsx:47-49, 430-495, 507-538`, `loadingBox.ts:57`, `gameMeta.ts:99` (4뷰포트 2행→모바일 3행 `+42px` HUD 폭발, `360`/`390` 보드 `+102px`/`+72px` 신장, `+N` 점수 덮음·유출, WCAG/CVD `7/27` FAIL, 4행 동일 실루엣 + `row2_cyan ↔ player_bullet` `ΔE 3.9~10.1`·`ship ↔ enemy_bullet` Protan `15.8` 충돌, 하단 밀착 기체 엄지 가림, OS 3D `⏸`/`🔊`, GOAL `↑↓←→`·모바일 `Press P`·`Play again`/`New Game` 모순).
   - **수정 내용**: ① `space-shooter`를 `GARDEN_PAPER_BOARD` 크림 종이 정원 판(따뜻한 밤하늘 정원 전망대 캔버스 액자 + 크림 종이 HUD/하단 조종 레일)으로 편입하고 `src/lib/games/spaceshooter/garden.ts`에 **4행별 고유 형태(왕관형 40pt·날개형 30pt·갑각형 20pt·정찰형 10pt) + 아군/적 탄환 형태 분리 + 잔기 하트/방패 표시 + 플랫 SVG 음소거·일시정지**로 **WCAG 2.1 + Machado CVD `0`실패 · 전 쌍 `ΔE ≥ 25`** 달성, ② `GameShell compactHeader readableLabels newGameVariant="ghost"` + `loadingBox.ts:57` 재정합으로 **4뷰포트 전 상태(0~99,999점) 1행 `44px` 고정 HUD · `hudJumpPx === 0px` · `CLS 0` · `foldClipPx === 0px`**, ③ 캔버스 아래 독립 엄지 슬라이드 레일(`touch-action: none`, 기체 가림 0) + `GameOverlay tone="cozy" compact keepSeat quietNext`로 **`360`/`390` `boardStretchPx === 0px`** 및 모바일/데스크톱 반응형 조작 안내(`Press P` 데스크톱 한정, GOAL `← →` 정합) 구현.
   - **사전 가설 Ha**: `세계관` **+2** (`1 → 3`) · `모바일 390` **+2** (`0 → 2`) · `읽기 쉬움` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`).

2. **[Hb] `0-spin rAF`(`ready`/`paused`/`over` 0회) · `reduced-motion` `float="above"` & 정적 별 보존 & `0`-잔상 · `400ms` 오버레이 쉴드 · UX #8 확인 모달 · `window.blur` 일시정지 · `▶ Play` 드래그 삼킴 해소 · `A`/`D`+수정자/`e.repeat` 가드 · 피격 무적 프레임(i-frames) & 피격/체력 1 위기 연출 & `warm()` 사운드**
   - **코드 근거**: `GameSpaceShooter.tsx:76-85, 162-170, 229-316, 333-346, 378-428, 438, 471-492`, `engine.ts:257-273`, `useGameGate.ts:44, 151-155`, `GatePanel.tsx:61-89` (`ready/paused/over` `240~241회/2s` rAF 공회전, `reduced-motion` `.anim-float` 14회·`<Confetti>` 1개·정적 별 소거, `earlyCheckMs 41ms` 쉴드 관통, UX #8 무확인 리셋, `window.blur` 미정지, `dragOnPlayBtnSwallowed: true`, `A`/`D` 미지원·`Ctrl+ArrowRight` 발동, i-frames 0).
   - **수정 내용**: ① `ready`/`paused`/`over` 상태에서는 정지 1프레임 렌더 후 `requestAnimationFrame`을 중단해 **`0-spin rAF`(`0 calls / 2000ms`)**를 달성하고, `reduced-motion`에서는 정적 별자리를 유지하면서 `float="above"` 전환·`<Confetti>`·화면 흔들림·파티클을 완전 정지, ② `window.blur` 시 자동 일시정지 + 입력 초기화, **`400ms` 오버레이 쉴드**, 진행 중 `New Game` **UX #8 2탭 확인**, `▶ Play` 포인터드래그 관통 시작, `A`/`D` + `←`/`→` + `Ctrl`/`Meta`/`Alt`/`isComposing`/`e.repeat` 가드 및 `canvas` 키보드 접근성 확보, ③ 피격 후 짧은 무적 보호(i-frames, 기존 `engine.ts` 순수 테스트 호환 유지) + 함선 깜빡임/타격 플래시 + `Lives === 1` 위험 테두리/배지 + `warm()` 사운드 프리워밍 적용.
   - **사전 가설 Hb**: `조작감` **+2** (`1 → 3`) · `손맛(피드백·사운드)` **+1** (`1 → 2`).

3. **[Hc] 종료 사유·`Game Over` vs `New Best!` 명확 분리 · `runStartBest` 정확한 신기록 판정 · 웨이브 전환 배너/휴지 비트 · 전술 깊이 보강(위험 경계선·방어 쉴드/웨이브 보너스 안내) · 결과 요약(`View board`·공유)**
   - **코드 근거**: `GameSpaceShooter.tsx:89-104, 277-285, 480-492`, `engine.ts:275-330` (`Lives 2` 바닥 도달·`Lives 0` 패배 시 초록 `New best!` 혼선, `bestRef` 실시간 덮어쓰기, 웨이브 즉시 텔레포트 재생성, 종료 사유·복기·공유 부재).
   - **수정 내용**: ① 종료 모달에 패배 사유(`Out of lives` / `Aliens reached your line`)와 명확한 **`Game Over`** 헤드라인을 항상 표시하고, 런 시작 기준선 `runStartBest`를 초과한 경우 별도 **`New Best!`** 배지로 분리해 상태 혼선을 근절, ② 웨이브 완파 시 짧은 `Wave N Clear` 전환 비트(및 하단 위험 경계선·진행도 표시)로 리듬과 긴장 곡선을 보강(기존 `engine.ts` 7×4·700점·3목숨 규칙 및 `consistency --strict` 0모순 유지), ③ 종료 모달에 최종 점수·도달 웨이브·격추 수·`View board` 복기·텍스트 결과 공유를 제공(새 `localStorage` 키 0).
   - **사전 가설 Hc**: `난이도 곡선` **+1** (`1 → 2`) · `다시 하고 싶음` **+2** (`0 → 2`).

- **가설 총 Δ**: **+12** (장부 **`6 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[2, 3, 2, 2, 2, 2, 2, 3]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`3.13 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.2 / 10`**, 개선폭 **`Δ ≥ +4.0`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `space-shooter` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·기존 엔진 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:space-shooter` 평문 양의 정수 `'max'`, `mergeRules.ts:31`, `recordFinish('space-shooter')` → `stats:space-shooter`, `leaderboard.ts:38`), `src/lib/games/spaceshooter/engine.ts` 기존 export 시그니처 및 `engine.test.ts` 17건·`arcadeGate.test.tsx` 12건 호환, `RULES.md`, `package.json`, `e2e/` 기존 테스트 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트·팔레트 테스트 신설 선행 (`src/components/games/GameSpaceShooter.test.tsx`, `src/lib/games/spaceshooter/garden.test.ts`)**:
   - 부재한 `GameSpaceShooter.test.tsx`와 `spaceshooter/garden.test.ts`를 선행 작성해 `0-spin rAF`(`ready`/`paused`/`over` 0회), `reduced-motion` `float="above"` & 정적 별 & `0`-잔상, `400ms` 쉴드, UX #8 확인 모달, `window.blur` 일시정지, `▶ Play` 드래그 시작 관통, `A`/`D` 및 수정자/`e.repeat` 가드, `runStartBest` 기준 정확한 `Game Over` + `New Best!` 분리·종료 사유 표기, 피격 i-frames & `Lives 1` 위기 표시, WCAG/CVD `0`실패가 main(`7bc8be35`) 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/check-routes.mjs && pnpm check:consistency --strict` 모순 0건, `spaceshooter/engine.test.ts`·`GameSpaceShooter.test.tsx`·`garden.test.ts`·`arcadeGate.test.tsx`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts`·`loadingBox.test.ts` 통과 확인, UI·조작·연출이 바뀐 `/space-shooter` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[f] space-shooter` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `spaceshooter/garden.ts` 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`·Machado CVD 전 유형 **0실패**·엔티티 전 쌍 `ΔE ≥ 25` + `360×740`·`360×780`·`390×844`·`1440×900` 4뷰포트 전 상태(0~99,999점) 1행 `44px` 고정 HUD(`hudJumpPx === 0px`, `CLS 0`, `foldClipPx === 0px`, `boardStretchPx === 0px`, `overlayPanelOverflowPx === 0px`) + `node scripts/ux-audit.mjs` 전 상태 `small: []`·`zoomInputs: []`·`noFeedback: []` + `0-spin rAF`·`reduced-motion` `0`-잔상 + 자연 3판 완주 오류 `0/0` + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.2 / 10`** (`Δ ≥ +4.0`) · 장부 **`6/24 → ≥18/24`** 목표 검증.
