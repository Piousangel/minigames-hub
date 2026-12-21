# Sliding Puzzle (`sliding-puzzle`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`9ea31a3032f9e3ed958c47408801504718d1c027`** (`9ea31a3`, 측정 시점 `origin/main` head)
> 캡처 경로: `docs/team/quality/captures/sliding-puzzle/sliding-puzzle-9ea31a3-before-{360,390,1440}-*.png` (12장) · 계측 로그 `sliding-puzzle-9ea31a3-before-log.json` (전부 `?ref=qa`, `/api/**` 차단)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-22.md`)**: `sliding-puzzle`은 `12-20` 41위(`1명/1건`), `12-21` 42위(`1명/1건`), `12-22` 43위(`1명/1건`)로 관측됐으며, 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 3일 지표(`2026-12-20~22.md`) 모두 상위 10 표 밖(최저 표시 `2 view`, 결과 이벤트 미관측).
- **기준값 판정**: `n < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측 확인 (누락 발견)**: `src/components/games/GameSliding.tsx`는 `@/lib/gameStats`를 import하지 않으며 **`recordResult`도 `recordFinish`도 호출하지 않는다**. `src/lib/games/gameMeta.ts:73`에서 `sliding-puzzle`은 `endless: true`가 아닌 완성(승리)형 게임이므로, `src/lib/gameStats.consistency.test.ts` 규약상 완료 시 `recordResult('sliding-puzzle', { won: true })`가 호출되어야 `stats:sliding-puzzle` 누적 및 `win` 분석 비콘(`sendHit`)이 기록된다. 현재는 양쪽 모두 미호출이라 자연 5판 완료 후에도 `localStorage['stats:sliding-puzzle'] === null`이며 완료율 분자를 관측할 수 없다.

---

## 2. 실측 환경 및 Playwright 5판 플레이·엔진 프로브 요약 (`9ea31a3`, 프로덕션 `out/`)

- **자연 플레이 5판** (`Math.random`·정상 모션 그대로, `/sliding-puzzle?ref=qa`, `/api/**` 차단):

| 판 ID | 뷰포트·입력 | 첫 준비(ms) | 이동 수 | 클리어·16조각 | 오버레이 지연(ms) | `best:sliding-puzzle` 저장 | `stats:sliding-puzzle` | 비-API 콘솔/페이지 오류 | 긴 프레임(>50ms) 로드/플레이 · maxPlayMs | 특수 검증 |
|---|---|---:|---:|---|---:|---|---|---|---|---|
| `nat-390-g1-tap-solve` | `390×844` 터치 | 427 | 86 | 성공 (`New best!`) | 1301 | `"86"` (PLAIN NUMBER) | `null` | 0 / 0 *(차단 `/api/**` 6건 제외)* | 1(66.6ms) / 0 · 10.4ms | 승리 후 New Game 리셋 정상 |
| `nat-390-g2-tap-blocked-solve` | `390×844` 터치 | 369 | 102 | 성공 (`New best!`) | 1293 | `"102"` (PLAIN NUMBER) | `null` | 0 / 0 | 0(32.9ms) / 0 · 10.4ms | 비인접 타일 14 탭: `fx=nudge`, `soilPulsed=1`, `moves=0` 유지 |
| `nat-390-g3-tap-mid-reset` | `390×844` 터치 | 353 | 88 | 성공 (`New best!`) | 1296 | `"88"` (PLAIN NUMBER) | `null` | 0 / 0 | 0(16.6ms) / 0 · 10.4ms | **UX #8 실패**: `Moves 12`에서 `New Game` 1탭 → 확인 없이 `Moves 0` |
| `nat-1440-g4-keys-solve` | `1440×900` 키보드 | 383 | 110 | 성공 (`New best!`) | 1297 | `"110"` (PLAIN NUMBER) | `null` | 0 / 0 | 0(16.7ms) / 0 · 10.4ms | 화살표 키 110수 완주·리셋 정상 |
| `nat-1440-g5-click-solve` | `1440×900` 클릭 | 370 | 88 | 성공 (`New best!`) | 1304 | `"88"` (PLAIN NUMBER) | `null` | 0 / 0 | 0(25.3ms) / 0 · 10.4ms | 마우스 클릭 88수 완주·리셋 정상 |

