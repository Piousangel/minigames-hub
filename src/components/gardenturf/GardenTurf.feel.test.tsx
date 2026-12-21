import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyMove, cellSides, initialState, isOver, result, type Player, type Side, type TurfMove, type TurfState } from '@/lib/games/gardenturf/engine'
import { chooseMove, mulberry32, type Difficulty } from '@/lib/games/gardenturf/ai'
import { B, C, F, N, TurfBoard, cellCx, cellCy, faceSrc, sideMid, type TurfView } from './TurfBoard'
import { FEEL, finalePlan, moveTimes, outcomeOf, sealedCells, stackSeals, type SealLayer } from './turfFeel'

// 카드 770 — 실제 컴포넌트·실제 AI로 '그럴듯하지만 틀린 결과'를 떨어뜨린다:
// ① 끝나는 순간 판 SVG를 새로 만들어 말·꽃 그림이 한 프레임 빔(진단: GardenTurf.tsx 끝 분기가 다른 트리를 돌려줌)
// ② 결과 머리가 마지막 수와 같은 순간에 떠 연출을 덮음 / 지연 중 Restart·Menu 뒤에 예약된 결과·소리가 새 화면에 남음
// ③ 연출이 엔진을 늦추거나 바꿈(말 자리·턴 수·컴퓨터가 두는 시각) ④ 연출이 Math.random을 써서 같은 시드의 컴퓨터 수 열이 바뀜
// ⑤ 소리·진동 0, 음소거 무시 ⑥ 움직임 줄이기인데 움직임이 돌거나, 반대로 결과(땅·숫자)까지 사라짐.

const snd = vi.hoisted(() => {
  const st = { muted: false, warms: 0, warmArgs: [] as unknown[], calls: [] as { sfx: string; pitch?: number; t: number }[] }
  return {
    st,
    // 같은 함수를 돌려준다(실제 훅의 useCallback처럼) — 렌더마다 바뀌면 컴퓨터 차례 effect가 다시 걸린다
    play: (sfx: string, o?: { pitch?: number }) => {
      if (!st.muted) st.calls.push({ sfx, pitch: o?.pitch, t: Date.now() })
    },
    warm: (o?: unknown) => {
      st.warms++
      st.warmArgs.push(o)
    },
    toggleMuted: () => {
      st.muted = !st.muted
    },
  }
})
vi.mock('@/lib/sound/useGameSound', () => ({ useGameSound: () => ({ muted: snd.st.muted, toggleMuted: snd.toggleMuted, play: snd.play, warm: snd.warm }) }))

const { GardenTurf, CPU_DELAY_MS } = await import('./GardenTurf')

const vibrate = vi.fn()
const realMatchMedia = window.matchMedia
const setReduced = (reduce: boolean) => {
  window.matchMedia = (query: string) =>
    ({ matches: reduce && query.includes('reduce'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as MediaQueryList
}
beforeEach(() => {
  snd.st.muted = false
  snd.st.warms = 0
  snd.st.warmArgs = []
  snd.st.calls = []
  vibrate.mockClear()
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true })
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] })
  vi.setSystemTime(new Date('2026-12-18T12:00:00Z'))
  setReduced(false)
  vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: B, height: B, right: B, bottom: B, x: 0, y: 0, toJSON: () => ({}) } as DOMRect)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  window.matchMedia = realMatchMedia
})

