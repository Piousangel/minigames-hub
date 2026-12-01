import { describe, expect, it } from 'vitest'
import {
  bloomKind,
  BED_SLOTS,
  bedPlot,
  compareToBest,
  computeAccuracy,
  computeWpm,
  GARDEN_MAX,
  liveWpm,
  resultGarden,
  sampleWords,
  streakPitch,
  wordStreaks,
  WORDS,
} from './engine'

describe('sampleWords', () => {
  it('count만큼 WORDS에서 뽑고 rng가 같으면 결과도 같다', () => {
    const a = sampleWords(50, () => 0)
    expect(a).toHaveLength(50)
    for (const w of a) expect(WORDS).toContain(w)
    expect(a.every((w) => w === WORDS[0])).toBe(true) // rng 0 → 항상 첫 단어
  })
})

describe('computeWpm', () => {
  it('60초에 250자 정타 = 50 WPM', () => {
    expect(computeWpm(250, 60_000)).toBe(50)
  })
  it('30초에 100자 = 40 WPM', () => {
    expect(computeWpm(100, 30_000)).toBe(40)
  })
  it('경과 0이면 0', () => {
    expect(computeWpm(100, 0)).toBe(0)
  })
})

describe('computeAccuracy', () => {
  it('90/100 = 90%', () => {
    expect(computeAccuracy(90, 100)).toBe(90)
  })
  it('아무것도 안 쳤으면 100%', () => {
    expect(computeAccuracy(0, 0)).toBe(100)
  })
})

describe('compareToBest', () => {
  it('기록이 없으면 첫 기록(0 WPM이면 동률 취급)', () => {
    expect(compareToBest(42, 0)).toEqual({ kind: 'first', diff: 42 })
    expect(compareToBest(0, 0)).toEqual({ kind: 'tie', diff: 0 })
  })
  it('직전 최고보다 높으면 new + 차이', () => {
    expect(compareToBest(61, 55)).toEqual({ kind: 'new', diff: 6 })
  })
  it('같으면 tie', () => {
    expect(compareToBest(55, 55)).toEqual({ kind: 'tie', diff: 0 })
  })
  it('낮으면 short + 모자란 만큼', () => {
    expect(compareToBest(40, 55)).toEqual({ kind: 'short', diff: 15 })
  })
})

describe('liveWpm', () => {
  it('3초 전에는 null(— 표시) — 첫 단어 하나로 수백 WPM이 튀지 않게', () => {
    expect(liveWpm(10, 1000)).toBeNull()
    expect(liveWpm(10, 2999)).toBeNull()
  })
  it('3초부터는 실제 경과 기준 computeWpm과 같다', () => {
    expect(liveWpm(25, 3000)).toBe(computeWpm(25, 3000))
    expect(liveWpm(100, 30_000)).toBe(40)
  })
})

// #285 정원 타자 리마스터: 점수(WPM·정확도)는 그대로, 연속 맞힘·꽃은 정오 배열에서만 계산(표시 전용).
describe('wordStreaks', () => {
  it('맞·맞·틀·맞·맞·맞 → 단계별 1,2,0,1,2,3 · 현재 3 · 최장 3', () => {
    const r = [true, true, false, true, true, true]
    const steps = r.map((_, i) => wordStreaks(r.slice(0, i + 1)).streak)
    expect(steps).toEqual([1, 2, 0, 1, 2, 3])
    expect(wordStreaks(r)).toEqual({ streak: 3, longest: 3 })
  })
  it('앞쪽 연속이 더 길면 최장은 앞쪽, 현재는 끝 연속', () => {
    expect(wordStreaks([true, true, true, true, false, true])).toEqual({ streak: 1, longest: 4 })
  })
  it('빈 판·전부 틀림이면 0', () => {
    expect(wordStreaks([])).toEqual({ streak: 0, longest: 0 })
    expect(wordStreaks([false, false])).toEqual({ streak: 0, longest: 0 })
  })
})

describe('streakPitch', () => {
  it('연속 1이하는 원래 음, 2부터 장조 음계로 오르고 상한 뒤엔 같은 음', () => {
    expect(streakPitch(0)).toBe(1)
    expect(streakPitch(1)).toBe(1)
    expect(streakPitch(2)).toBeCloseTo(2 ** (2 / 12))
    expect(streakPitch(3)).toBeCloseTo(2 ** (4 / 12))
    expect(streakPitch(6)).toBeCloseTo(2)
    expect(streakPitch(40)).toBe(streakPitch(6))
    for (let s = 1; s < 10; s++) expect(streakPitch(s + 1)).toBeGreaterThanOrEqual(streakPitch(s))
  })
})

describe('bloomKind', () => {
  it('그 단어를 맞힌 순간의 연속이 길수록 큰 꽃(데이지 → 튤립 → 양귀비 → 블루벨 → 해바라기)', () => {
    expect([1, 2, 3, 5, 6, 9, 10, 14, 15, 99].map(bloomKind)).toEqual([
      'daisy', 'daisy', 'tulip', 'tulip', 'poppy', 'poppy', 'bluebell', 'bluebell', 'sunflower', 'sunflower',
    ])
  })
})

describe('bedPlot', () => {
  it('최근 BED_SLOTS 단어만, 맞힘은 그때 연속에 맞는 꽃·틀림은 null(시든 잎)', () => {
    expect(bedPlot([true, true, true, false, true])).toEqual(['daisy', 'daisy', 'tulip', null, 'daisy'])
    const long = Array.from({ length: BED_SLOTS + 5 }, () => true)
    const plot = bedPlot(long)
    expect(plot).toHaveLength(BED_SLOTS)
    expect(plot[plot.length - 1]).toBe(bloomKind(BED_SLOTS + 5))
  })
})

describe('resultGarden', () => {
  it('꽃 수 = 맞힌 단어 수(틀린 단어는 꽃 없음), 맞힌 순서대로', () => {
    expect(resultGarden([true, false, true, true, true])).toEqual(['daisy', 'daisy', 'daisy', 'tulip'])
  })
  it('GARDEN_MAX를 넘으면 GARDEN_MAX송이(마지막 꽃 포함 — 가장 긴 연속이 보이게 뒤쪽을 남김)', () => {
    const all = Array.from({ length: GARDEN_MAX + 10 }, () => true)
    const g = resultGarden(all)
    expect(g).toHaveLength(GARDEN_MAX)
    expect(g[g.length - 1]).toBe('sunflower')
  })
})

describe('점수 불변(#285)', () => {
  it('WPM·정확도 함수는 리마스터 전과 같은 값', () => {
    expect(computeWpm(250, 60_000)).toBe(50)
    expect(computeWpm(4 * 25, 60_000)).toBe(20)
    expect(computeAccuracy(90, 100)).toBe(90)
  })
})
