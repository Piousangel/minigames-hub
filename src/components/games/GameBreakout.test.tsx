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
    strokeText: vi.fn(),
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
    const stage1Total = garden.buildStageBricks(1).length
    expect(screen.getByTestId('breakout-mobile-status')).toBeInTheDocument()
    expect(screen.getByTestId('breakout-mobile-progress-label')).toHaveTextContent(
      `Stage 1 · ${stage1Total}/${stage1Total}`,
    )
    expect(screen.getByTestId('breakout-mobile-progress-bar')).toHaveAttribute('role', 'progressbar')
    expect(screen.getByTestId('breakout-mobile-legend-wide')).toHaveTextContent('WWide')
    expect(screen.getByTestId('breakout-mobile-legend-slow')).toHaveTextContent('SSlow')
    expect(screen.getByTestId('breakout-mobile-legend-multi')).toHaveTextContent('MMulti')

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

    // 신기록(1,200 > 500)이더라도 패배 헤드라인은 항상 "Game Over" 고정, "New best!"는 보조 배지로 분리!
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.getByTestId('game-over')).toHaveAttribute('aria-label', 'Game Over')
    expect(screen.getByText('Game Over')).toBeInTheDocument()
    expect(screen.getByTestId('breakout-new-best-badge')).toHaveTextContent('New best!')
    expect(screen.getByTestId('breakout-result-summary')).toHaveTextContent('Score: 1,200 · Best: 1,200 · Stage 1')
    expect(recordSpy).toHaveBeenCalledTimes(1)
    expect(recordSpy).toHaveBeenCalledWith('breakout', { won: false })
    // 패배 상태에서는 신기록이더라도 승리 컨페티 없이 rAF 0 공회전!
    expect(rafQueue.size).toBe(0)
    // Game Over 오버레이 노출 중 모바일 슬라이드 레일 명확히 비활성 디밍
    const railOnOver = screen.getByTestId('breakout-thumb-rail')
    expect(railOnOver).toHaveAttribute('aria-hidden', 'true')
    expect(railOnOver).toHaveAttribute('data-disabled', 'true')
    expect(railOnOver.className).toContain('opacity-40')
    expect(railOnOver.className).toContain('pointer-events-none')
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

    // 두 번째 판: 신기록 미달(300 < 1,200) → Game Over 타이틀 고정 + New best 배지 미노출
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
    expect(screen.getByText('Game Over')).toBeInTheDocument()
    expect(screen.queryByTestId('breakout-new-best-badge')).toBeNull()
    expect(screen.getByTestId('breakout-result-summary')).toHaveTextContent('Score: 300 · Best: 1,200 · Stage 1')
    // 패배(Confetti 미렌더) 상태에서는 rAF 자체가 완전히 0 공회전!
    expect(rafQueue.size).toBe(0)
  })

  it('모바일 슬라이드 레일: 드래그 시작 또는 중앙 이탈 시 SLIDE/PADDLE 라벨 페이드아웃(opacity-0) + Victory 종료 시 레일 디밍', () => {
    render(<GameBreakout storageKey="best:breakout" />)
    const rail = screen.getByTestId('breakout-thumb-rail')
    const leftLabel = screen.getByTestId('breakout-rail-label-left')
    const rightLabel = screen.getByTestId('breakout-rail-label-right')

    // 초기 중앙 정지 상태: 라벨 선명 표시, 레일 활성
    expect(leftLabel).toHaveAttribute('data-hidden', 'false')
    expect(rightLabel).toHaveAttribute('data-hidden', 'false')
    expect(leftLabel.className).toContain('opacity-100')
    expect(rail).not.toHaveAttribute('data-disabled')
    expect(rail.className).not.toContain('opacity-40')

    // 레일 포인터 드래그 시작 → 라벨 즉시 페이드아웃(opacity-0)
    vi.spyOn(rail, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 320,
      bottom: 40,
      width: 320,
      height: 40,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })
    fireEvent.pointerDown(rail, { clientX: 160, button: 0, pointerType: 'touch', isPrimary: true })
    expect(leftLabel).toHaveAttribute('data-hidden', 'true')
    expect(rightLabel).toHaveAttribute('data-hidden', 'true')
    expect(leftLabel.className).toContain('opacity-0')
    expect(rightLabel.className).toContain('opacity-0')

    // 왼쪽으로 슬라이드 후 손 뗌 → 노브가 중앙을 벗어난 상태이므로 라벨 계속 숨김(S/E 조각 0건)
    fireEvent.pointerMove(rail, { clientX: 30, button: 0, pointerType: 'touch', isPrimary: true })
    fireEvent.pointerUp(rail, { clientX: 30, button: 0, pointerType: 'touch', isPrimary: true })
    expect(leftLabel).toHaveAttribute('data-hidden', 'true')
    expect(leftLabel.className).toContain('opacity-0')

    // 중앙으로 복귀하면 라벨 재노출
    fireEvent.pointerDown(rail, { clientX: 160, button: 0, pointerType: 'touch', isPrimary: true })
    fireEvent.pointerUp(rail, { clientX: 160, button: 0, pointerType: 'touch', isPrimary: true })
    expect(leftLabel).toHaveAttribute('data-hidden', 'false')
    expect(leftLabel.className).toContain('opacity-100')
  })

  it('우측 벽 인접 4연속 동시 브릭 타격 시 팝업은 최대 3개로 제한되고 모든 텍스트 X 좌표가 우측 벽 안쪽으로 클램핑된다', () => {
    const ctx = mockCanvasContext()
    vi.spyOn(garden, 'stepGarden').mockImplementationOnce((s) => ({
      ...s,
      score: 480,
      comboCount: 4,
      maxCombo: 3,
      events: {
        brickHits: [
          { x: 472, y: 80, row: 0, points: 60, combo: 1, multiplier: 1, crackedOnly: false },
          { x: 474, y: 82, row: 0, points: 120, combo: 2, multiplier: 2, crackedOnly: false },
          { x: 476, y: 84, row: 0, points: 120, combo: 3, multiplier: 2, crackedOnly: false },
          { x: 478, y: 86, row: 0, points: 180, combo: 4, multiplier: 3, crackedOnly: false },
        ],
        paddleHit: false,
        wallHit: false,
        lostLife: false,
        caughtPowerUp: null,
        stageCleared: null,
        gameOver: false,
      },
    }))

    render(<GameBreakout storageKey="best:breakout" />)
    fireEvent.keyDown(window, { key: ' ' })
    const fillTextSpy = ctx.fillText as unknown as ReturnType<typeof vi.fn>
    fillTextSpy.mockClear()

    act(() => {
      flushFrames(1)
    })

    // 4건 타격 중 가장 오래된 '+60'은 드롭되어 3개 팝업('+120', '+120', '+180')만 렌더된다
    const scoreCalls = fillTextSpy.mock.calls.filter(([text]) => typeof text === 'string' && text.startsWith('+'))
    expect(scoreCalls.length).toBe(garden.MAX_CANVAS_POPUPS)
    expect(scoreCalls.map(([t]) => t)).toEqual(['+120', '+120', '+180'])

    // 모든 팝업 텍스트 우측 끝이 FIELD_W - ARENA_WALL_INSET - POPUP_SAFE_MARGIN 안쪽에 위치
    for (const [text, x] of scoreCalls) {
      const approxW = String(text).length * 7
      expect(x).toBeGreaterThanOrEqual(garden.ARENA_WALL_INSET + garden.POPUP_SAFE_MARGIN)
      expect(x + approxW).toBeLessThanOrEqual(480 - garden.ARENA_WALL_INSET - garden.POPUP_SAFE_MARGIN)
    }

    // 3개 팝업의 Y 좌표가 서로 최소 간격 이상 분리(중첩 0건)
    const ys = scoreCalls.map(([, , y]) => Number(y)).sort((a, b) => a - b)
    for (let i = 0; i < ys.length - 1; i++) {
      expect(ys[i + 1] - ys[i]).toBeGreaterThanOrEqual(19 + garden.POPUP_SLOT_MIN_GAP - 0.1)
    }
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
    // Victory 오버레이 노출 중 모바일 슬라이드 레일 명확히 비활성 디밍
    const railOnWin = screen.getByTestId('breakout-thumb-rail')
    expect(railOnWin).toHaveAttribute('aria-hidden', 'true')
    expect(railOnWin).toHaveAttribute('data-disabled', 'true')
    expect(railOnWin.className).toContain('opacity-40')
    expect(railOnWin.className).toContain('pointer-events-none')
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