const board = () => screen.getByRole('img', { name: 'Garden Turf board' })
const play = () => screen.getByTestId('gt-play')
const tick = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })
const tap = (x: number, y: number) => {
  const el = board()
  fireEvent.pointerDown(el, { clientX: x, clientY: y, pointerId: 1 })
  fireEvent.pointerUp(el, { clientX: x, clientY: y, pointerId: 1 })
}
/** 화면 조작으로 한 수: 말 탭 → 칸 탭(제자리면 말 다시) → 울타리 변 손잡이 탭. */
function playMove(s: TurfState, m: TurfMove, stop: 'dest' | 'all' = 'all') {
  const from = s.pieces[m.piece]
  tap(cellCx(from), cellCy(from))
  tap(cellCx(m.to), cellCy(m.to))
  if (stop === 'dest') return
  const side = cellSides(N, m.to).indexOf(m.fence) as Side
  const [x, y] = sideMid(m.to, side)
  tap(x, y)
}
/** 판 DOM에서 읽은 말 자리·울타리(누가 세웠나까지) — 엔진 상태와 그대로 비교한다. */
function readBoard() {
  const el = board()
  const pieces = Array.from(el.querySelectorAll('[data-piece]')).map((g) => Number(g.getAttribute('data-cell')))
  const fences = Array.from(el.querySelectorAll('[data-fence]'))
    .map((g) => `${g.getAttribute('data-fence')}:${g.getAttribute('data-by')}`)
    .sort()
  return { pieces, fences }
}
const engineFences = (s: TurfState) =>
  Array.from(s.fences)
    .map((by, e) => (by === -1 ? null : `${e}:${by}`))
    .filter((x): x is string => x !== null)
    .sort()
const motionClasses = () => Array.from(board().querySelectorAll('[class*="gtx-"]')).map((e) => e.getAttribute('class'))
const sounds = () => snd.st.calls.map((c) => c.sfx)

/** 쉬움 대 쉬움(시드 1~40) 중 결과가 want인 가장 짧은 2인 판. */
const duoCache = new Map<string, TurfMove[]>()
function duoGame(want: Player): TurfMove[] {
  const hit = duoCache.get(String(want))
  if (hit) return hit
  let best: TurfMove[] | null = null
  for (let seed = 1; seed <= 40; seed++) {
    const rng = mulberry32(seed)
    let s = initialState()
    const ms: TurfMove[] = []
    while (!isOver(s) && ms.length < 200) {
      const m = chooseMove(s, 'easy', { rng })!
      ms.push(m)
      s = applyMove(s, m)
    }
    if (result(s).winner === want && (!best || ms.length < best.length)) best = ms
  }
  duoCache.set(String(want), best!)
  return best!
}
/** 2인전 화면으로 moves를 둔다(마지막 수 직전까지만이면 upto = moves.length - 1). 둔 뒤 상태를 돌려준다. */
function playDuo(moves: TurfMove[], upto = moves.length): TurfState {
  let s = initialState()
  for (const m of moves.slice(0, upto)) {
    playMove(s, m)
    s = applyMove(s, m)
    tick(400) // 연출 시간표를 흘려 보낸다(엔진은 이미 바뀜)
  }
  return s
}

describe('끝나는 순간 판 깜빡임(카드 770) — 원인: 끝 분기가 다른 트리를 돌려줘 판 SVG가 새로 만들어짐', () => {
  it('마지막 수 전후·결과 머리가 뜬 뒤에도 판 SVG와 말·꽃 <image> 요소가 같은 요소다(새로 만들면 그림을 다시 읽는 동안 빈 칸)', () => {
    render(<GardenTurf />)
    fireEvent.click(screen.getByRole('button', { name: /2 players/ }))
    const moves = duoGame(0)
    const before = playDuo(moves, moves.length - 1)
    const svg = board()
    const imgs = Array.from(svg.querySelectorAll('[data-piece] image, [data-flower] image'))
    expect(imgs.length).toBe(14 + 9) // 말 얼굴 묶음(말랑 3·토리 4 × 2) + 꽃 9
    playMove(before, moves.at(-1)!)
    expect(play().getAttribute('data-phase')).toBe('over')
    expect(board()).toBe(svg)
    expect(imgs.filter((i) => !i.isConnected)).toEqual([])
    tick(FEEL.sheetMaxMs + 50)
    expect(screen.getByTestId('gt-result')).toBeInTheDocument()
    expect(board()).toBe(svg)
    expect(imgs.filter((i) => !i.isConnected)).toEqual([])
    // 표정은 그림을 바꾸지 않고 묶음 안에서 보이는 얼굴만 바꾼다: 이긴 말랑 웃음, 진 토리 울상
    for (const g of Array.from(svg.querySelectorAll('[data-piece]'))) {
      const owner = Number(g.getAttribute('data-owner')) as Player
      const shown = Array.from(g.querySelectorAll('image')).filter((i) => i.getAttribute('opacity') === '1')
      expect(shown.map((i) => i.getAttribute('href'))).toEqual([faceSrc(owner, owner === 0 ? 'happy' : 'sad')])
    }
  })
})

