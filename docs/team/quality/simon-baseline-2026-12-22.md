# Color Sequence (`simon`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`3fb9448377e163d52366c75624cecd2062d58fbe`** (`3fb9448`, 측정 시점 `origin/main` head; 문서 브랜치는 최신 `origin/main` `bb1b183a` 위에 rebase, `GameSimon.tsx`·`simon/engine.ts` diff 0)
> 캡처 경로: `docs/team/quality/captures/simon/simon-3fb9448-before-{360,390,1440}-*.png` (12장) · 계측 로그 `simon-3fb9448-before-log.json` (전부 `?ref=qa`, `/api/**` 차단)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-21.md` ~ `2026-12-23.md`)**: `simon`은 `12-21` **41위(`1명/1건`)**, `12-22` **42위(`1명/1건`)**, `12-23` **44위(`1명/1건`)**를 기록했으며, 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 3일 지표(`2026-12-21` ~ `2026-12-23`) 모두 상위 10 표 미등재(14일 누적 `1명/1건`).
- **기준값 판정**: `view 1`, `n = 1 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측 확인 (정상)**: `src/components/games/GameSimon.tsx:13, 215-223`에서 오답 게임오버 시 `recordFinish(storageKey.replace(/^best:/, ''))`(`:221`)를 호출해 `stats:simon` (`plays`, `wins: 0`) 및 `/api/hit` 중립 `'finish'` 비콘을 정상 송신한다(`src/lib/games/gameMeta.ts:80` `endless: true`, `src/lib/gameStats.ts:90-94` 규약 적합). 자연 플레이 5판 전 판에서 `'finish'` 비콘 및 `stats:simon` 저장이 실측 확인됨.

---

## 2. 실측 환경 및 Playwright 5판 플레이·엔진/시퀀스 프로브 요약 (`3fb9448`, 프로덕션 `out/`)

- **자연 플레이 5판** (`Math.random`·정상 모션 그대로, `/simon?ref=qa`, `/api/**` 차단):

| 판 ID | 뷰포트·입력 | 완주 라운드 | 결과 | `best:simon` 저장 | `stats:simon` | `/api/hit` 이벤트 | 비-API 콘솔/페이지 오류 | 긴 프레임(>50ms) 로드/플레이 · maxPlayMs | 특수 검증 |
|---|---|---:|---|---|---|---|---|---|---|
| `nat-390-g1-touch-r3-newbest` | `390×844` 터치 | 3 | 신기록 종료 (`you-win`, `"New best! 3"`) | `"3"` | `{"plays":1,"wins":0}` | `pageview, view, next_seen, finish, next_show` | 0 / 0 *(차단 `/api/**` 8건 제외)* | 0 (`16.6ms`) / 1 · **`91.6ms`** | **오답 패드(`green`) 400ms 후에도 점등 고착**, 원형 보드 `+36px` 세로 늘어남(`358→394`), `Play again` 리셋 정상(`round=1, score=0`) |
| `nat-390-g2-touch-newbest-then-gameover` | `390×844` 터치 | 2 → 0 | 신기록 → 일반 종료 (`game-over`, `"Game over"`) | `"2"` | `{"plays":2,"wins":0}` | `… finish, next_show, finish, next_show` | 0 / 0 *(차단 10건)* | 0 (`17.5ms`) / 0 · `10.4ms` | 기존 최고점 `2` 보존·`plays=2` 누적·`'finish'` 비콘 확인, 오답 패드(`yellow`) 점등 고착·보드 `+36px` 늘어남(`358→394`) 재현 |
| `nat-390-g3-touch-ux8-mute-showinglock` | `390×844` 터치 | 1 | 도중 리셋 → 종료 (`ux8-wipe-then-gameover`) | `"1"` | `{"plays":1,"wins":0}` | `pageview, view, next_seen, finish, next_show` | 0 / 0 *(차단 8건)* | 0 (`25ms`) / 0 · `10.3ms` | **UX #8 실패**: R2(`score=1`) 진행 중 `New Game` 1탭이 확인 없이 `R1/score=0` 즉시 초기화; `showing` 중 패드 잠금(`disabled=true`)·Mute 토글(`"1"→"0"`) 정상 |
| `nat-1440-g4-desktop-r5-reload` | `1440×900` 마우스 | 5 | 신기록 종료 → 새로고침 (`new-best-5-then-reload`) | `"5"` | `{"plays":1,"wins":0}` | `… finish, next_show, dwell×2, pageview, view, next_seen` | 0 / 0 *(차단 16건)* | 0 (`10.3ms`) / 0 · `0ms` | 5라운드 완주·데스크톱 보드 늘어남 `0px`(`400×400`), 새로고침 후 `Best 5` 복원 정상(`round=0, score=0`) |
| `nat-1440-g5-desktop-keyboard` | `1440×900` 키보드 | 1 | 키보드 프로브 (`keyboard-probe`) | `"1"` | `{"plays":1,"wins":0}` | `pageview, view, next_seen, finish, next_show` | 0 / 0 *(차단 8건)* | 0 (`16.6ms`) / 0 · `10.3ms` | **전역 단축키(`1~4`, 방향키, `Space`) 전면 미구현**(`idleStillShownAfterSpace=true`, `globalKeys1234ArrowsWorked=false`); 포커스+`Enter`/`Space`만 동작 |

