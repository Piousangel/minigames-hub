import { describe, expect, it } from 'vitest'
import { simulate } from './engine'
import { bubbleY, demoGesture } from './guide'
import {
  COUNTER,
  FLY_MS,
  INK_STRIP,
  INK_TICK_MIN_MS,
  INK_TICK_PX,
  PERFECT_STEP_MS,
  PRESS_DEPTH,
  SUCK_MS,
  burstStart,
  collectStar,
  counterRect,
  counterValue,
  dueBursts,
  endRun,
  filledCount,
  flightPos,
  inkTick,
  newPress,
  newStarHud,
  pressedLine,
  settleFlights,
  slotCenter,
  slotLook,
  stepPress,
  suckLook,
  topBubbleLayout,
  BUBBLE2_H,
  wallImpacts,
} from './hud'
import { planForDay } from './plan'
import { C4_STEPS } from './stage4Candidate'
import { C5_ISLE } from './stage5Candidate'
import { SLIME_STAGES } from './stages'
import { EN } from './strings'
import { playerLine } from './strokePipeline'
import { BOARD_H, BOARD_W, CONST, DEFAULT_PHYSICS, type Pt, type Rect, type Stage } from './types'

/** 카드 760 판 위 HUD(화면 전용): 별 카운터 상태·자리, 선 눌림, 그리기 틱, 벽 충돌·빨려 듦, 움직임 줄이기 분기. */
const ALL: Stage[] = [...SLIME_STAGES, C4_STEPS, C5_ISLE]
const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
const sq = (p: Pt, r: number): Rect => ({ x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r })

