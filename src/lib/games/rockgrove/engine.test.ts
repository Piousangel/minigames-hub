import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { countFeedback, filterBot, fixedBot, greedyBot, humanBot, randomBot, successRate, type Feedback } from './bots'
import {
  aroundCount,
  applyMove,
  blindCount,
  canCheck,
  canonicalKey,
  CELLS,
  CHECK,
  colCount,
  countSolutions,
  dailyPuzzle,
  dayNumber,
  fits,
  hasTree,
  initialState,
  isStructural,
  MIN_BLIND,
  next32,
  ORBIT_IMAGES,
  practicePuzzle,
  puzzleHash,
  replay,
  rowCount,
  SOLUTIONS,
  solveOne,
  stateHash,
  touchingCells,
  transformLayout,
  wrongCount,
  type GameState,
  type Layout,
  type Puzzle,
  type Rock,
} from './engine'
import { GOLDEN } from './golden'

/** 공개일(2026-12-23)부터 364일 — 카드 #711 '364일 유일해 · 같은 판 0' */
const DATES = Array.from({ length: 364 }, (_, i) => new Date(Date.UTC(2026, 11, 23 + i)).toISOString().slice(0, 10))

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

const key = (l: Layout) => l.join(',')

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    for (const v of Object.values(o)) deepFreeze(v)
    Object.freeze(o)
  }
  return o
}

/** 테스트 전용 변이: 확인이 틀린 나무 '위치'까지 알려 준다(제품은 개수만). */
const positionFeedback: Feedback = (solution, guess) => {
  const cells: number[] = []
  for (let c = 0; c < CELLS; c++) if (hasTree(guess, c) && !hasTree(solution, c)) cells.push(c)
  return { wrong: cells.length, cells }
}

/** 오답 검사 관문(PR 첫 줄): 고정 봇의 확인 3번 안 성공률이 10%를 넘으면 빨강(퇴화). */
function degenerateGate(puzzles: readonly Puzzle[], feedback: Feedback) {
  const { rate, solved } = successRate(puzzles, fixedBot, feedback)
  return { rate, solved, green: rate <= 0.1 }
}

describe('바위 셈 숲 엔진 — 결정성·정수 재료', () => {
  it('엔진·봇·골든 코드에 난수·시계·삼각·거듭제곱 함수 0, 소수 리터럴 0 (주석 제외)', () => {
    for (const f of ['engine.ts', 'bots.ts', 'golden.ts']) {
      const src = stripComments(readFileSync(join(__dirname, f), 'utf8'))
      expect(src, f).not.toMatch(/Math\.(sin|cos|tan|atan2?|asin|acos|pow|random|exp|log|hypot|cbrt|sqrt)\b|\bDate\b|performance\.now|crypto/)
      expect(src.match(/(?<![\w.])\d+\.\d+/g) ?? [], f).toEqual([])
    }
  })

  it('날짜 → 날 수(정수 달력): 기준일·윤년·형식 오류', () => {
    expect(dayNumber('1970-01-01')).toBe(0)
    expect(dayNumber('2026-12-23')).toBe(Date.UTC(2026, 11, 23) / 86_400_000)
    expect(dayNumber('2028-03-01')! - dayNumber('2028-02-28')!).toBe(2)
    expect(dayNumber('2027-03-01')! - dayNumber('2027-02-28')!).toBe(1)
    for (const d of DATES) expect(dayNumber(d)).toBe(Date.parse(`${d}T00:00:00Z`) / 86_400_000)
    for (const bad of ['2026-13-01', '2026-00-05', '2027-02-29', '2027-02-30', '2026-04-31', '2026-12-00', '20261223']) expect(dayNumber(bad), bad).toBeNull()
    expect(dayNumber('2028-02-29')).not.toBeNull()
    expect(dayNumber('2000-02-29')).not.toBeNull()
    expect(dayNumber('2100-02-29')).toBeNull()
    expect(() => dailyPuzzle('nope')).toThrow()
  })
})

