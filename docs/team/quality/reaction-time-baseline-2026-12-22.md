# Reaction Time Test (`reaction-time`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`cc26f2726e3dac398fd65f8387af00e3222a7797`** (`cc26f27`, 측정 시점 `origin/main` head; 문서 브랜치는 최신 `origin/main` `ab28a1c6` 위에 rebase, `GameReaction.tsx`·`reaction/engine.ts` diff 0)
> 캡처 경로: `docs/team/quality/captures/reaction-time/reaction-time-cc26f27-before-{360,390,1440}-*.png` (12장) · 계측 로그 `reaction-time-cc26f27-before-log.json` (전부 `?ref=qa`, `/api/**`·`/s/**` 차단)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-21.md` ~ `2026-12-23.md`)**: `reaction-time`은 `12-21` **38위(`1명/1건`)**, `12-22` **39위(`1명/1건`)**, `12-23` **41위(`1명/1건`)**를 기록했으며, 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 3일 지표(`2026-12-21` ~ `2026-12-23`) 모두 상위 10 표 미등재(14일 누적 `1명/1건`).
- **기준값 판정**: `view 1`, `n = 1 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측 확인 (정상)**: `src/components/games/GameReaction.tsx:18, 89-106`에서 유효 반응(`ready → result`) 시 `recordFinish(storageKey.replace(/^best:/, ''))`(`:105`)를 호출해 `stats:reaction-time` (`plays`, `wins: 0`) 및 `/api/hit` 중립 `'finish'` 비콘을 정상 송신한다(`src/lib/games/gameMeta.ts:77` `endless: true`, `src/lib/gameStats.ts:90-94` 규약 적합; 조기 클릭 `tooSoon`은 미기록). 자연 플레이 5판 전 판에서 `'finish'` 비콘 및 `stats:reaction-time` 저장이 실측 확인됨.

---

## 2. 실측 환경 및 Playwright 5판 플레이·엔진/조작 프로브 요약 (`cc26f27`, 프로덕션 `out/`)

- **자연 플레이 5판** (`Math.random`·`performance.now`·정상 모션 그대로, `/reaction-time?ref=qa`, `/api/**`·`/s/**` 차단):

| 판 ID | 뷰포트·입력 | 첫 준비(ms) | 시도 결과 (`Last / Avg / Best`) | 결과 모달 | `best:reaction-time` 저장 | `stats:reaction-time` | `/api/hit` 이벤트 | 비-API 콘솔/페이지 오류 | 긴 프레임(>50ms) 로드/플레이 · maxPlayMs | 특수 검증 |
|---|---|---:|---|---|---|---|---|---|---|
| `nat-390-g1-touch-5rounds-newbest` | `390×844` 터치 | 640 | R1 `260` → 조기 `Too soon!` → R2 `301` → R3 `218` → R4 `251` → R5 `184` (`184 / 243 / 184`) | R1·R3·R5 `New best!` (3회 팝업) | `"184"` | `{"plays":5,"wins":0}` | `pageview, view, next_seen, finish, next_show, finish, finish, next_show, finish, finish, next_show` | 0 / 0 *(차단 13건 제외)* | 0 / 1 · **`177ms`** | 조기 클릭 시 `stats` 불변(`plays=1`), `New best!` 오버레이 시 패드 래퍼 **`268.5→326px` (`+57.5px` 늘어남)**, 1→3자리 전환 시 헤더 2줄(`+32px` CLS) |
| `nat-390-g2-touch-best-reload` | `390×844` 터치 | 626 | R1 `77` → R2 `353` → 새로고침 (`0 / 0 / 77`) | R1 `New best!` → R2 미노출 | `"77"` (보존) | `{"plays":2,"wins":0}` | `… finish, next_show, finish, dwell×2, pageview, view, next_seen` | 0 / 0 *(차단 15건)* | 0 / 0 · `0ms` | 느린 2회차에서 최고기록 `77` 보존·모달 억제·`plays=2` 정상, 새로고침 후 `Best 77` 복원(`Last 0 / Avg 0`, `Ready?`) 정상 |
| `nat-390-g3-touch-ux8-mute-visibility` | `390×844` 터치 | 611 | `158` 후 진행 중 1탭 리셋 → 백그라운드 복귀 `135` | `New best!` | `"135"` | `{"plays":2,"wins":0}` | `pageview, view, next_seen, finish, next_show, finish, next_show` | 0 / 0 *(차단 9건)* | 0 / 0 · `0ms` | **UX #8 실패**(진행 중 `Restart` 1탭이 확인 없이 `Last 158/Avg 158 → 0/0` 및 `Wait for green` 즉시 초기화), `minigames:muted` `"1"→"0"` 정상, **`visibilitychange` 미처리**(백그라운드 탭에서 초록 타이머 그대로 발동) |
| `nat-1440-g4-desktop-mouse-transition-mousedown` | `1440×900` 마우스 | 649 | R1 `501` → R2 `149` → R3 `186` (`186 / 279 / 149`) | R1·R2 `New best!` → R3 미노출 | `"149"` | `{"plays":3,"wins":0}` | `… finish, next_show, finish, next_show, finish` | 0 / 0 *(차단 10건)* | 0 / 0 · `0ms` | **200ms CSS 전환 왜곡 실증**(`t=11ms #fb2c36 → 47ms #eb563a → 75ms #b19744 → 115ms #5ebb4d → 165ms #00c750 → 240ms #00c950`), **`onClick` 릴리즈 지연 실증**(180ms `mousedown` 유지 동안 `ready` 유지), 데스크톱 패드 늘어남 `0px`(`300×300`) |
| `nat-1440-g5-desktop-keyboard-focusguard-cleanup` | `1440×900` 키보드 | 611 | `Space` 시작/반응 `75` (`75 / 75 / 75`) | `New best!` | `"75"` | `{"plays":1,"wins":0}` | `… finish, next_show, dwell×2, pageview` | 0 / 0 *(차단 12건)* | 0 / 0 · `0ms` | **전역 `keydown` 포커스 가드 부재 실증**: `Mute` 포커스+`Enter` 시 음소거 미동작·패드 `waiting` 하이재킹, `Restart` 포커스+`Space` 시 리셋 대신 `Too soon!` 오발동, **`e.repeat` 미차단**(`Space` 반복으로 즉시 `Too soon!`); SPA 언마운트 시 `clearTimeout`(`activeTimeouts: 0`) 및 `AudioContext.close()`(`1/1`) 정리는 정상 |

