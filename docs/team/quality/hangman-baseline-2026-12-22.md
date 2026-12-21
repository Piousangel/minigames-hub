# Hangman (`hangman`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`401284d2b52ed67587ae0145b7d729a5b638fad7`** (`401284d`, 측정 시점 `origin/main` head; 문서 브랜치는 최신 `origin/main` `c4f823f0` 위에 rebase, `GameHangman.tsx`·`hangman/engine.ts` diff 0)
> 캡처 경로: `docs/team/quality/captures/hangman/hangman-401284d-before-{360,390,1440}-*.png` (12장) · 계측 로그 `hangman-401284d-before-log.json` (전부 `?ref=qa`, `/api/**` 차단)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-22.md`)**: `hangman`은 `12-20` **1위(`4명/4건`)**, `12-21` **1위(`5명/5건`)**, `12-22` **1위(`5명/5건`)**로 3일 연속 미점검 1위를 기록했으며(2위 대비 차이 `2 ≤ 2` 동률 판정·`표본 부족`), 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 3일 지표 모두 상위 10 표에 등재 — `12-20` `view 4 · win 0 · lose 0 · draw 0 · finish 0 · result_sheet 0 · lb_submit 0 · next 2`, `12-21` `view 5 · win 0 · lose 0 · draw 0 · finish 0 · result_sheet 0 · lb_submit 0 · next 3`, `12-22` `view 5 · win 0 · lose 0 · draw 0 · finish 0 · result_sheet 0 · lb_submit 0 · next 3`.
- **기준값 판정**: `view 5`, 결과 이벤트 `0건`이나 `n = 5 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측 확인 (정상)**: `src/components/games/GameHangman.tsx:15, 83-103`에서 승/패 확정 시 `recordResult(storageKey.replace(/^best:/, ''), { won, bucket: stateRef.current?.misses })`(`:89`)를 호출해 `stats:hangman` (`plays`, `wins`, 오답 수 `0~6` 분포 `dist`) 및 `/api/hit` `win`/`lose` 비콘을 정상 송신한다(`src/lib/games/gameMeta.ts:79` 비-endless 승패형 게임이라 `recordFinish` 미호출이 규약 적합). 자연 플레이 5판 전 판에서 `win`/`lose` 비콘 및 `stats:hangman` 저장이 실측 확인됨.

---

## 2. 실측 환경 및 Playwright 5판 플레이·엔진/단어사전 프로브 요약 (`401284d`, 프로덕션 `out/`)

- **자연 플레이 5판** (`Math.random`·정상 모션 그대로, `/hangman?ref=qa`, `/api/**` 차단):

| 판 ID | 뷰포트·입력 | 카테고리 · 단어(길이) | 첫 준비(ms) | 추측 수 | 결과 | `best:hangman` 저장 | `stats:hangman` | `/api/hit` 결과 비콘 | 비-API 콘솔/페이지 오류 | 긴 프레임(>50ms) 로드/플레이 · maxPlayMs | 특수 검증 |
|---|---|---|---:|---:|---|---|---|---|---|---|---|
| `nat-390-g1-touch-win` | `390×844` 터치 | Food · `lemon` (5) | 360 | 6 | 승리 (`won`) | `{"wins":1,"streak":1}` | `{"plays":1,"wins":1,"dist":{"1":1}}` | `win` | 0 / 0 *(차단 `/api/**` 6건 제외)* | 0 (`16.9ms`) / 1 · **`83.3ms`** | 승리 오버레이 `"You saved him!"`, `New Game` 리셋 정상 (`guessed=0`, `winVisible=false`) |
| `nat-390-g2-touch-lose` | `390×844` 터치 | Travel · `luggage` (7) | 347 | 6 | 패배 (`lost`) | `{"wins":0,"streak":0}` | `{"plays":1,"wins":0,"dist":{"6":1}}` | `lose` | 0 / 0 *(차단 6건)* | 0 (`25ms`) / 0 · `10.3ms` | 6/6 파츠 렌더(`drawn=6`), `Try again` 리셋 정상 (`guessed=0`, `loseVisible=false`) |
| `nat-390-g3-touch-ux8-consecutive` | `390×844` 터치 | Sport → Music · `football` → `concert` (7) | 346 | 14 | 승리 → 도중 리셋 → 승리 | `{"wins":2,"streak":2}` *(도중 리셋 직후 `{"wins":1,"streak":1}`)* | `{"plays":2,"wins":2,"dist":{"0":2}}` *(리셋 직후 `{"plays":1,"wins":1,"dist":{"0":1}}`)* | `win`, `win` | 0 / 0 *(차단 8건)* | 0 (`25ms`) / 0 · `10.3ms` | **UX #8 실패**: 상단 `New Game` 1탭이 확인 없이 `guessed 2→0` 즉시 초기화(카드 751 규칙대로 `streak`는 유지 후 연승 누적) |
| `nat-1440-g4-desktop-keys-win-reload` | `1440×900` 키보드 | Clothing · `sweater` (7) | 354 | 6 | 승리 (`won`) | `{"wins":1,"streak":1}` | `{"plays":1,"wins":1,"dist":{"0":1}}` | `win` *(재로드 포함)* | 0 / 0 *(차단 13건)* | 0 (`12.9ms`) / 0 · `0ms` | 비알파벳 키 무시(`guessed=0`), 중복 `'E'` no-op(`1→1`), 새로고침 후 `Wins 1`·`Streak 1` 복원 정상 |
| `nat-1440-g5-desktop-keys-win-then-lose` | `1440×900` 키보드 | Food → Animal · `cocoa` → `jaguar` (6) | 344 | 10 | 승리 → 패배 | `{"wins":1,"streak":0}` | `{"plays":2,"wins":1,"dist":{"0":1,"6":1}}` | `win`, `lose` | 0 / 0 *(차단 8건)* | 0 (`16.7ms`) / 0 · `16.7ms` | 연승 후 패배 시 `wins=1` 유지·`streak=0` 초기화 및 분포 `{"0":1,"6":1}` 정상 누적 |

