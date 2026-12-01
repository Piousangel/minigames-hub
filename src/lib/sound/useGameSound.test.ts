import { describe, expect, it } from 'vitest'
import { render } from './useGameSound'

/** 가짜 AudioContext: 오실레이터 시작 주파수만 모은다. */
function fakeCtx() {
  const freqs: number[] = []
  const param = () => ({ setValueAtTime: (v: number) => { freqs.push(v) }, exponentialRampToValueAtTime: () => {} })
  const node = () => ({ connect: (n: unknown) => n })
  const ctx = {
    currentTime: 0,
    createOscillator: () => ({ ...node(), type: 'sine', frequency: param(), start: () => {}, stop: () => {} }),
    createGain: () => {
      const g = { ...node(), gain: { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} } }
      return g
    },
  }
  return { ctx: ctx as unknown as AudioContext, freqs }
}

describe("render('merge') — pitch 배율 (#316 리뷰 ②)", () => {
  it('pitch 기본 1이면 예전 주파수 그대로(330·660)', () => {
    const { ctx, freqs } = fakeCtx()
    render(ctx, {} as AudioNode, 'merge')
    expect(freqs).toEqual([330, 660])
  })
  it('pitch를 주면 merge 주파수가 실제로 오른다(2048 이어 합치기 음계)', () => {
    const { ctx, freqs } = fakeCtx()
    render(ctx, {} as AudioNode, 'merge', 1.5)
    expect(freqs).toEqual([495, 990])
  })
})
