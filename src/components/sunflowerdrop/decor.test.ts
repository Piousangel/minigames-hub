import { describe, expect, it } from 'vitest'
import { DROP_BOARDS } from '@/lib/games/sunflowerdrop/boards'
import { type Box } from './camera'
import { AIM_ZONE, CELL_GAP, cellBoxes, decorShapes, FLY_APART, overlaps, potBoxes } from './decor'
import { C } from './theme'

// 카드 761 D8 — 가까운 배경(판정 없음). '그럴듯하지만 틀린 화면'을 떨어뜨린다:
// ① 배경이 블록·구름 턱·화분과 빛기둥에 겹쳐 놀이 물체처럼 보임 ② 조준 점·비행 경로(흰 점선)가 배경 위에서 안 보임(대비 3:1 미만)
// ③ 조준 화살표가 지나는 말랑이 둘레에 밝은 꽃·나비·밝은 언덕 ④ 판 가운데 띠가 여전히 빈 하늘(가로 셋 중 하나라도 비면 실패 — D7은 실패)
// ⑤ 정원마다 똑같은 그림 ⑥ 나비가 한 줄로 겹치거나 화면 밖 ⑦ 나무·나비가 화면 위 끝에 잘림.

const ALL = DROP_BOARDS.map((b, i) => ({ b, d: decorShapes(b, i) }))
const grow = (x: Box, m: number): Box => ({ x0: x.x0 - m, x1: x.x1 + m, y0: x.y0 - m, y1: x.y1 + m })

const lin = (c: number) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const lum = (c: number[]) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])
const contrast = (a: number[], b: number[]) => {
  const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (hi + 0.05) / (lo + 0.05)
}
/** C.trail(흰색 알파) — 조준 미리보기 점과 비행 화살표가 이 색이다 */
const trailAlpha = Number(/rgba\(255,\s*255,\s*255,\s*([\d.]+)\)/.exec(C.trail)![1])
const trailOver = (bg: number[]) => bg.map((v) => 255 * trailAlpha + v * (1 - trailAlpha))

