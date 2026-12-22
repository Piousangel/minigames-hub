# Tower Stack (`tower-stack`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`2646f5861767663b56c11efb8dd4337f7eece996`** (`2646f586` — 본 문서의 모든 소스 줄 번호와 실측 수치는 `2646f586` 기준)
> 캡처 경로: `docs/team/quality/tower-stack-before-2026-12-22/01.png` ~ `12.png` (12장) · 계측 로그 `docs/team/quality/tower-stack-before-2026-12-22/tower-stack-2646f586-before-log.json` (로컬 정적 빌드 `out/` · `?ref=qa` · `/api/**` 204 목 · `baseUrl: "static-out-bundle"`)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-23.md`)**: `tower-stack`은 최근 4일 지표에서 `12-20` **94위(`0명 / 0건`, 대상 100개)**, `12-21` **94위(`0명 / 0건`, 대상 100개)**, `12-22` **94위(`0명 / 0건`, 대상 100개)**, `12-23` **85위(`0명 / 0건`, 대상 90개)**를 기록했으며(`2026-12-23` 창 `2026-12-08 01:18 ~ 2026-12-22 01:18 UTC`, 표본 부족), 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과`·점수 등록 상위 표)**: 최근 4일 지표(`2026-12-20` ~ `2026-12-23`) 모두 상위 표 미등재(14일 누적 `0명 / 0건`).
- **기준값 판정**: `view 0`, `n = 0 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측·저장·리더보드 계약 확인 (저장·`recordFinish` 정상, `bestRef` 실시간 덮어쓰기 및 첫 판 1층 `New best!` 취약)**:
  - `src/components/GameRenderer.tsx:118, 220-221`이 `storageKey="best:tower-stack"`을 전달하고, `src/components/games/GameTowerStack.tsx:260-265`가 최고 높이 경신 시마다 `localStorage.setItem(storageKey, String(next.score))`로 평문 양의 정수를 저장하며(`src/lib/auth/mergeRules.ts:10, 31, 39` `'tower-stack': 'max'`, `src/lib/leaderboard.ts:39, 92-94` `'tower-stack': { label: 'Height' }` / `hasLeaderboard('tower-stack') === true`), 미스 종료 시 `recordFinish(storageKey.replace(/^best:/, ''))`(`GameTowerStack.tsx:255`)를 호출해 `stats:tower-stack` (`{"plays":N,"wins":0}`) 저장 및 `'finish'` 비콘(`src/lib/gameStats.ts:90-94`) 전송을 수행한다(`src/lib/games/gameMeta.ts:100, 196-198` `isEndless('tower-stack') === true`, `src/lib/gameStats.consistency.test.ts:20-44` 통과).
  - **부수 결함 (`bestRef` 실시간 덮어쓰기 및 1층 미스 `New best!`)**: `doDrop`(`:260-265`)이 매 드롭마다 `bestRef.current`를 덮어써 런 시작 시 기준선이 HUD에서 즉시 사라지며, `best=0` 첫 판에서는 단 1칸(`Height 1`)만 쌓고 미스해도 `newBestRef.current === true`(`:249-251, 264, 385-386`)로 실패 맥락 없이 초록 `New best!` + `<Confetti>` + `play('win')`가 출력된다.

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성·안전장치·모션·엔진 프로브 요약 (`2646f586`, 프로덕션 `out/`)

- **자연 플레이 3판** (`naturalPlay`, 실 타이밍·캔버스 드롭 · 100% 헤드리스 Playwright · `/tower-stack?ref=qa` · `/api/**` 204 목):

| 판 ID | 뷰포트·입력 | 첫 준비(`firstReadyMs`) | 최종 높이 | `best:tower-stack` | `stats:tower-stack` | `played:all` | 모달 제목 / 요약 | 재도전 확인 | 콘솔 / 페이지 오류 |
|---|---|---:|---:|---|---|---|---|---|---|
| `nat-1-390-touch` | `390×844` 터치 | 603 ms | `5` *(퍼펙트 2 + 슬라이스 3 → 미스)* | `"5"` | `{"plays":1,"wins":0}` | `["tower-stack"]` | `New best!` / `Height: 5 · Best: 5` | `Stack again` 탭 정상 | `0 / 0` |
| `nat-2-390-touch-retry` | `390×844` 터치 연전 | 0 ms | `2` *(슬라이스 2 → 미스)* | `"5"` *(최고 유지)* | `{"plays":2,"wins":0}` | `["tower-stack"]` | `Game over` / `Height: 2 · Best: 5` | — | `0 / 0` |
| `nat-3-1440-desktop` | `1440×900` Space+클릭 | 598 ms | `5` *(퍼펙트 3 + 슬라이스 2 → 미스)* | `"5"` | `{"plays":1,"wins":0}` | `["tower-stack"]` | `New best!` / `Height: 5 · Best: 5` | `Stack again` 클릭 → `0` | `0 / 0` |
| **요약** | 2뷰포트 3판 | 598~603 ms | **3/3 완주** | 저장·유지 정상 | `plays 1→2` 정상 | 정상 | 카피 모순(`Stack again`/`New Game`) | 정상 | **총 `0 / 0`** |

- **조작·접근성·안전장치·모션·엔진 프로브 (`360×740`, `360×780`, `390×844`, `1440×900`)**:
  - **[치명 버그] 모바일 중앙 탭 `2ms` 고스트 클릭 오버레이 자동 소멸 (`mobileCenterTapGhostClick`) & `400ms` 쉴드 부재 (`overlayShield400ms`)**:
    - `GameTowerStack.tsx:344-350, 382`의 `<PlayZone onPointerDown={onPointerDown} />`는 `e.preventDefault()`만 호출해 모바일 터치의 `touchend` 호환 `click`을 막지 못하며, `GameOverlay`(`:383-395`)에 `400ms` 쉴드도 없다.
    - 결과적으로 `360×740` 터치에서 플레이어가 보드 중앙(`50%/50%`)을 탭해 미스하면 **`t=676ms` `GameOverlay` 마운트 → `t=678ms` (`dismissDeltaMs: 2ms`!) `touchend` compat `click`이 중앙 `Stack again` 버튼을 즉시 눌러 오버레이가 닫히고 `score=0`으로 리셋**된다(`overlayAutoDismissedInSingleTap: true`, `overlayVisibleAfterTap: false`, `statsRecordedDespiteDismiss: {"plays":1,"wins":0}`).
    - `overlayShield400ms` 프로브에서도 게임오버 직후 **`earlyClickMs: 4.4ms`** 클릭 시 `disabledImmediately: false`, `pointerEvents: "auto"`, **`clickPassedThroughImmediately: true`**로 즉시 관통됐다.
  - **[치명 버그] 전역 `keydown`이 게임오버 키보드 재시작 100% 차단 & 수정자/키 반복 미가드 (`keyboardAndFocus`)**:
    - `GameTowerStack.tsx:332-342`가 `phase === 'over'`나 버튼 포커스 여부를 검사하지 않고 `Space`/`Enter`에 무조건 `e.preventDefault(); doDrop()`을 실행해, 게임오버 상태에서 `Stack again`에 키보드 포커스 후 `Enter` 또는 `Space`를 눌러도 **재시작이 100% 차단**된다(`focusedStackAgainEnterBlockedByGlobalKeydown: true`, `focusedStackAgainSpaceBlockedByGlobalKeydown: true`).
    - 또한 `Ctrl+Space` 입력이 드롭을 발동하고(`ctrlSpaceTriggeredDrop: true`), `repeat: true` 키 홀드가 연속 드롭을 유발하며(`repeatKeyTriggeredDrop: true`), `isComposing` 가드가 없다. `<canvas>`는 `tabIndex: null`이고, `New Game` 버튼은 `GameButton.tsx:10, 28`의 `shadow-[...]`와 상호작용해 `:focus-visible` 시 링 4레이어가 `rgba(0, 0, 0, 0)`으로 계산된다.
  - **[치명] `0-spin rAF` 전면 위반 (`rafIdleSpinOnGameOver`) & `prefers-reduced-motion: reduce` `+1` 영구 고착 (`reducedMotion`)**:
    - `GameTowerStack.tsx:164-208`의 `frame`이 `phase === 'over'`·파티클 종료 후에도 `:205`에서 `requestAnimationFrame(frame)`을 무조건 재예약해 **게임오버 화면에서 `181 calls / 1500ms` (`120.7 fps`)**, `reducedMotion: 'reduce'`에서도 **`180 calls / 1500ms` (`120.0 fps`)** 영구 공회전한다.
    - `GameTowerStack.tsx:360`이 `float: true`(`'above'` 미사용)를 전달해 `GameShell.tsx:44-49` `skipFloat` 조건을 우회하고, `reduced-motion`에서 CSS 애니메이션이 정지돼 `onAnimationEnd`(`GameShell.tsx:83`)가 발화하지 않으므로 **3회 드롭 후 `.anim-float` `+1` 스팬 `3/3`개가 영구 고착(`stuckAnimFloatRemaining: 3`)**되며, `New best!` 시 `GameOverlay.tsx:157` `<Confetti>` 캔버스 `1개`가 마운트된다.
  - **[치명] UX #8 무확인 리셋 · `blur`/`visibilitychange` 미정지 · 즉시 자동 시작 · PlayZone `30%` 데드존**:
    - **UX #8 (`ux8ResetConfirm`)**: `Height: 2` 진행 중 `New Game` 1클릭 시 확인 대화상자 `0건`으로 즉시 `0` 초기화(`resetImmediatelyWithoutConfirm: true`, `:290-306, 363`).
    - **`blur`/`visibilitychange` (`blurAndVisibilityPause`)**: 리스너 `0건`, 탭 숨김·`blur` 중에도 블록이 계속 슬라이딩(`x: 87.8 → 134.3`, `pauseUiVisibleCount: 0`), `P`/`Escape` 일시정지 미지원(`pauseOnPOrEscape: false`).
    - **즉시 자동 시작 (`autoStartOnMount`)**: `phase` 기본값이 `'playing'`(`:25, 48, 311, 320`)이라 콜드 로드 직후 입력 없이 블록이 이동(`x: 128.5 → 169.2` in `300ms`).
    - **PlayZone `30%` 데드존 (`playZoneDeadzone`)**: `<PlayZone top={0.15} bottom={0.15} />`(`:382`)로 캔버스 `492.3px` 중 상·하단 `15%`씩(`30%`, `y=7%`·`y=93%`) 탭이 무피드백 무시된다(`top7pctIgnored: true`, `bottom93pctIgnored: true`).
  - **엔진 수학·속도 곡선 프로브 (`src/lib/games/towerstack/engine.ts:52-63, 72-179`)**:
    - `FIELD_W=320`, `BASE_WIDTH=130`(`MAX_WIDTH=130`), `START_SPEED=2.2`, `SPEED_INC=0.16`, `MAX_SPEED=7`, `PERFECT_TOLERANCE=4`(창 폭 `8u`), `PERFECT_BONUS=6`.
    - **1층 미스 불가**: 베이스 `[95, 225]`(`130u`) 위 이동 블록(`130u`)은 좌우 끝(`x=0`/`190`)에서도 최소 **`35u`** 겹쳐 1타 미스가 수학적으로 불가능하다.
    - **고속 구간 30fps 프레임 스킵 위험**: `score=0` 퍼펙트 창 `60.6ms`(`3.64f`) → `score=10` `35.1ms`(`2.11f`) → **`score=15`(`spd=4.60`)부터 30fps(`dt=2.0`) 1프레임 이동거리(`9.2u`)가 퍼펙트 창(`8u`)을 초과**하며, `score=30`(`MAX_SPEED=7.0`)에서는 60fps 기준 `19.0ms`(`1.14f`)·30fps 스텝 `14.0u`에 달한다.

- **결정적 장면 캡처 12장** (`docs/team/quality/tower-stack-before-2026-12-22/01.png` ~ `12.png`, `2646f586`, `IHDR`/`IDAT`/`IEND` 클린 청크 · `mtime 2026-12-22T00:00:00Z` · 12/12 SHA-256 일치 · 0바이트 없음 · 오류 0/0):

| 파일 | 뷰포트 (PNG 해상도 · 크기) | `scrollY` | HUD (`w×h` · 행 수) | 보드 (`w×h`) | 장면 설명 | SHA-256 |
|---|---|---:|---|---|---|---|
| `01.png` | `360×740` (`720×1480` · `103,144 B`) | `0` | `328×44` (1행) | `328×451` | 소형 모바일 초기 화면(즉시 슬라이딩, 힌트 `41.5px` 폴드 절단, GOAL 2줄, 벽면 경계 불가시) | `cd420a4d73e2c2eef2faf61441b812b301161de0b553f8877c9d073a13ef022e` |
| `02.png` | `360×740` (`720×1480` · `117,133 B`) | `0` | `328×44` (1행) | `328×451` | 소형 모바일 초반 드롭·잘림(`Height 3`, 좌측 무채색 슬리버, `+1` 저대비 유출, 힌트 폴드 절단) | `3a6026655eb15bd3753f96a5d95b4d4745ccbf5c6e1ec854c9139985d9663d14` |
| `03.png` | `360×740` (`720×1480` · `168,685 B`) | `200` | 스티키 헤더 정면 충돌 | `328×451` | 소형 모바일 하단 스크롤(스티키 헤더가 `Height 3`/`Best 3`/`New Game` HUD 침범·절단, 모바일 데스크톱 문구) | `fcd5d31bb7112e2df78307c0bf5df7315e3255b8c24ba2e537b3df49768aa9a4` |
| `04.png` | `390×844` (`780×1688` · `131,855 B`) | `0` | `358×44` (1행) | `358×492.3` | 표준 모바일 초기 화면(크림 정원 속 다크 남보라 슬랩 `14.06:1`, OS 3D 스피커, 벽면 경계 불가시) | `5ebdfabd319ebc010cf199328d876de86525607c90e81bb10e629b06fd42c9fb` |
| `05.png` | `390×844` (`780×1688` · `164,205 B`) | `0` | `358×44` (1행) | `358×492.3` | 표준 모바일 연속 퍼펙트(`Height 3`, 회색/흰 캔버스 외곽선 플래시 + 노란 `PERFECT ×3`, `+1` 테두리 충돌) | `5fe7e9420772b15100e75c3d3ad2ffb1d258b9d43a1d498321adc4f7b046469f` |
| `06.png` | `390×844` (`780×1688` · `149,992 B`) | `0` | `358×44` (1행) | `358×492.3` | 표준 모바일 오버행 잘림(`Height 4`, 우측 무채색 슬리버 낙하, 좁아진 핑크 블록) | `1255f095d0820e4876a9ac21be0c7c5b4067ab641d3c216b52540e424bfc030e` |
| `07.png` | `390×844` (`780×1688` · `167,868 B`) | `0` | `358×44` (1행) | `358×492.3` | 표준 모바일 고층 타워(`Height 13`, 무지개 HSL 적층·좌측 슬리버, 지면·고도·폭/속도·BEST 기준선 부재) | `b8303dc1a1fb7ade70a4c691f5c900beaf7aba14651c66352c0cbc0346ebefb6` |
| `08.png` | `390×844` (`780×1688` · `212,370 B`) | `0` | `358×44` (1행) | `358×492.3` | 표준 모바일 게임오버(`New best!`, 이중 노란 CTA, `Stack again`/`New Game` 모순, `more?` 고아, `Submit 3.21:1`) | `bef1a16869cce289489dce6b06e60cd91546a129e6914d11bbad00137ff76ae6` |
| `09.png` | `1440×900` (`1440×900` · `85,961 B`) | `0` | `400×44` (1행) | `400×550` | 데스크톱 초기 화면(양옆 각 `184px` 빈 남보라 여백, 다크 네온 브랜드 단절, 벽면 경계 불가시) | `578c83630a863c3393d21236b45e4502e14f5a40e543360c590fbc1ce291a453` |
| `10.png` | `1440×900` (`1440×900` · `106,759 B`) | `0` | `400×44` (1행) | `400×550` | 데스크톱 연속 퍼펙트(`Height 3`, `PERFECT ×3` + 캔버스 외곽선 플래시, `+1` 테두리 겹침) | `96275e7d85e4bd5d171f129889d47beaf30bc6500638b90a3e14b9e8fc8f91ac` |
| `11.png` | `1440×900` (`1440×900` · `110,903 B`) | `0` | `400×44` (1행) | `400×550` | 데스크톱 고층 타워(`Height 12`, 무지개 HSL 적층·좌측 슬리버, 지면/반사벽/고도 변화 부재) | `094b9349939bd43575aefb58f2fee00825a88585c0b48500203fe0d1cee3ad22` |
| `12.png` | `1440×900` (`1440×900` · `106,354 B`) | `0` | `400×44` (1행) | `400×550` | 데스크톱 게임오버(`Game over`, `Height: 3 · Best: 12`, 이중 노란 CTA, 모순 카피, `Submit 3.21:1`) | `adc9be2391d5e23584c819f6c385ac9195fe289bc11dddacefa841f6e0d784e8` |

- **레이아웃·`ux-audit`·WCAG 2.1 + Machado CVD 실측 (`2646f586`, `tower-stack-2646f586-before-log.json` 기준)**:
  - **4뷰포트 레이아웃·CLS·HUD·폴드·보드 신장 (`overflowX = 0`, `CLS = 0`, `boardStretchPx = 0`, `overlayPanelOverflowPx = 0`, 오류 `0/0` 전 구간)**:
    - `360×740` (`firstReadyMs: 390`, `ssrDeltaPx: 0.0`): 초기 HUD `328×44` 1행(`New Game` `96.5×44`), 보드 `328×451`(`foldClipBoardPx: 0`), **힌트 `foldClipHintPx: 41.5px` 절단**; **단 `best:tower-stack = "120"`(3자리) 시 `compactHeader` 미사용으로 HUD가 `44px → 76px` (`+32px` 점프, 2행 붕괴), `New Game` `95.3×52` 2줄 래핑, 보드 하단 `761.5px` (`+21.5px` 폴드 절단)** (`hudWrap360AtMultiDigitBest`).
    - `360×780` (`firstReadyMs: 378`, `ssrDeltaPx: 0.0`): HUD `328×44` 1행, 보드 `328×451`, **힌트 `foldClipHintPx: 1.5px` 절단**.
    - `390×844` (`firstReadyMs: 376`, `ssrDeltaPx: +0.1`): HUD `358×44` 1행, 보드 `358×492.3`, `foldClipPx: 0 / 0`.
    - `1440×900` (`firstReadyMs: 367`, `ssrDeltaPx: 0.0`): HUD `400×44` 1행, 보드 `400×550`, `foldClipPx: 0 / 0`.
  - **`ux-audit` (`390×844` 터치)**: `small: []`, `zoomInputs: []`, `overflowX: 0`, `noFeedback: []`, `touchNone: ["div[data-play-zone] 358x345"]`, `noSelectCallout: 0`, `meta: "width=device-width, initial-scale=1"`.
  - **WCAG 2.1 + Machado (2009) CVD 전수 감사 (`35쌍` + 14층 인접 `ΔE76` — 일반 시력 `10/35` FAIL · CVD 포함 `13/35` FAIL)**:
    - **세계관 단절**: 밤 정원 슬랩 `#2e2342` vs 크림 정원 `#fffaf0` = **`14.06:1`** (`P 13.94 / D 14.11 / T 13.84`).
    - **실패 13쌍 (구조 비텍스트 5건 + 비활성 Submit 1건 + `PERFECT ×N` over 노란 블록 1건 + L1~L6 블록 하단 6건)**:

| 대상 쌍 | 유형 (기준) | 색 (`fg` / `bg`) | Normal / Protan / Deutan / Tritan | 판정 |
|---|---|---|---|---|
| `board-wrap bg-surface` · `stat-pill surface` vs `slab-top` | non-text (`3.0`) | `#2e2342` / `#2e2342` | **`1.00 / 1.00 / 1.00 / 1.00`** | 전 유형 FAIL |
| `canvas-top vs slab-top` · `canvas-bot vs slab-bot` | non-text (`3.0`) | `#281e40`/`#2e2342` · `#18152c`/`#241c4a` | **`1.06 / 1.06 / 1.07 / 1.06`** · **`1.13 / 1.14 / 1.13 / 1.14`** | 전 유형 FAIL |
| `stat-pill border vs slab-top` | non-text (`3.0`) | `#514567` / `#2e2342` | **`1.67 / 1.66 / 1.67 / 1.67`** | 전 유형 FAIL |
| `Overlay disabled Submit` (50% opacity) | text (`4.5`) | `#5f7eab` / `#2e2957` | **`3.21 / 3.34 / 3.13 / 3.21`** | 전 유형 FAIL |
| `Canvas PERFECT ×N` over 노란 블록(L8 `h=48°`) | large-text (`3.0`) | `#fef08a` / `#f5d247` | **`1.27 / 1.30 / 1.23 / 1.26`** | 전 유형 FAIL |
| 블록 하단 L1(`226°`) · L2(`252°`) · L3(`278°`) vs `canvas-top` | non-text (`3.0`) | `#1240d9` · `#3912d9` · `#9012d9` / `#281e40` | **`2.05 / 1.68 / 2.42`** *(CVD `1.98~2.68`)* | 전 유형 FAIL |
| 블록 하단 L4(`304°`) · L5(`330°`) · L6(`356°`) vs `canvas-top` | non-text (`3.0`) | `#d912cc` · `#d91275` · `#d9121f` / `#281e40` | `3.64 / 3.18 / 3.01` · **Protan `2.93 / 2.25 / 1.99`** | Protan FAIL |

    - **인접 층 블록 구분 붕괴 (`ΔE76 < 15`, `8/14`쌍)**: `L9(74°)→L10(100°)` Protan **`2.7`** / Deutan **`8.4`**, `L11(126°)→L12(152°)` Tritan **`3.7`**, `L10(100°)→L11(126°)` Protan **`4.5`** / Deutan **`7.7`** / Tritan **`10.0`** / Normal **`12.9`**, `L8(48°)→L9(74°)` Deutan **`5.1`** / Protan **`12.3`**, `L12→L13` Tritan **`6.8`**, `L2→L3` Protan **`9.9`**, `L1→L2` Deutan **`11.2`** / Tritan **`12.6`**, `L6→L7` Deutan **`14.6`**.
    - **통과 항목 (22/35)**: HUD 라벨(`8.39:1`)·값(`11.12:1`), `New Game`/`Stack again`(`12.82:1`), 힌트(`9.05:1`), 오버레이 제목(`New best!` `10.17:1` / `Game over` `8.16:1`), `PERFECT ×N` vs `canvas-top`(`12.66:1`, `a=0.5` `4.89:1`), L0·L7~L13 블록 하단 vs `canvas-top`(`3.78~11.83:1`).

- **코드 핵심 줄 번호 (`git show 2646f586:<path>`, Before 커밋 `2646f586` 기준) 및 카피·자동 게이트 대조**:
  - 저장·병합·계측·메타·리더보드: `src/components/GameRenderer.tsx:118, 220-221`, `src/components/games/GameTowerStack.tsx:255, 260-265` (`best:tower-stack` 저장·`recordFinish` 정상), `src/lib/auth/mergeRules.ts:10, 31, 39` (`max`), `src/lib/leaderboard.ts:39, 92-94` (`hasLeaderboard === true`), `src/lib/games/gameMeta.ts:100, 196-198` (`isEndless === true`), `src/lib/gameStats.ts:90-94`, `src/lib/gameStats.consistency.test.ts:20-44`.
  - 엔진·UI 결함 지점: `src/lib/games/towerstack/engine.ts:52-63` (상수 `FIELD_W=320`, `BASE_WIDTH=130`, `START_SPEED=2.2`, `SPEED_INC=0.16`, `MAX_SPEED=7`, `PERFECT_TOLERANCE=4`, `PERFECT_BONUS=6`, `MAX_WIDTH=130`), `:72-76` (`spawnMoving`), `:78-88` (`newGame`), `:95-118` (`step`), `:129-179` (`drop`); `src/components/games/GameTowerStack.tsx:20-23` (`VIEW_H=440`, `BLOCK_H=26`, `ANCHOR_Y`, `CAM_LERP`), `:25, 48, 311, 320` (`Phase` `'playing' | 'over'` 즉시 자동 시작), `:37` (`hueFor`), `:52` (`useGameSound()` `warm` 미수신), `:73-161` (`draw` — 배경 `:93-97`, `drawBlock` `:102-121`, 무채색 슬리버 `:130-139`, 회색/흰 `PERFECT ×N` 테두리 플래시 `:144-160`), `:164-208` (`frame` — `:168, 205` `rAF` 무한 공회전), `:226-288` (`doDrop` — 미스·`newBestRef`·`recordFinish` `:239-257`, `bestRef` 덮어쓰기 `:260-265`, 고정 피치 `play('match')` `:267-271`), `:290-306` (`restart` UX #8 무확인), `:309-329` (`blur`/`visibilitychange` 리스너 0건), `:332-342` (`onKeyDown` — 게임오버 `Stack again` `Enter`/`Space` 차단·`e.repeat`/수정자/`isComposing` 미가드), `:344-350` (`onPointerDown` — 모바일 compat `click` 미차단), `:352-355` (`Press New Game to stack again.` 모순 힌트·모바일 데스크톱 문구), `:358-368` (`GameShell` `compactHeader` 미사용·`float: true` `:360`), `:369-382` (`<canvas>` `tabIndex` 부재 `:374-380`, `<PlayZone top={0.15} bottom={0.15}>` `:382`), `:383-395` (`GameOverlay tone="neon"`·`400ms` 쉴드 부재·`Stack again` `:392-394`); `src/components/game-shell/GameShell.tsx:38-53, 79-90, 174-214`, `src/components/game-shell/GameOverlay.tsx:92-116, 157`, `src/components/game-shell/GameButton.tsx:9-10, 20-31`, `src/lib/sound/useGameSound.ts:159-184`, `src/lib/games/gardenRollout.ts:142-155, 215-262, 265-277`, `src/lib/games/loadingBox.ts:58`, `src/lib/games/registry.ts:51, 1131-1157`, `src/lib/games/gameIntros.ts:85-86`, `src/lib/games/objectives.ts:37`, `src/lib/games/collections.ts:68`.
  - **카피 ↔ 코드 대조 (`consistency.mjs --strict` 모순 0)**: `registry.ts:1131-1157`·`gameIntros.ts:85-86`·`objectives.ts:37`의 `320` 폭·`130` 초기 폭·`4` 퍼펙트 오차·`+6` 회복·`2.2→7` 속도(30층 상한)·교대 진입 규칙은 엔진과 일치하나, UI 내부에서 모달 **`Stack again`** vs 하단 **`Press New Game to stack again.`** 및 모바일 `click, or press Space` 카피가 충돌한다.
  - **자동 게이트 현황 (`2646f586`)**: `vitest` 5파일 **145/145 통과**(`towerstack/engine.test.ts` 13, `gameStats.consistency.test.ts` 111, `gardenRollout.test.ts` 5, `mergeRules.test.ts` 8, `loadingBox.test.ts` 8 — 단 전용 `GameTowerStack.test.tsx` 부재), `pnpm build` 성공(`325/325`쪽, Tower Stack 경고 0), `node scripts/check-routes.mjs` (118게임+54허브 OK), `pnpm check:consistency --strict` **`게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`**. `e2e/smoke.spec.ts:709-712`는 캔버스 가시성만 확인하므로 모바일 중앙 탭 `2ms` 오버레이 소멸·`400ms` 쉴드·전역 `keydown` 재시작 차단·`rAF` `120 fps` 공회전·`reduced-motion` `+1` 영구 고착·`360px` 3자리 HUD 2행 붕괴·WCAG/CVD 13/35 실패를 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`ts-blind-1-1222`, `ts-blind-2-1222`, `ts-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들, PNG `IHDR`/`IDAT`/`IEND` 클린 청크·`mtime 2026-12-22T00:00:00Z` 통일, 12/12 SHA-256 일치)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫10초 | 조작감 | 손맛·피드백 | 읽기쉬움 | 난이도·깊이 | 재플레이 | 모바일390 | 세계관·브랜드 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `ts-blind-1-1222` | **4.3** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 2 | 1 | 9 |
| `ts-blind-2-1222` | **4.2** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 2 | 1 | 9 |
| `ts-blind-3-1222` | **4.2** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 2 | 1 | 9 |
| **집계** | **평균 `4.23` · 중앙값 `4.20` · 편차 `0.1 ≤ 2.0` (3/3 만장일치 출시 불가)** | **출시 불가** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 2** | **3/3 전원 1** | **항목별 중앙값 합계 `9 / 24`** *(3인 전원 동일 `9 / 24`)* |

- **3인 개별 핵심 지적 요약**:
  - **`ts-blind-1-1222` (`4.3 / 10.0`, `[1,1,1,1,1,1,2,1]` = `9/24`)**: 모바일 스크롤 시 스티키 헤더-HUD 정면 충돌(`03.png`)·첫 화면 하단 안내 잘림(`01/02.png`), 무채색 회색 절단 조각(`02/06/07/11.png`)·PERFECT 시 투박한 회색 캔버스 외곽선(`05/10.png`), `+1` 저대비·HUD 테두리 충돌, 게임오버 `Stack again` vs `Press New Game` 문구 모순·이중 버튼·프로모션 과밀(`08/12.png`), 지면·고도 변화·BEST 기준선 부재 및 다크 네온 브랜드 단절.
  - **`ts-blind-2-1222` (`4.2 / 10.0`, `[1,1,1,1,1,1,2,1]` = `9/24`)**: 회색 절단 조각(스크롤바화)·포커스 링형 PERFECT 회색 테두리(`02/05/06/07/10/11.png`), 모바일 Sticky 헤더-HUD 충돌(`03.png`)·하단 안내 잘림(`01/02.png`), 과밀 게임오버 모달·이중 노란 CTA·모순 카피(`08/12.png`), `+1` HUD 테두리 충돌·모바일 데스크톱 문구 혼입, 다크 인디고 네온 브랜드 단절·데스크톱 여백 낭비.
  - **`ts-blind-3-1222` (`4.2 / 10.0`, `[1,1,1,1,1,1,2,1]` = `9/24`)**: 컴팩트 모바일 스크롤 시 스티키 헤더-HUD 정면 충돌(`03.png`)·하단 안내 잘림(`01/02.png`), 게임오버 `Stack again` vs `Press New Game` 모순·이중 CTA·과밀 이탈 동선(`08/12.png`), 무채색 회색 절단 조각·회색 디버그풍 Perfect 테두리·`+1` 겹침/소멸, 지면/반사벽/고도 변화 부재·하단 블록 절단·데스크톱 여백 낭비, 다크 네온 브랜드 단절.
- **3인 공통 치명 결함 TOP 5**:
  1. **[치명] 컴팩트 모바일 스크롤 스티키 헤더-HUD 충돌 & 하단 안내 절단**: `03.png`에서 스크롤 시 스티키 헤더가 `Height 3`/`Best 3`/`New Game` HUD를 정면 침범·절단하고, `01/02.png`(`360×740`)에서 하단 힌트가 `41.5px` 폴드 아래로 잘리며 3자리 점수에서는 HUD가 2행(`76px`)으로 붕괴해 보드까지 절단됨.
  2. **[치명] 게임오버 과밀·이중 노란 CTA·카피 모순 (`08/12.png`)**: 모달 **`Stack again`**과 상단 **`New Game`** 이중 노란 CTA 경쟁, 하단 **`Press New Game to stack again.`** 문구 모순, `Daily Three` `more?` 고아 줄바꿈, 저대비 `Submit`(`3.21:1`), 프로모션/이탈 동선 과밀 + 실측 모바일 중앙 탭 `2ms` 고스트 클릭 소멸.
  3. **[치명] 조악한 타격·잘림·퍼펙트 연출 (`02/05/06/07/10/11.png`)**: 잘린 조각이 블록 색을 상속하지 않고 무채색 흰/회색 직사각형으로 낙하해 스크롤바처럼 보이고, `PERFECT ×3` 시 캔버스 전체에 투박한 회색 디버그풍 외곽선이 뜨며 `+1` 팝업이 HUD 테두리와 충돌·소멸함.
  4. **[치명] 지면·반사벽·고도 변화·BEST 기준선 전무 & 다크 네온 브랜드 단절**: 캔버스 경계(`1.06:1`)·지면·고도 눈금·목표 기준선이 없어 공간감과 등반 성취가 빈약하며, 크림 정원 포털 속 다크 남보라 슬랩(`14.06:1`)·OS 3D 스피커·데스크톱 양옆 `184px` 빈 여백이 브랜드 정체성을 단절함.
  5. **[치명] 런타임 안전장치·접근성·모션 결함**: 모바일 `2ms` 오버레이 소멸·`400ms` 쉴드 부재(`4.4ms` 관통), 전역 `keydown`의 `Stack again` 키보드 재시작 100% 차단·수정자/반복 미가드, 게임오버 `rAF` `120 fps` 영구 공회전, `reduced-motion` `+1` `3/3` 영구 고착, UX #8 무확인 리셋, `blur`/`visibilitychange` 미정지, WCAG/Machado CVD `13/35` 실패.

---

## 4. 장부 8항목 기준 채점 — 항목별 중앙값 합계 `9 / 24` *(3인 전원 동일 `9 / 24`)*

> ※ 블라인드 8축 중앙값 `[1, 1, 1, 1, 1, 1, 2, 1]`(3인 전원 동일 합계 `9/24`)을 장부 8개 열(`첫 10초 | 조작감 | 손맛(피드백·사운드) | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관`)에 1:1 의미 대응시켜 **`[1, 1, 1, 1, 1, 1, 2, 1]` = `9 / 24`**로 기록한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`2646f586`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `367~390ms`·콜드 `CLS 0`이나 시작 대기 없이 마운트 즉시 블록이 슬라이딩(`x: 128.5→169.2`)하고, `360×740`에서 하단 힌트 `41.5px` 절단·GOAL 2줄 래핑·벽면 경계 불가시(`1.06:1`)·이중 노란 `New Game` 과강조가 노출됨 (블라인드 3/3 전원 `1`). |
| 2. 조작감 | **1** | 탭·클릭·`Space` 드롭과 `ux-audit small=[]`는 동작하나, **모바일 중앙 탭 미스 시 `2ms` 만에 `Stack again` 고스트 클릭 자동 소멸**, `400ms` 쉴드 부재(`4.4ms` 관통), **전역 `keydown`의 `Stack again` `Enter`/`Space` 키보드 재시작 100% 차단**·`Ctrl+Space`/`repeat` 미가드, UX #8 무확인 리셋, `blur`/`visibilitychange`/`P`/`Escape` 미정지, PlayZone `30%` 무피드백 데드존 (블라인드 3/3 전원 `1`). |
| 3. 손맛(피드백·사운드) | **1** | WebAudio 4종(`flip`/`match`/`win`/`lose`)과 흔들림·슬리버는 있으나, 절단 조각이 무채색 회색 사각형(`02/06/07/11.png`), `PERFECT ×3` 시 투박한 회색 캔버스 외곽선(`05/10.png`), 콤보 피치 상승·`warm()` 부재, **게임오버 `rAF` `120 fps` 무한 공회전**, **`reduced-motion` `+1` `3/3` 영구 고착 및 `<Confetti>` 잔존** (블라인드 3/3 전원 `1`). |
| 4. 읽기 쉬움 | **1** | HUD 텍스트(`8.39~12.82:1`)는 통과하나 **WCAG/Machado CVD `13/35` FAIL**(캔버스 경계 `1.06~1.13:1`, `stat-pill` `1.00~1.67:1`, 비활성 `Submit` `3.21:1`, `PERFECT ×N` over 노란 블록 `1.27:1`, L1~L6 하단 `1.68~2.93:1`), 인접 층 `ΔE76<15` **8/14쌍** 붕괴, `+1` HUD 테두리 충돌, `Stack again` vs `Press New Game to stack again.` 모순·모바일 `click, or press Space` 노출 (블라인드 3/3 전원 `1`). |
| 5. 난이도 곡선 | **1** | 속도 가속(`2.2→7.0`, 30층 상한)·교대 진입·퍼펙트 폭 회복(`+6`) 규칙은 존재하나, 지면·반사벽·고도 변화·현재 폭/속도/마일스톤 표지가 전무하고 15층 이상에서 30fps 프레임 스킵(`9.2u > 8u`) 위험과 1층 미스 불가(`minOverlap 35u`) 구조가 공존함 (블라인드 3/3 전원 `1`). |
| 6. 다시 하고 싶음 | **1** | 자연 3판 오류 `0/0`·`best:tower-stack`·`recordFinish`→`stats:tower-stack`(`plays 1→2`)·리더보드 연동은 정상이나, 1층 미스에도 초록 `New best!`+컨페티 노출·`bestRef` 실시간 덮어쓰기, 과밀 게임오버 모달(`08/12.png`)·이중 CTA·모순 카피, BEST 기준선·타워 복기·공유 부재 (블라인드 3/3 전원 `1`). |
| 7. 모바일 390 | **2** | `390×844` 초기 원스크린(`foldClipPx: 0`), `CLS 0`, `overflowX: 0`, `boardStretchPx: 0`, `ux-audit small=[]`로 3인 전원 `2`를 부여했으나, `03.png` 스티키 헤더 HUD 충돌, `360×740` 힌트 `41.5px` 절단 및 3자리 Best(`120`) 시 HUD 2행 붕괴(`44→76px`, 보드 `+21.5px` 절단), 모바일 중앙 탭 `2ms` 오버레이 소멸이 잔존함 (블라인드 3/3 전원 `2`). |
| 8. 세계관 | **1** | 바깥 R7f 크림 정원 틀만 적용되고 **`GARDEN_PAPER_BOARD` 미편입**: 크림 정원 포털 속 다크 남보라 슬랩(`14.06:1`)·무맥락 무지개 네온 바·OS 3D 스피커·`GameOverlay tone="neon"`·데스크톱 양옆 `184px` 빈 여백으로 브랜드 정체성 단절 (블라인드 3/3 전원 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, `9 → 18 / 24`, 저장 키·공용 셸 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:tower-stack` 평문 양의 정수 `'max'`, `mergeRules.ts:31`, `recordFinish('tower-stack')` → `stats:tower-stack`, `leaderboard.ts:39`), `src/lib/games/towerstack/engine.ts` 기존 export 계약(`FIELD_W`, `BASE_WIDTH`, `START_SPEED`, `SPEED_INC`, `MAX_SPEED`, `PERFECT_TOLERANCE`, `PERFECT_BONUS`, `MAX_WIDTH`, `spawnMoving`, `newGame`, `step`, `drop` 및 `engine.test.ts` 13건 호환), `RULES.md`, `package.json`, `e2e/` 기존 테스트에는 파괴적 변경이 없다. 새 `localStorage` 키는 **0개**다.

1. **[Ha] 정원 종이 판(`GARDEN_PAPER_BOARD` + `towerstack/garden.ts`) · 고도별 정원 하늘·지면·좌우 반사벽·질감 적층 블록 & 블록 색 연동 절단 조각 WCAG 2.1 + Machado CVD `0`실패 · 1행 `44px` 고정 HUD(`compactHeader` + `newGameVariant="ghost"`) · `360×740` 원스크린 & `GameOverlay tone="cozy" compact quietNext` 카피 정합**
   - **코드 근거**: `gardenRollout.ts:150, 215-277` (다크 슬랩 `14.06:1`), `GameTowerStack.tsx:37, 93-160, 352-395`, `loadingBox.ts:58` (WCAG/CVD `13/35` FAIL, 인접 층 `ΔE76<15` `8/14`쌍, 캔버스 벽면 `1.06:1`, 무채색 회색 슬리버·회색 디버그풍 `PERFECT` 테두리, `360×740` 힌트 `41.5px` 절단 및 3자리 Best HUD `44→76px` 2행 붕괴·보드 `+21.5px` 절단, 이중 노란 CTA·`Stack again`/`New Game` 모순·모바일 데스크톱 문구, 데스크톱 양옆 `184px` 빈 여백).
   - **수정 내용**: ① `tower-stack`을 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 편입하고 `src/lib/games/towerstack/garden.ts`에 **지면·좌우 반사벽 프레임·고도별 정원 하늘(정원→노을→밤하늘)·색각 이중부호화 질감 블록(외곽선+패턴) 및 블록 색 연동 절단 조각 + 골든 리플 퍼펙트 연출 + 플랫 SVG 음소거/일시정지**로 **WCAG 2.1 + Machado CVD `0`실패** 달성, ② `GameShell compactHeader readableLabels newGameVariant="ghost"` + 캔버스 비율/높이·`loadingBox.ts:58` 재정합으로 **4뷰포트 전 상태(0~999점) 1행 `44px` 고정 HUD · `hudJumpPx === 0px` · `CLS 0` · `foldClipPx === 0px`** 달성, ③ `GameOverlay tone="cozy" compact keepSeat quietNext`로 이중 노란 CTA·모순 힌트·모바일 키보드 문구를 일소.
   - **사전 가설 Ha**: `세계관` **+2** (`1 → 3`) · `읽기 쉬움` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`) · `모바일 390` **+1** (`2 → 3`).

2. **[Hb] 모바일 `2ms` 고스트 클릭 차단 + `400ms` 오버레이 쉴드 · 전역 `keydown` 재시작 복구 + 수정자/`e.repeat` 가드 · `0-spin rAF` · `reduced-motion` `float="above"` & `0`-고착 · UX #8 확인 모달 · `blur`/`visibilitychange`/`P`/`Escape` 일시정지 · 시작 대기 & 데드존 축소 · `warm()` + 콤보 피치 상승**
   - **코드 근거**: `GameTowerStack.tsx:25, 48, 52, 164-208, 267-271, 290-350, 360, 382-395`, `GameShell.tsx:38-53, 79-90`, `GameOverlay.tsx:157`, `useGameSound.ts:159-184` (모바일 중앙 탭 `2ms` 오버레이 소멸, `earlyClickMs 4.4ms` 쉴드 관통, 게임오버 `Stack again` `Enter`/`Space` 100% 차단·`Ctrl+Space`/`repeat` 미가드, 게임오버 `rAF` `120 fps` 공회전, `reduced-motion` `+1` `3/3` 영구 고착·`<Confetti>` 1개, UX #8 무확인 리셋, `blur`/`visibilitychange` 미정지, 즉시 자동 시작, PlayZone `30%` 데드존).
   - **수정 내용**: ① 게임오버 진입 시 **`400ms` 입력 쉴드**와 `touchend` 고스트 클릭 차단을 적용해 모바일 중앙 탭 오작동을 0으로 제거, ② 전역 `keydown`이 `phase === 'over'` 및 포커스된 버튼의 `Enter`/`Space`를 가로채지 않도록 분리하고 `ctrlKey`/`metaKey`/`altKey`/`isComposing`/`e.repeat` 가드와 `P`/`Escape` 일시정지·`canvas` 키보드 포커스를 구현, ③ `ready`/`paused`/`over`(파티클 종료 후) 정지 시 `requestAnimationFrame`을 중단해 **`0-spin rAF`(`0 calls / 1500ms`)** 달성 및 `float="above"` 전환으로 `reduced-motion` `+1` 고착 `0`, ④ 시작 대기 게이트(첫 탭/Space로 시작)·UX #8 진행 중 리셋 2탭 확인·`blur`/`visibilitychange` 자동 일시정지·PlayZone 데드존 축소·`warm()` 프리워밍 및 퍼펙트 콤보 5음 음계 피치 상승 적용.
   - **사전 가설 Hb**: `조작감` **+1** (`1 → 2`) · `손맛(피드백·사운드)` **+1** (`1 → 2`).

3. **[Hc] 고도 눈금·`BEST` 기준선·현재 폭/속도/콤보 시각화 · `runStartBest` 정확한 신기록 분리(`Game Over` + `New Best!` 배지) · 타워 복기(`View tower`) & 결과 공유**
   - **코드 근거**: `GameTowerStack.tsx:73-161, 249-265, 383-395`, `engine.ts:52-63, 129-179` (`bestRef` 실시간 덮어쓰기, 1층 미스 초록 `New best!` 혼선, 고도 눈금·BEST 기준선·폭/콤보 표시·복기·공유 부재).
   - **수정 내용**: ① 캔버스 측면에 고도 눈금(5·10·20·30층 마일스톤)과 기존 최고 기록 **`BEST` 수평 기준선**, 상시 퍼펙트 콤보/블록 폭 게이지를 표시해 등반 성취와 난이도 체감을 강화, ② 런 시작 기준선 `runStartBest`를 보존해 패배 종료는 항상 명확한 결과 요약 + 신기록 경신 시 별도 `New Best!` 배지로 분리, ③ 종료 모달에 도달 높이·최대 퍼펙트 콤보·`View tower` 복기·텍스트 결과 공유를 제공(새 `localStorage` 키 0).
   - **사전 가설 Hc**: `난이도 곡선` **+1** (`1 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+9** (장부 **`9 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[2, 2, 2, 2, 2, 2, 3, 3]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`4.23 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.2 / 10`**, 개선폭 **`Δ ≥ +3.0`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `tower-stack` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·기존 엔진 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:tower-stack` 평문 양의 정수 `'max'`, `mergeRules.ts:31`, `recordFinish('tower-stack')` → `stats:tower-stack`, `leaderboard.ts:39`), `src/lib/games/towerstack/engine.ts` 기존 export 시그니처 및 `engine.test.ts` 13건 호환, `RULES.md`, `package.json`, `e2e/` 기존 테스트 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트·팔레트 테스트 신설 선행 (`src/components/games/GameTowerStack.test.tsx`, `src/lib/games/towerstack/garden.test.ts`)**:
   - 부재한 `GameTowerStack.test.tsx`와 `towerstack/garden.test.ts`를 선행 작성해 모바일 중앙 탭 고스트 클릭 차단·`400ms` 쉴드, 게임오버 `Stack again` `Enter`/`Space` 키보드 재시작·수정자/`e.repeat` 가드, `0-spin rAF`(`ready`/`paused`/`over` 0회), `reduced-motion` `float="above"` (`+1` 고착 0), UX #8 확인 모달, `blur`/`visibilitychange` 자동 일시정지, `runStartBest` 정확한 신기록 분리, WCAG 2.1 + Machado CVD `0`실패가 main(`2646f586`) 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/check-routes.mjs && pnpm check:consistency --strict` 모순 0건, `towerstack/engine.test.ts`·`GameTowerStack.test.tsx`·`garden.test.ts`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts`·`loadingBox.test.ts` 통과 확인, UI·조작·연출이 바뀐 `/tower-stack` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[f] tower-stack` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `towerstack/garden.ts` 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`·Machado CVD 전 유형 **0실패** + `360×740`·`360×780`·`390×844`·`1440×900` 4뷰포트 전 상태(0~999점) 1행 `44px` 고정 HUD(`hudJumpPx === 0px`, `CLS 0`, `foldClipPx === 0px`, `boardStretchPx === 0px`, `overlayPanelOverflowPx === 0px`) + `node scripts/ux-audit.mjs` `small: []`·`zoomInputs: []`·`noFeedback: []` + `0-spin rAF`·`reduced-motion` `0`-고착 + 자연 3판 완주 오류 `0/0` + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.2 / 10`** (`Δ ≥ +3.0`) · 장부 **`9/24 → ≥18/24`** 목표 검증.
