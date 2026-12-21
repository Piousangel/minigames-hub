import { backingSize } from './canvasLayer'
import { BOARD_H, BOARD_W, type Pt, type Seg, type Stage } from './types'

/**
 * 지형 렌더러 v2(오너 11-19: 단순 막대기로 구성하지 않는다). 충돌 선분 체인을 채워진 암석 덩어리로 그린다.
 * 정적이라 오프스크린 캔버스에 한 번만 그려 두고 프레임마다 drawImage 1회로 복사한다(스펙 PR-1).
 * 충돌은 그대로 선분이다: 윗면 폴리라인이 곧 충돌선이고, 그림은 그 선 아래(또는 양옆)를 채운다.
 */
export type LandformKind = 'ridge' | 'slab' | 'block'
export interface Landform {
  kind: LandformKind
  /** 윗면(충돌) 폴리라인 */
  chain: Pt[]
}

const same = (a: Pt, b: Pt) => Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5

/** 이어진 선분(끝점이 겹침)을 하나의 체인으로 묶는다. 튕기는 벽(bouncy)은 제외(별도 오브젝트). */
export function chainsOf(terrain: Seg[], skip: number[] = []): Pt[][] {
  const used = new Set<number>(skip)
  const out: Pt[][] = []
  for (let i = 0; i < terrain.length; i++) {
    if (used.has(i)) continue
    used.add(i)
    const chain: Pt[] = [terrain[i].a, terrain[i].b]
    let grew = true
    while (grew) {
      grew = false
      for (let j = 0; j < terrain.length; j++) {
        if (used.has(j)) continue
        const s = terrain[j]
        const end = chain[chain.length - 1]
        const start = chain[0]
        if (same(end, s.a)) chain.push(s.b)
        else if (same(end, s.b)) chain.push(s.a)
        else if (same(start, s.b)) chain.unshift(s.a)
        else if (same(start, s.a)) chain.unshift(s.b)
        else continue
        used.add(j)
        grew = true
      }
    }
    out.push(chain)
  }
  return out
}

/** 폭이 이만큼 이상인 세로 체인은 기둥(선)이 아니라 속이 찬 블록(돌계단·섬 몸통)으로 그린다(D-1203-19 ④). */
export const BLOCK_MIN_W = 20

/**
 * 체인 모양으로 종류를 정한다: 가로로 긴 윗면 = ridge(능선·섬), 세로로 선 것 = slab(바위 기둥),
 * 세로로 섰지만 폭이 있는 것(옆면–윗면–옆면) = block(바닥까지 채운 돌덩이).
 */
export function landformsOf(stage: Stage): Landform[] {
  return chainsOf(stage.terrain, stage.bouncy ?? []).map((chain) => {
    const xs = chain.map((p) => p.x)
    const ys = chain.map((p) => p.y)
    const w = Math.max(...xs) - Math.min(...xs)
    const h = Math.max(...ys) - Math.min(...ys)
    return {
      kind: w >= h * 0.8 ? 'ridge' : w >= BLOCK_MIN_W ? 'block' : 'slab',
      chain,
    } as Landform
  })
}

/**
 * 렌더 전용 장식(판 데이터·충돌과 무관). cave = 블록 안의 빈 굴(채운 몸통 위에 어둡게 덧칠). 열린 쪽은 다각형의 닫는 변이다.
 * b-isle(5단계 후보): 지붕(y193)·왼벽(x153)·안 턱(y348)으로 둘러싸이고 오른쪽 입구가 열린 굴.
 * 충돌선은 두께가 없으므로 지붕·왼벽에 돌 두께(12px)를 남기도록 굴을 안쪽으로 들인다 — 바닥(턱)은 충돌선 그대로.
 */
export const DECOR_BY_STAGE: Record<string, { cave?: Pt[] }> = {
  'b-isle': {
    cave: [
      { x: 220, y: 205 },
      { x: 165, y: 205 },
      { x: 165, y: 348 },
      { x: 220, y: 348 },
      { x: 223, y: 343 },
    ],
  },
}

// 스테이지 id로 정하는 결정적 난수(질감 얼룩·균열 위치)
function rng(seed: string): () => number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9), ((h ^ (h >>> 13)) >>> 0) / 4294967296)
}

