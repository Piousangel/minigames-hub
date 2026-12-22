# Tower Stack (`tower-stack`) PR #991 사후 역순 이중 블라인드 X/Y 채점 및 장부 실측 Δ 확정

> 단계: 사후 검증 문서 전용 PR (게임 코드·엔진·`RULES.md`·`package.json` 변경 **0**) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 리마스터 구현 PR: **PR #991** (`2292b786cd12cf008f5aa90c4c73e09ba8674976`, `2292b786`)
> After 실측·캡처 기준 SHA: **`27e9d412f3574c11bae715809ecdec27a29b3832`** (`27e9d412`, PR #991 + PR #994 머지 `origin/main` 정적 빌드 `out/`에서 Tower Stack 게임 코드 `2292b786`과 `git diff 0` 100% 동일 상태로 실측·캡처; 본 문서의 모든 코드 줄 번호는 `git show 27e9d412:<path>` 기준)
> Before 비교 기준 SHA: **`2646f5861767663b56c11efb8dd4337f7eece996`** (`2646f586`, PR #994, [기준 채점 보고서](tower-stack-baseline-2026-12-22.md))
> 캡처 경로: `docs/team/quality/tower-stack-after-2026-12-23/01.png` ~ `12.png` (12장 · 기존 Before `docs/team/quality/tower-stack-before-2026-12-22/01.png`~`12.png` 및 `tower-stack-2646f586-before-log.json` 무수정 보존) · 계측 로그 `docs/team/quality/tower-stack-after-2026-12-23/tower-stack-27e9d412-after-log.json` (`baseUrl: "static-out-bundle"`, 프로덕션 `out/`, `/api/**` 204 목)
> 참고: 본 실측(`27e9d412`) 이후 3인 공통 보완 과제 Top 3(세부 5건)는 후속 S-폴리시 **PR #998** (`07bf2c309702ad0ceb68ae8674c423fabccd7df2`, `07bf2c30`)에서 이미 머지 완료됐다. 본 문서의 모든 실측·캡처·분석은 `27e9d412` 시점 사실만 정확히 기록한다.

---

## 1. Before (`2646f586`) vs After (`27e9d412`, PR #991) 실측 비교

프로덕션 정적 빌드(`pnpm build` → `out/`, 325/325 정적 페이지)를 100% 헤드리스 Playwright(`headless: true`)로 띄우고 Before(`2646f586`)와 동일한 1:1 조건(`360×740`·`360×780`·`390×844` 터치 `dpr=2`, `1440×900` 데스크톱 `dpr=1`, `/tower-stack?ref=qa`, `/api/**` 204 목, 자연 플레이 3판 실 타이밍·실 `Date.now`)에서 실측·캡처했다.

### 1-1. 4뷰포트 레이아웃·HUD 안정성·터치·대비·CVD·조작 가드·자동 게이트 실측

| 항목 | Before (`2646f586`, PR #994) | After (`27e9d412`, PR #991) | 변화·판정 |
|---|---|---|---|
| **4뷰포트 1행 `44px` HUD (`360×740`·`360×780`·`390×844`·`1440×900`) & 3자리 Best (`120`)** | 초기 `44px` 1행이나 **`360×740`에서 `best:tower-stack="120"` 시 HUD가 `44px → 76px` (`+32px` 점프, 2행 붕괴)**, `New Game` 2줄 래핑·보드 `+21.5px` 폴드 절단, OS 3D 스피커 `🔊` | **전 4뷰포트 초기·드롭 후·3자리 `best="120"` 전원 1행 `44px` 고정** (`360`: `344×44` / `390`: `360×44` / `1440`: `380×44`, **`hudRowCount=1` · `hudJumpPx=0px` · `hudJumpAfter1Px=0px` · `hudJumpBest120Px=0px`**), `whitespace-nowrap` `New` 버튼(`44×44`/`48×44`/`56×44`)·플랫 SVG 음소거/일시정지 | **3자리 Best 2행 붕괴(`+32px`) 및 보드 폴드 절단 완전 해소** |
| **보드 높이·폴드 클리핑·스티키 충돌·모달 넘침·가로 넘침** | `360×740` 힌트 `41.5px` 절단·`360×780` 힌트 `1.5px` 절단, `03.png`(`scrollY=200`) 스티키 헤더-HUD 정면 충돌, 이중 노란 CTA·`Stack again`/`Press New Game` 카피 모순 | **전 4뷰포트 전 상태 `foldClipBoardPx=0px` · `foldClipHintPx=0px` · `boardStretchPx=0px` · `stickyOverlapPx=0px` (`360×740 scrollY=200` 포함) · `overflowX=0px` · `overlayPanelOverflowPx=0px`** (`360`: `344×442.4`, `390`: `360×463.2`, `1440`: `380×487.4`), 단일 `Stack again` Primary CTA(`New` 게임오버 숨김) · 기기별 안내 분기 | **전 뷰포트 원스크린 완결·스티키 충돌 `0px`·모순 카피 제거** |
| **콜드 로드 `CLS` (`360×740` / `360×780` / `390×844` / `1440×900`)** | `0 / 0 / 0 / 0` (`firstReadyMs: 367~390ms`) | **모바일 3뷰포트 콜드 `0 / 0 / 0` · 데스크톱 `1440×900` `0.000055`** (`firstReadyMs: 360~373ms`, `clsEntries` 0/0/0/1건) | **모바일 `0` 유지 · 데스크톱 `≤0.000055` 사실상 무점프** |
| **`scripts/ux-audit.mjs` (`390×844` 터치)** | `small: []`, `touchNone: ["div[data-play-zone] 358x345"]` (상·하단 15%씩 **30% 데드존**) | **공식 CLI 전 항목 `0`** (`small: []`, `zoomInputs: []`, `overflowX: 0`, `noFeedback: []`, `touchNone: []`, `noSelectCallout: 0`, `meta: "width=device-width, initial-scale=1"`) · **`PlayZone` 0% 데드존**(`447.2×447.2`, `top: 0%`/`bottom: 0%`, `touchAction: manipulation`, `y=7%` 시작·`y=93%` 드롭 실증) | **30% 데드존 → `0%` 및 스크롤 갇힘·오터치 `0`건 달성** |
| **Python 알파 합성(src-over) WCAG 2.1 + Machado (2009) CVD 전수 검증** | 일반 **`10/35` FAIL · CVD `13/35` FAIL** (벽면 `1.06~1.13:1`, `stat-pill` `1.00~1.67:1`, 비활성 `Submit` `3.21:1`, `PERFECT ×N` over 노란 블록 `1.27:1`, L1~L6 하단 `1.68~2.93:1`), 인접 층 `ΔE76<15` **8/14쌍** 붕괴, 다크 슬랩 세계관 단절 **`14.06:1`** | **총 `106 / 106`쌍 전원 PASS (`failNormalCount: 0`, `failCvdCount: 0`)** — DOM/4고도 캔버스/라이브 DOM 포함 텍스트 최저 Normal **`6.20:1`** / All-CVD **`5.45:1`** (`≥4.5:1`), 비텍스트 최저 Normal **`3.82:1`** / All-CVD **`3.66:1`** (`≥3.0:1`), 크림 정원 조화 `#fffaf0` vs `#fffaf0` = **`1.00:1`**, 8종 세라믹·목재·테라코타·옥빛 인접 블록 `ΔE76 < 15` **0/8쌍** (최저 `ΔE76`: N **`51.34`** · P **`48.63`** · D **`46.02`** · T **`50.91`**) | **WCAG+CVD `13/35 FAIL → 0/106 FAIL` · 인접 `ΔE` 붕괴 `8/14 → 0/8` · 세계관 `14.06:1 → 1.00:1`** |
| **`0-spin rAF` · `450ms` 쉴드/`touchend` 차단 · 키보드 재시작 · UX #8 · `blur`/`visibilitychange` · `reduced-motion`** | 마운트 즉시 자동 이동, 모바일 중앙 탭 `2ms` 오버레이 소멸·`4.4ms` 쉴드 관통, 전역 `keydown`이 `Stack again` `Enter`/`Space` 100% 차단·`Ctrl+Space`/`repeat` 미가드, 게임오버 `rAF` **`181 calls/1500ms` (`120.7 fps`)**, RM `.anim-float` `3/3` 고착·`<Confetti>` 1개, UX #8 무확인·`blur`/`visibilitychange` 미정지 | **전 프로브 PASS**: ① **콜드 `ready` 게이트**(`gateReadyVisible=true`, `movedWithoutInput=false`) ② **`0-spin rAF`**(`ready=0`, `paused=0`, `overSettled=0` calls / 1500ms) ③ **`450ms` 쉴드 + `550ms` compat-click 차단**(`dataOverlayGuard="true"`, `overlayPointerEvents="none"`, `50ms`·`470ms` 조기 클릭 모두 차단 후 `>550ms` 정상 재시작) ④ **키보드/포커스**(`canvasTabIndex=0`, `Ctrl+Space`·`repeat` 차단, `P`/`Escape` 정지·재개, 게임오버 `tower-play-again-btn` 자동 포커스 및 `Enter`/`Space` 재시작 통과) ⑤ **UX #8 `tower-confirm-reset`**(`Cancel` 점수 보존/`Restart` `ready` 0 초기화) ⑥ **`blur`·`visibilitychange(hidden)` 자동 정지** 및 복귀 시 정지 유지 ⑦ **`reduced-motion`**(`stuckAnimFloatRemaining=0`, `confettiCanvasMounted=0`, `visibleConfettiCount=0`, 게임오버 즉시 `rafCallsIn1500msImmediate=0`) | **전 런타임 안전장치·접근성·모션 치명 버그 완전 해소** |
| **자동 게이트 (`vitest` · `build` · `routes` · `consistency`)** | `GameTowerStack.test.tsx`·`towerstack/garden.test.ts` 부재 (`engine.test.ts` 13건) | **`vitest 33/33` 통과** (`towerstack/engine.test.ts` 13 + `towerstack/garden.test.ts` 12 + `GameTowerStack.test.tsx` 8) · **`pnpm build` 325/325**(Tower Stack 경고 0) · **`check-routes` 118+54 OK** · **`consistency --strict` 118쪽 모순 0/미연결 0** | **전항 통과** |

### 1-2. 자연 플레이 3판 실측 (`27e9d412`, 실 타이밍·실 `Date.now`)

| 판 ID | 뷰포트·입력 | 첫 준비(`firstReadyMs`) | 최종 높이 / Best | 모달 제목 / 요약 | `best:tower-stack` | `stats:tower-stack` | `played:all` | 재도전 / 폼 접기 확인 | 콘솔 / 페이지 오류 |
|---|---|---:|---|---|---|---|---|---|---|
| `nat-1-390-touch` | `390×844` 터치 | `845 ms` | `5` / `5` | `New best!` / `Height 5 · Best 5 · Max Perf ×1` | `"5"` | `{"plays":1,"wins":0}` | `["tower-stack"]` | `Stack again` 탭 → `0` (`ready`) | `0 / 0` |
| `nat-2-390-touch-retry` | `390×844` 터치 연전 | `0 ms` | `1` / `5` | `Pagoda complete` / `Height 1 · Best 5 · Max Perf ×0` | `"5"` *(최고 유지)* | `{"plays":2,"wins":0}` | `["tower-stack"]` | 비신기록 리더보드 폼 기본 접힘(`true`) | `0 / 0` |
| `nat-3-1440-desktop` | `1440×900` Space+클릭 | `609 ms` | `5` / `5` | `New best!` / `Height 5 · Best 5 · Max Perf ×1` | `"5"` | `{"plays":1,"wins":0}` | `["tower-stack"]` | `Stack again` 클릭 → `0` (`ready`) | `0 / 0` |
| **요약** | 2뷰포트 3판 | `609~845 ms` | **3/3 완주** | `New best!` / `Pagoda complete` 분기 정상 | 저장·유지 정상 | `plays 1→2` 정상 | 정상 | 폼 접기·재시작 정상 | **총 `0 / 0`** |

### 1-3. 결정적 장면 캡처 12장 (`docs/team/quality/tower-stack-after-2026-12-23/01.png` ~ `12.png`, Before 12장과 1:1 대칭)

전 12장 PNG `IHDR`/`IDAT`/`IEND` 클린 청크(보조 청크 0, 0 pixel diff), `mtime: 2026-12-23T00:00:00Z`, Before 12장과 12/12 해상도 완전 일치(`720×1480` · `780×1688` · `1440×900`), 12장 전수 육안 검수 완료, 콘솔/페이지 오류 `0/0`:

| 파일 | 뷰포트 (PNG 픽셀 · 크기) | `scrollY` | HUD (`w×h` · 행) | 보드 (`w×h`) | SHA-256 | 장면 요약 (`overflowX=0`, `foldClipPx=0`, `stickyOverlapPx=0`) |
|---|---|---:|---|---|---|---|
| `01.png` | `360×740` (`720×1480` · `133,637 B`) | `0` | `344×44` (1행) | `344×442.4` | `9723d1996909eb8324d9ceaa8a7a4cb5c43b2ec5308e93cf9b3f8f4b64a9e51a` | 소형 모바일 초기 화면(`ready` 게이트 `Tap to start`, 1행 `44px` HUD, 2.5D 석재 기단·등불·10F 눈금, 힌트+PLAY NEXT 원스크린) |
| `02.png` | `360×740` (`720×1480` · `139,670 B`) | `0` | `344×44` (1행) | `344×442.4` | `fd7c625e786016f2d6d66016b0421a6df27093b822fc02a25957c90180f08755` | 소형 모바일 초반 드롭·잘림(`Height 3`, `Best 3`, 좌측 컬러 2.5D 회전 슬리버 낙하, `+1` 인캔버스 콜아웃, `BEST 3` 선) |
| `03.png` | `360×740` (`720×1480` · `161,372 B`) | `200` | `344×44` (1행) | `344×442.4` | `c7ad945a5645be7d5fcd10bfd1d90c4cc15b36f673b1b4d5676d86f6169d5920` | 소형 모바일 하단 스크롤(`scrollY=200`, 스티키 헤더-HUD 충돌 `0px`, 모바일 전용 안내 및 하단 `PLAY NEXT`) |
| `04.png` | `390×844` (`780×1688` · `178,129 B`) | `0` | `360×44` (1행) | `360×463.2` | `5fda75fe78adb5967e701730ed3f75536b901fd99e17ae65846b9040ad6ddb7e` | 표준 모바일 초기 화면(`GARDEN_PAPER_BOARD` 크림 종이 판, 2.5D 석재 기단, 플랫 SVG 음소거/일시정지, 1행 `44px` HUD) |
| `05.png` | `390×844` (`780×1688` · `186,313 B`) | `0` | `360×44` (1행) | `360×463.2` | `804705e8c08cc225c565f5646af815534543d3d1f39400c9a380424d45f5fc3c` | 표준 모바일 연속 퍼펙트 콤보(`Height 3`, `PERFECT ×3` 콜아웃·골든 리플·스파크 꽃잎·HUD 3피프 점등) |
| `06.png` | `390×844` (`780×1688` · `182,401 B`) | `0` | `360×44` (1행) | `360×463.2` | `26ea0e5b7841c1358f9746a9f7112416b56bf0a3e3ae012ae65cc1a91a5dae35` | 표준 모바일 오버행 잘림(`Height 4`, 우측 인디고 2.5D 회전 슬리버 낙하, 좁아진 블록·`+1` 콜아웃) |
| `07.png` | `390×844` (`780×1688` · `189,752 B`) | `0` | `360×44` (1행) | `360×463.2` | `ae2f6bad1b16e3e24ccc5522de2eb482fec18b571e8a2167554b49f6bd79fdc9` | 표준 모바일 고층 타워(`Height 13`, 골든 노을 하늘·`10F` 눈금·`BEST 13` 기준선·8종 질감 적층·좌측 회전 슬리버) |
| `08.png` | `390×844` (`780×1688` · `249,916 B`) | `0` | `360×44` (1행) | `360×463.2` | `579856f2fd9f337c386235d5b73a68a88c2762a31c91e486411734532cc08748` | 표준 모바일 게임오버 `New best!`(`Height 14 · Best 14 · Max Perf ×8`, 전체 석탑 줌아웃 리캡, 단일 `Stack again` CTA, 고대비 `Submit`) |
| `09.png` | `1440×900` (`1440×900` · `92,724 B`) | `0` | `380×44` (1행) | `380×487.4` | `b07ae9d65ed3f3683d6ef89bbd28e93ba833e7f192602385d38d7077aad91664` | 데스크톱 초기 화면(크림 정원 종이 판, `Click or press Space to start`, 2.5D 석재 기단, 1행 `44px` HUD) |
| `10.png` | `1440×900` (`1440×900` · `94,977 B`) | `0` | `380×44` (1행) | `380×487.4` | `0a4e41733e2897d90d240b5123bb82a2868b19142f56380262c64542ca8e80d2` | 데스크톱 연속 퍼펙트 콤보(`Height 3`, `PERFECT ×3` 콜아웃·골든 리플·스파크·3피프 점등) |
| `11.png` | `1440×900` (`1440×900` · `94,670 B`) | `0` | `380×44` (1행) | `380×487.4` | `877a912dfd6917b244794691ed18e930c1e554820f84d07aa15807519a0d022d` | 데스크톱 고층 타워(`Height 12`, 골든 노을 하늘·`10F` 눈금·`BEST 12` 기준선·좌측 인디고 회전 슬리버) |
| `12.png` | `1440×900` (`1440×900` · `117,372 B`) | `0` | `380×44` (1행) | `380×487.4` | `9683fb81d47c0eb63318677b3c27f94f184f3bcf0e0007ee8030142b34b425ca` | 데스크톱 게임오버 비신기록(`Pagoda complete`, `Height 3 · Best 12`, 전체 석탑 줌아웃 리캡, 리더보드 접기 토글, 단일 `Stack again` CTA) |

---

## 2. 역순 이중 블라인드 X/Y 3인 확정 집계 (D-1210-07 정본 · 누적 31전 31승 만장일치 · 역순 공동 2위 페어 Δ `+4.00` · 역순 `r2` 출시 가능)

작성·구현 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`ts-xy-1-1223`, `ts-xy-2-1223`, `ts-xy-3-1223`)에게 중립 파일명(`01.png`~`12.png`)·PNG 메타데이터 클린(`IHDR`/`IDAT`/`IEND` 전용, 0 pixel diff)·`mtime` 통일(`2026-12-23T00:00:00Z`)·SHA-256 **72/72** 검증(`r1`: `X=After, Y=Before` / `r2`: `X=Before, Y=After` 역순 / `r3`: `X=After, Y=Before`, `X!=Y` 36/36, 힌트 파일 0개)을 통과한 역순 번들만 전달해 단독 비교 채점했다.

| 리뷰어 | 번들(순서) | 승자 | After (/10) · 판정 | Before (/10) · 판정 | 페어 Δ (/10) | After 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | Before 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | 8축 Δ |
|---|---|---|---:|---:|---:|---|---|---:|
| `ts-xy-1-1223` | `r1` (`X=After, Y=Before`) | **X (After)** | **7.6** · 조건부 출시 | 3.2 · 출시 불가 | **+4.4** | `[3, 2, 2, 2, 2, 2, 2, 3]` = **18** | `[1, 1, 1, 1, 1, 1, 1, 0]` = **7** | **+11** |
| `ts-xy-2-1223` | `r2` (`X=Before, Y=After` · **역순**) | **Y (After)** | **7.4** · **출시 가능** | 3.4 · 출시 불가 | **+4.0** | `[3, 2, 2, 2, 2, 2, 2, 3]` = **18** | `[1, 1, 1, 1, 1, 1, 1, 0]` = **7** | **+11** |
| `ts-xy-3-1223` | `r3` (`X=After, Y=Before`) | **X (After)** | **7.1** · 조건부 출시 | 3.5 · 출시 불가 | **+3.6** | `[2, 2, 2, 2, 2, 2, 2, 3]` = **17** | `[1, 1, 1, 1, 1, 1, 1, 0]` = **7** | **+10** |
| **확정 집계** | **역순(`r2`) 포함 3/3 만장일치 (누적 31전 31승)** | **3/3 After 승** | **평균 7.37** · **중앙값 7.40** *(편차 `0.5 ≤ 2.0`, **1인 출시 가능 · 2인 조건부 출시**)* | **평균 3.37** · **중앙값 3.40** *(편차 `0.3 ≤ 2.0`, 3/3 출시 불가)* | **평균 +4.00** *(중앙값 `+4.00`, 사전 기준선 `4.23` 대비 **+3.14**)* | **8축 항목별 중앙값 `[3,2,2,2,2,2,2,3]` = `18 / 24`** *(개별 `18 / 18 / 17`, 합계 중앙값 동일 `18 / 24`)* | **8축 3/3 완전 동일 `[1,1,1,1,1,1,1,0]` = `7 / 24`** *(개별 `7 / 7 / 7`)* | **+11** *(개인 +11/+11/+10 · 기준선 `9→18` **+9**)* |

- **D-1210-07 판정**: **누적 31전 31승 만장일치 After 승 (3/3) · 역순 이중 블라인드 역대 공동 2위 페어 Δ `+4.00` · 역순 리뷰어(`r2`) 단독 `출시 가능`(`7.4/10`, `18/24`) 획득** — After 평균 **`7.37 / 10.0`**(중앙값 `7.40`, 편차 `0.5 ≤ 2.0`)이 페어 Before 평균(**`3.37 / 10.0`**, 페어 평균 Δ **`+4.00`** · 중앙값 **`+4.00`**)과 PR #994 단독 기준선(**`4.23 / 10.0`**, Δ **`+3.14`**)을 모두 크게 상회해 사전 점수 목표(**`≥ 7.2 / 10`**, 개선폭 **`Δ ≥ +3.0`**)와 장부 목표(**`9 → 18 / 24`**, `Δ +9`)를 **전항 정확히 달성·초과**했다 *(참고: 장부 실측 기준 역순 이중 블라인드 페어 Δ는 `space-shooter` `+4.10` 1위 직후 `tower-stack` `+4.00` · `battleship` `+4.00`이 공동 2위이며, 비역순 포함 전체 페어 Δ 참고 상위는 `reaction-time` `+4.30`·`simon` `+4.23`·`breakout`/`hangman` `+4.13`·`space-shooter` `+4.10` 순이다. `출시 가능` 판정은 최근 역순 단독 `r2` 구간에서 `rock-paper-scissors` `r2` `7.5/10`에 이어 2번째이며, 장부 전체 역순 기준으로는 `dots-and-boxes` 3/3·`flappy` 2/3·`rock-paper-scissors` 1/3에 이어 4번째 `출시 가능` 판정 포함 게임이다)*.
- **3인 공통 승부 요인**: ① `GARDEN_PAPER_BOARD` 크림 종이 정원 판 + 2.5D 석재 기단·등불·8종 세라믹/목재/테라코타/옥빛 블록·4구간 고도 스카이(아침 정원→골든 노을→황혼→별빛)로 밤 네온 단절을 완전 해소(`세계관` 3/3 만장일치 만점 `3/3`, `첫 10초` 만점 `3/3`), ② 4뷰포트 1행 `44px` 고정 HUD(`3자리 Best 120` 무붕괴)·`foldClipPx=0`·`stickyOverlapPx=0`·`106/106` WCAG+CVD `0실패`·인접 블록 `ΔE ≥ 46.02`, ③ 블록 색 연동 2.5D 회전 절단 조각·골든 리플/스파크/`PERFECT ×N`·`10F` 고도 눈금·`BEST` 기준선·게임오버 전체 석탑 줌아웃 리캡 및 단일 `Stack again` CTA + `450ms` 쉴드·`0-spin rAF`·UX #8 확인 모달 완비.

---

## 3. 사전 가설 (`Ha · Hb · Hc`) 실측 Δ 비교 및 장부 갱신 (`9 / 24 → 18 / 24`, `+9`)

> **총괄 및 산술 정합**: 장부 8축은 블라인드 3인 항목별 중앙값 **`[3, 2, 2, 2, 2, 2, 2, 3]` = 합계 `18 / 24`**(개인 합계 `18 / 18 / 17`, 합계 중앙값 동일 `18 / 24`)로 확정하며, 사전 장부(PR #994, `2646f586`) **`9 / 24`**(`[1, 1, 1, 1, 1, 1, 2, 1]`) 대비 실측 **Δ `+9`**로 사전 가설 총 Δ **`+9`**(`9 → 18 / 24` 목표)를 **정확히 달성**했다. 8개 축 중 7개 축이 달성·초과(`첫 10초` `1→3` +2로 가설 `+1` 대비 `+1` 초과·만점, `세계관` `1→3` +2 만장일치 만점, `조작감`/`손맛`/`읽기 쉬움`/`난이도 곡선`/`다시 하고 싶음` 각 `+1` 달성)했으며, `모바일 390`은 사전 장부 기준이 이미 `2`여서 장부 변동은 `2→2`(`0`, 가설 `+1` 대비 `-1`)이나 페어 비교에서는 3/3 전원 `1→2` 상향해 **전 8축 3/3 전원 상향 · 반증 축 `0`건**이다.

| 가설 | 대상 축 (사전 가설) | 기준 장부 (PR #994) | 사후 장부 (PR #991) | 장부 실측 Δ | 블라인드 페어 3인 (Before → After) | 판정 및 근거 |
|---|---|---:|---:|---:|---|---|
| **Ha** | 첫 10초 (`+1`, `1→2`) | 1 | **3** | **+2 (초과 달성 · 만점)** | `1→3`, `1→3`, `1→2` (3/3 상향, 중앙값 `3`) | **초과 달성 (+2 · 만점)** — 콜드 `ready` 게이트(`Tap to start`/`Click or press Space to start`), 1행 `44px` HUD, `360×740` 보드·힌트·PLAY NEXT 원스크린, 2.5D 석재 기단·좌우 반사벽·`10F` 눈금으로 첫 10초 인지 완성 |
| **Hb** | 조작감 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — `450ms` 오버레이 쉴드 + `550ms` `touchend` compat-click 차단, 게임오버 `Stack again` 자동 포커스 및 `Enter`/`Space` 재시작 복구, `Ctrl+Space`/`repeat` 가드, `P`/`Escape` 및 `blur`/`visibilitychange` 자동 정지, UX #8 `tower-confirm-reset` 확인 모달, `PlayZone` 0% 데드존 |
| **Hb** | 손맛 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 블록 색 연동 2.5D 회전 절단 조각, 골든 쇼크웨이브 리플·꽃잎 스파크·스쿼시 바운스·확장 글로우, `0-spin rAF`(`ready/paused/over` 0회/1500ms), `reduced-motion` 고착 0·컨페티 0·즉시 rAF 0 |
| **Ha** | 읽기 쉬움 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — Python src-over WCAG 2.1+Machado CVD **`106/106` `0실패`**(텍스트 최저 N `6.20`/CVD `5.45`, 비텍스트 N `3.82`/CVD `3.66`), 인접 블록 `ΔE76 ≥ 46.02`(0/8 붕괴), 모순 카피·모바일 `Space`/`click` 누수 제거 *(인캔버스 `BEST`/`+1` 이동 블록 겹침은 PR #998에서 보강)* |
| **Hc** | 난이도 곡선 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 4구간 고도 스카이(아침→골든 노을→황혼→별빛), `10F` 마일스톤 눈금·다음 마일스톤 안내(`Next: 10F/20F`), 3피프 퍼펙트 스트릭 및 폭 회복(`+6W`·`WIDE +`) 피드백 |
| **Hc** | 다시 하고 싶음 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 게임오버 전체 석탑 줌아웃 리캡, `BEST N` 수평 기준선, `Height`/`Best`/`Max Perf` 3열 요약, 단일 `Stack again` CTA 및 비신기록 리더보드 접기 토글, 자연 3판 오류 `0/0`·`best:tower-stack`/`stats:tower-stack` 무결성 |
| **Ha** | 모바일 390 (`+1`, `2→3`) | 2 | **2** | **0 (장부 유지 · 페어 3/3 상향)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **페어 3/3 상향 (장부 목표 대비 `-1` 정직 기재)** — `360`/`390` 콜드 `CLS 0`, 3자리 `Best 120` 1행 `44px` HUD(`hudJumpPx=0px`), `foldClipPx=0`, `stickyOverlapPx=0`, `ux-audit` `0/0/0/0` 달성했으나, 모바일 신기록 시 리더보드 폼 펼침 밀도 및 `touch-action: none` 보강 여지로 3점 보류 *(PR #998에서 반영)* |
| **Ha** | 세계관 (`+2`, `1→3`) | 1 | **3** | **+2 (달성 · 만점)** | `0→3`, `0→3`, `0→3` (3/3 상향, 만장일치 `3`) | **달성 (+2 · 3/3 만장일치 만점)** — `GARDEN_PAPER_BOARD` 크림 종이 정원 판(`1.00:1`)·2.5D 석재 기단·정원 등불·8종 세라믹/목재/테라코타/옥빛 질감 블록·플랫 SVG·`GameOverlay tone="cozy"`로 3/3 만장일치 만점 |
| **합계** | **8축 총합** | **9 / 24** | **18 / 24** | **+9 (목표 정확 달성)** | **항목별 중앙값 `18/24` (개인 `18·18·17`, 합계 중앙값 `18/24`) vs 페어 Before `7/24` (3/3 동일 `7/24`)** | **목표 `18/24`(`Δ +9`) · `≥7.2/10`(`7.37/10`) · `Δ≥+3.0`(페어 `+4.00` / 기준 `+3.14`) 전항 달성·초과 · 반증 `0`건 · 역순 `r2` `출시 가능` 획득** |

---

## 4. 3인 공통 보완 과제 Top 3 (후속 S-폴리시 PR #998 [`07bf2c30`]에서 이미 머지 완료)

3인 평가(1인 `출시 가능` · 2인 `조건부 출시`, 평균 `7.37/10`, `18/24`)에서 공통 도출된 보완 과제 Top 3를 실측 기준 커밋 `27e9d412` 시점 사실대로 정직하게 기록한다. *(본 문서는 `27e9d412` 실측 기준 전용이며 코드 수정 0; 아래 Top 3 전 항목은 후속 S-폴리시 **PR #998 [`07bf2c30`]**에서 4파일 비고위험 범위로 이미 머지 완료됐다.)*

1. **인캔버스 `BEST`/`PERFECT`/`+1` 배지 이동 블록 충돌 제거 + 캔버스 이음새/초기 블록 여백** (`src/lib/games/towerstack/garden.ts:1237-1261, 1358-1392`, `01.png`·`02.png`·`05.png`·`06.png`·`11.png`):
   - `BEST N` 태그가 이동 블록의 하단/좌측 동선과 겹치고(`06.png`, `11.png`), `PERFECT ×3`/`+1` 콜아웃이 이동 블록 근처에 떠 시야를 부분 가리며, 초기 대기 블록의 좌측 벽 레일 맞닿음 및 하단 이음새 여백을 다듬을 여지가 있음 → **PR #998 [`07bf2c30`] 머지 완료**.
2. **게임오버 HUD `New` 버튼 슬롯 유지 + 실선 `Pause` 비활성 스타일 + `:focus-visible` 정교화** (`src/components/games/GameTowerStack.tsx:124-143, 1113-1139`, `01.png`·`04.png`·`08.png`·`12.png`):
   - 게임오버 시 상단 `New` 버튼에 `invisible`이 걸려 우측 HUD 슬롯이 비어 보이고(`08.png`, `12.png`), 비활성 `Pause` 버튼의 점선 테두리(`border-style: dashed`)가 정원 버튼 문법 대비 튀며, 포커스 링 스타일 정합성을 한 단계 다듬을 여지가 있음 → **PR #998 [`07bf2c30`] 머지 완료**.
3. **모바일 신기록 리더보드 기본 접힘 + `STREAK` 라벨 + 5F/10F/20F 파고다 처마/피버 + 맥락형 종료 타이틀 + 모바일 `touch-action: none`** (`src/components/games/GameTowerStack.tsx:1068-1097, 1169-1177, 1321-1397`, `src/lib/games/towerstack/garden.ts:245-338, 1203-1235`, `04.png`·`08.png`·`12.png`):
   - 모바일 `New best!` 모달(`08.png`)에서 리더보드 입력 폼이 기본 펼쳐져 리캡 창이 좁아지고, HUD 스트릭 피프 칸에 `STREAK` 명시 라벨이 없으며, `5F/10F/20F` 석탑 처마/피버 시각 보상·맥락형 종료 타이틀·모바일 플레이 중 `touch-action: none` 전환 보강 여지가 있음 → **PR #998 [`07bf2c30`] 머지 완료**.

---

## 5. 주요 코드 줄 번호 교차 검증 (`git show 27e9d412:<path> | nl -ba`)

- `src/lib/games/towerstack/garden.ts`: `:11-15` (`VIEW_H = 416`, `BLOCK_H = 24`, `BASE_REST_Y = 310`), `:21-26` (`OVERLAY_SHIELD_MS = 450`, `POINTER_COMPAT_CLICK_MS = 550`, `COMBO_PIPS_COUNT = 3`, `ALTITUDE_STEP = 10`), `:32-95` (`TOWER_COLORS` DOM·HUD·오버레이 정원 팔레트), `:115-212` (`BLOCK_MATERIALS` 8종 세라믹·목재·테라코타·옥빛 블록), `:214` (`blockMaterialForLevel`), `:245-338` (`ALTITUDE_BANDS` 4구간 고도 스카이), `:340, :349, :368, :387-413` (`altitudeBandFor`, `nextMilestoneFor`, `lerpHex`, `skySampleFor`), `:417, :421` (`worldTopOf`, `cameraTargetFor`), `:436-467` (`evaluateDropFeedback`), `:469-501` (`towerHintCopy` 모바일/데스크톱 분리), `:551-577` (`TowerEffectsState`, `createTowerEffects`), `:579-605` (`spawnSlivers`), `:609-666` (`spawnLandFeedback`), `:668-773` (`hasActiveEffects`, `stepTowerEffects`), `:838-936` (`draw25DBlock`), `:938-1044` (`drawPedestalAndGarden`), `:1046-1063` (`drawWallGuides`), `:1065-1097` (`drawPillTag`), `:1099-1393` (`drawGardenTower` — `:1178` `recapZoom` 전체 석탑 줌아웃, `:1203-1235` `10F` 고도 눈금, `:1237-1261` `BEST` 기준선, `:1358-1392` 인캔버스 콜아웃).
- `src/components/games/GameTowerStack.tsx`: `:46-280` (`TOWER_STYLE` — `:72-111` 1행 `44px` 고정폭 HUD, `:112-131` 버튼/비활성 점선, `:132-143` `:focus-visible`·이중 인셋 캔버스 링, `:185-187` `data-overlay-guard="true"` `pointer-events: none`, `:264-279` `prefers-reduced-motion: reduce` 0-잔상·컨페티 숨김), `:282-349` (`SoundOnIcon`, `SoundOffIcon`, `PauseIcon`, `PlayIcon`, `SparkStarIcon`, `PagodaMiniIcon` 플랫 SVG), `:367-395` (`trapTabInDialog` 3모달 포커스 트랩), `:397` (`GameTowerStack`), `:466-491` (`armOverlayGuard`, `stopLoop`), `:494-572` (`draw`, `frame` 0-spin rAF 루프, `startLoop`), `:608-646` (`pauseGame`, `resumeGame`, `togglePause`), `:649-759` (`doDrop` — `ready→playing`, `recordFinish`, `best:tower-stack` 저장), `:762-810` (`restart`, `requestReset` UX #8 확인), `:890-906` (`window.blur`·`visibilitychange` 자동 정지), `:908-988` (`onKeyDown` 수정자/`repeat`/`isComposing` 가드·3모달 Tab 트랩·`P`/`Escape`·`450ms` 쉴드·게임오버 포커스 `Stack again` `Enter`/`Space` 허용), `:990-1023` (`onPointerDown`, `onPointerEnd`, `isPlayAgainBlocked` `450ms`/`550ms` 가드, `onPlayAgainClick`), `:1033-1141` (`data-tower-root`, `game-shell-header` 1행 `44px` HUD, `:1069` `tower-combo-pill`, `:1103` `tower-mute-btn`, `:1115` `tower-pause-btn`, `:1128` `tower-new-btn`), `:1155` (`stack-board` `tabIndex`), `:1169-1177` (`PlayZone top=0 bottom=0 axis="manipulation"`), `:1180-1218` (`gate-ready`/`tower-drop-cue`), `:1221-1268` (`gate-paused`), `:1271-1318` (`tower-confirm-reset` UX #8 확인 모달), `:1321-1397` (`<GameOverlay tone="cozy" compact keepSeat quietNext>` — `:1347` `tower-result-summary`, `:1379` `tower-play-again-btn`, `:1388` `tower-toggle-submit`), `:1402-1409` (`tower-hint`).
- `src/lib/games/gardenRollout.ts`: `:150` (`ROLLOUT_WAVES`), `:265` (`GARDEN_PAPER_BOARD` 편입), `:275` (`GARDEN_CANVAS`).
- `src/lib/games/loadingBox.ts`: `:58` (`'tower-stack': { m: { a: 285, b: 0.7, max: 536 }, d: 566 }`).
