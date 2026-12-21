import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'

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

const reducedMock = vi.hoisted(() => ({ value: false }))
vi.mock('@/lib/useReducedMotion', () => ({
  useReducedMotion: () => ({
    reduced: reducedMock.value,
    reducedRef: { current: reducedMock.value },
  }),
}))

import { GameGridlock } from './GameGridlock'
import { recordFinish } from '@/lib/gameStats'

const STORAGE_KEY = 'best:gridlock'

let now = 1000
let hidden = false

function advance(ms: number) {
  // Step in small chunks so the 40ms interval sees a moving clock.
  for (let t = 0; t < ms; t += 40) {
    now += 40
    act(() => {
      vi.advanceTimersByTime(40)
    })
  }
}

function setHidden(h: boolean) {
  hidden = h
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

function vehiclesMoved(ms: number): boolean {
  const before = document.querySelector('[data-testid="gridlock-board"]')!.innerHTML
  advance(ms)
  const after = document.querySelector('[data-testid="gridlock-board"]')!.innerHTML
  return before !== after
}

function headerNewGameButton(): HTMLButtonElement {
  const header = screen.getByTestId('game-shell-header')
  const btn = header.querySelector('button:last-child')
  if (!(btn instanceof HTMLButtonElement)) throw new Error('Header New game button not found')
  return btn
}

/** 한 차선만 고정해 교차 통과 득점 후 다른 차선 시간초과로 종료한다. */
function runUntilTimeout(): number {
  fireEvent.keyDown(document.body, { key: 'ArrowUp' })
  for (let i = 0; i < 120; i++) {
    if (screen.queryByTestId('game-over')) break
    advance(200)
  }
  return Number(screen.getByTestId('score').textContent)
}

/** 중앙 교차점이 점유된 순간 대기 중인 다른 차선으로 전환해 충돌 종료를 유도한다. */
function runUntilCrash(): number {
  fireEvent.keyDown(document.body, { key: 'ArrowUp' })
  const lanes: Array<'N' | 'S' | 'E' | 'W'> = ['N', 'S', 'E', 'W']
  for (let i = 0; i < 200; i++) {
    if (screen.queryByTestId('game-over')) break
    const center = screen.getByTestId('gridlock-intersection')
    if (center.hasAttribute('data-occupied')) {
      for (const lane of lanes) {
        const laneEl = screen.getByTestId(`gridlock-lane-${lane}`)
        if (laneEl.hasAttribute('data-active')) continue
        const waiting = laneEl.querySelector('[data-testid="gridlock-vehicle"][data-state="waiting"], [data-testid="gridlock-vehicle"][data-state="urgent"]')
        if (waiting) {
          fireEvent.click(laneEl)
          advance(400)
          break
        }
      }
    }
    advance(160)
  }
  return Number(screen.getByTestId('score').textContent)
}

describe('GameGridlock', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    now = 1000
    hidden = false
    reducedMock.value = false
    confetti.bursts = 0
    vi.mocked(recordFinish).mockClear()
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'] })
    vi.setSystemTime(1797897600000)
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  describe('기존 동작·저장 PLAIN NUMBER·recordFinish·새 키 0 호환 (origin/main 통과 검증)', () => {
    it('waits for the first input before the clock runs', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      expect(screen.getByTestId('gridlock-ready')).toBeInTheDocument()
      expect(vehiclesMoved(3000)).toBe(false)
    })

    it('arrow keys work with focus on <body> (window listener) and start the game', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      expect(document.activeElement).toBe(document.body)
      fireEvent.keyDown(document.body, { key: 'ArrowRight' })
      expect(screen.getByTestId('gridlock-lane-E')).toHaveAttribute('data-active')
      expect(screen.queryByTestId('gridlock-ready')).not.toBeInTheDocument()
      expect(vehiclesMoved(3000)).toBe(true)
    })

    it('pauses when the tab is hidden and can resume afterwards (no permanent freeze)', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      fireEvent.keyDown(document.body, { key: 'ArrowUp' })
      advance(600)

      setHidden(true)
      setHidden(false)
      expect(screen.getByTestId('gridlock-paused')).toBeInTheDocument()
      expect(vehiclesMoved(3000)).toBe(false)

      fireEvent.click(screen.getByRole('button', { name: /resume/i }))
      expect(screen.queryByTestId('gridlock-paused')).not.toBeInTheDocument()
      expect(vehiclesMoved(3000)).toBe(true)
    })

    it('a lane key also resumes from pause', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      fireEvent.keyDown(document.body, { key: 'ArrowUp' })
      setHidden(true)
      setHidden(false)
      fireEvent.keyDown(document.body, { key: 'ArrowDown' })
      expect(screen.queryByTestId('gridlock-paused')).not.toBeInTheDocument()
      expect(vehiclesMoved(3000)).toBe(true)
    })

    it('ignores keys typed into inputs', () => {
      render(
        <>
          <input data-testid="other-input" />
          <GameGridlock storageKey={STORAGE_KEY} />
        </>,
      )
      fireEvent.keyDown(screen.getByTestId('other-input'), { key: 'ArrowRight' })
      expect(screen.getByTestId('gridlock-ready')).toBeInTheDocument()
    })

    it('교차 통과 득점 후 시간 초과 종료 시 best:gridlock PLAIN NUMBER 저장·recordFinish 1회·새 저장 키 0', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      const score = runUntilTimeout()
      expect(score).toBeGreaterThan(0)
      expect(screen.getByTestId('game-over')).toBeInTheDocument()
      expect(localStorage.getItem(STORAGE_KEY)).toBe(String(score))
      expect(localStorage.getItem(STORAGE_KEY)).toMatch(/^\d+$/)
      expect(vi.mocked(recordFinish).mock.calls).toEqual([['gridlock']])
      expect(Object.keys(localStorage).sort()).toEqual(['best:gridlock', 'stats:gridlock'])
    })

    it('기존 최고점보다 낮으면 localStorage 최고점을 덮어쓰지 않는다', () => {
      localStorage.setItem(STORAGE_KEY, '25')
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      expect(screen.getByTestId('best').textContent).toBe('25')
      const score = runUntilTimeout()
      expect(score).toBeLessThan(25)
      expect(localStorage.getItem(STORAGE_KEY)).toBe('25')
      expect(screen.getByTestId('best').textContent).toBe('25')
    })

    it('교차점 점유 중 대기 차선으로 전환하면 충돌 종료(data-crash)를 기록한다', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      runUntilCrash()
      expect(screen.getByTestId('game-over')).toBeInTheDocument()
      expect(screen.getByTestId('gridlock-intersection')).toHaveAttribute('data-crash')
    })
  })

  describe('Ha — 정원 교차로·방향별 SVG 차량/신호등·대기 게이지·점유 시각화·tone="cozy"', () => {
    it('정원 보드 속성·OS 이모지(🚗/💥) 0건·방향별 회전 SVG 차량과 정지선 신호등을 렌더한다', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      const board = screen.getByTestId('gridlock-board')
      expect(board.getAttribute('data-gl-board')).toBe('garden')
      expect(board.textContent).not.toMatch(/[🚗💥]/)

      fireEvent.keyDown(document.body, { key: 'ArrowUp' })
      advance(3200)
      expect(board.textContent).not.toMatch(/[🚗💥]/)
      const vehicles = screen.getAllByTestId('gridlock-vehicle')
      expect(vehicles.length).toBeGreaterThan(0)
      for (const v of vehicles) {
        expect(v.querySelector('svg')).not.toBeNull()
        expect(v.hasAttribute('data-facing')).toBe(true)
      }
      // 4개 차선 모두 정지선 신호 표식 보유
      expect(board.querySelectorAll('[data-testid="gridlock-signal"]')).toHaveLength(4)
    })

    it('정지선 대기 차량은 waitTicks 비율 대기 게이지(gridlock-wait-gauge)를 표시하고 대기할수록 증가한다', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      fireEvent.keyDown(document.body, { key: 'ArrowUp' })
      let gauge: Element | null = null
      for (let i = 0; i < 60; i++) {
        advance(200)
        gauge = document.querySelector('[data-testid="gridlock-wait-gauge"]')
        if (gauge) break
      }
      expect(gauge).not.toBeNull()
      // 정지선 도착 직후 cooldown을 지나 대기 틱이 쌓이면 게이지 비율이 증가한다
      advance(2000)
      const activeGauge = document.querySelector('[data-testid="gridlock-wait-gauge"]')
      expect(activeGauge).not.toBeNull()
      expect(Number(activeGauge?.getAttribute('data-percent'))).toBeGreaterThan(0)
    })

    it('충돌 시에도 OS 💥 이모지 대신 손그림 SVG 충돌 표식과 tone="cozy" 결과 덮개를 쓴다', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      runUntilCrash()
      const board = screen.getByTestId('gridlock-board')
      expect(board.textContent).not.toMatch(/[🚗💥]/)
      expect(screen.getByTestId('gridlock-intersection').querySelector('svg')).not.toBeNull()

      const overlay = screen.getByTestId('game-over')
      const panel = overlay.querySelector('[data-overlay-panel]') as HTMLElement
      expect(panel.style.color).toBe('rgb(91, 58, 30)')
    })
  })

  describe('Hb — 중앙 공백 해소·44px 터치·W 충돌 해소·모바일 힌트·알약 분리·compactHeader·UX #8·reduced-motion', () => {
    it('grid-cols-[auto_auto_auto] 구조, 4개 차선 모두 눌림 피드백(btn-press), 좌측 W 라벨 제거(화살표 사용)', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      const grid = screen.getByRole('group', { name: /gridlock intersection/i })
      expect(grid.className).toContain('grid-cols-[auto_auto_auto]')
      expect(grid.className).toContain('grid-rows-[auto_auto_auto]')

      for (const lane of ['N', 'S', 'E', 'W'] as const) {
        const btn = screen.getByTestId(`gridlock-lane-${lane}`)
        expect(btn.className).toContain('btn-press')
      }
      // 좌측 차선 내부에 W 문자 대신 ← 화살표 사용(WASD W 충돌 해소)
      expect(screen.getByTestId('gridlock-lane-W').textContent).toContain('←')
      expect(screen.getByTestId('gridlock-lane-W').textContent).not.toContain('W')
    })

    it('ready/paused 알약이 절대 위치로 보드 위를 덮지 않으며 Resume 버튼이 min-h-11이고, 플레이 중 모바일 탭 안내가 유지된다', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      const ready = screen.getByTestId('gridlock-ready')
      expect(ready.className).not.toContain('absolute')

      fireEvent.keyDown(document.body, { key: 'ArrowUp' })
      // 플레이 중에도 터치(Tap) 안내 유지
      expect(document.body.textContent).toMatch(/tap a lane/i)

      setHidden(true)
      setHidden(false)
      const paused = screen.getByTestId('gridlock-paused')
      expect(paused.className).not.toContain('absolute')
      const resumeBtn = screen.getByRole('button', { name: /resume/i })
      expect(resumeBtn.className).toContain('min-h-11')
      expect(resumeBtn.className).toContain('btn-press')
    })

    it('GameShell compactHeader(1줄) + ghost New game 톤을 사용한다', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      expect(screen.getByTestId('game-shell-header')).toHaveClass('flex-nowrap', 'min-h-11')
      const ng = headerNewGameButton()
      expect(ng).toHaveClass('whitespace-nowrap')
      expect(ng.className).not.toContain('bg-accent')
    })

    it('진행 중 New game 및 R키는 2탭 확인(gl-reset-confirm)을 거치고 Escape로 닫히며, 미시작·종료 후엔 즉시 초기화한다', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      // 미시작: 즉시
      fireEvent.click(headerNewGameButton())
      expect(screen.queryByTestId('gl-reset-confirm')).toBeNull()

      // 진행 중(1점 이상 또는 tick > 0)
      fireEvent.keyDown(document.body, { key: 'ArrowUp' })
      advance(3000)

      // 헤더 New game 1탭 → 확인 바 표시, 게임 유지
      fireEvent.click(headerNewGameButton())
      expect(screen.getByTestId('gl-reset-confirm')).toBeInTheDocument()
      expect(screen.queryByTestId('gridlock-ready')).toBeNull()

      // Escape window 리스너로 닫힘
      fireEvent.keyDown(window, { key: 'Escape' })
      expect(screen.queryByTestId('gl-reset-confirm')).toBeNull()

      // R키 1탭 → 무확인 즉시 초기화 방지, 확인 바 표시
      fireEvent.keyDown(document.body, { key: 'r' })
      expect(screen.getByTestId('gl-reset-confirm')).toBeInTheDocument()

      // Reset 클릭 → 초기화(ready 복귀, 점수 0)
      fireEvent.click(screen.getByRole('button', { name: /^reset$/i }))
      expect(screen.queryByTestId('gl-reset-confirm')).toBeNull()
      expect(screen.getByTestId('gridlock-ready')).toBeInTheDocument()
      expect(screen.getByTestId('score').textContent).toBe('0')

      // 종료(gameover) 상태에서는 New game 클릭 시 확인 바 없이 즉시 초기화한다
      runUntilTimeout()
      expect(screen.getByTestId('game-over')).toBeInTheDocument()
      fireEvent.click(headerNewGameButton())
      expect(screen.queryByTestId('gl-reset-confirm')).toBeNull()
      expect(screen.queryByTestId('game-over')).toBeNull()
      expect(screen.getByTestId('gridlock-ready')).toBeInTheDocument()
      expect(screen.getByTestId('score').textContent).toBe('0')
    })

    it('진행 중 confirmReset을 연 채 시간이 흘러도 R 재입력 또는 차선 입력으로 닫을 때 틱 폭주가 발생하지 않는다', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      // 정지선에 대기 차량이 생길 때까지 진행
      fireEvent.keyDown(document.body, { key: 'ArrowUp' })
      for (let i = 0; i < 60; i++) {
        advance(200)
        if (document.querySelector('[data-testid="gridlock-wait-gauge"]')) break
      }
      expect(document.querySelector('[data-testid="gridlock-wait-gauge"]')).not.toBeNull()

      // 1) R키로 confirmReset 열기 → maxWaitTicks(6.75s)를 훌쩍 넘는 10초 경과 → R 재입력으로 닫기
      fireEvent.keyDown(document.body, { key: 'r' })
      expect(screen.getByTestId('gl-reset-confirm')).toBeInTheDocument()
      const percentBeforeR = Number(
        document.querySelector('[data-testid="gridlock-wait-gauge"]')?.getAttribute('data-percent') ?? '0',
      )
      advance(10_000)
      fireEvent.keyDown(document.body, { key: 'r' })
      expect(screen.queryByTestId('gl-reset-confirm')).toBeNull()
      // 닫은 직후 120ms(< TICK_INTERVAL_MS 150ms) 동안 틱 폭주·즉시 종료가 없어야 한다
      advance(120)
      expect(screen.queryByTestId('game-over')).toBeNull()
      const percentAfterR = Number(
        document.querySelector('[data-testid="gridlock-wait-gauge"]')?.getAttribute('data-percent') ?? '0',
      )
      expect(percentAfterR).toBe(percentBeforeR)

      // 2) New game으로 confirmReset 열기 → 10초 경과 → 차선 입력(ArrowUp)으로 닫기
      fireEvent.click(headerNewGameButton())
      expect(screen.getByTestId('gl-reset-confirm')).toBeInTheDocument()
      advance(10_000)
      fireEvent.keyDown(document.body, { key: 'ArrowUp' })
      expect(screen.queryByTestId('gl-reset-confirm')).toBeNull()
      advance(120)
      expect(screen.queryByTestId('game-over')).toBeNull()
      const percentAfterLane = Number(
        document.querySelector('[data-testid="gridlock-wait-gauge"]')?.getAttribute('data-percent') ?? '0',
      )
      expect(percentAfterLane).toBe(percentAfterR)
    })

    it('prefers-reduced-motion: reduce에서 여러 번 득점해도 .anim-float 및 보드 내 +1 팝업이 누적되지 않는다(0개)', () => {
      reducedMock.value = true
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      fireEvent.keyDown(document.body, { key: 'ArrowUp' })
      for (let i = 0; i < 80; i++) {
        if (Number(screen.getByTestId('score').textContent) >= 2 || screen.queryByTestId('game-over')) break
        advance(200)
      }
      expect(Number(screen.getByTestId('score').textContent)).toBeGreaterThanOrEqual(1)
      expect(document.querySelectorAll('.anim-float')).toHaveLength(0)
      expect(screen.queryAllByTestId('gridlock-score-float')).toHaveLength(0)
    })
  })

  describe('Hc — 결과 격차·다음 목표·교차로 복기·CTA 통일·충돌 신기록 톤 정돈', () => {
    it('기존 최고점 미달 시 격차(gl-best-delta)·다음 목표(gl-next-goal)·View intersection↔Show result 복기 토글이 동작한다', () => {
      localStorage.setItem(STORAGE_KEY, '25')
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      const score = runUntilTimeout()
      expect(score).toBeLessThan(25)

      const delta = screen.getByTestId('gl-best-delta')
      expect(delta.textContent).toContain(`${25 - score} behind best (25)`)
      const goal = screen.getByTestId('gl-next-goal')
      expect(goal.textContent).toContain('Next goal:')

      // 상단 헤더는 New game, 중앙 주 CTA는 Play again (Play again/Try again 중복 불일치 해소)
      expect(headerNewGameButton().textContent).toBe('New game')
      const overlay = screen.getByTestId('game-over')
      expect(overlay.textContent).toContain('Play again')
      expect(overlay.textContent).not.toContain('Try again')

      // View intersection → 덮개 숨김 + Show result 표시
      fireEvent.click(screen.getByTestId('gl-view-intersection'))
      expect(screen.getByTestId('game-over').closest('[hidden]')).not.toBeNull()
      expect(screen.getByTestId('gl-show-result')).toBeInTheDocument()

      // Show result → 덮개 재표시
      fireEvent.click(screen.getByTestId('gl-show-result'))
      expect(screen.getByTestId('game-over').closest('[hidden]')).toBeNull()
      expect(confetti.bursts).toBe(0)
    })

    it('충돌 패배 신기록 시 정직한 충돌 제목을 쓰고 과도한 승리 Confetti를 터뜨리지 않으며 신기록 배지를 분리 표시한다', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      const score = runUntilCrash()
      expect(score).toBeGreaterThan(0)
      const overlay = screen.getByTestId('game-over')
      // 정직한 결과 제목 + 신기록 배지 분리
      expect(overlay.getAttribute('aria-label')).toMatch(/crash/i)
      expect(screen.getByTestId('gl-new-best-badge')).toBeInTheDocument()
      expect(confetti.bursts).toBe(0)
    })
  })

  describe('사후 블라인드 지적 3건 회귀 검증 — +1 보드 내부 마운트·타임아웃 코칭 분기·키캡/게이지 정렬', () => {
    it('득점 시 +1 팝업은 헤더 바깥(.anim-float)이 아닌 게임 보드 내부(gridlock-board 안 교차로 중앙)에 마운트되고 안전 클립된다', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      const board = screen.getByTestId('gridlock-board')
      expect(board.className).toContain('overflow-hidden')

      fireEvent.keyDown(document.body, { key: 'ArrowUp' })
      let floatEl: HTMLElement | null = null
      for (let i = 0; i < 80; i++) {
        advance(160)
        floatEl = screen.queryByTestId('gridlock-score-float')
        if (floatEl) break
      }
      expect(floatEl).not.toBeNull()
      expect(floatEl?.textContent).toBe('+1')
      // 게임 보드(gridlock-board) 내부 및 교차로 중앙(gridlock-intersection) 안에 마운트
      expect(board.contains(floatEl)).toBe(true)
      expect(screen.getByTestId('gridlock-intersection').contains(floatEl)).toBe(true)
      // 헤더 상단 이탈 유발 .anim-float는 0건
      expect(document.querySelectorAll('.anim-float')).toHaveLength(0)

      // 720ms 뒤 자동 정리(누적 0)
      advance(800)
      expect(screen.queryAllByTestId('gridlock-score-float')).toHaveLength(0)
    })

    it('타임아웃 패배(Lane timed out) 시 충돌 팁이 아닌 타임아웃 전용 코칭을 출력하고 기존 기록보다 낮은 과거 목표를 제시하지 않는다', () => {
      localStorage.setItem(STORAGE_KEY, '25')
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      const score = runUntilTimeout()
      expect(score).toBeLessThan(25)

      const overlay = screen.getByTestId('game-over')
      expect(overlay.getAttribute('aria-label')).toMatch(/timed out/i)
      const goalText = screen.getByTestId('gl-next-goal').textContent ?? ''
      expect(goalText).toMatch(/urgent lanes/i)
      expect(goalText).toMatch(/wait bar/i)
      expect(goalText).not.toMatch(/crossing to clear/i)
      expect(goalText).toContain('new best (26)')
      expect(goalText).not.toContain('10+')
    })

    it('충돌 패배(Crash at crossing) 시 교차로 비움 대기 코칭을 출력한다', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      runUntilCrash()
      const overlay = screen.getByTestId('game-over')
      expect(overlay.getAttribute('aria-label')).toMatch(/crash/i)
      const goalText = screen.getByTestId('gl-next-goal').textContent ?? ''
      expect(goalText).toMatch(/crossing to clear/i)
      expect(goalText).not.toMatch(/wait bar/i)
    })

    it('4개 차선 모두 입력 키캡 배지(gridlock-keycap-*)를 렌더하고 대기 게이지는 차량 중앙축을 밀지 않는 absolute 배치다', () => {
      render(<GameGridlock storageKey={STORAGE_KEY} />)
      const expectedArrows: Record<'N' | 'S' | 'E' | 'W', string> = {
        N: '↑',
        S: '↓',
        E: '→',
        W: '←',
      }
      for (const lane of ['N', 'S', 'E', 'W'] as const) {
        const keycap = screen.getByTestId(`gridlock-keycap-${lane}`)
        expect(keycap.textContent).toBe(expectedArrows[lane])
        expect(keycap.className).toContain('border')
        expect(keycap.style.backgroundColor).not.toBe('')
        expect(screen.getByTestId(`gridlock-lane-${lane}`).contains(keycap)).toBe(true)
      }

      // 대기 차량 생성 후 게이지가 absolute 오버레이로 배치되어 차량을 중앙축에서 밀어내지 않음 검증
      fireEvent.keyDown(document.body, { key: 'ArrowUp' })
      let gauge: HTMLElement | null = null
      for (let i = 0; i < 60; i++) {
        advance(200)
        gauge = document.querySelector('[data-testid="gridlock-wait-gauge"]')
        if (gauge) break
      }
      expect(gauge).not.toBeNull()
      expect(gauge?.className).toContain('absolute')
      const vehicle = gauge?.closest('[data-testid="gridlock-vehicle"]')
      expect(vehicle?.className).toContain('relative')
    })
  })
})
