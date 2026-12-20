import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  MULT_STEP,
  beatTick,
  beatValue,
  createGame,
  expected,
  phaseOf,
  reduce,
  type FizzAction,
  type FizzState,
  type Side,
} from '@/lib/games/fizzbeat/engine'
import {
  BUZZ,
  FEEL_MS,
  NEW_RULE_TICKS,
  RESULT_DELAY_MS,
  TAP_PITCH,
  approach,
  beatFeel,
  buzz,
  fizzResultDelay,
  hitPitch,
  isNewRuleCard,
  petals,
} from './fizzbeatFeel'

// 카드 799 2차 — 박자 손맛(화면 전용 순수 함수): 엔진 한 걸음 → 소리·패드·북·연속 배지 반응

const SEED = 4242

/** 상태를 박 j의 박 시각(T)까지 tick으로 굴린다 */
function toBeat(s: FizzState, j: number, offset = 0): FizzState {
  const T = beatTick(s.phases, s.phaseStart, j) + offset
  while (s.tick < T && s.status === 'running') s = reduce(s, { type: 'tick' })
  return s
}

function started(seed = SEED): FizzState {
  return reduce(createGame(seed), { type: 'start' })
}

/** 한 걸음 + 그 걸음의 반응 */
function step(s: FizzState, a: FizzAction) {
  const next = reduce(s, a)
  return { next, feel: beatFeel(s, next, a) }
}

/** 박 j를 창이 닫힐 때까지 굴린다(그 사이 판정 걸음의 반응) */
function closeBeat(s: FizzState, j: number) {
  let cur = s
  for (let i = 0; i < 400; i++) {
    const r = step(cur, { type: 'tick' })
    cur = r.next
    if (r.feel.drum) return { next: cur, feel: r.feel }
    if (cur.cursor > j) break
  }
  throw new Error('beat did not close')
}

const want = (s: FizzState, j: number) => {
  const p = s.phases[phaseOf(j)]
  return expected(beatValue(s.phases, j), p.a, p.b)
}

