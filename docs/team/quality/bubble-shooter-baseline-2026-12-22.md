# Bubble Shooter (`bubble-shooter`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`4a92421f57d7c7d573d0b0fce2fc8f449bc6effa`** (`4a92421f` — 본 문서의 모든 소스 줄 번호와 실측 수치는 `4a92421f` 기준)
> 캡처 경로: `docs/team/quality/captures/bubble-shooter/01.png` ~ `12.png` (12장) · 계측 로그 `docs/team/quality/captures/bubble-shooter/bubble-shooter-4a92421f-before-log.json` (로컬 정적 빌드 `out/` · `?ref=qa` · `/api/**`·`/s/**` 스텁 · `baseUrl: "static-out-bundle"`)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-23.md`)**: `bubble-shooter`는 최근 4일 지표에서 `12-20` **51위(`0명 / 0건`, 대상 100개)**, `12-21` **51위(`0명 / 0건`, 대상 100개)**, `12-22` **53위(`0명 / 0건`, 대상 100개)**, `12-23` **52위(`0명 / 0건`, 대상 90개)**를 기록했으며(`2026-12-23` 창 `2026-12-08 01:18 ~ 2026-12-22 01:18 UTC`, 1위 `duplex` `4명/4건`·동률 판정 `connect-four`, 표본 부족), 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다(`scripts/metrics-unscored-rank.mjs` 단독 CLI 실행은 로컬 Cloudflare 자격 증명 부재로 `측정 없음(CF_ACCOUNT_ID·CF_API_TOKEN 없음)` 확인).
- **7일 창 (`게임×결과`·점수 등록 상위 표)**: 최근 4일 지표(`2026-12-20` ~ `2026-12-23`, 주간 외부 사람 `11→10→10→7명`) 모두 상위 표 미등재(14일 누적 `0명 / 0건`).
- **기준값 판정**: `view 0`, `n = 0 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측·저장 계약 확인 (기본 연동 정상, 단 무방어 `localStorage.getItem` 및 승리 `isBest` 누락)**:
  - `src/components/GameRenderer.tsx:23, 196-197`이 `storageKey="best:bubble-shooter"`를 전달하고, `src/components/games/GameBubbleShooter.tsx:72-78`이 `updateBestScore(s.score, bestRef, storageKey, setBest)`(`src/lib/bestScore.ts:9-29`, `try/catch` 내장)로 `best:bubble-shooter`를 평문 양의 정수 최고 점수로 저장한다(`src/lib/auth/mergeRules.ts:31` `max`, `src/lib/leaderboard.ts:43, 92-94` `LEADERBOARD_GAMES['bubble-shooter'] = { label: 'Score' }`, `hasLeaderboard('bubble-shooter') === true`).
  - `src/lib/games/gameMeta.ts:88, 196-198`은 비-endless 아케이드(`isEndless('bubble-shooter') === false`)로 정의하며, `GameBubbleShooter.tsx:220-229`는 클리어 시 `recordResult(storageKey.replace(/^best:/, ''), { won: true })`(`:223`), 패배 시 `recordResult(..., { won: false })`(`:228`)를 호출해 `stats:bubble-shooter`와 `/api/hit` 비콘을 기록한다(`src/lib/gameStats.ts:72-84`, `src/lib/gameStats.consistency.test.ts:20-43` 통과).
  - 단 `:290` `Number(localStorage.getItem(storageKey))`에 `try/catch` 방어가 없고, `:220-224` 승리(`res.cleared`) 분기에서 `setIsBest((v) => v || beat)`를 호출하지 않아(`:226` 패배 분기만 호출) 클리어 최고기록 달성 시 `New best!`가 표시되지 않는다.

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성 프로브 요약 (`4a92421f`, 프로덕션 `out/`)

- **자연 플레이 3판** (`naturalRuns`, 실 `Math.random`·실 `Date.now` · 100% 헤드리스 Playwright · `/bubble-shooter?ref=qa` · `/api/**`·`/s/**` 스텁):

| 판 ID | 뷰포트·입력 | 첫 준비(`firstReadyMs`) | 플레이 시간(`elapsedMs`) | 발사 수 | 최종 점수 | `best:bubble-shooter` (리로드) | `stats:bubble-shooter` (리로드) | 콘솔 / 페이지 오류 |
|---|---|---:|---:|---:|---:|---|---|---|
| `nat-1-390-touch-play-gameover-reload` | `390×844` 터치/포인터 | 625 ms | 33635 ms | 9 | 0 | `null` (`null`) | `{"plays":1,"wins":0}` (복원 OK) | `0 / 0` |
| `nat-2-390-touch-reduced-motion-reload` | `390×844` 터치 (`reduce`) | 617 ms | 32386 ms | 6 | 40 | `"40"` (`"40"`, HUD `Best 40`) | `{"plays":1,"wins":0}` (복원 OK) | `0 / 0` |
| `nat-3-1440-desktop-mouse-space-reload` | `1440×900` 마우스+`Space` | 619 ms | 3340 ms | 8 | 0 | `null` (`null`) | `{"plays":1,"wins":0}` (복원 OK) | `0 / 0` |
| **요약** | 2뷰포트 · 2입력 | 617~625 ms | 3340~33635 ms | 6~9발 | **3/3 완주** | `best` 리로드 복원 정상 | `stats` 3/3 복원 정상 | **총 `0 / 0`** |