describe('결과 머리 지연·취소(카드 770)', () => {
  it('마지막 수 뒤 연출 동안은 결과 머리 없음(끝 안내·점수 그대로, Undo 꺼짐) → finale.sheetAt(≥600ms)에 뜬다', () => {
    render(<GardenTurf />)
    fireEvent.click(screen.getByRole('button', { name: /2 players/ }))
    const moves = duoGame(1)
    const before = playDuo(moves, moves.length - 1)
    const last = applyMove(before, moves.at(-1)!)
    const plan = finalePlan(last, outcomeOf(false, result(last).winner), FEEL.sealLeadMs, false, sealedCells(before))
    expect(plan.sheetAt).toBeGreaterThanOrEqual(600)
    playMove(before, moves.at(-1)!)
    const t = Date.now()
    expect(screen.queryByTestId('gt-result')).toBeNull()
    expect(play().hasAttribute('data-result')).toBe(false)
    expect(screen.getByTestId('gt-guide').textContent).toMatch(/Fenced apart/)
    expect(screen.getByRole('button', { name: /Undo/ })).toBeDisabled()
    // 판 끝 연출: 이긴 편(토리) 땅이 피고, 꽃잎, 이긴 편 점프·진 편 시무룩
    expect(board().querySelectorAll('.gtx-bloom, .gtx-pulse').length).toBeGreaterThan(0)
    expect(board().querySelectorAll('[data-fx="petals"]').length).toBe(1)
    expect(board().querySelectorAll('[data-mood="cheer"]').length).toBe(2)
    expect(board().querySelectorAll('[data-mood="sulk"]').length).toBe(2)
    tick(plan.sheetAt - 1)
    expect(screen.queryByTestId('gt-result')).toBeNull()
    tick(1)
    expect(Date.now() - t).toBe(plan.sheetAt)
    expect(screen.getByTestId('gt-result').textContent).toBe('Tori wins!')
    expect(screen.getByRole('region', { name: 'Result' }).getAttribute('data-outcome')).toBe('win')
    expect(sounds().filter((x) => x === 'win')).toHaveLength(1)
  })

  it('지연 중 Restart = 확인 없이 바로 새 판, 예약된 결과 머리·승리 소리는 오지 않는다', () => {
    render(<GardenTurf />)
    fireEvent.click(screen.getByRole('button', { name: /2 players/ }))
    const moves = duoGame(0)
    const before = playDuo(moves, moves.length - 1)
    playMove(before, moves.at(-1)!)
    tick(200)
    const n = snd.st.calls.length
    fireEvent.click(screen.getByRole('button', { name: '↺ Restart' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(play().getAttribute('data-ply')).toBe('0')
    tick(3000)
    expect(screen.queryByTestId('gt-result')).toBeNull()
    expect(snd.st.calls.slice(n).map((c) => c.sfx)).toEqual([])
    // 새 판은 그대로 둘 수 있다
    playMove(initialState(), moves[0])
    expect(play().getAttribute('data-ply')).toBe('1')
  })

  it('지연 중 Menu = 바로 모드 선택, 그 뒤 결과 머리가 뜨지 않는다', () => {
    render(<GardenTurf />)
    fireEvent.click(screen.getByRole('button', { name: /2 players/ }))
    const moves = duoGame(0)
    const before = playDuo(moves, moves.length - 1)
    playMove(before, moves.at(-1)!)
    tick(100)
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }))
    expect(screen.getByTestId('gt-menu')).toBeInTheDocument()
    tick(3000)
    expect(screen.queryByTestId('gt-result')).toBeNull()
    expect(screen.getByTestId('gt-menu')).toBeInTheDocument()
  })
})

