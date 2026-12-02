import { describe, expect, it } from 'vitest'
import { applyMove, hopGoal, initialState, legalMoves, solveHop, type HopState } from './engine'
import { FENCE_SET_SEEDS, generateHop, gradeHop } from './generator'
import {
  DAILY_EPOCH,
  DAILY_MINS,
  DAILY_SEEDS,
  bestOn,
  dailyGarden,
  dailyIndex,
  dailyKey,
  dailyNumber,
  dailyPuzzle,
  dailyShareLine,
  nextDailyHhMm,
  mergeDailyBest,
  parseDailyRecord,
  streakKey,
} from './daily'

// #322 오답 검사: 오늘의 정원 판이 화면에 싣는 '최소 턴'이 솔버 값과 같고 그 턴 수로 실제로 풀린다
// (틀리면 'fewest'·턴 한도·공유 한 줄이 그럴듯하게 틀린다). 풀 전체 관문 재측정은 scripts/fence-daily-pool.mts.
describe('오늘의 정원 풀', () => {
  it('364판(52주), 시드 중복 0, 세트 12판 시드와 겹침 0, 최소 턴 3~4', () => {
    expect(DAILY_SEEDS).toHaveLength(364)
    expect(DAILY_MINS).toHaveLength(364)
    expect(new Set(DAILY_SEEDS).size).toBe(364)
    expect(DAILY_SEEDS.filter((s) => FENCE_SET_SEEDS.includes(s))).toEqual([])
    expect(DAILY_MINS.every((m) => m === 3 || m === 4)).toBe(true)
  })

  // 표본: 첫 주 7판 + 4주마다 1판 + 마지막 판 — 솔버 4턴 상한(판마다 0.1~0.3초)
  const sample = [...new Set([0, 1, 2, 3, 4, 5, 6, ...Array.from({ length: 13 }, (_, k) => 28 * k + 13), 363])]
  for (const i of sample) {
    it(`${i}번 판(시드 ${DAILY_SEEDS[i]}): 솔버 최소 턴 = 실린 min, 최소 해를 합법 수로 재생하면 정확히 min턴에 목표`, () => {
      const raw = generateHop(DAILY_SEEDS[i])
      const sol = solveHop(raw, 4)
      expect(sol.min).toBe(DAILY_MINS[i])
      let s: HopState = initialState(raw)
      sol.line!.forEach((m) => {
        expect(hopGoal(raw, s)).toBe(false)
        expect(legalMoves(raw, s)).toContainEqual(m)
        s = applyMove(s, m)
      })
      expect(hopGoal(raw, s)).toBe(true)
    })
  }

  it('dailyPuzzle = gradeHop 판(턴 한도 = 최소 + 2)', () => {
    const date = '2026-12-03'
    expect({ ...dailyPuzzle(date) }).toEqual({ ...gradeHop(generateHop(DAILY_SEEDS[0]), { botTrials: 1, botSeed: 7 }).puzzle })
  })
})

describe('날짜 → 판', () => {
  it('EPOCH = 출시일 12-03 = Daily #1 = 풀 0번(D-1202-04 — 첫 화면이 #2로 열리지 않게), 다음 날 = #2·1번, 같은 날짜는 언제나 같은 판', () => {
    expect(DAILY_EPOCH).toBe('2026-12-03')
    expect(dailyIndex(DAILY_EPOCH)).toBe(0)
    expect(dailyNumber(DAILY_EPOCH)).toBe(1)
    expect(dailyIndex('2026-12-04')).toBe(1)
    expect(dailyNumber('2026-12-04')).toBe(2)
    expect(dailyGarden('2026-12-09')).toEqual(dailyGarden('2026-12-09'))
    expect(dailyGarden('2026-12-09').seed).not.toBe(dailyGarden('2026-12-10').seed)
  })

  it('364일 뒤 풀 0번으로 돌아가고(요일 같음) 번호는 계속 늘어난다, 월말·연말 경계', () => {
    expect(dailyIndex('2027-12-02')).toBe(0)
    expect(dailyNumber('2027-12-02')).toBe(365)
    expect(dailyIndex('2026-12-31')).toBe(28)
    expect(dailyIndex('2027-01-01')).toBe(29)
  })

  it('EPOCH 이전·망가진 날짜는 던지지 않는다(번호 1, 인덱스는 0..363)', () => {
    expect(dailyNumber('2026-12-02')).toBe(1)
    expect(dailyIndex('2026-12-02')).toBe(363)
    expect(dailyIndex('garbage')).toBe(0)
    expect(dailyNumber('garbage')).toBe(1)
  })
})

