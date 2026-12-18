import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { DAILY_CONFIG, createGame, reduce, sliceAt, type StrataAction, type StrataState } from '@/lib/games/strata/engine'

// 카드 825 2차(겉모습·손맛) — 그림·연출이 바뀌어도 같은 입력이면 같은 판(점수·남은 수·결과), 움직임 줄이기 켜고 꺼도 같음.
// 질의하면 추측 판이 그 층으로 넘어가 단면이 칸에 보이고(예전: 다른 축 질의는 ✓뿐), 칩에 단면 지도가 남는다.
// 심기 음 오름·질의 소리·틀린 제출 흙 쿵·새싹 수, 끝 장면 층, 움직임 줄이기 분기, 로드 때 칸 포커스 0.

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
const sound = { play: vi.fn(), warm: vi.fn(), toggleMuted: vi.fn(), muted: false }
vi.mock('@/lib/sound/useGameSound', () => ({ useGameSound: () => sound }))

import { GameStrata } from './GameStrata'
import { DIG_CHIME_MS, FX_HOLD_MS, RESULT_DELAY_MS, plantPitch, sliceBulbs, sproutCount } from './strataFeel'
import { RESULT_ARM_MS } from './endReveal'

const KEY = 'best:strata'
const DAY = new Date('2026-12-18T09:00:00Z')
const SEED = 20261218

