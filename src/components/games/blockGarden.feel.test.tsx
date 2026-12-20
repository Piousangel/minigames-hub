import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { GameTetris } from './GameTetris'
import { FEEL_MS, tierChime } from './blockGardenFeel'
import { RESULT_DELAY_MS, classicResultTitle } from './tetrisFeel'
import { HEIGHT, WIDTH, hardDrop, moveHorizontal, newGame, rotate, softDrop, type Board, type TetrisState } from '@/lib/games/tetris/engine'

// 카드 800 2차 손맛 — 연출은 화면만 바꾼다: 같은 입력열이면 움직임 줄이기 켬·끔과 무관하게 엔진 그대로의 점수·줄·판.
// 착지(눌림·흙먼지·내려찍기 자국)·여러 줄 보상(이름표·두 번째 차임)·회전 실패 떨림이 상태 전이에서 한 번씩 난다.
const opening = vi.hoisted(() => ({ on: false }))
const sound = vi.hoisted(() => {
  const s = { calls: [] as Array<[string, { pitch?: number } | undefined]>, play: (name: string, opts?: { pitch?: number }) => void s.calls.push([name, opts]) }
  return s
})

/** 아래 12줄은 0열만 빈 우물 — 세로 I 하나가 4줄을 지운다. 다음 조각은 전부 I. */
function wellBoard(): Board {
  const b: Board = Array.from({ length: HEIGHT }, () => Array<number>(WIDTH).fill(0))
  for (let r = HEIGHT - 12; r < HEIGHT; r++) for (let c = 1; c < WIDTH; c++) b[r][c] = 1 + ((r + c) % 7)
  return b
}

vi.mock('@/lib/games/tetris/engine', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/games/tetris/engine')>()
  return {
    ...real,
    newGame: (rng: () => number): TetrisState => {
      if (!opening.on) return real.newGame(rng)
      return {
        board: wellBoard(),
        active: { type: 'I', matrix: real.TETROMINOES.I.map((r) => [...r]), row: 0, col: 3 },
        next: 'I',
        bag: Array<'I'>(40).fill('I'),
        score: 0,
        lines: 0,
        level: 1,
        over: false,
        lastLockedCells: [],
        lastClearedCount: 0,
      }
    },
  }
})
vi.mock('@/app/roundFont', () => ({ roundFont: { className: 'font-round' } }))
vi.mock('@/lib/sound/useGameSound', () => ({
  useGameSound: () => ({ play: sound.play, muted: false, toggleMuted: () => {}, warm: () => {} }),
}))

