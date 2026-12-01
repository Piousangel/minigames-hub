import { describe, expect, it } from 'vitest'
import { currentStage, dailyOver, dailyTotal, parseProgress, progressForSave, recordAttempt, slimeDayKey, slimeSubmitBody, stageState, type Attempt, type DailyProgress } from './daily'
import { SLIME_STAGES } from './stages'
import { verifyDay } from './verify'
import { runLine, waypointsToRaw } from './solver'
import { STAGE_HINTS } from './stages'

/**
 * 저장 호환 골든(12-01, 6단계 출시): 6단계 이전 번들이 남긴 `slime:daily2:<날짜>` 값(5칸 배열)을 그대로 고정해 두고,
 * 새 번들이 읽으면 ① 1~5단계 시도가 한 글자도 안 바뀌고 ② 6단계가 열리는지 본다. 이 값을 고치지 말 것 — 실제 사용자 기기에 남아 있는 형식이다.
 */
const OLD_5_DONE =
  '[[{"outcome":"nest","stars":3,"score":372,"hint":false,"line":[[66,520],[246,540]]}],' +
  '[{"outcome":"spiked","stars":1,"score":0,"hint":false},{"outcome":"nest","stars":2,"score":255,"hint":false}],' +
  '[{"outcome":"fell","stars":0,"score":0,"hint":false},{"outcome":"stalled","stars":1,"score":0,"hint":false},{"outcome":"fell","stars":0,"score":0,"hint":true}],' +
  '[{"outcome":"nest","stars":3,"score":351,"hint":false}],' +
  '[{"outcome":"nest","stars":2,"score":233,"hint":true}]]'
const OLD_3_MIDWAY = '[[{"outcome":"nest","stars":3,"score":372,"hint":false}],[{"outcome":"nest","stars":2,"score":255,"hint":false}],[{"outcome":"fell","stars":0,"score":0,"hint":false}],[],[]]'

describe('저장 호환 골든 — 옛 5칸 저장값', () => {
  it('저장 키 형식은 그대로다', () => {
    expect(slimeDayKey('2026-12-01')).toBe('slime:daily2:2026-12-01')
  })
  it('풀은 6단계이고 앞 5단계 id·순서가 출시 때와 같다', () => {
    expect(SLIME_STAGES.map((s) => s.id)).toEqual(['g-slide', 'c-meadow', 'g-wall', 's-wall-b', 's-bounce', 'j-hollow'])
  })
  it('1~5단계를 끝낸 옛 저장값: 기록이 그대로이고 6단계가 열린다', () => {
    const old = JSON.parse(OLD_5_DONE) as DailyProgress
    const p = parseProgress(OLD_5_DONE, SLIME_STAGES.length)
    expect(p).toHaveLength(6)
    expect(p.slice(0, 5)).toEqual(old) // 깊은 같음: 시도·점수·힌트·선
    expect(p[5]).toEqual([])
    expect(dailyTotal(p)).toBe(dailyTotal(old)) // 372+255+0+351+233
    expect(dailyTotal(p)).toBe(1211)
    expect([0, 1, 2, 3, 4].map((i) => stageState(p, i))).toEqual(['cleared', 'cleared', 'failed', 'cleared', 'cleared'])
    expect(stageState(p, 5)).toBe('open')
    expect(currentStage(p)).toBe(5)
    expect(dailyOver(p)).toBe(false)
  })
  it('중간까지 한 옛 저장값: 이어서 하던 단계가 그대로 열려 있고 6단계는 잠겨 있다', () => {
    const p = parseProgress(OLD_3_MIDWAY, SLIME_STAGES.length)
    expect(p).toHaveLength(6)
    expect(currentStage(p)).toBe(2)
    expect(stageState(p, 5)).toBe('locked')
  })
  it('새 6칸 저장값은 그대로 읽는다', () => {
    const six = JSON.stringify([...JSON.parse(OLD_5_DONE), [{ outcome: 'nest', stars: 3, score: 340, hint: false }]])
    const p = parseProgress(six, 6)
    expect(p[5][0].score).toBe(340)
    expect(dailyOver(p)).toBe(true)
  })
  it('깨진 값·배열 아님·빈 배열은 빈 진행으로 시작한다(예전과 같음)', () => {
    for (const bad of [null, '', '{', '{"a":1}', '[[],[],[],[],[],[],[]]', '[1,2]', '[]', '[[],[],[],[],[],[],5]']) {
      expect(parseProgress(bad, 6)).toEqual([[], [], [], [], [], []])
    }
  })
  it('칸마다 시도는 3개까지만 읽는다(예전과 같음)', () => {
    const p = parseProgress('[[{"outcome":"fell","stars":0,"score":0,"hint":false},{"outcome":"fell","stars":0,"score":0,"hint":false},{"outcome":"fell","stars":0,"score":0,"hint":false},{"outcome":"nest","stars":3,"score":300,"hint":false}]]', 6)
    expect(p[0]).toHaveLength(3)
  })
})