- **조작·기하·물리·rAF·접근성 프로브 (`390×844` 터치 + `1440×900` 데스크톱)**:
  - **[치명] 위험선(`DEATH_ROW`)이 슈터 버블 정중앙을 수평 관통 (`y = 445.69` vs `SHOOTER.y = 450`)**: `src/lib/games/bubbleshooter/engine.ts:15-32`에서 `FIELD_H = 480`, `BUBBLE_R = 30`, `ROW_H = 51.96`, `TOP_Y = 30`, `MAX_ROWS = 9`, `DEATH_ROW = 8`로 정의되어 위험선 높이가 `cellY(8) = 445.69px`(`GameBubbleShooter.tsx:129-138`)인 반면 발사대 중심이 `SHOOTER.y = 450px`(상단 `420px`~하단 `480px`)다. 이로 인해 빨간 점선(`rgba(248,113,113,0.35)`, 대비 `1.82:1`)이 현재 슈터 버블과 다음 버블의 한가운데를 가로지르며(`01/04/06/07/10/11.png`), 위기 경고 펄스도 전무하다.
  - **[치명] 0% 색각(CVD) 이중부호화 — 5색 버블 10쌍 전부 휘도 대비 `< 2.0:1`, 4/10쌍 치명 혼동(`ΔE2000 < 12`, 최악 `5.62`)**: `GameBubbleShooter.tsx:29-30, 408-443`의 `drawBubble`은 네온 5색(`#22d3ee`, `#f472b6`, `#facc15`, `#4ade80`, `#a78bfa`) 모두 동일한 원형 방사형 그라디언트로만 그려 모양·문양·심볼 이중부호화가 0%다. Machado (2009) 전수 계산 결과 **제1·제2·제3색맹 모든 유형에서 치명 혼동 쌍이 발생**한다(아래 2-2 표 참조).
  - **[치명] 모바일 드래그-조준 불가(`onPointerDown` 즉시 발사) · `PlayZone` 상·하단 12%(`43px`) 데드존**: `GameBubbleShooter.tsx:338-344, 386, 390`에서 `onPointerDown`이 `aimTo` 직후 즉시 `doShoot()`을 실행해(`firesImmediatelyOnPointerDown: true`) 터치 사용자가 손가락을 대고 조준선을 맞춘 뒤 놓아 발사할 수 없다. 또한 `<PlayZone />`(`src/components/game-shell/PlayZone.tsx:24-28`)의 기본 `top=0.12, bottom=0.12`가 상단 `43px`(0행 버블)과 하단 `43px`(발사대 `y=450/480=93.75%`)를 데드존으로 차단한다(`topRowHitTargetIsPlayZone: false`, `shooterHitTargetIsPlayZone: false`). 발사대 아래(`dy > 0`)를 누르면 `aimTo`(`:318` `Math.atan2(dx, -dy)`)가 `±80°` 수평 발사로 튄다.
  - **[치명] 조준선 중도 절단·벽 반사/고스트 스냅 부재 · 드롭 물리/스왑/콤보/천장 하강 전무**: `engine.ts:225-279` `simulate`/`traceShot`이 벽 반사와 착지 칸(`cell`)을 계산함에도 렌더러(`GameBubbleShooter.tsx:143-155`)는 `i += 3` 성긴 저대비 점선(`rgba(255,255,255,0.35)`)만 그리고 착지 고스트 링과 대포 포탑을 생략하며 좌우 벽 경계도 불명확하다(`03/05/06/11.png`). 또한 `GameBubbleShooter.tsx:212-213`은 `res.events.dropped`를 실제 중력 낙하 애니메이션 없이 `spawnPops` 입자로 덮어버리며, 버블 스왑·콤보 배율·보드 위 부유 점수·미스 카운터 기반 천장 하강·특수 버블이 전무하고, `SHOT_SPEED = 7`(`:48, 238-241`)은 델타타임 미보정 프레임 고정 속도다.
  - **`idle` / `over` `rAF` 상시 무한 공회전 (`rafAndAudioLifecycle`)**: `500ms` 창 기준 `idle500ms: 61회`, `shooting500ms: 64회`, `over500ms: 61회`로 투사체·파티클이 없는 유휴 상태와 게임오버 상태에서도 매 프레임 캔버스를 전체 재렌더한다(`spinsWhileIdle: true`, `spinsWhileOver: true`). SPA 홈 언마운트 후 `unmounted400ms: 0회`, `AudioContext` `created: 0 → 1(발사) → closed: 1(언마운트)`로 언마운트 정리는 정상이다.
  - **`400ms` 오버레이 관통 쉴드 부재 (`overlayShield400ms`)**: 게임오버 마운트 직후 **`earlyCheckMs: 40.9ms`**(`mountCheckMs: 0.2ms`) 시점에 `overlay`·`button`·`nextLink` 모두 `pointerEvents: "auto"`이며, 조기 클릭 시 모달이 즉시 닫히고 리셋된다(`has400msShield: false`, `dismissedImmediatelyOnEarlyClick: true`).
  - **일시정지·`visibilitychange`/`blur`·시작 게이트 부재 · UX #8 무확인 초기화 · `keydown` 7/7 가로채기 (`interactionGuards`)**:
    - `hasPauseBtn: false`, `hasSwapBtn: false`, `hasStartGate: false`, `pausedOnHiddenOrBlur: false` (`visibilitychange`/`blur` 리스너 0개).
    - **UX #8 실패**: 득점 진행 중(`scoreBeforeNewGame: 30`) 헤더 `New Game` 1클릭이 확인 대화상자 없이 즉시 `0`으로 초기화된다(`scoreAfterNewGame: 0`, `confirmDialogVisible: false`, `resetsWithoutConfirm: true`).
    - **`keydown` 가드 누락 (`GameBubbleShooter.tsx:347-357`)**: `Ctrl+Space`, `Meta+Space`, `Alt+Space`, `Shift+Space`, `isComposing+Space`, `repeat+Space`, 게임오버 중 `Space` **7/7 전부 `defaultPrevented: true`**로 브라우저 단축키·스크롤을 가로챈다(`ArrowLeft`/`ArrowRight`/`P`/`Escape`는 모두 `false` 미지원).
  - **`prefers-reduced-motion` `float: true` 우회 · 모바일 데스크톱 문구·카피 충돌 (`reducedMotion`, `mobileCopyAndEmoji`)**:
    - `animBoardInAnimationName: "none"`이나 `GameBubbleShooter.tsx:369`가 `float: true`를 넘겨 `GameShell.tsx:44-49`의 `skipFloat`(`float === 'above'`) 분기를 우회해 감속 모션에서도 **`+80` `.anim-float` DOM 스팬이 스폰**된다(`floatSpawnedUnderReducedMotion: true`, 보드 밖 상단 어두운 배경에 묻히는 `+50` 이탈도 `05.png`에서 육안 확인).
    - `390×844` 모바일에서 `"Aim with your mouse or finger. Click / tap / Space to shoot. Match 3+ to pop."` PC 문구가 노출되고(`hasDesktopCopyOnMobile: true`), 게임오버 모달(`Try again`)과 하단 힌트(`"The bubbles reached the line. Press New Game to try again."`)가 충돌하며(`ctaVsHintMismatch: true`), 상단 `GOAL` 배너 끝 깨진 조작 기호(`· ↔`)와 OS 3D 이모지(`🔊`/`🔇`)가 노출된다.

