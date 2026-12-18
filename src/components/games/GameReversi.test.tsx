import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
vi.mock('@/lib/gameStats', async (orig) => {
  const real = await orig<typeof import('@/lib/gameStats')>()
  return { ...real, recordResult: vi.fn(real.recordResult) }
})
// 카드 786 리뷰 B: 승리 Confetti가 한 판에 몇 번 터지는지 센다(active가 켜질 때마다 1회 — 실제 Confetti 효과와 같은 조건).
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

import { GameReversi, easierOf, nextStreak, suggestionFor, type LossStreak } from './GameReversi'
import { GameNavProvider } from '@/components/GameNav'
import { sendHit } from '@/lib/hit'
import { recordResult } from '@/lib/gameStats'

const STORAGE_KEY = 'best:reversi'

type Rule = 'lose' | 'win' | 'tie'
// #481 채점(PR #638)의 결정적 규칙: hard · Math.random=()=>0 · 합법 수 DOM 순서에서
// 패 = 0번째 · 승 = 5 % len · 무 = (4n+3) % len (n = 플레이어가 둔 수, 0부터)
const pick = (rule: Rule, n: number, len: number): number =>
  rule === 'lose' ? 0 : rule === 'win' ? 5 % len : (4 * n + 3) % len

const legalCells = () => screen.queryAllByRole('gridcell').filter((b) => /play here$/.test(b.getAttribute('aria-label') ?? ''))
// 보이는 결과 덮개(카드 786: 접은 덮개는 DOM에 남되 hidden 감싸개 안이라 '안 보임'으로 친다)
const resultShown = () =>
  ['reversi-result-win', 'reversi-result-lose', 'reversi-result-tie'].find((id) => {
    const el = screen.queryByTestId(id)
    return el !== null && el.closest('[hidden]') === null
  }) ?? null

/** 결과 덮개가 뜰 때까지 규칙대로 둔다. 반환: 결과 testId·디스크 수·둔 수 */
function playOut(rule: Rule) {
  let n = 0
  for (let guard = 0; guard < 400 && resultShown() === null; guard++) {
    const cells = legalCells()
    if (cells.length > 0) {
      fireEvent.click(cells[pick(rule, n, cells.length)])
      n++
    }
    act(() => {
      vi.advanceTimersByTime(1000)
    })
  }
  const discs = screen
    .getByTestId('reversi-board')
    .querySelectorAll('[role="gridcell"]')
  let d = 0
  let l = 0
  for (const c of discs) {
    const lab = c.getAttribute('aria-label') ?? ''
    if (lab.endsWith('your dark disc')) d++
    else if (lab.endsWith('computer light disc')) l++
  }
  return { result: resultShown(), d, l, moves: n }
}

async function boot() {
  render(<GameReversi storageKey={STORAGE_KEY} />)
  await act(async () => {})
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  vi.mocked(sendHit).mockClear()
  vi.mocked(recordResult).mockClear()
  confetti.bursts = 0
  sessionStorage.clear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('오답 검사(#672) — 결정적 재현 3종·저장 키·recordResult가 리마스터 전 main(3122cc3)과 같다', () => {
  it('패 규칙 → 25–39, 기록 {"w":0,"l":1,"d":0}', async () => {
    await boot()
    expect(playOut('lose')).toEqual({ result: 'reversi-result-lose', d: 25, l: 39, moves: 30 })
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"w":0,"l":1,"d":0}')
    expect(vi.mocked(recordResult).mock.calls).toEqual([['reversi', { won: false }]])
  })

  it('승 규칙 → 36–28, 기록 {"w":1,"l":0,"d":0}', async () => {
    await boot()
    expect(playOut('win')).toEqual({ result: 'reversi-result-win', d: 36, l: 28, moves: 31 })
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"w":1,"l":0,"d":0}')
    expect(vi.mocked(recordResult).mock.calls).toEqual([['reversi', { won: true }]])
  })

  it('무 규칙 → 32–32 tie 덮개, 기록 {"w":0,"l":0,"d":1}, recordResult는 won:false(기록 형식 그대로)', async () => {
    await boot()
    const r = playOut('tie')
    expect([r.result, r.d, r.l]).toEqual(['reversi-result-tie', 32, 32])
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"w":0,"l":0,"d":1}')
    expect(vi.mocked(recordResult).mock.calls).toEqual([['reversi', { won: false }]])
  })

  it('새 저장 키 0 — 패·승 두 판 뒤 localStorage 키 목록', async () => {
    await boot()
    playOut('lose')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    playOut('win')
    expect(Object.keys(localStorage).sort()).toEqual(['best:reversi', 'stats:reversi'])
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"w":1,"l":1,"d":0}')
  })
})

