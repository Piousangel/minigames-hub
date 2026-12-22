# Paddle Ball (`pong`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`9a758e974600655879e15140c8e22d8ee0124683`** (`9a758e97` — 본 문서의 모든 `GamePong.tsx`/`engine.ts` 줄 번호와 실측 수치는 `9a758e97` 기준)
> 캡처 경로: `docs/team/quality/captures/pong/01.png` ~ `12.png` (12장) · 계측 로그 `docs/team/quality/captures/pong/pong-9a758e97-before-log.json` (로컬 정적 빌드 `out/` · `?ref=qa` · `/api/**`·`/s/**` 스텁 · `baseUrl: "static-out-bundle"`)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-23.md`)**: `pong`은 최근 4일 지표에서 `12-20` **77위(`0명 / 0건`)**, `12-21` **76위(`0명 / 0건`)**, `12-22` **77위(`0명 / 0건`)**, `12-23` **72위(`0명 / 0건`)**를 기록했으며(`2026-12-23` 창 `2026-12-08 01:18 ~ 2026-12-22 01:18 UTC`, 90개 미점검 대상 중 72위, 1위 `duplex` `4명/4건`·동률 판정 `connect-four`), 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다(`scripts/metrics-unscored-rank.mjs` 단독 CLI 실행은 로컬 자격 증명 부재로 `측정 없음(CF_ACCOUNT_ID·CF_API_TOKEN 없음)` 확인).
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 4일 지표(`2026-12-20` ~ `2026-12-23`) 모두 상위 10 표 미등재(14일 누적 `0명 / 0건`).
- **기준값 판정**: `view 0`, `n = 0 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측·저장 확인 (정상, 단 `try/catch` 미감쌈)**: `src/components/GameRenderer.tsx:190-191`이 `storageKey="best:pong"`을 전달하고, `src/components/games/GamePong.tsx:83-92, 267-268`에서 플레이어 승리 시 `localStorage.setItem(storageKey, String(next))`(`:85`, `best:pong` 평문 양의 정수 누적 승수 `max`, `src/lib/auth/mergeRules.ts:34`, `src/lib/leaderboard.ts:87` `pong: { label: 'Wins' }`)를 저장하며, 경기 종료 시 `recordResult(storageKey.replace(/^best:/, ''), { won: s.winner === 'player' })`(`:91`)를 호출해 `stats:pong` (`{"plays":1,"wins":0}`) 및 `/api/hit` `'win'`/`'lose'` 비콘을 송신한다(`src/lib/games/gameMeta.ts:85` 승패형 규약 및 `src/lib/gameStats.ts:72-84` 적합). 단 `:85`·`:267` `localStorage` 접근에 `try/catch` 방어가 없다. 자연 플레이 3판 전원 `stats:pong` 리로드 복원 및 `'lose'`/`'next_show'` 비콘 정상 송신이 실측 확인됨.

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성 프로브 요약 (`9a758e97`, 프로덕션 `out/`)

- **자연 플레이 3판** (`naturalRuns`, 실 `Math.random`·실 `Date.now` · 100% 헤드리스 Playwright · `/pong?ref=qa` · `/api/**`·`/s/**` 차단):

| 판 ID | 뷰포트·입력 | 첫 준비(`firstReadyMs`) | 플레이 시간(`elapsedMs`) | 최종 점수 / `best:pong` (리로드) | `stats:pong` / `/api/hit` | 비-API 콘솔 / 페이지 오류 | 특수 검증 |
|---|---|---:|---:|---|---|---|---|
| `nat-1-390-touch-loss-reload` | `390×844` 터치/포인터 | 173 ms | 13935 ms | `0–7` / `null` (`null`) | `{"plays":1,"wins":0}` / `lose`, `next_show` | `0 / 0` | 자연 패배 완주 · 리로드 후 `stats:pong` 복원 |
| `nat-2-390-touch-pause-resume-play-reload` | `390×844` 터치 + 일시정지·재개 (`reducedMotion`) | 153 ms | 14186 ms | `0–7` / `null` (`null`) | `{"plays":1,"wins":0}` / `lose`, `next_show` | `0 / 0` | 헤더 `⏸` 일시정지(`pausedOk: true`) → `Resume` 카운트다운 복귀(`resumedOk: true`) 완주 · `anim-board-in: none` |
| `nat-3-1440-keyboard-hard-gameover-reload` | `1440×900` 키보드(`↑`/`↓`) + Hard | 172 ms | 13929 ms | `0–7` / `null` (`null`) | `{"plays":1,"wins":0}` / `lose`, `next_show` | `0 / 0` | `Hard` 전환 · 화살표 조작 · 완주 · 리로드 복원 정상 |
| **요약** | 2뷰포트 | 153~173 ms | 13929~14186 ms | **3/3 완주** | `lose`·저장 정상 | **총 `0 / 0`** | 전 판 비-API 오류 `0 / 0` |