- **결정적 장면 캡처 12장** (`-det`, `mulberry32(20261222)` 고정 시드·정상 모션·`scrollY = 0`):

| 파일 접미사 | 폭 | 장면 설명 |
|---|---|---|
| `360-1first` | `360×740` | 소형 모바일 최초 진입 첫 화면 (`Moves 0 / Best 0`, 셔플된 초기 판) |
| `360-2play-det` | `360×740` | 소형 모바일 진행 중 (`Moves 27`, 1행 1~4 제자리 채색 vs 나머지 연필 스케치) |
| `390-1first` | `390×844` | 모바일 터치 최초 진입 첫 화면 (`Moves 0 / Best 0`) |
| `390-2play-det` | `390×844` | 모바일 진행 중 (`Moves 27`, 1행 1~4 제자리 채색 vs 나머지 연필 스케치) |
| `390-3win-newbest-det` | `390×844` | 모바일 승리 오버레이 — 첫 클리어 신기록 (`Moves 80`, `New best!`) |
| `390-4win-belowbest-det` | `390×844` | 모바일 승리 오버레이 — 기존 `Best 42` 미달 (`Moves 80`, `Best 42 — 38 moves to beat`) |
| `390-5solved-art-det` | `390×844` | 모바일 완성 16조각 정원 일러스트 지연 공개 순간 (1000ms 오버레이 전) |
| `1440-1first` | `1440×900` | 데스크톱 최초 진입 첫 화면 (`Moves 0 / Best 0`) |
| `1440-2play-det` | `1440×900` | 데스크톱 진행 중 (`Moves 27`, 1행 1~4 제자리 채색 vs 나머지 연필 스케치) |
| `1440-3win-newbest-det` | `1440×900` | 데스크톱 승리 오버레이 — 첫 클리어 신기록 (`Moves 80`, `New best!`) |
| `1440-4win-belowbest-det` | `1440×900` | 데스크톱 승리 오버레이 — 기존 `Best 42` 미달 (`Moves 80`) |
| `1440-5solved-art-det` | `1440×900` | 데스크톱 완성 16조각 정원 일러스트 지연 공개 순간 (1000ms 오버레이 전) |

