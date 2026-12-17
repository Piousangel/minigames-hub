import { describe, expect, it } from 'vitest'
import { todayPuzzle } from './daily'
import { applyMove, CHECK, initialState, replay, type GameState } from './engine'
import { FRESH, gameEvents, GROVE_EVENTS, GROVE_FIRST_CHECK, GROVE_SLUG, GROVE_START, markFor, shareEvents, shareLine, type GroveMark } from './events'
import { GOLDEN } from './golden'

// 오답 검사: 골든 23수를 한 수씩 넣었을 때 게임 이벤트가 판마다 한 번씩(start → first_check → finish·result_sheet)이 아니면 빨강,
// 이어 연 판(진행 저장)에서 이미 지난 이벤트가 다시 나가면 빨강.
describe('바위 셈 숲 계측(같은 배포)', () => {
  const p = todayPuzzle(GOLDEN.date)

  it('이름: slug·이벤트 5종, AE blob 20자 안', () => {
    expect(GROVE_SLUG).toBe('rock-grove')
    expect(GROVE_EVENTS).toEqual(['grove_start', 'grove_first_check', 'finish', 'result_sheet', 'share_copy'])
    for (const e of GROVE_EVENTS) expect(e.length).toBeLessThanOrEqual(20)
  })

  it('골든 수 열: start(첫 심기) → first_check(첫 확인) → finish·result_sheet(완성), 각 1회 — 같은 상태로 다시 불러도 0', () => {
    let s: GameState = initialState()
    let mark: GroveMark = FRESH
    const seen: [number, string][] = []
    GOLDEN.moves.forEach((m, i) => {
      s = applyMove(p, s, m)
      const r = gameEvents(mark, s)
      mark = r.mark
      for (const e of r.events) seen.push([i, e])
      expect(gameEvents(mark, s).events).toEqual([])
    })
    expect(seen.map(([, e]) => e)).toEqual([GROVE_START, GROVE_FIRST_CHECK, 'finish', 'result_sheet'])
    expect(seen[0][0]).toBe(2) // 0번 바위 탭·1번 닫힌 확인은 상태 그대로 → 2번(첫 심기)에서 start
    expect(seen[1][0]).toBe(16) // 첫 유효 확인
  })

  it('이어 연 판: 심은 판 = start 보냄, 확인한 판 = first_check 보냄, 끝난 판 = finish 보냄 — 다시 0', () => {
    expect(markFor(initialState())).toEqual(FRESH)
    const mid = replay(p, GOLDEN.moves.slice(0, 17))
    expect(markFor(mid)).toEqual({ started: true, checked: true, ended: false, shared: false })
    expect(gameEvents(markFor(mid), mid).events).toEqual([])
    const done = replay(p, GOLDEN.moves)
    expect(gameEvents(markFor(done), done).events).toEqual([])
    const after = applyMove(p, mid, CHECK)
    expect(gameEvents(markFor(mid), after).events).toEqual([]) // 같은 배치 다시 확인: 이미 first_check
  })

  it('공유 이벤트는 판마다 1회', () => {
    const a = shareEvents(FRESH)
    expect(a.events).toEqual(['share_copy'])
    expect(shareEvents(a.mark).events).toEqual([])
  })

  it('공유 줄: 오늘의 판 = 날짜, 연습 = practice(오늘의 기록과 다른 꼴), 1 check 단수, 답·칸 정보 0', () => {
    expect(shareLine({ mode: 'daily', date: GOLDEN.date, checks: 2 })).toBe('Rock Grove 2026-12-23 · 🌲 2 checks')
    expect(shareLine({ mode: 'daily', date: GOLDEN.date, checks: 1 })).toBe('Rock Grove 2026-12-23 · 🌲 1 check')
    const practice = shareLine({ mode: 'practice', date: GOLDEN.date, checks: 3 })
    expect(practice).toBe('Rock Grove practice · 🌲 3 checks')
    expect(practice).not.toContain(GOLDEN.date)
  })
})
