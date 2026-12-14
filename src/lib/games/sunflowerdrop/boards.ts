/**
 * Sunflower Drop 공개 5판(#655, D-1212-03). 판 모양(턱·몸·화분 열)은 사람 테스트(#654)가 쓰는 시제품 5판과 **똑같다** —
 * boards.test.ts가 칸 단위로 대조한다. 공개 화면에 한국어가 나가지 않게 이름·힌트만 영어로 따로 둔다.
 * 판 확대(5 → 12)는 플레이테스트 통과 뒤 별도 커밋(카드 기준 6).
 */
import type { Board, BodySpec, Cell, Mat } from '../dusksling/engine'

const blk = (mat: Mat, x: number, y: number): BodySpec => ({ kind: 'block', mat, cells: [[x, y]] })
const sun = (x: number, y: number): BodySpec => ({ kind: 'sun', mat: null, cells: [[x, y]] })
const pillar = (mat: Mat, x: number, y: number): BodySpec => ({ kind: 'pillar', mat, cells: [[x, y], [x, y + 1], [x, y + 2]] })
const row = (x0: number, x1: number, y: number): Cell[] => Array.from({ length: x1 - x0 + 1 }, (_, i) => [x0 + i, y] as const)

export const DROP_BOARDS: Board[] = [
  {
    id: 'g1-first-pot',
    name: 'First Pot',
    hint: 'Nudge the tower one tile sideways and the sunflower drops straight into the pot.',
    fixed: [[10, 7]],
    bodies: [blk('petal', 10, 8), blk('petal', 10, 9), blk('petal', 10, 10), sun(10, 11)],
    pots: [11],
  },
  {
    id: 'g2-two-over',
    name: 'Two Tiles Over',
    hint: 'The pot is one tile farther. A harder bump pushes the tower two tiles.',
    fixed: [[10, 7]],
    bodies: [blk('petal', 10, 8), blk('petal', 10, 9), blk('petal', 10, 10), sun(10, 11)],
    pots: [12],
  },
  {
    id: 'g3-pillar',
    name: 'Tipping Pillar',
    hint: 'Hit the earth pillar high on its side. It tips over and shoves the petal block along.',
    fixed: row(1, 4, 9),
    bodies: [pillar('earth', 4, 10), blk('petal', 1, 10), sun(1, 11)],
    pots: [0],
  },
  {
    id: 'g4-layers',
    name: 'Layer Cake',
    hint: 'Earth and petal layers alternate. Which layer has to move for the flower to reach the pot?',
    fixed: [[9, 7]],
    bodies: [blk('earth', 9, 8), blk('petal', 9, 9), blk('earth', 9, 10), blk('petal', 9, 11), sun(9, 12)],
    pots: [11],
  },
  {
    id: 'g5-clay-wall',
    name: 'Clay Wall',
    hint: 'Clay is heavy, but a sliding block pushes the one beside it. Which side can you reach?',
    fixed: row(10, 12, 8),
    bodies: [blk('clay', 10, 9), blk('petal', 11, 9), blk('petal', 12, 9), sun(12, 10)],
    pots: [13],
  },
]