- **결정적 장면 캡처 12장** (`docs/team/quality/captures/bubble-shooter/01.png` ~ `12.png`, `4a92421f`, `IHDR`/`IDAT`/`IEND` 클린 · `mtime 2026-12-22T00:00:00Z` · 12/12 SHA-256 일치 · 빈 화면 0 · 오류 0/0):

| 파일 | 뷰포트 (PNG 해상도 · 크기) | HUD (`w×h` · 행 수) | 보드/캔버스 (`w×h` · `stretch`) | 장면 설명 |
|---|---|---|---|---|
| `01.png` | `390×844` (`780×1688` · `382,033 B`) | `358×44` (1행) | `358×358` (`0px`) | 모바일 390 초기 진입(`scrollY=0`, 남보라 네온 슬랩, 슈터 중앙 관통 위험선, 0% CVD 심볼, PC 카피, `GOAL · ↔`) |
| `02.png` | `390×844` (`780×1688` · `384,243 B`) | 스크롤(`scrollY=180`)로 고정 헤더에 HUD 절반 절단 | `358×358` | 모바일 390 하단 스크롤(고정 헤더 뒤 HUD 상단 잘림, 보드·힌트·`PLAY NEXT`·일일 스트릭) |
| `03.png` | `390×844` (`780×1688` · `382,757 B`) | `358×44` (1행) | `358×358` (`0px`) | 모바일 390 좌측 조준선(저대비 0.35 흰 점선, 벽 반사·착지 고스트·좌우 벽 경계 부재) |
| `04.png` | `390×844` (`780×1688` · `384,138 B`) | `358×44` (1행) | `358×358` (`0px`) | 모바일 390 비행 중(노란 버블 이동·조준선 소멸·저대비 발사대 링 `2.26:1`·슈터 관통 위험선) |
| `05.png` | `390×844` (`780×1688` · `388,454 B`) | `358×44` (1행) | `358×358` (`0px`) | 모바일 390 중반 득점(`Score 50`/`Best 50`, 보드 위 점수 팝업 대신 HUD 상단 암흑 여백에 `+50` 묻힘, 스왑/콤보 부재) |
| `06.png` | `390×844` (`780×1688` · `411,881 B`) | `358×44` (1행) | `358×358` (`0px`) | 모바일 390 위험선 근접 + 음소거(`Score 50`, 조준점 2개 중도 절단, 위기 경고 0, OS 이모지 `🔇`, Pause/Settings 부재) |
| `07.png` | `360×740` (`720×1480` · `275,461 B`) | `328×44` (0점 1행; 5자리 Best 시 **3행 `76px`**) | `328×328` (`0px`) | 좁은 모바일 `360×740` 초기 진입(`scrollY=0`, 7~8행 얕은 공간, 슈터 관통 위험선, `PLAY NEXT` 절단) |
| `08.png` | `390×844` (`780×1688` · `240,775 B`) | `358×44` (1행) | `358×358` (모달 시트 **`+72px` 확장** `430px`) | 모바일 390 Game Over 모달(`Score 50`, `tone="neon"`, `Try again` `36px`, 과밀 리더보드 시트, 하단 `New Game` 충돌) |
| `09.png` | `390×844` (`780×1688` · `382,126 B`) | `358×44` (1행) | `358×358` (`0px`) | 모바일 390 `Try again` 재시작 직후(`Score 0`, `Best 50` 유지, 시작 게이트 없이 즉시 활성화) |
| `10.png` | `1440×900` (`1440×900` · `190,812 B`) | `400×44` (1행) | `400×400` (`0px`) | 데스크톱 초기 진입(`scrollY=0`, 크림 정원 속 넓은 남보라 슬랩 `14.06:1`, 좌우 거대 암흑 여백) |
| `11.png` | `1440×900` (`1440×900` · `199,033 B`) | `400×44` (1행) | `400×400` (`0px`) | 데스크톱 중반(`Score 40`, 좌측 조준선 + `New Game` `:focus-visible` 포커스 링 잔류 → Space 발사 충돌 위험) |
| `12.png` | `1440×900` (`1440×900` · `156,282 B`) | `400×44` (1행) | `400×400` (`0px`) | 데스크톱 Game Over 모달(`Score 40`, `tone="neon"`, `Try again` `36px`, 하단 `New Game` 안내 충돌) |

- **레이아웃·터치·대비·CVD 실측 (`4a92421f`, `bubble-shooter-4a92421f-before-log.json` 기준)**:
  - **4뷰포트 레이아웃·CLS·HUD·모달 (`overflowX = 0`, `foldClipPx = 0px`, `boardStretchPx = 0px`, `overlayPanelOverflowPx = 0px` 전 구간)**:
    - `360×740` (`firstReadyMs: 633`, 콜드 `CLS: 0`): 초기 HUD `328×44` 1행(`New Game` 1줄), 보드 `328×328`, CTA `94.1×36px`. **단 `compactHeader` 미사용으로 5자리 `Best 12500` 시뮬레이션 시 HUD가 `328×76px` 3행(+32px 점프)·`New Game` 2줄(`89.5×52px`)로 붕괴**(`highScoreHudProbe`).
    - `360×780` (`firstReadyMs: 630`, 콜드 `CLS: 0`): 초기 HUD `328×44` 1행, 보드 `328×328`, CTA `94.1×36px`.
    - `390×844` (`firstReadyMs: 623`, 콜드 `CLS: 0`): 초기 HUD `358×44` 1행, 보드 `358×358`, `PlayZone` `358×272`(상·하단 `43px` 제외), CTA `94.1×36px`. **득점 Game Over(`Score 170`) 시 `OverlayScoreSubmit`으로 보드 래퍼가 `358px → 430px`(`seatExpansionPx: 72px`) 팽창**하며 `Submit` 버튼도 `74×38px`(`<44px`)이다(`Your name` 입력은 `174×44px`, `16px`).
    - `1440×900` (`firstReadyMs: 616`, 콜드 `CLS: 0.000425`): HUD `400×44` 1행, 보드 `400×400`, CTA `94.1×36px`.
  - **`scripts/ux-audit.mjs` (`390×844` 터치, 초기 상태)**: `small: []`, `zoomInputs: []`, `overflowX: 0`, `noSelectCallout: 0`, `touchNone: ["div 358x272"]`, `noFeedback: []`, `meta: "width=device-width, initial-scale=1"` *(참고: 초기 화면만 스캔하므로 Game Over의 `Try again` `36px`·`Submit` `38px` `<44px` 미달은 별도 프로브에서 검출됨)*.
  - **DOM WCAG 2.1 + Machado (2009) CVD 실측 (`390×844`, 바깥 `#fffaf0` vs 게임판 `#2e2342` = `14.06:1`)**:
    - **텍스트**: Playing **`7/7` PASS**(최저 Normal `8.39:1` / CVD `8.36:1`), Game Over **`20/20` PASS**(최저 Normal `7.29:1` / CVD `6.46:1`).
    - **비텍스트 UI (`< 3.0:1`, 정상·P/D/T 전원 실패)**: Playing **`6/7` FAIL**(`Score`/`Best`/`Mute` 표면 `1.00:1`·테두리 `#514567` on `#2e2342` `1.67:1`), Game Over **`10/14` FAIL**(`overlay-next-game`·`Your name`·`Submit` 표면/테두리 포함).
  - **Canvas WCAG 2.1 + Machado (2009) CVD 전수 실측 (`canvasFillTextCount: 0`, `hasShapeOrPatternDualEncoding: false`)**:
    - **Canvas 비텍스트 실패 3건 (`< 3.0:1`, 정상·P/D/T 전원 실패)**: 위험선 `rgba(248,113,113,0.35)` vs `bgBot` **`1.82:1`**(P `1.65`/D `1.93`/T `1.81`), 발사대 링 `rgba(255,255,255,0.25)` vs `bgBot` **`2.26:1`**(P/D/T `2.26~2.27`), 버블 테두리 `rgba(0,0,0,0.25)` vs `bgTop` **`1.17:1`**. 조준선 `rgba(255,255,255,0.35)` vs `bgTop`은 **`3.01:1`**(P `3.00`/T `3.00`) 턱걸이. 5색 본체 vs 캔버스 배경은 `4.93~10.18:1`(다음 버블 `0.7α` `3.55~5.66:1`) 통과.
    - **5색 버블 전수 `C(5,2) = 10쌍` Machado (2009) CVD 대비·색차(`ΔE2000`) 표**:

| 버블 쌍 | Normal (WCAG / `ΔE2000`) | Protanopia (WCAG / `ΔE2000`) | Deuteranopia (WCAG / `ΔE2000`) | Tritanopia (WCAG / `ΔE2000`) | 치명 혼동 (`ΔE2000 < 12`) |
|---|---|---|---|---|---|
| **Cyan(`#22d3ee`) vs Green(`#4ade80`)** | `1.04:1` / `34.41` | `1.00:1` / `38.79` | `1.06:1` / `39.43` | **`1.05:1` / `5.62`** | **Tritanopia 극심 혼동** |
| **Yellow(`#facc15`) vs Green(`#4ade80`)** | `1.14:1` / `34.67` | **`1.03:1` / `10.08`** | `1.26:1` / `15.28` | `1.08:1` / `48.93` | **Protanopia 치명 혼동** |
| **Cyan(`#22d3ee`) vs Purple(`#a78bfa`)** | `1.51:1` / `35.55` | `1.65:1` / `17.28` | **`1.40:1` / `11.19`** | `1.57:1` / `26.78` | **Deuteranopia 치명 혼동** |
| **Pink(`#f472b6`) vs Purple(`#a78bfa`)** | `1.03:1` / `22.25` | **`1.19:1` / `11.73`** | `1.15:1` / `19.56` | `1.01:1` / `31.90` | **Protanopia 치명 혼동** |
| Cyan(`#22d3ee`) vs Pink(`#f472b6`) | `1.47:1` / `64.28` | `1.95:1` / `16.63` | `1.22:1` / `13.69` | `1.59:1` / `76.05` | 경계 위험 (D `13.69`) |
| Pink(`#f472b6`) vs Yellow(`#facc15`) | `1.73:1` / `62.31` | `1.90:1` / `50.32` | `1.64:1` / `37.60` | `1.64:1` / `18.76` | 경계 위험 (T `18.76`) |
| Pink(`#f472b6`) vs Green(`#4ade80`) | `1.52:1` / `80.86` | `1.96:1` / `43.79` | `1.29:1` / `25.91` | `1.52:1` / `69.66` | — |
| Cyan(`#22d3ee`) vs Yellow(`#facc15`) | `1.18:1` / `48.16` | `1.03:1` / `45.90` | `1.34:1` / `51.72` | `1.03:1` / `47.11` | — |
| Yellow(`#facc15`) vs Purple(`#a78bfa`) | `1.78:1` / `66.51` | `1.61:1` / `61.65` | `1.88:1` / `62.09` | `1.62:1` / `28.97` | — |
| Green(`#4ade80`) vs Purple(`#a78bfa`) | `1.56:1` / `52.33` | `1.65:1` / `53.81` | `1.49:1` / `48.15` | `1.50:1` / `28.17` | — |

