import { applyMove, dayNumber, initialState, MOVE_COUNT, QUEUE_LEN, type Puzzle } from './engine'

/**
 * 모종 화단 진행 저장(카드 #712 PR-B — 저장 키 `best:seed-plots` 1개, D-1217-01 교훈: 새로 고침·탭 전환으로 판·점수가 바뀌면 안 된다).
 * 모드마다 수 열을 따로 둔다 — 오늘의 판 {date, moves} · 연습 {seed, moves}. 상태는 늘 engine.replay(판, 수 열)로 만든다.
 * 화면은 엔진이 받아 준 수만 쌓으므로(validMoves) 한 판 수 열은 큐 길이 24를 넘지 않는다 — 두 모드가 다 차도 값 하나가 300자 남짓이다
 * (#733 리뷰 ③ 교훈: 긴 값이 동기화 상한을 넘어 다시 읽히지 않음 — 여기서는 상한 24로 막는다).
 * 지난 날짜의 오늘의 판은 남기지 않는다(새 날 첫 수가 덮어쓴다). 저장이 막힌 환경(사생활 모드·용량)에서는 읽기 = 빈 값, 쓰기 무시.
 */
export const SP_KEY = 'best:seed-plots'
/** 저장 값 하나의 수 열 상한 = 큐 길이. 넘는 값은 읽을 때 깨진 값으로 보고, 쓸 때는 쓰지 않는다(저장돼 있던 값을 둔다). */
export const MAX_MOVES = QUEUE_LEN

export interface DailySave {
  readonly date: string
  readonly moves: readonly number[]
}
export interface PracticeSave {
  readonly seed: number
  readonly moves: readonly number[]
}
export interface Saved {
  readonly daily: DailySave | null
  readonly practice: PracticeSave | null
}
export const EMPTY: Saved = { daily: null, practice: null }

/** 엔진이 받아 주는 수만 남긴다(돌·모종 위·화단 밖·끝난 뒤 수 제거). replay(결과) = replay(원래), 길이 ≤ 큐 길이. */
export function validMoves(p: Puzzle, moves: readonly number[]): number[] {
  let s = initialState(p)
  const out: number[] = []
  for (const m of moves) {
    const next = applyMove(p, s, m)
    if (next === s) continue
    out.push(m)
    s = next
  }
  return out
}

function movesOk(v: unknown): v is number[] {
  return Array.isArray(v) && v.length <= MAX_MOVES && v.every((m) => Number.isInteger(m) && m >= 0 && m < MOVE_COUNT)
}

/** 저장 값 읽기: 모양이 틀린 부분은 null(다른 부분은 살린다). */
export function parseSaved(raw: string | null): Saved {
  if (!raw) return EMPTY
  try {
    const v = JSON.parse(raw) as { daily?: { date?: unknown; moves?: unknown }; practice?: { seed?: unknown; moves?: unknown } } | null
    if (!v || typeof v !== 'object' || Array.isArray(v)) return EMPTY
    const d = v.daily
    const p = v.practice
    const daily = d && typeof d.date === 'string' && dayNumber(d.date) !== null && movesOk(d.moves) ? { date: d.date, moves: d.moves } : null
    const practice =
      p && Number.isInteger(p.seed) && (p.seed as number) >= 0 && (p.seed as number) <= 0xffffffff && movesOk(p.moves)
        ? { seed: p.seed as number, moves: p.moves }
        : null
    return { daily, practice }
  } catch {
    return EMPTY
  }
}

export interface ProgressStore {
  load(): Saved
  /** 바뀐 모드만 갈아 끼운다(다른 모드는 저장된 값 그대로 — 두 탭이 서로 지우지 않게, #733 리뷰 ① 교훈). */
  save(patch: Partial<Saved>): void
  /** 다른 탭이 저장하면 알린다(브라우저 저장소만). 반환 = 해제. */
  subscribe?(onChange: (s: Saved) => void): () => void
}

/**
 * 저장된 값 + 바뀐 모드 → 쓸 값. 바뀐 모드만 갈아 끼우되, MAX_MOVES를 넘는 수 열은 쓰지 않고(읽을 수 없는 값을 남기지 않음)
 * 지난 날짜의 오늘의 판은 더 새 날짜 진행을 덮지 않는다(자정 전에 연 탭이 새 날 탭의 진행을 지우지 않게).
 * 그 보호는 저장된 날짜가 오늘(UTC) 이하일 때만 — 시계를 앞당겨 남긴 미래 날짜 값이 그 날까지 저장을 막지 않게(#712 코드 리뷰).
 */
export function mergeSaved(cur: Saved, patch: Partial<Saved>, today: string = new Date().toISOString().slice(0, 10)): Saved {
  let { daily, practice } = cur
  const d = patch.daily
  const newer = d && daily && daily.date > d.date && daily.date <= today
  if (d !== undefined && (d === null || d.moves.length <= MAX_MOVES) && !newer) daily = d
  const p = patch.practice
  if (p !== undefined && (p === null || p.moves.length <= MAX_MOVES)) practice = p
  return { daily, practice }
}

type KV = Pick<Storage, 'getItem' | 'setItem'>

/** kv = 브라우저 저장소(테스트는 가짜). 없거나 던지면 빈 값·쓰기 무시. */
export function browserProgress(kv: () => KV | null): ProgressStore {
  return {
    load() {
      try {
        return parseSaved(kv()?.getItem(SP_KEY) ?? null)
      } catch {
        return EMPTY
      }
    },
    save(patch) {
      try {
        const store = kv()
        if (!store) return
        const s = mergeSaved(parseSaved(store.getItem(SP_KEY)), patch)
        store.setItem(SP_KEY, JSON.stringify({ v: 1, daily: s.daily, practice: s.practice }))
      } catch {
        // 저장이 막힘 — 진행은 이 탭 화면에만 남는다
      }
    },
    subscribe(onChange) {
      if (typeof window === 'undefined') return () => {}
      const on = (e: StorageEvent) => {
        if (e.key === SP_KEY && e.newValue !== null) onChange(parseSaved(e.newValue))
      }
      window.addEventListener('storage', on)
      return () => window.removeEventListener('storage', on)
    },
  }
}

/** 탭 메모리 저장소(/tools 비공개 화면·테스트) — 저장 키 0. */
export function memoryProgress(init: Saved = EMPTY): ProgressStore {
  let cur = init
  return {
    load: () => cur,
    save: (patch) => {
      cur = mergeSaved(cur, patch)
    },
  }
}
