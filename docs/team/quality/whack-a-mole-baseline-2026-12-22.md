# Whack-a-Mole (`whack-a-mole`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`b9ff98d31984c9303722daf68b534be6600d00ef`** (`b9ff98d`, 측정 시점 `origin/main` head; 문서 브랜치는 최신 `origin/main` `5344988b` 위에 rebase, `GameWhackAMole.tsx`·`whackamole/engine.ts` diff 0)
> 캡처 경로: `docs/team/quality/captures/whack-a-mole/whack-a-mole-b9ff98d-before-{360,390,1440}-*.png` (12장) · 계측 로그 `whack-a-mole-b9ff98d-before-log.json` (전부 `?ref=qa`, `/api/**`·`/s/**` 차단)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-21.md` ~ `2026-12-23.md`)**: `whack-a-mole`은 `12-21` **97위(`0명/0건`)**, `12-22` **97위(`0명/0건`)**, `12-23` **90위(`0명/0건`)**를 기록했으며, 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 3일 지표(`2026-12-21` ~ `2026-12-23`) 모두 상위 10 표 미등재(14일 누적 `0명/0건`).
- **기준값 판정**: `view 0`, `n = 0 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측 확인 (정상)**: `src/components/games/GameWhackAMole.tsx:23, 155-171`에서 라운드 종료(`state.over`) 시 `recordFinish(storageKey.replace(/^best:/, ''))`(`:168`)를 호출해 `stats:whack-a-mole` (`plays`, `wins: 0`) 및 `/api/hit` 중립 `'finish'` 비콘을 정상 송신한다(`src/lib/games/gameMeta.ts:81` `endless: true`, `src/lib/gameStats.ts:90-94` 규약 적합). 자연 플레이 5판 전 판에서 `'finish'` 비콘 및 `stats:whack-a-mole` 저장이 실측 확인됨.

---

## 2. 실측 환경 및 Playwright 5판 플레이·엔진/조작 프로브 요약 (`b9ff98d`, 프로덕션 `out/`)

- **자연 플레이 5판** (`Math.random`·정상 모션 그대로, `/whack-a-mole?ref=qa`, `/api/**`·`/s/**` 차단):

| 판 ID | 뷰포트·입력 | 첫 준비(ms) | 점수 · 미스(정확도) | 결과 모달 | `best:whack-a-mole` 저장 | `stats:whack-a-mole` | `/api/hit` 이벤트 | 비-API 콘솔/페이지 오류 | 긴 프레임(>50ms) 로드/플레이 · maxPlayMs | 특수 검증 |
|---|---|---:|---|---|---|---|---|---|---|
| `nat-390-g1-touch-full-newbest` | `390×844` 터치 | 621 | `42` · `2` (`95%`) | `New best!` | `"42"` | `{"plays":1,"wins":0}` | `pageview, view, next_show, finish` | 0 / 0 *(차단 7건 제외)* | 0 (`0ms`) / 1 · **`201ms`** | `OverlayScoreSubmit` 0ms 미노출 → 600ms 후 팝인하며 보드 **`378→462px` (`+84px` 지연 점프)**, 하단 stale `"Round over — press Start to play again."`, `Play again` 리셋 정상(`score=0, time=30, misses=0`) |
| `nat-390-g2-touch-newbest-then-timesup` | `390×844` 터치 | 729 | R1 `6`/`24` → R2 `2`/`28` (`7%`) | `New best!` → `Time's up!` | `"6"` (보존) | `{"plays":2,"wins":0}` | `… next_show, finish, next_show, finish` | 0 / 0 *(차단 9건)* | 1 (`63ms`) / 0 · `0ms` | 기존 최고점 `6` 보존·`plays=2` 누적·`'finish'` 비콘 2회 정상 송신 |
| `nat-390-g3-touch-ux8-deadzone-pause-mute` | `390×844` 터치 | 619 | 도중 리셋 후 `2` · `27` | `New best!` | `"2"` | `{"plays":1,"wins":0}` | `pageview, view, next_show, finish` | 0 / 0 *(차단 7건)* | 0 (`0ms`) / 0 · `0ms` | **PlayZone 상·하단 12% 데드존 실증**(1·3행 구멍 상/하단 각 `39.1px` = 구멍 높이 `100.7px`의 **`38.8%`** 탭 무반응), **UX #8 실패**(진행 중 `Restart` 1탭이 확인 없이 `Score 3, Time 27 → 0/30` 즉시 초기화), Mute `"1"↔"0"`·`visibilitychange` 일시정지/재개 정상 |
| `nat-1440-g4-desktop-mouse-newbest-reload` | `1440×900` 마우스 | 636 | `43` · `1` (`98%`) | `New best!` → 새로고침 | `"43"` | `{"plays":1,"wins":0}` | `… next_seen, next_show, finish, dwell×2, pageview, view, next_seen` | 0 / 0 *(차단 16건)* | 0 (`0ms`) / 0 · `0ms` | `OverlayScoreSubmit` 0ms 미노출 → 750ms 후 노출, 데스크톱 보드 늘어남 `0px`(`420×420`), 새로고침 후 `Best 43` 복원 정상(`Score 0, Time 30, Misses 0`) |
| `nat-1440-g5-desktop-keyboard-audio-timer` | `1440×900` 키보드+마우스 | 675 | `1` · `28` | `New best!` | `"1"` | `{"plays":1,"wins":0}` | `… next_seen, next_show, finish, dwell×2, pageview` | 0 / 0 *(차단 13건)* | 0 (`0ms`) / 1 · `54ms` | **키보드 전면 불가 실증**: 전역 `Space`/`Enter` 시작 실패, 전역 `1~9`/Numpad/방향키 미구현, **포커스된 구멍 `<button>`에서 `Enter`/`Space` 100% 무반응**(`onClick` 누락); SPA 언마운트 시 `AudioContext.close()` (`1/1`) 및 `setInterval` (`1/1`) 정리는 정상 |

