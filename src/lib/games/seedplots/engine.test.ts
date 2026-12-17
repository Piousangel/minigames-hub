import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { FLAT, fixedBot, greedyBot, greedyRandomTieBot, humanBot, median2, playGame, PRODUCT, randomBot, scores, unfitKinds, type Bot, type Scoring } from './bots'
import {
  anchorOfMove,
  applyMove,
  canPlaceAny,
  CELLS,
  colOf,
  dailyPuzzle,
  dailySeed,
  dayNumber,
  generate,
  initialState,
  KINDS,
  legalMoves,
  LINES,
  MOVE_COUNT,
  moveOf,
  N,
  placementCells,
  practicePuzzle,
  puzzleHash,
  QUEUE_LEN,
  replay,
  rng,
  rotOfMove,
  rowOf,
  seedOfDay,
  SHAPES,
  SOIL,
  STONE,
  stateHash,
  UNIQUE_ROTS,
  type GameState,
  type Puzzle,
} from './engine'
import { GOLDEN } from './golden'

/** 공개일(2026-12-26)부터 364일 */
const DATES = Array.from({ length: 364 }, (_, i) => new Date(Date.UTC(2026, 11, 26 + i)).toISOString().slice(0, 10))
/** 관문 고정 60시드: 공개일부터 60일의 날 수(정수) — 시드 = seedOfDay(날 수). 20시드 → 60시드로 고정(D-1217-03). */
const GATE_DAYS = Array.from({ length: 60 }, (_, i) => 20813 + i)

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
}

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    for (const v of Object.values(o)) deepFreeze(v)
    Object.freeze(o)
  }
  return o
}

const gatePuzzles = () => GATE_DAYS.map((d) => generate(seedOfDay(d)).puzzle)
const noStones = (ps: readonly Puzzle[]) => ps.map((p) => ({ ...p, stones: [] }))
/** 봇 점수 중앙값 × 2(정수) */
const med = (ps: readonly Puzzle[], bot: Bot, sc: Scoring = PRODUCT) => median2(scores(ps, bot, sc))

describe('모종 화단 엔진 — 결정성·정수 재료', () => {
  it('엔진·봇·골든 코드에 난수·시계·삼각·거듭제곱 함수 0, 소수 리터럴 0 (주석 제외)', () => {
    for (const f of ['engine.ts', 'bots.ts', 'golden.ts']) {
      const src = stripComments(readFileSync(join(__dirname, f), 'utf8'))
      expect(src, f).not.toMatch(/Math\.(sin|cos|tan|atan2?|asin|acos|pow|random|exp|log|hypot|cbrt|sqrt)\b|\bDate\b|performance\.now|crypto|\*\*/)
      expect(src.match(/(?<![\w.])\d+\.\d+/g) ?? [], f).toEqual([])
    }
  })

  it('날짜 → 날 수(정수 달력): 기준일·윤년·형식 오류', () => {
    expect(dayNumber('1970-01-01')).toBe(0)
    expect(dayNumber(GOLDEN.date)).toBe(GATE_DAYS[0])
    for (const d of DATES) expect(dayNumber(d)).toBe(Date.parse(`${d}T00:00:00Z`) / 86_400_000)
    for (const bad of ['2026-13-01', '2026-00-05', '2027-02-29', '2027-02-30', '2026-04-31', '2026-12-00', '20261226']) expect(dayNumber(bad), bad).toBeNull()
    expect(dayNumber('2028-02-29')).not.toBeNull()
    expect(() => dailyPuzzle('nope')).toThrow()
    expect(dailySeed(GOLDEN.date)).toBe(seedOfDay(GATE_DAYS[0]))
    expect(Number.isInteger(dailySeed(GOLDEN.date))).toBe(true)
  })
})

describe('조각 9종 · 회전 · 줄', () => {
  it('9종, 1~4칸(5칸 이상 0), 회전 4번 = 제자리, 서로 다른 회전 수 1·2·2·4·2·1·4·4·2', () => {
    expect(KINDS.length).toBe(9)
    for (const k of KINDS) expect(k.cells.length).toBeGreaterThanOrEqual(1)
    expect(Math.max(...KINDS.map((k) => k.cells.length))).toBe(4)
    expect(UNIQUE_ROTS.map((r) => r.length)).toEqual([1, 2, 2, 4, 2, 1, 4, 4, 2])
    for (const rots of SHAPES) {
      for (const s of rots) {
        expect(Math.min(...s.rc.map(([r]) => r))).toBe(0)
        expect(Math.min(...s.rc.map(([, c]) => c))).toBe(0)
      }
      expect(rots[0].rc.length).toBe(rots[3].rc.length)
    }
    // 회전은 시계 방향: 가로 3줄 → 세로 3줄
    expect(placementCells(2, 1, 0)).toEqual([0, 7, 14])
    expect(placementCells(2, 0, 5)).toBeNull() // 화단 밖
  })

  it('줄 14개(가로 7 + 세로 7), 줄마다 7칸, 칸마다 가로 1·세로 1', () => {
    expect(LINES.length).toBe(14)
    const hits = new Array<number>(CELLS).fill(0)
    for (const l of LINES) {
      expect(l.length).toBe(N)
      for (const c of l) hits[c]++
    }
    expect(hits.every((h) => h === 2)).toBe(true)
  })
})

