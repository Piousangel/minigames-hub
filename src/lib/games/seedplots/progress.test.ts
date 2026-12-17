import { describe, expect, it, vi } from 'vitest'
import { applyMove, dailyPuzzle, initialState, MOVE_COUNT, next32, practicePuzzle, QUEUE_LEN, replay, stateHash } from './engine'
import { GOLDEN } from './golden'
import { browserProgress, EMPTY, MAX_MOVES, memoryProgress, mergeSaved, parseSaved, SP_KEY, validMoves } from './progress'

// 카드 #712 PR-B 체크리스트 ①·리뷰 함정 3(#733 저장 값 크기·읽기) — 진행 저장의 순수 쪽.
// 오답 검사: 저장·복원한 수 열의 재생 상태가 원래 수 열과 다르면(놓은 칸·점수·수확 줄 중 하나라도) 빨강 — 새로 고침이 점수를 바꾼다.
function fakeKV() {
  const m = new Map<string, string>()
  return { m, kv: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } }
}

describe('수 열 정리 — replay(정리) = replay(원래), 길이 ≤ 24', () => {
  const p = dailyPuzzle(GOLDEN.date)

  it('골든 28수(무시 4): 정리하면 validMoves 24수, 상태 해시 = 골든', () => {
    const v = validMoves(p, GOLDEN.moves)
    expect(v).toEqual([...GOLDEN.validMoves])
    expect(stateHash(p, replay(p, v))).toBe(GOLDEN.stateHash)
  })

  it('무작위 수 열 300개(돌 위·모종 위·화단 밖·범위 밖·끝난 뒤 수 섞음): 정리 상태 = 원래 상태, 길이 ≤ 24, 두 번 정리 = 한 번, 뒤에 수를 더 붙여도 같다', () => {
    let s = 7
    const rnd = (n: number) => {
      const [ns, u] = next32(s)
      s = ns
      return u % n
    }
    let placed = 0
    for (let i = 0; i < 300; i++) {
      const puzzle = i % 2 ? p : practicePuzzle(rnd(1 << 30))
      const moves = Array.from({ length: 10 + rnd(90) }, () => (rnd(10) === 0 ? MOVE_COUNT + rnd(5) : rnd(MOVE_COUNT)))
      const v = validMoves(puzzle, moves)
      expect(stateHash(puzzle, replay(puzzle, v))).toBe(stateHash(puzzle, replay(puzzle, moves)))
      expect(v.length).toBeLessThanOrEqual(QUEUE_LEN)
      expect(validMoves(puzzle, v)).toEqual(v)
      const tail = [rnd(MOVE_COUNT), rnd(MOVE_COUNT)]
      expect(stateHash(puzzle, replay(puzzle, [...v, ...tail]))).toBe(stateHash(puzzle, replay(puzzle, [...moves, ...tail])))
      placed += v.length
    }
    expect(placed, '실제로 심은 수가 많이 든 상태에서 돈다').toBeGreaterThan(600)
  })
})