- **결정적 장면 캡처 12장** (`-det`, 각 장면 독립 브라우저 컨텍스트, 고정 `mulberry32(20261222)` · 결정적 반응 `ms` 주입, `scrollY = 0`):

| 파일 접미사 | 폭 (PNG 해상도) | 스탯 (`Last / Avg / Best`) | 패드 · 래퍼 · 보드 카드 | 장면 설명 |
|---|---|---|---|---|
| `360-1first` | `360×740` (`720×1480`) | `0 / 0 / 0` | `328×246` · `328×246` · `360×418` | 소형 모바일 첫 화면 (`idle`: `Ready?` / `Click to start`, 첫 진입부터 헤더 2줄 `76px` `Best 0` 고아, 패드 `#2e2342`가 보드와 `1.00:1` 경계 소실) |
| `360-2newbest-det` | `360×740` (`720×1480`) | `182 / 205 / 182` | `328×246` · **`328×326`** · **`360×498`** | 소형 모바일 `New best!` 모달 (래퍼 **`+80px`** 늘어남, 콘페티 테두리 이탈, 모달 뒤 `182 ms` 고스트 투과, 하단 `PLAY NEXT` 폴드 잘림, stale `"Click the pad…"` 힌트) |
| `390-1first` | `390×844` (`780×1688`) | `0 / 0 / 0` | `358×268.5` · `358×268.5` · `390×408.5` | 모바일 터치 첫 화면 (`idle`: 1줄 헤더 `44px`, 크림 정원 셸 속 남보라 네온 박스 `14.06:1`, 패드 `1.00:1` 경계 소실, 모바일에 `"Click / press Space"` 표기) |
| `390-2waiting-det` | `390×844` (`780×1688`) | `0 / 0 / 0` | `358×268.5` · `358×268.5` · `390×388.5` | 모바일 대기/빨강 (`waiting`: `#fb2c36` 평면 박스, `"Don’t click yet"` **`2.85:1` FAIL**, 비색각 도형 0, 하단 힌트 2→1줄 `-20px` 수축) |
| `390-3ready-det` | `390×844` (`780×1688`) | `0 / 0 / 0` | `358×268.5` · `358×268.5` · `390×388.5` | 모바일 신호/초록 (`ready`: `#00c950` 평면 박스, `"Click!"` `7.89:1`, 도형/심볼 0, 하단 힌트 1줄 `20px`) |
| `390-4early-det` | `390×844` (`780×1688`) | `0 / 0 / 0` | `358×268.5` · `358×268.5` · `390×408.5` | 모바일 조기 클릭 오류 (`early`: `#e7000b`가 `waiting` `#fb2c36`과 거의 동색, `"Click to retry"` **`4.01:1` FAIL**, 하단 힌트 다시 2줄 `+20px` 복귀) |
| `390-5result-det` | `390×844` (`780×1688`) | `246 / 224 / 198` | `358×268.5` · `358×268.5` · `390×440.5` | 모바일 일반 라운드 결과 (`246 ms`, 3자리 숫자 진입으로 **헤더 1→2줄 `44→76px` `+32px` CLS**, 패드 `y 278.5→310.5`, 단위 `ms` 누락) |
| `390-6newbest-det` | `390×844` (`780×1688`) | `182 / 205 / 182` | `358×268.5` · **`358×326`** · **`390×498`** | 모바일 `New best!` 모달 정상 모션 (헤더 `+32px` + 래퍼 **`+57.5px`** 합계 `+89.5px`, 콘페티 테두리 이탈, `Play again` `36px`, 모달 뒤 `182 ms` 투과, stale 힌트) |
| `390-7reduced-det` | `390×844` (`780×1688`) | `182 / 205 / 182` | `358×268.5` · **`358×326`** · **`390×498`** | 모바일 `prefers-reduced-motion: reduce` `New best!` 모달 (콘페티·`.anim-pop`·`.anim-board-in`·`transition` 억제 정상, 단 레이아웃 늘어남·투과·`36px` CTA 동일) |
| `1440-1first` | `1440×900` (`1440×900`) | `0 / 0 / 0` | `400×300` · `400×300` · `768×440` | 데스크톱 첫 화면 (크림 정원 셸 속 남보라 네온 박스 `14.06:1`, 좌우 여백 공백 과다, `idle` 패드 `1.00:1` 경계 소실) |
| `1440-2ready-det` | `1440×900` (`1440×900`) | `0 / 0 / 0` | `400×300` · `400×300` · `768×420` | 데스크톱 신호/초록 (`ready`: `#00c950` 평면 박스, 하단 힌트 2→1줄 `-20px` 수축으로 보드 `440→420px`) |
| `1440-3newbest-det` | `1440×900` (`1440×900`) | `182 / 205 / 182` | `400×300` · `400×300` · `768×440` | 데스크톱 `New best!` 모달 (래퍼 늘어남 `0px`, 그러나 콘페티 상·하단 테두리 이탈, 모달 뒤 `182 ms` 고스트 투과, `Play again` `36px`, stale 힌트) |

