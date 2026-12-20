import { starPath } from './fx'
import { drawBubble } from './draw'
import { COUNTER, INK_STRIP, counterRect, counterValue, flightPos, slotCenter, slotLook, type StarHud, type TopBubble } from './hud'
import type { Pt } from './types'

/** 판 위 HUD·젤리 리본 그리기(카드 760, 캔버스 전용). 상태·자리 계산은 hud.ts — 여기는 그 값대로 칠만 한다. */

// 매 프레임 쓰는 고정값은 모듈을 읽을 때 한 번만 만든다(카드 760 후속 — 렌더 루프가 프레임마다 작은 배열·객체를 새로 만들지 않게).
// setLineDash는 받은 배열을 복사해 쓰므로 같은 배열을 다시 넘겨도 된다. 그림은 그대로다(hudDraw.test.ts가 호출 순서·인자를 고정).
const NO_DASH: readonly number[] = Object.freeze([])
const MISSED_SLOT_DASH: readonly number[] = Object.freeze([3, 2.5])
const MISSED_STAR_DASH: readonly number[] = Object.freeze([5, 4])
const COUNTER_BOX = counterRect()
const SLOT_CENTERS: readonly Pt[] = [slotCenter(0), slotCenter(1), slotCenter(2)]
const COUNTER_LABELS: readonly string[] = ['0/3', '1/3', '2/3', '3/3']
const COUNTER_TEXT_X = slotCenter(2).x + COUNTER.slot / 2 + 4
/** 나는 별 뒤 잔상: [몇 ms 전 자리, 불투명도]. */
const FLIGHT_TRAIL = [
  [70, 0.25],
  [35, 0.45],
] as const
const SWIRL_ARMS = [0, Math.PI] as const

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2)
  g.beginPath()
  g.moveTo(x + rr, y)
  g.arcTo(x + w, y, x + w, y + h, rr)
  g.arcTo(x + w, y + h, x, y + h, rr)
  g.arcTo(x, y + h, x, y, rr)
  g.arcTo(x, y, x + w, y, rr)
  g.closePath()
}

/** 잉크 띠: 판 윗변 안쪽. frac = 남은 잉크(0~1). 20% 아래면 주황. */
export function drawInkStrip(g: CanvasRenderingContext2D, frac: number): void {
  const { x0, y0, x1, y1 } = INK_STRIP
  const h = y1 - y0
  const f = Math.max(0, Math.min(1, frac))
  g.save()
  roundRect(g, x0, y0, x1 - x0, h, h / 2)
  g.fillStyle = 'rgba(43,26,12,0.42)'
  g.fill()
  if (f > 0) {
    roundRect(g, x0, y0, Math.max(h, (x1 - x0) * f), h, h / 2)
    g.fillStyle = f < 0.2 ? '#ffa36b' : '#fff3dc'
    g.fill()
  }
  roundRect(g, x0, y0, x1 - x0, h, h / 2)
  g.lineWidth = 1.2
  g.strokeStyle = 'rgba(91,58,30,0.75)'
  g.stroke()
  g.restore()
}

function starAt(g: CanvasRenderingContext2D, img: HTMLImageElement | null | undefined, p: Pt, size: number): void {
  if (img?.complete && img.naturalWidth) g.drawImage(img, p.x - size / 2, p.y - size / 2, size, size)
  else {
    g.fillStyle = '#ffd23a'
    g.strokeStyle = '#8a5a12'
    g.lineWidth = 1.4
    starPath(g, p.x, p.y, size / 2)
    g.fill()
    g.stroke()
  }
}

