/**
 * Acorn Hop 화면 연출(카드 767): 실패 장면, 결과 창 지연, 판 아래 위험 띠, 착지·줍기·별 표시, 1366 판 폭.
 * 전부 화면 전용이다. 엔진(src/lib/games/acornhop)의 상태는 읽기만 하고 바꾸지 않는다(판정 시점·점수·시드 그대로).
 * 시간은 모두 ms(rAF 시계)라 60Hz·120Hz 화면에서 길이가 같다.
 */
import { R, VIEW_H, W, objX, objectsInRange, type HopState, type Side } from '@/lib/games/acornhop/engine'

// ── 결과 창 지연(Plop 카드 759와 같은 방식) ──
/** 판이 끝난 뒤 결과 창(연습 오버레이·데일리 시트·판 아래 버튼)을 띄우기까지(ms). 그동안 실패 장면을 보여 준다. */
export const RESULT_DELAY_MS = 1000
/** 결과 창이 뜬 뒤 버튼이 입력을 받기까지(ms) — 연타하던 마지막 탭이 'Play again'에 꽂히지 않게 */
export const RESULT_ARM_MS = 250

/**
 * 결과 창 예약. RESULT_DELAY_MS 전에는 onShow를 부르지 않는다.
 * 돌려준 함수로 취소한다 — 새 판(↻·모드 전환·R 키)이 시작되면 늦게 뜨는 창이 새 판을 덮지 않게.
 */
export function scheduleResult(onShow: () => void, onArm: () => void): () => void {
  const a = setTimeout(onShow, RESULT_DELAY_MS)
  const b = setTimeout(onArm, RESULT_DELAY_MS + RESULT_ARM_MS)
  return () => {
    clearTimeout(a)
    clearTimeout(b)
  }
}

// ── 실패 장면 ──
/** 맞은 순간 화면 정지(ms). 엔진은 이미 끝났으니 판정과 무관하다. */
export const HIT_STOP_MS = 60
/** 추락: 판 아래에서 올라오는 구름 둑 높이(논리 px) */
export const BANK_H = 50
const HAZARD_R = { bramble: 16, storm: 18 } as const

