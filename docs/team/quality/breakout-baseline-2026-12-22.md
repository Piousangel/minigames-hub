# Brick Breaker (`breakout`) 기준 채점·블라인드 전 점수·관문 사전 기재

> 단계: `stage:prepro` (문서·기준 캡처, 게임 코드·엔진·`RULES.md`·`package.json` 변경 0) · 근거: D-1204-05 · D-1209-06 ⑤⑥ · D-1210-01 ③④ · D-1210-07
> 측정·캡처 기준 SHA: **`338506ebb796db7916568d34ad3418f89f19d621`** (`338506e`, 측정 시점 `origin/main` head)
> 캡처 경로: `docs/team/quality/captures/breakout/breakout-338506e-before-{360x740,360x780,390,1440}-*.png` (12장) · 계측 로그 `docs/team/quality/captures/breakout/breakout-338506e-before-log.json` (전부 `?ref=qa`, `/api/**`·`/s/**` 차단)

---

## 1. 수정 전 효과 측정 기준값 (`결과 이벤트 ÷ view(사람)`)

- **14일 미점검 순위표 (`docs/daily/metrics/2026-12-21.md` ~ `2026-12-23.md`)**: `breakout`은 `12-21` **50위(`0명/0건`)**, `12-22` **52위(`0명/0건`)**, `12-23` **51위(`0명/0건`)**를 기록했으며(`12-20` 50위 `0명/0건`), 이번 기준 채점으로 장부 `미점검`에서 빠져 이후 순위표 대상 집합에서 자동으로 제외된다. (장부 미점검 최상위 후속: 표 순서 **`rock-paper-scissors`**, `12-23` 14일 사람 수 1위 **`duplex`** `4명/4건`.)
- **7일 창 (`게임×결과` 상위 10 표)**: 최근 3일 지표(`2026-12-21` ~ `2026-12-23`) 모두 상위 10 표 미등재(14일 누적 `0명/0건`).
- **기준값 판정**: `view 0`, `n = 0 < 30` → **`표본 부족`** (추정·가공 비율 0).
- **계측 확인 (정상)**: `src/components/games/GameBreakout.tsx:27, 70, 82-85`에서 게임 종료(`s.over || s.won`) 시 `recordedRef` 1회 게이팅으로 `recordResult(storageKey.replace(/^best:/, ''), { won: s.won })`(`:84`)를 호출해 `stats:breakout` (`{"plays":1,"wins":0}`) 및 `/api/hit` `'lose'`/`'win'` 비콘을 정상 송신한다(`src/lib/games/gameMeta.ts:74` 비-endless 규약 적합, `src/lib/gameStats.ts:72-84`). 자연 플레이 3판 중 종료 완주 2판(`nat-390-g1`, `nat-1440-g3`)에서 `'lose'` 비콘 및 `stats:breakout`·`best:breakout` 저장이 실측 확인됨.

---

## 2. 실측 환경 및 Playwright 자연 플레이·조작/접근성 프로브 요약 (`338506e`, 프로덕션 `out/`)

- **자연 플레이 3판** (`Math.random`·`Date.now`·정상 모션 그대로, `/breakout?ref=qa`, `/api/**`·`/s/**` 차단):

| 판 ID | 뷰포트·입력 | 첫 준비(ms) | 실측 시나리오 | `best:breakout` / `stats:breakout` | `/api/hit` 이벤트 | 비-API 콘솔/페이지 오류 | 특수 검증 |
|---|---|---:|---|---|---|---|---|
| `nat-390-g1-touch-play-gameover-reload` | `390×844` 터치 | 389 | 초기 `Score 0 · Best 0 · Lives 3` → 터치 발사·패들 추적으로 `30`점 득점 후 3구 낙하 게임오버 → 새로고침 복원 | `"30"` (리로드 후 `"30"` 복원) / `{"plays":1,"wins":0}` | `pageview, view, lose, next_show, dwell×2, pageview, view` | 0 / 0 *(차단 14건 제외)* | **`isBest` 버그 실측 확정**(`Score 30`이 초기 `Best 0`을 경신했음에도 모달 제목이 `New best!`가 아닌 **`Game over`**로 표시, `GameBreakout.tsx:75-78`), 종료 모달 보드 세로 팽창 **`+72px`** (`358→430`) |
| `nat-390-g2-touch-ux8-mute-mobilecopy-reload` | `390×844` 터치 | 380 | 모바일 카피 감사 → 발사·1벽돌 격파(`Score 10`, 남은 벽돌 `47`) → 헤더 `New Game` 1탭 → Mute 토글 → 리로드 복원 | `"10"` (리로드 후 `"10"` 복원) | `pageview, view, dwell×2, pageview, view` | 0 / 0 *(차단 12건)* | **UX #8 실패**(진행 중 헤더 `New Game` 1탭이 확인 없이 `Score 10→0`·`48`벽돌로 즉시 초기화), **모바일 데스크톱 카피 잔존**(`"Drag or move with your mouse / ← →. Space, click, or tap to launch."` + GOAL `"Break every brick without dropping the ball. · ↔"`), Mute `"1"→"0"` 정상 |
| `nat-1440-g3-desktop-keyboard-gameover-reload` | `1440×900` 키보드+마우스 | 386 | `Space` 발사 → 화살표 키 패들 추적(`Score 30`) → 3구 낙하 게임오버 → 새로고침 복원 | `"30"` (리로드 후 `"30"` 복원) / `{"plays":1,"wins":0}` | `pageview, view, next_seen, lose, next_show, dwell×2, pageview, view, next_seen` | 0 / 0 *(차단 16건)* | `Space` 발사·화살표 이동·`best:breakout` 저장/리로드 복원 정상; `Score 30` 경신에도 모달 제목 `Game over` 동일 재현 |

