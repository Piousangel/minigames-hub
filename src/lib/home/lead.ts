/**
 * 홈 '오늘의 퍼즐' 카드의 첫 권유 = 꽃담 정원 오늘의 정원(#643, D-1212-01). 정원 3칸(GARDEN_SLUGS)과는 별개라
 * 꽃 수·헤더 pill에는 들지 않는다. 홈 전용 모듈 — 모든 쪽 헤더 pill이 싣는 garden.ts와 나눠, 판 최소 턴 표가 홈에만 실린다.
 *
 * 카드가 정원 다음 칸으로 넘어가는 조건 = '오늘 꽃담을 끝냄', 아래 둘 중 하나(합집합):
 * 1. 오늘(UTC) 오늘의 정원 한 판이 끝남, 결과 무관 — R5 완료 기록 `garden:done:<UTC>:fence-garden`(daily/result.ts, 게임이 남김 #649).
 *    정원 3종과 같은 정의다(뿅·도토리 = Daily 한 판 끝, 말랑 = 그날 시도 소진). 세트 12판은 연습 판처럼 세지 않는다.
 * 2. 오늘 판을 풀었음 — 게임 기록 `best:fence-garden:daily` = { date, turns }를 게임 parseDailyRecord와 같은 기준으로 읽는다
 *    (날짜 = 오늘 UTC, 턴 = 그날 최소~최소+2 정수). 1번 기록이 생기기 전(#649 배포 전)에 푼 사람도 이 길로 센다.
 * 카드가 넘어간다고 '꽃담 완료'라고 쓰지는 않는다 — 꽃담 완료 표시는 게임 Today ✓(풀었을 때만) 하나다.
 */
import { readDone } from '@/lib/daily/result'
import { DAILY_MINS } from '@/lib/games/fencegarden/dailyPool'
import type { Edition } from './edition'
import { GARDEN_SLUGS, nextSlot, type Garden, type GardenSlug } from './garden'

export const LEAD_SLUG = 'fence-garden'
export type CardSlug = typeof LEAD_SLUG | GardenSlug
/** 카드가 권할 수 있는 게임 전부(권하는 순서). */
export const CARD_SLUGS: readonly CardSlug[] = [LEAD_SLUG, ...GARDEN_SLUGS]

/** 꽃담이 남기는 오늘의 정원 최고 기록 `{ date(UTC), turns }`(fencegarden/daily.ts dailyKey). 홈은 읽기만 한다. */
export const LEAD_SOLVED_KEY = 'best:fence-garden:daily'
/**
 * 꽃담 풀 슬롯 0번 날짜 = fencegarden/daily.ts DAILY_ANCHOR(lead.test가 같은 값·364칸 최소 턴을 대조).
 * daily.ts는 판 생성기를 끌고 와 홈 번들에 싣지 않으므로 이 값만 옮겨 둔다(풀 표 dailyPool.ts는 그대로 import).
 */
export const LEAD_ANCHOR = '2026-12-07'

const DAY_MS = 86_400_000
const ISO = /^\d{4}-\d{2}-\d{2}$/
function dayNumber(date: string): number | null {
  if (!ISO.test(date)) return null
  const t = Date.parse(`${date}T00:00:00Z`)
  return Number.isNaN(t) ? null : Math.round(t / DAY_MS)
}

/** 그 날짜 오늘의 정원 최소 턴(= 게임 dailyGarden(date).min). 잘못된 날짜는 null. */
export function leadMin(date: string): number | null {
  const d = dayNumber(date)
  if (d === null) return null
  const n = DAILY_MINS.length
  return DAILY_MINS[(((d - dayNumber(LEAD_ANCHOR)!) % n) + n) % n]
}

/** `best:fence-garden:daily` 값이 그 날짜에 푼 기록인가 — 게임 parseDailyRecord + bestOn과 같은 판정(던지지 않는다). */
export function leadSolvedOn(raw: string | null, date: string): boolean {
  if (!raw) return false
  try {
    const o = JSON.parse(raw) as { date?: unknown; turns?: unknown } | null
    if (!o || typeof o !== 'object' || typeof o.date !== 'string' || o.date !== date) return false
    const min = leadMin(o.date)
    const t = o.turns
    return min !== null && typeof t === 'number' && Number.isInteger(t) && t >= min && t <= min + 2
  } catch {
    return false
  }
}

/** 오늘(UTC) 꽃담을 끝냈나 = 오늘의 정원 한 판 끝남(결과 무관) 또는 오늘 판 풀이. 깨진 값·막힌 저장소는 '안 끝냄'. */
export function readLeadDone(storage: Pick<Storage, 'getItem'>, today: Edition): boolean {
  try {
    if (readDone(storage, today.dateUTC, LEAD_SLUG)) return true
    return leadSolvedOn(storage.getItem(LEAD_SOLVED_KEY), today.dateUTC)
  } catch {
    return false
  }
}

/** 카드가 가리키는 곳: 꽃담 오늘 판 → (끝냈으면) 정원 다음 칸 → (다 피었으면) null = /daily. */
export const cardPick = (g: Garden, leadDone: boolean): CardSlug | null => (leadDone ? nextSlot(g) : LEAD_SLUG)
