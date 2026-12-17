/**
 * Solitaire 화면 움직임(카드 776) — solitaireFeel의 계획을 Web Animations로 그린다. React가 그린 카드는 건드리지 않고
 * (잠깐 숨기기만 하고), 날아가는 복제본·접히는 뒷면은 판 위 연출 칸(fx)에 붙였다 스스로 지운다.
 * transform·opacity만 움직여 레이아웃을 다시 하지 않는다. Web Animations가 없는 환경(jsdom 등)이면 아무것도 하지 않는다.
 */
import {
  DRAW_MS,
  FLIP_BACK_FRAMES,
  FLIP_FACE_FRAMES,
  FLIP_MS,
  HIDE_FRAMES,
  type MotionPlan,
  SHAKE_FRAMES,
  SHAKE_MS,
  WIN_HOP_FRAMES,
  WIN_HOP_MS,
  WIN_HOP_STAGGER_MS,
  drawKeyframes,
  slideKeyframes,
} from './solitaireFeel'

/** 카드 뒷면 색 — 화면의 CardBack과 접히는 뒷면 복제가 같이 쓴다 */
export const CARD_BACK_STYLE = {
  borderColor: 'var(--neon-cyan)',
  background: 'repeating-linear-gradient(45deg, rgba(34,211,238,0.28) 0 6px, rgba(139,92,246,0.28) 6px 12px)',
  boxShadow: 'inset 0 0 8px rgba(34,211,238,0.35)',
} as const

interface Box {
  left: number
  top: number
  width: number
  height: number
}

export interface PendingMotion {
  plan: MotionPlan
  /** 옮긴 카드가 옮기기 전에 있던 자리(화면 좌표) */
  from: Map<string, Box>
  /** 스톡 자리(넘긴 카드의 출발점) */
  stock: Box | null
  /** 미끄러짐 시간 */
  ms: number
}

const boxOf = (el: Element): Box => {
  const r = el.getBoundingClientRect()
  return { left: r.left, top: r.top, width: r.width, height: r.height }
}
const canAnimate = (el: Element | null | undefined): el is HTMLElement =>
  !!el && typeof (el as HTMLElement).animate === 'function'
const cardEl = (board: HTMLElement, id: string) => board.querySelector<HTMLElement>(`[data-card="${id}"]`)

/** 수를 커밋하기 직전(화면이 아직 옛 판일 때) 옮길 카드의 자리를 잰다. 아직 날고 있는 카드는 지금 보이는 복제본 자리에서. */
export function captureMotion(board: HTMLElement, fx: HTMLElement | null, plan: MotionPlan, ms: number): PendingMotion {
  const from = new Map<string, Box>()
  for (const id of plan.moved) {
    const el = fx?.querySelector(`[data-fly="${id}"]`) ?? cardEl(board, id)
    if (el) from.set(id, boxOf(el))
  }
  const stock = plan.drawn.length ? board.querySelector('[data-testid="stock"]') : null
  return { plan, from, stock: stock ? boxOf(stock) : null, ms }
}

function place(el: HTMLElement, at: Box) {
  Object.assign(el.style, {
    position: 'absolute',
    left: `${at.left}px`,
    top: `${at.top}px`,
    width: `${at.width}px`,
    height: `${at.height}px`,
    margin: '0',
  })
}

/** 날아가는 복제본: 카드 그림(첫 자식)만 복사한다 — 버튼·이름표·테스트 id는 따라오지 않는다 */
function flyer(el: HTMLElement, id: string, at: Box): HTMLElement {
  const vis = (el.firstElementChild ?? el).cloneNode(true) as HTMLElement
  vis.setAttribute('data-fly', id)
  place(vis, at)
  return vis
}

function backGhost(at: Box): HTMLElement {
  const d = document.createElement('div')
  d.setAttribute('data-fly-back', '')
  place(d, at)
  Object.assign(d.style, { borderWidth: '1px', borderStyle: 'solid', borderRadius: '0.35rem', ...CARD_BACK_STYLE })
  return d
}

