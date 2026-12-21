# 결정 기록 보관본 (2026 3~4분기)

> DECISIONS.md 본문은 최근 14일과 아직 유효한 결정만 둔다. 여기는 오래됐거나 운영안 v2(2026-11-24)로 대체된 항목의 원문이다.

## 2026-11-12 매일 아침 팀 운영(회의 → 리뷰 → 반영 → 보고)
- 맥락: sandlab에서 11-11부터 돌린 06시 클라우드 루틴 방식을 이 사이트에도 적용. 사용자 목표: 매일 업그레이드되는 사이트, AdSense 승인.
- 선택: 06:00 KST 클라우드 루틴이 지표(05:30 Actions가 docs/daily/metrics에 커밋)·피드백(Gmail·댓글)·QA·마케팅을 회의록으로 남기고, 1개를 골라 PR → 검증 통과 시 squash 머지 → Actions 배포 → 사용자 메일 보고.
- 이전 결정 변경: HANDOFF의 "유통은 사용자, Claude는 품질·제작만"은 이 결정으로 바뀜. 팀이 SEO·공유 기능은 직접 반영하고, 외부 커뮤니티 게시는 초안만(docs/marketing/) 만든다.
- 배포 게이트: typecheck·lint·build·check-routes. 전체 vitest는 기존 실패 때문에 빼고, 루틴이 바꾼 파일 관련 테스트(`vitest related`)를 머지 전에 돌린다.

## 2026-11-15 주 2회 큰 기능 + 마케터 자율 게시
- 맥락: 첫 3일 회고에서 미니게임 팀은 '1시간 안 가능?' 필터 때문에 큰 후보(리더보드 참여·첫 화면·Solitaire 공략)를 매일 미뤘다. 마케팅 게시는 0건이었다(자격증명 없음, 새 콘텐츠 없다며 큐를 비움).
- 선택(사용자): 월요일에 스펙 2개를 쓰고 화·목에 큰 기능을 만든다(최대 3시간, 이틀까지 이어서). 마케터는 매일 최소 1건 게시하고, 반응과 유입을 지표 파일로 직접 확인한다. 사람 승인은 받지 않는다. 실험·기능은 계측을 먼저 심는다.
- 버린 안: 큰 기능 주 1회(샌드랩 기존 '주 1회 플랫폼 슬롯'은 이 결정으로 대체), 마케팅 초안만 쓰고 사람이 게시.

## 2026-11-16 상표 이름은 표기만 바꾸고 slug는 유지 (AdSense 재검토 준비)
- 맥락: AdSense 재검토 전 점검에서 원작 상표명을 그대로 쓰는 게임이 나왔다(docs/adsense/2026-11-16-readiness.md).
- 선택: 권리 행사가 잦은 특정 상품명 2개는 표기를 바꿨다(Tetris → Falling Blocks, Yahtzee → Yacht Dice). 제목에 붙어 있던 Flow Free·Rush Hour·Picross·Othello는 제목과 메타에서 뺐다. URL slug와 저장·리더보드 키는 그대로 둔다.
- 보류(오너 결정): Hasbro·Atari 계열 이름 6개(connect-four, battleship, mastermind, simon, breakout, pong). 검색 유입 손실과 위험을 비교해 정한다. → D-1208-04(오너 위임 12-08)로 표시명 교체 결정.
- 얇은 게임 페이지는 noindex 대신 엔진 사실로 보강했다(하위 5개, 300단어 미만 0개).

## 2026-11-18 말랑 미끄럼길(B): 합격선 모순을 데이터로 확인, 접지 않고 합격선 v4로 재작성
- 맥락: G2 시뮬(결정적 엔진·강건 솔버·사람형 봇·물리 9조합)에서 tier3 합격선 "강건한 해 존재(σ12 ≥50%)"와 "c12 1회차 12~30%"가 동시에 만족되지 않음(해가 있으면 c12 40~50%, 어렵게 하면 해가 0개). tier1·tier2는 c12 1회차가 밴드 안이고 물리 9조합 변동 ≤13~15%p로 강건, tier3는 진폭 39%p의 칼날 설계. 브리프 v3는 '수치 수정 2회 실패 시 접는다'였다.
- 선택: B 유지, 합격선 v4로 재작성(난이도 = 해 취약도 + 3시도, c12 12~30% 폐기, 9조합 변동 ≤±15%p 신설), 출시는 tier1·2 우선, tier3는 잉크·도토리 기반으로 재설계. 접는 조건은 "2사이클 안에 직선 ≥80%·c20 ≥20%·tier3 진폭 ≤15%p 불가"로 재설정.
- 버린 안: 규칙대로 즉시 접고 뿅 착지 별 섬(합격선이 틀렸다는 증거를 무시하게 됨), tier3 합격선을 그대로 두고 수치만 계속 조정(모순이라 영원히 불가).
- 근거: docs/design/slime/G2-REPORT.md, 로그 3개.

## 2026-11-19 말랑 미끄럼길(B): 합격선 v4 통과(tier1·2), tier3는 첫 출시에서 제외
- 맥락: G2 3회차. 봇 손떨림 모델(독립 잡음)과 낙서 봇 시작점의 측정 오류를 고치고(AR(1) 매끄러운 잡음), tier1 완충벽을 둥지 바로 뒤로 옮겨 직선 풀이 30→87%. 합격선 v4로 판정: tier1 8/8, tier2 10/10, 물리 9조합 변동 3%p·7%p로 강건. tier3는 9후보 모두 보통 봇 40~55%에 모이고 9조합 변동 30%p·강건한 해 0~3개(칼날 설계).
- 선택: tier1·tier2 4스테이지로 첫 출시, tier3 제외(11-18 사전 합의 조건 적용), tier3는 잉크·도토리·장애물 기반으로 후속 재설계. B는 접지 않음.
- 버린 안: tier3를 억지로 포함(9조합에서 난이도가 7~46%로 흔들려 출시 후 계수 조정이 필요한 상황 = 뿅 착지의 반복), B 전체 중단(tier1·2가 기준을 통과함).
- 근거: docs/design/slime/G2-REPORT.md '3회차 결과', 로그 g2-*-round3-2026-11-19.log.

## 2026-11-19 말랑 미끄럼길: 4스테이지로 먼저 출시, 이후 매일 1개 추가
- 맥락: 시험판 검수(디자이너 4.5·PM 3·QA 7.5)와 오너 플레이 후 '괜찮다'. tier3는 불안정해 제외 상태, 4스테이지는 시뮬·힌트로 검증됨.
- 선택: 4개로 출시(일일은 풀 순환, 추가는 풀 끝에만), 8개로 늘려 출시하는 안은 버림(검증된 4개를 먼저 내고 피드백으로 보강). 화면 문구는 영어(사이트 영어 전용), 한국어는 문구 테이블 분리 후 i18n 결정 때.
- 근거: docs/plans/2026-11-19-slime-slide-release.md

## 2026-11-19 말랑 미끄럼길: 홍보 보류, 일일·연습 구조 재정의 예정
- 맥락: 8스테이지로 공개했으나 오너 판단으로 1~8단계 게임 퀄리티가 낮다(반전본이 절반, 새 재미 없음, 일일이 하루 1스테이지뿐).
- 선택: 홍보(Bluesky·Threads·velog·Reddit)는 스테이지별 퀄리티 개선 후로 보류(큐에 넣지 않음). 오너 방향: 일일에 8개 스테이지가 들어가고, 연습은 1개면 충분.
- 후속: 오너 11-19 17:10 이후 스테이지별 개발 지시 대기. 일일 구조(8스테이지 순차 vs 합산 점수)와 연습 1개의 의미는 오너 확인 필요.

## 2026-11-19 말랑 미끄럼길: 1~8단계 모두 고유 스테이지(좌우 반전 폐기)
- 맥락: 8칸 중 4칸이 반전본이라 '좌우만 바뀐다'는 오너 지적. 튕기는 벽(s-bounce)이 반전본 한 칸을 대체했다.
- 선택(오너): 1~8단계 전부 서로 다른 규칙·풍경의 퀄리티 스테이지. 반전본은 일일에서 제외. 계획: 1 직선(재설계) · 2 독꽃(재설계) · 3 튕기는 벽(완료, 풀 6번째 → 3번째로 재배치 예정) · 4 벽 넘기 · 5 강물 띠+선 2개 · 6 바람 · 7 스위치 문+선 2개 · 8 포털. 스테이지마다 고유 시간대·소품·타이틀 카드·공유용 이름.
- 순서: 기획·디자인 확정(규칙·UI 문서 + 비평) → 구현(다중 선 UI·솔버) → 스테이지별 게이트·골든 테스트. 반전본이 풀에서 빠지면 골든 테스트는 KNOWN_LEGACY_STAGES 기준 그대로 유지된다.
- 주의: 일일 결과는 슬롯 순서로 저장되므로 풀 재배치 전에 오늘 진행 중인 사용자의 저장값(slime:daily2:<날짜>)과의 호환을 확인한다(어제까지 사용자는 슬롯 1~2 이내).
- 추가 지시(오너 11-19): **스테이지를 단순 막대기(직선 기둥·판)들로만 구성하지 않는다.** 곡선 언덕·둥근 바위 섬·절벽·계단 턱·협곡 같은 유기적 지형, 그림은 채워진 덩어리(그라데이션·윤곽·풀·암석 질감). 충돌은 폴리라인 근사 + 스테이지 정의에 폴리곤/곡선 빌더(자기교차·좁은 틈 자동 검출) 도입 검토. 막대 모양은 문·스위치 같은 기믹 오브젝트에만 허용.

## 2026-11-19 말랑 v2 확정(오너 승인): 라인업·슬롯 풀·연습·힌트 별 상한
- 오너 승인: ① 8개 라인업(First Light·Morning Meadow·Stone Steps·Twin Hills(선택 2선)·Two Banks(필수 2선)·Jelly Hollow·Windy Ridge·Lantern Gate, 포털은 9번 이후) ② 고정 8개로 출시하되 데이터는 슬롯 풀(slot·addedOn)로, 2주차부터 하루 1개 변형 추가 ③ 연습은 고정 1개(g-slide, 점수·제한 없음) ④ 일일에서 힌트가 보인 시도의 별 상한 2.
- 이미 결정: 시작 버튼 전 단계, 5단계 힌트 점선 2개, 일일 초기화는 나라별(현지 자정), 지형은 막대기만으로 구성하지 않음.
- 구현은 docs/team/specs/2026-11-19-slime-v2-final-spec.md E장의 PR 순서. 완료: PR-0(시도 기록). 다음: PR-1 지형 렌더러 v2, PR-2 하늘 틴트.

## 2026-11-19 말랑: 반전본 폐기(오너 재지적) + '앞 스테이지를 기억하는' 진행 설계 원칙
- 오너: 1·2번 칸이 단순 좌우 대칭인 것은 잘못. 단계가 올라갈수록 어려워지거나 다양해져야 하고, **이전 스테이지 내용을 바탕으로 다음 스테이지를 구성**하거나 **앞에서 클리어한 기억으로 다음을 깨는** 구조가 필요하다.
- 즉시 조치: 일일 풀에서 좌우 반전본을 전부 제외(고유 스테이지만: 슬라이드 → 독꽃 → 벽 → 낮은 벽 → 튕기는 벽, 난도 순). 새 스테이지는 끝에 추가, 8개 이상이 될 때까지 풀이 짧다(반전본으로 칸을 채우지 않는다).
- 설계 원칙(스펙 반영 대상, 팀 숙의 과제):
  1. **콜백 스테이지**: N+1번째는 N번째 지형을 그대로 가져오되 한 요소만 바꾼다(예: 1의 언덕에 독꽃이 생겨 '내가 1에서 쓴 길'이 막힌다). 규칙은 이전에 배운 것 + 새 변수 1개.
  2. **기억 장치**: 클리어한 이전 스테이지의 내 선을 흐린 고스트로 다음 스테이지에 남겨 '내 선이 어디서 막히는지' 보게 한다. 3·4번째 이후에는 앞에서 쓴 기믹(독꽃·벽·쿠션)이 조합되어 나온다(예: 독꽃+튕기는 벽).
  3. **누적 난도**: 규칙 하나씩 더하고, 앞 기믹은 사라지지 않고 쌓인다. 반전·재탕 금지.
- 필요 데이터: 스테이지별 클리어한 선 저장(진행 객체에 lines 추가, 서버 검증 입력과 동일 형식), 파생 스테이지 정의(base + patch).

## 2026-11-19 제작 도구 전면 동원(오너) — 허브·샌드랩 독보적 리디자인
- 오너: "허브 쪽도 Gemini·Higgsfield 다 동원해도 되니, 최고의 기획·디자인 팀을 꾸려서 독보적으로 만들어 보자. 다 동원해도 좋다는 뜻."
- 적용: 이미지 생성 한도 월 150 → 600장·실행당 12 → 24장. 영상(Veo)·음악(Lyria)·Higgsfield 사용 승인. 샌드랩은 UI·UX 전면 교체, 허브는 '노을 정원' 세계관을 사이트 전체로 확장하는 리디자인을 최고 수준 팀(크리에이티브·아트·모션·UX·카피·비평)으로 진행.
- 남은 준비: Higgsfield 계정·API 키(오너가 GitHub 시크릿 `HIGGSFIELD_API_KEY`로 등록), 편집 가능한 Figma 파일 링크.

