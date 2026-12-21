# Word Guess (`word-guess`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`2efa799566345410b41e6f65e29af4f80e8b09ba`** (`2efa799`, 측정 시점 `origin/main` head)
> 캡처 경로: `docs/team/quality/captures/word-guess/word-guess-2efa799-before-{360,390,1440}-*.png` (12장) · 계측 로그 `word-guess-2efa799-before-log.json` (전부 `?ref=qa`, `/api/**` 차단)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-22.md`)**: `word-guess`는 `12-20` 47위(`1명/1건`), `12-21` 47위(`1명/1건`), `12-22` 49위(`1명/1건`)로 관측됐으며, 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 3일 지표(`2026-12-20~22.md`) 모두 상위 10 표 밖(최저 표시 `2 view`, 결과 이벤트 미관측).
- **기준값 판정**: `n < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측 확인 (정상)**: `src/components/games/GameWordGuess.tsx:23, 189-200`에서 승/패 확정 시 `recordResult(storageKey.replace(/^best:/, ''), { won: done.status === 'won', bucket: done.guesses.length })`(`:194-197`)를 호출해 `stats:word-guess` 및 결과 비콘을 정상 기록한다(`src/lib/games/gameMeta.ts:75` 비-endless 승패형 게임이라 `recordFinish` 미호출이 규약 적합).

---

## 2. 실측 환경 및 Playwright 5판 플레이·엔진 프로브 요약 (`2efa799`, 프로덕션 `out/`)

- **자연 플레이 5판** (`Math.random`·정상 모션 그대로, `/word-guess?ref=qa`, `/api/**` 차단):

| 판 ID | 뷰포트·입력 | 모드 | 첫 준비(ms) | 추측 수 | 결과 | `best:word-guess` 저장 | `stats:word-guess` | 비-API 콘솔/페이지 오류 | 긴 프레임(>50ms) 로드/플레이 · maxPlayMs | 특수 검증 |
|---|---|---|---:|---:|---|---|---|---|---|---|
| `nat-390-g1-touch-daily-win` | `390×844` 터치 | Daily | 374 | 3 | 승리 (`cable`, 오버레이 1285ms) | `{"wins":1,"streak":1}` | `{"plays":1,"wins":1,"dist":{"3":1}}` | 0 / 0 *(차단 `/api/**` 7건 제외)* | 0(25.2ms) / 1 · 141.7ms | `best:word-guess:streak` streak=1, `daily` recorded=true, `Play Practice` 리셋 정상 |
| `nat-390-g2-touch-practice-invalid-lose` | `390×844` 터치 | Practice | 359 | 6 | 패배 (`laser`) | `{"wins":0,"streak":0}` | `{"plays":1,"wins":0,"dist":{"6":1}}` | 0 / 0 *(차단 6건)* | 0(25.0ms) / 0 · 10.4ms | `abc` 거부·백스페이스 정상, `zzzzz` `anim-shake`만 실행·보드 내 오류 텍스트 0 |
| `nat-390-g3-touch-mid-reset-ux8` | `390×844` 터치 | Practice→Daily | 354 | 2→리셋→1 | 리셋 후 Daily 승리 | `{"wins":1,"streak":1}` | `{"plays":1,"wins":1,"dist":{"1":1}}` | 0 / 0 *(차단 6건)* | 0(23.3ms) / 0 · 10.4ms | **UX #8 실패**: Practice 2수(`CRANE`,`PILOT`)에서 `New Game` 1탭 → 확인 없이 `row0=""` 즉시 초기화 |
| `nat-1440-g4-desktop-keys-daily-win` | `1440×900` 키보드 | Daily | 368 | 3 | 승리 (`cable`) | `{"wins":1,"streak":1}` | `{"plays":1,"wins":1,"dist":{"3":1}}` | 0 / 0 *(차단 10건)* | 0(11.6ms) / 0 · 16.7ms | 1수 뒤 새로고침 시 `row0="SLATE"` 정상 복원, 물리 키보드 완주 |
| `nat-1440-g5-desktop-keys-practice-lose` | `1440×900` 키보드 | Practice | 364 | 6 | 패배 | `{"wins":0,"streak":0}` | `{"plays":1,"wins":0,"dist":{"6":1}}` | 0 / 0 *(차단 7건)* | 0(25.0ms) / 0 · 17.8ms | 6수 패배 후 `Try again` 리셋 정상(`row0=""`) |

