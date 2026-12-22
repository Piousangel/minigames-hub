import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { GameTowerStack } from './GameTowerStack'
import { OVERLAY_SHIELD_MS } from '@/lib/games/towerstack/garden'
import * as hitMod from '@/lib/hit'

vi.mock('@/components/GameNav', () => ({
  useGameNav: () => ({
    slug: 'tower-stack',
    nextSlug: 'flappy',
    nextTitle: 'Flappy',
    runCount: 1,
  }),
}))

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
    ellipse: vi.fn(),
    closePath: vi.fn(),
    clip: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    setLineDash: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    fillText: vi.fn(),
    measureText: vi.fn((t: string) => ({ width: t.length * 7 })),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  } as unknown as CanvasRenderingContext2D

  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx)
  return ctx
}

describe('GameTowerStack — Garden Sky Pagoda 리마스터 컴포넌트 검증', () => {
  let rafQueue: Map<number, FrameRequestCallback>
  let nextRafId: number
  let rafCalls: number
  let nowTs: number
  let reducedMotionMatches: boolean

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'))
    localStorage.clear()
    mockCanvasContext()
    vi.spyOn(hitMod, 'sendHit').mockImplementation(() => {})

    rafQueue = new Map()
    nextRafId = 1
    rafCalls = 0
    nowTs = 1000
    reducedMotionMatches = false

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCalls++
      const id = nextRafId++
      rafQueue.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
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

  it('초기 로드: ready 0-스핀 rAF, 3자리 Best(120) 유지, OS 이모지 0건, 전체 PlayZone 0% 데드존', () => {
    localStorage.setItem('best:tower-stack', '120')
    const { container } = render(<GameTowerStack storageKey="best:tower-stack" />)

    expect(screen.getByTestId('stack-board')).toBeInTheDocument()
    expect(screen.getByTestId('gate-ready')).toBeInTheDocument()
    expect(screen.getByTestId('score')).toHaveTextContent('0')
    expect(screen.getByTestId('best')).toHaveTextContent('120')
    expect(screen.getByTestId('tower-combo-pill')).toBeInTheDocument()
    expect(screen.getByTestId('tower-combo-pill')).toHaveTextContent(/Streak/i)

    // CSS uses solid disabled border (no border-dashed), single focus-visible ring, M1 cozy high-contrast overrides & M2 overlay-support >=44px
    const styleText = container.querySelector('style')?.textContent ?? ''
    expect(styleText).toContain('border-style: solid')
    expect(styleText).not.toContain('border-dashed')
    expect(styleText).not.toContain('border-style: dashed')
    expect(styleText).toContain('box-shadow: none')
    expect(styleText).toContain('[data-testid="overlay-rank"]')
    expect(styleText).toContain('[data-testid="overlay-submit-rename"]:hover')
    expect(styleText).toContain('.text-garden-danger-text')
    expect(styleText).toContain('[data-testid="overlay-submit-done"]')
    expect(styleText).toContain('[data-testid="overlay-support"]')

    // Ready 상태는 0-스핀 rAF
    expect(rafCalls).toBe(0)
    expect(rafQueue.size).toBe(0)

    // OS 래스터 이모지 0건, 인라인 SVG 사용
    expect(container.textContent).not.toMatch(/[🔊🔇☝️🏆🎉🗼]/u)
    expect(screen.getByTestId('tower-mute-btn').querySelector('svg')).not.toBeNull()
    expect(screen.getByTestId('tower-pause-btn').querySelector('svg')).not.toBeNull()

    // PlayZone top=0% bottom=0% (0% 데드존) & touch-action: manipulation
    const pz = container.querySelector('[data-play-zone]') as HTMLElement
    expect(pz).not.toBeNull()
    expect(pz.style.top).toBe('0%')
    expect(pz.style.bottom).toBe('0%')
    expect(pz.style.touchAction).toBe('manipulation')

    // 모바일 카피에 Space/click 누수 0건
    const mobileSpans = [...container.querySelectorAll('.sm\\:hidden')].map((el) => el.textContent ?? '')
    for (const txt of mobileSpans) {
      expect(txt).not.toMatch(/Space|click/i)
    }
  })

  it('첫 탭으로 시작, 정상 드롭 시 점수/베스트 저장 및 인라인 온보딩 즉시 소멸', () => {
    const { container } = render(<GameTowerStack storageKey="best:tower-stack" />)
    const pz = container.querySelector('[data-play-zone]') as HTMLElement

    // 1st tap: ready -> playing (activates touch-action: none scroll lock during play)
    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })
    expect(screen.queryByTestId('gate-ready')).toBeNull()
    expect(screen.getByTestId('tower-drop-cue')).toBeInTheDocument()
    expect(pz.style.touchAction).toBe('none')
    expect(screen.getByTestId('stack-board').style.touchAction).toBe('none')
    expect(rafQueue.size).toBe(1)

    // Advance ~43 frames so moving block slides from x=0 to x≈95 (aligned with centered base [95, 225])
    flushFrames(43)
    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })

    expect(screen.getByTestId('score')).toHaveTextContent('1')
    expect(screen.getByTestId('best')).toHaveTextContent('1')
    expect(localStorage.getItem('best:tower-stack')).toBe('1')
    expect(screen.queryByTestId('tower-drop-cue')).toBeNull()
  })

  it('게임오버 450ms 쉴드(즉시 클릭·compat-click 차단), 포커스 Stack again Enter/Space 재시작, rAF 0fps 정지, 이중 CTA 제거', () => {
    const { container } = render(<GameTowerStack storageKey="best:tower-stack" />)
    const pz = container.querySelector('[data-play-zone]') as HTMLElement

    // Start game
    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })
    // Move just 1 frame (x≈2.2, base is [95, 225], width 130 -> Wait: 2.2+130=132.2 overlaps 95!
    // Let's slice first or move to far right after narrower block, OR drop immediately after 1st slice!)
    // Actually: at score 0 base=[95, 225] (width 130), moving block width 130 ALWAYS overlaps base when x in (0, 225).
    // Let's make a small overlap first (at x=0 -> overlap=[95, 130], width=35!), then next moving block spawns at right x=285 -> drop immediately = miss!
    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })
    expect(screen.getByTestId('score')).toHaveTextContent('1')
    // Next moving block is at right wall (x = 320 - 35 = 285), far right of [95, 130] -> instant miss!
    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })

    // Game over shown
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(container.querySelector('[data-tower-root]')?.getAttribute('data-overlay-guard')).toBe('true')
    // Top New button stays seated as visible disabled slot during game over (zero HUD shift & zero dual active CTA)
    const topNew = screen.getByTestId('tower-new-btn') as HTMLButtonElement
    expect(topNew.disabled).toBe(true)
    expect(topNew.className).not.toContain('invisible')
    // Scroll lock releases when game ends
    expect(pz.style.touchAction).toBe('manipulation')
    // New-best game over ALSO defaults to folded leaderboard submit form with expandable toggle
    expect(screen.queryByTestId('overlay-submit-form')).toBeNull()
    expect(screen.getByTestId('tower-toggle-submit')).toHaveAttribute('aria-expanded', 'false')

    // Storage stats recorded via recordFinish
    const stats = JSON.parse(localStorage.getItem('stats:tower-stack') || '{}')
    expect(stats.plays).toBe(1)
    expect(stats.wins).toBe(0)

    // Immediate compat click / pointer click inside 450ms shield MUST NOT dismiss game over
    const playAgain = screen.getByTestId('tower-play-again-btn')
    fireEvent.click(playAgain, { detail: 1 })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // Early Space inside 450ms shield MUST NOT restart
    fireEvent.keyDown(window, { key: ' ' })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // Flush frames until gameover slivers + recap zoom settle -> rAF MUST completely stop (0fps)
    flushFrames(120)
    expect(rafQueue.size).toBe(0)

    // Advance past 450ms shield
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 60)
    })
    expect(container.querySelector('[data-tower-root]')?.getAttribute('data-overlay-guard')).toBeNull()

    // Modifier + Space and repeat MUST NOT trigger restart
    fireEvent.keyDown(window, { key: ' ', ctrlKey: true })
    fireEvent.keyDown(window, { key: ' ', metaKey: true })
    fireEvent.keyDown(window, { key: ' ', altKey: true })
    fireEvent.keyDown(window, { key: ' ', repeat: true })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // Focused Stack again button: keydown Enter/Space is NOT prevented by global listener, native click restarts!
    playAgain.focus()
    const kd = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    playAgain.dispatchEvent(kd)
    expect(kd.defaultPrevented).toBe(false)
    fireEvent.click(playAgain, { detail: 0 })
    expect(screen.queryByTestId('game-over')).toBeNull()
    expect(screen.getByTestId('gate-ready')).toBeInTheDocument()
    expect(screen.getByTestId('score')).toHaveTextContent('0')
  })

  it('비신기록 게임오버 시 리더보드 제출 폼을 기본 접기하고 토글 버튼으로 펼칠 수 있다', () => {
    localStorage.setItem('best:tower-stack', '50')
    const { container } = render(<GameTowerStack storageKey="best:tower-stack" />)
    const pz = container.querySelector('[data-play-zone]') as HTMLElement

    // Start, score 1 (width 35), then miss
    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })
    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })
    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })

    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    // Low-height (<10F) non-new-best run uses contextual 'Run complete' title instead of 'Pagoda complete'
    expect(screen.getByTestId('game-over')).toHaveAttribute('aria-label', 'Run complete')
    // Leaderboard form is folded by default on non-new-best run
    expect(screen.queryByTestId('overlay-submit-form')).toBeNull()
    const toggle = screen.getByTestId('tower-toggle-submit')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByTestId('overlay-submit-form')).toBeInTheDocument()
  })

  it('신기록 게임오버에서도 리더보드 폼을 기본 접힘으로 표시하고 토글 탭으로 즉시 전개한다', () => {
    const { container } = render(<GameTowerStack storageKey="best:tower-stack" />)
    const pz = container.querySelector('[data-play-zone]') as HTMLElement

    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })
    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })
    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })

    expect(screen.getByTestId('game-over')).toHaveAttribute('aria-label', 'New best!')
    expect(screen.queryByTestId('overlay-submit-form')).toBeNull()
    const toggle = screen.getByTestId('tower-toggle-submit')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveTextContent('Submit best to leaderboard')

    fireEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByTestId('overlay-submit-form')).toBeInTheDocument()
  })

  it('UX #8: 플레이 중(height>=1) New 클릭 시 인라인 2단계 확인 모달 표시·포커스 가드·Cancel/Restart 동작', () => {
    const { container } = render(<GameTowerStack storageKey="best:tower-stack" />)
    const pz = container.querySelector('[data-play-zone]') as HTMLElement

    // Start & score 1
    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })
    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })
    expect(screen.getByTestId('score')).toHaveTextContent('1')

    // Click New with pointer (detail=1) -> opens dialog, blurs focus, disables outside New button (L1), stops rAF
    const newBtn = screen.getByTestId('tower-new-btn') as HTMLButtonElement
    fireEvent.click(newBtn, { detail: 1 })
    const dialog = screen.getByTestId('tower-confirm-reset')
    expect(dialog).toHaveAttribute('role', 'dialog')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    expect(dialog).toHaveAttribute('aria-label', 'Restart pagoda?')
    expect(newBtn.disabled).toBe(true)
    expect(rafQueue.size).toBe(0)

    // Cancel resumes playing and re-enables New button
    fireEvent.click(screen.getByTestId('tower-confirm-cancel'))
    expect(screen.queryByTestId('tower-confirm-reset')).toBeNull()
    expect(newBtn.disabled).toBe(false)
    expect(rafQueue.size).toBe(1)

    // Keyboard activation (detail=0) focuses Cancel cleanly
    fireEvent.click(newBtn, { detail: 0 })
    expect(document.activeElement).toBe(screen.getByTestId('tower-confirm-cancel'))

    // Confirm button label is "Restart" (no question mark) & Escape restores focus to trigger
    const okBtn = screen.getByTestId('tower-confirm-ok')
    expect(okBtn).toHaveTextContent(/^Restart$/)

    // Tab focus trap inside confirm dialog wraps Cancel <-> Restart
    const cancelBtn = screen.getByTestId('tower-confirm-cancel')
    cancelBtn.focus()
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(okBtn)
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(cancelBtn)

    // Escape closes confirm dialog and restores keyboard focus to trigger button
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('tower-confirm-reset')).toBeNull()
    expect(document.activeElement).toBe(newBtn)

    // Re-open and confirm restarts to ready height 0
    fireEvent.click(newBtn, { detail: 0 })
    fireEvent.click(screen.getByTestId('tower-confirm-ok'))
    expect(screen.queryByTestId('tower-confirm-reset')).toBeNull()
    expect(screen.getByTestId('score')).toHaveTextContent('0')
    expect(screen.getByTestId('gate-ready')).toBeInTheDocument()
  })

  it('gate-paused 및 game-over 모달 Tab 포커스 트랩 + pause 포커스 모달리티/복원 검증', () => {
    const { container } = render(<GameTowerStack storageKey="best:tower-stack" />)
    const pz = container.querySelector('[data-play-zone]') as HTMLElement

    // Start via keyboard so modality is keyboard
    fireEvent.keyDown(window, { key: ' ' })
    const pauseBtn = screen.getByTestId('tower-pause-btn')
    pauseBtn.focus()
    fireEvent.click(pauseBtn, { detail: 0 })

    // Keyboard pause focuses Resume button
    const resumeBtn = screen.getByTestId('tower-resume-btn')
    const pauseNewBtn = screen.getByTestId('tower-pause-new-btn')
    expect(document.activeElement).toBe(resumeBtn)

    // Tab wraps within pause dialog (Shift+Tab -> New, Tab -> Resume)
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(pauseNewBtn)
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(resumeBtn)

    // Keyboard Resume restores focus to pauseBtn trigger
    fireEvent.click(resumeBtn, { detail: 0 })
    expect(screen.queryByTestId('gate-paused')).toBeNull()
    expect(document.activeElement).toBe(pauseBtn)

    // Pointer pause blurs focus & pointer Resume keeps focus blurred
    fireEvent.click(pauseBtn, { detail: 1 })
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    expect(document.activeElement).not.toBe(screen.getByTestId('tower-resume-btn'))
    fireEvent.click(screen.getByTestId('tower-resume-btn'), { detail: 1 })
    expect(screen.queryByTestId('gate-paused')).toBeNull()

    // Trigger game-over and verify Tab focus trap inside [role="alertdialog"]
    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })
    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })
    const alertDialog = screen.getByTestId('game-over')
    const focusables = [
      ...alertDialog.querySelectorAll<HTMLElement>(
        'button:not(:disabled), a[href], input:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ),
    ]
    expect(focusables.length).toBeGreaterThanOrEqual(2)
    focusables[focusables.length - 1].focus()
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(focusables[0])
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(focusables[focusables.length - 1])
  })

  it('blur 및 visibilitychange 자동 일시정지 + 복귀 시 Paused 유지 + Resume 재개', () => {
    const { container } = render(<GameTowerStack storageKey="best:tower-stack" />)
    const pz = container.querySelector('[data-play-zone]') as HTMLElement

    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })
    expect(rafQueue.size).toBe(1)

    // Window blur pauses immediately and stops rAF
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)

    // Resume restarts rAF
    fireEvent.click(screen.getByTestId('tower-resume-btn'))
    expect(screen.queryByTestId('gate-paused')).toBeNull()
    expect(rafQueue.size).toBe(1)

    // Tab hidden -> auto-pause, tab visible -> stays Paused!
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    expect(rafQueue.size).toBe(0)

    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
  })

  it('prefers-reduced-motion: CSS animation/transition none, Confetti 0개, gameover 즉시 rAF 0fps', () => {
    reducedMotionMatches = true
    const { container } = render(<GameTowerStack storageKey="best:tower-stack" />)

    // Verify CSS uses animation: none / transition: none (never 0.001ms), suppresses :active transform & Confetti canvas, and has zero dead selectors
    const styleEl = container.querySelector('style')
    expect(styleEl?.textContent).toContain('animation: none !important')
    expect(styleEl?.textContent).toContain('transition: none !important')
    expect(styleEl?.textContent).toContain('transform: none !important')
    expect(styleEl?.textContent).toContain('[role="alertdialog"] > canvas')
    expect(styleEl?.textContent).not.toContain('0.001ms')
    expect(styleEl?.textContent).not.toContain('.anim-float')
    expect(styleEl?.textContent).not.toContain('.anim-pulse')

    const pz = container.querySelector('[data-play-zone]') as HTMLElement
    // Start, score 1 (new best!), then miss
    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })
    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })
    fireEvent.pointerDown(pz, { pointerType: 'touch', isPrimary: true, button: 0 })

    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    // Under reduced motion, rAF stops immediately on game over (0fps)
    expect(rafQueue.size).toBe(0)
    // Zero Confetti canvas inside alertdialog & zero stuck .anim-float
    expect(container.querySelectorAll('[role="alertdialog"] canvas')).toHaveLength(0)
    expect(container.querySelectorAll('.anim-float')).toHaveLength(0)
  })
})