/** 컴퓨터전 한 판을 화면으로 두며 매 수 엔진 단독 계산과 대조한다. 사람 수는 Math.random과 다른 난수(humanSeed)로 고른다. */
function playCpuChecked(level: Difficulty, seed: number, humanSeed: number, humanLevel: Difficulty, maxPly = 400) {
  let uiCalls = 0
  const uiRng = mulberry32(seed)
  vi.spyOn(Math, 'random').mockImplementation(() => {
    uiCalls++
    return uiRng()
  })
  let simCalls = 0
  const simBase = mulberry32(seed)
  const simRng = () => {
    simCalls++
    return simBase()
  }
  const humanRng = mulberry32(humanSeed)
  render(<GardenTurf />)
  if (level === 'normal') fireEvent.click(screen.getByRole('radio', { name: 'Normal' }))
  fireEvent.click(screen.getByRole('button', { name: 'Play the computer' }))
  let s = initialState()
  const cpuMoves: TurfMove[] = []
  while (!isOver(s) && s.ply < maxPly) {
    if (s.turn === 0) {
      const m = chooseMove(s, humanLevel, { rng: humanRng })!
      playMove(s, m)
      s = applyMove(s, m)
      expect(Number(play().getAttribute('data-ply'))).toBe(s.ply) // 엔진은 탭 순간 바뀐다(연출을 기다리지 않는다)
      continue
    }
    const want = chooseMove(s, level, { rng: simRng })!
    cpuMoves.push(want)
    // 컴퓨터가 두는 시각은 예전 그대로(CPU_DELAY_MS) — 연출은 둔 뒤에 얹힌다
    tick(CPU_DELAY_MS - 1)
    expect(Number(play().getAttribute('data-ply'))).toBe(s.ply)
    tick(1)
    s = applyMove(s, want)
    expect(Number(play().getAttribute('data-ply'))).toBe(s.ply)
    expect(readBoard()).toEqual({ pieces: [...s.pieces], fences: engineFences(s) })
    tick(800) // 예고·뛰기·울타리·물결 소리 시간표를 흘려 보낸다
  }
  expect(uiCalls).toBe(simCalls)
  return { s, cpuMoves }
}

describe('컴퓨터 수 열 불변(카드 770) — 같은 시드면 연출이 있어도 엔진 단독과 같은 수', () => {
  it('쉬움: 화면의 컴퓨터 수·판 = 엔진 단독 계산, Math.random 호출 수도 같다(연출이 난수를 쓰지 않음)', () => {
    const { s, cpuMoves } = playCpuChecked('easy', 7, 101, 'normal')
    expect(cpuMoves.length).toBeGreaterThan(5)
    expect(isOver(s)).toBe(true)
  })
  it('보통: 처음 12수까지 같은 대조', () => {
    const { cpuMoves } = playCpuChecked('normal', 3, 202, 'easy', 12)
    expect(cpuMoves.length).toBe(6)
  })
})

