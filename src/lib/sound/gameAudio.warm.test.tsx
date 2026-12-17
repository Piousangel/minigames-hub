import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { closeAudioContext, useIdleWarm, type WarmOptions } from './audioContext'
import { useDropAudio } from './useDropAudio'
import { useFenceAudio } from './useFenceAudio'
import { useGameSound } from './useGameSound'
import { usePlopAudio } from './usePlopAudio'
import { useSlimeAudio } from './useSlimeAudio'

// 게임 전용 소리 훅의 warm()(카드 760·767·769·771): 첫 누름 전에 쉬는 틈에서 AudioContext를 미리 만든다 — opt-in, 소리 없음,
// 음소거면 안 만듦, 사용자 입력 전이면 suspended 그대로(쉬는 틈 경로 resume: false는 입력이 있었어도 깨우지 않고, 활성화된 문서에서
// 만들자마자 running인 컨텍스트는 멈춰 둔다).
// 소리는 예전처럼 unlock(첫 입력) 뒤에만 나고, 탭 복귀 깨우기도 unlock 뒤에만, 언마운트 때 닫는다.
// 깨우기(unlock·play·입력 안의 warm())는 resumeIfActivated 하나로 — 활성화 전이면 부르지 않고, 쉬는 틈 suspend가 끝나기 전(상태 running)이어도 부른다.

let ctxs: FakeCtx[] = []
class FakeCtx {
  static startState: 'running' | 'suspended' = 'suspended'
  state: string = FakeCtx.startState
  currentTime = 0
  sampleRate = 8000
  destination = {}
  /** 소리 노드(발진기·소음 버퍼)를 start한 수 */
  sounds = 0
  resumes = 0
  suspends = 0
  closes = 0
  constructor() {
    ctxs.push(this)
  }
  resume() {
    this.resumes++
    this.state = 'running'
    return Promise.resolve()
  }
  suspend() {
    this.suspends++
    this.state = 'suspended'
    return Promise.resolve()
  }
  close() {
    this.closes++
    this.state = 'closed'
    return Promise.resolve()
  }
  private param() {
    return { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} }
  }
  createGain() {
    return { gain: this.param(), connect: (n: unknown) => n }
  }
  createOscillator() {
    return { type: 'sine', frequency: this.param(), connect: (n: unknown) => n, start: () => void this.sounds++, stop() {} }
  }
  createBuffer(_c: number, n: number) {
    return { getChannelData: () => new Float32Array(n) }
  }
  createBufferSource() {
    return { buffer: null, connect: (n: unknown) => n, start: () => void this.sounds++ }
  }
  createBiquadFilter() {
    return { type: 'bandpass', frequency: this.param(), Q: this.param(), connect: (n: unknown) => n }
  }
}

type Hook = { warm: (opts?: WarmOptions) => void; unlock: () => void; play: () => void }
/** 네 훅을 같은 모양으로 — unlock·play 인자만 다르다(소리 이름은 각 훅의 짧은 효과음 하나). */
const HOOKS: { name: string; use: (muted: boolean) => Hook }[] = [
  {
    name: 'useSlimeAudio',
    use: (muted) => {
      const h = useSlimeAudio(muted)
      return { warm: h.warm, unlock: () => void h.unlock(), play: () => h.play('draw') }
    },
  },
  {
    name: 'usePlopAudio',
    use: (muted) => {
      const h = usePlopAudio(muted)
      return { warm: h.warm, unlock: () => h.unlock(0), play: () => h.play('launch') }
    },
  },
  {
    name: 'useDropAudio',
    use: (muted) => {
      const h = useDropAudio(muted)
      return { warm: h.warm, unlock: h.unlock, play: () => h.play('launch') }
    },
  },
  {
    name: 'useFenceAudio',
    use: (muted) => {
      const h = useFenceAudio(muted)
      return { warm: h.warm, unlock: h.unlock, play: () => h.play('hop') }
    },
  },
]

const realCtor = (window as unknown as { AudioContext?: unknown }).AudioContext
beforeEach(() => {
  ctxs = []
  FakeCtx.startState = 'suspended'
  ;(window as unknown as { AudioContext: unknown }).AudioContext = FakeCtx
})
afterEach(() => {
  ;(window as unknown as { AudioContext?: unknown }).AudioContext = realCtor
  delete (navigator as unknown as { userActivation?: unknown }).userActivation
  delete (document as unknown as { hidden?: boolean }).hidden
  vi.useRealTimers()
})
const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
}

