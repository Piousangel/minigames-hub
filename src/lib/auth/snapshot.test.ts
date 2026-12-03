// 스냅샷 읽기·적용·되돌리기 오답 검사(#418): 제외 키가 올라감 · 미래 날짜가 올라감 · 병합 전 사본 없이 덮음 · 되돌리기가 원상복구 못 함.
import { describe, expect, it } from 'vitest'
import { applyMerged, BACKUP_KEY, fitToLimit, readLocal, snapshotBytes, undoLastMerge } from './snapshot'
import { SYNC_MAX_BYTES } from './syncSchema'

function mem(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init))
  return {
    get length() {
      return m.size
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    dump: () => Object.fromEntries(m),
  }
}

describe('readLocal', () => {
  it('화이트리스트만, never·제외 키·미래 날짜는 빼고', () => {
    const s = mem({
      'best:snake': '10',
      'stats:snake': '{"plays":1,"wins":0}',
      favorites: '["snake"]',
      'recent:games': '[]',
      'lb:name': 'Me',
      vid: 'abc',
      'snake:muted': '1',
      'best:reactor': '99',
      'best:word-guess:daily': '{}',
      'best:splice:mode': '"daily"',
      'quest:2026-12-09': '["snake"]',
      'quest:2026-12-03': '["snake"]',
    })
    expect(Object.keys(readLocal(s, '2026-12-03')).sort()).toEqual(['best:snake', 'quest:2026-12-03', 'stats:snake'])
  })
})

describe('applyMerged / undoLastMerge', () => {
  it('바뀐 키만 쓰고, 그 전에 사본을 남기며, 되돌리면 원래대로(추가된 키는 지움)', () => {
    const before = { 'best:snake': '10', 'played:all': '["snake"]' }
    const s = mem({ ...before, favorites: '["x"]' })
    const merged = { 'best:snake': '25', 'played:all': '["snake"]', 'stats:2048': '{"plays":3,"wins":0}' }
    expect(applyMerged(s, before, merged, 1)).toBe(2)
    expect(s.getItem(BACKUP_KEY)).not.toBeNull()
    expect(s.getItem('best:snake')).toBe('25')
    expect(undoLastMerge(s)).toBe(2)
    expect(s.dump()).toEqual({ ...before, favorites: '["x"]' })
  })

  it('바뀐 게 없으면 아무것도 쓰지 않는다(사본도)', () => {
    const s = mem({ 'best:snake': '10' })
    expect(applyMerged(s, { 'best:snake': '10' }, { 'best:snake': '10' }, 1)).toBe(0)
    expect(s.getItem(BACKUP_KEY)).toBeNull()
  })
})

describe('fitToLimit', () => {
  it('64KB를 넘으면 오래된 quest부터 빼고 기록 키는 남긴다', () => {
    const items: Record<string, string> = { 'best:snake': '10' }
    for (let i = 0; i < 2000; i++) items[`quest:${new Date(Date.UTC(2020, 0, 1) + i * 86_400_000).toISOString().slice(0, 10)}`] = '["snake","2048","sudoku"]'
    expect(snapshotBytes(items)).toBeGreaterThan(SYNC_MAX_BYTES)
    const out = fitToLimit(items)
    expect(snapshotBytes(out)).toBeLessThanOrEqual(SYNC_MAX_BYTES)
    expect(out['best:snake']).toBe('10')
    expect(out['quest:2020-01-01']).toBeUndefined()
    const lastQuest = Object.keys(items).filter((k) => k.startsWith('quest:')).sort().at(-1)!
    expect(out[lastQuest]).toBeDefined()
  })
})
