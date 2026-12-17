import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { todayPuzzle } from '@/lib/games/rockgrove/daily'
import { CHECK, dailyPuzzle, puzzleHash } from '@/lib/games/rockgrove/engine'
import { GOLDEN } from '@/lib/games/rockgrove/golden'
import { browserProgress, RG_KEY } from '@/lib/games/rockgrove/progress'
import { RockGrove } from './RockGrove'
import { RockGroveGame } from './RockGroveGame'
import { RockGroveTool } from './RockGroveTool'

const search = { day: '' }
const clock = { today: '2026-12-23' as string | null }
const hits: string[] = []
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(search.day ? `day=${search.day}` : '') }))
vi.mock('@/lib/useTodayUTC', () => ({ useTodayUTC: () => clock.today }))
vi.mock('@/lib/hit', () => ({ sendHit: (slug: string, e: string) => hits.push(`${slug}:${e}`) }))
afterEach(() => {
  clock.today = '2026-12-23'
  hits.length = 0
  localStorage.clear()
})

const root = () => document.querySelector('[data-rg-state]') as HTMLElement
const checkBtn = () => document.querySelector('[data-rg-check]') as HTMLButtonElement | null

/** 골든 수 열을 화면으로 누른다(바위 칸은 버튼이 아니고, 닫힌 확인·끝난 판의 칸은 disabled라 눌러도 무시된다). */
function press(move: number) {
  if (move === CHECK) {
    const b = checkBtn()
    if (b) fireEvent.click(b)
    return
  }
  const cell = document.querySelector(`[data-rg-cell="${move}"]`)
  if (cell) fireEvent.click(cell)
}

describe('RockGrove 화면(/tools 비공개)', () => {
  it('판: 칸 버튼 + 바위(숫자, 버튼 아님) = 36, 바위는 골든과 같다', () => {
    render(<RockGrove date={GOLDEN.date} />)
    const rocks = [...document.querySelectorAll('[data-rg-rock]')].map((e) => Number(e.getAttribute('data-rg-rock')))
    expect(rocks).toEqual(GOLDEN.rocks.map((k) => k.n))
    expect(document.querySelectorAll('[data-rg-cell]').length + rocks.length).toBe(36)
    expect(root().dataset.rgPuzzle).toBe(GOLDEN.puzzleHash)
    expect(checkBtn()).toBeDisabled()
  })

  it('골든 수 열을 화면으로 누르면 상태 해시 = 엔진 골든, 확인 2번·완성 시트', () => {
    render(<RockGrove date={GOLDEN.date} />)
    GOLDEN.moves.slice(0, 17).forEach(press)
    expect(document.querySelector('[data-rg-checks]')?.getAttribute('data-rg-checks')).toBe('1')
    expect(screen.getByText(`${GOLDEN.firstWrong} trees are wrong. Move some and check again.`)).toBeInTheDocument()
    GOLDEN.moves.slice(17).forEach(press)
    expect(root().dataset.rgState).toBe(GOLDEN.stateHash)
    expect(root().dataset.rgStatus).toBe('solved')
    expect(screen.getByText('The grove is complete!')).toBeInTheDocument()
    expect(document.querySelector('[data-rg-checks]')?.getAttribute('data-rg-checks')).toBe(String(GOLDEN.checks))
  })

  it('확인 뒤에도 어느 나무가 틀렸는지는 화면 어디에도 없다(칸 표시는 닿음 규칙뿐)', () => {
    render(<RockGrove date={GOLDEN.date} />)
    GOLDEN.moves.slice(0, 17).forEach(press)
    const cells = [...document.querySelectorAll('[data-rg-cell]')]
    const classes = new Set(cells.filter((c) => c.getAttribute('aria-pressed') === 'true').map((c) => c.className))
    expect(classes.size).toBe(1) // 맞은 나무·틀린 나무가 같은 모양
    for (const c of cells) expect(c.getAttribute('aria-label')).toMatch(/: (tree|grass)$/)
  })

  it('옆으로 닿은 두 그루는 규칙 위반으로 표시되고 확인은 닫힌다', () => {
    const p = dailyPuzzle(GOLDEN.date)
    const isRock = (c: number) => p.rocks.some((k) => k.cell === c)
    const pair = [0, 1, 2, 3, 4].find((c) => !isRock(c) && !isRock(c + 1))!
    const far = [30, 31, 32, 33, 34, 35].find((c) => !isRock(c))!
    render(<RockGrove date={GOLDEN.date} />)
    for (const c of [pair, pair + 1, far]) press(c)
    const touching = document.querySelector(`[data-rg-cell="${pair}"]`)!
    const alone = document.querySelector(`[data-rg-cell="${far}"]`)!
    expect(touching.getAttribute('aria-pressed')).toBe('true')
    expect(alone.getAttribute('aria-pressed')).toBe('true')
    expect(touching.className).not.toBe(alone.className)
    expect(checkBtn()).toBeDisabled()
  })

  it('눌린 Today 버튼을 다시 눌러도 놓은 나무·확인 횟수는 그대로', () => {
    render(<RockGrove date={GOLDEN.date} />)
    GOLDEN.moves.slice(0, 17).forEach(press)
    const before = root().dataset.rgState
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(root().dataset.rgState).toBe(before)
    expect(document.querySelector('[data-rg-checks]')?.getAttribute('data-rg-checks')).toBe('1')
  })

  it('?day: 있는 날짜면 그 판, 없는 날짜(13월·2월 30일)·형식 오류면 오늘 판 — 예외 0', () => {
    const hashFor = (day: string) => {
      search.day = day
      const { unmount } = render(<RockGroveTool />)
      const h = root().dataset.rgPuzzle
      unmount()
      return h
    }
    expect(hashFor('')).toBe(GOLDEN.puzzleHash)
    expect(hashFor('2027-01-05')).not.toBe(GOLDEN.puzzleHash)
    for (const bad of ['2026-13-01', '2027-02-30', '2026-12-3', 'x']) expect(hashFor(bad), bad).toBe(GOLDEN.puzzleHash)
    search.day = ''
  })

  it('색은 var(--garden-*)만 — 색 문자열(#·rgb) 0', () => {
    const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
    const src = strip(readFileSync(join(__dirname, 'RockGrove.tsx'), 'utf8'))
    expect(src.match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? []).toEqual([])
  })
})