describe.each(HOOKS)('$name warm·unlock·정리', ({ use }) => {
  it('warm은 소리 없이 컨텍스트를 한 번만 만들고, 이후 첫 입력(unlock)·play는 새로 만들지 않고 그 컨텍스트로 소리를 낸다', () => {
    const { result } = renderHook(() => use(false))
    act(() => result.current.warm())
    act(() => result.current.warm())
    expect(ctxs).toHaveLength(1)
    expect(ctxs[0].sounds).toBe(0)
    act(() => result.current.unlock())
    act(() => result.current.play())
    expect(ctxs).toHaveLength(1)
    expect(ctxs[0].sounds).toBeGreaterThan(0)
  })

  it('warm으로 미리 만들어도 첫 입력(unlock) 전에는 play가 소리를 내지 않는다(예전과 같은 시점)', () => {
    const { result } = renderHook(() => use(false))
    act(() => result.current.warm())
    act(() => result.current.play())
    expect(ctxs[0].sounds).toBe(0)
    act(() => result.current.unlock())
    act(() => result.current.play())
    expect(ctxs[0].sounds).toBeGreaterThan(0)
  })

  it('warm을 부르지 않으면 예전처럼 첫 입력(unlock)에서 한 번 만들고 소리를 낸다', () => {
    const { result } = renderHook(() => use(false))
    act(() => result.current.play())
    expect(ctxs).toHaveLength(0)
    act(() => result.current.unlock())
    act(() => result.current.play())
    expect(ctxs).toHaveLength(1)
    expect(ctxs[0].sounds).toBeGreaterThan(0)
  })

  it('음소거면 warm은 아무것도 만들지 않는다', () => {
    const { result } = renderHook(() => use(true))
    act(() => result.current.warm())
    expect(ctxs).toHaveLength(0)
  })

  it('사용자 입력 전이면 warm은 suspended로 두고(resume 0), 입력이 있었으면 깨운다', () => {
    const ua = { hasBeenActive: false }
    Object.defineProperty(navigator, 'userActivation', { configurable: true, value: ua })
    const { result } = renderHook(() => use(false))
    act(() => result.current.warm())
    expect(ctxs[0].state).toBe('suspended')
    expect(ctxs[0].resumes).toBe(0)
    ua.hasBeenActive = true
    act(() => result.current.warm())
    expect(ctxs).toHaveLength(1)
    expect(ctxs[0].state).toBe('running')
  })

  it('쉬는 틈 경로(resume: false)는 사용자 입력이 있었어도 깨우지 않는다 — 링크로 들어온 페이지에서 첫 누름 전 오디오가 돌지 않게', () => {
    Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { hasBeenActive: true } })
    const { result } = renderHook(() => use(false))
    act(() => result.current.warm({ resume: false }))
    expect(ctxs).toHaveLength(1)
    expect(ctxs[0].state).toBe('suspended')
    expect(ctxs[0].resumes).toBe(0)
    act(() => result.current.unlock())
    expect(ctxs).toHaveLength(1)
    expect(ctxs[0].state).toBe('running')
  })

  it('활성화된 문서에서 만들자마자 running인 컨텍스트(Chrome)는 쉬는 틈 warm이 멈춰 두고, 첫 입력(unlock)이 깨운다', () => {
    FakeCtx.startState = 'running'
    const { result } = renderHook(() => use(false))
    act(() => result.current.warm({ resume: false }))
    expect(ctxs).toHaveLength(1)
    expect(ctxs[0].suspends).toBe(1)
    expect(ctxs[0].state).toBe('suspended')
    act(() => result.current.unlock())
    act(() => result.current.play())
    expect(ctxs).toHaveLength(1)
    expect(ctxs[0].state).toBe('running')
    expect(ctxs[0].sounds).toBeGreaterThan(0)
  })

  it('이미 있던 컨텍스트(첫 입력 뒤)는 쉬는 틈 warm이 다시 와도(음소거 해제 등) 멈추지 않는다', () => {
    FakeCtx.startState = 'running'
    const { result } = renderHook(() => use(false))
    act(() => result.current.unlock())
    act(() => result.current.warm({ resume: false }))
    expect(ctxs).toHaveLength(1)
    expect(ctxs[0].suspends).toBe(0)
    expect(ctxs[0].state).toBe('running')
  })

  it('쉬는 틈 suspend가 끝나기 전(상태가 아직 running)에 첫 입력이 와도 unlock은 resume을 부른다', () => {
    FakeCtx.startState = 'running'
    const { result } = renderHook(() => use(false))
    act(() => result.current.warm({ resume: false }))
    ctxs[0].state = 'running' // suspend()가 아직 끝나지 않은 순간
    act(() => result.current.unlock())
    expect(ctxs[0].resumes).toBe(1)
  })

  it('warm만 한 컨텍스트는 탭이 돌아와도 깨우지 않고, 첫 입력(unlock) 뒤에는 예전처럼 숨기면 멈추고 돌아오면 깨운다', () => {
    const { result } = renderHook(() => use(false))
    act(() => result.current.warm({ resume: false }))
    setHidden(true)
    setHidden(false)
    expect(ctxs[0].resumes).toBe(0)
    expect(ctxs[0].state).toBe('suspended')
    act(() => result.current.unlock())
    expect(ctxs[0].state).toBe('running')
    setHidden(true)
    expect(ctxs[0].state).toBe('suspended')
    setHidden(false)
    expect(ctxs[0].state).toBe('running')
  })

  it('마운트 → warm → 언마운트면 그 컨텍스트를 닫고, 다시 마운트하면 새 컨텍스트로 소리가 난다', () => {
    const first = renderHook(() => use(false))
    act(() => first.result.current.warm())
    first.unmount()
    expect(ctxs.map((c) => c.closes)).toEqual([1])
    const second = renderHook(() => use(false))
    act(() => second.result.current.unlock())
    act(() => second.result.current.play())
    expect(ctxs).toHaveLength(2)
    expect(ctxs[1].sounds).toBeGreaterThan(0)
    expect(ctxs[1].closes).toBe(0)
    second.unmount()
    expect(ctxs.map((c) => c.closes)).toEqual([1, 1])
  })

  it('close가 없거나 던지는 가짜 컨텍스트여도 언마운트는 오류 없이 끝나고, 다시 마운트하면 새로 만든다', () => {
    for (const bad of [undefined, () => { throw new Error('closed') }]) {
      ctxs = []
      const { result, unmount } = renderHook(() => use(false))
      act(() => result.current.warm())
      ;(ctxs[0] as unknown as { close: unknown }).close = bad
      expect(() => unmount()).not.toThrow()
      const again = renderHook(() => use(false))
      act(() => again.result.current.warm())
      expect(ctxs).toHaveLength(2)
      again.unmount()
    }
  })

  it('컨텍스트를 만든 적 없이 언마운트하면 아무것도 만들거나 닫지 않는다', () => {
    const { unmount } = renderHook(() => use(false))
    unmount()
    expect(ctxs).toHaveLength(0)
  })
})

