# Space Shooter (`space-shooter`) PR #988 사후 역순 이중 블라인드 X/Y 채점 및 장부 실측 Δ 확정

> 단계: 사후 검증 문서 전용 PR (게임 코드·엔진·`RULES.md`·`package.json` 변경 **0**) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 리마스터 구현 PR: **PR #988** (`cdd45ef95e41164cf1a92f5815de47d6abc51290`, `cdd45ef9`)
> After 실측·캡처 기준 SHA: **`9f42a4ae0021adf049f9095c7d2cd07cd942c965`** (`9f42a4ae`, PR #988 + PR #990 머지 `origin/main` 정적 빌드 `out/`에서 Space Shooter 게임 코드 `cdd45ef9`와 100% 동일 상태로 실측·캡처; 본 문서의 모든 코드 줄 번호는 `git show 9f42a4ae:<path>` 기준)
> Before 비교 기준 SHA: **`7bc8be352f0e8a47501ecf5a1d61debfb94d5b07`** (`7bc8be35`, PR #990, [기준 채점 보고서](space-shooter-baseline-2026-12-22.md))
> 캡처 경로: `docs/team/quality/space-shooter-after-2026-12-23/01.png` ~ `12.png` (12장 · 기존 Before `docs/team/quality/space-shooter-before-2026-12-22/01.png`~`12.png` 및 `space-shooter-7bc8be35-before-log.json` 무수정 보존) · 계측 로그 `docs/team/quality/space-shooter-after-2026-12-23/space-shooter-9f42a4ae-after-log.json` (`baseUrl: "static-out-bundle"`, 프로덕션 `out/`, `/api/**` 204 목)
> 참고: 본 실측(`9f42a4ae`) 이후 3인 공통 보완 과제 Top 3(세부 5건)는 후속 S-폴리시 **PR #995** (`88c4768af7f76a8b1300db4d0d2f524c58e6a319`, `88c4768a`)에서 이미 머지 완료됐다. 본 문서의 모든 실측·캡처·분석은 `9f42a4ae` 시점 사실만 기록한다.

---

## 1. Before (`7bc8be35`) vs After (`9f42a4ae`, PR #988) 실측 비교

프로덕션 정적 빌드(`pnpm build` → `out/`, 325/325 정적 페이지)를 100% 헤드리스 Playwright(`headless: true`)로 띄우고 Before(`7bc8be35`)와 동일한 1:1 조건(`360×740`·`360×780`·`390×844` 터치 `dpr=2`, `1440×900` 데스크톱 `dpr=1`, `/space-shooter?ref=qa`, `/api/**` 204 목, 자연 플레이 3판 실 `Math.random`·실 `Date.now`)에서 실측·캡처했다.

### 1-1. 4뷰포트 레이아웃·HUD 안정성·터치·대비·CVD·조작 가드·자동 게이트 실측

| 항목 | Before (`7bc8be35`, PR #990) | After (`9f42a4ae`, PR #988) | 변화·판정 |
|---|---|---|---|
| **4뷰포트 1행 `44px` HUD (`360×740`·`360×780`·`390×844`·`1440×900`) & 5자리 점수** | 4뷰포트 초기 2행 `76px`·2줄 `New Game`(`63×52px`), `360`/`390` 교전 중 3자리 점수에서 **3행 `118px` 폭발 (`+42px` 급강하)**, OS 3D `⏸`/`🔊` | **전 4뷰포트 초기·교전 중·5자리 점수(`12,345` / `99,999`) 전원 1행 `44px` 고정** (`360`: `344×44`, `390`: `374×44`, `1440`: `736×44`, **`rowCount=1` · `pillOverlapPx=0` · `hudJumpPx=0px` · `hudJumpPx5Digits=0px` · `scoreScrollOverflowPx=0px`**), `New`/`New Game` 1줄, 플랫 SVG 버튼 | **모바일 3행 `+42px` 폭발 및 5자리 점프 완전 해소** |
| **보드 높이 고정·폴드 클리핑·모달 넘침·가로 넘침** | 게임오버 시 보드 강제 신장(`360` `328→430px` **`+102px`**, `390` `358→430px` **`+72px`**), `03.png` 스티키 헤더 `Score 240` 절단, `+N` 점수 덮음·유출 | **전 4뷰포트 전 상태 보드 높이 고정** (`360`: `344×404`, `390`: `374×404`, `1440`: `448×465.8`, **`boardStretchPx=0px` · `foldClipPx=0px` · `overflowX=0px` · `overlayPanelOverflowPx=0px` · `confettiOnOver=0`**), 인캔버스 클램프 팝업으로 HUD 덮음·유출 `0` | **보드 `+102/+72px` 신장 → `0px`, 전 뷰포트 폴드 내 완결 수용** |
| **콜드 로드 및 플레이 후 `CLS` (`360×740` / `360×780` / `390×844` / `1440×900`)** | 콜드 `0 / 0 / 0 / 0`, 플레이 후 **`0.0051 / 0.0111 / 0.0148 / 0.0004`** (HUD 3행 리플로우 시프트) | **모바일 3뷰포트 콜드 `0 / 0 / 0` · 데스크톱 `1440×900` `0.0013`**, 플레이 후 **`0.0007 / 0.0006 / 0.0005 / 0.0013`** (`390` 플레이 후 `CLS` **`96.6%` 감소**, 전 구간 `≤0.0013`) | **모바일 교전 시프트 사실상 제거** |
| **`ux-audit` (`390×844` 터치)** | 공식 CLI `small: []`이나 `PlayZone` 상단 12% 데드존 + `▶ Play` 드래그 삼킴 | **공식 `scripts/ux-audit.mjs` 전 항목 `0`** (`small: []`, `zoomInputs: []`, `overflowX: 0`, `noFeedback: []`, `touchNone: ["canvas#space-board 358x388", "div 358x388"]`) · **확장 5상태(`ready`/`running`/`paused`/`confirm`/`over`) 전원 `small/overlap/clipped/noFeedback/zoomInputs = []`, `overflowX: 0`** | **전 상태 터치 타깃·피드백·클리핑 결함 `0`건 달성** |
| **Python 알파 합성(src-over) WCAG 2.1 + Machado (2009) CVD 전수 검증** | 일반 **`6/27` FAIL · CVD `7/27` FAIL**(구조 비텍스트 5건 `1.00~1.67:1`, 비활성 `Submit` `3.44:1`, Row 0 눈 Protan `2.80:1`), 4행 동일 실루엣 + 탄환 CVD 충돌(`ΔE 3.9~15.8`), 다크 슬랩 세계관 단절 `14.06:1` | **총 `44`쌍 채점(정보성 2쌍 포함 46건): 일반 시력 `44 / 44` 전원 PASS (`normalFails: 0`) · 텍스트 `18 / 18`쌍 4시각(N/P/D/T) 전원 PASS (최저 Normal `7.51:1` / All-CVD `6.77:1 ≥ 4.5:1`) · 비텍스트 `26`쌍 일반 시력 `26 / 26` PASS (최저 `3.15:1`)** · 크림 정원 조화 `board-frame (#f4e6ca) vs cream-paper (#fffaf0) = 1.19:1` · 전투 엔티티 7종(21쌍) **전원 고유 실루엣 이중 부호화(`dualCoded: true`, Crown/Twin-Wing/Diamond/Orb Scout·Starfighter·Vertical Beam·Spinning Diamond+White Core)** *(※ `anyCvdFails: 1` 정직 기록: `overlay:ready-border-vs-sky` `#8c6223` vs `#121a3a`가 Normal `3.15` / Deutan `3.37` / Tritan `3.08` 통과, Protan `2.81:1` 경미 미달 — 카드 본체 `#fff7e6` vs 하늘은 >15:1이며 해당 1건은 후속 PR #995에서 `≥3.3:1` 보완 완료)* | **일반 시력 `6/27 FAIL → 0/44 FAIL` · 세계관 `14.06:1 → 1.19:1` · 전 엔티티 형태 이중 부호화 달성** |
| **`0-spin rAF` · `reduced-motion` · `400ms` 쉴드 · UX #8 · `blur`/`visibilitychange` · `Play` 드래그 · 키보드 · 종료 사유 분리** | `ready/paused/over` rAF `241/240/241회/2s` 공회전, RM `.anim-float` 14회·`<Confetti>` 1개·정적 별 소거, `41ms` 쉴드 관통, UX #8 무확인 리셋, `blur` 미정지, `▶ Play` 드래그 삼킴, `A`/`D` 미지원·수정자 누수, 패배 시 초록 `New best!` 혼선 | **전 프로브 PASS**: ① **`0-spin rAF`** 일반·`reduced-motion` 모두 `ready=0 / paused=0 / over=0` (`2000ms` 측정) ② **`reduced-motion`** `runningAnimationsInSpaceRoot=0`, `.anim-float=0`, `<Confetti>=0`, `staticStarsPresentUnderRM=true` ③ **`400ms` 쉴드** 마운트 시 `guardAtMount=true`·`pointerEvents="none"`·조기 클릭/`R` 차단(`earlyClickBlocked=true`) → 500ms 후 해제·정상 재시작 ④ **UX #8 `space-confirm-dialog`** (`role="dialog"`, `aria-modal="true"`, `Escape` 취소·점수 `170` 보존, `Start New` `0` 초기화) ⑤ **`window.blur`·`visibilitychange(hidden)` 자동 정지**(rAF `0`, 점수 변동 0, 복귀 시 `paused` 유지) ⑥ **`Play` 버튼 직접 드래그 시작 관통**(`dragOnPlayBtnStartedGame=true`), `canvas tabIndex="0"`, `Ctrl`/`Meta`/`Alt` 수정자 차단, `A`/`D`+`Space`+`P` 지원 ⑦ **`Game Over` + 사유 배지(`Ship Destroyed` / `Defense Breached`) + `New Best!` 조건부 배지 분리** | **전 안전장치·접근성·모션·상태 정합성 결함 전면 해소** |
| **자동 게이트 (`vitest` · `build` · `routes` · `consistency`)** | `GameSpaceShooter.test.tsx`·`spaceshooter/garden.test.ts` 부재 (`engine.test.ts` 17건) | **`vitest 34/34` 통과** (`spaceshooter/engine.test.ts` 17 + `spaceshooter/garden.test.ts` 9 + `GameSpaceShooter.test.tsx` 8) · **`pnpm build` 325/325**(Space Shooter 경고 0) · **`check-routes` 118+54 OK** · **`consistency --strict` 118쪽 모순 0/미연결 0** | **전항 통과** |

### 1-2. 자연 플레이 3판 실측 (`9f42a4ae`, 실 `Math.random`·실 `Date.now`)

| 판 ID | 뷰포트·입력 | 첫 준비(`firstReadyMs`) | 최종 점수 | 웨이브 / 잔기 | 종료 사유 배지 / `New Best!` | `best:space-shooter` | `stats:space-shooter` | `played:all` | 긴 프레임 (>50ms) | 콘솔 / 페이지 오류 |
|---|---|---:|---:|---|---|---|---|---|---|---|
| `nat-1-390-touch` | `390×844` 터치/드래그 | `807 ms` | `210` | Wave 1 / Lives `0` | `Game Over` · `Ship Destroyed` · **`New Best!` (`true`)** | `"210"` | `{"plays":1,"wins":0}` | `["space-shooter"]` | `0` | `0 / 0` |
| `nat-2-390-touch-retry` | `390×844` `Play Again` 연전 | — *(게이트 스킵)* | `20` | Wave 1 / Lives `0` | `Game Over` · `Ship Destroyed` · **`New Best!` 미표시 (`false`)** | `"210"` *(최고 유지)* | `{"plays":2,"wins":0}` | `["space-shooter"]` | — | `0 / 0` |
| `nat-3-1440-desktop` | `1440×900` 키보드(`A/D`+`← →`+`Space`+`P`) | `811 ms` | `80` | Wave 1 / Lives `3` | `Game Over` · `Defense Breached` · **`New Best!` (`true`)** | `"80"` | `{"plays":1,"wins":0}` | `["space-shooter"]` | `0` | `0 / 0` |
| **요약** | 2뷰포트 3판 | `807~811 ms` | **3/3 완주** | 피격·방어선 돌파 둘 다 검증 | 사유 2종·신기록 배지 분기 정상 | 저장·유지 정상 | `plays 1→2` 정상 | 정상 | **0건** | **총 `0 / 0`** |

*(데스크톱 `nat-3` 중 `P` 일시정지 → `gate-resume` 포커스 → `P` 재개 `pausedByP/resumeFocused/resumedByP = true/true/true` 정상 확인.)*

### 1-3. 결정적 장면 캡처 12장 (`docs/team/quality/space-shooter-after-2026-12-23/01.png` ~ `12.png`, Before 12장과 1:1 대칭)

전 12장 PNG `IHDR`/`IDAT`/`IEND` 클린 청크(보조 청크 0), `mtime: 2026-12-23T00:00:00Z`, Before 12장과 12/12 해상도 완전 일치(`720×1480` · `780×1688` · `1440×900`), 12장 전수 육안 검수 완료, 콘솔/페이지 오류 `0/0`:

| 파일 | 뷰포트 (PNG 픽셀 · 크기) | `scrollY` | HUD (`w×h` · 행) | 보드 (`w×h`) | SHA-256 | 장면 요약 (`overflowX=0`, `foldClipPx=0`) |
|---|---|---:|---|---|---|---|
| `01.png` | `360×740` (`720×1480` · `168,981 B`) | `0` | `344×44` (1행) | `344×404` | `5fbc0d7f00fa430a45c36343e546557ebd3bc721944d9c56f3b0dbbf8e13a4ab` | 소형 모바일 콜드 로드 `ready` 게이트 (44px 1행 HUD, 브래스 천문대 프레임, 4종 실루엣 적·3벙커·하단 엄지 트랙) |
| `02.png` | `360×740` (`720×1480` · `172,201 B`) | `0` | `344×44` (1행) | `344×404` | `4cf3bc55a8d2dcc8b6db09cfcae6da18e145bae017caf10d473e4dd2c85d8c33` | 소형 모바일 교전 중 (`Score 180`, 44px 1행 HUD 점프 `0px`, `+30 ×3` 인캔버스 팝업, `S`/`+` 파워업 드롭, 벙커 침식) |
| `03.png` | `360×740` (`720×1480` · `171,311 B`) | `180` | `344×44` (1행) | `344×404` | `34112b85f8fb1f9b2fa4ed33ab9a8896291b02888d4ac8af966c488d5e0f0012` | 소형 모바일 하단 스크롤 (`scrollY=180`, 크림 정원 조화·적 다이아 탄환·파워업 및 하단 `PLAY NEXT` 카드) |
| `04.png` | `390×844` (`780×1688` · `211,790 B`) | `0` | `374×44` (1행) | `374×404` | `81e2636082a3a246ff940744c4c077b6e43dc2c6c1f3b36f68e4a4986562e29c` | 표준 모바일 콜드 로드 `ready` 게이트 (`GARDEN_PAPER_BOARD` 크림 종이 + 44px 1행 HUD + 플랫 SVG 버튼 + GOAL 정리) |
| `05.png` | `390×844` (`780×1688` · `212,987 B`) | `0` | `374×44` (1행) | `374×404` | `2df3a3eab0f6158e493caef0a25febd3692255ca41a42ce677498220c93816f0` | 표준 모바일 교전·폭발 (`Score 180`, `+60 ×3` 충격파·벙커 침식·적 다이아 탄환·아군 골드 빔·HUD 점프 `0px`) |
| `06.png` | `390×844` (`780×1688` · `205,492 B`) | `0` | `374×44` (1행) | `374×404` | `dc02ab7392e6bd09cc01b02863b99d4162fd56db0f5ef77fb20f83e91c432edc` | 표준 모바일 일시정지 (`Paused` 모달, `Tap Resume to continue` 모바일 전용 카피, 키보드 `Press P` 미노출) |
| `07.png` | `390×844` (`780×1688` · `224,155 B`) | `0` | `374×44` (1행) | `374×404` | `3cfca7a7b85fa6f4c74daaa7f5072c42b8629b451fa9f0336918269af0c5a6a7` | 표준 모바일 피격/위기 (`Score 940`, `Lives 1` 크림슨 경고 HUD 배지 + 캔버스 위험 비네트 + 무적 피격 연출) |
| `08.png` | `390×844` (`780×1688` · `248,961 B`) | `0` | `374×44` (1행) | `374×404` | `855c9fe66e4d03c374077ccdf2b1dc7077169a975af189b3492b9dc8b4cdaa58` | 표준 모바일 게임오버 (`Game Over` + `Defense Breached` + `New Best!` 배지, 3열 요약, 보드 신장 `0px`, 컨페티 `0`, 고대비 `Submit`) |
| `09.png` | `1440×900` (`1440×900` · `145,490 B`) | `0` | `736×44` (1행) | `448×465.8` | `5150921ddcde9beb15a9f49a88a51a62a052b8aa2489205e98112e655bebd60f` | 데스크톱 콜드 로드 `ready` 게이트 (44px 1행 풀폭 HUD + 2열 천문대 텔레메트리 패널·4종 적/UFO 점수 범례) |
| `10.png` | `1440×900` (`1440×900` · `144,717 B`) | `0` | `736×44` (1행) | `448×465.8` | `cec872bd694254e3fc10b3e6ab7ed2db39833a57849dc0f30784c0bee4ad3248` | 데스크톱 키보드 전투 위기 (`Score 1,190`, `Lives 1` 크림슨 HUD·위험 비네트 + 우측 텔레메트리 `Kills 17`) |
| `11.png` | `1440×900` (`1440×900` · `145,253 B`) | `0` | `736×44` (1행) | `448×465.8` | `61bb51314c3121ff48bf9b6440a9aef5dd914a18e34f517702200669f7c8cd41` | 데스크톱 교전 중 (`Score 310`, `Lives 3`, `Combo ×4`, `Kills 10`, `+40 ×4` 팝업·실드 `+` 드롭·3벙커 방어) |
| `12.png` | `1440×900` (`1440×900` · `156,736 B`) | `0` | `736×44` (1행) | `448×465.8` | `21d0f91a4d4517ec6b21d8d61741664f48b30547773b7ac0099c2a34282eaea2` | 데스크톱 게임오버 (`Game Over` + `Defense Breached` + `New Best!` 배지, 보드 신장 `0px`, `Click Play Again` 모순 카피 `0`) |

---

## 2. 역순 이중 블라인드 X/Y 3인 확정 집계 (D-1210-07 정본 · 누적 30전 30승 만장일치 · 역순 역대 1위 페어 Δ `+4.10`)

작성·구현 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`ss-xy-1-1223`, `ss-xy-2-1223`, `ss-xy-3-1223`)에게 중립 파일명(`01.png`~`12.png`)·PNG 메타데이터 클린(`IHDR`/`IDAT`/`IEND` 전용, 0 pixel diff)·`mtime` 통일(`2026-12-23T00:00:00Z`)·SHA-256 **72/72** 검증(`r1`: `X=After, Y=Before` / `r2`: `X=Before, Y=After` 역순 / `r3`: `X=After, Y=Before`, 힌트 파일 0개)을 통과한 역순 번들만 전달해 단독 비교 채점했다.

| 리뷰어 | 번들(순서) | 승자 | After (/10) · 판정 | Before (/10) · 판정 | 페어 Δ (/10) | After 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | Before 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | 8축 Δ |
|---|---|---|---:|---:|---:|---|---|---:|
| `ss-xy-1-1223` | `r1` (`X=After, Y=Before`) | **X (After)** | **7.1** · 조건부 출시 | 2.8 · 출시 불가 | **+4.3** | `[2, 2, 2, 2, 2, 2, 2, 3]` = **17** | `[1, 1, 1, 1, 1, 1, 0, 0]` = **6** | **+11** |
| `ss-xy-2-1223` | `r2` (`X=Before, Y=After` · **역순**) | **Y (After)** | **7.4** · 조건부 출시 | 3.2 · 출시 불가 | **+4.2** | `[3, 2, 2, 2, 2, 2, 2, 3]` = **18** | `[1, 1, 1, 0, 1, 1, 0, 0]` = **5** | **+13** |
| `ss-xy-3-1223` | `r3` (`X=After, Y=Before`) | **X (After)** | **7.2** · 조건부 출시 | 3.4 · 출시 불가 | **+3.8** | `[2, 2, 2, 2, 2, 2, 2, 3]` = **17** | `[1, 1, 1, 0, 1, 1, 0, 1]` = **6** | **+11** |
| **확정 집계** | **역순(`r2`) 포함 3/3 만장일치 (누적 30전 30승)** | **3/3 After 승** | **평균 7.23** · **중앙값 7.20** *(편차 `0.3 ≤ 2.0`, 3/3 조건부 출시)* | **평균 3.13** · **중앙값 3.20** *(편차 `0.6 ≤ 2.0`, 3/3 출시 불가)* | **평균 +4.10** *(중앙값 `+4.20`, 사전 기준선 `3.13` 대비 **+4.10**)* | **8축 항목별 중앙값 `[2,2,2,2,2,2,2,3]` = `17 / 24`** *(개별 `17 / 18 / 17`, 합계 중앙값 동일 `17 / 24`)* | **8축 항목별 중앙값 `[1,1,1,0,1,1,0,0]` = `5 / 24`** *(개별 `6 / 5 / 6`)* | **+12** *(개인 +11/+13/+11 · 기준선 `6→17` **+11**)* |

- **D-1210-07 판정**: **누적 30전 30승 만장일치 After 승 (3/3) · 역순 이중 블라인드 역대 1위 페어 Δ `+4.10` 신기록** — After 평균 **`7.23 / 10.0`**(중앙값 `7.20`, 편차 `0.3 ≤ 2.0`)이 페어 Before 평균(**`3.13 / 10.0`**, 페어 평균 Δ **`+4.10`** · 중앙값 **`+4.20`**)과 PR #990 단독 기준선(**`3.13 / 10.0`**, Δ **`+4.10`**)을 모두 압도해 사전 목표(**`≥ 7.2 / 10`**, 개선폭 **`Δ ≥ +4.0`**)를 초과 달성했다 *(참고: 장부 기준 기존 역순 이중 블라인드 페어 Δ 최고는 `battleship` `+4.00`·`gem-match`/`sokoban` `+3.97`·`rock-paper-scissors` `+3.93`이며 본 게임 `+4.10`이 역순 도입 이후 역대 1위를 경신했다; 비역순 포함 전체 페어 Δ 참고 최고는 `reaction-time` `+4.30`·`simon` `+4.23`·`breakout`/`hangman` `+4.13`, 전체 사후 평균 참고 상위는 `number-memory` `7.70`·`simon` `7.60`·`word-search` `7.53`·`rock-paper-scissors` `7.33`)*. 다만 장부 8축 합계는 **`17 / 24`**로 사전 목표(`≥ 18 / 24`) 대비 `-1`점 미달임을 정직하게 기록하며, 3인 공통 보완 과제 Top 3는 후속 S-폴리시 **PR #995** (`88c4768a`)에서 이미 머지 완료됐다.
- **3인 공통 승부 요인**: ① `GARDEN_PAPER_BOARD` 크림·브래스 스타가든 천문대 정체성과 데스크톱 2열 텔레메트리 캐비닛(`세계관` 3/3 만장일치 만점 `3/3`), ② 4종 고유 실루엣 적 + 3개 파괴 가능 브래스 벙커 + 보너스 골든 UFO + `S`/`+` 파워업 + ×2~×5 콤보 + 하단 독립 엄지 트랙으로 1종 색놀이 프로토타입을 정식 아케이드 슈터로 도약, ③ 4뷰포트 1행 `44px` 고정 HUD(`hudJumpPx=0px`, 5자리 `0px`)·`boardStretchPx=0px`·`Lives 1` 경고 HUD/비네트·`Game Over` + 사유 배지(`Defense Breached`/`Ship Destroyed`) + `New Best!` 명확 분리·`0-spin rAF`·`400ms` 쉴드·UX #8 확인 모달 완비.

---

## 3. 사전 가설 (`Ha · Hb · Hc`) 실측 Δ 비교 및 장부 갱신 (`6 / 24 → 17 / 24`, `+11`)

> **총괄 및 산술 정합**: 장부 8축은 블라인드 3인 항목별 중앙값 **`[2, 2, 2, 2, 2, 2, 2, 3]` = 합계 `17 / 24`**(개인 합계 `17 / 18 / 17`, 합계 중앙값 동일 `17 / 24`)로 확정하며, 사전 장부(PR #990, `7bc8be35`) **`6 / 24`**(`[1, 1, 1, 1, 1, 0, 0, 1]`) 대비 실측 **Δ `+11`**다. 사전 가설 총 Δ **`+12`**(`6 → 18 / 24`, 목표 벡터 `[2, 3, 2, 2, 2, 2, 2, 3]`) 대비 **7/8축 정확 달성**(`세계관` 3/3 만장일치 만점 `3/3` 포함), **`조작감` 1축만 목표(`1→3`, `+2`) 대비 `1→2` (`+1`, `-1` 미달)**로 총합 `-1`점(`17/24`)을 정직하게 기록한다. 페어 비교에서 전 8축이 3/3 전원 상향돼 **반증 축은 `0`건**이다.

| 가설 | 대상 축 (사전 가설) | 기준 장부 (PR #990) | 사후 장부 (PR #988) | 장부 실측 Δ | 블라인드 페어 3인 (Before → After) | 판정 및 근거 |
|---|---|---:|---:|---:|---|---|
| **Ha** | 첫 10초 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→3`, `1→2` (3/3 상향, 중앙값 `2`) | **달성 (+1)** — 1행 `44px` HUD, 블러 없는 선명한 천문대 편대·3벙커·중앙 `Play` 카드, GOAL `↑↓←→` 노이즈 제거, 플랫폼별 1줄 안내 |
| **Hb** | 조작감 (`+2`, `1→3`) | 1 | **2** | **+1 (목표 대비 `-1`)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **부분 달성 (+1, 가설 `+2` 대비 `-1` 정직 기재)** — `Play` 드래그 즉시 관통, 하단 독립 엄지 트랙, `400ms` 쉴드, UX #8 확인 모달, `blur`/`visibilitychange` 자동 정지, `A`/`D`·수정자 가드 완비로 3/3 상향했으나 플레이 중 페이지 스크롤 잠금 보강 여지로 만점 `3` 보류 *(PR #995에서 보강)* |
| **Hb** | 손맛 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — `1.2s` 피격 무적 프레임(i-frames, 200시드 연속 피격 `0`), `Lives 1` 붉은 HUD·위험 비네트, 폭발 충격파·인캔버스 콤보 팝업, `0-spin rAF`(`0/0/0`), `reduced-motion` `0`-잔상·정적 별 보존 |
| **Ha** | 읽기 쉬움 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `0→2`, `0→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — WCAG+Machado 일반 시력 `44/44` `0실패`(텍스트 18/18 4시각 `≥6.77:1`), 4종 고유 실루엣 적 + 아군 골드 빔/적 크림슨-화이트 다이아 탄환 이중 부호화, 모바일 `Press P`·모순 카피 제거 *(잔여: `ready-border-vs-sky` Protan `2.81`·팝업 외곽선 분리는 PR #995에서 해소)* |
| **Hc** | 난이도 곡선 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 3개 파괴 가능 브래스 벙커(HP 2→1→0), 골든 보너스 UFO(150+점·파워업 확정 드롭), `S`(3발 확산)·`+`(실드) 파워업, ×2~×5 콤보, 웨이브 보너스·하강 가속으로 전술 깊이 확보 |
| **Hc** | 다시 하고 싶음 (`+2`, `0→2`) | 0 | **2** | **+2 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+2)** — 자연 3판 오류 `0/0`·`best:space-shooter`/`stats:space-shooter` 무결성, `Game Over` + 사유 배지(`Defense Breached`/`Ship Destroyed`) + 조건부 `New Best!` 배지 분리, 3열 결과 요약(`Score`/`Wave`/`Combo`), 패배 컨페티 `0` |
| **Ha** | 모바일 390 (`+2`, `0→2`) | 0 | **2** | **+2 (달성)** | `0→2`, `0→2`, `0→2` (3/3 상향, 만장일치 `2`) | **달성 (+2)** — `360`/`390` 콜드 `CLS 0`(플레이 후 `0.0005~0.0007`), 1행 `44px` HUD(`hudJumpPx=0px`, 5자리 `0px`), `boardStretchPx=0px`, `foldClipPx=0px`, `overflowX=0`, `ux-audit` 5상태 `0/0/0/0/0`, 하단 엄지 트랙 기체 가림 해소 |
| **Ha** | 세계관 (`+2`, `1→3`) | 1 | **3** | **+2 (달성 · 만점)** | `0→3`, `0→3`, `1→3` (3/3 상향, 만장일치 `3`) | **달성 (+2 · 3/3 만점)** — `GARDEN_PAPER_BOARD` 크림 종이 판(`1.19:1`)·브래스 천문대 프레임·딥 인디고 별하늘·플랫 SVG 아이콘·데스크톱 2열 텔레메트리 캐비닛·`GameOverlay tone="cozy"`로 3/3 만장일치 만점 |
| **합계** | **8축 총합** | **6 / 24** | **17 / 24** | **+11** *(가설 +12, `-1` 미달)* | **항목별 중앙값 `17/24` (개인 `17·18·17`, 합계 중앙값 `17/24`) vs 페어 Before `5/24` (개인 `6·5·6`)** | **7/8축 정확 달성(`세계관` 만점 `3/3`) · `조작감` 1축 `-1` 정직 기재 · 반증 `0`건 · 목표 `≥7.2/10`·`Δ≥+4.0` 초과 달성 (`7.23/10`, 역순 역대 1위 페어 `Δ +4.10`)** |

---

## 4. 3인 공통 보완 과제 Top 3 (후속 S-폴리시 PR #995 [`88c4768a`]에서 이미 머지 완료)

3인 평가(3/3 `조건부 출시`, 평균 `7.23/10`, `17/24`)에서 공통 지적된 보완 과제 Top 3를 실측 기준 커밋 `9f42a4ae`에서 정직하게 기록한다. *(본 문서는 `9f42a4ae` 실측 기준 전용이며 코드 수정 0; 아래 Top 3 전 항목은 후속 S-폴리시 **PR #995 [`88c4768a`]**에서 4파일 비고위험 범위로 이미 머지 완료됐다.)*

1. **모바일 HUD 실시간 `COMBO`·`Spread`/`Shield` 지속 게이지 부재 및 플레이 중 터치 스크롤 잠금 보강** (`src/components/games/GameSpaceShooter.tsx:1185-1270, 1311-1319`, `02.png`·`05.png`·`07.png`):
   - 데스크톱 우측 사이드바(`space-side-panel`)에는 실시간 `COMBO`, `Spread ×3 (S)` 게이지, `Energy Shield (+)` 상태가 표시되나 모바일 뷰포트에서는 캔버스 팝업 외 지속 인디케이터가 노출되지 않으며, 플레이 중 터치 스크롤 간섭 차단을 강화할 여지가 있음 → **PR #995 [`88c4768a`] 반영 완료**.
2. **인캔버스 점수 팝업 외곽선/오프셋 분리 및 전투 타격 주스·성운 패럴랙스 보강** (`src/lib/games/spaceshooter/garden.ts:1317-1594`, `02.png`·`05.png`·`11.png`):
   - 연속 격추 시 `+30 ×3`·`+20 ×2`·`+40 ×4` 팝업이 인접 적 스프라이트나 다른 팝업과 겹쳐 보일 수 있으며, 배경 밤하늘에 은은한 성운 깊이감과 타격 히트 플래시 주스를 더하면 전투 체감이 개선됨 → **PR #995 [`88c4768a`] 반영 완료**.
3. **모달 `MAX COMBO` 라벨 명확화 · 사이드바 중복 `WAVE` 교체 · `Pause` 활성 코발트 블루 브랜드 통일 및 `ready-border-vs-sky` Protan 대비 보강** (`src/lib/games/spaceshooter/garden.ts:82-84, 120-124`, `src/components/games/GameSpaceShooter.tsx:154-158, 1536-1550, 1588-1615`, `01.png`·`06.png`·`08.png`·`09.png`·`12.png`):
   - 종료 모달 3열 요약의 `COMBO` 라벨이 최고 콤보(`MAX COMBO`)임을 명시할 여지가 있고, 데스크톱 사이드바 첫 칸 `WAVE`가 상단 HUD `WAVE`와 중복되며, 일시정지 버튼 활성 배경(`btnActiveBg #23476e`)의 코발트 블루 톤이 천문대 크림·포레스트 팔레트와 미세하게 어긋남. 또한 WCAG 감사에서 `readyBorder #8c6223` vs `skyMid #121a3a`가 Protan `2.81:1` 경미 미달 → **PR #995 [`88c4768a`]에서 전 항목 및 Protan `≥3.3:1` 해소 완료**.

---

## 5. 주요 코드 줄 번호 교차 검증 (`git show 9f42a4ae:<path> | nl -ba`)

- `src/lib/games/spaceshooter/garden.ts`: `:6-7` (`GARDEN_FIELD_W = 480`, `GARDEN_FIELD_H = 520`), `:43-65` (`START_LIVES = 3`, `INVULN_FRAMES = 72`, `SPREAD_DURATION_FRAMES = 480`, `UFO_POINTS = 150`, `OVERLAY_SHIELD_MS = 400`, `POINTER_COMPAT_CLICK_MS = 500`), `:73-192` (`SPACE_COLORS` WCAG 2.1+Machado CVD 팔레트, `:121` `readyBorder: '#8c6223'`), `:202-231` (`ENEMY_TIER_SPECS` 4종 고유 실루엣), `:401, :406` (`enemyTierForRow`, `comboMultiplierFor`), `:432-458` (`buildBunkers` 3개 브래스 아치 벙커 36셀), `:460-490` (`createGardenSpaceGame`), `:499-504` (`snapPlayerToward`), `:536-970` (`stepGardenSpace` — `:812` `invulnFrames = INVULN_FRAMES` 1.2초 무적, `destroyed`/`breach` 분기, 웨이브 클리어), `:972-983` (`overReasonCopy` `Defense Breached`/`Ship Destroyed`), `:985-1002` (`statusHintCopy` 모바일/데스크톱 분리), `:1004-1017` (`seedStarField`), `:1317-1594` (`drawGardenSpaceBoard` — `:1548-1591` `reduced` 분기 및 클램프 팝업).
- `src/components/games/GameSpaceShooter.tsx`: `:70-309` (`SPACE_STYLE` — `:102-146` 1행 `44px` 고정폭 HUD, `:147-166` 버튼/비활성/코발트 활성 상태, `:229-231` `data-overlay-guard="true"` `pointer-events: none`, `:291-308` `prefers-reduced-motion: reduce` 0-잔상), `:311-403` (`SoundOnIcon`, `SoundOffIcon`, `PauseIcon`, `PlayIcon`, `LifeHeartIcon`, `EnemyTierIcon`, `UfoTierIcon` 플랫 SVG), `:430` (`GameSpaceShooter`), `:482-502` (`armOverlayGuard`, `stopLoop`), `:507-550` (`syncHud` `bestRef`/`beatDuringRunRef`), `:575-594` (`draw`), `:598-793` (`frame` 0-spin rAF 루프, `recordFinish`), `:831-842` (`pauseGame`), `:863-905` (`startFreshRun`, `requestNewGame` UX #8 확인), `:950-967` (`window.blur`·`visibilitychange` 자동 정지), `:1023-1032` (`onPlayBtnPointerDown` 드래그 즉시 관통), `:1063-1134` (`onKeyDown` 수정자 가드·`A`/`D`·`Space`·`P`/`Escape`·`400ms` 쉴드), `:1137-1164` (`onPlayAgainClick` 400ms/500ms 가드, `trapTwoButtonFocus`), `:1174-1270` (`data-space-root`, `game-shell-header` 1행 `44px` HUD), `:1296-1302` (`space-danger-vignette`), `:1322-1355` (`gate-ready`), `:1358-1413` (`gate-paused`), `:1416-1461` (`space-confirm-dialog` UX #8), `:1464-1561` (`<GameOverlay tone="cozy" compact keepSeat quietNext>` — `:1476` `space-over-reason`, `:1488` `space-new-best-badge`, `:1555` `space-play-again-btn`), `:1567-1573` (`space-hint`), `:1577-1702` (`space-side-panel` 데스크톱 천문대 텔레메트리).
- `src/lib/games/gardenRollout.ts`: `:149` (`ROLLOUT_WAVES`), `:263` (`GARDEN_PAPER_BOARD` 편입), `:272` (`GARDEN_CANVAS`).
- `src/lib/games/loadingBox.ts`: `:57` (`'space-shooter': { m: 476, d: 600, l: 546 }`).
