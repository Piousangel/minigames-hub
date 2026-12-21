// 병합 오답 검사(#418): 줄어듦 0 · 멱등 · 로컬 키 보존 · 미래 날짜 거부 · 반례(PC 30일 + 폰 첫날 = 31) · '없음'(0·MAX_SAFE_INTEGER) 처리.
// property 테스트는 고정 시드 PRNG(mulberry32)로 수천 쌍을 만든다 — 실패하면 시드와 입력이 메시지에 남는다.
import { describe, expect, it } from 'vitest'
import { bumpStreak, currentStreak, nextDayUTC, type DailyStreak } from '@/lib/dailyStreak'
import { mulberry32 } from '@/lib/today'
import { isNoRecord, mergeItems, replaySiteStreak, type Items } from './merge'
import { registeredRule } from './mergeRules'

const TODAY = '2026-12-03'
const day = (n: number) => new Date(Date.parse(TODAY + 'T00:00:00Z') - n * 86_400_000).toISOString().slice(0, 10)

/** 방문 날짜 집합 → 그 기기가 실제로 쌓았을 quest 키와 site:streak(bumpStreak 그대로). */
function device(dates: string[]): Items {
  const items: Items = {}
  let s: DailyStreak | undefined
  for (const d of [...dates].sort()) {
    items[`quest:${d}`] = JSON.stringify(['snake'])
    s = bumpStreak(s, d)
  }
  if (s) items['site:streak'] = JSON.stringify(s)
  return items
}
const streakOf = (items: Items) => JSON.parse(items['site:streak']) as DailyStreak

describe('반례: 연속 기록', () => {
  it('PC 11-01~11-30(30일) + 폰 12-01 첫날 → 31 (늦은 쪽 채택이면 1)', () => {
    const pcDates: string[] = []
    for (let d = '2026-11-01'; d <= '2026-11-30'; d = nextDayUTC(d)) pcDates.push(d)
    const pc = device(pcDates)
    const phone = device(['2026-12-01'])
    expect(streakOf(pc).streak).toBe(30)
    expect(streakOf(phone).streak).toBe(1)
    const onPhone = mergeItems(phone, pc, '2026-12-01')
    const onPc = mergeItems(pc, phone, '2026-12-01')
    expect(streakOf(onPhone)).toMatchObject({ lastDate: '2026-12-01', streak: 31 })
    expect(streakOf(onPc)).toMatchObject({ lastDate: '2026-12-01', streak: 31 })
    expect(streakOf(onPhone).maxStreak).toBeGreaterThanOrEqual(31)
  })

  it('quest 이력이 짧은 옛 연속(100일, quest는 마지막 3일만)도 깎지 않는다 → 101', () => {
    const pc: Items = {
      'site:streak': JSON.stringify({ lastDate: day(1), streak: 100, freezes: 2, maxStreak: 100 }),
      [`quest:${day(3)}`]: '["snake"]',
      [`quest:${day(2)}`]: '["snake"]',
      [`quest:${day(1)}`]: '["snake"]',
    }
    const phone = device([day(0)])
    expect(streakOf(mergeItems(phone, pc, TODAY)).streak).toBe(101)
  })

  it('replaySiteStreak: 날짜가 끊기면 1부터(합집합이 없는 연속을 만들지 않는다)', () => {
    const r = replaySiteStreak([day(5), day(0)], [])
    expect(r?.streak).toBe(1)
  })
})

describe('property: 2기기 연속', () => {
  it('3,000쌍: 결과 현재 연속 ≥ 두 기기 현재 연속, maxStreak ≥ 둘, 멱등, 교환해도 같은 연속', () => {
    const rng = mulberry32(418)
    for (let i = 0; i < 3000; i++) {
      const pick = () => {
        const out: string[] = []
        const span = 1 + Math.floor(rng() * 60)
        for (let n = 0; n < span; n++) if (rng() < 0.75) out.push(day(n))
        return out
      }
      const a = device(pick())
      const b = device(pick())
      const m = mergeItems(a, b, TODAY)
      const ctx = JSON.stringify({ i, a: a['site:streak'], b: b['site:streak'] })
      if (!m['site:streak']) {
        expect(a['site:streak'] ?? b['site:streak'], ctx).toBeUndefined()
        continue
      }
      const s = streakOf(m)
      for (const x of [a, b]) {
        if (!x['site:streak']) continue
        const xs = streakOf(x)
        expect(currentStreak(s, TODAY), ctx).toBeGreaterThanOrEqual(currentStreak(xs, TODAY))
        expect(s.maxStreak ?? 0, ctx).toBeGreaterThanOrEqual(Math.max(xs.maxStreak ?? 0, xs.streak))
      }
      expect(mergeItems(m, b, TODAY), ctx).toEqual(m) // 멱등
      expect(mergeItems(m, a, TODAY), ctx).toEqual(m)
      expect(streakOf(mergeItems(b, a, TODAY)).streak, ctx).toBe(s.streak) // 교환
    }
  })
})