// ── 공개 PR-B(카드 #711 체크리스트 · #719 리뷰 ①②④⑤ · #726 리뷰 함정) ──
function fakeKV() {
  const m = new Map<string, string>()
  return { m, kv: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } }
}
const checks = () => document.querySelector('[data-rg-checks]')?.getAttribute('data-rg-checks')
const modeBtn = (name: 'Today' | 'Practice') => screen.getByRole('button', { name: new RegExp(`^${name}$`) })
const cellEl = (c: number) => document.querySelector(`[data-rg-cell="${c}"]`) as HTMLButtonElement
const pressedCells = () => [...document.querySelectorAll('[data-rg-cell][aria-pressed="true"]')].map((e) => Number(e.getAttribute('data-rg-cell')))

describe('① 모드별 수 열 + 진행 저장(#719 리뷰 RockGrove.tsx:88,99-103)', () => {
  it('Practice↔Today 왕복: 오늘 판 놓은 칸·확인 횟수 그대로, 연습 판도 하던 데서 이어진다', () => {
    render(<RockGrove date={GOLDEN.date} />)
    GOLDEN.moves.slice(0, 17).forEach(press)
    const today = root().dataset.rgState
    expect(checks()).toBe('1')
    fireEvent.click(modeBtn('Practice'))
    expect(root().dataset.rgMode).toBe('practice')
    const free = document.querySelector('[data-rg-cell]') as HTMLElement
    fireEvent.click(free)
    const practice = root().dataset.rgState
    fireEvent.click(modeBtn('Today'))
    expect(root().dataset.rgState, '오늘 판 그대로').toBe(today)
    expect(checks()).toBe('1')
    fireEvent.click(modeBtn('Practice'))
    expect(root().dataset.rgState, '연습 판도 그대로').toBe(practice)
  })

  it('새로 고침(다시 마운트): 오늘 판 확인 횟수·놓은 칸 그대로, 저장 키는 best:rock-grove 하나', () => {
    const { m, kv } = fakeKV()
    const first = render(<RockGrove date={GOLDEN.date} store={browserProgress(() => kv)} />)
    GOLDEN.moves.slice(0, 17).forEach(press)
    const state = root().dataset.rgState
    const cells = pressedCells()
    first.unmount()
    render(<RockGrove date={GOLDEN.date} store={browserProgress(() => kv)} />)
    expect(root().dataset.rgState).toBe(state)
    expect(checks()).toBe('1')
    expect(pressedCells()).toEqual(cells)
    expect([...m.keys()]).toEqual([RG_KEY])
  })

  it('다른 날 진행은 오늘 판에 섞이지 않는다(어제 판 수 열 무시)', () => {
    const { kv } = fakeKV()
    const a = render(<RockGrove date="2026-12-22" store={browserProgress(() => kv)} />)
    fireEvent.click(document.querySelector('[data-rg-cell]') as HTMLElement)
    a.unmount()
    render(<RockGrove date={GOLDEN.date} store={browserProgress(() => kv)} />)
    expect(pressedCells()).toEqual([])
    expect(checks()).toBe('0')
  })

  it('끝난 오늘의 판은 새로 고쳐도 끝난 그대로 — 확인 횟수 = 기록, 공유 줄 같음, 이벤트 다시 0', () => {
    const { kv } = fakeKV()
    const onEvent = vi.fn()
    const first = render(<RockGrove date={GOLDEN.date} store={browserProgress(() => kv)} onEvent={onEvent} />)
    GOLDEN.moves.forEach(press)
    expect(root().dataset.rgStatus).toBe('solved')
    const line = document.querySelector('[data-rg-share]')?.textContent
    expect(line).toBe('Rock Grove 2026-12-23 · 🌲 2 checks')
    first.unmount()
    onEvent.mockClear()
    render(<RockGrove date={GOLDEN.date} store={browserProgress(() => kv)} onEvent={onEvent} />)
    expect(root().dataset.rgStatus).toBe('solved')
    expect(root().dataset.rgState).toBe(GOLDEN.stateHash)
    expect(document.querySelector('[data-rg-share]')?.textContent).toBe(line)
    expect(onEvent).not.toHaveBeenCalled()
  })
})

