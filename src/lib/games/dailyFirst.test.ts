import { describe, expect, it } from 'vitest'
import { gamePages } from '@/lib/games/registry'
import { gameMeta } from '@/lib/games/gameMeta'
import { doneKey } from '@/lib/daily/result'
import { DAILY_KEY_SUFFIX as UNBLOCK_SUFFIX } from '@/lib/games/unblock/daily'
import { NEXT_EVENTS, pickNextGames } from './nextGame'
import { withNewFirst } from './nextNew'
import { DAILY_FIRST, FIRST_SLOT_HOLD, dailyHref, pickDailyFirst } from './dailyFirst'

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

  it('오답 검사 ④: 말랑 미끄럼길은 첫 칸 후보에도, 기존 추천의 첫 칸(same·NEW 우선)에도 오지 않는다', () => {
    expect(FIRST_SLOT_HOLD.has('slime-slide')).toBe(true)
    expect(DAILY_FIRST.map((d) => d.slug)).not.toContain('slime-slide')
    // 말랑의 하루 기록이 없는(=안 한) 사람에게도 말랑을 고르지 않는다
    for (const cur of all) {
      expect(pickDailyFirst({ current: cur, storage: store().s, today: TODAY, all })?.slug).not.toBe('slime-slide')
      for (let run = 1; run <= 6; run++) {
        const input = { current: cur, all, exclude: ['fence-garden'], run }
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
    const front5 = (day: string) => ({ ...doneAll(day), ...sproutDone(day) })
    // 오답 검사: 12-18(UTC) 시계 — 앞 5개를 다 끝냈어도 tetris가 끼어들면 실패(지난 날 첫 칸이 바뀜)
    const before = store(front5('2026-12-18'))
    for (const cur of all) expect(pickDailyFirst({ current: cur, storage: before.s, today: '2026-12-18', all })?.slug, cur).not.toBe('tetris')
    expect(pickDailyFirst({ current: '2048', storage: before.s, today: '2026-12-18', all })).toBeNull()
    // 12-18까지 아무 기록 없는 사람의 첫 칸은 그대로 unblock(기존 5개 순서 유지)
    expect(pickDailyFirst({ current: '2048', storage: store().s, today: '2026-12-18', all })?.slug).toBe('unblock')
    const day = '2026-12-19'
    expect(pickDailyFirst({ current: '2048', storage: store().s, today: day, all })?.slug).toBe('unblock')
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