- **결정적 장면 캡처 12장** (`-det`, 각 장면 독립 브라우저 컨텍스트, 고정 `Date=2026-12-22T12:00:00Z` · `mulberry32(20261222)`, 정상 모션, `scrollY = 0`):

| 파일 접미사 | 폭 | 라운드 · 점수 · 최고 | 점등 패드 · 보드 크기 | 장면 설명 |
|---|---|---|---|---|
| `360-1first` | `360×740` | R0 · S0 · B0 | 없음 · `328×328` | 소형 모바일 최초 진입 첫 화면 (`Ready?` 오버레이 + 헤더 `Start` 이중 노출, 블러 외곽 4색 잔상) |
| `360-2lit-det` | `360×740` | R1 · S0 · B0 | `blue` · `328×328` | 소형 모바일 시퀀스 점등 (`Watch the pattern…`, 스탯 2줄 + `New Game` 2줄, 중앙 반투명 허브 뒤 직각 코너 투과) |
| `390-1first` | `390×844` | R0 · S0 · B0 | 없음 · `358×358` | 모바일 터치 최초 진입 첫 화면 (`Ready?` 오버레이, 이중 `Start` 버튼, 블러 외곽 4색 잔상) |
| `390-2lit-det` | `390×844` | R1 · S0 · B0 | `blue` · `358×358` | 모바일 터치 R1 시퀀스 점등 (`Watch the pattern…`, 탁한 갈색 노랑 `#894b00`, 비색각 기호 0) |
| `390-3input-det` | `390×844` | R2 · S1 · B1 | 없음 · `358×358` | 모바일 터치 R2 플레이어 입력 단계 (`Your turn — repeat the sequence.`, 보드 내 관찰/입력 시각 구분 및 `k/N` 진행 표시 전무) |
| `390-4highround-det` | `390×844` | R5 · S4 · B4 | `blue` · `358×358` | 모바일 터치 고라운드 진행 (`Round 5 / Score 4 / Best 4`, `Watch the pattern…`, 중앙 허브 정적 `SEQUENCE`) |
| `390-5gameover-det` | `390×844` | R5 · S4 · B4 | **`green` 고착** · **`358×394`** | 모바일 터치 게임오버 (`New best! 4`, 원형 보드 `+36px` 알약 찌그러짐, 오답 `green` 패드 점등 고착, 오답 원인 누락, 하단 stale `Press Start…` 문구) |
| `1440-1first` | `1440×900` | R0 · S0 · B0 | 없음 · `400×400` | 데스크톱 최초 진입 첫 화면 (크림 정원 셸 속 남보라 네온 박스 `14.06:1`, 이중 `Start` 버튼) |
| `1440-2lit-det` | `1440×900` | R1 · S0 · B0 | `blue` · `400×400` | 데스크톱 R1 시퀀스 점등 (`Watch the pattern…`, 반투명 중앙 허브 뒤 사분원 직각 코너 투과) |
| `1440-3input-det` | `1440×900` | R2 · S1 · B1 | 없음 · `400×400` | 데스크톱 R2 플레이어 입력 단계 (`Your turn — repeat the sequence.`, 스텝 `k/N` 표시 부재) |
| `1440-4highround-det` | `1440×900` | R5 · S4 · B4 | `blue` · `400×400` | 데스크톱 R5 고라운드 진행 (`Round 5 / Score 4 / Best 4`, 점등 시퀀스) |
| `1440-5gameover-det` | `1440×900` | R5 · S4 · B4 | **`green` 고착** · `400×400` | 데스크톱 게임오버 (`New best! 4`, 오답 `green` 패드 점등 고착, 비활성 `Submit` `3.02:1` 저대비, 하단 stale `Press Start…`) |