- **결정적 장면 캡처 12장** (`-det`, 각 장면 독립 브라우저 컨텍스트, 고정 `Date=2026-12-22T12:00:00Z` · `mulberry32(20261222)`, 정상 모션, `scrollY = 0`):

| 파일 접미사 | 폭 (PNG 해상도) | 점수 · 시간 · 미스 · 최고 | 활성 구멍 · 보드 카드 | 장면 설명 |
|---|---|---|---|---|
| `360-1first` | `360×740` (`720×1480`) | `0 · 30 · 0 · 0` | 없음 · `328×348` | 소형 모바일 최초 진입 첫 화면 (4스탯 2줄 76px 헤더, 단색 회색 원 9개, 시작 오버레이 부재) |
| `360-2play-det` | `360×740` (`720×1480`) | `6 · 18 · 1 · 0` | `[1, 2]` · `328×348` | 소형 모바일 진행 중 (구멍 1·2 OS 햄스터 이모지 `🐹` 동시 등장, 형광 `Restart` 우상단 노출) |
| `390-1first` | `390×844` (`780×1688`) | `0 · 30 · 0 · 0` | 없음 · `358×378` | 모바일 터치 최초 진입 첫 화면 (크림 정원 셸 속 남보라 네온 판 `14.06:1`, 2줄 헤더) |
| `390-2play-det` | `390×844` (`780×1688`) | `6 · 18 · 1 · 0` | `[1, 2]` · `358×378` | 모바일 터치 진행 중 (`Score 6 / Time 18 / Misses 1`, 구멍 1·2 동시 등장) |
| `390-3hitmiss-det` | `390×844` (`780×1688`) | `5 · 24 · 1 · 0` | `[]` · `358×378` | 모바일 타격(`+1` + 얇은 녹색 링, 구멍 5)·미스(`−1s`, 구멍 0) 순간 (**구멍 0 하단 귀 노출 상태에서 `−1s` 중첩**) |
| `390-4newbest-det` | `390×844` (`780×1688`) | `12 · 0 · 2 · 12` | `[]` · **`358×462`** | 모바일 `New best!` 종료 모달 (보드 **`+84px` 세로 늘어남**, 헤더 `Play again` 2줄 `60.7×52` 중복 노출, 콘페티 테두리 이탈, 하단 stale `press Start`, 비활성 `Submit` `3.21:1`) |
| `390-5timesup-det` | `390×844` (`780×1688`) | `7 · 0 · 3 · 18` | `[]` · **`358×462`** | 모바일 `Time's up!` 종료 모달 (보드 **`+84px` 늘어남**, 헤더 `Play again` 2줄 중복, 하단 stale `press Start`) |
| `1440-1first` | `1440×900` (`1440×900`) | `0 · 30 · 0 · 0` | 없음 · `400×420` | 데스크톱 최초 진입 첫 화면 (`Best 0` 2번째 줄 고아 줄바꿈, 크림 셸 속 남보라 네온 박스 `14.06:1`) |
| `1440-2play-det` | `1440×900` (`1440×900`) | `6 · 18 · 1 · 0` | `[1, 2]` · `400×420` | 데스크톱 진행 중 (`Score 6 / Time 18 / Misses 1` + `Best 0` 2줄, 구멍 1·2 `🐹` 동시 등장) |
| `1440-3hitmiss-det` | `1440×900` (`1440×900`) | `5 · 24 · 1 · 0` | `[0]` · `400×420` | 데스크톱 타격(`+1` + 링)·미스(`−1s`) 피드백 순간 (구멍 0 귀 노출 + `−1s` 중첩 판정 불신 유발) |
| `1440-4newbest-det` | `1440×900` (`1440×900`) | `12 · 0 · 2 · 12` | `[]` · `400×420` | 데스크톱 `New best!` 종료 모달 (헤더 `Play again` 2줄 `66×52` + 모달 `Play again` 중복, 하단 stale `press Start`) |
| `1440-5timesup-det` | `1440×900` (`1440×900`) | `7 · 0 · 3 · 18` | `[]` · `400×420` | 데스크톱 `Time's up!` 종료 모달 (`Score 7 / Best 18`, 비활성 `Submit` `3.21:1`, 헤더 `Play again` 2줄 `67.7×52`) |

