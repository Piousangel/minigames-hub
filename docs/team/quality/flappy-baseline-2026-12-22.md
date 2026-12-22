# Flappy (`flappy`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`5bc28f2bdb79363f2137e5f335566d9f4a8a3c57`** (`5bc28f2b` — 본 문서의 모든 `GameFlappy.tsx`/`engine.ts` 줄 번호와 실측 수치는 `5bc28f2b` 기준)
> 캡처 경로: `docs/team/quality/captures/flappy/01.png` ~ `12.png` (12장) · 계측 로그 `docs/team/quality/captures/flappy/flappy-5bc28f2b-before-log.json` (로컬 정적 빌드 `out/` · `?ref=qa` · `/api/**`·`/s/**` 스텁)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-23.md`)**: `flappy`는 최근 4일 지표에서 `12-20` **58위(`0명 / 0건`)**, `12-21` **58위(`0명 / 0건`)**, `12-22` **60위(`0명 / 0건`)**, `12-23` **58위(`0명 / 0건`)**를 기록했으며(`2026-12-23` 창 `2026-12-08 01:18 ~ 2026-12-22 01:18 UTC`, 90개 미점검 대상 중 58위, 1위 `duplex` `4명/4건`·동률 판정 `connect-four`), 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다(`scripts/metrics-unscored-rank.mjs` 단독 CLI 실행은 로컬 자격 증명 부재로 `측정 없음(CF_ACCOUNT_ID·CF_API_TOKEN 없음)` 확인).
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 4일 지표(`2026-12-20` ~ `2026-12-23`) 모두 상위 10 표 미등재(14일 누적 `0명 / 0건`).
- **기준값 판정**: `view 0`, `n = 0 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측·저장 확인 (정상)**: `src/components/games/GameFlappy.tsx:216-233`에서 신기록 갱신 시 `localStorage.setItem(storageKey, String(s.score))`(`:219`, `best:flappy` 평문 양의 정수 `max`, `src/lib/auth/mergeRules.ts:31`, `src/lib/leaderboard.ts:37` `flappy: { label: 'Score' }`)를 저장하고, 충돌 시 `recordFinish(storageKey.replace(/^best:/, ''))`(`:232`)를 호출해 `stats:flappy` (`{"plays":1,"wins":0}`) 및 `/api/hit` `'finish'` 비콘을 송신한다(`src/lib/games/gameMeta.ts:92` `endless: true` 규약 및 `src/lib/gameStats.ts:90-94` 적합). 자연 플레이 3판 전원 `best:flappy` 리로드 복원 및 `'finish'`/`'next_show'` 비콘 정상 송신이 실측 확인됨.

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성 프로브 요약 (`5bc28f2b`, 프로덕션 `out/`)

- **자연 플레이 3판** (`naturalRuns`, 실 `Math.random`·실 `Date.now` · 100% 헤드리스 Playwright · `/flappy?ref=qa` · `/api/**`·`/s/**` 차단):

| 판 ID | 뷰포트·입력 | 첫 준비(`firstReadyMs`) | 플레이 시간(`elapsedMs`) | 점수 / `best:flappy` (리로드) | `stats:flappy` / `/api/hit` | 비-API 콘솔 / 페이지 오류 | 특수 검증 |
|---|---|---:|---:|---|---|---|---|
| `nat-1-390-touch-score-gameover-reload` | `390×844` 터치 | 350 ms | 4439 ms | `2` / `"2"` (`"2"`) | `{"plays":1,"wins":0}` / `finish`, `next_show` | `0 / 0` | `New best!` 표시 · 리로드 후 `best:flappy="2"` 복원 |
| `nat-2-390-touch-pause-resume-gameover` | `390×844` 터치(일시정지·재개) | 361 ms | 4496 ms | `1` / `"1"` (`"1"`) | `{"plays":1,"wins":0}` / `finish`, `next_show` | `0 / 0` | 헤더 `⏸` 일시정지(`pausedOk: true`) → `Resume` 카운트다운 복귀(`resumedOk: true`) 후 득점·충돌 완주 |
| `nat-3-1440-keyboard-score-gameover-reload` | `1440×900` 키보드 `Space` | 359 ms | 2546 ms | `1` / `"1"` (`"1"`) | `{"plays":1,"wins":0}` / `finish`, `next_show` | `0 / 0` | `Space` 비행·득점·충돌·리로드 복원 정상 |
| **요약** | 2뷰포트 | 350~361 ms | 2546~4496 ms | **3/3 완주** | `finish`·저장 정상 | **총 `0 / 0`** | 전 판 비-API 오류 `0 / 0` |

