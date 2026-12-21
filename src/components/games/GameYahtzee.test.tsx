import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ALL_CATEGORIES, type Category } from '@/lib/games/yahtzee/engine'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
vi.mock('@/lib/gameStats', async (orig) => {
  const real = await orig<typeof import('@/lib/gameStats')>()
  return { ...real, recordFinish: vi.fn(real.recordFinish) }
})

const confetti = vi.hoisted(() => ({ bursts: 0 }))
vi.mock('@/components/game-shell/Confetti', async () => {
  const { useEffect } = await import('react')
  return {
    Confetti: ({ active }: { active: boolean }) => {
      useEffect(() => {
        if (active) confetti.bursts++
      }, [active])
      return null
    },
  }
})

const soundMock = vi.hoisted(() => ({
  play: vi.fn(),
  warm: vi.fn(),
  muted: false,
  toggleMuted: vi.fn(),
}))
vi.mock('@/lib/sound/useGameSound', () => ({
  useGameSound: () => soundMock,
}))

const reducedMock = vi.hoisted(() => ({ value: false }))
vi.mock('@/lib/useReducedMotion', () => ({
  useReducedMotion: () => ({
    reduced: reducedMock.value,
    reducedRef: { current: reducedMock.value },
  }),
}))

import { GameYahtzee } from './GameYahtzee'
import { recordFinish } from '@/lib/gameStats'

const STORAGE_KEY = 'best:yahtzee'

async function boot() {
  const view = render(<GameYahtzee storageKey={STORAGE_KEY} />)
  await act(async () => {})
  return view
}

function rollButton(): HTMLButtonElement {
  return screen.getByRole('button', { name: /roll|no rolls left/i }) as HTMLButtonElement
}

function headerNewGameButton(): HTMLButtonElement {
  const header = screen.getByTestId('game-shell-header')
  const btn = header.querySelector('button:last-child')
  if (!(btn instanceof HTMLButtonElement)) throw new Error('Header New game button not found')
  return btn
}

function scoreRow(cat: Category): HTMLButtonElement {
  const el = document.querySelector(`[data-testid="score-row"][data-cat="${cat}"]`)
  if (!(el instanceof HTMLButtonElement)) throw new Error(`score-row ${cat} not found`)
  return el
}

