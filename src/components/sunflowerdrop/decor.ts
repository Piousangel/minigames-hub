import { H, LAUNCH_X, S, type Board } from '@/lib/games/dusksling/engine'
import { GRASS_TOP, POT_TOP, seeded } from './artShapes'
import { restCam, type Box, type Cam } from './camera'

/**
 * Sunflower Drop 가까운 배경(카드 761 D8, 표시만 — 판정 없음). D7 카메라는 탑 높이에 맞춰 잡혀 가로가 남고, 그 남는 자리
 * (말랑이와 탑 사이·말랑이 바깥쪽)가 빈 하늘로 보였다. 그 자리를 정원마다 조금씩 다른 언덕·나무·풀숲·작은 꽃·나비로 채운다.
 * - 놓는 자리: 쉬는 카메라 안에서 말랑이 집(조준 화살표·고무줄 자리)·화분과 빛기둥·블록과 구름 턱을 비켜 '빈 구간'을 찾고, 가장 넓은 구간에
 *   큰 언덕과 나무, 다음 구간에 작은 언덕과 풀숲을 둔다. 나비는 말랑이와 탑 사이 하늘에.
 * - 읽기: 놀이 물체는 모두 갈색 외곽선이 있고, 배경은 외곽선 없는 노을빛 실루엣이다. 색은 조준 점·비행 경로(흰 점선)와 3:1 넘게 대비되는
 *   어두운 쪽만 쓴다(decor.test). 조준 화살표가 지나는 말랑이 둘레에는 밝은 덧그림(꽃·나비)을 두지 않는다.
 */

export interface Hill {
  d: string
  rim: string
  box: Box
  /** 뒤 언덕(밝은 쪽, 조준 자리 밖에만) · 앞 언덕(어두운 쪽) */
  layer: 'back' | 'front'
}
export interface Tree {
  kind: 'round' | 'poplar'
  x: number
  base: number
  r: number
  box: Box
}
export interface Bush {
  puffs: { cx: number; cy: number; r: number }[]
  box: Box
}
export interface Flower {
  x: number
  y: number
  stem: number
  tone: 'rose' | 'gold'
  box: Box
}
export interface Fly {
  x: number
  y: number
  s: number
  tone: 'rose' | 'amber'
  delay: number
  box: Box
}
export interface Decor {
  cam: Cam
  hills: Hill[]
  trees: Tree[]
  bushes: Bush[]
  flowers: Flower[]
  flies: Fly[]
}

const f = (n: number) => +n.toFixed(3)
const HOME_X = LAUNCH_X / S
/** 말랑이 집 둘레(조준 화살표·고무줄·당김 눌림) — 밝은 덧그림 금지, 언덕도 여기선 낮게 */
export const AIM_ZONE: Box = { x0: HOME_X - 2.2, x1: HOME_X + 2.2, y0: GRASS_TOP - 2.9, y1: GRASS_TOP + 0.2 }
const HOME_GAP = 1.15
const POT_GAP = 0.4
/** 블록·구름 턱 둘레 여유 */
export const CELL_GAP = 0.35

/** 나비끼리 떨어진 거리(칸) — 한 줄로 겹쳐 서지 않게 */
export const FLY_APART = 1.8

export const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

/** 판의 블록·턱 칸 상자(판 SVG 좌표) */
export function cellBoxes(board: Board): Box[] {
  return [...board.fixed, ...board.bodies.flatMap((s) => s.cells)].map(([x, y]) => ({ x0: x, x1: x + 1, y0: H - y - 1, y1: H - y }))
}
/** 화분과 빛기둥 기둥(화분 칸 위로 하늘 끝까지) */
export function potBoxes(board: Board): Box[] {
  return board.pots.map((px) => ({ x0: px - POT_GAP, x1: px + 1 + POT_GAP, y0: -Infinity, y1: POT_TOP + 1.3 }))
}

/** 카메라 가로 구간에서 말랑이 집·화분을 뺀 빈 구간들(넓은 순) */
function freeSpans(cam: Cam, board: Board): [number, number][] {
  const home: [number, number] = [HOME_X - HOME_GAP, HOME_X + HOME_GAP]
  const blocked = [home, ...board.pots.map((px): [number, number] => [px - POT_GAP, px + 1 + POT_GAP])].sort((a, b) => a[0] - b[0])
  const out: [number, number][] = []
  let x = cam.x
  for (const [a, b] of blocked) {
    if (a > x) out.push([x, Math.min(a, cam.x + cam.w)])
    x = Math.max(x, b)
  }
  if (x < cam.x + cam.w) out.push([x, cam.x + cam.w])
  return out.filter(([a, b]) => b - a > 0.8).sort((p, q) => q[1] - q[0] - (p[1] - p[0]))
}

