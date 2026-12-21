import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { VINES, solve } from '@/lib/games/sproutsums/engine'
import { dailyBoard } from '@/lib/games/sproutsums/daily'
import { DAILY_KEY, TUTORIAL_KEY } from '@/lib/games/sproutsums/play'
import { GameNavProvider } from '@/components/GameNav'
import { BUZZ, FINAL_GAP_MS, LOSE_SHEET_MS, WIN_SHEET_MS } from './bloomFx'
import { SproutSums } from './SproutSums'

// 카드 771: 판 위 연출(정답 새싹·판 전체 개화·마르기)·결과 지연·다음 게임 링크·줄인 움직임·소리 순서.
const { hits, sounds, warm } = vi.hoisted(() => ({ hits: [] as string[], sounds: [] as { name: string; t: number; pitch?: number }[], warm: { calls: 0, args: [] as unknown[] } }))
vi.mock('@/lib/hit', () => ({ sendHit: (s: string, e: string) => hits.push(`${s}:${e}`), visitorId: () => 'v' }))
vi.mock('@/lib/sound/useGameSound', () => {
  const play = (name: string, o?: { pitch?: number }) => sounds.push({ name, t: Date.now(), pitch: o?.pitch })
  const toggleMuted = () => {}
  const warmFn = (o?: unknown) => {
    warm.calls++
    warm.args.push(o)
  }
  return { useGameSound: () => ({ play, muted: false, toggleMuted, warm: warmFn }) }
})

const DATE = '2026-12-03' // EPOCH(#1, 목 K=3)
const board = dailyBoard(DATE)
const sols = solve(board)
const wrong = VINES.map((_, i) => i).filter((i) => !sols.includes(i))

const pot = (c: number) => screen.getByTestId(`sprout-pot-${c}`)
const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })
/** 덩굴 하나를 긋고(마지막 화분 = 판정 순간) 다음 덩굴을 그을 수 있을 때까지 기다린다 */
function tap(cells: readonly number[], wait = 1500) {
  for (const c of cells) fireEvent.pointerDown(pot(c))
  advance(wait)
}
function mount(search = '', allow = false) {
  window.history.replaceState(null, '', `/x${search}`)
  return render(<SproutSums allowDayOverride={allow} />)
}

const realMatchMedia = window.matchMedia
function setReduced(on: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: on && query.includes('reduce'),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia
}

