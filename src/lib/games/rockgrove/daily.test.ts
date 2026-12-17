import { describe, expect, it, vi } from 'vitest'
import { DAILY_ROCKS, decodeRocks, encodeRocks, TABLE_DAYS, TABLE_FROM, todayPuzzle } from './daily'
import { dailyPuzzle, puzzleHash } from './engine'
import { GOLDEN } from './golden'

// 카드 #711 PR-B 체크리스트 ③(#719 리뷰 engine.ts:342-369): 최악 날 첫 생성 331ms → 미리 계산.
// 오답 검사: 공개 화면이 쓰는 todayPuzzle이 생성기를 그대로 부르면(표 없음) 최악 날 첫 방문이 300ms를 넘어 빨강,
// 표가 생성기와 한 날이라도 다르면 빨강(표가 낡음 — 실패 메시지의 새 표로 바꾼다).
const DATES = Array.from({ length: TABLE_DAYS }, (_, i) => new Date(Date.UTC(2026, 11, 23 + i)).toISOString().slice(0, 10))
/** 364일 중 캐시가 빈 첫 생성이 가장 무거운 날(같은 궤도 판 8개를 차례로 만듦, 데스크톱 node 312ms) */
const WORST = '2027-07-17'

describe('바위 셈 숲 오늘의 판 표(미리 계산)', () => {
  it('표 = 생성기: 364일(2026-12-23~2027-12-21) 모두 바위·답·판 지문이 dailyPuzzle(date)와 같다', () => {
    expect(TABLE_FROM).toBe(DATES[0])
    const fresh = DATES.map((d) => encodeRocks(dailyPuzzle(d).rocks)).join(',')
    expect(DAILY_ROCKS, `표가 생성기와 다름 — DAILY_ROCKS를 다음 값으로:\n${fresh}`).toBe(fresh)
    for (const d of DATES) {
      const a = todayPuzzle(d)
      const b = dailyPuzzle(d)
      expect(a, d).toEqual(b)
      expect(puzzleHash(a), d).toBe(puzzleHash(b))
    }
  })

  it('골든 날(공개일)은 골든 판 지문·바위 그대로', () => {
    const p = todayPuzzle(GOLDEN.date)
    expect(puzzleHash(p)).toBe(GOLDEN.puzzleHash)
    expect(p.rocks).toEqual(GOLDEN.rocks)
  })

  it('표 밖 날짜(공개 전·2027-12-22부터)는 생성기 판, 없는 날짜는 던진다', () => {
    for (const d of ['2026-12-22', '2027-12-22', '2028-06-01']) expect(puzzleHash(todayPuzzle(d)), d).toBe(puzzleHash(dailyPuzzle(d)))
    expect(() => todayPuzzle('2027-02-30')).toThrow()
  })

  it('부호화 왕복: 칸 0~35·숫자 0~8', () => {
    const rocks = Array.from({ length: 36 }, (_, cell) => ({ cell, n: cell % 9 }))
    expect(decodeRocks(encodeRocks(rocks))).toEqual(rocks)
  })

  it(`최악 날(${WORST}) 첫 방문: 캐시가 빈 새 모듈에서도 30ms 안 (생성기만이면 300ms대)`, async () => {
    vi.resetModules()
    const fresh = await import('./daily')
    const t0 = performance.now()
    const p = fresh.todayPuzzle(WORST)
    const ms = performance.now() - t0
    expect(p.rocks.length).toBeGreaterThan(0)
    expect(ms).toBeLessThan(30)
  })
})
