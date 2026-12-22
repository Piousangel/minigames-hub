import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'

const play = vi.fn()
vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
vi.mock('@/lib/sound/useGameSound', () => ({
  useGameSound: () => ({ play, warm: vi.fn(), muted: false, toggleMuted: vi.fn() }),
}))

const deals: State[] = []
vi.mock('@/lib/games/solitaire/engine', async (orig) => {
  const real = await orig<typeof import('@/lib/games/solitaire/engine')>()
  return { ...real, createGame: (seed: number) => deals.shift() ?? real.createGame(seed) }
})

import { GameSolitaire } from './GameSolitaire'
import {
  CARD_BACK_STYLE,
  OVERLAY_SHIELD_MS,
  RANK_LABEL,
  SOLITAIRE_COLORS,
  computeHint,
  computeScoreBreakdown,
  dealLabel,
  drawStock,
  findSmartMove,
  formatTime,
  getLegalTargets,
  isAutoFinishReady,
  isDeadlocked,
  suitColor,
} from './solitaireArt'
import { createGame, type Card, type State, type Suit } from '@/lib/games/solitaire/engine'

const KEY = 'best:solitaire'
const NOW = 1_766_000_000_000
const seedOf = (now: number, r: number) => (now ^ (r * 2 ** 31)) >>> 0
const up = (suit: Suit, rank: number): Card => ({ suit, rank, faceUp: true })
const down = (suit: Suit, rank: number): Card => ({ suit, rank, faceUp: false })

function readBoard() {
  const cols = screen.getAllByTestId('tableau-col').map((col) =>
    within(col)
      .queryAllByTestId('tableau-card')
      .map((b) => b.getAttribute('aria-label')),
  )
  const stock = Number(/Stock, (\d+) cards/.exec(screen.getByTestId('stock').getAttribute('aria-label') ?? '')?.[1] ?? 0)
  return { cols, stock }
}

function expected(s: State) {
  return {
    cols: s.tableau.map((col) => col.map((c) => (c.faceUp ? `${RANK_LABEL(c.rank)} of ${c.suit}` : 'Face-down card'))),
    stock: s.stock.length,
  }
}

function deadlockedDeal(): State {
  return {
    foundations: [[up('S', 1), up('S', 2)], [up('H', 1)], [], []],
    tableau: [
      [up('C', 9)],
      [up('S', 9)],
      [up('C', 7)],
      [up('S', 7)],
      [up('C', 5)],
      [up('S', 5)],
      [up('C', 3)],
    ],
    stock: [],
    waste: [],
    status: 'playing',
    moves: 12,
  }
}

function playableDeal(): State {
  return {
    foundations: [[], [], [], []],
    tableau: [
      [down('S', 2), up('H', 8), up('S', 7)],
      [up('C', 9)],
      [up('S', 1)],
      [],
      [up('D', 13)],
      [up('H', 4)],
      [up('C', 6)],
    ],
    stock: [down('D', 5), down('C', 4), down('H', 2), down('S', 10)],
    waste: [],
    status: 'playing',
    moves: 0,
  }
}