- **핵심 코드 결함 원인 (`src/components/games/GameWhackAMole.tsx`)**:
  1. **PlayZone 상·하단 12% 데드존(구멍 높이 ~39% 무반응) + `<button>` `onClick` 누락으로 키보드·보조기술 조작 100% 불가 (`GameWhackAMole.tsx:249-309` + `PlayZone.tsx:24-27`)**: 9개 `<button data-testid="whack-hole">`에 `onClick`/`onPointerDown`이 전혀 없고, 위를 덮는 `<PlayZone>`(`top=12%, bottom=12%, zIndex: 3`)만 `onPointerDown`을 받는다. 그 결과 ① 1행 구멍(0·1·2) 상단 `35.5~44.2px`(**`38.6~39.2%`**)과 3행 구멍(6·7·8) 하단 `35.5~44.1px`(**`38.5~39.2%`**)이 완전 데드존이 되고, ② `scripts/ux-audit.mjs`가 9개 구멍 전원을 `small`(히트 테스트 차단)로 판정하며, ③ `Tab`+`Enter`/`Space` 및 전역 키(`1~9`/방향키/`Space`) 모두 동작하지 않고, ④ `PlayZone`의 `e.preventDefault()`(`:305`)가 `<button class="btn-press">`의 `:active` 눌림 피드백마저 차단한다.
  2. **귀 노출 상태에서 `−1s` 미스 중첩(판정 불신 유발) (`GameWhackAMole.tsx:119-123, 178-194, 263-275`)**: 두더지 수명이 만료되거나 타격으로 `moles[i]`가 즉시 `false`가 되더라도, `🐹` 요소가 `130ms` CSS 하강 전환(`transform: translateY(120%)`, `cubic-bezier(.34,1.56,.64,1)` `:267-271`)을 거치는 동안 구멍 하단에서 귀가 계속 보인다. 이 직후 해당 구멍을 탭하면 `moles[i] === false`라 `−1s` 패널티가 뜨며 `05`/`10`번 장면처럼 두더지 귀와 `−1s`가 한 구멍에 겹쳐 판정 불신을 유발한다.
  3. **`prefers-reduced-motion: reduce` 이중 결함 (`GameWhackAMole.tsx:187-193, 216, 277-296` + `GameShell.tsx:44-52`)**: ① `Score` 스탯에 `float: true`(`:216`)를 전달해(`GameShell.tsx:44-48`은 `float === 'above'`만 스킵) 적중마다 `.anim-float` `+1` 스팬이 `animationName: "none"`, `opacity: "1"`로 영구 고착된다(`stuckShellAnimFloatCount: 3`), ② 구멍 내부 `holeFloats`는 `reduced`일 때 `style={{ display: 'none' }}`(`:292`)로 렌더되어 `onAnimationEnd`(`:290`)가 영영 호출되지 않아 숨겨진 `<span>` **5개가 DOM에 누적 누수**되고, 플래시 링(`:277`)도 꺼져 타격/미스 시각 피드백이 0이 된다.
  4. **종료 모달 600ms 지연 `+84px` 보드 점프 · 콘페티 이탈 · stale `press Start` · 44px 미달 CTA 3건 (`GameWhackAMole.tsx:155-171, 209-210, 224, 312-326` + `OverlayScoreSubmit.tsx:84-100, 190` + `GameOverlay.tsx:92-116, 148-157, 209`)**: ① `localStorage.setItem(storageKey, ...)`가 부모 `useEffect`(`:163`)에서 실행되어 자식 `OverlayScoreSubmit` 첫 `useEffect`에서 `best=0`을 읽은 뒤 `600ms` 타이머(`OverlayScoreSubmit.tsx:99`)로 뒤늦게 팝인하며, `keepSeat`가 없어 `390`에서 보드가 `378→462px`(**`+84px`**)로 갑자기 늘어난다. ② `over` 상태 힌트가 `'Round over — press Start to play again.'`(`:210`)으로 실제 버튼 라벨(`Play again`, `:324, 340`)과 모순되고 헤더·모달에 `Play again`이 이중 노출된다. ③ 보드 외곽(`:224`)에 `overflow-hidden`이 없어 `New best!` 콘페티가 보드 테두리 밖으로 이탈한다(`06.png`). ④ 오버레이 내부 `Play again`(`36px`, `:323` `py-2`)·`Submit`(`38px`, `OverlayScoreSubmit.tsx:190`)·`overlay-leaderboard`(`16px`, `GameOverlay.tsx:209`) 3건이 모두 `<44px`다.
  5. **전 해상도 헤더 2줄 붕괴(`76px`) + UX #8 진행 중 `Restart` 1탭 초기화 + `setState` 업데이터 부수효과 (`GameWhackAMole.tsx:83-99, 109-140, 176-195, 215-220, 337-345`)**: 4스탯(`Score/Time/Misses/Best`)에 `compactHeader`가 없어 `360`/`390`은 2+2줄, `1440`에서도 `Best`가 2번째 줄 고아로 떨어지고 종료 시 `Play again` 버튼이 2줄(`60.7~67.7×52`)로 깨진다. 진행 중 우상단 형광 `Restart` 1탭이 확인 없이 즉시 초기화(UX #8)되며, `setInterval`(`:109-140`)과 `hit()`(`:176-195`)가 React `setState` 업데이터 함수 안에서 `play()`, `setWhackKeys`, `setFloats`, `Math.random`, ref 변이를 직접 호출한다.

