# Lights Out (`lights-out`) PR #926 사후 이중 블라인드 X/Y 채점 및 장부 실측 Δ 확정

> 단계: 사후 검증 문서 전용 PR (게임 코드·엔진·`RULES.md`·`package.json` 변경 **0**) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 리마스터 구현 PR: **PR #926** (`9fa67dd53dc73dc308366f6652225c02d1b7c56a`, `9fa67dd`)
> After 실측·캡처 기준 SHA: **`9fa67dd53dc73dc308366f6652225c02d1b7c56a`** (`9fa67dd`, PR #926 머지 커밋)
> Before 비교 기준 SHA: **`756d56304c7e010a7ab142ae77bf139f6009c524`** (`756d563`, PR #925, [기준 채점 보고서](lights-out-baseline-2026-12-22.md))
> 캡처 경로: `docs/team/quality/captures/lights-out/lights-out-9fa67dd-after-{360,390,1440}-*.png` (12장) · 계측 로그 `docs/team/quality/captures/lights-out/lights-out-9fa67dd-after-log.json` (전부 프로덕션 `out/`, `/lights-out?ref=qa`, `/api/**`·`/s/**` 차단)

---

## 1. Before (`756d563`) vs After (`9fa67dd`, PR #926) 실측 비교

프로덕션 정적 빌드(`pnpm build` → `out/`, 325/325 정적 페이지)를 로컬 정적 서버로 띄우고 Before(`756d563`)와 동일한 1:1 조건(`360×780`·`390×844` 터치 `dpr=2`, `1440×900` 데스크톱 `dpr=1`, 정상 모션 + `390` `prefers-reduced-motion: reduce`, 고정 시드 `mulberry32(20261222)` · `Date=2026-12-22T12:00:00Z`, `scrollY = 0`, `/lights-out?ref=qa`, `/api/**`·`/s/**` 차단)에서 실측·캡처했다(`360×740` 초소형 모바일 뷰포트 별도 병행 실측). 결정적 12장면의 해상도(`720×1560`·`780×1688`·`1440×900`)·상태 흐름(`first`·`play`·`midplay`·`nearwin`·`reset-ux8`·`solved`·`best-next-muted`·`reduced`·`focus`)은 Before 12장과 1:1로 대응한다.

### 1-1. 레이아웃·터치·조작·대비·접근성·`reduced-motion` 실측 비교

| 항목 | Before (`756d563`) | After (`9fa67dd`, PR #926) | 변화·판정 |
|---|---|---|---|
| **정원 종이 판 · 랜턴 타일 이중 단서 · 데스크톱 2컬럼** | `GARDEN_PAPER_BOARD` 미편입 남보라 네온 판(`14.06:1`), ON/OFF 동일 `8×8px` 원형 점, `1440px` 좌우 45% 빈 여백, `GameOverlay tone="neon"` | **`GARDEN_PAPER_BOARD` 크림 종이 정원 판(`portalWorldContrast: 1:1`, `#fffaf0`) + `lightsout/garden.ts` 토큰, 점등 랜턴(꿀빛 금색 `#f6c445`+햇살/별불꽃 SVG) vs 소등 오목 타일(웜 스톤 `#d8c7a6`+꺼진 소켓 SVG), `1440×900` 2컬럼(`isTwoColumn: true`, 보드 `402×402`+우측 `284px` 난이도·상태·도구·키보드 안내), `GameOverlay tone="cozy"`** | **세계관·비색각 단서·데스크톱 균형 전면 해소** |
| **4뷰포트 레이아웃 · 1행 `44px` HUD · GOAL 1줄 · `Best —` · `Solved` 팽창** | 미플레이 `Best 0` 오표기, GOAL `"Turn every light off. · 👆"` 및 하단 문구 이중 반복, 승리 `Play again` `100.8×36px` (`<44px`) | **4뷰포트(`360×740`·`360×780`·`390×844`·`1440×900`) 전항 `overflowX: 0`, 폴드 클리핑 `0px`(`boardFoldClipPx`/`controlsBottomOverFoldPx`/`hintBottomOverFoldPx`/`gardenBoardFoldClipPx` 전원 `0`), `GOAL` 1줄(`"GoalTurn off every garden lantern.·👆"`, `lineCount: 1`), 1행 `44px` HUD(`hudRows: 1`, `headerRect.h: 44`, 모바일 `CLS: 0`, `1440` `CLS: 0.001` [캡처 `0.0007`], 확인 배너 `confirmClsPx: 0`), 미플레이 `Best —`, `Solved` `boardStretchPx: 0px`, `Play again`(`97.1~97.2×44.3~44.4px`)·`Try Medium`(`107.9~108.1×44.3~44.4px`) 모두 `≥44px`, 콘페티 보드 내부 수납(`confettiOverflowBoardPx: 0`)** *(단 `360×740`·`360×780` Solved 시 하단 힌트 2줄화로 `gardenStretchPx: +15px`, 클리핑 `0px` — 1-2·4절 기록)* | **전 뷰포트 원스크린·44px CTA·`Best —` 해소** |
| **`ux-audit` (`390×844` 터치) · 기기별 카피 분기** | 초기 `small: []`이나 승리 모달 `Play again` `100.8×36px` FAIL, 모바일 `"Clicking a cell"` 잔존 | **공식 `scripts/ux-audit.mjs` `/lights-out` `smallTotal: 0` (`small: []`), `overflowX: 0`, `noFeedback: []`, `zoomInputs: []`, `noSelectCallout: 0`, `touchNone: []`(플레이·확인 배너·Solved 활성 컨트롤도 `small: []`, `noFeedback: []`); 모바일(`360×740`·`360×780`·`390×844`) 3상태(`playing`/`hint`/`solved`) 가시 `Click`/`Space` `0건`, 데스크톱(`1440×900`) 3상태 가시 `Tap` `0건`** | **터치 타깃·모바일/데스크톱 카피 분기 완전 PASS** |
| **난이도 3단계 · 정확한 GF(2) `Par` & `Hint` · `Undo`/같은 판 `Reset`/UX #8 · 십자(`+`) 프리뷰** | 고정 `SCRAMBLE_PRESSES=8` 단일 모드(난이도 `0/3`), `Par`/`Hint`/`Undo`/같은 판 `Reset`/십자 프리뷰 전무, 진행 중 `New Game` 1탭 무확인 초기화(UX #8 FAIL) | **`Easy`(Par `3~4`, 실측 `4`)·`Medium`(Par `5~7`, 실측 `7`)·`Hard`(Par `8~12`, 실측 `8`) 3단계 전항 `displayedPar === gf2MinMoves` 정확 일치, `Hint` 최적해 일치 및 클릭 시 잔여 최적수 `-1`(`4→3`, `7→6`, `8→7`); `Undo`·같은 판 `Reset`(초기 보드·`Par`·`Lit` 그대로 복원)·UX #8 2탭 확인(`New`/`Reset`/난이도 전환, `Cancel` 복원, `confirmClsPx: 0`); 마우스 호버 및 키보드 포커스 `(2,2)` 십자(`+`) 5칸 프리뷰(`1,2·2,1·2,2·2,3·3,2`) 및 이탈 해제(`0`)** | **퍼즐 핵심 조작·난이도 곡선 전면 해소** |
| **키보드·`focus-visible`·가드 · 롱프레스 · ARIA · `500ms` 가드 · `reduced-motion` · `AudioContext`** | 방향키 이동 부재, ARIA `role="grid"`/`row` 부재, 모달 뒤 25셀 `tabbable: 25`, `500ms` 가드 부재 | **화살표 탐색 + roving `tabIndex`(`1/25`) + `:focus-visible` `3px solid rgb(179, 67, 31)` (`outline-offset: 2px`), `Space`/`u`/`r`/`h`/`Esc` 및 `Ctrl+U`/`Meta+R`/`Alt+H`/반복/IME/외부 포커스(`Mute`)/Solved 차단 가드 PASS; `650ms`(`≥500ms`) 롱프레스 2중 토글 차단(`moves: 1`, 1회 `Undo`로 `0` 복원); ARIA `role="grid"`/`5×row`/`25×gridcell` 및 Solved 뒤 25셀 `tabIndex=-1`(`tabbableCellCountWhileSolved: 0`, `focusOnAnyCellWhileSolved: false`, 헤더 `New` `disabled`); `Play again`/`Try Medium` `500ms` compat-click 가드 PASS(`immediateClickDtMs: 314ms` 차단→550ms 후 `Medium` 전환); `reduced-motion` 애니메이션 `none`·콘페티 `0px`·고착 `0건`; SPA 언마운트 `AudioContext` `1/1 close`(`leaked: 0`)** *(단 모바일 승리 마지막 탭 `row 3, col 2` 시 `overlay-next-link` 관통 버그 실측 발견 — 1-2·4절 정직 기록)* | **핵심 접근성·가드 전항 PASS *(모바일 하단 승리 탭 `overlay-next-link` 관통 버그 1건 후속 핫픽스 대상)*** |
| **WCAG 2.1 전 상태 대비 (`390×844`·`1440×900` DOM 실측)** | 텍스트 0실패이나 **비텍스트 7건(플레이)/9건(승리) 실패**(`1.00~2.57:1`), 판 vs 종이 `14.06:1` | **텍스트 `24/24` `0실패`(최저 `5.11:1` `solved-play-again-btn` `#fff3dc`/`#b3431f`, `hud-stat-value`/`diff-active` `5.52:1`, `solved-goal-hint` `6.16:1`, `solved-perfect-badge` `7.65:1`), 비텍스트 `20/20` `0실패`(최저 `4.04:1` `focus-visible-ring-vs-frame` `#b3431f`/`#ead9b7`, `preview-ring` `4.17~4.26:1`, `hint-ring` `5.17:1`)** | **WCAG 비텍스트 7~9건 실패 → 0실패 완전 해소** |

### 1-2. 자연 플레이 3판 및 실측 중 발견된 참고 사항 (`9fa67dd`, 프로덕션 `out/`, `/lights-out?ref=qa`, `/api/**`·`/s/**` 차단)

| 판 ID | 뷰포트·입력 | 첫 준비(ms) | 실측 시나리오 | `best:lights-out` / `stats:lights-out` | `/api/hit` 이벤트 | 비-API 콘솔/페이지 오류 | 특수 검증 |
|---|---|---:|---|---|---|---|---|
| `nat-390-g1-touch-solve-reload-minbest` | `390×844` 터치 | 865 | 초기 `Moves 0 · Best — · Par 4 · Lit 10` → GF(2) 최적 4수 완주(`★ Perfect · At Par!`·`New best!`) → 리로드 복원 → 2판째 6수(`Great · +2`, 더 나쁜 기록) 완주 | `"4"` (리로드 후 `"4"` 복원 · 6수 완주 후 `"4"` 보존) / `{"plays":2,"wins":2,"dist":{"4":1,"6":1}}` | `pageview, view, next_seen, win, next_show, dwell×2, pageview, view, next_seen, win, next_show` | 0 / 0 *(차단 16건)* | 미플레이 `Best —`, `boardStretchDeltaPx: 0` (`310→310`), 기존 `best:lights-out` (`minPositive`)·`stats:lights-out` 저장 무결성·새 `localStorage` 키 `0개` (`allKeys` 7개 기존 키만 유지) |
| `nat-390-g2-touch-medium-tools-mute-solve` | `390×844` 터치 | 882 | 모바일 카피 감사(`Click 0`/`Space 0`/`Tap 1`) → `Medium`(`Par 6`) 전환 → `Hint`·힌트 셀 탭·`Undo`(`Moves 0`) → 6수 완주(`Try Hard` 노출) → 리로드 복원 | `"6"` (리로드 후 `"6"` 복원) | `pageview, view, next_seen, win, next_show, dwell×2, pageview, view, next_seen` | 0 / 0 *(차단 14건)* | 모바일 하단 힌트 `"Tap a lantern to flip it and its 4 neighbors."` (`Click`/`Space` `0건`), `Hint`→탭→`Undo` 복원 정상, `Medium` 완주 시 `Try Hard` 승격 CTA 확인 |
| `nat-1440-g3-desktop-streak-upgrade-audio` | `1440×900` 마우스+키보드 | 876 | 데스크톱 카피 감사(`Tap 0`) → `Easy` 3수 완주(`Streak ×1`) → `550ms` 대기 후 `Try Medium` → `Medium` 5수 완주(`Streak ×2`) → SPA 홈 이동 `AudioContext` 정리 | — | `pageview, view, next_seen, win, next_show, win, next_show, dwell×2, pageview` | 0 / 0 *(차단 14건)* | 데스크톱 힌트 `"Click a lantern or use arrows + Space · U undo · R reset · H hint."` (`Tap 0건`), `Streak 1→2` 연속 갱신, SPA 언마운트 `AudioContext` `1/1 close` (`leaked: 0`) |

- **1단계 실측 정직 보고 2건 (후속 S-폴리시 PR로 수정 진행 중)**:
  1. **[실측 버그] 모바일 승리 마지막 탭(`row 3, col 2`) 직후 `GameOverlay` `overlay-next-link` compat click 관통 이탈 (`winningTapOverlayNextLinkGhostClick`)**: `390×844` 터치에서 마지막 승리 탭이 보드 하단 중앙(`row 3, col 2`)에 떨어질 때, `onPointerDown`에서 즉시 승리 처리 및 `<GameOverlay>`가 동기 마운트된다. 이때 `Play again`/`Try Medium` 버튼 자체는 `500ms` compat-click 가드(`immediateClickDtMs: 314ms` 차단)가 정상 작동하지만, 공용 `GameOverlay` 하단의 `Next:` 링크(`overlay-next-link`)에는 가드가 없어 trailing compat `click`이 그대로 관통해 `/lights-out → /fence-garden`으로 즉시 이탈(`navigatedAwayOnWinningTap: true`, `overlayVisibleAfter: false`)하는 실측 버그를 확인했다. 후속 S-폴리시에서 Solved 오픈 직후 `400ms` 동안 `[role="alertdialog"]`에 `pointer-events: none` 차폐(또는 캡처 단계 차단)가 필요하다.
  2. **[실측 참고] `360×740`·`360×780` Solved 하단 힌트 문구 2줄 줄바꿈 (`gardenStretchPx: +15px`)**: `360px` 폭(`360×740`·`360×780`)에서 Solved 시 보드 자체 팽창은 `0px`(`boardStretchPx: 0`)이나, 하단 상태 힌트 문구(`"All lanterns off — choose Play again or try the next level above."`)가 1줄→2줄로 줄바꿈되며 `gardenBoard` 전체 높이가 `+15px` 증가한다(폴드 클리핑은 여전히 `0px` 유지; 후속 S-폴리시 PR에서 단축 정리 예정).

### 1-3. 결정적 장면 캡처 12장 (Before `756d563` 12장면과 1:1 대응)

| 번호 (`01`~`12`) | 파일 접미사 (`lights-out-9fa67dd-after-*.png`) | 뷰포트 (PNG 픽셀) | 바이트 (청크) | 보드 · 셀 · 헤더 · 클리핑 · CLS | 장면 요약 (`scrollY=0`, `overflowX=0`, `hudRows=1`, 콘솔/페이지 오류 `0/0`) |
|---:|---|---|---:|---|---|
| `01` | `360-1first` | `360×780` (`720×1560`) | `145,522` (`IHDR/IDAT/IEND`) | 보드 `278×278` (셀 `50.8×50.8`) · 헤더 `328×44` · 클리핑 `0px` · `CLS 0` | 소형 모바일 첫 화면 (`Lit 5 · Moves 0 · Par 4 · Best —`, 정원 종이 판·랜턴 이중 단서·난이도 3단계·도구바) |
| `02` | `360-2play-det` | `360×780` (`720×1560`) | `145,016` (`IHDR/IDAT/IEND`) | 보드 `278×278` (셀 `50.8×50.8`) · 헤더 `328×44` · 클리핑 `0px` · `CLS 0` | 소형 모바일 1수 진행 (`Lit 4 · Moves 1 · Par 4 · Best —`, `Undo`/`Reset` 활성 전환) |
| `03` | `390-1first` | `390×844` (`780×1688`) | `179,304` (`IHDR/IDAT/IEND`) | 보드 `310×310` (셀 `57.2×57.2`) · 헤더 `358×44` · 클리핑 `0px` · `CLS 0` | 모바일 390 첫 화면 (`Lit 5 · Moves 0 · Par 4 · Best —`, 1줄 GOAL·모바일 `Tap` 1줄 안내) |
| `04` | `390-2midplay-det` | `390×844` (`780×1688`) | `183,591` (`IHDR/IDAT/IEND`) | 보드 `310×310` (셀 `57.2×57.2`) · 헤더 `358×44` · 클리핑 `0px` · `CLS 0` | 모바일 390 중반 + GF(2) `Hint` 활성 (`Lit 3` 완료 임박 강조·`Moves 2 · Par 4`, 포레스트 점선 링+`★` 배지) |
| `05` | `390-3nearwin-det` | `390×844` (`780×1688`) | `173,656` (`IHDR/IDAT/IEND`) | 보드 `310×310` (셀 `57.2×57.2`) · 헤더 `358×44` · 클리핑 `0px` · `CLS 0` | 모바일 390 승리 1수 직전 (`Lit 3` 세이지 강조·`Moves 3 · Par 4`, 우하단 3랜턴만 점등) |
| `06` | `390-4reset-ux8-det` | `390×844` (`780×1688`) | `185,977` (`IHDR/IDAT/IEND`) | 보드 `310×310` (셀 `57.2×57.2`) · 헤더 `358×44` · 클리핑 `0px` · `CLS 0` | 모바일 390 진행 중 헤더 `New` 1탭 직후 (`Moves 2` 보존·UX #8 인라인 확인 배너 `Cancel`/`Confirm`·`0px CLS`) |
| `07` | `390-5solved-det` | `390×844` (`780×1688`) | `214,382` (`IHDR/IDAT/IEND`) | 보드 `310×310` (**팽창 `0px`**) · 헤더 `358×44` · 클리핑 `0px` · `CLS 0` | 모바일 390 `Lights out!` 승리 모달 (`★ Perfect · At Par!`·`New best!`·`44px` `Play again`/`Try Medium`·콘페티 수납) |
| `08` | `390-6best-nextgame-det` | `390×844` (`780×1688`) | `192,123` (`IHDR/IDAT/IEND`) | 보드 `310×310` (셀 `57.2×57.2`) · 헤더 `358×44` · 클리핑 `0px` · `CLS 0` | 모바일 390 `Try Medium` 다음 판 + 음소거 (`Medium` 활성·`Lit 16 · Moves 0 · Par 5 · Best 4`) |
| `09` | `390-7reduced-det` | `390×844` (`780×1688`) | `208,557` (`IHDR/IDAT/IEND`) | 보드 `310×310` (**팽창 `0px`**) · 헤더 `358×44` · 클리핑 `0px` · `CLS 0` | 모바일 390 `prefers-reduced-motion: reduce` 승리 모달 (콘페티 `0px`·애니메이션 0고착) |
| `10` | `1440-1first` | `1440×900` (`1440×900`) | `119,852` (`IHDR/IDAT/IEND`) | 보드 `402×402` (셀 `74×74`) · 헤더 `736×44` · 2컬럼 · 클리핑 `0px` · `CLS 0.0007` | 데스크톱 첫 화면 (정원 종이 판·2컬럼 균형 배치·우측 `PAR/LIT/STREAK` 카드·단축키 안내·`Best —`) |
| `11` | `1440-2play-focus-det` | `1440×900` (`1440×900`) | `124,365` (`IHDR/IDAT/IEND`) | 보드 `402×402` (셀 `74×74`) · 헤더 `736×44` · 2컬럼 · 클리핑 `0px` · `CLS 0.0007` | 데스크톱 중반 + 중앙 셀 `(2,2)` 키보드 포커스 (`3px` `focus-visible` outline 링 + 십자 `+` 5칸 프리뷰) |
| `12` | `1440-3solved-det` | `1440×900` (`1440×900`) | `142,228` (`IHDR/IDAT/IEND`) | 보드 `402×402` (**팽창 `0px`**) · 헤더 `736×44` · 클리핑 `0px` · `CLS 0.0007` | 데스크톱 `Lights out!` 승리 모달 (정원 `cozy` 카드·`★ Perfect · At Par!`·`New best!`·`Streak 1`·헤더 `New` 비활성) |

---

## 2. 순서반전 이중 블라인드 X/Y 3인 확정 집계 (D-1210-07 정본)

작성·구현 세션과 분리된 **신규 독립 블라인드 리뷰어 3명**에게 중립 파일명(`01.png`~`12.png`)·PNG 메타 청크 0(`IHDR`/`IDAT`/`IEND`만 유지)·동일 `mtime`(`2026-12-22T00:00:00.000Z`)·12/12 해상도 일치 및 12/12 SHA-256 대칭 교차 일치(`bundle-ab/X === bundle-ba/Y`, `bundle-ab/Y === bundle-ba/X`) 검증을 거친 순서반전 X/Y 번들(`lo-xy-blind-1222`: `bundle-ab` `X=Before, Y=After` / `bundle-ba` `X=After, Y=Before`)만 전달해 단독 비교 채점한 결과다.

| 리뷰어 | 번들(순서) | 원본 승자 | After (/10) | Before (/10) | 페어 Δ (/10) | After 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | Before 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | 8축 Δ |
|---|---|---|---:|---:|---:|---|---|---:|
| `lo-xy-1-1222` | `bundle-ab` (X=Before `756d563`, Y=After `9fa67dd`) | **Y (After)** | **7.4** | 4.4 | **+3.0** | `3 · 2 · 2 · 2 · 2 · 2 · 2 · 3` = **18** | `2 · 1 · 1 · 1 · 0 · 1 · 2 · 1` = **9** | **+9** |
| `lo-xy-2-1222` | `bundle-ba` (X=After `9fa67dd`, Y=Before `756d563` · 순서반전) | **X (After)** | **7.3** | 4.4 | **+2.9** | `2 · 2 · 2 · 2 · 2 · 2 · 2 · 3` = **17** | `1 · 1 · 1 · 1 · 0 · 1 · 2 · 1` = **8** | **+9** |
| `lo-xy-3-1222` | `bundle-ab` (X=Before `756d563`, Y=After `9fa67dd`) | **Y (After)** | **7.4** | 3.8 | **+3.6** | `3 · 2 · 2 · 2 · 2 · 2 · 2 · 3` = **18** | `1 · 1 · 1 · 1 · 0 · 1 · 2 · 1` = **8** | **+10** |
| **확정 집계** | **순서반전 포함 3/3 만장일치 (14연속 만장일치 · 편차 0.1 역대 최소)** | **3/3 After 승** | **평균 7.37** *(편차 0.1 ≤ 2.0)* | **평균 4.20** *(편차 0.6 ≤ 2.0)* | **+3.17** *(기준 단독 3.80 대비 +3.57)* | **각 축 중앙값 합계 18 / 24** (`3·2·2·2·2·2·2·3`, **개별 합계 `18·17·18` 중앙값 18/24 완전 일치**) | **각 축 중앙값 합계 8 / 24** (`1·1·1·1·0·1·2·1`, **개별 합계 `9·8·8` 중앙값 8/24 완전 일치**) | **+10** *(+9·+9·+10)* |

- **산술 교차 검산**:
  - After 평균: `(7.4 + 7.3 + 7.4) / 3 = 22.1 / 3 = 7.37 / 10.0` (편차 `7.4 - 7.3 = 0.1 ≤ 2.0`, 역대 최소 편차)
  - Before 평균: `(4.4 + 4.4 + 3.8) / 3 = 12.6 / 3 = 4.20 / 10.0` (편차 `4.4 - 3.8 = 0.6 ≤ 2.0`)
  - 페어 평균 Δ: `(3.0 + 2.9 + 3.6) / 3 = 9.5 / 3 = +3.17` (PR #925 기준 단독 `3.80` 대비 `7.37 - 3.80 = +3.57`)
- **D-1210-07 판정**: **통과 확정** — After 평균 **`7.37 / 10.0`**이 같은 회차 Before 평균(**`4.20 / 10.0`**, 페어 Δ **`+3.17`**) 및 기준 채점 단독 전 점수(**`3.80 / 10.0`**, Δ **`+3.57`**)를 모두 목표 개선폭(`Δ ≥ +2.5`) 이상으로 크게 초과했으며, 3인 편차 `0.1 ≤ 2.0`, 순서반전(`bundle-ba`) 포함 **3/3 만장일치 After(PR #926) 승(14연속 만장일치)**이다.

---

## 3. 사전 가설 (`Ha · Hb · Hc`) 실측 Δ 비교 및 장부 갱신 (`8 / 24 → 18 / 24`)

> **총괄 및 산술 정합**: 장부 8축은 **각 축 중앙값 `[3, 2, 2, 2, 2, 2, 2, 3]` = 합계 `18 / 24`**(개별 리뷰어 합계 `18·17·18`의 중앙값 `18 / 24`와 100% 일치, `첫 10초`·`세계관` 2축 만점 **`3/3`**)로 확정해 기존 기준 장부(PR #925, `756d563`) **`8 / 24`**(`[1, 1, 1, 1, 0, 1, 2, 1]`) 대비 **실제 장부 Δ `+10`**(사전 가설 **Δ `+10`**, 목표 `8 → ≥17/24` 및 가설 목표 `18/24` 정확히 달성)을 산술 100% 일치시킨다. 축별로는 8개 가설 축 중 **7개 축 달성·초과**(`첫 10초` `+2` 초과 달성·만점 `3/3`, `세계관` `+2` 달성·만점 `3/3`, `난이도 곡선` `+2` 달성, `조작감`/`손맛`/`읽기 쉬움`/`다시 하고 싶음` 각 `+1` 달성)했으며, **`모바일 390`(`2 → 2`, Δ `0`)**은 3인 전원 유지(`2→2`)로 D-1210-07 기준 **반증**으로 기록한다(`첫 10초` `+1` 초과 달성이 `모바일 390` 미달분 `-1`을 상쇄해 총합 정확히 `18 / 24`에 도달).

| 가설 | 대상 축 (사전 가설) | 기준 장부 (PR #925) | 사후 장부 (PR #926) | 장부 실측 Δ | 블라인드 페어 3인 (Before → After) | 판정 및 근거 |
|---|---|---:|---:|---:|---|---|
| **Ha** | 세계관 (+2) | 1 | **3** | **+2 (달성·만점)** | `1→3`, `1→3`, `1→3` (3/3 상향, 만장일치 만점 `3`) | **달성 (+2, 만점 `3/3`)** — `GARDEN_PAPER_BOARD` 크림 종이 정원 판(`1:1`) + 꿀빛 랜턴/오목 소켓 SVG 타일 + `GameOverlay tone="cozy"` + 데스크톱 2컬럼 균형 배치 |
| **Ha** | 첫 10초 (+1) | 1 | **3** | **+2 (초과 달성·만점)** | `2→3`, `1→2`, `1→3` (3/3 상향, 중앙값 만점 `3`) | **초과 달성 (+2, 만점 `3/3`)** — 1줄 GOAL(`"Turn off every garden lantern."`)·미플레이 `Best —`·1행 `44px` HUD·명확한 랜턴 ON/OFF 이중 단서·난이도 3단계·모바일 `Tap`/데스크톱 `Click` 1줄 안내 |
| **Ha** | 읽기 쉬움 (+1) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — WCAG 2.1 DOM 실측 텍스트 `24/24` 0실패(최저 `5.11:1`)·비텍스트 `20/20` 0실패(최저 `4.04:1`), `Lit`/`Moves`/`Par`/`Best —` 구분 및 `Lit <= 3` 세이지 강조 *(점선 테두리 문법 충돌·발광 대비 약화·390 HUD 밀집으로 3점 보류)* |
| **Ha** | 모바일 390 (+1) | 2 | **2** | **0 (반증)** | `2→2`, `2→2`, `2→2` (0/3 상향, 만장일치 `2`) | **반증 (`2→2`, D-1210-07 기록)** — `ux-audit` `small: []`/`noFeedback: []`, `44px` `Play again`/`Try Medium`, 4뷰포트 폴드 클리핑 `0px`, 모바일 `Click`/`Space` `0건`을 달성했으나, `390px` HUD 6요소 과밀·정렬 불균형 및 확인 배너의 보드 1행 차폐(`06.png`)·`360px` Solved 하단 힌트 2줄화(`+15px`)·하단 승리 탭 `overlay-next-link` 관통 버그로 3점 미달 |
| **Hb** | 조작감 (+1) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — `Undo`/같은 판 `Reset`/GF(2) `Hint`/십자(`+`) 5칸 프리뷰, UX #8 2탭 확인, 화살표+`3px focus-visible` outline+수정자/외부 포커스/종료 가드, `650ms` 롱프레스 2중 토글 차단, ARIA `grid`/`row`/`gridcell`·모달 뒤 25셀 `tabIndex=-1`, `Play again`/`Try Medium` `500ms` 가드 PASS *(이중 확인 배너 차폐 및 하단 승리 탭 `overlay-next-link` 관통 버그로 3점 보류)* |
| **Hb** | 손맛 (+1) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 십자 프리뷰·`Lit <= 3` 완료 임박 강조·`★ Perfect · At Par!`/`New best!` 차별화 배지·콘페티 보드 내부 수납(`0px` 이탈)·`reduced-motion` 0고착·`AudioContext` `1/1 close` *(밝은 배경 대비 점등 발광감 약화로 3점 보류)* |
| **Hc** | 난이도 곡선 (+2) | 0 | **2** | **+2 (달성)** | `0→2`, `0→2`, `0→2` (3/3 상향, 만장일치 `2`) | **달성 (+2)** — `Easy`(3~4수)·`Medium`(5~7수)·`Hard`(8~12수) 3단계 세그먼트 + 정확한 GF(2) `Par` 실시간 표시 + `Try Medium`/`Try Hard` 승격 루프 *(난이도 간 `BEST` 공유 누수로 3점 보류)* |
| **Hc** | 다시 하고 싶음 (+1) | 1 | **2** | **+1 (달성)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — `★ Perfect · At Par!`/`Great · +N`/`New best!`/`Streak ×N`·`Try Medium` 승격 유도·`best:lights-out`(`minPositive`)/`stats:lights-out`/`'win'` 비콘 정상 *(난이도별 `BEST` 미분리 및 모바일 플레이 중 `STREAK` 미노출로 3점 보류)* |
| **합계** | **8축 총합** | **8 / 24** | **18 / 24** | **+10** *(가설 +10)* | **각 축 중앙값 `18/24` (개별 `18·17·18` 중앙값 `18/24`, X/Y Before 중앙값 `8/24` Δ `+10`)** | **목표 `≥17/24`·가설 `18/24` 달성 (`첫 10초`·`세계관` 만점 `3/3`, 7축 달성·초과 · `모바일 390` 1축 반증 정직 기록)** |

---

## 4. 승자(After) 3인 공통 잔존 약점 TOP 3 및 1단계 실측 2건 (후속 S-폴리시 PR 대상)

이번 사후 채점은 **통과·확정(`7.37/10.0`, 편차 `0.1` 역대 최소, 페어 Δ `+3.17`, 14연속 3/3 만장일치, 장부 `18/24`)**이며, 독립 블라인드 리뷰어 3명이 공통으로 지적한 잔존 약점 TOP 3과 1단계 실측 2건은 별도 S-폴리시 PR에서 후속 해결 진행 중이다(본 PR은 문서 전용, 코드 수정 0).

1. **중도 `New` 확인 배너의 5×5 보드 1행 차폐 및 우상단 버튼 이중 확인 결함 (`06.png`)**: 진행 중 헤더 `New` 1탭 시 보드 상단 인라인 확인 배너(`Start a fresh puzzle?` / `Cancel` / `Confirm`)가 5×5 보드 1행 전체를 가리면서 동시에 우상단 헤더 버튼도 `Confirm?`으로 바뀌는 이중 확인 상태가 노출된다.
2. **난이도 간 `BEST` 기록 누수 · 데스크톱 `PAR`/`LIT`/단축키 중복 · 모바일 플레이 중 `STREAK` 미노출 (`08.png`, `10~12.png`)**: `Easy`(`Par 4`)에서 기록한 `BEST 4`가 `Medium`(`Par 5`) 전환 후에도 그대로 유지되어 난이도별 최고 기록 의미가 흐려지며(`best:lights-out` 단일 키 제약), 데스크톱에서는 상단 HUD와 우측 카드에 `PAR`·`LIT`가 중복되고 단축키 안내가 우측 카드와 하단 힌트에 이중 표기되는 반면, 모바일 플레이 화면에서는 `STREAK`가 전혀 보이지 않는다.
3. **플랫 벡터 UI 속 3D OS 스피커 이모지 잔존 · 점선 테두리 시각 문법 충돌 · `390px` HUD 6요소 과밀 · 발광 대비 약화 (`01.png`, `04.png`, `08.png`)**: 공용 `GameShell` 헤더의 광택 3D OS 스피커 이모지(`🔊`/`🔇`)가 정원 플랫 벡터 스타일과 충돌하고, 비활성 `Undo`/`Reset` 버튼의 점선 테두리와 활성 `Hint` 셀의 점선 링이 같은 점선 문법을 공유해 시각 신호가 겹치며, `390px` 헤더 6요소(`LIT`/`MOVES`/`PAR`/`BEST`/음소거/`New`)가 조밀하게 배치되고 밝은 크림 배경 대비 점등/소등 타일의 발광 대비가 어두운 판 대비 다소 완화된다.
4. **[1단계 실측 버그] 모바일 승리 마지막 탭(`row 3, col 2`) `overlay-next-link` compat click 관통 이탈 (`winningTapOverlayNextLinkGhostClick`)**: 마지막 승리 탭 직후 동기 마운트된 `GameOverlay`의 하단 `Next:` 링크(`overlay-next-link`)에 trailing compat click이 관통해 `/lights-out → /fence-garden`으로 즉시 이탈하는 실측 버그가 확인됐다(Solved 오픈 직후 `400ms` `pointer-events-none` 차폐 필요).
5. **[1단계 실측 참고] `360×740`·`360×780` Solved 하단 힌트 2줄 줄바꿈 (`+15px`)**: `360px` 폭에서 Solved 상태 하단 힌트 문구가 2줄로 넘어가 `gardenBoard` 높이가 `+15px` 늘어나며(`boardStretchPx: 0px`, 클리핑 `0px` 유지), 별도 S-폴리시 PR에서 함께 정리 진행 중이다.
