// #430 리뷰 ① 재현 테스트(수정 전 코드에서 실패 확인): B1 garden:streak · B2 DailyStreak 모양 키 · M2 14일 지난 garden:done · M3 같은 날 더 좋은 기록 · M1 미등록 키.
import { describe, expect, it } from 'vitest'
import { mergeItems } from './merge'
import { mulberry32 } from '@/lib/today'
import { bumpStreak, currentStreak, nextDayUTC, type DailyStreak } from '@/lib/dailyStreak'
import { ruleFor } from './mergeRules'

const TODAY = '2026-12-03'
const back = (n: number) => new Date(Date.parse(TODAY + 'T00:00:00Z') - n * 86_400_000).toISOString().slice(0, 10)

describe('B1 garden:streak — 두 기기 연속을 이어 붙인다', () => {
  it('PC 12-02까지 30 + 폰 12-03 첫 완료 1 → 31 (늦은 쪽 채택이면 1)', () => {
    const k = 'garden:streak:acorn-hop'
    const m = mergeItems({ [k]: '{"last":"2026-12-02","n":30}' }, { [k]: '{"last":"2026-12-03","n":1}' }, TODAY)
    expect(JSON.parse(m[k])).toEqual({ last: '2026-12-03', n: 31 })
    const m2 = mergeItems({ [k]: '{"last":"2026-12-03","n":1}' }, { [k]: '{"last":"2026-12-02","n":30}' }, TODAY)
    expect(JSON.parse(m2[k])).toEqual({ last: '2026-12-03', n: 31 })
  })
  it('끊긴 구간은 잇지 않는다(12-01까지 30 + 12-03 1 → 1)', () => {
    const k = 'garden:streak:acorn-hop'
    const m = mergeItems({ [k]: '{"last":"2026-12-01","n":30}' }, { [k]: '{"last":"2026-12-03","n":1}' }, TODAY)
    expect(JSON.parse(m[k])).toEqual({ last: '2026-12-03', n: 1 })
  })
})

describe('B2 DailyStreak 모양 키(best:*:streak · <slug>:daily)', () => {
  for (const k of ['best:snake:streak', 'sonar:daily']) {
    it(`${k}: 12-02까지 30 + 12-03 1 → 31, maxStreak 31`, () => {
      const a = JSON.stringify({ lastDate: '2026-12-02', streak: 30, freezes: 1, maxStreak: 30 })
      const b = JSON.stringify({ lastDate: '2026-12-03', streak: 1, freezes: 0, maxStreak: 1 })
      for (const [L, R] of [[a, b], [b, a]]) {
        const s = JSON.parse(mergeItems({ [k]: L }, { [k]: R }, TODAY)[k])
        expect(s).toMatchObject({ lastDate: '2026-12-03', streak: 31, maxStreak: 31 })
      }
    })
  }

  it('property 2,000쌍: 한 사람이 두 기기로 번갈아 한 날들 → 합친 연속 ≥ 각 기기 현재 연속, 멱등', () => {
    const rng = mulberry32(430)
    for (let i = 0; i < 2000; i++) {
      // 실제 방문 날짜(오늘까지 연속 구간 몇 개)를 만들고 각 날을 A 또는 B 기기에 배정
      const days: string[] = []
      for (let n = 40; n >= 0; n--) if (rng() < 0.85) days.push(back(n))
      const run = (ds: string[]) => ds.reduce<DailyStreak | undefined>((s, d) => bumpStreak(s, d), undefined)
      const A = days.filter(() => rng() < 0.5)
      const B = days.filter((d) => !A.includes(d))
      const sa = run(A)
      const sb = run(B)
      if (!sa || !sb) continue
      const k = 'best:quadle:streak'
      const L = { [k]: JSON.stringify(sa) }
      const R = { [k]: JSON.stringify(sb) }
      const m = mergeItems(L, R, TODAY)
      const s = JSON.parse(m[k]) as DailyStreak
      const ctx = JSON.stringify({ i, sa, sb, s })
      expect(currentStreak(s, TODAY), ctx).toBeGreaterThanOrEqual(Math.max(currentStreak(sa, TODAY), currentStreak(sb, TODAY)))
      expect(s.maxStreak ?? 0, ctx).toBeGreaterThanOrEqual(Math.max(sa.maxStreak ?? 0, sb.maxStreak ?? 0))
      // 진짜 합친 연속(두 기기 날짜 합집합 재생)보다 과대는 프리즈로 건너뛴 날만큼(두 기기 합쳐 최대 4)
      const truth = run([...days].sort())!
      if (s.lastDate === truth.lastDate) expect(s.streak, ctx).toBeLessThanOrEqual(truth.streak + 4)
      expect(mergeItems(m, R, TODAY), ctx).toEqual(m)
      expect(mergeItems(m, L, TODAY), ctx).toEqual(m)
    }
  })
})

describe('M2 14일 지난 garden:done은 되살리지 않는다', () => {
  it('서버에만 있는 15일 전 garden:done은 받지 않는다', () => {
    const old = `garden:done:${back(15)}:acorn-hop`
    const recent = `garden:done:${back(3)}:acorn-hop`
    const v = '{"primary":{"value":5}}'
    const m = mergeItems({}, { [old]: v, [recent]: v }, TODAY)
    expect(m[old]).toBeUndefined()
    expect(m[recent]).toBe(v)
  })
})

describe('M3 같은 날 하루 기록은 더 좋은 쪽', () => {
  it('unblock: 같은 날 moves 적은 쪽, snake: 같은 날 score 높은 쪽', () => {
    const u = 'best:unblock:daily'
    expect(JSON.parse(mergeItems({ [u]: '{"date":"2026-12-03","moves":9}' }, { [u]: '{"date":"2026-12-03","moves":6}' }, TODAY)[u]).moves).toBe(6)
    expect(JSON.parse(mergeItems({ [u]: '{"date":"2026-12-03","moves":6}' }, { [u]: '{"date":"2026-12-03","moves":9}' }, TODAY)[u]).moves).toBe(6)
    const s = 'best:snake:daily'
    expect(JSON.parse(mergeItems({ [s]: '{"date":"2026-12-03","score":4}' }, { [s]: '{"date":"2026-12-03","score":11}' }, TODAY)[s]).score).toBe(11)
  })
})

describe('M1 표에 없는 키는 보내지도 받지도 않는다(기본 never)', () => {
  it('미등록 best:<slug>:<x>·새 slug는 never', () => {
    expect(ruleFor('best:tetris:combo')).toBe('never')
    expect(ruleFor('best:brand-new-game')).toBe('never')
    expect(mergeItems({}, { 'best:tetris:combo': '9' }, TODAY)).toEqual({})
  })
})

// 테스트 내부 사용 확인(린트)
void nextDayUTC
