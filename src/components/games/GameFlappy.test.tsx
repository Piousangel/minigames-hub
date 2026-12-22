import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { GameFlappy } from './GameFlappy'
import * as garden from '@/lib/games/flappy/garden'

function mockCanvasContext() {
  const ctx = {
    setTransform: vi.fn(),
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    clearRect: vi.fn(),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arcTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    measureText: vi.fn((t: string) => ({ width: t.length * 10 })),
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

describe('GameFlappy — 정원 하늘 종이 판 리마스터 컴포넌트 검증', () => {
  let rafQueue: Map<number, FrameRequestCallback>
  let nextRafId: number
  let rafCalls: number
  let cancelCalls: number
  let nowTs: number
  let reducedMotionMatches: boolean

  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    mockCanvasContext()

    rafQueue = new Map()
    nextRafId = 1
    rafCalls = 0
    cancelCalls = 0
    nowTs = 1000
    reducedMotionMatches = false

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
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reducedMotionMatches : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  function flushFrames(count: number, stepMs = 16.67) {
    for (let i = 0; i < count; i++) {
      nowTs += stepMs
      const entries = [...rafQueue.entries()]
      rafQueue.clear()
      act(() => {
        for (const [, cb] of entries) cb(nowTs)
      })
    }
  }

  it('초기 렌더링: 1행 HUD·인라인 SVG(OS 이모지 0)·ready 0-스핀 rAF·.anim-float 0건', () => {
    localStorage.setItem('best:flappy', '12')
    const { container } = render(<GameFlappy storageKey="best:flappy" />)

    expect(screen.getByTestId('flappy-board')).toBeInTheDocument()
    expect(screen.getByTestId('gate-ready')).toBeInTheDocument()
    expect(screen.getByTestId('score')).toHaveTextContent('0')
    expect(screen.getByTestId('best')).toHaveTextContent('12')
    expect(screen.getByTestId('flappy-hud-medal')).toBeInTheDocument()

    // OS 이모지 0건, 플랫 인라인 SVG 사용
    expect(container.textContent).not.toMatch(/[⏸️🔊🔇👆🏆🎉🥉🥈🥇💎▶]/u)
    expect(screen.getByTestId('flappy-mute-btn').querySelector('svg')).not.toBeNull()
    expect(screen.getByTestId('flappy-pause-btn').querySelector('svg')).not.toBeNull()
    expect(screen.getByTestId('flappy-hud-medal').querySelector('svg')).not.toBeNull()

    // .anim-float 0건
    expect(container.querySelectorAll('.anim-float').length).toBe(0)

    // ready 상태 rAF 0-스핀!
    expect(rafCalls).toBe(0)
    expect(rafQueue.size).toBe(0)
  })

  it('M1 회귀 방지: 캔버스 포커스 링이 overflow-hidden 안쪽 이중 inset 헤일로·음수 outline-offset으로 잘리지 않는다', () => {
    const { container } = render(<GameFlappy storageKey="best:flappy" />)
    const canvas = screen.getByTestId('flappy-board')
    const focusRing = screen.getByTestId('flappy-canvas-focus-ring')
    const stage = canvas.parentElement as HTMLElement
    const styleText = container.querySelector('style')?.textContent ?? ''

    // 캔버스는 외부 outline(.fl-focus) 대신 내부 .fl-canvas-focus 사용
    expect(canvas.className).toContain('fl-canvas-focus')
    expect(canvas.className).not.toContain('fl-focus')

    // overflow-hidden 부모(.fl-board-stage) 안쪽에 pointer-events-none 이중 inset 포커스 레이어 존재
    expect(stage.className).toContain('fl-board-stage')
    expect(stage.contains(focusRing)).toBe(true)
    expect(focusRing.className).toContain('pointer-events-none')
    expect(focusRing.className).toContain('fl-canvas-focus-ring')

    // 스타일에 음수 outline-offset과 밝음+어두움 이중 inset box-shadow 정의
    expect(styleText).toMatch(/\.fl-canvas-focus:focus-visible\s*\{[^}]*outline-offset:\s*-\d+px/)
    expect(styleText).toMatch(
      /\.fl-board-stage:has\(canvas:focus-visible\)\s+\.fl-canvas-focus-ring\s*\{[^}]*inset 0 0 0 3px[^}]*inset 0 0 0 6px/,
    )
  })

  it('Ctrl/Meta/Alt/IME/repeat 및 입력창 포커스 키는 절대 무시하고, 정상 1탭/Space로 즉시 이륙한다', () => {
    const { container } = render(<GameFlappy storageKey="best:flappy" />)

    // 수정자·IME·repeat 키 모두 무시 (rAF 0)
    fireEvent.keyDown(window, { key: ' ', ctrlKey: true })
    fireEvent.keyDown(window, { key: ' ', metaKey: true })
    fireEvent.keyDown(window, { key: ' ', altKey: true })
    fireEvent.keyDown(window, { key: ' ', repeat: true })
    fireEvent.keyDown(window, { key: 'ArrowUp', ctrlKey: true })
    fireEvent.keyDown(window, { key: ' ', isComposing: true })
    expect(rafCalls).toBe(0)
    expect(screen.getByTestId('gate-ready')).toBeInTheDocument()

    // 입력창 포커스 중 전역 키 차단
    const input = document.createElement('input')
    container.appendChild(input)
    fireEvent.keyDown(input, { key: ' ' })
    fireEvent.keyDown(input, { key: 'ArrowUp' })
    expect(rafCalls).toBe(0)
    input.remove()

    // 정상 Space 1회 → 즉시 이륙 + rAF 시작
    fireEvent.keyDown(window, { key: ' ' })
    expect(screen.queryByTestId('gate-ready')).not.toBeInTheDocument()
    expect(rafCalls).toBe(1)
    expect(rafQueue.size).toBe(1)
  })

  it('P/Escape/blur/visibilitychange 일시정지 시 rAF가 즉시 정지되고, 재개 후 언마운트 시 0 누수다', () => {
    const { unmount } = render(<GameFlappy storageKey="best:flappy" />)
    const playZone = document.querySelector('[data-play-zone]') as HTMLElement
    expect(playZone).not.toBeNull()

    // 1-tap 이륙
    fireEvent.pointerDown(playZone)
    expect(rafQueue.size).toBe(1)

    // P 일시정지 → rAF 정지 + gate-paused
    fireEvent.keyDown(window, { key: 'p' })
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)
    expect(cancelCalls).toBeGreaterThanOrEqual(1)

    // repeat P는 무시
    fireEvent.keyDown(window, { key: 'p', repeat: true })
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()

    // Escape 재개 → rAF 재시작
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('gate-paused')).not.toBeInTheDocument()
    expect(rafQueue.size).toBe(1)

    // window blur → 자동 일시정지 + rAF 0
    fireEvent(window, new Event('blur'))
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)

    // Resume → visibilitychange hidden 시 자동 일시정지 + rAF 0
    fireEvent.click(screen.getByTestId('flappy-resume-btn'))
    expect(rafQueue.size).toBe(1)
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    fireEvent(document, new Event('visibilitychange'))
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })

    // 재개 후 언마운트 → rAF 취소
    fireEvent.click(screen.getByTestId('flappy-resume-btn'))
    expect(rafQueue.size).toBe(1)
    unmount()
    expect(rafQueue.size).toBe(0)
  })

  it('충돌 후 over 상태 0-스핀 rAF · 400ms 쉴드(50ms 차단 / 450ms 통과) · AT(detail 0) 통과 · 1탭 재시작', () => {
    const { container } = render(<GameFlappy storageKey="best:flappy" />)

    // Space로 이륙 (board pointer 미사용 상태 → 400ms 쉴드 정밀 검증)
    fireEvent.keyDown(window, { key: ' ' })
    expect(rafQueue.size).toBe(1)

    // 중력 낙하로 지면 충돌까지 진행
    flushFrames(90)
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    // over 상태 즉시 rAF 0-스핀!
    expect(rafQueue.size).toBe(0)

    const root = container.querySelector('[data-flappy-root]') as HTMLElement
    expect(root.getAttribute('data-overlay-guard')).toBe('true')

    const playAgain = screen.getByTestId('flappy-play-again-btn')

    // 50ms 경과: 400ms 쉴드 중 포인터 클릭(detail: 1) 차단!
    act(() => {
      vi.advanceTimersByTime(50)
    })
    fireEvent.click(playAgain, { detail: 1 })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(root.getAttribute('data-overlay-guard')).toBe('true')

    // 450ms 경과: 쉴드 해제 + 포인터 클릭 통과 → 즉시 ready 복귀(0-스핀)!
    act(() => {
      vi.advanceTimersByTime(400)
    })
    expect(root.getAttribute('data-overlay-guard')).toBeNull()
    fireEvent.click(playAgain, { detail: 1 })
    expect(screen.queryByTestId('game-over')).not.toBeInTheDocument()
    expect(screen.getByTestId('gate-ready')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)

    // 다시 충돌 후 키보드/AT 클릭(detail: 0)은 즉시 통과
    fireEvent.keyDown(window, { key: ' ' })
    flushFrames(90)
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('flappy-play-again-btn'), { detail: 0 })
    expect(screen.queryByTestId('game-over')).not.toBeInTheDocument()
    expect(screen.getByTestId('gate-ready')).toBeInTheDocument()
  })

  it('메달 티어 배지(Bronze 5+) · New best! 배지 · prefers-reduced-motion 쉐이크/파티클 억제', () => {
    reducedMotionMatches = true
    const stepSpy = vi.spyOn(garden, 'stepGardenFlappy')
    stepSpy
      .mockImplementationOnce((state) => ({
        ...state,
        score: 5,
        events: { scored: true, crashed: false, flapped: true },
      }))
      .mockImplementationOnce((state) => ({
        ...state,
        score: 5,
        over: true,
        events: { scored: false, crashed: true, flapped: false },
      }))

    const { container } = render(<GameFlappy storageKey="best:flappy" />)
    fireEvent.keyDown(window, { key: ' ' })
    flushFrames(2)

    expect(stepSpy).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ reducedMotion: true }),
      expect.any(Function),
    )
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.getByTestId('flappy-medal-badge')).toHaveTextContent('Bronze Medal')
    expect(screen.getByTestId('flappy-new-best-badge')).toHaveTextContent('New best!')
    expect(screen.getByTestId('flappy-result-summary')).toHaveTextContent('Score: 5 · Best: 5 · 10 to Silver')
    expect(localStorage.getItem('best:flappy')).toBe('5')
    // reduced-motion 시 충돌 쉐이크 클래스 미적용, 축하 꽃잎 장식은 모달 내부에 정적(CSS animation: none) 렌더링 + 0-스핀 rAF
    expect(container.querySelector('.fl-shake-once')).toBeNull()
    expect(screen.getByTestId('flappy-celebration')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)
    const styleText = container.querySelector('style')?.textContent ?? ''
    expect(styleText).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*\.fl-celebration-piece[\s\S]*animation:\s*none\s*!important/)
  })

  it('사후 블라인드 회귀 방지: HUD NEXT 메달 아이콘 색상이 브론즈→실버→골드→플래티넘으로 정확히 전환되고 모바일 등급 약어(BRZ/SLV/GLD/PLT)를 표기한다', () => {
    const stepSpy = vi.spyOn(garden, 'stepGardenFlappy')
    stepSpy
      .mockImplementationOnce((state) => ({
        ...state,
        score: 5,
        events: { scored: true, crashed: false, flapped: true },
      }))
      .mockImplementationOnce((state) => ({
        ...state,
        score: 15,
        events: { scored: true, crashed: false, flapped: false },
      }))
      .mockImplementationOnce((state) => ({
        ...state,
        score: 30,
        events: { scored: true, crashed: false, flapped: false },
      }))
      .mockImplementationOnce((state) => ({
        ...state,
        score: 50,
        events: { scored: true, crashed: false, flapped: false },
      }))

    render(<GameFlappy storageKey="best:flappy" />)
    const hudMedal = () => screen.getByTestId('flappy-hud-medal')
    const iconSvg = () => hudMedal().querySelector('svg') as SVGSVGElement

    // 0점: 다음 목표 Bronze (5)
    expect(hudMedal()).toHaveAttribute('data-medal-tier', 'bronze')
    expect(hudMedal()).toHaveTextContent('BRZ 5')
    expect(iconSvg()).toHaveAttribute('data-icon-color', garden.FLAPPY_COLORS.medalBronzeIcon)
    expect(iconSvg().querySelector('circle')).toHaveAttribute('fill', garden.FLAPPY_COLORS.medalBronzeIcon)

    // 모바일 첫 화면 중복 탭 문구 없음 (하단 힌트가 'Tap anywhere to flap' 중복 노출 안 함)
    expect(screen.getByTestId('flappy-hint')).not.toHaveTextContent(/Tap anywhere to flap/i)

    fireEvent.keyDown(window, { key: ' ' })

    // 5점: Bronze 획득 → 다음 목표 Silver (15) — 아이콘이 실버 색으로 정확히 전환!
    flushFrames(1)
    expect(hudMedal()).toHaveAttribute('data-medal-tier', 'silver')
    expect(hudMedal()).toHaveTextContent('SLV 15')
    expect(hudMedal()).toHaveAttribute('aria-label', 'Next medal: Silver at 15')
    expect(iconSvg()).toHaveAttribute('data-icon-color', garden.FLAPPY_COLORS.medalSilverIcon)
    expect(iconSvg().querySelector('circle')).toHaveAttribute('fill', garden.FLAPPY_COLORS.medalSilverIcon)

    // 15점: Silver 획득 → 다음 목표 Gold (30) — 아이콘이 골드 색으로 전환!
    flushFrames(1)
    expect(hudMedal()).toHaveAttribute('data-medal-tier', 'gold')
    expect(hudMedal()).toHaveTextContent('GLD 30')
    expect(iconSvg()).toHaveAttribute('data-icon-color', garden.FLAPPY_COLORS.medalGoldIcon)
    expect(iconSvg().querySelector('circle')).toHaveAttribute('fill', garden.FLAPPY_COLORS.medalGoldIcon)

    // 30점: Gold 획득 → 다음 목표 Platinum (50) — 아이콘이 플래티넘 색으로 전환!
    flushFrames(1)
    expect(hudMedal()).toHaveAttribute('data-medal-tier', 'platinum')
    expect(hudMedal()).toHaveTextContent('PLT 50')
    expect(iconSvg()).toHaveAttribute('data-icon-color', garden.FLAPPY_COLORS.medalPlatinumIcon)
    expect(iconSvg().querySelector('circle')).toHaveAttribute('fill', garden.FLAPPY_COLORS.medalPlatinumIcon)

    // 50점: Platinum 달성 → MAX 상태 유지
    flushFrames(1)
    expect(hudMedal()).toHaveAttribute('data-medal-tier', 'platinum')
    expect(hudMedal()).toHaveTextContent('PLT')
    expect(iconSvg()).toHaveAttribute('data-icon-color', garden.FLAPPY_COLORS.medalPlatinumIcon)
  })

  it('점수 0(신기록·메달 없음) 게임오버에서는 축하 꽃잎 장식을 표시하지 않고 0-스핀 rAF를 유지한다', () => {
    localStorage.setItem('best:flappy', '10')
    render(<GameFlappy storageKey="best:flappy" />)
    fireEvent.keyDown(window, { key: ' ' })
    flushFrames(90)

    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.queryByTestId('flappy-celebration')).not.toBeInTheDocument()
    expect(rafQueue.size).toBe(0)
  })
})