describe('② UTC 자정에 하던 판이 사라지지 않음(#719 리뷰 RockGroveTool.tsx:17 key={date})', () => {
  for (const [name, el] of [
    ['/tools 감싸개', () => <RockGroveTool />],
    ['공개 감싸개', () => <RockGroveGame />],
  ] as const) {
    it(`${name}: 날짜가 바뀌어도 판·놓은 칸·확인 횟수 그대로(새 날 판은 다시 열 때)`, () => {
      search.day = ''
      const r = render(el())
      GOLDEN.moves.slice(0, 17).forEach(press)
      const state = root().dataset.rgState
      clock.today = '2026-12-24'
      r.rerender(el())
      expect(root().dataset.rgPuzzle).toBe(GOLDEN.puzzleHash)
      expect(root().dataset.rgState).toBe(state)
      expect(checks()).toBe('1')
    })
  }

  it('공개 감싸개: 저장 키 best:rock-grove로 새로 고침 복원 + 계측은 sendHit(rock-grove, …)', () => {
    const r = render(<RockGroveGame />)
    GOLDEN.moves.slice(0, 17).forEach(press)
    expect(hits).toEqual(['rock-grove:grove_start', 'rock-grove:grove_first_check'])
    r.unmount()
    render(<RockGroveGame />)
    expect(checks()).toBe('1')
    expect(Object.keys(localStorage)).toEqual([RG_KEY])
  })
})

