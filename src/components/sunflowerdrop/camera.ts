import { H, LAUNCH_X, S, W, type Board, type Pt } from '@/lib/games/dusksling/engine'
import { GRASS_TOP, POT_TOP } from './artShapes'
import { CROP_TOP, VIEW_ROWS } from './layout'
import { HOME_REACH, HOME_TALL } from './mallang'

/**
 * Sunflower Drop 카메라(카드 761 D7, 표시만). 판 정의·칸·충돌·엔진 좌표는 그대로 두고, 판 SVG의 viewBox만 정원마다 고른다.
 * - 쉬는 카메라(restCam): 그 정원에서 실제로 쓰이는 영역(턱·몸 + 위 여유, 화분과 빛, 말랑이 집 자리)을 담는 가장 작은 화면.
 *   판 요소는 늘 15:14(layout)라 카메라도 같은 비율이다 — 요소 크기·위치가 정원마다 같아 끌기 입력(1세기 = 판 폭 ÷ W)이 그대로다.
 * - 비행 카메라(flightCams): 말랑이가 쉬는 화면 가장자리에 다가가면 지나온 길을 담도록 틱마다 물러난다. 길이 이어져 있어 카메라도
 *   끊김 없이 움직이고, 맞은 뒤에는 CAM_RETURN_MS 동안 쉬는 카메라로 돌아온다. 그래서 높은 포물선도 잘리지 않는다(camera.test).
 * 줄인 움직임에서는 비행 연출이 없어 늘 쉬는 카메라다.
 */

/** 판 SVG 좌표(1칸 = 1, y 아래로)의 직사각형 = viewBox */
export interface Cam {
  x: number
  y: number
  w: number
  h: number
}
/** y0 = 위, y1 = 아래 */
export interface Box {
  x0: number
  x1: number
  y0: number
  y1: number
}

/** 판 요소 가로:세로(layout 15:14 고정) */
export const ASPECT = W / VIEW_ROWS
/** 예전 고정 화면(카드 761 D4: 위쪽 4줄만 덜어 낸 15×14) */
export const BASE_CAM: Cam = { x: 0, y: CROP_TOP, w: W, h: VIEW_ROWS }
/** 카메라 아래 끝 — 풀 윗면(16.95) 아래 흙 띠를 조금 남긴다(화분 아래쪽은 흙 속이라 덜어도 된다 — 띠 무늬 17.36까지는 보인다). 카드 761 D8: 17.6 → 17.5 */
export const CAM_BOTTOM = 17.5
/**
 * 가장 높은 몸·턱 위 여유. 카드 761 D7은 0.3(맞음 찌그러짐·봉오리 꽃잎만 겨우)이라 탑 꼭대기 꽃이 위 테두리에 붙어 보였다.
 * D8: 0.7 — 봉오리 꽃잎 끝(칸 윗변)에서 화면 위 끝까지 화면 높이의 5% 넘게 빈다(camera.test). 그만큼 줄어든 배율은 CAM_BOTTOM과
 * 블록 그림 크기(art.tsx 안쪽 여백 0.05 → 0.03)로 되찾는다.
 */
export const HEADROOM = 0.7
/** 쉬는 카메라는 정원 안(0~W), 비행 카메라는 그림이 깔린 데까지(땅·하늘·정원 띠는 −1~W+1에 그린다) */
export const REST_X: readonly [number, number] = [0, W]
export const FLY_X: readonly [number, number] = [-1, W + 1]
/** 비행 중 말랑이 둘레 여유(칸) — 가장자리에 닿기 전에 물러나기 시작한다 */
export const FLY_MARGIN = 0.9
/** 맞은 뒤(또는 판 밖으로 나간 뒤) 쉬는 카메라로 돌아오는 시간 */
export const CAM_RETURN_MS = 450
/** 화분 빛(타원 반지름 0.78)이 화분 칸 밖으로 번지는 폭 */
const POT_GLOW = 0.28

const EMPTY: Box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity }
const union = (a: Box, b: Box): Box => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) })
const r3 = (n: number) => +n.toFixed(3)

export const viewBoxOf = (c: Cam) => `${r3(c.x)} ${r3(c.y)} ${r3(c.w)} ${r3(c.h)}`
/** 예전(15칸 폭) 대비 확대 배율 */
export const zoomOf = (c: Cam) => W / c.w
export const camBox = (c: Cam): Box => ({ x0: c.x, x1: c.x + c.w, y0: c.y, y1: c.y + c.h })
export const lerpCam = (a: Cam, b: Cam, k: number): Cam => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, w: a.w + (b.w - a.w) * k, h: a.h + (b.h - a.h) * k })