export interface FailScene {
  kind: 'hit' | 'fall'
  /** 판이 끝난 rAF 시각(ms) */
  at: number
  /** 끝난 순간의 화면 카메라(장면 동안 고정) */
  cam: number
  /** 끝난 순간 토리(세계 좌표) */
  x: number
  y: number
  /** ✕ 자리(세계 좌표): 맞음 = 닿은 점, 추락 = 판 아래 가장자리 */
  mx: number
  my: number
  hazard: { kind: 'bramble' | 'storm'; x: number; y: number } | null
  /** 맞음: 밀려나는 쪽, 추락: 가운데 쪽 */
  dir: Side
  /** 높이(m) — 거리 표시 */
  m: number
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
/** (dx, dy) 방향 단위 벡터. 겹쳐 있으면 위쪽 */
function unit(dx: number, dy: number): [number, number] {
  const l = Math.hypot(dx, dy)
  return l < 1e-6 ? [0, -1] : [dx / l, dy / l]
}

/** 끝난 상태에서 장면을 만든다. 맞은 물체는 엔진과 같은 틱·같은 식(objX)으로 가장 가까운 위험물을 고른다. */
export function failScene(s: HopState, cam: number, at: number, m: number): FailScene {
  if (s.endReason === 'brambled' || s.endReason === 'stormed') {
    const want = s.endReason === 'brambled' ? 'bramble' : 'storm'
    let best: FailScene['hazard'] = null
    let bestD = Infinity
    for (const o of objectsInRange(s.seed, s.y - 60, s.y + 60)) {
      if (o.kind !== want || s.taken.includes(o.id)) continue
      const ox = objX(o, s.tick)
      const d = Math.hypot(ox - s.x, o.y - s.y)
      if (d < bestD) {
        bestD = d
        best = { kind: want, x: ox, y: o.y }
      }
    }
    const h = best ?? { kind: want, x: s.x, y: s.y }
    // ✕는 위험물 가장자리 바로 바깥(토리 쪽) — 맞은 물체가 ✕에 가려지지 않게
    const [ux, uy] = unit(s.x - h.x, s.y - h.y)
    const d = HAZARD_R[h.kind] + 8
    return { kind: 'hit', at, cam, x: s.x, y: s.y, mx: h.x + ux * d, my: h.y + uy * d, hazard: best, dir: s.x >= h.x ? 1 : -1, m }
  }
  return { kind: 'fall', at, cam, x: s.x, y: s.y, mx: clamp(s.x, 26, W - 26), my: cam + VIEW_H - 24, hazard: null, dir: s.x < W / 2 ? 1 : -1, m }
}

/** 장면 시각 t(ms)의 토리(화면 좌표). 움직임 줄이기면 맞은 물체 옆(✕ 너머)에 멈춰 두거나 구름 위에 고정(추락). */
export function failTori(sc: FailScene, t: number, reduced: boolean): { x: number; y: number; rot: number; show: boolean } {
  if (sc.kind === 'hit') {
    const y0 = sc.y - sc.cam
    if (reduced && sc.hazard) {
      const [ux, uy] = unit(sc.x - sc.hazard.x, sc.y - sc.hazard.y)
      const d = HAZARD_R[sc.hazard.kind] + R + 24
      return { x: clamp(sc.hazard.x + ux * d, 24, W - 24), y: sc.hazard.y + uy * d - sc.cam, rot: 0, show: true }
    }
    if (reduced || t <= HIT_STOP_MS) return { x: sc.x, y: y0, rot: 0, show: true }
    const u = (t - HIT_STOP_MS) / 1000
    const y = y0 - 230 * u + 750 * u * u
    return { x: sc.x + sc.dir * 70 * u, y, rot: sc.dir * 8 * u, show: y < VIEW_H + 60 }
  }
  const x0 = clamp(sc.x, 40, W - 40)
  if (reduced) return { x: x0, y: VIEW_H - 62, rot: 0, show: true }
  // 구름 둑에 튕겨 한 번 솟았다가(0.43초에 가장 높이) 0.87초에 구름 속으로 사라진다
  const u = t / 1000
  const h = 760 * u - 875 * u * u
  return { x: x0 + sc.dir * 18 * u, y: VIEW_H + 20 - Math.max(0, h), rot: sc.dir * 6.5 * u, show: h > 0 || t <= 0 }
}

/** 장면 흔들림(시간 기준). 맞음은 정지가 끝난 뒤 크게, 추락은 구름에 닿는 쿵 정도로. */
export function failShake(sc: FailScene, t: number, reduced: boolean): { x: number; y: number } {
  if (reduced) return { x: 0, y: 0 }
  const [amp, t0, tau] = sc.kind === 'hit' ? [7, HIT_STOP_MS, 120] : [4, 0, 140]
  if (t < t0 || t > t0 + 600) return { x: 0, y: 0 }
  const k = amp * Math.exp(-(t - t0) / tau)
  return { x: k * Math.sin(t * 0.9 + 1.3), y: k * 0.6 * Math.cos(t * 1.3) }
}

/** 글자·✕ 등장: 0.55 → 1.18 → 1 (움직임 줄이기면 처음부터 1) */
export function popScale(t: number, reduced: boolean): number {
  if (reduced) return 1
  if (t < 0) return 0.55
  if (t < 110) return 0.55 + 0.63 * (t / 110)
  if (t < 220) return 1.18 - 0.18 * ((t - 110) / 110)
  return 1
}

/** 구름 둑 높이: 0 → BANK_H(살짝 넘쳤다 자리 잡음). 움직임 줄이기면 처음부터 BANK_H */
export function bankRise(t: number, reduced: boolean): number {
  if (reduced) return BANK_H
  const k = clamp(t / 280, 0, 1)
  const c = 1.7
  return BANK_H * (1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2)
}

/** 맞은 자리에서 튀는 조각(정지가 끝난 뒤 0.6초). 움직임 줄이기면 없음. 상태 없는 함수라 프레임 수와 무관하다. */
export function hitBurst(sc: FailScene, t: number, reduced: boolean): Array<{ x: number; y: number; r: number; a: number; color: string }> {
  if (reduced || sc.kind !== 'hit' || t <= HIT_STOP_MS) return []
  const u = (t - HIT_STOP_MS) / 1000
  const a = 1 - u / 0.6
  if (a <= 0) return []
  const colors = sc.hazard?.kind === 'storm' ? ['#ffd84a', '#fff3b0', '#ffb020'] : ['#7da34a', '#a8c86a', '#5b3a1e']
  const out = []
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2 + 0.3
    const sp = 90 + (i % 3) * 45
    out.push({ x: sc.mx + Math.cos(ang) * sp * u, y: sc.my - sc.cam + Math.sin(ang) * sp * u + 300 * u * u, r: 2.8 - (i % 3) * 0.5, a, color: colors[i % 3] })
  }
  return out
}