const INK = '#5b3a1e'
/** 수채·붓 톤 지형 팔레트(카드 760 S4): 하늘·구름·꽃 일러스트와 같은 따뜻한 흙·풀·나무 톤(신규 스프라이트 0). */
export const TERRAIN_PALETTE = {
  ink: INK,
  rock: ['#d7a976', '#b58452', '#754b2c'] as const,
  wood: ['#dbb07a', '#b6814c', '#7c4e2a'] as const,
  grassBase: '#6ab855',
  grassDeep: '#4d963f',
  grassSun: '#b9ea82',
  blossom: 'rgba(255,244,198,0.88)',
} as const
/** 돌 블록(돌계단·섬 몸통) 색(D-1203-15 STAGE_COLORS): 몸통 이끼 낀 회녹색 + 밝은 윗면 */
export const STEP = { body: '#6f7a5c', top: '#ecd0a2' } as const
const CAVE = '#4a4436'
/** 판 가장자리에 이만큼 붙은 옆면은 판 밖으로 이어 그린다(가장자리에 선 기둥처럼 보이지 않게) */
const EDGE = 8
const OUT = 40

/** 완만한 지형 윗면 아래로 드리우는 유기적인 풀 물결(스캘럽) 자리(카드 760 S4, 순수 결정적 계산). */
export function grassScallopCenters(a: Pt, b: Pt, rand: () => number): { x: number; y: number; rx: number; ry: number }[] {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  if (len < 8) return []
  const out: { x: number; y: number; rx: number; ry: number }[] = []
  for (let d = 7; d < len - 5; d += 12 + rand() * 5) {
    const t = d / len
    out.push({
      x: a.x + dx * t,
      y: a.y + dy * t + 4.2 + rand() * 1.8,
      rx: 5.5 + rand() * 3,
      ry: 3 + rand() * 1.8,
    })
  }
  return out
}

/** 붓으로 그은 듯 부드럽게 물결치는 지층 선(카드 760 S4, lineTo 기반이라 모의 컨텍스트와 100% 호환). */
export function strataPolyline(x0: number, x1: number, yBase: number, rand: () => number): Pt[] {
  const span = Math.max(12, x1 - x0)
  const steps = Math.max(4, Math.min(10, Math.round(span / 26)))
  const amp = 2 + rand() * 2.4
  const phase = rand() * Math.PI * 2
  const pts: Pt[] = []
  for (let i = 0; i <= steps; i++) {
    const q = i / steps
    pts.push({
      x: x0 + span * q,
      y: yBase + Math.sin(q * Math.PI * 2 + phase) * amp + (rand() - 0.5) * 1.4,
    })
  }
  return pts
}

/** 나무 기둥(slab)의 세로 나뭇결·햇빛 하이라이트 선(카드 760 S4, 순수 계산). */
export function woodGrainLines(top: Pt[], rand: () => number): { pts: Pt[]; highlight: boolean }[] {
  if (top.length < 2) return []
  const offsets: { dx: number; highlight: boolean }[] = [
    { dx: -3.6, highlight: true },
    { dx: -1.1, highlight: false },
    { dx: 2.2, highlight: false },
  ]
  return offsets.map(({ dx, highlight }) => {
    const jitter = (rand() - 0.5) * 0.8
    return {
      highlight,
      pts: top.map((p, i) => ({
        x: p.x + dx + jitter,
        y: p.y + (i === 0 ? 5 : i === top.length - 1 ? -4 : 0),
      })),
    }
  })
}

function trace(g: CanvasRenderingContext2D, pts: Pt[]) {
  g.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y)
}

/** 블록 면: 체인 + 바닥까지 닫음 + 가장자리 옆면이면 판 밖으로 연장한 띠 */
function blockPath(g: CanvasRenderingContext2D, top: Pt[], close: number) {
  trace(g, top)
  g.lineTo(top[top.length - 1].x, close)
  g.lineTo(top[0].x, close)
  g.closePath()
  const edgeL = top.filter((p) => p.x <= EDGE)
  const edgeR = top.filter((p) => p.x >= BOARD_W - EDGE)
  if (edgeL.length) {
    const y = Math.min(...edgeL.map((p) => p.y))
    const x = Math.max(...edgeL.map((p) => p.x))
    g.rect(-OUT, y, OUT + x, close - y)
  }
  if (edgeR.length) {
    const y = Math.min(...edgeR.map((p) => p.y))
    const x = Math.min(...edgeR.map((p) => p.x))
    g.rect(x, y, BOARD_W + OUT - x, close - y)
  }
}
const onEdge = (a: Pt, b: Pt) => Math.abs(a.x - b.x) < 0.5 && (a.x <= EDGE || a.x >= BOARD_W - EDGE)
const isSteep = (a: Pt, b: Pt) => Math.abs(b.y - a.y) > Math.abs(b.x - a.x) * 1.2 // ≈ 50°

