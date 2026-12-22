import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
// 소리는 이름·음높이만 본다(실제 Web Audio 없음). 음소거 키·컨텍스트 정리는 공용 훅 몫(useGameSound 테스트).
const play = vi.fn()
const warm = vi.fn()
vi.mock('@/lib/sound/useGameSound', () => ({ useGameSound: () => ({ play, warm, muted: false, toggleMuted: vi.fn() }) }))
const recordResult = vi.fn()
vi.mock('@/lib/gameStats', async (orig) => ({ ...(await orig<typeof import('@/lib/gameStats')>()), recordResult: (...a: unknown[]) => recordResult(...a) }))
// 딜만 바꿔 끼운다(정해 둔 판 → 그다음은 진짜 무작위 딜). 엔진의 수·판정·점수는 진짜 그대로.
const deals: State[] = []
vi.mock('@/lib/games/solitaire/engine', async (orig) => {
  const real = await orig<typeof import('@/lib/games/solitaire/engine')>()
  return { ...real, createGame: (seed: number) => deals.shift() ?? real.createGame(seed) }
})

import { GameSolitaire } from './GameSolitaire'
import { OVERLAY_SHIELD_MS } from './solitaireArt'
import {
  FLIP_FACE_FRAMES,
  FLIP_SOUND_MS,
  HIDE_FRAMES,
  SHAKE_FRAMES,
  SLIDE_MS,
  WIN_HOLD_MS,
  cascadeTimeline,
} from './solitaireFeel'
import type { Card, State, Suit } from '@/lib/games/solitaire/engine'

// 카드 776 Solitaire 1차 — 실제 컴포넌트로: 카드가 출발 자리에서 움직임, 자동 마무리 한 장씩·결과 창 지연·취소,
// 연출과 엔진의 분리(기록·최고점은 누른 순간·같은 값), 움직임 줄이기, 시간 표시가 수마다 다시 시작하지 않음.
const KEY = 'best:solitaire'
const up = (suit: Suit, rank: number): Card => ({ suit, rank, faceUp: true })
const down = (suit: Suit, rank: number): Card => ({ suit, rank, faceUp: false })
const run = (suit: Suit, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => up(suit, from + i))

/** 17장 남은 판(진단과 같은 장수): 기초 ♠♥♦ A–9, ♣ A–8. 남은 17장 모두 앞면 → Auto-finish. */
function nearWon(): State {
  return {
    foundations: [run('S', 1, 9), run('H', 1, 9), run('D', 1, 9), run('C', 1, 8)],
    tableau: [
      [up('S', 13), up('H', 12), up('C', 11), up('D', 10), up('C', 9)],
      [up('H', 13), up('C', 12), up('D', 11), up('S', 10)],
      [up('D', 13), up('S', 12), up('H', 11), up('C', 10)],
      [up('C', 13), up('D', 12), up('S', 11), up('H', 10)],
      [],
      [],
      [],
    ],
    stock: [],
    waste: [],
    status: 'playing',
    moves: 83,
  }
}
/** 줄 옮기기로 엎은 카드가 드러나는 판 */
function revealDeal(): State {
  return {
    foundations: [[], [], [], []],
    tableau: [[down('S', 2), up('H', 8), up('S', 7)], [up('C', 9)], [], [], [], [], []],
    stock: [down('D', 5)],
    waste: [],
    status: 'playing',
    moves: 0,
  }
}

const tick = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })
const sounds = () => play.mock.calls.map(([n, o]) => (o?.pitch ? `${n}@${o.pitch}` : n))
const card = (label: string) => screen.getByRole('button', { name: label })
const num = (id: string) => Number(screen.getByTestId(id).textContent?.replace(/\D/g, ''))
const flyers = () => document.querySelectorAll('[data-fly]')

// jsdom엔 레이아웃·Web Animations가 없다: 자리는 더미별 가짜 좌표, animate는 부른 키프레임·대상만 기록
type Call = { el: HTMLElement; frames: Keyframe[]; opts: KeyframeAnimationOptions }
let calls: Call[]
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
const mm = window.matchMedia
function setReduced(on: boolean) {
  window.matchMedia = ((q: string) => ({ ...mm(q), matches: on && q.includes('reduce') })) as typeof window.matchMedia
}

beforeEach(() => {
  localStorage.clear()
  play.mockClear()
  warm.mockClear()
  recordResult.mockClear()
  deals.length = 0
  vi.useFakeTimers()
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(fakeRect)
  calls = []
  ;(HTMLElement.prototype as unknown as { animate: unknown }).animate = function (this: HTMLElement, frames: Keyframe[], opts: KeyframeAnimationOptions) {
    calls.push({ el: this, frames, opts })
    return { cancel: vi.fn(), onfinish: null, oncancel: null }
  }
  setReduced(false)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate
  window.matchMedia = mm
})