/** 둥근 언덕: [a, b]에 걸친 둥근 등성이(꼭대기는 lean 쪽), 높이 h(풀 윗면에서). 표면 y를 돌려주는 함수도 함께 */
function hill(a: number, b: number, h: number, lean: number, layer: Hill['layer']) {
  const at = (x: number) => {
    if (x <= a || x >= b) return GRASS_TOP
    const t = (x - a) / (b - a)
    const u = t < lean ? (t / lean) * 0.5 : 0.5 + ((t - lean) / (1 - lean)) * 0.5
    return GRASS_TOP + 0.05 - h * Math.sin(Math.PI * u) ** 1.15
  }
  const pts: string[] = []
  const n = 28
  // 능선 빛 줄은 조준 자리에서 끊는다(밝은 줄 위로 조준 화살표가 지나지 않게)
  let rim = ''
  let pen = false
  for (let i = 0; i <= n; i++) {
    const x = a + ((b - a) * i) / n
    const y = at(x)
    pts.push(`${f(x)} ${f(y)}`)
    const onRim = i >= 4 && i <= n - 4 && !(x > AIM_ZONE.x0 - 0.1 && x < AIM_ZONE.x1 + 0.1 && y > AIM_ZONE.y0 - 0.1)
    if (onRim) rim += `${pen ? 'L' : 'M'}${f(x)} ${f(y)}`
    pen = onRim
  }
  const top = Math.min(...Array.from({ length: n + 1 }, (_, i) => at(a + ((b - a) * i) / n)))
  return {
    shape: { d: `M${f(a)} ${f(H + 0.5)}L${pts.join('L')}L${f(b)} ${f(H + 0.5)}Z`, rim, box: { x0: a, x1: b, y0: top, y1: GRASS_TOP + 0.1 }, layer },
    at,
    peak: a + (b - a) * lean,
  }
}

function treeBox(kind: Tree['kind'], x: number, base: number, r: number): Box {
  return kind === 'round'
    ? { x0: x - r * 1.25, x1: x + r * 1.27, y0: base - 0.5 - r * 1.9, y1: base }
    : { x0: x - r * 1.0, x1: x + r * 1.62, y0: base - 0.35 - r * 3.2, y1: base }
}

/**
 * 정원 하나의 가까운 배경. garden = 정원 번호(0부터) — 씨앗과 나무 모양이 정원마다 달라진다.
 * 쉬는 카메라(restCam) 안을 채우고, 비행 카메라가 물러나 보이는 바깥은 원래 하늘·먼 언덕이 그대로 보인다.
 */
