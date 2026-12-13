/**
 * Moss Isle 캔버스 그림(카드 #680 아트 기준). 색은 garden 토큰 값만(palette.test가 globals.css와 대조한다).
 * 그림자 흐림·필터 0 — 윤곽선과 단색 면만. 물체는 '위'가 섬 바깥(반지름 방향)을 보게 세운다(역삼각함수 없이 단위 벡터로 회전).
 * 단계 실루엣: 0 씨앗 · 1 잎 · 2 클로버 · 3 솔방울 · 4 버섯 · 5 들꽃 · 6 그루터기. 과일·행성·얼굴·해바라기 0.
 */
import { COS, R_ISLAND, R_RING, R_SPAWN, RADII, SIN, type Body } from '@/lib/games/mossisle/engine'

export const PAL = {
  paper: '#fffaf0',
  cream: '#fff3dc',
  creamShade: '#f3d9aa',
  ink: '#5b3a1e',
  inkSoft: '#7a5636',
  inkDeep: '#3a2410',
  coral: '#e8643f',
  leaf: '#7cc26a',
  leafDeep: '#4f8a3c',
  clover: '#a8d98f',
  lavender: '#c9b6f2',
  apricot: '#ffb27a',
  danger: '#ff5a4a',
  dawnTop: '#ffe3b8',
  dawnBottom: '#bfe6ff',
} as const

export const STAGE_NAMES = ['Seed', 'Leaf', 'Clover', 'Pinecone', 'Mushroom', 'Wildflower', 'Stump'] as const

/** 판 반폭(판 단위): 투하 궤도 + 가장 큰 투하 물체(4단계) + 여백 */
export const VIEW_HALF = R_SPAWN + RADII[4] + 8

type Ctx = CanvasRenderingContext2D

/** 로컬 좌표의 '위'(−y)가 u = (ux, uy)를 보게 회전. u는 단위 벡터. */
function orient(ctx: Ctx, x: number, y: number, ux: number, uy: number): void {
  ctx.translate(x, y)
  ctx.transform(-uy, ux, -ux, -uy, 0, 0)
}

function outline(ctx: Ctx, w: number): void {
  ctx.lineWidth = w
  ctx.strokeStyle = PAL.ink
  ctx.stroke()
}

