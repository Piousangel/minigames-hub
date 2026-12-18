import { describe, expect, it } from 'vitest'
import {
  FEEL_MS,
  buzzFor,
  crumbleDelay,
  dropTrail,
  dustPuffs,
  hash01,
  inputCue,
  joinEdges,
  lockFx,
  petals,
  pieceCells,
  pieceId,
  pieceKey,
  soilClass,
  tierChime,
  tierLabel,
  type BoardSnap,
} from './blockGardenFeel'

// 카드 800 2차 손맛 — 화면 전용 순수 함수. 엔진 상태는 읽기만 하고, 같은 입력(연출 번호)이면 같은 그림이다.

const row = (...v: number[]) => v
const T = [
  [0, 3, 0],
  [3, 3, 3],
]

function snap(over: Partial<BoardSnap>): BoardSnap {
  return { board: [], active: null, score: 0, lastLockedCells: [], lastClearedCount: 0, ...over }
}

describe('lockFx — 고정 순간 연출 자료', () => {
  it('놓인 칸이 새로 생길 때만 만든다(같은 상태가 다시 와도, 놓인 칸이 없어도 null)', () => {
    const locked = [{ r: 3, c: 0 }]
    const prev = snap({ board: [row(0, 0, 0, 0)], lastLockedCells: locked })
    expect(lockFx(null, snap({ board: [row(0, 0, 0, 0)] }), 1)).toBeNull()
    expect(lockFx(prev, snap({ board: [row(0, 0, 0, 0)], lastLockedCells: locked }), 2)).toBeNull()
  })

  it('직전 판 + 놓인 칸으로 꽉 찬 행 = 지운 행(위 → 아래), 지우기 전 재료와 오른 점수·줄 수 등급', () => {
    // 행 2: [1,1,1,0] + 놓인 (2,3) → 꽉 참 / 행 3: [2,2,0,0] + 놓인 (3,2) → 빈칸 / 행 4: [4,0,4,4] + 놓인 (4,1) → 꽉 참
    const prevBoard = [row(0, 0, 0, 0), row(0, 0, 0, 0), row(1, 1, 1, 0), row(2, 2, 0, 0), row(4, 0, 4, 4)]
    const prev = snap({ board: prevBoard, active: { matrix: T, row: 0, col: 0 }, score: 100 })
    const locked = [
      { r: 2, c: 3 },
      { r: 3, c: 2 },
      { r: 4, c: 1 },
      { r: 1, c: 0 },
    ]
    const next = snap({ board: Array.from({ length: 5 }, () => row(0, 0, 0, 0)), score: 340, lastLockedCells: locked, lastClearedCount: 2 })
    const fx = lockFx(prev, next, 7)!
    expect(fx.seq).toBe(7)
    expect(fx.rows).toEqual([2, 4])
    expect(fx.tier).toBe(2)
    expect(fx.points).toBe(240)
    expect(fx.piece).toBe(3)
    // 놓인 칸은 놓인 조각 재료(3), 나머지는 직전 판 그대로
    expect(fx.rowTiles).toEqual([row(1, 1, 1, 3), row(4, 3, 4, 4)])
    expect(fx.cells).toEqual(locked)
    expect(fx.trail).toBeNull()
  })

  it('줄 없는 고정은 rows·tier 0, 직전 상태가 없으면 점수 0·재료 0', () => {
    const next = snap({ board: [row(0, 0, 0, 0)], score: 50, lastLockedCells: [{ r: 0, c: 1 }] })
    const fx = lockFx(null, next, 1, [{ c: 1, from: 0, to: 0 }])!
    expect(fx.rows).toEqual([])
    expect(fx.tier).toBe(0)
    expect(fx.points).toBe(0)
    expect(fx.piece).toBe(0)
    expect(fx.trail).toEqual([{ c: 1, from: 0, to: 0 }])
  })
})

