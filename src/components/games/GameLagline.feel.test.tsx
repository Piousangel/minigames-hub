import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { Cell, Cmd, LagState } from '@/lib/games/lagline/engine'

// 카드 797 2차(톤·그림·손맛) — 그림·연출이 바뀌어도 같은 입력이면 같은 판(점수·칸·끝), 움직임 줄이기 켜고 꺼도 같음.
// 허들 넘기·박에 맞춘 입력·박 기준음·신기록 소리, 예비 동작(웅크림)·점프 자세, 알갱이와 움직임 줄이기 분기.

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
const sound = { play: vi.fn(), warm: vi.fn(), toggleMuted: vi.fn(), muted: false }
vi.mock('@/lib/sound/useGameSound', () => ({ useGameSound: () => sound }))

// 판 고정: 시작 판(ahead 12줄)에 박 8·10 허들, 박 12 돌담을 시작 칸(2)에 놓는다.
// 엔진 함수는 그대로 쓰고 시작 판만 바꾼다(엔진 diff 0).
const LAYOUT: Record<number, Cell[]> = {
  7: ['empty', 'empty', 'hurdle', 'empty', 'empty'],
  9: ['empty', 'empty', 'hurdle', 'empty', 'empty'],
  11: ['wall', 'empty', 'wall', 'empty', 'empty'],
}
vi.mock('@/lib/games/lagline/engine', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/games/lagline/engine')>()
  return {
    ...real,
    createGame: (seed: number) => {
      const s = real.createGame(seed)
      return { ...s, ahead: s.ahead.map((r, k) => LAYOUT[k] ?? r) }
    },
  }
})

import { beatMs, createGame, reduce } from '@/lib/games/lagline/engine'
import { GameLagline } from './GameLagline'
import { FEEL_MS, ON_BEAT_PITCH, hurdlePitch, landingRow } from './laglineFeel'

const KEY = 'best:lagline'
const SEED_R = 0.25 // freshSeed() = Date.now()(0) ^ (Math.random() * 2^31)

const realMatchMedia = window.matchMedia
function setReduced(on: boolean) {
  window.matchMedia = (query: string) =>
    ({ matches: on && query.includes('reduce'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as MediaQueryList
}

beforeEach(() => {
  localStorage.clear()
  sound.play.mockClear()
  sound.warm.mockClear()
  sound.muted = false
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'performance', 'Date'] })
  vi.setSystemTime(0)
  vi.spyOn(Math, 'random').mockReturnValue(SEED_R)
})
afterEach(() => {
  window.matchMedia = realMatchMedia
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })
const score = () => Number(screen.getByTestId('score').textContent!.replace(/\D/g, ''))
const player = () => screen.getByTestId('lagline-player')
const lane = () => Number(/translateX\((\d+)%\)/.exec(player().style.transform)![1]) / 100
const over = () => screen.queryByTestId('lagline-death-mark') !== null

/** 박 n이 막 시작할 때까지(점수가 n이 되는 프레임) 16ms씩 */
function waitBeat(n: number) {
  for (let i = 0; i < 400 && score() < n && !over(); i++) advance(16)
}

