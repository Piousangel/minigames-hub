import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { GameBreakout } from './GameBreakout'
import * as garden from '@/lib/games/breakout/garden'
import * as gameStats from '@/lib/gameStats'

// JSDOM 2D canvas stub
function mockCanvasContext() {
  const ctx = {
    setTransform: vi.fn(),
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    clearRect: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arcTo: vi.fn(),
    arc: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    setLineDash: vi.fn(),
    fillText: vi.fn(),
    measureText: vi.fn((t: string) => ({ width: t.length * 7 })),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  } as unknown as CanvasRenderingContext2D

  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx)
  return ctx
}

describe('GameBreakout — 정원 종이 판 리마스터 컴포넌트 검증', () => {
  let rafQueue: Map<number, FrameRequestCallback>
  let nextRafId: number
  let rafCalls: number
  let cancelCalls: number
  let nowTs: number

  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    mockCanvasContext()

    rafQueue = new Map()
    nextRafId = 1
    rafCalls = 0
    cancelCalls = 0
    nowTs = 1000

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCalls++
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      cancelCalls++
      rafQueue.delete(id)
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  function flushFrames(count: number, stepMs = 16.67) {
    for (let i = 0; i < count; i++) {
      nowTs += stepMs
      const entries = [...rafQueue.entries()]
      rafQueue.clear()
      for (const [, cb] of entries) cb(nowTs)
    }
  }

  it('초기 렌더링: 1행 HUD·인라인 SVG(OS 이모지 0)·기존 best:breakout 쉼표 포맷·idle 시 rAF 0 공회전', () => {
    localStorage.setItem('best:breakout', '12340')
    const { container } = render(<GameBreakout storageKey="best:breakout" />)

    expect(screen.getByTestId('breakout-board')).toBeInTheDocument()
    expect(screen.getByTestId('score')).toHaveTextContent('0')
    expect(screen.getByTestId('best')).toHaveTextContent('12,340')
    expect(screen.getByTestId('stage')).toHaveTextContent('1')
    expect(screen.getByTestId('lives')).toHaveTextContent('3')
    expect(screen.getByTestId('breakout-thumb-rail')).toBeInTheDocument()
    expect(screen.getByTestId('breakout-desktop-card')).toBeInTheDocument()

    // OS 3D 이모지(🔊/🔇/❤️) 0건, 플랫 인라인 SVG 사용
    expect(container.textContent).not.toMatch(/[🔊🔇❤️♥]/u)
    expect(screen.getByTestId('breakout-mute-btn').querySelector('svg')).not.toBeNull()
    expect(screen.getByTestId('breakout-pause-btn').querySelector('svg')).not.toBeNull()
    expect(screen.getByTestId('lives').querySelector('svg')).not.toBeNull()

    // DOM .anim-float 0건
    expect(container.querySelectorAll('.anim-float').length).toBe(0)

    // idle 상태에서는 requestAnimationFrame 0 공회전!
    expect(rafCalls).toBe(0)
    expect(rafQueue.size).toBe(0)
  })

  it('Space 발사 시 rAF가 시작되고, P/Escape/blur/visibilitychange/언마운트 시 rAF가 즉시 정지된다', () => {
    const { unmount } = render(<GameBreakout storageKey="best:breakout" />)

    // 발사 전 A/D·화살표 이동은 rAF를 돌리지 않고 동기 갱신
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    fireEvent.keyDown(window, { key: 'a' })
    fireEvent.keyUp(window, { key: 'ArrowLeft' })
    fireEvent.keyUp(window, { key: 'a' })
    expect(rafCalls).toBe(0)

    // meta/ctrl/alt/repeat 조합 Space는 무시
    fireEvent.keyDown(window, { key: ' ', metaKey: true })
    fireEvent.keyDown(window, { key: ' ', ctrlKey: true })
    fireEvent.keyDown(window, { key: ' ', altKey: true })
    fireEvent.keyDown(window, { key: ' ', repeat: true })
    expect(rafCalls).toBe(0)

    // 정상 Space 발사 → rAF 시작
    fireEvent.keyDown(window, { key: ' ' })
    expect(rafCalls).toBe(1)
    expect(rafQueue.size).toBe(1)

    // P 일시정지 → rAF 취소 + 오버레이 표시
    fireEvent.keyDown(window, { key: 'p' })
    expect(screen.getByTestId('breakout-pause-overlay')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)
    expect(cancelCalls).toBeGreaterThanOrEqual(1)

    // repeat P는 무시
    fireEvent.keyDown(window, { key: 'p', repeat: true })
    expect(screen.getByTestId('breakout-pause-overlay')).toBeInTheDocument()

    // Escape 재개 → rAF 재시작
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('breakout-pause-overlay')).toBeNull()
    expect(rafQueue.size).toBe(1)

    // window blur 시 자동 일시정지
    fireEvent(window, new Event('blur'))
    expect(screen.getByTestId('breakout-pause-overlay')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)

    // Resume 버튼 클릭 후 visibilitychange hidden 시 자동 일시정지
    fireEvent.click(screen.getByTestId('breakout-resume-btn'))
    expect(rafQueue.size).toBe(1)
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    fireEvent(document, new Event('visibilitychange'))
    expect(screen.getByTestId('breakout-pause-overlay')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })

    // 재개 후 언마운트 시 rAF 깔끔히 취소 (0 누수)
    fireEvent.click(screen.getByTestId('breakout-resume-btn'))
    expect(rafQueue.size).toBe(1)
    unmount()
    expect(rafQueue.size).toBe(0)
  })

  it('UX #8: 플레이 중 New 클릭 시 보드 중앙 종이 확인 모달이 열리고, Escape/Keep playing/New run이 정확히 동작한다', () => {
    render(<GameBreakout storageKey="best:breakout" />)

    // 발사하여 mid-run 상태 진입
    fireEvent.keyDown(window, { key: ' ' })
    expect(rafQueue.size).toBe(1)

    // New 클릭 → 즉시 리셋하지 않고 확인 모달 오픈 + rAF 정지 + 캔버스 tabIndex=-1
    fireEvent.click(screen.getByTestId('breakout-new-btn'))
    expect(screen.getByTestId('breakout-new-confirm')).toBeInTheDocument()
    expect(screen.getByText('Start a new run?')).toBeInTheDocument()
    expect(screen.getByTestId('breakout-board')).toHaveAttribute('tabindex', '-1')
    expect(rafQueue.size).toBe(0)

    // Escape로 취소 → 플레이 재개
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('breakout-new-confirm')).toBeNull()
    expect(rafQueue.size).toBe(1)

    // 다시 New → New run 확인 → Stage 1 idle 초기화 + rAF 0
    fireEvent.click(screen.getByTestId('breakout-new-btn'))
    fireEvent.click(screen.getByTestId('breakout-confirm-new'))
    expect(screen.queryByTestId('breakout-new-confirm')).toBeNull()
    expect(screen.getByTestId('score')).toHaveTextContent('0')
    expect(screen.getByTestId('stage')).toHaveTextContent('1')
    expect(screen.getByTestId('lives')).toHaveTextContent('3')
    expect(rafQueue.size).toBe(0)
  })

  it('Game Over + isBest 버그 수정 + 400ms 오버레이 쉴드 + 500ms compat click 가드 + 포커스 버튼 Space 통과', () => {
    localStorage.setItem('best:breakout', '500')
    const recordSpy = vi.spyOn(gameStats, 'recordResult').mockImplementation(() => ({
      plays: 1,
      wins: 0,
      streak: 0,
      bestStreak: 0,
    }))

    // 1프레임 만에 1,200점(신기록!)으로 게임오버가 되도록 stepGarden 모킹
    const stepSpy = vi.spyOn(garden, 'stepGarden').mockImplementationOnce((s) => ({
      ...s,
      score: 1200,
      lives: 0,
      balls: [],
      over: true,
      events: {
        brickHits: [],
        paddleHit: false,
        wallHit: false,
        lostLife: true,
        caughtPowerUp: null,
        stageCleared: null,
        gameOver: true,
      },
    }))

    const { container } = render(<GameBreakout storageKey="best:breakout" />)
    const root = container.querySelector('[data-breakout-root]')!

    // 보드 포인터 탭으로 발사 (lastBoardPointerAtRef 갱신)
    const playZone = container.querySelector('[data-play-zone]')!
    fireEvent.pointerDown(playZone, { clientX: 200, button: 0, pointerType: 'touch', isPrimary: true })
    act(() => {
      flushFrames(1)
    })

    // 실제 신기록(1,200 > 500)이므로 New best! 타이틀·배지·쉼표 포맷 노출 & 게임 루프 즉시 중단
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.getByText('New best!')).toBeInTheDocument()
    expect(screen.getByTestId('breakout-new-best-badge')).toBeInTheDocument()
    expect(screen.getByTestId('breakout-result-summary')).toHaveTextContent('Score: 1,200 · Best: 1,200 · Stage 1')
    expect(recordSpy).toHaveBeenCalledTimes(1)
    expect(recordSpy).toHaveBeenCalledWith('breakout', { won: false })
    // 후속 프레임을 돌려도 게임 물리 루프(stepGarden)가 0회 호출된다
    const callsAfterOver = stepSpy.mock.calls.length
    act(() => {
      flushFrames(3)
    })
    expect(stepSpy.mock.calls.length).toBe(callsAfterOver)

    // 400ms 오버레이 pointer-events-none 쉴드 활성화 확인
    expect(root).toHaveAttribute('data-overlay-guard', 'true')

    // 200ms 시점 포인터 compat click(detail: 1) 차단 확인
    act(() => {
      vi.advanceTimersByTime(200)
    })
    const tryAgainBtn = screen.getByTestId('breakout-try-again-btn')
    fireEvent.click(tryAgainBtn, { detail: 1 })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // 400ms 경과 후 쉴드 해제, 단 500ms 미만이면 포인터 compat click(detail: 1)은 여전히 차단
    act(() => {
      vi.advanceTimersByTime(220) // 총 420ms
    })
    expect(root).not.toHaveAttribute('data-overlay-guard')
    fireEvent.click(tryAgainBtn, { detail: 1 })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // AT/키보드 활성화(detail: 0)는 즉시 통과 & 포커스된 Try again 위 Space도 게임이 삼키지 않음
    tryAgainBtn.focus()
    const spaceEv = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
    tryAgainBtn.dispatchEvent(spaceEv)
    expect(spaceEv.defaultPrevented).toBe(false)

    fireEvent.click(tryAgainBtn, { detail: 0 })
    expect(screen.queryByTestId('game-over')).toBeNull()
    expect(screen.getByTestId('score')).toHaveTextContent('0')

    // 두 번째 판: 신기록 미달(300 < 1,200) → Game over 타이틀(New best! 미노출)
    stepSpy.mockImplementationOnce((s) => ({
      ...s,
      score: 300,
      lives: 0,
      balls: [],
      over: true,
      events: {
        brickHits: [],
        paddleHit: false,
        wallHit: false,
        lostLife: true,
        caughtPowerUp: null,
        stageCleared: null,
        gameOver: true,
      },
    }))
    fireEvent.keyDown(window, { key: ' ' })
    act(() => {
      flushFrames(1)
    })
    expect(screen.getByText('Game over')).toBeInTheDocument()
    expect(screen.queryByTestId('breakout-new-best-badge')).toBeNull()
    expect(screen.getByTestId('breakout-result-summary')).toHaveTextContent('Score: 300 · Best: 1,200 · Stage 1')
    // 패배(Confetti 미렌더) 상태에서는 rAF 자체가 완전히 0 공회전!
    expect(rafQueue.size).toBe(0)
  })

  it('Stage 5 클리어 시 Garden Cleared! 승리 모달이 뜨고 Endless Wave 6으로 이어갈 수 있다', () => {
    const recordSpy = vi.spyOn(gameStats, 'recordResult').mockImplementation(() => ({
      plays: 1,
      wins: 1,
      streak: 1,
      bestStreak: 1,
    }))

    const stepSpy = vi.spyOn(garden, 'stepGarden').mockImplementationOnce((s) => ({
      ...s,
      stage: 5,
      score: 9450,
      maxCombo: 4,
      won: true,
      launched: false,
      events: {
        brickHits: [],
        paddleHit: false,
        wallHit: false,
        lostLife: false,
        caughtPowerUp: null,
        stageCleared: { stage: 5, bonus: 1050, tourCompleted: true },
        gameOver: false,
      },
    }))

    render(<GameBreakout storageKey="best:breakout" />)
    fireEvent.keyDown(window, { key: ' ' })
    act(() => {
      flushFrames(1)
    })

    expect(screen.getByText('Garden Cleared!')).toBeInTheDocument()
    expect(screen.getByTestId('breakout-win-badge')).toHaveTextContent('All 5 Stages Cleared')
    expect(screen.getByTestId('breakout-new-best-badge')).toHaveTextContent('New best!')
    expect(screen.getByTestId('breakout-result-summary')).toHaveTextContent('Score: 9,450 · Best: 9,450 · Max ×4')
    expect(recordSpy).toHaveBeenCalledTimes(1)
    expect(recordSpy).toHaveBeenCalledWith('breakout', { won: true })
    const callsAfterWin = stepSpy.mock.calls.length
    act(() => {
      flushFrames(3)
    })
    expect(stepSpy.mock.calls.length).toBe(callsAfterWin)

    // 500ms 이후 Endless Wave 6 진입
    act(() => {
      vi.advanceTimersByTime(550)
    })
    fireEvent.click(screen.getByTestId('breakout-endless-btn'), { detail: 1 })
    expect(screen.queryByTestId('game-over')).toBeNull()
    expect(screen.getByTestId('stage')).toHaveTextContent('6')
    expect(screen.getByTestId('score')).toHaveTextContent('9,450')
  })
})
