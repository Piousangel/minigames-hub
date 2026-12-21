import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
// 소리는 이름·음높이만 본다(실제 Web Audio 없음). 음소거 키·저장은 공용 훅 몫이라 여기선 다루지 않는다.
const play = vi.fn()
const warm = vi.fn()
vi.mock('@/lib/sound/useGameSound', () => ({ useGameSound: () => ({ play, warm, muted: false, toggleMuted: vi.fn() }) }))

import { GameUnblock } from './GameUnblock'
import { RESULT_ARM_MS, RESULT_DELAY_MS, RESULT_PEEK, RECOIL_MS, LAND_MS, bumpSound } from './unblockFeel'
import { LEVEL_PAR, bloomRating, fromLevel, maxSlide, pieceKind } from '@/lib/games/unblock/engine'

// 카드 769 Unblock 1차 — 실제 컴포넌트로: 결과 창 지연·취소, 판 위 보상, 착지·막힘, 움직임 줄이기, 끌기 판정 불변, 진동, 키보드.
// 레벨 1 'First Steps': X(보미) row 2 col 0–1 가로, A col 3 row 2–3 세로. 최단 = A 아래 1 → X 끝까지(par 2).
const KEY = 'best:unblock'
const CELL = 60

const block = (id: string) => (id === 'X' ? screen.getByTestId('target-block') : document.querySelector(`[data-block="${id}"]`)) as HTMLElement
const moves = () => screen.getByTestId('moves').textContent?.replace(/\D/g, '')
const tick = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })
const tap = (id: string, row: number, col: number) => {
  const el = block(id)
  fireEvent.pointerDown(el, { clientX: 0, clientY: 0, pointerId: 2 })
  fireEvent.pointerUp(el, { pointerId: 2 })
  fireEvent.click(screen.getByLabelText(`Cell row ${row} column ${col}`))
}
const drag = (id: string, dx: number, dy: number) => {
  const el = block(id)
  fireEvent.pointerDown(el, { clientX: 100, clientY: 100, pointerId: 1 })
  fireEvent.pointerMove(el, { clientX: 100 + dx, clientY: 100 + dy, pointerId: 1 })
  fireEvent.pointerUp(el, { pointerId: 1 })
}
const solvePerfect = () => {
  tap('A', 5, 4)
  tap('X', 3, 6)
}
const sounds = () => play.mock.calls.map(([n, o]) => (o?.pitch ? `${n}@${o.pitch}` : n))
const overlayGate = () => screen.getByTestId('game-over').parentElement as HTMLElement

let animate: ReturnType<typeof vi.fn>
let vibrate: ReturnType<typeof vi.fn>
const mm = window.matchMedia
function setReduced(on: boolean) {
  window.matchMedia = ((q: string) => ({ ...mm(q), matches: on && q.includes('reduce') })) as typeof window.matchMedia
}

beforeEach(() => {
  localStorage.clear()
  play.mockClear()
  warm.mockClear()
  vi.useFakeTimers()
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: CELL * 6, height: CELL * 6, top: 0, left: 0, right: CELL * 6, bottom: CELL * 6, x: 0, y: 0, toJSON: () => ({}),
  } as DOMRect)
  // jsdom엔 Web Animations가 없다 — 부른 키프레임만 기록
  animate = vi.fn(() => ({ cancel: vi.fn(), onfinish: null }))
  ;(HTMLElement.prototype as unknown as { animate: unknown }).animate = animate
  vibrate = vi.fn(() => true)
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
  setReduced(false)
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate
  window.matchMedia = mm
})