describe('저장 키 best:seed-plots 1개 — 읽기·쓰기', () => {
  it('쓴 값을 그대로 읽는다(오늘의 판 · 연습 따로), 키는 하나, 값에 v:1', () => {
    const { m, kv } = fakeKV()
    const store = browserProgress(() => kv)
    store.save({ daily: { date: GOLDEN.date, moves: [13, 7, 9] }, practice: { seed: 42, moves: [5] } })
    expect([...m.keys()]).toEqual([SP_KEY])
    expect(JSON.parse(m.get(SP_KEY)!).v).toBe(1)
    expect(browserProgress(() => kv).load()).toEqual({ daily: { date: GOLDEN.date, moves: [13, 7, 9] }, practice: { seed: 42, moves: [5] } })
  })

  it('깨진 값: 모양이 틀린 쪽만 null(다른 쪽은 살림), JSON 오류·null·숫자·배열 = 빈 값', () => {
    for (const raw of [null, '', 'nope', '5', 'null', '[]']) expect(parseSaved(raw), String(raw)).toEqual(EMPTY)
    expect(parseSaved(JSON.stringify({ daily: { date: '2026-12-3', moves: [] }, practice: { seed: 1, moves: [0] } }))).toEqual({
      daily: null,
      practice: { seed: 1, moves: [0] },
    })
    for (const date of ['2026-13-01', '2027-02-30', 20261226]) expect(parseSaved(JSON.stringify({ daily: { date, moves: [] } })).daily, String(date)).toBeNull()
    for (const moves of [[MOVE_COUNT], [-1], [1.5], ['1'], null, 'x', Array(MAX_MOVES + 1).fill(0)])
      expect(parseSaved(JSON.stringify({ daily: { date: GOLDEN.date, moves } })).daily, JSON.stringify(moves).slice(0, 20)).toBeNull()
    for (const seed of [-1, 2 ** 32, 1.5, '3', null]) expect(parseSaved(JSON.stringify({ practice: { seed, moves: [] } })).practice).toBeNull()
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

  // #733 리뷰 ③ 교훈(긴 판 값이 동기화 상한을 넘고 다시 읽히지 않음): 이 게임은 한 판 수가 큐 길이(24)를 넘지 않는다.
  it('최악 저장 값(두 모드 모두 24수, 가장 긴 수 표기·가장 긴 시드) < 1 KB이고 다시 읽힌다, 24수를 넘는 모드는 쓰지 않고 저장돼 있던 값을 둔다', () => {
    const { m, kv } = fakeKV()
    const store = browserProgress(() => kv)
    const long = Array.from({ length: MAX_MOVES }, () => MOVE_COUNT - 1)
    store.save({ daily: { date: GOLDEN.date, moves: long }, practice: { seed: 0xffffffff, moves: long } })
    expect(MAX_MOVES).toBe(QUEUE_LEN)
    expect(m.get(SP_KEY)!.length).toBeLessThan(1024)
    expect(store.load().daily!.moves).toHaveLength(MAX_MOVES)
    expect(store.load().practice!.moves).toHaveLength(MAX_MOVES)
    store.save({ daily: { date: GOLDEN.date, moves: [...long, 0] } })
    expect(store.load().daily!.moves, '넘는 값은 쓰지 않음 — 읽을 수 없는 값을 남기지 않는다').toHaveLength(MAX_MOVES)
  })

  it('끝난 판(24수) 저장 → 읽기 → 재생 = 골든 상태, 무시되는 수가 섞인 저장 값도 같은 상태로 읽힌다', () => {
    const p = dailyPuzzle(GOLDEN.date)
    const { kv } = fakeKV()
    browserProgress(() => kv).save({ daily: { date: GOLDEN.date, moves: GOLDEN.validMoves } })
    const back = browserProgress(() => kv).load().daily!
    expect(stateHash(p, replay(p, back.moves))).toBe(GOLDEN.stateHash)
    // 손으로 고친 값(무시되는 수 4개 섞임, 24수 + 4 = 28 > MAX_MOVES) → 깨진 값(null). 24수 안에 무시되는 수가 섞인 값은 replay가 거른다.
    expect(parseSaved(JSON.stringify({ daily: { date: GOLDEN.date, moves: GOLDEN.moves } })).daily).toBeNull()
    const mixed = [GOLDEN.stones[0], ...GOLDEN.validMoves.slice(0, 10)]
    const read = parseSaved(JSON.stringify({ daily: { date: GOLDEN.date, moves: mixed } })).daily!
    expect(stateHash(p, replay(p, validMoves(p, read.moves)))).toBe(stateHash(p, replay(p, GOLDEN.validMoves.slice(0, 10))))
  })

  // #733 리뷰 ① 교훈: 두 탭이 키 하나를 통째로 쓰면 한 탭의 연습 저장이 다른 탭의 오늘 진행을 지웠다. 저장은 바뀐 모드만 갈아 끼운다.
  it('부분 저장: 바뀐 모드만 갈아 끼운다(다른 모드는 저장된 값 그대로), 지난 날짜 오늘의 판은 새 날 진행을 덮지 않는다', () => {
    const { kv } = fakeKV()
    const a = browserProgress(() => kv)
    const b = browserProgress(() => kv)
    b.save({ daily: { date: GOLDEN.date, moves: [13, 7] } })
    a.save({ practice: { seed: 7, moves: [3] } })
    expect(a.load()).toEqual({ daily: { date: GOLDEN.date, moves: [13, 7] }, practice: { seed: 7, moves: [3] } })
    // 시계 = 저장된 날(자정 전에 연 12-25 탭이 12-26에 심는 상황) — 보호는 저장 날짜 ≤ 오늘일 때만이라 시계를 맞춘다
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date(`${GOLDEN.date}T00:00:30Z`))
      a.save({ daily: { date: '2026-12-25', moves: [5] } })
    } finally {
      vi.useRealTimers()
    }
    expect(a.load().daily, '지난 날 판으로 덮지 않음').toEqual({ date: GOLDEN.date, moves: [13, 7] })
    expect(mergeSaved(EMPTY, { daily: null }).daily).toBeNull()
    const mem = memoryProgress()
    mem.save({ daily: { date: GOLDEN.date, moves: [1] } })
    mem.save({ practice: { seed: 1, moves: [] } })
    expect(mem.load().daily).toEqual({ date: GOLDEN.date, moves: [1] })
  })

  // #712 코드 리뷰: 시계를 하루 앞당겨 심은 뒤 되돌리면 미래 날짜 값이 남아, 그 날이 올 때까지 오늘의 판 저장이 모두 조용히 버려졌다.
  // 지난 날짜 보호는 저장된 날짜가 오늘(UTC) 이하일 때만 — 오늘보다 뒤인 저장 값은 오늘 진행이 덮는다.
  it('시계가 앞서 저장된 미래 날짜 오늘의 판은 오늘 진행을 막지 않는다(보호는 저장 날짜 ≤ 오늘일 때만)', () => {
    const future = { daily: { date: '2026-12-27', moves: [9] }, practice: null }
    expect(mergeSaved(future, { daily: { date: GOLDEN.date, moves: [13] } }, GOLDEN.date).daily).toEqual({ date: GOLDEN.date, moves: [13] })
    expect(mergeSaved(future, { daily: { date: GOLDEN.date, moves: [13] } }, '2026-12-27').daily, '자정 넘은 새 날 진행은 그대로 보호').toEqual(future.daily)
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date(`${GOLDEN.date}T12:00:00Z`))
      const { kv } = fakeKV()
      const s = browserProgress(() => kv)
      kv.setItem(SP_KEY, JSON.stringify({ v: 1, ...future }))
      s.save({ daily: { date: GOLDEN.date, moves: [13, 7] } })
      expect(s.load().daily, '되돌린 시계의 오늘 진행이 저장된다').toEqual({ date: GOLDEN.date, moves: [13, 7] })
    } finally {
      vi.useRealTimers()
    }
  })

  it('메모리 저장소(/tools): 저장 키 0, 쓴 값을 그대로 돌려준다', () => {
    const store = memoryProgress()
    expect(store.load()).toEqual(EMPTY)
    store.save({ daily: { date: GOLDEN.date, moves: [3] }, practice: null })
    expect(store.load().daily?.moves).toEqual([3])
    expect(applyMove(dailyPuzzle(GOLDEN.date), initialState(dailyPuzzle(GOLDEN.date)), 3).placed).toBe(1)
  })
})
