import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
const play = vi.fn()
vi.mock('@/lib/sound/useGameSound', () => ({ useGameSound: () => ({ play, warm: vi.fn(), muted: false, toggleMuted: vi.fn() }) }))
// 딜만 바꿔 끼운다. 엔진의 수·판정·점수는 진짜 그대로.
const deals: State[] = []
vi.mock('@/lib/games/solitaire/engine', async (orig) => {
  const real = await orig<typeof import('@/lib/games/solitaire/engine')>()
  return { ...real, createGame: (seed: number) => deals.shift() ?? real.createGame(seed) }
})

import { GameSolitaire } from './GameSolitaire'
import { SHAKE_MS, SLIDE_MS } from './solitaireFeel'
import {
  type Card,
  type State,
  type Suit,
  tableauToFoundation,
  tableauToTableau,
  wasteToFoundation,
  wasteToTableau,
} from '@/lib/games/solitaire/engine'

// 카드 776 3차(D6) 끌어 놓기 — 실제 컴포넌트로: 놓은 결과가 엔진 이동 함수와 같은 판, 못 놓으면 판 그대로·카드 다시 보임,
// 8px 전에 떼면 예전 탭, 끌기 뒤 클릭은 삼킴, 되돌리기, 움직임 줄이기.
const KEY = 'best:solitaire'
const up = (suit: Suit, rank: number): Card => ({ suit, rank, faceUp: true })
const down = (suit: Suit, rank: number): Card => ({ suit, rank, faceUp: false })

/** 줄 0: 엎은 2♠ + 8♥ 7♠ / 줄 1: 9♣ / 줄 2: 비었음 / 버림: 5♦ 8♦ / 스톡: 4♣ */
function deal(): State {
  return {
    foundations: [[], [], [], []],
    tableau: [[down('S', 2), up('H', 8), up('S', 7)], [up('C', 9)], [], [], [], [], []],
    stock: [down('C', 4)],
    waste: [up('D', 5), up('D', 8)],
    status: 'playing',
    moves: 4,
  }
}

// jsdom엔 레이아웃이 없다: 줄 c는 x = 60c, 카드는 y = 100 + 20i(50×70), 기초는 x = 180 + 60(무늬), 버림 x = 60, y = 0
function fakeRect(this: HTMLElement): DOMRect {
  let x = 0
  let y = 0
  const col = this.closest('[data-col]')
  const pile = this.closest('[data-testid="foundation"]')
  if (col) {
    x = 60 * Number(col.getAttribute('data-col'))
    const cards = [...col.querySelectorAll('[data-testid="tableau-card"]')]
    y = 100 + 20 * Math.max(0, cards.indexOf(this.closest('[data-testid="tableau-card"]') as Element))
  } else if (pile) x = 180 + 60 * 'SHDC'.indexOf(pile.getAttribute('data-suit') ?? 'S')
  else if (this.closest('[data-testid="waste"]')) x = 60
  return { left: x, top: y, x, y, width: 50, height: 70, right: x + 50, bottom: y + 70, toJSON: () => ({}) } as DOMRect
}

beforeAll(() => {
  // jsdom에 PointerEvent가 없으면 MouseEvent + pointerId·isPrimary로
  if (typeof window.PointerEvent === 'undefined') {
    class PE extends MouseEvent {
      pointerId: number
      isPrimary: boolean
      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init)
        this.pointerId = init.pointerId ?? 1
        this.isPrimary = init.isPrimary ?? true
      }
    }
    ;(window as unknown as { PointerEvent: unknown }).PointerEvent = PE
  }
})

const mm = window.matchMedia
function setReduced(on: boolean) {
  window.matchMedia = ((q: string) => ({ ...mm(q), matches: on && q.includes('reduce') })) as typeof window.matchMedia
}
beforeEach(() => {
  localStorage.clear()
  play.mockClear()
  deals.length = 0
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(fakeRect)
  setReduced(false)
})
afterEach(() => {
  vi.restoreAllMocks()
  window.matchMedia = mm
})

const cardBtn = (label: string) => screen.getByRole('button', { name: label })
const colLabels = (col: number) =>
  [...document.querySelectorAll(`[data-testid="tableau-col"][data-col="${col}"] [data-testid="tableau-card"]`)].map((b) => b.getAttribute('aria-label'))
const moves = () => Number(screen.getByTestId('moves').textContent)

/** 누른 자리(x, y)에서 (dx, dy)만큼 끌어 놓는다 — 누르기는 카드에, 움직임·떼기는 창에(진짜 브라우저와 같은 흐름) */
function drag(el: Element, x: number, y: number, dx: number, dy: number, release: 'pointerup' | 'pointercancel' = 'pointerup') {
  fireEvent.pointerDown(el, { pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y })
  act(() => {
    for (const k of [0.5, 1]) window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: x + dx * k, clientY: y + dy * k, bubbles: true }))
  })
  act(() => {
    window.dispatchEvent(new PointerEvent(release, { pointerId: 1, clientX: x + dx, clientY: y + dy, bubbles: true }))
  })
}

