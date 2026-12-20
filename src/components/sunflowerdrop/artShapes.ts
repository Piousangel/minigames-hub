import { H, ledgeMin, type Board, type Cell, type Mat } from '@/lib/games/dusksling/engine'
import { CROP_TOP } from './layout'
import { C } from './theme'

/**
 * Sunflower Drop 그림 좌표(카드 761 D6) — 판 좌표(1칸 = 1)로 모양만 계산하는 순수 함수. 그리는 쪽은 art.tsx.
 * 엔진 칸·충돌과는 무관하다(표시만). 정적 층(skyShapes·cloudShapes·stageShapes)은 art.tsx의 memo 층이 렌더할 때만 부른다 —
 * 그래서 이 함수들이 불린 횟수 = 그 층이 다시 그려진 횟수다(art.test가 이것으로 '매 프레임 다시 그리지 않음'을 고정한다).
 */

export type Look = 'jelly' | 'wood' | 'stone'
export type Pattern = 'flower' | 'grain' | 'brick'
export interface BlockLook {
  look: Look
  /** 색 말고도 구분되는 무늬(색맹): 젤리 = 가운데 꽃 무늬, 나무 = 긴 방향 판자 이음·나뭇결·옹이, 돌 = 어긋난 벽돌 줄눈 */
  pattern: Pattern
  /** 모서리 둥글기 — 젤리는 둥글고 나무는 조금, 돌은 거의 각진다(모양으로도 구분) */
  radius: number
  fill: string
  light: string
  deep: string
  mark: string
}

/** 블록 그림 안쪽 여백(칸 가장자리에서)과 외곽선 두께. 카드 761 D8: 여백 0.05 → 0.03 — 외곽선까지 그림이 칸을 꽉 채운다(1.0칸, 예전 0.96) */
export const BLOCK_INSET = 0.03
export const BLOCK_OUTLINE = 0.06
/** 블록 그림 한 변(칸) = 칸 − 여백 둘 + 외곽선 */
export const blockDrawn = (inset = BLOCK_INSET) => 1 - 2 * inset + BLOCK_OUTLINE

/** 재질 → 블록 그림. 색 계열은 예전(분홍·갈색·토분색)과 같아 먼지 색·소리·힌트 글과 그대로 맞는다. */
export const BLOCK_LOOK: Record<Mat, BlockLook> = {
  petal: { look: 'jelly', pattern: 'flower', radius: 0.3, fill: C.jelly, light: C.jellyLight, deep: C.jellyDeep, mark: C.jellyMark },
  earth: { look: 'wood', pattern: 'grain', radius: 0.1, fill: C.wood, light: C.woodLight, deep: C.woodDeep, mark: C.woodSeam },
  clay: { look: 'stone', pattern: 'brick', radius: 0.03, fill: C.stone, light: C.stoneLight, deep: C.stoneDeep, mark: C.mortar },
}

const f = (n: number) => +n.toFixed(3)

/** 끝이 뾰족한 꽃잎·잎(중심에서 각도 a° 방향, 거리 d0~d1, 가운데 폭 ≈ w). transform 없이 좌표로 그린다. */
export function petalPath(cx: number, cy: number, aDeg: number, d0: number, d1: number, w: number): string {
  const a = (aDeg * Math.PI) / 180
  const ux = Math.cos(a)
  const uy = Math.sin(a)
  const mx = cx + (ux * (d0 + d1)) / 2
  const my = cy + (uy * (d0 + d1)) / 2
  const bx = cx + ux * d0
  const by = cy + uy * d0
  const tx = cx + ux * d1
  const ty = cy + uy * d1
  return `M${f(bx)} ${f(by)}Q${f(mx - uy * w)} ${f(my + ux * w)} ${f(tx)} ${f(ty)}Q${f(mx + uy * w)} ${f(my - ux * w)} ${f(bx)} ${f(by)}Z`
}