- **핵심 코드 결함 원인 (`src/components/games/GameReaction.tsx`)**:
  1. **밀리초 반응 테스트 패드에 `200ms` CSS 색상 전환 + 릴리즈(`onClick`) 측정으로 핵심 측정 왜곡 (`GameReaction.tsx:82-84, 149, 209, 218`)**: `greenAtRef.current = performance.now()`(`:82`)가 초록 전환 즉시 시작되는 반면 `:149` `const transition = reduced ? '' : 'transition-colors duration-200'`이 패드에 적용되어, 실측(`nat-1440-g4`) 결과 `t=11ms` 빨강(`#fb2c36`) → `47ms` 주황(`#eb563a`) → `75ms` 탁한 황토(`#b19744`) → `115ms` 올리브(`#5ebb4d`) → `240ms` 완전 초록(`#00c950`)으로 **100ms 이상 빨강/갈색 상태**에서 타이머가 흐른다. 게다가 `prefers-reduced-motion: reduce`는 `transition = ''`이라 오히려 정상 모션보다 200ms 유리한 모순이 발생하며, `:209` `onClick`은 누름(`pointerdown`)이 아니라 뗌(`mouseup`) 시점에 반응해(`stillReadyDuring180msMouseDownHold: true`) 추가 입력 지연을 유발한다.
  2. **전역 `keydown` 포커스 가드 부재 + `e.repeat` 미차단으로 키보드 접근성 파괴 (`GameReaction.tsx:125-135`, `isTypingTarget.ts:1-3`)**: `window.addEventListener('keydown', onKey)`가 `isTypingTarget(e.target)`(`input/textarea/select/[contenteditable]`만 검사)만 확인하고 `button`/`a[href]`/`[role="button"]`을 제외하지 않은 채 `Space`/`Enter`에 `e.preventDefault(); activate()`를 실행한다. 그 결과 `nat-1440-g5`에서 `Mute` 버튼 포커스+`Enter` 시 음소거가 토글되지 않고 패드가 `waiting`으로 하이재킹되고(`muteToggled: false, padHijackedToWaiting: true`), `Restart` 버튼 포커스+`Space` 시 리셋 대신 `Too soon!`이 발동하며(`hijackedToEarlyInsteadOfRestart: true`), `e.repeat` 미체크로 `Space`를 누르고 있으면 즉시 `Too soon!`이 유발된다(`triggeredTooSoonOnRepeat: true`).
  3. **빨강→초록 색각 단독 의존 + `waiting`/`early` 동색 + WCAG 텍스트 2건·비텍스트 6종 실패 (`GameReaction.tsx:21-27, 151-190, 218`)**: `waiting`(`bg-red-500` `#fb2c36`)→`ready`(`bg-green-500` `#00c950`) 전환에 아이콘·도형·테두리 패턴 등 비색각 단서가 전혀 없고 `early`(`bg-red-600` `#e7000b`)가 `waiting`과 거의 같은 빨강이다. `waiting` 부제 `opacity-80`(`:157`)은 **`2.85:1` FAIL**, `early` 부제 `opacity-90`(`:179`)은 **`4.01:1` FAIL**이며, `idle`/`result` 패드(`bg-surface` `#2e2342`, `:22, 25`)는 테두리 없이 남보라 보드(`#2e2342`)와 **`1.00:1`**로 경계가 완전히 사라진다.
  4. **플레이 중 헤더 `+32px` CLS · 하단 힌트 `±20px` CLS · `New best!` `+57.5/+80px` 늘어남 · 콘페티 이탈 · 고스트 투과 (`GameReaction.tsx:142-147, 193-206, 223-228` + `GameOverlay.tsx:92-116, 141-157`)**: `compactHeader` 미사용으로 `360`은 초기부터 2줄(`76px`), `390`은 `0/0/0` 1줄(`44px`)에서 3자리 ms 진입 순간 2줄(`76px`, **`+32px` CLS**)로 밀리고, 하단 힌트도 상태별 1↔2줄(`20↔40px`)을 오가며 보드 높이가 흔들린다. 첫 시도부터 `New best!` 모달(`:96, 223`)이 떠 5회 블록 워밍업 흐름을 끊고, `keepSeat`·`compact`·`overflow-hidden`·`tone="cozy"` 부재로 `360` `+80px`·`390` `+57.5px` 래퍼 늘어남·콘페티 테두리 이탈·반투명 배경 뒤 `182 ms` 고스트 투과·`Play again` `36px`(`<44px`)·하단 stale `"Click the pad…"` 힌트가 동시 발생한다.
  5. **UX #8 1탭 무확인 초기화 · `visibilitychange` 백그라운드 발동 · `reduced-motion` 피드백 0 · `ms` 단위 및 라운드 진행 구조 부재 (`GameReaction.tsx:55-59, 73-86, 138-140, 194-200`, `gardenRollout.ts:55, 195-222`)**: 진행 중 형광 `Restart` 1탭이 확인 없이 `Last/Avg/attempts` 및 `waiting`을 즉시 지우며(UX #8), `visibilitychange` 리스너가 없어 탭 전환 중에도 초록 신호가 백그라운드에서 발동한다(`visibilityChangeTimerFiredWhileHidden: true`). 또한 `reduced-motion`에서 `transition = ''`이 되면 패드 버튼에 눌림/전환 피드백 클래스가 전무해지고(`padMatchesNoFeedbackRegex: true`), 스탯은 미시도 `0` 및 `ms` 단위 누락, 5회 블록 진행 표시·등급/비교 피드백이 전혀 없으며, `GARDEN_PAPER_BOARD` 미편입으로 크림 정원 셸과 남보라 네온 박스가 `14.06:1`로 충돌한다.

