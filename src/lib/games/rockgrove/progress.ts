import { applyMove, CELLS, CHECK, initialState, type Layout, type Puzzle } from './engine'

/**
 * 바위 셈 숲 진행 저장(카드 #711 PR-B — 저장 키 `best:rock-grove` 1개, D-1217-01 교훈: 새로 고침으로 점수(확인 횟수)가 리셋되면 안 된다).
 * 모드마다 수 열을 따로 둔다 — 오늘의 판 {date, moves} · 연습 {seed, moves}. 상태는 늘 engine.replay(판, 수 열)로 만든다.
 * 그래서 Practice↔Today를 오가도, 새로 고쳐도, 오늘의 판 확인 횟수·놓은 칸이 그대로다(#719 리뷰 ①).
 * 지난 날짜의 오늘의 판은 남기지 않는다(새 날 첫 수가 덮어쓴다). 저장이 막힌 환경(사생활 모드·용량)에서는 읽기 = 빈 값, 쓰기 무시.
 */
export const RG_KEY = 'best:rock-grove'
/** 저장 값 하나의 수 열 상한(압축 뒤) — 넘는 값은 깨진 값으로 본다 */
export const MAX_MOVES = 4000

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

/**
 * 수 열을 같은 상태로 가는 짧은 수 열로 줄인다. 무시되는 수(바위 탭·닫힌 확인·끝난 뒤 수)는 빼고,
 * 유효한 확인 사이의 탭은 칸마다 홀짝만 남긴다(탭 = 뒤집기라 순서·짝수 번은 확인 때 배치에 영향 0).
 * applyMove는 지금 상태만 보므로 replay(압축) = replay(원래)이고, 뒤에 수를 더 붙여도 같다.
 */
export function compactMoves(p: Puzzle, moves: readonly number[]): number[] {
  const out: number[] = []
  const flip = new Array<number>(CELLS).fill(0)
  const flush = () => {
    for (let c = 0; c < CELLS; c++) if (flip[c]) out.push(c)
    flip.fill(0)
  }
  let s = initialState()
  for (const m of moves) {
    const next = applyMove(p, s, m)
    if (next === s) continue // 못 쓰는 수 — 상태 그대로
    if (m === CHECK) {
      flush()
      out.push(CHECK)
    } else flip[m] ^= 1
    s = next
  }
  flush()
  return out
}

/** 지금 배치가 마지막 확인 때 배치와 같은가(확인 전이면 false). 같은 배치를 다시 확인하면 피드백은 같고 점수만 깎인다. */
export function sameAsLastCheck(p: Puzzle, moves: readonly number[]): boolean {
  let s = initialState()
  let checked: Layout | null = null
  for (const m of moves) {
    const next = applyMove(p, s, m)
    if (m === CHECK && next !== s) checked = next.rows
    s = next
  }
  return checked !== null && checked.every((r, i) => r === s.rows[i])
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function movesOk(v: unknown): v is number[] {
  return Array.isArray(v) && v.length <= MAX_MOVES && v.every((m) => Number.isInteger(m) && m >= 0 && m <= CHECK)
}

/** 저장 값 읽기: 모양이 틀린 부분은 null(다른 부분은 살린다). */
export function parseSaved(raw: string | null): Saved {
  if (!raw) return EMPTY
  try {
    const v = JSON.parse(raw) as { daily?: { date?: unknown; moves?: unknown }; practice?: { seed?: unknown; moves?: unknown } } | null
    if (!v || typeof v !== 'object') return EMPTY
    const d = v.daily
    const p = v.practice
    const daily = d && typeof d.date === 'string' && DATE_RE.test(d.date) && movesOk(d.moves) ? { date: d.date, moves: d.moves } : null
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
  save(s: Saved): void
}

type KV = Pick<Storage, 'getItem' | 'setItem'>

/** kv = 브라우저 저장소(테스트는 가짜). 없거나 던지면 빈 값·쓰기 무시. */
export function browserProgress(kv: () => KV | null): ProgressStore {
  return {
    load() {
      try {
        return parseSaved(kv()?.getItem(RG_KEY) ?? null)
      } catch {
        return EMPTY
      }
    },
    save(s) {
      try {
        kv()?.setItem(RG_KEY, JSON.stringify({ v: 1, daily: s.daily, practice: s.practice }))
      } catch {
        // 저장이 막힘 — 진행은 이 탭 화면에만 남는다
      }
    },
  }
}

/** 탭 메모리 저장소(/tools 비공개 화면·테스트) — 저장 키 0. */
export function memoryProgress(init: Saved = EMPTY): ProgressStore {
  let cur = init
  return {
    load: () => cur,
    save: (s) => {
      cur = s
    },
  }
}
