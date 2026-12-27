import { describe, it, expect } from 'vitest'
import { heroNewSlug, isNew, latestSlug, latestSlugs, NEW_WINDOW_DAYS } from './newGames'
import { gameMeta } from './games/gameMeta'

const now = Date.parse('2026-07-20T12:00:00Z')

describe('isNew', () => {
  it('오늘 추가는 NEW', () => {
    expect(isNew('2026-07-20', now)).toBe(true)
  })
  it('창(window) 경계 직전은 NEW', () => {
    expect(isNew('2026-07-02', now)).toBe(true) // 18일 전
  })
  it('창을 벗어나면 NEW 아님', () => {
    const old = new Date(now - (NEW_WINDOW_DAYS + 2) * 86_400_000).toISOString().slice(0, 10)
    expect(isNew(old, now)).toBe(false)
  })
  it('addedDate 없으면/손상되면 false', () => {
    expect(isNew(undefined, now)).toBe(false)
    expect(isNew('nope', now)).toBe(false)
  })
})

describe('latestSlug', () => {
  it('addedDate가 가장 늦은 게임을 고른다', () => {
    expect(latestSlug({ a: { addedDate: '2026-10-01' }, b: { addedDate: '2026-11-17' }, c: { addedDate: '2026-11-02' } })).toBe('b')
  })
  it('동률이면 나중에 선언된 게임, addedDate 없는 게임은 무시', () => {
    expect(latestSlug({ a: { addedDate: '2026-11-17' }, b: {}, c: { addedDate: '2026-11-17' } })).toBe('c')
  })
  it('addedDate가 하나도 없으면 null', () => {
    expect(latestSlug({ a: {}, b: {} })).toBeNull()
  })
  it('실제 gameMeta에서 항상 하나를 돌려준다', () => {
    expect(latestSlug()).toBeTruthy()
  })
})

describe('latestSlugs', () => {
  const meta = { a: { addedDate: '2026-10-01' }, b: { addedDate: '2026-11-17' }, c: { addedDate: '2026-11-02' }, d: { addedDate: '2026-11-17' }, e: {} }
  it('날짜 내림차순, 동률은 나중에 선언된 쪽이 앞, 날짜 없는 게임은 제외한다', () => {
    expect(latestSlugs(3, meta)).toEqual(['d', 'b', 'c'])
  })
  it('n이 더 크면 가진 만큼만, 0이면 빈 배열', () => {
    expect(latestSlugs(10, meta)).toEqual(['d', 'b', 'c', 'a'])
    expect(latestSlugs(0, meta)).toEqual([])
  })
  it('첫 항목은 latestSlug와 같다', () => {
    expect(latestSlugs(1, meta)[0]).toBe(latestSlug(meta))
  })
  it('실제 gameMeta에서 최대 3개, 중복 없이', () => {
    const l = latestSlugs(3)
    expect(l.length).toBeGreaterThan(0)
    expect(l.length).toBeLessThanOrEqual(3)
    expect(new Set(l).size).toBe(l.length)
  })
})

// #549(D-1209-05 ⑤): 홈 히어로 New 칸은 12-10 00:00 ~ 12-16 23:59 KST에만 꽃담, 12-17 00:00 KST에 latestSlug로 자동 복귀.
describe('heroNewSlug — 꽃담 기간 한정(KST 12-10~16)', () => {
  const kst = (s: string) => Date.parse(`${s}+09:00`)
  const latest = latestSlug(gameMeta)

  // #655: Sunflower Drop(12-14), #680: Moss Isle(12-19), Halve It(12-26), True Hue·Dead Level·Tile Bloom·Nectar Pour·Petal Stack·Meadow Peaks·Nonogram Bloom·Vine Link·Honeycomb Hexa·Dewdrop Pop·Bloom Cascade·Botanical Mahjong·Meadow FreeCell·Spider Bloom·Meadow Sudoku·Clover Klondike(12-27)이 들어와 → Clover Klondike.
  // latestSlug는 시각을 보지 않는다(addedDate 최대, 동률이면 나중 선언).
  it('전제: 기간 밖 기존 규칙은 addedDate가 가장 늦은 Clover Klondike을 고른다 — 꽃담(12-01)이 아니다', () => {
    expect(latest).toBe('clover-klondike')
    expect(latest).not.toBe('fence-garden')
    expect(gameMeta['fence-garden']?.addedDate).toBe('2026-12-01') // addedDate는 바꾸지 않는다
  })
  it('12-09 23:59 KST(기간 직전) = 기존 latestSlug', () => {
    expect(heroNewSlug(gameMeta, kst('2026-12-09T23:59:00'))).toBe(latest)
    expect(heroNewSlug(gameMeta, kst('2026-12-09T23:59:59.999'))).toBe('clover-klondike')
  })
  it('12-10 00:00 KST(기간 첫 순간) = fence-garden', () => {
    expect(heroNewSlug(gameMeta, kst('2026-12-10T00:00:00'))).toBe('fence-garden')
  })
  it('12-16 23:59 KST(기간 마지막) = fence-garden', () => {
    expect(heroNewSlug(gameMeta, kst('2026-12-16T23:59:00'))).toBe('fence-garden')
    expect(heroNewSlug(gameMeta, kst('2026-12-16T23:59:59.999'))).toBe('fence-garden')
  })
  it('12-17 00:00 KST(기간 끝) = 기존 latestSlug로 자동 복귀', () => {
    expect(heroNewSlug(gameMeta, kst('2026-12-17T00:00:00'))).toBe(latest)
    expect(heroNewSlug(gameMeta, kst('2026-12-17T00:00:00'))).toBe('clover-klondike')
  })
  it('꽃담 addedDate 주(12-01·12-02 KST)는 기간 밖 = 기존 규칙(Clover Klondike) — 기간 상수가 addedDate 쪽으로 어긋나면 여기서 잡힌다', () => {
    expect(heroNewSlug(gameMeta, kst('2026-12-01T12:00:00'))).toBe('clover-klondike')
    expect(heroNewSlug(gameMeta, kst('2026-12-02T23:59:00'))).toBe('clover-klondike')
  })
  it('기간 안이어도 meta에 꽃담이 없으면(비공개) 기존 규칙', () => {
    const meta = Object.fromEntries(Object.entries(gameMeta).filter(([s]) => s !== 'fence-garden'))
    expect(heroNewSlug(meta, kst('2026-12-12T12:00:00'))).toBe(latestSlug(meta))
  })
})