const panelColor = (testId: string) =>
  (screen.getByTestId(testId).querySelector('[data-overlay-panel]') as HTMLElement).style.color

describe('정원 리마스터(#672) — 결과 덮개(Ha)', () => {
  it('무승부는 draw 덮개(중립색), 패배는 lose 덮개', async () => {
    await boot()
    playOut('tie')
    expect(panelColor('reversi-result-tie')).toBe('var(--fg-muted)')
    expect(screen.getByTestId('reversi-result-tie').querySelector('[data-overlay-panel]')?.textContent).toContain('Dead even')
  })

  it('패배: 디스크 차·전적(읽기만)', async () => {
    localStorage.setItem(STORAGE_KEY, '{"w":2,"l":5,"d":1}')
    await boot()
    playOut('lose')
    expect(panelColor('reversi-result-lose')).toBe('var(--neon-red)')
    expect(screen.getByTestId('reversi-margin').textContent).toBe('25–39 · Lost by 14 discs')
    expect(screen.getByTestId('reversi-record').textContent).toBe('Record 2W · 6L · 1D')
    expect(screen.queryByTestId('reversi-compare')).toBeNull()
  })

  it('연패 두 번째 화면은 첫 화면과 다르다(지난 판 대비 줄 + 전적)', async () => {
    await boot()
    playOut('lose')
    const first = screen.getByTestId('reversi-result-lose').textContent
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    playOut('lose')
    const second = screen.getByTestId('reversi-result-lose').textContent
    expect(second).not.toBe(first)
    expect(screen.getByTestId('reversi-compare').textContent).toBe('Same gap as last game (lost by 14)')
    expect(screen.getByTestId('reversi-record').textContent).toBe('Record 0W · 2L · 0D')
  })

  it('패 → 승: 지난 판 줄', async () => {
    await boot()
    playOut('lose')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    playOut('win')
    expect(screen.getByTestId('reversi-margin').textContent).toBe('36–28 · Won by 8 discs')
    expect(screen.getByTestId('reversi-compare').textContent).toBe('Last game: lost by 14')
  })
})

describe('정원 리마스터(#672) — 측정 부속', () => {
  it('난이도 칩 rv_diff_*, 끝 rv_end_<난이도>_<w|l|d>', async () => {
    await boot()
    fireEvent.click(screen.getByRole('button', { name: 'easy' }))
    expect(sendHit).toHaveBeenCalledWith('reversi', 'rv_diff_easy')
    fireEvent.click(screen.getByRole('button', { name: 'hard' }))
    expect(sendHit).toHaveBeenCalledWith('reversi', 'rv_diff_hard')
    playOut('tie')
    expect(vi.mocked(sendHit).mock.calls.filter(([, e]) => String(e).startsWith('rv_end'))).toEqual([['reversi', 'rv_end_hard_d']])
  })
})

