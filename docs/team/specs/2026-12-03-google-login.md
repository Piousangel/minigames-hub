# 구글 로그인 기획 (12-03 공동 기획 회의, 허브·샌드랩) — D-1203-09

- 오너 지시(12-03): "비로그인으로 이용해도 지금처럼 문제없지만, 구글 로그인 → 이용하면 계속해서 내 계정으로 이용할 수도 있고, 다양한 베네핏이나 좋은 점을 팀 내부에서 고민해서 구글 로그인까지만 넣어 볼까? … 많이 고민해 보자 일단."
- 이번 회의 범위: **기획·결정만(구현 0)**. 전제: 비로그인 경험은 지금과 똑같다.
- 참석: 프로덕트 기획 · 게임 디자인·리텐션 · 아트·UI/UX · 플레이어 경험·성장·개인정보 · 엔지니어링·보안. 1라운드(입장 + 근거 3 + 반대 반박) → 반론 1라운드 → 진행자 결정.
- 상태: **팀 권고안. 공개(켜기) 여부와 시점은 오너 결정 대기**(8장). 구현 카드는 `stage:prepro`만 만들고 `ready`는 오너 답 뒤.

## 0. 한 줄 결론
**로그인은 재방문 '동기'가 아니라 기록을 잃지 않게 하는 '보험'이다.** 지금 할 일은 ① 로그인 없이도 되는 이력 보존·백업 코드로 '쌓이는 것'을 키우고 수요를 재고 ② 로그인은 `AUTH_ENABLED` 플래그 뒤에서 준비까지 끝내며 ③ 처리방침·OAuth 동의 화면을 코드보다 먼저 정리하는 것. 켜는 시점은 ROADMAP 단계 3 조건(D7 ≥ 15%)을 지키는 것이 팀 기본안이고, 오너가 지시대로 먼저 켜기를 원하면 예외 줄을 승인받아 `/account` 한 곳에만 연다.

## 1. 현재 구조 (진행자·전문가가 직접 확인)
| 영역 | 사실 | 근거 |
|---|---|---|
| 저장 | 전부 localStorage, 서버 사본 없음. `best:*`·`stats:*`·`*:daily`·`site:streak`·`quest:<UTC날짜>`·`garden:done:<날짜>:<slug>`·`garden:streak:<slug>`·`played:all`·`favorites`·`recent:games`·`lb:name`·`vid` 등 | `src/lib/*`, `src/components/RecordPlay.tsx` |
| 연속 기록 | `site:streak` = `{lastDate, streak, freezes?, maxStreak?}` — 날짜 이력 없음. 단 같은 effect가 `quest:<날짜>`도 쓰고 지우는 코드가 없어 **방문 날짜 집합**이 된다 | `src/lib/dailyStreak.ts:11-16`, `RecordPlay.tsx:32-35`, `src/lib/today.ts` |
| 데일리 이력 | `garden:done:*`는 14일 지나면 지운다 → 월간 달력은 로그인 여부와 무관하게 지금 불가 | `src/lib/daily/result.ts:35, 119-130` |
| 서버 | Workers + D1: 리더보드(`/api/score`는 클라 숫자를 그대로 받음, IP 해시 쿨다운), `/api/slime/submit`(서버 재생 검증), 댓글(IP 레이트리밋), `/api/hit`(AE, vid 원문 blob4) | `worker/index.ts:406-610`, `db/schema.sql` |
| 헤더 | CSP·COOP·Set-Cookie 0건, `output: 'export'` | `public/_headers`, `next.config.ts` |
| 정책 문서 | "no accounts, no sign-in", "The site itself does not set cookies", "No name, email address or account is attached" | `src/app/privacy/page.tsx:21, 81, 49-51`, `terms/page.tsx:51`; 샌드랩 `privacy:18`, `terms:26` |
| 기존 결정 | ROADMAP 단계 3 '계정과 저장(소셜 로그인·기기 간 동기화)' = 재방문 D7 ≥ 15%. "숫자 조건은 켜는 시점만 막는다. 준비는 지금 한다" | `docs/team/ROADMAP.md:11, 30`, `NORTH-STAR.md` 3장 4번 |
| 지표 | 일별 distinct vid 12-02 = 126명(그 전 1~11명), 리더보드 제출 7일 13~18건(단계 2 기준 주 50 미달). vid는 기기·브라우저 단위 | `docs/daily/metrics/2026-12-03.md:28-32` |
| 샌드랩 | `sandlab.creatorId`(내 작품 귀속)·`sandlab.mine`·`sandlab.spill-daily.v1`(날짜 맵 전체 이력)·`spill.v1.lvl.*`. `creator_id`는 공개 API로 이미 노출 | `SAND/src/lib/sand/creator.ts:11`, `SAND/src/lib/spill/client/daily.ts:30`, `SAND/worker/index.ts:201, 403` |
| 인앱 | Google은 임베디드 웹뷰 OAuth를 막는다(`disallowed_useragent`). `inAppBrowser.ts` 감지 목록에 Threads 없음 | developers.googleblog.com 2021-06, `src/lib/inAppBrowser.ts:8-20` |

