import { describe, expect, it } from 'vitest'
import { ALL_STATES, TOKENS, pathColor, potVisual } from './visual'

describe('상태 시각 문법(범례 스냅숏, D-1203-02 2)', () => {
  it('범례 표가 바뀌면 이 스냅숏이 깨진다(의도한 변경이면 문서·캡처와 함께 갱신)', () => {
    const legend = Object.fromEntries(
      ALL_STATES.map((s) => {
        const v = potVisual(s)
        return [s, `${v.sprite}|${v.ring ? `${v.ring.color}/${v.ring.width}` : '-'}|${v.outer ? 'outer' : ''}|${v.gray ? 'gray' : ''}|${v.faded ? 'faded' : ''}|${v.lift ? 'lift' : ''}|${v.badge ? `${v.badge.shape}:${v.badge.bg}` : '-'}`]
      }),
    )
    expect(legend).toEqual({
      idle: 'sprout-pot-base|-|||||-',
      reachable: 'sprout-pot-base|#fff4dc/2|||||-',
      faded: 'sprout-pot-base|-|||faded||-',
      picked: 'sprout-pot-base|#e0a43a/3|outer|||lift|number:#3a2410',
      right: 'sprout-pot-found|#3f7d30/3|||||check:#3f7d30',
      wrong: 'sprout-pot-base|#b5452b/3||gray|||cross:#b5452b',
      found: 'sprout-pot-found|-|||||-',
      missed: 'sprout-pot-base|#3a2410/3|||||letter:#3a2410',
      // 카드 771: 끝난 판의 결과 — 이기면 찾은 화분에 핀 꽃(그림 + 꽃), 지면 남은 화분이 마른 화분(그림)
      bloom: 'sprout-pot-found|-|||||-',
      dry: 'sprout-pot-dry|-|||||-',
    })
  })

  it('카드 771: 핀 꽃은 이긴 판의 화분(bloom)에만 — 같은 새싹 그림인 found와는 꽃으로 구별된다', () => {
    expect(ALL_STATES.filter((s) => potVisual(s).flower)).toEqual(['bloom'])
    expect(potVisual('found').sprite).toBe(potVisual('bloom').sprite)
  })

  it('이중 부호: 색이 있는 상태는 모두 모양 부호(배지·흐림·들어 올림·그림)도 따로 가진다', () => {
    for (const s of ALL_STATES) {
      const v = potVisual(s)
      if (!v.ring || s === 'reachable') continue
      expect([s, v.badge !== null || v.lift || v.faded || v.sprite !== 'sprout-pot-base']).toEqual([s, true])
    }
  })

  it('놓친 덩굴은 정답·오답 색을 쓰지 않는다(같은 계열 혼동 제거)', () => {
    const miss = [potVisual('missed').ring!.color, potVisual('missed').badge!.bg, pathColor('missed')]
    for (const c of miss) expect([TOKENS.brick, TOKENS.leaf, TOKENS.gold]).not.toContain(c)
  })
})