describe('정원 리마스터(#672) — 정원 판(Hb)·칩(Hc)', () => {
  it('판·칸·합법 점에 emerald·neon-green 클래스 0, 칸 바탕은 정원 이끼색', async () => {
    await boot()
    const board = screen.getByTestId('reversi-board')
    expect(board.outerHTML).not.toMatch(/emerald|neon-green/)
    expect(board.getAttribute('data-rv-board')).toBe('garden')
    const cell = board.querySelector('[role="gridcell"]') as HTMLElement
    // #786 정원 세이지(#7a8a4c) — '당구대 초록' #558f41(rgb 85,143,65)에서 바뀜. (행+열) 홀수 칸은 잔디 줄무늬 #738446
    expect(cell.style.backgroundColor).toBe('rgb(122, 138, 76)')
    expect((board.querySelectorAll('[role="gridcell"]')[1] as HTMLElement).style.backgroundColor).toBe('rgb(115, 132, 70)')
    const dot = board.querySelector('[data-rv-dot]') as HTMLElement
    expect(dot.style.backgroundColor).toBe('rgb(42, 26, 12)')
  })

  it('난이도 칩 높이 클래스 ≥44px(min-h-11), 기본 hard 선택', async () => {
    await boot()
    for (const name of ['easy', 'hard']) {
      expect(screen.getByRole('button', { name }).className).toMatch(/\bmin-h-11\b/)
    }
    expect(screen.getByRole('button', { name: 'hard' }).getAttribute('aria-pressed')).toBe('true')
  })
})

describe('#696 Medium·연패 뒤 한 단계 쉽게·내 색', () => {
  const suggestBtn = () => screen.queryByTestId('reversi-suggest')

  it('순수 규칙: 같은 난이도 2연패에서만 한 단계 쉬운 난이도, Easy면 없음', () => {
    expect([easierOf('hard'), easierOf('medium'), easierOf('easy')]).toEqual(['medium', 'easy', null])
    let s: LossStreak = { diff: 'hard', n: 0 }
    s = nextStreak(s, 'hard', true)
    expect(suggestionFor(s)).toBeNull()
    s = nextStreak(s, 'hard', true)
    expect(suggestionFor(s)).toBe('medium')
    expect(nextStreak(s, 'hard', false)).toEqual({ diff: 'hard', n: 0 })
    expect(nextStreak(s, 'medium', true)).toEqual({ diff: 'medium', n: 1 })
    expect(suggestionFor({ diff: 'easy', n: 5 })).toBeNull()
  })

  it('칩 3개(easy·medium·hard) 모두 min-h-11, medium 칩 → rv_diff_medium', async () => {
    await boot()
    for (const name of ['easy', 'medium', 'hard']) {
      expect(screen.getByRole('button', { name }).className).toMatch(/\bmin-h-11\b/)
    }
    fireEvent.click(screen.getByRole('button', { name: 'medium' }))
    expect(sendHit).toHaveBeenCalledWith('reversi', 'rv_diff_medium')
  })

  it('Hard 1패 → 제안 없음, 2연패 → Try Medium(rv_suggest_show) → 누르면 Medium 새 판(rv_suggest_take), 저장 키·기록 그대로', async () => {
    await boot()
    playOut('lose')
    expect(suggestBtn()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    playOut('lose')
    expect(suggestBtn()?.textContent).toBe('Try Medium')
    expect(sendHit).toHaveBeenCalledWith('reversi', 'rv_suggest_show')
    fireEvent.click(suggestBtn()!)
    expect(sendHit).toHaveBeenCalledWith('reversi', 'rv_suggest_take')
    expect(screen.getByRole('button', { name: 'medium' }).getAttribute('aria-pressed')).toBe('true')
    expect(resultShown()).toBeNull()
    expect(Object.keys(localStorage).sort()).toEqual(['best:reversi', 'stats:reversi'])
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"w":0,"l":2,"d":0}')
  })

  it('승리·무승부 뒤엔 제안이 뜨지 않는다(연패 끊김)', async () => {
    await boot()
    playOut('lose')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    playOut('win')
    expect(suggestBtn()).toBeNull()
    fireEvent.click(screen.getAllByRole('button', { name: 'New Game' }).at(-1)!)
    playOut('tie')
    expect(suggestBtn()).toBeNull()
    expect(vi.mocked(sendHit).mock.calls.some(([, e]) => e === 'rv_suggest_show')).toBe(false)
  })

  it('Medium으로 진 판은 rv_end_medium_l', async () => {
    await boot()
    fireEvent.click(screen.getByRole('button', { name: 'medium' }))
    playOut('lose')
    expect(vi.mocked(sendHit).mock.calls.filter(([, e]) => String(e).startsWith('rv_end_medium'))).toHaveLength(1)
  })

  it('내 색 표시: 판 위에 글자(You … dark · CPU … light)', async () => {
    await boot()
    expect(screen.getByTestId('reversi-colors').textContent).toMatch(/^You\s*dark\s*·\s*CPU\s*light$/)
  })
})

