# Code Breaker / Mastermind (`mastermind`) PR #930 사후 이중 블라인드 X/Y 채점 및 장부 실측 Δ 확정

> 단계: 사후 검증 문서 전용 PR (게임 코드·엔진·`RULES.md`·`package.json` 변경 **0**) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 리마스터 구현 PR: **PR #930** (`feae4d31d0f4dd3ff2bae571274a4d856c0d0489`, `feae4d3`)
> After 실측·캡처 기준 SHA: **`feae4d31d0f4dd3ff2bae571274a4d856c0d0489`** (`feae4d3`, PR #930 머지 커밋)
> Before 비교 기준 SHA: **`d9f74c64d9cfef43ac4e4e1df5bfff592e9f034c`** (`d9f74c6`, PR #929, [기준 채점 보고서](mastermind-baseline-2026-12-22.md))
> 캡처 경로: `docs/team/quality/captures/mastermind/mastermind-feae4d3-after-{360,390,1440}-*.png` (12장) · 계측 로그 `docs/team/quality/captures/mastermind/mastermind-feae4d3-after-log.json` (전부 프로덕션 `out/`, `/mastermind?ref=qa`, `/api/**`·`/s/**` 차단)

---

## 1. Before (`d9f74c6`) vs After (`feae4d3`, PR #930) 실측 비교

프로덕션 정적 빌드(`pnpm build` → `out/`, 325/325 정적 페이지)를 로컬 정적 서버로 띄우고 Before(`d9f74c6`)와 동일한 1:1 조건(`360×740`·`360×780`·`390×844` 터치 `dpr=2`, `1440×900` 데스크톱 `dpr=1`, 정상 모션 + `390` `prefers-reduced-motion: reduce`, 고정 시드 `mulberry32(20261222)` · `Date=2026-12-22T12:00:00Z`, `scrollY = 0`, `/mastermind?ref=qa`, `/api/**`·`/s/**` 차단, 결정론 정답 `[5, 5, 4, 4]`)에서 100% 헤드리스 Playwright로 실측·캡처했다. 결정적 12장면의 해상도(`720×1480`·`720×1560`·`780×1688`·`1440×900`)·상태·시나리오는 Before 12장과 1:1로 동일하다.

### 1-1. 레이아웃·터치·조작·대비·색각·접근성·오버레이 쉴드·자동 게이트 실측

| 항목 | Before (`d9f74c6`) | After (`feae4d3`, PR #930) | 변화·판정 |
|---|---|---|---|
| **정원 종이 판 · 6색 색각 이중 부호화 · Machado 2009 CVD** | `GARDEN_PAPER_BOARD` 미편입 남보라 네온 판(`14.06:1`), 순수 원형 그라디언트(`hasVisualDualCoding: false`, SVG/숫자 0), Machado CVD 제1색맹 `Magenta/Violet` 거리 `4.0`·제2색맹 `Lime/Amber` `36.4`, 행 번호·중복 규칙 고지 부재 | **`GARDEN_PAPER_BOARD` 크림 종이 정원 판(`1.08:1`, `#fffaf0` vs `#fff0de`) + `mastermind/garden.ts` 토큰, 6색 전부 고유 기하 SVG 심볼(`circle`/`triangle`/`square`/`diamond`/`star`/`cross`) + 가시 숫자 `1–6`(+ 데스크톱 이름 `Berry`/`Marigold`/`Sage`/`Sky`/`Plum`/`Coral`) 이중 부호화(`hasVisualDualCoding: true`, `uniqueShapeCount: 6`, 잉크 대비 `≥ 5.49:1`, 테두리 대 종이 `≥ 9.28:1`), Machado 2009 최소 CIE76 ΔE 제1색맹 `17.74`(`Berry vs Sage`, RGB `53.4`)·제2색맹 `15.53`(`Berry vs Sage`, RGB `25.1`)·제3색맹 `23.51`(`Berry vs Coral`, RGB `104.5`), `#1..#10` 번호 행·1:1 범례↔보드 핀·`Duplicates ON`/`No duplicates` 배지** | **세계관·색각 접근성 전면 해소** |
| **4뷰포트 원스크린 · 폴드 클리핑 · 조기 승/패 보드 신장** | 9턴(`Left 1`) 폴드 초과 `360×740` **`+210.5px`**(팔레트 `+129.5px`)·`360×780` **`+170.5px`**·`390×844` **`+106.5px`**(팔레트 `+25.5px`)·`1440×900` **`+45.4px`**, 1수 조기 승리 `seatStretchPx: +174px`(모바일)/`+154px`(데스크톱), 10회 패배 `-14px`, 데스크톱 `384px` 단일 컬럼(좌우 50%+ 암흑 공백) | **4뷰포트(`360×740`·`360×780`·`390×844`·`1440×900`) 초기·5턴·9턴·10턴 패배·1수 조기 승리 전 구간 `overflowX: 0px`, 폴드 클리핑(`gardenBoard`/`board`/`palette`/`toolbar`/`hint`/`overlayPanel`) 전부 `0px`, `boardStretchPx: 0px`·`seatStretchPx: 0px`·`gardenStretchPx: 0px`·`overlayPanelInternalOverflowPx: 0px`, 1행 `44px` HUD(`hudRows: 1`), `1440×900` 2열 균형 배치(좌 `388×484` 보드 + 우 난이도/규칙·범례/6색 팔레트/도구바/단축키 카드)** *(단, 초기 로드 시 `loadingBox.ts` 구 높이 `252px` 잔존으로 ~500ms 하단 클리핑 및 로드 `CLS 0.0593~0.0963` 발생 — 1-2·4절 정직 기록)* | **전 구간 0px 폴드 클리핑·0px 보드 신장 달성 (로드 CLS 1건 후속 과제)** |
| **`ux-audit` (`390×844` 터치) · 타깃 크기 · 기기별 카피 분기** | `smallTotal: 6`(초기, 팔레트 `36×36`)·`10`(드래프트, `32×32`+`36×36`)·`6`(승리 모달), `Guess 74×36`·모달 CTA `36px`, `GOAL` 영국식 `four-colour` vs 힌트 미국식 `color` 혼용 | **전 5상태(`initial`·`draftFilled`·`confirmBarOpen`·`winModal`·`loseModal`) `smallTotal: 0`, `overflowX: 0`, `noFeedback: []`, `zoomInputs: []`, `touchNone: []`, 전 버튼 `≥44px`(390 기준 팔레트 `54.7×44`·슬롯 `44×44`·`Undo`/`Clear` `101.8×44`·`Guess` `142.5×44`·난이도 `114.7×44`·`New` `48×44`·모달 CTA `100.4×44`), `objectives.ts` `"4-color"` 통일, 모바일 가시 힌트 `Click`/`Space` `0건`, 데스크톱 `Tap` `0건`** | **터치 타깃 6~10→0 · 철자/카피 분기 0오류** |
| **조작·키보드·포커스·ARIA·UX #8·난이도 3단계** | 인라인 `boxShadow`가 `focus-visible` 링 `0px` 파괴, 전역 단축키·`Undo`/`Clear`·제자리 슬롯 교체·난이도 선택 부재, UX #8 1탭 무확인 초기화(`rows 3→0`), 종료 모달 뒤 팔레트 `tabbable: 6` 방치 | **`:focus-visible` `3px solid rgb(179, 67, 31)`(`outlineOffset: 2px`) 복구, 전역 키보드 `1–6`/`Backspace`/`Escape`/`Enter` + 수정자(`Ctrl+1`/`Alt+2` 차단) 가드, `Undo`/`Clear`·제자리 슬롯 교체(`[0,5,2,3]` 좌측 당김 0), UX #8 `New`/난이도 2탭 인라인 확인 바(`rows 3→3` 보존), `Starter`(중복 금지·10턴)/`Classic`(중복 허용·10턴)/`Master`(중복 허용·8턴) 3단계 + 승리 등급·정답 코드 공개·`Try Master` 승격 CTA, `aria-live="polite"` 및 모달 뒤 팔레트 6·슬롯 4·난이도 3 잠금(`disabled`/`tabIndex=-1`)** | **조작·접근성·난이도 곡선 전면 해소** |
| **DOM WCAG 2.1 대비 (`390×844`·`1440×900` 8상태) & 모션/오디오** | 텍스트 **1종 실패**(`Guess` 비활성 `2.00:1`), 비텍스트 **15쌍 실패**(`1.00~2.56:1`), `reduced-motion` 콘페티 `0px`, `AudioContext` `1/1 close` | **텍스트 274건 `0실패`(최솟값 `5.11:1` `mastermind-play-again-btn` `#fff3dc` on `#b3431f`), 비텍스트 145건 `0실패`(최솟값 `4.04:1` `pin-misplaced-stroke-vs-container` `#b3431f` on `#ead9b7`), `reduced-motion` `boardAnimName: "none"`·`draftPegAnimName: "none"`·콘페티 `0px`, SPA 언마운트 `AudioContext` `1/1 close`(`leaked: 0`)** | **WCAG 텍스트 1→0 · 비텍스트 15→0 완전 해소** |
| **오버레이 400ms `pointer-events-none` 쉴드 & 모바일 고스트클릭** | 미적용 | **`[role="alertdialog"]` 오픈 직후 `pointer-events: "auto"`(400ms `pointer-events-none` 쉴드 미적용) — `Play again`/`Try Master`는 JS `POINTER_COMPAT_CLICK_MS`(500ms) 가드로 `34ms` 클릭 차단·`550ms` 후 정상 동작하나, 공용 `GameOverlay` 내 `overlay-next-game` 링크는 400ms/500ms 가드가 없어 `44ms` 탭 시 `/fence-garden`으로 즉시 이탈함(단, `Guess` 버튼은 `onClick` 제출·단일/더블탭 좌표가 비클릭 백드롭 `DIV` 위에 놓여 `Guess` 단/더블탭 고스트클릭 자체는 0건, 단일 페그 터치 탭 `1개` 정상 등록)** | **실측 한계 1건 정직 보고 (별도 S-폴리시 PR 진행 중)** |
| **자동 게이트 (`typecheck`·`lint`·`check:docs`·`vitest`·`pr-guard`)** | `GameMastermind.tsx:6` `MAX_GUESSES` 미사용 ESLint 경고 잔존, `GameMastermind.test.tsx` 부재 | **`pnpm build` 경고 0(`MAX_GUESSES` 해소), `pnpm typecheck` · `pnpm lint` · `pnpm check:docs` · `vitest run scripts/metrics-unscored-rank.test.mjs` 통과, `pr-guard` `classifyHighRisk === []`** | **전항 통과** |

### 1-2. 자연 플레이 3판 실측 (`feae4d3`, 프로덕션 `out/`, `/mastermind?ref=qa`, `/api/**`·`/s/**` 차단)

| 판 ID | 뷰포트·입력 | 첫 준비(ms) | 실측 시나리오 | `best:mastermind` / `stats:mastermind` | `/api/hit` 이벤트 | 비-API 콘솔/페이지 오류 | 특수 검증 |
|---|---|---:|---|---|---|---|---|
| `nat-390-g1-touch-win-reload-win2` | `390×844` 터치 | 360 | 자연 추리 7수 완주 → 새로고침 복원(`Left 10 · Wins 1 · Best 7`, 이력 `0`) → 2판째 2수 완주 | `{"wins":1}` (`dist:{"7":1}`) → 리로드 복원 → `{"wins":2}` / `{"plays":2,"wins":2,"dist":{"2":1,"7":1}}` | `pageview, view, next_seen, win, next_show, dwell×2, pageview, view, next_seen, win, next_show` | 0 / 0 | `best:mastermind` `{wins}` 누적·리로드 복원, `stats:mastermind` 분포 기반 `Best` 산출 및 `'win'` 비콘 정상 |
| `nat-390-g2-touch-ux8-mute-lose-reload` | `390×844` 터치 | 345 | 3수 진행 중 `New` 1탭(UX #8 확인 바 노출·3행/`Left 7` 보존) → `Cancel` → Mute 토글 → 10회 오답 패배(`Out of guesses`, 정답 4페그 공개) → 리로드 복원(`Left 10 · Wins 0 · Best —`) | `null` (패배 시 `best` 미증가) / `{"plays":1,"wins":0,"dist":{"10":1}}` | `pageview, view, next_seen, lose, next_show, dwell×2, pageview, view, next_seen` | 0 / 0 | **UX #8 PASS**(`confirmBarVisible: true`, `rowsAfter1TapReset: 3`, `immediateResetWithoutConfirm: false`), 패배 모달 `revealCount: 4` 및 `'lose'` 비콘 정상 |
| `nat-1440-g3-desktop-win-reload` | `1440×900` 키보드(`1–6`+`Enter`) | 349 | 키보드 전용 자연 추리 4수 완주 → 새로고침 복원(`Left 10 · Wins 1 · Best 4`) | `{"wins":1}` / `{"plays":1,"wins":1,"dist":{"4":1}}` | `pageview, view, next_seen, win, next_show, dwell×2, pageview, view, next_seen` | 0 / 0 | 데스크톱 키보드 전용 완주·저장·리로드 복원 정상 |

- **불변 경계 확인**: 자연 플레이 3판 전 판 비-API 콘솔·페이지 오류 **0/0**, 기존 저장 키(`best:mastermind` `{wins}`, `stats:mastermind`) 및 `src/lib/games/mastermind/engine.ts`·`GameShell.tsx`·`GameOverlay.tsx` 불변, 새 `localStorage` 키 **0개**다.
- **1단계 실측 정직 보고 2건 (축소 없이 기록)**:
  1. **`src/lib/games/loadingBox.ts:45` 구형 높이(`252px`) 잔존으로 초기 ~500ms 하단 반잘림 및 로드 CLS 발생**: `loadingBox.ts`의 `mastermind` 항목이 리마스터 이전 높이(`{ m: 252, d: 252 }`)로 남아 있어, `useHoldSlot`이 하이드레이션 직후 ~500ms 동안 컨테이너를 `max-height: 276px; overflow: clip`으로 고정했다가 실제 높이(`360px`: `546.8px`, `390px`: `570.8px`, `1440px`: `597.5px`)로 해제하며 로드 시점 CLS(`360×740: 0.0759`, `360×780: 0.0791`, `390×844: 0.0963`, `1440×900: 0.0593`)가 발생한다(플레이 1~10턴·승/패 전환 중 추가 CLS는 `0`).
  2. **`GameOverlay` 래퍼 400ms `pointer-events-none` 쉴드 부재 (`44ms` 시점 `overlay-next-game` 이탈)**: `[role="alertdialog"]` 오픈 직후 `pointer-events`가 `"auto"`로 열려 있으며, `Play again`·`Try Master` 버튼 자체의 500ms JS 가드(`POINTER_COMPAT_CLICK_MS`, `34ms` 차단·`550ms` 후 정상 동작)와 `Guess` 버튼의 `onClick` 단일/더블탭(`urlAfterSingleGuessTap: "/mastermind"`, `rapidDoubleTapGuessUrl: "/mastermind"`, `Guess` 좌표 아래 비클릭 백드롭 `DIV`)은 무오류이나, 공용 `GameOverlay` 내 `overlay-next-game` 링크는 쉴드가 없어 `44ms` 시점 직접 탭 시 `/fence-garden`으로 즉시 이탈한다 — 별도 S-폴리시 PR로 후속 수정이 진행 중이다.

### 1-3. 결정적 장면 캡처 12장 (Before `d9f74c6` 12장면과 1:1 대응)

| 번호 (`01`~`12`) | 파일 접미사 (`mastermind-feae4d3-after-*.png`) | 뷰포트 (PNG 픽셀) | 바이트 (청크) | 보드 · 정원 카드 · 헤더 · 폴드 초과 | 장면 요약 (`scrollY=0`, `overflowX=0`, `hudRows=1`, 정답 `[5,5,4,4]`) |
|---:|---|---|---:|---|---|
| `01` | `360-1first` | `360×740` (`720×1480`) | `151,439` (`IHDR/IDAT/IEND`) | 보드 `328×281.8` · 카드 `360×546.8` · 헤더 `328×44` · **`0px`** | 소형 모바일 첫 화면 (`Left 10 · Wins 0 · Best —`, 정원 종이 판·난이도 3단·`Duplicates ON`·1:1 핀 범례·6색 이중 부호화 페그·`Undo`/`Clear`/`Guess`) |
| `02` | `360-2midplay-det` | `360×780` (`720×1560`) | `173,802` (`IHDR/IDAT/IEND`) | 보드 `328×281.8` · 카드 `360×546.8` · 헤더 `328×44` · **`0px`** | 소형 모바일 중반 (4회 추측 + 3개 드래프트 페그, 고정 높이 보드 `0px` 신장·`#3` 상단 스크롤 경계 클리핑은 4절 잔존 약점 참고) |
| `03` | `390-1first` | `390×844` (`780×1688`) | `182,897` (`IHDR/IDAT/IEND`) | 보드 `358×305.8` · 카드 `390×570.8` · 헤더 `358×44` · **`0px`** | 모바일 390 첫 화면 (`GOAL` `"4-color"` 통일, 1행 `44px` HUD, 전 타깃 `≥44px`, 모바일 `Tap` 힌트 1화면 완결) |
| `04` | `390-2draft-det` | `390×844` (`780×1688`) | `198,333` (`IHDR/IDAT/IEND`) | 보드 `358×305.8` · 카드 `390×570.8` · 헤더 `358×44` · **`0px`** | 모바일 390 4페그 입력 완료 (`4/4`, 테라코타 `Guess` 활성·`Undo`/`Clear` 활성·`ux-audit small: 0`, 4번 슬롯 활성 링 잔존은 4절 참고) |
| `05` | `390-3midfeedback-det` | `390×844` (`780×1688`) | `197,918` (`IHDR/IDAT/IEND`) | 보드 `358×305.8` · 카드 `390×570.8` · 헤더 `358×44` · **`0px`** | 모바일 390 중반 5회 혼합 피드백 + 2페그 드래프트 (`#4`~`#7` 가시, 에스프레소 체크 정확 핀·테라코타 링 색만 일치 핀 1:1 일치) |
| `06` | `390-4lastguess-det` | `390×844` (`780×1688`) | `205,942` (`IHDR/IDAT/IEND`) | 보드 `358×305.8` · 카드 `390×570.8` · 헤더 `358×44` · **`0px`** | 모바일 390 9회 추측(`Left 1` 고대비 적색 경고 칩) — Before `+106.5px`(팔레트 반잘림 `+25.5px`) → **`0px`** 완전 해소 |
| `07` | `390-5win-det` | `390×844` (`780×1688`) | `223,238` (`IHDR/IDAT/IEND`) | 보드 `358×305.8` (**`boardStretchPx: 0px`**) · 카드 `390×570.8` · **`0px`** | 모바일 390 `Code cracked!` 승리 모달 (3회 해결·`★ Genius · 1–3 tries`·`New best!`·이중 부호화 정답 4페그 공개·`Play again`/`Try Master` `44px`·콘페티 수납) |
| `08` | `390-6lose-det` | `390×844` (`780×1688`) | `213,006` (`IHDR/IDAT/IEND`) | 보드 `358×305.8` (**`boardStretchPx: 0px`**) · 카드 `390×570.8` · **`0px`** | 모바일 390 `Out of guesses` 패배 모달 (10회 종료·이중 부호화 정답 4페그 공개·마지막 추측 요약·`Play again` `44px`·폴드 초과 `0px`) |
| `09` | `390-7reduced-det` | `390×844` (`780×1688`) | `218,187` (`IHDR/IDAT/IEND`) | 보드 `358×305.8` (**`boardStretchPx: 0px`**) · 카드 `390×570.8` · **`0px`** | 모바일 390 `prefers-reduced-motion: reduce` 2수 승리 모달 + 음소거(`🔇`, 콘페티 `0px` 억제·정적 `cozy` 카드) |
| `10` | `1440-1first` | `1440×900` (`1440×900`) | `140,979` (`IHDR/IDAT/IEND`) | 보드 `388×484` · 카드 `768×597.5` · 헤더 `736×44` · 2컬럼 · **`0px`** | 데스크톱 첫 화면 (좌측 10턴 보드 + 우측 난이도·규칙/범례·3×2 페그 팔레트·도구바·단축키 카드 2컬럼 배치로 50%+ 공백 해소) |
| `11` | `1440-2play-focus-det` | `1440×900` (`1440×900`) | `151,709` (`IHDR/IDAT/IEND`) | 보드 `388×484` · 카드 `768×597.5` · 헤더 `736×44` · 2컬럼 · **`0px`** | 데스크톱 중반 (5회 추측 + 3페그 드래프트 + `Tab` 포커스 상태 — `#2 Marigold` 페그 `3px solid #b3431f` 포커스 링 가시 실증) |
| `12` | `1440-3win-det` | `1440×900` (`1440×900`) | `153,005` (`IHDR/IDAT/IEND`) | 보드 `388×484` (**`boardStretchPx: 0px`**) · 카드 `768×597.5` · **`0px`** | 데스크톱 `Code cracked!` 승리 모달 (4회 해결·`Sharp · 4–6 tries`·`New best!`·정답 코드 공개·`Play again`/`Try Master`·헤더 `New` 비활성 분리) |

---

## 2. 순서반전 이중 블라인드 X/Y 3인 확정 집계 (D-1210-07 정본)

작성·구현 세션과 분리된 **신규 독립 블라인드 리뷰어 3명**에게 중립 파일명(`01.png`~`12.png`)·PNG 메타 청크 0(`IHDR`/`IDAT`/`IEND`만 유지)·동일 `mtime`(`2026-12-22T00:00:00.000Z`)·12/12 해상도 일치 및 12/12 SHA-256 대칭 교차 일치(`bundle-ab/X === bundle-ba/Y`, `bundle-ab/Y === bundle-ba/X`) 검증을 거친 순서반전 X/Y 번들(`mm-xy-blind-1222`: `bundle-ab` `X=Before, Y=After` / `bundle-ba` `X=After, Y=Before`)만 전달해 단독 비교 채점한 결과다.

| 리뷰어 | 번들(순서) | 원본 승자 | After (/10) | Before (/10) | 페어 Δ (/10) | After 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | Before 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | 8축 Δ |
|---|---|---|---:|---:|---:|---|---|---:|
| `mm-xy-1-1222` | `bundle-ab` (X=Before `d9f74c6`, Y=After `feae4d3`) | **Y (After)** | **7.6** | 3.8 | **+3.8** | `2 · 3 · 2 · 2 · 2 · 2 · 2 · 3` = **18** | `1 · 1 · 1 · 1 · 0 · 1 · 0 · 0` = **5** | **+13** |
| `mm-xy-2-1222` | `bundle-ba` (X=After `feae4d3`, Y=Before `d9f74c6` · 순서반전) | **X (After)** | **7.5** | 3.5 | **+4.0** | `2 · 3 · 2 · 2 · 2 · 2 · 2 · 3` = **18** | `1 · 1 · 1 · 1 · 0 · 1 · 1 · 0` = **6** | **+12** |
| `mm-xy-3-1222` | `bundle-ab` (X=Before `d9f74c6`, Y=After `feae4d3`) | **Y (After)** | **7.2** | 3.6 | **+3.6** | `2 · 2 · 2 · 2 · 2 · 2 · 2 · 3` = **17** | `1 · 1 · 1 · 1 · 0 · 1 · 1 · 0` = **6** | **+11** |
| **확정 집계** | **순서반전 포함 3/3 만장일치 (15연속 3/3 만장일치 대기록)** | **3/3 After 승** | **평균 7.43** *(편차 0.4 ≤ 2.0)* | **평균 3.63** *(편차 0.3 ≤ 2.0)* | **+3.80** *(기준 단독 3.47 대비 +3.96)* | **각 축 중앙값 합계 18 / 24** (`2·3·2·2·2·2·2·3`, **개별 합계 `18·18·17` 중앙값 18/24 완전 일치**) | **각 축 중앙값 합계 6 / 24** (`1·1·1·1·0·1·1·0`, **개별 합계 `5·6·6` 중앙값 6/24 완전 일치**) | **+12 (개별 +13·+12·+11)** |

- **산술 교차 검산**:
  - After 평균: `(7.6 + 7.5 + 7.2) / 3 = 22.3 / 3 = 7.43 / 10.0` (편차 `7.6 - 7.2 = 0.4 ≤ 2.0`)
  - Before 평균: `(3.8 + 3.5 + 3.6) / 3 = 10.9 / 3 = 3.63 / 10.0` (편차 `3.8 - 3.5 = 0.3 ≤ 2.0`)
  - 페어 평균 Δ: `(3.8 + 4.0 + 3.6) / 3 = 11.4 / 3 = +3.80` (PR #929 기준 단독 `3.47` 대비 `7.43 - 3.47 = +3.96`)
- **D-1210-07 판정**: **통과 확정** — 순서반전(`bundle-ba`) 포함 **3/3 만장일치 After(PR #930) 승(15연속 3/3 만장일치)**, After 평균 **`7.43 / 10.0`**이 같은 회차 Before 평균(**`3.63 / 10.0`**, 페어 Δ **`+3.80`**) 및 기준 채점 단독 전 점수(**`3.47 / 10.0`**, Δ **`+3.96`**)를 모두 목표 개선폭(`Δ ≥ +2.5`) 이상으로 압도적으로 초과했으며 3인 편차는 `0.4 ≤ 2.0`이다 *(단, 사전 기재 절대 목표 `7.5/10`에는 `0.07` 근접하며, 잔존 약점 TOP 3 및 실측 2건은 후속 S-폴리시 PR로 보강 예정)*.

---

## 3. 사전 가설 (`Ha · Hb · Hc`) 실측 Δ 비교 및 장부 갱신 (`7 / 24 → 18 / 24`)

> **총괄 및 산술 정합**: 장부 8축은 **각 축 중앙값 `[2, 3, 2, 2, 2, 2, 2, 3]` = 합계 `18 / 24`**(개별 리뷰어 합계 `18·18·17`의 중앙값 `18 / 24`와 100% 일치, `조작감`·`세계관` 2축 만점 **`3/3`**)로 확정해 기존 기준 장부(PR #929, `d9f74c6`) **`7 / 24`**(`[1, 1, 1, 1, 0, 1, 1, 1]`) 대비 **실제 장부 Δ `+11`**(사전 가설 **Δ `+11`**, 목표 `7 → 18/24` 정확히 달성 · 역대 공동 최고 상승폭 · X/Y Before 중앙값 `6/24` 대비 **Δ `+12`**)을 산술 100% 일치시킨다. X/Y 페어 기준으로는 **8개 가설 축 전원 3/3 만장일치 상향(반증 축 0건)**했으며, 장부 축별로는 `조작감`(+2, 만점 `3/3`) 초과 달성이 `읽기 쉬움`(+1, 목표 +2 대비 부분 달성) 보류분을 상쇄해 총합 정확히 목표 **`18 / 24`**에 도달했다.

| 가설 | 대상 축 (사전 가설) | 기준 장부 (PR #929) | 사후 장부 (PR #930) | 장부 실측 Δ | 블라인드 페어 3인 (Before → After) | 판정 및 근거 |
|---|---|---:|---:|---:|---|---|
| **Ha** | 세계관 (+2) | 1 | **3** | **+2 (달성·만장일치 만점)** | `0→3`, `0→3`, `0→3` (3/3 상향, 만장일치 만점 `3`) | **달성 (+2, 만점 `3/3`)** — `GARDEN_PAPER_BOARD` 크림 종이 정원 판(`1.08:1`) + 정원 씨앗/보석 6색 페그 + `GameOverlay tone="cozy"` + 데스크톱 2열 균형 배치 |
| **Ha** | 읽기 쉬움 (+2) | 1 | **2** | **+1 (부분 달성 · 목표 +2 보류)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **부분 달성 (+1)** — 6색 색각 이중 부호화(고유 SVG+숫자 `1–6`, Machado CVD 최소 ΔE `15.53~23.51`), WCAG 텍스트 274건·비텍스트 145건 `0실패`, `#1..#10` 행 번호·1:1 범례↔보드 핀·`Duplicates ON` 배지로 3/3 상향했으나, 모바일 히스토리 가시 행 부족(1.5~2.8줄)·Wrong spot vs Miss 빈 원 실루엣 대비 약화·블러 복기 차단으로 `3`점 보류 |
| **Ha** | 모바일 390 (+1) | 1 | **2** | **+1** | `0→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — `360×740`·`360×780`·`390×844` 전 턴 `0px` 폴드 클리핑·`overflowX: 0`·`boardStretchPx: 0px`·1행 `44px` HUD·`ux-audit` 5상태 `small: 0` 해소 *(모바일 가시 히스토리 행 수·초기 ~500ms `loadingBox.ts` 로드 CLS로 `3`점 보류)* |
| **Ha** | 첫 10초 (+1) | 1 | **2** | **+1** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 첫 준비 `345~360ms`, `GOAL` `"4-color"` 통일, `Duplicates ON`·1:1 핀 범례·10턴 구조·난이도 3단 즉시 인지 *(난이도 탭 규칙 스펙 미표기·빈 현재/미래 행과 하단 입력 도크 중복으로 `3`점 보류)* |
| **Hb** | 조작감 (+1) | 1 | **3** | **+2 (초과 달성·만점)** | `1→3`, `1→3`, `1→2` (3/3 상향, 중앙값 만점 `3`) | **초과 달성 (+2, 만점 `3/3`)** — `ux-audit` 5상태 `small: 0`/`noFeedback: []`, 전 버튼 `≥44px`, `:focus-visible` `3px` 링 복구, 전역 키보드 `1–6`/`Backspace`/`Escape`/`Enter`+수정자 가드, `Undo`/`Clear`·제자리 슬롯 교체, UX #8 2탭 확인 바, 모달 뒤 버튼 잠금 전항 PASS |
| **Hb** | 손맛 (+1) | 1 | **2** | **+1** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 조기 승리/패배 `boardStretchPx: 0px`, 콘페티 보드 내부 수납, `reduced-motion` 애니메이션 `none`·콘페티 `0px`, `AudioContext` `1/1 close`(`leaked: 0`), `Left 1` 경고 강조 *(4/4 완성 시 4번 슬롯 활성 링 잔존 및 `LEFT 1` 연출 약화로 `3`점 보류)* |
| **Hc** | 난이도 곡선 (+2) | 0 | **2** | **+2** | `0→2`, `0→2`, `0→2` (3/3 상향, 만장일치 `2`) | **달성 (+2)** — 단일 모드(`0/3`)에서 `Starter`(중복 금지·10턴)/`Classic`(중복 허용·10턴)/`Master`(중복 허용·8턴) 3단계 + 승리 모달 `Try Master` 승격 CTA 구축 *(난이도 탭에 규칙 스펙 미표기로 `3`점 보류)* |
| **Hc** | 다시 하고 싶음 (+1) | 1 | **2** | **+1** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 승리/패배 모달 모두 이중 부호화 정답 4페그 공개, `★ Genius`/`Sharp`/`Cracked` 등급·`New best!` 배지·`Try Master` 승격·헤더 `New` 비활성 분리, `best:mastermind`/`stats:mastermind`/리로드 복원 정상 *(복기 `View board` 토글·결과 공유 부재로 `3`점 보류)* |
| **합계** | **8축 총합** | **7 / 24** | **18 / 24** | **+11** *(가설 +11)* | **각 축 중앙값 `18/24` (개별 `18·18·17` 중앙값 `18/24`, X/Y Before 중앙값 `6/24` Δ `+12`)** | **목표 `18/24` 정확히 달성 · 역대 공동 최고 상승폭 (`+11`) · 8축 전원 3/3 상향 · 반증 0건** |

---

## 4. 승자(After) 3인 공통 잔존 약점 TOP 3 및 1단계 실측 2건 (후속 S-폴리시 대상)

이번 사후 채점은 **통과·확정(`7.43/10.0`, 페어 Δ `+3.80`, 15연속 3/3 만장일치, 장부 `7→18/24` `+11`)**이며, 독립 블라인드 리뷰어 3명이 공통으로 지적한 잔존 약점 TOP 3과 1단계 실측에서 확인된 2건은 후속 소규모(S) 폴리시 PR에서 해결할 예정이다(본 PR은 문서 전용, 코드 수정 0).

### 4-1. 3인 공통 승자 잔존 약점 TOP 3

1. **모바일 추리 히스토리 가시 행 수 부족(`1.5~2.8줄`) · 빈 현재/미래 행과 하단 입력 도크 중복 · 스크롤 경계 무페이드 하드 클리핑 (`01`/`02`/`05`/`06`/`10`/`11.png`)**: 고정 높이 `overflow-y-auto` 리스트로 1~10턴 `0px` 폴드 클리핑은 달성했으나, 모바일 히스토리 가시 영역이 `1.5~2.8줄`로 좁아 직전 단서 비교 시 잦은 스크롤이 필요하고, 리스트 내 빈 현재/미래 행(`#5`·`#6` 등)이 하단 고정 입력 도크(`#5`)와 번호·역할이 중복되어 보이며, 스크롤 상·하단 경계에 페이드 마스크가 없어 이전 행(`#3` 등)이 하드 클리핑된다.
2. **승·패 종료 오버레이의 보드 블러 차폐 및 `View board` 복기 토글 부재 (`07`/`08`/`09`/`12.png`)**: 승리·패배 모달에서 이중 부호화 정답 4페그 공개는 크게 개선됐으나, 어두운 블러 오버레이가 본인의 추리 이력 보드를 통째로 덮고 `View board`/`Show result` 복기 토글이 없어 패배·승리 직후 어느 턴에서 추리가 갈렸는지 복기할 수 없다.
3. **세부 시각·카피 마감 7건**: ① 플랫 정원 UI 속 공용 헤더 3D OS 스피커 이모지(`🔊`/`🔇`) 잔존, ② 피드백 핀 `Wrong spot`(빈 원) vs `Miss`(연한 빈 원) 간 실루엣 대비 약화, ③ `Starter`/`Classic`/`Master` 난이도 탭 자체에 규칙 스펙(중복 여부·턴 수) 미표기, ④ 데스크톱 `Keyboard shortcuts` 카드와 하단 1줄 단축키 힌트 중복, ⑤ 4/4 입력 완성 시 4번 슬롯 활성 테두리 링 잔존, ⑥ 모바일(`choose Play again`) vs 데스크톱(`pick Play again`) 카피 미세 불일치, ⑦ 최종 턴(`LEFT 1`) 긴장 연출 약화.

### 4-2. 1단계 실측 정직 보고 2건

1. **`src/lib/games/loadingBox.ts` 구형 높이(`252px`) 잔존 → 초기 ~500ms 하단 반잘림 및 로드 CLS `0.0593~0.0963`**: `loadingBox.ts:45`의 `mastermind: { m: 252, d: 252 }`가 리마스터 전 높이 그대로 남아 있어 `useHoldSlot`이 첫 ~500ms 동안 보드 하단을 `276px`에서 클리핑한 뒤 해제하면서 로드 CLS(`360×740: 0.0759`, `360×780: 0.0791`, `390×844: 0.0963`, `1440×900: 0.0593`)가 발생한다.
2. **`GameOverlay` 래퍼 400ms `pointer-events-none` 쉴드 부재 → `44ms` 시점 `overlay-next-game` 탭 이탈**: `Play again`·`Try Master` 버튼의 500ms JS 가드(`34ms` 차단·`550ms` 후 정상 동작) 및 `Guess` 단/더블탭 자체는 무오류이나, `[role="alertdialog"]` 래퍼에 400ms `pointer-events-none` 쉴드가 없어 오픈 직후 `44ms` 시점에 공용 `overlay-next-game` 링크를 탭하면 `/fence-garden`으로 즉시 이탈한다 — 별도 S-폴리시 PR로 후속 수정 진행 중이다.