describe('결과 창 지연·취소 (D1)', () => {
  it(`풀면 판 위 보상부터, 결과 창은 ${RESULT_DELAY_MS}ms에 — 그 전엔 없음, 버튼은 +${RESULT_ARM_MS}ms`, () => {
    render(<GameUnblock storageKey={KEY} />)
    solvePerfect()
    const cele = screen.getByTestId('unblock-celebration')
    expect(cele.hasAttribute('data-perfect')).toBe(true)
    expect(cele.querySelectorAll('[data-fx="bloom"][data-open="1"]')).toHaveLength(3)
    expect(cele.querySelectorAll('[data-fx="ghost"]')).toHaveLength(2)
    expect(document.querySelector('[data-art="gate"]')!.hasAttribute('data-open')).toBe(true)
    tick(RESULT_DELAY_MS - 1)
    expect(screen.queryByTestId('game-over')).toBeNull()
    tick(1)
    expect(screen.getByTestId('game-over')).toBeTruthy()
    // 상자는 처음부터 입력을 받아(통과 0 — 밑의 Prev·Next가 눌리지 않게) RESULT_ARM_MS 동안은 삼킨다
    expect(overlayGate().style.pointerEvents).toBe('')
    const nextLevel = () => screen.getByRole('button', { name: /Next level/ })
    fireEvent.pointerDown(nextLevel())
    fireEvent.click(nextLevel())
    expect(screen.getByTestId('game-over')).toBeTruthy()
    tick(RESULT_ARM_MS - 1)
    fireEvent.click(nextLevel())
    expect(screen.getByTestId('game-over')).toBeTruthy()
    tick(1)
    fireEvent.click(nextLevel())
    expect(screen.queryByTestId('game-over')).toBeNull()
  })

  it('밝은 덮개(peek): 밤색 덮개·흐림 대신 크림 35%, 상자는 출구 줄 꽃 머리 아래부터(43%)', () => {
    render(<GameUnblock storageKey={KEY} />)
    solvePerfect()
    tick(RESULT_DELAY_MS)
    const over = screen.getByTestId('game-over')
    expect(over.hasAttribute('data-peek')).toBe(true)
    expect(over.className).toContain('bg-[#fff3dc]/35')
    expect(RESULT_PEEK).toBe('43%') // 출구 줄(3번째 줄) 시작 33% + 꽃 머리 반 칸
    expect(over.style.paddingTop).toBe(RESULT_PEEK)
    expect(over.className).not.toMatch(/14123a|anim-backdrop-in/)
  })

  for (const [what, act2] of [
    ['Reset', () => fireEvent.click(screen.getByText('Reset'))],
    ['레벨 바꾸기', () => fireEvent.change(screen.getByTestId('level-select'), { target: { value: '3' } })],
    ['Daily 전환', () => fireEvent.click(screen.getByTestId('daily-toggle'))],
    ['N 키(다음 판)', () => fireEvent.keyDown(screen.getByTestId('unblock-board'), { key: 'N' })],
  ] as const) {
    it(`지연 중 ${what} → 늦게 뜨는 결과 창이 새 판을 덮지 않는다, 보상 연출도 빠진다`, () => {
      render(<GameUnblock storageKey={KEY} />)
      solvePerfect()
      tick(400)
      act2()
      tick(3000)
      expect(screen.queryByTestId('game-over')).toBeNull()
      expect(screen.queryByTestId('unblock-celebration')).toBeNull()
      expect(moves()).toBe('0')
      expect(screen.getByTestId('target-block').style.opacity).toBe('1')
    })
  }

  it('소리: 110ms 승리 → 길 꽃마다 차임(1·1.26·1.5) → 최소 수면 높은 반짝 → 결과 창은 차임을 다시 울리지 않는다', () => {
    render(<GameUnblock storageKey={KEY} />)
    tap('A', 5, 4)
    play.mockClear()
    tap('X', 3, 6)
    tick(3000)
    expect(sounds()).toEqual(['win', 'match@1', 'match@1.26', 'match@1.5', 'merge@2'])
  })

  it('꽃 2(3수): 길 꽃 2송이 + 봉오리 1, 차임 2번, 반짝 없음', () => {
    render(<GameUnblock storageKey={KEY} />)
    tap('X', 3, 3)
    tap('A', 5, 4)
    play.mockClear()
    tap('X', 3, 6)
    const cele = screen.getByTestId('unblock-celebration')
    expect(cele.hasAttribute('data-perfect')).toBe(false)
    expect([...cele.querySelectorAll('[data-fx="bloom"]')].map((e) => e.getAttribute('data-open'))).toEqual(['1', '1', '0'])
    tick(3000)
    expect(sounds()).toEqual(['win', 'match@1', 'match@1.26'])
    expect(screen.getByTestId('bloom-rating').getAttribute('data-rating')).toBe('2')
  })

  it('끌어서 푼 수도 보미가 탈출 트윈을 탄다(예전엔 transition none이 먼저라 그 프레임에 사라짐)', () => {
    render(<GameUnblock storageKey={KEY} />)
    tap('A', 5, 4)
    drag('X', CELL * 4, 0)
    const x = block('X')
    expect(x.style.transition).toMatch(/transform \d+ms/)
    expect(x.style.transition).not.toMatch(/^left/) // 이미 손가락 밑 — 미끄럼 없이 바로 날아오른다
    expect(x.style.transform).toMatch(/^translateX\(175%\)/)
  })
})