describe('연출과 엔진 분리·소리·진동(카드 770)', () => {
  it('소리 장치: 모드 고르기 화면의 쉬는 틈에 만들어 멈춰 두고(resume: false — 링크로 들어와도 첫 누름 전 오디오 0), 모드 버튼의 warm()이 깨운다', () => {
    render(<GardenTurf />)
    expect(snd.st.warmArgs).toEqual([])
    tick(200)
    expect(snd.st.warmArgs).toEqual([{ resume: false }])
    fireEvent.click(screen.getByRole('button', { name: /2 players/ }))
    expect(snd.st.warmArgs).toEqual([{ resume: false }, undefined])
    expect(snd.st.calls).toEqual([]) // 소리는 없다
  })
  it('사람 수: 칸 탭 = 말이 바로 그 칸(뛰기는 그림만), 울타리 탭 = 울타리·턴 바로. 소리 flip → merge → move(착지) → flag, 진동 10·15', () => {
    render(<GardenTurf />)
    fireEvent.click(screen.getByRole('button', { name: /2 players/ }))
    expect(snd.st.warms).toBe(1) // 모드 버튼에서 소리 장치를 미리 만든다
    const s = initialState()
    const m: TurfMove = { piece: 0, to: s.pieces[0] + 2, fence: cellSides(N, s.pieces[0] + 2)[2]! }
    playMove(s, m, 'dest')
    const piece = board().querySelector('[data-piece="0"]')!
    expect(piece.getAttribute('data-cell')).toBe(String(m.to))
    const mover = piece.querySelector('.gtx-move') as SVGGElement
    expect(mover.style.getPropertyValue('--hx')).toBe(`${-2 * C}px`)
    expect(mover.style.getPropertyValue('--lead')).toBe('0ms')
    expect(sounds()).toEqual(['flip', 'merge'])
    tick(FEEL.squashMs + FEEL.hopMaxMs)
    expect(sounds()).toEqual(['flip', 'merge', 'move'])
    const [x, y] = sideMid(m.to, 2)
    tap(x, y)
    expect(play().getAttribute('data-ply')).toBe('1')
    expect(board().querySelector(`[data-fence="${m.fence}"]`)?.getAttribute('class')).toBe('gtx-grow-h')
    expect(sounds().at(-1)).toBe('flag')
    expect(vibrate.mock.calls.map((c) => c[0])).toEqual([10, 15])
  })

  it('컴퓨터 수: 둔 순간 판·말 자리는 엔진 값, 그림은 150ms 예고(노란 고리·들어 올림) 뒤 뛰고 내려앉는 순간 울타리가 자란다. 소리는 한 단계 낮게', () => {
    let calls = 0
    const rng = mulberry32(5)
    vi.spyOn(Math, 'random').mockImplementation(() => (calls++, rng()))
    render(<GardenTurf />)
    fireEvent.click(screen.getByRole('button', { name: 'Play the computer' }))
    const s0 = initialState()
    const m: TurfMove = { piece: 0, to: s0.pieces[0] + N, fence: cellSides(N, s0.pieces[0] + N)[2]! }
    playMove(s0, m)
    const s1 = applyMove(s0, m)
    tick(CPU_DELAY_MS)
    const s2 = readBoard()
    expect(play().getAttribute('data-ply')).toBe('2')
    const moved = [2, 3].find((i) => s2.pieces[i] !== s1.pieces[i]) ?? 2
    const from = s1.pieces[moved]
    const to = s2.pieces[moved]
    const t = moveTimes(N, from, to, 'cpu', false)
    const mover = board().querySelector(`[data-piece="${moved}"] .gtx-move`) as SVGGElement
    expect(mover.style.getPropertyValue('--lead')).toBe(`${FEEL.cueMs}ms`)
    expect(board().querySelector(`[data-piece="${moved}"] .gtx-cue`)).not.toBeNull()
    expect(board().querySelectorAll('[data-fx="cue"]')).toHaveLength(1)
    const fresh = board().querySelector('[data-fresh]') as SVGGElement
    expect(fresh.style.getPropertyValue('--d')).toBe(`${t.fenceAt}ms`)
    const at = Date.now()
    tick(1000)
    const cpu = snd.st.calls.filter((c) => c.t >= at)
    expect(cpu.slice(0, 4).map((c) => [c.sfx, c.pitch, c.t - at])).toEqual([
      ['flip', undefined, 0],
      ['merge', 0.6, t.hopAt],
      ['move', undefined, t.landAt],
      ['flag', 0.72, t.fenceAt],
    ])
    // Math.random 호출 = 엔진 단독으로 같은 수를 고를 때 쓰는 만큼(연출은 0)
    let want = 0
    const sim = mulberry32(5)
    chooseMove(s1, 'easy', { rng: () => (want++, sim()) })
    expect(calls).toBe(want)
  })

  it('음소거(공용 minigames:muted)면 소리·진동 모두 0', () => {
    snd.st.muted = true
    render(<GardenTurf />)
    fireEvent.click(screen.getByRole('button', { name: /2 players/ }))
    playMove(initialState(), duoGame(0)[0])
    tick(1000)
    expect(snd.st.calls).toEqual([])
    expect(vibrate).not.toHaveBeenCalled()
    expect(screen.getByTestId('gt-sound').getAttribute('aria-label')).toBe('Turn sound on')
  })
})