- **게임오버 알약 찌그러짐 · 오답 패드 점등 고착 · 오디오 누수/역전 · `reduced-motion` `+1` 고착 코드 원인 (`src/components/games/GameSimon.tsx`)**:
  1. **오답 패드 영구 점등 고착 (`GameSimon.tsx:208-223`)**: `onPadPress`가 `:208`에서 `lightPad(pad)`로 오답 패드를 먼저 켠 뒤 `:210`에서 `after(200, () => setActive(...))`로 소등 타이머를 예약하지만, 바로 아래 `:215-216`에서 `!res.correct` 분기가 `clearTimers()`를 호출해 `:210`의 소등 타이머를 취소한다. 결과적으로 틀린 패드가 게임오버 오버레이 뒤에서 영구 점등 상태로 남는다.
  2. **원형 보드 알약 찌그러짐 (`GameSimon.tsx:267, 313-333` + `GameOverlay.tsx:92-113`)**: `simon-board`가 `aspect-square w-full rounded-full`(`:267`)이고 `GameOverlay`가 `keepSeat` 없이(`:313-333`) 내부에서 `OverlayScoreSubmit`+리더보드 링크+다음 게임 버튼(`370.1px` 높이)을 렌더하므로, `GameOverlay.tsx:104`가 보드의 `minHeight`를 `394px`로 늘려 원형 보드가 **`360px`에서 `+66px`(`328×394`)·`390px`에서 `+36px`(`358×394`)** 세로 알약으로 찌그러진다(`360×740`에서는 `gardenBoard` 하단도 `752.5px`로 폴드 `12.5px` 초과).
  3. **중앙 허브 반투명 투과·상태/스텝 부재 (`GameSimon.tsx:294-298`)**: 중앙 허브가 `bg-bg/90` 반투명이라 뒤쪽 4개 사분원의 직각 내부 코너와 십자 틈새가 그대로 비치며, 내용도 상태·스텝과 무관한 정적 `SEQUENCE` 문구뿐이다.
  4. **하단 stale 힌트 (`GameSimon.tsx:242-247`)**: `phase === 'input'`·`'showing'` 외의 모든 상태(`roundwait`·`over`)가 `'Press Start, then repeat the color sequence.'`로 떨어져 게임오버 화면에서도 존재하지 않는 `Start`를 누르라고 안내한다.
  5. **웹 오디오 `AudioContext` 누수 + 고라운드 오디오-시각 역전 (`GameSimon.tsx:45-50, 53-98, 152-171`)**: `useSimonTones()`(`:53-98`)가 `useGameSound()`와 별개 `AudioContext`를 생성하면서 언마운트 `close()`를 호출하지 않아 세션마다 컨텍스트가 누수된다. 또한 `playPad(pad, duration = 0.34)`(`:77`, stop tail `+0.02s` = `360ms`)가 고정 길이인 반면 `lightMs(round)`는 `Round 9`부터 `320ms→240ms`로 줄어 **오디오가 소등 후 20~100ms 초과 지속**되고, `Round 12+`(`stepMs = 360ms`)에서는 연속 음 사이 무음 간격이 **`0ms`**로 뭉개진다.
  6. **`prefers-reduced-motion: reduce` `+1` 영구 고착 (`GameSimon.tsx:255` + `GameShell.tsx:44-52`)**: `simon-pad-lit` 펄스는 `!reducedRef.current`(`:276`)로 정상 생략되고 색상 변화도 유지되나, `Round` 스탯에 `float: true`(`:255`)를 넘겨(`GameShell.tsx:44-48`은 `float === 'above'`만 `reduced-motion` 스킵) 라운드 진행 후 `.anim-float` `+1` 배지 **3개가 `animationName: "none"`으로 영구 고착**(`stuckAnimFloatCount: 3`).

- **레이아웃·터치·대비·UX 실측 (`3fb9448`)**:
  - **가로 넘침·가시 말줄임**: 360·390·1440 전 상태 `overflowX = 0`, `truncatedVisible = []`, `noFeedback = []` *(단 4패드는 `transition-colors`로 정규식을 우회할 뿐 `btn-press`/`active:` 터치 눌림 피드백 부재)*.
  - **첫 화면·오버레이 좌표 (`scrollY = 0`)**:
    - `[data-garden-board]` (`idle` → `overNewBest`): `360` `206.5..686.5` (`360×480`) → `206.5..752.5` (`360×546`, **폴드 `+12.5px` 초과**) · `390` `206.5..716.5` (`390×510`) → `206.5..752.5` (`390×546`) · `1440` `221.4..741.4` (`768×520`, 변화 `0`).
    - 헤더 (`headerBar`, `idle`/`playing`): `360` `222.5..298.5` (`328×76`, **스탯 2줄 `Best` 고아 줄바꿈** + `New Game` **2줄 `71.6×52`**) · `390` `222.5..298.5` (`358×76`, **스탯 2줄 `Best` 고아 줄바꿈** + `New Game` **2줄 `83.2×52`**) · `1440` `237.4..281.4` (`400×44`, 1줄, `New Game` `96.5×44`). `Mute` 전 해상도 `44×44`.
    - 원형 보드 `[data-testid="simon-board"]` (`idle`/`playing` → `overNewBest`): `360` `310.5..638.5` (`328×328`, 패드 `146×146`, 허브 `111.5×111.5`) → **`328×394` (`+66px`, 패드 `146×179`)** · `390` `310.5..668.5` (`358×358`, 패드 `161×161`, 허브 `121.7×121.7`) → **`358×394` (`+36px`, 패드 `161×179`)** · `1440` `293.4..693.4` (`400×400`, 패드 `182×182`, 허브 `136×136`) → `400×400` (`+0px`).
    - 하단 힌트 (`idle`/`playing`): `360` `650.5..670.5` (`h=20`, `<740`) · `390` `680.5..700.5` (`h=20`, `<844`) · `1440` `705.4..725.4` (`h=20`, `<900`).
    - 오버레이 패널 (`overNewBest`): `360` `322.5..692.5` (`328.1×370.1`) · `390` `322.5..692.5` (`358.1×370.1`) · `1440` `318.4..668.4` (`376.2×350.1`).
  - **터치 타깃 `< 44px` 및 `scripts/ux-audit.mjs` (`390×844` 터치)**:
    - **보드/오버레이 내부 44px 미달 4건 (전 해상도 동일)**: `idle` 오버레이 `Start` (`65.7×36`, `GameSimon.tsx:307` `py-2`), `over` 오버레이 `Play again`/`Try again` (`100.8×36`, `:319, 330`), `overlay-submit` (`74.1×38`, `OverlayScoreSubmit.tsx:190` `tone="neon"`에서 `min-h-11` 누락), `overlay-leaderboard` 링크 (`177.3×16`, `GameOverlay.tsx:209` `min-h-11` 누락).
    - **`scripts/ux-audit.mjs` (`390`)**: `small`에 4패드(`161×161`)가 잡히나, 이는 패드 크기가 작아서가 아니라 최초 진입 `idle` 상태에서 `Ready?` 오버레이(`:304`)가 4패드 위를 덮어 `elementFromPoint` 히트 테스트를 가로챘기 때문이며(`zoomInputs: []`, `overflowX: 0`, `noSelectCallout: 0`, `touchNone: []`, `noFeedback: []`).
  - **UX #8 결함**: 진행 중(`R2, score=1`) 헤더 `New Game` 1탭(`GameSimon.tsx:182-187, 259`) 시 확인 없이 즉시 `R1/score=0` 초기화.
  - **대비 실측 (WCAG 2.1, `390×844`, `[data-garden-board]` `#2e2342` 기준)**:
    - 판 vs 바깥 크림 종이 `#fffaf0`: **`14.06:1`** (정원 세계관과 네온 다크 박스 정면 충돌).
    - **텍스트 대비 실패 (1건, `< 4.5:1`)**: `over` 상태 비활성 `Submit` 버튼 (`#6183b0` / `#333261`, `14px`) = **`3.02:1`** FAIL (`idle` 11/11 통과 `7.67~14.06:1`, `over` 나머지 15건 통과 `7.52~10.82:1`).
    - **비텍스트 대비 실패 (대거 `< 3.0:1`)**:
      - `simon-board` vs `garden-board`: **`1.00:1`** FAIL · `centerHub` vs `simon-board`: **`1.00:1`** FAIL · `statPill` vs `garden-board`: **`1.00:1`** FAIL (`border` `#514566` **`1.67:1`** FAIL).
      - **4패드 미점등(`base`) vs `simon-board` (`#2e2342`) 전원 FAIL**: `green` (`#0d542b`, `bg-green-900`) **`1.62:1`** · `red` (`#82181a`, `bg-red-900`) **`1.46:1`** · `yellow` (`#894b00`, `bg-yellow-800` 탁한 갈색) **`2.14:1`** · `blue` (`#1c398e`, `bg-blue-900`) **`1.41:1`** (패드 테두리 `#20182e` **`1.16:1`**).
      - 점등(`lit`) vs `simon-board` 및 `lit` vs `base`는 모두 `≥ 3.0:1` 통과 (`green 8.22 / 5.09`, `red 5.07 / 3.47`, `yellow 11.03 / 5.16`, `blue 5.54 / 3.93`). 단 색상 외 도형·기호·번호 단서가 전무해 색각이상자 구분 불가.