/** 네 갈래 반짝임 */
export function sparklePath(x: number, y: number, s: number): string {
  return `M${f(x)} ${f(y - s)}Q${f(x)} ${f(y)} ${f(x + s)} ${f(y)}Q${f(x)} ${f(y)} ${f(x)} ${f(y + s)}Q${f(x)} ${f(y)} ${f(x - s)} ${f(y)}Q${f(x)} ${f(y)} ${f(x)} ${f(y - s)}Z`
}

/** 해바라기 씨앗 자리(황금각 나선) */
export function seedDots(cx: number, cy: number, rMax: number, n: number): { x: number; y: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const r = rMax * Math.sqrt((i + 0.5) / n)
    const t = i * 2.39996
    return { x: f(cx + Math.cos(t) * r), y: f(cy + Math.sin(t) * r) }
  })
}

/** 정해진 씨앗의 가짜 난수(별·자갈 자리가 매번 같게) */
export function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

type P = readonly [number, number]
/** 점들을 지나는 부드러운 능선(Catmull-Rom → 3차 베지어) */
function ridgeCurve(pts: readonly P[]): string {
  let d = `M${pts[0][0]} ${pts[0][1]}`
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]
    const p1 = pts[i]
    const p2 = pts[i + 1]
    const p3 = pts[Math.min(pts.length - 1, i + 2)]
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${p2[0]} ${p2[1]}`
  }
  return d
}
/** 능선 아래를 닫은 언덕 모양 */
const ridgePath = (pts: readonly P[], bottom: number) => `${ridgeCurve(pts)}L${pts[pts.length - 1][0]} ${bottom}L${pts[0][0]} ${bottom}Z`
function ridgeY(pts: readonly P[], x: number): number {
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[i + 1]
    if (x >= x0 && x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
  }
  return pts[pts.length - 1][1]
}

/** 땅: 풀 윗면(말랑이 발이 닿는 선)과 흙 층 */
export const GRASS_TOP = 16.95
/** 화분 테두리 윗면 — 핀 해바라기 줄기가 여기 흙까지 내려온다 */
export const POT_TOP = 16.7

const FAR_RIDGE: readonly P[] = [[-1, 15.4], [1.5, 14.6], [4, 14.95], [6.5, 14.3], [9, 14.05], [11.5, 14.45], [14, 14.0], [16, 14.5]]
const NEAR_RIDGE: readonly P[] = [[-1, 16.3], [1, 15.75], [3, 15.9], [5, 16.35], [7, 16.5], [9, 16.15], [11, 15.75], [13, 15.65], [16, 16.1]]

/** 하늘 층: 별·지는 해·먼 언덕·나무·울타리 실루엣. 판 정보보다 눈에 덜 띄게 외곽선 없이 낮은 대비로. */
export function skyShapes() {
  const rnd = seeded(761)
  const stars = Array.from({ length: 30 }, () => {
    const x = f(0.3 + rnd() * 14.4)
    const y = f(CROP_TOP + 0.25 + rnd() * 7.2)
    return { x, y, r: f(0.022 + rnd() * 0.04), o: f(Math.min(0.85, Math.max(0.2, 0.9 - (y - CROP_TOP) / 8.5))) }
  })
  const sparkles = (
    [
      [2.1, 5.0, 0.14],
      [9.4, 4.7, 0.11],
      [12.4, 6.7, 0.12],
      [5.4, 7.5, 0.09],
      [0.9, 8.6, 0.08],
    ] as const
  ).map(([x, y, s]) => sparklePath(x, y, s))
  const trees = (
    [
      [1.15, 0.44, 'round'],
      [2.0, 0.3, 'round'],
      [10.55, 0.34, 'tall'],
      [11.35, 0.48, 'round'],
      [13.0, 0.36, 'tall'],
      [13.8, 0.42, 'round'],
    ] as const
  ).map(([x, r, kind]) => ({ x, r, kind, base: f(ridgeY(NEAR_RIDGE, x) + 0.12) }))
  const picket = (x: number) => `M${f(x)} ${GRASS_TOP}V${f(GRASS_TOP - 0.42)}L${f(x + 0.055)} ${f(GRASS_TOP - 0.52)}L${f(x + 0.11)} ${f(GRASS_TOP - 0.42)}V${GRASS_TOP}Z`
  const span = (x0: number, x1: number) => {
    let d = ''
    for (let x = x0; x <= x1 + 1e-6; x += 0.3) d += picket(x)
    return `${d}M${x0 - 0.05} ${f(GRASS_TOP - 0.34)}h${f(x1 - x0 + 0.21)}v0.06h${f(-(x1 - x0 + 0.21))}ZM${x0 - 0.05} ${f(GRASS_TOP - 0.17)}h${f(x1 - x0 + 0.21)}v0.06h${f(-(x1 - x0 + 0.21))}Z`
  }
  return {
    stars,
    sparkles,
    sun: { cx: 4.3, cy: 15.15, r: 0.95, glow: 3.1 },
    farRidge: ridgePath(FAR_RIDGE, H + 0.5),
    farRim: ridgeCurve(FAR_RIDGE),
    nearRidge: ridgePath(NEAR_RIDGE, H + 0.5),
    trees,
    fence: span(2.4, 6.0) + span(8.9, 10.1),
  }
}

/** 떠다니는 구름 두 겹(먼 겹 느리게·가까운 겹 빠르게 = 시차). 판 두 장 폭(0~30)에 같은 구름을 되풀이해 이음매 없이 흐른다. */
export function cloudShapes() {
  const cloud = (x: number, y: number, s: number) => {
    const puffs = [
      [-0.55, 0.05, 0.34],
      [-0.1, -0.18, 0.45],
      [0.42, -0.06, 0.38],
      [0.82, 0.08, 0.26],
    ].map(([dx, dy, r]) => ({ cx: f(x + dx * s), cy: f(y + dy * s), r: f(r * s) }))
    return { base: { x: f(x - 0.85 * s), y: f(y), w: f(1.95 * s), h: f(0.32 * s), rx: f(0.16 * s) }, puffs }
  }
  const twice = (list: readonly (readonly [number, number, number])[]) => list.flatMap(([x, y, s]) => [cloud(x, y, s), cloud(x + 15, y, s)])
  return {
    far: twice([
      [2.2, 6.3, 0.8],
      [8.6, 5.6, 0.65],
      [12.8, 7.6, 0.75],
    ]),
    near: twice([
      [5.0, 9.6, 1.05],
      [11.6, 11.2, 0.95],
      [0.6, 12.0, 0.8],
    ]),
  }
}

/** 같은 줄에서 이어진 고정 칸(구름 턱)을 하나의 구름으로 묶는다 */
export function ledgeRuns(fixed: readonly Cell[]): { x0: number; x1: number; y: number }[] {
  const rows = new Map<number, number[]>()
  for (const [x, y] of fixed) rows.set(y, [...(rows.get(y) ?? []), x])
  const runs: { x0: number; x1: number; y: number }[] = []
  for (const [y, xs] of [...rows].sort((a, b) => b[0] - a[0])) {
    const s = [...xs].sort((a, b) => a - b)
    let start = s[0]
    for (let i = 1; i <= s.length; i++) {
      if (i === s.length || s[i] !== s[i - 1] + 1) {
        runs.push({ x0: start, x1: s[i - 1] + 1, y })
        start = s[i]
      }
    }
  }
  return runs
}

function cloudLedge(run: { x0: number; x1: number; y: number }) {
  const top = H - run.y - 1
  const n = run.x1 - run.x0
  const puffs: { cx: number; cy: number; r: number }[] = []
  if (n === 1) {
    // 한 칸 구름: 가운데가 솟은 세 봉우리 + 평평한 아래(두 봉우리·아래 한 방울이면 하트처럼 보였다)
    puffs.push({ cx: f(run.x0 + 0.24), cy: f(top + 0.4), r: 0.22 }, { cx: f(run.x0 + 0.5), cy: f(top + 0.3), r: 0.26 }, { cx: f(run.x0 + 0.76), cy: f(top + 0.4), r: 0.22 })
  } else {
    for (let k = 0; k < n * 2; k++) {
      const end = k === 0 || k === n * 2 - 1
      puffs.push({ cx: f(run.x0 + 0.25 + k * 0.5), cy: f(top + (end ? 0.36 : 0.3)), r: end ? 0.25 : k % 2 ? 0.21 : 0.25 })
    }
  }
  const tops = puffs.length
  if (n > 1) for (let j = 0; j < n; j++) puffs.push({ cx: f(run.x0 + 0.5 + j), cy: f(top + 0.56), r: 0.22 })
  return {
    key: `${run.x0},${run.y}`,
    base: { x: run.x0 + 0.04, y: f(top + 0.2), w: n - 0.08, h: 0.5, rx: 0.25 },
    puffs,
    glints: puffs.slice(0, tops).filter((_, k) => k % 2 === (n === 1 ? 1 : 0)).map((p) => ({ cx: f(p.cx - 0.07), cy: f(p.cy - p.r * 0.55) })),
  }
}

/** 빛기둥: 턱 아래에서 화분까지 아래로 넓어지는 부드러운 빛 + 반짝임 */
function beam(px: number, top: number) {
  const len = POT_TOP - top
  return {
    px,
    outer: `${f(px + 0.16)},${f(top)} ${f(px + 0.84)},${f(top)} ${f(px + 1.04)},${POT_TOP} ${f(px - 0.04)},${POT_TOP}`,
    core: `${f(px + 0.38)},${f(top)} ${f(px + 0.62)},${f(top)} ${f(px + 0.72)},${POT_TOP} ${f(px + 0.28)},${POT_TOP}`,
    sparkles: (
      [
        [0.32, 0.28, 0.12],
        [0.66, 0.55, 0.09],
        [0.4, 0.8, 0.14],
      ] as const
    ).map(([dx, t, s]) => sparklePath(px + dx, top + len * t, s)),
  }
}

/** 땅(판과 무관하게 같음) — 풀 윗면 잎끝·아래 물결, 흙 층 줄무늬·자갈 */
function groundShapes() {
  let grass = `M-1 17.32L-1 ${GRASS_TOP}`
  for (let x = -1, i = 0; x < 16; x += 0.42, i++) {
    const h = i % 3 === 0 ? 0.17 : i % 3 === 1 ? 0.1 : 0.13
    grass += `L${f(x + 0.12)} ${f(GRASS_TOP - h)}L${f(x + 0.22)} ${GRASS_TOP}`
  }
  grass += `L16 ${GRASS_TOP}L16 17.3`
  for (let x = 16; x > -1; x -= 0.6) grass += `Q${f(x - 0.3)} 17.42 ${f(x - 0.6)} 17.28`
  grass += 'Z'
  let strata = 'M-1 17.62'
  for (let x = -1; x < 16; x += 1.5) strata += `Q${f(x + 0.75)} 17.52 ${f(x + 1.5)} 17.64`
  strata += 'L16 17.78'
  for (let x = 16; x > -1; x -= 1.5) strata += `Q${f(x - 0.75)} 17.88 ${f(x - 1.5)} 17.76`
  strata += 'Z'
  const rnd = seeded(17)
  const pebbles = Array.from({ length: 11 }, (_, i) => ({ cx: f(i * 1.45 + 0.3 + rnd() * 0.6), cy: f(17.42 + rnd() * 0.42), rx: f(0.06 + rnd() * 0.05), ry: f(0.035 + rnd() * 0.02) }))
  return { grass, strata, pebbles }
}
const GROUND = groundShapes()

/** 판마다 다른 무대: 정원 띠(가장 낮은 턱 아래)·빛기둥·구름 턱. 판이 바뀔 때만 다시 그린다. */
export function stageShapes(board: Board) {
  const bandTop = H - ledgeMin(board)
  return {
    bandTop,
    ledges: ledgeRuns(board.fixed).map(cloudLedge),
    beams: board.pots.map((px) => beam(px, bandTop)),
    ground: GROUND,
  }
}
