import { describe, expect, it } from 'vitest'
import { todayPuzzle } from './daily'
import { CHECK, next32, practicePuzzle, replay, SOLUTIONS, stateHash } from './engine'
import { GOLDEN } from './golden'
import { browserProgress, compactMoves, EMPTY, MAX_MOVES, memoryProgress, parseSaved, RG_KEY, sameAsLastCheck } from './progress'

// 카드 #711 PR-B 체크리스트 ①(#719 리뷰 RockGrove.tsx:88,99-103) 진행 저장의 순수 쪽.
// 오답 검사: 압축한 수 열의 재생 상태가 원래 수 열과 다르면(확인 횟수·피드백·놓은 칸 중 하나라도) 빨강 — 저장·복원이 점수를 바꾼다.
function fakeKV() {
  const m = new Map<string, string>()
  return {
    m,
    kv: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) },
  }
}

describe('수 열 압축 — replay(압축) = replay(원래)', () => {
  const p = todayPuzzle(GOLDEN.date)

  it('골든 23수: 압축해도 상태 해시 = 골든, 무시되는 수(바위 탭·닫힌 확인·끝난 뒤 탭)는 빠진다', () => {
    const c = compactMoves(p, GOLDEN.moves)
    expect(stateHash(p, replay(p, c))).toBe(GOLDEN.stateHash)
    expect(c.length).toBeLessThan(GOLDEN.moves.length)
    expect(c.filter((m) => m === CHECK)).toHaveLength(GOLDEN.checks)
    expect(c).not.toContain(GOLDEN.rocks[0].cell)
  })

  it('무작위 수 열 400개(바위 탭·확인·같은 칸 연타 섞음): 압축 상태 = 원래 상태, 압축 뒤에 수를 더 붙여도 같다, 두 번 압축 = 한 번', () => {
    let s = 99
    const rnd = (n: number) => {
      const [ns, u] = next32(s)
      s = ns
      return u % n
    }
    let checks = 0
    for (let i = 0; i < 400; i++) {
      const puzzle = i % 2 ? p : practicePuzzle(rnd(1 << 30))
      // 답 근처를 돌게: 답 칸 위주 + 아무 칸 + 확인
      const sol: number[] = []
      for (let c = 0; c < 36; c++) if ((puzzle.solution[(c / 6) | 0] >> c % 6) & 1) sol.push(c)
      const moves = Array.from({ length: 10 + rnd(80) }, () => {
        const k = rnd(10)
        return k < 2 ? CHECK : k < 6 ? sol[rnd(sol.length)] : rnd(37)
      })
      // 유효한 확인이 여러 번 든 열: 규칙을 지키는 배치(빈 판 해) 몇 개를 차례로 만들며 확인, 사이에 연타·바위 탭·답 배치
      if (i % 4 < 2) {
        const start = replay(puzzle, moves).rows
        let cur = new Set<number>()
        for (let c = 0; c < 36; c++) if ((start[(c / 6) | 0] >> c % 6) & 1) cur.add(c)
        const open = SOLUTIONS.filter((l) => puzzle.rocks.every((r) => !((l[(r.cell / 6) | 0] >> r.cell % 6) & 1)))
        for (let k = 0; k < 1 + rnd(4); k++) {
          const target = k === 2 ? puzzle.solution : open[rnd(open.length)]
          const want = new Set<number>()
          for (let c = 0; c < 36; c++) if ((target[(c / 6) | 0] >> c % 6) & 1) want.add(c)
          for (let c = 0; c < 36; c++) if (cur.has(c) !== want.has(c)) moves.push(c)
          moves.push(rnd(36), CHECK)
          moves.push(moves[moves.length - 2], CHECK, puzzle.rocks[0].cell)
          cur = want
        }
      }
      const c = compactMoves(puzzle, moves)
      expect(stateHash(puzzle, replay(puzzle, c))).toBe(stateHash(puzzle, replay(puzzle, moves)))
      const tail = [rnd(36), CHECK, rnd(36)]
      expect(stateHash(puzzle, replay(puzzle, [...c, ...tail]))).toBe(stateHash(puzzle, replay(puzzle, [...moves, ...tail])))
      expect(compactMoves(puzzle, c)).toEqual(c)
      checks += replay(puzzle, moves).checks
    }
    expect(checks, '유효한 확인이 실제로 많이 든 상태에서 돈다').toBeGreaterThan(300)
  })

  it('같은 배치 다시 확인 감지: 틀린 확인 직후 = true, 나무를 옮기면 false, 되돌리면 다시 true, 확인 전 = false', () => {
    const first = GOLDEN.moves.slice(0, 17) // 17번째 수 = 첫 확인(틀림 2)
    expect(sameAsLastCheck(p, first.slice(0, 16))).toBe(false)
    expect(sameAsLastCheck(p, first)).toBe(true)
    expect(sameAsLastCheck(p, [...first, 15])).toBe(false)
    expect(sameAsLastCheck(p, [...first, 15, 15])).toBe(true)
  })
})

describe('저장 키 best:rock-grove 1개 — 읽기·쓰기', () => {
  it('쓴 값을 그대로 읽는다(오늘의 판 · 연습 따로), 키는 하나', () => {
    const { m, kv } = fakeKV()
    const store = browserProgress(() => kv)
    store.save({ daily: { date: GOLDEN.date, moves: [1, 2, CHECK] }, practice: { seed: 42, moves: [5] } })
    expect([...m.keys()]).toEqual([RG_KEY])
    expect(browserProgress(() => kv).load()).toEqual({ daily: { date: GOLDEN.date, moves: [1, 2, CHECK] }, practice: { seed: 42, moves: [5] } })
  })

  it('깨진 값: 모양이 틀린 쪽만 null(다른 쪽은 살림), JSON 오류·null·숫자 = 빈 값', () => {
    expect(parseSaved(null)).toEqual(EMPTY)
    expect(parseSaved('nope')).toEqual(EMPTY)
    expect(parseSaved('5')).toEqual(EMPTY)
    expect(parseSaved(JSON.stringify({ daily: { date: '2026-12-3', moves: [] }, practice: { seed: 1, moves: [0] } }))).toEqual({
      daily: null,
      practice: { seed: 1, moves: [0] },
    })
    for (const moves of [[37], [-1], [1.5], ['1'], Array(MAX_MOVES + 1).fill(0)])
      expect(parseSaved(JSON.stringify({ daily: { date: GOLDEN.date, moves } })).daily, JSON.stringify(moves).slice(0, 20)).toBeNull()
    for (const seed of [-1, 2 ** 32, 1.5, '3']) expect(parseSaved(JSON.stringify({ practice: { seed, moves: [] } })).practice).toBeNull()
  })

  it('저장소가 없거나 던지면 읽기 = 빈 값, 쓰기 = 무시(예외 0)', () => {
    const throwing = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('quota')
      },
    }
    for (const kv of [() => null, () => throwing]) {
      const store = browserProgress(kv)
      expect(store.load()).toEqual(EMPTY)
      expect(() => store.save({ daily: { date: GOLDEN.date, moves: [1] }, practice: null })).not.toThrow()
    }
  })

  it('메모리 저장소(/tools): 저장 키 0, 쓴 값을 그대로 돌려준다', () => {
    const store = memoryProgress()
    expect(store.load()).toEqual(EMPTY)
    store.save({ daily: { date: GOLDEN.date, moves: [3] }, practice: null })
    expect(store.load().daily?.moves).toEqual([3])
  })
})