describe('가까운 배경(정원마다)', () => {
  it('블록·구름 턱(+0.35칸)과 겹치지 않고, 나무·풀숲·꽃·나비는 화분과 빛기둥 기둥에도 겹치지 않는다', () => {
    for (const { b, d } of ALL) {
      const cells = cellBoxes(b).map((c) => grow(c, CELL_GAP - 1e-9))
      const pots = potBoxes(b)
      for (const h of d.hills) for (const c of cells) expect(overlaps(h.box, c), `${b.id} 언덕`).toBe(false)
      for (const [kind, list] of [['tree', d.trees], ['bush', d.bushes], ['flower', d.flowers], ['butterfly', d.flies]] as const) {
        for (const e of list) {
          for (const c of cells) expect(overlaps(e.box, c), `${b.id} ${kind} ↔ 블록`).toBe(false)
          for (const p of pots) expect(overlaps(e.box, p), `${b.id} ${kind} ↔ 화분`).toBe(false)
        }
      }
    }
  })

  it('배경 색은 전부 조준 점·비행 경로(흰 점선)와 3:1 넘게, 조준 자리에 들 수 있는 앞 언덕·나무·풀숲 색은 조준 화살표(노랑~주황)와도 3:1 넘게', () => {
    const fills = [C.hillMid, C.hillNear, C.hillMidRim, C.treeMid, C.trunk, C.bush, C.bushLight, C.flowerRose, C.flowerGold, C.wingRose, C.wingAmber, C.flyBody]
    for (const hex of fills) expect(contrast(trailOver(rgb(hex)), rgb(hex)), `${hex} ↔ 조준 점`).toBeGreaterThanOrEqual(3)
    for (const hex of [C.hillMid, C.treeMid, C.trunk, C.bush, C.bushLight]) {
      for (const arrow of [C.arrowLow, C.arrowHigh]) expect(contrast(rgb(arrow), rgb(hex)), `${hex} ↔ 화살표 ${arrow}`).toBeGreaterThanOrEqual(3)
    }
  })

  it('조준 자리(말랑이 둘레)에는 밝은 덧그림이 없다: 뒤 언덕(밝은 쪽)·꽃·나비 0, 앞 언덕 능선 빛 줄도 거기서 끊긴다', () => {
    for (const { b, d } of ALL) {
      for (const h of d.hills.filter((h) => h.layer === 'back')) expect(overlaps(h.box, AIM_ZONE), `${b.id} 뒤 언덕`).toBe(false)
      for (const e of [...d.flowers, ...d.flies]) expect(overlaps(e.box, AIM_ZONE), b.id).toBe(false)
      for (const h of d.hills) {
        for (const m of h.rim.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)) {
          const [x, y] = [Number(m[1]), Number(m[2])]
          expect(x > AIM_ZONE.x0 && x < AIM_ZONE.x1 && y > AIM_ZONE.y0, `${b.id} 능선 ${x},${y}`).toBe(false)
        }
      }
    }
  })

  it('판 가운데 띠(쉬는 화면 높이 35~85%)를 가로 셋으로 나누면 셋 다 블록·턱이나 배경(언덕·나무·나비)이 있다 — 빈 하늘 칸 0', () => {
    for (const { b, d } of ALL) {
      const c = d.cam
      const band = { y0: c.y + c.h * 0.35, y1: c.y + c.h * 0.85 }
      const things = [...cellBoxes(b), ...d.hills.map((h) => h.box), ...d.trees.map((t) => t.box), ...d.flies.map((f) => f.box)]
      for (let k = 0; k < 3; k++) {
        const third: Box = { x0: c.x + (c.w * k) / 3, x1: c.x + (c.w * (k + 1)) / 3, ...band }
        expect(things.some((t) => overlaps(t, third)), `${b.id} 가로 ${k + 1}/3`).toBe(true)
      }
    }
  })

  it('정원마다 다르다(언덕 자리·나무 모양·나비 자리), 정원마다 앞 언덕 ≥1·나무 1·나비 ≥2, 나비끼리 1.8칸 넘게 떨어짐', () => {
    const sig = ALL.map(({ d }) => JSON.stringify([d.hills.map((h) => [h.layer, h.box.x0.toFixed(1), h.box.y0.toFixed(1)]), d.trees.map((t) => [t.kind, t.x]), d.flies.map((f) => [f.x, f.y])]))
    expect(new Set(sig).size).toBe(ALL.length)
    for (const { b, d } of ALL) {
      expect(d.hills.filter((h) => h.layer === 'front').length, b.id).toBeGreaterThanOrEqual(1)
      expect(d.trees, b.id).toHaveLength(1)
      expect(d.flies.length, b.id).toBeGreaterThanOrEqual(2)
      for (let i = 0; i < d.flies.length; i++) for (let j = i + 1; j < d.flies.length; j++) expect(Math.hypot(d.flies[i].x - d.flies[j].x, d.flies[i].y - d.flies[j].y), b.id).toBeGreaterThanOrEqual(FLY_APART)
    }
    expect(new Set(ALL.map(({ d }) => d.trees[0].kind)).size).toBe(2)
  })

  it('나무·나비는 쉬는 화면 안(위 끝 잘림 0, 가로는 0.3칸까지만 걸침)', () => {
    for (const { b, d } of ALL) {
      const c = d.cam
      for (const e of [...d.trees, ...d.flies]) {
        expect(e.box.y0, `${b.id} 위`).toBeGreaterThanOrEqual(c.y)
        expect(e.box.x0, `${b.id} 왼쪽`).toBeGreaterThanOrEqual(c.x - 0.3)
        expect(e.box.x1, `${b.id} 오른쪽`).toBeLessThanOrEqual(c.x + c.w + 0.3)
      }
    }
  })
})