describe('저장 호환 — 서버 재생 검증', () => {
  const day = '2026-12-01'
  const hintLine = (id: string) => runLine(SLIME_STAGES.find((s) => s.id === id)!, waypointsToRaw(STAGE_HINTS[id]))!.line.map((q) => [Math.round(q.x * 2), Math.round(q.y * 2)])
  const five = SLIME_STAGES.slice(0, 5).map((s) => [{ lines: [hintLine(s.id)] }])
  it('옛 번들의 5칸 제출은 그대로 통과하고 점수가 같다', () => {
    const r = verifyDay(day, five)
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.cleared).toBe(5)
  })
  it('6칸 제출(6단계 젤리 선 포함)이 통과하고 6단계를 깬 것으로 센다', () => {
    const r = verifyDay(day, [...five, [{ lines: [hintLine('j-hollow')] }]])
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.cleared).toBe(6)
      expect(r.stages[5][0]).toMatchObject({ outcome: 'nest', stars: 3 })
    }
  })
  it('5단계를 지나가지 않았는데 6단계 시도를 보내면 거부', () => {
    const r = verifyDay(day, [...five.slice(0, 4), [], [{ lines: [hintLine('j-hollow')] }]])
    expect(r).toMatchObject({ ok: false, error: 'locked @6' })
  })
})

/**
 * #298(리뷰 ② 후속) — 풀 길이가 저장값 길이와 다를 때.
 * ① 부분 되돌리기(풀에서 6단계만 뺌): 6칸 저장값을 5칸 풀로 읽어도 1~5칸은 살아야 한다(앞 N칸만 읽기).
 * ② 저장할 때 기존 값이 더 길면 뒤 칸을 보존한다(되돌린 번들·배포 전부터 열린 탭이 더 긴 기록을 지우지 않게).
 */
const SIX_DONE = JSON.stringify([...(JSON.parse(OLD_5_DONE) as DailyProgress), [{ outcome: 'nest', stars: 3, score: 340, hint: false }]])

describe('#298 부분 되돌리기 — 긴 저장값은 앞 N칸만 읽는다', () => {
  it('6칸 저장값을 5단계 풀로 읽으면 1~5칸이 원본 그대로다(빈 판이 되지 않는다)', () => {
    const p = parseProgress(SIX_DONE, 5)
    expect(p).toHaveLength(5)
    expect(p).toEqual(JSON.parse(OLD_5_DONE))
    expect(dailyTotal(p)).toBe(1211)
    expect(dailyOver(p)).toBe(true)
  })
  it('7칸 저장값(다음 단계가 생긴 뒤의 값)도 6단계 풀에서 앞 6칸을 읽는다', () => {
    const seven = JSON.stringify([...(JSON.parse(SIX_DONE) as DailyProgress), [{ outcome: 'fell', stars: 0, score: 0, hint: false }]])
    const p = parseProgress(seven, 6)
    expect(p).toEqual(JSON.parse(SIX_DONE))
  })
})

