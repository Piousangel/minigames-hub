import { describe, expect, it } from 'vitest'
import { applyMove, edgeCount, hopGoal, initialState, legalMoves, mulberry32, reachable, regions, solveHop, type EdgeId, type HopMove, type HopPuzzle, type HopState } from './engine'
import { R3_OPTS, generateHop, gradeHop } from './generator'
import {
  DRAG_PX,
  GARDEN_ONE,
  TAP_PX,
  cutEdges,
  cutReport,
  dragSide,
  failCopy,
  fencePressMove,
  fencePressStart,
  fencesNeeded,
  gardenPuzzle,
  hopPressMove,
  hopPressRelease,
  hopPressStart,
  leakPaths,
  resultLine,
} from './garden'

/**
 * 스펙 13장 시안 판 = 옛 1번 판(시드 141, #289~#371 세트). 하늘색 칸·실패 숫자·새는 길의 손 계산 값은 이 판 기준이라 #372(세트 교체) 뒤에도
 * 고정 픽스처로 둔다 — 지금 함수로 다시 계산해 넣으면 같은 함수로 같은 함수를 검사하게 된다. 지금 1번 판은 아래 '1번 판' 묶음이 솔버 재생으로 본다.
 */
const SPEC: HopPuzzle = { ...generateHop(141), turns: 5, min: 3 }
const SPEC_LINE: HopMove[] = [
  { to: 10, fence: 28 },
  { to: 15, fence: 32 },
  { to: 20, fence: 36 },
]
// 시안 실패판(스펙 13장 G3-2, 시안 판 SPEC): 6→11 아래 · →15 오른 · →21 위 · →22 오른 · →20 오른 (엔진 id로)
const FAIL_LINE: HopMove[] = [
  { to: 11, fence: 11 },
  { to: 15, fence: 32 },
  { to: 21, fence: 16 },
  { to: 22, fence: 38 },
  { to: 20, fence: 36 },
]
const play = (p: HopPuzzle, line: HopMove[]): HopState => line.reduce((s, m) => applyMove(s, m), initialState(p))

/** 울타리 k개 이하 조합 전수 — 최소 절단의 정답 대조용(느리지만 확실). */
function bruteNeeded(p: HopPuzzle, s: HopState, cap: number): number | null {
  const free: EdgeId[] = []
  for (let e = 0; e < edgeCount(p.n); e++) if (!s.fences.has(e)) free.push(e)
  const chosen: EdgeId[] = []
  // 뛰기 제약 무시: 말랑이는 지금 영역 안 어디든(= 꽃 칸에) 설 수 있다. 꽃이 이미 영역 밖이면 불가능.
  const reg0 = regions(p.n, s.fences)
  if (p.flowers.some((f) => reg0[f] !== reg0[s.pos])) return null
  const ok = () => hopGoal(p, { pos: p.flowers[0], fences: new Set([...s.fences, ...chosen]) })
  const rec = (start: number, k: number): boolean => {
    if (chosen.length === k) return ok()
    for (let i = start; i < free.length; i++) {
      chosen.push(free[i])
      if (rec(i + 1, k)) return true
      chosen.pop()
    }
    return false
  }
  for (let k = 0; k <= cap; k++) {
    chosen.length = 0
    if (rec(0, k)) return k
  }
  return null
}

