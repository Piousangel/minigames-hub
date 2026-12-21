# Four in a Row (`connect-four`) 기준 채점·관문 사전 기재 (#584)

> 단계: `stage:prepro` (문서·기준 캡처 + 장부 테스트 1건 동기화, 게임 코드 변경 0) · 근거: D-1209-06 ⑤ · D-1210-01 ①③④
> 측정·캡처 기준 SHA: **`10e4f591b2d682006ce5b7fe74b8fcc11571e2cf`** (`10e4f59`, `origin/main` head)
> 캡처 경로: `docs/team/quality/captures/connect-four/connect-four-10e4f59-before-{360,390,1440}-*.png` · 로그 `connect-four-10e4f59-before-log.json` (전부 `?ref=qa`, `/api/**` 차단)

---

## 1. 대상 확정 근거 (D-1210-01 ① · #582)

`scripts/metrics-unscored-rank.mjs`의 14일 미점검 게임 사람 수 순위(장부 `미점검` − `yahtzee`·`plop-landing`·`acorn-hop` = 100개, `view` distinct `vid`, 내부 점검 제외)에서 12-20 기준 및 최신 2일 모두 **동률 → `connect-four` (Four in a Row)**로 확정됐다.

| 지표 파일 | 실행 시각 (UTC) | 14일 창 (UTC) | 1위 / 2위 (차이) | 판정 | `connect-four` 순위·사람·이벤트 |
|---|---|---|---|---|---|
| `docs/daily/metrics/2026-12-20.md` | 2026-12-19 19:53 | 12-05 ~ 12-19 | `hangman` 4명 / `morse-relay` 2명 (차이 2 ≤ 2) | **동률 → `connect-four`(Four in a Row)** · 표본 부족(`n<30`) | 19위 · 1명 · 1건 |
| `docs/daily/metrics/2026-12-21.md` | 2026-12-20 20:10 | 12-06 ~ 12-20 | `hangman` 5명 / `duplex` 3명 (차이 2 ≤ 2) | **동률 → `connect-four`(Four in a Row)** · 표본 부족(`n<30`) | 19위 · 1명 · 1건 |
| `docs/daily/metrics/2026-12-22.md` | 2026-12-20 22:16 | 12-06 ~ 12-20 | `hangman` 5명 / `duplex` 3명 (차이 2 ≤ 2) | **동률 → `connect-four`(Four in a Row)** · 표본 부족(`n<30`) | 19위 · 1명 · 1건 |

- **후속 큐 순서 (D-1210-01 ③)**: `nonogram` → `gridlock` (`connect-four` 제외).
- **Sea Battle (`battleship`)**: L 재설계 규모라 리마스터 큐 밖. 390×844 실측(`10e4f59`: 격자 칸 `33×33px` 106개, 난이도 토글 `normal 69×28` · `hard 53×28`, `Rotate 148×38`, 112/119개 버튼 <44px)을 `docs/team/quality/ledger.md` UX 친화성 표에 추가했다.

---

## 2. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 창 (`2026-12-20.md` ~ `2026-12-22.md`)**: `connect-four` 사람 `view` = **1명** (이벤트 1건).
- **7일 창 (`게임×결과` 상위 10 표)**: `connect-four`는 표 밖(최저 표시 2 view, 결과 이벤트 미관측).
- **기준값 판정**: `n = 1 < 30` → **`표본 부족`** (임의 비율 산출·추정 0).
- **이벤트 해석 메모**: `src/components/games/GameConnectFour.tsx:115`는 `recordResult('connect-four', { won: !!win && win.player === 'R' })`를 호출하므로 무승부(`draw`)도 `won: false`(패)로 집계된다. 수정 후 지표 비교 시 `win` vs `lose` 비율 해석에 이 전제를 유지한다.

---

## 3. 실측 환경 및 플레이 요약 (`10e4f59`, 프로덕션 `out/`)

- **자연 플레이 6판** (`Math.random`·모션 그대로, `/connect-four?ref=qa`, `/api/**` 차단):
  - `390×844` 4판: Hard `center` 패(10수, CPU 최대 턴 879ms) · Hard `left` 패(5수, 최대 592ms) · Easy `stack` 승(4수, 최대 583ms) · Easy `spread` 패(15수, 최대 600ms).
  - `1440×900` 2판: Hard `center` 패(10수, CPU 최대 턴 908ms) · Easy `stack` 승(4수, 최대 594ms).
  - 콘솔 비-API 오류 **0건**, `pageerror` **0건**.
- **결정적 장면 캡처 11장** (`-det`, `reducedMotion: reduce` + 고정 난수):
  - `360×740`: `1first`
  - `390×844`: `1first`, `2play`, `3lose-det`, `4win-det`, `5draw-det`
  - `1440×900`: `1first`, `2play`, `3lose-det`, `4win-det`, `5draw-det`
