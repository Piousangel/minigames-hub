/**
 * #447 `best:fence-garden:daily` 정식 병합 규칙(D-1203-17) — { date, turns }: 늦은 날짜, 같은 날은 적은 턴, 형식 불일치는 로컬.
 * 오답 검사: #333의 임시 'local' 규칙에서는 아래 '다른 기기 오늘 기록'·'같은 날 적은 턴' 케이스가 빨강이다.
 */
import { describe, expect, it } from 'vitest'
import { mergeItems } from './merge'
import { registeredRule } from './mergeRules'

const K = 'best:fence-garden:daily'
const TODAY = '2026-12-12'
const rec = (date: string, turns: number) => JSON.stringify({ date, turns })
const merged = (local: string | undefined, remote: string) => mergeItems(local === undefined ? {} : { [K]: local }, { [K]: remote }, TODAY)[K]

describe('#447 best:fence-garden:daily 병합', () => {
  it('규칙 = dailyTurnsMin, 연속(:streak)은 기존 streak 그대로', () => {
    expect(registeredRule(K)).toBe('dailyTurnsMin')
    expect(registeredRule('best:fence-garden:streak')).toBe('streak')
    expect(registeredRule('best:fence-garden:set')).toBe('local')
  })

  it('기기 A 오늘 4턴 · 기기 B 어제 기록 → 병합 후 오늘 4턴(어느 기기에서 합쳐도)', () => {
    const a = rec('2026-12-12', 4)
    const b = rec('2026-12-11', 3)
    expect(merged(b, a)).toBe(a) // 기기 B가 서버(A 기록)를 받을 때 — 'local'이면 어제로 남아 '안 깸'
    expect(merged(a, b)).toBe(a)
  })

  it('같은 날 5턴 vs 4턴 → 4턴(양방향)', () => {
    const five = rec('2026-12-12', 5)
    const four = rec('2026-12-12', 4)
    expect(merged(five, four)).toBe(four)
    expect(merged(four, five)).toBe(four)
  })

  it('같은 날 같은 턴은 로컬 문자열 그대로(키 순서가 달라도 다시 쓰지 않음)', () => {
    const local = '{"turns":4,"date":"2026-12-12"}'
    expect(merged(local, rec('2026-12-12', 4))).toBe(local)
  })

  it('로컬이 없으면 서버 값', () => {
    expect(merged(undefined, rec('2026-12-12', 4))).toBe(rec('2026-12-12', 4))
  })

  it('형식 불일치는 로컬 유지', () => {
    const local = rec('2026-12-12', 5)
    for (const bad of ['garbage', '[]', '{"date":"2026-12-12"}', '{"date":"2026-12-12","moves":3}', rec('2026-12-12', 0), rec('2026-12-12', -1), rec('2026-12-12', 3.5), '{"date":"12/12","turns":3}', '{"date":20261212,"turns":3}'])
      expect([bad, merged(local, bad)]).toEqual([bad, local])
    // 로컬 쪽이 망가졌어도 건드리지 않는다(모르는 형식)
    for (const badLocal of ['garbage', '{"date":"2026-12-12","moves":3}', rec('2026-12-12', 0)])
      expect([badLocal, merged(badLocal, rec('2026-12-12', 3))]).toEqual([badLocal, badLocal])
  })

  it('서버 쪽 미래 날짜(오늘+1일 초과)는 받지 않는다', () => {
    const local = rec('2026-12-12', 5)
    expect(merged(local, rec('2026-12-20', 3))).toBe(local)
  })

  it('멱등 · 줄어들지 않음', () => {
    const cases = [rec('2026-12-12', 4), rec('2026-12-12', 5), rec('2026-12-11', 3), rec('2026-12-10', 6)]
    for (const l of cases)
      for (const r of cases) {
        const once = mergeItems({ [K]: l }, { [K]: r }, TODAY)
        expect(mergeItems(once, { [K]: r }, TODAY)).toEqual(once)
        const m = JSON.parse(once[K]) as { date: string; turns: number }
        for (const side of [l, r]) {
          const s = JSON.parse(side) as { date: string; turns: number }
          expect(m.date >= s.date).toBe(true)
          if (m.date === s.date) expect(m.turns).toBeLessThanOrEqual(s.turns)
        }
      }
  })
})