describe('꽃담 — 1번 판은 엔진 판 그대로(#372: 시드 6211, R3)', () => {
  it('오답 검사: 1번 판 = gradeHop(generateHop(6211, R3_OPTS)).puzzle (시작·꽃·잡초·고정 울타리·턴 한도 5·최소 3)', () => {
    expect(GARDEN_ONE.seed).toBe(6211)
    const g = gradeHop(generateHop(GARDEN_ONE.seed, R3_OPTS), { botTrials: 20, botSeed: 7 })
    const p = gardenPuzzle()
    expect(p).toEqual(g.puzzle)
    expect([p.turns, p.min, g.min]).toEqual([5, 3, 3])
    // 시안 사본이 아니라 생성기에서 오는지: 다른 시드를 넣으면 다른 판
    expect(generateHop(6212, R3_OPTS)).not.toEqual(generateHop(GARDEN_ONE.seed, R3_OPTS))
  })

  it('1번 판 최소 해(솔버)를 합법 수로 재생하면 정확히 3턴에 목표 — 중간 목표 0, 끝에서 더 필요한 울타리 0·새는 길 0, 시작 값은 0 < v ≤ 3', () => {
    const p = gardenPuzzle()
    const line = solveHop(p, 4).line!
    expect(line).toHaveLength(3)
    let s = initialState(p)
    const v0 = fencesNeeded(p, s)!
    expect(v0).toBeGreaterThan(0)
    expect(v0).toBeLessThanOrEqual(p.min!)
    line.forEach((m, t) => {
      expect(hopGoal(p, s), `${t}턴 전 이미 목표`).toBe(false)
      expect(legalMoves(p, s)).toContainEqual(m)
      expect(reachable(p, s)).toContain(m.to)
      s = applyMove(s, m)
    })
    expect(hopGoal(p, s)).toBe(true)
    expect(fencesNeeded(p, s)).toBe(0)
    expect(leakPaths(p, s)).toEqual([])
  })
})

describe('꽃담 slice — 시안 판(스펙 13장, 옛 1번 판 141)', () => {
  it('첫 하늘색 칸 = reachable(시작 6)', () => {
    const p = SPEC
    expect(reachable(p, initialState(p))).toEqual([0, 1, 2, 5, 6, 7, 8, 10, 11, 12])
  })

  it('최소 해 3수(→10 오른·→15 오른·→20 오른)로 목표, 시안 실패 5수는 합법이지만 목표 아님', () => {
    const p = SPEC
    expect(hopGoal(p, play(p, SPEC_LINE))).toBe(true)
    let s = initialState(p)
    for (const m of FAIL_LINE) {
      expect(legalMoves(p, s).some((x) => x.to === m.to && x.fence === m.fence), `${m.to}/${m.fence}`).toBe(true)
      s = applyMove(s, m)
    }
    expect(hopGoal(p, s)).toBe(false)
  })
})

describe('꽃담 slice — 입력 판정(스펙 13장 G3-3 입력 경계 확정)', () => {
  it('dragSide: 24px 이상·주축 ±30° 안만 방향(위0·오른1·아래2·왼3), 그 밖은 null', () => {
    expect([dragSide(30, 0), dragSide(0, 30), dragSide(-30, 0), dragSide(0, -30)]).toEqual([1, 2, 3, 0])
    expect(dragSide(DRAG_PX - 1, 0)).toBeNull() // 문턱 미만
    expect(dragSide(DRAG_PX, 0)).toBe(1)
    expect(dragSide(30, 30)).toBeNull() // 45° 대각선
    expect(dragSide(100, 57)).toBe(1) // 29.7°
    expect(dragSide(100, 59)).toBeNull() // 30.5°
    expect(dragSide(-57, -100)).toBe(0)
  })

  it('뛰기: 12px 미만이면 탭, 한 번이라도 12px 넘게 움직이면 돌아와 떼도 취소', () => {
    expect(hopPressRelease(hopPressStart(), TAP_PX - 1, 0)).toBe('tap')
    expect(hopPressRelease(hopPressStart(), 0, TAP_PX)).toBe('cancel')
    const slipped = hopPressMove(hopPressStart(), 15, 0)
    expect(hopPressRelease(slipped, 0, 0)).toBe('cancel')
    expect(hopPressRelease(hopPressMove(hopPressStart(), 5, 5), 3, 3)).toBe('tap')
  })

  it('울타리: 끈 방향이 변, 처음 누른 점 12px 안으로 돌아오면 취소, 빈 탭은 아무 일 없음', () => {
    expect(fencePressStart(null).side).toBeNull()
    expect(fencePressMove(fencePressStart(null), 2, 1).side).toBeNull() // 빈 탭
    const right = fencePressMove(fencePressStart(null), 60, 4)
    expect(right.side).toBe(1)
    expect(fencePressMove(right, 18, 0).side).toBe(1) // 12~24px 구간은 앞 판정 유지
    expect(fencePressMove(right, 5, 0).side).toBeNull() // 돌아와 떼기 = 취소
    // 판 밖까지 끌어도(좌표와 무관) 방향만 본다 — 맨 아래 줄에서 아래로 = 아래 변
    expect(fencePressMove(fencePressStart(null), 0, 140).side).toBe(2)
    // 대각선으로 가면 미리보기 없음
    expect(fencePressMove(right, 50, 50).side).toBeNull()
  })

  it('울타리: 변 점을 누르면 그 변 미리보기, 그대로 떼면 확정, 끌면 끈 방향이 이긴다', () => {
    const dot = fencePressStart(2)
    expect(dot.side).toBe(2)
    expect(fencePressMove(dot, 4, 3).side).toBe(2)
    const dragged = fencePressMove(dot, 40, 0)
    expect(dragged.side).toBe(1)
    expect(fencePressMove(dragged, 2, 0).side).toBeNull()
  })
})