- **조작·물리·rAF·접근성 프로브 (`390×844` 터치 + `1440×900` 데스크톱)**:
  - **터치 좌측 `12%` 패들 데드존 및 드래그 이탈 시 패들 정지 (`interactionGuards.touchControl`)**: 플레이어 패들은 캔버스 좌측 **`4.6%~7.1%`**(`PLAYER_X=22`, `PADDLE_THICK=12` / `FIELD_W=480`)에 놓여 있으나 `GamePong.tsx:387`의 `<PlayZone left={0.12} right={0.12} />`가 좌측 **`12%`**를 제외해, 안내 문구(`"Drag the left paddle"`)대로 **패들을 직접 터치하면 시작·조작이 완전 무시**된다(`leftPaddleTouchIgnoredOnStart: true`). 게다가 `setPointerCapture`가 없어 중앙(`x=50%`)에서 드래그를 시작해 `y=0.192`까지 이동한 뒤 손가락이 패들 위치(`x=6%`, `y=80%`)로 미끄러지면 `inPlayZone(e)`가 `false`가 되어 **패들이 `0.192`에 즉시 얼어붙는다**(`freezesWhenFingerDriftsOverPaddle: true`). 또한 `onPointerMove`(`:282-291`)가 `'paused'`만 차단하고 `'ready'`/`'countdown'`을 차단하지 않아 시작 전 마우스 위치로 시작 직후 패들이 점프한다.
  - **`idle` / `paused` / `over` rAF 무한 공회전 (`rafAndAudioLifecycle`)**: `500ms` 창 기준 `idle` **`60회`**, `playing` **`60회`**, `paused` **`61회`**, `over` **`61회`**로 모든 정지 상태에서 rAF가 멈추지 않고 매 프레임 전체 캔버스를 재렌더한다(`spinsWhileIdle: true`, `spinsWhilePaused: true`, `spinsWhileOver: true`). SPA 홈 언마운트 후 `400ms` 잔존 rAF는 `0회`이며 `AudioContext`는 언마운트 전 `created: 1 / closed: 0`, 언마운트 후 `created: 2 / closed: 1`이다.
  - **`400ms` 오버레이 관통 쉴드 부재 (`overlayShield400ms`)**: 게임오버 마운트 직후 **`22ms`** 시점에 `overlay`·`button`·`nextLink` 모두 `pointerEvents: "auto"`이며, 조기 클릭 시 모달이 즉시 닫히고 `0–0`으로 리셋된다(`has400msShield: false`, `dismissedImmediatelyOnEarlyClick: true`).
  - **키보드 수정자/IME/반복 가로채기 · `window.blur` 미정지 · UX #8 무확인 리셋 · 경기 중 난이도 무확인 전환 (`interactionGuards`)**:
    - `GamePong.tsx:304-326`에 수정자·IME·반복 가드가 전무해 `Ctrl+ArrowUp`, `Meta+ArrowDown`, `Alt+ArrowUp`, `isComposing+ArrowUp`, `repeat+ArrowUp` **5/5 모두 `defaultPrevented: true` 및 `startedGame: true`**로 브라우저 단축키를 가로채고 게임을 강제 시작한다(`W`/`S`는 `false` 미지원, 게임오버 중 `ArrowUp`도 `arrowUpOnGameOverPrevented: true`).
    - `visibilitychange(hidden)`은 자동 일시정지 후 복귀 시에도 정지를 유지한다(`pausedOnHidden: true`, `staysPausedOnReturn: true`). 반면 **`window.blur`는 일시정지하지 않는다**(`pausedOnBlur: false`, `useGameGate.ts:150-155`는 키 해제만 수행).
    - **UX #8 실패**: 득점 중(`0–1`) 헤더 `New Game` 1클릭이 확인 모달/2탭 가드 없이 즉시 `0–0`으로 초기화한다(`resetsWithoutConfirm: true`). 경기 중 `Hard` 난이도 전환도 확인·리셋 없이 `difficultyRef`를 즉시 변이한다(`silentlyMutatesMidMatch: true`).
  - **물리 터널링·AI·콘텐츠 깊이 결함 (`physicsAndAiAudit`)**: `engine.ts:15-39, 144-222` + `GamePong.tsx:178-179`의 `480×480` 1:1 정사각 코트 + 단일 오일러 스텝(`dt <= 2.5`)에서 최대 속도(`MAX_SPEED = 11`) 시 1스텝 이동량 **`27.5px`**가 패들 충돌 창 폭 **`24px`**(`PLAYER_FRONT 34 − (PLAYER_X − PADDLE_THICK) 10`)를 초과해 임계 속도 **`9.6`** 이상 프레임 드롭 시 **패들 터널링이 발생**한다(`canTunnelThroughPaddleAtDt2_5: true`). 패들 속도/스핀 전달 `0`, 재서브 방향 예고 `0`, 득점 후 재서브 각도 `±14°`(`total % 2 === 0 ? 0.4 : -0.4 * 35°`) 결정적 고정, CPU(`Easy 3.4` / `Hard 5.6`, 데드존 `5px`)는 공이 멀어질 때도 단순 비례 추적, 포인터 입력 시 패들 즉시 텔레포트, 3단계 난이도·로컬 2P·랠리 카운터·매치포인트 연출 전무.
  - **모바일 카피 누출·OS 이모지·`reduced-motion` (`mobileCopyAndEmoji`, `reducedMotion`)**: `390×844` 터치 화면에서 `"Drag or move with your mouse / ↑ ↓. First to 7 wins."`, `"P pauses."` 등 데스크톱 문구가 노출되고(`hasDesktopCopyOnMobile: true`), OS 이모지(`🔊`, `▶`, `⏸`)가 혼용되며, 모달 `Try again`과 하단 `"Press New Game to try again."`이 충돌한다. `reducedMotion` 환경에서 `anim-board-in`은 `none`이나 `GamePong.tsx:343`이 `float: true`를 넘겨 `GameShell.tsx:44-49`의 `skipFloat`(`float === 'above'`) 분기를 회피하는 구조적 결함이 잔존한다.

- **결정적 장면 캡처 12장** (`docs/team/quality/captures/pong/01.png` ~ `12.png`, `9a758e97`, `IHDR`/`IDAT`/`IEND` 클린 · 12/12 SHA-256 일치 · 빈 화면 0 · 오류 0/0):