describe('끌어 놓기 — 엔진 이동 함수 그대로', () => {
  it('줄 → 줄: 8♥7♠(줄 0, y 120)을 줄 1 위(x +60, y −20)로 끌어 놓으면 tableauToTableau와 같은 판 · 드러난 2♠ 뒤집힘 · 수 +1', () => {
    deals.push(deal())
    render(<GameSolitaire storageKey={KEY} />)
    const expected = tableauToTableau(deal(), 0, 1, 1)
    drag(cardBtn('8 of H'), 25, 125, 60, -20)
    expect(colLabels(1)).toEqual(expected.tableau[1].map((c) => `${c.rank} of ${c.suit}`))
    expect(colLabels(0)).toEqual(['2 of S'])
    expect(moves()).toBe(5)
    expect(document.querySelectorAll('[data-drag-ghost]')).toHaveLength(0)
    // 되돌리기도 탭 이동과 같다(기록에 한 수)
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(colLabels(0)).toEqual(['Face-down card', '8 of H', '7 of S'])
    expect(moves()).toBe(4)
  })

  it('버림 → 줄: 버림 맨 위 8♦(x 60)를 줄 1의 9♣ 아래(x 0, y +100)로 → wasteToTableau와 같은 판, 버림 맨 위는 5♦', () => {
    deals.push(deal())
    render(<GameSolitaire storageKey={KEY} />)
    const expected = wasteToTableau(deal(), 1)
    drag(screen.getByTestId('waste'), 85, 30, 0, 100)
    expect(colLabels(1)).toEqual(expected.tableau[1].map((c) => `${c.rank} of ${c.suit}`))
    expect(screen.getByTestId('waste').getAttribute('aria-label')).toBe('Waste top 5D')
  })

  it('줄 → 기초 · 버림 → 기초: A♠(줄 2)과 A♦(버림)을 기초로 끌어 놓으면 엔진 이동 함수와 같은 판 · 점수 +200', () => {
    const d: State = {
      ...deal(),
      tableau: [[down('S', 2), up('H', 8), up('S', 7)], [up('C', 9)], [up('S', 1)], [], [], [], []],
      waste: [up('D', 5), up('D', 1)],
    }
    deals.push(d)
    render(<GameSolitaire storageKey={KEY} />)
    const afterTab = tableauToFoundation(d, 2)
    // 줄 2(x 120, y 100) → 기초(x 180, y 0): dx +60, dy -100
    drag(cardBtn('A of S'), 145, 110, 60, -100)
    expect(colLabels(2)).toEqual([])
    expect(screen.getByRole('button', { name: '♠ foundation, top A' })).toBeTruthy()
    expect(Number(screen.getByTestId('score').textContent)).toBe(100)
    expect(moves()).toBe(afterTab.moves)

    const afterWaste = wasteToFoundation(afterTab)
    // 버림(x 60, y 0) → 기초(x 300, y 0): dx +240, dy 0
    drag(screen.getByTestId('waste'), 85, 30, 240, 0)
    expect(screen.getByRole('button', { name: '♦ foundation, top A' })).toBeTruthy()
    expect(screen.getByTestId('waste').getAttribute('aria-label')).toBe('Waste top 5D')
    expect(Number(screen.getByTestId('score').textContent)).toBe(200)
    expect(moves()).toBe(afterWaste.moves)
  })

  it('못 놓는 곳에 끌어 놓으면 복제본이 D1 흔들림 키프레임 뒤 제자리로 돌아간다(움직임 줄이기에서는 즉시)', () => {
    const calls: { frames: Keyframe[]; opts: KeyframeAnimationOptions }[] = []
    ;(HTMLElement.prototype as unknown as { animate: unknown }).animate = function (frames: Keyframe[], opts: KeyframeAnimationOptions) {
      calls.push({ frames, opts })
      const a = { cancel: vi.fn(), onfinish: null as null | (() => void), oncancel: null as null | (() => void) }
      queueMicrotask(() => a.onfinish?.())
      return a
    }
    try {
      deals.push(deal())
      render(<GameSolitaire storageKey={KEY} />)
      drag(cardBtn('8 of H'), 25, 125, 120, -20)
      const ret = calls.find((c) => c.opts.duration === SLIDE_MS + SHAKE_MS)
      expect(ret).toBeDefined()
      expect(ret!.frames.length).toBe(6)
      expect(ret!.frames[1]).toEqual({ transform: 'translate(115px, -20px)', offset: 0.12 })
      expect(ret!.frames[2]).toEqual({ transform: 'translate(125px, -20px)', offset: 0.25 })
      expect(ret!.frames[5]).toEqual({ transform: 'translate(0px, 0px)' })
    } finally {
      delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate
    }
  })

  it('끌기 창 리스너(pointermove 등)는 끌 때만 붙이고 떼면 곧바로 떼어 평상시·자동 마무리에 남지 않는다', () => {
    const addSpy = vi.spyOn(window, 'addEventListener')
    const remSpy = vi.spyOn(window, 'removeEventListener')
    deals.push(deal())
    render(<GameSolitaire storageKey={KEY} />)
    const dragEvents = (spy: typeof addSpy) =>
      spy.mock.calls.filter(([t]) => t === 'pointermove' || t === 'pointerup' || t === 'pointercancel' || t === 'blur').length
    // 마운트 직후에는 자동 일시정지용 blur 1개만 존재(포인터 끌기 리스너 0개)
    const baseCount = dragEvents(addSpy)
    expect(addSpy.mock.calls.filter(([t]) => t === 'pointermove' || t === 'pointerup' || t === 'pointercancel')).toHaveLength(0)
    // 끌고 놓으면 끌기용 4개 붙였다가 4개 모두 해제
    drag(cardBtn('8 of H'), 25, 125, 60, -20)
    expect(dragEvents(addSpy) - baseCount).toBe(4)
    expect(dragEvents(remSpy)).toBe(4)
  })

  it('드래그 드롭 힌트는 열 전체 컨테이너가 아니라 착지 가능한 단일 카드/빈 슬롯에만 표시된다', () => {
    deals.push(deal())
    render(<GameSolitaire storageKey={KEY} />)
    const el = cardBtn('8 of H')
    fireEvent.pointerDown(el, { pointerId: 1, isPrimary: true, button: 0, clientX: 25, clientY: 125 })
    act(() => {
      window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 85, clientY: 105, bubbles: true }))
    })
    const col1 = document.querySelector('[data-testid="tableau-col"][data-col="1"]')!
    expect(col1.hasAttribute('data-drop-hint')).toBe(false)
    expect(cardBtn('9 of C').hasAttribute('data-drop-hint')).toBe(true)
    act(() => {
      window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, clientX: 85, clientY: 105, bubbles: true }))
    })
    expect(cardBtn('9 of C').hasAttribute('data-drop-hint')).toBe(false)
  })

  it('못 놓는 곳(8♥7♠ → 빈 줄 2 — 킹이 아님): 판 그대로 · 수 그대로 · 못 놓음 소리 · 복제본 지워지고 진짜 카드 다시 보임', () => {
    deals.push(deal())
    render(<GameSolitaire storageKey={KEY} />)
    drag(cardBtn('8 of H'), 25, 125, 120, -20)
    expect(colLabels(0)).toEqual(['Face-down card', '8 of H', '7 of S'])
    expect(colLabels(2)).toEqual([])
    expect(moves()).toBe(4)
    expect(play).toHaveBeenCalledWith('error')
    // jsdom엔 Web Animations가 없어 바로 제자리(브라우저에선 SLIDE_MS 동안 미끄러져 돌아간다 — e2e)
    expect(document.querySelectorAll('[data-drag-ghost]')).toHaveLength(0)
    expect(cardBtn('8 of H').style.visibility).toBe('')
    expect(cardBtn('7 of S').style.visibility).toBe('')
  })

  it('아무 자리도 아닌 곳(판 밖)·끌기 취소(pointercancel): 판 그대로, 소리 없음', () => {
    deals.push(deal())
    render(<GameSolitaire storageKey={KEY} />)
    drag(cardBtn('8 of H'), 25, 125, 0, 400)
    drag(cardBtn('8 of H'), 25, 125, 60, -20, 'pointercancel')
    expect(colLabels(0)).toEqual(['Face-down card', '8 of H', '7 of S'])
    expect(moves()).toBe(4)
    expect(play).not.toHaveBeenCalledWith('error')
  })

  it('끌다 돌아오는 중에는 들린 카드가 숨겨지고(복제본만 보임), 놓으면 다시 보인다', () => {
    deals.push(deal())
    render(<GameSolitaire storageKey={KEY} />)
    const el = cardBtn('7 of S')
    fireEvent.pointerDown(el, { pointerId: 1, isPrimary: true, button: 0, clientX: 25, clientY: 145 })
    act(() => {
      window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 45, clientY: 145, bubbles: true }))
    })
    expect(el.style.visibility).toBe('hidden')
    expect(document.querySelectorAll('[data-drag-ghost]')).toHaveLength(1)
    expect((document.querySelector('[data-drag-ghost]') as HTMLElement).style.transform).toBe('translate(20px, 0px)')
    act(() => {
      window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientX: 45, clientY: 145, bubbles: true }))
    })
    expect(el.style.visibility).toBe('')
  })
})