describe('별 카운터 상태', () => {
  it('먹은 별은 다음 빈 칸으로 날아가 FLY_MS 뒤에 찬다(칸 번호 순서, 3개 넘게 먹어도 3칸)', () => {
    const h = newStarHud()
    collectStar(h, { x: 70, y: 144 }, 1000, false)
    expect(h.flights).toHaveLength(1)
    expect(filledCount(h)).toBe(0)
    expect(settleFlights(h, 1000 + FLY_MS - 1)).toEqual([])
    collectStar(h, { x: 100, y: 273 }, 1200, false)
    expect(h.flights.map((f) => f.slot)).toEqual([0, 1])
    expect(settleFlights(h, 1000 + FLY_MS)).toEqual([0])
    expect(counterValue(h)).toBe(1)
    expect(settleFlights(h, 1200 + FLY_MS)).toEqual([1])
    expect(settleFlights(h, 99999)).toEqual([])
    collectStar(h, { x: 231, y: 422 }, 2000, false)
    collectStar(h, { x: 0, y: 0 }, 2001, false)
    expect(h.flights).toHaveLength(1)
    settleFlights(h, 5000)
    expect(filledCount(h)).toBe(3)
  })

  it('나는 별: 출발점에서 칸으로, 가는 동안 위로 휘고 작아진다', () => {
    const h = newStarHud()
    collectStar(h, { x: 231, y: 422 }, 0, false)
    const f = h.flights[0]
    expect(flightPos(f, 0).p).toEqual({ x: 231, y: 422 })
    const end = flightPos(f, FLY_MS)
    expect(end.p.x).toBeCloseTo(slotCenter(0).x)
    expect(end.p.y).toBeCloseTo(slotCenter(0).y)
    expect(end.size).toBeLessThan(flightPos(f, 0).size)
    const mid = flightPos(f, FLY_MS / 2).p
    expect(mid.y).toBeLessThan((422 + slotCenter(0).y) / 2)
  })

  it('1/3 착지: 못 먹은 두 칸은 회색 윤곽(missed)으로 바뀌고 3/3 연출은 없다', () => {
    const h = newStarHud()
    collectStar(h, { x: 70, y: 144 }, 0, false)
    settleFlights(h, FLY_MS)
    endRun(h, 'land', 2000, 1)
    expect(slotLook(h, 0, 2100, false).state).toBe('filled')
    expect(slotLook(h, 1, 2000, false)).toMatchObject({ state: 'missed', grey: 0 })
    expect(slotLook(h, 2, 2400, false)).toMatchObject({ state: 'missed', grey: 1 })
    expect(burstStart(h)).toBeNull()
    expect(dueBursts(h, 9999)).toEqual([])
    expect(counterValue(h)).toBe(1)
  })

  it('3/3 착지: 날던 별이 다 찬 뒤 칸이 PERFECT_STEP_MS 간격으로 한 번씩 터진다', () => {
    const h = newStarHud()
    collectStar(h, { x: 70, y: 144 }, 0, false)
    collectStar(h, { x: 100, y: 273 }, 450, false)
    collectStar(h, { x: 231, y: 422 }, 850, false)
    endRun(h, 'land', 950, 3) // 마지막 별이 아직 나는 중에 착지
    const s = burstStart(h)!
    expect(s).toBeGreaterThanOrEqual(850 + FLY_MS)
    expect(dueBursts(h, s - 1)).toEqual([])
    expect(dueBursts(h, s)).toEqual([0])
    expect(dueBursts(h, s + PERFECT_STEP_MS - 1)).toEqual([])
    expect(dueBursts(h, s + 2 * PERFECT_STEP_MS)).toEqual([1, 2])
    expect(dueBursts(h, s + 99999)).toEqual([])
    settleFlights(h, s)
    expect(slotLook(h, 1, s + PERFECT_STEP_MS + 100, false).scale).toBeGreaterThan(1.2) // 터지며 튄다
  })

  it('힌트 상한(보여 주는 별 2): 별 3개를 먹어도 착지 뒤 카운터는 2/3, 셋째 칸은 회색', () => {
    const h = newStarHud()
    for (const t of [0, 100, 200]) collectStar(h, { x: 0, y: 0 }, t, false)
    settleFlights(h, 5000)
    endRun(h, 'land', 5000, 2)
    expect(counterValue(h)).toBe(2)
    expect(slotLook(h, 2, 5000, false).state).toBe('missed')
    expect(burstStart(h)).toBeNull()
  })

  it('실패: 먹었던 칸은 흐려진다(lost), 빈 칸은 그대로', () => {
    const h = newStarHud()
    collectStar(h, { x: 0, y: 0 }, 0, false)
    settleFlights(h, FLY_MS)
    endRun(h, 'fail', 1200, 0)
    expect(slotLook(h, 0, 1200 + 1000, false)).toMatchObject({ state: 'lost', grey: 1 })
    expect(slotLook(h, 1, 1200, false).state).toBe('empty')
  })

  it('움직임 줄이기: 날지 않고 바로 차며, 크기는 늘 1 — 회색·찬 칸 정보는 그대로', () => {
    const h = newStarHud()
    expect(collectStar(h, { x: 0, y: 0 }, 100, true)).toBe(0) // 바로 찬 칸(효과음용)
    expect(collectStar(newStarHud(), { x: 0, y: 0 }, 100, false)).toBeNull() // 보통은 날아간 뒤 settleFlights가 알린다
    expect(h.flights).toHaveLength(0)
    expect(filledCount(h)).toBe(1)
    for (const t of [100, 200, 300]) expect(slotLook(h, 0, t, true).scale).toBe(1)
    collectStar(h, { x: 0, y: 0 }, 200, true)
    collectStar(h, { x: 0, y: 0 }, 300, true)
    endRun(h, 'land', 400, 3)
    const s = burstStart(h)!
    expect(dueBursts(h, s + 2 * PERFECT_STEP_MS)).toEqual([0, 1, 2]) // 소리·반짝임은 남는다
    expect(slotLook(h, 1, s + PERFECT_STEP_MS + 100, true).scale).toBe(1)
    const m = newStarHud()
    endRun(m, 'land', 0, 0)
    expect(slotLook(m, 0, 0, true).grey).toBe(1) // 바로 회색
  })
})