describe('움직임 줄이기(카드 770) — 큰 움직임만 빼고 정보는 그대로', () => {
  it('뛰기·자라기·물결·꽃잎·점프 클래스 0, 결과는 마지막 수에서 바로, 땅 칸 수 = 엔진 넓이, 승패 소리는 그대로', () => {
    setReduced(true)
    render(<GardenTurf />)
    fireEvent.click(screen.getByRole('button', { name: /2 players/ }))
    const moves = duoGame(0)
    let s = initialState()
    for (const [i, m] of moves.entries()) {
      playMove(s, m, 'dest')
      expect(motionClasses()).toEqual([])
      const side = cellSides(N, m.to).indexOf(m.fence) as Side
      const [x, y] = sideMid(m.to, side)
      tap(x, y)
      s = applyMove(s, m)
      if (i % 5 === 0 || i === moves.length - 1) expect(motionClasses()).toEqual([])
    }
    expect(screen.getByTestId('gt-result').textContent).toBe('Mallang wins!')
    const r = result(s)
    expect(board().querySelectorAll('[data-turf="0"]')).toHaveLength(r.tiles[0])
    expect(board().querySelectorAll('[data-turf="1"]')).toHaveLength(r.tiles[1])
    expect(board().querySelectorAll('[data-fx="petals"]')).toHaveLength(0)
    expect(sounds()).toContain('win')
  })

  it('컴퓨터에 지면: 시든 땅·흐림은 정보라 남고(움직임 없이), 결과 머리는 짐 색', () => {
    setReduced(true)
    vi.spyOn(Math, 'random').mockImplementation(mulberry32(9))
    render(<GardenTurf />)
    fireEvent.click(screen.getByRole('radio', { name: 'Normal' }))
    fireEvent.click(screen.getByRole('button', { name: 'Play the computer' }))
    // 사람은 일부러 약하게: 늘 첫 합법 수(제자리 위주) — 보통 AI에 진다
    let s = initialState()
    const rng = mulberry32(9)
    while (!isOver(s)) {
      if (s.turn === 0) {
        const m = chooseMove(s, 'easy', { rng: () => 0.01 })!
        playMove(s, m)
        s = applyMove(s, m)
      } else {
        s = applyMove(s, chooseMove(s, 'normal', { rng })!)
        tick(CPU_DELAY_MS)
      }
    }
    expect(result(s).winner).toBe(1)
    expect(screen.getByRole('region', { name: 'Result' }).getAttribute('data-outcome')).toBe('lose')
    expect(board().querySelectorAll('[data-fx="dim"]')).toHaveLength(1)
    expect(board().querySelectorAll('[data-fx="wilt"]')).toHaveLength(result(s).tiles[0] > 0 ? 1 : 0)
    expect(motionClasses()).toEqual([])
    expect(sounds()).toContain('lose')
  })
})