describe('생성기 — 오늘의 판 364일 (2026-12-26 ~ 2027-12-24)', () => {
  const gens = DATES.map((d) => generate(dailySeed(d)))

  it('돌 5개(줄·칸 모두 다름) · 큐 24 · 종류 0~8 · 색 1~3', () => {
    for (const { puzzle: p } of gens) {
      expect(p.stones.length).toBe(5)
      expect(new Set(p.stones.map(rowOf)).size).toBe(5)
      expect(new Set(p.stones.map(colOf)).size).toBe(5)
      expect(p.queue.length).toBe(QUEUE_LEN)
      for (const q of p.queue) {
        expect(q.kind >= 0 && q.kind < 9).toBe(true)
        expect([1, 2, 3]).toContain(q.color)
      }
    }
  })

  it('첫 3조각으로 한 줄 364/364 — 생성기가 짠 3수를 엔진으로 두면 셋째 수에서 한 색 줄 수확(첫 두 수에는 수확 0)', () => {
    let ok = 0
    for (const { puzzle: p, opening } of gens) {
      expect(opening.length).toBe(3)
      const two = replay(p, opening.slice(0, 2))
      const three = replay(p, opening)
      const colors = new Set(p.queue.slice(0, 3).map((q) => q.color))
      if (two.harvests === 0 && three.placed === 3 && three.harvests >= 1 && three.last?.pure === three.last?.lines.length && colors.size === 1) ok++
    }
    expect(ok).toBe(364)
  })

  it('같은 판 0 — 판 지문 364개 모두 다르다', () => {
    expect(new Set(gens.map((g) => puzzleHash(g.puzzle))).size).toBe(364)
  })

  it('같은 날짜 = 같은 판 — 새 모듈에서 364일을 거꾸로 만들어도 지문이 같다', async () => {
    vi.resetModules()
    const fresh = await import('./engine')
    const reversed = [...DATES].reverse().map((d) => fresh.puzzleHash(fresh.dailyPuzzle(d))).reverse()
    expect(reversed).toEqual(gens.map((g) => puzzleHash(g.puzzle)))
  })

  it('최악 생성 시간 = 상수: 되뽑기 0 — 364일·연습 1,000시드 모두 PRNG 호출 62번', () => {
    const calls = new Set<number>()
    const count = (seed: number) => {
      let n = 0
      const r = rng(seed)
      generate(seed, () => {
        n++
        return r()
      })
      return n
    }
    for (const d of DATES) calls.add(count(dailySeed(d)))
    for (let i = 0; i < 1000; i++) calls.add(count(i * 2654435761))
    expect([...calls]).toEqual([62])
  })
})

describe('골든 — 판 지문 · 수 열 순수 재생', () => {
  it('골든 판 해시 2회 동일 = golden.ts (돌·큐·첫 줄 3수)', () => {
    const a = generate(dailySeed(GOLDEN.date))
    const b = generate(dailySeed(GOLDEN.date))
    expect(puzzleHash(a.puzzle)).toBe(GOLDEN.puzzleHash)
    expect(puzzleHash(b.puzzle)).toBe(GOLDEN.puzzleHash)
    expect(a.puzzle.stones).toEqual(GOLDEN.stones)
    expect(a.puzzle.queue.map((q) => [q.kind, q.color])).toEqual(GOLDEN.queue)
    expect(a.opening).toEqual(GOLDEN.opening)
  })

  it('수 열 → 상태 순수 재생 = 골든 상태 해시(2회), 입력 판·상태는 바뀌지 않는다, 무시되는 수 4개', () => {
    const p = deepFreeze(dailyPuzzle(GOLDEN.date))
    const s1 = replay(p, GOLDEN.moves)
    const s2 = replay(p, GOLDEN.moves)
    expect(stateHash(p, s1)).toBe(GOLDEN.stateHash)
    expect(stateHash(p, s2)).toBe(GOLDEN.stateHash)
    expect(s1).toMatchObject({ score: GOLDEN.score, harvests: GOLDEN.harvests, placed: QUEUE_LEN, status: 'done' })
    expect(stateHash(p, replay(p, GOLDEN.validMoves))).toBe(GOLDEN.stateHash)
    // 한 수씩 접은 상태(얼려 둔 이전 상태에서) = 앞부분 재생, 무시되는 수는 같은 상태 객체
    let s: GameState = deepFreeze(initialState(p))
    const ignored: number[] = []
    GOLDEN.moves.forEach((m, i) => {
      const next = deepFreeze(applyMove(p, s, m))
      if (next === s) ignored.push(i)
      s = next
      expect(stateHash(p, s)).toBe(stateHash(p, replay(p, GOLDEN.moves.slice(0, i + 1))))
    })
    expect(ignored).toEqual(GOLDEN.ignored)
    // 첫 줄: 셋째 조각(수 열 6번째)에서 한 색 줄 1개 = 21점
    const first = replay(p, GOLDEN.moves.slice(0, 6))
    expect(first).toMatchObject({ placed: 3, score: 21, harvests: 1 })
  })
})

