# Rock Paper Scissors (`rock-paper-scissors`) PR #984 사후 역순 이중 블라인드 X/Y 채점 및 장부 실측 Δ 확정

> 단계: 사후 검증 문서 전용 PR (게임 코드·엔진·`RULES.md`·`package.json` 변경 **0**) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 리마스터 구현 PR: **PR #984** (`2646f5861767663b56c11efb8dd4337f7eece996`, `2646f586`)
> After 실측·캡처 기준 SHA: **`a19c0bbb9c67a24ed190459c1639fd13eedf39bc`** (`a19c0bbb`, PR #984 + PR #987 머지 `origin/main` 정적 빌드 `out/`에서 RPS 게임 코드 `2646f586`과 100% 동일 상태로 실측·캡처; 본 문서의 모든 코드 줄 번호는 `git show a19c0bbb:<path>` 기준)
> Before 비교 기준 SHA: **`e799903d7a8b83642112f85fbce740aefe394a85`** (`e799903d`, PR #987, [기준 채점 보고서](rock-paper-scissors-baseline-2026-12-22.md))
> 캡처 경로: `docs/team/quality/rock-paper-scissors-after-2026-12-23/01.png` ~ `12.png` (12장 · 기존 Before `docs/team/quality/rock-paper-scissors-before-2026-12-22/01.png`~`12.png` 및 `rock-paper-scissors-e799903d-before-log.json` 무수정 보존) · 계측 로그 `docs/team/quality/rock-paper-scissors-after-2026-12-23/rock-paper-scissors-a19c0bbb-after-log.json` (`baseUrl: "static-out-bundle"`, 프로덕션 `out/`, `/api/**` 204 목)
> 참고: 본 실측 이후 3인 공통 보완 약점 5건은 후속 S-폴리시 **PR #993** (`2d31e5b5c0408971d06161a2848d8481edcfd62c`, `2d31e5b5`)에서 이미 해소 완료됐다.

---

## 1. Before (`e799903d`) vs After (`a19c0bbb`, PR #984) 실측 비교

프로덕션 정적 빌드(`pnpm build` → `out/`, 325/325 정적 페이지)를 100% 헤드리스 Playwright(`headless: true`)로 띄우고 Before(`e799903d`)와 동일한 1:1 조건(`360×740`·`360×780`·`390×844` 터치 `dpr=2`, `1440×900` 데스크톱 `dpr=1`, `/rock-paper-scissors?ref=qa`, `/api/**` 204 목, 자연 플레이 3판 실 `Math.random`·실 `Date.now`)에서 실측·캡처했다.

### 1-1. 4뷰포트 레이아웃·HUD 안정성·터치·대비·CVD·조작 가드·자동 게이트 실측

| 항목 | Before (`e799903d`, PR #987) | After (`a19c0bbb`, PR #984) | 변화·판정 |
|---|---|---|---|
| **4뷰포트 1행 `44px` HUD (`360×740`·`360×780`·`390×844`·`1440×900`) & 3자리 전적** | `360`/`390` **`138px` 3행**(`Draw 0` 단수 고아·`First to 3/5`·`New match` 2줄), `1440` `400×76` 2행(`28px` 토글)·3자리 전적 **`400×118` (`+42px` 점프)**, OS 이모지 `🔊` | **전 4뷰포트 초기·3자리 전적(`345/289/112`) 전원 1행 `44px` 고정** (`360`: `328×44` / `390`: `358×44` / `1440`: `736×44`, `hudRows=1`, `hudJumpPx=0px`, 3자리 `hudHeightDeltaFromIdlePx=0px`, `Draws` 복수 통일, 플랫 SVG `SoundSvg`) | **3행 `138px` 기형 HUD 및 3자리 `+42px` 점프 완전 해소** |
| **보드 높이·폴드 클리핑·종료 신장·모달 넘침·가로 넘침** | 매치 바(`+36px`)·연승(`+36px`) 조건부 마운트로 보드 **`+72px` 급변**, `360×740` 보드 `12.5px`·힌트 `28.5~64.5px` 폴드 절단, `360×780` 힌트 `24.5px` 절단 | **전 4뷰포트 전 상태 보드 높이 고정** (`360`/`390`: `346px`, `1440`: `470px`, **`boardJumpPx=0px` · `boardStretchPx=0px` · `choiceButtonYJumpPx=0px` · `maxFoldClipPx=0px` · `maxOverflowX=0px` · `overlayPanelOverflowPx=0px`**) · 모드/AI 6버튼 전 뷰포트 1줄 `44px` | **보드 `+72px` 점프 → `0px`, 전 뷰포트 폴드 절단 `0px` 달성** |
| **콜드 로드 `CLS` (`360×740` / `360×780` / `390×844` / `1440×900`)** | `0 / 0 / 0 / 0.002612` (`1440` 67ms 시프트) | **모바일 3뷰포트 콜드 `0 / 0 / 0` · 데스크톱 `1440×900` `0.000069`** (`97.4%` 감소, `0.0001` 미만) | **모바일 `0` 유지 및 `1440` 사실상 무점프 달성** |
| **`ux-audit` (`390×844` 터치)** | `idle` `small: []`는 토글 2줄 깨짐(`48px`) 부작용(`1440`에서는 `28px`), `matchOver` 배면 선택 버튼 `small: 3건` | **`idle` 전 항목 `0`** (`small: []`, `zoomInputs: []`, `overflowX: 0`, `touchNone: []`, `noFeedback: []`) · **`matchOver` 활성 게임 컨트롤 `smallActiveInGame: []`** *(배면 `disabled` 3버튼만 모달 백드롭에 차폐됨을 정직 기록)* · 전 뷰포트 모드/AI 버튼 `min-h-11` (`44px`) | **전 컨트롤 `≥44px`·`idle 0/0/0/0` 달성** |
| **Python 알파 합성(src-over) WCAG 2.1 + Machado (2009) CVD 전수 검증** | 일반 **`13/38` FAIL · CVD `13/38` FAIL** (비텍스트 11건 `1.00~2.59:1`, 서스펜스 라벨 2건 `2.65~3.06:1`), Deutan 녹/적 **`ΔE76 = 4.3`** 충돌, 다크 슬랩 세계관 단절 `14.06~15.06:1` | **총 `61 / 61`쌍 전원 PASS (`normalFailCount: 0`, `cvdAnyFailCount: 0`)** — 텍스트 `40`쌍 최저 N **`7.16:1`** / All-CVD **`6.51:1`**(`≥4.5:1`), 비텍스트 `21`쌍 최저 N **`4.44:1`** / All-CVD **`4.31:1`**(`≥3.0:1`), 크림 정원 조화 `tableMat vs paper = 1.18:1` · `panelBg vs paper = 1.08:1`, 승(딥 틸 `#0b5c63`) vs 패(크림슨 `#9e2422`) 배지·피프 `ΔE76` = N `81.0` / P `30.5` / D **`49.8`** / T `93.5` *(왕관/`×`/`=` SVG 기호 + `WIN`/`TIE` 텍스트 이중 부호화)* | **WCAG+CVD `13/38 FAIL → 0/61 FAIL` · Deutan 승/패 `ΔE 4.3 → 49.8`** |
| **무승부 `/api/hit` · 키보드/`:focus-visible` · `400ms` 쉴드 · UX #8 · `blur`/`visibilitychange` · `reduced-motion`** | 무승부 7/7건 `'lose'` 오집계, `keydown` 0건·토글 `:focus-visible` 미설계, `400ms` 쉴드 부재(`309ms` 관통), UX #8 무확인+`changeTarget` 연승 잔존 버그, `blur`/`visibilitychange` 미정지, `reduced-motion` `<Confetti>` 1개 잔존 | **6대 프로브 전항 PASS**: ① **`/api/hit` 무승부 `event: "draw"` 복구** (고정 프로브 2/2, 자연 3판 8/8 100% 일치) ② **키보드 `1/R`, `2/P`, `3/S`, `M`, `N` + `Ctrl+R` 수정자 차단 + 11/11 버튼 220ms 정착 이중 인셋 `:focus-visible` 링** (`#fffaf0` 2px + `#1b2b48` 4.5px) ③ **`400ms` 오버레이 쉴드 실증** (`data-overlay-guard="true"`·`pointerEvents: "none"`·`124ms` 조기 클릭/`Enter` 차단 → `520ms` 후 해제) ④ **UX #8 `rps-confirm-overlay`** (`New`/모드 전환 시 확인, `Keep Playing` 보존, `First to 5` `Reset` 시 매치 `0–0`·`streakBadgeCount=0`·누적 `Wins 2` 보존) ⑤ **`blur`/`visibilitychange` 서스펜스 즉시 취소** (`wins=0`, 고스트 판정 0) ⑥ **`prefers-reduced-motion` `0`-잔상** (`runningAnimationsInRoot=0`, `confettiCanvasCount=0`) | **6대 핵심 계약·조작·안전장치 결함 전면 해소** |
| **자동 게이트 (`vitest` · `build` · `routes` · `consistency`)** | `GameRps.test.tsx`·`rps/garden.test.ts` 부재 (`rps/engine.test.ts` 15건) | **`vitest 37/37` 통과** (`rps/engine.test.ts` 15 + `rps/garden.test.ts` 13 + `GameRps.test.tsx` 9) · **`pnpm build` 325/325**(RPS 경고 0) · **`check-routes` 118+54 OK** · **`consistency --strict` 118쪽 모순 0/미연결 0** | **전항 통과** |

### 1-2. 자연 플레이 3판 실측 (`a19c0bbb`, 실 `Math.random`·실 `Date.now`)

| 판 ID | 뷰포트·입력 | 첫 준비(`firstReadyMs`) | 진행 라운드(승/패/무) | 매치 결과 | `best:rock-paper-scissors` | `stats:rock-paper-scissors` | `played:all` | `/api/hit` 결과 비콘 | 리로드 보존 | 콘솔 / 페이지 오류 |
|---|---|---:|---|---|---|---|---|---|---|---|
| `nat-390-endless-and-match` | `390×844` 터치 | `610 ms` | 10판 (Endless 3 + Ft3 7 · `3승 3패 4무`) | `match-win` (`3 — 2`) | `{"wins":3,"losses":3,"draws":4}` | `{"plays":10,"wins":3}` | `["rock-paper-scissors"]` | `win: 3`, `lose: 3`, **`draw: 4`** (`100%` 일치) | `Wins 3` 보존 | `0 / 0` |
| `nat-1440-match-ft3` | `1440×900` 데스크톱 | `619 ms` | 5판 (Ft3 · `1승 3패 1무`) | `match-lose` (`1 — 3`) | `{"wins":1,"losses":3,"draws":1}` | `{"plays":5,"wins":1}` | `["rock-paper-scissors"]` | `win: 1`, `lose: 3`, **`draw: 1`** (`100%` 일치) | `Wins 1` 보존 | `0 / 0` |
| `nat-360-match-ft3` | `360×740` 터치 | `626 ms` | 8판 (Ft3 · `2승 3패 3무`) | `match-lose` (`2 — 3`) | `{"wins":2,"losses":3,"draws":3}` | `{"plays":8,"wins":2}` | `["rock-paper-scissors"]` | `win: 2`, `lose: 3`, **`draw: 3`** (`100%` 일치) | `Wins 2` 보존 | `0 / 0` |
| **요약** | 3뷰포트 3판(23라운드) | `610~626 ms` | **3/3 매치 완주 (`6승 9패 8무`)** | 정상 | 저장·복원 정상 | 라운드 단위 누적 | 정상 | **무승부 8/8 `event: "draw"` 정상** | 정상 | **총 `0 / 0`** |

### 1-3. 결정적 장면 캡처 12장 (`docs/team/quality/rock-paper-scissors-after-2026-12-23/01.png` ~ `12.png`, Before 12장과 1:1 대칭)

전 12장 PNG `IHDR`/`IDAT`/`IEND` 클린 청크(보조 청크 0), `mtime: 2026-12-22T00:00:00Z`, Before 12장과 12/12 해상도 완전 일치(`720×1480` · `780×1688` · `1440×900`), 12장 전수 육안 검수 완료, 콘솔/페이지 오류 `0/0`:

| 파일 | 뷰포트 (PNG 픽셀 · 크기) | `scrollY` | HUD (`w×h` · 행) | 보드 (`w×h`) | SHA-256 | 장면 요약 (`overflowX=0`, `foldClipPx=0`) |
|---|---|---:|---|---|---|---|
| `01.png` | `360×740` (`720×1480` · `173,930 B`) | `0` | `328×44` (1행) | `328×346` | `70893dcf6778874439373e2e60a4cee2ecbed9576179ae155e7cc56fd4f8438f` | 소형 모바일 초기 화면(`First to 3` 기본, 1행 `44px` HUD, 크림·우드 보태니컬 테이블탑 듀얼, 대칭 손 SVG) |
| `02.png` | `360×740` (`720×1480` · `182,411 B`) | `0` | `328×44` (1행) | `328×346` | `8262f20398b43b35a36a18f40093afb540bc0879e8284dfd55b258eb93b06062` | 소형 모바일 `First to 3` 대결 연출 중(`Rock` 선택·1-2-3 펌프·비공개 주먹·폴드 절단 `0px`) |
| `03.png` | `360×740` (`720×1480` · `216,193 B`) | `190` | `328×44` (1행) | `328×346` | `e1fa396b4b11b91cc6aa86ea9137f234245a31dee3bb624eb989b856215b9ae9` | 소형 모바일 하단 스크롤(`scrollY=190`, `You Win! Rock beats Scissors`, `Last 1: W`, 하단 `PLAY NEXT` 확인) |
| `04.png` | `390×844` (`780×1688` · `214,448 B`) | `0` | `358×44` (1행) | `358×346` | `2edc123ce3ebb1bdf17b77de4bdfac5dcfb94a16b8822389103aec267e0c717f` | 표준 모바일 초기 화면(크림 정원 테이블탑 통합, 1행 `44px` HUD, 모드·AI 6버튼 1줄 `44px`) |
| `05.png` | `390×844` (`780×1688` · `225,246 B`) | `0` | `358×44` (1행) | `358×346` | `a6e68b08be2094668fbe54cd0c520f778f15de5e146d1378775c43565d7dae3b` | 표준 모바일 승리+연승(`You Win! Paper beats Rock`, `2 Win Streak`, `MATCH POINT`, 보드 점프 `0px`) |
| `06.png` | `390×844` (`780×1688` · `219,925 B`) | `0` | `358×44` (1행) | `358×346` | `392c0d8bd5e2bcb071035d3f137dbdc206b62c95d43f912f045753176f2b4d80` | 표준 모바일 무승부(`Draw — Both picked Paper`, `= TIE` 양측 배지, `2 Win Streak · Streak intact`, 점프 `0px`) |
| `07.png` | `390×844` (`780×1688` · `225,138 B`) | `0` | `358×44` (1행) | `358×346` | `75e4d7f66607e096a4c6fc57ef670e578361ffb545e6aea42134d230c0713314` | 표준 모바일 `First to 3` 패배(`You 2–1 AI`, `You Lose — Rock beats Scissors`, `Last 4: W W D L`, 크림슨 강조) |
| `08.png` | `390×844` (`780×1688` · `178,557 B`) | `0` | `358×44` (1행) | `358×346` | `f5815c6571578a70d44bca25968fdd2c6ae873f572ccd1213eff763a17920ab0` | 표준 모바일 매치 승리 오버레이(`You Won the Match!`, `3 — 1 · 5 rounds vs Fair`, `Best Streak 2`, 단일 종이 모달·콘페티 클리핑·신장 `0px`) |
| `09.png` | `1440×900` (`1440×900` · `158,718 B`) | `0` | `736×44` (1행) | `444×470` | `bd48d2fb2a1f07153f240c12f9f6f12b4eb0dc2eb5bb4c0dcf9554f2ae161c9d` | 데스크톱 초기 화면(2열 보태니컬 테이블탑 듀얼, 1행 `44px` HUD, 모드·AI·최근 5판·키보드 범례 사이드 레저) |
| `10.png` | `1440×900` (`1440×900` · `172,850 B`) | `0` | `736×44` (1행) | `444×470` | `a01d95ebf60a6ab07c9dafa5ecfdb960c07648e266e2d778afea0b3d9b5438bb` | 데스크톱 `First to 5` 대결 연출 중(`You 3–1`, `Paper` 선택, 이전 연승 미노출, 최근 4판 기록, 보드 점프 `0px`) |
| `11.png` | `1440×900` (`1440×900` · `173,291 B`) | `0` | `736×44` (1행) | `444×470` | `8f7eae9447fefb38d156e78b29ad215aaceb4fd7daddc2ffc259442c97766775` | 데스크톱 `First to 5` 승리+3연승(`You 4–1`, `You Win! Paper beats Rock`, `3 Win Streak`, `MATCH POINT`, 최근 5판 기록) |
| `12.png` | `1440×900` (`1440×900` · `133,514 B`) | `0` | `736×44` (1행) | `444×470` | `768bd0ceefd93ccd184633874ee2e847aabba5b4d575dcd3ef15401dcfff6f3a` | 데스크톱 매치 패배 오버레이(`DEFEAT`, `Gardener AI Won`, `1 — 3 · 4 rounds vs Fair`, 단일 크림 모달·우측 4판 복기·신장 `0px`) |

---

## 2. 역순 이중 블라인드 X/Y 3인 확정 집계 (D-1210-07 정본 · 누적 29전 29승 만장일치)

작성·구현 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`rps-xy-1-1223`, `rps-xy-2-1223`, `rps-xy-3-1223`)에게 중립 파일명(`01.png`~`12.png`)·PNG 메타데이터 클린(`IHDR`/`IDAT`/`IEND` 전용, 0 pixel diff)·`mtime` 통일(`2026-12-22T00:00:00Z`)·SHA-256 **72/72** 검증(`r1`: `X=After, Y=Before` / `r2`: `X=Before, Y=After` 역순 / `r3`: `X=After, Y=Before`, 힌트 파일 0개)을 통과한 역순 번들만 전달해 단독 비교 채점했다.

| 리뷰어 | 번들(순서) | 승자 | After (/10) · 판정 | Before (/10) · 판정 | 페어 Δ (/10) | After 8축 원점수 (= 합/24) | Before 8축 원점수 (= 합/24) | 8축 Δ |
|---|---|---|---:|---:|---:|---|---|---:|
| `rps-xy-1-1223` | `r1` (`X=After, Y=Before`) | **X (After)** | **7.2** · 조건부 출시 | 3.4 · 출시 불가 | **+3.8** | 표준 8축 `[2, 2, 2, 2, 2, 2, 2, 3]` = **17** | `[1, 1, 1, 1, 1, 1, 1, 0]` = **7** | **+10** |
| `rps-xy-2-1223` | `r2` (`X=Before, Y=After` · **역순**) | **Y (After)** | **7.5** · **출시 가능 (Ship!)** | 3.6 · 출시 불가 | **+3.9** | 자체 8축(비주얼 2·레이아웃 2·피드백 3·연출 2·깊이 2·조작 3·IA 2·폴리싱 2) = **18** | `(1, 1, 1, 1, 1, 1, 1, 0)` = **7** | **+11** |
| `rps-xy-3-1223` | `r3` (`X=After, Y=Before`) | **X (After)** | **7.3** · 조건부 출시 | 3.2 · 출시 불가 | **+4.1** | 자체 8축(비주얼 2·레이아웃 2·루프 2·깊이 2·IA 2·조작 3·접근성 2·종료 2) = **17** | `(1, 0, 1, 1, 0, 1, 1, 1)` = **6** | **+11** |
| **확정 집계** | **역순(`r2`) 포함 3/3 만장일치 (누적 29전 29승)** | **3/3 After 승** | **평균 7.33** · **중앙값 7.30** *(편차 `0.3 ≤ 2.0`, **1인 출시 가능 · 2인 조건부 출시**)* | **평균 3.40** · **중앙값 3.40** *(편차 `0.4 ≤ 2.0`, 3/3 출시 불가)* | **평균 +3.93** *(중앙값 `+3.90`, 사전 기준선 `3.67` 대비 **+3.67**)* | **합계 중앙값 `17 / 24`** *(개별 `17 / 18 / 17`, 장부 8축 대응 `[2,3,2,2,2,2,2,2]` = `17/24`)* | **합계 중앙값 `7 / 24`** *(개별 `7 / 7 / 6`)* | **+10** *(개인 +10/+11/+11 중앙값 +11 · 기준선 `6→17` **+11**)* |

- **D-1210-07 판정**: **누적 29전 29승 만장일치 After 승 (3/3) · 역순 리뷰어(`r2`) 단독 `출시 가능(7.5/10, 18/24)` 획득** — After 평균 **`7.33 / 10.0`**(중앙값 `7.30`, 편차 `0.3 ≤ 2.0`)이 페어 Before 평균(**`3.40 / 10.0`**, 페어 평균 Δ **`+3.93`** · 중앙값 **`+3.90`**)과 사전 기준선 단독 점수(**`3.67 / 10.0`**, Δ **`+3.67`**)를 모두 크게 상회해 사전 점수 목표(**`≥ 7.2 / 10`**, 개선폭 **`Δ ≥ +3.5`**)를 초과 달성했다 *(참고: 장부 기존 역순 블라인드 최고 After 평균은 `number-memory` `7.70`, 최고 페어 Δ는 `battleship` `+4.00`·`gem-match`/`sokoban` `+3.97`, 역대 전체 최고 페어 Δ는 `reaction-time` `+4.30`)*. 다만 장부 8축 합계는 **`17 / 24`**로 사전 목표(`≥ 18 / 24`) 대비 `-1`점 미달임을 정직하게 기록하며, 3인 공통 보완 약점 5건은 후속 S-폴리시 **PR #993** (`2d31e5b5`)에서 이미 해소 완료됐다.
- **3인 공통 승부 요인**: ① `First to 3` 기본 목표·승점 피프 트랙·`MATCH POINT`·3종 정원사 AI 성향(Fair/Tactician/Trickster)·데스크톱 최근 5판 레저로 단조로운 위젯을 보태니컬 테이블탑 듀얼로 승격, ② 1행 `44px` 고정 HUD·전 상태 보드 높이 `0px` 점프·`360×740` 원스크린 완결·`61/61` WCAG+CVD 0실패·`1/R, 2/P, 3/S` 키보드 완비(`조작감` 만점 `3/3`), ③ `"You Win! Paper beats Rock"` 양측 패 명시 카피·`Draw — Both picked Paper` 연승 유지·단일 불투명 종이 모달·무승부 `event: "draw"` 계측 복구.

---

## 3. 사전 가설 (`Ha · Hb · Hc`) 실측 Δ 비교 및 장부 갱신 (`6 / 24 → 17 / 24`, `+11`)

> **총괄 및 산술 정합**: 리뷰어 #2·#3이 자체 8축 명칭을 사용한 점을 투명하게 명시하고, 3인 원점수를 장부 8개 열(`첫 10초 | 조작감 | 손맛(피드백·사운드) | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관`)에 1:1 의미 대응한 항목별 중앙값 **`[2, 3, 2, 2, 2, 2, 2, 2]` = 합계 `17 / 24`**(리뷰어 개별 합계 `17 / 18 / 17`, 합계 중앙값 동일 `17 / 24`)로 확정한다. 사전 장부(PR #987, `e799903d`) **`6 / 24`**(`[1, 1, 1, 1, 1, 1, 0, 0]`) 대비 실측 **Δ `+11`**이며, 사전 가설 총 Δ **`+12`**(`6 → 18 / 24`, 목표 `[2, 3, 2, 2, 2, 2, 2, 3]`) 대비 **7/8축 정확 달성(`조작감` 만점 `3/3`)**, `세계관` 1축만 목표(`0→3`) 대비 `0→2`(`-1` 미달)로 총합 `-1`점(`17/24`)을 정직하게 기록한다. 전 8축이 3/3 상향돼 반증 축은 **`0`건**이다.

| 가설 | 대상 축 (사전 가설) | 기준 장부 (PR #987) | 사후 장부 (PR #984) | 장부 실측 Δ | 3인 블라인드 대응 점수 (R1 · R2 · R3) | 판정 및 근거 |
|---|---|---:|---:|---:|---|---|
| **Ha** | 첫 10초 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `2 · 2(IA) · 2(IA)` (중앙값 `2`) | **달성 (+1)** — `First to 3` 기본 목표, 1행 `44px` HUD, `Pick a throw — first to 3 wins the duel` 명확한 진입 유도, `firstReadyMs 610~626ms`(자연 플레이) |
| **Hb** | 조작감 (`+2`, `1→3`) | 1 | **3** | **+2 (달성 · 만점)** | `2 · 3(조작) · 3(조작)` (중앙값 `3`) | **달성 (+2 · 만점)** — 키보드 `1/R·2/P·3/S·M·N` + `Ctrl+R` 수정자 차단 + 11/11 버튼 이중 `:focus-visible` 링 + `400ms` 오버레이 쉴드 + UX #8 확인 모달(`changeTarget` 연승 초기화 정합) + `blur`/`visibilitychange` 즉시 취소 완비 |
| **Hb** | 손맛 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `2 · 3(피드백) · 2(루프)` (중앙값 `2`) | **달성 (+1)** — 1-2-3 펌프 카운트다운·승자 카드 강조·정원사 AI 4표정(`idle`/`tense`/`shocked`/`smug`)·WebAudio 5종·`reduced-motion` 애니메이션/콘페티 `0` 잔상 |
| **Ha** | 읽기 쉬움 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `2 · 2(폴리싱) · 2(접근성)` (중앙값 `2`) | **달성 (+1)** — Python 알파 합성 WCAG 2.1+Machado CVD `61/61` `0실패`(텍스트 최저 N `7.16`/CVD `6.51`, 비텍스트 N `4.44`/CVD `4.31`, Deutan 승/패 `ΔE 49.8`), `"You Win! Paper beats Rock"` 양측 패 명시 카피·`Draws` 복수 통일 |
| **Hc** | 난이도 곡선 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `2 · 2(깊이) · 2(깊이)` (중앙값 `2`) | **달성 (+1)** — `First to 3`·`First to 5`·`Endless` + 3종 AI 성향(`Fair`/`Tactician`/`Trickster`) + 승점 피프 트랙·`MATCH POINT` 긴장 연출 + 최근 5판 패턴 읽기 레저 |
| **Hc** | 다시 하고 싶음 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `2 · 2(연출) · 2(종료)` (중앙값 `2`) | **달성 (+1)** — 무승부 8/8 `/api/hit` `event: "draw"` 계약 복구, 자연 3판 오류 `0/0`, `Best Streak` 배지·정확한 `Daily Three` 카피·단일 `Play Again` 모달·`best:rock-paper-scissors`/`stats:rock-paper-scissors` 리로드 보존 |
| **Ha** | 모바일 390 (`+2`, `0→2`) | 0 | **2** | **+2 (달성)** | `2 · 2(레이아웃) · 2(레이아웃)` (중앙값 `2`) | **달성 (+2)** — `360`/`390` 콜드 `CLS 0`, 1행 `44px` HUD(`hudJumpPx=0px`, 3자리 `0px`), 보드 `346px` 고정(`boardJumpPx=0px`, `boardStretchPx=0px`), `foldClipPx=0px`, `overflowX=0`, `ux-audit` `idle 0/0/0/0` |
| **Ha** | 세계관 (`+3`, `0→3`) | 0 | **2** | **+2 (목표 대비 `-1`)** | `3 · 2(비주얼) · 2(비주얼)` (중앙값 `2`) | **부분 달성 (+2, 가설 `+3` 대비 `-1` 정직 기재)** — `GARDEN_PAPER_BOARD` 크림 종이 판(`1.08~1.18:1`)·우드 프레임·보태니컬 손 SVG·정원사 아바타로 `0→2` 대폭 도약했으나, 대기 중립 주먹 재사용·모바일 상단 6버튼 크롬 밀도로 R2·R3가 `2` 부여 *(PR #993에서 해소)* |
| **합계** | **8축 총합** | **6 / 24** | **17 / 24** | **+11** *(가설 +12, `-1` 미달)* | **합계 중앙값 `17/24` (개인 `17·18·17`, 대응 중앙값 합 `17/24`) vs 페어 Before `7/24` (개인 `7·7·6`)** | **7/8축 정확 달성(`조작감` 만점 `3/3`) · `세계관` 1축 `-1` 정직 기재 · 반증 `0`건 · 목표 `≥7.2/10`·`Δ≥+3.5` 초과 달성 (`7.33/10`, 페어 `Δ +3.93`)** |

---

## 4. 3인 만장일치 보완 Top 3 (세부 5건 — 후속 S-폴리시 PR #993 [`2d31e5b5`]에서 이미 해소 완료)

3인 평가(1인 `출시 가능` · 2인 `조건부 출시`, 평균 `7.33/10`, `17/24`)에서 공통 지적된 보완 사항 Top 3(세부 5건)를 실측 기준 커밋 `a19c0bbb`에서 정직하게 기록한다. *(본 문서는 `a19c0bbb` 실측 기준 전용이며 코드 수정 0; 아래 5건 전 항목은 후속 S-폴리시 **PR #993 [`2d31e5b5`]**에서 4파일 비고위험 범위로 이미 해소 완료됐다.)*

1. **AI 카드 헤더 라벨 덮어쓰기 및 `MATCH POINT` 숫자 스코어 생략** (`src/components/games/GameRps.tsx:1334-1353, 1516-1563`, `05.png`·`06.png`·`07.png`·`11.png`):
   - AI가 승리(`WIN`) 또는 무승부(`TIE`)일 때 AI 카드 좌상단 `FAIR`/`TACTICIAN`/`TRICKSTER` 라벨이 결과 배지로 대체되어 좌·우 카드 헤더 대칭이 깨지며, 매치 포인트 진입 시 중앙 숫자 스코어(`2 – 1` 등)가 `MATCH POINT` 배지로 치환돼 즉시 스코어 확인이 불편함 → **PR #993 [`2d31e5b5`] 해소 완료**(좌측 AI명 고정·우측 배지 슬롯 대칭 정비, `2–1 · MATCH POINT` 병기).
2. **대기 상태 Rock 주먹 재사용 · 단일 단어 카운트다운(`Paper…`) · 상시 노출 VS 도트** (`src/components/games/GameRps.tsx:439-484, 1072-1075, 1492-1512, 1618-1624`, `src/lib/games/rps/garden.ts:41-42`, `01.png`·`02.png`·`04.png`·`09.png`·`10.png`):
   - 초기/대기 상태(`'ready'`)가 Rock 주먹 일러스트를 그대로 공유해 바위가 이미 선택된 것처럼 오인될 수 있고, 서스펜스 중 단일 단어(`Paper…`)만 노출되며 `VS` 아래 3도트가 유휴·결과 상태에서도 잔류함 → **PR #993 [`2d31e5b5`] 해소 완료**(중립 보태니컬 `?` 메달리온 분리, `1 · Rock` / `2 · Paper` / `3 · Shoot!` 3박자 진행 표시, 카운트다운 중 조건부 도트 노출).
3. **모바일 상단 6버튼 크롬 밀도 · 모바일 AI 설명/최근 수순 패리티 · 종료 모달 결승 수/반응 요약 및 `New` 비활성 톤·데스크톱 여백** (`src/components/games/GameRps.tsx:200-206, 1202-1276, 1633-1683, 1811-1912, 1916-2005`, `01.png`·`05.png`·`08.png`·`09.png`·`12.png`):
   - `360×740` 상단 모드 3버튼+AI 3버튼 2행이 아레나 비중을 압박하고 데스크톱 전용 AI 성향 1줄 설명·수순 약어 기록이 모바일에 없으며, `2 Win Streak` 배지가 최근 라운드 칩을 덮음. 또한 종료 모달에 결승 수 요약·정원사 AI 반응이 없고 비활성 `New` 버튼의 진베이지 톤이 모호하며 데스크톱 우측 카드 하단 여백이 남음 → **PR #993 [`2d31e5b5`] 해소 완료**(슬림 세그먼트 바·모바일 AI 설명/수순 로그+연승 공존·모달 결승 수/AI 반응 대사·중립 점선 비활성 `New`·데스크톱 사이드바 정렬).

---

## 5. 주요 코드 줄 번호 교차 검증 (`git show a19c0bbb:<path> | nl -ba`)

- `src/lib/games/rps/garden.ts`: `:38-46` (`DEFAULT_TARGET = 3`, `DEFAULT_PERSONALITY = 'fair'`, `SHOOT_BEAT_MS = 210`, `SHOOT_BEATS`, `MATCH_REVEAL_DELAY_MS = 650`, `REDUCED_MATCH_REVEAL_MS = 200`, `OVERLAY_SHIELD_MS = 400`, `MAX_HISTORY = 5`), `:48-92` (`MOVE_META`, `MATCH_MODES`, `AI_PERSONALITIES`), `:99-201` (`RPS_COLORS` WCAG 2.1+Machado CVD 검증 팔레트), `:204, :225` (`counterOf`, `pickAiMove` 3종 성향 AI), `:268, :274, :284` (`nextStreak` 무승부 연승 유지, `isMatchComplete`, `isMatchPoint`), `:295, :312, :319` (`createDuelSession`, `resetDuelForMode`, `hasProgressInMatch`), `:324` (`resolveGardenRound`), `:354, :363` (`formatOutcomeDetail`, `formatOutcomeBanner`), `:370, :388` (`gardenerMood`, `formatDailyThreeCopy`).
- `src/components/games/GameRps.tsx`: `:85-341` (`SCOPED_CSS` — `:114-213` 1행 `44px` HUD·`:200-206` 비활성 `New`, `:281-285` 이중 인셋 `:focus-visible`, `:308-311` `data-overlay-guard="true"` `pointer-events: none`, `:326-340` `prefers-reduced-motion: reduce` 0-잔상), `:345, :372, :397, :412, :570` (`SoundSvg`, `OutcomeBadgeIcon`, `FlameStreakSvg`, `HandSvg` [`:439-484` `rock`/`ready` 주먹], `GardenerAvatarSvg`), `:665` (`GameRps`), `:728-744` (`armOverlayShield`, `isOverlayShielded`), `:786-810` (`visibilitychange`/`blur` 서스펜스 안전 취소), `:812-867` (`resolve` — `:849-853` 무승부 `recordResult('rock-paper-scissors', { won: false, outcome: 'draw' })` 계약 복구), `:872-895` (`pick` 3박 카운트다운), `:897-998` (`executeReset`, `requestNewMatch`, `requestModeChange`, `requestAiChange`, `confirmPendingAction` UX #8 확인 및 연승 초기화 정합), `:1001-1058` (`onKeyDown` `1/R·2/P·3/S·M·N·Escape` 및 수정자/`isTypingTarget`/`400ms` 쉴드 가드), `:1179-1195` (`data-rps-root`, `GameShell compactHeader newGameVariant="ghost"`), `:1202-1276` (모드·AI 컨트롤 데크), `:1280` (`rps-board`), `:1291-1403` (`rps-match` 고정 `32px` 바·`:1334-1353` `rps-match-point`), `:1406-1595` (`rps-player-hand`, `:1492-1512` `rps-shoot-dots`, `:1516-1563` `rps-computer-hand` 헤더·`rps-gardener-avatar`), `:1598-1684` (`rps-result`, `rps-countdown-text`, `rps-streak`/최근 5판 칩 고정 `44px` 슬롯), `:1687-1759` (`rps-choice` 3버튼), `:1763-1808` (`rps-confirm-overlay` UX #8 확인 모달), `:1811-1912` (`match-win`/`match-lose` 단일 크림 종이 모달·`:1819` `!reduced` 조건부 `<Confetti>`·`:1879` `rps-play-again-btn`·`:1891` `rps-daily-progress`), `:1916-2005` (`rps-history` 데스크톱 우측 최근 5판·누적 전적·키보드 범례 사이드바).
- `src/lib/games/gardenRollout.ts`: `:59` (`ROLLOUT_WAVES`), `:261` (`GARDEN_PAPER_BOARD` 편입).
- `src/lib/games/loadingBox.ts`: `:44` (`'rock-paper-scissors': { m: 496, d: 570, l: 520 }`).