describe('beatFeel — 누름·판정 → 반응', () => {
  it('맞는 쪽을 창 안에서 누르면 바로 그 패드 눌림·꽃잎 + 쪽마다 다른 똑(판정 전)', () => {
    // 1단계는 3·5 고정(시드 무관): 박 2 = 3 → LEFT
    const s = toBeat(started(), 2)
    expect(want(s, 2)).toEqual({ L: true, R: false })
    const { next, feel } = step(s, { type: 'press', side: 'L' })
    expect(next.events.tap).toBe('L')
    expect(feel.pads).toEqual({ L: 'press' })
    expect(feel.tapTint).toBe('L')
    expect(feel.sound).toEqual({ name: 'tick', pitch: TAP_PITCH.L })
    expect(feel.drum).toBeNull()
    expect(feel.buzz).toBe('tap')
    expect(TAP_PITCH.L).not.toBe(TAP_PITCH.R)

    // 둘 다 눌러야 하는 박(15, 박 14)에서는 첫 누름 L → 두 번째 누름 LR
    let s14 = started()
    for (let j = 0; j < 14; j++) {
      s14 = toBeat(s14, j)
      const w = want(s14, j)
      for (const side of ['L', 'R'] as Side[]) if (w[side]) s14 = reduce(s14, { type: 'press', side })
      s14 = closeBeat(s14, j).next
    }
    s14 = toBeat(s14, 14)
    const firstTap = step(s14, { type: 'press', side: 'L' })
    expect(firstTap.feel.tapTint).toBe('L')
    const secondTap = step(firstTap.next, { type: 'press', side: 'R' })
    expect(secondTap.feel.tapTint).toBe('LR')
  })

  it('창이 닫히면 맞힘: 북에 맞은 쪽 꽃잎, 연속에 따른 종소리', () => {
    const pressed = step(toBeat(started(), 2), { type: 'press', side: 'L' }).next
    const { next, feel } = closeBeat(pressed, 2)
    expect(next.lastJudgment?.kind).toBe('hit')
    expect(feel.drum).toBe('hit')
    expect(feel.bloomSides).toEqual(['L'])
    expect(feel.sound).toEqual({ name: 'match', pitch: hitPitch(next.streak) })
    expect(feel.pads).toEqual({})
  })

  it('틀린 쪽을 누르면 그 패드가 시들고 낮은 음, 연속이 있었으면 끊긴 수', () => {
    let s = started()
    // 박 0(1)·1(2)은 쉼 → 연속 2
    s = closeBeat(s, 0).next
    s = closeBeat(s, 1).next
    expect(s.streak).toBe(2)
    s = toBeat(s, 2)
    const { next, feel } = step(s, { type: 'press', side: 'R' }) // 3은 LEFT
    expect(next.lastJudgment?.kind).toBe('wrong')
    expect(feel.pads).toEqual({ R: 'wilt' })
    expect(feel.drum).toBe('wrong')
    expect(feel.sound).toEqual({ name: 'mismatch' })
    expect(feel.streakLost).toBe(2)
    expect(feel.buzz).toBe('wrong')
  })

  it('놓친 박: 눌렀어야 했는데 안 누른 쪽만 시든다(둘 다인 박에서 한쪽만 누르면 다른 쪽)', () => {
    // 아무것도 안 누른 3 → LEFT 시듦
    let { feel } = closeBeat(toBeat(started(), 2), 2)
    expect(feel.drum).toBe('miss')
    expect(feel.pads).toEqual({ L: 'wilt' })
    // 15(박 14)는 LEFT+RIGHT — LEFT만 누르면 RIGHT가 시든다
    let s = started()
    for (let j = 0; j < 14; j++) {
      s = toBeat(s, j)
      const w = want(s, j)
      for (const side of ['L', 'R'] as Side[]) if (w[side]) s = reduce(s, { type: 'press', side })
      s = closeBeat(s, j).next
    }
    s = toBeat(s, 14)
    expect(want(s, 14)).toEqual({ L: true, R: true })
    s = reduce(s, { type: 'press', side: 'L' })
    ;({ feel } = closeBeat(s, 14))
    expect(feel.drum).toBe('miss')
    expect(feel.pads).toEqual({ R: 'wilt' })
    expect(feel.streakLost).toBe(14)
  })

  it('쉼을 지키면 북만 옅게(소리 없음), 메트로놈 딸깍은 move', () => {
    const { feel } = closeBeat(started(), 0)
    expect(feel.drum).toBe('rest')
    expect(feel.sound).toBeNull()
    expect(feel.bloomSides).toEqual([])
    // 카운트인 딸깍
    let s = started()
    let click = null
    for (let i = 0; i < 200 && !click; i++) {
      const r = step(s, { type: 'tick' })
      s = r.next
      if (r.next.events.click) click = r.feel
    }
    expect(click?.sound).toEqual({ name: 'move' })
    expect(click?.pads).toEqual({})
  })

  it('배수가 오르는 박(연속 10)은 merge로 한 칸 높게, 끝은 lose(목숨이 남아 끝이면 win)', () => {
    let s = started()
    let tier: ReturnType<typeof beatFeel> | null = null
    for (let j = 0; j < MULT_STEP; j++) {
      s = toBeat(s, j)
      const w = want(s, j)
      for (const side of ['L', 'R'] as Side[]) if (w[side]) s = reduce(s, { type: 'press', side })
      const r = closeBeat(s, j)
      s = r.next
      if (j === MULT_STEP - 1) tier = r.feel
    }
    expect(s.streak).toBe(MULT_STEP)
    expect(tier?.tierUp).toBe(true)
    if (tier?.drum === 'hit') expect(tier.sound).toEqual({ name: 'merge', pitch: hitPitch(MULT_STEP) })
    // 손을 떼면 끝
    let last = null
    for (let i = 0; i < 5000 && s.status === 'running'; i++) {
      const r = step(s, { type: 'tick' })
      s = r.next
      if (r.next.events.over) last = r.feel
    }
    expect(last?.sound).toEqual({ name: 'lose' })
    expect(last?.buzz).toBe('over')
  })

  it('반응 계산은 상태를 건드리지 않는다 — 같은 입력 열이면 반응을 셈하든 말든 같은 판', () => {
    const script = (s: FizzState, j: number): Side[] => {
      const w = want(s, j)
      if (j === 7) return [w.L ? 'R' : 'L'] // 일부러 틀림
      if (j > 20) return [] // 손 뗌
      return (['L', 'R'] as Side[]).filter((x) => w[x])
    }
    const run = (withFeel: boolean) => {
      let s = started(SEED)
      const feels: string[] = []
      let done = -1
      for (let i = 0; i < 20000 && s.status === 'running'; i++) {
        const j = s.cursor
        if (j !== done && s.tick >= beatTick(s.phases, s.phaseStart, j)) {
          done = j
          for (const side of script(s, j)) {
            const before = JSON.stringify(s)
            const r = step(s, { type: 'press', side })
            if (withFeel) feels.push(JSON.stringify(r.feel))
            expect(JSON.stringify(s)).toBe(before)
            s = r.next
          }
        }
        const r = step(s, { type: 'tick' })
        if (withFeel && r.feel.drum) feels.push(JSON.stringify(r.feel))
        s = r.next
      }
      return { end: { score: s.score, lives: s.lives, survived: s.survived, bestStreak: s.bestStreak, cursor: s.cursor }, feels }
    }
    const a = run(true)
    const b = run(false)
    expect(a.end).toEqual(b.end)
    expect(a.end.lives).toBe(0)
    // 같은 판이면 반응도 같다(Math.random·시각 없음)
    expect(run(true).feels).toEqual(a.feels)
  })
})

