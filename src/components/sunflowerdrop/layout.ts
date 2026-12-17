import { H, W } from '@/lib/games/dusksling/engine'

/**
 * Sunflower Drop 판 구도·크기(카드 761 D4, 표시만). 엔진 좌표(15×18)·판 정의는 그대로 두고, 늘 비어 있던 위쪽 하늘 줄을
 * viewBox에서 덜어 같은 높이에 물체를 18/14 ≈ 1.29배로 키운다. 가장 높은 판(정원 4 해바라기 y 12, 윗변 13)도 한 줄 여유가 남는다
 * (layout.test가 판마다 확인). 아주 센 수직 점프만 꼭대기에서 잠깐 판 위로 나갔다 들어온다 — 그때는 판 위 끝에 화살표를 띄운다.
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