## 2. 이점 표
### 2-1. 유저 이점
| 이점 | 로그인 없이 가능? | 로그인이 주는 차이 | 우선 |
|---|---|---|---|
| 연속 기록(불꽃·최고 기록·프리즈) 보존 | 부분 — 백업 코드(수동, 잊으면 끝) | 자동·지속 | **상** |
| 폰↔PC 이어 하기 | 부분 — 코드 1회 이전(실시간 아님) | 두 기기 동시 사용 | **상** |
| 브라우저 데이터 삭제·인앱↔브라우저 이동 뒤 복구 | 부분 — 백업 코드 | 다시 로그인하면 끝. 인앱 저장소가 앱마다 따로 노는 문제(`inAppBrowser.ts:3`)의 유일한 근본 해결 | **상** |
| 샌드랩 내 작품 귀속(creatorId) | 아니오(id 잃으면 '내 작품'·작가 귀속 소실) — 대안은 id 내보내기 | 계정에 귀속. 단 가로채기 방지 설계 필요(6장) | 상(샌드랩, 2단계) |
| best·stats·Spill 별 | 부분 — 백업 코드 | 자동 | 중 |
| 데일리 월간 달력·기록 보관 | **예** — 로컬 compact 이력 키(지금 14일 정리) | 영속성만 | 중(로그인 전에 먼저) |
| 리더보드 닉네임 고정·사칭 방지 | 부분 — 기기 토큰(기기 바뀌면 끊김) | 사람 단위 귀속, verified 배지 | 중(2단계) |
| 리더보드 점수 위조 방지 | — 계정으로 못 막음 | 없음. 방어는 서버 재생 검증(`/api/slime/submit` 방식) | 별도 트랙 |
| 업적·배지 | **예** — 이미 로컬 계산(`achievements.ts`) | 보존만 | 하 |
| 친구·공유 비교 | **예** — 공유 링크·결과 텍스트·점수 담은 도전 링크 | 친구 그래프(범위 밖) | 하 |
| 알림(다음 판) | **예** — ICS(`dailyIcs.ts`), 웹 푸시도 로그인 불필요 | 없음 | 무관 |

### 2-2. 우리 이점
| 이점 | 로그인 없이 가능? | 주의 | 우선 |
|---|---|---|---|
| 리텐션 측정 보정(한 사람 여러 기기) | 부분 — vid는 기기 단위 | 로그인 유저 D7은 **선택 편향**으로 부풀어 판정에 쓰지 않는다. 계정 데이터로는 '여러 기기 비율'만 추정해 참고 보정 | 중 |
| 지표 오염 감소(봇·vid 위조) | 부분 | 로그인 집합만 깨끗해짐, 전체는 그대로 | 하 |
| 리더보드 신뢰(귀속·차단 단위) | 부분 | 위조 방지로 홍보 금지 — 과대 약속 | 중 |
| 결제(단계 4, 가입 ≥ 1,000)의 기반 | 아니오 | 단계 4 조건 그대로 | 하(장기) |
| 커뮤니티·마케팅 | — | 이메일 저장 0, 별도 동의 없이는 연락 0(User Data Policy: 새 용도엔 재동의) | 범위 밖 |

