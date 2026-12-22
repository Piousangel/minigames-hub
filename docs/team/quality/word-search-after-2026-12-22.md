# Word Search (`word-search`) PR #974 사후 역순 이중 블라인드 X/Y 채점 및 장부 실측 Δ 확정

> 단계: 사후 검증 문서 전용 PR (게임 코드·엔진·`RULES.md`·`package.json` 변경 **0**) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 리마스터 구현 PR: **PR #974** (`217c3258028be245c82c1f66a6206271cd0843ed`, `217c3258`)
> After 실측·캡처 기준 SHA: **`217c3258028be245c82c1f66a6206271cd0843ed`** (`217c3258`, PR #974 머지 직후 `origin/main` 정적 빌드 `out/`)
> Before 비교 기준 SHA: **`5c591b059dde7407019983addbffb036b5d49b0b`** (`5c591b05`, PR #973, [기준 채점 보고서](word-search-baseline-2026-12-22.md))
> 캡처 경로: `docs/team/quality/word-search-after-2026-12-22/01.png` ~ `12.png` (12장 · 기존 Before `docs/team/quality/captures/word-search/01.png`~`12.png` 및 `word-search-5c591b05-before-log.json` 무수정 보존) · 계측 로그 `docs/team/quality/word-search-after-2026-12-22/word-search-217c3258-after-log.json` (`baseUrl: "static-out-bundle"`, 프로덕션 `out/`, `/api/hit` 204 수집 + 기타 `/api/**` 204 스텁)

---

## 1. Before (`5c591b05`) vs After (`217c3258`, PR #974) 실측 비교

프로덕션 정적 빌드(`pnpm build` → `out/`, 325/325 정적 페이지)를 100% 헤드리스 Playwright(`headless: true`)로 띄우고 Before(`5c591b05`)와 동일한 1:1 조건(`360×740`·`360×780`·`390×844` 터치 `dpr=2`, `1440×900` 데스크톱 `dpr=1`, `/word-search?ref=qa`, 12장 고정 시드 `mulberry32(20261222)` + 자연 플레이 4판 실 `Math.random`·실 `Date.now`)에서 실측·캡처했다.

### 1-1. 4뷰포트 레이아웃·HUD 안정성·터치·대비·CVD·조작 가드·생성기·자동 게이트 실측

| 항목 | Before (`5c591b05`, PR #973) | After (`217c3258`, PR #974) | 변화·판정 |
|---|---|---|---|
| **4뷰포트 HUD (`360×740`·`360×780`·`390×844`·`1440×900`)** | 모바일 3뷰포트 **2행 `74px`** (`[Found 0]`/`of 7` 분리 배지·2줄 `New Game` `63×52px`), 데스크톱 `544×44` | **전 4뷰포트 1행 `44px` 고정** (`360`: `352×44` / `390`: `382×44` / `1440`: `736×44`, `hudStatRows=1`, `newGameWrapped=false`, 로드→플레이→승리 전 구간 **`hudHeightJumpPx=0px`**) | **2행 `74px` 기형 HUD·분리 배지·2줄 버튼 완전 퇴치** |
| **보드·모바일 글리프·폴드 클리핑·모달 넘침·가로 넘침** | 모바일 셀 글리프 **`11.2px`**, `360×740` 힌트 **`10.6px` 폴드 절단**, `1440×900` 힌트 `5.4px` 폴드 절단 | **전 4뷰포트 `overflowX=0` · `maxFoldClipPx=0px` · `boardStretchPx=0px` · `overlayPanelOverflowPx=0px` · `overlayPanelViewportOverflowBottomPx=0px`** (`360`: `326×326` · 글리프 `15.2px`, `390`: `352×352` · 글리프 `15.4px`, `1440`: `424×424` · 글리프 `20.48px` + 2컬럼 사이드바, `firstReadyMs: 575 / 566 / 563 / 568 ms`, `gardenBoardMode="paper"`, 오류 `0/0`) | **4뷰포트 폴드 `0px` 수용 및 모바일 글리프 `+4.0~4.2px` 확장** |
| **콜드 로드 `CLS` (`360×740` / `360×780` / `390×844` / `1440×900`)** | `0 / 0 / 0 / 0` | **전 4뷰포트 콜드 `CLS = 0 / 0 / 0 / 0`** (`clsEntries: []` 전원 0건) | **전 뷰포트 무점프 `0` 달성** |
| **`scripts/ux-audit.mjs` (`390×844` 터치) & 5상태 정밀 DOM 감사** | `small`: **121건** (11×11 격자 `<button>` `31×31px` 전원 미달), `touchNone`: **99건** (내부 9×11 셀) | **공식 CLI `small: []` · `zoomInputs: []` · `overflowX: 0` · `noFeedback: []` · `touchNone: ["div 334x334"]`** + **라이브 5상태(`ready`·`playing`·`paused`·`confirm`·`solved`) 전원 `small/overlap/clipped/noFeedback = 0/0/0/0`** | **`small 121 → 0건` 및 전 상태 터치 타깃 `0`결함** |
| **Python 알파 합성(src-over) WCAG 2.1 + Machado (2009) CVD 전수 검증** | 일반 **`13/37` FAIL · CVD `15/37` FAIL** (발견 셀 8/8 비텍스트 `1.30~2.63:1`, 목록 4/8 AA/CVD `3.70~4.48:1`, 보드 `1.00:1`, Deutan `ΔE=0.7` 충돌, 교차 1색 덮어쓰기) | **토큰·SVG (`garden.ts`) `74 / 74` 쌍 전원 PASS (`failNormalCount: 0`, `failCvdCount: 0`)** — 텍스트 51쌍 최저 N `6.36:1` / CVD `6.27:1`, 비텍스트·캡슐 외곽선 23쌍 최저 N `4.27:1` / CVD `4.14:1`, **2중 교차 캡슐 21쌍 위 잉크 최저 N `10.32:1` / CVD `10.26:1`** (최악 `sky+lavender` Deutan `10.26:1`) + **라이브 390 DOM 4상태(`ready` 18T/7UI · `playing` 18T/7UI · `paused` 21T/8UI · `solved` cozy 그라데이션 하단 `#f3d9aa` 보수 평가 27T/9UI) 활성 요소 실패 `0`건** (`solved` 텍스트 최저 N `4.77:1`/CVD `4.66:1`, UI N `4.43:1`/CVD `4.37:1`) | **토큰·2중 교차·라이브 DOM WCAG+CVD 실패 `0`건** *(파스텔 채움 간 중증 색각 ΔE<15 쌍은 `≥4.14:1` 연속 라운드 외곽선 캡슐로 기하학 분리)* |
| **`400ms` 오버레이 관통 쉴드 (실측 경과 ms)** | `earlyCheckMs: 62ms` 조기 클릭 시 즉시 초기화 (`has400msShield: false`) | **실측 `earlyCheckMs = 97 ms`** 시점 `data-overlay-guard="true"` · `dialogPointerEvents="none"` · 조기 `R`·버튼 클릭 차단(`blockedEarlyRAndClick: true`) → **실측 `lateCheckMs = 563 ms`** 해제(`false`/`auto`) 후 `R`로 `0/7` 정상 재시작 | **`400ms` 관통 방어 실증 (`97ms` 차단 / `563ms` 통과)** |
| **`blur`/`visibilitychange` · UX #8 · 키보드/포커스 · `PlayZone`/각도 스냅 · `reduced-motion`** | 숨김/블러 `2.3s` 동안 `00:01→00:04` 미정지, UX #8 1클릭 리셋, 키보드 0%·121 Tab stop·`:focus-visible` 실종, 0/10행 `pan-y` 충돌(96.5% 판)·엄격 45° 비스냅 | **`blur` (`00:01→00:01`, `pausedOnBlur: true`)·`visibilitychange` (`00:02→00:02`, `pausedOnVisibilityHidden: true`) 자동 정지 및 복귀 유지(`staysPausedOnReturn: true`)** · **UX #8 `ws-confirm-overlay`**(`0/7` 즉시 전환 `confirmAt0Found: 0`, `1/7` 진행 중 취소 시 `1/7` 보존·확정 시 초기화/전환) · **키보드 단일 Tab 정지(`totalGridCellTabStops: 0`)·`ws-kb-cursor`·화살표+`Space`+`Enter`로 `BLOOM` 해결(`1/7`)·`Ctrl+R`/`Alt+P`/`Meta+H` 수정자 가드 전원 안전·이중 인셋 `:focus-visible` 링** · **`PlayZone` 100% 커버(`334×334`/`336×336`, `panYCellsCount: 0`)·대각 `+10px` 오프축 드래그 스냅 성공(`angleSnapSucceeded: true`)** · **`prefers-reduced-motion` `.ws-hint-pulse`/`shake`/`pop`/활성 애니메이션 `0`건** *(공용 `GameOverlay` `<Confetti>` 1개는 비침범 경계로 동일 잔존)* | **조작·가드·접근성·모션 전면 해소** |
| **200시드 정원 생성기 (`generateGardenPuzzle`)** | 단일 11×11 7단어·무테마·교차 60/200판(30%, 평균 `0.38`)·6/7 대각 편향 노출 | **8테마 126 고유 단어 · 3난이도 200/200 완결**: `easy`(`8×8`·6단어, H402/V398/D400, 교차 196/200 평균 `2.50`) · `normal`(`10×10`·7단어, H466/V464/D470, 교차 **200/200 평균 `4.29`**) · `hard`(`12×12`·9단어, H600/V600/D600, 교차 200/200 평균 `6.47`) | **방향 H/V/D 균형 및 교차율 `30% → 100%` 대폭 개선** |
| **자동 게이트 (`vitest` · `build` · `routes` · `consistency`)** | `GameWordSearch.test.tsx`·`garden.test.ts` 부재 (`152/152`) | **`vitest 174/174` 통과** (`engine` 21 + `garden` 14 + `GameWordSearch` 8 + `gardenRollout` 5 + `gameStats.consistency` 110 + `mergeRules` 8 + `loadingBox` 8) · **`pnpm build` 325/325**(Word Search 경고 0) · **`check-routes` 118+54 OK** · **`consistency --strict` 118쪽 모순 0/미연결 0** | **전항 통과** *(단 `recordResult` 미호출 잔존 — 아래 1-2 참조)* |

### 1-2. 자연 플레이 4판 실측 (`217c3258`, 실 `Math.random`·실 `Date.now`)

| 판 ID | 뷰포트 · 모드 · 난이도 (격자) | 첫 준비(`firstReadyMs`) | 단어 수 (H/V/D) | 힌트 / 복기 / 리로드 / 재시작 | `best:word-search` | `stats:word-search` | `played:all` / `win` 비콘 | 콘솔 / 페이지 오류 |
|---|---|---:|---|---|---|---|---|---|
| `nat-1-desktop-normal-theme` | `1440×900` Theme Normal (`10×10` Garden) | `571 ms` | 7 (3/2/2) | 힌트 1·2단계 OK · `View Board` OK · 리로드 `Best` 보존 OK | `"1"` (`00:01`) | **`null` (미호출!)** | `["word-search"]` / `false` | `0 / 0` |
| `nat-2-mobile-easy-ocean` | `390×844` Theme Easy (`8×8` Ocean) | `562 ms` | 6 (2/2/2) | 테마·난이도 전환 OK · `New Puzzle` 재시작 OK | `"1"` (`00:01`) | **`null` (미호출!)** | `["word-search"]` / `false` | `0 / 0` |
| `nat-3-mobile-daily` | `390×844` Daily Normal (`10×10` Garden) | `562 ms` | 7 (3/2/2) | `Replay Daily` 라벨 및 재시작 OK | `"1"` (`00:01`) | **`null` (미호출!)** | `["word-search"]` / `false` | `0 / 0` |
| `nat-4-desktop-hard-r-reset` | `1440×900` Theme Hard (`12×12` Garden) | `567 ms` | 9 (3/3/3) | 400ms 쉴드 해제 후 `R` 재시작 OK | `"1"` (`00:01`) | **`null` (미호출!)** | `["word-search"]` / `false` | `0 / 0` |
| **요약** | 2뷰포트 · 3난이도 · 2모드 | `562~571 ms` | **4/4 완주** | 전 기능·저장·리로드 정상 | `≥1`초 저장 정상 (`0`초 오염 방지) | **4/4 `null` (`recordResult` 누락 잔존)** | `played:all` OK / `win` 비콘 미전송 | **총 `0 / 0`** |

> **1단계 정직 실측 기록**: PR #974(`217c3258`)는 `Math.max(1, ...)`(`GameWordSearch.tsx:822`)으로 `0`초 저장 오염을 막고 `best:word-search`·`played:all` 저장 및 리로드 보존을 정상 수행하지만, `GameWordSearch.tsx`에 **`recordResult('word-search', { won: true })` 호출이 누락되어** 자연 플레이 4판 모두 `stats:word-search === null` 및 `'win'` 비콘 미전송(`winBeaconSent: false`) 상태로 확인됐다(아래 4장 보완 과제 1번 및 후속 S-폴리시 PR #980 추적 대상).

### 1-3. 결정적 장면 캡처 12장 (`docs/team/quality/word-search-after-2026-12-22/01.png` ~ `12.png`, Before 12장과 1:1 대칭)

전 12장 PNG `IHDR`/`IDAT`/`IEND` 클린 청크(`ancillaryChunks: 0`), `mtime: 2026-12-22T00:00:00Z`, 12장 전수 육안 검수 완료(빈 화면·깨진 렌더·로딩 스피너·미해소 모달 0건), 세션 콘솔/페이지 오류 `0/0`:

| 파일 | 뷰포트 (PNG 픽셀 · 크기) | `scrollY` | HUD (`w×h`) | 보드 (`w×h`) | SHA-256 (앞 12자) | 장면 요약 (`overflowX=0`) |
|---|---|---:|---|---|---|---|
| `01.png` | `360×740` (`720×1480` · `130,159 B`) | `0` | `352×44` | `326×326` | `2e7f00148f7e` | 소형 모바일 초기 화면(`0/7`, `Botanical Garden · 10×10`, 1행 `44px` HUD·모바일 4버튼 독 전원 폴드 안) |
| `02.png` | `360×740` (`720×1480` · `128,392 B`) | `0` | `352×44` | `326×326` | `ef06541b9be1` | 소형 모바일 드래그 중(`B L O O M`, 연속 골드 라운드 캡슐 + 상단 실시간 철자 프리뷰 바) |
| `03.png` | `360×740` (`720×1480` · `173,848 B`) | `190` | `352×44` | `326×326` | `aa9f79292dfe` | 소형 모바일 하단 스크롤(`2/7` 발견 `BLOOM`+`LILY` 체크+취소선·하단 독·`PLAY NEXT`) |
| `04.png` | `390×844` (`780×1688` · `186,432 B`) | `0` | `382×44` | `352×352` | `47cfaa4089f0` | 표준 모바일 초기 화면(`0/7`, 크림 정원 종이 판·`15.4px` 글리프·1행 `44px` HUD) |
| `05.png` | `390×844` (`780×1688` · `188,953 B`) | `0` | `382×44` | `352×352` | `7950514f8636` | 표준 모바일 45° 대각선 드래그 중(`C L O V E R`, 연속 라운드 캡슐 + 실시간 철자 프리뷰) |
| `06.png` | `390×844` (`780×1688` · `198,872 B`) | `0` | `382×44` | `352×352` | `a6eadf7ecd37` | 표준 모바일 `3/7` 발견(`CLOVER`·`BLOOM`·`LILY` 2중 교차 반투명 파스텔 캡슐 + `✓ FOUND · LILY` 바) |
| `07.png` | `390×844` (`780×1688` · `211,254 B`) | `0` | `382×44` | `352×352` | `d577d1b8c09e` | 표준 모바일 `6/7` 발견(6색 다중 교차 캡슐 가독성 유지, 1개 잔여 `TULIP` 강조 위계) |
| `08.png` | `390×844` (`780×1688` · `224,569 B`) | `0` | `382×44` | `352×352` | `3c415abd3d4b` | 표준 모바일 `Solved!` 클리어 모달(`tone="cozy"`, `New Best!`, `Next: Ocean`·`New Puzzle`·`View Board`·`Share`) |
| `09.png` | `1440×900` (`1440×900` · `115,072 B`) | `0` | `736×44` | `424×424` | `c2b51b69e004` | 데스크톱 초기 화면(정원 종이 2컬럼: `10×10` 보드 + 우측 테마/단어목록/난이도/힌트/조작 사이드바) |
| `10.png` | `1440×900` (`1440×900` · `121,377 B`) | `0` | `736×44` | `424×424` | `aa5911f8bcaf` | 데스크톱 `1/7` 발견(`BLOOM`) + 대각선 드래그 중(`C L O V E R`, 교차 셀 잉크 선명 유지) |
| `11.png` | `1440×900` (`1440×900` · `129,106 B`) | `0` | `736×44` | `424×424` | `b329c2275fe6` | 데스크톱 `5/7` 발견(`BLOOM`·`CLOVER`·`LILY`·`PETAL`·`ROOT` 다중 교차 캡슐 + 2열 단어 체크리스트) |
| `12.png` | `1440×900` (`1440×900` · `139,214 B`) | `0` | `736×44` | `424×424` | `d61db7cfb23f` | 데스크톱 `Solved!` 클리어 모달(`Botanical Garden`, `New Best!`, `Best 00:02` HUD 갱신) |

---

## 2. 역순 이중 블라인드 X/Y 3인 확정 집계 (D-1210-07 정본 · 누적 26전 26승 역대 최고 사후 평균)

작성·구현 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`ws-xy-1-1222`, `ws-xy-2-1222`, `ws-xy-3-1222`)에게 상용 워드 서치 앱 기준(NYT Games·Wordscapes·Word Search Explorer = 8.5~9.5점)과 중립 파일명(`01.png`~`12.png`)·PNG 메타데이터 클린(`IHDR`/`IDAT`/`IEND` 전용, ancillary 청크 0)·`mtime` 통일(`2026-12-22T00:00:00Z`)·SHA-256 **72/72** 검증(`r1`: `X=After, Y=Before` / `r2`: `X=Before, Y=After` 역순 / `r3`: `X=After, Y=Before`, `X!=Y` **36/36**)을 통과한 역순 번들만 전달해 단독 비교 채점했다.

| 리뷰어 | 번들(순서) | 승자 | After (/10) · 판정 | Before (/10) · 판정 | 페어 Δ (/10) | After 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | Before 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | 8축 Δ |
|---|---|---|---:|---:|---:|---|---|---:|
| `ws-xy-1-1222` | `r1` (`X=After, Y=Before`) | **X (After)** | **7.4** · 조건부 출시 | 3.2 · 출시 불가 | **+4.2** | `2 · 2 · 3 · 2 · 2 · 2 · 2 · 3` = **18** | `1 · 1 · 1 · 1 · 0 · 1 · 1 · 0` = **6** | **+12** |
| `ws-xy-2-1222` | `r2` (`X=Before, Y=After` · **역순**) | **Y (After)** | **7.6** · 조건부 출시 | 3.8 · 출시 불가 | **+3.8** | `2 · 3 · 2 · 2 · 2 · 2 · 2 · 3` = **18** | `1 · 1 · 1 · 1 · 1 · 1 · 2 · 0` = **8** | **+10** |
| `ws-xy-3-1222` | `r3` (`X=After, Y=Before`) | **X (After)** | **7.6** · 조건부 출시 | 3.9 · 출시 불가 | **+3.7** | `2 · 3 · 2 · 2 · 2 · 2 · 2 · 3` = **18** | `1 · 1 · 1 · 1 · 1 · 1 · 1 · 0` = **7** | **+11** |
| **확정 집계** | **역순(`r2`) 포함 3/3 만장일치 (누적 26전 26승)** | **3/3 After 승** | **평균 7.53** · **중앙값 7.60** *(편차 `0.2 ≤ 2.0`, 3/3 조건부 출시)* | **평균 3.63** · **중앙값 3.80** *(편차 `0.7 ≤ 2.0`, 3/3 출시 불가)* | **+3.90** *(평균 차 `7.53-3.63=+3.90`, 사전 기준선 `3.67` 대비 **+3.86**)* | **8축 항목별 중앙값 `[2,3,2,2,2,2,2,3]` = `18 / 24`** *(3인 전원 동일 `18 / 18 / 18` · 합계 중앙값 동일 `18 / 24`)* | **8축 항목별 중앙값 `[1,1,1,1,1,1,1,0]` = `7 / 24`** *(개인 합계 `6 / 8 / 7` · 합계 중앙값 동일 `7 / 24`)* | **+11** *(기준선 `7→18`, 페어 개인 +10~+12)* |

- **D-1210-07 판정**: **누적 26전 26승 만장일치 After 승 (3/3) · 역대 최고 사후 평균 `7.53 / 10.0`** — After 평균 **`7.53 / 10.0`**(중앙값 `7.60`, 편차 `0.2 ≤ 2.0`)이 페어 Before 평균(**`3.63 / 10.0`**, 페어 평균 Δ **`+3.90`**)과 사전 기준선 단독 점수(**`3.67 / 10.0`**, Δ **`+3.86`**)를 모두 크게 상회했으며, 사전 목표치(**`≥ 7.2 / 10`**, 개선폭 **`Δ ≥ +3.5`**, 장부 **`≥ 18 / 24`**)를 **전항 초과 달성**했다.
- **3인 공통 승부 요인**: ① 연속 라운드 반투명 캡슐 하이라이터 + 실시간 정방향 단어 프리뷰(`B L O O M`·`C L O V E R`), ② 브랜드 일체감(`세계관` 3/3 만장일치 `3/3`) + 4뷰포트 폴드 위 완결 배치·데스크톱 2컬럼, ③ 테마 팩·3단계 난이도·Daily·Hint·Pause·키보드·`View Board`·`Share`·`New Best!` 상용 퍼즐 루프.

---

## 3. 사전 가설 (`Ha · Hb · Hc`) 실측 Δ 비교 및 장부 갱신 (`7 / 24 → 18 / 24`, `+11`)

> **총괄 및 산술 정합**: 장부 8축은 블라인드 3인 항목별 중앙값 **`[2, 3, 2, 2, 2, 2, 2, 3]` = 합계 `18 / 24`**(3인 개인 합계 `18 / 18 / 18` · 합계 중앙값 `18 / 24` 완전 일치)로 확정하며, 사전 장부(PR #973, `5c591b05`) **`7 / 24`**(`[1, 1, 1, 1, 1, 1, 0, 1]`) 대비 실측 **Δ `+11`**다. 사전 가설 총 Δ **`+11`**(`7 → 18 / 24`, 목표 벡터 `[2, 3, 2, 2, 2, 2, 2, 3]`)을 **8/8 전 축 100% 정확히 달성**했으며, 페어 비교 기준에서도 전 8축에서 `≥ 2/3` 리뷰어가 After를 상향 채점해 **반증 축은 `0`건**이다.

| 가설 | 대상 축 (사전 가설) | 기준 장부 (PR #973) | 사후 장부 (PR #974) | 장부 실측 Δ | 블라인드 페어 3인 (Before → After) | 판정 및 근거 |
|---|---|---:|---:|---:|---|---|
| **Ha** | 첫 10초 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — `GARDEN_PAPER_BOARD` 1행 `44px` 통합 HUD(`[0/7]`), 실시간 프리뷰 바, 4뷰포트 폴드 `0px` 완결, 데스크톱 2컬럼 사이드바로 즉시 규칙 인지 |
| **Ha** | 읽기 쉬움 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 토큰·SVG `74/74`(2중 교차 21쌍 최저 `10.26:1`) 및 라이브 390 DOM 4상태 WCAG+Machado CVD `0실패`, 모바일 글리프 `11.2→15.2~15.4px`, 찾은 단어 차분한 뮤트+체크+취소선 위계 정리 *(잔여: 찾은 단어 칩 보드 캡슐 색 미연동·1px 보더 과밀)* |
| **Ha** | 모바일 390 (`+2`, `0→2`) | 0 | **2** | **+2 (달성)** | `1→2`, `2→2`, `1→2` (2/3 상향, 만장일치 `2`) | **달성 (+2)** — 기준선 `0/3`을 만장일치 `2/3`으로 전환: `360×740`·`360×780`·`390×844` 전원 콜드 `CLS 0`, 1행 `44px` HUD, `foldClipPx=0px`, `ux-audit small 121→0건`·5상태 `0/0/0/0`, 4버튼 하단 독 원스크린 수용 |
| **Ha** | 세계관 (`+2`, `1→3`) | 1 | **3** | **+2 (달성 · 만점)** | `0→3`, `0→3`, `0→3` (3/3 상향, 만장일치 `3`) | **달성 (+2 · 3/3 만점)** — 크림 정원 종이 판(`gardenBoardMode="paper"`), 보태니컬 파스텔 연속 라운드 형광펜 캡슐, 플랫 SVG 아이콘(OS 이모지 `0`), `GameOverlay tone="cozy"`로 완벽한 정원 세계관 합일 |
| **Hb** | 조작감 (`+2`, `1→3`) | 1 | **3** | **+2 (달성 · 만점)** | `1→2`, `1→3`, `1→3` (3/3 상향, 중앙값 `3`) | **달성 (+2 · 만점)** — 8방향 각도 스냅(`+10px` 오프축 대각 성공), `PlayZone` 100% 커버(`pan-y 0`), 키보드 화살표/WASD+Space+Enter·단일 Tab 정지·이중 인셋 `:focus-visible`, `400ms` 쉴드(`97ms` 차단/`563ms` 통과), `blur`/`visibilitychange` 자동 정지, UX #8 확인 모달 완비 |
| **Hb** | 손맛 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→3`, `1→2`, `1→2` (3/3 상향, 중앙값 `2`) | **달성 (+1)** — 연속 라운드 골드 드래그 캡슐 + 실시간 철자 프리뷰 바 + `✓ FOUND` 피드백 바 + 글자 연장 상승 피치 + `reduced-motion` `0`-잔상 구현 |
| **Hc** | 난이도 곡선 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `0→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 8개 테마 팩(126 고유 단어) + `Easy(8×8)`/`Normal(10×10)`/`Hard(12×12)` 3난이도 + 200시드 H/V/D 균형·100% 교차 생성(Normal 평균 `4.29`교차) + 2단계 힌트 + Daily 고정 시드 |
| **Hc** | 다시 하고 싶음 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — `Next: <Theme>` 승격 CTA · `View Board` 복기 · `New Best!` 배지 · 텍스트 `Share` · Daily 루프 · `best:word-search` 양의 정수(`≥1`초) 리로드 영속화 *(잔여: `recordResult` 누락으로 `stats:word-search=null` — S-폴리시 1번 추적)* |
| **합계** | **8축 총합** | **7 / 24** | **18 / 24** | **+11 (100% 달성)** | **항목별 중앙값 `18/24` (3인 전원 `18·18·18` 동일) vs 페어 Before `7/24` (개인 `6·8·7`, 중앙값 `7/24`)** | **8/8축 가설 100% 적중 · 반증 `0`건 (`7 → 18 / 24`, 목표 `≥18/24`·`≥7.2/10`·`Δ≥+3.5` 전원 달성)** |

---

## 4. 3인 공통 보완 과제 + Stage 1 발견 6건 (참고: 후속 S-폴리시 PR #980 추적)

3인 전원 `조건부 출시`(평균 `7.53/10`, `18/24`)에서 도출된 공통 보완 과제와 Stage 1 실측에서 확인된 잔여 결함 **6건**을 정리한다(본 문서는 `217c3258` 실측 기준 전용이며 코드 수정 0; 아래 6건은 후속 S-폴리시 PR #980에서 착수·추적):

1. **`recordResult('word-search', { won: true })` 미호출 복구 (`stats:word-search === null` · `'win'` 비콘 누락)** (`src/components/games/GameWordSearch.tsx:821-835`): Stage 1 자연 플레이 4판 모두 `best:word-search`는 `"1"`로 정상 저장됐으나 `recordResult` 호출이 빠져 `stats:word-search`가 `null`로 남음.
2. **`Solved!` 모달 오픈 시 `✓ FOUND` 토스트 잔류 · 보드 외곽 노출 · 초기 포커스 링 정리** (`src/components/games/GameWordSearch.tsx:735-739, 813, 1591-1681`, `08.png`·`12.png`): 승리 모달이 열린 상태에서 상단 `✓ FOUND · TULIP` 배너가 남고, 모달 바깥 보드 테두리/행이 노출되며, `winPrimaryBtnRef.current?.focus()`로 첫 진입부터 `Next: Ocean` 버튼에 짙은 포커스 링이 표시됨.
3. **20~25개 1px 보더 과밀 완화 및 데스크톱 HUD 공백·중복 메타 정리** (`src/components/games/GameWordSearch.tsx:1689-1895`, `09.png`~`11.png`): 보드·프리뷰·단어칩·사이드바 카드·컨트롤 전 구간에 유사 굵기 테두리가 중첩되고, 데스크톱 HUD 중앙 빈 공간 및 테마/진행 메타가 프리뷰 바와 우측 카드에 중복 표시됨.
4. **찾은 단어 칩과 보드 캡슐 색상 1:1 연동** (`src/components/games/GameWordSearch.tsx:1319-1340, 1771-1797`, `06.png`·`07.png`·`11.png`): 보드에는 7색 파스텔 캡슐이 칠해지나 단어 목록의 찾은 칩은 단일 베이지 회색(`wordFoundBg`)으로만 처리돼 보드↔목록 시각 대응이 약함.
5. **모바일 `Garden`/`10×10` 셰브론(`▾`)·`Daily` 이중 라벨·8방향 가이드 정리** (`src/components/games/GameWordSearch.tsx:1802-1841`, `01.png`·`04.png`): 모바일 하단 독의 순환 버튼(`Garden`, `10×10`)에 전환 가능 어포던스(`▾`)가 없고, 상단 헤더 `Daily puzzles`와 하단 독 `Daily`가 이중 라벨로 보이며, 모바일 8방향 드래그 힌트 보강 여지.
6. **테마 팩 진행률 표시 보강** (`src/lib/games/wordsearch/garden.ts:63-144`, `src/components/games/GameWordSearch.tsx:1689-1748`): 8개 테마 팩 순환 시 현재 팩 위치(`1/8` 등)와 완주 진행감 가시화 여지.

---

## 5. 주요 코드 줄 번호 교차 검증 (`git show 217c3258:<path> | nl -ba`)

- `src/lib/games/wordsearch/garden.ts`: `:25` (`DIFFICULTY_CONFIGS` Easy 8×8/Normal 10×10/Hard 12×12), `:63` (`GARDEN_THEMES` 8테마 126 고유 단어), `:169` (`OVERLAY_SHIELD_MS = 400`), `:187` (`CAPSULE_PALETTE` 7색 보태니컬 파스텔), `:201` (`WS_COLORS` WCAG+CVD 팔레트), `:319` (`createSeededRng`), `:339, :350` (`dailySeedFor`, `dailyThemeFor`), `:360, :370` (`wordDirectionFamily`, `countIntersections`), `:502` (`generateGardenPuzzle` H/V/D 균형·교차 우선 생성), `:621, :641, :661` (`clientPointToCell`, `snapLineFromClientPoint`, `snapLineFromDelta` 8방향 각도 스냅), `:705` (`capsuleCoordsForCells`), `:735` (`computeNextHint` 2단계 힌트), `:772, :780` (`formatWordSearchTime`, `buildShareText`).
- `src/components/games/GameWordSearch.tsx`: `:58` (`loadBest`), `:84, :257-259, :307-308` (`SCOPED_CSS`, 이중 인셋 `:focus-visible`, `data-overlay-guard="true"` `pointer-events: none`), `:517` (`GameWordSearch`), `:597, :607` (`armOverlayShield`, `isOverlayShielded`), `:623` (`initFreshPuzzle`), `:689, :704, :712-726` (`openPause`, `resumeFromPause`, `visibilitychange`/`blur` 자동 정지), `:737` (`winPrimaryBtnRef.current?.focus()`), `:760` (`requestGuardedAction` UX #8 확인), `:798, :822` (`commitSelectionCells`, `Math.max(1, ...)` `0`초 저장 방지; `recordResult` 미호출), `:839, :849` (`triggerHint`, `handleShare`), `:896, :925` (`onBoardPointerDown`, `onBoardPointerMove`), `:987` (`localStorage.setItem(storageKey, ...)`), `:997` (`onBoardKeyDown` roving cursor + Space/Enter/Esc), `:1217, :1234` (`data-overlay-guard`, `ws-preview-pill`), `:1304, :1326, :1356, :1374, :1399, :1418` (SVG 캡슐·2단계 힌트·드래그 캡슐·키보드 커서), `:1472` (`PlayZone` 0인셋), `:1501, :1550, :1591-1681` (일시정지·UX #8 확인·`GameOverlay tone="cozy" compact keepSeat quietNext minimal`), `:1709, :1768, :1776, :1805, :1860` (데스크톱 사이드바·단어 목록·모바일 1행 독·난이도 선택).
- `src/lib/games/gardenRollout.ts`: `:73` (`ROLLOUT_WAVES`), `:255` (`GARDEN_PAPER_BOARD` 편입).
- `src/lib/games/loadingBox.ts`: `:54` (`'word-search': { m: { a: 297, b: 0.742 }, d: 688, l: 597 }`).
