import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  prevDayUTC,
  nextDayUTC,
  bumpStreak,
  currentStreak,
  loadStreak,
  saveStreak,
  msUntilNextUTCDay,
  formatCountdown,
  milestoneReached,
  nextMilestone,
  isBeforeUTC,
  mergeDailyRecord,
  recordDailyStreak,
  type DailyStreak,
} from './dailyStreak'
import { mergeDailyBest as unblockMerge, recordDailyStreak as unblockStreak } from './games/unblock/daily'
import { mergeDailyBest as snakeMerge, recordDailyStreak as snakeStreak } from './games/snake/daily'

describe('daily countdown + milestones', () => {
  it('msUntilNextUTCDay: 자정 정각이면 0', () => {
    expect(msUntilNextUTCDay(Date.parse('2026-07-19T00:00:00Z'))).toBe(0)
  })
  it('msUntilNextUTCDay: 자정 1시간 전이면 1시간', () => {
    expect(msUntilNextUTCDay(Date.parse('2026-07-19T23:00:00Z'))).toBe(3_600_000)
  })
  it('formatCountdown: HH:MM:SS 패딩', () => {
    expect(formatCountdown(3_661_000)).toBe('01:01:01')
    expect(formatCountdown(0)).toBe('00:00:00')
    expect(formatCountdown(-5)).toBe('00:00:00')
    expect(formatCountdown(NaN)).toBe('00:00:00')
  })
  it('milestoneReached: 정확히 마일스톤일 때만', () => {
    expect(milestoneReached(7)).toBe(7)
    expect(milestoneReached(30)).toBe(30)
    expect(milestoneReached(8)).toBeNull()
    expect(milestoneReached(0)).toBeNull()
  })
  it('nextMilestone: 다음 목표, 최대 초과면 null', () => {
    expect(nextMilestone(0)).toBe(7)
    expect(nextMilestone(7)).toBe(30)
    expect(nextMilestone(400)).toBeNull()
  })
  it('bumpStreak: maxStreak는 리셋돼도 최고 기록을 보존', () => {
    // 3일 연속 후 최고 3
    const a = bumpStreak({ lastDate: '2026-07-16', streak: 2, maxStreak: 2 }, '2026-07-17')
    expect(a).toMatchObject({ streak: 3, maxStreak: 3 })
    // 오래 놓쳐 1로 리셋돼도 maxStreak 3 유지
    const b = bumpStreak(a, '2026-07-25')
    expect(b).toMatchObject({ streak: 1, maxStreak: 3 })
  })
})

describe('loadStreak/saveStreak roundtrip', () => {
  beforeEach(() => {
    const store: Record<string, string> = {}
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        store[k] = v
      },
    })
  })
  it('preserves freezes across save/load (regression: loadStreak dropped freezes)', () => {
    saveStreak('k', { lastDate: '2026-07-18', streak: 5, freezes: 2 })
    expect(loadStreak('k')).toEqual({ lastDate: '2026-07-18', streak: 5, freezes: 2 })
  })
  it('preserves maxStreak across save/load', () => {
    saveStreak('k', { lastDate: '2026-07-18', streak: 3, maxStreak: 12 })
    expect(loadStreak('k')).toEqual({ lastDate: '2026-07-18', streak: 3, maxStreak: 12 })
  })
  it('loads without freezes when none stored', () => {
    saveStreak('k', { lastDate: '2026-07-18', streak: 3 })
    expect(loadStreak('k')).toEqual({ lastDate: '2026-07-18', streak: 3 })
  })
})

describe('prevDayUTC', () => {
  it('goes back one UTC day', () => {
    expect(prevDayUTC('2026-07-18')).toBe('2026-07-17')
  })
  it('crosses month boundaries', () => {
    expect(prevDayUTC('2026-08-01')).toBe('2026-07-31')
  })
  it('crosses year boundaries', () => {
    expect(prevDayUTC('2026-01-01')).toBe('2025-12-31')
  })
  it('handles leap day', () => {
    expect(prevDayUTC('2028-03-01')).toBe('2028-02-29')
  })
})

