import { describe, expect, it } from 'vitest'
import { applyMove, hopGoal, initialState, legalMoves, solveHop, type HopState } from './engine'
import { solveBox } from './boxbot'
import { FENCE_SET_SEEDS, R3_OPTS, generateHop, gradeHop } from './generator'
import {
  DAILY_ANCHOR,
  DAILY_BAND_MIN,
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
  isDailyOpen,
  nextDailyLeft,
  mergeDailyBest,
  parseDailyRecord,
  streakKey,
} from './daily'

// #322 오답 검사: 오늘의 정원 판이 화면에 싣는 '최소 턴'이 솔버 값과 같고 그 턴 수로 실제로 풀린다
// (틀리면 'fewest'·턴 한도·공유 한 줄이 그럴듯하게 틀린다). D-1202-12: 새 풀은 R3 + 상자 봇 0 — 표본 판마다 상자 봇이 한도 안에 못 푼다.
// 364판 전부의 관문 재측정은 scripts/fence-daily-pool.mts check(CI 밖), 364판 판 지문은 dailyFingerprint.test.ts(#336).
describe('오늘의 정원 풀', () => {
  it('364판(52주), 시드 중복 0, 세트 12판·옛 풀(시드 1000~3850)·#372 후보(5000~6999)와 시드 겹침 0, 최소 턴 3~4', () => {
    expect(DAILY_SEEDS).toHaveLength(364)
    expect(DAILY_MINS).toHaveLength(364)
    expect(new Set(DAILY_SEEDS).size).toBe(364)
    expect(DAILY_SEEDS.filter((s) => FENCE_SET_SEEDS.includes(s))).toEqual([])
    expect(DAILY_SEEDS.filter((s) => s < 10_000)).toEqual([])
    expect(DAILY_MINS.every((m) => m === 3 || m === 4)).toBe(true)
  })

  it('요일 난이도 띠(#334): 슬롯 % 7 = 요일(0 = 월) — 월·화 3턴, 수~일 4턴, 52주 모두', () => {
    expect(DAILY_BAND_MIN).toEqual([3, 3, 4, 4, 4, 4, 4])
    const off = DAILY_MINS.map((m, i) => (m === DAILY_BAND_MIN[i % 7] ? null : i)).filter((i) => i !== null)
    expect(off).toEqual([])
  })

  // 표본: 요일마다(첫 주 7판) + 4주마다 1판 + 마지막 판 — 솔버 4턴 상한
  const sample = [...new Set([0, 1, 2, 3, 4, 5, 6, ...Array.from({ length: 13 }, (_, k) => 28 * k + 13), 363])]
  for (const i of sample) {
    it(`${i}번 판(시드 ${DAILY_SEEDS[i]}): 솔버 최소 턴 = 실린 min, 최소 해를 합법 수로 재생하면 정확히 min턴에 목표, 상자 봇은 한도 안 해 없음`, () => {
      const raw = generateHop(DAILY_SEEDS[i], R3_OPTS)
      const sol = solveHop(raw, 4)
      expect(sol.min).toBe(DAILY_MINS[i])
      let s: HopState = initialState(raw)
      sol.line!.forEach((m) => {
        expect(hopGoal(raw, s)).toBe(false)
        expect(legalMoves(raw, s)).toContainEqual(m)
        s = applyMove(s, m)
      })
      expect(hopGoal(raw, s)).toBe(true)
      expect(solveBox({ ...raw, turns: sol.min! + 2, min: sol.min! }, sol.min! + 2).line).toBeNull()
    })
  }

  it('dailyPuzzle = R3 생성기 gradeHop 판(턴 한도 = 최소 + 2)', () => {
    const date = '2026-12-07'
    expect({ ...dailyPuzzle(date) }).toEqual({ ...gradeHop(generateHop(DAILY_SEEDS[0], R3_OPTS), { botTrials: 1, botSeed: 7 }).puzzle })
    expect(dailyPuzzle(date).flowers.length).toBeGreaterThanOrEqual(2)
  })
})

