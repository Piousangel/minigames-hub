import { describe, expect, it } from 'vitest'
import { DROP_BOARDS } from '@/lib/games/sunflowerdrop/boards'
import { allShots, H, initialBodies, preview, S, simulate, W, type Board } from '@/lib/games/dusksling/engine'
import {
  ASPECT,
  BASE_CAM,
  CAM_BOTTOM,
  CAM_RETURN_MS,
  camAt,
  camBox,
  contentBox,
  facesLeft,
  flightCams,
  HEADROOM,
  restCam,
  viewBoxOf,
  zoomOf,
  type Box,
  type Cam,
} from './camera'

// 카드 761 D7 — 정원별 카메라(viewBox만). '그럴듯하지만 틀린 화면'을 떨어뜨린다:
// ① 카메라를 당겨 키우다 가장 높은 블록·턱·화분·말랑이 집 자리가 잘림 ② 비율이 15:14가 아니라 판 요소 크기·끌기 환산이 정원마다 달라짐
// ③ 확대가 사실상 0(예전 화면 그대로) ④ 조준 미리보기·비행 경로가 화면 밖으로 잘림(높은 포물선·옆으로 빗나감)
// ⑤ 비행 카메라가 한 프레임에 튀거나, 맞은 뒤 쉬는 카메라로 안 돌아옴.

const PREVIEW_TICKS = 14 // SunflowerDrop.tsx와 같은 값
const inside = (b: Box, c: Cam, eps = 1e-9) => b.x0 >= c.x - eps && b.x1 <= c.x + c.w + eps && b.y0 >= c.y - eps && b.y1 <= c.y + c.h + eps
const tallestTop = (b: Board) => Math.min(...[...b.fixed, ...b.bodies.flatMap((s) => s.cells)].map(([, y]) => H - y - 1))

describe('쉬는 카메라(정원마다)', () => {
  it('비율은 판 요소와 같은 15:14, 아래 끝은 땅 띠, 가로는 정원 안(0~15)', () => {
    for (const b of DROP_BOARDS) {
      const c = restCam(b)
      expect(c.w / c.h, b.id).toBeCloseTo(ASPECT, 9)
      expect(c.y + c.h, b.id).toBeCloseTo(CAM_BOTTOM, 9)
      expect(c.x, b.id).toBeGreaterThanOrEqual(-1e-9)
      expect(c.x + c.w, b.id).toBeLessThanOrEqual(W + 1e-9)
      expect(viewBoxOf(c)).toMatch(/^-?[\d.]+ [\d.]+ [\d.]+ [\d.]+$/)
    }
  })

  it('가장 높은 블록·턱(위 여유 0.3칸), 화분과 빛, 말랑이 집 자리가 전부 화면 안 — 잘림 0', () => {
    for (const b of DROP_BOARDS) {
      const c = restCam(b)
      expect(inside(contentBox(b), c), b.id).toBe(true)
      // 상수를 바꿔도 잡히게 값으로 고정(맞음 찌그러짐 1.1배 + 봉오리 꽃잎 외곽선)
      expect(HEADROOM).toBe(0.3)
      expect(tallestTop(b) - c.y, `${b.id} 가장 높은 몸 위 여유`).toBeGreaterThanOrEqual(0.3 - 1e-9)
      // 모든 칸(턱·몸) 하나하나도 안
      for (const [x, y] of [...b.fixed, ...b.bodies.flatMap((s) => s.cells)]) expect(inside({ x0: x, x1: x + 1, y0: H - y - 1, y1: H - y }, c), `${b.id} ${x},${y}`).toBe(true)
    }
  })

  it('모든 정원이 예전(15칸 폭)보다 크게 보인다 — 정원 1·2 ≥1.15배, 3·4 ≥1.08배, 5 ≥1.25배', () => {
    const z = DROP_BOARDS.map((b) => +zoomOf(restCam(b)).toFixed(3))
    expect(zoomOf(BASE_CAM)).toBe(1)
    expect(z[0]).toBeGreaterThanOrEqual(1.15)
    expect(z[1]).toBeGreaterThanOrEqual(1.15)
    expect(z[2]).toBeGreaterThanOrEqual(1.08)
    expect(z[3]).toBeGreaterThanOrEqual(1.08)
    expect(z[4]).toBeGreaterThanOrEqual(1.25)
  })

  it('정원마다 핌 해답 조준(첫 점프)의 미리보기 점선이 쉬는 화면 안', () => {
    for (const b of DROP_BOARDS) {
      const c = restCam(b)
      const bodies = initialBodies(b)
      let blooms = 0
      for (const s of allShots()) {
        if (simulate(b, bodies, s).verdict !== 'bloom') continue
        blooms++
        for (const p of preview(b, bodies, s, PREVIEW_TICKS)) {
          const x = p.x / S
          const y = H - p.y / S
          expect(inside({ x0: x, x1: x, y0: y, y1: y }, c), `${b.id} ${s.a}/${s.p}`).toBe(true)
        }
      }
      expect(blooms, b.id).toBeGreaterThan(0)
    }
  })

  it('말랑이는 정원 내용 쪽을 본다(정원 3만 왼쪽)', () => {
    expect(DROP_BOARDS.map(facesLeft)).toEqual([false, false, true, false, false])
  })
})

