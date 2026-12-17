import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { anchorOfMove, applyMove, colOf, dailyPuzzle, dailySeed, generate, initialState, legalMoves, practicePuzzle, puzzleHash, rotOfMove, rowOf } from '@/lib/games/seedplots/engine'
import { GOLDEN } from '@/lib/games/seedplots/golden'
import { browserProgress, SP_KEY } from '@/lib/games/seedplots/progress'
import { RULE_LINE, SeedPlots } from './SeedPlots'
import { SeedPlotsGame } from './SeedPlotsGame'
import { SeedPlotsTool } from './SeedPlotsTool'

// 공개 PR-B(카드 #712) — #733 Rock Grove 리뷰·자체 리뷰에서 잡힌 함정을 처음부터: ① 모드별 진행 저장 ② 자정 고정 ④ 접근성
// · 두 탭이 서로 진행을 지움 · 자정 뒤 어제 판에 고정 · #726 리뷰 함정(시작 전 기록 규칙 한 줄·본문 포커스 키·공유 줄 구분).
// SeedPlots.test.tsx(PR-A, 카드 #738이 같은 시간에 손보는 파일)는 건드리지 않으려고 파일을 나눴다.
const env = { day: '', today: GOLDEN.date as string | null }
const hits: string[] = []
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(env.day ? `day=${env.day}` : '') }))
vi.mock('@/lib/useTodayUTC', () => ({ useTodayUTC: () => env.today }))
vi.mock('@/lib/hit', () => ({ sendHit: (slug: string, e: string) => hits.push(`${slug}:${e}`) }))

/** 연습 판 시드를 고정한다(crypto.getRandomValues) — 연습 판에서도 들어가는 수를 미리 안다. */
const PSEED = 2027
const PRACTICE = generate(PSEED)
/** 그날 오늘의 판 첫 수(생성기가 짠 첫 줄 1수 — 늘 들어간다) */
const firstMove = (date: string) => generate(dailySeed(date)).opening[0]
beforeEach(() => {
  vi.spyOn(crypto, 'getRandomValues').mockImplementation(((a: Uint32Array) => {
    a[0] = PSEED
    return a
  }) as typeof crypto.getRandomValues)
})
afterEach(() => {
  env.day = ''
  env.today = GOLDEN.date
  hits.length = 0
  localStorage.clear()
  vi.restoreAllMocks()
})

function fakeKV() {
  const m = new Map<string, string>()
  return { m, kv: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } }
}

/** 한 화면(컨테이너) 손잡이 — 두 탭 테스트가 컨테이너마다 따로 조작한다. */
function view(el: ParentNode = document) {
  const root = () => el.querySelector('[data-sp-state]') as HTMLElement
  const board = () => el.querySelector('[data-sp-board]') as HTMLElement
  const heldRot = () => Number(el.querySelector('[data-sp-held]')!.getAttribute('data-sp-held')!.split(':')[2])
  const anchor = () => Number(board().getAttribute('data-sp-anchor'))
  const key = (k: string) => fireEvent.keyDown(board(), { key: k })
  /** 수 하나를 키보드로 둔다: R로 회전, 화살표로 기준 칸, Enter. */
  const play = (move: number) => {
    const rot = rotOfMove(move)
    const target = anchorOfMove(move)
    for (let i = 0; i < 4 && heldRot() !== rot; i++) key('r')
    for (let i = 0; i < 7 && rowOf(anchor()) !== rowOf(target); i++) key(rowOf(anchor()) < rowOf(target) ? 'ArrowDown' : 'ArrowUp')
    for (let i = 0; i < 7 && colOf(anchor()) !== colOf(target); i++) key(colOf(anchor()) < colOf(target) ? 'ArrowRight' : 'ArrowLeft')
    expect(anchor()).toBe(target)
    key('Enter')
  }
  const mode = (name: 'Today' | 'Practice') => fireEvent.click(el.querySelector(`[data-sp-tab="${name === 'Today' ? 'daily' : 'practice'}"]`)!)
  return { root, board, key, play, mode, placed: () => root().dataset.spPlaced, state: () => root().dataset.spState }
}