describe('날짜 → 판', () => {
  it('EPOCH = 출시일(실제 머지일) 12-14 = Daily #1, 다음 날 = #2, 같은 날짜는 언제나 같은 판', () => {
    expect(DAILY_EPOCH).toBe('2026-12-14')
    expect(dailyNumber(DAILY_EPOCH)).toBe(1)
    expect(dailyNumber('2026-12-15')).toBe(2)
    expect(dailyGarden('2026-12-13')).toEqual(dailyGarden('2026-12-13'))
    expect(dailyGarden('2026-12-13').seed).not.toBe(dailyGarden('2026-12-14').seed)
  })

  it('슬롯은 월요일 ANCHOR부터 — 12-07(월) = 0번, EPOCH 12-14(월) = 7번, 364일 뒤 같은 슬롯·같은 요일, 월말·연말 경계', () => {
    expect(DAILY_ANCHOR).toBe('2026-12-07')
    expect(new Date(`${DAILY_ANCHOR}T00:00:00Z`).getUTCDay()).toBe(1)
    expect(dailyIndex('2026-12-07')).toBe(0)
    expect(dailyIndex(DAILY_EPOCH)).toBe(7)
    expect(dailyIndex('2026-12-15')).toBe(8)
    expect(dailyIndex('2027-12-13')).toBe(7)
    expect(dailyNumber('2027-12-13')).toBe(365)
    expect(dailyIndex('2026-12-31')).toBe(24)
    expect(dailyIndex('2027-01-01')).toBe(25)
  })

  it('1년(EPOCH부터 400일) 내내 슬롯 % 7 = 실제 요일 — EPOCH를 옮겨도 띠가 어긋나지 않는다', () => {
    const t0 = Date.parse(`${DAILY_EPOCH}T00:00:00Z`)
    for (let k = -3; k < 400; k++) {
      const d = new Date(t0 + k * 86_400_000)
      const date = d.toISOString().slice(0, 10)
      expect(dailyIndex(date) % 7).toBe((d.getUTCDay() + 6) % 7)
      expect(dailyGarden(date).min).toBe(DAILY_BAND_MIN[(d.getUTCDay() + 6) % 7])
    }
  })

  it('EPOCH 이전·망가진 날짜는 던지지 않는다(번호 1, 슬롯은 0..363)', () => {
    expect(dailyNumber('2026-12-13')).toBe(1)
    expect(dailyIndex('2026-12-06')).toBe(363)
    expect(dailyIndex('garbage')).toBe(7)
    expect(dailyNumber('garbage')).toBe(1)
  })

  it('#333 리뷰 ①·②: EPOCH 이전·망가진 날짜는 열리지 않는다(isDailyOpen) — EPOCH 12-14부터 열림, 번호는 EPOCH = #1', () => {
    expect(isDailyOpen('2026-12-03')).toBe(false)
    expect(isDailyOpen('2026-12-09')).toBe(false)
    expect(isDailyOpen('2026-12-13')).toBe(false)
    expect(isDailyOpen('garbage')).toBe(false)
    expect(isDailyOpen(DAILY_EPOCH)).toBe(true)
    expect(isDailyOpen('2026-12-15')).toBe(true)
    expect(isDailyOpen('2027-12-31')).toBe(true)
    expect(dailyNumber(DAILY_EPOCH)).toBe(1)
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

describe('다음 판까지(9h 37m — D-1202-12 ④)', () => {
  const at = (iso: string) => Date.parse(iso)
  it('UTC 자정까지 남은 시간을 분 내림으로 \'9h 37m\', 1시간 미만 \'37m\', 1분 미만 \'<1m\' — 시각처럼 읽히는 hh:mm(콜론)은 없다', () => {
    expect(nextDailyLeft(at('2026-12-10T14:23:00Z'))).toBe('9h 37m')
    expect(nextDailyLeft(at('2026-12-10T12:00:00Z'))).toBe('12h 0m')
    expect(nextDailyLeft(at('2026-12-10T12:01:00Z'))).toBe('11h 59m')
    expect(nextDailyLeft(at('2026-12-10T00:00:01Z'))).toBe('23h 59m')
    expect(nextDailyLeft(at('2026-12-10T23:00:00Z'))).toBe('1h 0m')
    expect(nextDailyLeft(at('2026-12-10T23:00:01Z'))).toBe('59m')
    expect(nextDailyLeft(at('2026-12-10T23:23:00Z'))).toBe('37m')
    expect(nextDailyLeft(at('2026-12-10T23:58:30Z'))).toBe('1m')
    expect(nextDailyLeft(at('2026-12-10T23:59:30Z'))).toBe('<1m')
    for (let m = 0; m < 1440; m += 7) expect(nextDailyLeft(at('2026-12-10T00:00:00Z') + m * 60_000)).not.toContain(':')
  })
})
