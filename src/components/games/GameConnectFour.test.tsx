import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
vi.mock('@/lib/gameStats', async (orig) => {
  const real = await orig<typeof import('@/lib/gameStats')>()
  return { ...real, recordResult: vi.fn(real.recordResult) }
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

import { GameConnectFour } from './GameConnectFour'
import { recordResult } from '@/lib/gameStats'

const STORAGE_KEY = 'best:connect-four'
// Easy + Math.random = () => 0 에서 42알 무승부로 끝나는 결정적 21수 (카드 584)
const DRAW_SEQ = [0, 0, 0, 2, 2, 2, 1, 4, 4, 4, 2, 6, 3, 3, 6, 4, 6, 5, 5, 5, 6]

const colButtons = () =>
  Array.from({ length: 7 }, (_, i) => {
    const all = screen.getAllByRole('button', { name: new RegExp(`^Drop a disc in column ${i + 1}$`) })
    return all[all.length - 1] as HTMLButtonElement
  })

const visibleOverlay = () =>
  ['c4-result-win', 'c4-result-lose', 'c4-result-draw'].find((id) => {
    const el = screen.queryByTestId(id)
    return el !== null && el.closest('[hidden]') === null
  }) ?? null

async function boot() {
  const view = render(<GameConnectFour storageKey={STORAGE_KEY} />)
  await act(async () => {})
  return view
}

function dropAndWait(col: number, ms = 1200) {
  fireEvent.click(colButtons()[col])
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

function playDeterministicLose() {
  for (let guard = 0; guard < 25 && visibleOverlay() === null; guard++) {
    const enabled = colButtons().findIndex((b) => !b.disabled)
    if (enabled < 0) break
    dropAndWait(enabled)
  }
  act(() => {
    vi.advanceTimersByTime(1500)
  })
  return visibleOverlay()
}

function playDeterministicWin() {
  fireEvent.click(screen.getByRole('button', { name: /^easy$/i }))
  for (const col of [3, 3, 3, 3]) {
    if (visibleOverlay()) break
    dropAndWait(col)
  }
  act(() => {
    vi.advanceTimersByTime(1500)
  })
  return visibleOverlay()
}

function playDeterministicDraw() {
  fireEvent.click(screen.getByRole('button', { name: /^easy$/i }))
  for (const col of DRAW_SEQ) {
    if (visibleOverlay()) break
    dropAndWait(col)
  }
  act(() => {
    vi.advanceTimersByTime(1500)
  })
  return visibleOverlay()
}

let vibrateMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  vi.mocked(recordResult).mockClear()
  soundMock.play.mockClear()
  soundMock.warm.mockClear()
  soundMock.muted = false
  reducedMock.value = false
  confetti.bursts = 0
  vibrateMock = vi.fn(() => true)
  Object.defineProperty(navigator, 'vibrate', { value: vibrateMock, configurable: true, writable: true })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('오답 검사(카드 584) — 기본 난이도·결정적 승패무·저장 키·recordResult 호환', () => {
  it('기본 난이도는 hard이며, 쉬운 난이도 전환이 aria-pressed에 반영된다', async () => {
    await boot()
    const hard = screen.getByRole('button', { name: /^hard$/i })
    const easy = screen.getByRole('button', { name: /^easy$/i })
    expect(hard.getAttribute('aria-pressed')).toBe('true')
    expect(easy.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(easy)
    expect(easy.getAttribute('aria-pressed')).toBe('true')
    expect(hard.getAttribute('aria-pressed')).toBe('false')
  })

  it('결정적 패배(Hard): c4-result-lose, localStorage {"w":0,"l":1,"d":0}, recordResult won:false', async () => {
    await boot()
    expect(playDeterministicLose()).toBe('c4-result-lose')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"w":0,"l":1,"d":0}')
    expect(vi.mocked(recordResult).mock.calls).toEqual([['connect-four', { won: false }]])
  })

  it('결정적 승리(Easy): c4-result-win, localStorage {"w":1,"l":0,"d":0}, recordResult won:true', async () => {
    await boot()
    expect(playDeterministicWin()).toBe('c4-result-win')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"w":1,"l":0,"d":0}')
    expect(vi.mocked(recordResult).mock.calls).toEqual([['connect-four', { won: true }]])
  })

  it('결정적 무승부(Easy): c4-result-draw, localStorage {"w":0,"l":0,"d":1}, recordResult won:false', async () => {
    await boot()
    expect(playDeterministicDraw()).toBe('c4-result-draw')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"w":0,"l":0,"d":1}')
    expect(vi.mocked(recordResult).mock.calls).toEqual([['connect-four', { won: false }]])
  })

  it('새 저장 키 0 — 패·승 두 판 뒤 localStorage 키는 best:connect-four와 stats:connect-four뿐', async () => {
    await boot()
    playDeterministicLose()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    playDeterministicWin()
    expect(Object.keys(localStorage).sort()).toEqual(['best:connect-four', 'stats:connect-four'])
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"w":1,"l":1,"d":0}')
  })
})

