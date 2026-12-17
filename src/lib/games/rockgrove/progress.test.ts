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
      expect(sameAsLastCheck(puzzle, c), 'Check 열림(같은 배치 다시 확인)도 같다').toBe(sameAsLastCheck(puzzle, moves))
      expect(c.length, '압축 길이 ≤ 확인 수 + 48').toBeLessThanOrEqual(replay(puzzle, moves).checks + 48)
      const tail = [rnd(36), CHECK, rnd(36)]
      expect(stateHash(puzzle, replay(puzzle, [...c, ...tail]))).toBe(stateHash(puzzle, replay(puzzle, [...moves, ...tail])))
      expect(sameAsLastCheck(puzzle, [...c, ...tail])).toBe(sameAsLastCheck(puzzle, [...moves, ...tail]))
      expect(compactMoves(puzzle, c)).toEqual(c)
      checks += replay(puzzle, moves).checks
    }
    expect(checks, '유효한 확인이 실제로 많이 든 상태에서 돈다').toBeGreaterThan(300)
  })

  // #711 PR-B 리뷰(/code-review high ③): 확인 사이에 나무를 많이 옮기는 긴 판은 옛 압축(확인 구간마다 바뀐 칸 홀짝)으로 확인 100번대에
  // MAX_MOVES를 넘어 저장 값이 '깨진 값'이 되고 새로 고치면 점수가 0으로 돌아갔다. 압축은 확인 횟수 + 48 안이어야 한다.
  it('긴 판(확인 150번, 확인마다 다른 배치로 크게 옮김): 압축 길이 ≤ 확인 수 + 48, 상태·Check 열림 그대로, 저장 값이 다시 읽힌다', () => {
    const open = SOLUTIONS.filter((l) => p.rocks.every((r) => !((l[(r.cell / 6) | 0] >> r.cell % 6) & 1)) && l.some((v, i) => v !== p.solution[i]))
    const cellsOf = (l: readonly number[]) => Array.from({ length: 36 }, (_, c) => c).filter((c) => (l[(c / 6) | 0] >> c % 6) & 1)
    const moves: number[] = []
    let cur = new Set<number>()
    for (let k = 0; k < 150; k++) {
      const want = new Set(cellsOf(open[(k * 37) % open.length]))
      for (let c = 0; c < 36; c++) if (cur.has(c) !== want.has(c)) moves.push(c)
      moves.push(CHECK)
      cur = want
    }
    moves.push(0, 7, 7, 11)
    const c = compactMoves(p, moves)
    expect(replay(p, moves).checks).toBe(150)
    expect(c.length).toBeLessThanOrEqual(150 + 48)
    expect(stateHash(p, replay(p, c))).toBe(stateHash(p, replay(p, moves)))
    expect(sameAsLastCheck(p, c)).toBe(sameAsLastCheck(p, moves))
    const { kv } = fakeKV()
    browserProgress(() => kv).save({ daily: { date: GOLDEN.date, moves: c } })
    expect(stateHash(p, replay(p, browserProgress(() => kv).load().daily!.moves))).toBe(stateHash(p, replay(p, moves)))
  })

  it('끝난 판 압축: 확인 k번 끝 = 틀린 배치로 k−1번 + 답 확인 1번, 상태 해시 그대로', () => {
    const c = compactMoves(p, GOLDEN.moves)
    expect(c.filter((m) => m === CHECK)).toHaveLength(GOLDEN.checks)
    expect(replay(p, c).status).toBe('solved')
    expect(replay(p, c.slice(0, -1)).status).toBe('play')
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

  // #711 PR-B 리뷰 ③: 저장 값 하나가 동기화 상한(syncSchema MAX_VALUE_CHARS 16 KB)을 넘으면 계정 동기화 묶음 전체가 bad-shape로 거절된다.
  it('최악 저장 값(두 모드 모두 MAX_MOVES, 가장 긴 수 표기) < 16 KB, MAX_MOVES 넘는 모드는 쓰지 않고 저장돼 있던 값을 둔다', () => {
    const { m, kv } = fakeKV()
    const store = browserProgress(() => kv)
    const long = Array.from({ length: MAX_MOVES }, (_, i) => (i % 2 ? CHECK : 35))
    store.save({ daily: { date: GOLDEN.date, moves: long }, practice: { seed: 0xffffffff, moves: long } })
    expect(m.get(RG_KEY)!.length).toBeLessThan(16 * 1024)
    expect(store.load().daily!.moves).toHaveLength(MAX_MOVES)
    store.save({ daily: { date: GOLDEN.date, moves: [...long, 0] } })
    expect(store.load().daily!.moves, '넘는 값은 쓰지 않음 — 읽을 수 없는 값을 남기지 않는다').toHaveLength(MAX_MOVES)
  })

  // #711 PR-B 리뷰 ①: 두 탭이 키 하나를 통째로 쓰면 한 탭의 연습 저장이 다른 탭의 오늘 진행을 지웠다. 저장은 바뀐 모드만 갈아 끼운다.
  it('부분 저장: 바뀐 모드만 갈아 끼운다(다른 모드는 저장된 값 그대로), 지난 날짜 오늘의 판은 새 날 진행을 덮지 않는다', () => {
    const { kv } = fakeKV()
    const a = browserProgress(() => kv)
    const b = browserProgress(() => kv)
    b.save({ daily: { date: GOLDEN.date, moves: [1, 2] } })
    a.save({ practice: { seed: 7, moves: [3] } })
    expect(a.load()).toEqual({ daily: { date: GOLDEN.date, moves: [1, 2] }, practice: { seed: 7, moves: [3] } })
    a.save({ daily: { date: '2026-12-22', moves: [5] } })
    expect(a.load().daily, '지난 날 판으로 덮지 않음').toEqual({ date: GOLDEN.date, moves: [1, 2] })
    const mem = memoryProgress()
    mem.save({ daily: { date: GOLDEN.date, moves: [1] } })
    mem.save({ practice: { seed: 1, moves: [] } })
    expect(mem.load().daily).toEqual({ date: GOLDEN.date, moves: [1] })
  })

  it('메모리 저장소(/tools): 저장 키 0, 쓴 값을 그대로 돌려준다', () => {
    const store = memoryProgress()
    expect(store.load()).toEqual(EMPTY)
    store.save({ daily: { date: GOLDEN.date, moves: [3] }, practice: null })
    expect(store.load().daily?.moves).toEqual([3])
  })
})
