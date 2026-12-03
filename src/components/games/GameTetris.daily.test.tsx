import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { GameTetris } from './GameTetris'
import { sendHit } from '@/lib/hit'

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

  it('오답 검사(리뷰 ① 지적 1): 출시 전 ?daily=preview는 체험 판 — 끝까지 해도 garden: 키 0·sendHit 0·#번호 0', () => {
    at('2026-12-01', '?daily=preview')
    vi.mocked(sendHit).mockClear()
    render(<GameTetris storageKey="best:tetris" />)
    expect(screen.getByTestId('tetris-daily-line').textContent).toContain('Preview')
    expect(document.body.textContent).not.toMatch(/Daily #\d/)
    playToEnd()
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    act(() => void vi.advanceTimersByTime(2000))
    expect(Object.keys(localStorage).filter((k) => k.startsWith('garden:'))).toEqual([])
    expect(sendHit).not.toHaveBeenCalled()
    expect(screen.queryByTestId('open-result-sheet')).toBeNull()
  })

  it('오답 검사(리뷰 ① 지적 2): 같은 날, 회전·좌우 입력을 섞어도 컴포넌트가 받는 조각 순서가 같다', () => {
    /** 판을 하드 드롭으로 진행하며 Next 미리보기 조각을 모은다. messy면 드롭 전마다 회전·좌우를 섞는다. */
    const order = (messy: boolean) => {
      at('2026-12-20', '?daily=preview')
      const r = render(<GameTetris storageKey="best:tetris" />)
      const seq: string[] = []
      const read = () => screen.getByTestId('tetris-next').getAttribute('data-piece') ?? ''
      key(' ')
      seq.push(read())
      for (let i = 0; i < 30 && !screen.queryByTestId('game-over'); i++) {
        if (messy) {
          act(() => void key('ArrowUp'))
          act(() => void key(i % 2 ? 'ArrowLeft' : 'ArrowRight'))
          act(() => void key('ArrowUp'))
          act(() => void key('ArrowDown'))
        }
        act(() => void key(' '))
        seq.push(read())
      }
      r.unmount()
      return seq
    }
    const a = order(false)
    const b = order(true)
    const n = Math.min(a.length, b.length)
    expect(n).toBeGreaterThanOrEqual(8)
    expect(b.slice(0, n)).toEqual(a.slice(0, n))
  })
})
