import { describe, expect, it } from 'vitest'
import { createGame, release, runAngles, step, type Game } from './engine'
import { FRESH, gameEvents, MOSS_FIRST_MERGE, MOSS_START, shareEvents, shareLine, STAGE_EMOJI, type MossMark } from './events'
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
