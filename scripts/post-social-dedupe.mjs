// 게시 큐 14일 중복 검사(scripts/post-social.mjs가 쓴다). 네트워크·파일 접근 없는 순수 함수만 둔다.

export const DEDUPE_DAYS = 14

/**
 * 중복 비교 키 = origin + pathname. ?ref= 등 쿼리와 해시는 뺀다(#345).
 * 큐 URL에 채널-게임 태그를 직접 쓰므로(D-1202-06 ③) 태그만 바꾼 같은 경로 재게시를 막으려면 경로로 비교해야 한다.
 * 원장(posted.json) url은 바꾸지 않는다 — 지표(metrics-breakdown postTimes)가 원장 url의 ref를 읽는다.
 */
export function dedupeKey(url) {
  try {
    const u = new URL(String(url))
    return u.origin + u.pathname
  } catch {
    return String(url)
  }
}

/**
 * 같은 채널·같은 키의 'posted' 기록이 DEDUPE_DAYS 안에 있으면 true.
 * @param {Array<{status?: string, channel?: string, url?: string, at?: string}>} ledger posted.json 항목
 * @param {{channel: string, url?: string}} post 큐 항목(자동 ref 태그를 붙이기 전 url)
 * @param {number} now 기준 시각(ms)
 */
export function isRecentDuplicate(ledger, post, now) {
  if (!post?.url) return false
  const key = dedupeKey(post.url)
  return (ledger ?? []).some(
    (e) =>
      e?.status === 'posted' &&
      e.channel === post.channel &&
      !!e.url &&
      dedupeKey(e.url) === key &&
      now - Date.parse(e.at) < DEDUPE_DAYS * 86400e3,
  )
}