- **조작·물리·rAF·접근성 프로브 (`390×844` 터치 + `1440×900` 데스크톱)**:
  - **모바일 `390×844` 비행 중 HUD `76px ↔ 44px` 왕복 바운스 (`hudDigitWidthBounce390`)**: `compactHeader`·`tabular-nums` 미사용 + `PauseButton` 고정 자리 때문에 `Score 0`(HUD `76px`, `boardTopY: 310.5`) → `Score 1`(좁은 숫자 `1`로 1행 스냅: HUD `44px`, `boardTopY: 278.5`, **`-32px` 비행 중 보드 급상승**) → `Score 2`(HUD `76px`, `boardTopY: 310.5`, **`+32px` 비행 중 보드 급하강**)로 파이프를 지날 때마다 화면이 위아래로 출렁인다(`bouncesMidFlight: true`, `04.png`→`05.png`→`06.png`).
  - **`400ms` 오버레이 관통 쉴드 부재 (`overlayShield400ms`)**: 충돌 직후 `game-over` 마운트 **`45ms`** 시점에 `Try again` 버튼이 이미 `pointerEvents: "auto"`이며, **`76ms`** 클릭으로 모달이 즉시 닫히고 `idle`(`gate-ready`)로 초기화된다(`has400msShield: false`, `dismissedImmediately: true`). 빠른 연타가 본질인 Flappy에서 충돌 순간 실수 재시작 위험이 극심하다.
  - **`idle` / `paused` / `over` rAF 무한 공회전 (`rafAndAudioLifecycle`)**: `500ms` 창 기준 `idle` **`61회`**, `playing` **`61회`**, `paused` **`60회`**, `over` **`61회`**로 모든 정지 상태에서 rAF가 멈추지 않고 연속 회전한다(`spinsWhileIdle: true`, `spinsWhilePaused: true`, `spinsWhileOver: true`). 단, SPA 홈(`/`) 언마운트 후 `400ms` 잔존 rAF는 `0회`, `AudioContext`는 `created: 1 / closed: 1`로 언마운트 누수는 없다.
  - **키보드 단축키 가로채기·`visibilitychange` vs `window.blur`·UX #8·`PlayZone` 데드존 (`interactionGuards`)**:
    - `GameFlappy.tsx:315-322`에 수정자·IME·반복 가드가 전무해 `Ctrl+Space`, `Meta+ArrowUp`, `Alt+Space`, `isComposing+Space`, `repeat+Space` **5/5 모두 `defaultPrevented: true` 및 `startedGame: true`**로 브라우저 단축키를 가로채고 게임을 시작/플랩한다. 게임오버 중 비포커스 `Space`도 `defaultPrevented: true`(재시작 미동작)이며, 포커스된 `Try again` 위 `Space`만 `:317` 예외로 재시작 동작(`spaceOnFocusedTryAgainRestarts: true`).
    - `visibilitychange(hidden)`는 `useGameGate`가 자동 일시정지하고 복귀 시 정지 상태를 유지한다(`pausedOnHidden: true`, `staysPausedOnReturn: true`). 반면 **`window.blur`는 정지하지 않아**(`pausedOnBlur: false`) 창 포커스 상실 후 `250ms` 동안 새가 계속 이동·낙하한다(`birdY 153→164`, `continuedMovingOnBlur: true`).
    - **UX #8 실패**: 득점 중(`scoreBefore: 1`) 헤더 `New Game` 1클릭이 확인 없이 즉시 `Score 0`·`gate-ready`로 초기화한다(`resetsWithoutConfirm: true`).
    - **`PlayZone top={0.12}` 데드존**: 보드 상단 12%(`43px`) 지점(`y=6%`) 탭이 무시되어 게임 시작·플랩이 먹지 않는다(`tapAtTop6PctIgnored: true`).
  - **`prefers-reduced-motion: reduce` `.anim-float` DOM 영구 고착 (`reducedMotionFloatLeak`)**: `GameFlappy.tsx:345`가 `float: true`를 전달해 `GameShell.tsx:45`의 `skipFloat` 분기(`float === 'above'`)를 타지 못하므로, `reduced-motion`에서 `Score 2` 도달 후 `900ms`가 지나도 `.anim-float` 요소 **`2`개(`["+1","+1"]`, `animationName: "none"`)가 영구 고착**된다.
  - **물리 `dt` 클램프·난이도 곡선·메달 (`physicsDtStability`)**: `GameFlappy.tsx:201`의 `dt > 2.5` 클램프 + `engine.ts:103-108` 단일 오일러 스텝으로 `dt=1.0` 플랩 상승 고도 **`54px`**가 `dt=2.5` 프레임 드롭 시 **`48.38px`**(`-5.62px`)로 줄고, 1스텝 최대 낙하 이동 **`30px`**(`MAX_FALL 12 × 2.5`)가 새 지름(`26px`)을 초과해 파이프 모서리 터널링 위험이 생긴다. 천장 즉사(`engine.ts:136`), 첫 파이프 도달 **`102.7 frames ≈ 1.71s`**, 난이도 곡선 고정(`GAP=130`, `PIPE_SPEED=2.6`, `PIPE_SPACING=210`), 메달/등급 피드백 **0건**.
  - **모바일 카피 누출 및 OS 이모지 (`mobileCopyAndEmoji`)**: `390×844` 터치 화면에서 `"Tap, click, or press Space to flap..."`, `"Tap / click / Space to flap. Thread the gaps! P pauses."` 등 데스크톱 카피가 그대로 노출되고(`hasDesktopCopyOnMobile: true`), 보드 내 OS 이모지(`🔊`, `⏸`, `▶`)가 혼용되며, 모달 `Try again`과 하단 `"Press New Game to fly again."`이 충돌한다.

- **결정적 장면 캡처 12장** (`docs/team/quality/captures/flappy/01.png` ~ `12.png`, `5bc28f2b`, 고정 시드 `mulberry32(20261222)`):

