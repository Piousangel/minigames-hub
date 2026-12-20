import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react'
import { Game2048 } from './Game2048'
import { themes2048 } from '@/lib/games/g2048/themes'
import type { Board, GameState } from '@/lib/games/g2048/engine'
import { chainPitch } from '@/lib/games/g2048/garden'

// #309 정원 2048 리마스터 — 오답 검사(같은 시드·입력열 → 같은 판·점수·best:2048, Animals 화면 불변, 음 상한).
const opening = vi.hoisted(() => ({ board: null as Board | null }))
const sound = vi.hoisted(() => ({ calls: [] as Array<[string, { pitch?: number } | undefined]> }))

vi.mock('@/lib/games/g2048/engine', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/games/g2048/engine')>()
  return {
    ...real,
    newGame: (rng: () => number): GameState =>
      opening.board ? { board: opening.board.map((r) => [...r]), score: 0, over: false, won: false } : real.newGame(rng),
  }
})

vi.mock('@/lib/sound/useGameSound', () => ({
  useGameSound: () => ({
    play: (name: string, opts?: { pitch?: number }) => sound.calls.push([name, opts]),
    muted: false,
    toggleMuted: () => {},
    warm: () => {}, // 카드 778: 판이 뜬 뒤·입력 때 오디오를 미리 만든다(소리 없음)
  }),
}))

class NoopResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function mulberry32(a: number) {
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const KEYS = ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']
const classic = themes2048.classic
const animals = themes2048.animals

function stubReducedMotion(reduce: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: reduce && q.includes('reduce'),
    media: q,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    onchange: null,
    dispatchEvent: () => false,
  }))
}

beforeEach(() => {
  localStorage.clear()
  sound.calls = []
  vi.stubGlobal('ResizeObserver', NoopResizeObserver)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  opening.board = null
})

/** 같은 시드로 Math.random을 고정하고 같은 입력열을 넣는다. 판 상태는 타일 값 다중집합·점수·best:<slug>로 본다. */
async function playSeeded(theme: typeof classic, key: string) {
  stubReducedMotion(true) // 슬라이드 타이머 없이 바로 확정
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(309))
  render(<Game2048 theme={theme} storageKey={key} />)
  await screen.findByTestId('board')
  for (let i = 0; i < 80; i++) {
    act(() => {
      fireEvent.keyDown(window, { key: KEYS[(i * 7 + (i >> 2)) % 4] })
    })
  }
  await new Promise((r) => setTimeout(r, 50))
  const tiles = screen
    .getAllByTestId('tile')
    .map((t) => Number(t.textContent?.replace(/\D/g, '')))
    .sort((a, b) => a - b)
  return { tiles, score: screen.getByTestId('score').textContent?.replace(/\D/g, ''), best: localStorage.getItem(key) }
}

describe('오답 검사: 같은 시드·입력열 → 리마스터 전과 같은 판·점수·best:2048', () => {
  it('classic /2048 — 80수 뒤 타일·점수·저장값이 리마스터 전 정답과 같다', async () => {
    const r = await playSeeded(classic, 'best:2048')
    expect(r).toEqual(GOLD_CLASSIC)
  })
  it('2048 Animals — 같은 입력열이면 판·점수·best가 classic과 같고 bestTile도 그대로 쓴다', async () => {
    const r = await playSeeded(animals, 'best:2048-animals')
    expect({ tiles: r.tiles, score: r.score, best: r.best }).toEqual(GOLD_CLASSIC)
    expect(localStorage.getItem('bestTile:2048-animals')).toBe(String(Math.max(...GOLD_CLASSIC.tiles)))
  })
})

// 리마스터 전 컴포넌트(main 39448f9)로 뽑은 정답
const GOLD_CLASSIC = { tiles: [2, 2, 2, 4, 4, 4, 4, 16, 16, 16, 32, 64], score: '580', best: '580' as string | null }