describe('카드 이동 (D1) — 순간이동 대신 출발 자리에서', () => {
  it('기초로 올리기: 누른 그 렌더에 복제본이 출발 자리(9♣ 줄)에서 기초로 미끄러지고 닿으며 커졌다 내려앉는다 · 진짜 카드는 그동안 숨김', () => {
    deals.push(nearWon())
    render(<GameSolitaire storageKey={KEY} />)
    fireEvent.click(card('9 of C'))
    fireEvent.click(screen.getByRole('button', { name: /♣ foundation/ }))
    expect(flyers()).toHaveLength(1)
    const fly = calls.find((c) => c.el.getAttribute('data-fly') === 'C9')!
    // 출발(0번 줄 5번째, x0 y180) − 도착(♣ 기초 x360 y0)
    expect(fly.frames[0]).toMatchObject({ transform: 'translate(-360px, 180px)' })
    expect(String(fly.frames[1].transform)).toContain('scale(1.08)')
    expect(fly.opts.duration).toBe(SLIDE_MS)
    const real = calls.find((c) => c.el.getAttribute('data-card') === 'C9' && !c.el.hasAttribute('data-fly'))!
    expect(real.frames).toEqual(HIDE_FRAMES)
    expect(sounds()).toEqual(['match'])
    // 카드 776 D3: 점수 +100 떠오름이 Score 칸 위(bottom-full)에 떠 글자와 겹치지 않는다
    const delta = document.querySelector('.anim-float')!
    expect(delta.textContent).toBe('+100')
    expect(delta).toHaveClass('bottom-full')
  })

  it('줄 옮기기: 줄 두 장이 함께 출발하고, 드러난 엎은 카드는 제자리에서 뒤집힌다 · 놓기 소리 뒤 뒤집기 소리', () => {
    deals.push(revealDeal())
    render(<GameSolitaire storageKey={KEY} />)
    fireEvent.click(card('8 of H'))
    fireEvent.click(card('9 of C'))
    expect([...flyers()].map((f) => f.getAttribute('data-fly'))).toEqual(['H8', 'S7'])
    expect(document.querySelectorAll('[data-fly-back]')).toHaveLength(1)
    expect(calls.find((c) => c.el.getAttribute('data-card') === 'S2')?.frames).toEqual(FLIP_FACE_FRAMES)
    expect(sounds()).toEqual(['move'])
    tick(FLIP_SOUND_MS)
    expect(sounds()).toEqual(['move', 'flip'])
  })

  it('스톡 넘기기: 넘긴 카드가 스톡 자리에서 뒷면으로 출발해 가운데서 뒤집혀 버림 더미에 닿는다', () => {
    deals.push(revealDeal())
    render(<GameSolitaire storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('stock'))
    expect(document.querySelectorAll('[data-fly-back]')).toHaveLength(1)
    const face = calls.find((c) => c.el.getAttribute('data-fly') === 'D5')!
    // 스톡(x0) − 버림(x60) = −60, 가운데 −30에서 펴진다
    expect(face.frames[0]).toEqual({ transform: 'translate(-30px, 0px) scaleX(0)' })
    expect(sounds()).toEqual(['move'])
  })

  it('못 놓는 곳: 고른 카드가 흔들리고 error, 판은 그대로(합법 수 판정 불변)', () => {
    deals.push(nearWon())
    render(<GameSolitaire storageKey={KEY} />)
    fireEvent.click(card('9 of C'))
    fireEvent.click(card('10 of S')) // 검정 위 검정
    const shake = calls.filter((c) => c.frames === SHAKE_FRAMES)
    expect(shake.map((c) => c.el.getAttribute('data-card'))).toEqual(['C9'])
    expect(sounds()).toEqual(['error'])
    expect(num('moves')).toBe(83)
    expect(flyers()).toHaveLength(0)
  })
})