describe('① 모드별 수 열 + 진행 저장(best:seed-plots 1개)', () => {
  it('Practice↔Today 왕복: 오늘 판 놓은 칸·점수 그대로, 연습 판도 하던 데서 이어진다', () => {
    const v = view()
    render(<SeedPlots date={GOLDEN.date} />)
    GOLDEN.validMoves.slice(0, 5).forEach(v.play)
    const today = v.state()
    expect(v.root().dataset.spScore).toBe('21')
    v.mode('Practice')
    expect(v.root().dataset.spMode).toBe('practice')
    v.play(PRACTICE.opening[0])
    const practice = v.state()
    expect(v.placed()).toBe('1')
    v.mode('Today')
    expect(v.state(), '오늘 판 그대로').toBe(today)
    v.mode('Practice')
    expect(v.state(), '연습 판도 그대로').toBe(practice)
  })

  it('새로 고침(다시 마운트): 오늘 판 놓은 칸·점수·연습 판 그대로, 저장 키는 best:seed-plots 하나', () => {
    const { m, kv } = fakeKV()
    const v = view()
    const first = render(<SeedPlots date={GOLDEN.date} store={browserProgress(() => kv)} />)
    GOLDEN.validMoves.slice(0, 7).forEach(v.play)
    const state = v.state()
    v.mode('Practice')
    v.play(PRACTICE.opening[0])
    const practice = v.state()
    first.unmount()
    render(<SeedPlots date={GOLDEN.date} store={browserProgress(() => kv)} />)
    expect(v.root().dataset.spMode, '다시 열면 오늘의 판부터').toBe('daily')
    expect(v.state()).toBe(state)
    expect(v.placed()).toBe('7')
    v.mode('Practice')
    expect(v.state()).toBe(practice)
    expect([...m.keys()]).toEqual([SP_KEY])
    expect(JSON.parse(m.get(SP_KEY)!).daily).toEqual({ date: GOLDEN.date, moves: GOLDEN.validMoves.slice(0, 7) })
  })

  it('다른 날 진행은 오늘 판에 섞이지 않는다(어제 판 수 열 무시)', () => {
    const { kv } = fakeKV()
    const v = view()
    const a = render(<SeedPlots date="2026-12-25" store={browserProgress(() => kv)} />)
    v.play(firstMove('2026-12-25'))
    expect(v.placed()).toBe('1')
    a.unmount()
    render(<SeedPlots date={GOLDEN.date} store={browserProgress(() => kv)} />)
    expect(v.placed()).toBe('0')
    expect(v.root().dataset.spPuzzle).toBe(GOLDEN.puzzleHash)
  })

  it('끝난 오늘의 판은 새로 고쳐도 끝난 그대로 — 점수 = 기록, 공유 줄 같음, 이벤트 다시 0', () => {
    const { kv } = fakeKV()
    const onEvent = vi.fn()
    const v = view()
    const first = render(<SeedPlots date={GOLDEN.date} store={browserProgress(() => kv)} onEvent={onEvent} />)
    GOLDEN.validMoves.forEach(v.play)
    expect(v.root().dataset.spStatus).toBe('done')
    const line = document.querySelector('[data-sp-share]')?.textContent
    expect(line).toBe('Seed Plots 2026-12-26 · 🌸 175 points · 9 lines')
    first.unmount()
    onEvent.mockClear()
    render(<SeedPlots date={GOLDEN.date} store={browserProgress(() => kv)} onEvent={onEvent} />)
    expect(v.root().dataset.spStatus).toBe('done')
    expect(v.state()).toBe(GOLDEN.stateHash)
    expect(document.querySelector('[data-sp-share]')?.textContent).toBe(line)
    expect(onEvent).not.toHaveBeenCalled()
  })
})

