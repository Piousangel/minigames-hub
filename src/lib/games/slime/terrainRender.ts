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
const ROCK = ['#c79a66', '#a97a4a', '#6b4526']
const GRASS = '#5fbf4a'
const GRASS_HI = '#9be57e'
/** 돌 블록(돌계단·섬 몸통) 색(D-1203-15 STAGE_COLORS): 몸통 이끼 낀 회녹색 + 밝은 윗면 */
export const STEP = { body: '#6f7a5c', top: '#ecd0a2' } as const
const CAVE = '#4a4436'
/** 판 가장자리에 이만큼 붙은 옆면은 판 밖으로 이어 그린다(가장자리에 선 기둥처럼 보이지 않게) */
const EDGE = 8
const OUT = 40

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
      g.lineWidth = 16
      g.stroke()
    }
    g.restore()
  }

  // ② 블록(돌계단·섬 몸통): 바닥까지 채운 돌덩이 → 질감 → 윗면 띠 → 윤곽(판 가장자리 옆면은 긋지 않음)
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
    g.lineWidth = 2
    for (let k = 0; k < 6; k++) {
      const y = yTop + 34 + k * 52 + rand() * 14
      g.strokeStyle = k % 2 ? 'rgba(236,208,162,0.12)' : 'rgba(40,46,30,0.22)'
      g.beginPath()
      g.moveTo(x0 - OUT, y)
      g.lineTo(x1 + OUT, y + (rand() - 0.5) * 6)
      g.stroke()
    }
    for (let k = 0; k < 10; k++) {
      g.fillStyle = 'rgba(40,46,30,0.2)'
      g.beginPath()
      g.ellipse(x0 + rand() * (x1 - x0), yTop + 24 + rand() * (BOARD_H - yTop - 30), 3 + rand() * 4, 2 + rand() * 3, rand() * 3, 0, Math.PI * 2)
      g.fill()
    }
    g.restore()
    g.lineWidth = 7
    g.strokeStyle = STEP.top
    for (let i = 0; i + 1 < top.length; i++) {
      if (isSteep(top[i], top[i + 1])) continue
      g.beginPath()
      g.moveTo(top[i].x, top[i].y + 4)
      g.lineTo(top[i + 1].x, top[i + 1].y + 4)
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
  // ③ 렌더 전용 장식: 블록 안의 굴(b-isle). 어두운 속 + 지붕 밑 그늘, 열린 입구 쪽은 윤곽 없음
  const cave = DECOR_BY_STAGE[stage.id]?.cave
  if (cave) {
    g.fillStyle = CAVE
    g.beginPath()
    trace(g, cave)
    g.closePath()
    g.fill()
    const cy0 = Math.min(...cave.map((p) => p.y))
    const shade = g.createLinearGradient(0, cy0, 0, cy0 + 40)
    shade.addColorStop(0, 'rgba(20,16,10,0.55)')
    shade.addColorStop(1, 'rgba(20,16,10,0)')
    g.fillStyle = shade
    g.fill()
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
      const grad = g.createLinearGradient(0, yTop, 0, yTop + 120)
      grad.addColorStop(0, ROCK[0])
      grad.addColorStop(0.35, ROCK[1])
      grad.addColorStop(1, ROCK[2])
      if (f.kind === 'ridge') {
        g.lineWidth = 4
        g.strokeStyle = INK
        g.stroke()
        g.fillStyle = grad
        g.fill()
      } else {
        g.lineWidth = 16
        g.strokeStyle = INK
        g.stroke()
        g.lineWidth = 11
        g.strokeStyle = grad
        g.stroke()
      }
      // ④ 질감(클립 안, 윗면 14px 이내는 비워 충돌면이 잘 읽히게)
      g.save()
      g.beginPath()
      if (f.kind === 'ridge') {
        trace(g, top)
        g.lineTo(top[top.length - 1].x, CLOSE)
        g.lineTo(top[0].x, CLOSE)
        g.closePath()
        g.clip()
        g.lineWidth = 2
        ;[18, 40, 72].forEach((d, k) => {
          g.strokeStyle = k % 2 ? 'rgba(236,208,162,0.14)' : 'rgba(91,58,30,0.14)'
          g.beginPath()
          trace(
            g,
            top.map((p) => ({ x: p.x, y: p.y + d })),
          )
          g.stroke()
        })
        const xs = top.map((p) => p.x)
        const x0 = Math.min(...xs)
        const x1 = Math.max(...xs)
        for (let k = 0; k < 18; k++) {
          const x = x0 + rand() * (x1 - x0)
          const y = yTop + 22 + rand() * 90
          g.fillStyle = 'rgba(91,58,30,0.16)'
          g.beginPath()
          g.ellipse(x, y, 3 + rand() * 4, 2 + rand() * 3, rand() * 3, 0, Math.PI * 2)
          g.fill()
        }
        g.strokeStyle = 'rgba(91,58,30,0.28)'
        g.lineWidth = 1.4
        for (let k = 0; k < 4; k++) {
          const x = x0 + rand() * (x1 - x0)
          const y = yTop + 20 + rand() * 10
          g.beginPath()
          g.moveTo(x, y)
          g.lineTo(x + (rand() - 0.5) * 8, y + 10 + rand() * 12)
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
        g.lineWidth = 9
        g.strokeStyle = GRASS
        g.beginPath()
        g.moveTo(top[i].x, top[i].y + 1)
        g.lineTo(top[i + 1].x, top[i + 1].y + 1)
        g.stroke()
        g.lineWidth = 1.6
        g.strokeStyle = GRASS_HI
        g.beginPath()
        g.moveTo(top[i].x, top[i].y - 2)
        g.lineTo(top[i + 1].x, top[i + 1].y - 2)
        g.stroke()
        // 풀잎 술
        const len = Math.hypot(dx, dy) || 1
        g.strokeStyle = GRASS
        g.lineWidth = 2
        for (let d = 6; d < len - 4; d += 11) {
          const px = top[i].x + (dx * d) / len
          const py = top[i].y + (dy * d) / len
          g.beginPath()
          g.moveTo(px, py - 3)
          g.lineTo(px + (rand() - 0.5) * 3, py - 7 - rand() * 3)
          g.stroke()
        }
      }
    } else {
      // 기둥 윗머리에 풀 모자 + 왼쪽 하이라이트
      const t0 = top[0].y <= top[top.length - 1].y ? top[0] : top[top.length - 1]
      g.fillStyle = GRASS
      g.strokeStyle = INK
      g.lineWidth = 2.5
      g.beginPath()
      g.ellipse(t0.x, t0.y - 3, 10, 5.5, 0, 0, Math.PI * 2)
      g.fill()
      g.stroke()
      g.strokeStyle = 'rgba(255,243,220,0.55)'
      g.lineWidth = 2.2
      g.beginPath()
      trace(
        g,
        top.map((p) => ({ x: p.x - 3.4, y: p.y + 6 })),
      )
      g.stroke()
    }
  }
  return cv
}
