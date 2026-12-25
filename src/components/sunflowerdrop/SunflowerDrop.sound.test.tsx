import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { tickFreq } from '@/lib/sound/useDropAudio'

const sendHit = vi.hoisted(() => vi.fn())
vi.mock('@/lib/hit', () => ({ sendHit }))

import { SunflowerDrop } from './SunflowerDrop'

// 카드 761 D1·D2 — 실제 훅(useGameSound·useDropAudio)으로 '그럴듯하지만 틀린 결과'를 떨어뜨린다:
// ① 점프해도 소리가 안 남(진단: 오디오 0) ② 공용 음소거(minigames:muted)를 무시하고 소리·진동을 냄 ③ 음소거가 새 저장 키를 씀
// ④ 줄인 움직임에서 입자·튀기가 돌거나 반대로 핌 정보(큰 글자)까지 사라짐 ⑤ 움직임 켬인데 핌 연출이 안 붙음.

/** 가짜 AudioContext — 만든 수와 오실레이터 시작 주파수만 모은다. */
class FakeCtx {
  static made = 0
  static freqs: number[] = []
  static startState = 'running'
  static resumed = 0
  currentTime = 0
  sampleRate = 8000
  state = FakeCtx.startState
  destination = {}
  constructor() {
    FakeCtx.made++
  }
  private node() {
    return { connect: (n: unknown) => n }
  }
  createOscillator() {
    return { ...this.node(), type: 'sine', frequency: { setValueAtTime: (v: number) => void FakeCtx.freqs.push(v), exponentialRampToValueAtTime: () => {} }, start: () => {}, stop: () => {} }
  }
  createGain() {
    return { ...this.node(), gain: { value: 0, setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} } }
  }
  createBuffer(_c: number, n: number) {
    return { getChannelData: () => new Float32Array(n) }
  }
  createBufferSource() {
    return { ...this.node(), buffer: null, start: () => {} }
  }
  createBiquadFilter() {
    return { ...this.node(), type: 'bandpass', frequency: { value: 0 } }
  }
  resume() {
    FakeCtx.resumed++
    return Promise.resolve()
  }
  suspend() {
    return Promise.resolve()
  }
  close() {
    return Promise.resolve()
  }
}