describe('꽃담 slice — 실패 숫자(목표까지 더 필요한 울타리 = 최소 절단, 시안 판)', () => {
  it('오답 검사: 시안 실패판 5수 뒤 = 1, 최소 절단 변은 한 개로 목표가 되는 변(10·15·28) 중 하나', () => {
    const p = SPEC
    const s = play(p, FAIL_LINE)
    expect(fencesNeeded(p, s)).toBe(1)
    const singles: EdgeId[] = []
    for (let e = 0; e < edgeCount(p.n); e++) if (!s.fences.has(e) && hopGoal(p, { pos: s.pos, fences: new Set([...s.fences, e]) })) singles.push(e)
    expect(singles).toEqual([10, 15, 28])
    const cut = cutEdges(p, s)!
    expect(cut).toHaveLength(1)
    expect(singles).toContain(cut[0])
  })

  it('시작 판에서 값은 0보다 크고 최소 턴(3)보다 크지 않다, 목표 상태는 0', () => {
    const p = SPEC
    const v = fencesNeeded(p, initialState(p))!
    expect(v).toBeGreaterThan(0)
    expect(v).toBeLessThanOrEqual(p.min!)
    expect(fencesNeeded(p, play(p, SPEC_LINE))).toBe(0)
  })

  it('무작위 상태 60개에서 전수 탐색 값과 같다(3개 이하일 때), 꽃이 이미 떨어진 판은 null', () => {
    const p = SPEC
    const rnd = mulberry32(281)
    let compared = 0
    for (let i = 0; i < 60; i++) {
      let s = initialState(p)
      const k = 1 + Math.floor(rnd() * 4)
      for (let t = 0; t < k; t++) {
        const ms = legalMoves(p, s)
        if (!ms.length) break
        s = applyMove(s, ms[Math.floor(rnd() * ms.length)])
      }
      const brute = bruteNeeded(p, s, 3)
      const got = fencesNeeded(p, s)
      if (brute === null) {
        if (got !== null) expect(got).toBeGreaterThan(3)
        continue
      }
      compared++
      expect(got, `state ${i}`).toBe(brute)
    }
    expect(compared).toBeGreaterThan(30)
    // 꽃(20)을 말랑이(6)에게서 완전히 떼어 낸 상태: 울타리는 못 치우므로 목표 불가
    const cutOff: HopState = { pos: 6, fences: new Set([...p.fixed, 15, 36]) }
    expect(fencesNeeded(p, cutOff)).toBeNull()
  })

  it('새는 길: 실패판에서 말랑이 영역의 잡초마다 말랑이까지 최단 경로, 16은 17로 샌다', () => {
    const p = SPEC
    const paths = leakPaths(p, play(p, FAIL_LINE))
    expect(paths.map((x) => [x[0], x[x.length - 1]])).toEqual([
      [14, 20],
      [16, 20],
    ])
    expect(paths[1][1]).toBe(17)
    expect(leakPaths(p, play(p, SPEC_LINE))).toEqual([])
  })
})

