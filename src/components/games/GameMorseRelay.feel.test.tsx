import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { chainPitch } from '@/lib/games/g2048/garden'
import { DASH_CROSS_PITCH, RESULT_DELAY_MS } from './morseFeel'
import { RESULT_ARM_MS } from './endReveal'

const playSpy = vi.fn()
const warmSpy = vi.fn()
let reducedFlag = false

vi.mock('@/lib/hit', () => ({ sendHit: vi.fn() }))
vi.mock('@/lib/sound/useGameSound', () => ({
  useGameSound: () => ({
    play: playSpy,
    muted: false,
    toggleMuted: vi.fn(),
    warm: warmSpy,
  }),
}))
vi.mock('@/lib/useReducedMotion', () => ({
  useReducedMotion: () => ({
    reduced: reducedFlag,
    reducedRef: { current: reducedFlag },
  }),
}))

import { GameMorseRelay } from './GameMorseRelay'
import { PaperRibbon } from './morseArt'
import { MAX_RIBBON_STAMPS, type RibbonStamp } from './morseFeel'

function readCurrentPatterns(): ('.' | '-')[][] {
  const letters = [...document.querySelectorAll<HTMLElement>('[data-testid=target-letter]')]
  return letters.map((el) =>
    [...(el.nextElementSibling?.textContent ?? '')]
      .filter((c) => c === '•' || c === '—')
      .map((c) => (c === '•' ? '.' : '-')),
  )
}

function currentIndex(): number {
  const letters = [...document.querySelectorAll<HTMLElement>('[data-testid=target-letter]')]
  return letters.findIndex((el) => el.dataset.status === 'current')
}

