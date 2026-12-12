import { afterEach, describe, expect, it, vi } from 'vitest'
import { DAILY_SEEDS } from './dailyPool'
import { GARDEN_SET } from './garden'
import { FENCE_SET_SEEDS } from './generator'
import {
  V1_MINS,
  V1_SEEDS,
  clearGarden,
  emptyProgress,
  frontier,
  isOpen,
  isReturning,
  loadSetProgress,
  openGarden,
  parseProgress,
  parseV1,
  progressKey,
  saveSetProgress,
  seeNotice,
  serializeProgress,
  setsKey,
} from './progress'

const KEY = 'best:fence-garden'
const nulls = (n: number) => Array<null>(n).fill(null)

/** 저장소 흉내(Map) + 쓰기 기록 — v1 키에 한 번도 쓰지 않았는지 본다. */
function memStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init))
  const writes: string[] = []
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      writes.push(k)
      m.set(k, v)
    },
    writes,
    m,
  }
}

/**
 * 되돌린 v1 코드(#289~#371 main의 parseProgress 그대로 — 옛 세트라 GARDEN_SET[i].min = V1_MINS[i]). 오답 검사 (c):
 * 이 PR을 되돌리면 이 판독기가 `:set`을 읽는다. 이관이 그 키를 건드리면 여기서 결과가 달라진다.
 */
function revertedV1Read(raw: string | null): { v: 1; cur: number; best: (number | null)[] } {
  const empty = { v: 1 as const, cur: 0, best: nulls(12) as (number | null)[] }
  if (!raw) return empty
  let o: unknown
  try {
    o = JSON.parse(raw)
  } catch {
    return empty
  }
  if (!o || typeof o !== 'object' || (o as { v?: unknown }).v !== 1 || !Array.isArray((o as { best?: unknown }).best)) return empty
  const src = (o as { best: unknown[] }).best
  const ok = (i: number, x: unknown): x is number => typeof x === 'number' && Number.isInteger(x) && x >= V1_MINS[i] && x <= V1_MINS[i] + 2
  const best = Array.from({ length: 12 }, (_, i) => (ok(i, src[i]) ? src[i] : null))
  const open = (i: number) => i >= 0 && i < 12 && (i === 0 || best[i - 1] !== null)
  let f = 0
  while (f < 11 && open(f + 1)) f++
  const cur = (o as { cur?: unknown }).cur
  const want = typeof cur === 'number' && Number.isInteger(cur) ? Math.max(0, cur) : 0
  return { v: 1, cur: open(want) ? want : f, best }
}

