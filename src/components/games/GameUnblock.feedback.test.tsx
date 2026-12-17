import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))

import { GameUnblock, RUBBER_MAX_PX, SEL_RING, rubberOffset } from './GameUnblock'
import { RESULT_ARM_MS, RESULT_DELAY_MS } from './unblockFeel'

// #364 막힘 피드백·손 레벨 결과 CTA 위계.
// 레벨 1 'First Steps': X(목표) row 2 col 0–1 가로, A col 3 row 2–3 세로. X는 오른쪽 1칸만, 왼쪽 0칸.
const KEY = 'best:unblock'
const PROGRESS = 'unblock:progress'
const CELL = 60 // 판 폭 360px 가정(jsdom은 레이아웃이 없어 getBoundingClientRect를 고정)

const block = (id: string) =>
  (id === 'X' ? screen.getByTestId('target-block') : document.querySelector(`[data-block="${id}"]`)) as HTMLElement
const off = (el: HTMLElement) => el.style.getPropertyValue('--ub-off')
const moves = () => screen.getByTestId('moves').textContent?.replace(/\D/g, '')

function drag(id: string, dx: number, dy: number, end: 'up' | 'cancel' = 'up') {
  const el = block(id)
  fireEvent.pointerDown(el, { clientX: 100, clientY: 100, pointerId: 1 })
  fireEvent.pointerMove(el, { clientX: 100 + dx, clientY: 100 + dy, pointerId: 1 })
  const during = off(el)
  if (end === 'up') fireEvent.pointerUp(el, { pointerId: 1 })
  else fireEvent.pointerCancel(el, { pointerId: 1 })
  return during
}

function tap(id: string, row: number, col: number) {
  const el = block(id)
  fireEvent.pointerDown(el, { clientX: 0, clientY: 0, pointerId: 2 })
  fireEvent.pointerUp(el, { pointerId: 2 })
  fireEvent.click(screen.getByLabelText(`Cell row ${row} column ${col}`))
}

// 결과 창(카드 769: 판 위 보상 뒤 RESULT_DELAY_MS) + 버튼이 입력을 받기까지(RESULT_ARM_MS)
const settle = () =>
  act(() => {
    vi.advanceTimersByTime(RESULT_DELAY_MS + RESULT_ARM_MS)
  })

describe('GameUnblock 막힘 피드백 (#364)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: CELL * 6, height: CELL * 6, top: 0, left: 0, right: CELL * 6, bottom: CELL * 6, x: 0, y: 0, toJSON: () => ({}),
    } as DOMRect)
  })
  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('고무줄: 합법 범위 안은 그대로, 밖은 0.3배·최대 10px', () => {
    expect(rubberOffset(30, -60, 60)).toBe(30)
    expect(rubberOffset(70, -60, 60)).toBe(63)
    expect(rubberOffset(500, -60, 60)).toBe(60 + RUBBER_MAX_PX)
    expect(rubberOffset(-20, 0, 60)).toBe(-6)
    expect(rubberOffset(-999, 0, 0)).toBe(-RUBBER_MAX_PX)
  })

  it('오답 검사: 막힌 드래그 후 moves 그대로 + 블록 원위치(오프셋 0)', () => {
    render(<GameUnblock storageKey={KEY} />)
    const x = block('X')
    const left0 = x.style.left
    const during = drag('X', -200, 0) // 왼쪽은 벽 — 0칸
    expect(during).toBe(`-${RUBBER_MAX_PX}px`) // 끄는 동안 최대 10px만 따라온다
    expect(moves()).toBe('0')
    expect(off(x)).toBe('0px')
    expect(x.style.left).toBe(left0)
    // React가 쓰는 transform 문자열은 고정 — 오프셋은 CSS 변수로만
    expect(x.style.transform).toBe('translateX(var(--ub-off, 0px))')
  })

  it('한계를 넘겨 끌어도 합법 칸까지만 확정: X를 오른쪽 5칸 끌면 1칸(=A 앞) 이동, 오프셋 0', () => {
    render(<GameUnblock storageKey={KEY} />)
    const during = drag('X', CELL * 5, 0)
    expect(during).toBe(`${CELL + RUBBER_MAX_PX}px`)
    expect(moves()).toBe('1')
    expect(block('X').style.left).toBe(`${(1 / 6) * 100}%`)
    expect(off(block('X'))).toBe('0px')
  })

  it('pointercancel(스크롤 시작)이면 수 증가 0·원위치', () => {
    render(<GameUnblock storageKey={KEY} />)
    drag('A', 0, CELL * 2, 'cancel')
    expect(moves()).toBe('0')
    expect(off(block('A'))).toBe('0px')
  })

  it('끄는 중 커서 grabbing, 놓으면 grab', () => {
    render(<GameUnblock storageKey={KEY} />)
    const a = block('A')
    fireEvent.pointerDown(a, { clientX: 0, clientY: 0, pointerId: 1 })
    expect(a.style.cursor).toBe('grabbing')
    fireEvent.pointerUp(a, { pointerId: 1 })
    expect(a.style.cursor).toBe('grab')
  })

  it('탭 목적지가 막히면 4px bump 뒤 120ms에 0, 수 그대로', () => {
    render(<GameUnblock storageKey={KEY} />)
    tap('X', 3, 3) // X 오른쪽 1칸
    expect(moves()).toBe('1')
    tap('X', 3, 6) // A에 막힘
    expect(moves()).toBe('1')
    expect(off(block('X'))).toBe('4px')
    act(() => {
      vi.advanceTimersByTime(120)
    })
    expect(off(block('X'))).toBe('0px')
  })

  it('bump 직후(120ms 안) 판을 다시 놓아도 오프셋이 남지 않는다 — Reset·레벨 바꾸기 (#552 리뷰)', () => {
    render(<GameUnblock storageKey={KEY} />)
    tap('X', 3, 3)
    tap('X', 3, 6) // bump +4px
    expect(off(block('X'))).toBe('4px')
    act(() => {
      vi.advanceTimersByTime(30)
    })
    fireEvent.click(screen.getByText('Reset')) // clearTimers → 복귀 타이머가 지워져도
    act(() => {
      vi.advanceTimersByTime(400)
    })
    expect(off(block('X')) || '0px').toBe('0px')
    expect(moves()).toBe('0')
    // 레벨 바꾸기도 같은 경로(openLevel) — 같은 글자 조각 DOM이 재사용돼도 0
    tap('X', 3, 3)
    tap('X', 3, 6)
    fireEvent.change(screen.getByTestId('level-select'), { target: { value: '1' } })
    act(() => {
      vi.advanceTimersByTime(400)
    })
    for (const el of document.querySelectorAll<HTMLElement>('[data-block]')) expect(off(el) || '0px').toBe('0px')
  })

  it('움직임 줄이기면 bump 0(transition none)', () => {
    const mm = window.matchMedia
    window.matchMedia = ((q: string) => ({ ...mm(q), matches: true })) as typeof window.matchMedia
    try {
      render(<GameUnblock storageKey={KEY} />)
      tap('X', 3, 3)
      tap('X', 3, 6)
      expect(off(block('X')) || '0px').toBe('0px')
      expect(block('X').style.transition).toBe('none')
    } finally {
      window.matchMedia = mm
    }
  })

  it('고른 조각 = 3px 크림 링 + 2px 잉크 바깥선', () => {
    render(<GameUnblock storageKey={KEY} />)
    tap('A', 1, 1) // A 고르고 판 밖 줄을 탭 → 내려놓음
    const a = block('A')
    fireEvent.pointerDown(a, { clientX: 0, clientY: 0, pointerId: 1 })
    fireEvent.pointerUp(a, { pointerId: 1 })
    const ring = a.querySelector('[data-selected]') as HTMLElement
    expect(ring).toBeTruthy()
    expect(ring.style.boxShadow).toContain('3px')
    expect(ring.style.boxShadow).toContain('5px')
    expect(ring.style.boxShadow.toLowerCase()).toMatch(new RegExp(`${SEL_RING.slice(1)}|255, 243, 220`))
  })
})

