import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { dailySeed, mulberry32, newGame } from '@/lib/games/equate/engine'
import { GameNavProvider } from '@/components/GameNav'
import { gamePages } from '@/lib/games/registry'
import { GameEquate } from './GameEquate'

// 카드 751: 답이 공개된 뒤(지거나 이미 끝낸 판) Replay Daily로 같은 판을 다시 풀어도 best(주간 리더보드 제출 점수)·
// 연속 기록·stats가 오르지 않는다. 규칙과 키 모양은 Bearing(bearing:daily-done)과 같다.
const STORAGE_KEY = 'best:equate'
const STREAK_KEY = 'best:equate:streak'
const DONE_KEY = 'equate:daily-done'
const DAY = '2026-12-17'

function answerFor(date: string): string {
  return newGame(mulberry32(dailySeed(date))).answer
}

/** 그날 답이 아닌 유효한 식(같은 식을 여러 번 내도 된다). */
function wrongFor(date: string): string {
  const answer = answerFor(date)
  return ['10+20=30', '12+34=46', '20+30=50'].find((g) => g !== answer)!
}

function renderEquate() {
  return render(
    <GameNavProvider slug="equate">
      <GameEquate storageKey={STORAGE_KEY} />
    </GameNavProvider>,
  )
}

/** 식 하나를 치고 Enter, 뒤집기 연출(약 1.6초)이 끝날 때까지 진행. */
async function guess(eq: string) {
  for (const ch of eq) fireEvent.keyDown(window, { key: ch })
  fireEvent.keyDown(window, { key: 'Enter' })
  await act(async () => {
    vi.advanceTimersByTime(2000)
  })
}

async function loseDaily(date = DAY) {
  for (let i = 0; i < 6; i++) await guess(wrongFor(date))
}

function replayDaily() {
  fireEvent.click(screen.getAllByRole('button', { name: 'Replay Daily' })[0])
}

const storedBest = () => Number(localStorage.getItem(STORAGE_KEY) ?? 0)
const storedStreak = () => JSON.parse(localStorage.getItem(STREAK_KEY) ?? 'null') as { lastDate: string; streak: number } | null

