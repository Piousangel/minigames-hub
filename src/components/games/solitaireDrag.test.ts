import { describe, expect, it } from 'vitest'
import {
  type Card,
  type State,
  type Suit,
  createGame,
  tableauToFoundation,
  tableauToTableau,
  wasteToFoundation,
  wasteToTableau,
} from '@/lib/games/solitaire/engine'
import {
  DRAG_SLOP_PX,
  MIN_OVERLAP,
  type DropZone,
  type Rect,
  canDrag,
  draggedCards,
  dropOnto,
  isDragStart,
  overlapArea,
  pickDropTarget,
} from './solitaireDrag'

// 카드 776 3차(D6) 끌어 놓기 — 끌기 판정 좌표와 놓은 결과(엔진 이동 함수 그대로)를 고정한다.

const up = (suit: Suit, rank: number): Card => ({ suit, rank, faceUp: true })
const down = (suit: Suit, rank: number): Card => ({ suit, rank, faceUp: false })

/** 390 판과 같은 비율의 가짜 자리: 카드 46×64, 줄 7개(x = 10 + 52i, 위 100, 줄 칸 높이 300), 기초 넷(x = 166 + 52i, 위 20) */
const CARD = { width: 46, height: 64 }
const colRect = (i: number): Rect => ({ left: 10 + 52 * i, top: 100, width: 46, height: 300 })
const foundRect = (i: number): Rect => ({ left: 166 + 52 * i, top: 20, ...CARD })
const ZONES: DropZone[] = [
  ...Array.from({ length: 7 }, (_, col) => ({ target: { kind: 'tableau' as const, col }, rect: colRect(col) })),
  ...Array.from({ length: 4 }, (_, i) => ({ target: { kind: 'foundation' as const }, rect: foundRect(i) })),
]
const at = (left: number, top: number): Rect => ({ left, top, ...CARD })
const FROM_COL1 = { kind: 'tableau', col: 1, index: 0 } as const

describe('끌기 시작 — 8px 전에는 탭', () => {
  it('7px까지는 끌기가 아니고(탭으로 고르기·놓기), 8px부터 끌기', () => {
    expect(DRAG_SLOP_PX).toBe(8)
    expect(isDragStart(7, 0)).toBe(false)
    expect(isDragStart(5, 5)).toBe(false) // 7.07px
    expect(isDragStart(8, 0)).toBe(true)
    expect(isDragStart(-6, 6)).toBe(true) // 8.49px
  })
})

describe('놓는 자리 판정 좌표', () => {
  it('줄 3 한가운데(x 166) → 줄 3', () => {
    expect(pickDropTarget(at(166, 180), ZONES, FROM_COL1)).toEqual({ kind: 'tableau', col: 3 })
  })
  it('줄 2(x 114~160)와 줄 3(x 166~212)에 걸치면 더 많이 겹친 쪽 — x 150이면 줄 3(46px 중 36px), x 130이면 줄 2', () => {
    expect(pickDropTarget(at(150, 180), ZONES, FROM_COL1)).toEqual({ kind: 'tableau', col: 3 })
    expect(pickDropTarget(at(130, 180), ZONES, FROM_COL1)).toEqual({ kind: 'tableau', col: 2 })
  })
  it('두 줄과 똑같이 겹치면 카드 가운데에 더 가까운 줄(틈 가운데 x 163에 카드 가운데 — 겹침 같음, 거리 같음이면 먼저 센 줄)', () => {
    // 카드 x 140~186: 줄 2와 20px, 줄 3과 20px — 가운데 163은 줄 2 가운데 137과 26, 줄 3 가운데 189와 26
    expect(pickDropTarget(at(140, 180), ZONES, FROM_COL1)).toEqual({ kind: 'tableau', col: 2 })
    // 한 칸 오른쪽(141): 줄 2와 19px, 줄 3과 21px → 줄 3
    expect(pickDropTarget(at(141, 180), ZONES, FROM_COL1)).toEqual({ kind: 'tableau', col: 3 })
  })
  it('줄 칸 아래쪽(빈 줄의 카드 밑, y 330)도 그 줄 — 줄 칸은 줄 칸 바닥까지', () => {
    expect(pickDropTarget(at(270, 330), ZONES, FROM_COL1)).toEqual({ kind: 'tableau', col: 5 })
  })
  it('기초 칸 위(어느 무늬 칸이든) → 기초', () => {
    expect(pickDropTarget(at(218, 24), ZONES, FROM_COL1)).toEqual({ kind: 'foundation' })
    expect(pickDropTarget(at(330, 10), ZONES, FROM_COL1)).toEqual({ kind: 'foundation' })
  })
  it('출발 줄 위가 가장 많이 겹치면 놓지 않음(null — 제자리로) · 옆 줄에 조금 걸쳐도', () => {
    expect(pickDropTarget(at(62, 200), ZONES, FROM_COL1)).toBeNull()
    expect(pickDropTarget(at(75, 200), ZONES, FROM_COL1)).toBeNull() // 줄 1과 33px, 줄 2와 7px
  })
  it(`겹침이 카드 넓이의 ${MIN_OVERLAP * 100}% 미만이면 아무 데도 아님 — 판 밖·자리 사이`, () => {
    expect(pickDropTarget(at(10, 20), ZONES, FROM_COL1)).toBeNull() // 스톡·버림 자리(존 아님)
    expect(pickDropTarget(at(400, 200), ZONES, FROM_COL1)).toBeNull() // 판 오른쪽 밖
    // 줄 6(x 322~368)과 가로 5px만 겹침: 5×64 = 320 < 0.12 × 46 × 64 = 353
    expect(pickDropTarget(at(363, 200), ZONES, { kind: 'waste' })).toBeNull()
    // 가로 6px: 384 ≥ 353 → 줄 6
    expect(pickDropTarget(at(362, 200), ZONES, { kind: 'waste' })).toEqual({ kind: 'tableau', col: 6 })
  })
  it('겹친 넓이 계산', () => {
    expect(overlapArea(at(0, 0), at(10, 20))).toBe(36 * 44)
    expect(overlapArea(at(0, 0), at(46, 0))).toBe(0)
  })
})