## 3. 1단계 MVP 경계 ("구글 로그인까지만")
**포함(허브만)**
- `/account` 페이지 1곳: 공식 "Sign in with Google" 버튼(GIS `renderButton`, `ux_mode: popup`, `use_fedcm_for_button: true`, outline·pill·`signin_with`). GIS 스크립트는 이 페이지에서만 로드. 광고 끔.
- 같은 페이지 "Back up & restore": 로그인 없는 백업 코드(트랙 A, 4장) — 로그인 동기화와 **같은 직렬화**(화이트리스트 스냅샷)를 쓴다.
- 서버 저장: Google `sub` + 내부 user_id + 생성·최근 시각, 진행 스냅샷 1개. **이메일·이름·사진 저장 0**(검증 순간에만 토큰 읽음).
- 동기화 화이트리스트: `site:streak`(재생 규칙), `quest:*`(날짜 배열로 압축), `*:daily`, `best:*`, `stats:*`, `garden:done:*` + compact 이력, `garden:streak:*`, `played:all`.
- 로그아웃(로컬 유지), 계정 삭제(서버 즉시 삭제), 내 데이터 JSON 내보내기.
- 처리방침·약관 개정 — **공개보다 먼저 배포**.

**제외**: One Tap·FedCM 자동 프롬프트·auto_select, 헤더·홈·게임·결과 덮개의 버튼, `favorites`(해제가 되살아남 — tombstone 필요), `recent:games`·`*:muted`·`spotlight:seen`·`vid`(기기 설정), `lb:name`·리더보드 계정 연결(2단계), 친구 그래프, 이메일, 샌드랩 전체(2단계), 두 사이트 공용 계정.

## 4. 단계별 로드맵
| 단계 | 내용 | 켜는 조건 | 위험 등급 |
|---|---|---|---|
| **R0 준비(지금~)** | 정책 문서 개정안 초안(배포는 R2 직전), 오너 체크리스트(9장), D1 스키마 설계 문서, 인앱 UA 실기기 확인(Threads) | 없음 | 문서 |
| **A. 로그인 없는 이력·백업** | ① 데일리 compact 이력 키(14일 정리 대체 — 월간 달력 기반) ② `/account` "Back up & restore" 코드 내보내기·가져오기(복원은 확인 단계, 병합 규칙 5장 적용) ③ 진입 텍스트 링크(6장) ④ `backup_code` 이벤트 계측 | 오너 승인(저장 키 신설 = high-risk) | high-risk(저장 형식) |
| **B. 로그인 준비(플래그 뒤)** | PR1 `db/migrations/0003_accounts.sql` · PR2 Worker 인증·`/api/auth/*`·`/api/me`(`AUTH_ENABLED` 꺼지면 404) · PR3 `/account` 버튼 지연 로드(비로그인 페이지 번들 변화 0을 CI로) · PR4 sync API + 병합 + 백업 키 · PR5 export/delete + 처리방침 라이브 | 오너 OAuth 클라이언트 ID 전달 뒤 | PR1·2·4·5 high-risk, PR3 제품 |
| **C. 허브 공개** | `AUTH_ENABLED` 켬, `/account` + 텍스트 링크만 | **기본안: D7 ≥ 15%(vid 기준)** 또는 백업 코드 수요 문턱(표본 충족 + 노출→클릭 ≥ 5%) + 오너 승인. 오너 예외 시 즉시(8장 2안) | high-risk(wrangler var) |
| **D. 2단계** | 리더보드 닉네임 계정 귀속·verified 배지, `lb:name` → `users.display_name`, 샌드랩(재심사 뒤, creatorId 귀속 설계 포함), favorites tombstone | C 지표 판정 뒤 | high-risk |

## 5. 병합 규칙 (로컬 ↔ 서버, 첫 로그인·백업 복원·이후 매번 — 5/5 합의)
원칙: **단조**(어느 쪽보다 나빠지지 않음) · **멱등**(반복해도 같음 → 합산 금지) · **병합 전 로컬 스냅샷 1회분**(`sync:backup`, 되돌리기) · **미래 날짜 거부**(서버는 UTC today+1 초과 날짜 거절) · 삭제는 동기화하지 않음.