/** 단계 물체 하나(중심 0,0 · 반지름 r · 위 = −y). */
export function drawStage(ctx: Ctx, stage: number, r: number): void {
  const lw = Math.max(1.4, r * 0.13)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  switch (stage) {
    case 0: {
      // 씨앗: 위가 뾰족한 물방울(충돌 원을 거의 채우는 폭)
      ctx.beginPath()
      ctx.moveTo(0, -r)
      ctx.bezierCurveTo(r * 1.3, -r * 0.2, r * 1.05, r, 0, r)
      ctx.bezierCurveTo(-r * 1.05, r, -r * 1.3, -r * 0.2, 0, -r)
      ctx.closePath()
      ctx.fillStyle = PAL.apricot
      ctx.fill()
      outline(ctx, lw)
      ctx.beginPath()
      ctx.moveTo(0, -r * 0.45)
      ctx.lineTo(0, r * 0.45)
      ctx.lineWidth = lw * 0.7
      ctx.strokeStyle = PAL.inkSoft
      ctx.stroke()
      break
    }
    case 1: {
      // 잎: 끝이 뾰족한 잎 + 잎맥 + 짧은 꼭지
      ctx.beginPath()
      ctx.moveTo(0, -r)
      ctx.quadraticCurveTo(r * 1.85, -r * 0.05, 0, r * 0.94)
      ctx.quadraticCurveTo(-r * 1.85, -r * 0.05, 0, -r)
      ctx.closePath()
      ctx.fillStyle = PAL.leafDeep
      ctx.fill()
      outline(ctx, lw)
      ctx.beginPath()
      ctx.moveTo(0, -r * 0.6)
      ctx.lineTo(0, r)
      ctx.lineWidth = lw * 0.8
      ctx.strokeStyle = PAL.clover
      ctx.stroke()
      break
    }
    case 2: {
      // 클로버: 하트 세 잎 + 줄기
      ctx.beginPath()
      ctx.moveTo(0, r * 0.2)
      ctx.lineTo(r * 0.12, r)
      ctx.lineWidth = lw
      ctx.strokeStyle = PAL.leafDeep
      ctx.stroke()
      const lobes: [number, number][] = [
        [0, -0.46],
        [0.44, 0.12],
        [-0.44, 0.12],
      ]
      for (const [lx, ly] of lobes) {
        ctx.beginPath()
        ctx.arc(lx * r, ly * r, r * 0.5, 0, 6.2832)
        ctx.fillStyle = PAL.clover
        ctx.fill()
        outline(ctx, lw)
      }
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.16, 0, 6.2832)
      ctx.fillStyle = PAL.leafDeep
      ctx.fill()
      break
    }
    case 3: {
      // 솔방울: 세로로 긴 타원 + 비늘 갈매기 무늬
      ctx.beginPath()
      ctx.ellipse(0, r * 0.03, r * 0.9, r * 0.97, 0, 0, 6.2832)
      ctx.fillStyle = PAL.inkSoft
      ctx.fill()
      outline(ctx, lw)
      ctx.strokeStyle = PAL.apricot
      ctx.lineWidth = lw * 0.75
      for (let k = -2; k <= 2; k++) {
        const yy = k * r * 0.34
        const w = r * (0.72 - Math.abs(k) * 0.12)
        ctx.beginPath()
        ctx.moveTo(-w, yy - r * 0.16)
        ctx.lineTo(0, yy + r * 0.08)
        ctx.lineTo(w, yy - r * 0.16)
        ctx.stroke()
      }
      break
    }
    case 4: {
      // 버섯: 둥근 갓 + 흰 점 + 크림 대
      ctx.beginPath()
      ctx.moveTo(-r * 0.32, r * 0.05)
      ctx.lineTo(-r * 0.36, r * 0.95)
      ctx.quadraticCurveTo(0, r * 1.05, r * 0.36, r * 0.95)
      ctx.lineTo(r * 0.32, r * 0.05)
      ctx.closePath()
      ctx.fillStyle = PAL.cream
      ctx.fill()
      outline(ctx, lw)
      ctx.beginPath()
      ctx.moveTo(-r * 0.98, r * 0.12)
      ctx.bezierCurveTo(-r * 0.98, -r * 1.12, r * 0.98, -r * 1.12, r * 0.98, r * 0.12)
      ctx.quadraticCurveTo(0, r * 0.32, -r * 0.98, r * 0.12)
      ctx.closePath()
      ctx.fillStyle = PAL.coral
      ctx.fill()
      outline(ctx, lw)
      ctx.fillStyle = PAL.cream
      for (const [dx, dy, dr] of [
        [-0.45, -0.3, 0.15],
        [0.2, -0.55, 0.13],
        [0.55, -0.12, 0.11],
      ]) {
        ctx.beginPath()
        ctx.arc(dx * r, dy * r, dr * r, 0, 6.2832)
        ctx.fill()
      }
      break
    }
    case 5: {
      // 들꽃: 꽃잎 5장(라벤더) + 크림 가운데
      for (let k = 0; k < 5; k++) {
        const a = (270 + k * 72) % 360
        const cx = (COS[a] / 1024) * r * 0.52
        const cy = (SIN[a] / 1024) * r * 0.52
        ctx.save()
        orient(ctx, cx, cy, COS[a] / 1024, SIN[a] / 1024)
        ctx.beginPath()
        ctx.ellipse(0, 0, r * 0.36, r * 0.5, 0, 0, 6.2832)
        ctx.fillStyle = PAL.lavender
        ctx.fill()
        outline(ctx, lw)
        ctx.restore()
      }
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.3, 0, 6.2832)
      ctx.fillStyle = PAL.cream
      ctx.fill()
      outline(ctx, lw)
      break
    }
    default: {
      // 그루터기: 나이테 단면 + 새싹 하나
      ctx.beginPath()
      ctx.arc(0, 0, r * 0.97, 0, 6.2832)
      ctx.fillStyle = PAL.creamShade
      ctx.fill()
      ctx.lineWidth = lw * 1.5
      ctx.strokeStyle = PAL.inkSoft
      ctx.stroke()
      outline(ctx, lw * 0.6)
      ctx.strokeStyle = PAL.inkSoft
      ctx.lineWidth = lw * 0.6
      for (const k of [0.68, 0.42, 0.18]) {
        ctx.beginPath()
        ctx.arc(r * 0.06, r * 0.04, r * k, 0, 6.2832)
        ctx.stroke()
      }
      ctx.beginPath()
      ctx.moveTo(r * 0.1, -r * 0.92)
      ctx.quadraticCurveTo(r * 0.5, -r * 1.25, r * 0.62, -r * 0.82)
      ctx.quadraticCurveTo(r * 0.3, -r * 0.7, r * 0.1, -r * 0.92)
      ctx.fillStyle = PAL.leaf
      ctx.fill()
      outline(ctx, lw * 0.6)
    }
  }
}

