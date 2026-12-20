import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { MIRROR, loadLevel, starsFor, step, type Direction, type GameState } from '@/lib/games/duplex/engine'

// 카드 826 2차(거울 연못 정원·손맛) — 그림·연출이 바뀌어도 이동·수·기록은 엔진 그대로(움직임 줄이기 켜고 꺼도), 연타는 밀리거나 꼬이지 않는다,
// 막힘·꽃씨·화분 도착·풀이 연출과 소리, 움직임 줄이기 분기.

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
const sound = { play: vi.fn(), warm: vi.fn(), toggleMuted: vi.fn(), muted: false }
vi.mock('@/lib/sound/useGameSound', () => ({ useGameSound: () => sound }))

import { GameDuplex } from './GameDuplex'
import { BUMP_PITCH, GLIDE_MS, RESULT_DELAY_MS, glideMs } from './duplexFeel'
import { REDUCED_RESULT_MS } from './endReveal'

const KEY = 'best:duplex'
const KEYS: Record<Direction, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }
const LABEL: Record<Direction, string> = { up: 'Move up', down: 'Move down', left: 'Move left', right: 'Move right' }

const realMatchMedia = window.matchMedia
function setReduced(on: boolean) {
  window.matchMedia = ((q: string) => ({
    matches: on && q.includes('reduce'),
    media: q,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia
}

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms)
  })

const you = () => screen.getByTestId('duplex-you')
const echo = () => screen.getByTestId('duplex-echo')
const at = (el: HTMLElement) => ({ row: Number(el.dataset.row), col: Number(el.dataset.col) })
const moves = () => Number(screen.getByTestId('moves').textContent)
const key = (d: Direction) => fireEvent.keyDown(window, { key: KEYS[d] })
const pad = (d: Direction) => fireEvent.click(screen.getByRole('button', { name: LABEL[d] }))
const toLevel = (n: number) => {
  for (let i = 1; i < n; i++) fireEvent.click(screen.getByRole('button', { name: 'Next level' }))
}
/** 이번 수 동작 층(hop·slide·bump) */
const anim = (el: HTMLElement) => el.querySelector<HTMLElement>('.dux-hop, .dux-slide, [class*="dux-bump-"]')
/** 고슴도치 그림을 감싼 층(보는 쪽·거울 행렬) */
const sprite = (el: HTMLElement) => el.querySelector<HTMLElement>('[style*="scaleX"]')!
const fx = (name: string) => document.querySelectorAll(`[data-fx="${name}"]`)
const played = (name: string) => sound.play.mock.calls.filter(([n]) => n === name).length