- **레이아웃·터치·대비·UX 실측 (`b9ff98d`)**:
  - **가로 넘침·가시 말줄임**: `360`·`390`·`1440` 전 상태 `overflowX = 0`, `truncatedVisible = []`, 첫 화면 원스크린 클리핑 `0px`.
  - **첫 화면·종료 좌표 (`scrollY = 0`)**:
    - `[data-garden-board]` (`1first` → `4newbest`/`5timesup`): `360` `206.5..726.5` (`360×520`) · `390` `206.5..756.5` (`390×550`) → `206.5..820.5` (`390×614`, `+64px`) · `1440` `201.4..793.4` (`768×592`) → `201.4..773.4` (`768×572`).
    - 헤더 (`game-shell-header`, 전 해상도 `statRows = 2`, `h = 76px`): `360` `222.5..298.5` (`328×76`) · `390` `222.5..298.5` (`358×76`, `Play again` **`60.7×52` 2줄**) · `1440` `217.4..293.4` (`400×76`, `Best` 고아 2행 + `Play again` **`66~67.7×52` 2줄**). `Mute` 전 해상도 `44×44`.
    - 보드 카드 (`boardCard`, `1first`/`2play` → `4newbest`/`5timesup`): `360` `310.5..658.5` (`328×348`, 구멍 `90.7×90.7`, 상하 데드존 각 `35.5px`=`39.2%`) · `390` `310.5..688.5` (`358×378`, 구멍 `100.7×100.7`, 상하 데드존 각 `39.1px`=`38.8%`) → **`358×462` (`+84px`)** · `1440` `305.4..725.4` (`400×420`, 구멍 `114.7×114.7`, 상하 데드존 각 `44.2/44.1px`=`38.6/38.5%`) → `400×420` (`+0px`).
    - 하단 힌트: `360` `670.5..710.5` (`h=40`) · `390` `700.5..740.5` (`h=40`, 종료 시 `784.5..804.5` `h=20`) · `1440` `737.4..777.4` (`h=40`, 진행/종료 시 `737.4..757.4` `h=20`).
    - 오버레이 패널 (`4newbest`/`5timesup`): `390` `322.5..760.5` (`358×438`) · `1440` `306.4..724.4` (`376.2×418`).
  - **터치 타깃 `< 44px` 및 `scripts/ux-audit.mjs` (`390×844` 터치)**:
    - **`scripts/ux-audit.mjs` (`/whack-a-mole`)**: `small` **9건** (`Empty hole` 9개 전원 `101×101`, `at: "board"` — `PlayZone` `zIndex: 3`가 `elementFromPoint`를 가로채 전원 실패), `touchNone: ["div 326x248"]`, `overflowX: 0`, `zoomInputs: []`, `noSelectCallout: 0`, `noFeedback: []` *(정규식만 통과, 실제 `:active`는 `PlayZone`이 차단)*.
    - **오버레이 내부 `<44px` 3건 (전 해상도 동일)**: `Play again` (`100.8×36`), `overlay-submit` (`74×38`), `overlay-leaderboard` (`177.2×16`).
  - **대비 실측 (WCAG 2.1, `390×844`, `[data-garden-board]` `#2e2342` 기준) — 텍스트 1건 + 비텍스트 8건 총 9건 실패**:
    - 판 vs 바깥 크림 종이 `#fffaf0`: **`14.06:1`** (정원 세계관과 네온 다크 박스 정면 충돌).
    - **텍스트 실패 (1건, `< 4.5:1`)**: 종료 모달(`4newbest`·`5timesup`) 비활성 `Submit` (`#5f7eab` / `#2e2958`, `14px`) = **`3.21:1`** FAIL *(나머지 텍스트 `stat-label` `8.39`, `stat-value` `10.06`, `header-action-btn` `12.02`, `hint-bottom` `8.39`, `float-hit-+1` `6.30`, `float-miss--1s` `5.01`, 오버레이 제목/본문/링크 `7.52~12.02:1` 통과)*.
    - **비텍스트 실패 (8건, `< 3.0:1`)**: `board-card` vs `garden-board` **`1.00:1`**, `stat-pill-bg` vs `garden-board` **`1.00:1`**, `stat-pill-border` (`#49406d`) **`1.56:1`**, `mute-btn-border` (`#49406d`) **`1.56:1`**, `timer-track` (`#433955`) **`1.37:1`**, **`hole-circle` (`#2c2431`) vs `board-card` (`#2e2342`) `1.02:1`**, **`mound-lip` (`#393532`) vs `hole-circle` (`#2c2431`) `1.23:1`**, `overlay-input-border` (`#4d4370` vs `#29214f`) **`1.66:1`** *(통과: `timer-fill` vs `timer-track` `7.34:1`)*.

- **500시드 엔진·밸런스·속도 곡선 프로브 (`src/lib/games/whackamole/engine.ts`, `500 seeds × 30s`, `TICK=80ms`)**:
  - **밸런스**: `reactive350ms` 평균 **`43.0`** (`min 43, max 43, totalMisses 0`) · `reactive200ms` 평균 **`43.0`** · `masherWithPenalty`(`MISS_PENALTY_MS=1000`) 평균 **`2.81`** vs `masherWithoutPenalty`(`0ms`) 평균 **`43.30`** → 빈 구멍 `-1s` 패널티가 연타 지배 전략을 확실히 차단.
  - **등장·동시성·균등 분포**: 라운드당 평균 등장 **`44.0`마리**, 무입력 기준 최대 동시 등장 **`2`마리** (`2마리 이상 동시 노출 틱 비율 33.9%`), 9개 구멍 총 `22,000`회 등장 분포 `2323~2526` (`chiSqDf8 = 10.338` < df=8 임계 `15.507` → 균등 통과), 불변식 위반 **`0`건**.
  - **속도 곡선 (`spawnDelay` / `moleLife`)**: `0%` (`30.0s`) `880ms / 1150ms` (중첩비 `1.31`) → `25%` (`22.5s`) `773 / 1025ms` (`1.33`) → `50%` (`15.0s`) `665 / 900ms` (`1.35`) → `75%` (`7.5s`) `558 / 775ms` (`1.39`) → `100%` (`0.0s`) `450 / 650ms` (`1.44`).

