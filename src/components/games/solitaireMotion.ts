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
  SLIDE_EASE,
  WIN_HOP_FRAMES,
  WIN_HOP_MS,
  WIN_HOP_STAGGER_MS,
  drawKeyframes,
  returnKeyframes,
  slideKeyframes,
} from './solitaireFeel'
// 카드 뒷면 그림(카드 776 2차) — 화면의 CardBack과 접히는 뒷면 복제가 같이 쓴다
import { CARD_BACK_STYLE } from './solitaireArt'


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
  Object.assign(d.style, { borderWidth: '1px', borderStyle: 'solid', ...CARD_BACK_STYLE })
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

// ── 끌어 놓기(카드 776 3차 — D6) ──

/** 끄는 카드의 복제본(연출 칸)과 그동안 숨긴 진짜 카드 */
export interface DragGhost {
  ghosts: HTMLElement[]
  hidden: HTMLElement[]
}

/** 든 카드 그림자 — 정원 규칙대로 블러 없는 단단한 그림자, 탁자에서 더 떠 보이게 아래로 6px */
export const LIFT_SHADOW =
  '0 -1px 0 color-mix(in srgb, var(--garden-ink-deep) 22%, transparent), 0 6px 0 color-mix(in srgb, var(--garden-ink-deep) 32%, transparent)'

/**
 * 끌기 시작: 끄는 카드(줄이면 맨 앞부터)마다 그림만 복사해 연출 칸 같은 자리에 붙이고 진짜 카드는 숨긴다.
 * 복제본은 data-fly를 달아 두어, 놓는 순간 captureMotion이 '지금 보이는 자리'(손가락 끝)를 출발점으로 잰다 —
 * 놓은 카드는 손을 뗀 자리에서 도착 자리로 미끄러진다(탭 이동과 같은 runMotion).
 */
export function liftCards(board: HTMLElement, fx: HTMLElement, cards: { el: HTMLElement; id: string }[]): DragGhost {
  const o = board.getBoundingClientRect()
  const g: DragGhost = { ghosts: [], hidden: [] }
  cards.forEach(({ el, id }, i) => {
    // 아직 날아오던 카드(넘기기·탭 이동 180ms 안)를 바로 들면: 날던 복제본은 지우고 진짜 카드의 숨김 움직임도 멈춘다 —
    // 두 장이 겹쳐 보이지 않고, 놓을 때 captureMotion이 날던 복제본이 아니라 든 복제본 자리를 잰다(카드 776 3차 리뷰)
    fx.querySelectorAll(`[data-fly="${id}"]`).forEach((f) => {
      f.getAnimations?.().forEach((a) => a.cancel())
      f.remove()
    })
    el.getAnimations?.().forEach((a) => a.cancel())
    const b = boxOf(el)
    const ghost = flyer(el, id, { left: b.left - o.left, top: b.top - o.top, width: b.width, height: b.height })
    ghost.setAttribute('data-drag-ghost', '')
    ghost.style.zIndex = String(i + 1)
    ghost.style.boxShadow = LIFT_SHADOW
    fx.appendChild(ghost)
    el.style.visibility = 'hidden'
    g.ghosts.push(ghost)
    g.hidden.push(el)
  })
  return g
}

/** 손가락(마우스)을 따라간다 — transform만 바꿔 레이아웃을 다시 하지 않는다 */
export function moveGhost(g: DragGhost, dx: number, dy: number): void {
  for (const el of g.ghosts) el.style.transform = `translate(${dx}px, ${dy}px)`
}

/** 숨긴 진짜 카드를 다시 보인다(놓기 직전 — 커밋하면 React가 도착 자리에 다시 그린다) */
export function unhideCards(g: DragGhost): void {
  for (const el of g.hidden) el.style.visibility = ''
}

/** 복제본을 지우고 진짜 카드를 보인다 */
export function releaseGhost(g: DragGhost): void {
  for (const el of g.ghosts) {
    el.getAnimations?.().forEach((a) => a.cancel())
    el.remove()
  }
  unhideCards(g)
}

/**
 * 못 놓는 곳에 놓음: 복제본이 손을 뗀 자리에서 제자리로 미끄러져 돌아간 뒤 지워지고 진짜 카드가 보인다.
 * shake=true(못 놓는 줄·기초 위)면 놓은 자리에서 D1 흔들림 뒤 제자리로 돌아간다(카드 776 D6).
 * ms가 0(움직임 줄이기)이거나 Web Animations가 없으면 바로 제자리. 돌려주는 finish()는 돌아가는 중 바로 끝낸다(다음 끌기·새 판).
 */
export function returnGhost(
  g: DragGhost,
  dx: number,
  dy: number,
  ms: number,
  onDone: () => void,
  shake = false,
): () => void {
  let done = false
  const finish = () => {
    if (done) return
    done = true
    releaseGhost(g)
    onDone()
  }
  if (ms <= 0 || !g.ghosts.every(canAnimate) || (!shake && Math.abs(dx) + Math.abs(dy) < 1)) {
    finish()
    return finish
  }
  const frames = returnKeyframes(dx, dy, shake)
  const duration = shake ? ms + SHAKE_MS : ms
  let left = g.ghosts.length
  const settle = () => {
    if (--left === 0) finish()
  }
  for (const el of g.ghosts) {
    const a = el.animate(frames, {
      duration,
      easing: shake ? 'linear' : SLIDE_EASE,
      fill: 'forwards',
    })
    a.onfinish = settle
    a.oncancel = settle
  }
  return finish
}

/** 새 판·언마운트: 날던 복제본을 지우고 진행 중인 카드 움직임을 멈춘다 */
export function stopMotion(board: HTMLElement | null, fx: HTMLElement | null): void {
  fx?.replaceChildren()
  const anims = (board as (HTMLElement & { getAnimations?: (o?: { subtree: boolean }) => Animation[] }) | null)?.getAnimations?.({ subtree: true })
  anims?.forEach((a) => a.cancel())
}
