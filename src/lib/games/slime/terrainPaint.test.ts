import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { BOUNCE, drawTerrain } from './draw'
import { deltaL, lstar } from './measure'
import { C4_STEPS } from './stage4Candidate'
import { C5_ISLE, STAGE_COLORS } from './stage5Candidate'
import { SLIME_STAGES } from './stages'
import { EN, KO } from './strings'
import { STEP, renderTerrainLayer } from './terrainRender'
import { SKY, type Theme } from './theme'
import { BOARD_H, type Pt, type Stage } from './types'

/**
 * 렌더 S PR(#381, D-1203-19 ④) 회귀 검사. 캔버스가 없는 노드 환경이라 2D 컨텍스트 호출을 기록하는 가짜 컨텍스트로 그리고,
 * 기록된 '불투명 칠'(채운 다각형·굵은 선)로 한 점이 덮였는지 샘플링한다(반투명 그림자·질감은 덮음으로 치지 않는다).
 */
type Shape =
  | { op: 'fill'; style: string; polys: Pt[][]; ellipses: { x: number; y: number; rx: number; ry: number }[] }
  | { op: 'stroke'; style: string; width: number; polys: Pt[][] }

function recorder() {
  const shapes: Shape[] = []
  const calls: string[] = []
  let polys: Pt[][] = []
  let ellipses: { x: number; y: number; rx: number; ry: number }[] = []
  let tx = 0
  let ty = 0
  const stack: [number, number][] = []
  const styleOf = (v: unknown) => (typeof v === 'string' ? v : 'gradient')
  const g = {
    fillStyle: '' as unknown,
    strokeStyle: '' as unknown,
    lineWidth: 1,
    lineJoin: '',
    lineCap: '',
    globalAlpha: 1,
    scale: () => {},
    save: () => stack.push([tx, ty]),
    restore: () => ([tx, ty] = stack.pop() ?? [0, 0]),
    translate: (x: number, y: number) => ((tx += x), (ty += y)),
    beginPath: () => ((polys = []), (ellipses = [])),
    moveTo: (x: number, y: number) => polys.push([{ x: x + tx, y: y + ty }]),
    lineTo: (x: number, y: number) => polys[polys.length - 1]?.push({ x: x + tx, y: y + ty }),
    closePath: () => {},
    clip: () => {},
    rect: (x: number, y: number, w: number, h: number) =>
      polys.push([
        { x: x + tx, y: y + ty },
        { x: x + w + tx, y: y + ty },
        { x: x + w + tx, y: y + h + ty },
        { x: x + tx, y: y + h + ty },
      ]),
    ellipse: (x: number, y: number, rx: number, ry: number) => ellipses.push({ x: x + tx, y: y + ty, rx, ry }),
    arc: (x: number, y: number, r: number) => ellipses.push({ x: x + tx, y: y + ty, rx: r, ry: r }),
    fill: () => shapes.push({ op: 'fill', style: styleOf(g.fillStyle), polys: polys.map((p) => [...p]), ellipses: [...ellipses] }),
    stroke: () => shapes.push({ op: 'stroke', style: styleOf(g.strokeStyle), width: g.lineWidth, polys: polys.map((p) => [...p]) }),
    fillRect: (x: number, y: number, w: number, h: number) => {
      const p = [
        { x: x + tx, y: y + ty },
        { x: x + w + tx, y: y + ty },
        { x: x + w + tx, y: y + h + ty },
        { x: x + tx, y: y + h + ty },
      ]
      shapes.push({ op: 'fill', style: styleOf(g.fillStyle), polys: [p], ellipses: [] })
    },
    createLinearGradient: () => ({ addColorStop: () => {} }),
  }
  const proxy = new Proxy(g, {
    get(t, k) {
      const v = (t as Record<string | symbol, unknown>)[k]
      if (typeof v === 'function') return (...a: unknown[]) => (calls.push(`${String(k)}(${a.map((n) => (typeof n === 'number' ? n.toFixed(2) : String(n))).join(',')})`), (v as (...x: unknown[]) => unknown)(...a))
      return v
    },
    set(t, k, v) {
      calls.push(`${String(k)}=${typeof v === 'object' ? 'gradient' : String(v)}`)
      ;(t as Record<string | symbol, unknown>)[k] = v
      return true
    },
  })
  return { g: proxy as unknown as CanvasRenderingContext2D, shapes, calls }
}