describe('움직임 줄이기', () => {
  it('결과 창은 예전처럼 바로(0ms), 잔상·꽃잎·문빛 0, 길 꽃(정보)은 처음부터 보이고, 차임은 덮개가 울린다', () => {
    setReduced(true)
    render(<GameUnblock storageKey={KEY} />)
    tap('A', 5, 4)
    play.mockClear()
    tap('X', 3, 6)
    expect(screen.getByTestId('game-over')).toBeTruthy()
    expect(overlayGate().style.pointerEvents).toBe('')
    const cele = screen.getByTestId('unblock-celebration')
    expect(cele.querySelectorAll('[data-fx="ghost"], [data-fx="petal"], [data-fx="glow"], [data-fx="spark"]')).toHaveLength(0)
    const blooms = [...cele.querySelectorAll<HTMLElement>('[data-fx="bloom"]')]
    expect(blooms.map((e) => e.getAttribute('data-open'))).toEqual(['1', '1', '1'])
    expect(blooms.every((e) => e.style.opacity === '')).toBe(true)
    expect(block('X').style.transform).toBe('translateX(var(--ub-off, 0px))') // 날아가지 않고
    expect(block('X').style.opacity).toBe('0') // 끝 모습(나간 뒤)을 바로
    expect(block('X').style.transition).toBe('none')
    expect(animate).not.toHaveBeenCalled()
    tick(2000)
    expect(sounds()).toEqual(['win', 'match@1', 'match@1.26', 'match@1.5'])
  })

  it('막힌 쪽으로 눌러 놓아도 튕김·먼지 0, 재질 소리·진동은 그대로', () => {
    setReduced(true)
    render(<GameUnblock storageKey={KEY} />)
    play.mockClear()
    drag('X', -200, 0)
    expect(animate).not.toHaveBeenCalled()
    expect(sounds()).toEqual([bumpSound('wall')])
    expect(vibrate).toHaveBeenCalledWith(20)
  })
})

describe('착지·막힘 (D3)', () => {
  it('놓은 자리에서 새 칸으로 붙으며 이동 방향으로 1.5px 넘친다(110ms)', () => {
    render(<GameUnblock storageKey={KEY} />)
    drag('A', 0, CELL * 0.8) // 아래로 0.8칸 → 1칸 확정, 놓은 자리는 새 칸보다 12px 위
    expect(moves()).toBe('1')
    const [frames, opts] = animate.mock.calls.at(-1)!
    expect(frames.map((f: Keyframe) => f.transform)).toEqual(['translateY(-12px)', 'translateY(1.5px)', 'translateY(0px)'])
    expect(opts.duration).toBe(LAND_MS)
    expect(vibrate).toHaveBeenCalledWith(10)
  })

  it('A에 눌러 놓으면(한 칸 이동 + 고무줄) 2px 튕기고 닿은 곳에 먼지', () => {
    render(<GameUnblock storageKey={KEY} />)
    drag('X', CELL * 5, 0) // 오른쪽 1칸(A 앞)까지만 + 고무줄 10px
    expect(moves()).toBe('1')
    const [frames, opts] = animate.mock.calls.find(([f]) => String(f[0].transform).startsWith('translateX'))!
    expect(frames.map((f: Keyframe) => f.transform)).toEqual(['translateX(10px)', 'translateX(-2px)', 'translateX(0px)'])
    expect(opts.duration).toBe(RECOIL_MS)
    const dust = document.querySelectorAll('[data-testid="unblock-board"] span[style*="border-radius: 50%"]')
    expect(dust.length).toBe(7)
    expect((dust[0] as HTMLElement).style.left).toBe(`${(3 / 6) * 100}%`) // A의 왼쪽 끝(col 3)
  })

  it('벽에 막힌 채 놓으면(0칸) 수 그대로, 튕김·먼지·벽 소리·진동 20ms', () => {
    render(<GameUnblock storageKey={KEY} />)
    play.mockClear()
    drag('X', -200, 0)
    expect(moves()).toBe('0')
    const [frames] = animate.mock.calls.find(([f]) => String(f[0].transform).startsWith('translateX'))!
    expect(frames.map((f: Keyframe) => f.transform)).toEqual(['translateX(-10px)', 'translateX(2px)', 'translateX(0px)'])
    expect(sounds()).toEqual([bumpSound('wall')])
    expect(vibrate).toHaveBeenCalledWith(20)
  })

  it('조각에 막힌 채 놓으면 그 조각 재질 소리', () => {
    render(<GameUnblock storageKey={KEY} />)
    tap('X', 3, 3) // X 오른쪽 1칸 → A 바로 앞
    play.mockClear()
    drag('X', 40, 0)
    expect(moves()).toBe('1')
    expect(sounds()).toEqual([bumpSound(pieceKind('A'))])
  })

  it('합법 범위 안에서 0칸으로 놓으면 예전처럼 flip(튕김·먼지 0)', () => {
    render(<GameUnblock storageKey={KEY} />)
    play.mockClear()
    drag('A', 0, 20)
    expect(moves()).toBe('0')
    expect(sounds()).toEqual(['flip'])
    expect(animate).not.toHaveBeenCalled()
  })

  it('탭 목적지가 막히면 error 소리·4px bump(예전 그대로) + 먼지·진동 20ms', () => {
    render(<GameUnblock storageKey={KEY} />)
    tap('X', 3, 3)
    play.mockClear()
    tap('X', 3, 6)
    expect(sounds()).toEqual(['error'])
    expect(block('X').style.getPropertyValue('--ub-off')).toBe('4px')
    expect(vibrate).toHaveBeenLastCalledWith(20)
    expect(document.querySelectorAll('[data-testid="unblock-board"] span[style*="border-radius: 50%"]').length).toBe(7)
  })

  it('풀었을 때 진동 패턴', () => {
    render(<GameUnblock storageKey={KEY} />)
    solvePerfect()
    expect(vibrate).toHaveBeenLastCalledWith([14, 60, 24])
  })
})

