import { describe, expect, it } from 'vitest'
import { H, W } from '@/lib/games/dusksling/engine'
import { DROP_BOARDS } from '@/lib/games/sunflowerdrop/boards'
import { BLOCK_LOOK, GRASS_TOP, ledgeRuns, POT_TOP, skyShapes, stageShapes } from './artShapes'
import { CROP_TOP } from './layout'

// 카드 761 D6 — 그림 좌표가 판 정보와 어긋나는 것을 떨어뜨린다: ① 이어진 구름 턱이 칸마다 따로 그려지거나 칸이 빠짐
// ② 빛기둥이 화분 열·턱 아래 띠와 어긋남 ③ 블록 재질 그림이 색 말고는 같음 ④ 별·먼 정원이 보이는 판 밖에 그려짐.
describe('Sunflower Drop 그림 좌표', () => {
  it('재질 그림은 셋 다 다른 모습·무늬·둥글기', () => {
    const looks = Object.values(BLOCK_LOOK)
    for (const k of ['look', 'pattern', 'radius'] as const) expect(new Set(looks.map((l) => l[k])).size).toBe(3)
  })

  it('구름 턱: 같은 줄에서 이어진 칸은 구름 하나, 떨어진 칸은 따로 — 모든 판의 고정 칸을 빠짐없이 덮는다', () => {
    expect(ledgeRuns([[1, 9], [2, 9], [3, 9], [4, 9]])).toEqual([{ x0: 1, x1: 5, y: 9 }])
    expect(ledgeRuns([[5, 3], [2, 3], [3, 3], [9, 6]])).toEqual([
      { x0: 9, x1: 10, y: 6 },
      { x0: 2, x1: 4, y: 3 },
      { x0: 5, x1: 6, y: 3 },
    ])
    for (const b of DROP_BOARDS) {
      const covered = ledgeRuns(b.fixed).flatMap((r) => Array.from({ length: r.x1 - r.x0 }, (_, i) => `${r.x0 + i},${r.y}`))
      expect(covered.sort(), b.id).toEqual(b.fixed.map(([x, y]) => `${x},${y}`).sort())
    }
  })

  it('빛기둥: 화분 열마다 하나, 가장 낮은 턱 아래에서 화분 테두리까지', () => {
    for (const b of DROP_BOARDS) {
      const s = stageShapes(b)
      expect(s.bandTop, b.id).toBe(H - Math.min(...b.fixed.map(([, y]) => y)))
      expect(s.beams.map((x) => x.px), b.id).toEqual(b.pots)
      for (const beam of s.beams) {
        const ys = beam.outer.split(' ').map((p) => Number(p.split(',')[1]))
        expect(Math.min(...ys)).toBeCloseTo(s.bandTop, 5)
        expect(Math.max(...ys)).toBeCloseTo(POT_TOP, 5)
      }
      expect(s.ledges).toHaveLength(ledgeRuns(b.fixed).length)
    }
    // 화분 테두리는 풀 윗면보다 조금 위, 땅 줄(H − 1) 안
    expect(POT_TOP).toBeLessThan(GRASS_TOP)
    expect(GRASS_TOP).toBeGreaterThan(H - 1.1)
  })

  it('하늘 층은 매번 같고(정해진 씨앗), 별은 보이는 판 안 위쪽에만', () => {
    const a = skyShapes()
    expect(skyShapes()).toEqual(a)
    expect(a.stars.length).toBeGreaterThanOrEqual(20)
    for (const s of a.stars) {
      expect(s.x).toBeGreaterThan(0)
      expect(s.x).toBeLessThan(W)
      expect(s.y).toBeGreaterThan(CROP_TOP)
      expect(s.y).toBeLessThan(CROP_TOP + 8)
    }
  })
})
