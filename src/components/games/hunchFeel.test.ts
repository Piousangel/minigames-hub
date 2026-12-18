import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGame, judge, prevCard, reduce, type HunchAction, type HunchState, type Verdict } from '@/lib/games/hunch/engine'
import { BUZZ, FEEL_MS, boardStamp, buzz, cardBits, endStamp, feelKind, resultPeek, scatter, sealOf, streakPitch, waveDelay, type FeelKind } from './hunchFeel'

// 카드 798 2차 — 판정·예측·규칙 깸 순간의 판 위 반응(화면 전용 순수 함수)

const v = (over: Partial<Verdict>): Verdict => ({ uid: 1, id: 0, accepted: true, via: 'test', correct: null, ...over })

describe('feelKind — 엔진 사건 → 판 위 반응', () => {
  it('시험·예측·규칙 깸·놓침만 반응, 나머지는 null', () => {
    expect(feelKind('accept')).toBe('accept')
    expect(feelKind('reject')).toBe('reject')
    expect(feelKind('correct')).toBe('correct')
    expect(feelKind('wrong')).toBe('wrong')
    expect(feelKind('stageClear')).toBe('crack')
    expect(feelKind('win')).toBe('crack')
    expect(feelKind('lose')).toBe('miss')
    for (const ev of ['none', 'predictMode', 'cancel', 'nextStage', 'illegal'] as const) expect(feelKind(ev)).toBeNull()
  })
})

describe('sealOf — 도장 모양(색만으로 가르지 않는다)', () => {
  it('시험은 규칙 판정(yes·no), 예측은 맞힘·틀림(star·oops)', () => {
    expect(sealOf('accept', v({ accepted: true }))).toBe('yes')
    expect(sealOf('reject', v({ accepted: false }))).toBe('no')
    expect(sealOf('correct', v({ via: 'predict', accepted: false, correct: true }))).toBe('star')
    expect(sealOf('wrong', v({ via: 'predict', accepted: true, correct: false }))).toBe('oops')
    expect(sealOf('crack', v({ via: 'predict', correct: true }))).toBe('star')
  })
  it('놓친 판은 마지막 판정 그대로: 예측 틀림 → oops, 시험으로 끝남 → 규칙 판정', () => {
    expect(sealOf('miss', v({ via: 'predict', correct: false }))).toBe('oops')
    expect(sealOf('miss', v({ via: 'test', accepted: false }))).toBe('no')
    expect(sealOf('miss', null)).toBeNull()
  })
})

describe('streakPitch — 연속으로 맞힐수록 음이 오른다', () => {
  it('1연속 = 원래 음, 1→5 단조 증가, 5연속은 장6도(라)', () => {
    expect(streakPitch(1)).toBe(1)
    const ps = [1, 2, 3, 4, 5].map(streakPitch)
    for (let i = 1; i < ps.length; i++) expect(ps[i]).toBeGreaterThan(ps[i - 1])
    expect(streakPitch(5)).toBeCloseTo(2 ** (9 / 12), 6)
    expect(streakPitch(0)).toBe(1) // 연속이 끊긴 'correct'(더미가 빈 판)도 원래 음
  })
})

describe('waveDelay — 도장이 닿은 뒤 줄 카드가 차례로 뛴다', () => {
  it('도장 닿는 시각부터 간격만큼 늘고, 긴 줄은 상한에서 멈춘다', () => {
    expect(waveDelay(0)).toBe(FEEL_MS.thud)
    expect(waveDelay(3) - waveDelay(2)).toBe(FEEL_MS.wave)
    expect(waveDelay(40)).toBe(waveDelay(10))
    expect(waveDelay(40)).toBeLessThan(1000)
  })
})

describe('scatter — 알갱이는 seq로 정해진다(Math.random 없음)', () => {
  const kinds: FeelKind[] = ['accept', 'reject', 'correct', 'wrong', 'crack', 'miss']
  it('같은 seq면 같은 그림, 다른 seq면 다른 그림', () => {
    for (const k of kinds) {
      expect(scatter(7, k)).toEqual(scatter(7, k))
      expect(scatter(7, k)).not.toEqual(scatter(8, k))
    }
  })
  it('카드 반응 알갱이는 카드 칸(56×80) 둘레 34px 안 — 줄 스크롤 칸에 잘리지 않는다', () => {
    for (const k of ['accept', 'reject', 'correct', 'wrong'] as const) {
      for (let seq = 1; seq < 40; seq++) {
        for (const b of scatter(seq, k)) {
          expect(Math.hypot(b.dx, b.dy), `${k} ${seq}`).toBeLessThanOrEqual(34)
          expect(b.delay).toBeGreaterThanOrEqual(0)
          expect(b.delay).toBeLessThanOrEqual(60)
        }
      }
    }
  })
  it('규칙 깸 꽃잎은 도장 둘레 고리(위·아래·좌·우 모두), 시험 맞음 잎은 위쪽', () => {
    const crack = scatter(3, 'crack')
    expect(crack).toHaveLength(14)
    expect(crack.some((b) => b.dy < -40)).toBe(true)
    expect(crack.some((b) => b.dy > 40)).toBe(true)
    expect(crack.some((b) => b.dx < -40)).toBe(true)
    expect(crack.some((b) => b.dx > 40)).toBe(true)
    for (let seq = 1; seq < 20; seq++) expect(scatter(seq, 'accept').every((b) => b.dy < 8)).toBe(true)
  })
})

