import { describe, it, expect } from 'vitest'
import { dailyAccess } from './daily'

const CLOSED = { toggle: false, startDaily: false, record: false }
const PREVIEW = { toggle: true, startDaily: true, record: false }

describe('dailyAccess(출시 게이트)', () => {
  it('오답 검사: 출시 전 공개 경로(운영 빌드)는 ?daily=1·?daily=preview 모두 Classic — 토글·Daily·기록 0', () => {
    for (const q of ['', '?daily=1', '?daily=0', '?daily=preview']) expect(dailyAccess(q, '2026-12-16'), q).toEqual(CLOSED)
    expect(dailyAccess('?daily=preview', '2026-12-01', { dev: false, internal: false })).toEqual(CLOSED)
  })
  it('출시일부터 토글이 보이고 ?daily=1일 때만 Daily로 시작 · 기록 O', () => {
    expect(dailyAccess('', '2026-12-17')).toEqual({ toggle: true, startDaily: false, record: true })
    expect(dailyAccess('?daily=1', '2026-12-17')).toEqual({ toggle: true, startDaily: true, record: true })
    // 운영 공개 경로의 preview는 출시 뒤에도 특별 취급 없음(Classic 시작)
    expect(dailyAccess('?daily=preview', '2027-01-01')).toEqual({ toggle: true, startDaily: false, record: true })
  })
  it('미리보기는 비운영 빌드의 ?daily=preview 또는 /tools 내부 경로만 — 날짜 무관 Daily, 기록·이벤트·공유 0', () => {
    expect(dailyAccess('?daily=preview', '2026-12-01', { dev: true })).toEqual(PREVIEW)
    expect(dailyAccess('?daily=preview', '2026-12-20', { dev: true })).toEqual(PREVIEW)
    expect(dailyAccess('', '2026-12-01', { internal: true })).toEqual(PREVIEW)
    expect(dailyAccess('?daily=1', '2026-12-20', { internal: true })).toEqual(PREVIEW)
    expect(dailyAccess('', '2026-12-01', { dev: true })).toEqual(CLOSED)
    expect(dailyAccess('', 'garbage')).toEqual(CLOSED)
  })
})
