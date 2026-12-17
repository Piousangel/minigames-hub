import { applyMove, CELLS, CHECK, initialState, type Layout, type Puzzle } from './engine'

/**
 * 바위 셈 숲 진행 저장(카드 #711 PR-B — 저장 키 `best:rock-grove` 1개, D-1217-01 교훈: 새로 고침으로 점수(확인 횟수)가 리셋되면 안 된다).
 * 모드마다 수 열을 따로 둔다 — 오늘의 판 {date, moves} · 연습 {seed, moves}. 상태는 늘 engine.replay(판, 수 열)로 만든다.
 * 그래서 Practice↔Today를 오가도, 새로 고쳐도, 오늘의 판 확인 횟수·놓은 칸이 그대로다(#719 리뷰 ①).
 * 지난 날짜의 오늘의 판은 남기지 않는다(새 날 첫 수가 덮어쓴다). 저장이 막힌 환경(사생활 모드·용량)에서는 읽기 = 빈 값, 쓰기 무시.
 */
export const RG_KEY = 'best:rock-grove'
/**
 * 저장 값 하나의 수 열 상한(압축 뒤) — 넘는 값은 읽을 때 깨진 값으로 보고, 쓸 때는 쓰지 않는다(저장돼 있던 값을 둔다).
 * 압축 길이 ≤ 확인 수 + 48이라 한 판 확인 1,950번쯤까지 들어간다. 두 모드가 모두 상한이어도 값 하나가 12 KB 남짓이라
 * 계정 동기화 값 상한(syncSchema MAX_VALUE_CHARS 16 KB) 안이다(#711 PR-B 리뷰 ③).
 */
export const MAX_MOVES = 2000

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

/** from 배치에서 to 배치로 가는 탭(다른 칸만, 칸 번호 순) */
function toward(out: number[], from: Layout, to: Layout) {
  for (let c = 0; c < CELLS; c++) if ((((from[(c / 6) | 0] ^ to[(c / 6) | 0]) >> c % 6) & 1) === 1) out.push(c)
}

/**
 * 수 열을 같은 상태로 가는 짧은 수 열(정준형)로 줄인다. 상태 = 놓은 칸 · 확인 횟수 k · 마지막 피드백 · 끝 여부뿐이고(engine stateHash),
 * 엔진은 같은 배치를 다시 확인해도 받으므로(같은 배치 Check를 닫는 건 화면 몫):
 * - 확인 0번: 빈 판 → 지금 배치
 * - 진행 중: 빈 판 → 마지막 확인 배치, 확인 k번, → 지금 배치
 * - 끝남: 빈 판 → 그 앞 확인 배치(틀린 배치), 확인 k−1번, → 답, 확인 1번(k = 1이면 답 확인 1번만)
 * 그래서 replay(압축) = replay(원래), 마지막 확인 배치(= sameAsLastCheck)도 같고, 뒤에 수를 더 붙여도 같으며,
 * 길이 ≤ k + 48이다(옛 압축은 확인 구간마다 옮긴 칸이 쌓여 확인 100번대에 MAX_MOVES를 넘었다 — #711 PR-B 리뷰 ③).
 */
export function compactMoves(p: Puzzle, moves: readonly number[]): number[] {
  let s = initialState()
  let last: Layout | null = null
  let before: Layout | null = null
  for (const m of moves) {
    const next = applyMove(p, s, m)
    if (next === s) continue // 못 쓰는 수 — 상태 그대로
    if (m === CHECK) {
      before = last
      last = next.rows
    }
    s = next
  }
  const empty = initialState().rows
  const out: number[] = []
  if (last === null) {
    toward(out, empty, s.rows)
    return out
  }
  const repeat = (k: number) => {
    for (let i = 0; i < k; i++) out.push(CHECK)
  }
  if (s.status === 'solved' && before !== null) {
    toward(out, empty, before)
    repeat(s.checks - 1)
    toward(out, before, last)
    repeat(1)
    return out
  }
  toward(out, empty, last)
  repeat(s.checks)
  toward(out, last, s.rows)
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
  /** 바뀐 모드만 갈아 끼운다(다른 모드는 저장된 값 그대로 — 두 탭이 서로 지우지 않게, #711 PR-B 리뷰 ①). */
  save(patch: Partial<Saved>): void
  /** 다른 탭이 저장하면 알린다(브라우저 저장소만). 반환 = 해제. */
  subscribe?(onChange: (s: Saved) => void): () => void
}

/**
 * 저장된 값 + 바뀐 모드 → 쓸 값. 바뀐 모드만 갈아 끼우되, MAX_MOVES를 넘는 수 열은 쓰지 않고(읽을 수 없는 값을 남기지 않음)
 * 지난 날짜의 오늘의 판은 더 새 날짜 진행을 덮지 않는다(자정 전에 연 탭이 새 날 탭의 진행을 지우지 않게).
 */
export function mergeSaved(cur: Saved, patch: Partial<Saved>): Saved {
  let { daily, practice } = cur
  const d = patch.daily
  if (d !== undefined && (d === null || d.moves.length <= MAX_MOVES) && !(d && daily && daily.date > d.date)) daily = d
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
        return parseSaved(kv()?.getItem(RG_KEY) ?? null)
      } catch {
        return EMPTY
      }
    },
    save(patch) {
      try {
        const store = kv()
        if (!store) return
        const s = mergeSaved(parseSaved(store.getItem(RG_KEY)), patch)
        store.setItem(RG_KEY, JSON.stringify({ v: 1, daily: s.daily, practice: s.practice }))
      } catch {
        // 저장이 막힘 — 진행은 이 탭 화면에만 남는다
      }
    },
    subscribe(onChange) {
      if (typeof window === 'undefined') return () => {}
      const on = (e: StorageEvent) => {
        if (e.key === RG_KEY && e.newValue !== null) onChange(parseSaved(e.newValue))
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
