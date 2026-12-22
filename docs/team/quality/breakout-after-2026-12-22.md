# Brick Breaker (`breakout`) PR #934 사후 이중 블라인드 X/Y 채점 및 장부 실측 Δ 확정

> 단계: 사후 검증 문서 전용 PR (게임 코드·엔진·`RULES.md`·`package.json` 변경 **0**) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 리마스터 구현 PR: **PR #934** (`56e9bafd89d29375eef6b7f0ff741a643d801832`, `56e9baf`)
> After 실측·캡처 기준 SHA: **`56e9bafd89d29375eef6b7f0ff741a643d801832`** (`56e9baf`, PR #934 머지 커밋)
> Before 비교 기준 SHA: **`338506ebb796db7916568d34ad3418f89f19d621`** (`338506e`, PR #933, [기준 채점 보고서](breakout-baseline-2026-12-22.md))
> 캡처 경로: `docs/team/quality/captures/breakout/breakout-56e9baf-after-{360x740,360x780,390,1440}-*.png` (12장) · 계측 로그 `docs/team/quality/captures/breakout/breakout-56e9baf-after-log.json` (전부 프로덕션 `out/`, `/breakout?ref=qa`, `/api/**`·`/s/**` 차단)

---

## 1. Before (`338506e`) vs After (`56e9baf`, PR #934) 실측 비교

프로덕션 정적 빌드(`pnpm build` → `out/`, 325/325 정적 페이지)를 로컬 정적 서버로 띄우고 Before(`338506e`)와 동일한 1:1 조건(`360×740`·`360×780`·`390×844` 터치 `dpr=2`, `1440×900` 데스크톱 `dpr=1`, 정상 모션 + `390×844` `prefers-reduced-motion: reduce`, 고정 시드 `mulberry32(20261222)`, `scrollY = 0`, `/breakout?ref=qa`, `/api/**`·`/s/**` 차단)에서 실측·캡처했다. 결정적 12장면의 해상도(`720×1480`·`720×1560`·`780×1688`·`1440×900`)·상태 흐름(`first`·`launch`·`midrally`·`lifeloss+mute`·`ux8-reset`·`gameover`·`victory`)은 Before 12장과 1:1로 대응한다.

### 1-1. 레이아웃·터치·조작·대비·접근성·`reduced-motion` 실측 비교

| 항목 | Before (`338506e`) | After (`56e9baf`, PR #934) | 변화·판정 |
|---|---|---|---|
| **정원 종이 판 · 색각 이중 단서 벽돌 · 플랫 SVG · 데스크톱 2컬럼** | `GARDEN_PAPER_BOARD` 미편입 다크 퍼플·네온 핑크 슬랩(`14.06:1`), 무테두리 벽면(`1.00:1`), 색상만 다른 평면 벽돌, OS 3D `🔊`/`🔇`, `1440px` 좌우 48% 암흑 공백, `GameOverlay tone="neon"` | **`GARDEN_PAPER_BOARD` 크림 종이 정원 판(`portalWorldContrast: 1:1`, `#fffaf0`) + `breakout/garden.ts` 토큰, 6행 보태니컬 팔레트+고유 기하 문양(diamond·dots·chevron·clover·wave·stitch)+2-HP 리벳/균열 이중 부호화, 3면 선명한 벽면 경계(`#e2b870`), 플랫 인라인 SVG(하트·음소거·일시정지·레일 그립), `1440×900` 2컬럼(`448×448` 아레나+우측 `Stage/Combo/Power-Ups/Controls` 카드), `GameOverlay tone="cozy" compact keepSeat quietNext`** | **세계관·비색각 단서·데스크톱 균형 전면 해소** |
| **4뷰포트 레이아웃 · 1행 `44px` HUD (`0`~`99,999`) · 폴드 클리핑 · 모달 팽창** | `360`/`390` 상시 2행 `76px` HUD, `1440` 3자리 점수 mid-game `44→76px` 붕괴(`CLS 0.01~0.02`), 모달 `boardStretchPx` `+72px`(`390`)/`+102px`(`360`), 모달 `<44px` 3건(`36`/`38`/`16px`) | **4뷰포트(`360×740`·`360×780`·`390×844`·`1440×900`) 전 상태(`first`/`play`/`pause`/`gameover`/`victory`) 및 `0`·`500`·`9,999`·`99,999` 점수 스트레스에서 1행 `44px` 고정 HUD(`hudRows: 1`, `headerRect.h: 44`, `clsDelta: 0`, 칩 넘침 `0건`: `360px` `41.4/56px`, `390px` `41.4/62px`, `1440px` `48.3/96px`), 전항 `overflowX: 0`, 폴드 클리핑 `0px`, `boardStretchPx: 0px`, 보드 내 `<44px` 타깃 `0건`** *(단 `360×740`·`360×780` Victory 시 하단 힌트 2줄화로 `gardenStretchPx: +16.5px`·클리핑 `0px`, `loadingBox` 초기 로드 델타 — 1-2·4절 정직 기록)* | **전 뷰포트 1행 HUD·원스크린·`boardStretchPx 0px` 해소** |
| **`ux-audit` (`390×844` 터치) · 기기별 카피 분기** | 초기 `small: []`이나 종료 모달 3건 `<44px`(`36`/`38`/`16px`), 모바일 `"mouse / ← →. Space, click"` 오표기 잔존 | **공식 `scripts/ux-audit.mjs` `/breakout` 및 5상태(`first`·`paused`·`newConfirm`·`gameover`·`victory`) 전원 `small: []` (`smallTotal: 0`), `overflowX: 0`, `noFeedback: []`, `zoomInputs: []`, `noSelectCallout: 0`, `touchNone: ["div 350x315", "div#breakout-thumb-rail 350x40"]`; 모바일 가시 힌트 `"Drag the rail below to steer · Tap the board to launch."` (`click`/`space`/`mouse`/`←→` `0건`, `mobileCopyClean: true`)** | **전 상태 터치 타깃·모바일 카피 분기 완전 PASS** |
| **멀티 스테이지 · 2-HP 벽돌 · 콤보 · 파워업 · `isBest` 수정** | 단일 스테이지·48 단발 벽돌·고정 속도 `5.2`·고정 만점 `1,680`점(난이도 곡선 `0/3`), `isBest` 버그(신기록 패배 시 `Game over` 오표기), `1680` vs `1,680` 불일치 | **5종 정원 테마 스테이지(`Sunlit Terrace`~`Terracotta Fortress`)+Stage 5 클리어 후 `Endless Wave 6+` · 2-HP 강화/균열 벽돌 · `×1→×2→×3→×4` 연속 콤보 · 3종 파워업(`W` Wide/`S` Slow/`M` Multi)으로 `1,680` 천장 해체(Stage 5 승리 `21,905`점 실측) · `isBest` 수정(신기록 패배 `245 > 0` → `New best!`, 미달 `245 < 5,000` → `Game over` · `isBestBugFixed: true`) · 전 구간 `toLocaleString()` 쉼표 통일** | **난이도 곡선·리더보드 상한·`isBest` 전면 해소** |
| **모바일 엄지 레일 · Pause/`visibilitychange` · 키보드/`A-D`/가드 · `400ms` 쉴드 · `rAF` 0공회전 · `reduced-motion` · `AudioContext`** | 패들 하단 `17.9px` 엄지 가림, 일시정지/`visibilitychange`/`blur` 해제/`A-D`/가드 전무, 포커스 `Try again` `Space` 가로채기, UX #8 1탭 초기화, `idle`/`over` rAF `48~49회/400ms` 공회전, `reduced-motion` `.anim-float` `45`개 영구 고착 | **전용 하단 엄지 레일(`40px`, `touch-action: none`, `dedicatedTouchTrackBelowPaddle: true`, `afterDrag85Pct: 85`, `tracksOutsideRail: true`), `Pause` 버튼+`P`/`Escape` 일시정지·`visibilitychange` 자동 정지(`pauseOverlayVisible: true`, `ballStoppedWhileHidden: true`)·`blur` 자동 정지+키 해제(`stuckKeyAfterWindowBlur: false`), `A`/`D`+화살표+수정자/`isComposing`/`repeat` 가드(`guardedDidNotMove: true`), 포커스 `Try again` `Space` 통과(`spaceSwallowed: false`), UX #8 2탭 확인 모달(`ux8Passed: true`), `400ms` 오버레이 `pointer-events-none` 쉴드(`44ms` `overlay-next-game` 차단 `navigatedAt44ms: false` vs `450ms` 통과 `navigatedAt450ms: true`), `idle`/`paused`/`over` rAF `0` 공회전(`0`/`0`/`0회/400ms`), `reduced-motion` `boardAnimName: "none"`·파티클 `0`·트레일 `0`·콘페티 `0px`·`.anim-float` 고착 `0`, SPA 언마운트 `AudioContext` `1/1 close`·잔존 rAF `0`** | **조작·가드·생명주기·접근성 전항 PASS** |
| **WCAG 2.1 전 상태 DOM & 캔버스 대비 (`390×844`·`1440×900` 실측)** | 플레이 비텍스트 `8건` 실패 + 모달 텍스트 `1건`(`Submit` `3.21:1`)+비텍스트 `12건` 실패, 판 vs 종이 `14.06:1` | **텍스트 `96/96` `0실패`(최저 `4.77:1`, `gameover-390:overlay-leaderboard-link`), 비텍스트 `68/68` `0실패`(최저 `4.47:1`, `first-390:rail-thumb-bg-vs-track`), 포털 종이 대비 `1.00:1`** *(공용 셸 `OverlayScoreSubmit` 비활성 `Submit` `disabled:opacity-50`은 활성 `8.69:1` 통과·WCAG SC 1.4.3 비활성 예외 — 1-2절 기록)* | **WCAG 텍스트 1건·비텍스트 8~12건 실패 → 0실패 완전 해소** |

### 1-2. 자연 플레이 3판 및 1단계 정직 실측 관찰 사항 (`56e9baf`, 프로덕션 `out/`, `/breakout?ref=qa`, `/api/**`·`/s/**` 차단)

| 판 ID | 뷰포트·입력 | 첫 준비(ms) | 실측 시나리오 | `best:breakout` / `stats:breakout` | `/api/hit` 이벤트 | 비-API 콘솔/페이지 오류 | 특수 검증 |
|---|---|---:|---|---|---|---|---|
| `nat-390-g1-touch-play-gameover-reload` | `390×844` 터치 | 862 | 초기 `Score 0 · Best 0 · Stage 1 · Lives 3` → 터치 발사·득점(`100`) 후 3구 낙하 게임오버 → 새로고침 복원 | `"100"` (리로드 후 `"100"` 복원) / `{"plays":1,"wins":0}` | `pageview, view, next_seen, lose, next_show, dwell×2, pageview, view, next_seen` | 0 / 0 *(차단 16건)* | `isBest` 수정 실측 확정(`Score 100` 경신 → 모달 제목 **`New best!`**), `boardStretchDeltaPx: 0` (`412→412`), 새 `localStorage` 키 `0개` (`allKeys` 기존 7키 유지) |
| `nat-390-g2-touch-ux8-mute-mobilecopy-reload` | `390×844` 터치 | 847 | 모바일 카피 감사(`mobileCopyClean: true`) → 발사·득점(`10`) → 헤더 `New` 1탭(UX #8 확인 모달, `10` 보존) → `New run`(`0` 초기화) → Mute 토글 → 리로드 복원 | `"10"` (리로드 후 `"10"` 복원) | `pageview, view, next_seen, dwell×2, pageview, view, next_seen` | 0 / 0 *(차단 14건)* | 모바일 하단 힌트 `"Drag the rail below to steer · Tap the board to launch."` (`click`/`space`/`mouse`/`←→` `0건`), UX #8 2탭 확인 PASS(`ux8Passed: true`), `minigames:muted` `"1"→"0"` 정상 |
| `nat-1440-g3-desktop-keyboard-gameover-reload` | `1440×900` 키보드+마우스 | 601 | `Space` 발사 → `A` 키 이동·득점(`530`) → 3구 낙하 게임오버 → 새로고침 복원 | `"530"` (리로드 후 `"530"` 복원) / `{"plays":1,"wins":0}` | `pageview, view, next_seen, lose, next_show, dwell×2, pageview, view` | 0 / 0 *(차단 15건)* | `Space` 발사·`A` 키 조작·`New best!` 표기·`best:breakout`/`stats:breakout` 저장 및 리로드 복원 정상 |

- **1단계 정직 실측 관찰 사항 (`uxObservations`, `breakout-56e9baf-after-log.json` 100% 일치 — 별도 Breakout S-폴리시 PR로 후속 수정 진행 중)**:
  1. **`loadingBox` 초기 로드 CLS·높이차 실측 (`loadingBoxClsAudit`)**: `src/lib/games/loadingBox.ts`의 기존 `breakout` 식(`{ m: { a: 310, b: 0.51 }, d: 508 }`) 및 `<640px` `BREAKOUT_STYLE` 축소 규칙으로 인해, `1440×900`에서 `normalColdLoadCls = 0.0007`·`chunkDelayed150msCls = 0.0008`(SSR `loadingBoxH: 508px` vs 하이드레이션 `breakoutRootH: 524.4px`, `delta: +16.4px`, `gardenBoardHDelta: +16.4px`, `gardenBoardTopDelta: 0px`)가 실측됐다. 모바일 `360×740`·`360×780`·`390×844`는 로컬호스트 `normalColdLoadCls = 0`·`chunkDelayed150msCls = 0`이었으나, SSR HTML과 하이드레이션 후 사이에 `loadingBoxHeightDeltaPx` `-14.8px`(`360`)·`-8.1px`(`390`), `gardenBoardHDelta` `-32.8px`(`360`)·`-26.1px`(`390`), `gardenBoardTopDelta` `-68.7px`(전 모바일 공통)의 정적 높이·상단 위치 차이가 존재한다.
  2. **`360×740`·`360×780` Victory 하단 힌트 2줄 줄바꿈 (`gardenStretchPx: +16.5px`)**: `360px` 폭 승리 상태에서 보드 프레임 팽창은 `0px`(`boardStretchPx: 0px`)이고 폴드 클리핑도 `0px`을 유지하지만, 하단 힌트 문구(`"Garden tour cleared — enter Endless Wave or start again above."`)가 1줄→2줄로 줄바꿈되며 `gardenBoard` 전체 높이가 `+16.5px` 증가한다.
  3. **공용 셸 `OverlayScoreSubmit` 비활성 `Submit` 버튼**: 종료 모달 내 비활성 `Submit` 버튼은 공용 셸(`OverlayScoreSubmit.tsx`, 무침범)의 `disabled:opacity-50`을 그대로 유지한다(활성 상태 `#5b3a1e` on `#fbeccc` = `8.69:1` PASS; WCAG 2.1 SC 1.4.3 비활성 컴포넌트 예외).
  4. *(참고: 결정적 `-det` 모바일 캡처 `02`/`04~09`의 `clsTotal` `0.0035~0.3353`은 합성 `PointerEvent` 리플레이 중 `railThumbRef.style.left` 갱신이 `hadRecentInput` 면제를 받지 못해 누적된 값이며, 초기 로드 `01`/`03`은 `CLS 0`, 레일이 숨겨진 `1440` `10~12`는 전 상태 `CLS 0.0008`, `0~99,999` 점수 스트레스 `clsDelta`는 전 뷰포트 `0`이다.)*

### 1-3. 결정적 장면 캡처 12장 (Before `338506e` 12장면과 1:1 대응)

| 번호 (`01`~`12`) | 파일 접미사 (`breakout-56e9baf-after-*.png`) | 뷰포트 (PNG 픽셀) | 바이트 (청크) | 헤더 · 보드 · 캔버스 · 클리핑 · CLS | 장면 요약 (`scrollY=0`, `overflowX=0`, `hudRows=1`, 콘솔/페이지 오류 `0/0`) |
|---:|---|---|---:|---|---|
| `01` | `360x740-1first` | `360×740` (`720×1480`) | `195,913` (`IHDR/IDAT/IEND`) | 헤더 `344×44` · 보드 `344×390` · 캔버스 `328×328` · 클리핑 `0px` · `CLS 0` | 초소형 모바일 첫 화면 (`Score 0 · Best 0 · Stage 1 · Lives 3`, 1행 `44px` HUD·정원 종이 판·6행 문양/2-HP 벽돌·조준선·엄지 레일) |
| `02` | `360x780-2play-det` | `360×780` (`720×1560`) | `209,828` (`IHDR/IDAT/IEND`) | 헤더 `344×44` · 보드 `344×390` · 캔버스 `328×328` · 클리핑 `0px` · `CLS 0.0187` | 소형 모바일 중반 랠리 (`Score 620 · Best 620 · Stage 1 · Lives 3`, `W 1s`/`M ×3`/`×3 COMBO`·인-캔버스 팝업·와이드 패들) |
| `03` | `390-1first` | `390×844` (`780×1688`) | `228,312` (`IHDR/IDAT/IEND`) | 헤더 `374×44` · 보드 `366×412` · 캔버스 `350×350` · 클리핑 `0px` · `CLS 0` | 모바일 390 첫 화면 (`Score 0 · Best 0 · Stage 1 · Lives 3`, `Stage 1 · Sunlit Terrace / Tap to launch`·모바일 전용 1줄 안내) |
| `04` | `390-2launch-det` | `390×844` (`780×1688`) | `220,438` (`IHDR/IDAT/IEND`) | 헤더 `374×44` · 보드 `366×412` · 캔버스 `350×350` · 클리핑 `0px` · `CLS 0.0035` | 모바일 390 발사 직후 (`Score 40 · Best 40 · Stage 1 · Lives 3`, 타격점 `+20` 인-캔버스 팝업·트레일·일시정지 활성) |
| `05` | `390-3midrally-det` | `390×844` (`780×1688`) | `229,123` (`IHDR/IDAT/IEND`) | 헤더 `374×44` · 보드 `366×412` · 캔버스 `350×350` · 클리핑 `0px` · `CLS 0.0157` | 모바일 390 중반 랠리 (`Score 620 · Best 620 · Stage 1 · Lives 3`, `W 1s`/`M ×3`/`×3 COMBO`·`M SPLIT SEED` 팝업) |
| `06` | `390-4lifeloss-det` | `390×844` (`780×1688`) | `223,450` (`IHDR/IDAT/IEND`) | 헤더 `374×44` · 보드 `366×412` · 캔버스 `350×350` · 클리핑 `0px` · `CLS 0.0107` | 모바일 390 생명 감소 + 음소거 (`Score 60 · Best 60 · Stage 1 · Lives 2`, 재발사 조준선·`Tap to launch`·플랫 SVG 음소거 활성) |
| `07` | `390-5ux8-reset-det` | `390×844` (`780×1688`) | `228,764` (`IHDR/IDAT/IEND`) | 헤더 `374×44` · 보드 `366×412` · 캔버스 `350×350` · 클리핑 `0px` · `CLS 0.0158` | 모바일 390 중도(`Score 620`) 헤더 `New` 1탭 직후 (`Start a new run?` UX #8 확인 모달·진행 보존·`Keep playing`/`New run`) |
| `08` | `390-6gameover-det` | `390×844` (`780×1688`) | `246,816` (`IHDR/IDAT/IEND`) | 헤더 `374×44` · 보드 `366×412` (**팽창 `0px`**) · 캔버스 `350×350` · 클리핑 `0px` · `CLS 0.0468` | 모바일 390 게임오버 모달 (`Score 245 · Best 245 · Stage 1 · Lives 0`, `New best!` 신기록 수정·정원 `cozy` 카드·전 타깃 `≥44px`) |
| `09` | `390-7victory-det` | `390×844` (`780×1688`) | `260,713` (`IHDR/IDAT/IEND`) | 헤더 `374×44` · 보드 `366×412` (**팽창 `0px`**) · 캔버스 `350×350` · 클리핑 `0px` · `CLS 0.3353` | 모바일 390 승리 모달 (`Garden Cleared!`, `Score 21,905 · Best 21,905 · Stage 5 · Lives 3 · Max ×4`, `Endless Wave 6`/`Play again`) |
| `10` | `1440-1first` | `1440×900` (`1440×900`) | `151,026` (`IHDR/IDAT/IEND`) | 헤더 `736×44` · 보드 `448×448` · 캔버스 `422×422` · 클리핑 `0px` · `CLS 0.0008` | 데스크톱 첫 화면 (정원 종이 판·2컬럼 균형 배치·우측 `Stage 1 of 5`/`Combo Chain`/`Garden Power-Ups`/`Controls` 카드) |
| `11` | `1440-2play-det` | `1440×900` (`1440×900`) | `149,654` (`IHDR/IDAT/IEND`) | 헤더 `736×44` · 보드 `448×448` · 캔버스 `422×422` · 클리핑 `0px` · `CLS 0.0008` | 데스크톱 중반 랠리 (`Score 620 · Best 620 · Stage 1`, 1행 `44px` HUD 유지·우측 `29/42 left` 진행 바·`×3` 콤보·파워업 활성) |
| `12` | `1440-3gameover-det` | `1440×900` (`1440×900`) | `149,778` (`IHDR/IDAT/IEND`) | 헤더 `736×44` · 보드 `448×448` (**팽창 `0px`**) · 캔버스 `422×422` · 클리핑 `0px` · `CLS 0.0008` | 데스크톱 게임오버 모달 (`Score 245 · Best 245 · Stage 1 · Lives 0`, `New best!`·정원 `cozy` 카드·우측 카드 유지) |

---

## 2. 순서반전 이중 블라인드 X/Y 3인 확정 집계 (D-1210-07 정본)

작성·구현 세션과 분리된 **신규 독립 블라인드 리뷰어 3명**에게 중립 파일명(`01.png`~`12.png`)·PNG 메타 청크 0(`IHDR`/`IDAT`/`IEND`만 유지)·동일 `mtime`(`2026-12-22T00:00:00.000Z`)·12/12 해상도 일치 및 12/12 SHA-256 대칭 교차 일치(`bundle-ab/X === bundle-ba/Y`, `bundle-ab/Y === bundle-ba/X`) 검증을 거친 순서반전 X/Y 번들(`bo-xy-blind-1222`: `bundle-ab` `X=Before, Y=After` / `bundle-ba` `X=After, Y=Before`)만 전달해 단독 비교 채점한 결과다.

| 리뷰어 | 번들(순서) | 원본 승자 | After (/10) | Before (/10) | 페어 Δ (/10) | After 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | Before 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | 8축 Δ |
|---|---|---|---:|---:|---:|---|---|---:|
| `bo-xy-1-1222` | `bundle-ab` (X=Before `338506e`, Y=After `56e9baf`) | **Y (After)** | **7.6** | 3.3 | **+4.3** | `3 · 2 · 2 · 2 · 3 · 2 · 2 · 3` = **19** | `1 · 1 · 1 · 1 · 0 · 1 · 1 · 0` = **6** | **+13** |
| `bo-xy-2-1222` | `bundle-ba` (X=After `56e9baf`, Y=Before `338506e` · 순서반전) | **X (After)** | **7.4** | 3.2 | **+4.2** | `2 · 2 · 2 · 2 · 2 · 3 · 2 · 3` = **18** | `1 · 1 · 1 · 1 · 0 · 1 · 1 · 0` = **6** | **+12** |
| `bo-xy-3-1222` | `bundle-ab` (X=Before `338506e`, Y=After `56e9baf`) | **Y (After)** | **7.5** | 3.6 | **+3.9** | `3 · 2 · 2 · 2 · 2 · 2 · 2 · 3` = **18** | `1 · 1 · 1 · 1 · 0 · 1 · 1 · 0` = **6** | **+12** |
| **확정 집계** | **순서반전 포함 3/3 만장일치 (16연속 3/3 만장일치!)** | **3/3 After 승** | **평균 7.50** *(편차 0.2 ≤ 2.0)* | **평균 3.37** *(편차 0.4 ≤ 2.0)* | **+4.13** *(기준 단독 3.53 대비 +3.97)* | **각 축 중앙값 합계 18 / 24** (`3·2·2·2·2·2·2·3`, **개별 합계 `19·18·18` 중앙값 18/24 완전 일치**) | **각 축 중앙값 합계 6 / 24** (`1·1·1·1·0·1·1·0`, **개별 합계 `6·6·6` 중앙값 6/24 완전 일치**) | **+12** *(+13·+12·+12)* |

- **산술 교차 검산**:
  - After 평균: `(7.6 + 7.4 + 7.5) / 3 = 22.5 / 3 = 7.50 / 10.0` (편차 `7.6 - 7.4 = 0.2 ≤ 2.0`)
  - Before 평균: `(3.3 + 3.2 + 3.6) / 3 = 10.1 / 3 = 3.37 / 10.0` (편차 `3.6 - 3.2 = 0.4 ≤ 2.0`)
  - 페어 평균 Δ: `(4.3 + 4.2 + 3.9) / 3 = 12.4 / 3 = +4.13` (PR #933 기준 단독 `3.53` 대비 `7.50 - 3.53 = +3.97`)
- **D-1210-07 판정**: **통과 확정** — After 평균 **`7.50 / 10.0`**이 목표 점수(`≥ 7.5 / 10`)에 도달하고 같은 회차 Before 평균(**`3.37 / 10.0`**, 페어 Δ **`+4.13`**) 및 기준 채점 단독 전 점수(**`3.53 / 10.0`**, Δ **`+3.97`**)를 모두 목표 개선폭(`Δ ≥ +2.5`) 이상으로 크게 초과했으며, 3인 편차 `0.2 ≤ 2.0`, 순서반전(`bundle-ba`) 포함 **3/3 만장일치 After(PR #934) 승(16연속 3/3 만장일치)**이다.

---

## 3. 사전 가설 (`Ha · Hb · Hc`) 실측 Δ 비교 및 장부 갱신 (`7 / 24 → 18 / 24`)

> **총괄 및 산술 정합**: 장부 8축은 **각 축 중앙값 `[3, 2, 2, 2, 2, 2, 2, 3]` = 합계 `18 / 24`**(개별 리뷰어 합계 `19·18·18`의 중앙값 `18 / 24`와 100% 일치, `첫 10초`·`세계관` 2축 만점 **`3/3`**)로 확정해 기존 기준 장부(PR #933, `338506e`) **`7 / 24`**(`[1, 1, 1, 1, 0, 1, 1, 1]`) 대비 **실제 장부 Δ `+11`**(역대 공동 최고 상승폭, 사전 가설 **Δ `+11`**, 목표 `7 → ≥17/24` 및 가설 목표 `18/24` 정확히 달성)을 산술 100% 일치시킨다. **8개 가설 축 전원 3/3 리뷰어 상향으로 반증 축 0개**(D-1210-07 기준)이며, 7개 축은 가설을 완전 달성·초과(`첫 10초` `+2` 초과 달성·만점 `3/3`, `세계관` `+2` 달성·만점 `3/3`, `난이도 곡선` `+2` 달성, `조작감`/`손맛`/`읽기 쉬움`/`다시 하고 싶음` 각 `+1` 달성), `모바일 390`은 3/3 전원 상향(`1→2`, `+1`)했으나 가설 `+2` 대비 `-1` 부분 달성이며 이를 `첫 10초` 초과분 `+1`이 상쇄해 총합 정확히 `18 / 24`에 도달했다.

| 가설 | 대상 축 (사전 가설) | 기준 장부 (PR #933) | 사후 장부 (PR #934) | 장부 실측 Δ | 블라인드 페어 3인 (Before → After) | 판정 및 근거 |
|---|---|---:|---:|---:|---|---|
| **Ha** | 세계관 (+2) | 1 | **3** | **+2 (달성·만점)** | `0→3`, `0→3`, `0→3` (3/3 상향, 만장일치 만점 `3`) | **달성 (+2, 만점 `3/3`)** — `GARDEN_PAPER_BOARD` 크림 종이 정원 판(`1:1`)·나무 액자·해질녘 올리브 코트·보태니컬 6행 벽돌·플랫 SVG·`1440` 2컬럼·`GameOverlay tone="cozy"` |
| **Ha** | 첫 10초 (+1) | 1 | **3** | **+2 (초과 달성·만점)** | `1→3`, `1→2`, `1→3` (3/3 상향, 중앙값 만점 `3`) | **초과 달성 (+2, 만점 `3/3`)** — 1행 `44px` 고정 HUD·명확한 3면 벽면 경계·발사 점선 조준선과 `Stage 1 · Sunlit Terrace / Tap to launch` 배지·하단 엄지 레일·모바일 `Tap`/`Drag` 전용 1줄 안내 |
| **Ha** | 읽기 쉬움 (+1) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — WCAG 2.1 DOM+캔버스 실측 텍스트 `96/96` 0실패(최저 `4.77:1`)·비텍스트 `68/68` 0실패(최저 `4.47:1`), 6행 색각 문양·2-HP 리벳/균열·`toLocaleString()` 쉼표 통일 *(콤보 검은 박스 팝업 중첩·우측 잘림, 잔기 0 패배 시 `New best!` 헤드라인 혼선으로 3점 보류)* |
| **Ha** | 모바일 390 (+2) | 1 | **2** | **+1 (부분 달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **부분 달성 (+1, 3/3 상향 · 반증 아님)** — `360`/`390` 1행 `44px` HUD(`0~99,999` 칩 넘침 0)·폴드 클리핑 `0px`·`boardStretchPx: 0px`·`ux-audit` 5상태 `small: []`/`overflowX: 0`/`noFeedback: []`·하단 엄지 레일·모바일 카피 분기 달성 *(슬라이드 레일 노브의 `SLIDE`/`PADDLE` 충돌·오버레이 중 레일 미디밍·와이드 패들 우측 경계 돌출·모바일 진행 바/파워업 범례 부재로 3점 미달)* |
| **Hb** | 조작감 (+1) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 하단 `40px` 엄지 레일(`touch-action: none`, `tracksOutsideRail: true`), `Pause` 버튼+`P`/`Escape`·`visibilitychange`/`blur` 자동 정지 및 키 해제, `A`/`D`+화살표+수정자/`isComposing`/`repeat`/포커스 `Space` 가드, UX #8 2탭 확인, `400ms` 오버레이 `pointer-events-none` 쉴드(`44ms` 차단 vs `450ms` 통과) *(레일 노브-라벨 간섭·오버레이 중 레일 미디밍으로 3점 보류)* |
| **Hb** | 손맛 (+1) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 인-캔버스 타격점 점수/콤보 팝업·`reduced-motion` `.anim-float` 고착 `0`·2-HP 균열 타격·파워업 수집·`idle`/`paused`/`over` rAF `0` 공회전·SPA `AudioContext` `1/1 close` *(멀티볼 콤보 검은 박스 팝업 중첩·물리 파편/타격 VFX 부족으로 3점 보류)* |
| **Hc** | 난이도 곡선 (+2) | 0 | **2** | **+2 (달성)** | `0→3`, `0→2`, `0→2` (3/3 상향, 중앙값 `2`) | **달성 (+2)** — 5종 정원 스테이지 설계도·2-HP 강화/균열 벽돌·단계별 볼 속도 상승·`×1~×4` 콤보·3종 파워업(`W`/`S`/`M`)·Stage 5 클리어 후 `Endless Wave 6+`로 `1,680` 상한 해체(`21,905`점 실측) |
| **Hc** | 다시 하고 싶음 (+1) | 1 | **2** | **+1 (달성)** | `1→2`, `1→3`, `1→2` (3/3 상향, 중앙값 `2`) | **달성 (+1)** — `1,680` 상한 해체로 리더보드 변별력 복원·`Endless Wave 6` 연속 도전·`isBest` 수정·`best:breakout`/`stats:breakout`/`'lose'` 비콘 무결성·새 저장 키 `0` *(잔기 0 패배+신기록 시 `New best!` 헤드라인 혼선으로 3점 보류)* |
| **합계** | **8축 총합** | **7 / 24** | **18 / 24** | **+11** *(가설 +11, 역대 공동 최고)* | **각 축 중앙값 `18/24` (개별 `19·18·18` 중앙값 `18/24`, X/Y Before 중앙값 `6/24` Δ `+12`)** | **목표 `≥17/24`·가설 `18/24` 달성 (`첫 10초`·`세계관` 만점 `3/3`, 8/8 전축 3/3 상향 · 반증 축 0개)** |

---

## 4. 승자(After) 3인 공통 잔존 약점 TOP 3 및 1단계 정직 실측 (후속 S-폴리시 PR 대상)

이번 사후 채점은 **통과·확정(`7.50/10.0`, 편차 `0.2`, 페어 Δ `+4.13`, 16연속 3/3 만장일치, 장부 `7→18/24` `+11` 역대 공동 최고 상승폭)**이며, 독립 블라인드 리뷰어 3명이 공통으로 지적한 잔존 약점 TOP 3과 1단계 정직 실측 관찰 사항은 별도 Breakout S-폴리시 PR에서 후속 수정 진행 중이다(본 PR은 문서 전용, 코드 수정 0).

1. **멀티볼·연속 콤보 검은 박스 팝업 다중 중첩·우측 경계 잘림 및 물리 파편/타격 VFX 부족 (`02`/`04`/`05`/`11.png`)**: 멀티볼·연속 격파 순간 인-캔버스 검은 배경 팝업(`×3 COMBO +150`, `×2 COMBO +80`)이 벽돌 영역 위에서 여러 겹 겹치고 우측 경계에 걸려 가독성이 떨어지며, 벽돌 파쇄 시 물리 파편·타격 VFX가 절제돼 손맛 여운이 약하다.
2. **모바일 슬라이드 레일 노브와 `SLIDE`/`PADDLE` 라벨 충돌(`S`/`E` 조각 노출)·종료 오버레이 중 레일 미디밍·와이드 패들(`W`) 우측 보드 경계 돌출 (`02`/`05`/`06`/`07`/`08`/`09`/`11.png`)**: 패들이 좌·우 끝으로 이동할 때 레일 노브가 트랙 양끝의 `SLIDE`/`PADDLE` 문구와 겹쳐 `S`/`E` 조각이 노출되고, 종료/확인 모달 표시 중에도 하단 레일이 비활성 디밍 없이 그대로 선명하게 남아 있으며, 와이드 패들(`W`) 활성 시 우측 끝에서 패들이 보드 경계에 맞닿아 돌출처럼 보인다.
3. **잔기 0 패배+신기록 시 `Game Over` 대신 `New best!` 헤드라인 혼선 (`08`/`12.png`) 및 모바일 잔여 벽돌 진행 바·`W`/`S`/`M` 파워업 범례 부재 (`01`/`02`/`05.png`)**: 잔기 `0`으로 패배하면서 신기록을 세웠을 때 모달 대제목이 `Game Over` 대신 `New best!`로 바뀌어 패배 상태 인지가 일순간 혼선되며, 데스크톱 우측 카드에는 제공되는 잔여 벽돌 진행 바와 `W`/`S`/`M` 파워업 범례가 모바일 화면에서는 노출되지 않는다.
4. **[1단계 정직 실측 보고 — 후속 S-폴리시 PR 반영 중]**:
   - **`loadingBox` SSR-vs-hydrated 델타**: `1440×900` cold load CLS `0.0007~0.0008` (`ssrLoadingBoxHeightPx: 508px` vs `hydratedBreakoutRootHeightPx: 524.4px`, `+16.4px`), 모바일 `360`/`390` 로컬호스트 CLS `0`이나 SSR 대비 `loadingBoxHeightDeltaPx` `-14.8px`/`-8.1px`, `gardenBoardHDelta` `-32.8px`/`-26.1px`, `gardenBoardTopDelta` `-68.7px` 존재.
   - **`360px` Victory 하단 힌트 줄바꿈**: `360×740`·`360×780` Victory 상태에서 `boardStretchPx: 0px`·폴드 클리핑 `0px`을 유지하나 하단 힌트 2줄 래핑으로 `gardenStretchPx: +16.5px` 발생.
   - **공용 `OverlayScoreSubmit` 비활성 `Submit`**: 공용 셸 무침범 정책으로 `disabled:opacity-50` 유지(활성 상태 `8.69:1` PASS, WCAG 2.1 SC 1.4.3 비활성 예외).