// ── 판 아래 위험 띠(플레이 중) ──
/** 떨어지는 토리가 판 아래끝(끝 판정선 바로 위)에 가까울수록 0 → 1. 올라가는 중·섬 위·준비·끝이면 0. */
export function dangerLevel(s: Pick<HopState, 'phase' | 'grounded' | 'vy' | 'y'>, cam: number): number {
  if (s.phase !== 'flying' || s.grounded || s.vy <= 0) return 0
  return clamp((s.y - cam - VIEW_H * 0.8) / (VIEW_H * 0.2), 0, 1)
}

// ── 착지·줍기·별 표시 ──
export type PopKind = 'text' | 'dust' | 'fly'
export interface Pop {
  kind: PopKind
  /** 생긴 rAF 시각(ms) */
  at: number
  /** 세계 좌표 */
  x: number
  y: number
  text?: string
  color?: string
  /** 글자 뒤에 도토리 아이콘 */
  acorn?: boolean
}
export const POP_MS: Record<PopKind, number> = { text: 800, dust: 420, fly: 420 }
/** HUD 도토리 주머니 자리(판 논리 좌표) — 주운 도토리가 날아 들어가는 곳 */
export const POUCH = { x: W / 2, y: 18 }

/** 별 n개째 효과음 배율: 한 판 안에서 도-레-미… 음계로 오른다(8개마다 다시). */
export function starPitch(n: number): number {
  const scale = [1, 1.122, 1.26, 1.335, 1.498, 1.682, 1.888, 2]
  return scale[(Math.max(1, n) - 1) % scale.length]
}

/** 떠오르는 글자: 위로 34px, 마지막 40%에 흐려짐. 움직임 줄이기면 제자리에서 흐려지기만. */
export function textPop(t: number, reduced: boolean): { dy: number; a: number; s: number } {
  const k = clamp(t / POP_MS.text, 0, 1)
  return { dy: reduced ? 0 : -34 * (1 - (1 - k) ** 2), a: k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4, s: popScale(t, reduced) }
}

/** 주운 도토리가 주머니로 날아가는 위치(화면 좌표): 시작점 → POUCH, 끝으로 갈수록 작아짐 */
export function flyPos(sx: number, sy: number, t: number): { x: number; y: number; size: number } {
  const k = clamp(t / POP_MS.fly, 0, 1)
  const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
  return { x: sx + (POUCH.x - sx) * e, y: sy + (POUCH.y - sy) * e - Math.sin(k * Math.PI) * 30, size: 26 - 10 * k }
}

