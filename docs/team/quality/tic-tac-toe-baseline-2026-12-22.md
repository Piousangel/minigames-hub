# Tic-Tac-Toe (`tic-tac-toe`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`6a4ccf4755f862234edce160666819929e1bc6e4`** (`6a4ccf4`, 측정 시점 `origin/main` head; 문서 브랜치는 최신 `origin/main` `ba91057d` 위에 rebase)
> 캡처 경로: `docs/team/quality/captures/tic-tac-toe/tic-tac-toe-6a4ccf4-before-{360,390,1440}-*.png` (12장) · 계측 로그 `tic-tac-toe-6a4ccf4-before-log.json` (전부 `?ref=qa`, `/api/**` 차단)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-20.md` ~ `2026-12-22.md`)**: `tic-tac-toe`는 `12-20` 92위(`0명/0건`), `12-21` 92위(`0명/0건`), `12-22` 92위(`0명/0건`)로 3일 연속 0명/0건 관측됐으며, 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다.
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 3일 지표(`2026-12-20~22.md`) 모두 상위 10 표 밖(최저 표시 `2 view`, 결과 이벤트 미관측).
- **기준값 판정**: `n = 0 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측 확인 (결함 1건 발견)**: `src/components/games/GameTicTacToe.tsx:13, 87`에서 게임 종료 시 `recordResult(storageKey.replace(/^best:/, ''), { won: s.winner === PLAYER })`를 호출해 `stats:tic-tac-toe` 및 결과 비콘을 기록한다(`src/lib/games/gameMeta.ts:76` 비-endless 승패형 게임이라 `recordFinish` 미호출이 규약 적합). **그러나 `src/lib/gameStats.ts:72-83`가 지원하는 `outcome: 'draw'` 옵션을 `:87`에서 누락해, 무승부 종료 시 분석 비콘이 `'draw'`가 아닌 `'lose'`로 오분류 송신된다**(자연 플레이 `nat-390-g1`, `nat-1440-g5`에서 `/api/hit` 페이로드 `event: "lose"` 실측 확인).

---

## 2. 실측 환경 및 Playwright 5판 플레이·300판 AI 프로브 요약 (`6a4ccf4`, 프로덕션 `out/`)

- **자연 플레이 5판** (`Math.random`·정상 모션 그대로, `/tic-tac-toe?ref=qa`, `/api/**` 차단):

| 판 ID | 뷰포트·입력 | 모드 | 첫 준비(ms) | 수 | 결과 | `best:tic-tac-toe` 저장 | `stats:tic-tac-toe` | `/api/hit` 결과 비콘 | 비-API 콘솔/페이지 오류 | 긴 프레임(>50ms) 로드/플레이 · maxPlayMs | 특수 검증 |
|---|---|---|---:|---:|---|---|---|---|---|---|---|
| `nat-390-g1-touch-hard-draw` | `390×844` 터치 | Hard | 321 | 5 | 무승부 (`draw`) | `{"wins":0,"losses":0,"draws":1}` | `{"plays":1,"wins":0}` | **`lose`** *(오분류)* | 0 / 0 *(차단 `/api/**` 14건 제외)* | 0 (41.7ms) / 1 · **118.2ms** | **무승부 오버레이 적색 `lose`(`rgb(255,161,132)`)**, `Play again` 리셋 정상(빈 칸 9) |
| `nat-390-g2-touch-easy-win` | `390×844` 터치 | Easy | 361 | 3 | 승리 (`you-win`) | `{"wins":1,"losses":0,"draws":0}` | `{"plays":1,"wins":1}` | `win` | 0 / 0 *(차단 14건)* | 0 (33.3ms) / 0 · 10.4ms | 승리 3칸 하이라이트 정상(3칸), 보드 높이 변화 `0px` |
| `nat-390-g3-touch-hard-lose-ux8` | `390×844` 터치 | Hard | 354 | 3 | 패배 (`you-lose`) | `{"wins":0,"losses":1,"draws":0}` | `{"plays":1,"wins":0}` | `lose` | 0 / 0 *(차단 14건)* | 0 (25.0ms) / 0 · 10.2ms | **UX #8 실패**: 4마크 진행 중 `New Game` 1탭 → 0 즉시 초기화; 2마크 진행 중 이미 활성인 `Hard` 재탭 → 0 즉시 초기화 |
| `nat-1440-g4-desktop-easy-win-kb` | `1440×900` 데스크톱 | Easy | 358 | 2 | 승리 (`you-win`) | `{"wins":1,"losses":0,"draws":0}` | `{"plays":1,"wins":1}` | `win` | 0 / 0 *(차단 26건)* | 0 (31.9ms) / 0 · 0ms | 방향키/`5` 단축키 미동작(0마크), 버튼 포커스+`Enter` 동작, 새로고침 후 `Wins 1` 복원 정상(난이도는 기본 `hard` 초기화) |
| `nat-1440-g5-desktop-hard-draw-then-lose` | `1440×900` 데스크톱 | Hard | 355 | 8 | 무승부 → 패배 | `{"wins":0,"losses":1,"draws":1}` | `{"plays":2,"wins":0}` | **`lose`**, `lose` | 0 / 0 *(차단 18건)* | 0 (16.7ms) / 0 · 10.4ms | 무승부→`Play again`→패배 누적 저장 정상, 무승부 비콘 역시 `'lose'` 송신 |

