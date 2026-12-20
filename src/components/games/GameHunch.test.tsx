import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { challengeQuery } from '@/lib/challenge'
import { createGame, judge, prevCard, reduce, type HunchAction, type HunchState } from '@/lib/games/hunch/engine'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))

import { sendHit } from '@/lib/hit'
import { GameHunch } from './GameHunch'

const STORAGE_KEY = 'best:hunch'
const SEED = 424242
/** 카드 798: 결과 창은 끝 장면(규칙 이름 도장, RESULT_DELAY_MS) 뒤에 뜬다 — 기다림 한도를 넉넉히 */
const END = { timeout: 3000 }

/**
 * Drives the UI and a mirror engine in lockstep — the mirror (same seed) tells
 * the test each probe's true verdict, proving the challenge run replays the seed.
 */
function driver(seed = SEED) {
  let mirror: HunchState = createGame(seed)
  const step = (a: HunchAction) => {
    mirror = reduce(mirror, a)
  }
  return {
    step,
    get state() {
      return mirror
    },
    testFirstCard() {
      const card = screen.getAllByTestId('hunch-card')[0]
      fireEvent.click(card) // select
      fireEvent.click(card) // play
      step({ type: 'play', index: 0 })
    },
    predict() {
      fireEvent.click(screen.getByTestId('hunch-predict'))
      step({ type: 'predict' })
    },
    answer(correct: boolean) {
      const truth = judge(mirror.stages[mirror.stageIndex].ruleId, prevCard(mirror), mirror.probe!.id)
      const accept = correct ? truth : !truth
      fireEvent.click(screen.getByTestId(accept ? 'hunch-accept' : 'hunch-reject'))
      step({ type: 'answer', accept })
    },
    async nextStage() {
      fireEvent.click(await screen.findByRole('button', { name: /Next rule/ }, END))
      step({ type: 'nextStage' })
    },
  }
}

function openChallenge(score: number) {
  window.history.replaceState(null, '', `/hunch?${challengeQuery({ seed: SEED, score, name: 'Ana' })}`)
}

