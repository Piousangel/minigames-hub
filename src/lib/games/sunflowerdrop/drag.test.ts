import { describe, expect, it } from 'vitest'
import { shotFromDrag } from '@/lib/games/dusksling/engine'
import { CANCEL_PX, dragShot } from './drag'

// #678 ②: 터치 1세기를 남은 거리에 맞춰 줄이면(최소 2px) 엔진 취소 문턱 2.5×1세기가 5px까지 내려가
// 손가락이 살짝 미끄러지기만 해도 약한 점프가 나갔다. 취소 문턱은 픽셀 고정값으로 따로 둔다.
describe('dragShot — 취소 문턱은 픽셀 고정', () => {
  it('문턱은 10px 이상', () => {
    expect(CANCEL_PX).toBeGreaterThanOrEqual(10)
  })

  it('1세기 2px(아주 좁은 자리): 6px·9px 미끄러짐은 점프가 아니다(엔진 그대로면 점프)', () => {
    expect(shotFromDrag(0, 6, 2)).not.toBeNull() // 고치기 전 동작 — 이 줄이 실패하면 엔진이 바뀐 것
    expect(dragShot(0, 6, 2)).toBeNull()
    expect(dragShot(6, 6, 2)).toBeNull()
    expect(dragShot(0, CANCEL_PX - 0.5, 2)).toBeNull()
  })

  it('문턱을 넘으면 엔진과 같은 조준(각도·세기 diff 0)', () => {
    for (const unit of [2, 4, 5.6, 10]) {
      for (const [dx, dy] of [
        [-20, 40],
        [0, CANCEL_PX + 30],
        [15, 90],
        [-60, 10],
      ]) {
        const L = Math.hypot(dx, dy)
        if (L < Math.max(CANCEL_PX, 2.5 * unit)) continue
        expect(dragShot(dx, dy, unit)).toEqual(shotFromDrag(dx, dy, unit))
      }
    }
  })

  it('1세기가 큰 마우스(10px)는 엔진 문턱(25px)이 그대로 이긴다', () => {
    expect(dragShot(0, 20, 10)).toBeNull()
    expect(shotFromDrag(0, 20, 10)).toBeNull()
    expect(dragShot(0, 26, 10)).toEqual(shotFromDrag(0, 26, 10))
  })
})