/** 별 목표 카운터(왼쪽 위 알약): 칸 3개(빈 칸 = 갈색 윤곽, 찬 칸 = 금별, 못 먹은 칸 = 회색 윤곽, 실패 = 흐린 회색) + 'n/3'. */
export function drawStarCounter(g: CanvasRenderingContext2D, h: StarHud, now: number, calm: boolean, img: HTMLImageElement | null | undefined): void {
  const c = COUNTER_BOX
  g.save()
  roundRect(g, c.x0, c.y0, c.x1 - c.x0, c.y1 - c.y0, (c.y1 - c.y0) / 2)
  g.fillStyle = 'rgba(255,243,220,0.94)'
  g.fill()
  g.lineWidth = 2.5
  g.strokeStyle = '#5b3a1e'
  g.stroke()
  for (let k = 0; k < 3; k++) {
    const p = SLOT_CENTERS[k]
    const look = slotLook(h, k, now, calm)
    const r = (COUNTER.slot / 2 - 0.5) * look.scale
    if (look.glow > 0) {
      g.fillStyle = `rgba(255,214,90,${0.55 * look.glow})`
      g.beginPath()
      g.arc(p.x, p.y, r + 5 * look.glow, 0, Math.PI * 2)
      g.fill()
    }
    if (look.state === 'filled' || look.state === 'lost') {
      g.globalAlpha = 1 - 0.65 * look.grey
      starAt(g, img, p, r * 2.1)
      g.globalAlpha = 1
      if (look.grey > 0) {
        g.fillStyle = `rgba(150,140,150,${0.55 * look.grey})`
        starPath(g, p.x, p.y, r)
        g.fill()
      }
    } else {
      g.lineWidth = 1.8
      g.strokeStyle = look.state === 'missed' ? `rgba(130,120,135,${0.55 + 0.45 * look.grey})` : 'rgba(91,58,30,0.55)'
      g.fillStyle = look.state === 'missed' ? `rgba(170,160,175,${0.35 * look.grey})` : 'rgba(91,58,30,0.08)'
      if (look.state === 'missed') g.setLineDash(MISSED_SLOT_DASH)
      starPath(g, p.x, p.y, r)
      g.fill()
      g.stroke()
      g.setLineDash(NO_DASH)
    }
  }
  g.font = '800 13px sans-serif'
  g.textAlign = 'left'
  g.textBaseline = 'middle'
  g.fillStyle = h.end?.kind === 'fail' ? 'rgba(91,58,30,0.55)' : '#5b3a1e'
  const n = counterValue(h)
  g.fillText(COUNTER_LABELS[n] ?? `${n}/3`, COUNTER_TEXT_X, c.y0 + (c.y1 - c.y0) / 2 + 1)
  g.restore()
}

/** 카운터로 날아가는 별(뒤에 옅은 잔상 2개). */
export function drawFlights(g: CanvasRenderingContext2D, h: StarHud, now: number, img: HTMLImageElement | null | undefined): void {
  if (!h.flights.length) return
  g.save()
  for (const f of h.flights) {
    for (const [lag, a] of FLIGHT_TRAIL) {
      const ghost = flightPos(f, now - lag)
      if (ghost.q <= 0) continue
      g.globalAlpha = a
      starAt(g, img, ghost.p, ghost.size * 0.8)
    }
    const cur = flightPos(f, now)
    g.globalAlpha = 1
    g.shadowColor = 'rgba(255,200,60,0.9)'
    g.shadowBlur = 10
    starAt(g, img, cur.p, cur.size)
    g.shadowBlur = 0
  }
  g.restore()
}

/** 착지 뒤 못 먹은 별: 금별이 grey(0~1)만큼 회색 점선 윤곽으로 바뀐다. */
export function drawMissedStar(g: CanvasRenderingContext2D, p: Pt, grey: number): void {
  g.save()
  g.lineWidth = 2.6
  g.setLineDash(MISSED_STAR_DASH)
  g.strokeStyle = `rgba(120,112,128,${0.35 + 0.6 * grey})`
  g.fillStyle = `rgba(235,230,240,${0.3 * grey})`
  starPath(g, p.x, p.y, 15)
  g.fill()
  g.stroke()
  g.restore()
}

export interface RibbonPalette {
  edge: string
  body: string
  shade: string
  gloss: string
}
/** 보통 선: 크림 젤리(튕기는 것들의 청록·산호와 헷갈리지 않게 크림 계열을 지킨다). */
export const CREAM_RIBBON: RibbonPalette = { edge: '#5b3a1e', body: '#fff0cf', shade: '#e2b874', gloss: 'rgba(255,255,255,0.95)' }
/** 6단계 젤리 선: 튕긴다는 표시로 산호색(예전 색 그대로에 광택만). */
export const JELLY_RIBBON: RibbonPalette = { edge: '#5b3a1e', body: '#ff7f6b', shade: '#d9573f', gloss: '#ffd6cc' }

