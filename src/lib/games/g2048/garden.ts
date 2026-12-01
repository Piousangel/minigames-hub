/**
 * 정원 2048(#309) 순수 함수 — 타일 단계 그림, 이어 합치기 음, 결과 성장 사다리.
 * 점수·판·저장은 건드리지 않는다(엔진 그대로, 새 저장 키 0).
 */
import { LADDER } from './friends'

export type GardenStage = 'seed' | 'sprout' | 'leaf' | 'bud' | 'flower' | 'sunflower'

/** 값이 오를수록 씨앗(2·4) → 새싹(8·16) → 잎(32·64) → 꽃봉오리(128·256) → 꽃(512·1024) → 해바라기(2048+). */
export function gardenStage(value: number): GardenStage {
  if (value >= 2048) return 'sunflower'
  if (value >= 512) return 'flower'
  if (value >= 128) return 'bud'
  if (value >= 32) return 'leaf'
  if (value >= 8) return 'sprout'
  return 'seed'
}

/** 영어 단계 이름(결과 'Grew to Leaf 64'). */
export const STAGE_NAMES: Record<GardenStage, string> = {
  seed: 'Seed',
  sprout: 'Sprout',
  leaf: 'Leaf',
  bud: 'Bud',
  flower: 'Flower',
  sunflower: 'Sunflower',
}

/** 같은 그림 단계 안의 두 번째 값(4·16·64·256·1024)은 그림 두 개 — 색만으로 가르지 않게. */
export function isSecondOfStage(value: number): boolean {
  return value < 2048 && Math.log2(value) % 2 === 0
}

/** 이어 합치기 음 상한 — 장조 5음 음계 다섯 단계 위(한 옥타브)에서 멈춘다. */
export const MAX_CHAIN_STEP = 5
const CHAIN_SEMITONES = [0, 2, 4, 7, 9, 12]

/**
 * 이어 합치기 수: 이번 이동에 합치기가 있으면 앞 사슬에 합친 수만큼 더하고, 없으면 끊긴다(0).
 * 한 번 밀기에 2개 합치면 2 — 바로 한 단계 오른 음.
 */
export function nextChain(prev: number, merges: number): number {
  return merges > 0 ? prev + merges : 0
}

/** 합치기 음 높이 배율: 사슬 1은 원래 음(1), 2부터 한 단계씩(상한 MAX_CHAIN_STEP). */
export function chainPitch(chain: number): number {
  const step = Math.max(0, Math.min(MAX_CHAIN_STEP, Math.floor(chain) - 1))
  return 2 ** (CHAIN_SEMITONES[step] / 12)
}

export type LadderStep = { value: number; state: 'reached' | 'next' | 'locked' }

/** 결과 성장 사다리: 2…2048 열한 칸 중 이번 판 최고까지 '도달', 바로 다음 한 칸 '다음'. 다음 목표는 최고의 두 배(4096+도). */
export function growthLadder(maxTile: number): { steps: LadderStep[]; next: number } {
  const next = maxTile >= 2 ? maxTile * 2 : 2
  return {
    steps: LADDER.map((value) => ({ value, state: value <= maxTile ? 'reached' : value === next ? 'next' : 'locked' })),
    next,
  }
}
