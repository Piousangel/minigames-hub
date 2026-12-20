import { describe, expect, it, vi } from 'vitest'
import { createGame, delayForBeat, emptyRow, isInputLocked, predictPath, reduce, type LagState } from '@/lib/games/lagline/engine'
import {
  FEEL_MS,
  HURDLE_CHAIN_BEATS,
  LAND_AT_RATIO,
  ON_BEAT_MS,
  RESULT_DELAY_MS,
  clearedHurdle,
  crashTrail,
  hopperPose,
  hurdlePitch,
  isOnBeat,
  jumpLandAt,
  jumpMs,
  laglineResultDelay,
  landingRow,
  metronome,
  nextHurdleStreak,
  obstacleName,
  particles,
  pebbles,
  stoneVariant,
} from './laglineFeel'

// 카드 797 2차(톤·그림·손맛) — 화면 전용 순수 함수. 엔진 규칙(큐·박 길이)은 읽기만 한다.

/** 벽·허들 없는 줄로 바꿔 끝까지 살아 있게(큐 길이 변화만 보려고) */
const clearRows = (s: LagState): LagState => ({ ...s, ahead: s.ahead.map(() => emptyRow()) })

describe('landingRow — 지금 누른 명령이 실행되는 줄 = 엔진 실행과 같다', () => {
  it('0..200박 모든 박에서(4박 지연 구간·늘어나는/줄어드는 박 포함) 엔진이 그 명령을 실행하는 박과 같다', () => {
    let s = clearRows(reduce(createGame(424242), { type: 'start' }))
    let checked = 0
    let locked = 0
    while (s.beat < 200) {
      const k = landingRow(s.beat, s.queue.length)
      const probe = reduce(s, { type: 'input', cmd: 'jump' })
      if (isInputLocked(s)) {
        expect(probe.lastEvent).toBe('locked')
        expect(k).toBeNull()
        locked++
      } else {
        // 큐에는 'stay'만 있다 → 처음 실행되는 'jump'가 방금 넣은 것
        let t = probe
        let ran: number | null = null
        for (let i = 0; i < 12 && ran === null; i++) {
          t = reduce(clearRows(t), { type: 'tick' })
          if (t.lastTick?.cmd === 'jump') ran = t.lastTick.beat
        }
        expect(ran, `beat ${s.beat}`).not.toBeNull()
        expect(k, `beat ${s.beat} (queue ${s.queue.length})`).toBe(ran! - (s.beat + 1))
        checked++
      }
      s = reduce(clearRows(s), { type: 'tick' })
    }
    expect(checked).toBeGreaterThan(180)
    expect(locked).toBeGreaterThan(0) // 4박 → 3박으로 줄어드는 박(SYNC)을 지났다
  })

  it('평소 3박 지연이면 ahead[3], 4박 구간이면 ahead[4]', () => {
    expect(landingRow(10, 3)).toBe(3)
    expect(delayForBeat(150)).toBe(4)
    expect(landingRow(150, 4)).toBe(4)
  })
})

describe('isOnBeat — 박 경계 ±ON_BEAT_MS(화면·소리만)', () => {
  it('박 바로 뒤·바로 앞은 맞음, 가운데는 아님', () => {
    expect(isOnBeat(0, 625)).toBe(true)
    expect(isOnBeat(ON_BEAT_MS, 625)).toBe(true)
    expect(isOnBeat(ON_BEAT_MS + 1, 625)).toBe(false)
    expect(isOnBeat(312, 625)).toBe(false)
    expect(isOnBeat(625 - ON_BEAT_MS, 625)).toBe(true)
    expect(isOnBeat(700, 625)).toBe(true) // 프레임 사이 넘침은 박 끝으로
  })
  it('이상한 값은 아님', () => {
    expect(isOnBeat(Number.NaN, 625)).toBe(false)
    expect(isOnBeat(10, 0)).toBe(false)
  })
})

describe('박 기준음·점프 길이', () => {
  it('4박마다 강세(flag), 그 사이 박은 작은 tick', () => {
    expect(metronome(4)).toEqual({ name: 'flag' })
    expect(metronome(8)).toEqual({ name: 'flag' })
    for (const b of [1, 2, 3, 5]) expect(metronome(b)).toEqual({ name: 'tick', pitch: 1 })
  })
  it('점프는 박 길이의 90%, 300~520ms', () => {
    expect(jumpMs(625)).toBe(520) // 96 BPM
    expect(jumpMs(469)).toBe(422) // 128 BPM
    expect(jumpMs(375)).toBe(338) // 160 BPM
    expect(jumpMs(200)).toBe(300)
    for (const b of [375, 405, 435, 469, 500, 536, 577, 625]) expect(jumpMs(b)).toBeLessThan(b) // 다음 박 전에 착지
  })
})