const realMatchMedia = window.matchMedia
const vibrate = vi.fn()
const setReduced = (reduce: boolean) => {
  window.matchMedia = (query: string) =>
    ({ matches: reduce && query.includes('reduce'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as MediaQueryList
}

beforeEach(() => {
  sendHit.mockClear()
  vibrate.mockClear()
  localStorage.clear()
  FakeCtx.made = 0
  FakeCtx.freqs = []
  FakeCtx.startState = 'running'
  FakeCtx.resumed = 0
  ;(window as unknown as { AudioContext: unknown }).AudioContext = FakeCtx
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true, writable: true })
  setReduced(true)
})
afterEach(() => {
  vi.useRealTimers()
  delete (document as unknown as { hidden?: boolean }).hidden
  delete (navigator as unknown as { userActivation?: unknown }).userActivation
  window.matchMedia = realMatchMedia
  delete (window as unknown as { AudioContext?: unknown }).AudioContext
})

/** 정원 1을 키보드로 80°·12(처음 80°·9 → ↑×3) 점프 — 한 번에 핀다 */
function bloomGardenOne() {
  const pad = screen.getByTestId('drop-pad')
  pad.focus()
  for (let i = 0; i < 3; i++) fireEvent.keyDown(pad, { key: 'ArrowUp' })
  expect(screen.getByTestId('drop-status')).toHaveTextContent('Angle 80° · Power 12')
  fireEvent.keyDown(pad, { key: 'Enter' })
}

describe('SunflowerDrop 소리·진동(카드 761 D2)', () => {
  it('소리 켬: 첫 키 입력에서 오디오 시작 → 세기 틱(당길수록 높게) → 발사·꽃잎 맞음·핌 소리, 핌 진동', () => {
    vi.useFakeTimers()
    render(<SunflowerDrop />)
    bloomGardenOne()
    act(() => void vi.advanceTimersByTime(1000))
    expect(FakeCtx.made).toBe(1)
    // 세기 10·11·12 — 첫 조준은 '당기기', 그 뒤 세기가 오를 때마다 틱
    expect(FakeCtx.freqs).toContain(200) // pull
    expect(FakeCtx.freqs).toContain(tickFreq(11))
    expect(FakeCtx.freqs).toContain(tickFreq(12))
    expect(FakeCtx.freqs).toContain(240) // launch
    expect(FakeCtx.freqs).toContain(520) // 꽃잎 맞음
    expect(FakeCtx.freqs).toContain(2093) // 핌 반짝
    expect(vibrate).toHaveBeenCalledWith([20, 40, 30])
    expect(screen.getByTestId('drop-status')).toHaveTextContent('Planted in 1 jump!')
  })

  it('판을 여는 동안 쉬는 틈(warm)에 소리 없이 하나 미리 만들고, 첫 입력은 새로 만들지 않고 그 장치로 소리를 낸다', () => {
    vi.useFakeTimers()
    render(<SunflowerDrop />)
    act(() => void vi.advanceTimersByTime(200))
    expect(FakeCtx.made).toBe(1)
    expect(FakeCtx.freqs).toEqual([])
    bloomGardenOne()
    expect(FakeCtx.made).toBe(1)
    expect(FakeCtx.freqs).toContain(240) // launch
  })

  it('공용 음소거(minigames:muted = 1): 같은 플레이에서 AudioContext 0 · 진동 0, 저장 키는 그 하나뿐', () => {
    localStorage.setItem('minigames:muted', '1')
    vi.useFakeTimers()
    render(<SunflowerDrop />)
    expect(screen.getByTestId('drop-mute')).toHaveAttribute('aria-pressed', 'true')
    bloomGardenOne()
    act(() => void vi.advanceTimersByTime(1000))
    expect(FakeCtx.made).toBe(0)
    expect(FakeCtx.freqs).toEqual([])
    expect(vibrate).not.toHaveBeenCalled()
    expect(Object.keys(localStorage)).toEqual(['minigames:muted'])
  })

  it('음소거 버튼: 다른 게임과 같은 minigames:muted만 쓴다(새 저장 키 0), 켜면 점프해도 조용하다', () => {
    vi.useFakeTimers()
    render(<SunflowerDrop />)
    const btn = screen.getByRole('button', { name: 'Mute sound' })
    fireEvent.click(btn)
    expect(localStorage.getItem('minigames:muted')).toBe('1')
    expect(Object.keys(localStorage)).toEqual(['minigames:muted'])
    expect(screen.getByRole('button', { name: 'Unmute sound' })).toHaveAttribute('aria-pressed', 'true')
    bloomGardenOne()
    act(() => void vi.advanceTimersByTime(1000))
    expect(FakeCtx.freqs).toEqual([])
    expect(vibrate).not.toHaveBeenCalled()
  })
})

describe('SunflowerDrop 소리가 한꺼번에 몰려 나지 않게(리뷰)', () => {
  it('탭이 숨은 동안 남은 점프 효과음·진동은 버린다 — 돌아와도 한꺼번에 나지 않는다', () => {
    vi.useFakeTimers()
    render(<SunflowerDrop />)
    bloomGardenOne()
    expect(FakeCtx.freqs).toContain(240) // 발사는 점프 순간(숨기 전)
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    act(() => void vi.advanceTimersByTime(1000))
    expect(FakeCtx.freqs).not.toContain(2093) // 핌 소리는 숨은 동안 버림
    expect(vibrate).not.toHaveBeenCalledWith([20, 40, 30]) // 핌 진동도(맞음 진동은 숨기 전 점프 순간)
  })

  it('사용자 활성화 전 멈춘 오디오에는 당기기·틱을 쌓지 않고, 활성화 뒤 점프는 깨워서 낸다', () => {
    FakeCtx.startState = 'suspended'
    const ua = { hasBeenActive: false }
    Object.defineProperty(navigator, 'userActivation', { configurable: true, value: ua })
    render(<SunflowerDrop />)
    const pad = screen.getByTestId('drop-pad')
    pad.focus()
    for (let i = 0; i < 3; i++) fireEvent.keyDown(pad, { key: 'ArrowUp' })
    expect(FakeCtx.made).toBe(1)
    expect(FakeCtx.freqs).toEqual([])
    ua.hasBeenActive = true
    const before = FakeCtx.resumed
    fireEvent.keyDown(pad, { key: 'Enter' })
    expect(FakeCtx.freqs).toContain(240)
    expect(FakeCtx.resumed).toBeGreaterThan(before)
  })
})

describe('SunflowerDrop 핌 연출과 줄인 움직임(카드 761 D1)', () => {
  it('줄인 움직임: 큰 글자·화분 불빛(정보)은 남고, 입자·튀기·통통·흔들림 클래스는 0', () => {
    const { container } = render(<SunflowerDrop />)
    bloomGardenOne()
    expect(screen.getByTestId('drop-cheer')).toHaveTextContent('Bloomed in 1 jump!')
    expect(container.querySelectorAll('.dfx-p, .dfx-ring, .dfx-flash, .dfx-pop, .dfx-hop, .dfx-cheer')).toHaveLength(0)
    expect(container.querySelector('[data-kind="sun"]')).toHaveAttribute('data-verdict', 'bloom')
  })

  it('움직임 켬: 비행·밀림·떨어짐이 끝나면 화분 번쩍임·빛 링·꽃잎 입자·해바라기 튀기·말랑 통통·큰 글자', () => {
    setReduced(false)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    const { container } = render(<SunflowerDrop />)
    bloomGardenOne()
    // 점프 직후엔 아직 비행 중 — 판정 연출 없음
    expect(container.querySelector('.dfx-pop')).toBeNull()
    for (let i = 0; i < 160; i++) act(() => void vi.advanceTimersByTime(16))
    expect(screen.getByTestId('drop-status')).toHaveTextContent('Planted in 1 jump!')
    expect(container.querySelector('[data-kind="sun"]')).toHaveClass('dfx-pop')
    expect(container.querySelectorAll('.dfx-p').length).toBeGreaterThanOrEqual(24)
    expect(container.querySelectorAll('.dfx-ring')).toHaveLength(2)
    expect(container.querySelector('.dfx-flash')).not.toBeNull()
    expect(container.querySelector('.dfx-hop')).not.toBeNull()
    expect(screen.getByTestId('drop-cheer')).toHaveClass('dfx-cheer')
  })

  it('빗나감: 땅(80°·9)은 Missed!, 구름 턱(59°·15)은 Bonk! — 판 위 짧은 말, 점프는 하나씩 줄고 판은 이어진다', () => {
    render(<SunflowerDrop />)
    const pad = screen.getByTestId('drop-pad')
    pad.focus()
    fireEvent.keyDown(pad, { key: 'Enter' }) // 처음 키보드 조준 80°·9
    expect(screen.getByTestId('drop-word')).toHaveTextContent('Missed!')
    for (let i = 0; i < 21; i++) fireEvent.keyDown(pad, { key: 'ArrowRight' })
    for (let i = 0; i < 6; i++) fireEvent.keyDown(pad, { key: 'ArrowUp' })
    expect(screen.getByTestId('drop-status')).toHaveTextContent('Angle 59° · Power 15')
    fireEvent.keyDown(pad, { key: 'Enter' })
    expect(screen.getByTestId('drop-word')).toHaveTextContent('Bonk!')
    expect(screen.getByTestId('drop-jumps')).toHaveAttribute('aria-label', '1 of 3 jumps left')
  })
})

describe('SunflowerDrop 리마스터: 직접 드래그·히트스톱·예외 안전 오디오(카드 761)', () => {
  it('판 위 말랑이 근처(drop-mallang-grab)에서 직접 당겨 조준(고무줄·각도/세기 배지·틱 소리) 및 발사 가능, 저장 키 0', () => {
    vi.useFakeTimers()
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      () => ({ x: 0, y: 0, width: 390, height: 364, top: 0, left: 0, right: 390, bottom: 364, toJSON: () => ({}) }) as DOMRect,
    )
    render(<SunflowerDrop />)
    const grab = screen.getByTestId('drop-mallang-grab')
    fireEvent.pointerDown(grab, { pointerId: 11, pointerType: 'mouse', clientX: 120, clientY: 300 })
    fireEvent.pointerMove(grab, { pointerId: 11, pointerType: 'mouse', clientX: 100, clientY: 390 })
    expect(screen.getByTestId('drop-sling')).toBeInTheDocument()
    expect(screen.getByTestId('drop-aim-pill')).toHaveTextContent(/\d+° · \d+/)
    expect(FakeCtx.freqs).toContain(200) // pull
    fireEvent.pointerMove(grab, { pointerId: 11, pointerType: 'mouse', clientX: 98, clientY: 420 })
    fireEvent.pointerUp(grab, { pointerId: 11, pointerType: 'mouse', clientX: 98, clientY: 420 })
    act(() => void vi.advanceTimersByTime(1000))
    expect(FakeCtx.freqs).toContain(240) // launch
    expect(screen.getByTestId('drop-jumps')).toHaveAttribute('aria-label', '2 of 3 jumps left')
    expect(localStorage.length).toBe(0)
    vi.restoreAllMocks()
  })

  it('AudioContext 미지원·예외·vibrate 예외 환경에서도 100% 무오류로 플레이·개화한다', () => {
    delete (window as unknown as { AudioContext?: unknown }).AudioContext
    Object.defineProperty(navigator, 'vibrate', {
      value: () => {
        throw new Error('blocked')
      },
      configurable: true,
      writable: true,
    })
    vi.useFakeTimers()
    render(<SunflowerDrop />)
    expect(() => {
      bloomGardenOne()
      act(() => void vi.advanceTimersByTime(1000))
    }).not.toThrow()
    expect(screen.getByTestId('drop-status')).toHaveTextContent('Planted in 1 jump!')
  })

  it('AudioContext 생성·오실레이터·resume이 예외/reject를 던져도 게임 진행과 개화가 끊기지 않는다', () => {
    class BrokenCtx {
      currentTime = 0
      sampleRate = 8000
      state = 'running'
      destination = {}
      createGain() {
        return { gain: { value: 0 }, connect: () => ({}) }
      }
      createOscillator() {
        throw new Error('oscillator failed')
      }
      resume() {
        return Promise.reject(new Error('resume blocked'))
      }
      suspend() {
        return Promise.reject(new Error('suspend blocked'))
      }
      close() {
        return Promise.resolve()
      }
    }
    ;(window as unknown as { AudioContext: unknown }).AudioContext = BrokenCtx
    vi.useFakeTimers()
    render(<SunflowerDrop />)
    expect(() => {
      bloomGardenOne()
      act(() => void vi.advanceTimersByTime(1000))
    }).not.toThrow()
    expect(screen.getByTestId('drop-status')).toHaveTextContent('Planted in 1 jump!')
  })

  it('움직임 켬: 블록 충돌 순간 ImpactBurst가 뜨고 개화 후 리본·선버스트·빛기둥 플레어·여운 결과 버튼이 붙는다', () => {
    setReduced(false)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
    const { container } = render(<SunflowerDrop />)
    bloomGardenOne()
    let sawImpact = false
    for (let i = 0; i < 180; i++) {
      act(() => void vi.advanceTimersByTime(16))
      if (container.querySelector('[data-testid="drop-impact"]')) sawImpact = true
    }
    expect(sawImpact).toBe(true)
    expect(container.querySelector('.dfx-beam-flare')).not.toBeNull()
    expect(container.querySelector('.dfx-sunburst')).not.toBeNull()
    expect(container.querySelector('.dfx-ribbon')).not.toBeNull()
    expect(screen.getByTestId('drop-result')).toHaveClass('dfx-result-in')
  })

  it('우클릭(button 2)은 조준 드래그를 시작하지 않고, 드래그 중 window blur·lostpointercapture 발생 시 고착 없이 해제되어 다음 좌클릭 드래그가 정상 동작한다', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      () => ({ x: 0, y: 0, width: 390, height: 364, top: 0, left: 0, right: 390, bottom: 364, toJSON: () => ({}) }) as DOMRect,
    )
    render(<SunflowerDrop />)
    const grab = screen.getByTestId('drop-mallang-grab')
    const pad = screen.getByTestId('drop-pad')

    // 1) 우클릭(button: 2)은 grab·pad 모두 조준을 시작하지 않음
    for (const target of [grab, pad]) {
      fireEvent.pointerDown(target, { pointerId: 21, pointerType: 'mouse', button: 2, clientX: 120, clientY: 300 })
      fireEvent.pointerMove(target, { pointerId: 21, pointerType: 'mouse', clientX: 100, clientY: 390 })
      expect(screen.queryByTestId('drop-sling')).toBeNull()
      expect(screen.getByTestId('drop-status')).toHaveTextContent('Press here, pull back and let go to make Mallang jump.')
    }

    // 2) 좌클릭 드래그 중 window blur → 조준 해제 + 다음 좌클릭 드래그 정상 동작
    fireEvent.pointerDown(grab, { pointerId: 22, pointerType: 'mouse', button: 0, clientX: 120, clientY: 300 })
    fireEvent.pointerMove(grab, { pointerId: 22, pointerType: 'mouse', clientX: 100, clientY: 390 })
    expect(screen.getByTestId('drop-sling')).toBeInTheDocument()
    fireEvent.blur(window)
    expect(screen.queryByTestId('drop-sling')).toBeNull()
    expect(screen.getByTestId('drop-status')).toHaveTextContent('Press here, pull back and let go to make Mallang jump.')

    // 3) 다음 좌클릭 드래그 후 lostpointercapture → 조준 해제 + 다시 좌클릭 드래그 정상 동작
    fireEvent.pointerDown(pad, { pointerId: 23, pointerType: 'mouse', button: 0, clientX: 120, clientY: 300 })
    fireEvent.pointerMove(pad, { pointerId: 23, pointerType: 'mouse', clientX: 100, clientY: 390 })
    expect(screen.getByTestId('drop-sling')).toBeInTheDocument()
    fireEvent(pad, Object.assign(new Event('lostpointercapture', { bubbles: true }), { pointerId: 23 }))
    expect(screen.queryByTestId('drop-sling')).toBeNull()

    fireEvent.pointerDown(grab, { pointerId: 24, pointerType: 'mouse', button: 0, clientX: 120, clientY: 300 })
    fireEvent.pointerMove(grab, { pointerId: 24, pointerType: 'mouse', clientX: 100, clientY: 390 })
    expect(screen.getByTestId('drop-sling')).toBeInTheDocument()
    fireEvent.pointerUp(grab, { pointerId: 24, pointerType: 'mouse', clientX: 100, clientY: 390 })
    expect(screen.getByTestId('drop-jumps')).toHaveAttribute('aria-label', '2 of 3 jumps left')
    vi.restoreAllMocks()
  })

  it('AudioContext 생성 직후 createGain이 예외를 던지면 생성된 컨텍스트를 close로 정리하고 무오류로 진행한다', () => {
    let closed = 0
    class GainFailCtx {
      state = 'running'
      destination = {}
      createGain() {
        throw new Error('gain failed')
      }
      close() {
        closed++
        return Promise.resolve()
      }
    }
    ;(window as unknown as { AudioContext: unknown }).AudioContext = GainFailCtx
    render(<SunflowerDrop />)
    expect(() => bloomGardenOne()).not.toThrow()
    expect(closed).toBeGreaterThanOrEqual(1)
    expect(screen.getByTestId('drop-status')).toHaveTextContent('Planted in 1 jump!')
  })
})