- **500시드 엔진·시퀀스·속도 곡선 프로브 (`src/lib/games/simon/engine.ts`, `500 seeds × 20 rounds = 10,000 steps`)**:
  - **색 분포**: `green 24.82% (2482)` · `red 24.56% (2456)` · `yellow 24.67% (2467)` · `blue 25.95% (2595)` (`chiSqAll = 4.950` < df=3 임계 `7.815`, 첫 스텝 `chiSqFirst = 4.272` → 균등 분포).
  - **연속 동일색**: 인접 동일색 비율 **`24.74%`** (`2350/9500`, 순수 i.i.d. 이론치 `25.0%`). 연속 상한이 없어 **12라운드 내 ≥3연속 41.6% (`208/500`) · ≥4연속 12.6% (`63/500`)**, **20라운드 내 ≥3연속 61.4% (`307/500`) · ≥4연속 21.6% (`108/500`) · ≥5연속 4.4% (`22/500`)**, 최장 연속 **8회(`blue`, seed 287)**.
  - **속도 곡선 (`lightMs`/`gapMs` + `playPad` `340ms` + stop tail `20ms`)**: `R1(560/260ms, step 820ms, 재생 1240ms)` → `R8(350/155ms, step 505ms)` → **`R9(320/140ms, 오디오 초과 +20ms)`** → `R11(260/120ms, gap 하한 도달, 오디오 초과 +80ms)` → **`R12+(240/120ms, step 360ms, 오디오 초과 +100ms · 음간 무음 0ms)`**.
  - **치명 버그**: **0건** (`invariantViolations = 0`, `wrongPressFailures = 0`, `noopViolations = 0`). 참고 계약 메모: `extendSequence`를 `over: true` 상태에 직접 호출하면 `over: false`로 덮어쓰며 시퀀스를 이어 붙임(`engine.ts:35-44`).