/** box를 담는 가장 작은 카메라: 비율 ASPECT, 아래 끝 CAM_BOTTOM 고정, 가로는 xr 안(넘치면 xr 폭까지만) */
export function fitCam(box: Box, xr: readonly [number, number]): Cam {
  const maxW = xr[1] - xr[0]
  let h = Math.max(CAM_BOTTOM - box.y0, (box.x1 - box.x0) / ASPECT)
  let w = h * ASPECT
  if (w > maxW) {
    w = maxW
    h = w / ASPECT
  }
  const cx = Math.min(xr[1] - w / 2, Math.max(xr[0] + w / 2, (box.x0 + box.x1) / 2))
  return { x: cx - w / 2, y: CAM_BOTTOM - h, w, h }
}

/** 정원에서 쓰이는 영역: 턱·몸 칸(+위 여유), 화분과 빛, 말랑이 집 자리(당김·찌그러짐·통통 뛰기·덧그림까지) */
export function contentBox(board: Board): Box {
  let b = EMPTY
  for (const [x, y] of [...board.fixed, ...board.bodies.flatMap((s) => s.cells)]) b = union(b, { x0: x, x1: x + 1, y0: H - y - 1 - HEADROOM, y1: H - y })
  for (const px of board.pots) b = union(b, { x0: Math.max(0, px - POT_GLOW), x1: Math.min(W, px + 1 + POT_GLOW), y0: POT_TOP - HEADROOM, y1: CAM_BOTTOM })
  const hx = LAUNCH_X / S
  return union(b, { x0: hx - HOME_REACH, x1: hx + HOME_REACH, y0: GRASS_TOP - HOME_TALL, y1: CAM_BOTTOM })
}

/** 쉬는 카메라 */
export const restCam = (board: Board): Cam => fitCam(contentBox(board), REST_X)

/** 정원 내용이 말랑이 집보다 왼쪽에 있으면 말랑이가 왼쪽을 본다(정원 3) */
export function facesLeft(board: Board): boolean {
  const c = contentBox(board)
  return (c.x0 + c.x1) / 2 < LAUNCH_X / S - 0.5
}

/**
 * 비행 카메라(틱 0~cut): 쉬는 카메라 ∪ 지금까지 지나온 길(+FLY_MARGIN)을 담는다. 지나온 길만 보므로(앞질러 보지 않음)
 * 처음 프레임에 튀지 않고, 길이 이어져 있어 한 틱에 말랑이가 움직인 만큼만 물러난다. 판 밖(−1 미만·W+1 초과)은 FLY_X에서 멈춘다.
 */
export function flightCams(rest: Cam, trace: readonly Pt[], cut: number): Cam[] {
  const out: Cam[] = []
  let box = camBox(rest)
  let cam = rest
  for (let i = 0; i <= cut && i < trace.length; i++) {
    const px = trace[i].x / S
    const py = H - trace[i].y / S
    const grown = union(box, { x0: px - FLY_MARGIN, x1: px + FLY_MARGIN, y0: py - FLY_MARGIN, y1: py + FLY_MARGIN })
    if (grown.x0 < box.x0 || grown.x1 > box.x1 || grown.y0 < box.y0) {
      box = grown
      cam = fitCam(box, FLY_X)
    }
    out.push(cam)
  }
  return out
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/**
 * 점프 중 지금 카메라. tick = 놓은 뒤 틱(음수면 0), afterMs = 맞은(길이 끝난) 순간부터 ms(그 전이면 음수).
 * 비행 중엔 그 틱의 비행 카메라, 맞은 뒤엔 마지막 비행 카메라에서 쉬는 카메라로 부드럽게 돌아온다.
 */
export function camAt(rest: Cam, cams: readonly Cam[], tick: number, afterMs: number): Cam {
  if (cams.length === 0) return rest
  if (afterMs < 0) return cams[Math.min(cams.length - 1, Math.max(0, tick))]
  const k = easeInOut(Math.min(1, afterMs / CAM_RETURN_MS))
  return k >= 1 ? rest : lerpCam(cams[cams.length - 1], rest, k)
}
