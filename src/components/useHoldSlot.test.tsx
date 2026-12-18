import { act, render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOLD_MAX_MS, useHoldSlot } from './useHoldSlot'

/** jsdom엔 레이아웃이 없다 — 요소 위치·높이를 data-top·data-h로 준다(없으면 크기 0 — <style>처럼 그려지지 않는 요소) */
function stubRects() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const h = Number(this.getAttribute('data-h') ?? 0)
    const top = Number(this.getAttribute('data-top') ?? 0)
    const width = h ? 300 : 0
    return { top, bottom: top + h, height: h, left: 0, right: width, width, x: 0, y: top, toJSON: () => ({}) } as DOMRect
  })
}

/** 판 칸 + 안에 로딩 자리(600px) 또는 게임(높이 h) */
function Slot({ game }: { game: number | null }) {
  const ref = useRef<HTMLDivElement>(null)
  useHoldSlot(ref)
  return (
    <div ref={ref} data-testid="slot">
      {game === null ? <div key="box" data-game-loading data-h="600" /> : <div key="game" data-h={game} />}
    </div>
  )
}

const flushMicrotasks = () => act(async () => {})

describe('useHoldSlot — 판이 붙는 순간 자리 지키기(카드 807)', () => {
  beforeEach(() => {
    stubRects()
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('게임이 빈 판(80px)으로 먼저 붙으면 자리 높이를 걸어 두고, 판이 자라면 바로 푼다', async () => {
    const { getByTestId, rerender } = render(<Slot game={null} />)
    const slot = getByTestId('slot')
    rerender(<Slot game={80} />)
    await flushMicrotasks()
    expect(slot.style.minHeight).toBe('600px')
    rerender(<Slot game={590} />)
    act(() => {
      vi.advanceTimersToNextFrame()
    })
    expect(slot.style.minHeight).toBe('')
  })

  it('첫 상태 전 화면이 자리보다 크면(Mastermind 빈 판) 넘치는 부분을 잘라 칸 높이를 지키고, 판이 자리에 서면 푼다', async () => {
    const { getByTestId, rerender } = render(<Slot game={null} />)
    const slot = getByTestId('slot')
    rerender(<Slot game={780} />)
    await flushMicrotasks()
    expect(slot.style.minHeight).toBe('600px')
    expect(slot.style.maxHeight).toBe('624px')
    expect(slot.style.overflow).toBe('clip')
    rerender(<Slot game={610} />)
    act(() => {
      vi.advanceTimersToNextFrame()
    })
    expect(slot.style.maxHeight).toBe('')
    expect(slot.style.overflow).toBe('')
  })

  it('처음부터 다 그려진 게임은 거는 즉시 풀린다(그리기 전)', async () => {
    const { getByTestId, rerender } = render(<Slot game={null} />)
    rerender(<Slot game={600} />)
    await flushMicrotasks()
    expect(getByTestId('slot').style.minHeight).toBe('')
  })

  for (const h of [300, 900]) {
    it(`판이 끝내 자리 높이에 맞지 않으면(${h}px) 0.6초 뒤엔 푼다 — 판 아래 빈 띠·잘린 판이 남지 않는다`, async () => {
      const { getByTestId, rerender } = render(<Slot game={null} />)
      rerender(<Slot game={h} />)
      await flushMicrotasks()
      expect(getByTestId('slot').style.minHeight).toBe('600px')
      act(() => {
        vi.advanceTimersByTime(HOLD_MAX_MS - 100)
      })
      expect(getByTestId('slot').style.minHeight).toBe('600px')
      act(() => {
        vi.advanceTimersByTime(200)
      })
      expect(getByTestId('slot').style.minHeight).toBe('')
      expect(getByTestId('slot').style.overflow).toBe('')
    })
  }

  it('그려지지 않는 첫 자식(<style>)은 판 높이에서 뺀다 — 판이 덜 자랐는데 풀지 않는다', async () => {
    function WithStyle({ h }: { h: number | null }) {
      const ref = useRef<HTMLDivElement>(null)
      useHoldSlot(ref)
      return (
        <div ref={ref} data-testid="slot">
          {h === null ? (
            <div key="box" data-game-loading data-h="600" />
          ) : (
            <>
              <style key="style">{'.x{}'}</style>
              <div key="game" data-top="200" data-h={h} />
            </>
          )}
        </div>
      )
    }
    const { getByTestId, rerender } = render(<WithStyle h={null} />)
    rerender(<WithStyle h={400} />)
    await flushMicrotasks()
    // 첫 자식 위(0)부터 재면 600 → '다 자람'으로 풀렸을 것. 그려진 자식만 재면 400 → 그대로 건다
    expect(getByTestId('slot').style.minHeight).toBe('600px')
  })

  it('로딩 자리가 없으면(뿅 착지 첫 판 그림 등) 아무것도 걸지 않는다', async () => {
    function NoBox({ h }: { h: number }) {
      const ref = useRef<HTMLDivElement>(null)
      useHoldSlot(ref)
      return (
        <div ref={ref} data-testid="slot">
          <div data-h={h} />
        </div>
      )
    }
    const { getByTestId, rerender } = render(<NoBox h={600} />)
    rerender(<NoBox h={80} />)
    await flushMicrotasks()
    expect(getByTestId('slot').style.minHeight).toBe('')
  })
})
