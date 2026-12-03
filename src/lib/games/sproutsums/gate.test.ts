/**
 * Sprout Sums G2 퇴화 관문(D-1202-17 (c), #383) — 결정적, 표본 없음.
 * 1) 364판 전수: 덩굴 40개를 다시 계산해 K = 요일 K, 판 관문 전부 통과, 날짜 시드로 다시 만들면 같은 판
 * 2) 풀 관문: 무작위 정확 확률 ≤1%, 요일별 탐욕 p90 ≤30, × 칸만 ≤5%, 같은 식 중복 0, 판정 유일
 * 3) 오답 검사: 손으로 만든 퇴화 판이 각 사유로 떨어진다
 */
import { describe, expect, it, vi } from 'vitest'
import { todayUTC } from '@/lib/dailyDate'
import { VINES, judge, parseBoard, solve, valueMap, vineIndex, type SproutBoard } from './engine'
import { DAILY_K, DAILY_POOL, POOL_SIZE, LAUNCH_SLOTS, dailyBoard, dailyIndex, isDailyOpen, jumpSolutions, dailyK, dailyNumber, dateAt, generateSlot, greedyBandAt, kAt, weekdayAt } from './daily'
import { formatBoard } from './engine'
import { dailySeed } from '@/lib/games/equate/engine'
import { GATE, blindTapClears, comb, gradeBoard, greedyChecks, lastGap, randomClearProb, subsetBotClears, TOP_DOWN } from './generator'
import { groupReport, percentile } from './report'

const boards = DAILY_POOL.map(parseBoard)
const sols = boards.map(solve)

describe('364판 전수', () => {
  it('풀 크기 364, 같은 판 없음', () => {
    expect(DAILY_POOL).toHaveLength(POOL_SIZE)
    expect(new Set(DAILY_POOL).size).toBe(POOL_SIZE)
    expect(new Set(boards.map((b) => b.tags.map((t) => t.op + t.n).join(''))).size).toBe(POOL_SIZE)
  })
  it('판마다 전수 재계산한 해 수 = 그날 요일 K', () => {
    sols.forEach((s, i) => expect([i, s.length]).toEqual([i, kAt(i)]))
  })
  it('판마다 관문 통과 + 슬롯 탐욕 범위 + 마지막 한 개 ≤ 25', () => {
    boards.forEach((b, i) => {
      expect([i, gradeBoard(b, kAt(i))]).toEqual([i, null])
      const [lo, hi] = greedyBandAt(i)
      const g = greedyChecks(sols[i])
      expect(g >= lo && g <= hi).toBe(true)
      expect(lastGap(sols[i])).toBeLessThanOrEqual(GATE.lastGapMax)
    })
  })
  it('날짜 시드로 다시 만들면 같은 풀(생성기 결정성)', () => {
    for (let i = 0; i < POOL_SIZE; i++) expect([i, formatBoard(generateSlot(i) as SproutBoard)]).toEqual([i, DAILY_POOL[i]])
  })
})

describe('출시 슬롯 0·1 상향(D-1202-19 8-(a))', () => {
  it('슬롯 0·1: 탐욕 검사 ≤ 24 · 점프 정답 ≤ 1', () => {
    for (let i = 0; i < LAUNCH_SLOTS.count; i++) {
      expect(greedyChecks(sols[i])).toBeLessThanOrEqual(LAUNCH_SLOTS.greedyMax)
      expect(jumpSolutions(boards[i])).toBeLessThanOrEqual(LAUNCH_SLOTS.jumpMax)
    }
  })
  // EPOCH 12-05 → 12-03(오너 12-03 '오늘 오후 공개'): 판은 날짜 시드라 같은 날짜의 판은 대부분 그대로(347/362) — 바뀐 15일은
  // 출시 슬롯 해제(12-05)와 13주 탐욕 밴드 주기가 이틀 밀린 날(2027년 2-25·26, 3-04·05, 5-27·28, 6-03·04, 8-26·27, 9-02·03, 11-25·26 — 2·3·5·6·8·9·11월 14일)뿐. 지문은 새 풀 기준으로 다시 고정.
  it('나머지 362판 지문 고정(EPOCH 12-03 풀)', () => {
    expect(dailySeed(DAILY_POOL.slice(LAUNCH_SLOTS.count).join('\n')).toString(16)).toBe('860967b5')
  })
})