| 파일 | 뷰포트 (PNG 해상도 · 크기) | 헤더 (`w×h` · 행 수) | 캔버스 / 보드 (`w×h` · `boardStretchPx`) | 장면 설명 |
|---|---|---|---|---|
| `01.png` | `390×844` (`780×1688` · `222 KB`) | `358×76` (**2행** · 2줄 `New Game` `52px`) | `358×358` (`0px`) | 모바일 390 초기 진입(`scrollY=0`, 남보라 네온 슬랩, `Tap or press ↑ ↓ to serve`, `Easy`/`Hard` `24px`, OS `🔊`/`▶`) |
| `02.png` | `390×844` (`780×1688` · `224 KB`) | `358×76` (**2행**) | `358×358` (`0px`) | 모바일 390 하단 스크롤 구도(`scrollY=160`, 보드 + 하단 안내 + `PLAY NEXT`·일일 스트릭) |
| `03.png` | `390×844` (`780×1688` · `187 KB`) | `358×76` (**2행** · `⏸` 출현) | `358×358` (`0px`) | 모바일 390 플레이 시작 직후(900ms 재서브 대기, 중앙 공·양 패들, 서브 방향 예고 0, 저대비 점선 네트 `1.84~1.88:1`) |
| `04.png` | `390×844` (`780×1688` · `188 KB`) | `358×76` (**2행**) | `358×358` (`0px`) | 모바일 390 랠리 진행 중(시안 트레일·양 패들 이동, 인-캔버스 점수/랠리 표시 전무) |
| `05.png` | `390×844` (`780×1688` · `187 KB`) | `358×76` (**2행** · 점프 `0px`) | `358×358` (`0px`) | 모바일 390 득점 변화 순간(`You 0 - CPU 1`, HUD 고정 `76px`, 득점 연출·피드백 배너 없음) |
| `06.png` | `390×844` (`780×1688` · `213 KB`) | `358×76` (**2행**) | `358×358` (`0px`) | 모바일 390 경기 중 `Hard` 전환 + `Paused` 오버레이(`You 0 - CPU 1`, `Resume` 포커스, `Press P to resume` 데스크톱 카피) |
| `07.png` | `360×740` (`720×1480` · `157 KB`) | `328×114` (**3행 붕괴!** · 2줄 `New Game`) | `328×328` (`0px` · 하단 힌트 2줄 `40px`) | 좁은 모바일 `360×740` 진입(`scrollY=0`, HUD **3행 `114px`** 과점유, `PLAY NEXT` 클립 `200.5px`) |
| `08.png` | `390×844` (`780×1688` · `237 KB`) | `358×76` (**2행**) | `358×358` (`0px` · CTA `36.3px`) | 모바일 390 Game Over 모달(`CPU wins`, `0–7`, `tone="neon"`, `Try again` `36.3px` `<44px`, 하단 `New Game` 안내 충돌) |
| `09.png` | `390×844` (`780×1688` · `187 KB`) | `358×76` (**2행**) | `358×358` (`0px`) | 모바일 390 `Try again` 재시작 직후(`You 0 - CPU 0`, 게이트 없이 즉시 재서브 대기 진입) |
| `10.png` | `1440×900` (`1440×900` · `117 KB`) | `400×72` (**2행!** · 2줄 `New Game`) | `400×400` (`0px` · `768px` 슬랩 내 `52.1%`) | 데스크톱 초기 진입(`scrollY=0`, 크림 정원 속 `768px` 남보라 슬랩 `14.06:1`, 데스크톱에서도 HUD 2행 `72px`) |
| `11.png` | `1440×900` (`1440×900` · `106 KB`) | `400×72` (**2행**) | `400×400` (`0px`) | 데스크톱 플레이 + 키보드 포커스(`Pause` 버튼 포커스 링, 우측 패들 부근 랠리, 좌우 암흑 공백) |
| `12.png` | `1440×900` (`1440×900` · `124 KB`) | `400×72` (**2행**) | `400×400` (`0px` · 패널 `379.8×309`) | 데스크톱 Game Over 모달(`CPU wins`, `0–7`, `tone="neon"`, CTA `36.3px`) |

