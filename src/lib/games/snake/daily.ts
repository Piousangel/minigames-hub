/**
 * Snake 오늘의 사과(Daily, #311) — 날짜(UTC 'YYYY-MM-DD')로 정해지는 사과 순서.
 *
 * 순수 모듈: `Date.now()`·`Math.random` 없음. 엔진(engine.ts)은 건드리지 않는다 — 엔진이 먹은 틱에 무작위로 놓은 사과를
 * applyDailyFood가 '그날 k번째 사과' 자리로 바꿔 끼운다. k번째 사과 자리는 (날짜, k)만으로 정해지고, 그 칸이 몸에 덮였을 때만
 * 같은 순서의 다음 후보로 넘어간다. 그래서 누가 어떤 길로 가든 같은 날 같은 순번의 사과는(빈 칸이면) 같은 자리에 나온다.
 *
 * 저장 키(새 키 2개, 기존 `best:snake`는 읽지도 쓰지도 않는다 — 점수 체계 불변):
 * - `best:snake:daily`  = { date, score } — 그날 가장 높은 점수. 날짜가 바뀌면 자연히 '오늘 기록 없음'.
 * - `best:snake:streak` = 공용 DailyStreak(dailyStreak.ts) — GameStats가 meta.daily로 읽는 관례 키.
 * 날짜 가장자리 규칙은 Unblock 오늘의 정원(#302·#304·#307)과 같다(점수는 높을수록 좋음만 다르다).
 */
import { type DailyStreak, bumpStreak, daysBetweenUTC } from '@/lib/dailyStreak'
import { GRID, newSnakeGame, type Point, type SnakeState } from './engine'

/** #1 날짜. */
export const DAILY_EPOCH = '2026-12-02'
const DAY_MS = 86_400_000
const ISO = /^\d{4}-\d{2}-\d{2}$/
const CELLS = GRID * GRID

/** 꽃 평가 문턱(사과 수): 8 · 16 · 25. */
export const DAILY_FLOWERS = [8, 16, 25] as const

function validDate(date: string): boolean {
  return ISO.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`))
}

/** 'Daily #n' 번호(EPOCH = #1). 이전·잘못된 날짜는 1. */
export function dailyNumber(date: string): number {
  if (!validDate(date)) return 1
  return Math.max(1, Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${DAILY_EPOCH}T00:00:00Z`)) / DAY_MS) + 1)
}

/** 32비트 문자열 해시(FNV-1a) + 섞기 — 날짜·순번·시도마다 칸 번호 하나. */
function hashCell(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x7feb352d)
  h ^= h >>> 15
  return (h >>> 0) % CELLS
}

/**
 * 그날 k번째(0부터) 사과 자리. 후보 순서(날짜·k로 고정)에서 몸에 안 덮인 첫 칸.
 * 64번 안에 못 찾으면(판이 거의 꽉 참) 후보 칸부터 한 칸씩 훑어 첫 빈 칸 — 그래도 결정적이다.
 */
export function dailyFood(date: string, k: number, snake: readonly Point[]): Point {
  const taken = new Set(snake.map((p) => p.y * GRID + p.x))
  let first = -1
  for (let a = 0; a < 64; a++) {
    const c = hashCell(`snake:${date}:${k}:${a}`)
    if (first < 0) first = c
    if (!taken.has(c)) return { x: c % GRID, y: Math.floor(c / GRID) }
  }
  for (let i = 0; i < CELLS; i++) {
    const c = (first + i) % CELLS
    if (!taken.has(c)) return { x: c % GRID, y: Math.floor(c / GRID) }
  }
  return { x: first % GRID, y: Math.floor(first / GRID) } // 빈 칸 0 — 엔진도 이 경우는 없다
}

/** 그날의 첫 상태: 시작 뱀은 Classic과 같고, 첫 사과만 그날 0번 자리. */
export function dailyStartGame(date: string): SnakeState {
  const g = newSnakeGame(() => 0)
  return { ...g, food: dailyFood(date, 0, g.snake) }
}