// #711 PR-B 리뷰(/code-review high ①): 두 탭이 키 하나를 통째로 쓰면, 마운트 때 사본을 든 옛 탭의 저장이 다른 탭의 오늘 진행(확인 횟수)을 지웠다.
describe('두 탭: 한 탭의 저장이 다른 탭의 오늘 진행을 지우지 않는다(리뷰 ①)', () => {
  const tab = (el: HTMLElement) => ({
    root: () => el.querySelector('[data-rg-state]') as HTMLElement,
    checks: () => el.querySelector('[data-rg-checks]')?.getAttribute('data-rg-checks'),
    press: (m: number) => {
      if (m === CHECK) {
        const b = el.querySelector('[data-rg-check]') as HTMLButtonElement | null
        if (b) fireEvent.click(b)
      } else {
        const c = el.querySelector(`[data-rg-cell="${m}"]`)
        if (c) fireEvent.click(c)
      }
    },
    mode: (name: string) => fireEvent.click(within(el).getByRole('button', { name: new RegExp(`^${name}$`) })),
  })
  const two = (dateA: string = GOLDEN.date, dateB: string = GOLDEN.date) => {
    const { m, kv } = fakeKV()
    const ca = document.body.appendChild(document.createElement('div'))
    const cb = document.body.appendChild(document.createElement('div'))
    render(<RockGrove date={dateA} store={browserProgress(() => kv)} />, { container: ca })
    render(<RockGrove date={dateB} store={browserProgress(() => kv)} />, { container: cb })
    return { m, a: tab(ca), b: tab(cb) }
  }
  const stored = (m: Map<string, string>) => JSON.parse(m.get(RG_KEY)!) as { daily: { date: string; moves: number[] } | null; practice: unknown }

  it('B가 오늘의 판을 확인한 뒤 A가 연습에 나무를 심어도 저장된 오늘 진행(B의 확인 1번)은 그대로', () => {
    const { m, a, b } = two()
    GOLDEN.moves.slice(0, 17).forEach(b.press)
    expect(b.checks()).toBe('1')
    a.mode('Practice')
    a.press(Number(a.root().querySelector('[data-rg-cell]')!.getAttribute('data-rg-cell')))
    expect(stored(m).daily?.moves.filter((x) => x === CHECK)).toHaveLength(1)
    expect(stored(m).practice).not.toBeNull()
  })

  it('A(확인 0번 사본)가 오늘의 판에 심어도 B의 확인 횟수를 덮지 않고, A는 저장된 진행으로 따라간다', () => {
    const { m, a, b } = two()
    GOLDEN.moves.slice(0, 17).forEach(b.press)
    const bState = b.root().dataset.rgState
    a.press(GOLDEN.moves[2]) // 풀 칸(골든 첫 수 14는 바위)
    expect(stored(m).daily?.moves.filter((x) => x === CHECK), '저장된 확인 횟수 그대로').toHaveLength(1)
    expect(a.checks()).toBe('1')
    expect(a.root().dataset.rgState).toBe(bState)
  })

  it('다른 탭이 저장하면(storage 이벤트) 열린 탭이 그 진행으로 바뀐다 — 확인 횟수·놓은 칸', () => {
    const { m, a, b } = two()
    GOLDEN.moves.slice(0, 17).forEach(b.press)
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: RG_KEY, newValue: m.get(RG_KEY)! }))
    })
    expect(a.checks()).toBe('1')
    expect(a.root().dataset.rgState).toBe(b.root().dataset.rgState)
  })

  it('지난 날(12-23)에 고정된 탭이 심어도 새 날(12-24) 저장 진행을 덮지 않는다', () => {
    const { m, a, b } = two(GOLDEN.date, '2026-12-24')
    b.press(Number(b.root().querySelector('[data-rg-cell]')!.getAttribute('data-rg-cell')))
    a.press(GOLDEN.moves[2]) // 풀 칸(골든 첫 수 14는 바위)
    expect(stored(m).daily?.date).toBe('2026-12-24')
  })
})