describe('풀 관문', () => {
  it('무작위로 다 찾을 정확 확률 ≤ 1% (K=2 0.77%·3 0.10%·4 0.016%), K=1은 탈락', () => {
    expect(randomClearProb(2)).toBeCloseTo(comb(38, 2) / comb(40, 4), 12)
    expect(randomClearProb(2)).toBeCloseTo(0.00769, 5)
    expect(randomClearProb(3)).toBeCloseTo(0.00101, 5)
    expect(randomClearProb(4)).toBeCloseTo(0.000164, 6)
    expect(randomClearProb(1)).toBeCloseTo(0.075, 6)
    for (const k of Object.values(DAILY_K)) expect(randomClearProb(k)).toBeLessThanOrEqual(GATE.randomMax)
    expect(randomClearProb(1)).toBeGreaterThan(GATE.randomMax)
  })
  it('요일별 탐욕 봇 검사 수 p90 ≤ 30, 13주에 1주는 31~40(아래쪽 덩굴도 정답)', () => {
    for (let wd = 0; wd < 7; wd++) {
      const idx = boards.map((_, i) => i).filter((i) => weekdayAt(i) === wd)
      expect(idx).toHaveLength(52)
      const g = idx.map((i) => greedyChecks(sols[i]))
      expect([wd, percentile(g, 0.9)]).toEqual([wd, Math.min(percentile(g, 0.9), GATE.greedyP90Max)])
      expect(g.filter((x) => x > GATE.greedyP90Max)).toHaveLength(4)
    }
  })
  it('× 칸만 보기·일자만·삼각만 봇 클리어 ≤ 5%, 차례로 긋기 0', () => {
    for (let wd = 0; wd < 7; wd++) {
      const idx = boards.map((_, i) => i).filter((i) => weekdayAt(i) === wd)
      const r = groupReport(idx.map((i) => DAILY_POOL[i]), idx.map(kAt))
      expect(r.xOnly).toBeLessThanOrEqual(GATE.xOnlyMax)
      expect(r.straightOnly).toBeLessThanOrEqual(GATE.subsetOnlyMax)
      expect(r.triangleOnly).toBeLessThanOrEqual(GATE.subsetOnlyMax)
      expect(r.blindTap).toBe(0)
    }
  })
  it('같은 식 중복 해 0 — 해끼리 꼬리표 묶음이 모두 다르다', () => {
    boards.forEach((b, i) => {
      const bags = sols[i].map((v) => VINES[v].map((c) => b.tags[c].op + b.tags[c].n).sort().join(','))
      expect(new Set(bags).size).toBe(bags.length)
    })
  })
  it('판정 유일 — 덩굴 40개 × 긋는 순서 6가지 모두 판정이 솔버와 같고, 덩굴 아닌 80개는 실수가 아니다', () => {
    const perms = (v: readonly number[]) => [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map((p) => p.map((j) => v[j]))
    boards.forEach((b, i) => {
      const want = new Set(sols[i])
      VINES.forEach((v, vi) => {
        for (const cells of perms(v)) expect(judge(b, cells).kind === 'found').toBe(want.has(vi))
      })
      // 목표 값을 내는 덩굴은 해 목록뿐(같은 값의 다른 덩굴 없음)
      expect(valueMap(b.start, b.tags).get(b.target)).toEqual(sols[i])
    })
    let nonVines = 0
    for (let a = 0; a < 10; a++)
      for (let c = a + 1; c < 10; c++)
        for (let d = c + 1; d < 10; d++)
          if (vineIndex([a, c, d]) < 0) {
            nonVines++
            expect(judge(boards[0], [a, c, d]).kind).toBe('not-vine')
          }
    expect(nonVines).toBe(80)
  })
})

describe('날짜', () => {
  it('출시일 12-03(목) = #1 · 0번 판 · K=3, 12-05(토) K=4, 12-07(월) K=2', () => {
    expect(dailyIndex('2026-12-03')).toBe(0)
    expect(dailyNumber('2026-12-03')).toBe(1)
    expect(dailyK('2026-12-03')).toBe(3)
    expect(dailyK('2026-12-05')).toBe(4)
    expect(dailyK('2026-12-07')).toBe(2)
    expect(dailyK('2026-12-09')).toBe(3)
    expect(dateAt(363)).toBe('2027-12-01')
    expect(dailyIndex('2027-12-02')).toBe(0)
    expect(dailyBoard('2027-12-02')).toEqual(boards[0])
  })
  it('잘못된 날짜도 던지지 않고 열리지 않은 날로 본다', () => {
    expect(dailyIndex('nope')).toBe(0)
    expect(isDailyOpen('nope')).toBe(false)
    expect(dailyNumber('2026-11-01')).toBe(1)
  })
  it('오답 검사(결함 ①): 12-03 07:07 KST(= UTC 12-02 22:07) — 데일리는 아직 닫혀 있고 363번 판으로 감기지 않는다', () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2026-12-02T22:07:00Z'))
      const today = todayUTC()
      expect(today).toBe('2026-12-02')
      expect(isDailyOpen(today)).toBe(false)
      expect(dailyIndex(today)).toBe(0)
      expect(dailyBoard(today)).toEqual(boards[0])
      vi.setSystemTime(new Date('2026-12-03T00:00:00Z'))
      expect(isDailyOpen(todayUTC())).toBe(true)
      expect(dailyIndex(todayUTC())).toBe(0)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('오답 검사 — 손으로 만든 퇴화 판은 관문에서 떨어진다', () => {
  const p = (s: string) => parseBoard(s)
  it('모두 +1: 덩굴 40개가 다 정답(K 불일치)', () => {
    const b = p('9|+1+1+1+1+1+1+1+1+1+1|12')
    expect(solve(b)).toHaveLength(40)
    expect(gradeBoard(b, 4)).toBe('k-mismatch')
  })
  it('해가 1개인 판(K=1)은 무작위 7.5%로 탈락', () => {
    const tags = p('2|x3-2x4+6/3/4+8-1x6/9|10').tags
    const [target] = [...valueMap(2, tags)].find(([t, s]) => s.length === 1 && t >= 10 && t <= 99) as [number, number[]]
    expect(gradeBoard({ start: 2, tags, target }, 1)).toBe('random')
  })
  it('정답 덩굴이 한 칸(1번)을 지나 한 줄에 몰린 판 → 공통 칸', () => {
    const b = p('6|+6+3+2/5+2/5/3-1+6x3|17') // 해 012·014·148 — 모두 칸 1
    expect(gradeBoard(b, 3)).toBe('common-cell')
  })
  it('쌍둥이 식(같은 꼬리표 묶음)', () => {
    expect(gradeBoard(p('7|x1/7x8+6x5x5-6+7+7+4|12'), 4)).toBe('twin')
  })
  it('해가 전부 × 칸을 지남 → × 칸만 보기 봇이 깸', () => {
    const b = p('2|x3-2x4+6/3/4+8-1x6/9|10')
    expect(subsetBotClears('x-only', b, solve(b))).toBe(true)
    expect(gradeBoard(b, 2)).toBe('x-only')
  })
  it('해가 전부 일자 / 전부 삼각', () => {
    expect(gradeBoard(p('6|-2x5+9/9+7/3/5-9+3+4|14'), 2)).toBe('straight-only')
    expect(gradeBoard(p('8|+3x1+7-3-1-5+6/5-4+1|10'), 3)).toBe('triangle-only')
  })
  it('아래에서부터 차례로 그으면 실수 3 전에 다 찾는 판', () => {
    const b = p('4|x3x5/7-7x4x3+1-8+8-1|12')
    expect(gradeBoard(b, 3)).toBe('blind-tap')
    expect(blindTapClears(solve(b), TOP_DOWN)).toBe(false)
  })
  it('암산 범위 밖 중간값(>200)', () => {
    expect(gradeBoard(p('6|+6+7/5/4+8x1-9x9x4/8|27'), 3)).toBe('big-step')
  })
  it('목표가 10..99 밖', () => {
    const b = p('9|+1+1+1+1+1+1+1+1+1+1|12')
    const tags = p('2|x3-2x4+6/3/4+8-1x6/9|10').tags
    const hit = [...valueMap(2, tags)].find(([t, s]) => s.length === 2 && (t < 10 || t > 99))
    expect(hit).toBeDefined()
    expect(gradeBoard({ start: 2, tags, target: (hit as [number, number[]])[0] }, 2)).toBe('target-range')
    expect(b.target).toBe(12)
  })
})