describe('② UTC 자정에 하던 판이 사라지지 않음(usePinnedToday)', () => {
  for (const [name, el] of [
    ['/tools 감싸개', () => <SeedPlotsTool />],
    ['공개 감싸개', () => <SeedPlotsGame />],
  ] as const) {
    it(`${name}: 날짜가 바뀌어도 판·놓은 칸·점수 그대로(새 날 판은 다시 열 때)`, () => {
      const v = view()
      const r = render(el())
      GOLDEN.validMoves.slice(0, 5).forEach(v.play)
      const state = v.state()
      env.today = '2026-12-27'
      r.rerender(el())
      expect(v.root().dataset.spPuzzle).toBe(GOLDEN.puzzleHash)
      expect(v.state()).toBe(state)
      expect(v.root().dataset.spScore).toBe('21')
    })
  }

  it('공개 감싸개: 저장 키 best:seed-plots로 새로 고침 복원 + 계측은 sendHit(seed-plots, …)', () => {
    const v = view()
    const r = render(<SeedPlotsGame />)
    GOLDEN.validMoves.slice(0, 5).forEach(v.play)
    expect(hits).toEqual(['seed-plots:plots_start', 'seed-plots:plots_first_clear'])
    r.unmount()
    render(<SeedPlotsGame />)
    expect(v.placed()).toBe('5')
    expect(Object.keys(localStorage)).toEqual([SP_KEY])
  })

  it('/tools 감싸개: 저장 키 0(메모리), 계측 0', () => {
    const v = view()
    render(<SeedPlotsTool />)
    GOLDEN.validMoves.slice(0, 5).forEach(v.play)
    expect(Object.keys(localStorage)).toEqual([])
    expect(hits).toEqual([])
  })
})

// #733 리뷰 ①: 두 탭이 키 하나를 통째로 쓰면, 마운트 때 사본을 든 옛 탭의 저장이 다른 탭의 오늘 진행을 지웠다.
describe('두 탭: 한 탭의 저장이 다른 탭의 오늘 진행을 지우지 않는다(#733 리뷰 ① 교훈)', () => {
  const two = (dateA: string = GOLDEN.date, dateB: string = GOLDEN.date) => {
    const { m, kv } = fakeKV()
    const ca = document.body.appendChild(document.createElement('div'))
    const cb = document.body.appendChild(document.createElement('div'))
    render(<SeedPlots date={dateA} store={browserProgress(() => kv)} />, { container: ca })
    render(<SeedPlots date={dateB} store={browserProgress(() => kv)} />, { container: cb })
    return { m, a: view(ca), b: view(cb) }
  }
  const stored = (m: Map<string, string>) => JSON.parse(m.get(SP_KEY)!) as { daily: { date: string; moves: number[] } | null; practice: unknown }

  it('B가 오늘의 판에 5수 둔 뒤 A가 연습에 심어도 저장된 오늘 진행(B의 5수)은 그대로', () => {
    const { m, a, b } = two()
    GOLDEN.validMoves.slice(0, 5).forEach(b.play)
    a.mode('Practice')
    a.play(PRACTICE.opening[0])
    expect(stored(m).daily?.moves).toEqual(GOLDEN.validMoves.slice(0, 5))
    expect(stored(m).practice).not.toBeNull()
  })

  it('A(0수 사본)가 오늘의 판에 심어도 B의 진행을 덮지 않고, A는 저장된 진행으로 따라간다', () => {
    const { m, a, b } = two()
    GOLDEN.validMoves.slice(0, 5).forEach(b.play)
    const bState = b.state()
    a.play(GOLDEN.validMoves[0])
    expect(stored(m).daily?.moves, '저장된 진행 그대로').toEqual(GOLDEN.validMoves.slice(0, 5))
    expect(a.placed()).toBe('5')
    expect(a.state()).toBe(bState)
  })

  it('다른 탭이 저장하면(storage 이벤트) 열린 탭이 그 진행으로 바뀐다 — 놓은 칸·점수', () => {
    const { m, a, b } = two()
    GOLDEN.validMoves.slice(0, 5).forEach(b.play)
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: SP_KEY, newValue: m.get(SP_KEY)! }))
    })
    expect(a.placed()).toBe('5')
    expect(a.state()).toBe(b.state())
  })

  // #712 코드 리뷰: 연습도 옛 사본 탭(bfcache·멈춘 백그라운드 — storage 이벤트를 못 받음)이 심으면 저장된 긴 진행을 덮었다.
  it('연습: 옛 사본 탭(같은 시드·수 적음)이 심어도 저장된 긴 연습 진행을 덮지 않고, 그 진행으로 따라간다', () => {
    const { m, a, b } = two()
    a.mode('Practice')
    b.mode('Practice')
    PRACTICE.opening.forEach(b.play)
    const bState = b.state()
    expect(b.placed()).toBe('3')
    a.play(PRACTICE.opening[0])
    expect((stored(m).practice as { moves: number[] }).moves, '저장된 연습 진행 그대로').toEqual([...PRACTICE.opening])
    expect(a.placed()).toBe('3')
    expect(a.state()).toBe(bState)
  })

  it('지난 날(12-26)에 고정된 탭이 심어도 새 날(12-27) 저장 진행을 덮지 않는다', () => {
    // 시계 = 12-27(자정 뒤) — 보호는 저장 날짜 ≤ 오늘(UTC)일 때만(#712 코드 리뷰: 미래 날짜 값이 저장을 막지 않게)
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date('2026-12-27T00:00:30Z'))
      const { m, a, b } = two(GOLDEN.date, '2026-12-27')
      b.play(firstMove('2026-12-27'))
      expect(b.placed()).toBe('1')
      a.play(GOLDEN.validMoves[0])
      expect(stored(m).daily?.date).toBe('2026-12-27')
    } finally {
      vi.useRealTimers()
    }
  })
})