// #711 PR-B 리뷰(/code-review high ②): 날짜 고정이 끝없이 이어져, 판이 비었거나 이미 끝났어도 자정 뒤 어제 판이 'Today'로 남았다.
// 고정은 '시작했고 안 끝난' 오늘의 판만 지킨다. 빈 판은 새 날 판으로 바로, 끝난 판은 결과 시트에 새 판 버튼.
describe('새 날: 빈 판은 바로 새 날 판, 끝난 판은 새 판 버튼, 하던 판만 고정(리뷰 ②)', () => {
  it('공개 감싸개: 아무것도 안 심은 판은 자정 뒤 새 날 판으로 바뀐다', () => {
    const r = render(<RockGroveGame />)
    expect(root().dataset.rgPuzzle).toBe(GOLDEN.puzzleHash)
    clock.today = '2026-12-24'
    r.rerender(<RockGroveGame />)
    expect(root().dataset.rgPuzzle).toBe(puzzleHash(todayPuzzle('2026-12-24')))
    expect(checks()).toBe('0')
  })

  it('공개 감싸개: 끝난 판은 자정 뒤에도 결과 시트 그대로 + "Play today\'s grove" 버튼 → 새 날 판(확인 0)', () => {
    const r = render(<RockGroveGame />)
    GOLDEN.moves.forEach(press)
    expect(root().dataset.rgStatus).toBe('solved')
    expect(screen.queryByRole('button', { name: "Play today's grove" })).toBeNull()
    clock.today = '2026-12-24'
    r.rerender(<RockGroveGame />)
    expect(root().dataset.rgStatus).toBe('solved')
    fireEvent.click(screen.getByRole('button', { name: "Play today's grove" }))
    expect(root().dataset.rgPuzzle).toBe(puzzleHash(todayPuzzle('2026-12-24')))
    expect(root().dataset.rgMode).toBe('daily')
    expect(checks()).toBe('0')
  })

  it('/tools ?day= 판은 날짜가 바뀌어도 그대로(QA용 고정 날)', () => {
    search.day = '2026-12-30'
    const r = render(<RockGroveTool />)
    const hash = root().dataset.rgPuzzle
    clock.today = '2026-12-24'
    r.rerender(<RockGroveTool />)
    expect(root().dataset.rgPuzzle).toBe(hash)
    search.day = ''
  })
})

// #733 마케팅 회의(12-17) 뒤 공개 글 대조: 글이 말하는 화면 사실을 화면에서 고정한다(copy.test.ts는 글 쪽)
describe('공개 글 = 화면 사실(#733 회의 뒤 문장 대조)', () => {
  it("규칙 칩: '2 per row & column' · 'Only corners touch'(위아래옆 금지·대각 허용 — 1366 첫 화면에서 칩 한 줄 폭 안) · 'Rock = trees around' — 'No side by side' 0", () => {
    render(<RockGrove date={GOLDEN.date} />)
    const chips = [...screen.getByRole('list', { name: 'Rules' }).querySelectorAll('li')].map((li) => li.lastElementChild?.textContent?.trim())
    expect(chips).toEqual(['2 per row & column', 'Only corners touch', 'Rock = trees around'])
  })

  it("연습 판: 끝내기 전에는 새 판이 없다 — Practice는 하던 판을 다시 열고, 새 판 버튼은 끝낸 뒤 결과 시트에만", () => {
    render(<RockGrove date={GOLDEN.date} />)
    fireEvent.click(modeBtn('Practice'))
    const first = root().dataset.rgPuzzle
    fireEvent.click(modeBtn('Today'))
    fireEvent.click(modeBtn('Practice'))
    expect(root().dataset.rgPuzzle).toBe(first)
    expect(screen.queryByRole('button', { name: /new practice grove/i })).toBeNull()
  })
})