describe('놀이 규칙 — 심기·수확·끝', () => {
  const p = dailyPuzzle(GOLDEN.date)

  it('돌·모종 위·화단 밖·범위 밖·정수 아닌 수는 무시(같은 상태)', () => {
    const s0 = initialState(p)
    expect(s0.cells.filter((v) => v === STONE).length).toBe(5)
    // 첫 조각은 1칸: 돌 칸(12)·음수·범위 밖·정수 아님
    for (const m of [GOLDEN.stones[0], -1, MOVE_COUNT, 2.5, Number.NaN]) expect(applyMove(p, s0, m)).toBe(s0)
    const s1 = applyMove(p, s0, 0)
    expect(s1.cells[0]).toBe(p.queue[0].color)
    // 2번째 조각(2칸)을 0에 두면 모종 위 → 무시
    expect(applyMove(p, s1, moveOf(0, 0))).toBe(s1)
    // 2칸 조각을 가로로 6열에 두면 화단 밖 → 무시
    expect(applyMove(p, s1, moveOf(0, 6))).toBe(s1)
  })

  it('수확: 돌은 찬 칸으로 치고 남는다 · 한 색 줄 ×3 · 동시 n줄은 합 × n · 꽃 핀 칸 = 흙으로', () => {
    // 손으로 만든 판: 돌 0, 큐 = 1칸 조각들
    const single = (color: 1 | 2 | 3) => ({ kind: 0, color })
    const hand: Puzzle = { stones: [3], queue: [...Array.from({ length: 12 }, () => single(1)), single(2)] }
    // 가로 0줄(돌 3 빼고 6칸) 중 0·1·2·4·5를 색 1로, 세로 6줄은 0줄 칸 6을 빼고 6칸을 색 1로 → 칸 6 하나로 두 줄 동시
    const pre = [0, 1, 2, 4, 5, 13, 20, 27, 34, 41, 48]
    let s = replay(hand, pre)
    expect(s.harvests).toBe(0)
    s = applyMove(hand, s, 6)
    expect(s.last?.lines).toEqual([0, 13])
    expect(s.last?.pure).toBe(2)
    expect(s.last?.points).toBe((21 + 21) * 2)
    expect(s.score).toBe(84)
    expect(s.cells[3]).toBe(STONE)
    for (const c of [0, 1, 2, 4, 5, 6, 13, 20, 27, 34, 41, 48]) expect(s.cells[c]).toBe(SOIL)
    expect(s.last?.bloom.map(([c]) => c)).toEqual([0, 1, 2, 4, 5, 6, 13, 20, 27, 34, 41, 48])
    // 섞인 줄은 7점
    const mixed: Puzzle = { stones: [], queue: [...Array.from({ length: 6 }, () => single(1)), single(3)] }
    const m = replay(mixed, [0, 1, 2, 3, 4, 5, 6])
    expect(m.last).toMatchObject({ lines: [0], pure: 0, points: 7 })
  })

  it("끝: 24개를 다 심으면 'done', 든 조각이 어디에도 안 들어가면 'stuck' — 끝난 판은 모든 수 무시", () => {
    const done = replay(p, GOLDEN.moves)
    expect(done.status).toBe('done')
    for (let m = 0; m < MOVE_COUNT; m += 7) expect(applyMove(p, done, m)).toBe(done)
    // 고정 봇이 막히는 날 하나를 찾아 막힘 상태를 확인한다
    const stuck = DATES.map((d) => dailyPuzzle(d))
      .map((q) => ({ q, st: playGame(q, fixedBot, 1).state }))
      .find((x) => x.st.status === 'stuck')!
    expect(stuck).toBeDefined()
    const kind = stuck.q.queue[stuck.st.placed].kind
    expect(legalMoves(stuck.st.cells, kind)).toEqual([])
    expect(canPlaceAny(stuck.st.cells, kind)).toBe(false)
    for (let m = 0; m < MOVE_COUNT; m++) expect(applyMove(stuck.q, stuck.st, m)).toBe(stuck.st)
  })

  it('놓을 수 있는 수 = 엔진이 받아 주는 수(모양이 같은 회전은 하나만 센다)', () => {
    let s = initialState(p)
    for (const m of GOLDEN.validMoves.slice(0, 12)) {
      const kind = p.queue[s.placed].kind
      const legal = new Set(legalMoves(s.cells, kind))
      for (let mv = 0; mv < MOVE_COUNT; mv++) {
        if (!UNIQUE_ROTS[kind].includes(rotOfMove(mv))) continue
        expect(legal.has(mv), String(mv)).toBe(applyMove(p, s, mv) !== s)
      }
      s = applyMove(p, s, m)
    }
    expect(anchorOfMove(moveOf(3, 40))).toBe(40)
  })
})

