import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import {
  ARENA_H,
  ARENA_W,
  FP,
  createGameForSeed,
  dailySeedFor,
  dirFromVector,
  isOver,
  setAim,
  step,
  type Layout,
  type RecoilInput,
  type RecoilState,
} from '@/lib/games/recoil/engine'

// 카드 796 2차(아트·톤·손맛) — 그림·연출이 바뀌어도 같은 입력이면 같은 궤적·결과, 화면 배율과 무관한 조준,
// 쏘기·별 먹기 연출과 소리·진동, 움직임 줄이기 분기.

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
const sound = { play: vi.fn(), warm: vi.fn(), toggleMuted: vi.fn(), muted: false }
vi.mock('@/lib/sound/useGameSound', () => ({ useGameSound: () => sound }))

let layout: Layout | null = null
vi.mock('@/lib/games/recoil/engine', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/games/recoil/engine')>()
  return {
    ...real,
    createGameForSeed: (seed: number) =>
      layout ? real.createGameFromLayout(real.DIFFICULTIES[real.difficultyOfSeed(seed)], layout, seed >>> 0) : real.createGameForSeed(seed),
  }
})

import { GameRecoil } from './GameRecoil'
import { BUZZ, FEEL_MS, starPitch } from './recoilFeel'

const KEY = 'best:recoil'
const DAY = new Date('2026-10-09T12:00:00Z')
const DAILY = dailySeedFor(20261009)
/** 스폰(160,112) 오른쪽 일렬 세 별 — 왼쪽(8)으로 쏘면 차례로 먹는다(마지막 = 승리) */
const THREE: Layout = {
  walls: [],
  stars: [180, 210, 240].map((x, id) => ({ id, x: x * FP, y: 112 * FP, taken: false, takenAt: null })),
}

// rAF 수동 큐(기존 GameRecoil.test와 같은 방식): 17ms ≈ 1틱
let rafQueue: FrameRequestCallback[] = []
let now = 0
function flushFrame(ms = 17) {
  now += ms
  const q = rafQueue
  rafQueue = []
  act(() => {
    for (const cb of q) cb(now)
  })
}