- **레이아웃·터치·대비·UX 실측 (`cc26f27`)**:
  - **가로 넘침·가시 말줄임**: `360`·`390`·`1440` 전 상태 `overflowX = 0`, `truncatedVisible = []`, 첫 화면 원스크린 클리핑 `0px` *(단 `360-2newbest-det`에서 보드 하단 `704.5px`까지 확장되어 하단 `PLAY NEXT` 카드 제목이 폴드 하단에서 잘림)*.
  - **주요 좌표 (`scrollY = 0`)**:
    - `[data-garden-board]`: `360` `206.5..624.5` (`360×418`) → `206.5..704.5` (`360×498`, **`+80px`**) · `390` `206.5..615.0` (`390×408.5`, `waiting`/`ready` `390×388.5` `-20px`) → `result` `206.5..647.0` (`390×440.5`, **`+32px`**) → `newbest` `206.5..704.5` (`390×498`, **`+89.5px`**) · `1440` `201.4..641.4` (`768×440`, `ready` `768×420` `-20px`).
    - 헤더 (`headerOuter`): `360` 전 상태 `statRows=2`, `h=76px` (`Best` 2행 고아) · `390` `0/0/0` `statRows=1`, `h=44px` → 3자리 ms(`result`/`newbest`) `statRows=2`, **`h=76px` (`+32px` CLS)** · `1440` 전 상태 `statRows=1`, `h=44px`. `Restart` 전 해상도 `73.4×44`, `Mute` `44×44`.
    - 패드 / 래퍼 (`pad` / `padWrap`): `360` `328×246` → `newbest` 래퍼 **`328×326` (`+80px`)** · `390` `358×268.5` (`y 278.5→310.5`) → `newbest` 래퍼 **`358×326` (`+57.5px`)** · `1440` `400×300` (래퍼 `300px`, `+0px`).
    - 하단 힌트: `idle`/`early`/`result`/`newbest` `h=40px` (2줄) ↔ `waiting`/`ready` `h=20px` (1줄, `±20px` CLS).
    - 오버레이 패널 (`New best!`): `360` `328×302` · `390` `358×302` · `1440` `376.2×282`.
  - **터치 타깃 `< 44px` 및 `scripts/ux-audit.mjs` (`390×844` 터치)**:
    - **`scripts/ux-audit.mjs` (`/reaction-time`)**: `small: []`, `zoomInputs: []`, `meta: "width=device-width, initial-scale=1"`, `overflowX: 0`, `noSelectCallout: 0`, `touchNone: []`, `noFeedback: []` *(단 `reaction-pad`는 `transition-colors`로 정규식을 우회할 뿐 `active:`/`btn-press` 피드백 부재, `reduced-motion`에서는 `padMatchesNoFeedbackRegex: true`)*.
    - **오버레이 내부 `<44px` 1건 (전 해상도 동일)**: `New best!` 오버레이 `Play again` (`100.8×36`, `GameReaction.tsx:225` `py-2`).
  - **대비 실측 (WCAG 2.1, `390×844`, `[data-garden-board]` `#2e2342` 기준) — 텍스트 2건 + 비텍스트 6종 실패**:
    - 판 vs 바깥 크림 종이 `#fffaf0`: **`14.06:1`** (정원 세계관과 네온 다크 박스 정면 충돌).
    - **텍스트 실패 (2건, `< 4.5:1`)**: ① `waiting` 부제 `"Don’t click yet"` (`#fed5d7` / `#fb2c36`, `opacity: 0.8`, `14px`) = **`2.85:1` FAIL** *(제목 `"Wait for green…"` `24px` bold `3.81:1` 대형 3.0만 간신히 통과)*, ② `early` 부제 `"Click to retry"` (`#fde6e7` / `#e7000b`, `opacity: 0.9`, `14px`) = **`4.01:1` FAIL** *(나머지 텍스트 `Ready?` `13.31`, `Click!` `7.89`, `Too soon!` `4.77`, `246 ms` `13.31`, `stat-label`/`hint` `8.39`, `stat-value` `10.71`, `Restart`/`Play again` `12.80`, `New best!` `8.72`, `Next:` `10.06:1` 통과)*.
    - **비텍스트 실패 (6종, `< 3.0:1`)**: `reaction-pad` (`idle`/`result`, `#2e2342`) vs `garden-board` (`#2e2342`) **`1.00:1`**, `stat-pill-bg` vs `garden-board` **`1.00:1`**, `stat-pill-border` (`#514566`) **`1.67:1`**, `mute-btn-border` (`#514566`) **`1.67:1`**, `overlay-panel-bg` (`#2a214f`) **`1.00:1`**, `overlay-panel-border` (`#546c5f`) **`2.57:1`** *(통과: `waiting` 패드 `3.84:1`, `ready` 패드 `6.60:1`, `early` 패드 `3.07:1`)*.
  - **`prefers-reduced-motion: reduce` 실측**: `padTransitionDuration: "0s"`, `boardInAnimationName: "none"`, `reactionMsHasAnimPop: false`, `statPulseAnimationNames: ["none"]`, `stuckAnimFloatCount: 0`, 콘페티 미렌더(모션 억제는 동작). 단 `padMatchesNoFeedbackRegex: true`(눌림 피드백 클래스 0) 및 정상 모션 대비 200ms 측정 불공정 잔존.

- **500시드 엔진·지연 분포·불변식 프로브 (`src/lib/games/reaction/engine.ts`, `500 seeds × 20 rounds = 10,000 samples`)**:
  - **지연 분포 (`randomDelay`, `[1000, 3000)`)**: `minDelayMs = 1000`, `maxDelayMs = 2999`, `meanDelayMs = 1998.0`, 10구간 빈도 `[965, 1014, 988, 1068, 1002, 974, 981, 1019, 1028, 961]` (`chiSqDf9 = 9.896` < df=9 임계 `16.919` → 균등 분포 통과).
  - **불변식·상태 전이**: `invariantViolations = 0`, `noopViolations = 0` (`arm`/`react`/`tooSoon` 비대상 페이즈 no-op, `tooSoon` 이력 불변, `react` 반올림·음수 0 클램핑, `average(attempts, 5)` 최근 5회 이동 평균, `best` 최소값 정상).

