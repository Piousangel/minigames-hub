/**
 * 구글 로그인(#418, D-1203-09) 클라이언트 스위치. 빌드할 때 `NEXT_PUBLIC_AUTH_ENABLED=true`일 때만 켜진다 — 기본은 꺼짐.
 * 서버(Worker) 스위치는 wrangler var `AUTH_ENABLED`로 따로 있다. 켜는 것은 오너 승인 뒤 둘을 함께(true 커밋 금지).
 * Next가 빌드 때 값을 박아 넣으므로(정적 내보내기) 꺼진 빌드에는 켜진 경로의 코드가 남지 않는다.
 */
export const AUTH_ENABLED: boolean = process.env.NEXT_PUBLIC_AUTH_ENABLED === 'true'