describe('새 땅 물결·+N 겹(카드 770) — 다음 수가 땅을 얻어도 앞 수의 연출이 잘리지 않는다', () => {
  // 컴퓨터는 450ms 뒤에 응수한다 — 내 물결(칸마다 25ms)·'+N'(1초 넘게)이 도는 중에 컴퓨터도 땅을 닫으면 내 것이 끊겼다(리뷰 지적).
  const turf: (Player | null)[] = Array.from({ length: N * N }, (_, c) => (c < 2 ? 0 : c >= N * N - 2 ? 1 : null))
  const layer = (key: number, owner: Player, cells: number[]): SealLayer => ({
    key,
    at: new Map(cells.map((c, i) => [c, FEEL.sealLeadMs + i * FEEL.waveStepMs])),
    gains: [{ cell: cells[0], n: 1, owner, at: 300 }],
  })
  const view = (seal: SealLayer[]): TurfView => ({ s: initialState(), turf, fx: { calm: false, seal } })
  const rectOf = (c: number) => [...document.querySelectorAll('rect[data-turf]')].find((r) => Number(r.getAttribute('x')) === F + (c % N) * C + 2 && Number(r.getAttribute('y')) === F + Math.floor(c / N) * C + 2)!
  const gains = () => [...document.querySelectorAll('[data-fx="gain"]')]

  it('내 겹 위에 컴퓨터 겹이 얹혀도 내 칸·+N은 같은 요소·같은 class·같은 시각, 두 수 전 겹만 내린다', () => {
    const mine = layer(1, 0, [0, 1])
    const { rerender } = render(<TurfBoard view={view([mine])} label="Garden Turf board" />)
    const myCell = rectOf(1)
    const myGain = gains()[0]
    expect(myCell.getAttribute('class')).toBe('gtx-seal')
    expect((myCell as SVGElement).style.getPropertyValue('--d')).toBe(`${FEEL.sealLeadMs + FEEL.waveStepMs}ms`)

    const cpu = layer(2, 1, [N * N - 1, N * N - 2])
    const two = stackSeals([mine], cpu)
    rerender(<TurfBoard view={view(two)} label="Garden Turf board" />)
    expect(rectOf(1)).toBe(myCell)
    expect(myCell.getAttribute('class')).toBe('gtx-seal')
    expect((myCell as SVGElement).style.getPropertyValue('--d')).toBe(`${FEEL.sealLeadMs + FEEL.waveStepMs}ms`)
    expect(gains()).toHaveLength(2)
    expect(gains()[0]).toBe(myGain)
    expect(rectOf(N * N - 2).getAttribute('class')).toBe('gtx-seal')

    // 내 다음 수가 또 땅을 얻으면 두 수 전(내 첫) 겹은 내린다 — 칸은 같은 최종 모습, '+N'은 사라짐
    const cpuGain = gains()[1]
    rerender(<TurfBoard view={view(stackSeals(two, layer(3, 0, [7])))} label="Garden Turf board" />)
    expect(rectOf(1)).toBe(myCell)
    expect(myCell.getAttribute('class')).toBeNull()
    expect(myGain.isConnected).toBe(false)
    expect(gains()[0]).toBe(cpuGain)
  })
})

describe('첫 입력 프레임(카드 770) — 모드 선택 → 판 전환 때 <style> 재주입·대체 글꼴 탐색·SVG 과다 노드가 없다', () => {
  it('연출 <style>은 첫 화면부터 1개만 유지되고 판 전환·예시 판 SVG 안에 새 <style>이 생기지 않는다', () => {
    const { container } = render(<GardenTurf />)
    const before = [...container.querySelectorAll('style')]
    expect(before).toHaveLength(1)
    expect(container.querySelectorAll('svg style')).toHaveLength(0)

    fireEvent.click(screen.getByRole('button', { name: /2 players/ }))
    const after = [...container.querySelectorAll('style')]
    expect(after).toHaveLength(1)
    expect(after[0]).toBe(before[0])
    expect(container.querySelectorAll('svg style')).toHaveLength(0)
  })

  it('판 버튼·단계 표시가 웹 글꼴 밖 화살표 글자(↶·↺·→)를 텍스트 노드로 그리지 않으면서 접근성 이름은 유지한다', () => {
    render(<GardenTurf />)
    fireEvent.click(screen.getByRole('button', { name: /2 players/ }))
    const play = screen.getByTestId('gt-play')
    expect(screen.getByRole('button', { name: '↶ Undo' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '↺ Restart' })).toBeInTheDocument()
    expect(play.textContent).not.toMatch(/[↶↺→]/)

    // 첫 수를 두면 1 Move → 2 Fence 단계 줄이 뜬다 — 여기에도 화살표 글자 텍스트 노드 없음
    const s = initialState()
    const m = chooseMove(s, 'easy', { rng: mulberry32(1) })!
    playMove(s, m)
    expect(screen.getByTestId('gt-guide').textContent).not.toMatch(/[↶↺→]/)
  })

  it('정적 테두리·칸·예시 판을 <path>로 묶어 첫 판 마운트 SVG 노드 수를 줄였다', () => {
    render(<GardenTurf />)
    fireEvent.click(screen.getByRole('button', { name: /2 players/ }))
    const mainNodes = board().querySelectorAll('*').length
    const goalNodes = screen.getByTestId('gt-goal').querySelector('svg')!.querySelectorAll('*').length
    expect(mainNodes).toBeLessThan(120)
    expect(goalNodes).toBeLessThan(120)
  })
})