| 키 | 규칙 |
|---|---|
| `quest:<date>` | 날짜별 slug 합집합. 동기화 시 날짜 배열로 압축(1년 ≈ 4KB) |
| `site:streak` | 두 기기 quest 날짜 합집합을 정렬해 `bumpStreak`로 재생 → streak·freezes 재계산. `maxStreak` = max(A, B, 재계산). quest 도입 이전 구간(이력 없음) 폴백: lastDate 같으면 streak max·freezes max(≤2), 다르면 늦은 쪽 + maxStreak만 max. **결과 streak ≥ 두 쪽 중 작은 currentStreak** |
| `garden:streak:<slug>` | 같은 방식(garden 완료 날짜 재생, 14일 밖은 폴백) |
| `garden:done:<date>:<slug>` | 키 합집합, 같은 날은 primary 높은 쪽 |
| `*:daily` | 기존 `mergeDailyRecord`(`dailyStreak.ts:109-120`): 날짜 늦은 쪽, 같은 날은 게임별 sameDay |
| `best:<slug>` | 게임별 방향(높을수록/낮을수록) max/min, JSON 블롭은 필드별 |
| `stats:<slug>` | 필드별 max(합산 금지 — 재병합 시 이중 계산) |
| `played:all` | 합집합 |
| 제외 | `favorites`·`recent:games`·`*:muted`·`spotlight:seen`·`vid`·`lb:name`(2단계 서버 값) |
| 샌드랩(2단계) | `spill.v1.lvl.*` stars 비트 OR·best 더 좋은 쪽·clears max · `sandlab.spill-daily.v1` 날짜 합집합(같은 날 stars 높은 쪽, 같으면 moves 적은 쪽) · `sandlab.mine`·`voted` 합집합 · `creatorId`는 동기화하지 않고 서버에서 귀속(6장) |

- 버린 안: '`lastDate`가 늦은 쪽 채택'(엔지니어링 1차, 반론에서 철회). 예: PC 11-01~11-30 streak 30, 12-01 폰 첫 방문 streak 1 → 늦은 쪽이면 1, 합집합 재생이면 31.
- 다른 계정 데이터가 로컬에 있을 때 로그인: "합치기 / 이 기기만 유지" 묻기.
- 안내 문구: "Records merged — we kept your best score for each game." / 충돌 시 "We kept the longer streak (12 days)."

