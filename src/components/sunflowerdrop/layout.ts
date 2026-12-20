import { H, P_MAX, W } from '@/lib/games/dusksling/engine'

/**
 * Sunflower Drop 판 구도·크기(카드 761 D4, 표시만). 엔진 좌표(15×18)·판 정의는 그대로 두고, 늘 비어 있던 위쪽 하늘 줄을
 * viewBox에서 덜어 같은 높이에 물체를 18/14 ≈ 1.29배로 키운다. 가장 높은 판(정원 4 해바라기 y 12, 윗변 13)도 한 줄 여유가 남는다
 * (layout.test가 판마다 확인). 아주 센 수직 점프만 꼭대기에서 잠깐 판 위로 나갔다 들어온다 — 그때는 판 위 끝에 화살표를 띄운다.
 * 카드 761 D7: 이 15:14는 판 '요소'의 비율로 남고, 그 안에 무엇을 얼마나 크게 그릴지는 정원별 카메라(camera.ts)가 viewBox로 고른다.
 */
export const CROP_TOP = 4
export const VIEW_ROWS = H - CROP_TOP
export const VIEW_BOX = `0 ${CROP_TOP} ${W} ${VIEW_ROWS}`

/**
 * 판 높이 = 화면 높이 − RESERVE_PX. 판 위 틀(제목·목표·정원 줄, 390 ≈ 250px·1366 ≈ 261px) + 간격 8 + 당김 띠 96 + 여유.
 * 예전엔 lg가 400(띠 아래 결과 버튼 줄 48px 몫)이었는데, 결과 버튼을 폰처럼 띠 안에 띄우면서 둘 다 370이 됐다.
 * 폭 상한 28rem·하한 180px은 예전 그대로(하한 이유: SunflowerDrop.tsx 주석).
 */
export const RESERVE_PX = 370
export const MIN_W_PX = 180
export const MAX_W_PX = 448

/** 판 감싸개 max-width(CSS). --drop-vh = 100svh(지원 시) 또는 100vh. */
export const BOARD_MAX_W = `min(${MAX_W_PX}px, max(${MIN_W_PX}px, calc((var(--drop-vh) - ${RESERVE_PX}px) * ${W} / ${VIEW_ROWS})))`

/** BOARD_MAX_W와 같은 식(px). availW = 판이 쓸 수 있는 가로 폭(화면 − 좌우 여백). */
export function boardWidth(availW: number, vh: number): number {
  return Math.min(availW, MAX_W_PX, Math.max(MIN_W_PX, ((vh - RESERVE_PX) * W) / VIEW_ROWS))
}

export const boardHeight = (width: number) => (width * VIEW_ROWS) / W

/** 터치·펜이 화면 맨 아래 몇 px까지는 잘 안 닿으니 그만큼 덜 끌어도 세기 15 */
export const PULL_EDGE_PX = 8
/** 1세기 하한 — 아주 좁은 자리에서 손떨림이 세기를 흔들지 않게 */
export const MIN_UNIT_PX = 2

/**
 * 끌기 1세기(px). 식은 예전 SunflowerDrop.tsx unitFor 그대로이고, 카드 761 D7에서 카메라와 무관함을 분명히 하려고 뺐다:
 * boardPxW는 판 '요소'의 화면 폭이다(카메라 viewBox가 아니라 — 요소는 정원마다 같은 크기). 칸 크기 = 요소 폭 ÷ W, 1세기 = 26px 칸에서 10px.
 * 터치·펜은 누른 곳에서 보이는 화면 아래 끝까지 남은 거리가 세기 15에 닿도록 줄인다. 마우스는 창 밖까지 끌리니 그대로.
 * 그래서 같은 손가락 움직임 = 같은 (각도, 세기) = 같은 엔진 점프다(정원·카메라·비행 중 확대와 무관 — SunflowerDrop.test).
 */
export function pullUnit(boardPxW: number, mouse: boolean, clientY: number, viewBottom: number): number {
  const base = (10 * (boardPxW / W)) / 26
  if (mouse) return base
  return Math.min(base, Math.max(MIN_UNIT_PX, (viewBottom - clientY - PULL_EDGE_PX) / P_MAX))
}