| 파일 | 뷰포트 (PNG 해상도 · 크기) | 헤더 (`w×h` · 상태) | 캔버스 / 보드 (`w×h` · `boardStretchPx`) | 장면 설명 |
|---|---|---|---|---|
| `01.png` | `390×844` (`780×1688` · `207 KB`) | `358×76` (**2행** · 2줄 `New Game`) | `358×358` (`0px`) | 모바일 390 첫 진입 초기 대기(`scrollY=0`, 남보라 네온 슬랩, `Tap to fly`, 모바일 `Space`/`click` 노출, OS `🔊`/`▶`) |
| `02.png` | `390×844` (`780×1688` · `215 KB`) | `358×76` (**2행**) | `358×358` (`0px`) | 모바일 390 보드·HUD·하단 안내·`PLAY NEXT` 전체 구도(`scrollY=140`) |
| `03.png` | `390×844` (`780×1688` · `206 KB`) | `358×76` (**2행** · `⏸` 출현) | `358×358` (`0px`) | 모바일 390 첫 탭 직후 비행 시작(새 상승 자세, 첫 파이프 우측 진입, 캔버스 테두리·점수 텍스트 부재) |
| `04.png` | `390×844` (`780×1688` · `226 KB`) | `358×76` (**2행**) | `358×358` (`0px`) | 모바일 390 첫 파이프 접근 비행(`Score 0`, 파이프 외곽선 0px·양옆 `1.87:1` 저대비, 지면선 `1.88:1`) |
| `05.png` | `390×844` (`780×1688` · `265 KB`) | `358×44` (**1행 급축소!**) | `358×358` (**보드 `-32px` 급상승!**) | 모바일 390 첫 파이프 통과 득점 직후(`Score 1`, 좁은 숫자 `1`로 HUD `76→44px` 점프 + `+1` 팝업이 숫자 `1`에 겹침) |
| `06.png` | `390×844` (`780×1688` · `265 KB`) | `358×76` (**2행 급복귀!**) | `358×358` (**보드 `+32px` 급하강!**) | 모바일 390 연속 비행 중반(`Score 2`, 숫자 `2`로 HUD `44→76px` 재붕괴 + `+1` 겹침, 파이프 2열 동시 통과) |
| `07.png` | `360×740` (`720×1480` · `145 KB`) | `328×76` (**2행** · 2줄 `New Game`) | `328×328` (`0px` · `PLAY NEXT` 클립 `162.5px`) | 소형 모바일 360×740 초기 화면(2행 HUD·2줄 `New Game`, `PLAY NEXT` 제목만 하단 절단 노출) |
| `08.png` | `390×844` (`780×1688` · `204 KB`) | `358×76` (**2행**) | `358×430` (**팽창 `+72px` · 빈 띠 `72px`**) | 모바일 390 Game Over 모달(`New best!`, `Score: 2 · Best: 2`, `OverlayScoreSubmit`으로 보드 `358→430px` 팽창, `more?` 고아 줄바꿈, `<44px` 3건, `Try again` vs 하단 `New Game` 충돌) |
| `09.png` | `390×844` (`780×1688` · `208 KB`) | `358×76` (**2행**) | `358×358` (`0px`) | 모바일 390 `Try again` 직후 초기화(`Score 0 · Best 2`, `Tap to fly` 대기 복귀) |
| `10.png` | `1440×900` (`1440×900` · `110 KB`) | `400×44` (1행) | `400×400` (`0px` · `768px` 슬랩 내 `52.1%`) | 데스크톱 첫 진입 초기 화면(크림 정원 속 `768px` 남보라 슬랩 `14.06~15.06:1`, 좌우 48% 암흑 여백) |
| `11.png` | `1440×900` (`1440×900` · `142 KB`) | `400×44` (1행 · `⏸` 출현) | `400×400` (`0px`) | 데스크톱 비행 및 파이프 통과(`Score 1 · Best 1`, 단조 네온 격자·무테두리 파이프·인-캔버스 점수 없음) |
| `12.png` | `1440×900` (`1440×900` · `139 KB`) | `400×44` (1행) | `400×400` (`0px` · 카드 `376.2×386`) | 데스크톱 Game Over 모달(`New best!`, `Score: 1 · Best: 1`, `tone="neon"`, 저대비 비활성 `Submit` `3.02:1`, `<44px` 3건) |

