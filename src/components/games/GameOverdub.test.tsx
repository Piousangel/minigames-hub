import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { createGame, headStep, reduce, TICK_SECONDS, type OverdubState } from '@/lib/games/overdub/engine'
import { GameOverdub } from './GameOverdub'

const STORAGE_KEY = 'best:overdub'
const notes = () => screen.queryAllByTestId('note').length

describe('GameOverdub keyboard (audit 2026-10-10: Space only worked with the board focused)', { timeout: 20_000 }, () => {
  beforeEach(() => {
    localStorage.clear()
    // Freeze the playhead so the tap lands deterministically.
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0)
    // Pin the loop seed (Date.now() ^ Math.random()) to one whose step 0 — where
    // the frozen playhead sits — is empty. Unpinned, a ghost landed there ~1 run
    // in 8: the Space tap then hit a note (game over) and "+1 note" flaked.
    let seed = 1
    while (createGame(seed).notes[0]) seed++
    vi.spyOn(Date, 'now').mockReturnValue(seed)
    vi.spyOn(Math, 'random').mockReturnValue(0)
  })
  afterEach(() => vi.restoreAllMocks())

  it('Space stamps a note without focusing the board first, and does not scroll the page', () => {
    render(<GameOverdub storageKey={STORAGE_KEY} />)
    expect(document.activeElement).toBe(document.body)
    const n0 = notes()
    const ev = fireEvent.keyDown(document.body, { key: ' ' })
    expect(ev).toBe(false) // preventDefault → no page scroll
    expect(notes()).toBe(n0 + 1)
  })

  it('still works when the board itself is focused (no double tap)', () => {
    render(<GameOverdub storageKey={STORAGE_KEY} />)
    const board = screen.getByTestId('overdub-board')
    board.focus()
    const n0 = notes()
    fireEvent.keyDown(board, { key: ' ' })
    expect(notes()).toBe(n0 + 1)
  })

  it('ignores typing targets, held-key repeats, and Space/Enter on other buttons', () => {
    render(<GameOverdub storageKey={STORAGE_KEY} />)
    const n0 = notes()
    const input = document.createElement('input')
    document.body.appendChild(input)
    fireEvent.keyDown(input, { key: ' ' })
    fireEvent.keyDown(document.body, { key: ' ', repeat: true })
    const btn = screen.getByRole('button', { name: /new loop/i })
    fireEvent.keyDown(btn, { key: ' ' })
    fireEvent.keyDown(btn, { key: 'Enter' })
    expect(notes()).toBe(n0)
    input.remove()
  })

  it('Cmd/Ctrl+R is left to the browser (reload), not hijacked as restart', () => {
    render(<GameOverdub storageKey={STORAGE_KEY} />)
    const ev = fireEvent.keyDown(document.body, { key: 'r', metaKey: true })
    expect(ev).toBe(true)
  })
})

// 카드 752: 클리어(16칸 채움) 때 신기록을 먼저 저장하므로, 그 직후 바로 탈락하면 탈락 시점에는 점수가
// 저장된 최고점과 같아 '신기록 아님'으로 판정되어 패배 화면이 떴다. 실제 프레임 루프를 돌려 재현한다.
describe('GameOverdub game over right after a clear (카드 752)', { timeout: 20_000 }, () => {
  let rafCb: FrameRequestCallback | null = null
  const SEED = 7

  beforeEach(() => {
    localStorage.clear()
    rafCb = null
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCb = cb
      return 1
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
    vi.spyOn(Date, 'now').mockReturnValue(SEED) // freshSeed() = SEED
    vi.spyOn(Math, 'random').mockReturnValue(0)
  })
  afterEach(() => vi.restoreAllMocks())

  /**
   * 컴포넌트와 같은 입력으로 엔진을 따라 돌리는 거울. 프레임마다 20ms씩 시간을 넘기고, 컴포넌트의
   * 누산기 계산을 그대로 따라 해 같은 틱 수를 적용한다. 그래서 탭이 어느 칸에 떨어질지 미리 안다.
   */
  function driver() {
    let s: OverdubState = createGame(SEED)
    let ts = 1000
    let lastTs = 0
    let acc = 0
    const frame = () => {
      ts += 20
      const last = lastTs || ts
      lastTs = ts
      acc += Math.min((ts - last) / 1000, 0.1)
      while (acc >= TICK_SECONDS) {
        acc -= TICK_SECONDS
        s = reduce(s, { type: 'tick' })
      }
      act(() => rafCb!(ts))
    }
    const tap = () => {
      s = reduce(s, { type: 'tap' })
      act(() => {
        fireEvent.keyDown(document.body, { key: ' ' })
      })
    }
    /** 빈 칸에만 탭해 고리를 채운다. 클리어한 탭 직후에 멈춘다. */
    const playToClear = () => {
      for (let guard = 0; s.event !== 'clear'; guard++) {
        if (guard > 20_000) throw new Error('clear not reached')
        if (!s.notes[headStep(s)]) tap()
        else frame()
      }
    }
    /** 음표가 있는 칸까지 기다렸다가 탭해 탈락한다. */
    const stampOnNote = () => {
      for (let guard = 0; !s.notes[headStep(s)]; guard++) {
        if (guard > 20_000) throw new Error('no occupied step')
        frame()
      }
      tap()
    }
    return { playToClear, stampOnNote, state: () => s }
  }

  it('shows New best! when the run beat the old best at the clear and ends on the next tap', () => {
    localStorage.setItem(STORAGE_KEY, '100')
    render(<GameOverdub storageKey={STORAGE_KEY} />)
    const d = driver()
    d.playToClear()
    expect(d.state().score).toBeGreaterThan(100)
    d.stampOnNote()

    expect(d.state().event).toBe('out')
    const over = screen.getByTestId('game-over')
    expect(over.textContent).toContain('New best!')
    expect(over.textContent).not.toContain('Overdubbed')
    expect(localStorage.getItem(STORAGE_KEY)).toBe(String(d.state().score))
  })

  it('still shows Overdubbed when the same run stays under the old best', () => {
    localStorage.setItem(STORAGE_KEY, '999999')
    render(<GameOverdub storageKey={STORAGE_KEY} />)
    const d = driver()
    d.playToClear()
    d.stampOnNote()

    const over = screen.getByTestId('game-over')
    expect(over.textContent).toContain('Overdubbed')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('999999')
  })
})