## 2026-11-19 허브 리디자인 방향 확정 = v2 「오늘 호 표지」(오너)
- 시안: docs/design/redesign-v2/hub-v2.html(+ 390·1440·결과 시트 캡처). 한 화면 = 오늘 발행된 하늘 한 장(No. N): 하늘 다이얼(지금 시각), 발행 마스트헤드, 키아트 한 장면, 오늘 호 카드의 유일한 노란 버튼, 목차형 목록, 4선반 색인.
- 마스코트 4마리 반영(말랑이·토리·해씨·보미). 113개 게임 전체를 세계관 틀로(공통 토큰 재정의 + 정원 틀 전체 적용 + 결과 화면 마스코트 반응 공통 부품).
- 독립 전문가 리뷰 반영 후 단계별 PR 계획서(docs/plans/)로 구현. 오너: "기획·계획 꼼꼼하게 세워서", "쉬지 말고 계속 발전".

## 2026-11-19 리디자인 R1 폰트·토큰 세부(팀)
- 맥락: 계획서 D9(Fraunces 정적 2인스턴스 + Figtree)를 실제 파일로 만들면서 정할 것이 생겼다.
- 선택: Fraunces는 가변 원본에서 fontTools로 wght 600·SOFT 100·opsz 72·WONK 0 인스턴스(roman·italic) 2개를 만들고, Figtree는 가변 그대로 둔다. 셋 다 라틴 서브셋 woff2(합계 62.5KB, Fredoka 포함 92.2KB). R1에서는 `preload: false`로 두어 아직 쓰지 않는 폰트를 내려받지 않는다. 적용하는 PR(R2 Figtree, R3 Fraunces roman)이 preload를 켠다. 기존 `--garden-gold`는 이름을 유지하고 새 코드는 `--garden-sun`을 쓴다.
- 재현: `scripts/fonts/build-garden-fonts.py`(원본 google/fonts 커밋·버전 기록).

## 2026-11-19 리디자인 v2 R2 크롬: 헤더 검색·Originals 목적지, 모바일 sticky 1행만
- 맥락: 계획서 D12의 헤더(내비 3 + 검색 + 오늘 pill)를 정적 사이트에 넣을 때 검색 페이지·Originals 라우트가 없다. 시안의 모바일 헤더는 2행(56+44px)이라 통째로 sticky면 게임 화면에서 고정 크롬이 100px.
- 선택: 검색 버튼은 홈 GameBrowser 입력(`/#search`)으로 보내고 마운트 때 스크롤·포커스. Originals는 기존 `/collection/original-games`. All games는 `/#all-games`(GameBrowser). 모바일은 1행(로고·pill·검색 56px)만 sticky(z 42), 2행 내비(z 41)는 스크롤과 함께 1행 밑으로 사라진다. pill 전체 문구는 640 이상에서만 들어가 380~639는 "Daily puzzles", 380 미만은 "Daily", 접근 이름은 늘 "3 free daily puzzles". 앵커 여백은 html `scroll-padding-top`(4rem/lg 5rem).
- 알려진 비용(독립 리뷰): 모바일 게임 페이지 첫 화면이 2행(44px)만큼 내려간다(2048 h1 top 69 → 126px). 게임 페이지에서 2행 숨김은 오너 결정. wordmark 때문에 Fraunces roman(19KB)을 모든 페이지가 받고 swap 깜빡임이 있다(높이 고정이라 CLS 0) — R3에서 roman만 preload로 분리. 현재 위치 표시(aria-current·밑줄)는 서버 레이아웃이라 R3 이후 클라이언트 섬으로.
- 버린 안: 새 /search 페이지(범위 밖·얇은 페이지), 헤더 2행 통째 sticky(게임 화면 100px 잠식), pill 문구 줄바꿈.

## 2026-11-19 리디자인 v2 R3 홈 히어로: 호수 기준일·정원 판정·게임 페이지 2행 숨김(팀)
- 맥락: 계획서 R3(노을 하늘·H1 2단·키아트·오늘 호 카드·마스트헤드)를 만들며 정할 것이 생겼다.
- **No.1 기준일 = 2026-07-18(UTC)** (`src/lib/home/edition.ts` EDITION_EPOCH_UTC). 근거: 이날 `src/lib/dailyDate.ts`(todayUTC)가 생겨(커밋 87c09c7) 데일리 7종의 "오늘"이 하나의 UTC 자정으로 묶였다 — 사이트 전체가 같은 순간에 같은 판을 낸 첫날. 그 전(07-15 첫 dailySeed 게임~07-17)은 게임마다 로컬/UTC 자정이 섞여 '한 호'가 없었다. 2026-11-19 = No. 125. 바꾸면 모든 호수가 바뀌므로 고정.
- **오늘의 정원 판정**(`readGarden`): 말랑 = `slime:daily2:<현지 날짜>`에 시도 1개 이상, 뿅·도토리 = 날짜별 완료 기록이 없어 오늘(UTC) 그 게임을 연 기록(`quest:<UTC>`, RecordPlay). '열었으면 핌'은 약한 신호라 **R5(DailyResult)가 날짜별 완료 기록을 남기면 그 키로 바꾼다**. 게임 코드는 바꾸지 않았다(말랑 키는 `slimeDayKey`로 공용화만).
- 카드 3상태: first = Slime Slide(정적 HTML), in-progress = 순서(말랑→뿅→도토리)상 안 핀 첫 게임, complete = "All three bloomed" + Play more daily games(/daily). 노란 Play는 상태와 무관하게 1개. pill: "3 free daily puzzles" / "Today n/3" / "Garden full".
- **모바일 게임 페이지에서 헤더 2행 내비 숨김**(R2 리뷰 남은 건): `main[data-game-page]`가 있으면 `body:has(...) [data-site-nav-row]{display:none}`. 게임 첫 화면이 46px 올라온다. 홈·허브 페이지는 그대로. `:has` 미지원 브라우저는 예전처럼 보인다(기능 손실 없음 — 1행 검색·pill, 푸터 링크).
- 키아트: 768 미만 모바일판(600·720·896w srcset), 768 이상 데스크톱판이 헤더 뒤까지 덮음. **1920은 업스케일하지 않고 1440 틀 안**에 두고 좌우 160px을 하늘 그라데이션 div(mask)로 잇는다 — 1920 꽉 채우면 1.4배 확대 + 히어로 1,072px(첫 화면 넘침). 데스크톱 바닥 라벤더 띠는 R4 티켓 줄 자리라 R3에선 잘라(object-position top) 히어로 704px.
- 폰트: Fraunces를 roman(preload)·italic(preload 안 함, `font-display-italic`) 두 객체로 분리. Fredoka(roundFont)를 `src/app/roundFont.ts`로 떼어 홈·허브가 더는 preload하지 않는다(쓰는 게임 페이지만, −30KB). LatestRelease 커버의 fetchPriority high를 lazy로(키아트와 다툼 방지).
- 버린 안: 키아트 CSS 배경(LCP·리뷰 B8), 1920 업스케일, 날짜를 빌드 시각으로 굳히기(B9), 카드 상태마다 다른 높이.

## 2026-11-20 리디자인 v2 R4 홈 본문: 섹션 정리·씨앗 도서관 순서·즐겨찾기 흡수(팀)
- 맥락: 계획서 R4(히어로 아래 = 노을 정원 paper)를 만들며 예전 홈 섹션 11개를 어디로 보낼지 정해야 했다.
- **유지·흡수**: Featured 레일 → Continue 줄의 '인기 4'(같은 큐레이션 18개·/api/popular 재정렬 로직 그대로, `src/lib/home/usePopular.ts`·`popularCurated.ts`). Recently Played → Continue 줄(최근 → 즐겨찾기 → 인기 순으로 늘 4칸). **My Games(즐겨찾기) → 씨앗 도서관 'My games' 필터 칩**(하트는 카드마다 44px). 스포트라이트 공개(게임 페이지 예고 → 다음 날 홈) → Continue 아래 56px 한 줄(높이 예약). 최신 출시 카드(최신 3종 = 정원 오리지널) → 히어로 오늘 호 카드 + Originals 목차. Explore 스트립 → 정원 안내판(링크 그대로 + 컬렉션 4).
- **뺀 것**: TODAY 보드(사이트 연속 방문 🔥·오늘 3게임 퀘스트·오늘의 픽 3) — 오늘 호 카드·정원 3칸이 같은 자리(오늘 할 일)를 맡는다. 기록 로직(`site:streak`·`quest:<날짜>`, RecordPlay)은 그대로 남아 R5 결과 시트(streak)가 읽는다. Goals(Achievements) 홈 카드 — 게임 페이지 GameStats에 목표가 남아 있다. New games 행 — 카드의 New 뱃지로 대신. 아케이드 마퀴(장식). 관련 CSS(hero-crt-on·breathe·shimmer·marquee) 삭제.
- **씨앗 도서관 기본 순서 = 카테고리 번갈아(Puzzle→Arcade→Classic→Skill, 각 안은 registry 순)**(`libraryOrder`). 접힌 앞 24개에 네 선반이 6개씩 보인다. 113개 링크는 접혀도 모두 정적 HTML에(25번째부터 li `hidden` 클래스).
- 카드 = '씨앗 봉투'(크림·2px ink·판 그림자 4px·카테고리 꽃색 4종만, 아이콘은 기존 GameIcon을 ink로). 390에선 설명을 숨겨 카드 68px. 랜덤 네온 9색은 홈에서 폐기(다른 허브 페이지의 GameCard는 R7 전까지 그대로).
- 오리지널 컬렉션(/collection/original-games)에 정원 3종 추가(헤더 Originals 목적지에 빠져 있었다, R2 보고). slug 변경 없음.
- 광고(D11): 홈 2곳(선반 아래 `home-shelves`, 푸터 앞 `home-footer`) 고정 100px 슬롯 + 'Advertisement' 라벨 + cream-2 띠, 비활성이면 DOM 없음. AdSlot에 `fixedHeight`(반응형 auto 끔) 추가 — 다른 자리는 예전 동작.
- **홈 390 높이 목표(≤2,600px)는 못 맞췄다: 5,012px**(전 18,722). 구간: 히어로 852 · Continue+스포트라이트 352 · 목차 274 · 선반 327 · 씨앗 도서관(24개) 1,298 · About 706 · 가이드 275 · 안내판 414 · 푸터 482. 24개 기본 표시(R4 범위)와 About 120~200단어(B5)만으로 ~2,000px라 2,600은 시안(1,690, 도서관·About 없음) 기준 목표였다. 줄이려면 오너 결정: 모바일 기본 12개, 또는 안내판을 푸터와 합치기(링크 수 유지 조건).
- 버린 안: 카테고리별 섹션 4개를 그대로 둔 채 접기(같은 높이에서 첫 화면에 Puzzle만 보임), Continue를 가로 스크롤 줄로(390에서 1.3칸만 보여 '이어 하기'가 안 읽힘), 하트를 카드 hover 때만(터치 기기 발견성).
- 리뷰 반영(독립 리뷰 11-20): **390 높이 2,600 기준은 R4에서 면제·오너 결정 대기**(계획서 R4 행에 표시). **데스크톱 히어로 '티켓 줄'(시안 `.tickets` 3장, 히어로 바닥 라벤더 띠)은 R5로 이월** — 오늘 호 3칸 상태를 결과 시트(R5 DailyResult)의 완료 기록으로 바꾼 뒤 티켓에 'Bloomed · best 58'을 쓰는 게 맞아서(지금 판정은 '열었으면 핌'). D6 메모: 선반 disc(마스코트 자리) 바로 아래가 광고 1(`home-shelves`)이라 R6에서 그림을 넣으면 400px 규칙 확인 — 필요하면 광고 1을 씨앗 도서관 아래로. Continue 인기 칸은 오늘의 스포트라이트를 빼고(예전 TodayBoard 규칙), 최근 플레이 뒤를 즐겨찾기로 채운다(My Games 레일 발견성 보완). 광고 단위는 AdSense 고정 크기(320×100 inline-block, format 없음, 자르지 않음).