describe('④ 접근성(#719 리뷰 ④)', () => {
  it('줄·칸 계수기는 role=img + 이름(Row 1: 0 of 2 trees)', () => {
    render(<RockGrove date={GOLDEN.date} />)
    expect(screen.getByRole('img', { name: 'Row 1: 0 of 2 trees' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Column 6: 0 of 2 trees' })).toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: /^(Row|Column) \d: \d of 2 trees$/ })).toHaveLength(12)
  })

  it('닿은 나무 칸 이름에 touching another tree, 혼자인 나무는 tree만', () => {
    const p = dailyPuzzle(GOLDEN.date)
    const isRock = (c: number) => p.rocks.some((k) => k.cell === c)
    const pair = [0, 1, 2, 3, 4].find((c) => !isRock(c) && !isRock(c + 1))!
    const far = [30, 31, 32, 33, 34, 35].find((c) => !isRock(c))!
    render(<RockGrove date={GOLDEN.date} />)
    for (const c of [pair, pair + 1, far]) press(c)
    expect(cellEl(pair)).toHaveAccessibleName(`Row 1, column ${pair + 1}: tree, touching another tree`)
    expect(cellEl(far)).toHaveAccessibleName(`Row 6, column ${far - 29}: tree`)
  })

  it('완성 시트는 처음부터 있던 aria-live 영역 안에 뜬다', () => {
    render(<RockGrove date={GOLDEN.date} />)
    const live = document.querySelector('[data-rg-live]') as HTMLElement
    expect(live).toHaveAttribute('aria-live', 'polite')
    expect(live.textContent).toBe('')
    GOLDEN.moves.forEach(press)
    expect(document.querySelector('[data-rg-live]')).toBe(live)
    expect(live).toHaveTextContent('The grove is complete!')
  })

  it('Check 뒤 포커스: 틀림 → 같은 배치 Check는 닫히고 포커스는 판 칸, 완성 → 결과 시트 제목', () => {
    render(<RockGrove date={GOLDEN.date} />)
    GOLDEN.moves.slice(0, 16).forEach(press)
    checkBtn()!.focus()
    press(CHECK)
    expect(checks()).toBe('1')
    expect(checkBtn(), '같은 배치를 다시 확인하면 피드백 같고 점수만 깎임 → 닫힘').toBeDisabled()
    expect(document.activeElement?.hasAttribute('data-rg-cell'), '포커스 = 판 칸').toBe(true)
    GOLDEN.moves.slice(17, 21).forEach(press)
    expect(checkBtn()).toBeEnabled()
    checkBtn()!.focus()
    press(CHECK)
    expect(root().dataset.rgStatus).toBe('solved')
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'The grove is complete!' }))
  })
})