- **코드 핵심 줄 번호 (`nl -ba`, `5344988b` 기준) 및 카피 대조**:
  - 저장·리더보드: `GameRenderer.tsx:132, 182-183` (`storageKey="best:whack-a-mole"`), `GameWhackAMole.tsx:70-74` (`:72` `localStorage.getItem`), `:155-171` (`:163` `localStorage.setItem`), `mergeRules.ts:32` (`max` 병합 목록 포함), `leaderboard.ts:44` (`'whack-a-mole': { label: 'Score' }`), `OverlayScoreSubmit.tsx:19-26, 84-101, 186-193`.
  - 계측: `GameWhackAMole.tsx:23, 168` (`recordFinish(storageKey.replace(/^best:/, ''))`), `gameMeta.ts:81` (`endless: true`), `gameStats.ts:90-94`.
  - 규칙·UI·결함 지점: `engine.ts:9-27` (`GRID_SIZE=3`, `HOLES=9`, `ROUND_MS=30_000`, `MISS_PENALTY_MS=1_000`, `spawnDelay`, `moleLife`), `:41-132` (`newGame`/`popMole`/`hideMole`/`whack`/`accuracy`/`tickTime`), `GameWhackAMole.tsx:26` (`TICK_MS=80`), `:44-45` (`whackKeys`, `floats`), `:60-67` (`restart`), `:83-99` (`start`, 진행 중 1탭 무확인 초기화), `:102-143` (`setInterval` 메인 루프·업데이터 부수효과), `:146-152` (`visibilitychange` 일시정지), `:155-171` (종료 처리·`best` 지연 저장), `:173-198` (`hit`·업데이터 부수효과), `:207-213` (`hint`, `:210` stale `press Start`), `:215-220` (`stats`, `:216` `float: true`), `:222-236` (보드 카드 `bg-surface`·`overflow-hidden` 누락·타이머 바 `bg-white/10`), `:238-310` (`whack-board` 9개 `<button>` `onClick` 누락·`:255-261` 저대비 원/흙턱·`:263-275` `🐹` 130ms 전환 귀 노출·`:277-296` `reduced` 시 `display: 'none'` 누수·`:302-309` `PlayZone` 단독 `onPointerDown`), `:312-326` (`GameOverlay` 기본 `tone="neon"`, `keepSeat` 미설정, `36px` `Play again`), `:336-347` (`GameShell`, `compactHeader` 미사용), `PlayZone.tsx:24-27`, `GameShell.tsx:44-52`, `GameOverlay.tsx:92-116, 148-157, 209`, `gardenRollout.ts:58, 195-222` (`GARDEN_PAPER_BOARD` 미포함), `loadingBox.ts:40`.
  - **카피 ↔ 코드 대조 (규칙 모순 0건)**: `registry.ts:604-629`, `gameIntros.ts:47-48`, `objectives.ts:18`, `collections.ts:155-158` (`quick-games`) 모두 `30초`·`3×3 9구멍`·`880→450ms`/`1150→650ms`·`빈 구멍 -1초`·`정확도`·`최고점 저장` 실제 엔진과 일치.