- **코드 핵심 줄 번호 (`nl -ba`, `ab28a1c6` 기준) 및 카피 대조**:
  - 저장·병합·리더보드: `GameRenderer.tsx:110, 174-175` (`storageKey="best:reaction-time"`), `GameReaction.tsx:61-67` (`:63` `localStorage.getItem`), `:96-101` (`:99` `localStorage.setItem`), `mergeRules.ts:45` (`'reaction-time': 'minPositive'`), `leaderboard.ts` 미등재(`hasLeaderboard === false`, 낮은 ms가 좋은 종목이라 주간 고득점 리더보드 제외).
  - 계측: `GameReaction.tsx:18, 105` (`recordFinish(storageKey.replace(/^best:/, ''))`), `gameMeta.ts:77` (`endless: true`), `gameStats.ts:90-94`.
  - 규칙·UI·결함 지점: `engine.ts:14-27` (`Phase`, `MIN_DELAY=1000`, `MAX_DELAY=3000`), `:29-82` (`newReactionGame`/`randomDelay`/`start`/`arm`/`react`/`tooSoon`/`reset`/`average`/`best`), `GameReaction.tsx:21-27` (`PAD_CLASS`), `:55-59` (`restart` UX #8 무확인 초기화), `:73-86` (`beginWait`, `:82` `greenAtRef` 즉시 기록·`:84` `play('flip')`), `:89-106` (`doReact`, `:96` 첫 시도부터 `newBest=true`·`:103` 동일 `play('flip')`), `:109-123` (`activate`), `:125-135` (전역 `keydown` 포커스 가드·`e.repeat` 누락), `:137-140` (`last`/`avg` `0` 초기화), `:142-147` (`hint`, 1↔2줄 CLS 및 모달 위 stale `"Click the pad…"`), `:149` (`transition-colors duration-200`), `:151-190` (`renderPad`, `:157` `opacity-80` `2.85:1`·`:179` `opacity-90` `4.01:1`), `:193-205` (`GameShell`, `compactHeader` 미사용·`ms` 단위 누락), `:206-221` (`.anim-board-in relative` `overflow-hidden` 누락·`:209` `onClick` 릴리즈 지연·`:218` 패드 `bg-surface` `1.00:1`), `:223-228` (`GameOverlay` 기본 `tone="neon"`, `keepSeat`/`compact`/`quietNext` 미설정, `:225` `Play again` `py-2` `36px`), `isTypingTarget.ts:1-3`, `GameOverlay.tsx:92-116`, `gardenRollout.ts:55, 195-222` (`GARDEN_PAPER_BOARD` 미포함), `loadingBox.ts:35`.
  - **카피 ↔ 코드 대조 (규칙 모순 0건, 단 UI 라벨·철자 미세 불일치)**: `registry.ts:493-518` (`:501` `"Click Start"`이나 실제 헤더 버튼은 `"Restart"`·패드는 `"Click to start"`, `:507` UK `colour`), `gameIntros.ts:39-40` (1~3초 랜덤 대기·`Too soon` 미기록·최근 5회 평균·최고 1건 저장 일치, UK `practise` 및 5회 블록 연습 제안과 달리 UI에 5회 블록 표시 부재), `objectives.ts:14`, `collections.ts:158` (`quick-games`).
- **자동 게이트 현황 (`cc26f27` / `ab28a1c6`)**:
  - `vitest`: `reaction/engine.test.ts` (19), `GameReaction.test.tsx` (3), `gameStats.consistency.test.ts` (110), `strategyClaims.test.ts` (32), `trademarkNames.test.ts` (6), `gardenRollout.test.ts` (5) → **175/175 통과**.
  - `node scripts/checks/consistency.mjs`: `게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`.
  - `e2e/smoke.spec.ts:589-592` (`reaction-time`: 패드 표시만 검증), `e2e/garden-frame.spec.ts` `[b] reaction-time` (`GARDEN_BATCHES.b` 자동 포함 — 초기 화면 글자 대비만 검사하므로 `waiting`/`early` 부제 `2.85:1`/`4.01:1`, 비텍스트 6종 실패, 200ms 전환 왜곡, 키보드 포커스 하이재킹, 3자리 CLS·오버레이 늘어남은 미검출).

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`rt-blind-1-1222`, `rt-blind-2-1222`, `rt-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들 `rt-blind-1222`, PNG 보조 청크 0건·mtime `2026-12-22T00:00:00.000Z` 통일)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫 10초 | 조작감 | 손맛 | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `rt-blind-1-1222` | **2.9** | NO-GO | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 7 |
| `rt-blind-2-1222` | **2.9** | REJECT | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 7 |
| `rt-blind-3-1222` | **2.8** | REJECT | 1 | 1 | 0 | 1 | 0 | 1 | 1 | 1 | 6 |
| **집계** | **평균 2.87** · **편차 0.1 ≤ 2.0 (3/3 전원 NO-GO · 판독 확정)** | **NO-GO** | **만장일치 1** | **만장일치 1** | **중앙값 1** | **만장일치 1** | **만장일치 0** | **만장일치 1** | **만장일치 1** | **만장일치 1** | **중앙값 7** |

- **3인 만장일치 핵심 결함 6건**:
  1. **[치명] 390px 1자리→3자리 전환 시 HUD 1→2줄 CLS (`+32px`) + 360px 첫 화면부터 2줄 붕괴·`PLAY NEXT` 잘림 + 하단 캡션 1↔2줄 CLS**: `03~06.png` 1줄(`44px`)이 `07~09.png` 3자리 ms에서 2줄(`76px`)로 무너지고, `01/02.png`는 처음부터 2줄 붕괴 + `New best!` 시 보드 확대로 하단 `PLAY NEXT`가 잘리며, 하단 힌트도 1↔2줄을 오가며 판이 출렁임(`GameReaction.tsx:142-147, 193-205, 223-228`).
  2. **[치명] `New best!` 모달 뒤 `182 ms` 고스트 투과 + 콘페티 테두리 이탈 + 신기록 모달 흐름 단절·이탈 유도**: 반투명 모달 뒤로 패드의 `182 ms`가 겹쳐 비치고(`02`/`08`/`09`/`12.png`), 콘페티가 보드 테두리 밖으로 이탈하며, 첫/신기록마다 전체 모달과 `Next:` 링크가 흐름을 끊어 재시도 대신 이탈을 유도함(`GameReaction.tsx:96, 206, 223-228`).
  3. **[치명] `Wait` vs `Too soon!` 유사 빨강·비색각 도형/아이콘 전무 + 원색 평면 박스**: `#fb2c36`과 `#e7000b`가 거의 동색이고 빨강→초록 전환에 도형/심볼/패턴 보조가 전무하며, `idle`/`result` 패드는 보드와 `1.00:1`로 경계가 사라짐(`GameReaction.tsx:21-27, 151-190`).
  4. **[치명] 전 모바일 `Click`/`press Space` 방치 + 초기값 `0` 및 `ms` 단위 누락**: 터치 기기 화면에 `"Click to start"` / `"Click!"` / `"press Space"`가 그대로 노출되고, 스탯이 미시도에도 `0`으로 보이며 `ms` 단위가 없음(`GameReaction.tsx:138-147, 156-187, 194-198`).
  5. **[치명] 난이도·5회 세트 진행·등급/비교 피드백 전무 + 크림 정원 포털 vs 남보라 네온 박스 괴리**: 라운드 수(`k/5`)·최근 기록 흐름·반응 등급 비교가 전혀 없고(`난이도 곡선` 3인 만장일치 `0/3`), 크림 동화 정원 포털 속에 남보라 다크 박스(`14.06:1`)·3D OS 스피커·데스크톱 50% 공백이 충돌함(`gardenRollout.ts:55, 195-222`).
  6. **[코드·실측 추가 확정 치명 결함]**: 패드 **`200ms` CSS 색상 전환**으로 초록 신호 후 `100ms+` 동안 빨강/갈색 상태가 지속되어 밀리초 측정 자체를 왜곡(`:82, 149, 218`), `onClick` 릴리즈 지연(`:209`), 전역 `keydown` 포커스 가드·`e.repeat` 누락으로 `Mute`/`Restart` 키보드 조작 하이재킹(`:125-135`), WCAG 텍스트 2건(`2.85:1`/`4.01:1`)·비텍스트 6종(`1.00~2.57:1`) 실패, `Play again` `36px` `<44px`, UX #8 1탭 `Restart` 초기화(`:55-59`), `visibilitychange` 백그라운드 발동.
- **정지 캡처 한계 메모 (3인 공통)**: WebAudio 신호/반응 음감, 실제 터치·클릭 응답 지연 및 1~3초 랜덤 대기 리듬은 정지 이미지 한계로 보류(실측에서 `200ms` CSS 전환 왜곡·`onClick` 릴리즈 지연·키보드 하이재킹·`nat-390-g1` `177ms` 긴 프레임 추가 확정).

---

## 4. 장부 8항목 기준 채점 — 총합 `7 / 24`

> ※ 장부 8항목 `[1, 1, 1, 1, 0, 1, 1, 1]` = 총합 **`7 / 24`**는 3인 블라인드 각 축 중앙값 `[1, 1, 1, 1, 0, 1, 1, 1]` 및 개별 합계 중앙값(`7 / 24`)과 **100% 일치**한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`cc26f27`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `611~649ms`·상단 GOAL 문구와 `Ready?` 중앙 패드로 규칙은 즉시 파악되나, `idle` 패드가 보드와 `1.00:1`로 경계가 보이지 않고, 스탯이 미시도 `0`(단위 `ms` 누락)이며, 360px 첫 화면부터 헤더 2줄(`76px`)·모바일 `"Click / press Space"` 노출로 첫인상이 거침 (블라인드 전원 `1`). |
| 2. 조작감 | **1** | 큰 단일 패드 터치/마우스·`Space`/`Enter` 기본 반응과 SPA 언마운트 정리는 동작. 치명 감점: **`200ms` CSS 색상 전환**(`:149, 218`, 초록 후 `75~115ms`까지 황토/올리브) + **`onClick` 릴리즈 지연**(`:209`)으로 반응속도 측정 정확도 자체를 훼손, **전역 `keydown` 포커스 가드·`e.repeat` 누락**(`:125-135`)으로 `Mute`/`Restart` 키보드 하이재킹 및 반복 오발동, **UX #8 실패**(진행 중 `Restart` 1탭 무확인 초기화), `visibilitychange` 백그라운드 발동, `Play again` `36px` `<44px` (블라인드 전원 `1`). |
| 3. 손맛 | **1** | `useGameSound` (`flip`/`win`/`error`) 및 `.anim-pop` 숫자 반응·`reduced-motion` 콘페티/애니 억제는 구현. 감점: `200ms` 페이드 때문에 신호 순간의 즉각적인 스냅감이 죽고, 초록 등장(`:84`)과 일반 결과(`:103`)가 동일 `'flip'` 효과음을 재사용하며, `02`/`08`/`12.png` 콘페티 테두리 이탈·`nat-390-g1` `177ms` 긴 프레임 1건·`reduced-motion`에서 패드 눌림 피드백 클래스 0 (블라인드 중앙값 `1`). |
| 4. 읽기 쉬움 | **1** | **WCAG 텍스트 2건 실패**(`waiting` 부제 `2.85:1`, `early` 부제 `4.01:1`) + **비텍스트 6종 실패**(`idle`/`result` 패드 `1.00:1`, `stat-pill-bg` `1.00:1`, `overlay-panel-bg` `1.00:1`, `border` `1.67~2.57:1`). 빨강→초록 단독 의존·`waiting`/`early` 동색·비색각 도형 0, `New best!` 모달 뒤 `182 ms` 고스트 투과, 스탯 `ms` 단위 및 미시도 `—` 누락, 모달 위 stale `"Click the pad…"` 힌트 (블라인드 전원 `1`). |
| 5. 난이도 곡선 | **0** | **3인 만장일치 `0/3`**: 500시드 엔진 프로브(10,000샘플 `chiSqDf9=9.896`, 불변식 0)와 1~3초 균등 대기·최근 5회 이동 평균은 엔진에 구현되어 있으나, UI상 5회 세트 진행(`k/5`)·시도별 기록 추이·목표 반응 등급(예: `150/200/250ms` 기준)이나 페이싱 변화가 전혀 드러나지 않음 (블라인드 전원 `0`). |
| 6. 다시 하고 싶음 | **1** | `best:reaction-time` 영구 저장(새로고침 복원)·`stats:reaction-time` 및 `'finish'` 비콘·`Last/Avg/Best` 추이는 정상. 감점: 첫 시도부터 매 신기록마다 전체 `New best!` 모달 + `Next:` 링크가 흐름을 끊어 5회 워밍업 연속 플레이를 방해하고, 등급/비교 피드백 및 최근 5회 이력 복기가 전무함 (블라인드 전원 `1`). |
| 7. 모바일 390 | **1** | `overflowX = 0`·`ux-audit` `small: []`·비-API 오류 0. 치명 감점: **390px 1→3자리 전환 시 헤더 1→2줄 `+32px` CLS**, 하단 힌트 1↔2줄 `±20px` CLS, **`New best!` 래퍼 `+57.5px`(`360` `+80px` 및 `PLAY NEXT` 폴드 잘림)** 늘어남, 전 모바일 `"Click / press Space"` 방치, `Play again` `36px` `<44px`, UX #8 오탭 위험 (블라인드 전원 `1`). |
| 8. 세계관 | **1** | 상단 R7b 크림 노을 정원 셸과 GOAL 배너는 유지되나, 내부가 `GARDEN_PAPER_BOARD` 미편입 남보라 네온 다크 박스(`14.06:1`) + 원색 평면 빨강/초록 박스 + OS 3D 스피커 + `GameOverlay tone="neon"` + 데스크톱 넓은 여백 공백으로 정원 세계관과 충돌 (블라인드 전원 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, 모두 엔진·저장 키·공용 셸 밖)

> **무침범·범위 경계 확인**: `src/lib/games/reaction/engine.ts`(`MIN_DELAY=1000`, `MAX_DELAY=3000`, `newReactionGame`/`randomDelay`/`start`/`arm`/`react`/`tooSoon`/`reset`/`average`/`best`), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, `src/components/game-shell/OverlayScoreSubmit.tsx`, 기존 저장 줄·키(`GameReaction.tsx:63, 99`, `best:reaction-time`), `recordFinish` 줄(`GameReaction.tsx:105`, `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/`에는 수정이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] `GARDEN_PAPER_BOARD` 크림 종이 정원 판·명확한 패드 프레임·색각 이중 부호화 5상태 심볼/팔레트·WCAG 전항 해소·`tone="cozy"` + `overflow-hidden`**
   - **코드 근거**: `gardenRollout.ts:55, 195-222` (`GARDEN_PAPER_BOARD` 미편입 → `14.06:1` 충돌), `GameReaction.tsx:21-27, 151-190, 218` (`waiting` 부제 `2.85:1` FAIL·`early` 부제 `4.01:1` FAIL·`idle`/`result` 패드 `1.00:1` 경계 소실·`waiting`/`early` 동색 빨강·비색각 도형 0), `:206, 223-228` (`overflow-hidden` 누락으로 콘페티 이탈·`tone="neon"` 반투명 모달 뒤 `182 ms` 고스트 투과).
   - **수정 내용**: ① `reaction-time`을 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 편입하고, 명확한 잉크/우드 테두리(비텍스트 `≥3.0:1`)를 가진 정원 시그널 패드(데스크톱 공백 균형 조정 포함) 구현, ② 5개 상태(`idle` 크림/도토리 시계 · `waiting` 딥 크림슨+모래시계/정지 아이콘 · `ready` 정원 에메랄드+번개/체크 아이콘+이중 링 · `early` 앰버-러스트+경고 삼각형으로 `waiting`과 색·형태 완전 분리 · `result` 따뜻한 크림 카드+스톱워치)에 색각 이중 부호화 SVG 심볼과 전 텍스트 **`≥4.5:1`** · 비텍스트 **`≥3.0:1`** 팔레트 적용, ③ 패드 래퍼 `overflow-hidden rounded-2xl` + `GameOverlay tone="cozy"`(불투명 크림 카드, 고스트 투과·콘페티 이탈 0) 적용.
   - **사전 가설 Ha**: `세계관` **+1** (`1 → 2`) · `읽기 쉬움` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`).

2. **[Hb] `200ms` CSS 전환 제거 + `onPointerDown` 즉시 측정 · 전역 `keydown` 포커스 가드 & `e.repeat` 차단 · `visibilitychange` 취소 · 1줄 컴팩트 HUD(`ms`/`—`) · CLS 0 · UX #8 2탭 `Restart` · CTA `≥44px`**
   - **코드 근거**: `GameReaction.tsx:82, 149, 209, 218` (`200ms` CSS 색상 전환 측정 왜곡 + `onClick` 릴리즈 지연), `:125-135` (전역 `keydown` 버튼/링크 포커스 하이재킹 + `e.repeat` 미차단), `:55-59` (진행 중 `Restart` 1탭 무확인 초기화 UX #8), `visibilitychange` 백그라운드 발동, `:138-147, 193-205, 223-228` (`360`/`390` 헤더 2줄 `+32px` CLS·하단 힌트 1↔2줄 `±20px` CLS·`New best!` 래퍼 `+57.5/+80px` 늘어남·`Play again` `36px` `<44px`·초기값 `0`/단위 `ms` 누락·모바일 `"Click/Space"` 방치).
   - **수정 내용**: ① `waiting ↔ ready` 색/상태 전환을 **즉시 0ms 스냅**으로 변경(`transition-colors duration-200` 제거)하고, 포인터 반응은 `onPointerDown` + 키보드/클릭 중복 가드(기존 `fireEvent.click` 테스트 계약 호환 유지)로 측정 지연 제거, ② 전역 `keydown`에 `e.repeat` 가드와 인터랙티브 요소(`button`, `a[href]`, `summary`, `[role="button"]`, `reaction-pad` 제외 규칙 명시) 포커스 가드를 추가해 `Mute`/`Restart`/`Next` 키보드 조작 정상화, ③ `visibilitychange`에서 `document.hidden` 시 `waiting` 타이머를 안전하게 취소해 백그라운드 오측정 차단, ④ `GameShell compactHeader` + `newGameVariant="ghost"` + 포맷 값(`182 ms` / 미시도 `—`) + 고정 높이 1줄 힌트(모바일 `Tap` / 데스크톱 `Click or Space` 문구 정합) + `GameOverlay compact keepSeat quietNext` & `Play again` `min-h-11` (`≥44px`)로 전 해상도 헤더/힌트/모달 **CLS `0px`** 달성, ⑤ 기록 누적/진행 중 `Restart` 2탭 확인으로 UX #8 해소.
   - **사전 가설 Hb**: `조작감` **+1** (`1 → 2`) · `모바일 390` **+2** (`1 → 3`).

3. **[Hc] 5회 블록 진행 트랙(`1/5~5/5`)·최근 5회 이력 칩·반응 등급 비교 피드백·신기록 흐름 단절 해소·음향/촉각 손맛 및 `reduced-motion` 피드백 완비**
   - **코드 근거**: `engine.ts:71` (`average(attempts, 5)` 최근 5회 평균) 및 `gameIntros.ts:40` (5회 블록 연습 제안) 대비 UI 진행 구조·등급 비교 부재(`난이도 곡선` 3인 만장일치 `0/3`), `GameReaction.tsx:84, 96-104, 142-147, 223-228` (첫 시도부터 매 신기록마다 전체 모달이 흐름을 끊고 `Next:`로 이탈 유도, 초록 신호/결과 동일 `'flip'` 음향, `reduced-motion` 패드 눌림 피드백 0, 모달 위 stale `"Click the pad…"` 힌트).
   - **수정 내용**: ① 패드 상/하단 고정 영역에 **5회 블록 진행 핍(`1/5..5/5`) + 최근 5회 기록 칩**(`218 · 251 · 184 ms` 등, 기존 `state.attempts`만 사용·엔진/저장 불변)과 즉각적인 **반응 등급 배지**(`<180ms Lightning` / `<230ms Fast` / `<280ms Steady` / `Warming up` + 직전 대비 `−24 ms faster`)를 표시해 5회 평균 낮추기 동기와 페이싱 체감 부여, ② `New best!` 오버레이는 `GameReaction.test.tsx:38` 계약(`data-testid="new-best"`)을 100% 보존하되 `compact keepSeat quietNext`로 시각적 이탈 압박과 레이아웃 왜곡을 없애고 패드·오버레이 `Play again` 1탭으로 즉시 다음 시도에 진입하도록 흐름 정리(하단 힌트도 `idle`/`waiting`/`ready`/`early`/`result`/`newBest` 전 상태 동기화), ③ 초록 신호·정상 반응·신기록·조기 오류 사운드 구분 및 `active:scale-[0.99]`(모션 줄이기 시 테두리/명도 반응 유지)로 `reduced-motion`에서도 `noFeedback` 0 확보.
   - **사전 가설 Hc**: `손맛` **+1** (`1 → 2`) · `난이도 곡선` **+1** (`0 → 1`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+9** (장부 **`7 → 16 / 24`** 목표 `[2, 2, 2, 2, 1, 2, 3, 2]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`2.87 / 10`)** 둘 다 초과하며 목표 개선폭(**`Δ ≥ +2.5`**)을 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `reaction-time` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (엔진·공용 셸·저장 키·문서·e2e diff 0)**:
   - `src/lib/games/reaction/engine.ts`(`MIN_DELAY=1000`, `MAX_DELAY=3000`, `newReactionGame`/`randomDelay`/`start`/`arm`/`react`/`tooSoon`/`reset`/`average`/`best`), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, `src/components/game-shell/OverlayScoreSubmit.tsx`, 기존 저장 줄·키(`GameReaction.tsx:63, 99`, `best:reaction-time`), `recordFinish` 줄(`GameReaction.tsx:105` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 변경 **0**, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트 테스트 보강 선행 (`src/components/games/GameReaction.test.tsx`)**:
   - 기존 3개 테스트(`New best` 기록·느린 2회차 보존·`Too soon!` 미기록)와의 계약을 100% 통과 유지한 뒤, 2방향 오답 검사(main 호환 초록 + 새 단언 main 빨강: 패드 `transition-colors duration-200` 제거/즉시 전환, `Mute`/`Restart` 포커스 시 전역 `Enter`/`Space` 비하이재킹, `e.repeat: true` 무시, `visibilitychange` `hidden` 시 `waiting` 타이머 취소, UX #8 진행 중 `Restart` 2탭 확인, `ms` 단위 및 5회 블록/등급 표시)를 선행 작성.
3. **편집 본문 ↔ 엔진 모순 0 + R4 재판정 요청 1줄**:
   - `pnpm build && node scripts/checks/consistency.mjs` 모순 0건, `strategyClaims.test.ts`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts` 통과 확인, UI·문구가 바뀐 `/reaction-time` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·원스크린·모바일·측정·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[b] reaction-time` 및 `e2e/smoke.spec.ts` 통과 + 전 상태(`idle`/`waiting`/`ready`/`early`/`result`/`newbest`) 텍스트 대비 ≥4.5:1(`waiting`/`early` 부제 포함) & 비텍스트 대비 ≥3.0:1(패드 프레임·스탯·모달 포함) + `node scripts/ux-audit.mjs` `/reaction-time` `small: []`·`noFeedback: []`(`reduced-motion` 포함) + 오버레이 `Play again` `≥44px` + `360×740`·`390×844`·`1440×900` 전 해상도 1줄 헤더(1→3자리 `+32px` CLS `0px`)·하단 힌트 고정 높이(CLS `0px`)·`New best!` 패드 래퍼 늘어남 `0px`·콘페티 이탈 0·고스트 투과 0 + `waiting→ready` 0ms 스냅 및 `pointerdown` 즉시 반응 실측 + 머지 후 사후 3인 역순 이중 블라인드 `Δ ≥ +2.5` · 장부 `7/24 → ≥16/24` 목표 검증.
