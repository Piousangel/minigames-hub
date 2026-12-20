import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { anchorOfMove, cellOf, colOf, dailyPuzzle, puzzleHash, rotOfMove, rowOf } from '@/lib/games/seedplots/engine'
import { GOLDEN } from '@/lib/games/seedplots/golden'
import { SeedPlots } from './SeedPlots'
import { SeedPlotsTool } from './SeedPlotsTool'

const env: { day: string; today: string } = { day: '', today: GOLDEN.date }
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(env.day ? `day=${env.day}` : '') }))
vi.mock('@/lib/useTodayUTC', () => ({ useTodayUTC: () => env.today }))

const root = () => document.querySelector('[data-sp-state]') as HTMLElement
const board = () => document.querySelector('[data-sp-board]') as HTMLElement
const heldRot = () => Number(document.querySelector('[data-sp-held]')!.getAttribute('data-sp-held')!.split(':')[2])
const anchor = () => Number(board().getAttribute('data-sp-anchor'))
const key = (k: string) => fireEvent.keyDown(board(), { key: k })

/** 수 하나를 키보드로 둔다: R로 회전을 맞추고, 화살표로 기준 칸을 옮기고, Enter. */
function playByKeys(move: number) {
  const rot = rotOfMove(move)
  const target = anchorOfMove(move)
  for (let i = 0; i < 4 && heldRot() !== rot; i++) key('r')
  expect(heldRot()).toBe(rot)
  for (let i = 0; i < 7 && rowOf(anchor()) !== rowOf(target); i++) key(rowOf(anchor()) < rowOf(target) ? 'ArrowDown' : 'ArrowUp')
  for (let i = 0; i < 7 && colOf(anchor()) !== colOf(target); i++) key(colOf(anchor()) < colOf(target) ? 'ArrowRight' : 'ArrowLeft')
  expect(anchor()).toBe(target)
  key('Enter')
}

/**
 * 연습 판 시드 고정(#738). 화면은 연습 판 시드를 crypto.getRandomValues로 뽑는데, 아무 시드나 나오면 '모드끼리'의
 * Enter → ↓ → Enter가 두 번 다 돌에 막혀 하나도 못 심는 판이 약 4%(시드 20만 개 중 3.8%) 나와 그 테스트가 흔들렸다.
 * 시드 2 = 기준 칸 (2,5)·(2,2) 어느 쪽에서 시작해도 두 수가 다 심기는 판.
 */
const PRACTICE_SEED = 2