- **결정적 장면 캡처 12장** (`-det`, 각 장면 독립 브라우저 컨텍스트, 고정 `Date=2026-12-22T12:00:00Z`·`mulberry32(20261222)`, 정상 모션, `scrollY = 0`):

| 파일 접미사 | 폭 | 장면 설명 |
|---|---|---|
| `360-1first` | `360×740` | 소형 모바일 최초 진입 첫 화면 (Hard 빈 보드 — 2줄 76px 헤더, `New Game` 2줄, 빈 셀 1.12:1 저대비) |
| `360-2play-det` | `360×740` | 소형 모바일 Hard 진행 중 (`X:0,8`, `O:4,1`, 직전 수/턴 표시 0) |
| `390-1first` | `390×844` | 모바일 터치 최초 진입 첫 화면 (Hard 빈 보드 — `Draw 0`이 `Easy`/`Hard` 줄로 밀림) |
| `390-2play-det` | `390×844` | 모바일 터치 Hard 진행 중 (`X:0,8`, `O:4,1`, 평면 시스템 폰트 X/O) |
| `390-3win-det` | `390×844` | 모바일 Easy 승리 오버레이 (`You win!`, 녹색 네온 모달이 승리 3목 보드 전면 차단) |
| `390-4draw-det` | `390×844` | 모바일 Hard 무승부 오버레이 (`It's a draw`, 패배와 동일한 코랄-레드 `lose` variant 노출) |
| `390-5lose-det` | `390×844` | 모바일 Hard 패배 오버레이 (`Computer wins`, 모달이 보드 차단·하단 `"Tap a square"` 잔존) |
| `1440-1first` | `1440×900` | 데스크톱 최초 진입 첫 화면 (크림 정원 셸 속 남보라 네온 박스 + 2줄 헤더·`New Game` 2줄) |
| `1440-2play-det` | `1440×900` | 데스크톱 Hard 진행 중 (`X:0,8`, `O:4,1`) |
| `1440-3win-det` | `1440×900` | 데스크톱 Easy 승리 오버레이 (`You win!`) |
| `1440-4draw-det` | `1440×900` | 데스크톱 Hard 무승부 오버레이 (`It's a draw`, 적색 `lose` variant) |
| `1440-5lose-det` | `1440×900` | 데스크톱 Hard 패배 오버레이 (`Computer wins`) |