describe('하루 기록·저장', () => {
  const D = '2026-12-05'
  const min = dailyGarden(D).min

  it('키 = best:fence-garden:daily · :streak(공용 GameStats 관례), 세트 키와 다름', () => {
    expect(dailyKey('best:fence-garden')).toBe('best:fence-garden:daily')
    expect(streakKey('best:fence-garden')).toBe('best:fence-garden:streak')
  })

  it('같은 날 더 적은 턴만 남고, 같거나 많은 턴이면 그대로(같은 객체), 옛날 기록은 덮는다', () => {
    const a = mergeDailyBest(null, D, min + 1, D)!
    expect(a).toEqual({ date: D, turns: min + 1 })
    expect(mergeDailyBest(a, D, min + 2, D)).toBe(a)
    expect(mergeDailyBest(a, D, min + 1, D)).toBe(a)
    expect(mergeDailyBest(a, D, min, D)).toEqual({ date: D, turns: min })
    expect(mergeDailyBest({ date: '2026-12-04', turns: 3 }, D, min + 2, D)).toEqual({ date: D, turns: min + 2 })
    expect(bestOn(a, D)).toBe(min + 1)
    expect(bestOn(a, '2026-12-06')).toBeNull()
  })

  it('자정을 넘겨 끝낸 어제 판은 어제 기록으로, 미래 날짜 판은 쓰지 않는다(공용 가장자리 규칙)', () => {
    expect(mergeDailyBest(null, '2026-12-04', 4, D)).toEqual({ date: '2026-12-04', turns: 4 })
    const today = { date: D, turns: min }
    expect(mergeDailyBest(today, '2026-12-04', 3, D)).toBe(today)
    expect(mergeDailyBest(null, '2026-12-06', 3, D)).toBeNull()
  })

  it('직렬화 왕복, 손상·범위 밖 값은 null(던지지 않음)', () => {
    const rec = { date: D, turns: min }
    expect(parseDailyRecord(JSON.stringify(rec))).toEqual(rec)
    expect(parseDailyRecord(null)).toBeNull()
    expect(parseDailyRecord('{x')).toBeNull()
    expect(parseDailyRecord('7')).toBeNull()
    expect(parseDailyRecord(JSON.stringify({ date: 'nope', turns: 3 }))).toBeNull()
    expect(parseDailyRecord(JSON.stringify({ date: D, turns: min - 1 }))).toBeNull()
    expect(parseDailyRecord(JSON.stringify({ date: D, turns: min + 3 }))).toBeNull()
    expect(parseDailyRecord(JSON.stringify({ date: D, turns: 3.5 }))).toBeNull()
  })
})

describe('공유 한 줄', () => {
  it('세트 형식(#284)에 Daily 번호만 — 연속은 결과 시트 띠 한 곳(D-1202-04), 판 모양·칸 번호 없음', () => {
    expect(dailyShareLine(3, 4, 3)).toBe('Fence Garden Daily #3 — 4 turns (fewest: 3)')
    expect(dailyShareLine(3, 1, 1)).toBe('Fence Garden Daily #3 — 1 turn (fewest: 1)')
  })
})

describe('다음 판까지(hh:mm)', () => {
  const at = (iso: string) => Date.parse(iso)
  it('UTC 자정까지 남은 시간을 분 내림으로, 1분 지나면 1 줄고 자정 직전은 00:00', () => {
    expect(nextDailyHhMm(at('2026-12-03T12:00:00Z'))).toBe('12:00')
    expect(nextDailyHhMm(at('2026-12-03T12:01:00Z'))).toBe('11:59')
    expect(nextDailyHhMm(at('2026-12-03T00:00:01Z'))).toBe('23:59')
    expect(nextDailyHhMm(at('2026-12-03T23:58:30Z'))).toBe('00:01')
    expect(nextDailyHhMm(at('2026-12-03T23:59:30Z'))).toBe('00:00')
  })
})