- **레이아웃·터치·대비·UX 실측 (`9ea31a3`)**:
  - **가로 넘침·말줄임**: 360·390·1440 플레이·결과 전 장면 `overflowX = 0`, `truncated = []`.
  - **첫 화면 좌표 (`360×740` / `390×844` / `1440×900`)**:
    - 헤더 (`y..bottom`, `w×h`): `360` `225.5..269.5` (`328×44`) · `390` `205.5..249.5` (`358×44`) · `1440` `217.4..261.4` (`400×44`). `Mute` `44×44`, `New Game` `94.7×44` (초기 1줄).
    - 보드 (`y..bottom`, `w×h`, 타일 `cell`): `360` `281.5..609.5` (`328×328`, 타일 `72×72`) · `390` `261.5..619.5` (`358×358`, 타일 `79.5×79.5`) · `1440` `273.4..673.4` (`400×400`, 타일 `90×90`).
    - 힌트 (`y..bottom`, `h`): `360` `621.5..661.5` (`≤ 740`) · `390` `631.5..671.5` (`≤ 844`) · `1440` `685.4..725.4` (`≤ 900`). 전 해상도 첫 화면 수용.
    - 승리 오버레이 패널 (`y..bottom`, `w×h`): `360` `289.5..545.5` (`312×256`) · `390` `269.5..505.5` (`338×236`) · `1440` `281.4..517.4` (`338×236`). 안정화 후 측정 시 보드 높이 변화 `deltaPx = 0`, 뷰포트 이탈 0.
  - **360px 3자리 이동 수 헤더 점프 (`GameSliding.tsx:235-244`, `compactHeader` 미사용)**: `Moves 104 / Best 42` 시 `360×740`에서 헤더 높이가 **`44px → 76px` (`+32px` 레이아웃 시프트)**로 늘어나고 `New Game` 버튼이 2줄(`52px`)로 접힘(`390`·`1440`은 `44px` 유지). 또한 `360×740` 상단 `GOAL` 배지가 `15. · 👆` 고아 줄바꿈 발생.
  - **터치 타깃 (`node scripts/ux-audit.mjs` 390×844 터치)**:
    - `small: []` (44px 미달 0), `zoomInputs: []`, `overflowX: 0`, `touchNone: []`.
    - **`noFeedback` 15/15 타일 버튼 전체 검출** (출력 상한 12건 절단: `Tile 1`..`Tile 12` — `GameSliding.tsx:296` `<button>` 요소 자체(`:305`)에 `active:`/`btn-press`/`hover:`/`transition` 클래스 부재; `hover:brightness-[1.03]`만 안쪽 `<div>`:319에 존재).
  - **UX #8 (진행 중 초기화 확인)**: `Moves 12` 진행 중 상단 `New Game` 1탭(`GameSliding.tsx:92-102, 240`) 시 확인 없이 즉시 `Moves 0`으로 초기화됨. 게다가 상단 `New Game`이 주 accent 톤(`newGameVariant` 기본 `'accent'`)이며 승리 오버레이의 `New Game`과 중복 노출됨.
  - **표시·문구·입력 결함**:
    - 첫 방문 미클리어 상태에서 최소 이동 수 기록이 **`Best 0`**으로 표시됨(`GameSliding.tsx:47, 238`).
    - 모바일 360·390에서도 데스크톱 문구 `"Click a tile next to the gap — or use arrow keys — to slide it. Order 1–15 to win."` 노출(`GameSliding.tsx:209`), 스와이프·WASD 미지원.
    - 승리 오버레이가 완성 일러스트 상단 3행(~75%)을 덮으며 `View picture` 토글이 없고, 오버레이 전 16조각 공개 화면에서도 1~15 숫자 배지·두꺼운 격자·미해결 GOAL이 그대로 남음.
  - **모션 줄이기 (`prefers-reduced-motion: reduce`, `390×844`)**: 비인접 탭 `data-fx=0`, `soilPulsed=0`, 완성 시 16번째 모서리 조각 표시, 오버레이 지연 `284ms`로 정상 동작.
  - **대비 실측 (WCAG 2.1, 종이 정원 판 `#fffaf0` 기준)**:
    - 타일 숫자(`#3a2410`) vs 배지(`#fffaf0`/`#e8f5d6`) **`12.82~14.02:1`**, 제자리 타일 vs 빈칸 흙 **`9.25:1`** · vs 나무 틀 **`5.02:1`**, 미배치 타일 vs 흙 **`7.92:1`** · vs 나무 틀 **`4.30:1`**, 나무 틀 vs 종이 판 **`5.15:1`**, `Moves` 값/라벨 vs pill **`5.14:1` / `5.98:1`**, 힌트 vs 종이 판 **`6.28:1`** (전부 통과).
    - 승리 오버레이(cozy 그라디언트 `#fff3dc`..`#f3d9aa` 최악값): `Solved!` **`7.40:1`**, `Finished in N moves` **`4.77:1`**, `New best!` **`4.59:1`**, `Next:` 버튼 **`9.59:1`**, **`overlay-goal-hint` (`#a0561b` vs `#f3d9aa`) `3.99:1` (< 4.5:1 미달, 공용 `GameOverlay.tsx:169`)**.