// #733 리뷰 ②: 날짜 고정이 끝없이 이어져, 판이 비었거나 이미 끝났어도 자정 뒤 어제 판이 'Today'로 남았다.
// 고정은 '시작했고 안 끝난' 오늘의 판만 지킨다. 빈 판은 새 날 판으로 바로, 끝난 판은 결과 시트에 새 판 버튼.
describe('새 날: 빈 판은 바로 새 날 판, 끝난 판은 새 판 버튼, 하던 판만 고정(#733 리뷰 ② 교훈)', () => {
  it('공개 감싸개: 아무것도 안 심은 판은 자정 뒤 새 날 판으로 바뀐다', () => {
    const v = view()
    const r = render(<SeedPlotsGame />)
    expect(v.root().dataset.spPuzzle).toBe(GOLDEN.puzzleHash)
    env.today = '2026-12-27'
    r.rerender(<SeedPlotsGame />)
    expect(v.root().dataset.spPuzzle).toBe(puzzleHash(dailyPuzzle('2026-12-27')))
    expect(v.placed()).toBe('0')
  })

  it('공개 감싸개: 끝난 판은 자정 뒤에도 결과 시트 그대로 + "Play today\'s bed" 버튼 → 새 날 판(0수)', () => {
    const v = view()
    const r = render(<SeedPlotsGame />)
    GOLDEN.validMoves.forEach(v.play)
    expect(v.root().dataset.spStatus).toBe('done')
    expect(screen.queryByRole('button', { name: "Play today's bed" })).toBeNull()
    env.today = '2026-12-27'
    r.rerender(<SeedPlotsGame />)
    expect(v.root().dataset.spStatus).toBe('done')
    expect(document.querySelector('[data-sp-record]')).toHaveTextContent('Saved as your score for 2026-12-26. A new bed is ready.')
    fireEvent.click(screen.getByRole('button', { name: "Play today's bed" }))
    expect(v.root().dataset.spPuzzle).toBe(puzzleHash(dailyPuzzle('2026-12-27')))
    expect(v.root().dataset.spMode).toBe('daily')
    expect(v.placed()).toBe('0')
  })

  it('연습 중 자정이 지나면: 빈 오늘 판은 Today로 돌아올 때 새 날 판, 연습 판은 그대로', () => {
    const v = view()
    const r = render(<SeedPlotsGame />)
    v.mode('Practice')
    v.play(PRACTICE.opening[0])
    const practice = v.state()
    env.today = '2026-12-27'
    r.rerender(<SeedPlotsGame />)
    expect(v.root().dataset.spMode).toBe('practice')
    expect(v.state()).toBe(practice)
    v.mode('Today')
    expect(v.root().dataset.spPuzzle).toBe(puzzleHash(dailyPuzzle('2026-12-27')))
    v.mode('Practice')
    expect(v.state(), '새 날로 넘어가도 연습 판 그대로').toBe(practice)
  })

  it('/tools ?day= 판은 날짜가 바뀌어도 그대로(QA용 고정 날)', () => {
    env.day = '2027-01-05'
    const v = view()
    const r = render(<SeedPlotsTool />)
    const hash = v.root().dataset.spPuzzle
    env.today = '2026-12-27'
    r.rerender(<SeedPlotsTool />)
    expect(v.root().dataset.spPuzzle).toBe(hash)
  })
})