describe('SeedPlots 화면(/tools 비공개)', () => {
  beforeEach(() => {
    vi.spyOn(crypto, 'getRandomValues').mockImplementation((a) => {
      if (a instanceof Uint32Array) a.fill(PRACTICE_SEED)
      return a
    })
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('첫 화면: 화단 7×7(격자·줄·칸 이름) · 돌 5(골든) · 든 모종 1 · 다음 1 · 점수 0', () => {
    render(<SeedPlots date={GOLDEN.date} />)
    expect(screen.getByRole('grid', { name: 'Garden bed, 7 by 7' })).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(7)
    const cells = screen.getAllByRole('gridcell')
    expect(cells).toHaveLength(49)
    const stones = cells.filter((c) => c.getAttribute('aria-label')!.endsWith(': stone')).map((c) => Number(c.getAttribute('data-sp-cell')))
    expect(stones).toEqual(GOLDEN.stones)
    expect(root().dataset.spPuzzle).toBe(GOLDEN.puzzleHash)
    expect(root().dataset.spScore).toBe('0')
    expect(screen.getByRole('button', { name: /^Seedling: lavender single/ })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Next: lavender pair' })).toBeInTheDocument()
  })

  it('첫 줄: 큐 앞 3개를 키보드로 심으면 셋째에서 한 색 줄 수확 +21, 수확한 칸에 꽃이 핀다', () => {
    render(<SeedPlots date={GOLDEN.date} />)
    GOLDEN.opening.forEach(playByKeys)
    expect(root().dataset.spScore).toBe('21')
    expect(screen.getByText('Harvest! 1 line · 1 all one color ×3 — +21')).toHaveAttribute('aria-live', 'polite')
    expect(screen.getAllByRole('gridcell').filter((c) => /bloom, harvested$/.test(c.getAttribute('aria-label')!))).toHaveLength(6)
  })

  it('골든 놓기 열(키보드) → 화면 상태 해시·점수 = 엔진 골든, 결과 시트에 포커스', () => {
    render(<SeedPlots date={GOLDEN.date} />)
    GOLDEN.validMoves.forEach(playByKeys)
    expect(root().dataset.spState).toBe(GOLDEN.stateHash)
    expect(root().dataset.spScore).toBe(String(GOLDEN.score))
    expect(root().dataset.spStatus).toBe('done')
    const heading = screen.getByRole('heading', { name: 'Every seedling is planted!' })
    expect(document.activeElement).toBe(heading)
    expect(screen.getByText(`points · ${GOLDEN.harvests} lines harvested · 24 of 24 planted`)).toBeInTheDocument()
  })

  it('탭: 칸을 누르면 그 자리에 미리보기, 같은 칸을 한 번 더 누르면 심는다 · 돌 위는 막힘(Plant 닫힘, Enter 무시)', () => {
    render(<SeedPlots date={GOLDEN.date} />)
    const cell = (i: number) => document.querySelector(`[data-sp-cell="${i}"]`) as HTMLElement
    fireEvent.click(cell(GOLDEN.stones[0]))
    expect(cell(GOLDEN.stones[0]).dataset.spGhost).toBe('blocked')
    expect(screen.getByRole('button', { name: 'Plant' })).toBeDisabled()
    key('Enter')
    expect(root().dataset.spPlaced).toBe('0')
    fireEvent.click(cell(0))
    expect(cell(0).dataset.spGhost).toBe('fit')
    expect(root().dataset.spPlaced).toBe('0')
    fireEvent.click(cell(0))
    expect(root().dataset.spPlaced).toBe('1')
    expect(cell(0).getAttribute('aria-label')).toBe('Row 1, column 1: lavender seedling')
  })

  it('든 모종 탭 = 회전(시계 방향), 화단 밖으로 나가면 기준 칸을 안으로 당긴다', () => {
    render(<SeedPlots date={GOLDEN.date} />)
    // 1칸 → 2칸 조각으로 넘어가서 회전
    playByKeys(GOLDEN.validMoves[0])
    key('ArrowRight')
    for (let i = 0; i < 6; i++) key('ArrowRight')
    expect(colOf(anchor())).toBe(5) // 가로 2칸은 6열에 못 선다
    const tray = screen.getByRole('button', { name: /^Seedling: lavender pair/ })
    fireEvent.click(tray)
    expect(heldRot()).toBe(1)
    expect(document.querySelectorAll('[data-sp-ghost]')).toHaveLength(2)
  })

  it('모드끼리 진행을 나누지 않는다: Today 5수 → Practice 2수 → Today로 돌아오면 그대로, Practice도 그대로 · 눌린 Today 재탭 무시', () => {
    render(<SeedPlots date={GOLDEN.date} />)
    GOLDEN.validMoves.slice(0, 5).forEach(playByKeys)
    const today = root().dataset.spState
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(root().dataset.spState).toBe(today)
    fireEvent.click(screen.getByRole('button', { name: 'Practice' }))
    expect(root().dataset.spPlaced).toBe('0')
    const practiceHash = root().dataset.spPuzzle
    key('Enter')
    key('ArrowDown')
    key('Enter')
    const practiceState = root().dataset.spState
    expect(Number(root().dataset.spPlaced)).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(root().dataset.spState).toBe(today)
    expect(root().dataset.spPlaced).toBe('5')
    fireEvent.click(screen.getByRole('button', { name: 'Practice' }))
    expect(root().dataset.spPuzzle).toBe(practiceHash)
    expect(root().dataset.spState).toBe(practiceState)
  })

  it('UTC 자정을 넘겨도 하던 오늘의 판은 그대로(다시 마운트·리셋 0)', () => {
    env.today = GOLDEN.date
    const { rerender } = render(<SeedPlotsTool />)
    GOLDEN.validMoves.slice(0, 4).forEach(playByKeys)
    const before = root().dataset.spState
    env.today = '2026-12-27'
    rerender(<SeedPlotsTool />)
    expect(root().dataset.spPuzzle).toBe(GOLDEN.puzzleHash)
    expect(root().dataset.spState).toBe(before)
    env.today = GOLDEN.date
  })

  it('?day: 있는 날짜면 그 판, 없는 날짜(13월·2월 30일)·형식 오류면 오늘 판 — 예외 0', () => {
    const hashFor = (day: string) => {
      env.day = day
      const { unmount } = render(<SeedPlotsTool />)
      const h = root().dataset.spPuzzle
      unmount()
      return h
    }
    expect(hashFor('')).toBe(GOLDEN.puzzleHash)
    expect(hashFor('2027-01-05')).toBe(puzzleHash(dailyPuzzle('2027-01-05')))
    for (const bad of ['2026-13-01', '2027-02-30', '2026-12-3', 'x']) expect(hashFor(bad), bad).toBe(GOLDEN.puzzleHash)
    env.day = ''
  })

  it('끌어 놓기: 든 모종을 화단 위로 끌어 놓으면 심고, 뒤따르는 click은 회전하지 않는다', () => {
    render(<SeedPlots date={GOLDEN.date} />)
    // 화단 상자 = (0,0)~(350,350), 칸 50px
    board().getBoundingClientRect = () => ({ left: 0, top: 0, width: 350, height: 350, right: 350, bottom: 350, x: 0, y: 0, toJSON: () => ({}) })
    const tray = screen.getByRole('button', { name: /^Seedling:/ })
    fireEvent.pointerDown(tray, { pointerId: 1, clientX: 200, clientY: 500, pointerType: 'mouse' })
    fireEvent.pointerMove(tray, { pointerId: 1, clientX: 125, clientY: 175, pointerType: 'mouse' })
    expect(anchor()).toBe(cellOf(3, 2))
    fireEvent.pointerUp(tray, { pointerId: 1, clientX: 125, clientY: 175, pointerType: 'mouse' })
    fireEvent.click(tray)
    expect(root().dataset.spPlaced).toBe('1')
    expect(document.querySelector(`[data-sp-cell="${cellOf(3, 2)}"]`)!.getAttribute('aria-label')).toBe('Row 4, column 3: lavender seedling')
    expect(heldRot()).toBe(0)
  })

  it('빠르게 던져 놓기: pointermove 없이 화단 위에서 떼도 손가락 밑 자리에 심는다 · 화단 밖에서 뗀 탭은 회전', () => {
    render(<SeedPlots date={GOLDEN.date} />)
    board().getBoundingClientRect = () => ({ left: 0, top: 0, width: 350, height: 350, right: 350, bottom: 350, x: 0, y: 0, toJSON: () => ({}) })
    const tray = () => screen.getByRole('button', { name: /^Seedling:/ })
    fireEvent.pointerDown(tray(), { pointerId: 2, clientX: 200, clientY: 500, pointerType: 'mouse' })
    fireEvent.pointerUp(tray(), { pointerId: 2, clientX: 325, clientY: 25, pointerType: 'mouse' })
    fireEvent.click(tray())
    expect(root().dataset.spPlaced).toBe('1')
    expect(document.querySelector('[data-sp-cell="6"]')!.getAttribute('aria-label')).toBe('Row 1, column 7: lavender seedling')
    expect(heldRot()).toBe(0)
    // 화단 밖에서 눌렀다 뗀 탭 = 회전(2칸 조각)
    fireEvent.pointerDown(tray(), { pointerId: 3, clientX: 200, clientY: 500, pointerType: 'mouse' })
    fireEvent.pointerUp(tray(), { pointerId: 3, clientX: 201, clientY: 500, pointerType: 'mouse' })
    fireEvent.click(tray())
    expect(heldRot()).toBe(1)
  })

  it('#723 리뷰: 터치로 든 모종 버튼 윗부분을 움직이지 않고 탭하면 회전 — 한 칸 위 보정으로 화단 7번째 줄로 읽혀 심어지지 않는다', () => {
    render(<SeedPlots date={GOLDEN.date} />)
    // 화단 상자 = (0,0)~(350,350), 칸 50px. y=380(화단 아래 30px, 버튼 윗부분)은 한 칸 위 보정하면 330 = 7번째 줄
    board().getBoundingClientRect = () => ({ left: 0, top: 0, width: 350, height: 350, right: 350, bottom: 350, x: 0, y: 0, toJSON: () => ({}) })
    const tray = () => screen.getByRole('button', { name: /^Seedling:/ })
    fireEvent.pointerDown(tray(), { pointerId: 4, clientX: 200, clientY: 380, pointerType: 'touch' })
    fireEvent.pointerMove(tray(), { pointerId: 4, clientX: 202, clientY: 381, pointerType: 'touch' })
    fireEvent.pointerUp(tray(), { pointerId: 4, clientX: 202, clientY: 381, pointerType: 'touch' })
    fireEvent.click(tray())
    expect(root().dataset.spPlaced).toBe('0')
    expect(heldRot()).toBe(1)
    expect(anchor()).toBe(cellOf(2, 2))
    // 같은 자리에서 시작해도 실제로 끌어 올리면(누른 자리에서 10px 넘게) 한 칸 위 보정으로 손가락 위 칸에 심는다
    fireEvent.pointerDown(tray(), { pointerId: 5, clientX: 200, clientY: 380, pointerType: 'touch' })
    fireEvent.pointerMove(tray(), { pointerId: 5, clientX: 175, clientY: 240, pointerType: 'touch' })
    fireEvent.pointerUp(tray(), { pointerId: 5, clientX: 175, clientY: 240, pointerType: 'touch' })
    fireEvent.click(tray())
    expect(root().dataset.spPlaced).toBe('1')
    expect(document.querySelector(`[data-sp-cell="${cellOf(3, 3)}"]`)!.getAttribute('aria-label')).toBe('Row 4, column 4: lavender seedling')
  })

  it('화단 격자: 키보드로 옮긴 기준 칸이 aria-activedescendant(칸 이름이 읽힌다)', () => {
    render(<SeedPlots date={GOLDEN.date} />)
    const active = () => document.getElementById(board().getAttribute('aria-activedescendant')!)!
    expect(active().getAttribute('data-sp-cell')).toBe(String(cellOf(2, 2)))
    expect(active().getAttribute('role')).toBe('gridcell')
    key('ArrowRight')
    key('ArrowDown')
    expect(active().getAttribute('aria-label')).toBe('Row 4, column 4: soil')
  })

  it('오늘의 판 결과 시트: 하던 연습 판이 있으면 새 판으로 덮지 않고 그 판으로 돌아간다', () => {
    render(<SeedPlots date={GOLDEN.date} />)
    fireEvent.click(screen.getByRole('button', { name: 'Practice' }))
    key('Enter')
    key('ArrowDown')
    key('Enter')
    const practice = { puzzle: root().dataset.spPuzzle, state: root().dataset.spState }
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    GOLDEN.validMoves.forEach(playByKeys)
    fireEvent.click(screen.getByRole('button', { name: 'Back to your practice bed' }))
    expect(root().dataset.spPuzzle).toBe(practice.puzzle)
    expect(root().dataset.spState).toBe(practice.state)
  })

  it('색은 var(--garden-*)만 — 색 문자열(#·rgb) 0, 한국어 문구 0', () => {
    const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
    const src = strip(readFileSync(join(__dirname, 'SeedPlots.tsx'), 'utf8'))
    expect(src.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? []).toEqual([])
    expect(src.match(/[가-힣]/g) ?? []).toEqual([])
  })
})