- **레이아웃·터치·대비·UX 실측 (`6a4ccf4`)**:
  - **가로 넘침·가시 말줄임**: 360·390·1440 전 장면 `overflowX = 0`, `truncatedVisible = []`.
  - **첫 화면 좌표 (`scrollY = 0`, Hard 초기 상태)**:
    - `[data-garden-board]` (`y..bottom`, `w×h`): `360` `186.5..678.5` (`360×492`) · `390` `186.5..678.5` (`390×492`) · `1440` `201.4..691.4` (`768×490`). 전 해상도 첫 화면 100% 수용.
    - 헤더 (`y..bottom`, `w×h`): `360` `202.5..278.5` (`328×76`, **2줄**) · `390` `202.5..278.5` (`358×76`, **2줄**, `Draw 0`이 `Easy`/`Hard` 줄로 흘러내림) · `1440` `217.4..291.4` (`400×74`, **2줄**). `Mute` `44×44`, **`New Game` 전 해상도 `63×52` 2줄 접힘**.
    - 난이도 토글 `easy` / `hard` (`w×h`, `bottom`): `360`/`390` `51.7×28` / `52.9×28` (`275.5`), `1440` `51.7×28` / `52.9×28` (`289.4`) — **전 해상도 높이 28px (44px 미달)**.
    - 보드 `[data-testid="ttt-board"]` (`y..bottom`, `w×h`, 셀): `360`/`390` `290.5..610.5` (`320×320`, 셀 `96×96`) · `1440` `303.4..623.4` (`320×320`, 셀 `96×96`).
    - 힌트 (`y..bottom`, `h`): `360`/`390` `622.5..662.5` (`40`) · `1440` `635.4..675.4` (`40`). 단 승/무/패 종료 뒤에도 `"Tap a square..."` 문구가 그대로 잔존.
    - 오버레이 패널 (승/무/패 공통): `390` `321.5..579.5` (`320×258`) · `1440` `334.4..592.4` (`320×258`), 보드 높이 변화 `deltaPx = 0`. 그러나 보드 전체를 불투명하게 덮어 승리 3목 줄·최종 배치를 가림.
  - **터치 타깃 (`node scripts/ux-audit.mjs` 390×844 터치) — 2개 버튼 44px 미달**:
    - `small` (**2건**): `easy` (`52×28`, `at: "main"`), `hard` (`53×28`, `at: "main"`).
    - `noFeedback: []` *(보드 9칸은 `transition-colors`로 정규식 우회됐을 뿐 `btn-press`/`active:` 터치 눌림 피드백 0)*, `zoomInputs: []`, `overflowX: 0`, `touchNone: []`.
  - **UX #8 · 피드백 · 키보드 · 모션 줄이기 결함**:
    - 진행 중(4마크) `New Game` 1탭(`GameTicTacToe.tsx:92-96, 216`) → 확인 없이 즉시 0 초기화.
    - `changeDifficulty`(`:145-152`)도 확인 없이 즉시 `restart()` 호출 — 심지어 **이미 선택된 난이도(`Hard`)를 다시 눌러도 진행 중인 판(2마크)을 즉시 삭제**.
    - 키보드 단축키 `keydown` 리스너 0줄(화살표·숫자 1~9·`R` 미지원, 기본 버튼 포커스+`Enter`만 동작).
    - AI 420ms 사고 중(`:16, 106-124`) 턴 표시·직전 수 하이라이트 전무, 전적 라벨 `Wins`/`Losses`/`Draw` 단복수 불일치(`:190-194`).
    - `prefers-reduced-motion: reduce` (`390×844`): AI 즉시 응답 `62ms` 정상, `anim-float` 고착 `0건`.
  - **대비 실측 (WCAG 2.1, `[data-garden-board]` `#2e2342`→`#241c4a` 기준) — 비텍스트 5건 전면 실패**:
    - 판 vs 바깥 크림 종이 `#fffaf0`: **`14.06:1` / `15.06:1`** (세계관 단절).
    - **비텍스트 실패 (5건, 전부 `< 3.0:1`)**: `ttt-board` vs `garden-board` **`1.00~1.07:1`**, **빈 셀(`bg-white/[0.04]` `#362c49`) vs `ttt-board`(`#2e2342`) `1.12:1`**(3×3 격자 구분 거의 불가), 승리 셀(`bg-accent/20` `#424668`) vs `ttt-board` **`1.61:1`**, `diff-group` vs `garden-board` **`1.00~1.07:1`**, `stat-pill` vs `garden-board` **`1.00~1.06:1`**.
    - 텍스트 통과 (단 승리 `O` 턱걸이): `diff:active` `10.77:1`, `diff:inactive` `8.39:1`, `stat:label` `8.39~8.52:1`, `stat:value` `9.01~9.14:1`, `btn:new-game`/`overlay:play-again` `10.77:1`, `hint` `8.39~8.99:1`, `mark:X` `8.03:1`(승리 `5.61:1`), `mark:O` `11.87:1`(승리 `#ff6467`/`#424668` **`3.15:1`** — 대형 3.0 턱걸이), 오버레이 제목(승 `8.77:1` / 무·패 `7.52:1`), `overlay-goal-hint` `10.82:1`, `overlay-next-game` `10.06:1`.
- **엔진 전수 열거 및 300판 AI 프로브** (`src/lib/games/tictactoe/engine.ts`):
  - **전수 열거 (`scripts/measure/tic-tac-toe.mts`)**: 전체 가능한 게임 **255,168건** (X 승 `131,184` · O 승 `77,904` · 무승부 `46,080`); 공식 5,000판 시드 기준 `randomVsEasy` 승 `57.0%`/패 `29.9%`/무 `13.1%`, `randomVsHard` 승 `0.0%`/패 `80.8%`/무 `19.2%`, `bestVsEasy` 승 `99.5%`/패 `0.0%`/무 `0.5%`, `bestVsHard` 무 `100.0%`.
  - **300판 시드 프로브 (`mulberry32`, 12시나리오 × 300판 = 3,600판, 불법 수 `0건`)**:

