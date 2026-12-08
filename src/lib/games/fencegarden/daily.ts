/**
 * 꽃담 정원 오늘의 정원(Daily garden, #322) — 날짜(UTC 'YYYY-MM-DD')로 정해지는 하루 한 판. 순수 모듈(시계·Math.random 없음).
 * 날짜 문자열은 화면이 todayUTC()로 읽어 넘긴다.
 *
 * 판 = 생성기 시드 풀(DAILY_SEEDS, dailyPool.ts) + R3 생성기 옵션(generateHop(seed, R3_OPTS), #371). 풀은 scripts/fence-daily-pool.mts로 골랐다(D-1202-12):
 * #371 관문(passesBoxGate — 최소 턴 3~4·집합 ≤3·잡초 우선 봇 <20%·한 수 앞 봇 <25%·상자 봇 한도 안 성공 0), 시드 10000 이상(옛 풀·12판·#372 후보와 겹침 0).
 * 364판 = 52주. 슬롯은 DAILY_ANCHOR(월요일)부터 센 날짜라 슬롯 % 7 = 요일(0 = 월) — EPOCH(출시일)를 옮겨도 요일 난이도 띠가 어긋나지 않는다.
 * 최소 턴(DAILY_MINS)은 미리 계산해 싣는다(렌더 중 솔버 금지) — daily.test.ts가 364판 지문과 표본 판 솔버 재생으로 지킨다.
 *
 * 저장(새 키 2개, 기존 `best:fence-garden:set`은 읽지도 쓰지도 않는다):
 * - `best:fence-garden:daily`  = { date, turns } — 그날 가장 적은 턴. 날짜가 바뀌면 자연히 '오늘 기록 없음'.
 * - `best:fence-garden:streak` = 공용 DailyStreak(@/lib/dailyStreak) — 개인 기록 패널이 meta.daily로 읽는 관례 키.
 */
import { mergeDailyRecord, msUntilNextUTCDay } from '@/lib/dailyStreak'
import type { HopPuzzle } from './engine'
import { R3_OPTS, generateHop } from './generator'
import { DAILY_BAND_MIN, DAILY_MINS, DAILY_SEEDS } from './dailyPool'

export { DAILY_BAND_MIN, DAILY_MINS, DAILY_SEEDS }

/**
 * Daily garden #1 = 출시일 = 실제 머지일(D-1202-12 ②, 목표 12-10 목 → 12-14 월 대체 칸, D-1203-14 2). 머지가 밀리면 머지하는 쪽이 이 값과 daily.test.ts의 EPOCH 줄만 바꾼다
 * (판은 DAILY_ANCHOR로 날짜에 묶여 그대로). 머지 뒤에는 바꾸지 않는다(번호가 밀린다).
 */
export const DAILY_EPOCH = '2026-12-14'
/** 풀 슬롯 0번 날짜(월요일). 슬롯 = 이 날부터 지난 일수 mod 364 → 슬롯 % 7 = 요일(0 = 월). 바꾸면 모든 날의 판이 바뀐다. */
export const DAILY_ANCHOR = '2026-12-07'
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

/**
 * EPOCH 이전 가드(#333 리뷰 ①·②, Sprout Sums `isDailyOpen`과 같은 규칙): 슬롯은 ANCHOR(12-07)부터 세므로 EPOCH 전 날짜도 판이 있고,
 * 번호는 1로 묶여 12-09 이전에 열면 다른 판이 'Daily garden #1'로 보이고 연속이 출시 전 날짜로 쌓인다. 날짜는 UTC라 12-10 09:17 KST 머지 전에도
 * 한국 12-10 00:00~08:59는 아직 UTC 12-09다. 그래서 EPOCH 이전(과 잘못된 날짜)은 '아직 안 열림' — 화면은 데일리 진입을 막고(여는 날·남은 시간),
 * 기록·연속·승수를 쓰지 않는다. 번호는 EPOCH = #1 그대로.
 */
export function isDailyOpen(date: string): boolean {
  return dayNumber(date) !== null && daysSinceEpoch(date) >= 0
}

/** 그날의 풀 슬롯(0..363) = DAILY_ANCHOR부터 지난 일수 mod 364. 음수 일수도 양의 나머지로. 잘못된 날짜는 EPOCH의 슬롯. */
export function dailyIndex(date: string): number {
  const n = DAILY_SEEDS.length
  const d = daysSinceEpoch(date) + dayNumber(DAILY_EPOCH)! - dayNumber(DAILY_ANCHOR)!
  return ((d % n) + n) % n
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

/** 그날의 판 = gradeHop(generateHop(seed, R3_OPTS)).puzzle과 같은 판(턴 한도 = 최소 + 2). */
export function dailyPuzzle(date: string): HopPuzzle {
  const d = dailyGarden(date)
  return { ...generateHop(d.seed, R3_OPTS), turns: d.min + 2, min: d.min }
}

// -- 저장(그날 가장 적은 턴) ----------------------------------------------------

export const DAILY_KEY_SUFFIX = 'daily'
export const STREAK_KEY_SUFFIX = 'streak'
// 접미사를 글자 그대로 적는다 — 동기화 규칙표 검사(mergeRules.test, #418)가 소스의 키 템플릿을 읽어 등록 여부를 본다(값은 위 상수와 같음).
export const dailyKey = (storageKey: string) => `${storageKey}:daily`
export const streakKey = (storageKey: string) => `${storageKey}:streak`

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

/**
 * 다음 판(UTC 자정)까지 남은 시간 '9h 37m' · 1시간 미만 '37m' · 1분 미만 '<1m'(D-1202-12 ④ — 'hh:mm'은 시각으로 읽혔다).
 * 분은 내림(23:58:30 → '1m'). nowMs 주입(순수).
 */
export function nextDailyLeft(nowMs: number): string {
  const min = Math.floor(msUntilNextUTCDay(nowMs) / 60_000)
  if (min < 1) return '<1m'
  const h = Math.floor(min / 60)
  return h > 0 ? `${h}h ${min % 60}m` : `${min}m`
}
