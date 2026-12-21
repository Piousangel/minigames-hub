import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyMove, cellSides, hopGoal, initialState, legalMoves, solveHop, type HopMove, type HopPuzzle, type HopState } from '@/lib/games/fencegarden/engine'
import { dailyGarden, dailyPuzzle } from '@/lib/games/fencegarden/daily'
import { dailyFirstHint } from '@/lib/games/fencegarden/dailyHints'
import { FG_DAILY_HINT, FG_SLUG } from '@/lib/games/fencegarden/events'
import { gardenPuzzleAt } from '@/lib/games/fencegarden/garden'
import { progressKey } from '@/lib/games/fencegarden/progress'
import { FenceGarden } from './FenceGarden'

const sendHit = vi.hoisted(() => vi.fn())
vi.mock('@/lib/hit', async (orig) => ({ ...(await orig<typeof import('@/lib/hit')>()), sendHit }))

const KEY = 'best:fence-garden'
const DAY = '2026-12-10' // Daily #1 (slot 3)
const realMatchMedia = window.matchMedia

beforeEach(() => {
  localStorage.clear()
  sendHit.mockClear()
  window.matchMedia = ((query: string) => ({
    matches: query.includes('reduce'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
  vi.setSystemTime(new Date(`${DAY}T12:00:00Z`))
})

afterEach(() => {
  vi.useRealTimers()
  window.matchMedia = realMatchMedia
  localStorage.clear()
})

const returning = () => localStorage.setItem(progressKey(KEY), JSON.stringify({ v: 1, cur: 1, best: [3, ...Array(11).fill(null)] }))

function getBoard(label: string) {
  const el = screen.getByRole('img', { name: label }) as unknown as SVGSVGElement
  el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 368, height: 368, right: 368, bottom: 368, x: 0, y: 0, toJSON: () => ({}) })
  return el
}

const at = (cell: number) => ({ clientX: 14 + (cell % 5) * 68 + 34, clientY: 14 + Math.floor(cell / 5) * 68 + 34, pointerId: 1 })
const DIR = [[0, -60], [60, 0], [0, 60], [-60, 0]]

function playMove(label: string, m: HopMove) {
  const b = getBoard(label)
  const p = at(m.to)
  act(() => {
    fireEvent.pointerDown(b, p)
    fireEvent.pointerUp(b, p)
  })
  const [dx, dy] = DIR[cellSides(5, m.to).indexOf(m.fence)]
  act(() => {
    fireEvent.pointerDown(b, p)
    fireEvent.pointerMove(b, { ...p, clientX: p.clientX + dx, clientY: p.clientY + dy })
    fireEvent.pointerUp(b, { ...p, clientX: p.clientX + dx, clientY: p.clientY + dy })
  })
}

function playLine(label: string, line: HopMove[]) {
  for (const m of line) playMove(label, m)
}

/** 판의 턴 한도를 다 쓰거나 갇혀 실패하는 합법 수순 1개를 결정적으로 찾는다. */
function findLosingLine(p: HopPuzzle): HopMove[] {
  const go = (st: HopState, left: number): HopMove[] | null => {
    if (left === 0) return []
    const ms = legalMoves(p, st)
    if (ms.length === 0) return []
    for (const m of ms) {
      const next = applyMove(st, m)
      if (hopGoal(p, next)) continue
      const rest = go(next, left - 1)
      if (rest !== null) return [m, ...rest]
    }
    return null
  }
  return go(initialState(p), p.turns)!
}

const DAILY_P = dailyPuzzle(DAY)
const DAILY_LABEL = `Daily garden #${dailyGarden(DAY).no} board`
const DAILY_LOSE = findLosingLine(DAILY_P)
const DAILY_WIN = solveHop(DAILY_P, DAILY_P.min!).line!

const SET_P = gardenPuzzleAt(1)
const SET_LABEL = 'Fence Garden #2 board'
const SET_LOSE = findLosingLine(SET_P)

describe('FenceGarden 오늘의 정원 첫 수 힌트(카드 565)', () => {
  it('0패·1패에는 버튼 없음 · 2패 뒤에만 Show first fence 표시 · 클릭 시 뛸 칸+변 강조·fg_daily_hint 전송·판/턴/저장 불변', () => {
    returning()
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))

    // 0패: 버튼 없음
    expect(screen.queryByRole('button', { name: 'Show first fence' })).toBeNull()

    // 1패 후 Try again: 버튼 없음
    playLine(DAILY_LABEL, DAILY_LOSE)
    expect(screen.getByRole('dialog', { name: 'Out of turns' })).toBeTruthy()
    expect(within(screen.getByRole('dialog', { name: 'Out of turns' })).queryByRole('button', { name: 'Show first fence' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.queryByRole('button', { name: 'Show first fence' })).toBeNull()

    // 2패 후 Try again: 버튼 표시(실패 시트 밖)
    playLine(DAILY_LABEL, DAILY_LOSE)
    const failSheet = screen.getByRole('dialog', { name: 'Out of turns' })
    expect(within(failSheet).queryByRole('button', { name: 'Show first fence' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    const hintBtn = screen.getByRole('button', { name: 'Show first fence' })
    expect(hintBtn).toBeTruthy()

    // 클릭 전 판·턴·저장 스냅숏
    const board = getBoard(DAILY_LABEL)
    const beforeStorage = Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)]))
    const beforeTurns = within(screen.getByTestId('fg-daily')).getByTestId('fg-turns').textContent
    const beforePos = board.querySelector('[data-mallang]')!.getAttribute('data-mallang')
    expect(board.querySelector('[data-hint-cell]')).toBeNull()
    expect(board.querySelector('[data-hint-edge]')).toBeNull()

    sendHit.mockClear()
    fireEvent.click(hintBtn)

    // 뛸 칸 + 울타리 변 점선 둘 다 강조, 1줄 상태 안내 표시
    const expected = dailyFirstHint(DAY)
    expect(Number(board.querySelector('[data-hint-cell]')!.getAttribute('data-hint-cell'))).toBe(expected.to)
    expect(Number(board.querySelector('[data-hint-edge]')!.getAttribute('data-hint-edge'))).toBe(expected.fence)
    expect(screen.getByTestId('fg-hint-status').textContent).toMatch(/then fence its (top|right|bottom|left) side/)

    // fg_daily_hint 이벤트 1회(다시 눌러도 중복 발사 없음)
    expect(sendHit).toHaveBeenCalledTimes(1)
    expect(sendHit).toHaveBeenCalledWith(FG_SLUG, FG_DAILY_HINT)
    fireEvent.click(hintBtn)
    expect(sendHit).toHaveBeenCalledTimes(1)

    // 판·턴 수·저장 값 불변(새 저장 키 0)
    expect(board.querySelector('[data-mallang]')!.getAttribute('data-mallang')).toBe(beforePos)
    expect(board.querySelectorAll('[data-fence="mine"]')).toHaveLength(0)
    expect(within(screen.getByTestId('fg-daily')).getByTestId('fg-turns').textContent).toBe(beforeTurns)
    const afterStorage = Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)]))
    expect(afterStorage).toEqual(beforeStorage)
  })

  it('연습(12판 세트)에서는 2번 져도 Show first fence 버튼이 뜨지 않는다', () => {
    returning()
    render(<FenceGarden storageKey={KEY} />)

    playLine(SET_LABEL, SET_LOSE)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    playLine(SET_LABEL, SET_LOSE)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(screen.queryByRole('button', { name: 'Show first fence' })).toBeNull()
  })

  it('강조 해제: 첫 수 진행·Restart·모드 전환 시 판 강조가 깔끔히 사라진다', () => {
    returning()
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))

    // 2패 달성
    playLine(DAILY_LABEL, DAILY_LOSE)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    playLine(DAILY_LABEL, DAILY_LOSE)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    // 1) Restart로 강조 해제
    fireEvent.click(screen.getByRole('button', { name: 'Show first fence' }))
    expect(getBoard(DAILY_LABEL).querySelector('[data-hint-edge]')).not.toBeNull()
    fireEvent.click(within(screen.getByTestId('fg-daily')).getByRole('button', { name: '↺ Restart' }))
    expect(getBoard(DAILY_LABEL).querySelector('[data-hint-edge]')).toBeNull()
    expect(screen.queryByTestId('fg-hint-status')).toBeNull()

    // 2) 첫 수 완료 시 강조 해제
    fireEvent.click(screen.getByRole('button', { name: 'Show first fence' }))
    expect(getBoard(DAILY_LABEL).querySelector('[data-hint-edge]')).not.toBeNull()
    playMove(DAILY_LABEL, DAILY_WIN[0])
    expect(getBoard(DAILY_LABEL).querySelector('[data-hint-edge]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Show first fence' })).toBeNull()

    // 3) Restart 후 다시 켠 뒤 모드 전환(← 12 gardens) → 돌아오면 강조 꺼짐
    fireEvent.click(within(screen.getByTestId('fg-daily')).getByRole('button', { name: '↺ Restart' }))
    fireEvent.click(screen.getByRole('button', { name: 'Show first fence' }))
    expect(getBoard(DAILY_LABEL).querySelector('[data-hint-edge]')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '← 12 gardens' }))
    expect(screen.getByTestId('fg-play')).toBeTruthy()
    fireEvent.click(screen.getByTestId('fg-today'))
    expect(getBoard(DAILY_LABEL).querySelector('[data-hint-edge]')).toBeNull()
  })

  it('공유 한 줄: 힌트를 쓴 판만 Hinted 표식이 붙고, 힌트 없이 깬 판은 기존 공유 줄과 0 diff', () => {
    returning()
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))

    // 2패 뒤 힌트 켜고 풀이
    playLine(DAILY_LABEL, DAILY_LOSE)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    playLine(DAILY_LABEL, DAILY_LOSE)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    fireEvent.click(screen.getByRole('button', { name: 'Show first fence' }))
    playLine(DAILY_LABEL, DAILY_WIN)
    expect(screen.getByRole('dialog', { name: 'Result' })).toBeTruthy()
    expect(screen.getByTestId('fg-share').textContent).toBe(`Fence Garden Daily #1 — ${DAILY_P.min} turns (fewest: ${DAILY_P.min}) · Hinted`)

    // 다시 하기(힌트 안 씀)로 풀이 → Hinted 없음(0 diff)
    fireEvent.click(screen.getByRole('button', { name: /Practice again/ }))
    playLine(DAILY_LABEL, DAILY_WIN)
    expect(screen.getByTestId('fg-share').textContent).toBe(`Fence Garden Daily #1 — ${DAILY_P.min} turns (fewest: ${DAILY_P.min})`)
  })

  it('힌트 뛸 칸을 누르면 ② 단계에서도 점선이 남아 있고, 다른 칸을 누르면 강조가 사라진다', () => {
    returning()
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))

    playLine(DAILY_LABEL, DAILY_LOSE)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    playLine(DAILY_LABEL, DAILY_LOSE)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    const expected = dailyFirstHint(DAY)
    fireEvent.click(screen.getByRole('button', { name: 'Show first fence' }))
    const b = getBoard(DAILY_LABEL)
    // 힌트 뛸 칸 탭 → ② 단계 진입해도 점선 유지(D-1210-12: 뛸 칸 + 변)
    const pHint = at(expected.to)
    act(() => {
      fireEvent.pointerDown(b, pHint)
      fireEvent.pointerUp(b, pHint)
    })
    expect(b.querySelector('[data-hint-edge]')).not.toBeNull()

    // Undo 후 다른 합법 칸 탭 → 강조 해제
    fireEvent.click(within(screen.getByTestId('fg-daily')).getByRole('button', { name: '↶ Undo' }))
    const other = legalMoves(DAILY_P, initialState(DAILY_P)).find((m) => m.to !== expected.to)!.to
    const pOther = at(other)
    act(() => {
      fireEvent.pointerDown(b, pOther)
      fireEvent.pointerUp(b, pOther)
    })
    expect(b.querySelector('[data-hint-edge]')).toBeNull()
  })
})