describe('빈 판 해 표 · 유일해 솔버', () => {
  it('빈 판 해 722개: 모두 규칙을 지키고 서로 다르며, 표와 독립인 솔버도 722개를 센다', () => {
    expect(SOLUTIONS.length).toBe(722)
    expect(new Set(SOLUTIONS.map(key)).size).toBe(722)
    for (const s of SOLUTIONS) expect(isStructural(s)).toBe(true)
    expect(countSolutions([], 10_000)).toBe(722)
  })

  it('표는 회전·반사 8가지로 닫혀 있고, 궤도 그림 목록도 722개·모두 다르다', () => {
    const all = new Set(SOLUTIONS.map(key))
    for (const s of SOLUTIONS) for (let t = 0; t < 8; t++) expect(all.has(key(transformLayout(s, t)))).toBe(true)
    expect(ORBIT_IMAGES.length).toBe(722)
    expect(new Set(ORBIT_IMAGES.map((g) => key(transformLayout(SOLUTIONS[g.rep], g.t)))).size).toBe(722)
  })

  it('솔버(줄 되추적) = 표 전수 거르기 — 무작위 바위 600판(참 숫자·거짓 숫자 섞어)', () => {
    let s = 12345
    const rnd = () => {
      const [ns, u] = next32(s)
      s = ns
      return u
    }
    let zero = 0
    let many = 0
    for (let i = 0; i < 600; i++) {
      const sol = SOLUTIONS[rnd() % SOLUTIONS.length]
      const rocks: Rock[] = []
      const k = 1 + (rnd() % 7)
      for (let j = 0; j < k; j++) {
        const cell = rnd() % CELLS
        if (rocks.some((r) => r.cell === cell)) continue
        const truth = hasTree(sol, cell) ? rnd() % 5 : aroundCount(sol, cell)
        rocks.push({ cell, n: i % 3 === 0 ? rnd() % 5 : truth })
      }
      const byTable = SOLUTIONS.filter((x) => fits(x, rocks)).length
      const bySolver = countSolutions(rocks, 10_000)
      expect(bySolver, JSON.stringify(rocks)).toBe(byTable)
      if (byTable === 0) zero++
      if (byTable > 1) many++
    }
    expect(zero).toBeGreaterThan(20)
    expect(many).toBeGreaterThan(20)
  })
})

describe('오늘의 판 364일 (2026-12-23 ~ 2027-12-21)', () => {
  let puzzles: Puzzle[] = []
  beforeAll(() => {
    puzzles = DATES.map(dailyPuzzle)
  })

  it('유일해 364/364 — 바위는 답의 빈칸에만, 숫자 = 둘레 8칸 나무 수', () => {
    let unique = 0
    for (const p of puzzles) {
      expect(isStructural(p.solution)).toBe(true)
      for (const k of p.rocks) {
        expect(hasTree(p.solution, k.cell)).toBe(false)
        expect(k.n).toBe(aroundCount(p.solution, k.cell))
      }
      if (countSolutions(p.rocks, 2) === 1) unique++
      expect(solveOne(p.rocks)).toEqual(p.solution)
    }
    expect(unique).toBe(364)
  })

  it('같은 판 0 — 바위·답 지문 364개 모두 다르고, 답 그림도·회전·반사 정규형도 모두 다르다', () => {
    expect(new Set(puzzles.map(puzzleHash)).size).toBe(364)
    expect(new Set(puzzles.map((p) => key(p.solution))).size).toBe(364)
    expect(new Set(puzzles.map(canonicalKey)).size).toBe(364)
  })

  it('바위 2~10개 · 바위 숫자를 안 보고 남는 후보 ≥ MIN_BLIND인 날 348/364(못 넘은 날은 시도 중 후보 최다 판)', () => {
    const counts = puzzles.map((p) => p.rocks.length)
    expect(Math.min(...counts)).toBeGreaterThanOrEqual(2)
    expect(Math.max(...counts)).toBeLessThanOrEqual(10)
    const blindOk = puzzles.filter((p) => blindCount(p.rocks) >= MIN_BLIND).length
    expect(blindOk).toBe(348)
  })

  it('같은 날짜 = 같은 판 — 새 모듈(빈 캐시)에서 364일을 거꾸로 만들어도 지문이 같다', async () => {
    expect(dailyPuzzle(DATES[200])).toEqual(puzzles[200])
    vi.resetModules()
    const fresh = await import('./engine')
    const reversed = [...DATES].reverse().map((d) => fresh.puzzleHash(fresh.dailyPuzzle(d))).reverse()
    expect(reversed).toEqual(puzzles.map(puzzleHash))
  })
})

