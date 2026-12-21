import { describe, expect, it } from 'vitest'
import { createGame, release, runAngles, stateHash, step, type Game } from './engine'
import { FRESH, gameEvents, MOSS_FIRST_MERGE, MOSS_START, resumedMark, shareEvents, shareLine, STAGE_EMOJI, type MossMark } from './events'
import { GOLDEN } from './golden'
import { isReplay, recordFinish } from './record'
import { browserRecords, MOSS_BEST_KEY } from './store'

/** 판을 한 틱씩 돌리며 화면처럼 매 틱 gameEvents를 부른 이벤트 열(판마다 FRESH에서 시작) */
function eventsOf(g: Game, angles: readonly number[]): string[] {
  let mark: MossMark = FRESH
  const out: string[] = []
  const pump = () => {
    const r = gameEvents(mark, g)
    mark = r.mark
    out.push(...r.events)
  }
  let i = 0
  let guard = 0
  while (g.status === 'play' && guard++ < 200_000) {
    if (i < angles.length && g.pending === null && release(g, angles[i])) i++
    pump()
    step(g)
    pump()
  }
  pump()
  return out
}

// 오답 검사: 매 틱 다시 불러도 이벤트가 판마다 한 번씩만 나가야 한다 — 상태 비교 없이 보내면 start가 틱마다 수천 번 나간다.
describe('Moss Isle 계측 — 판마다 1회(카드 #680 start·first_merge·finish·result_sheet·share_copy)', () => {
  it('골든 판(30개 완주): moss_start → moss_first_merge → finish·result_sheet 각 1회, 순서 그대로', () => {
    const g = createGame({ mode: 'daily', date: GOLDEN.date })
    expect(eventsOf(g, GOLDEN.angles)).toEqual([MOSS_START, MOSS_FIRST_MERGE, 'finish', 'result_sheet'])
    expect(g.status).toBe('done')
  })

  it('고리 끝 판(고정 각도 연타)도 finish·result_sheet 1회', () => {
    const g = createGame({ mode: 'daily', date: GOLDEN.date })
    expect(eventsOf(g, Array(30).fill(270))).toEqual([MOSS_START, MOSS_FIRST_MERGE, 'finish', 'result_sheet'])
    expect(g.status).toBe('over')
  })

  it('놓기 전(index 0)에는 0개, 같은 상태로 다시 불러도 0개(멱등)', () => {
    const g = createGame({ mode: 'practice', seed: 7 })
    const r = gameEvents(FRESH, g)
    expect(r.events).toEqual([])
    expect(r.mark).toBe(FRESH)
    const done = runAngles(createGame({ mode: 'daily', date: GOLDEN.date }), GOLDEN.angles)
    const a = gameEvents(FRESH, done)
    expect(gameEvents(a.mark, done).events).toEqual([])
  })

  it('share_copy는 판마다 1회(두 번째 Copy 0), 새 판(FRESH)이면 다시 1회', () => {
    const a = shareEvents(FRESH)
    expect(a.events).toEqual(['share_copy'])
    expect(shareEvents(a.mark).events).toEqual([])
    expect(shareEvents(FRESH).events).toEqual(['share_copy'])
  })
})

describe('Moss Isle 공유 한 줄 — 최고 단계 이모지 + 점수', () => {
  it('골든 판: 날짜 · 최고 단계(들꽃) 이모지 · 268', () => {
    const g = runAngles(createGame({ mode: 'daily', date: GOLDEN.date }), GOLDEN.angles)
    expect(g.best).toBe(GOLDEN.best)
    expect(shareLine(g)).toBe(`Moss Isle ${GOLDEN.date} · ${STAGE_EMOJI[GOLDEN.best]} ${GOLDEN.score}`)
  })
  // #726 리뷰 ② 1: 다시 하기 판(기록 아님)의 공유가 기록 판과 같은 꼴이면 '그날 첫 끝만 기록'이 공유에서 깨진다.
  it('다시 하기 판은 끝에 (replay) — 기록 판·연습은 그대로', () => {
    const g = runAngles(createGame({ mode: 'daily', date: GOLDEN.date }), GOLDEN.angles)
    expect(shareLine(g, { replay: true })).toBe(`Moss Isle ${GOLDEN.date} · ${STAGE_EMOJI[GOLDEN.best]} ${GOLDEN.score} (replay)`)
    expect(shareLine(g, { replay: false })).toBe(`Moss Isle ${GOLDEN.date} · ${STAGE_EMOJI[GOLDEN.best]} ${GOLDEN.score}`)
    expect(shareLine({ mode: 'practice', date: null, best: 2, score: 8 }, { replay: false })).toBe('Moss Isle practice · 🍀 8')
  })
  it('연습은 날짜 대신 practice, 합치기 0(best -1)은 씨앗 이모지', () => {
    expect(shareLine({ mode: 'practice', date: null, best: -1, score: 0 })).toBe('Moss Isle practice · 🌰 0')
    expect(shareLine({ mode: 'practice', date: null, best: 6, score: 512 })).toBe('Moss Isle practice · 🪵 512')
  })
  it('이모지 7개 = 단계 7종, 과일·행성 이모지 0', () => {
    expect(STAGE_EMOJI).toHaveLength(7)
    expect(STAGE_EMOJI.join('')).not.toMatch(/[🍉🍎🍊🍋🍇🍓🍒🍑🍍🥝🪐🌍🌎🌏]/u)
  })
})

