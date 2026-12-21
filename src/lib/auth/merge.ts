/**
 * 로컬 ↔ 서버 스냅샷 병합(#418, 기획 5장). 순수 함수 — 저장소를 만지지 않는다(적용은 snapshot.ts).
 * 보장(merge.test.ts property 테스트): ① 줄어들지 않음 — 키마다 결과가 로컬·서버 어느 쪽보다 나쁘지 않다
 * ② 멱등 — merge(merge(L,R),R) = merge(L,R) ③ 로컬에 있던 키는 사라지지 않는다 ④ 오늘보다 늦은 날짜는 받지 않는다.
 * 연속(site:streak): 두 기기 quest:<날짜> 합집합으로 bumpStreak를 재생하고, 각 기기 기록의 마지막 날에는 그 기기 값을 하한으로 둔다
 * (quest 도입 전부터 이어 온 연속을 깎지 않게). 예: PC 11-01~11-30 연속 30 + 폰 12-01 첫날 → 31.
 */
import { bumpStreak, daysBetweenUTC, type DailyStreak } from '@/lib/dailyStreak'
import { validAngles } from '@/lib/games/mossisle/record'
import { hasFutureDate } from './syncSchema'
import { ruleFor } from './mergeRules'
import { DONE_KEEP_DAYS } from '@/lib/daily/result'

export type Items = Record<string, string>

const NONE_SENTINEL = Number.MAX_SAFE_INTEGER

