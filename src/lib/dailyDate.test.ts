import { afterEach, describe, expect, it, vi } from 'vitest'
import { msUntilNextLocalDay, todayLocal, todayUTC } from './dailyDate'
import { formatCountdown, msUntilNextUTCDay } from './dailyStreak'

describe('todayLocal', () => {
  afterEach(() => vi.useRealTimers())
  it('현지 시각 기준 날짜(UTC와 하루 어긋날 수 있다)', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 20, 23, 30)) // 현지 11-20 23:30
    expect(todayLocal()).toBe('2026-11-20')
    vi.setSystemTime(new Date(2026, 10, 21, 0, 5)) // 현지 11-21 00:05
    expect(todayLocal()).toBe('2026-11-21')
  })
  it('월·일은 두 자리로 채운다', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 0, 5, 12, 0))
    expect(todayLocal()).toBe('2026-01-05')
  })
  it('todayUTC는 그대로 UTC 날짜', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(Date.UTC(2026, 10, 20, 23, 30)))
    expect(todayUTC()).toBe('2026-11-20')
  })
})

// 카드 821: 말랑 미끄럼길(현지 자정, D3) 쪽 'Next daily'가 UTC 자정이 아니라 현지 자정을 센다.
// 시간대는 실행 환경의 것이라 TZ를 바꿔 고정한다(Node는 실행 중 TZ 변경을 Date에 바로 반영한다).
describe('msUntilNextLocalDay — 고정 시계·시간대', () => {
  const prevTZ = process.env.TZ
  const inTZ = (tz: string) => {
    process.env.TZ = tz
  }
  afterEach(() => {
    if (prevTZ === undefined) delete process.env.TZ
    else process.env.TZ = prevTZ
  })
  const cd = (iso: string) => formatCountdown(msUntilNextLocalDay(Date.parse(iso)))

  it('Asia/Seoul 23:30 KST → 30분 뒤 바뀐다(UTC 기준이면 09:30:00으로 틀렸다)', () => {
    inTZ('Asia/Seoul')
    expect(cd('2026-12-18T14:30:00Z')).toBe('00:30:00')
    expect(formatCountdown(msUntilNextUTCDay(Date.parse('2026-12-18T14:30:00Z')))).toBe('09:30:00') // 옛 계산
  })
  it('Asia/Seoul 00:30 KST(이미 새 판) → 다음 판까지 23:30:00(옛 계산은 08:30:00)', () => {
    inTZ('Asia/Seoul')
    expect(cd('2026-12-18T15:30:00Z')).toBe('23:30:00')
    expect(formatCountdown(msUntilNextUTCDay(Date.parse('2026-12-18T15:30:00Z')))).toBe('08:30:00')
  })
  it('America/Los_Angeles 17:00 PST → 07:00:00(UTC 자정은 이미 지남)', () => {
    inTZ('America/Los_Angeles')
    expect(cd('2026-12-19T01:00:00Z')).toBe('07:00:00')
  })
  it('서머타임 시작일(23시간)·끝나는 날(25시간)도 달력 자정까지', () => {
    inTZ('America/Los_Angeles')
    expect(cd('2027-03-14T08:30:00Z')).toBe('22:30:00') // 3-14 00:30 PST → 3-15 00:00 PDT
    expect(cd('2026-11-01T07:30:00Z')).toBe('24:30:00') // 11-01 00:30 PDT → 11-02 00:00 PST
  })
  it('현지 자정 정각이면 하루 뒤(새 판이 막 나왔다)', () => {
    inTZ('Asia/Seoul')
    expect(cd('2026-12-18T15:00:00Z')).toBe('24:00:00')
  })
})
