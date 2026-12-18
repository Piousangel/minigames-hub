import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react'
import { GameTetris } from './GameTetris'
import { RESULT_DELAY_MS } from './tetrisFeel'
import { HEIGHT, TETROMINOES, WIDTH, type Board, type TetrisState } from '@/lib/games/tetris/engine'
import { chainPitch } from '@/lib/games/g2048/garden'

// #339 정원 테트리스 리마스터 — 오답 검사: 같은 판·같은 입력열이면 점수·줄·best:tetris가 리마스터 전과 같고,
// 이어 지우기 음은 상한에서 멈추며, 줄 없는 고정이면 처음 음으로 돌아간다. 새 저장 키 0.
const opening = vi.hoisted(() => ({ on: false }))
// 실제 useGameSound처럼 play는 렌더마다 같은 함수(새 함수면 GameTetris의 사운드 effect가 매 렌더 다시 돈다)
const sound = vi.hoisted(() => {
  const s = { calls: [] as Array<[string, { pitch?: number } | undefined]>, play: (name: string, opts?: { pitch?: number }) => void s.calls.push([name, opts]) }
  return s
})

/** 아래 12줄은 0열만 빈 우물, 나머지 칸은 꽉 참 — 세로 I 하나가 4줄(Tetris)을 지운다. 다음 조각은 전부 I. */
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

vi.mock('@/app/roundFont', () => ({ roundFont: { className: 'font-round' } })) // DailyResultSheet가 쓰는 next/font/local은 빌드 때만
vi.mock('@/lib/sound/useGameSound', () => ({
  useGameSound: () => ({
    play: sound.play,
    muted: false,
    toggleMuted: () => {},
    warm: () => {},
  }),
}))

const key = (k: string) => fireEvent.keyDown(window, { key: k })
/** 세로로 세워 0열 우물에 꽂는다(4줄 지움). */
function dropInWell() {
  key('ArrowUp')
  for (let i = 0; i < 6; i++) key('ArrowLeft')
  key(' ')
}
const merges = () => sound.calls.filter(([n]) => n === 'merge')

beforeEach(() => {
  localStorage.clear()
  sound.calls = []
  opening.on = true
  vi.useFakeTimers()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  opening.on = false
})

describe('정원 테트리스(#339)', () => {
  it('오답 검사: 같은 판·입력열이면 점수·줄·best:tetris가 리마스터 전과 같고 새 저장 키 0', () => {
    render(<GameTetris storageKey="best:tetris" />)
    key(' ') // 시작(ready의 Space는 시작만)
    dropInWell()
    dropInWell()
    dropInWell()
    // 정답은 리마스터 전 main(9106af0)에서 같은 입력열로 잰 값
    expect(screen.getByTestId('score').textContent).toBe('3696')
    expect(document.querySelector('[data-tetris-stat="lines"]')?.textContent).toBe('12')
    expect(document.querySelector('[data-tetris-stat="level"]')?.textContent).toBe('2')
    expect(localStorage.getItem('best:tetris')).toBe('3696')
    expect(Object.keys(localStorage).sort()).toEqual(['best:tetris'])
  })

  it('이어 지우기: Tetris 세 번 연속이면 음이 오르고 상한에서 멈춘다 · Bloom 칩 · 줄 없는 고정이면 처음 음', () => {
    render(<GameTetris storageKey="best:tetris" />)
    key(' ')
    dropInWell() // 사슬 4
    dropInWell() // 사슬 8
    dropInWell() // 사슬 12 — 상한
    const p = merges().map(([, o]) => o?.pitch)
    expect(p).toEqual([chainPitch(4), chainPitch(8), chainPitch(12)])
    expect(p[0]).toBeGreaterThan(1)
    expect(p[2]).toBe(2) // 한 옥타브에서 멈춤
    expect(screen.getByTestId('tetris-bloom').textContent).toContain('×12')
    // 줄 없는 고정 한 번 → 사슬 끊김(칩 사라짐) → 다음 지우기는 처음 음부터
    key(' ') // 가로 I를 바닥(이제 빈 판)에 그냥 놓는다
    expect(screen.queryByTestId('tetris-bloom')).toBeNull()
  })

  it('세계관: 흙 화단 판 + 조각마다 꽃 무늬 클래스(색만으로 가르지 않음), 고스트는 씨앗 자리', () => {
    render(<GameTetris storageKey="best:tetris" />)
    const board = screen.getByTestId('tetris-board')
    expect(board.className).toContain('tetris-bed')
    const grid = board.firstElementChild as HTMLElement
    const kinds = new Set(Array.from(grid.querySelectorAll('[data-piece]')).map((el) => el.getAttribute('data-piece')))
    expect(kinds.size).toBeGreaterThanOrEqual(7) // 우물 판에 7종 다 있음
    expect(grid.querySelector('.tetris-p1')).not.toBeNull()
    expect(grid.querySelector('.tetris-ghost')).not.toBeNull()
  })

  it('결과: 이번 판 꽃밭(지운 줄 수) + Longest bloom + 다음 목표, Play again 그대로', () => {
    render(<GameTetris storageKey="best:tetris" />)
    key(' ')
    dropInWell()
    dropInWell()
    // 이제 가로 I를 계속 떨어뜨려 꼭대기까지 쌓는다
    for (let i = 0; i < 80 && !screen.queryByTestId('tetris-blocked'); i++) act(() => void key(' '))
    // 카드 800: 막힌 장면 뒤에 결과 덮개
    expect(screen.queryByTestId('game-over')).toBeNull()
    act(() => void vi.advanceTimersByTime(RESULT_DELAY_MS))
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    const bed = screen.getByTestId('tetris-harvest')
    expect(bed.querySelectorAll('[data-flower]').length).toBe(8)
    expect(screen.getByTestId('tetris-longest').textContent).toContain('×8')
    expect(screen.getByTestId('tetris-next-goal').textContent).toMatch(/Next goal: Level 2 · 2 more lines/)
    expect(screen.getByRole('button', { name: 'Play again' })).toBeInTheDocument()
    expect(TETROMINOES.I).toBeDefined()
  })
})

