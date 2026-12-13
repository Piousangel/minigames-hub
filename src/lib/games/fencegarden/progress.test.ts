import { describe, expect, it } from 'vitest'
import { GARDEN_SET } from './garden'
import { FENCE_SET_SEEDS } from './generator'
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

  // #295 리뷰 ② 지적 1: 판별 기록은 판 번호(index)에 묶인다 → 세트 시드·순서가 바뀌면 v1 옛 기록이 다른 판에 붙는다.
  // 시드 목록을 문자 그대로 박아 둔다. 이 테스트가 깨지면 세트를 바꾼 것 — progress v를 올리고 옛 값을 옮기는 테스트를 함께 쓴다.
  it('v1 진행 형식이 가리키는 세트 = 시드 [141, 88, 55, 66, 122, 145, 152, 91, 164, 155, 52, 144] 그대로(스냅숏)', () => {
    const V1_SEEDS = [141, 88, 55, 66, 122, 145, 152, 91, 164, 155, 52, 144]
    expect(FENCE_SET_SEEDS).toEqual(V1_SEEDS)
    expect(GARDEN_SET.map((g) => g.seed)).toEqual(V1_SEEDS)
    expect(GARDEN_SET.map((g) => g.min)).toEqual([3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4])
    expect(emptyProgress().v).toBe(1)
  })

  // #295 리뷰 ② 지적 3: 저장 턴은 그 판에서 나올 수 있는 값(min ≤ t ≤ 턴 한도 min+2)만 복원한다.
  it('판별 최고 턴은 min ≤ t ≤ min+2만 복원(최소보다 적거나 한도보다 많으면 null — New best가 영영 안 뜨는 판 방지)', () => {
    const best = [2, 3, 5, 6, 3, 3, 3, 4, 6, 7, 99, 1]
    const p = parseProgress(JSON.stringify({ v: 1, cur: 0, best }))
    // 1번(min 3) 2→null · 2번 3 · 3번 5 · 4번 6→null · 5·6번 3 · 7번(min 4) 3→null · 8번 4 · 9번 6 · 10번 7→null · 11번 99→null · 12번 1→null
    expect(p.best).toEqual([null, 3, 5, null, 3, 3, null, 4, 6, null, null, null])
  })
})