describe('끄는 동안 판이 바뀌지 않는다(리뷰 반영)', () => {
  it('버림 8♦를 끄는 중 스톡을 눌러도(두 번째 손가락·Space) 넘기지 않고, 놓으면 든 카드(8♦)가 간다', () => {
    deals.push(deal())
    render(<GameSolitaire storageKey={KEY} />)
    const w = screen.getByTestId('waste')
    fireEvent.pointerDown(w, { pointerId: 1, isPrimary: true, button: 0, clientX: 85, clientY: 30 })
    act(() => {
      window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 85, clientY: 80, bubbles: true }))
    })
    fireEvent.click(screen.getByTestId('stock'))
    fireEvent.keyDown(screen.getByTestId('solitaire-board'), { key: ' ' })
    expect(moves()).toBe(4)
    act(() => {
      window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientX: 85, clientY: 130, bubbles: true }))
    })
    expect(colLabels(1)).toEqual(['9 of C', '8 of D'])
    expect(moves()).toBe(5)
  })
})

describe('날던 카드를 바로 끌기(리뷰 반영)', () => {
  it('넘긴 4♣가 아직 날아오는 중(180ms 안)에 끌면 날던 복제본은 지우고 든 복제본 하나만 보인다', () => {
    // Web Animations 흉내: 끝나지 않는 애니메이션(날던 복제본이 그대로 남는다)
    ;(HTMLElement.prototype as unknown as { animate: unknown }).animate = function () {
      return { cancel: vi.fn(), onfinish: null, oncancel: null }
    }
    try {
      deals.push({ ...deal(), waste: [up('D', 5)], stock: [down('C', 4), down('H', 2), down('D', 8)] })
      render(<GameSolitaire storageKey={KEY} />)
      fireEvent.click(screen.getByTestId('stock')) // 8♦ 2♥ 4♣ 넘김 — 맨 위 4♣
      expect(document.querySelectorAll('[data-fly="C4"]')).toHaveLength(1)
      const w = screen.getByTestId('waste')
      fireEvent.pointerDown(w, { pointerId: 1, isPrimary: true, button: 0, clientX: 85, clientY: 30 })
      act(() => {
        window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 1, clientX: 85, clientY: 60, bubbles: true }))
      })
      expect(document.querySelectorAll('[data-fly="C4"]')).toHaveLength(1)
      expect(document.querySelector('[data-fly="C4"]')!.hasAttribute('data-drag-ghost')).toBe(true)
      act(() => {
        window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1, clientX: 85, clientY: 30, bubbles: true }))
      })
    } finally {
      delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate
    }
  })
})

