import { describe, expect, it } from 'vitest'
import { applyMove, hopGoal, initialState, legalMoves, solveHop, type HopPuzzle, type HopState } from './engine'
import { boxLimit, flowerSpan, gardenArea, solveBox } from './boxbot'
import { GATE, R3_OPTS, generateHop, gradeBoxGate, passesBoxGate } from './generator'
import { GARDEN_SET, gardenPuzzleAt } from './garden'

/** 가지치기 없는 상자 솔버(대조용): solveHop과 같은 너비 우선, 목표만 '정원 ≤ limit'. */
function bruteBox(p: HopPuzzle, maxTurns: number, limit: number): number | null {
  const key = (s: HopState) => `${s.pos}|${[...s.fences].sort((a, b) => a - b).join(',')}`
  let layer = [initialState(p)]
  const seen = new Set([key(layer[0])])
  for (let t = 1; t <= maxTurns; t++) {
    const next: HopState[] = []
    for (const s of layer)
      for (const m of legalMoves(p, s)) {
        const s2 = applyMove(s, m)
        if (hopGoal(p, s2)) {
          if (gardenArea(p, s2) <= limit) return t
          continue
        }
        const k = key(s2)
        if (seen.has(k)) continue
        seen.add(k)
        next.push(s2)
      }
    layer = next
  }
  return null
}

/** 상자 봇 수순을 엔진으로 재생: 수마다 legalMoves 안, 중간에 목표 없음, 끝은 목표 + 정원 ≤ S+1. */
function replays(p: HopPuzzle, line: { to: number; fence: number }[]) {
  let s = initialState(p)
  line.forEach((m, i) => {
    expect(legalMoves(p, s)).toContainEqual(m)
    s = applyMove(s, m)
    if (i < line.length - 1) expect(hopGoal(p, s)).toBe(false)
  })
  expect(hopGoal(p, s)).toBe(true)
  expect(gardenArea(p, s)).toBeLessThanOrEqual(boxLimit(p))
}

/** R3 통과 판 중 3턴 판 3개 — `fence-r3-gate.mts r3` 시드 5000~6999 통과 47판이자 12-02 회의 생존 28판에도 든다(첫 추첨이 이미 분산이라 같은 판). */
const R3_PASS_SAMPLE = [5107, 5399, 6391]

describe('꽃담 #371 상자 봇', () => {
  it('S(꽃을 잇는 최소 칸): 1송이 1 · 2송이 거리+1 · 3송이 · 네 모서리', () => {
    expect(flowerSpan({ n: 5, flowers: [7] })).toBe(1)
    expect(flowerSpan({ n: 5, flowers: [0, 24] })).toBe(9)
    expect(flowerSpan({ n: 5, flowers: [13, 20] })).toBe(6) // 회의 표 5058 S6
    expect(flowerSpan({ n: 5, flowers: [0, 14, 23] })).toBe(9) // 회의 표 6391 S9
    expect(flowerSpan({ n: 5, flowers: [0, 4, 20, 24] })).toBe(13) // H자 스타이너
    expect(boxLimit({ n: 5, flowers: [7] })).toBe(2) // 꽃 1송이면 '≤2칸 상자'
  })

  it('오답 검사: 현 12판(FENCE_SET_SEEDS)을 새 관문에 넣으면 8판 이상 탈락(12-02 main 측정과 일치)', () => {
    let failed = 0
    let boxed = 0
    let tinyAtMin = 0
    for (let i = 0; i < GARDEN_SET.length; i++) {
      const g = gradeBoxGate(generateHop(GARDEN_SET[i].seed), { botTrials: 100, botSeed: 7 })
      expect(g.min, `#${i + 1}`).toBe(GARDEN_SET[i].min)
      if (!g.pass) failed++
      if (g.reason === 'box') {
        boxed++
        replays(g.puzzle, g.boxLine!)
        expect(g.boxTurns!).toBeGreaterThanOrEqual(g.min!)
      }
      // 회의 측정 정의 그대로: 정원 ≤2칸 상자가 최소 턴 이하로 풀리는 판
      if (solveBox(gardenPuzzleAt(i), GARDEN_SET[i].min, 2).line) tinyAtMin++
    }
    expect(failed).toBeGreaterThanOrEqual(8)
    expect(boxed).toBeGreaterThanOrEqual(8)
    expect(tinyAtMin).toBe(8)
  }, 120_000)

  it('오답 검사: 거꾸로 둔 판(꽃 1송이 모서리, 덤불 멀리)은 상자 봇이 풀어 관문 실패', () => {
    const p: HopPuzzle = { id: 'rev', n: 5, start: 12, flowers: [0], weeds: [24], fixed: [], turns: 5 }
    const r = solveBox(p, p.turns)
    expect(r.line).not.toBeNull()
    replays(p, r.line!)
    expect(passesBoxGate({ min: 3, fenceSetsAtMin: 1, bot: 0, greedy: 0, boxBot: r.line ? 1 : 0 })).toBe(false)
    expect(passesBoxGate({ min: 3, fenceSetsAtMin: 1, bot: 0, greedy: 0, boxBot: GATE.maxBoxBot })).toBe(true)
    expect(passesBoxGate({ min: 3, fenceSetsAtMin: 1, bot: 0, greedy: 0.25, boxBot: 0 })).toBe(false)
  })

  it('가지치기는 해를 잃지 않는다: 가지치기 없는 솔버와 최단 턴이 같다', () => {
    const boards = [...[0, 2, 4, 9].map((i) => gardenPuzzleAt(i)), ...[5058, 5107, 5202].map((s) => ({ ...generateHop(s, R3_OPTS), turns: 4 }))]
    for (const p of boards) {
      for (const limit of [2, boxLimit(p), boxLimit(p) + 3]) {
        const cap = Math.min(p.turns, 4)
        expect(solveBox(p, cap, limit).turns, `${p.id} ≤${limit}`).toBe(bruteBox(p, cap, limit))
      }
    }
  }, 120_000)

  it('상자 봇은 최소 턴보다 빨리 풀지 못한다(엔진 규칙 대조)', () => {
    for (let seed = 0; seed < 40; seed++) {
      const p = { ...generateHop(seed), turns: 3 }
      const min = solveHop(p, 3).min
      const b = solveBox(p, 3)
      if (b.line) {
        replays(p, b.line)
        expect(min).not.toBeNull()
        expect(b.turns!).toBeGreaterThanOrEqual(min!)
      }
    }
  }, 60_000)

  // R3 + 상자 봇 0 판(scripts/fence-r3-gate.mts r3 출력의 통과 판 중 3턴 판): 솔버 해 ≥1, 상자 성공 0, 관문 통과
  it.each(R3_PASS_SAMPLE)('R3 통과 판 시드 %i: 솔버 해 있음 · 한도 안 상자 성공 0', (seed) => {
    const g = gradeBoxGate(generateHop(seed, R3_OPTS), { botTrials: 1000, botSeed: 7 })
    expect(g.min).not.toBeNull()
    expect(g.line).not.toBeNull()
    expect(g.boxLine).toBeNull()
    expect(g.pass).toBe(true)
    expect(solveBox(g.puzzle, g.puzzle.turns).line).toBeNull()
  }, 60_000)
})
