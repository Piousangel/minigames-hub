import { describe, expect, it } from 'vitest'
import { gamePages } from '@/lib/games/registry'
import { gameMeta } from '@/lib/games/gameMeta'
import { doneKey, recordDone } from '@/lib/daily/result'
import { DAILY_KEY_SUFFIX as UNBLOCK_SUFFIX } from '@/lib/games/unblock/daily'
import { NEXT_EVENTS, pickNextGames } from './nextGame'
import { withNewFirst } from './nextNew'
import { DAILY_FIRST, FENCE_FIRST, FENCE_FIRST_WINDOW, FIRST_SLOT_HOLD, dailyFirstOrder, dailyHref, pickDailyFirst } from './dailyFirst'

const all = gamePages.map((g) => g.slug)
const TODAY = '2026-12-02'

/** getItem만 있는 가짜 저장소 — 쓰기 시도가 있으면 기록해 둔다(읽기만 검사). */
function store(init: Record<string, string> = {}) {
  const writes: string[] = []
  const s = {
    getItem: (k: string) => (k in init ? init[k] : null),
    setItem: (k: string) => void writes.push(k),
    removeItem: (k: string) => void writes.push(k),
  }
  return { s, writes }
}

const doneAll = (day = TODAY): Record<string, string> => ({
  'best:unblock:daily': JSON.stringify({ date: day, moves: 9 }),
  'best:snake:daily': JSON.stringify({ date: day, score: 4 }),
  [doneKey(day, 'acorn-hop')]: JSON.stringify({ slug: 'acorn-hop', day, primary: { label: 'm', value: 1 }, streak: 1, bloomed: true }),
  [doneKey(day, 'plop-landing')]: JSON.stringify({ slug: 'plop-landing', day, primary: { label: 'p', value: 1 }, streak: 1, bloomed: true }),
  'plop:played': '1',
})

