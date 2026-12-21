import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import type { Board, GameState } from '@/lib/games/g2048/engine'
import { themes2048 } from '@/lib/games/g2048/themes'

// 카드 778 2048 1차 — 실제 컴포넌트로: 막히는 순간(흔들림·흐려짐·가장 큰 타일·No moves left) 뒤 결과 창, 지연 중 New Game·
// Try again·언마운트 취소, 결과 전후 판 크기 불변, 2048 축하 뒤 You win, 큰 합치기 입자·새 단계, 음 높이, warm, 움직임 줄이기,
// 같은 시드·같은 입력이면 같은 타일 배치·점수(연출이 난수를 먹지 않음).
const opening = vi.hoisted(() => ({ board: null as Board | null }))
vi.mock('@/lib/games/g2048/engine', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/games/g2048/engine')>()
  return {
    ...real,
    newGame: (rng: () => number): GameState =>
      opening.board ? { board: opening.board.map((r) => [...r]), score: 0, over: false, won: false } : real.newGame(rng),
  }
})
vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
// 소리는 이름·음높이만 본다(실제 Web Audio 없음). warm은 부른 횟수만.
const sound = vi.hoisted(() => ({ play: vi.fn(), warm: vi.fn() }))
vi.mock('@/lib/sound/useGameSound', () => ({
  useGameSound: () => ({ play: sound.play, warm: sound.warm, muted: false, toggleMuted: () => {} }),
}))

import { Game2048 } from './Game2048'
import {
  REDUCED_DELAY_MS,
  RESULT_ARM_MS,
  RESULT_DELAY_MS,
  SPARK_MS,
  UNLOCK_CHIME_MS,
  UNLOCK_MS,
  UNLOCK_VIBRATE_MS,
  WIN_DELAY_MS,
  mergePitch,
  valuePitch,
} from './g2048Feel'

const SLIDE_MS = 130 // Game2048 미끄러짐(엔진은 이 뒤 확정)
const classic = themes2048.classic
const animals = themes2048.animals

class NoopResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
function mulberry32(a: number) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const mm = window.matchMedia
function setReduced(on: boolean) {
  window.matchMedia = ((q: string) => ({ ...mm(q), matches: on && q.includes('reduce') })) as typeof window.matchMedia
}
// act가 끝날 때 이펙트가 돈다 — 미끄러짐 확정(SLIDE_MS)과 그 뒤 시간은 따로 넘겨야 결과 예약이 브라우저처럼 확정 순간에 걸린다
const tick = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })
const key = (k: string) =>
  act(() => {
    fireEvent.keyDown(window, { key: k })
  })
const board = () => screen.getByTestId('board')
const tileLayer = () => board().querySelector('[data-testid="tile"]')!.parentElement as HTMLElement
const sounds = () => sound.play.mock.calls.map(([n, o]) => (o?.pitch !== undefined ? `${n}@${+o.pitch.toFixed(3)}` : n))

// 한 번의 ArrowLeft로 2+2가 합쳐지고 빈칸 하나에 스폰 → 더 둘 곳이 없다(게임오버). 가장 큰 타일 512(오른쪽 아래).
const LAST_MOVE_512: Board = [
  [2, 2, 8, 16],
  [32, 64, 128, 256],
  [4, 8, 16, 32],
  [64, 128, 256, 512],
]
const WIN_BOARD: Board = [
  [1024, 1024, 0, 0],
  [0, 0, 0, 0],
  [0, 0, 0, 0],
  [0, 0, 0, 0],
]
// ArrowLeft: 64+64 → 128(이번 판 첫 128, row 0). 그다음 ArrowUp: 아래 64+64 → 128(이미 있는 단계 — 큰 튐·입자만)
const BUD_BOARD: Board = [
  [64, 64, 0, 0],
  [0, 0, 0, 0],
  [64, 0, 0, 0],
  [64, 0, 0, 0],
]
// ArrowLeft: row 2에서 64+64 → 128(중간 줄 — 타일 위쪽으로 뜬다)
const BUD_MID_BOARD: Board = [
  [2, 4, 0, 0],
  [0, 0, 0, 0],
  [64, 64, 0, 0],
  [0, 0, 0, 0],
]
// ArrowLeft: 64+64 → 128이 이번 판 첫 128인 동시에 스폰 후 판이 막힘(stuck)
const UNLOCK_AND_STUCK: Board = [
  [64, 64, 8, 16],
  [32, 16, 4, 32],
  [4, 8, 16, 8],
  [16, 4, 8, 64],
]