## 2026-11-20 리디자인 v2 R5 데일리 결과 시트: 완료 키 규칙·정원 판정 교체·티켓 줄(팀)
- 맥락: 계획서 R5(DailyResult·결과 시트·공유 카드)와 R4 이월(데스크톱 티켓 줄, 정원 판정을 완료 기록으로)을 만들며 정할 것이 생겼다.
- **완료 키 규칙(하나)**: `garden:done:<그 게임의 일일 날짜>:<slug>`, 값 = 그날 최고 `DailyResult`(+day) JSON(`src/lib/daily/result.ts`). 날짜는 **그 게임이 일일을 바꾸는 기준의 날짜** — 뿅 착지·도토리 = UTC(todayUTC, 오늘 호와 같음), 말랑 = 현지(todayLocal, 오너 11-19 나라별 자정). 말랑 일일 로직(`slime:daily2:`·점수·해금)은 그대로, 완료 신호만 추가. 같은 날 다시 끝내면 primary가 더 높을 때만 덮는다. 14일 지난 완료 키는 쓸 때 지운다.
- **'끝냈다'의 정의**: 말랑 = 그날 5스테이지를 모두 지나감(`dailyOver`). 뿅·도토리 = **Daily 모드** 한 판 종료(연습 판은 세지 않고, 연습 판 종료 화면은 예전 오버레이 그대로). 말랑은 마운트 때 이미 끝난 날이면 완료 키를 채운다(배포 전에 끝낸 사람 백필, 시트는 자동으로 안 올림).
- **연속(streak)**: 게임마다 `garden:streak:<slug>` = {last, n}. 어제 끝냈으면 +1, 오늘 이미 셌으면 그대로, 하루 비면 1. 시계를 거꾸로 돌린 기기는 덮지 않는다. 사이트 연속(`site:streak`)과는 별개(결과 시트는 '이 게임' 연속).
- **정원 판정 교체**: `readGarden()`은 완료 키만 읽는다. R3의 약한 신호(말랑 시도 1개·뿅/도토리 `quest:<UTC>` 연 기록)는 **하위 호환으로도 읽지 않는다** — '열었으면 핌'이 남으면 끝내지 않은 게임이 핀 것으로 보여 카드·티켓의 'Bloomed · best N'이 거짓이 된다. 배포 당일 뿅·도토리를 이미 연 사람은 Unplayed로 돌아간다(한 판 하면 핌).
- **카운트다운 = 다음 UTC 자정**("Next edition in hh:mm:ss", 호 기준 D3). 말랑의 다음 판은 현지 자정이라 문구를 'Next edition'(사이트 호)으로 두고 'Next puzzle'은 쓰지 않았다. 자정 정각은 23:59:59로 본다.
- **호수(No. N)는 공유 카드에만**: 시안 시트 킥커의 "No. 37"은 뺐다(계획서 0장: 마스트헤드·공유 카드 2곳). 티켓 줄 라벨도 "Also in today’s edition"만.
- 공유: 노란 버튼 = Share 하나. 터치 기기 + Web Share 파일 지원이면 PNG 카드(640px, ≤250KB 넘으면 540·440으로 다시) + 문구, 파일 미지원이면 문구만 시스템 공유, 그 밖(데스크톱·실패)은 문구 복사 + 예전 채널 줄(ShareButtons) 펼침. URL은 예전 시스템 공유와 같은 `?ref=share-native`. 문구 = 게임 원래 결과 문구 + "Today's garden n/3 · No. N"(이름·기기 id 없음). 계측 `result_sheet`·`share_card`·`share_native`·`share_copy`, Next는 옛 오버레이와 같은 `next_show`·`next_ovl`.
- 리더보드 제출(OverlayScoreSubmit)은 흐름 그대로 시트 안으로, 크림 위 대비를 위해 `tone="garden"`만 추가(네온 cyan은 크림에서 1.6:1). 말랑은 하루가 끝나기 전엔 예전처럼 보드 아래 칸에서 제출·공유, 끝나면 시트로 옮기고 보드 아래엔 'Today’s result' 버튼만.
- **티켓 줄(R4 이월)**: 1280 이상에서만(3×384 + 48 = 1,200px). 노란 Play가 가리키는 게임은 빼고 정원 순서대로, 모자라면 세 번째 = Continue(정원 밖 최근 게임) → 없으면 Daily puzzles. first = Plop·Acorn·Daily(정적 HTML), 1280 이상 히어로 inner min-height 900·키아트 object-position 70% 100%(바닥 라벤더 띠가 티켓 자리). 칸 위치로 key, 크기 고정 → CLS 0. 그 아래 폭은 `display:none`(링크는 HTML에 남음, 홈 내부 링크 +3).
- 버린 안: 완료 날짜를 모든 게임 UTC로 통일(말랑을 현지 아침에 끝낸 사람이 홈에서 Unplayed로 보임), 옛 신호 하위 호환(위 이유), 시트 안 Play again 노란 버튼(데일리 = 하루 한 번 문법, 다시 하기는 크림 버튼·헤더 ↻), 티켓을 1024부터 줄여 보이기(홈·절취선 비율이 깨짐).
- 리뷰 반영(독립 리뷰 11-20, 6.5/10): ① Next game은 시트 history 칸을 `router.replace`로 바꿔 끼우고, UI 밖 이유로 닫히면 남은 칸을 뺀다(뒤로 가기 두 번 방지) ② Daily 종료 때 옛 오버레이가 한 프레임 뜨며 `next_show`가 두 번 세지던 것 → 오버레이는 `mode !== 'daily'`로 같은 렌더에서 판정, 시트 `next_show`는 판마다 1회 ③ 터치 공유 카드는 시트가 열릴 때 미리 만든다(클릭 뒤 await로 사용자 활성화 만료 방지), 계측은 성공 뒤 1건 ④ 배경 `inert` ⑤ 옛 오버레이의 'See this week’s leaderboard' 링크를 시트에 되살림 — goal hint·RUN 넛지는 데일리 시트 문법(하루 한 번)과 맞지 않아 뺐다(연습 판 오버레이엔 그대로) ⑥ 시트 연속 라벨 = "days in a row"(이 게임 연속; 같은 페이지 DailyDock 🔥는 사이트 연속이라 이름을 달리) ⑦ 큰 숫자 5글자 이상은 24px. 시트의 공유 카드 미리보기에 보이는 No. N은 '공유 카드'의 일부로 본다(계획서 0장 2곳 중 하나).

## 2026-11-20 말랑 3~8단계: 콜백 판정 게이트·막 구조·지표 표본 원칙(04시 숙의, 팀)
- 맥락: 오너 11-19 '앞 스테이지를 기억하는 진행' 원칙을 3~8단계 상세 설계로. 실측(1선 솔버)에서 라이브 2단계 `c-meadow`가 1단계 해의 60%를 그대로 통과시켜 콜백이 약함을 확인, v1안 중 6단계 쿠션(사용 0%)·5단계(1선 건너뛰기)·4단계(낙서 69%)·3단계 3단 계단(c20 20%·규칙 위반)이 반증됨.
- 선택: ① 콜백 여부는 게이트 CB-1~5로 판정(이전 해 통과율 ≤35%, 막 3판째 ≤20%·이전 추천 길 실패·고스트 고치기 봇 ≤30%·기믹 제거 시 해 0·반전/막대 금지) ② 하루 = 막 3개(I 1~3, II 4~6, III 7~8), 같은 땅 연속 2판 기본·3판째는 면적 25%+ 변화와 CB-1 ≤20%일 때만, 복선 장식 0 ③ 라이브 2단계 강화안은 새 id `c-meadow-2`(legacy 트랙)로 정의·테스트만, 일일 풀(`SLIME_STAGES`)은 바꾸지 않는다 — 바꾸려면 `planForDay(day)`+CUTOVER(배포일+2일 이상) ④ **하루 시작 n ≥30 전에는 단계별 지표로 판을 고치거나 하루 판 수를 바꾸지 않는다**(지금 7일 sl_view 2) — 그전엔 솔버 게이트와 내부 플레이.
- 버린 안: 막 조합 + 7일 쿨다운(오너 슬롯 풀안과 충돌·초기 변형 부족), 길 위 복선 장식(거짓 신호), 고스트 끄기(오너 지시 — 대신 노출 시간 단축·별도 문법·CB-3 감시), 1주차 별 위치 회전(재탕).
- 근거: docs/team/specs/2026-11-20-slime-stages-3-8-callback.md, docs/team/research/2026-11-20/.

## 2026-11-20 리디자인 v2 R6 마스코트 배치: 선반 disc 묶음 예외·광고 1 이동·About 한 단·시트 보미만(팀)
- 맥락: 계획서 R6(D5 1:1, D6 한 뷰포트 1마리·광고 띠 400px 안 금지·한 마리 = 한 기능)를 실제 자리에 넣으며 규칙끼리 부딪히는 곳이 생겼다.
- **선반 disc 4장 = '1마리'로 센다(예외)**: 4선반 행의 40px disc(말랑 Puzzle·토리 Arcade·해씨 Classic·보미 Skill, idle)는 34px 정보 아이콘(선반 주인 표시)이라 한 묶음(`data-mascot-group`)으로 1마리 취급. 해씨는 갈색·크림 몸이 크림 UI에 묻혀 disc 바탕만 하늘색 `#bfe6ff`(나머지는 카테고리 wash 그대로). 카테고리 꽃 아이콘 4종(CategoryIcon)은 쓰는 곳이 없어져 삭제.
- **광고 1 이동: 선반 아래 → About 아래**(슬롯 이름 `home-shelves` → `home-about`, 고정 크기·DOM 미렌더 규칙 그대로). 선반 아래(disc와 48px)는 물론, '한 섹션 아래'(씨앗 도서관 아래)도 안 됐다: ① 검색 0 빈 상태에선 도서관이 ~250px로 줄어 빈 상태 해씨와 광고가 붙고 ② 1440에서 도서관 아래~푸터 광고 사이가 ~700px뿐이라 About 해씨를 두 광고 모두에서 400px 띄울 수 없다. About 아래면 선반·빈 상태와는 도서관·About만큼, About 해씨와는 About 블록 높이만큼 떨어진다. 대가: 1440에서 광고 1·2 사이가 정원 안내판 하나(약 160px).
- **About을 1024+에서도 한 단으로**(본문 최대 720px + 가이드 3칸 줄). 두 단(본문 | 가이드 360px)일 때 1440 About 높이가 430px뿐이라 머리 해씨 ↔ 광고 1 = 292px(불합격). 한 단으로 641px → 503px. 390은 원래 한 단.
- **빈 상태에선 해씨 think만**: 빈 상태 칸이 선반 바로 아래·About 바로 위라 다른 마스코트와 한 화면에 든다 → `.home-body:has([data-testid=browse-empty])`일 때 선반 disc 그림·About 해씨를 `visibility:hidden`(자리·disc 바탕 유지, CLS 0, 검색을 지우면 복귀). JS 없음(`:has` 미지원 브라우저 — Firefox 121 미만 등 — 에선 접기만 빠져 빈 상태에 2~3마리가 보일 뿐 기능은 같다). Continue 줄은 늘 4칸(최근 → 즐겨찾기 → 인기)이라 '빈 Continue'는 생기지 않는다 — 빈 상태 = 검색 0·My games 비어 있음.
- **결과 시트 = 보미 countdown 32px 하나**(카운트다운 옆, 소식 담당). 시안의 말랑 happy 모서리 걸터앉기(92px)는 넣지 않는다 — 시트 한 화면에 두 마리(D6), 말랑은 Puzzle 담당이지 결과 담당이 아님.
- **리더보드 머리 보미 deliver는 R7로**: /leaderboards가 아직 네온 틀이라 정원 그림을 머리에만 얹으면 틀이 섞인다. R7 배치에서 페이지를 정원 틀로 옮길 때 넣는다(자리 = H1 위, 96px, 사본 `bomi-deliver-192.webp`는 그때 생성).
- **404 신설**(`src/app/not-found.tsx` → out/404.html, wrangler `404-page`): 지금까지 Next 기본 404였다. 정원 paper + 크림 카드 + 말랑 dizzy 128px(첫 화면이라 eager) + 홈·전체 게임·Daily 링크, noindex.
- 그림 파일: 표시 크기 2배 webp 사본 `public/art/mascots/<이름>-<px>.webp`(원본 512px은 그대로). 합계 29KB(가장 큰 haessi-guide-192 8.4KB). lazy·width/height·alt="" 고정(`src/components/Mascot.tsx`).
- 검사: `e2e/mascots.spec.ts`가 390·1440에서 뷰포트 높이 간격으로 보이는 마스코트 ≤ 1, 광고 띠 ↔ 마스코트 ≥ 400px를 잰다. 광고가 꺼져 DOM이 없을 때는 광고 바로 앞 블록 `[data-ad-after]` 아랫변을 선으로 잰다(켜졌을 때 실제 거리의 하한).
- 06시 기획 v1(`docs/team/specs/2026-11-20-r6-mascots.md`)과 다른 점: 404 그림은 미사용 섬 그림(hub-404-drifted-islet) 대신 말랑 dizzy(확정 배치 지시), disc 해석은 '전신 ≥56px만 1마리'가 아니라 '묶음 = 1마리로 세어 지킴'(더 엄격), 빈 상태 2종 모두 해씨 think 하나(My games 안내 문구는 그대로), 빈 상태 칩·인기 4 추가는 안 함(이번 PR은 이미지 추가 범위).
- 버린 안: 광고 1을 도서관 아래(위 ①②), 빈 상태 칸에 min-height 520px을 줘 광고를 밀어내기(빈 화면이 과하게 큼), 해씨를 정원 안내판으로(요청 자리 = About, 안내판은 광고 2와 48px), disc 그림을 원본 512px 그대로(행 하나에 40KB×4).

