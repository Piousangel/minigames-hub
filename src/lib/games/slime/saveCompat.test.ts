import { describe, expect, it } from 'vitest'
import { currentStage, dailyOver, dailyTotal, parseProgress, slimeDayKey, stageState, type DailyProgress } from './daily'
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
  it('깨진 값·칸 수 초과·배열 아님은 빈 진행으로 시작한다(예전과 같음)', () => {
    for (const bad of [null, '', '{', '{"a":1}', '[[],[],[],[],[],[],[]]', '[1,2]', '[]']) {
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