let vibrate: ReturnType<typeof vi.fn>
beforeEach(() => {
  localStorage.clear()
  sound.play.mockClear()
  sound.warm.mockClear()
  vi.stubGlobal('ResizeObserver', NoopResizeObserver)
  vibrate = vi.fn(() => true)
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true })
  setReduced(false)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  window.matchMedia = mm
  opening.board = null
  delete (navigator as { vibrate?: unknown }).vibrate
})

describe('막히는 순간 → 결과 창 (D1)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0)
    opening.board = LAST_MOVE_512
  })

  it(`막히면 판이 흔들리고 흐려지며 가장 큰 타일만 위로·'No moves left' — 결과 창은 ${RESULT_DELAY_MS}ms에, 버튼은 +${RESULT_ARM_MS}ms`, () => {
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    expect(board().hasAttribute('data-stuck')).toBe(false)
    key('ArrowLeft')
    tick(SLIDE_MS)
    // 엔진은 이 순간 끝났다(기록·소리는 예전과 같은 순간) — 화면만 장면을 보여 준다
    expect(sounds()).toEqual(['move', 'merge@1', 'win'])
    expect(board().hasAttribute('data-stuck')).toBe(true)
    expect(tileLayer().className).toContain('g2048-shake')
    expect(screen.getByTestId('stuck-veil')).toBeInTheDocument()
    expect(screen.getByTestId('no-moves')).toHaveTextContent('No moves left')
    const tops = board().querySelectorAll('[data-testid="tile"][data-top]')
    expect([...tops].map((t) => t.textContent)).toEqual(['512'])
    expect((tops[0] as HTMLElement).style.zIndex).toBe('2')
    expect(within(tops[0] as HTMLElement).getByTestId('top-tile-ring').className).toContain('g2048-top-ring-pulse')
    expect(screen.queryByTestId('game-over')).toBeNull()
    tick(RESULT_DELAY_MS - 1)
    expect(screen.queryByTestId('game-over')).toBeNull()
    tick(1)
    const over = screen.getByTestId('game-over')
    expect(over).toHaveTextContent('Score: 4 · Best: 4')
    expect(screen.queryByTestId('no-moves')).toBeNull() // 결과 창이 뜨면 이름표는 접는다
    // 뜬 직후엔 상자 탭·클릭·키 입력을 삼킨다 — 연출 중 두드리던 손가락이 Try again에 꽂히지 않게
    const retryBtn = within(over).getByRole('button', { name: 'Try again' })
    const earlyKey = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    retryBtn.dispatchEvent(earlyKey)
    expect(earlyKey.defaultPrevented).toBe(true)
    fireEvent.click(retryBtn)
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    tick(RESULT_ARM_MS)
    const armedKey = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    within(screen.getByTestId('game-over')).getByRole('button', { name: 'Try again' }).dispatchEvent(armedKey)
    expect(armedKey.defaultPrevented).toBe(false)
    fireEvent.click(within(screen.getByTestId('game-over')).getByRole('button', { name: 'Try again' }))
    expect(screen.queryByTestId('game-over')).toBeNull()
    expect(board().hasAttribute('data-stuck')).toBe(false)
  })

  it('Try again 뒤 다음 판이 막혀도 결과 창은 다시 장면부터(앞 판 예약 키가 새 판에 새지 않는다)', () => {
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    key('ArrowLeft')
    tick(SLIDE_MS)
    tick(RESULT_DELAY_MS + RESULT_ARM_MS)
    fireEvent.click(within(screen.getByTestId('game-over')).getByRole('button', { name: 'Try again' }))
    key('ArrowLeft') // 같은 여는 판 → 다시 막힘
    tick(SLIDE_MS)
    expect(board().hasAttribute('data-stuck')).toBe(true)
    expect(screen.queryByTestId('game-over')).toBeNull()
    tick(RESULT_DELAY_MS)
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
  })

  it('지연 중 New Game이면 예약을 버린다 — 5초 지나도 결과 창 없음, 새 판 그대로', () => {
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    key('ArrowLeft')
    tick(SLIDE_MS)
    tick(500)
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    tick(5000)
    expect(screen.queryByTestId('game-over')).toBeNull()
    expect(screen.queryByTestId('no-moves')).toBeNull()
    expect(board().hasAttribute('data-stuck')).toBe(false)
    expect(screen.getAllByTestId('tile')).toHaveLength(16) // 새 판(같은 여는 판) — 늦은 예약이 덮지 않았다
    expect(screen.getByTestId('score')).toHaveTextContent('0')
  })

  it('지연 중 방향키는 판을 바꾸지 않고 예약도 그대로', () => {
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    key('ArrowLeft')
    tick(SLIDE_MS)
    tick(200)
    for (const k of ['ArrowUp', 'ArrowRight', 'ArrowDown']) key(k)
    tick(RESULT_DELAY_MS - 200)
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(sounds().filter((n) => n === 'move')).toHaveLength(1)
  })

  it('지연 중 언마운트면 남는 예약이 없다', () => {
    const { unmount } = render(<Game2048 theme={classic} storageKey="best:2048" />)
    tick(600) // 판이 뜬 뒤 warm 예약까지 지나간다 — 남는 것은 jsdom 쪽 타이머뿐
    const base = vi.getTimerCount()
    key('ArrowLeft')
    tick(SLIDE_MS)
    tick(300)
    expect(vi.getTimerCount()).toBeGreaterThan(base) // 결과 창·장전 예약
    unmount()
    expect(vi.getTimerCount()).toBe(base)
  })

  it('결과 전후 판 크기 불변: 상자(413px)가 판 안쪽(352px)보다 커도 판 최소 높이를 건드리지 않는다', () => {
    const offParent = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent')!
    Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
      configurable: true,
      get(this: HTMLElement) {
        return this.parentElement?.closest('[data-testid="board"]') ?? null
      },
    })
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.hasAttribute('data-overlay-panel') ? 413 : 0
    })
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) {
      return this.getAttribute('role') === 'alertdialog' ? 352 : 0
    })
    try {
      render(<Game2048 theme={classic} storageKey="best:2048" />)
      const before = board().getAttribute('style')
      key('ArrowLeft')
      tick(SLIDE_MS)
      tick(RESULT_DELAY_MS)
      expect(screen.getByTestId('game-over').parentElement!.hasAttribute('data-g2048-result')).toBe(true)
      expect(board().style.minHeight).toBe('')
      expect(board().getAttribute('style')).toBe(before)
    } finally {
      Object.defineProperty(HTMLElement.prototype, 'offsetParent', offParent)
    }
  })

  it('2048 Animals도 같은 장면 — 마지막 수의 이름표 대신 No moves left, 결과 창은 지연 뒤', () => {
    render(<Game2048 theme={animals} storageKey="best:2048-animals" />)
    key('ArrowLeft')
    tick(SLIDE_MS)
    expect(board().hasAttribute('data-stuck')).toBe(true)
    expect(screen.queryByTestId('friend-banner')).toBeNull()
    expect(screen.getByTestId('no-moves')).toBeInTheDocument()
    expect(board().querySelector('[data-top] [data-testid="tile-value"]')).toHaveTextContent('512')
    tick(RESULT_DELAY_MS)
    expect(within(screen.getByTestId('game-over')).getByTestId('result-animal')).toHaveTextContent('Tiger')
  })

  it('첫 128 해금과 막힘이 같은 수에 일어나면 No moves left만 보이고 stage-unlock·종소리는 겹치지 않는다', () => {
    opening.board = UNLOCK_AND_STUCK
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    key('ArrowLeft')
    tick(SLIDE_MS)
    expect(board().hasAttribute('data-stuck')).toBe(true)
    expect(screen.getByTestId('no-moves')).toHaveTextContent('No moves left')
    expect(screen.queryByTestId('stage-unlock')).toBeNull()
    tick(UNLOCK_CHIME_MS + 50)
    expect(sounds().filter((n) => n.startsWith('match'))).toHaveLength(0)
  })
})

