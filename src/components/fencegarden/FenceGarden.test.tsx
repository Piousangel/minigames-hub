import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GARDEN_SET, gardenPuzzleAt } from '@/lib/games/fencegarden/garden'
import { NEW_SET_NOTE, progressKey, setsKey } from '@/lib/games/fencegarden/progress'
import { HOP_PROTO_PUZZLES, cellSides, initialState, reachable, solveHop } from '@/lib/games/fencegarden/engine'
import { dailyGarden, dailyKey, dailyPuzzle, streakKey } from '@/lib/games/fencegarden/daily'
import { R3_OPTS, generateHop, gradeHop } from '@/lib/games/fencegarden/generator'
import { FenceGarden, GOAL_LINE } from './FenceGarden'

// 카드 768: 결과 시트는 이제 판 끝 연출 뒤(약 1초)에 뜬다. 이 파일의 판 흐름·기록·시트 내용 검사는 움직임 줄이기(연출 없이 결과 바로)로 본다 —
// 시계를 흘리면 분 단위 남은 시간 문구가 바뀌기 때문이다. 연출 지연 자체(1ms 전엔 없음·취소·기록은 바로)는 FenceGarden.feel.test.tsx가 기본 움직임으로 고정한다.
const realMatchMedia = window.matchMedia
beforeEach(() => {
  window.matchMedia = ((query: string) => ({ matches: query.includes('reduce'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia
})
afterEach(() => {
  window.matchMedia = realMatchMedia
})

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

  it('오답 검사: Skip 뒤 1번 판 = gradeHop(generateHop(6211, R3_OPTS)).puzzle (시작·꽃·잡초·고정 울타리·턴 한도), 하늘색 칸 = reachable', () => {
    render(<FenceGarden />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(GARDEN_SET[0].seed).toBe(6211)
    const p = gradeHop(generateHop(GARDEN_SET[0].seed, R3_OPTS), { botTrials: 10, botSeed: 7 }).puzzle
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
// 공개(#289·#372): 12판 세트 진행 저장·복원 — 저장 키 `best:fence-garden:sets`(v2), 옛 `:set`(v1)은 읽기만
// ---------------------------------------------------------------------------

const KEY = 'best:fence-garden'
const S = GARDEN_SET.map((g) => g.seed)
/** v2 저장 값(시드에 묶인 기록). */
const v2 = (cur: number, best: Record<number, number>, extra: object = {}) => JSON.stringify({ v: 2, cur, best, open: [], legacy: null, notice: false, ...extra })
const v1Raw = JSON.stringify({ v: 1, cur: 1, best: [3, ...Array(11).fill(null)] })

/** 1번 판 최소 해(솔버 — 판 수순을 박지 않는다, #372)를 포인터로 둔다. jsdom은 레이아웃이 없어 SVG 좌표를 직접 흉내 낸다(playLine). */
function solveGardenOne() {
  const line = solveHop(gardenPuzzleAt(0), 4).line!
  expect(line).toHaveLength(GARDEN_SET[0].min)
  playLine('Fence Garden #1 board', line)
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
    expect(screen.getByTestId('fg-goal').textContent).toBe(GOAL_LINE) // 처음 온 사람: '새 정원 12판' 안내 0
    expect(localStorage.getItem(progressKey(KEY))).toBeNull()
    expect(localStorage.getItem(setsKey(KEY))).toBeNull()
  })

  it('오답 검사: 1번 판을 3턴에 풀면 최고 3이 :sets에 시드로 저장되고(v1 키 쓰기 0), Next garden → 2번 판(시드 6391), 새로 그려도(새로고침) 2번 판에서 시작', () => {
    const { unmount } = render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    solveGardenOne()
    expect(screen.getByRole('dialog', { name: 'Result' })).toBeTruthy()
    expect(screen.getByTestId('fg-share').textContent).toBe('Fence Garden #1 — 3 turns (fewest: 3)')
    expect(JSON.parse(localStorage.getItem(setsKey(KEY))!)).toEqual({ v: 2, cur: S[0], best: { [S[0]]: 3 }, open: [], legacy: null, notice: false })
    expect(localStorage.getItem(progressKey(KEY))).toBeNull()
    expect(JSON.parse(localStorage.getItem('stats:fence-garden')!)).toMatchObject({ plays: 1, wins: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Next garden' }))
    expect(JSON.parse(localStorage.getItem(setsKey(KEY))!).cur).toBe(S[1])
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
    localStorage.setItem(setsKey(KEY), v2(S[1], { [S[0]]: 3 }))
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: /Garden 2 of 12/ }))
    expect((screen.getByRole('button', { name: 'Garden 3, locked' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Garden 1, best 3 turns' }))
    expect(screen.getByRole('button', { name: /Garden 1 of 12/ })).toBeTruthy()
    solveGardenOne()
    expect(screen.getByTestId('fg-best').textContent).toBe('Your best: 3 turns')
    expect(JSON.parse(localStorage.getItem(setsKey(KEY))!).best[S[0]]).toBe(3)
  })

  it('손상된 저장 값이면 첫 방문처럼 시작하고 던지지 않는다, storageKey 없으면(내부 /tools) 아무것도 저장하지 않는다', () => {
    localStorage.setItem(progressKey(KEY), '{broken')
    localStorage.setItem(setsKey(KEY), '{broken')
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

  // #372 이관(D-1202-24 ②): v1 보유자는 열린 판 수를 그대로 이어 가고, 옛 판 턴은 새 판 기록으로 옮기지 않는다.
  it("v1 보유자(옛 세트 1판 깸): 시범 없이 세트 2번 판 · 1번 판은 열렸지만 기록 0 · 머리 부제 자리에 '새 정원 12판' 안내 1회 · 새로고침 뒤 0회 · v1 키 바이트 그대로", () => {
    localStorage.setItem(progressKey(KEY), v1Raw)
    const first = render(<FenceGarden storageKey={KEY} />)
    expect(screen.queryByTestId('fg-demo1')).toBeNull()
    expect(screen.getByRole('button', { name: /Garden 2 of 12/ })).toBeTruthy()
    expect(screen.getByTestId('fg-goal').textContent).toBe(NEW_SET_NOTE)
    expect(screen.getAllByText(NEW_SET_NOTE)).toHaveLength(1)
    const states = [...screen.getByTestId('fg-strip').querySelectorAll('[data-garden-dot]')].map((d) => d.getAttribute('data-state'))
    expect(states.slice(0, 3)).toEqual(['open', 'current', 'locked'])
    // 안내를 보인 순간 v2 값 안에 닫음 표시(새 키 0), v1 키는 그대로
    expect(JSON.parse(localStorage.getItem(setsKey(KEY))!)).toMatchObject({ v: 2, cur: S[1], best: {}, notice: false, legacy: { cur: 1, best: [3, ...Array(11).fill(null)] } })
    expect(localStorage.getItem(progressKey(KEY))).toBe(v1Raw)
    expect(Object.keys(localStorage).filter((k) => k.startsWith(KEY)).sort()).toEqual([progressKey(KEY), setsKey(KEY)])
    first.unmount()
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.getByRole('button', { name: /Garden 2 of 12/ })).toBeTruthy()
    expect(screen.getByTestId('fg-goal').textContent).toBe(GOAL_LINE)
    expect(screen.queryByText(NEW_SET_NOTE)).toBeNull()
    expect(localStorage.getItem(progressKey(KEY))).toBe(v1Raw)
  })

  it('v1 보유자: 1번 판을 새로 깨면 New best(옛 기록 3과 비교하지 않음), 기록은 :sets에만', () => {
    localStorage.setItem(progressKey(KEY), v1Raw)
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: /Garden 2 of 12/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Garden 1' })) // 열림·기록 없음(옛 3턴을 옮기지 않음)
    solveGardenOne()
    expect(screen.queryByTestId('fg-best')).toBeNull() // 이전 최고 없음 = 첫 기록
    expect(JSON.parse(localStorage.getItem(setsKey(KEY))!).best).toEqual({ [S[0]]: GARDEN_SET[0].min })
    expect(localStorage.getItem(progressKey(KEY))).toBe(v1Raw)
  })

  it("v1 보유자가 ?daily=1로 오면 시범 없이 오늘의 정원(#649 returning = frontier) — 데일리 화면엔 안내 0, 안내는 세트 화면에서 처음 볼 때까지 남는다", () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date('2026-12-12T12:00:00Z'))
    window.history.replaceState(null, '', '/fence-garden?daily=1')
    try {
      localStorage.setItem(progressKey(KEY), v1Raw)
      render(<FenceGarden storageKey={KEY} />)
      expect(screen.queryByTestId('fg-demo1')).toBeNull()
      const daily = screen.getByTestId('fg-daily')
      expect(within(daily).getByTestId('fg-goal').textContent).toBe(GOAL_LINE)
      expect(screen.queryByText(NEW_SET_NOTE)).toBeNull()
      expect(localStorage.getItem(setsKey(KEY))).toBeNull() // 안 봤으니 닫음 표시도 없다
      expect(localStorage.getItem(progressKey(KEY))).toBe(v1Raw)
    } finally {
      window.history.replaceState(null, '', '/')
      vi.useRealTimers()
    }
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
  const DAY = '2026-12-10'
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date(`${DAY}T12:00:00Z`))
  })
  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })
  const returning = () => localStorage.setItem(progressKey(KEY), JSON.stringify({ v: 1, cur: 1, best: [3, ...Array(11).fill(null)] }))

  it('오답 검사: Today → 그날 판(= dailyPuzzle(오늘)), 최소 해로 풀면 하루 기록·연속 1이 저장되고 세트 저장 값은 바이트 그대로', () => {
    const setRaw = JSON.stringify({ v: 1, cur: 1, best: [3, ...Array(11).fill(null)] })
    localStorage.setItem(progressKey(KEY), setRaw)
    render(<FenceGarden storageKey={KEY} />)
    const chip = screen.getByTestId('fg-today')
    expect(chip.getAttribute('data-done')).toBe('false')
    fireEvent.click(chip)
    const p = dailyPuzzle(DAY)
    const label = `Daily garden #${dailyGarden(DAY).no} board`
    expect(dailyGarden(DAY).no).toBe(1)
    const board = screen.getByRole('img', { name: label })
    expect(Number(board.querySelector('[data-mallang]')!.getAttribute('data-mallang'))).toBe(p.start)
    expect(nums(board, 'data-flower')).toEqual(p.flowers)
    expect(nums(board, 'data-weed')).toEqual(p.weeds)
    expect(within(screen.getByTestId('fg-daily')).getByTestId('fg-turns').textContent).toBe(`Turn 1 of ${p.turns} · fewest ${p.min}`)
    playLine(label, solveHop(p, 4).line!)
    expect(screen.getByRole('dialog', { name: 'Result' })).toBeTruthy()
    expect(screen.getByTestId('fg-share').textContent).toBe(`Fence Garden Daily #1 — ${p.min} turns (fewest: ${p.min})`)
    expect(screen.getByTestId('fg-streak').textContent).toContain('1-day streak')
    expect(JSON.parse(localStorage.getItem(dailyKey(KEY))!)).toEqual({ date: DAY, turns: p.min })
    expect(JSON.parse(localStorage.getItem(streakKey(KEY))!)).toMatchObject({ lastDate: DAY, streak: 1 })
    expect(localStorage.getItem(progressKey(KEY))).toBe(setRaw)
    fireEvent.click(screen.getByRole('button', { name: '12 gardens' }))
    expect(screen.getByRole('button', { name: /Garden 2 of 12/ })).toBeTruthy()
    expect(screen.getByTestId('fg-today').getAttribute('data-done')).toBe('true')
  })

  it('#333 리뷰 ②: 풀 때 저장소를 다시 읽는다 — 마운트 뒤 다른 탭이 오늘 연속 5일을 저장했으면 이 탭이 1로 덮지 않는다', () => {
    returning()
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    // 다른 탭이 그사이 오늘 판을 풀어 연속 5일·기록을 남김
    localStorage.setItem(streakKey(KEY), JSON.stringify({ lastDate: DAY, streak: 5, maxStreak: 5 }))
    const p = dailyPuzzle(DAY)
    localStorage.setItem(dailyKey(KEY), JSON.stringify({ date: DAY, turns: p.min }))
    playLine('Daily garden #1 board', solveHop(p, 4).line!)
    expect(JSON.parse(localStorage.getItem(streakKey(KEY))!)).toMatchObject({ lastDate: DAY, streak: 5 })
    expect(JSON.parse(localStorage.getItem(dailyKey(KEY))!)).toEqual({ date: DAY, turns: p.min })
    expect(screen.getByTestId('fg-streak').textContent).toContain('5-day streak')
  })

  it('D-1202-12 ⑥: 연속은 진입 칩(2일 이상 ☀nd)과 결과 띠 두 곳만 — 데일리 판 머리·공유 줄에는 없다(어제 4일 → 오늘 5일)', () => {
    returning()
    localStorage.setItem(streakKey(KEY), JSON.stringify({ lastDate: '2026-12-09', streak: 4 }))
    const { unmount } = render(<FenceGarden storageKey={KEY} />)
    expect(screen.getByTestId('fg-chip-streak').textContent).toBe('☀4d')
    expect(screen.getByTestId('fg-today').textContent).toBe('☀4dToday')
    expect(screen.getByTestId('fg-today').getAttribute('aria-label')).toContain('4-day streak')
    fireEvent.click(screen.getByTestId('fg-today'))
    const daily = () => screen.getByTestId('fg-daily')
    expect(daily().textContent).not.toMatch(/☀\d|day streak/)
    const p = dailyPuzzle(DAY)
    playLine('Daily garden #1 board', solveHop(p, 4).line!)
    expect(within(daily()).getAllByText(/day streak/)).toHaveLength(1)
    expect(screen.getByTestId('fg-streak').textContent).toContain('5-day streak')
    expect(screen.getByTestId('fg-share').textContent).toBe(`Fence Garden Daily #1 — ${p.min} turns (fewest: ${p.min})`)
    unmount()
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.getByTestId('fg-today').getAttribute('data-done')).toBe('true')
    expect(screen.getByTestId('fg-today').textContent).toBe('☀5dToday ✓ · 12h 0m')
  })

  it('D-1202-12 ⑥: 연속 1일·끊긴 연속(그제)은 진입 칩에 숫자를 달지 않는다', () => {
    returning()
    localStorage.setItem(streakKey(KEY), JSON.stringify({ lastDate: '2026-12-09', streak: 1 }))
    const { unmount } = render(<FenceGarden storageKey={KEY} />)
    expect(screen.queryByTestId('fg-chip-streak')).toBeNull()
    unmount()
    localStorage.setItem(streakKey(KEY), JSON.stringify({ lastDate: '2026-12-08', streak: 9 }))
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.queryByTestId('fg-chip-streak')).toBeNull()
    expect(screen.getByTestId('fg-today').textContent).toBe('Today')
  })

  // 카드 768 D4·D5: D-1202-12 ⑤의 두 칸(판 | 결과)을 처음부터 쓴다 — 끝나는 순간 바깥 폭·칸 구성이 바뀌어 판이 뛰던 것(진단 1366-08)을 없앤다.
  it('D-1202-12 ⑤ · 카드 768: md 이상 두 칸(판 | 오른쪽 칸)은 처음부터 — 판이 끝나도 바깥 폭·칸 구성·판 자리 클래스가 그대로, 결과 카드는 오른쪽 칸', () => {
    returning()
    render(<FenceGarden storageKey={KEY} />)
    const root = screen.getByTestId('fence-garden')
    const rootClass = root.className
    expect(rootClass).toContain('md:max-w-[736px]')
    fireEvent.click(screen.getByTestId('fg-today'))
    const daily = screen.getByTestId('fg-daily')
    const boardEl = () => screen.getByRole('img', { name: 'Daily garden #1 board' })
    const before = { section: daily.className, board: boardEl().getAttribute('class') }
    expect(before.section).toContain('md:grid-cols-[minmax(0,1fr)_296px]')
    expect(before.board).toContain('md:col-start-1')
    playLine('Daily garden #1 board', solveHop(dailyPuzzle(DAY), 4).line!)
    expect(daily.getAttribute('data-over')).toBe('true')
    expect(root.className).toBe(rootClass)
    expect(daily.className).toBe(before.section)
    expect(boardEl().getAttribute('class')).toBe(before.board)
    expect(screen.getByRole('dialog', { name: 'Result' }).className).toContain('md:col-start-2')
    fireEvent.click(screen.getByRole('button', { name: '12 gardens' }))
    expect(root.className).toBe(rootClass)
  })

  it('D-1202-04 ②③ · D-1202-12 ④: 완료 칩 Today ✓ · 남은 시간(9h 37m 꼴)이 60초마다 줄고, 탭 복귀(visibilitychange) 때 다시 재고, UTC 자정을 넘으면 새 판(점)으로 바뀐다', () => {
    returning()
    vi.setSystemTime(new Date(`${DAY}T23:57:30Z`))
    localStorage.setItem(dailyKey(KEY), JSON.stringify({ date: DAY, turns: dailyGarden(DAY).min }))
    render(<FenceGarden storageKey={KEY} />)
    const chip = () => screen.getByTestId('fg-today')
    expect(chip().getAttribute('data-done')).toBe('true')
    expect(chip().textContent).toBe('Today ✓ · 2m')
    act(() => {
      vi.advanceTimersByTime(60_000)
    })
    expect(chip().textContent).toBe('Today ✓ · 1m')
    // 탭이 백그라운드였다 돌아옴: 타이머 없이 시계만 30초 흐름 → visibilitychange로 다시 잼
    act(() => {
      vi.setSystemTime(new Date(`${DAY}T23:59:10Z`))
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(chip().textContent).toBe('Today ✓ · <1m')
    act(() => {
      vi.advanceTimersByTime(60_000)
    })
    expect(chip().getAttribute('data-done')).toBe('false')
    expect(chip().textContent).toBe('Today')
    expect(chip().textContent).not.toContain('✓')
  })

  it('D-1202-04 ③: 결과 시트의 다음 판까지도 실제로 줄고, 자정을 넘기면 새 판 안내', () => {
    returning()
    vi.setSystemTime(new Date(`${DAY}T23:58:00Z`))
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    playLine('Daily garden #1 board', solveHop(dailyPuzzle(DAY), 4).line!)
    expect(screen.getByTestId('fg-next').textContent).toBe('next garden in 2m')
    act(() => {
      vi.advanceTimersByTime(60_000)
    })
    expect(screen.getByTestId('fg-next').textContent).toBe('next garden in 1m')
    act(() => {
      vi.advanceTimersByTime(120_000)
    })
    expect(screen.getByTestId('fg-next').textContent).toBe('New garden ready')
  })

  it('D-1202-04 ⑥: 데일리 판에만 리본(Daily · Dec 10), 세트 판에는 없다', () => {
    returning()
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.queryByTestId('fg-daily-ribbon')).toBeNull()
    fireEvent.click(screen.getByTestId('fg-today'))
    expect(screen.getByTestId('fg-daily-ribbon').textContent).toBe('Daily · Dec 10')
    fireEvent.click(screen.getByRole('button', { name: '← 12 gardens' }))
    expect(screen.queryByTestId('fg-daily-ribbon')).toBeNull()
  })

  it('storageKey 없으면(내부 /tools) Today 버튼이 없다', () => {
    render(<FenceGarden />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.queryByTestId('fg-today')).toBeNull()
  })
})

// #333 리뷰 ①·②: EPOCH(UTC 12-10) 이전에는 데일리가 열리지 않는다 — Sprout Sums isDailyOpen과 같은 규칙.
describe('FenceGarden 오늘의 정원 — EPOCH 이전 가드', () => {
  const EPOCH = '2026-12-10'
  // 돌아온 사람 = v2 보유자(#372). v1 보유자는 첫 세트 화면에서 이관 값(:sets, 안내 끔)을 한 번 쓰므로 '저장 0' 단언은 v2로 본다 — v1 쪽 쓰기는 위 이관 테스트가 키 단위로 본다.
  const returning = () => localStorage.setItem(setsKey(KEY), v2(S[1], { [S[0]]: 3 }))
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('오답 검사: 2026-12-09T15:07Z(= 12-10 00:07 KST) — Today를 눌러도 판이 열리지 않고(다른 판이 Daily garden #1로 안 보임) 기록·연속·승수 0, UTC 자정 뒤 진짜 #1', () => {
    vi.setSystemTime(new Date('2026-12-09T15:07:00Z'))
    returning()
    const before = { ...localStorage }
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    expect(screen.queryByTestId('fg-daily')).toBeNull()
    expect(screen.queryByText(/Daily garden #/)).toBeNull()
    const chip = screen.getByTestId('fg-today')
    expect(chip.getAttribute('data-open')).toBe('false')
    expect(chip.textContent).toBe('Opens in 8h 53m')
    expect(chip.getAttribute('aria-label')).toBe('Daily garden opens Dec 10 at 00:00 UTC — in 8h 53m.')
    expect(localStorage.getItem(dailyKey(KEY))).toBeNull()
    expect(localStorage.getItem(streakKey(KEY))).toBeNull()
    expect({ ...localStorage }).toEqual(before) // 승수(stats:fence-garden) 포함 저장 0
    // UTC 12-10 00:00이 지나면 열리고, 판은 EPOCH 판 = #1
    act(() => {
      vi.advanceTimersByTime(9 * 3_600_000)
    })
    expect(screen.getByTestId('fg-today').getAttribute('data-open')).toBe('true')
    fireEvent.click(screen.getByTestId('fg-today'))
    const p = dailyPuzzle(EPOCH)
    const board = screen.getByRole('img', { name: 'Daily garden #1 board' })
    expect(Number(board.querySelector('[data-mallang]')!.getAttribute('data-mallang'))).toBe(p.start)
    expect(nums(board, 'data-flower')).toEqual(p.flowers)
  })

  it('더 이른 날(12-03)은 여는 날만(Opens Dec 10)', () => {
    vi.setSystemTime(new Date('2026-12-03T12:00:00Z'))
    returning()
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.queryByTestId('fg-daily')).toBeNull()
    expect(screen.getByTestId('fg-today').textContent).toBe('Opens Dec 10')
    expect(screen.getByRole('button', { name: /Garden 2 of 12/ })).toBeTruthy()
  })
})

// 카드 621 ① 머리 컨트롤 터치 44px — 폰(md 미만)은 min-h-11(44px), md 이상은 min-h-9 그대로(1440 배치 diff 0).
// jsdom은 레이아웃이 없어 클래스로 고정하고, 실제 높이는 PR의 Playwright 측정(360·390 = 44, 1440 = 36)이 증거다.
describe('FenceGarden 머리 컨트롤 44px(카드 621)', () => {
  const K = 'fg-head-test'
  const tall = (el: Element) => {
    const c = el.className.split(/\s+/)
    return c.includes('min-h-11') && c.includes('md:min-h-9') && !c.includes('min-h-9')
  }
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date('2026-12-10T12:00:00Z'))
    localStorage.setItem(setsKey(K), v2(S[1], { [S[0]]: 3 }))
  })
  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
  })

  it('오답 검사: 세트 머리의 Today 칩·그 줄, 데일리 머리의 ← 12 gardens·그 줄이 폰에서 44px(md 이상은 36px)', () => {
    render(<FenceGarden storageKey={K} />)
    const chip = screen.getByTestId('fg-today')
    expect(tall(chip)).toBe(true)
    expect(tall(chip.parentElement!)).toBe(true)
    fireEvent.click(chip)
    const back = screen.getByRole('button', { name: '← 12 gardens' })
    expect(tall(back)).toBe(true)
    expect(tall(back.parentElement!)).toBe(true)
  })

  it('EPOCH 이전 Opens 칩도 폰에서 44px(md 이상은 36px)', () => {
    vi.setSystemTime(new Date('2026-12-03T12:00:00Z'))
    render(<FenceGarden storageKey={K} />)
    const chip = screen.getByTestId('fg-today')
    expect(chip.getAttribute('data-open')).toBe('false')
    expect(tall(chip)).toBe(true)
    expect(tall(chip.parentElement!)).toBe(true)
  })
})