- **레이아웃·터치·대비·CVD 실측 (`9a758e97`, `pong-9a758e97-before-log.json` 기준)**:
  - **4뷰포트 레이아웃·HUD·폴드·모달 (`overflowX = 0`, 콜드 `CLS = 0`, 플레이 중 HUD 점프 `0px`, `boardStretchPx = 0px` 전 구간)**:
    - `360×740`: 콜드 `CLS 0`(Game Over `0.000932`), HUD **3행 `114px`**(`New Game` `63×52px` 2줄 · `easy` `43.7×24px` · `hard` `44.7×24px`), 보드/캔버스 `328×328`(`foldClipPx: 0`, `PlayZone` `249.3×328`, 하단 힌트 2줄 `40px`, `PLAY NEXT` 클립 `200.5px`), Game Over **`overlayPanelOverflowPx: 1.2px`**(패널 `331.2×329.2`), CTA `95×36.3px`.
    - `360×780`: 콜드 `CLS 0`(Game Over `0.002037`), HUD **3행 `114px`**, 보드/캔버스 `328×328`(`foldClipPx: 0`, `PLAY NEXT` 클립 `160.5px`), Game Over **`overlayPanelOverflowPx: 0.4px`**(패널 `330.4×328.4`), CTA `94.8×36.3px`.
    - `390×844`: 콜드 `CLS 0`(Game Over `0.000824`), HUD **2행 `76px`**(`New Game` `63×52px` 2줄), 보드/캔버스 `358×358`(`foldClipPx: 0`, `PlayZone` `272.1×358`, `PLAY NEXT` 클립 `68.5px`), Game Over `overlayPanelOverflowPx: 0px`(패널 `361.5×329.2`), CTA `95×36.3px`.
    - `1440×900`: 콜드 `CLS 0`(Game Over `0.000137`), HUD **2행 `72px`**(`New Game` `63×52px` 2줄 — 데스크톱조차 1행 44px 미달), 보드/캔버스 `400×400`(`foldClipPx: 0`, `PlayZone` `304×400`), Game Over `overlayPanelOverflowPx: 0px`(패널 `379.8×309`), CTA `95×36.3px`.
  - **`scripts/ux-audit.mjs` (`390×844` 터치, Idle·Playing 동일)**:
    - **`small: 2건`** (`easy` `44×24px`, `hard` `45×24px` — 높이 44px 미달; 시각 크기 기준 Game Over `Try again`/`Play again` `95×36.3px`도 `<44px`), `zoomInputs: []`, `overflowX: 0`, `noFeedback: []`, `noSelectCallout: 0`, `touchNone: ["div 272x358"]`, `meta: "width=device-width, initial-scale=1"`.
  - **DOM WCAG 2.1 + Machado (2009) CVD 실측 (`390×844`, `[data-garden-board]` `#2e2342` vs 바깥 크림 `#fffaf0` = `14.06:1`)**:
    - **텍스트**: 4상태 전수 PASS — `idle` `14/14`, `playing` `12/12`, `paused` `15/15`, `gameOver` `17/17` (실패 `0`, 정상·CVD 최저 `5.60:1`).
    - **비텍스트 UI (`< 3.0:1`, 총 `23건` 실패 — 정상·P/D/T 전원 실패)**: `idle` `5/7`, `playing` `7/8`, `paused` `5/7`, `gameOver` `6/9` 실패 — `CPU difficulty` 그룹 테두리(`#514566` on `#2e2342`, `1.67:1`)·배경(`1.00:1`), 활성 `easy` 칩(`#424668` on `#2e2342`, `1.61:1`), `Pause`/`Mute` 테두리(`1.67:1`)·배경(`1.00:1`), 게임오버 `overlay-next-game` 표면(`#2e2342` on `#29214f`, `1.01:1`).
  - **Canvas WCAG 2.1 + Machado (2009) CVD 전수 검산 (`15`쌍 중 `9`쌍 정상·CVD 실패, 캔버스 `fillText: 0건`)**:
    - **통과 6쌍**: 공 `#ffffff` vs 캔버스 상/하(`13.37:1`/`15.40:1`), 플레이어 패들 `#38bdf8` vs 상/하(`6.24:1`/`7.19:1`), CPU 패들 `#f472b6` vs 상/하(`5.05:1`/`5.81:1`) — 정상·P/D/T 전원 PASS.
    - **실패 9쌍**: ① 센터 네트 `rgba(140,220,255,0.25)` vs 캔버스 상(`#4a5676` on `#342a48`) **`1.84:1`** (P `1.91`/D `1.80`/T `1.83`) · 하(`#424f6c` on `#29203b`) **`1.88:1`** (P `1.93`/D `1.84`/T `1.88`), ② 볼 트레일 최대(`0.40`) **`2.45:1`** · 중간(`0.20`) **`1.51:1`**, ③ 플레이어 히트 플래시(`#bae6fd` vs `#38bdf8`) **`1.61:1`**, ④ CPU 히트 플래시(`#fbcfe8` vs `#f472b6`) **`1.92:1`**, ⑤ **플레이어(`#38bdf8`) vs CPU(`#f472b6`) 휘도 대비 `1.24:1` (제2색맹 D `1.03:1` · 제1색맹 P `1.65:1` / `ΔE 20.24`, 제3색맹 T `1.36:1`)**, ⑥ 공 vs 플레이어 플래시 **`1.33:1`** · 공 vs CPU 플래시 **`1.38:1`**.