describe('GameEquate daily integrity (카드 751)', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(new Date(`${DAY}T12:00:00Z`))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('the first daily win counts toward best, streak and the leaderboard offer', async () => {
    renderEquate()
    await guess(answerFor(DAY))

    expect(screen.getByTestId('equate-game-over')).toHaveTextContent('Solved!')
    expect(storedBest()).toBe(1500)
    expect(storedStreak()).toMatchObject({ lastDate: DAY, streak: 1 })
    expect(localStorage.getItem(DONE_KEY)).toBe(DAY)
    expect(screen.getByTestId('overlay-submit-form')).toBeInTheDocument()
  })

  it('Replay Daily after the answer was revealed by a loss puts nothing on the leaderboard', async () => {
    renderEquate()
    await loseDaily()
    expect(screen.getByTestId('equate-answer')).toHaveTextContent(answerFor(DAY))

    replayDaily()
    await guess(answerFor(DAY)) // 본 답을 첫 줄에 — 고치기 전엔 1500점

    expect(screen.getByTestId('equate-game-over')).toHaveTextContent('Solved!')
    expect(storedBest()).toBe(0)
    expect(screen.queryByTestId('overlay-submit-form')).toBeNull()
    expect(screen.queryByTestId('overlay-submit')).toBeNull()
    expect(screen.getByTestId('equate-game-over')).toHaveTextContent(/not counted/i)
  })

  it('a win on Replay Daily after a revealed loss does not raise the streak', async () => {
    localStorage.setItem(STREAK_KEY, JSON.stringify({ lastDate: '2026-12-16', streak: 4 }))
    renderEquate()
    await loseDaily()

    replayDaily()
    await guess(answerFor(DAY))

    expect(storedStreak()).toEqual({ lastDate: '2026-12-16', streak: 4 })
  })

  it('replaying an already-won daily cannot raise best', async () => {
    renderEquate()
    await guess(wrongFor(DAY))
    await guess(answerFor(DAY))
    expect(storedBest()).toBe(1400)

    replayDaily()
    await guess(answerFor(DAY))
    expect(storedBest()).toBe(1400)
  })

  it('a replay does not inflate Win% stats', async () => {
    renderEquate()
    await loseDaily()
    expect(JSON.parse(localStorage.getItem('stats:equate') ?? 'null')).toMatchObject({ plays: 1, wins: 0 })

    replayDaily()
    await guess(answerFor(DAY))
    expect(JSON.parse(localStorage.getItem('stats:equate') ?? 'null')).toMatchObject({ plays: 1, wins: 0 })
  })

  it('a daily already finished today is still a replay after a reload', async () => {
    const { unmount } = renderEquate()
    await loseDaily()
    unmount()

    renderEquate()
    await guess(answerFor(DAY))
    expect(storedBest()).toBe(0)
    expect(storedStreak()).toBeNull()
  })

  it('Practice boards still count toward best after the daily is done (guard unchanged for practice)', async () => {
    renderEquate()
    await loseDaily()

    // freshSeed = (Date.now() ^ Math.random()·2^31) >>> 0 — Math.random을 0으로 두면 연습 판 답을 알 수 있다.
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const practiceAnswer = newGame(mulberry32((Date.now() ^ 0) >>> 0)).answer
    fireEvent.click(screen.getByRole('button', { name: 'practice' }))
    await guess(practiceAnswer)

    expect(screen.getByTestId('equate-game-over')).toHaveTextContent('Solved!')
    expect(screen.getByTestId('equate-game-over')).not.toHaveTextContent(/not counted/i)
    expect(storedBest()).toBe(1500)
    expect(localStorage.getItem(DONE_KEY)).toBe(DAY)
    vi.restoreAllMocks()
  })

  describe('existing players saved before equate:daily-done existed', () => {
    it('loads without errors or retroactive cuts, and a daily already won today stays a replay', async () => {
      // 키 도입 전 저장: 오늘 이긴 사실은 streak(lastDate = 오늘)에만 있다.
      localStorage.setItem(STORAGE_KEY, '1200')
      localStorage.setItem(STREAK_KEY, JSON.stringify({ lastDate: DAY, streak: 5 }))
      renderEquate()
      await act(async () => {})

      expect(screen.getByTestId('best')).toHaveTextContent('1200')
      expect(screen.getByTestId('streak')).toHaveTextContent('5')
      expect(localStorage.getItem(STORAGE_KEY)).toBe('1200')
      expect(storedStreak()).toEqual({ lastDate: DAY, streak: 5 })

      await guess(answerFor(DAY))
      expect(localStorage.getItem(STORAGE_KEY)).toBe('1200')
      expect(storedStreak()).toEqual({ lastDate: DAY, streak: 5 })
      expect(screen.getByTestId('equate-game-over')).toHaveTextContent(/not counted/i)
    })

    it("still counts today's first finish when today was not played yet", async () => {
      localStorage.setItem(STORAGE_KEY, '1200')
      localStorage.setItem(STREAK_KEY, JSON.stringify({ lastDate: '2026-12-16', streak: 5 }))
      renderEquate()
      await guess(answerFor(DAY))

      expect(storedBest()).toBe(1500)
      expect(storedStreak()).toMatchObject({ lastDate: DAY, streak: 6 })
      expect(localStorage.getItem(DONE_KEY)).toBe(DAY)
    })
  })

  it("a daily finished after UTC midnight counts the streak for the board's date, so two straight days stay a streak", async () => {
    localStorage.setItem(STREAK_KEY, JSON.stringify({ lastDate: '2026-12-15', streak: 4 }))
    vi.setSystemTime(new Date('2026-12-16T23:59:00Z'))
    const { unmount } = renderEquate()

    vi.setSystemTime(new Date('2026-12-17T00:01:00Z'))
    await guess(answerFor('2026-12-16'))
    expect(storedStreak()).toMatchObject({ lastDate: '2026-12-16', streak: 5 }) // 고치기 전: 12-17로 세어 이틀 건너뜀 → 1
    unmount()

    renderEquate()
    await guess(answerFor('2026-12-17'))
    expect(storedStreak()).toMatchObject({ lastDate: '2026-12-17', streak: 6 })
  })

  it('a daily-done value ahead of today or malformed does not freeze later dailies', async () => {
    for (const bad of ['2027-01-17', 'garbage']) {
      localStorage.clear()
      localStorage.setItem(DONE_KEY, bad) // 시계가 앞선 채 끝낸 뒤 바로잡음 / 손상
      const { unmount } = renderEquate()
      await guess(answerFor(DAY))
      expect([bad, storedBest()]).toEqual([bad, 1500])
      expect([bad, localStorage.getItem(DONE_KEY)]).toEqual([bad, DAY])
      unmount()
    }
  })

  it('the streak fallback for saves without the key is used once, then the key decides', async () => {
    // 키가 없는 기기에 오늘 날짜 streak만 있다(옛 기록 — 또는 다른 기기에서 동기화된 연속).
    localStorage.setItem(STREAK_KEY, JSON.stringify({ lastDate: DAY, streak: 2 }))
    const { unmount } = renderEquate()
    await guess(answerFor(DAY))
    expect(screen.getByTestId('equate-game-over')).toHaveTextContent(/not counted/i)
    expect(localStorage.getItem(DONE_KEY)).toBe(DAY) // 폴백으로 판정한 날을 키로 남긴다
    unmount()

    // 다음 날, 이 기기에서 아직 안 풀었는데 streak가 다시 그날 날짜가 됐어도(동기화) 키가 정한다.
    vi.setSystemTime(new Date('2026-12-18T12:00:00Z'))
    localStorage.setItem(STREAK_KEY, JSON.stringify({ lastDate: '2026-12-18', streak: 3 }))
    renderEquate()
    await guess(answerFor('2026-12-18'))
    expect(screen.getByTestId('equate-game-over')).not.toHaveTextContent(/not counted/i)
    expect(storedBest()).toBe(1500)
    expect(localStorage.getItem(DONE_KEY)).toBe('2026-12-18')
  })

  it("two tabs across UTC midnight: finishing yesterday's board after another tab finished today's keeps the key and opens no best", async () => {
    // 이 탭은 자정 전에 12-16 판을 열어 둔다.
    vi.setSystemTime(new Date('2026-12-16T23:59:00Z'))
    renderEquate()

    // 자정 뒤 다른 탭이 오늘(12-17) 판을 끝냈다(그 탭이 쓴 값들).
    vi.setSystemTime(new Date('2026-12-17T00:01:00Z'))
    localStorage.setItem(DONE_KEY, '2026-12-17')
    localStorage.setItem(STORAGE_KEY, '1300')
    localStorage.setItem('submitted:equate', '1300') // 그 탭은 1300을 이미 제출했다
    localStorage.setItem(STREAK_KEY, JSON.stringify({ lastDate: '2026-12-17', streak: 1 }))

    // 이 탭이 어제 판을 첫 줄에 맞힌다 → Replay: 키는 어제로 물러나지 않고 best·연속·제출 칸 그대로.
    await guess(answerFor('2026-12-16'))
    expect(localStorage.getItem(DONE_KEY)).toBe('2026-12-17')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('1300')
    expect(storedStreak()).toEqual({ lastDate: '2026-12-17', streak: 1 })
    expect(screen.queryByTestId('overlay-submit-form')).toBeNull()
    expect(screen.queryByTestId('overlay-submit')).toBeNull()
    expect(screen.getByTestId('equate-game-over')).toHaveTextContent(/not counted/i)
  })

  it('the FAQ states that only the first finish of each daily counts', () => {
    const faq = gamePages.find((g) => g.slug === 'equate')!.faq.find((f) => f.q === 'Can I replay the daily puzzle?')!.a
    expect(faq).toMatch(/only your first finish of each daily puzzle counts/)
    expect(faq).toMatch(/does not change your best score, your streak or your stats/)
  })

  it("finishing yesterday's board after UTC midnight does not lock out today's daily", async () => {
    vi.setSystemTime(new Date('2026-12-16T23:59:00Z'))
    const { unmount } = renderEquate()

    vi.setSystemTime(new Date('2026-12-17T00:01:00Z'))
    await guess(answerFor('2026-12-16'))
    expect(localStorage.getItem(DONE_KEY)).toBe('2026-12-16')
    unmount()

    renderEquate()
    await guess(answerFor('2026-12-17'))
    expect(screen.getByTestId('equate-game-over')).not.toHaveTextContent(/not counted/i)
    expect(localStorage.getItem(DONE_KEY)).toBe('2026-12-17')
  })
})