describe('2048을 만든 순간 — 판 위 축하 뒤 You win', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    opening.board = WIN_BOARD
  })

  it(`큰 튐·입자·'Sunflower 2048!' → ${WIN_DELAY_MS}ms에 You win, 그 사이 입력은 판을 바꾸지 않는다`, () => {
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    key('ArrowLeft')
    tick(SLIDE_MS)
    expect(screen.getByTestId('stage-unlock')).toHaveTextContent('Sunflower 2048!')
    expect(board().querySelector('.g2048-pop-unlock')).toHaveTextContent('2048')
    expect(screen.getByTestId('merge-sparks').querySelectorAll('.g2048-spark')).toHaveLength(14)
    expect(screen.queryByTestId('you-win')).toBeNull()
    key('ArrowRight')
    expect(screen.getByTestId('score')).toHaveTextContent('2048')
    tick(WIN_DELAY_MS - 1)
    expect(screen.queryByTestId('you-win')).toBeNull()
    tick(1)
    const youWin = screen.getByTestId('you-win')
    expect(youWin).toBeInTheDocument()
    // classic 2048 You win 상자도 compact 적용(390에서 아래 Bloom chain 칩을 자르지 않게 — 카드 778 D2)
    expect(youWin.querySelector('[data-overlay-panel]')!.className).toContain('py-2.5')
    expect(sounds()).toEqual(['move', `merge@${+mergePitch(1, 2048, true).toFixed(3)}`, 'win']) // 2048 종소리는 win 팡파르가 맡는다
    // Keep going(장전 뒤)이면 덮개가 닫히고 다시 둘 수 있으며 warm도 호출
    tick(RESULT_ARM_MS)
    const warmBefore = sound.warm.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Keep going' }))
    expect(screen.queryByTestId('you-win')).toBeNull()
    expect(sound.warm).toHaveBeenCalledTimes(warmBefore + 1)
  })

  it('축하 중 New Game이면 You win 예약을 버린다', () => {
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    key('ArrowLeft')
    tick(SLIDE_MS)
    tick(300)
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    tick(5000)
    expect(screen.queryByTestId('you-win')).toBeNull()
    expect(screen.getByTestId('score')).toHaveTextContent('0')
  })
})

