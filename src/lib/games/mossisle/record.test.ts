import { describe, expect, it } from 'vitest'
import { createGame, runAngles, type Game } from './engine'
import { GOLDEN } from './golden'
import { isReplay, memoryRecords, recordFinish } from './record'

/** 골든 입력 열로 끝까지 둔 오늘의 판(done, 268점) */
const finishedDaily = (date: string = GOLDEN.date): Game => runAngles(createGame({ mode: 'daily', date }), GOLDEN.angles)
/** 고정 각도 연타로 고리 끝(over)이 난 오늘의 판 */
const overDaily = (date: string = GOLDEN.date): Game => runAngles(createGame({ mode: 'daily', date }), Array(30).fill(270))

describe('Moss Isle 오늘의 판 기록 정책 — 하루 1회(그날 첫 끝만)', () => {
  it('첫 판이 끝나면 기록, 같은 날 두 번째 판은 기록 안 됨(첫 기록 유지)', () => {
    const store = memoryRecords()
    expect(isReplay(store, GOLDEN.date)).toBe(false)
    const first = overDaily()
    expect(first.status).toBe('over')
    const r1 = recordFinish(store, first)
    expect(r1).toEqual({ recorded: true, record: { date: GOLDEN.date, score: first.score, best: first.best, status: 'over' } })
    expect(isReplay(store, GOLDEN.date)).toBe(true)

    const second = finishedDaily()
    expect(second.score).toBeGreaterThan(first.score) // 더 잘한 두 번째 판도
    const r2 = recordFinish(store, second)
    expect(r2).toEqual({ recorded: false, reason: 'replay', record: r1.record }) // 기록 안 됨
    expect(store.get(GOLDEN.date)).toEqual(r1.record)
  })

  it('같은 판을 두 번 넘겨도 첫 결정 그대로(두 번째 호출이 replay로 바뀌지 않는다)', () => {
    const store = memoryRecords()
    const g = finishedDaily()
    const a = recordFinish(store, g)
    expect(recordFinish(store, g)).toBe(a)
    expect(a.recorded).toBe(true)
    expect(store.get(GOLDEN.date)?.score).toBe(GOLDEN.score)
  })

  it('날짜가 다르면 따로 기록 · 판은 받은 날짜로 기록(끝낸 시각과 무관)', () => {
    const store = memoryRecords()
    expect(recordFinish(store, finishedDaily('2026-12-19')).recorded).toBe(true)
    expect(recordFinish(store, overDaily('2026-12-20')).recorded).toBe(true)
    expect(store.get('2026-12-19')?.status).toBe('done')
    expect(store.get('2026-12-20')?.status).toBe('over')
    expect(isReplay(store, '2026-12-21')).toBe(false)
  })

  it('끝나지 않은 판은 기록도 그날 칸 소비도 없다 · 연습은 기록 안 됨', () => {
    const store = memoryRecords()
    const g = createGame({ mode: 'daily', date: GOLDEN.date })
    runAngles(g, GOLDEN.angles.slice(0, 5))
    expect(g.status).toBe('play')
    expect(recordFinish(store, g)).toEqual({ recorded: false, reason: 'unfinished', record: null })
    expect(isReplay(store, GOLDEN.date)).toBe(false)

    const p = runAngles(createGame({ mode: 'practice', seed: 3 }), Array(30).fill(270))
    expect(p.status).toBe('over')
    expect(recordFinish(store, p)).toEqual({ recorded: false, reason: 'practice', record: null })
    expect(isReplay(store, GOLDEN.date)).toBe(false)

    // 그만둔 판 뒤의 첫 끝이 그날 기록이다
    expect(recordFinish(store, finishedDaily()).recorded).toBe(true)
  })
})
