import { describe, expect, it } from 'vitest'
import { VINES, judge, solve } from '@/lib/games/sproutsums/engine'
import { dailyBoard, dailyK } from '@/lib/games/sproutsums/daily'
import { freshProgress, playVine, type Progress } from '@/lib/games/sproutsums/play'
import {
  BLOOM_AT_MS,
  FINAL_GAP_MS,
  LOSE_SHEET_MS,
  WATER_STEP_MS,
  WIN_SHEET_MS,
  chimePitch,
  planFx,
  sheetDelay,
  verdictCues,
  verdictWord,
} from './bloomFx'

// 카드 771: 연출 계획은 엔진 판정을 읽기만 하는 순수 함수다 — 입력을 바꾸지 않고, 같은 입력이면 같은 연출, 진행·저장에 들어갈 값이 없다.
const DATE = '2026-12-03'
const board = dailyBoard(DATE)
const k = dailyK(DATE)
const sols = solve(board)
const wrong = VINES.map((_, i) => i).filter((i) => !sols.includes(i))

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object') {
    Object.freeze(o)
    for (const v of Object.values(o)) deepFreeze(v)
  }
  return o
}

/** 덩굴을 차례로 그어 마지막 판정의 입력(before·after·verdict)을 만든다 — 엔진(playVine)이 그대로 정한다. */
function play(vines: number[]) {
  let p: Progress = freshProgress()
  let last = null as null | { before: Progress; after: Progress; cells: number[]; verdict: ReturnType<typeof judge> }
  for (const v of vines) {
    const cells = [...VINES[v]]
    const r = playVine(board, k, p, cells)
    last = { before: p, after: r.progress, cells, verdict: r.verdict }
    p = r.progress
  }
  return last!
}

const FX_KEYS = ['bloom', 'counterFlower', 'counterLeaf', 'dry', 'endMs', 'floatFlower', 'id', 'kind', 'particles', 'pop', 'pulseTarget', 'vine', 'water', 'word']

describe('bloomFx.planFx — 엔진과 분리된 화면 연출(카드 771)', () => {
  it('입력(판정·진행)을 바꾸지 않고, 같은 입력이면 같은 연출, 연출에는 진행·저장 필드가 없다', () => {
    const last = deepFreeze(play([sols[0]]))
    const a = planFx({ id: 7, ...last })
    const b = planFx({ id: 7, ...last })
    expect(a).toEqual(b)
    expect(Object.keys(a!).sort()).toEqual(FX_KEYS)
    expect(a).not.toHaveProperty('found')
    expect(a).not.toHaveProperty('tries')
    expect(a).not.toHaveProperty('done')
  })

  it('맞힘(판 계속): 물 순서(읽기 순서)로 화분이 튀고, 떠오르는 꽃 1, find 칸 하나가 핀다 · 꽃 피기·마르기 0', () => {
    const last = play([sols[0]])
    const fx = planFx({ id: 1, ...last })!
    expect(fx.kind).toBe('sprout')
    const order = [...VINES[sols[0]]].sort((x, y) => x - y)
    expect(order.map((c) => fx.pop[c])).toEqual([0, WATER_STEP_MS, 2 * WATER_STEP_MS])
    expect(fx.water).toHaveLength(3)
    expect(fx.floatFlower).not.toBeNull()
    expect(fx.counterFlower).toBe(0)
    expect(fx.bloom).toEqual({})
    expect(fx.dry).toEqual({})
    expect(fx.particles.filter((p) => p.shape === 'leaf')).toHaveLength(15)
  })

  it('마지막 덩굴(승): 찾은 덩굴의 모든 화분이 차례로 피고, 마지막 꽃이 결과 시트보다 먼저 다 핀다', () => {
    const last = play(sols)
    const fx = planFx({ id: 3, ...last })!
    expect(fx.kind).toBe('bloom')
    const cells = [...new Set(sols.flatMap((v) => [...VINES[v]]))].sort((x, y) => x - y)
    expect(Object.keys(fx.bloom).map(Number)).toEqual(cells)
    const at = cells.map((c) => fx.bloom[c])
    expect(at[0]).toBe(BLOOM_AT_MS)
    expect([...at].sort((x, y) => x - y)).toEqual(at) // 읽기 순서로
    expect(Math.max(...at) + 520).toBeLessThanOrEqual(WIN_SHEET_MS) // 꽃 피기 520ms가 시트 전에 끝난다
    expect(fx.pulseTarget).toBe(true)
    expect(fx.word?.text).toBe('Full bloom!')
    expect(fx.endMs).toBeGreaterThan(WIN_SHEET_MS)
  })

  it('오답(판 계속): 판 위에 얼마나 빗나갔는지 + 마른 잎 하나 + 시든 잎 칸, 화분은 튀지 않는다', () => {
    const last = play([wrong[0]])
    const fx = planFx({ id: 2, ...last })!
    expect(fx.kind).toBe('wilt')
    expect(fx.word?.text).toBe(verdictWord(last.verdict))
    expect(fx.word?.text).toMatch(/^(\d+ (short|over)|Can’t divide)$/)
    expect(fx.pop).toEqual({})
    expect(fx.particles.map((p) => p.shape)).toEqual(['dead'])
    expect(fx.counterLeaf).toBe(2) // 잎 3장 중 오른쪽 끝(LeafIcon wilted = i ≥ 3 − 실수)
  })

  it('마지막 오답(패): 찾지 못한 화분이 차례로 마르고(방금 고른 덩굴은 바로), 시트보다 먼저 다 마른다', () => {
    const last = play([sols[0], wrong[0], wrong[1], wrong[2]])
    const fx = planFx({ id: 4, ...last })!
    expect(fx.kind).toBe('dry')
    const foundCells = new Set([...VINES[sols[0]]])
    expect(Object.keys(fx.dry).map(Number)).toEqual([...Array(10).keys()].filter((c) => !foundCells.has(c)))
    for (const c of last.cells) if (!foundCells.has(c)) expect(fx.dry[c]).toBe(0)
    expect(Math.max(...Object.values(fx.dry)) + 460).toBeLessThanOrEqual(LOSE_SHEET_MS)
  })

  it('맞닿지 않음은 말만, 이미 찾은 덩굴은 연출 없음', () => {
    const notVine = { before: freshProgress(), after: freshProgress(), cells: [0, 2, 9], verdict: judge(board, [0, 2, 9]) }
    expect(notVine.verdict.kind).toBe('not-vine')
    expect(planFx({ id: 5, ...notVine })!.word?.text).toBe('Not touching')
    const once = play([sols[0]])
    const again = { before: once.after, after: once.after, cells: once.cells, verdict: judge(board, once.cells, new Set(once.after.found)) }
    expect(again.verdict.kind).toBe('again')
    expect(planFx({ id: 6, ...again })).toBeNull()
  })
})

