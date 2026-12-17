import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { GamePlopLanding } from './GamePlopLanding'
import { RESULT_ARM_MS, RESULT_DELAY_MS } from './plopFeel'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), usePathname: () => '/plop-landing' }))
vi.mock('@/app/roundFont', () => ({ roundFont: { className: 'font-round' } })) // next/font/local은 빌드 때만

// 카드 759 P1: 실패하면 떨어지기·물보라·✕·%를 RESULT_DELAY_MS 동안 보여 준 뒤에 결과 창이 뜬다(전에는 over와 동시에 덮었다).
// 캔버스는 그리지 않는다(getContext null) — 판 밖 상태(결과 창·데일리 시트·다시 시작)만 본다.

let rafQueue: FrameRequestCallback[] = []
let ts = 0

/** 애니메이션 프레임 n개(16ms 간격) */
function frames(n: number) {
  for (let i = 0; i < n; i++) {
    ts += 16
    const q = rafQueue
    rafQueue = []
    act(() => {
      for (const cb of q) cb(ts)
    })
  }
}
function wait(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

/**
 * 첫 섬에서 '너무 짧게' 뛴다: 첫 두 섬은 반폭 110, 중심거리 260~275(엔진 early 섬)라
 * 510ms(힘 0.39 → 착지 x ≈ 129)는 시작 섬(≤116)도 다음 섬(≥144)도 아닌 물이다. 시드와 무관하다.
 */
function shortHop() {
  const board = screen.getByTestId('plop-board')
  fireEvent.keyDown(board, { key: ' ' }) // jsdom event.timeStamp = Date.now()(가짜 시계)
  wait(510)
  fireEvent.keyUp(board, { key: ' ' })
  const live = document.querySelector('p[aria-live]')
  for (let i = 0; i < 120 && !/Splash/.test(live?.textContent ?? ''); i++) frames(1)
  expect(live?.textContent).toMatch(/Splash/)
}

describe('GamePlopLanding — 실패 장면 뒤 결과 창(카드 759)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-17T03:00:00Z'))
    localStorage.clear()
    rafQueue = []
    ts = 0
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafQueue.push(cb)
      return rafQueue.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => {})
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    )
    // 스프라이트는 바로 '로드됨'(크기 0 → 그리기는 대체 경로)
    vi.stubGlobal(
      'Image',
      class {
        onload: null | (() => void) = null
        onerror: null | (() => void) = null
        complete = true
        naturalWidth = 0
        naturalHeight = 0
        set src(_v: string) {
          this.onload?.()
        }
      },
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('연습: 첨벙한 뒤 RESULT_DELAY_MS 전에는 결과 창이 없고, 그 뒤에 뜬다. 버튼은 RESULT_ARM_MS 뒤에 눌린다', () => {
    render(<GamePlopLanding storageKey="best:plop-landing" />)
    frames(1)
    shortHop()
    expect(screen.getByText(/Splash! Too short\. \d+% too short/)).toBeInTheDocument() // 화면 읽기 프로그램엔 바로 알린다
    expect(screen.queryByTestId('game-over')).toBeNull()
    wait(RESULT_DELAY_MS - 50)
    frames(3)
    expect(screen.queryByTestId('game-over')).toBeNull()
    wait(50)
    const over = screen.getByTestId('game-over')
    expect(over).toHaveTextContent('Splash! Too short')
    // 막 뜬 창은 아직 입력을 받지 않는다(마지막 탭이 Play again에 꽂히지 않게)
    expect(over.parentElement).toHaveStyle({ pointerEvents: 'none' })
    wait(RESULT_ARM_MS)
    expect(over.parentElement).toHaveStyle({ pointerEvents: 'auto' })
  })

  it('실패 장면 중에 다시 시작하면 늦게 뜨는 결과 창이 새 판을 덮지 않는다', () => {
    render(<GamePlopLanding storageKey="best:plop-landing" />)
    frames(1)
    shortHop()
    wait(RESULT_DELAY_MS / 2)
    fireEvent.click(screen.getByRole('button', { name: 'Play again' })) // 위 줄 ↻(판이 끝나면 이름이 Play again)
    wait(RESULT_DELAY_MS * 3)
    frames(5)
    expect(screen.queryByTestId('game-over')).toBeNull()
    expect(screen.getByRole('button', { name: 'Restart' })).toBeInTheDocument()
    expect(screen.getByTestId('plop-landed')).toHaveTextContent('0')
  })

  it('데일리: 기록은 바로 남기고, 결과 시트와 아래 버튼은 같은 지연 뒤에 뜬다', () => {
    localStorage.setItem('plop:played', '1')
    render(<GamePlopLanding storageKey="best:plop-landing" />)
    frames(1)
    expect(screen.getByRole('button', { name: 'daily' })).toHaveAttribute('aria-pressed', 'true')
    shortHop()
    expect(Object.keys(localStorage).some((k) => k.startsWith('garden:done:') && k.endsWith(':plop-landing'))).toBe(true)
    wait(RESULT_DELAY_MS - 1)
    expect(screen.queryByTestId('daily-result-sheet')).toBeNull()
    expect(screen.queryByTestId('plop-daily-done')).toBeNull()
    wait(1)
    expect(screen.getByTestId('daily-result-sheet')).toBeInTheDocument()
    expect(screen.getByTestId('plop-daily-done')).toBeInTheDocument()
  })
})