describe('property: 기록 키는 줄어들지 않고 멱등', () => {
  const rng = mulberry32(1203)
  const r = (n: number) => Math.floor(rng() * n)
  const maybe = (v: () => string) => (rng() < 0.2 ? undefined : v())
  const gens: [string, () => string | undefined, (a: string, b: string, m: string) => void][] = [
    ['best:snake', () => maybe(() => String(r(500))), (a, b, m) => expect(Number(m)).toBe(Math.max(Number(a), Number(b)))],
    [
      'best:reaction-time',
      // 0·MAX_SAFE_INTEGER = 기록 없음
      () => maybe(() => String([0, Number.MAX_SAFE_INTEGER, 150 + r(400)][r(3)])),
      (a, b, m) => {
        const real = [Number(a), Number(b)].filter((x) => !isNoRecord(x))
        if (real.length) expect(Number(m)).toBe(Math.min(...real))
        else expect(m).toBe(a) // 둘 다 없음 → 로컬 그대로
      },
    ],
    [
      'stats:snake',
      () => maybe(() => JSON.stringify({ plays: r(50), wins: r(20), dist: { '0': r(5), '1': r(5) } })),
      (a, b, m) => {
        const [x, y, z] = [a, b, m].map((s) => JSON.parse(s))
        for (const f of ['plays', 'wins']) expect(z[f]).toBe(Math.max(x[f], y[f])) // 합산 아님
        for (const k of ['0', '1']) expect(z.dist[k]).toBe(Math.max(x.dist[k], y.dist[k]))
      },
    ],
    [
      'best:sudoku',
      () => maybe(() => JSON.stringify({ easy: [0, 60 + r(300)][r(2)], hard: 200 + r(900) })),
      (a, b, m) => {
        const [x, y, z] = [a, b, m].map((s) => JSON.parse(s))
        expect(z.hard).toBe(Math.min(x.hard, y.hard))
        const real = [x.easy, y.easy].filter((v: number) => !isNoRecord(v))
        expect(z.easy).toBe(real.length ? Math.min(...real) : x.easy)
      },
    ],
    [
      'played:all',
      () => maybe(() => JSON.stringify(['snake', '2048', 'sudoku', 'chess'].filter(() => rng() < 0.5))),
      (a, b, m) => expect(new Set(JSON.parse(m))).toEqual(new Set([...JSON.parse(a), ...JSON.parse(b)])),
    ],
    [
      'garden:done:2026-12-02:slime-slide',
      () => maybe(() => JSON.stringify({ slug: 'slime-slide', day: '2026-12-02', primary: { label: 'points', value: r(900) }, streak: 1, bloomed: true })),
      (a, b, m) => expect(JSON.parse(m).primary.value).toBe(Math.max(JSON.parse(a).primary.value, JSON.parse(b).primary.value)),
    ],
  ]

  for (const [key, gen, check] of gens) {
    it(`${key}: 2,000쌍`, () => {
      for (let i = 0; i < 2000; i++) {
        const a = gen()
        const b = gen()
        const L: Items = a === undefined ? {} : { [key]: a }
        const R: Items = b === undefined ? {} : { [key]: b }
        const m = mergeItems(L, R, TODAY)
        const ctx = JSON.stringify({ key, i, a, b, m: m[key] })
        if (a === undefined) expect(m[key], ctx).toBe(b)
        else if (b === undefined) expect(m[key], ctx).toBe(a)
        else check(a, b, m[key])
        expect(mergeItems(m, R, TODAY), ctx).toEqual(m)
      }
    })
  }
})

describe('보존·거부', () => {
  it('로컬 키는 사라지지 않고, 모르는/never 키는 서버 값으로 덮지 않는다', () => {
    const L = { 'best:hangman': '{"wins":3,"streak":0}', 'best:reactor': '50', 'best:snake:daily': '{"date":"2026-12-03","score":4}' }
    const R = { 'best:hangman': '{"wins":9,"streak":5}', 'best:reactor': '900', 'best:word-guess:daily': '{"date":"2026-12-03","recorded":true}' }
    const m = mergeItems(L, R, TODAY)
    expect(m).toEqual(L)
  })

  it('서버 쪽 미래 날짜(키·값)는 받지 않는다', () => {
    const R = { 'quest:2026-12-09': '["snake"]', 'sonar:daily': JSON.stringify({ lastDate: '2026-12-20', streak: 40 }), 'garden:done:2026-12-10:acorn-hop': '{"primary":{"value":5}}' }
    expect(mergeItems({}, R, TODAY)).toEqual({})
  })

  it("'daily'는 늦은 날짜, 같은 날은 로컬", () => {
    const old = '{"date":"2026-12-01","moves":9}'
    const now = '{"date":"2026-12-03","moves":30}'
    expect(mergeItems({ 'best:unblock:daily': old }, { 'best:unblock:daily': now }, TODAY)['best:unblock:daily']).toBe(now)
    const mine = '{"date":"2026-12-03","moves":12}'
    expect(mergeItems({ 'best:unblock:daily': mine }, { 'best:unblock:daily': now }, TODAY)['best:unblock:daily']).toBe(mine)
  })
})