describe('bloomFx.verdictCues — 소리 순서·진동(카드 771 D5)', () => {
  it('마지막 덩굴: match가 먼저, win은 FINAL_GAP_MS 뒤(같은 순간에 겹치지 않음) · 진동 15ms → 완성 패턴', () => {
    const last = play(sols)
    expect(verdictCues(last.verdict, last.after)).toEqual([
      { at: 0, sfx: 'match', pitch: chimePitch(k), buzz: 15 },
      { at: FINAL_GAP_MS, sfx: 'win', buzz: [20, 40, 30, 40, 60] },
    ])
    expect(FINAL_GAP_MS).toBe(250)
  })
  it('마지막 오답: mismatch 뒤 250ms에 lose · 오답 진동 30ms', () => {
    const last = play([wrong[0], wrong[1], wrong[2]])
    expect(verdictCues(last.verdict, last.after).map((c) => [c.at, c.sfx, c.buzz])).toEqual([
      [0, 'mismatch', 30],
      [250, 'lose', [40, 60, 80]],
    ])
  })
  it('판이 이어지면 끝 소리 없음 · 찾을 때마다 차임이 한 음씩 오른다', () => {
    const one = play([sols[0]])
    expect(verdictCues(one.verdict, one.after).map((c) => c.sfx)).toEqual(['match'])
    const w = play([wrong[0]])
    expect(verdictCues(w.verdict, w.after).map((c) => c.sfx)).toEqual(['mismatch'])
    const p = [1, 2, 3, 4].map(chimePitch)
    expect(p[0]).toBe(1)
    for (let i = 1; i < p.length; i++) expect(p[i]).toBeGreaterThan(p[i - 1])
  })
  it('결과 시트 지연: 이기면 ≥ 1300ms(판 위 꽃을 본 뒤), 지면 예전 1600ms 그대로', () => {
    expect(sheetDelay(true)).toBeGreaterThanOrEqual(1300)
    expect(sheetDelay(true)).toBeLessThanOrEqual(1600)
    expect(sheetDelay(false)).toBe(1600)
  })
})