- **레이아웃·터치·대비·CVD 실측 (`5bc28f2b`, `flappy-5bc28f2b-before-log.json` 기준)**:
  - **4뷰포트 레이아웃·HUD·폴드·모달 (`overflowX = 0`, `overlayPanel` 내부 스크롤 `0px` 전 구간)**:
    - `360×740`: 콜드 `CLS 0`, Idle HUD **2행 `76px`**(`New Game` `77.6×52px` 2줄), 보드/캔버스 `328×328`(`foldClipPx: 0`, `PLAY NEXT` 클립 `162.5px`), Game Over(`Score 0`) `boardStretchPx: 0px`(`CLS 0.00392`), Game Over(`Score 1+`) **`boardStretchPx: +102px`**(`328→430`, 빈 띠 **`102px`**, `gardenBoardStretchPx: +102px`, `CLS 0.01223`).
    - `360×780`: 콜드 `CLS 0`, Idle HUD **2행 `76px`**, 보드/캔버스 `328×328`(`foldClipPx: 0`, `PLAY NEXT` 클립 `122.5px`), Game Over(`Score 0`) `boardStretchPx: 0px`(`CLS 0.00659`), Game Over(`Score 1+`) **`boardStretchPx: +102px`**(`328→430`, 빈 띠 **`102px`**, `CLS 0.02019`).
    - `390×844`: 콜드 `CLS 0`, Idle HUD **2행 `76px`**(`New Game` `94.6×52px` 2줄 · `Score 1` 시 `44px` 왕복 점프 `±32px`), 보드/캔버스 `358×358`(`foldClipPx: 0`, `PLAY NEXT` 클립 `88.5px`), Game Over(`Score 0`) `boardStretchPx: 0px`(`CLS 0.00171`), Game Over(`Score 1+`) **`boardStretchPx: +72px`**(`358→430`, 빈 띠 **`72px`**, `gardenBoardStretchPx: +40px`, `CLS 0.01609` — 기존 `ledger.md:34` 보고 `358→424px` 이상의 실측 팽창 확정).
    - `1440×900`: 콜드 `CLS 0.00164`, Idle HUD **1행 `44px`**(`New Game` `96.5×44px` 1줄), 보드/캔버스 `400×400`(`foldClipPx: 0`), Game Over(`Score 0`/`1+`) `boardStretchPx: 0px`(`CLS 0.00192`, 패널 `376.2×386`).
  - **`scripts/ux-audit.mjs` (`390×844` 터치)**:
    - **공식 Idle**: `small: []`, `zoomInputs: []`, `overflowX: 0`, `noFeedback: []`, `noSelectCallout: 0`, `touchNone: ["div 358x315"]`, `meta: "width=device-width, initial-scale=1"`.
    - **Game Over (`Score 1+`)**: `overflowX: 0`, `zoomInputs: []`, `noFeedback: []`, **`small: 2건`** (`overlay-submit` `74×38px`, `overlay-leaderboard` `177.2×16px`; 시각 크기 기준 `Try again` `94.1×36px` 포함 `<44px` **3건**).
  - **DOM WCAG 2.1 대비 실측 (`390×844`, `[data-garden-board]` `#2e2342`→`#241c4a` 그라데이션 실반영)**:
    - 판 vs 바깥 크림 종이(`#fffaf0`): 상단 **`14.06:1`** · 하단 **`15.06:1`** (정원 세계관 단절).
    - **텍스트**: Idle `9`건 실패 `0`(최저 `8.40:1`), Playing `6`건 실패 `0`, Paused `10`건 실패 `0`, **Game Over `14`건 중 1건 실패** — `overlay-submit`(비활성) `#6183b0` on `#333261` = **`3.02:1`** (`< 4.5:1` FAIL).
    - **비텍스트 (`< 3.0:1`)**: **Idle `7/9`건 실패**(`Score`/`Best`/`Mute` 면 `1.00~1.01:1`·테두리 `1.67:1`, 보드 래퍼 `1.04:1`) · **Game Over `12/15`건 실패**(`1.00~2.59:1`, 모달 카드 면 `1.05:1`·테두리 `2.59:1`, 이름 입력 면 `1.01:1`·테두리 `1.66:1`, `Submit` 면 `1.25:1`).
    - **포커스 링 3종**: `accent` `#b5e39c`/`#2e2342` (`10.06:1`), `cyan` `#8fd3ff`/`#2e2342` (`9.01:1`), `lime` `#b5e39c`/`#241c4a` (`10.77:1`) — 정상 및 Machado CVD 전원 PASS.
  - **Canvas WCAG 2.1 + Machado (2009) CVD 전수 검산 (`15`쌍 중 `6`쌍 실패, 정상·P/D/T 전원 `< 3.0:1`, 캔버스 `fillText: 0건`)**:
    - **실패 6쌍**: ① 파이프 테두리 **0px 없음** + 파이프 양옆(`#1a5250` on `#201a36`) 정상 **`1.87:1`** (P `1.98` / D `1.79` / T `1.88`), ② 지면선(`#354761` on `#18152c`) 정상 **`1.88:1`** (P `1.93` / D `1.84` / T `1.90`), ③ 새 몸통 vs 파이프 중앙(`#38bdf8` vs `#10b981`) 정상 **`1.18:1`** (P `1.22` / D `1.17` / T `1.25`, 근접 시 실루엣 융합), ④ 파이프 입술 vs 몸통(`#6ee7b7` vs `#10b981`) 정상 **`1.66:1`** (P `1.64` / D `1.69` / T `1.60`), ⑤ 새 날개 vs 몸통(`#0ea5e9` vs `#38bdf8`) 정상 **`1.29:1`** (P `1.28` / D `1.30` / T `1.26`), ⑥ 패럴랙스 격자(`#292347` on `#201a36`) 정상 **`1.13:1`** (장식).
    - **통과 9쌍**: 새 `#38bdf8` vs 하늘 `7.26~8.29:1`, 새 하이라이트 `#e0f2fe` vs 하늘 `14.5:1`, 부리 `#f59e0b` vs 하늘 `7.75:1`, 눈 `#0b1120` vs 하이라이트 `16.41:1`, 파이프 중앙 `#10b981` vs 하늘 `6.13~6.56:1`, 파이프 입술 `#6ee7b7` vs 하늘 `10.91:1` (전부 정상·P/D/T PASS).

