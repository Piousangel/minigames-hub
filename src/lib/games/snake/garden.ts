/**
 * Snake 리마스터(#272) — '정원 지도'와 '연속 먹기 음'. 순수 함수, 이번 판 메모리에만 산다(저장 키 0).
 * engine.ts(점수·이동·충돌)는 건드리지 않고, 틱 전후 상태를 비교해 기록만 한다.
 */
import type { Point, SnakeState } from './engine'

/** 직전 먹기 뒤 이 틱 수 안(≤)에 또 먹으면 '연속'. 130ms 틱 기준 ≈1.8초. */
export const EAT_STREAK_TICKS = 14
/** 연속 먹기 음 단계 상한(0부터). */
export const MAX_EAT_STEP = 6
/** 단계별 음정(반음) — 5음 음계라 어느 단계에서 끊겨도 어울린다. */
const STEP_SEMITONES = [0, 2, 4, 7, 9, 12, 14] as const

export interface Garden {
  /** 먹은 칸 좌표(먹은 순서). 길이 = 이번 판 먹은 수. */
  blooms: Point[]
  /** 이번 판 진행 틱 수. */
  ticks: number
  /** 마지막으로 먹은 틱(없으면 null). */
  lastEatTick: number | null
  /** 마지막 먹기의 음 단계(0~MAX_EAT_STEP). */
  step: number
}

export function newGarden(): Garden {
  return { blooms: [], ticks: 0, lastEatTick: null, step: 0 }
}

/** 이전 단계와 먹기 간격(틱)으로 이번 먹기의 음 단계. gap=null은 이번 판 첫 먹기. */
export function nextEatStep(prevStep: number, gap: number | null): number {
  if (gap === null || gap > EAT_STREAK_TICKS) return 0
  return Math.min(prevStep + 1, MAX_EAT_STEP)
}

/** 음 단계 → 먹기 소리 주파수 배율(0단계 = 1, 원래 음). */
export function eatPitch(step: number): number {
  const s = Math.max(0, Math.min(MAX_EAT_STEP, Math.floor(step)))
  return 2 ** (STEP_SEMITONES[s] / 12)
}

/** 한 틱(before → after)을 정원에 기록. 먹었으면 머리 칸에 꽃, 음 단계 갱신. */
export function growGarden(garden: Garden, before: SnakeState, after: SnakeState): Garden {
  if (before.over || after === before) return garden
  const ticks = garden.ticks + 1
  if (after.over || !(after.score > before.score)) return { ...garden, ticks }
  const gap = garden.lastEatTick === null ? null : ticks - garden.lastEatTick
  const head = after.snake[0]
  return {
    blooms: [...garden.blooms, { x: head.x, y: head.y }],
    ticks,
    lastEatTick: ticks,
    step: nextEatStep(garden.step, gap),
  }
}