describe('GameUnblock 손 레벨 결과 CTA 위계 (#364)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  /** par 2 판을 최단(2수)으로 */
  const solvePerfect = () => {
    tap('A', 5, 4)
    tap('X', 3, 6)
    settle()
  }
  /** 3수(꽃 2송이): X 오른쪽 1 → A 아래 1 → X 끝까지 */
  const solveIn3 = () => {
    tap('X', 3, 3)
    tap('A', 5, 4)
    tap('X', 3, 6)
    settle()
  }

  it('오답 검사: 꽃 3 결과에서 level-retry 0개, 주 CTA는 Next level 하나', () => {
    render(<GameUnblock storageKey={KEY} />)
    solvePerfect()
    expect(screen.getByTestId('bloom-rating').getAttribute('data-rating')).toBe('3')
    expect(screen.queryAllByTestId('level-retry')).toHaveLength(0)
    expect(screen.getAllByTestId('next-level')).toHaveLength(1)
  })

  it('꽃 <3이면 Try for 3 flowers(ghost) — 누르면 같은 판 0수, 저장 그대로', () => {
    render(<GameUnblock storageKey={KEY} />)
    solveIn3()
    expect(screen.getByTestId('bloom-rating').getAttribute('data-rating')).toBe('2')
    const retry = screen.getByTestId('level-retry')
    expect(retry.className).toContain('bg-surface') // ghost
    expect(screen.getByTestId('next-level').className).toContain('bg-accent') // 채움색은 Next level만
    const saved = localStorage.getItem(PROGRESS)
    fireEvent.click(retry)
    expect(screen.queryByTestId('game-over')).toBeNull()
    expect(moves()).toBe('0')
    expect((screen.getByTestId('level-select') as HTMLSelectElement).value).toBe('0')
    expect(localStorage.getItem(PROGRESS)).toBe(saved)
  })

  it("보조 'Today’s garden': 깬 판 ≥3 그리고 오늘 기록 없음일 때만", () => {
    localStorage.setItem(PROGRESS, '{"best":{"1":2,"2":4},"cur":0}')
    localStorage.setItem(KEY, '2')
    const { unmount } = render(<GameUnblock storageKey={KEY} />)
    solvePerfect() // 3판째
    const daily = screen.getByTestId('level-daily')
    expect(daily.className).toContain('bg-surface')
    fireEvent.click(daily)
    expect(screen.getByTestId('unblock-board').getAttribute('data-mode')).toBe('daily')
    unmount()
  })

  it('깬 판이 2개뿐이면 보조 버튼 없음', () => {
    localStorage.setItem(PROGRESS, '{"best":{"1":2},"cur":0}')
    render(<GameUnblock storageKey={KEY} />)
    solvePerfect()
    expect(screen.queryByTestId('level-daily')).toBeNull()
  })

  it('오늘 정원을 이미 풀었으면 보조 버튼 없음', () => {
    const today = new Date().toISOString().slice(0, 10)
    localStorage.setItem(PROGRESS, '{"best":{"1":2,"2":4},"cur":0}')
    localStorage.setItem(`${KEY}:daily`, JSON.stringify({ date: today, moves: 9 }))
    render(<GameUnblock storageKey={KEY} />)
    solvePerfect()
    expect(screen.queryByTestId('level-daily')).toBeNull()
  })
})