describe('#298 저장 — 기존 값이 더 길면 뒤 칸을 보존한다', () => {
  it('되돌린 5단계 번들이 6칸 저장값 위에 저장해도 6번째 칸이 남는다(재출시 때 그대로 읽힌다)', () => {
    const five = parseProgress(SIX_DONE, 5)
    const saved = progressForSave(SIX_DONE, five)
    expect(saved).toEqual(JSON.parse(SIX_DONE))
    expect(parseProgress(JSON.stringify(saved), 6)[5][0].score).toBe(340)
  })
  it('이 번들 풀을 다 끝냈을 때 앞 칸은 메모리 진행이 이기고 뒤 칸만 붙인다', () => {
    const five = parseProgress(SIX_DONE, 5)
    expect(dailyOver(five)).toBe(true)
    const saved = progressForSave(SIX_DONE, five)
    expect(saved.slice(0, 5)).toEqual(five)
    expect(saved[5]).toEqual(JSON.parse(SIX_DONE)[5])
  })
  it('이 번들 풀이 아직 진행 중이면 뒤 칸을 붙이지 않는다(잠긴 칸 점수·locked 제출 방지, #305 리뷰 ②)', () => {
    const mem = parseProgress(OLD_3_MIDWAY, 5)
    const next = recordAttempt(mem, 2, { outcome: 'nest', stars: 1, score: 140, hint: false })
    expect(dailyOver(next)).toBe(false)
    expect(progressForSave(SIX_DONE, next)).toEqual(next)
  })
  it('기존 값이 같거나 짧거나 깨졌으면 메모리 진행 그대로(6칸으로 쓴다)', () => {
    const p = parseProgress(OLD_5_DONE, 6)
    for (const prev of [null, '', '{', OLD_5_DONE, SIX_DONE, '[[],[],[],[],[],[],5]']) {
      expect(progressForSave(prev, p)).toEqual(p)
    }
  })
})