describe('조각 칸·내려찍기 자국', () => {
  it('pieceId = 행렬의 첫 재료 값, pieceCells = 판 좌표', () => {
    expect(pieceId(T)).toBe(3)
    expect(pieceId(null)).toBe(0)
    expect(pieceCells({ matrix: T, row: 5, col: 2 })).toEqual([
      { r: 5, c: 3 },
      { r: 6, c: 2 },
      { r: 6, c: 3 },
      { r: 6, c: 4 },
    ])
  })

  it('열마다 조각 맨 위 칸이 출발한 행 → 착지한 행, 움직이지 않았으면 자국 없음', () => {
    expect(dropTrail({ matrix: T, row: 0, col: 2 }, 10)).toEqual([
      { c: 2, from: 1, to: 11 },
      { c: 3, from: 0, to: 10 },
      { c: 4, from: 1, to: 11 },
    ])
    expect(dropTrail({ matrix: T, row: 4, col: 0 }, 4)).toEqual([])
  })
})

describe('입력 반응', () => {
  const a = { matrix: T, row: 0, col: 3 }
  const b = { matrix: T, row: 0, col: 4 }
  it('옆으로 움직였으면 tick, 벽에 막혔으면 소리 없음', () => {
    expect(inputCue('left', { active: a }, { active: b })).toBe('tick')
    expect(inputCue('right', { active: a }, { active: a })).toBeNull()
  })
  it('돌렸으면 turn, 엔진이 회전을 거절해 같은 조각이면 nudge(떨림)', () => {
    expect(inputCue('rotate', { active: a }, { active: b })).toBe('turn')
    expect(inputCue('rotate', { active: a }, { active: a })).toBe('nudge')
    expect(inputCue('rotate', { active: null }, { active: a })).toBeNull()
    expect(inputCue('hard', { active: a }, { active: b })).toBeNull()
  })
  it('떨림 키는 자리·모양으로 정해진다(조각이 움직이면 다른 키)', () => {
    expect(pieceKey(a)).toBe(pieceKey({ ...a }))
    expect(pieceKey(a)).not.toBe(pieceKey(b))
    expect(pieceKey(null)).toBe('')
  })
})

describe('여러 줄 보상', () => {
  it('2줄부터 이름표·두 번째 차임, 줄 수만큼 높아진다', () => {
    expect(tierLabel(1)).toBeNull()
    expect([2, 3, 4].map((t) => tierLabel(t as 2 | 3 | 4))).toEqual(['Two rows!', 'Three rows!', 'Full bloom!'])
    expect(tierChime(1)).toBe(0)
    expect(tierChime(2)).toBeLessThan(tierChime(3))
    expect(tierChime(3)).toBeLessThan(tierChime(4))
  })
  it('진동: 내려찍기 짧게, 1줄은 없음, 여러 줄은 줄 수만큼 길게, 막힘은 두 번', () => {
    expect(buzzFor('hard')).toBe(8)
    expect(buzzFor('clear', 1)).toBeNull()
    const two = buzzFor('clear', 2) as number[]
    const four = buzzFor('clear', 4) as number[]
    expect(four.at(-1)!).toBeGreaterThan(two.at(-1)!)
    expect(buzzFor('over')).toEqual([30, 60, 40])
  })
  it('꽃잎은 줄 수가 많을수록 늘고, 4줄이면 판 위에서도 내린다', () => {
    const count = (tier: 1 | 2 | 3 | 4) => petals({ seq: 3, rows: Array.from({ length: tier }, (_, i) => 19 - i), tier }).length
    expect(count(1)).toBeLessThan(count(2))
    expect(count(2)).toBeLessThan(count(3))
    expect(count(3)).toBeLessThan(count(4))
    const rain = petals({ seq: 3, rows: [16, 17, 18, 19], tier: 4 }).filter((p) => p.y < 0)
    expect(rain.length).toBe(18)
    expect(rain.every((p) => p.dy > 0)).toBe(true)
  })
  it('연출 길이: 착지는 한 박자(≤250ms), 줄 지움은 판이 멈춘 듯 보이지 않게 700ms 안', () => {
    expect(FEEL_MS.land).toBeLessThanOrEqual(250)
    expect(FEEL_MS.clear).toBeLessThanOrEqual(700)
  })
})