- **결정적 장면 캡처 12장** (`-det`, 고정 `Date=2026-12-22T12:00:00Z`(Daily 정답 `shady`)·`mulberry32(20261222)`(Practice 패배 정답 `alert`), 정상 모션, `scrollY = 0`):

| 파일 접미사 | 폭 | 장면 설명 |
|---|---|---|
| `360-1first` | `360×740` | 소형 모바일 최초 진입 첫 화면 (Daily 빈 보드 — 6행 7.3px 잘림, 키보드 전체 이탈) |
| `360-2play-det` | `360×740` | 소형 모바일 진행 중 (2수 `SLATE`/`DAILY` + 3행 `SHA` 입력) |
| `390-1first` | `390×844` | 모바일 터치 최초 진입 첫 화면 (Daily 빈 보드 — 키보드 2·3행 이탈) |
| `390-2play-det` | `390×844` | 모바일 터치 진행 중 (2수 `SLATE`/`DAILY` + 3행 `SHA` 입력, 초록/노랑/회색 단서) |
| `390-3win-det` | `390×844` | 모바일 Daily 승리 오버레이 (3수 `SHADY`, `Day Streak 1`, Share + Play Practice) |
| `390-4lose-det` | `390×844` | 모바일 Practice 패배 오버레이 (6수 실패, 정답 `ALERT` 공개, `Try again`) |
| `390-5invalid-or-mid-det` | `390×844` | 모바일 무효 단어 제출 직후 (`ZZZZZ` 3행 제출, 텍스트·토스트 오류 안내 0) |
| `1440-1first` | `1440×900` | 데스크톱 최초 진입 첫 화면 (Daily 빈 보드 + 키보드, 힌트 하단 33.8px 이탈) |
| `1440-2play-det` | `1440×900` | 데스크톱 진행 중 Daily (2수 `SLATE`/`DAILY` + 3행 `SHA` 입력) |
| `1440-3win-det` | `1440×900` | 데스크톱 Daily 승리 오버레이 (3수 `SHADY`, `Day Streak 1`, Share + Play Practice) |
| `1440-4lose-det` | `1440×900` | 데스크톱 Practice 패배 오버레이 (6수 실패, 정답 `ALERT` 공개) |
| `1440-5mid-det` | `1440×900` | 데스크톱 Practice 후반 진행 (4수 + 5행 `KAYA` 입력, `New Game` 2줄 접힘 확인) |

