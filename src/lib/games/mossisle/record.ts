/**
 * Moss Isle 오늘의 판 기록 정책(카드 #680 '기록 하루 1회', PR-A2). 순수 로직 — 시계·저장소 접근 없음.
 *
 * 규칙: 날짜(판을 받은 UTC 날짜 = Game.date)마다 오늘의 판의 **첫 끝(over·done)만** 기록한다. 같은 날 다시 한 판은
 * 연습처럼 돌고 기록하지 않는다 — 30개 순서를 미리 본 판이 기록이 되지 않게(허브 Bearing·Strata와 같은 '첫 끝' 규칙).
 * 끝나지 않고 그만둔 판은 기록도, 그날 칸 소비도 하지 않는다. 연습은 기록하지 않는다.
 *
 * 저장은 RecordStore 뒤에 둔다: PR-A2(/tools)는 memoryRecords(탭 메모리, 새로 고치면 사라짐)만 쓰고,
 * 공개 PR-B가 같은 인터페이스로 저장 키를 붙인다(이 파일은 저장 키를 모른다).
 */
import type { Game } from './engine'

export interface DayRecord {
  /** 판을 받은 날짜(UTC 'YYYY-MM-DD') */
  date: string
  score: number
  /** 도달한 최고 단계(합치기 0이면 -1) */
  best: number
  status: 'over' | 'done'
}

/** 날짜별 오늘의 판 기록 저장소. */
export interface RecordStore {
  get(date: string): DayRecord | null
  put(record: DayRecord): void
}

/** 메모리 저장소(PR-A2 /tools 전용 — 저장 키·localStorage 0). */
export function memoryRecords(): RecordStore {
  const m = new Map<string, DayRecord>()
  return {
    get: (date) => m.get(date) ?? null,
    put: (r) => {
      m.set(r.date, { ...r })
    },
  }
}

export type RecordResult =
  | { recorded: true; record: DayRecord }
  /** 기록 안 됨. record = 그날 이미 있는 기록(연습이면 null) */
  | { recorded: false; reason: 'practice' | 'unfinished' | 'replay'; record: DayRecord | null }

/** 이 날짜의 오늘의 판을 지금 시작하면 '다시 하기(기록 안 됨)'인가 — 그날 이미 끝낸 판이 있으면 true. */
export function isReplay(store: RecordStore, date: string): boolean {
  return store.get(date) !== null
}

/** 판마다 한 번 내린 결정(같은 판을 두 번 넘겨도 두 번째가 'replay'로 바뀌지 않게) */
const decided = new WeakMap<Game, RecordResult>()

/** 끝난 판을 정책에 넘긴다: 오늘의 판의 그날 첫 끝이면 store에 기록하고 recorded: true. */
export function recordFinish(store: RecordStore, g: Game): RecordResult {
  const prev = decided.get(g)
  if (prev) return prev
  if (g.mode !== 'daily' || g.date === null) return { recorded: false, reason: 'practice', record: null }
  if (g.status === 'play') return { recorded: false, reason: 'unfinished', record: store.get(g.date) }
  const existing = store.get(g.date)
  let res: RecordResult
  if (existing) res = { recorded: false, reason: 'replay', record: existing }
  else {
    const record: DayRecord = { date: g.date, score: g.score, best: g.best, status: g.status }
    store.put(record)
    res = { recorded: true, record }
  }
  decided.set(g, res)
  return res
}