beforeEach(() => {
  localStorage.clear()
  play.mockClear()
  deals.length = 0
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
  vi.setSystemTime(NOW)
  Object.defineProperty(document, 'hidden', { configurable: true, value: false })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('딜 불변 — 같은 시드면 같은 딜(그림만 바뀜)', () => {
  it('첫 판과 New deal 판이 각각 freshSeed 식의 시드로 만든 엔진 판과 카드 하나하나 같다', () => {
    const rand = vi.spyOn(Math, 'random').mockReturnValue(0.25)
    render(<GameSolitaire storageKey={KEY} />)
    expect(readBoard()).toEqual(expected(createGame(seedOf(NOW, 0.25))))

    rand.mockReturnValue(0.625)
    vi.setSystemTime(NOW + 4321)
    fireEvent.click(screen.getByRole('button', { name: 'New deal' }))
    expect(readBoard()).toEqual(expected(createGame(seedOf(NOW + 4321, 0.625))))
    expect(createGame(seedOf(NOW, 0.25))).toEqual(createGame(seedOf(NOW, 0.25)))
  })
})

describe('보태니컬 카드 아트 & CVD/4색 덱', () => {
  it('뒷면은 직접 그린 CVD 안전 SVG 한 장(data URI, 외부 요청 0) + 스톡 잔여 장수 배지 표기', () => {
    expect(CARD_BACK_STYLE.backgroundImage).toMatch(/^url\("data:image\/svg\+xml,/)
    expect(CARD_BACK_STYLE.backgroundImage).not.toMatch(/https?%3A%2F%2F(?!www\.w3\.org)/)
    expect(CARD_BACK_STYLE.backgroundColor).toBe(SOLITAIRE_COLORS.backFrame)
    render(<GameSolitaire storageKey={KEY} />)
    const back = screen.getByTestId('stock').querySelector<HTMLElement>('div')!
    expect(back.style.backgroundImage).toContain('data:image/svg+xml')
    expect(screen.getByTestId('stock-count')).toHaveTextContent('24')
  })

  it('앞면 접근성 이름 유지 + 데스크톱 우하단 역인덱스(rotate-180) + OS 이모지 0건 + 2C/4C 덱 토글', () => {
    const { container } = render(<GameSolitaire storageKey={KEY} />)
    const top = screen.getAllByTestId('tableau-col')[0].querySelector('[data-testid="tableau-card"]')!
    const label = top.getAttribute('aria-label')!
    expect(label).toMatch(/^(A|[2-9]|10|J|Q|K) of [SHDC]$/)
    const inverted = top.querySelector('[data-card-inverted-index]')!
    expect(inverted).toHaveClass('rotate-180')
    expect(inverted.closest('[aria-hidden="true"]')).not.toBeNull()
    for (const svg of top.querySelectorAll('svg')) expect(svg.getAttribute('aria-hidden')).toBe('true')

    // OS 이모지 0건
    expect(container.textContent).not.toMatch(/[🔊🔇👆☝️🏆🎉📅🔥]/u)

    // 빈 기초는 SVG 무늬 아이콘, 접근성 이름 유지
    const f = screen.getByRole('button', { name: '♠ foundation, empty' })
    expect(f.textContent).toBe('')
    expect(f.querySelector('svg')).not.toBeNull()

    // 2-Color / 4-Color 토글
    const toggle = screen.getByTestId('deck-color-toggle')
    expect(toggle).toHaveTextContent('2-Color')
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(toggle)
    expect(toggle).toHaveTextContent('4-Color')
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
  })

  it('prefers-reduced-motion: 애니메이션/파티클/Confetti 억제하되 정적 카드 rotate-180은 100% 보존', () => {
    const { container } = render(<GameSolitaire storageKey={KEY} />)
    const css = container.querySelector('style')?.textContent ?? ''
    expect(css).toContain('animation: none !important')
    expect(css).toContain('transition: none !important')
    expect(css).toContain('[role="alertdialog"] > canvas')
    expect(css).not.toMatch(/prefers-reduced-motion[\s\S]*?\*::after\s*\{[^}]*transform:\s*none/)
    expect(css).toContain('[data-solitaire-root] .sol-card-btn {\n    transform: none !important;')
  })
})

describe('순수 Klondike 전술 엔진 헬퍼 (Draw-1/3, Legal, SmartMove, Hint, Deadlock, Score)', () => {
  it('drawStock: Draw-1은 1장씩, Draw-3은 3장씩 뽑고 소진 시 waste를 뒤집어 재활용한다', () => {
    const s = playableDeal()
    const d1 = drawStock(s, 1)
    expect(d1.stock).toHaveLength(3)
    expect(d1.waste).toHaveLength(1)
    expect(d1.waste[0]).toEqual(up('S', 10))
    expect(d1.moves).toBe(1)

    const d3 = drawStock(s, 3)
    expect(d3.stock).toHaveLength(1)
    expect(d3.waste).toHaveLength(3)
    expect(d3.moves).toBe(1)

    // Recycle waste under Draw-1
    let cur = s
    for (let i = 0; i < 4; i++) cur = drawStock(cur, 1)
    expect(cur.stock).toHaveLength(0)
    expect(cur.waste).toHaveLength(4)
    const recycled = drawStock(cur, 1)
    expect(recycled.stock).toHaveLength(4)
    expect(recycled.waste).toHaveLength(0)
    expect(recycled.stock.every((c) => !c.faceUp)).toBe(true)
  })

  it('getLegalTargets, findSmartMove, computeHint, isDeadlocked, isAutoFinishReady, computeScoreBreakdown', () => {
    const s = playableDeal()
    // 8♥ on col 0 can stack onto 9♣ on col 1
    const legal = getLegalTargets(s, { kind: 'tableau', col: 0, index: 1 })
    expect(legal.tableauCols.has(1)).toBe(true)
    expect(legal.tableauCols.has(3)).toBe(false)

    // K♦ on col 4 can move to empty col 3
    const kingLegal = getLegalTargets(s, { kind: 'tableau', col: 4, index: 0 })
    expect(kingLegal.tableauCols.has(3)).toBe(true)

    // Smart move sends A♠ straight to foundation
    const smartAce = findSmartMove(s, { kind: 'tableau', col: 2, index: 0 })
    expect(smartAce?.to).toEqual({ kind: 'foundation', fi: 0 })

    // Hint recommends Ace to foundation first
    const hint = computeHint(s, 3)
    expect(hint?.to).toEqual({ kind: 'foundation', fi: 0 })
    expect(hint?.reason).toContain('A of Spades')

    // Deadlock detection: playableDeal is not deadlocked; deadlockedDeal IS deadlocked
    expect(isDeadlocked(s, 3)).toBe(false)
    const dead = deadlockedDeal()
    expect(isDeadlocked(dead, 3)).toBe(true)
    expect(computeHint(dead, 3)).toBeNull()
    expect(isAutoFinishReady(dead)).toBe(false)
    expect(computeScoreBreakdown(dead)).toEqual({
      foundationCards: 3,
      foundationPoints: 300,
      clearBonus: 0,
      total: 300,
    })

    // 4-color suit palette & formatters
    expect(suitColor('D', '2-color')).toBe(SOLITAIRE_COLORS.suitDiamond2)
    expect(suitColor('D', '4-color')).toBe(SOLITAIRE_COLORS.suitDiamond4)
    expect(suitColor('C', '4-color')).toBe(SOLITAIRE_COLORS.suitClub4)
    expect(formatTime(65)).toBe('1:05')
    expect(dealLabel(42)).toBe('00042')
  })
})

describe('상태·접근성 버그 4종 완전 해소 & 상용 Klondike UX', () => {
  it('Enter/Space 비하이재킹: 버튼/카드 포커스 시 스톡 드로우 발화 금지 & Ctrl+U 수정키 무시', () => {
    deals.push(playableDeal())
    render(<GameSolitaire storageKey={KEY} />)

    // Undo 버튼에 포커스 후 Enter/Space -> 스톡 드로우 발화 금지
    const undoBtn = screen.getByTestId('solitaire-undo-btn')
    undoBtn.focus()
    fireEvent.keyDown(undoBtn, { key: 'Enter' })
    fireEvent.keyDown(undoBtn, { key: ' ' })
    expect(screen.getByTestId('moves')).toHaveTextContent('0')

    // 카드 버튼에 포커스 후 Space -> 스톡 드로우 발화 금지
    const aceBtn = screen.getByRole('button', { name: 'A of S' })
    aceBtn.focus()
    fireEvent.keyDown(aceBtn, { key: ' ' })
    expect(screen.getByTestId('moves')).toHaveTextContent('0')

    // D 키로 스톡 드로우 정상 작동
    fireEvent.keyDown(screen.getByTestId('solitaire-board'), { key: 'd' })
    expect(screen.getByTestId('moves')).toHaveTextContent('1')

    // Ctrl+U 수정키는 Undo를 발동하지 않음
    fireEvent.keyDown(screen.getByTestId('solitaire-board'), { key: 'u', ctrlKey: true })
    expect(screen.getByTestId('moves')).toHaveTextContent('1')
  })

  it('타이머: 첫 수 전 0:00 유지, 첫 수 이후 증가, blur/visibilitychange/Pause 시 즉시 정지 & 복귀 시 Paused 유지', () => {
    deals.push(playableDeal())
    render(<GameSolitaire storageKey={KEY} />)

    act(() => {
      vi.advanceTimersByTime(3500)
    })
    expect(screen.getByTestId('moves')).toHaveTextContent('0')
    expect(screen.getByTestId('time')).toHaveTextContent('0:00')

    // 첫 드로우 이후 증가
    fireEvent.click(screen.getByTestId('stock'))
    expect(screen.getByTestId('moves')).toHaveTextContent('1')
    act(() => {
      vi.advanceTimersByTime(3100)
    })
    expect(screen.getByTestId('time')).toHaveTextContent('0:03')

    // blur -> 자동 일시정지 & 타이머 정지
    act(() => {
      window.dispatchEvent(new Event('blur'))
    })
    expect(screen.getByTestId('gate-paused')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(4000)
    })
    expect(screen.getByTestId('time')).toHaveTextContent('0:03')

    // Resume 후 재개
    fireEvent.click(screen.getByTestId('solitaire-resume-btn'))
    expect(screen.queryByTestId('gate-paused')).toBeNull()
    act(() => {
      vi.advanceTimersByTime(2100)
    })
    expect(screen.getByTestId('time')).toHaveTextContent('0:05')

    // visibilitychange hidden -> Paused, visible 복귀 -> Paused 유지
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

  it('자동 교착 감지 → End round 시 Best HUD/모달/localStorage 실시간 동기화 + 타이머 정지 + 400ms 쉴드 + View board + 접힘 리더보드 토글', () => {
    deals.push(deadlockedDeal())
    const { container } = render(<GameSolitaire storageKey={KEY} />)

    // 위험한 상시 No moves left 버튼 제거 확인
    expect(screen.queryByTestId('end-round')).toBeNull()
    // 자동 교착 배너 노출 & Hint 비활성
    expect(screen.getByTestId('solitaire-deadlock-banner')).toBeInTheDocument()
    expect(screen.getByTestId('solitaire-hint-btn')).toBeDisabled()

    act(() => {
      vi.advanceTimersByTime(2100)
    })
    expect(screen.getByTestId('time')).toHaveTextContent('0:02')

    // End round 클릭
    fireEvent.click(screen.getByTestId('solitaire-finish-deadlock-btn'))
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // HUD Best === Modal Best === localStorage('best:solitaire') === '300' (Best 0 모순 완전 해소!)
    expect(screen.getByTestId('best')).toHaveTextContent('300')
    expect(screen.getByTestId('modal-best')).toHaveTextContent('300')
    expect(localStorage.getItem(KEY)).toBe('300')
    expect(screen.getByTestId('solitaire-stats-summary')).toHaveTextContent('Record: 0/1 won (0%)')

    // 종료 후 보드/헤더 컨트롤 비활성 & U키 우회 차단
    expect(screen.getByTestId('solitaire-undo-btn')).toBeDisabled()
    expect(screen.getByTestId('solitaire-new-btn')).toBeDisabled()
    fireEvent.keyDown(screen.getByTestId('solitaire-board'), { key: 'u' })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // 종료 후 타이머 완전 정지
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(screen.getByTestId('time')).toHaveTextContent('0:02')

    // 리더보드 입력 기본 접힘 -> 토글 확장
    const root = container.querySelector('[data-solitaire-root]')!
    expect(root.getAttribute('data-lb-open')).toBe('false')
    fireEvent.click(screen.getByTestId('solitaire-lb-toggle'))
    expect(root.getAttribute('data-lb-open')).toBe('true')

    // View board 토글 -> 보드 확인 -> Results 복귀
    fireEvent.click(screen.getByTestId('solitaire-view-board-btn'))
    expect(screen.queryByTestId('game-over')).toBeNull()
    fireEvent.click(screen.getByTestId('solitaire-return-results-btn'))
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
  })

  it('UX#8 확인 모달(New deal / Replay / Draw 1↔3): Tab 트랩, Esc 닫기 & 포커스 복원, 동일 딜 Replay', () => {
    deals.push(playableDeal(), playableDeal())
    render(<GameSolitaire storageKey={KEY} />)

    const initialDealText = screen.getByTestId('deal-number').textContent
    // 0수일 때는 Draw 전환 확인 없이 즉시 전환
    const drawBtn = screen.getByTestId('draw-mode-toggle')
    expect(drawBtn).toHaveTextContent('Draw 3')
    fireEvent.click(drawBtn)
    expect(drawBtn).toHaveTextContent('Draw 1')

    // 1수 진행 후 Draw 전환 시도 -> UX#8 확인 모달 오픈
    fireEvent.click(screen.getByTestId('stock'))
    expect(screen.getByTestId('moves')).toHaveTextContent('1')
    drawBtn.focus()
    fireEvent.click(drawBtn, { detail: 0 })
    const dialog = screen.getByTestId('solitaire-confirm-dialog')
    expect(dialog).toHaveAttribute('role', 'dialog')
    expect(dialog).toHaveAttribute('aria-modal', 'true')
    const cancelBtn = screen.getByTestId('solitaire-confirm-cancel')
    const okBtn = screen.getByTestId('solitaire-confirm-ok')
    expect(document.activeElement).toBe(cancelBtn)

    // Tab 트랩 확인
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(okBtn)
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).toBe(cancelBtn)

    // Esc 닫기 & 트리거 포커스 복원
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('solitaire-confirm-dialog')).toBeNull()
    act(() => {
      vi.advanceTimersByTime(10)
    })
    expect(document.activeElement).toBe(drawBtn)

    // Replay 확인 -> 같은 Deal #로 초기화
    fireEvent.click(screen.getByTestId('solitaire-replay-btn'), { detail: 0 })
    fireEvent.click(screen.getByTestId('solitaire-confirm-ok'))
    expect(screen.getByTestId('moves')).toHaveTextContent('0')
    expect(screen.getByTestId('deal-number').textContent).toBe(initialDealText)
  })

  it('400ms 쉴드: End round 직후 40ms에 New deal 클릭 차단, 400ms 경과 후 허용', () => {
    deals.push(deadlockedDeal())
    render(<GameSolitaire storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('solitaire-finish-deadlock-btn'))
    act(() => {
      vi.advanceTimersByTime(40)
    })
    fireEvent.click(screen.getByTestId('solitaire-win-new-btn'))
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS)
    })
    fireEvent.click(screen.getByTestId('solitaire-win-new-btn'))
    expect(screen.queryByTestId('game-over')).toBeNull()
  })

  it('localStorage 접근 예외 시에도 크래시 없이 정상 렌더링한다', () => {
    const origGet = Storage.prototype.getItem
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key: string) {
      if (key === KEY) throw new Error('storage disabled')
      return origGet.call(this, key)
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded')
    })
    expect(() => render(<GameSolitaire storageKey={KEY} />)).not.toThrow()
    expect(screen.getByTestId('best')).toHaveTextContent('0')
  })

  it('[M1] 웨이스트 2장 이상에서 더블클릭 시 최상단 1장만 이동하고 다음 카드 재이동·오류음이 발생하지 않는다', () => {
    // 2장의 에이스가 연속으로 쌓인 웨이스트: 더블클릭 1회로 맨 위 A♠만 이동하고 A♥는 남아야 함
    deals.push({
      ...playableDeal(),
      waste: [up('H', 1), up('S', 1)],
    })
    render(<GameSolitaire storageKey={KEY} />)

    const wasteBtn = screen.getByTestId('waste')
    expect(wasteBtn).toHaveAttribute('aria-label', 'Waste top AS')

    // 실제 브라우저 더블클릭 시퀀스: click1 -> 80ms -> click2 -> dblclick
    fireEvent.click(wasteBtn)
    act(() => {
      vi.advanceTimersByTime(80)
    })
    fireEvent.click(wasteBtn)
    fireEvent.doubleClick(wasteBtn)

    expect(screen.getByTestId('moves')).toHaveTextContent('1')
    expect(wasteBtn).toHaveAttribute('aria-label', 'Waste top AH')
    expect(screen.getByRole('button', { name: '♠ foundation, top A' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '♥ foundation, empty' })).toBeInTheDocument()
    expect(play).not.toHaveBeenCalledWith('error')

    // 이동 불가 카드(5♥) 위 에이스(A♦) 더블클릭 시에도 오류음 0회
    cleanup()
    play.mockClear()
    deals.push({
      ...playableDeal(),
      waste: [up('H', 5), up('D', 1)],
    })
    render(<GameSolitaire storageKey={KEY} />)
    const wasteBtn2 = screen.getByTestId('waste')
    fireEvent.click(wasteBtn2)
    act(() => {
      vi.advanceTimersByTime(60)
    })
    fireEvent.click(wasteBtn2)
    fireEvent.doubleClick(wasteBtn2)
    expect(screen.getByTestId('moves')).toHaveTextContent('1')
    expect(wasteBtn2).toHaveAttribute('aria-label', 'Waste top 5H')
    expect(play).not.toHaveBeenCalledWith('error')
  })

  it('[M2/L1] 보드 포커스 링은 인라인 boxShadow에 가려지지 않는 고대비 CSS outline(focusRing)을 사용하고 BACK_SVG는 토큰을 직접 참조한다', () => {
    const { container } = render(<GameSolitaire storageKey={KEY} />)
    const board = screen.getByTestId('solitaire-board')
    expect(board.className).not.toContain('focus-visible:outline-none')
    expect(board.className).not.toContain('#ffe066')
    const css = container.querySelector('style')?.textContent ?? ''
    expect(css).toContain(`[data-solitaire-root] [data-testid="solitaire-board"]:focus-visible`)
    expect(css).toContain(`outline: 3px solid ${SOLITAIRE_COLORS.focusRing}`)
    expect(CARD_BACK_STYLE.backgroundImage).toContain(encodeURIComponent(SOLITAIRE_COLORS.backInner))
    expect(CARD_BACK_STYLE.backgroundImage).toContain(encodeURIComponent(SOLITAIRE_COLORS.backGold))
    expect(CARD_BACK_STYLE.backgroundImage).toContain(encodeURIComponent(SOLITAIRE_COLORS.backCream))
  })

  it('[L2] 교착 상태 End round 버튼은 Pause 및 UX#8 확인 모달 중 비활성화되고 클릭이 차단된다', () => {
    deals.push(deadlockedDeal())
    render(<GameSolitaire storageKey={KEY} />)

    const finishBtn = screen.getByTestId('solitaire-finish-deadlock-btn')
    expect(finishBtn).toBeEnabled()

    // Pause 중 비활성화
    fireEvent.click(screen.getByTestId('solitaire-pause-btn'))
    expect(finishBtn).toBeDisabled()
    fireEvent.click(finishBtn)
    expect(screen.queryByTestId('game-over')).toBeNull()
    fireEvent.click(screen.getByTestId('solitaire-resume-btn'))
    expect(finishBtn).toBeEnabled()

    // UX#8 확인 모달 중 비활성화
    fireEvent.click(screen.getByTestId('solitaire-new-btn'))
    expect(finishBtn).toBeDisabled()
    fireEvent.click(finishBtn)
    expect(screen.queryByTestId('game-over')).toBeNull()
  })

  it('[L3] 종료 오버레이 Tab 트랩은 조상이 display:none인 접힌 요소를 건너뛰고, 보드 밖 포커스에서도 400ms 후 N 키로 새 판이 시작된다', () => {
    deals.push(deadlockedDeal())
    render(<GameSolitaire storageKey={KEY} />)

    fireEvent.click(screen.getByTestId('solitaire-finish-deadlock-btn'))
    const overlay = screen.getByTestId('game-over')

    // 조상이 display:none인 접힌 폼 내부 버튼 추가 시 Tab 트랩이 해당 요소를 제외한다
    const hiddenWrap = document.createElement('div')
    hiddenWrap.style.display = 'none'
    const hiddenBtn = document.createElement('button')
    hiddenBtn.textContent = 'Hidden inside collapsed form'
    hiddenWrap.appendChild(hiddenBtn)
    overlay.appendChild(hiddenWrap)

    const lbToggle = screen.getByTestId('solitaire-lb-toggle')
    lbToggle.focus()
    fireEvent.keyDown(window, { key: 'Tab' })
    expect(document.activeElement).not.toBe(hiddenBtn)
    expect(document.activeElement).toBe(screen.getByTestId('solitaire-win-new-btn'))

    // 400ms 쉴드 중 보드 외부(document.body)에서 'n' 입력은 차단
    ;(document.activeElement as HTMLElement)?.blur()
    fireEvent.keyDown(document.body, { key: 'n' })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // 400ms 쉴드 해제 후 보드 외부(document.body)에서 'n' 입력 시 새 판 시작
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS + 20)
    })
    fireEvent.keyDown(document.body, { key: 'n' })
    expect(screen.queryByTestId('game-over')).toBeNull()
    expect(screen.getByTestId('moves')).toHaveTextContent('0')
  })
})

