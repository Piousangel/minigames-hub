/**
 * 꽃담 정원 진행 이벤트(#403, D-1202-24) — 순수 규칙 + 얇은 저장소 접착. 보내기는 기존 `sendHit(slug, event)`(payload = slug·event·vid, #444 internal 표시도 그 함수가 붙인다).
 *   fg_daily_start   오늘의 정원 판의 첫 수(그 판 날짜로 1회)
 *   fg_daily_done    오늘의 정원 판 목표 달성(그 판 날짜로 1회 — Practice again·새로고침으로 다시 깨도 0)
 *   fg_return_d1 / fg_return_d2_7 / fg_return_d8p  fg_daily_start와 함께, 전에 다른 날 데일리를 시작한 기기면 간격 버킷(말랑 sl_return_*과 같은 경계)
 *   fg_set_clear_<n> 세트 n번 판을 이 기기에서 처음 깸(판 번호만)
 * 판 모양·칸 번호·울타리·턴 수는 이벤트에 넣지 않는다. 승패(win/lose)는 기존 recordResult가 그대로 보낸다(D-1203-14 'win 추가 0').
 * 날짜는 판의 날짜(UTC, dailyDate) — 자정을 넘겨 끝내도 받은 날 판으로 센다(기록 규칙과 같다).
 * 중복 방지 키 `${storageKey}:visit` = {lastDay, fired:{day, events[]}} 하나(재방문 계산용, 카드 수락 기준 '1개 이하').
 */
import { dailyKey, parseDailyRecord } from './daily'

export const visitKey = (storageKey: string) => `${storageKey}:visit`

export type FgDailyTrigger = 'start' | 'done'
export type FgReturnBucket = 'fg_return_d1' | 'fg_return_d2_7' | 'fg_return_d8p'

export interface FgVisit {
  /** 마지막으로 데일리 판을 시작한 날(판 날짜). 처음이면 null */
  lastDay: string | null
  /** 그 판 날짜에 이미 보낸 이벤트 */
  fired: { day: string; events: string[] }
}

const ISO = /^\d{4}-\d{2}-\d{2}$/
/** from→to 날짜 차(일), UTC 자정 기준(말랑 visits.dayGap과 같은 식). */
const dayGap = (from: string, to: string): number => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86_400_000)
const EMPTY: FgVisit = { lastDay: null, fired: { day: '', events: [] } }

export function parseFgVisit(raw: string | null): FgVisit {
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<FgVisit> | null
    if (!v || typeof v !== 'object' || Array.isArray(v)) return EMPTY
    const lastDay = typeof v.lastDay === 'string' && ISO.test(v.lastDay) ? v.lastDay : null
    const f = v.fired
    const fired =
      f && typeof f.day === 'string' && Array.isArray(f.events) ? { day: f.day, events: f.events.filter((e): e is string => typeof e === 'string') } : EMPTY.fired
    return { lastDay, fired }
  } catch {
    return EMPTY
  }
}

export function fgReturnBucket(gap: number): FgReturnBucket {
  if (gap <= 1) return 'fg_return_d1'
  if (gap <= 7) return 'fg_return_d2_7'
  return 'fg_return_d8p'
}

export const setClearEvent = (no: number) => `fg_set_clear_${no}`

/**
 * 판 날짜 day의 이번 계기에 보낼 이벤트와 갱신된 기록. 같은 날짜 같은 이벤트는 다시 고르지 않는다.
 * 이미 더 늦은 날짜 판을 시작한 뒤의 옛 판(열어 둔 탭)은 0 — 한 날짜만 기억하므로 보수적으로 막는다.
 */
export function dailyEvents(rec: FgVisit, day: string, trigger: FgDailyTrigger, fallbackLastDay: string | null = null): { events: string[]; next: FgVisit } {
  if (rec.fired.day > day) return { events: [], next: rec }
  const already = rec.fired.day === day ? rec.fired.events : []
  const head = trigger === 'start' ? 'fg_daily_start' : 'fg_daily_done'
  if (already.includes(head)) return { events: [], next: rec }
  const events = [head]
  let lastDay = rec.lastDay
  if (trigger === 'start') {
    const prev = rec.lastDay ?? fallbackLastDay
    const gap = prev && prev < day ? dayGap(prev, day) : 0
    if (gap >= 1) events.push(fgReturnBucket(gap))
    lastDay = day
  }
  // done은 lastDay를 건드리지 않는다(말랑 visits와 같은 이유)
  return { events, next: { lastDay, fired: { day, events: [...already, ...events] } } }
}

export interface FgStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** 저장소를 읽어 보낼 이벤트를 고르고 기록한다. 저장을 못 하면 중복 방지가 안 되므로 []. :visit이 없으면 기존 :daily 기록 날짜를 지난 플레이로 본다. */
export function trackDaily(storage: FgStorage, storageKey: string, day: string, trigger: FgDailyTrigger): string[] {
  try {
    const rec = parseFgVisit(storage.getItem(visitKey(storageKey)))
    let fallback: string | null = null
    if (trigger === 'start' && rec.lastDay === null) {
      const d = parseDailyRecord(storage.getItem(dailyKey(storageKey)))?.date ?? null
      fallback = d !== null && d < day ? d : null
    }
    const { events, next } = dailyEvents(rec, day, trigger, fallback)
    if (events.length) storage.setItem(visitKey(storageKey), JSON.stringify(next))
    return events
  } catch {
    return []
  }
}