describe('자동 마무리·승리 (D2) — 엔진은 누른 순간, 화면은 한 장씩, 결과 창은 그 뒤', () => {
  const tl = cascadeTimeline(17)

  it(`누른 순간 기록·최고점(엔진 판), 화면은 ${tl.step}ms마다 한 장·음이 오르고, 마지막 장 착지에 win, 결과 창은 ${tl.resultAt}ms`, () => {
    deals.push(nearWon())
    render(<GameSolitaire storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Auto-finish' }))
    // 엔진 판: 기록·최고점은 예전과 같은 순간·같은 값
    expect(localStorage.getItem(KEY)).toBe('7200')
    expect(recordResult).toHaveBeenCalledTimes(1)
    expect(recordResult).toHaveBeenCalledWith('solitaire', { won: true })
    // 화면 판: 첫 장만 출발
    expect(num('score')).toBe(3600)
    expect(flyers()).toHaveLength(1)
    expect(sounds()).toEqual(['match@1'])
    expect(screen.queryByTestId('game-over')).toBeNull()
    // 장면 동안 줄 칸 높이를 누른 때 높이로 붙잡는다(장마다 판이 줄어 아래가 뛰지 않게)
    const row = document.querySelector<HTMLElement>('[data-tableau-row]')!
    expect(row.style.minHeight).toBe('70px')
    tick(tl.step)
    expect(num('score')).toBe(3700)
    tick(tl.departAt[16] - tl.step)
    expect(sounds().filter((s) => s.startsWith('match'))).toHaveLength(17)
    expect(sounds()[16]).toBe('match@1.5')
    expect(sounds()).not.toContain('win')
    tick(tl.landAt - tl.departAt[16] - 1)
    expect(sounds()).not.toContain('win')
    tick(1)
    expect(sounds().at(-1)).toBe('win')
    // 킹 네 장이 차례로 뛴다
    const hops = calls.filter((c) => c.opts.delay !== undefined && String(c.frames[1]?.transform).includes('translateY(-12px)'))
    expect(hops.map((c) => c.el.getAttribute('data-card'))).toEqual(['S13', 'H13', 'D13', 'C13'])
    tick(WIN_HOLD_MS - 1)
    expect(screen.queryByTestId('game-over')).toBeNull()
    tick(1)
    const over = screen.getByTestId('game-over')
    expect(over.textContent).toContain('Score 7200')
    expect(over.textContent).toContain('Moves 100')
    expect(num('score')).toBe(7200)
    // 끝 이벤트를 못 받은 복제본도 지운다(결과 창 위에 카드가 남지 않게).
    // 카드 776 2차: 붙잡은 높이는 결과 창이 떠도 그대로(판 크기 결과 전후 같음) — New deal에서 놓는다
    expect(row.style.minHeight).toBe('70px')
    expect(flyers()).toHaveLength(0)
    expect(recordResult).toHaveBeenCalledTimes(1)
    tick(OVERLAY_SHIELD_MS)
    fireEvent.click(screen.getAllByRole('button', { name: 'New deal' })[0])
    expect(document.querySelector<HTMLElement>('[data-tableau-row]')!.style.minHeight).toBe('')
  })

  it('같은 무늬가 연달아 같은 기초로 날아와도(셋 다 숨김) 그 아래 카드가 보여 더미가 비지 않는다', () => {
    // ♥만 6·7·8이 서로 다른 줄 맨 위에 남은 판 — 3장이 90ms 간격으로 같은 ♥ 기초에 240ms씩 날아온다
    const s = nearWon()
    deals.push({
      ...s,
      foundations: [run('S', 1, 13), run('H', 1, 5), run('D', 1, 13), run('C', 1, 13)],
      tableau: [[up('H', 8)], [up('H', 7)], [up('H', 6)], [], [], [], []],
    })
    render(<GameSolitaire storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Auto-finish' }))
    const hearts = () => [...document.querySelectorAll('[data-testid="foundation"][data-suit="H"] [data-card]')].map((e) => e.getAttribute('data-card'))
    tick(2 * cascadeTimeline(3).step) // H8 출발 — H6·H7·H8 셋 다 날고 있다
    expect(hearts().slice(-4)).toEqual(['H5', 'H6', 'H7', 'H8'])
  })

  it('지연 중 New deal: 늦은 결과 창·승리 소리가 새 판을 덮지 않는다 · 이긴 기록은 한 번 그대로', () => {
    deals.push(nearWon())
    render(<GameSolitaire storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Auto-finish' }))
    tick(500)
    fireEvent.click(screen.getAllByRole('button', { name: 'New deal' })[0])
    expect(flyers()).toHaveLength(0)
    tick(5000)
    expect(screen.queryByTestId('game-over')).toBeNull()
    expect(sounds()).not.toContain('win')
    expect(num('moves')).toBe(0)
    expect(document.querySelectorAll('[data-testid="tableau-card"]')).toHaveLength(28)
    expect(recordResult).toHaveBeenCalledTimes(1)
    expect(localStorage.getItem(KEY)).toBe('7200')
  })

  it('지연 중 언마운트: 예약된 자동 마무리·승리 소리 타이머가 모두 정리돼 언마운트 뒤 실행되지 않는다', () => {
    deals.push(nearWon())
    const { unmount } = render(<GameSolitaire storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Auto-finish' }))
    tick(tl.step * 2)
    const countBeforeUnmount = play.mock.calls.length
    unmount()
    tick(5000)
    expect(play).toHaveBeenCalledTimes(countBeforeUnmount)
    expect(sounds()).not.toContain('win')
  })

  it(`장면 중엔 판 안 입력을 받지 않고(Undo 포함), 결과 창이 뜬 뒤 ${OVERLAY_SHIELD_MS}ms까지 결과 창 버튼도 삼킨다`, () => {
    deals.push(nearWon())
    render(<GameSolitaire storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Auto-finish' }))
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }))
    fireEvent.keyDown(screen.getByTestId('solitaire-board'), { key: 'u' })
    tick(tl.resultAt)
    const again = () => screen.getByTestId('game-over').querySelector('button') as HTMLButtonElement
    expect(again().textContent).toBe('New deal')
    fireEvent.click(again())
    expect(screen.getByTestId('game-over')).toBeTruthy()
    tick(OVERLAY_SHIELD_MS)
    fireEvent.click(again())
    expect(screen.queryByTestId('game-over')).toBeNull()
    expect(num('moves')).toBe(0)
  })
})

describe('움직임 줄이기 — 예전처럼 바로', () => {
  it('Auto-finish는 한 번에·결과 창 바로·win 한 번, 놓기·넘기기·못 놓음에 움직임 0(소리는 그대로)', () => {
    setReduced(true)
    deals.push(nearWon(), revealDeal())
    render(<GameSolitaire storageKey={KEY} />)
    fireEvent.click(card('9 of C'))
    fireEvent.click(card('10 of S'))
    fireEvent.click(screen.getByRole('button', { name: 'Auto-finish' }))
    expect(screen.getByTestId('game-over').textContent).toContain('Score 7200')
    expect(sounds()).toEqual(['error', 'win'])
    expect(recordResult).toHaveBeenCalledTimes(1)
    // 400ms 오버레이 쉴드는 움직임 줄이기에서도 작동해 오클릭을 막는다
    fireEvent.click(screen.getAllByRole('button', { name: 'New deal' })[0])
    expect(screen.getByTestId('game-over')).toBeTruthy()
    tick(OVERLAY_SHIELD_MS)
    fireEvent.click(screen.getAllByRole('button', { name: 'New deal' })[0])
    fireEvent.click(screen.getByTestId('stock'))
    fireEvent.click(card('8 of H'))
    fireEvent.click(card('9 of C'))
    expect(calls).toHaveLength(0)
    expect(flyers()).toHaveLength(0)
  })
})

describe('시간 표시 (D5) — 표시 전용, 수마다 다시 시작하지 않음', () => {
  const secs = () => {
    const [m, s] = (screen.getByTestId('time').textContent ?? '0:00').split(':').map(Number)
    return m * 60 + s
  }

  it('0.5초 간격으로 10수(스톡 넘기기)를 두면 Time ≥ 0:05', () => {
    render(<GameSolitaire storageKey={KEY} />)
    for (let i = 0; i < 10; i++) {
      fireEvent.click(screen.getByTestId('stock'))
      tick(500)
    }
    expect(num('moves')).toBe(10)
    expect(secs()).toBeGreaterThanOrEqual(5)
  })

  it('이긴 순간의 시간으로 멈추고 결과 창에도 그 시간', () => {
    deals.push(nearWon())
    render(<GameSolitaire storageKey={KEY} />)
    for (let i = 0; i < 8; i++) {
      fireEvent.click(card('9 of C')) // 고르고 풀기 — 판은 그대로
      tick(400)
    }
    fireEvent.click(screen.getByRole('button', { name: 'Auto-finish' }))
    tick(cascadeTimeline(17).resultAt + 5000)
    expect(secs()).toBe(3)
    expect(screen.getByTestId('game-over').textContent).toContain('Time 0:03')
  })
})

describe('첫 소리 멈춤 (D5) — 공용 warm()', () => {
  it('판이 뜬 뒤 한가할 때 한 번(만들어 멈춰 둠 — resume: false, 예전처럼 1.2초 뒤), 판을 누를 때 warm()이 깨운다(소리 없이 컨텍스트만)', () => {
    render(<GameSolitaire storageKey={KEY} />)
    expect(warm).not.toHaveBeenCalled()
    tick(1199)
    expect(warm).not.toHaveBeenCalled()
    tick(801)
    expect(warm).toHaveBeenCalledTimes(1)
    expect(warm).toHaveBeenLastCalledWith({ resume: false })
    fireEvent.pointerDown(screen.getByTestId('solitaire-board'))
    expect(warm).toHaveBeenCalledTimes(2)
    expect(warm).toHaveBeenLastCalledWith()
    expect(play).not.toHaveBeenCalled()
  })

  it('키보드 첫 입력(Space)에서도 warm()이 호출된다', () => {
    render(<GameSolitaire storageKey={KEY} />)
    expect(warm).not.toHaveBeenCalled()
    fireEvent.keyDown(screen.getByTestId('solitaire-board'), { key: ' ' })
    expect(warm).toHaveBeenCalledTimes(1)
    expect(warm).toHaveBeenLastCalledWith()
  })
})