- **레이아웃·터치·대비·UX 실측 (`2efa799`)**:
  - **가로 넘침·가시 말줄임**: 360·390·1440 전 장면 `overflowX = 0`, 가시 텍스트 말줄임 `truncatedVisible = []`.
  - **첫 화면 좌표 (`scrollY = 0`, Daily 초기 상태) — 전 해상도 세로 잘림/이탈**:
    - 헤더 (`y..bottom`, `w×h`): `360` `222.5..340.5` (**`328×118`**, 3줄!) · `390` `222.5..340.5` (**`358×118`**, 3줄; Practice 시 `76px`) · `1440` `217.4..293.4` (`400×76`, 2줄, Practice `New Game` 2줄 접힘). 모드 버튼 `daily` `53.5×32`, `practice` `75.8×32`.
    - 보드 (`y..bottom`, `w×h`, 타일): `360` `352.5..747.3` (`328×394.8`, 타일 `60.8×60.8`, **6행 7.3px 잘림**) · `390` `352.5..756.9` (`336×404.4`, 타일 `62.4×62.4`) · `1440` `305.4..709.8` (`336×404.4`, 타일 `62.4×62.4`).
    - 가상 키보드 (`y..bottom`, `w×h`, 키 폭×높이):
      - `360`: `763.3..919.3` (`328×156`, **키보드 전체 179.3px 화면 밖 이탈**; `row1 29.2×48` / `row2 32.9×48` / `row3 28.0×48` / `Enter 63.8×48` / `⌫ 36.3×48`).
      - `390`: `772.9..928.9` (`358×156`, **2·3행 Enter·⌫ 포함 84.9px 화면 밖 이탈**; `row1 32.2×48` / `row2 36.2×48` / `row3 32.3×48` / `Enter 63.8×48` / `⌫ 36.3×48`).
      - `1440`: `725.8..881.8` (`384×156`, 수용; `row1 34.8×48` / `row2 39.1×48` / `row3 36.0×48` / `Enter 63.8×48` / `⌫ 36.3×48`).
    - 힌트 (`y..bottom`, `h`): `360` `931.3..971.3` (**231.3px 이탈**) · `390` `940.9..980.9` (**136.9px 이탈**) · `1440` `893.8..933.8` (**33.8px 이탈**).
    - 오버레이 패널: `390` 승 `445.7..757.7` (`376.2×312`) / 패 `443.7..717.7` (`376.2×274`); `1440` 승 `419.6..731.6` (`376.2×312`) / 패 `438.6..712.6` (`376.2×274`). 보드 높이 변화 `deltaPx = 0`.
  - **터치 타깃 (`node scripts/ux-audit.mjs` 390×844 터치) — 29개 버튼 44px 미달**:
    - `small` (**29건**): 헤더 모드 토글 `daily` (`54×32`)·`practice` (`76×32`), 가상 키보드 알파벳 26키 전원(`q..p` `32×48` ×10, `a..l` `36×48` ×9, `z..m` `32×48` ×7), `Backspace` (`36×48`). (`Enter`만 통과).
    - `noFeedback: []` (`btn-press` 존재), `zoomInputs: []`, `overflowX: 0`, `touchNone: []`.
  - **UX #8 · 중복 CTA · 피드백 · 접근성 결함**:
    - Practice 진행 중(`CRANE`, `PILOT` 2수) 상단 `New Game` 1탭(`GameWordGuess.tsx:244-247, 410`) 시 확인 없이 즉시 초기화.
    - Daily 활성 중 좌측 `[Daily|Practice]` 토글(`:358-371`)과 우측 발광 초록 `Practice` 버튼(`:411`)이 중복 노출되며 `Streak`·`Day Streak`도 중복 표기.
    - 무효 단어(`ZZZZZ`) 제출(`:263-268`) 시 `anim-shake`와 효과음만 발생하고 오류 텍스트/토스트가 없어 사유(5글자 미만 vs 사전 미등록) 불명, 현재 입력 칸 커서/포커스 표시 부재.
    - 색각 접근성: `TILE_STATE`/`:90-94`·`KEY_STATE`/`:97-101` 색상 단독 인코딩(기호·패턴 0), 타일 `aria-label` 부재(`:459-466`), 키보드 `aria-label`에 상태 미포함(`:586`).
  - **모션 줄이기 (`prefers-reduced-motion: reduce`, `390×844`)**:
    - 무효 단어 제출 시 `anim-shake` `animationName = "none"` → 시각 피드백 완전 0.
    - 승리 오버레이 지연 `205ms` 정상. 단 `GameWordGuess.tsx:406-407` `float: true`로 인해 승리 후 `Wins`/`Streak` 위 `+1` 스팬 **2개가 `animation: none` 상태로 영구 고착**(`GameShell.tsx:42-50`은 `float: 'above'`만 `reduced-motion` 스킵).
  - **대비 실측 (WCAG 2.1, `[data-garden-board]` 그라디언트 `#2e2342`→`#241c4a` 기준) — 5건 실패**:
    - 판 vs 바깥 크림 종이 `#fffaf0`: **`14.06:1` / `15.06:1`** (세계관 단절).
    - **텍스트 실패 (1건, < 4.5:1 AA)**: **`key:correct`** (`bg-green-600` `#00a63e` 위 `text-white` `#ffffff`, `14px` semibold) = **`3.22:1`** (< 4.5:1 FAIL; `tile:correct`는 `24px` bold 대형 텍스트라 `3.22:1` 3.0:1 턱걸이).
    - **비텍스트 실패 (4건, < 3.0:1)**: 빈 타일 테두리 `border-white/15` **`1.61:1 / 1.59:1`**, 오답 타일 `bg-stone-600` **`1.92:1 / 2.05:1`**, 기본 키 `bg-white/10` **`1.36:1 / 1.35:1`**, 오답 키 `bg-stone-800` **`1.04:1 / 1.03:1`** (판과 사실상 구분 불가).
    - 통과: 입력 중 테두리 `border-white/40` `3.60~3.66:1`, `tile:typing` 글자 `13.31~14.26:1`, `tile:present` `9.16:1`(판 대비 `7.66~8.20:1`), `tile:absent` 글자 `7.64:1`, `key:default` 글자 `9.78~10.60:1`, `key:present` `9.16:1`, `key:absent` 글자 `8.70:1`, `mode` `12.02:1`/`8.39:1`, `hint` `8.39~8.99:1`, 오버레이 제목(승 `7.89:1`/패 `6.77:1`)·`overlay-goal-hint`(`9.73:1`)·`overlay-next-game`(`10.06:1`).