function run(el: HTMLElement, frames: Keyframe[], opts: KeyframeAnimationOptions, removeAfter = false) {
  const a = el.animate(frames, opts)
  if (removeAfter) a.onfinish = a.oncancel = () => el.remove()
  return a
}

/** 커밋 뒤(새 판이 그려진 직후, 칠하기 전)에 부른다 — 첫 칠한 프레임부터 카드가 출발 자리에 있다 */
export function runMotion(board: HTMLElement, fx: HTMLElement, p: PendingMotion): void {
  const o = board.getBoundingClientRect()
  const local = (b: Box): Box => ({ left: b.left - o.left, top: b.top - o.top, width: b.width, height: b.height })

  for (const id of p.plan.flipped) {
    const el = cardEl(board, id)
    if (!canAnimate(el)) continue
    const back = backGhost(local(boxOf(el)))
    fx.appendChild(back)
    run(back, FLIP_BACK_FRAMES, { duration: FLIP_MS / 2, easing: 'ease-in', fill: 'forwards' }, true)
    run(el, FLIP_FACE_FRAMES, { duration: FLIP_MS, easing: 'ease-out' })
  }

  for (const id of p.plan.moved) {
    const el = cardEl(board, id)
    const from = p.from.get(id)
    if (!canAnimate(el) || !from) continue
    fx.querySelector(`[data-fly="${id}"]`)?.remove()
    const to = boxOf(el)
    const dx = from.left - to.left
    const dy = from.top - to.top
    if (Math.abs(dx) + Math.abs(dy) < 1) continue
    const fly = flyer(el, id, local(to))
    fx.appendChild(fly)
    run(fly, slideKeyframes(dx, dy, p.plan.landed.includes(id)), { duration: p.ms, fill: 'forwards' }, true)
    run(el, HIDE_FRAMES, { duration: p.ms })
  }

  const top = p.plan.drawn[p.plan.drawn.length - 1]
  const el = top ? cardEl(board, top) : null
  if (top && p.stock && canAnimate(el)) {
    const to = boxOf(el)
    const k = drawKeyframes(p.stock.left - to.left, p.stock.top - to.top)
    const at = local(to)
    const back = backGhost(at)
    const face = flyer(el, top, at)
    fx.append(back, face)
    run(back, k.back, { duration: DRAW_MS / 2, easing: 'ease-in', fill: 'forwards' }, true)
    run(face, k.face, { duration: DRAW_MS / 2, delay: DRAW_MS / 2, easing: 'ease-out', fill: 'both' }, true)
    run(el, HIDE_FRAMES, { duration: DRAW_MS })
  }
}

/** 못 놓는 곳: 고른 카드(줄)가 짧게 흔들렸다 제자리 */
export function shakeSelected(board: HTMLElement): void {
  for (const el of board.querySelectorAll<HTMLElement>('[data-selected="true"]')) {
    if (canAnimate(el)) el.animate(SHAKE_FRAMES, { duration: SHAKE_MS, easing: 'ease-out' })
  }
}

/** 승리: 기초 네 더미의 맨 위 카드가 왼쪽부터 차례로 뛴다 */
export function winHop(board: HTMLElement): void {
  board.querySelectorAll<HTMLElement>('[data-testid="foundation"]').forEach((pile, i) => {
    const cards = pile.querySelectorAll<HTMLElement>('[data-card]')
    const el = cards[cards.length - 1]
    if (canAnimate(el)) el.animate(WIN_HOP_FRAMES, { duration: WIN_HOP_MS, delay: i * WIN_HOP_STAGGER_MS, easing: 'cubic-bezier(.3,.7,.4,1)' })
  })
}

/** 새 판·언마운트: 날던 복제본을 지우고 진행 중인 카드 움직임을 멈춘다 */
export function stopMotion(board: HTMLElement | null, fx: HTMLElement | null): void {
  fx?.replaceChildren()
  const anims = (board as (HTMLElement & { getAnimations?: (o?: { subtree: boolean }) => Animation[] }) | null)?.getAnimations?.({ subtree: true })
  anims?.forEach((a) => a.cancel())
}