describe('알갱이는 결정적(Math.random 없음)', () => {
  const cells = [
    { r: 18, c: 3 },
    { r: 19, c: 2 },
    { r: 19, c: 3 },
    { r: 19, c: 4 },
  ]
  it('같은 연출 번호면 같은 먼지·꽃잎, 번호가 다르면 다르다', () => {
    expect(dustPuffs({ seq: 4, cells, trail: null })).toEqual(dustPuffs({ seq: 4, cells, trail: null }))
    expect(dustPuffs({ seq: 4, cells, trail: null })).not.toEqual(dustPuffs({ seq: 5, cells, trail: null }))
    expect(petals({ seq: 9, rows: [19], tier: 1 })).toEqual(petals({ seq: 9, rows: [19], tier: 1 }))
    for (let i = 0; i < 50; i++) {
      const h = hash01(i, i * 3)
      expect(h).toBeGreaterThanOrEqual(0)
      expect(h).toBeLessThan(1)
    }
  })
  it('먼지는 바닥 모서리 칸에서만 피고, 내려찍기면 더 많다', () => {
    const soft = dustPuffs({ seq: 1, cells, trail: null })
    const hard = dustPuffs({ seq: 1, cells, trail: [{ c: 3, from: 0, to: 18 }] })
    expect(hard.length).toBeGreaterThan(soft.length)
    // 바닥 모서리 = 아래 칸이 같은 조각이 아닌 칸(19행 셋) → 칸 아래 변(y = 20 * 10 - 1)
    expect(new Set(soft.map((p) => p.y))).toEqual(new Set([199]))
  })
  it('지운 줄은 가운데부터 오므라든다(좌우 대칭)', () => {
    expect(crumbleDelay(4)).toBe(crumbleDelay(5))
    expect(crumbleDelay(0)).toBe(crumbleDelay(9))
    expect(crumbleDelay(0)).toBeGreaterThan(crumbleDelay(4))
  })
})

describe('joinEdges — 같은 조각 이음', () => {
  it('가로·세로로 맞닿은 같은 무리만 잇고, 줄 끝을 넘어 잇지 않는다', () => {
    // 3열: [a1 a1 .] / [.  a1 2] / [2 . .]
    const g = ['a1', 'a1', null, null, 'a1', '2', '2', null, null]
    const j = joinEdges(g, 3)
    expect(j[0]).toBe('fb-jr')
    expect(j[1].split(' ').sort()).toEqual(['fb-jb', 'fb-jl'])
    expect(j[4]).toBe('fb-jt')
    expect(j[5]).toBe('') // 2열 끝의 '2'와 다음 줄 0열 '2'는 이웃이 아니다
    expect(j[6]).toBe('')
    expect(j[2]).toBe('')
  })
  it('2×2 가운데는 왼위 칸에 jc(십자 틈 메움)', () => {
    const j = joinEdges(['2', '2', '2', '2'], 2)
    expect(j[0].split(' ').sort()).toEqual(['fb-jb', 'fb-jc', 'fb-jr'])
    expect(j[3]).not.toContain('fb-jc')
  })
  it('떨어지는 조각(a+id)과 같은 재료의 고정 칸은 잇지 않는다', () => {
    expect(joinEdges(['a3', '3'], 2)).toEqual(['', ''])
  })
})

describe('soilClass — 화단 흙 칸 결', () => {
  it('결정적이고, 바둑판 2톤이 번갈아 나온다', () => {
    expect(soilClass(0, 10)).toBe(soilClass(0, 10))
    expect(soilClass(0, 10).includes('fb-soil-alt')).toBe(false)
    expect(soilClass(1, 10).includes('fb-soil-alt')).toBe(true)
    expect(soilClass(10, 10).includes('fb-soil-alt')).toBe(true)
  })
  it('200칸 중 자국 4종이 다 나오되, 자국 칸은 대략 8칸에 1칸(바닥 노이즈 상한 1/6)', () => {
    const kinds = Array.from({ length: 200 }, (_, i) => soilClass(i, 10).match(/fb-mark-(\w)/)?.[1] ?? '-')
    expect([...new Set(kinds)].sort()).toEqual(['-', 'a', 'b', 'c', 'd'])
    expect(kinds.filter((k) => k !== '-').length).toBeLessThanOrEqual(200 / 6)
  })
})