// 카드 755: 끝내지 않은 그날 Daily는 이어 한다(Word Guess의 'one attempt per day, it resumes'와 같은 모양).
// 틀린 식으로 답을 좁힌 뒤 Replay Daily·새로고침·모드 전환으로 빈 판을 다시 받아 첫 줄 1500점을 '첫 끝냄'으로 내는 길을 막는다.
describe('an unfinished daily resumes instead of restarting (카드 755)', () => {
  const PROGRESS_KEY = 'equate:daily-progress'
  const filledRows = () => screen.getAllByTestId('equate-row').filter((r) => (r.textContent ?? '').length === 8).length
  const stats = () => JSON.parse(localStorage.getItem('stats:equate') ?? 'null') as { plays: number; wins: number } | null
  const progress = () => JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? 'null')

  async function narrowDown(n = 5, date = DAY) {
    for (let i = 0; i < n; i++) await guess(wrongFor(date))
  }

  /** 식을 내고 뒤집기 연출 도중(아직 끝냄이 기록되기 전)에 멈춘다. */
  async function submitMidReveal(eq: string) {
    for (const ch of eq) fireEvent.keyDown(window, { key: ch })
    fireEvent.keyDown(window, { key: 'Enter' })
    await act(async () => {
      vi.advanceTimersByTime(100)
    })
  }

  type Path = 'Replay Daily' | 'reload' | 'mode switch'
  const PATHS: Path[] = ['Replay Daily', 'reload', 'mode switch']

  /** 판을 끝내지 않고 떠났다가 Daily로 돌아온다. reload는 새로 그린 화면의 unmount를 돌려준다. */
  async function leaveAndReturn(path: Path, unmount: () => void): Promise<() => void> {
    if (path === 'Replay Daily') replayDaily()
    else if (path === 'mode switch') {
      fireEvent.click(screen.getByRole('button', { name: 'practice' }))
      fireEvent.click(screen.getByRole('button', { name: 'daily' }))
    } else {
      unmount()
      unmount = renderEquate().unmount
    }
    await act(async () => {})
    return unmount
  }

  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(new Date(`${DAY}T12:00:00Z`))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  for (const path of PATHS) {
    it(`${path} after five wrong rows keeps the rows, so the answer next scores for row 6 — never a first-row 1500`, async () => {
      const { unmount } = renderEquate()
      await narrowDown(5)
      expect(localStorage.getItem(DONE_KEY)).toBeNull() // 끝내지 않았다

      await leaveAndReturn(path, unmount)
      expect(filledRows()).toBe(5)
      expect(screen.getByRole('button', { name: 'daily' })).toHaveAttribute('aria-pressed', 'true')

      await guess(answerFor(DAY)) // 고치기 전: 빈 판의 첫 줄 → 1500
      expect(screen.getByTestId('equate-game-over')).toHaveTextContent('Solved!')
      expect(screen.getByTestId('equate-game-over')).toHaveTextContent(/Solved in 6\/6/)
      expect(storedBest()).toBe(1000)
      expect(screen.getByTestId('equate-game-over')).not.toHaveTextContent(/1,?500/)
      // 이 판이 그날 첫 끝냄이다 — 연속·stats는 정상대로 한 번 센다.
      expect(storedStreak()).toMatchObject({ lastDate: DAY, streak: 1 })
      expect(stats()).toMatchObject({ plays: 1, wins: 1 })
      expect(screen.getByTestId('equate-game-over')).not.toHaveTextContent(/not counted/i)
    })

    it(`${path}: a player with a submitted 1200 best gets no new score to submit from the narrowed-down board`, async () => {
      localStorage.setItem(STORAGE_KEY, '1200')
      localStorage.setItem('submitted:equate', '1200')
      const { unmount } = renderEquate()
      await narrowDown(5)

      await leaveAndReturn(path, unmount)
      await guess(answerFor(DAY))

      expect(localStorage.getItem(STORAGE_KEY)).toBe('1200') // 고치기 전: 1500
      expect(screen.queryByTestId('overlay-submit-form')).toBeNull()
      expect(screen.queryByTestId('overlay-submit')).toBeNull()
    })
  }

  it('a daily that ended during the reveal and was reloaded is counted once, as its first finish', async () => {
    let { unmount } = renderEquate()
    await narrowDown(1)
    await submitMidReveal(answerFor(DAY))
    expect(storedBest()).toBe(0) // 아직 기록 전
    unmount()

    ;({ unmount } = renderEquate())
    await act(async () => {})
    expect(screen.getByTestId('equate-game-over')).toHaveTextContent('Solved!')
    expect(screen.getByTestId('equate-game-over')).not.toHaveTextContent(/not counted/i)
    expect(storedBest()).toBe(1400)
    expect(storedStreak()).toMatchObject({ lastDate: DAY, streak: 1 })
    expect(stats()).toMatchObject({ plays: 1, wins: 1 })
    expect(localStorage.getItem(DONE_KEY)).toBe(DAY)
    expect(progress()).toMatchObject({ date: DAY, recorded: true })
    unmount()

    renderEquate()
    await act(async () => {})
    expect(stats()).toMatchObject({ plays: 1, wins: 1 }) // 두 번 세지 않는다
    expect(storedStreak()).toMatchObject({ lastDate: DAY, streak: 1 })
  })

  it('switching to Practice while the last losing row is revealing still counts the loss once, and the daily is then a replay', async () => {
    renderEquate()
    await narrowDown(5)
    await submitMidReveal(wrongFor(DAY))

    fireEvent.click(screen.getByRole('button', { name: 'practice' }))
    expect(stats()).toMatchObject({ plays: 1, wins: 0 }) // 고치기 전: 타이머가 지워져 기록 0
    expect(localStorage.getItem(DONE_KEY)).toBe(DAY)

    fireEvent.click(screen.getByRole('button', { name: 'daily' }))
    await guess(answerFor(DAY))
    expect(storedBest()).toBe(0)
    expect(screen.getByTestId('equate-game-over')).toHaveTextContent(/not counted/i)
    expect(stats()).toMatchObject({ plays: 1, wins: 0 })
  })

  it("a new UTC day drops yesterday's unfinished board and deals today's", async () => {
    vi.setSystemTime(new Date('2026-12-16T23:50:00Z'))
    const { unmount } = renderEquate()
    await narrowDown(3, '2026-12-16')

    vi.setSystemTime(new Date('2026-12-17T00:10:00Z'))
    replayDaily()
    await act(async () => {})
    expect(filledRows()).toBe(0)
    unmount()

    renderEquate() // 새로고침도 같다
    await act(async () => {})
    expect(filledRows()).toBe(0)
    await guess(answerFor(DAY))
    expect(storedBest()).toBe(1500) // 오늘 판의 정상 첫 끝냄
    expect(screen.getByTestId('equate-game-over')).not.toHaveTextContent(/not counted/i)
  })

  it('a missing, corrupt, foreign or future progress value loads without errors and deals a normal board', async () => {
    const answer = answerFor(DAY)
    const bad = [
      'garbage',
      'null',
      '{}',
      JSON.stringify({ date: '2026-12-18', answer: answerFor('2026-12-18'), guesses: [wrongFor('2026-12-18')], recorded: false }),
      JSON.stringify({ date: DAY, answer: '13+27=41', guesses: [wrongFor(DAY)], recorded: false }),
      JSON.stringify({ date: DAY, answer, guesses: 'x', recorded: false }),
      JSON.stringify({ date: DAY, answer, guesses: ['12345678'], recorded: false }),
      JSON.stringify({ date: DAY, answer, guesses: [answer, wrongFor(DAY)], recorded: false }),
    ]
    for (const raw of [null, ...bad]) {
      localStorage.clear()
      if (raw !== null) localStorage.setItem(PROGRESS_KEY, raw)
      const { unmount } = renderEquate()
      await act(async () => {})
      expect([raw, filledRows()]).toEqual([raw, 0])
      await guess(answer)
      expect([raw, storedBest()]).toEqual([raw, 1500])
      unmount()
    }
  })

  it('a normal first daily saves its rows as it goes and marks the finish recorded', async () => {
    renderEquate()
    await guess(wrongFor(DAY))
    expect(progress()).toEqual({ date: DAY, answer: answerFor(DAY), guesses: [wrongFor(DAY)], recorded: false })
    await guess(answerFor(DAY))
    expect(progress()).toEqual({ date: DAY, answer: answerFor(DAY), guesses: [wrongFor(DAY), answerFor(DAY)], recorded: true })
    expect(storedBest()).toBe(1400)
  })

  it('a replay of a finished daily does not overwrite the saved first attempt', async () => {
    renderEquate()
    await loseDaily()
    const saved = progress()
    expect(saved).toMatchObject({ recorded: true })

    replayDaily()
    await guess(wrongFor(DAY))
    expect(progress()).toEqual(saved)
  })

  // 리뷰 B(카드 755): 같은 기기의 두 탭은 저장소를 나눠 쓴다. 먼저 열어 둔 탭의 빈 판이 다른 탭의 진행을 덮어쓰고
  // 첫 줄 1500을 내면 안 된다. 두 화면이 창 keydown을 같이 받으므로 각 화면의 키패드로 입력한다.
  // (시크릿 창은 저장소가 분리돼 범위 밖.)
  describe('two tabs on one device', () => {
    const KEY_ID: Record<string, string> = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '=': 'eq' }
    const tab = () => {
      const r = renderEquate()
      return { ...r, ui: within(r.container) }
    }
    type Tab = ReturnType<typeof tab>
    const rowsIn = (t: Tab) => t.ui.getAllByTestId('equate-row').filter((r) => (r.textContent ?? '').length === 8).length
    async function guessIn(t: Tab, eq: string, ms = 2000) {
      for (const ch of eq) fireEvent.click(t.ui.getByTestId(`equate-key-${KEY_ID[ch] ?? ch}`))
      fireEvent.click(t.ui.getByTestId('equate-key-enter'))
      await act(async () => {
        vi.advanceTimersByTime(ms)
      })
    }

    it("a tab opened earlier cannot score a first-row 1500 over the other tab's narrowed-down board, nor erase its rows", async () => {
      const b = tab() // 먼저 열어 둔 탭(빈 판)
      const a = tab()
      for (let i = 0; i < 5; i++) await guessIn(a, wrongFor(DAY))
      expect(rowsIn(a)).toBe(5)

      await guessIn(b, answerFor(DAY), 100) // 고치기 전: 1500·제출 칸, 진행 키가 이 한 줄로 덮임
      expect(b.ui.getByTestId('equate-error')).toHaveTextContent(/another tab/i)
      await act(async () => {
        vi.advanceTimersByTime(2000)
      })
      expect(storedBest()).toBe(0)
      expect(localStorage.getItem(DONE_KEY)).toBeNull()
      expect(b.ui.queryByTestId('overlay-submit-form')).toBeNull()
      expect(b.ui.queryByTestId('overlay-submit')).toBeNull()
      expect(rowsIn(b)).toBe(5) // 다른 탭의 진행으로 다시 맞춘다(이번 입력은 버림)
      expect(progress()).toMatchObject({ date: DAY, recorded: false })
      expect(progress().guesses).toHaveLength(5)

      await guessIn(b, answerFor(DAY)) // 이어 받은 판의 6번째 줄 — 그날 첫 끝냄
      expect(storedBest()).toBe(1000)
      expect(storedStreak()).toMatchObject({ lastDate: DAY, streak: 1 })
    })

    it('after the other tab finished the daily, the stale tab becomes a replay and leaves the saved attempt alone', async () => {
      const b = tab()
      const a = tab()
      for (let i = 0; i < 6; i++) await guessIn(a, wrongFor(DAY)) // a가 져서 답이 공개됨
      const saved = progress()
      expect(saved).toMatchObject({ recorded: true })

      await guessIn(b, answerFor(DAY))
      expect(storedBest()).toBe(0)
      expect(progress()).toEqual(saved)
      await guessIn(b, answerFor(DAY))
      expect(b.ui.getByTestId('equate-game-over')).toHaveTextContent(/not counted/i)
      expect(storedBest()).toBe(0)
      expect(stats()).toMatchObject({ plays: 1, wins: 0 })
    })

    it("a tab left on yesterday's board after UTC midnight does not overwrite today's progress from another tab", async () => {
      vi.setSystemTime(new Date('2026-12-16T23:50:00Z'))
      const old = tab()
      vi.setSystemTime(new Date('2026-12-17T00:05:00Z'))
      const today = tab()
      for (let i = 0; i < 3; i++) await guessIn(today, wrongFor(DAY))

      await guessIn(old, wrongFor('2026-12-16'))
      expect(progress()).toMatchObject({ date: DAY, recorded: false })
      expect(progress().guesses).toHaveLength(3)
      expect(rowsIn(old)).toBe(3) // 오늘 판(다른 탭의 진행)으로 옮겨 간다
    })

    it('with storage that refuses writes the daily still plays normally (no resync loop)', async () => {
      const setItem = Storage.prototype.setItem
      const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
        if (k === PROGRESS_KEY) throw new Error('QuotaExceededError')
        return setItem.call(this, k, v)
      })
      const t = tab()
      for (let i = 0; i < 3; i++) await guessIn(t, wrongFor(DAY))
      expect(rowsIn(t)).toBe(3)
      await guessIn(t, answerFor(DAY)) // 4번째 줄
      expect(storedBest()).toBe(1200)
      spy.mockRestore()
    })

    // 리뷰 A R2: 첫 진행 쓰기만 성공하고 그 뒤 쓰기가 거절되면(할당량) 저장값은 1줄에 머문다. 이 탭이 마지막으로 본 값과
    // 같으므로 다른 탭이 쓴 것으로 보지 않는다 — '본 값' 관문·쓰기 성공 때 갱신이 없으면 1줄로 되돌리는 재맞춤이 반복된다.
    it('when only the first progress write succeeds and later ones are refused, the board keeps its rows (no false resync)', async () => {
      const setItem = Storage.prototype.setItem
      let progressWrites = 0
      const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
        if (k === PROGRESS_KEY && ++progressWrites > 1) throw new Error('QuotaExceededError')
        return setItem.call(this, k, v)
      })
      const t = tab()
      for (let i = 1; i <= 4; i++) {
        await guessIn(t, wrongFor(DAY), 100)
        expect([i, t.ui.queryByTestId('equate-error')]).toEqual([i, null])
        await act(async () => {
          vi.advanceTimersByTime(2000)
        })
        expect([i, rowsIn(t)]).toEqual([i, i])
      }
      expect(progress().guesses).toHaveLength(1) // 저장은 첫 줄에서 멈췄다
      await guessIn(t, answerFor(DAY)) // 5번째 줄
      expect(storedBest()).toBe(1100)
      expect(t.ui.getByTestId('equate-game-over')).toHaveTextContent(/Solved in 5\/6/)
      spy.mockRestore()
    })
  })

  it('the FAQ says an unfinished daily picks up where you left off', () => {
    const faq = gamePages.find((g) => g.slug === 'equate')!.faq.find((f) => f.q === 'Can I replay the daily puzzle?')!.a
    expect(faq).toMatch(/An unfinished daily is saved on this device/)
    expect(faq).toMatch(/reloading the page, switching to Practice and back, or pressing Replay Daily before you finish/)
  })
})
