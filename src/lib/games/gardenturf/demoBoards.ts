/**
 * Garden Turf 그림용 고정 판 2장(리뷰 ② #300 '놓침 1'): 메뉴 미리보기(보통 대 보통 14수)와 첫 수 안내의 끝난 판 예시(보통 대 보통 끝까지).
 * 예전엔 렌더 중에 AI로 바로 계산했다(끝난 판 수십 수 ≈ 데스크톱 183ms, 저사양 폰 ~1초 멈춤). 시드가 고정이라 결과가 결정적이므로
 * 상수로 박고, demoBoards.test.ts가 '상수 = 지금 AI로 다시 둔 결과'를 대조한다 — AI·엔진이 바뀌면 테스트가 실패하고
 * 상수를 다시 뽑는다: `pnpm exec vitest run src/lib/games/gardenturf/demoBoards.test.ts` 실패 메시지의 기대값을 그대로 붙인다.
 * 계산은 가짜 시계(now = 0)로 한다 — 실제 시계면 느린 기기에서 예산(budgetMs)에 걸려 다른 판이 나올 수 있다.
 */
import { applyMove, initialState, isOver, type TurfState } from './engine'
import { chooseMove, mulberry32 } from './ai'

/** 판을 짧은 글자로: 말 위치 + 울타리(-1 → '.', 0·1 → '0'·'1'). */
export type BoardCode = { pieces: number[]; fences: string; turn: 0 | 1; ply: number }

export function encodeBoard(s: TurfState): BoardCode {
  return { pieces: [...s.pieces], fences: Array.from(s.fences, (f) => (f === -1 ? '.' : String(f))).join(''), turn: s.turn, ply: s.ply }
}

export function decodeBoard(b: BoardCode): TurfState {
  const fences = Int8Array.from(b.fences, (ch) => (ch === '.' ? -1 : Number(ch)))
  return { ...initialState(), pieces: [...b.pieces], fences, turn: b.turn, ply: b.ply }
}

const FROZEN = () => 0

/** 보통 대 보통, 시드 seed로 plies수(또는 끝날 때까지) 둔 판. */
export function computeDemo(seed: number, plies: number): TurfState {
  const rng = mulberry32(seed)
  let s = initialState()
  for (let i = 0; i < plies && !isOver(s); i++) {
    const m = chooseMove(s, 'normal', { rng, now: FROZEN })
    if (!m) break
    s = applyMove(s, m)
  }
  return s
}

export const PREVIEW_SEED = 11
export const PREVIEW_PLIES = 14
export const GOAL_SEED = 3
export const GOAL_PLIES = 200

/** 메뉴 미리보기 판(computeDemo(PREVIEW_SEED, PREVIEW_PLIES)). */
export const PREVIEW_BOARD: BoardCode = { pieces: [28, 25, 9, 38], fences: '.111......1.......0...0..0...........111..............0.....0....00.................', turn: 0, ply: 14 }
/** 첫 수 안내의 끝난 판 예시(computeDemo(GOAL_SEED, GOAL_PLIES)). */
export const GOAL_BOARD: BoardCode = { pieces: [22, 12, 3, 41], fences: '.1111.0..1..0..000.0.0000...10111.1.11111....1..11010...00.000.1.0000110...1........', turn: 0, ply: 46 }