describe('꽃담 정원 진행 저장 v2(#372, D-1202-24 ②)', () => {
  it('저장 키: v2 = best:<slug>:sets(새 키), v1 = best:<slug>:set(읽기만) — 기존 규칙 `${storageKey}:…`, 다른 게임 키와 겹치지 않음', () => {
    expect(setsKey(KEY)).toBe('best:fence-garden:sets')
    expect(progressKey(KEY)).toBe('best:fence-garden:set')
  })

  it('빈 진행: 1번 판, 최고 기록 12칸 모두 없음, 1번 판만 열림, 돌아온 사람 아님, 안내 없음', () => {
    const p = emptyProgress()
    expect(p).toEqual({ v: 2, cur: 0, best: nulls(12), granted: Array(12).fill(false), legacy: null, notice: false, rest: { best: {}, open: [] } })
    expect(isOpen(p, 0)).toBe(true)
    expect(isOpen(p, 1)).toBe(false)
    expect(isReturning(p)).toBe(false)
  })

  it('판을 깨면 최고 기록(적은 턴)이 남고 다음 판이 열린다, 더 많은 턴은 최고를 바꾸지 않는다', () => {
    let r = clearGarden(emptyProgress(), 0, 4)
    expect(r).toMatchObject({ newBest: true, prevBest: null })
    expect(r.next.best[0]).toBe(4)
    expect(isOpen(r.next, 1)).toBe(true)
    expect(isReturning(r.next)).toBe(true)
    r = clearGarden(r.next, 0, 5)
    expect(r).toMatchObject({ newBest: false, prevBest: 4 })
    expect(r.next.best[0]).toBe(4)
    r = clearGarden(r.next, 0, 3)
    expect(r).toMatchObject({ newBest: true, prevBest: 4 })
    expect(r.next.best[0]).toBe(3)
  })

  it('열린 판만 열 수 있다(잠긴 판을 열려 하면 그대로)', () => {
    const p = emptyProgress()
    expect(openGarden(p, 2)).toBe(p)
    const q = clearGarden(p, 0, 3).next
    expect(openGarden(q, 1).cur).toBe(1)
  })

  it('직렬화 → 복원 왕복이 같다', () => {
    const p = openGarden(clearGarden(emptyProgress(), 0, 3).next, 1)
    expect(parseProgress(serializeProgress(p))).toEqual(p)
  })

  it('판별 기록·지금 판은 시드에 묶여 저장된다(판 번호 아님 — #325는 시드만 덧붙인다)', () => {
    const p = openGarden(clearGarden(clearGarden(emptyProgress(), 0, 3).next, 1, 5).next, 2)
    expect(JSON.parse(serializeProgress(p))).toEqual({
      v: 2,
      cur: GARDEN_SET[2].seed,
      best: { [GARDEN_SET[0].seed]: 3, [GARDEN_SET[1].seed]: 5 },
      open: [],
      legacy: null,
      notice: false,
    })
  })

  it('지금 세트 밖 시드의 기록·열림(다른 버전이 쓴 값)은 읽은 그대로 다시 쓴다 — 되돌려도 손실 0', () => {
    const raw = JSON.stringify({ v: 2, cur: GARDEN_SET[0].seed, best: { [GARDEN_SET[0].seed]: 3, 99001: 4 }, open: [99002], legacy: null, notice: false })
    const p = parseProgress(raw)
    expect(p.best[0]).toBe(3)
    expect(p.rest).toEqual({ best: { 99001: 4 }, open: [99002] })
    expect(JSON.parse(serializeProgress(clearGarden(p, 1, 3).next))).toMatchObject({ best: { 99001: 4 }, open: [99002] })
  })

  it('손상·다른 형식·범위 밖 값은 빈 진행 또는 안전한 값으로 복원(던지지 않음)', () => {
    expect(parseProgress(null)).toEqual(emptyProgress())
    expect(parseProgress('{broken')).toEqual(emptyProgress())
    expect(parseProgress('42')).toEqual(emptyProgress())
    expect(parseProgress(JSON.stringify({ v: 3, cur: 3, best: {} }))).toEqual(emptyProgress())
    expect(parseProgress(JSON.stringify({ v: 2, cur: 3, best: [] }))).toEqual(emptyProgress())
    // 이상한 값(0·음수·소수·문자)은 버린다
    const s = GARDEN_SET.map((g) => g.seed)
    const p = parseProgress(JSON.stringify({ v: 2, cur: s[1], best: { [s[0]]: 3, [s[1]]: 0, [s[2]]: -1, [s[3]]: 2.5, [s[4]]: 'x' }, open: ['y', 1.5] }))
    expect(p.best).toEqual([3, ...nulls(11)])
    expect(p.granted).toEqual(Array(12).fill(false))
    expect(p.cur).toBe(1)
    // 잠긴 판을 가리키는 cur은 열린 마지막 판으로 당긴다, 모르는 시드는 1번 판
    expect(parseProgress(JSON.stringify({ v: 2, cur: s[9], best: { [s[0]]: 3 } })).cur).toBe(1)
    expect(parseProgress(JSON.stringify({ v: 2, cur: 141, best: {} })).cur).toBe(0)
    expect(parseProgress(JSON.stringify({ v: 2, cur: s[11], best: Object.fromEntries(s.map((x, i) => [x, GARDEN_SET[i].min])) })).cur).toBe(11)
  })

  // #295 리뷰 ② 지적 3: 저장 턴은 그 판에서 나올 수 있는 값(min ≤ t ≤ 턴 한도 min+2)만 복원한다.
  it('판별 최고 턴은 min ≤ t ≤ min+2만 복원(최소보다 적거나 한도보다 많으면 null — New best가 영영 안 뜨는 판 방지)', () => {
    const t = [2, 3, 5, 6, 3, 3, 3, 4, 6, 7, 99, 1]
    const p = parseProgress(JSON.stringify({ v: 2, cur: GARDEN_SET[0].seed, best: Object.fromEntries(GARDEN_SET.map((g, i) => [g.seed, t[i]])) }))
    // 1번(min 3) 2→null · 2번 3 · 3번 5 · 4번 6→null · 5·6번 3 · 7번(min 4) 3→null · 8번 4 · 9번 6 · 10번 7→null · 11번 99→null · 12번 1→null
    expect(GARDEN_SET.map((g) => g.min)).toEqual([3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4])
    expect(p.best).toEqual([null, 3, 5, null, 3, 3, null, 4, 6, null, null, null])
  })
})