- **엔진·셔플 200시드 프로브** (`src/lib/games/sliding/engine.ts`, `mulberry32(20261222 + seed * 7919)`):
  - 유효 순열(`0..15`): **200/200 (100%)** · 고유 보드: **200/200**
  - 가해성(`isSolvable`): **200/200 (100%)** · 초기 이미 완성(`isSolved`): **0/200 (0%)**
  - 맨해튼 거리 합: `min 24 · p10 30 · p25 32 · p50 36 · mean 35.83 · p75 40 · p90 42 · max 48` (`< 20`: `0/200`)
  - 역전 수(`inversions`): `min 22 · p10 38 · p25 43 · p50 51 · mean 50.77 · p75 58 · p90 66 · max 81`
  - 시작 시 제자리 타일 수: `min 0 · p50 1 · mean 1.07 · p90 2 · max 4` (`≥ 5`: `0/200`)
  - 구조 메모: `steps = 200`(짝수)으로 인덱스 15에서 시작해 빈칸이 200/200 짝수 패리티 칸(`(r+c)%2 === 0`)에만 위치(실플레이 무해).
- **코드 핵심 줄 번호 및 `registry.ts` 일치 여부**:
  - 저장: `GameRenderer.tsx:167` (`storageKey="best:sliding-puzzle"`), `GameSliding.tsx:106` 읽기, `:113-116`(`:115`) PLAIN NUMBER 쓰기(`minPositive`, `mergeRules.ts:42`, 리더보드 미등록 `hasLeaderboard === false`).
  - 규칙·입력: `engine.ts:1-2` (`SIZE = 4` 고정, 타이머 없음), `:97-117` (`inversions`/`isSolvable`), `:126-151` (`newGame` 200스텝 비역행 셔플), `GameSliding.tsx:37-42, 192-204` (화살표 키 전용), `:296, 304` (인접 타일 탭/클릭), `gardenRollout.ts:54, 205` (배치 `b`, `GARDEN_PAPER_BOARD` — PR #838 카드 827 2차 선반영).
  - `registry.ts:385-414` · `gameIntros.ts:31-32` · `objectives.ts:10` · `gameMeta.ts:73` ↔ 실제 코드 **모순 0건**.
- **자동 게이트 현황 (`9ea31a3`)**:
  - `e2e/garden-frame.spec.ts` `[b] sliding-puzzle`: **통과** (390·1440 글자 대비 및 광고 150px 간격).
  - `node scripts/checks/consistency.mjs`: **모순 0건** (118쪽 중 모순 0·미연결 0).
  - `vitest`: `engine.test.ts` (18), `slidingFeel.test.ts` (6), `slidingArt.test.ts` (4), `GameSliding.feel.test.tsx` (5), `endReveal5.test.tsx` (8), `strategyClaims.test.ts` (32), `gameStats.consistency.test.ts` (109) → **182/182 통과**.
  - `e2e/sliding.spec.ts`: `390×844`·`reducedMotion` 통과, **`1366×768` 실패** (`e2e/sliding.spec.ts:126`: `Math.abs(box1.height - box0.height) = 2.09px > 1px` — 초기 `anim-board-in` 전환 중 `box0` 측정 타이밍 영향).
  - 빌드 린트 경고: `GameSliding.tsx:128:7` `useLayoutEffect` complex dependency (`[state !== null]`).

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`sp-blind-1-1222`, `sp-blind-2-1222`, `sp-blind-3-1222`)에게 **익명 PNG 12장과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 첫 10초 | 조작감 | 손맛 | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `sp-blind-1-1222` | **4.6** | 2 | 1 | 1 | 1 | 0 | 1 | 2 | 2 | 10 |
| `sp-blind-2-1222` | **3.8** | 2 | 1 | 1 | 1 | 0 | 1 | 2 | 1 | 9 |
| `sp-blind-3-1222` | **4.5** | 2 | 1 | 1 | 1 | 0 | 1 | 2 | 2 | 10 |
| **집계** | **평균 4.30 (표기 4.3)** · **편차 0.8 ≤ 2.0 (판독 확정)** | 중앙값 2 | 1 | 1 | 1 | 0 | 1 | 2 | 2 | **중앙값 10** |

