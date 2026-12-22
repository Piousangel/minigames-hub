# Number Memory (`number-memory`) PR #982 사후 역순 이중 블라인드 X/Y 채점 및 장부 실측 Δ 확정

> 단계: 사후 검증 문서 전용 PR (게임 코드·엔진·`RULES.md`·`package.json` 변경 **0**) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 리마스터 구현 PR: **PR #982** (`7bc8be352f0e8a47501ecf5a1d61debfb94d5b07`, `7bc8be35`)
> After 실측·캡처 기준 SHA: **`7bc8be352f0e8a47501ecf5a1d61debfb94d5b07`** (`7bc8be35`, PR #982 + PR #983 머지 `origin/main` `70adfc945a5107b43ac46dafc4914ca0a6fb6831` 정적 빌드 `out/`에서 게임 코드 동일 상태로 실측·캡처)
> Before 비교 기준 SHA: **`217c3258028be245c82c1f66a6206271cd0843ed`** (`217c3258`, PR #983, [기준 채점 보고서](number-memory-baseline-2026-12-22.md))
> 캡처 경로: `docs/team/quality/number-memory-after-2026-12-22/01.png` ~ `12.png` (12장 · 기존 Before `docs/team/quality/number-memory-before-2026-12-22/01.png`~`12.png` 및 `number-memory-217c3258-before-log.json` 무수정 보존) · 계측 로그 `docs/team/quality/number-memory-after-2026-12-22/number-memory-7bc8be35-after-log.json` (`baseUrl: "static-out-bundle"`, 프로덕션 `out/`, `/api/**` 목 응답)

---

## 1. Before (`217c3258`) vs After (`7bc8be35`, PR #982) 실측 비교

프로덕션 정적 빌드(`pnpm build` → `out/`, 325/325 정적 페이지)를 100% 헤드리스 Playwright(`headless: true`)로 띄우고 Before(`217c3258`)와 동일한 1:1 조건(`360×740`·`360×780`·`390×844` 터치 `dpr=2`, `1440×900` 데스크톱 `dpr=1`, `/number-memory?ref=qa`, `/api/**` 목 응답, 자연 플레이 3판 실 `Math.random`·실 `Date.now`)에서 실측·캡처했다.

### 1-1. 4뷰포트 레이아웃·HUD 안정성·터치·대비·CVD·조작 가드·자동 게이트 실측

| 항목 | Before (`217c3258`, PR #983) | After (`7bc8be35`, PR #982) | 변화·판정 |
|---|---|---|---|
| **4뷰포트 1행 `44px` HUD (`360×740`·`360×780`·`390×844`·`1440×900`)** | `idle` 중복 `Start` CTA **2개**(`idleStartButtonCount: 2`), `New Game` 전환 시 폭 변동, OS 3D 스피커(`🔊`) | **전 4뷰포트 5단계(`idle`/`show`/`correct`/`input`/`over`) 1행 `44px` 고정** (`360`: `352×44` / `390`: `382×44` / `1440`: `600×44`, `hudRows=1`, `maxHudJumpPx=0px`, `newGameLines=1`, `idleStartButtonCount=1`, 플랫 SVG `SoundSvg`) | **중복 `Start`·OS 이모지 제거 및 전 단계 `0px` HUD 안정화** |
| **5단계 보드 높이·폴드 클리핑·모달 넘침·가로 넘침** | 매 라운드 보드 높이 요요 **`+54 ~ +170px`**(`360`: `246→354→416`, `390`: `268.5→354→416`, `1440`: `300→354→416`) | **전 4뷰포트 5단계 보드 높이 `468px` 완전 고정 (`maxBoardStretchPx=0px`) · `maxOverflowX=0px` · `maxFoldClipPx=0px` · `overlayPanelOverflowPx=0px` · `overlayScrollOverflowPx=0px`** (`firstReadyMs: 375 / 373 / 364 / 361 ms`, 오류 `0/0`) | **보드 요요 `+54~170px → 0px` 및 전 뷰포트 폴드 내 완결 수용** |
| **콜드 로드 `CLS` (`360×740` / `360×780` / `390×844` / `1440×900`)** | `0 / 0 / 0 / 0.01517` (`1440` 하단 섹션 이동) | **모바일 3뷰포트 콜드 `0 / 0 / 0` · 데스크톱 `1440×900` `0.00404`** (`clsEntries: 3건`, `0.00384 + 0.00007 + 0.00012`) | **모바일 `0` 유지 및 `1440` CLS `73%` 감소 (`0.01517 → 0.00404`)** |
| **`scripts/ux-audit.mjs` (`390×844` 터치) & 확장 4페이즈 감사** | 공식 CLI `0/0/0/0`, 확장 `over` **`small: 1건`** (`overlay-leaderboard` `177×16px`) | **공식 CLI `0 / 0 / 0 / 0`** (`small: []`, `zoomInputs: []`, `overflowX: 0`, `noFeedback: []`) · **확장 4페이즈 보드·오버레이(`board`) 내부 `0 / 0 / 0 / 0`** (`overlay-leaderboard` `min-h-11` 해소; ※ `over` 단계 페이지 하단 공용 `#leaderboard` 섹션 `at:"main"`이 `best>0` 시 노출되며 `small 3 / zoomInputs 1`은 공용 영역으로 분리 기록) | **공식 `0/0/0/0` 및 게임 보드·오버레이 터치 결함 `0`건 달성** |
| **Python 알파 합성(src-over) WCAG 2.1 + Machado (2009) CVD 전수 검증** | 일반 **`16/41` FAIL · CVD `16/41` FAIL** (카운트다운 빈 트랙 `1.00:1` 불가시, 보드/입력창/키패드 면 `1.00:1`·테두리 `1.67:1`, 비활성 `✓` `3.44:1`·`Submit` `3.02:1`, Deutan 정답↔오답 `ΔE=2.6`, 다크 슬랩 세계관 단절 `14.06~15.06:1`) | **총 `54`쌍 검증(`NM_COLORS` + 공용 `GameOverlay` cozy/garden 라이브 토큰): 일반 시력 `54 / 54` 전원 PASS (`normalFailCount: 0`) · 텍스트 `30 / 30`쌍 4시각(N/P/D/T) 전원 PASS (최저 `4.66:1 ≥ 4.5:1`)** · 크림 정원 조화 `deskBg vs gardenPaper = 1.25:1`, `cardBg vs gardenPaper = 1.00:1` · Diff `correctBg vs wrongBg` `ΔE76` = N `90.7` / P `69.5` / D **`65.2`** / T `99.3` · *(※ `anyCvdFailCount: 1` 정직 메모: 빈 진행 슬롯 안쪽 채움 대비 `slotEmptyBg #9b8364 vs panelBg #f4ead7`가 Deutan `2.96:1`로 0.04 경계 미달; 단 슬롯 바깥 경계 `vs cardBg #fffaf0`는 4시각 모두 `≥3.38:1` 통과 — 해당 경계치도 후속 S-폴리시 PR #989 [`962f5097`]에서 `5.28:1`로 해소 완료)* | **일반 시력 `16/41 FAIL → 0/54 FAIL` · Deutan Diff `ΔE 2.6 → 65.2` 대폭 개선** |
| **키보드·포커스 · `400ms` 쉴드 · UX #8 · `visibilitychange`/`blur` · `reduced-motion` · 고레벨(12자리) 오버플로** | 포커스 버튼 `Enter` 하이재킹(즉시 게임오버), `Ctrl+1`/`Meta+2` 누수, `e.repeat` 즉시 재시작, `400ms` 쉴드 부재(`53ms` 관통), UX #8 무확인 리셋, `visibilitychange`/`blur` 미정지, `reduced-motion` 3종 잔여(`.nm-bar-run` 실행·`+1` 2개 영구 고착·`<Confetti>` 1개), 키패드 `14px`, Level 12 9+3 `break-all`·입력창 `overflowPx: 2` | **6대 프로브 전항 PASS**: ① 포커스 `Digit 1` `Enter` 비하이재킹(`1` 정상 입력·게임오버 `false`), `Ctrl+1`/`Meta+2`/`Alt+3`/`e.repeat` 차단, 모바일 키패드 **`20px`**, 이중 인셋 `:focus-visible` 링 ② **`400ms` 쉴드 실증**(`earlyCheckMs=3ms` 시점 `data-overlay-guard="true"`·`pointer-events: none`·조기 `Enter` 차단 → 420ms 후 `false`/`auto` 해제) ③ **UX #8 `nm-reset-confirm`**(Level 3 `New` → 다이얼로그 노출·`Keep Going` 유지·`Restart` Level 1 초기화) ④ **`visibilitychange`/`blur` 일시정지**(Level 3 `1900ms` 중 `2300ms` 숨김 후 `data-paused="true"`·`nm-paused-veil` 유지·`Resume` 정상 전환) ⑤ **`prefers-reduced-motion` `0`-잔상**(카운트다운 `.nm-bar-run` 미사용 `runningAnimationsCount=0`, 2레벨 후 잔여 `+1` `0개`, 가시 `<Confetti>` `0개`, `nm-shake` 미적용) ⑥ **Level 8/10/11/12 청킹·무오버플로**(모바일 Level 12 균형 6+6 2행 `[["985","381"],["355","367"]]`, 데스크톱 1행 4청크 `[["273","855","644","143"]]`, 전 구간 `inputOverflowX=0`, 패딩 모바일 `16px`/데스크톱 `20px`) | **전 조작·안전장치·모션·고레벨 결함 전면 해소** |
| **자동 게이트 (`vitest` · `build` · `routes` · `consistency`)** | `garden.test.ts` 부재, `GameNumberMemory.test.tsx` 2건 (`engine.test.ts` 13건) | **`vitest 41/41` 통과** (`numbermemory/garden.test.ts` 17 + `numbermemory/engine.test.ts` 13 + `GameNumberMemory.test.tsx` 11) · **`pnpm build` 325/325**(Number Memory 경고 0) · **`check-routes` 118+54 OK** · **`consistency --strict` 118쪽 모순 0/미연결 0** | **전항 통과** |

### 1-2. 자연 플레이 3판(+재시도) 실측 (`7bc8be35`, 실 `Math.random`·실 `Date.now`)

| 판 ID | 뷰포트·입력 | 첫 준비(`firstReadyMs`) | 통과 레벨 → 종료 | 모달 제목 / 오답 Diff 표시 | `best:number-memory` | `stats:number-memory` | `played:all` | 재도전 | 콘솔 / 페이지 오류 |
|---|---|---:|---|---|---|---|---|---|---|
| `nat-390-touch` | `390×844` 터치 키패드 | `353 ms` | Lv 1→3 통과 · Lv 4 오답 | `New Best · 3 Digits` / **표시 (`true`)** | `"3"` | `{"plays":1,"wins":0}` | `["number-memory"]` | `Play Again` → Lv 1 정상 | `0 / 0` |
| `nat-360-touch` | `360×740` 터치 키패드 (2연속) | `351 ms` | 1판 Lv 1→2 · Lv 3 오답 / 2판 Lv 1 오답 | `New Best · 2 Digits` · `Missed at Level 1` / **표시 (`true`/`true`)** | `"2"` | `{"plays":1→2,"wins":0}` | `["number-memory"]` | 정상 | `0 / 0` |
| `nat-1440-desktop-kbd` | `1440×900` 물리 키보드 | `346 ms` | Lv 1→4 통과 · Lv 5 오답 | `New Best · 4 Digits` / **표시 (`true`)** | `"4"` | `{"plays":1,"wins":0}` | `["number-memory"]` | 400ms 후 `Enter` → Lv 1 정상 | `0 / 0` |
| **요약** | 3뷰포트 3판(+재시도) | `346~353 ms` | **3/3 완주·재도전 정상** | **3/3 자릿수별 오답 Diff 표시** | 저장 정상 | `plays 1→2` 정상 | 정상 | 정상 | **총 `0 / 0`** |

### 1-3. 결정적 장면 캡처 12장 (`docs/team/quality/number-memory-after-2026-12-22/01.png` ~ `12.png`, Before 12장과 1:1 대칭)

전 12장 PNG `IHDR`/`IDAT`/`IEND` 클린 청크(`metadataLeakCount: 0`), `mtime: 2026-12-22T00:00:00Z`, Before 12장과 12/12 해상도 완전 일치(`dimsMatchBefore: true`), 12장 전수 육안 검수 완료, 세션 콘솔/페이지 오류 `0/0`:

| 파일 | 뷰포트 (PNG 픽셀 · 크기) | `scrollY` | HUD (`w×h` · 행) | 보드 (`w×h`) | SHA-256 | 장면 요약 (`overflowX=0`, `foldClipPx=0`) |
|---|---|---:|---|---|---|---|
| `01.png` | `360×740` (`720×1480` · `116,895 B`) | `0` | `352×44` (1행) | `352×468` | `124a39b4196d3a23bfa7f106cdfad57614839cd2e2fee0117b1a9f44f5c14461` | 소형 모바일 초기 화면(`idle`, Botanical Study Desk 정원 종이 판, 단일 포레스트 그린 `Start` CTA, 청킹 예시 `453 · 200 · 545`) |
| `02.png` | `360×740` (`720×1480` · `93,036 B`) | `0` | `352×44` (1행) | `352×468` | `9f0fa062c9f44304810f77ef9f58873602fcbf233bcf9e032c46d63b8d71c6c5` | 소형 모바일 Level 3 숫자 노출(`551`, 고대비 카운트다운 바·트랙 가시성 확보, `1.9s` 배지) |
| `03.png` | `360×740` (`720×1480` · `159,714 B`) | `190` | `352×44` (1행) | `352×468` | `b9d79b869b95477b4cbb4981ac032ad88cb45e91b100af6364d5e184fa5134e5` | 소형 모바일 하단 스크롤(`y=190`) Level 3 입력(`55`, 자릿수 슬롯·`48px` 촉감 키패드·하단 섹션 노출) |
| `04.png` | `390×844` (`780×1688` · `154,079 B`) | `0` | `382×44` (1행) | `382×468` | `769261796421554e315ca8b3f4112c53efa20a6b419c5bcf7033f22fc445d045` | 표준 모바일 초기 화면(`idle`, 크림 정원 종이 판 조화, 단일 `Start` CTA, 플랫 SVG 음소거 버튼) |
| `05.png` | `390×844` (`780×1688` · `152,546 B`) | `0` | `382×44` (1행) | `382×468` | `b579eeee6e346b77577546d23ba335b4b27a02ed5ca560239905054ea0a1d36e` | 표준 모바일 Level 5 입력(`426`, `3/5` 진행 슬롯·`0px` 보드 고정·모바일 전용 `Tap ✓ to submit` 힌트) |
| `06.png` | `390×844` (`780×1688` · `134,187 B`) | `0` | `382×44` (1행) | `382×468` | `ab7715cf2a85098349cbc45a744dd7b5faded1b63477abe0093bc75681306311` | 표준 모바일 Level 5→6 정답 피드백 플래시(`+1 Level` 배지 상단 우측 분리·`Level 5 Cleared · Next: 6 digits` 통일 헤드라인) |
| `07.png` | `390×844` (`780×1688` · `139,906 B`) | `0` | `382×44` (1행) | `382×468` | `17186dff2fc96e02b8a62ffecaf4d1e5f4b764e5c6f531f54cbf762e61bb4557` | 표준 모바일 Level 12 노출(`985 381` / `355 367` 균형 6+6 2행 청킹, Before 9+3 `break-all` 해소) |
| `08.png` | `390×844` (`780×1688` · `212,335 B`) | `0` | `382×44` (1행) | `382×468` | `06409374e8c6fb20bc545b54fb715014b86018c63f508e3b81b5f72e238f0a5e` | 표준 모바일 신기록 게임오버(`New Best · 11 Digits`, `Cleared 11 · Missed at 12 digits`, `Top 5%`, 12자리 자릿수별 오답 Diff·모달 넘침 `0px`) |
| `09.png` | `1440×900` (`1440×900` · `81,645 B`) | `0` | `600×44` (1행) | `600×468` | `eab85b119caee90486252aaab9be0faf81085913aa69f455334e22b67c249f78` | 데스크톱 초기 화면(`idle`, 정원 종이 판·`600×468` 중앙 보드, 단일 `Start` CTA) |
| `10.png` | `1440×900` (`1440×900` · `74,068 B`) | `0` | `600×44` (1행) | `600×468` | `4026464a27f2286252ea6c1692c292b84308363948d75b48c3fae66aeefaf40e` | 데스크톱 Level 7 숫자 노출(`658 2393`, 3+4 청킹·고대비 카운트다운 바) |
| `11.png` | `1440×900` (`1440×900` · `82,637 B`) | `0` | `600×44` (1행) | `600×468` | `8cb45860899a981431fc1357c308ea1f18da9a1c8a11f331cad92f33ecb9baee` | 데스크톱 Level 12 입력(`273 855 644 143`, 3+3+3+3 청킹·`0px` 오버플로·좌우 `20px` 패딩·키보드 퍼스트 `Delete`/`Submit (Enter)`/`Pad`) |
| `12.png` | `1440×900` (`1440×900` · `107,330 B`) | `0` | `600×44` (1행) | `600×468` | `4dd80d954b5884872b77f568980ee49e394f59bb52325c05103b3fb4f620e6cf` | 데스크톱 일반 게임오버(`Cleared 5 Digits`, `Cleared 5 · Missed at 6 digits`, `Top 80%`, 6자리 오답 Diff·고대비 `Submit`·보드 신장 `0px`) |

---

## 2. 역순 이중 블라인드 X/Y 3인 확정 집계 (D-1210-07 정본 · 누적 28전 28승 역대 최고 After `7.70 / 10.0`)

작성·구현 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`nm-xy-1-1222`, `nm-xy-2-1222`, `nm-xy-3-1222`)에게 상용 인지 테스트 기준(Human Benchmark·Lumosity·Peak·Elevate = 8.5~9.5점)과 중립 파일명(`01.png`~`12.png`)·PNG 메타데이터 클린(`IHDR`/`IDAT`/`IEND` 전용, ancillary 청크 0)·`mtime` 통일(`2026-12-22T00:00:00Z`)·SHA-256 **72/72** 검증(`r1`: `X=After, Y=Before` / `r2`: `X=Before, Y=After` 역순 / `r3`: `X=After, Y=Before`)을 통과한 역순 번들만 전달해 단독 비교 채점했다.

| 리뷰어 | 번들(순서) | 승자 | After (/10) · 판정 | Before (/10) · 판정 | 페어 Δ (/10) | After 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | Before 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | 8축 Δ |
|---|---|---|---:|---:|---:|---|---|---:|
| `nm-xy-1-1222` | `r1` (`X=After, Y=Before`) | **X (After)** | **7.7** · 조건부 출시 | 3.8 · 출시 불가 | **+3.9** | `2 · 3 · 3 · 2 · 2 · 2 · 2 · 3` = **19** | `1 · 1 · 1 · 1 · 1 · 1 · 0 · 0` = **6** | **+13** |
| `nm-xy-2-1222` | `r2` (`X=Before, Y=After` · **역순**) | **Y (After)** | **7.8** · 조건부 출시 | 4.0 · 출시 불가 | **+3.8** | `3 · 3 · 2 · 2 · 2 · 2 · 2 · 3` = **19** | `1 · 1 · 1 · 1 · 1 · 1 · 1 · 0` = **7** | **+12** |
| `nm-xy-3-1222` | `r3` (`X=After, Y=Before`) | **X (After)** | **7.6** · 조건부 출시 | 4.2 · 출시 불가 | **+3.4** | `2 · 2 · 3 · 2 · 2 · 2 · 2 · 3` = **18** | `1 · 1 · 1 · 1 · 1 · 1 · 1 · 0` = **7** | **+11** |
| **확정 집계** | **역순(`r2`) 포함 3/3 만장일치 (누적 28전 28승)** | **3/3 After 승** | **평균 7.70** · **중앙값 7.70** *(편차 `0.2 ≤ 2.0`, 3/3 조건부 출시 · 기존 최고 `simon` `7.60`(역순 기준 `word-search` `7.53`) 경신)* | **평균 4.00** · **중앙값 4.00** *(편차 `0.4 ≤ 2.0`, 3/3 출시 불가)* | **+3.70** *(중앙값 `+3.80`, 사전 기준선 `4.10` 대비 **+3.60**)* | **8축 항목별 중앙값 `[2,3,3,2,2,2,2,3]` = `19 / 24`** *(개인 합계 `19 / 19 / 18` · 합계 중앙값 동일 `19 / 24`)* | **8축 항목별 중앙값 `[1,1,1,1,1,1,1,0]` = `7 / 24`** *(개인 합계 `6 / 7 / 7` · 합계 중앙값 동일 `7 / 24`)* | **+12** *(기준선 `8→19` **+11**, 페어 개인 +13/+12/+11)* |

- **D-1210-07 판정**: **누적 28전 28승 만장일치 After 승 (3/3) · 역대 최고 사후 평균 `7.70 / 10.0` 신기록** — After 평균 **`7.70 / 10.0`**(중앙값 `7.70`, 편차 `0.2 ≤ 2.0`)이 기존 최고 `simon` `7.60`(역순 기준 `word-search` `7.53`)을 경신하고, 페어 Before 평균(**`4.00 / 10.0`**, 페어 평균 Δ **`+3.70`** · 중앙값 **`+3.80`**)과 사전 기준선 단독 점수(**`4.10 / 10.0`**, Δ **`+3.60`**)를 모두 압도했으며, 사전 목표(**`≥ 7.2 / 10`**, 개선폭 **`Δ ≥ +3.1`**, 장부 **`≥ 18 / 24`**)를 **전항 초과 달성(`19 / 24`)**했다.
- **3인 공통 승부 요인**: ① 12자리에서도 깨지지 않는 3~4자리 균형 청킹(`985 381 / 355 367`, `273 855 644 143`)과 실시간 자릿수 진행 슬롯·`0px` 오버플로 입력창, ② 게임오버 자릿수별 Match/Miss 오답 Diff 비교 카드 + 인지 구간 백분위 배지 + `Cleared 11 · Missed at 12 digits` 통일 카피, ③ 5단계 `468px` 완전 고정 정원 종이 판(`세계관`·`조작감`·`손맛` 3축 만점 `3/3`) + 고대비 카운트다운 바 + 데스크톱 키보드 퍼스트 UI.

---

## 3. 사전 가설 (`Ha · Hb · Hc`) 실측 Δ 비교 및 장부 갱신 (`8 / 24 → 19 / 24`, `+11`)

> **총괄 및 산술 정합**: 장부 8축은 블라인드 3인 항목별 중앙값 **`[2, 3, 3, 2, 2, 2, 2, 3]` = 합계 `19 / 24`**(개인 합계 `19 / 19 / 18` · 합계 중앙값 동일 `19 / 24`)로 확정하며, 사전 장부(PR #983, `217c3258`) **`8 / 24`**(`[1, 1, 1, 1, 1, 1, 1, 1]`) 대비 실측 **Δ `+11`**다. 사전 가설 총 Δ **`+10`**(`8 → 18 / 24`, 목표 벡터 `[2, 3, 2, 2, 2, 2, 2, 3]`) 대비 **8/8 전 축 달성·초과**(`손맛` `+1` 목표 대비 `+2`로 만점 `3/3` 초과 달성, `조작감`·`세계관` 만점 `3/3` 정확 달성, 나머지 5축 각 `+1` 정확 달성)했으며, 페어 비교에서도 **전 8축 3/3 전원 상향**으로 반증 축은 **`0`건**이다.

| 가설 | 대상 축 (사전 가설) | 기준 장부 (PR #983) | 사후 장부 (PR #982) | 장부 실측 Δ | 블라인드 페어 3인 (Before → After) | 판정 및 근거 |
|---|---|---:|---:|---:|---|---|
| **Ha** | 첫 10초 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→3`, `1→2` (3/3 상향, 중앙값 `2`) | **달성 (+1)** — `idle` 중복 `Start` 제거(`idleStartButtonCount=1`), 청킹 프리뷰 배지(`453 · 200 · 545`), `Human average is 7 digits` 기준 제시, `firstReadyMs 346~375ms` |
| **Ha** | 읽기 쉬움 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — WCAG+Machado 일반 시력 `54/54` `0실패`(텍스트 30/30 4시각 `≥4.66:1`), 고대비 카운트다운 트랙·Level 12 6+6/1행 4청킹(`inputOverflowX=0`), HUD/결과 레벨 표기 통일 *(잔여: Diff `Target`/`Yours` 라벨·빈 슬롯 Deutan `2.96:1` 경계치는 PR #989에서 해소)* |
| **Ha** | 모바일 390 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `0→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — `360`/`390` 콜드 `CLS 0`, 1행 `44px` HUD(`maxHudJumpPx=0px`), 5단계 `468px` 고정(`maxBoardStretchPx=0px`), `foldClipPx=0px`, 공식 `ux-audit` 및 보드/오버레이 `0/0/0/0`, `20px` 촉감 키패드 |
| **Ha** | 세계관 (`+2`, `1→3`) | 1 | **3** | **+2 (달성 · 만점)** | `0→3`, `0→3`, `0→3` (3/3 상향, 만장일치 `3`) | **달성 (+2 · 3/3 만점)** — `GARDEN_PAPER_BOARD` 편입(`deskBg vs gardenPaper 1.25:1`, `cardBg 1.00:1`), 아카이벌 정원 서재 카드·플랫 SVG 아이콘·`GameOverlay tone="cozy"`로 3/3 만장일치 만점 |
| **Hb** | 조작감 (`+2`, `1→3`) | 1 | **3** | **+2 (달성 · 만점)** | `1→3`, `1→3`, `1→2` (3/3 상향, 중앙값 `3`) | **달성 (+2 · 만점)** — 포커스 버튼 `Enter` 비하이재킹·수정자/`e.repeat` 차단·`400ms` 쉴드·UX #8 확인 모달·`visibilitychange`/`blur` 일시정지·데스크톱 키보드 퍼스트(`Delete`/`Submit (Enter)`/`Pad`) 완비 |
| **Hb** | 손맛 (`+1`, `1→2`) | 1 | **3** | **+2 (초과 달성 · 만점)** | `1→3`, `1→2`, `1→3` (3/3 상향, 중앙값 `3`) | **초과 달성 (+2 · 만점)** — `+1 Level` 상단 우측 분리 배지(`Level 6` 겹침 제거), 실시간 청킹 자릿수 슬롯, 통일 클리어 플래시, `prefers-reduced-motion` `0`-잔상 구현으로 가설 `+1`을 넘어 만점 `3/3` 획득 |
| **Hc** | 난이도 곡선 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 3~4자리 Miller's Law 청킹·동적 폰트 축소(1~24+자리)·인지 구간 백분위(`Top 5%`, `Human avg 7`)로 Level 12+ 고레벨 구간 가독성·동기 유지 |
| **Hc** | 다시 하고 싶음 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 자연 3판 오류 `0/0`·`best:number-memory`/`stats:number-memory` 무결성, 게임오버 자릿수별 오답 Diff(`10 of 12 matched · first miss at digit 10`)·`Play Again` 즉시 재도전 루프 확립 |
| **합계** | **8축 총합** | **8 / 24** | **19 / 24** | **+11** *(가설 +10, `+1` 초과)* | **항목별 중앙값 `19/24` (개인 `19·19·18`, 합계 중앙값 `19/24`) vs 페어 Before `7/24` (개인 `6·7·7`, 중앙값 `7/24`)** | **8/8축 전원 달성·초과(`조작감`·`손맛`·`세계관` 3축 만점 · 반증 `0`건 · `8 → 19 / 24`, 목표 `≥18/24`·`≥7.2/10`·`Δ≥+3.1` 전항 초과)** |

---

## 4. 3인 만장일치 보완 Top 3 (6개 세부 항목 — 후속 S-폴리시 PR #989 [`962f5097`]에서 이미 해소 완료)

3인 전원 `조건부 출시`(평균 `7.70/10`, `19/24`)에서 공통 지적된 보완 사항 Top 3(세부 6건)를 `7bc8be35` 기준으로 정직하게 기록한다. *(본 문서는 `7bc8be35` 실측 기준 전용이며 코드 수정 0; 아래 6건 전 항목은 후속 S-폴리시 **PR #989 [`962f5097`]**에서 4파일 비고위험 범위로 이미 해소 완료됐다.)*

1. **Diff `Target`/`Yours` 행 라벨 부재 · 게임오버 스크림 배경 텍스트 비침 · 여백/위계 정돈** (`src/components/games/GameNumberMemory.tsx:249-322, 1457-1541, 1579-1663`, `src/lib/games/numbermemory/garden.ts:78-86, 303-391`, `08.png`·`12.png`):
   - 자리별 Diff 상·하 행 좌측에 `Target`/`Yours` 명시 라벨이 없어 첫눈에 위/아래 의미를 추론해야 하며, 반투명 스크림(`#261b10b8`) 뒤로 배경 카드 텍스트가 비침(`12.png`), 비신기록 시에도 리더보드 입력 폼이 상시 펼쳐져 있고 평균 미만 구간 `"Top 80%"` 톤 개선 여지 → **PR #989 [`962f5097`] 해소 완료**(`Target`/`Yours` 라벨 추가, 배경 카드 `aria-hidden`+고불투명 스크림 `#261b10eb`, 폼 접힘 토글·성장형 문구 적용).
2. **소형 모바일 스크롤·포커스 전환 및 HUD 안정성 · 내부 크롬/플랫폼 카피 정교화** (`src/components/games/GameNumberMemory.tsx:172-175, 579, 878-906, 1349-1352`, `01.png`·`03.png`·`05.png`·`08.png`):
   - 리콜 전환 시 `boardRef.current?.focus()` 스크롤 가능성, `idle`/`over`에서 `New` 버튼 `display: none` 전환에 따른 사운드 버튼 수평 이동, `Study Desk`/`Botanical Study Desk` 내부 테마 라벨 및 리콜 진행도 4중 중복, 모바일 게임오버 `"Play Again or press Enter"` 데스크톱 카피 누수 → **PR #989 [`962f5097`] 해소 완료**(`focus({ preventScroll: true })`, `visibility: hidden`으로 `soundShiftPx=0`, 중복 크롬·내부 라벨 제거, 모바일 카피 분리).
3. **빈 슬롯 내부 보더 Deutan `2.96:1` 경계치 및 코발트 블루 팔레트 통일** (`src/lib/games/numbermemory/garden.ts:56, 62, 78-80`, `src/components/games/GameNumberMemory.tsx:241-246, 1168-1176`, `05.png`·`08.png`·`11.png`):
   - 빈 진행 슬롯 안쪽 채움 대비(`slotEmptyBg #9b8364 vs panelBg #f4ead7`)가 Deutan `2.96:1` 경계치이며, 포커스 링·배지의 코발트 블루(`#10348c`/`#e8f1fb`)가 따뜻한 정원 서재 팔레트와 이질적 → **PR #989 [`962f5097`] 해소 완료**(`slotEmptyBorder #735a3b` Deutan `5.28:1`, 61쌍 0실패, 포레스트 그린+웜 앰버 팔레트 통일).

---

## 5. 주요 코드 줄 번호 교차 검증 (`git show 7bc8be35:<path> | nl -ba`)

- `src/lib/games/numbermemory/garden.ts`: `:7-9` (`OVERLAY_SHIELD_MS = 400`, `CORRECT_FLASH_MS = 300`, `HUMAN_AVG_DIGITS = 7`), `:18` (`NM_COLORS` WCAG+Machado 팔레트), `:56, :62, :78, :86` (`slotEmptyBg`, `inputFocusRing`, `badgeBg`, `overlayBackdrop`), `:96` (`showDurationMs`), `:116, :137, :155, :164` (`chunkSizes`, `chunkDigits`, `formatChunkedNumber`, `splitChunkRows` 3~4자리 균형 청킹·행 분할), `:185, :199` (`numberDisplayFontClass`, `inputDisplayFontClass` 1~24+자리 동적 폰트), `:231` (`computeDigitDiff`), `:303` (`getCognitiveBenchmark`), `:394, :400, :411` (`formatClearedHeadline`, `formatGameOverHeadline`, `formatGameOverSubtitle`), `:424` (`buildDigitSlotGroups`), `:443, :450` (`INTERACTIVE_SELECTOR`, `isInteractiveTarget`).
- `src/components/games/GameNumberMemory.tsx`: `:36` (`NM_STYLE`), `:172` (`data-phase="idle"`/`over` 헤더 `New` 숨김), `:241-246` (이중 인셋 `:focus-visible` 링), `:262` (`data-overlay-guard="true"` `pointer-events: none`), `:324` (`prefers-reduced-motion: reduce` 0-잔상·컨페티 숨김), `:348` (`SoundSvg`), `:472` (`GameNumberMemory`), `:568, :579, :595, :607, :627-634` (`scheduleShowFinish`, `boardRef.current?.focus()`, `pauseShowCountdown`, `resumeShowCountdown`, `visibilitychange`/`blur`), `:638, :659, :675` (`reveal`, `start`, `requestNewGame` UX #8 가드), `:717, :735` (`doSubmit`, `recordFinish`), `:787, :802, :812, :814, :825, :843` (`onKey` 수정자/`e.repeat`/`isInteractiveTarget`/`400ms` 쉴드 가드), `:878, :893, :897` (`hint`, `"Play Again or press Enter"`, `"Study Desk"`), `:922-925, :928` (`data-nm-root`, `GameShell`), `:958, :981` (`numbermemory-board` `468px` 고정, `nm-plus-one` `+1 Level` 분리 배지), `:1041, :1057, :1088, :1107` (`nm-start-btn`, `numbermemory-correct`, `numbermemory-number`, `nm-countdown-track`), `:1155, :1185, :1313` (`nm-digit-slots`, `numbermemory-input`, `nm-keypad-toggle`), `:1351, :1357, :1394` (`Botanical Study Desk` 푸터, `nm-paused-veil`, `nm-reset-confirm` UX #8 다이얼로그), `:1440, :1458, :1562, :1580` (`GameOverlay tone="cozy" compact quietNext keepSeat` `you-win`/`game-over`, `nm-diff`).
- `src/lib/games/gardenRollout.ts`: `:72` (`ROLLOUT_WAVES`), `:259` (`GARDEN_PAPER_BOARD` 편입).
- `src/lib/games/loadingBox.ts`: `:52` (`'number-memory': { m: 539, d: 539 }`).
