import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { GameTetris } from './GameTetris'

// #422 Falling Blocks Daily — 오답 검사: 출시 전엔 Daily 흔적 0, 미리보기 링크만 예외,
// Daily 판은 best:tetris를 읽지도 쓰지도 않고(Classic 최고점 불변) 공용 완료 키만 남긴다. 같은 날짜면 같은 판.
vi.mock('@/lib/sound/useGameSound', () => {
  const play = () => {}
  return { useGameSound: () => ({ play, muted: false, toggleMuted: () => {} }) }
})
vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }) }))
vi.mock('@/app/roundFont', () => ({ roundFont: { className: 'font-round' } })) // next/font/local은 빌드 때만

const key = (k: string) => fireEvent.keyDown(window, { key: k })
const at = (iso: string, search = '') => {
  vi.setSystemTime(new Date(`${iso}T09:00:00Z`))
  window.history.pushState({}, '', `/tetris${search}`)
}
/** 하드드롭만 반복해 판을 끝낸다. */
function playToEnd() {
  key(' ') // 시작
  for (let i = 0; i < 120 && !screen.queryByTestId('game-over'); i++) act(() => void key(' '))
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  window.history.pushState({}, '', '/')
})

describe('Falling Blocks Daily(#422)', () => {
  it('출시 전(12-16)엔 토글도 Daily 문구도 없다 — ?daily=1 이어도', () => {
    at('2026-12-16', '?daily=1')
    render(<GameTetris storageKey="best:tetris" />)
    expect(screen.queryByTestId('daily-toggle')).toBeNull()
    expect(screen.queryByTestId('tetris-daily-line')).toBeNull()
    expect(document.body.textContent).not.toMatch(/Daily|Today’s blocks/)
  })

  it('출시일(12-17)엔 토글이 보이고 기본은 Classic', () => {
    at('2026-12-17')
    render(<GameTetris storageKey="best:tetris" />)
    expect(screen.getByTestId('daily-toggle')).toBeInTheDocument()
    expect(screen.queryByTestId('tetris-daily-line')).toBeNull()
  })

  it('?daily=preview면 출시 전 날짜에도 Daily로 열린다', () => {
    at('2026-12-01', '?daily=preview')
    render(<GameTetris storageKey="best:tetris" />)
    expect(screen.getByTestId('tetris-daily-line').textContent).toContain('Today’s blocks')
    expect(screen.getByTestId('daily-toggle').getAttribute('aria-pressed')).toBe('true')
  })

  it('Daily 판 끝 → garden:done 기록, best:tetris는 그대로(읽지도 쓰지도 않음)', () => {
    at('2026-12-17', '?daily=preview')
    localStorage.setItem('best:tetris', '5')
    const getItem = vi.spyOn(Storage.prototype, 'getItem')
    render(<GameTetris storageKey="best:tetris" />)
    playToEnd()
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(getItem).not.toHaveBeenCalledWith('best:tetris')
    expect(localStorage.getItem('best:tetris')).toBe('5')
    const done = JSON.parse(localStorage.getItem('garden:done:2026-12-17:tetris') ?? 'null')
    expect(done.primary.label).toBe('lines')
    expect(done.secondary.label).toBe('points')
    expect(Number(done.secondary.value)).toBeGreaterThan(5)
    expect(localStorage.getItem('stats:tetris')).toBeNull()
    expect(Object.keys(localStorage).filter((k) => !k.startsWith('garden:') && k !== 'best:tetris' && k !== 'vid')).toEqual([])
    getItem.mockRestore()
  })

  it('같은 날짜·같은 입력이면 같은 판(점수 동일) — 판마다 새 rng', () => {
    const run = () => {
      at('2026-12-20', '?daily=preview')
      const r = render(<GameTetris storageKey="best:tetris" />)
      playToEnd()
      const out = document.querySelector('[data-tetris-stat="lines"]')?.textContent + '/' + screen.getByTestId('score').textContent
      r.unmount()
      return out
    }
    expect(run()).toBe(run())
  })
})