describe('GameDuplex 2차 — 미끄러짐·연타·막힘·꽃씨·화분·꽃', { timeout: 30000 }, () => {
  beforeEach(() => {
    localStorage.clear()
    sound.play.mockClear()
    setReduced(false)
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    window.matchMedia = realMatchMedia
  })

  it('한 번 누르면 둘이 같이 미끄러진다: 상태(칸)는 바로 새 칸, 그림은 transition으로 — 순간이동 0', () => {
    render(<GameDuplex storageKey={KEY} />)
    expect(at(you())).toEqual({ row: 1, col: 1 })
    expect(you().style.transform).toBe('translate(100%, 100%)')
    key('right')
    expect(at(you())).toEqual({ row: 1, col: 2 })
    expect(at(echo())).toEqual({ row: 1, col: 4 })
    expect(you().style.transform).toBe('translate(200%, 100%)')
    expect(you().style.transition).toBe(`transform ${GLIDE_MS}ms cubic-bezier(.22,.8,.32,1)`)
    expect(echo().style.transition).toContain(`${GLIDE_MS}ms`)
    // 종종걸음(한 칸 깡충) 동작은 두 고슴도치 모두
    expect(anim(you())!.className).toContain('dux-hop')
    expect(anim(echo())!.className).toContain('dux-hop')
  })

  it('연타: 미끄러지는 중의 누름도 모두 바로 반영 — 수·두 자리가 엔진 재생과 매번 같고 밀리거나 꼬이지 않는다(키·패드 섞어서)', () => {
    render(<GameDuplex storageKey={KEY} />)
    toLevel(5) // Twin Crumbs(par 8)
    const path: Direction[] = ['right', 'right', 'right', 'down', 'down', 'left', 'left', 'left']
    let s: GameState = loadLevel(4)
    path.forEach((d, i) => {
      if (i % 2) pad(d)
      else key(d)
      s = step(s, d)
      // 일부는 시간을 전혀 안 흘리고(같은 틱 연타), 일부는 미끄러짐 한가운데(40ms)에서 다음 누름
      if (i % 3 === 1) advance(40)
      expect(moves(), `수 ${i + 1}`).toBe(s.moves)
      expect(at(you()), `You ${i + 1}`).toEqual(s.you)
      expect(at(echo()), `Echo ${i + 1}`).toEqual(s.echo)
    })
    expect(screen.getByTestId('duplex-board')).toHaveAttribute('data-end')
    expect(localStorage.getItem(`${KEY}:lvl4:moves`)).toBe('8')
    expect(starsFor(8, s.par)).toBe(3)
    // 푼 뒤의 연타는 아무것도 바꾸지 않는다
    key('up')
    key('right')
    expect(moves()).toBe(8)
  })

  it("둘 다 막힘: 수 그대로, 낮은 '쿵'(예전 'error' 대신), 두 고슴도치가 벽에 코를 박고 부딪힌 생울타리가 흔들린다 — 다시 누르면 새로", () => {
    render(<GameDuplex storageKey={KEY} />)
    key('up')
    expect(moves()).toBe(0)
    expect(played('bump')).toBe(1)
    expect(played('error')).toBe(0)
    expect(fx('bump')).toHaveLength(2)
    expect(fx('wall')).toHaveLength(2)
    expect(anim(you())!.className).toContain('dux-bump-up')
    expect(anim(echo())!.className).toContain('dux-bump-up')
    // 생울타리 흔들림은 막은 칸(위 줄) 자리
    const walls = [...fx('wall')].map((el) => (el as HTMLElement).style.top)
    expect(new Set(walls)).toEqual(new Set(['0%']))
    const before = fx('bump')[0]
    const name0 = anim(you())!.dataset.anim
    const hog0 = you().querySelector('[data-part="hog"]')
    key('up')
    expect(played('bump')).toBe(2)
    expect(before.isConnected).toBe(false)
    // 같은 동작을 처음부터 다시(a·b 이름 번갈아) — 고슴도치 그림은 새로 만들지 않는다(누름마다 그리는 일을 줄인다)
    expect(name0).toMatch(/^dux-bump-up-[ab]$/)
    expect(anim(you())!.dataset.anim).toMatch(/^dux-bump-up-[ab]$/)
    expect(anim(you())!.dataset.anim).not.toBe(name0)
    expect(you().querySelector('[data-part="hog"]')).toBe(hog0)
    expect(moves()).toBe(0)
  })

  it("한쪽만 막힘(L14 대각): 막힌 You는 '톡'(tick), Echo는 제 화분에 앉아 'match'·해바라기 고리 — 판은 안 끝남", () => {
    localStorage.setItem(`${KEY}:solved`, JSON.stringify(Array.from({ length: 17 }, (_, i) => i)))
    render(<GameDuplex storageKey={KEY} />)
    toLevel(14)
    key('up')
    expect(moves()).toBe(1)
    expect(sound.play).toHaveBeenCalledWith('tick', { pitch: BUMP_PITCH })
    expect(played('match')).toBe(1)
    expect(fx('bump')).toHaveLength(1)
    expect((fx('bump')[0] as HTMLElement).dataset.who).toBe('you')
    expect(fx('arrive')).toHaveLength(1)
    expect(screen.getByTestId('duplex-pot-echo').querySelector('[data-lit]')).not.toBeNull()
    expect(screen.getByTestId('duplex-pot-you').querySelector('[data-lit]')).toBeNull()
    expect(screen.getByTestId('duplex-board')).not.toHaveAttribute('data-end')
    // 화분에 앉은 Echo는 바로 선다(대각 거울로 옆으로 누운 그림 대신)
    expect(sprite(echo()).style.transform).toMatch(/^scaleX\(-?1\)$/)
  })

  it("꽃씨: 'eat'·주운 자리 터짐·You 화분에 새싹이 하나씩(최대 3)", () => {
    render(<GameDuplex storageKey={KEY} />)
    toLevel(5)
    const sprouts = () => screen.getByTestId('duplex-pot-you').querySelectorAll('[data-part="sprout"]').length
    expect(document.querySelectorAll('[data-part="seed"]')).toHaveLength(2)
    expect(sprouts()).toBe(0)
    key('right')
    expect(played('eat')).toBe(1)
    expect(fx('seed')).toHaveLength(1)
    expect(sprouts()).toBe(1)
    expect(document.querySelectorAll('[data-part="seed"]')).toHaveLength(1)
    key('right')
    expect(fx('seed')).toHaveLength(0)
    key('right')
    expect(fx('seed')).toHaveLength(1)
    expect(sprouts()).toBe(2)
  })

  it('풀면: 두 화분에 꽃(data-home 둘)·꽃잎·연못 물결·깡충(누름이 그려진 다음 프레임부터), 결과 창은 RESULT_DELAY_MS 뒤', () => {
    render(<GameDuplex storageKey={KEY} />)
    key('right')
    expect(document.querySelectorAll('[data-home]')).toHaveLength(2)
    // 풀이 누름의 첫 프레임은 가볍게: 꽃·꽃잎·물결·깡충은 아직(두 프레임 뒤 붙는다 — 애니메이션 지연 150·400ms 안)
    expect(document.querySelectorAll('[data-part="bloom"]')).toHaveLength(0)
    expect(fx('petals')).toHaveLength(0)
    expect(fx('ripple')).toHaveLength(0)
    expect(you().querySelector('.dux-happy')).toBeNull()
    advance(40)
    expect(document.querySelectorAll('[data-part="bloom"]')).toHaveLength(2)
    expect(fx('petals')).toHaveLength(2)
    expect(fx('ripple')).toHaveLength(1)
    expect(you().querySelector('.dux-happy')).not.toBeNull()
    // 꽃은 판 위 보상 — 움직임 있는 판에서는 자라는 애니메이션이 걸려 있다
    expect(document.querySelector('[data-part="bloom"] g')!.getAttribute('style')).toContain('dux-bloom')
    expect(screen.queryByTestId('duplex-win')).toBeNull()
    advance(RESULT_DELAY_MS - 41)
    expect(screen.queryByTestId('duplex-win')).toBeNull()
    advance(1)
    expect(screen.getByTestId('duplex-win')).toBeInTheDocument()
  })

  it('움직임 줄이기: 미끄러짐·동작·연출 없이 같은 칸·같은 수·같은 기록, 꽃은 다 핀 정지 그림, 결과 창은 짧게', () => {
    setReduced(true)
    render(<GameDuplex storageKey={KEY} />)
    key('up')
    expect(played('bump')).toBe(1)
    expect(document.querySelectorAll('[data-fx]')).toHaveLength(0)
    expect(anim(you())).toBeNull()
    key('right')
    expect(at(you())).toEqual(step(loadLevel(0), 'right').you)
    expect(you().style.transition).toBe('none')
    expect(you().dataset.glide).toBe('0')
    expect(anim(you())).toBeNull()
    expect(you().querySelector('.dux-happy')).toBeNull()
    expect(document.querySelectorAll('[data-fx]')).toHaveLength(0)
    expect(document.querySelectorAll('[data-part="bloom"]')).toHaveLength(2)
    expect(document.querySelector('[data-part="bloom"] g')!.getAttribute('style')).toBeNull()
    expect(localStorage.getItem(`${KEY}:lvl0:moves`)).toBe('1')
    advance(REDUCED_RESULT_MS)
    expect(screen.getByTestId('duplex-win')).toBeInTheDocument()
  })

  it('되돌리기: 그림이 제자리로 미끄러져 돌아가고(transition 유지) 연출·새싹도 되돌린다', () => {
    render(<GameDuplex storageKey={KEY} />)
    toLevel(5)
    const start = loadLevel(4)
    key('right')
    expect(fx('seed')).toHaveLength(1)
    fireEvent.keyDown(window, { key: 'z' })
    expect(moves()).toBe(0)
    expect(at(you())).toEqual(start.you)
    expect(at(echo())).toEqual(start.echo)
    expect(you().style.transition).toContain('ms')
    expect(document.querySelectorAll('[data-fx]')).toHaveLength(0)
    expect(screen.getByTestId('duplex-pot-you').querySelectorAll('[data-part="sprout"]')).toHaveLength(0)
  })

  it('다시 하기·레벨 이동은 미끄러지지 않고 새 판 제자리에서 시작(고슴도치 층을 새로)', () => {
    render(<GameDuplex storageKey={KEY} />)
    toLevel(2)
    key('down')
    const old = you()
    fireEvent.keyDown(window, { key: 'r' })
    expect(old.isConnected).toBe(false)
    expect(at(you())).toEqual(loadLevel(1).you)
    expect(moves()).toBe(0)
  })

  it('Echo 그림 = You 그림을 그 판의 거울로 비춘 것(보는 쪽 포함) · 방향 패드 작은 화살표 = 엔진 MIRROR · 패드 44px', () => {
    render(<GameDuplex storageKey={KEY} />)
    expect(sprite(you()).style.transform).toBe('scaleX(1)')
    expect(sprite(echo()).style.transform).toBe('matrix(-1,0,0,1,0,0) scaleX(1)')
    key('left') // L1: 둘 다 막힘 — 그래도 막힌 쪽을 바라본다
    expect(sprite(you()).style.transform).toBe('scaleX(-1)')
    expect(sprite(echo()).style.transform).toBe('matrix(-1,0,0,1,0,0) scaleX(-1)')
    for (const d of ['up', 'down', 'left', 'right'] as Direction[]) {
      const b = screen.getByRole('button', { name: LABEL[d] })
      expect(b.querySelector('[data-part="dpad-glyph"]')!.getAttribute('data-echo')).toBe(MIRROR.horizontal[d])
      expect(b.className).toMatch(/\bh-11\b/)
      expect(b.className).toMatch(/\bw-11\b/)
    }
  })

  it('얼음: 여러 칸을 한 번에 미끄러지면 그만큼 오래(glideMs) 미끄러진다', () => {
    localStorage.setItem(`${KEY}:solved`, JSON.stringify(Array.from({ length: 17 }, (_, i) => i)))
    render(<GameDuplex storageKey={KEY} />)
    toLevel(9) // Frost Drop
    const s0 = loadLevel(8)
    key('down')
    const s1 = step(s0, 'down')
    const cells = Math.abs(s1.you.row - s0.you.row) + Math.abs(s1.you.col - s0.you.col)
    expect(cells).toBeGreaterThan(1)
    expect(you().style.transition).toContain(`${glideMs(cells)}ms`)
    expect(anim(you())!.className).toContain('dux-slide')
  })
})