describe('Ha — 정원 판·비색각 마커·Draw 중립 덮개(카드 584)', () => {
  it('착수한 디스크에 비색각 구분 마커(player/cpu SVG)와 정원 판 속성이 붙는다', async () => {
    await boot()
    expect(screen.getByTestId('c4-board').getAttribute('data-c4-board')).toBe('garden')
    dropAndWait(3)
    expect(document.querySelectorAll('[data-c4-marker="player"]').length).toBeGreaterThanOrEqual(1)
    expect(document.querySelectorAll('[data-c4-marker="cpu"]').length).toBeGreaterThanOrEqual(1)
  })

  it('무승부 덮개는 lose가 아닌 draw 중립 스타일과 정직한 문구를 사용한다', async () => {
    await boot()
    expect(playDeterministicDraw()).toBe('c4-result-draw')
    const drawOverlay = screen.getByTestId('c4-result-draw')
    expect(drawOverlay.querySelector('[data-c4-variant="draw"]')).toBeTruthy()
    const panel = drawOverlay.querySelector('[data-overlay-panel]') as HTMLElement
    expect(panel.style.color).not.toBe('var(--neon-red)')
    expect(drawOverlay.textContent).toContain('Draw')
    expect(drawOverlay.textContent).toContain('Board full')
  })
})