describe('꽃담 정원 v1 → v2 이관(#372 오답 검사 · D-1202-24 ② (a)(b)(c))', () => {
  afterEach(() => {
    vi.doUnmock('./garden')
    vi.resetModules()
  })

  it('세트가 바뀌었다: 옛 세트 V1_SEEDS·V1_MINS는 고정 상수, 새 FENCE_SET_SEEDS와 시드 겹침 0 · 데일리 풀과 겹침 0', () => {
    expect([...V1_SEEDS]).toEqual([141, 88, 55, 66, 122, 145, 152, 91, 164, 155, 52, 144])
    expect([...V1_MINS]).toEqual([3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4])
    expect(FENCE_SET_SEEDS.filter((s) => (V1_SEEDS as readonly number[]).includes(s))).toEqual([])
    expect(FENCE_SET_SEEDS.filter((s) => DAILY_SEEDS.includes(s))).toEqual([])
  })

  it('#372 오답 검사: v1 {v:1,cur:4,best:[3,3,3,3,null…]} → 새 세트 1~5번 열림(4판 깸 + 다음 판)·턴 기록 모두 null·legacy에 원본 그대로, v2를 다시 쓰고 읽어도 같음', () => {
    const v1 = { v: 1, cur: 4, best: [3, 3, 3, 3, ...nulls(8)] }
    const p = parseProgress(null, JSON.stringify(v1))
    expect([...Array(12).keys()].map((i) => isOpen(p, i))).toEqual([true, true, true, true, true, ...Array(7).fill(false)])
    expect(frontier(p)).toBe(4)
    expect(p.cur).toBe(4)
    expect(p.best).toEqual(nulls(12))
    expect(p.legacy).toEqual({ cur: v1.cur, best: v1.best })
    expect(p.notice).toBe(true)
    expect(isReturning(p)).toBe(true)
    const again = parseProgress(serializeProgress(p), JSON.stringify(v1))
    expect(again).toEqual(p)
    expect(parseProgress(serializeProgress(again))).toEqual(p) // v1 없이 v2만으로도 같음
  })

  it('(a) 옛 기록 턴이 판 한도 밖(손으로 바꾼 값 등)인 v1에서도 열린 판 수가 줄지 않는다 — frontier는 okTurns 전 원본에서 센다', () => {
    const v1 = { v: 1, cur: 3, best: [9, 7, 2, ...nulls(9)] } // V1 한도(min+2) 밖 · 최소 미만
    expect(revertedV1Read(JSON.stringify(v1)).cur).toBe(0) // 옛 판독기는 이 값을 0판 깸으로 본다
    const p = parseProgress(null, JSON.stringify(v1))
    expect(frontier(p)).toBe(3)
    expect(p.cur).toBe(3)
    expect(p.best).toEqual(nulls(12))
    // 12판 다 깬 v1 → 새 세트 12판 모두 열림, 마지막 판에서 시작
    const all = parseProgress(null, JSON.stringify({ v: 1, cur: 11, best: [...V1_MINS] }))
    expect(frontier(all)).toBe(11)
    expect([...Array(12).keys()].every((i) => isOpen(all, i))).toBe(true)
    expect(all.cur).toBe(11)
  })

  it('(b) v1 판독은 살아 있는 GARDEN_SET이 아니라 V1_MINS — 새 세트 최소 턴이 달라도 v1 기록 사용자는 돌아온 사람·안내 대상(데일리 링크 시범 생략, okTurns null 0)', async () => {
    vi.resetModules()
    vi.doMock('./garden', async (orig) => {
      const real = await orig<typeof import('./garden')>()
      return { ...real, GARDEN_SET: real.GARDEN_SET.map((g) => ({ ...g, min: 9 })) } // 새 세트 최소 턴을 전부 9로 바꾼 가짜
    })
    const m = await import('./progress')
    const v1 = JSON.stringify({ v: 1, cur: 1, best: [3, ...nulls(11)] })
    expect(m.parseV1(v1)!.best).toEqual([3, ...nulls(11)]) // GARDEN_SET이었다면 3 < 9라 null
    const p = m.parseProgress(null, v1)
    expect(m.frontier(p)).toBe(1)
    expect(m.isReturning(p)).toBe(true)
    expect(p.notice).toBe(true)
  })

  it('(c) 이관·판 깸·저장을 거쳐도 v1 키 값은 바이트까지 그대로, 쓰기는 :sets에만 — 되돌린 v1 코드가 v1 키를 그대로 읽는다', () => {
    const v1raw = JSON.stringify({ v: 1, cur: 7, best: [3, 4, 3, 3, 5, 3, 4, ...nulls(5)] })
    const before = revertedV1Read(v1raw)
    const st = memStorage({ [progressKey(KEY)]: v1raw })
    let p = loadSetProgress(st, KEY)
    expect(frontier(p)).toBe(7)
    p = seeNotice(clearGarden(openGarden(p, 2), 2, 3).next)
    saveSetProgress(st, KEY, p)
    p = clearGarden(loadSetProgress(st, KEY), 7, 4).next
    saveSetProgress(st, KEY, p)
    expect(st.writes).toEqual([setsKey(KEY), setsKey(KEY)])
    expect(st.getItem(progressKey(KEY))).toBe(v1raw)
    expect(revertedV1Read(st.getItem(progressKey(KEY)))).toEqual(before)
    // 다시 읽으면 v2가 이긴다(v1에서 다시 이관하지 않음): 새 기록 2개, 8번 판 깸으로 9번까지 열림, 안내는 꺼진 채
    const back = loadSetProgress(st, KEY)
    expect(back.best.filter((b) => b !== null)).toEqual([3, 4])
    expect(frontier(back)).toBe(8)
    expect(back.notice).toBe(false)
    // 옛 판독기는 v2 값을 빈 진행으로 읽는다 — 그래서 v2를 v1 키에 쓰면 안 된다(D-1202-24 근거 ②)
    expect(revertedV1Read(st.getItem(setsKey(KEY)))).toEqual({ v: 1, cur: 0, best: nulls(12) })
  })

  it("'새 정원 12판' 안내: 빈 저장소 0 · 깬 판 없는 v1 0 · 깬 판 있는 v1 1회 — 보면 v2 값 안에서 꺼지고(새 키 0) 다시 읽어도 꺼진 채", () => {
    expect(loadSetProgress(memStorage(), KEY).notice).toBe(false)
    expect(parseProgress(null, JSON.stringify({ v: 1, cur: 0, best: nulls(12) })).notice).toBe(false)
    const st = memStorage({ [progressKey(KEY)]: JSON.stringify({ v: 1, cur: 1, best: [3, ...nulls(11)] }) })
    const p = loadSetProgress(st, KEY)
    expect(p.notice).toBe(true)
    expect(loadSetProgress(st, KEY).notice).toBe(true) // 아직 안 썼으면(안 봤으면) 다시 이관해도 같은 값
    saveSetProgress(st, KEY, seeNotice(p))
    expect(loadSetProgress(st, KEY).notice).toBe(false)
    expect([...st.m.keys()].sort()).toEqual([progressKey(KEY), setsKey(KEY)])
  })

  it('v1 판독(parseV1): v1 형식이 아니면 null, 이상한 칸은 null, frontier·cur은 원본에서', () => {
    expect(parseV1(null)).toBeNull()
    expect(parseV1('{broken')).toBeNull()
    expect(parseV1(JSON.stringify({ v: 2, cur: 0, best: {} }))).toBeNull()
    const r = parseV1(JSON.stringify({ v: 1, cur: 9, best: [3, 0, -1, 2.5, 'x'] }))!
    expect(r.best).toEqual([3, ...nulls(11)])
    expect(r.frontier).toBe(1)
    expect(r.cur).toBe(1)
    expect(r.legacy).toEqual({ cur: 9, best: [3, 0, -1, 2.5, 'x'] })
  })
})