describe('재생 중 움직임 줄이기를 켠 경우(리뷰)', () => {
  it('날던 별이 있는데 바로 차는 별이 오면 다음 칸을 채운다 — 칸이 겹쳐 덮이지 않고 3개까지 센다', () => {
    const h = newStarHud()
    expect(collectStar(h, { x: 100, y: 200 }, 0, false)).toBeNull() // 칸 0으로 나는 중
    expect(collectStar(h, { x: 150, y: 250 }, 100, true)).toBe(1) // 바로 칸 1
    expect(filledCount(h)).toBe(1)
    expect(settleFlights(h, FLY_MS)).toEqual([0])
    expect(filledCount(h)).toBe(2)
    expect(collectStar(h, { x: 200, y: 300 }, FLY_MS + 10, true)).toBe(2)
    expect(filledCount(h)).toBe(3)
    expect(collectStar(h, { x: 0, y: 0 }, FLY_MS + 20, true)).toBeNull() // 3개 넘게는 없다
    endRun(h, 'land', FLY_MS + 30, 3)
    expect(Number.isFinite(burstStart(h))).toBe(true)
    expect(counterValue(h)).toBe(3)
  })
})

describe('판 위 자리(크롬 배치)', () => {
  const c = counterRect()
  it('잉크 띠·카운터는 위쪽 스크롤 띠(판 높이 8%) 안 — 선 긋는 자리를 뺏지 않는다', () => {
    const band = 0.08 * BOARD_H
    expect(INK_STRIP.y1).toBeLessThanOrEqual(c.y0)
    expect(c.y1).toBeLessThanOrEqual(band)
    expect(INK_STRIP.x0).toBeGreaterThanOrEqual(0)
    expect(INK_STRIP.x1).toBeLessThanOrEqual(BOARD_W)
    for (let k = 0; k < 3; k++) {
      const p = slotCenter(k)
      expect(p.x + COUNTER.slot / 2).toBeLessThan(c.x1)
      expect(p.y).toBeCloseTo((c.y0 + c.y1) / 2)
    }
  })
  it('모든 단계(교체 판·좌우 반전 포함): 카운터가 말랑이·점선 원·별·꽃·독꽃과 겹치지 않고, 잉크 띠는 말풍선보다 위', () => {
    for (const st of ALL) {
      expect(overlap(c, sq(st.spawn, CONST.SPAWN_BAN_R)), st.id).toBe(false)
      for (const a of st.acorns) expect(overlap(c, sq(a, 20)), st.id).toBe(false)
      expect(overlap(c, sq(st.nest, 30)), st.id).toBe(false)
      for (const p of st.spikes) expect(overlap(c, sq(p, CONST.SPIKE_R)), st.id).toBe(false)
      expect(INK_STRIP.y1, st.id).toBeLessThan(bubbleY(st) - 16)
    }
  })
  // 글자 폭: 굵은 15px 라틴 글자 평균(≈ 8.2px)으로 어림
  const measure = (t: string) => t.length * 8.2
  const rectOf = (b: { cx: number; cy: number; w: number; h: number }): Rect => ({ x0: b.cx - b.w / 2, y0: b.cy - b.h / 2, x1: b.cx + b.w / 2, y1: b.cy + b.h / 2 })
  /** 판 위 말풍선이 실제로 뜨는 조합: 시작(한 줄 고정), 그리는 중 힌트, 실패 화면(Redraw 왼쪽), 착지(연습 칩 왼쪽 / 일일 칩 없음). */
  const cases = (st: Stage) => [
    ...[EN.stageBubble[st.id] ?? EN.startBubble, EN.jellyBubble].map((t) => ({ t, o: {} })),
    ...[EN.hintBubble, EN.hint1Bubble].map((t) => ({ t, o: { wrap: true } })),
    ...[EN.hintBubble, EN.hint1BubbleShort].map((t) => ({ t, o: { right: 286, center: false, wrap: true } })),
    { t: EN.landedBubble(2, 174), o: { right: 226, wrap: true } }, // 연습 'Redraw for 3★' 칩(390 실측 왼쪽 끝 ≈ 232)
    { t: EN.landedBubble(3, 329), o: { wrap: true } },
  ]
  it('말풍선: 카운터와 겹치지 않고, Redraw·칩 왼쪽 끝을 넘지 않으며, 두 줄이면 말랑이(시작 자리)를 덮지 않는다', () => {
    for (const st of ALL) {
      const cy = bubbleY(st)
      for (const { t, o } of cases(st)) {
        const b = topBubbleLayout(t, measure, { cy, ...o })
        const r = rectOf(b)
        const id = `${st.id} '${t}' ${JSON.stringify(o)}`
        expect(overlap(r, c), id).toBe(false)
        expect(r.x0, id).toBeGreaterThanOrEqual(8 - 1e-9)
        expect(r.x1, id).toBeLessThanOrEqual(('right' in o ? o.right : BOARD_W - 8) + 1e-9)
        expect(r.y0, id).toBeCloseTo(cy - 16) // 윗변은 한 줄일 때와 같다(아래로만 늘어난다)
        if (b.lines.length === 2) {
          expect(b.h).toBe(BUBBLE2_H)
          expect(overlap(r, sq(st.spawn, CONST.SPAWN_BAN_R)), id).toBe(false)
          expect(b.lines.join(' ')).toBe(t) // 글자를 빼거나 바꾸지 않는다
        }
      }
    }
  })
  it('좁은 자리(실패 화면·연습 착지)는 글자를 짓누르지 않고 두 줄로 접는다 — 줄마다 말풍선 안쪽 폭에 들어간다', () => {
    const narrow = ALL.filter((st) => overlap({ x0: 0, y0: bubbleY(st) - 16, x1: BOARD_W, y1: bubbleY(st) + 16 }, c))
    expect(narrow.length).toBeGreaterThan(0) // 말랑이가 y 80·90인 단계들
    for (const st of narrow)
      for (const [t, right] of [[EN.hintBubble, 286], [EN.hint1BubbleShort, 286], [EN.landedBubble(2, 174), 226]] as const) {
        const b = topBubbleLayout(t, measure, { cy: bubbleY(st), right, center: false, wrap: true })
        expect(b.lines.length, `${st.id} ${t}`).toBe(2)
        for (const l of b.lines) expect(measure(l) / (b.w - 20), `${st.id} ${l}`).toBeLessThanOrEqual(1 / 0.85) // 짓누름 15% 안
      }
  })
  it('넓은 자리는 예전처럼 한 줄: 1단계(말랑이 y 100)는 가운데, 시작 말풍선은 두 줄로 접지 않는다(STAGE 카드가 한 줄 자리를 피한다)', () => {
    const one = topBubbleLayout(EN.landedBubble(1, 174), measure, { cy: 50, wrap: true })
    expect(one.lines.length).toBe(1)
    expect(one.cx).toBe(BOARD_W / 2)
    const shifted = topBubbleLayout(EN.landedBubble(1, 174), measure, { cy: 30, wrap: true })
    expect(shifted.lines.length).toBe(1)
    expect(shifted.cx).toBeGreaterThan(BOARD_W / 2) // 3단계(말랑이 y 80): 비켜 섬
    for (const st of ALL) expect(topBubbleLayout(EN.stageBubble[st.id] ?? EN.startBubble, measure, { cy: bubbleY(st), right: 200 }).lines.length).toBe(1)
  })
})