/** play 경로에 깨우기가 있는 훅. useGameSound는 unlock이 없다(첫 play·입력 안의 warm()이 첫 입력). Slime play는 깨우지 않는다 — 깨우기는 누를 때마다 부르는 unlock 몫. */
const PLAY_WAKERS: { name: string; use: () => { warm: (opts?: WarmOptions) => void; first: () => void; play: () => void } }[] = [
  {
    name: 'useGameSound',
    use: () => {
      const h = useGameSound()
      return { warm: h.warm, first: () => {}, play: () => h.play('move') }
    },
  },
  ...HOOKS.filter((h) => h.name !== 'useSlimeAudio').map(({ name, use }) => ({
    name,
    use: () => {
      const h = use(false)
      return { warm: h.warm, first: h.unlock, play: h.play }
    },
  })),
]

describe.each(PLAY_WAKERS)('$name 첫 입력 경합: play도 resumeIfActivated로 깨운다', ({ use }) => {
  it('쉬는 틈 suspend가 끝나기 전(상태가 아직 running)에 play가 와도 resume을 불러 첫 소리가 묻히지 않는다', () => {
    FakeCtx.startState = 'running'
    Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { hasBeenActive: true } })
    const { result } = renderHook(() => use())
    act(() => result.current.warm({ resume: false }))
    expect(ctxs[0].suspends).toBe(1)
    act(() => result.current.first())
    ctxs[0].state = 'running' // suspend()가 아직 끝나지 않은 순간 — state만 보고 건너뛰면 그 뒤에 멈춘다
    const resumes = ctxs[0].resumes
    act(() => result.current.play())
    expect(ctxs[0].resumes).toBe(resumes + 1)
    expect(ctxs[0].sounds).toBeGreaterThan(0)
    expect(ctxs).toHaveLength(1)
  })
})

