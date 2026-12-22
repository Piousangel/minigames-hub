# Aim Trainer (`aim-trainer`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`ab28a1c6979139dfbf586c2cc0c5d74fcacff717`** (`ab28a1c`, 측정 시점 `origin/main` head; 문서 브랜치는 최신 `origin/main` `be7b82be` 위에 rebase, `GameAimTrainer.tsx`·`aim/engine.ts` diff 0)
> 캡처 경로: `docs/team/quality/captures/aim-trainer/aim-trainer-ab28a1c-before-{360,390,1440}-*.png` (12장) · 계측 로그 `aim-trainer-ab28a1c-before-log.json` (전부 `?ref=qa`, `/api/**`·`/s/**` 차단)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-21.md` ~ `2026-12-23.md`)**: `aim-trainer`는 `12-21` **12위(`1명/1건`)**, `12-22` **11위(`1명/1건`)**, `12-23` **13위(`1명/1건`)**를 기록했으며(`12-20`도 12위 `1명/1건`), 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 3일 지표(`2026-12-21` ~ `2026-12-23`) 모두 상위 10 표 미등재(14일 누적 `1명/1건`).
- **기준값 판정**: `view 1`, `n = 1 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측 확인 (정상)**: `src/components/games/GameAimTrainer.tsx:18, 136-156`에서 30개 타깃 완료(`finish`) 시 `recordFinish(storageKey.replace(/^best:/, ''))`(`:146`)를 호출해 `stats:aim-trainer` (`plays`, `wins: 0`) 및 `/api/hit` 중립 `'finish'` 비콘을 정상 송신한다(`src/lib/games/gameMeta.ts:82` `endless: true`, `src/lib/gameStats.ts:90-94` 규약 적합). 자연 플레이 5판 전 판에서 `'finish'` 비콘 및 `stats:aim-trainer` 저장이 실측 확인됨.

---

## 2. 실측 환경 및 Playwright 5판 플레이·엔진/조작 프로브 요약 (`ab28a1c`, 프로덕션 `out/`)

- **자연 플레이 5판** (`Math.random`·정상 모션 그대로, `/aim-trainer?ref=qa`, `/api/**`·`/s/**` 차단):