/** 판 위 디스크 개수(aria-label 기준) */
function boardDiscs() {
  let d = 0
  let l = 0
  for (const c of screen.getByTestId('reversi-board').querySelectorAll('[role="gridcell"]')) {
    const lab = c.getAttribute('aria-label') ?? ''
    if (lab.endsWith('your dark disc')) d++
    else if (lab.endsWith('computer light disc')) l++
  }
  return { d, l }
}

/** 마지막 수까지 두되 결과 덮개를 기다리지 않는다(세기 연출 확인용) — 반환: 마지막 수를 둔 뒤 흐른 시간 0 */
function playToEnd(rule: Rule) {
  let n = 0
  for (let guard = 0; guard < 400; guard++) {
    if (screen.queryByTestId('reversi-tally') || resultShown()) return
    const cells = legalCells()
    if (cells.length > 0) {
      fireEvent.click(cells[pick(rule, n, cells.length)])
      n++
      if (screen.queryByTestId('reversi-tally') || resultShown()) return
    }
    for (let t = 0; t < 20; t++) {
      act(() => {
        vi.advanceTimersByTime(50)
      })
      if (screen.queryByTestId('reversi-tally') || resultShown()) return
    }
  }
}

describe('#786 끝난 판 복기 — 디스크 세기 연출 · 덮개 접기', () => {
  it('오답 검사: 덮개를 접으면 판 64칸이 남고, 판 위 디스크 수 = 결과 숫자(25–39), 다시 열 수 있다', async () => {
    await boot()
    playOut('lose')
    const margin = screen.getByTestId('reversi-margin').textContent!
    fireEvent.click(screen.getByRole('button', { name: 'View board' }))
    expect(resultShown()).toBeNull()
    expect(screen.getByTestId('reversi-board').querySelectorAll('[role="gridcell"]')).toHaveLength(64)
    const { d, l } = boardDiscs()
    expect(margin.startsWith(`${d}–${l} `)).toBe(true)
    expect([d, l]).toEqual([25, 39])
    const reopen = screen.getByTestId('reversi-show-result')
    expect(reopen.textContent).toContain('25–39')
    fireEvent.click(reopen)
    expect(resultShown()).toBe('reversi-result-lose')
    expect(screen.queryByTestId('reversi-show-result')).toBeNull()
  })

  it('세기 연출: 마지막 수 뒤 판 위 세기가 먼저, ≥600ms 지나서 결과 덮개 — 기록은 마지막 수에 바로(1회)', async () => {
    await boot()
    playToEnd('win')
    expect(screen.getByTestId('reversi-tally')).toBeTruthy()
    expect(resultShown()).toBeNull()
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"w":1,"l":0,"d":0}')
    act(() => {
      vi.advanceTimersByTime(590)
    })
    expect(resultShown()).toBeNull()
    act(() => {
      vi.advanceTimersByTime(410)
    })
    // 세기가 끝나 판 위 숫자 = 최종 디스크 수, 덮개는 아직
    expect(resultShown()).toBeNull()
    expect(screen.getByTestId('reversi-tally').textContent).toMatch(/You 36[\s\S]*CPU 28/)
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(resultShown()).toBe('reversi-result-win')
    expect(screen.queryByTestId('reversi-tally')).toBeNull()
    expect(vi.mocked(recordResult).mock.calls).toEqual([['reversi', { won: true }]])
  })

  it('세기 중 New Game → 덮개가 뒤늦게 뜨지 않는다', async () => {
    await boot()
    playToEnd('lose')
    fireEvent.click(screen.getAllByRole('button', { name: 'New Game' })[0])
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(resultShown()).toBeNull()
    expect(screen.queryByTestId('reversi-tally')).toBeNull()
  })

  it('reduced-motion이면 연출 0 — 마지막 수에 바로 결과', async () => {
    const mm = window.matchMedia
    window.matchMedia = ((q: string) => ({ ...mm(q), matches: q.includes('reduce') })) as typeof window.matchMedia
    try {
      await boot()
      playToEnd('lose')
      expect(resultShown()).toBe('reversi-result-lose')
    } finally {
      window.matchMedia = mm
    }
  })
})

