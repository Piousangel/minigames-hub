/**
 * Unblock 오늘의 정원(Daily Garden, #299) — 날짜(UTC 'YYYY-MM-DD')로 정해지는 하루 한 판.
 *
 * 순수 모듈: `Date.now()`·`Math.random` 없음. 날짜 문자열은 컴포넌트가 todayUTC()로 읽어 넘긴다.
 * 판은 오프라인 생성기(시드 고정, 판 상태 그래프 BFS로 '풀린 상태에서 가장 먼 위치' 선택)로 만든
 * 364판 풀(DAILY_POOL)에서 고른다. 364 = 52주라 풀을 한 바퀴 돌아도 요일 ↔ 난이도 밴드가 어긋나지 않는다.
 * 모든 판의 최소 수(DAILY_PAR)는 daily.test.ts가 엔진 BFS로 다시 구해 고정한다.
 *
 * 저장 키(새 키 2개, 기존 `best:unblock`·`unblock:progress`는 읽지도 쓰지도 않는다):
 * - `best:unblock:daily`  = { date, moves } — 그날 가장 적은 수. 날짜가 바뀌면 자연히 '오늘 기록 없음'.
 * - `best:unblock:streak` = 공용 DailyStreak(dailyStreak.ts) — GameStats가 meta.daily로 읽는 관례 키.
 */
import { type DailyStreak, bumpStreak, daysBetweenUTC } from '@/lib/dailyStreak'
import { type Level, parseGrid } from './engine'
import { DAILY_PAR, DAILY_POOL } from './dailyPool'

export { DAILY_PAR, DAILY_POOL }

/** 풀의 0번 판 날짜(화요일). 이 날짜와의 UTC 일수 차로 풀 인덱스를 정한다. */
export const DAILY_EPOCH = '2026-12-01'
const DAY_MS = 86_400_000
const ISO = /^\d{4}-\d{2}-\d{2}$/

/** 요일(UTC, 0=일)별 최소 수 밴드 — 월 6–7 · 화 8–9 · 수 9–10 · 목 10–11 · 금 11–12 · 토 13–15 · 일 14–17. */
export const DAILY_BANDS: Readonly<Record<number, readonly [number, number]>> = {
  1: [6, 7],
  2: [8, 9],
  3: [9, 10],
  4: [10, 11],
  5: [11, 12],
  6: [13, 15],
  0: [14, 17],
}

export const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const

function dayNumber(date: string): number {
  if (!ISO.test(date)) return 0
  const t = Date.parse(`${date}T00:00:00Z`)
  return Number.isNaN(t) ? 0 : Math.round(t / DAY_MS)
}

/** EPOCH부터 지난 UTC 일수(이전 날짜는 음수). 잘못된 날짜 문자열은 EPOCH(0)로 본다. */
export function daysSinceEpoch(date: string): number {
  return ISO.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) ? dayNumber(date) - dayNumber(DAILY_EPOCH) : 0
}

/** 그날의 풀 인덱스(0..363). 음수 일수도 양의 나머지로. */
export function dailyIndex(date: string): number {
  const n = DAILY_POOL.length
  return ((daysSinceEpoch(date) % n) + n) % n
}

/** 화면에 쓰는 'Daily #n' 번호(EPOCH = #1). EPOCH 이전 날짜는 1로 묶는다. */
export function dailyNumber(date: string): number {
  return Math.max(1, daysSinceEpoch(date) + 1)
}

/** 그날의 요일(UTC, 0=일). */
export function dailyWeekday(date: string): number {
  return new Date((dayNumber(DAILY_EPOCH) + daysSinceEpoch(date)) * DAY_MS).getUTCDay()
}

/** 그날의 판(엔진 Level). id는 -1 — 손 레벨 번호(0..26)와 섞이지 않게. */
export function dailyLevel(date: string): Level {
  const i = dailyIndex(date)
  const g = DAILY_POOL[i]
  return parseGrid(-1, `Daily ${date}`, [0, 1, 2, 3, 4, 5].map((r) => g.slice(r * 6, r * 6 + 6)))
}

export function dailyPar(date: string): number {
  return DAILY_PAR[dailyIndex(date)]
}

// -- 저장(오늘 최소 수) -------------------------------------------------------

export const DAILY_KEY_SUFFIX = 'daily'
export const STREAK_KEY_SUFFIX = 'streak'

export interface DailyRecord {
  date: string
  moves: number
}

/** 저장 문자열 → 기록. 없거나 망가졌으면(JSON 아님·필드 틀림·0 이하·소수) null — 던지지 않는다. */
export function parseDailyRecord(raw: string | null): DailyRecord | null {
  if (!raw) return null
  try {
    const o = JSON.parse(raw) as unknown
    if (!o || typeof o !== 'object') return null
    const { date, moves } = o as Partial<DailyRecord>
    if (typeof date !== 'string' || !ISO.test(date)) return null
    if (typeof moves !== 'number' || !Number.isInteger(moves) || moves <= 0) return null
    return { date, moves }
  } catch {
    return null
  }
}

