import { describe, expect, it } from 'vitest'
import { dailyKey } from './daily'
import { dailyEvents, fgReturnBucket, parseFgVisit, setClearEvent, trackDaily, visitKey, type FgVisit, type FgStorage } from './events'

const SK = 'best:fence-garden'
const rec = (lastDay: string | null, day = '', events: string[] = []): FgVisit => ({ lastDay, fired: { day, events } })

class FakeStorage implements FgStorage {
  m = new Map<string, string>()
  broken = false
  getItem(k: string) {
    if (this.broken) throw new Error('blocked')
    return this.m.get(k) ?? null
  }
  setItem(k: string, v: string) {
    if (this.broken) throw new Error('blocked')
    this.m.set(k, v)
  }
}

describe('꽃담 진행 이벤트 — 순수 규칙', () => {
  it('저장 키는 `${storageKey}:visit` 하나, 없음·깨짐·이상한 모양은 빈 기록', () => {
    expect(visitKey(SK)).toBe('best:fence-garden:visit')
    for (const raw of [null, '', '{', '42', '[]', '{"lastDay":"어제"}']) expect(parseFgVisit(raw)).toEqual(rec(null))
    expect(parseFgVisit('{"lastDay":"2026-12-10","fired":{"day":"2026-12-10","events":["fg_daily_start",3]}}')).toEqual(rec('2026-12-10', '2026-12-10', ['fg_daily_start']))
  })

  it('재방문 버킷: 1일 / 2~7일 / 8일 이상(말랑 sl_return_*과 같은 경계)', () => {
    expect([1, 2, 7, 8, 30].map(fgReturnBucket)).toEqual(['fg_return_d1', 'fg_return_d2_7', 'fg_return_d2_7', 'fg_return_d8p', 'fg_return_d8p'])
  })

  it('세트 판 깸은 판 번호만(이벤트명 20자 이하 — worker가 자른다)', () => {
    expect(setClearEvent(1)).toBe('fg_set_clear_1')
    expect(setClearEvent(12)).toBe('fg_set_clear_12')
    expect(setClearEvent(12).length).toBeLessThanOrEqual(20)
  })

  it('첫 시작은 fg_daily_start만, 다음 날 시작은 + fg_return_d1, 같은 판 날짜의 두 번째 시작은 없음', () => {
    const a = dailyEvents(rec(null), '2026-12-10', 'start')
    expect(a.events).toEqual(['fg_daily_start'])
    expect(dailyEvents(a.next, '2026-12-10', 'start').events).toEqual([])
    expect(dailyEvents(a.next, '2026-12-11', 'start').events).toEqual(['fg_daily_start', 'fg_return_d1'])
    expect(dailyEvents(a.next, '2026-12-14', 'start').events).toEqual(['fg_daily_start', 'fg_return_d2_7'])
    expect(dailyEvents(a.next, '2026-12-25', 'start').events).toEqual(['fg_daily_start', 'fg_return_d8p'])
  })

  it('오답 검사: fg_daily_done은 그 판 날짜로 1회 — 두 번째 완료·더 이른 날짜 판(새 날 판을 연 뒤)은 0', () => {
    const s = dailyEvents(rec(null), '2026-12-10', 'start').next
    const d = dailyEvents(s, '2026-12-10', 'done')
    expect(d.events).toEqual(['fg_daily_done'])
    expect(d.next.lastDay).toBe('2026-12-10')
    expect(dailyEvents(d.next, '2026-12-10', 'done').events).toEqual([])
    const s11 = dailyEvents(d.next, '2026-12-11', 'start').next
    expect(dailyEvents(s11, '2026-12-10', 'done').events).toEqual([])
    expect(dailyEvents(s11, '2026-12-10', 'start').events).toEqual([])
  })

  it('done은 lastDay를 바꾸지 않는다(시작 없이 잡힌 완료가 다음 시작의 재방문 판정을 지우지 않게)', () => {
    expect(dailyEvents(rec('2026-12-10'), '2026-12-11', 'done').next.lastDay).toBe('2026-12-10')
  })

  it('trackDaily: :visit 기록이 없으면 기존 :daily 기록 날짜를 전날 플레이로 본다(배포 전 12-10 진행분)', () => {
    const st = new FakeStorage()
    st.setItem(dailyKey(SK), JSON.stringify({ date: '2026-12-10', turns: 4 }))
    expect(trackDaily(st, SK, '2026-12-11', 'start')).toEqual(['fg_daily_start', 'fg_return_d1'])
    expect(JSON.parse(st.getItem(visitKey(SK))!)).toEqual({ lastDay: '2026-12-11', fired: { day: '2026-12-11', events: ['fg_daily_start', 'fg_return_d1'] } })
    expect(trackDaily(st, SK, '2026-12-11', 'start')).toEqual([])
    expect(trackDaily(st, SK, '2026-12-11', 'done')).toEqual(['fg_daily_done'])
    expect(trackDaily(st, SK, '2026-12-11', 'done')).toEqual([])
  })

  it('저장소를 못 쓰면 이벤트 0(중복 방지가 안 되므로 쏘지 않는다)', () => {
    const st = new FakeStorage()
    st.broken = true
    expect(trackDaily(st, SK, '2026-12-10', 'start')).toEqual([])
    expect(trackDaily(st, SK, '2026-12-10', 'done')).toEqual([])
  })
})