describe('끌기 판정 불변 — 어느 칸으로 갔는지는 연출과 무관', () => {
  /** 판정 원본(GameUnblock endDrag): legal = clamp(raw, 합법 범위), cells = round(legal / 칸). 엔진 maxSlide로 따로 계산한 기대값. */
  const expectCells = (id: string, raw: number) => {
    const st = fromLevel(0)
    const lo = -maxSlide(st, id, -1) * CELL
    const hi = maxSlide(st, id, 1) * CELL
    return Math.round(Math.max(lo, Math.min(hi, raw)) / CELL)
  }
  const pos = (id: string) => {
    const el = block(id)
    return `${el.style.left}|${el.style.top}|${moves()}`
  }

  for (const reduced of [false, true]) {
    it(`X·A를 −220~+320px(7px 간격)로 끌어 놓은 결과가 판정식과 같다(움직임 줄이기 ${reduced ? '켬' : '끔'})`, () => {
      setReduced(reduced)
      const seen: string[] = []
      for (const [id, axis] of [
        ['X', 'h'],
        ['A', 'v'],
      ] as const) {
        for (let raw = -220; raw <= 320; raw += 7) {
          const { unmount } = render(<GameUnblock storageKey={KEY} />)
          drag(id, axis === 'h' ? raw : 0, axis === 'v' ? raw : 0)
          const cells = Math.abs(raw) > 6 ? expectCells(id, raw) : 0
          const b = fromLevel(0).blocks.find((x) => x.id === id)!
          const left = `${((b.col + (axis === 'h' ? cells : 0)) / 6) * 100}%`
          const top = `${((b.row + (axis === 'v' ? cells : 0)) / 6) * 100}%`
          expect(pos(id), `${id} ${raw}px`).toBe(`${left}|${top}|${cells === 0 ? 0 : 1}`)
          seen.push(`${id}${raw}:${cells}`)
          unmount()
          localStorage.clear()
        }
      }
      // 고정 표본(경계): 반 칸에서 올림, 합법 끝에서 멈춤
      expect(seen).toContain('X-220:0')
      expect(seen).toContain(`X319:${maxSlide(fromLevel(0), 'X', 1)}`)
      expect(seen.filter((s) => s.startsWith('A')).length).toBeGreaterThan(70)
    }, 60_000) // 한 테스트에서 판을 156번 새로 그린다. CI 전체 실행에서 기본 15초를 넘겨 main 배포가 두 번 멈췄다(단언·표본은 그대로)
  }

  it('경계 표본 고정: X +29px → 0칸, +30px → 1칸(반 칸 올림), A −31px → −1칸', () => {
    for (const [id, dx, dy, want] of [
      ['X', 29, 0, '0'],
      ['X', 30, 0, '1'],
      ['A', 0, -31, '1'],
    ] as const) {
      const { unmount } = render(<GameUnblock storageKey={KEY} />)
      drag(id, dx, dy)
      expect(moves(), `${id} ${dx},${dy}`).toBe(want)
      unmount()
    }
  })
})

