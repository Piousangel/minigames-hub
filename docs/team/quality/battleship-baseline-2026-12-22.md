# Sea Battle (`battleship`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`d26f229d7dc6299744655c9d88d28d552138e88c`** (`d26f229`, 측정 시점 `origin/main` head)
> 캡처 경로: `docs/team/quality/captures/battleship/battleship-d26f229-before-{360x740,390,1440}-*.png` (12장) · 계측 로그 `docs/team/quality/captures/battleship/battleship-d26f229-before-log.json`

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-23.md`)**: `battleship`은 `12-20` **14위(`1명/1건`)**, `12-21` **14위(`1명/1건`)**, `12-22` **13위(`1명/1건`)**, `12-23` **14위(`1명/1건`)**를 기록했으며, 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 미점검 순위표 대상 집합에서 자동 제외된다.
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 지표(`2026-12-23`) 상위 10 표 미등재(14일 누적 `1명/1건`).
- **기준값 판정**: `view 1`, `n = 1 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측·저장 확인 (정상)**: `src/components/games/GameBattleship.tsx:128-140`에서 게임 종료 시 `resolvedRef` 1회 게이팅으로 `persist(next)`(`best:battleship` `{w,l}` JSON, `src/lib/leaderboard.ts:106` `WINS_JSON_GAMES`, `src/lib/auth/mergeRules.ts:59` `fieldsMax`) 및 `recordResult(storageKey.replace(/^best:/, ''), { won })`(`:137`)를 호출해 `stats:battleship` 및 `/api/hit` `'win'`/`'lose'` 비콘을 정상 송신한다(`src/lib/games/gameMeta.ts:147` 비-endless 규약 적합, `src/lib/gameStats.ts:72-84`).

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성 프로브 요약 (`d26f229`, 프로덕션 `out/`)

- **자연 플레이 3판** (헤드리스 Chromium, 프로덕션 정적 `out/` 서버, DOM `aria-label` 기반 자연 탐색/표적 플레이):

| 판 번호 | 뷰포트·난이도 | 첫 준비(ms) | 턴 수 | 승자 | `best:battleship` 저장 | 비-API 콘솔/페이지 오류 | 특수 검증 |
|---:|---|---:|---:|---|---|---|---|
| 1 | `390×844` 터치 · `normal` | 345 | 44 | `cpu` | `{"w":0,"l":1}` | 0 / 0 *(차단 `/api/hit` 4건 제외)* | 종료 모달 `battleship-result-lose` 정상 표시·하단 **`+34px` 뷰포트 이탈**, `Rematch` 클릭 시 적 격자 100칸 정상 초기화(`rematchClearedShots: true`) |
| 2 | `390×844` 터치 · `easy` (`Rematch`) | 0 *(연속)* | 46 | `player` | `{"w":1,"l":1}` | 0 / 0 *(차단 `/api/hit` 6건 제외)* | `Rematch` 연전에서 `w:0→1` 정상 누적, 승패 영구 저장 정상 |
| 3 | `1440×900` 데스크톱 · `hard` | 343 | 32 | `cpu` | `{"w":0,"l":1}` | 0 / 0 *(차단 `/api/hit` 4건 제외)* | 종료 모달 `battleship-result-lose` 하단 **`+52px` 뷰포트 이탈**(`Next` CTA 화면 밖 절단) |

  > ※ 별도 검증 프로브에서 `/api/hit`을 `204`로 응답 시 앱 콘솔 오류 **0건**(`204 ERRORS: []`)을 확인했으며, 자연 플레이 중 집계된 `net::ERR_FAILED`(4·6·4건)는 테스트 하네스의 `/api/hit` `route.abort()`에 따른 네트워크 차단 노이즈다.