- **엔진 난이도 분포 프로브** (고정 시드 `20261221`, 각 300판, `src/lib/games/connectfour/engine.ts`):
  - `singleCol` (중앙 우선 한 열 쌓기): Easy **279승 21패 0무 (93.0%)**, 평균 10.5수 vs Hard **0승 300패 0무 (0.0%)**, 평균 19.0수 (`aiMove` p95 5.61ms / max 9.76ms)
  - `random` (무작위 합법 열): Easy **164승 136패 0무 (54.7%)** vs Hard **0승 300패 0무 (0.0%)**, 평균 12.8수 (max 16.23ms)
  - `winBlockCenter` (즉승·즉방어·중앙): Easy **296승 4패 0무 (98.7%)** vs Hard **0승 300패 0무 (0.0%)**, 평균 20.0수
  - `safeCenter` (1수 위 실수 회피 추가): Easy **297승 3패 0무 (99.0%)** vs Hard **43승 249패 8무 (14.3%)**, 평균 30.1수
- **자동 게이트 현황 (`10e4f59`)**:
  - `e2e/garden-frame.spec.ts` `[b] connect-four`: **통과** (390·1440 글자 대비 및 광고 150px 간격).
  - `node scripts/checks/consistency.mjs`: **모순 0건** (`connect-four` 주장 14건 · 대조 3건 · 모순 0).
  - `src/components/games/GameConnectFour.test.tsx`: **없음** (엔진 테스트 `engine.test.ts` 14건 + 스모크 1건만 존재).

---

## 4. 8항목 기준 채점 — 총합 `12 / 24`

| 항목 | 점수 | 수치·캡처 근거 (`10e4f59`) |
|---|---:|---|
| 1. 첫 10초 | **2** | 첫 입력 가능까지 `329ms(360) · 353ms(390) · 355ms(1440)`, 상단 GOAL + `▼` 화살표 + 하단 힌트로 조작은 이해됨. 다만 빈 판 구멍 대비 `1.04:1`(`1first` 캡처)로 격자 구멍이 거의 안 보이고, 헤더에 내 색/CPU 색 배지가 없으며 기본 `Hard`라 첫 방문부터 0승 연패로 진입. |
| 2. 조작감 | **2** | 열 버튼 `40×270(360) · 44×296(390) · 57×373(1440)`·칸 지름 `40/44/57px`로 390+ 열 탭은 안정적. 그러나 난이도 칩 **`Easy 52×28` · `Hard 53×28`**(전 해상도 44px 미달), `▼` 화살표 버튼 **높이 22px**, 열 착수 미리보기·직전 수 표시 없음, 진행 중 `New Game` 단일 탭에 확인 없이 즉시 초기화(`2알 → 0알`, UX #8). |
| 3. 손맛 | **2** | 440ms 바운스 낙하(`c4-drop`, reduced-motion 즉시)·WebAudio 4종·승리 4목 링 펄스 존재. 다만 낙하 뒤 **마지막 CPU 착수 표시가 사라지고**, 승/패 즉시 덮개가 판을 덮어 4목 강조를 가림(`3lose-det`, `4win-det`). Hard CPU 응답이 560ms 대기+연산으로 최대 `879~908ms`까지 튀며 무승부도 패배와 같은 붉은 네온 덮개. |
| 4. 읽기 쉬움 | **1** | 페이지 글자 대비는 `garden-frame` 통과. 그러나 비텍스트·상태 시인성 결함이 큼: ① 판 프레임 `#2e2342` vs 구멍 `#291f46` 대비 **`1.04:1`**(`1first`), ② 빨강 `#fb2c36` vs 노랑 `#fdc700` 대비 **`2.42:1`** + **색 전용 구분(문양 0)**(`2play`), ③ 무승부 덮개가 `variant="lose"`(`rgb(255, 161, 132)`, `5draw-det`), ④ 결과 덮개에 `View board` 복기 없어 4목 완성선 확인 불가. |
| 5. 난이도 곡선 | **1** | 기본 `Hard` + 2단계(`Easy`/`Hard`)뿐. 300판 시뮬 기준 한 열 쌓기 `Easy 93.0%` vs `Hard 0.0%`, 캐주얼 `winBlockCenter` `Easy 98.7%` vs `Hard 0.0%`, 1수 앞 회피 `safeCenter`도 `Hard 14.3%`. 브라우저 자연 6판 역시 `Hard 0승 3패` vs `Easy 4수 컷 2승 1패`. 중간 단계 없는 극단 절벽. |
| 6. 다시 하고 싶음 | **1** | `Wins/Losses/Draws` 저장 및 Daily Three·Next 링크는 있음. 그러나 결과 덮개에 **수 수·난이도·다음 목표·복기(`View board`) 전부 없음**(`3lose-det`, `4win-det`, `5draw-det`). 매 패배 화면이 똑같은 빈 카드로 반복돼 "한 판 더" 동기가 약함. |
| 7. 모바일 390 | **2** | 360·390·1440 전 장면 가로 넘침 `overflowX = 0`, 콘솔/페이지 오류 0, 390 첫 화면에 판(`bottom 620`)·힌트(`652`)·Play Next 전부 수용(360도 판 `595`·힌트 `627 ≤ 740`). 감점: 헤더가 2줄(`76px`)로 접히고 `New Game`이 2줄(`63×52`)로 꺾임(1440도 `74px` + 2줄 `75×52`), 칩 28px·화살표 22px, 360 칸 40px. |
| 8. 세계관 | **1** | R7b 정원 틀 안의 판이 남보라 슬랩(`#2e2342`/`#291f46`) + 기본 Tailwind 원색 원(`#fb2c36`/`#fdc700`) + 네온 결과 덮개(`tone="neon"`) 그대로라 바깥 노을 정원 크림 틀·Fence Garden 카드와 정면 충돌(`1first`, `3lose-det`). |

---

## 5. 혹평 전 점수 · 고칠 것 3개 · 가설 (`Ha · Hb · Hc`)

- **혹평 전 기준 점수 (사전 자체 진단, 10점 만점)**: **`4.6 / 10`** (※ 작성 세션 자체 진단치; 수정 PR 머지 후 독립 블라인드 3명 재채점으로 전후 판정).
- **고칠 것 3개 (점수·저장 키·리더보드 숫자·기본 난이도 밖)**:
  1. **[Ha] 정원 나무 판·문양 고대비 디스크·크림 결과 덮개(`tone="cozy"`) & 무승부 `variant="draw"` 교정**: 판 프레임/구멍 대비 ≥3.0:1, 빨강/노랑 디스크에 서로 다른 손그림 SVG 문양 추가(색각 무관 구분), 결과 덮개 `tone="cozy"` 전환 및 `GameConnectFour.tsx:346` Draw `variant="lose"` → `variant="draw"` 수정.
     - **가설 Ha**: `세계관` +1 (1→2) · `읽기 쉬움` +1 (1→2).
  2. **[Hb] 끝판 복기(`View board`)·마지막 착수 표시·4목 강조 유예·결과 판 요약**: 직전 착수 디스크 링 표시, 승/패 4목 강조가 잠깐 보인 뒤(reduced-motion 즉시) 덮개 표시 + Reversi `#786` 방식 `View board`/`Show result` 토글, 결과 카드에 플레이 난이도·총 수 수·다음 목표 한 줄 표시(기존 `best:connect-four` 읽기만, 새 저장 키 0).
     - **가설 Hb**: `다시 하고 싶음` +1 (1→2) · `손맛` +1 (2→3).
  3. **[Hc] 헤더 1줄 정리·44×44 터치 칩·열 미리보기·진행 중 `New Game` 실수 방지**: 난이도 칩 `Easy`/`Hard` `min-h-11`(44px+), 22px 별도 화살표 버튼 제거/통합, 헤더 `compactHeader`로 390·1440 2줄 꺾임 해소, 진행 중 `New Game` 2탭 확인(또는 되돌리기).
     - **가설 Hc**: `조작감` +1 (2→3).
- **가설 총 Δ**: **+5** (장부 12 → 17 목표, 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입). 3명 중 2명이 해당 축을 올리지 않으면 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1210-01 ④)