- **코드 핵심 줄 번호 (`nl -ba`, Before 커밋 `9a758e97` 기준) 및 카피·자동 게이트 대조**:
  - 저장·병합·리더보드·계측: `src/components/GameRenderer.tsx:190-191` (`storageKey="best:pong"`), `src/components/games/GamePong.tsx:76-93, 267-268` (`localStorage.setItem`/`getItem` 무 `try/catch`, `:91` `recordResult(storageKey.replace(/^best:/, ''), { won: s.winner === 'player' })`), `src/lib/auth/mergeRules.ts:34` (`pong: 'max'`), `src/lib/leaderboard.ts:87` (`pong: { label: 'Wins' }`), `src/lib/games/gameMeta.ts:85`, `src/lib/gameStats.ts:72-84`.
  - 규칙·엔진·UI 결함 지점: `src/lib/games/pong/engine.ts:15-39` (`FIELD_W/H=480`, `BALL_R=7`, `PADDLE_LEN=84`, `PADDLE_THICK=12`, `PLAYER_X=22`, `START_SPEED=6`, `MAX_SPEED=11`, `SPEEDUP=1.04`, `WIN_SCORE=7`, `CPU_SPEED_EASY=3.4`, `CPU_SPEED_HARD=5.6`), `:80-89` (`PLAYER_FRONT=34`, `withinPaddle`), `:92-116` (`serveFromCenter`, `newGame`), `:129-138` (`cpuTrack` 단순 비례 추적), `:144-222` (`step` 단일 오일러 스텝 · `:148` 즉시 텔레포트 · `:168` `24px` 충돌 창 vs `27.5px` 스텝 터널링 · `:196, 212` `±0.4` 결정적 서브); `src/components/games/GamePong.tsx:33-35` (`KEY_PADDLE_SPEED=9`, `SERVE_HOLD_MS=900`), `:62-73` (`useGameGate` `onBlur` 키 해제만), `:96-160` (`draw` 다크 네온·`0.25` 센터 네트·`fillText` 0), `:163-231, 270` (`idle`/`paused`/`over` 상시 rAF 공회전 · `:178-179` `dt > 2.5`), `:248-260` (`restart` UX #8 무확인), `:282-301` (`onPointerMove`/`onPointerDown` `setPointerCapture` 부재·`ready` 마우스 노출), `:304-326` (`onKeyDown` 수정자/IME/반복 가드 누락·`W`/`S` 미지원·게임오버 화살표 가로채기), `:328-331` (`setDiff` 경기 중 무확인 변이), `:333-338` (`hint` 모바일 데스크톱 카피·모달 충돌), `:340-415` (`GameShell` `compactHeader` 미사용 · `:343` `float: true` · `:348-366` `24px` 난이도 버튼 · `:387` `PlayZone left={0.12}` 패들 데드존 · `:397-412` `GameOverlay tone="neon"`·`400ms` 쉴드 부재·`36.3px` CTA); `src/lib/games/gardenRollout.ts:146, 208-248, 251-263`, `src/lib/games/objectives.ts:22`, `src/lib/games/loadingBox.ts:43`, `src/lib/useGameGate.ts:137-155`, `src/components/game-shell/GameShell.tsx:44-53`, `src/components/game-shell/GatePanel.tsx:98-117`, `src/components/game-shell/GameOverlay.tsx:31-72, 185-231`, `src/components/game-shell/PlayZone.tsx:24-34`.
  - **카피 ↔ 코드 대조 (모순 0건)**: `src/lib/games/registry.ts:718-748`, `src/lib/games/gameIntros.ts:55-56`, `src/lib/games/objectives.ts:22`, `src/lib/games/collections.ts:140` 모두 마우스/터치/화살표 조작·패들 끝 각도 반사(최대 55°)·4% 가속·7점 선취·Easy/Hard AI 규칙과 일치한다.
  - **자동 게이트 현황 (`9a758e97`)**: `vitest` 8파일 **185/185 통과**(`pong/engine.test.ts` 14, `arcadeGate.test.tsx` 12, `gameStats.consistency.test.ts` 111, `metrics-unscored-rank.test.mjs` 18, `GameShell.test.tsx` 11, `mergeRules.test.ts` 8, `trademarkNames.test.ts` 6, `gardenRollout.test.ts` 5 — 단 `GamePong.test.tsx` 단독 컴포넌트 스위트 부재), `node scripts/checks/consistency.mjs` **`게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`**, `pnpm build` 통과. `e2e/smoke.spec.ts:633-636, 1756-1760`과 `e2e/garden-frame.spec.ts:186, 191-192`는 보드 가시성·초기 게이트·텍스트 대비만 검사해 3행 HUD·`24px` 버튼·좌측 12% 패들 터치 불능·400ms 쉴드 부재·rAF 공회전·단축키 가로채기·터널링·WCAG/CVD 비텍스트 실패는 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`pg-blind-1-1222`, `pg-blind-2-1222`, `pg-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들 `pg-blind-1222`, PNG `IHDR`/`IDAT`/`IEND` 클린 청크·`mtime 2026-12-22T00:00:00Z` 통일, 12/12 SHA-256 일치)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과 (**역대 최초 편차 `0.0` · 3인 8축 전원 100% 완전 일치**):

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫 10초 | 조작감 | 손맛(피드백·사운드) | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `pg-blind-1-1222` | **3.2** | 출시 불가 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 7 |
| `pg-blind-2-1222` | **3.2** | 출시 불가 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 7 |
| `pg-blind-3-1222` | **3.2** | 출시 불가 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 7 |
| **집계** | **평균 3.20** · **편차 0.0 ≤ 2.0 (역대 최초 전원 동점 · 3/3 출시 불가 · 8축 100% 일치)** | **출시 불가** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 만장일치 0** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 완벽 일치 7** |

- **3인 공통 치명 결함 TOP 5**:
  1. **[치명] 난이도 곡선 만장일치 `0/3` — `Easy`/`Hard` 2단 고정 · 경기 중 무확인 전환 · 랠리 깊이/2P/매치포인트·서브 방향 예고 전무**: 정사각 `1:1` 단조 코트에서 단순 비례 추적 CPU 2단뿐이며, 랠리 카운터·스핀·서브 예고·중간 난이도·로컬 2P·매치포인트 긴장감이 전무(`03`~`06`/`11.png`, `engine.ts:15-39, 129-138`).
  2. **[치명] 전 뷰포트 다행 HUD 붕괴(`360` 3행 `114px` · `390` 2행 `76px` · `1440` 2행 `72px`) · `<44px` 터치 타깃(`easy` `24px`·`hard` `24px`·`Try again` `36.3px`) · `360px` 모달 넘침(`0.4~1.2px`)**: 좁은 모바일부터 데스크톱까지 단 한 뷰포트도 1행 `44px` HUD를 지키지 못하고 `New Game`이 2줄(`52px`)로 접힘(`01`~`12.png`, `GamePong.tsx:340-374`).
  3. **[치명] 크림 정원 포털 vs 남보라 네온 슬랩 단절(`14.06:1`) · 저대비 센터 네트(`1.84~1.88:1`) · DOM 비텍스트 `23건` 실패 · 패들 색각 구분 취약(`D 1.03:1`) · OS 이모지(`🔊`/`⏸`/`▶`)**: `GARDEN_PAPER_BOARD` 미편입 어두운 네온 판에 인-캔버스 점수/코트 선/정원 정체성이 전무하고, `1440px` 좌우 48%가 암흑 여백(`01`~`12.png`, `gardenRollout.ts:146, 208-248`).
  4. **[치명] 모바일 패들 터치 모순(`left={0.12}`가 `4.6%~7.1%` 패들을 제외 → 직접 터치 무시 · 드래그 이탈 시 패들 정지) · 모바일 데스크톱 카피(`mouse / ↑ ↓`, `P pauses`) · 재시작 문구 충돌(`Try again` vs `Press New Game`)**: 안내 문구와 실제 터치 구역이 정면 충돌(`GamePong.tsx:282-301, 333-338, 387, 395`).
  5. **[코드·실측 추가 확정 결함] `idle`/`paused`/`over` rAF 무한 공회전(`60~61회/500ms`) · `400ms` 오버레이 쉴드 부재(`22ms` 즉시 관통) · `Ctrl`/`Meta`/`Alt`/`isComposing`/`repeat` 5/5 단축키 가로채기 · `window.blur` 미정지 · UX #8 1클릭 무확인 리셋 · `dt=2.5` 단일 오일러 터널링(`27.5 > 24px`)**.

---

## 4. 장부 8항목 기준 채점 — 총합 `7 / 24`

> ※ 장부 8항목 `[1, 1, 1, 1, 0, 1, 1, 1]` = 총합 **`7 / 24`**는 3인 블라인드 각 축 중앙값(`[1, 1, 1, 1, 0, 1, 1, 1]`) 및 3인 개별 합계(`7·7·7`, 편차 `0.0`)와 **100% 완벽 일치**한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`9a758e97`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `153~173ms`·`Tap or press ↑ ↓ to serve` 게이트는 명확하나, 초기부터 전 뷰포트 2~3행 HUD(`72~114px`)·2줄 `New Game`(`52px`)·`24px` 난이도 칩·모바일 `mouse / ↑ ↓` 오표기·서브 방향 예고 0·좌측 패들 터치 무시가 첫인상을 훼손 (블라인드 3/3 전원 `1`). |
| 2. 조작감 | **1** | 마우스·화살표·`P`/`⏸`·`visibilitychange` 정지는 동작. 치명 감점: **좌측 12% `PlayZone` 제외로 `4.6%~7.1%` 패들 직접 터치 무시 및 드래그 이탈 시 정지(`setPointerCapture` 부재)**, **`400ms` 쉴드 부재(`22ms` 즉시 관통)**, `Ctrl`/`Meta`/`Alt`/`isComposing`/`repeat` 5/5 단축키 가로채기 + `W`/`S` 미지원 + 게임오버 화살표 가로채기, `window.blur` 미정지, UX #8 1클릭 무확인 리셋, `dt=2.5` 터널링(`27.5 > 24px`), `easy`/`hard` `24px`·`Try again` `36.3px` (블라인드 3/3 전원 `1`). |
| 3. 손맛 | **1** | 벽/패들/득점 사운드·히트 플래시·트레일은 존재. 감점: **`idle`/`paused`/`over` rAF `60~61회/500ms` 상시 공회전**, 스핀/패들 속도 전달 0, 득점 팝업/랠리 콤보/매치포인트 연출 0, `float: true` `reduced-motion` 구조 결함(`GameShell.tsx:44-49` 우회) (블라인드 3/3 전원 `1`). |
| 4. 읽기 쉬움 | **1** | DOM 텍스트(`5.60:1+`)는 통과하나 **DOM 비텍스트 4상태 총 23건 실패(`1.00~1.67:1`)**, **Canvas 9/15쌍 정상·Machado CVD 실패**(센터 네트 `1.84~1.88:1`, 트레일 `1.51~2.45:1`, 플래시 `1.61`/`1.92:1`, **플레이어 vs CPU 패들 D `1.03:1` / P `ΔE 20.24`**), 인-캔버스 점수/랠리/서브 예고 0, 모달 `Try again` vs 하단 `Press New Game` 충돌 (블라인드 3/3 전원 `1`). |
| 5. 난이도 곡선 | **0** | **3인 만장일치 `0/3`**: `Easy(3.4)`/`Hard(5.6)` 단순 속도 캡 2단 고정, 공이 멀어져도 추적하는 단조 AI, 경기 중 무확인 난이도 변이, 중간 난이도(`Normal`)·로컬 `2P`·스핀·랠리 가속 체감·매치포인트 압박 전무 (블라인드 `0·0·0`). |
| 6. 다시 하고 싶음 | **1** | `best:pong` 승리 저장·`stats:pong`·`recordResult`·주간 리더보드(`leaderboard.ts:87`) 연동은 정상이나, 최장 랠리/승리 마진/등급/다음 난이도 승격 CTA(`Try Hard`)가 전무하고 `400ms` 쉴드 부재로 결과 확인 전 실수 재시작 위험이 큼 (블라인드 3/3 전원 `1`). |
| 7. 모바일 390 | **1** | `overflowX = 0`·`CLS = 0`·`boardStretchPx = 0px`·플레이 중 HUD 점프 `0px`는 양호. 치명 감점: `360×740`/`360×780` **3행 `114px` HUD**·`overlayPanelOverflowPx` `0.4~1.2px`, `390×844` **2행 `76px` HUD**, `ux-audit small: 2건`(`easy` `44×24`, `hard` `45×24`) + CTA `36.3px`, **좌측 12% 패들 직접 터치 불능 및 드래그 정지**, 모바일 `mouse / ↑ ↓`/`P pauses` 누출 (블라인드 3/3 전원 `1`). |
| 8. 세계관 | **1** | 상단 R7f 크림 정원 셸은 유지되나, 내부가 `GARDEN_PAPER_BOARD` 미편입 다크 네온 퍼플 슬랩(`#2e2342`, `14.06:1`) + 추상 네온 선 + OS 이모지(`🔊`/`⏸`/`▶`) + `GameOverlay tone="neon"` + `1440px` 좌우 48% 암흑 여백으로 정원 세계관과 단절됨 (블라인드 3/3 전원 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, `7 → 18 / 24`, 저장 키·공용 셸 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, `src/components/game-shell/GatePanel.tsx`, 기존 저장 키·형식(`GamePong.tsx:85, 267`, `best:pong` 평문 양의 정수 `max`, `mergeRules.ts:34`, `leaderboard.ts:87`), `recordResult` 호출 줄(`GamePong.tsx:91` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 `localStorage`/`storageKey` 줄 diff 0 유지), `src/lib/games/pong/engine.ts` 기존 export 계약(`FIELD_W`/`FIELD_H`/`BALL_R`/`PADDLE_LEN`/`PADDLE_THICK`/`PLAYER_X`/`START_SPEED`/`MAX_SPEED`/`WIN_SCORE`/`PADDLE_MIN_Y`/`PADDLE_MAX_Y`/`clampPaddle`/`newGame`/`cpuTrack`/`step`) 및 단위 테스트 14건 호환, `arcadeGate.test.tsx` 12건 호환, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 계약에는 파괴적 변경이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] 정원 종이 판 잔디 테니스 코트(`GARDEN_PAPER_BOARD` + `pong/garden.ts`) · 색각 이중 부호화 패들/네트/인-캔버스 점수판 · 4뷰포트 1행 `44px` 고정 HUD(`CLS 0`, `ux-audit small=0`) · `GameOverlay tone="cozy" compact keepSeat quietNext` · 모바일/데스크톱 카피 분기 및 플랫 SVG**
   - **코드 근거**: `gardenRollout.ts:146, 208-248, 251-263` (다크 퍼플 `14.06:1` 단절), `GamePong.tsx:96-160, 333-415` (`360` 3행 `114px`·`390` 2행 `76px`·`1440` 2행 `72px` HUD, `easy`/`hard` `24px`·CTA `36.3px`, `360` `overlayPanelOverflowPx` `0.4~1.2px`, DOM 비텍스트 23건·Canvas 9/15쌍 정상·CVD 실패, OS 이모지 `🔊`/`⏸`/`▶`, 모바일 `mouse / ↑ ↓`/`P pauses` 누출, `Try again` vs `New Game` 충돌).
   - **수정 내용**: ① `pong`을 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 편입하고 `src/lib/games/pong/garden.ts` 정원 잔디/클레이 테니스 코트 팔레트(따뜻한 나무 테두리 + 고대비 코트 라인·중앙 네트 `≥3.0:1` + **색각 이중 부호화 양쪽 패들: 플레이어 딥 틸/포레스트 + 손잡이/줄무늬 vs CPU 테라코타/코랄 + 도트/다이아 마크, 정상·Machado P/D/T 전원 `≥3.0:1`·패들 간 `ΔE ≥ 25`** + 굵은 잉크 윤곽 공 + 캔버스 상단 고대비 대형 스코어/서브 화살표)로 **DOM·Canvas WCAG 2.1 0실패** 달성, ② `GameShell compactHeader` + `newGameVariant="ghost"` + 보드 하단 `44px` 이상 난이도/모드 칩 + `loadingBox.ts:43` 정합으로 **4뷰포트(`360×740`·`360×780`·`390×844`·`1440×900`) 1행 `44px` 고정 HUD(`CLS 0`, `overflowX 0`, `foldClipPx 0`)** 및 `ux-audit` 390 `small: 0` 달성, ③ `GameOverlay tone="cozy" compact keepSeat quietNext`로 `overlayPanelOverflowPx === 0`·전 CTA/링크 `≥44px`·재시작 안내 일원화, ④ 모바일 터치 전용 안내와 데스크톱 안내 분기 및 플랫 SVG 아이콘 교체.
   - **사전 가설 Ha**: `세계관` **+2** (`1 → 3`) · `읽기 쉬움` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`) · `모바일 390` **+1** (`1 → 2`).

2. **[Hb] 패들 직접 터치 허용 및 `setPointerCapture` 드래그 안정화 · `400ms` 오버레이 쉴드 · `idle`/`paused`/`over` rAF `0`공회전 · 수정자/IME/`repeat`·`W`/`S` 키보드 가드 & `window.blur` 자동 정지 · UX #8 2탭 리셋 · 고정 서브스텝 무터널링 물리 & 스핀/타격감**
   - **코드 근거**: `GamePong.tsx:62-73, 163-231, 248-260, 282-326, 343, 387, 397-412`, `engine.ts:144-222` (좌측 12% 패들 데드존 및 드래그 정지, `22ms` 오버레이 관통, rAF `60~61회/500ms` 공회전, 수정자/IME/반복 5/5 가로채기·`W`/`S` 미지원·게임오버 화살표 가로채기, `window.blur` 미정지, UX #8 1클릭 리셋, `dt=2.5` `27.5 > 24px` 터널링, `float: true` `reduced-motion` 우회).
   - **수정 내용**: ① 보드 좌측 패들 영역까지 터치 조작을 수용하고 `onPointerDown`에서 `setPointerCapture` + `onPointerUp`/`onPointerCancel`을 연결해 패들 직접 터치와 연속 드래그 중 끊김을 완전 해소(`ready`/`countdown` 포인터 선점프 차단 포함), ② 게임오버 직후 **`400ms` 오버레이 `pointer-events-none` 및 키보드 쉴드** 적용, ③ `idle`·`paused`·`over` 상태에서 **rAF `0`공회전** 유지 및 언마운트 `AudioContext`/rAF 0누수 보장, ④ `onKeyDown` 수정자/IME/`repeat`/게임오버 가드 + `W`/`S` 지원 + `window.blur` 자동 일시정지 + 진행 중 `New Game` **UX #8 2탭 확인**, ⑤ `dt` 고정 서브스텝 적분(`substep <= 0.5`)으로 `dt=2.5` 고속 터널링 **0건** 보장 + 패들 이동 속도 기반 미세 스핀·타격 임팩트 링/스파크·캔버스 득점 팝업(`reduced-motion` 0고착).
   - **사전 가설 Hb**: `조작감` **+2** (`1 → 3`) · `손맛` **+1** (`1 → 2`).

3. **[Hc] 3단계 난이도(`Easy` / `Normal` / `Hard`) + 예측·복귀형 AI · 로컬 `2P`(`W`/`S` vs `↑`/`↓`) · 서브 방향 예고 · 실시간 랠리 카운터 & 매치포인트 연출 · 결과 코칭(`Try Hard` / 최장 랠리 / 스코어 마진)**
   - **코드 근거**: `engine.ts:11, 34-35, 129-138, 196, 212`, `GamePong.tsx:41, 328-331, 397-412` (2단 단순 속도 캡 AI, 공 이탈 시에도 추격, 경기 중 무확인 난이도 변이, 서브 예고·랠리 카운터·매치포인트·2P·결과 코칭 전무).
   - **수정 내용**: ① 기존 `engine.ts` `Difficulty`(`'easy' | 'hard'`) 및 `cpuTrack`/`step` 단위 테스트 14건을 100% 보존하면서, 게임 컴포넌트/확장 헬퍼 계층에서 **`Easy` / `Normal` / `Hard` 3단 AI(공이 멀어질 때 중앙 복귀 + 난이도별 예측·반응 지연 차별화)**와 **로컬 `2P` 대전(데스크톱 `W`/`S` vs `↑`/`↓`, 모바일 좌/우 분할 터치)**을 제공하고 경기 중 모드/난이도 전환 시 깔끔한 확인·재시작 가드를 적용, ② `SERVE_HOLD_MS` 동안 공 진행 방향 화살표·카운트 링 예고 + 실시간 랠리 카운터(`Rally ×N`)·속도 티어 하이라이트·`6점` 매치포인트 연출 추가, ③ 결과 모달에 최장 랠리·득실 마진·다음 난이도 승격 CTA(`Try Normal` / `Try Hard`)를 제공해 재도전 동기 강화(새 `localStorage` 키 0).
   - **사전 가설 Hc**: `난이도 곡선` **+2** (`0 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+11** (장부 **`7 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[2, 3, 2, 2, 2, 2, 2, 3]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`3.20 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.2 / 10`**, 개선폭 **`Δ ≥ +4.0`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `pong` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·`recordResult`·기존 엔진 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, `src/components/game-shell/GatePanel.tsx`, 기존 저장 키·형식(`GamePong.tsx:85, 267`, `best:pong` 평문 양의 정수 `max`, `mergeRules.ts:34`, `leaderboard.ts:87`), `recordResult` 호출 줄(`GamePong.tsx:91` — `storageKey`/`localStorage` 포함 줄은 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/pong/engine.ts` 기존 export 계약 및 `engine.test.ts` 14건 호환, `arcadeGate.test.tsx` 12건 호환, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 테스트 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트 테스트 신규 작성 및 2방향 오답 검사 선행 (`src/components/games/GamePong.test.tsx`)**:
   - 현재 부재한 `GamePong.test.tsx`를 선행 작성해 기존 계약(첫 탭/화살표 시작·`best:pong`/`stats:pong` 저장·`Pause`/`Resume` 카운트다운)을 유지하면서 새 단언(4뷰포트 1행 `44px` HUD, 패들 직접 터치 및 `setPointerCapture` 연속 드래그, `400ms` 오버레이 쉴드 `45ms` 차단/`450ms` 통과, `idle`/`paused`/`over` rAF `0`공회전, `Ctrl`/`Meta`/`Alt`/`isComposing`/`repeat`/게임오버 키보드 가드 및 `W`/`S` 지원, `window.blur` 자동 정지, UX #8 2탭 리셋, 고정 서브스텝 `dt=2.5` 무터널링 물리, 3단 난이도/2P/서브 예고/랠리 카운터/매치포인트, `reduced-motion` `0`고착, 모바일/데스크톱 카피 분기)이 main 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/checks/consistency.mjs --strict` 모순 0건, `pong/engine.test.ts`·`GamePong.test.tsx`·`arcadeGate.test.tsx`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts` 통과 확인, UI·난이도·2P·랠리가 바뀐 `/pong` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `pong/garden.ts` 전 상태 DOM·Canvas 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`(WCAG **0실패**) + Machado Protan/Deutan/Tritan 전원 `≥3.0:1`·양 패들 색각 이중 부호화 + 플랫 SVG + `360×740`·`360×780`·`390×844`·`1440×900` 4뷰포트 1행 `44px` 고정 HUD(`CLS 0`, `0px` 폴드 클리핑, `boardStretchPx === 0px`, `overlayPanelOverflowPx === 0px`) + `node scripts/ux-audit.mjs` `/pong`(초기·플레이·종료) `small: []`·`zoomInputs: []`·`noFeedback: []` + `reduced-motion` 0고착 + `rAF` 0공회전 + `AudioContext` 0누수 + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.2 / 10`** (`Δ ≥ +4.0`) · 장부 **`7/24 → ≥18/24`** 목표 검증.
