/**
 * Moss Isle 오늘의 판 기록 저장(카드 #680 PR-B — 저장 키 `best:moss-isle` 1개). record.ts의 RecordStore를 브라우저 저장소로 붙인다.
 * 값은 가장 최근 기록 1개의 JSON(DayRecord: date·score·best·status). '하루 1회' 정책은 그날 기록이 있는지만 보므로
 * 지난 날짜는 남기지 않는다(새 날 첫 끝이 덮어쓴다). 동기화 규칙은 mergeRules.ts 'local'(같은 날 두 기기의 '첫 끝'을 고를 수 없음).
 * 저장이 막힌 환경(사생활 모드·용량)에서는 읽기 null·쓰기 무시 — 판은 그대로 돌고 기록만 남지 않는다.
 */
import type { DayRecord, RecordStore } from './record'

export const MOSS_BEST_KEY = 'best:moss-isle'

type KV = Pick<Storage, 'getItem' | 'setItem'>

function parse(raw: string | null): DayRecord | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw) as Partial<DayRecord> | null
    if (!v || typeof v.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.date)) return null
    if (typeof v.score !== 'number' || !Number.isFinite(v.score) || typeof v.best !== 'number') return null
    if (v.status !== 'over' && v.status !== 'done') return null
    return { date: v.date, score: v.score, best: v.best, status: v.status }
  } catch {
    return null
  }
}

/** kv = 브라우저 저장소(테스트는 가짜). 없거나 던지면 기록 없음으로 본다. */
export function browserRecords(kv: () => KV | null): RecordStore {
  return {
    get(date) {
      try {
        const r = parse(kv()?.getItem(MOSS_BEST_KEY) ?? null)
        return r && r.date === date ? r : null
      } catch {
        return null
      }
    },
    put(record) {
      try {
        kv()?.setItem(MOSS_BEST_KEY, JSON.stringify({ date: record.date, score: record.score, best: record.best, status: record.status }))
      } catch {
        // 저장이 막힘 — 이번 판 기록은 이 탭 화면에만 남는다
      }
    },
  }
}