describe('꽃담 slice — 결과 형식', () => {
  it('오답 검사: `Fence Garden #1 — 3 turns (fewest: 3)`, 별·이모지 없음', () => {
    expect(resultLine(1, 3, 3)).toBe('Fence Garden #1 — 3 turns (fewest: 3)')
    expect(resultLine(1, 5, 3)).toBe('Fence Garden #1 — 5 turns (fewest: 3)')
    expect(resultLine(1, 1, 1)).toBe('Fence Garden #1 — 1 turn (fewest: 1)')
    for (const t of [1, 3, 4, 5]) expect(resultLine(1, t, 3)).not.toMatch(/[★☆\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u)
  })
})

// 카드 621 — 실패 문구 원인 구분. 연습 12판 세트 교체 뒤에도 깨지지 않게 고정 시드 픽스처(SPEC = 시드 141, OVER_CAP_PUZZLE = 시드 91)와
// 무작위 봇(mulberry32(7)) 패배 수순으로 고정한다.
describe('꽃담 실패 문구 — 꽃 잘림 vs 상한 초과(카드 621)', () => {
  const OVER_CAP_PUZZLE: HopPuzzle = { ...generateHop(91), turns: 6, min: 4 }
  const lose = (p: HopPuzzle, line: HopMove[]) => {
    const s = play(p, line)
    const stuck = legalMoves(p, s).length === 0
    return { p, s, stuck, copy: failCopy(cutReport(p, s), stuck, leakPaths(p, s).length) }
  }

  it('오답 검사 ①: 꽃이 말랑이 영역 안인데 울타리 4개로 못 끊는 패배(고정 시드 91)는 꽃 잘림 문구가 아니다', () => {
    const { p, s, stuck, copy } = lose(OVER_CAP_PUZZLE, [
      { to: 5, fence: 24 },
      { to: 11, fence: 29 },
      { to: 6, fence: 25 },
      { to: 1, fence: 21 },
      { to: 11, fence: 6 },
      { to: 15, fence: 15 },
    ])
    const reg = regions(p.n, s.fences)
    expect(p.flowers.every((f) => reg[f] === reg[s.pos])).toBe(true) // 꽃은 말랑이 곁
    expect(stuck).toBe(false)
    expect(cutEdges(p, s)).toBeNull() // 판정·탐색은 그대로(상한 4 초과)
    expect(cutReport(p, s)).toEqual({ cut: null, reason: 'overCap' })
    expect(bruteNeeded(p, s, 4)).toBeNull() // 정말로 4개로는 안 됨
    const text = copy.title + ' ' + copy.body
    expect(text).not.toMatch(/cut off|fenced away/)
    const n = leakPaths(p, s).length
    expect(n).toBeGreaterThan(0) // 잡초가 말랑이 영역에 남음 = 빨간 길이 있음
    expect(copy.title).toBe(n > 1 ? 'Burrs still reach Mallang' : 'A burr still reaches Mallang')
    expect(copy.body).toContain(`more than 4 fences`)
  })

  it('오답 검사 ②: 꽃이 정말 끊긴 패배(고정 시드 141)는 지금 문구 그대로 — 가시가 닿는다고 말하지 않는다', () => {
    const { p, s, stuck, copy } = lose(SPEC, [
      { to: 11, fence: 6 },
      { to: 12, fence: 7 },
      { to: 11, fence: 29 },
      { to: 11, fence: 11 },
      { to: 10, fence: 10 },
    ])
    const reg = regions(p.n, s.fences)
    expect(p.flowers.some((f) => reg[f] !== reg[s.pos])).toBe(true)
    expect(stuck).toBe(false)
    expect(cutReport(p, s)).toEqual({ cut: null, reason: 'severed' })
    expect(copy).toEqual({ title: 'A flower got cut off', body: 'A flower is fenced away from Mallang — undo or try again.' })
    expect(copy.title + copy.body).not.toMatch(/burr/i)
  })

  it('절단이 있는 패배 문구는 옮기기 전과 바이트 동일(One fence short · 빨간 점선)', () => {
    const p = SPEC
    const s = play(p, FAIL_LINE)
    expect(failCopy(cutReport(p, s), false, 1)).toEqual({
      title: 'One fence short',
      body: 'The red dash would have closed it — a burr still reaches Mallang along the red path.',
    })
    expect(failCopy({ cut: [1, 2], reason: null }, false, 2)).toEqual({
      title: '2 fences short',
      body: 'The red dashes would have closed it — the burrs still reach Mallang along the red path.',
    })
    expect(failCopy({ cut: null, reason: 'severed' }, true, 0).title).toBe('Mallang is boxed in')
  })
})