describe('골든 — 판 지문 · 수 열 순수 재생', () => {
  it('골든 판 해시 2회 동일 = golden.ts', () => {
    const a = dailyPuzzle(GOLDEN.date)
    const b = dailyPuzzle(GOLDEN.date)
    expect(puzzleHash(a)).toBe(GOLDEN.puzzleHash)
    expect(puzzleHash(b)).toBe(GOLDEN.puzzleHash)
    expect(a.rocks).toEqual(GOLDEN.rocks)
    expect(a.solution).toEqual(GOLDEN.solution)
  })

  it('수 열 → 상태 순수 재생 = 골든 상태 해시(2회), 입력 판·상태는 바뀌지 않는다', () => {
    const p = deepFreeze(dailyPuzzle(GOLDEN.date))
    const s1 = replay(p, GOLDEN.moves)
    const s2 = replay(p, GOLDEN.moves)
    expect(stateHash(p, s1)).toBe(GOLDEN.stateHash)
    expect(stateHash(p, s2)).toBe(GOLDEN.stateHash)
    expect(s1).toEqual({ rows: GOLDEN.solution, checks: GOLDEN.checks, lastWrong: 0, status: 'solved' })
    // 한 수씩 접은 상태(얼려 둔 이전 상태에서) = 앞부분 재생
    let s: GameState = deepFreeze(initialState())
    GOLDEN.moves.forEach((m, i) => {
      s = deepFreeze(applyMove(p, s, m))
      expect(stateHash(p, s)).toBe(stateHash(p, replay(p, GOLDEN.moves.slice(0, i + 1))))
    })
    const firstCheck = replay(p, GOLDEN.moves.slice(0, 17))
    expect(firstCheck.checks).toBe(1)
    expect(firstCheck.lastWrong).toBe(GOLDEN.firstWrong)
  })
})