/** 줄 0: 엎은 2장 + 앞면 9♥ 8♠ / 줄 1: 앞면 10♣ / 줄 2: 앞면 A♦ / 줄 3: 비었음 / 줄 4: K♠ — 버림 맨 위 9♦, 기초 ♦ 비었음 */
function board(): State {
  return {
    tableau: [
      [down('S', 2), down('C', 3), up('H', 9), up('S', 8)],
      [up('C', 10)],
      [up('D', 1)],
      [],
      [up('S', 13)],
      [down('H', 4)],
      [up('H', 6), up('C', 4)],
    ],
    foundations: [[], [], [], []],
    stock: [down('C', 1)],
    waste: [up('H', 2), up('D', 9)],
    status: 'playing',
    moves: 5,
  }
}

describe('끌 수 있는 카드', () => {
  it('버림 맨 위 · 앞면 줄(9♥8♠, 8♠) · 맨 아래 한 장은 끌고, 엎은 카드 · 줄이 아닌 앞면(6♥ 위 4♣ 위의 6♥) · 빈 버림은 못 끈다', () => {
    const s = board()
    expect(canDrag(s, { kind: 'waste' })).toBe(true)
    expect(canDrag(s, { kind: 'tableau', col: 0, index: 2 })).toBe(true)
    expect(canDrag(s, { kind: 'tableau', col: 0, index: 3 })).toBe(true)
    expect(canDrag(s, { kind: 'tableau', col: 0, index: 1 })).toBe(false)
    expect(canDrag(s, { kind: 'tableau', col: 6, index: 0 })).toBe(false)
    expect(canDrag(s, { kind: 'tableau', col: 6, index: 1 })).toBe(true)
    expect(canDrag({ ...s, waste: [] }, { kind: 'waste' })).toBe(false)
    expect(canDrag({ ...s, status: 'won' }, { kind: 'waste' })).toBe(false)
    expect(draggedCards(s, { kind: 'tableau', col: 0, index: 2 }).map((c) => `${c.suit}${c.rank}`)).toEqual(['H9', 'S8'])
    expect(draggedCards(s, { kind: 'waste' }).map((c) => `${c.suit}${c.rank}`)).toEqual(['D9'])
  })
})

describe('놓은 결과 = 엔진의 기존 이동 함수 그대로', () => {
  it('줄 → 줄: tableauToTableau와 같은 판(9♥8♠ → 10♣), 드러난 카드 뒤집기·수 세기 포함', () => {
    const s = board()
    expect(dropOnto(s, { kind: 'tableau', col: 0, index: 2 }, { kind: 'tableau', col: 1 })).toEqual(tableauToTableau(s, 0, 2, 1))
    expect(dropOnto(s, { kind: 'tableau', col: 0, index: 2 }, { kind: 'tableau', col: 1 }).moves).toBe(6)
  })
  it('버림 → 줄·기초: wasteToTableau·wasteToFoundation과 같은 판', () => {
    const s = board()
    expect(dropOnto(s, { kind: 'waste' }, { kind: 'tableau', col: 1 })).toEqual(wasteToTableau(s, 1))
    const ace = { ...s, waste: [up('D', 1)] }
    expect(dropOnto(ace, { kind: 'waste' }, { kind: 'foundation' })).toEqual(wasteToFoundation(ace))
  })
  it('맨 아래 한 장 → 기초: tableauToFoundation과 같은 판(A♦)', () => {
    const s = board()
    expect(dropOnto(s, { kind: 'tableau', col: 2, index: 0 }, { kind: 'foundation' })).toEqual(tableauToFoundation(s, 2))
  })
  it('못 놓는 곳은 같은 판(참조 그대로) — 색이 같음 · 빈 줄에 킹 아님 · 두 장 이상을 기초로', () => {
    const s = board()
    expect(dropOnto(s, { kind: 'waste' }, { kind: 'tableau', col: 4 })).toBe(s) // 9♦ → K♠
    expect(dropOnto(s, { kind: 'tableau', col: 1, index: 0 }, { kind: 'tableau', col: 3 })).toBe(s) // 10♣ → 빈 줄
    expect(dropOnto(s, { kind: 'tableau', col: 0, index: 2 }, { kind: 'foundation' })).toBe(s) // 9♥8♠ → 기초
    expect(dropOnto(s, { kind: 'tableau', col: 4, index: 0 }, { kind: 'tableau', col: 3 })).not.toBe(s) // K♠ → 빈 줄은 됨
  })
  it('새 판에서도 엔진 판정과 어긋나지 않는다(시드 1~40: 모든 앞면 줄 × 모든 줄)', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = createGame(seed)
      s.tableau.forEach((col, from) =>
        col.forEach((c, index) => {
          if (!c.faceUp) return
          for (let to = 0; to < 7; to++) {
            const mine = dropOnto(s, { kind: 'tableau', col: from, index }, { kind: 'tableau', col: to })
            const engine = tableauToTableau(s, from, index, to)
            expect(mine === s).toBe(engine === s)
            expect(mine).toEqual(engine)
          }
        }),
      )
    }
  })
})