- **코드 핵심 줄 번호 (`nl -ba`, Before 커밋 `4a92421f` 기준) 및 카피·자동 게이트 대조**:
  - 저장·병합·리더보드·계측: `src/components/GameRenderer.tsx:23, 196-197`, `src/components/games/GameBubbleShooter.tsx:72-78, 219-229, 290-293`, `src/lib/bestScore.ts:9-29`, `src/lib/auth/mergeRules.ts:31`, `src/lib/leaderboard.ts:43, 92-94`, `src/lib/games/gameMeta.ts:88, 196-198`, `src/lib/gameStats.ts:72-84`, `src/lib/gameStats.consistency.test.ts:20-43`.
  - 규칙·엔진·UI 결함 지점: `src/lib/games/bubbleshooter/engine.ts:15-34` (`FIELD_W/H=480`, `BUBBLE_R=30`, `COLS=8`, `ROW_H=51.96`, `TOP_Y=30`, `MAX_ROWS=9`, `DEATH_ROW=8`, `NUM_COLORS=5`, `FILL_ROWS=4`, `MIN_MATCH=3`, `POP_SCORE=10`, `DROP_SCORE=20`, `SHOOTER={x:240,y:450}`, `MAX_ANGLE=80°`), `:59-74` (`colsInRow`/`cellX`/`cellY`/`cellCenter`), `:81-103` (`neighbors`), `:160-201` (`sameColorCluster`/`findFloating`), `:205-279` (`clampAngle`/`simulate`/`nearestEmptyCell`/`traceShot`), `:284-334` (`newGame`/`shoot` — 스왑·콤보·천장 하강·특수 버블 부재); `src/components/games/GameBubbleShooter.tsx:29-30` (`COLORS`/`GLOW` 하드코딩 네온 5색), `:48` (`SHOT_SPEED=7` 프레임 고정), `:80-96` (`spawnPops`), `:109-200` (`draw` — `:129-138` 슈터 관통 위험선 `1.82:1`, `:143-155` 성긴 `0.35` 점선·고스트 스냅 부재, `:178-190` `2.26:1` 발사대 링·대포 포탑 부재), `:203-231` (`land` — `:212-213` 낙하를 팝 파티클로 대체, `:220-224` 승리 `isBest` 누락), `:234-257, 296` (`idle`/`over` 상시 `rAF` 공회전), `:274-284` (`restart` UX #8 무확인), `:290` (`localStorage.getItem` 무 `try/catch`), `:308-344` (`aimTo`/`doShoot`/`onPointerMove`/`onPointerDown` 터치 즉시 발사·`dy>0` 오발), `:347-357` (`onKeyDown` 수정자·IME·반복·게임오버 가드 누락), `:359-364` (`hint` 모바일 PC 문구·`Try again`/`New Game` 불일치), `:367-405` (`GameShell` `compactHeader` 미사용·`:369` `float: true` `reduced-motion` 우회·`:386, 390` `PlayZone` 상하 12% 데드존·`:391-402` `GameOverlay tone="neon"`·`400ms` 쉴드 부재·`36px` CTA), `:408-443` (`drawBubble` 0% CVD 심볼); `src/components/game-shell/GameShell.tsx:44-53, 95-103`, `src/components/game-shell/PlayZone.tsx:24-28`, `src/components/game-shell/GameOverlay.tsx:18-19, 31-47`, `src/lib/games/gardenRollout.ts:147, 209-250, 253-265`, `src/lib/games/loadingBox.ts:47`, `src/lib/games/objectives.ts:25`, `src/lib/games/registry.ts:803-829`, `src/lib/games/gameIntros.ts:61-62`, `src/lib/games/collections.ts:68, 140`.
  - **카피 ↔ 코드 대조 (`consistency.mjs --strict` 모순 0, UX 불일치 2건)**: `registry.ts:804-829`·`gameIntros.ts:61-62`·`objectives.ts:25`의 3+ 매치·벽 반사·낙하 2배 점수 규칙은 엔진과 일치하나, `GameBubbleShooter.tsx:359-364`는 모바일에서 `mouse/Click/Space`를 안내하고 게임오버 시 모달 버튼(`Try again`)과 다르게 `Press New Game to try again.`을 안내한다.
  - **자동 게이트 현황 (`4a92421f`)**: `vitest` 5파일 **145/145 통과**(`bubbleshooter/engine.test.ts` 11, `gardenRollout.test.ts` 5, `gameStats.consistency.test.ts` 110, `mergeRules.test.ts` 8, `GameShell.test.tsx` 11 — 단 `GameBubbleShooter.test.tsx` 부재), `pnpm build` (325/325), `node scripts/check-routes.mjs` (118+54 OK), `node scripts/checks/consistency.mjs --strict` **`게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`**. `e2e/smoke.spec.ts:649-652`와 `e2e/garden-frame.spec.ts:186-194`는 캔버스 가시성·텍스트 대비만 검사하므로 슈터 관통 위험선·0% CVD 이중부호화·터치 즉시 발사·`PlayZone` 12% 데드존·rAF 공회전·`400ms` 쉴드 부재·`keydown` 7/7 누수·5자리 Best 3행 HUD 붕괴를 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`bs-blind-1-1222`, `bs-blind-2-1222`, `bs-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들, PNG `IHDR`/`IDAT`/`IEND` 클린 청크·`mtime 2026-12-22T00:00:00Z` 통일, 12/12 SHA-256 일치)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫10초 | 조작감 | 시각완성 | 가독성 | 피드백 | 깊이·재미 | 모바일390 | 마무리 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `bs-blind-1-1222` | **3.8** | 출시 불가 | 2 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 8 |
| `bs-blind-2-1222` | **3.5** | 출시 불가 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 7 |
| `bs-blind-3-1222` | **3.4** | 출시 불가 | 1 | 1 | 1 | 1 | 0 | 0 | 1 | 1 | 6 |
| **집계** | **평균 `3.57` · 중앙값 `3.50` · 편차 `0.4 ≤ 2.0` (3/3 만장일치 출시 불가)** | **출시 불가** | **중앙값 1** *(2·1·1)* | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 만장일치 0** | **중앙값 1** *(1·1·0)* | **3/3 전원 1** | **3/3 전원 1** | **항목별 중앙값 합계 `7 / 24`** *(개인 합계 `8 / 7 / 6`, 합계 중앙값 동일 `7 / 24`)* |

- **3인 개별 핵심 지적 요약**:
  - **`bs-blind-1-1222` (`3.8 / 10.0`, `[2,1,1,1,0,1,1,1]` = `8/24`)**: 슈터 중앙 관통 위험선(`01/04/06/10/11.png`), 벽 반사·고스트 스냅 없는 중도 절단 저대비 조준선·좌우 벽 경계 실종(`03/05/06/11.png`), 0% CVD 심볼(`01/07/10.png`), `0/3` 피드백(`04/05/06.png`, `+50` 보드 밖 어두운 배경 묻힘), `02.png` 스크롤 헤더 HUD 잘림·모바일 PC 문구(`mouse/Click/Space`), `GOAL · ↔` 깨진 기호·`Try again` vs `New Game` 불일치·과밀 모달·`11.png` 포커스 링 잔류.
  - **`bs-blind-2-1222` (`3.5 / 10.0`, `[1,1,1,1,0,1,1,1]` = `7/24`)**: 위험선 슈터 관통·위기 경고 0(`01/06/07/10.png`), 벽 반사 없는 중도 절단 조준선(`03/05/06/11.png`), `11.png` `New Game` 포커스 링과 `Space` 발사 충돌, `02.png` 모바일 HUD 클리핑, 7~8행 얕은 보드, 0% CVD 심볼, `0/3` 피드백, `GOAL · ↔`·스왑/천장하강/특수버블 부재.
  - **`bs-blind-3-1222` (`3.4 / 10.0`, `[1,1,1,1,0,0,1,1]` = `6/24`)**: 위험선 슈터 중앙 관통·좁은 7~8줄 공간(`01/04/06/07/09~11.png`), 벽 반사·고스트 부재·`06.png` 조준점 2개, `02.png` 스크롤 고정 헤더 HUD 절반 절단, 0% CVD(핑크-보라/시안-그린 혼동), `0/3` 피드백·`0/3` 깊이, `GOAL · ↔`·모바일 PC 문구·`Try again`/`New Game` 모순·`11.png` 포커스 링·3D OS 이모지(`🔊`).
- **3인 공통 치명 결함 TOP 5**:
  1. **[치명] 위험선(`y=445.7`) 슈터(`y=450`) 중앙 관통 · 위기 경고 0 · 7~8행 얕은 보드**: 위험선이 발사대 버블을 가로질러 위기 판별과 공간 여유가 붕괴(`01/04/06/07/10/11.png`, `engine.ts:23-24, 32`).
  2. **[치명] 피드백 3/3 만장일치 `0/3` — 보드 위 점수 팝업·낙하 물리·콤보 연출 전무 & `+50` 보드 밖 어두운 여백 묻힘**: 팝/낙하 시각 구분 0, `04/05/06.png` 액션 피드백 부재, `float: true`로 감속 모션 우회 및 HUD 바깥 잔상(`GameBubbleShooter.tsx:212-213, 369`).
  3. **[치명] 0% 색각(CVD) 심볼 이중부호화 — 5색 10쌍 전부 휘도 대비 `< 2.0:1` · 4/10쌍 치명 혼동(`ΔE2000 < 12`, 최악 `5.62`)**: 시안-그린(T `5.62`), 옐로우-그린(P `10.08`), 시안-퍼플(D `11.19`), 핑크-퍼플(P `11.73`)이 문양 없이 붕괴(`01/07/10.png`, `GameBubbleShooter.tsx:29, 408-443`).
  4. **[치명] 벽 반사·착지 고스트 스냅 없는 저대비 중도 절단 조준선 · 좌우 벽 경계 실종 · 터치 즉시 발사(`PlayZone` 12% 데드존) · 포커스 링/Space 충돌**: 조준 정밀도 붕괴(`03/05/06/11.png`), 모바일 드래그 조준 불가, `11.png` `New Game` 포커스 링 + `Space` 충돌 위험, `keydown` 7/7 가로채기.
  5. **[치명] `GARDEN_PAPER_BOARD` 미편입 다크 네온 슬랩(`14.06:1`) · `02.png` 모바일 스크롤 HUD 절단 · 과밀 모달(`+72px` 시트 확장, CTA `36px`) · 카피/UI 미완성(`GOAL · ↔`, PC 문구, `Try again`/`New Game` 모순, OS 이모지 `🔊`) · 깊이(스왑/천장하강/콤보) 전무**.

---

## 4. 장부 8항목 기준 채점 — 항목별 중앙값 합계 `7 / 24` *(개인 합계 `8 / 7 / 6`, 합계 중앙값 동일 `7 / 24`)*

> ※ 블라인드 8축 중앙값 `[1, 1, 1, 1, 0, 1, 1, 1]`(`첫10초 1, 조작감 1, 시각완성 1, 가독성 1, 피드백 0, 깊이·재미 1, 모바일390 1, 마무리 1`, 합계 `7/24`)을 장부 8개 열(`첫 10초 | 조작감 | 손맛(피드백·사운드) | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관`)에 1:1 의미 대응시켜 **`[1, 1, 0, 1, 1, 1, 1, 1]` = `7 / 24`**로 기록한다(3/3 만장일치 `0/3`인 `피드백` → `손맛(피드백·사운드) 0`).

| 항목 | 점수 | 수치·캡처·코드 근거 (`4a92421f`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `616~633ms`·즉시 조준 가능하나, 진입 즉시 **위험선이 슈터 중앙을 관통(`y=445.7 vs 450`)**하고, 좌우 벽 경계가 불명확하며, `GOAL · ↔` 깨진 기호·모바일 PC 문구(`mouse/Click/Space`)·시작 게이트 부재가 첫인상을 저해 (블라인드 `2·1·1`, 중앙값 `1`). |
| 2. 조작감 | **1** | 마우스 포인터·`Space` 발사는 동작하나, **모바일 `onPointerDown` 즉시 발사로 드래그 조준 불가**, **`PlayZone` 상·하단 12%(`43px`) 데드존**, 벽 반사·착지 고스트 스냅 부재, **버블 스왑 부재**, **`400ms` 쉴드 부재(`40.9ms` 즉시 관통)**, **`keydown` 7/7 가로채기**, UX #8 1클릭 무확인 초기화, `visibilitychange`/`blur` 일시정지 부재, `11.png` `New Game` 포커스 링 잔류 (블라인드 3/3 전원 `1`). |
| 3. 손맛(피드백·사운드) | **0** | **3인 만장일치 `0 / 3`**: 팝/낙하가 동일 파티클로 처리돼 중력 낙하 2배 보너스 피드백이 없고, 보드 위 점수/콤보 팝업이 전무하며(`+50`이 HUD 상단 암흑 여백에 묻힘, `05.png`), 위기 경고 펄스 0, **`idle`/`over` rAF `61회/500ms` 무한 공회전**, 프레임 고정 속도(`SHOT_SPEED=7`), **`prefers-reduced-motion`에서도 `float: true` 우회로 `+80` 스폰** (블라인드 `0·0·0`). |
| 4. 읽기 쉬움 | **1** | DOM 텍스트(`6.46:1+`)는 통과하나 **0% CVD 심볼 이중부호화**로 5색 10쌍 전부 휘도 대비 `< 2.0:1`·**4/10쌍 치명 혼동**(시안-그린 T `5.62`, 옐로우-그린 P `10.08`, 시안-퍼플 D `11.19`, 핑크-퍼플 P `11.73`). DOM 비텍스트 `6/7`·`10/14` 실패, Canvas 위험선(`1.82:1`)·발사대 링(`2.26:1`)·테두리(`1.17:1`) 실패, `Try again` vs `Press New Game` 문구 모순 (블라인드 3/3 전원 `1`). |
| 5. 난이도 곡선 | **1** | 5색 3+ 매치·고립 낙하 2배 점수 기본 규칙은 동작하나, **7~8행 얕은 공간(`MAX_ROWS=9`)**에 천장 하강(미스 카운터)·콤보 배율·단계별 압박·특수 버블·버블 스왑이 전무해 전략적 긴장 곡선이 단조로움 (블라인드 `깊이·재미` `1·1·0`, 중앙값 `1`). |
| 6. 다시 하고 싶음 | **1** | `best:bubble-shooter`(`max`)·`stats:bubble-shooter`(`recordResult`)·주간 리더보드(`leaderboard.ts:43`) 연동과 자연 3판 오류 `0/0`은 정상이나, 런 통계(명중·최대 낙하·콤보)·승리 `New best!` 표기(`:220-224` 누락)·다음 도전 루프가 부재하고 과밀 Game Over 모달(`+72px` 확장)이 완료감을 저해 (블라인드 `마무리` 3/3 전원 `1`). |
| 7. 모바일 390 | **1** | 초기 콜드 `CLS 0`·`overflowX 0`·`foldClipPx 0`·`ux-audit small: []`는 양호. 감점: **`compactHeader` 미사용으로 `360×740` 5자리 Best(`12500`) 시 3행 `76px`(+32px 점프)·2줄 `New Game`(`52px`) 붕괴**, `02.png` 스크롤 고정 헤더 HUD 절반 절단, 득점 Game Over 시트 **`+72px` 확장(`358→430px`)**·CTA `36px`/`Submit` `38px`(`<44px`), 터치 즉시 발사·12% 데드존·모바일 PC 문구 (블라인드 3/3 전원 `1`). |
| 8. 세계관 | **1** | 상단 R7f 크림 정원 셸은 적용되어 있으나 내부가 `GARDEN_PAPER_BOARD` 미편입 다크 네온 퍼플 슬랩(`#2e2342`/`#241c4a`, `14.06:1`) + 하드코딩 네온 구체 + OS 3D 이모지(`🔊`/`🔇`) + `GameOverlay tone="neon"` + `1440px` 좌우 거대 암흑 여백으로 정원 세계관과 단절됨 (블라인드 `시각완성` 3/3 전원 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, `7 → 18 / 24`, 저장 키·공용 셸 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`GameBubbleShooter.tsx:74-78, 290`, `best:bubble-shooter` 평문 양의 정수 `max`, `mergeRules.ts:31`, `leaderboard.ts:43`), `recordResult` 호출 줄(`GameBubbleShooter.tsx:223, 228` — `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 `localStorage`/`storageKey` 줄 diff 0 또는 기존 헬퍼 유지), `src/lib/games/bubbleshooter/engine.ts` 기존 export 계약(`FIELD_W`/`FIELD_H`/`BUBBLE_R`/`BUBBLE_D`/`COLS`/`ROW_H`/`TOP_Y`/`MAX_ROWS`/`DEATH_ROW`/`NUM_COLORS`/`FILL_ROWS`/`MIN_MATCH`/`POP_SCORE`/`DROP_SCORE`/`SHOOTER`/`colsInRow`/`cellX`/`cellY`/`cellCenter`/`neighbors`/`emptyGrid`/`stateFromGrid`/`isCleared`/`isOver`/`sameColorCluster`/`traceShot`/`newGame`/`shoot`) 및 `engine.test.ts` 11건 호환, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 계약에는 파괴적 변경이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] 정원 종이 판(`GARDEN_PAPER_BOARD` + `bubbleshooter/garden.ts`) · 5색 고유 기하학 심볼 CVD 이중부호화 · 슈터 위 안전 위험선 분리+위기 펄스 · 1행 `44px` 고정 HUD(`360`/`390` `0`점프) · 모바일 드래그-조준-릴리스 + `PlayZone` `0`인셋**
   - **코드 근거**: `gardenRollout.ts:147, 209-250` (다크 네온 단절 `14.06:1`), `GameBubbleShooter.tsx:29-30, 129-138, 338-344, 359-405, 408-443`, `engine.ts:23-24, 32`, `loadingBox.ts:47` (0% CVD 심볼·4/10쌍 치명 혼동 최악 `5.62`, DOM 비텍스트 `6/7`·`10/14` 실패, 위험선 `1.82:1` 슈터 관통 `y=445.7 vs 450`, `compactHeader` 미사용 `360px` 5자리 Best 3행 `76px` 붕괴, 득점 모달 `+72px` 시트 확장·CTA `36px`, `onPointerDown` 즉시 발사·`PlayZone` 12% 데드존, 모바일 PC 문구·`Try again`/`New Game` 충돌·OS 이모지 `🔊`).
   - **수정 내용**: ① `bubble-shooter`를 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 편입하고 `src/lib/games/bubbleshooter/garden.ts` 보태니컬 팔레트·명확한 좌우 나무/석재 벽 경계·플랫 SVG 음소거/스왑/일시정지 아이콘을 적용해 DOM·Canvas WCAG **0실패** 달성, ② **5색 정원 구슬 각각에 고유 기하학 심볼(원/별/다이아/잎/삼각 등 고대비 이중부호화)**을 새겨 정상·Machado P/D/T 전 유형에서 오인 0 달성, ③ **위험선을 슈터 영역 위 안전한 수평 경계로 완전 분리**하고 버블 근접 시 경고 펄스+위험 배지를 표시, ④ `GameShell compactHeader` + `newGameVariant="ghost"` + `loadingBox.ts:47` 정합 + `GameOverlay tone="cozy" compact keepSeat quietNext`(CTA `≥44px`)로 **4뷰포트 1행 `44px` 고정 HUD(5자리 점수 0점프, `CLS 0`, `overflowX 0`, `overlayPanelOverflowPx 0px`)**와 플랫폼별 입력 안내 정합을 보장, ⑤ 모바일 터치를 **드래그-조준-릴리스**(취소 영역 지원)로 전환하고 `PlayZone` 상·하단 0인셋(또는 전영역 안전 포인터 캡처)·`dy>0` 오발 차단을 적용.
   - **사전 가설 Ha**: `세계관` **+2** (`1 → 3`) · `모바일 390` **+1** (`1 → 2`) · `읽기 쉬움` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`).

2. **[Hb] 풀길이 벽 반사 뱅크샷 조준선 + 착지 고스트 스냅 + 대포 포탑 + 버블 스왑 · `0`-스핀 `rAF` · `400ms` 쉴드 · `blur`/`visibilitychange` 정지 · UX #8 확인 · `keydown` 가드 · `reduced-motion` `0`-잔상 · 팝/낙하 물리 파티클 & 보드 위 점수 팝업**
   - **코드 근거**: `GameBubbleShooter.tsx:48, 80-96, 143-200, 212-213, 234-257, 274-284, 347-357, 369` (벽 반사·고스트 스냅·대포 포탑·스왑 부재, 낙하 물리 미분리·보드 위 점수 팝업 부재, `idle`/`over` `61회/500ms` rAF 공회전, `SHOT_SPEED=7` 프레임 고정, `40.9ms` 모달 관통, `visibilitychange`/`blur`·Pause 부재, UX #8 1클릭 리셋, `keydown` 7/7 가로채기·포커스 링 충돌, `float: true` `reduced-motion` `+80` 스폰).
   - **수정 내용**: ① `traceShot` 경로 전체를 고대비 점선+벽 반사점 꺾임+최종 착지 셀 고스트 링으로 렌더링하고 회전 대포 포탑·**현재↔다음 버블 스왑(탭/클릭/`S`/`Shift`)**·키보드 정밀 조준(`←`/`→`/`A`/`D`)을 추가, ② 델타타임 보정 비행·**고립 버블 중력 낙하 물리 애니메이션**·터짐 파동 파티클·**보드 위 부유 점수/콤보 팝업**을 구현(HUD 밖 `+N` 이탈 제거), ③ 투사체/파티클/낙하가 없을 때와 `paused`/`over`/`won` 상태에서 **`0`-스핀 `rAF`**로 완전 정지, ④ **`400ms` 오버레이 `pointer-events-none` 쉴드**, `visibilitychange`·`window.blur` 자동 일시정지 + `P`/`Escape` Pause, 진행 중 `New Game` **UX #8 2탭 확인**, `keydown` `Ctrl`/`Meta`/`Alt`/`Shift`/`isComposing`/`repeat`/게임오버 가드 + 헤더 버튼 포커스 정리, `float: 'above'` 또는 자체 정적 카운터로 **`reduced-motion` `0`-잔상** 보장.
   - **사전 가설 Hb**: `손맛(피드백·사운드)` **+2** (`0 → 2`) · `조작감` **+2** (`1 → 3`).

3. **[Hc] 11~12행 깊이 확장 · 천장 하강 미스 카운터 · 콤보/낙하 보너스 · 런 통계 · 승리 `New best!` · 다음 도전 루프**
   - **코드 근거**: `engine.ts:23-24, 284-334`, `GameBubbleShooter.tsx:220-229, 391-402` (`MAX_ROWS=9` 얕은 공간, 천장 하강·미스 카운터·콤보 배율·런 통계 부재, 클리어 시 `isBest` 미갱신, 다음 도전 리플레이 루프 약함).
   - **수정 내용**: ① 기존 `engine.ts` export 계약을 보존하면서 플레이 모드의 보드 깊이를 **11~12행**으로 확장하고, 미매치 발사 누적 시 시각화되는 **천장 하강 미스 카운터(남은 안전 발사 핍)**와 연속 매치 **콤보/대규모 낙하 보너스**를 도입, ② 결과 모달에 **런 통계(발사 수·팝/낙하 수·최대 콤보/최대 일괄 낙하)**와 **승리 시 `New best!` 배지**(`res.cleared` 분기 `isBest` 수정)를 표시하고 즉시 다음 라운드/도전 루프를 제공(새 `localStorage` 키 0).
   - **사전 가설 Hc**: `난이도 곡선` **+1** (`1 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+11** (장부 **`7 → 18 / 24`**, 목표 **`≥ 18 / 24`** `[2, 3, 2, 2, 2, 2, 2, 3]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`3.57 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.2 / 10`**, 개선폭 **`Δ ≥ +3.5`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `bubble-shooter` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·기존 엔진 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:bubble-shooter` 평문 양의 정수 `max`, `mergeRules.ts:31`, `leaderboard.ts:43`), `recordResult` 표준 계약(`stats:bubble-shooter`, `gameStats.consistency.test.ts` 통과 — `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 `localStorage`/`storageKey` 줄 무침범 유지), `src/lib/games/bubbleshooter/engine.ts` 기존 export 계약 및 `engine.test.ts` 11건 호환, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 테스트 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트·엔진 테스트 신규 작성 및 2방향 오답 검사 선행 (`src/components/games/GameBubbleShooter.test.tsx`)**:
   - 현재 부재한 `GameBubbleShooter.test.tsx`와 `bubbleshooter/garden.test.ts`를 선행 작성하고 `engine.test.ts`를 확장해 기존 계약을 유지하면서 새 단언(5색 심볼 CVD 이중부호화·전수 대비 0실패, 위험선↔슈터 분리, 드래그-조준-릴리스 & `PlayZone` 0인셋, 벽 반사 풀길이 조준선+착지 고스트+버블 스왑, `0`-스핀 `rAF`, `400ms` 쉴드, `visibilitychange`/`blur`/Pause, UX #8 2탭 리셋, `keydown` 수정자·IME·반복·게임오버 가드, `reduced-motion` `0`-잔상, 11~12행+천장 하강 미스 카운터+콤보/낙하 보너스+승리 `New best!`)이 main 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/check-routes.mjs && node scripts/checks/consistency.mjs --strict` 모순 0건, `bubbleshooter/engine.test.ts`·`GameBubbleShooter.test.tsx`·`garden.test.ts`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts` 통과 확인, UI·조준·깊이가 바뀐 `/bubble-shooter` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·색각·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[f] bubble-shooter` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `bubbleshooter/garden.ts` DOM·Canvas 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`(WCAG **0실패**) + 5색 고유 기하학 심볼 CVD 이중부호화(정상·Machado P/D/T 오인 0) + 위험선 슈터 상단 분리 + 플랫 SVG + `360×740`·`360×780`·`390×844`·`1440×900` 4뷰포트 1행 `44px` 고정 HUD(5자리 점수 0점프, `CLS 0`, `foldClipPx === 0px`, `boardStretchPx === 0px`, `overlayPanelOverflowPx === 0px`) + `node scripts/ux-audit.mjs` `/bubble-shooter`(초기·플레이·종료) `small: []`·`zoomInputs: []`·`noFeedback: []` + `0`-스핀 `rAF` + `reduced-motion` `0`-잔상 + `AudioContext` 0누수 + 머지 후 사후 3인 역순 이중 블라인드 **`≥ 7.2 / 10`** (`Δ ≥ +3.5`) · 장부 **`7/24 → ≥18/24`** 목표 검증.