- **배치·조작·키보드·접근성·모션·오디오 프로브 (`390×844` 터치 + `1440×900` 데스크톱)**:
  - **함선 배치 (`390×844`)**: 초기 자동 배치 17칸(`5/5`) → `Clear` 0칸(`Start Battle` 비활성) → `Rotate` (`Horizontal`→`Vertical`) → 수동 2척 배치(9칸) → 격자 밖 `(8,4)` 거부(`outOfBoundsRejected: true`) → 중복 `(0,0)` 거부(`overlapRejected: true`) → 5척 수동 완료(17칸, `Start Battle` 활성) → `Auto-place` 17칸 재무작위화 정상. **결함**: ① 개별 함선 클릭/드래그 재배치 불가(`Clear`로 전체 삭제 필요, `individualShipRelocateWithoutClearSupported: false`), ② 터치·키보드 배치 프리뷰 미지원(`touchOrKeyboardPlacementPreviewSupported: false`) 및 터치 탭 후 `onPointerEnter` 잔류로 배치된 함선 위에 빨간 오류 프리뷰가 고정되어 선체를 가림(`03.png`), ③ `R` 회전 단축키 미지원(`rKeyShortcutWorks: false`).
  - **키보드·ARIA·가드**: ① 두 10×10 격자(`role="grid"`) 모두 `<button role="gridcell">`를 직계 자식으로 배치해 **`role="row"` 래퍼 누락**(`missingRowWrappers: 2`), ② 화살표 키 격자 탐색 미지원(`arrowKeyGridNavWorks: false`, 적 격자 순차 Tab 정지점 `100`개), ③ 플레이어 사격 직후 CPU 턴(`thinking`) 동안 적 격자 전체가 `disabled`로 전환되면서 **키보드 포커스가 `document.body`로 소실**(`focusLostWhenCpuTurnDisablesCells: true`), ④ 시각 좌표 라벨(`A–J`, `1–10`) 전면 부재(`hasVisualCoordLabels: false`), ⑤ 전투 중 상단 `New Fleet` 클릭 시 확인 없이 즉시 배치 화면으로 초기화(**UX #8 실패**, `midGameResetHasConfirmGuard: false`), ⑥ 전투 중 난이도 토글 변경 시 판 초기화 없이 `difficultyRef`만 무음 갱신(`midGameDifficultySwitchResetsGame: false`).
  - **AI 로직 검증 (`src/lib/games/battleship/engine.ts`)**: `easy`는 미사격 칸 균일 무작위(`:508-511`, 평균 ~95발), `normal`은 체커보드 패리티 탐색 + 직교 인접 + 2발 공선 연장 추적(`:517-537`, 평균 ~52.4발), `hard`는 생존 함선 길이 기반 확률밀도 격자(`100 * coversActive` 가중) + 순수 탐색 패리티 게이트(`:440-505, 544-551`, 평균 ~46.3발)로 미타격 함선 위치를 엿보지 않는 순수·결정론적 엔진이다(`engine.test.ts` 44/44 통과).
  - **`prefers-reduced-motion: reduce`**: CPU 응답 지연은 정상 `684ms` → 모션 줄이기 `267ms`로 단축 확인(`CPU_DELAY=660`, `CPU_DELAY_REDUCED=240`). **결함**: `GameBattleship.tsx:94, 308`이 `useReducedMotion()`의 반응형 `reduced` 상태 대신 `reducedRef.current`를 렌더 중 직접 읽어 OS 동적 전환 시 리렌더가 누락되고, 인라인 `<style>{BS_STYLE}</style>`(`:50-69, 378`)에 `@media (prefers-reduced-motion: reduce)` CSS 폴백이 빠져 무한 `bs-sunk` 펄스 방어가 취약하다.
  - **`AudioContext` / `useGameSound`**: `useGameSound()`(`:93`)에서 `warm`/`useIdleWarm`을 연결하지 않아 클릭 전 `0`개 → 첫 클릭 시 동기 생성 `1`개(`usesIdleWarm: false`). 음소거 토글은 `localStorage['minigames:muted']="1"`로 정상 영구 저장.

- **결정적 장면 캡처 12장** (`docs/team/quality/captures/battleship/`, `scrollY = 0`):

| 블라인드 | 파일명 | 뷰포트 (PNG 해상도) | 보드·격자 폴드 상태 | HUD·모달 실측 | 장면 설명 |
|---|---|---|---|---|---|
| `01.png` | `battleship-d26f229-before-360x740-1first.png` | `360×740` (`720×1480`) | 아군 격자 하단 **`107px` 절단** (`67.5%` 가시) | 헤더 `328×74` (**2행**) · `Clear` 2행 래핑 · 칸 `30.2×30.2` | 소형 모바일 초기 배치 (HUD 2행, `Easy/Normal/Hard` `28px`, `Clear` 외톨이 2행, 아군 보드 하단 3행 절단) |
| `02.png` | `battleship-d26f229-before-390-1first.png` | `390×844` (`780×1688`) | 아군 격자 `0px` 절단 (`100%` 가시) | 헤더 `358×74` (**2행**) · 칸 `33.2×33.2` | 모바일 390 초기 자동 배치 (다크 퍼플 슬랩 단절, `🎲`/`⚓`/`🔊` OS 이모지, 좌표·함선 도크 부재) |
| `03.png` | `battleship-d26f229-before-390-2manual-place.png` | `390×844` (`780×1688`) | 아군 격자 `0px` 절단 (`2/5 placed`) | `Rotate: Vertical` · `Start` 비활성 | 모바일 390 `Clear`→`Rotate(V)`→수동 2척 배치 (터치 탭 후 `onPointerEnter` 잔류로 `A1~C1` 붉은 프리뷰가 선체를 덮음) |
| `04.png` | `battleship-d26f229-before-390-3battle-start.png` | `390×844` (`780×1688`) | 적 격자 `100%` · 아군 격자 **`281px` 절단** (`21.6%` 가시) | 헤더 `358×74` · `New Fleet` `58×52` (**2줄**) | 모바일 390 전투 진입 (`YOUR FLEET` 78.4%가 폴드 아래 잘림, `New Fleet` 2줄 래핑) |
| `05.png` | `battleship-d26f229-before-390-4midgame-hitmiss.png` | `390×844` (`780×1688`) | 적 격자 `100%` · 아군 격자 `21.6%` 가시 | `ENEMY WATERS` `5 ships left` | 모바일 390 중반 전투 (`8.3px` 저존재감 빗나감 점 + `11.2px` OS `🔥` 이모지 명중) |
| `06.png` | `battleship-d26f229-before-390-5cpu-turn.png` | `390×844` (`780×1688`) | 적 격자 비활성 · 아군 격자 `21.6%` 가시 | 상단 붉은 플래시 `Your Destroyer was sunk!` | 모바일 390 CPU 턴 진행 (`YOUR FLEET` 78.4% 절단 상태로 피격 위치 파악 불가) |
| `07.png` | `battleship-d26f229-before-390-6sunk-flash.png` | `390×844` (`780×1688`) | 적 격자 `100%` · 아군 격자 `21.6%` 가시 | 상단 녹색 플래시 `You sank the Battleship!` | 모바일 390 적 함선 침몰 (`11.2px` `💥` 4칸, 선체 실루엣·5척 함종별 트래커 부재) |
| `08.png` | `battleship-d26f229-before-390-7ux8-reset.png` | `390×844` (`780×1688`) | 배치 화면 즉시 복귀 | 헤더 `Reset` · `Hard` 활성 | 모바일 390 전투 중 `New Fleet` 1탭 직후 (UX #8 확인 없이 즉시 초기화) |
| `09.png` | `battleship-d26f229-before-390-8gameover.png` | `390×844` (`780×1688`) | `battleship-board` `784px` 중앙 모달 | 모달 `top:588..bottom:878` (**하단 `+34px` 절단**) | 모바일 390 종료 모달 (`Fleet destroyed`, 하단 `Next` 버튼 절단, 명중률·턴 수·적 함선 공개 부재) |
| `10.png` | `battleship-d26f229-before-1440-1first.png` | `1440×900` (`1440×900`) | 아군 격자 **`15px` 절단** (`96.6%` 가시) | 헤더 `448×74` (**2행**) · 칸 `42.2×42.2` | 데스크톱 초기 배치 (`max-w-md` 좁은 1열 + 좌우 광활한 다크 공백 + 하단 15px 잘림) |
| `11.png` | `battleship-d26f229-before-1440-2battle-focus.png` | `1440×900` (`1440×900`) | 적 격자 `100%` · 아군 격자 **`399px` 절단** (`10.8%` 가시) | 시안 키보드 포커스 링(`A6`) · `New Fleet` `76×52` | 데스크톱 중반 전투 (1440px 폭에서 두 격자를 수직 적층해 아군 보드 89.2% 절단) |
| `12.png` | `battleship-d26f229-before-1440-3gameover.png` | `1440×900` (`1440×900`) | `battleship-board` `964px` 중앙 모달 | 모달 `top:682..bottom:952` (**하단 `+52px` 절단**) | 데스크톱 종료 모달 (`Fleet destroyed`, `Next` CTA 완전 화면 밖 절단, 전투 요약 통계 전무) |

- **레이아웃·폴드·터치·대비 실측 (`d26f229`)**:
  - **4뷰포트 폴드·HUD·`overflowX` (`overflowX = 0` 전 뷰포트)**:
    - `360×740`: 배치 헤더 `328×74`(2행) · 아군 격자 하단 **`107px` 절단**(`67.5%` 가시, 칸 `30.2px`) / 전투 헤더 `328×74` · `New Fleet` `58×52` · 아군 격자 **`325px` 절단**(`1.1%` 가시).
    - `360×780`: 배치 헤더 `328×74`(2행) · 아군 격자 **`67px` 절단**(`79.7%` 가시) / 전투 아군 격자 **`285px` 절단**(`13.3%` 가시).
    - `390×844`: 배치 헤더 `358×74`(2행) · 아군 격자 `0px` 절단(`100%` 가시, 칸 `33.2px`) / 전투 헤더 `358×74` · `New Fleet` `58×52` · 아군 격자 **`281px` 절단**(`21.6%` 가시).
    - `1440×900`: 배치 헤더 `448×74`(2행) · 아군 격자 **`15px` 절단**(`96.6%` 가시, 칸 `42.2px`) / 전투 헤더 `448×74` · `New Fleet` `76×52` · 아군 격자 **`399px` 절단**(`10.8%` 가시).
  - **모달 `boardStretchPx` 및 뷰포트 이탈**: `390×844`·`1440×900` 모두 `gardenBoardStretchPx = 0px`, `battleshipBoardStretchPx = 0px`(`offsetParent: div[data-testid="battleship-board"]`, `coversShellHeader: false`). 그러나 수직 적층된 보드(`784px` / `964px`) 중앙 정렬 탓에 모달 하단이 뷰포트 밖으로 **`+34px`(390×844) / `+52px`(1440×900) 절단**된다.
  - **`ux-audit` (`390×844` 터치)**:
    - 배치: `smallTotal = 103` (격자 `100`개 `33×33px` + 비격자 `3`개: `easy` `52×28`, `normal` `69×28`, `hard` `53×28`), `overflowX = 0`, `noFeedback = 0`, `zoomInputs = []`, `touchNone = []`.
    - 전투: `smallTotal = 203` (적·아군 격자 `200`개 `33×33px` + 난이도 `3`개 `28px`), `overflowX = 0`, `noFeedback = 0`.
  - **DOM WCAG 2.1 대비 실측 (텍스트 0건 실패 / 비텍스트 9/11건 실패)**:
    - **텍스트**: 배치 `390`/`1440` `54`건 0실패(전체 최저 `Goal` `5.11:1`, 보드 최저 `Your Fleet` `6.96:1`), 전투 `390` `53`건 0실패(보드 최저 `You sank the Battleship!` `5.31:1`), 종료 모달 `390`/`1440` `58`건 0실패(보드 최저 `Your Carrier/Battleship was sunk!` `6.11:1`).
    - **비텍스트 (`< 3.0:1`, 배치 `5/6` 실패 · 전투/종료 `9/11` 실패, 최솟값 `1.00:1`)**:
      1. `difficulty-group-vs-board` `#2e2342`/`#2e2342` = **`1.00:1`** (FAIL)
      2. `player-empty-cell-vs-grid` `#161c31`/`#0e0f25` = **`1.12:1`** (FAIL)
      3. `enemy-unfired-cell-vs-grid` `#0d1f37`/`#0e0f25` = **`1.14:1`** (FAIL)
      4. `enemy-miss-cell-vs-grid` `#171f34`/`#0e0f25` = **`1.15:1`** (FAIL)
      5. `enemy-sunk-cell-vs-grid` `#49313e`/`#0b0d27` = **`1.63:1`** (FAIL)
      6. `player-grid-border-vs-board` `#484e5e`/`#241c4a` = **`1.88:1`** (FAIL)
      7. `enemy-grid-border-vs-board` `#4b577a`/`#2e2342` = **`2.06:1`** (FAIL)
      8. `player-ship-vs-empty-water` `#49556f`/`#161c31` = **`2.25:1`** (침몰 후 `1.67:1`, FAIL)
      9. `player-ship-cell-vs-grid` `#49556f`/`#0e0f25` = **`2.53:1`** (침몰 후 `1.86:1`, FAIL)
      *(통과: `enemy-miss-dot-vs-miss-cell` `3.78:1`, `difficulty-active-btn-vs-group` `7.92:1`)*
  - **색각·형태 구분 실측**: 미사격(빈 칸 `oklab 0.1`), 빗나감(`8.3×8.3px` 소형 원), 명중(`11.2px` OS 이모지 `🔥`), 침몰(`11.2px` OS 이모지 `💥` + `bs-sunk` 무한 펄스), 아군 함선(독립 정사각 베벨, 인접 함선 이음/분리선 없음). 침몰 함선 실루엣 공개·5척 함종별 생존 목록 모두 부재.

- **핵심 코드 줄 번호 (`nl -ba`, `d26f229` 기준) 및 자동 게이트**:
  - 저장·병합·계측: `GameRenderer.tsx:314-315` (`storageKey="best:battleship"`), `GameBattleship.tsx:108-119` (`persist`), `:128-140` (`resolve` + `recordResult` `:137`), `:277-294` (초기 로드), `src/lib/leaderboard.ts:106` (`WINS_JSON_GAMES.battleship: 'w'`), `src/lib/auth/mergeRules.ts:59` (`battleship: 'fieldsMax'`), `src/lib/gameStats.ts:72-84`, `src/lib/games/gameMeta.ts:147`.
  - UI·레이아웃·접근성 결함 지점: `GameBattleship.tsx:40-42` (`CPU_DELAY=660`, `CPU_DELAY_REDUCED=240`, `FLASH_MS=1700`), `:50-69` (`BS_STYLE` `@media (prefers-reduced-motion: reduce)` 누락), `:93-94` (`useGameSound` `warm` 미사용 · `reducedRef`만 구독), `:185-200` (CPU 턴 타이머), `:223-242` (`rotate`·`tryPlaceAt` 개별 재배치 불가), `:260-268` (`newSetup` UX #8 확인 가드 부재), `:308` (`const reduced = reducedRef.current`), `:332-347` (`difficultyToggle` `28px` 높이·`bg-surface`), `:368-378` (`GameShell` `compactHeader` 미사용·`maxWidthClassName="max-w-md"`), `:381-395` (`flash` 알림), `:397` (`battleship-board` 수직 `flex-col`), `:419-458` (`Enemy Waters` `role="row"` 누락·비활성 시 포커스 소실·좌표 없음), `:463-526` (`Your Fleet` `role="row"` 누락·`onPointerEnter` 잔류·인접 함선 뭉침), `:528-540` (`GameOverlay` 기본 `tone="neon"`·`compact`/`keepSeat`/`quietNext` 미사용), `:571-593` (`FireMark` `8.3px` 점 + `11.2px` `🔥`/`💥`), `:595-634` (`PlacementControls` `🎲`/`⚓`·`360px` `Clear` 2행 래핑); `GameShell.tsx:166-214`, `gardenRollout.ts:23, 194-234`, `objectives.ts:84`, `loadingBox.ts:106`.
  - 엔진 (`src/lib/games/battleship/engine.ts`): `:27` (`SIZE=10`), `:55-64` (`FLEET` 5척 17칸), `:170-185` (`placeShip`·`fleetComplete`), `:192-222` (`randomFleet`), `:291-333` (`fire` 불변/불법 `===` no-op), `:440-505` (`densityGrid`·`bestDensityCell`), `:508-511` (`easyMove`), `:517-537` (`normalMove`), `:544-551` (`hardMove`), `:558-563` (`aiMove`).
  - 카피 대조: `registry.ts:2426-2452`, `gameIntros.ts:171`, `collections.ts:230`, `objectives.ts:84` 모두 10×10·5척 17칸·선공·인접 허용·3난이도 규칙과 일치.
  - 자동 게이트 (`d26f229`): `vitest` `src/lib/games/battleship/engine.test.ts` **44/44 통과** *(단 `GameBattleship.test.tsx` 부재)*, `node scripts/checks/consistency.mjs --strict` **게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽**, `e2e/smoke.spec.ts:1400-1402`는 보드 가시성 1줄만 검증.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`bs-blind-1-1222`, `bs-blind-2-1222`, `bs-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들, PNG `IHDR/IDAT/IEND`만 유지·`mtime 2026-12-22T00:00:00.000Z` 통일)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫 10초 | 조작감 | 손맛 | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `bs-blind-1-1222` | **3.2** | 출시 불가 | 1 | 1 | 1 | 1 | 1 | 1 | 0 | 1 | 7 |
| `bs-blind-2-1222` | **2.8** | 출시 불가 | 1 | 1 | 0 | 1 | 1 | 1 | 0 | 0 | 5 |
| `bs-blind-3-1222` | **2.8** | 출시 불가 | 1 | 1 | 0 | 1 | 1 | 1 | 0 | 0 | 5 |
| **집계** | **평균 2.93** · **편차 0.4 ≤ 2.0 (3/3 전원 출시 불가)** | **출시 불가** | **중앙값 1** | **중앙값 1** | **중앙값 0** | **중앙값 1** | **중앙값 1** | **중앙값 1** | **중앙값 0** | **중앙값 0** | **중앙값 합 5** |

- **3인 공통 치명 결함 TOP 5**:
  1. **[치명] 전 해상도 아군 보드(`YOUR FLEET`) 80~90% 잘림 및 배치 보드 하단 절단 (데스크톱 1열 수직 적층 실패)**: `max-w-md` 1열 수직 적층으로 모바일(`360×740` 98.9%·`390×844` 78.4%)뿐 아니라 1440px 데스크톱에서도 `YOUR FLEET` 89.2%(399px)가 폴드 아래 잘리며, 배치 보드도 `360×740`(107px)·`1440×900`(15px)에서 하단 절단(`01`/`04`/`05`/`06`/`07`/`10`/`11.png`).
  2. **[치명] 게임 종료 모달(`Fleet destroyed`) 전 해상도 하단 절단 및 전투 요약·적 함선 공개 부재**: `09.png`(`+34px` 절단)·`12.png`(`+52px` 절단) 모두 하단 `Next` 버튼과 텍스트가 화면 밖으로 잘리며, 종료 시 명중률·턴 수·미발견 적 함선 위치 공개 및 보드 복기 토글이 전무.
  3. **[치명] `A–J`/`1–10` 좌표 · 5척 함종별 생존/격침 목록 · 수동 배치 함선 도크/고스트 프리뷰 전면 누락 및 인접 회색 블록 뭉침**: 격자 좌표 라벨과 5척 함대 트래커가 없어 전술 추론이 불가능하고, 수동 배치 시 함선 도크/프리뷰 없이 터치 잔류 오류가 발생하며, 인접한 아군 함선들이 무개성 회색 정사각 블록으로 뭉침(`01`~`07`/`10`/`11.png`).
  4. **[치명] `Clear`·`New Fleet` 2줄 줄바꿈 · 토스트 CLS · `GOAL` 잔여 `"· ☝️"`**: 전 뷰포트 2행 HUD(`74px`), `360px` `Clear` 외톨이 2행, 전투 중 `New Fleet` 2줄 래핑(`58×52px`), 플래시 슬롯/배치 컨트롤 전환 시 수직 시프트, GOAL 배너의 `"· ☝️"` 잔여 표기(`01`~`12.png`).
  5. **[치명] 다크 퍼플 포털 단절(세계관/포털통일 0/3) · OS 이모지 8종 남발 · 명중(`🔥`)/침몰(`💥`)/토스트 색각 저대비(시각완성 0/3, 모바일 390 0/3)**: 크림 정원 포털 속에 구형 다크 퍼플 보드가 떠 있고, OS 이모지(`🎲`/`⚓`/`🔥`/`💥`/`🔊`/`☝️`/`📅`/`👉` 등) 혼용과 비텍스트 WCAG 9/11건 실패(최저 `1.00:1`)로 시인성·색각 안전성 붕괴.

---

## 4. 장부 8항목 기준 채점 — 총합 `5 / 24`

> ※ 장부 8항목 `[1, 1, 0, 1, 1, 1, 0, 0]` = 총합 **`5 / 24`**는 3인 블라인드 각 축 중앙값(`[1, 1, 0, 1, 1, 1, 0, 0]`) 및 개별 합계(`7·5·5`, 중앙값 `5`)와 **100% 일치**한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`d26f229`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `343~345ms`·자동 배치 1탭 전투 진입은 빠르나, 전 뷰포트 2행 `74px` HUD·`360×740` 아군 보드 `107px` 절단·`Clear` 2행 래핑·좌표/함대 도크 부재·GOAL `"· ☝️"`가 첫인상을 깎음 (블라인드 전원 `1`). |
| 2. 조작감 | **1** | 클릭 배치·회전·자동 배치·사격은 동작하나, `ux-audit` 390 `small` 배치 `103`건/전투 `203`건(`Easy/Normal/Hard` `28px` 포함), 개별 함선 재배치 불가, 터치 `onPointerEnter` 붉은 프리뷰 잔류(`03.png`), 화살표 키/`R` 미지원, CPU 턴 포커스 `body` 소실, UX #8 `New Fleet` 무확인 초기화 (블라인드 전원 `1`). |
| 3. 손맛 | **0** | **`0/3` (중앙값 `0`)**: 명중/침몰이 `11.2px` OS `🔥`/`💥` 이모지에 의존하고, 피격 대상인 아군 보드가 80~90% 폴드 아래 잘려 적 공격 연출을 볼 수 없으며, `useIdleWarm` 누락·`reducedRef` 비반응형 참조·`BS_STYLE` reduced-motion CSS 폴백 누락 (블라인드 `1·0·0`). |
| 4. 읽기 쉬움 | **1** | 텍스트 대비는 0건 실패(최저 `5.11:1`)이나 **비텍스트 WCAG 1.4.11 9/11건 실패**(최저 `1.00:1` 난이도 그룹, `1.12~1.15:1` 격자 칸, `2.25:1` 함선 vs 물). `A–J`/`1–10` 좌표·5척 함종별 생존/격침 트래커·침몰 선체 실루엣·인접 선체 구분선 전면 부재 (블라인드 전원 `1`). |
| 5. 난이도 곡선 | **1** | 순수 엔진 AI 3단계(`Easy` 무작위 ~95발 / `Normal` 패리티+선형 추적 ~52.4발 / `Hard` 확률밀도+패리티 ~46.3발, `vitest` 44/44 통과)는 우수하나, 전투 중 난이도 무음 변경 허용·난이도별 전술 차이와 잔여 함대 정보 노출이 부족 (블라인드 전원 `1`). |
| 6. 다시 하고 싶음 | **1** | `best:battleship` `{w,l}` 누적·`Rematch` 즉시 재전·`recordResult` 연동은 정상이나, 종료 모달 하단 절단(`+34/+52px`)으로 `Next` CTA 소실, 명중률·턴 수·미발견 적 함선 공개·보드 복기 토글 부재 (블라인드 전원 `1`). |
| 7. 모바일 390 | **0** | **3인 만장일치 `0/3`**: `overflowX = 0`이나 전투 시 아군 보드 `78.4%`(`281px`, `360×740` `98.9%`/`325px`) 절단, `360×740` 배치 `107px` 절단, `New Fleet` 2줄(`58×52px`), 종료 모달 `+34px` 절단, 난이도 `28px`·격자 `33px` 등 `small` `203`건 (블라인드 `0·0·0`). |
| 8. 세계관 | **0** | **중앙값 `0/3`**: `GARDEN_PAPER_BOARD` 미편입 구형 다크 퍼플 보드가 크림 정원 포털과 전면 단절되고, OS 이모지 8종·무개성 회색 사각 함선·`GameOverlay tone="neon"`으로 정원 해도 세계관 부재 (블라인드 `1·0·0`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, `5 → 18 / 24`, 저장 키·공용 셸·엔진 계약 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:battleship` `{w,l}` JSON, `leaderboard.ts:106`, `mergeRules.ts:59`), `recordResult` 호출 줄(`GameBattleship.tsx:137` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/battleship/engine.ts`의 기존 export 및 `engine.test.ts` 44건 계약, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 계약에는 파괴적 변경이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] 크림 양피지+딥 오션 클래식 정원 해도 테마(`GARDEN_PAPER_BOARD`) · 데스크톱 좌우 2열 & 모바일 원스크린 `0px` 잘림 · 1행 `44px` 고정 HUD(`CLS 0`) · OS 이모지 전량 플랫 SVG 교체 & WCAG 0실패**
   - **코드 근거**: `gardenRollout.ts:23, 194-234` (다크 퍼플 단절), `GameBattleship.tsx:332-347, 368-397, 419-526, 571-634` (`max-w-md` 수직 적층 78~99% 절단, 2행 `74px` HUD·`28px` 난이도·2줄 `New Fleet`·`360px` `Clear` 2행, 비텍스트 WCAG 9/11건 실패, `11.2px` `🔥`/`💥`·`🎲`/`⚓` OS 이모지).
   - **수정 내용**: ① `battleship`을 `GARDEN_PAPER_BOARD` 크림 양피지 정원 판으로 편입하고 `src/lib/games/battleship/garden.ts` 클래식 정원 해도 팔레트(크림 양피지 틀 + 딥 오션 격자, 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1` WCAG **0실패**) 적용, ② **데스크톱(`1440×900`) 적·아군 좌우 2열 병렬 배치** 및 **모바일(`360×740`/`360×780`/`390×844`) 적 보드 메인 + 아군 컴팩트 미니맵/탭 전환**으로 전 뷰포트 원스크린 **`0px` 폴드 절단** 달성, ③ `GameShell compactHeader` + `newGameVariant="ghost"`로 **1행 `44px` 고정 HUD** + 고정 높이 알림 슬롯(**`CLS 0`**) + 전 비격자 버튼 `≥44px`(난이도 3버튼 포함), ④ 보드·컨트롤 내 OS 이모지 전량 제거 및 플랫 SVG + 색각 안전 빗나감(×/물결 원)·명중(다이아/불꽃 표식)·침몰(해골/X선체 윤곽) 이중 부호화.
   - **사전 가설 Ha**: `세계관` **+3** (`0 → 3`) · `모바일 390` **+2** (`0 → 2`) · `읽기 쉬움` **+2** (`1 → 3`) · `첫 10초` **+1** (`1 → 2`).

2. **[Hb] `A–J`/`1–10` 좌표 · 5척 함종별 생존/격침 트래커 · 배치 도크/고스트 프리뷰 · 연결 선체 SVG · ARIA `grid`/`row`/화살표 키/CPU 턴 포커스 유지 · UX #8 확인 · `400ms` 쉴드 · 모션/오디오 정비**
   - **코드 근거**: `GameBattleship.tsx:50-69, 93-94, 223-242, 260-268, 308, 419-525` (`role="row"` 누락, 화살표 키·`R` 미지원, CPU 턴 포커스 `body` 소실, 좌표/트래커/도크·연결 선체 부재, 터치 `onPointerEnter` 붉은 프리뷰 잔류, UX #8 `New Fleet` 무확인, `reducedRef`/`BS_STYLE` reduced-motion·`useIdleWarm` 누락).
   - **수정 내용**: ① 두 격자에 `A–J`·`1–10` 시각 좌표 헤더, 5척 함종별(`Carrier 5`~`Destroyer 2`) 생존/격침 트래커, 수동 배치 함선 도크(개별 선택·재배치·고스트 프리뷰, 터치 잔류 방지), 인접 배치해도 구분되는 **연결 선체 SVG**(함수·선체·함미 윤곽 + 침몰 시 적 선체 공개), ② `role="grid"` → `role="row"` → `role="gridcell"` 정식 ARIA 계층 + 화살표 키 로빙 `tabIndex` + `R` 회전 단축키 + CPU 턴 중 `aria-disabled` 유지로 **키보드 포커스 유지**(비활성 포커스 `body` 소실 0), ③ 진행 중 `New Fleet` **UX #8 2탭 확인** 및 종료 모달 직후 **`400ms` 관통 방어 쉴드**, ④ `useReducedMotion()` 반응형 `reduced` 구독 + `@media (prefers-reduced-motion: reduce)` CSS 폴백 + `useIdleWarm(warm)` 적용.
   - **사전 가설 Hb**: `손맛` **+2** (`0 → 2`) · `조작감` **+1** (`1 → 2`).

3. **[Hc] 뷰포트 내 `0px` 절단 종료 모달(`GameOverlay tone="cozy" compact keepSeat quietNext`) · 명중률/턴 수/미발견 적 함선 공개 · `View board` 복기 토글 · 난이도별 전술 코칭**
   - **코드 근거**: `GameBattleship.tsx:397, 528-540` (종료 모달 하단 `+34px`/`+52px` 뷰포트 이탈, `Next` CTA 절단, 전투 요약 통계 및 미발견 적 함선 공개 부재, 전투 중 난이도 무음 변경).
   - **수정 내용**: ① 종료 모달을 적/메인 뷰포트 프레임 기준 `GameOverlay tone="cozy" compact keepSeat quietNext`로 수납해 4뷰포트 모두 **`0px` 절단 및 `boardStretchPx === 0px`** 달성, ② 종료 화면에 **명중률(%)·총 턴 수(발사 수)·잔여 아군/적 함선 요약** 표시 + 패배 시 **미발견 적 함선 전체 공개** + **`View board` / `Show result`**(및 `Escape`) 복기 토글 제공, ③ 난이도 전환 가드 및 난이도별 벤치마크(`Normal ~52발`, `Hard ~46발`) 코칭으로 재도전 동기 강화.
   - **사전 가설 Hc**: `난이도 곡선` **+1** (`1 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+13** (장부 **`5 → 18 / 24`** `[2, 2, 2, 3, 2, 2, 2, 3]`, 관문 목표 **`5 → 18 / 24`**; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`2.93 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.5 / 10`**, 개선폭 **`Δ ≥ +3.5`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `battleship` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·`recordResult`·기존 엔진 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:battleship` `{w,l}` JSON, `leaderboard.ts:106`, `mergeRules.ts:59`), `recordResult` 호출 줄(`GameBattleship.tsx:137` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/battleship/engine.ts` 기존 export 및 `engine.test.ts` 44건 호환, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 테스트 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트 테스트 신규 작성 및 2방향 오답 검사 선행 (`src/components/games/GameBattleship.test.tsx`)**:
   - 현재 부재한 `GameBattleship.test.tsx`를 선행 작성해 기존 계약(배치·전투·`best:battleship`/`stats:battleship` 저장·`Rematch`)을 유지하면서 새 단언(데스크톱 좌우 2열·모바일 미니맵/탭 원스크린, `A–J`/`1–10` 좌표·5척 함대 트래커·배치 도크/연결 선체 SVG, OS 이모지 0·색각 이중 부호화, ARIA `grid`/`row`/화살표 키/`R` 단축키/CPU 턴 포커스 유지, UX #8 `New Fleet` 2탭·`400ms` 오버레이 쉴드, 종료 명중률/턴 수/미발견 적 함선 공개/`View board`, 1행 `44px` HUD·고정 알림 슬롯 `CLS 0`, 반응형 `reduced-motion`·`useIdleWarm`)이 main 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/checks/consistency.mjs --strict` 모순 0건, `battleship/engine.test.ts`·`GameBattleship.test.tsx`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts` 통과 확인, UI·문구가 바뀐 `/battleship` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` 크림 양피지+딥 오션 클래식 정원 해도 테마 전 상태 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`(WCAG **0실패**) + 4뷰포트(`360×740`/`360×780`/`390×844`/`1440×900`) 1행 `44px` 고정 HUD(`CLS 0`)·`0px` 폴드/모달 절단·`boardStretchPx === 0px` + `ux-audit` 390 비격자 `small: []`·`noFeedback: []`·`overflowX: 0` + `reduced-motion` 준수·`AudioContext` 0누수 + 머지 후 사후 3인 역순 이중 블라인드 `≥ 7.5 / 10` (`Δ ≥ +3.5`) · 장부 `5/24 → 18/24` 관문 검증.
