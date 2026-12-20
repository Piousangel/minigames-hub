import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { challengeQuery } from '@/lib/challenge'
import { createGame, judge, prevCard, reduce, type HunchAction, type HunchState } from '@/lib/games/hunch/engine'

// 카드 798 2차(톤·그림·보상) — 그림·연출이 바뀌어도 같은 시드·같은 입력이면 같은 규칙·결과,
// 판정·예측·규칙 깸 순간의 판 위 반응(도장·알갱이·오르는 음·진동), 움직임 줄이기·음소거 분기.

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
const sound = { play: vi.fn(), warm: vi.fn(), toggleMuted: vi.fn(), muted: false }
vi.mock('@/lib/sound/useGameSound', () => ({ useGameSound: () => sound }))

import { GameHunch } from './GameHunch'
import { BUZZ, streakPitch } from './hunchFeel'

const KEY = 'best:hunch'
const SEED = 424242
const END = { timeout: 3000 }

const realMatchMedia = window.matchMedia
function setReduced(on: boolean) {
  window.matchMedia = (query: string) =>
    ({ matches: on && query.includes('reduce'), media: query, onchange: null, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as MediaQueryList
}

const vibrate = vi.fn(() => true)

beforeEach(() => {
  localStorage.clear()
  sound.play.mockClear()
  sound.warm.mockClear()
  sound.muted = false
  vibrate.mockClear()
  Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true })
  setReduced(false)
  window.history.replaceState(null, '', `/hunch?${challengeQuery({ seed: SEED, score: 50, name: 'Ana' })}`)
})
afterEach(() => {
  window.matchMedia = realMatchMedia
  delete (navigator as { vibrate?: unknown }).vibrate
  window.history.replaceState(null, '', '/')
})

/** UI와 같은 시드의 엔진을 나란히 움직인다(엔진이 각 예측의 정답을 알려 준다) */
function driver() {
  let mirror: HunchState = createGame(SEED)
  const step = (a: HunchAction) => {
    mirror = reduce(mirror, a)
  }
  return {
    get state() {
      return mirror
    },
    test(i: number) {
      const card = screen.getAllByTestId('hunch-card')[i]
      fireEvent.click(card)
      fireEvent.click(card)
      step({ type: 'play', index: i })
    },
    predict() {
      fireEvent.click(screen.getByTestId('hunch-predict'))
      step({ type: 'predict' })
    },
    answer(correct: boolean) {
      const truth = judge(mirror.stages[mirror.stageIndex].ruleId, prevCard(mirror), mirror.probe!.id)
      const accept = correct ? truth : !truth
      fireEvent.click(screen.getByTestId(accept ? 'hunch-accept' : 'hunch-reject'))
      step({ type: 'answer', accept })
    },
    async nextStage() {
      fireEvent.click(await screen.findByRole('button', { name: /Next rule/ }, END))
      step({ type: 'nextStage' })
    },
  }
}

const lineCards = () => screen.getByTestId('hunch-line').querySelectorAll('[data-uid]')
const snapshot = () => ({
  score: screen.getByTestId('score').textContent,
  tests: screen.getByTestId('tests').textContent,
  line: [...lineCards()].map((e) => e.getAttribute('data-uid')).join(','),
  lives: screen.getByTestId('hunch-lives').getAttribute('aria-label'),
  streak: screen.getByTestId('hunch-streak').getAttribute('aria-label'),
})

