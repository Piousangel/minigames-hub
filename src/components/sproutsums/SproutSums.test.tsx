import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { VINES, solve } from '@/lib/games/sproutsums/engine'
import { dailyBoard } from '@/lib/games/sproutsums/daily'
import { DAILY_KEY, STREAK_KEY, TUTORIAL_KEY } from '@/lib/games/sproutsums/play'
import { SproutSums, missedHint, partialSteps } from './SproutSums'

const hits: string[] = []
vi.mock('@/lib/hit', () => ({ sendHit: (_s: string, e: string) => hits.push(e), visitorId: () => 'v' }))

const DATE = '2026-12-03' // EPOCH(#1, 목 K=3)
const board = dailyBoard(DATE)
const sols = solve(board)
const wrong = VINES.map((_, i) => i).filter((i) => !sols.includes(i))

function tap(cells: readonly number[]) {
  for (const c of cells) fireEvent.pointerDown(screen.getByTestId(`sprout-pot-${c}`))
  act(() => {
    vi.advanceTimersByTime(1500)
  })
}
function mount(search = '', allow = false) {
  window.history.replaceState(null, '', `/x${search}`)
  return render(<SproutSums allowDayOverride={allow} />)
}

describe('SproutSums 화면', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem(TUTORIAL_KEY, '1')
    hits.length = 0
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'Date'] })
    vi.setSystemTime(new Date(`${DATE}T03:00:00Z`))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('오답 검사: 실수 1번 뒤 새로 열어도(새로고침) 실수가 그대로다 — 저장 키 sprout-sums:daily:v1', () => {
    const r = mount()
    tap(VINES[wrong[0]])
    expect(screen.getByTestId('sprout-wilts')).toHaveAccessibleName('1 of 3 leaves wilted')
    expect(JSON.parse(localStorage.getItem(DAILY_KEY)!).tries).toEqual(['w'])
    r.unmount()
    mount()
    expect(screen.getByTestId('sprout-wilts')).toHaveAccessibleName('1 of 3 leaves wilted')
    expect(hits).toEqual(['sprout_wilt', 'sprout_start'])
  })

  it('해를 다 찾으면 연속 +1, 결과 시트는 한 상태(Full bloom · 4/4 · 연속 1)만 보여 준다', async () => {
    mount()
    for (const v of sols) tap(VINES[v])
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(JSON.parse(localStorage.getItem(STREAK_KEY)!).streak).toBe(1)
    expect(screen.getByTestId('sprout-result-title').textContent).toBe('Full bloom!')
    expect(screen.getByLabelText('3 of 3 vines found')).toBeInTheDocument()
    expect(screen.getByTestId('sprout-result-streak').textContent).toBe('1')
    expect(screen.getByTestId('sprout-difficulty').textContent).toBe('Medium · find 3')
    expect(hits).toContain('result_sheet')
    const write = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve())
    Object.assign(navigator, { clipboard: { writeText: write } })
    await act(async () => {
      fireEvent.click(screen.getByTestId('sprout-share'))
    })
    expect(write.mock.calls[0][0]).toMatch(/^Sprout Sums #1 🌼\n🌸🌸🌸 · 0 wilts .*\nhttps:\/\/.*\/sprout-sums\?ref=share-native$/s)
  })

  it('시범 판(/tools ?trial): 결과에 연속·공유 없이 다른 연습 판으로', () => {
    mount('?trial', true)
    expect(screen.getByTestId('sprout-label').textContent).toBe('Sprout Sums · practice 1/6')
    for (const cells of [[0, 3, 4], [1, 5, 8], [2, 5, 9]]) tap(cells)
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.queryByTestId('sprout-share')).toBeNull()
    expect(screen.queryByTestId('sprout-result-streak')).toBeNull()
    fireEvent.click(screen.getByTestId('sprout-replay'))
    // 다시 하기 = 다른 연습 판(같은 판 반복 금지)
    expect(screen.getByTestId('sprout-label').textContent).toBe('Sprout Sums · practice 2/6')
    expect(screen.getByTestId('sprout-found')).toHaveAccessibleName('Easy · 2 to find · 2 left')
    expect(localStorage.getItem(DAILY_KEY)).toBeNull()
  })

  it('4조 지적: 시작 문구에 more가 없고, 하나 찾은 뒤에만 more가 붙는다', () => {
    mount()
    expect(screen.getByTestId('sprout-flash').textContent).toBe(`Find ${sols.length} vines that make ${board.target}.`)
    tap(VINES[sols[0]])
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(screen.getByTestId('sprout-flash').textContent).toMatch(/more/)
  })

  it('4조 지적: 실수가 있으면 Full bloom이 아니다(실수 0일 때만)', () => {
    mount()
    tap(VINES[wrong[0]])
    for (const v of sols) tap(VINES[v])
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.getByTestId('sprout-result-title').textContent).toBe('Garden in bloom')
    expect(screen.getByTestId('sprout-flash').textContent).not.toMatch(/Full bloom/)
  })

  it('4조 지적: 시범 판이 여러 개 — 다음 시범 판은 다른 화단이다', () => {
    mount('?trial', true)
    expect(screen.getByTestId('sprout-label').textContent).toBe('Sprout Sums · practice 1/6')
    for (const cells of [[0, 3, 4], [1, 5, 8], [2, 5, 9]]) tap(cells)
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    const firstTag = screen.getByTestId('sprout-pot-0').textContent
    fireEvent.click(screen.getByTestId('sprout-replay'))
    expect(screen.getByTestId('sprout-label').textContent).toBe('Sprout Sums · practice 2/6')
    expect(screen.getByTestId('sprout-pot-0').textContent).not.toBe(firstTag)
  })

  it('실수 3번이면 끝나고 놓친 덩굴을 보여 준다(화분 누르기 막힘)', () => {
    mount()
    for (const v of wrong.slice(0, 3)) tap(VINES[v])
    expect(screen.getByTestId('sprout-flash').textContent).toMatch(/rests today/)
    expect(screen.getByTestId('sprout-missed').querySelectorAll('li')).toHaveLength(sols.length)
    expect(screen.getByTestId('sprout-pot-0')).toBeDisabled()
  })

  it('공개 경로는 ?day=를 무시한다(오늘 판·저장 그대로)', () => {
    mount('?day=2026-12-07')
    expect(screen.getByTestId('sprout-label').textContent).toBe('Sprout Sums · #1 · Thu')
  })

  it('/tools ?day=: 그날 판을 하되 저장·연속·이벤트를 하지 않는다', () => {
    mount('?day=2026-12-07', true)
    expect(screen.getByTestId('sprout-label').textContent).toBe('Sprout Sums · #5 · Mon · test day')
    expect(screen.getByTestId('sprout-difficulty').textContent).toBe('Easy · find 2')
    const b = dailyBoard('2026-12-07')
    const w = VINES.map((_, i) => i).filter((i) => !solve(b).includes(i))
    tap(VINES[w[0]])
    expect(localStorage.getItem(DAILY_KEY)).toBeNull()
    expect(hits).toEqual([])
  })

  it('열리기 전(UTC 12-02): 공개 경로는 닫힘, /tools는 시험 날짜 링크', () => {
    vi.setSystemTime(new Date('2026-12-02T22:07:00Z'))
    const r = mount()
    expect(screen.getByTestId('sprout-closed')).toBeInTheDocument()
    expect(screen.queryByTestId('sprout-test-days')).toBeNull()
    r.unmount()
    mount('', true)
    expect(screen.getByTestId('sprout-test-days')).toBeInTheDocument()
    // 리뷰 ① 지적 4: 내부 테스트 링크가 출시일 #1 판을 열지 않는다
    const hrefs = [...screen.getByTestId('sprout-test-days').querySelectorAll('a')].map((a) => a.getAttribute('href'))
    expect(hrefs).not.toContain('?day=2026-12-03')
    expect(hrefs).not.toContain('?day=2026-12-04')
    expect(hrefs).toContain('?day=2026-12-05')
  })

  it('튜토리얼: 예시 판에서 정답 3칸을 눌러야 Next, 다른 칸은 안내만, 오답 3칸 뒤 요약', () => {
    localStorage.removeItem(TUTORIAL_KEY)
    mount('?trial', true)
    const next = screen.getByTestId('sprout-tutorial-next')
    expect(next).toBeDisabled()
    fireEvent.click(screen.getByTestId('sprout-tut-pot-1'))
    expect(screen.getByTestId('sprout-tutorial').textContent).toMatch(/glowing pots/)
    for (const c of [7, 0, 4]) fireEvent.click(screen.getByTestId(`sprout-tut-pot-${c}`))
    expect(screen.getByTestId('sprout-tutorial').textContent).toMatch(/makes 10/)
    fireEvent.click(next)
    for (const c of [2, 6, 9]) fireEvent.click(screen.getByTestId(`sprout-tut-pot-${c}`))
    expect(screen.getByTestId('sprout-tutorial').textContent).toMatch(/short|over/)
    fireEvent.click(screen.getByTestId('sprout-tutorial-next'))
    fireEvent.click(screen.getByTestId('sprout-tutorial-ok'))
    expect(localStorage.getItem(TUTORIAL_KEY)).toBe('1')
  })

  it('6조 버그: 놓친 덩굴 수에 맞춘 안내 문구', () => {
    expect(missedHint(1)).toBe('The vine you missed is shown on the bed.')
    expect(missedHint(2)).toBe('Tap A or B to see each vine you missed.')
    expect(missedHint(3)).toBe('Tap A, B or C to see each vine you missed.')
  })

  it('리뷰 ① 지적 1: 다른 탭에서 진 판이 저장된 뒤 이 탭에서 정답을 그어도 이긴 판·승수가 생기지 않는다', () => {
    mount()
    // 다른 탭: 같은 날 실수 3으로 끝남
    localStorage.setItem(DAILY_KEY, JSON.stringify({ date: DATE, found: [], tries: ['w', 'w', 'w'], done: true, won: false, startMs: 1, endMs: 2 }))
    for (const v of sols) tap(VINES[v])
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    const saved = JSON.parse(localStorage.getItem(DAILY_KEY)!)
    expect(saved.won).toBe(false)
    const stats = JSON.parse(localStorage.getItem('stats:sprout-sums') ?? '{"wins":0}')
    expect(stats.wins ?? 0).toBe(0)
    expect(screen.getByTestId('sprout-wilts')).toHaveAccessibleName('3 of 3 leaves wilted')
  })

  it('리뷰 ① 지적 2: 어제 날짜 기록은 오늘 판에 복원되지 않는다', () => {
    localStorage.setItem(DAILY_KEY, JSON.stringify({ date: '2026-12-02', found: [], tries: ['w', 'w', 'w'], done: true, won: false, startMs: 1, endMs: 2 }))
    mount()
    expect(screen.getByTestId('sprout-wilts')).toHaveAccessibleName('0 of 3 leaves wilted')
    expect(screen.queryByTestId('sprout-result')).toBeNull()
  })

  it('리뷰 ① 지적 3: ?trial·?day 판을 끝내도 연속·통계·정원 키에 쓰지 않는다', () => {
    const r = mount('?trial', true)
    for (const cells of [[0, 3, 4], [1, 5, 8], [2, 5, 9]]) tap(cells)
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    r.unmount()
    const b = dailyBoard('2026-12-07')
    mount('?day=2026-12-07', true)
    for (const v of solve(b)) tap(VINES[v])
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    const keys = Object.keys(localStorage)
    expect(keys.filter((k) => /streak|stats:sprout|garden:done/.test(k))).toEqual([])
  })

  it('리뷰 ② 지적 1: 두 탭 — 오래된 탭의 오답은 저장된 실수를 줄이지 못하고, 한 날에 승·패가 둘 다 기록되지 않는다', () => {
    window.history.replaceState(null, '', '/x')
    const A = render(<SproutSums />)
    const B = render(<SproutSums />)
    const tapIn = (r: ReturnType<typeof render>, cells: readonly number[]) => {
      for (const c of cells) fireEvent.pointerDown(within(r.container).getByTestId(`sprout-pot-${c}`))
      act(() => {
        vi.advanceTimersByTime(1500)
      })
    }
    tapIn(A, VINES[wrong[0]]) // A: 오답 1 (저장 [w])
    tapIn(B, VINES[wrong[1]]) // B는 화면 [] — 재읽기로 [w]를 채택하고 이 판정은 버림
    tapIn(A, VINES[wrong[2]]) // A: [w,w]
    tapIn(B, VINES[wrong[3]]) // B 화면 [w] < 저장 [w,w] → 채택, 판정 버림
    tapIn(B, VINES[wrong[4]]) // B: [w,w,w] → 끝(짐)
    expect(JSON.parse(localStorage.getItem(DAILY_KEY)!).tries).toEqual(['w', 'w', 'w'])
    // 진 뒤 A에서 정답을 그어도 이긴 판이 되지 않고 결과 기록은 하루 1번
    for (const v of sols) tapIn(A, VINES[v])
    const saved = JSON.parse(localStorage.getItem(DAILY_KEY)!)
    expect([saved.won, saved.done]).toEqual([false, true])
    const stats = JSON.parse(localStorage.getItem('stats:sprout-sums') ?? '{}')
    expect(stats.plays).toBe(1)
    expect(stats.wins ?? 0).toBe(0)
  })

  it('리뷰 ② 지적 2: ÷가 나누어떨어지지 않는 길을 고르면 3번째 화분 전에 알려 준다(잎은 그대로)', () => {
    // ÷가 있는 테스트 날 판에서 '두 화분까지 고른 순간 ÷가 안 나눠지는' 화분 쌍을 엔진으로 찾는다
    let found: { day: string; pair: number[] } | null = null
    for (const day of ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12']) {
      const b = dailyBoard(day)
      for (const v of VINES)
        for (const two of [[v[0], v[1]], [v[0], v[2]], [v[1], v[2]]])
          if (!found && partialSteps(b.start, b.tags, two).steps.length < 2) found = { day, pair: two }
    }
    expect(found).not.toBeNull()
    mount(`?day=${found!.day}`, true)
    for (const c of found!.pair) fireEvent.pointerDown(screen.getByTestId(`sprout-pot-${c}`))
    expect(screen.getByTestId('sprout-flash').textContent).toMatch(/divides evenly/)
    expect(screen.getByTestId('sprout-wilts')).toHaveAccessibleName('0 of 3 leaves wilted')
  })

  it('리뷰 ② 지적 3: 결과 시트를 연 채 자정이 지나면 새 판 안내', () => {
    mount()
    for (const v of sols) tap(VINES[v])
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.queryByTestId('sprout-new-day')).toBeNull()
    act(() => {
      vi.setSystemTime(new Date('2026-12-04T00:00:05Z'))
      vi.advanceTimersByTime(1500)
    })
    expect(screen.getByTestId('sprout-new-day').textContent).toMatch(/new garden is ready/i)
  })

  it('리뷰 ② 지적 6: 첫 연습 판(쉬운 판)은 Easy로 보인다', () => {
    mount('?trial', true)
    expect(screen.getByTestId('sprout-difficulty').textContent).toBe('Easy · find 3')
  })

  it('D-1203-04 ①: /tools 경로는 ?day 없이 오늘 판을 끝내도 실제 기록(오늘 진행·연속·통계·정원)을 남기지 않는다', () => {
    mount('', true)
    for (const v of sols) tap(VINES[v])
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(screen.getByTestId('sprout-result')).toBeInTheDocument()
    const keys = Object.keys(localStorage).filter((k) => k !== TUTORIAL_KEY)
    expect(keys).toEqual([])
    expect(hits).toEqual([])
  })

  // #446(D-1203-16): 결과 시트 '1 days in a row' 복수형, 실패 시트가 화단을 덮는데 '화단에 글자가 있다'고만 안내, 시도 범례가 이모지(🌸·🍂)라 줄 아이콘과 모양이 다름.
  const lose = (day: string) => {
    const b = dailyBoard(day)
    const s = solve(b)
    const bad = VINES.map((_, i) => i).filter((i) => !s.includes(i))
    for (const v of bad.slice(0, 3)) tap(VINES[v])
    act(() => {
      vi.advanceTimersByTime(2000)
    })
  }
  const streakLabel = () => screen.getByTestId('sprout-result-streak').parentElement!.querySelector('dt')!.textContent
  it('#446 오답 검사: 연속 1이면 "day in a row", 2면 "days in a row"', () => {
    const r = mount()
    lose(DATE)
    expect(screen.getByTestId('sprout-result-streak').textContent).toBe('1')
    expect(streakLabel()).toBe('day in a row')
    r.unmount()
    vi.setSystemTime(new Date('2026-12-04T03:00:00Z'))
    mount()
    lose('2026-12-04')
    expect(screen.getByTestId('sprout-result-streak').textContent).toBe('2')
    expect(streakLabel()).toBe('days in a row')
  })

  it('#446: 진 판 시트는 화단을 덮으므로 "닫으면 화단에서 본다"로 안내하고, 시도 범례는 줄과 같은 아이콘(이모지 0)', () => {
    mount()
    lose(DATE)
    const sheet = screen.getByTestId('sprout-result')
    expect(within(sheet).getByTestId('sprout-result-missed-hint').textContent).toBe('Tap ‘Back to the garden’ to see the vines you missed — they’re lettered on the bed.')
    expect(within(sheet).getByRole('button', { name: 'Back to the garden' })).toBeInTheDocument()
    const legend = within(sheet).getByTestId('sprout-result-wilts')
    expect(legend.textContent).not.toMatch(/🌸|🍂/u)
    expect(within(legend).getByTestId('sprout-legend').textContent!.replace(/\s+/g, ' ')).toBe('( vine · miss)')
    expect(within(legend).getByTestId('sprout-legend').querySelectorAll('svg')).toHaveLength(2)
  })
})
