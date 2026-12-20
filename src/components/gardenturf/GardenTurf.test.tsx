import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyMove, cellSides, initialState, result, type Player, type Side, type TurfMove, type TurfState } from '@/lib/games/gardenturf/engine'
import type * as AI from '@/lib/games/gardenturf/ai'
import { GOAL_BOARD, decodeBoard } from '@/lib/games/gardenturf/demoBoards'
import { B, N, cellCx, cellCy, faceSrc, sideMid } from './TurfBoard'

const sendHit = vi.hoisted(() => vi.fn())
vi.mock('@/lib/hit', () => ({ sendHit }))

// 컴퓨터 수: 미리 뽑아 둔 판의 다음 수를 그대로 돌려준다(쉬움 AI를 시드로 돌린 판 — 결과를 고를 수 있게).
const cpuQueue = vi.hoisted(() => ({ moves: [] as TurfMove[] }))
vi.mock('@/lib/games/gardenturf/ai', async (orig) => ({
  ...(await orig<typeof AI>()),
  chooseMove: () => cpuQueue.moves.shift() ?? null,
}))

const { GardenTurf, CPU_DELAY_MS } = await import('./GardenTurf')
const { chooseMove, mulberry32 } = await vi.importActual<typeof AI>('@/lib/games/gardenturf/ai')

/** 쉬움 AI 대 쉬움 AI(시드 1~200)로 끝까지 둔 판 중 결과가 want인 가장 짧은 판의 수 목록(화면으로 두는 수를 줄여 테스트를 가볍게). */
const scriptCache = new Map<Player | null, TurfMove[]>()
function scriptedGame(want: Player | null): TurfMove[] {
  const hit = scriptCache.get(want)
  if (hit) return hit
  let best: TurfMove[] | null = null
  for (let seed = 1; seed <= 200; seed++) {
    const rng = mulberry32(seed)
    let s: TurfState = initialState()
    const moves: TurfMove[] = []
    while (!result(s).over && moves.length < 300) {
      const m = chooseMove(s, 'easy', { rng })!
      moves.push(m)
      s = applyMove(s, m)
    }
    if (result(s).over && result(s).winner === want && (!best || moves.length < best.length)) best = moves
  }
  if (!best) throw new Error(`no scripted game for ${want}`)
  scriptCache.set(want, best)
  return best
}

const board = () => screen.getByRole('img', { name: 'Garden Turf board' })
const tap = (x: number, y: number) => {
  const el = board()
  fireEvent.pointerDown(el, { clientX: x, clientY: y, pointerId: 1 })
  fireEvent.pointerUp(el, { clientX: x, clientY: y, pointerId: 1 })
}

/** 화면 조작으로 한 수: 말 탭 → 칸 탭(제자리면 말 다시) → 그 칸의 울타리 변 손잡이 탭. */
function playMove(s: TurfState, m: TurfMove) {
  const from = s.pieces[m.piece]
  tap(cellCx(from), cellCy(from))
  tap(cellCx(m.to), cellCy(m.to))
  const side = cellSides(N, m.to).indexOf(m.fence) as Side
  const [x, y] = sideMid(m.to, side)
  tap(x, y)
}

const events = () => sendHit.mock.calls.map((c) => `${c[0]}:${c[1]}`)

/** 2인전: 모든 수를 화면으로 둔다. */
function playDuo(moves: TurfMove[]) {
  let s = initialState()
  for (const m of moves) {
    playMove(s, m)
    s = applyMove(s, m)
  }
}

/** 컴퓨터전: 사람(말랑이) 수는 화면으로, 컴퓨터 수는 대기열 + 타이머. */
function playCpu(moves: TurfMove[]) {
  let s = initialState()
  for (const m of moves) {
    if (s.turn === 0) playMove(s, m)
    else {
      cpuQueue.moves.push(m)
      act(() => {
        vi.advanceTimersByTime(CPU_DELAY_MS + 10)
      })
    }
    s = applyMove(s, m)
  }
}

let setItem: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  sendHit.mockClear()
  cpuQueue.moves = []
  localStorage.clear()
  setItem = vi.spyOn(Storage.prototype, 'setItem')
  vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: B, height: B, right: B, bottom: B, x: 0, y: 0, toJSON: () => ({}) } as DOMRect)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