describe('첫 소리 멈칫 방지', () => {
  it('판이 뜬 뒤 쉬는 틈에 warm({ resume: false })(만들기만), 조각을 누르거나 키를 누를 때 warm()(깨우기) — 소리(play)는 그대로 놓을 때만', () => {
    render(<GameUnblock storageKey={KEY} />)
    expect(warm).not.toHaveBeenCalled()
    tick(199)
    expect(warm).not.toHaveBeenCalled()
    tick(1)
    expect(warm).toHaveBeenCalledTimes(1)
    expect(warm).toHaveBeenLastCalledWith({ resume: false }) // 쉬는 틈엔 만들기만
    expect(play).not.toHaveBeenCalled()
    fireEvent.pointerDown(block('A'), { clientX: 100, clientY: 100, pointerId: 1 })
    expect(warm).toHaveBeenCalledTimes(2)
    expect(warm).toHaveBeenLastCalledWith() // 입력 안에서는 깨운다
    expect(play).not.toHaveBeenCalled()
    fireEvent.pointerUp(block('A'), { pointerId: 1 })
    fireEvent.keyDown(block('A'), { key: 'Escape' })
    expect(warm).toHaveBeenCalledTimes(3)
  })
})

describe('키보드로 조각 고르기 (D6)', () => {
  it('조각은 Tab으로 갈 수 있는 버튼(이름: 재질·방향·칸), 포커스하면 고른다', () => {
    render(<GameUnblock storageKey={KEY} />)
    const a = block('A')
    expect(a.getAttribute('role')).toBe('button')
    expect(a.tabIndex).toBe(0)
    expect(a.getAttribute('aria-label')).toMatch(/, vertical, row 3, column 4$/)
    expect(block('X').getAttribute('aria-label')).toBe('Bomi the bee, row 3, column 1')
    act(() => a.focus())
    expect(a.getAttribute('aria-pressed')).toBe('true')
    expect(a.className).toMatch(/focus-visible:outline-2/) // 고름이 풀려도 키보드 포커스는 보인다
  })

  it('Escape로 고름을 풀어도 포커스는 남는다 — 화살표는 그 조각을 다시 골라(링) 민다, 안 보이는 조각이 움직이지 않게', () => {
    render(<GameUnblock storageKey={KEY} />)
    act(() => block('A').focus())
    fireEvent.keyDown(block('A'), { key: 'Escape' })
    expect(block('A').getAttribute('aria-pressed')).toBe('false')
    fireEvent.keyDown(block('A'), { key: 'ArrowDown' })
    expect(moves()).toBe('1')
    expect(block('A').getAttribute('aria-pressed')).toBe('true')
  })

  it('키보드만으로 1판: A 포커스 → ↓, 보미 포커스 → → ×4 → 풀림(화살표는 한 칸 = 한 수, 꽃은 엔진 평가 그대로)', () => {
    render(<GameUnblock storageKey={KEY} />)
    act(() => block('A').focus())
    fireEvent.keyDown(block('A'), { key: 'ArrowDown' })
    expect(moves()).toBe('1')
    act(() => block('X').focus())
    for (let i = 0; i < 4; i++) fireEvent.keyDown(block('X'), { key: 'ArrowRight' })
    expect(moves()).toBe('5')
    tick(RESULT_DELAY_MS)
    expect(screen.getByTestId('bloom-rating').getAttribute('data-rating')).toBe(String(bloomRating(5, LEVEL_PAR[0])))
    expect(block('X').tabIndex).toBe(-1) // 푼 판의 조각은 Tab에서 빠진다
  })
})

describe('첫 화면 정리·글자 13px 이상 (D5)', () => {
  const smallTextClasses = (root: ParentNode) =>
    [...root.querySelectorAll('*')].flatMap((el) => {
      const cls = typeof el.className === 'string' ? el.className : ''
      const hits = [...cls.matchAll(/(?:^|\s)(?:[a-z0-9-]+:)*text-\[(\d+(?:\.\d+)?)px\]/g)].filter((m) => Number(m[1]) < 13).map((m) => m[0].trim())
      if (/(?:^|\s)(?:[a-z0-9-]+:)*text-xs(?:\s|$)/.test(cls)) hits.push('text-xs')
      return hits
    })

  it('손 레벨·오늘의 정원 HUD 모두 13px 미만 글자 클래스가 없다 (Moves·Par·Best·Garden streak)', () => {
    const { container } = render(<GameUnblock storageKey={KEY} />)
    expect(screen.getByText('Moves')).toHaveClass('text-[13px]')
    expect(screen.getByText('Par')).toHaveClass('text-[13px]')
    expect(smallTextClasses(container)).toEqual([])

    fireEvent.click(screen.getByTestId('daily-toggle'))
    expect(screen.getByTestId('unblock-board').getAttribute('data-mode')).toBe('daily')
    expect(smallTextClasses(container)).toEqual([])
  })
})
