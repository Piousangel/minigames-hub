import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DAILY_ANCHOR, DAILY_MINS, DAILY_SEEDS, dailyIndex, dailyPuzzle, dailyShareLine } from './daily'
import { applyMove, cellSides, hopGoal, initialState, legalMoves, solveHop } from './engine'
import { DAILY_FIRST_HINTS, dailyFirstHint, dailyHintShareLine } from './dailyHints'
import { FG_DAILY_HINT, FG_SLUG } from './events'

const DAY_MS = 86_400_000
const slotDate = (k: number) => new Date(Date.parse(`${DAILY_ANCHOR}T00:00:00Z`) + k * DAY_MS).toISOString().slice(0, 10)

describe('오늘의 정원 첫 수 힌트 364표(카드 565)', () => {
  it('정적 표 364개(52주)이고, 렌더 모듈 dailyHints.ts는 solveHop을 불러오거나 호출하지 않는다', () => {
    expect(DAILY_FIRST_HINTS).toHaveLength(364)
    expect(DAILY_FIRST_HINTS).toHaveLength(DAILY_SEEDS.length)
    const src = readFileSync(path.join(process.cwd(), 'src/lib/games/fencegarden/dailyHints.ts'), 'utf8')
    const codeOnly = src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
    expect(codeOnly).not.toContain('solveHop')
    expect(codeOnly).not.toContain('localStorage')
    expect(codeOnly).not.toContain('sessionStorage')
  })

  it('364판 전부 재생 검사: 첫 수(뛸 칸 + 울타리 변)가 합법 수이고, 둔 뒤 남은 한도 안에서 목표 해가 존재한다', () => {
    for (let k = 0; k < 364; k++) {
      const date = slotDate(k)
      expect(dailyIndex(date)).toBe(k)
      const p = dailyPuzzle(date)
      const hint = dailyFirstHint(date)
      const s0 = initialState(p)

      // 1. 첫 수가 합법 수(뛸 칸은 reachable, 울타리 변은 그 칸의 열린 변)
      const legal = legalMoves(p, s0).some((m) => m.to === hint.to && m.fence === hint.fence)
      expect(legal, `slot ${k} (${date}) illegal first move`).toBe(true)
      expect(cellSides(p.n, hint.to)[hint.side], `slot ${k} side mismatch`).toBe(hint.fence)

      // 2. 첫 수를 둔 뒤 아직 목표가 아니며, 남은 최소 턴(min - 1 ≤ turns - 1) 안에 목표 해가 존재
      const s1 = applyMove(s0, { to: hint.to, fence: hint.fence })
      expect(hopGoal(p, s1), `slot ${k} solved in 1 turn`).toBe(false)
      const sub = { ...p, start: s1.pos, fixed: [...s1.fences], turns: DAILY_MINS[k] - 1 }
      const rem = solveHop(sub, DAILY_MINS[k] - 1)
      expect(rem.min, `slot ${k} (${date}) no winning line after hint`).not.toBeNull()
      expect(rem.min!).toBeLessThanOrEqual(p.turns - 1)
    }
  })

  it('공유 한 줄(dailyHintShareLine): 힌트 미사용은 dailyShareLine과 0 diff, 사용 시 Hinted 표식만 추가', () => {
    expect(dailyHintShareLine(3, 4, 3)).toBe(dailyShareLine(3, 4, 3))
    expect(dailyHintShareLine(3, 4, 3, false)).toBe('Fence Garden Daily #3 — 4 turns (fewest: 3)')
    expect(dailyHintShareLine(3, 4, 3, true)).toBe('Fence Garden Daily #3 — 4 turns (fewest: 3) · Hinted')
    expect(dailyHintShareLine(1, 1, 1, true)).toBe('Fence Garden Daily #1 — 1 turn (fewest: 1) · Hinted')
  })

  it('분석 이벤트 상수(FG_DAILY_HINT): worker 20자 상한 안', () => {
    expect(FG_SLUG).toBe('fence-garden')
    expect(FG_DAILY_HINT).toBe('fg_daily_hint')
    expect(FG_DAILY_HINT.length).toBeLessThanOrEqual(20)
  })
})
