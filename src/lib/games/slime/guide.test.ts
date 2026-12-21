import { describe, expect, it } from 'vitest'
import { attemptScore, HINT_STAR_CAP } from './daily'
import { simulate } from './engine'
import { bubbleRect, cardRect, demoGesture, failReason, guideView, hintCapsStars, hintLevel, inkSpent, keepClear, rectsOverlap, shownHintLine, shownStars, titleCardSpot } from './guide'
import { runLine, waypointsToRaw } from './solver'
import { C5_ISLE } from './stage5Candidate'
import { J6_HOLLOW, SLIME_STAGES, STAGE_HINTS, T2_BOUNCE } from './stages'
import { EN, KO } from './strings'
import { polyLength } from './strokePipeline'
import { DEFAULT_PHYSICS, type Pt } from './types'

/** 점 p에서 폴리라인까지 최단 거리. */
function distToLine(p: Pt, line: Pt[]): number {
  let best = Infinity
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]
    const b = line[i]
    const dx = b.x - a.x
    const dy = b.y - a.y
    const l2 = dx * dx + dy * dy || 1
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2))
    best = Math.min(best, Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)))
  }
  return best
}
const meanDist = (a: Pt[], b: Pt[]) => a.reduce((s, p) => s + distToLine(p, b), 0) / a.length
const view = (stageIndex: number, failStreak = 0, tried = failStreak > 0) => guideView({ stageIndex, stage: SLIME_STAGES[stageIndex], tried, failStreak, failAt: failStreak ? { x: 200, y: 300 } : null })

describe('#319 시연 — 1단계 첫 화면에만, 정답이 아닌 제스처 예시', () => {
  it('2~6단계 시작 화면에는 시연 선도 추천 길 점선도 없다', () => {
    for (let i = 1; i < SLIME_STAGES.length; i++) {
      const v = view(i)
      expect(v.demo, SLIME_STAGES[i].id).toBeNull()
      expect(v.path, SLIME_STAGES[i].id).toBeNull()
      expect(v.bubble).toBe('intro')
    }
  })
  it('1단계 첫 화면에는 시연이 있고, 한 번 그어 본 뒤에는 없다', () => {
    expect(view(0).demo).not.toBeNull()
    expect(guideView({ stageIndex: 0, stage: SLIME_STAGES[0], tried: true, failStreak: 0, failAt: null }).demo).toBeNull()
  })
  it('시연 선은 추천 길과 평균 40px 이상 떨어져 있다(정답을 대신 그리지 않는다)', () => {
    const st = SLIME_STAGES[0]
    const demo = view(0).demo!
    expect(meanDist(demo, shownHintLine(st)!)).toBeGreaterThanOrEqual(40)
    expect(demo).toEqual(demoGesture(st))
  })
})

describe('#319 힌트 2단 — 1차는 실패 지점·시작점, 2차에 전체 길', () => {
  it('실패 횟수 → 힌트 단계', () => {
    expect([0, 1, 2, 3].map(hintLevel)).toEqual([0, 1, 2, 2])
  })
  it('1번 실패: 전체 길은 그리지 않고 ✕와 추천 시작점만', () => {
    for (let i = 0; i < SLIME_STAGES.length; i++) {
      const v = view(i, 1)
      expect(v.path, SLIME_STAGES[i].id).toBeNull()
      expect(v.demo).toBeNull()
      expect(v.failMark).toEqual({ x: 200, y: 300 })
      expect(v.start).toEqual(shownHintLine(SLIME_STAGES[i])![0])
      expect(v.bubble).toBe('hint1')
    }
  })
  it('2번 연속 실패: 전체 추천 길 점선', () => {
    for (let i = 0; i < SLIME_STAGES.length; i++) {
      const v = view(i, 2)
      expect(v.path).toEqual(shownHintLine(SLIME_STAGES[i]))
      expect(v.bubble).toBe('hint2')
    }
  })
  it('별 상한은 전체 길을 본 시도(2차)만 — 1차 힌트로 깬 판은 상한 없음(점수 규칙 불변)', () => {
    expect(hintCapsStars(0)).toBe(false)
    expect(hintCapsStars(1)).toBe(false)
    expect(hintCapsStars(2)).toBe(true)
    const st = SLIME_STAGES[0]
    const full = attemptScore('nest', 3, 300, st.ink, false)
    expect(attemptScore('nest', 3, 300, st.ink, hintCapsStars(1))).toBe(full)
    expect(attemptScore('nest', 3, 300, st.ink, hintCapsStars(2))).toBe(full - (3 - HINT_STAR_CAP) * 100)
  })
})