describe('놀이 규칙 — 탭·확인', () => {
  const p = dailyPuzzle(GOLDEN.date)
  const rock = p.rocks[0].cell
  const solutionMoves: number[] = []
  for (let c = 0; c < CELLS; c++) if (hasTree(p.solution, c)) solutionMoves.push(c)

  it('탭 = 나무 ↔ 비움, 바위 칸·범위 밖·정수 아닌 수는 무시', () => {
    const s0 = initialState()
    const s1 = applyMove(p, s0, 0)
    expect(hasTree(s1.rows, 0)).toBe(true)
    expect(hasTree(applyMove(p, s1, 0).rows, 0)).toBe(false)
    for (const m of [rock, -1, CELLS + 1, 2.5, Number.NaN]) expect(applyMove(p, s0, m)).toBe(s0)
  })

  it('확인은 줄·칸 2그루 + 닿은 나무 0일 때만 열리고, 바위 숫자는 보지 않는다', () => {
    let s = initialState()
    expect(canCheck(s)).toBe(false)
    expect(applyMove(p, s, CHECK)).toBe(s)
    // 옆으로 닿은 두 그루 → 닿음 표시, 확인 닫힘
    const t = replay(p, [0, 1])
    expect(touchingCells(t.rows)).toEqual([0, 1])
    expect(canCheck(t)).toBe(false)
    // 규칙만 맞고 바위 숫자는 틀린 배치에서도 확인은 열린다(그래서 확인 횟수가 점수가 된다)
    const wrong = SOLUTIONS.find((x) => p.rocks.every((k) => !hasTree(x, k.cell)) && !fits(x, p.rocks))!
    const moves: number[] = []
    for (let c = 0; c < CELLS; c++) if (hasTree(wrong, c)) moves.push(c)
    s = replay(p, moves)
    for (let i = 0; i < 6; i++) expect([rowCount(s.rows, i), colCount(s.rows, i)]).toEqual([2, 2])
    expect(canCheck(s)).toBe(true)
  })

  it('확인 피드백 = 틀린 나무 개수뿐: 놓은 나무는 그대로, 횟수 +1, 0이면 끝 — 끝난 판은 모든 수 무시', () => {
    const near = SOLUTIONS.find((x) => p.rocks.every((k) => !hasTree(x, k.cell)) && wrongCount(p.solution, x) === 2)!
    const moves: number[] = []
    for (let c = 0; c < CELLS; c++) if (hasTree(near, c)) moves.push(c)
    const before = replay(p, moves)
    const after = applyMove(p, before, CHECK)
    expect(after.rows).toBe(before.rows)
    expect(Object.keys(after).sort()).toEqual(['checks', 'lastWrong', 'rows', 'status'])
    expect(after).toMatchObject({ checks: 1, lastWrong: 2, status: 'play' })
    const done = replay(p, [...solutionMoves, CHECK])
    expect(done).toMatchObject({ checks: 1, lastWrong: 0, status: 'solved' })
    expect(applyMove(p, done, 0)).toBe(done)
    expect(applyMove(p, done, CHECK)).toBe(done)
  })
})

describe('연습 판', () => {
  it('시드 200개: 모두 유일해 · 같은 시드 = 같은 판', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const p = practicePuzzle(seed * 7919)
      expect(countSolutions(p.rocks, 2)).toBe(1)
      expect(solveOne(p.rocks)).toEqual(p.solution)
      for (const k of p.rocks) expect(k.n).toBe(aroundCount(p.solution, k.cell))
    }
    expect(puzzleHash(practicePuzzle(42))).toBe(puzzleHash(practicePuzzle(42)))
  })
})

describe('퇴화 봇 vs 사람형 (364일, 확인 3번, 피드백 = 틀린 개수)', () => {
  let puzzles: Puzzle[] = []
  let human = 0
  beforeAll(() => {
    puzzles = DATES.map(dailyPuzzle)
    human = successRate(puzzles, humanBot, countFeedback).rate
  })

  it('사람형(답을 추론, 확인마다 실수 25%) 3번 안 성공 ≥ 95%', () => {
    expect(human).toBeGreaterThanOrEqual(0.95)
  })

  it('탐욕 봇 ≤ 사람형 × 0.5 (G0 12%)', () => {
    const greedy = successRate(puzzles, greedyBot, countFeedback).rate
    expect(greedy / human).toBeLessThanOrEqual(0.5)
  })

  it('무작위 봇 ≤ 사람형 × 0.5', () => {
    const random = successRate(puzzles, randomBot, countFeedback).rate
    expect(random / human).toBeLessThanOrEqual(0.5)
  })

  it('오답 검사 관문: 제품 피드백(개수만)에서 고정 봇 3확인 성공 ≤ 10% → 초록', () => {
    const g = degenerateGate(puzzles, countFeedback)
    expect(g.rate).toBeLessThanOrEqual(0.1)
    expect(g.green).toBe(true)
  })

  it("'위치 피드백' 변이: 고정 봇 3확인 성공 > 10% → 관문 빨강(관문이 퇴화를 잡는다)", () => {
    const g = degenerateGate(puzzles, positionFeedback)
    expect(g.rate).toBeGreaterThan(0.1)
    expect(g.green).toBe(false)
  })

  it('기록(관문 아님): 바위를 안 보고 개수 피드백을 전수로 거르는 봇 = 204/364 — 바뀌면 G1 4장 위험 1을 고친다', () => {
    expect(successRate(puzzles, filterBot, countFeedback).solved).toBe(204)
  })
})