후속 `connect-four` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **편집 본문 ↔ 엔진 모순 0 + R4 재판정 요청 1줄**: `pnpm build && node scripts/checks/consistency.mjs` 모순 0건 확인, UI·문구가 바뀐 `/connect-four` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
2. **남보라·크림 두 바탕 대비 확인**: `e2e/garden-frame.spec.ts` `[b] connect-four` 통과(390·1440 글자 대비 ≥4.5:1 / 큰 글자 ≥3.0:1, 광고 150px) + 새 정원 판 구멍·디스크·링 비텍스트 대비 ≥3.0:1 단위 테스트 추가.
3. **컴포넌트 테스트 먼저 (`src/components/games/GameConnectFour.test.tsx`)**: 현재 컴포넌트 테스트가 0개이므로, 수정 전 선행 단계에서 `main`(`10e4f59`) 정답 호환 테스트(초기 렌더·착수·승/패/무·`best:connect-four` `{w,l,d}` 저장·`recordResult` 인자 불변·새 저장 키 0)를 먼저 추가·통과시킨 뒤 리마스터 구현 + 2방향 오답 검사(main 호환 초록 + 새 단언 main 빨강).
4. **불변 경계**: `engine.ts` 승/패/무·AI 착수 규약, 기본 난이도(`hard`), `best:connect-four` 저장 형식(`{w,l,d}`), 리더보드 집계 키(`w`), `RULES.md` 변경 0. (※ `nonogram` 전용 `360×740` 44px 조작 판 아래 끝 ≤740 관문은 후속 `nonogram` 순서에서 적용; `connect-four` 역시 360×740 판 아래 끝 ≤740 유지 확인.)