describe('연습 판', () => {
  it('시드 200개: 같은 시드 = 같은 판 · 첫 3조각 줄 수확', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const g = generate(seed * 7919)
      expect(puzzleHash(practicePuzzle(seed * 7919))).toBe(puzzleHash(g.puzzle))
      expect(replay(g.puzzle, g.opening).harvests).toBeGreaterThanOrEqual(1)
    }
  })
})

describe('퇴화 봇 vs 사람형 (고정 60시드 = 2026-12-26부터 60일, 점수 중앙값)', () => {
  it('들어갈 자리 셈(줄 비트 연산) = 칸마다 보는 legalMoves — 봇 판 240개 × 9종', () => {
    let checked = 0
    for (const q of gatePuzzles().slice(0, 10)) {
      let s = initialState(q)
      for (const m of playGame(q, fixedBot, 7).moves) {
        s = applyMove(q, s, m)
        let naive = 0
        for (let k = 0; k < KINDS.length; k++) {
          const any = legalMoves(s.cells, k).length > 0
          expect(canPlaceAny(s.cells, k)).toBe(any)
          if (!any) naive++
        }
        expect(unfitKinds(s.cells)).toBe(naive)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(200)
  })

  it('관문: 탐욕 봇 ≤ 사람형 × 0.5 (G0 60시드 0.44) — 고정·무작위도 ≤ 0.5', () => {
    const ps = gatePuzzles()
    const human = med(ps, humanBot)
    const greedy = med(ps, greedyBot)
    const fixed = med(ps, fixedBot)
    const random = med(ps, randomBot)
    // 값 고정(중앙값 × 2): 엔진·봇을 바꾸면 G1 4장과 PR 본문을 같이 고친다
    expect({ human, greedy, fixed, random }).toEqual({ human: 413, greedy: 182, fixed: 147, random: 14 })
    expect(greedy * 2).toBeLessThanOrEqual(human)
    expect(fixed * 2).toBeLessThanOrEqual(human)
    expect(random * 2).toBeLessThanOrEqual(human)
  })

  it("오답 검사 변이 '배수 0'(줄마다 7점, 한 색 ×3·동시 ×n 없음): 탐욕 > 사람형 × 0.5 → 관문 빨강(관문이 얕은 판을 잡는다)", () => {
    const ps = gatePuzzles()
    const human = med(ps, humanBot, FLAT)
    const greedy = med(ps, greedyBot, FLAT)
    expect({ human, greedy }).toEqual({ human: 126, greedy: 126 })
    expect(greedy * 2).toBeGreaterThan(human)
  })

  it("기록(관문 아님): '돌 0' 변이 탐욕 ÷ 사람형 = 154/350 = 0.44 — G0 0.56(빨강) 재현 안 됨, G1 4장 위험 1", () => {
    const ps = noStones(gatePuzzles())
    const human = med(ps, humanBot)
    const greedy = med(ps, greedyBot)
    expect({ human, greedy }).toEqual({ human: 350, greedy: 154 })
  })

  it('기록(관문 아님): 동점 무작위 탐욕 ÷ 사람형 = 126/413 = 0.31 (G0 탐욕 0.37과 같은 쪽)', () => {
    expect(med(gatePuzzles(), greedyRandomTieBot)).toBe(126)
  })
})