- **조작·접근성·생명주기 프로브 (`390×844` 터치 + `1440×900` 데스크톱)**:
  - **터치·패들 조작 (`390×844`)**: `PlayZone`(`top: 0.12`, `bottom: 0`, `358×315px`, 캔버스의 `88%`)에 `touch-action: none` 적용(`canvas`는 `touch-action: pan-y`, 상단 12% 스크롤 띠 `43px`). 드래그 1:1 추적(`fx=80→80`, `fx=400→400`)은 정상이나, **① `onPointerDown`이 패들 위치를 이동시키지 않음**(`fx=96` 탭 후 `paddleX=240` 고정, `tapRepositionsPaddle: false`), **② `setPointerCapture` 부재**로 보드 바깥 드래그 추적 끊김(`tracksOutsidePlayZoneWithPointerCapture: false`), **③ 엄지 직접 가림**(패들 CSS 높이 `9px`, 하단 여백 **`17.9px`** `< 44px` 손가락 직경, 전용 하단 엄지 레일 부재).
  - **키보드·가드·일시정지 (`1440×900`)**: `ArrowLeft`/`ArrowRight` 이동·`Space` 발사만 동작. **`A`/`D` 키 미지원**(`adKeysWork: false`), **일시정지 버튼·단축키(`Space`/`P`/`Escape`) 전무**(`pauseWorksViaSpacePEscape: false`), **`visibilitychange` 자동 일시정지 미구현**(`hidden` `250ms` 동안 볼 `(279,334)→(272,254)` 계속 이동), **수정자(`Ctrl`/`Meta`/`Alt`+`ArrowLeft`)·`isComposing`·`repeat` 가드 전무**(전부 `preventDefault()` 가로채기·`repeat Space`로 볼 발사), **`window blur` 시 화살표 키 고착**(`paddleX 288→168`), **종료 모달 포커스된 `Try again`에서 `Space` 키가 `window keydown`에 가로채여 작동 불가**(`overlaySpaceSwallowedOnFocusedTryAgain: true`), 캔버스 `role: null`·`tabIndex: null`·보드 내 `aria-live` `0`건.
  - **`prefers-reduced-motion: reduce` 프로브 (`390×844` 터치)**: `boardAnimName: "none"`, 플레이 중 캔버스 파티클 `0`·트레일 `0`, 승리 모달 콘페티 `confettiDrawnPixels: 0`은 정상 억제. **치명 DOM 누수 실측**: `GameBreakout.tsx:348`이 `GameShell`에 `float: true`(`'above'` 아님)를 전달해 `GameShell.tsx:45`의 `skipFloat` 분기를 타지 못하고, `animation: none` 상태에서 `onAnimationEnd`가 영원히 호출되지 않아 완주 시 **`.anim-float` DOM 요소 `45`개가 Score 칩 위에 영구 고착**(`stuckAnimFloatCount: 45`).
  - **`AudioContext` 및 `requestAnimationFrame` 생명주기 (`1440×900`)**: **대기(`idle`, `400ms`당 `48`회)·게임오버(`over`, `400ms`당 `49`회) 상태에서 rAF가 멈추지 않고 연속 공회전**(`spinsContinuouslyWhileIdle: true`, `spinsContinuouslyWhileGameOver: true`). 단, SPA 홈(`/`) 언마운트 시 `AudioContext` `1/1 close`(`leaked: 0`), `activeRafCount: 0`, 언마운트 후 `400ms` 잔존 rAF `0`건으로 언마운트 누수는 없음.

- **결정적 장면 캡처 12장** (`-det`, 각 장면 독립 브라우저 컨텍스트, 고정 `mulberry32(20261222)` · `Date=2026-12-22T12:00:00Z`, `scrollY = 0`):

