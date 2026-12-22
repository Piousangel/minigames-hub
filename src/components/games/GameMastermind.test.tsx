import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { GameMastermind } from './GameMastermind'
import * as garden from '@/lib/games/mastermind/garden'
import {
  CONFIRM_TIMEOUT_MS,
  OVERLAY_SHIELD_MS,
  POINTER_COMPAT_CLICK_MS,
} from '@/lib/games/mastermind/garden'
import { statsKey } from '@/lib/gameStats'

const STORAGE_KEY = 'best:mastermind'
const FIXED_SECRET = [0, 1, 2, 3]

function renderWithSecret(secret: number[] = FIXED_SECRET) {
  const spy = vi.spyOn(garden, 'createMastermindGame').mockImplementation(() => ({
    secret: [...secret],
    guesses: [],
    status: 'playing',
  }))
  const res = render(<GameMastermind storageKey={STORAGE_KEY} />)
  return { ...res, spy }
}

describe('GameMastermind — 정원 종이 판 Ha·Hb·Hc 동작·접근성·가드 검증', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('초기 Classic(Duplicates ON)·난이도 스펙·0턴 1줄 가이드·미클리어 Best "—"·1:1 범례·SVG 스피커·6색 이중 단서·활성 슬롯을 렌더한다', () => {
    renderWithSecret()

    expect(screen.getByTestId('mastermind-remaining')).toHaveTextContent('10')
    expect(screen.getByTestId('mastermind-wins')).toHaveTextContent('0')
    expect(screen.getByTestId('mastermind-best')).toHaveTextContent('—')
    expect(screen.getByTestId('mastermind-diff-classic')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('mastermind-diff-spec-starter')).toHaveTextContent('No dup · 10')
    expect(screen.getByTestId('mastermind-diff-spec-classic')).toHaveTextContent('Dup ON · 10')
    expect(screen.getByTestId('mastermind-diff-spec-master')).toHaveTextContent('Dup ON · 8')
    expect(screen.getByTestId('mastermind-rule-badge')).toHaveTextContent('Duplicates ON')
    expect(screen.getByTestId('mastermind-rule-badge-mobile')).toHaveTextContent('Duplicates ON')

    // Mobile legend clarifies Exact · Wrong spot
    const mobileLegend = screen.getByTestId('mastermind-legend-mobile')
    expect(mobileLegend).toHaveTextContent('Exact')
    expect(mobileLegend).toHaveTextContent('Wrong spot')

    // Flat inline SVG mute button replaces OS 3D speaker emoji and matches header border
    const muteBtn = screen.getByTestId('mastermind-mute-btn')
    expect(muteBtn.querySelector('svg')).not.toBeNull()
    expect(muteBtn.textContent).toBe('')
    expect(muteBtn).toHaveAttribute('aria-label', 'Mute sound')
    expect(muteBtn.className.split(/\s+/)).toContain('border')

    // 0-turn starter guide row replaces duplicate empty/future rows
    expect(screen.getByTestId('mastermind-empty-state')).toHaveTextContent('#1')
    expect(screen.queryByTestId('mastermind-empty-row-1')).not.toBeInTheDocument()
    expect(screen.queryAllByTestId('mastermind-guess-row')).toHaveLength(0)

    // 1:1 feedback pin legend contains exact, misplaced, and distinct small miss dot
    const legend = screen.getByTestId('mastermind-legend')
    const exactPin = legend.querySelector('[data-pin-kind="exact"]')
    const misplacedPin = legend.querySelector('[data-pin-kind="misplaced"]')
    const emptyPin = legend.querySelector('[data-pin-kind="empty"]')
    expect(exactPin).not.toBeNull()
    expect(misplacedPin).not.toBeNull()
    expect(emptyPin).not.toBeNull()
    expect(exactPin?.querySelector('path')).not.toBeNull()
    expect(misplacedPin?.querySelector('circle')).toHaveAttribute('stroke-width', '3.4')
    expect(emptyPin?.querySelector('circle')).toHaveAttribute('r', '2.4')
    expect(emptyPin?.querySelector('circle')).not.toHaveAttribute('stroke')

    // 6 dual-coded palette pegs with unique shapes & numbers 1..6
    const shapes = new Set<string>()
    for (let c = 0; c < 6; c++) {
      const btn = screen.getByTestId(`mastermind-color-${c}`)
      expect(btn).toHaveTextContent(String(c + 1))
      const shape = btn.getAttribute('data-peg-shape')
      expect(shape).toBeTruthy()
      shapes.add(shape!)
    }
    expect(shapes.size).toBe(6)

    // Active slot 0 highlighted, Guess/Undo/Clear disabled
    expect(screen.getByTestId('mastermind-draft-slot-0')).toHaveAttribute('data-active-slot', 'true')
    expect(screen.getByTestId('mastermind-submit')).toBeDisabled()
    expect(screen.getByTestId('mastermind-undo-btn')).toBeDisabled()
    expect(screen.getByTestId('mastermind-clear-btn')).toBeDisabled()
  })

  it('드래프트 개별 슬롯 선택·지우기·Undo·Clear·Guess 활성 및 피드백 ARIA live 안내가 정확하다', () => {
    renderWithSecret([0, 1, 2, 3])

    // Tap empty slot 2 directly → jumps active slot to index 2
    fireEvent.click(screen.getByTestId('mastermind-draft-slot-2'))
    expect(screen.getByTestId('mastermind-draft-slot-2')).toHaveAttribute('data-active-slot', 'true')

    // Place color 4 into slot 2
    fireEvent.click(screen.getByTestId('mastermind-color-4'))
    const draft = screen.getByTestId('mastermind-draft')
    expect(draft.querySelector('[data-slot-index="2"]')).toHaveAttribute('data-testid', 'mastermind-draft-peg')
    expect(screen.getByTestId('mastermind-undo-btn')).not.toBeDisabled()
    expect(screen.getByTestId('mastermind-clear-btn')).not.toBeDisabled()
    expect(screen.getByTestId('mastermind-submit')).toBeDisabled()

    // Clicking filled slot 2 clears it and makes slot 2 active again
    fireEvent.click(draft.querySelector('[data-slot-index="2"]')!)
    expect(screen.getByTestId('mastermind-draft-slot-2')).toHaveAttribute('data-active-slot', 'true')

    // Clear after placing 2 pegs
    fireEvent.click(screen.getByTestId('mastermind-color-0'))
    fireEvent.click(screen.getByTestId('mastermind-color-1'))
    fireEvent.click(screen.getByTestId('mastermind-clear-btn'))
    expect(screen.getByTestId('mastermind-undo-btn')).toBeDisabled()
    expect(screen.getByTestId('mastermind-draft-slot-0')).toHaveAttribute('data-active-slot', 'true')

    // Fill 4 pegs → 4/4 clears active focus ring from slot 4!
    fireEvent.click(screen.getByTestId('mastermind-color-0'))
    fireEvent.click(screen.getByTestId('mastermind-color-2'))
    fireEvent.click(screen.getByTestId('mastermind-color-1'))
    fireEvent.click(screen.getByTestId('mastermind-color-5'))
    expect(screen.getByTestId('mastermind-submit')).not.toBeDisabled()
    expect(draft.querySelector('[data-active-slot="true"]')).toBeNull()

    fireEvent.click(screen.getByTestId('mastermind-undo-btn'))
    expect(screen.getByTestId('mastermind-submit')).toBeDisabled()
    expect(screen.getByTestId('mastermind-draft-slot-3')).toHaveAttribute('data-active-slot', 'true')

    fireEvent.click(screen.getByTestId('mastermind-color-4'))
    expect(screen.getByTestId('mastermind-submit')).not.toBeDisabled()
    expect(draft.querySelector('[data-active-slot="true"]')).toBeNull()
    fireEvent.click(screen.getByTestId('mastermind-submit'))

    // Submitted row #1 replaces 0-turn starter guide; only completed guesses render
    expect(screen.queryByTestId('mastermind-empty-state')).not.toBeInTheDocument()
    const rows = screen.getAllByTestId('mastermind-guess-row')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toHaveTextContent('#1')
    const fb = screen.getByTestId('mastermind-feedback')
    expect(fb.querySelectorAll('[data-pin-kind="exact"]')).toHaveLength(1)
    expect(fb.querySelectorAll('[data-pin-kind="misplaced"]')).toHaveLength(2)
    expect(fb.querySelectorAll('[data-pin-kind="empty"]')).toHaveLength(1)
    expect(screen.getByTestId('mastermind-remaining')).toHaveTextContent('9')
    expect(screen.getByTestId('mastermind-live')).toHaveTextContent('Guess 1: 1 exact, 2 wrong spot. 9 tries left.')
  })

  it('키보드 단축키(1~6·Backspace·Escape·Enter)와 수정자·IME·repeat·입력창·버튼 포커스·종료 차단 가드가 동작한다', () => {
    renderWithSecret([0, 1, 2, 3])

    // Modifier, repeat, IME composing, typing input, and focused button MUST be ignored
    fireEvent.keyDown(window, { key: '1', ctrlKey: true })
    fireEvent.keyDown(window, { key: '2', metaKey: true })
    fireEvent.keyDown(window, { key: '3', altKey: true })
    fireEvent.keyDown(window, { key: '4', repeat: true })
    fireEvent.keyDown(window, { key: '5', isComposing: true })
    expect(screen.queryAllByTestId('mastermind-draft-peg')).toHaveLength(0)

    const input = document.createElement('input')
    document.body.appendChild(input)
    fireEvent.keyDown(input, { key: '1' })
    expect(screen.queryAllByTestId('mastermind-draft-peg')).toHaveLength(0)
    document.body.removeChild(input)

    // Keydown dispatched on a button must NOT trigger global shortcut
    fireEvent.keyDown(screen.getByTestId('mastermind-diff-classic'), { key: '1' })
    expect(screen.queryAllByTestId('mastermind-draft-peg')).toHaveLength(0)

    // Plain 1, 2, 3, Backspace, Escape
    fireEvent.keyDown(window, { key: '1' })
    fireEvent.keyDown(window, { key: '2' })
    fireEvent.keyDown(window, { key: '3' })
    expect(screen.getAllByTestId('mastermind-draft-peg')).toHaveLength(3)

    fireEvent.keyDown(window, { key: 'Backspace' })
    expect(screen.getAllByTestId('mastermind-draft-peg')).toHaveLength(2)

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryAllByTestId('mastermind-draft-peg')).toHaveLength(0)

    // Enter with incomplete draft does nothing
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(screen.queryAllByTestId('mastermind-guess-row')).toHaveLength(0)

    // 1, 2, 3, 4 + Enter cracks the secret [0, 1, 2, 3]
    fireEvent.keyDown(window, { key: '1' })
    fireEvent.keyDown(window, { key: '2' })
    fireEvent.keyDown(window, { key: '3' })
    fireEvent.keyDown(window, { key: '4' })
    fireEvent.keyDown(window, { key: 'Enter' })

    expect(screen.getByTestId('mastermind-win')).toBeInTheDocument()

    // Shortcuts blocked while gameover modal is open
    fireEvent.keyDown(window, { key: '1' })
    expect(screen.queryAllByTestId('mastermind-draft-peg')).toHaveLength(0)
  })

  it('진행 중 New/난이도 전환 시 UX #8 2탭 확인·Cancel·3.5초 자동 해제를 적용한다', () => {
    vi.useFakeTimers()
    const { spy } = renderWithSecret([0, 1, 2, 3])
    expect(spy).toHaveBeenCalledTimes(1)

    // Idle (0 guesses, 0 draft): switching to Starter runs immediately without confirm
    fireEvent.click(screen.getByTestId('mastermind-diff-starter'))
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy).toHaveBeenLastCalledWith('starter', Math.random)
    expect(screen.getByTestId('mastermind-rule-badge')).toHaveTextContent('No duplicates')
    expect(screen.queryByTestId('mastermind-confirm-bar')).not.toBeInTheDocument()

    // Place 1 peg → in-progress!
    fireEvent.click(screen.getByTestId('mastermind-color-0'))

    // 1st click on Master opens confirm bar, does NOT reset yet
    fireEvent.click(screen.getByTestId('mastermind-diff-master'))
    expect(screen.getByTestId('mastermind-confirm-bar')).toHaveTextContent('Switch to Master?')
    expect(spy).toHaveBeenCalledTimes(2)

    // Auto-dismiss after CONFIRM_TIMEOUT_MS
    act(() => {
      vi.advanceTimersByTime(CONFIRM_TIMEOUT_MS + 50)
    })
    expect(screen.queryByTestId('mastermind-confirm-bar')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('mastermind-draft-peg')).toHaveLength(1)

    // 1st click on New asks Confirm?, Cancel dismisses
    fireEvent.click(screen.getByRole('button', { name: 'New' }))
    expect(screen.getByTestId('mastermind-confirm-bar')).toHaveTextContent('Start a fresh code?')
    expect(screen.getByRole('button', { name: 'Confirm?' })).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('mastermind-confirm-cancel'))
    expect(screen.queryByTestId('mastermind-confirm-bar')).not.toBeInTheDocument()
    expect(spy).toHaveBeenCalledTimes(2)

    // Switch to Master + Confirm executes immediately
    fireEvent.click(screen.getByTestId('mastermind-diff-master'))
    fireEvent.click(screen.getByTestId('mastermind-confirm-yes'))
    expect(spy).toHaveBeenCalledTimes(3)
    expect(spy).toHaveBeenLastCalledWith('master', Math.random)
    expect(screen.getByTestId('mastermind-remaining')).toHaveTextContent('8')
  })

  it('>=500ms 롱프레스 릴리스 compat click(detail:1) 중복 입력을 차단하고 AT click(detail:0)은 통과시킨다', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-22T12:10:00Z'))
    renderWithSecret([0, 1, 2, 3])

    const peg0 = screen.getByTestId('mastermind-color-0')

    // Non-primary pointer ignored
    fireEvent.pointerDown(peg0, { isPrimary: false, pointerType: 'touch' })
    expect(screen.queryAllByTestId('mastermind-draft-peg')).toHaveLength(0)

    // Primary pointerDown places 1 peg
    fireEvent.pointerDown(peg0, { isPrimary: true, pointerType: 'touch' })
    expect(screen.getAllByTestId('mastermind-draft-peg')).toHaveLength(1)

    // Hold 700ms (>= 500ms), release, browser emits compat click(detail: 1) → MUST be blocked!
    act(() => {
      vi.advanceTimersByTime(700)
    })
    fireEvent.pointerUp(peg0, { isPrimary: true, pointerType: 'touch' })
    fireEvent.click(peg0, { detail: 1 })
    expect(screen.getAllByTestId('mastermind-draft-peg')).toHaveLength(1)

    // AT / keyboard click(detail: 0) passes through immediately even right after pointerUp
    fireEvent.click(peg0, { detail: 0 })
    expect(screen.getAllByTestId('mastermind-draft-peg')).toHaveLength(2)
  })

  it('승리 모달: 정답 코드 공개·Genius 등급·New best·Try Master CTA·500ms 가드·tabIndex=-1·저장 키 보존을 검증한다', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'))
    const { spy } = renderWithSecret([0, 1, 2, 3])

    // Crack code in 1 guess, then focus a button before submitting via click to verify blur on win
    fireEvent.keyDown(window, { key: '1' })
    fireEvent.keyDown(window, { key: '2' })
    fireEvent.keyDown(window, { key: '3' })
    fireEvent.keyDown(window, { key: '4' })
    const submitBtn = screen.getByTestId('mastermind-submit')
    submitBtn.focus()
    fireEvent.click(submitBtn)

    expect(screen.getByTestId('mastermind-win')).toBeInTheDocument()
    expect(document.activeElement).not.toBe(submitBtn)
    expect(screen.getByTestId('mastermind-rating')).toHaveTextContent('★ Genius · 1–3 tries')
    expect(screen.getByTestId('mastermind-new-best-badge')).toHaveTextContent('New best!')
    expect(screen.getByTestId('mastermind-win-summary')).toHaveTextContent('Classic · Solved in 1 try')
    expect(screen.getByTestId('mastermind-best')).toHaveTextContent('1')
    expect(screen.getByTestId('mastermind-wins')).toHaveTextContent('1')

    // Secret code revealed inside win modal with 4 dual-coded pegs
    const reveal = screen.getByTestId('mastermind-reveal')
    expect(reveal.querySelectorAll('[data-peg-color]')).toHaveLength(4)

    // Storage keys preserved
    expect(localStorage.getItem(STORAGE_KEY)).toBe(JSON.stringify({ wins: 1 }))
    const rawStats = localStorage.getItem(statsKey('mastermind'))
    expect(rawStats).not.toBeNull()
    const parsed = JSON.parse(rawStats!)
    expect(parsed.plays).toBe(1)
    expect(parsed.wins).toBe(1)
    expect(parsed.dist['1']).toBe(1)

    // Header New disabled & all controls behind modal have tabIndex=-1
    expect(screen.getByRole('button', { name: 'New' })).toBeDisabled()
    for (let c = 0; c < 6; c++) {
      expect(screen.getByTestId(`mastermind-color-${c}`)).toHaveAttribute('tabindex', '-1')
    }
    expect(screen.getByTestId('mastermind-undo-btn')).toHaveAttribute('tabindex', '-1')
    expect(screen.getByTestId('mastermind-clear-btn')).toHaveAttribute('tabindex', '-1')
    expect(screen.getByTestId('mastermind-submit')).toHaveAttribute('tabindex', '-1')

    // 400ms pointer-events-none overlay shield active immediately after win
    const shield = screen.getByTestId('mastermind-overlay-shield')
    expect(shield).toHaveAttribute('data-overlay-shield', 'true')
    expect(shield.className).toContain('pointer-events-none')

    // < 400ms pointer click (detail: 1) is blocked by onClickCapture & onOverlayViewBoard
    const prematureViewEvent = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })
    const viewBtn = screen.getByTestId('mastermind-view-board-btn')
    viewBtn.dispatchEvent(prematureViewEvent)
    expect(prematureViewEvent.defaultPrevented).toBe(true)
    expect(screen.getByTestId('mastermind-win')).toBeInTheDocument()
    expect(screen.queryByTestId('mastermind-review-banner')).not.toBeInTheDocument()

    // 500ms overlay compat-click guard blocks premature Play again / Try Master
    fireEvent.click(screen.getByTestId('mastermind-play-again-btn'), { detail: 1 })
    fireEvent.click(screen.getByTestId('mastermind-next-difficulty-btn'), { detail: 1 })
    expect(screen.getByTestId('mastermind-win')).toBeInTheDocument()
    expect(spy).toHaveBeenCalledTimes(1)

    // After 400ms, shield lifts cleanly so detail:1 View board click succeeds
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 10)
    })
    expect(shield).toHaveAttribute('data-overlay-shield', 'false')
    expect(shield.className).toContain('pointer-events-auto')

    // View board toggles overlay off, shows docked secret banner + Back to result, keeps inputs locked
    fireEvent.click(screen.getByTestId('mastermind-view-board-btn'), { detail: 1 })
    expect(screen.queryByTestId('mastermind-win')).not.toBeInTheDocument()
    expect(screen.getByTestId('mastermind-review-banner')).toBeInTheDocument()
    expect(screen.getByTestId('mastermind-review-secret').querySelectorAll('[data-peg-color]')).toHaveLength(4)
    expect(screen.getByTestId('mastermind-color-0')).toBeDisabled()
    expect(screen.getByTestId('mastermind-diff-master')).toBeDisabled()

    // Back to result restores win modal
    fireEvent.click(screen.getByTestId('mastermind-back-to-result-btn'))
    expect(screen.getByTestId('mastermind-win')).toBeInTheDocument()

    // After 500ms total, Try Master upgrades cleanly to Master
    act(() => {
      vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS - OVERLAY_SHIELD_MS + 20)
    })
    expect(screen.getByTestId('mastermind-next-difficulty-btn')).toHaveTextContent('Try Master')
    fireEvent.click(screen.getByTestId('mastermind-next-difficulty-btn'))
    expect(spy).toHaveBeenCalledTimes(2)
    expect(spy).toHaveBeenLastCalledWith('master', Math.random)
    expect(screen.queryByTestId('mastermind-win')).not.toBeInTheDocument()
  })

  it('패배 모달(Master 8회): Left 1 긴장 문구·400ms 쉴드·Try Classic 완충·View board 복기·Play again을 검증한다', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-22T12:20:00Z'))
    renderWithSecret([0, 0, 0, 0])

    // Switch to Master (8 guesses)
    fireEvent.click(screen.getByTestId('mastermind-diff-master'))
    expect(screen.getByTestId('mastermind-remaining')).toHaveTextContent('8')

    // Submit 7 wrong guesses → Left 1 warning & tension copy active!
    for (let t = 0; t < 7; t++) {
      for (let i = 0; i < 4; i++) fireEvent.keyDown(window, { key: '2' })
      fireEvent.keyDown(window, { key: 'Enter' })
    }
    expect(screen.getByTestId('mastermind-remaining')).toHaveTextContent('1')
    expect(document.querySelector('[data-mastermind-root]')).toHaveAttribute('data-low-left', 'true')
    expect(screen.getAllByText('Last try — make it count!').length).toBeGreaterThanOrEqual(1)

    // 8th wrong guess triggers lose overlay + 400ms shield
    fireEvent.keyDown(window, { key: '1' })
    fireEvent.keyDown(window, { key: '2' })
    fireEvent.keyDown(window, { key: '3' })
    fireEvent.keyDown(window, { key: '4' })
    fireEvent.keyDown(window, { key: 'Enter' })

    expect(screen.getByTestId('mastermind-lose')).toBeInTheDocument()
    expect(screen.getByTestId('mastermind-overlay-shield')).toHaveAttribute('data-overlay-shield', 'true')
    expect(screen.getByTestId('mastermind-reveal').querySelectorAll('[data-peg-color]')).toHaveLength(4)
    expect(screen.getByTestId('mastermind-lose-summary')).toHaveTextContent(
      'Master · Last guess: 1 exact, 0 wrong spot',
    )
    expect(screen.getByTestId('mastermind-easier-difficulty-btn')).toHaveTextContent('Try Classic')

    // 500ms guard blocks premature clicks
    fireEvent.click(screen.getByTestId('mastermind-play-again-btn'))
    fireEvent.click(screen.getByTestId('mastermind-easier-difficulty-btn'))
    expect(screen.getByTestId('mastermind-lose')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS + 20)
    })
    expect(screen.getByTestId('mastermind-overlay-shield')).toHaveAttribute('data-overlay-shield', 'false')

    // View board on lose modal + Escape returns to lose modal
    fireEvent.click(screen.getByTestId('mastermind-view-board-btn'))
    expect(screen.queryByTestId('mastermind-lose')).not.toBeInTheDocument()
    expect(screen.getByTestId('mastermind-review-banner')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.getByTestId('mastermind-lose')).toBeInTheDocument()

    // Try Classic cushion switches cleanly from Master to Classic (10 tries)
    fireEvent.click(screen.getByTestId('mastermind-easier-difficulty-btn'))
    expect(screen.queryByTestId('mastermind-lose')).not.toBeInTheDocument()
    expect(screen.getByTestId('mastermind-diff-classic')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('mastermind-remaining')).toHaveTextContent('10')
  })

  it('Classic 패배 시 Try Starter 완충 버튼이 Starter(No duplicates)로 전환하고 handleSubmit/startRound ref 정합성을 보장한다', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-22T12:30:00Z'))
    renderWithSecret([0, 0, 0, 0])

    // Same-tick synchronous ref test: 4 keydowns + Enter in one act() reads draftRef.current cleanly
    act(() => {
      fireEvent.keyDown(window, { key: '2' })
      fireEvent.keyDown(window, { key: '2' })
      fireEvent.keyDown(window, { key: '2' })
      fireEvent.keyDown(window, { key: '2' })
      fireEvent.keyDown(window, { key: 'Enter' })
    })
    expect(screen.getAllByTestId('mastermind-guess-row')).toHaveLength(1)

    // Finish remaining 9 wrong guesses in Classic
    for (let t = 0; t < 9; t++) {
      act(() => {
        for (let i = 0; i < 4; i++) fireEvent.keyDown(window, { key: '3' })
        fireEvent.keyDown(window, { key: 'Enter' })
      })
    }
    expect(screen.getByTestId('mastermind-lose')).toBeInTheDocument()
    expect(screen.getByTestId('mastermind-easier-difficulty-btn')).toHaveTextContent('Try Starter')

    act(() => {
      vi.advanceTimersByTime(POINTER_COMPAT_CLICK_MS + 20)
    })
    fireEvent.click(screen.getByTestId('mastermind-easier-difficulty-btn'))
    expect(screen.getByTestId('mastermind-diff-starter')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('mastermind-rule-badge')).toHaveTextContent('No duplicates')
    expect(screen.getByTestId('mastermind-empty-state')).toBeInTheDocument()

    // After startRound synchronous ref reset, Enter with empty draft must NOT submit stale draft
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(screen.queryAllByTestId('mastermind-guess-row')).toHaveLength(0)
  })

  it('스크롤 힌트 배지가 행 리스트(mastermind-history) 바깥에 렌더되어 2x2 단서 핀을 가리지 않고, 완료 행은 1px 테두리를 사용한다', () => {
    renderWithSecret([0, 0, 0, 0])

    // Submit 2 guesses so guess rows mount
    for (let t = 0; t < 2; t++) {
      act(() => {
        for (let i = 0; i < 4; i++) fireEvent.keyDown(window, { key: '2' })
        fireEvent.keyDown(window, { key: 'Enter' })
      })
    }

    const history = screen.getByTestId('mastermind-history')
    const rows = screen.getAllByTestId('mastermind-guess-row')
    expect(rows[0].style.borderWidth).toBe('1px')

    // Simulate scrollable overflow inside history list and fire scroll event
    Object.defineProperty(history, 'scrollHeight', { value: 420, configurable: true })
    Object.defineProperty(history, 'clientHeight', { value: 226, configurable: true })
    Object.defineProperty(history, 'scrollTop', { value: 194, configurable: true })
    fireEvent.scroll(history)

    const hint = screen.getByTestId('mastermind-scroll-hint')
    expect(hint).toHaveTextContent('↑ Earlier')
    // Scroll hint must NOT live inside history list or its relative wrapper (zero overlap over FeedbackPegs)
    expect(history.contains(hint)).toBe(false)
    expect(history.parentElement!.contains(hint)).toBe(false)
    // Soft fade remains pointer-events-none inside wrapper
    expect(screen.getByTestId('mastermind-scroll-fade-top').className).toContain('pointer-events-none')
  })

  it('.mm-peg/.mm-slot/.mm-btn:focus-visible이 인라인 box-shadow와 충돌하지 않는 outline으로 정의된다', () => {
    renderWithSecret()

    const styleEl = document.querySelector('[data-mastermind-root] style')
    expect(styleEl).not.toBeNull()
    const css = styleEl!.textContent ?? ''
    const match = css.match(/\.mm-peg:focus-visible[\s\S]*?\{([^}]*)\}/)
    expect(match).not.toBeNull()
    const body = match![1]
    expect(body).toContain(`outline: 3px solid ${garden.MASTERMIND_COLORS.focusRing}`)
    expect(body).toContain('outline-offset: 2px')
    expect(body).not.toContain('outline: none')

    for (let c = 0; c < 6; c++) {
      const peg = screen.getByTestId(`mastermind-color-${c}`)
      expect(peg.className).toContain('mm-peg')
      expect(peg.style.outline).toBe('')
    }
  })
})
