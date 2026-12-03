/**
 * 동기화 스냅샷 형식과 화이트리스트(#418, 기획 3장·5장). 서버(PUT /api/sync 검증)와 클라이언트(보낼 키 고르기)가 같이 쓴다.
 * 스냅샷 = { v: 1, items: { <localStorage 키>: <저장된 문자열 그대로> } }. 서버는 병합하지 않는다 — 버전만 본다(불일치 409).
 *
 * 화이트리스트: site:streak · quest:<날짜> · <slug>:daily · best:* · stats:* · garden:* · played:all · kakuro:times · jigsaw:solved · bestTile:<slug>(#431-L1).
 * 제외(기기 설정·되살아나면 안 되는 것): favorites · recent:games · *:muted · spotlight:seen · vid · lb:name 등 — 패턴에 안 걸린다.
 * 미래 날짜 거부: 키나 값(date·lastDate)에 UTC 오늘+1일보다 늦은 날짜가 있으면 스냅샷 전체를 받지 않는다.
 */

export const SYNC_VERSION = 1
/** 스냅샷 JSON 바이트 상한(D1 행 한도 2MB보다 훨씬 작게). */
export const SYNC_MAX_BYTES = 64 * 1024
export const SYNC_MAX_ITEMS = 2000
const MAX_KEY_CHARS = 96
const MAX_VALUE_CHARS = 16 * 1024

const SLUG = '[a-z0-9][a-z0-9-]{0,47}'
const DATE = '\\d{4}-\\d{2}-\\d{2}'

export const SYNC_KEY_PATTERNS: readonly RegExp[] = [
  /^site:streak$/,
  new RegExp(`^quest:${DATE}$`),
  new RegExp(`^${SLUG}:daily$`),
  new RegExp(`^best:${SLUG}(:[a-z0-9-]{1,32}){0,2}$`),
  new RegExp(`^stats:${SLUG}$`),
  new RegExp(`^garden:[a-z0-9-]{1,32}(:[a-z0-9-]{1,48}){0,3}$`),
  /^played:all$/,
  // 접두사 밖 기록 키(#431-L1, 형식 확인 뒤 등록 — 규칙은 mergeRules.ts)
  /^kakuro:times$/,
  /^jigsaw:solved$/,
  new RegExp(`^bestTile:${SLUG}$`),
]

export function isSyncKey(key: string): boolean {
  return key.length <= MAX_KEY_CHARS && SYNC_KEY_PATTERNS.some((re) => re.test(key))
}

export interface SyncSnapshot {
  v: typeof SYNC_VERSION
  items: Record<string, string>
}

export type SnapshotError = 'bad-shape' | 'bad-key' | 'too-large' | 'future-date'

const DATE_RE = /\b(\d{4}-\d{2}-\d{2})\b/g

/** 'YYYY-MM-DD'(UTC) + n일. */
export function addDaysUTC(iso: string, n: number): string {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** 키 이름 또는 값의 date·lastDate 필드에 limit보다 늦은 날짜가 있나. */
export function hasFutureDate(key: string, value: string, limit: string): boolean {
  for (const m of key.matchAll(DATE_RE)) if (m[1] > limit) return true
  if (value.length && (value[0] === '{' || value[0] === '[')) {
    try {
      const o = JSON.parse(value) as unknown
      if (o && typeof o === 'object' && !Array.isArray(o)) {
        for (const f of ['date', 'lastDate'] as const) {
          const v = (o as Record<string, unknown>)[f]
          if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && v > limit) return true
        }
      }
    } catch {
      // JSON이 아니면 날짜 필드도 없다
    }
  }
  return false
}

/**
 * 서버 검증. bytes = 요청 본문 data의 직렬화 길이. todayUTC = 서버 시계의 UTC 오늘.
 * 통과하면 정규화된 스냅샷(키 정렬)을 돌려준다.
 */
export function validateSnapshot(
  data: unknown,
  todayUTC: string,
): { ok: true; snapshot: SyncSnapshot; bytes: number } | { ok: false; error: SnapshotError } {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'bad-shape' }
  const d = data as Record<string, unknown>
  if (d.v !== SYNC_VERSION || !d.items || typeof d.items !== 'object' || Array.isArray(d.items)) return { ok: false, error: 'bad-shape' }
  const entries = Object.entries(d.items as Record<string, unknown>)
  if (entries.length > SYNC_MAX_ITEMS) return { ok: false, error: 'too-large' }
  const limit = addDaysUTC(todayUTC, 1)
  const items: Record<string, string> = {}
  for (const [k, v] of entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (!isSyncKey(k)) return { ok: false, error: 'bad-key' }
    if (typeof v !== 'string' || v.length > MAX_VALUE_CHARS) return { ok: false, error: 'bad-shape' }
    if (hasFutureDate(k, v, limit)) return { ok: false, error: 'future-date' }
    items[k] = v
  }
  const snapshot: SyncSnapshot = { v: SYNC_VERSION, items }
  const bytes = new TextEncoder().encode(JSON.stringify(snapshot)).length
  if (bytes > SYNC_MAX_BYTES) return { ok: false, error: 'too-large' }
  return { ok: true, snapshot, bytes }
}