describe('선 눌림 출렁임(그림만 — 충돌선 그대로)', () => {
  const line: Pt[] = Array.from({ length: 21 }, (_, i) => ({ x: 100 + i * 10, y: 300 }))
  it('말랑이가 닿으면 눌리고, 떠나면 0을 지나 한 번 튄 뒤 가라앉는다', () => {
    const p = newPress()
    for (let i = 0; i < 30; i++) stepPress(p, { x: 200, y: 284 }, 1 / 60, false)
    expect(p.amt).toBeGreaterThan(0.8)
    let min = Infinity
    for (let i = 0; i < 120; i++) {
      stepPress(p, null, 1 / 60, false)
      min = Math.min(min, p.amt)
    }
    expect(min).toBeLessThan(0) // 출렁임
    expect(Math.abs(p.amt)).toBeLessThan(0.02)
  })
  it('눌린 선은 새 배열이고 원래 선은 그대로, 닿은 곳 근처만 말랑이 반대쪽으로 최대 PRESS_DEPTH', () => {
    const before = JSON.stringify(line)
    const p = { amt: 1, vel: 0, at: { x: 200, y: 284 } }
    const out = pressedLine(line, p)
    expect(JSON.stringify(line)).toBe(before)
    expect(out).not.toBe(line)
    expect(out[10].y).toBeGreaterThan(300) // 말랑이(위) 반대쪽 = 아래
    expect(out[10].y - 300).toBeLessThanOrEqual(PRESS_DEPTH + 1e-9)
    expect(out[0]).toEqual(line[0])
    expect(out[20]).toEqual(line[20])
  })
  it('움직임 줄이기면 눌리지 않고, 눌림이 없으면 원래 선 그대로(같은 배열)', () => {
    const p = newPress()
    for (let i = 0; i < 30; i++) stepPress(p, { x: 200, y: 284 }, 1 / 60, true)
    expect(p.amt).toBe(0)
    expect(pressedLine(line, p)).toBe(line)
  })
})