const key = (k: string) => fireEvent.keyDown(window, { key: k })
const sounds = () => sound.calls.map(([n]) => n)
const realMatchMedia = window.matchMedia
function setReduced(on: boolean) {
  window.matchMedia = on
    ? (((q: string) => ({ ...realMatchMedia(q), matches: q.includes('reduce') })) as typeof window.matchMedia)
    : realMatchMedia
}
/** 시드 고정 rng(엔진에 넘기는 Math.random을 같은 순서로) */
function seeded(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

beforeEach(() => {
  localStorage.clear()
  sound.calls = []
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  setReduced(false)
  opening.on = false
})

describe('같은 입력이면 같은 결과(연출과 무관)', () => {
  // 조각마다: 회전 r번 · 옆 이동 dx · 소프트 드롭 2번 · 내려찍기 — 벽·쌓인 블록에 막히는 입력도 섞인다
  const plan = Array.from({ length: 26 }, (_, i) => ({ r: i % 4, dx: ((i * 5) % 11) - 5 }))
  const keysFor = (p: { r: number; dx: number }) => [
    ...Array<string>(p.r).fill('ArrowUp'),
    ...Array<string>(Math.abs(p.dx)).fill(p.dx < 0 ? 'ArrowLeft' : 'ArrowRight'),
    'ArrowDown',
    'ArrowDown',
    ' ',
  ]

  function playThrough(reduced: boolean) {
    setReduced(reduced)
    vi.spyOn(Math, 'random').mockImplementation(seeded(2024))
    render(<GameTetris storageKey="best:tetris" />)
    key(' ') // 시작(ready의 Space는 시작만)
    for (const p of plan) for (const k of keysFor(p)) act(() => void key(k))
    const out = {
      score: screen.getByTestId('score').textContent,
      lines: document.querySelector('[data-tetris-stat="lines"]')?.textContent,
      cells: Array.from(screen.getByTestId('tetris-grid').children)
        .slice(0, WIDTH * HEIGHT)
        .map((el) => el.getAttribute('data-piece') ?? (el.className.includes('fb-ghost') ? 'g' : '.'))
        .join(''),
      best: localStorage.getItem('best:tetris'),
      keys: Object.keys(localStorage).sort(),
    }
    cleanup()
    vi.restoreAllMocks()
    return out
  }

  /** 순수 엔진으로 같은 입력열을 다시 돌린 점수·줄(정답) */
  function engineReplay() {
    const rng = seeded(2024)
    let s = newGame(rng)
    for (const p of plan) {
      for (const k of keysFor(p)) {
        if (s.over) break
        if (k === 'ArrowUp') s = rotate(s)
        else if (k === 'ArrowLeft') s = moveHorizontal(s, -1)
        else if (k === 'ArrowRight') s = moveHorizontal(s, 1)
        else if (k === 'ArrowDown') s = softDrop(s, rng)
        else s = hardDrop(s, rng)
      }
    }
    return s
  }

  it('움직임 줄이기 끔·켬이 같은 점수·줄·판·저장, 그리고 순수 엔진 재생과 같은 점수·줄', () => {
    const a = playThrough(false)
    const b = playThrough(true)
    expect(b).toEqual(a)
    const truth = engineReplay()
    expect(a.score).toBe(String(truth.score))
    expect(a.lines).toBe(String(truth.lines))
    expect(truth.score).toBeGreaterThan(0)
    // 연출은 저장하지 않는다 — 키는 예전 그대로(best + 판이 끝나면 쌓이는 플레이 통계)
    expect(a.keys.filter((k) => !['best:tetris', 'stats:tetris', 'vid'].includes(k))).toEqual([])
  })
})

describe('손맛 — 상태 전이에서 한 번씩', () => {
  beforeEach(() => {
    opening.on = true
  })

  it('내려찍기: 쿵(bump) + 판 2px 눌림(fb-press) + 놓인 칸 깊게 눌림 + 지나온 자국 + 흙먼지, 소프트로 놓이면 예전 톡(move)·판 눌림 없음', () => {
    render(<GameTetris storageKey="best:tetris" />)
    key(' ')
    key(' ') // 가로 I를 우물 위(쌓인 줄 위)에 내려찍는다 — 줄 없음
    expect(sounds()).toContain('bump')
    const board = screen.getByTestId('tetris-board')
    expect(board.className).toMatch(/fb-press-[ab]/)
    const firstPress = board.className.match(/fb-press-[ab]/)?.[0]
    const grid = screen.getByTestId('tetris-grid')
    expect(grid.querySelectorAll('[class*="fb-slam-"]').length).toBe(4)
    expect(screen.getByTestId('fb-fx').querySelectorAll('.fb-trail').length).toBe(4)
    expect(screen.getByTestId('fb-fx').querySelectorAll('.fb-dust').length).toBeGreaterThan(0)
    key(' ') // 연속 내려찍기면 a/b가 번갈아 다시 눌린다
    expect(board.className.match(/fb-press-[ab]/)?.[0]).not.toBe(firstPress)
    sound.calls = []
    for (let i = 0; i < 25; i++) key('ArrowDown') // 다음 가로 I를 한 칸씩 내려 놓는다
    expect(sounds()).toContain('move')
    expect(sounds()).not.toContain('bump')
    expect(board.className).not.toMatch(/fb-press-[ab]/)
    expect(grid.querySelectorAll('[class*="fb-land-"]').length).toBe(4)
  })

  it('고정마다 연출 층이 새 노드(먼지·자국·이름표 애니메이션이 매번 다시 돈다)', () => {
    render(<GameTetris storageKey="best:tetris" />)
    key(' ')
    key(' ')
    const first = screen.getByTestId('fb-fx')
    const firstDust = first.querySelector('.fb-dust')
    expect(firstDust).not.toBeNull()
    key(' ') // 같은 자리에 한 번 더 내려찍기
    const second = screen.getByTestId('fb-fx')
    expect(second).not.toBe(first)
    expect(Number(second.getAttribute('data-fx-seq'))).toBe(Number(first.getAttribute('data-fx-seq')) + 1)
    expect(second.querySelector('.fb-dust')).not.toBe(firstDust)
    expect(first.isConnected).toBe(false)
  })

  it('4줄 지움: 줄 지움 음 뒤 두 번째 차임(줄 수만큼 높게) + Full bloom! 이름표 + 오른 점수, 지운 자리에 꽃 줄', () => {
    render(<GameTetris storageKey="best:tetris" />)
    key(' ')
    key('ArrowUp')
    for (let i = 0; i < 6; i++) key('ArrowLeft')
    sound.calls = []
    key(' ')
    expect(sounds()).toEqual(['merge'])
    act(() => void vi.advanceTimersByTime(FEEL_MS.chime))
    expect(sound.calls.at(-1)).toEqual(['match', { pitch: tierChime(4) }])
    expect(screen.getByTestId('fb-tier').textContent).toBe('Full bloom!')
    expect(screen.getByTestId('fb-points').textContent).toMatch(/^\+\d+$/)
    expect(screen.queryAllByTestId('tetris-bloom-row')).toHaveLength(4)
    expect(screen.getByTestId('fb-fx').querySelectorAll('.fb-petal, .fb-rain').length).toBeGreaterThan(40)
  })

  it('회전 실패: 엔진이 거절하면 낮은 소리(mismatch) + 그 조각만 떨림, 움직이면 떨림이 사라진다', () => {
    render(<GameTetris storageKey="best:tetris" />)
    key(' ')
    key('ArrowUp') // 세로
    for (let i = 0; i < 6; i++) key('ArrowLeft') // 0열 우물 위
    for (let i = 0; i < 10; i++) key('ArrowDown') // 우물 안(양옆이 꽉 참) — 가로로 못 돌린다
    sound.calls = []
    key('ArrowUp')
    expect(sounds()).toEqual(['mismatch'])
    const grid = screen.getByTestId('tetris-grid')
    expect(grid.querySelectorAll('[class*="fb-nudge-"]').length).toBe(4)
    key('ArrowDown')
    expect(grid.querySelectorAll('[class*="fb-nudge-"]').length).toBe(0)
  })

  it('움직임 줄이기: 눌림·떨림·자국·먼지·꽃잎·꽃 줄 없이 이름표와 점수만 제자리(fb-quiet), 소리는 같다', () => {
    setReduced(true)
    render(<GameTetris storageKey="best:tetris" />)
    key(' ')
    key(' ')
    expect(screen.getByTestId('tetris-board').className).not.toMatch(/fb-press-[ab]/)
    const grid = screen.getByTestId('tetris-grid')
    expect(grid.querySelectorAll('[class*="fb-slam-"], [class*="fb-land-"]').length).toBe(0)
    expect(screen.getByTestId('fb-fx').querySelector('svg')).toBeNull()
    key('ArrowUp')
    for (let i = 0; i < 6; i++) key('ArrowLeft')
    for (let i = 0; i < 10; i++) key('ArrowDown')
    sound.calls = []
    key('ArrowUp')
    expect(sounds()).toEqual(['mismatch'])
    expect(grid.querySelectorAll('[class*="fb-nudge-"]').length).toBe(0)
    key(' ')
    act(() => void vi.advanceTimersByTime(FEEL_MS.chime))
    expect(sounds()).toContain('match')
    expect(screen.getByTestId('fb-tier').className).toContain('fb-quiet')
    expect(screen.queryAllByTestId('tetris-bloom-row')).toHaveLength(0)
  })

  it('카드 800 첫 판 결과 문구: 이전 최고 기록이 없던 첫 판은 First score saved(기록은 저장), 다음 판에서 넘기면 New best!, 못 넘기면 Game over', () => {
    expect(classicResultTitle({ newBest: false, hadBest: false })).toBe('Game over')
    expect(classicResultTitle({ newBest: true, hadBest: false })).toBe('First score saved')
    expect(classicResultTitle({ newBest: true, hadBest: true })).toBe('New best!')

    render(<GameTetris storageKey="best:tetris" />)
    key(' ')
    for (let i = 0; i < 80 && !screen.queryByTestId('tetris-blocked'); i++) act(() => void key(' '))
    act(() => void vi.advanceTimersByTime(RESULT_DELAY_MS))
    const firstOver = screen.getByTestId('game-over')
    expect(firstOver.textContent).toContain('First score saved')
    expect(firstOver.textContent).not.toContain('New best!')
    const firstSaved = Number(localStorage.getItem('best:tetris'))
    expect(firstSaved).toBeGreaterThan(0)

    // Play again 뒤 4줄 지우기로 이전 기록을 넘기면 New best!(armGuard 해제 뒤 클릭)
    act(() => void vi.advanceTimersByTime(500))
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    key('ArrowUp')
    for (let i = 0; i < 6; i++) key('ArrowLeft')
    key(' ') // 4줄 지움 → 첫 판(0줄 하드 드롭) 점수를 넘긴다
    for (let i = 0; i < 80 && !screen.queryByTestId('tetris-blocked'); i++) act(() => void key(' '))
    act(() => void vi.advanceTimersByTime(RESULT_DELAY_MS))
    expect(screen.getByTestId('game-over').textContent).toContain('New best!')
    expect(Number(localStorage.getItem('best:tetris'))).toBeGreaterThan(firstSaved)

    // 더 높은 기록이 있을 때 못 넘기면 Game over
    cleanup()
    localStorage.setItem('best:tetris', '999999')
    render(<GameTetris storageKey="best:tetris" />)
    key(' ')
    for (let i = 0; i < 80 && !screen.queryByTestId('tetris-blocked'); i++) act(() => void key(' '))
    act(() => void vi.advanceTimersByTime(RESULT_DELAY_MS))
    expect(screen.getByTestId('game-over').textContent).toContain('Game over')
    expect(localStorage.getItem('best:tetris')).toBe('999999')
  })
})