/** 단계마다 시험 2장 → 예측(1단계 셋째 답은 일부러 틀림) → 판 끝까지. 걸음마다 화면 숫자·줄을 적는다. */
async function playScript(): Promise<{ steps: ReturnType<typeof snapshot>[]; final: HunchState }> {
  const r = render(<GameHunch storageKey={KEY} />)
  const d = driver()
  const steps: ReturnType<typeof snapshot>[] = []
  let wrongOnce = false
  for (let g = 0; g < 200 && d.state.phase !== 'won' && d.state.phase !== 'lost'; g++) {
    if (d.state.phase === 'stageClear') await d.nextStage()
    else if (d.state.phase === 'test') {
      if (d.state.tests < 2) d.test(g % 4)
      else d.predict()
    } else {
      const wrong = !wrongOnce && d.state.stageIndex === 0 && d.state.streak === 2
      if (wrong) wrongOnce = true
      d.answer(!wrong)
    }
    steps.push(snapshot())
  }
  const final = d.state
  r.unmount()
  return { steps, final }
}

describe('같은 시드·같은 입력 = 같은 규칙·결과(그림·연출과 무관)', () => {
  it('움직임 줄이기 켜고 끄고 걸음마다 같은 점수·시험 수·줄·목숨·연속, 엔진만 돌린 결과와도 같다', async () => {
    const a = await playScript()
    expect(a.final.phase).toBe('won')
    expect(a.steps.at(-1)!.score).toContain(String(a.final.score))
    expect(a.final.wrong).toBe(1) // 일부러 틀린 한 번이 실제로 들어간 판
    setReduced(true)
    const b = await playScript()
    expect(b.steps).toEqual(a.steps)
    expect(b.final).toEqual(a.final)
  })
})

