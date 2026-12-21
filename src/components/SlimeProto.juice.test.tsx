import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * 카드 760 손맛(화면 전용)이 실제 렌더 루프에서 부르는 효과음 순서. 캔버스는 무엇이든 받는 가짜 2D 컨텍스트로 돌리고(그림은 보지 않는다),
 * rAF·performance.now를 손으로 움직인다. 엔진 결과(착지·별 수)는 그대로이고 소리·카운터 연출만 붙었는지 본다.
 */
const sfx = vi.hoisted(() => ({ calls: [] as [string, number | undefined][] }))
vi.mock('@/lib/sound/useSlimeAudio', () => ({ useSlimeAudio: () => ({ unlock: () => null, warm: () => {}, play: (s: string, n?: number) => sfx.calls.push([s, n]) }) }))
vi.mock('@/lib/hit', () => ({ sendHit: () => {}, visitorId: () => 'v' }))

import { SlimeProto } from './SlimeProto'
import { demoGesture, shownHintLine } from '@/lib/games/slime/guide'
import { planForDay } from '@/lib/games/slime/plan'
import { EN } from '@/lib/games/slime/strings'
import type { Pt } from '@/lib/games/slime/types'

const plan = planForDay('2026-12-17')
let now = 0
let frames = new Map<number, FrameRequestCallback>()
let nextId = 0

function fakeCtx(): CanvasRenderingContext2D {
  const store: Record<string | symbol, unknown> = {}
  const proxy: unknown = new Proxy(store, {
    get: (t, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 100 }) : () => proxy),
    set: (t, k, v) => {
      t[k] = v
      return true
    },
  })
  return proxy as CanvasRenderingContext2D
}
function runFor(ms: number) {
  const end = now + ms
  while (now < end) {
    now += 16
    const cbs = [...frames.values()]
    frames.clear()
    act(() => {
      for (const cb of cbs) cb(now)
    })
  }
}
const dense = (pts: Pt[]) => {
  const out: Pt[] = []
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    out.push(a)
    if (b) {
      const n = Math.floor(Math.hypot(b.x - a.x, b.y - a.y) / 6)
      for (let k = 1; k < n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n })
    }
  }
  return out
}
function draw(pts: Pt[]) {
  const zone = screen.getByTestId('slime-zone')
  fireEvent.pointerDown(zone, { pointerId: 1, clientX: pts[0].x, clientY: pts[0].y })
  for (const p of pts.slice(1)) {
    now += 16
    fireEvent.pointerMove(zone, { pointerId: 1, clientX: p.x, clientY: p.y })
  }
  fireEvent.pointerUp(zone, { pointerId: 1, clientX: pts[pts.length - 1].x, clientY: pts[pts.length - 1].y })
}
const names = () => sfx.calls.map(([s]) => s)
const idx = (s: string, n?: number) => sfx.calls.findIndex(([a, b]) => a === s && (n === undefined || b === n))

function setReduce(on: boolean) {
  window.matchMedia = ((q: string) => ({ matches: on && q.includes('reduce'), media: q, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false })) as typeof window.matchMedia
}

beforeEach(() => {
  sfx.calls = []
  now = 1000
  frames = new Map()
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frames.set(++nextId, cb)
    return nextId
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(performance, 'now').mockImplementation(() => now)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => fakeCtx() as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, width: 390, height: 560, right: 390, bottom: 560, toJSON: () => ({}) } as DOMRect)
  if (!HTMLElement.prototype.setPointerCapture) HTMLElement.prototype.setPointerCapture = () => {}
  setReduce(false)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  setReduce(false)
})