- **결정적 장면 캡처 12장** (`-det`, 각 장면 독립 브라우저 컨텍스트, 정상 모션, `scrollY = 0`):

| 파일 접미사 | 폭 | 단어 · 인덱스 · 카테고리 | 장면 설명 |
|---|---|---|---|
| `360-1first` | `360×740` | `rainbow` (#126, Nature, 7) | 소형 모바일 최초 진입 첫 화면 (**키보드 4행 `V~Z` `44.5px` 완전 절단**, 힌트 `96.5px` 이탈) |
| `360-2play-det` | `360×740` | `rainbow` (#126, Nature, 7) | 소형 모바일 진행 중 (3정답·3오답 — `V~Z` `44.5px` 절단, 행맨 머리 `∪`자 파손) |
| `390-1first` | `390×844` | `rainbow` (#126, Nature, 7) | 모바일 터치 최초 진입 첫 화면 (7글자 1줄 수용, 단 `gardenBoard` 하단 `8.5px` 이탈·키 높이 `40px`) |
| `390-2play-det` | `390×844` | `rainbow` (#126, Nature, 7) | 모바일 터치 진행 중 (3정답·3오답 — **행맨 머리 `∪`자 반원 파손**, 오답 키 저대비 `1.42~1.52:1`) |
| `390-3win-det` | `390×844` | `rainbow` (#126, Nature, 7) | 모바일 승리 오버레이 (`You saved him!`, `RAINBOW`, 네온 블러 모달이 보드 전면 차폐) |
| `390-4lose-det` | `390×844` | `rainbow` (#126, Nature, 7) | 모바일 패배 오버레이 (`Game over`, 6오답, `RAINBOW`, 복기·실수 요약 부재) |
| `390-5danger-det` | `390×844` | `chocolate` (#99, Food, 9) | 모바일 위기 상태 (**9글자 `CHOCOLATE` 8+1 고아 줄바꿈** `wordRows: 2`, 5오답 `1 guess left` 적색 경고, 힌트 `48.5px` 절단) |
| `1440-1first` | `1440×900` | `rainbow` (#126, Nature, 7) | 데스크톱 최초 진입 첫 화면 (크림 정원 셸 속 남보라 네온 박스 `14.06~15.06:1`) |
| `1440-2play-det` | `1440×900` | `rainbow` (#126, Nature, 7) | 데스크톱 진행 중 (3정답·3오답 — `∪`자 파손 머리, 오답 키 저대비) |
| `1440-3win-det` | `1440×900` | `rainbow` (#126, Nature, 7) | 데스크톱 승리 오버레이 (`You saved him!`, `RAINBOW`) |
| `1440-4lose-det` | `1440×900` | `rainbow` (#126, Nature, 7) | 데스크톱 패배 오버레이 (`Game over`, 6오답, `RAINBOW`) |
| `1440-5danger-det` | `1440×900` | `chocolate` (#99, Food, 9) | 데스크톱 위기 상태 (`CHOCOLATE` 1줄 수용 `wordRows: 1`, 5오답 `1 guess left`, `∪`자 파손 머리) |

- **행맨 머리 `∪`자 반원 파손 렌더링 + `reduced-motion` 전 신체 미노출 코드 원인 (`src/components/games/GameHangman.tsx`)**:
  1. **머리 `∪`자 파손 (`GameHangman.tsx:311-315, 367-369`)**:
     - `HangmanFigure` 1번 파츠(머리)는 `<circle cx="130" cy="70" r="18" fill="none" />`(`:314`)로 실제 원주가 **`2π × 18 ≈ 113.10px`**이지만, 바로 윗줄(`:313`)에서 `len: 60`으로 하드코딩되어 `:367`에 `strokeDasharray: p.len`(`60`)으로 주입된다.
     - SVG `<circle>` 경로는 3시 방향 `(148, 70)`에서 시계 방향으로 시작하므로 `@keyframes hm-draw`가 `stroke-dashoffset: 0`으로 끝나더라도 하단 `60px`(`≈191°`, 3시→6시→9시)만 대시로 그려지고 상단 `≈53.1px`(9시→12시→3시)이 60px 갭에 빠져, **머리가 항상 밧줄 끝 `(130, 52)`과 끊어진 `∪`자 반원으로 파손 렌더링**된다(나머지 5개 직선 파츠는 몸통 `52px ≤ 60`, 팔 `34.1px ≤ 45`, 다리 `37.2px ≤ 45`라 정상).
  2. **`prefers-reduced-motion: reduce` 신체 6파츠 전면 비노출 + `+1` 영구 고착 (`GameHangman.tsx:175-176, 196-199, 367-369`)**:
     - `:197`에서 `@media (prefers-reduced-motion: reduce) { .hm-part { animation: none; stroke-dashoffset: 0; opacity: 1; } }`로 애니메이션을 끄지만, `:368`의 인라인 스타일 `strokeDashoffset: p.len`이 클래스 규칙을 덮어써 `hmPartStrokeDashoffset`가 **`"60px"`**에 고정된다(정상 모션에서는 CSS 애니메이션 캐스케이드가 인라인 스타일을 이기므로 노출되지만, reduced-motion에서는 모든 신체 파츠가 아예 그려지지 않는 결함).
     - 또한 `:175-176`에서 `GameShell` `stats`에 `float: true`를 전달해(`GameShell.tsx:44-48`은 `float === 'above'`만 `reduced-motion` 스킵), 승리 시 `Wins`·`Streak` 위 `+1` 스팬 **2개가 `animationName: "none"`, `opacity: "1"` 상태로 영구 고착**(`reducedMotion.afterWin.stuckPlusOneCount: 2`, 단어 `wrist` 기준 `boardHasAnimShake: false`, `slotRevealAnimationName: "none"`).

- **레이아웃·터치·대비·UX 실측 (`401284d`)**:
  - **가로 넘침·가시 말줄임**: 360·390·1440 전 장면 `overflowX = 0`, `truncatedVisible = []`.
  - **첫 화면 좌표 (`scrollY = 0`, 7글자 `rainbow` 기준) — 360px 키보드 4행 절단 · 390px 9글자 8+1 붕괴**:
    - `[data-garden-board]` (`y..bottom`, `w×h`, `clippedBottomPx`): `360` `206.5..886.3` (`360×679.8`, **`146.3px`**) · `390` `206.5..852.5` (`390×646`, **`8.5px`**) · `1440` `201.4..847.4` (`768×646`, `0`).
    - 헤더 (`y..bottom`, `w×h`): `360` `222.5..266.5` (`328×44`) · `390` `222.5..266.5` (`358×44`) · `1440` `217.4..261.4` (`400×44`). `Mute` `44×44`, `New Game` 전 해상도 `96.5×44`(1줄 노출이나 네온 발광 주 CTA가 진행 중 과강조).
    - 보드 `[data-testid="hangman-board"]` (`y..bottom`, `w×h`): `360` `278.5..590.5` (`328×312`) · `390` `278.5..590.5` (`358×312`) · `1440` `273.4..585.4` (`400×312`). 내부 `figure` `176×176`(`h-44 w-44`), `categoryLine` `230.8×20`, `word` 7글자 `272×44`(`slotW: 32, slotH: 44`, `rows: 1`).
    - **9글자 고아 줄바꿈 (`GameHangman.tsx:218-243`)**: 보드 `p-4` 제외 내부 폭이 `390`에서 `326px`인데 9슬롯 폭은 `9×32 + 8×8 = 352px > 326px`이라 `chocolate`(`390-5danger-det`)가 **8+1 2줄(`wordRows: 2`)**로 깨지며 `keyboardBottom` `840.5px`·`hintBottom` `892.5px`(`hintClippedPx: 48.5px`) 이탈(`WORDS` 288개 중 9글자 **18개(6.3%)** 해당; `360` 내부 폭 `296px`에서는 8글자 `312px` 포함 **58개(20.1%)** 2줄 붕괴).
    - 키보드 `[data-testid="hangman-keyboard"]` (`y..bottom`, `w×h`, `keyCount: 26`, `rows: 4`, 7열):
      - `360`: `606.5..784.5` (`328×178`, **`clippedBottomPx: 44.5`** — 4행 **`V~Z` 완전 절단**, 키 `41.7×40`).
      - `390`: `606.5..784.5` (`358×178`, `clippedBottomPx: 0` — 단 키 `46×40` 높이 44px 미달; 9글자 시 `840.5`).
      - `1440`: `601.4..779.4` (`400×178`, `clippedBottomPx: 0`, 키 `52×40`).
    - 힌트 (`y..bottom`, `h`): `360` `796.5..836.5` (`40`, **`clippedBottomPx: 96.5`**) · `390` `796.5..836.5` (`40`, 7글자 `0` / 9글자 `892.5` **`48.5px` 절단**) · `1440` `791.4..831.4` (`40`, `0`).
    - 오버레이 패널 (`overlayBoardStretch`): `390` 승/패 `392.5..666.5` (`376.2×274`) · `1440` 승/패 `387.4..661.4` (`376.2×274`), 보드 높이 변화 `deltaPx = 0`(`initialBoardH: 312`, `afterBoardH: 312`). 단 불투명 네온 블러 스크림이 완료 보드를 가리며 `View board` 복기 토글 부재.
  - **터치 타깃 (`node scripts/ux-audit.mjs` 390×844 터치) — 26개 키 전원 44px 미달**:
    - `small` (**26건**): `Guess A` ~ `Guess Z` 26키 전원 **`46×40`** (`at: "main"`, `GameHangman.tsx:264` `h-10` = 40px < 44px). *(페이지 전체 기준 `firstScreenLayouts.smallButtonsCount: 27`)*
    - `noFeedback: []` (`btn-press` 존재), `zoomInputs: []`, `meta: "width=device-width, initial-scale=1"`, `overflowX: 0`, `noSelectCallout: 0`, `touchNone: []`.
  - **UX #8 결함**: 진행 중(`guessed 2`) 상단 `New Game` 1탭(`GameHangman.tsx:72-76, 178`) 시 확인 없이 즉시 `0` 초기화(카드 751 규칙상 `streak`은 유지되나 실수 탭으로 진행 중 단어를 즉시 잃음).
  - **대비 실측 (WCAG 2.1, `[data-garden-board]` `#2e2342`→`#241c4a` 기준) — 텍스트 1건 + 비텍스트 6건 총 7건 실패**:
    - 판 vs 바깥 크림 종이 `#fffaf0`: **`14.06:1` / `15.06:1`** (세계관 단절).
    - **텍스트 실패 (1건, `< 4.5:1`)**: **`text:key-hit`** (`bg-green-600` `#00a63e` 위 `text-white` `#ffffff`, `14px` bold) = **`3.22:1`** (FAIL).
    - **비텍스트 실패 (6건, `< 3.0:1`)**: `hangman-board` vs `garden-board` **`1.00:1 / 1.07:1`** (worst `1`), `word-slot-border` (`#625a71` vs `#2e2342`) **`2.25:1`**, `stat-pill` vs `garden-board` **`1.00:1 / 1.06:1`** (worst `1`), `stat-pill-border` (`#514566`) **`1.67:1`**, `key-default-bg` (`#433955`) **`1.37:1 / 1.35:1`** (worst `1.35`), **`key-miss-bg` (`#44403b`, `bg-stone-700`) `1.42:1 / 1.52:1`** (worst `1.42` — 미사용 키 `#433955`와 거의 구별 불가 + 비색각 기호/취소선 0).
    - 통과: 비텍스트 `gallows-stroke` `5.01:1`, `figure-stroke` `8.76:1`, `key-hit-bg` `4.55~4.87:1`; 텍스트 `key-default` `9.71~10.53:1`, `key-miss` `5.90:1`, `category-label-muted` `8.39:1`, `category-name` `13.31:1`, `guesses-left-normal` `8.39:1`, `guesses-left-danger-red400` (`#ff6467`) `5.07:1`, `word-letter-revealed` `13.31:1`, `word-letter-miss-reveal-red400` (`#ff6467`, `24px` bold) `5.07:1`, `stat-label` `8.39~8.52:1`, `stat-value` `7.98~8.10:1`, `btn-new-game`/CTA `9.54:1`, `hint-bottom` `8.39~8.99:1`, 오버레이 제목(승 `8.77~8.79:1` / 패 `7.52~7.54:1`), 본문 `8.48~8.50:1`, `goal-hint` `10.82~10.85:1`, `next-game` `10.06:1`.

- **엔진 전수 측정 및 200시드·단어사전 프로브 (`src/lib/games/hangman/engine.ts`)**:
  - **단어 사전 감사 (`WORDS`, `:37-337`)**: 총 **288항목** / 고유 단어 **287개** (`olive`가 `Food`·`Color` 2범주 중복 등재 — `measured.ts:361`에 명시), **11개 카테고리** (`Food 51 · Animal 50 · Job 31 · Nature 30 · Household 28 · Travel 21 · Sport 20 · Music 16 · Clothing 14 · Color 14 · Body 13`), `288/288` 전부 `/^[a-z]{4,9}$/` ASCII 소문자. 길이 분포: **4글자 2 · 5글자 87 · 6글자 76 · 7글자 65 · 8글자 40 · 9글자 18** (`8글자 이상 58개(20.1%)`, `9글자 18개(6.3%)`). 글자 출현율 상위: `E 60.1% (173)` · `A 52.1% (150)` · `R 48.6% (140)` · `O 40.3% (116)` · `N 37.2% (107)` · `T 35.8% (103)` (`registry.ts:566` 수치와 일치).
  - **공식 전수 측정 (`scripts/measure/hangman.mts` · `measured.snapshot.json:784-806`)**: `MAX_MISSES = 6`, 고정 빈도(`etaoin...`) 승률 **`8.3%`**(평균 오답 **`5.85`**), 길이+패턴 후보(`candidates`) 승률 **`100.0%`**(평균 오답 **`1.07`**), 카테고리 포함(`category`) 승률 **`100.0%`**(평균 오답 **`0.44`**).
  - **200시드 엔진 프로브 (`mulberry32(20261222 + seed * 7919)`)**: 고유 선택 단어 `137/200`, 유효 단어·카테고리 `200/200 (100%)`, 비문자 입력 no-op `200/200`, 대소문자 중복 추측 no-op `200/200`, 정답 완주·마스크 일치 `200/200`, 6오답 패배·전체 공개·종료 후 입력 차단 `200/200`.

- **코드 핵심 줄 번호 (`nl -ba`, `c4f823f0` 기준) 및 `registry.ts` 일치 여부**:
  - 저장: `GameRenderer.tsx:178-179` (`storageKey="best:hangman"`), `GameHangman.tsx:25-37` (`readStats`, `:27` `localStorage.getItem`), `:83-103` (`recordEnd`, `:95` `localStorage.setItem` `{ wins, streak }`), `:78-81` (초기 로드), `mergeRules.ts:60-61` (`local` — `streak`이 현재 연속이라 `fieldsMax` 불가), `leaderboard.ts:107` (`WINS_JSON_GAMES`: `hangman: 'wins'`, 주간 리더보드 미등록).
  - 계측: `GameHangman.tsx:15, 89` (`recordResult(storageKey.replace(/^best:/, ''), { won, bucket: stateRef.current?.misses })`, `recordFinish` 미호출), `gameStats.ts:72-84`.
  - 규칙·UI·결함 지점: `engine.ts:7, 37-337, 340-342, 345-355, 380-384, 401-415, 418-420`, `GameHangman.tsx:147` (`hint`), `:175-176` (`float: true`), `:178` (`onNewGame={restart}` 무확인), `:184-200` (인라인 `<style>` + `:197` reduced-motion 오버라이드 실패), `:218-243` (`flex-wrap`, `:228` `w-8` 9글자 8+1 줄바꿈), `:247-270` (`grid-cols-7`, `:255` `bg-green-600`/`bg-stone-700`, `:264` `h-10` 40px), `:272-298` (`GameOverlay` 기본 `tone="neon"`, 복기·`quietNext` 미적용), `:308-380` (`HangmanFigure`, **`:313-314` `len: 60` + `<circle r="18">`**, `:346` `h-44 w-44`, **`:367-369` `strokeDasharray`/`strokeDashoffset` 인라인 주입**), `gardenRollout.ts:56` (배치 `b`, `GARDEN_PAPER_BOARD` `:193-218` 미포함).
  - **`registry.ts:547-575` · `gameIntros.ts:43-44` · `objectives.ts:16` · `measured.ts:358-367` · `gameMeta.ts:79` ↔ 실제 코드 규칙 모순 0건**.
  - **페이지 외부 컬렉션 카피 모순 2건 (편집 카피 트랙 별도 분리)**: `src/lib/games/collections.ts:31-32` (`games-like-wordle`, `:32`에 `'hangman'` 포함)의 *"Every one has a fresh daily board"*는 Hangman(일일 보드 없음)과 불일치, `collections.ts:85-86` (`word-games`)의 *"race the clock in hangman"*은 실제 타이머 없는 6오답 규칙과 불일치.
- **자동 게이트 현황 (`c4f823f0`)**:
  - `vitest`: `hangman/engine.test.ts` (23), `GameHangman.test.tsx` (4 — 카드 751 도중 `New Game` 규칙 포함), `gameStats.consistency.test.ts` (110), `strategyClaims.test.ts` (32) → **169/169 통과**.
  - `e2e/smoke.spec.ts:599-604` (`hangman`), `e2e/garden-frame.spec.ts` `[b] hangman`: 등록 완료(초기 상태 글자 대비만 검사하므로 진행 중 `key-hit` `3.22:1`·비텍스트 6건 실패·`∪`자 파손 머리는 미검출).

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`hm-blind-1-1222`, `hm-blind-2-1222`, `hm-blind-3-1222`)에게 **익명 PNG 12장과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 첫 10초 | 조작감 | 손맛 | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `hm-blind-1-1222` | **3.0** | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 0 | 6 |
| `hm-blind-2-1222` | **2.6** | 1 | 1 | 0 | 1 | 0 | 1 | 1 | 0 | 5 |
| `hm-blind-3-1222` | **3.0** | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 0 | 6 |
| **집계** | **평균 2.87 (표기 2.9)** · **편차 0.4 ≤ 2.0 (판독 확정)** | 중앙값 1 | 1 | 1 | 1 | **만장일치 0** | 1 | 1 | **만장일치 0** | **중앙값 6** |

- **3인 만장일치 치명 결함 4건**:
  1. **[치명] 행맨 머리 `∪`자 반원 파손 렌더링**: 몸통 위 머리가 닫힌 원이 아닌 상단 절반이 잘려 나간 `∪`자 반원으로 그려져 밧줄과 분리되어 보임(코드 원인 확정: `GameHangman.tsx:313-314, 367` `<circle r="18">` 원주 `113.1px` 대비 `len: 60` 하드코딩).
  2. **[치명] 360px(`360×740`) 키보드 4행 `V~Z` 완전 절단**: 첫 화면 하단에서 `V~Z` 5키(`clippedBottomPx: 44.5px`)와 하단 힌트(`96.5px`)가 통째로 잘려 스크롤 없이 필수 알파벳 입력 불가.
  3. **[치명] 390px(`390×844`) 9글자 단어(`CHOCOLATE`) 8+1 고아 줄바꿈**: 9번째 빈칸 1개만 아래 줄로 떨어져 단어 가독성이 깨지고 키보드가 화면 끝(`840.5px`)까지 밀리며 하단 힌트(`48.5px`)가 절단됨.
  4. **[치명] 오답 키 저대비·비색각 구분 불가**: 오답 키(`bg-stone-700`, `1.42~1.52:1`)가 미사용 키(`bg-white/10`, `1.35~1.37:1`)와 시각적으로 구별되지 않으며 취소선/`×` 등 비색상 단서 전무(정답 키 `text:key-hit` `3.22:1` AA 실패 동반).
- **추가 지적 및 1단계 코드 발견 사항**: 크림 정원 셸 속 남보라 네온 다크 박스(`14.06~15.06:1`) 및 `GameOverlay tone="neon"` 세계관 충돌(`세계관` 3/3 만장일치 `0/3`), A–Z 26키 높이 `40px`(`<44px`), 진행 중 `New Game` 1탭 무확인 초기화(UX #8), 결과 모달 보드 차폐·`View board` 복기/실수 요약 부재, `reduced-motion` 신체 6파츠 `strokeDashoffset: 60px` 비노출 및 `+1` 2개 영구 고착, `collections.ts:31-32, 85-86` 카피 모순.
- **정지 캡처 한계 메모 (3인 공통)**: WebAudio 4종(`match`/`error`/`win`/`lose`), `hm-draw`/`hm-drop`/`anim-shake` 모션 템포, 실제 터치 지연, 287단어·11카테고리 사전 균형은 정지 이미지 한계로 보류.

---

## 4. 장부 8항목 기준 채점 — 총합 `6 / 24`

> ※ 장부 8항목 `[1, 1, 1, 1, 0, 1, 1, 0]` = 총합 **`6 / 24`**는 3인 블라인드 각 축 중앙값 `[1, 1, 1, 1, 0, 1, 1, 0]` 및 개별 합계 중앙값(`6 / 24`)과 **100% 일치**한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`401284d`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `344~360ms`·GOAL/교수대/카테고리·빈칸 구조는 즉시 파악되나, 첫 오답 직후 머리가 `∪`자 파손 도형으로 뜨고, `360px`에서 `V~Z` 4행이 잘리며, 상단 네온 발광 `New Game`이 주 CTA처럼 경쟁함 (블라인드 `1`). |
| 2. 조작감 | **1** | 터치·물리 키보드(`A–Z`, 중복·비알파벳 무시) 및 `noFeedback: []` 동작. 치명 감점: **`ux-audit` 44px 미달 26건**(A–Z 26키 전원 `46×40`, `h-10`), **UX #8 실패**(진행 중 `New Game` 1탭 `guessed 2→0` 무확인 초기화, `GameHangman.tsx:72-76, 178`), `360px` `V~Z` 4행 절단으로 스크롤 강제 (블라인드 `1`). |
| 3. 손맛 | **1** | WebAudio 4종·`hm-draw`/`hm-drop`/`anim-shake` 존재. 감점: 머리 스트로크 `len: 60` 버그로 핵심 시각 피드백이 파손, **`reduced-motion`에서 신체 6파츠 `strokeDashoffset: 60px` 전면 비노출 + `+1` 스팬 2개 영구 고착**, 모바일 승리 시 `83.3ms` 긴 프레임 1건(`nat-390-g1`), 승/패 즉시 네온 블러 오버레이가 완료 보드·그림을 전면 차폐 (블라인드 `1`). |
| 4. 읽기 쉬움 | **1** | **WCAG 총 7건 실패**: 텍스트 `text:key-hit` `3.22:1`(`<4.5:1`) + 비텍스트 6건(`hangman-board` `1.00~1.07:1`, `word-slot-border` `2.25:1`, `stat-pill` `1.00~1.06:1`, `stat-pill-border` `1.67:1`, `key-default-bg` `1.35~1.37:1`, `key-miss-bg` `1.42~1.52:1`). 오답 키가 미사용 키와 구별 불가(비색각 기호/취소선 0), `390px` 9글자(`CHOCOLATE`) 8+1 고아 줄바꿈, 머리 `∪`자 파손 (블라인드 `1`). |
| 5. 난이도 곡선 | **0** | **3인 만장일치 `0/3`**: 288항목(고유 287단어·11카테고리·4~9글자) 엔진 무결성(200/200 통과)은 확인됐으나, 난이도 단계·길이 선택·연속 라운드 체감 상승이 전무해 `4~5글자`와 `9글자`가 균등 무작위 출제되며 플레이어별 난이도 곡선 구조 부재(엔진/단어사전·6오답 규칙 변경은 범위 밖; 블라인드 `0`). |
| 6. 다시 하고 싶음 | **1** | `best:hangman` `{wins,streak}` 영구 저장(새로고침 복원)·`stats:hangman` 0~6 오답 분포·`/api/hit` 비콘 정상 동작. 감점: 결과 모달에 `View board` 복기·실수 수(`N/6 misses`)·카테고리·다음 목표 코칭 전무, `quietNext` 미적용으로 `Next` 링크가 주 CTA와 경쟁 (블라인드 `1`). |
| 7. 모바일 390 | **1** | 360·390·1440 `overflowX = 0`·비-API 오류 0·7글자 `390` 첫 화면 키보드 수용. 치명 감점: **`360×740` 키보드 4행 `V~Z` `44.5px` 완전 절단 + 힌트 `96.5px` 이탈**, **`390×844` 9글자(`CHOCOLATE`) 8+1 고아 줄바꿈 + 힌트 `48.5px` 이탈**, `390` `ux-audit` 26키 전원 `46×40` `<44px` 실패, 390 터치 UX #8 실패 (블라인드 `1`). |
| 8. 세계관 | **0** | **3인 만장일치 `0/3`**: R7b 크림 노을 정원 바깥 틀(`#fffaf0`) 안에 남보라 네온 다크 박스(`#2e2342`→`#241c4a`, `14.06~15.06:1`) + 원색 Tailwind 녹색 키(`#00a63e`) + **`∪`자 파손 막대인간** + `GameOverlay tone="neon"`(`:272-298`)이 정원 세계관과 정면 충돌 (블라인드 `0`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, 모두 엔진·저장 키·공용 셸 밖)

> **무침범·범위 경계 확인**: `src/lib/games/hangman/engine.ts`(`MAX_MISSES = 6`, 288항목/287고유 단어 목록 `WORDS`, `newGame`/`guessLetter`/`maskedLetters`), 카드 751 규칙(진행 중 `New Game` 확정 시 승/패 무계산·`streak` 유지), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키(`GameHangman.tsx:27, 95`, `best:hangman`), `recordResult` 줄(`GameHangman.tsx:89`, `storageKey` 식별자 포함으로 수정 시 `pr-guard` 고위험 규칙 유발 → diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/`에는 수정이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] `GARDEN_PAPER_BOARD` 크림 종이 정원 판·행맨 머리 `∪`자 파손 및 `reduced-motion` 미노출 버그 수정·WCAG 7건 실패 해소·비색각 키/슬롯 심볼**
   - **코드 근거**: `gardenRollout.ts:56, 193-218` (`GARDEN_PAPER_BOARD` 미편입 → 남보라 판 `14.06~15.06:1` 충돌), `GameHangman.tsx:311-315, 367-369` (`<circle r="18">` 원주 `113.1px` vs `len: 60` `∪`자 파손 머리 + 인라인 `strokeDashoffset`이 `:197` reduced-motion 오버라이드), `:255, 228` (`text:key-hit` `3.22:1` <4.5:1 및 비텍스트 6건 `1.00~2.25:1` <3.0:1, 특히 오답 키 `1.42~1.52:1` 미사용 키와 구분 불가·비색각 심볼 0), `:272-298` (`tone="neon"`).
   - **수정 내용**: ① `hangman`을 종이 정원 판(`GARDEN_PAPER_BOARD`)으로 전환하고 따뜻한 크림 종이 보드 + 손그림 정원 풍경/나무 교수대 SVG + `GameOverlay tone="cozy"` 적용, ② 머리 `<circle>` `strokeDasharray`/`--len`을 실제 원주 이상(예: `120` 이상 또는 `pathLength="1"`)으로 교정해 완전한 닫힌 원을 그리고, `reduced-motion`에서 인라인 `strokeDashoffset`이 파츠를 가리지 않도록 CSS 변수/클래스 캐스케이드 수정(6파츠 즉시 100% 가시), ③ 모든 텍스트 대비 **≥4.5:1**(정답 키 포함) 및 모든 비텍스트 경계/면 대비 **≥3.0:1**(보드·슬롯 밑줄·스탯 알약·기본/정답/오답 키 6건 실패 전부 해소), ④ 정답 키 `✓` 배지·오답 키 `×` + 취소선/뚜렷한 명도 대비로 비색각 구분 확보 + 6오답 진행 도트/게이지 표시.
   - **사전 가설 Ha**: `세계관` **+1** (`0 → 1`) · `읽기 쉬움` **+1** (`1 → 2`).

2. **[Hb] 1줄 컴팩트 HUD·9글자(`CHOCOLATE`) 무고아 1줄 슬롯·360/390/1440 원스크린(`V~Z`+힌트 100% 수용)·A–Z 26키 `≥44px`(`ux-audit` 0)·UX #8 2탭 확인·`reduced-motion` `+1` 무고착**
   - **코드 근거**: `GameHangman.tsx:175-178` (`float: true`로 `reduced-motion` `+1` 2개 영구 고착, `New Game` 네온 주 CTA 과강조 및 진행 중 1탭 무확인 초기화 UX #8), `:218-243` (`flex-wrap` `w-8` 고정 폭으로 `390`에서 9글자 8+1 고아 줄바꿈·`360`에서 8~9글자 58개 2줄 붕괴), `:247-270, 346` (`h-44` 그림 + `p-4`/`gap-5` 수직 높이 때문에 `360×740`에서 `V~Z` 4행 `44.5px` 및 힌트 `96.5px` 완전 절단, A–Z 26키 `h-10` = `40px` `<44px` `ux-audit` 26건 실패).
   - **수정 내용**: ① `GameShell compactHeader` + `newGameVariant="ghost"` + `float: 'above'` 적용(1줄 44px 컴팩트 HUD, `reduced-motion` `+1` 고착 2→0), ② 단어 슬롯을 반응형 폭(`flex-nowrap` + 글자 수/뷰포트 비례 슬롯 폭)으로 변경해 최대 9글자(`CHOCOLATE` 등 18개)까지 **360·390·1440 전 뷰포트 1줄 무고아** 고정, ③ 그림/패딩/간격을 수직 최적화하고 키보드 26키 전원 높이 **`min-h-11` (`44px`)** 확보(`ux-audit` `small` 26→0건, `noFeedback: []`)하면서 **`360×740`(4행 `V~Z`+힌트)·`390×844`(9글자 포함)·`1440×900` 전 해상도 첫 화면 100% 원스크린 수용**, ④ 진행 중(`state.guessed.length > 0 && state.status === 'playing'`) `New Game` 2탭 확인 추가(UX #8 해소, 2번째 탭 확정 시 기존 카드 751 규칙대로 승/패 무계산·`streak` 유지).
   - **사전 가설 Hb**: `모바일 390` **+1** (`1 → 2`) · `조작감` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`).

3. **[Hc] 완료 감상 beat·`View board`/`Show result` 복기 토글·결과 요약/다음 목표 코칭·`quietNext`·상태 동기화 하단 힌트**
   - **코드 근거**: `GameHangman.tsx:147, 272-298` (승/패 즉시 불투명 네온 오버레이가 그림·정답 단어·키보드를 가려 여운/복기 불가, `View board` 토글 부재, 결과 카드에 카테고리·오답 수(`N/6`)·다음 목표 코칭 누락, `quietNext` 미적용, 종료 후에도 `"Guess the hidden word..."` 정적 힌트 잔존, `nat-390-g1` `83.3ms` 긴 프레임 1건).
   - **수정 내용**: ① 승/패 확정 시 완성 단어·최종 일러스트를 보여주는 **600~800ms 감상 beat**(`prefers-reduced-motion: reduce`에서는 즉시) 후 결과 오버레이 표시, ② 오버레이에 `View board` / `Show result` 인라인 복기 토글(`Escape` 지원) 추가, ③ 결과 모달에 카테고리 배지 + 정답 단어 칩 + 이번 판 성적(`N/6 misses` · `Perfect solve!` 등) + 다음 목표 코칭 1줄(예: 무실수 클리어·연속 기록 목표) + `GameOverlay quietNext` 적용, ④ 하단 안내 문구를 진행 중/위기(`1 guess left`)/종료/복기 상태와 실시간 동기화.
   - **사전 가설 Hc**: `손맛` **+1** (`1 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+7** (장부 `6 → 13` 목표; `난이도 곡선` `0`은 엔진/사전·6오답 규칙 불변 경계라 유지, 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차 평균이 **같은 회차 전** 및 **이번 기준 전(`2.87 / 10`)** 둘 다 초과해야 통과; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `hangman` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (엔진·공용 셸·저장 키·카드 751 규칙·문서·e2e diff 0)**:
   - `src/lib/games/hangman/engine.ts`(`MAX_MISSES = 6`, 288항목 `WORDS`, `newGame`/`guessLetter`), 카드 751 연속 기록 규칙(도중 `New Game` 확정 시 승/패 무계산·`streak` 유지), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 줄·형식(`GameHangman.tsx:27, 95`, `best:hangman`), `recordResult` 줄(`GameHangman.tsx:89` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 변경 **0**, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트 테스트 보강 선행 (`src/components/games/GameHangman.test.tsx`)**: 기존 4개 테스트(보드 애니메이션 + 카드 751)에 `401284d` 호환 정답 테스트(초기 렌더·정답/오답 추측·승/패 및 `best:hangman`/`stats:hangman` 형식·새 저장 키 0)를 먼저 통과시킨 뒤 구현 + 2방향 오답 검사(main 호환 초록 + 새 단언 main 빨강: 머리 원주 `strokeDasharray ≥ 113.1`, `reduced-motion` `strokeDashoffset: 0` 및 `.anim-float` 0건, UX #8 2탭 확인 후에도 카드 751 규칙 유지).
3. **편집 본문 ↔ 엔진 모순 0 + R4 재판정 요청 1줄**: `pnpm build && node scripts/checks/consistency.mjs` 모순 0건, `strategyClaims.test.ts` 및 `gameStats.consistency.test.ts` 통과 확인, UI·문구가 바뀐 `/hangman` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시 *(별도 발견된 `src/lib/games/collections.ts:31-32, 85-86` 일일 보드/타이머 카피 모순 2건은 리마스터 범위 밖 편집 카피 정리로 별도 트랙 처리)*.
4. **대비·원스크린·모바일·UX·SVG 무결성 관문**: `e2e/garden-frame.spec.ts` `[b] hangman` 통과(390·1440 글자 대비 및 광고 150px) + 정원 보드·슬롯·키보드 비텍스트 대비 ≥3.0:1 & 텍스트 대비 ≥4.5:1(`key-hit` 포함) 단위 테스트 + `node scripts/ux-audit.mjs` `/hangman` `small: []`·`noFeedback: []`(A–Z 26키 전원 ≥44px) + `360×740`(4행 `V~Z`+힌트 포함)·`390×844`(9글자 `CHOCOLATE` 1줄 무고아 포함)·`1440×900` 첫 화면 100% 원스크린 수용 + 머리 완전 원형 렌더·`reduced-motion` 신체 6파츠 가시·`+1` 고착 0 + 진행 중 `New Game` 2탭 확인 + `View board` 복기 e2e.