describe('비행 카메라 — 어떤 점프도 경로가 잘리지 않는다', () => {
  it('정원마다 2,093가지 첫 점프 전부: 정원 안(0~15, 땅 위)의 경로 점은 그 틱 카메라 안(가장자리 여유 ≥0.2칸), 카메라는 한 틱에 1.2칸 넘게 튀지 않는다', () => {
    for (const b of DROP_BOARDS) {
      const rest = restCam(b)
      const bodies = initialBodies(b)
      let widened = 0
      let worst = Infinity
      for (const s of allShots()) {
        const r = simulate(b, bodies, s)
        const cut = r.hit ? r.hit.t : r.trace.length - 1
        const cams = flightCams(rest, r.trace, cut)
        expect(cams).toHaveLength(cut + 1)
        expect(cams[0], `${b.id} ${s.a}/${s.p} 첫 틱은 쉬는 카메라`).toEqual(rest)
        if (cams[cut] !== rest) widened++
        for (let i = 0; i <= cut; i++) {
          const x = r.trace[i].x / S
          const y = H - r.trace[i].y / S
          if (i > 0) {
            const a = cams[i - 1]
            const d = Math.max(Math.abs(a.x - cams[i].x), Math.abs(a.y - cams[i].y), Math.abs(a.w - cams[i].w), Math.abs(a.h - cams[i].h))
            expect(d, `${b.id} ${s.a}/${s.p} 틱 ${i} 카메라 튐`).toBeLessThanOrEqual(1.2)
          }
          if (x < 0 || x > W || y > CAM_BOTTOM - 0.2) continue // 판 밖으로 나감 · 흙 속(땅에 박힘)
          const c = cams[i]
          const m = Math.min(x - c.x, c.x + c.w - x, y - c.y, c.y + c.h - y)
          worst = Math.min(worst, m)
          expect(m, `${b.id} ${s.a}/${s.p} 틱 ${i} (${x.toFixed(2)}, ${y.toFixed(2)})`).toBeGreaterThanOrEqual(0.2)
        }
      }
      // 실제로 물러나는 점프가 있다(높은 포물선·옆으로 빗나감)
      expect(widened, b.id).toBeGreaterThan(0)
      expect(worst, b.id).toBeGreaterThanOrEqual(0.2)
    }
  })

  it('맞은 뒤 CAM_RETURN_MS 동안 마지막 비행 카메라 → 쉬는 카메라로(중간은 둘 사이), 줄인 움직임은 비행 카메라를 쓰지 않는다(부르는 쪽)', () => {
    const b = DROP_BOARDS[4]
    const rest = restCam(b)
    const r = simulate(b, initialBodies(b), { a: 90, p: 15 }) // 곧게 위로 — 하늘 높이 올랐다 떨어진다
    const cut = r.hit ? r.hit.t : r.trace.length - 1
    const cams = flightCams(rest, r.trace, cut)
    const wide = cams[cut]
    expect(wide.h).toBeGreaterThan(rest.h + 3)
    expect(camAt(rest, cams, 5, -1)).toEqual(cams[5])
    expect(camAt(rest, cams, 9999, -1)).toEqual(wide)
    expect(camAt(rest, cams, cut, 0)).toEqual(wide)
    const mid = camAt(rest, cams, cut, CAM_RETURN_MS / 2)
    expect(mid.h).toBeLessThan(wide.h)
    expect(mid.h).toBeGreaterThan(rest.h)
    expect(mid.w / mid.h).toBeCloseTo(ASPECT, 9)
    expect(camAt(rest, cams, cut, CAM_RETURN_MS)).toEqual(rest)
    expect(camAt(rest, [], 3, 10)).toEqual(rest)
    expect(inside(camBox(rest), wide)).toBe(true)
  })
})