const realMatchMedia = window.matchMedia
function setReduced(on: boolean) {
  window.matchMedia = (query: string) =>
    ({ matches: on && query.includes('reduce'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as MediaQueryList
}

beforeEach(() => {
  localStorage.clear()
  sound.play.mockClear()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  vi.setSystemTime(DAY)
})
afterEach(() => {
  window.matchMedia = realMatchMedia
  vi.useRealTimers()
})

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })
const chip = (axis: 'x' | 'y' | 'z', i: number) => document.querySelector<HTMLButtonElement>(`[data-testid=query-cell][data-axis=${axis}][data-index="${i}"]`)!
const cells = () => screen.getAllByTestId('guess-cell')
const kinds = () => cells().map((c) => c.getAttribute('data-kind'))
const names = () => sound.play.mock.calls.map((c) => c[0])
const animated = () => [...document.querySelectorAll<HTMLElement>('[data-testid=strata-board] *')].filter((e) => /st-(lid|pop|plant|pt|crumb|sprout|bloom|crack|wilt|chip-in|shake)/.test(e.style.animation))

describe('질의가 판에 보인다', () => {
  it('다른 축을 질의하면 추측 판이 그 층으로 넘어가고, 정답 칸은 단면·빈 칸은 판 흙으로 그린다', () => {
    render(<GameStrata storageKey={KEY} />)
    const g = createGame(DAILY_CONFIG, SEED)
    expect(screen.getByTestId('active-layer')).toHaveTextContent('Z 1/5')
    expect(kinds().every((k) => k === 'soil')).toBe(true)
    fireEvent.click(chip('x', 2))
    expect(screen.getByTestId('active-layer')).toHaveTextContent('X 3/5')
    const want = sliceAt(g.voxels, g.size, 'x', 2).flat()
    expect(kinds()).toEqual(want.map((on) => (on ? 'section' : 'dug')))
    // 칩은 단면 지도(알뿌리 칸 수만큼 점)로, 읽어 주기에 알뿌리 수
    expect(chip('x', 2)).toHaveAttribute('data-dug')
    expect(chip('x', 2).querySelectorAll('rect[data-on]')).toHaveLength(want.filter(Boolean).length)
    expect(chip('x', 2)).toHaveAccessibleName(`X slice 3, dug, ${want.filter(Boolean).length} bulbs`)
    expect(chip('x', 2)).toHaveAttribute('aria-current', 'true')
    expect(screen.getByTestId('queries')).toHaveTextContent('7')
  })

  it('이미 판 층을 다시 누르면 질의 수는 그대로, 그 층으로 넘기기만', () => {
    render(<GameStrata storageKey={KEY} />)
    fireEvent.click(chip('y', 1))
    fireEvent.click(screen.getByRole('button', { name: 'View Z layers' }))
    expect(screen.getByTestId('active-layer')).toHaveTextContent('Z 2/5')
    fireEvent.click(chip('y', 1))
    expect(screen.getByTestId('active-layer')).toHaveTextContent('Y 2/5')
    expect(screen.getByTestId('queries')).toHaveTextContent('7')
  })

  it('질의 소리: 긁는 소리 → DIG_CHIME_MS 뒤 단면 소리(알뿌리 있음 match / 빈 단면 mismatch)', () => {
    render(<GameStrata storageKey={KEY} />)
    const g = createGame(DAILY_CONFIG, SEED)
    const n = sliceBulbs(sliceAt(g.voxels, g.size, 'z', 2))
    fireEvent.click(chip('z', 2))
    expect(names()).toEqual(['turn'])
    advance(DIG_CHIME_MS)
    expect(names()).toEqual(['turn', n > 0 ? 'match' : 'mismatch'])
    fireEvent.click(chip('z', 2)) // 다시: 넘기는 소리만
    expect(names().at(-1)).toBe('flip')
  })

  it('판 밑 글: 안 판 층은 질의 버튼, 판 층은 알뿌리 수', () => {
    render(<GameStrata storageKey={KEY} />)
    const g = createGame(DAILY_CONFIG, SEED)
    fireEvent.click(screen.getByRole('button', { name: /Dig this layer/ }))
    const n = sliceBulbs(sliceAt(g.voxels, g.size, 'z', 0))
    expect(screen.getByTestId('strata-slice-note')).toHaveTextContent(n > 0 ? `${n} bulb` : 'Empty slice')
    expect(screen.getByTestId('queries')).toHaveTextContent('7')
  })
})

describe('심기·제출 손맛', () => {
  it('같은 층에서 이어 심으면 tick 음이 오르고, 뽑으면 move, 층을 바꾸면 처음 음부터', () => {
    render(<GameStrata storageKey={KEY} />)
    fireEvent.click(cells()[0])
    fireEvent.click(cells()[1])
    fireEvent.click(cells()[2])
    const ticks = sound.play.mock.calls.filter((c) => c[0] === 'tick').map((c) => c[1].pitch)
    expect(ticks).toEqual([plantPitch(1), plantPitch(2), plantPitch(3)])
    expect(kinds().slice(0, 3)).toEqual(['planted', 'planted', 'planted'])
    fireEvent.click(cells()[2])
    expect(names().at(-1)).toBe('move')
    fireEvent.click(screen.getByRole('button', { name: 'Next layer' }))
    fireEvent.click(cells()[0])
    expect(sound.play.mock.calls.at(-1)).toEqual(['tick', { pitch: plantPitch(1) }])
  })

  it('빈 단면 위에 심으면 어긋남(conflict) 그림·mismatch 소리', () => {
    render(<GameStrata storageKey={KEY} />)
    const g = createGame(DAILY_CONFIG, SEED)
    fireEvent.click(chip('z', 0))
    const grid = sliceAt(g.voxels, g.size, 'z', 0).flat()
    const empty = grid.indexOf(false)
    fireEvent.click(cells()[empty])
    expect(cells()[empty]).toHaveAttribute('data-kind', 'conflict')
    expect(names().at(-1)).toBe('mismatch')
    const bulb = grid.indexOf(true)
    if (bulb >= 0) {
      fireEvent.click(cells()[bulb])
      expect(cells()[bulb]).toHaveAttribute('data-kind', 'match')
    }
  })

  it('틀린 제출: 흙 쿵(bump) + 새싹 수 = 겹침(iou)의 10분의 몇, 글은 일치 수·퍼센트', () => {
    render(<GameStrata storageKey={KEY} />)
    expect(screen.getByTestId('strata-sprouts')).toHaveAttribute('data-count', '0')
    expect(screen.getByTestId('submit-feedback')).toHaveTextContent('Sprouts = overlap')
    const g = createGame(DAILY_CONFIG, SEED)
    const z0 = sliceAt(g.voxels, g.size, 'z', 0).flat()
    // 정답 칸 하나라도 칠해 겹침이 0이 아닌 판(없으면 빈 추측)
    const i = z0.indexOf(true)
    if (i >= 0) fireEvent.click(cells()[i])
    fireEvent.click(screen.getByTestId('submit-guess'))
    expect(names().at(-1)).toBe('bump')
    let s: StrataState = g
    if (i >= 0) s = reduce(s, { type: 'toggleVoxel', x: i % g.size, y: Math.floor(i / g.size), z: 0 })
    s = reduce(s, { type: 'submit' })
    expect(screen.getByTestId('strata-sprouts')).toHaveAttribute('data-count', String(sproutCount(s.lastSubmit!.iou)))
    expect(screen.getByTestId('submit-feedback')).toHaveTextContent(`${s.lastSubmit!.matches}/${s.lastSubmit!.total} match`)
    expect(screen.getByTestId('submit-feedback')).not.toHaveTextContent('IoU')
  })
})

describe('끝 장면', () => {
  it('빈 층에서 포기하면 끝 장면은 알뿌리가 가장 많은 Z층으로 넘어가 숨은 단면을 보인다(점수는 엔진 그대로)', () => {
    render(<GameStrata storageKey={KEY} />)
    const g = createGame(DAILY_CONFIG, SEED)
    const counts = Array.from({ length: g.size }, (_, z) => sliceBulbs(sliceAt(g.voxels, g.size, 'z', z)))
    const emptyZ = counts.indexOf(0)
    for (let z = 0; z < Math.max(0, emptyZ); z++) fireEvent.click(screen.getByRole('button', { name: 'Next layer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Give Up' }))
    const bestZ = counts.indexOf(Math.max(...counts))
    const z = emptyZ >= 0 ? bestZ : 0
    expect(screen.getByTestId('active-layer')).toHaveTextContent(`Z ${z + 1}/5`)
    expect(kinds().filter((k) => k === 'missed')).toHaveLength(counts[z])
    expect(screen.getByTestId('strata-end-mark')).toHaveTextContent('The hidden shape')
    expect(screen.queryByTestId('game-over')).not.toBeInTheDocument()
    advance(RESULT_DELAY_MS + RESULT_ARM_MS)
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(Number(localStorage.getItem(KEY))).toBe(reduce(g, { type: 'giveUp' }).score)
  })
})

describe('한 번 연출은 한 번만(리뷰 반영)', () => {
  const lids = () => document.querySelectorAll('[data-testid=strata-soil] [data-lid]').length
  it('막 판 층 뚜껑은 FX_HOLD_MS.dig 뒤 사라지고, 다른 층에 갔다 와도 다시 돌지 않는다', () => {
    render(<GameStrata storageKey={KEY} />)
    fireEvent.click(chip('x', 2))
    expect(lids()).toBe(25)
    advance(FX_HOLD_MS.dig)
    expect(lids()).toBe(0)
    expect(animated()).toHaveLength(0)
    // 뚜껑이 다 걷히기 전에 넘겼다 돌아와도 처음부터 다시 돌지 않는다
    fireEvent.click(chip('y', 2))
    expect(lids()).toBe(25)
    fireEvent.click(screen.getByRole('button', { name: 'Next layer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Previous layer' }))
    expect(screen.getByTestId('active-layer')).toHaveTextContent('Y 3/5')
    expect(lids()).toBe(0)
    expect(animated()).toHaveLength(0)
  })

  it('옆 칸을 심어도 먼저 심은 칸 그림은 다시 마운트되지 않고, 심기 연출은 FX_HOLD_MS.plant 뒤 꺼진다', () => {
    render(<GameStrata storageKey={KEY} />)
    fireEvent.click(cells()[0])
    const first = cells()[0].firstElementChild
    expect(first).not.toBeNull()
    expect((first as HTMLElement).style.animation).toMatch(/st-plant/)
    fireEvent.click(cells()[1])
    expect(cells()[0].firstElementChild).toBe(first)
    expect((first as HTMLElement).style.animation).toBe('')
    advance(FX_HOLD_MS.plant)
    expect(animated()).toHaveLength(0)
    // 다른 층에 갔다 와도 마지막 심은 칸이 다시 내려앉지 않는다
    fireEvent.click(cells()[2])
    fireEvent.click(screen.getByRole('button', { name: 'Next layer' }))
    fireEvent.click(screen.getByRole('button', { name: 'Previous layer' }))
    expect(animated()).toHaveLength(0)
  })

  it('끝 장면 뚜껑·시듦은 끝난 순간 보던 층에서만 — 다른 층을 넘겨 봐도 다시 돌지 않는다', () => {
    render(<GameStrata storageKey={KEY} />)
    fireEvent.click(cells()[0])
    advance(FX_HOLD_MS.plant)
    fireEvent.click(screen.getByRole('button', { name: 'Give Up' }))
    expect(animated().length).toBeGreaterThan(0)
    advance(FX_HOLD_MS.end)
    expect(animated()).toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'View X layers' }))
    fireEvent.click(screen.getByRole('button', { name: 'View Z layers' }))
    expect(animated()).toHaveLength(0)
    expect(lids()).toBe(0)
  })
})