describe.each(HOOKS)('$name 활성화 전 unlock', ({ use }) => {
  it('사용자 활성화 전(터치 pointerdown)의 unlock은 막힐 resume을 부르지 않고(자동재생 경고 0), 활성화 뒤 누르면 깨운다', () => {
    const ua = { hasBeenActive: false }
    Object.defineProperty(navigator, 'userActivation', { configurable: true, value: ua })
    const { result } = renderHook(() => use(false))
    act(() => result.current.unlock())
    expect(ctxs).toHaveLength(1)
    expect(ctxs[0].resumes).toBe(0)
    expect(ctxs[0].state).toBe('suspended')
    ua.hasBeenActive = true
    act(() => result.current.unlock())
    expect(ctxs).toHaveLength(1)
    expect(ctxs[0].resumes).toBe(1)
    expect(ctxs[0].state).toBe('running')
  })
})

describe('useGameSound 활성화 전 play', () => {
  it('사용자 활성화 전 play는 막힐 resume을 부르지 않고(자동재생 경고 0), 활성화 뒤 play가 깨운다', () => {
    const ua = { hasBeenActive: false }
    Object.defineProperty(navigator, 'userActivation', { configurable: true, value: ua })
    const { result } = renderHook(() => useGameSound())
    act(() => result.current.play('move'))
    expect(ctxs).toHaveLength(1)
    expect(ctxs[0].resumes).toBe(0)
    expect(ctxs[0].state).toBe('suspended')
    ua.hasBeenActive = true
    act(() => result.current.play('move'))
    expect(ctxs).toHaveLength(1)
    expect(ctxs[0].resumes).toBe(1)
    expect(ctxs[0].state).toBe('running')
  })
})

describe('useGameSound 쉬는 틈 경로', () => {
  it('활성화된 문서에서 만들자마자 running이면 warm({ resume: false })가 멈춰 두고, 입력 안의 warm()·첫 play가 깨워 소리를 낸다', () => {
    FakeCtx.startState = 'running'
    Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { hasBeenActive: true } })
    const { result } = renderHook(() => useGameSound())
    act(() => result.current.warm({ resume: false }))
    expect(ctxs[0].suspends).toBe(1)
    expect(ctxs[0].state).toBe('suspended')
    act(() => result.current.warm())
    expect(ctxs[0].state).toBe('running')
    act(() => result.current.play('move'))
    expect(ctxs).toHaveLength(1)
    expect(ctxs[0].sounds).toBeGreaterThan(0)
    act(() => result.current.warm({ resume: false })) // 이미 있던 컨텍스트는 그대로
    expect(ctxs[0].suspends).toBe(1)
    expect(ctxs[0].state).toBe('running')
  })

  it('입력 안의 warm()은 suspend가 끝나기 전(상태가 아직 running)이어도 resume을 부른다', () => {
    FakeCtx.startState = 'running'
    Object.defineProperty(navigator, 'userActivation', { configurable: true, value: { hasBeenActive: true } })
    const { result } = renderHook(() => useGameSound())
    act(() => result.current.warm({ resume: false }))
    ctxs[0].state = 'running'
    act(() => result.current.warm())
    expect(ctxs[0].resumes).toBe(1)
  })
})

describe('usePlopAudio: warm은 BGM을 시작하지 않는다', () => {
  it('미리 만든 컨텍스트로 startBgm·음소거 해제가 와도 첫 입력 전엔 BGM 0, 첫 입력(unlock)에서 시작', () => {
    vi.useFakeTimers()
    const { result, rerender } = renderHook(({ muted }) => usePlopAudio(muted), { initialProps: { muted: false } })
    act(() => result.current.warm())
    act(() => result.current.startBgm(1))
    rerender({ muted: true })
    rerender({ muted: false })
    act(() => void vi.advanceTimersByTime(2000))
    expect(ctxs).toHaveLength(1)
    expect(ctxs[0].sounds).toBe(0)
    act(() => result.current.unlock(1))
    act(() => void vi.advanceTimersByTime(2000))
    expect(ctxs).toHaveLength(1)
    expect(ctxs[0].sounds).toBeGreaterThan(0)
  })
})

