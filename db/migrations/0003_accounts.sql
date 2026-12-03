-- 구글 로그인 계정·세션·동기화(#418, D-1203-09). 추가 전용·멱등(IF NOT EXISTS) — 기존 표·행을 건드리지 않는다.
-- users: Google `sub`(계정 고유 id)와 내부 id·시각만. 이메일·이름·사진 열은 일부러 없다.
-- sessions: 세션 토큰의 SHA-256(base64url)만 저장(원문 토큰 없음). 30일 만료.
-- sync_docs: 사용자당 동기화 스냅샷 1행(화이트리스트 키, ≤64KB). version으로 동시 쓰기를 가른다(불일치 409).
-- 적용: 아직 deploy.yml에 넣지 않았다(이 PR은 파일만). 켜기 전에 오너 승인으로 deploy.yml 스텝을 추가하거나 오너 터미널에서
--   pnpm exec wrangler d1 execute minigames-leaderboard --remote --file db/migrations/0003_accounts.sql
-- 되돌리기: DROP TABLE IF EXISTS sync_docs; DROP TABLE IF EXISTS sessions; DROP TABLE IF EXISTS users; (다른 표와 관계 없음)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  sub TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_users_last_seen ON users (last_seen_at);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions (expires_at);
CREATE TABLE IF NOT EXISTS sync_docs (
  user_id TEXT PRIMARY KEY,
  version INTEGER NOT NULL,
  data TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