## 2026-11-20 홈 모바일 씨앗 도서관 12개·AdSense 슬롯 ID 연결(오너)
- md(768px) 미만 씨앗 도서관 기본 12개(카테고리별 3), md 이상 24개 그대로. 13~24번째는 `max-md:hidden`(CSS만 — JS 폭 분기 없음, 113개 링크 HTML 유지, CLS 0). 홈 390 높이 5,054 → 4,586px(−468, 카드 6줄 × 78px — 목표 '약 650'에는 못 미침), 1440 3,741px 변화 0. 슬롯 이름 → AdSense ID는 `src/components/ads/adSlots.ts`(AD_SLOTS) 한 곳: home-about 3366937812, home-footer 5373706948(고정 320×100), 단위 없는 자리(game-incontent)는 null = 켜도 안 그림. `adsenseEnabled`는 false 유지(화면·DOM 변화 0).

## 2026-11-20 홈 히어로 키아트를 마스코트 4친구판으로(오너)
- 오너 "메인 화면 배경을 바꿔서라도 마스코트 4친구가 다 잘 나왔으면" → 후보 비교 후 데스크톱 `hub-hero-desktop-4f-d3.webp`(말랑이를 원래 디자인으로 고친 판), 모바일 `hub-hero-mobile-4f-a.webp` 선택. 넷이 그림 폭 62%를 차지해 예전처럼 섹션 전체를 cover로 덮으면 글·카드가 캐릭터를 가리므로 배치를 폭별로 바꿈: 768~1023 세로형은 데스크톱판을 글 아래 전체 폭(자르지 않음), 1024 이상(과 768~1023 가로형)은 오른쪽에 붙이고 넷의 왼쪽 끝이 카드 오른쪽 + 24px이 되게 폭 계산(cqw, 원본 1376 넘게 안 키움, 1440 넘으면 섹션 오른쪽 끝까지), 1280+ 티켓 줄은 카드·키아트 중 더 아래(키아트 바닥 8% 마스크 구간만 겹침). 옛 키아트 4장 삭제, 후보 7장은 `docs/design/hero-candidates/`로(배포 제외).