function path(g: CanvasRenderingContext2D, pts: Pt[]): void {
  g.beginPath()
  g.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y)
}
/** 젤리 리본: 갈색 외곽선 + 몸통 + 아래쪽 그늘 + 위쪽 광택. pts는 그릴 선(눌림 출렁임이 들어간 복사본일 수 있다). */
export function drawRibbon(g: CanvasRenderingContext2D, pts: Pt[], pal: RibbonPalette): void {
  if (pts.length < 2) return
  g.save()
  g.lineCap = 'round'
  g.lineJoin = 'round'
  path(g, pts)
  g.strokeStyle = pal.edge
  g.lineWidth = 11
  g.stroke()
  g.strokeStyle = pal.body
  g.lineWidth = 7
  g.stroke()
  g.translate(0, 1.6)
  path(g, pts)
  g.strokeStyle = pal.shade
  g.lineWidth = 2.4
  g.globalAlpha = 0.8
  g.stroke()
  g.translate(0, -3.3)
  path(g, pts)
  g.strokeStyle = pal.gloss
  g.lineWidth = 1.7
  g.globalAlpha = 0.9
  g.stroke()
  g.restore()
}
/** 그리는 끝점 방울(손가락 아래 젤리 한 방울). calm이면 숨 쉬지 않는다. */
export function drawBead(g: CanvasRenderingContext2D, p: Pt, t: number, calm: boolean, pal: RibbonPalette): void {
  const r = 6.5 * (calm ? 1 : 1 + 0.1 * Math.sin(t / 90))
  g.save()
  g.fillStyle = pal.edge
  g.beginPath()
  g.arc(p.x, p.y, r + 2, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = pal.body
  g.beginPath()
  g.arc(p.x, p.y, r, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = 'rgba(255,255,255,0.9)'
  g.beginPath()
  g.arc(p.x - r * 0.35, p.y - r * 0.4, r * 0.32, 0, Math.PI * 2)
  g.fill()
  g.restore()
}
/** 빨려 드는 소용돌이(판 밖으로 떨어진 자리). q = 0~1. */
export function drawSwirl(g: CanvasRenderingContext2D, p: Pt, q: number, spin: number): void {
  const R = 22 * (1 - q) + 5
  g.save()
  g.lineCap = 'round'
  g.lineWidth = 3
  g.strokeStyle = `rgba(255,243,220,${0.85 * (1 - q * 0.6)})`
  for (const a of SWIRL_ARMS) {
    g.beginPath()
    g.arc(p.x, p.y, R, spin + a, spin + a + 1.9)
    g.stroke()
  }
  g.strokeStyle = `rgba(91,58,30,${0.5 * (1 - q)})`
  g.lineWidth = 2
  g.beginPath()
  g.arc(p.x, p.y, R * 0.55, -spin * 1.3, -spin * 1.3 + 2.4)
  g.stroke()
  g.restore()
}

/** 판 위쪽 말풍선(hud.topBubbleLayout): 한 줄은 예전 drawBubble 그대로, 두 줄은 같은 모양으로 18px 높다. */
export function drawTopBubble(g: CanvasRenderingContext2D, b: TopBubble): void {
  if (b.lines.length === 1) {
    drawBubble(g, b.lines[0], b.cx, b.cy, b.w)
    return
  }
  g.save()
  g.font = '700 15px sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  roundRect(g, b.cx - b.w / 2, b.cy - b.h / 2, b.w, b.h, 12)
  g.fillStyle = '#fff3dc'
  g.fill()
  g.lineWidth = 3
  g.strokeStyle = '#5b3a1e'
  g.stroke()
  g.fillStyle = '#5b3a1e'
  g.fillText(b.lines[0], b.cx, b.cy - 8, b.w - 20)
  g.fillText(b.lines[1], b.cx, b.cy + 10, b.w - 20)
  g.restore()
}