const opaque = (s: string) => s === 'gradient' || /^#[0-9a-f]{6}$/i.test(s)

function inPoly(p: Pt, poly: Pt[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]
    const b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}
function distSeg(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l2 = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}
/** 점 p를 마지막으로 덮은 불투명 칠의 색(없으면 null = 하늘이 비쳐 보인다). */
function paintAt(shapes: Shape[], p: Pt): string | null {
  let last: string | null = null
  for (const s of shapes) {
    if (!opaque(s.style)) continue
    let hit = false
    if (s.op === 'fill') hit = s.polys.some((q) => q.length > 2 && inPoly(p, q)) || s.ellipses.some((e) => ((p.x - e.x) / e.rx) ** 2 + ((p.y - e.y) / e.ry) ** 2 <= 1)
    else hit = s.polys.some((q) => q.some((a, i) => i > 0 && distSeg(p, q[i - 1], a) <= s.width / 2))
    if (hit) last = s.style
  }
  return last
}

let saved: unknown
let rec: ReturnType<typeof recorder>
beforeEach(() => {
  saved = (globalThis as { document?: unknown }).document
  rec = recorder()
  ;(globalThis as { document?: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => rec.g }) }
})
afterEach(() => {
  ;(globalThis as { document?: unknown }).document = saved
})
const paint = (st: Stage) => {
  rec = recorder()
  renderTerrainLayer(st, 390, 1)
  return rec
}

describe('지형 레이어 — 블록 채우기(D-1203-19 ④)', () => {
  it('s-steps 돌 1·돌 2·꽃 턱 안쪽이 하늘이 아니라 칠로 덮인다(빈 기둥 0)', () => {
    const { shapes } = paint(C4_STEPS)
    for (const p of [
      { x: 77, y: 400 }, // 돌 1 몸통 가운데
      { x: 77, y: 200 }, // 돌 1 윗부분
      { x: 193, y: 420 }, // 돌 2 몸통
      { x: 350, y: 420 }, // 꽃 턱 몸통
    ])
      expect(paintAt(shapes, p), `${p.x},${p.y}`).not.toBeNull()
  })
  it('판 가장자리에 붙은 옆면(돌 1, x=4)은 판 밖으로 이어져 기둥 윤곽선이 없다', () => {
    const { shapes } = paint(C4_STEPS)
    expect(paintAt(shapes, { x: 1, y: 300 })).not.toBeNull()
    for (const x of [1, 11]) expect(paintAt(shapes, { x, y: 300 }), String(x)).not.toBe('#5b3a1e') // 가장자리 옆면에 잉크 윤곽선(기둥처럼 보임) 없음
  })
  it('바닥(판 아래 끝)에 풀 모자를 그리지 않는다', () => {
    for (const st of [C4_STEPS, C5_ISLE]) {
      const { shapes } = paint(st)
      const caps = shapes.filter((s) => s.op === 'fill' && s.style === '#5fbf4a' && s.ellipses.some((e) => e.y > BOARD_H - 40))
      expect(caps.length, st.id).toBe(0)
    }
  })
  it('돌 윗면은 #ecd0a2, 몸통은 #6f7a5c(STAGE_COLORS)', () => {
    const { shapes } = paint(C4_STEPS)
    expect(paintAt(shapes, { x: 77, y: 180 })).toBe(STAGE_COLORS.stepTop) // 돌 1 윗면(충돌선 y≈174.5) 바로 밑 띠
    const body = shapes.filter((s) => s.op === 'fill' && s.style === STAGE_COLORS.stepBody)
    expect(body.length).toBeGreaterThan(0)
  })
  it('b-isle: 섬 몸통이 채워지고 섬 안은 동굴(장식)로 칠한다 — 하늘이 비치지 않는다', () => {
    const { shapes } = paint(C5_ISLE)
    expect(paintAt(shapes, { x: 186, y: 270 })).not.toBeNull() // 지붕과 턱 사이(동굴)
    expect(paintAt(shapes, { x: 186, y: 450 })).not.toBeNull() // 턱 아래 몸통
    expect(paintAt(shapes, { x: 186, y: 270 })).not.toBe(paintAt(shapes, { x: 186, y: 450 })) // 동굴은 몸통과 다른 색
  })
  it('기존 풀 스테이지의 지형 레이어 그리기 호출은 main과 같다(렌더 불변)', () => {
    const h = createHash('sha256')
    for (const st of SLIME_STAGES) h.update(st.id + '\n' + paint(st).calls.join('\n'))
    expect(h.digest('hex').slice(0, 16)).toBe(POOL_LAYER_HASH)
  })
})

