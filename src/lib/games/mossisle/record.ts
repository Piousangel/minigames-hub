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
import { DAILY_LEN, type Game } from './engine'

export interface DayRecord {
  /** 판을 받은 날짜(UTC 'YYYY-MM-DD') */
  date: string
  score: number
  /** 도달한 최고 단계(합치기 0이면 -1) */
  best: number
  status: 'over' | 'done'
}

/** 오늘의 판 진행 중 상태(#710): 저장 키 best:moss-isle에 끝난 기록 대신 들어간다(판이 끝나면 4필드로 덮어씀). */
export interface DayProgress {
  /** 판을 받은 날짜(UTC 'YYYY-MM-DD') */
  date: string
  status: 'play'
  /** 투하(release)마다 쌓인 정수 각도 0~359, 길이 ≤ DAILY_LEN(30) */
  angles: number[]
}

/** 진행 저장 각도 열 검사: 배열, 길이 1~30, 원소 전부 정수 0~359. 빈 배열·비정상 값은 기록 없음으로 버린다. */
export function validAngles(v: unknown): v is number[] {
  if (!Array.isArray(v) || v.length === 0 || v.length > DAILY_LEN) return false
  for (const a of v) {
    if (typeof a !== 'number' || !Number.isInteger(a) || a < 0 || a > 359) return false
  }
  return true
}

/** 날짜별 오늘의 판 기록·진행 저장소. */
export interface RecordStore {
  get(date: string): DayRecord | null
  put(record: DayRecord): void
  getProgress(date: string): DayProgress | null
  putProgress(progress: DayProgress): void
}

/** 메모리 저장소(PR-A2 /tools 전용 — 저장 키·브라우저 저장 0). */
export function memoryRecords(): RecordStore {
  const done = new Map<string, DayRecord>()
  const prog = new Map<string, DayProgress>()
  return {
    get: (date) => done.get(date) ?? null,
    put: (r) => {
      if (done.has(r.date)) return
      done.set(r.date, { ...r })
      prog.delete(r.date)
    },
    getProgress: (date) => {
      if (done.has(date)) return null
      const p = prog.get(date)
      return p ? { date: p.date, status: 'play', angles: [...p.angles] } : null
    },
    putProgress: (p) => {
      if (done.has(p.date) || !validAngles(p.angles)) return
      const cur = prog.get(p.date)
      if (cur && cur.angles.length >= p.angles.length) return
      prog.set(p.date, { date: p.date, status: 'play', angles: [...p.angles] })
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