describe('#298 통합 — 옛 5칸 저장(모든 시도에 선) → 6단계 시도 → 제출 → 서버 재생', () => {
  const day = '2026-12-01'
  const wire = (id: string) => runLine(SLIME_STAGES.find((s) => s.id === id)!, waypointsToRaw(STAGE_HINTS[id]))!.line.map((q) => [Math.round(q.x * 2), Math.round(q.y * 2)])
  /** 보드 위쪽 빈 곳의 짧은 가로선(64px) — 모든 스테이지에서 형식은 통과하고 도착은 못 한다. */
  const miss = Array.from({ length: 9 }, (_, i) => [2 * (300 + i * 8), 80])
  // 배포 전 번들이 실제로 쓰던 모양: 시도마다 그은 선. 1 깸 / 2 실패 후 깸 / 3 실패 2번 후 힌트 깸 / 4 3번 실패 / 5 깸
  const lines5 = [[wire('g-slide')], [miss, wire('c-meadow')], [miss, miss, wire('g-wall')], [miss, miss, miss], [wire('s-bounce')]]
  /** 그날 클라가 기록했을 시도 = 엔진 결과(서버와 같은 함수). 저장값 픽스처를 이 결과로 만든다. */
  const asStored = (stage: number, ls: number[][][]): Attempt[] => {
    const r = verifyDay(day, [...lines5.slice(0, stage).map((l) => l.map((x) => ({ lines: [x] }))), ls.map((x) => ({ lines: [x] }))])
    if (!r.ok) throw new Error(r.error)
    return r.stages[stage].map((a, k) => ({ ...a, line: ls[k] }))
  }
  const OLD_5_LINES = JSON.stringify(lines5.map((ls, i) => asStored(i, ls)))

  it('픽스처는 옛 5칸이고 모든 시도에 선이 있다', () => {
    const v = JSON.parse(OLD_5_LINES) as DailyProgress
    expect(v).toHaveLength(5)
    expect(v.flat().every((a) => Array.isArray(a.line) && a.line.length >= 2)).toBe(true)
    expect(v.map((l) => l.length)).toEqual([1, 2, 3, 3, 1])
    expect(v[2][2].hint).toBe(true)
  })
  it('parseProgress → 6단계 시도 기록 → slimeSubmitBody → verifyDay: 통과, 6단계 깸, 클라 합계 = 서버 합계', () => {
    const p = parseProgress(OLD_5_LINES, SLIME_STAGES.length)
    expect(currentStage(p)).toBe(5)
    const [a6] = asStored(5, [wire('j-hollow')])
    expect(a6.outcome).toBe('nest')
    const next = recordAttempt(p, 5, a6)
    expect(next).not.toBe(p)
    const body = slimeSubmitBody(day, next, 'tester', 'vid-1')
    expect(body).not.toBeNull()
    const r = verifyDay(day, body!.stages)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.cleared).toBe(5) // 4단계는 3번 실패
      expect(r.stages[5][0]).toMatchObject({ outcome: 'nest', stars: 3 })
      expect(r.total).toBe(dailyTotal(next))
      expect(r.stages.map((l) => l.map((a) => a.score))).toEqual(next.map((l) => l.map((a) => a.score)))
    }
  })
  it('6단계를 아직 안 했을 때의 제출(끝 빈 칸 잘림)은 5칸 본문이고 그대로 통과한다', () => {
    const p = parseProgress(OLD_5_LINES, SLIME_STAGES.length)
    const body = slimeSubmitBody(day, p, 'tester', 'vid-1')
    expect((body!.stages as unknown[]).length).toBe(5)
    const r = verifyDay(day, body!.stages)
    expect(r.ok && r.total).toBe(dailyTotal(p))
  })
})

describe('#307 깨진 칸 원소 — 시도가 객체가 아니면 빈 진행', () => {
  const NEST = '{"outcome":"nest","stars":3,"score":372,"hint":false}'
  const BROKEN = ['[[null]]', '[[1]]', '[["nest"]]', '[[[]]]', '[[true]]', `[[${NEST}],[null]]`, `[[${NEST},null]]`, `[[${NEST}],[],[],[],[],[],[[]]]`]
  it('parseProgress는 빈 진행을 돌려주고 stageState·currentStage·dailyTotal이 던지지 않는다', () => {
    for (const bad of BROKEN) {
      const p = parseProgress(bad, 6)
      expect(() => [0, 1, 2, 3, 4, 5].map((i) => stageState(p, i)), bad).not.toThrow()
      expect(p, bad).toEqual([[], [], [], [], [], []])
      expect(currentStage(p)).toBe(0)
      expect(dailyTotal(p)).toBe(0)
    }
  })
  it('progressForSave는 깨진 기존 값을 무시하고 메모리 진행을 그대로 쓴다(깨진 꼬리를 붙이지 않는다)', () => {
    const done5 = parseProgress(OLD_5_DONE, 5)
    expect(dailyOver(done5)).toBe(true)
    for (const bad of [...BROKEN, `[[${NEST}],[],[],[],[],[null]]`, `[[${NEST}],[],[],[],[],[[1]]]`]) {
      expect(progressForSave(bad, done5), bad).toEqual(done5)
    }
  })
  it('정상 옛 5칸·6칸 저장값은 그대로 읽힌다', () => {
    expect(parseProgress(OLD_5_DONE, 6).slice(0, 5)).toEqual(JSON.parse(OLD_5_DONE))
    expect(parseProgress(OLD_3_MIDWAY, 6).slice(0, 5)).toEqual(JSON.parse(OLD_3_MIDWAY))
    expect(parseProgress(SIX_DONE, 6)).toEqual(JSON.parse(SIX_DONE))
  })
})
