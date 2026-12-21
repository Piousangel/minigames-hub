/**
 * Moss Isle 오늘의 판 기록·진행 저장(카드 #680 PR-B · #710 — 저장 키 `best:moss-isle` 1개).
 * 값은 둘 중 하나의 JSON:
 * - 끝난 기록(4필드 그대로, 이관 0): `{ date, score, best, status: 'over' | 'done' }`
 * - 진행 중(3필드): `{ date, status: 'play', angles: number[] }` (정수 0~359, 길이 1~30; 빈 배열·비정상 값은 기록 없음)
 * 판이 끝나면 4필드로 덮어쓴다. 미래 날짜 기록 덮어쓰기·같은 날 완료 덮어쓰기·짧거나 같은 길이 진행 덮어쓰기는 거부한다.
 * '하루 1회' 정책은 그날 기록이 있는지만 보므로 지난 날짜는 남기지 않는다. 동기화 규칙은 mergeRules.ts 'mossIsleDaily'.
 * 저장이 막힌 환경(사생활 모드·용량)에서는 읽기 null·쓰기 무시 — 판은 그대로 돌고 기록만 남지 않는다.
 */
import { validAngles, type DayProgress, type DayRecord, type RecordStore } from './record'

export const MOSS_BEST_KEY = 'best:moss-isle'

type KV = Pick<Storage, 'getItem' | 'setItem'>
type StoredEntry = DayRecord | DayProgress

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function parse(raw: string | null): StoredEntry | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as Record<string, unknown> | null
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null
    if (typeof v.date !== 'string' || !DATE_RE.test(v.date)) return null
    if (v.status === 'over' || v.status === 'done') {
      if (typeof v.score !== 'number' || !Number.isFinite(v.score)) return null
      if (typeof v.best !== 'number' || !Number.isFinite(v.best)) return null
      return { date: v.date, score: v.score, best: v.best, status: v.status }
    }
    if (v.status === 'play') {
      if (!validAngles(v.angles)) return null
      return { date: v.date, status: 'play', angles: [...v.angles] }
    }
    return null
  } catch {
    return null
  }
}

/** kv = 브라우저 저장소(테스트는 가짜). 없거나 던지면 기록 없음으로 본다. */
export function browserRecords(kv: () => KV | null): RecordStore {
  const read = (): StoredEntry | null => {
    try {
      return parse(kv()?.getItem(MOSS_BEST_KEY) ?? null)
    } catch {
      return null
    }
  }
  return {
    get(date) {
      const r = read()
      return r && r.date === date && r.status !== 'play' ? r : null
    },
    put(record) {
      if (!DATE_RE.test(record.date)) return
      const cur = read()
      if (cur && cur.date > record.date) return
      if (cur && cur.date === record.date && cur.status !== 'play') return
      try {
        kv()?.setItem(MOSS_BEST_KEY, JSON.stringify({ date: record.date, score: record.score, best: record.best, status: record.status }))
      } catch {
        // 저장이 막힘 — 이번 판 기록은 이 탭 화면에만 남는다
      }
    },
    getProgress(date) {
      const r = read()
      return r && r.date === date && r.status === 'play' ? { date: r.date, status: 'play', angles: [...r.angles] } : null
    },
    putProgress(progress) {
      if (!DATE_RE.test(progress.date) || !validAngles(progress.angles)) return
      const cur = read()
      if (cur && cur.date > progress.date) return
      if (cur && cur.date === progress.date) {
        if (cur.status !== 'play') return
        if (cur.angles.length >= progress.angles.length) return
      }
      try {
        kv()?.setItem(MOSS_BEST_KEY, JSON.stringify({ date: progress.date, status: 'play', angles: progress.angles }))
      } catch {
        // 저장이 막힘 — 진행 저장 생략, 판은 그대로 돈다
      }
    },
  }
}