// ── 1366 첫 화면: 판 폭 = 판 윗변 아래 남은 세로 공간 × 비율(Plop 카드 759와 같은 식) ──
export const BOARD_GAP_BOTTOM = 16 // 판 아래 그림자·여백
const RATIO = W / VIEW_H
/** 판 폭(px). top = 판 윗변의 문서 y. 위 높이를 모르면 예전처럼 컨테이너 폭(최대 400px). 짧은 가로 화면은 50svh 아래로 줄이지 않는다. */
export function boardWidthPx(view: { h: number }, containerW: number, top: number | null): number {
  if (top === null) return containerW
  return Math.min(containerW, Math.max(0.5 * view.h * RATIO, (view.h - top - BOARD_GAP_BOTTOM) * RATIO))
}
/** boardWidthPx와 같은 식의 CSS(svh — 모바일 주소창 높이 변화에도 흔들리지 않게) */
export function boardWidthCss(top: number | null): string {
  if (top === null) return '100%'
  const r = RATIO.toFixed(4)
  return `min(100%, max(calc(50svh * ${r}), calc((100svh - ${Math.round(top) + BOARD_GAP_BOTTOM}px) * ${r})))`
}

// ── 그리기(캔버스 논리 좌표 W×VIEW_H, 호출 쪽이 배율·흔들림 변환을 건다) ──
type Sprite = HTMLImageElement | null

function badgeX(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.fillStyle = '#d94a3d'
  ctx.strokeStyle = '#5b3a1e'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(0, 0, 16, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = '#fff3dc'
  ctx.lineWidth = 4
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-6.5, -6.5)
  ctx.lineTo(6.5, 6.5)
  ctx.moveTo(6.5, -6.5)
  ctx.lineTo(-6.5, 6.5)
  ctx.stroke()
  ctx.restore()
}

function pill(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, text: string, font: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.font = `700 22px ${font}`
  const w = ctx.measureText(text).width + 24
  ctx.fillStyle = '#fff3dc'
  ctx.strokeStyle = '#5b3a1e'
  ctx.lineWidth = 3
  ctx.beginPath() // 알약 모양(roundRect는 옛 Safari에 없어 반원 둘로)
  ctx.arc(-w / 2 + 17, 0, 17, Math.PI / 2, (Math.PI * 3) / 2)
  ctx.arc(w / 2 - 17, 0, 17, -Math.PI / 2, Math.PI / 2)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#5b3a1e'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 0, 1)
  ctx.restore()
}