/** 마지막 수가 놓인 순간(끝판 표시가 막 시작)에서 멈춘다 — 'Counting discs…'가 처음 보이거나 결과가 뜨면 */
function playUntilOver(rule: Rule) {
  const ended = () => screen.queryAllByText('Counting discs…').length > 0 || resultShown() !== null
  let n = 0
  for (let guard = 0; guard < 400; guard++) {
    if (ended()) return
    const cells = legalCells()
    if (cells.length > 0) {
      fireEvent.click(cells[pick(rule, n, cells.length)])
      n++
      if (ended()) return
    }
    for (let t = 0; t < 40; t++) {
      act(() => {
        vi.advanceTimersByTime(25)
      })
      if (ended()) return
    }
  }
}

const nextShows = () => vi.mocked(sendHit).mock.calls.filter(([, e]) => e === 'next_show').length

/** 덮개 접기 → 다시 열기 한 번 */
function foldAndReopen() {
  fireEvent.click(screen.getByRole('button', { name: 'View board' }))
  fireEvent.click(screen.getByTestId('reversi-show-result'))
}

describe('카드 786 리뷰 B — 덮개 접기/열기: 포커스·판당 1회 부수 효과·라이브 영역·마지막 수 애니메이션', () => {
  it('포커스: View board → Show result 버튼, Show result → 덮개 첫 버튼(BODY로 빠지지 않는다)', async () => {
    await boot()
    playOut('lose')
    fireEvent.click(screen.getByRole('button', { name: 'View board' }))
    expect(document.activeElement).toBe(screen.getByTestId('reversi-show-result'))
    fireEvent.click(screen.getByTestId('reversi-show-result'))
    expect(resultShown()).toBe('reversi-result-lose')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Try again' }))
    // 한 번 더 — 접기/열기를 되풀이해도 같은 자리로
    fireEvent.click(screen.getByRole('button', { name: 'View board' }))
    expect(document.activeElement).toBe(screen.getByTestId('reversi-show-result'))
  })

  it('접었다 열기 3번: next_show 1회 · 승리 Confetti 1회(공용 GameOverlay는 그대로)', async () => {
    render(
      <GameNavProvider slug="reversi">
        <GameReversi storageKey={STORAGE_KEY} />
      </GameNavProvider>,
    )
    await act(async () => {})
    playOut('win')
    expect(resultShown()).toBe('reversi-result-win')
    expect(nextShows()).toBe(1)
    expect(confetti.bursts).toBe(1)
    for (let i = 0; i < 3; i++) foldAndReopen()
    expect(resultShown()).toBe('reversi-result-win')
    expect(nextShows()).toBe(1)
    expect(confetti.bursts).toBe(1)
    // 새 판은 새로 센다(판당 1회)
    fireEvent.click(screen.getAllByRole('button', { name: 'New Game' }).at(-1)!)
    playOut('win')
    expect(nextShows()).toBe(2)
    expect(confetti.bursts).toBe(2)
  })

  // reversi는 주간 리더보드 대상이 아니라 실제 화면엔 제출 칸이 없다. 공용 덮개 안 상태가 접기/열기에 유지되는지를
  // 리더보드 게임 slug(snake) 문맥으로 고정한다 — 덮개를 언마운트·show 재토글하면 제출 칸이 처음 상태로 돌아간다.
  it('접었다 열기 3번: 덮개 안 점수 제출 칸 상태(Submitted)가 그대로', async () => {
    localStorage.setItem('best:snake', '500')
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ submitted: { score: 500 } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    try {
      render(
        <GameNavProvider slug="snake">
          <GameReversi storageKey={STORAGE_KEY} />
        </GameNavProvider>,
      )
      await act(async () => {})
      playOut('lose')
      fireEvent.change(screen.getByTestId('overlay-submit-name'), { target: { value: 'Ann' } })
      fireEvent.submit(screen.getByTestId('overlay-submit-form'))
      await act(async () => {})
      await act(async () => {})
      expect(screen.getByTestId('overlay-submit-done')).toBeTruthy()
      for (let i = 0; i < 3; i++) foldAndReopen()
      expect(screen.getByTestId('overlay-submit-done')).toBeTruthy()
      expect(fetchMock).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('라이브 영역: 세기 알약은 낭독 안 함(aria-hidden), 상시 role=status가 "Counting discs…" → 최종 숫자 한 번', async () => {
    await boot()
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('')
    playToEnd('win')
    const pill = screen.getByTestId('reversi-tally')
    expect(pill.getAttribute('aria-hidden')).toBe('true')
    expect(pill.getAttribute('aria-live')).toBeNull()
    const said: string[] = []
    for (let t = 0; t < 120 && resultShown() === null; t++) {
      const now = screen.getByRole('status').textContent ?? ''
      if (now && said.at(-1) !== now) said.push(now)
      act(() => {
        vi.advanceTimersByTime(30)
      })
    }
    expect(resultShown()).toBe('reversi-result-win')
    expect(said).toEqual(['Counting discs…', 'Final count: You 36, CPU 28'])
    // 같은 노드가 상시 마운트(세기 동안 새로 생긴 라이브 영역은 낭독이 빠지기 쉽다)
    expect(screen.getByRole('status')).toBe(status)
  })

  it('마지막 수: 뒤집기·놓기 애니메이션이 끝난 뒤 세기 시작(세기 시작 뒤엔 애니메이션 재생 0)', async () => {
    await boot()
    playUntilOver('win')
    const discs = () => Array.from(screen.getByTestId('reversi-board').querySelectorAll<HTMLElement>('[data-rv-disc]'))
    const animated = () => discs().filter((d) => /rv-(flip|place)/.test(d.style.animation))
    // 마지막 수 직후: 아직 세지 않고, 그 수의 디스크가 뒤집히는 중
    expect(screen.queryByTestId('reversi-tally')).toBeNull()
    expect(animated().length).toBeGreaterThan(0)
    act(() => {
      vi.advanceTimersByTime(800)
    })
    expect(screen.getByTestId('reversi-tally')).toBeTruthy()
    expect(animated()).toHaveLength(0)
    // 결과가 뜬 뒤에도 마지막 수 애니메이션이 다시 돌지 않는다
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(resultShown()).toBe('reversi-result-win')
    expect(animated()).toHaveLength(0)
  })

  it('마지막 수 애니메이션 마무리 중 New Game → 세기·덮개가 뒤늦게 뜨지 않는다', async () => {
    await boot()
    playUntilOver('lose')
    expect(screen.queryByTestId('reversi-tally')).toBeNull()
    fireEvent.click(screen.getAllByRole('button', { name: 'New Game' })[0])
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(screen.queryByTestId('reversi-tally')).toBeNull()
    expect(resultShown()).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('')
    expect(localStorage.getItem(STORAGE_KEY)).toBe('{"w":0,"l":1,"d":0}')
  })
})
