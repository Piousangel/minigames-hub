import { describe, expect, it } from 'vitest'
import { bloomFreq, renderFenceSfx, type FenceSfx } from './useFenceAudio'

/** 가짜 AudioContext: 오실레이터 시작 주파수·파형·시작 시각과 노이즈 버퍼 수만 모은다. */
function fakeCtx() {
  const freqs: number[] = []
  const types: string[] = []
  const starts: number[] = []
  let noises = 0
  const node = () => ({ connect: (n: unknown) => n })
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    createOscillator: () => {
      const osc = {
        ...node(),
        type: 'sine',
        frequency: {
          setValueAtTime: (v: number, t: number) => {
            freqs.push(v)
            types.push(osc.type)
            starts.push(t)
          },
          exponentialRampToValueAtTime: () => {},
        },
        start: () => {},
        stop: () => {},
      }
      return osc
    },
    createGain: () => ({ ...node(), gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {}, value: 0 } }),
    createBuffer: (_c: number, n: number) => ({ getChannelData: () => new Float32Array(n) }),
    createBufferSource: () => {
      noises++
      return { ...node(), buffer: null, start: () => {} }
    },
    createBiquadFilter: () => ({ ...node(), type: 'bandpass', frequency: { value: 0 }, Q: { value: 0 } }),
  }
  return { ctx: ctx as unknown as AudioContext, freqs, types, starts, noises: () => noises }
}

const ALL: FenceSfx[] = ['aim', 'hop', 'land', 'fence', 'blocked', 'bloom', 'win', 'fewest', 'lose', 'undo']

describe('Fence Garden 효과음(카드 768 D2)', () => {
  it('모든 효과음이 실제로 소리를 만든다(빈 case 0)', () => {
    for (const s of ALL) {
      const f = fakeCtx()
      renderFenceSfx(f.ctx, {} as AudioNode, s)
      expect(f.freqs.length + f.noises(), s).toBeGreaterThan(0)
    }
  })

  it('이동·울타리·막힘·성공·실패는 서로 다른 첫 음(귀로 구분된다)', () => {
    const first = (['hop', 'fence', 'blocked', 'win', 'lose'] as const).map((s) => {
      const f = fakeCtx()
      renderFenceSfx(f.ctx, {} as AudioNode, s)
      return f.freqs[0]
    })
    expect(new Set(first).size).toBe(5)
  })

  it("뛰기는 landAt초 뒤에 착지 소리를 하나 더 건다(화면의 뛰기 시간과 같게) — landAt 0이면 착지 소리 없음", () => {
    const air = fakeCtx()
    renderFenceSfx(air.ctx, {} as AudioNode, 'hop', { landAt: 0.27 })
    const calm = fakeCtx()
    renderFenceSfx(calm.ctx, {} as AudioNode, 'hop', { landAt: 0 })
    expect(air.freqs.length).toBeGreaterThan(calm.freqs.length)
    expect(Math.max(...air.starts)).toBeCloseTo(0.27, 5)
    expect(air.noises()).toBe(1)
    expect(calm.noises()).toBe(0)
  })

  it('꽃 소리는 차례(step)마다 오르고, 범위 밖은 끝값', () => {
    for (let i = 1; i < 10; i++) expect(bloomFreq(i)).toBeGreaterThan(bloomFreq(i - 1))
    expect(bloomFreq(-3)).toBe(bloomFreq(0))
    expect(bloomFreq(99)).toBe(bloomFreq(9))
    const f = fakeCtx()
    renderFenceSfx(f.ctx, {} as AudioNode, 'bloom', { step: 4 })
    expect(f.freqs[0]).toBeCloseTo(bloomFreq(4), 5)
  })

  it("'fence' 효과음은 생 square 파형 없이 목재 마림바/우드블록 2배음(triangle+sine)과 잎사귀 노이즈로 합성한다", () => {
    const f = fakeCtx()
    renderFenceSfx(f.ctx, {} as AudioNode, 'fence')
    expect(f.freqs[0]).toBe(880)
    expect(f.types).not.toContain('square')
    expect(f.types).toContain('triangle')
    expect(f.types).toContain('sine')
    expect(f.noises()).toBe(1)
  })

  it('createBiquadFilter가 없는 최소 AudioContext에서도 노이즈 효과음이 예외 없이 폴백한다', () => {
    const f = fakeCtx()
    const minimal = { ...(f.ctx as unknown as Record<string, unknown>), createBiquadFilter: undefined } as unknown as AudioContext
    expect(() => renderFenceSfx(minimal, {} as AudioNode, 'fence')).not.toThrow()
    expect(f.noises()).toBe(1)
  })
})