function drawBody(ctx: Ctx, b: { x: number; y: number; r: number; stage: number }, alpha = 1): void {
  const d = Math.sqrt(b.x * b.x + b.y * b.y)
  const ux = d > 1e-6 ? b.x / d : 0
  const uy = d > 1e-6 ? b.y / d : -1
  ctx.save()
  ctx.globalAlpha = alpha
  orient(ctx, b.x, b.y, ux, uy)
  drawStage(ctx, b.stage, b.r)
  ctx.restore()
}

export interface Fx {
  stage: number
  x: number
  y: number
  /** 0..1 진행 */
  t: number
}

export interface Scene {
  bodies: readonly Body[]
  aim: number
  held: number | null
  /** 놓을 수 있나(아니면 든 물체를 흐리게) */
  ready: boolean
  /** 고리 밖 경고(0..1 깜빡임) */
  warn: number
  outIds: ReadonlySet<number>
  fx: readonly Fx[]
  /** 끝 화면: 끝을 만든 물체 id(엔진 overBy). 이 물체만 진하게 맨 위에 + 이중 테두리, 나머지는 흐리게. */
  culprit: number | null
}

/** 끝을 만든 물체 강조: 물체를 맨 위에 진하게 다시 그리고 둘레에 이중 테(위험색 굵게 + 잉크 가늘게). 흐림·필터 0. */
function drawCulprit(ctx: Ctx, b: Body): void {
  drawBody(ctx, b)
  ctx.lineWidth = 4.5
  ctx.strokeStyle = PAL.danger
  ctx.beginPath()
  ctx.arc(b.x, b.y, b.r + 4.5, 0, 6.2832)
  ctx.stroke()
  ctx.lineWidth = 1.6
  ctx.strokeStyle = PAL.ink
  ctx.beginPath()
  ctx.arc(b.x, b.y, b.r + 7.5, 0, 6.2832)
  ctx.stroke()
}