function num(v: string | undefined): number | null {
  if (v == null || v.trim() === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function parse(v: string | undefined): unknown {
  if (v == null) return undefined
  try {
    return JSON.parse(v) as unknown
  } catch {
    return undefined
  }
}

const isObj = (o: unknown): o is Record<string, unknown> => !!o && typeof o === 'object' && !Array.isArray(o)

/** 'minPositive'의 '기록 없음'. */
export function isNoRecord(n: number | null): boolean {
  return n == null || n <= 0 || n >= NONE_SENTINEL
}

function mergeFields(a: unknown, b: unknown, pick: (x: number, y: number) => number): unknown {
  if (typeof a === 'number' && typeof b === 'number') return pick(a, b)
  if (isObj(a) && isObj(b)) {
    const out: Record<string, unknown> = { ...a }
    for (const [k, bv] of Object.entries(b)) out[k] = k in a ? mergeFields(a[k], bv, pick) : bv
    return out
  }
  return a // 모양이 다르면 로컬
}

const minPos = (x: number, y: number) => (isNoRecord(x) ? y : isNoRecord(y) ? x : Math.min(x, y))

function isStreak(o: unknown): o is DailyStreak {
  return isObj(o) && typeof o.lastDate === 'string' && typeof o.streak === 'number'
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** fence-garden 하루 기록 { date, turns } — 날짜 ISO, 턴 양의 정수(#447). 그날 min~min+2 범위 검사는 게임 쪽 parseDailyRecord(풀 의존이라 여기선 안 한다). */
function isDailyTurns(o: unknown): o is { date: string; turns: number } {
  return isObj(o) && typeof o.date === 'string' && ISO_DATE.test(o.date) && typeof o.turns === 'number' && Number.isInteger(o.turns) && o.turns > 0
}

type MossIsleEntry =
  | { date: string; status: 'over' | 'done'; score: number; best: number }
  | { date: string; status: 'play'; angles: number[] }

/** moss-isle 하루 완료(4필드) 또는 진행(3필드, angles 1~30 정수 0~359)(#710). */
function isMossIsleEntry(o: unknown): o is MossIsleEntry {
  if (!isObj(o) || typeof o.date !== 'string' || !ISO_DATE.test(o.date)) return false
  if (o.status === 'over' || o.status === 'done') {
    return typeof o.score === 'number' && Number.isFinite(o.score) && typeof o.best === 'number' && Number.isFinite(o.best)
  }
  if (o.status === 'play') return validAngles(o.angles)
  return false
}

const addDays = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10)

/**
 * 날짜 이력 없는 연속 기록 두 개를 '구간'으로 이어 붙인다(#430 리뷰 ①-B1·B2). 기록 = [lastDate − streak + 1, lastDate].
 * 늦은 쪽 구간이 이른 쪽 끝 다음 날까지 닿으면(겹치거나 바로 이어지면) 이어진 길이 = 이른.streak + d(이른 끝 → 늦은 끝 일수).
 * 하루 비고 이른 쪽에 프리즈가 있으면 bumpStreak처럼 빈 날은 세지 않고 잇는다: 이른.streak + 늦은.streak(#431-⑤).
 * 멱등: 그렇게 이은 결과(= 이른.streak + d − 1)를 같은 이른 기록과 다시 합치면 구간 모델은 빈 날을 채워 +1을 하려 한다 —
 * 이른 쪽에 프리즈가 있고 늦은 쪽이 이미 '이른 + d − 1'에 닿으면 늦은 쪽이 이른 쪽을 품은 것으로 본다(늦은 그대로).
 * 대가: 두 기기가 하루 차이로 겹쳐 시작한 드문 경우(이른 쪽 프리즈 보유) 진짜 합집합보다 하루 짧을 수 있다 — 두 기기 각자의 값보다 줄지는 않는다.
 */
export function mergeRuns(a: Run, b: Run): Run {
  if (a.last === b.last) return { last: a.last, n: Math.max(a.n, b.n), freezes: Math.max(a.freezes, b.freezes) }
  const [early, late] = a.last < b.last ? [a, b] : [b, a]
  const d = daysBetweenUTC(early.last, late.last) // ≥ 1
  const gap = d - (late.n - 1) // 늦은 구간 시작 − 이른 끝: 1 = 바로 다음 날 시작, ≤0 = 겹침
  let n = late.n
  if (gap <= 1) n = early.freezes > 0 && late.n >= early.n + d - 1 ? late.n : Math.max(late.n, early.n + d)
  else if (gap === 2 && early.freezes > 0) n = early.n + late.n // 프리즈가 빈 날을 메운다 — 빈 날은 세지 않음(bumpStreak)
  return { last: late.last, n, freezes: late.freezes }
}

export interface Run {
  last: string
  n: number
  freezes: number
}

/** DailyStreak 두 개(날짜 이력 없음) — 구간 이어 붙이기 + maxStreak 보존. */
export function mergeStreakRecords(a: DailyStreak, b: DailyStreak): DailyStreak {
  const r = mergeRuns({ last: a.lastDate, n: a.streak, freezes: a.freezes ?? 0 }, { last: b.lastDate, n: b.streak, freezes: b.freezes ?? 0 })
  const maxStreak = Math.max(a.maxStreak ?? 0, b.maxStreak ?? 0, a.streak, b.streak, r.n)
  return { lastDate: r.last, streak: r.n, freezes: Math.min(r.freezes, 2), maxStreak }
}

/** site:streak 재생. dates = 두 기기 quest 날짜 합집합(오늘 이하). */
export function replaySiteStreak(dates: readonly string[], recs: readonly (DailyStreak | undefined)[]): DailyStreak | undefined {
  const known = recs.filter((r): r is DailyStreak => !!r)
  const all = [...new Set([...dates, ...known.map((r) => r.lastDate)])].sort()
  let state: DailyStreak | undefined
  for (const d of all) {
    state = bumpStreak(state, d)
    for (const r of known) {
      // 그 기기가 그날까지 센 연속이 더 길면(quest 이력이 짧은 옛 기록) 그 값을 하한으로
      if (r.lastDate === d && r.streak > state.streak) state = { ...state, streak: r.streak, freezes: Math.min(r.freezes ?? 0, 2) }
    }
  }
  if (!state) return undefined
  const maxStreak = Math.max(state.maxStreak ?? 0, state.streak, ...known.map((r) => Math.max(r.maxStreak ?? 0, r.streak)))
  return { ...state, maxStreak }
}

function mergeValue(key: string, local: string | undefined, remote: string | undefined): string | undefined {
  if (remote === undefined) return local
  if (local === undefined) return remote
  if (local === remote) return local
  switch (ruleFor(key)) {
    case 'max': {
      const a = num(local)
      const b = num(remote)
      if (a == null) return local
      if (b == null) return local
      return b > a ? remote : local
    }
    case 'minPositive': {
      const a = num(local)
      const b = num(remote)
      if (isNoRecord(b)) return local // 서버 쪽이 '없음'(0·센티널·비숫자)이면 로컬
      if (local.trim() === '') return remote
      if (a == null) return local // 숫자가 아닌 로컬 값(모르는 형식)은 건드리지 않는다
      if (isNoRecord(a)) return remote
      return b! < a ? remote : local
    }
    case 'union': {
      const a = parse(local)
      const b = parse(remote)
      if (!Array.isArray(a) || !Array.isArray(b)) return local
      const extra = b.filter((x) => !a.some((y) => JSON.stringify(y) === JSON.stringify(x)))
      return extra.length ? JSON.stringify([...a, ...extra]) : local
    }
    case 'fieldsMax':
    case 'fieldsMin': {
      const a = parse(local)
      const b = parse(remote)
      if (!isObj(a) || !isObj(b)) return local
      const out = mergeFields(a, b, ruleFor(key) === 'fieldsMax' ? Math.max : minPos)
      return JSON.stringify(out) === JSON.stringify(a) ? local : JSON.stringify(out)
    }
    case 'streak': {
      const a = parse(local)
      const b = parse(remote)
      if (!isStreak(a) || !isStreak(b)) return local
      const out = mergeStreakRecords(a, b)
      return JSON.stringify(out) === JSON.stringify(a) ? local : JSON.stringify(out)
    }
    case 'dailyScoreMax':
    case 'dailyMovesMin': {
      const a = parse(local)
      const b = parse(remote)
      if (!isObj(a) || !isObj(b) || typeof a.date !== 'string' || typeof b.date !== 'string') return local
      if (b.date !== a.date) return b.date > a.date ? remote : local
      // 같은 날은 더 좋은 기록(#430 리뷰 ①-M3) — snake score 높을수록, unblock moves 적을수록
      if (ruleFor(key) === 'dailyScoreMax') return typeof b.score === 'number' && typeof a.score === 'number' && b.score > a.score ? remote : local
      return typeof b.moves === 'number' && b.moves > 0 && (typeof a.moves !== 'number' || a.moves <= 0 || b.moves < a.moves) ? remote : local
    }
    case 'dailyTurnsMin': {
      // { date, turns }(#447) — 늦은 날짜, 같은 날은 적은 턴. 양쪽 다 형식(ISO 날짜 + 양의 정수 턴)이 맞을 때만 비교, 아니면 로컬
      const a = parse(local)
      const b = parse(remote)
      if (!isDailyTurns(a) || !isDailyTurns(b)) return local
      if (b.date !== a.date) return b.date > a.date ? remote : local
      return b.turns < a.turns ? remote : local
    }
    case 'mossIsleDaily': {
      // { date, score, best, status: 'over'|'done' } | { date, status: 'play', angles }(#710)
      // 늦은 날짜 우선 → 같은 날 완료(done/over) > 진행(play) → 같은 날 play끼리는 긴 angles 우선 → 완료끼리·동률·형식 불일치는 로컬.
      const a = parse(local)
      const b = parse(remote)
      if (!isMossIsleEntry(a) || !isMossIsleEntry(b)) return local
      if (b.date !== a.date) return b.date > a.date ? remote : local
      if (a.status === 'play' && b.status !== 'play') return remote
      if (a.status !== 'play' && b.status === 'play') return local
      if (a.status === 'play' && b.status === 'play') return b.angles.length > a.angles.length ? remote : local
      return local
    }
    case 'gardenDone': {
      const a = parse(local)
      const b = parse(remote)
      const pv = (o: unknown) => (isObj(o) && isObj(o.primary) && typeof o.primary.value === 'number' ? o.primary.value : null)
      const x = pv(a)
      const y = pv(b)
      if (x == null || y == null) return local
      return y > x ? remote : local
    }
    case 'gardenStreak': {
      const a = parse(local)
      const b = parse(remote)
      const ok = (o: unknown): o is { last: string; n: number } => isObj(o) && typeof o.last === 'string' && typeof o.n === 'number'
      if (!ok(a) || !ok(b)) return local
      const r = mergeRuns({ last: a.last, n: a.n, freezes: 0 }, { last: b.last, n: b.n, freezes: 0 })
      const out = JSON.stringify({ last: r.last, n: r.n })
      return out === JSON.stringify({ last: a.last, n: a.n }) ? local : out
    }
    default:
      return local
  }
}

/** garden:done:<날짜>:<slug> 중 앱 보존 기간(DONE_KEEP_DAYS)을 넘은 것. */
export function isExpiredDone(key: string, today: string): boolean {
  const m = /^garden:done:(\d{4}-\d{2}-\d{2}):/.exec(key)
  return !!m && m[1] < addDays(today, -DONE_KEEP_DAYS)
}

/** 보낼·받을 수 있는 키인가(화이트리스트 + never 제외). */
export function syncable(key: string, isSyncKey: (k: string) => boolean): boolean {
  return isSyncKey(key) && ruleFor(key) !== 'never'
}

/**
 * 스냅샷 병합. 결과는 로컬에 써야 할 전체 목록(로컬 키는 전부 유지).
 * remote에서 오늘+1일보다 늦은 날짜·never 키는 버린다.
 */
export function mergeItems(local: Items, remote: Items, today: string): Items {
  const limit = new Date(Date.parse(today + 'T00:00:00Z') + 86_400_000).toISOString().slice(0, 10)
  const out: Items = { ...local }
  for (const [k, v] of Object.entries(remote)) {
    if (ruleFor(k) === 'never' || ruleFor(k) === 'siteStreak') continue
    if (hasFutureDate(k, v, limit)) continue
    // 14일 지난 garden:done은 앱이 지우는 기록 — 되살리지 않는다(#430 리뷰 ①-M2, 스냅샷 크기)
    if (isExpiredDone(k, today)) continue
    const m = mergeValue(k, local[k], v)
    if (m !== undefined) out[k] = m
  }
  // site:streak — 합친 quest 날짜로 재생
  const parseStreak = (v: string | undefined) => {
    const o = parse(v)
    return isStreak(o) && !(o.lastDate > limit) ? o : undefined
  }
  const a = parseStreak(local['site:streak'])
  const b = parseStreak(remote['site:streak'])
  if (a || b) {
    const dates = Object.keys(out)
      .map((k) => /^quest:(\d{4}-\d{2}-\d{2})$/.exec(k)?.[1])
      .filter((d): d is string => !!d && d <= today && Number.isFinite(daysBetweenUTC(d, today)))
    const merged = !a || !b ? (a ?? b) : replaySiteStreak(dates, [a, b])
    if (merged) {
      const s = JSON.stringify(merged)
      out['site:streak'] = a && JSON.stringify(a) === s ? local['site:streak']! : s
    }
  }
  return out
}