describe('SlimeProto 손맛(카드 760) — 효과음 호출', () => {
  it('3/3 착지: 그리기 틱이 오르고, 별마다 먹는 음 → 카운터 칸 음(1·2·3), 착지 뒤 칸이 차례로 터지는 음', () => {
    render(<SlimeProto text={EN} plan={plan} fixedStage={0} devTools={false} />)
    runFor(100)
    draw(dense(shownHintLine(plan[0])!))
    const ticks = sfx.calls.filter(([s]) => s === 'ink').map(([, q]) => q!)
    expect(ticks.length).toBeGreaterThanOrEqual(3)
    for (let i = 1; i < ticks.length; i++) expect(ticks[i]).toBeGreaterThan(ticks[i - 1])
    expect(names()).toContain('release')
    runFor(3200)
    expect(screen.getByRole('status')).toHaveTextContent(/^Landed! ⭐⭐⭐/)
    for (const n of [1, 2, 3]) {
      expect(idx('acorn', n), `acorn ${n}`).toBeGreaterThan(-1)
      expect(idx('starFill', n), `starFill ${n}`).toBeGreaterThan(idx('acorn', n)) // 날아가 칸에 닿은 뒤
      expect(idx('perfect', n), `perfect ${n}`).toBeGreaterThan(idx('nest'))
    }
    expect(idx('perfect', 1)).toBeLessThan(idx('perfect', 2))
    expect(idx('perfect', 2)).toBeLessThan(idx('perfect', 3))
    expect(sfx.calls.filter(([s]) => s === 'perfect')).toHaveLength(3) // 한 번씩만
  })

  it('1/3 착지: 칸 음은 한 번, 3/3 터짐은 없다', () => {
    render(<SlimeProto text={EN} plan={plan} fixedStage={0} devTools={false} />)
    runFor(100)
    draw(demoGesture(plan[0]))
    runFor(3200)
    expect(screen.getByRole('status')).toHaveTextContent(/^Landed! ⭐☆☆/)
    expect(sfx.calls.filter(([s]) => s === 'starFill')).toEqual([['starFill', 1]])
    expect(names()).not.toContain('perfect')
  })

  it('움직임 줄이기: 별이 날지 않고 먹는 그 프레임에 칸이 찬다(정보·소리는 그대로)', () => {
    setReduce(true)
    render(<SlimeProto text={EN} plan={plan} fixedStage={0} devTools={false} />)
    runFor(100)
    draw(dense(shownHintLine(plan[0])!))
    runFor(3200)
    for (const n of [1, 2, 3]) expect(idx('starFill', n), `starFill ${n}`).toBe(idx('acorn', n) + 1)
    expect(sfx.calls.filter(([s]) => s === 'perfect')).toHaveLength(3)
  })

  it('벽 실패(3단계 기둥): 부딪히는 순간 낮은 쿵, 끝은 예전 멈춤 소리', () => {
    render(<SlimeProto text={EN} plan={plan} fixedStage={2} devTools={false} />)
    runFor(100)
    draw(demoGesture(plan[2]))
    runFor(5000)
    expect(screen.getByRole('status')).toHaveTextContent(/Blocked by a wall/)
    expect(idx('bump')).toBeGreaterThan(idx('release'))
    expect(idx('stalled')).toBeGreaterThan(idx('bump'))
  })

  it('떨어짐 실패: 빨려 드는 연출을 그려도 예외 없이 끝나고, 실패 문구는 예전 그대로', () => {
    render(<SlimeProto text={EN} plan={plan} fixedStage={0} devTools={false} />)
    runFor(100)
    draw(dense([{ x: 75, y: 150 }, { x: 10, y: 230 }]))
    runFor(3000)
    expect(screen.getByRole('status')).toHaveTextContent(EN.failLine.fell)
    expect(names()).toContain('fell')
    expect(screen.getByTestId('slime-redraw')).toHaveTextContent('Redraw')
  })

  it('연습(chaseStars): 별 3개 못 받고 착지하면 Redraw 자리에 "Redraw for 3★", 3/3이면 그냥 Redraw', () => {
    const r = render(<SlimeProto text={EN} plan={plan} fixedStage={0} devTools={false} chaseStars />)
    runFor(100)
    draw(demoGesture(plan[0]))
    runFor(3200)
    expect(screen.getByTestId('slime-redraw')).toHaveAccessibleName(/Redraw for 3★/)
    r.unmount()
    render(<SlimeProto text={EN} plan={plan} fixedStage={0} devTools={false} chaseStars />)
    runFor(100)
    draw(dense(shownHintLine(plan[0])!))
    runFor(3200)
    expect(screen.getByTestId('slime-redraw')).toHaveAccessibleName('Redraw')
  })

  it('오늘 합계 칩(카드 760): 일일 단계 클리어 뒤에만 판 하단에 뜨고, 그리기·재생·실패·연습(미전달)에는 보이지 않는다', () => {
    const r = render(<SlimeProto text={EN} plan={plan} fixedStage={0} devTools={false} todayChip="Today · 1/6 · ★ 3/18 · 350 pts" />)
    runFor(100)
    expect(screen.queryByTestId('slime-today-chip')).toBeNull()
    draw(dense(shownHintLine(plan[0])!))
    expect(screen.queryByTestId('slime-today-chip')).toBeNull()
    runFor(3200)
    const chip = screen.getByTestId('slime-today-chip')
    expect(chip).toHaveTextContent('Today · 1/6 · ★ 3/18 · 350 pts')
    expect(chip.className).toContain('pointer-events-none')
    expect(chip.className).toContain('text-[13px]')
    r.unmount()

    render(<SlimeProto text={EN} plan={plan} fixedStage={0} devTools={false} todayChip="Today · 1/6 · ★ 3/18 · 350 pts" />)
    runFor(100)
    draw(dense([{ x: 75, y: 150 }, { x: 10, y: 230 }]))
    runFor(3000)
    expect(screen.queryByTestId('slime-today-chip')).toBeNull()
  })
})
