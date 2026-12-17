import { describe, expect, it } from 'vitest'
import { applyMove, dailyPuzzle, initialState, replay, type GameState } from './engine'
import { FRESH, gameEvents, markFor, PLOTS_EVENTS, PLOTS_FIRST_CLEAR, PLOTS_SLUG, PLOTS_START, shareEvents, shareLine, type PlotsMark } from './events'
import { GOLDEN } from './golden'

// 오답 검사: 골든 28수(무시 4)를 한 수씩 넣었을 때 게임 이벤트가 판마다 한 번씩(start → first_clear → finish·result_sheet)이 아니면 빨강,
// 이어 연 판(진행 저장)에서 이미 지난 이벤트가 다시 나가면 빨강.
describe('모종 화단 계측(같은 배포)', () => {
  const p = dailyPuzzle(GOLDEN.date)

  it('이름: slug·이벤트 5종, AE blob 20자 안', () => {
    expect(PLOTS_SLUG).toBe('seed-plots')
    expect(PLOTS_EVENTS).toEqual(['plots_start', 'plots_first_clear', 'finish', 'result_sheet', 'share_copy'])
    for (const e of PLOTS_EVENTS) expect(e.length).toBeLessThanOrEqual(20)
  })

  it('골든 수 열: start(첫 심기) → first_clear(첫 수확) → finish·result_sheet(끝), 각 1회 — 같은 상태로 다시 불러도 0', () => {
    let s: GameState = initialState(p)
    let mark: PlotsMark = FRESH
    const seen: [number, string][] = []
    GOLDEN.moves.forEach((m, i) => {
      s = applyMove(p, s, m)
      const r = gameEvents(mark, s)
      mark = r.mark
      for (const e of r.events) seen.push([i, e])
      expect(gameEvents(mark, s).events).toEqual([])
    })
    expect(seen.map(([, e]) => e)).toEqual([PLOTS_START, PLOTS_FIRST_CLEAR, 'finish', 'result_sheet'])
    expect(seen[0][0]).toBe(2) // 0번 돌 위·1번 화단 밖 수는 상태 그대로 → 2번(첫 심기)에서 start
    expect(seen[1][0]).toBe(5) // 첫 줄 셋째 조각(모종 위 수 1개를 건너) = 첫 수확
  })

  it("막힌 끝('stuck')도 finish·result_sheet 1회", () => {
    // 큐 첫 조각부터 들어갈 자리가 없는 판은 initialState가 stuck — 이어 연 판처럼 markFor는 이미 끝난 것으로 본다
    const stuck: GameState = { ...initialState(p), status: 'stuck', placed: 3, harvests: 0 }
    expect(gameEvents(FRESH, stuck).events).toEqual([PLOTS_START, 'finish', 'result_sheet'])
    expect(gameEvents(markFor(stuck), stuck).events).toEqual([])
  })

  it('이어 연 판: 심은 판 = start 보냄, 수확한 판 = first_clear 보냄, 끝난 판 = finish 보냄 — 다시 0', () => {
    expect(markFor(initialState(p))).toEqual(FRESH)
    const mid = replay(p, GOLDEN.validMoves.slice(0, 5))
    expect(markFor(mid)).toEqual({ started: true, cleared: true, ended: false, shared: false })
    expect(gameEvents(markFor(mid), mid).events).toEqual([])
    const two = replay(p, GOLDEN.validMoves.slice(0, 2))
    expect(markFor(two)).toEqual({ started: true, cleared: false, ended: false, shared: false })
    const done = replay(p, GOLDEN.validMoves)
    expect(gameEvents(markFor(done), done).events).toEqual([])
  })

  it('공유 이벤트는 판마다 1회', () => {
    const a = shareEvents(FRESH)
    expect(a.events).toEqual(['share_copy'])
    expect(shareEvents(a.mark).events).toEqual([])
  })

  it('공유 줄: 오늘의 판 = 날짜, 연습 = practice(오늘의 기록과 다른 꼴), 단수·복수, 칸·큐 정보 0', () => {
    expect(shareLine({ mode: 'daily', date: GOLDEN.date, score: 175, harvests: 9 })).toBe('Seed Plots 2026-12-26 · 🌸 175 points · 9 lines')
    expect(shareLine({ mode: 'daily', date: GOLDEN.date, score: 21, harvests: 1 })).toBe('Seed Plots 2026-12-26 · 🌸 21 points · 1 line')
    const practice = shareLine({ mode: 'practice', date: GOLDEN.date, score: 0, harvests: 0 })
    expect(practice).toBe('Seed Plots practice · 🌸 0 points · 0 lines')
    expect(practice).not.toContain(GOLDEN.date)
  })
})
