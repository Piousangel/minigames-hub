import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { RESULT_ARM_MS, armGuard, useEndReveal } from './endReveal'

// 카드 796~800: 결과 창 지연 훅 — 끝 장면 뒤에만 보이고, 재시작·화면 전환이면 예약을 버리고, 뜬 직후 누름은 삼킨다.

describe('useEndReveal', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('끝 키가 생기면 delay 뒤 shown, 그 뒤 RESULT_ARM_MS에 armed', () => {
    const { result, rerender } = renderHook(({ k }) => useEndReveal(k, 700), { initialProps: { k: null as string | null } })
    expect(result.current).toEqual({ shown: false, armed: false })
    rerender({ k: 'over:1' })
    expect(result.current.shown).toBe(false)
    act(() => void vi.advanceTimersByTime(699))
    expect(result.current.shown).toBe(false)
    act(() => void vi.advanceTimersByTime(1))
    expect(result.current).toEqual({ shown: true, armed: false })
    act(() => void vi.advanceTimersByTime(RESULT_ARM_MS))
    expect(result.current).toEqual({ shown: true, armed: true })
  })

  it('지연 중 재시작(키 null)이면 예약을 버린다 — 새 판 위에 지난 결과 창이 뜨지 않는다', () => {
    const { result, rerender } = renderHook(({ k }) => useEndReveal(k, 700), { initialProps: { k: 'over:1' as string | null } })
    act(() => void vi.advanceTimersByTime(400))
    rerender({ k: null })
    act(() => void vi.advanceTimersByTime(2000))
    expect(result.current).toEqual({ shown: false, armed: false })
  })

  it('같은 키가 다시 와도(같은 시드 재시작 → 또 끝) 지연부터 다시 센다', () => {
    const { result, rerender } = renderHook(({ k }) => useEndReveal(k, 700), { initialProps: { k: 'over:1' as string | null } })
    act(() => void vi.advanceTimersByTime(1000))
    expect(result.current.armed).toBe(true)
    rerender({ k: null })
    rerender({ k: 'over:1' })
    expect(result.current.shown).toBe(false)
    act(() => void vi.advanceTimersByTime(700))
    expect(result.current).toEqual({ shown: true, armed: false })
  })

  it('다른 판으로 바뀌면(모드 전환) 지난 키의 shown을 넘겨받지 않는다', () => {
    const { result, rerender } = renderHook(({ k }) => useEndReveal(k, 700), { initialProps: { k: 'classic:over:1' as string | null } })
    act(() => void vi.advanceTimersByTime(1000))
    expect(result.current.shown).toBe(true)
    rerender({ k: 'daily:over:2' })
    expect(result.current.shown).toBe(false)
  })
})

describe('armGuard', () => {
  it('잠긴 동안 누름·클릭을 삼키고, 풀리면 그대로 통과시킨다', () => {
    const onClick = vi.fn()
    const { rerender } = render(
      <div {...armGuard(false)}>
        <button onClick={onClick}>Play again</button>
      </div>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    expect(onClick).not.toHaveBeenCalled()
    rerender(
      <div {...armGuard(true)}>
        <button onClick={onClick}>Play again</button>
      </div>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('잠긴 동안 누르고 풀린 뒤 뗀 탭의 클릭도 삼킨다 — 그다음 새 탭은 통과', () => {
    const onClick = vi.fn()
    const view = (armed: boolean) => (
      <div {...armGuard(armed)}>
        <button onClick={onClick}>Play again</button>
      </div>
    )
    const { rerender } = render(view(false))
    const button = () => screen.getByRole('button', { name: 'Play again' })
    fireEvent.pointerDown(button())
    rerender(view(true))
    fireEvent.pointerUp(button())
    fireEvent.click(button())
    expect(onClick).not.toHaveBeenCalled()
    fireEvent.pointerDown(button())
    fireEvent.pointerUp(button())
    fireEvent.click(button())
    expect(onClick).toHaveBeenCalledTimes(1)
    // 키보드 클릭(누름 없음)도 통과
    fireEvent.click(button())
    expect(onClick).toHaveBeenCalledTimes(2)
  })
})