const realMatchMedia = window.matchMedia
function setReduced(on: boolean) {
  window.matchMedia = (query: string) =>
    ({ matches: on && query.includes('reduce'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as MediaQueryList
}

const vibrate = vi.fn(() => true)

beforeEach(() => {
  layout = null
  localStorage.clear()
  rafQueue = []
  now = 0
  sound.play.mockClear()
  sound.muted = false
  vibrate.mockClear()
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  vi.setSystemTime(DAY)
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    rafQueue.push(cb)
    return rafQueue.length
  })
  vi.stubGlobal('cancelAnimationFrame', () => {})
})
afterEach(() => {
  window.matchMedia = realMatchMedia
  delete (navigator as { vibrate?: unknown }).vibrate
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const ship = () => screen.getByTestId('recoil-ship')
const board = () => screen.getByTestId('recoil-board')

/** 프레임 번호 → 그 프레임 직전에 누를 키들. 마지막 프레임까지 돌리며 배 위치를 프레임마다 적는다. */
type Script = Record<number, string[]>
const SCRIPT: Script = {
  0: ['ArrowDown', ' '], // 아래 조준 → 위로 출발
  25: ['ArrowRight', 'ArrowRight', ' '],
  60: ['ArrowUp', ' '],
  95: ['ArrowLeft', 'ArrowLeft', 'ArrowLeft', ' '],
  140: [' '],
}
const FRAMES = 260

function playScript(): { path: string[]; score: string; ammo: string } {
  const r = render(<GameRecoil storageKey={KEY} />)
  const path: string[] = []
  for (let f = 0; f < FRAMES; f++) {
    for (const key of SCRIPT[f] ?? []) fireEvent.keyDown(board(), { key })
    flushFrame(f === 0 ? 0 : 17)
    path.push(ship().getAttribute('transform') ?? '')
  }
  const out = { path, score: screen.getByTestId('score').textContent ?? '', ammo: screen.getByTestId('ammo').textContent ?? '' }
  r.unmount()
  return out
}

/** 같은 스크립트를 엔진만으로: 컴포넌트 루프와 같은 누산기(프레임 17ms, 프레임당 최대 4틱, 쏘기는 다음 틱에) */
function engineScript(): { path: string[]; state: RecoilState } {
  const TICK = 1000 / 60
  let s = createGameForSeed(DAILY)
  const queue: RecoilInput[] = []
  let acc = 0
  let started = false
  const path: string[] = []
  for (let f = 0; f < FRAMES; f++) {
    for (const key of SCRIPT[f] ?? []) {
      if (key === ' ') {
        if (isOver(s)) continue
        if (s.phase === 'ready') s = step(s, { fire: s.aim })
        else if (queue.length < 3) queue.push({ fire: s.aim })
      } else {
        const d = { ArrowDown: 4, ArrowUp: 12 }[key as 'ArrowDown' | 'ArrowUp']
        const turn = { ArrowRight: 1, ArrowLeft: -1 }[key as 'ArrowRight' | 'ArrowLeft']
        s = setAim(s, d ?? (((s.aim + turn) % 16) + 16) % 16)
      }
    }
    if (s.phase === 'flying') {
      if (!started) started = true // 루프 첫 프레임은 시계만 맞춘다
      else {
        acc += 17
        let n = 0
        while (acc >= TICK && n < 4) {
          s = step(s, queue.shift() ?? null)
          acc -= TICK
          n++
          if (isOver(s)) break
        }
        if (n === 4) acc = Math.min(acc, TICK)
      }
    }
    path.push(`translate(${s.x / FP} ${s.y / FP})`)
  }
  return { path, state: s }
}

describe('같은 입력 = 같은 궤적·결과(그림·연출과 무관)', () => {
  it('움직임 줄이기 켜고 끄고 프레임마다 같은 배 위치, 엔진만 돌린 결과와도 같다', () => {
    const a = playScript()
    const e = engineScript()
    expect(a.path).toEqual(e.path)
    expect(a.score).toContain(String(e.state.score))
    expect(a.ammo).toContain(String(e.state.ammo))
    // 스크립트가 실제로 날고 쏜 판인지(빈 비교가 아닌지)
    expect(new Set(a.path).size).toBeGreaterThan(100)
    expect(e.state.shotsFired).toBe(5)

    // 같은 판을 움직임 줄이기로 다시(언마운트 후 새로)
    rafQueue = []
    now = 0
    setReduced(true)
    const b = playScript()
    expect(b).toEqual(a)
  })
})

describe('조준 입력 — 화면 배율이 바뀌어도 같은 상대 위치면 같은 방향', () => {
  it('판 SVG가 342px(390)·576px(1366)·1152px(확대)일 때 같은 점을 누르면 같은 조준', () => {
    render(<GameRecoil storageKey={KEY} />)
    const svg = board().querySelector('svg')!
    const start = createGameForSeed(DAILY)
    // 배에서 오른쪽 위로 (50, −30) 떨어진 판 좌표
    const ax = start.x / FP + 50
    const ay = start.y / FP - 30
    const want = dirFromVector(50 * FP, -30 * FP)
    const seen: number[] = []
    for (const r of [
      { left: 24, top: 300, width: 342 },
      { left: 395, top: 290, width: 576 },
      { left: -80, top: -40, width: 1152 },
    ]) {
      const rect = { ...r, height: (r.width * ARENA_H) / ARENA_W }
      vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({ ...rect, x: rect.left, y: rect.top, right: rect.left + rect.width, bottom: rect.top + rect.height, toJSON: () => rect } as DOMRect)
      const cx = rect.left + (ax / ARENA_W) * rect.width
      const cy = rect.top + (ay / ARENA_H) * rect.height
      fireEvent.pointerDown(svg, { pointerId: 1, clientX: cx, clientY: cy })
      seen.push(Number(ship().getAttribute('data-aim')))
      fireEvent.pointerCancel(svg, { pointerId: 1 }) // 취소는 쏘지 않는다
    }
    expect(seen).toEqual([want, want, want])
    expect(screen.getByTestId('ammo').textContent).toContain(String(start.config.ammo))
  })
})

describe('손맛 — 당김·쏘기·별 먹기', () => {
  it('끄는 동안 몸이 조준 축으로 눌리고, 놓으면 쏜다: 꽃가루·몸 스쿼시·소리·진동', () => {
    render(<GameRecoil storageKey={KEY} />)
    const svg = board().querySelector('svg')!
    vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 320, height: 224, x: 0, y: 0, right: 320, bottom: 224, toJSON: () => ({}) } as DOMRect)
    fireEvent.pointerDown(svg, { pointerId: 1, clientX: 220, clientY: 112 }) // 오른쪽 조준
    const jelly = screen.getByTestId('recoil-jelly')
    expect(jelly.innerHTML).toContain('scale(0.8 1.14)')
    expect(board().querySelector('[data-fx]')).toBeNull()

    fireEvent.pointerUp(svg, { pointerId: 1, clientX: 220, clientY: 112 })
    expect(jelly.innerHTML).not.toContain('scale(0.8 1.14)')
    const puff = board().querySelector('[data-fx="puff"]')!
    expect(puff).not.toBeNull()
    expect(puff.querySelectorAll('circle').length).toBe(1 + 7) // 구름 + 꽃가루 7
    expect(screen.getByTestId('recoil-jelly').getAttribute('data-pulse')).toBe('fire')
    expect(sound.play).toHaveBeenCalledWith('move', undefined)
    expect(vibrate).toHaveBeenLastCalledWith(BUZZ.fire)
  })

  it("별을 먹으면 먹은 자리에 '+100', 별 음이 차례로 오르고, 점수 칸의 공용 float은 없다", () => {
    layout = THREE
    render(<GameRecoil storageKey={KEY} />)
    for (let i = 0; i < 8; i++) fireEvent.keyDown(board(), { key: 'ArrowRight' }) // 0 → 8(왼쪽)
    fireEvent.keyDown(board(), { key: ' ' })
    flushFrame(0)
    for (let i = 0; i < 12 && screen.queryAllByTestId('recoil-float').length === 0; i++) flushFrame()
    const tags = screen.getAllByTestId('recoil-float')
    expect(tags).toHaveLength(1)
    expect(tags[0].textContent).toBe('+100')
    expect(tags[0].style.left).toBe(`${(180 / ARENA_W) * 100}%`)
    expect(board().querySelector('[data-fx="pop"]')).not.toBeNull()
    expect(sound.play).toHaveBeenCalledWith('eat', { pitch: starPitch(0) })
    expect(vibrate).toHaveBeenCalledWith(BUZZ.star)
    for (let i = 0; i < 80 && screen.queryAllByTestId('recoil-float').length < 2; i++) flushFrame()
    expect(sound.play).toHaveBeenCalledWith('eat', { pitch: starPitch(1) })
    expect(starPitch(1)).toBeGreaterThan(starPitch(0))
    // 공용 점수 float(anim-float)은 이 게임에서 끈다 — '+100'은 판 안 한 곳에서만
    expect(document.querySelector('.anim-float')).toBeNull()
    // 마지막 별(승리): 끝 이름표 '★ 3/3'이 배 위에 붙으니 그 판의 '+100'은 아래로 뜬다(겹침 0), 앞의 것은 위로
    for (let i = 0; i < 120 && !screen.queryByTestId('recoil-end-label'); i++) flushFrame()
    expect(screen.getByTestId('recoil-end-label').textContent).toContain('3/3')
    const all = screen.getAllByTestId('recoil-float')
    expect(all).toHaveLength(3)
    expect(all.map((t) => t.getAttribute('data-dir'))).toEqual(['up', 'up', 'down'])
  })

  it('음소거면 진동도 0', () => {
    sound.muted = true
    render(<GameRecoil storageKey={KEY} />)
    fireEvent.keyDown(board(), { key: ' ' })
    expect(vibrate).not.toHaveBeenCalled()
  })
})

describe('움직임 줄이기', () => {
  it('꽃가루·별 조각·스쿼시 없음, 소리·진동은 그대로, +100은 제자리에 보였다가 사라진다', () => {
    setReduced(true)
    layout = THREE
    render(<GameRecoil storageKey={KEY} />)
    for (let i = 0; i < 8; i++) fireEvent.keyDown(board(), { key: 'ArrowRight' })
    fireEvent.keyDown(board(), { key: ' ' })
    expect(board().querySelector('[data-fx]')).toBeNull()
    expect(vibrate).toHaveBeenLastCalledWith(BUZZ.fire)
    flushFrame(0)
    for (let i = 0; i < 12 && screen.queryAllByTestId('recoil-float').length === 0; i++) flushFrame()
    const tag = screen.getByTestId('recoil-float')
    expect(tag.style.animation).toBe('')
    expect(board().querySelector('[data-fx]')).toBeNull()
    // 스쿼시 애니메이션이 붙은 그룹이 없다
    expect(screen.getByTestId('recoil-jelly').innerHTML).not.toMatch(/rc-sq-|rc-breathe|rc-jelly-win/)
    act(() => {
      vi.advanceTimersByTime(FEEL_MS.float)
    })
    expect(tag.isConnected).toBe(false)
  })
})
