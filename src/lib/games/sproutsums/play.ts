/**
 * Sprout Sums 한 판의 진행 상태(화면 밖 순수 로직) + 오늘 기록 저장 형식 + 공유 글 + /tools 날짜 지정.
 *
 * 저장 키(새 키 — high-risk, 기존 키는 읽지도 쓰지도 않는다):
 * - `sprout-sums:daily:v1`     = DailyRecord — 오늘 판의 진행(찾은 덩굴·실수·시도 순서·끝남). 새로고침으로 실수를 지우는 꼼수를 막으려고
 *                                판정마다 쓴다. 날짜가 바뀌면 자연히 '오늘 기록 없음'.
 * - `best:sprout-sums:streak`  = 공용 DailyStreak(@/lib/dailyStreak) — 오늘 판을 끝내면(피든 쉬든) +1. GameStats가 meta.daily로 읽는 관례 키.
 * - `sprout-sums:tutorial:v1`  = '1' — 첫 방문 튜토리얼을 닫았음.
 * 그 밖에 결과 시트가 공용 `garden:done:<날짜>:sprout-sums`·`garden:streak:sprout-sums`(daily/result.ts)를 쓴다(기존 규칙).
 */
import { MAX_WILTS, judge, type SproutBoard, type Verdict } from './engine'
import { mergeDailyRecord } from '@/lib/dailyStreak'

export const DAILY_KEY = 'sprout-sums:daily:v1'
export const STREAK_KEY = 'best:sprout-sums:streak'
export const TUTORIAL_KEY = 'sprout-sums:tutorial:v1'

export type Try = 'f' | 'w' // 🌸 찾음 / 🍂 시듦

export interface Progress {
  found: number[] // 찾은 덩굴 번호(찾은 순서)
  tries: Try[] // 실수가 되는 시도와 정답만(맞닿지 않음·다시 긋기는 넣지 않음)
  done: boolean
  won: boolean
}

export const freshProgress = (): Progress => ({ found: [], tries: [], done: false, won: false })

export const wiltsOf = (p: Progress) => p.tries.filter((t) => t === 'w').length

/** 덩굴 하나를 그었을 때. 끝난 판은 바꾸지 않는다(verdict만 돌려줌). */
export function playVine(board: SproutBoard, k: number, p: Progress, cells: readonly number[]): { progress: Progress; verdict: Verdict } {
  const verdict = judge(board, cells, new Set(p.found))
  if (p.done) return { progress: p, verdict }
  if (verdict.kind === 'found') {
    const found = [...p.found, verdict.vine]
    const won = found.length >= k
    return { progress: { found, tries: [...p.tries, 'f'], done: won, won }, verdict }
  }
  if (verdict.kind === 'miss' || verdict.kind === 'no-divide') {
    const tries: Try[] = [...p.tries, 'w']
    const lost = tries.filter((t) => t === 'w').length >= MAX_WILTS
    return { progress: { ...p, tries, done: lost, won: false }, verdict }
  }
  return { progress: p, verdict }
}

// -- 오늘 기록 ----------------------------------------------------------------------

export interface DailyRecord extends Progress {
  date: string
  startMs: number // 첫 판정 시각(epoch ms)
  endMs: number | null // 끝난 시각
}

const ISO = /^\d{4}-\d{2}-\d{2}$/

/** 저장 문자열 → 기록. 망가졌으면 null(던지지 않는다). 덩굴 번호 0..39, 실수 ≤ 3, 정답 수 = found 길이. */
export function parseRecord(raw: string | null): DailyRecord | null {
  if (!raw) return null
  try {
    const o = JSON.parse(raw) as Partial<DailyRecord>
    if (!o || typeof o !== 'object' || typeof o.date !== 'string' || !ISO.test(o.date)) return null
    const found = o.found
    const tries = o.tries
    if (!Array.isArray(found) || !found.every((v) => Number.isInteger(v) && v >= 0 && v < 40)) return null
    if (new Set(found).size !== found.length) return null
    if (!Array.isArray(tries) || !tries.every((t) => t === 'f' || t === 'w')) return null
    if (tries.filter((t) => t === 'f').length !== found.length || tries.filter((t) => t === 'w').length > MAX_WILTS) return null
    if (typeof o.done !== 'boolean' || typeof o.won !== 'boolean') return null
    if (typeof o.startMs !== 'number' || !Number.isFinite(o.startMs)) return null
    const endMs = typeof o.endMs === 'number' && Number.isFinite(o.endMs) ? o.endMs : null
    return { date: o.date, found, tries, done: o.done, won: o.won, startMs: o.startMs, endMs }
  } catch {
    return null
  }
}

/** 같은 날 두 기록 중 남길 것: 끝난 쪽 > 시도가 더 많은 쪽(다른 탭이 더 진행했으면 그것을 지킨다). */
export function pickSameDay(stored: DailyRecord, next: DailyRecord): DailyRecord {
  // 리뷰 ① 지적 1: 먼저 끝난 기록이 확정 — 다른 탭의 나중 기록(예: 진 판 뒤 이긴 판)이 덮지 못한다.
  if (stored.done) return stored
  if (next.done) return next
  // 같은 길이면 저장된 쪽(오래된 탭이 실수 수를 줄이지 못하게)
  return next.tries.length > stored.tries.length ? next : stored
}

/** 저장된 오늘 기록이 이 화면보다 앞서 있나(끝남, 또는 시도가 더 많음, 또는 같은 수인데 내용이 다름) — 다른 탭이 진행함. */
export function storedIsAhead(stored: DailyRecord | null, p: Progress): boolean {
  if (!stored) return false
  if (stored.done && !p.done) return true
  if (stored.tries.length !== p.tries.length) return stored.tries.length > p.tries.length
  return stored.tries.join() !== p.tries.join() || stored.found.join() !== p.found.join()
}

