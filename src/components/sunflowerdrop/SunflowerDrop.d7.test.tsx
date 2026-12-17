import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { DROP_BOARDS } from '@/lib/games/sunflowerdrop/boards'
import { dragShot } from '@/lib/games/sunflowerdrop/drag'

const sendHit = vi.hoisted(() => vi.fn())
vi.mock('@/lib/hit', () => ({ sendHit }))

import { restCam, viewBoxOf } from './camera'
import { SCENE_CSS } from './DropScenes'
import { CURTAIN_MS } from './scenes'
import { SunflowerDrop } from './SunflowerDrop'

// 카드 761 D7 — 카메라·말랑이 표정·정원 전환·마무리를 실제 컴포넌트로. '그럴듯하지만 틀린 결과'를 떨어뜨린다:
// ① 카메라가 확대돼 같은 손가락 끌기가 다른 각도·세기(= 다른 엔진 점프)가 됨 ② 하늘 층과 판의 viewBox가 어긋나 땅 선이 어긋남
// ③ 비행 카메라가 맞은 뒤 쉬는 화면으로 안 돌아옴 ④ 같은 정원 다시에도 전환이 돌거나, 줄인 움직임인데 구름이 덮음
// ⑤ 다섯 정원을 다 피워도 마무리가 없거나, 기록을 저장소에 씀 ⑥ 조준·핌·시듦에서 말랑이 모습이 같음.

