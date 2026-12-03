import { describe, it, expect } from 'vitest'
import { dailyAccess } from './daily'

describe('dailyAccess(출시 게이트)', () => {
  it('오답 검사: 출시 전에는 ?daily=1 이어도 토글·Daily 시작 모두 없다', () => {
    expect(dailyAccess('', '2026-12-16')).toEqual({ toggle: false, startDaily: false })
    expect(dailyAccess('?daily=1', '2026-12-16')).toEqual({ toggle: false, startDaily: false })
    expect(dailyAccess('?daily=0', '2026-12-16')).toEqual({ toggle: false, startDaily: false })
  })
  it('출시일부터 토글이 보이고 ?daily=1일 때만 Daily로 시작', () => {
    expect(dailyAccess('', '2026-12-17')).toEqual({ toggle: true, startDaily: false })
    expect(dailyAccess('?daily=1', '2026-12-17')).toEqual({ toggle: true, startDaily: true })
    expect(dailyAccess('?daily=preview', '2027-01-01').startDaily).toBe(true)
  })
  it('?daily=preview는 출시 전에도 Daily로 연다 · 잘못된 날짜는 닫힘', () => {
    expect(dailyAccess('?daily=preview', '2026-12-01')).toEqual({ toggle: true, startDaily: true })
    expect(dailyAccess('', 'garbage')).toEqual({ toggle: false, startDaily: false })
  })
})
