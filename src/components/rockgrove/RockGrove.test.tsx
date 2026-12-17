import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CHECK, dailyPuzzle } from '@/lib/games/rockgrove/engine'
import { GOLDEN } from '@/lib/games/rockgrove/golden'
import { RockGrove } from './RockGrove'
import { RockGroveTool } from './RockGroveTool'

const search = { day: '' }
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(search.day ? `day=${search.day}` : '') }))
vi.mock('@/lib/useTodayUTC', () => ({ useTodayUTC: () => '2026-12-23' }))

const root = () => document.querySelector('[data-rg-state]') as HTMLElement
const checkBtn = () => document.querySelector('[data-rg-check]') as HTMLButtonElement | null

/** 골든 수 열을 화면으로 누른다(바위 칸은 버튼이 아니고, 닫힌 확인·끝난 판의 칸은 disabled라 눌러도 무시된다). */
function press(move: number) {
  if (move === CHECK) {
    const b = checkBtn()
    if (b) fireEvent.click(b)
    return
  }
  const cell = document.querySelector(`[data-rg-cell="${move}"]`)
  if (cell) fireEvent.click(cell)
}

describe('RockGrove 화면(/tools 비공개)', () => {
  it('판: 칸 버튼 + 바위(숫자, 버튼 아님) = 36, 바위는 골든과 같다', () => {
    render(<RockGrove date={GOLDEN.date} />)
    const rocks = [...document.querySelectorAll('[data-rg-rock]')].map((e) => Number(e.getAttribute('data-rg-rock')))
    expect(rocks).toEqual(GOLDEN.rocks.map((k) => k.n))
    expect(document.querySelectorAll('[data-rg-cell]').length + rocks.length).toBe(36)
    expect(root().dataset.rgPuzzle).toBe(GOLDEN.puzzleHash)
    expect(checkBtn()).toBeDisabled()
  })

  it('골든 수 열을 화면으로 누르면 상태 해시 = 엔진 골든, 확인 2번·완성 시트', () => {
    render(<RockGrove date={GOLDEN.date} />)
    GOLDEN.moves.slice(0, 17).forEach(press)
    expect(document.querySelector('[data-rg-checks]')?.getAttribute('data-rg-checks')).toBe('1')
    expect(screen.getByText(`${GOLDEN.firstWrong} trees are wrong. Move some and check again.`)).toBeInTheDocument()
    GOLDEN.moves.slice(17).forEach(press)
    expect(root().dataset.rgState).toBe(GOLDEN.stateHash)
    expect(root().dataset.rgStatus).toBe('solved')
    expect(screen.getByText('The grove is complete!')).toBeInTheDocument()
    expect(document.querySelector('[data-rg-checks]')?.getAttribute('data-rg-checks')).toBe(String(GOLDEN.checks))
  })

  it('확인 뒤에도 어느 나무가 틀렸는지는 화면 어디에도 없다(칸 표시는 닿음 규칙뿐)', () => {
    render(<RockGrove date={GOLDEN.date} />)
    GOLDEN.moves.slice(0, 17).forEach(press)
    const cells = [...document.querySelectorAll('[data-rg-cell]')]
    const classes = new Set(cells.filter((c) => c.getAttribute('aria-pressed') === 'true').map((c) => c.className))
    expect(classes.size).toBe(1) // 맞은 나무·틀린 나무가 같은 모양
    for (const c of cells) expect(c.getAttribute('aria-label')).toMatch(/: (tree|grass)$/)
  })

  it('옆으로 닿은 두 그루는 규칙 위반으로 표시되고 확인은 닫힌다', () => {
    const p = dailyPuzzle(GOLDEN.date)
    const isRock = (c: number) => p.rocks.some((k) => k.cell === c)
    const pair = [0, 1, 2, 3, 4].find((c) => !isRock(c) && !isRock(c + 1))!
    const far = [30, 31, 32, 33, 34, 35].find((c) => !isRock(c))!
    render(<RockGrove date={GOLDEN.date} />)
    for (const c of [pair, pair + 1, far]) press(c)
    const touching = document.querySelector(`[data-rg-cell="${pair}"]`)!
    const alone = document.querySelector(`[data-rg-cell="${far}"]`)!
    expect(touching.getAttribute('aria-pressed')).toBe('true')
    expect(alone.getAttribute('aria-pressed')).toBe('true')
    expect(touching.className).not.toBe(alone.className)
    expect(checkBtn()).toBeDisabled()
  })

  it('눌린 Today 버튼을 다시 눌러도 놓은 나무·확인 횟수는 그대로', () => {
    render(<RockGrove date={GOLDEN.date} />)
    GOLDEN.moves.slice(0, 17).forEach(press)
    const before = root().dataset.rgState
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(root().dataset.rgState).toBe(before)
    expect(document.querySelector('[data-rg-checks]')?.getAttribute('data-rg-checks')).toBe('1')
  })

  it('?day: 있는 날짜면 그 판, 없는 날짜(13월·2월 30일)·형식 오류면 오늘 판 — 예외 0', () => {
    const hashFor = (day: string) => {
      search.day = day
      const { unmount } = render(<RockGroveTool />)
      const h = root().dataset.rgPuzzle
      unmount()
      return h
    }
    expect(hashFor('')).toBe(GOLDEN.puzzleHash)
    expect(hashFor('2027-01-05')).not.toBe(GOLDEN.puzzleHash)
    for (const bad of ['2026-13-01', '2027-02-30', '2026-12-3', 'x']) expect(hashFor(bad), bad).toBe(GOLDEN.puzzleHash)
    search.day = ''
  })

  it('색은 var(--garden-*)만 — 색 문자열(#·rgb) 0', () => {
    const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
    const src = strip(readFileSync(join(__dirname, 'RockGrove.tsx'), 'utf8'))
    expect(src.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? []).toEqual([])
  })
})
