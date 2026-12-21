import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { GameAcornHop } from './GameAcornHop'
import { RESULT_ARM_MS, RESULT_DELAY_MS } from './acornFeel'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, prefetch: () => {} }), usePathname: () => '/acorn-hop' }))
vi.mock('@/app/roundFont', () => ({ roundFont: { className: 'font-round' } })) // next/font/local은 빌드 때만

// 카드 767: 판이 끝나면 실패 장면(✕·거리·떨어지는 토리)을 RESULT_DELAY_MS 동안 보여 준 뒤 결과 창을 띄운다(전에는 연습 판이 같은 프레임에 덮었다).
// 캔버스는 그리지 않는다(getContext null) — 판 밖 상태(결과 창·데일리 시트·다시 시작·오디오 준비)만 본다.

let rafQueue: FrameRequestCallback[] = []
let ts = 0
let inFrame = false
let ctorInFrame = 0
let ctorTotal = 0

/** 애니메이션 프레임 n개(16ms 간격) */
function frames(n: number) {
  for (let i = 0; i < n; i++) {
    ts += 16
    const q = rafQueue
    rafQueue = []
    act(() => {
      inFrame = true
      for (const cb of q) cb(ts)
      inFrame = false
    })
  }
}
function wait(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

/** 오른쪽으로 한 번 뛰고 손을 놓으면 시작 섬을 지나쳐 떨어져 끝난다(e2e result-sheet와 같은 판). */
function hopAndFall() {
  const board = screen.getByTestId('acornhop-board')
  fireEvent.keyDown(board, { key: 'ArrowRight' })
  const live = document.querySelector('p[aria-live]')
  for (let i = 0; i < 400 && !/Fell back to the clouds/.test(live?.textContent ?? ''); i++) frames(1)
  expect(live?.textContent).toMatch(/^Fell back to the clouds\. \d+ m$/) // 화면 읽기 프로그램엔 끝난 순간 바로
}

class FakeAudioContext {
  state = 'suspended'
  currentTime = 0
  destination = {}
  constructor() {
    ctorTotal++
    if (inFrame) ctorInFrame++
  }
  resume() {
    this.state = 'running'
    return Promise.resolve()
  }
  createGain() {
    const param = { value: 1, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} }
    return { gain: param, connect: (n: unknown) => n }
  }
  createOscillator() {
    const param = { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} }
    return { type: 'sine', frequency: param, connect: (n: unknown) => n, start: () => {}, stop: () => {} }
  }
}