## 6. 데이터·보안 설계 개요 (엔지니어링, 이견 없음)
- **흐름**: `/account` 버튼 클릭 → GIS 동적 로드 → ID 토큰 → `POST /api/auth/google` → Worker가 Web Crypto `RSASSA-PKCS1-v1_5/SHA-256`로 서명 검증(JWKS `googleapis.com/oauth2/v3/certs`, Cache-Control TTL 캐시, `kid` 미스 시 1회 재조회), `aud`=client ID, `iss` ∈ {`accounts.google.com`, `https://accounts.google.com`}, `exp`(오차 60초) → users upsert → 세션. 식별자는 `sub`(이메일은 바뀔 수 있어 키 금지 — Google 권고). 라이브러리 불필요.
- **세션**: `__Host-sid; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=2592000`(30일 슬라이딩), 32바이트 난수, D1에는 SHA-256만. localStorage 토큰 금지(허브엔 즉시 공개 UGC 댓글이 있어 XSS 시 탈취).
- **CSRF**: 상태 변경 API(`/api/auth/*`·`/api/sync`·`/api/account/*`)는 `Origin` 정확 일치 + `Content-Type: application/json` + 세션 쿠키. `g_csrf_token`은 redirect 모드에서만 — popup+fetch라 Origin 검사가 대신.
- **CSP**: 지금 없음. 도입 시 `script-src https://accounts.google.com/gsi/client`, `frame-src`·`connect-src https://accounts.google.com/gsi/`, `style-src https://accounts.google.com/gsi/style`.
- **엔드포인트**: `POST /api/auth/google` · `POST /api/auth/logout` · `GET /api/me` · `GET/PUT /api/sync`(`{baseVersion, data}`, 버전 불일치 409 + 서버본 → 클라 병합 후 재전송) · `GET /api/account/export` · `POST /api/account/delete`(`{confirm:"DELETE"}`).
- **D1 `0003_accounts.sql`(추가 전용·`IF NOT EXISTS`, 되돌리기 DROP 3개를 PR 본문에)**: `users(id PK, sub UNIQUE, display_name, created_at, last_seen_at)` · `sessions(token_hash PK, user_id, created_at, expires_at)` · `sync_docs(user_id PK, version, data, bytes, updated_at)`. JSON blob 64KB 앱 상한(D1 행 2MB 한도), 서버가 화이트리스트 키만 받음.
- **레이트리밋**: 기존 `passCooldown` 재사용 — auth IP당 10초(**실패한 시도만** 센다 — 성공한 로그인은 쿨다운 제외, #429), nonce 발급 IP당 1초, PUT sync user당 10초(낡은 base는 쿨다운 전에 409), export 1분.
- **삭제·내보내기**: delete = sessions·sync_docs·users batch 즉시 삭제. 리더보드 행은 원래 익명 닉네임 행이라 남김(처리방침 명시). 로컬은 그대로("Records on this device are not touched"). Google 연결 해제 안내(선택 `google.accounts.id.revoke`).
- **두 사이트**: 도메인이 달라 쿠키 공유 불가 → Google Cloud 프로젝트·OAuth 클라이언트·D1 **사이트별 분리**(동의 화면 브랜딩도 프로젝트 단위). 같은 Google 계정의 `sub`는 같으므로 나중에 연결 가능. 공용 D1은 장애 범위·고위험 경로가 두 배.
- **샌드랩 creatorId 위험(반론에서 발견)**: `creator_id`가 `/api/scenes`·`/api/creators/top`으로 공개돼 있어 '클라가 보낸 creatorId를 계정에 연결'하면 남의 작품을 가로챌 수 있다. 대안: `user_creators(creator_id PK, user_id)` 선점 + 그 기기 localStorage의 id만 허용 + 공개 표시·권한에는 쓰지 않음 + 로그인 뒤 새 작품은 서버가 계정에 바로 묶음. 설계 확정 전까지 보류.
- **지표 이벤트**: AE에는 계정 id를 넣지 않고 `logged_in` 0/1만(처리방침 49-51줄 유지). 새 이벤트 `account_view`·`backup_code`·`login_start`·`login_done`·`sync_merge`.

## 7. 진입점 (아트·UI/UX, 5/5)
| 허용 | 형태 | 조건 |
|---|---|---|
| `/account`(ProsePage 틀) | 유일한 공식 Google 버튼 + Back up & restore + 상태·로그아웃·삭제·내보내기 | 항상 |
| 푸터 'About the site'(`chromeLinks.ts:47-55`) `Account` | 텍스트 링크 44px | 항상 |
| `GameStats` 하단 한 줄 | "Keep your scores and streak on any device →" | plays > 0 |
| `DailyDock` 스트릭 줄 옆 | 텍스트 링크 | `site:streak` ≥ 3 |
| `DailyResultSheet` 맨 아래 | 보조 텍스트 링크(노란 버튼은 Share 하나 그대로) | streak ≥ 3, 닫기 1회 → 30일 숨김(localStorage, 쿠키 아님) |
| 샌드랩 메뉴 시트(`ShellHeader.tsx:187-193`) `Account` 줄 | 44px `sl-sheet-link` | 2단계 |

**금지**: 판·캔버스·`GameOverlay`(판 위 `absolute inset-0`)·`OverlayScoreSubmit`·`SpillResult` · 헤더 1행(56px 크롬 예산, 360px) · 홈 히어로·첫 방문·인터스티셜 · 새 모달·설정 시트 신설(허브엔 설정 시트가 없다) · "로그인해야 제출". 검사: GameOverlay·SpillResult 안에 `/account`·`g_id_signin`이 있으면 실패하는 테스트.
**인앱 브라우저**: 버튼 대신 "Google sign-in doesn't work inside this app. Open this page in Safari or Chrome to sign in." + 링크 복사. Threads UA는 실기기 확인 뒤 `inAppBrowser.ts`에 추가.
**브랜딩**: 공식 `renderButton`만(G 로고 변형·직접 그린 버튼 금지, Light 테마). 우리 링크엔 G 로고 없이 "Account"·"Keep your records".
**문구 초안**: `/account` 설명 "Playing without an account works exactly as before. Signing in just backs up your scores, streaks and gardens so you can pick them up on another device." · 버튼 아래 "We store only an anonymous Google account ID — not your name or email." · 로그아웃 토스트 "Signed out. Your records stay on this device." · 삭제(확인 2회) "This deletes the backup on our server. Records on this device are not touched. This can't be undone."

## 8. 오너 결정 필요 (D-1203-09 후속)
1. **켜는 시점** — 기본안 1(팀 4/5 + 엔지니어링 '오너 예외 있으면 수용')
   1. ROADMAP 그대로: 트랙 A(로그인 없는 이력·백업) 먼저, 로그인은 플래그 뒤 준비 완료, 공개는 D7 ≥ 15% 또는 백업 코드 수요 문턱 + 오너 승인
   2. 오너 지시를 예외로: NORTH-STAR 3장 4번·ROADMAP 단계 3에 '12-03 오너 예외(허브 `/account` 로그인만)' 줄 추가 → 정책 문서 배포 + OAuth 등록 끝나면 D7과 무관하게 `/account`만 공개, 넛지 링크 확장은 지표 문턱 뒤
   3. 보류: 트랙 A만 하고 로그인 준비(D1·Worker)도 D7 뒤로
2. 트랙 A(저장 키 신설 = high-risk) 착수 승인.
3. 보유기간: 세션 30일, 미접속 계정 자동 파기(예: 1년 — 할지 말지).
4. 사이트별 Google Cloud 프로젝트 분리(권고) 확인.

## 9. 오너 체크리스트 (Google Cloud·계정은 오너만 — 에이전트는 조작하지 않는다)
- [ ] Google Cloud 프로젝트 생성(허브용. 샌드랩은 2단계에 별도)
- [ ] Search Console에서 `quickminigames.site` 도메인 소유 확인 → OAuth 승인된 도메인으로 등록
- [ ] OAuth 동의 화면: User type **External**, 앱 이름 "Quick MiniGames", 지원 이메일, (선택) 로고, 홈 `https://quickminigames.site`, 처리방침 `https://quickminigames.site/privacy`, 약관 `/terms`, 스코프 `openid`(+ 필요 시 `email`·`profile` — 비민감, 보안 심사 불필요). 홈은 로그인 전용 페이지면 안 됨 · 처리방침은 같은 도메인
- [ ] 이름·로고 노출을 원하면 브랜드 확인 신청(검증 전에는 동의 화면에 도메인만 표시)
- [ ] 게시 상태 **In production**(Testing은 테스트 사용자 100명 제한)
- [ ] OAuth 클라이언트 "Web application": 승인된 JavaScript 원본 `https://quickminigames.site`(경로 없음). 개발용 `http://localhost`·`http://localhost:3000`은 별도 dev 클라이언트. workers.dev 프리뷰 원본은 넣지 않음. 리디렉션 URI는 popup 모드라 비움
- [ ] Client ID(공개값)를 팀에 전달 → wrangler `vars.GOOGLE_CLIENT_ID`(PR). client secret 불필요
- [ ] `RATE_SALT` 시크릿 설정 확인(`worker/index.ts:69-79` 경고 경로)
- [ ] 처리방침·약관 개정안 승인(시행일 고지) — 개인정보 보호책임자·문의처·삭제 요청 응대 경로 포함
- [ ] 한국 개인정보보호법 원문 확인(제30조 처리방침 기재사항, 제28조의8 국외 이전 고지, 만 14세 미만 법정대리인 동의) — 회의에서 law.go.kr·PIPC 작성지침 원문을 불러오지 못해 **미확인**
- [ ] `AUTH_ENABLED` 켜기 최종 승인(4장 C)

## 10. 처리방침·약관 개정 항목 (R0 초안 → 공개 전 배포)
- `privacy:21` "no accounts, no sign-in" → "Signing in is optional; everything works without it."(샌드랩 `privacy:18` 동일)
- `privacy:81` "does not set cookies" → 로그인한 경우에만 필수 세션 쿠키 1개(이름·목적·기간). 사용자가 요청한 서비스에 꼭 필요한 저장이라 EU ePrivacy 5(3) 엄격 필요 예외로 판단(동의 배너 불필요, 고지는 필요). 분석·광고에 재사용하면 예외가 깨진다. GIS 자체 쿠키(`g_state` 등)는 `/account`에서만 로드되는 Google 스크립트 몫으로 고지.
- `privacy:49-51` "No name, email address or account is attached" — AE에 계정 id를 넣지 않으므로 유지.
- 새 절: 수집 항목(Google `sub`, 진행 기록 스냅샷 = 게임 기록·방문 날짜 — `sub`와 결합되면 개인정보), 목적(기기 간 동기화·복구), 보유기간·파기(계정 삭제 시 즉시), 처리위탁(Cloudflare 호스팅·D1, Google 인증), 국외 이전(국가·항목·시점·방법), 삭제·내보내기 방법, 문의처, Google 계정 데이터를 광고 타기팅에 쓰지 않음.
- 약관 `terms:51`(샌드랩 `terms:26`) "no account system" → 계정 해지·데이터 삭제 조항, 닉네임·계정 연결 규칙(2단계).
- AdSense: `/account`는 콘텐츠 없는 페이지라 광고 끔(non-content page 금지, support.google.com/adsense/answer/48182). 콘텐츠를 로그인 뒤로 숨기지 않는다(비밀번호 보호 콘텐츠는 게재 중단 가능 — answer/1346295). 샌드랩은 재심사 끝난 뒤.

## 11. 성공 지표 (성장안, 5/5)
- **판정 D7은 vid 기준 그대로**(단계 3 조건). 로그인 유저 D7을 성과·판정에 쓰지 않는다(선택 편향).
- 수요 퍼널: `/account` 링크 노출 vid → 클릭 → (A) 백업 코드 생성 / (C) 로그인 완료. **판정은 분모(노출 vid) 누적 ≥ 300일 때만**, 미만은 '표본 부족'. 채택률은 하한값(vid 중복)으로 표기.
- 중단·수정 조건(표본 충족 뒤): 노출→클릭 < 3% = 수요 없음(진입점 확장 중지), 클릭→완료 < 30% = 마찰 문제(인앱·문구 점검).
- 효과 지표: 두 번째 기기 로그인·복원 후 7일 재방문율, 복구 성공 수, 여러 기기 비율(참고 보정).
- 가드레일: 비로그인 첫 판 이탈률·홈→플레이 전환 ±1%p 안, 병합 데이터 손실 신고 0, 넛지 닫기 비율, 인앱에서 `/account`가 막힌 비율, AdSense 정책 경고 0. 위반 1건이면 플래그 OFF.

## 12. 위험·대안
| 위험 | 대응 |
|---|---|
| 1. **병합 버그로 기록 손실**(로그인이 막으려던 바로 그 손실, 30일 불꽃 → 1) | 단조·멱등 규칙(5장), 병합 전 스냅샷·되돌리기, 2기기 속성 테스트, 서버 미래 날짜 거부, 서버가 로컬을 일방적으로 덮지 않음 |
| 2. **정책 문서와 실제 동작 불일치**("no accounts"·"no cookies"가 남은 채 배포) — OAuth 정책·AdSense·개인정보 고지 동시 위반 | 정책 개정 배포 → OAuth 등록 → 공개 순서 고정. PR5와 공개를 같은 릴리스로 |
| 3. **'가입 없이 1분' 미션 훼손·진입점 번짐** + 인앱 유입 실패 | One Tap 금지, 버튼 `/account` 한 곳, 금지 위치 테스트, 인앱 안내, 가드레일 자동 OFF |
| 4. 리더보드 신뢰 과대 약속 | 계정 = 귀속·배지까지. 위조 방어는 게임별 재생 검증 트랙 |
| 5. 샌드랩 재심사 영향·creatorId 가로채기 | 샌드랩은 재심사 뒤 2단계, 선점 테이블 설계 확정 전 보류 |
| 6. 운영 부담(삭제 요청·키 로테이션·세션) | 셀프 삭제·내보내기 API, `kid` 미스 재조회, 만료 세션 점진 정리 |

- 대안(버린 안): One Tap으로 가입 극대화(첫 1분 훼손·쿨다운 2시간→4주 누적, 아트·기획 반대) · 전 키 동기화(저장 형식 통째 고위험) · localStorage 토큰(XSS) · 공용 계정·공용 D1(장애 범위) · 로그인 유저 D7로 단계 판정(편향) · 이메일 저장(복구는 `sub`로 충분, 마케팅은 별도 동의 필요) · 허브 설정 시트 신설(크롬 예산·BottomSheet 하나 원칙).

## 13. 근거 문서(직접 읽음)
- Google Identity Services: overview · features(One Tap 쿨다운, ITP 브라우저) · offerings(버튼은 사용자 제스처) · display-button · automatic-sign-in-sign-out(FedCM 10분 1회, ITP 자동 로그인 미지원, `disableAutoSelect`) · verify-google-id-token · fedcm-migration · branding-guidelines · get-google-api-clientid(CSP) — developers.google.com/identity/…
- Google 블로그 2021-06 임베디드 웹뷰 OAuth 차단
- Google API Services User Data Policy · OAuth 브랜드 확인 support.google.com/cloud/answer/10311615 · 13463073
- AdSense 프로그램 정책 answer/48182 · 1346295 · Google EU 사용자 동의 정책
- Cloudflare D1 limits
- 미확인: 한국 개인정보보호법·PIPC 작성지침 원문, One Tap/FedCM 모바일 표시 위치, Threads 인앱 UA
