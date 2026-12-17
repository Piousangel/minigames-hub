import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useGameSound } from './useGameSound'

// 카드 771: warm()(카드 767) = 첫 탭 전에 AudioContext를 미리 만든다 — opt-in, 소리 없음, 음소거면 안 만듦.
// 미리 만든 컨텍스트가 마운트마다 쌓이지 않게 언마운트 때 닫는다. play()는 예전 그대로(없으면 그때 만들고 소리를 낸다).
let ctxs: FakeCtx[] = []
class FakeCtx {
  state = 'suspended'
  currentTime = 0
  destination = {}
  oscillators = 0
  closes = 0
  constructor() {
    ctxs.push(this)
  }
  resume() {
    this.state = 'running'
    return Promise.resolve()
  }
  close() {
    this.closes++
    this.state = 'closed'
    return Promise.resolve()
  }
  createGain() {
    return { gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (n: unknown) => n }
  }
  createOscillator() {
    this.oscillators++
    return { type: 'sine', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (n: unknown) => n, start() {}, stop() {} }
  }
}

describe('useGameSound warm·언마운트 정리 (카드 771)', () => {
  const real = (window as unknown as { AudioContext?: unknown }).AudioContext
  beforeEach(() => {
    ctxs = []
    localStorage.clear()
    ;(window as unknown as { AudioContext: unknown }).AudioContext = FakeCtx
  })
  afterEach(() => {
    ;(window as unknown as { AudioContext?: unknown }).AudioContext = real
  })

  it('warm은 소리 없이 컨텍스트를 한 번만 만들고, 이후 play는 새로 만들지 않고 그 컨텍스트로 소리를 낸다', () => {
    const { result } = renderHook(() => useGameSound())
    act(() => result.current.warm())
    act(() => result.current.warm())
    expect(ctxs.length).toBe(1)
    expect(ctxs[0].oscillators).toBe(0)
    act(() => result.current.play('move'))
    expect(ctxs.length).toBe(1)
    expect(ctxs[0].oscillators).toBeGreaterThan(0)
  })

  it('warm을 부르지 않으면 예전처럼 첫 play에서 만든다', () => {
    const { result } = renderHook(() => useGameSound())
    expect(ctxs.length).toBe(0)
    act(() => result.current.play('move'))
    expect(ctxs.length).toBe(1)
  })

  it('warm({ resume: false })는 사용자 입력이 있었어도 만들기만 하고 깨우지 않는다(쉬는 틈 경로) — 첫 play가 깨워 소리를 낸다', () => {
    Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { hasBeenActive: true } })
    try {
      const { result } = renderHook(() => useGameSound())
      act(() => result.current.warm({ resume: false }))
      expect(ctxs).toHaveLength(1)
      expect(ctxs[0].state).toBe('suspended')
      act(() => result.current.warm())
      expect(ctxs[0].state).toBe('running')
      act(() => result.current.play('move'))
      expect(ctxs).toHaveLength(1)
      expect(ctxs[0].oscillators).toBeGreaterThan(0)
    } finally {
      delete (navigator as unknown as { userActivation?: unknown }).userActivation
    }
  })

  it('음소거면 warm은 아무것도 만들지 않는다', () => {
    localStorage.setItem('minigames:muted', '1')
    const { result } = renderHook(() => useGameSound())
    act(() => result.current.warm())
    expect(ctxs.length).toBe(0)
  })

  it('마운트 → warm → 언마운트면 그 컨텍스트를 닫고, 다시 마운트하면 새 컨텍스트로 소리가 난다', () => {
    const first = renderHook(() => useGameSound())
    act(() => first.result.current.warm())
    first.unmount()
    expect(ctxs.map((c) => c.closes)).toEqual([1])
    const second = renderHook(() => useGameSound())
    act(() => second.result.current.play('move'))
    expect(ctxs.length).toBe(2)
    expect(ctxs[1].oscillators).toBeGreaterThan(0)
    expect(ctxs[1].closes).toBe(0)
    second.unmount()
    expect(ctxs.map((c) => c.closes)).toEqual([1, 1])
  })

  it('close가 없거나 던지는 컨텍스트여도 언마운트는 오류 없이 끝나고, 다시 마운트하면 새로 만든다', () => {
    for (const bad of [undefined, () => { throw new Error('closed') }]) {
      ctxs = []
      const { result, unmount } = renderHook(() => useGameSound())
      act(() => result.current.warm())
      ;(ctxs[0] as unknown as { close: unknown }).close = bad
      expect(() => unmount()).not.toThrow()
      const again = renderHook(() => useGameSound())
      act(() => again.result.current.play('move'))
      expect(ctxs.length).toBe(2)
      again.unmount()
    }
  })

  it('컨텍스트를 만든 적 없이 언마운트하면 아무것도 만들거나 닫지 않는다(예전 그대로)', () => {
    const { unmount } = renderHook(() => useGameSound())
    unmount()
    expect(ctxs.length).toBe(0)
  })
})