/** 판 전체. ctx는 판 단위 → 화면 px 변환이 걸린 상태(원점 = 판 가운데)로 받는다. */
export function drawScene(ctx: Ctx, s: Scene): void {
  // 투하 궤도(점선) — 드래그하는 길. 끝선(갈색 파선)과 색·굵기를 갈라 둔다.
  ctx.setLineDash([1.5, 8])
  ctx.lineWidth = 2.5
  ctx.strokeStyle = PAL.leafDeep
  ctx.globalAlpha = 0.6
  ctx.beginPath()
  ctx.arc(0, 0, R_SPAWN, 0, 6.2832)
  ctx.stroke()
  // 끝 고리(끝선) — 넘으면 위험색
  ctx.setLineDash([10, 6])
  ctx.lineWidth = 3.5
  ctx.strokeStyle = s.warn > 0 || s.culprit !== null ? PAL.danger : PAL.ink
  ctx.globalAlpha = s.culprit !== null ? 0.7 : s.warn > 0 ? 0.55 + 0.45 * s.warn : 0.85
  ctx.beginPath()
  ctx.arc(0, 0, R_RING, 0, 6.2832)
  ctx.stroke()
  ctx.globalAlpha = 1
  ctx.setLineDash([])
  // 이끼 섬: 돌(크림 그늘) 위에 이끼 방석이 몽글몽글 덮인 모양 — 매끈한 원판(행성 인상)을 피한다
  ctx.save()
  ctx.beginPath()
  ctx.arc(0, 0, R_ISLAND, 0, 6.2832)
  ctx.fillStyle = PAL.creamShade
  ctx.fill()
  ctx.clip()
  ctx.fillStyle = PAL.leaf
  for (let k = 0; k < 9; k++) {
    const a = (k * 40 + 15) % 360
    const rr = k % 2 === 0 ? 9.5 : 8
    ctx.beginPath()
    ctx.arc((COS[a] / 1024) * (R_ISLAND - 9), (SIN[a] / 1024) * (R_ISLAND - 9), rr, 0, 6.2832)
    ctx.fill()
  }
  ctx.beginPath()
  ctx.arc(0, 0, R_ISLAND - 11, 0, 6.2832)
  ctx.fill()
  ctx.fillStyle = PAL.clover
  for (const [a, k, rr] of [
    [200, 0.38, 4],
    [320, 0.5, 3.2],
    [80, 0.42, 3.6],
    [140, 0.12, 2.6],
  ] as const) {
    ctx.beginPath()
    ctx.arc((COS[a] / 1024) * R_ISLAND * k, (SIN[a] / 1024) * R_ISLAND * k, rr, 0, 6.2832)
    ctx.fill()
  }
  ctx.restore()
  ctx.beginPath()
  ctx.arc(0, 0, R_ISLAND, 0, 6.2832)
  ctx.lineWidth = 3
  ctx.strokeStyle = PAL.ink
  ctx.stroke()
  ctx.strokeStyle = PAL.leafDeep
  ctx.lineWidth = 2
  for (const [a, k] of [
    [250, 0.3],
    [20, 0.55],
    [110, 0.6],
  ] as const) {
    const cx = (COS[a] / 1024) * R_ISLAND * k
    const cy = (SIN[a] / 1024) * R_ISLAND * k
    ctx.beginPath()
    ctx.moveTo(cx - 3, cy + 3)
    ctx.lineTo(cx - 1, cy - 3)
    ctx.moveTo(cx + 1, cy + 3)
    ctx.lineTo(cx + 3, cy - 2)
    ctx.stroke()
  }
  // 조준선: 투하 자리 → 섬 가운데(떨어질 길 그대로)
  const ux = COS[s.aim] / 1024
  const uy = SIN[s.aim] / 1024
  if (s.held !== null) {
    ctx.setLineDash([3, 6])
    ctx.lineWidth = 2
    ctx.strokeStyle = PAL.ink
    ctx.globalAlpha = s.ready ? 0.55 : 0.25
    ctx.beginPath()
    ctx.moveTo(ux * (R_SPAWN - RADII[s.held] - 4), uy * (R_SPAWN - RADII[s.held] - 4))
    ctx.lineTo(ux * (R_ISLAND + 2), uy * (R_ISLAND + 2))
    ctx.stroke()
    ctx.setLineDash([])
    ctx.globalAlpha = 1
  }
  // 물체(끝 화면이면 원인 물체만 진하게)
  const culprit = s.culprit === null ? null : (s.bodies.find((b) => b.id === s.culprit) ?? null)
  for (const b of s.bodies) if (b !== culprit) drawBody(ctx, b, culprit !== null ? 0.45 : 1)
  if (culprit !== null) drawCulprit(ctx, culprit)
  // 고리 밖 물체 경고 테
  if (s.warn > 0) {
    ctx.lineWidth = 3
    ctx.strokeStyle = PAL.danger
    ctx.globalAlpha = 0.4 + 0.6 * s.warn
    for (const b of s.bodies) {
      if (!s.outIds.has(b.id)) continue
      ctx.beginPath()
      ctx.arc(b.x, b.y, b.r + 3, 0, 6.2832)
      ctx.stroke()
    }
    ctx.globalAlpha = 1
  }
  // 합치기 팝: 퍼지는 테 하나(파티클 0)
  for (const f of s.fx) {
    const r = RADII[Math.min(f.stage, RADII.length - 1)] * (1 + f.t * 0.9)
    ctx.globalAlpha = 1 - f.t
    ctx.lineWidth = 3
    ctx.strokeStyle = PAL.coral
    ctx.beginPath()
    ctx.arc(f.x, f.y, r, 0, 6.2832)
    ctx.stroke()
    ctx.globalAlpha = 1
  }
  // 든 물체(투하 자리)
  if (s.held !== null) {
    drawBody(ctx, { x: ux * R_SPAWN, y: uy * R_SPAWN, r: RADII[s.held], stage: s.held }, s.ready ? 1 : 0.45)
  }
}
