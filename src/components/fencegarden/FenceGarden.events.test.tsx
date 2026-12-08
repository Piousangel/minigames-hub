/**
 * 꽃담 진행 이벤트(#403, D-1202-24 · D-1203-14 · D-1203-17). sendHit은 실제 함수를 감싸 부른 순서를 세고,
 * sendBeacon을 가로채 /api/hit 본문(payload)까지 본다. isDailyOpen은 테스트가 중간에 true→false로 바꿀 수 있게 감싼다.
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyMove, cellSides, hopGoal, initialState, legalMoves, solveHop, type HopMove, type HopPuzzle } from '@/lib/games/fencegarden/engine'
import { dailyKey, dailyPuzzle, streakKey } from '@/lib/games/fencegarden/daily'
import { progressKey } from '@/lib/games/fencegarden/progress'
import { gardenPuzzleAt } from '@/lib/games/fencegarden/garden'
import { sendHit } from '@/lib/hit'
import { FenceGarden } from './FenceGarden'

const gate = vi.hoisted(() => ({ open: null as boolean | null }))
vi.mock('@/lib/games/fencegarden/daily', async (orig) => {
  const real = await orig<typeof import('@/lib/games/fencegarden/daily')>()
  return { ...real, isDailyOpen: (d: string) => (gate.open === null ? real.isDailyOpen(d) : gate.open) }
})
vi.mock('@/lib/hit', async (orig) => {
  const real = await orig<typeof import('@/lib/hit')>()
  return { ...real, sendHit: vi.fn(real.sendHit) }
})

const KEY = 'best:fence-garden'
const DAY = '2026-12-10'
const hits = () => vi.mocked(sendHit).mock.calls.map((c) => c[1])
const fg = () => hits().filter((e) => e.startsWith('fg_'))
const count = (e: string) => hits().filter((x) => x === e).length
let bodies: Blob[] = []

function playLine(label: string, line: HopMove[]) {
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

/** 이기지 않는 수만 골라 턴을 다 쓰거나 막힐 때까지 — 실패로 끝나는 줄. */
function losingLine(p: HopPuzzle): HopMove[] {
  let s = initialState(p)
  const line: HopMove[] = []
  while (line.length < p.turns) {
    const m = legalMoves(p, s).find((x) => !hopGoal(p, applyMove(s, x)))
    if (!m) break
    line.push(m)
    s = applyMove(s, m)
  }
  return line
}

const solveDaily = (date = DAY) => playLine(`Daily garden #${dailyNumberOf(date)} board`, solveHop(dailyPuzzle(date), 4).line!)
const dailyNumberOf = (date: string) => Math.round((Date.parse(date) - Date.parse(DAY)) / 86_400_000) + 1

beforeEach(() => {
  localStorage.clear()
  gate.open = null
  vi.mocked(sendHit).mockClear()
  bodies = []
  Object.defineProperty(navigator, 'sendBeacon', {
    configurable: true,
    value: (_url: string, b: Blob) => {
      bodies.push(b)
      return true
    },
  })
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
  vi.setSystemTime(new Date(`${DAY}T12:00:00Z`))
})
afterEach(() => {
  vi.useRealTimers()
  localStorage.clear()
  delete (navigator as { sendBeacon?: unknown }).sendBeacon
})

const returning = () => localStorage.setItem(progressKey(KEY), JSON.stringify({ v: 1, cur: 1, best: [3, ...Array(11).fill(null)] }))

describe('꽃담 진행 이벤트 — 데일리', () => {
  it('오답 검사: 오늘 판을 최소 해로 깬 뒤 Practice again으로 다시 깨도 fg_daily_done 1회(win은 판마다 그대로), payload = slug·event·vid뿐', async () => {
    returning()
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    solveDaily()
    expect(fg()).toEqual(['fg_daily_start', 'fg_daily_done'])
    fireEvent.click(screen.getByRole('button', { name: /Practice again/ }))
    solveDaily()
    expect(count('fg_daily_start')).toBe(1)
    expect(count('fg_daily_done')).toBe(1)
    expect(count('win')).toBe(2) // D-1203-14 'win 추가 0' — 판마다 recordResult 한 번, 이벤트가 win을 더 내지 않는다
    // /api/hit 본문: 칸 번호·울타리 위치·턴 수 0
    const sent = await Promise.all(bodies.map(async (b) => JSON.parse(await b.text()) as Record<string, unknown>))
    const fgSent = sent.filter((o) => String(o.event).startsWith('fg_'))
    expect(fgSent).toHaveLength(2)
    for (const o of fgSent) {
      expect(Object.keys(o).sort()).toEqual(['event', 'slug', 'vid'])
      expect(o.slug).toBe('fence-garden')
    }
  })

  it('새로 그려도(새로고침) 같은 날 fg_daily_start·fg_daily_done은 다시 나가지 않는다', () => {
    returning()
    const { unmount } = render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    solveDaily()
    unmount()
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    solveDaily()
    expect(fg()).toEqual(['fg_daily_start', 'fg_daily_done'])
  })

  it('다음 날 첫 수 = fg_daily_start + fg_return_d1, 판을 열기만 하면(수 0) 0', () => {
    returning()
    const { unmount } = render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    solveDaily()
    unmount()
    vi.mocked(sendHit).mockClear()
    vi.setSystemTime(new Date('2026-12-11T08:00:00Z'))
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    expect(fg()).toEqual([])
    solveDaily('2026-12-11')
    expect(fg()).toEqual(['fg_daily_start', 'fg_return_d1', 'fg_daily_done'])
  })

  it('EPOCH 전(12-09)에는 Today를 눌러도 데일리 이벤트 0', () => {
    vi.setSystemTime(new Date('2026-12-09T15:07:00Z'))
    returning()
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    expect(screen.queryByTestId('fg-daily')).toBeNull()
    expect(hits()).toEqual([])
  })
})

