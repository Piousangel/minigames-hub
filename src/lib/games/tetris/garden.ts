/**
 * 정원 테트리스(#339) 순수 함수 — 이어 지우기 음, 결과 꽃밭, 다음 목표, 조각 7종 = 꽃 7종.
 * 점수·속도·판·저장은 건드리지 않는다(엔진 그대로, 새 저장 키 0).
 * 음계는 2048 정원·기억·타자와 같다(장조 5음, 한 옥타브 상한) — chainPitch를 그대로 쓴다.
 */
import { MAX_CHAIN_STEP, chainPitch, nextChain } from '@/lib/games/g2048/garden'

export const MAX_BLOOM_STEP = MAX_CHAIN_STEP

/** 이어 지우기 사슬: 고정할 때 줄을 지우면 지운 줄 수만큼 더하고(한 번에 2줄이면 2), 줄 없이 고정하면 끊긴다(0). */
export function nextBloom(prev: number, cleared: number): number {
  return nextChain(prev, cleared)
}

/** 줄 지우기 음 높이 배율: 사슬 1은 원래 음(1), 2부터 한 단계씩, 상한에서 멈춘다(2 = 한 옥타브). */
export function bloomPitch(chain: number): number {
  return chainPitch(chain)
}

/** 결과 꽃밭에 그리는 꽃 상한 — 결과 시트가 판 아래로 길게 밀리지 않게. 넘으면 '+N'. */
export const HARVEST_CAP = 20

export function harvest(lines: number): { shown: number; extra: number } {
  const n = Math.max(0, Math.floor(lines))
  return { shown: Math.min(n, HARVEST_CAP), extra: Math.max(0, n - HARVEST_CAP) }
}

/** 줄 10개마다 레벨 1 — 엔진 levelForLines와 같은 규칙(읽기 전용 표시). */
const LINES_PER_LEVEL = 10

/**
 * 결과 '다음 목표' 한 줄: 기록을 못 넘었으면 남은 점수, 넘었거나 같으면 다음 레벨까지 남은 줄.
 * (점수만 같은 0점 판은 기록 경신이 아니므로 다음 레벨 목표를 보여 준다 — 'N more to beat'가 0이 되지 않게.)
 */
export function nextGoal({ score, best, lines, newBest }: { score: number; best: number; lines: number; newBest: boolean }): string {
  if (!newBest && best > score) return `${best - score} more to beat your best`
  const level = 1 + Math.floor(lines / LINES_PER_LEVEL)
  const need = LINES_PER_LEVEL - (lines % LINES_PER_LEVEL)
  return `Next goal: Level ${level + 1} · ${need} more lines`
}

/** 조각 id(1..7) → 꽃 이름(접근성 라벨·테스트용). 그림 무늬는 globals.css `.tetris-p1`~`.tetris-p7`. */
export const PIECE_FLOWER: Record<number, string> = {
  1: 'bluebell', // I
  2: 'sunflower', // O
  3: 'lavender', // T
  4: 'clover', // S
  5: 'poppy', // Z
  6: 'blueberry', // J
  7: 'marigold', // L
}