describe('buzz — 지원 기기·보이는 탭에서만', () => {
  afterEach(() => {
    delete (navigator as { vibrate?: unknown }).vibrate
    vi.restoreAllMocks()
  })
  it('vibrate가 없으면 false, 있으면 패턴 그대로, 0이면 부르지 않는다', () => {
    expect(buzz(BUZZ.correct)).toBe(false)
    const vib = vi.fn(() => true)
    Object.defineProperty(navigator, 'vibrate', { value: vib, configurable: true })
    expect(buzz(BUZZ.correct)).toBe(true)
    expect(vib).toHaveBeenLastCalledWith(12)
    expect(buzz(BUZZ.crack)).toBe(true)
    expect(vib).toHaveBeenLastCalledWith([18, 40, 28])
    vib.mockClear()
    expect(buzz(0)).toBe(false)
    expect(vib).not.toHaveBeenCalled()
  })
})

describe('boardStamp — 단계 클리어도 잠깐 도장', () => {
  it('끝난 판은 endStamp 그대로, 단계 클리어는 brief 도장(움직임 줄이기면 없음), 진행 중은 null', () => {
    expect(boardStamp('won', 'Even', false, false)).toEqual(endStamp('won', 'Even', false))
    expect(boardStamp('lost', 'Even', true, true)).toEqual(endStamp('lost', 'Even', true))
    expect(boardStamp('stageClear', 'Even', false, false)).toEqual({ tone: 'win', kicker: 'Rule cracked', name: 'Even', brief: true })
    expect(boardStamp('stageClear', 'Even', false, true)).toBeNull()
    expect(boardStamp('test', 'Even', false, false)).toBeNull()
    expect(boardStamp('predict', 'Even', false, false)).toBeNull()
  })
})

describe('같은 시드·같은 입력 → 같은 규칙·결과·반응 순서', () => {
  /** 단계마다 시험 2장 → 예측(셋째 답은 일부러 틀림) — 반응 순서를 함께 적는다 */
  function run(seed: number): { states: HunchState[]; feels: (FeelKind | null)[] } {
    let s = createGame(seed)
    const states = [s]
    const feels: (FeelKind | null)[] = []
    const act = (a: HunchAction) => {
      s = reduce(s, a)
      states.push(s)
      feels.push(feelKind(s.lastEvent))
    }
    for (let g = 0; g < 400 && s.phase !== 'won' && s.phase !== 'lost'; g++) {
      if (s.phase === 'stageClear') act({ type: 'nextStage' })
      else if (s.phase === 'test') act(s.tests < 2 ? { type: 'play', index: g % 8 } : { type: 'predict' })
      else {
        const truth = judge(s.stages[s.stageIndex].ruleId, prevCard(s), s.probe!.id)
        act({ type: 'answer', accept: g % 11 === 5 ? !truth : truth })
      }
    }
    return { states, feels }
  }
  it.each([20261218, 424242, 7])('seed %i: 두 번 돌려 규칙·점수·반응이 같다', (seed) => {
    const a = run(seed)
    const b = run(seed)
    expect(b.states.map((s) => s.stages.map((st) => st.ruleId))).toEqual(a.states.map((s) => s.stages.map((st) => st.ruleId)))
    expect(b.states.at(-1)).toEqual(a.states.at(-1))
    expect(b.feels).toEqual(a.feels)
    expect(a.feels).toContain('accept')
    expect(a.feels.some((f) => f === 'crack' || f === 'miss')).toBe(true)
  })
})

describe('resultPeek — 결과 상자는 줄 아래, 판 안에', () => {
  it('판이 길면 줄 바로 아래, 짧으면 판 아래끝에 맞춰 올라오고, 모자라면 8px', () => {
    // 390: 판 526, 줄 아래끝 236, 상자 250 → 244(줄 아래 8px)
    expect(resultPeek(236, 526, 250)).toBe(244)
    // 1366: 판 394, 상자 250 → 136(판 아래끝 − 8)
    expect(resultPeek(210, 394, 250)).toBe(136)
    expect(136 + 250 + 8).toBeLessThanOrEqual(394)
    // 상자가 판보다 크면 8px(예전 자리)
    expect(resultPeek(210, 300, 320)).toBe(8)
  })
})

describe('cardBits — 카드에 붙는 입자는 카드 크기', () => {
  it('깸·놓침은 맞힘·틀림 크기로 줄여, 카드 둘레(34px) 밖으로 안 튄다', () => {
    expect(cardBits('crack')).toBe('correct')
    expect(cardBits('miss')).toBe('wrong')
    for (const k of ['accept', 'reject', 'correct', 'wrong'] as const) expect(cardBits(k)).toBe(k)
    for (const k of ['crack', 'miss'] as const) {
      for (const b of scatter(9, cardBits(k))) expect(Math.hypot(b.dx, b.dy)).toBeLessThanOrEqual(34)
    }
  })
})