describe('bumpStreak', () => {
  it('starts a streak at 1 when there is no history', () => {
    expect(bumpStreak(undefined, '2026-07-18')).toEqual({ lastDate: '2026-07-18', streak: 1, freezes: 0, maxStreak: 1 })
  })
  it('increments when yesterday was completed (5th day grants a freeze)', () => {
    const prev: DailyStreak = { lastDate: '2026-07-17', streak: 4 }
    expect(bumpStreak(prev, '2026-07-18')).toEqual({ lastDate: '2026-07-18', streak: 5, freezes: 1, maxStreak: 5 })
  })
  it('increments without a freeze when not a multiple of 5', () => {
    expect(bumpStreak({ lastDate: '2026-07-17', streak: 2 }, '2026-07-18')).toEqual({ lastDate: '2026-07-18', streak: 3, freezes: 0, maxStreak: 3 })
  })
  it('resets to 1 and clears freezes when 2+ days were missed', () => {
    const prev: DailyStreak = { lastDate: '2026-07-15', streak: 9, freezes: 2 }
    expect(bumpStreak(prev, '2026-07-18')).toEqual({ lastDate: '2026-07-18', streak: 1, freezes: 0, maxStreak: 9 })
  })
  it('is idempotent - same day does not double-count', () => {
    const first = bumpStreak({ lastDate: '2026-07-17', streak: 2 }, '2026-07-18')
    expect(bumpStreak(first, '2026-07-18')).toBe(first)
  })
  it('spends a freeze to bridge exactly one missed day', () => {
    const prev: DailyStreak = { lastDate: '2026-07-16', streak: 7, freezes: 1 }
    expect(bumpStreak(prev, '2026-07-18')).toEqual({ lastDate: '2026-07-18', streak: 8, freezes: 0, maxStreak: 8 })
  })
  it('does not bridge two missed days even with freezes', () => {
    expect(bumpStreak({ lastDate: '2026-07-15', streak: 5, freezes: 2 }, '2026-07-18').streak).toBe(1)
  })
  it('caps freezes at 2', () => {
    expect(bumpStreak({ lastDate: '2026-07-17', streak: 9, freezes: 2 }, '2026-07-18').freezes).toBe(2)
  })
})

describe('currentStreak', () => {
  it('is 0 with no history', () => {
    expect(currentStreak(undefined, '2026-07-18')).toBe(0)
  })
  it('shows the streak when last completion was today', () => {
    expect(currentStreak({ lastDate: '2026-07-18', streak: 7 }, '2026-07-18')).toBe(7)
  })
  it('shows the streak when last completion was yesterday (still alive)', () => {
    expect(currentStreak({ lastDate: '2026-07-17', streak: 7 }, '2026-07-18')).toBe(7)
  })
  it('is 0 when a day was missed and there is no freeze', () => {
    expect(currentStreak({ lastDate: '2026-07-16', streak: 7 }, '2026-07-18')).toBe(0)
  })
  it('stays alive when a day was missed but a freeze is available', () => {
    expect(currentStreak({ lastDate: '2026-07-16', streak: 7, freezes: 1 }, '2026-07-18')).toBe(7)
  })
  it('is 0 when 2+ days were missed even with a freeze', () => {
    expect(currentStreak({ lastDate: '2026-07-15', streak: 7, freezes: 2 }, '2026-07-18')).toBe(0)
  })
})

describe('nextDayUTC', () => {
  it('rolls over month ends, year ends and leap days', () => {
    expect(nextDayUTC('2026-10-31')).toBe('2026-11-01')
    expect(nextDayUTC('2026-12-31')).toBe('2027-01-01')
    expect(nextDayUTC('2028-02-28')).toBe('2028-02-29')
    expect(nextDayUTC('2028-02-29')).toBe('2028-03-01')
  })
})

// -- #314 하루 한 판 기록의 날짜 가장자리 6종 — 공용 모듈과, 그걸 쓰는 두 게임(Unblock 적게·Snake 많게)을 같은 표로 ----------
const D1 = '2026-12-01'
const D2 = '2026-12-02'
const D3 = '2026-12-03'
const D5 = '2026-12-05'

/** 게임마다 기록 필드·점수 방향이 다르다 — 같은 가장자리 표를 돌리려고 '더 좋은 점수/더 나쁜 점수'로 맞춘다. */
const games = [
  { name: 'unblock(수 — 적을수록 좋음)', merge: unblockMerge, streak: unblockStreak, value: (r: unknown) => (r as { moves: number } | null)?.moves, good: 5, bad: 9, make: (date: string, v: number) => ({ date, moves: v }) },
  { name: 'snake(사과 — 많을수록 좋음)', merge: snakeMerge, streak: snakeStreak, value: (r: unknown) => (r as { score: number } | null)?.score, good: 20, bad: 3, make: (date: string, v: number) => ({ date, score: v }) },
] as const

