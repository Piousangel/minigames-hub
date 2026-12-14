import { describe, expect, it } from 'vitest'
import { DROP_RETRY, DROP_START, FRESH, resetEvents, shotEvents } from './events'

describe('Sunflower Drop 이벤트(시작·끝·재시도)', () => {
  it('한 판: 첫 점프에 시작 1회, 끝날 때 결과 1회 — 둘째 점프·끝난 뒤 다시 불러도 겹치지 않는다', () => {
    const a = shotEvents(FRESH, 'aim')
    expect(a.events).toEqual([DROP_START])
    const b = shotEvents(a.mark, 'aim')
    expect(b.events).toEqual([])
    const c = shotEvents(b.mark, 'bloom')
    expect(c.events).toEqual(['win'])
    expect(shotEvents(c.mark, 'fail').events).toEqual([])
  })

  it('한 번에 끝난 판은 시작과 결과를 함께 보낸다(실패 = lose)', () => {
    expect(shotEvents(FRESH, 'bloom').events).toEqual([DROP_START, 'win'])
    expect(shotEvents(FRESH, 'fail').events).toEqual([DROP_START, 'lose'])
  })

  it('재시도: 점프한 정원을 다시 열 때만. 다른 정원으로 가거나 점프 전 다시 열기는 0', () => {
    const played = shotEvents(FRESH, 'fail').mark
    expect(resetEvents(played, true)).toEqual([DROP_RETRY])
    expect(resetEvents(played, false)).toEqual([])
    expect(resetEvents(FRESH, true)).toEqual([])
  })
})
