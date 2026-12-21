import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))

import { GameUnblock } from './GameUnblock'
import { RESULT_ARM_MS, RESULT_DELAY_MS } from './unblockFeel'
import { type Block, type State, LEVELS, fromLevel, slide, solvePath } from '@/lib/games/unblock/engine'
import { DAILY_PAR, dailyLevel } from '@/lib/games/unblock/daily'

const KEY = 'best:unblock'
const PROGRESS = 'unblock:progress'

/** 레벨 1 'First Steps'(XX.A.. / A 세로): A를 한 칸 내리고 X를 끝까지 — par 2. */
function solveFirstSteps() {
  const a = document.querySelector('[data-block="A"]') as HTMLElement
  fireEvent.pointerDown(a, { clientX: 0, clientY: 0, pointerId: 1 })
  fireEvent.pointerUp(a, { pointerId: 1 })
  fireEvent.click(screen.getByLabelText('Cell row 5 column 4'))
  const x = screen.getByTestId('target-block')
  fireEvent.pointerDown(x, { clientX: 0, clientY: 0, pointerId: 2 })
  fireEvent.pointerUp(x, { pointerId: 2 })
  fireEvent.click(screen.getByLabelText('Cell row 3 column 6'))
}

describe('GameUnblock 정원 길 트기 (#287)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('기존 저장값을 그대로 읽는다: Solved·열린 레벨·정원 지도 꽃', () => {
    localStorage.setItem(PROGRESS, '{"best":{"0":2,"1":5},"cur":1}')
    localStorage.setItem(KEY, '2')
    render(<GameUnblock storageKey={KEY} />)
    expect(screen.getByTestId('solved').textContent).toBe('2')
    expect((screen.getByTestId('level-select') as HTMLSelectElement).value).toBe('1')
    const plots = screen.getByTestId('garden-map').querySelectorAll('[data-plot]')
    expect(plots).toHaveLength(42)
    expect(plots[0].getAttribute('data-bloom')).toBe('3')
    expect(plots[1].getAttribute('data-bloom')).toBe('1')
    expect(plots[2].getAttribute('data-bloom')).toBe('0')
    expect(screen.getByTestId('garden-map').textContent).toContain('2 of 42')
  })

  it('한 판 깨면 저장 형식·키는 그대로, 결과에 꽃 3송이', () => {
    render(<GameUnblock storageKey={KEY} />)
    solveFirstSteps()
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(screen.getByTestId('game-over')).toBeTruthy()
    expect(screen.getByTestId('bloom-rating').getAttribute('data-rating')).toBe('3')
    expect(localStorage.getItem(KEY)).toBe('1')
    expect(JSON.parse(localStorage.getItem(PROGRESS)!)).toEqual({ best: { 0: 2 }, cur: 0 })
    const keys = Object.keys(localStorage).filter((k) => k.includes('unblock'))
    expect(keys.sort()).toEqual([KEY, PROGRESS, 'stats:unblock'].sort())
  })

  it('네온·글리프·이모지 0: ► ▶ ◀ 🎉 🏆 없음, 보미·정원 문 SVG', () => {
    const { container } = render(<GameUnblock storageKey={KEY} />)
    const glyphs = ['►', '▶', '◀', '🎉', '🏆']
    // 플레이 중: 게임이 그리는 전부
    for (const g of glyphs) expect(container.textContent).not.toContain(g)
    solveFirstSteps()
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    // 결과: 게임 몫(꽃 평가·Next level·안내 줄). 덮개 아래 'Next: <게임>'·Daily 안내는 공용 GameOverlay 문구라 범위 밖.
    const own = [screen.getByTestId('bloom-rating').parentElement!, screen.getByTestId('next-level'), screen.getByTestId('unblock-hint')]
    for (const el of own) for (const g of glyphs) expect(el.textContent).not.toContain(g)
    // #360 주인공 = 보미. data-art는 캐릭터와 무관한 중립 이름 'hero'
    expect(document.querySelector('[data-testid="target-block"] [data-art="hero"]')).toBeTruthy()
    expect(document.querySelector('[data-art="gate"]')).toBeTruthy()
    expect(document.body.innerHTML).not.toMatch(/#22d3ee|#ff4d6d|#b06bff/i)
  })

  it('레벨 선택은 글자 16px·누르는 높이 44px(text-base·min-h-11)', () => {
    render(<GameUnblock storageKey={KEY} />)
    const sel = screen.getByTestId('level-select')
    expect(sel.className).toContain('text-base')
    expect(sel.className).toContain('min-h-11')
  })
})

// #299 오늘의 정원 — 날짜 고정(2026-12-01 = 풀 0번 판), 최단 풀이를 탭으로 그대로 둔다.
const DAY = '2026-12-01'
const DAILY = `${KEY}:daily`
const STREAK = `${KEY}:streak`