describe('정원 테트리스 보강(#358)', () => {
  const bloomTops = () => screen.queryAllByTestId('tetris-bloom-row').map((el) => el.style.top)

  it('줄 지우기 꽃 피움: Tetris(아래 4줄)면 지운 행 자리 4곳에 꽃 줄, 판 격자 자체에는 변환 연출이 없다', () => {
    render(<GameTetris storageKey="best:tetris" />)
    key(' ')
    expect(bloomTops()).toEqual([])
    dropInWell()
    // 우물(0열)에 세로 I → 맨 아래 16~19행이 지워진다(HEIGHT 20)
    expect(bloomTops()).toEqual(['80%', '85%', '90%', '95%'])
    const grid = screen.getByTestId('tetris-grid')
    expect(grid.className).not.toMatch(/anim-pulse|anim-pop/)
    expect(grid.querySelector('.anim-pop')).toBeNull()
    // 행·열 모두 고정 등분 — 칸 테두리가 행 높이를 바꾸지 못한다(출렁임 회귀 방지, e2e tetris-jitter가 실제 픽셀로 본다)
    expect(grid.style.gridTemplateRows).toBe(`repeat(${HEIGHT}, minmax(0, 1fr))`)
  })

  it('reduced-motion이면 꽃 피움 줄이 없고 점수·줄은 같다', () => {
    const real = window.matchMedia
    window.matchMedia = ((q: string) => ({ ...real(q), matches: q.includes('reduce') })) as typeof window.matchMedia
    try {
      render(<GameTetris storageKey="best:tetris" />)
      key(' ')
      dropInWell()
      expect(bloomTops()).toEqual([])
      expect(document.querySelector('[data-tetris-stat="lines"]')?.textContent).toBe('4')
    } finally {
      window.matchMedia = real
    }
  })

  it('#748: reduced-motion이어도 고스트(착지 미리보기)는 보인다 — 움직임이 아니라 정보', () => {
    const real = window.matchMedia
    window.matchMedia = ((q: string) => ({ ...real(q), matches: q.includes('reduce') })) as typeof window.matchMedia
    try {
      render(<GameTetris storageKey="best:tetris" />)
      key(' ')
      const grid = screen.getByTestId('tetris-grid')
      expect(grid.querySelector('.tetris-ghost')).not.toBeNull()
      key('ArrowRight') // 조각을 옮겨도 고스트가 따라온다
      expect(grid.querySelector('.tetris-ghost')).not.toBeNull()
    } finally {
      window.matchMedia = real
    }
  })

  it('흙 칸은 결 클래스(바둑판 2톤 + 무늬), 결과 꽃밭은 꽃 7종을 번갈아 그린다', () => {
    render(<GameTetris storageKey="best:tetris" />)
    const grid = screen.getByTestId('tetris-grid')
    expect(grid.querySelectorAll('.tetris-hole-alt').length).toBeGreaterThan(0)
    expect(grid.querySelectorAll('[class*="tetris-soil-"]').length).toBeGreaterThan(0)
    key(' ')
    dropInWell()
    dropInWell()
    for (let i = 0; i < 80 && !screen.queryByTestId('tetris-blocked'); i++) act(() => void key(' '))
    act(() => void vi.advanceTimersByTime(RESULT_DELAY_MS))
    const flowers = Array.from(screen.getByTestId('tetris-harvest').querySelectorAll('[data-flower]'))
    expect(new Set(flowers.map((f) => f.className.match(/tetris-f(\d)/)?.[1])).size).toBe(7)
  })
})