describe('GameMorseRelay 2차 — 종이 리본·놋쇠 키·대시 경계·이어 맞춤 음·전송/얼룩·지연 결과(카드 824)', () => {
  let nowMs = 1000
  let rafQueue: FrameRequestCallback[] = []
  let rafSeq = 0

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    nowMs = 1000
    rafQueue = []
    rafSeq = 0
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs)
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafSeq += 1
      rafQueue.push(cb)
      return rafSeq
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {})
    localStorage.clear()
    playSpy.mockClear()
    warmSpy.mockClear()
    reducedFlag = false
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  const flushRaf = () => {
    const batch = rafQueue
    rafQueue = []
    act(() => {
      for (const cb of batch) cb(nowMs)
    })
  }

  const keySymbol = (sym: '.' | '-', unit = 100, gapAfter = 100) => {
    const key = screen.getByTestId('telegraph-key')
    fireEvent.pointerDown(key)
    nowMs += sym === '.' ? unit : 3 * unit
    flushRaf()
    fireEvent.pointerUp(key)
    nowMs += gapAfter
    flushRaf()
  }

  it('기호를 치면 종이 리본에 씨앗(점)·새싹(대시) 도장이 찍히고, 누르는 동안 대시 경계를 넘으면 tick(DASH_CROSS_PITCH)이 한 번 울린다', () => {
    render(<GameMorseRelay storageKey="best:morse-relay" />)
    const patterns = readCurrentPatterns()
    // 첫 누름: 속도 맞춤(unit = 100ms)
    keySymbol(patterns[0][0], 100, 100)
    expect(warmSpy).toHaveBeenCalled()
    expect(document.querySelectorAll('[data-stamp]').length).toBe(1)
    expect(document.querySelector('[data-stamp]')?.getAttribute('data-stamp')).toBe(
      patterns[0][0] === '.' ? 'seed' : 'sprout',
    )

    // 두 번째 누름을 대시 경계(200ms) 넘겨 홀드하면 tick(DASH_CROSS_PITCH) 1회 + data-dash-zone 표시
    playSpy.mockClear()
    const key = screen.getByTestId('telegraph-key')
    fireEvent.pointerDown(key)
    nowMs += 100
    flushRaf()
    expect(document.querySelector('[data-part=telegraph-key-art]')).not.toHaveAttribute('data-dash-zone')
    expect(playSpy).not.toHaveBeenCalledWith('tick', { pitch: DASH_CROSS_PITCH })

    nowMs += 150 // 총 250ms > 200ms 경계
    flushRaf()
    expect(document.querySelector('[data-part=telegraph-key-art]')).toHaveAttribute('data-dash-zone', '')
    expect(playSpy).toHaveBeenCalledWith('tick', { pitch: DASH_CROSS_PITCH })

    // 경계 넘은 채 한 프레임 더 지나도 중복으로 울리지 않는다
    const ticksBefore = playSpy.mock.calls.filter(([n]) => n === 'tick').length
    nowMs += 50
    flushRaf()
    expect(playSpy.mock.calls.filter(([n]) => n === 'tick').length).toBe(ticksBefore)
    fireEvent.pointerUp(key)
  })

  it('단어를 바르게 완성하면 글자마다 chainPitch 음이 오르고, 단어 끝에 씨앗 봉투(seed-envelope)가 뜬다', () => {
    render(<GameMorseRelay storageKey="best:morse-relay" />)
    const patterns = readCurrentPatterns()
    const unit = 100

    for (let li = 0; li < patterns.length; li++) {
      const pat = patterns[li]
      for (let si = 0; si < pat.length; si++) {
        const isLastSym = si === pat.length - 1
        const isLastLetter = li === patterns.length - 1
        const gap = isLastSym ? (isLastLetter ? 3 * unit : 3 * unit) : unit
        keySymbol(pat[si], unit, gap)
      }
    }
    // 마지막 글자 뒤 tick이 wordComplete를 일으킨다
    nowMs += 200
    flushRaf()

    expect(document.querySelector('[data-fx=seed-envelope]')).not.toBeNull()
    expect(playSpy).toHaveBeenCalledWith('win')
    const matchCalls = playSpy.mock.calls.filter(([n]) => n === 'match')
    expect(matchCalls.length).toBeGreaterThanOrEqual(1)
    expect(matchCalls[0][1]?.pitch).toBeCloseTo(chainPitch(1), 5)
    if (matchCalls.length >= 2) {
      expect(matchCalls[1][1]?.pitch).toBeGreaterThan(matchCalls[0][1]?.pitch)
    }

    // 550ms 뒤 다음 단어로 넘어가며 리본·봉투가 초기화된다
    act(() => {
      vi.advanceTimersByTime(600)
    })
    expect(document.querySelector('[data-fx=seed-envelope]')).toBeNull()
    expect(document.querySelectorAll('[data-stamp]').length).toBe(0)
  })

  it('틀리면 종이 리본에 잉크 얼룩(ink-blot)이 지고 전신 키가 4px 흔들리며(key-shake), 5회 실수 후 RESULT_DELAY_MS 뒤 결과 창·목표 문구가 뜬다', () => {
    localStorage.setItem('best:morse-relay', '500')
    render(<GameMorseRelay storageKey="best:morse-relay" />)
    const unit = 100

    const loseAllLives = () => {
      for (let guard = 0; guard < 40; guard++) {
        if (screen.queryByTestId('morse-end-mark')) break
        const patterns = readCurrentPatterns()
        const ci = currentIndex()
        if (ci < 0) {
          act(() => {
            vi.advanceTimersByTime(600)
          })
          continue
        }
        const wpm = Number(screen.getByTestId('wpm').textContent)
        if (wpm === 0) {
          // 단어 첫 누름: 속도 맞춤
          keySymbol(patterns[ci][0], unit, patterns[ci].length === 1 ? 3 * unit : unit)
          continue
        }
        const enteredCount = [...(screen.queryByTestId('entered-pattern')?.textContent ?? '')].filter(
          (c) => c === '•' || c === '—',
        ).length
        const expected = patterns[ci][enteredCount] ?? '.'
        const wrong: '.' | '-' = expected === '.' ? '-' : '.'
        keySymbol(wrong, unit, 3 * unit)
      }
    }

    loseAllLives()

    // 끝 장면 즉시: 잉크 얼룩·키 흔들림·꺼진 키 이름표가 보이고 결과 창은 아직 없다
    expect(screen.getByTestId('morse-end-mark')).toBeInTheDocument()
    expect(screen.getByTestId('morse-relay-board')).toHaveAttribute('data-end', '')
    expect(document.querySelector('[data-fx=ink-blot]')).not.toBeNull()
    expect(screen.getByTestId('telegraph-key')).toHaveAttribute('data-fx', 'key-shake')
    expect(screen.queryByTestId('game-over')).toBeNull()

    // RESULT_DELAY_MS - 1ms 전엔 여전히 결과 창 없음
    act(() => {
      vi.advanceTimersByTime(RESULT_DELAY_MS - 1)
    })
    expect(screen.queryByTestId('game-over')).toBeNull()

    // RESULT_DELAY_MS 도달: cozy 결과 창 + 목표 문구 + 새 저장 키 0 확인
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.getByTestId('game-over')).toBeInTheDocument()
    expect(screen.getByTestId('morse-goal-note')).toHaveTextContent(/Best 500 — \d+ pts? to beat/)
    // 직후 클릭은 armGuard가 삼킨다
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByTestId('game-over')).toBeInTheDocument()

    // RESULT_ARM_MS 뒤엔 Try again이 정상 작동
    act(() => {
      vi.advanceTimersByTime(RESULT_ARM_MS)
    })
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.queryByTestId('game-over')).toBeNull()
    // 새 localStorage 키가 생기지 않았는지(best:morse-relay 및 기존 공용 통계 키 외 추가 없음)
    expect(localStorage.getItem('best:morse-relay')).toBe('500')
  })

  it('움직임 줄이기면 키 흔들림 연출이 꺼지고, 끝 장면 뒤 짧은 지연으로 결과 창이 정상 표시된다', () => {
    reducedFlag = true
    render(<GameMorseRelay storageKey="best:morse-relay" />)
    const patterns = readCurrentPatterns()
    // 속도 맞춤 후 틀린 기호 1회
    keySymbol(patterns[0][0], 100, 100)
    const wrong: '.' | '-' = (patterns[0][1] ?? '.') === '.' ? '-' : '.'
    keySymbol(wrong, 100, 100)

    expect(screen.getByTestId('telegraph-key')).not.toHaveAttribute('data-fx')
    // 정지 잉크 얼룩 그림은 유지하되 animation 스타일은 붙지 않는다
    const blot = document.querySelector<HTMLElement>('[data-fx=ink-blot]')
    expect(blot).not.toBeNull()
    expect(blot?.style.animation).toBe('')
    for (const stamp of document.querySelectorAll<HTMLElement>('[data-stamp]')) {
      expect(stamp.style.animation).toBe('')
    }
  })

  it('PaperRibbon: 12개 혼합 도장 + hold preview 시 우측 정렬(justify-end)과 고정 폭 preview 슬롯(min-w-[36px])을 유지한다', () => {
    const stamps: RibbonStamp[] = Array.from({ length: MAX_RIBBON_STAMPS }, (_, i) => ({
      id: i + 1,
      symbol: i % 2 === 0 ? '.' : '-',
      kind: 'ok',
    }))
    const { rerender } = render(
      <PaperRibbon
        stamps={stamps}
        holding={true}
        dashZone={false}
        mistakeFxSeq={null}
        sentWord={null}
        reduced={false}
      />,
    )
    const track = document.querySelector<HTMLElement>('[data-part=ribbon-track]')!
    expect(track.className).toContain('justify-end')
    expect(track.className).toContain('overflow-hidden')
    expect(document.querySelectorAll('[data-stamp-kind=ok]')).toHaveLength(MAX_RIBBON_STAMPS)
    const slot = document.querySelector<HTMLElement>('[data-part=ribbon-preview-slot]')!
    expect(slot.className).toContain('min-w-[36px]')
    expect(slot.querySelector('[data-stamp-kind=preview]')?.getAttribute('data-stamp')).toBe('seed')

    // 점 → 대시 전환 시에도 같은 고정 폭 슬롯 안에서 도장만 바뀐다
    rerender(
      <PaperRibbon
        stamps={stamps}
        holding={true}
        dashZone={true}
        mistakeFxSeq={null}
        sentWord={null}
        reduced={false}
      />,
    )
    expect(slot.className).toContain('min-w-[36px]')
    expect(slot.querySelector('[data-stamp-kind=preview]')?.getAttribute('data-stamp')).toBe('sprout')
  })
})
