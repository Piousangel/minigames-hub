/**
 * 구글 로그인(#418, D-1203-09) 클라이언트 스위치. 빌드할 때 `NEXT_PUBLIC_AUTH_ENABLED=true`일 때만 켜진다 — 기본은 꺼짐.
 * 서버(Worker) 스위치는 PR-2(#418)에서 wrangler var `AUTH_ENABLED`로 따로 추가한다(이 PR 시점엔 아직 없음).
 * 켜는 것은 오너 승인 뒤 둘을 함께(true 커밋 금지).
 * 꺼진 빌드에서 켜진 경로의 코드를 번들에서 빼는 것(빌드 때 값 고정·out/ 검사)은 PR-3(/account)에서 다룬다.
 */
export const AUTH_ENABLED: boolean = process.env.NEXT_PUBLIC_AUTH_ENABLED === 'true'