function tapStep(blocks: Block[], id: string, delta: number) {
  const b = blocks.find((x) => x.id === id)!
  const r = b.dir === 'h' ? b.row : delta > 0 ? b.row + b.len - 1 + delta : b.row + delta
  const c = b.dir === 'v' ? b.col : delta > 0 ? b.col + b.len - 1 + delta : b.col + delta
  const el = (b.target ? screen.getByTestId('target-block') : document.querySelector(`[data-block="${id}"]`)) as HTMLElement
  fireEvent.pointerDown(el, { clientX: 0, clientY: 0, pointerId: 1 })
  fireEvent.pointerUp(el, { pointerId: 1 })
  fireEvent.click(screen.getByLabelText(`Cell row ${r + 1} column ${c + 1}`))
}

function solveDaily() {
  const lv = dailyLevel(DAY)
  let st: State = { blocks: lv.blocks.map((b) => ({ ...b })), status: 'playing', moves: 0, levelIndex: 0 }
  for (const step of solvePath(lv)!) {
    tapStep(st.blocks, step.id, step.delta)
    st = slide(st, step.id, step.delta)
  }
  act(() => {
    // 결과 창(카드 769: 판 위 보상 뒤 RESULT_DELAY_MS) + 버튼이 입력을 받기까지(RESULT_ARM_MS)
    vi.advanceTimersByTime(RESULT_DELAY_MS + RESULT_ARM_MS)
  })
}

