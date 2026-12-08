/**
 * 노을 새총 시제품 5판(#421). 판 1 = 명세 탑 1, 판 3 = 명세 탑 5에 '심을 자리'(화분 열)를 더한 것.
 * 숫자(P*·맞힌 샷 중 핀 비율)는 measure.test.ts가 고정한다 — 판을 고치면 그 표도 같이 바뀐다.
 */
import type { Board, BodySpec, Cell, Mat } from './engine'

const blk = (mat: Mat, x: number, y: number): BodySpec => ({ kind: 'block', mat, cells: [[x, y]] })
const sun = (x: number, y: number): BodySpec => ({ kind: 'sun', mat: null, cells: [[x, y]] })
const pillar = (mat: Mat, x: number, y: number): BodySpec => ({ kind: 'pillar', mat, cells: [[x, y], [x, y + 1], [x, y + 2]] })
const row = (x0: number, x1: number, y: number): Cell[] => Array.from({ length: x1 - x0 + 1 }, (_, i) => [x0 + i, y] as const)

export const PROTO_BOARDS: Board[] = [
  {
    id: 'p1-first-pot',
    name: '첫 화분',
    hint: '탑을 옆으로 한 칸 밀면 해바라기가 화분에 떨어져요.',
    fixed: [[10, 7]],
    bodies: [blk('petal', 10, 8), blk('petal', 10, 9), blk('petal', 10, 10), sun(10, 11)],
    pots: [11],
  },
  {
    id: 'p2-two-over',
    name: '두 칸 너머',
    hint: '화분이 한 칸 더 멀어요. 세게 맞히면 두 칸 밀려요.',
    fixed: [[10, 7]],
    bodies: [blk('petal', 10, 8), blk('petal', 10, 9), blk('petal', 10, 10), sun(10, 11)],
    pots: [12],
  },
  {
    id: 'p3-pillar',
    name: '쓰러지는 기둥',
    hint: '흙 기둥 윗부분을 맞히면 기둥이 눕고, 옆 꽃잎을 밀어내요.',
    fixed: row(1, 4, 9),
    bodies: [pillar('earth', 4, 10), blk('petal', 1, 10), sun(1, 11)],
    pots: [0],
  },
  {
    id: 'p4-layers',
    name: '층층 탑',
    hint: '흙 층과 꽃잎 층이 번갈아 있어요. 어느 층을 밀어야 꽃이 화분까지 갈까요?',
    fixed: [[9, 7]],
    bodies: [blk('earth', 9, 8), blk('petal', 9, 9), blk('earth', 9, 10), blk('petal', 9, 11), sun(9, 12)],
    pots: [11],
  },
  {
    id: 'p5-clay-wall',
    name: '토분 담',
    hint: '토분은 무거워요. 어느 줄을 밀어야 꽃만 떨어질까요?',
    fixed: row(10, 12, 8),
    bodies: [blk('clay', 10, 9), blk('petal', 11, 9), blk('petal', 12, 9), sun(12, 10)],
    pots: [13],
  },
]