| 순서 (선공/후공) | 플레이어 정책 | AI 난이도 | 판 수 | 승 | 무 | 패 | 승률 | 무승부율 | 패배율 | 평균 수(ply) |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 플레이어 선공 (`X`, **실제 UI 고정**) | random | Easy | 300 | 184 | 36 | 80 | 61.3% | 12.0% | 26.7% | 7.78 |
| 플레이어 선공 (`X`, 실제 UI) | heuristic *(승/방어 우선)* | Easy | 300 | 267 | 29 | 4 | 89.0% | 9.7% | 1.3% | 6.45 |
| 플레이어 선공 (`X`, 실제 UI) | optimal *(minimax)* | Easy | 300 | 299 | 1 | 0 | 99.7% | 0.3% | 0.0% | 5.29 |
| 플레이어 선공 (`X`, 실제 UI) | random | Hard | 300 | 0 | 57 | 243 | **0.0%** | 19.0% | 81.0% | 6.98 |
| 플레이어 선공 (`X`, 실제 UI) | heuristic | Hard | 300 | 0 | 253 | 47 | **0.0%** | 84.3% | 15.7% | 8.84 |
| 플레이어 선공 (`X`, 실제 UI) | optimal | Hard | 300 | 0 | 300 | 0 | **0.0%** | **100.0%** | 0.0% | 9.00 |
| CPU 선공 (`O` 후공, 엔진 대칭) | random | Easy | 300 | 82 | 44 | 174 | 27.3% | 14.7% | 58.0% | 7.71 |
| CPU 선공 (`O` 후공, 엔진 대칭) | heuristic | Easy | 300 | 210 | 68 | 22 | 70.0% | 22.7% | 7.3% | 7.32 |
| CPU 선공 (`O` 후공, 엔진 대칭) | optimal | Easy | 300 | 241 | 59 | 0 | 80.3% | 19.7% | 0.0% | 7.02 |
| CPU 선공 (`O` 후공, 엔진 대칭) | random | Hard | 300 | 0 | 3 | 297 | **0.0%** | 1.0% | 99.0% | 5.36 |
| CPU 선공 (`O` 후공, 엔진 대칭) | heuristic | Hard | 300 | 0 | 37 | 263 | **0.0%** | 12.3% | 87.7% | 7.25 |
| CPU 선공 (`O` 후공, 엔진 대칭) | optimal | Hard | 300 | 0 | 300 | 0 | **0.0%** | **100.0%** | 0.0% | 9.00 |

  - Hard AI 결정적 첫 응수(`X:0..8 → O`): `0→4, 1→0, 2→4, 3→0, 4→0, 5→2, 6→4, 7→1, 8→4` (동점 시 최저 인덱스 고정 선택).
- **코드 핵심 줄 번호 (`nl -ba`) 및 `registry.ts` 일치 여부**:
  - 저장: `GameRenderer.tsx:172-173` (`storageKey="best:tic-tac-toe"`), `GameTicTacToe.tsx:26-39` (`loadRecord`, `:28` `localStorage.getItem`), `:71-90` (`persistResult`, `:81` `localStorage.setItem` `{ wins, losses, draws }`), `:100` (로드), `mergeRules.ts:50` (`fieldsMax`), `leaderboard.ts:99-100` (`WINS_JSON_GAMES`: `'tic-tac-toe': 'wins'`, 주간 리더보드 `LEADERBOARD_GAMES` 미등록).
  - 계측: `GameTicTacToe.tsx:13, 87` (`recordResult` 호출 — `outcome: 'draw'` 누락, `recordFinish` 미호출), `gameStats.ts:72-83`.
  - 규칙·AI·UI: `engine.ts:8, 12, 24-33, 38-55, 57-84, 88-103, 109-126, 129-133, 139-141`, `GameTicTacToe.tsx:16, 42-43, 48, 55, 92-96, 106-124, 126-143, 145-152, 154-157, 162-171, 173-188, 190-194, 198-220, 222-263`, `gardenRollout.ts:48` (배치 `b`, `GARDEN_PAPER_BOARD` `:205-227` 미포함).
  - **`registry.ts:465-491` · `gameIntros.ts:37-38` · `objectives.ts:13` · `measured.ts:328-337` · `gameMeta.ts:76` ↔ 실제 코드 규칙 모순 0건**.
  - **페이지 외부 컬렉션 카피 모순 1건**: `src/lib/games/collections.ts:97-111` (`two-player-games`, `:104`에 `'tic-tac-toe'` 포함)에서 *"pass-and-play with a friend on the same device"*로 안내하지만, 실제 `GameTicTacToe.tsx`는 CPU 전용이며 `registry.ts:488` FAQ도 *"You play against the computer"*로 명시함.