| 판 ID | 뷰포트·입력 | 첫 준비(ms) | 타깃 크기(px) · 정확도/속도 | 결과 모달 | `best:aim-trainer` 저장 | `stats:aim-trainer` | `/api/hit` 이벤트 | 비-API 콘솔/페이지 오류 | 긴 프레임(>50ms) 로드/플레이 · maxPlayMs | 특수 검증 |
|---|---|---:|---|---|---|---|---|---|---|
| `nat-390-g1-touch-full-newbest` | `390×844` 터치 | 602 | `42.9×42.9` (`<44px`) · 첫 적중 `100%`→미스 2회 `33%` → `1.0s` | `New best!` | `"30.120481927710845"` | `{"plays":1,"wins":0}` | `pageview, view, next_seen, finish, next_show` | 0 / 0 *(차단 8건 제외)* | 0 / 0 · `0ms` | #744 인보드 `Start` 무미스 확인, `OverlayScoreSubmit` 0ms 즉시 노출, **타깃 #2 `aim-spawn` 애니메이션 `[]` 미재생**, 보드 래퍼 **`268.5→466px` (`+197.5px` 팽창)**, `Play again` 리셋 정상(`hits=0, accuracy=0`) |
| `nat-390-g2-touch-newbest-then-complete` | `390×844` 터치 | 605 | R1 `32.75 t/s` → R2 지연 완주 | `New best!` → `Complete!` | `"32.75466753884551"` (보존) | `{"plays":2,"wins":0}` | `… finish, next_show, finish, next_show` | 0 / 0 *(차단 10건)* | 0 / 0 · `0ms` | 기존 최고 `32.75` 보존·`plays=2`·`'finish'` 2회 정상, 단 **`Complete!`가 `variant="lose"` (`var(--neon-red)`, `rgb(255, 161, 132)`) 적색 실패 톤으로 렌더** |
| `nat-390-g3-touch-ux8-mute-visibility` | `390×844` 터치 | 599 | 도중 리셋(`Hits 5→0`) 후 완주 | `New best!` | `"19.261637239165328"` | `{"plays":1,"wins":0}` | `pageview, view, next_seen, finish, next_show` | 0 / 0 *(차단 8건)* | 0 / 0 · `0ms` | **UX #8 실패**(진행 중 헤더 `Restart` 1탭이 확인 없이 `Hits 5→0`/`idle` 즉시 초기화), **`visibilitychange` 미구현**(숨김 600ms 동안 타이머 `0.2s→0.8s` 계속 진행), Mute `"1"↔"0"` 정상 |
| `nat-1440-g4-desktop-mouse-newbest-reload` | `1440×900` 마우스 | 599 | `56×56` · `100% accuracy · 40.0 targets/sec` | `New best!` → 새로고침 | `"40.048057667928425"` | `{"plays":1,"wins":0}` | `… finish, next_show, dwell×2, pageview, view, next_seen` | 0 / 0 *(차단 16건)* | 0 / 0 · `0ms` | HUD `Best t/s 40.0`·결과 `40.0 targets/sec`·제출 `Your best 40.0` 0.1 내림 일치(#708 정상), 보드 래퍼 **`300→446px` (`+146px` 팽창)**, 새로고침 후 `Best t/s 40.0` 복원 정상 |
| `nat-1440-g5-desktop-keyboard-focus-audio-raf` | `1440×900` 키보드+마우스 | 611 | `100% accuracy · 131.3 targets/sec` | `New best!` | `"131.34851139724864"` | `{"plays":1,"wins":0}` | `… finish, next_show, dwell×2, pageview` | 0 / 0 *(차단 13건)* | — | **치명 치트 버그 실증**: 전역 `Space` 시작 불가(`false`), **타깃 #1 마우스 클릭 후 `document.activeElement === "aim-target"` 잔존 → `Space`(2)·`Enter`(3~30) 연타만으로 조준 없이 30타깃 완주(`131.3 t/s` 저장)**; SPA 언마운트 시 `AudioContext.close()` (`1/1`) 및 `cancelAnimationFrame` (`rafRemaining: 0`) 정리는 정상 |

- **결정적 장면 캡처 12장** (`-det`, 각 장면 독립 브라우저 컨텍스트, 고정 `Date=2026-12-22T12:00:00Z` · `mulberry32(20261222)`, `scrollY = 0`):

| 파일 접미사 | 폭 (PNG 해상도) | 히트 · 정확도 · 최고 · 시간 | 타깃(px) · 버스트 · 영역 | 장면 설명 |
|---|---|---|---|---|
| `360-1first` | `360×740` (`720×1480`) | `0 · 0 · 0 · 0.0s` | 없음 · `0` · `328×246` | 소형 모바일 첫 화면 (헤더 3행 `76px`, 무테두리 `Time 0.0s`, 헤더+보드 이중 `Start`, 3중 목표 문구) |
| `360-2play-det` | `360×740` (`720×1480`) | `7 · 88 · 0 · 1.6s` | `40×40` (`<44px`) · `1` · `328×246` | 소형 모바일 진행 중 (`Hits /30`·`Accuracy %` 단위 누락, 40px 타깃, 형광 `Restart`, 모바일 `Click` 오표기) |
| `390-1first` | `390×844` (`780×1688`) | `0 · 0 · 0 · 0.0s` | 없음 · `0` · `358×268.5` | 모바일 터치 첫 화면 (크림 정원 셸 속 남보라 네온 판 `14.06:1`, 이중 `Start`, 3행 헤더) |
| `390-2play-det` | `390×844` (`780×1688`) | `7 · 88 · 0 · 1.6s` | `42.9×42.9` (`<44px`) · `1` · `358×268.5` | 모바일 터치 진행 중 (44px 미달 타깃, 무테두리 `aim-area` `1.00:1`, 모바일 `Click the targets…`) |
| `390-3hitmiss-det` | `390×844` (`780×1688`) | `5 · 83 · 0 · 1.0s` | `42.9×42.9` · `2` · `358×268.5` | 모바일 적중 버스트+미스 순간 (좌상단 버스트 리플 경계 절단, 미스 시각 피드백 전무) |
| `390-4newbest-det` | `390×844` (`780×1688`) | `30 · 100 · 4.7 · 6.3s` | 없음 · `0` · `358×268.5` *(래퍼 `466`)* | 모바일 `New best!` 종료 모달 (래퍼 `+197.5px` 팽창, 콘페티 테두리 이탈, `6.3s` vs `4.7 t/s` 지표 분열, 하단 `PLAY NEXT` 절단, 비활성 `Submit` `3.21:1`) |
| `390-5complete-det` | `390×844` (`780×1688`) | `30 · 100 · 3.5 · 10.9s` | 없음 · `0` · `358×268.5` *(래퍼 `482`)* | 모바일 `Complete!` 종료 모달 (`variant="lose"` 적색 타이틀, 래퍼 `+213.5px` 팽창, 하단 `PLAY NEXT`/`RUN ×2` 절단) |
| `390-6reduced-det` | `390×844` (`780×1688`) | `7 · 100 · 0 · 1.7s` | `42.9×42.9` · `0` · `358×268.5` | 모바일 `prefers-reduced-motion: reduce` 진행 중 (`aim-spawn`·버스트 0, 정적 적중/미스 시각 피드백 부재) |
| `1440-1first` | `1440×900` (`1440×900`) | `0 · 0 · 0 · 0.0s` | 없음 · `0` · `400×300` | 데스크톱 첫 화면 (크림 정원 셸 속 넓은 남보라 박스+좁은 400px 캔버스, `Time 0.0s` 2행 고아, 이중 `Start`) |
| `1440-2play-det` | `1440×900` (`1440×900`) | `6 · 100 · 0 · 1.5s` | `56×56` · `1` · `400×300` | 데스크톱 상단 경계 타깃 (`y=0.08`에서 **타깃 상단 4px 바디+2px 링 절단**, 헤더 `74→76px`·`Best t/s` 2행 리플로우) |
| `1440-3hitmiss-det` | `1440×900` (`1440×900`) | `5 · 83 · 0 · 1.0s` | `56×56` · `2` · `400×300` | 데스크톱 적중 버스트+미스 순간 (리플 경계 절단, 미스 시각 피드백 0) |
| `1440-4newbest-det` | `1440×900` (`1440×900`) | `30 · 100 · 4.6 · 6.5s` | 없음 · `0` · `400×300` *(래퍼 `446`)* | 데스크톱 `New best!` 종료 모달 (래퍼 `+146px` 팽창, 콘페티 이탈, 비활성 `Submit` `3.21:1`, 헤더 `Restart` + 모달 `Play again` 이원화) |

- **핵심 코드 결함 원인 (`src/components/games/GameAimTrainer.tsx` · `src/lib/games/aim/engine.ts`)**:
  1. **[치명] 키보드 포커스 가드 부재(조준 없이 `Enter`/`Space` 30타깃 완주 치트) + `aim-spawn` 2번 타깃 이후 미재생 (`GameAimTrainer.tsx:261-283`)**: `<button data-testid="aim-target">`에 `key` 속성이 없고 포인터 클릭 후 `blur()`·키보드 입력 가드도 없어, ① 마우스로 1번 타깃을 누르면 해당 버튼에 DOM 포커스가 남고 이후 `Enter`/`Space` 연타만으로 조준 없이 30타깃을 **`131.3 targets/sec`**로 완주해 로컬 최고점·주간 리더보드 제출 무결성을 깨뜨린다(`nat-1440-g5`), ② React가 동일 `<button>` 노드의 `left`/`top`만 갱신하므로 `aim-spawn 160ms`(`:275`)는 1번 타깃에만 재생되고 2~30번 타깃은 애니메이션 `[]`로 순간이동한다.
  2. **[치명] 모바일 타깃 44px 미달(`360`: `40px`, `390`: `42.9px`) + 상하 경계 클리핑(`1440`: `4.0px` 바디+`2px` 링) (`GameAimTrainer.tsx:216, 242, 267-276` + `engine.ts:38`)**: `targetPx = 'clamp(2.5rem, 11vw, 3.5rem)'`(`:216`)가 `360px`에서 `40px`, `390px`에서 `42.9px`로 44px 터치 최소 기준에 미달하며, `aim-target` 클래스(`:267`)에 `active:`/`btn-press`/`transition`이 없어 활성 상태 `ux-audit` 프로브에서 `small`과 `noFeedback`에 동시 적발된다. 또한 `engine.ts:38`의 `MARGIN = 0.08`은 `aspect-[4/3]` 세로축(`300px × 0.08 = 24px`)에서 `1440px` 타깃 반지름(`28px` + `2px` 링 = `30px`)보다 작아 `overflow-hidden`(`:242`)에 의해 **상·하단 바디 `4.0px`(링 포함 `6px`)가 물리적으로 잘린다**(`10.png`, 500시드 프로브 `1440px` 바디 클립 `3.15%`·링 클립 `4.63%`, `360px` 하단 `0.3px`·링 클립 `2.14%`).
  3. **[치명] 종료 오버레이 `+146~236px` 세로 팽창 · `360`/`390` 폴드 절단 · `Complete!` `variant="lose"` · 콘페티 이탈 · `<44px` CTA 4종 (`GameAimTrainer.tsx:238, 289, 296-315` + `GameOverlay.tsx:92-116, 157-214` + `OverlayScoreSubmit.tsx:186-194`)**: `aim-area`가 낮은 `4:3`(`246/268.5/300px`)인 상태에서 `GameOverlay`에 `compact`/`keepSeat`/`quietNext`를 넘기지 않아(`:296-301`) 종료 시 `boardWrapper`가 `360` `+220/+236px`(`firstScreenClip 166.5/182.5px`), `390` `+197.5/+213.5px`(`doneComplete` `16.5px` 폴드 초과), `1440` `+146/+162px`로 대폭 팽창하며 `PLAY NEXT`/`RUN ×2`가 잘린다(`06`/`07.png`). 보드 래퍼(`:238`)에 `overflow-hidden`이 없어 콘페티가 카드 밖으로 누수되고, 최고점 미갱신 완주(`Complete!`)에 `variant="lose"`(`:298`)를 전달해 적색 실패 카드로 표시된다. 인보드 `Start`(`65.7×36`, `:289`)·`Play again`(`100.8×36`, `:312`)·`overlay-submit`(`74.1×38`)·`overlay-leaderboard`(`177.3×16`) 4건이 모두 `<44px`다.
  4. **[치명] 헤더 2~4행 붕괴(`compactHeader` 미사용 · 무테두리 `Time`) · 이중 `Start` · UX #8 `Restart` 1탭 무확인 초기화 · `visibilitychange` 미구현 (`GameAimTrainer.tsx:93-109, 219-236`)**: 3스탯(`Hits`·`Accuracy`·`Best t/s`) + 무테두리 `headerExtra`(`Time`, `:226`)가 `compactHeader` 없이 렌더되어 `1440`에서도 2행(`74→76px`, 시작 시 `Best t/s` 줄바꿈 리플로우), `360`에서는 종료 시 4행(`158px`)까지 붕괴한다. `Hits /30`·`Accuracy %` 단위가 빠졌고, `idle` 시 헤더+보드 `Start` 이중 노출, 진행 중 형광 `Restart`(`:230-231`) 1탭이 확인 없이 초기화(UX #8), 탭 전환 시 `visibilitychange` 일시정지가 없어 타이머가 계속 흐른다(`0.2s→0.8s`).
  5. **미스 시각 피드백 0 · `reduced-motion` 정적 피드백 0 · 좁은 400px 데스크톱 캔버스 · `GARDEN_PAPER_BOARD` 미편입(`14.06:1`) 및 WCAG 8~9건 실패 (`GameAimTrainer.tsx:158-162, 194-200, 209-214, 242` + `gardenRollout.ts:32, 196-224`)**: `onMiss`(`:194-200`)는 소리만 재생하고 보드 시각 표시가 0이며, `prefers-reduced-motion: reduce`에서는 `addBurst`(`:159`)와 `aim-spawn`(`:275`)이 모두 생략되어(DOM 누수·`.anim-float` 고착은 `0건`으로 정상) 정적 히트/미스 표시마저 0이 된다. 모바일에서도 `'Click the targets…'`(`:211`)와 목표 배너 `'Click all 30 targets…'`가 고정 노출되며, `aim-trainer`가 `GARDEN_PAPER_BOARD` 미편입이라 크림 정원 틀 속 남보라 네온 박스(`14.06:1`)로 단절된다.

- **레이아웃·터치·대비·UX 실측 (`ab28a1c`)**:
  - **가로 넘침·가시 말줄임**: `360`·`390`·`1440` 전 상태 `overflowX = 0`, `truncatedVisible = []`.
  - **주요 좌표 (`scrollY = 0`)**:
    - `[data-garden-board]` (`idle` → `doneNewBest` / `doneComplete`): `360` `206.5..604.5` (`360×398`) → `206.5..906.5` (`360×700`, **폴드 `+166.5px`**) / `206.5..922.5` (`360×716`, **폴드 `+182.5px`**) · `390` `186.5..607` (`390×420.5`) → `186.5..804.5` (`390×618`) / `186.5..860.5` (`390×674`, **폴드 `+16.5px`**) · `1440` `201.4..651.4` (`768×450`) → `201.4..799.4` (`768×598`) / `201.4..815.4` (`768×614`).
    - 헤더 (`game-shell-header`): `360` `328×76` (`statRows=3`) → 종료 `328×158` (`statRows=4`) · `390` `358×76` (`statRows=3`) → `doneComplete` `358×116` · `1440` `400×74` (`statRows=2`, `Time` 고아) → 진행/종료 `400×76` (`statRows=3`, 리플로우 점프). `Mute` 전 해상도 `44×44`, 헤더 액션 `Start` `57.7×44` / `Restart` `73.4×44`.
    - 플레이 영역(`aim-area`) 및 래퍼(`boardWrapper`): `360` `328×246` → 래퍼 **`328×466` (`+220px`) / `328×482` (`+236px`)**, 타깃 **`40×40`** (하단 `0.3px` 클립) · `390` `358×268.5` → 래퍼 **`358×466` (`+197.5px`) / `358×482` (`+213.5px`)**, 타깃 **`42.9×42.9`** · `1440` `400×300` → 래퍼 **`400×446` (`+146px`) / `400×462` (`+162px`)**, 타깃 `56×56` (경계 **`4.0px` 바디 클립**).
    - 오버레이 패널 (`doneNewBest` / `doneComplete`): `360` `328.1×442.1` / `328.2×458.2` · `390` `358.1×442.1` / `358.2×458.2` · `1440` `376.4×422.2` / `376.3×438.1`.
  - **터치 타깃 `< 44px` 및 `scripts/ux-audit.mjs` (`390×844` 터치)**:
    - 공식 `scripts/ux-audit.mjs` (`idle`): `small: []`, `zoomInputs: []`, `overflowX: 0`, `noSelectCallout: 0`, `touchNone: []`, `noFeedback: []` (`PlayZone` 미사용).
    - 활성 `running` 프로브 (`390`): `small: [{ l: "Target — click it", w: 42.9, h: 42.9 }]`, `noFeedback: ["Target — click it"]`.
    - 전 해상도 고정 `<44px` 버튼/링크 4건: `idle` 인보드 `Start` (`65.7×36`), `done` `Play again` (`100.8×36`), `overlay-submit` (`74.1×38`), `overlay-leaderboard` (`177.3×16`).
  - **대비 실측 (WCAG 2.1, `390×844`, `[data-garden-board]` `#2e2342` 기준) — 텍스트 1건 + 비텍스트 8건 실패**:
    - 판 vs 바깥 크림 종이 `#fffaf0`: **`14.06:1`** (정원 세계관 단절).
    - **텍스트 실패 (1건, `< 4.5:1`)**: 종료 모달 비활성 `Submit` (`#5f7eab` / `#2e2958`, `14px`) = **`3.21:1`** FAIL *(통과: `stat-label`/`hint-bottom`/`idle-sub` `8.39`, `stat-value` `7.44`, `time-pill`/`idle-title` `13.31`, `header-action-btn`/`idle-start-btn`/`overlay-play-again` `8.90`, `overlay-title` `New best!` `8.77` / `Complete!` `7.52`, `overlay-result-time` `13.45`, `overlay-result-sub`/`overlay-leaderboard` `8.48`, `overlay-next` `10.06`)*.
    - **비텍스트 실패 (8건, `< 3.0:1`)**: `aim-area` vs `garden-board` **`1.00:1`** (`#2e2342`/`#2e2342`), `stat-pill-bg` **`1.00:1`**, `time-pill-bg` **`1.00:1`**(테두리 자체가 없음), `stat-pill-border` (`#514566`) **`1.67:1`**, `mute-btn-border` (`#514566`) **`1.67:1`**, `aim-target-dot` (`#ffece6`) vs `aim-target` (`#ffa184`) **`1.72:1`**, `overlay-input-border` (`#4d4370` vs `#29214f`) **`1.66:1`**, `overlay-card-border` (`doneNewBest` `#546c5f` **`2.57:1`** · `doneComplete` `#82555c` **`2.37:1`** vs `#2e2342`) *(통과: `aim-target` `#ffa184` vs `aim-area` `#2e2342` `7.44:1`)*.
  - **`prefers-reduced-motion: reduce` (`390×844`)**: `aim-target` `computedAnimName: "none"`, 5회 적중 후 `burstDomCount: 0`, `stuckAnimFloatCount: 0` (DOM 누수·고착은 0이나, 적중·미스 정적 시각 피드백도 0).

- **500시드 엔진·스폰·클리핑 프로브 (`src/lib/games/aim/engine.ts`, `500 seeds × 30 targets = 15,000 spawns`)**:
  - **범위·균등 분포**: `outOfBounds = 0`, `meanX = 0.5035` (`min 0.0801..max 0.9200`), `meanY = 0.5010` (`min 0.0800..max 0.9200`), 4×4 격자 분포 `891~996` (`chiSqDf15 = 15.994` < df=15 임계 `24.996` → 균등 통과).
  - **연속 타깃 겹침(최소 이동 거리 부재)**: `14,500`쌍 중 연속 타깃 겹침(`dist < 지름`) `390px` **`7.19%`** · `1440px` **`9.79%`**, 직전 타깃 반경 내부 재등장(더블클릭 즉중) `390px` **`1.79%`** · `1440px` **`2.39%`**.
  - **경계 클리핑 비율(`MARGIN = 0.08` vs `clamp(2.5rem, 11vw, 3.5rem)`)**: `360px` 링 클립 **`2.14%`**, `390px` 링 클립 **`1.65%`**, `1440px` 링 클립 **`4.63%`** · 바디 클립 **`3.15%`**.

- **코드 핵심 줄 번호 (`nl -ba`, `be7b82be` 기준) 및 카피 대조**:
  - 저장·리더보드: `GameRenderer.tsx:20, 184-185` (`storageKey="best:aim-trainer"`), `GameAimTrainer.tsx:50, 113-116` (`:113` `localStorage.getItem`), `:147-152` (`:150` `localStorage.setItem`), `:206` (`formatBestForBoard`), `mergeRules.ts:36` (`max` 병합 목록 포함), `leaderboard.ts:89, 116, 126-135` (`'aim-trainer': { label: 'Targets/s' }`, `SCORE_SCALE 10`), `OverlayScoreSubmit.tsx:19-27, 84-101, 186-194`.
  - 계측: `GameAimTrainer.tsx:18, 146` (`recordFinish(storageKey.replace(/^best:/, ''))`), `gameMeta.ts:82` (`endless: true`), `gameStats.ts:90-94`.
  - 규칙·UI·결함 지점: `engine.ts:32, 38, 40-85` (`DEFAULT_TARGET_COUNT=30`, `MARGIN=0.08`, `newGame`/`nextTarget`/`registerHit`/`registerMiss`/`isComplete`/`accuracy`/`targetsPerSecond`), `GameAimTrainer.tsx:37-46` (`AIM_STYLE`), `:93-109` (`loop`/`reset`, `visibilitychange` 부재), `:121-156` (`start`/`finish`), `:158-162` (`addBurst`, `reduced` 스킵), `:164-200` (`onHitTarget`/`onBoardStart`/`onMiss` 미스 시각 피드백 0), `:209-214` (`hint`, 모바일 `Click` 고정), `:216` (`targetPx = 'clamp(2.5rem, 11vw, 3.5rem)'`), `:219-236` (`GameShell`, `compactHeader` 미사용, 무테두리 `headerExtra`, `onNewGame` UX #8 1탭 리셋), `:238-244` (래퍼 `overflow-hidden` 누락·`aim-area` `bg-surface` `aspect-[4/3] overflow-hidden`), `:245-259` (`bursts`), `:261-283` (`aim-target` `key`·포커스 가드·`noFeedback` 누락), `:285-293` (`idle` 오버레이·`36px` `Start`), `:296-315` (`GameOverlay` `tone="neon"`, `variant={newBest ? 'win' : 'lose'}`, `keepSeat`/`compact`/`quietNext` 미설정, `36px` `Play again`), `GameShell.tsx:137-205`, `GameOverlay.tsx:157-214`, `gardenRollout.ts:32, 196-224` (`GARDEN_PAPER_BOARD` 미포함), `loadingBox.ts:39`.
  - **카피 ↔ 코드 대조 (규칙 모순 0건)**: `registry.ts:632-660`, `gameIntros.ts:49-50`, `objectives.ts:19`, `collections.ts:158` (`quick-games`) 모두 `30타깃`·`1개씩 즉시 출현`·`외곽 8% 여백`·`미스는 정확도에만 반영(시간 경과)`·`targets/sec 0.1 내림 저장`·`2.5~3.5rem(40~56px)` 실제 구현과 일치 *(단 타깃 최솟값을 `44px`로 올릴 때도 `"roughly 40 to 56 pixels"` 범위에 자연스럽게 포함된다)*.
- **자동 게이트 현황 (`ab28a1c`)**:
  - `vitest`: `aim/engine.test.ts` (18), `GameAimTrainer.test.tsx` (8), `gameStats.consistency.test.ts` (110), `strategyClaims.test.ts` (32), `trademarkNames.test.ts` (6), `gardenRollout.test.ts` (5) → **179/179 통과**.
  - `node scripts/checks/consistency.mjs`: `게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`.
  - `e2e/smoke.spec.ts:618-621` (`aim-trainer`), `e2e/garden-frame.spec.ts` `[a] aim-trainer`: 등록 완료(초기 글자 대비·광고 150px만 검사하므로 키보드 치트·모바일 `40~42.9px` 타깃·1440px 상하 4px 클리핑·비텍스트 8건·비활성 `Submit` `3.21:1`·오버레이 `+146~236px` 팽창은 미검출).

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`aim-blind-1-1222`, `aim-blind-2-1222`, `aim-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들 `aim-blind-1222`, PNG 보조 청크 0건·`mtime 2026-12-22T00:00:00.000Z` 통일)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫 10초 | 조작감 | 손맛 | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `aim-blind-1-1222` | **3.5** | Reject | 1 | 1 | 1 | 1 | 0 | 2 | 1 | 1 | 8 |
| `aim-blind-2-1222` | **3.3** | NO-GO | 1 | 1 | 1 | 1 | 0 | 2 | 1 | 1 | 8 |
| `aim-blind-3-1222` | **3.5** | REJECT | 1 | 1 | 1 | 1 | 0 | 2 | 1 | 1 | 8 |
| **집계** | **평균 3.43** · **편차 0.2 ≤ 2.0 (3/3 전원 NO-GO · 판독 확정)** | **NO-GO** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 0** | **3/3 전원 2** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 8** |

- **3인 만장일치 핵심 결함 6건**:
  1. **[치명] `10.png` 활성 타깃 상단 경계 클리핑 + `05`/`11.png` 버스트 리플 경계 절단**: `MARGIN = 0.08`이 `4:3` 세로축 반경(`30px`)보다 좁아 데스크톱 타깃이 상단에서 `4px` 바디+`2px` 링이 잘리고(`10.png`), 적중 리플도 `overflow-hidden`에 절단됨(`engine.ts:38`, `GameAimTrainer.tsx:242`).
  2. **[치명] `09→10.png` 데스크톱 HUD 2행 점프 리플로우 + 좌우 암흑 여백 속 좁은 400px 캔버스**: `1440px`에서 `max-w-100`(`400px`) 캔버스 양옆에 큰 암흑 여백이 남고, 시작 시 `Start→Restart` 폭 변화로 `Best t/s`가 2행으로 밀리며 헤더 높이가 튀고 `Time` 칩은 테두리 없이 고립됨(`GameAimTrainer.tsx:219-236`).
  3. **[치명] `Start` 2중 중복 · 목표 문구 3중 반복 · 단위 누락(`Hits /30`, `Accuracy %`) · 모바일 `Click` 오표기**: 첫 화면에 헤더+보드 `Start`가 중복되고, 상단 GOAL·보드 중앙·하단 힌트에 30타깃 문구가 3번 반복되며, HUD에 `/30`·`%` 단위가 빠지고 터치 기기에서도 `Click`으로 안내함(`GameAimTrainer.tsx:211, 221-223, 231, 288-291`).
  4. **[치명] `06`/`07`/`12.png` 결과 모달 세로 팽창(`+146~236px`) · `PLAY NEXT`/`RUN ×2` 절단 · 콘페티 이탈 · 시간(`s`) vs `t/s` 지표 분열**: 종료 오버레이가 `4:3` 보드 래퍼를 대폭 늘려 모바일 하단 요소가 잘리고, 콘페티가 카드 테두리를 벗어나며, 큰 숫자는 초(`6.3s`)인데 최고/리더보드는 `t/s`(`4.7`)로 기준이 갈라지고 `Complete!`가 적색 `lose` 톤으로 뜸(`GameAimTrainer.tsx:238, 296-315`).
  5. **[치명] 미스 시각 피드백 전무 · 난이도 곡선/진행 페이스 전무 · 포털 세계관 단절**: 빈 공간 클릭 시 시각 반응이 0이고, 30타깃 동안 진행 막대/페이스 변화가 전혀 없으며, 크림 정원 포털 안에 남보라 네온 다크 박스(`14.06:1`)가 이질적으로 놓임(`GameAimTrainer.tsx:194-200`, `gardenRollout.ts:32`).
  6. **[코드·실측 추가 확정 치명 결함]**: **키보드 포커스 치트(`Enter`/`Space` 연타만으로 조준 없이 30타깃 `131.3 t/s` 완주)**, 타깃 #2~30 `aim-spawn` 미재생, 모바일 타깃 `<44px`(`360`: `40px`, `390`: `42.9px`) 및 `noFeedback`, UX #8 진행 중 `Restart` 1탭 무확인 초기화, `visibilitychange` 타이머 미정지, WCAG 텍스트 1건(`Submit` `3.21:1`) + 비텍스트 8건(`1.00~2.57:1`) 실패.

---

## 4. 장부 8항목 기준 채점 — 총합 `8 / 24`

> ※ 장부 8항목 `[1, 1, 1, 1, 0, 2, 1, 1]` = 총합 **`8 / 24`**는 3인 블라인드 전수 3/3 일치 채점 `[1, 1, 1, 1, 0, 2, 1, 1]` = `8 / 24`와 **100% 일치**한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`ab28a1c`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `599~611ms`·30타깃 규칙은 즉시 이해되나, `idle`에서 헤더+보드 `Start` 2중 중복, 상단 GOAL·보드 중앙·하단 힌트 3중 문구 반복, 전 해상도 헤더 2~3행 붕괴(`74~76px`)·무테두리 `Time` 칩이 첫인상을 흐림 (블라인드 전원 `1`). |
| 2. 조작감 | **1** | #744 인보드 `Start` 무미스·SPA 언마운트 오디오/rAF 정리는 정상. 치명 감점: **키보드 포커스 치트(타깃 #1 클릭 후 `Enter`/`Space` 연타로 조준 없이 30타깃 `131.3 t/s` 완주, `:262-282`)**, 모바일 타깃 `<44px`(`360` `40px`·`390` `42.9px`, `:216`) 및 활성 `ux-audit` `small`/`noFeedback` 적발, `1440px` 경계 `4px` 클리핑(`10.png`), **UX #8 실패**(진행 중 `Restart` 1탭 무확인 초기화), `visibilitychange` 미정지, `<44px` CTA 4종 (블라인드 전원 `1`). |
| 3. 손맛 | **1** | 첫 타깃 `aim-spawn`·적중 버스트 리플·WebAudio `flip`/`error`/`win` 기본 효과는 존재(`긴 프레임 0`). 감점: **`key` 부재로 2~30번 타깃 `aim-spawn` 미재생**, **미스 시 시각 피드백 전무(`:194-200`)**, 리플 경계 절단(`05`/`11.png`), `prefers-reduced-motion`에서 정적 적중/미스 피드백 0(`08.png`), `06`/`12.png` 콘페티 테두리 이탈, 콤보/피치 상승 부재 (블라인드 전원 `1`). |
| 4. 읽기 쉬움 | **1** | **WCAG 텍스트 1건(`overlay-submit-disabled` `3.21:1`) + 비텍스트 8건(`aim-area`/`stat-pill`/`time-pill` `1.00:1`, 테두리 `1.66~2.57:1`, 타깃 중앙점 `1.72:1`) 실패**. `Hits /30`·`Accuracy %` 단위 누락, 무테두리 `Time`, 데스크톱 시작 시 HUD 2행 리플로우 점프(`09→10.png`), 모바일 `Click` 오표기, 결과 `6.3s` vs `4.7 t/s` 지표 분열 및 `Complete!` 적색 `lose` 오표시 (블라인드 전원 `1`). |
| 5. 난이도 곡선 | **0** | **3인 만장일치 `0/3`**: 500시드 프로브 범위 이탈 `0`·균등 분포(`chiSqDf15=15.994`)는 정상이나, 30타깃 고정 단일 크기·연속 겹침 `7.19~9.79%`(더블클릭 즉중 `1.79~2.39%`)에 더해 UI상 `k/30` 진행 바·구간 페이스·실시간 `t/s` 속도감 표시가 전무해 완주 내내 긴장·성장 곡선이 전혀 읽히지 않음 (블라인드 전원 `0`). |
| 6. 다시 하고 싶음 | **2** | `best:aim-trainer` 영구 저장(새로고침 복원)·`stats:aim-trainer` 및 `'finish'` 비콘·주간 리더보드 즉시 노출(`0ms`)·HUD/결과/제출 `0.1` 내림 일치(#708)로 기본 기록 갱신 루프가 탄탄함. 감점(3점 미달): 결과 카드 시간(`s`) vs `t/s` 지표 분열, `Complete!` `variant="lose"` 적색 처리, 목표 페이스/다음 기록 코칭 및 `quietNext` 부재 (블라인드 전원 `2`). |
| 7. 모바일 390 | **1** | `overflowX = 0`·비-API 오류 0·`PlayZone` 미사용(`touchNone: []`). 치명 감점: **종료 오버레이가 래퍼를 `360` `+220/+236px`(폴드 `+166.5/+182.5px`)·`390` `+197.5/+213.5px`(`doneComplete` 폴드 `+16.5px`)로 대폭 팽창시켜 하단 `PLAY NEXT`/`RUN ×2` 절단(`06`/`07.png`)**, 타깃 `<44px`(`40`/`42.9px`), 헤더 3~4행(`76~158px`), `<44px` CTA 4종, UX #8 오탭 위험 (블라인드 전원 `1`). |
| 8. 세계관 | **1** | 상단 R7a 크림 노을 정원 셸과 GOAL 배너는 유지되나, 내부가 `GARDEN_PAPER_BOARD` 미편입 남보라 네온 다크 박스(`14.06:1`) + 단색 주황 원 타깃 + `GameOverlay tone="neon"` + 1440px 좌우 암흑 여백으로 정원 세계관과 단절됨 (블라인드 전원 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, 모두 엔진·저장 키·공용 셸 밖)

> **무침범·범위 경계 확인**: `src/lib/games/aim/engine.ts`(`DEFAULT_TARGET_COUNT=30`, `MARGIN=0.08`, `newGame`/`nextTarget`/`registerHit`/`registerMiss`/`isComplete`/`accuracy`/`targetsPerSecond`), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, `src/components/game-shell/OverlayScoreSubmit.tsx`, 기존 저장 줄·키(`GameAimTrainer.tsx:113, 150`, `best:aim-trainer`), `recordFinish` 줄(`GameAimTrainer.tsx:146` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/`에는 수정이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] `GARDEN_PAPER_BOARD` 크림 종이 정원 과녁판 · 손그림 SVG 과녁 · 데스크톱 폭 확장 · WCAG 전항 해소 · `tone="cozy"` 오버레이 · 카피/단위 정돈**
   - **코드 근거**: `gardenRollout.ts:32, 196-224` (`GARDEN_PAPER_BOARD` 미편입 → `14.06:1` 단절), `GameAimTrainer.tsx:211, 219-229, 242, 267-282, 285-293, 296-315` (비텍스트 8건 `1.00~2.57:1`·비활성 `Submit` `3.21:1` 실패, 데스크톱 `400px` 좁은 캔버스+좌우 암흑 여백, `Hits /30`·`Accuracy %` 단위 누락, 무테두리 `Time`, 이중 `Start`·3중 문구·모바일 `Click` 오표기).
   - **수정 내용**: ① `aim-trainer`를 `GARDEN_PAPER_BOARD` 크림 종이 정원 과녁판으로 편입하고 따뜻한 정원 타깃 보드(명확한 잉크 테두리·은은한 사격장 격자) + 손그림 SVG 과녁(고대비 동심원·중앙점 `≥3.0:1`) 구현, ② 모든 텍스트 **≥4.5:1**(비활성 `Submit` 포함 `tone="cozy"` 자동 전환) 및 비텍스트 **≥3.0:1**(보드·스탯·시간 칩·과녁·입력 테두리 8건 전부 해소), ③ 데스크톱 `maxWidthClassName` 확장으로 좌우 암흑 여백 해소, ④ `Hits k/30`·`Accuracy N%`·`Time` 통일 칩, `idle` 단일 `Start` CTA 및 간결한 안내·모바일 `Tap` 문구 구분.
   - **사전 가설 Ha**: `세계관` **+1** (`1 → 2`) · `읽기 쉬움` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`).

2. **[Hb] 타깃 ≥44px + 경계 안전 패딩(클리핑 0) · 키보드 포커스 치트 차단 · 1줄 컴팩트 HUD · UX #8 2탭 `Restart` · `visibilitychange` 일시정지 · 오버레이 무팽창(`compact`/`keepSeat`/`quietNext`) · CTA ≥44px**
   - **코드 근거**: `GameAimTrainer.tsx:216, 242, 261-283` (`360` `40px`·`390` `42.9px` `<44px`·`noFeedback`, `1440` `4px` 상하 클리핑, `Enter`/`Space` 연타 `131.3 t/s` 치트), `:93-109, 219-236` (2~4행 HUD 붕괴·데스크톱 리플로우, UX #8 1탭 리셋, `visibilitychange` 미정지), `:238, 289, 296-315` (래퍼 `+146~236px` 팽창·`360`/`390` 폴드 절단·콘페티 이탈·`<44px` CTA 4종).
   - **수정 내용**: ① 타깃 최소 크기를 `44px` 이상(`clamp(2.75rem, 11.5vw, 3.5rem)`)으로 올리고 `aim-area` 내부에 안전 좌표 인셋 스테이지를 두어 엔진 `MARGIN = 0.08` 불변을 유지하면서 전 해상도 경계 클리핑 `0px` 및 활성 `ux-audit` `small: []`·`noFeedback: []` 달성, ② `<button data-testid="aim-target">`에 `key={state.hits}` 부여 + 포인터 후 `blur()` 및 키보드 치트 차단(`detail === 0` / `Space`·`Enter` 연타로 조준 없이 클리어 불가, 기존 `fireEvent.click` 테스트 호환 유지), ③ `GameShell compactHeader` + `newGameVariant="ghost"`로 `360`/`390`/`1440` 1줄 `44px` 헤더 고정 + 진행 중 `Restart` 2탭 확인(UX #8 해소) + `visibilitychange` 경과 시간 보정 일시정지, ④ 보드 래퍼 `overflow-hidden` + `GameOverlay compact keepSeat quietNext` + `Start`/`Play again` `min-h-11` (`≥44px`)으로 보드 래퍼 팽창 `0px`·폴드 절단 `0px`·콘페티 이탈 `0` 확보.
   - **사전 가설 Hb**: `조작감` **+1** (`1 → 2`) · `모바일 390` **+2** (`1 → 3`).

3. **[Hc] 전 타깃 `aim-spawn` 정상화 · 미스 위치 시각 피드백(`×`) · `reduced-motion` 정적 피드백 · `k/30` 진행/페이스 바 · `Complete!` 중립/성취 톤 · 주 지표 `t/s` 통일**
   - **코드 근거**: `GameAimTrainer.tsx:158-162, 194-200, 261-276` (2~30번 `aim-spawn` 미재생, 미스 시각 피드백 0, `reduced-motion` 정적 피드백 0, 연속 명중/진행 페이스 연출 부재), `:298-311` (`Complete!` `variant="lose"` 적색 오표시, 큰 숫자 `6.3s` vs 리더보드 `4.7 t/s` 지표 분열).
   - **수정 내용**: ① `key={state.hits}`로 30개 전 타깃 `aim-spawn` 재생 + 연속 명중 콤보 배지/피치 상승(`useGameSound` `pitch`, 점수 엔진 불변) + 보드 안쪽 안전한 버스트 연출, ② 빈 공간 미스 시 클릭 좌표에 짧은 `×` 마커·테두리 흔들림 표시(및 `prefers-reduced-motion: reduce`에서도 타이머 기반 정적 히트/미스 표시 후 자동 정리해 DOM 누수 `0` 유지), ③ 상단/하단 얇은 `k / 30` 진행 바 + 실시간 페이스(`t/s`)·10/20/30 구간 리듬 표시로 30타깃 난이도·긴장 곡선 가시화, ④ `Complete!` 시 `variant="draw"`(또는 성취 톤, `lose` 적색 제거) + 결과 카드 주 지표를 리더보드와 같은 `t/s` 중심으로 정렬하고 총 시간(`s`)·정확도(`%`)·다음 목표 1줄을 함께 제공.
   - **사전 가설 Hc**: `손맛` **+1** (`1 → 2`) · `난이도 곡선` **+1** (`0 → 1`) · `다시 하고 싶음` **+1** (`2 → 3`).

- **가설 총 Δ**: **+9** (장부 **`8 → 17 / 24`** 목표 `[2, 2, 2, 2, 1, 3, 3, 2]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`3.43 / 10`)** 둘 다 초과하며 목표 개선폭(**`Δ ≥ +2.5`**)을 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `aim-trainer` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (엔진·공용 셸·저장 키·문서·e2e diff 0)**:
   - `src/lib/games/aim/engine.ts`(`DEFAULT_TARGET_COUNT=30`, `MARGIN=0.08`, `newGame`/`nextTarget`/`registerHit`/`registerMiss`/`isComplete`/`accuracy`/`targetsPerSecond`), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, `src/components/game-shell/OverlayScoreSubmit.tsx`, 기존 저장 줄·키(`GameAimTrainer.tsx:113, 150`, `best:aim-trainer`), `recordFinish` 줄(`GameAimTrainer.tsx:146` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 변경 **0**, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트 테스트 보강 선행 (`src/components/games/GameAimTrainer.test.tsx`)**:
   - 기존 8개 테스트(#708 `0.1` 내림 일치·#744 인보드 `Start` 무미스·`best:aim-trainer`/`stats:aim-trainer` 저장 형식) 100% 호환 유지 + 2방향 오답 검사(main 빨강 새 단언: 타깃 #1 클릭 후 `Enter`/`Space` 키보드 치트로 완주 불가, 미스 클릭 시 시각 피드백 마커 노출, 진행 중 `Restart` 2탭 확인 UX #8, `Complete!`에서 `variant="lose"` 적색 제거, `visibilitychange` 일시정지, `prefers-reduced-motion` 정적 피드백 및 DOM 누수 0).
3. **편집 본문 ↔ 엔진 모순 0 + R4 재판정 요청 1줄**:
   - `pnpm build && node scripts/checks/consistency.mjs` 모순 0건, `aim/engine.test.ts`·`GameAimTrainer.test.tsx`·`strategyClaims.test.ts`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts` 통과 확인, UI·문구가 바뀐 `/aim-trainer` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` `[a] aim-trainer` 및 `e2e/smoke.spec.ts` 통과 + 정원 과녁판·과녁·스탯·시간 칩·오버레이 비텍스트 대비 ≥3.0:1 & 텍스트 대비 ≥4.5:1(비활성 `Submit` 포함) 검증 + `node scripts/ux-audit.mjs` `/aim-trainer`(`idle`·`running` 모두) `small: []`·`noFeedback: []` + 전 해상도 타깃 `≥44px`·경계 클리핑 `0px` + 오버레이 CTA(`Start`/`Play again`/`Submit`) `≥44px` + `360×740`·`390×844`·`1440×900` 전 해상도 1줄 `44px` 헤더·종료 래퍼 팽창 `0px`·폴드 클리핑 `0px`·콘페티 이탈 `0`·키보드 치트 `0` + 머지 후 사후 3인 역순 이중 블라인드 `Δ ≥ +2.5` · 장부 `8/24 → ≥17/24` 목표 검증.