describe('탭 이동은 그대로', () => {
  it('8px 전(7px)에 떼면 끌기가 아니다 — 이어지는 클릭이 예전처럼 고른다', () => {
    deals.push(deal())
    render(<GameSolitaire storageKey={KEY} />)
    const el = cardBtn('7 of S')
    drag(el, 25, 145, 7, 0)
    expect(document.querySelectorAll('[data-drag-ghost]')).toHaveLength(0)
    fireEvent.click(el)
    expect(el.getAttribute('data-selected')).toBe('true')
  })

  it('끌었다 제자리에 놓은 뒤 브라우저가 보내는 클릭은 삼킨다(고르기가 켜지지 않음)', () => {
    deals.push(deal())
    render(<GameSolitaire storageKey={KEY} />)
    const el = cardBtn('7 of S')
    drag(el, 25, 145, 20, 0)
    fireEvent.click(el)
    expect(el.getAttribute('data-selected')).toBe('false')
  })

  it('엎은 카드는 끌리지 않고(복제본 0) 페이지 스크롤을 막지 않는다(touch-action: manipulation), 앞면 카드는 touch-action: none', () => {
    deals.push(deal())
    render(<GameSolitaire storageKey={KEY} />)
    const back = screen.getByLabelText('Face-down card')
    expect(back.tagName).toBe('DIV')
    drag(back, 25, 105, 0, 60)
    expect(document.querySelectorAll('[data-drag-ghost]')).toHaveLength(0)
    expect(back.className).toContain('touch-manipulation')
    expect(cardBtn('7 of S').className).toContain('touch-none')
  })
})

describe('움직임 줄이기', () => {
  it('놓으면 바로 도착 자리(복제본·날아가는 카드 0), 판은 끌어 놓기와 같은 결과', () => {
    setReduced(true)
    deals.push(deal())
    render(<GameSolitaire storageKey={KEY} />)
    drag(cardBtn('8 of H'), 25, 125, 60, -20)
    expect(colLabels(1)).toEqual(['9 of C', '8 of H', '7 of S'])
    expect(document.querySelectorAll('[data-drag-ghost], [data-fly]')).toHaveLength(0)
  })
})
