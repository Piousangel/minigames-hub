import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { HOP_PROTO_PUZZLES, applyMove, hopGoal, initialState, legalMoves, solveHop, type HopPuzzle } from './engine'
import { GATE, R3_OPTS, flowersSpread, generateHop, gradeHop, passesGate, summarize } from './generator'

const sha = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex')

describe('꽃담 G2 생성기', () => {
  it('같은 시드 2회 → 같은 판, 다른 시드 → 대체로 다른 판', () => {
    for (const seed of [1, 7, 42, 2026]) expect(generateHop(seed)).toEqual(generateHop(seed))
    const keys = new Set(Array.from({ length: 30 }, (_, i) => JSON.stringify({ ...generateHop(i), id: '' })))
    expect(keys.size).toBeGreaterThan(25)
  })

  it('만든 판은 규칙에 맞다: 칸이 겹치지 않고, 시작부터 목표가 아니고, 고정 울타리는 판 안', () => {
    for (let seed = 0; seed < 40; seed++) {
      const p = generateHop(seed)
      const cells = [p.start, ...p.flowers, ...p.weeds]
      expect(new Set(cells).size, `seed ${seed}`).toBe(cells.length)
      expect(p.weeds.length).toBeGreaterThan(0)
      expect(p.flowers.length).toBeGreaterThan(0)
      for (const c of cells) expect(c >= 0 && c < p.n * p.n).toBe(true)
      for (const e of p.fixed) expect(e >= 0 && e < 2 * p.n * (p.n - 1)).toBe(true)
      expect(hopGoal(p, initialState(p)), `seed ${seed}`).toBe(false)
    }
  })

  it('손으로 푼 고정 판 3개: gradeHop의 최소 턴·울타리 집합이 손 풀이와 같다', () => {
    // p1 1턴(빈 칸 하나 메우기) · p2 3턴(모서리 두 변 + 거리) · p3 3턴(순서 퍼즐, 집합 1)
    const hand: Record<string, [number, number]> = { 'p1-split': [1, 1], 'p2-corner': [3, 12], 'p3-order': [3, 1] }
    for (const p of HOP_PROTO_PUZZLES) {
      const g = gradeHop(p, { botTrials: 50, botSeed: 3 })
      expect([g.min, g.fenceSetsAtMin], p.id).toEqual(hand[p.id])
    }
  })

  it('gradeHop은 턴 한도를 최소 + 2로 다시 매긴 판을 돌려주고, 그 판의 해 수순이 실제로 통한다', () => {
    for (let seed = 0; seed < 8; seed++) {
      const g = gradeHop(generateHop(seed), { botTrials: 30, botSeed: 1 })
      if (g.min === null) continue
      expect(g.puzzle.turns).toBe(g.min + 2)
      let s = initialState(g.puzzle)
      for (const m of g.line!) {
        expect(legalMoves(g.puzzle, s)).toContainEqual(m)
        s = applyMove(s, m)
      }
      expect(hopGoal(g.puzzle, s)).toBe(true)
    }
  })

  it('봇 해결률은 고정 시드에서 재현된다(1,000회 기준과 같은 경로)', () => {
    const p = generateHop(5)
    const a = gradeHop(p, { botTrials: 1000, botSeed: 9 })
    const b = gradeHop(p, { botTrials: 1000, botSeed: 9 })
    expect(a.bot).toBe(b.bot)
  })

  it('합격선: 최소 턴 ≥3 · 집합 ≤3 · 봇 <20% — 경계값', () => {
    expect(GATE).toEqual({ minTurns: 3, maxSets: 3, maxBot: 0.2, passRatio: 0.1, maxBoxBot: 0 })
    const base = { min: 3, fenceSetsAtMin: 3, bot: 0.199 }
    expect(passesGate(base)).toBe(true)
    expect(passesGate({ ...base, min: 2 })).toBe(false)
    expect(passesGate({ ...base, min: null })).toBe(false)
    expect(passesGate({ ...base, fenceSetsAtMin: 4 })).toBe(false)
    expect(passesGate({ ...base, bot: 0.2 })).toBe(false)
    // 순서 퍼즐 p3도 봇이 절반 넘게 풀어 탈락해야 한다(리뷰 11-20 지적 11)
    const p3 = HOP_PROTO_PUZZLES[2]
    expect(passesGate(gradeHop(p3, { botTrials: 400, botSeed: 11 }))).toBe(false)
  })

  it('합격 판은 렌더 없이 데이터만으로 최소 턴을 싣는다(프로토의 동기 솔버 제거 근거)', () => {
    for (const p of HOP_PROTO_PUZZLES) expect(p.min, p.id).toBe(solveHop(p).min)
    const g = gradeHop(generateHop(3), { botTrials: 10, botSeed: 1 })
    const p: HopPuzzle = g.puzzle
    expect(p.min ?? null).toBe(g.min)
  })

  it('분포 요약은 합격 비율과 판정을 낸다', () => {
    const rows = [
      { min: 3, fenceSetsAtMin: 1, bot: 0.05 },
      { min: 1, fenceSetsAtMin: 1, bot: 0.9 },
      { min: null, fenceSetsAtMin: 0, bot: 0 },
      { min: 4, fenceSetsAtMin: 2, bot: 0.1 },
    ]
    const s = summarize(rows)
    expect(s.total).toBe(4)
    expect(s.passed).toBe(2)
    expect(s.ratio).toBe(0.5)
    expect(s.verdict).toBe('G3')
    expect(s.minHist).toEqual({ '1': 1, '3': 1, '4': 1, 'none': 1 })
    expect(summarize([rows[1]]).verdict).toBe('below')
  })
})

