import { describe, it, expect } from 'vitest'
import {
  dayNumberUTC,
  pickSpotlight,
  pickSpotlightOn,
  dailyGameSlugs,
  spotlightFor,
  spotlightCandidates,
  FOUNDING_SPOTLIGHT_POOL,
  type SpotlightCandidate,
} from './spotlight'
import { nextDayUTC, prevDayUTC } from './dailyStreak'
import { gameMeta } from '@/lib/games/gameMeta'

function makePool(size: number): string[] {
  return Array.from({ length: size }, (_, index) => `s${index}`)
}

/** `dayNumber % cycleLength === 0` 인 첫 날짜(주기 시작일). */
function firstCycleStartDate(cycleLength: number): string {
  let date = '2026-01-01'
  while ((dayNumberUTC(date) as number) % cycleLength !== 0) date = nextDayUTC(date)
  return date
}

function datesFrom(startDate: string, count: number): string[] {
  const dates: string[] = []
  let date = startDate
  for (let index = 0; index < count; index++) {
    dates.push(date)
    date = nextDayUTC(date)
  }
  return dates
}

describe('dayNumberUTC', () => {
  it('counts days since 1970-01-01 (UTC)', () => {
    expect(dayNumberUTC('1970-01-01')).toBe(0)
    expect(dayNumberUTC('1970-01-02')).toBe(1)
    expect(dayNumberUTC('2026-11-01')).toBe(Math.floor(Date.UTC(2026, 10, 1) / 86_400_000))
  })

  it('returns null for malformed or impossible dates', () => {
    expect(dayNumberUTC('abc')).toBeNull()
    expect(dayNumberUTC('')).toBeNull()
    expect(dayNumberUTC('2026-13-45')).toBeNull()
    expect(dayNumberUTC('2026-02-30')).toBeNull()
  })
})

describe('pickSpotlight', () => {
  const pool = makePool(28)

  it('is deterministic for the same date and pool', () => {
    expect(pickSpotlight('2026-11-01', pool)).toBe(pickSpotlight('2026-11-01', pool))
  })

  it('returns null for an empty pool or an invalid date', () => {
    expect(pickSpotlight('2026-11-01', [])).toBeNull()
    expect(pickSpotlight('not-a-date', pool)).toBeNull()
  })

  it('always returns the only game of a single-game pool', () => {
    for (const date of datesFrom('2026-11-01', 5)) {
      expect(pickSpotlight(date, ['only'])).toBe('only')
    }
  })

  it('ignores pool order and duplicates', () => {
    const shuffledWithDuplicates = [...pool].reverse().concat(pool.slice(0, 5))
    for (const date of datesFrom('2026-11-01', 10)) {
      expect(pickSpotlight(date, shuffledWithDuplicates)).toBe(pickSpotlight(date, pool))
    }
  })

  it('shows every game exactly once inside an aligned cycle', () => {
    const cycleDates = datesFrom(firstCycleStartDate(28), 28)
    const picks = cycleDates.map((date) => pickSpotlight(date, pool))
    expect(new Set(picks).size).toBe(28)
  })

  it('picks different games on different days of the same cycle', () => {
    const [first, second] = datesFrom(firstCycleStartDate(28), 2)
    expect(pickSpotlight(first, pool)).not.toBe(pickSpotlight(second, pool))
  })

  it.each([28, 3])('never repeats the previous day across cycle boundaries (pool of %i)', (size) => {
    const smallPool = makePool(size)
    const startDate = firstCycleStartDate(size)
    const dates = datesFrom(startDate, size * 6)
    for (let index = 1; index < dates.length; index++) {
      expect(pickSpotlight(dates[index], smallPool)).not.toBe(pickSpotlight(dates[index - 1], smallPool))
    }
  })
})

