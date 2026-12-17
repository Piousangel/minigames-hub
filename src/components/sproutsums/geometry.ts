import { CELLS } from '@/lib/games/sproutsums/engine'

/**
 * 화단 기하(판 너비 = 100 단위). 가운데 줄 4칸이 너비를 채운다. 벌집 세로 간격 = √3/2 × 칸 너비.
 * 화단(SproutSums)과 연출 층(BloomLayer·bloomFx)이 같은 좌표를 쓴다(카드 771에서 SproutSums.tsx 밖으로 옮김 — 값은 그대로).
 */
export const W = 25
export const ROW_STEP = W * 0.866
export const HEX_W = W * 0.92
export const HEX_H = HEX_W * 1.1547
export const BED_H = 2 * ROW_STEP + HEX_H + 2
export const potCenter = (k: number) => {
  const { row, col } = CELLS[k]
  return { x: row === 1 ? (col + 0.5) * W : (col + 1) * W, y: 1 + HEX_H / 2 + row * ROW_STEP }
}
