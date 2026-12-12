/**
 * 꽃담 정원 12판 진행·최고 기록 — 순수 함수 + 저장소 읽기·쓰기 한 쌍(저장소는 인자로 받는다, 화면이 try/catch로 감싼다).
 * 판 i(0부터)는 i = 0이거나, 앞 판을 한 번이라도 깼거나, 이관으로 열어 둔 판이면 열린다. 최고 기록 = 그 판을 끝낸 가장 적은 턴.
 *
 * v2(#372, D-1202-24 ②) — 키 `${storageKey}:sets`. 판별 기록·열림·지금 판을 **시드에 묶는다**(세트 구성·순서가 바뀌어도 기록이 다른 판에
 * 붙지 않는다. 두 번째 세트 #325는 시드만 덧붙인다). 화면 안 모양(GardenProgress)은 지금 세트 순서의 배열이고, 저장할 때 시드로 바꾼다.
 *
 * v1 키 `${storageKey}:set`(옛 세트 V1_SEEDS, 판 번호에 묶인 기록)은 **읽기만** 한다 — 쓰면, 코드를 되돌렸을 때 v1 판독기가 그 값을
 * 빈 진행으로 읽고 첫 판을 깨는 순간 옛 기록까지 덮어쓴다(D-1202-24 근거 ②). v2 값이 없을 때만 v1에서 이관한다(쓰기는 화면이 :sets에):
 *  - 열린 판 수 = v1 원본의 frontier. okTurns를 거치기 전 원본에서 센다(옛 기록 턴이 새 판 한도 밖이어도 열린 판 수가 줄지 않는다).
 *  - v1 판독(턴 범위)은 살아 있는 GARDEN_SET이 아니라 고정 상수 V1_MINS로 한다.
 *  - 새 판 턴 기록은 모두 null — 옛 판 턴을 새 판 기록으로 옮기지 않는다(New best 비교가 틀려진다).
 *  - legacy = v1 원본 cur·best 그대로. notice = v1에 깬 판이 있으면 true('새 정원 12판' 안내 1회 — seeNotice가 끄고 v2 값 안에 남는다).
 */
import { GARDEN_SET } from './garden'
import { SET_SIZE } from './generator'

// ---------------------------------------------------------------------------
// v1(읽기 전용) — 옛 세트. 이 두 상수는 바꾸지 않는다(이관 판독 기준).
// ---------------------------------------------------------------------------

/** v1 값이 가리키던 옛 세트(#289) 시드, 판 번호 순. */
export const V1_SEEDS = [141, 88, 55, 66, 122, 145, 152, 91, 164, 155, 52, 144] as const
/** 옛 세트의 판별 최소 턴(턴 한도 = 최소 + 2). v1 판독은 이 값으로만 한다. */
export const V1_MINS = [3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4] as const

/** v1 키(읽기만). */
export const progressKey = (storageKey: string) => `${storageKey}:set`

/** v1 원본 그대로(되돌리기·메달 #324용). */
export type LegacyV1 = { cur: unknown; best: unknown[] }