- **엔진·사전 200시드 프로브** (`src/lib/games/wordguess/engine.ts`, `mulberry32(20261222 + seed * 7919)`):
  - `ANSWERS`: **615개** (`615/615` 고유·중복 0, `615/615` `/^[a-z]{5}$/` ASCII 5글자, `615/615` `VALID_GUESSES` 포함). 중복 글자 정답 `156개(25.4%)`, 삼중 글자 `1개("error")`.
  - `EXTRA_GUESSES`: 원본 **1,006개** / 고유 **1,005개** (`stead` `:206-207` 중복 1건), `ANSWERS` 교집합 15개, 의심 표기 2건(`aured` `:130`, `shiek` `:197`). `VALID_GUESSES` 총 **1,605개**(`measured.ts`·가이드 수치와 정확 일치).
  - 200시드 프로브: 고유 선택 정답 `167/200`, 유효 단어 `200/200 (100%)`, ASCII 5글자 `200/200 (100%)`.
  - Wordle 2-패스 중복 글자 오라클 대조: 무작위 시드 **1,200/1,200 (100%)** 일치(중복 글자 케이스 **522/522 (100%)** + 타깃 엣지 케이스 **9/9 (100%)**).
  - 2026년 365일 Daily 시드 분포: 고유 정답 `284개`, 인접일 동일 정답 1회.
- **코드 핵심 줄 번호 (`nl -ba`) 및 `registry.ts` 일치 여부**:
  - 저장: `GameRenderer.tsx:170-171` (`storageKey="best:word-guess"`), `GameWordGuess.tsx:42-54` (`readStats`, `:44` 읽기), `:173` `{wins,streak}` JSON 쓰기, `:147, 180-181, 252` (`best:word-guess:streak`), `:69-87, 148, 226, 274-281, 288` (`best:word-guess:daily`), `mergeRules.ts:62, 90, 91` (`local`/`streak`/`never`, 리더보드 미등록).
  - 계측: `GameWordGuess.tsx:23, 189-200` (`:194-197` `recordResult` 호출).
  - 규칙·UI: `engine.ts:7-8, 14-33, 59-122, 128-236, 239-241, 252-277, 280-284, 293-308, 316-325`, `GameWordGuess.tsx:90-101, 202-247, 263-268, 335-352, 354, 356-378, 382-415, 459-466, 475-495, 498-561, 566-594`, `gardenRollout.ts:35` (배치 `a`, `GARDEN_PAPER_BOARD` `:205-227` 미포함).
  - `registry.ts:439-463` · `gameIntros.ts:35-36` · `objectives.ts:12` · `measured.ts:215-225` ↔ 실제 코드 **규칙 모순 0건**. 경미 불일치 1건: `gameMeta.ts:75`가 `controls: ['type']`만 기재해 `GOAL` 배지에 키보드 아이콘(`⌨️`)만 표시됨(실제 터치 QWERTY 및 `registry.ts:461`·`gameIntros.ts:36` 터치 안내와 불일치; `GameWordGuess.tsx:354` 힌트도 터치·회색 설명 누락).