function playFullGame(): number {
  for (const cat of ALL_CATEGORIES) {
    fireEvent.click(rollButton())
    fireEvent.click(scoreRow(cat))
  }
  return Number(screen.getByTestId('score').textContent)
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.useFakeTimers()
  vi.setSystemTime(20261221)
  vi.spyOn(Math, 'random').mockReturnValue(0)
  vi.mocked(recordFinish).mockClear()
  soundMock.play.mockClear()
  soundMock.warm.mockClear()
  soundMock.muted = false
  reducedMock.value = false
  confetti.bursts = 0
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('오답 검사(#480) — origin/main 기존 동작·저장 PLAIN NUMBER·recordFinish·새 키 0 호환', () => {
  it('초기 렌더: 보드·주사위 5개·스코어카드 13칸·Total 0·Best 0·Turn 1/13', async () => {
    await boot()
    expect(screen.getByTestId('yahtzee-board')).toBeTruthy()
    expect(screen.getAllByTestId('die')).toHaveLength(5)
    expect(screen.getAllByTestId('score-row')).toHaveLength(13)
    expect(screen.getByTestId('score').textContent).toBe('0')
    expect(screen.getByTestId('best').textContent).toBe('0')
    expect(screen.getByTestId('turn').textContent).toBe('1/13')
  })

  it('굴림·홀드·3회 제한: 첫 굴림 후 주사위 홀드 토글 및 재굴림 시 홀드 눈금 유지, 3회 후 ROLL 비활성', async () => {
    await boot()
    fireEvent.click(rollButton())
    const diceAfterRoll1 = screen.getAllByTestId('die')
    const firstLabelBefore = diceAfterRoll1[0].getAttribute('aria-label')
    fireEvent.click(diceAfterRoll1[0])
    expect(screen.getAllByTestId('die')[0].getAttribute('data-held')).toBe('true')
    expect(screen.getAllByTestId('die')[0].getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(rollButton())
    expect(screen.getAllByTestId('die')[0].getAttribute('aria-label')).toBe(`${firstLabelBefore}, held`)
    fireEvent.click(rollButton())
    expect(rollButton().disabled).toBe(true)
  })

  it('13턴 완주: game-over 표시, best:yahtzee PLAIN NUMBER 저장, recordFinish("yahtzee") 1회, 새 localStorage 키 0', async () => {
    await boot()
    const total = playFullGame()
    expect(total).toBeGreaterThan(0)
    expect(screen.getByTestId('game-over')).toBeTruthy()
    expect(localStorage.getItem(STORAGE_KEY)).toBe(String(total))
    expect(localStorage.getItem(STORAGE_KEY)).toMatch(/^\d+$/)
    expect(vi.mocked(recordFinish).mock.calls).toEqual([['yahtzee']])
    expect(Object.keys(localStorage).sort()).toEqual(['best:yahtzee', 'stats:yahtzee'])
  })

  it('기존 best:yahtzee보다 낮은 점수면 localStorage 최고점을 덮어쓰지 않는다', async () => {
    localStorage.setItem(STORAGE_KEY, '999')
    await boot()
    expect(screen.getByTestId('best').textContent).toBe('999')
    playFullGame()
    expect(localStorage.getItem(STORAGE_KEY)).toBe('999')
    expect(screen.getByTestId('best').textContent).toBe('999')
  })
})

describe('Ha — 정원 팔레트·SVG 주사위/아이콘·HELD 눈금 무가림·YACHT 배너·크림 덮개(#480)', () => {
  it('정원 보드 속성, OS 이모지(🎲·🎉) 0, neon-text-strong 0', async () => {
    await boot()
    const board = screen.getByTestId('yahtzee-board')
    expect(board.getAttribute('data-yz-board')).toBe('garden')
    expect(board.textContent).not.toMatch(/[🎲🎉]/)
    expect(board.querySelectorAll('.neon-text-strong')).toHaveLength(0)
  })

  it('첫 진입 굴림 전 주사위 5개는 대기 상태(data-ready="true")로 1눈금 오인 방지', async () => {
    await boot()
    const dice = screen.getAllByTestId('die')
    for (const d of dice) {
      expect(d.getAttribute('data-ready')).toBe('true')
      expect(d.getAttribute('aria-label')).toContain('waiting')
    }
    fireEvent.click(rollButton())
    for (const d of screen.getAllByTestId('die')) {
      expect(d.getAttribute('data-ready')).toBe('false')
    }
  })

  it('HELD 배지는 주사위 눈금면(die-face) 밖 전용 슬롯(die-held-slot)에 배치되어 눈금을 가리지 않는다', async () => {
    await boot()
    fireEvent.click(rollButton())
    fireEvent.click(screen.getAllByTestId('die')[0])
    const heldDie = screen.getAllByTestId('die')[0]
    const face = heldDie.querySelector('[data-testid="die-face"]')
    const slot = heldDie.querySelector('[data-testid="die-held-slot"]')
    expect(face).toBeTruthy()
    expect(slot).toBeTruthy()
    expect(slot?.textContent).toContain('HELD')
    expect(face?.contains(slot!)).toBe(false)
  })

  it('YACHT 달성 시 네온 토스트 대신 정원 크림 축하 배너(yacht-banner)가 뜨고 맞춘 5주사위가 강조된다', async () => {
    // 시드 253 → 첫 굴림 [3,3,3,3,3]
    vi.setSystemTime(253)
    await boot()
    fireEvent.click(rollButton())
    fireEvent.click(scoreRow('yahtzee'))

    const banner = screen.getByTestId('yacht-banner')
    expect(banner).toBeTruthy()
    expect(banner.textContent).toContain('YACHT')
    expect(banner.className).not.toContain('neon-text-strong')
    expect(screen.getByTestId('dice-tray').getAttribute('data-yacht-celebrate')).toBe('true')
  })

  it('결과 덮개는 tone="cozy"이며 신기록엔 긍정 제목("New best!"), 미달엔 "Final score"를 쓴다', async () => {
    await boot()
    playFullGame()
    const overlay = screen.getByTestId('game-over')
    const panel = overlay.querySelector('[data-overlay-panel]') as HTMLElement
    expect(panel.style.color).toBe('rgb(91, 58, 30)')
    expect(overlay.textContent).toContain('New best!')
    expect(overlay.textContent).not.toContain('Game over!')

    // 기존 최고점(350)보다 낮게 끝나면 Final score
    localStorage.setItem(STORAGE_KEY, '350')
    const view2 = render(<GameYahtzee storageKey={STORAGE_KEY} />)
    await act(async () => {})
    const rolls = screen.getAllByRole('button', { name: /roll|no rolls left/i })
    const roll2 = rolls[rolls.length - 1]
    for (const cat of ALL_CATEGORIES) {
      fireEvent.click(roll2)
      const rows = document.querySelectorAll(`[data-testid="score-row"][data-cat="${cat}"]`)
      fireEvent.click(rows[rows.length - 1])
    }
    const overlays = screen.getAllByTestId('game-over')
    const ov2 = overlays[overlays.length - 1]
    expect(ov2.textContent).toContain('Final score')
    expect(ov2.textContent).not.toContain('Game over!')
    view2.unmount()
  })
})

describe('Hb — 탐욕 isBest 제거·상단 63 보너스 진행·결과 격차/목표/복기(#480)', () => {
  it('굴린 뒤에도 어떤 스코어카드 행도 탐욕 호박색(neon-amber) 발광을 쓰지 않는다', async () => {
    await boot()
    fireEvent.click(rollButton())
    for (const row of screen.getAllByTestId('score-row')) {
      expect(row.getAttribute('style') ?? '').not.toContain('neon-amber')
      expect(row.getAttribute('style') ?? '').not.toContain('251,191,36')
    }
  })

  it('상단 63 보너스 진행 바(upper-bonus-bar)와 잔여 점수가 상단 영역에 표시된다', async () => {
    await boot()
    const tracker = screen.getByTestId('upper-bonus')
    const bar = screen.getByTestId('upper-bonus-bar')
    expect(tracker.contains(bar)).toBe(true)
    expect(tracker.textContent).toContain('+35')
    expect(tracker.textContent).toContain('63')
  })

  it('결과 덮개에 이전 최고점 격차·다음 목표·View scorecard/Show result 복기 토글이 있고 Confetti 중복 실행 0', async () => {
    localStorage.setItem(STORAGE_KEY, '245')
    await boot()
    const total = playFullGame()
    expect(total).toBeLessThan(245)

    const delta = screen.getByTestId('yz-best-delta')
    expect(delta.textContent).toContain(`${245 - total}`)
    expect(delta.textContent).toContain('245')
    expect(screen.getByTestId('yz-next-goal').textContent?.length).toBeGreaterThan(10)
    expect(confetti.bursts).toBe(1)

    // View scorecard → 덮개 숨김 + Show result 표시
    fireEvent.click(screen.getByTestId('yz-view-scorecard'))
    expect(screen.getByTestId('game-over').closest('[hidden]')).not.toBeNull()
    expect(screen.getByTestId('yz-show-result')).toBeTruthy()

    // Show result → 덮개 재표시, Confetti 중복 발사 0
    fireEvent.click(screen.getByTestId('yz-show-result'))
    expect(screen.getByTestId('game-over').closest('[hidden]')).toBeNull()
    expect(confetti.bursts).toBe(1)
  })
})

describe('Hc — 1줄 헤더·ROLL 44px·360 축약 문구·2탭 리셋·reduced-motion float 0(#480)', () => {
  it('GameShell compactHeader(1줄 헤더 + New game ghost 톤) 및 ROLL 버튼 min-h-11', async () => {
    await boot()
    expect(screen.getByTestId('game-shell-header')).toHaveClass('flex-nowrap', 'min-h-11')
    const ng = headerNewGameButton()
    expect(ng).toHaveClass('whitespace-nowrap')
    expect(ng.className).not.toContain('bg-accent')
    expect(rollButton().className).toContain('min-h-11')
  })

  it('threeKind/fourKind 보조 문구가 360 말줄임 방지 축약형이다', async () => {
    await boot()
    expect(scoreRow('threeKind').textContent).not.toContain('Sum of all · 3 alike')
    expect(scoreRow('fourKind').textContent).not.toContain('Sum of all · 4 alike')
  })

  it('진행 중 New game은 2탭 확인을 거치고, 미시작·종료 상태에선 즉시 초기화한다', async () => {
    await boot()
    // 미시작(Turn 1, unrolled): 확인 없이 즉시
    fireEvent.click(headerNewGameButton())
    expect(screen.queryByTestId('yz-reset-confirm')).toBeNull()

    // 1턴 득점 후 진행 중: 1탭 시 확인 바 표시, 점수 유지
    fireEvent.click(rollButton())
    fireEvent.click(scoreRow('chance'))
    const scoreBefore = screen.getByTestId('score').textContent
    expect(Number(scoreBefore)).toBeGreaterThan(0)
    expect(screen.getByTestId('turn').textContent).toBe('2/13')

    fireEvent.click(headerNewGameButton())
    expect(screen.getByTestId('yz-reset-confirm')).toBeTruthy()
    expect(screen.getByTestId('score').textContent).toBe(scoreBefore)
    expect(screen.getByTestId('turn').textContent).toBe('2/13')

    // Keep playing → 취소, 진행 유지
    fireEvent.click(screen.getByRole('button', { name: /keep playing/i }))
    expect(screen.queryByTestId('yz-reset-confirm')).toBeNull()
    expect(screen.getByTestId('turn').textContent).toBe('2/13')

    // 다시 눌러 Reset 확인 → Turn 1/13·Total 0 초기화
    fireEvent.click(headerNewGameButton())
    fireEvent.click(screen.getByRole('button', { name: /^reset$/i }))
    expect(screen.queryByTestId('yz-reset-confirm')).toBeNull()
    expect(screen.getByTestId('score').textContent).toBe('0')
    expect(screen.getByTestId('turn').textContent).toBe('1/13')

    // 13턴 종료 뒤에는 확인 없이 즉시 초기화
    playFullGame()
    fireEvent.click(headerNewGameButton())
    expect(screen.queryByTestId('yz-reset-confirm')).toBeNull()
    expect(screen.getByTestId('score').textContent).toBe('0')
    expect(screen.getByTestId('turn').textContent).toBe('1/13')
  })

  it('reduced-motion에서 여러 턴 득점해도 .anim-float 스팬이 누적되지 않는다(0개)', async () => {
    reducedMock.value = true
    await boot()
    for (const cat of ['chance', 'ones', 'twos', 'threes'] as const) {
      fireEvent.click(rollButton())
      fireEvent.click(scoreRow(cat))
    }
    expect(document.querySelectorAll('.anim-float')).toHaveLength(0)
  })

  it('키보드 회귀: 하위 버튼(Die·ScoreRow·오버레이 Play again/View scorecard)의 Enter/Space를 보드가 가로채지 않는다', async () => {
    vi.useRealTimers()
    const user = userEvent.setup()
    await boot()

    // 보드 자체에 포커스가 있을 때 Space → 정상 굴림 (rollsLeft 3 → 2)
    const board = screen.getByTestId('yahtzee-board')
    board.focus()
    await user.keyboard(' ')
    expect(rollButton().textContent).toContain('2 left')

    // Die 버튼에 포커스가 있을 때 Enter/Space → 홀드 토글, 재굴림(onRoll) 호출 안 함
    const die0 = screen.getAllByTestId('die')[0]
    die0.focus()
    await user.keyboard('{Enter}')
    expect(die0.getAttribute('data-held')).toBe('true')
    expect(rollButton().textContent).toContain('2 left')
    await user.keyboard(' ')
    expect(die0.getAttribute('data-held')).toBe('false')
    expect(rollButton().textContent).toContain('2 left')

    // ScoreRow 버튼에 포커스가 있을 때 Enter → 해당 칸 기록(Turn 1/13 → 2/13), 재굴림 안 함
    const chanceRow = scoreRow('chance')
    chanceRow.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByTestId('turn').textContent).toBe('2/13')
    expect(chanceRow.getAttribute('data-used')).toBe('true')

    // 나머지 12턴 완료 후 결과 오버레이에서 View scorecard(Space) · Play again(Enter) 키보드 활성화
    for (const cat of ALL_CATEGORIES.filter((c) => c !== 'chance')) {
      fireEvent.click(rollButton())
      fireEvent.click(scoreRow(cat))
    }
    expect(screen.getByTestId('game-over')).toBeTruthy()

    const viewBtn = screen.getByTestId('yz-view-scorecard')
    viewBtn.focus()
    await user.keyboard(' ')
    expect(screen.getByTestId('game-over').closest('[hidden]')).not.toBeNull()

    fireEvent.click(screen.getByTestId('yz-show-result'))
    const playAgainBtn = screen.getByRole('button', { name: 'Play again' })
    playAgainBtn.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByTestId('score').textContent).toBe('0')
    expect(screen.getByTestId('turn').textContent).toBe('1/13')
  })

  it('진행 중 New game 확인 바가 헤더 클릭 직후·확인 바 버튼 포커스 상태에서도 Escape로 닫힌다', async () => {
    await boot()
    fireEvent.click(rollButton())
    fireEvent.click(scoreRow('chance'))

    // 헤더 New game 클릭 직후 (포커스가 보드 밖/body에 있을 때) Escape → 닫힘
    fireEvent.click(headerNewGameButton())
    expect(screen.getByTestId('yz-reset-confirm')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('yz-reset-confirm')).toBeNull()

    // 확인 바 내부 버튼(Keep playing)에 포커스가 있을 때 Escape → 닫힘
    fireEvent.click(headerNewGameButton())
    const keepBtn = screen.getByRole('button', { name: /keep playing/i })
    keepBtn.focus()
    fireEvent.keyDown(keepBtn, { key: 'Escape' })
    expect(screen.queryByTestId('yz-reset-confirm')).toBeNull()
    expect(screen.getByTestId('turn').textContent).toBe('2/13')
  })

  it('Die 버튼은 호두나무 트레이 위 고대비 포커스 링(#f6d878)을 명시한다', async () => {
    await boot()
    const die = screen.getAllByTestId('die')[0]
    expect(die.className).toContain('focus-visible:ring-[#f6d878]')
  })
})