| 블라인드 | 파일 접미사 | 폭 (PNG 해상도) | 보드 카드(`y` · 폴드 초과) | 헤더 · 보드 · 캔버스 · 모달 | 장면 설명 |
|---|---|---|---|---|---|
| `01.png` | `360x740-1first` | `360×740` (`720×1480`) | `360×500` (`206.5..706.5`, `0px`) | 헤더 `328×76` (**2행**) · 캔버스 `328×328` · `CLS 0` | 소형 짧은 모바일 첫 화면 (`Score 0 · Best 0 · Lives 3`, 초기부터 HUD 2행·`New Game` 2줄 래핑, 다크 퍼플 슬랩 `14.06:1`, 모바일 `mouse/Space/click` 오표기, 하단 `PLAY NEXT` 상단 잘림) |
| `02.png` | `360x780-2play-det` | `360×780` (`720×1560`) | `360×500` (`206.5..706.5`, `0px`) | 헤더 `328×76` (**2행**) · 캔버스 `328×328` · `CLS 0` | 소형 모바일 중반 플레이 (`Score 500 · Best 500 · Lives 3`, 남은 벽돌 `26`, `+20` 팝업이 HUD 상단 보라 경계 밖으로 이탈·잘림) |
| `03.png` | `390-1first` | `390×844` (`780×1688`) | `390×530` (`206.5..736.5`, `0px`) | 헤더 `358×76` (**2행**) · 캔버스 `358×358` · `CLS 0` | 모바일 390 첫 화면 (`Score 0 · Best 0 · Lives 3`, 무테두리 캔버스 벽면 `1.00:1`, OS 3D `🔊`, 발사 안내·조준선 전무, `mouse / ← → / Space, click` 오표기) |
| `04.png` | `390-2launch-det` | `390×844` (`780×1688`) | `390×530` (`206.5..736.5`, `0px`) | 헤더 `358×76` (**2행**) · 캔버스 `358×358` · `CLS 0` | 모바일 390 발사 직후 (`Score 30 · Best 30 · Lives 3`, 벽돌 `45`개 잔존, `+10` 팝업 상단 이탈, 콤보·파워업·일시정지 전무) |
| `05.png` | `390-3midrally-det` | `390×844` (`780×1688`) | `390×530` (`206.5..736.5`, `0px`) | 헤더 `358×76` (**2행**) · 캔버스 `358×358` · `CLS 0` | 모바일 390 중반 랠리 (`Score 500 · Best 500 · Lives 3`, 벽돌 `26`개 잔존, 단발 브릭·고정 속도·콤보/파워업 부재, `+20` 상단 이탈) |
| `06.png` | `390-4lifeloss-det` | `390×844` (`780×1688`) | `390×530` (`206.5..736.5`, `0px`) | 헤더 `358×76` (**2행**) · 캔버스 `358×358` · `CLS 0` | 모바일 390 생명 감소 + 음소거 (`Score 60 · Best 60 · Lives 2`, 벽돌 `42`개, 패들 위 재발사 대기 안내·일시정지 버튼 0, OS 3D `🔇`) |
| `07.png` | `390-5ux8-reset-det` | `390×844` (`780×1688`) | `390×530` (`206.5..736.5`, `0px`) | 헤더 `358×76` (**2행**) · 캔버스 `358×358` · `CLS 0` | 모바일 390 진행 중(`Score 500`, 벽돌 `26`개) 헤더 `New Game` 1탭 직후 (`Score 0 · Best 500 · Lives 3`, `48`벽돌 즉시 초기화 — UX #8 위반) |
| `08.png` | `390-6gameover-det` | `390×844` (`780×1688`) | `390×582` (`206.5..788.5`, `0px`) | 보드 `358×430` (**팽창 `+72px`**) · 카드 `358×406` · `Try again` **`94.1×36`** · `Submit` **`74×38`** · 링크 **`177.2×16`** · `CLS 0.02` | 모바일 390 게임오버 모달 (`Score 140 · Best 140` 경신에도 `Game over` 오표기, 3건 `<44px`, `more?` 고아 줄바꿈, 모달 `Try again` vs 하단 `Press New Game` 충돌) |
| `09.png` | `390-7victory-det` | `390×844` (`780×1688`) | `390×582` (`206.5..788.5`, `0px`) | 보드 `358×430` (**팽창 `+72px`**) · 카드 `358×406` · `Play again` **`100.8×36`** · `Submit` **`74×38`** · 링크 **`177.2×16`** · `CLS 0.02` | 모바일 390 승리 모달 (`You cleared it!`, `Score: 1680` vs `Your best 1,680` 포맷 불일치, 다음 스테이지 없이 고정 만점 1,680 종료) |
| `10.png` | `1440-1first` | `1440×900` (`1440×900`) | `768×540` (`201.4..741.4`, `0px`) | 헤더 `400×44` (**1행**) · 캔버스 `400×400` (`52.1%`) · `CLS 0` | 데스크톱 첫 화면 (크림 정원 속 `768px` 다크 퍼플 슬랩 안 좁은 `400px` 캔버스·좌우 48% 공백, `Score 0 · Best 0 · Lives 3`) |
| `11.png` | `1440-2play-det` | `1440×900` (`1440×900`) | `768×572` (`201.4..773.4`, `0px`) | 헤더 `400×76` (**2행 붕괴**) · 캔버스 `400×400` · `CLS 0.01` | 데스크톱 중반 플레이 (`Score 470 · Best 470`, 3자리 점수 도달 시 헤더가 1행 `44px`→2행 `76px`로 붕괴해 보드 `+32px` 하강 점프 + `+40` 상단 이탈) |
| `12.png` | `1440-3gameover-det` | `1440×900` (`1440×900`) | `768×552` (`201.4..753.4`, `0px`) | 보드 `400×400` (정원 카드 `+12px`) · 카드 `376.2×386` · `Try again` **`94.1×36`** · `CLS 0.02` | 데스크톱 게임오버 모달 (`Score 140 · Best 140`, 헤더 `New Game` vs 모달 `Try again` vs 하단 `Press New Game` 3중 충돌, 저대비 `Submit` `3.21:1`) |

- **핵심 코드 결함 원인 (`src/components/games/GameBreakout.tsx` · `src/lib/games/breakout/engine.ts`)**:
  1. **[치명] 단일 스테이지·48 단발 벽돌·고정 속도·고정 만점 `1,680`점으로 난이도 곡선 `0/3` 및 리더보드 무력화 (`engine.ts:12-28, 79-97, 226-253`, `leaderboard.ts:36`)**: `COLS=8, ROWS=6`(48개 1HP 벽돌), `BALL_SPEED=5.2` 고정 단일 판만 존재해 스테이지 승급·2HP 벽돌·콤보 배수·파워업이 전무하다. 완주 시 누구나 정확히 `1,680`점(`8×(60+50+40+30+20+10)`)에서 종료되어 주간 리더보드(`leaderboard.ts:36`) 변별력이 완전히 무력화된다.
  2. **[치명] HUD 줄바꿈·mid-game 붕괴(`CLS`) + 모달 보드 팽창(`+72/+102px`) + `+N` 점수 팝업 상단 이탈·`reduced-motion` 45개 고착 (`GameBreakout.tsx:346-387`, `GameShell.tsx:45-86, 174-208`, `GameOverlay.tsx:92-116`)**: `compactHeader` 미사용으로 모바일(`360`/`390`)은 처음부터 2행 `76px`, 데스크톱(`1440`)은 3자리 점수 시 플레이 도중 1행 `44px`→2행 `76px`로 붕괴하며, `float: true` 때문에 `+10`/`+20`/`+40`이 벽돌 타격점이 아닌 HUD 상단 경계 밖으로 이탈하고 `reduced-motion`에서는 `onAnimationEnd` 미발화로 **45개 고착 누수**가 발생한다. `GameOverlay`에 `compact`/`keepSeat`/`quietNext`가 빠져 `360px` `+102px`·`390px` `+72px` 보드 팽창 및 소형 타깃 3건(`36px`/`38px`/`16px`)이 발생한다.
  3. **[치명] 포털 세계관 단절(`14.06:1`) · WCAG 대비 실패(플레이 비텍스트 8건 / 모달 텍스트 1건+비텍스트 12건) · 색각 비대응 평면 벽돌 (`GameBreakout.tsx:45-47, 110-132, 358-386`, `gardenRollout.ts:145, 200-237`)**: `GARDEN_PAPER_BOARD` 미편입으로 크림 정원(`#fffaf0`) 안에 다크 퍼플·네온 핑크(`#2e2342`/`#ff9ecb`, `14.06:1`) 슬랩이 놓이고, 무테두리 캔버스 벽면(`1.00:1`)·칩/음소거 테두리(`1.67:1`)·행0/행5 벽돌 하단(`2.57:1`/`2.25:1`)·트레일(`2.29:1`)·비활성 `Submit` 글자(`3.21:1 < 4.5`)·모달 테두리(`1.67~2.57:1`)가 모두 FAIL이며, OS 3D `🔊`/`🔇` 및 색상만 다른 평면 벽돌로 색각 이중 부호화가 없다.
  4. **[치명] 모바일 엄지 가림·터치/키보드 조작 공백·일시정지/자동정지 부재·UX #8 위반·rAF 공회전 (`GameBreakout.tsx:182-336`, `PlayZone.tsx:24-27`)**: `PADDLE_Y=444`(`390px` 하단 여백 `17.9px`)로 엄지가 패들·볼을 직접 가리고, `onPointerDown` 패들 위치 이동·`setPointerCapture`·일시정지·`visibilitychange` 자동 정지·`blur` 키 해제·`A/D` 키·수정자/`isComposing`/`repeat`/오버레이 가드가 전부 빠져 있다. 진행 중 `New Game` 1탭 무확인 초기화(`UX #8` 실패), `Try again` 포커스 시 `Space` 가로채기, `idle`/`over` 상태 rAF 연속 회전(`48~49회/400ms`)도 실측 확정됐다.
  5. **[치명] `isBest` 버그 · 모바일 데스크톱 카피 잔존 · 모달/하단 재시작 안내 충돌 · `1680` vs `1,680` 포맷 불일치 (`GameBreakout.tsx:75-79, 338-343, 374-385`)**: `updateBestScore`는 벽돌 격파 프레임에만 `true`를 반환하고 낙하 게임오버 프레임에는 `false`를 반환하므로 `if (s.over) setIsBest((v) => v || beat)`가 항상 `false`가 되어 신기록 갱신 후 패배해도 `New best!`가 뜨지 않는다. 모바일에도 `"mouse / ← →. Space, click"`가 그대로 노출되며, 모달 `Try again`/`Play again`과 하단 `"Press New Game"`이 충돌하고 `Score: 1680` vs `Your best 1,680` 숫자 표기가 어긋난다.

- **레이아웃·터치·대비·UX 실측 (`338506e`)**:
  - **가로 넘침·HUD·CLS·폴드 클리핑·모달 팽창**: 전 뷰포트 `overflowX = 0`, `gardenBoardFoldClipPx = 0px`, `boardFoldClipPx = 0px`, `hintFoldClipPx = 0px`. HUD: `360×740`·`360×780`·`390×844` **2행 `76px`**, `1440×900` 초기 **1행 `44px`** → 중반 **2행 `76px`** (`CLS 0.01~0.02`). 모달 팽창: `360×740`·`360×780` **`boardStretchPx +102px`** (`328→430`, 정원 카드 `+82px`), `390×844` **`+72px`** (`358→430`, 정원 카드 `+52px`, `CLS 0.02`), `1440×900` 보드 `0px`(정원 카드 `+12px`, `CLS 0.02`).
  - **터치 타깃 `< 44px` 및 `scripts/ux-audit.mjs` (`390×844` 터치)**:
    - 공식 `scripts/ux-audit.mjs` (초기 화면): `small: []` (`0건`), `zoomInputs: []`, `meta: "width=device-width, initial-scale=1"`, `overflowX: 0`, `noSelectCallout: 0`, `touchNone: ["div 358x315"]`, `noFeedback: []`.
    - 종료 모달 상태 실측 (보드 내부 `<44px` 3건): `Try again` **`94.1×36px`** / `Play again` **`100.8×36px`**, `Submit` **`74×38px`**, `See this week's leaderboard` **`177.2×16px`**.
  - **대비 실측 (WCAG 2.1, `390×844`, `[data-garden-board]` `#2e2342` 기준) — 플레이 텍스트 0건+비텍스트 8건 / 모달 텍스트 1건+비텍스트 12건 실패**:
    - 판 vs 바깥 크림 종이 `#fffaf0`: **`14.06:1`** (정원 세계관 단절).
    - **텍스트 통과**: `score/best/lives-label`·`hint-text` `#cdbde8`/`#2e2342` (`8.39:1`), `score/best/lives-value` `#ff9ecb`/`#2e2342` (`7.67:1`), `header-new-game`·`overlay-primary-cta` `#1c1917`/`#ff9ecb` (`9.16:1`), `overlay-title` (`7.48:1` 패배 / `8.72:1` 승리), `overlay-score`·`overlay-leaderboard-link` (`8.43:1`), `overlay-goal-hint` (`10.76:1`), `overlay-score-input-text` (`13.29:1`), `overlay-next-link` (`10.06:1`).
    - **텍스트 실패 (모달 1건)**: ① `overlay-score-submit-btn` (비활성) `#5f7fac` on `#2f2a58` = **`3.21:1`** (`< 4.5:1` FAIL).
    - **비텍스트 실패 (플레이 8건 / 모달 12건, `< 3.0:1`)**: ① `stat-pill-bg-vs-garden-board` `#2e2342`/`#2e2342` = **`1.00:1`**, ② `stat-pill-border-vs-garden-board` `#514566`/`#2e2342` = **`1.67:1`**, ③ `mute-btn-bg-vs-garden-board` `#2e2342`/`#2e2342` = **`1.00:1`**, ④ `mute-btn-border-vs-garden-board` `#514566`/`#2e2342` = **`1.67:1`**, ⑤ `breakout-board-bg-vs-garden-board` `#2e2342`/`#2e2342` = **`1.00:1`** (무테두리), ⑥ `canvas-brick-row0-bot-vs-bg` `#c73923`/`#342a48` = **`2.57:1`**, ⑦ `canvas-brick-row5-bot-vs-bg` `#235fc7`/`#342a48` = **`2.25:1`**, ⑧ `canvas-ball-trail-max-vs-bg` `#745936`/`#2c2240` = **`2.29:1`**, ⑨ *(모달)* `overlay-card-bg-vs-board` `#2a214f`/`#2e2342` = **`1.00:1`**, ⑩ *(모달)* `overlay-card-border-vs-board` `#82555c`/`#2e2342` = **`2.37:1`** (승리 `#546c5f`/`#2e2342` = **`2.57:1`**), ⑪ *(모달)* `overlay-score-input-border-vs-card` `#4e4471`/`#2a214f` = **`1.67:1`**, ⑫ *(모달)* `overlay-score-submit-btn-border-vs-card` `#485784`/`#2a214f` = **`2.08:1`** *(통과: `canvas-paddle-normal` `7.14:1`, `canvas-paddle-flash` `12.31:1`, `canvas-ball` `14.89:1`, 행1~4 벽돌 `5.95~9.07:1`)*.

- **코드 핵심 줄 번호 (`nl -ba`, `338506e` 기준) 및 카피 대조**:
  - 저장·병합·리더보드: `GameRenderer.tsx:168-169` (`storageKey="best:breakout"`), `GameBreakout.tsx:75, 277-280` (`localStorage.getItem(storageKey)` + `updateBestScore`), `bestScore.ts:9-29`, `mergeRules.ts:31` (`'breakout': 'max'`), `leaderboard.ts:36` (`breakout: { label: 'Score' }`).
  - 계측: `GameBreakout.tsx:27, 70, 82-85` (`recordResult(storageKey.replace(/^best:/, ''), { won: s.won })`), `gameMeta.ts:74`, `gameStats.ts:72-84`.
  - 규칙·엔진·UI 결함 지점: `engine.ts:9-30` (`FIELD_W/H=480`, `COLS=8`, `ROWS=6`, `BRICK_H=20`, `PADDLE_W=84`, `PADDLE_H=12`, `PADDLE_Y=444`, `PADDLE_SPEED=8`, `BALL_R=6`, `BALL_SPEED=5.2`, `START_LIVES=3`), `:79-97` (`brickPoints`, `buildBricks` 48단발), `:104-117` (`newGame`), `:122-150` (`movePaddleTo`, `movePaddleBy`, `launch`), `:161-256` (`step` 1프레임 1벽돌·전멸 시 고정 1,680 승리); `GameBreakout.tsx:45-47` (`rowHue`), `:50-70` (상태·ref), `:73-86` (`syncHud`, `:75-78` `isBest` 버그), `:88-96` (`spawnParticles`), `:99-180` (`draw` 무테두리·단색 그라디언트 벽돌), `:182-243` (`frame` 일시정지 없음·`idle`/`over` rAF 연속 공회전), `:260-291` (`restart` `:260-271` UX #8 무확인 초기화·`useEffect` `:273-291`), `:294-313` (`doLaunch`, `onPointerMove`, `onPointerDown` 패들 미이동·포인터 캡처 누락), `:316-336` (키보드 `ArrowLeft/Right`/`Space`만 처리·`A/D`/수정자/`isComposing`/`repeat`/`blur`/오버레이 가드 전무), `:338-343` (모바일 데스크톱 카피·모달과 충돌하는 재시작 힌트), `:346-387` (`GameShell` 헤더 프롭 `:346-357` `compactHeader` 미사용·`float: true` `:348`·`PlayZone top={0.12} bottom={0}` `:370-373`·`GameOverlay tone="neon"` `36px` 버튼 `:374-385`); `PlayZone.tsx:24-27`, `GameShell.tsx:45-86, 174-208`, `GameOverlay.tsx:92-116, 149-227`, `gardenRollout.ts:145, 200-237`, `loadingBox.ts:32`.
  - **카피 ↔ 코드 대조 (규칙 모순 0건)**: `registry.ts:412-437`, `gameIntros.ts:33-34`, `objectives.ts:11`, `collections.ts:140` 모두 8×6=48벽돌·행별 60→10점(만점 1,680)·고정 볼 속도·3생명·패들 가장자리 최대 60° 반사와 일치한다.
- **자동 게이트 현황 (`338506e`)**:
  - `vitest`: `breakout/engine.test.ts` (19), `gameStats.consistency.test.ts` (110), `metrics-unscored-rank.test.mjs` (18), `GameShell.test.tsx` (11), `strategyClaims.test.ts` (32), `trademarkNames.test.ts` (6), `gardenRollout.test.ts` (5), `mergeRules.test.ts` (8) → **209/209 통과** *(단 `GameBreakout.test.tsx` 부재)*.
  - `node scripts/checks/consistency.mjs`: `게임 118쪽 · 모순 게임 0쪽 · 코드 미연결 0쪽`.
  - `e2e/smoke.spec.ts:568-572` (`breakout`: 캔버스·점수판 가시성만 검증), `e2e/garden-frame.spec.ts:244-247` (`data-world="garden"`·토큰만 검사)이므로 HUD 2행 붕괴·모달 `+72/+102px` 팽창·`<44px` 3건·WCAG 비텍스트 8~12건/텍스트 1건 실패·`reduced-motion` 45개 고착·`isBest` 버그·키보드/일시정지/UX #8 공백은 미검출.

---

## 3. 독립 블라인드 혹평 전 점수 (D-1210-07 정본)

작성 세션과 완전히 분리된 **신규 독립 블라인드 리뷰어 3명**(`bo-blind-1-1222`, `bo-blind-2-1222`, `bo-blind-3-1222`)에게 **익명 PNG 12장(격리 블라인드 번들 `bo-blind-1222`, PNG `IHDR/IDAT/IEND`만 유지·`mtime 2026-12-22T00:00:00.000Z` 통일)과 장면표·루브릭만** 전달(코드·장부·가설·계측 로그 0)해 단독 채점한 결과:

| 리뷰어 | 전체 혹평(/10) | 판정 | 첫 10초 | 조작감 | 손맛 | 읽기 쉬움 | 난이도 곡선 | 다시 하고 싶음 | 모바일 390 | 세계관 | 8축 합계(/24) |
|---|---:|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `bo-blind-1-1222` | **3.5** | 출시 불가 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 7 |
| `bo-blind-2-1222` | **3.5** | 출시 불가 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 7 |
| `bo-blind-3-1222` | **3.6** | 출시 불가 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 | 7 |
| **집계** | **평균 3.53** · **편차 0.1 ≤ 2.0 (3/3 전원 출시 불가 · 완전 만장일치)** | **출시 불가** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 만장일치 0** | **3/3 전원 1** | **3/3 전원 1** | **3/3 전원 1** | **3/3 완벽 일치 7** |

- **3인 공통 치명 결함 TOP 5**:
  1. **[치명] 1스테이지·48 단발 브릭·고정 만점 `1,680`점으로 난이도 곡선(`0/3`) 및 리더보드 무력화**: 스테이지 승급·2HP 벽돌·콤보·파워업·속도 변화가 전무해 완주 시 누구나 `1,680`점에 고정되며 리더보드 경쟁 동기 붕괴(`01~12.png`, `engine.ts:12-28, 79-97, 252`).
  2. **[치명] 모바일 상시 2줄 HUD(`76px`) 및 데스크톱 3자리 점수 mid-game HUD 2줄 붕괴(`CLS`)**: `360`/`390`은 초기부터 `Lives`가 2행으로 떨어지고 `New Game`이 2줄로 깨지며, `1440px`은 플레이 중 3자리 점수에 도달하는 순간 `44px→76px`로 붕괴해 보드가 `+32px` 하강 점프(`01~12.png`, `GameBreakout.tsx:346-357`).
  3. **[치명] `+10`/`+20`/`+40` 점수 팝업이 타격점이 아닌 HUD 상단 경계 밖으로 이탈·잘림**: 타격 피드백이 벽돌 위치가 아니라 `Score` 칩 위 다크 보드 최상단 밖으로 튀어나가며, `reduced-motion`에서는 `45`개 영구 고착 누수까지 유발(`02`/`04`/`05`/`11.png`, `GameBreakout.tsx:348`, `GameShell.tsx:45-86`).
  4. **[치명] 크림 포털과 충돌하는 다크 퍼플·네온 핑크 슬랩(`14.06:1`) · OS 3D 이모지(`🔊`/`🔇`) · 저대비 벽면(`1.00:1`)/`Submit`(`3.21:1`) · 색각 비대응 평면 브릭**: 정원 세계관과 전면 단절되고 캔버스 좌우·하단 경계가 보이지 않으며 행별 벽돌이 단순 색상 차이뿐(`01~12.png`, `gardenRollout.ts:145, 200-237`).
  5. **[치명] 모바일 데스크톱 카피(`mouse`/`← →`/`Space`/`click`) · 하단 패들 엄지 가림(`17.9px`) · `PLAY NEXT` 잘림 · 모달/하단 재시작 안내 모순 · `1680` vs `1,680` 포맷 불일치**: `360×740` 하단 `PLAY NEXT` 절단, 종료 모달 보드 팽창(`+72/+102px`)·`<44px` 타깃 3건(`36`/`38`/`16px`), 모달 `Try again`/`Play again`과 하단 `Press New Game` 충돌 및 `Score: 1680` vs `Your best 1,680` 표기 불일치(`01`/`08`/`09`/`12.png`).
  - **[코드·실측 추가 확정 결함]**: `isBest` 버그(신기록 경신 후 게임오버 시 `New best!` 미표시), UX #8 1탭 무확인 초기화, 일시정지·`visibilitychange` 자동 정지·`A/D`·수정자/`isComposing`/`repeat`/`blur`/오버레이 가드 부재, 포커스된 `Try again` `Space` 가로채기, `idle`/`over` rAF 연속 공회전(`48~49회/400ms`).

---

## 4. 장부 8항목 기준 채점 — 총합 `7 / 24`

> ※ 장부 8항목 `[1, 1, 1, 1, 0, 1, 1, 1]` = 총합 **`7 / 24`**는 3인 블라인드 각 축 중앙값 및 3인 개별 합계(`7·7·7`)와 **100% 완벽 일치**한다.

| 항목 | 점수 | 수치·캡처·코드 근거 (`338506e`) |
|---|---:|---|
| 1. 첫 10초 | **1** | 첫 준비 `380~389ms`·벽돌·볼·패들 규칙은 직관적이나, 초기부터 모바일 HUD 2행(`76px`)·`New Game` 2줄 래핑·미플레이 `Best 0` 오표기·발사 안내/조준선 부재·무테두리 캔버스 경계(`1.00:1`)·모바일 `mouse/Space/click` 오표기가 첫인상을 저해 (블라인드 전원 `1`). |
| 2. 조작감 | **1** | `PlayZone` 1:1 드래그·화살표 이동·`Space` 발사는 동작. 치명 감점: **모바일 패들 하단 여백 `17.9px`(엄지 직접 가림)**·`onPointerDown` 패들 미이동·`setPointerCapture` 누락·**일시정지/`visibilitychange` 자동 정지 전무**·**`A/D` 미지원**·**수정자/`isComposing`/`repeat`/`blur` 키 고착/오버레이 `Space` 가로채기**·**UX #8 1탭 무확인 초기화**·종료 모달 `<44px` 타깃 3건(`36`/`38`/`16px`) (블라인드 전원 `1`). |
| 3. 손맛 | **1** | 벽돌 10입자·볼 트레일·패들 플래시·`useGameSound`·SPA 언마운트 `AudioContext` `1/1 close`·잔존 rAF 0은 정상. 감점: `+10/+20/+40` 팝업이 타격점이 아닌 HUD 상단 경계 밖으로 이탈·잘림(`reduced-motion`에서 **45개 영구 고착**), 콤보·파워업·다단 브릭·히트스톱/패들 피드백 부재, `idle`/`over` rAF 연속 공회전(`48~49회/400ms`) (블라인드 전원 `1`). |
| 4. 읽기 쉬움 | **1** | 플레이 텍스트 대비(`7.67~9.16:1`)는 통과하나 **WCAG 비텍스트 8건(플레이)/12건(모달) + 모달 텍스트 1건(`Submit` `3.21:1`) 실패**. 무테두리 캔버스 벽면(`1.00:1`), 색각 비대응 평면 벽돌, `Lives` 단순 숫자, `Score: 1680` vs `Your best 1,680` 포맷 불일치, 모달 `Try again` vs 하단 `Press New Game` 문구 충돌, `more?` 고아 줄바꿈 (블라인드 전원 `1`). |
| 5. 난이도 곡선 | **0** | **3인 만장일치 `0/3`**: 단일 스테이지·48 단발(1HP) 브릭·고정 볼 속도(`5.2`)·고정 만점 `1,680`점뿐이며 멀티 스테이지·2HP 벽돌·콤보·파워업이 전무해 초반과 종반의 난이도 변화가 전혀 없음 (블라인드 전원 `0`). |
| 6. 다시 하고 싶음 | **1** | `best:breakout` (`max`) 영구 저장/리로드 복원·`stats:breakout`·주간 리더보드(`leaderboard.ts:36`) 연동은 정상. 감점: 고정 만점 `1,680`점으로 리더보드 상한 고착, **`isBest` 버그**로 신기록 패배 시 `New best!` 미표시(`GameBreakout.tsx:75-78`), 헤더 `New Game` vs 모달 `Try again`/`Play again` vs 하단 힌트 3중 충돌 (블라인드 전원 `1`). |
| 7. 모바일 390 | **1** | `overflowX = 0`·폴드 클리핑 `0px`은 유지되나, **`360`/`390` 상시 2행 `76px` HUD**, 종료 모달 **`boardStretchPx +72px`(390)/`+102px`(360)** 팽창, `<44px` 모달 타깃 3건(`36`/`38`/`16px`), 하단 패들 `17.9px` 엄지 가림, `PlayZone` 88% `touch-action: none`, 모바일 `mouse/Space/click` 오표기, `360×740` `PLAY NEXT` 절단이 겹침 (블라인드 전원 `1`). |
| 8. 세계관 | **1** | 상단 R7f 크림 정원 셸은 유지되나, 내부가 `GARDEN_PAPER_BOARD` 미편입 다크 퍼플·네온 핑크 슬랩(`14.06:1`) + OS 3D 스피커(`🔊`/`🔇`) + `GameOverlay tone="neon"` + `1440px` 좌우 48% 암흑 공백으로 정원 세계관과 단절됨 (블라인드 전원 `1`). |

---

## 5. 고칠 것 3개 · 사전 가설 (`Ha · Hb · Hc`, 저장 키·공용 셸 불변)

> **무침범·범위 경계 확인**: `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:breakout` 평문 양의 정수 `max`, `mergeRules.ts:31`, `leaderboard.ts:36`), `recordResult` 줄(`GameBreakout.tsx:84` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/breakout/engine.ts`의 기존 export 계약 및 단위 테스트 19건, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 계약에는 파괴적 변경이 없다. 새 `localStorage` 키도 **0개**다.

1. **[Ha] 정원 종이 판 테마(`GARDEN_PAPER_BOARD` + `breakout/garden.ts`) · 색각 패턴 벽돌 · 플랫 SVG · 1행 `44px` 고정 HUD(`CLS 0`) · 4뷰포트 `0px` 클리핑/팽창 · 모바일 카피·포맷 통일**
   - **코드 근거**: `gardenRollout.ts:145, 200-237` (다크 퍼플 `14.06:1` 단절), `GameBreakout.tsx:45-47, 110-132, 338-387` (WCAG 플레이 비텍스트 8건·모달 텍스트 1건+비텍스트 12건 실패, 모바일 2행/데스크톱 mid-game 2행 붕괴 `CLS`, `Best 0`, OS 3D `🔊`/`🔇`, 모바일 `mouse/Space/click` 잔존, `1680` vs `1,680` 불일치).
   - **수정 내용**: ① `breakout`을 `GARDEN_PAPER_BOARD` 크림 종이 정원 판으로 편입하고 `src/lib/games/breakout/garden.ts` 토큰(전 상태 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`, WCAG **0실패**) + 뚜렷한 캔버스 테두리·색각 대응 기하 패턴/심볼이 새겨진 정원 타일 벽돌·플랫 SVG 아이콘(생명 하트·음소거·일시정지) 적용, ② `GameShell compactHeader` + `newGameVariant="ghost"`로 `360×740`·`360×780`·`390×844`·`1440×900` 전 뷰포트 및 4~5자리 점수에서도 **1행 `44px` 고정 HUD(`CLS 0`)**·미플레이 `Best —`·데스크톱 2열/균형 확장 레이아웃 달성, ③ 4뷰포트 `0px` 폴드 클리핑 + `0px` 모달 팽창, ④ 모바일 `Drag`·`Tap` / 데스크톱 `Mouse`·`← → / A D`·`Space` 분기 안내 및 `toLocaleString()` 점수 포맷(`1,680`) 통일.
   - **사전 가설 Ha**: `세계관` **+2** (`1 → 3`) · `모바일 390` **+2** (`1 → 3`) · `읽기 쉬움` **+1** (`1 → 2`) · `첫 10초` **+1** (`1 → 2`).

2. **[Hb] 모바일 엄지 레일 · Pause/`visibilitychange` 자동 정지 · 키보드/`A-D`/가드 · `rAF` 0공회전 · 캔버스 타격점 팝업(`reduced-motion` 0고착) · `400ms` 오버레이 쉴드 · UX #8 2탭**
   - **코드 근거**: `GameBreakout.tsx:182-336, 348` (패들 하단 `17.9px` 엄지 가림, `onPointerDown` 패들 미이동, `setPointerCapture` 누락, 일시정지/`visibilitychange` 자동 정지 전무, `A/D`·수정자/`isComposing`/`repeat`/`blur`/오버레이 가드 전무, `Try again` `Space` 가로채기, `idle`/`over` rAF `48~49회/400ms` 공회전, `float: true` HUD 이탈 및 `reduced-motion` `45`개 고착, UX #8 1탭 초기화).
   - **수정 내용**: ① 패들 아래 전용 **모바일 엄지 드래그 레일**(`touch-action: none`을 조작 레일·하단 패들 존으로 정밀 스코핑, `setPointerCapture` + `pointerdown` 즉시 패들 위치 이동 + 발사/재발사 시 캔버스 내 방향 가이드·탭 프롬프트), ② 헤더 `Pause` 버튼(`≥44px`)·`P`/`Escape` 일시정지 및 `visibilitychange`·`window blur` 자동 일시정지 + 키 상태 초기화(`stuckKeyAfterWindowBlur: false`), ③ `A`/`D`+화살표 이동 및 `Ctrl`/`Meta`/`Alt`·`isComposing`·`repeat`·포커스·오버레이 가드(모달 `Try again`/`Play again`에서 `Space` 정상 동작), ④ `idle`·`paused`·`over`·`won` 상태에서 **rAF 0공회전**(입력/상태 변경 시에만 1프레임 렌더) + SPA 언마운트 `AudioContext`/rAF 0누수 유지, ⑤ `GameShell` `float` 제거 후 **캔버스 내 벽돌 타격점 점수/콤보 팝업** 구현(`reduced-motion` 시 정적 피드백·`.anim-float` 고착 **0**), ⑥ 종료 모달 표시 직후 **`400ms` 오버레이 관통 방어 쉴드** 및 진행 중 `New Game` **UX #8 2탭 확인**, 모달 전 버튼·링크 `≥44px`.
   - **사전 가설 Hb**: `조작감` **+1** (`1 → 2`) · `손맛` **+1** (`1 → 2`).

3. **[Hc] 멀티 스테이지 · 2HP 강화 벽돌 · 연속 타격 콤보 · 파워업으로 `1,680` 상한 해체 · `isBest` 수정 · `GameOverlay tone="cozy" compact keepSeat quietNext`**
   - **코드 근거**: `engine.ts:12-28, 79-97, 252` (단일 스테이지·48 단발 브릭·고정 1,680 상한), `GameBreakout.tsx:75-79, 374-385` (`isBest` 버그, `tone="neon"` `+72/+102px` 보드 팽창, 3중 재시작 문구 충돌, `36px`/`38px`/`16px` 소형 타깃).
   - **수정 내용**: ① 기존 `engine.ts` 순수 물리 계약 및 19개 단위 테스트를 보존하면서 아케이드 확장 계층에서 **멀티 스테이지(스테이지별 패턴·점진 속도 상승)**·**2HP 강화 벽돌(균열 패턴 이중 부호화)**·**연속 격파 콤보 배수(`×2`, `×3`, …)**·**파워업(패들 확장·멀티볼·슬로우 등 낙하 캡슐)**을 도입해 `1,680` 고정 만점 상한을 해체하고 주간 리더보드 변별력을 복원, ② 런 중 신기록 갱신 여부를 별도 ref/상태로 정확히 추적해 패배·승리 모두 `New best!`가 정상 표시되도록 `isBest` 버그 수정, ③ `GameOverlay tone="cozy" compact keepSeat quietNext`(`boardStretchPx === 0px`, 모달·하단 재시작 안내 일원화, 스테이지·최대 콤보·신기록 요약, 전 인터랙티브 타깃 `≥44px`).
   - **사전 가설 Hc**: `난이도 곡선` **+2** (`0 → 2`) · `다시 하고 싶음` **+1** (`1 → 2`).

- **가설 총 Δ**: **+11** (장부 **`7 → 18 / 24`**, 목표 **`≥ 17 / 24`** `[2, 2, 2, 2, 2, 2, 3, 3]`; 모든 대상 축 기준 `< 3`이므로 전항 유효. 실제 Δ·이유는 머지 head 새 블라인드 3명 재채점 뒤 기입).
- **판정·반증 조건 (D-1210-07)**: 수정 PR 머지 head 캡처의 새 독립 블라인드 3명 첫 회차(역순 이중 블라인드 포함) 평균이 **같은 회차 전** 및 **이번 기준 전(`3.53 / 10`)** 둘 다 초과하며 목표 점수(**`≥ 7.5 / 10`**, 개선폭 **`Δ ≥ +2.5`**)를 검증한다; 3명 중 2명 이상이 해당 축 점수를 올리지 않으면 그 가설은 반증으로 기록한다.

---

## 6. 수정 PR 관문 사전 기재 (D-1209-06 ⑥ · D-1210-01 ④)

후속 `breakout` 리마스터 수정 PR은 머지 전 아래 관문을 모두 통과해야 한다.

1. **불변 경계 (공용 셸·저장 키·`recordResult`·기존 엔진 계약·문서·e2e diff 0)**:
   - `src/components/game-shell/GameShell.tsx`, `src/components/game-shell/GameOverlay.tsx`, 기존 저장 키·형식(`best:breakout` 평문 양의 정수 `max`, `mergeRules.ts:31`, `leaderboard.ts:36`), `recordResult` 호출 줄(`GameBreakout.tsx:84` — `storageKey` 포함으로 `scripts/checks/pr-guard.mjs:37` 고위험 규칙 회피 위해 diff 0 유지), `src/lib/games/breakout/engine.ts` 기존 export·단위 테스트 19건 호환, `src/lib/games/registry.ts`, `RULES.md`, `package.json`, `e2e/` 기존 테스트 무침범, 새 `localStorage` 키 **0**, `scripts/checks/pr-guard.mjs` `classifyHighRisk === []` 유지.
2. **컴포넌트 테스트 신규 작성 및 2방향 오답 검사 선행 (`src/components/games/GameBreakout.test.tsx`)**:
   - 현재 부재한 `GameBreakout.test.tsx`를 선행 작성해 기존 계약(캔버스·점수/생명 표시·`best:breakout`/`stats:breakout` 저장)을 유지하면서 새 단언(1행 `44px` HUD·`Best —`, 멀티 스테이지/2HP 벽돌/콤보/파워업, `isBest` 신기록 패배 시 `New best!` 정상 표기, 모바일 엄지 레일/`pointerdown` 패들 이동/`setPointerCapture`, `Pause`·`visibilitychange`/`blur` 자동 정지·키 해제, `A/D`+화살표 및 수정자/`isComposing`/`repeat`/오버레이 `Space` 가드, `UX #8` 2탭, `400ms` 오버레이 쉴드, `rAF` 0공회전, 캔버스 타격점 팝업 및 `reduced-motion` `.anim-float` 고착 0, 모바일 `Tap`/`Drag` 분기 및 `1,680` 포맷 통일)이 main 기준 빨강→수정 후 초록임을 검증.
3. **편집 본문 ↔ 엔진 모순 0 + 빌드 경고 0 + R4 재판정 요청 1줄**:
   - `pnpm typecheck && pnpm lint && pnpm build && node scripts/checks/consistency.mjs` 모순 0건, `breakout/engine.test.ts`·`GameBreakout.test.tsx`·`strategyClaims.test.ts`·`gameStats.consistency.test.ts`·`gardenRollout.test.ts`·`mergeRules.test.ts` 통과 확인, UI·문구가 바뀐 `/breakout` 쪽에 대해 PR 본문에 **R4 표본 재판정 요청 1줄** 명시.
4. **대비·원스크린·모바일·UX·블라인드 관문**:
   - `e2e/garden-frame.spec.ts` 및 `e2e/smoke.spec.ts` 통과 + `GARDEN_PAPER_BOARD` + `breakout/garden.ts` 전 상태 텍스트 `≥4.5:1`·비텍스트 `≥3.0:1`(WCAG **0실패**) + 색각 패턴 벽돌 + 플랫 SVG + `360×740`·`360×780`·`390×844`·`1440×900` 4뷰포트 1행 `44px` 고정 HUD(`CLS 0`)·`0px` 폴드 클리핑·`boardStretchPx === 0px` + `node scripts/ux-audit.mjs` `/breakout`(초기·플레이·종료) `small: []`·`noFeedback: []` + `reduced-motion` 0고착 + `rAF` 0공회전 + `AudioContext` 0누수 + 머지 후 사후 3인 역순 이중 블라인드 `≥ 7.5 / 10` (`Δ ≥ +2.5`) · 장부 `7/24 → ≥17/24` 목표 검증.