// 한 번의 ArrowLeft로 2+2가 합쳐지고 빈칸 하나에 스폰 → 더 둘 곳이 없다(게임오버). 최고 타일 512.
const LAST_MOVE_512: Board = [
  [2, 2, 8, 16],
  [32, 64, 128, 256],
  [4, 8, 16, 32],
  [64, 128, 256, 512],
]
// 한 번에 합치기 2개(2+2, 4+4) → 이어 합치기 2단계.
const DOUBLE: Board = [
  [2, 2, 4, 4],
  [0, 0, 0, 0],
  [0, 0, 0, 0],
  [0, 0, 0, 0],
]

describe('#461 2048 Animals 정원 판 — 흙 화단·이모지 타일 그대로·이어 합치기 음', () => {
  it('첫 화면 마크업(흙 화단 판·이모지 타일·사다리·도감·이야기) 스냅숏', async () => {
    stubReducedMotion(true)
    vi.spyOn(Math, 'random').mockReturnValue(0)
    localStorage.setItem('bestTile:2048-animals', '64')
    opening.board = [
      [2, 4, 8, 16],
      [32, 64, 128, 256],
      [512, 1024, 0, 0],
      [0, 0, 0, 0],
    ]
    const { container } = render(<Game2048 theme={animals} storageKey="best:2048-animals" />)
    await screen.findByTestId('friend-collection')
    await waitFor(() => expect(screen.getByTestId('friend-collection')).toHaveAttribute('data-met', '10'))
    expect(container.innerHTML).toMatchSnapshot()
  })
  it('결과 덮개(You reached·next·Score) 마크업은 #461 전과 같다', async () => {
    stubReducedMotion(true)
    vi.spyOn(Math, 'random').mockReturnValue(0)
    opening.board = LAST_MOVE_512
    render(<Game2048 theme={animals} storageKey="best:2048-animals" />)
    await screen.findByTestId('board')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    const over = await screen.findByTestId('game-over')
    // 카드 778: 결과 창은 판 위 장면 뒤 타이머로 뜬다 — 첫 커밋 뒤 공용 덮개의 넛지 이펙트까지 돈 다음 비교(스냅숏은 그대로)
    await waitFor(() => expect(within(over).getByTestId('overlay-goal-hint')).toBeInTheDocument())
    expect(over.innerHTML).toMatchSnapshot()
  })
  it('판은 흙 화단·흙 구멍, 타일은 이모지·대비 원판·단계 값 그대로(정원 단계 그림 없음)', async () => {
    stubReducedMotion(true)
    opening.board = [
      [2, 4, 8, 16],
      [32, 64, 128, 256],
      [512, 1024, 2048, 0],
      [0, 0, 0, 0],
    ]
    render(<Game2048 theme={animals} storageKey="best:2048-animals" />)
    const board = await screen.findByTestId('board')
    expect(board.className).toContain('garden2048-bed')
    expect(screen.getAllByTestId('cell').every((c) => c.className.includes('garden2048-hole'))).toBe(true)
    const tiles = screen.getAllByTestId('tile')
    expect(tiles.map((t) => t.querySelector('[data-testid="tile-value"]')?.textContent)).toEqual(
      ['2', '4', '8', '16', '32', '64', '128', '256', '512', '1024', '2048'],
    )
    expect(tiles.map((t) => t.textContent?.replace(/\d/g, ''))).toEqual(['🐭', '🐹', '🐰', '🦊', '🐱', '🐶', '🐺', '🦁', '🐯', '🐻', '🐉'])
    expect(document.querySelectorAll('[data-testid="board"] [data-garden-stage]')).toHaveLength(0)
  })
  it('이어 합치기: 한 번에 2개 합치면 한 단계 오른 음 + Friend chain ×2, 끊기면 칩이 사라진다', async () => {
    stubReducedMotion(true)
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    opening.board = DOUBLE
    render(<Game2048 theme={animals} storageKey="best:2048-animals" />)
    await screen.findByTestId('board')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    await waitFor(() => expect(sound.calls.filter(([n]) => n === 'merge')).toHaveLength(1))
    expect(sound.calls.find(([n]) => n === 'merge')).toEqual(['merge', { pitch: chainPitch(2) }])
    expect(screen.getByTestId('garden-chain')).toHaveTextContent('Friend chain ×2')
    // #477 리뷰 ②: Animals 칩은 판 가장자리에 얹혀 플레이 중에 보인다(아래 hint 줄은 조작 안내 그대로) — 입력은 막지 않음
    const chip = within(screen.getByTestId('board')).getByTestId('garden-chain')
    expect(chip.closest('.pointer-events-none')).not.toBeNull()
    expect(screen.getByText('Arrow keys or swipe to move the tiles.')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    await waitFor(() => expect(screen.queryByTestId('garden-chain')).toBeNull())
  })
  it('reduced-motion이면 사슬 칩·꽃잎 고리에 움직임이 없고, 허용이면 합친 동물 타일에 꽃잎 고리', async () => {
    stubReducedMotion(true)
    opening.board = DOUBLE
    const { unmount } = render(<Game2048 theme={animals} storageKey="best:2048-animals" />)
    await screen.findByTestId('board')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    const chip = await screen.findByTestId('garden-chain')
    expect(chip.className).not.toMatch(/anim-/)
    expect(document.querySelectorAll('[data-testid="board"] [class*="anim-garden"]')).toHaveLength(0)
    unmount()
    stubReducedMotion(false)
    render(<Game2048 theme={animals} storageKey="best:2048-animals" />)
    await screen.findByTestId('board')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    await waitFor(() => expect(document.querySelectorAll('[data-testid="board"] .anim-garden-bloom').length).toBeGreaterThan(0))
  })
})

// #461 오답 검사: Animals 정원 리마스터는 classic /2048 마크업을 한 글자도 바꾸지 않는다(스냅숏은 main 8481e93 코드로 뜬 것).
describe('오답 검사: classic /2048 화면은 #461 전과 같다', () => {
  it('첫 화면 마크업 스냅숏', async () => {
    stubReducedMotion(true)
    vi.spyOn(Math, 'random').mockReturnValue(0)
    opening.board = [
      [2, 4, 8, 16],
      [32, 64, 128, 256],
      [512, 1024, 0, 0],
      [0, 0, 0, 0],
    ]
    const { container } = render(<Game2048 theme={classic} storageKey="best:2048" />)
    await screen.findByTestId('board')
    expect(container.innerHTML).toMatchSnapshot()
  })
  it('결과 덮개 마크업 스냅숏', async () => {
    stubReducedMotion(true)
    vi.spyOn(Math, 'random').mockReturnValue(0)
    opening.board = LAST_MOVE_512
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    await screen.findByTestId('board')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    const over = await screen.findByTestId('game-over')
    // 카드 778: 결과 창은 판 위 장면 뒤 타이머로 뜬다 — 첫 커밋 뒤 공용 덮개의 넛지 이펙트까지 돈 다음 비교(스냅숏은 그대로)
    await waitFor(() => expect(within(over).getByTestId('overlay-goal-hint')).toBeInTheDocument())
    expect(over.innerHTML).toMatchSnapshot()
  })
  it('이어 합치기 칩·음 그대로(두 개 합치면 ×2)', async () => {
    stubReducedMotion(true)
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    opening.board = DOUBLE
    const { container } = render(<Game2048 theme={classic} storageKey="best:2048" />)
    await screen.findByTestId('board')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    await screen.findByTestId('garden-chain')
    expect(container.innerHTML).toMatchSnapshot()
  })
})

describe('정원 2048(classic) — 씨앗→새싹→꽃 타일', () => {
  it('타일마다 정원 단계 장식이 붙고 숫자는 그대로 읽힌다', async () => {
    stubReducedMotion(true)
    opening.board = [
      [2, 8, 32, 128],
      [512, 2048, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ]
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    await screen.findByTestId('board')
    const tiles = screen.getAllByTestId('tile')
    expect(tiles.map((t) => t.textContent)).toEqual(['2', '8', '32', '128', '512', '2048'])
    expect(tiles.map((t) => t.querySelector('[data-garden-stage]')?.getAttribute('data-garden-stage'))).toEqual([
      'seed',
      'sprout',
      'leaf',
      'bud',
      'flower',
      'sunflower',
    ])
    // 장식은 스크린리더에 읽히지 않는다
    for (const t of tiles) expect(t.querySelector('[data-garden-stage]')).toHaveAttribute('aria-hidden', 'true')
  })
})

describe('정원 2048(classic) — 이어 합치기 음', () => {
  it('한 번에 2개 합치면 한 단계 오른 음, 합치기가 끊기면 처음 음', async () => {
    stubReducedMotion(true)
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    opening.board = DOUBLE
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    await screen.findByTestId('board')
    fireEvent.keyDown(window, { key: 'ArrowLeft' }) // 2+2, 4+4 → 4, 8
    await waitFor(() => expect(sound.calls.filter(([n]) => n === 'merge')).toHaveLength(1))
    expect(sound.calls.find(([n]) => n === 'merge')).toEqual(['merge', { pitch: chainPitch(2) }])
    expect(chainPitch(2)).toBeGreaterThan(1)
    expect(screen.getByTestId('garden-chain')).toHaveTextContent('×2')
    // 합치기 없는 이동 → 사슬이 끊김(칩 사라짐)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    await waitFor(() => expect(screen.queryByTestId('garden-chain')).toBeNull())
  })
  it('reduced-motion이면 사슬 칩·꽃 피어남에 움직임 클래스가 없다', async () => {
    stubReducedMotion(true)
    opening.board = DOUBLE
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    await screen.findByTestId('board')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    const chip = await screen.findByTestId('garden-chain')
    expect(chip.className).not.toMatch(/anim-/)
    expect(document.querySelectorAll('[data-testid="board"] [class*="anim-garden"]')).toHaveLength(0)
  })
  it('움직임 허용이면 사슬 칩이 튀어 오른다', async () => {
    stubReducedMotion(false)
    opening.board = DOUBLE
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    await screen.findByTestId('board')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    const chip = await screen.findByTestId('garden-chain')
    expect(chip.className).toMatch(/anim-garden-chain/)
  })
})

describe('정원 2048(classic) — 결과 성장 사다리 + 다음 목표(새 저장 키 0)', () => {
  it('게임오버에 이번 판 최고 타일까지의 사다리와 다음 목표 타일', async () => {
    stubReducedMotion(true)
    vi.spyOn(Math, 'random').mockReturnValue(0)
    opening.board = LAST_MOVE_512
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    await screen.findByTestId('board')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    const over = await screen.findByTestId('game-over')
    const ladder = within(over).getByTestId('growth-ladder')
    const states = Array.from(ladder.querySelectorAll('[data-step]')).map((el) => el.getAttribute('data-state'))
    expect(states).toEqual([...Array(9).fill('reached'), 'next', 'locked'])
    expect(ladder).toHaveAttribute('aria-label', expect.stringMatching(/grew to 512.*next goal 1024/i))
    expect(within(over).getByTestId('next-goal')).toHaveTextContent('Next goal: 1024')
    expect(over).toHaveTextContent('Score: 4 · Best: 4')
  })
  it('새 저장 키 0 — best:2048·stats:2048·vid만 쓴다', async () => {
    stubReducedMotion(true)
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    vi.spyOn(Math, 'random').mockReturnValue(0)
    opening.board = LAST_MOVE_512
    render(<Game2048 theme={classic} storageKey="best:2048" />)
    await screen.findByTestId('board')
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    await screen.findByTestId('game-over')
    const keys = new Set(setItem.mock.calls.map(([k]) => k))
    expect([...keys].sort()).toEqual(['best:2048', 'stats:2048', 'vid'])
  })
})