describe('GameHunch challenge links', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.mocked(sendHit).mockClear()
  })

  afterEach(() => {
    window.history.replaceState(null, '', '/')
  })

  it('?vs= shows the banner, replays the seed and a lost run never writes best', async () => {
    openChallenge(50)
    render(<GameHunch storageKey={STORAGE_KEY} />)
    const banner = screen.getByTestId('challenge-banner')
    expect(banner).toHaveTextContent('Ana scored 50 on this exact run. Beat it!')
    expect(banner).toHaveTextContent("Challenge runs don't count toward your best.")
    expect(screen.queryByRole('button', { name: 'Daily' })).not.toBeInTheDocument()

    const d = driver()
    d.testFirstCard()
    expect(screen.queryByTestId('challenge-leave')).not.toBeInTheDocument() // hidden mid-run
    d.predict()
    d.answer(true) // +10
    d.answer(false)
    d.predict()
    d.answer(false)
    d.predict()
    d.answer(false)
    expect(d.state.phase).toBe('lost')

    expect(await screen.findByTestId('game-over', {}, END)).toBeInTheDocument()
    expect(screen.getByTestId('challenge-result')).toHaveTextContent('40 short of 50')
    expect(screen.getByTestId('challenge-share')).toHaveTextContent('Challenge a friend')
    expect(screen.getAllByRole('button', { name: 'Rematch' }).length).toBeGreaterThan(0)
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(sendHit).toHaveBeenCalledWith('hunch', 'challenge-done')
  })

  it('a won challenge run beats the link score but bumps neither best nor the daily streak', async () => {
    openChallenge(100)
    render(<GameHunch storageKey={STORAGE_KEY} />)
    const d = driver()
    for (let guard = 0; guard < 100 && d.state.phase !== 'won'; guard++) {
      if (d.state.phase === 'stageClear') await d.nextStage()
      else if (d.state.phase === 'test') {
        if (d.state.tests === 0) d.testFirstCard()
        else d.predict()
      } else d.answer(true)
    }
    expect(d.state.phase).toBe('won')
    const overlay = await screen.findByTestId('you-win', {}, END)
    expect(overlay).toHaveTextContent('You beat Ana!')
    expect(screen.getByTestId('challenge-share')).toHaveTextContent('Send it back to Ana')
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(localStorage.getItem('hunch:daily')).toBeNull()
    expect(sendHit).toHaveBeenCalledWith('hunch', 'challenge-done')
  })

  it('Play solo clears the challenge params and drops the banner', () => {
    openChallenge(50)
    render(<GameHunch storageKey={STORAGE_KEY} />)
    fireEvent.click(screen.getByTestId('challenge-leave'))
    expect(screen.queryByTestId('challenge-banner')).not.toBeInTheDocument()
    expect(window.location.search).toBe('')
    expect(screen.getByRole('button', { name: 'Practice' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('without ?vs= a finished run writes best as before', () => {
    render(<GameHunch storageKey={STORAGE_KEY} />)
    expect(screen.queryByTestId('challenge-banner')).not.toBeInTheDocument()
    const now = new Date()
    const d = driver(now.getUTCFullYear() * 10000 + (now.getUTCMonth() + 1) * 100 + now.getUTCDate())
    d.testFirstCard()
    d.predict()
    d.answer(true)
    for (let i = 0; i < 3; i++) {
      if (d.state.phase === 'test') d.predict()
      d.answer(false)
    }
    expect(d.state.phase).toBe('lost')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('10')
    expect(sendHit).not.toHaveBeenCalledWith('hunch', 'challenge-done')
  })
})

describe('GameHunch deck recycle', () => {
  beforeEach(() => localStorage.clear())

  it('announces "Deck reshuffled" when cancelled probes are recycled, and the stage stays playable', () => {
    render(<GameHunch storageKey={STORAGE_KEY} />)
    const now = new Date()
    const d = driver(now.getUTCFullYear() * 10000 + (now.getUTCMonth() + 1) * 100 + now.getUTCDate())
    d.testFirstCard()
    for (let guard = 0; guard < 200 && d.state.recycles === 0; guard++) {
      d.predict()
      fireEvent.click(screen.getByRole('button', { name: /Back to testing/ }))
      d.step({ type: 'cancelPredict' })
      if (d.state.recycles === 0) expect(screen.queryByTestId('hunch-reshuffled')).not.toBeInTheDocument()
    }
    expect(d.state.recycles).toBe(1)
    expect(screen.getByTestId('hunch-reshuffled')).toHaveTextContent('Deck reshuffled')
    expect(screen.getByTestId('hunch-predict')).toBeEnabled()
    d.predict()
    expect(screen.queryByTestId('hunch-reshuffled')).not.toBeInTheDocument()
    for (let i = 0; i < 5; i++) d.answer(true)
    expect(d.state.phase).toBe('stageClear')
  })
})

describe('GameHunch daily date boundary', () => {
  /** Plays the mirrored board to a win with perfect answers. */
  async function winRun(d: ReturnType<typeof driver>) {
    for (let guard = 0; guard < 100 && d.state.phase !== 'won'; guard++) {
      if (d.state.phase === 'stageClear') await d.nextStage()
      else if (d.state.phase === 'test') {
        if (d.state.tests === 0) d.testFirstCard()
        else d.predict()
      } else d.answer(true)
    }
    expect(d.state.phase).toBe('won')
  }

  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-08T23:59:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("Replay Daily after UTC midnight starts today's board and a win bumps today's streak", async () => {
    render(<GameHunch storageKey={STORAGE_KEY} />)
    vi.setSystemTime(new Date('2026-10-09T00:01:00Z'))
    fireEvent.click(screen.getByRole('button', { name: 'Replay Daily' }))
    await winRun(driver(20261009))
    expect(await screen.findByTestId('you-win', {}, END)).toBeInTheDocument()
    expect(JSON.parse(localStorage.getItem('hunch:daily')!)).toMatchObject({ lastDate: '2026-10-09', streak: 1 })
  })

  it("winning yesterday's board after UTC midnight does not bump today's streak", async () => {
    render(<GameHunch storageKey={STORAGE_KEY} />)
    vi.setSystemTime(new Date('2026-10-09T00:01:00Z'))
    await winRun(driver(20261008))
    expect(await screen.findByTestId('you-win', {}, END)).toBeInTheDocument()
    expect(localStorage.getItem('hunch:daily')).toBeNull()
  })
})