describe('④ 접근성', () => {
  it('결과 시트는 처음부터 있던 aria-live 영역 안에 뜨고, 제목에 포커스', () => {
    const v = view()
    render(<SeedPlots date={GOLDEN.date} />)
    const live = document.querySelector('[data-sp-live]') as HTMLElement
    expect(live).toHaveAttribute('aria-live', 'polite')
    expect(live.textContent).toBe('')
    GOLDEN.validMoves.forEach(v.play)
    expect(document.querySelector('[data-sp-live]')).toBe(live)
    expect(live).toHaveTextContent('Every seedling is planted!')
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Every seedling is planted!' }))
  })

  it('회전(R·든 모종 탭)이 읽힌다: 자리 안내 줄에 돌린 각도, 회전 0이면 각도 없음', () => {
    const v = view()
    render(<SeedPlots date={GOLDEN.date} />)
    v.play(GOLDEN.validMoves[0]) // 1칸 → 2칸 조각
    const where = () => document.querySelector('[data-sp-where]')!.textContent
    expect(where()).toMatch(/^lavender pair at row \d, column \d( — no room here)?$/)
    v.key('r')
    expect(where()).toMatch(/^lavender pair, turned 90° at row \d, column \d( — no room here)?$/)
    fireEvent.click(screen.getByRole('button', { name: /^Seedling: lavender pair/ }))
    expect(where()).toMatch(/^lavender pair, turned 180° at row \d, column \d( — no room here)?$/)
  })

  it('점수 글자색은 대비용 coral-text(종이 바탕 위 큰 숫자 — coral 원색은 대비 부족)', () => {
    render(<SeedPlots date={GOLDEN.date} />)
    const score = document.querySelector('[data-sp-score-value]') as HTMLElement
    expect(score.className).toContain('text-[var(--garden-coral-text)]')
    expect(score.className).not.toMatch(/text-\[var\(--garden-coral\)\]/)
  })
})

describe('#726 리뷰 함정을 처음부터: 시작 전 기록 규칙 한 줄 · 판 포커스 없을 때 키 · 공유 줄 구분', () => {
  it('시작 전 한 줄: 오늘의 판이 끝나기 전에만 보이고, 연습·끝난 판에는 없다', () => {
    const v = view()
    render(<SeedPlots date={GOLDEN.date} />)
    expect(document.querySelector('[data-sp-rule]')).toHaveTextContent(RULE_LINE)
    expect(RULE_LINE).toBe('One bed a day — every seedling you plant counts, even after a reload.')
    v.mode('Practice')
    expect(document.querySelector('[data-sp-rule]')).toBeNull()
    v.mode('Today')
    GOLDEN.validMoves.forEach(v.play)
    expect(document.querySelector('[data-sp-rule]')).toBeNull()
  })

  it('판에 포커스가 없을 때(본문) 화살표·Space = 화단으로 포커스만(심기 0, 스크롤 막음), 버튼에 포커스가 있으면 가로채지 않음', () => {
    const v = view()
    render(<SeedPlots date={GOLDEN.date} />)
    ;(document.activeElement as HTMLElement | null)?.blur()
    expect(document.activeElement).toBe(document.body)
    const ev = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
    act(() => void document.body.dispatchEvent(ev))
    expect(ev.defaultPrevented, 'Space가 페이지를 스크롤하지 않음').toBe(true)
    expect(document.activeElement).toBe(v.board())
    expect(v.placed()).toBe('0')
    const practice = document.querySelector('[data-sp-tab="practice"]') as HTMLButtonElement
    practice.focus()
    const onBtn = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })
    act(() => void practice.dispatchEvent(onBtn))
    expect(onBtn.defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(practice)
  })

  it('결과 시트: 오늘의 판 공유 줄 = 날짜, Copy = 줄 + 태그 링크·share_copy 1회, 다음 게임 2개, 연습 공유 줄 = practice', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    const onEvent = vi.fn()
    const v = view()
    render(<SeedPlots date={GOLDEN.date} onEvent={onEvent} />)
    GOLDEN.validMoves.forEach(v.play)
    expect(onEvent.mock.calls.map((c) => c[0])).toEqual(['plots_start', 'plots_first_clear', 'finish', 'result_sheet'])
    expect(document.querySelector('[data-sp-share]')).toHaveTextContent('Seed Plots 2026-12-26 · 🌸 175 points · 9 lines')
    expect(document.querySelector('[data-sp-record]')).toHaveTextContent("Saved as today's score. A new bed is planted each day at 00:00 UTC.")
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Copy' })))
    expect(writeText).toHaveBeenCalledWith('Seed Plots 2026-12-26 · 🌸 175 points · 9 lines\nhttps://quickminigames.site/seed-plots?ref=share-copy')
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Copied' })))
    expect(onEvent.mock.calls.map((c) => c[0]).filter((e) => e === 'share_copy')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Garden Turf' })).toHaveAttribute('href', '/garden-turf')
    expect(screen.getByRole('link', { name: 'Sprout Sums' })).toHaveAttribute('href', '/sprout-sums')
    // 연습 판: 시트가 닫히고 연습 판이 열린다. 연습 판을 끝내면 공유 줄은 practice 꼴
    fireEvent.click(screen.getByRole('button', { name: 'Play a practice bed' }))
    expect(v.root().dataset.spMode).toBe('practice')
    expect(document.querySelector('[data-sp-share]')).toBeNull()
  })

  it('화면 글자: 한국어 0 · 색은 var(--garden-*)만(새로 넣은 시트·안내 포함)', () => {
    const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
    for (const f of ['SeedPlots.tsx', 'SeedPlotsGame.tsx', 'SeedPlotsTool.tsx']) {
      const src = strip(readFileSync(join(__dirname, f), 'utf8'))
      expect(src.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? [], f).toEqual([])
      expect(src.match(/[가-힣]/g) ?? [], f).toEqual([])
    }
  })
})

