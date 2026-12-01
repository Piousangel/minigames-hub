import { describe, expect, it } from 'vitest'
import { clearGarden, emptyProgress, isOpen, openGarden, parseProgress, progressKey, serializeProgress } from './progress'

describe('꽃담 정원 진행 저장(#289)', () => {
  it('저장 키 = best:<slug>:set — 기존 규칙(best:<slug>, `${storageKey}:…`)을 따르고 다른 게임 키와 겹치지 않는다', () => {
    expect(progressKey('best:fence-garden')).toBe('best:fence-garden:set')
  })

  it('빈 진행: 1번 판, 최고 기록 12칸 모두 없음, 1번 판만 열림', () => {
    const p = emptyProgress()
    expect(p).toEqual({ v: 1, cur: 0, best: Array(12).fill(null) })
    expect(isOpen(p, 0)).toBe(true)
    expect(isOpen(p, 1)).toBe(false)
  })

  it('판을 깨면 최고 기록(적은 턴)이 남고 다음 판이 열린다, 더 많은 턴은 최고를 바꾸지 않는다', () => {
    let r = clearGarden(emptyProgress(), 0, 4)
    expect(r).toMatchObject({ newBest: true, prevBest: null })
    expect(r.next.best[0]).toBe(4)
    expect(isOpen(r.next, 1)).toBe(true)
    r = clearGarden(r.next, 0, 5)
    expect(r).toMatchObject({ newBest: false, prevBest: 4 })
    expect(r.next.best[0]).toBe(4)
    r = clearGarden(r.next, 0, 3)
    expect(r).toMatchObject({ newBest: true, prevBest: 4 })
    expect(r.next.best[0]).toBe(3)
  })

  it('열린 판만 열 수 있다(잠긴 판을 열려 하면 그대로)', () => {
    const p = emptyProgress()
    expect(openGarden(p, 2)).toBe(p)
    const q = clearGarden(p, 0, 3).next
    expect(openGarden(q, 1).cur).toBe(1)
  })

  it('직렬화 → 복원 왕복이 같다', () => {
    const p = openGarden(clearGarden(emptyProgress(), 0, 3).next, 1)
    expect(parseProgress(serializeProgress(p))).toEqual(p)
  })

  it('손상·다른 형식·범위 밖 값은 빈 진행 또는 안전한 값으로 복원(던지지 않음)', () => {
    expect(parseProgress(null)).toEqual(emptyProgress())
    expect(parseProgress('{broken')).toEqual(emptyProgress())
    expect(parseProgress('42')).toEqual(emptyProgress())
    expect(parseProgress(JSON.stringify({ v: 2, cur: 3, best: [] }))).toEqual(emptyProgress())
    // 칸 수가 모자라면 null로 채우고, 이상한 값(0·음수·소수·문자)은 버린다
    const p = parseProgress(JSON.stringify({ v: 1, cur: 1, best: [3, 0, -1, 2.5, 'x'] }))
    expect(p.best).toEqual([3, null, null, null, null, null, null, null, null, null, null, null])
    expect(p.cur).toBe(1)
    // 잠긴 판을 가리키는 cur은 열린 마지막 판으로 당긴다
    expect(parseProgress(JSON.stringify({ v: 1, cur: 9, best: [3] })).cur).toBe(1)
    expect(parseProgress(JSON.stringify({ v: 1, cur: 99, best: Array(12).fill(4) })).cur).toBe(11)
  })
})