describe('hopperPose — 이번 박 일·다음 박 명령으로 정하는 자세', () => {
  const t = (cmd: 'left' | 'right' | 'jump' | 'stay', from: number, to: number, bumped = false) => ({ cmd, from, to, bumped, jumped: cmd === 'jump' })
  it('끝·멈춤·준비', () => {
    expect(hopperPose('dead', false, 'wall', t('stay', 2, 2), null)).toBe('dead-wall')
    expect(hopperPose('dead', false, 'hurdle', t('stay', 2, 2), null)).toBe('dead-hurdle')
    expect(hopperPose('running', true, null, t('jump', 2, 2), 'jump')).toBe('idle')
    expect(hopperPose('ready', false, null, null, null)).toBe('idle')
  })
  it('점프 박 > 다음 박 점프(웅크림) > 튕김 > 칸 바꿈 > 걸음', () => {
    expect(hopperPose('running', false, null, t('jump', 2, 2), 'jump')).toBe('jump')
    expect(hopperPose('running', false, null, t('left', 2, 1), 'jump')).toBe('crouch')
    expect(hopperPose('running', false, null, null, 'jump')).toBe('crouch')
    expect(hopperPose('running', false, null, t('left', 0, 0, true), 'stay')).toBe('bonk-left')
    expect(hopperPose('running', false, null, t('right', 4, 4, true), null)).toBe('bonk-right')
    expect(hopperPose('running', false, null, t('left', 2, 1), 'stay')).toBe('move-left')
    expect(hopperPose('running', false, null, t('right', 2, 3), 'stay')).toBe('move-right')
    expect(hopperPose('running', false, null, t('stay', 2, 2), 'stay')).toBe('step')
  })
  it('웅크림은 엔진이 다음 박에 실제로 점프할 때만(predictPath[0])', () => {
    let s = clearRows(reduce(createGame(7), { type: 'start' }))
    let crouches = 0
    for (let i = 0; i < 40; i++) {
      if (i % 5 === 0) s = reduce(s, { type: 'input', cmd: 'jump' })
      const next = predictPath(s)[0]?.cmd ?? null
      const pose = hopperPose(s.status, false, s.deathCause, s.lastTick, next)
      const after = reduce(clearRows(s), { type: 'tick' })
      if (pose === 'crouch') {
        crouches++
        expect(after.lastTick?.jumped).toBe(true)
      }
      if (after.lastTick?.jumped && !s.lastTick?.jumped) expect(pose).toBe('crouch')
      s = after
    }
    expect(crouches).toBeGreaterThan(3)
  })
})

describe('허들 넘기 보상', () => {
  it('점프 + 그 칸 허들 + 살아 있음일 때만', () => {
    expect(clearedHurdle('running', { jumped: true, cell: 'hurdle' })).toBe(true)
    expect(clearedHurdle('running', { jumped: true, cell: 'empty' })).toBe(false)
    expect(clearedHurdle('running', { jumped: false, cell: 'hurdle' })).toBe(false)
    expect(clearedHurdle('dead', { jumped: true, cell: 'hurdle' })).toBe(false)
    expect(clearedHurdle('running', null)).toBe(false)
  })
  it('연달아 넘기(HURDLE_CHAIN_BEATS 박 안)면 이어지고, 멀면 1부터', () => {
    expect(nextHurdleStreak(0, null, 40)).toBe(1)
    expect(nextHurdleStreak(1, 40, 40 + HURDLE_CHAIN_BEATS)).toBe(2)
    expect(nextHurdleStreak(2, 40, 40 + HURDLE_CHAIN_BEATS + 1)).toBe(1)
  })
  it('음은 연달아 넘을수록 오르고 끝에서 멈춘다(펜타토닉)', () => {
    const ps = [1, 2, 3, 4, 5, 6, 7, 20].map(hurdlePitch)
    for (let i = 1; i < 6; i++) expect(ps[i]).toBeGreaterThan(ps[i - 1])
    expect(ps[6]).toBe(ps[5])
    expect(ps[7]).toBe(ps[5])
    expect(ps[0]).toBeCloseTo(2 ** (2 / 12))
  })
})