describe('움직임 줄이기·같은 판', () => {
  /** 질의 2 + 심기 3 + 틀린 제출 + 정답 다 심고 제출 → 점수·남은 수. */
  function playScript(): { score: number; queriesLeft: number; submitsLeft: number; best: string | null; animated: number } {
    const g = createGame(DAILY_CONFIG, SEED)
    let anim = 0
    fireEvent.click(chip('z', 1))
    fireEvent.click(chip('x', 3))
    anim += animated().length
    fireEvent.click(screen.getByRole('button', { name: 'View Z layers' }))
    fireEvent.click(cells()[0])
    fireEvent.click(cells()[6])
    fireEvent.click(cells()[12])
    anim += animated().length
    fireEvent.click(screen.getByTestId('submit-guess'))
    anim += animated().length
    // 정답대로: 지금 층부터 Z0으로 되돌아가 층마다 맞춘다
    while (screen.getByTestId('active-layer').textContent !== 'Z 1/5') fireEvent.click(screen.getByRole('button', { name: 'Previous layer' }))
    for (let z = 0; z < g.size; z++) {
      const want = sliceAt(g.voxels, g.size, 'z', z).flat()
      cells().forEach((c, i) => {
        if ((c.getAttribute('aria-pressed') === 'true') !== want[i]) fireEvent.click(c)
      })
      if (z < g.size - 1) fireEvent.click(screen.getByRole('button', { name: 'Next layer' }))
    }
    fireEvent.click(screen.getByTestId('submit-guess'))
    anim += animated().length
    advance(RESULT_DELAY_MS + RESULT_ARM_MS)
    return {
      score: Number(screen.getByTestId('you-win').textContent!.match(/Score\s*(\d+)/)![1]),
      queriesLeft: Number(screen.getByTestId('queries').textContent),
      submitsLeft: Number(screen.getByTestId('submit-guess').textContent!.match(/\((\d+) left\)/)![1]),
      best: localStorage.getItem(KEY),
      animated: anim,
    }
  }

  it('같은 입력이면 엔진 그대로의 점수, 움직임 줄이기 켜고 꺼도 같다 — 줄이기면 연출 0', () => {
    // 엔진만으로 같은 순서(화면 넘기기는 점수와 무관)
    const g = createGame(DAILY_CONFIG, SEED)
    const actions: StrataAction[] = [
      { type: 'query', axis: 'z', index: 1 },
      { type: 'query', axis: 'x', index: 3 },
      { type: 'submit' },
    ]
    let s = actions.reduce(reduce, g)
    // 심은 3칸은 정답 칠하기에서 맞춰지므로 최종 추측 = 정답
    s = { ...s, guess: s.voxels.slice() }
    s = reduce(s, { type: 'submit' })

    setReduced(false)
    const a = render(<GameStrata storageKey={KEY} />)
    const on = playScript()
    a.unmount()
    localStorage.clear()
    setReduced(true)
    render(<GameStrata storageKey={KEY} />)
    const off = playScript()

    expect(on.animated).toBeGreaterThan(0)
    expect(off.animated).toBe(0)
    expect({ ...on, animated: 0 }).toEqual({ ...off, animated: 0 })
    expect(on.score).toBe(s.score)
    expect(on.queriesLeft).toBe(s.queriesLeft)
    expect(on.submitsLeft).toBe(s.submitsLeft)
    expect(on.best).toBe(String(s.score))
  })

  it('로드 때 추측 칸이 포커스를 가져가지 않는다(예전: 첫 칸 고리가 로드부터 보였다), 화살표로는 옮겨 간다', () => {
    render(<GameStrata storageKey={KEY} />)
    expect(document.activeElement?.getAttribute('data-testid')).not.toBe('guess-cell')
    fireEvent.click(chip('z', 0))
    expect(document.activeElement?.getAttribute('data-testid')).not.toBe('guess-cell')
    const grid = cells()[0].parentElement!
    fireEvent.keyDown(grid, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(cells()[1])
  })
})