- **자동 게이트 현황 (`6a4ccf4`)**:
  - `e2e/garden-frame.spec.ts` `[b] tic-tac-toe`: **통과** (390·1440 글자 대비·광고 150px; 비텍스트 대비는 미검사).
  - `e2e/smoke.spec.ts` `tic-tac-toe`: **통과** · `node scripts/checks/consistency.mjs`: **모순 0건** (118쪽 중 모순 0·미연결 0).
  - `vitest`: `tictactoe/engine.test.ts` (19), `gameStats.consistency.test.ts` (110), `strategyClaims.test.ts` (32) → **161/161 통과**. 단 **`GameTicTacToe.test.tsx` 컴포넌트 테스트 파일 부재**.
  - 빌드 ESLint 경고: `GameTicTacToe.tsx`·`tictactoe/engine.ts` **0건**.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`ttt-blind-1-1222`, `ttt-blind-2-1222`, `ttt-blind-3-1222`)에게 **익명 PNG 12장과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 첫 10초 | 조작감 | 손맛 | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `ttt-blind-1-1222` | **3.4** | 1 | 2 | 1 | 1 | 0 | 1 | 2 | 0 | 8 |
| `ttt-blind-2-1222` | **2.8** | 1 | 1 | 0 | 1 | 0 | 1 | 1 | 0 | 5 |
| `ttt-blind-3-1222` | **3.0** | 1 | 1 | 0 | 1 | 0 | 1 | 2 | 0 | 6 |
| **집계** | **평균 3.07 (표기 3.1)** · **편차 0.6 ≤ 2.0 (판독 확정)** | 중앙값 1 | 1 | **0** | 1 | **만장일치 0** | 1 | 2 | **만장일치 0** | **중앙값 6** |

- **3인 만장일치 핵심 시각·경험 결함**:
  1. **[치명] 결과 모달의 3목 보드 전면 차단 + 무승부 적색 패배 오표시**: 승·무·패 모달이 3×3 보드 전체와 3목 승리선을 즉시 덮어 버려 복기(`View board`)가 불가능하며, 무승부(`It's a draw`)가 패배(`Computer wins`)와 동일한 코랄-레드(`variant="lose"`)로 표시됨.
  2. **[치명] 세계관 충돌·빈 셀 저대비·평면 폰트·상태 단서 부재 (`세계관` 3/3 만장일치 `0/3`)**: 따뜻한 크림 정원 허브 속 다크 네온 보라 박스(`14.06~15.06:1`), 거의 보이지 않는 빈 셀(`1.12:1` 등 비텍스트 대비 5건 실패), 평면 시스템 폰트 `X`/`O`, 직전 수 하이라이트·현재 턴 표시 전무.
  3. **[우선] 모바일 390/360 HUD 2줄 붕괴·터치 미달·UX #8·라벨 불일치**: `Draw 0`이 `Easy`/`Hard` 줄로 흘러내리는 2줄 `76px` 헤더, `easy`/`hard` `28px`(`<44px`, `ux-audit` 2건), `New Game` 전 해상도 2줄(`63×52`) 접힘 및 네온 발광 충돌, 진행 중 `New Game`/동일 난이도 재탭 무확인 초기화(UX #8), `Wins`/`Losses`/`Draw` 단복수 불일치.
  4. **[우선] 종료 후 하단 안내 잔존 및 기본 난이도 긴장 (`난이도 곡선` 3/3 만장일치 `0/3`)**: 게임 종료 후에도 하단에 `"Tap a square..."` 문구가 그대로 남으며, 상단 GOAL(`Get three of your marks in a row`)과 기본값 Hard(`unbeatable, so aim for a draw`)가 긴장을 유발(단 AI 알고리즘·기본 난이도 변경 여부는 엔진/규칙 diff 0 원칙과 분리해 범위 밖으로 명시).
- **1단계 코드 발견 사항**: `GameTicTacToe.tsx:87` 무승부 `recordResult` `'lose'` 오분류, `src/lib/games/collections.ts:97-111` `two-player-games` 2P 카피 모순(`registry.ts`/`gameIntros.ts`는 모순 0).
- **정지 캡처 한계 메모 (3인 공통)**: 420ms AI 응답 템포, WebAudio 효과음(`move`/`flip`/`win`/`lose`/`match`), 255,168 전수 열거 및 minimax 무결성, 실제 터치 지연은 정지 이미지 한계로 보류.

---

## 4. 장부 8항목 기준 채점 — 총합 `6 / 24`