describe('hitPitch — 배수가 오를수록 한 칸씩', () => {
  it('배수 1은 예전 음(1), 오를수록 높아지고 8에서 멈춘다', () => {
    expect(hitPitch(0)).toBe(1)
    expect(hitPitch(9)).toBe(1)
    let prev = 1
    for (let s = 10; s <= 200; s += 10) {
      expect(hitPitch(s)).toBeGreaterThan(prev - 1e-9)
      prev = hitPitch(s)
    }
    expect(hitPitch(70)).toBe(hitPitch(500))
    expect(hitPitch(10)).toBeCloseTo(2 ** (2 / 12), 6) // 배수 2 = 레
    expect(hitPitch(20)).toBeCloseTo(2 ** (4 / 12), 6) // 배수 3 = 미
  })
})

describe('approach — 다가오는 고리', () => {
  it('박 한 칸 전 1.6배 → 박에 정확히 1.0배(북 테), 창 안에서만 open', () => {
    const P = 66
    const W = 19
    const T = 400
    expect(approach(T - P, T, P, W).scale).toBeCloseTo(1.6, 6)
    expect(approach(T, T, P, W).scale).toBeCloseTo(1, 6)
    expect(approach(T + 5, T, P, W).scale).toBeCloseTo(1, 6) // 박이 지나면 테에 머문다
    expect(approach(T - P - 30, T, P, W).scale).toBeCloseTo(1.6, 6)
    expect(approach(T - W - 1, T, P, W).open).toBe(false)
    expect(approach(T - W, T, P, W).open).toBe(true)
    expect(approach(T + W, T, P, W).open).toBe(true)
    expect(approach(T + W + 1, T, P, W).open).toBe(false)
  })
})

describe('petals — 꽃잎 자리', () => {
  it('같은 seq면 같은 꽃잎, 다른 seq면 다르게; 패드 꽃잎은 위쪽 부채꼴', () => {
    expect(petals(5, 6, 34, true)).toEqual(petals(5, 6, 34, true))
    expect(petals(5, 6, 34, true)).not.toEqual(petals(6, 6, 34, true))
    const up = petals(11, 6, 34, true)
    expect(up).toHaveLength(6)
    for (const p of up) {
      expect(p.dy).toBeLessThan(0)
      expect(Math.hypot(p.dx, p.dy)).toBeLessThanOrEqual(34 * 1.1 + 0.1)
      expect(p.delay).toBeGreaterThanOrEqual(0)
    }
    const ring = petals(3, 8, 24, false)
    expect(ring.some((p) => p.dy > 0)).toBe(true)
    expect(ring.some((p) => p.dy < 0)).toBe(true)
  })
})

describe('buzz', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })
  it('진동 없는 브라우저에선 false, 있으면 패턴 그대로', () => {
    const nav = navigator as Navigator & { vibrate?: unknown }
    const had = 'vibrate' in nav
    const prev = nav.vibrate
    Object.defineProperty(nav, 'vibrate', { value: undefined, configurable: true })
    expect(buzz(BUZZ.tap)).toBe(false)
    const v = vi.fn(() => true)
    Object.defineProperty(nav, 'vibrate', { value: v, configurable: true })
    expect(buzz(BUZZ.wrong)).toBe(true)
    expect(v).toHaveBeenCalledWith([...(BUZZ.wrong as readonly number[])])
    if (had) Object.defineProperty(nav, 'vibrate', { value: prev, configurable: true })
    else delete (nav as { vibrate?: unknown }).vibrate
  })
  it('연출 길이는 박 간격(최소 320ms)보다 길지 않은 누름', () => {
    expect(FEEL_MS.press).toBeLessThan(320)
  })
})

describe('isNewRuleCard · fizzResultDelay (카드 799 마감)', () => {
  it('새 단계 진입 순간부터 정확히 NEW_RULE_TICKS(1초)만 true이고 재개 카운트인에서는 false', () => {
    let s = started()
    expect(isNewRuleCard(s)).toBe(false)
    for (let j = 0; j < 30; j++) {
      s = toBeat(s, j)
      const w = want(s, j)
      for (const side of ['L', 'R'] as Side[]) if (w[side]) s = reduce(s, { type: 'press', side })
      // 박 29가 닫히는 바로 그 틱에 cursor가 30이 된다
      if (j < 29) s = closeBeat(s, j).next
    }
    while (s.cursor < 30) s = reduce(s, { type: 'tick' })
    expect(s.cursor).toBe(30)
    expect(isNewRuleCard(s)).toBe(true)
    for (let t = 1; t < NEW_RULE_TICKS; t++) {
      s = reduce(s, { type: 'tick' })
      expect(isNewRuleCard(s)).toBe(true)
    }
    s = reduce(s, { type: 'tick' })
    expect(isNewRuleCard(s)).toBe(false)

    // 일시정지 재개 카운트인(recountBeat === cursor)에서는 띄우지 않는다
    const resumed = reduce(s, { type: 'resume' })
    expect(resumed.recountBeat).toBe(30)
    expect(isNewRuleCard(resumed)).toBe(false)
  })

  it('움직임 줄이기에서는 결과 창 지연이 0이다', () => {
    expect(fizzResultDelay(false)).toBe(RESULT_DELAY_MS)
    expect(fizzResultDelay(true)).toBe(0)
  })
})
