import { describe, expect, it } from 'vitest'
import { chainPitch } from '@/lib/games/g2048/garden'
import { move, newGame, solvedTiles, type SlidingState } from '@/lib/games/sliding/engine'
import {
  NUDGE_PX,
  RESULT_DELAY_MS,
  TILE_SLIDE_MS,
  WAVE_MS,
  WAVE_STEP_MS,
  completedRows,
  isRowComplete,
  isTileInPlace,
  newlyCompletedRows,
  nudgeOffset,
  resultGoalNote,
  slideFeel,
  waveDelay,
} from './slidingFeel'

function makeRng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

describe('slidingFeel 순수 함수(카드 827 2차)', () => {
  it('물결 지연은 마지막 타일 미끄럼 뒤 시작해 결과 창 전에 끝난다', () => {
    expect(waveDelay(1)).toBe(TILE_SLIDE_MS)
    expect(waveDelay(15)).toBe(TILE_SLIDE_MS + 14 * WAVE_STEP_MS)
    expect(waveDelay(15) + WAVE_MS).toBeLessThan(RESULT_DELAY_MS)
  })

  it('제자리·완성 줄 판정: 0~2행은 4칸, 3행은 13·14·15 + 빈칸(0)', () => {
    const solved = solvedTiles()
    expect(isTileInPlace(solved, 1)).toBe(true)
    expect(isTileInPlace(solved, 15)).toBe(true)
    expect(completedRows(solved)).toEqual([0, 1, 2, 3])

    // 15와 빈칸(0)을 바꾼 한 수 전 판: 0·1·2행 완성, 3행 미완성
    const oneAway = solved.slice()
    oneAway[14] = 0
    oneAway[15] = 15
    expect(isRowComplete(oneAway, 0)).toBe(true)
    expect(isRowComplete(oneAway, 2)).toBe(true)
    expect(isRowComplete(oneAway, 3)).toBe(false)
    expect(newlyCompletedRows(oneAway, solved)).toEqual([3])
  })

  it('안 붙은 타일 끄덕임 방향은 빈칸 쪽으로 NUDGE_PX만큼 향한다', () => {
    // (0,0)에서 빈칸(3,3) 쪽 → (+3, +3)
    expect(nudgeOffset(0, 15)).toEqual({ dx: NUDGE_PX, dy: NUDGE_PX })
    // (3,3)에서 빈칸(0,3) 쪽 → (0, -3)
    expect(nudgeOffset(15, 3)).toEqual({ dx: 0, dy: -NUDGE_PX })
    // (1,3)에서 빈칸(1,0) 쪽 → (-3, 0)
    expect(nudgeOffset(7, 4)).toEqual({ dx: -NUDGE_PX, dy: 0 })
  })

  it('제자리 연속 맞춤 시 chainPitch가 오르고, 아니면 chain이 0으로 돌아간다', () => {
    // 14, 15가 한 칸씩 밀린 상태에서 14 → 15 순으로 제자리에 넣기
    const s0: SlidingState = {
      tiles: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 0, 14, 15],
      moves: 10,
      solved: false,
    }
    const s1 = move(s0, 14) // 14가 13번 칸(제자리)으로
    const f1 = slideFeel(s0, s1, 0, 1)
    expect(f1).not.toBeNull()
    expect(f1!.movedValue).toBe(14)
    expect(f1!.landedInPlace).toBe(true)
    expect(f1!.chain).toBe(1)
    expect(f1!.matchPitch).toBe(chainPitch(1))
    expect(f1!.newRows).toEqual([])

    const s2 = move(s1, 15) // 15가 14번 칸(제자리)으로 → 3행 완성 + solved
    const f2 = slideFeel(s1, s2, f1!.chain, 2)
    expect(f2!.movedValue).toBe(15)
    expect(f2!.landedInPlace).toBe(true)
    expect(f2!.chain).toBe(2)
    expect(f2!.matchPitch).toBe(chainPitch(2))
    expect(f2!.matchPitch).toBeGreaterThan(f1!.matchPitch)
    expect(f2!.newRows).toEqual([3])
    expect(f2!.solved).toBe(true)

    // 제자리가 아닌 곳으로 옮기면 chain이 0 (s1의 빈칸은 index 14 → 바로 위 index 10의 타일 11을 내린다)
    const sBack = move(s1, 11)
    const fBack = slideFeel(s1, sBack, f1!.chain, 3)
    expect(fBack!.landedInPlace).toBe(false)
    expect(fBack!.chain).toBe(0)
  })

  it('결과 목표 문구: 첫 기록·신기록·동률·격차', () => {
    expect(resultGoalNote(50, 0)).toEqual({ kind: 'new-best', text: 'New best!' })
    expect(resultGoalNote(42, 50)).toEqual({ kind: 'new-best', text: 'New best!' })
    expect(resultGoalNote(50, 50)).toEqual({ kind: 'tied', text: 'Tied your best (50)' })
    expect(resultGoalNote(51, 50)).toEqual({ kind: 'gap', text: '1 move above your best (50)' })
    expect(resultGoalNote(56, 50)).toEqual({ kind: 'gap', text: '6 moves above your best (50)' })
  })

  it('같은 시드·같은 입력이면 엔진 상태와 이동 수가 항상 같다(엔진 불변)', () => {
    const a0 = newGame(makeRng(20261220))
    const b0 = newGame(makeRng(20261220))
    expect(a0).toEqual(b0)
    const dirs = ['up', 'left', 'down', 'right', 'up', 'left'] as const
    let a = a0
    let b = b0
    for (const d of dirs) {
      a = move(a, d)
      b = move(b, d)
    }
    expect(a).toEqual(b)
  })
})