/** 가짜 브라우저 저장소(값 = 문자열) */
function fakeKv(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init))
  return {
    m,
    kv: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) },
  }
}

// 오답 검사: 새로 고친 뒤에도 그날 첫 기록이 남아야 '하루 1회'가 지켜진다(메모리 저장소면 새로 고침 = 기록 0으로 돌아감).
describe('Moss Isle 기록 저장 — 키 best:moss-isle 1개', () => {
  it('첫 끝을 저장하고, 새 저장소 객체(새로 고침)로 읽어도 같은 날이면 replay', () => {
    const f = fakeKv()
    const g = runAngles(createGame({ mode: 'daily', date: GOLDEN.date }), GOLDEN.angles)
    expect(recordFinish(browserRecords(() => f.kv), g)).toMatchObject({ recorded: true })
    expect([...f.m.keys()]).toEqual([MOSS_BEST_KEY])
    expect(JSON.parse(f.m.get(MOSS_BEST_KEY)!)).toEqual({ date: GOLDEN.date, score: GOLDEN.score, best: GOLDEN.best, status: 'done' })
    const reloaded = browserRecords(() => f.kv)
    expect(isReplay(reloaded, GOLDEN.date)).toBe(true)
    const again = runAngles(createGame({ mode: 'daily', date: GOLDEN.date }), Array(30).fill(270))
    expect(recordFinish(reloaded, again)).toMatchObject({ recorded: false, reason: 'replay', record: { score: GOLDEN.score } })
    expect(JSON.parse(f.m.get(MOSS_BEST_KEY)!).score).toBe(GOLDEN.score)
  })

  it('다른 날짜 기록은 오늘 기록이 아니다(새 날 첫 끝이 덮어씀)', () => {
    const f = fakeKv({ [MOSS_BEST_KEY]: JSON.stringify({ date: '2026-12-18', score: 50, best: 3, status: 'over' }) })
    const s = browserRecords(() => f.kv)
    expect(s.get('2026-12-18')).toEqual({ date: '2026-12-18', score: 50, best: 3, status: 'over' })
    expect(isReplay(s, GOLDEN.date)).toBe(false)
    const g = runAngles(createGame({ mode: 'daily', date: GOLDEN.date }), GOLDEN.angles)
    expect(recordFinish(s, g)).toMatchObject({ recorded: true })
    expect(JSON.parse(f.m.get(MOSS_BEST_KEY)!).date).toBe(GOLDEN.date)
  })

  it('깨진 값·막힌 저장소: 기록 없음으로 보고 던지지 않는다', () => {
    for (const bad of ['', 'not json', '268', 'null', '{"date":"x","score":1,"best":0,"status":"over"}', '{"date":"2026-12-19","score":"1","best":0,"status":"done"}']) {
      expect(browserRecords(() => fakeKv({ [MOSS_BEST_KEY]: bad }).kv).get(GOLDEN.date), bad).toBeNull()
    }
    const throwing = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    const s = browserRecords(() => throwing)
    expect(s.get(GOLDEN.date)).toBeNull()
    expect(() => s.put({ date: GOLDEN.date, score: 1, best: 0, status: 'over' })).not.toThrow()
    expect(browserRecords(() => null).get(GOLDEN.date)).toBeNull()
  })

  it('연습 판은 저장소에 쓰지 않는다', () => {
    const f = fakeKv()
    const g = runAngles(createGame({ mode: 'practice', seed: 3 }), Array(40).fill(270))
    expect(recordFinish(browserRecords(() => f.kv), g)).toMatchObject({ recorded: false, reason: 'practice' })
    expect(f.m.size).toBe(0)
  })
})