describe('사후 블라인드 지적 3건 회귀 검증(#881 후속 폴리시)', () => {
  it('best=245 기록 보유자가 낮은 점수로 종료하면 150+ 모순 목표 대신 best 245 돌파 목표를 표시한다', async () => {
    localStorage.setItem(STORAGE_KEY, '245')
    await boot()
    const total = playFullGame()
    expect(total).toBeLessThan(150)

    const nextGoal = screen.getByTestId('yz-next-goal').textContent ?? ''
    expect(nextGoal).not.toContain('150+')
    expect(nextGoal).toContain('245')
    expect(nextGoal.toLowerCase()).toContain('best')
  })

  it('YACHT! +50 연출: 🌸/bloom 아이콘 0·커스텀 SVG 사용·헤더 밖 +50 누출 0·배너 활성 중 press ROLL 모순 제거 및 종료 후 복귀', async () => {
    // 시드 253 → 첫 굴림 [3,3,3,3,3]
    vi.setSystemTime(253)
    await boot()
    fireEvent.click(rollButton())
    fireEvent.click(scoreRow('yahtzee'))

    const board = screen.getByTestId('yahtzee-board')
    const header = screen.getByTestId('game-shell-header')
    const banner = screen.getByTestId('yacht-banner')

    // (a) 🌸 이모지·bloom 꽃 글리프 제거, 커스텀 인라인 SVG(왕관·별) 사용
    expect(board.textContent).not.toContain('🌸')
    expect(banner.querySelector('[data-glyph="bloom"]')).toBeNull()
    expect(board.querySelector('[data-glyph="bloom"]')).toBeNull()
    expect(banner.querySelector('[data-testid="yacht-crown-icon"]')).toBeTruthy()
    expect(banner.querySelector('[data-testid="yacht-star-icon"]')).toBeTruthy()

    // (b) 헤더(.anim-float) 밖으로 +50이 새어 나가지 않으며 보드는 overflow-hidden으로 내부 안전 영역을 유지한다
    expect(header.querySelectorAll('.anim-float')).toHaveLength(0)
    expect(board.className).toContain('overflow-hidden')

    // (c) 배너가 ROLL 자리를 대체하는 동안 하단 힌트에 모순되는 press ROLL 문구가 나오지 않는다
    const hintWhileBanner = screen.getByTestId('yz-hint').textContent ?? ''
    expect(hintWhileBanner).not.toMatch(/press\s+ROLL/i)
    expect(hintWhileBanner).toContain('Yacht')

    // 배너 종료(1600ms) 후 ROLL 버튼과 press ROLL 안내가 정상 복귀한다
    await act(async () => {
      vi.advanceTimersByTime(1600)
    })
    expect(screen.queryByTestId('yacht-banner')).toBeNull()
    expect(rollButton()).toBeTruthy()
    expect(screen.getByTestId('yz-hint').textContent ?? '').toContain('press ROLL')
  })

  it('일반 득점 플로트는 헤더 밖으로 새지 않고 보드(yahtzee-board) 내부 안전 영역에 머문다', async () => {
    await boot()
    fireEvent.click(rollButton())
    fireEvent.click(scoreRow('chance'))

    const board = screen.getByTestId('yahtzee-board')
    const header = screen.getByTestId('game-shell-header')
    expect(header.querySelectorAll('.anim-float')).toHaveLength(0)

    const floatEl = screen.getByTestId('yz-score-float')
    expect(board.contains(floatEl)).toBe(true)
    expect(floatEl.textContent).toMatch(/^\+\d+$/)
  })

  it('결과 화면 하단 안내 문구는 390px 한 줄 수용을 위해 간결하며 끝단 잘림 유발 장문 문구를 쓰지 않는다', async () => {
    localStorage.setItem(STORAGE_KEY, '245')
    await boot()
    const total = playFullGame()

    const hintText = screen.getByTestId('yz-hint').textContent ?? ''
    expect(hintText).toContain(String(total))
    expect(hintText).not.toContain('inspect scorecard')
    expect(hintText.length).toBeLessThanOrEqual(46)
  })
})