describe('사후 블라인드 3인 공통 약점 4건 S-폴리시 회귀 검증', () => {
  it('[P0] Draw-3 웨이스트 오프셋 축소 토큰, 모바일 Home X/52 복원, 10 랭크 좌측 여유, View board 단일행(whitespace-nowrap)', () => {
    deals.push({
      ...playableDeal(),
      tableau: [
        [up('S', 10)],
        [up('H', 11)],
        [up('D', 12)],
        [up('C', 13)],
        [],
        [],
        [],
      ],
      waste: [up('S', 3), up('H', 4), up('D', 5)],
    })
    render(<GameSolitaire storageKey={KEY} />)

    // 모바일 Draw-3 웨이스트 오프셋 변수(--sol-waste-step:20%) 및 waste 카드 calc 적용
    const board = screen.getByTestId('solitaire-board')
    expect(board.className).toContain('[--sol-waste-step:20%]')
    const wasteCards = screen.getByTestId('waste').querySelectorAll<HTMLElement>('[data-card]')
    expect(wasteCards).toHaveLength(3)
    expect(wasteCards[2].style.left).toContain('var(--sol-waste-step)')

    // Home X/52는 모바일에서도 숨김(hidden) 없이 표시
    const home = screen.getByTestId('home-progress')
    expect(home).toHaveTextContent('Home 0/52')
    expect(home.className).not.toContain('hidden')

    // 10 랭크 카드 좌상단 여백 pl-[5px] 확보
    const tenCard = screen.getByRole('button', { name: '10 of S' })
    const tenWrap = tenCard.querySelector('[data-card-rank="10"]')?.parentElement
    expect(tenWrap?.className).toContain('pl-[5px]')

    // J/Q/K 보태니컬 코트 카드 44x56 포트레이트 메달리온 렌더링
    expect(screen.getByRole('button', { name: 'J of H' }).querySelector('[data-court-art="J"]')).toHaveAttribute('viewBox', '0 0 44 56')
    expect(screen.getByRole('button', { name: 'Q of D' }).querySelector('[data-court-art="Q"]')).toHaveAttribute('viewBox', '0 0 44 56')
    expect(screen.getByRole('button', { name: 'K of C' }).querySelector('[data-court-art="K"]')).toHaveAttribute('viewBox', '0 0 44 56')

    // 모바일 자동완성 라벨은 Auto(접근성 이름 Auto-finish 보존)
    const autoBtn = screen.getByTestId('solitaire-auto-btn')
    expect(autoBtn).toHaveAttribute('aria-label', 'Auto-finish')
    expect(autoBtn.querySelector('.sm\\:hidden')).toHaveTextContent('Auto')
  })

  it('[P0/P1] 빈 파운데이션 음각 펠트 재설계 (깊은 반투명 배경 + 점선 테두리 + 저채도 워터마크)', () => {
    deals.push(playableDeal())
    render(<GameSolitaire storageKey={KEY} />)

    const emptyFoundations = document.querySelectorAll<HTMLElement>('[data-empty-foundation]')
    expect(emptyFoundations).toHaveLength(4)
    for (const slot of emptyFoundations) {
      expect(slot.style.backgroundColor).toBe(SOLITAIRE_COLORS.homeMatBg)
      expect(slot.style.boxShadow).toContain('inset')
      expect(slot.className).toContain('border-dashed')
    }
  })

  it('[P1] 선택(금색) vs 힌트(시안) 상호 배타성 + 비활성 버튼 실선 통일 + 종료 시 Sound 활성 + Round Ended 사유/점수·View board', () => {
    deals.push(playableDeal(), deadlockedDeal())
    const { container } = render(<GameSolitaire storageKey={KEY} />)

    // 비활성 버튼 CSS에 border-style: dashed가 없고 solid로 통일
    const css = container.querySelector('style')?.textContent ?? ''
    expect(css).not.toMatch(/:disabled[\s\S]*?border-style:\s*dashed/)
    expect(css).toContain('border-style: solid;')

    // 카드 선택 → 힌트 실행 시 선택 즉시 해제(금색+시안 동시 활성 0건)
    const card8H = screen.getByRole('button', { name: '8 of H' })
    fireEvent.click(card8H)
    expect(document.querySelectorAll('[data-selected="true"]').length).toBeGreaterThan(0)
    expect(document.querySelectorAll('.sol-hint-active')).toHaveLength(0)

    fireEvent.click(screen.getByTestId('solitaire-hint-btn'))
    expect(document.querySelectorAll('[data-selected="true"]')).toHaveLength(0)
    expect(document.querySelectorAll('.sol-hint-active').length).toBeGreaterThan(0)

    // 힌트 활성 중 새 카드 선택 시 힌트 즉시 해제
    fireEvent.click(card8H)
    expect(document.querySelectorAll('[data-selected="true"]').length).toBeGreaterThan(0)
    expect(document.querySelectorAll('.sol-hint-active')).toHaveLength(0)

    // 교착 판 종료 시 Sound 버튼 활성 유지 + 종료 사유 + Cards +300 (3/52 home) + View board whitespace-nowrap
    cleanup()
    render(<GameSolitaire storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('solitaire-finish-deadlock-btn'))
    expect(screen.getByTestId('solitaire-mute-btn')).toBeEnabled()
    expect(screen.getByTestId('solitaire-end-reason')).toHaveTextContent('No more moves available')
    expect(screen.getByTestId('game-over')).toHaveTextContent('Cards +300 (3/52 home)')
    expect(screen.getByTestId('solitaire-view-board-btn').className).toContain('whitespace-nowrap')
  })

  it('[P2] 승리 시 순수 CSS/SVG 클래식 카드 바운스 연출 활성화(정상 모션, canvas 0) 및 prefers-reduced-motion 시 애니메이션 0 + 즉시 완료', () => {
    const oneLeft = (): State => ({
      foundations: [
        Array.from({ length: 12 }, (_, i) => up('S', i + 1)),
        Array.from({ length: 13 }, (_, i) => up('H', i + 1)),
        Array.from({ length: 13 }, (_, i) => up('D', i + 1)),
        Array.from({ length: 13 }, (_, i) => up('C', i + 1)),
      ],
      tableau: [[up('S', 13)], [], [], [], [], [], []],
      stock: [],
      waste: [],
      status: 'playing',
      moves: 99,
    })

    // 1) 정상 모션: 승리 시 순수 CSS/SVG victory cascade 마운트(보드 내 자체 canvas 0) & New deal 시 즉시 해제
    deals.push(oneLeft(), playableDeal())
    render(<GameSolitaire storageKey={KEY} />)
    fireEvent.click(screen.getByRole('button', { name: 'K of S' }))
    fireEvent.click(screen.getByRole('button', { name: '♠ foundation, top Q' }))
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    const cascade = screen.getByTestId('solitaire-victory-cascade')
    expect(cascade).toBeInTheDocument()
    expect(cascade.querySelectorAll('[data-victory-card]').length).toBe(12)
    expect(cascade.querySelector('canvas')).toBeNull()
    expect(screen.getByTestId('game-over')).toHaveTextContent('Deal Solved!')
    expect(screen.getByTestId('solitaire-mute-btn')).toBeEnabled()

    // View board 전환 시 비활성 상단 Draw/Deck 아이콘이 고대비 비활성 스타일로 전환된다
    act(() => {
      vi.advanceTimersByTime(OVERLAY_SHIELD_MS)
    })
    fireEvent.click(screen.getByTestId('solitaire-view-board-btn'))
    expect(screen.queryByTestId('solitaire-victory-cascade')).toBeNull()
    const disabledDrawRect = screen.getByTestId('draw-mode-toggle').querySelector('rect')
    expect(disabledDrawRect?.getAttribute('fill')).toBe(SOLITAIRE_COLORS.boardDisabledBtnBg)
    const disabledDeckCircle = screen.getByTestId('deck-color-toggle').querySelector('circle')
    expect(disabledDeckCircle?.getAttribute('fill')).toBe('currentColor')

    // New deal 시 정상 초기화
    fireEvent.click(screen.getByTestId('solitaire-viewing-new-btn'))
    expect(screen.queryByTestId('solitaire-victory-cascade')).toBeNull()

    // 2) prefers-reduced-motion: 승리 시 victory cascade 0건 + rAF 0회 + 즉시 정적 결과
    cleanup()
    const origMM = window.matchMedia
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame')
    window.matchMedia = ((q: string) => ({ ...origMM(q), matches: q.includes('reduce') })) as typeof window.matchMedia
    try {
      deals.push(oneLeft())
      render(<GameSolitaire storageKey={KEY} />)
      fireEvent.click(screen.getByRole('button', { name: 'K of S' }))
      fireEvent.click(screen.getByRole('button', { name: '♠ foundation, top Q' }))
      expect(screen.getByTestId('game-over')).toHaveTextContent('Deal Solved!')
      expect(screen.queryByTestId('solitaire-victory-cascade')).toBeNull()
      expect(rafSpy).not.toHaveBeenCalled()
    } finally {
      window.matchMedia = origMM
    }
  })
})