describe.each(games)('하루 기록 가장자리 6종 — $name', (g) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const merge = g.merge as (rec: any, date: string, v: number, today: string) => any
  const streak = g.streak

  it('① 자정 경계 과거 판: 다른 탭이 오늘 판을 이미 끝냈으면 어제 판은 기록·연속을 안 바꾼다(같은 객체)', () => {
    const rec = g.make(D2, g.bad)
    expect(merge(rec, D1, g.good, D2)).toBe(rec)
    const prev: DailyStreak = { lastDate: D2, streak: 4, freezes: 0, maxStreak: 4 }
    expect(streak(prev, D1, D2)).toBe(prev)
  })

  it('② 미래 날짜 저장값 정상화: 저장 날짜 > today면 이번 판으로 덮고, 연속은 판 날짜로 1부터(최고 보존)', () => {
    const rec = g.make('2027-03-01', g.good)
    expect(merge(rec, D2, g.bad, D2)).toEqual(g.make(D2, g.bad))
    expect(streak({ lastDate: '2027-03-01', streak: 9, freezes: 2, maxStreak: 12 }, D2, D2)).toEqual({ lastDate: D2, streak: 1, freezes: 0, maxStreak: 12 })
  })

  it('③ 판 날짜 > today(앞선 시계로 연 판): 기록·연속 모두 그대로', () => {
    const rec = g.make(D1, g.bad)
    expect(merge(rec, D3, g.good, D2)).toBe(rec)
    expect(merge(null, D3, g.good, D2)).toBeNull()
    const prev: DailyStreak = { lastDate: D1, streak: 2, freezes: 0, maxStreak: 2 }
    expect(streak(prev, D3, D2)).toBe(prev)
    expect(streak(undefined, D3, D2)).toBeUndefined()
  })

  it('④ 같은 날 재플레이: 더 좋은 점수만 남고, 연속은 그대로(같은 객체)', () => {
    expect(g.value(merge(g.make(D2, g.bad), D2, g.good, D2))).toBe(g.good)
    expect(g.value(merge(g.make(D2, g.good), D2, g.bad, D2))).toBe(g.good)
    const prev: DailyStreak = { lastDate: D2, streak: 3, freezes: 0, maxStreak: 3 }
    expect(streak(prev, D2, D2)).toBe(prev)
  })

  it('⑤ 이틀 건너뜀(프리즈 없음): 연속 1로 리셋, 최고 보존 · 옛날 기록은 새 판으로 덮음', () => {
    expect(streak({ lastDate: D2, streak: 6, freezes: 0, maxStreak: 6 }, D5, D5)).toEqual({ lastDate: D5, streak: 1, freezes: 0, maxStreak: 6 })
    expect(merge(g.make(D2, g.good), D5, g.bad, D5)).toEqual(g.make(D5, g.bad))
  })

  it('⑥ 프리즈: 하루 놓침(gap 2)은 프리즈 1개로 이어 간다, gap 3은 프리즈가 있어도 리셋', () => {
    expect(streak({ lastDate: D1, streak: 5, freezes: 1, maxStreak: 5 }, D3, D3)).toEqual({ lastDate: D3, streak: 6, freezes: 0, maxStreak: 6 })
    expect(streak({ lastDate: D1, streak: 5, freezes: 1, maxStreak: 5 }, '2026-12-04', '2026-12-04')?.streak).toBe(1)
  })

  it('공용 함수와 결과가 같다(게임 래퍼는 점수 방향만 정한다)', () => {
    const prev: DailyStreak = { lastDate: D1, streak: 2, freezes: 1, maxStreak: 2 }
    for (const [date, today] of [[D2, D2], [D1, D3], [D3, D2], [D5, D5]] as const) {
      expect(streak(prev, date, today)).toEqual(recordDailyStreak(prev, date, today))
    }
  })
})

describe('mergeDailyRecord / isBeforeUTC', () => {
  it('망가진 날짜는 과거·미래로 보지 않는다', () => {
    expect(isBeforeUTC('garbage', D2)).toBe(false)
    expect(isBeforeUTC(D2, 'garbage')).toBe(false)
    expect(isBeforeUTC(D1, D2)).toBe(true)
  })

  it('기록 없음 → next, 같은 날은 sameDay가 고른 것', () => {
    const next = { date: D2, v: 1 }
    expect(mergeDailyRecord(null, next, D2, () => ({ date: D2, v: 0 }))).toBe(next)
    const stored = { date: D2, v: 7 }
    expect(mergeDailyRecord(stored, next, D2, (s) => s)).toBe(stored)
  })
})