describe('꽃담 진행 이벤트 — 세트·/tools', () => {
  it('세트 판을 처음 깨면 fg_set_clear_<판 번호> 1회, Again으로 다시 깨면 0(win은 그대로)', () => {
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    const line = solveHop(gardenPuzzleAt(0), 4).line!
    playLine('Fence Garden #1 board', line)
    expect(fg()).toEqual(['fg_set_clear_1'])
    fireEvent.click(screen.getByRole('button', { name: 'Again' }))
    playLine('Fence Garden #1 board', line)
    expect(fg()).toEqual(['fg_set_clear_1'])
    expect(count('win')).toBe(2)
  })

  it('/tools/fence-garden(storageKey 없음)은 세트 판을 깨도 이벤트 0', () => {
    render(<FenceGarden />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    playLine('Fence Garden #1 board', solveHop(gardenPuzzleAt(0), 4).line!)
    expect(screen.getByRole('dialog', { name: 'Result' })).toBeTruthy()
    expect(hits()).toEqual([])
    expect(bodies).toHaveLength(0)
  })
})

describe('D-1203-17 안쪽 가드 — 판을 연 뒤 isDailyOpen이 false가 되면', () => {
  it('오답 검사: 깨도 저장 0(:daily·:streak·stats·:visit)·fg_daily_done 0·win 0', () => {
    returning()
    render(<FenceGarden storageKey={KEY} />)
    gate.open = true
    fireEvent.click(screen.getByTestId('fg-today'))
    gate.open = false
    const before = { ...localStorage }
    solveDaily()
    expect(screen.getByRole('dialog', { name: 'Result' })).toBeTruthy()
    expect(localStorage.getItem(dailyKey(KEY))).toBeNull()
    expect(localStorage.getItem(streakKey(KEY))).toBeNull()
    expect({ ...localStorage }).toEqual(before)
    expect(count('fg_daily_done')).toBe(0)
    expect(hits()).toEqual([])
  })

  it('오답 검사: 실패로 끝나도 저장 0·lose 0', () => {
    returning()
    render(<FenceGarden storageKey={KEY} />)
    gate.open = true
    fireEvent.click(screen.getByTestId('fg-today'))
    gate.open = false
    const before = { ...localStorage }
    const line = losingLine(dailyPuzzle(DAY))
    playLine('Daily garden #1 board', line)
    expect(screen.getByRole('dialog', { name: 'Out of turns' })).toBeTruthy()
    expect({ ...localStorage }).toEqual(before)
    expect(hits()).toEqual([])
  })
})

describe('D-1204-02 데일리 Copy — share_copy / share_copy_fail', () => {
  const clip = (ok: boolean) =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn(() => (ok ? Promise.resolve() : Promise.reject(new Error('denied')))) },
    })
  afterEach(() => {
    delete (navigator as { clipboard?: unknown }).clipboard
  })
  const share = () => hits().filter((e) => e.startsWith('share_'))
  const press = async (name: RegExp) => {
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name }))
    })
  }

  it('오답 검사: 데일리 결과 Copy 성공 → share_copy 1회(같은 결과에서 다시 눌러도 1회), Copied ✓', async () => {
    clip(true)
    returning()
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    solveDaily()
    await press(/Copy result/)
    expect(screen.getByRole('button', { name: 'Copied ✓' })).toBeTruthy()
    await press(/Copied/)
    expect(share()).toEqual(['share_copy'])
    expect(vi.mocked(sendHit).mock.calls.find((c) => c[1] === 'share_copy')![0]).toBe('fence-garden')
  })

  it("복사 실패 → share_copy_fail 1회 + \"Couldn't copy — press and hold the text above\", 공유 글은 한 번에 선택(select-all)", async () => {
    clip(false)
    returning()
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('fg-today'))
    solveDaily()
    await press(/Copy result/)
    await press(/Copy result/)
    expect(share()).toEqual(['share_copy_fail'])
    expect(screen.getByTestId('fg-copy-fail').textContent).toBe("Couldn't copy — press and hold the text above")
    expect(screen.getByTestId('fg-share').closest('.select-all')).toBeTruthy()
  })

  it('세트 판 Copy는 hit 0(성공해도)', async () => {
    clip(true)
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    playLine('Fence Garden #1 board', solveHop(gardenPuzzleAt(0), 4).line!)
    await press(/^Copy$/)
    expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy()
    expect(share()).toEqual([])
  })

  it('/tools(storageKey 없음) 세트 Copy·데일리가 닫힌 날(판을 연 뒤 isDailyOpen false) Copy는 hit 0', async () => {
    clip(true)
    const { unmount } = render(<FenceGarden />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    playLine('Fence Garden #1 board', solveHop(gardenPuzzleAt(0), 4).line!)
    await press(/^Copy$/)
    expect(hits()).toEqual([])
    unmount()
    returning()
    render(<FenceGarden storageKey={KEY} />)
    gate.open = true
    fireEvent.click(screen.getByTestId('fg-today'))
    gate.open = false
    solveDaily()
    await press(/Copy result/)
    expect(screen.getByRole('button', { name: 'Copied ✓' })).toBeTruthy()
    expect(hits()).toEqual([])
  })
})