describe('useIdleWarm', () => {
  it('requestIdleCallback이 없으면 200ms 뒤 warm을 한 번 부르고, 꺼져 있으면(음소거) 부르지 않는다', () => {
    vi.useFakeTimers()
    const warm = vi.fn()
    renderHook(() => useIdleWarm(warm))
    act(() => void vi.advanceTimersByTime(199))
    expect(warm).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(1))
    expect(warm).toHaveBeenCalledTimes(1)
    expect(warm).toHaveBeenCalledWith({ resume: false }) // 쉬는 틈엔 만들기만
    const off = vi.fn()
    renderHook(() => useIdleWarm(off, false))
    act(() => void vi.advanceTimersByTime(1000))
    expect(off).not.toHaveBeenCalled()
  })

  it('예약 뒤 음소거로 바뀌거나 언마운트되면 취소한다', () => {
    vi.useFakeTimers()
    const warm = vi.fn()
    const { rerender } = renderHook(({ on }) => useIdleWarm(warm, on), { initialProps: { on: true } })
    rerender({ on: false })
    act(() => void vi.advanceTimersByTime(1000))
    expect(warm).not.toHaveBeenCalled()
    const gone = vi.fn()
    const { unmount } = renderHook(() => useIdleWarm(gone))
    unmount()
    act(() => void vi.advanceTimersByTime(1000))
    expect(gone).not.toHaveBeenCalled()
  })

  it('timing을 주면 그 시간으로 예약한다(판 등장 연출 뒤로 미루는 게임: 시간 제한 2초·타이머 1.2초)', () => {
    vi.useFakeTimers()
    const warm = vi.fn()
    renderHook(() => useIdleWarm(warm, true, { timeout: 2000, fallbackMs: 1200 }))
    act(() => void vi.advanceTimersByTime(1199))
    expect(warm).not.toHaveBeenCalled()
    act(() => void vi.advanceTimersByTime(1))
    expect(warm).toHaveBeenCalledTimes(1)
    expect(warm).toHaveBeenCalledWith({ resume: false })
    const calls: { timeout?: number }[] = []
    const w = window as unknown as { requestIdleCallback?: unknown; cancelIdleCallback?: unknown }
    w.requestIdleCallback = (_cb: () => void, o?: { timeout: number }) => calls.push({ timeout: o?.timeout })
    w.cancelIdleCallback = () => {}
    try {
      const { unmount } = renderHook(() => useIdleWarm(vi.fn(), true, { timeout: 2000, fallbackMs: 1200 }))
      expect(calls).toEqual([{ timeout: 2000 }])
      unmount()
    } finally {
      delete w.requestIdleCallback
      delete w.cancelIdleCallback
    }
  })

  it('requestIdleCallback이 있으면 쉬는 틈에 부르고(시간 제한 600ms), 언마운트 때 취소한다', () => {
    const calls: { cb: () => void; timeout?: number }[] = []
    const cancelled: number[] = []
    const w = window as unknown as { requestIdleCallback?: unknown; cancelIdleCallback?: unknown }
    w.requestIdleCallback = (cb: () => void, o?: { timeout: number }) => calls.push({ cb, timeout: o?.timeout })
    w.cancelIdleCallback = (id: number) => void cancelled.push(id)
    try {
      const warm = vi.fn()
      const { unmount } = renderHook(() => useIdleWarm(warm))
      expect(calls).toHaveLength(1)
      expect(calls[0].timeout).toBe(600)
      expect(warm).not.toHaveBeenCalled()
      calls[0].cb()
      expect(warm).toHaveBeenCalledTimes(1)
      expect(warm).toHaveBeenCalledWith({ resume: false })
      unmount()
      expect(cancelled).toEqual([1])
    } finally {
      delete w.requestIdleCallback
      delete w.cancelIdleCallback
    }
  })
})

describe('closeAudioContext', () => {
  it('null·이미 닫힘·close 없음·던짐·거절 모두 오류 없이 넘어가고, 열린 컨텍스트는 한 번 닫는다', async () => {
    expect(() => closeAudioContext(null)).not.toThrow()
    const open = new FakeCtx()
    closeAudioContext(open as unknown as AudioContext)
    expect(open.closes).toBe(1)
    closeAudioContext(open as unknown as AudioContext) // 이미 닫힘
    expect(open.closes).toBe(1)
    for (const close of [undefined, () => { throw new Error('x') }, () => Promise.reject(new Error('x')), () => undefined]) {
      const c = new FakeCtx() as unknown as { close: unknown }
      c.close = close
      expect(() => closeAudioContext(c as unknown as AudioContext)).not.toThrow()
    }
    await Promise.resolve() // 거절된 close가 처리되지 않은 거절로 남지 않는다
  })
})