> ※ 장부 8항목 총합 `6 / 24`는 블라인드 8축 중앙값 합계(`6 / 24`)와 동일하며, 실측 근거에 따라 두 축을 상호 보정했다(`난이도 곡선`: 255,168 전수 열거·300판 프로브로 minimax 0패·불법 수 0 무결성 실측 확인해 블라인드 보류 `0 → 1`, `모바일 390`: 실측 `ux-audit` `easy`/`hard` 28px 2건 `<44px`·2줄 `76px` HUD 붕괴·`New Game` 2줄 접힘·390 터치 진행 중 무확인 초기화 UX #8 반영해 블라인드 `2 → 1`).

| 항목 | 점수 | 수치·캡처·코드 근거 (`6a4ccf4`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `321~361ms`·GOAL/3×3 개념 자체는 즉시 이해되나, 빈 셀(`1.12:1`)·보드(`1.00~1.07:1`)가 거의 안 보여 첫 시선이 흩어지고, 2줄 헤더(`Draw 0`이 난이도 줄에 혼재)·`New Game` 2줄 발광 충돌, 기본값 Hard("aim for a draw")와 GOAL("three in a row") 간 목표 긴장 존재 (블라인드 `1`). |
| 2. 조작감 | **1** | 터치·클릭 착수 및 `Play again` 리셋 동작. 치명 감점: **`ux-audit` 44px 미달 2건**(`easy` `52×28`·`hard` `53×28`), **UX #8 실패**(`New Game` 1탭 4마크→0 즉시 초기화, 이미 활성인 `Hard` 재탭도 2마크→0 초기화, `GameTicTacToe.tsx:92-96, 145-152`), 보드 셀 `btn-press`/`active:` 터치 눌림 피드백 0, 키보드 화살표/1~9 단축키 0줄 (블라인드 `1`). |
| 3. 손맛 | **0** | WebAudio 5종·`anim-spawn`/`anim-pulse` 존재하나 3인 중 2인이 `0/3`: 승/패/무 즉시 불투명 네온 모달이 보드와 3목 승리선을 전면 덮어 승리 감상 beat가 0ms, 무승부 시 패배 적색 연출, AI 420ms 사고 중 턴·직전 수 반응 0, 터치 셀 눌림 피드백 0, `nat-390-g1` `118.2ms` 긴 프레임 1건 (블라인드 `0`). |
| 4. 읽기 쉬움 | **1** | `garden-frame` 글자 대비는 통과하나 **비텍스트 대비 5건 전면 실패**(`empty-cell` `1.12:1`, `ttt-board` `1.00~1.07:1`, `win-cell` `1.61:1`, `diff-group` `1.00~1.07:1`, `stat-pill` `1.00~1.06:1` 전부 `<3.0:1`), 무승부 `variant="lose"` 적색 오표시(`:170`), 승리 `O` 마크 `3.15:1` 턱걸이, 직전 수·턴 표시 0, `Wins`/`Losses`/`Draw` 단복수 불일치(`:190-194`), 종료 후 `"Tap a square"` 문구 잔존 (블라인드 `1`). |
| 5. 난이도 곡선 | **1** | 255,168 전수 열거·300판 프로브에서 minimax 무적(Hard 0승/1,800판, 불법 수 0) 검증 완료. 그러나 순수 균등 무작위 Easy(휴리스틱 승률 `89.0%`)와 무적 Hard(승률 `0.0%`, 기본값) 사이 중간 단계 부재로 체감 격차가 극심하며 Hard 동점 시 최저 인덱스 고정 응수로 판 전개가 단조로움(엔진/AI 변경은 범위 밖; 블라인드 만장일치 `0` → 실측 보정 `1`). |
| 6. 다시 하고 싶음 | **1** | `best:tic-tac-toe` `{wins,losses,draws}` 영구 저장·`stats:tic-tac-toe` 기록 동작. 감점: 무승부 비콘 `'lose'` 오분류(`:87`), 결과 모달에 `View board` 복기·승리선 감상·난이도별 다음 목표 코칭 부재, 무승부를 패배 적색으로 표시해 Hard 성취감 훼손, `quietNext` 미적용으로 `Next` 링크 과강조 (블라인드 `1`). |
| 7. 모바일 390 | **1** | 360·390·1440 첫 화면 원스크린 수용(`board.bottom 610.5 ≤ 740/844`)·`overflowX = 0`·비-API 오류 0. 감점: `ux-audit` `easy`/`hard` `52×28`/`53×28` 2건 `<44px` 실패, 360/390 헤더 2줄(`76px`) 붕괴(`Draw 0`이 난이도 줄로 밀림), `New Game` 2줄(`63×52`) 접힘, 390 터치 진행 중 무확인 초기화(UX #8) (블라인드 `2` → 실측 보정 `1`). |
| 8. 세계관 | **0** | **3인 만장일치 `0/3`**: R7b 크림 노을 정원 바깥 틀(`#fffaf0`) 안에 남보라 네온 다크 박스(`#2e2342`→`#241c4a`, `14.06~15.06:1`) + 거의 안 보이는 빈 사각형(`1.12:1`) + 평면 시스템 폰트 `X`/`O` + `GameOverlay tone="neon"`(`:257`)이 세계관과 정면 충돌 (블라인드 `0`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, 모두 엔진·저장 키·공용 셸 밖)

> **무침범·범위 경계 확인**: `src/lib/games/tictactoe/engine.ts`(255,168 규칙·minimax `bestMove`·`randomMove`·`aiMove`), 기본 난이도(`'hard'`), AI 알고리즘, 2P 모드 추가(규칙 변경), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키(`GameTicTacToe.tsx:26-39, 71-90, 81, 100`, `best:tic-tac-toe`), `recordResult` 줄(`GameTicTacToe.tsx:87`), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/`에는 수정이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] `GARDEN_PAPER_BOARD` 크림 나무/돌 정원 보드·손그림 벡터 X/O 기물·WCAG 비텍스트 ≥3:1/텍스트 ≥4.5:1 해소·직전 수/턴 표시·무승부 중립/성취 연출·`Draws` 통일**
   - **코드 근거**: `gardenRollout.ts:48, 205-227` (`GARDEN_PAPER_BOARD` 미편입 → 남보라 박스 `14.06~15.06:1` 충돌), `GameTicTacToe.tsx:222, 236-251` (비텍스트 대비 5건 `<3.0:1` 실패 특히 빈 셀 `1.12:1`, 평면 시스템 폰트 X/O, 승리 `O` `3.15:1`, 직전 수/턴 표시 0), `:170, 257` (무승부 `variant="lose"` 적색 오표시 + `tone="neon"`), `:190-194` (`Wins`/`Losses`/`Draw` 단복수 불일치).
   - **수정 내용**: ① `tic-tac-toe`를 종이 정원 판(`GARDEN_PAPER_BOARD`)으로 전환하고 크림 나무/돌 3×3 정원 보드 + 손그림 SVG 벡터 `X`/`O` 기물(색+형태 이중 부호화) + `GameOverlay tone="cozy"` 적용, ② 모든 비텍스트 경계/면 대비 **≥3.0:1** 및 텍스트/기물 대비 **≥4.5:1** 확보(5건 실패 전부 해소), ③ 직전 착수 칸 하이라이트 + 현재 턴(`Your turn (X)` / `Computer thinking…`) 상태 표시 추가, ④ 무승부 오버레이를 `variant="draw"` 중립/성취 연출로 분리(Hard 무승부 달성감 구분), ⑤ 전적 라벨 `Wins` / `Losses` / `Draws` 복수형 통일.
   - **사전 가설 Ha**: `세계관` **+1** (`0 → 1`) · `읽기 쉬움` **+1** (`1 → 2`).

2. **[Hb] 1줄 컴팩트 HUD·전적/난이도 분리·`Easy`/`Hard` ≥44px(`ux-audit` 0/0)·`New Game` `ghost` 1줄·UX #8 2탭 확인·셀 눌림/키보드 지원**
   - **코드 근거**: `GameTicTacToe.tsx:173-188, 198-220` (2줄 `76px` 헤더·`Draw 0` 흘러내림, `easy` `52×28`/`hard` `53×28` 2건 `<44px`, `New Game` 전 해상도 `63×52` 2줄 접힘·네온 강조 충돌), `:92-96, 145-152, 216` (진행 중 `New Game` 및 이미 활성인 `Hard` 재탭 시 확인 없이 즉시 초기화 UX #8), `:229-240` (보드 9칸 `btn-press`/`active:` 터치 눌림 피드백 0, 키보드 화살표/1~9 단축키 0줄).
   - **수정 내용**: ① `GameShell compactHeader` + `newGameVariant="ghost"`로 1줄 컴팩트 HUD 구축(`New Game` 1줄 고정, `Wins`/`Losses`/`Draws` 전적과 보드 상단 `Easy`/`Hard` 세그먼트 영역 분리), ② `Easy`/`Hard` 세그먼트 및 모든 버튼 **≥44px** + 보드 9칸 터치 눌림 피드백 부여(`ux-audit` `small: []`, `noFeedback: []`), ③ 진행 중(`state.board.some(Boolean) && !state.over`) `New Game`·난이도 전환 시 2탭 확인(UX #8) 및 이미 선택된 난이도 재탭 시 무오작동(no-op) 처리, ④ 화살표 이동+`Enter`/`Space` 및 `1~9` 숫자 키보드 플레이 지원.
   - **사전 가설 Hb**: `조작감` **+1** (`1 → 2`) · `모바일 390` **+1** (`1 → 2`).

3. **[Hc] 승리 3목 스트라이크 라인 700~900ms 감상 beat·`View board`/`Show result` 복기 바·상태 동기화 하단 문구·난이도별 다음 목표 코칭**
   - **코드 근거**: `GameTicTacToe.tsx:154-157` (종료 후에도 `"Tap a square..."` 하단 문구 잔존), `:237-262` (3목 달성 즉시 불투명 오버레이가 보드를 가려 승리 감상 beat 0ms, 스트라이크 라인·`View board` 복기 부재, 난이도별 코칭·`quietNext` 미적용).
   - **수정 내용**: ① 3목 승/패 확정 시 SVG 스트라이크 라인을 그리며 **700~900ms 감상 beat**(`prefers-reduced-motion: reduce`에서는 즉시) 후 결과 오버레이 표시, ② 오버레이에 `View board` / `Show result` 인라인 복기 토글 바 추가, ③ 하단 안내 문구를 진행 중/AI 사고 중/종료(승·무·패)/복기 상태와 실시간 동기화(종료 후 `"Tap a square"` 잔존 제거), ④ 난이도별 다음 목표 코칭 1줄(예: Easy 승리 후 Hard 무승부 도전, Hard 무승부 달성 칭찬/연속 무패 안내) + `GameOverlay quietNext` 적용.
   - **사전 가설 Hc**: `손맛` **+1** (`0 → 1`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+6** (장부 `6 → 12` 목표; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차 평균이 **같은 회차 전** 및 **이번 기준 전(`3.07 / 10`)** 둘 다 초과해야 통과; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `tic-tac-toe` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (엔진·공용 셸·저장 키·텔레메트리 고위험 분리·문서·e2e diff 0)**:
   - `src/lib/games/tictactoe/engine.ts`(minimax/random AI), 기본 난이도(`'hard'`), `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 줄·형식(`GameTicTacToe.tsx:26-39, 71-90, 81, 100`, `best:tic-tac-toe`), `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 변경 **0**, 새 `localStorage` 키 **0**.
   - **텔레메트리 고위험 분기 확인 (`scripts/checks/pr-guard.mjs:39`)**: `GameTicTacToe.tsx:87`(`recordResult(storageKey.replace(/^best:/, ''), { won: s.winner === PLAYER })`) 줄은 `storageKey` 식별자를 포함하므로 직접 수정 시 `pr-guard.mjs` `CONTENT_RULES`의 `high-risk`(`저장 형식(브라우저 저장 키)`)에 걸린다. 따라서 비고위험 리마스터 PR(`classifyHighRisk === []`)에서는 `:87`을 **diff 0**으로 유지하고, 무승부 `'lose'` 비콘 오분류 수정(`outcome: s.winner === 'draw' ? 'draw' : undefined`)은 별도 텔레메트리 PR(또는 2중 리뷰 고위험 PR)로 분리한다.
2. **컴포넌트 테스트 선행 보강 (`src/components/games/GameTicTacToe.test.tsx` 신규 작성)**: 현재 부재한 컴포넌트 테스트를 먼저 추가해 `6a4ccf4` 호환 정답 테스트(초기 렌더·착수·AI 응수·승/무/패 및 `best:tic-tac-toe`/`stats:tic-tac-toe` 형식·새 저장 키 0)를 먼저 통과시킨 뒤 리마스터 구현 + 2방향 오답 검사(main 호환 초록 + 새 단언 main 빨강).
3. **편집 본문 ↔ 엔진 모순 0 + R4 재판정 요청 1줄**: `pnpm build && node scripts/checks/consistency.mjs` 모순 0건, `strategyClaims.test.ts` 및 `gameStats.consistency.test.ts` 통과 확인, UI·문구가 바뀐 `/tic-tac-toe` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시 *(별도 발견된 `src/lib/games/collections.ts:97-111` `two-player-games` 2P 카피 모순은 엔진·리마스터 범위 밖 편집 카피 정리로 별도 트랙 처리)*.
4. **대비·원스크린·모바일·UX 관문**: `e2e/garden-frame.spec.ts` `[b] tic-tac-toe` 통과(390·1440 글자 대비 및 광고 150px) + 정원 보드/셀/X·O 기물 비텍스트 대비 ≥3.0:1 & 텍스트 대비 ≥4.5:1 단위 테스트 + `node scripts/ux-audit.mjs` `/tic-tac-toe` `small: []`·`noFeedback: []` + `360×740`·`390×844`·`1440×900` 첫 화면 원스크린 수용·`New Game` 1줄 + 진행 중 `New Game`/난이도 전환 2탭 확인 + 3목 스트라이크 감상 beat(`reduced-motion` 즉시)·`View board` 복기 e2e.