- **코드 핵심 줄 번호 (`nl -ba`, `bb1b183a` 기준) 및 카피 철자 혼용**:
  - 저장·리더보드: `GameRenderer.tsx:119, 180-181` (`storageKey="best:simon"`), `GameSimon.tsx:190-200` (`:194` `localStorage.getItem`), `:226-229` (`:228` `localStorage.setItem`), `mergeRules.ts:31` (`max` 병합 목록 포함), `leaderboard.ts:46` (`simon: { label: 'Round' }`), `OverlayScoreSubmit.tsx:19-26, 51-69, 186-193`.
  - 계측: `GameSimon.tsx:13, 221` (`recordFinish(storageKey.replace(/^best:/, ''))`), `gameMeta.ts:80` (`endless: true`), `gameStats.ts:90-94`.
  - 규칙·UI·결함 지점: `engine.ts:4-28, 30-32, 35-44, 52-75`, `GameSimon.tsx:17` (`PAD_FREQS`), `:20-29` (`PADS`, `:27` `bg-yellow-800`), `:31` (`CORNER`), `:45-50` (`lightMs`/`gapMs`), `:53-98` (`useSimonTones` `close()` 누락 · `:77` `duration = 0.34`), `:152-171` (`playbackSequence`), `:182-187` (`start` 무확인 리셋), `:202-237` (`onPadPress`, `:208-216` `clearTimers()` 오답 패드 고착), `:239-247` (`round`/`score`·stale `hint`), `:253-264` (`GameShell`, `:255` `float: true`, `:259-260` `onNewGame={start}`·이중 `Start`), `:267-291` (원형 보드·4패드), `:294-298` (반투명 중앙 허브 `bg-bg/90`·정적 `SEQUENCE`), `:300-311` (`idleOverlay` `bg-bg/75`·`Start` `36px`), `:313-333` (`GameOverlay` 기본 `tone="neon"`, `keepSeat` 미설정, `36px` 버튼), `GameShell.tsx:44-52`, `GameOverlay.tsx:92-113, 151, 201-214`, `gardenRollout.ts:57, 193-218` (`GARDEN_PAPER_BOARD` 미포함), `loadingBox.ts:38`.
  - **카피 규칙 모순 0건, 단 US/UK 철자 혼용 존재**: `registry.ts:577-602` (`:579, 580, 582` `Color` vs `:583, 585, 591, 600` `colour`), `objectives.ts:17` (`colour`), `gameIntros.ts:45-46` (`Color Sequence` / `colour pads`), `GameSimon.tsx:247, 269` (`color sequence` / `Color Sequence`). `collections.ts:157-158` (`quick-games`) 규칙 설명은 실제 코드와 일치.
- **자동 게이트 현황 (`3fb9448` / `bb1b183a`)**:
  - `vitest`: `simon/engine.test.ts` (11), `gameStats.consistency.test.ts` (110), `strategyClaims.test.ts` (32), `trademarkNames.test.ts` (6), `gardenRollout.test.ts` (5) → **164/164 통과**. **컴포넌트 테스트(`GameSimon.test.tsx`) 부재**.
  - `node scripts/checks/consistency.mjs`: `게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`.
  - `e2e/smoke.spec.ts:606-610` (`simon`), `e2e/garden-frame.spec.ts` `[b] simon`: **2/2 통과** (`4.8s`, 초기 글자 대비·광고 150px만 검사하므로 비텍스트 1.00~2.14:1 실패·오버레이 비활성 `Submit` `3.02:1`·알약 늘어남·오답 패드 고착은 미검출).

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`simon-blind-1-1222`, `simon-blind-2-1222`, `simon-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들 `simon-blind-1222`, PNG 보조 청크 0건·mtime `2026-12-22T00:00:00.000Z` 통일)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 첫 10초 | 조작감 | 손맛 | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `simon-blind-1-1222` | **2.9** | 1 | 1 | 0 | 1 | 1 | 1 | 1 | 0 | 6 |
| `simon-blind-2-1222` | **3.2** | 1 | 1 | 0 | 1 | 1 | 1 | 1 | 0 | 6 |
| `simon-blind-3-1222` | **3.0** | 1 | 1 | 0 | 1 | 1 | 1 | 1 | 0 | 6 |
| **집계** | **평균 3.03** · **편차 0.3 ≤ 2.0 (판독 확정)** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 0** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 0** | **3/3 전원 6** |

- **3인 공통 핵심 결함 6건**:
  1. **[치명] 중앙 반투명 허브 뒤 사분원 직각 코너 투과**: 중앙 원형 허브(`bg-bg/90`)가 반투명해 뒤쪽 4개 사분원의 직각 내부 모서리와 십자 간격이 그대로 비쳐 조잡한 미완성 UI로 보임(`GameSimon.tsx:295`).
  2. **[치명] `Watch` vs `Your turn` 보드 시각 구분 및 현재 스텝(`k/N`) 표시 전무**: 중앙 허브가 정적 `SEQUENCE` 문구로 고정되어 있고 보드 테두리/허브가 관찰·입력 페이즈 차이를 전혀 보여주지 않아, 고라운드에서 지금 몇 번째 스텝을 입력 중인지(`k/N`) 알 수 없음(`GameSimon.tsx:296`).
  3. **[치명] GameOver 오답 원인 누락 + stale `Press Start` 문구 + 원형 보드 알약 늘어남 + 오답 패드 점등 고착**: 종료 카드에 기대 색/스텝 원인 안내가 없고, 하단은 stale `Press Start, then repeat the color sequence.`를 노출하며, `360`/`390`에서 원형 보드가 `+66px`/`+36px` 세로 알약으로 찌그러지고, `clearTimers()` 버그로 오답 패드가 뒤에서 계속 켜져 있음(`GameSimon.tsx:208-223, 242-247, 267, 313-333`).
  4. **[치명] 첫 화면 `Start` 버튼 이중 노출 및 블러 외곽 4색 잔상**: `idle` 상태에서 헤더 우측 `Start`와 중앙 오버레이 `Start`가 동시에 떠 시선이 분산되며, 원형 `bg-bg/75` 블러 덮개 바깥 테두리에 4색 실선 잔상이 비침(`GameSimon.tsx:260, 300-311`).
  5. **[치명] 360/390 `Best` 고아 줄바꿈 + `New Game` 2줄 + UX #8 1탭 무확인 초기화**: 모바일 헤더가 2줄(`76px`)로 깨져 `Best` 칩이 혼자 아래 줄에 남고 `New Game` 버튼이 2줄(`71.6×52`/`83.2×52`)로 접히며, 진행 중 1탭으로 확인 없이 즉시 초기화됨(`GameSimon.tsx:182-187, 253-260`).
  6. **[치명] 색각 기호 부재 · 탁한 갈색 노랑 · WCAG 비텍스트 `1.00~2.14:1` 실패 · 오디오 누수/역전 · `reduced-motion` `+1` 고착 3건 · `Color`/`colour` 철자 혼용**: 4패드에 기호/번호가 없고 미점등 노랑(`bg-yellow-800` `#894b00`)이 탁한 갈색이며 미점등 4패드·보드·허브·스탯 알약 전부 비텍스트 `<3:1`(및 비활성 `Submit` `3.02:1`), `useSimonTones` `AudioContext` 미해제 및 Round 9+ 오디오 초과, `reduced-motion` `+1` 3건 고착, 페이지 내 `Color`/`colour` 혼용(`GameSimon.tsx:25-29, 53-98, 247, 255, 269`, `registry.ts:579-585`, `objectives.ts:17`).