describe('손맛: 큰 합치기 입자·새 단계·음 높이·warm', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    opening.board = BUD_BOARD
  })

  it("이번 판 첫 128: 가장 큰 튐·입자 8·'Bud 128!'(row 0은 아래 반전)·한 박자 뒤 종소리·진동 / 두 번째 128: 큰 튐·입자만", () => {
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    key('ArrowLeft')
    tick(SLIDE_MS)
    const badge = screen.getByTestId('stage-unlock')
    expect(badge).toHaveTextContent('Bud 128!')
    expect(badge).toHaveAttribute('data-placement', 'below')
    expect(badge.firstElementChild!.className).toContain('g2048-unlock-fall')
    expect(board().querySelector('.g2048-pop-unlock')).toHaveTextContent('128')
    expect(screen.getByTestId('merge-sparks').querySelectorAll('.g2048-spark')).toHaveLength(8)
    expect(sounds()).toEqual(['move', `merge@${+valuePitch(128).toFixed(3)}`])
    tick(UNLOCK_CHIME_MS)
    expect(sounds().at(-1)).toBe('match@1')
    expect(vibrate).toHaveBeenLastCalledWith(UNLOCK_VIBRATE_MS)
    tick(SPARK_MS)
    expect(screen.queryByTestId('merge-sparks')).toBeNull()
    expect(screen.queryByTestId('stage-unlock')).toBeNull() // UNLOCK_MS(650ms) 지나 자동 걷힘

    key('ArrowUp') // 두 번째 128(이미 있던 단계) — 큰 튐·입자만
    tick(SLIDE_MS)
    expect(screen.queryByTestId('stage-unlock')).toBeNull()
    expect(board().querySelectorAll('.g2048-pop-big')).toHaveLength(1)
    expect(screen.getByTestId('merge-sparks').querySelectorAll('.g2048-spark')).toHaveLength(8)
    tick(UNLOCK_CHIME_MS)
    expect(sounds().filter((n) => n.startsWith('match'))).toHaveLength(1)
  })

  it('중간 줄(row > 0) 첫 128은 타일 위로 뜨고(above · g2048-unlock-rise) 다음 입력에서 바로 접힌다', () => {
    opening.board = BUD_MID_BOARD
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    key('ArrowLeft')
    tick(SLIDE_MS)
    const badge = screen.getByTestId('stage-unlock')
    expect(badge).toHaveAttribute('data-placement', 'above')
    expect(badge.firstElementChild!.className).toContain('g2048-unlock-rise')
    tick(UNLOCK_MS - 100)
    expect(screen.getByTestId('stage-unlock')).toBeInTheDocument()
    key('ArrowRight')
    expect(screen.queryByTestId('stage-unlock')).toBeNull()
  })

  it('2048 Animals: 새 단계 이름은 끄고(New friend! 이름표가 같은 몫), 튐·입자는 같이', () => {
    render(<Game2048 theme={animals} storageKey="best:2048-animals" />)
    key('ArrowLeft')
    tick(SLIDE_MS)
    expect(screen.queryByTestId('stage-unlock')).toBeNull()
    expect(screen.getByTestId('friend-banner')).toHaveTextContent('Wolf')
    expect(board().querySelector('.g2048-pop-unlock [data-testid="tile-value"]')).toHaveTextContent('128')
    expect(screen.getByTestId('merge-sparks')).toBeInTheDocument()
  })

  it('warm: 판이 뜬 뒤 한가할 때 한 번(resume: false), 방향키·터치 시작/끝·New Game 클릭에서 깨움(소리 없음)', () => {
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    expect(sound.warm).not.toHaveBeenCalled()
    tick(600)
    expect(sound.warm).toHaveBeenCalledTimes(1)
    expect(sound.warm).toHaveBeenLastCalledWith({ resume: false })
    key('ArrowLeft')
    expect(sound.warm).toHaveBeenCalledTimes(2)
    expect(sound.warm).toHaveBeenLastCalledWith()
    key('a') // 방향키가 아니면 부르지 않는다
    expect(sound.warm).toHaveBeenCalledTimes(2)
    // PlayZone 안 터치 시작·끝 모두 warm() 호출
    const zone = board().querySelector('[data-play-zone]')!
    fireEvent.touchStart(zone, { touches: [{ clientX: 100, clientY: 100 }] })
    expect(sound.warm).toHaveBeenCalledTimes(3)
    fireEvent.touchEnd(zone, { changedTouches: [{ clientX: 160, clientY: 100 }] })
    expect(sound.warm).toHaveBeenCalledTimes(4)
    // 사용자 클릭 New Game도 warm() 호출(마운트 초기화 restart는 호출하지 않음)
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    expect(sound.warm).toHaveBeenCalledTimes(5)
  })
})