- **자동 게이트 현황 (`2efa799`)**:
  - `e2e/garden-frame.spec.ts` `[a] word-guess`: **통과** (단 초기 상태 기준이라 제출 후 `key:correct` `3.22:1` 미검출).
  - `e2e/smoke.spec.ts` `word-guess`: **통과** · `node scripts/checks/consistency.mjs`: **모순 0건** (118쪽 중 모순 0·미연결 0).
  - `vitest`: `wordguess/engine.test.ts` (31), `GameWordGuess.test.tsx` (10), `gameStats.consistency.test.ts` (110), `strategyClaims.test.ts` (32) → **183/183 통과**.
  - 빌드 ESLint 경고: `GameWordGuess.tsx`·`wordguess/engine.ts` **0건**.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`wg-blind-1-1222`, `wg-blind-2-1222`, `wg-blind-3-1222`)에게 **익명 PNG 12장과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 첫 10초 | 조작감 | 손맛 | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `wg-blind-1-1222` | **3.8** | 1 | 1 | 1 | 2 | 1 | 2 | 0 | 1 | 9 |
| `wg-blind-2-1222` | **3.6** | 1 | 1 | 1 | 2 | 1 | 1 | 0 | 1 | 8 |
| `wg-blind-3-1222` | **3.8** | 1 | 1 | 1 | 2 | 1 | 2 | 0 | 1 | 9 |
| **집계** | **평균 3.73 (표기 3.7)** · **편차 0.2 ≤ 2.0 (판독 확정)** | 중앙값 1 | 1 | 1 | 2 | 1 | 2 | **만장일치 0** | 1 | **중앙값 9** |