- **정지 캡처 한계 메모 (3인 공통)**: WebAudio 4음정 조화·실제 재생 템포/가속 체감·터치 응답 지연은 정지 이미지 한계로 보류(코드·실측에서 `useSimonTones` 누수 및 Round 9+ 340ms 오디오-시각 역전 추가 확정).

---

## 4. 장부 8항목 기준 채점 — 총합 `6 / 24`

> ※ 장부 8항목 `[1, 1, 0, 1, 1, 1, 1, 0]` = 총합 **`6 / 24`**는 3인 블라인드 전원 동일 채점 `[1, 1, 0, 1, 1, 1, 1, 0]` = `6 / 24`와 **100% 일치**한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`3fb9448`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `599~603ms`·4색 원형 패드 구조는 즉시 인식되나, `idle` 시 헤더+오버레이 **`Start` 이중 노출**, 블러 외곽 4색 실선 잔상, 반투명 허브 뒤 직각 코너 투과, `Round`/`Score` 중복 스탯이 첫인상을 흐림 (블라인드 전원 `1`). |
| 2. 조작감 | **1** | `showing` 중 패드 잠금(`disabled=true`) 및 4패드 크기(`146~182px`) 충분. 치명 감점: **UX #8 실패**(R2 진행 중 `New Game` 1탭 무확인 초기화), **전역 키보드 단축키(`1~4`/방향키/`Space`) 0건**, 오버레이 내부 CTA 4종 `<44px`(`Start`/`Play again` `36px`, `Submit` `38px`, `overlay-leaderboard` `16px`), 패드 `active:`/`btn-press` 눌림 피드백 부재 (블라인드 전원 `1`). |
| 3. 손맛 | **0** | **3인 만장일치 `0/3`**: `clearTimers()`(`:216`)로 **오답 패드가 게임오버 뒤에서 영구 점등 고착**, `useSimonTones` `AudioContext` 누수 + 고정 `340ms` 톤이 Round 9+부터 점등보다 20~100ms 길게 남아 Round 12+에서 무음 간격 `0ms`, `prefers-reduced-motion`에서 `Round` `+1` 스팬 **3개 영구 고착**, `nat-390-g1` `91.6ms` 긴 프레임 1건, 라운드 클리어 축하 피드백·오답 피드백 분리 전무 (블라인드 전원 `0`). |
| 4. 읽기 쉬움 | **1** | **WCAG 비텍스트 전면 실패**(`simon-board`/`centerHub`/`statPill` `1.00:1`, 4패드 미점등 `1.41~2.14:1`, 테두리 `1.16~1.67:1`) + 비활성 `Submit` 텍스트 **`3.02:1` FAIL**(`over`). 색각 기호 0, 탁한 갈색 노랑(`#894b00`), 반투명 허브 직각 코너 투과, `Watch`/`Your turn` 보드 시각 구분 및 `k/N` 진행 표시 0, 게임오버 오답 원인 누락·하단 stale `Press Start…`·`Color`/`colour` 혼용 (블라인드 전원 `1`). |
| 5. 난이도 곡선 | **1** | 500시드 프로브 치명 버그 0건·4색 균등 분포(`chiSq=4.950`)·라운드별 1스텝 누적 및 `lightMs 560→240ms`/`gapMs 260→120ms` 선형 가속 존재. 감점: 연속 동일색 상한 부재(12라운드 내 ≥3연속 `41.6%`, 20라운드 내 최장 8연속 `blue`) + Round 9+부터 고정 `340ms` 오디오가 점등·간격과 역전되어 고속 구간에서 연속 동일색 청각 구분이 뭉개짐 (블라인드 전원 `1`). |
| 6. 다시 하고 싶음 | **1** | `best:simon` 영구 저장(새로고침 복원)·`stats:simon` 및 `'finish'` 비콘·주간 리더보드 제출(`OverlayScoreSubmit`) 정상 연동. 감점: 게임오버 시 **어떤 스텝에서 어떤 색을 틀렸는지 오답 원인·복기 정보 전무**, `GameOverlay`가 원형 보드를 알약으로 찌그러뜨리며 `quietNext` 미적용 (블라인드 전원 `1`). |
| 7. 모바일 390 | **1** | `overflowX = 0`·비-API 오류 0·`idle`/`playing` 전 해상도 힌트 원스크린 수용. 치명 감점: **게임오버 시 원형 보드가 `360`에서 `+66px`(`328×394`, 폴드 `+12.5px` 초과)·`390`에서 `+36px`(`358×394`) 알약 찌그러짐**, `360`/`390` 헤더 2줄(`76px`) `Best` 고아 줄바꿈 + `New Game` 2줄(`52px`), 오버레이 CTA 4종 `<44px`, UX #8 1탭 초기화 (블라인드 전원 `1`). |
| 8. 세계관 | **0** | **3인 만장일치 `0/3`**: R7b 노을 정원 크림 바깥 틀(`#fffaf0`) 안에 남보라 네온 다크 박스(`#2e2342`, `14.06:1`) + 원색/탁한 갈색 4사분원 + 반투명 허브 직각 코너 투과 + `GameOverlay tone="neon"`(`:313-333`)이 정원 세계관과 정면 충돌 (블라인드 전원 `0`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, 모두 엔진·저장 키·공용 셸 밖)