- **3인 만장일치 핵심 시각·경험 결함**:
  1. **완성 감상 차단 및 미완결된 클리어 화면**: 승리 모달이 완성 일러스트 75%를 즉시 덮으며 닫기/감상(`View picture`) 버튼이 부재하고, 모달 전 공개 화면(`5solved-art-det`)에서도 1~15 숫자 배지·두꺼운 격자·미해결 `GOAL` 배지가 그대로 잔존.
  2. **초기 `Best 0` 오표기 및 어색한 비교 카피**: 미클리어 첫 화면에서 최소 이동 수 게임에 `Best 0`을 노출해 오인을 유발하며, 기록 미달 시 `Best 42 — 38 moves to beat` 카피가 "38수 안에 깨라"로 오독될 여지가 큼.
  3. **모바일 안내·이동 단서·360 줄바꿈 결함**: 390/360 모바일에 데스크톱 전용 `Click` / `arrow keys` 문구가 그대로 노출되고, 빈칸 인접 이동 가능 타일의 시각 단서와 버튼 피드백(`ux-audit` `noFeedback` 15/15)이 없으며, 360px 상단 `GOAL` 배지에서 `15. · 👆` 고아 줄바꿈이 발생.
  4. **선화 시인성·아트 경계·톤 충돌·콘텐츠 고정**: 미배치 세피아 연필 선화가 숫자 배지와 시각 충돌을 일으키고, 3·4번 경계 태양 광선이 잘리며, 3D OS 스피커(`🔊`)·손가락(`👆`) 이모지가 정원 일러스트 톤과 충돌하고, 단일 4×4·단일 그림으로 고정되어 난이도 곡선이 평탄함.
- **정지 캡처 한계 메모 (3인 공통)**: 실제 터치 지연·타일 슬라이드 애니메이션·제자리 `chainPitch` 사운드·3px 끄덕임 및 줄 완성 꽃 연출·랜덤 셔플 품질은 정지 이미지 한계로 보류.

---

## 4. 장부 8항목 기준 채점 — 총합 `12 / 24`