export function decorShapes(board: Board, garden: number): Decor {
  const cam = restCam(board)
  const rnd = seeded(7610 + garden * 97)
  const cells = cellBoxes(board).map((b) => ({ x0: b.x0 - CELL_GAP, x1: b.x1 + CELL_GAP, y0: b.y0 - CELL_GAP, y1: b.y1 + CELL_GAP }))
  const pots = potBoxes(board)
  const clear = (b: Box) => !cells.some((c) => overlaps(b, c)) && !pots.some((p) => overlaps(b, p))
  const spans = freeSpans(cam, board)
  const hills: Hill[] = []
  const trees: Tree[] = []
  const bushes: Bush[] = []
  const flowers: Flower[] = []
  const flies: Fly[] = []
  const contentX = cells.length ? (Math.min(...cells.map((c) => c.x0)) + Math.max(...cells.map((c) => c.x1))) / 2 : cam.x + cam.w / 2

  spans.slice(0, 2).forEach(([a, b], k) => {
    const w = b - a
    const big = k === 0
    const outward = Math.sign((a + b) / 2 - HOME_X) || 1
    if (big) {
      // 뒤 언덕: 빈 구간 바깥쪽으로 비켜 더 높게(밝은 색 — 조준 자리 밖), 앞 언덕: 구간보다 넓게 낮고 어둡게(가장자리는 말랑이·화분 뒤로 스민다)
      const ba = outward > 0 ? a + w * 0.25 : a - 1.2
      const bb = outward > 0 ? b + 1.2 : b - w * 0.25
      const back = hill(ba, bb, Math.min(4.6, 0.7 * (bb - ba)), outward > 0 ? 0.58 : 0.42, 'back')
      if (!overlaps(back.shape.box, AIM_ZONE)) hills.push(back.shape)
    }
    const a2 = big ? a - 1.4 : a + 0.1
    const b2 = big ? b + 1.4 : b - 0.1
    const h = big ? Math.min(3.3, 0.45 * (b2 - a2)) : Math.min(1.7, 0.45 * (b2 - a2))
    const lean = 0.42 + rnd() * 0.16
    const hl = hill(a2, b2, h, lean, 'front')
    hills.push(hl.shape)
    // 나무: 큰 언덕 꼭대기에서 말랑이 반대쪽으로 조금 비켜(정원마다 둥근 나무·미루나무 번갈아)
    if (big) {
      const kind: Tree['kind'] = garden % 2 === 0 ? 'round' : 'poplar'
      for (const shift of [0.12, 0.0, 0.25, -0.12]) {
        const x = f(hl.peak + outward * w * shift)
        const base = f(hl.at(x) + 0.12)
        const r = f(kind === 'round' ? 0.95 + rnd() * 0.15 : 0.5 + rnd() * 0.08)
        const box = treeBox(kind, x, base, r)
        if (box.x0 >= cam.x - 0.3 && box.x1 <= cam.x + cam.w + 0.3 && box.y0 >= cam.y + 0.8 && clear(box)) {
          trees.push({ kind, x, base, r, box })
          break
        }
      }
    }
    // 풀숲: 언덕 양 어깨에 하나씩(작은 언덕은 꼭대기에 하나)
    const spots = big ? [a2 + (b2 - a2) * 0.2, a2 + (b2 - a2) * 0.8] : [a2 + (b2 - a2) * (0.45 + rnd() * 0.1)]
    for (const sx of spots) {
      const y = hl.at(sx) + 0.08
      const r = 0.3 + rnd() * 0.12
      const puffs = [
        { cx: f(sx - r * 0.9), cy: f(y - r * 0.55), r: f(r * 0.72) },
        { cx: f(sx + r * 0.85), cy: f(y - r * 0.5), r: f(r * 0.68) },
        { cx: f(sx), cy: f(y - r * 0.85), r: f(r) },
      ]
      const box = { x0: sx - r * 1.6, x1: sx + r * 1.55, y0: y - r * 1.85, y1: y }
      if (clear(box) && !trees.some((t) => overlaps(box, t.box))) bushes.push({ puffs, box })
    }
    // 작은 꽃: 언덕 표면을 따라 드문드문(조준 자리 밖)
    const n = big ? 6 : 3
    for (let i = 0; i < n; i++) {
      const x = f(a2 + (b2 - a2) * ((i + 0.5 + (rnd() - 0.5) * 0.5) / n))
      const stem = f(0.2 + rnd() * 0.12)
      const y = f(hl.at(x) + 0.06)
      const box = { x0: x - 0.12, x1: x + 0.12, y0: y - stem - 0.12, y1: y }
      if (!overlaps(box, AIM_ZONE) && clear(box) && !trees.some((t) => overlaps(box, t.box)) && !bushes.some((bb) => overlaps(box, bb.box))) flowers.push({ x, y, stem, tone: (i + garden) % 3 === 0 ? 'gold' : 'rose', box })
    }
  })

  // 나비 셋: 큰 언덕 위 하늘, 말랑이와 블록 사이 하늘(카메라 가운데 띠), 그보다 조금 높이
  const mid = cam.y + cam.h * 0.48
  const top0 = hills.length ? Math.min(...hills.map((h) => h.box.y0)) : mid
  const hx = hills.length ? (hills[hills.length - 1].box.x0 + hills[hills.length - 1].box.x1) / 2 : cam.x + cam.w * 0.3
  const want: [number, number][] = [
    [hx + (rnd() - 0.5), Math.min(top0, trees[0]?.box.y0 ?? top0) - 1.3],
    [(HOME_X + contentX) / 2 + (rnd() - 0.5) * 0.8, mid + 0.6],
    // 셋째는 앞의 둘에서 가장 먼 카메라 가로 자리(4등분 점 중)
    [
      [0.2, 0.4, 0.6, 0.8]
        .map((t) => cam.x + cam.w * t)
        .reduce((best, x) => {
          const far = (v: number) => Math.min(Math.abs(v - hx), Math.abs(v - (HOME_X + contentX) / 2))
          return far(x) > far(best) ? x : best
        }),
      mid - 1.4,
    ],
  ]
  want.forEach(([x0, y0], i) => {
    for (const [dx, dy] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8], [1.4, 0.6], [-1.4, 0.6]]) {
      const x = f(Math.min(cam.x + cam.w - 0.6, Math.max(cam.x + 0.6, x0 + dx)))
      const y = f(Math.max(cam.y + 0.9, y0 + dy))
      const s = f(0.46 + rnd() * 0.08)
      const box = { x0: x - s, x1: x + s, y0: y - s * 0.8, y1: y + s * 0.8 }
      if (clear(box) && !overlaps(box, AIM_ZONE) && !trees.some((t) => overlaps(box, t.box)) && !flies.some((o) => Math.hypot(o.x - x, o.y - y) < FLY_APART)) {
        flies.push({ x, y, s, tone: (i + garden) % 2 === 0 ? 'rose' : 'amber', delay: f(i * 0.9 + rnd() * 0.6), box })
        break
      }
    }
  })
  return { cam, hills, trees, bushes, flowers, flies }
}

/** 나비 날개(한쪽, 몸 가운데가 원점·오른쪽 날개) — 둥근 위 날개와 작은 아래 날개, 위 날개 무늬 점 */
export const WING = 'M0.02 -0.05C0.12 -0.62 0.72 -0.92 0.98 -0.62C1.18 -0.36 0.86 -0.06 0.02 -0.05ZM0.02 0.02C0.5 0.02 0.78 0.2 0.66 0.5C0.54 0.78 0.16 0.6 0.02 0.02Z'
export const WING_SPOT = { cx: 0.62, cy: -0.5, r: 0.14 }
export const ANTENNAE = 'M-0.03 -0.3Q-0.12 -0.62 -0.3 -0.72M0.03 -0.3Q0.12 -0.62 0.3 -0.72'
