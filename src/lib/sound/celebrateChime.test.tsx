import { afterEach, describe, expect, it, vi } from 'vitest'
import { playCelebrateChime } from './celebrateChime'

describe('playCelebrateChime', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('returns false immediately when muted', () => {
    expect(playCelebrateChime(true)).toBe(false)
  })

  it('returns false when AudioContext is unavailable', () => {
    vi.stubGlobal('AudioContext', undefined)
    expect(playCelebrateChime(false)).toBe(false)
  })

  it('catches AudioContext constructor quota/policy exceptions safely', () => {
    vi.stubGlobal(
      'AudioContext',
      vi.fn(() => {
        throw new Error('quota exceeded')
      }),
    )
    expect(() => playCelebrateChime(false)).not.toThrow()
    expect(playCelebrateChime(false)).toBe(false)
  })

  it('plays 5 harmonic notes and schedules close when running', () => {
    const start = vi.fn()
    const stop = vi.fn()
    const close = vi.fn().mockResolvedValue(undefined)
    const connect = vi.fn().mockReturnThis()
    const mockCtx = {
      state: 'running',
      currentTime: 0,
      destination: {},
      resume: vi.fn().mockResolvedValue(undefined),
      close,
      createGain: vi.fn(() => ({
        gain: { value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect,
      })),
      createOscillator: vi.fn(() => ({
        type: 'sine',
        frequency: { setValueAtTime: vi.fn() },
        connect,
        start,
        stop,
      })),
    }
    vi.stubGlobal('AudioContext', vi.fn(() => mockCtx))
    expect(playCelebrateChime(false)).toBe(true)
    expect(start).toHaveBeenCalledTimes(5)
    expect(stop).toHaveBeenCalledTimes(5)
  })

  it('awaits async resume() on suspended Safari/WebKit context before playing notes', async () => {
    const start = vi.fn()
    const stop = vi.fn()
    const close = vi.fn().mockResolvedValue(undefined)
    const connect = vi.fn().mockReturnThis()
    const mockCtx = {
      state: 'suspended' as AudioContextState,
      currentTime: 0,
      destination: {},
      resume: vi.fn(async () => {
        mockCtx.state = 'running'
      }),
      close,
      createGain: vi.fn(() => ({
        gain: { value: 1, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect,
      })),
      createOscillator: vi.fn(() => ({
        type: 'sine',
        frequency: { setValueAtTime: vi.fn() },
        connect,
        start,
        stop,
      })),
    }
    vi.stubGlobal('AudioContext', vi.fn(() => mockCtx))
    expect(playCelebrateChime(false)).toBe(true)
    expect(mockCtx.resume).toHaveBeenCalledTimes(1)
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(5))
    expect(stop).toHaveBeenCalledTimes(5)
  })
})