const realMatchMedia = window.matchMedia
const setReduced = (reduce: boolean) => {
  window.matchMedia = (query: string) =>
    ({ matches: reduce && query.includes('reduce'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as MediaQueryList
}
const BOARD_PX = 358 // 390 폰 판 요소 폭
const rect = (w: number) => ({ x: 0, y: 0, width: w, height: (w * 14) / 15, top: 0, left: 0, right: w, bottom: (w * 14) / 15, toJSON: () => ({}) }) as DOMRect

beforeEach(() => {
  sendHit.mockClear()
  localStorage.clear()
  setReduced(true)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return rect(this.getAttribute('data-testid') === 'drop-board' ? BOARD_PX : 0)
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  window.matchMedia = realMatchMedia
})

function aimAndJump(a: number, p: number) {
  const pad = screen.getByTestId('drop-pad')
  pad.focus()
  fireEvent.keyDown(pad, { key: 'ArrowUp' })
  fireEvent.keyDown(pad, { key: 'ArrowDown' })
  const m = /Angle (\d+)° · Power (\d+)/.exec(screen.getByTestId('drop-status').textContent ?? '')!
  const [a0, p0] = [Number(m[1]), Number(m[2])]
  for (let i = a0; i < a; i++) fireEvent.keyDown(pad, { key: 'ArrowLeft' })
  for (let i = a0; i > a; i--) fireEvent.keyDown(pad, { key: 'ArrowRight' })
  for (let i = p0; i < p; i++) fireEvent.keyDown(pad, { key: 'ArrowUp' })
  for (let i = p0; i > p; i--) fireEvent.keyDown(pad, { key: 'ArrowDown' })
  expect(screen.getByTestId('drop-status')).toHaveTextContent(`Angle ${a}° · Power ${p}`)
  fireEvent.keyDown(pad, { key: 'Enter' })
}

/** 띠를 (x0, y0)에서 눌러 (dx, dy)만큼 끈 뒤 상태 글(조준)을 읽고 취소한다 */
function dragRead(pointerType: 'mouse' | 'touch', y0: number, dx: number, dy: number): string {
  const pad = screen.getByTestId('drop-pad')
  fireEvent.pointerDown(pad, { pointerId: 7, pointerType, clientX: 200, clientY: y0 })
  fireEvent.pointerMove(pad, { pointerId: 7, pointerType, clientX: 200 + dx, clientY: y0 + dy })
  const text = screen.getByTestId('drop-status').textContent ?? ''
  fireEvent.pointerCancel(pad, { pointerId: 7, pointerType })
  return text
}

const boardViewBox = () => screen.getByTestId('drop-board').getAttribute('viewBox')
const skyViewBox = (c: HTMLElement) => c.querySelector('[data-layer="sky"]')!.getAttribute('viewBox')

describe('카메라와 입력: 같은 손가락 = 같은 엔진 입력', () => {
  // 예전(카드 761 D6까지) unitFor 식을 테스트에 그대로 적어 고정한다: 1세기 = 판 요소 폭 ÷ 15 × 10/26, 터치는 화면 아래까지 남은 거리 ÷ 15(최소 2)
  const legacyUnit = (mouse: boolean, y0: number) => {
    const base = (10 * (BOARD_PX / 15)) / 26
    return mouse ? base : Math.min(base, Math.max(2, (window.innerHeight - y0 - 8) / 15))
  }
  const DRAGS: [number, number][] = [
    [-20, 60],
    [15, 90],
    [-60, 40],
    [0, 130],
    [35, 25],
    [-5, 14],
  ]

  it('정원 1~5(카메라가 서로 다름)에서 마우스·터치(넉넉한 자리·좁은 자리) 같은 끌기 → 같은 각도·세기, 예전 식과 같음', () => {
    const { container } = render(<SunflowerDrop />)
    const seen = new Set<string>()
    for (let g = 0; g < DROP_BOARDS.length; g++) {
      if (g > 0) fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Garden ${g + 1}:`) }))
      // 카메라는 정원마다 그 정원의 쉬는 카메라 — 하늘 층도 같은 viewBox(먼 언덕·울타리 밑동이 판 땅 선과 맞는다)
      expect(boardViewBox()).toBe(viewBoxOf(restCam(DROP_BOARDS[g])))
      expect(skyViewBox(container)).toBe(boardViewBox())
      seen.add(boardViewBox()!)
      for (const [pt, y0] of [
        ['mouse', 600],
        ['touch', 600],
        ['touch', 700],
      ] as const) {
        for (const [dx, dy] of DRAGS) {
          const s = dragShot(dx, dy, legacyUnit(pt === 'mouse', y0))
          const want = s ? `Angle ${s.a}° · Power ${s.p}` : 'Press here, pull back and let go to make Mallang jump.'
          expect(dragRead(pt, y0, dx, dy), `정원 ${g + 1} ${pt} y${y0} (${dx},${dy})`).toBe(want)
        }
      }
    }
    // 정원 1·2는 구도가 같고(같은 탑), 나머지는 서로 다르다 — 카메라가 실제로 바뀌는데도 입력은 같았다
    expect(seen.size).toBe(4)
  })

  it('움직임 켬: 높이 나는 점프(정원 5, 90°·15)는 비행 중 카메라가 물러났다가 판이 멈추면 쉬는 카메라로 돌아온다', () => {
    setReduced(false)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    const { container } = render(<SunflowerDrop />)
    fireEvent.click(screen.getByRole('button', { name: /^Garden 5:/ }))
    act(() => void vi.advanceTimersByTime(CURTAIN_MS + 50))
    const rest = viewBoxOf(restCam(DROP_BOARDS[4]))
    expect(boardViewBox()).toBe(rest)
    aimAndJump(90, 15)
    const heights: number[] = []
    for (let i = 0; i < 200; i++) {
      act(() => void vi.advanceTimersByTime(16))
      heights.push(Number(boardViewBox()!.split(' ')[3]))
      expect(skyViewBox(container)).toBe(boardViewBox())
    }
    expect(Math.max(...heights)).toBeGreaterThan(Number(rest.split(' ')[3]) + 3)
    expect(boardViewBox()).toBe(rest)
    expect(screen.getByTestId('drop-jumps')).toHaveAttribute('aria-label', '2 of 3 jumps left')
  })
})

describe('정원 사이 전환(구름 걷힘·정원 번호)', () => {
  it('움직임 켬: Next garden → 구름 덮개에 정원 2·이름, CURTAIN_MS 뒤 사라짐 · 같은 정원 Try again은 전환 없음', () => {
    setReduced(false)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    render(<SunflowerDrop />)
    expect(screen.queryByTestId('drop-curtain')).toBeNull()
    aimAndJump(80, 12)
    for (let i = 0; i < 160; i++) act(() => void vi.advanceTimersByTime(16))
    fireEvent.click(screen.getByRole('button', { name: 'Next garden' }))
    // 상태는 바로 다음 정원(덮개는 표시만 — 입력·판정과 무관)
    expect(screen.getByTestId('drop-label')).toHaveTextContent('Garden 2 of 5 · Two Tiles Over')
    const c = screen.getByTestId('drop-curtain')
    expect(c).toHaveAttribute('data-garden', '2')
    expect(c).toHaveTextContent('Garden 2 of 5')
    expect(c).toHaveTextContent('Two Tiles Over')
    expect(screen.getByTestId('drop-curtain-number')).toHaveTextContent('2')
    expect(c.querySelectorAll('.dsc-bank')).toHaveLength(2)
    act(() => void vi.advanceTimersByTime(CURTAIN_MS - 100))
    expect(screen.queryByTestId('drop-curtain')).not.toBeNull()
    act(() => void vi.advanceTimersByTime(150))
    expect(screen.queryByTestId('drop-curtain')).toBeNull()
    // 같은 정원 다시
    aimAndJump(80, 9)
    for (let i = 0; i < 160; i++) act(() => void vi.advanceTimersByTime(16))
    fireEvent.click(screen.getByRole('button', { name: 'Garden 2: Two Tiles Over' }))
    expect(screen.queryByTestId('drop-curtain')).toBeNull()
    // 다른 정원 번호 버튼도 전환
    fireEvent.click(screen.getByRole('button', { name: 'Garden 4: Layer Cake' }))
    expect(screen.getByTestId('drop-curtain')).toHaveAttribute('data-garden', '4')
  })

  it('줄인 움직임: 전환 덮개 0(바로 바뀜), 정원 번호·이름은 판 위 줄에 그대로 · CSS도 줄인 움직임이면 덮개를 숨긴다', () => {
    render(<SunflowerDrop />)
    fireEvent.click(screen.getByRole('button', { name: 'Garden 3: Tipping Pillar' }))
    expect(screen.queryByTestId('drop-curtain')).toBeNull()
    expect(screen.getByTestId('drop-label')).toHaveTextContent('Garden 3 of 5 · Tipping Pillar')
    expect(SCENE_CSS).toMatch(/@media \(prefers-reduced-motion: reduce\)\{[^}]*\.dsc-curtain\{display:none\}/)
  })
})

describe('말랑이 표정·자세(컴포넌트)', () => {
  it('조준 = 눈썹(세게 당기면 땀), 핌 = 웃음·반짝임, 시듦 = 울음·땀, 정원 3은 왼쪽을 본다', () => {
    render(<SunflowerDrop />)
    const mallang = () => screen.getByTestId('drop-mallang')
    expect(mallang()).toHaveAttribute('data-moment', 'idle')
    const pad = screen.getByTestId('drop-pad')
    pad.focus()
    fireEvent.keyDown(pad, { key: 'ArrowUp' })
    expect(mallang()).toHaveAttribute('data-moment', 'aim')
    expect(mallang().querySelector('[data-extra="brows"]')).not.toBeNull()
    expect(mallang().querySelector('[data-extra="sweat"]')).toBeNull()
    for (let i = 0; i < 3; i++) fireEvent.keyDown(pad, { key: 'ArrowUp' })
    expect(mallang().querySelector('[data-extra="sweat"]')).not.toBeNull()
    fireEvent.keyDown(pad, { key: 'Escape' })
    aimAndJump(80, 12)
    expect(mallang()).toHaveAttribute('data-moment', 'bloom')
    expect(mallang()).toHaveAttribute('data-sprite', 'happy')
    expect(mallang().querySelector('[data-extra="sparkles"]')).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Garden 2: Two Tiles Over' }))
    aimAndJump(78, 13) // 화분 옆에 시듦
    expect(mallang()).toHaveAttribute('data-moment', 'wilt')
    expect(mallang()).toHaveAttribute('data-sprite', 'sad')
    expect(mallang().querySelector('image')!.getAttribute('href')).toBe('/art/mallang-sad.webp')
    fireEvent.click(screen.getByRole('button', { name: 'Garden 3: Tipping Pillar' }))
    expect(mallang().querySelector('g[transform^="rotate"]')!.getAttribute('transform')).toMatch(/scale\(-1\.000 /)
  })
})

describe('다섯 정원 마무리 장면', () => {
  const BLOOM: [number, number][] = [
    [80, 12],
    [76, 14],
    [99, 13],
    [80, 14],
    [78, 12],
  ]

  it('다섯 정원을 다 피우면(순서 무관) 그 판정 화면에 꽃밭 마무리 — 정원별 점프 수·합계, 저장 키 0 · Play again은 기록을 비우고 정원 1부터', () => {
    render(<SunflowerDrop />)
    // 정원 5부터 거꾸로, 정원 2는 한 번 빗나간 뒤(점프 2번)
    for (const g of [4, 3, 2, 1, 0]) {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Garden ${g + 1}:`) }))
      if (g === 1) aimAndJump(80, 9)
      aimAndJump(...BLOOM[g])
      expect(screen.getByTestId('drop-status')).toHaveTextContent(/^Planted in/)
      if (g !== 0) expect(screen.queryByTestId('drop-finale')).toBeNull()
    }
    const fin = screen.getByTestId('drop-finale')
    expect(fin).toHaveTextContent('All 5 gardens in bloom!')
    expect(screen.getByTestId('drop-finale-result')).toHaveTextContent('6 jumps in all · 4 of 5 in one jump')
    expect([...fin.querySelectorAll('[data-finale-garden]')].map((e) => e.textContent)).toEqual(['11 jump', '22 jumps', '31 jump', '41 jump', '51 jump'])
    // 줄인 움직임: 바로 보이고 움직임 클래스 0
    expect(fin.className).not.toMatch(/dsc-finale/)
    expect(fin.querySelectorAll('.dsc-fin-pop, .dsc-petal, .dsc-wave')).toHaveLength(0)
    expect(localStorage.length).toBe(0)
    expect(sendHit.mock.calls.map((c) => c[1]).filter((e) => e !== 'sunflower_start' && e !== 'win' && e !== 'lose' && e !== 'sunflower_retry')).toEqual([])
    // 이미 다 찬 뒤 다시 피워도 마무리는 처음 한 번만
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.queryByTestId('drop-finale')).toBeNull()
    aimAndJump(80, 12)
    expect(screen.queryByTestId('drop-finale')).toBeNull()
    // 기록이 이미 다 찼으니 다른 정원을 다시 피워도 마무리는 다시 뜨지 않는다(Play again으로 비워야 — 다음 테스트)
    fireEvent.click(screen.getByRole('button', { name: /^Garden 3:/ }))
    aimAndJump(99, 13)
    fireEvent.click(screen.getByRole('button', { name: /^Garden 4:/ }))
    aimAndJump(80, 14)
    fireEvent.click(screen.getByRole('button', { name: /^Garden 5:/ }))
    aimAndJump(78, 12)
    fireEvent.click(screen.getByRole('button', { name: /^Garden 2:/ }))
    aimAndJump(76, 14)
    expect(screen.queryByTestId('drop-finale')).toBeNull()
  })

  it('Play again: 기록을 비우고 정원 1(처음부터), 마무리 사라짐 → 다시 다섯을 다 피워야 마무리', () => {
    render(<SunflowerDrop />)
    for (const g of [1, 2, 3, 4, 0]) {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Garden ${g + 1}:`) }))
      aimAndJump(...BLOOM[g])
    }
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }))
    expect(screen.queryByTestId('drop-finale')).toBeNull()
    expect(screen.getByTestId('drop-label')).toHaveTextContent('Garden 1 of 5 · First Pot')
    expect(screen.getByTestId('drop-jumps')).toHaveAttribute('aria-label', '3 of 3 jumps left')
    aimAndJump(80, 12)
    expect(screen.queryByTestId('drop-finale')).toBeNull()
  })

  it('움직임 켬: 마무리는 핌 연출 뒤(CSS 지연)에 뜨고, 그 전엔 visibility: hidden(누를 수 없음)', () => {
    setReduced(false)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    const { container } = render(<SunflowerDrop />)
    for (const g of [1, 2, 3, 4, 0]) {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Garden ${g + 1}:`) }))
      act(() => void vi.advanceTimersByTime(CURTAIN_MS + 50))
      aimAndJump(...BLOOM[g])
      for (let i = 0; i < 160; i++) act(() => void vi.advanceTimersByTime(16))
    }
    const fin = screen.getByTestId('drop-finale')
    expect(fin).toHaveClass('dsc-finale')
    expect(fin.getAttribute('style')).toMatch(/--fin-delay: ?1400ms/)
    expect(SCENE_CSS).toMatch(/@keyframes dsc-show\{from\{opacity:0;visibility:hidden\}/)
    expect(fin.querySelectorAll('.dsc-fin-pop')).toHaveLength(5)
    expect(container.querySelectorAll('.dsc-petal').length).toBeGreaterThan(0)
  })
})
