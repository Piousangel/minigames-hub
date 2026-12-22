# Bubble Shooter (`bubble-shooter`) PR #970 사후 역순 이중 블라인드 X/Y 채점 및 장부 실측 Δ 확정

> 단계: 사후 검증 문서 전용 PR (게임 코드·엔진·`RULES.md`·`package.json` 변경 **0**) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 리마스터 구현 PR: **PR #970** (`dc26544f14794c36ba4dd8b82782568b0d56014f`, `dc26544f`)
> After 실측·캡처 기준 SHA: **`dc26544f14794c36ba4dd8b82782568b0d56014f`** (`dc26544f`, PR #970 머지 직후 `origin/main` 정적 빌드 `out/`)
> Before 비교 기준 SHA: **`4a92421f57d7c7d573d0b0fce2fc8f449bc6effa`** (`4a92421f`, PR #969, [기준 채점 보고서](bubble-shooter-baseline-2026-12-22.md))
> 캡처 경로: `docs/team/quality/captures/bubble-shooter/after-01.png` ~ `after-12.png` (12장 · 기존 Before `01.png`~`12.png` 및 `bubble-shooter-4a92421f-before-log.json` 무수정 보존) · 계측 로그 `docs/team/quality/captures/bubble-shooter/bubble-shooter-dc26544f-after-log.json` (`baseUrl: "static-out-bundle"`, 프로덕션 `out/`, `/api/hit` 204 수집 + `/api/leaderboard`·`/api/comments`·`/api/reactions` 스텁)

---

## 1. Before (`4a92421f`) vs After (`dc26544f`, PR #970) 실측 비교

프로덕션 정적 빌드(`pnpm build` → `out/`, 325/325 정적 페이지)를 100% 헤드리스 Playwright로 띄우고 Before(`4a92421f`)와 동일한 1:1 조건(`360×740`·`360×780`·`390×844` 터치 `dpr=2`, `1440×900` 데스크톱 `dpr=1`, `/bubble-shooter?ref=qa`, 12장 고정 시드 `mulberry32(20261222)` + 자연 플레이 3판 실 `Math.random`·실 `Date.now`)에서 실측·캡처했다.

### 1-1. 4뷰포트 레이아웃·HUD 안정성·터치·대비·CVD·rAF·조작 가드·자동 게이트 실측

| 항목 | Before (`4a92421f`, PR #969) | After (`dc26544f`, PR #970) | 변화·판정 |
|---|---|---|---|
| **4뷰포트 HUD (`360×740`·`360×780`·`390×844`·`1440×900`) & 5자리 Best (`12500`)** | `360×740` 5자리 Best 시 **3행 `76px`(+32px 점프)·2줄 `New Game`(`89.5×52px`)** 붕괴 | **전 4뷰포트 초기·5자리 Best 전원 1행 `44px` 고정** (`360`: `328×44` / `390`: `358×44` / `1440`: `736×44`, `hudRows=1`, `newGameLines=1`, 전 구간 **`hudJumpPx=0px`**) | **5자리 3행 HUD 붕괴 완전 퇴치** |
| **보드·폴드 클리핑·시트 팽창·모달 넘침·가로 넘침** | 득점 Game Over 시 시트 **`+72px` 확장**(`358→430px`), CTA `36px`/`Submit` `38px`(`<44px`), `1440` 단일 컬럼 암흑 여백 | **전 4뷰포트 `overflowX=0` · `foldClipPx=0px` · `seatExpansionPx=0px` · `boardStretchPx=0~0.1px` · CTA `Try again`/`View board` 전원 `44px`** (`360`: `312×340.6` / `390`: `342×373.3` / `1440`: `378×412.6` + 우측 사이드패널 `320×421.3`, `firstReadyMs: 620~628ms`, 콘솔/페이지 오류 `0/0`) *(관찰: `360px` `[data-overlay-panel]` 내부 스크롤 `33px` · `390px` `1px` · `1440px` `0px`, 외부 클리핑 `panelOverflowH/W=0px`)* | **시트 팽창 `+72px → 0px` 해소 · `360px` 내부 스크롤 `33px` S-폴리시 6번 등록** |
| **콜드 로드 `CLS` (`360×740` / `360×780` / `390×844` / `1440×900`)** | `0 / 0 / 0 / 0.000425` | **모바일 3뷰포트 콜드 `0 / 0 / 0` · 데스크톱 `1440×900` 콜드 `0.006468`** (`loadingBox.ts:47` 구형 단일 컬럼 높이 `d: 508` vs 2컬럼 실높이 차이) | **모바일 `0` 유지 · 데스크톱 `0.006468` S-폴리시 6번 등록** |
| **`scripts/ux-audit.mjs` (`390×844` 터치)** | 초기 화면만 `0/0/0/0` (Game Over CTA `36px`/Submit `38px` 미달) | **공식 CLI + 라이브 5상태(`ready`·`playing`·`paused`·`confirm`·`gameOver`) 전원 `0 / 0 / 0 / 0`** (`small: []`, `zoomInputs: []`, `overflowX: 0`, `noFeedback: []`, 전 버튼 `≥44px`) | **전 상태 터치 타깃·피드백 `0`결함** |
| **Python 알파 합성 + 21×21 방사형 그라디언트 WCAG 2.1 + Machado (2009) CVD** | 0% CVD 심볼(5색 10쌍 중 4쌍 치명 혼동 `ΔE2000 < 12`, 최악 `5.62`), DOM 비텍스트 `6/7`·`10/14` 실패, Canvas 3건 실패(위험선 `1.82:1`, 링 `2.26:1`, 테두리 `1.17:1`) | **5색 고유 기하학 심볼(`heart`/`star`/`leaf`/`drop`/`diamond`) · 21×21 방사형 그라디언트 `2,205`샘플(`[-0.48r, +0.48r]`) 정상·P·D·T `0실패`** (`globalMinNormal: 4.93:1`, `globalMinCvd: 4.57:1`) + **Canvas `27/27` `0실패`** (`minNormal: 5.10:1` / `minCvd: 4.69:1`: 안전 위험선 `5.10`/`4.69`, 경고 위험선 `6.82`/`5.60`, `DANGER` 배지 `7.66`/`6.61`) + **라이브 DOM 5상태(`ready`/`playing`/`paused`/`confirm`/`gameOver`, `linear-gradient(#fff3dc, #f3d9aa)` 최악 스톱 포함) 텍스트·UI 전원 `0실패`** (`ready`/`playing` 텍스트 최저 N`8.23`/CVD`8.02`·UI N`8.43`/CVD`8.23`; `paused`/`confirm` 텍스트 N`6.25`/CVD`5.49`; `gameOver` 텍스트 N`4.77`/CVD`4.66`·UI N`7.40`/CVD`7.26`, `gardenBoardMode="paper"`) | **21×21 방사형·Canvas·DOM 5상태 WCAG+CVD 실패 `0`건** |
| **위험선↔슈터 분리 간격 & 위기 경고** | `y=445.69` vs `SHOOTER.y=450` (정중앙 관통, 위기 경고 0) | **`DANGER_LINE_Y=406` vs `GARDEN_SHOOTER.y=476` = `70.0` 논리px 분리** (`360`: `45.5px` / `390`: `49.9px` / `1440`: `55.1px` CSS), row 8 근접 시 `DANGER` 빨간 배지 점등(`after-06.png`) | **위험선 슈터 관통 완전 해소** |
| **`0-spin rAF` & `AudioContext` 생명주기** | `idle 61회`, `over 61회` 상시 무한 공회전 | **`ready: 0` · `idle: 0` · `paused: 0` · `over: 0` · `unmounted(400ms): 0`** (`shooting: 15회`), `AudioContext` `created: 0 → 1(발사) → closed: 1(언마운트)` | **유휴·일시정지·종료 `0`-스핀 rAF & 오디오 `0`누수** |
| **`400ms` 오버레이 관통 쉴드 (실측 경과 ms)** | `40.9ms` 조기 클릭 시 즉시 닫힘 (`has400msShield: false`) | **실측 `earlyCheckMs = 1.8 ms`** 시점 `data-overlay-guard="true"` · `pointerEvents="none"` · 조기 클릭 차단(`blockedEarlyClick: true`) → **실측 `lateCheckMs = 439.3 ms`** 해제(`pointerEvents="auto"`) 후 `Try again` 정상 재시작 | **`400ms` 관통 방어 실증 (`1.8ms` 차단 / `439.3ms` 통과)** |
| **모바일 드래그-조준-릴리스 · 취소 · 스왑 · Pause/`blur`/`visibilitychange` · UX #8 · `keydown` 7/7 · `reduced-motion` · 카피/SVG** | `onPointerDown` 즉시 발사, `PlayZone` 상하 12%(`43px`) 데드존, 스왑/Pause/`blur`/`visibilitychange` 부재, UX #8 1클릭 리셋, `keydown` 7/7 가로채기, `reduced-motion` `+80` 스폰, 모바일 PC 문구·OS 이모지 `🔊` | **`PlayZone` 100% 커버(`top/bottom inset=0px`)** · `pointerdown` 조준 전용(`rafOnPointerDown: 0`) · 아래 당겨 취소(`rafAfterCancelRelease: 0`) · 상단 릴리스 발사(`rafAfterFireRelease: 15`) · **`Swap`(버튼/`S` 키) 토글** · **`P`/`window.blur`/`visibilitychange(hidden)` 자동 정지 및 복귀 유지** · **UX #8 `bubble-confirm-dialog`** · **`keydown` `7/7` 가드 통과**(`Ctrl`/`Meta`/`Alt`/`isComposing`/`repeat`/`<input>`/Game Over 전부 `defaultPrevented: false`, `rafDuringGuards: 0`) · **`prefers-reduced-motion` `0`-잔상**(`.anim-float: 0`, 착지 후 rAF `0`) · 모바일 전용 힌트·OS 이모지 `0`건 | **조작·가드·모션·카피 전면 해소** |
| **자동 게이트 (`vitest` · `build` · `routes` · `consistency`)** | `GameBubbleShooter.test.tsx` 부재 (`engine.test.ts` 11) | **`vitest 30/30` 통과** (`engine.test.ts` 11 + `garden.test.ts` 11 + `GameBubbleShooter.test.tsx` 8) · **`pnpm build` 325/325** · **`check-routes` 118+54 OK** · **`consistency --strict` 118쪽 모순 0/미연결 0** | **전항 통과** |

### 1-2. 자연 플레이 3판 실측 (`dc26544f`, 실 `Math.random`·실 `Date.now`)

| 판 ID | 뷰포트·입력 | 감속 모션 | 사전 Best | 첫 준비(`firstReadyMs`) | 플레이 시간 | 발사 수 | 최종 점수 | 중도 신기록 → 모달 제목 | `best:bubble-shooter` (리로드) | `stats:bubble-shooter` (리로드) | 콘솔 / 페이지 오류 |
|---|---|---|---:|---:|---:|---:|---:|---|---|---|---|
| `nat-1-390-touch-play-gameover-reload` | `390×844` 터치 드래그 | `no-preference` | `null` | `621 ms` | `3433 ms` | 11 | 0 | `false` → `"Game over"` | `null` (`null`, HUD `0`) | `{"plays":1,"wins":0}` (복원 OK) | `0 / 0` |
| `nat-2-390-touch-midrun-newbest-reduced-motion-reload` | `390×844` 터치 드래그 | `reduce` | `"10"` | `629 ms` | `3177 ms` | 10 | **170** | **`true` → `"New best!"`** | **`"170"` (`"170"`, HUD `170`)** | `{"plays":1,"wins":0}` (복원 OK) | `0 / 0` |
| `nat-3-1440-desktop-mouse-space-reload` | `1440×900` 마우스+`S`+`Space` | `no-preference` | `null` | `627 ms` | `1910 ms` | 7 | **210** | `"New best!"` | **`"210"` (`"210"`, HUD `210`)** | `{"plays":1,"wins":0}` (복원 OK) | `0 / 0` |
| **요약** | 2뷰포트 · 2입력 | 2모드 | 중도 신기록 실증 | `621~629 ms` | `1910~3433 ms` | 7~11발 | **3/3 완주** | `beatDuringRunRef` 보존 확인 | `best` 리로드 복원 정상 | `stats` 3/3 복원 정상 | **총 `0 / 0`** |

### 1-3. 결정적 장면 캡처 12장 (`docs/team/quality/captures/bubble-shooter/after-01.png` ~ `after-12.png`, Before 12장과 1:1 대칭)

전 12장 PNG `IHDR`/`IDAT`/`IEND` 클린 청크, `dimsMatchBefore: true`, `zeroByteCount: 0`, `metadataLeakCount: 0`, `mtime: 2026-12-22T00:00:00Z`, 세션 콘솔/페이지 오류 `0/0`:

| 파일 | 뷰포트 (PNG 픽셀 · 크기) | HUD (`w×h` · 행수) | 보드 (`w×h` · `foldClipPx`) | 장면 요약 (`overflowX=0`) |
|---|---|---|---|---|
| `after-01.png` | `390×844` (`780×1688` · `343,860 B`) | `358×44` (1행) | `342×373.3` (`0px`) | 모바일 390 초기 진입 (크림 정원 종이 판, 5색 CVD 이슬방울 심볼, 슈터 `70px` 위 분리 위험선, 미스 게이지·Swap 버튼) |
| `after-02.png` | `390×844` (`780×1688` · `395,165 B`) | 스크롤(`scrollY=180`) | 하단 스크롤 뷰 | 모바일 390 하단 스크롤 (`scrollY=180`, 온실 보드·모바일 전용 힌트·`HOW WAS IT?`·`PLAY NEXT`) |
| `after-03.png` | `390×844` (`780×1688` · `348,375 B`) | `358×44` (1행) | `342×373.3` (`0px`) | 모바일 390 좌측 벽 반사 뱅크샷 조준 프리뷰 (풀길이 점선 궤적·황동 반사 다이아몬드·헥스 착지 고스트 스냅) |
| `after-04.png` | `390×844` (`780×1688` · `334,347 B`) | `358×44` (1행) | `342×373.3` (`0px`) | 모바일 390 뱅크샷 발사 직후 비행 중 궤적 및 이슬방울 트레일 잔상 |
| `after-05.png` | `390×844` (`780×1688` · `341,864 B`) | `358×44` (1행) | `342×373.3` (`0px`) | 모바일 390 중반 득점(`Score 60`, `Best 60`) + 스왑 전환 + 우측 벽 반사 뱅크샷 조준·착지 고스트 스냅 |
| `after-06.png` | `390×844` (`780×1688` · `395,677 B`) | `358×44` (1행) | `342×373.3` (`0px`) | 모바일 390 위험선 근접 경고(`DANGER` 빨간 배지 점등, `dangerBadgeVisible: true`) + 음소거 SVG 활성(`muted: true`) |
| `after-07.png` | `360×740` (`720×1480` · `298,136 B`) | `328×44` (1행) | `312×340.6` (**`0px`**) | 좁은 모바일 `360×740` 초기 진입 (1행 `44px` HUD·온실 보드·모바일 힌트 전원 폴드 안) |
| `after-08.png` | `390×844` (`780×1688` · `192,927 B`) | `358×44` (1행) | `342×373.3` (`seatExp=0px`) | 모바일 390 Game Over 모달 (`Score 60`, `tone="cozy"`, 4종 통계·`Try again`/`View board` `44px`, 내부 스크롤 `1px`) |
| `after-09.png` | `390×844` (`780×1688` · `345,975 B`) | `358×44` (1행) | `342×373.3` (`0px`) | 모바일 390 `Try again` 재시작 직후 (`Score 0`, `Best 60` HUD 유지) |
| `after-10.png` | `1440×900` (`1440×900` · `214,183 B`) | `736×44` (1행) | `378×412.6` (`0px`) | 데스크톱 초기 진입 (1행 `44px` HUD + 2컬럼 온실 보드·우측 데스크 패널, 터치 문구 0) |
| `after-11.png` | `1440×900` (`1440×900` · `241,763 B`) | `736×44` (1행) | `378×412.6` (`0px`) | 데스크톱 중반(`Score 50`) 좌측 벽 반사 조준·고스트 스냅 + `New Game` 키보드 `:focus-visible` 링 |
| `after-12.png` | `1440×900` (`1440×900` · `171,021 B`) | `736×44` (1행) | `378×412.6` (`ovlOverflow=0px`) | 데스크톱 Game Over 모달 (`Score 50`, `tone="cozy"`, 4종 통계·`Try again`/`View board` `44px`) |

---

## 2. 역순 이중 블라인드 X/Y 3인 확정 집계 (D-1210-07 정본 · 역대 25전 25승 만장일치)

작성·구현 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`bs-xy-1-1222`, `bs-xy-2-1222`, `bs-xy-3-1222`)에게 중립 파일명(`01.png`~`12.png`)·PNG 메타데이터 클린(`IHDR`/`IDAT`/`IEND` 전용, ancillary 청크 0)·`mtime` 통일(`2026-12-22T00:00:00Z`)·SHA-256 **72/72** 검증(`r1`: `X=Before, Y=After` / `r2`: `X=After, Y=Before` 역순 / `r3`: `X=Before, Y=After`, `X!=Y` **36/36**)을 통과한 역순 번들만 전달해 단독 비교 채점했다.

| 리뷰어 | 번들(순서) | 승자 | After (/10) · 판정 | Before (/10) · 판정 | 페어 Δ (/10) | After 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | Before 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | 8축 Δ |
|---|---|---|---:|---:|---:|---|---|---:|
| `bs-xy-1-1222` | `r1` (`X=Before, Y=After`) | **Y (After)** | **7.1** · 조건부 출시 | 3.2 · 출시 불가 | **+3.9** | `2 · 2 · 2 · 3 · 2 · 2 · 2 · 2` = **17** | `1 · 1 · 1 · 0 · 0 · 1 · 1 · 1` = **6** | **+11** |
| `bs-xy-2-1222` | `r2` (`X=After, Y=Before` · **역순**) | **X (After)** | **6.8** · 조건부 출시 | 3.2 · 출시 불가 | **+3.6** | `2 · 3 · 2 · 2 · 1 · 2 · 2 · 2` = **16** | `1 · 1 · 0 · 1 · 0 · 1 · 1 · 1` = **6** | **+10** |
| `bs-xy-3-1222` | `r3` (`X=Before, Y=After`) | **Y (After)** | **6.9** · 조건부 출시 | 3.8 · 출시 불가 | **+3.1** | `2 · 2 · 2 · 2 · 2 · 2 · 2 · 2` = **16** | `1 · 1 · 1 · 1 · 0 · 0 · 1 · 1` = **6** | **+10** |
| **확정 집계** | **역순(`r2`) 포함 3/3 만장일치 (역대 25전 25승)** | **3/3 After 승** | **평균 6.93** · **중앙값 6.90** *(편차 `0.3 ≤ 2.0`, 3/3 조건부 출시)* | **평균 3.40** · **중앙값 3.20** *(편차 `0.6 ≤ 2.0`, 3/3 출시 불가)* | **+3.53** *(평균 차 `6.93-3.40=+3.53`, 사전 기준선 `3.57` 대비 **+3.36**)* | **8축 항목별 중앙값 `[2,2,2,2,2,2,2,2]` = `16 / 24`** *(개인 합계 `17 / 16 / 16` · 합계 중앙값 동일 `16 / 24`)* | **8축 항목별 중앙값 `[1,1,1,1,0,1,1,1]` = `7 / 24`** *(개인 합계 `6 / 6 / 6` · 합계 중앙값 `6 / 24` 병기)* | **+9** *(기준선 `7→16`, 페어 개인 +10~+11)* |

- **D-1210-07 판정**: **역대 25전 25승 만장일치 After 승 (3/3)** — After 평균 **`6.93 / 10.0`**(중앙값 `6.90`, 편차 `0.3 ≤ 2.0`)이 페어 Before 평균(**`3.40 / 10.0`**, 페어 평균 Δ **`+3.53`**, 평균 차 `+3.53`)과 사전 기준선 단독 점수(**`3.57 / 10.0`**, Δ **`+3.36`**)를 모두 크게 상회했고 페어 개선폭 목표(`Δ ≥ +3.5`)도 달성했다. 다만 사전 목표치(**`≥ 7.2 / 10` · 장부 `18 / 24`**) 대비 평균 `-0.27` · 장부 **`16 / 24` (`-2`점 미달, 3/3 `조건부 출시`)**임을 숨기지 않고 정직하게 기록하며, 3인 공통으로 도출된 S-폴리시 6건을 별도 후속 S-폴리시 PR로 병렬 착수한다.

---

## 3. 사전 가설 (`Ha · Hb · Hc`) 실측 Δ 비교 및 장부 갱신 (`7 / 24 → 16 / 24`, `+9`)

> **총괄 및 산술 정합**: 장부 8축은 블라인드 3인 항목별 중앙값 **`[2, 2, 2, 2, 2, 2, 2, 2]` = 합계 `16 / 24`**(개인 합계 `17 / 16 / 16`, 합계 중앙값 `16 / 24` 일치)로 확정하며, 사전 장부(PR #969, `4a92421f`) **`7 / 24`**(`[1, 1, 0, 1, 1, 1, 1, 1]`) 대비 실측 **Δ `+9`**다. 사전 가설 총 Δ **`+11`**(`7 → 18 / 24` 목표) 대비 **6/8축(`첫 10초`·`손맛`·`읽기 쉬움`·`난이도 곡선`·`다시 하고 싶음`·`모바일 390`)은 가설을 완전 달성**했고, **`조작감`(`+2` 목표 대비 `+1`, `-1` 미달)·`세계관`(`+2` 목표 대비 `+1`, `-1` 미달) 2축에서 총 `-2`점 미달**했다. 페어 비교 기준으로는 전 8축에서 3인 전원(3/3)이 After를 상향 채점해 페어 반증 축은 `0`건이다.

| 가설 | 대상 축 (사전 가설) | 기준 장부 (PR #969) | 사후 장부 (PR #970) | 장부 실측 Δ | 블라인드 페어 3인 (Before → After) | 판정 및 근거 |
|---|---|---:|---:|---:|---|---|
| **Ha** | 첫 10초 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 위험선 슈터 상단 `70px` 분리, 1행 `44px` HUD, 5색 CVD 심볼·황동 벽 레일·2컬럼 데스크 패널로 규칙 즉각 인지 *(잔여: `GOAL · ↔`·`board.` 고아 줄바꿈 정리 여지)* |
| **Ha** | 읽기 쉬움 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `0→3`, `1→2`, `1→2` (3/3 상향, 중앙값 `2`) | **달성 (+1)** — 5색 고유 심볼 21×21 방사형 `2,205`샘플(`4.57:1+`)·Canvas 27종·DOM 5상태 WCAG+Machado CVD `0실패`, 위험선 경고 `DANGER` 배지 *(잔여: `(CVD-SAFE)` 개발자 용어 제거·모바일 실시간 `COMBO`/`CEILING DROP` 표시·데스크톱 중복 HUD 단일화)* |
| **Ha** | 모바일 390 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — `360`/`390` 1행 `44px` 고정 HUD(5자리 Best `0px` 점프)·`foldClipPx=0px`·`seatExpansionPx=0px`·`ux-audit` 전 5상태 `0/0/0/0`·모바일 전용 힌트 *(잔여: `360px` 모달 내부 스크롤 `33px` 해소)* |
| **Ha** | 세계관 (`+2`, `1→3`) | 1 | **2** | **+1 (목표 대비 `-1`)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **부분 달성 (+1, 가설 `+2` 대비 `-1` 미달)** — `GARDEN_PAPER_BOARD` 크림 종이 판·삼나무/황동 온실 프레임·플랫 SVG·`tone="cozy"`로 다크 네온 단절은 해소했으나, 직교 배경 격자·버블 입체 스페큘러 셰이딩·`Sage` 잎 실루엣 정교화·패배 콘페티 부조화 지적으로 `2`에 머무름 |
| **Hb** | 조작감 (`+2`, `1→3`) | 1 | **2** | **+1 (목표 대비 `-1`)** | `1→2`, `1→3`, `1→2` (3/3 상향, 중앙값 `2`) | **부분 달성 (+1, 가설 `+2` 대비 `-1` 미달)** — `PlayZone` 0인셋 드래그-조준-릴리스+아래 당겨 취소, 풀길이 벽 반사 뱅크샷+착지 고스트, Swap, `400ms` 쉴드(`1.8ms` 차단/`439.3ms` 통과), `blur`/`visibilitychange` 정지, UX #8 확인, `keydown` 7/7 가드 완비 *(잔여: 조준선-고스트 중심 정렬 정밀화·비활성 점선 테두리·`New Game` 클릭 blur 정리 시 3점 도달 가능)* |
| **Hb** | 손맛 (`+2`, `0→2`) | 0 | **2** | **+2 (달성)** | `1→2`, `0→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+2)** — 기준선 3/3 만장일치 `0/3`을 만장일치 `2/3`으로 전환: `0-spin rAF`(`0/0/0/0/0`)·팝 링/낙하 물리/보드 위 점수 팝업·`reduced-motion` `0`-잔상·`AudioContext` `0`누수 *(잔여: 발사 반동·팝/낙하 파티클·위험선 비네트 펄스 주스 강화)* |
| **Hc** | 난이도 곡선 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `0→2`, `0→1`, `0→2` (3/3 상향, 중앙값 `2`) | **달성 (+1)** — 11행 깊이 확장(열린 공간 6행)·6미스 천장 하강 패리티 보존 게이지·연쇄 콤보 배율(`×1~×4`)·고립 낙하 2배 보너스·버블 스왑 도입 |
| **Hc** | 다시 하고 싶음 (`+1`, `1→2`) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `0→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 4종 런 통계(`Score`/`Popped`/`Dropped`/`Combo`)·`View board` 복기·중도 신기록 `beatDuringRunRef` 보존(`New best!`)·`best:bubble-shooter`/`stats:bubble-shooter` 리로드 영속화·자연 3판 오류 `0/0` |
| **합계** | **8축 총합** | **7 / 24** | **16 / 24** | **+9** *(가설 +11, `-2` 미달)* | **항목별 중앙값 `16/24` (개인 `17·16·16`, 합계 중앙값 `16/24`) vs 페어 Before 항목별 중앙값 `7/24` (개인 `6·6·6`, 합계 중앙값 `6/24`)** | **6/8축 가설 달성 · 2축(`조작감 -1`·`세계관 -1`) 목표 대비 `-2` 정직 기재 (`7 → 16/24`)** |

---

## 4. 3인 공통 S-폴리시 도출 6건 (별도 S-폴리시 PR로 병렬 착수)

3인 전원 `조건부 출시`(평균 `6.93/10`, `16/24`, `[2,2,2,2,2,2,2,2]`) 및 1단계 실측에서 도출된 아래 **6건**을 후속 S-폴리시 PR 대상으로 명시한다(본 PR은 문서 전용, 코드 수정 0):

1. **패배+신기록 시 `"Game Over"` 주제목 + `"New Best!"` 배지 분리 & 패배 콘페티 제거 + 종료 후 사이드바 천장하강 플레이 문구 종료 상태 전환** (`src/components/games/GameBubbleShooter.tsx:1204-1211, 1450-1458, 1647-1659`, `after-08.png`·`after-12.png`): 현재 패배 중 신기록 달성 시 `variant={phase === 'won' || isBest ? 'win' : 'lose'}`로 패배 화면에 승리 콘페티가 터지고 제목이 `"New best!"`로 치환되며 우측 사이드바에 `"Next non-matching shot lowers..."` 플레이 중 문구가 잔류하므로, 주제목(`Game Over`)/배지(`New Best!`) 분리·패배 콘페티 차단·종료 후 사이드바 상태 전환을 적용.
2. **비활성 `Pause`/`Swap` 점선 테두리 → 실선 저투명 비활성 스타일 + `New Game` 클릭 blur(`:focus-visible` 한정) + `GOAL · ↔` `display: none` + `board.` 고아 줄바꿈 제거** (`src/components/games/GameBubbleShooter.tsx:129-136, 165-172, 179-186, 370-376, 1226-1227, 1277-1286`, `after-01.png`·`after-05.png`·`after-11.png`): 비활성 버튼의 `border-style: dashed`를 실선 저투명 스타일로 정돈하고, 클릭 시 포커스 링 잔류 방지(`:focus-visible` 한정) 및 `GOAL` 배너 끝 깨진 조작 기호(`· ↔`)·`board.` 단독 행 고아 줄바꿈을 정리.
3. **모바일 실시간 `COMBO`·`CEILING DROP` 카운터 표시 + 데스크톱 캔버스-사이드바 중복 HUD 단일화 및 `(CVD-SAFE)` 개발자 용어 제거** (`src/lib/games/bubbleshooter/garden.ts:1336-1403`, `src/components/games/GameBubbleShooter.tsx:1332-1356, 1591-1715`, `after-01.png`·`after-05.png`·`after-10.png`): 모바일에서 현재 콤보·천장 하강 잔여 수를 직관적으로 노출하고, 데스크톱 캔버스 내부 `CEILING DROP`/`NEXT Swap`과 우측 사이드바 중복 위젯을 단일화하며 `Dewdrop Symbols (CVD-SAFE)`의 개발자 표기를 자연스러운 정원 카피로 교체.
4. **조준선-착지 고스트 중심 정렬 정밀화 + 발사 반동·팝/낙하 파티클·보드 위 플로팅 점수/콤보 주스 강화 + 위험선 비네트 펄스** (`src/lib/games/bubbleshooter/garden.ts:1145-1269, 1271-1334, 1405-1430`, `after-03.png`·`after-04.png`·`after-05.png`·`after-06.png`): 점선 조준 궤적 끝점과 착지 고스트 링 중심 정렬을 정밀화하고, 발사 순간 반동·팝/낙하 입자·보드 위 점수/콤보 연출과 위험선 근접 시 부드러운 상단/하단 비네트 펄스를 보강.
5. **버블 입체 유리/이슬방울 스페큘러 셰이딩 + `Sage` 잎 심볼 실루엣 정교화 + 직교 사각 격자 제거** (`src/lib/games/bubbleshooter/garden.ts:211, 954-967, 987-1035, 1072-1086`, `after-01.png`·`after-03.png`·`after-10.png`): `glassMullion` 직교 사각 격자를 제거해 헥스 그리드와 시각 충돌을 없애고, 유리 이슬방울 광택/림 입체감과 `Sage` 잎 심볼(현재 좁은 잎맥 실루엣)을 정교화(21×21 방사형 CVD `≥4.5:1` 유지).
6. **`loadingBox.ts` `1440×900` 콜드 CLS `0.006468 → ≤ 0.0005` 및 `360px` 모달 내부 스크롤 `33px → 0px` 해소** (`src/lib/games/loadingBox.ts:47`, `src/components/games/GameBubbleShooter.tsx:211-231, 1450-1542`, `after-08.png`·`after-10.png`): `loadingBox.ts:47` 데스크톱 예약 높이를 2컬럼 실높이에 정합해 콜드 CLS를 `≤0.0005`로 낮추고, `360px` 모달 내부 패딩·통계 카드 밀도를 압축해 `[data-overlay-panel]` 내부 스크롤(`33px`, `390px` `1px`)을 `0px`으로 해소.

---

## 5. 주요 코드 줄 번호 교차 검증 (`git show dc26544f:<path> | nl -ba`)

- `src/lib/games/bubbleshooter/garden.ts`: `:20` (`OVERLAY_SHIELD_MS = 400`), `:23` (`POINTER_COMPAT_CLICK_MS = 500`), `:26-27` (`GARDEN_FIELD_W = 480`, `GARDEN_FIELD_H = 524`), `:44-47` (`GARDEN_MAX_ROWS = 11`, `GARDEN_DEATH_ROW = 10`, `DANGER_WARN_ROW = 8`), `:53-54` (`DANGER_LINE_Y = 406`, `GARDEN_SHOOTER = { x: 240, y: 476 }`, `70px` 분리), `:58` (`AIM_CANCEL_Y = 494`), `:62` (`MISSES_PER_DROP = 6`), `:89` (`DEWDROP_PALETTE` 5색 CVD 심볼), `:161, :211` (`BUBBLE_COLORS`, `glassMullion`), `:553` (`aimAngleFromPoint`), `:606` (`traceGardenShot`), `:655` (`createGardenBubbleGame`), `:736` (`swapGardenBubbles`), `:747` (`pushCeilingRow`), `:791` (`shootGardenBubble`), `:882` (`statusHintCopy`), `:918, :954-967` (`drawDewdropSymbol`, `leaf`), `:987, :1003, :1032` (`drawDewdropBubble`, `createRadialGradient`), `:1073` (`glassMullion` 렌더링), `:1145` (`drawDangerLine`), `:1178, :1265` (`drawAimAndGhost`), `:1271` (`drawShooterTurret`), `:1336` (`drawMissGauge`), `:1405` (`drawScorePopups`), `:1433` (`drawGardenBubbleBoard`).
- `src/components/games/GameBubbleShooter.tsx`: `:129, :165, :179` (`:disabled` 점선 테두리), `:211-231` (`[data-overlay-panel]`), `:370, :374` (`preventPointerFocus`, `blurAfterPointerClick`), `:399` (`GameBubbleShooter`), `:437, :683-684, :833` (`beatDuringRunRef` 중도 신기록 보존), `:466` (`armOverlayShield` `400ms`), `:636, :689, :695` (`land` & `recordResult`), `:704` (`hasActiveAnimation` 0-스핀 rAF), `:843` (`requestNewGame` UX #8 확인), `:885` (`pauseGame`), `:909` (`doSwap`), `:924` (`doShoot`), `:952` (`localStorage.getItem(storageKey)`), `:1019` (`onZonePointerDown` 드래그-조준-릴리스), `:1093` (`onKeyDown` 7/7 가드), `:1167` (`isOverlayClickBlocked`), `:1204-1211` (`endTitle`), `:1224, :1277` (`game-shell-header` 1행 44px 고정 HUD, `bubble-new-btn`), `:1332` (`bubble-swap-btn`), `:1363` (`gate-paused`), `:1409` (`bubble-confirm-dialog`), `:1450-1458` (`GameOverlay tone="cozy" compact keepSeat quietNext`, `variant`), `:1591, :1647-1659, :1705` (`bubble-side-panel`, `Ceiling Drop Gauge`, `Dewdrop Symbols (CVD-Safe)`).
- `src/lib/games/gardenRollout.ts`: `:147` (`ROLLOUT_WAVES.f(R7f)`), `:253` (`GARDEN_PAPER_BOARD` 편입), `:260` (`GARDEN_CANVAS`).
- `src/lib/games/loadingBox.ts`: `:47` (`'bubble-shooter': { m: { a: 108, b: 1 }, d: 508 }`).
