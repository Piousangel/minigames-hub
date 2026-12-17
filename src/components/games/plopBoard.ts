/**
 * Plop Landing 판 크기·구도 상수(카드 759). 엔진을 import하지 않는다 — 로딩 중 첫 판 그림(PlopPoster)이
 * 모든 게임 페이지가 받는 GameRenderer 청크에 들어가므로 엔진까지 끌고 가지 않게 따로 둔다. plopFeel이 그대로 다시 내보낸다.
 */

/** 논리 해상도(캔버스 좌표) */
export const VW = 390
export const VH = 640
/** 섬 윗면의 화면 y. 380이면 판 아래 40%가 비어 보였다 → 내린다(엔진 좌표는 그대로). */
export const SURF_Y = 428
/** 대기·충전 중 캐릭터 화면 x. 예전엔 78 - lead 36 = 42라 링(반지름 60)이 판 왼쪽에서 잘렸다. */
export const READY_X = 66
/** 충전 링 반지름·두께(외곽선 포함) */
export const RING_R = 56
export const RING_W = 12

// ── 1366 첫 화면: 판 폭 = 위쪽 실제 높이를 뺀 세로 공간에 맞춘다 ──
export const BOARD_GAP_BOTTOM = 16 // 판 아래 그림자·여백
const RATIO = VW / VH
/** 판 폭(px). top = 판 윗변의 문서 y. 위 높이를 모르면 예전 식(80svh). 짧은 가로 화면은 50svh 아래로 줄이지 않는다. */
export function boardWidthPx(view: { w: number; h: number }, containerW: number, top: number | null): number {
  if (top === null) return Math.min(containerW, 0.8 * view.h * RATIO)
  return Math.min(containerW, Math.max(0.5 * view.h * RATIO, (view.h - top - BOARD_GAP_BOTTOM) * RATIO))
}
/** boardWidthPx와 같은 식의 CSS(svh 단위 — 모바일 주소창 높이 변화에도 흔들리지 않게) */
export function boardWidthCss(top: number | null): string {
  const r = RATIO.toFixed(4)
  if (top === null) return `min(100%, calc(80svh * ${r}))`
  return `min(100%, max(calc(50svh * ${r}), calc((100svh - ${Math.round(top) + BOARD_GAP_BOTTOM}px) * ${r})))`
}