describe('판정 순간 반응 — 카드 도장·알갱이·소리·진동', () => {
  it('시험 카드: 맞으면 줄에 붙고 둥근 ✓ 도장 + 잎, 안 맞으면 아래 매달리고 둥근 ✗ 도장 + 먼지', () => {
    render(<GameHunch storageKey={KEY} />)
    const d = driver()
    let sawYes = false
    let sawNo = false
    for (let i = 0; i < 8 && !(sawYes && sawNo); i++) {
      d.test(i % 4)
      const v = d.state.lastVerdict!
      const card = screen.getByTestId('hunch-line').querySelector(`[data-uid="${v.uid}"]`)!
      expect(card).not.toBeNull()
      const seal = card.querySelector('[data-seal]')!
      expect(seal.getAttribute('data-seal')).toBe(v.accepted ? 'yes' : 'no')
      expect(card.querySelector(`[data-hn-bits="${v.accepted ? 'accept' : 'reject'}"]`)).not.toBeNull()
      expect(sound.play).toHaveBeenLastCalledWith(v.accepted ? 'match' : 'mismatch')
      expect(vibrate).toHaveBeenLastCalledWith(v.accepted ? BUZZ.accept : BUZZ.reject)
      // 도장은 방금 판정된 카드 하나에만
      expect(screen.getByTestId('hunch-line').querySelectorAll('[data-seal]')).toHaveLength(1)
      if (v.accepted) sawYes = true
      else sawNo = true
    }
    expect(sawYes && sawNo).toBe(true)
  })

  it('예측 맞힘: 별 도장 + 새싹이 하나씩 돋고 맞힘 음이 연속마다 오른다, 틀리면 톱니 ✗ 도장', () => {
    render(<GameHunch storageKey={KEY} />)
    const d = driver()
    d.test(0)
    d.predict()
    const pitches: number[] = []
    for (let k = 1; k <= 3; k++) {
      d.answer(true)
      const call = sound.play.mock.calls.at(-1)!
      expect(call[0]).toBe('merge')
      pitches.push((call[1] as { pitch: number }).pitch)
      expect(pitches.at(-1)).toBeCloseTo(streakPitch(k), 6)
      const v = d.state.lastVerdict!
      expect(screen.getByTestId('hunch-line').querySelector(`[data-uid="${v.uid}"] [data-seal]`)!.getAttribute('data-seal')).toBe('star')
      expect(screen.getByTestId('hunch-streak').querySelectorAll('[data-filled]')).toHaveLength(k)
      expect(vibrate).toHaveBeenLastCalledWith(BUZZ.correct)
    }
    expect(pitches[1]).toBeGreaterThan(pitches[0])
    expect(pitches[2]).toBeGreaterThan(pitches[1])
    d.answer(false)
    const v = d.state.lastVerdict!
    expect(screen.getByTestId('hunch-line').querySelector(`[data-uid="${v.uid}"] [data-seal]`)!.getAttribute('data-seal')).toBe('oops')
    expect(screen.getByTestId('hunch-lives').querySelectorAll('[data-alive]')).toHaveLength(2)
    expect(vibrate).toHaveBeenLastCalledWith(BUZZ.wrong)
    expect(sound.play).toHaveBeenLastCalledWith('error')
  })

  it('규칙 깸(단계 클리어): 수락 카드 반짝임과 줄 위 규칙 도장이 먼저 찍힌 뒤 클리어 상자가 뜨고, 다음 단계로 가면 사라진다', async () => {
    render(<GameHunch storageKey={KEY} />)
    const d = driver()
    d.test(0)
    d.predict()
    for (let k = 0; k < 5; k++) d.answer(true)
    expect(d.state.phase).toBe('stageClear')
    const stamp = screen.getByTestId('hunch-end-stamp')
    expect(stamp).toHaveAttribute('data-brief')
    expect(stamp).toHaveTextContent('Rule cracked')
    expect(document.querySelector('[data-hn-bits="crack"]')).not.toBeNull()
    expect(screen.getByTestId('hunch-line').querySelectorAll('[data-hn-shimmer="1"]').length).toBeGreaterThan(0)
    // 도장·반짝임 직후(0ms)에는 클리어 상자가 아직 뜨지 않는다
    expect(screen.queryByTestId('hunch-stage-clear')).not.toBeInTheDocument()
    expect(vibrate).toHaveBeenLastCalledWith(BUZZ.crack)
    expect(sound.play).toHaveBeenLastCalledWith('win')
    expect(await screen.findByTestId('hunch-stage-clear', {}, END)).toHaveTextContent('Rule cracked')
    await d.nextStage()
    expect(screen.queryByTestId('hunch-end-stamp')).not.toBeInTheDocument()
    expect(document.querySelector('[data-seal]')).toBeNull()
  })

  it('예측 맞힘: 예측 카드가 줄 제자리로 날아붙는 궤적(data-hn-fly)이 붙는다', () => {
    render(<GameHunch storageKey={KEY} />)
    const d = driver()
    d.test(0)
    d.predict()
    d.answer(true)
    const v = d.state.lastVerdict!
    const landed = screen.getByTestId('hunch-line').querySelector(`[data-uid="${v.uid}"]`)!
    expect(landed).toHaveAttribute('data-hn-fly', '1')
    expect(landed.getAttribute('style')).toContain('--fly-y')
  })

  it('패배 시 규칙 공개와 함께 줄에서 규칙에 맞는 카드만 강조 표시한다', () => {
    render(<GameHunch storageKey={KEY} />)
    const d = driver()
    d.test(0)
    d.test(1)
    for (let w = 0; w < 3 && d.state.phase !== 'lost'; w++) {
      if (d.state.phase === 'test') d.predict()
      d.answer(false)
    }
    expect(d.state.phase).toBe('lost')
    expect(screen.getByTestId('hunch-end-stamp')).toHaveAttribute('data-tone', 'lose')
    const matched = screen.getByTestId('hunch-line').querySelectorAll('[data-rule-match="true"]')
    expect(matched.length).toBeGreaterThan(0)
    expect(screen.getByTestId('hunch-line').querySelectorAll('[data-hn-match-badge]').length).toBe(matched.length)
  })

  it('카드 포인터 입력·키보드 탐색에서도 warm()이 호출된다', () => {
    render(<GameHunch storageKey={KEY} />)
    sound.warm.mockClear()
    fireEvent.pointerDown(screen.getByTestId('hunch-board'))
    expect(sound.warm).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(screen.getByTestId('hunch-board'), { key: 'ArrowRight' })
    expect(sound.warm).toHaveBeenCalledTimes(2)
  })
})

