import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GARDEN_SET, gardenPuzzleAt } from '@/lib/games/fencegarden/garden'
import { progressKey } from '@/lib/games/fencegarden/progress'
import { HOP_PROTO_PUZZLES, cellSides, initialState, reachable, solveHop } from '@/lib/games/fencegarden/engine'
import { dailyGarden, dailyKey, dailyPuzzle, streakKey } from '@/lib/games/fencegarden/daily'
import { generateHop, gradeHop } from '@/lib/games/fencegarden/generator'
import { FenceGarden, GOAL_LINE } from './FenceGarden'

const nums = (root: Element, attr: string) =>
  [...root.querySelectorAll(`[${attr}]`)].map((el) => Number(el.getAttribute(attr))).sort((a, b) => a - b)

describe('FenceGarden 비공개 프로토', () => {
  it('첫 방문은 시범 1/2: 목표 한 줄과 시범 판 하늘색 칸 = reachable(HOP_PROTO_PUZZLES[0])', () => {
    render(<FenceGarden />)
    const demo = screen.getByTestId('fg-demo1')
    expect(screen.getByTestId('fg-goal').textContent).toBe(GOAL_LINE)
    const t = HOP_PROTO_PUZZLES[0]
    expect(nums(demo, 'data-reach')).toEqual(reachable(t, initialState(t)))
    expect(screen.getByText('Tap a blue tile — or Mallang to stay')).toBeTruthy()
  })

  it('시범 1/2 → 2/2 → Try it(1턴 판, 턴 한도 3·최소 1)', () => {
    render(<FenceGarden />)
    fireEvent.click(screen.getByRole('button', { name: 'Next: fence →' }))
    expect(screen.getByTestId('fg-demo2')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try it (1 turn)' }))
    const trial = screen.getByTestId('fg-trial')
    expect(screen.getByTestId('fg-turns').textContent).toBe('Turn 1 of 3 · fewest 1')
    expect(trial.querySelector('[data-mallang]')!.getAttribute('data-mallang')).toBe('12')
  })

  it('오답 검사: Skip 뒤 1번 판 = gradeHop(generateHop(141)).puzzle (시작·꽃·잡초·고정 울타리·턴 한도), 하늘색 칸 = reachable', () => {
    render(<FenceGarden />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    const p = gradeHop(generateHop(141), { botTrials: 10, botSeed: 7 }).puzzle
    const board = screen.getByRole('img', { name: 'Fence Garden #1 board' })
    expect(Number(board.querySelector('[data-mallang]')!.getAttribute('data-mallang'))).toBe(p.start)
    expect(nums(board, 'data-flower')).toEqual(p.flowers)
    expect(nums(board, 'data-weed')).toEqual(p.weeds)
    expect([...board.querySelectorAll('[data-fence="fixed"]')].map((el) => Number(el.getAttribute('data-edge'))).sort((a, b) => a - b)).toEqual(p.fixed)
    expect(board.querySelectorAll('[data-fence="mine"]')).toHaveLength(0)
    expect(screen.getByTestId('fg-turns').textContent).toBe(`Turn 1 of ${p.turns} · fewest ${p.min}`)
    expect(p.turns).toBe(5)
    expect(nums(board, 'data-reach')).toEqual(reachable(p, initialState(p)))
  })

  it("'?'로 시범을 다시 보고 Skip하면 1번 판으로 돌아온다", () => {
    render(<FenceGarden />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    fireEvent.click(screen.getByRole('button', { name: 'How to play' }))
    expect(screen.getByTestId('fg-demo1')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.getByRole('img', { name: 'Fence Garden #1 board' })).toBeTruthy()
  })
})

// ---------------------------------------------------------------------------
// 공개(#289): 12판 세트 진행 저장·복원 — 저장 키 `best:fence-garden:set`
// ---------------------------------------------------------------------------

const KEY = 'best:fence-garden'

/** 1번 판 최소 해 3수(→10 오른·→15 오른·→20 오른)를 포인터로 둔다. jsdom은 레이아웃이 없어 SVG 좌표를 직접 흉내 낸다. */
function solveGardenOne() {
  const board = screen.getByRole('img', { name: 'Fence Garden #1 board' }) as unknown as SVGSVGElement
  board.getBoundingClientRect = () => ({ left: 0, top: 0, width: 368, height: 368, right: 368, bottom: 368, x: 0, y: 0, toJSON: () => ({}) })
  const at = (cell: number) => ({ clientX: 14 + (cell % 5) * 68 + 34, clientY: 14 + Math.floor(cell / 5) * 68 + 34, pointerId: 1 })
  const tap = (cell: number) => {
    fireEvent.pointerDown(board, at(cell))
    fireEvent.pointerUp(board, at(cell))
  }
  const dragRight = (cell: number) => {
    const p = at(cell)
    fireEvent.pointerDown(board, p)
    fireEvent.pointerMove(board, { ...p, clientX: p.clientX + 60 })
    fireEvent.pointerUp(board, { ...p, clientX: p.clientX + 60 })
  }
  for (const [hop, from] of [[10, 21], [15, 22], [20, 23]]) {
    act(() => tap(hop))
    act(() => dragRight(from))
  }
}

describe('FenceGarden 공개 — 12판 진행 저장·복원', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => localStorage.clear())

  it('첫 방문(저장 없음)은 시범부터, Skip하면 Garden 1 of 12와 진행 점 12개(지금 판 1개)', () => {
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.getByTestId('fg-demo1')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.getByRole('button', { name: /Garden 1 of 12/ })).toBeTruthy()
    const dots = screen.getByTestId('fg-strip').querySelectorAll('[data-garden-dot]')
    expect(dots).toHaveLength(12)
    expect([...dots].map((d) => d.getAttribute('data-state'))).toEqual(['current', ...Array(11).fill('locked')])
    expect(localStorage.getItem(progressKey(KEY))).toBeNull()
  })

  it('오답 검사: 1번 판을 3턴에 풀면 최고 3이 저장되고, Next garden → 2번 판(시드 88), 새로 그려도(새로고침) 2번 판에서 시작', () => {
    const { unmount } = render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    solveGardenOne()
    expect(screen.getByRole('dialog', { name: 'Result' })).toBeTruthy()
    expect(screen.getByTestId('fg-share').textContent).toBe('Fence Garden #1 — 3 turns (fewest: 3)')
    expect(JSON.parse(localStorage.getItem(progressKey(KEY))!)).toEqual({ v: 1, cur: 0, best: [3, ...Array(11).fill(null)] })
    expect(JSON.parse(localStorage.getItem('stats:fence-garden')!)).toMatchObject({ plays: 1, wins: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Next garden' }))
    expect(JSON.parse(localStorage.getItem(progressKey(KEY))!).cur).toBe(1)
    const p2 = gardenPuzzleAt(1)
    const board2 = () => screen.getByRole('img', { name: 'Fence Garden #2 board' })
    expect(Number(board2().querySelector('[data-mallang]')!.getAttribute('data-mallang'))).toBe(p2.start)
    expect(screen.getByTestId('fg-turns').textContent).toBe(`Turn 1 of ${p2.turns} · fewest ${GARDEN_SET[1].min}`)
    unmount()

    // 새로고침: 시범 없이 2번 판, 1번 점 = 깬 판
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.queryByTestId('fg-demo1')).toBeNull()
    expect(screen.getByRole('button', { name: /Garden 2 of 12/ })).toBeTruthy()
    expect(Number(board2().querySelector('[data-mallang]')!.getAttribute('data-mallang'))).toBe(p2.start)
    const states = [...screen.getByTestId('fg-strip').querySelectorAll('[data-garden-dot]')].map((d) => d.getAttribute('data-state'))
    expect(states.slice(0, 3)).toEqual(['done', 'current', 'locked'])
  })

  it('판 고르기: 깬 판으로 돌아가 다시 풀면 최고는 그대로(Your best), 잠긴 판은 누를 수 없다', () => {
    localStorage.setItem(progressKey(KEY), JSON.stringify({ v: 1, cur: 1, best: [3, ...Array(11).fill(null)] }))
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: /Garden 2 of 12/ }))
    expect((screen.getByRole('button', { name: 'Garden 3, locked' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Garden 1, best 3 turns' }))
    expect(screen.getByRole('button', { name: /Garden 1 of 12/ })).toBeTruthy()
    solveGardenOne()
    expect(screen.getByTestId('fg-best').textContent).toBe('Your best: 3 turns')
    expect(JSON.parse(localStorage.getItem(progressKey(KEY))!).best[0]).toBe(3)
  })

  it('손상된 저장 값이면 첫 방문처럼 시작하고 던지지 않는다, storageKey 없으면(내부 /tools) 아무것도 저장하지 않는다', () => {
    localStorage.setItem(progressKey(KEY), '{broken')
    const { unmount } = render(<FenceGarden storageKey={KEY} />)
    expect(screen.getByTestId('fg-demo1')).toBeTruthy()
    unmount()
    localStorage.clear()
    render(<FenceGarden />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    solveGardenOne()
    expect(screen.getByRole('dialog', { name: 'Result' })).toBeTruthy()
    expect(localStorage.length).toBe(0)
  })
})

// ---------------------------------------------------------------------------
// 오늘의 정원(#322): 날짜로 정해진 하루 한 판 + 연속 — 새 키 `best:fence-garden:daily`·`:streak`
// ---------------------------------------------------------------------------

/** 솔버 최소 해를 포인터로 둔다: 칸 탭(뛰기) → 그 칸에서 변 방향으로 끌기. */
function playLine(label: string, line: { to: number; fence: number }[]) {
  const board = screen.getByRole('img', { name: label }) as unknown as SVGSVGElement
  board.getBoundingClientRect = () => ({ left: 0, top: 0, width: 368, height: 368, right: 368, bottom: 368, x: 0, y: 0, toJSON: () => ({}) })
  const at = (cell: number) => ({ clientX: 14 + (cell % 5) * 68 + 34, clientY: 14 + Math.floor(cell / 5) * 68 + 34, pointerId: 1 })
  const DIR = [[0, -60], [60, 0], [0, 60], [-60, 0]]
  for (const m of line) {
    const p = at(m.to)
    act(() => {
      fireEvent.pointerDown(board, p)
      fireEvent.pointerUp(board, p)
    })
    const [dx, dy] = DIR[cellSides(5, m.to).indexOf(m.fence)]
    act(() => {
      fireEvent.pointerDown(board, p)
      fireEvent.pointerMove(board, { ...p, clientX: p.clientX + dx, clientY: p.clientY + dy })
      fireEvent.pointerUp(board, { ...p, clientX: p.clientX + dx, clientY: p.clientY + dy })
    })
  }
}

describe('FenceGarden 오늘의 정원', () => {
  const DAY = '2026-12-02'
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(`${DAY}T12:00:00Z`))
  })
  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('오답 검사: Daily → 그날 판(= dailyPuzzle(오늘)), 최소 해로 풀면 하루 기록·연속 1이 저장되고 세트 저장 값은 바이트 그대로', () => {
    const setRaw = JSON.stringify({ v: 1, cur: 1, best: [3, ...Array(11).fill(null)] })
    localStorage.setItem(progressKey(KEY), setRaw)
    render(<FenceGarden storageKey={KEY} />)
    const chip = screen.getByTestId('fg-today')
    expect(chip.getAttribute('data-done')).toBe('false')
    fireEvent.click(chip)
    const p = dailyPuzzle(DAY)
    const label = `Daily garden #${dailyGarden(DAY).no} board`
    const board = screen.getByRole('img', { name: label })
    expect(Number(board.querySelector('[data-mallang]')!.getAttribute('data-mallang'))).toBe(p.start)
    expect(nums(board, 'data-flower')).toEqual(p.flowers)
    expect(nums(board, 'data-weed')).toEqual(p.weeds)
    expect(within(screen.getByTestId('fg-daily')).getByTestId('fg-turns').textContent).toBe(`Turn 1 of ${p.turns} · fewest ${p.min}`)
    const sol = solveHop(p, 4)
    playLine(label, sol.line!)
    expect(screen.getByRole('dialog', { name: 'Result' })).toBeTruthy()
    expect(screen.getByTestId('fg-share').textContent).toBe(`Fence Garden Daily #1 — ${p.min} turns (fewest: ${p.min})`)
    expect(screen.getByTestId('fg-streak').textContent).toContain('1-day streak')
    expect(JSON.parse(localStorage.getItem(dailyKey(KEY))!)).toEqual({ date: DAY, turns: p.min })
    expect(JSON.parse(localStorage.getItem(streakKey(KEY))!)).toMatchObject({ lastDate: DAY, streak: 1 })
    expect(localStorage.getItem(progressKey(KEY))).toBe(setRaw)
    // 세트로 돌아가면 같은 2번 판, Daily는 완료 표시
    fireEvent.click(screen.getByRole('button', { name: '12 gardens' }))
    expect(screen.getByRole('button', { name: /Garden 2 of 12/ })).toBeTruthy()
    expect(screen.getByTestId('fg-today').getAttribute('data-done')).toBe('true')
  })

  it('어제 연속 4일이면 오늘 깨서 5일, 공유 한 줄에 연속, 새로고침 뒤에도 Daily 완료 표시', () => {
    localStorage.setItem(progressKey(KEY), JSON.stringify({ v: 1, cur: 0, best: [3, ...Array(11).fill(null)] }))
    localStorage.setItem(streakKey(KEY), JSON.stringify({ lastDate: '2026-12-01', streak: 4 }))
    const { unmount } = render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    expect(screen.getByTestId('fg-daily-info').textContent).toContain('4-day streak')
    const p = dailyPuzzle(DAY)
    playLine('Daily garden #1 board', solveHop(p, 4).line!)
    expect(screen.getByTestId('fg-share').textContent).toBe(`Fence Garden Daily #1 — ${p.min} turns (fewest: ${p.min}) · 5-day streak`)
    unmount()
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.getByTestId('fg-today').getAttribute('data-done')).toBe('true')
  })

  it('storageKey 없으면(내부 /tools) Daily 버튼이 없다', () => {
    render(<FenceGarden />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.queryByTestId('fg-today')).toBeNull()
  })
})