describe('#710 best:moss-isle 크로스 디바이스 병합 (mossIsleDaily)', () => {
  const K = 'best:moss-isle'
  const done = (date: string, score: number, best = 5, status: 'done' | 'over' = 'done') => JSON.stringify({ date, score, best, status })
  const play = (date: string, angles: number[]) => JSON.stringify({ date, status: 'play', angles })
  const merged = (local: string | undefined, remote: string) => mergeItems(local === undefined ? {} : { [K]: local }, { [K]: remote }, TODAY)[K]

  it('규칙은 mossIsleDaily로 등록돼 있다', () => {
    expect(registeredRule(K)).toBe('mossIsleDaily')
  })

  it('최신 날짜 우선: 어제 완료·진행 vs 오늘 완료·진행 → 양방향 모두 오늘 유지', () => {
    const yDone = done('2026-12-02', 268)
    const yPlay = play('2026-12-02', [0, 30, 48])
    const tDone = done(TODAY, 150, 4, 'over')
    const tPlay = play(TODAY, [0])
    expect(merged(yDone, tDone)).toBe(tDone)
    expect(merged(tDone, yDone)).toBe(tDone)
    expect(merged(yDone, tPlay)).toBe(tPlay)
    expect(merged(tPlay, yDone)).toBe(tPlay)
    expect(merged(yPlay, tDone)).toBe(tDone)
    expect(merged(tDone, yPlay)).toBe(tDone)
  })

  it('같은 날 완료(done/over) > 진행(play): 서버 완료 기록을 로컬 진행이 덮어쓰지 못한다', () => {
    const p = play(TODAY, [0, 30, 48])
    for (const finished of [done(TODAY, 268, 5, 'done'), done(TODAY, 42, 3, 'over')]) {
      expect(merged(p, finished)).toBe(finished)
      expect(merged(finished, p)).toBe(finished)
    }
  })

  it('같은 날 진행(play)끼리는 긴 angles 우선, 동률·완료끼리는 로컬 유지', () => {
    const shortP = play(TODAY, [0, 30])
    const longP = play(TODAY, [0, 30, 48, 340, 78])
    const eqP = play(TODAY, [10, 20])
    expect(merged(shortP, longP)).toBe(longP)
    expect(merged(longP, shortP)).toBe(longP)
    expect(merged(shortP, eqP)).toBe(shortP)

    const d1 = done(TODAY, 120, 4, 'over')
    const d2 = done(TODAY, 268, 5, 'done')
    expect(merged(d1, d2)).toBe(d1)
    expect(merged(d2, d1)).toBe(d2)
  })

  it('로컬 없으면 서버 채택, 미래 날짜·비정상 형식(빈 angles 포함)은 거부·로컬 유지', () => {
    const tDone = done(TODAY, 268)
    expect(merged(undefined, tDone)).toBe(tDone)
    expect(merged(tDone, done('2026-12-10', 300))).toBe(tDone)
    for (const bad of ['garbage', play(TODAY, []), play(TODAY, Array(31).fill(0)), play(TODAY, [360]), play(TODAY, [1.5])]) {
      expect(merged(tDone, bad), bad).toBe(tDone)
      expect(merged(bad, tDone), bad).toBe(bad)
    }
  })

  it('모든 조합에서 멱등성 보장', () => {
    const cases = [
      done('2026-12-02', 200, 5, 'done'),
      play('2026-12-02', [0, 30]),
      play(TODAY, [0]),
      play(TODAY, [0, 30, 48]),
      done(TODAY, 120, 4, 'over'),
      done(TODAY, 268, 5, 'done'),
    ]
    for (const l of cases) {
      for (const r of cases) {
        const once = mergeItems({ [K]: l }, { [K]: r }, TODAY)
        expect(mergeItems(once, { [K]: r }, TODAY)).toEqual(once)
        expect(mergeItems(once, { [K]: l }, TODAY)).toEqual(once)
      }
    }
  })
})