describe('움직임 줄이기·음소거', () => {
  it('움직임 줄이기: 카드 도장·알갱이·비행·반짝임·단계 클리어 도장 없음, 클리어 상자와 끝 결과 창은 0ms 즉시, 소리·진동은 그대로', () => {
    setReduced(true)
    render(<GameHunch storageKey={KEY} />)
    const d = driver()
    d.test(0)
    expect(document.querySelector('[data-seal]')).toBeNull()
    expect(document.querySelector('[data-hn-bits]')).toBeNull()
    expect(vibrate).toHaveBeenCalled()
    d.predict()
    for (let k = 0; k < 5; k++) d.answer(true)
    expect(d.state.phase).toBe('stageClear')
    expect(screen.queryByTestId('hunch-end-stamp')).not.toBeInTheDocument()
    expect(document.querySelector('[data-hn-bits]')).toBeNull()
    expect(document.querySelector('[data-hn-fly]')).toBeNull()
    expect(document.querySelector('[data-hn-shimmer]')).toBeNull()
    expect(screen.getByTestId('hunch-stage-clear')).toHaveTextContent('Rule cracked')
    expect(sound.play).toHaveBeenLastCalledWith('win')
    expect(vibrate).toHaveBeenLastCalledWith(BUZZ.crack)
  })

  it('움직임 줄이기 패배: 결과 창이 지연 없이 즉시 뜨고 규칙 일치 카드는 정적 강조를 유지한다', () => {
    setReduced(true)
    render(<GameHunch storageKey={KEY} />)
    const d = driver()
    d.test(0)
    d.test(1)
    for (let w = 0; w < 3 && d.state.phase !== 'lost'; w++) {
      if (d.state.phase === 'test') d.predict()
      d.answer(false)
    }
    expect(d.state.phase).toBe('lost')
    // 지연 0ms로 즉시 표시
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.getByTestId('hunch-line').querySelectorAll('[data-rule-match="true"]').length).toBeGreaterThan(0)
  })

  it('음소거면 진동도 없다(그림 반응은 그대로)', () => {
    sound.muted = true
    render(<GameHunch storageKey={KEY} />)
    const d = driver()
    d.test(0)
    d.predict()
    d.answer(true)
    expect(vibrate).not.toHaveBeenCalled()
    expect(document.querySelector('[data-seal]')).not.toBeNull()
  })
})

describe('카드 그림 — 무늬는 모양으로도 갈리고, 판 안 글자는 13px 이상', () => {
  it('손패·줄 카드 무늬는 SVG(글리프 ♠♥♦♣ 글자 없음), 거절 카드 순위도 13px 이상', () => {
    render(<GameHunch storageKey={KEY} />)
    const d = driver()
    for (let i = 0; i < 6; i++) d.test(i % 4)
    const board = screen.getByTestId('hunch-board')
    const faces = board.querySelectorAll('.hn-card')
    expect(faces.length).toBeGreaterThan(8)
    for (const f of faces) {
      expect(f.textContent).not.toMatch(/[♠♥♦♣]/)
      expect(f.querySelectorAll('svg[data-suit]').length).toBeGreaterThanOrEqual(2)
    }
    // 판 안의 글자 요소는 모두 13px 이상(인라인 font-size가 있는 것)
    for (const el of board.querySelectorAll<HTMLElement>('[style*="font-size"]')) {
      expect(parseFloat(el.style.fontSize), el.textContent ?? '').toBeGreaterThanOrEqual(13)
    }
    // 모양이 다른 무늬 넷(잎·딸기 하트·꽃봉오리·클로버)이 서로 다른 그림이다
    const suits = new Set([...board.querySelectorAll('svg[data-suit]')].map((s) => s.getAttribute('data-suit')))
    expect(suits.size).toBeGreaterThanOrEqual(2)
  })
})