describe('#319 추천 길(화면) — 모두 별 3개 도착, 6단계는 잉크 15% 이상 남김', () => {
  it('보여 주는 추천 길은 단계마다 별 3개로 도착한다', () => {
    for (const st of SLIME_STAGES) {
      const line = shownHintLine(st)!
      const r = simulate(st, [line], DEFAULT_PHYSICS)
      expect(r, st.id).toMatchObject({ outcome: 'nest', acorns: 3 })
      expect(polyLength(line)).toBeLessThanOrEqual(st.ink)
    }
  })
  it('6단계 힌트 길: 잉크 막대 표시(반올림 %)로 15% 이상 남는다', () => {
    const used = polyLength(shownHintLine(J6_HOLLOW)!)
    const left = Math.max(0, Math.round(100 * (1 - used / J6_HOLLOW.ink)))
    expect(left).toBeGreaterThanOrEqual(15)
  })
  it('엔진 골든용 STAGE_HINTS는 그대로다(6단계 원래 길은 잉크 1%만 남는다 — 그래서 화면용 길을 따로 둔다)', () => {
    expect(STAGE_HINTS['j-hollow']).toEqual([{ x: 33, y: 261 }, { x: 78, y: 265 }, { x: 122, y: 269 }])
  })
})

describe('#319 자리 — STAGE 카드·말풍선이 별·말랑이를 덮지 않는다', () => {
  it('STAGE 카드(보수적 크기)는 말풍선·별·말랑이·꽃과 겹치지 않는다(1~6단계)', () => {
    for (const st of SLIME_STAGES) {
      const card = cardRect(titleCardSpot(st))
      for (const r of keepClear(st)) expect(rectsOverlap(card, r), `${st.id} ${JSON.stringify(r)}`).toBe(false)
    }
  })
  it('말풍선은 말랑이 그림(중심 위 26px)을 덮지 않는다(3단계 포함)', () => {
    for (const st of SLIME_STAGES) {
      const sprite = { x0: st.spawn.x - 22, y0: st.spawn.y - 26, x1: st.spawn.x + 22, y1: st.spawn.y + 18 }
      expect(rectsOverlap(bubbleRect(st), sprite), st.id).toBe(false)
      expect(bubbleRect(st).y0).toBeGreaterThanOrEqual(0)
    }
  })
})

describe('#319 단계별 한 줄 안내', () => {
  it('2~6단계 말풍선·상태줄은 단계마다 있고 서로 다르다(EN·KO)', () => {
    for (const tx of [EN, KO]) {
      const bubbles = SLIME_STAGES.map((s) => tx.stageBubble[s.id])
      expect(bubbles.every(Boolean)).toBe(true)
      expect(tx.stageBubble[SLIME_STAGES[0].id]).toBe(tx.startBubble)
      // 3·4단계는 같은 요소(기둥 넘기)라 같은 문구여도 된다. 2·3·5·6은 서로 다르다
      expect(new Set([1, 2, 4, 5].map((i) => bubbles[i])).size).toBe(4)
      expect(SLIME_STAGES.every((s) => !!tx.stageStatus[s.id])).toBe(true)
    }
  })
  it('6단계 상태줄은 말풍선(짧은 받침)과 반대되는 "꽃까지 긋기"를 말하지 않는다', () => {
    expect(EN.stageStatus['j-hollow']).not.toMatch(/to the flower/i)
    expect(KO.stageStatus['j-hollow']).not.toMatch(/꽃까지/)
  })
})