describe('pickSpotlightOn — 후보 편입 날짜 (#314)', () => {
  const founding: SpotlightCandidate[] = makePool(28).map((slug) => ({ slug }))
  const start = '2026-10-01'
  const days = datesFrom(start, 400)

  it('편입 날짜가 없으면 pickSpotlight와 같다', () => {
    const pool = founding.map((c) => c.slug)
    for (const date of days) expect(pickSpotlightOn(date, founding)).toBe(pickSpotlight(date, pool))
  })

  it.each(['2026-12-10', '2027-01-01', firstCycleStartDate(29)])('후보를 더해도 편입일(%s) 전 날짜는 하나도 안 바뀐다', (since) => {
    const grown = [...founding, { slug: 'newcomer', since }]
    for (const date of days.filter((d) => d < since)) {
      expect(pickSpotlightOn(date, grown)).toBe(pickSpotlightOn(date, founding))
    }
  })

  it('여러 게임이 따로·연달아 편입해도 앞선 날짜는 그대로, 전날과 같은 게임은 한 번도 안 나온다', () => {
    const arrivals = ['2026-11-03', '2026-11-04', '2026-11-05', '2026-12-20', firstCycleStartDate(33), '2027-04-02']
    let roster = [...founding]
    for (const [index, since] of arrivals.entries()) {
      const grown = [...roster, { slug: `new${index}`, since }]
      for (const date of days.filter((d) => d < since)) expect(pickSpotlightOn(date, grown)).toBe(pickSpotlightOn(date, roster))
      roster = grown
    }
    for (let index = 1; index < days.length; index++) {
      expect(pickSpotlightOn(days[index], roster)).not.toBe(pickSpotlightOn(days[index - 1], roster))
    }
    const picked = new Set(days.map((date) => pickSpotlightOn(date, roster)))
    for (const candidate of roster) expect(picked).toContain(candidate.slug)
  })

  it('편입일에 새 순열이 전날 게임을 고르는 경우를 찾아, 그때 다른 게임(다음 날 게임과도 다른)으로 바꾼다', () => {
    const pool = founding.map((c) => c.slug)
    const collisions = days.slice(1, -1).filter((since) => {
      const raw = pickSpotlight(since, [...pool, 'newcomer'])
      return raw === pickSpotlight(prevDayUTC(since), pool)
    })
    expect(collisions.length).toBeGreaterThan(0) // 검사가 실제로 겹치는 날을 다룬다
    for (const since of collisions) {
      const grown = [...founding, { slug: 'newcomer', since }]
      const pick = pickSpotlightOn(since, grown)
      expect(pick).not.toBe(pickSpotlightOn(prevDayUTC(since), grown))
      expect(pick).not.toBe(pickSpotlightOn(nextDayUTC(since), grown))
    }
  })

  it('리뷰 지적: D 편입 게임 뒤에 D+1 편입 게임을 나중에 더해도 D(편입일 자체)의 선정은 그대로', () => {
    for (const since of days.slice(1, 200)) {
      const one = [...founding, { slug: 'g1', since }]
      const two = [...one, { slug: 'g2', since: nextDayUTC(since) }]
      expect(pickSpotlightOn(since, two), since).toBe(pickSpotlightOn(since, one))
      expect(pickSpotlightOn(nextDayUTC(since), two)).not.toBe(pickSpotlightOn(since, two))
    }
  })

  it('편입 날짜 전에는 새 후보가 나오지 않는다', () => {
    const grown = [...founding, { slug: 'newcomer', since: '2027-01-01' }]
    for (const date of days.filter((d) => d < '2027-01-01')) expect(pickSpotlightOn(date, grown)).not.toBe('newcomer')
  })

  it('작은 풀(2개 → 3개)과 잘못된 날짜도 던지지 않는다', () => {
    const tiny: SpotlightCandidate[] = [{ slug: 'a' }, { slug: 'b' }, { slug: 'c', since: '2026-10-05' }]
    for (const date of days.slice(0, 10)) expect(['a', 'b', 'c']).toContain(pickSpotlightOn(date, tiny))
    expect(pickSpotlightOn('not-a-date', tiny)).toBeNull()
    expect(pickSpotlightOn('2026-10-01', [{ slug: 'late', since: '2027-01-01' }])).toBeNull()
  })
})

describe('real data', () => {
  it('only contains games that have a daily mode', () => {
    const slugs = dailyGameSlugs()
    expect(slugs.length).toBeGreaterThan(0)
    for (const slug of slugs) expect(gameMeta[slug]?.daily).toBe(true)
  })

  it('spotlightFor picks one of the daily games', () => {
    expect(dailyGameSlugs()).toContain(spotlightFor('2026-11-01'))
  })

  it('12-01~12-03(어제 예고·오늘·내일)은 #314 전 main 선정과 같다', () => {
    expect(['2026-12-01', '2026-12-02', '2026-12-03'].map(spotlightFor)).toEqual(['prismbox', 'decant', 'handful'])
  })

  it('FOUNDING 33개는 전부 데일리이고 dailySince가 없다', () => {
    expect(FOUNDING_SPOTLIGHT_POOL).toHaveLength(33)
    for (const slug of FOUNDING_SPOTLIGHT_POOL) {
      expect(gameMeta[slug]?.daily, slug).toBe(true)
      expect(gameMeta[slug]?.dailySince, slug).toBeUndefined()
    }
  })

  it('새로 데일리가 된 게임은 전부 dailySince(2026-12-04 이후 실제 날짜)가 있다 — 없으면 스포트라이트에서 빠진다', () => {
    const founding = new Set(FOUNDING_SPOTLIGHT_POOL)
    for (const slug of dailyGameSlugs().filter((s) => !founding.has(s))) {
      const since = gameMeta[slug]?.dailySince
      expect(since, `${slug}: gameMeta에 dailySince(머지 예정일 + 2일 이상)를 적는다`).toBeDefined()
      expect(dayNumberUTC(since as string), slug).not.toBeNull()
      expect((since as string) >= '2026-12-04', slug).toBe(true)
    }
    expect(spotlightCandidates().map((c) => c.slug).sort()).toEqual([...dailyGameSlugs()].sort())
  })
})