> ※ 장부 8항목 점수는 실플레이 계측과 블라인드 3인 만장일치 결함을 함께 반영해 확정했다(블라인드 8축 중앙값 합계 `10 / 24`와의 차이: 정지 캡처에서 보류된 실플레이 확인 항목인 `손맛`·`난이도 곡선` 각 +1 — PR #638 Reversi `12/24` · PR #867 Connect Four `12/24` · PR #871 Yacht Dice `12/24` 기준선과 동일 척도).

| 항목 | 점수 | 수치·캡처·코드 근거 (`9ea31a3`) |
|---|---:|---|
| 1. 첫 10초 | **2** | 첫 입력 준비 `353~427ms`, `GOAL` + 1~15 번호 나무 조각 + 빈칸 흙 자리로 규칙을 즉시 이해. 감점: 미클리어 초기 `Best 0` 오표기(`GameSliding.tsx:47, 238`), 360px `GOAL` `15. · 👆` 고아 줄바꿈, 모바일 `Click / arrow keys` 문구(블라인드 `2`). |
| 2. 조작감 | **1** | 390 `ux-audit` `small: []`·`touchNone: []`(타일 `79.5×79.5`, `Mute`/`New Game` `44px+`), 클릭/탭·화살표 키 정상. 치명 감점: **타일 버튼 15/15 전부 `noFeedback`**(`GameSliding.tsx:296, 305`), 빈칸 인접 이동 가능 타일 시각 단서 0, 진행 중 `New Game` 1탭 무확인 즉시 초기화(`Moves 12 → 0`, UX #8, `:92-102, 240`), 모바일 데스크톱 문구(`:209`), 스와이프·WASD 미지원(블라인드 `1`). |
| 3. 손맛 | **2** | PR #838 기반 120ms 슬라이드, WebAudio 4종(`WOOD_PITCH`·`chainPitch`·`bump`·`win`), 비인접 3px 끄덕임+흙 반짝임, 줄 완성 꽃, 16번째 모서리 조각 1000ms 지연 공개, 자연 5판 플레이 중 긴 프레임 `0`(`maxPlayMs 10.4ms`). 감점: 승리 모달이 완성 일러스트 75%를 덮고 `View picture` 부재, 완성 그림 위 숫자 배지·격자 잔존, 타일 `<button>` 눌림 피드백 부재(블라인드 `1`). |
| 4. 읽기 쉬움 | **1** | `garden-frame` 글자 대비 통과(숫자 `12.82~14.02:1`, 타일 vs 흙 `7.92~9.25:1`). 그러나 ① 미배치 세피아 선화가 숫자 배지·배경과 겹쳐 패턴 가독성 저하, ② 3·4번 경계 태양 광선 잘림, ③ 초기 `Best 0` 및 `Best 42 — 38 moves to beat` 비교 카피 혼동, ④ 승리 모달 `overlay-goal-hint` 대비 **`3.99:1` (< 4.5:1)**, ⑤ 완성 시 숫자 배지·두꺼운 격자·미해결 `GOAL` 잔존(블라인드 `1`). |
| 5. 난이도 곡선 | **1** | 200시드 프로브 가해성 `200/200(100%)`·초기 완성 `0/200`·맨해튼 거리 평균 `35.83`(`min 24..max 48`), 자연 5판 `86~110`수로 15-퍼즐 셔플 품질은 안정적. 감점: 단일 4×4·단일 그림 고정으로 난이도/크기 단계 및 점진 곡선 부재(엔진 규칙·크기 변경은 범위 밖; 블라인드 `0`). |
| 6. 다시 하고 싶음 | **1** | `best:sliding-puzzle` PLAIN NUMBER 저장(`minPositive`) 및 `resultGoalNote`·Daily Three·Next 존재. 감점: **`recordResult` 완전 미호출**(`stats:sliding-puzzle === null`, 트로피 케이스·업적·완료 비콘 0), 완성 그림 감상(`View picture`) 불가, `Best 42 — 38 moves to beat` 모호한 비교 카피, 상단 `New Game`과 오버레이 `New Game` 중복 + `Next:` 버튼이 `quietNext` 미적용으로 재도전 위계 분산(블라인드 `1`). |
| 7. 모바일 390 | **2** | 360·390·1440 가로 넘침 `0`·말줄임 `0`·비-API 오류 `0`, 390 보드(`bottom 619.5`)·힌트(`bottom 671.5 ≤ 844`)·오버레이(`bottom 505.5`) 첫 화면 완전 수용, 타일 `79.5×79.5`. 감점: `360×740`에서 3자리 이동 수(`Moves 104 / Best 42`) 시 헤더가 `44 → 76px`(+32px) 점프하고 `New Game` 2줄(`52px`) 접힘, `360` `GOAL` 고아 줄바꿈, 모바일 `Click / arrow keys` 문구 및 `noFeedback` 15/15(블라인드 `2`). |
| 8. 세계관 | **2** | PR #838로 종이 정원 판(`GARDEN_PAPER_BOARD`), 나무 틀, 흙 빈칸, 16조각 정원 풍경 손그림 일러스트, 크림 `tone="cozy"` 오버레이가 정원 허브 세계관과 높은 통일감을 이룸. 감점: 3D OS 스피커(`🔊`)·손가락(`👆`) 이모지 톤 충돌, 3·4번 경계 태양 광선 잘림(블라인드 중앙값 `2`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, 모두 엔진·점수 체계·저장 키 형식 밖)

> **무침범 확인**: `src/lib/games/sliding/engine.ts`의 4×4 규격(`SIZE = 4`), `newGame` 200스텝 가해성 셔플, `move` 이동 수 계산(18/18 테스트 통과), `best:sliding-puzzle` 저장 줄(`GameSliding.tsx:106, 115`, PLAIN NUMBER `minPositive`), `src/lib/games/registry.ts`, `RULES.md`에는 수정이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] 완성 감상 beat·`View picture` 토글·완성 시 격자/숫자 페이드·초기 `Best —` 교정·미배치 선화 대비·`overlay-goal-hint` ≥4.5:1**
   - **코드 근거**: `GameSliding.tsx:47, 238` (미클리어 초기 `Best 0` 표기), `:296-325, 363-384` (승리 시 1~15 숫자 배지·두꺼운 격자 잔존, 모달이 완성 그림 75%를 덮고 `View picture` 토글 없음), `slidingArt.tsx:86-100, 249-261` (3·4번 경계 태양 광선 잘림, 미배치 연필 선화-숫자 배지 시각 충돌), `GameOverlay.tsx:169` (`overlay-goal-hint` `#a0561b` on `#f3d9aa` 대비 `3.99:1` < `4.5:1`).
   - **수정 내용**: ① 완성 직후 감상 beat 동안(및 완성 상태에서) 타일 숫자 배지·격자 간극을 부드럽게 페이드해 한 장의 완성 정원 일러스트로 이어 보이게 정리(reduced-motion은 즉시 전환), ② 결과 오버레이에 `View picture` / `Show result` 토글 추가(완성 일러스트 100% 감상), ③ 미클리어 시 `Best` 표시를 `0` 대신 `'—'`(저장값/상태 로직 diff 0), ④ 미배치 세피아 선화 톤·숫자 배지 여백 및 3·4번 태양 광선 경계 보정, ⑤ `overlay-goal-hint` cozy 색을 `#8a4310` 이하로 어둡게 조정해 대비 `≥ 4.5:1` 확보.
   - **사전 가설 Ha**: `손맛` **+1** (`2 → 3`) · `읽기 쉬움` **+1** (`1 → 2`).

2. **[Hb] 이동 가능 타일 시각/촉각 피드백(`noFeedback: []`)·모바일 터치 문구·`New Game` 2탭 확인(UX #8)·360px 3자리 헤더 안정화·1366 보드 높이 보정**
   - **코드 근거**: `GameSliding.tsx:296, 305, 319` (`<button>`에 `active:`/`transition` 부재 → `ux-audit` `noFeedback` 15/15, 인접 이동 가능 타일 시각 단서 없음), `:209` (모바일에도 `Click` / `arrow keys` 데스크톱 문구), `:92-102, 235-244` (진행 중 `New Game` 무확인 즉시 리셋 UX #8, `compactHeader` 미사용으로 `360×740` `Moves 104 / Best 42` 시 헤더 `44→76px` 점프·`New Game` 2줄 `52px`), `e2e/sliding.spec.ts:126` (`1366×768` 초기 `anim-board-in` 구간 높이 차 `2.09px`).
   - **수정 내용**: ① 빈칸 인접 이동 가능 타일에 은은한 방향/가장자리 이동 단서 + `<button>` 자체에 `active:scale-[0.97] transition-transform` 촉각 피드백 부여(`ux-audit` `noFeedback: []`), ② 하단 힌트를 터치·데스크톱 공용(`Tap or click a tile next to the gap — or use arrow keys...`)으로 정리, ③ 진행 중(`state.moves > 0 && !state.solved`) 상단 `New Game` 2탭 확인(UX #8) 및 `newGameVariant="ghost"`로 주 CTA와 분리, ④ `GameShell compactHeader` 적용으로 `360×740` 3자리 이동 수에서도 헤더 1줄(`44px`) 유지 및 `GOAL` 360px 고아 줄바꿈 완화, ⑤ 보드 초기 진입/결과 전환 높이 안정화(`e2e/sliding.spec.ts` `1366×768` `≤ 1px` 통과).
   - **사전 가설 Hb**: `조작감` **+1** (`1 → 2`) · `모바일 390` **+1** (`2 → 3`).

3. **[Hc] 결과 비교 카피 명확화·다음 목표 코칭·`quietNext` 재도전 위계 집중·완성 감상 루프 + `recordResult` 계측 보강 (비고위험 범위)**
   - **코드 근거**: `slidingFeel.ts:143-155` (`Best 42 — 38 moves to beat` 모호한 비교 카피), `GameSliding.tsx:363-384` (`quietNext` 미사용, 상단/오버레이 `New Game` 중복), `GameSliding.tsx` 전체 (`recordResult` 미호출 → `stats:sliding-puzzle === null`, 완료 비콘 0건).
   - **수정 내용**: ① 미달 비교 카피를 직관적으로 교정(`38 moves over your best (42)` / 다음 마일스톤 목표 1줄), ② `GameOverlay quietNext` 적용 및 승리 시 상단 중복 `New Game` 정리로 재도전·완성 감상 루프에 위계 집중, ③ `gameMeta.ts:73`(비-endless) 및 `gameStats.consistency.test.ts` 규약에 맞춰 승리 시 공용 `recordResult('sliding-puzzle', { won: true })` 1회 호출 추가 — **`pr-guard.mjs:35` 비고위험(`classifyHighRisk === []`) 범위 준수**: 기존 `localStorage`/`storageKey` 줄(`GameSliding.tsx:106, 115`) diff **0**, 리터럴 slug `'sliding-puzzle'` 전달로 `storageKey` 패턴 미접촉, 새 저장 키 0(기존 공용 `stats:<slug>` 체계).
   - **사전 가설 Hc**: `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+5** (장부 `12 → 17` 목표; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차 평균이 **같은 회차 전** 및 **이번 기준 전(`4.30 / 10`)** 둘 다 초과해야 통과; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `sliding-puzzle` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (엔진·저장 키 형식·문서 diff 0)**: `src/lib/games/sliding/engine.ts`(4×4 가해성 셔플·이동 수), `GameSliding.tsx:106, 115`(`best:sliding-puzzle` PLAIN NUMBER 저장 형식), `src/lib/games/registry.ts`, `RULES.md` 변경 **0**, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트 테스트 보강 선행 (`src/components/games/GameSliding.test.tsx`)**: 기존 `GameSliding.feel.test.tsx`와 별도로(또는 확장해) `9ea31a3` 호환 정답 테스트(초기 렌더·유효 이동·비인접 끄덕임·완성 및 `best:sliding-puzzle` PLAIN NUMBER 저장·새 저장 키 0)를 먼저 통과시킨 뒤 구현 + 2방향 오답 검사(main 호환 초록 + 새 단언 main 빨강).
3. **편집 본문 ↔ 엔진 모순 0 + R4 재판정 요청 1줄**: `pnpm build && node scripts/checks/consistency.mjs` 모순 0건, `strategyClaims.test.ts` 및 `gameStats.consistency.test.ts` 통과 확인, UI·문구가 바뀐 `/sliding-puzzle` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·모바일·UX·e2e 관문**: `e2e/garden-frame.spec.ts` `[b] sliding-puzzle` 통과(390·1440 글자 대비 및 광고 150px) + 판 비텍스트 대비 ≥3.0:1 + `overlay-goal-hint` ≥4.5:1 + `ux-audit` `/sliding-puzzle` `small: []` & `noFeedback: []` + `e2e/sliding.spec.ts` `390×844`·`1366×768`·`reducedMotion` 전원 통과 + `360×740` 3자리 이동 수 헤더 높이 불변 + 진행 중 `New Game` 2탭 확인 e2e.