/** v1 값 판독(옛 #289 parseProgress와 같은 규칙, 턴 범위만 V1_MINS). v1 형식이 아니면 null. */
export function parseV1(raw: string | null): { cur: number; best: (number | null)[]; legacy: LegacyV1; frontier: number } | null {
  const o = parseJson(raw)
  if (!o || o.v !== 1 || !Array.isArray(o.best)) return null
  const src: unknown[] = o.best
  const okV1 = (i: number, x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= V1_MINS[i] && x <= V1_MINS[i] + 2
  const best = Array.from({ length: V1_SEEDS.length }, (_, i) => (okV1(i, src[i]) ? src[i] : null))
  // frontier는 okTurns 전 원본에서: 게임이 쓸 수 있는 꼴(양의 정수)이면 깬 판으로 센다
  const raw1 = (x: unknown) => typeof x === 'number' && Number.isInteger(x) && x > 0
  let frontier = 0
  while (frontier < V1_SEEDS.length - 1 && raw1(src[frontier])) frontier++
  const want = typeof o.cur === 'number' && Number.isInteger(o.cur) ? Math.max(0, o.cur) : 0
  return { cur: Math.min(want, frontier), best, legacy: { cur: o.cur, best: [...src] }, frontier }
}

// ---------------------------------------------------------------------------
// v2
// ---------------------------------------------------------------------------

/** v2 키. */
export const setsKey = (storageKey: string) => `${storageKey}:sets`

/** '새 정원 12판' 안내 한 줄(머리 부제 자리, 이관 뒤 한 번). */
export const NEW_SET_NOTE = '12 new gardens — every garden you had opened is still open'

export type GardenProgress = {
  v: 2
  /** 지금 열어 둔 판(0부터, 지금 세트 순서). 새로고침하면 여기서 다시 시작한다. */
  cur: number
  /** 판별 최고 기록(가장 적은 턴), 안 깼으면 null. 길이 SET_SIZE. */
  best: (number | null)[]
  /** 이관으로 열어 둔 판(앞 판을 안 깼어도 열림). 길이 SET_SIZE. */
  granted: boolean[]
  /** v1 원본(이관한 사람만). */
  legacy: LegacyV1 | null
  /** '새 정원 12판' 안내를 아직 안 봤는가. */
  notice: boolean
  /** 지금 세트 밖 시드의 기록·열림(다른 버전이 쓴 것) — 읽은 그대로 다시 쓴다. */
  rest: { best: Record<string, number>; open: number[] }
}

export function emptyProgress(): GardenProgress {
  return {
    v: 2,
    cur: 0,
    best: Array<number | null>(SET_SIZE).fill(null),
    granted: Array<boolean>(SET_SIZE).fill(false),
    legacy: null,
    notice: false,
    rest: { best: {}, open: [] },
  }
}

export function isOpen(p: GardenProgress, i: number): boolean {
  return i >= 0 && i < SET_SIZE && (i === 0 || p.best[i - 1] !== null || p.granted[i])
}

/** 열린 판 가운데 마지막(아직 안 깬 첫 판, 다 깼으면 마지막 판). */
export function frontier(p: GardenProgress): number {
  let i = 0
  while (i < SET_SIZE - 1 && isOpen(p, i + 1)) i++
  return i
}

/** 돌아온 사람인가(시범 없이 저장된 판부터) — 2번 판 이상이 열려 있거나 깬 판이 있으면. 이관한 v1 보유자도 frontier로 여기 든다. */
export function isReturning(p: GardenProgress): boolean {
  return frontier(p) > 0 || p.best.some((b) => b !== null)
}

export function openGarden(p: GardenProgress, i: number): GardenProgress {
  return isOpen(p, i) ? { ...p, cur: i } : p
}

export function clearGarden(p: GardenProgress, i: number, turns: number): { next: GardenProgress; newBest: boolean; prevBest: number | null } {
  const prevBest = p.best[i] ?? null
  const newBest = prevBest === null || turns < prevBest
  const best = [...p.best]
  if (newBest) best[i] = turns
  return { next: { ...p, best }, newBest, prevBest }
}

/** 안내를 봤다(한 번 보이면 끈다 — 새로고침 뒤 0회). */
export function seeNotice(p: GardenProgress): GardenProgress {
  return p.notice ? { ...p, notice: false } : p
}

/** v2 저장 형식: { v: 2, cur: 시드, best: { 시드: 턴 }, open: [이관으로 연 시드], legacy, notice }. */
export function serializeProgress(p: GardenProgress): string {
  const best: Record<string, number> = { ...p.rest.best }
  const open: number[] = [...p.rest.open]
  GARDEN_SET.forEach((g, i) => {
    const b = p.best[i]
    if (b !== null) best[g.seed] = b
    if (p.granted[i]) open.push(g.seed)
  })
  return JSON.stringify({ v: 2, cur: GARDEN_SET[p.cur]?.seed ?? GARDEN_SET[0].seed, best, open, legacy: p.legacy, notice: p.notice })
}

/** i번 판(지금 세트)에서 나올 수 있는 턴 = 최소 ≤ t ≤ 턴 한도(최소 + 2, gardenPuzzleAt). 그 밖은 손으로 바꾼 값이라 버린다(#295 리뷰 ②). */
const okTurns = (i: number, x: unknown): x is number => {
  const min = GARDEN_SET[i].min
  return typeof x === 'number' && Number.isInteger(x) && x >= min && x <= min + 2
}

type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x)

