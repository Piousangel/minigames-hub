import { shotFromDrag, type Shot } from '@/lib/games/dusksling/engine'

/**
 * 끌기 → 조준(#678 ②). 엔진 `shotFromDrag`의 취소 문턱은 2.5×1세기라, 터치 1세기를 남은 거리에 맞춰 줄이면(최소 2px)
 * 문턱이 5px까지 내려가 손가락이 살짝 미끄러지기만 해도 약한 점프가 나갔다. 취소 문턱을 픽셀 고정값으로 따로 두고,
 * 문턱을 넘은 끌기는 엔진 환산 그대로(각도·세기 diff 0) 쓴다. 엔진·판 수치는 바꾸지 않는다.
 */
export const CANCEL_PX = 12

export function dragShot(dx: number, dy: number, unit: number): Shot | null {
  if (Math.hypot(dx, dy) < CANCEL_PX) return null
  return shotFromDrag(dx, dy, unit)
}
