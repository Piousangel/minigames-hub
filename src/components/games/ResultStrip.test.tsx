import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { GameNavProvider } from '@/components/GameNav'
import { GameOverlay } from '@/components/game-shell/GameOverlay'
import { todayUTC } from '@/lib/dailyDate'
import { ResultNudge, ResultStrip } from './ResultStrip'

// 카드 800: Classic 결과 상자를 minimal로 줄여 판 안에 넣으면서 넛지(가까운 목표·RUN)를 결과 줄로 옮겼다 — 공용 결과 창과 같은 줄인지 본다.

vi.mock('@/lib/hit', async (orig) => ({ ...(await orig<typeof import('@/lib/hit')>()), sendHit: vi.fn() }))

function both(run: number) {
  sessionStorage.setItem('run:count', String(run))
  render(
    <GameNavProvider slug="tetris">
      <div data-testid="box">
        <GameOverlay show variant="lose" title="Game over" testId="game-over" />
      </div>
      <ResultStrip armed>
        <ResultNudge show />
      </ResultStrip>
    </GameNavProvider>,
  )
  return { box: within(screen.getByTestId('box')), strip: within(screen.getByTestId('result-strip')) }
}

describe('ResultNudge', () => {
  beforeEach(() => {
    sessionStorage.clear()
    localStorage.clear()
  })

  it('가까운 목표가 있으면 공용 결과 창과 같은 목표 줄', async () => {
    localStorage.setItem(`quest:${todayUTC()}`, JSON.stringify(['tetris']))
    const { box, strip } = both(0)
    const want = await box.findByTestId('overlay-goal-hint')
    const got = await strip.findByTestId('overlay-goal-hint')
    expect(got).toHaveTextContent(/more games? for Daily Three — one more\?/)
    expect(got.textContent).toBe(want.textContent)
    expect(got.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
  })

  it('목표가 없으면 공용 결과 창과 같은 RUN 줄', async () => {
    localStorage.setItem(`quest:${todayUTC()}`, JSON.stringify(['a', 'b', 'c']))
    localStorage.setItem('played:all', JSON.stringify(Array.from({ length: 30 }, (_, i) => `g${i}`)))
    const { box, strip } = both(24) // provider가 25로 올린다
    const want = await box.findByTestId('overlay-run')
    const got = await strip.findByTestId('overlay-run')
    expect(got).toHaveTextContent('25-game run! Keep it going —')
    expect(got.textContent).toBe(want.textContent)
    expect(strip.queryByTestId('overlay-goal-hint')).toBeNull()
  })

  it('결과 창이 안 떴으면 그리지 않는다', () => {
    localStorage.setItem(`quest:${todayUTC()}`, JSON.stringify(['tetris']))
    sessionStorage.setItem('run:count', '4')
    render(
      <GameNavProvider slug="tetris">
        <ResultNudge show={false} />
      </GameNavProvider>,
    )
    expect(screen.queryByTestId('overlay-goal-hint')).toBeNull()
    expect(screen.queryByTestId('overlay-run')).toBeNull()
  })
})

describe('ResultStrip', () => {
  it('armed 전에는 줄 안 누름·클릭을 삼킨다(조작 버튼 자리에 뜨는 줄)', () => {
    const onClick = vi.fn()
    const view = (armed: boolean) => (
      <ResultStrip armed={armed}>
        <button onClick={onClick}>Challenge a friend</button>
      </ResultStrip>
    )
    const { rerender } = render(view(false))
    fireEvent.click(screen.getByRole('button', { name: 'Challenge a friend' }))
    expect(onClick).not.toHaveBeenCalled()
    rerender(view(true))
    fireEvent.click(screen.getByRole('button', { name: 'Challenge a friend' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})