- **3인 만장일치 핵심 시각·경험 결함**:
  1. **[치명] 모바일 원스크린 붕괴 (`모바일 390` 3/3 만장일치 `0/3`)**: 3줄 118px 헤더로 인해 `390×844`에서 가상 키보드 2~3행(Enter·⌫ 포함)이 `84.9px` 화면 밖으로 이탈하고, `360×740`에서는 보드 6행 `7.3px` 잘림 + 키보드 전체가 화면 밖으로 이탈(`1440×900` 최하단 안내문 `33.8px` 잘림 포함).
  2. **[치명] 헤더 중복·혼선 및 무확인 리셋**: Daily 활성 중 발광 초록 `Practice` 버튼이 `[Daily|Practice]` 토글과 중복 노출되고 `Streak`/`Day Streak`이 혼선을 주며, Practice에서 `New Game` 버튼이 2줄로 깨지고 진행 중 1탭 무확인 초기화(UX #8) 발생.
  3. **[우선] 무효 단어 피드백·입력 커서·색각 접근성 전무**: 무효 단어(`ZZZZZ`) 제출 시 텍스트·시각 경고 0, 현재 입력 칸 커서/포커스 표시 부재, 색각 비색상 심볼 및 타일/키 상태 `aria-label` 0.
  4. **[우선] 소거 키 대비 부족·WCAG 5건 실패·29개 `<44px`·`reduced-motion` 고착**: 키보드 소거(`absent`) 키가 보드 바탕과 `1.03~1.04:1`로 구분 불가, `key:correct` 14px `3.22:1`(<4.5:1) 등 WCAG 5건 실패, `ux-audit` 29개 버튼 `<44px`, `reduced-motion` `+1` 영구 고착.
  5. **[우선] 세계관 충돌 및 결과 복기 부재**: 크림 노을 정원 셸 vs 남보라 네온 다크 박스(`14.06~15.06:1`) 충돌, 결과 모달에 `View board` 복기·승리 시 정답 단어 재표시·1~6회 추측 요약/이모지 공유 그리드 미리보기 누락.
- **정지 캡처 한계 메모 (3인 공통)**: 실제 320ms/220ms 타일 플립 리듬, WebAudio 4종 효과음, 터치 입력 지연, 615/1,605 사전·중복 글자 판정 정확도는 정지 이미지 한계로 보류.

---

## 4. 장부 8항목 기준 채점 — 총합 `9 / 24`

> ※ 장부 8항목 총합 `9 / 24`는 블라인드 8축 중앙값 합계(`9 / 24`)와 동일하며, 실측 근거에 따라 두 축을 상호 보정했다(`읽기 쉬움`: 실측 WCAG 실패 5건·색각/ARIA 0으로 블라인드 `2 → 1`, `난이도 곡선`: 200시드 1,200/1,200 2-패스 판정·Daily/Practice 실측 확인으로 블라인드 보류 `1 → 2`).

| 항목 | 점수 | 수치·캡처·코드 근거 (`2efa799`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `354~374ms`·GOAL/6×5 격자 자체는 명료하나, `360`/`390` 첫 화면에서 가상 키보드가 이탈해 즉시 플레이 불가, Daily 활성 중 `Practice` 버튼 중복(`GameWordGuess.tsx:358-371, 411`)·`Streak`/`Day Streak` 혼선·`GOAL` 키보드 전용 아이콘 `⌨️`(`gameMeta.ts:75`) (블라인드 `1`). |
| 2. 조작감 | **1** | 물리/가상 키보드 입력·`noFeedback: []` 동작. 치명 감점: **`ux-audit` 44px 미달 29건**(`daily`/`practice` `32px`, 알파벳 26키 `32~36×48`, `Backspace` `36×48`), Practice 진행 중 `New Game` 1탭 무확인 초기화(UX #8, `:244-247`), 무효 단어 텍스트 안내 0(`:263-268`), 현재 입력 칸 커서 표시 0 (블라인드 `1`). |
| 3. 손맛 | **1** | 320ms/220ms 스태거 플립·WebAudio 4종(`flip`/`error`/`win`/`lose`)·`anim-pop`/`anim-shake` 존재. 감점: 무효 단어 `reduced-motion` 시각 피드백 완전 0, `reduced-motion` `Wins`/`Streak` `+1` 2개 영구 고착(`:406-407`), 모바일 터치 승리 시 `141.7ms` 긴 프레임 1건, 승/패 즉시 불투명 네온 오버레이가 보드를 가려 복기·여운 차단 (블라인드 `1`). |
| 4. 읽기 쉬움 | **1** | `garden-frame` 초기 글자 대비 통과. 그러나 실측에서 **WCAG 5건 실패**(`key:correct` 14px `3.22:1 < 4.5:1`, 빈 타일 `1.59~1.61:1`·오답 타일 `1.92~2.05:1`·기본 키 `1.35~1.36:1`·소거 키 `1.03~1.04:1` 전부 `< 3.0:1`), 색각 비색상 심볼 0(`:90-101`), 타일/키 상태 `aria-label` 0(`:459-466, 586`), 무효 단어 텍스트 0, `Streak`/`Day Streak` 중복 (블라인드 정지 캡처 `2` → 실측 보정 `1`). |
| 5. 난이도 곡선 | **2** | 200시드 프로브 `ANSWERS` 615(중복 글자 25.4%)·`VALID_GUESSES` 1,605·Wordle 2-패스 중복 판정 **1,200/1,200 (100%)** + 타깃 9/9 일치, 1일 1판 공유 Daily + 무제한 Practice 구조 견고. 감점: 소형 1,605 사전 특성상 일상어 일부 미포함·하드모드/단계 부재(엔진 사전 변경은 범위 밖; 블라인드 정지 캡처 보류 `1` → 실측 보정 `2`). |
| 6. 다시 하고 싶음 | **2** | `best:word-guess` + `best:word-guess:streak` + `best:word-guess:daily`(새로고침 복원) + `recordResult`(`stats:word-guess` 1~6회 분포) + `DailyShareButton` 완비. 감점: 결과 모달에 `View board` 복기·승리 시 정답 단어 재표시·1~6회 요약/이모지 공유 그리드 미리보기·다음 목표 코칭 부재, `quietNext` 미적용 (블라인드 `2`). |
| 7. 모바일 390 | **0** | **3인 만장일치 `0/3`**: 3줄 `118px` 헤더로 인해 `390×844`에서 가상 키보드 2~3행(Enter·⌫ 포함) `84.9px` 이탈(`bottom 928.9 > 844`), `360×740`에서 보드 6행 `7.3px` 잘림 + 키보드 전체 `179.3px` 이탈(`bottom 919.3 > 740`), `ux-audit` 29개 버튼 `<44px`, `1440×900`도 힌트 `33.8px` 이탈·Practice `New Game` 2줄 접힘 (블라인드 `0`). |
| 8. 세계관 | **1** | R7a 크림 노을 정원 바깥 틀(`#fffaf0`) 안에 남보라 네온 다크 박스(`#2e2342`→`#241c4a`, `14.06~15.06:1`) + 원색 Tailwind 타일(`bg-green-600`/`bg-yellow-500`) + `GameOverlay tone="neon"`(`:498-561`) + OS 이모지(`⌨️`/`🔊`)가 정면 충돌 (블라인드 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, 모두 엔진·저장 키·공용 셸 밖)

> **무침범 확인**: `src/lib/games/wordguess/engine.ts`(2-패스 중복 글자 판정·615/1,605 단어 풀·`dailySeed`/`mulberry32`), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키(`GameWordGuess.tsx:44, 71, 83, 147-148, 173, 180-181`, `best:word-guess` / `:streak` / `:daily`), `recordResult`(`:194-197`), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/`에는 수정이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] 크림 정원 타일 보드 리디자인·WCAG 전 항목 통과(≥4.5:1/≥3:1)·색각 비색상 심볼·소거 키 디밍·입력 커서/타일 ARIA**
   - **코드 근거**: `gardenRollout.ts:35, 205-227` (`GARDEN_PAPER_BOARD` 미편입 → 남보라 판 `14.06~15.06:1` 충돌), `GameWordGuess.tsx:90-101` (`key:correct` 14px `3.22:1 < 4.5:1`, 빈 타일 `1.59~1.61:1`·오답 타일 `1.92~2.05:1`·기본 키 `1.35~1.36:1`·소거 키 `1.03~1.04:1` 전부 `< 3.0:1`, 색각 심볼 0), `:459-466, 586` (현재 입력 칸 커서 0, 타일·키 상태 `aria-label` 0), `:498-561` (`tone="neon"`).
   - **수정 내용**: ① `word-guess`를 종이 정원 판(`GARDEN_PAPER_BOARD`)으로 전환하고 크림 정원 타일/키보드 팔레트 + `GameOverlay tone="cozy"` 적용, ② 모든 타일·키 텍스트 대비 **≥4.5:1**(초록 `correct` 키 포함) 및 모든 비텍스트 경계/면 대비 **≥3.0:1** 확보, ③ 타일과 키보드에 색각 비색상 심볼(`✓`/`○`/`×` 또는 고대비 모서리 표식) 및 소거(`absent`) 키 뚜렷한 디밍(취소선/낮은 명도+명확한 경계) 추가, ④ 현재 입력 칸 활성 커서/포커스 링 + 타일·키 상태 `aria-label`(예: `S, correct`) 부여.
   - **사전 가설 Ha**: `세계관` **+1** (`1 → 2`) · `읽기 쉬움` **+1** (`1 → 2`).

2. **[Hb] 1줄 컴팩트 HUD·중복 Practice 제거·360/390/1440 원스크린 보드+키보드 100% 수용·키보드 높이 ≥44px·UX #8 2탭 확인·무효 단어 토스트·`reduced-motion` `+1` 무고착**
   - **코드 근거**: `GameWordGuess.tsx:356-378, 404-415` (3줄 `118px` 헤더, Daily 활성 중 `Practice` 버튼 중복, `Streak`/`Day Streak` 중복, Practice `New Game` 2줄 접힘, `float: true`로 `reduced-motion` `+1` 2개 영구 고착), `:426-495, 566-594` (`360` 보드 6행 잘림+키보드 전체 이탈, `390` 키보드 2·3행 `84.9px` 이탈, `1440` 힌트 `33.8px` 이탈, `daily`/`practice` 높이 `32px`·`Backspace` 폭 `36px`), `:244-247` (Practice 진행 중 `New Game` 무확인 초기화 UX #8), `:263-268` (무효 단어 텍스트 안내 0), `:354` (모바일 터치/회색 안내 누락), `gameMeta.ts:75` (`controls: ['type']` 단일 표기).
   - **수정 내용**: ① `GameShell compactHeader` + `float: 'above'` 적용 및 중복 `Practice` CTA/`Streak` 표기 정리로 1줄 컴팩트 HUD 구축(모드 토글 `min-h-11`, `reduced-motion` `+1` 고착 0), ② 반응형 타일·간격·키보드 패딩 조정으로 **`360×740`·`390×844`·`1440×900` 전 해상도 첫 화면에 헤더+보드+QWERTY 키보드(키 높이 ≥44px, `Backspace`/`Enter` ≥44px)+힌트 100% 수용**, ③ Practice 진행 중(`state.guesses.length > 0 && state.status === 'playing'`) `New Game` 2탭 확인(UX #8) + `newGameVariant="ghost"`, ④ 무효 단어/5글자 미만 제출 시 인라인 상태 토스트(`"Not enough letters"` / `"Not in word list"`, `role="status"` — `reduced-motion`에서도 즉시 가독), ⑤ 하단 힌트 터치/키보드·회색 의미 병기.
   - **사전 가설 Hb**: `모바일 390` **+1** (`0 → 1`) · `조작감` **+1** (`1 → 2`).

3. **[Hc] `View board` 복기·승/패 정답 단어 & 이모지 그리드 미리보기·다음 목표 코칭·타일 플립/입력 촉감 보강**
   - **코드 근거**: `GameWordGuess.tsx:498-561` (승/패 오버레이가 보드를 가리며 `View board` 복기 토글 부재, 승리 모달에 정답 단어 재표시·1~6회 추측 요약/이모지 그리드 미리보기·다음 목표 코칭 누락, `quietNext` 미적용), `:430-469` (타이핑/플립/승리 행 리듬 촉감 단조, `141.7ms` 스파이크 완화 여지).
   - **수정 내용**: ① 승/패 오버레이에 `View board` / `Show result` 복기 토글 추가(완료 6행 전체 감상), ② 승/패 모달 모두에 정답 단어 칩 + 이번 판 1~6회 결과 이모지/색상+기호 미니 그리드 미리보기(Daily 공유 카드와 일관) + 다음 목표 코칭 1줄(`New best` / `Par 4` / 연속 기록 목표) 표시, ③ `GameOverlay quietNext` 적용으로 주 재도전·공유 CTA 위계 집중, ④ 입력 팝·플립 스태거·승리 행 웨이브 촉감 보강(`reduced-motion` 즉시 전환).
   - **사전 가설 Hc**: `다시 하고 싶음` **+1** (`2 → 3`) · `손맛` **+1** (`1 → 2`).

- **가설 총 Δ**: **+6** (장부 `9 → 15` 목표; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차 평균이 **같은 회차 전** 및 **이번 기준 전(`3.73 / 10`)** 둘 다 초과해야 통과; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `word-guess` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (엔진·공용 셸·저장 키·문서·e2e diff 0)**: `src/lib/games/wordguess/engine.ts`(2-패스 판정·615/1,605 단어 풀·일일 시드), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키(`localStorage` 줄·형식: `GameWordGuess.tsx:44, 71, 83, 147-148, 173, 180-181`), `recordResult` 줄(`GameWordGuess.tsx:194-197`, `recordFinish` 미사용), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 변경 **0**, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트 테스트 보강 선행 (`src/components/games/GameWordGuess.test.tsx`)**: 기존 10개 Daily 무결성 테스트에 `2efa799` 호환 정답 테스트(초기 렌더·유효/무효 입력·승/패 및 `best:word-guess`/`best:word-guess:streak`/`best:word-guess:daily`/`stats:word-guess` 형식·새 저장 키 0)를 먼저 통과시킨 뒤 구현 + 2방향 오답 검사(main 호환 초록 + 새 단언 main 빨강).
3. **편집 본문 ↔ 엔진 모순 0 + R4 재판정 요청 1줄**: `pnpm build && node scripts/checks/consistency.mjs` 모순 0건, `strategyClaims.test.ts` 및 `gameStats.consistency.test.ts` 통과 확인, UI·문구가 바뀐 `/word-guess` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·원스크린·모바일·UX 관문**: `e2e/garden-frame.spec.ts` `[a] word-guess` 통과(390·1440 글자 대비 및 광고 150px) + 판/타일/키보드 비텍스트 대비 ≥3.0:1 & 텍스트 대비 ≥4.5:1(`key:correct` 14px 포함) 단위 테스트 + `360×740`·`390×844`·`1440×900` 첫 화면 보드+키보드 100% 원스크린 수용(키 높이 ≥44px, `daily`/`practice`/`Backspace` ≥44px) + Practice 진행 중 `New Game` 2탭 확인 + 무효 단어 토스트 + `reduced-motion` `+1` 고착 0.