## 2026-11-20 리디자인 v2 R7a 정원 틀 배치 a: 스코프 2층·게임판 밤 정원·선정 규칙·대비 게이트(팀)
- 맥락: 계획서 D7(스코프 안에서만 `--neon-*` 재매핑, 20개씩)·D8(게임판은 짙은 남보라 유지, 바깥만 크림)·D11(게임 페이지 광고 ↔ 보드 150px)을 113개 게임에 옮기는 첫 배치.
- **스코프 2층**: `main[data-world="garden"]`(바깥 틀 = paper·cream·ink, `--neon-*` = 크림 위 짙은 꽃색 6종 ≥4.8:1, `--accent` = coral-text, color-scheme light) 안에 `[data-garden-board]`(게임 컴포넌트 전체를 감싸는 판, `--surface` #2e2342·`--bg` #241c4a·`--fg` cream·`--neon-*` = 밝은 꽃색 ≥6.3:1, color-scheme dark). 게임 컴포넌트는 한 줄도 안 바꿨다 — 같은 `text-neon-cyan`이 바깥에선 짙게, 판 안에선 밝게 읽힌다. 바깥 전용 규칙은 `:not([data-garden-board] *)`.
- **판 폭 = 예전 게임 폭**: 판에 여백 16px을 주되 `margin-inline: -16px`로 main 여백까지 넓힌다(390에선 화면 끝까지 띠, 640+에선 둥근 판 + ink 윤곽 3px + 판 그림자). 게임 안 레이아웃이 1px도 좁아지지 않는다. 판 안 글꼴은 예전 시스템 산세리프 그대로(Figtree로 바꾸면 글자 폭이 달라져 보드가 넘칠 수 있음), 바깥은 Figtree·제목/섹션 머리 Fraunces.
- **오리지널 3종은 `data-world="garden-room"`**: 자기 방(하늘·섬)을 직접 그리는 게임이라 틀 매핑을 하면 화면이 바뀐다 → 이번 배치에서 제외, 예전과 픽셀 같음. 오리지널 정원화는 따로(뒤 배치 또는 퀄리티팀).
- **배치 목록 = `src/lib/games/gardenRollout.ts`의 `GARDEN_BATCHES`**(되돌리기 = slug 1줄 삭제). 선정 규칙: ① 캔버스로 직접 그리는 게임(getContext 12종 + 말랑) 제외 ② 게임 컴포넌트 하드코딩 색(hex·rgba) 20개 이상 제외(퀄리티 장부 점검 끝난 2048만 예외) ③ 트래픽(metrics 11-15~20 게임별 이벤트·반응·점수 등록) 상위 + 퀄리티 장부 점검 끝난 게임 먼저 ④ 대비 게이트에서 게임 안 기존 결함이 나오면 그 게임은 결함을 고친 뒤 넣는다.
- **chess·mahjong 보류**: 트래픽 상위였지만 대비 검사에서 게임 안 기존 결함(체스 좌표 8px `text-fg-muted/70` 4.0:1, 마작 막힌 패 `#b9bccb` 위 색 글자 2~3:1 — 둘 다 예전 네온 화면에서도 같음)이 나와 flow·clusters(featured)로 바꿨다. 결함 수정은 퀄리티팀(장부 '세계관' 칸에 메모).
- **광고 150px(D11)**: 게임 페이지 광고(`game-incontent`)는 원래 FAQ·컬렉션 아래라 판에서 수천 px 떨어져 있다. 광고가 꺼진 지금은 광고 바로 앞에 높이 0 표시 `[data-ad-after="game-incontent"]`를 두고(모든 게임 — 높이 0이라 화면 변화 없음, 픽셀 diff로 확인) e2e가 `표시 아랫변 + 40px(mt-10) − 판 아랫변 ≥ 150`을 잰다. 켜진 빌드에선 실제 `ins.adsbygoogle`.
- **대비 게이트**: e2e가 main 안 보이는 글자 요소 전부(판 안 포함)의 글자색/뒤 배경(조상 배경 알파 합성, 그라데이션은 색 멈춤마다 최악값)을 재서 4.5(큰 글자 3.0) 미만 0개를 요구. 비활성 컨트롤·글자 없는 이모지·그림 위 글자는 제외. 관련 게임 카드의 'PLAY ►'(모바일 60% 불투명)만 걸려 정원 틀에서 불투명으로.
- 버린 안: 게임판까지 크림(D8 위반, 게임 안 하드코딩 흰 글자 대비 붕괴), 판에 여백만 주기(390에서 게임 폭 32px 감소), 공통 부품(Reactions·NextRail)에 `garden` prop 추가(113개 공통 코드 분기 — CSS 스코프로 충분), 원본 `data-world="garden"`을 오리지널에 남기고 `:not()`로 빼기(규칙마다 예외가 붙음).

## 2026-11-20 리디자인 v2 R7b 정원 틀 배치 b: chess·mahjong 대비 수정 후 투입·선정 순서·sliding 수정(팀)
- 맥락: R7a 규칙 4개(캔버스 제외, 하드코딩 색 ≥20 제외, 장부·트래픽 우선, 대비 결함은 고친 뒤 투입)로 두 번째 20개.
- **chess·mahjong 대비 수정(규칙·점수 변경 0, 색·크기만)**: 체스 좌표 `text-[8px] text-fg-muted/70`(칸 바탕에 따라 3.1~4.0:1) → `text-[10px] text-fg`(마지막 수 노랑·선택 하늘 덮개 위에서도 네온 ≥5.2·정원 ≥4.8). 마작 패 글자 = 짙은 단계(점 #164e63·대 #064e3b·萬 #7c2d12·바람 #4c1d95·中 #881337·發 #14532d·白 #334155 그대로), 막힌 패 `opacity 0.85` 제거(바탕 #b9bccb 불투명). **대가: 자유/막힌 패 밝기 구분이 약 2.2:1 → 1.74:1로 약해짐** — 바탕을 더 어둡게 하면 글자 4.5:1이 깨져(#164e63 3.7) 글자 대비를 택하고 감수(캡처상 구분은 됨, 퀄리티팀이 모바일 손 확인), 萬 보조 글자 `opacity-80` 제거 → 막힌 패 위 최저 2.0 → 4.8. 패 색은 하드코딩이라 네온·정원 같은 값.
- **sliding-puzzle도 같은 종류 결함**(흰 숫자 24px 굵게 on sky-500 2.7:1, 예전 네온에서도 같음) → 그라데이션 시작 sky-600(4.1:1). 한 단어 수정이라 미루지 않고 고쳐 넣었다.
- **선정 순서**: 11-15~21 지표에서 chess(64)·mahjong(14) 말고 남은 DOM 후보는 트래픽 0 → HANDOFF R7a 후보 8개(tetris·yahtzee·freecell·spider·jigsaw·memory-game·tic-tac-toe·connect-four) + 레지스트리 앞쪽 고전(검색 유입 대상) 10개. 레지스트리 순서상 앞인 mastermind·dots-and-boxes·maze·number-memory·word-search는 제외 사유 없이 R7c 첫 순서로 넘겼다(보드 게임 checkers·reversi를 chess와, nonogram을 퍼즐 묶음으로 먼저 넣음). unblock(hex 20)·ticker(25)는 규칙상 계속 뒤.
- e2e '배치 밖 게임은 예전 그대로' 기준 게임을 tic-tac-toe(배치 b로 들어감) → kakuro로 바꿨다.

## 2026-11-20 /leaderboards 정원 틀 + 머리 보미(R6 이월, 팀)
- 맥락: 개념서 진단 #6(네온 카드·🥇 이모지·"WEEK 2026-W47" 픽셀 폰트 — '상을 받는 느낌이 없음')과 R6 이월(머리 보미 deliver). 데이터·API·정렬(`orderBoards`)·점수 형식(`formatBoardScore`)·제출 로직은 그대로, 겉모습만.
- **스코프 `main[data-world="garden-hub"]`**: 게임 페이지용 `garden`(토큰 2층 재매핑)을 쓰지 않고, 크림 paper·ink 클래스로 직접 칠한다. globals.css는 body 바탕 paper + 신스웨이브·줄무늬 끄기만 `garden`과 같은 규칙에 붙였다(게임 페이지 게이트 `garden-frame.spec`이 이 페이지를 세지 않게 값을 달리함).
- **카드 = '연감 한 쪽'**: 크림·2px ink·판 그림자, 윗단 띠·아이콘 disc = 카테고리 꽃색 4종(`CATEGORY_TINT`, 홈 씨앗 봉투와 같은 표). 게임별 랜덤 네온 accent 폐기. 제목 Fraunces 18, 부제 "Skill · top 3 · 단위". 1~3위 = 벡터 메달 `RankMedal`(리본 + 원판 + 숫자, 이모지 없음), 빈 자리는 흐린 메달 + "Open spot" — 카드는 늘 3칸이라 높이가 같다. 점수 tabular-nums.
- **주 표기**: 서버 ISO 주 → "This week · Nov 16–22"(UTC 월~일, `src/lib/leaderboardWeek.ts`, 달 이름 고정 표) + "New boards Monday, 00:00 UTC". 지금 주와 다르면 "Week of …". 지시서 예시 "Nov 17–23"은 2026-W47의 요일이 하루 밀린 값이라 실제 계산(16–22)을 따랐다.
- **머리 보미 deliver 96px**(H1 위, eager — 첫 화면, 사본 `public/art/mascots/bomi-deliver-192.webp` 9.2KB) + 한 줄 "Fresh from the Star Well: this week's brightest stars." — Bomi(lines.md #41 신설, 바이블 '별우물 = 리더보드, 소식은 보미'). 페이지 마스코트 1마리, 광고 자리 없음(개념서 광고 표: 리더보드 상단 광고 없음) → D6 400px은 해당 없음(e2e로 광고·`data-ad-after` 0 고정).
- **상태**: 로딩 = 모든 보드 카드가 같은 높이 막대로(제목·링크는 정적 HTML — 예전처럼, 화면 읽기 알림은 `role=status` 한 곳), 빈 주(기록 0) = 주 라벨 둘째 줄 안내 + 카드 없이 **펼친** 전체 목록(44px 링크), API 실패 = 정원 안내 카드 + All games 44px. 주가 지금과 다르면 둘째 줄 'Refreshing for the new week…'.
- **CLS**: 예전 페이지는 데이터가 오면 0.53~0.65(390·1440, 400ms 지연 흉내). ① li key = 자리 번호(slug key면 화면 밖 카드가 위로 '이동'으로 잡힘), 카드 key = slug(다른 게임이 되면 새로 마운트 — 포커스·New 뱃지가 이전 게임 것으로 남지 않게, 새 노드는 shift로 안 셈) ② 주 라벨 56px 고정 ③ 허브(실패 카드 포함) 최소 높이 100svh — 보드가 적거나 0이거나 실패해도 FAQ가 첫 화면으로 끌려오지 않는다. e2e가 네 경우(보드 3·1·0·실패) CLS ≤ 0.05를 고정.
- 리뷰 반영(독립 리뷰 11-20, 7.5/10): 실패 상태 CLS 구멍, 빈 주 85장 빈 카드(390 약 19,000px·빈 줄 255번 낭독) → 펼친 목록, key 부작용, 카드 제목 h2, 흐린 메달 aria-hidden + '2nd place:' 읽기 글자, 정렬 순서 단언·CLS 회귀 e2e. 대비 검사 함수 공용화(garden-frame.spec과 중복)는 R7c가 그 파일을 쓰는 중이라 다음으로.
- 버린 안: 빈 주에 모든 보드를 빈 카드로(위 리뷰), 개념서의 꽃 단상(포디움) 일러스트(새 그림 필요 — 그림 예산 밖, 다음 후보), 게임별 탭(한 화면에 보드 전부가 지금 허브의 역할), garden 스코프 재사용(게임 페이지 게이트·토큰 재매핑과 섞임).

## 2026-11-20 북극성 문서 + 오너 승인 A~H 배치 (오너 지시, 제품 전략)
- 맥락: 오너 "개별 사이트의 방향성을 잘 설정하고 팀 모든 인원이 그대로 나아가길". 스승님 제안 A~H는 오너 "다 추천대로" 승인.
- 선택: `docs/team/NORTH-STAR.md`(90일, 11-20~02-17). 북극성 = **주간 재방문 방문자**(7일 중 2일 이상 온 고유 vid). '오늘 호 완료'는 오리지널 3종에서만 잡혀 클래식(페이지뷰·AdSense 바탕)을 놓치므로 보조로 내렸다(그로스 리뷰). 목표는 절대값 대신 12-04 기준값의 배수(지금 값이 측정 없음·거의 0).
- 연결: SESSION-GUIDE 맨 위 북극성 박스, 끝난·겹친 최우선 박스 2개(11-19 저녁·11-19 깊이)는 진행 중 박스의 스펙 링크와 NORTH-STAR 4장으로 흡수(G), ROTA 교대 규칙 0(시작 확인·끝 지표 한 줄), 20시 요약 첫 줄 북극성 값, OPERATING 일일 출시 원칙에 B 조정(측정·테스트 부채 PR도 출시), ROADMAP·ROTA 13·18시 신작은 B 관문 전 비공개.
- 리뷰: 그로스·비평가 독립 리뷰 2회 반영(북극성 교체, ROADMAP 숫자 오인용 수정, C 담당을 신작 교대로, n<30 대체 판정 경로).

## 2026-11-20 리디자인 v2 R7c 정원 틀 배치 c: 권장 20개 중 2개 R7d로 미루고 polytap·deepdive로 채움(팀)
- 맥락: R7b 인계 권장 20개(레지스트리 순, 트래픽 전부 0). 20개 모두 getContext 0·하드코딩 색 <20을 파일로 확인(gem-match 12 — DOM 보석 그리드라 그대로 넣음).
- **대비 수정해 넣음(색만, 규칙·점수 변경 0)**: duplex 잠긴 팩 글자 `text-fg-muted/50` → `text-fg-muted`(3.24 → 8.41:1, 잠김은 🔒와 바탕 surface/40으로 여전히 구분), polytap 패드 보조 글자 `×N beats` `opacity-80` 제거(4.43 → 5.96:1). 둘 다 R7b 인계의 '알파 섞은 muted' 패턴.
- **R7d로 미룸(최소 수정이 게임 표현을 바꿈)**: dots-and-boxes — 차례 표시 You/CPU의 비활성 쪽 `opacity 0.4`(정원 2.1:1, 네온에서도 2.1). 4.5를 넘기려면 opacity ≥0.82라 차례 구분이 사라진다 → 차례를 밑줄·점 같은 다른 단서로 바꾸는 작은 디자인 수정이 필요. decant — 밴드 숫자 `hsl(h 70% 12%)` on `hsl(h 62% 52%)`가 파랑(h240)에서 2.4:1, 바탕을 L 64%까지 밝혀도 4.29 → 밴드 색 자체가 바뀌므로 숫자 색을 밴드 밝기에 따라 흰/검으로 고르는 수정이 맞다(같은 bandColor를 쓰는 loopgrid·interlock도 같은 결함 예상).
- 빈 두 자리는 레지스트리 다음 DOM(캔버스·ticker 건너뜀) polytap·deepdive로 채움.
- 진행 중에만 생기는 덮개 위 글자(공통 GameOverlay 승패 모달): mastermind 패배·number-memory 게임오버·pinwheel 'Off the board!'를 실제로 일으켜 같은 대비 계산을 돌림 — 최저 7.52:1(제목, 큰 글자 기준 3), 본문 최저 8.48:1. 모달 패널은 `bg-bg-2/85` 위라 아래 판이 15%만 비쳐 여유가 크다.
- **nonogram(R7b 배치) 끝난 줄 단서 `text-fg-muted/45` → `/75`**: 무작위 판에 단서 0인 줄이 있으면 로드 직후부터 '끝난 줄'로 흐려져(2.9:1) 게이트가 판에 따라 걸렸다(R7b 때는 운 좋게 통과). 활성 단서 `text-fg`(13:1)와의 구분은 남기고 5.4:1로. duplex 판의 등장 3D 뒤집기도 main에서 이미 390에서 순간 가로 넘침(최대 402px)이 있던 것을 `overflow-x-clip` 상자로 막았다.
- **sudoku(R7a 배치) 다 쓴 숫자 패드 `text-fg-muted opacity-50` → `opacity-75`**: nonogram과 같은 '판 운' 결함 — 한 숫자가 9개 다 주어진 판이면 로드 직후 3.2:1로 게이트가 걸렸다(R7c 리베이스 뒤 전체 e2e에서 1회 발생, 10회 반복에선 재현 안 됨). 5.4:1로, 활성 숫자(`text-fg`)와 구분은 유지.

## 2026-11-20 리디자인 v2 R7d 정원 틀 배치 d: 미룬 2개를 '색만' 수정으로 넣음, 색 밴드 숫자 공용 규칙(팀)
- 맥락: R7c 인계 — 남은 DOM 레지스트리 순 20개(ticker 25·unblock 20·캔버스는 R7f). 20개 모두 getContext 0·하드코딩 색 <20을 `gardenRollout.test.ts`가 확인.
- **dots-and-boxes 넣음**: 쉬는 쪽 차례 표시 You/CPU의 글자를 opacity 0.4(2.1:1) 대신 `var(--fg-muted)` 색(정원 판 8.4:1, 네온도 muted), 색 점만 opacity 0.4 유지. 차례 구분은 '플레이어 색 글자 + 밝은 점' vs 'muted 글자 + 흐린 점'으로 남는다. R7c가 걱정한 '차례 구분이 사라짐'은 글자 전체를 0.82 이상으로 올릴 때의 이야기라, 글자색과 점을 나누면 표현을 바꾸지 않고 통과한다(밑줄 같은 새 단서를 더하지 않음).
- **decant 넣음 + 공용 `src/lib/games/bandInk.ts`**: 밴드 숫자색 = 원래 짙은 글자(L 12%)가 4.5:1 이상이면 그대로(밝은 밴드 픽셀 그대로), 아니면 흰 글자, 그래도 모자라면 L 6%, 마지막 검정(흰 글자가 4.5 미만이면 바탕 휘도 > 0.183이라 검정 ≥4.66 — 어떤 색이든 보장). 밴드 색은 그대로. 같은 결함인 배치 d의 interlock(최저 3.2)·turntile(easy 파랑 2.4)·flapjack(2.7)에도 같은 함수. 버린 안: 밴드를 밝히기(R7c 계산상 L 64%에도 4.29, 밴드 색이 바뀜), 숫자에 외곽선(표현 변경).
- **tripeaks**: 못 내는 카드(회색 면 #c7c9d6) 위 빨강 #d81f3a(3.05:1) → 그 상태에서만 #a50f2a(4.72). 낼 수 있는 카드 빨강은 그대로. pyramid의 같은 회색 면은 버튼이 disabled라 WCAG 예외(게이트도 건너뜀) — 손대지 않음.
- **덮개 대비를 스크립트로 승격**: R7c는 손으로 계산 → 두 번째라 `scripts/garden-overlay-contrast.mjs`(게임별 '덮개 뜰 때까지 두는 법' RECIPES, 미달 시 exit 1). 대표 3게임 dots-and-boxes 패배·tripeaks/golf 'No moves left' 최저 7.52:1(패배·막힘 쪽만 — 승리·무승부 변형은 안 잼). 비활성 Submit(이름 빈칸, opacity-50)은 게이트와 같이 예외.
- e2e '배치 밖 게임' 기준: kakuro가 들어가 slosh(레지스트리 맨 끝 DOM)로.

## 2026-11-20 리디자인 v2 R7e 정원 틀 배치 e: 남은 DOM 18개 한 배치로, 색 밴드 2개 bandInk, 승리 모달 측정(팀)
- 맥락: R7d 인계 — 남은 DOM은 정확히 18개(전부 getContext 0·하드코딩 색 <20, `gardenRollout.test.ts`가 확인). 20 미만이라 한 배치(e)로 끝내고, ticker(색 25)·unblock(색 20) + 캔버스 10종은 R7f.
- **loopgrid·carousel = R7d와 같은 색 밴드 숫자 결함 → 같은 `bandInk`**: loopgrid `bandInk(hue, 62, 52, 70)`(최저 2.43 → 4.79), carousel `bandInk(hue, 70, 52, 80)`(2.33 → 4.74). 원래 짙은 글자가 4.5 이상인 밝은 밴드는 픽셀 그대로, 밴드 색 그대로. `bandInk.test.ts` 실제 색상 표에 두 줄 + carousel 0~360° 일괄. 버린 안: 밴드 밝히기(R7c 계산상 색이 바뀜).
- 나머지 16개는 수정 없이 게이트 통과(3회 반복 54/54). 대비 결함을 '표현 바꿔야 하는 것'으로 미룬 게임 0.
- **승패 모달 승리 변형 측정**: `garden-overlay-contrast.mjs` RECIPES를 `{ slug, init, play }` 객체도 받게 넓히고 slotter 두 레시피 — `slotter-win`(첫 판 + 세션 판 수 2 심음 → 'New best!' variant win·Confetti·runMilestone 3판) 최저 8.48, `slotter`(최고 기록 999 심음 → 'Row broken!' 패배) 7.52, 390·1440 둘 다. 호박색 줄은 runMilestone 줄 대신 목표 넛지('⚡ 2 more games for Marathon')가 떴다 — 같은 `text-neon-amber` 클래스라 같은 색을 잰 것. `--shots`로 모달 화면 저장.
- 발견(미룸): 판이 짧은 게임(slotter)은 390·1440 모두 모달 상자가 판 밖(크림 바탕 — 위 GOAL 상자·아래 Play next 카드) 위로 넘친다. 덮개 바탕(남보라 75%) + 상자(85%)가 겹쳐 크림 비침은 ~4%라 대비 영향은 작지만 '판 안 모달'로 안 보임. 공용 GameOverlay(바텀 시트 PR #218 영역)라 이 배치에서 손대지 않고 HANDOFF·장부에.
- e2e '배치 밖 게임' 기준: slosh가 들어가 ticker로(R7f 뒤엔 지우거나 오리지널 검사로).

## 2026-11-20 리디자인 v2 R7f 정원 틀 마지막 배치 f: ticker·unblock + 캔버스 10종, 캔버스 글자 대비 스크립트, 짧은 판 모달 최소 높이(팀)
- 맥락: R7e 인계 — 남은 것은 하드코딩 색이 많은 DOM 2개(ticker 25·unblock 20)와 캔버스로 판을 직접 그리는 10종(breakout·pong·bubble-shooter·flappy·space-shooter·tower-stack·flywheel·ripple·latch·backspace). 12개라 한 배치로 끝내 **전 게임 정원 틀**(정원 틀 110 + 오리지널 방 3 = 113, 미적용 0).
- **캔버스 게임 처리 = 판 밖 DOM만**: 정원 틀은 `[data-garden-board]` 스코프의 토큰 재매핑이라 DOM(점수 칩·버튼·안내·시작 덮개)은 자동으로 바뀌고, 캔버스 안 그림(하드코딩 색)은 그대로다. 캔버스 바탕은 대부분 투명이라 그 뒤 `bg-surface`(정원 판에선 #2e2342)가 비친다 — 예전 거의 검정 바탕보다 조금 밝지만 판은 여전히 어두워(D8) 밝은 네온 그림이 그대로 읽힌다. **캔버스 색 상수 수정 0**(필요 없었음, 물리·판정 무변경).
- **캔버스 판독성 검사 = `scripts/garden-canvas-contrast.mjs`(신설)**: 페이지보다 먼저 `CanvasRenderingContext2D.fillText`를 감싸, 글자를 그리기 **직전**에 그 글자 상자(measureText × 현재 변환)의 픽셀을 읽어 = 글자 바로 뒤에 이미 그려진 것과 글자색(fillStyle × globalAlpha)의 대비를 잰다(투명 픽셀은 캔버스 뒤 CSS 바탕과 합성). 판정은 상자 픽셀 대비의 중앙값(주된 바탕), 하위 10%는 기록만(움직이는 그림 위 순간 겹침은 캡처로). 몇 초 실제 플레이(누르기·방향키·스페이스)하며 ready·play 캡처를 남긴다. 결과: 캔버스에 글자를 쓰는 4종 — flywheel RPM 6.23(전 6.72)·ripple 9.79(전 10.55 — 부표 위치가 판마다 달라 흔들림)·backspace 11.19(전 11.86), 전 값은 `r7f/canvas-contrast-before.json`. tower-stack 'PERFECT ×N'은 연속 완벽 쌓기 때만이라 이번 플레이에선 안 뜸 — 스크립트가 통과가 아니라 '미측정(조건부)'로 따로 보고(장부·손 확인). 나머지 6종은 캔버스 글자 0(점수·안내 전부 DOM HUD → 게이트가 봄).
  - 버린 안: 캔버스 스크린샷 OCR(의존성·오탐), 캔버스 전체 평균 대비(글자 위치를 모름), 손 체크리스트만(회귀를 못 잡음).
- **`gardenRollout.test.ts` 규칙을 캔버스용으로**: 'getContext 0'을 'getContext가 있으면 `GARDEN_CANVAS`에 있어야 하고, 목록에 있으면 getContext가 있어야 한다'(목록 밖 캔버스 게임이 몰래 들어오지 않게 = 캔버스 대비 스크립트 대상 누락 방지)로, '하드코딩 색 < 20'은 DOM 배치 b~e만(f는 그 규칙으로 미룬 게임 자체). 새 검사 '전 게임 정원 틀': `gardenPending(레지스트리 slug)`가 `[]` + 정원 틀 + 오리지널 = 레지스트리 수 — 새 게임을 레지스트리에 넣으면 배치에 넣으라고 깨진다.
- **짧은 판 모달 넘침 = 공용 GameOverlay 최소 수정**: 덮개(`absolute inset-0`)보다 상자가 크면(slotter 168 vs 440, ticker 271 vs 506, flappy 358 vs 400) 상자가 위아래로 판 밖 크림 위로 넘쳤다. 덮개가 뜬 동안만 **덮개 자리(`offsetParent` = absolute inset-0의 기준)의 min-height를 상자 + 24px로** 늘리고 닫히면 원래 값으로(useLayoutEffect + ResizeObserver — 넛지·점수 제출 칸이 늦게 붙어도 다시 잼). 같은 자리에 덮개가 둘 이상 동시에 떠도 원래 값을 한 번만 기억(WeakMap 참조 수, 마지막이 닫힐 때 복구 — 유닛 테스트). 상자가 들어가는 게임은 min-height를 건드리지 않고, 클래스 변화는 `justify-center` → `justify-center-safe`뿐(넘치지 않으면 같은 계산 — 고정 높이 자리에서 그래도 넘치면 위로는 안 넘침). 실측(상자가 덮개 사각형 밖으로 나간 px, 덮개의 overflow와 무관): slotter 272 → 0px(390)·252 → 0(1440), 승리 304 → 0·284 → 0, 덮개 높이 ≥ 상자 높이·스크롤 없음(ticker 530/506, flappy 424/400).
  - 리뷰 반영: 첫 판은 안전망으로 덮개에 `overflow-y-auto`를 줬으나 overflow-x도 auto가 돼 상자 발광(neon-box 그림자)이 덮개 경계에서 잘려 '들어가는 게임'의 픽셀이 바뀌었다 → 뺌. 넘침 지표도 첫 판은 `overflow`가 보이지 않으면 0으로 쳐 구조상 0이었다 → 사각형 실측으로.
  - 버린 안: 덮개 안 스크롤만(먼저 해 봄 — slotter는 168px 상자 안에 440px를 스크롤해 'Play again'이 가려짐, 더 나쁨), 상자를 판 대신 화면 고정 모달로(게임 안 덮개 = 모달 아님이라는 #218 결정과 어긋남, 113개 표현 변경), compact 자동 적용(여전히 168px에 안 들어감).
  - 대가: 넘치던 게임은 결과가 뜨는 순간 판이 상자만큼 길어져 아래 내용이 내려간다(결과는 직전 입력 직후라 CLS 집계 밖이고, 닫으면 원래대로). flappy 같은 정사각 캔버스 판은 캔버스 자체는 정사각 그대로(`canvas.style.height` 고정)이고 그 아래 42px(390)이 빈 판 바탕 띠로 생긴다(덮개 뒤). flappy·tower-stack은 판을 감싼 요소를 ResizeObserver로 지켜봐 덮개가 뜰 때 한 번 다시 그린다 — 끝난 판이라 무해.
- e2e '배치 밖 게임' 테스트(ticker 기준)는 배치 밖이 0이 돼 **오리지널 방 검사**로 바꿈: plop-landing = garden-room·어두운 바탕·main 토큰 그대로, 정원 틀 페이지(breakout)에서도 전역 토큰 그대로(D7).
- 배치 밖 diff: f가 아닌 101게임 전부(R7a~e 98 + 오리지널 3) × 390·1440 — 202항목 중 200항목 0px, 나머지 2항목(slotter 390·overdub 390)은 main↔main 흔들림과 같은 크기(타이머 화면) — 다시 찍으면 0px, base↔base 단독 실행에서도 같은 흔들림(overdub 10302·12783px) → 변화 0(`r7f/diff-outside.json`).

## 2026-11-20 PR 단계 CI 도입, 만성 실패 테스트 0 (오너 승인 제안 C)
- 맥락: 전체 vitest가 늘 빨개서(문서상 ~34건) 배포 게이트에서 빠져 있었고, 머지 전 검사는 루틴이 `vitest related`로만 했다. 스승님 원칙 통합 목록 C(docs/team/mentor/lydia-hallie.md 7장)를 오너가 11-20 "다 추천대로" 승인.
- 원인 분류(11-20 main, Node 22): 27건 전부 **부하 타임아웃**(1,000시드 퍼징·BFS 레벨 검증·가짜 타이머로 한 판 끝까지 도는 컴포넌트 테스트가 기본 5초 초과, 로컬 load 40+에서). 진짜 버그 0, 시간 의존 0, 낡은 기대값 0(GameMahjong 'step back'은 앞 테스트 타임아웃의 여파, 한도만 늘리면 통과). 이와 별도로 **Node 25+**(로컬 Node 26)에서는 전역 localStorage가 jsdom 것을 가려 368건이 깨졌다.
- 선택: vitest.config.ts에서 testTimeout·hookTimeout CI 15초·로컬 60초(검증 범위 그대로), deploy.yml에 전체 vitest 복귀(브랜치 보호 전 안전망), 워커에 `--no-experimental-webstorage`. `.github/workflows/ci.yml`(pull_request): typecheck·lint / 전체 vitest / build·check-routes·e2e 스모크(garden-frame·result-sheet·홈 63건) 세 job 병렬, 캐시(pnpm·.next/cache·Playwright). 첫 측정 벽시계 약 3분 40초.
- 버린 안: 무거운 테스트 skip·축소(테스트 약화), 전체 e2e를 PR마다(smoke.spec 게임별 158건 — 스모크로 충분, 전체는 기존대로 루틴·로컬), 전역 60초를 CI에도(리뷰: 실제 필요의 20배 — CI는 15초).
- 남은 것: 로컬 과부하(load 45+)에서 vitest가 드물게 `[vitest-worker]: Timeout calling "onTaskUpdate"`(러너 RPC 타임아웃, 테스트는 전부 통과)로 exit 1을 낼 수 있다 — 테스트 코드 문제 아님, CI에선 재현 안 됨. 브랜치 보호에 CI 필수 체크를 켜는 것은 오너 할 일.

## 2026-11-20 오늘 방문자: 워커 + D1 일별 고유 방문자 카운터 (오너 "today 방문자 나왔으면 좋겠어")
- 선택(오너): 사이트에 공개 표시 + 아침 메일·20시 요약에도.
- 집계 방법 비교
  - (a) Cloudflare 분석: 존 `httpRequests1dGroups.uniq.uniques`는 이미 지표 토큰으로 읽히지만 **봇 포함**(11-19: 고유 745 vs 페이지뷰 768, AE pageview는 하루 수십) — 공개하면 부풀린 숫자다. AE `mg_events`의 vid 고유 집계는 표본 추출이 있고 vid를 클라이언트가 정해(curl로 vid만 바꿔 부풀리기) 공개 숫자로 약하다. 워커 시크릿 `CF_ANALYTICS_TOKEN`은 등록돼 있지만 라이브 `/api/popular`가 `{"games":[]}`라 AE 읽기 경로가 지금 동작하는지도 확인되지 않았다.
  - (b) **채택**: 모든 페이지가 보내는 `/api/hit` 'pageview'(JS 비콘 = 사람이 연 페이지)를 받을 때 워커가 D1에 센다. 같은 UTC 날 같은 IP는 1회(IPv6는 /64), 봇·스크립트 UA·빈 UA 제외, 같은 사이트 요청만(Sec-Fetch-Site same-origin 또는 Origin 일치 — curl 한 줄 부풀리기 문턱, 위조는 가능). 정확도: 한 집 여러 기기(NAT)는 1명으로 덜 세고, 반대로 한 사람이 하루에 Wi-Fi↔LTE를 오가면 2명으로 셀 수 있다(IP 기준의 한계 — 양쪽 오차가 있다). 비용: 새 방문자당 D1 쓰기 2(INSERT·UPDATE) + 같은 날 재방문은 INSERT OR IGNORE 1, 읽기는 엣지 60초(키에 UTC 날짜) + isolate 15초 캐시. 지연: 최대 약 2분(엣지 + 브라우저 캐시). 화면은 응답 day가 지금 UTC 날짜가 아니면 쓰지 않는다(자정 직후 어제 숫자 방지).
- 개인정보: IP 원문 미저장. `visit_seen(day, h)`의 h = HMAC-SHA256(키 = RATE_SALT|그날 무작위 솔트, IP 셀) 앞 16바이트. 다음 날 첫 방문 때 지난 날 솔트 NULL(먼저) + 해시 행 삭제 → `visit_days(day, visitors)` 숫자만 남는다. 솔트가 NULL인 지난 날 요청(자정 직후 늦게 도착)은 세지 않는다(재생성하면 이중 카운트). 운영에 RATE_SALT 시크릿이 있다(`wrangler secret list` 이름 확인, 11-20) — D1만으로는 그날 안에도 되돌릴 수 없다.
- D1: `db/migrations/0002_visitors.sql`(새 표 2개, 추가 전용·멱등, 기존 표 무변경, DROP 두 줄로 되돌림). deploy.yml이 배포 전에 별도 스텝·`--command`(일반 쿼리 경로)로 원격에 적용(실패해도 배포 진행 — 워커는 표가 없으면 세지 않고 홈 줄은 빈 줄). 저장 형식이 새로 생기므로 독립 리뷰 2회.
- 공개 표시: 홈 히어로 바로 아래(본문 맨 위, Continue 줄 위) 한 줄 — 10 이상 "Today in the garden: N visitors · since 00:00 UTC", 1~9는 숫자 대신 "A few visitors in the garden today · since 00:00 UTC", 0은 빈 줄(390에서 한 줄에 들어가는 길이). 높이 예약(h-5)이라 늦게 오거나 실패해도 CLS 0. 광고 밴드는 본문 맨 아래(About 아래·푸터 앞)라 거리 규칙 그대로.
- 보고: daily-metrics에 '방문자(UTC, 사이트 집계): 어제 N / 오늘 지금까지 N' + 7일 줄. OPERATING 0-1-6·SESSION-GUIDE 06시·20시 메일 형식에 같은 줄.
- 첫날(11-20) 숫자는 배포 시각부터라 하루치가 아니다.

## 2026-11-20 저장소 안전 설정 커밋 — 되돌릴 수 없는 명령만 deny + hook(exit 2) (오너 승인 제안 E, 고위험)
- 맥락: 금지 목록(main 직접 푸시·force push·직접 배포 등)이 SESSION-GUIDE 문장뿐이었다. 스승님 원칙 H3(되돌릴 수 있나가 기준)·H6(hook으로 강제, 실패는 exit 2), 오너 11-20 "다 추천대로". 문서 대조 메모는 docs/team/mentor/lydia-hallie.md 7장 'E 실행 기록'.
- 선택: `.claude/settings.json`(공유, 커밋)에 정적 deny + PreToolUse(Bash) `scripts/hooks/guard-bash.mjs` + Stop `scripts/hooks/stop-unsaved-work.mjs`. 샌드랩과 같은 파일.
  - 막음: main/master 직접 푸시·삭제, force push(`--force`·`-f`·`--force-with-lease`·`+refspec`), `push --mirror/--all/--prune`, `git reset --hard`, `git clean -f`, 로컬 배포(`wrangler deploy`·`versions deploy`·`pnpm/npm run deploy*` — 배포는 main 머지 시 Actions), 원격 D1 쓰기(`d1 execute --remote`의 `--file`·쓰기 SQL·SQL을 못 읽는 경우, `migrations apply --remote`, `time-travel restore`), wrangler 자원 삭제·secret 변경, `gh repo delete`, `gh pr merge --admin`(CI 우회), `gh api`로 저장소·main 삭제·보호 규칙·ruleset 변경, `rm -r`로 저장소 루트·상위·홈·`/`, `.env*`·`.dev.vars*`·`~/.ssh`·wrangler·gh 자격 증명 읽기.
  - 통과(팀 절차 대조, 리뷰 ①이 135개 명령 실측): 기능 브랜치 push·원격 기능 브랜치 삭제, `gh pr merge --squash`(·`--auto`), 원격 D1 **읽기**(`--remote --json --command "SELECT …"` — metrics·조사에 씀), `wrangler dev`·`deployments list`·`rollback`(비상 복구), `rm -rf .next out`.
  - Stop: 클라우드(`CLAUDE_CODE_REMOTE=true`)에서만, 커밋 안 된 파일·원격에 없는 커밋이 있으면 한 번 막는다(`stop_hook_active`로 두 번째는 통과). 클라우드 세션은 끝나면 사라져 되돌릴 수 없기 때문. 로컬은 아무것도 안 한다(공유 체크아웃은 늘 더럽다).
- 독립 리뷰 2회 반영(서로 다른 서브에이전트): ① 팀 운영 오탐 — 작은따옴표 안 백틱(커밋 메시지·PR 본문의 '`git push origin main` 금지' 인용)을 명령으로 읽던 것 수정, SQL `replace(…)` 함수 오판 수정, 샌드랩 .gitignore에 `.claude/worktrees/`·`*.log`·`play-result.png`(Stop hook이 세지 않게). ② 우회 — `gh workflow run deploy.yml --ref <브랜치>`(리뷰 안 된 코드 프로덕션 배포)를 hook으로 막고 **deploy.yml 배포 job에 `if: github.ref == 'refs/heads/main'`**(진짜 경계), main 위의 `git push origin $(git branch --show-current)`, `rm -rf $(pwd)`·백틱, 하위 폴더의 `.env`(Read 규칙을 `./.env` → `.env`로 — 문서상 이름만 쓰면 모든 깊이), `cat/cp/source .env`·`gh auth token`·`printenv *TOKEN*`, `git restore .`·`checkout -- .`·`stash drop/clear`, `wrangler@4`·앞쪽 옵션(`--env x deploy`)·`versions secret`, `--command` 두 번, `gh api` 필드가 있으면 기본 POST·main ref PATCH. Stop hook은 stash와 **모든 로컬 브랜치**의 미푸시 커밋까지 센다.
  - 남긴 것(일부러 피하려 할 때만 뚫림, fail-open 전제): git alias·긴 옵션 축약(`--force-w`)·`$'…'`·`B=main; git push origin $B`·`xargs git push`·`find -delete`·`rimraf`·`send-pack`·graphql 일반 mutation. `wrangler deploy --dry-run`·`pnpm deploy`·`git clean -fn`은 막히지만 쓸 일이 없고 메시지가 대안을 준다.
- 버린 안: PostToolUse 린트·Stop 관련 테스트·TaskCompleted 테스트(교대마다 수 분, PR CI가 같은 검사), ask 규칙(루틴은 auto mode라 ask에서 사람을 기다리며 멈춤), 정적 deny만(문서상 `git -C . push`·`sh -c`를 못 잡음), hook만(node가 없거나 스크립트가 죽으면 fail-open — 정적 deny가 뒤를 받침), `git reset --hard origin/*`만 막기(로컬 `--hard`도 커밋 안 한 작업을 지운다).
- 한계: 명령 문자열 검사라 보안 경계가 아니다. 진짜 경계는 GitHub 브랜치 보호(오너 몫). 저장소 여러 개를 고른 클라우드 세션은 이 파일의 권한·hook을 읽지 않는다(문서). 루틴 실제 적용은 첫 교대가 시험해 HANDOFF에 기록.
- 같은 PR: `src/app/fonts/OFL.txt`에 Fredoka(2016 The Fredoka Project Authors)·Press Start 2P(2012, Reserved Font Name "Press Start 2P") 저작권 표기 추가 — google/fonts의 각 OFL.txt 문구 그대로, 파일 name 테이블과 일치 확인.

## 2026-11-20 공통 BottomSheet 하나 + UX 친화성 체크리스트 (오너 지시 "손잡이를 잡고 당길 수 있게, 모든 부분을 사용자 친화적으로")
- 맥락: 결과 시트(R5)의 손잡이는 그림뿐이라 배경 탭으로만 닫혔다. 사이트의 모달은 이 시트 하나였고(헤더 메뉴·공유·제출은 모달이 아니라 제자리 칸), 게임 안 덮개(GameOverlay·Simon Ready·Zero Hour Paused)는 판 위 `absolute` 칸이라 모달이 아니다.
- 선택: `src/components/sheet/BottomSheet.tsx` 하나로 통일(길은 하나). 닫는 길 6개(손잡이 끌기·손잡이 탭/Enter/Space·배경 탭·Esc·뒤로 가기·시트 안 닫기 버튼)가 같은 퇴장 모션·같은 onClose로 모인다. 결과 시트는 내용만 남기고 이걸 쓴다.
- 숫자: 손을 뗄 때 높이 25% 넘게 내려갔거나 직전 100ms 속도 > 0.5px/ms(최소 12px, 프레임이 100ms보다 성긴 느린 기기는 바로 앞 표본까지, 150ms 넘게 멈췄다 놓으면 0)면 닫힘, 아니면 300ms 복귀. 판정 거리 6px. 열기 280ms·닫기 240ms, `cubic-bezier(0.32, 0.72, 0, 1)`(iOS 시트 감속, vaul과 같은 곡선). 모션 줄이기면 0ms(끌기는 손가락을 그대로 따라감 — 직접 조작이라 유지).
- 끌기와 스크롤: 손잡이는 언제나, 내용은 터치·펜이고 안쪽 스크롤이 맨 위이며 첫 움직임이 아래일 때만 끌기. 마우스는 손잡이에서만(내용의 글 선택·클릭 우선). 입력칸에서는 시작하지 않는다.
- **768px 이상 = 가운데 카드, 끌기 없음, 손잡이 숨김**: 데스크톱엔 끌 손가락이 없고, 넓은 화면 아래에 붙은 480px 시트는 눈에서 멀다. 768 미만(폰·작은 태블릿 세로)은 하단 시트. 폭 기준 하나라 태블릿 가로(1024)는 카드다.
- 배경 스크롤 잠금: `html overflow hidden` + 배경·시트 경계의 touchmove 차단(iOS 고무줄·당겨서 새로고침). body `position: fixed` 방식은 버렸다 — sticky 헤더가 잠금 순간 튀고(CLS), 닫을 때 스크롤 복원이 한 번 더 필요하다. 클래식 스크롤바면 `scrollbar-gutter: stable`로 옆 밀림 0.
- 키보드: visualViewport로 가린 높이(`--sheet-kb`)만큼 시트를 올리고 높이를 줄인다, 포커스된 입력은 320ms 뒤 보이게 스크롤. 실기기(iOS) 확인은 아직 — HANDOFF.
- 함께 고친 공통 원인: `.hit-44`(보이는 크기 그대로 누르는 영역만 44×44) — GameButton 34px·카드 하트 36px, 다른 게임 아이콘 40 → 44, 모음·카테고리 칩 34 → 44, 리더보드 이름칸 14px → 16px(iOS 포커스 확대), 결과 시트를 연 'Today’s result' 버튼을 시트가 열린 동안 지우지 않음(포커스 복귀·CLS).
- 버린 안: 라이브러리(vaul 등 — 의존성 추가 대비 필요한 건 200줄), 데스크톱도 하단 시트, 게임 안 덮개까지 시트로(판 위 결과는 판과 함께 보여야 하고 109개 게임 e2e·레이아웃을 흔든다), GameButton 실제 높이 44(109개 게임 배치가 바뀜 — 누르는 영역만 넓힘).
- 검사로 승격: QUALITY.md 5장 체크리스트 10항목, 자동 5개는 `e2e/bottom-sheet.spec.ts`(끌기 3종·스크롤 충돌·배경 탭·Esc·뒤로 가기·포커스 복귀·스크롤 잠금·44px·모션 줄이기·데스크톱 카드), 점검 도구 `scripts/ux-audit.mjs`.
- 독립 리뷰(7/10) 반영: 시트 안 공유 채널 버튼 36 → 44px·직접 복사칸 12 → 16px(e2e가 채널 줄을 펼친 뒤까지 잼), 닫기 연타로 history.back 두 번(게임 페이지까지 빠짐) 막음, Next game 뒤 새 페이지를 옛 스크롤로 끌어내리지 않음, touchmove는 누적 4px·세로 우세 뒤에만 막음(첫 흔들림으로 스크롤 전체가 막히던 것)·입력칸 안은 안 막음, 열리는 중 끌기·닫기 시 열기 애니메이션 취소, 복귀 타이머 정리, 한글 조합 중 Esc 무시, e2e에 history 칸 비었는지·모션 줄이기는 페이지 안 시간으로. 남긴 것: WebKit 프로젝트·iOS 실기기 확인(HANDOFF), inert는 열 때 한 번(나중에 붙는 광고 iframe), .hit-44 이웃 겹침(세로 간격 10px 미만 묶음).

## 2026-11-20 16시 R6 대신 '밖에서 보이는 정원'(SEO·공유 카드), 홈 title 키워드 먼저
- 맥락: 06시 회의가 16시에 R6를 줬으나 07시 교대가 이미 머지(#191). 감사에서 공유 카드 114장 네온·28쪽 og:image 없음·홈 title 브랜드만을 찾음.
- 결정: ① 홈 title = "Free Online Mini Games — 100+ Games, No Download | Quick MiniGames"(리서치 1은 브랜드 먼저, 리서치 2는 브랜드 검색이 없는 새 사이트는 키워드 먼저 + Google이 브랜드를 가장 자주 떼어 냄 → 키워드 먼저, 게임 페이지 템플릿과 같은 순서). ② WebSite JSON-LD는 홈만, SearchAction 없음(2024-11 폐지). ③ 홈 카드 정사각 크롭 잘림은 받아들인다(키아트 구도, 리뷰 should-fix 거부). ④ 전역 color-scheme dark는 R7f 머지 뒤로.
- 되돌리기: title 1줄, 카드는 `src/lib/og/gardenCard.tsx`. 고위험 아님(slug·URL·광고·저장 형식 무변경, og:image URL 경로 동일).

## 2026-11-20 브랜드 마크 최종 = 3차 V2 최종판 A '밝게' (오너 승인 "그래 가자 최종 판으로")
- 맥락: 브랜드 3차 보드(로컬 scratchpad brand3/board.html, 저장소 사본 `docs/design/brand-3/`)에서 V2 금빛 링 엠블럼 + 말랑이가 최고안, 링 외곽선 마감 3안(현재·얇게·밝게) 중 디자이너가 '밝게'(링 #ba7b1a → #e8a048, 로컬 보정·생성 0)를 채택.
- 선택: 사이트 전체 브랜드 마크를 이것으로. 탭 16 = 손 단순판(정면 말랑이, 링 stroke #e8a048), 탭 32·48·구글 96 = 원판 원형 크롭(바깥 투명), iOS 180·PWA 192/512 any = 노을 타일(불투명), PWA maskable = 엠블럼 지름 66%로 줄인 별도 판, 헤더·푸터 = 원형 크롭 96px webp(3.8KB) 한 장. 원본은 `docs/design/brand-3/final/`(무손실), 생성은 `scripts/brand-icons.py`(보드와 같은 축소 방식이라 보드 픽셀과 같다 — 180·512·32 차이 0 확인).
- URL 유지: /favicon.ico·/icon·/apple-icon·/icons/pwa-192·/icons/pwa-512는 그대로, 새 경로는 /icons/pwa-maskable-512 하나(_headers image/png).
- 남김: ~~공유 카드(OG)는 아직 옛 해+섬 마크~~ → 2026-11-21 #228에서 OG도 최종판, `GardenLogoMark` 삭제(아래). 디자이너 판정은 여전히 '정돈된 캐주얼', 더 올리려면 원판·배경 방향 결정(오너).
- 되돌리기: 이 PR revert(아이콘 라우트가 다시 Satori 렌더로).

## 2026-11-20 리디자인 v2 R9 게임 밖 허브 페이지 정원 틀 — /leaderboards 방식(garden-hub) + 공용 부품 하나(팀)
- 맥락: R7f로 게임 113개가 정원이 됐지만 /category·/collection(s)·/guides(·글)·/daily·/about·/privacy·/terms·/unblocked·/contact는 네온 틀(neon-text 제목·GameCard·text-fg-muted·text-accent)이었다. 토큰 전역화와 R8(네온 코드 삭제)의 선행 조건.
- **방식 = /leaderboards(#203) 그대로**: `main[data-world="garden-hub"]` + 크림 paper·ink 클래스로 직접 칠함(토큰 재매핑 없음 — 게임 페이지 게이트 `garden-frame.spec`과 안 섞임). globals.css 수정 0(이미 있는 garden-hub 규칙이 body 바탕·신스웨이브·줄무늬를 끈다). 404도 `data-world` 한 줄로 같은 스코프(정원 카드였으나 main 밖이 네온 배경이었다).
- **공용 부품 `src/components/garden-hub/GardenHub.tsx`**(페이지마다 복붙 금지): `GardenHubPage`(wide 1152 / prose 728), `GardenHubHead`(빵 부스러기 44px → 작은 머리글 → Fraunces H1 → 소개, 그림은 390에선 제목 옆·640+에선 소개 칸(40rem) 바로 옆, 소개 없는 글 머리는 작은 그림을 H1 가운데에 — 큰 원이 H1 아래 빈 띠를 만들던 것 리뷰 반영), `GardenGameGrid`(홈 씨앗 봉투 `SeedCard` 재사용, 카테고리 꽃색 4종), `GardenLinkCard`(컬렉션·가이드 목록), `GardenFaq`(크림 카드 한 장 + 점선), `GardenChipNav`(안내판 칩 44px — 홈 안내판·404도 같은 상수 `gardenChip`, 홈 출력은 같은 문자열), `gardenProse`(글 본문). `ProsePage`·`ContentBody`·`DailyCountdown`은 이 부품 위로 다시 씀.
- **머리 그림(D5·D6, 새 그림 0)**: 카테고리 = 선반 주인(말랑 wave·토리 cheer·해씨 guide·보미 cheer — 토리는 발사기를 겨누지 않는 포즈), /daily = 해씨 cheer(오늘의 정원), /guides = 해씨 think, /about = 해씨 guide, /contact = 우체부 보미 deliver, 컬렉션·/unblocked·privacy·terms·글 = 그림 없음(맞는 역할이 없거나 읽기 우선 — 처음엔 씨앗 봉투·꽃 SVG 아이콘 원을 뒀으나 리뷰 '단순 SVG는 싸 보임'(오너 11-20)으로 뺌). 사본 4장 `public/art/mascots/{mallang-wave,tori-cheer,haessi-cheer,bomi-cheer}-192.webp`(기존 512px 원본을 cwebp로 줄임, 6.5~11.3KB). 해씨 disc만 하늘색 #bfe6ff(홈 선반과 같은 이유).
- **글 페이지**: 17px · 행간 1.75 · ink-deep(paper 위 약 15:1) · 한 줄 약 70자, h2 Fraunces 24, 링크 = ink 굵게 + 산호 밑줄(페이지 안 `className="text-accent"` 제거 — 본문 컨테이너가 한 번에 칠함). 데이터 표는 크림 카드 안에서만 가로 스크롤 + tabIndex(axe serious `scrollable-region-focusable` 2 → 0).
- **/daily**: 기능 그대로, 카운트다운만 '밤 정원 판'(남보라 그라데이션 각진 판·크림 숫자 — 알약·판 그림자는 버튼처럼 보여 뺌, 하이드레이션 전 '--:--:--') + 하이드레이션 전에도 자리 예약(예전 null → 목록이 밀림, CLS 0.029/0.024 → 0, CPU 4배).
- **문구·SEO 불변**: H1·소개·FAQ·링크 대상 그대로. 더한 글자는 작은 머리글(사실만: '49 games'·'13 collections'·'18 favourites'·'Today’s garden · 31 daily games'·'About the garden'·'Site policy'·'Say hello')·칩 줄 제목('Other shelves' 등)·화면 읽기용 h2(sr-only, axe heading-order 해소)뿐 — 새 문구라 오너 확인 대상으로 PR에 적음(리뷰가 뜻이 모호하다고 본 'Seed packets'·'Plays anywhere'·빵 부스러기와 겹치는 'Puzzle shelf'는 숫자만 남김). 칩 글자 'puzzle games'(CSS capitalize) → 'Puzzle games'(대소문자만). 빌드 HTML 167쪽의 title·meta·canonical·JSON-LD diff 0(`scripts/seo-head-diff.mjs`).
- **안전망**: `gardenHub.test.ts`(src/app 허브 page.tsx 전수 = 목록, 각 페이지·부품 소스 네온 클래스·GameCard·accentVar 0), `e2e/garden-hub.spec.ts`(라우트 전부 + 404 × 390·1440: data-world·렌더된 네온 클래스 0·대비 실패 0·44px·가로 스크롤 0·광고 0·마스코트 ≤1, /daily CLS). 패턴은 `neonClasses.ts` 하나를 둘이 같이 씀. CI 스모크에 추가.
- 독립 리뷰(7.5/10) 반영: 증거를 최종 빌드로 다시 받음(sr-only h2 반영 뒤 axe·e2e·SEO diff), 글 머리 빈 띠, 새 머리글 문구 축소, SVG 아이콘 원 제거, 1440 머리 그림이 떠 보이던 것(소개 칸 옆으로), 카운트다운 버튼처럼 보이던 모양, 본문 링크 focus 링. 남긴 것: 390 첫 화면이 소개 글로 차는 것(daily·컬렉션 — 소개 접기는 문구 노출이 바뀌어 오너 확인 뒤). seo-head-diff는 집합 비교 → 정렬 목록 전체 비교로(개수 변화도 잡음).
- 버린 안: garden 스코프(토큰 재매핑) 재사용 — 게임 페이지 게이트와 섞임, R8에서 토큰 전역화로 한 번에. 카테고리 머리에 큰 장면 그림 — 그림 예산 밖. 가이드 글에 마스코트 — 긴 글은 읽기 우선. PR 2개 분할 — 공용 부품 하나를 두 PR이 나눠 쓰면 중간 상태가 생겨 한 PR로.

## 2026-11-21 공유 카드(OG)도 브랜드 최종판, OG 전용 진갈색 외곽선
- 맥락: #227 뒤 공유 카드만 옛 해+섬 마크였다. Satori는 webp를 못 읽는다.
- 선택: 헤더·파비콘과 같은 96px 원형 크롭 png 사본(`src/lib/og/assets/brand-mark.png`, brand-icons.py가 생성)을 48px 자리에. OG에서만 진갈색(#5b3a1e) 2.5px 외곽선 원으로 감싼다 — 카드의 타일·알약·띠가 모두 진갈색 외곽선이고, 48px에선 금빛 링이 코랄 노을과 명도가 비슷해 묻혔다(독립 리뷰 6.5/10 지적 반영). 레이아웃·문구·크기·URL 유지, `OG_VERSION`은 g1 그대로(URL 유지 지시 — 올릴지는 오너).
- 버린 안: 마크를 더 키우기(레이아웃 유지 지시), 원판에 외곽선을 구워 넣기(헤더·파비콘까지 바뀜 — 헤더 전용 링 강조 판은 별도 오너 결정 대기).
- 되돌리기: #228 revert.

## 2026-11-21 리디자인 v2 R8 옛 네온 코드 정리 — 죽은 갈래만 지우고, 관련 게임 카드는 정원 카드로(팀)
- 맥락: R7f(게임 113)·R9(허브 페이지 전부)로 사람용 페이지가 전부 정원이 됐다. 남은 네온 코드 중 '아무도 안 쓰는 것'을 지운다. 기준 = 참조 0을 도구로 증명(import 그래프 + 빌드 CSS 선택자의 실제 DOM 일치 + 빌드 HTML), 애매하면 남기고 목록으로.
- **지운 것**: ① GamePageLayout의 `gameWorld()===null` 네온 갈래(네온 H1·`data-world` 없음) — 오리지널 3종 밖은 전부 정원 틀로 그린다(배치 누락은 `gardenPending` 테스트가 잡는다). ② `GameCard`·`SpotlightCard`(RelatedGames만 쓰던 네온 카드) → RelatedGames 안 정원 카드. ③ globals.css의 스포트라이트 카드 규칙(`.spotlight-card::before`·hover, `.card-icon`·`.card-title`, `.neon-box-hover`, 모션 줄이기 안 같은 항목, 정원 스코프의 `.spotlight-card` 덮어쓰기 4개). ④ `FavoriteHeart`·`NewBadge`의 'neon' 변형 → 'corner'(정원 색 값).
- **관련 게임 정원 카드 = 정원 틀에서 보이던 모양 그대로**: 크림 면·2px ink·판 그림자, 글자색 = 게임 accent의 '크림 위 짙은 꽃색'(`GARDEN_ACCENT_INK`, globals의 `main[data-world='garden']` `--neon-*` 재매핑과 같은 값 — 테스트가 대조). 토큰(var(--neon-*)) 대신 값을 쓰는 이유: 오리지널 방(garden-room, 전역 네온 토큰)에서도 같은 카드가 되게. 정원 틀 110게임 + 허브 + 홈 픽셀 diff 0.
  - 오리지널 3종(plop-landing·acorn-hop·slime-slide) 하단만 **의도된 변화**(네온 카드 → 크림 정원 카드, 메인 결정 11-21 '정원 세계 안에 네온 카드가 남는 건 의도와 어긋남'). 전후 `docs/design/redesign-v2/r8/`, e2e `garden-frame.spec` '오리지널 3종 하단 관련 게임'(네온 0·대비·하트 44px·가로 스크롤 0).
  - 오리지널 방에선 'More games' 머리글·선을 방의 금빛(`--garden-gold`)으로 — 정원 틀의 짙은 청록 #1d6a86은 검은 바탕 위 약 3.2:1로 대비 미달. 섹션은 `relative z-[41]`로 body 줄무늬(scanlines, z 40) 위(헤더·푸터·Plop 판과 같은 이유 — 크림 카드 위 줄무늬가 보였다).
  - 멈춘 화면 밖 차이(전부 정원 틀 110쪽 포함): 누름 모션을 홈 씨앗 봉투와 같은 `garden-jelly`로 — hover 들림 -2px → -1px, hover 때 아이콘 scale 1.12·rotate -5° 삭제, `:active` 3px 눌림 + 그림자 없음 추가, 전환은 transform·box-shadow 140ms(예전 120ms). 모션 줄이기: 예전엔 들림 없음·아이콘 고정, 지금은 garden-jelly 규칙대로 전환·hover/active 이동 없음. CSS가 줄어든다.
  - **의도된 변화(버그 수정) — 키보드 포커스 링**: 예전 정원 스코프 `main[data-world='garden'] .neon-box:not([data-garden-board] *)`의 box-shadow가 Tailwind focus-visible 링(box-shadow)까지 덮어 관련 게임 카드에 포커스 링이 안 보였다. 정원 카드는 `ring-2 ring-offset-2`가 보인다. e2e `garden-frame.spec` '관련 게임 카드: 키보드 포커스 링'(main 빌드에선 실패 = 결함 재현, 브랜치 통과).
  - 함정: 그라데이션 시작색을 Tailwind 임의값(`from-[#hex]/50`·`from-[color-mix(...)]`)으로 쓰면 빌드가 oklab 값으로 미리 계산해 예전 `color-mix(var(--neon-cyan))`와 채널이 1씩 어긋났다(6~11px diff) → 인라인 `--tw-gradient-from: color-mix(...)`.
- **남긴 것(쓰는 곳이 있음)**: `gameWorld`의 null(배치 누락 감지용), 오리지널 방의 네온 섹션 머리(금빛 산세리프 + 글로우)·`--accent` 금빛, `.neon-text/-strong/-icon/-box`(게임판 안 GameOverlay·GatePanel·게임 6종과 바깥 위젯 Reactions·Comments·Leaderboard·GameStats·GameSwitcher·ObjectiveBanner가 씀 — 정원 스코프 덮어쓰기로 보임), `.font-pixel`, `.scanlines`·`.synthwave-bg`(홈·오리지널 방·/tools 뒤에서 켜짐), `--neon-*`·`bg-surface`·`text-fg-muted` 토큰(게임 컴포넌트 전반), 정원 스코프 `.neon-box:not(board)`(지금 렌더 일치 0이지만 게임 밖 위젯이 다시 쓰면 필요한 안전 규칙 — 목록에만).
- 버린 안: 관련 게임을 홈 `SeedCard`로(정원 110쪽 하단 모양이 바뀜 — 픽셀 0 목표와 충돌), 오리지널 방 전용으로 GameCard 유지(정원 세계 안 네온 카드), 토큰 전역화를 같은 PR에서(오리지널 방·/tools·홈 바탕·포털 시트가 전역 토큰에 기대 위험이 커서 HANDOFF 제안으로).