describe('알갱이·그림 고르기 — 같은 사건이면 같은 그림(Math.random 없음)', () => {
  it('같은 seq면 같은 알갱이, 다른 seq면 다르다', () => {
    const rnd = vi.spyOn(Math, 'random')
    for (const kind of ['chips', 'dust', 'crash'] as const) {
      expect(particles(kind, 5, 300)).toEqual(particles(kind, 5, 300))
      expect(particles(kind, 5, 300)).not.toEqual(particles(kind, 6, 300))
    }
    expect(rnd).not.toHaveBeenCalled()
    rnd.mockRestore()
  })
  it('나무 조각은 위로, 흙먼지는 착지 시각에, 돌 부스러기는 사방', () => {
    const chips = particles('chips', 3)
    expect(chips).toHaveLength(9)
    for (const p of chips) expect(p.dy).toBeLessThan(0)
    const dust = particles('dust', 3, 437)
    expect(dust.every((p) => p.delay === 437)).toBe(true)
    const crash = particles('crash', 3)
    expect(crash).toHaveLength(10)
    expect(crash.some((p) => p.dx < 0) && crash.some((p) => p.dx > 0)).toBe(true)
  })
  it('돌담 모양·자갈 자리는 줄 번호로 정해진다', () => {
    expect(stoneVariant(40, 2)).toBe(stoneVariant(40, 2))
    const vs = new Set(Array.from({ length: 50 }, (_, b) => stoneVariant(b, b % 5)))
    expect(vs).toEqual(new Set([0, 1]))
    for (let b = 0; b < 30; b++) {
      for (const p of pebbles(b)) {
        expect(p.x).toBeGreaterThanOrEqual(4)
        expect(p.x).toBeLessThanOrEqual(96)
        expect(p.y).toBeGreaterThanOrEqual(20)
        expect(p.y).toBeLessThanOrEqual(80)
      }
    }
  })
  it('이름: 벽 = 돌담, 허들 = 통나무', () => {
    expect(obstacleName('wall')).toBe('Stone wall')
    expect(obstacleName('hurdle')).toBe('Log hurdle')
    expect(obstacleName(null)).toBe('Stone wall')
  })
  it('연출 길이는 결과 창 지연(700ms)보다 짧다 — 끝 장면 안에 다 끝난다', () => {
    expect(FEEL_MS.crash).toBeLessThan(700)
    expect(FEEL_MS.bestChime).toBeGreaterThan(400) // 'lose'(0.4초) 뒤
  })
})

describe('카드 797 마감: 결과 창 지연(reduced-motion 0ms)·착지 시점·3박 큐 충돌 경로', () => {
  it('결과 창 지연은 기본 700ms, 움직임 줄이기에서는 0ms', () => {
    expect(laglineResultDelay(false)).toBe(RESULT_DELAY_MS)
    expect(laglineResultDelay(false)).toBe(700)
    expect(laglineResultDelay(true)).toBe(0)
  })

  it('착지 시점은 점프 길이의 LAND_AT_RATIO(74%) — 96/104 BPM에서 400ms 안에 착지 먼지가 시작된다', () => {
    expect(LAND_AT_RATIO).toBe(0.74)
    expect(jumpLandAt(625)).toBe(Math.round(520 * 0.74))
    expect(jumpLandAt(577)).toBeLessThan(400)
    expect(jumpLandAt(375)).toBeLessThan(jumpMs(375))
  })

  it('crashTrail: 살아 있거나 틱이 없으면 빈 배열', () => {
    expect(crashTrail('running', { beat: 12, from: 2, to: 2, cmd: 'stay' }, [], 3)).toEqual([])
    expect(crashTrail('dead', null, [], 3)).toEqual([])
    expect(crashTrail('dead', { beat: 12, from: 2, to: 2, cmd: 'stay' }, [], 0)).toEqual([])
  })

  it('crashTrail: Lag 3에서 최근 3박 이동 경로를 위(rowOffset 2) → 아래(rowOffset 0) 순으로 복원한다', () => {
    const recent = [
      { beat: 8, from: 2, to: 2, cmd: 'stay' as const },
      { beat: 9, from: 2, to: 1, cmd: 'left' as const },
      { beat: 10, from: 1, to: 1, cmd: 'stay' as const },
      { beat: 11, from: 1, to: 2, cmd: 'right' as const },
    ]
    const trail = crashTrail('dead', recent[3], recent, 3)
    expect(trail).toEqual([
      { rowOffset: 2, lane: 2, nextLane: 1, cmd: 'left', stepsBefore: 3 },
      { rowOffset: 1, lane: 1, nextLane: 1, cmd: 'stay', stepsBefore: 2 },
      { rowOffset: 0, lane: 1, nextLane: 2, cmd: 'right', stepsBefore: 1 },
    ])
  })

  it('crashTrail: Lag 4에서는 4칸 경로를 복원하고, 이른 죽음(틱 1개)도 시작 칸으로 안전하게 채운다', () => {
    const recent4 = [
      { beat: 147, from: 2, to: 3, cmd: 'right' as const },
      { beat: 148, from: 3, to: 3, cmd: 'jump' as const },
      { beat: 149, from: 3, to: 2, cmd: 'left' as const },
      { beat: 150, from: 2, to: 2, cmd: 'stay' as const },
    ]
    const trail4 = crashTrail('dead', recent4[3], recent4, 4)
    expect(trail4).toHaveLength(4)
    expect(trail4.map((s) => s.rowOffset)).toEqual([3, 2, 1, 0])
    expect(trail4.map((s) => s.cmd)).toEqual(['right', 'jump', 'left', 'stay'])

    const early = crashTrail('dead', { beat: 1, from: 2, to: 1, cmd: 'left' }, [{ beat: 1, from: 2, to: 1, cmd: 'left' }], 3)
    expect(early).toEqual([
      { rowOffset: 2, lane: 2, nextLane: 2, cmd: 'stay', stepsBefore: 3 },
      { rowOffset: 1, lane: 2, nextLane: 2, cmd: 'stay', stepsBefore: 2 },
      { rowOffset: 0, lane: 2, nextLane: 1, cmd: 'left', stepsBefore: 1 },
    ])
  })
})