// 라벨·중복 규칙은 useTurfEvents.test(가볍다)가 다 본다. 여기는 실제 화면 조작으로 배선만 확인한다 — 끝까지 두는 판은 1판.
describe('Garden Turf 결과 이벤트 배선(#343, D-1203-06) — sendHit 직접, 저장 키 0', () => {
  it('오답 검사: 2인전 끝까지 → turf_start·finish·turf_2p_first_win 각 1회, Copy 실패 0·성공 1회(여러 번 눌러도), Again 첫 수에 다시 turf_start, 저장 쓰기 0', async () => {
    const writeText = vi.fn().mockRejectedValueOnce(new Error('denied')).mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    // StrictMode 이중 effect는 useTurfEvents.test가 본다(여기서 감싸면 판 렌더가 두 배라 느리다).
    const ui = <GardenTurf />
    const { rerender } = render(ui)
    fireEvent.click(screen.getByRole('button', { name: /2 players/ }))
    playDuo(scriptedGame(0))
    // 카드 770: 결과 머리는 판의 승패 연출 뒤에 뜬다(지연·취소는 GardenTurf.feel.test). 결과 이벤트는 끝난 수에서 바로.
    expect((await screen.findByTestId('gt-result', undefined, { timeout: 4000 })).textContent).toBe('Mallang wins!')
    rerender(ui)
    expect(events()).toEqual(['garden-turf:turf_start', 'garden-turf:finish', 'garden-turf:turf_2p_first_win'])
    sendHit.mockClear()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy' }))
    })
    expect(events()).toEqual([])
    for (let i = 0; i < 2; i++) {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /^Cop(y|ied)$/ }))
      })
    }
    expect(writeText).toHaveBeenCalledTimes(3)
    // #344 오답 검사: 복사 = 화면의 공유 한 줄 그대로 + 공개 주소 /garden-turf?ref=share-copy(경로가 다르거나 ref가 entryTag로 안 읽히면 실패)
    const { entryTag } = await vi.importActual<typeof import('@/lib/hit')>('@/lib/hit')
    const shown = screen.getByTestId('gt-share').textContent
    expect(shown).toMatch(/^Garden Turf · Mallang \d+–\d+ Tori$/)
    expect(writeText.mock.calls[1][0]).toBe(`${shown}\nhttps://quickminigames.site/garden-turf?ref=share-copy`)
    const copied = new URL(writeText.mock.calls[1][0].split('\n').at(-1))
    expect(copied.pathname).toBe('/garden-turf')
    expect(entryTag(copied.search)).toBe('share-copy')
    expect(events()).toEqual(['garden-turf:share_copy'])
    fireEvent.click(screen.getByRole('button', { name: 'Again' }))
    playMove(initialState(), scriptedGame(0)[0])
    expect(events()).toEqual(['garden-turf:share_copy', 'garden-turf:turf_start'])
    expect(setItem).not.toHaveBeenCalled()
  })

  it('오답 검사: 컴퓨터전 Normal — 첫 수 turf_start 1회, Undo 뒤 다시 둬도 1회, 수 없이 Restart는 0', () => {
    vi.useFakeTimers()
    render(<GardenTurf />)
    fireEvent.click(screen.getByRole('radio', { name: 'Normal' }))
    fireEvent.click(screen.getByRole('button', { name: 'Play the computer' }))
    fireEvent.click(screen.getByRole('button', { name: /Restart/ }))
    expect(events()).toEqual([])
    const [m1, m2] = scriptedGame(0)
    playCpu([m1, m2])
    fireEvent.click(screen.getByRole('button', { name: /Undo/ }))
    expect(screen.getByTestId('gt-play').getAttribute('data-ply')).toBe('0')
    playCpu([m1, m2])
    expect(events()).toEqual(['garden-turf:turf_start'])
    fireEvent.click(screen.getByRole('button', { name: /Restart/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Restart' }))
    playCpu([m1])
    expect(events()).toEqual(['garden-turf:turf_start', 'garden-turf:turf_start'])
    expect(setItem).not.toHaveBeenCalled()
  })

  it('내부 확인용(/tools/garden-turf, internal)은 이벤트 0 — 공개 판 수에 섞지 않는다', () => {
    render(<GardenTurf internal />)
    fireEvent.click(screen.getByRole('button', { name: /2 players/ }))
    playMove(initialState(), scriptedGame(0)[0])
    expect(screen.getByTestId('gt-play').getAttribute('data-ply')).toBe('1')
    expect(sendHit).not.toHaveBeenCalled()
  })
})

describe('첫 수 안내의 예시 판 표정(#748)', () => {
  it('이긴 편이 웃고 진 편이 운다 — 예시 판의 실제 결과(result)를 따른다', () => {
    const { winner } = result(decodeBoard(GOAL_BOARD))
    expect(winner).not.toBeNull()
    const w = winner as Player
    const l = (1 - w) as Player
    render(<GardenTurf />)
    fireEvent.click(screen.getByRole('button', { name: /2 players/ }))
    const allFaces = new Set(([0, 1] as const).flatMap((p) => (['idle', 'happy', 'sad', 'think'] as const).map((f) => faceSrc(p, f))))
    const faces = Array.from(screen.getByTestId('gt-goal').querySelectorAll('image'))
      .map((el) => el.getAttribute('href'))
      .filter((h): h is string => h !== null && allFaces.has(h))
    expect(faces).toHaveLength(4) // 편마다 말 2개
    expect(faces.filter((f) => f === faceSrc(w, 'happy'))).toHaveLength(2)
    expect(faces.filter((f) => f === faceSrc(l, 'sad'))).toHaveLength(2)
  })
})