describe('Hb — 터치 44px·안전 리셋·끝판 복기·키보드·오디오 워밍/햅틱(카드 584)', () => {
  it('난이도 칩이 44px 터치 높이(min-h-11)를 가지며 열당 버튼이 1개다(22px 화살표 버튼 제거)', async () => {
    await boot()
    const easy = screen.getByRole('button', { name: /^easy$/i })
    const hard = screen.getByRole('button', { name: /^hard$/i })
    expect(easy.className).toContain('min-h-11')
    expect(hard.className).toContain('min-h-11')
    for (let i = 1; i <= 7; i++) {
      expect(screen.getAllByRole('button', { name: new RegExp(`^Drop a disc in column ${i}$`) })).toHaveLength(1)
    }
  })

  it('진행 중 New Game은 확인을 거치고, 빈 판·게임 종료 때는 즉시 초기화한다', async () => {
    await boot()
    // 0수일 때는 확인 없이 즉시
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    expect(screen.queryByTestId('c4-reset-confirm')).toBeNull()

    // 1수 둔 진행 중에는 확인 바 표시, 판 유지
    dropAndWait(3)
    expect(document.querySelectorAll('[data-c4-disc]').length).toBe(2)
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    expect(screen.getByTestId('c4-reset-confirm')).toBeTruthy()
    expect(document.querySelectorAll('[data-c4-disc]').length).toBe(2)

    // 취소하면 판 유지
    fireEvent.click(screen.getByRole('button', { name: /keep playing/i }))
    expect(screen.queryByTestId('c4-reset-confirm')).toBeNull()
    expect(document.querySelectorAll('[data-c4-disc]').length).toBe(2)

    // 다시 눌러 확인하면 0알로 초기화
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    fireEvent.click(screen.getByRole('button', { name: /reset board/i }))
    expect(screen.queryByTestId('c4-reset-confirm')).toBeNull()
    expect(document.querySelectorAll('[data-c4-disc]').length).toBe(0)

    // 게임 종료 뒤에는 헤더 New Game이 확인 없이 즉시 재시작
    expect(playDeterministicWin()).toBe('c4-result-win')
    const headerNew = screen.getByTestId('game-shell-header').querySelector('button:last-child') as HTMLButtonElement
    fireEvent.click(headerNew)
    expect(screen.queryByTestId('c4-reset-confirm')).toBeNull()
    expect(document.querySelectorAll('[data-c4-disc]').length).toBe(0)
  })

  it('일반 모션에서 끝판 4목 확인 유예 뒤 덮개가 열리고, View board/Show result 토글이 Confetti를 중복 실행하지 않는다', async () => {
    await boot()
    fireEvent.click(screen.getByRole('button', { name: /^easy$/i }))
    dropAndWait(3)
    dropAndWait(3)
    dropAndWait(3)
    // 4번째 수로 승리
    fireEvent.click(colButtons()[3])
    // 유예 시간 전에는 덮개가 아직 안 뜸(4목 확인 가능)
    expect(visibleOverlay()).toBeNull()
    expect(document.querySelectorAll('[data-c4-win="true"]').length).toBe(4)

    // 유예 시간 경과 후 덮개 표시
    act(() => {
      vi.advanceTimersByTime(1100)
    })
    expect(visibleOverlay()).toBe('c4-result-win')
    expect(screen.getByTestId('c4-summary').textContent).toContain('Easy')
    expect(confetti.bursts).toBe(1)

    // View board → 덮개 숨김 + Show result 표시
    fireEvent.click(screen.getByTestId('c4-view-board'))
    expect(visibleOverlay()).toBeNull()
    expect(screen.getByTestId('c4-show-result')).toBeTruthy()

    // Show result → 덮개 재표시, Confetti 중복 발사 0
    fireEvent.click(screen.getByTestId('c4-show-result'))
    expect(visibleOverlay()).toBe('c4-result-win')
    expect(confetti.bursts).toBe(1)
  })

  it('reduced-motion이면 끝판 덮개가 지연 없이 즉시 열리고 진동은 울리지 않는다', async () => {
    reducedMock.value = true
    await boot()
    fireEvent.click(screen.getByRole('button', { name: /^easy$/i }))
    dropAndWait(3, 400)
    dropAndWait(3, 400)
    dropAndWait(3, 400)
    fireEvent.click(colButtons()[3])
    // 0ms 즉시 덮개 표시
    expect(visibleOverlay()).toBe('c4-result-win')
    expect(vibrateMock).not.toHaveBeenCalled()
  })

  it('언마운트 시 대기 중인 CPU·덮개 타이머가 깔끔히 정리된다', async () => {
    const view = await boot()
    fireEvent.click(colButtons()[3]) // CPU 타이머 예약
    view.unmount()
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    // 언마운트 후 오류·추가 사운드 없음
    expect(soundMock.play).toHaveBeenCalledTimes(1)
  })

  it('키보드 화살표(Left/Right)로 열 포커스 이동, Enter/숫자키(1~7)로 착수한다', async () => {
    await boot()
    const cols = colButtons()
    cols[3].focus()
    expect(document.activeElement).toBe(cols[3])
    fireEvent.keyDown(cols[3], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(cols[4])
    fireEvent.keyDown(cols[4], { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(cols[3])

    // 숫자키 2 → 열 2(index 1) 착수
    fireEvent.keyDown(screen.getByTestId('c4-board'), { key: '2' })
    expect(document.querySelectorAll('[data-c4-disc="R"]').length).toBe(1)
  })

  it('전역 키보드(1–7·화살표·Enter)와 포커스 가드(입력창·외부 버튼/링크·리셋 확인 바)가 안전하게 동작한다', async () => {
    await boot()
    const cols = colButtons()

    // 1) 포커스가 body에 있을 때 화살표로 중앙 열(index 3) 선택 → ArrowRight(index 4) → Enter 착수
    expect(document.activeElement).toBe(document.body)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(cols[3])
    fireEvent.keyDown(cols[3], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(cols[4])
    fireEvent.keyDown(cols[4], { key: 'Enter' })
    expect(document.querySelectorAll('[data-c4-disc="R"]').length).toBe(1)
    act(() => {
      vi.advanceTimersByTime(1200)
    })
    // CPU 응수 후 직전 수 지속 표식이 CPU 디스크에 남아 있다
    const lastDisc = document.querySelector('[data-c4-last="true"]')
    expect(lastDisc?.getAttribute('data-c4-disc')).toBe('Y')

    // 2) 외부 입력창(<input>)에 포커스가 있을 때는 1–7/화살표/Enter가 착수되지 않는다
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.focus()
    fireEvent.keyDown(input, { key: '1' })
    fireEvent.keyDown(input, { key: 'ArrowRight' })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(document.querySelectorAll('[data-c4-disc="R"]').length).toBe(1)
    input.remove()

    // 3) 난이도 버튼 등 보드 밖 버튼에 포커스가 있을 때는 1–7/화살표/Enter를 가로채지 않는다
    const easy = screen.getByRole('button', { name: /^easy$/i })
    easy.focus()
    fireEvent.keyDown(easy, { key: '1' })
    fireEvent.keyDown(easy, { key: 'Enter' })
    expect(document.querySelectorAll('[data-c4-disc="R"]').length).toBe(1)

    // 4) 진행 중 리셋 확인 바가 열려 있을 때는 1–7 착수 차단, Escape로 닫힘
    fireEvent.click(screen.getByRole('button', { name: 'New Game' }))
    expect(screen.getByTestId('c4-reset-confirm')).toBeTruthy()
    fireEvent.keyDown(window, { key: '3' })
    expect(document.querySelectorAll('[data-c4-disc="R"]').length).toBe(1)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('c4-reset-confirm')).toBeNull()

    // 5) 확인 바가 닫힌 뒤 전역 숫자키 '1'은 정상 착수
    fireEvent.keyDown(window, { key: '1' })
    expect(document.querySelectorAll('[data-c4-disc="R"]').length).toBe(2)
  })

  it('열 버튼 7개 전부 누름 피드백 클래스를 갖추고, 턴 배지가 현재 차례를 표시한다', async () => {
    await boot()
    for (const btn of colButtons()) {
      expect(/active:|btn-press|garden-jelly|hover:|transition/.test(btn.className)).toBe(true)
    }
    const legend = screen.getByTestId('c4-legend')
    const badges = legend.querySelectorAll('[data-c4-turn]')
    expect(badges).toHaveLength(2)
    expect(badges[0].getAttribute('data-c4-turn')).toBe('active')
    expect(badges[1].getAttribute('data-c4-turn')).toBe('idle')

    // 착수 직후 CPU 생각 중에는 CPU 배지가 활성
    fireEvent.click(colButtons()[3])
    expect(badges[0].getAttribute('data-c4-turn')).toBe('idle')
    expect(badges[1].getAttribute('data-c4-turn')).toBe('active')
    act(() => {
      vi.advanceTimersByTime(1200)
    })
    expect(badges[0].getAttribute('data-c4-turn')).toBe('active')
    expect(badges[1].getAttribute('data-c4-turn')).toBe('idle')
  })

  it('AudioContext idle 워밍을 예약하고, 음소거가 아닐 때만 진동하며 미지원 환경에서도 안전하다', async () => {
    await boot()
    act(() => {
      vi.advanceTimersByTime(700)
    })
    expect(soundMock.warm).toHaveBeenCalled()

    dropAndWait(3)
    expect(vibrateMock).toHaveBeenCalled()

    // 음소거 시 진동 차단
    vibrateMock.mockClear()
    soundMock.muted = true
    const view2 = await boot()
    const cols2 = screen.getAllByRole('button', { name: /^Drop a disc in column 4$/ })
    fireEvent.click(cols2[cols2.length - 1])
    expect(vibrateMock).not.toHaveBeenCalled()
    view2.unmount()

    // navigator.vibrate 미지원 환경
    soundMock.muted = false
    delete (navigator as { vibrate?: unknown }).vibrate
    expect(() => dropAndWait(2)).not.toThrow()
  })
})

describe('사후 블라인드 폴리시 & PR #896 Low 회귀 검증', () => {
  it('Easy 승리 모달에서 Try Hard 원탭으로 Hard 전환·새 라운드 시작·타이머 정리가 이뤄지고, 패배/무승부에는 노출되지 않는다', async () => {
    await boot()
    expect(playDeterministicWin()).toBe('c4-result-win')

    // Easy 승리 시 감정 분화 배지 + 1+2 대칭 CTA(Try Hard 포함) + 상단 New Game 보조 톤 전환
    const badge = screen.getByTestId('c4-outcome-badge')
    expect(badge.getAttribute('data-c4-outcome')).toBe('win')
    expect(badge.textContent).toContain('Victory')
    const headerNew = screen.getByTestId('game-shell-header').querySelector('button:last-child') as HTMLButtonElement
    expect(headerNew.className).not.toContain('bg-accent')

    const tryHard = screen.getByTestId('c4-try-hard')
    expect(tryHard.textContent).toBe('Try Hard')
    fireEvent.click(tryHard)

    expect(screen.getByRole('button', { name: /^hard$/i }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: /^easy$/i }).getAttribute('aria-pressed')).toBe('false')
    expect(visibleOverlay()).toBeNull()
    expect(document.querySelectorAll('[data-c4-disc]').length).toBe(0)
    expect(headerNew.className).toContain('bg-accent')

    // Hard 패배 모달에는 Try Hard가 없고 defeat 배지가 표시된다
    expect(playDeterministicLose()).toBe('c4-result-lose')
    expect(screen.queryByTestId('c4-try-hard')).toBeNull()
    expect(screen.getByTestId('c4-outcome-badge').getAttribute('data-c4-outcome')).toBe('lose')
  })

  it('하단 힌트는 모바일(sm:hidden)에서 "Tap a column to drop."만, 데스크톱(hidden sm:inline)에서 1–7 안내를 노출한다', async () => {
    await boot()
    const mobileHint = screen.getByTestId('c4-hint-mobile')
    const desktopHint = screen.getByTestId('c4-hint-desktop')
    expect(mobileHint.className).toContain('sm:hidden')
    expect(mobileHint.textContent).toBe('Tap a column to drop.')
    expect(mobileHint.textContent).not.toContain('1–7')
    expect(desktopHint.className).toContain('hidden')
    expect(desktopHint.className).toContain('sm:inline')
    expect(desktopHint.textContent).toBe('Click a column or press 1–7 to drop.')
  })

  it('[L1] 좌/우 화살표 키 이동 시 만석(disabled) 열을 자동으로 건너뛴다', async () => {
    await boot()
    fireEvent.click(screen.getByRole('button', { name: /^easy$/i }))
    // Easy + Math.random=0: CPU가 열 0에 계속 쌓도록 열 4를 3번, 열 5를 3번 두어 열 0을 만석으로 만든 뒤 확인
    dropAndWait(0)
    dropAndWait(0)
    dropAndWait(0)
    // 열 0에 R·Y 교대 6알이 차서 만석(disabled) 상태 확인
    const cols = colButtons()
    expect(cols[0].disabled).toBe(true)

    cols[6].focus()
    fireEvent.keyDown(cols[6], { key: 'ArrowRight' })
    expect(document.activeElement).toBe(cols[1])

    fireEvent.keyDown(cols[1], { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(cols[6])
  })

  it('[L3] thinkingRef.current 중에는 전역 키보드 입력을 조기 차단하고, e.defaultPrevented 이벤트는 무시한다', async () => {
    await boot()
    const cols = colButtons()

    // 1) e.defaultPrevented 가드: 이미 preventDefault된 키 입력은 무시
    const preventedArrow = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true, bubbles: true })
    preventedArrow.preventDefault()
    window.dispatchEvent(preventedArrow)
    expect(document.activeElement).toBe(document.body)

    const preventedDrop = new KeyboardEvent('keydown', { key: '2', cancelable: true, bubbles: true })
    preventedDrop.preventDefault()
    window.dispatchEvent(preventedDrop)
    expect(document.querySelectorAll('[data-c4-disc="R"]').length).toBe(0)

    // 2) thinkingRef.current 가드: 플레이어 착수 직후 CPU 사고 중에는 화살표/숫자키/Enter를 가로채지 않는다
    fireEvent.click(cols[3])
    expect(document.querySelectorAll('[data-c4-disc="R"]').length).toBe(1)

    const duringThinkArrow = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true, bubbles: true })
    window.dispatchEvent(duringThinkArrow)
    expect(duringThinkArrow.defaultPrevented).toBe(false)

    const duringThinkKey = new KeyboardEvent('keydown', { key: '1', cancelable: true, bubbles: true })
    window.dispatchEvent(duringThinkKey)
    expect(duringThinkKey.defaultPrevented).toBe(false)
    expect(document.querySelectorAll('[data-c4-disc="R"]').length).toBe(1)

    // CPU 응수 완료 후에는 정상 입력 가능
    act(() => {
      vi.advanceTimersByTime(1200)
    })
    fireEvent.keyDown(window, { key: '1' })
    expect(document.querySelectorAll('[data-c4-disc="R"]').length).toBe(2)
  })
})
