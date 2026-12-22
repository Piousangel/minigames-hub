# Nonogram (`nonogram`) PR #937 사후 역순 이중 블라인드 X/Y 채점 및 장부 실측 Δ 확정

> 단계: 사후 검증 문서 전용 PR (게임 코드·엔진·`RULES.md`·`package.json` 변경 **0**) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 리마스터 구현 PR: **PR #937** (`d26f229d7dc6299744655c9d88d28d552138e88c`, `d26f229`)
> After 실측·캡처 기준: **PR #937** (`d26f229`) 포함 `origin/main` head `5bed0e25c2d0c79ffbd73dac59cace95f16f18fa` (`5bed0e25`)
> Before 비교 기준 SHA: **`a1ce56831c0edd7de09830842db1e2fa5a10ac84`** (`a1ce568`, PR #938, [기준 채점 보고서](nonogram-baseline-2026-12-22.md))
> 캡처 경로: `docs/team/quality/captures/nonogram/after-01.png` ~ `after-12.png` (12장) · 계측 로그 `docs/team/quality/captures/nonogram/nonogram-d26f229-after-log.json` (전부 프로덕션 `out/`, `/nonogram?ref=qa`, `/api/**`·`/s/**` 차단)

---

## 1. Before (`a1ce568`) vs After (`d26f229`, PR #937) 실측 비교

프로덕션 정적 빌드(`pnpm build` → `out/`, 325/325 정적 페이지)를 로컬 정적 서버로 띄우고 Before(`a1ce568`)와 동일한 1:1 조건(`360×740`·`390×844` 터치 `dpr=2`, `1440×900` 데스크톱 `dpr=1`, 정상 모션 + `390` `prefers-reduced-motion: reduce`, 고정 시드 `mulberry32(20261222)` · `Date=2026-12-22T12:00:00Z`, `scrollY = 0`, `/nonogram?ref=qa`, `/api/**`·`/s/**` 차단)에서 100% 헤드리스 Playwright로 실측·캡처했다(`360×780` 및 `Medium 7×7` 4뷰포트×3난이도 레이아웃·모달 신장·`loadingBox` CLS 병행 실측). 결정적 12장면의 해상도(`720×1480`·`780×1688`·`1440×900`)·난이도·시점(`00:00`·`00:37`·`00:52`·`01:08`·`02:14`·`01:25`·`02:22`)은 Before 12장(`01.png`~`12.png`)과 1:1로 대응한다.

### 1-1. 레이아웃·터치·조작·대비·색각·접근성·오버레이 쉴드·CLS 실측

| 항목 | Before (`a1ce568`) | After (`d26f229`, PR #937) | 변화·판정 |
|---|---|---|---|
| **정원 종이 판 · 1px 내부 구분선 · 5×5 굵은 기준선** | `GARDEN_PAPER_BOARD` 미편입 다크 네온 남보라 판(`14.06:1`, `#fffaf0` vs `#2e2342`), OS 3D `🔊`/`🔇`, 채움 셀 내부 구분선 및 5×5 기준선(`2.22:1`) 소실, `tone="neon"` 이중 테두리 | **`GARDEN_PAPER_BOARD` 크림 종이 정원 판(`1.08:1`, `#fffaf0` vs `#fff0de`) + `nonogram/garden.ts` 토큰, 플랫 SVG 아이콘 100%, 채움 셀 1px 내부 테두리(`cellFilledInnerEdge`)·`inset-[1.5px/2px]` 여백 + 10×10 5×5 `3px` 최상위 에스프레소 기준선(`#3a2410`), `GameOverlay tone="cozy"`** | **세계관·격자 판독성 전면 해소** |
| **4뷰포트 × 3난이도 1행 `44px` HUD · 폴드 클리핑 · Solved 신장** | `360`/`390`·`1440` Easy 2행 `74px` HUD·2줄 `New Game`, `360×740` Easy 보드 `+9.8px`(가든 카드 `+117.8px`)·`1440×900` Hard 10행 `+20.3px`(카드 `+108.3px`) 폴드 절단, 모달 `New Game` `36.2px` | **4뷰포트(`360×740`·`360×780`·`390×844`·`1440×900`) × 3난이도(`Easy 5×5`·`Medium 7×7`·`Hard 10×10`) 12조합 전원 1행 `44px` HUD(`headerSingleRow44px: true`, `headerStatRows: 1`, `newGameLines: 1`), `overflowX: 0`, `truncatedButtons: []`, 보드/컨트롤/힌트/가든 카드 폴드 클리핑 전부 `0px`(`360×740` Easy 보드 `-161.7px`/컨트롤 `-52.7px`/카드 `-22.7px`, `1440×900` 2컬럼 Hard 보드 `-199.5px`/컨트롤 `-448.6px`), Solved `boardStretchPx: 0px`(11/12조합, `360×740` Hard 서브픽셀 `0.2px`), 전 모달 CTA `44.3~44.4px`** *(단, 모바일 Solved `[data-overlay-panel]` 내부 스크롤 `+68px`/`+69px`/`+26px` 절단 및 `loadingBox.ts` 미갱신 로드 CLS는 1-2·4절 정직 기록)* | **전 4뷰포트 원스크린·1행 44px HUD 달성 (모달 내부 스크롤·로드 CLS 후속 과제)** |
| **`ux-audit` (`390×844` 터치) · 물리 셀 크기** | Easy `smallTotal: 4`(버튼 `32px`)·`noFeedbackCount: 25`, Hard `smallTotal: 104`(버튼 4 + 100칸 `28.3px`)·`noFeedbackCount: 100`, Solved `smallTotal: 29` | **Easy 초기 `smallTotal: 0` · `overflowX: 0` · `noFeedbackCount: 0` · `zoomInputs: []` · `noSelectCallout: 0` (`View picture`도 `0`), 상단 컨트롤·도구·모달 CTA 100% `≥44px`** *(격자 특성상 물리 셀은 `390px` Easy `53.2×53.2px`, Medium `38.3×38.3px`(`smallTotal: 49` 보드 셀만), Hard `26.6×26.6px`(`smallTotal: 100` 보드 셀만, `360px` `26.6×26.6px`), Easy Solved 오버레이 차폐 배경 셀 25건)* | **Easy 컨트롤/피드백 결함 `4/25 → 0/0` 완전 해소** |
| **DOM WCAG 2.1 대비 (`390×844` 7상태) & 색각(CVD)** | 텍스트 **1건 실패**(완료 후 비활성 `Check` `4.46:1`), 비텍스트 **17건 실패**(`1.00~2.75:1`), 오답 순수 빨강 단색(적색맹 `1.85:1`·녹색맹 `2.24:1`, 비색각 표식·`aria-invalid` 0) | **텍스트 `102`건 `0실패`(최솟값 `4.77:1` `overlay-next-game` `"Next:"` `#7a5636` on `#f3d9aa`), 비텍스트 `66`건 `0실패`(최솟값 `4.15:1` `difficulty-active-bg-vs-track` `#b3431f` on `#ecdcb9`; 얇은 셀 선 `4.59:1`, 비활성 도구 테두리 `5.61:1`, 오답 vs 빈칸 `6.02:1`, 채움 vs 빈칸 `8.05:1`, 모달 배경 vs 백드롭 `9.3:1`, 모달 테두리 vs 패널 `8.3:1`), 오답 SVG 대각선 해치+`!` 이중 부호화(`wrongHasNonColorCue: true`, `wrongHasAriaInvalid: true`), 완성 힌트 취소선+`✓`(`doneClueTextDecoration: "line-through"`, `doneClueHasIconOrStrike: true`), CVD 채움/오답 대 빈칸 전 유형 `5.12~8.33:1`** | **WCAG 텍스트 1→0 · 비텍스트 17→0 · 색각 이중 부호화 완전 해소** |
| **키보드·ARIA·우클릭·드래그·팝·보조도구·UX #8·`visibilitychange`·`400ms` 쉴드** | 키보드 `Enter`/`Space` 완전 무반응(`onPointerDown` 전용)·방향키 0·`outline-none` 0px·ARIA `role="row"` 0·우클릭 Fill 오동작·빈 `<span>` 무효 `nono-cell-fill`·데드 `toggleMode` 경고·`Undo`/`Hint`/`Auto-X`/`Pause` 전무·0오답 `Check` 침묵·UX #8 1탭 리셋·`visibilitychange` 미정지 | **ARIA `role="grid"` / `rowRoleCount: 6` / `gridcellRoleCount: 25` / roving `tabIndex`(`tabbableCellCount: 1`), `ArrowRight`→`0,1`(`:focus-visible` `3px solid`), `Space`/`Enter` 토글, `Ctrl+X`/`Mute` 포커스 가드, `F`/`X`/`Z`/`H`/`C`/`P`/`Escape` PASS, 우클릭 Fill모드→`marked` + `Z` Undo→`empty`, 드래그 4칸 `nonogram-drag-badge: "4"` + 단일 스트로크 Undo 전량 복원, `.nono-cell-pop` 실제 채움 `rgb(44, 88, 59)` `nono-pop` 가시, Auto-X 빈칸 `0` 자동 마킹, `Check` 0오답 `"All filled cells look good!"` / 1오답 `"1 cell needs a second look"` 토스트, `Hint` 오답 수정 `"Cleared wrong fill at row 2, col 1"`, UX #8 `New`/난이도 1탭 확인 모달(`filledBefore: 1` 보존)·`Keep playing` 닫힘·2탭 실행, `visibilitychange` 자동 일시정지(`00:01→00:01` 정지→재개 `00:02`, `resumeDeltaSec: 1`, 이중 누적 0), `400ms` 오버레이 `pointer-events-none` 쉴드(`45ms` 차단 `blockedAt44ms: true` → `455ms` 통과 `passedAt450ms: true`), `reduced-motion` 애니메이션 `none`·콘페티 `0px`, 음소거 시 `oscillatorsCreatedOnMutedTap: 0`** | **전 기능·접근성·쉴드·타이머 프로브 전항 PASS** |
| **3난이도 큐레이션 정원 픽셀아트 · 컬러 리빌 · `View picture`** | 무작위 노이즈·2난이도(`5×5`/`10×10`), 클리어 시 블러 모달이 보드 영구 은폐(`View picture` 0) | **`Easy 5×5` · `Medium 7×7` · `Hard 10×10` 3난이도 큐레이션 정원 픽셀아트 24종(유일해 검증), 클리어 컬러 리빌(`MiniArtworkPreview` + 전체 보드 컬러 리빌), `No checks`/`New best!` 배지, `Try Medium`/`Try Hard` 승격 CTA, `View picture`/`Show result` 토글** | **GOAL 그림 공개 약속 및 난이도 계단 해소** |
| **초기 로드 `loadingBox` CLS (`src/lib/games/loadingBox.ts`)** | 구형 높이(`{ m: { a: 419, b: 0.57 }, d: 613, l: 627 }`) | **PR #937에서 `loadingBox.ts` 미갱신 — 초기 로딩 상자(`644~661px` 모바일 / `659px` 데스크톱) 대비 마운트 후 높이(`571~585px` 모바일 / `512~516px` 데스크톱) `-63 ~ -147px` 축소로 `chunkDelayed250ms` 모바일 CLS `0.1015 ~ 0.1091` 발생 (`unthrottled` `0.0012 ~ 0.0077`)** | **1단계 정직 실측 보고 (후속 S-폴리시 최우선 과제)** |

### 1-2. 자연 플레이 3판 실측 (`d26f229`, 프로덕션 `out/`, `/nonogram?ref=qa`, `/api/**`·`/s/**` 차단)

| 판 ID | 뷰포트·입력 | 첫 준비(ms) | 실측 시나리오 | `best:nonogram` / `stats:nonogram` | `/api/hit` 이벤트 | 비-API 콘솔/페이지 오류 | 특수 검증 |
|---|---|---:|---|---|---|---|---|
| `nat-390-g1-touch-easy-solve-reload` | `390×844` 터치 | 348 | `easy-mushroom` 오답 1칸 → `Check`(`wrongCountOnCheck: 1`, `Checks 1`) → 수정·완주 → `View picture`/`Show result` → 리로드 복원 | `{"easy":1}` (리로드 후 `00:01` 복원) / `{"plays":1,"wins":1}` | `pageview, view, next_seen, win, next_show×2, dwell×2, pageview, view` | 0 / 0 | `pictureVisible: true`, `best:nonogram`·`stats:nonogram` 즉시 저장 및 리로드 복원 정상, 새 저장 키 `0` |
| `nat-390-g2-touch-medium-hard-solve` | `390×844` 터치 | 346 | `Medium 7×7`(`medium-watering-can`) 완주 → 오버레이 `Try Hard` CTA → `Hard 10×10`(`hard-rose`) 연속 완주 | `{"medium":0,"hard":0}` / `{"plays":2,"wins":2}` | `pageview, view, win, next_show, next_seen, win, next_show` | 0 / 0 | 3난이도 승격 루프 및 `fieldsMin` 하위 호환 `{medium, hard}` 저장 정상, 새 저장 키 `0` |
| `nat-1440-g3-desktop-easy-solve` | `1440×900` 마우스 | 363 | `easy-tulip` 데스크톱 마우스 클릭 완주 | `{"easy":0}` / `{"plays":1,"wins":1}` | `pageview, view, next_seen, win, next_show` | 0 / 0 | 2컬럼 레이아웃·진행률 카드·완주 저장·비콘 정상, 새 저장 키 `0` |

- **불변 경계 확인**: 자연 플레이 3판 전원 비-API 콘솔·페이지 오류 **0/0**, `firstReadyMs` **`346~363ms`**(Before `602~605ms` 대비 단축), 기존 저장 키(`best:nonogram`, `stats:nonogram`, `recordResult` 줄) 및 공용 `GameShell`/`GameOverlay`·`engine.ts` 기존 계약 불변, 새 비인가 `localStorage` 키 **0개**다.
- **1단계 실측 정직 관찰 (`uxObservations` 4건 — JSON 원본 수치와 1:1 일치, 축소 없음)**:
  1. **`loadingBox.ts` 미갱신 초기 로드 CLS**: PR #937에서 `src/lib/games/loadingBox.ts`의 `nonogram` 수식(`{ m: { a: 419, b: 0.57 }, d: 613, l: 627 }`)이 리마스터된 보드 높이에 맞춰 갱신되지 않아, 초기 로딩 상자 대비 마운트 후 높이가 축소되며 `chunkDelayed250ms` 기준 `360×740` CLS **`0.1037`**(`644→581px`, `-63px`; `unthrottled` `0.0012`, `-73px`), `360×780` CLS **`0.1015`**(`644→581px`, `-63px`; `unthrottled` `0.0029`, `-63px`), `390×844` CLS **`0.1091`**(`661→581px`, `-80px`; `unthrottled` `0.0077`, `-76px`), `1440×900` CLS **`0.007`**(`659→516px`, `-143px`; `unthrottled` `0.0072`, `-147px`)이 발생한다.
  2. **모바일 Solved `[data-overlay-panel]` 내부 스크롤 절단 (`+68px`)**: `boardStretchPx = 0px` 유지를 위해 `max-height: 100%; overflow-y: auto`로 수납했으나, 모바일 `360×740`·`360×780`·`390×844`에서 Easy **`+68px`**(Medium **`+69px`**, Hard **`+26px`**) 내부 스크롤 오버플로가 발생해 하단 `Daily Three` 문구 일부가 반절 잘리고 `Next: Today's Fence Garden` 링크가 스크롤 아래로 가려진다(`1440×900`은 전 난이도 `0px`).
  3. **Solved 비활성 도구 버튼 인라인 스타일 `:disabled` 덮어쓰기**: Solved 상태에서 `nonogram-mode-fill`/`mark`/`autox-toggle`은 `disabled` 속성이 부여되나 인라인 `style` `backgroundColor`(`rgb(44, 88, 59)`)가 `.nono-tool-btn:disabled` CSS 규칙을 덮어써 활성 초록색으로 남아 있는 반면, `Undo`/`Hint`/`Check`는 정상 비활성 회베이지(`rgb(239, 230, 212)`)로 표시되어 시각 불일치가 생긴다.
  4. **`Check` 플로팅 토스트의 보드 상단 열 단서 가림**: `[data-testid="nonogram-toast"]`(`top-2`)가 `Check` 클릭 후 `2.6초` 동안 보드 상단 중앙 열 단서(`columnheader`, `toastOverlapsColClues: true`)와 겹쳐 일부 숫자를 직접 가린다.

### 1-3. 결정적 장면 캡처 12장 (Before `a1ce568` `01.png`~`12.png`와 1:1 대응)

| 번호 (`01`~`12`) | 파일 (`docs/team/quality/captures/nonogram/after-*.png`) | 뷰포트 (PNG 픽셀) | 바이트 (청크) | 보드 (`w×h` · 폴드) · 헤더 · 셀 | 장면 요약 (`scrollY=0`, `overflowX=0`, `headerStatRows=1`, `newGameLines=1`) |
|---:|---|---|---:|---|---|
| `01` | `after-01.png` (`360-easy-initial`) | `360×740` (`720×1480`) | `110,851` (`IHDR/IDAT/IEND`) | `324×322` (`-161.7px`) · `344×44` · `53.2×53.2` | 소형 모바일 첫 화면 (`easy-sun`, `00:00`, 정원 종이 판·1행 `44px` HUD·3난이도·6도구·1줄 힌트 전부 1화면 완결, 카드 `-22.7px`) |
| `02` | `after-02.png` (`390-easy-initial`) | `390×844` (`780×1688`) | `170,541` (`IHDR/IDAT/IEND`) | `324×322` (`-265.7px`) · `374×44` · `53.2×53.2` | 모바일 390 첫 화면 (`easy-sun`, `00:00`, 크림 정원 판 `1.08:1`·플랫 SVG·`ux-audit small: 0`, 카드 `-126.7px`) |
| `03` | `after-03.png` (`390-easy-fill-clue-done`) | `390×844` (`780×1688`) | `174,148` (`IHDR/IDAT/IEND`) | `324×322` (`-265.7px`) · `374×44` · `53.2×53.2` | 모바일 390 채우기 진행 (`00:37`, 1px 내부 구분선·완성 행/열 취소선+`✓`·Auto-X 자동 `×` 마킹) |
| `04` | `after-04.png` (`390-easy-mark-x`) | `390×844` (`780×1688`) | `176,434` (`IHDR/IDAT/IEND`) | `324×322` (`-265.7px`) · `374×44` · `53.2×53.2` | 모바일 390 Mark 모드 (`00:52`, `Mark` 활성·커스텀 SVG `×` 배치·동기화 1줄 안내) |
| `05` | `after-05.png` (`390-easy-wrong-check`) | `390×844` (`780×1688`) | `185,031` (`IHDR/IDAT/IEND`) | `324×322` (`-265.7px`) · `374×44` · `53.2×53.2` | 모바일 390 오답 Check (`01:08`, `Checks 1`, 색각 대응 대각선 해치+`!` 오답 셀·`"2 cells need a second look"` 토스트 — 상단 열 단서 겹침은 4절 참고) |
| `06` | `after-06.png` (`390-hard-10x10-initial`) | `390×844` (`780×1688`) | `181,308` (`IHDR/IDAT/IEND`) | `324×314.1` (`-273.6px`) · `374×44` · `26.6×26.6` | 모바일 390 Hard 10×10 초기 (`hard-lantern`, `00:00`, 3난이도 세그먼트·`3px` 5×5 에스프레소 굵은 기준선, 카드 `-134.6px`) |
| `07` | `after-07.png` (`390-hard-10x10-midplay`) | `390×844` (`780×1688`) | `202,459` (`IHDR/IDAT/IEND`) | `324×314.1` (`-273.6px`) · `374×44` · `26.6×26.6` | 모바일 390 Hard 10×10 중반 (`02:14`, `Checks 1`, 채움 블록 위 1px 내부선+`3px` 5×5 기준선 선명·색각 오답 표식·토스트) |
| `08` | `after-08.png` (`390-easy-solved`) | `390×844` (`780×1688`) | `233,357` (`IHDR/IDAT/IEND`) | `324×322` (`boardStretchPx: 0px`) · `374×44` · `53.2×53.2` | 모바일 390 `Garden Sun revealed!` 승리 모달 (`01:25`, `cozy` 카드·`MiniArtworkPreview`·`No checks`/`New best!`·`Play again`/`Try Medium`/`View picture` — 내부 스크롤 `+68px`은 4절 참고) |
| `09` | `after-09.png` (`390-easy-solved-view-picture-reduced`) | `390×844` (`780×1688`) | `173,869` (`IHDR/IDAT/IEND`) | `324×322` (`-265.7px`) · `374×44` · `53.2×53.2` | 모바일 390 `prefers-reduced-motion: reduce` + `View picture` 전체 보드 컬러 픽셀아트 리빌 (`01:25`, `Garden Sun` 컬러 공개·`Show result`/`Play again` 바·콘페티 `0px`) |
| `10` | `after-10.png` (`1440-easy-initial`) | `1440×900` (`1440×900`) | `111,896` (`IHDR/IDAT/IEND`) | `406×404` (`-191.6px`) · `736×44` · `69.6×69.6` | 데스크톱 첫 화면 (`easy-sun`, `00:00`, 좌측 보드+우측 난이도/도구/진행률/단축키 2컬럼 균형 배치, 카드 `-162.6px`) |
| `11` | `after-11.png` (`1440-hard-play-kbd-focus`) | `1440×900` (`1440×900`) | `128,003` (`IHDR/IDAT/IEND`) | `406×396.1` (`-199.5px`) · `736×44` · `34.8×34.8` | 데스크톱 Hard 10×10 중반 (`02:22`, `Checks 1`, 10행 폴드 절단 `+20.3px → -199.5px` 완전 해소, 셀 `(4,4)` `:focus-visible` `3px` 포커스 링+크로스헤어 실증) |
| `12` | `after-12.png` (`1440-easy-solved`) | `1440×900` (`1440×900`) | `147,474` (`IHDR/IDAT/IEND`) | `406×404` (`boardStretchPx: 0px`) · `736×44` · `69.6×69.6` | 데스크톱 `Garden Sun revealed!` 승리 모달 (`01:25`, 내부 스크롤 `0px`·`Daily Three`/`Next` 전부 가시·우측 진행률 `17 / 17 filled`) |

---

## 2. 역순 이중 블라인드 X/Y 3인 확정 집계 (D-1210-07 정본 · 17연속 3/3 만장일치)

작성·구현 세션과 분리된 **신규 독립 블라인드 리뷰어 3명**에게 중립 파일명(`01.png`~`12.png`)·PNG 메타 청크 0(`IHDR`/`IDAT`/`IEND`만 유지)·동일 `mtime`(`2026-12-22T00:00:00.000Z`)·12/12 해상도 일치 및 12/12 SHA-256 대칭 교차 일치(`bundle-ab/X === bundle-ba/Y`, `bundle-ab/Y === bundle-ba/X`) 검증을 거친 순서반전 X/Y 번들(`ng-xy-blind-1222`: `bundle-ab` `X=Before, Y=After` / `bundle-ba` `X=After, Y=Before`)만 전달해 단독 비교 채점한 결과다.

| 리뷰어 | 번들(순서) | 원본 승자 | After (/10) | Before (/10) | 페어 Δ (/10) | After 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | Before 8축 (`첫·조·손·읽·난·다·모·세` = 합/24) | 8축 Δ |
|---|---|---|---:|---:|---:|---|---|---:|
| `ng-xy-1-1222` | `bundle-ab` (X=Before `a1ce568`, Y=After `d26f229`) | **Y (After)** | **7.4** | 3.4 | **+4.0** | `3 · 2 · 2 · 2 · 2 · 2 · 2 · 3` = **18** | `1 · 1 · 0 · 0 · 1 · 1 · 1 · 0` = **5** | **+13** |
| `ng-xy-2-1222` | `bundle-ba` (X=After `d26f229`, Y=Before `a1ce568` · 역순) | **X (After)** | **7.3** | 3.4 | **+3.9** | `2 · 3 · 2 · 2 · 2 · 2 · 2 · 3` = **18** | `1 · 1 · 1 · 1 · 1 · 1 · 1 · 0` = **7** | **+11** |
| `ng-xy-3-1222` | `bundle-ab` (X=Before `a1ce568`, Y=After `d26f229`) | **Y (After)** | **7.3** | 3.8 | **+3.5** | `2 · 2 · 2 · 2 · 2 · 2 · 2 · 3` = **17** | `1 · 1 · 1 · 1 · 1 · 1 · 1 · 0` = **7** | **+10** |
| **확정 집계** | **순서반전 포함 3/3 만장일치 (17연속 3/3 만장일치)** | **3/3 After 승** | **평균 7.33** *(편차 0.1 ≤ 2.0 · 역대 최소 편차 타이)* | **평균 3.53** *(편차 0.4 ≤ 2.0)* | **+3.80** *(기준 단독 3.97 대비 +3.36)* | **각 축 중앙값 합계 17 / 24** (`2·2·2·2·2·2·2·3` · 개별 합계 `18·18·17`) | **각 축 중앙값 합계 7 / 24** (`1·1·1·1·1·1·1·0` · 개별 합계 `5·7·7`) | **+10 (개별 +13·+11·+10)** |

- **산술 교차 검산**:
  - After 평균: `(7.4 + 7.3 + 7.3) / 3 = 22.0 / 3 = 7.33 / 10.0` (편차 `7.4 - 7.3 = 0.1 ≤ 2.0` — Lights Out `7.37`과 공동 역대 최소 편차)
  - Before 평균: `(3.4 + 3.4 + 3.8) / 3 = 10.6 / 3 = 3.53 / 10.0` (편차 `3.8 - 3.4 = 0.4 ≤ 2.0`)
  - 페어 평균 Δ: `(4.0 + 3.9 + 3.5) / 3 = 11.4 / 3 = +3.80` (`7.33 - 3.53 = +3.80`, PR #938 기준 단독 `3.97` 대비 `7.33 - 3.97 = +3.36`)
- **D-1210-07 판정**: **통과 확정** — 역순(`bundle-ba`) 포함 **3/3 만장일치 After(PR #937) 승(17연속 3/3 만장일치)**, After 평균 **`7.33 / 10.0`**이 같은 회차 Before 평균(**`3.53 / 10.0`**, 페어 Δ **`+3.80`**) 및 기준 채점 단독 전 점수(**`3.97 / 10.0`**, Δ **`+3.36`**)를 모두 목표 개선폭(`Δ ≥ +2.5`) 이상으로 크게 초과했으며, 3인 편차는 **`0.1`**로 역대 최소 타이이다.
- **목표 대조 정직 기록**: 사전 Ha·Hb·Hc 목표 `18 / 24` (`≥ 7.5 / 10`) 대비 개별 리뷰어 2/3명(`ng-xy-1-1222` `18/24`, `ng-xy-2-1222` `18/24`)은 `18/24`에 도달했으나, 각 축 중앙값 합계는 **`17 / 24`**(`-1점`, 평균 `7.33/10`)에 머물렀다(`ng-xy-1`이 `첫 10초` `3`, `ng-xy-2`가 `조작감` `3`을 부여했으나 각 축 중앙값은 `2`). 그 직접 원인이 4절의 **3/3 만장일치 잔존 약점 TOP 3**(Check 토스트의 열 단서 가림, 모바일 390px 승리 모달 `+68px` 잘림·`No checks` 중복, 3단 열 `✓` 상단 잘림 등)이며, 즉시 후속 S-폴리시 PR로 연계한다.

---

## 3. 사전 가설 (`Ha · Hb · Hc`) 실측 Δ 비교 및 장부 갱신 (`7 / 24 → 17 / 24`)

> **총괄 및 산술 정합**: 장부 8축은 **각 축 중앙값 `[2, 2, 2, 2, 2, 2, 2, 3]` = 합계 `17 / 24`**(`세계관` 만장일치 만점 **`3/3`**, `0→3` `+3`)로 확정해 기존 기준 장부(PR #938, `a1ce568`) **`7 / 24`**(`[1, 1, 1, 1, 1, 1, 1, 0]`) 대비 **장부 실제 Δ `+10`**(사전 가설 **Δ `+11`**, `18/24` 목표 대비 `-1점` · X/Y Before 중앙값 `7/24` 대비 **Δ `+10`**)을 산술 100% 일치시킨다. X/Y 페어 기준으로는 **8개 가설 축 전원 3/3 만장일치 상향(반증 축 0건)**했으며, 장부 축별로는 `세계관` 초과 달성(`+3` vs `+2`, `+1`)이 `읽기 쉬움`(`+1` vs `+2`, `-1`)과 `난이도 곡선`(`+1` vs `+2`, `-1`)의 3점 보류분 `-2` 중 `+1`을 상쇄해 순차이 `-1`(`17/24`)을 기록했다.

| 가설 | 대상 축 (사전 가설) | 기준 장부 (PR #938) | 사후 장부 (PR #937) | 장부 실측 Δ | 블라인드 페어 3인 (Before → After) | 판정 및 근거 |
|---|---|---:|---:|---:|---|---|
| **Ha** | 세계관 (+2) | 0 | **3** | **+3 (초과 달성·만장일치 만점)** | `0→3`, `0→3`, `0→3` (3/3 상향, 만장일치 만점 `3`) | **초과 달성 (+3, 만점 `3/3`)** — `GARDEN_PAPER_BOARD` 크림 종이 정원 판(`1.08:1`) + 정원 픽셀아트 컬러 리빌 + 플랫 SVG + `GameOverlay tone="cozy"` + `1440×900` 2컬럼 배치 |
| **Ha** | 읽기 쉬움 (+2) | 1 | **2** | **+1 (부분 달성 · 목표 +2 보류)** | `0→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **부분 달성 (+1)** — DOM WCAG 텍스트 `102`건(`4.77:1+`)·비텍스트 `66`건(`4.15:1+`) `0실패`, 1px 내부 구분선+`3px` 5×5 기준선, 색각 오답 해치+`!`+`aria-invalid`, 완성 힌트 취소선+`✓`로 3/3 상향했으나, **Check 토스트의 열 단서 가림 및 3단 열 `✓` 상단 클리핑**으로 `3`점 보류 |
| **Ha** | 첫 10초 (+1) | 1 | **2** | **+1** | `1→3`, `1→2`, `1→2` (3/3 상향, 중앙값 `2`) | **달성 (+1)** — 첫 준비 `346~363ms`, 1행 `44px` HUD, 전 4뷰포트 `0px` 폴드 클리핑, 3난이도 및 도구 즉각 인지 *(초심자 1줄 규칙 팁·`loadingBox` 초기 로드 CLS 보강 여지로 `3`점 보류)* |
| **Ha** | 모바일 390 (+1) | 1 | **2** | **+1** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — `360×740`·`360×780`·`390×844` 보드/컨트롤 폴드 클리핑 `0px`, `overflowX: 0`, `ux-audit` Easy `small: 0`/`noFeedback: 0`, 1행 `44px` HUD, `boardStretchPx: 0px` *(모바일 Solved `+68px` 모달 스크롤 잘림·로드 CLS `0.1015~0.1091`로 `3`점 보류)* |
| **Hb** | 조작감 (+1) | 1 | **2** | **+1** | `1→2`, `1→3`, `1→2` (3/3 상향, 중앙값 `2`) | **달성 (+1)** — 완전 키보드(`Arrow*`/`Space`/`Enter`/`F`/`X`/`Z`/`H`/`C`/`P`/`Escape`+수정자/포커스 가드+`:focus-visible` `3px`), ARIA `role="grid"`/`row`/`gridcell`/roving `tabIndex`, 우클릭 X마크, 드래그 카운터 `"4"`, `Undo`/`Hint`/`Auto-X`/`Pause`, UX #8 2탭 확인 모달, `visibilitychange` 자동 정지, `400ms` 쉴드(`45ms` 차단/`455ms` 통과) 전항 PASS |
| **Hb** | 손맛 (+1) | 1 | **2** | **+1** | `0→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 실제 채움 셀 `nono-pop` 복구, Auto-X·개별 힌트 취소선·Check/Hint 토스트, 클리어 컬러 픽셀아트 리빌, `reduced-motion` 애니메이션 `none`·콘페티 `0px`, 음소거 `oscillators: 0` *(Check 토스트 열 단서 가림·Solved 비활성 버튼 색상 잔류로 `3`점 보류)* |
| **Hc** | 난이도 곡선 (+2) | 1 | **2** | **+1 (부분 달성 · 목표 +2 보류)** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **부분 달성 (+1)** — `Easy 5×5` / `Medium 7×7` / `Hard 10×10` 3단계 큐레이션 정원 픽셀아트 24종 + `Try Medium`/`Try Hard` 승격 루프로 3/3 상향했으나, 모바일 진행률 바 부재·초심자 규칙 팁 부재로 `3`점 보류 |
| **Hc** | 다시 하고 싶음 (+1) | 1 | **2** | **+1** | `1→2`, `1→2`, `1→2` (3/3 상향, 만장일치 `2`) | **달성 (+1)** — 컬러 픽셀아트 리빌 + `View picture`/`Show result` 복기 토글, `No checks`/`New best!` 배지, `Try Medium`/`Try Hard` 승격 CTA, `best:nonogram`/`stats:nonogram`/`'win'` 비콘 정상 *(모바일 모달 하단 `Daily Three`/`Next` 잘림·`No checks`/`No checks used` 문구 중복으로 `3`점 보류)* |
| **합계** | **8축 총합** | **7 / 24** | **17 / 24** | **+10** *(가설 +11)* | **각 축 중앙값 `17/24` (개별 `18·18·17`, X/Y Before 중앙값 `7/24` Δ `+10`)** | **8축 전원 3/3 만장일치 상향 · 반증 0건 · `세계관` 만점 `3/3` (`0→3`) · 목표 `18/24` 대비 `-1점` (후속 S-폴리시로 즉시 보강)** |

---

## 4. 승자(After) 3/3 만장일치 잔존 약점 TOP 3 및 1단계 실측 4건 (후속 S-폴리시 PR 직결)

이번 사후 채점은 **통과·확정(`7.33/10.0`, 페어 Δ `+3.80`, 편차 `0.1` 역대 최소 타이, 17연속 3/3 만장일치, 장부 `7→17/24` `+10`)**이며, 8축 중앙값이 사전 목표 `18/24`보다 1점 낮은 `17/24`에 머문 직접 원인인 3/3 만장일치 잔존 약점 TOP 3과 1단계 실측 4건은 즉시 후속 소규모(S) 폴리시 PR에서 해결한다(본 PR은 문서 전용, 코드 수정 0).

### 4-1. 3/3 만장일치 승자 잔존 약점 TOP 3

1. **`Check` 오류 토스트(`2 cells need a second look`)의 보드 상단 열 단서 직접 가림 (`after-05.png`, `after-07.png`, `after-11.png`)**: 플로팅 토스트(`top-2`)가 보드 상단 중앙 열 단서(5×5 1열·10×10 2~7열, `toastOverlapsColClues: true`) 위에 2.6초간 직접 겹쳐 핵심 숫자 단서 판독을 방해한다.
2. **모바일 `390px` 승리 모달 하단 오버플로(`+68px`)로 `Daily Three` 문구 반절 잘림 및 `Next: Today's Fence Garden` CTA 소실 + `No checks` / `No checks used` 문구 중복 (`after-08.png`, `after-12.png`)**: 모바일 `360/390`에서 `[data-overlay-panel]` 내부 스크롤 오버플로(`Easy +68px`, `Medium +69px`, `Hard +26px`) 때문에 하단 `Daily Three` 문구가 반절 잘리고 `Next` 링크가 스크롤 아래로 사라지며, 상단 `No checks` 배지와 본문 `No checks used` 문구가 의미를 중복 전달한다.
3. **3단 열 단서 상단 완료 체크(`✓`) 테두리 클리핑 · Solved 시 하단 `Fill`/`Mark`/`Auto-X` 인라인 스타일의 `:disabled` 덮어쓰기 · 모바일 진행률 바/활성 행·열 터치 가이드/초심자 1줄 규칙 팁 부재 (`after-01.png`, `after-06.png`, `after-07.png`, `after-09.png`)**: 3단 열 단서 칸에서 완료 체크(`✓`)가 상단 테두리에 밀착·클리핑되고, Solved 시 인라인 `style`이 `.nono-tool-btn:disabled`를 덮어써 `Fill`/`Auto-X ON`이 활성 초록색으로 잔류하며, 모바일에서 진행률 바·터치 행/열 가이드·초심자 1줄 규칙 팁이 보강될 여지가 있다.

### 4-2. 1단계 실측 정직 기록 (`uxObservations` 4건 요약)

1. **`src/lib/games/loadingBox.ts` `nonogram` 수식 미갱신 → 모바일 `chunkDelayed250ms` CLS `0.1015 ~ 0.1091`**: 초기 로딩 상자(`644~661px` 모바일 / `659px` 데스크톱) 대비 마운트 후 높이(`571~585px` 모바일 / `512~516px` 데스크톱)가 `-63 ~ -147px` 축소(`360×740` `0.1037`, `360×780` `0.1015`, `390×844` `0.1091`, `1440×900` `0.007`).
2. **모바일 Solved `[data-overlay-panel]` 내부 스크롤 `+68px` 절단**: `360×740`·`360×780`·`390×844` Easy `+68px` (Medium `+69px`, Hard `+26px`).
3. **Solved 비활성 도구 버튼 인라인 스타일 `:disabled` 덮어쓰기**: `nonogram-mode-fill`/`mark`/`autox-toggle` `rgb(44, 88, 59)` 유지 vs `Undo`/`Hint`/`Check` `rgb(239, 230, 212)`.
4. **`Check` 플로팅 토스트 상단 열 단서 2.6초 가림**: `toastOverlapsColClues: true`.