describe('꽃담 #371 R3 옵션 — 기존 경로 불변', () => {
  // 오답 검사(카드): 옵션 없는 기존 경로 출력이 #371 이전(main 644877f)과 바이트 그대로. 값은 그 커밋에서 뽑아 적었다.
  it('스냅숏: generateHop(141)·generateHop(1013) 리터럴', () => {
    expect(JSON.stringify(generateHop(141))).toBe('{"id":"g-141","n":5,"start":6,"flowers":[20],"weeds":[14,16],"fixed":[2,5,17,30],"turns":4}')
    expect(JSON.stringify(generateHop(1013))).toBe('{"id":"g-1013","n":5,"start":7,"flowers":[2],"weeds":[9,10,11],"fixed":[1,17],"turns":4}')
  })

  it('스냅숏: 옵션 없는 시드 0~9999 · { flowers: [2, 3] } 시드 0~1999 전체 해시', () => {
    expect(sha(Array.from({ length: 10000 }, (_, i) => generateHop(i)))).toBe('b41a4a117701b1ec18a6b77a95eb986873be7d7e527cbaa190d775ea46b9e813')
    expect(sha(Array.from({ length: 2000 }, (_, i) => generateHop(i, { flowers: [2, 3] })))).toBe('564c4c64c1a5e86f3e7c44e42aa3b42e0e8190f2da60b31e7c9a65000fa86ae8')
    // minFlowerGap 0은 '검사 없음' — 기존 경로와 같다
    for (let i = 0; i < 200; i++) expect(generateHop(i, { minFlowerGap: 0 })).toEqual(generateHop(i))
  })

  it('R3: 꽃 2~3송이 · 서로 맨해튼 ≥3 · 규칙에 맞는 판 · 결정적', () => {
    for (let seed = 0; seed < 500; seed++) {
      const p = generateHop(seed, R3_OPTS)
      expect(p.flowers.length, `seed ${seed}`).toBeGreaterThanOrEqual(2)
      expect(p.flowers.length, `seed ${seed}`).toBeLessThanOrEqual(3)
      expect(flowersSpread(p.n, p.flowers, 3), `seed ${seed}`).toBe(true)
      const cells = [p.start, ...p.flowers, ...p.weeds]
      expect(new Set(cells).size).toBe(cells.length)
      expect(hopGoal(p, initialState(p)), `seed ${seed}`).toBe(false)
      expect(generateHop(seed, R3_OPTS)).toEqual(p)
    }
  })

  it('R3: 첫 추첨이 이미 분산이면 { flowers: [2, 3] }와 같은 판(재추첨은 어긋날 때만)', () => {
    let same = 0
    for (let seed = 0; seed < 300; seed++) {
      const plain = generateHop(seed, { flowers: [2, 3] })
      if (!flowersSpread(plain.n, plain.flowers, 3)) continue
      expect(generateHop(seed, R3_OPTS), `seed ${seed}`).toEqual(plain)
      same++
    }
    expect(same).toBeGreaterThan(100)
  })

  it('flowersSpread 경계: 거리 2는 탈락, 3은 통과', () => {
    expect(flowersSpread(5, [0, 2], 3)).toBe(false)
    expect(flowersSpread(5, [0, 6], 3)).toBe(false)
    expect(flowersSpread(5, [0, 7], 3)).toBe(true)
    expect(flowersSpread(5, [0, 3], 3)).toBe(true)
    expect(flowersSpread(5, [0, 11, 24], 3)).toBe(true)
    expect(flowersSpread(5, [0, 11, 12], 3)).toBe(false)
  })
})