// 오답 검사(#710): 골든 각도 열을 중간에서 끊고 새로 고친 뒤 나머지를 놓은 최종 점수가 268이 아니면 실패.
// 옛 4필드 값을 가진 브라우저에서 그날 기록이 사라지면 실패.
describe('Moss Isle 진행 저장·이어 하기(#710) — 키 best:moss-isle 1개', () => {
  for (const k of [1, 10, 29]) {
    it(`골든 30개를 k=${k}에서 끊어 저장·복원 뒤 나머지를 이어도 최종 점수 268 · 해시 ${GOLDEN.hash}`, () => {
      const f = fakeKv()
      const s1 = browserRecords(() => f.kv)
      s1.putProgress({ date: GOLDEN.date, status: 'play', angles: [...GOLDEN.angles.slice(0, k)] })
      expect([...f.m.keys()]).toEqual([MOSS_BEST_KEY])
      expect(JSON.parse(f.m.get(MOSS_BEST_KEY)!)).toEqual({
        date: GOLDEN.date,
        status: 'play',
        angles: [...GOLDEN.angles.slice(0, k)],
      })
      expect(s1.get(GOLDEN.date)).toBeNull()
      expect(isReplay(s1, GOLDEN.date)).toBe(false)

      // 새로 고침(새 저장소 인스턴스) → runAngles로 복원 후 나머지 이어 놓기
      const s2 = browserRecords(() => f.kv)
      const prog = s2.getProgress(GOLDEN.date)
      expect(prog).toEqual({ date: GOLDEN.date, status: 'play', angles: [...GOLDEN.angles.slice(0, k)] })
      const resumed = runAngles(createGame({ mode: 'daily', date: GOLDEN.date }), prog!.angles)
      expect(resumed.status).toBe('play')
      expect(resumed.index).toBe(k)

      // 복원 직후 이벤트: 이미 놓은 판이므로 moss_start는 다시 나가지 않는다
      const mark = resumedMark(resumed)
      expect(mark.started).toBe(true)
      expect(gameEvents(mark, resumed).events).toEqual([])

      runAngles(resumed, GOLDEN.angles.slice(k))
      expect(resumed.status).toBe('done')
      expect(resumed.score).toBe(GOLDEN.score)
      expect(resumed.best).toBe(GOLDEN.best)
      expect(stateHash(resumed)).toBe(GOLDEN.hash)

      // 끝나면 기존 4필드로 덮어씀
      expect(recordFinish(s2, resumed)).toMatchObject({ recorded: true, record: { date: GOLDEN.date, score: GOLDEN.score, best: GOLDEN.best, status: 'done' } })
      expect([...f.m.keys()]).toEqual([MOSS_BEST_KEY])
      expect(JSON.parse(f.m.get(MOSS_BEST_KEY)!)).toEqual({ date: GOLDEN.date, score: GOLDEN.score, best: GOLDEN.best, status: 'done' })
      expect(s2.getProgress(GOLDEN.date)).toBeNull()
    })
  }

  it('옛 4필드 값(over·done)을 가진 브라우저는 그날 기록이 그대로 유지되고 진행 저장이 덮어쓰지 못한다', () => {
    for (const legacy of [
      { date: GOLDEN.date, score: 120, best: 4, status: 'over' as const },
      { date: GOLDEN.date, score: GOLDEN.score, best: GOLDEN.best, status: 'done' as const },
    ]) {
      const f = fakeKv({ [MOSS_BEST_KEY]: JSON.stringify(legacy) })
      const s = browserRecords(() => f.kv)
      expect(s.get(GOLDEN.date)).toEqual(legacy)
      expect(s.getProgress(GOLDEN.date)).toBeNull()
      expect(isReplay(s, GOLDEN.date)).toBe(true)
      // 진행 저장 시도는 끝난 기록을 덮어쓰지 못한다
      s.putProgress({ date: GOLDEN.date, status: 'play', angles: [0, 30, 48] })
      expect(JSON.parse(f.m.get(MOSS_BEST_KEY)!)).toEqual(legacy)
      expect(s.get(GOLDEN.date)).toEqual(legacy)
    }
  })

  it('비정상 angles(빈 배열·31개 이상·음수·360 이상·소수·비숫자·비배열)은 기록 없음으로 안전 처리한다', () => {
    const badValues = [
      JSON.stringify({ date: GOLDEN.date, status: 'play', angles: [] }),
      JSON.stringify({ date: GOLDEN.date, status: 'play', angles: Array(31).fill(0) }),
      JSON.stringify({ date: GOLDEN.date, status: 'play', angles: [0, 360] }),
      JSON.stringify({ date: GOLDEN.date, status: 'play', angles: [-1] }),
      JSON.stringify({ date: GOLDEN.date, status: 'play', angles: [12.5] }),
      JSON.stringify({ date: GOLDEN.date, status: 'play', angles: [0, null] }),
      JSON.stringify({ date: GOLDEN.date, status: 'play', angles: ['0'] }),
      JSON.stringify({ date: GOLDEN.date, status: 'play', angles: '0,30' }),
      JSON.stringify({ date: GOLDEN.date, status: 'play' }),
    ]
    for (const raw of badValues) {
      const s = browserRecords(() => fakeKv({ [MOSS_BEST_KEY]: raw }).kv)
      expect(s.get(GOLDEN.date), raw).toBeNull()
      expect(s.getProgress(GOLDEN.date), raw).toBeNull()
      expect(isReplay(s, GOLDEN.date), raw).toBe(false)
    }
    // putProgress도 빈 배열·비정상 angles(31개·360·음수·소수·NaN)는 쓰지 않는다
    for (const bad of [[], Array(31).fill(0), [360], [-1], [1.5], [Number.NaN]]) {
      const f = fakeKv()
      browserRecords(() => f.kv).putProgress({ date: GOLDEN.date, status: 'play', angles: bad })
      expect(f.m.size).toBe(0)
    }
  })

  it('멀티탭·자정 경계 방어: 미래 날짜(오늘) 기록은 어제 탭의 put/putProgress가 덮어쓰지 못하고, 짧은 진행은 긴 진행을 덮어쓰지 못한다', () => {
    // 자정 경계: 오늘(2026-12-20) 완료 기록이 있을 때 어제(2026-12-19) 탭의 put·putProgress 모두 거부
    const todayDone = { date: '2026-12-20', score: 180, best: 4, status: 'done' as const }
    const f1 = fakeKv({ [MOSS_BEST_KEY]: JSON.stringify(todayDone) })
    const s1 = browserRecords(() => f1.kv)
    s1.putProgress({ date: GOLDEN.date, status: 'play', angles: [0, 30, 48] })
    s1.put({ date: GOLDEN.date, score: 268, best: 5, status: 'done' })
    expect(JSON.parse(f1.m.get(MOSS_BEST_KEY)!)).toEqual(todayDone)

    // 자정 경계: 오늘(2026-12-20) 진행 중 기록도 어제 탭의 put·putProgress가 덮어쓰지 못한다
    const todayPlay = { date: '2026-12-20', status: 'play' as const, angles: [10] }
    const f2 = fakeKv({ [MOSS_BEST_KEY]: JSON.stringify(todayPlay) })
    const s2 = browserRecords(() => f2.kv)
    s2.putProgress({ date: GOLDEN.date, status: 'play', angles: [0, 30, 48, 340] })
    s2.put({ date: GOLDEN.date, score: 268, best: 5, status: 'done' })
    expect(JSON.parse(f2.m.get(MOSS_BEST_KEY)!)).toEqual(todayPlay)

    // 멀티탭 같은 날: 짧은/같은 길이 angles는 긴 진행을 덮어쓰지 못하고, 더 긴 진행만 반영
    const f3 = fakeKv()
    const s3 = browserRecords(() => f3.kv)
    s3.putProgress({ date: GOLDEN.date, status: 'play', angles: [0, 30, 48, 340] })
    s3.putProgress({ date: GOLDEN.date, status: 'play', angles: [90] })
    s3.putProgress({ date: GOLDEN.date, status: 'play', angles: [1, 2, 3, 4] })
    expect(s3.getProgress(GOLDEN.date)?.angles).toEqual([0, 30, 48, 340])
    s3.putProgress({ date: GOLDEN.date, status: 'play', angles: [0, 30, 48, 340, 78] })
    expect(s3.getProgress(GOLDEN.date)?.angles).toEqual([0, 30, 48, 340, 78])

    // 같은 날 이미 완료 기록이 있으면 put 직접 호출도 덮어쓰지 못한다
    s3.put({ date: GOLDEN.date, score: 120, best: 4, status: 'over' })
    s3.put({ date: GOLDEN.date, score: 268, best: 5, status: 'done' })
    expect(JSON.parse(f3.m.get(MOSS_BEST_KEY)!)).toEqual({ date: GOLDEN.date, score: 120, best: 4, status: 'over' })
  })

  it('다른 날짜의 진행 저장은 오늘 진행으로 복원하지 않는다', () => {
    const f = fakeKv({ [MOSS_BEST_KEY]: JSON.stringify({ date: '2026-12-18', status: 'play', angles: [0, 30] }) })
    const s = browserRecords(() => f.kv)
    expect(s.getProgress(GOLDEN.date)).toBeNull()
    expect(s.get(GOLDEN.date)).toBeNull()
  })

  it('복원 뒤 첫 합치기가 일어나면 moss_first_merge는 1회, moss_start는 0회', () => {
    const g = runAngles(createGame({ mode: 'daily', date: GOLDEN.date }), [GOLDEN.angles[0]])
    expect(g.index).toBe(1)
    expect(g.merges).toBe(0)
    let mark = resumedMark(g)
    expect(gameEvents(mark, g).events).toEqual([])
    runAngles(g, [GOLDEN.angles[0]]) // 같은 각도에 두 번째 씨앗 → 첫 합치기
    const r = gameEvents(mark, g)
    mark = r.mark
    expect(r.events).toEqual([MOSS_FIRST_MERGE])
    expect(gameEvents(mark, g).events).toEqual([])
  })
})