- **코드 핵심 줄 번호 (`nl -ba`, Before 커밋 `5bc28f2b` 기준) 및 카피·자동 게이트 대조**:
  - 저장·병합·리더보드·계측: `GameRenderer.tsx:204-205` (`storageKey="best:flappy"`), `GameFlappy.tsx:216-223, 297-300` (`localStorage.setItem`/`getItem`), `:232` (`recordFinish(storageKey.replace(/^best:/, ''))`), `mergeRules.ts:31` (`'flappy': 'max'`), `leaderboard.ts:37` (`flappy: { label: 'Score' }`), `gameMeta.ts:92` (`endless: true`), `gameStats.ts:90-94`.
  - 규칙·엔진·UI 결함 지점: `engine.ts:39-56` (`FIELD_W/H=400`, `BIRD_X=120`, `BIRD_R=13`, `GRAVITY=0.5`, `FLAP_IMPULSE=7.6`, `MAX_FALL=12`, `PIPE_W=58`, `GAP=130`, `PIPE_SPEED=2.6`, `PIPE_SPACING=210`, `GAP_MARGIN=45` 영구 고정), `:84-88` (`hitsPipe`), `:98-140` (`step` 단일 오일러 스텝 · `:135` 지면 · `:136` 천장 즉사); `GameFlappy.tsx:53-59` (`useGameGate` `onBlur` 미연결), `:84-179` (`draw` 밤 네온 하늘·무테두리 파이프·`0.25` 저대비 지면선·`fillText` 0건), `:184-246, 302` (`frame` `idle`/`paused`/`over` 무조건 rAF 재등록·`:201` `dt > 2.5`), `:263-291` (`doFlap`·`restart` UX #8 무확인), `:314-325` (`onKeyDown` `Ctrl`/`Meta`/`Alt`/`isComposing`/`repeat` 가드 누락), `:335-340` (`hint` 모바일 데스크톱 카피 + 모달 재시작 문구 충돌), `:343-354` (`GameShell` `compactHeader` 미사용 · `:345` `float: true` `reduced-motion` 고착), `:367-369` (`PlayZone top={0.12}` 상단 12% 데드존), `:370-380` (`GatePanel`), `:381-393` (`GameOverlay` `tone="neon"`·`400ms` 쉴드 부재·`compact`/`keepSeat`/`quietNext` 미사용·`36px` `Try again`); `gardenRollout.ts:148, 205-242, 249`, `loadingBox.ts:50`, `GameShell.tsx:45-86, 174-209`, `GameOverlay.tsx:92-116, 149-227`, `GatePanel.tsx:97-116`, `useGameGate.ts:147-151`.
  - **카피 ↔ 코드 대조 (모순 0건)**: `registry.ts:912-936`, `gameIntros.ts:69-70`, `objectives.ts:29`, `collections.ts:140` 모두 단일 탭/Space 조작·고정 130 간극·400 높이·천장/지면/파이프 즉사·우측 끝 통과 시 득점 규칙과 일치한다.
  - **자동 게이트 현황 (`5bc28f2b`)**: `vitest` 8파일 **186/186 통과**(`flappy/engine.test.ts` 16, `arcadeGate.test.tsx` 12, `gameStats.consistency.test.ts` 110, `metrics-unscored-rank.test.mjs` 18, `GameShell.test.tsx` 11, `mergeRules.test.ts` 8, `trademarkNames.test.ts` 6, `gardenRollout.test.ts` 5 — 단 `GameFlappy.test.tsx` 단독 컴포넌트 스위트 부재), `node scripts/checks/consistency.mjs` **`게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`**, `pnpm build` **325/325 통과**. `e2e/smoke.spec.ts:669-672, 1761`과 `e2e/garden-frame.spec.ts:186, 191`은 보드 가시성·초기 텍스트만 검사해 비행 중 HUD 바운스·모달 팽창·400ms 쉴드 부재·rAF 공회전·단축키 가로채기·WCAG/CVD 실패는 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`fl-blind-1-1222`, `fl-blind-2-1222`, `fl-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들 `fl-blind-1222`, PNG `IHDR`/`IDAT`/`IEND` 클린 청크·`mtime 2026-12-22T00:00:00.000Z` 통일, 12/12 SHA-256 일치)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫 10초 | 조작감 | 손맛(피드백·사운드) | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `fl-blind-1-1222` | **3.6** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 7 |
| `fl-blind-2-1222` | **3.8** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 7 |
| `fl-blind-3-1222` | **3.6** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 7 |
| **집계** | **평균 3.67** · **편차 0.2 ≤ 2.0 (3/3 전원 출시 불가 · 8축 100% 일치)** | **출시 불가** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 만장일치 0** | **3/3 전원 1** | **3/3 완벽 일치 7** |

- **3인 공통 치명 결함 TOP 5**:
  1. **[치명] 모바일 `390×844` 비행 중 HUD `76px ↔ 44px` 왕복 점프(`±32px` 보드 출렁임) · `New Game` 2줄 래핑 · `+1` 점수 겹침 (모바일 390 전원 `0/3`)**: 파이프 통과 직후 `Score 0→1→2`에서 헤더 높이가 `76→44→76px`로 튀며 비행 중인 게임 보드 전체가 위아래 `32px` 점프하고, `+1` 플로트가 `Score` 숫자와 직접 겹침(`04`/`05`/`06.png`, `GameFlappy.tsx:343-354`).
  2. **[치명] 모바일 Game Over 모달 보드 세로 팽창(`+72px` `358→430` / `360px` `+102px` `328→430`) · 하단 빈 띠 · `<44px` 터치 타깃 3건 · `more?` 고아 줄바꿈**: 득점 후 게임오버 시 `OverlayScoreSubmit`이 판을 아래로 늘려 캔버스 밑 `72~102px` 빈 띠를 만들고 `Try again`(`36px`)·`Submit`(`38px`)·리더보드 링크(`16px`)가 터치 기준 미달(`08`/`12.png`, `GameFlappy.tsx:381-393`).
  3. **[치명] 크림 정원 포털 vs 남보라 네온 슬랩 충돌(`14.06~15.06:1`) · 무테두리 파이프(`1.87:1`)/지면선(`1.88:1`)/새↔파이프(`1.18:1`) 저대비 · OS 3D 이모지(`🔊`/`⏸`/`▶`)**: 정원 세계관과 단절된 어두운 네온 격자 위에 파이프 외곽선·배경 풍경·인-캔버스 점수가 전무하고 `1440px` 좌우 48%가 암흑 공백(`01`~`12.png`, `gardenRollout.ts:148, 205-242, 249`).
  4. **[치명] 모바일 데스크톱 카피 누출(`Space`/`click`/`P pauses`) · 모달 `Try again` vs 하단 `Press New Game` 충돌 · 메달/등급·난이도 변화 부재**: 모바일 화면에 키보드 단축키 안내가 그대로 뜨고, 재도전 안내가 서로 어긋나며, 점수 마일스톤 메달·속도/간극 변화가 전혀 없어 재도전 동기가 약함(`01`~`09`/`12.png`).
  5. **[코드·실측 추가 확정 결함] `400ms` 오버레이 쉴드 부재(`76ms` 즉시 오작동 리셋) · `idle`/`paused`/`over` rAF 무한 공회전(`60~61회/500ms`) · `Ctrl`/`Meta`/`Alt`/`isComposing`/`repeat` 단축키 가로채기 · `window.blur` 미정지 · UX #8 무확인 리셋 · `PlayZone` 상단 12% 데드존 · `reduced-motion` `.anim-float` 고착 · `dt=2.5` 물리 편차(`-5.62px`)**.

---

## 4. 장부 8항목 기준 채점 — 총합 `7 / 24`

> ※ 장부 8항목 `[1, 1, 1, 1, 1, 1, 0, 1]` = 총합 **`7 / 24`**는 3인 블라인드 각 축 중앙값(`[1, 1, 1, 1, 1, 1, 0, 1]`) 및 3인 개별 합계(`7·7·7`)와 **100% 완벽 일치**한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`5bc28f2b`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `350~361ms`·`Tap to fly` 게이트는 명확하나, 초기부터 모바일 2행 `76px` HUD·2줄 `New Game`·미플레이 `Best 0`·모바일 `Space`/`click` 오표기·무테두리 어두운 캔버스·첫 파이프 `1.71s` 급접근이 첫인상을 저해 (블라인드 3/3 전원 `1`). |
| 2. 조작감 | **1** | 첫 탭=시작+플랩·`P`/`⏸` 일시정지·`visibilitychange` 자동 정지는 동작. 치명 감점: **`400ms` 오버레이 쉴드 부재(`76ms` 클릭 즉시 리셋)**, `Ctrl`/`Meta`/`Alt`/`isComposing`/`repeat` 5/5 단축키 가로채기, `window.blur` 미정지(`y 153→164`), UX #8 1클릭 무확인 리셋, `PlayZone` 상단 12% 데드존, 모달 `<44px` 3건(`36`/`38`/`16px`), `dt=2.5` 상승 고도 `-5.62px` 편차 (블라인드 3/3 전원 `1`). |
| 3. 손맛 | **1** | 날갯짓 틸트·사망 플래시/흔들림·`useGameSound`·SPA 언마운트 `AudioContext` `1/1 close`는 정상. 감점: **`idle`/`paused`/`over` rAF `60~61회/500ms` 상시 공회전**, `+1` 팝업이 점수 숫자에 겹치고 `reduced-motion`에서 **2/2 영구 고착**, 캔버스 내 득점/통과 연출·날개 깃털/배경 속도감 부재 (블라인드 3/3 전원 `1`). |
| 4. 읽기 쉬움 | **1** | Idle 텍스트(`8.40:1+`)와 포커스 링(`9.01~10.77:1`)은 통과하나 **DOM 비텍스트 Idle `7/9`·Game Over `12/15` + Game Over 텍스트 `Submit`(`3.02:1`) 실패**, **Canvas 6/15쌍 정상·Machado CVD 전원 실패**(파이프 테두리 0px·양옆 `1.87:1`·지면선 `1.88:1`·새↔파이프 `1.18:1`), 인-캔버스 점수 `0`건, 모달 `Try again` vs 하단 `Press New Game` 충돌 (블라인드 3/3 전원 `1`). |
| 5. 난이도 곡선 | **1** | 파이프 간극 높이 무작위 변동(`GAP_MARGIN=45`, `engine.ts:61-65`)과 기본 리듬은 성립하나, `GAP=130`·`PIPE_SPEED=2.6`·`PIPE_SPACING=210` 영구 고정·천장 즉사·초반 적응 구간 부재로 점수 증가에 따른 진행감이 없음 (블라인드 3/3 전원 `1`). |
| 6. 다시 하고 싶음 | **1** | `best:flappy` 영구 저장/리로드 복원·`stats:flappy`·`'finish'` 비콘·주간 리더보드(`leaderboard.ts:37`) 연동은 정상이나, **동/은/금/백금 메달·등급·마일스톤 피드백이 전무**하고 `400ms` 쉴드 부재로 기록 확인 전 실수 리셋 위험이 큼 (블라인드 3/3 전원 `1`). |
| 7. 모바일 390 | **0** | **3인 만장일치 `0/3`**: `overflowX = 0`이나 **비행 중 `Score 0→1→2`에서 HUD `76→44→76px` 왕복 붕괴(`±32px` 보드 점프)**, Game Over **`boardStretchPx +72px`(390)/`+102px`(360)** 빈 띠 팽창(`CLS 0.012~0.020`), 모달 `<44px` 3건(`ux-audit` Game Over `small: 2건`), `PlayZone` 상단 12% 데드존, 모바일 `Space`/`click`/`P pauses` 오표기가 집중 (블라인드 `0·0·0`). |
| 8. 세계관 | **1** | 상단 R7f 크림 정원 셸은 유지되나, 내부가 `GARDEN_PAPER_BOARD` 미편입 다크 네온 퍼플 슬랩(`14.06~15.06:1`) + 추상 네온 그리드 + OS 이모지(`🔊`/`⏸`/`▶`) + `GameOverlay tone="neon"` + `1440px` 좌우 48% 암흑 공백으로 정원 세계관과 단절됨 (블라인드 3/3 전원 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, `7 → 18 / 24`, 저장 키·공용 셸 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, `src/components/game-shell/GatePanel.tsx`, 기존 저장 키·형식(`GameFlappy.tsx:219, 297`, `best:flappy` 평문 양의 정수 `max`, `mergeRules.ts:31`, `leaderboard.ts:37`), `recordFinish` 호출 줄(`GameFlappy.tsx:232` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/flappy/engine.ts` 기존 export 계약(`FIELD_W`/`FIELD_H`/`BIRD_X`/`BIRD_R`/`GRAVITY`/`FLAP_IMPULSE`/`MAX_FALL`/`PIPE_W`/`GAP`/`PIPE_SPEED`/`PIPE_SPACING`/`GAP_MARGIN`/`nextGapY`/`spawnPipe`/`newGame`/`step`) 및 단위 테스트 16건 호환, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 계약에는 파괴적 변경이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] 정원 종이 판 테마(`GARDEN_PAPER_BOARD` + `flappy/garden.ts`) · 낮/노을 정원 하늘·윤곽선 있는 울타리/대나무 파이프·선명한 잔디 지면·인-캔버스 큰 점수 · 4뷰포트 1행 `44px` `tabular-nums` 고정 HUD(`CLS 0`, 비행 중 점프 `0px`) · `GameOverlay tone="cozy" compact keepSeat quietNext` (`boardStretchPx 0px`) · 모바일 카피/플랫 SVG**
   - **코드 근거**: `gardenRollout.ts:148, 205-242, 249` (다크 퍼플 `14.06~15.06:1` 단절), `GameFlappy.tsx:84-179, 335-393` (비행 중 HUD `76↔44px` `±32px` 바운스, `New Game` 2줄, Game Over `+72/+102px` 빈 띠 팽창, DOM 비텍스트 `7~12`건·텍스트 `Submit 3.02:1` 실패, Canvas 6/15쌍 정상·CVD 실패, 파이프 테두리 0px, OS 이모지 `🔊`/`⏸`/`▶`, 모바일 `Space`/`click`/`P pauses` 누출, `Try again` vs `New Game` 충돌).
   - **수정 내용**: ① `flappy`를 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 편입하고 `src/lib/games/flappy/garden.ts` 정원 팔레트(따뜻한 낮/노을 하늘 + 원경 정원 실루엣 + **굵은 잉크 윤곽선(`≥2px`)·입술·하이라이트가 있는 정원 파이프** + **고대비 잔디/흙 지면 띠** + **고대비 정원 참새/파랑새 실루엣** + 캔버스 상단 고대비 큰 점수)로 **DOM·Canvas WCAG 2.1 전 항목 0실패** 및 **Machado Protan/Deutan/Tritan 전원 `≥3.0:1`** 확보, ② `GameShell compactHeader` + `newGameVariant="ghost"` + `loadingBox.ts:50` 정합으로 `360×740`·`360×780`·`390×844`·`1440×900` 전 뷰포트 및 `0~999` 점수에서 **1행 `44px` 고정 HUD(`CLS 0`, 비행 중 `0px` 점프)**·미플레이 `Best —`·데스크톱 균형 프레임 달성, ③ `GameOverlay tone="cozy" compact keepSeat quietNext`로 **`boardStretchPx === 0px`**·전 버튼/링크 `≥44px`·재시작 안내 일원화, ④ 모바일 터치 전용 안내(`Tap anywhere to flap`)와 데스크톱 안내(`Space / Click · P pauses`) 분기 및 플랫 SVG 아이콘 교체.
   - **사전 가설 Ha**: `세계관` **+2** (`1 → 3`) · `모바일 390` **+2** (`0 → 2`) · `첫 10초` **+2** (`1 → 3`) · `읽기 쉬움` **+1** (`1 → 2`).