describe('SproutSums 연출(카드 771)', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    localStorage.setItem(TUTORIAL_KEY, '1')
    hits.length = 0
    sounds.length = 0
    warm.calls = 0
    warm.args = []
    vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'clearTimeout', 'clearInterval', 'Date'] })
    vi.setSystemTime(new Date(`${DATE}T03:00:00Z`))
    setReduced(false)
  })
  afterEach(() => {
    vi.useRealTimers()
    window.matchMedia = realMatchMedia
  })

  it('D3: 키보드로 고른 오답 뒤에도 화단·화분이 다시 만들어지지 않아 포커스가 남는다(예전 key 교체 = 재마운트)', () => {
    mount()
    const bed = screen.getByTestId('sprout-bed')
    const cells = VINES[wrong[0]]
    for (const c of cells) {
      pot(c).focus()
      fireEvent.keyDown(pot(c), { key: 'Enter' })
    }
    const focused = document.activeElement
    expect(focused).toBe(pot(cells[2]))
    advance(1500)
    expect(screen.getByTestId('sprout-wilts')).toHaveAccessibleName('1 of 3 leaves wilted')
    expect(screen.getByTestId('sprout-bed')).toBe(bed)
    expect(document.activeElement).toBe(focused)
    expect(focused?.isConnected).toBe(true)
  })

  it('D3: 판이 뜬 뒤 한가할 때 소리 장치를 미리 만들어 멈춰 둔다(첫 화분 탭에서 만들지 않게 · resume: false — 링크로 들어와도 첫 누름 전 오디오 0)', () => {
    mount()
    expect(warm.calls).toBe(0)
    advance(1300)
    expect(warm.calls).toBe(1)
    expect(warm.args).toEqual([{ resume: false }])
  })

  it('정답 순간: 판 위 연출(새싹 튀기·물방울·떠오르는 꽃)이 뜨고, 저장 기록은 연출과 무관하다', () => {
    mount()
    for (const c of VINES[sols[0]]) fireEvent.pointerDown(pot(c))
    const fx = screen.getByTestId('sprout-fx')
    expect(fx.getAttribute('data-fx')).toBe('sprout')
    expect(within(fx).getByTestId('sprout-fx-flower')).toBeInTheDocument()
    const grown = VINES[sols[0]].map((c) => pot(c).querySelector('.ss-growa, .ss-growb'))
    expect(grown.every(Boolean)).toBe(true)
    expect(screen.getByTestId('sprout-found').querySelector('.ss-bud')).not.toBeNull()
    advance(1300)
    expect(screen.queryByTestId('sprout-fx')).toBeNull() // 끝나면 지운다
    expect(JSON.parse(localStorage.getItem(DAILY_KEY)!).found).toEqual([sols[0]])
  })

  it.each([
    ['정답 → 정답', () => sols[1], 'sprout'],
    ['정답 → 오답', () => wrong.find((v) => VINES[v].every((c) => !VINES[sols[0]].includes(c)))!, 'wilt'],
  ] as const)('연출이 아직 도는 동안 다음 판정(%s)이면 연출 층을 새로 만들어 물결·물방울·입자가 처음부터 다시 돈다', (_, next, kind) => {
    mount()
    for (const c of VINES[sols[0]]) fireEvent.pointerDown(pot(c))
    const first = screen.getByTestId('sprout-fx')
    const firstAnimated = [...first.querySelectorAll('.ss-ring, .ss-drop, .ss-p, .ss-float')]
    expect(firstAnimated.length).toBeGreaterThan(0)
    advance(900) // 입력은 풀렸고(700ms) 첫 연출(1300ms)은 아직 도는 중
    expect(screen.getByTestId('sprout-fx')).toBe(first)
    for (const c of VINES[next()]) fireEvent.pointerDown(pot(c))
    const second = screen.getByTestId('sprout-fx')
    expect(second.getAttribute('data-fx')).toBe(kind)
    expect(first.isConnected).toBe(false) // 같은 노드를 다시 쓰면 끝난 CSS 애니메이션이 다시 돌지 않는다
    const secondAnimated = [...second.querySelectorAll('.ss-ring, .ss-drop, .ss-p, .ss-float')]
    expect(secondAnimated.length).toBeGreaterThan(0)
    expect(secondAnimated.some((n) => firstAnimated.includes(n))).toBe(false)
  })

  it('승: 마지막 판정 뒤 WIN_SHEET_MS 전에는 시트가 없고 판 위에 꽃이 피어 있다 → 그때 시트', () => {
    mount()
    for (const v of sols.slice(0, -1)) tap(VINES[v])
    for (const c of VINES[sols[sols.length - 1]]) fireEvent.pointerDown(pot(c))
    expect(screen.getByTestId('sprout-fx').getAttribute('data-fx')).toBe('bloom')
    expect(screen.getByTestId('sprout-target-flower').className).toContain('ss-pulse')
    advance(WIN_SHEET_MS - 1)
    expect(screen.queryByTestId('sprout-result')).toBeNull()
    const bed = screen.getByTestId('sprout-bed')
    const cells = new Set(sols.flatMap((v) => [...VINES[v]]))
    expect(bed.querySelectorAll('[data-flower]')).toHaveLength(cells.size)
    expect(bed.querySelectorAll('[data-visual="bloom"]').length).toBeGreaterThan(0)
    advance(1)
    const sheet = screen.getByTestId('sprout-result')
    expect(within(sheet).getAllByTestId('sprout-result-bloom')).toHaveLength(sols.length)
  })

  it('결과 지연 취소: 지연 중 See my result로 먼저 열고 닫으면, 늦은 예약이 시트를 다시 열지 않는다', () => {
    mount()
    for (const v of sols.slice(0, -1)) tap(VINES[v])
    for (const c of VINES[sols[sols.length - 1]]) fireEvent.pointerDown(pot(c))
    advance(300)
    fireEvent.click(screen.getByTestId('sprout-show-result'))
    const sheet = screen.getByTestId('sprout-result')
    fireEvent.click(within(sheet).getByRole('button', { name: 'Back to the garden' }))
    expect(screen.queryByTestId('sprout-result')).toBeNull()
    advance(WIN_SHEET_MS + 1000)
    expect(screen.queryByTestId('sprout-result')).toBeNull()
  })

  it('지연 중 재시작 안전: 개화 연출이 아직 도는 동안 연습 판을 다시 시작해도 이전 판 연출·시트가 새 판에 남지 않는다', () => {
    mount('?trial', true)
    tap([0, 3, 4])
    tap([1, 5, 8])
    for (const c of [2, 5, 9]) fireEvent.pointerDown(pot(c))
    advance(WIN_SHEET_MS)
    expect(screen.getByTestId('sprout-fx')).toBeInTheDocument() // 시트가 떴을 때 연출은 아직 끝나지 않았다
    fireEvent.click(screen.getByTestId('sprout-replay'))
    expect(screen.getByTestId('sprout-label').textContent).toBe('Sprout Sums · practice 2/6')
    expect(screen.queryByTestId('sprout-fx')).toBeNull()
    expect(screen.getByTestId('sprout-bed').querySelectorAll('[data-flower]')).toHaveLength(0)
    advance(5000)
    expect(screen.queryByTestId('sprout-result')).toBeNull()
    expect(screen.queryByTestId('sprout-fx')).toBeNull()
  })

  it('패: 남은 화분이 마르고(시트 전) LOSE_SHEET_MS에 시트 · 오답 말은 판 위에 뜬다', () => {
    mount()
    tap(VINES[wrong[0]])
    tap(VINES[wrong[1]])
    for (const c of VINES[wrong[2]]) fireEvent.pointerDown(pot(c))
    expect(screen.getByTestId('sprout-fx-word').textContent).toMatch(/short|over|divide/)
    advance(1100)
    expect(screen.getByTestId('sprout-bed').querySelectorAll('[data-visual="dry"]').length).toBeGreaterThan(0)
    advance(LOSE_SHEET_MS - 1101)
    expect(screen.queryByTestId('sprout-result')).toBeNull()
    advance(1)
    expect(screen.getByTestId('sprout-result')).toBeInTheDocument()
  })

  it('소리 순서: 마지막 정답은 match → 250ms 뒤 win, 찾을 때마다 차임이 오른다', () => {
    mount()
    for (const v of sols) tap(VINES[v])
    const chimes = sounds.filter((s) => s.name === 'match')
    expect(chimes).toHaveLength(sols.length)
    for (let i = 1; i < chimes.length; i++) expect(chimes[i].pitch!).toBeGreaterThan(chimes[i - 1].pitch!)
    const last = chimes[chimes.length - 1]
    const win = sounds.find((s) => s.name === 'win')!
    expect(win.t - last.t).toBe(FINAL_GAP_MS)
    expect(sounds.filter((s) => s.name === 'win')).toHaveLength(1)
  })

  it('소리 순서: 마지막 오답은 mismatch → 250ms 뒤 lose(같은 순간에 겹치지 않음)', () => {
    mount()
    for (const v of wrong.slice(0, 3)) tap(VINES[v])
    const miss = sounds.filter((s) => s.name === 'mismatch')
    const lose = sounds.filter((s) => s.name === 'lose')
    expect(miss).toHaveLength(3)
    expect(lose).toHaveLength(1)
    expect(lose[0].t - miss[2].t).toBe(FINAL_GAP_MS)
  })

  it('진동: 정답 15ms · 오답 30ms(지원 기기만)', () => {
    const vibrate = vi.fn()
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
    mount()
    tap(VINES[sols[0]])
    tap(VINES[wrong[0]])
    expect(vibrate.mock.calls.map((c) => c[0])).toEqual([15, 30])
    Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true })
  })

  it('줄인 움직임: 새 연출 0(층·튀기·흔들기 없음), 시트는 예전처럼 150ms — 핀 꽃·마른 화분·문구는 그대로', () => {
    setReduced(true)
    const r = mount()
    for (const v of sols.slice(0, -1)) tap(VINES[v])
    for (const c of VINES[sols[sols.length - 1]]) fireEvent.pointerDown(pot(c))
    expect(screen.queryByTestId('sprout-fx')).toBeNull()
    expect(document.querySelector('.ss-growa, .ss-growb, .ss-pulse, .ss-bud, .ss-leafdrop')).toBeNull()
    expect(screen.getByTestId('sprout-bed').querySelector('.ss-flower')).toBeNull()
    advance(149)
    expect(screen.queryByTestId('sprout-result')).toBeNull()
    advance(1)
    expect(screen.getByTestId('sprout-result')).toBeInTheDocument()
    fireEvent.click(within(screen.getByTestId('sprout-result')).getByRole('button', { name: 'Back to the garden' }))
    const bed = screen.getByTestId('sprout-bed')
    expect(bed.querySelectorAll('[data-flower]')).toHaveLength(new Set(sols.flatMap((v) => [...VINES[v]])).size)
    expect(screen.getByTestId('sprout-flash').textContent).toBe('Full bloom — every vine, no leaves lost!')
    r.unmount()
    localStorage.removeItem(DAILY_KEY)
    localStorage.removeItem('best:sprout-sums:streak')
    vi.setSystemTime(new Date('2026-12-04T03:00:00Z'))
    mount()
    const b2 = dailyBoard('2026-12-04')
    const bad = VINES.map((_, i) => i).filter((i) => !solve(b2).includes(i))
    for (const v of bad.slice(0, 3)) tap(VINES[v])
    expect(screen.queryByTestId('sprout-fx')).toBeNull()
    expect(document.querySelectorAll('[data-visual="dry"]').length).toBeGreaterThan(0)
  })

  it('연출과 엔진 분리: 같은 탭 순서면 연출을 켜든 끄든 저장 기록·화면 문구가 같다', () => {
    const run = (reduced: boolean) => {
      setReduced(reduced)
      localStorage.clear()
      localStorage.setItem(TUTORIAL_KEY, '1')
      vi.setSystemTime(new Date(`${DATE}T03:00:00Z`))
      const r = mount()
      const flashes: string[] = []
      for (const v of [wrong[0], sols[0], wrong[1], ...sols.slice(1)]) {
        for (const c of VINES[v]) fireEvent.pointerDown(pot(c))
        flashes.push(screen.getByTestId('sprout-flash').textContent ?? '')
        advance(1500)
      }
      advance(2000)
      const saved = localStorage.getItem(DAILY_KEY)
      const title = screen.getByTestId('sprout-result-title').textContent
      r.unmount()
      return { saved, flashes, title }
    }
    expect(run(false)).toEqual(run(true))
  })

  it('다음 게임: 공개 경로(GameNavProvider) 결과 시트에 공용 다음 게임 링크 1개 · next_show 1회 · 누르면 next_ovl', () => {
    window.history.replaceState(null, '', '/sprout-sums')
    render(
      <GameNavProvider slug="sprout-sums">
        <SproutSums />
      </GameNavProvider>,
    )
    for (const v of sols) tap(VINES[v])
    advance(WIN_SHEET_MS)
    const sheet = screen.getByTestId('sprout-result')
    const links = within(sheet).getAllByTestId('sprout-next-game')
    expect(links).toHaveLength(1)
    const href = links[0].getAttribute('href')!
    expect(href).toMatch(/^\/[a-z0-9-]+\?/)
    expect(href.startsWith('/sprout-sums')).toBe(false)
    expect(links[0].textContent).toMatch(/^Next game: \S/)
    expect(hits.filter((h) => h === 'sprout-sums:next_show')).toHaveLength(1)
    // 닫았다 다시 열어도 노출은 판마다 1회
    fireEvent.click(within(sheet).getByRole('button', { name: 'Back to the garden' }))
    fireEvent.click(screen.getByTestId('sprout-show-result'))
    expect(hits.filter((h) => h === 'sprout-sums:next_show')).toHaveLength(1)
    fireEvent.click(within(screen.getByTestId('sprout-result')).getByTestId('sprout-next-game'))
    expect(hits).toContain('sprout-sums:next_ovl')
  })

  it('다음 게임: GameNavProvider 밖(/tools)에서는 링크도 next_* 이벤트도 없다', () => {
    mount('', true)
    for (const v of sols) tap(VINES[v])
    advance(WIN_SHEET_MS)
    expect(screen.getByTestId('sprout-result')).toBeInTheDocument()
    expect(screen.queryByTestId('sprout-next-game')).toBeNull()
    expect(hits.filter((h) => h.includes('next_'))).toEqual([])
  })

  it('D5: 마지막 판정 직후 언마운트하면 예약된 +250ms win/lose 소리가 울리지 않는다', () => {
    const r = mount()
    for (const v of sols.slice(0, -1)) tap(VINES[v])
    for (const c of VINES[sols[sols.length - 1]]) fireEvent.pointerDown(pot(c))
    expect(sounds.filter((s) => s.name === 'win')).toHaveLength(0)
    r.unmount()
    advance(WIN_SHEET_MS + 500)
    expect(sounds.filter((s) => s.name === 'win')).toHaveLength(0)
  })

  it('D5 진동: 완성 패턴(win)을 보내고, 움직임 줄이기에서는 진동을 보내지 않는다', () => {
    const vibrate = vi.fn()
    Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
    const r = mount()
    for (const v of sols) tap(VINES[v])
    expect(vibrate.mock.calls.map((c) => c[0])).toContainEqual([...BUZZ.win])
    r.unmount()

    vibrate.mockClear()
    setReduced(true)
    localStorage.clear()
    localStorage.setItem(TUTORIAL_KEY, '1')
    mount()
    tap(VINES[sols[0]])
    tap(VINES[wrong[0]])
    expect(vibrate).not.toHaveBeenCalled()
    Object.defineProperty(navigator, 'vibrate', { value: undefined, configurable: true })
  })

  it('D4·D5: 폰 결과 시트는 아래 카드(items-end sm:items-center)이고, 튜토리얼·플레이·오답·결과 어디에도 13px 미만 글자 클래스가 없다', () => {
    const smallTextClasses = (root: ParentNode) =>
      [...root.querySelectorAll('*')].flatMap((el) => {
        const cls = typeof el.className === 'string' ? el.className : ''
        const hits = [...cls.matchAll(/(?:^|\s)(?:[a-z0-9-]+:)*text-\[(\d+(?:\.\d+)?)px\]/g)].filter((m) => Number(m[1]) < 13).map((m) => m[0].trim())
        if (/(?:^|\s)(?:[a-z0-9-]+:)*text-xs(?:\s|$)/.test(cls)) hits.push('text-xs')
        return hits
      })

    localStorage.removeItem(TUTORIAL_KEY)
    const { container } = mount()
    expect(screen.getByTestId('sprout-tutorial')).toBeInTheDocument()
    fireEvent.click(container.querySelector('[data-testid^="sprout-tut-pot-"] .sprout-guide')!)
    expect(smallTextClasses(container)).toEqual([])

    fireEvent.click(screen.getByTestId('sprout-tutorial-skip'))
    fireEvent.pointerDown(pot(VINES[sols[0]][0]))
    expect(smallTextClasses(container)).toEqual([])
    fireEvent.pointerDown(pot(VINES[sols[0]][0])) // toggle off

    for (const v of wrong.slice(0, 3)) tap(VINES[v])
    advance(LOSE_SHEET_MS)
    const sheet = screen.getByTestId('sprout-result')
    expect(sheet).toHaveClass('items-end', 'sm:items-center')
    expect(smallTextClasses(container)).toEqual([])
  })
})
