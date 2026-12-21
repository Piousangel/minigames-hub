import { describe, expect, it } from 'vitest'
import { TERRAIN_PALETTE, chainsOf, grassScallopCenters, landformsOf, strataPolyline, woodGrainLines } from './terrainRender'
import { SLIME_STAGES } from './stages'

const seg = (ax: number, ay: number, bx: number, by: number) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by } })

describe('지형 체인·종류', () => {
  it('끝점이 이어진 선분은 하나의 체인이 된다(순서·방향 무관)', () => {
    const t = [seg(0, 0, 10, 0), seg(20, 5, 10, 0), seg(20, 5, 30, 9), seg(100, 100, 100, 200)]
    const c = chainsOf(t)
    expect(c.length).toBe(2)
    expect(c[0].length).toBe(4) // 0,0 → 10,0 → 20,5 → 30,9
    expect(c[1].length).toBe(2)
  })
  it('skip(튕기는 벽)은 체인에서 빠진다', () => {
    expect(chainsOf([seg(0, 0, 10, 0), seg(50, 50, 60, 60)], [1]).length).toBe(1)
  })
  it('가로로 긴 체인은 ridge, 세로로 선 것은 slab', () => {
    const forms = landformsOf({ ...SLIME_STAGES[0], terrain: [seg(0, 500, 200, 500), seg(300, 300, 300, 560)], bouncy: undefined })
    expect(forms.map((f) => f.kind)).toEqual(['ridge', 'slab'])
  })
  it('모든 스테이지의 충돌 선분이 하나도 빠짐없이 체인에 들어간다(튕기는 벽 제외)', () => {
    for (const st of SLIME_STAGES) {
      const skip = st.bouncy ?? []
      const need = st.terrain.length - skip.length
      const got = chainsOf(st.terrain, skip).reduce((n, c) => n + (c.length - 1), 0)
      expect(got, st.id).toBe(need)
    }
  })
})

describe('지형 수채 질감 보조 함수(카드 760 S4)', () => {
  const fixedRand = () => 0.5
  it('grassScallopCenters: 짧은 선분은 비우고, 완만한 선분은 윗면 아래에 유기적 풀 물결을 배치한다', () => {
    expect(grassScallopCenters({ x: 0, y: 100 }, { x: 4, y: 100 }, fixedRand)).toEqual([])
    const pts = grassScallopCenters({ x: 0, y: 500 }, { x: 100, y: 500 }, fixedRand)
    expect(pts.length).toBeGreaterThanOrEqual(5)
    for (const p of pts) {
      expect(p.x).toBeGreaterThan(0)
      expect(p.x).toBeLessThan(100)
      expect(p.y).toBeGreaterThan(500)
      expect(p.rx).toBeGreaterThan(0)
      expect(p.ry).toBeGreaterThan(0)
    }
  })
  it('strataPolyline: x0~x1을 부드럽게 잇는 물결 점열을 만든다', () => {
    const pts = strataPolyline(10, 210, 300, fixedRand)
    expect(pts.length).toBeGreaterThanOrEqual(5)
    expect(pts[0].x).toBe(10)
    expect(pts[pts.length - 1].x).toBe(210)
    for (const p of pts) expect(Math.abs(p.y - 300)).toBeLessThanOrEqual(6)
  })
  it('woodGrainLines: 나무 기둥 세로 결 3가닥(하이라이트 1 + 음영 2)을 돌려준다', () => {
    expect(woodGrainLines([{ x: 10, y: 10 }], fixedRand)).toEqual([])
    const grains = woodGrainLines([{ x: 200, y: 280 }, { x: 200, y: 560 }], fixedRand)
    expect(grains).toHaveLength(3)
    expect(grains.filter((g) => g.highlight)).toHaveLength(1)
    expect(TERRAIN_PALETTE.wood).toHaveLength(3)
  })
})
