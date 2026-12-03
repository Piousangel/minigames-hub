# 구글 로그인 켜기·되돌리기 절차 (#418, D-1203-09)

PR-1 #426(처리방침), PR-2 #429(서버), PR-3(클라이언트)이 머지된 뒤에 쓰는 절차입니다. 한 단계씩 순서대로 진행합니다. **Google Cloud 설정, 운영 D1 실행, 플래그를 켜는 커밋은 오너가 하거나 오너가 승인해야 합니다.** 에이전트는 이 단계들을 실행하지 않습니다.

## 1. 켜기 전에 준비할 것
1. **처리방침 칸 채우기**: `src/lib/auth/policy.ts`의 4칸을 채우는 PR을 냅니다.
   - `privacyOfficer`
   - `privacyContactEmail`
   - `inactiveDeleteConfirmed`(미접속 파기 개월 수 확정)
   - `legalReviewed`(한국 개인정보보호법 제30조·제28조의8·제22조의2와 시행령 제31조 원문 대조, 국문본 필요 여부, 만 14세 확인 방식)
   - 이 칸이 비어 있으면 켠 빌드는 실패하고, 서버는 `AUTH_ENABLED=true`여도 404를 돌려줍니다.
2. **Google Cloud**(오너): 프로젝트, 동의 화면(External, In production, 처리방침·약관 URL), Web 클라이언트(JavaScript 원본 `https://quickminigames.site`, 리디렉션 URI 없음)를 만듭니다. 만든 **Client ID**(공개값)를 팀에 전달합니다.
3. **D1 0003 운영 적용**(오너 터미널). 형식은 deploy.yml의 0002 스텝과 같은 `--command`입니다.
   ```bash
   pnpm exec wrangler d1 execute minigames-leaderboard --remote --command "$(sed 's/--.*$//' db/migrations/0003_accounts.sql | tr '\n' ' ')"
   pnpm exec wrangler d1 execute minigames-leaderboard --remote --command "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('users','sessions','sync_docs','auth_nonces')"
   ```
   두 번째 명령의 결과가 4행이어야 합니다. 표가 없는 채로 켜면 로그인 경로가 503 JSON을 돌려줍니다(500이 아님). 로그에는 `auth: tables missing`이 남습니다. 마이그레이션 스텝을 deploy.yml에 넣으려면 **플래그를 켜는 PR과 별도 PR**로 먼저 머지합니다.
4. **`RATE_SALT` 시크릿 확인**(오너): 설정돼 있는지만 봅니다. 값은 출력하지 않습니다.

## 2. 켜기(커밋으로 — 대시보드에서 바꾼 vars는 다음 배포가 덮어씁니다)
3번 확인이 끝난 **다음** 배포에서, 한 PR로 아래 값을 함께 바꿉니다.
- `wrangler.jsonc` vars: `"AUTH_ENABLED": "true"`, `"GOOGLE_CLIENT_ID": "<Client ID>"`
- 빌드 env(deploy.yml의 build·deploy 스텝 또는 `.env.production`): `NEXT_PUBLIC_AUTH_ENABLED=true`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID=<Client ID>`

머지 직후 확인할 것:
- `curl -s https://quickminigames.site/api/me` → `{"signedIn":false}`
- `/account`에서 로그인 → 동기화 → 다른 브라우저에서 로그인했을 때 기록이 합쳐지는지
- `gh run list --workflow deploy.yml --limit 1`이 성공인지

## 3. 끄기·되돌리기
### 3-1. 데이터 없음(켠 적 없거나 users 0행)
1. 플래그 두 개를 `false`로 되돌리는 커밋을 배포합니다.
2. 오너 터미널에서 `DROP TABLE IF EXISTS auth_nonces; DROP TABLE IF EXISTS sync_docs; DROP TABLE IF EXISTS sessions; DROP TABLE IF EXISTS users;`

### 3-2. 데이터 있음
1. **플래그 끄기 배포**(커밋). 새 로그인·동기화가 멈춥니다. 서버는 로그인 경로 전부에 404를 돌려줍니다.
2. **Time Travel 복구 지점 기록**(오너): `pnpm exec wrangler d1 time-travel info minigames-leaderboard`의 bookmark를 카드에 남깁니다.
3. **공지**: 사이트·Slack에 "로그인 백업 중단, 기기 기록은 그대로, 내 데이터가 필요하면 /contact로"를 알립니다.
4. **보존 기간**: 끈 채로 최대 30일 동안 표를 남겨 둡니다. 이 기간에 들어오는 삭제·내보내기 요청은 /contact로 받아 오너 터미널에서 처리합니다.
   - 삭제: `DELETE FROM sync_docs WHERE user_id=?; DELETE FROM sessions WHERE user_id=?; DELETE FROM users WHERE id=?`
   - 내보내기: `SELECT` 결과를 JSON으로 전달합니다.
   - 처리방침의 "삭제 시 즉시 파기"와 "내보내기" 약속을 이 방식으로 지킵니다.
5. 보존 기간이 끝나면 3-1의 DROP을 실행합니다. D1 내부 복구 로그는 처리방침에 적은 대로 최대 30일 뒤 사라집니다.

## 4. 정리 작업
- 만료 세션·만료 nonce·미접속 계정(`ACCOUNT_POLICY.inactiveDeleteMonths`, 한 달 = 31일) 정리는 **로그인 요청의 약 2%가 응답 뒤에 실행**합니다. 한 번에 사용자 100명·세션 500개를 지웁니다.
- 하루 1회 cron 정리용 핸들러(worker `scheduled` → `scheduledPrune`, #431)는 코드에 있지만 **트리거(`wrangler.jsonc` `triggers.crons`)는 아직 등록하지 않았습니다.** 계정 cron 한도를 넘으면 배포 전체가 실패할 수 있어, 오너가 대시보드에서 계정의 cron 트리거 수를 확인한 뒤 별도 PR로 붙입니다. 핸들러는 `AUTH_ENABLED`가 꺼져 있으면 D1을 건드리지 않습니다.
- `/account`에는 켜진 빌드에서만 CSP 헤더가 붙습니다(`scripts/auth-headers.mjs`가 `out/_headers`에 추가). 켠 뒤 `curl -sI https://quickminigames.site/account | grep -i content-security`로 확인합니다.
- 주의: `public/_headers`에 `/*` 전역 CSP를 새로 넣으면 `/account`에는 두 정책이 함께 적용되어(둘 다 통과해야 함) Google 로그인 스크립트가 막힙니다. 전역 CSP에도 `accounts.google.com/gsi` 출처를 넣거나 `/account`를 빼야 합니다(#436 리뷰 ②).
- 수동 실행이 필요하면 오너 터미널에서 `pruneStatements`의 SQL 4개를 같은 순서로 실행합니다.
