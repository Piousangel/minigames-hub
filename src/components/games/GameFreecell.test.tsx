import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { GameFreecell } from './GameFreecell'
import { OVERLAY_SHIELD_MS } from '@/lib/games/freecell/garden'
import * as engineMod from '@/lib/games/freecell/engine'
import * as hitMod from '@/lib/hit'

vi.mock('@/components/GameNav', () => ({
  useGameNav: () => ({
    slug: 'freecell',
    nextSlug: 'solitaire',
    nextTitle: 'Solitaire',
    runCount: 1,
  }),
}))

function c(rank: number, suit: engineMod.Suit): engineMod.Card {
  return { rank, suit }
}

function foundationPile(suit: engineMod.Suit, upToRank: number): engineMod.Card[] {
  const out: engineMod.Card[] = []
  for (let r = 1; r <= upToRank; r++) out.push(c(r, suit))
  return out
}

function mkState(over: Partial<engineMod.State> = {}): engineMod.State {
  return {
    cascades: Array.from({ length: engineMod.CASCADE_COLS }, () => []),
    freeCells: Array.from({ length: engineMod.FREE_CELLS }, () => null),
    foundations: [[], [], [], []],
    status: 'playing',
    moves: 0,
    ...over,
  }
}

describe('GameFreecell — Botanical Conservatory Card Table 리마스터 회귀 테스트', () => {
  let reducedMotionMatches = false

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-23T01:30:00Z'))
    localStorage.clear()
    reducedMotionMatches = false
    vi.spyOn(hitMod, 'sendHit').mockImplementation(() => {})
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

  it('초기 렌더링: OS 이모지 0건, 4색 덱 토글, Deal #, 고정 4슬롯 하단 바(Auto-finish 0수 비활성, 파괴적 No moves 버튼 제거)', () => {
    localStorage.setItem('best:freecell', '7450')
    const { container } = render(<GameFreecell storageKey="best:freecell" />)

    expect(screen.getByTestId('freecell-board')).toBeInTheDocument()
    expect(screen.getByTestId('score')).toHaveTextContent('0')
    expect(screen.getByTestId('best')).toHaveTextContent('7450')
    expect(screen.getByTestId('moves')).toHaveTextContent('0')
    expect(screen.getByTestId('time')).toHaveTextContent('0:00')
    expect(screen.getByTestId('deal-number').textContent).toMatch(/^Deal #\d{4,5}$/)

    // OS 이모지(🔊, 👆 등) 0건, SVG 아이콘 사용
    expect(container.textContent).not.toMatch(/[🔊🔇👆☝️🏆🎉]/u)
    expect(screen.getByTestId('freecell-mute-btn').querySelector('svg')).not.toBeNull()
    expect(screen.getByTestId('freecell-pause-btn').querySelector('svg')).not.toBeNull()

    // 파괴적 No moves left 즉사 버튼 없음
    expect(screen.queryByTestId('end-round')).toBeNull()

    // 하단 고정 4슬롯 존재 & 0수에서 Auto-finish 비활성
    expect(screen.getByTestId('freecell-undo-btn')).toBeDisabled()
    expect(screen.getByTestId('freecell-hint-btn')).toBeEnabled()
    expect(screen.getByTestId('freecell-auto-btn')).toBeDisabled()
    expect(screen.getByTestId('freecell-replay-btn')).toBeEnabled()

    // 4색 덱 토글 정상 작동
    const deckToggle = screen.getByTestId('deck-color-toggle')
    expect(deckToggle).toHaveAttribute('aria-pressed', 'false')
    expect(deckToggle).toHaveTextContent('2-Color')
    fireEvent.click(deckToggle)
    expect(deckToggle).toHaveAttribute('aria-pressed', 'true')
    expect(deckToggle).toHaveTextContent('4-Color')

    // Supermove 최대 동시 이동 장수 배지 초기값(빈 프리셀 4 + 빈 열 0 = Max 5)
    expect(screen.getByTestId('freecell-supermove-badge')).toHaveTextContent('Max 5')
    // Deal # 말줄임 방지(truncate 클래스 제거, whitespace-nowrap 유지)
    expect(screen.getByTestId('deal-number').className).not.toContain('truncate')
    expect(screen.getByTestId('deal-number').className).toContain('whitespace-nowrap')

    // 모바일 카피에 Click/Z/H 키보드 용어 누수 0건
    const mobileSpans = [...container.querySelectorAll('.sm\\:hidden')].map((el) => el.textContent ?? '')
    for (const txt of mobileSpans) {
      expect(txt).not.toMatch(/Click|Undo|Hint/i)
    }
  })

  it('특정 FreeCell 슬롯(#2, #3) 클릭 이동 버그 수정 + 합법 타깃 하이라이트 + 선택 시 카드 밝기 유지', () => {
    vi.spyOn(engineMod, 'createGame').mockReturnValue(
      mkState({
        cascades: [[c(9, 'S'), c(5, 'H')], [c(6, 'C')], [], [], [], [], [], []],
      }),
    )
    render(<GameFreecell storageKey="best:freecell" />)

    // 5♥ 선택
    const card5H = screen.getByRole('button', { name: /5 of Hearts/i })
    fireEvent.click(card5H)
    expect(card5H).toHaveAttribute('data-selected', 'true')

    // 합법 타깃(FreeCell 0..3 및 6♣ 열) 하이라이트
    const freeCells = screen.getAllByTestId('freecell')
    expect(freeCells[2]).toHaveAttribute('data-legal-target', 'true')
    expect(freeCells[3]).toHaveAttribute('data-legal-target', 'true')
    const card6C = screen.getByRole('button', { name: /6 of Clubs/i })
    expect(card6C).toHaveAttribute('data-legal-target', 'true')

    // FreeCell #2(인덱스 2) 클릭 -> 정확히 인덱스 2로 이동!
    fireEvent.click(freeCells[2])
    expect(screen.getAllByTestId('freecell')[0]).toHaveAttribute('aria-label', expect.stringContaining('empty'))
    expect(screen.getAllByTestId('freecell')[2]).toHaveAttribute('aria-label', expect.stringContaining('5 of Hearts'))
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    // 다음 카드 9♠ 선택 후 FreeCell #3 클릭 -> 정확히 인덱스 3로 이동!
    fireEvent.click(screen.getByRole('button', { name: /9 of Spades/i }))
    fireEvent.click(screen.getAllByTestId('freecell')[3])
    expect(screen.getAllByTestId('freecell')[3]).toHaveAttribute('aria-label', expect.stringContaining('9 of Spades'))
    expect(screen.getByTestId('moves')).toHaveTextContent('2')
  })

  it('독립 1초 타이머: 첫 이동 후 정상 증가(빠른 연속 이동 중에도 리셋 안 됨), blur/visibilitychange/pause 즉시 정지 & 복귀 시 Paused 유지', () => {
    vi.spyOn(engineMod, 'createGame').mockReturnValue(
      mkState({
        cascades: [[c(9, 'S'), c(5, 'H')], [c(8, 'D')], [], [], [], [], [], []],
      }),
    )
    render(<GameFreecell storageKey="best:freecell" />)

    // 첫 이동 전에는 0:00 유지
    act(() => {
      vi.advanceTimersByTime(3500)
    })
    expect(screen.getByTestId('time')).toHaveTextContent('0:00')

    // 첫 이동 시작
    fireEvent.click(screen.getByRole('button', { name: /5 of Hearts/i }))
    fireEvent.click(screen.getAllByTestId('freecell')[0])
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    // 600ms 후 2번째 이동 -> state가 바뀌어도 타이머가 리셋되지 않아야 함!
    act(() => {
      vi.advanceTimersByTime(600)
    })
    fireEvent.click(screen.getByRole('button', { name: /9 of Spades/i }))
    fireEvent.click(screen.getAllByTestId('freecell')[1])

    act(() => {
      vi.advanceTimersByTime(2500)
    })
    expect(screen.getByTestId('time')).toHaveTextContent('0:03')

    // window blur -> 자동 일시정지 & 타이머 정지
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(4000)
    })
    expect(screen.getByTestId('time')).toHaveTextContent('0:03')

    // Resume 재개
    fireEvent.click(screen.getByTestId('freecell-resume-btn'))
    expect(screen.queryByTestId('gate-paused')).toBeNull()
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.getByTestId('time')).toHaveTextContent('0:05')

    // visibilitychange hidden -> Paused, visible 복귀 -> Paused 유지!
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
  })

  it('키보드 버블링 해제: 자식 버튼 포커스 상태에서 Enter/Space가 하이재킹되지 않는다', () => {
    render(<GameFreecell storageKey="best:freecell" />)

    const hintBtn = screen.getByTestId('freecell-hint-btn')
    hintBtn.focus()

    const enterEv = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    hintBtn.dispatchEvent(enterEv)
    expect(enterEv.defaultPrevented).toBe(false)

    const spaceEv = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
    hintBtn.dispatchEvent(spaceEv)
    expect(spaceEv.defaultPrevented).toBe(false)
  })

  it('실제 교착 상태에서만 자동 교착 감지 배너 노출 & 힌트 버튼 비활성', () => {
    vi.spyOn(engineMod, 'createGame').mockReturnValue(
      mkState({
        freeCells: [c(13, 'S'), c(13, 'C'), c(12, 'S'), c(12, 'C')],
        cascades: [
          [c(10, 'S')],
          [c(10, 'C')],
          [c(8, 'S')],
          [c(8, 'C')],
          [c(6, 'S')],
          [c(6, 'C')],
          [c(4, 'S')],
          [c(4, 'C')],
        ],
      }),
    )
    render(<GameFreecell storageKey="best:freecell" />)

    expect(screen.getByTestId('freecell-deadlock-banner')).toHaveTextContent('No moves left — Undo or Replay this deal')
    expect(screen.getByTestId('freecell-hint-btn')).toBeDisabled()
  })

  it('완주 확정 시 Auto-finish 활성화 -> 승리 시 400ms 쉴드, HUD·모달 Best 단일 원천 동기화, recordResult·best:freecell 저장, Tab 트랩', () => {
    const endgame = mkState({
      foundations: [
        foundationPile('S', 12),
        foundationPile('H', 12),
        foundationPile('D', 13),
        foundationPile('C', 13),
      ],
      cascades: [[c(13, 'S')], [c(13, 'H')], [], [], [], [], [], []],
      moves: 50,
    })
    vi.spyOn(engineMod, 'createGame').mockReturnValue(endgame)
    const { container } = render(<GameFreecell storageKey="best:freecell" />)

    const autoBtn = screen.getByTestId('freecell-auto-btn')
    expect(autoBtn).toBeEnabled()
    fireEvent.click(autoBtn)

    // 승리 오버레이 표시 + 400ms 쉴드 활성 + 하부 Replay/Deck 토글 비활성화 (H1)
    const overlay = screen.getByTestId('game-over')
    expect(overlay).toBeInTheDocument()
    expect(container.querySelector('[data-freecell-root]')?.getAttribute('data-overlay-guard')).toBe('true')
    expect(screen.getByTestId('freecell-replay-btn')).toBeDisabled()
    expect(screen.getByTestId('deck-color-toggle')).toBeDisabled()
    // 승리 모달 중 HUD New deal 슬롯은 증발(visibility:hidden)하지 않고 disabled 상태로 자리 유지
    const newBtn = screen.getByTestId('freecell-new-btn')
    expect(newBtn).toBeDisabled()
    expect(newBtn).not.toHaveAttribute('aria-hidden')
    const styleText = container.querySelector('style')?.textContent ?? ''
    expect(styleText).not.toContain('visibility: hidden;')
    expect(styleText).toContain('[data-overlay-guard="true"] [role="alertdialog"] {\n  pointer-events: auto !important;')
    expect(styleText).toContain('[data-overlay-guard="true"] [role="alertdialog"] [data-overlay-panel]')

    // HUD Best와 모달 Best 100% 일치 + 개인 전적 Wins 표시 + localStorage plain number 저장 + stats:freecell 기록
    const hudScore = Number(screen.getByTestId('score').textContent)
    const hudBest = Number(screen.getByTestId('best').textContent)
    const modalBest = Number(screen.getByTestId('modal-best').textContent)
    expect(hudScore).toBeGreaterThan(7200)
    expect(hudBest).toBe(hudScore)
    expect(modalBest).toBe(hudBest)
    expect(screen.getByTestId('modal-wins')).toHaveTextContent('1')
    expect(localStorage.getItem('best:freecell')).toBe(String(hudScore))
    const stats = JSON.parse(localStorage.getItem('stats:freecell') || '{}')
    expect(stats.plays).toBe(1)
    expect(stats.wins).toBe(1)

    // 400ms 쉴드 중 클릭 차단
    const winNewBtn = screen.getByTestId('freecell-win-new-btn')
    fireEvent.click(winNewBtn)
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // 승리 모달 Tab 포커스 트랩 검증
    const focusables = [
      ...overlay.querySelectorAll<HTMLElement>(
        'button:not(:disabled), a[href], input:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ),
    ]
    expect(focusables.length).toBeGreaterThanOrEqual(2)
    focusables[focusables.length - 1].focus()
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(focusables[0])
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(focusables[focusables.length - 1])

    // 400ms 경과 후 클릭으로 새 딜 시작
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 40)
    })
    expect(container.querySelector('[data-freecell-root]')?.getAttribute('data-overlay-guard')).toBeNull()
    fireEvent.click(winNewBtn)
    expect(screen.queryByTestId('game-over')).toBeNull()
  })

  it('UX#8 확인 모달 + Pause 모달 Tab 트랩 & 포인터/키보드 모달리티 포커스 핸드오프/복원 + 동일 딜 Replay', () => {
    vi.spyOn(engineMod, 'createGame').mockImplementation((seed) =>
      mkState({
        cascades: [[c(9, 'S'), c(5, 'H')], [c(8, 'D')], [], [], [], [], [], []],
        moves: 0,
        // keep deterministic check via dealNumber
        ...(seed ? {} : {}),
      }),
    )
    render(<GameFreecell storageKey="best:freecell" />)

    const initialDealText = screen.getByTestId('deal-number').textContent

    // 1수 이동 후 진행 중 상태 만들기
    fireEvent.click(screen.getByRole('button', { name: /5 of Hearts/i }))
    fireEvent.click(screen.getAllByTestId('freecell')[0])
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    // 키보드(detail=0)로 Replay 클릭 -> UX#8 확인 모달 오픈 & Cancel 버튼에 포커스
    const replayBtn = screen.getByTestId('freecell-replay-btn')
    replayBtn.focus()
    fireEvent.click(replayBtn, { detail: 0 })
    const confirmDialog = screen.getByTestId('freecell-confirm-dialog')
    expect(confirmDialog).toHaveAttribute('role', 'dialog')
    expect(confirmDialog).toHaveAttribute('aria-modal', 'true')
    // H2: UX#8 확인 모달 중 헤더 Pause / New deal 및 보드 Replay / Deck 토글 비활성화(우회 차단)
    expect(screen.getByTestId('freecell-pause-btn')).toBeDisabled()
    expect(screen.getByTestId('freecell-new-btn')).toBeDisabled()
    expect(screen.getByTestId('freecell-replay-btn')).toBeDisabled()
    expect(screen.getByTestId('deck-color-toggle')).toBeDisabled()
    const cancelBtn = screen.getByTestId('freecell-confirm-cancel')
    const okBtn = screen.getByTestId('freecell-confirm-ok')
    expect(document.activeElement).toBe(cancelBtn)

    // Tab 트랩 확인
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(okBtn)
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(cancelBtn)

    // Escape로 닫기 -> 트리거 버튼(replayBtn)으로 포커스 복원!
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('freecell-confirm-dialog')).toBeNull()
    act(() => {
      vi.advanceTimersByTime(10)
    })
    expect(document.activeElement).toBe(replayBtn)

    // 다시 열고 확인 -> 동일 Deal #로 초기화!
    fireEvent.click(replayBtn, { detail: 0 })
    fireEvent.click(screen.getByTestId('freecell-confirm-ok'))
    expect(screen.getByTestId('moves')).toHaveTextContent('0')
    expect(screen.getByTestId('deal-number').textContent).toBe(initialDealText)

    // Pause 모달 키보드 오픈 -> Resume 포커스 -> Tab 트랩 -> Escape 복원
    const pauseBtn = screen.getByTestId('freecell-pause-btn')
    pauseBtn.focus()
    fireEvent.click(pauseBtn, { detail: 0 })
    const pauseDialog = screen.getByTestId('gate-paused')
    expect(pauseDialog).toHaveAttribute('role', 'dialog')
    expect(pauseDialog).toHaveAttribute('aria-modal', 'true')
    // H2: Pause 모달 중 헤더 New deal 및 보드 Replay / Deck 토글 비활성화(우회 차단)
    expect(screen.getByTestId('freecell-new-btn')).toBeDisabled()
    expect(screen.getByTestId('freecell-replay-btn')).toBeDisabled()
    expect(screen.getByTestId('deck-color-toggle')).toBeDisabled()
    const resumeBtn = screen.getByTestId('freecell-resume-btn')
    const pauseNewBtn = screen.getByTestId('freecell-pause-new-btn')
    expect(document.activeElement).toBe(resumeBtn)
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(pauseNewBtn)
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(resumeBtn)
    fireEvent.keyDown(window, { key: 'Escape' })
    act(() => {
      vi.advanceTimersByTime(10)
    })
    expect(document.activeElement).toBe(pauseBtn)
  })

  it('prefers-reduced-motion: animation/transition none, 0.001ms 금지, .anim-float 0개, Confetti 캔버스 숨김 규칙 존재', () => {
    reducedMotionMatches = true
    vi.spyOn(engineMod, 'createGame').mockReturnValue(
      mkState({
        cascades: [[c(1, 'S')], [], [], [], [], [], [], []],
      }),
    )
    const { container } = render(<GameFreecell storageKey="best:freecell" />)

    const styleEl = container.querySelector('style')
    expect(styleEl?.textContent).toContain('animation: none !important')
    expect(styleEl?.textContent).toContain('transition: none !important')
    expect(styleEl?.textContent).toContain('[role="alertdialog"] > canvas')
    expect(styleEl?.textContent).not.toContain('0.001ms')

    // 에이스를 파운데이션으로 보내도 reduced-motion에서는 score-delta / .anim-float 생성 0건
    fireEvent.click(screen.getByRole('button', { name: /A of Spades/i }))
    fireEvent.click(screen.getAllByTestId('foundation')[0])
    expect(screen.getByTestId('score')).toHaveTextContent('100')
    expect(container.querySelectorAll('.anim-float')).toHaveLength(0)
    expect(screen.queryByTestId('freecell-score-delta')).toBeNull()
  })

  it('H3/H4/M1/L1/L2 회귀: 데스크톱 Tap 누수 0, 모션 축소 rotate-180 보존, 오버레이 대비·44px CSS, 언마운트 포커스 타이머 정리', () => {
    vi.spyOn(engineMod, 'createGame').mockReturnValue(
      mkState({
        cascades: [[c(9, 'S'), c(1, 'S')], [c(8, 'D')], [], [], [], [], [], []],
      }),
    )
    const { container, unmount } = render(<GameFreecell storageKey="best:freecell" />)

    // M1: 카드 선택 시 모바일(sm:hidden)은 Tap, 데스크톱(hidden sm:inline)은 Click 분기(데스크톱 Tap 누수 0)
    fireEvent.click(screen.getByRole('button', { name: /A of Spades/i }))
    const statusBar = screen.getByTestId('freecell-status-bar')
    const desktopStatus = [...statusBar.querySelectorAll('.hidden.sm\\:inline')].map((el) => el.textContent ?? '')
    expect(desktopStatus.join(' ')).toContain('Click a glowing slot')
    expect(desktopStatus.join(' ')).not.toMatch(/\bTap\b/i)

    // H3 & H4 & L2 CSS 규칙 검증
    const css = container.querySelector('style')?.textContent ?? ''
    expect(css).toContain('[data-testid="overlay-submit"]:disabled')
    expect(css).toContain('[data-testid="overlay-submit-done"]')
    expect(css).toContain('[data-testid="freecell-board"] .fc-focus:focus-visible')
    expect(css).toContain('[data-testid="overlay-next-game"]')
    expect(css).toContain('[data-testid="overlay-leaderboard"]')
    expect(css).toContain('[data-testid="overlay-support"]')
    expect(css).toContain('min-height: 44px;')
    // L2: prefers-reduced-motion에서 * 전체 transform: none 금지 -> 인터랙티브 셀렉터만 한정하여 rotate-180 보존
    expect(css).not.toMatch(/prefers-reduced-motion[\s\S]*?\*::after\s*\{[^}]*transform:\s*none/)
    expect(css).toContain('[data-freecell-root] .fc-card-btn {\n    transform: none !important;')

    // L1: Pause 키보드 종료 직후 즉시 unmount해도 타이머가 정리되어 예외 없음
    const pauseBtn = screen.getByTestId('freecell-pause-btn')
    pauseBtn.focus()
    fireEvent.click(pauseBtn, { detail: 0 })
    fireEvent.keyDown(window, { key: 'Escape' })
    unmount()
    expect(() => {
      act(() => {
        vi.advanceTimersByTime(50)
      })
    }).not.toThrow()
  })

  it('S-폴리시: 10장+ 동적 세로 압축 CSS 변수, +100 SCORE 칩 플로팅 분리, Supermove 실시간 갱신, 누적 개인 전적 및 J/Q/K 코트 랭크 표시', () => {
    localStorage.setItem('stats:freecell', JSON.stringify({ plays: 4, wins: 3 }))
    const deepCol: engineMod.Card[] = [
      c(13, 'S'),
      c(12, 'H'),
      c(11, 'C'),
      c(10, 'D'),
      c(9, 'S'),
      c(8, 'H'),
      c(7, 'C'),
      c(6, 'D'),
      c(5, 'S'),
      c(4, 'H'),
      c(3, 'C'),
    ]
    vi.spyOn(engineMod, 'createGame').mockReturnValue(
      mkState({
        cascades: [deepCol, [c(1, 'S')], [c(11, 'D')], [c(12, 'C')], [c(13, 'H')], [c(2, 'D')], [c(2, 'C')], [c(2, 'H')]],
      }),
    )
    render(<GameFreecell storageKey="best:freecell" />)

    // 11장 열은 동적 압축 스텝(15.2px / 18px) 적용, 1장 열은 기본 스텝(22px / 24px) 유지
    const cols = screen.getAllByTestId('cascade-col')
    expect(cols[0]).toHaveAttribute('data-card-count', '11')
    expect(cols[0].style.getPropertyValue('--fc-col-step-sm')).toBe('15.2px')
    expect(cols[0].style.getPropertyValue('--fc-col-step-lg')).toBe('18px')
    expect(cols[1].style.getPropertyValue('--fc-col-step-sm')).toBe('22px')

    // J/Q/K 코트 카드에 보태니컬 크레스트 랭크 문자 포함
    const kingCard = screen.getByRole('button', { name: /K of Hearts/i })
    expect(kingCard.querySelector('svg text')?.textContent).toBe('K')

    // 초기 Max 5 -> A♠를 파운데이션으로 보내 열 1이 비면 Max 10으로 실시간 갱신 + '+100'이 SCORE 칩 내부에 절대 위치 플로팅 표시
    expect(screen.getByTestId('freecell-supermove-badge')).toHaveTextContent('Max 5')
    fireEvent.click(screen.getByRole('button', { name: /A of Spades/i }))
    fireEvent.click(screen.getAllByTestId('foundation')[0])
    expect(screen.getByTestId('freecell-supermove-badge')).toHaveTextContent('Max 10')

    const delta = screen.getByTestId('freecell-score-delta')
    expect(delta).toHaveTextContent('+100')
    expect(delta.className).toContain('absolute')
    expect(screen.getByTestId('game-shell-stats').contains(delta)).toBe(true)
    expect(screen.getByTestId('freecell-board').contains(delta)).toBe(false)
  })

  it('localStorage 접근 예외 시에도 크래시 없이 정상 렌더링한다', () => {
    const origGet = Storage.prototype.getItem
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key: string) {
      if (key === 'best:freecell') throw new Error('storage disabled')
      return origGet.call(this, key)
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded')
    })
    expect(() => render(<GameFreecell storageKey="best:freecell" />)).not.toThrow()
    expect(screen.getByTestId('best')).toHaveTextContent('0')
  })
})
