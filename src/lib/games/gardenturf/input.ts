/**
 * Garden Turf 입력 판정(순수). 꽃담 정원의 '누른 채 끌어 변 고르기 → 떼면 확정, 누른 곳으로 되돌리면 취소' 문법을 따른다
 * (상수 값도 같게: 탭 12px · 끌기 24px · 주축 30°). 꽃담 정원 파일은 고치지 않으려고 여기 따로 둔다.
 */
import type { Side } from './engine'

/** 이 거리 미만이면 탭. 한 번 넘었다가 돌아오면 취소. */
export const TAP_PX = 12
/** 이 거리부터 끈 방향을 변으로 본다. */
export const DRAG_PX = 24
/** 주축에서 이 각도 안이어야 방향으로 친다(대각선은 미리보기 없음). */
export const AXIS_DEG = 30
const TAN_AXIS = Math.tan((AXIS_DEG * Math.PI) / 180)

/** 끈 방향 → 변. 화면 아래가 +y. 짧거나 대각선이면 null. */
export function dragSide(dx: number, dy: number): Side | null {
  if (Math.hypot(dx, dy) < DRAG_PX) return null
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  if (ax >= ay) {
    if (ay > ax * TAN_AXIS) return null
    return dx > 0 ? 1 : 3
  }
  if (ax > ay * TAN_AXIS) return null
  return dy > 0 ? 2 : 0
}

/**
 * 탭한 점이 말 칸 중심에서 어느 쪽인가(칸 단위 dx, dy). 쐐기(대각선으로 나눈 4방향).
 * 칸 중심 0.25칸 안(말 몸 위)이거나 1.6칸 밖이면 null — 몸 위 탭은 아무 일 없음.
 */
export function wedgeSide(dx: number, dy: number): Side | null {
  const d = Math.hypot(dx, dy)
  if (d < 0.25 || d > 1.6) return null
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 1 : 3
  return dy > 0 ? 2 : 0
}

export type FencePress = { start: Side | null; moved: boolean; side: Side | null }

/** 누른 순간: 손잡이 점이나 말 주변 쐐기에서 고른 변(없으면 null). */
export function fencePressStart(start: Side | null): FencePress {
  return { start, moved: false, side: start }
}

/** 누른 점에서 (dx, dy) 화면 px만큼 움직였을 때. 끌면 끈 방향, 한 번 움직였다가 누른 곳으로 돌아오면 취소(null). */
export function fencePressMove(st: FencePress, dx: number, dy: number): FencePress {
  const d = Math.hypot(dx, dy)
  const moved = st.moved || d >= TAP_PX
  if (d >= DRAG_PX) return { start: st.start, moved, side: dragSide(dx, dy) }
  if (d < TAP_PX) return { start: st.start, moved, side: moved ? null : st.start }
  return { start: st.start, moved, side: st.side }
}