describe('움직임 줄이기', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setReduced(true)
  })

  it(`흔들림·맥박·튐·입자 없음, 흐린 판·가장 큰 타일·No moves left는 그대로, 결과 창은 ${REDUCED_DELAY_MS}ms`, () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    opening.board = LAST_MOVE_512
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    key('ArrowLeft') // 미끄러짐 없이 바로 확정
    expect(board().hasAttribute('data-stuck')).toBe(true)
    expect(tileLayer().className).not.toContain('g2048-shake')
    expect(screen.getByTestId('stuck-veil')).toBeInTheDocument()
    expect(screen.getByTestId('no-moves').firstElementChild!.className).not.toContain('g2048-no-moves-in')
    const ring = screen.getByTestId('top-tile-ring')
    expect(ring.className).not.toContain('pulse')
    tick(REDUCED_DELAY_MS - 1)
    expect(screen.queryByTestId('game-over')).toBeNull()
    tick(1)
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
  })

  it('큰 합치기: 튐·입자 없음, 새 단계 이름은 그대로(떠오름·내려감 없음)', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    opening.board = BUD_BOARD
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    key('ArrowLeft')
    expect(screen.queryByTestId('merge-sparks')).toBeNull()
    expect(board().querySelector('.g2048-pop-unlock, .g2048-pop-big')).toBeNull()
    const label = screen.getByTestId('stage-unlock')
    expect(label).toHaveTextContent('Bud 128!')
    expect(label.firstElementChild!.className).not.toMatch(/rise|fall/)
  })
})

