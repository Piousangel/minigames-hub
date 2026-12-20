import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { challengeQuery } from '@/lib/challenge'
import {
  TICK_MS,
  beatTick,
  beatValue,
  createGame,
  expected,
  phaseOf,
  reduce,
  type FizzState,
  type Side,
} from '@/lib/games/fizzbeat/engine'

// 카드 799 2차(톤·그림·박자 손맛) — 그림·연출이 바뀌어도 같은 입력 열이면 같은 판(움직임 줄이기 켜고 꺼도, 엔진만 돌려도),
// 누름·판정 소리, 연속 배지 자리, 머리 칸(점수·최고만 — 목숨은 판 안).

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
const sound = { play: vi.fn(), warm: vi.fn(), toggleMuted: vi.fn(), muted: false }
vi.mock('@/lib/sound/useGameSound', () => ({ useGameSound: () => sound }))

import { GameFizzBeat } from './GameFizzBeat'
import { RESULT_ARM_MS } from './endReveal'
import { TAP_PITCH, hitPitch } from './fizzbeatFeel'

const KEY = 'best:fizzbeat'
const SEED = 777

const realMatchMedia = window.matchMedia
function setReduced(on: boolean) {
  window.matchMedia = ((q: string) => ({
    matches: on && q.includes('reduce'),
    media: q,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })

/** 이 판의 입력 열: 박 7은 일부러 반대쪽, 박 18부터 손을 뗀다(놓쳐서 끝) */
function script(s: FizzState, j: number): Side[] {
  const p = s.phases[phaseOf(j)]
  const w = expected(beatValue(s.phases, j), p.a, p.b)
  if (j === 7) return [w.L ? 'R' : 'L']
  if (j >= 18) return []
  return (['L', 'R'] as Side[]).filter((x) => w[x])
}

/** 엔진만: 각 박의 박 시각(T)에 입력 열대로 누른다 */
function engineOnly(seed: number) {
  let s = reduce(createGame(seed), { type: 'start' })
  let done = -1
  for (let i = 0; i < 100_000 && s.status === 'running'; i++) {
    const j = s.cursor
    if (j !== done && s.tick >= beatTick(s.phases, s.phaseStart, j)) {
      done = j
      for (const side of script(s, j)) s = reduce(s, { type: 'press', side })
    }
    s = reduce(s, { type: 'tick' })
  }
  return { score: s.score, lives: s.lives, survived: s.survived, bestStreak: s.bestStreak }
}

/** 화면: 같은 시드(도전 링크)로 열고 같은 입력 열을 패드 탭으로(박 시각 + 20ms) */
function playScreen() {
  window.history.replaceState(null, '', `/fizzbeat?${challengeQuery({ seed: SEED, score: 10, name: 'Ana' })}`)
  const view = render(<GameFizzBeat storageKey={KEY} />)
  const plan = reduce(createGame(SEED), { type: 'start' })
  fireEvent.keyDown(window, { code: 'Space', key: ' ' })
  let t = 0
  for (let j = 0; j < 40; j++) {
    const at = beatTick(plan.phases, plan.phaseStart, j) * TICK_MS + 20
    advance(at - t)
    t = at
    if (screen.queryByTestId('game-over') || screen.getByTestId('fizzbeat-board').dataset.status === 'over') break
    for (const side of script(plan, j)) fireEvent.pointerDown(screen.getByTestId(side === 'L' ? 'pad-left' : 'pad-right'))
  }
  for (let i = 0; i < 100 && !screen.queryByTestId('game-over'); i++) advance(100)
  advance(RESULT_ARM_MS)
  const over = screen.getByTestId('game-over')
  const num = (label: string) => Number(over.textContent!.match(new RegExp(`${label}\\s*(\\d+)`))![1])
  const out = {
    score: Number(screen.getByTestId('score').textContent),
    lives: Number(screen.getByTestId('lives').getAttribute('aria-label')!.replace(/\D/g, '')),
    survived: num('Beats survived'),
    bestStreak: num('Best streak'),
  }
  view.unmount()
  return out
}

describe('GameFizzBeat 2차 — 같은 입력 열이면 같은 판', () => {
  beforeEach(() => {
    localStorage.clear()
    sound.play.mockClear()
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'performance', 'Date'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    window.matchMedia = realMatchMedia
    window.history.replaceState(null, '', '/')
  })

  it('화면(움직임 보통) = 화면(움직임 줄이기) = 엔진만', () => {
    const engine = engineOnly(SEED)
    expect(engine.lives).toBe(0)
    expect(engine.survived).toBeGreaterThan(10)
    setReduced(false)
    const normal = playScreen()
    setReduced(true)
    const calm = playScreen()
    expect(normal).toEqual(engine)
    expect(calm).toEqual(engine)
  })
})

describe('GameFizzBeat 2차 — 소리·배지·머리 칸', () => {
  beforeEach(() => {
    localStorage.clear()
    sound.play.mockClear()
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'performance', 'Date'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    window.matchMedia = realMatchMedia
  })

  it('맞는 쪽 누름 = 쪽마다 다른 똑, 창이 닫히면 맞힘 종, 틀린 누름 = 낮은 음', () => {
    render(<GameFizzBeat storageKey={KEY} />)
    fireEvent.keyDown(window, { code: 'Space', key: ' ' })
    advance(3960) // 3(박 2)의 박 시각
    sound.play.mockClear()
    fireEvent.pointerDown(screen.getByTestId('pad-left'))
    expect(sound.play).toHaveBeenLastCalledWith('tick', { pitch: TAP_PITCH.L })
    advance(300)
    expect(screen.getByTestId('judgment')).toHaveTextContent('✓ 3')
    expect(sound.play).toHaveBeenCalledWith('match', { pitch: hitPitch(3) })
    // 4(박 3)는 쉼 — 누르면 틀림
    advance(4620 - 4260)
    sound.play.mockClear()
    fireEvent.pointerDown(screen.getByTestId('pad-right'))
    expect(sound.play).toHaveBeenLastCalledWith('mismatch', undefined)
    expect(screen.getByTestId('judgment')).toHaveTextContent('✗ 4 wanted silence')
    expect(screen.getByTestId('lives')).toHaveAttribute('aria-label', 'Lives: 2')
  })

  it('연속 배지는 무대 위 겹침 칸에(판 흐름 밖), 끊기면 지난 배지가 떨어진다(움직임 줄이기면 없음)', () => {
    for (const calm of [false, true]) {
      setReduced(calm)
      const view = render(<GameFizzBeat storageKey={KEY} />)
      fireEvent.keyDown(window, { code: 'Space', key: ' ' })
      advance(3960)
      fireEvent.pointerDown(screen.getByTestId('pad-left'))
      advance(300)
      const badge = screen.getByTestId('streak')
      expect(badge).toHaveTextContent('Streak 3 ×1')
      // 배지를 담은 칸은 absolute — 생기고 사라져도 판 흐름(패드 자리)에 영향이 없다
      expect(badge.parentElement!.className).toMatch(/\babsolute\b/)
      advance(4620 - 4260)
      fireEvent.pointerDown(screen.getByTestId('pad-right')) // 쉼에 누름 → 끊김
      expect(screen.queryByTestId('streak')).toBeNull()
      const ghost = screen.queryByText('Streak 3', { selector: '[aria-hidden="true"]' })
      if (calm) expect(ghost).toBeNull()
      else expect(ghost).not.toBeNull()
      view.unmount()
    }
  })

  it('머리 칸은 점수·최고만(한 줄 고정), 목숨·세는 방향·단계는 판 안 HUD', () => {
    render(<GameFizzBeat storageKey={KEY} />)
    const header = screen.getByTestId('game-shell-header')
    expect(header.className).toMatch(/flex-nowrap/)
    expect(header).not.toContainElement(screen.getByTestId('lives'))
    const board = screen.getByTestId('fizzbeat-board')
    expect(board).toContainElement(screen.getByTestId('lives'))
    expect(board).toContainElement(screen.getByTestId('rule-step'))
    expect(screen.getByTestId('rule-left')).toHaveTextContent('÷3')
    expect(screen.getByTestId('rule-right')).toHaveTextContent('÷5')
    expect(screen.queryByTestId('beats')).toBeNull()
  })

  it('맞는 누름 즉시 숫자 원이 누른 쪽 색으로 물들고, 창이 닫히면 hit가 되며, 2단계 진입 시 New rule 카드가 1초만 뜬다 (카드 799)', () => {
    const view = render(<GameFizzBeat storageKey={KEY} />)
    const plan = reduce(createGame(SEED), { type: 'start' })
    fireEvent.keyDown(window, { code: 'Space', key: ' ' })
    let t = 0
    for (let j = 0; j < 30; j++) {
      const at = beatTick(plan.phases, plan.phaseStart, j) * TICK_MS + 10
      advance(at - t)
      t = at
      const p = plan.phases[phaseOf(j)]
      const w = expected(beatValue(plan.phases, j), p.a, p.b)
      if (w.L) fireEvent.pointerDown(screen.getByTestId('pad-left'))
      if (w.R) fireEvent.pointerDown(screen.getByTestId('pad-right'))
      if (j === 2) {
        const fx = view.container.querySelector('.fb-face-fx')
        expect(fx).toHaveAttribute('data-kind', 'tap-L')
      }
    }
    // 박 29의 창이 닫히는 시점(+120ms) → Phase 2 진입과 동시에 New rule 카드 표시
    advance(150)
    expect(screen.getByTestId('fizzbeat-new-rule')).toHaveTextContent('New rule · Phase 2')
    advance(400)
    expect(screen.getByTestId('fizzbeat-new-rule')).toBeInTheDocument()
    advance(700) // 총 1.1초 경과 → 1초 카드가 사라지고 카운트인 씨앗만 남는다
    expect(screen.queryByTestId('fizzbeat-new-rule')).toBeNull()
    expect(screen.getByTestId('count-in')).toBeInTheDocument()
    view.unmount()
  })

  it('움직임 줄이기에서는 게임 종료 즉시(지연 0ms) 결과 창이 뜬다 (카드 799)', () => {
    setReduced(true)
    render(<GameFizzBeat storageKey={KEY} />)
    fireEvent.keyDown(window, { code: 'Space', key: ' ' })
    // 박 0·1·2에서 일부러 틀려 목숨 3개를 즉시 잃는다
    const plan = reduce(createGame(SEED), { type: 'start' })
    let t = 0
    for (const j of [0, 1, 2]) {
      const at = beatTick(plan.phases, plan.phaseStart, j) * TICK_MS
      advance(at - t)
      t = at
      fireEvent.pointerDown(screen.getByTestId('pad-right'))
    }
    expect(screen.getByTestId('fizzbeat-board')).toHaveAttribute('data-status', 'over')
    advance(0)
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
  })
})