> **무침범·범위 경계 확인**: `src/lib/games/simon/engine.ts`(`newGame`, `extendSequence`, `pressPad`), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, `src/components/game-shell/OverlayScoreSubmit.tsx`, 기존 저장 줄·키(`GameSimon.tsx:194, 228`, `best:simon`), `recordFinish` 줄(`GameSimon.tsx:221`, `storageKey` 포함으로 수정 시 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 유발 → diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/`에는 수정이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] `GARDEN_PAPER_BOARD` 크림 종이 정원 판·불투명 중앙 허브(페이즈·`k/N` 스텝 통합)·고대비 비색각 4패드 심볼·`tone="cozy"` 오버레이**
   - **코드 근거**: `gardenRollout.ts:57, 193-218` (`GARDEN_PAPER_BOARD` 미편입 → 남보라 판 `14.06:1` 충돌), `GameSimon.tsx:25-29, 267-298` (4패드 미점등 비텍스트 `1.41~2.14:1` FAIL·탁한 갈색 노랑 `#894b00`·색각 기호 0·반투명 중앙 허브 `bg-bg/90` 뒤 사분원 직각 코너 투과·정적 `SEQUENCE` 문구로 `Watch`/`Your turn` 및 `k/N` 표시 전무), `:313-333` (`tone="neon"` → 비활성 `Submit` `3.02:1` FAIL).
   - **수정 내용**: ① `simon`을 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 전환하고, 4개 정원 패드(예: 잎/베리/해바라기/물방울 또는 뚜렷한 4종 기하 심볼+키번호 `1~4`)에 명확한 색각 보완 심볼·테두리·따뜻한 노랑 팔레트를 적용해 모든 비텍스트 대비 **≥3.0:1** 및 점등/미점등 대비 **≥3.0:1** 확보, ② 불투명 중앙 허브(테두리 링 포함)로 뒤쪽 사분원 직각 코너 투과를 원천 차단하고, 허브 내부에 현재 페이즈(`WATCH` / `YOUR TURN` / `NICE!` / `READY`)와 스텝 진행(`k / N` + 점/진행 링)을 실시간 표시, ③ `GameOverlay tone="cozy"`(자연스럽게 `OverlayScoreSubmit`도 `garden` 톤 전환되어 `Submit` 대비·`min-h-11` 개선) 적용.
   - **사전 가설 Ha**: `세계관` **+1** (`0 → 1`) · `읽기 쉬움` **+1** (`1 → 2`).

2. **[Hb] 1줄 컴팩트 HUD·이중 `Start` 제거·원형 보드 무왜곡(`keepSeat` 또는 비늘어남 오버레이)·오버레이 CTA `≥44px`·UX #8 2탭 확인·전역 키보드(`1~4`/방향키/`Space`)**
   - **코드 근거**: `GameSimon.tsx:182-187, 253-264` (360/390 스탯 2줄 `Best` 고아 줄바꿈 + `New Game` 2줄 `52px`, `idle` 시 헤더+오버레이 이중 `Start`, 진행 중 `New Game` 1탭 무확인 초기화 UX #8, `float: true`로 `reduced-motion` `+1` 3건 영구 고착), `:267, 300-333` (`idle` 블러 외곽 4색 잔상, `GameOverlay`로 원형 보드 `+66px`/`+36px` 알약 찌그러짐 및 `360×740` 폴드 `+12.5px` 초과, `Start`/`Play again`/`Try again` `36px` `<44px`), 전역 키보드 단축키 부재(`nat-1440-g5`).
   - **수정 내용**: ① `GameShell compactHeader` + `newGameVariant="ghost"` + `float: 'above'` 적용(360/390/1440 전 해상도 1줄 44px 헤더·`Best` 고아 및 `New Game` 2줄 해소·`reduced-motion` `+1` 고착 3→0), ② `idle` 첫 화면 이중 `Start` 버튼 해소(헤더 `Start` 제거 또는 비활성·중앙 허브/단일 `Start` CTA 일원화, `min-h-11` ≥44px) 및 블러 외곽 4색 잔상 제거, ③ 게임오버 오버레이에 `compact`+`keepSeat`+`quietNext` 적용(및 `Play again`/`Try again` `min-h-11` ≥44px)으로 **원형 보드 알약 찌그러짐 `0px`**·`360×740` 원스크린 수용 확보, ④ 진행 중(`phase !== 'idle' && phase !== 'over'`) `New Game` 2탭 확인 추가(UX #8 해소), ⑤ 데스크톱 전역 키보드(`1~4` / `QWEA` 또는 방향키로 4패드 입력, `Space`/`Enter`로 시작·재시작) + 패드 눌림 피드백(`active:scale-95` 등) 추가.
   - **사전 가설 Hb**: `모바일 390` **+1** (`1 → 2`) · `조작감` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`).

3. **[Hc] 오답 패드 고착 수정 + 오답 원인/기대 색 공개 + 라운드 클리어 피드백 + 오디오 누수 해소 및 동적 톤 길이 동기화 + 상태 동기화 하단 힌트**
   - **코드 근거**: `GameSimon.tsx:53-98` (`useSimonTones` 언마운트 `AudioContext.close()` 누락 · 고정 `duration = 0.34s`가 Round 9+에서 `lightMs` 초과해 Round 12+ 무음 간격 `0ms`), `:208-223` (`clearTimers()`가 `:210` 소등 타이머를 취소해 오답 패드 영구 점등 고착, 오답 시 기대 패드/스텝 원인 미표시), `:231-234` (라운드 완료 피드백 부재), `:242-247` (`roundwait`/`over`에서 stale `'Press Start, then repeat the color sequence.'` 표시 + `color`/`colour` 철자 불일치).
   - **수정 내용**: ① `useSimonTones` 언마운트 시 `closeAudioContext` 호출로 `AudioContext` 누수 제거 + `playPad(pad, durationSec)`에 현재 라운드 `lightMs(round)` 연동 동적 길이(예: `Math.min(0.32, lightMs(round) / 1000 * 0.85)`)를 전달해 Round 12+에서도 음-시각 동기화 및 최소 무음 간격 확보, ② 오답 시 `active` 즉시 해제 + 짧은 오답 버즈·기대 패드(정답 색/심볼) 강조 beat(`prefers-reduced-motion`에서는 즉시) 후 게임오버 오버레이에 **오답 원인 1줄**(`Step k/N: pressed X, expected Y` + `Score` 요약) 표시, ③ 라운드 완주 시 짧은 축하 톤·중앙 허브 `NICE!` 피드백, ④ 하단 힌트를 `idle`/`showing`/`input`/`roundwait`/`over` 전 상태에 맞춰 동기화(stale `Press Start` 제거, `Color` 표기 통일).
   - **사전 가설 Hc**: `손맛` **+1** (`0 → 1`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+7** (장부 `6 → 13` 목표; `난이도 곡선` `1`은 엔진 `extendSequence` RNG·규칙 불변 경계라 가설에서 제외하되 Hc의 동적 오디오 길이 동기화로 고속 구간 체감은 보조 개선, 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차 평균이 **같은 회차 전** 및 **이번 기준 전(`3.03 / 10`)** 둘 다 초과해야 통과; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `simon` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (엔진·공용 셸·저장 키·문서·e2e diff 0)**:
   - `src/lib/games/simon/engine.ts`(`newGame`, `extendSequence`, `pressPad`), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, `src/components/game-shell/OverlayScoreSubmit.tsx`, 기존 저장 줄·형식(`GameSimon.tsx:194, 228`, `best:simon`), `recordFinish` 줄(`GameSimon.tsx:221` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 변경 **0**, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트 테스트 신규 선행 (`src/components/games/GameSimon.test.tsx`)**: `3fb9448` 호환 정답 테스트(초기 렌더·4패드·시작→시퀀스 재생→정답 라운드 진행→오답 게임오버 및 `best:simon`/`stats:simon` 저장 형식·새 저장 키 0)를 먼저 통과시킨 뒤 구현 + 2방향 오답 검사(main 호환 초록 + 새 단언 main 빨강: 오답 후 `active` 미고착, 오답 원인(기대 색/스텝) 표시, UX #8 진행 중 `New Game` 2탭 확인, 전역 키 `1~4` 입력, `useSimonTones` 언마운트 `AudioContext.close()` 호출, `reduced-motion` `.anim-float` 0건).
3. **편집 본문 ↔ 엔진 모순 0 + R4 재판정 요청 1줄**: `pnpm build && node scripts/checks/consistency.mjs` 모순 0건, `strategyClaims.test.ts` 및 `gameStats.consistency.test.ts` 통과 확인, UI·문구가 바뀐 `/simon` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시 *(페이지 외부 `registry.ts`/`objectives.ts`의 `colour`↔`color` 통일은 편집 카피 트랙으로 별도 분리 가능)*.
4. **대비·원스크린·모바일·UX·오디오 무결성 관문**: `e2e/garden-frame.spec.ts` `[b] simon` 통과(390·1440 글자 대비 및 광고 150px) + 정원 보드·4패드(미점등/점등)·중앙 허브 비텍스트 대비 ≥3.0:1 & 텍스트 대비 ≥4.5:1(비활성 `Submit` 포함) 검증 + `node scripts/ux-audit.mjs` `/simon` `small: []`·`noFeedback: []` + 오버레이 내부 CTA(`Start`/`Play again`/`Submit`) `≥44px` + `360×740`·`390×844`·`1440×900` 전 해상도 1줄 헤더(`Best` 고아·`New Game` 2줄 0)·원형 보드 알약 찌그러짐 `0px`·첫 화면 원스크린 수용 + 오답 패드 고착 0·stale `Press Start` 0·`reduced-motion` `+1` 고착 0.