describe('⑤ 틀린 위치 0 — className 밖(style·자식·속성)까지(#719 리뷰 RockGrove.test.tsx:54-55)', () => {
  it('확인 뒤 심은 나무 칸들은 번호·자리 이름을 빼면 마크업이 한 글자도 다르지 않다', () => {
    render(<RockGrove date={GOLDEN.date} />)
    GOLDEN.moves.slice(0, 17).forEach(press)
    expect(checks()).toBe('1')
    const trees = [...document.querySelectorAll('[data-rg-cell][aria-pressed="true"]')] as HTMLElement[]
    expect(trees).toHaveLength(12)
    const norm = (el: HTMLElement) =>
      el.outerHTML.replace(/ data-rg-cell="\d+"/, '').replace(/ aria-label="Row \d, column \d: /, ' aria-label="').replace(/ tabindex="-?\d"/, '')
    expect(new Set(trees.map(norm)).size).toBe(1)
    // 시트·안내·계수기 어디에도 칸 자리 글자 0(칸 이름 밖에서 'Row n, column m' 0)
    const outside = (root().textContent ?? '') + [...document.querySelectorAll('[aria-label]:not([data-rg-cell])')].map((e) => e.getAttribute('aria-label')).join(' ')
    expect(outside).not.toMatch(/row \d, column \d/i)
  })
})

describe('#726 리뷰 함정을 처음부터: 시작 전 기록 규칙 한 줄 · 판 포커스 없을 때 키 · 공유 줄 구분', () => {
  it('시작 전 한 줄: 오늘의 판이 끝나기 전에만 보이고, 연습·끝난 판에는 없다', () => {
    render(<RockGrove date={GOLDEN.date} />)
    expect(document.querySelector('[data-rg-rule]')).toHaveTextContent('Every check counts today, even after a reload.')
    fireEvent.click(modeBtn('Practice'))
    expect(document.querySelector('[data-rg-rule]')).toBeNull()
    fireEvent.click(modeBtn('Today'))
    GOLDEN.moves.forEach(press)
    expect(document.querySelector('[data-rg-rule]')).toBeNull()
  })

  it('화살표: 판 칸끼리 이동(바위 건너뜀), 칸은 하나만 Tab 정지, Space·Enter는 버튼 그대로', () => {
    render(<RockGrove date={GOLDEN.date} />)
    const tabbable = [...document.querySelectorAll('[data-rg-cell]')].filter((e) => e.getAttribute('tabindex') === '0')
    expect(tabbable).toHaveLength(1)
    cellEl(13).focus()
    fireEvent.keyDown(cellEl(13), { key: 'ArrowRight' }) // 14 = 바위 → 15
    expect(document.activeElement).toBe(cellEl(15))
    fireEvent.keyDown(cellEl(15), { key: 'ArrowUp' })
    expect(document.activeElement).toBe(cellEl(9))
    fireEvent.keyDown(cellEl(9), { key: 'ArrowLeft' })
    fireEvent.keyDown(cellEl(8), { key: 'ArrowDown' }) // 14 = 바위 → 20
    expect(document.activeElement).toBe(cellEl(20))
    expect(pressedCells(), '화살표는 심지 않는다').toEqual([])
  })

  it('판에 포커스가 없을 때(본문) 화살표·Space = 판 칸으로 포커스만(심기 0, 스크롤 막음), 버튼에 포커스가 있으면 가로채지 않음', () => {
    render(<RockGrove date={GOLDEN.date} />)
    ;(document.activeElement as HTMLElement | null)?.blur()
    expect(document.activeElement).toBe(document.body)
    const ev = new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })
    act(() => void document.body.dispatchEvent(ev))
    expect(ev.defaultPrevented, 'Space가 페이지를 스크롤하지 않음').toBe(true)
    expect(document.activeElement?.hasAttribute('data-rg-cell')).toBe(true)
    expect(pressedCells()).toEqual([])
    modeBtn('Practice').focus()
    const onBtn = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })
    act(() => void modeBtn('Practice').dispatchEvent(onBtn))
    expect(onBtn.defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(modeBtn('Practice'))
  })

  it('결과 시트: 오늘의 판 공유 줄 = 날짜, Copy = 줄 + 태그 링크·share_copy 1회, 다음 게임 2개, 연습 공유 줄 = practice', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    const onEvent = vi.fn()
    render(<RockGrove date={GOLDEN.date} onEvent={onEvent} />)
    GOLDEN.moves.forEach(press)
    expect(onEvent.mock.calls.map((c) => c[0])).toEqual(['grove_start', 'grove_first_check', 'finish', 'result_sheet'])
    expect(document.querySelector('[data-rg-share]')).toHaveTextContent('Rock Grove 2026-12-23 · 🌲 2 checks')
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Copy' })))
    expect(writeText).toHaveBeenCalledWith('Rock Grove 2026-12-23 · 🌲 2 checks\nhttps://quickminigames.site/rock-grove?ref=share-copy')
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Copied' })))
    expect(onEvent.mock.calls.map((c) => c[0]).filter((e) => e === 'share_copy')).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Fence Garden' })).toHaveAttribute('href', '/fence-garden')
    expect(screen.getByRole('link', { name: 'Sprout Sums' })).toHaveAttribute('href', '/sprout-sums')
    // 연습 판 공유 줄은 오늘의 기록과 다른 꼴
    fireEvent.click(screen.getByRole('button', { name: 'Play a practice grove' }))
    expect(root().dataset.rgMode).toBe('practice')
    expect(document.querySelector('[data-rg-share]')).toBeNull()
  })
})