const KEYS: Record<Cmd, string> = { left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', stay: 'ArrowDown' }
/** 박 → 그 박 가운데쯤 누를 명령(박 4에 넣으면 박 8에 실행 — 3박 지연). 박 5에 왼쪽, 박 6에 다시 가운데로 */
const PLAN: Record<number, Cmd> = { 1: 'left', 2: 'right', 4: 'jump', 6: 'jump' }

/** 화면으로 한 판: 박마다 (점수, 칸, 자세)를 적는다 */
function playScreen(): { beats: Array<[number, number, string]>; final: number } {
  const r = render(<GameLagline storageKey={KEY} />)
  fireEvent.keyDown(window, { key: 'ArrowDown' }) // 시작('stay')
  const beats: Array<[number, number, string]> = []
  for (let b = 0; b < 30 && !over(); b++) {
    waitBeat(b)
    if (over()) break
    beats.push([score(), lane(), player().dataset.pose ?? ''])
    advance(Math.round(beatMs(b + 1) * 0.45))
    const cmd = PLAN[b]
    if (cmd) fireEvent.keyDown(window, { key: KEYS[cmd] })
  }
  const final = score()
  r.unmount()
  return { beats, final }
}

/** 엔진만으로 같은 입력 열 */
function playEngine(): { lanes: number[]; final: number; state: LagState } {
  const seed = (0 ^ (SEED_R * 2 ** 31)) >>> 0
  let s = reduce(createGame(seed), { type: 'input', cmd: 'stay' })
  const lanes: number[] = []
  for (let b = 0; b < 30 && s.status === 'running'; b++) {
    lanes.push(s.lane)
    const cmd = PLAN[b]
    if (cmd) s = reduce(s, { type: 'input', cmd })
    s = reduce(s, { type: 'tick' })
  }
  return { lanes, final: s.beat, state: s }
}

describe('같은 입력 → 같은 판', () => {
  it('화면(움직임 켬·끔)과 엔진만 돌린 것이 박마다 같은 칸, 같은 곳에서 끝난다', () => {
    const eng = playEngine()
    expect(eng.state.status).toBe('dead')
    expect(eng.state.deathCause).toBe('wall') // 허들 둘은 넘고 박 12 돌담에서
    expect(eng.final).toBe(11)
    expect(eng.lanes.slice(4, 8)).toEqual([2, 1, 2, 2]) // 칸 바꿈도 지났다

    setReduced(false)
    const a = playScreen()
    setReduced(true)
    const b = playScreen()
    expect(a.final).toBe(eng.final)
    expect(b.final).toBe(eng.final)
    expect(a.beats.map(([s, l]) => [s, l])).toEqual(b.beats.map(([s, l]) => [s, l]))
    expect(a.beats.map(([, l]) => l)).toEqual(eng.lanes.slice(0, a.beats.length))
    // 자세: 박 5 왼쪽 기울기, 박 7에 웅크림(다음 박 점프), 박 8에 점프 — 움직임 줄이기도 같은 자세 이름(그림은 정지)
    expect(a.beats[5][2]).toBe('move-left')
    expect(a.beats[7][2]).toBe('crouch')
    expect(a.beats[8][2]).toBe('jump')
    expect(b.beats[8][2]).toBe('jump')
  })
})

describe('손맛: 소리·알갱이·떨어질 줄', () => {
  it('허들 넘기는 연달아 음이 오르고 나무 조각·흙먼지가 튄다, 부딪히면 돌 부스러기 → 신기록 소리는 lose 뒤', () => {
    setReduced(false)
    render(<GameLagline storageKey={KEY} />)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    for (let b = 0; b <= 7; b++) {
      waitBeat(b)
      advance(Math.round(beatMs(b + 1) * 0.45))
      if (PLAN[b]) fireEvent.keyDown(window, { key: KEYS[PLAN[b]] })
    }
    sound.play.mockClear()
    waitBeat(8)
    expect(sound.play).toHaveBeenCalledWith('eat', { pitch: hurdlePitch(1) })
    expect(document.querySelectorAll('[data-fx="chips"]')).toHaveLength(1)
    expect(document.querySelectorAll('[data-fx="dust"]')).toHaveLength(1)
    expect(screen.getByTestId('lagline-hopper').querySelector('[data-wings]')).toHaveAttribute('data-wings', 'open')
    waitBeat(10)
    expect(sound.play).toHaveBeenCalledWith('eat', { pitch: hurdlePitch(2) })
    expect(hurdlePitch(2)).toBeGreaterThan(hurdlePitch(1))

    waitBeat(11)
    // 부딪히기 직전 박 12 줄(돌담) 모양 — 부딪힌 뒤 맨 아래 줄이 같은 모양이어야 한다(돌 모양·흙 빛이 바뀌지 않게)
    const rowLook = (el: Element) => [(el as HTMLElement).style.background, el.querySelector('[data-testid="lagline-wall"]')?.innerHTML]
    const before = rowLook(document.querySelector('[data-lagline-row="12"]')!)
    sound.play.mockClear()
    waitBeat(12) // 박 12 돌담
    expect(over()).toBe(true)
    const bottom = document.querySelector('[data-lagline-row="11"]')!
    expect(bottom).toHaveAttribute('data-art-beat', '12')
    expect(rowLook(bottom)).toEqual(before)
    expect(document.querySelectorAll('[data-fx="crash"]')).toHaveLength(1)
    expect(player().dataset.pose).toBe('dead-wall')
    expect(screen.getByTestId('lagline-death-mark')).toHaveTextContent('Bonk! Stone wall')
    // 카드 797: 부딪힌 순간 3박 큐 고리 경로가 판 위에 표시되고, 결과 창은 아직 뜨지 않는다(700ms 지연)
    const rings = screen.getAllByTestId('lagline-crash-ring')
    expect(rings).toHaveLength(3)
    expect(rings.map((el) => el.getAttribute('data-trail-cmd'))).toEqual(['jump', 'stay', 'stay'])
    expect(screen.queryByTestId('game-over')).not.toBeInTheDocument()
    expect(sound.play.mock.calls.map((c) => c[0])).toEqual(['lose'])
    advance(FEEL_MS.bestChime - 50)
    expect(sound.play.mock.calls.map((c) => c[0])).toEqual(['lose'])
    advance(60)
    expect(sound.play.mock.calls.map((c) => c[0])).toEqual(['lose', 'win'])
    expect(screen.queryByTestId('game-over')).not.toBeInTheDocument()
    advance(300)
    expect(screen.getByTestId('game-over')).toHaveTextContent('Stone wall in lane 3 — queued 3 beats ago')
  })

  it('박 바로 뒤에 누르면 밝은 tick + 반짝임, 박 가운데면 예전 flip', () => {
    setReduced(false)
    render(<GameLagline storageKey={KEY} />)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    waitBeat(2)
    sound.play.mockClear()
    fireEvent.keyDown(window, { key: 'ArrowRight' }) // 박이 막 바뀐 프레임
    expect(sound.play).toHaveBeenCalledWith('tick', { pitch: ON_BEAT_PITCH })
    expect(screen.getByTestId('queue-pending')).toHaveAttribute('data-onbeat', '1')
    expect(document.querySelector('[data-fx="sparkle"]')).not.toBeNull()

    waitBeat(3)
    advance(Math.round(beatMs(4) / 2))
    sound.play.mockClear()
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(sound.play).toHaveBeenCalledWith('flip')
    expect(screen.getByTestId('queue-pending')).toHaveAttribute('data-onbeat', '0')
  })

  it('박 기준음: 사건 없는 7박 동안 매 박 tick(6회), 4박째 flag(1회) 총 7회 호출', () => {
    setReduced(false)
    render(<GameLagline storageKey={KEY} />)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    sound.play.mockClear()
    waitBeat(7)
    const names = sound.play.mock.calls.map((c) => c[0])
    expect(names).toEqual(['tick', 'tick', 'tick', 'flag', 'tick', 'tick', 'tick'])
    expect(names.filter((n) => n === 'tick')).toHaveLength(6)
    expect(names.filter((n) => n === 'flag')).toHaveLength(1)
  })

  it('신기록이 아닌 죽음에서는 win 소리가 0회 호출된다', () => {
    setReduced(false)
    localStorage.setItem(KEY, '50')
    render(<GameLagline storageKey={KEY} />)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    for (let b = 0; b <= 7; b++) {
      waitBeat(b)
      advance(Math.round(beatMs(b + 1) * 0.45))
      if (PLAN[b]) fireEvent.keyDown(window, { key: KEYS[PLAN[b]] })
    }
    waitBeat(11)
    sound.play.mockClear()
    waitBeat(12)
    expect(over()).toBe(true)
    advance(1000)
    expect(sound.play.mock.calls.map((c) => c[0])).toEqual(['lose'])
    expect(sound.play.mock.calls.filter((c) => c[0] === 'win')).toHaveLength(0)
  })

  it('신기록 죽음 직후 450ms 전 재시작하면 예약된 win이 취소된다', () => {
    setReduced(false)
    render(<GameLagline storageKey={KEY} />)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    for (let b = 0; b <= 7; b++) {
      waitBeat(b)
      advance(Math.round(beatMs(b + 1) * 0.45))
      if (PLAN[b]) fireEvent.keyDown(window, { key: KEYS[PLAN[b]] })
    }
    waitBeat(11)
    sound.play.mockClear()
    waitBeat(12)
    expect(over()).toBe(true)
    expect(sound.play.mock.calls.map((c) => c[0])).toEqual(['lose'])
    advance(200)
    fireEvent.keyDown(window, { key: 'r' })
    advance(600)
    expect(sound.play.mock.calls.filter((c) => c[0] === 'win')).toHaveLength(0)
  })

  it('D-pad·키보드·스와이프 입력에서 모두 warm()을 호출한다', () => {
    setReduced(false)
    render(<GameLagline storageKey={KEY} />)
    sound.warm.mockClear()

    // D-pad
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Queue stay' }))
    expect(sound.warm).toHaveBeenCalledTimes(1)

    // 키보드
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(sound.warm).toHaveBeenCalledTimes(2)

    // 필드 스와이프
    const field = document.querySelector('[data-lagline-field]')!
    fireEvent.pointerDown(field, { clientX: 100, clientY: 100 })
    fireEvent.pointerUp(field, { clientX: 150, clientY: 100 })
    expect(sound.warm.mock.calls.length).toBeGreaterThanOrEqual(4)
  })

  it('떨어질 줄은 지금 누르면 실행되는 줄(ahead[landingRow])에 있다', () => {
    setReduced(false)
    render(<GameLagline storageKey={KEY} />)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    for (const b of [1, 5]) {
      waitBeat(b)
      const band = screen.getByTestId('lagline-landing')
      expect(band.parentElement).toHaveAttribute('data-lagline-row', String(b + 1 + landingRow(b, 3)!))
    }
  })

  it('움직임 줄이기: 알갱이·반짝임 없음, 소리와 결과는 같다', () => {
    setReduced(true)
    render(<GameLagline storageKey={KEY} />)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    for (let b = 0; b <= 7; b++) {
      waitBeat(b)
      advance(Math.round(beatMs(b + 1) * 0.45))
      if (PLAN[b]) fireEvent.keyDown(window, { key: KEYS[PLAN[b]] })
    }
    sound.play.mockClear()
    waitBeat(8)
    expect(sound.play).toHaveBeenCalledWith('eat', { pitch: hurdlePitch(1) })
    expect(document.querySelectorAll('[data-fx]')).toHaveLength(0)
    // 공중 자세는 정지 그림(날개 펼침·조금 크게)
    expect(screen.getByTestId('lagline-hopper').querySelector('[data-wings]')).toHaveAttribute('data-wings', 'open')
    expect((player().firstElementChild!.lastElementChild as HTMLElement).style.animation).toBe('')
    waitBeat(12)
    expect(over()).toBe(true)
    expect(document.querySelectorAll('[data-fx]')).toHaveLength(0)
    // 카드 797: 움직임 줄이기에서는 부딪힌 순간 결과 창 지연이 0ms(즉시 표시)이고 3박 고리 경로는 애니메이션 없이 정적 표시
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    const rings = screen.getAllByTestId('lagline-crash-ring')
    expect(rings).toHaveLength(3)
    for (const ring of rings) expect((ring as HTMLElement).style.animation).toBe('')
    expect(score()).toBe(11)
  })
})