- **자동 게이트 현황 (`b9ff98d` / `5344988b`)**:
  - `vitest`: `whackamole/engine.test.ts` (23), `GameWhackAMole.test.tsx` (4), `gameStats.consistency.test.ts` (110), `strategyClaims.test.ts` (32), `trademarkNames.test.ts` (6), `gardenRollout.test.ts` (5) → **180/180 통과**.
  - `node scripts/checks/consistency.mjs`: `게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`.
  - `e2e/smoke.spec.ts:612-616` (`whack-a-mole`), `e2e/garden-frame.spec.ts` `[b] whack-a-mole`: 등록 완료(초기 글자 대비·광고 150px만 검사하므로 비텍스트 8건 실패·비활성 `Submit` `3.21:1`·PlayZone 데드존·키보드 불가·`reduced-motion` 고착/누수는 미검출).

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`wam-blind-1-1222`, `wam-blind-2-1222`, `wam-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들 `wam-blind-1222`, PNG 보조 청크 0건·mtime `2026-12-22T00:00:00.000Z` 통일)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫 10초 | 조작감 | 손맛 | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `wam-blind-1-1222` | **2.9** | REJECT | 1 | 1 | 0 | 1 | 0 | 1 | 2 | 1 | 7 |
| `wam-blind-2-1222` | **3.0** | NO-GO | 1 | 1 | 0 | 1 | 0 | 1 | 2 | 1 | 7 |
| `wam-blind-3-1222` | **3.3** | NO-GO | 1 | 1 | 0 | 1 | 0 | 2 | 2 | 1 | 8 |
| **집계** | **평균 3.07** · **편차 0.4 ≤ 2.0 (3/3 전원 NO-GO · 판독 확정)** | **NO-GO** | **중앙값 1** | **1** | **만장일치 0** | **1** | **만장일치 0** | **1** | **만장일치 2** | **1** | **중앙값 7** |

- **3인 만장일치 핵심 결함 5건**:
  1. **[치명] OS 햄스터 이모지(`🐹`) + 무입체 검은/회색 원 9개 + 포털(크림 동화풍) vs 네온 보라 판 충돌**: 두더지가 아닌 OS 햄스터 이모지(`GameWhackAMole.tsx:274`)가 비텍스트 `1.02:1`/`1.23:1` 단색 검은 원 위에 떠 있으며 크림 정원 포털 안에 남보라 네온 박스가 정면 충돌.
  2. **[치명] `05`/`10.png` 귀 노출 구멍에 `−1s` 중첩(판정 불신) + 타격 손맛 전무**: 두더지가 내려가는 `130ms` 전환 중 귀가 보이는데도 `−1s` 미스가 겹쳐 판정이 불공정해 보이며(`:266-272`), 적중 피드백은 얇은 녹색 링 하나뿐(`:277-284`).
  3. **[치명] 종료 화면 중복 `Play again`(헤더 2줄 깨짐) + `"press Start"` 문구 모순 + `06.png` 콘페티 경계 이탈**: 헤더 우상단 `Play again`이 2줄(`60.7~67.7×52`)로 깨진 채 모달 `Play again`과 중복 노출되고, 하단 힌트는 없는 `"Start"` 버튼을 누르라고 지시하며(`:210`), `New best!` 콘페티가 보드 테두리 밖으로 누수됨.
  4. **[치명] 데스크톱 `Best` 2행 고아 줄바꿈 + 플레이 중 형광 `Restart` 우상단 오터치 위험**: `1440px`에서도 4스탯이 1줄에 못 들어가 `Best`가 2번째 줄에 고립되고(`statRows: 2`, `h=76px`), 플레이 중 1행 3번 구멍 바로 위 우상단에 형광 `Restart`가 붙어 오탭 시 확인 없이 판 전체가 날아감(UX #8).
  5. **[코드·실측 추가 확정 치명 결함]**: `PlayZone` 상·하단 12% 데드존(1·3행 구멍 높이 `38.5~39.2%` 무반응) 및 `<button>` `onClick` 누락으로 키보드/보조기술 100% 불가(`ux-audit` 9건 전원 실패), `prefers-reduced-motion`에서 `Score` `+1` 3개 영구 고착 + 구멍 `floats` 5개 DOM 누수 및 시각 피드백 0, 모바일 종료 시 600ms 후 `+84px` 보드 점프, WCAG 텍스트 1건(`Submit` `3.21:1`) + 비텍스트 8건(`1.00~1.66:1`) 실패.
- **정지 캡처 한계 메모 (3인 공통)**: WebAudio 타격/미스/승패 음감, 30초 종반 가속 체감, 실제 터치 응답성 및 데드존 체감은 정지 이미지 한계로 보류(실측에서 PlayZone 39% 데드존·키보드 전면 불가·`nat-390-g1` `201ms` 긴 프레임 추가 확정).

---

## 4. 장부 8항목 기준 채점 — 총합 `7 / 24`

> ※ 장부 8항목 `[1, 1, 0, 1, 0, 1, 2, 1]` = 총합 **`7 / 24`**는 3인 블라인드 각 축 중앙값 `[1, 1, 0, 1, 0, 1, 2, 1]` 및 개별 합계 중앙값(`7 / 24`)과 **100% 일치**한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`b9ff98d`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `619~729ms`·3×3 9구멍과 상단 GOAL 문구는 파악되나, 첫 화면에 시작 오버레이·구멍 탭 시작이 없고 9개 구멍이 저대비 단색 회색 원(`1.02:1`)으로만 보이며 4스탯이 전 해상도에서 2줄(`76px`)로 깨져 첫인상이 어수선함 (블라인드 전원 `1`). |
| 2. 조작감 | **1** | 중앙 구멍 터치·마우스 및 `visibilitychange` 일시정지/재개는 동작. 치명 감점: **`PlayZone` 상·하단 12% 데드존**(1·3행 구멍 높이 `38.5~39.2%` 무반응), **`ux-audit` 9건 전원 실패**, **`<button>` `onClick` 누락 및 전역 키(`1~9`/방향키/`Space`) 0건**으로 키보드/보조기술 100% 불가, **UX #8 실패**(진행 중 형광 `Restart` 1탭 무확인 초기화), `PlayZone` `preventDefault()`로 `:active` `btn-press` 차단, 오버레이 CTA 3건 `<44px` (블라인드 전원 `1`). |
| 3. 손맛 | **0** | **3인 만장일치 `0/3`**: `130ms` 하강 전환 중 **귀 노출 구멍에 `−1s` 중첩**(판정 불신), 적중 연출이 얇은 녹색 링 하나뿐, **`prefers-reduced-motion`에서 `Score` `+1` 3개 영구 고착 + 구멍 `floats` 5개 DOM 누수 및 시각 피드백 0**, `nat-390-g1` `201ms` 긴 프레임 1건, 콤보/피치 상승·종반 긴장 연출 부재, `06.png` 콘페티 테두리 이탈 (블라인드 전원 `0`). |
| 4. 읽기 쉬움 | **1** | **WCAG 총 9건 실패**: 텍스트 `overlay-submit-disabled` **`3.21:1`** (`<4.5:1`) + 비텍스트 8건(`board-card` `1.00:1`, `stat-pill-bg` `1.00:1`, `hole-circle` **`1.02:1`**, `mound-lip` **`1.23:1`**, `timer-track` `1.37:1`, `stat-pill/mute-btn border` `1.56:1`, `overlay-input-border` `1.66:1`). 종료 시 헤더 `Play again` 2줄 중복 + 하단 stale `"press Start"` 모순, 전 해상도 `Best` 2행 고아 (블라인드 전원 `1`). |
| 5. 난이도 곡선 | **0** | **3인 만장일치 `0/3`**: 500시드 엔진 프로브 불변식 위반 0·균등 분포(`chiSqDf8=10.338`)·`880→450ms`/`1150→650ms` 선형 가속과 `-1s` 연타 차단(`2.81` vs `43.0`)은 엔진에 구현되어 있으나, UI상 가속 페이즈·종반 긴장 신호·목표 등급·연속 적중 체감 변화가 전혀 드러나지 않아 플레이어가 난이도 상승을 읽을 수 없음 (블라인드 전원 `0`). |
| 6. 다시 하고 싶음 | **1** | `best:whack-a-mole` 영구 저장(새로고침 복원)·`stats:whack-a-mole` 및 `'finish'` 비콘·주간 리더보드 제출·정확도(`Misses · Accuracy %`) 표시는 정상. 감점: `OverlayScoreSubmit` 600ms 지연 팝인 + `+84px` 점프, 결과 카드에 목표 등급/다음 목표 코칭·`quietNext` 부재, 헤더·모달 중복 `Play again`과 stale `"press Start"` (블라인드 중앙값 `1`). |
| 7. 모바일 390 | **2** | 360·390·1440 전 뷰포트 `overflowX = 0`·비-API 오류 0·첫 화면 클리핑 `0px` 원스크린 수용. 감점(3점 미달): 모바일 종료 시 600ms 뒤 보드 **`+84px` 늘어남(`358×378→462`)**, `ux-audit` 9구멍 전원 실패 + PlayZone `38.8%` 데드존, 헤더 2줄(`76px`) + `Play again` 2줄(`60.7×52`), 오버레이 CTA 3건 `<44px`, UX #8 오탭 위험 (블라인드 전원 `2`). |
| 8. 세계관 | **1** | 상단 R7b 크림 노을 정원 셸과 GOAL 배너는 유지되나, 내부가 `GARDEN_PAPER_BOARD` 미편입 남보라 네온 다크 박스(`14.06:1`) + OS 햄스터 이모지(`🐹`) + 단색 검은 원 9개 + `GameOverlay tone="neon"`으로 정원 세계관과 충돌 (블라인드 전원 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, 모두 엔진·저장 키·공용 셸 밖)

> **무침범·범위 경계 확인**: `src/lib/games/whackamole/engine.ts`(`GRID_SIZE=3`, `HOLES=9`, `ROUND_MS=30_000`, `MISS_PENALTY_MS=1_000`, `spawnDelay`, `moleLife`, `newGame`/`popMole`/`hideMole`/`whack`/`accuracy`/`tickTime`), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, `src/components/game-shell/OverlayScoreSubmit.tsx`, 기존 저장 키·형식(`GameWhackAMole.tsx:72, 163`, `best:whack-a-mole`), `recordFinish` 호출 줄(`GameWhackAMole.tsx:168`, `storageKey` 포함으로 `pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/`에는 수정이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] `GARDEN_PAPER_BOARD` 크림 종이 정원 화단·손그림 SVG 두더지/흙굴(OS `🐹` 제거)·초기 시작 안내·WCAG 9건 해소·`tone="cozy"` 오버레이**
   - **코드 근거**: `gardenRollout.ts:58, 195-222` (`GARDEN_PAPER_BOARD` 미편입 → `14.06:1` 충돌), `GameWhackAMole.tsx:224, 228, 255-261, 274` (OS 햄스터 이모지 `🐹`, 비텍스트 8건 실패: `board-card`/`stat-pill` `1.00:1`, `hole-circle` `1.02:1`, `mound-lip` `1.23:1`, `timer-track` `1.37:1`, 초기 시작 안내/원탭 시작 부재), `:312-326` (`tone="neon"` → 비활성 `Submit` `3.21:1` FAIL).
   - **수정 내용**: ① `whack-a-mole`을 `GARDEN_PAPER_BOARD` 크림 종이 정원 화단으로 편입하고, 따뜻한 잔디/흙 화단 보드 + 9개 입체 흙굴(어두운 굴 속·따뜻한 흙 앞턱·테두리) + 전용 손그림 SVG 정원 두더지(등장/놀람·뿅 타격 표정 분리, OS 이모지 0) 구현, ② 모든 텍스트 대비 **≥4.5:1** 및 비텍스트 경계/면 대비 **≥3.0:1**(보드·스탯·타이머 트랙·구멍·흙턱·입력창 테두리 8건 실패 전부 해소), ③ 첫 진입 `idle` 상태에서 보드 중앙/구멍 탭 또는 단일 `Start` CTA로 즉시 시작 가능한 명료한 안내 배치, ④ `GameOverlay tone="cozy"` 적용(`OverlayScoreSubmit` 자동 `garden` 톤 전환으로 `Submit` 대비·`min-h-11` 동시 개선) + 보드 카드 `overflow-hidden`으로 콘페티 테두리 이탈 차단.
   - **사전 가설 Ha**: `세계관` **+1** (`1 → 2`) · `읽기 쉬움` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`).