/** 그 날짜의 최소 수(기록이 다른 날이면 null). */
export function bestOn(rec: DailyRecord | null, date: string): number | null {
  return rec && rec.date === date ? rec.moves : null
}

/** a가 b보다 과거 날짜인가(둘 중 하나라도 망가졌으면 false — 그때는 평소처럼 덮어쓴다). */
function isBefore(a: string, b: string): boolean {
  return daysBetweenUTC(b, a) < 0
}

/**
 * 새 풀이를 반영한 기록 — 같은 날 더 적은 수일 때만 바뀐다. 더 옛날 기록은 덮어쓴다. `today` = 기기 시계의 오늘(todayUTC).
 * - 더 나중 날짜 기록은 그대로 둔다(#302: 자정 전에 연 어제 판을 푸는 사이 다른 탭이 오늘 판을 풀었을 때).
 * - 단, 그 날짜가 오늘보다도 미래면(#304: 시계를 앞으로 잘못 맞췄다 바로잡음) 믿을 수 없는 값이라 이번 풀이로 덮는다.
 *   그대로 두면 실제 날짜가 따라잡을 때까지 오늘 기록이 저장되지 않는다.
 * - #307: 판 날짜 자체가 오늘보다 미래면(시계가 앞선 채 판을 열고 푸는 사이 바로잡힘) 기존 값을 그대로 돌려준다(저장 안 함).
 */
export function mergeDailyBest(rec: DailyRecord | null, date: string, moves: number, today: string): DailyRecord | null {
  if (isBefore(today, date)) return rec // #307: 판 날짜가 오늘보다 미래(앞선 시계로 연 판) — 쓰지 않는다
  if (rec && isBefore(today, rec.date)) return { date, moves }
  if (rec && isBefore(date, rec.date)) return rec
  const prev = bestOn(rec, date)
  return prev != null && prev <= moves ? { date, moves: prev } : { date, moves }
}

/**
 * 그 날짜 판을 풀었을 때의 연속 기록. `today` = 기기 시계의 오늘(todayUTC).
 * - #302: 마지막 날짜보다 과거 날짜 풀이는 연속을 바꾸지 않는다 — 자정을 넘겨 어제 판을 풀었는데 다른 탭이 이미
 *   오늘 판을 푼 경우. 공용 bumpStreak는 gap<0을 '끊김'으로 보아 1로 리셋하고 lastDate를 뒤로 물리므로 여기서 먼저 거른다.
 *   바뀌지 않으면 같은 객체(prev)를 돌려준다 — 호출부는 저장을 건너뛴다.
 * - #304: 마지막 날짜가 오늘보다도 미래면(시계를 앞으로 잘못 맞췄다 바로잡음·시계 되돌림 — 둘은 구분할 수 없다)
 *   그 연속은 실제 날짜로 이어졌다고 증명할 수 없어 이 판 날짜로 새로 시작한다(연속 1, 프리즈 0, 최고 기록은 보존).
 *   가드를 그대로 타면 실제 날짜가 따라잡을 때까지 몇 달이고 연속이 멈추고, 다시 열면 0으로 보인다.
 * - #307: 판 날짜 자체가 오늘보다 미래면 prev를 그대로 돌려준다(미래 날짜를 새로 남기지도, 실제 연속을 깎지도 않는다).
 */
export function recordDailyStreak(prev: DailyStreak | undefined, date: string, today: string): DailyStreak | undefined {
  if (isBefore(today, date)) return prev // #307: 판 날짜가 오늘보다 미래 — 연속을 바꾸지 않는다
  if (prev && isBefore(today, prev.lastDate)) return bumpStreak(prev, date)
  if (prev && isBefore(date, prev.lastDate)) return prev
  return bumpStreak(prev, date)
}

// -- 화면 문구 ------------------------------------------------------------------

/** 요일 난이도 이름(밴드와 같은 순서): 월 Easy · 화수 Medium · 목금 Hard · 토일 Expert. */
export function dailyDifficulty(date: string): 'Easy' | 'Medium' | 'Hard' | 'Expert' {
  const wd = dailyWeekday(date)
  if (wd === 1) return 'Easy'
  if (wd === 2 || wd === 3) return 'Medium'
  if (wd === 4 || wd === 5) return 'Hard'
  return 'Expert'
}

/** 공유 글(스포일러 없음 — 판 모양·풀이는 안 담는다). 꽃 수 = 꽃 평가(0..3). */
export function dailyShareText(date: string, moves: number, par: number, flowers: number, streak: number): string {
  const bloom = '🌸'.repeat(Math.max(0, Math.min(3, flowers))) + '🌱'.repeat(3 - Math.max(0, Math.min(3, flowers)))
  const day = WEEKDAY_NAMES[dailyWeekday(date)].slice(0, 3)
  const streakPart = streak > 1 ? ` · ${streak}-day streak` : ''
  return `Unblock Daily Garden #${dailyNumber(date)} (${day} · ${dailyDifficulty(date)})\n${bloom} ${moves} moves · par ${par}${streakPart}`
}