/** 한 틱(prev → next) 뒤: 먹었으면 엔진의 무작위 사과를 그날 다음 순번 사과로 바꾼다. 아니면 next 그대로. */
export function applyDailyFood(prev: SnakeState, next: SnakeState, date: string): SnakeState {
  if (next.over || next === prev || !(next.score > prev.score)) return next
  return { ...next, food: dailyFood(date, next.score, next.snake) }
}

/** 점수 → 꽃 0..3. */
export function flowersFor(score: number): number {
  return DAILY_FLOWERS.filter((t) => score >= t).length
}

/** 공유 글(판 자리 없음). 주소는 호출부가 기존 /snake를 붙인다. */
export function dailyShareText(date: string, score: number, streak: number): string {
  const f = flowersFor(score)
  const bloom = '🌸'.repeat(f) + '🌱'.repeat(3 - f)
  const streakPart = streak > 1 ? ` · ${streak}-day streak` : ''
  return `Snake Daily #${dailyNumber(date)}\n${bloom} ${score} ${score === 1 ? 'apple' : 'apples'}${streakPart}`
}

// -- 저장(오늘 최고 점수) -------------------------------------------------------

export interface DailyRecord {
  date: string
  score: number
}

/** 저장 문자열 → 기록. 없거나 망가졌으면(JSON 아님·필드 틀림·음수·소수) null — 던지지 않는다. */
export function parseDailyRecord(raw: string | null): DailyRecord | null {
  if (!raw) return null
  try {
    const o = JSON.parse(raw) as unknown
    if (!o || typeof o !== 'object' || Array.isArray(o)) return null
    const { date, score } = o as Partial<DailyRecord>
    if (typeof date !== 'string' || !validDate(date)) return null
    if (typeof score !== 'number' || !Number.isInteger(score) || score < 0) return null
    return { date, score }
  } catch {
    return null
  }
}

/** 그 날짜의 최고 점수(기록이 다른 날이면 null). */
export function bestOn(rec: DailyRecord | null, date: string): number | null {
  return rec && rec.date === date ? rec.score : null
}

/** a가 b보다 과거 날짜인가(망가진 값이면 false). */
function isBefore(a: string, b: string): boolean {
  return daysBetweenUTC(b, a) < 0
}

/**
 * 새 판을 반영한 기록 — 같은 날 더 높은 점수일 때만 바뀐다. 더 옛날 기록은 덮어쓴다. `today` = 기기 시계의 오늘.
 * - 더 나중 날짜 기록은 그대로(자정 전에 연 어제 판을 끝내는 사이 다른 탭이 오늘 판을 끝냄).
 * - 저장된 날짜가 오늘보다 미래(시계 오류 뒤 바로잡음)면 믿지 않고 이번 판으로 덮는다.
 * - 판 날짜 자체가 오늘보다 미래면 쓰지 않는다(기존 값 그대로).
 */
export function mergeDailyBest(rec: DailyRecord | null, date: string, score: number, today: string): DailyRecord | null {
  if (isBefore(today, date)) return rec
  if (rec && isBefore(today, rec.date)) return { date, score }
  if (rec && isBefore(date, rec.date)) return rec
  const prev = bestOn(rec, date)
  return prev != null && prev >= score ? (rec as DailyRecord) : { date, score }
}

/**
 * 그 날짜 판을 끝냈을 때의 연속 기록. 바뀌지 않으면 prev 그대로(호출부는 저장을 건너뛴다).
 * - 판 날짜가 오늘보다 미래 → 그대로. 저장 날짜가 오늘보다 미래 → 이 판 날짜로 새로 시작(최고 보존).
 * - 저장 날짜보다 과거 판 → 그대로(공용 bumpStreak는 gap<0을 끊김으로 본다).
 */
export function recordDailyStreak(prev: DailyStreak | undefined, date: string, today: string): DailyStreak | undefined {
  if (isBefore(today, date)) return prev
  if (prev && isBefore(today, prev.lastDate)) return bumpStreak(prev, date)
  if (prev && isBefore(date, prev.lastDate)) return prev
  return bumpStreak(prev, date)
}