/** 기록 병합 — 날짜 가장자리는 공용 mergeDailyRecord(#302·#304·#307). */
export function mergeRecord(rec: DailyRecord | null, next: DailyRecord, today: string): DailyRecord | null {
  return mergeDailyRecord(rec, next, today, pickSameDay)
}

/** 화면에 이어서 보여 줄 오늘 진행(그날 기록이면). */
export function progressOn(rec: DailyRecord | null, date: string): DailyRecord | null {
  return rec && rec.date === date ? rec : null
}

// -- 풀 밖 판(데일리 답 유출 금지, D-1202-19 4·7) — 둘 다 'sprout-sums:trial' 시드로 뽑은 K=3 판, 풀에 없고 관문 통과(play.test) ----
// 시범 판: /tools ?trial로 해 보는 판(시안·마케팅 장면도 이 판).
export const TRIAL_BOARD = '8|x6/6+3/6x8-4+7+6x5x2|14'
export const TRIAL_K = 3
/** 연습(시범) 판 6개 — 'Play another' 때마다 다음 판(같은 판 반복 금지, 새 reviewer 4조 지적). TRIAL_BOARD(시안·마케팅 판)는 3번째.
 * 'sprout-sums:trial-k<K>' 시드로 뽑음, 탐욕 ≤ 24·점프 정답 ≤ 1, 풀에 없음·관문 통과(play.test). */
// 첫 연습 판은 쉬운 판(D-1203-02 3): × ÷ 꼬리표 2개 이하 · 정답끼리 함께 쓰는 화분 1개 이하(play.test).
export const TRIAL_BOARDS: readonly { board: string; k: number; level?: 'Easy' | 'Medium' | 'Hard' }[] = [
  { board: '5|x6+8-1-4-8+5-6-3/1+9|18', k: 3, level: 'Easy' }, // 쉬운 판(× ÷ 2개·공유 화분 1개) — 찾을 수는 3이지만 난도 표시는 Easy(리뷰 ② 지적 6)
  { board: '9|-2+3/3x9-1x4+7-9+1+2|12', k: 2 },
  { board: TRIAL_BOARD, k: 3 },
  { board: '2|-1+9+3x6+5+4-7+8+4-6|14', k: 4 },
  { board: '9|+9-3/3+7x5x7x3-2-8+2|23', k: 2 },
  { board: '7|x3-2+9x9/9+5x1/6/8/1|21', k: 3 },
]
// 튜토리얼 예시 판: 시범 판과 다른 판이라 예시를 따라 해도 실제로 할 판의 답·오답이 새지 않는다(새 reviewer 혹평 [치명]).
// 정답 예시 0-4-7: 9 ×4 ÷3 −2 = 10. 오답 예시 2-6-9(겹치는 칸 없음): 9 +3 −2 … ≠ 10.
export const TUTORIAL_BOARD = '9|x4-2+3-1/3+2-4-2/4+1|10'
export const TUTORIAL_RIGHT: readonly number[] = [0, 4, 7]
export const TUTORIAL_WRONG: readonly number[] = [2, 6, 9]

// -- /tools 전용 날짜 지정(D-1202-19 3) ---------------------------------------------------------
const isRealDate = (d: string) => {
  if (!ISO.test(d)) return false
  const t = Date.parse(`${d}T00:00:00Z`)
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d
}

export type DayChoice = { date: string; override: boolean; trial: boolean }

/**
 * 오늘 판 날짜 고르기. `allow`(= /tools 비공개 경로)일 때만 `?day=YYYY-MM-DD`(다른 날 판)와 `?trial`(풀 밖 시범 판)을 받는다.
 * 공개 경로(allow=false)에서는 쿼리를 무시한다. 날짜 지정·시범 판은 저장·연속·분석을 하지 않는다(써 보기가 실제 기록에 섞이지 않게).
 */
/** pastOnly(공개 뒤 /tools — 리뷰 ① 지적 5): `?day`는 오늘 이전 날짜만 받는다(미래 판 미리 보기 차단). */
export function resolveDay(search: string, today: string, allow: boolean, pastOnly = false): DayChoice {
  if (!allow) return { date: today, override: false, trial: false }
  const q = new URLSearchParams(search)
  if (q.has('trial')) return { date: today, override: true, trial: true }
  const d = q.get('day')
  if (d && isRealDate(d) && d !== today && (!pastOnly || d < today)) return { date: d, override: true, trial: false }
  return { date: today, override: false, trial: false }
}

// -- 공유 글(스포일러 없음: 판 모양·칸 위치 없음, 브리프 6장 그로스 반대 1) ------------------

export function formatTime(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** 결과 공유 한 줄(링크는 결과 시트가 붙인다). 번호는 dailyNumber(EPOCH = #1). */
export function shareText(o: { number: number; k: number; tries: readonly Try[]; won: boolean; found: number; ms: number | null; streak: number }): string {
  const line = o.tries.map((t) => (t === 'f' ? '🌸' : '🍂')).join('')
  const wilts = o.tries.filter((t) => t === 'w').length
  const head = o.won ? `${line} · ${wilts} ${wilts === 1 ? 'wilt' : 'wilts'}${o.ms !== null ? ` · ${formatTime(o.ms)}` : ''}` : `${line} · ${o.found}/${o.k} vines`
  const streak = o.streak > 1 ? ` · ${o.streak}-day streak` : ''
  return `Sprout Sums #${o.number}${o.won ? ' 🌼' : ''}\n${head}${streak}`
}
