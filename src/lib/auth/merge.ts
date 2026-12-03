/**
 * 로컬 ↔ 서버 스냅샷 병합(#418, 기획 5장). 순수 함수 — 저장소를 만지지 않는다(적용은 snapshot.ts).
 * 보장(merge.test.ts property 테스트): ① 줄어들지 않음 — 키마다 결과가 로컬·서버 어느 쪽보다 나쁘지 않다
 * ② 멱등 — merge(merge(L,R),R) = merge(L,R) ③ 로컬에 있던 키는 사라지지 않는다 ④ 오늘보다 늦은 날짜는 받지 않는다.
 * 연속(site:streak): 두 기기 quest:<날짜> 합집합으로 bumpStreak를 재생하고, 각 기기 기록의 마지막 날에는 그 기기 값을 하한으로 둔다
 * (quest 도입 전부터 이어 온 연속을 깎지 않게). 예: PC 11-01~11-30 연속 30 + 폰 12-01 첫날 → 31.
 */
import { bumpStreak, daysBetweenUTC, type DailyStreak } from '@/lib/dailyStreak'
import { hasFutureDate } from './syncSchema'
import { ruleFor } from './mergeRules'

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

/** 날짜 이력 없는 DailyStreak 두 개. */
export function mergeStreakRecords(a: DailyStreak, b: DailyStreak): DailyStreak {
  const maxStreak = Math.max(a.maxStreak ?? 0, b.maxStreak ?? 0, a.streak, b.streak)
  if (a.lastDate === b.lastDate) {
    return { lastDate: a.lastDate, streak: Math.max(a.streak, b.streak), freezes: Math.min(Math.max(a.freezes ?? 0, b.freezes ?? 0), 2), maxStreak }
  }
  const later = a.lastDate > b.lastDate ? a : b
  return { ...later, maxStreak }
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
    case 'daily': {
      const a = parse(local)
      const b = parse(remote)
      if (!isObj(a) || !isObj(b) || typeof a.date !== 'string' || typeof b.date !== 'string') return local
      return b.date > a.date ? remote : local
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
      if (b.last > a.last) return remote
      if (b.last === a.last && b.n > a.n) return remote
      return local
    }
    default:
      return local
  }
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
