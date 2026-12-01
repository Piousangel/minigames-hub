import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))

import { GameUnblock } from './GameUnblock'

const KEY = 'best:unblock'
const PROGRESS = 'unblock:progress'

/** 레벨 1 'First Steps'(XX.A.. / A 세로): A를 한 칸 내리고 X를 끝까지 — par 2. */
function solveFirstSteps() {
  const a = document.querySelector('[data-block="A"]') as HTMLElement
  fireEvent.pointerDown(a, { clientX: 0, clientY: 0, pointerId: 1 })
  fireEvent.pointerUp(a, { pointerId: 1 })
  fireEvent.click(screen.getByLabelText('Cell row 5 column 4'))
  const x = screen.getByTestId('target-block')
  fireEvent.pointerDown(x, { clientX: 0, clientY: 0, pointerId: 2 })
  fireEvent.pointerUp(x, { pointerId: 2 })
  fireEvent.click(screen.getByLabelText('Cell row 3 column 6'))
}

describe('GameUnblock 정원 길 트기 (#287)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('기존 저장값을 그대로 읽는다: Solved·열린 레벨·정원 지도 꽃', () => {
    localStorage.setItem(PROGRESS, '{"best":{"0":2,"1":5},"cur":1}')
    localStorage.setItem(KEY, '2')
    render(<GameUnblock storageKey={KEY} />)
    expect(screen.getByTestId('solved').textContent).toBe('2')
    expect((screen.getByTestId('level-select') as HTMLSelectElement).value).toBe('1')
    const plots = screen.getByTestId('garden-map').querySelectorAll('[data-plot]')
    expect(plots).toHaveLength(27)
    expect(plots[0].getAttribute('data-bloom')).toBe('3')
    expect(plots[1].getAttribute('data-bloom')).toBe('1')
    expect(plots[2].getAttribute('data-bloom')).toBe('0')
    expect(screen.getByTestId('garden-map').textContent).toContain('2 of 27')
  })

  it('한 판 깨면 저장 형식·키는 그대로, 결과에 꽃 3송이', () => {
    render(<GameUnblock storageKey={KEY} />)
    solveFirstSteps()
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByTestId('game-over')).toBeTruthy()
    expect(screen.getByTestId('bloom-rating').getAttribute('data-rating')).toBe('3')
    expect(localStorage.getItem(KEY)).toBe('1')
    expect(JSON.parse(localStorage.getItem(PROGRESS)!)).toEqual({ best: { 0: 2 }, cur: 0 })
    const keys = Object.keys(localStorage).filter((k) => k.includes('unblock'))
    expect(keys.sort()).toEqual([KEY, PROGRESS, 'stats:unblock'].sort())
  })

  it('네온·글리프·이모지 0: ► ▶ ◀ 🎉 🏆 없음, 무당벌레·정원 문 SVG', () => {
    const { container } = render(<GameUnblock storageKey={KEY} />)
    const glyphs = ['►', '▶', '◀', '🎉', '🏆']
    // 플레이 중: 게임이 그리는 전부
    for (const g of glyphs) expect(container.textContent).not.toContain(g)
    solveFirstSteps()
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    // 결과: 게임 몫(꽃 평가·Next level·안내 줄). 덮개 아래 'Next: <게임>'·Daily 안내는 공용 GameOverlay 문구라 범위 밖.
    const own = [screen.getByTestId('bloom-rating').parentElement!, screen.getByTestId('next-level'), screen.getByTestId('unblock-hint')]
    for (const el of own) for (const g of glyphs) expect(el.textContent).not.toContain(g)
    expect(document.querySelector('[data-art="ladybug"]')).toBeTruthy()
    expect(document.querySelector('[data-art="gate"]')).toBeTruthy()
    expect(document.body.innerHTML).not.toMatch(/#22d3ee|#ff4d6d|#b06bff/i)
  })

  it('레벨 선택은 글자 16px·누르는 높이 44px(text-base·min-h-11)', () => {
    render(<GameUnblock storageKey={KEY} />)
    const sel = screen.getByTestId('level-select')
    expect(sel.className).toContain('text-base')
    expect(sel.className).toContain('min-h-11')
  })
})