/** 블록 안에 들어앉은 지형(섬 안 턱·입구 아래 벽): 몸통은 블록이 이미 칠했으므로 따로 그리지 않는다 */
function inside(f: Landform, b: Landform): boolean {
  const xs = b.chain.map((p) => p.x)
  const yTop = Math.min(...b.chain.map((p) => p.y))
  const x0 = Math.min(...xs) - 1
  const x1 = Math.max(...xs) + 4
  return f.chain.every((p) => p.x >= x0 && p.x <= x1 && p.y > yTop)
}

/** 정적 지형 레이어(튕기는 벽·움직이는 것 제외). dpr 배율로 선명하게. canvas 생성이 안 되는 환경이면 null. */
export function renderTerrainLayer(stage: Stage, width: number, dpr: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const { bw, bh, k: scale } = backingSize(width, dpr) // 메인 캔버스와 같은 식(크기가 정확히 같아야 1:1 복사)
  const cv = document.createElement('canvas')
  cv.width = bw
  cv.height = bh
  const g = cv.getContext('2d')
  if (!g) return null
  g.scale(scale, scale)
  g.lineJoin = 'round'
  g.lineCap = 'round'
  const rand = rng(stage.id)
  const forms = landformsOf(stage)
  const CLOSE = BOARD_H + 30

  // ① 전체 그림자(덩어리마다 그리면 이웃의 면을 덮는다)
  g.fillStyle = 'rgba(58,36,16,0.22)'
  g.strokeStyle = 'rgba(58,36,16,0.22)'
  for (const f of forms) {
    g.save()
    g.translate(4, 6)
    g.beginPath()
    if (f.kind === 'ridge') {
      trace(g, f.chain)
      g.lineTo(f.chain[f.chain.length - 1].x, CLOSE)
      g.lineTo(f.chain[0].x, CLOSE)
      g.closePath()
      g.fill()
    } else if (f.kind === 'block') {
      blockPath(g, f.chain, CLOSE)
      g.fill()
    } else {
      trace(g, f.chain)
      g.lineWidth = 17
      g.stroke()
    }
    g.restore()
  }

  // ② 블록(돌계단·섬 몸통): 바닥까지 채운 돌덩이 → 수채 명암·물결 지층·이끼·자갈 → 윗면 띠 → 윤곽(판 가장자리 옆면은 긋지 않음)
  const blocks = forms.filter((f) => f.kind === 'block')
  for (const b of blocks) {
    const top = b.chain
    const yTop = Math.min(...top.map((p) => p.y))
    const xs = top.map((p) => p.x)
    const x0 = Math.min(...xs)
    const x1 = Math.max(...xs)
    g.fillStyle = STEP.body
    g.beginPath()
    blockPath(g, top, CLOSE)
    g.fill()
    g.save()
    g.beginPath()
    blockPath(g, top, CLOSE)
    g.clip()
    // 하늘 빛과 어우러지는 따뜻한 상·하 수채 띠 + 좌·우 입체 명암(rgba 워시라 STEP.body 토큰·동굴 대비 검사와 그대로 공존)
    const blockH = Math.max(40, BOARD_H - yTop)
    g.fillStyle = 'rgba(255,236,204,0.16)'
    g.fillRect(x0 - OUT, yTop, x1 - x0 + OUT * 2, blockH * 0.28)
    g.fillStyle = 'rgba(255,244,218,0.1)'
    g.fillRect(x0 - OUT, yTop, x1 - x0 + OUT * 2, blockH * 0.14)
    g.fillStyle = 'rgba(38,32,24,0.14)'
    g.fillRect(x0 - OUT, yTop + blockH * 0.56, x1 - x0 + OUT * 2, CLOSE - (yTop + blockH * 0.56))
    g.fillStyle = 'rgba(32,26,20,0.18)'
    g.fillRect(x0 - OUT, yTop + blockH * 0.78, x1 - x0 + OUT * 2, CLOSE - (yTop + blockH * 0.78))
    const blockW = Math.max(12, x1 - x0)
    g.fillStyle = 'rgba(255,244,218,0.13)'
    g.fillRect(x0, yTop, Math.min(18, blockW * 0.24), CLOSE - yTop)
    g.fillStyle = 'rgba(40,34,26,0.18)'
    g.fillRect(x1 - Math.min(20, blockW * 0.26), yTop, Math.min(20, blockW * 0.26) + OUT, CLOSE - yTop)
    // 윗부분 은은한 이끼 수채 번짐
    for (let k = 0; k < 4; k++) {
      g.fillStyle = 'rgba(122,168,86,0.16)'
      g.beginPath()
      g.ellipse(x0 + rand() * (x1 - x0), yTop + 18 + rand() * 58, 12 + rand() * 14, 6 + rand() * 7, (rand() - 0.5) * 0.5, 0, Math.PI * 2)
      g.fill()
    }
    // 손으로 그은 물결 돌 지층
    g.lineWidth = 2.2
    for (let k = 0; k < 6; k++) {
      const y = yTop + 34 + k * 52 + rand() * 14
      const pts = strataPolyline(x0 - OUT, x1 + OUT, y, rand)
      g.strokeStyle = k % 2 ? 'rgba(244,226,192,0.16)' : 'rgba(40,44,30,0.2)'
      g.beginPath()
      trace(g, pts)
      g.stroke()
    }
    // 자갈과 햇빛 점(그림자 + 왼쪽 위 하이라이트)
    for (let k = 0; k < 12; k++) {
      const px = x0 + 6 + rand() * Math.max(10, x1 - x0 - 12)
      const py = yTop + 26 + rand() * Math.max(20, BOARD_H - yTop - 34)
      const rx = 3 + rand() * 4.2
      const ry = 2 + rand() * 2.8
      const rot = (rand() - 0.5) * 0.8
      g.fillStyle = 'rgba(42,38,28,0.2)'
      g.beginPath()
      g.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2)
      g.fill()
      if (k % 2 === 0) {
        g.fillStyle = 'rgba(248,236,208,0.18)'
        g.beginPath()
        g.ellipse(px - rx * 0.25, py - ry * 0.28, rx * 0.48, ry * 0.42, rot, 0, Math.PI * 2)
        g.fill()
      }
    }
    g.restore()
    // 돌 윗면 아래 드리우는 얇은 그림자 띠
    g.lineWidth = 3
    g.strokeStyle = 'rgba(42,36,24,0.28)'
    for (let i = 0; i + 1 < top.length; i++) {
      if (isSteep(top[i], top[i + 1])) continue
      g.beginPath()
      g.moveTo(top[i].x, top[i].y + 8.5)
      g.lineTo(top[i + 1].x, top[i + 1].y + 8.5)
      g.stroke()
    }
    // 돌 윗면 밝은 띠(STAGE_COLORS.stepTop) + 햇빛 하이라이트
    g.lineWidth = 7
    g.strokeStyle = STEP.top
    for (let i = 0; i + 1 < top.length; i++) {
      if (isSteep(top[i], top[i + 1])) continue
      g.beginPath()
      g.moveTo(top[i].x, top[i].y + 4)
      g.lineTo(top[i + 1].x, top[i + 1].y + 4)
      g.stroke()
    }
    g.lineWidth = 1.8
    g.strokeStyle = 'rgba(255,249,232,0.62)'
    for (let i = 0; i + 1 < top.length; i++) {
      if (isSteep(top[i], top[i + 1])) continue
      g.beginPath()
      g.moveTo(top[i].x, top[i].y + 1.8)
      g.lineTo(top[i + 1].x, top[i + 1].y + 1.8)
      g.stroke()
    }
    g.lineWidth = 4
    g.strokeStyle = INK
    for (let i = 0; i + 1 < top.length; i++) {
      if (onEdge(top[i], top[i + 1])) continue
      g.beginPath()
      g.moveTo(top[i].x, top[i].y)
      g.lineTo(top[i + 1].x, top[i + 1].y)
      g.stroke()
    }
  }
  // ③ 렌더 전용 장식: 블록 안의 굴(b-isle). 어두운 속 + 지붕 밑 그늘 + 동굴 결, 열린 입구 쪽은 윤곽 없음
  const cave = DECOR_BY_STAGE[stage.id]?.cave
  if (cave) {
    g.fillStyle = CAVE
    g.beginPath()
    trace(g, cave)
    g.closePath()
    g.fill()
    const cy0 = Math.min(...cave.map((p) => p.y))
    const cy1 = Math.max(...cave.map((p) => p.y))
    const cx0 = Math.min(...cave.map((p) => p.x))
    const cx1 = Math.max(...cave.map((p) => p.x))
    g.save()
    g.beginPath()
    trace(g, cave)
    g.closePath()
    g.clip()
    const shade = g.createLinearGradient(0, cy0, 0, cy0 + 52)
    shade.addColorStop(0, 'rgba(20,16,10,0.62)')
    shade.addColorStop(1, 'rgba(20,16,10,0)')
    g.fillStyle = shade
    g.fillRect(cx0, cy0, cx1 - cx0, cy1 - cy0)
    const wallShade = g.createLinearGradient(cx0, 0, cx1, 0)
    wallShade.addColorStop(0, 'rgba(20,15,10,0.34)')
    wallShade.addColorStop(0.55, 'rgba(20,15,10,0)')
    wallShade.addColorStop(1, 'rgba(255,228,186,0.08)')
    g.fillStyle = wallShade
    g.fillRect(cx0, cy0, cx1 - cx0, cy1 - cy0)
    g.lineWidth = 1.6
    for (let k = 0; k < 3; k++) {
      const pts = strataPolyline(cx0, cx1, cy0 + 32 + k * 34, rand)
      g.strokeStyle = k % 2 ? 'rgba(255,232,196,0.08)' : 'rgba(18,14,10,0.28)'
      g.beginPath()
      trace(g, pts)
      g.stroke()
    }
    g.restore()
    g.lineWidth = 3
    g.strokeStyle = INK
    g.beginPath()
    trace(g, cave)
    g.stroke()
  }

  for (const f of forms) {
    if (f.kind === 'block') continue
    const inBlock = blocks.some((b) => inside(f, b))
    if (inBlock && f.kind === 'slab') continue // 블록 옆면과 겹치는 벽 — 블록 윤곽이 대신한다
    const top = f.chain
    const yTop = Math.min(...top.map((p) => p.y))
    if (!inBlock) {
      // 면 경로
      g.beginPath()
      if (f.kind === 'ridge') {
        trace(g, top)
        g.lineTo(top[top.length - 1].x, CLOSE)
        g.lineTo(top[0].x, CLOSE)
        g.closePath()
      } else {
        trace(g, top)
      }
      // ② 윤곽 → ③ 면
      if (f.kind === 'ridge') {
        const grad = g.createLinearGradient(0, yTop, 0, yTop + 135)
        grad.addColorStop(0, TERRAIN_PALETTE.rock[0])
        grad.addColorStop(0.4, TERRAIN_PALETTE.rock[1])
        grad.addColorStop(1, TERRAIN_PALETTE.rock[2])
        g.lineWidth = 4
        g.strokeStyle = INK
        g.stroke()
        g.fillStyle = grad
        g.fill()
      } else {
        const xs = top.map((p) => p.x)
        const xMin = Math.min(...xs)
        const xMax = Math.max(...xs)
        const woodGrad = g.createLinearGradient(xMin - 6, 0, xMax + 6, 0)
        woodGrad.addColorStop(0, TERRAIN_PALETTE.wood[0])
        woodGrad.addColorStop(0.48, TERRAIN_PALETTE.wood[1])
        woodGrad.addColorStop(1, TERRAIN_PALETTE.wood[2])
        g.lineWidth = 17
        g.strokeStyle = INK
        g.stroke()
        g.lineWidth = 12
        g.strokeStyle = woodGrad
        g.stroke()
      }
      // ④ 질감(클립 안, 윗면 14px 이내는 비워 충돌면이 잘 읽히게)
      g.save()
      if (f.kind === 'ridge') {
        g.beginPath()
        trace(g, top)
        g.lineTo(top[top.length - 1].x, CLOSE)
        g.lineTo(top[0].x, CLOSE)
        g.closePath()
        g.clip()
        const xs = top.map((p) => p.x)
        const x0 = Math.min(...xs)
        const x1 = Math.max(...xs)
        // 따뜻한 수채 얼룩(하늘 구름의 붓질 톤과 연결)
        for (let k = 0; k < 7; k++) {
          g.fillStyle = k % 2 ? 'rgba(255,238,204,0.13)' : 'rgba(84,48,24,0.14)'
          g.beginPath()
          g.ellipse(x0 + rand() * (x1 - x0), yTop + 26 + rand() * 88, 16 + rand() * 20, 8 + rand() * 10, (rand() - 0.5) * 0.4, 0, Math.PI * 2)
          g.fill()
        }
        // 풀 턱 바로 아래 그림자 띠(풀이 바위 위에 얹힌 입체감)
        g.strokeStyle = 'rgba(72,42,20,0.22)'
        g.lineWidth = 6
        g.beginPath()
        trace(
          g,
          top.map((p) => ({ x: p.x, y: p.y + 8.5 })),
        )
        g.stroke()
        // 부드러운 물결 지층
        g.lineWidth = 2.2
        ;[22, 46, 78].forEach((d, k) => {
          g.strokeStyle = k % 2 ? 'rgba(255,236,198,0.18)' : 'rgba(84,48,24,0.16)'
          g.beginPath()
          trace(
            g,
            top.map((p, idx) => ({ x: p.x, y: p.y + d + Math.sin(idx * 1.4 + k) * 2.5 })),
          )
          g.stroke()
        })
        // 둥근 자갈(어두운 바닥 + 햇빛 점)
        for (let k = 0; k < 16; k++) {
          const x = x0 + 6 + rand() * Math.max(8, x1 - x0 - 12)
          const y = yTop + 22 + rand() * 84
          const rx = 3.2 + rand() * 4.2
          const ry = 2 + rand() * 2.6
          const rot = (rand() - 0.5) * 0.9
          g.fillStyle = 'rgba(78,46,22,0.22)'
          g.beginPath()
          g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2)
          g.fill()
          if (k % 2 === 0) {
            g.fillStyle = 'rgba(255,240,210,0.22)'
            g.beginPath()
            g.ellipse(x - rx * 0.25, y - ry * 0.28, rx * 0.45, ry * 0.4, rot, 0, Math.PI * 2)
            g.fill()
          }
        }
      } else {
        // 나무 기둥 결 + 가로 마디(수채 나무 질감)
        for (const grain of woodGrainLines(top, rand)) {
          g.strokeStyle = grain.highlight ? 'rgba(255,242,216,0.48)' : 'rgba(74,42,20,0.24)'
          g.lineWidth = grain.highlight ? 2.1 : 1.3
          g.beginPath()
          trace(g, grain.pts)
          g.stroke()
        }
        const y0 = Math.min(...top.map((p) => p.y))
        const y1 = Math.max(...top.map((p) => p.y))
        const xMid = (top[0].x + top[top.length - 1].x) / 2
        for (let y = y0 + 28; y < y1 - 18; y += 36 + rand() * 14) {
          g.strokeStyle = 'rgba(72,40,18,0.28)'
          g.lineWidth = 1.6
          g.beginPath()
          g.moveTo(xMid - 4.8, y)
          g.lineTo(xMid + 4.8, y + (rand() - 0.5) * 2)
          g.stroke()
          g.strokeStyle = 'rgba(255,240,212,0.22)'
          g.lineWidth = 1.2
          g.beginPath()
          g.moveTo(xMid - 4.5, y + 1.8)
          g.lineTo(xMid + 3.5, y + 1.8)
          g.stroke()
        }
      }
      g.restore()
    }
    // ⑤ 윗면 풀: 경사가 완만한 구간만(풀 = 설 수 있는 면, 맨 바위 = 가파른 면)
    if (f.kind === 'ridge') {
      for (let i = 0; i + 1 < top.length; i++) {
        const dx = top[i + 1].x - top[i].x
        const dy = top[i + 1].y - top[i].y
        if (isSteep(top[i], top[i + 1])) continue
        // 짙은 풀 그림자 + 바위 위로 드리우는 유기적 풀 물결
        g.lineWidth = 11
        g.strokeStyle = TERRAIN_PALETTE.grassDeep
        g.beginPath()
        g.moveTo(top[i].x, top[i].y + 2)
        g.lineTo(top[i + 1].x, top[i + 1].y + 2)
        g.stroke()
        const scallops = grassScallopCenters(top[i], top[i + 1], rand)
        for (const sc of scallops) {
          g.fillStyle = TERRAIN_PALETTE.grassDeep
          g.beginPath()
          g.ellipse(sc.x, sc.y + 1, sc.rx + 0.6, sc.ry + 0.5, 0, 0, Math.PI * 2)
          g.fill()
          g.fillStyle = TERRAIN_PALETTE.grassBase
          g.beginPath()
          g.ellipse(sc.x, sc.y - 0.3, sc.rx, sc.ry, 0, 0, Math.PI * 2)
          g.fill()
        }
        // 풀 몸통 + 햇빛 윗선
        g.lineWidth = 8.5
        g.strokeStyle = TERRAIN_PALETTE.grassBase
        g.beginPath()
        g.moveTo(top[i].x, top[i].y + 0.5)
        g.lineTo(top[i + 1].x, top[i + 1].y + 0.5)
        g.stroke()
        g.lineWidth = 2.4
        g.strokeStyle = TERRAIN_PALETTE.grassSun
        g.beginPath()
        g.moveTo(top[i].x, top[i].y - 2)
        g.lineTo(top[i + 1].x, top[i + 1].y - 2)
        g.stroke()
        // 무리 지은 부드러운 풀잎 술 + 간간이 작은 들꽃 점
        const len = Math.hypot(dx, dy) || 1
        for (let d = 8; d < len - 6; d += 14) {
          const px = top[i].x + (dx * d) / len
          const py = top[i].y + (dy * d) / len
          const h1 = 6 + rand() * 3.5
          g.strokeStyle = TERRAIN_PALETTE.grassBase
          g.lineWidth = 2.1
          g.beginPath()
          g.moveTo(px - 1.5, py - 2.5)
          g.lineTo(px - 3.2 - rand() * 1.6, py - h1)
          g.moveTo(px + 1, py - 2.5)
          g.lineTo(px + 2.4 + rand() * 1.6, py - (h1 - 1))
          g.stroke()
          g.strokeStyle = TERRAIN_PALETTE.grassSun
          g.lineWidth = 1.4
          g.beginPath()
          g.moveTo(px, py - 3)
          g.lineTo(px + (rand() - 0.5) * 2.4, py - (h1 + 1.5))
          g.stroke()
          if (rand() > 0.72) {
            g.fillStyle = TERRAIN_PALETTE.blossom
            g.beginPath()
            g.arc(px + (rand() - 0.5) * 4, py - 1.5, 1.7, 0, Math.PI * 2)
            g.fill()
          }
        }
      }
    } else {
      // 나무 기둥 윗머리에 이끼 풀 모자(짙은 밑그림자 + 몸통 + 햇빛 쿠션 + 작은 풀잎)
      const t0 = top[0].y <= top[top.length - 1].y ? top[0] : top[top.length - 1]
      g.fillStyle = TERRAIN_PALETTE.grassDeep
      g.strokeStyle = INK
      g.lineWidth = 2.5
      g.beginPath()
      g.ellipse(t0.x, t0.y - 2.5, 10.5, 5.8, 0, 0, Math.PI * 2)
      g.fill()
      g.stroke()
      g.fillStyle = TERRAIN_PALETTE.grassBase
      g.beginPath()
      g.ellipse(t0.x, t0.y - 3.6, 8.8, 4.4, 0, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = TERRAIN_PALETTE.grassSun
      g.beginPath()
      g.ellipse(t0.x - 1.5, t0.y - 5.1, 4.8, 1.9, -0.15, 0, Math.PI * 2)
      g.fill()
      g.strokeStyle = TERRAIN_PALETTE.grassBase
      g.lineWidth = 1.8
      g.beginPath()
      g.moveTo(t0.x - 3, t0.y - 7.5)
      g.lineTo(t0.x - 5.5, t0.y - 11.5)
      g.moveTo(t0.x + 1.5, t0.y - 7.5)
      g.lineTo(t0.x + 3.5, t0.y - 12)
      g.stroke()
    }
  }
  return cv
}