describe('#380 실패 이유 한 줄 — Stuck 한 단어 대신 무엇에 막혔는지', () => {
  const run = (stageIndex: number, wp: number[][]) => {
    const st = SLIME_STAGES[stageIndex]
    const line = runLine(st, waypointsToRaw(wp.map(([x, y]) => ({ x, y }))))!.line
    const tr: Pt[] = []
    const r = simulate(st, [line], DEFAULT_PHYSICS, tr)
    return { outcome: r.outcome, why: failReason(st, r.outcome, tr, line), st, line }
  }
  it('선에 닿지도 않고 떨어지면 missed(말랑이는 곧장 아래로 떨어진다)', () => {
    expect(run(0, [[200, 150], [360, 200]])).toMatchObject({ outcome: 'fell', why: 'missed' })
  })
  it('선을 타다 끝에서 미끄러져 나가면 fell', () => {
    expect(run(0, [[60, 160], [180, 250], [260, 240]])).toMatchObject({ outcome: 'fell', why: 'fell' })
  })
  it('3단계 기둥 옆에서 멈추거나 떨면 wall', () => {
    expect(run(2, [[60, 130], [190, 300]])).toMatchObject({ outcome: 'stalled', why: 'wall' })
    expect(run(2, [[60, 130], [195, 420]])).toMatchObject({ outcome: 'timeout', why: 'wall' })
  })
  it('오르막에서 멈추면 flat', () => {
    expect(run(0, [[60, 160], [150, 250], [250, 200]])).toMatchObject({ outcome: 'stalled', why: 'flat' })
  })
  it('독꽃은 poison', () => {
    expect(run(1, [[60, 150], [130, 210]])).toMatchObject({ outcome: 'spiked', why: 'poison' })
  })
  it('6단계: 잉크를 다 쓴(0%) 긴 선은 ink — 선이 끊긴 곳에서 떨어졌다', () => {
    const r = run(5, [[40, 160], [100, 300], [150, 420]])
    expect(inkSpent(r.st, r.line)).toBe(true)
    expect(r.why).toBe('ink')
  })
  it('도착이면 이유 없음 / 모든 이유에 영어·한국어 한 줄과 말풍선이 있다', () => {
    const st = SLIME_STAGES[0]
    const line = shownHintLine(st)!
    const tr: Pt[] = []
    expect(failReason(st, simulate(st, [line], DEFAULT_PHYSICS, tr).outcome, tr, line)).toBeNull()
    for (const k of ['poison', 'time', 'ink', 'missed', 'bounce', 'fell', 'wall', 'flat'] as const)
      for (const t of [EN, KO]) {
        expect(t.failLine[k].length).toBeGreaterThan(20)
        expect(t.failLine[k]).not.toMatch(/^Stuck$/)
        expect(t.failBubble[k].length).toBeGreaterThan(0)
      }
  })

  it('카드 547 5단계(b-isle · s-bounce) 튕김판에서 튕겨 나간 실패는 fell(Slid off)이 아니라 bounce', () => {
    // 12-14 교체 5단계 b-isle: 청록 튕김판 오른쪽 끝에서 오른쪽 밖(x>390)으로 튕겨 나감
    const lineRight = runLine(C5_ISLE, waypointsToRaw([{ x: 48, y: 130 }, { x: 155, y: 185 }]))!.line
    const trRight: Pt[] = []
    const rRight = simulate(C5_ISLE, [lineRight], DEFAULT_PHYSICS, trRight)
    expect(rRight.outcome).toBe('fell')
    expect(trRight[trRight.length - 1].x).toBeGreaterThan(390)
    expect(failReason(C5_ISLE, rRight.outcome, trRight, lineRight)).toBe('bounce')
    expect(EN.failLine.bounce).not.toMatch(/Slid off/i)
    expect(EN.failBubble.bounce).not.toMatch(/Slid off/i)

    // 12-14 교체 5단계 b-isle: 청록 튕김판에서 튕겼으나 굴에 못 들어가고 떨어짐
    const linePad = runLine(C5_ISLE, waypointsToRaw([{ x: 48, y: 130 }, { x: 140, y: 185 }]))!.line
    const trPad: Pt[] = []
    const rPad = simulate(C5_ISLE, [linePad], DEFAULT_PHYSICS, trPad)
    expect(rPad.outcome).toBe('fell')
    expect(failReason(C5_ISLE, rPad.outcome, trPad, linePad)).toBe('bounce')

    // 12-14 교체 5단계 b-isle: 튕김판에 닿지 않고 왼쪽으로 떨어지면 그대로 fell
    const lineLeft = runLine(C5_ISLE, waypointsToRaw([{ x: 54, y: 150 }, { x: 95, y: 145 }]))!.line
    const trLeft: Pt[] = []
    const rLeft = simulate(C5_ISLE, [lineLeft], DEFAULT_PHYSICS, trLeft)
    expect(rLeft.outcome).toBe('fell')
    expect(failReason(C5_ISLE, rLeft.outcome, trLeft, lineLeft)).toBe('fell')

    // 구 5단계 s-bounce에서도 청록 튕김판에서 오른쪽 밖으로 튕겨 나가면 bounce
    const lineOld = runLine(T2_BOUNCE, waypointsToRaw([{ x: 40, y: 200 }, { x: 200, y: 270 }, { x: 325, y: 460 }]))!.line
    const trOld: Pt[] = []
    const rOld = simulate(T2_BOUNCE, [lineOld], DEFAULT_PHYSICS, trOld)
    expect(rOld.outcome).toBe('fell')
    expect(failReason(T2_BOUNCE, rOld.outcome, trOld, lineOld)).toBe('bounce')
  })
})

describe('#380 판 위 별 표기 = 상한', () => {
  it('힌트 시도는 3개를 먹어도 2개로 보이고, 표시 별 점수 = attemptScore의 별 점수', () => {
    expect(shownStars(3, true, HINT_STAR_CAP)).toBe(2)
    expect(shownStars(1, true, HINT_STAR_CAP)).toBe(1)
    expect(shownStars(3, false, HINT_STAR_CAP)).toBe(3)
    for (const capped of [true, false])
      for (let a = 0; a <= 3; a++) expect(shownStars(a, capped, HINT_STAR_CAP) * 100 + 40).toBe(attemptScore('nest', a, 60, 100, capped))
  })
})