2. **[Hb] `PlayZone` 데드존/차단 제거(구멍 직접 입력·키보드 `1~9`/Numpad/`Space`/`Enter`·`ux-audit` 0)·1줄 컴팩트 HUD·`Restart` 오터치 방지·오버레이 무왜곡(`compact`/`keepSeat`/`quietNext`)·CTA `≥44px`**
   - **코드 근거**: `GameWhackAMole.tsx:249-309` (`PlayZone` 상·하단 12% 데드존 구멍 높이 `38.5~39.2%` 무반응 + `<button>` `onClick` 누락으로 `ux-audit` 9건 실패·키보드 100% 불가·`:active` 차단), `:215-220, 337-345` (`compactHeader` 미사용 4스탯으로 360/390/1440 전 해상도 2줄 `76px`·`Best` 고아·`Play again` 2줄 `52px`), `:83-99` (진행 중 우상단 형광 `Restart` 1탭 오터치 UX #8), `:312-326` (`keepSeat` 미설정 `+84px` 보드 늘어남, `Play again` `36px` `<44px`).
   - **수정 내용**: ① 보드 위 `PlayZone` 가로채기를 제거하고 9개 `<button data-testid="whack-hole">`에 직접 `onPointerDown`/`onClick`(포인터·키보드 중복 발동 가드) + `touch-manipulation` + 눌림 피드백 연결(`ux-audit` `small: 9→0`, 상하 `39%` 데드존 `0px`) + 전역 키보드 `1~9`/Numpad(`789/456/123` 또는 `1~9` 3×3 매핑 명확 안내) 및 `Space`/`Enter` 시작·재시작 지원, ② `GameShell compactHeader` + `newGameVariant="ghost"` 적용으로 `360`/`390`/`1440` 전 해상도 1줄 `44px` 헤더(`Best` 고아·`Play again` 2줄·형광 `Restart` 오탭 유도 해소), ③ 진행 중 `Restart` 2탭 확인 또는 안전 분리로 UX #8 해소 *(기존 `GameWhackAMole.test.tsx:59-79` 계약 정합 관문 준수)*, ④ `GameOverlay compact keepSeat quietNext` + `Play again` `min-h-11` (`≥44px`) 및 종료 시 헤더 중복 `Play again` 정리로 모바일 보드 늘어남 `0px` 확보.
   - **사전 가설 Hb**: `조작감` **+1** (`1 → 2`) · `모바일 390` **+1** (`2 → 3`).

3. **[Hc] 귀 노출 `−1s` 판정 불신 근절·타격/미스/콤보/종반 가속 연출·`reduced-motion` 고착/누수 0·업데이터 부수효과 분리·`best` 즉시 동기화·상태 동기화 힌트**
   - **코드 근거**: `GameWhackAMole.tsx:263-275` (`130ms` 하강 전환 중 귀 노출 + `−1s` 중첩 판정 불신), `:187-193, 216, 277-296` (`float: true`로 `reduced-motion` `+1` 3개 영구 고착 + `display: 'none'` 5개 DOM 누수 및 시각 피드백 0), `:109-140, 176-195` (`setState` 업데이터 내부 `play()`/`setFloats`/`Math.random`/ref 변이), `:155-171` (`useEffect` 지연 저장으로 `OverlayScoreSubmit` 600ms 지연 팝인), `:209-210` (`over` 시 stale `"press Start"` 힌트), 종반 가속·연속 적중 시각/청각 피드백 부재.
   - **수정 내용**: ① `up: false` 전환 시 잔존 귀가 오해를 주지 않도록 즉각적인 상태 전환/타격 스쿼시(`bonk!` 별빛·뿅 SVG + `+1`)와 빈 구멍 흙먼지 `−1s` 피드백을 명확히 분리해 판정 불신 근절, ② 연속 적중 UI 콤보(`×N` 배지 + `useGameSound` `pitch` 상승, 점수 엔진 불변) 및 종반 10초/5초 가속 페이즈 타이머 바 색상·긴장 표시(`Rush!` 등)로 `880→450ms` 가속 곡선 가시화, ③ `Score` 스탯 `float: 'above'` 전환(`reduced-motion` `+1` 고착 `3→0`) + 구멍 피드백 타이머 기반 자동 정리(`reduced-motion` DOM 누수 `5→0` 및 정적 배지 유지), ④ `setInterval`/`hit`에서 부수효과(`play`, ref 갱신, `best` 저장)를 상태 업데이터 밖으로 분리하고 종료 시 `localStorage` 저장 타이밍을 정돈해 600ms 지연 점프 제거, ⑤ 하단 힌트를 `idle`/`running`/`paused`/`over` 전 상태와 동기화(stale `"press Start"` 제거) + 결과 모달에 다음 목표/정확도 코칭 1줄 추가.
   - **사전 가설 Hc**: `손맛` **+2** (`0 → 2`) · `난이도 곡선` **+1** (`0 → 1`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+9** (장부 **`7 → 16 / 24`** 목표 `[2, 2, 2, 2, 1, 2, 3, 2]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`3.07 / 10`)** 둘 다 초과하며 목표 개선폭(**`Δ ≥ +2.5`**)을 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `whack-a-mole` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (엔진·공용 셸·저장 키·문서·e2e diff 0)**:
   - `src/lib/games/whackamole/engine.ts`(`GRID_SIZE=3`, `HOLES=9`, `ROUND_MS=30_000`, `MISS_PENALTY_MS=1_000`, `spawnDelay`, `moleLife`, `newGame`/`popMole`/`hideMole`/`whack`/`accuracy`/`tickTime`), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, `src/components/game-shell/OverlayScoreSubmit.tsx`, 기존 저장 줄·키(`GameWhackAMole.tsx:72, 163`, `best:whack-a-mole`), `recordFinish` 줄(`GameWhackAMole.tsx:168` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 변경 **0**, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트 테스트 보강 선행 (`src/components/games/GameWhackAMole.test.tsx`)**:
   - 기존 4개 테스트(`Restart`·`visibilitychange` 일시정지/재개·빈 구멍 `-1s` 패널티)와의 계약을 먼저 확인·호환 유지(2탭 `Restart` 도입 시 기존 1탭 테스트 변경 사유·2방향 오답 테스트 명시)하고, `b9ff98d` 호환 정답 테스트(초기 렌더·9구멍·시작→타격→점수/미스/정확도·종료 및 `best:whack-a-mole`/`stats:whack-a-mole` 형식·새 저장 키 0)를 먼저 통과시킨 뒤 구현 + 2방향 오답 검사(main 빨강 새 단언: 구멍 `<button>` 직접 `click`/키보드 `Enter`·`Space` 및 전역 `1~9` 입력 동작, `prefers-reduced-motion`에서 `.anim-float` 고착 0 및 구멍 `display:none` 누수 0, `over` 시 stale `"press Start"` 0, `Restart` 오터치 방지 확인).
3. **편집 본문 ↔ 엔진 모순 0 + R4 재판정 요청 1줄**:
   - `pnpm build && node scripts/checks/consistency.mjs` 모순 0건, `strategyClaims.test.ts`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts` 통과 확인, UI·문구가 바뀐 `/whack-a-mole` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[b] whack-a-mole` 및 `e2e/smoke.spec.ts` 통과 + 정원 화단·9개 구멍·흙턱·SVG 두더지·타이머·오버레이 비텍스트 대비 ≥3.0:1 & 텍스트 대비 ≥4.5:1(비활성 `Submit` 포함) 검증 + `node scripts/ux-audit.mjs` `/whack-a-mole` `small: []`·`noFeedback: []`(9개 구멍 직접 히트, 상하 데드존 `0px`) + 오버레이 CTA(`Play again`/`Submit`) `≥44px` + `360×740`·`390×844`·`1440×900` 전 해상도 1줄 `44px` 헤더(`Best` 고아·`Play again` 2줄 0)·종료 보드 늘어남 `0px`·콘페티 이탈 0·`reduced-motion` `+1` 고착/DOM 누수 0·귀 노출 `−1s` 중첩 0 + 머지 후 사후 3인 역순 이중 블라인드 `Δ ≥ +2.5` · 장부 `7/24 → ≥16/24` 목표 검증.
