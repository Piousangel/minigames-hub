/**
 * Sliding Puzzle 손맛·끝나는 순간(카드 827 2차):
 * - 1차: 마지막 타일이 자리에 들어간 뒤 1~15가 차례로 밝아지는 완성 판을 먼저 보이고, 결과 창은 RESULT_DELAY_MS 뒤.
 * - 2차: 나무 조각 '톡'·1px 눌림, 제자리 들어갈 때 이어 맞춤 음(chainPitch)·튀어 오름,
 *   한 줄(1~4, 5~8, 9~12, 13~15) 완성 꽃, 안 붙은 타일 3px 끄덕임 + 빈칸 반짝임, 결과 창 다음 목표 문구.
 * 모두 화면 전용 순수 함수·상수(엔진·섞기·이동 수·저장 키 diff 0, Math.random·Date 미사용).
 */
import { chainPitch } from '@/lib/games/g2048/garden'
import { SIZE, type SlidingState } from '@/lib/games/sliding/engine'

/** 타일 미끄럼(.tile-slide = --dur-fast 120ms) — 물결은 마지막 타일이 도착한 뒤 시작한다 */
export const TILE_SLIDE_MS = 120
/** 물결에서 다음 타일까지(ms) */
export const WAVE_STEP_MS = 40
/** 타일 하나가 밝아졌다 돌아오는 시간(ms) — CSS sl-wave와 같다 */
export const WAVE_MS = 260

/** 끝 → 결과 창(ms). 물결(120 + 14×40 + 260 = 940ms)이 끝난 뒤 */
export const RESULT_DELAY_MS = 1000

/** 나무 조각 미끄러짐 '톡' 배율(공용 tick 300Hz 삼각파) */
export const WOOD_PITCH = 0.85

/** 안 붙은 타일이 빈칸 쪽으로 끄덕이는 거리(px) */
export const NUDGE_PX = 3

/** 연출 길이(ms) — CSS 애니메이션 길이와 같다 */
export const FEEL_MS = {
  /** 미끄러져 멈출 때 1px 눌림 */
  settle: 160,
  /** 제자리에 들어간 타일 살짝 튐 */
  pop: 280,
  /** 안 붙은 타일 3px 끄덕임·빈칸 반짝임 */
  nudge: 240,
  /** 한 줄 완성 꽃 */
  rowBloom: 560,
  /** 완성 시 16번째 모서리 조각 등장 */
  corner16: 360,
} as const

/** 타일 value(1..15)의 물결 시작 지연(ms) */
export function waveDelay(value: number): number {
  return TILE_SLIDE_MS + (value - 1) * WAVE_STEP_MS
}

/** 타일 value(1..15)가 자기 자리(value - 1)에 있는지 */
export function isTileInPlace(tiles: readonly number[], value: number): boolean {
  return value >= 1 && value <= SIZE * SIZE - 1 && tiles[value - 1] === value
}

/** 행 r(0..3)이 다 맞았는지. 마지막 행(r=3)은 13·14·15가 제자리에 있고 빈칸이 끝(15)이면 완성 */
export function isRowComplete(tiles: readonly number[], row: number): boolean {
  if (row < 0 || row >= SIZE) return false
  const start = row * SIZE
  const end = row === SIZE - 1 ? SIZE * SIZE - 1 : start + SIZE
  for (let i = start; i < end; i++) {
    if (tiles[i] !== i + 1) return false
  }
  return row === SIZE - 1 ? tiles[SIZE * SIZE - 1] === 0 : true
}

/** 현재 완성된 행 번호 목록(0..3) */
export function completedRows(tiles: readonly number[]): number[] {
  const rows: number[] = []
  for (let r = 0; r < SIZE; r++) if (isRowComplete(tiles, r)) rows.push(r)
  return rows
}

/** 이번 이동으로 새로 완성된 행 번호 목록(0..3) */
export function newlyCompletedRows(before: readonly number[], after: readonly number[]): number[] {
  const rows: number[] = []
  for (let r = 0; r < SIZE; r++) {
    if (!isRowComplete(before, r) && isRowComplete(after, r)) rows.push(r)
  }
  return rows
}

/** 안 붙은 타일(tileIndex)을 눌렀을 때 빈칸(emptyIndex) 쪽으로 끄덕일 변위(px) */
export function nudgeOffset(tileIndex: number, emptyIndex: number): { dx: number; dy: number } {
  const tr = Math.floor(tileIndex / SIZE)
  const tc = tileIndex % SIZE
  const er = Math.floor(emptyIndex / SIZE)
  const ec = emptyIndex % SIZE
  return {
    dx: Math.sign(ec - tc) * NUDGE_PX,
    dy: Math.sign(er - tr) * NUDGE_PX,
  }
}

/** 한 번 미끄러진 뒤 화면 연출 재료(엔진 결과만 읽는다) */
export interface SlideFeel {
  seq: number
  /** 방금 미끄러진 타일 번호(1..15) */
  movedValue: number
  /** 방금 제자리에 들어갔는지 */
  landedInPlace: boolean
  /** 이어서 제자리에 맞춘 횟수(끊기면 0) */
  chain: number
  /** 제자리 맞춤 음 배율(chainPitch) */
  matchPitch: number
  /** 이번 수로 새로 완성된 줄(0..3) */
  newRows: number[]
  solved: boolean
}

export function slideFeel(
  before: SlidingState,
  after: SlidingState,
  prevChain: number,
  seq: number,
): SlideFeel | null {
  if (before === after) return null
  const prevEmpty = before.tiles.indexOf(0)
  const movedValue = after.tiles[prevEmpty]
  if (!movedValue) return null
  const landedInPlace = !isTileInPlace(before.tiles, movedValue) && isTileInPlace(after.tiles, movedValue)
  const chain = landedInPlace ? prevChain + 1 : 0
  return {
    seq,
    movedValue,
    landedInPlace,
    chain,
    matchPitch: landedInPlace ? chainPitch(chain) : 1,
    newRows: newlyCompletedRows(before.tiles, after.tiles),
    solved: after.solved,
  }
}

/** 안 붙은 타일 누름 연출 재료 */
export interface BlockedTapFeel {
  seq: number
  value: number
  dx: number
  dy: number
}

/** 결과 창 다음 목표 문구(기존 Best 값만 사용, 새 저장 키 0) */
export interface ResultGoalNote {
  kind: 'new-best' | 'tied' | 'gap'
  text: string
}

export function resultGoalNote(moves: number, prevBest: number): ResultGoalNote {
  if (prevBest <= 0 || moves < prevBest) {
    return { kind: 'new-best', text: 'New best!' }
  }
  if (moves === prevBest) {
    return { kind: 'tied', text: `Tied your best (${prevBest})` }
  }
  const diff = moves - prevBest
  return {
    kind: 'gap',
    text: `${diff} ${diff === 1 ? 'move' : 'moves'} above your best (${prevBest})`,
  }
}

/** 줄 완성 꽃 4송이 위치(행 폭 기준 %) */
export const ROW_BLOOM_SPOTS = [12, 37, 63, 88] as const
