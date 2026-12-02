/**
 * 꽃담 정원 오늘의 정원(Daily garden, #322) — 날짜(UTC 'YYYY-MM-DD')로 정해지는 하루 한 판. 순수 모듈(시계·Math.random 없음).
 * 날짜 문자열은 화면이 todayUTC()로 읽어 넘긴다.
 *
 * 판 = 생성기 시드 풀(DAILY_SEEDS, dailyPool.ts). 풀은 scripts/fence-daily-pool.mts로 골랐다:
 * 세트 12판 시드와 겹치지 않고 G2 관문(최소 턴 3~4·최소 해 울타리 집합 ≤3·잡초 우선 봇 <20%) + 한 수 앞 봇 <25%(세트와 같은 기준).
 * 364판 = 52주라 풀을 한 바퀴 돌아도 요일이 어긋나지 않는다. 최소 턴(DAILY_MINS)은 미리 계산해 싣는다(렌더 중 솔버 금지) —
 * daily.test.ts가 표본 판을 솔버로 다시 풀어 지킨다.
 *
 * 저장(새 키 2개, 기존 `best:fence-garden:set`은 읽지도 쓰지도 않는다):
 * - `best:fence-garden:daily`  = { date, turns } — 그날 가장 적은 턴. 날짜가 바뀌면 자연히 '오늘 기록 없음'.
 * - `best:fence-garden:streak` = 공용 DailyStreak(@/lib/dailyStreak) — 개인 기록 패널이 meta.daily로 읽는 관례 키.
 */
import { mergeDailyRecord, msUntilNextUTCDay } from '@/lib/dailyStreak'
import type { HopPuzzle } from './engine'
import { generateHop } from './generator'
import { DAILY_MINS, DAILY_SEEDS } from './dailyPool'

export { DAILY_MINS, DAILY_SEEDS }

/** 풀의 0번 판 날짜 = Daily garden #1 = 출시일(D-1202-04 — 첫 화면이 #1로 열리게). 머지 뒤에는 바꾸지 않는다(지난 판·번호가 밀린다). */
export const DAILY_EPOCH = '2026-12-03'
const DAY_MS = 86_400_000
const ISO = /^\d{4}-\d{2}-\d{2}$/

function dayNumber(date: string): number | null {
  if (!ISO.test(date)) return null
  const t = Date.parse(`${date}T00:00:00Z`)
  return Number.isNaN(t) ? null : Math.round(t / DAY_MS)
}

/** EPOCH부터 지난 UTC 일수(이전 날짜는 음수). 잘못된 날짜 문자열은 0(EPOCH)으로 본다. */
export function daysSinceEpoch(date: string): number {
  const d = dayNumber(date)
  return d === null ? 0 : d - dayNumber(DAILY_EPOCH)!
}

/** 그날의 풀 인덱스(0..363). 음수 일수도 양의 나머지로. */
export function dailyIndex(date: string): number {
  const n = DAILY_SEEDS.length
  return ((daysSinceEpoch(date) % n) + n) % n
}

/** 화면·공유에 쓰는 'Daily garden #n'(EPOCH = #1). EPOCH 이전 날짜는 1로 묶는다. */
export function dailyNumber(date: string): number {
  return Math.max(1, daysSinceEpoch(date) + 1)
}

export type DailyDef = { date: string; no: number; seed: number; min: number }

export function dailyGarden(date: string): DailyDef {
  const i = dailyIndex(date)
  return { date, no: dailyNumber(date), seed: DAILY_SEEDS[i], min: DAILY_MINS[i] }
}

/** 그날의 판 = gradeHop(generateHop(seed)).puzzle과 같은 판(턴 한도 = 최소 + 2). */
export function dailyPuzzle(date: string): HopPuzzle {
  const d = dailyGarden(date)
  return { ...generateHop(d.seed), turns: d.min + 2, min: d.min }
}

// -- 저장(그날 가장 적은 턴) ----------------------------------------------------

export const DAILY_KEY_SUFFIX = 'daily'
export const STREAK_KEY_SUFFIX = 'streak'
export const dailyKey = (storageKey: string) => `${storageKey}:${DAILY_KEY_SUFFIX}`
export const streakKey = (storageKey: string) => `${storageKey}:${STREAK_KEY_SUFFIX}`

export interface DailyRecord {
  date: string
  turns: number
}

/** 저장 문자열 → 기록. 없거나 망가졌으면(JSON 아님·날짜 틀림·턴이 그날 min~min+2 밖) null — 던지지 않는다. */
export function parseDailyRecord(raw: string | null): DailyRecord | null {
  if (!raw) return null
  try {
    const o = JSON.parse(raw) as unknown
    if (!o || typeof o !== 'object') return null
    const { date, turns } = o as Partial<DailyRecord>
    if (typeof date !== 'string' || dayNumber(date) === null) return null
    const min = dailyGarden(date).min
    if (typeof turns !== 'number' || !Number.isInteger(turns) || turns < min || turns > min + 2) return null
    return { date, turns }
  } catch {
    return null
  }
}

/** 그 날짜의 가장 적은 턴(기록이 다른 날이면 null). */
export function bestOn(rec: DailyRecord | null, date: string): number | null {
  return rec && rec.date === date ? rec.turns : null
}

/**
 * 새 풀이를 반영한 기록 — 같은 날 더 적은 턴일 때만 바뀐다. 바뀌지 않으면 rec 그대로(같은 객체 — 호출부는 `!== rec`일 때만 저장).
 * 날짜 가장자리(자정 넘김·미래 날짜 저장값·다른 탭)는 공용 mergeDailyRecord(#314).
 */
export function mergeDailyBest(rec: DailyRecord | null, date: string, turns: number, today: string): DailyRecord | null {
  return mergeDailyRecord(rec, { date, turns }, today, (stored, next) => (stored.turns <= next.turns ? stored : next))
}

/** 공유 한 줄 — 세트 판(#284 형식)과 같은 꼴에 'Daily'만. 판 모양·풀이·연속은 담지 않는다(연속은 결과 시트 띠 한 곳, D-1202-04). */
export function dailyShareLine(no: number, turns: number, fewest: number): string {
  return `Fence Garden Daily #${no} — ${turns} ${turns === 1 ? 'turn' : 'turns'} (fewest: ${fewest})`
}

/** 다음 판(UTC 자정)까지 'hh:mm' — 분은 내림(23:58:30 → '00:01'). nowMs 주입(순수). */
export function nextDailyHhMm(nowMs: number): string {
  const min = Math.floor(msUntilNextUTCDay(nowMs) / 60_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`
}