describe('Play next 첫 칸 = 아직 안 한 데일리의 오늘 판 (#392, D-1202-21)', () => {
  it('오답 검사 ①: 데일리를 하나도 안 한 첫 방문자 — 2048에서 첫 칸은 Unblock 오늘 판', () => {
    const { s } = store()
    const p = pickDailyFirst({ current: '2048', storage: s, today: TODAY, all })
    expect(p?.slug).toBe('unblock')
    expect(dailyHref(p!.slug)).toBe('/unblock?ref=next&daily=1')
  })

  it('지금 게임은 첫 칸에 오지 않는다 — Unblock에서는 다음 데일리(Snake)', () => {
    const { s } = store()
    expect(pickDailyFirst({ current: 'unblock', storage: s, today: TODAY, all })?.slug).toBe('snake')
  })

  it('오답 검사 ②: 오늘 판을 끝낸 게임은 건너뛴다(어제 기록은 오늘 안 한 것)', () => {
    const today = store({ 'best:unblock:daily': JSON.stringify({ date: TODAY, moves: 9 }) })
    expect(pickDailyFirst({ current: '2048', storage: today.s, today: TODAY, all })?.slug).toBe('snake')
    const yesterday = store({ 'best:unblock:daily': JSON.stringify({ date: '2026-12-01', moves: 9 }) })
    expect(pickDailyFirst({ current: '2048', storage: yesterday.s, today: TODAY, all })?.slug).toBe('unblock')
  })

  it('오답 검사 ③: 다 끝낸 사람에게는 첫 칸 오늘 판이 없다(null → 기존 추천 그대로)', () => {
    const { s } = store(doneAll())
    for (const cur of all) expect(pickDailyFirst({ current: cur, storage: s, today: TODAY, all })).toBeNull()
  })

  it('망가진 저장값은 안 한 것으로 본다(던지지 않음)', () => {
    const { s } = store({ 'best:unblock:daily': '{oops' })
    expect(pickDailyFirst({ current: '2048', storage: s, today: TODAY, all })?.slug).toBe('unblock')
    const throwing = { getItem: () => { throw new Error('blocked') } }
    expect(() => pickDailyFirst({ current: '2048', storage: throwing, today: TODAY, all })).not.toThrow()
  })

  it('Plop Landing은 처음 온 사람이면 연습 판으로 열리므로(plop:played 없음) 첫 칸 후보가 아니다', () => {
    const rest = doneAll()
    delete rest[doneKey(TODAY, 'plop-landing')]
    delete rest['plop:played']
    expect(pickDailyFirst({ current: '2048', storage: store(rest).s, today: TODAY, all })).toBeNull()
    expect(pickDailyFirst({ current: '2048', storage: store({ ...rest, 'plop:played': '1' }).s, today: TODAY, all })?.slug).toBe('plop-landing')
  })

  it('오답 검사 ④: 말랑 미끄럼길은 FIRST_SLOT_HOLD 해제(D-1203-15 ⑥)로 기본 same·NEW 첫 칸 후보에 포함되고, 명시적 hold 메커니즘은 그대로 동작한다', () => {
    expect(FIRST_SLOT_HOLD.has('slime-slide')).toBe(false)
    expect(DAILY_FIRST.map((d) => d.slug)).not.toContain('slime-slide')
    // 기본 FIRST_SLOT_HOLD에서 말랑은 퍼즐 NEW 첫 칸 후보에 정상 포함된다
    const releasedInput = { current: 'sudoku', all, exclude: ['fence-garden'], run: 1 }
    expect(withNewFirst(pickNextGames(releasedInput), releasedInput, ['fence-garden', 'slime-slide']).same?.slug).toBe('slime-slide')
    // 명시적 hold 메커니즘: hold에 지정된 게임은 today·same·NEW 첫 칸에서 제외된다
    expect(pickDailyFirst({ current: '2048', storage: store().s, today: TODAY, all, hold: new Set(['unblock']) })?.slug).toBe('snake')
    const hold = new Set(['slime-slide'])
    for (const cur of all) {
      for (let run = 1; run <= 6; run++) {
        const input = { current: cur, all, exclude: ['fence-garden'], run, hold }
        const picks = withNewFirst(pickNextGames(input), input, ['fence-garden', 'slime-slide'])
        expect(picks.same?.slug).not.toBe('slime-slide')
      }
    }
  })

  it('오답 검사 ⑤: 저장소는 읽기만 — 쓰기·지우기 0회', () => {
    for (const init of [{}, doneAll(), doneAll('2026-12-01')]) {
      const { s, writes } = store(init)
      for (const cur of all) pickDailyFirst({ current: cur, storage: s, today: TODAY, all })
      expect(writes).toEqual([])
    }
  })

  it('후보는 모두 실제 데일리 게임이고, 읽는 키는 게임이 쓰는 키와 같다', () => {
    for (const d of DAILY_FIRST) {
      expect(all).toContain(d.slug)
      expect(gameMeta[d.slug]?.daily).toBe(true)
    }
    expect(`best:unblock:${UNBLOCK_SUFFIX}`).toBe('best:unblock:daily')
  })

  it('계측: next_daily가 next_* 이벤트 목록 안(20자 이하)', () => {
    expect(NEXT_EVENTS).toContain('next_daily')
  })

  it('#388 Sprout Sums: dailySince(12-05) 전에는 후보 밖, 그 뒤엔 앞 데일리를 다 했을 때 첫 칸 · 끝낸 날(done)만 빠진다', () => {
    const before = store(doneAll('2026-12-04'))
    expect(pickDailyFirst({ current: '2048', storage: before.s, today: '2026-12-04', all })).toBeNull()
    const day = '2026-12-05'
    const on = store(doneAll(day))
    expect(pickDailyFirst({ current: '2048', storage: on.s, today: day, all })?.slug).toBe('sprout-sums')
    const playing = store({ ...doneAll(day), 'sprout-sums:daily:v1': JSON.stringify({ date: day, found: [], tries: ['w'], done: false, won: false, startMs: 1, endMs: null }) })
    expect(pickDailyFirst({ current: '2048', storage: playing.s, today: day, all })?.slug).toBe('sprout-sums')
    const finished = store({ ...doneAll(day), 'sprout-sums:daily:v1': JSON.stringify({ date: day, found: [], tries: ['w', 'w', 'w'], done: true, won: false, startMs: 1, endMs: 2 }) })
    expect(pickDailyFirst({ current: '2048', storage: finished.s, today: day, all })).toBeNull()
    for (const x of [before, on, playing, finished]) expect(x.writes).toEqual([])
    // 공개 경로가 데일리 링크를 그대로 연다(?daily=1은 무시돼도 오늘 판)
    expect(dailyHref('sprout-sums')).toBe('/sprout-sums?ref=next&daily=1')
    expect(gameMeta['sprout-sums']?.dailySince).toBe('2026-12-05')
  })

  it('#704 Falling Blocks: dailySince(12-19) 전에는 후보 밖, 12-19부터 앞 5개를 다 끝낸 사람에게 첫 칸 · 끝낸 날(garden:done)만 빠진다', () => {
    const sproutDone = (day: string) => ({ 'sprout-sums:daily:v1': JSON.stringify({ date: day, found: [], tries: ['w'], done: true, won: true, startMs: 1, endMs: 2 }) })
    // 카드 593: 12-19~01-01에는 꽃담이 맨 앞 후보 — 꽃담 오늘 판을 끝낸 사람으로 두어 이 테스트는 기존 순서만 본다(기간 동작은 아래 카드 593 묶음)
    const fenceDone = (day: string) => ({ [doneKey(day, 'fence-garden')]: JSON.stringify({ slug: 'fence-garden', day, primary: { label: 'gardens fenced', value: 1 }, streak: 1, bloomed: true }) })
    const front5 = (day: string) => ({ ...doneAll(day), ...sproutDone(day), ...fenceDone(day) })
    // 오답 검사: 12-18(UTC) 시계 — 앞 5개를 다 끝냈어도 tetris가 끼어들면 실패(지난 날 첫 칸이 바뀜)
    const before = store(front5('2026-12-18'))
    for (const cur of all) expect(pickDailyFirst({ current: cur, storage: before.s, today: '2026-12-18', all })?.slug, cur).not.toBe('tetris')
    expect(pickDailyFirst({ current: '2048', storage: before.s, today: '2026-12-18', all })).toBeNull()
    // 12-18까지 아무 기록 없는 사람의 첫 칸은 그대로 unblock(기존 5개 순서 유지)
    expect(pickDailyFirst({ current: '2048', storage: store().s, today: '2026-12-18', all })?.slug).toBe('unblock')
    const day = '2026-12-19'
    expect(pickDailyFirst({ current: '2048', storage: store(fenceDone(day)).s, today: day, all })?.slug).toBe('unblock')
    const on = store(front5(day))
    const pick = pickDailyFirst({ current: '2048', storage: on.s, today: day, all })
    expect(pick).toEqual({ slug: 'tetris', reason: 'Today’s blocks', original: false })
    expect(dailyHref('tetris')).toBe('/tetris?ref=next&daily=1')
    // 지금 게임이 tetris면 오지 않는다
    expect(pickDailyFirst({ current: 'tetris', storage: on.s, today: day, all })).toBeNull()
    // 어제 끝낸 기록은 오늘 안 한 것, 오늘 끝낸 기록(B1이 쓰는 garden:done:<UTC>:tetris)이면 빠진다
    const doneRec = (d: string) => JSON.stringify({ slug: 'tetris', day: d, primary: { label: 'lines', value: 3 }, secondary: { label: 'points', value: '400' }, streak: 1, bloomed: true })
    const yesterday = store({ ...front5(day), [doneKey('2026-12-18', 'tetris')]: doneRec('2026-12-18') })
    expect(pickDailyFirst({ current: '2048', storage: yesterday.s, today: day, all })?.slug).toBe('tetris')
    const finished = store({ ...front5(day), [doneKey(day, 'tetris')]: doneRec(day) })
    expect(pickDailyFirst({ current: '2048', storage: finished.s, today: day, all })).toBeNull()
    for (const x of [before, on, yesterday, finished]) expect(x.writes).toEqual([])
    // 맨 끝 = 기존 5개 순서 diff 0
    expect(DAILY_FIRST.map((d) => d.slug)).toEqual(['unblock', 'snake', 'acorn-hop', 'plop-landing', 'sprout-sums', 'tetris'])
    expect(DAILY_FIRST.at(-1)?.from).toBe(gameMeta.tetris?.dailySince)
    expect(gameMeta.tetris?.dailySince).toBe('2026-12-19')
  })

  it('#704 Falling Blocks: 읽는 키 = 게임이 쓰는 키(daily/result.ts doneKey, DAILY_SLUG)', async () => {
    const { DAILY_SLUG, DAILY_LABEL } = await import('./tetris/daily')
    expect(DAILY_SLUG).toBe('tetris')
    const entry = DAILY_FIRST.find((d) => d.slug === DAILY_SLUG)
    expect(entry?.label).toBe(DAILY_LABEL)
    expect(doneKey('2026-12-19', DAILY_SLUG)).toBe('garden:done:2026-12-19:tetris')
  })
})