// #741 마케팅 회의(12-17): 공개 글 'Practice deals a new random bed whenever you like'가 화면과 달랐다(Rock Grove와 같은 종류).
// 새 연습 판은 연습 판이 없을 때 Practice 탭을 처음 누를 때와 판이 끝난 뒤 결과 시트에서만 열린다 — 고친 문장('when that bed ends,
// the result sheet offers a new one')을 화면으로 고정한다.
describe('공개 글 = 화면: 새 연습 판은 판이 끝난 뒤 결과 시트에서(#741 마케팅 회의)', () => {
  /** 연습 판(시드 2027)을 첫 합법 수로 끝까지 — 다 심거나 막힐 때까지 */
  const finished = () => {
    const p = practicePuzzle(PSEED)
    let st = initialState(p)
    const moves: number[] = []
    while (st.status === 'play') {
      const m = legalMoves(st.cells, p.queue[st.placed].kind)[0]
      moves.push(m)
      st = applyMove(p, st, m)
    }
    return moves
  }
  const newBedButton = () => screen.queryAllByRole('button').filter((b) => /new practice bed|play a practice bed/i.test(b.textContent ?? ''))

  it('하던 연습 판에는 새 판 버튼이 없고(Practice 탭 다시 눌러도 그대로), 끝난 연습 판의 결과 시트에 "New practice bed" → 새 판(0수)', () => {
    const { m, kv } = fakeKV()
    const v = view()
    const r = render(<SeedPlots date={GOLDEN.date} store={browserProgress(() => kv)} />)
    v.mode('Practice')
    PRACTICE.opening.forEach(v.play)
    expect(v.placed()).toBe('3')
    expect(newBedButton(), '하던 판: 새 판 버튼 0').toHaveLength(0)
    v.mode('Practice')
    expect(v.placed()).toBe('3')
    r.unmount()
    const moves = finished()
    m.set(SP_KEY, JSON.stringify({ v: 1, daily: null, practice: { seed: PSEED, moves } }))
    render(<SeedPlots date={GOLDEN.date} store={browserProgress(() => kv)} />)
    v.mode('Practice')
    expect(v.root().dataset.spStatus).not.toBe('play')
    const [btn] = newBedButton()
    expect(btn).toHaveTextContent('New practice bed')
    expect(btn.closest('[data-sp-result]'), '버튼은 결과 시트 안').not.toBeNull()
    fireEvent.click(btn)
    expect(v.root().dataset.spStatus).toBe('play')
    expect(v.placed()).toBe('0')
  })
})