/** 카드 760 S4 수채·붓 톤 지형 레이어 호출 기록 해시(전후 1~6단계 캡처 확인 후 고정 — 이전 main 8481e93 기준 31745f33f2b5598c). */
const POOL_LAYER_HASH = 'a4add94b5c3d6b58'

describe('튕김판 — 청록 + 크림 후광(D-1203-19 ④)', () => {
  const seg = { a: { x: 260, y: 481 }, b: { x: 384, y: 438 } }
  const layers = () => {
    const r = recorder()
    drawTerrain(r.g, [seg], false, [0], 0)
    // 불투명 선을 굵은 것부터: 맨 바깥 테두리 = 가장 굵은 선
    return r.shapes.filter((s): s is Extract<Shape, { op: 'stroke' }> => s.op === 'stroke' && opaque(s.style)).sort((a, b) => b.width - a.width)
  }
  it('색 토큰은 결정 STAGE_COLORS와 같다', () => {
    expect(BOUNCE.body).toBe(STAGE_COLORS.bounce)
    expect(BOUNCE.glint).toBe(STAGE_COLORS.bounceGlint)
    expect(STEP.body).toBe(STAGE_COLORS.stepBody)
    expect(STEP.top).toBe(STAGE_COLORS.stepTop)
  })
  it('빨강·분홍 계열이 없고 몸통은 청록 #11665f, 맨 바깥은 크림 #fff3dc 후광', () => {
    const ls = layers()
    expect(ls[0].style).toBe('#fff3dc')
    expect(ls.map((l) => l.style)).toContain(STAGE_COLORS.bounce)
    for (const l of ls) expect(['#ff7f6b', '#ffc1b3', '#ffe3da'], l.style).not.toContain(l.style)
  })
  it('안내 문구도 튕김판을 빨강이라 부르지 않는다', () => {
    expect(JSON.stringify([KO, EN])).not.toMatch(/빨간 발판|red pad/i)
  })
  // 색 막(veil>0)을 칠하는 시간대의 하늘 위·아래·바다 토큰마다, 후광·외곽선·몸통 띠 중 하나는 ΔL* ≥30으로 떨어져야 판이 보인다.
  // veil 0(sunset)은 토큰을 칠하지 않고 하늘 에셋이 그대로 보인다 → 캡처 실측 표에서 확인한다.
  const painted = (Object.keys(SKY) as Theme[]).filter((t) => SKY[t].veil > 0)
  it.each(painted)('%s 하늘·바다와 대비 ΔL* ≥30', (t) => {
    const ls = layers().filter((l) => l.width >= 10) // 눈에 띄는 띠(후광·외곽선·몸통)
    for (const bg of [SKY[t].top, SKY[t].bottom, SKY[t].sea]) {
      const best = Math.max(...ls.map((l) => deltaL(l.style, bg)))
      expect(best, `${t} ${bg} ${ls.map((l) => `${l.style} L${lstar(l.style).toFixed(1)}`).join(' ')}`).toBeGreaterThanOrEqual(30)
    }
  })
})