describe('카드 593: 꽃담 정원 기간 한정 첫 칸(12-19~01-01, today = UTC 날짜)', () => {
  const OUT = ['2026-12-02', '2026-12-18', '2027-01-02', '2027-03-01']
  const IN = ['2026-12-19', '2026-12-25', '2027-01-01']
  const fenceRec = (d: string) => JSON.stringify({ slug: 'fence-garden', day: d, primary: { label: 'gardens fenced', value: 1 }, streak: 1, bloomed: true })
  const sproutDone = (d: string) => ({ 'sprout-sums:daily:v1': JSON.stringify({ date: d, found: [], tries: ['w'], done: true, won: true, startMs: 1, endMs: 2 }) })
  const blocksDone = (d: string) => ({ [doneKey(d, 'tetris')]: JSON.stringify({ slug: 'tetris', day: d, primary: { label: 'lines', value: 3 }, streak: 1, bloomed: true }) })
  /** 기존 6개(꽃담 밖)를 그날 다 끝낸 저장값 */
  const front6 = (d: string) => ({ ...doneAll(d), ...sproutDone(d), ...blocksDone(d) })

  it('오답 검사: 12-18이면 꽃담이 앞에 오지 않고(지금 순서 그대로), 12-19면 맨 앞, 01-01까지 맨 앞, 01-02면 다시 지금 순서', () => {
    expect(FENCE_FIRST_WINDOW).toEqual({ from: '2026-12-19', until: '2027-01-01' })
    expect(dailyFirstOrder('2026-12-18')).toBe(DAILY_FIRST)
    for (const d of IN) expect(dailyFirstOrder(d).map((e) => e.slug), d).toEqual(['fence-garden', ...DAILY_FIRST.map((e) => e.slug)])
    expect(dailyFirstOrder('2027-01-02')).toBe(DAILY_FIRST)
    // 처음 온 사람(기록 0)의 첫 칸
    const fresh = (d: string) => pickDailyFirst({ current: '2048', storage: store().s, today: d, all })
    expect(fresh('2026-12-18')?.slug).toBe('unblock')
    expect(fresh('2026-12-19')).toEqual({ slug: 'fence-garden', reason: 'Daily garden', original: true })
    expect(fresh('2027-01-01')?.slug).toBe('fence-garden')
    expect(fresh('2027-01-02')?.slug).toBe('unblock')
  })

  it('기간 밖 diff 0: 후보 목록이 DAILY_FIRST 그 자체이고, 어떤 저장 상태·지금 게임에서도 꽃담을 고르지 않는다', () => {
    for (const d of OUT) {
      expect(dailyFirstOrder(d), d).toBe(DAILY_FIRST)
      for (const init of [{}, doneAll(d), front6(d), { ...front6(d), [doneKey(d, 'fence-garden')]: fenceRec(d) }]) {
        const { s, writes } = store(init)
        for (const cur of all) expect(pickDailyFirst({ current: cur, storage: s, today: d, all })?.slug, `${d} ${cur}`).not.toBe('fence-garden')
        expect(writes).toEqual([])
      }
      // 6개를 다 끝낸 사람은 예전처럼 오늘 판 없음(null → 기존 2장)
      expect(pickDailyFirst({ current: '2048', storage: store(front6(d)).s, today: d, all }), d).toBeNull()
    }
  })

  it('기간 안: 꽃담 오늘 판을 끝냈으면(garden:done 오늘) 빠지고 지금 순서(unblock), 어제 기록은 안 한 것, 꽃담 화면에서는 자기 제외, 쓰기 0', () => {
    const d = '2026-12-20'
    const today = store({ [doneKey(d, 'fence-garden')]: fenceRec(d) })
    expect(pickDailyFirst({ current: '2048', storage: today.s, today: d, all })?.slug).toBe('unblock')
    const yesterday = store({ [doneKey('2026-12-19', 'fence-garden')]: fenceRec('2026-12-19') })
    expect(pickDailyFirst({ current: '2048', storage: yesterday.s, today: d, all })?.slug).toBe('fence-garden')
    expect(pickDailyFirst({ current: 'fence-garden', storage: store().s, today: d, all })?.slug).toBe('unblock')
    // 다른 6개를 다 끝냈어도 꽃담을 안 했으면 꽃담
    const rest = store(front6(d))
    expect(pickDailyFirst({ current: '2048', storage: rest.s, today: d, all })?.slug).toBe('fence-garden')
    const all7 = store({ ...front6(d), [doneKey(d, 'fence-garden')]: fenceRec(d) })
    expect(pickDailyFirst({ current: '2048', storage: all7.s, today: d, all })).toBeNull()
    for (const x of [today, yesterday, rest, all7]) expect(x.writes).toEqual([])
  })

  it('라벨은 Unblock(Today’s garden)과 겹치지 않고 게임 안 이름(Daily garden #N)과 같은 말, 링크는 오늘 판 직행(?daily=1)', () => {
    const labels = dailyFirstOrder('2026-12-19').map((e) => e.label)
    expect(new Set(labels).size).toBe(labels.length)
    expect(FENCE_FIRST.label).toBe('Daily garden')
    expect(DAILY_FIRST.find((e) => e.slug === 'unblock')?.label).toBe('Today’s garden')
    expect(dailyHref('fence-garden')).toBe('/fence-garden?ref=next&daily=1')
    expect(gameMeta['fence-garden']?.daily).toBe(true)
    expect(all).toContain('fence-garden')
    expect(FIRST_SLOT_HOLD.has('fence-garden')).toBe(false)
  })

  it('읽는 키 = 게임이 쓰는 키: 오늘의 정원 한 판 끝 기록(recordDone)을 done이 읽는다', () => {
    const mem = new Map<string, string>()
    const s = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) }
    expect(FENCE_FIRST.done(s, '2026-12-21')).toBe(false)
    recordDone(s, { slug: 'fence-garden', day: '2026-12-21', primary: { label: 'gardens fenced', value: 0 } })
    expect(FENCE_FIRST.done(s, '2026-12-21')).toBe(true)
    expect(FENCE_FIRST.done(s, '2026-12-22')).toBe(false)
  })
})