2. **[Hb] `400ms` 오버레이 관통 방어 쉴드 · `idle`/`paused`/`over` rAF `0`공회전 · 키보드 수정자/IME/`repeat` 가드 & `window.blur` 자동 정지 · `PlayZone` 상단 데드존 해소 · UX #8 2탭 리셋 · 캔버스 득점 팝업(`reduced-motion` `0`고착) · 고정 서브스텝 물리 안정화**
   - **코드 근거**: `GameFlappy.tsx:53-59, 184-246, 277-332, 345, 367-369, 381-393` (`76ms` 관통 리셋, rAF `60~61회/500ms` 상시 공회전, `Ctrl`/`Meta`/`Alt`/`isComposing`/`repeat` 5/5 가로채기, `window.blur` 미정지, UX #8 무확인 리셋, 상단 12% 데드존, `float: true` `reduced-motion` 2/2 고착, `dt=2.5` 상승 고도 `-5.62px` 편차).
   - **수정 내용**: ① Game Over 직후 **`400ms` 오버레이 `pointer-events-none` 및 키보드 입력 쉴드** 적용(연타 중 실수 재시작 완전 차단, `45ms` 차단 / `450ms` 통과), ② `idle`·`paused`·`over` 상태에서 **rAF `0`공회전**(상태 전환·리사이즈·사망 플래시 종료 시 루프 중단) 및 SPA 언마운트 `AudioContext`/rAF 0누수 유지, ③ `onKeyDown`에 `e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.repeat` 가드와 게임오버 중 비포커스 `Space` 비가로채기 추가 + `window.blur` 자동 정지 연결, ④ 보드 전 영역 탭 반응(스크롤 띠를 방해하지 않으면서 상단 데드존 해소) + 진행 중 `New Game` **UX #8 2탭 확인**, ⑤ `GameShell` `float` 제거 후 캔버스 통과 지점 `+1` 팝업·날갯짓 깃털/파티클 연출(`reduced-motion` 정적 표시·`.anim-float` 고착 **0**), ⑥ 프레임 드롭 시 `dt` 고정 소단위 서브스텝 적분으로 `dt=2.5`에서도 플랩 궤적·충돌 판정 일치.
   - **사전 가설 Hb**: `조작감` **+1** (`1 → 2`) · `손맛` **+1** (`1 → 2`).

3. **[Hc] 초반 완충·점진적 난이도 곡선(속도·간극 리듬) + 동/은/금/백금 정원 메달·마일스톤 코칭**
   - **코드 근거**: `engine.ts:39-56, 115-138` (고정 `GAP=130`/`PIPE_SPEED=2.6`/`PIPE_SPACING=210`, 첫 파이프 `1.71s`, 난이도 곡선 0), `GameFlappy.tsx:381-393` (메달/등급·다음 목표 코칭 0).
   - **수정 내용**: ① 기존 `engine.ts` 순수 export 계약 및 단위 테스트 16건을 보존하면서, 런 진행 계층에서 **첫 파이프 여유 리드인 + 점수 구간별 완만한 속도/리듬 상승(예: `10+`/`20+`/`35+` 바람·시간대 배경 전환과 점진 가속)**으로 초반 진입 장벽은 낮추고 중후반 긴장감을 강화, ② **4단계 정원 메달(Bronze `5+` · Silver `15+` · Gold `30+` · Sun Crown `50+`, 플랫 SVG + 색각 라벨)**과 결과 모달 다음 메달/신기록까지 남은 파이프 수 코칭(`"3 more for Bronze"` / `"2 away from Best"`)을 제공해 재도전 루프를 강화(새 `localStorage` 키 0).
   - **사전 가설 Hc**: `난이도 곡선` **+1** (`1 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+11** (장부 **`7 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[3, 2, 2, 2, 2, 2, 2, 3]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`3.67 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.3 / 10`**, 개선폭 **`Δ ≥ +3.5`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `flappy` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·`recordFinish`·기존 엔진 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, `src/components/game-shell/GatePanel.tsx`, 기존 저장 키·형식(`GameFlappy.tsx:219, 297`, `best:flappy` 평문 양의 정수 `max`, `mergeRules.ts:31`, `leaderboard.ts:37`), `recordFinish` 호출 줄(`GameFlappy.tsx:232` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/flappy/engine.ts` 기존 export 계약 및 `engine.test.ts` 16건 호환, `arcadeGate.test.tsx` 12건 호환, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 테스트 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트 테스트 신규 작성 및 2방향 오답 검사 선행 (`src/components/games/GameFlappy.test.tsx`)**:
   - 현재 부재한 `GameFlappy.test.tsx`를 선행 작성해 기존 계약(첫 탭 시작+플랩·`best:flappy`/`stats:flappy` 저장·`Pause`/`Resume` 카운트다운)을 유지하면서 새 단언(1행 `44px` `tabular-nums` HUD 및 `Score 0→1→2` `0px` 바운스, `400ms` 오버레이 쉴드 `45ms` 차단/`450ms` 통과, `idle`/`paused`/`over` rAF `0`공회전, `Ctrl`/`Meta`/`Alt`/`isComposing`/`repeat`/게임오버 키보드 가드, `window.blur` 자동 정지, UX #8 2탭 리셋, 상단 탭 반응, `reduced-motion` `.anim-float` 고착 `0`, 고정 서브스텝 `dt=2.5` 물리 안정성, 점진 난이도 곡선 및 4단계 정원 메달·코칭, 모바일/데스크톱 카피 분기)이 main 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/checks/consistency.mjs --strict` 모순 0건, `flappy/engine.test.ts`·`GameFlappy.test.tsx`·`arcadeGate.test.tsx`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts` 통과 확인, UI·곡선·메달이 바뀐 `/flappy` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `flappy/garden.ts` 전 상태 DOM·Canvas 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`(WCAG **0실패**) + Machado Protan/Deutan/Tritan 전원 `≥3.0:1` + 플랫 SVG + `360×740`·`360×780`·`390×844`·`1440×900` 4뷰포트 1행 `44px` 고정 HUD(`CLS 0`, 비행 중 점프 `0px`)·`0px` 폴드 클리핑·`boardStretchPx === 0px` + `node scripts/ux-audit.mjs` `/flappy`(초기·플레이·종료) `small: []`·`zoomInputs: []`·`noFeedback: []` + `reduced-motion` 0고착 + `rAF` 0공회전 + `AudioContext` 0누수 + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.3 / 10`** (`Δ ≥ +3.5`) · 장부 **`7/24 → ≥18/24`** 목표 검증.