describe('그리기 틱', () => {
  it('선이 INK_TICK_PX 자랄 때마다(INK_TICK_MIN_MS 간격 이상) 틱, 값은 쓴 잉크 비율로 오른다', () => {
    const s = { len: 0, at: 0 }
    expect(inkTick(s, INK_TICK_PX - 1, 520, 100)).toBeNull()
    const q1 = inkTick(s, INK_TICK_PX, 520, 100)!
    expect(inkTick(s, INK_TICK_PX * 3, 520, 100 + INK_TICK_MIN_MS - 1)).toBeNull() // 너무 잦음
    const q2 = inkTick(s, INK_TICK_PX * 3, 520, 100 + INK_TICK_MIN_MS)!
    expect(q2).toBeGreaterThan(q1)
    expect(inkTick(s, 9999, 520, 9999)).toBe(1)
  })
})

describe('실패 손맛', () => {
  const day = '2026-12-17'
  const plan = planForDay(day)
  const run = (st: Stage, raw: Pt[]) => {
    const l = playerLine(raw, st)!
    const tr: Pt[] = []
    const res = simulate(st, [l], DEFAULT_PHYSICS, tr)
    return { res, tr }
  }
  it('3단계(기둥): 시연 손짓 선은 기둥에 막힌다 — 그 충돌 순간이 잡히고 자리는 가파른 지형 옆', () => {
    const st = plan.find((s) => s.id === 'g-wall')!
    const { res, tr } = run(st, demoGesture(st))
    expect(res.outcome).not.toBe('nest')
    const hits = wallImpacts(st, tr)
    expect(hits.length).toBeGreaterThan(0)
    for (const h of hits) {
      expect(h.ms).toBeGreaterThan(220)
      expect(h.ms).toBeLessThanOrEqual(220 + tr.length * 50)
      expect(h.hard).toBeGreaterThan(0)
      expect(Math.hypot(h.dir.x, h.dir.y)).toBeCloseTo(1)
    }
  })
  it('1단계 착지 선(벽 없음)에는 충돌 연출이 없다', () => {
    const st = plan[0]
    const raw = Array.from({ length: 30 }, (_, i) => ({ x: 75 + (215 * i) / 29, y: 155 + (299 * i) / 29 }))
    const { res, tr } = run(st, raw)
    expect(res.outcome).toBe('nest')
    expect(wallImpacts(st, tr)).toEqual([])
  })
  it('떨어짐: 작아지며 돌다 SUCK_MS에 사라지고 그 뒤에 ✕ — 움직임 줄이기면 바로 ✕, 말랑이는 남는다', () => {
    expect(suckLook(0, false)).toMatchObject({ scale: 1, gone: false })
    expect(suckLook(SUCK_MS / 2, false).scale).toBeLessThan(1)
    expect(suckLook(SUCK_MS / 2, false).markAge).toBeLessThan(0)
    expect(suckLook(SUCK_MS, false)).toMatchObject({ gone: true, markAge: 0 })
    expect(suckLook(0, true)).toEqual({ scale: 1, spin: 0, gone: false, markAge: 0 })
  })
})
