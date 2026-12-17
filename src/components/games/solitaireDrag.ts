/**
 * Solitaire 끌어 놓기 판정(카드 776 3차 — D6). 화면 좌표만 다룬다: 어느 카드를 끌 수 있는지, 끌린 카드가 어느 자리 위에 놓였는지.
 * 놓은 결과는 엔진의 기존 이동 함수(wasteToTableau·wasteToFoundation·tableauToTableau·tableauToFoundation)를 그대로 부른다 —
 * 합법 수 판정·점수·수 세기는 탭 이동과 같은 한 곳(엔진)에서 나온다. 탭 이동(고르기 → 놓기)은 그대로 둔다.
 */
import {
  type Card,
  type State,
  isValidRun,
  tableauToFoundation,
  tableauToTableau,
  wasteToFoundation,
  wasteToTableau,
} from '@/lib/games/solitaire/engine'

/** 끄는 카드: 버림 맨 위, 또는 줄 col의 index번째부터 맨 아래까지 */
export type DragSrc = { kind: 'waste' } | { kind: 'tableau'; col: number; index: number }
/** 놓는 자리: 줄 하나, 또는 기초(어느 기초 칸이든 — 탭처럼 엔진이 무늬에 맞는 기초로 보낸다) */
export type DropTarget = { kind: 'tableau'; col: number } | { kind: 'foundation' }

export interface Rect {
  left: number
  top: number
  width: number
  height: number
}
export interface DropZone {
  target: DropTarget
  rect: Rect
}

/** 누른 뒤 이만큼(px) 움직여야 끌기가 된다 — 그 전에 떼면 예전처럼 탭(고르기·놓기). 손가락 떨림(4~6px)보다 크게. */
export const DRAG_SLOP_PX = 8
/** 끌린 맨 앞 카드가 자리와 이만큼(카드 넓이 대비) 겹쳐야 그 자리에 놓인다 — 그보다 적으면 아무 데도 아님(제자리로) */
export const MIN_OVERLAP = 0.12

export const isDragStart = (dx: number, dy: number): boolean => dx * dx + dy * dy >= DRAG_SLOP_PX * DRAG_SLOP_PX

/** 이 카드를 끌 수 있나 — 버림 맨 위 카드, 또는 앞면이고 거기부터 맨 아래까지가 엔진이 옮길 수 있는 줄(isValidRun) */
export function canDrag(s: State, src: DragSrc): boolean {
  if (s.status !== 'playing') return false
  if (src.kind === 'waste') return s.waste.length > 0
  const col = s.tableau[src.col]
  if (!col || src.index < 0 || src.index >= col.length) return false
  return isValidRun(col.slice(src.index))
}

/** 끌리는 카드(맨 앞부터) */
export function draggedCards(s: State, src: DragSrc): Card[] {
  if (src.kind === 'waste') return s.waste.slice(-1)
  return s.tableau[src.col]?.slice(src.index) ?? []
}

/** 두 사각형이 겹친 넓이(px²) */
export function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left)
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top)
  return w > 0 && h > 0 ? w * h : 0
}

const sameTarget = (t: DropTarget, src: DragSrc) => src.kind === 'tableau' && t.kind === 'tableau' && t.col === src.col

/**
 * 끌린 맨 앞 카드(card — 지금 화면 자리)가 놓인 자리. 가장 많이 겹친 자리를 고르고, 같으면 카드 가운데와 더 가까운 자리.
 * 겹침이 카드 넓이의 MIN_OVERLAP 미만이거나 가장 많이 겹친 곳이 출발 줄이면 null(제자리로 돌아간다).
 */
export function pickDropTarget(card: Rect, zones: readonly DropZone[], src: DragSrc): DropTarget | null {
  const cx = card.left + card.width / 2
  const cy = card.top + card.height / 2
  let best: { zone: DropZone; area: number; dist: number } | null = null
  for (const zone of zones) {
    const area = overlapArea(card, zone.rect)
    if (area <= 0) continue
    const zx = zone.rect.left + zone.rect.width / 2
    const zy = zone.rect.top + Math.min(zone.rect.height, card.height) / 2
    const dist = Math.hypot(cx - zx, cy - zy)
    if (!best || area > best.area || (area === best.area && dist < best.dist)) best = { zone, area, dist }
  }
  if (!best || best.area < MIN_OVERLAP * card.width * card.height) return null
  return sameTarget(best.zone.target, src) ? null : best.zone.target
}

/** 놓은 결과 — 엔진의 기존 이동 함수. 못 놓으면 같은 판(참조 그대로)이다(탭 이동과 같은 규칙: 기초에는 맨 아래 한 장만). */
export function dropOnto(s: State, src: DragSrc, target: DropTarget): State {
  if (src.kind === 'waste') return target.kind === 'foundation' ? wasteToFoundation(s) : wasteToTableau(s, target.col)
  if (target.kind === 'tableau') return tableauToTableau(s, src.col, src.index, target.col)
  return src.index === s.tableau[src.col].length - 1 ? tableauToFoundation(s, src.col) : s
}
