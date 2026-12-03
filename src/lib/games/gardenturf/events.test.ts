import { describe, expect, it } from 'vitest'
import { TURF_SHARE_COPY, TURF_START, turfResultEvents } from './events'

describe('turfResultEvents(#343) — 모드별 라벨', () => {
  it.each([
    [{ kind: 'cpu', level: 'easy' }, 0, ['win', 'turf_cpu_easy_win']],
    [{ kind: 'cpu', level: 'easy' }, 1, ['lose', 'turf_cpu_easy_lose']],
    [{ kind: 'cpu', level: 'easy' }, null, ['draw', 'turf_cpu_easy_draw']],
    [{ kind: 'cpu', level: 'normal' }, 0, ['win', 'turf_cpu_normal_win']],
    [{ kind: 'cpu', level: 'normal' }, 1, ['lose', 'turf_cpu_normal_lose']],
    [{ kind: 'cpu', level: 'normal' }, null, ['draw', 'turf_cpu_normal_draw']],
    [{ kind: 'duo' }, 0, ['finish', 'turf_2p_first_win']],
    [{ kind: 'duo' }, 1, ['finish', 'turf_2p_second_win']],
    [{ kind: 'duo' }, null, ['finish', 'turf_2p_draw']],
  ] as const)('%o 승자 %s → %o', (mode, winner, want) => {
    expect(turfResultEvents(mode, winner)).toEqual(want)
  })

  it('모든 이름이 worker 상한 20자 이하', () => {
    const names = [TURF_START, TURF_SHARE_COPY]
    for (const level of ['easy', 'normal'] as const) for (const w of [0, 1, null] as const) names.push(...turfResultEvents({ kind: 'cpu', level }, w))
    for (const w of [0, 1, null] as const) names.push(...turfResultEvents({ kind: 'duo' }, w))
    for (const n of names) expect(n.length).toBeLessThanOrEqual(20)
  })
})