/** 판 아래 위험 띠와 ▼(떨어지는 토리 아래). 탄이 없을 때의 붉은 띠와 겹치면 더 진해진다. */
export function drawDanger(ctx: CanvasRenderingContext2D, level: number, x: number, now: number, reduced: boolean) {
  if (level <= 0) return
  const pulse = reduced ? 1 : 0.8 + 0.2 * Math.sin(now / 70)
  const g = ctx.createLinearGradient(0, VIEW_H - 70, 0, VIEW_H)
  g.addColorStop(0, 'rgba(255,77,109,0)')
  g.addColorStop(1, `rgba(255,77,109,${(0.5 * level * pulse).toFixed(3)})`)
  ctx.fillStyle = g
  ctx.fillRect(0, VIEW_H - 70, W, 70)
  if (level < 0.35) return
  const cx = clamp(x, 16, W - 16)
  const bob = reduced ? 0 : Math.sin(now / 90) * 2
  ctx.save()
  ctx.globalAlpha = Math.min(1, level * 1.4)
  ctx.fillStyle = '#ff4d6d'
  ctx.strokeStyle = '#fff3dc'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(cx - 11, VIEW_H - 22 + bob)
  ctx.lineTo(cx + 11, VIEW_H - 22 + bob)
  ctx.lineTo(cx, VIEW_H - 8 + bob)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

/** 장면 뒤쪽: 맞은 물체 번쩍임·고리, 튀는 조각(토리보다 먼저 그린다) */
export function drawFailBack(ctx: CanvasRenderingContext2D, sc: FailScene, t: number, reduced: boolean) {
  if (sc.kind !== 'hit' || !sc.hazard) return
  const hx = sc.hazard.x
  const hy = sc.hazard.y - sc.cam
  const hr = HAZARD_R[sc.hazard.kind] + 14
  // 번쩍임: 정지 동안 가장 밝고 0.3초에 걸쳐 잦아든다. 움직임 줄이기면 고리만 남긴다(맞은 물체 표시는 정보).
  const flash = reduced ? 0 : t <= HIT_STOP_MS ? 0.85 : Math.max(0, 0.85 * (1 - (t - HIT_STOP_MS) / 300))
  if (flash > 0) {
    const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, hr + 10)
    g.addColorStop(0, `rgba(255,255,240,${flash.toFixed(3)})`)
    g.addColorStop(1, 'rgba(255,255,240,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(hx, hy, hr + 10, 0, Math.PI * 2)
    ctx.fill()
  }
  const ring = reduced ? 0 : Math.min(1, t / 380)
  ctx.save()
  ctx.globalAlpha = reduced ? 0.9 : Math.max(0, 1 - ring * 0.7)
  ctx.strokeStyle = '#ff4d6d'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(hx, hy, hr + ring * 16, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
  for (const p of hitBurst(sc, t, reduced)) {
    ctx.globalAlpha = p.a
    ctx.fillStyle = p.color
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

/** 장면 속 토리(어지러운 얼굴): 맞으면 빙글 돌며 떨어지고, 추락하면 구름 둑에 튕겨 솟았다 가라앉는다. 머리 위 별 3개가 돈다. */
export function drawFailTori(ctx: CanvasRenderingContext2D, sc: FailScene, t: number, reduced: boolean, img: Sprite, facing: Side) {
  const p = failTori(sc, t, reduced)
  if (!p.show) return
  const size = 66
  ctx.save()
  ctx.translate(p.x, p.y + 4)
  ctx.rotate(p.rot)
  if (img && img.complete && img.naturalWidth) {
    ctx.save()
    ctx.scale(facing < 0 ? -1 : 1, 1)
    ctx.drawImage(img, -size / 2, -size * 0.62, size, size)
    ctx.restore()
  }
  // 어지러운 별(정보가 아닌 꾸밈이라 움직임 줄이기면 멈춘 채 둔다)
  const spin = reduced ? 0 : t / 160
  ctx.fillStyle = '#ffd84a'
  ctx.strokeStyle = '#5b3a1e'
  ctx.lineWidth = 1.5
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI * 2) / 3
    const sx = Math.cos(a) * 20
    const sy = -size * 0.62 - 4 + Math.sin(a) * 6
    ctx.beginPath()
    for (let j = 0; j < 10; j++) {
      const r = j % 2 ? 2.4 : 5.5
      const aa = (j * Math.PI) / 5 - Math.PI / 2
      ctx.lineTo(sx + Math.cos(aa) * r, sy + Math.sin(aa) * r)
    }
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

/** 장면 앞쪽: 추락이면 구름 둑·붉은 띠·구름 속 연기, 그리고 ✕와 거리(m) 알약 */
export function drawFailFront(ctx: CanvasRenderingContext2D, sc: FailScene, t: number, reduced: boolean, cloud: Sprite, font: string) {
  if (sc.kind === 'fall') {
    const a = reduced ? 0.4 : Math.max(0.18, 0.5 - t / 1400)
    const g = ctx.createLinearGradient(0, VIEW_H - 90, 0, VIEW_H)
    g.addColorStop(0, 'rgba(255,77,109,0)')
    g.addColorStop(1, `rgba(255,77,109,${a.toFixed(3)})`)
    ctx.fillStyle = g
    ctx.fillRect(0, VIEW_H - 90, W, 90)
    const top = VIEW_H - bankRise(t, reduced)
    if (cloud && cloud.complete && cloud.naturalWidth) {
      const cw = 150
      const ch = cw * (cloud.naturalHeight / cloud.naturalWidth)
      for (let i = 0; i < 4; i++) {
        const x = -40 + i * 100 + (i % 2) * 14
        ctx.drawImage(cloud, x - cw / 2 + 40, top - ch * 0.22 + (i % 2) * 8, cw, ch)
      }
    } else {
      ctx.fillStyle = '#fff3dc'
      ctx.fillRect(0, top, W, VIEW_H - top)
    }
    // 토리가 구름 속으로 사라지는 순간의 연기(0.85~1.2초)
    if (!reduced && t > 850 && t < 1250) {
      const k = (t - 850) / 400
      const x0 = clamp(sc.x, 40, W - 40) + sc.dir * 16
      ctx.fillStyle = '#fff3dc'
      for (let i = 0; i < 5; i++) {
        ctx.globalAlpha = Math.max(0, 1 - k)
        ctx.beginPath()
        ctx.arc(x0 + (i - 2) * 14 * (0.6 + k), top - 4 - k * 18 * (1 - Math.abs(i - 2) / 3), 6 + k * 6, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
  }
  const mx = sc.mx
  const my = sc.my - sc.cam
  badgeX(ctx, mx, my, popScale(t, reduced))
  const label = `${sc.m} m`
  if (sc.kind === 'fall') pill(ctx, W / 2, VIEW_H * 0.36, popScale(t - 120, reduced), label, font)
  else pill(ctx, clamp(mx, 56, W - 56), my < 110 ? my + 42 : my - 42, popScale(t - 120, reduced), label, font)
}

/** 착지 먼지·떠오르는 글자·주머니로 날아가는 도토리. 끝난 것은 목록에서 뺀다. */
export function drawPops(ctx: CanvasRenderingContext2D, pops: Pop[], now: number, cam: number, reduced: boolean, font: string, acorn: Sprite) {
  const hasAcorn = !!(acorn && acorn.complete && acorn.naturalWidth)
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i]
    const t = now - p.at
    if (t > POP_MS[p.kind]) {
      pops.splice(i, 1)
      continue
    }
    if (t < 0) continue
    const sx = p.x
    const sy = p.y - cam
    if (p.kind === 'dust') {
      if (reduced) continue
      const k = t / POP_MS.dust
      ctx.fillStyle = '#fff3dc'
      for (let j = 0; j < 6; j++) {
        const side = j % 2 ? 1 : -1
        const d = 10 + (j >> 1) * 9
        ctx.globalAlpha = 0.85 * (1 - k)
        ctx.beginPath()
        ctx.arc(sx + side * (d + 26 * k), sy - 2 - 10 * k * (1 - (j >> 1) * 0.3), 3.5 + 4 * k, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    } else if (p.kind === 'fly') {
      if (reduced || !hasAcorn) continue
      const f = flyPos(sx, sy, t)
      ctx.drawImage(acorn!, f.x - f.size / 2, f.y - f.size / 2, f.size, f.size)
    } else if (p.text) {
      const tp = textPop(t, reduced)
      ctx.save()
      ctx.globalAlpha = Math.max(0, tp.a)
      ctx.font = `700 20px ${font}`
      const tw = ctx.measureText(p.text).width
      const iw = p.acorn && hasAcorn ? 20 : 0
      const half = (tw + iw) / 2 + 6
      ctx.translate(clamp(sx, half, W - half), clamp(sy - 30 + tp.dy, 54, VIEW_H - 16))
      ctx.scale(tp.s, tp.s)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      ctx.lineWidth = 5
      ctx.lineJoin = 'round'
      ctx.strokeStyle = '#3a2410'
      ctx.strokeText(p.text, -(tw + iw) / 2, 0)
      ctx.fillStyle = p.color ?? '#fff3dc'
      ctx.fillText(p.text, -(tw + iw) / 2, 0)
      if (iw) ctx.drawImage(acorn!, -(tw + iw) / 2 + tw + 2, -10, 18, 18)
      ctx.restore()
    }
  }
}