// ── 같은 시드·같은 입력열 → 같은 타일 배치·점수·best (정답은 카드 778 전 main a37b75a 컴포넌트로 뽑은 값) ──
const GOLD_80 = {
  tiles: [[0, 0, 4], [0, 1, 4], [0, 2, 2], [1, 0, 16], [1, 1, 32], [1, 2, 4], [2, 0, 4], [2, 1, 64], [2, 2, 16], [2, 3, 2], [3, 0, 2], [3, 1, 16]],
  score: '580',
  best: '580',
  over: false,
}
// 700번 누르면 판이 막힌다(중간에 첫 64·128·256 — 큰 튐·입자·새 단계가 모두 지나간다)
const GOLD_700 = {
  tiles: [[0, 0, 2], [0, 1, 8], [0, 2, 2], [0, 3, 4], [1, 0, 4], [1, 1, 256], [1, 2, 8], [1, 3, 64], [2, 0, 16], [2, 1, 32], [2, 2, 4], [2, 3, 2], [3, 0, 2], [3, 1, 128], [3, 2, 2], [3, 3, 16]],
  score: '3052',
  best: '3052',
  over: true,
}
const KEYS = ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']
const CELL_W = 344 // 칸 80px + 틈 8px → translate(col·88px, row·88px)

describe('시드 재현: 연출이 켜져도 판·점수는 카드 778 전과 같다', () => {
  for (const [n, gold] of [
    [80, GOLD_80],
    [700, GOLD_700],
  ] as const) {
    for (const reduce of [false, true]) {
      for (const [name, theme, slug] of [
        ['classic', classic, '2048'],
        ['animals', animals, '2048-animals'],
      ] as const) {
        it(`${name} ${reduce ? '움직임 줄이기' : '연출 켬'} · ${n}수`, async () => {
          setReduced(reduce)
          vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(CELL_W)
          vi.spyOn(Math, 'random').mockImplementation(mulberry32(309))
          render(<Game2048 theme={theme} storageKey={`best:${slug}`} />)
          await screen.findByTestId('board')
          for (let i = 0; i < n; i++) key(KEYS[(i * 7 + (i >> 2)) % 4])
          await act(() => new Promise((r) => setTimeout(r, 300)))
          const tiles = screen
            .getAllByTestId('tile')
            .map((t) => {
              const m = /translate\((\d+)px, (\d+)px\)/.exec(t.style.transform)!
              const v = Number((t.querySelector('[data-testid="tile-value"]')?.textContent ?? t.textContent)!.replace(/\D/g, ''))
              return [Number(m[2]) / 88, Number(m[1]) / 88, v]
            })
            .sort((a, b) => a[0] * 4 + a[1] - (b[0] * 4 + b[1]))
          expect({
            tiles,
            score: screen.getByTestId('score').textContent?.replace(/\D/g, ''),
            best: localStorage.getItem(`best:${slug}`),
            over: board().hasAttribute('data-stuck'),
          }).toEqual(gold)
        })
      }
    }
  }
})
