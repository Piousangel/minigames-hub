import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { progressKey } from '@/lib/games/fencegarden/progress'
import { cellSides, solveHop } from '@/lib/games/fencegarden/engine'
import { dailyKey, dailyPuzzle } from '@/lib/games/fencegarden/daily'
import { FenceGarden } from './FenceGarden'

/**
 * `?daily=1` 링크(홈 '오늘의 퍼즐' #643 · Play next 관례)로 들어오면 오늘의 정원이 열린다.
 * #634(같은 컴포넌트 테스트 파일 끝에 추가)와 겹치지 않게 파일을 나눴다.
 */
const KEY = 'best:fence-garden'
const DAY = '2026-12-12'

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

const visit = (search: string) => window.history.replaceState(null, '', `/fence-garden${search}`)
const returning = () => localStorage.setItem(progressKey(KEY), JSON.stringify({ v: 1, cur: 1, best: [3, ...Array(11).fill(null)] }))

describe('FenceGarden ?daily=1 — 오늘의 정원으로 바로(#643)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    vi.setSystemTime(new Date(`${DAY}T12:00:00Z`))
  })
  afterEach(() => {
    vi.useRealTimers()
    localStorage.clear()
    visit('')
  })

  it('처음 온 사람: 시범은 그대로, Skip하면 세트 1번 판 대신 오늘의 정원 → 한 판을 끝내면 기록이 남는다', () => {
    visit('?ref=hero-today&daily=1')
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.getByTestId('fg-demo1')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.getByTestId('fg-daily')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Daily garden #3' })).toBeTruthy()
    const p = dailyPuzzle(DAY)
    playLine('Daily garden #3 board', solveHop(p, 4).line!)
    expect(screen.getByRole('dialog', { name: 'Result' })).toBeTruthy()
    expect(JSON.parse(localStorage.getItem(dailyKey(KEY))!)).toEqual({ date: DAY, turns: p.min })
  })

  it('처음 온 사람: 시범 2/2에서 Skip해도 다음은 오늘의 정원, 돌아가기는 세트(한 번만)', () => {
    visit('?daily=1')
    render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Next: fence →' }))
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.getByTestId('fg-daily')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '← 12 gardens' }))
    expect(screen.getByTestId('fg-play')).toBeTruthy()
    expect(screen.queryByTestId('fg-daily')).toBeNull()
  })

  it('돌아온 사람: 시범·세트 없이 바로 오늘의 정원, 세트 진행은 그대로', () => {
    returning()
    visit('?ref=hero-today&daily=1')
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.getByTestId('fg-daily')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Daily garden #3' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '← 12 gardens' }))
    expect(screen.getByRole('button', { name: /Garden 2 of 12/ })).toBeTruthy()
  })

  it('오늘의 정원만 해 본 사람(세트 기록 없음, 어제 데일리 기록): 시범 없이 바로 오늘의 정원', () => {
    localStorage.setItem(dailyKey(KEY), JSON.stringify({ date: '2026-12-11', turns: dailyPuzzle('2026-12-11').min }))
    visit('?ref=hero-today&daily=1')
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.queryByTestId('fg-demo1')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Daily garden #3' })).toBeTruthy()
  })

  it('daily=1이 없으면 지금 흐름 그대로: 처음 = 시범 → Skip → 세트, 돌아옴 = 세트', () => {
    visit('?ref=hero-today')
    const first = render(<FenceGarden storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.getByTestId('fg-play')).toBeTruthy()
    expect(screen.queryByTestId('fg-daily')).toBeNull()
    first.unmount()
    localStorage.clear()
    returning()
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.getByTestId('fg-play')).toBeTruthy()
  })

  it('EPOCH(12-10 UTC) 전이면 daily=1이어도 열지 않는다 — 다른 판이 #1로 보이지 않게(#333 가드 그대로)', () => {
    vi.setSystemTime(new Date('2026-12-09T12:00:00Z'))
    returning()
    visit('?daily=1')
    render(<FenceGarden storageKey={KEY} />)
    expect(screen.getByTestId('fg-play')).toBeTruthy()
    expect(screen.queryByTestId('fg-daily')).toBeNull()
  })

  it('저장 키가 없는 /tools 화면은 daily=1을 무시한다(오늘의 정원 없음)', () => {
    visit('?daily=1')
    render(<FenceGarden />)
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(screen.getByTestId('fg-play')).toBeTruthy()
    expect(screen.queryByTestId('fg-daily')).toBeNull()
  })
})