describe('HUD 글자 크기·390 코치 접힘(카드 770 D5)', () => {
  const smallTextClasses = (root: ParentNode) =>
    [...root.querySelectorAll('*')].flatMap((el) => {
      const cls = typeof el.className === 'string' ? el.className : ''
      const hits = [...cls.matchAll(/(?:^|\s)(?:[a-z0-9-]+:)*text-\[(\d+(?:\.\d+)?)px\]/g)].filter((m) => Number(m[1]) < 13).map((m) => m[0].trim())
      if (/(?:^|\s)(?:[a-z0-9-]+:)*text-xs(?:\s|$)/.test(cls)) hits.push('text-xs')
      return hits
    })

  it('메뉴·플레이(첫 수·진행·확인)·결과 화면 어디에도 13px 미만 글자 클래스가 없다', () => {
    const { container } = render(<GardenTurf />)
    expect(smallTextClasses(container)).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: /2 players/ }))
    expect(smallTextClasses(container)).toEqual([])
    const moves = duoGame(0)
    const before = playDuo(moves, moves.length - 1)
    expect(smallTextClasses(container)).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: '↺ Restart' }))
    expect(smallTextClasses(container)).toEqual([])
    fireEvent.click(screen.getByRole('button', { name: 'Keep playing' }))
    playMove(before, moves.at(-1)!)
    tick(FEEL.sheetMaxMs + 50)
    expect(screen.getByTestId('gt-result')).toBeInTheDocument()
    expect(smallTextClasses(container)).toEqual([])
  })

  it('끝난 판 SVG 영역 숫자는 말 위(onPiece)·일반 칸 모두 390(358px)에서 13px 이상으로 보인다', () => {
    render(<GardenTurf />)
    fireEvent.click(screen.getByRole('button', { name: /2 players/ }))
    const moves = duoGame(0)
    playDuo(moves)
    tick(FEEL.sheetMaxMs + 50)
    const texts = [...board().querySelectorAll('[data-region-label] text')]
    expect(texts.length).toBeGreaterThan(0)
    for (const t of texts) {
      const fs = Number(t.getAttribute('font-size'))
      expect(fs * (358 / B)).toBeGreaterThanOrEqual(13)
      expect(fs * (328 / B)).toBeGreaterThanOrEqual(13)
    }
  })

  it('390 폰: 첫 수는 예시 판 숨긴 한 줄 코치, 1~2수는 단계 줄 표시, 3수 뒤(ply>=3) 안내 띠가 접히고 끝 연출 때 다시 보인다', () => {
    render(<GardenTurf />)
    fireEvent.click(screen.getByRole('button', { name: /2 players/ }))
    expect(screen.getByTestId('gt-coach')).toBeInTheDocument()
    expect(screen.getByTestId('gt-goal').className).toMatch(/\bhidden\b/)
    expect(screen.getByTestId('gt-coach-step').textContent).not.toMatch(/next:/)

    const moves = duoGame(0)
    let s = initialState()
    for (let i = 0; i < 3; i++) {
      playMove(s, moves[i])
      s = applyMove(s, moves[i])
      tick(400)
      const wrap = screen.getByTestId('gt-guide').parentElement!
      if (s.ply < 3) expect(wrap.hasAttribute('data-mobile-collapsed')).toBe(false)
      else expect(wrap.hasAttribute('data-mobile-collapsed')).toBe(true)
    }
    // 끝난 수에서는 끝 안내("Fenced apart...")가 다시 보여야 한다
    for (const m of moves.slice(3)) {
      playMove(s, m)
      s = applyMove(s, m)
    }
    expect(screen.getByTestId('gt-guide').parentElement!.hasAttribute('data-mobile-collapsed')).toBe(false)
    expect(screen.getByTestId('gt-guide').textContent).toMatch(/Fenced apart/)
  })
})