function parseJson(raw: string | null): Obj | null {
  if (!raw) return null
  try {
    const o: unknown = JSON.parse(raw)
    return isObj(o) ? o : null
  } catch {
    return null
  }
}

function parseV2(o: Obj): GardenProgress | null {
  if (o.v !== 2 || !isObj(o.best)) return null
  const p = emptyProgress()
  const index = new Map(GARDEN_SET.map((g, i) => [String(g.seed), i]))
  for (const [seed, t] of Object.entries(o.best)) {
    const i = index.get(seed)
    if (i === undefined) {
      if (typeof t === 'number' && Number.isInteger(t) && t > 0) p.rest.best[seed] = t
    } else if (okTurns(i, t)) p.best[i] = t
  }
  for (const seed of Array.isArray(o.open) ? o.open : []) {
    if (typeof seed !== 'number' || !Number.isInteger(seed)) continue
    const i = index.get(String(seed))
    if (i === undefined) p.rest.open.push(seed)
    else p.granted[i] = true
  }
  const lg = o.legacy
  p.legacy = isObj(lg) && Array.isArray(lg.best) ? { cur: lg.cur, best: lg.best } : null
  p.notice = o.notice === true
  const want = index.get(String(o.cur)) ?? 0
  p.cur = isOpen(p, want) ? want : frontier(p)
  return p
}

/** v1 → v2(새 세트). v1 frontier만큼 앞에서부터 열고, 턴 기록은 null. */
export function migrateV1(v1: NonNullable<ReturnType<typeof parseV1>>): GardenProgress {
  const p = emptyProgress()
  for (let i = 1; i <= v1.frontier && i < SET_SIZE; i++) p.granted[i] = true
  p.cur = Math.min(v1.cur, v1.frontier, SET_SIZE - 1)
  p.legacy = v1.legacy
  p.notice = v1.best.some((b) => b !== null)
  return p
}

/**
 * 저장 값 → 진행. raw = v2 키 값, v1raw = v1 키 값(읽기만). v2가 있으면 v2, 없거나 손상이면 v1에서 이관, 둘 다 없으면 빈 진행.
 * 이상한 칸은 null, 잠긴 판을 가리키는 cur은 열린 마지막 판으로. 던지지 않는다.
 */
export function parseProgress(raw: string | null, v1raw: string | null = null): GardenProgress {
  const o = parseJson(raw)
  const v2 = o ? parseV2(o) : null
  if (v2) return v2
  const v1 = parseV1(v1raw)
  return v1 ? migrateV1(v1) : emptyProgress()
}

/** 저장소에서 읽기(v2 키 + v1 키). */
export function loadSetProgress(storage: Pick<Storage, 'getItem'>, storageKey: string): GardenProgress {
  return parseProgress(storage.getItem(setsKey(storageKey)), storage.getItem(progressKey(storageKey)))
}

/** 저장소에 쓰기 — v2 키에만. v1 키는 건드리지 않는다. */
export function saveSetProgress(storage: Pick<Storage, 'setItem'>, storageKey: string, p: GardenProgress): void {
  storage.setItem(setsKey(storageKey), serializeProgress(p))
}
