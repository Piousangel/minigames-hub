import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GameBisect } from './GameBisect'

// #748 Bisect 표시 버그 2건 — 부정출발 문구, reduced-motion에서 시작 원반이 남는 문제. 엔진·점수·저장 키는 그대로.
vi.mock('@/lib/sound/useGameSound', () => ({
  useGameSound: () => ({ play: () => {}, muted: false, toggleMuted: () => {} }),
}))

// rAF를 손으로 돌린다: pump() 한 번 = 한 프레임(50ms — 컴포넌트가 dt를 50ms로 자르므로 3틱).
let frames: FrameRequestCallback[] = []
let now = 0
function pump(n = 1) {
  for (let i = 0; i < n; i++) {
    const due = frames
    frames = []
    now += 50
    act(() => due.forEach((cb) => cb(now)))
  }
}

const realMatchMedia = window.matchMedia
function setReducedMotion(on: boolean) {
  window.matchMedia = ((q: string) => ({ ...realMatchMedia(q), matches: on && q.includes('reduce') })) as typeof window.matchMedia
}

const board = () => screen.getByRole('button', { name: /^Bisect board/ })
const flash = () => board().querySelector('span[aria-hidden="true"].absolute')

beforeEach(() => {
  localStorage.clear()
  frames = []
  now = 0
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
  vi.stubGlobal('cancelAnimationFrame', () => {})
})
afterEach(() => {
  window.matchMedia = realMatchMedia
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('Bisect 결과 문구(#748)', () => {
  it('시작 신호 전에 누르면(부정출발) "False start" — "Timed out"이 아니다', () => {
    render(<GameBisect storageKey="best:bisect" />)
    fireEvent.click(board()) // 시작 → armed
    fireEvent.click(board()) // 신호 전 탭
    expect(screen.getByTestId('bisect-grade').textContent).toBe('MISS')
    expect(screen.getByTestId('bisect-error').textContent).toBe('False start')
  })

  it('끝까지 누르지 않으면 그대로 "Timed out"', () => {
    render(<GameBisect storageKey="best:bisect" />)
    fireEvent.click(board())
    for (let i = 0; i < 200 && !screen.queryByTestId('bisect-grade'); i++) pump()
    expect(screen.getByTestId('bisect-grade').textContent).toBe('MISS')
    expect(screen.getByTestId('bisect-error').textContent).toBe('Timed out')
  })
})

describe('Bisect reduced-motion 시작 신호(#748)', () => {
  it('움직임 줄이기에서도 시작 원반은 잠깐 보였다가 사라진다(live 내내 남지 않는다)', () => {
    setReducedMotion(true)
    render(<GameBisect storageKey="best:bisect" />)
    fireEvent.click(board())
    for (let i = 0; i < 60 && !flash(); i++) pump() // lead-in은 최대 90틱 = 30프레임
    expect(flash()).not.toBeNull() // 시작 신호는 보인다
    expect(board().getAttribute('aria-label')).toMatch(/live/)
    act(() => {
      vi.advanceTimersByTime(600) // 움직임 있는 판의 bs-flash(.45s)보다 길게
    })
    expect(flash()).toBeNull()
    expect(board().getAttribute('aria-label')).toMatch(/live/) // 판은 여전히 진행 중(신호만 사라짐)
  })
})
