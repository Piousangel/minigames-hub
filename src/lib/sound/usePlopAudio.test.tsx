import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { usePlopAudio } from './usePlopAudio'

interface OscCall {
  type: OscillatorType
  freq: number
  glideTo?: number
  start: number
}
interface NoiseCall {
  start: number
}

let oscCalls: OscCall[] = []
let noiseCalls: NoiseCall[] = []
let rejectResume = false
let rejectSuspend = false
let throwOsc = false
let ctxs: FakeCtx[] = []

class FakeCtx {
  state: AudioContextState = 'suspended'
  currentTime = 10
  sampleRate = 8000
  destination = {}
  resumes = 0
  suspends = 0
  constructor() {
    ctxs.push(this)
  }
  resume() {
    this.resumes++
    if (rejectResume) return Promise.reject(new Error('blocked'))
    this.state = 'running'
    return Promise.resolve()
  }
  suspend() {
    this.suspends++
    if (rejectSuspend) return Promise.reject(new Error('suspend-err'))
    this.state = 'suspended'
    return Promise.resolve()
  }
  close() {
    this.state = 'closed'
    return Promise.resolve()
  }
  private param() {
    return {
      value: 0,
      setValueAtTime() {},
      exponentialRampToValueAtTime() {},
      cancelScheduledValues() {},
      setTargetAtTime() {},
    }
  }
  createGain() {
    return { gain: this.param(), connect: (n: unknown) => n }
  }
  createOscillator() {
    if (throwOsc) throw new Error('osc-fail')
    const rec: OscCall = { type: 'sine', freq: 0, start: 0 }
    return {
      get type() {
        return rec.type
      },
      set type(v: OscillatorType) {
        rec.type = v
      },
      frequency: {
        value: 0,
        setValueAtTime(v: number) {
          rec.freq = v
        },
        exponentialRampToValueAtTime(v: number) {
          rec.glideTo = v
        },
      },
      connect: (n: unknown) => n,
      start(t = 0) {
        rec.start = t
        oscCalls.push({ ...rec })
      },
      stop() {},
    }
  }
  createBuffer(_c: number, n: number) {
    return { getChannelData: () => new Float32Array(n) }
  }
  createBufferSource() {
    return {
      buffer: null,
      connect: (n: unknown) => n,
      start(t = 0) {
        noiseCalls.push({ start: t })
      },
    }
  }
  createBiquadFilter() {
    return { type: 'lowpass', frequency: this.param(), connect: (n: unknown) => n }
  }
}

const realCtor = (window as unknown as { AudioContext?: unknown }).AudioContext

beforeEach(() => {
  oscCalls = []
  noiseCalls = []
  rejectResume = false
  rejectSuspend = false
  throwOsc = false
  ctxs = []
  ;(window as unknown as { AudioContext: unknown }).AudioContext = FakeCtx
})

afterEach(() => {
  ;(window as unknown as { AudioContext?: unknown }).AudioContext = realCtor
  delete (document as unknown as { hidden?: boolean }).hidden
  vi.useRealTimers()
})

describe('usePlopAudio — Gate C 오디오 싱크·스트릭·별/10섬·예외 안전성', () => {
  it('slip은 미끄럼 하강음만(노이즈 0), splash는 수면 충돌 즉시(start=currentTime, 0ms 지연) 물보라 노이즈를 재생한다', () => {
    const { result } = renderHook(() => usePlopAudio(false))
    act(() => result.current.unlock(0))
    oscCalls = []
    noiseCalls = []
    act(() => result.current.play('slip'))
    expect(noiseCalls).toHaveLength(0)
    expect(oscCalls.length).toBeGreaterThanOrEqual(1)
    expect(oscCalls[0].glideTo).toBeLessThan(oscCalls[0].freq)

    oscCalls = []
    noiseCalls = []
    act(() => result.current.play('splash'))
    expect(noiseCalls).toHaveLength(1)
    expect(noiseCalls[0].start).toBe(ctxs[0].currentTime) // 0ms 오차
  })

  it('perfect는 스트릭 1→8에 맞춰 피치가 단조 상승하고 +12반음(스트릭 8)에서 상한을 유지한다', () => {
    const { result } = renderHook(() => usePlopAudio(false))
    act(() => result.current.unlock(0))
    const peakFor = (streak: number) => {
      oscCalls = []
      act(() => result.current.play('perfect', streak))
      return Math.max(...oscCalls.map((o) => o.freq))
    }
    const f1 = peakFor(1)
    const f3 = peakFor(3)
    const f6 = peakFor(6)
    const f8 = peakFor(8)
    const f12 = peakFor(12)
    expect(f3).toBeGreaterThan(f1)
    expect(f6).toBeGreaterThan(f3)
    expect(f8).toBeGreaterThan(f6)
    expect(f12).toBe(f8)
  })

  it('star·milestone·charge 전용 효과음이 정상 스케줄링된다', () => {
    const { result } = renderHook(() => usePlopAudio(false))
    act(() => result.current.unlock(0))
    for (const [name, arg] of [
      ['star', 0],
      ['milestone', 0],
      ['milestone', 3],
      ['charge', 0.6],
    ] as const) {
      oscCalls = []
      act(() => result.current.play(name, arg))
      expect(oscCalls.length).toBeGreaterThanOrEqual(2)
    }
  })

  it('startBgm: 이미 재생 중이어도 틴트가 바뀌면 새 틴트로 BGM을 다시 시작한다(tintRef 선할당 버그 수정)', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => usePlopAudio(false))
    act(() => result.current.unlock(0))
    oscCalls = []
    // 같은 틴트면 재시작하지 않음
    act(() => result.current.startBgm(0))
    expect(oscCalls.length).toBe(0)
    // 다른 틴트면 새 틴트 마디 0부터 즉시 재스케줄링
    act(() => result.current.startBgm(2))
    expect(oscCalls.length).toBeGreaterThan(0)
  })

  it('resume/suspend 거절 및 WebAudio 스케줄링 예외에도 크래시·미처리 거절 없이 안전하게 동작한다', async () => {
    rejectResume = true
    rejectSuspend = true
    const { result } = renderHook(() => usePlopAudio(false))
    expect(() => act(() => result.current.unlock(0))).not.toThrow()
    ctxs[0].state = 'running'
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    expect(() => act(() => void document.dispatchEvent(new Event('visibilitychange')))).not.toThrow()
    ctxs[0].state = 'suspended'
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
    expect(() => act(() => void document.dispatchEvent(new Event('visibilitychange')))).not.toThrow()
    throwOsc = true
    expect(() => act(() => result.current.play('perfect', 4))).not.toThrow()
    await Promise.resolve()
  })
})