describe('GameUnblock 오늘의 정원 (#299)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(new Date(`${DAY}T12:00:00Z`))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  // 오답 검사: daily 클리어 뒤 기존 키(best:unblock·unblock:progress)가 한 글자라도 바뀌면 실패.
  it('daily를 풀면 새 키 두 개만 쓰고 기존 저장은 바이트 그대로, 연속 1', async () => {
    localStorage.setItem(PROGRESS, '{"best":{"0":2,"1":5},"cur":1}')
    localStorage.setItem(KEY, '2')
    render(<GameUnblock storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-toggle'))
    expect(screen.getByTestId('unblock-board').getAttribute('data-mode')).toBe('daily')
    expect(screen.getByTestId('par').textContent).toBe(String(DAILY_PAR[0]))
    solveDaily()
    expect(screen.getByTestId('game-over')).toBeTruthy()
    expect(screen.getByTestId('moves').textContent).toBe(String(DAILY_PAR[0]))
    expect(screen.getByTestId('bloom-rating').getAttribute('data-rating')).toBe('3')
    expect(screen.getByTestId('daily-streak').textContent).toBe('1 day')
    expect(screen.getByTestId('streak').textContent).toBe('1')
    expect(localStorage.getItem(KEY)).toBe('2')
    expect(localStorage.getItem(PROGRESS)).toBe('{"best":{"0":2,"1":5},"cur":1}')
    expect(JSON.parse(localStorage.getItem(DAILY)!)).toEqual({ date: DAY, moves: DAILY_PAR[0] })
    expect(JSON.parse(localStorage.getItem(STREAK)!)).toMatchObject({ lastDate: DAY, streak: 1 })
    const keys = Object.keys(localStorage).filter((k) => k.includes('unblock'))
    expect(keys.sort()).toEqual([KEY, PROGRESS, DAILY, STREAK, 'stats:unblock'].sort())
    // 결과 공유: 판 모양 없이 번호·요일·꽃·수 + /unblock?daily=1 + 유입 태그(카드 820, #344 — 경로 그대로, ref는 entryTag로 읽혀야)
    const { entryTag } = await vi.importActual<typeof import('@/lib/hit')>('@/lib/hit')
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    await act(async () => {
      fireEvent.click(screen.getByTestId('daily-share'))
    })
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(writeText.mock.calls[0][0]).toMatch(/^Unblock Daily Garden #1 \(Tue · Medium\)\n🌸🌸🌸 \d+ moves · par \d+\nhttps:\/\/quickminigames\.site\/unblock\?daily=1&ref=share-copy$/)
    const copied = new URL(writeText.mock.calls[0][0].split('\n').at(-1))
    expect(copied.pathname).toBe('/unblock')
    expect(copied.searchParams.get('daily')).toBe('1')
    expect(entryTag(copied.search)).toBe('share-copy')
    expect(screen.getByTestId('daily-share').textContent).toBe('Copied!')
    // 시스템 공유창(모바일): 같은 글 + ?daily=1&ref=share-native, 복사는 하지 않는다
    const share = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { value: share, configurable: true })
    try {
      await act(async () => {
        fireEvent.click(screen.getByTestId('daily-share'))
      })
    } finally {
      Reflect.deleteProperty(navigator, 'share')
    }
    expect(share).toHaveBeenCalledWith({ text: writeText.mock.calls[0][0].split('\n').slice(0, -1).join('\n'), url: 'https://quickminigames.site/unblock?daily=1&ref=share-native' })
    const nativeUrl = new URL(share.mock.calls[0][0].url)
    expect(nativeUrl.pathname).toBe('/unblock')
    expect(nativeUrl.searchParams.get('daily')).toBe('1')
    expect(entryTag(nativeUrl.search)).toBe('share-native')
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('daily-share').textContent).toBe('Shared!')
    // Daily 판에서는 손 레벨 정원 지도를 숨긴다
    expect(screen.queryByTestId('garden-map')).toBeNull()
    // 손 레벨로 돌아가면 열던 레벨·깬 수 그대로, 안내 칸에 오늘 기록
    fireEvent.click(screen.getByTestId('daily-back'))
    expect(screen.getByTestId('solved').textContent).toBe('2')
    expect((screen.getByTestId('level-select') as HTMLSelectElement).value).toBe('1')
    expect(screen.getByTestId('daily-card-status').textContent).toContain(`Solved in ${DAILY_PAR[0]}`)
  })

  it('같은 날 다시 풀면 연속은 그대로 1, 더 많은 수는 오늘 최소 기록을 못 바꾼다', () => {
    localStorage.setItem(DAILY, JSON.stringify({ date: DAY, moves: DAILY_PAR[0] }))
    localStorage.setItem(STREAK, JSON.stringify({ lastDate: DAY, streak: 1, freezes: 0, maxStreak: 1 }))
    render(<GameUnblock storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-play'))
    solveDaily()
    expect(JSON.parse(localStorage.getItem(STREAK)!).streak).toBe(1)
    expect(JSON.parse(localStorage.getItem(DAILY)!).moves).toBe(DAILY_PAR[0])
  })

  it('같은 날 재풀이는 연속 기록을 바이트 그대로 둔다(연속 4일)', () => {
    const rec = JSON.stringify({ lastDate: DAY, streak: 4, freezes: 0, maxStreak: 6 })
    localStorage.setItem(STREAK, rec)
    render(<GameUnblock storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-toggle'))
    solveDaily()
    expect(localStorage.getItem(STREAK)).toBe(rec)
    expect(screen.getByTestId('daily-streak').textContent).toBe('4 days')
  })

  // #302 오답 검사: 자정을 넘겨 어제 판을 푸는 사이 다른 탭이 오늘 판을 풀었으면, 어제 판 풀이가
  // 연속을 1로 리셋하거나 마지막 날짜를 어제로 되돌리면 실패.
  it('자정을 넘겨 어제 판을 풀어도, 이미 오늘 판을 푼 기록(다른 탭)은 그대로', () => {
    vi.setSystemTime(new Date(`${DAY}T23:59:00Z`))
    localStorage.setItem(STREAK, JSON.stringify({ lastDate: '2026-11-30', streak: 4, freezes: 0, maxStreak: 4 }))
    render(<GameUnblock storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-toggle')) // 12-01 판
    // 다른 탭: 자정 뒤 12-02 판을 풀어 연속 6, 오늘 기록 11수
    const other = JSON.stringify({ lastDate: '2026-12-02', streak: 6, freezes: 1, maxStreak: 6 })
    const otherBest = JSON.stringify({ date: '2026-12-02', moves: 11 })
    localStorage.setItem(STREAK, other)
    localStorage.setItem(DAILY, otherBest)
    vi.setSystemTime(new Date('2026-12-02T00:01:00Z'))
    solveDaily() // 열어 둔 12-01 판을 끝까지
    expect(screen.getByTestId('game-over')).toBeTruthy()
    expect(localStorage.getItem(STREAK)).toBe(other)
    expect(localStorage.getItem(DAILY)).toBe(otherBest)
    expect(screen.getByTestId('daily-streak').textContent).toBe('6 days')
  })

  it('이틀 건너뛰면(프리즈 없음) 연속은 1로, 최고 기록은 보존', () => {
    localStorage.setItem(STREAK, JSON.stringify({ lastDate: '2026-11-29', streak: 6, freezes: 0, maxStreak: 6 }))
    render(<GameUnblock storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-toggle'))
    solveDaily()
    expect(JSON.parse(localStorage.getItem(STREAK)!)).toMatchObject({ lastDate: DAY, streak: 1, maxStreak: 6 })
    expect(screen.getByTestId('daily-streak').textContent).toBe('1 day')
  })

  it('사흘 비면 프리즈가 있어도 연속은 1로', () => {
    localStorage.setItem(STREAK, JSON.stringify({ lastDate: '2026-11-28', streak: 9, freezes: 2, maxStreak: 9 }))
    render(<GameUnblock storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-toggle'))
    solveDaily()
    expect(JSON.parse(localStorage.getItem(STREAK)!)).toMatchObject({ lastDate: DAY, streak: 1, freezes: 0, maxStreak: 9 })
  })

  // #304 오답 검사(#302 '시계 되돌림' 테스트를 대체): 저장값의 날짜가 오늘(기기 시계)보다 미래면 — 시계를 앞으로
  // 잘못 맞췄다 바로잡은 흔적 — 실제 날짜가 따라잡을 때까지 연속·오늘 기록이 멈춘다. 두 키 모두 오늘로 정상화되지
  // 않으면 실패. 시계 되돌림과 구분할 수 없어 같은 규칙(DECISIONS 12-02 #304).
  it('저장된 마지막 날짜가 미래(시계 앞으로 → 바로잡음)면 두 키 모두 오늘 기준으로 정상화', () => {
    localStorage.setItem(STREAK, JSON.stringify({ lastDate: '2027-03-01', streak: 7, freezes: 1, maxStreak: 7 }))
    localStorage.setItem(DAILY, JSON.stringify({ date: '2027-03-01', moves: 5 }))
    render(<GameUnblock storageKey={KEY} />)
    // 미래 기록은 '오늘 기록'이 아니다 — 안내 칸은 아직 안 푼 오늘(빨간 점 있음)
    expect(screen.getByTestId('daily-card-status').textContent).toContain('start a streak')
    fireEvent.click(screen.getByTestId('daily-toggle'))
    solveDaily()
    expect(JSON.parse(localStorage.getItem(STREAK)!)).toEqual({ lastDate: DAY, streak: 1, freezes: 0, maxStreak: 7 })
    expect(JSON.parse(localStorage.getItem(DAILY)!)).toEqual({ date: DAY, moves: DAILY_PAR[0] })
    expect(screen.getByTestId('daily-streak').textContent).toBe('1 day')
  })

  // #304 오답 검사: 풀이 직후 보인 연속과 다시 열었을 때의 연속이 다르면 실패(#303: 풀이 직후 7 → 다시 열면 0).
  it('미래 날짜 저장값으로 푼 뒤 다시 열어도 연속·오늘 기록이 풀이 직후와 같다', () => {
    localStorage.setItem(STREAK, JSON.stringify({ lastDate: '2026-12-09', streak: 7, freezes: 1, maxStreak: 7 }))
    const first = render(<GameUnblock storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-toggle'))
    solveDaily()
    const shown = screen.getByTestId('daily-streak').textContent
    first.unmount()
    render(<GameUnblock storageKey={KEY} />)
    expect(screen.getByTestId('daily-card-status').textContent).toContain(`Solved in ${DAILY_PAR[0]}`)
    fireEvent.click(screen.getByTestId('daily-toggle'))
    expect(`${screen.getByTestId('streak').textContent} day`).toBe(shown)
  })

  // #304 오답 검사: 탭을 자정 넘게 열어 두었다가 돌아왔을 때 오늘의 정원 칸·빨간 점이 어제 상태로 남으면 실패.
  for (const ev of ['visibilitychange', 'focus'] as const) {
    it(`자정을 넘긴 탭으로 돌아오면(${ev}) 오늘의 정원 칸·빨간 점이 새 날로 바뀐다`, () => {
      vi.setSystemTime(new Date(`${DAY}T23:50:00Z`))
      localStorage.setItem(DAILY, JSON.stringify({ date: DAY, moves: 9 }))
      localStorage.setItem(STREAK, JSON.stringify({ lastDate: DAY, streak: 3, freezes: 0, maxStreak: 3 }))
      render(<GameUnblock storageKey={KEY} />)
      const card = () => screen.getByTestId('daily-card')
      const dot = () => screen.getByTestId('daily-toggle').querySelector('span')
      expect(card().textContent).toContain('Tuesday')
      expect(screen.getByTestId('daily-card-status').textContent).toContain('Solved in 9')
      expect(dot()).toBeNull()
      vi.setSystemTime(new Date('2026-12-02T00:10:00Z'))
      act(() => {
        if (ev === 'focus') window.dispatchEvent(new Event('focus'))
        else document.dispatchEvent(new Event('visibilitychange'))
      })
      expect(card().textContent).toContain('Wednesday')
      expect(card().textContent).toContain(`par ${DAILY_PAR[1]}`)
      expect(screen.getByTestId('daily-card-status').textContent).toContain('Keep your 3-day garden streak')
      expect(dot()).not.toBeNull()
      // 저장은 읽기만 — 돌아오기만으로는 아무 키도 쓰지 않는다
      expect(JSON.parse(localStorage.getItem(DAILY)!)).toEqual({ date: DAY, moves: 9 })
    })
  }

  it('Daily 판을 푸는 중에 자정을 넘겨 돌아와도 열어 둔 판은 그대로(판을 바꿔치지 않음)', () => {
    vi.setSystemTime(new Date(`${DAY}T23:50:00Z`))
    render(<GameUnblock storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-toggle'))
    vi.setSystemTime(new Date('2026-12-02T00:10:00Z'))
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(screen.getByTestId('unblock-board').getAttribute('aria-label')).toBe(`Unblock daily garden ${DAY}`)
    solveDaily()
    expect(JSON.parse(localStorage.getItem(DAILY)!)).toEqual({ date: DAY, moves: DAILY_PAR[0] })
  })

  // #307 오답 검사(#306 리뷰 ② 부족 1): 시계가 앞선 채 Daily 판을 열고, 푸는 사이 시계가 바로잡히면(판 날짜 > today)
  // 그 풀이가 미래 날짜를 저장하거나 실제 연속을 1로 깎으면 실패 — 두 키 모두 바이트 그대로여야 한다.
  it('시계가 앞선 채 연 판을 시계가 바로잡힌 뒤 풀면 두 키 모두 그대로(미래 날짜 저장 안 함)', () => {
    const streak = JSON.stringify({ lastDate: '2026-11-29', streak: 5, freezes: 1, maxStreak: 5 })
    const best = JSON.stringify({ date: '2026-11-29', moves: 10 })
    localStorage.setItem(STREAK, streak)
    localStorage.setItem(DAILY, best)
    render(<GameUnblock storageKey={KEY} />) // 시계: DAY(12-01) — 실제는 11-30
    fireEvent.click(screen.getByTestId('daily-toggle')) // 12-01 판
    vi.setSystemTime(new Date('2026-11-30T12:00:00Z')) // 시계 보정
    solveDaily()
    expect(screen.getByTestId('game-over')).toBeTruthy()
    expect(localStorage.getItem(STREAK)).toBe(streak)
    expect(localStorage.getItem(DAILY)).toBe(best)
    expect(screen.getByTestId('daily-streak').textContent).toBe('5 days') // 실제 연속(어제까지 5일)
  })

  // #307 오답 검사(#306 리뷰 ② 부족 2): 자정을 넘겨 어제 판을 푼 뒤 손 레벨로 돌아가면, 다음 focus 없이도
  // 오늘의 정원 칸·빨간 점이 오늘 기준이어야 한다. 어제(Tuesday) 칸이 남으면 실패.
  it('자정을 넘겨 어제 판을 풀고 손 레벨로 돌아가면 칸이 바로 오늘 기준', () => {
    vi.setSystemTime(new Date(`${DAY}T23:50:00Z`))
    render(<GameUnblock storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-toggle')) // 12-01 판
    vi.setSystemTime(new Date('2026-12-02T00:10:00Z'))
    solveDaily()
    expect(JSON.parse(localStorage.getItem(STREAK)!)).toMatchObject({ lastDate: DAY, streak: 1 })
    fireEvent.click(screen.getByTestId('daily-back'))
    const card = screen.getByTestId('daily-card')
    expect(card.textContent).toContain('Wednesday')
    expect(card.textContent).toContain(`par ${DAILY_PAR[1]}`)
    expect(screen.getByTestId('daily-card-status').textContent).toContain('Keep your 1-day garden streak')
    expect(screen.getByTestId('daily-toggle').querySelector('span')).not.toBeNull()
    // 오늘 판으로 들어가면 12-02 판
    fireEvent.click(screen.getByTestId('daily-toggle'))
    expect(screen.getByTestId('unblock-board').getAttribute('aria-label')).toBe('Unblock daily garden 2026-12-02')
  })

  // #302 결정: stats:unblock(plays/wins)은 사이트 공통 의미 '이 게임에서 끝낸 판' 그대로 — Daily 승리도 센다.
  it('Daily 승리도 stats:unblock에 1승으로 들어간다(모드 무관 게임 전체 기록)', () => {
    render(<GameUnblock storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-toggle'))
    solveDaily()
    expect(JSON.parse(localStorage.getItem('stats:unblock')!)).toEqual({ plays: 1, wins: 1 })
  })

  it('어제 풀었으면 오늘 풀이로 연속 +1', () => {
    localStorage.setItem(STREAK, JSON.stringify({ lastDate: '2026-11-30', streak: 4, freezes: 0, maxStreak: 4 }))
    render(<GameUnblock storageKey={KEY} />)
    expect(screen.getByTestId('daily-card-status').textContent).toContain('4-day garden streak')
    fireEvent.click(screen.getByTestId('daily-toggle'))
    solveDaily()
    expect(screen.getByTestId('daily-streak').textContent).toBe('5 days')
  })

  it('망가진 daily·streak 값이어도 던지지 않고 기록 없음으로 연다', () => {
    localStorage.setItem(DAILY, '{garbage')
    localStorage.setItem(STREAK, '"nope"')
    render(<GameUnblock storageKey={KEY} />)
    expect(screen.getByTestId('daily-card-status').textContent).toContain('start a streak')
    fireEvent.click(screen.getByTestId('daily-toggle'))
    expect(screen.getByTestId('streak').textContent).toBe('0')
    expect(screen.queryByTestId('best-moves')).toBeNull()
    solveDaily()
    expect(JSON.parse(localStorage.getItem(DAILY)!)).toEqual({ date: DAY, moves: DAILY_PAR[0] })
  })

  it('Reset은 daily 판을 다시 놓는다(손 레벨로 빠지지 않음)', () => {
    render(<GameUnblock storageKey={KEY} />)
    fireEvent.click(screen.getByTestId('daily-toggle'))
    fireEvent.click(screen.getByText('Reset'))
    expect(screen.getByTestId('unblock-board').getAttribute('data-mode')).toBe('daily')
    expect(screen.getByTestId('daily-chip').textContent).toContain('Tue · Medium')
  })
})

// #361 (D-1202-09) 난도 1단계: Next = 추천 경로, 경로 끝 = 엔딩, 저장 형식 그대로.
function solveHandLevel(index: number) {
  let st: State = fromLevel(index)
  for (const step of solvePath(LEVELS[index])!) {
    tapStep(st.blocks, step.id, step.delta)
    st = slide(st, step.id, step.delta)
  }
  act(() => {
    // 결과 창(카드 769: 판 위 보상 뒤 RESULT_DELAY_MS) + 버튼이 입력을 받기까지(RESULT_ARM_MS)
    vi.advanceTimersByTime(RESULT_DELAY_MS + RESULT_ARM_MS)
  })
}

describe('GameUnblock 추천 경로·엔딩 (#361)', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-02T12:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  // 오답 검사: 옛 저장값이 다른 판의 꽃·✓로 옮겨 붙거나, 열기만 했는데 저장 바이트가 바뀌면 실패.
  it('옛 저장값 {"best":{"0":2,"8":6},"cur":8} → 같은 판의 꽃·✓·Solved 2, 저장 바이트 그대로', () => {
    const raw = '{"best":{"0":2,"8":6},"cur":8}'
    localStorage.setItem(PROGRESS, raw)
    localStorage.setItem(KEY, '2')
    render(<GameUnblock storageKey={KEY} />)
    expect(screen.getByTestId('solved').textContent).toBe('2')
    const select = screen.getByTestId('level-select') as HTMLSelectElement
    expect(select.value).toBe('8')
    const ticked = [...select.options].filter((o) => o.textContent!.includes('✓')).map((o) => o.value)
    expect(ticked).toEqual(['0', '8'])
    const plots = [...screen.getByTestId('garden-map').querySelectorAll('[data-plot]')].map((p) => p.getAttribute('data-bloom'))
    expect(plots).toHaveLength(42)
    expect(plots.filter((b) => b !== '0')).toEqual(['3', '3'])
    expect([plots[0], plots[8]]).toEqual(['3', '3'])
    expect(localStorage.getItem(PROGRESS)).toBe(raw)
    expect(localStorage.getItem(KEY)).toBe('2')
  })

  // 오답 검사: 6번(Nudge)에서 Next가 7번(Detour, 흔들기 92%)으로 가면 실패 — 경로상 다음은 35번.
  // #395: 35번 다음은 퇴화 판 9번(탐욕 봇 100%)이 아니라 대체 판 36번(index 35).
  it('Next·N 키는 추천 경로를 따른다: 6번 → 35번 → 36번, 곁길 7번 → 35번', () => {
    localStorage.setItem(PROGRESS, '{"best":{},"cur":5}')
    render(<GameUnblock storageKey={KEY} />)
    const select = () => (screen.getByTestId('level-select') as HTMLSelectElement).value
    fireEvent.click(screen.getByTestId('next'))
    expect(select()).toBe('34')
    fireEvent.keyDown(screen.getByTestId('unblock-board'), { key: 'n' })
    expect(select()).toBe('35')
    fireEvent.click(screen.getByTestId('prev'))
    expect(select()).toBe('34')
    fireEvent.change(screen.getByTestId('level-select'), { target: { value: '6' } })
    fireEvent.click(screen.getByTestId('next'))
    expect(select()).toBe('34')
    // 드롭다운에는 42판 모두(경로에서 빠진 9·10·11·13·15·30·31번도 곁길로 남는다)
    expect((screen.getByTestId('level-select') as HTMLSelectElement).options).toHaveLength(42)
  })

  // 오답 검사: 27번(경로 끝)을 깬 뒤 Next level이 보이거나 1판으로 돌아가면 실패.
  it('경로 끝 27번을 깨면 엔딩(오늘의 정원 버튼 + 카운트다운), Next 없음·1판 순환 없음, 저장 형식 그대로', () => {
    localStorage.setItem(PROGRESS, '{"best":{"0":2},"cur":26}')
    localStorage.setItem(KEY, '1')
    render(<GameUnblock storageKey={KEY} />)
    expect((screen.getByTestId('next') as HTMLButtonElement).disabled).toBe(true)
    expect(document.querySelector('[data-gate-arrow]')).toBeTruthy()
    solveHandLevel(26)
    // 경로 26판 중 2판(1·27번)만 깼으면 'End of the path!' + 경로 기준 2 of 26(혹평 1차: '4 of 35'와 All cleared 모순)
    expect(screen.getByTestId('game-over').textContent).toContain('End of the path!')
    expect(screen.getByTestId('path-progress').textContent).toBe('Garden path: 2 of 26 levels solved')
    // 혹평 2차: 엔딩 위에 '더 있다'는 출구 화살표가 남지 않는다(문 그림은 그대로)
    expect(document.querySelector('[data-art="gate"]')).toBeTruthy()
    expect(document.querySelector('[data-gate-arrow]')).toBeNull()
    expect(screen.queryByTestId('next-level')).toBeNull()
    expect(screen.getByTestId('ending-countdown').textContent).toMatch(/^\d{2}:\d{2}:\d{2}$/)
    fireEvent.keyDown(screen.getByTestId('unblock-board'), { key: 'n' })
    expect((screen.getByTestId('level-select') as HTMLSelectElement).value).toBe('26')
    expect(JSON.parse(localStorage.getItem(PROGRESS)!)).toEqual({ best: { 0: 2, 26: 25 }, cur: 26 })
    expect(Object.keys(JSON.parse(localStorage.getItem(PROGRESS)!)).sort()).toEqual(['best', 'cur'])
    expect(localStorage.getItem(KEY)).toBe('2')
    fireEvent.click(screen.getByTestId('ending-daily'))
    expect(screen.getByTestId('unblock-board').getAttribute('data-mode')).toBe('daily')
  })

  it('경로 25판을 깬 기록으로 27번을 깨면 All cleared!(경로 26 of 26)', () => {
    const best: Record<number, number> = {}
    for (const i of [0, 1, 5, 34, 35, 36, 37, 38, 28, 39, 27, 17, 18, 19, 31, 20, 21, 22, 32, 23, 24, 40, 41, 33, 25]) best[i] = 99
    localStorage.setItem(PROGRESS, JSON.stringify({ best, cur: 26 }))
    render(<GameUnblock storageKey={KEY} />)
    solveHandLevel(26)
    expect(screen.getByTestId('game-over').textContent).toContain('All cleared!')
    expect(screen.getByTestId('path-progress').textContent).toBe('Garden path: 26 of 26 levels solved')
  })

  it('새 판(35번)을 깨면 index 34에 기록되고 Next는 36번(#395 대체 판)', () => {
    localStorage.setItem(PROGRESS, '{"best":{},"cur":34}')
    render(<GameUnblock storageKey={KEY} />)
    solveHandLevel(34)
    expect(JSON.parse(localStorage.getItem(PROGRESS)!)).toEqual({ best: { 34: 5 }, cur: 34 })
    fireEvent.click(screen.getByTestId('next-level'))
    expect((screen.getByTestId('level-select') as HTMLSelectElement).value).toBe('35')
  })

  // #395 오답 검사: 경로에서 빠진 판(9·10·11·13·15·30·31번 = index 8·9·10·12·14·29·30)의 옛 기록이 읽는 동안
  // 한 바이트라도 바뀌거나, 지도에서 꽃이 사라지거나, 경로 이동으로 cur가 덮이면 실패.
  it('경로에서 빠진 판의 옛 저장값(unblock:progress)은 바이트 그대로, 꽃·✓도 그대로', () => {
    const old = '{"best":{"8":6,"9":7,"10":9,"12":8,"14":10,"29":20,"30":24},"cur":14}'
    localStorage.setItem(PROGRESS, old)
    localStorage.setItem(KEY, '7')
    render(<GameUnblock storageKey={KEY} />)
    expect(localStorage.getItem(PROGRESS)).toBe(old)
    expect(screen.getByTestId('solved').textContent).toBe('7')
    const select = screen.getByTestId('level-select') as HTMLSelectElement
    expect(select.value).toBe('14')
    const ticked = [...select.options].filter((o) => o.textContent!.includes('✓')).map((o) => o.value)
    expect(ticked).toEqual(['8', '9', '10', '12', '14', '29', '30'])
    const plots = [...screen.getByTestId('garden-map').querySelectorAll('[data-plot]')].map((p) => p.getAttribute('data-bloom'))
    expect([8, 9, 10, 12, 14, 29, 30].map((i) => plots[i])).toEqual(['3', '2', '2', '3', '3', '3', '2'])
    expect(localStorage.getItem(PROGRESS)).toBe(old)
    expect(localStorage.getItem(KEY)).toBe('7')
  })

  // #470 오답 검사: 옛 경로(#361) 완주자가 경로에서 빠진 판(15번 = index 14)에서 Next를 누르면 이미 깬 35번(index 34)으로
  // 되돌아가면 실패 — 경로에서 아직 안 깬 첫 판 36번(index 35)으로 간다. 저장 바이트는 그대로.
  const OLD_PATH = [0, 1, 5, 34, 8, 9, 10, 12, 28, 14, 27, 17, 18, 19, 31, 20, 21, 22, 32, 23, 24, 29, 30, 33, 25, 26]
  const oldFinisher = (cur: number) => {
    const best: Record<number, number> = {}
    for (const i of OLD_PATH) best[i] = 99
    best[8] = 6
    best[14] = 10
    return JSON.stringify({ best, cur })
  }

  it('#470 옛 경로 완주자: 빠진 판 15번에서 Next·N → 경로의 첫 미해결 판 36번(index 35), 저장 바이트 그대로', () => {
    const raw = oldFinisher(14)
    localStorage.setItem(PROGRESS, raw)
    localStorage.setItem(KEY, '26')
    render(<GameUnblock storageKey={KEY} />)
    const select = () => (screen.getByTestId('level-select') as HTMLSelectElement).value
    expect(select()).toBe('14')
    fireEvent.click(screen.getByTestId('next'))
    expect(select()).toBe('35')
    // 경로 판(이미 깬 6번 = index 5)에서도 같은 규칙 — 깬 35번을 건너뛰고 36번
    fireEvent.change(screen.getByTestId('level-select'), { target: { value: '5' } })
    fireEvent.keyDown(screen.getByTestId('unblock-board'), { key: 'n' })
    expect(select()).toBe('35')
    expect(localStorage.getItem(KEY)).toBe('26')
    expect(Object.keys(JSON.parse(localStorage.getItem(PROGRESS)!).best)).toHaveLength(26)
  })

  it('#470 옛 경로 완주자가 27번을 다시 깨면 숫자는 정직하게 19 of 26, 새 판 7개가 경로에 더해졌다는 문구', () => {
    localStorage.setItem(PROGRESS, oldFinisher(26))
    localStorage.setItem(KEY, '26')
    render(<GameUnblock storageKey={KEY} />)
    solveHandLevel(26)
    expect(screen.getByTestId('game-over').textContent).toContain('End of the path!')
    expect(screen.getByTestId('path-progress').textContent).toBe('Garden path: 19 of 26 levels solved')
    expect(screen.getByTestId('path-added').textContent).toBe('7 new levels were added to the path — not solved yet.')
    expect(localStorage.getItem(KEY)).toBe('26')
  })

  it('#470 처음 방문자(빠진 판 기록 없음)의 엔딩에는 새 판 문구가 없다', () => {
    localStorage.setItem(PROGRESS, '{"best":{"0":2},"cur":26}')
    render(<GameUnblock storageKey={KEY} />)
    solveHandLevel(26)
    expect(screen.getByTestId('path-progress').textContent).toBe('Garden path: 2 of 26 levels solved')
    expect(screen.queryByTestId('path-added')).toBeNull()
  })
})

describe('Play next 오늘 판 링크(?daily=1, #392)', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => window.history.replaceState(null, '', '/'))

  it('?daily=1로 들어오면 오늘의 정원 판으로 바로 열리고, 저장은 건드리지 않는다', () => {
    window.history.replaceState(null, '', '/unblock?ref=next&daily=1')
    render(<GameUnblock storageKey={KEY} />)
    expect(screen.getByTestId('unblock-board').getAttribute('data-mode')).toBe('daily')
    expect(localStorage.length).toBe(0)
  })

  it('?daily=1 진입 → Levels를 누르면 저장된 손 레벨(cur)로 돌아가고 진행 저장의 cur·best는 그대로(리뷰 ①)', () => {
    const saved = JSON.stringify({ best: { 0: 2, 1: 3, 2: 4 }, cur: 3 })
    localStorage.setItem(PROGRESS, saved)
    localStorage.setItem(KEY, '3')
    window.history.replaceState(null, '', '/unblock?ref=next&daily=1')
    render(<GameUnblock storageKey={KEY} />)
    expect(screen.getByTestId('unblock-board').getAttribute('data-mode')).toBe('daily')
    expect(localStorage.getItem(PROGRESS)).toBe(saved) // 진입만으로는 쓰지 않는다
    fireEvent.click(screen.getByRole('button', { name: /^Levels$/ }))
    expect(screen.getByTestId('unblock-board').getAttribute('data-mode')).toBe('levels')
    expect(screen.getByTestId('unblock-board').getAttribute('aria-label')).toMatch(/^Unblock level 4:/)
    const p = JSON.parse(localStorage.getItem(PROGRESS)!)
    expect(p.cur).toBe(3)
    expect(p.best).toEqual({ 0: 2, 1: 3, 2: 4 })
  })

  it('파라미터가 없으면 예전처럼 손 레벨로 연다', () => {
    window.history.replaceState(null, '', '/unblock?ref=next')
    render(<GameUnblock storageKey={KEY} />)
    expect(screen.getByTestId('unblock-board').getAttribute('data-mode')).toBe('levels')
  })
})