describe('GameAcornHop — 실패 장면 뒤 결과 창(카드 767)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-18T03:00:00Z'))
    localStorage.clear()
    rafQueue = []
    ts = 0
    ctorInFrame = 0
    ctorTotal = 0
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      rafQueue.push(cb)
      return rafQueue.length
    })
    vi.stubGlobal('cancelAnimationFrame', () => {})
    vi.stubGlobal('AudioContext', FakeAudioContext)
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
          queueMicrotask(() => this.onload?.())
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

  async function mount() {
    render(<GameAcornHop storageKey="best:acorn-hop" />)
    await act(async () => {
      await Promise.resolve() // 스프라이트 onload → ready
    })
    frames(1)
  }

  it('연습: 떨어진 뒤 RESULT_DELAY_MS 전에는 결과 창이 없고, 그 뒤에 뜬다. 버튼은 RESULT_ARM_MS 뒤에 눌린다', async () => {
    await mount()
    fireEvent.click(screen.getByRole('button', { name: 'practice' }))
    frames(1)
    hopAndFall()
    expect(screen.queryByTestId('game-over')).toBeNull()
    wait(RESULT_DELAY_MS - 50)
    frames(3)
    expect(screen.queryByTestId('game-over')).toBeNull()
    wait(50)
    const over = screen.getByTestId('game-over')
    expect(over).toHaveTextContent('Fell back to the clouds')
    // 막 뜬 창은 아직 입력을 받지 않는다(연타하던 마지막 탭이 Play again에 꽂히지 않게)
    expect(over.parentElement).toHaveStyle({ pointerEvents: 'none' })
    wait(RESULT_ARM_MS)
    expect(over.parentElement).toHaveStyle({ pointerEvents: 'auto' })
  })

  it('실패 장면 중에 ↻로 다시 시작하면 늦게 뜨는 결과 창이 새 판을 덮지 않는다', async () => {
    await mount()
    fireEvent.click(screen.getByRole('button', { name: 'practice' }))
    frames(1)
    hopAndFall()
    wait(RESULT_DELAY_MS / 2)
    fireEvent.click(screen.getByRole('button', { name: 'Play again' })) // 위 줄 ↻(판이 끝나면 이름이 Play again)
    wait(RESULT_DELAY_MS * 3)
    frames(5)
    expect(screen.queryByTestId('game-over')).toBeNull()
    expect(screen.getByRole('button', { name: 'Start a new run' })).toBeInTheDocument()
    expect(screen.getByTestId('acornhop-ammo')).toHaveAttribute('aria-label', '8 acorns left')
  })

  it('실패 장면 중에 모드를 바꿔도(연습 → 데일리) 늦게 뜨는 창이 없다', async () => {
    await mount()
    fireEvent.click(screen.getByRole('button', { name: 'practice' }))
    frames(1)
    hopAndFall()
    wait(RESULT_DELAY_MS / 2)
    fireEvent.click(screen.getByRole('button', { name: 'daily' }))
    wait(RESULT_DELAY_MS * 3)
    frames(5)
    expect(screen.queryByTestId('game-over')).toBeNull()
    expect(screen.queryByTestId('daily-result-sheet')).toBeNull()
    expect(screen.queryByTestId('acornhop-daily-done')).toBeNull()
  })

  it('데일리: 기록은 바로 남기고, 결과 시트와 판 아래 버튼은 같은 지연 뒤에 뜬다', async () => {
    await mount()
    expect(screen.getByRole('button', { name: 'daily' })).toHaveAttribute('aria-pressed', 'true')
    hopAndFall()
    expect(Object.keys(localStorage).some((k) => k.startsWith('garden:done:') && k.endsWith(':acorn-hop'))).toBe(true)
    wait(RESULT_DELAY_MS - 1)
    expect(screen.queryByTestId('daily-result-sheet')).toBeNull()
    expect(screen.queryByTestId('acornhop-daily-done')).toBeNull()
    wait(1)
    expect(screen.getByTestId('daily-result-sheet')).toBeInTheDocument()
    expect(screen.getByTestId('acornhop-daily-done')).toBeInTheDocument()
  })

  it('오디오: AudioContext는 판을 여는 동안 미리 한 번 만들고, 첫 점프 프레임 안에서는 만들지 않는다', async () => {
    await mount()
    wait(700) // 쉬는 틈(requestIdleCallback이 없으면 setTimeout)
    expect(ctorTotal).toBe(1)
    hopAndFall()
    expect(ctorInFrame).toBe(0)
    expect(ctorTotal).toBe(1)
  })

  it('오디오: 음소거(공용 키)면 미리 만들지도 않는다', async () => {
    localStorage.setItem('minigames:muted', '1')
    await mount()
    wait(700)
    hopAndFall()
    expect(ctorTotal).toBe(0)
  })

  it('D3·D6: 플레이 중에도 Score·Best 알약은 25%로 흐려지지 않고 ≥13px, reduced-motion에서는 진동이 울리지 않는다', async () => {
    const vibrate = vi.fn()
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
    const realMatchMedia = window.matchMedia
    window.matchMedia = ((q: string) => ({
      matches: q.includes('reduce'),
      media: q,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia
    try {
      await mount()
      const scorePill = screen.getByTestId('score').parentElement!
      const pillRow = scorePill.parentElement!
      expect(scorePill.className).not.toMatch(/\btext-xs\b/)
      expect(scorePill.className).toMatch(/text-sm/)
      fireEvent.keyDown(screen.getByTestId('acornhop-board'), { key: 'ArrowRight' })
      frames(5)
      expect(pillRow.className).not.toContain('opacity-25')
      hopAndFall()
      expect(vibrate).not.toHaveBeenCalled()
    } finally {
      window.matchMedia = realMatchMedia
      Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true })
    }
  })
})
