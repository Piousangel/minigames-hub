import { afterEach, describe, expect, it, vi } from 'vitest'
import { R, VIEW_H, W, bandObjects, cameraTop, createGame, dailySeedFor, heightM, isOver, step, type HopState } from '@/lib/games/acornhop/engine'
import {
  BANK_H,
  HIT_STOP_MS,
  MAX_DT_SEC,
  MILESTONE_MS,
  POP_MS,
  RESULT_ARM_MS,
  RESULT_DELAY_MS,
  TORI_DRAW_MARGIN,
  bankRise,
  boardWidthPx,
  clampToriDrawX,
  crossedMilestone,
  dangerLevel,
  decayExp,
  drawDanger,
  drawFailBack,
  drawFailFront,
  drawFailTori,
  drawMilestone,
  drawPops,
  drawSkyBackdrop,
  drawVineWalls,
  failScene,
  failShake,
  failTori,
  hitBurst,
  lerpAlpha,
  popScale,
  scheduleResult,
  skyStageFor,
  starPitch,
  stepFxList,
  textPop,
  type FxParticle,
  type Pop,
} from './acornFeel'

// 카드 767: Acorn Hop 실패 장면·결과 창 지연·위험 띠·착지/줍기 표시·1366 판 폭. 전부 화면 전용(엔진 상태는 읽기만).

/** 캔버스 호출을 모으는 가짜 2D 컨텍스트(그리기 함수가 던지지 않는지, 무엇을 썼는지만 본다) */
function fakeCtx() {
  const calls: Array<{ fn: string; args: unknown[] }> = []
  const grad = { addColorStop: () => {} }
  const target: Record<string, unknown> = {}
  const ctx = new Proxy(target, {
    get(t, k: string) {
      if (k in t) return t[k]
      if (k === 'measureText') return (s: string) => ({ width: s.length * 10 })
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad
      return (...args: unknown[]) => {
        calls.push({ fn: k, args })
      }
    },
    set(t, k: string, v) {
      t[k] = v
      calls.push({ fn: `set:${k}`, args: [v] })
      return true
    },
  }) as unknown as CanvasRenderingContext2D
  return { ctx, calls }
}
const sprite = { complete: true, naturalWidth: 360, naturalHeight: 360 } as unknown as HTMLImageElement

/** 한 번 오른쪽으로 탭하고 손을 놓으면 시작 섬을 지나쳐 떨어져 끝난다(e2e result-sheet와 같은 판). */
function fallRun(seed: number): HopState[] {
  const out: HopState[] = []
  let s = createGame(seed)
  s = step(s, { tap: 1 })
  out.push(s)
  for (let i = 0; i < 2000 && !isOver(s); i++) {
    s = step(s, null)
    out.push(s)
  }
  return out
}

/** 시드의 첫 가시덤불 바로 옆에 토리를 두고 한 틱 → 'hit'으로 끝난 상태 */
function brambleHit(seed: number): { s: HopState; bx: number; by: number } {
  for (let b = 3; b < 60; b++) {
    const br = bandObjects(seed, b).find((o) => o.kind === 'bramble')
    if (!br) continue
    const base = createGame(seed)
    const y = br.y + 20
    const s0: HopState = { ...base, phase: 'flying', grounded: false, x: br.x + 12, y, vx: 0, vy: -1, minY: y, tick: 100 }
    const s = step(s0, null)
    if (s.endReason === 'brambled') return { s, bx: br.x, by: br.y }
  }
  throw new Error('no bramble')
}

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o)
    for (const v of Object.values(o)) deepFreeze(v)
  }
  return o
}

afterEach(() => {
  vi.useRealTimers()
})

describe('결과 창 지연(scheduleResult)', () => {
  it('RESULT_DELAY_MS − 1에는 안 뜨고 그때 뜬다. 버튼은 RESULT_ARM_MS 뒤에 입력을 받는다', () => {
    vi.useFakeTimers()
    const show = vi.fn()
    const arm = vi.fn()
    scheduleResult(show, arm)
    vi.advanceTimersByTime(RESULT_DELAY_MS - 1)
    expect(show).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(show).toHaveBeenCalledTimes(1)
    expect(arm).not.toHaveBeenCalled()
    vi.advanceTimersByTime(RESULT_ARM_MS)
    expect(arm).toHaveBeenCalledTimes(1)
  })
  it('취소하면(새 판) 둘 다 부르지 않는다', () => {
    vi.useFakeTimers()
    const show = vi.fn()
    const arm = vi.fn()
    const cancel = scheduleResult(show, arm)
    vi.advanceTimersByTime(RESULT_DELAY_MS / 2)
    cancel()
    vi.advanceTimersByTime(RESULT_DELAY_MS * 3)
    expect(show).not.toHaveBeenCalled()
    expect(arm).not.toHaveBeenCalled()
  })
  it('실패 장면 길이는 카드 수락 기준(≥ 900ms) 안, 0.9~1.2초', () => {
    expect(RESULT_DELAY_MS).toBeGreaterThanOrEqual(900)
    expect(RESULT_DELAY_MS).toBeLessThanOrEqual(1200)
    expect(HIT_STOP_MS).toBeGreaterThanOrEqual(40)
    expect(HIT_STOP_MS).toBeLessThanOrEqual(60)
  })
})

describe('실패 장면(failScene·failTori)', () => {
  const seed = dailySeedFor(20261218)

  it('추락: ✕는 판 아래 가장자리, 토리는 구름 둑에 튕겨 0.3·0.7초에 보이고 결과 창 전(0.9초)에 구름 속으로', () => {
    const run = fallRun(seed)
    const end = run[run.length - 1]
    expect(end.endReason).toBe('fell')
    const cam = cameraTop(end)
    const sc = failScene(end, cam, 5000, heightM(end.minY))
    expect(sc.kind).toBe('fall')
    expect(sc.my - sc.cam).toBe(VIEW_H - 24)
    expect(sc.mx).toBeGreaterThanOrEqual(26)
    expect(sc.mx).toBeLessThanOrEqual(W - 26)
    expect(end.y - cam).toBeGreaterThan(VIEW_H) // 엔진이 끝낸 순간 토리는 이미 화면 밖(진단 그대로) — 그래서 장면이 필요하다
    for (const t of [300, 700]) {
      const p = failTori(sc, t, false)
      expect(p.show).toBe(true)
      expect(p.y + 4 + 66 * 0.38).toBeLessThan(VIEW_H - BANK_H + 6) // 몸 전체가 구름 둑 위
      expect(p.y - 66 * 0.62).toBeGreaterThan(60) // HUD 아래
    }
    expect(failTori(sc, 900, false).show).toBe(false)
  })

  it('맞음: 맞은 가시덤불을 엔진과 같은 틱의 위치로 고르고, ✕는 덤불 가장자리 바로 바깥(토리 쪽)', () => {
    const { s, bx, by } = brambleHit(seed)
    const sc = failScene(s, cameraTop(s), 0, heightM(s.minY))
    expect(sc.kind).toBe('hit')
    expect(sc.hazard).toEqual({ kind: 'bramble', x: bx, y: by })
    expect(Math.hypot(sc.mx - bx, sc.my - by)).toBeCloseTo(16 + 8) // 덤불 충돌 반경 16 + 8
    expect(Math.hypot(sc.mx - s.x, sc.my - s.y)).toBeLessThan(Math.hypot(bx - s.x, by - s.y)) // 토리 쪽
    expect(sc.dir).toBe(1) // 덤불 오른쪽에서 맞았으니 오른쪽으로 밀려난다
  })

  it('맞음: 정지(HIT_STOP_MS) 동안은 제자리, 그 뒤 빙글 돌며 떨어진다(가운데서 맞으면 0.7초에도 보이고 결과 창 때는 판 밖)', () => {
    const { s } = brambleHit(seed)
    const sc = failScene(s, cameraTop(s), 0, 12)
    const p0 = failTori(sc, 0, false)
    expect(failTori(sc, HIT_STOP_MS, false)).toEqual(p0)
    expect(failShake(sc, HIT_STOP_MS - 1, false)).toEqual({ x: 0, y: 0 })
    expect(hitBurst(sc, HIT_STOP_MS, false)).toEqual([])
    const p3 = failTori(sc, 300, false)
    expect(p3.rot).not.toBe(0)
    expect(hitBurst(sc, 200, false).length).toBe(10)
    // 카메라는 가장 높이 오른 자리를 판 58%에 둔다 — 그 높이에서 맞으면 0.7초엔 아직 판 안, RESULT_DELAY_MS엔 판 밖
    const mid = { ...sc, y: sc.cam + VIEW_H * 0.58 }
    const p7 = failTori(mid, 700, false)
    expect(p7.show && p7.y - 66 * 0.62 < VIEW_H).toBe(true)
    expect(p7.y).toBeGreaterThan(mid.y - mid.cam)
    expect(failTori(mid, RESULT_DELAY_MS, false).y - 66 * 0.62).toBeGreaterThan(VIEW_H)
  })

  it('엔진 상태는 연출과 무관: 같은 판을 연출 함수에 매 틱 넘겨도(얼린 상태) 상태가 똑같고 아무것도 고치지 않는다', () => {
    const plain = fallRun(seed)
    const withFeel: HopState[] = []
    let s = deepFreeze(createGame(seed))
    s = deepFreeze(step(s, { tap: 1 }))
    withFeel.push(s)
    const { ctx } = fakeCtx()
    for (let i = 0; i < 2000 && !isOver(s); i++) {
      const cam = cameraTop(s)
      dangerLevel(s, cam)
      drawDanger(ctx, dangerLevel(s, cam), s.x, i * 16, false)
      s = deepFreeze(step(s, null))
      withFeel.push(s)
    }
    const sc = failScene(s, cameraTop(s), 0, heightM(s.minY))
    for (let t = 0; t <= 1200; t += 16) {
      failTori(sc, t, false)
      failShake(sc, t, false)
      drawFailBack(ctx, sc, t, false)
      drawFailTori(ctx, sc, t, false, sprite, s.facing)
      drawFailFront(ctx, sc, t, false, sprite, 'sans-serif')
    }
    expect(JSON.stringify(withFeel)).toBe(JSON.stringify(plain))
    // 맞은 판도 같은 확인
    const { s: hit } = brambleHit(seed)
    deepFreeze(hit)
    const hs = failScene(hit, cameraTop(hit), 0, 3)
    expect(() => {
      for (let t = 0; t <= 1200; t += 16) {
        drawFailBack(ctx, hs, t, false)
        drawFailFront(ctx, hs, t, true, null, 'sans-serif')
      }
    }).not.toThrow()
  })
})

describe('움직임 줄이기(prefers-reduced-motion)', () => {
  const seed = dailySeedFor(20261218)

  it('큰 움직임(흔들림·회전·떨어짐·튕김·조각·구름 오름·글자 튕김)은 끈다', () => {
    const { s } = brambleHit(seed)
    const hit = failScene(s, cameraTop(s), 0, 7)
    const run = fallRun(seed)
    const end = run[run.length - 1]
    const fall = failScene(end, cameraTop(end), 0, 7)
    for (const sc of [hit, fall]) {
      const p0 = failTori(sc, 0, true)
      for (const t of [0, 100, 300, 700, 1100]) {
        expect(failTori(sc, t, true)).toEqual(p0)
        expect(failShake(sc, t, true)).toEqual({ x: 0, y: 0 })
        expect(hitBurst(sc, t, true)).toEqual([])
      }
      expect(p0.rot).toBe(0)
      expect(p0.show).toBe(true)
    }
    // 추락해도 토리가 구름 위로 보이고, 맞으면 토리가 맞은 물체를 가리지 않게 ✕ 너머에 멈춰 있다(정보)
    expect(failTori(fall, 0, true).y).toBeLessThan(VIEW_H - BANK_H)
    const ph = failTori(hit, 0, true)
    expect(Math.hypot(ph.x - hit.hazard!.x, ph.y + hit.cam - hit.hazard!.y)).toBeGreaterThan(16 + 13 + 20)
    expect(bankRise(0, true)).toBe(BANK_H)
    expect(popScale(0, true)).toBe(1)
    expect(textPop(400, true).dy).toBe(0)
  })

  it('정보(✕·거리 m·글자)는 그대로 그린다', () => {
    const run = fallRun(seed)
    const end = run[run.length - 1]
    const sc = failScene(end, cameraTop(end), 0, 156)
    for (const reduced of [false, true]) {
      const { ctx, calls } = fakeCtx()
      drawFailFront(ctx, sc, 0, reduced, sprite, 'sans-serif')
      expect(calls.filter((c) => c.fn === 'fillText').map((c) => c.args[0])).toEqual(['156 m'])
      expect(calls.some((c) => c.fn === 'arc')).toBe(true) // ✕ 배지
    }
    const pops: Pop[] = [{ kind: 'text', at: 0, x: 100, y: 200, text: '+15' }, { kind: 'dust', at: 0, x: 100, y: 200 }]
    const { ctx, calls } = fakeCtx()
    drawPops(ctx, pops, 100, 0, true, 'sans-serif', sprite)
    expect(calls.filter((c) => c.fn === 'fillText').map((c) => c.args[0])).toEqual(['+15'])
    expect(calls.filter((c) => c.fn === 'arc')).toEqual([]) // 먼지(움직임)는 없음
  })
})

describe('판 아래 위험 띠', () => {
  const base = { phase: 'flying' as const, grounded: false, vy: 3 }
  it('떨어지며 판 아래 20%에 들어서면 0 → 1, 올라가는 중·섬 위·준비면 0', () => {
    expect(dangerLevel({ ...base, y: VIEW_H * 0.5 }, 0)).toBe(0)
    expect(dangerLevel({ ...base, y: VIEW_H * 0.9 }, 0)).toBeCloseTo(0.5)
    expect(dangerLevel({ ...base, y: VIEW_H + 5 }, 0)).toBe(1)
    expect(dangerLevel({ ...base, y: -100 + VIEW_H * 0.9 }, -100)).toBeCloseTo(0.5) // 카메라 기준
    expect(dangerLevel({ ...base, vy: -2, y: VIEW_H }, 0)).toBe(0)
    expect(dangerLevel({ ...base, grounded: true, y: VIEW_H }, 0)).toBe(0)
    expect(dangerLevel({ ...base, phase: 'ready', y: VIEW_H }, 0)).toBe(0)
  })
})

describe('착지·줍기·별 표시', () => {
  it('별 음은 한 판 안에서 오른다(8개마다 다시)', () => {
    const p = [1, 2, 3, 4, 5, 6, 7, 8].map(starPitch)
    for (let i = 1; i < p.length; i++) expect(p[i]).toBeGreaterThan(p[i - 1])
    expect(starPitch(9)).toBe(starPitch(1))
    expect(starPitch(0)).toBe(1)
  })
  it('표시 수명은 시간(ms) 기준: 60Hz·120Hz에서 같은 ms에 사라진다', () => {
    const lifeAt = (hz: number) => {
      const pops: Pop[] = [{ kind: 'text', at: 0, x: 100, y: 200, text: '+4', acorn: true }, { kind: 'dust', at: 0, x: 100, y: 200 }, { kind: 'fly', at: 0, x: 100, y: 200 }]
      const { ctx } = fakeCtx()
      const gone: Record<string, number> = {}
      for (let f = 0; f * (1000 / hz) <= 1200; f++) {
        const now = f * (1000 / hz)
        const before = pops.map((p) => p.kind)
        drawPops(ctx, pops, now, 0, false, 'sans-serif', sprite)
        for (const k of before) if (!pops.some((p) => p.kind === k) && gone[k] === undefined) gone[k] = now
      }
      return gone
    }
    const a = lifeAt(60)
    const b = lifeAt(120)
    for (const k of ['text', 'dust', 'fly'] as const) {
      expect(a[k]).toBeGreaterThan(POP_MS[k])
      expect(Math.abs(a[k] - b[k])).toBeLessThanOrEqual(1000 / 60)
    }
  })
})

describe('1366 판 폭(첫 화면 안)', () => {
  const bottom = (view: { w: number; h: number }, containerW: number, top: number) => top + boardWidthPx(view, containerW, top) * (VIEW_H / W)
  it('1366×768: 판 아래끝 ≤ 768(진단 802 → 752)', () => {
    expect(bottom({ w: 1366, h: 768 }, 400, 202)).toBeLessThanOrEqual(768 - 16 + 0.01)
  })
  it('1440×900: 예전 그대로 400px(아래끝 802 ≤ 900)', () => {
    expect(boardWidthPx({ h: 900 }, 400, 202)).toBe(400)
  })
  it('390×844: 예전 그대로 가로 100%(358px)', () => {
    expect(boardWidthPx({ h: 844 }, 358, 194)).toBe(358)
  })
  it('위 높이를 모르면(첫 그림) 컨테이너 폭 그대로', () => {
    expect(boardWidthPx({ h: 768 }, 400, null)).toBe(400)
  })
})

describe('D4 벽 가장자리·그리기 안쪽 클램프(엔진 R·W 불변)', () => {
  it('왼쪽·오른쪽 벽(x = R / W − R)에서 최대 20 논리 px 안쪽으로 당겨 몸(폭 66)이 잘리지 않는다', () => {
    expect(TORI_DRAW_MARGIN).toBe(R + 20)
    expect(clampToriDrawX(R)).toBe(33)
    expect(clampToriDrawX(R) - R).toBe(20)
    expect(clampToriDrawX(W - R)).toBe(W - 33)
    expect((W - R) - clampToriDrawX(W - R)).toBe(20)
    // 안쪽 영역은 그대로
    expect(clampToriDrawX(160)).toBe(160)
    expect(clampToriDrawX(33)).toBe(33)
    expect(clampToriDrawX(W - 33)).toBe(W - 33)
    // 모든 합법 충돌 좌표에서 그림이 0..W 안에 들고 당김 폭 ≤ 20
    for (let x = R; x <= W - R; x++) {
      const dx = clampToriDrawX(x)
      expect(dx - 33).toBeGreaterThanOrEqual(0)
      expect(dx + 33).toBeLessThanOrEqual(W)
      expect(Math.abs(dx - x)).toBeLessThanOrEqual(20)
    }
  })

  it('덩굴 벽 그리기는 예외 없이 양쪽 가장자리에 줄기와 잎을 그린다', () => {
    const { ctx, calls } = fakeCtx()
    expect(() => drawVineWalls(ctx, -420)).not.toThrow()
    expect(calls.some((c) => c.fn === 'ellipse')).toBe(true)
    expect(calls.some((c) => c.fn === 'stroke')).toBe(true)
  })
})

describe('D5 50m 하늘 단계·100m 이정표 배너', () => {
  it('50m마다 하늘 단계가 초저녁 → 밤 → 오로라 → 높은 오로라로 바뀐다', () => {
    const s0 = skyStageFor(20)
    const s1 = skyStageFor(65)
    const s2 = skyStageFor(120)
    const s3 = skyStageFor(250)
    expect(s0.name).toBe('dusk')
    expect(s0.auroraAlpha).toBe(0)
    expect(s1.name).toBe('night')
    expect(s1.starAlpha).toBeGreaterThan(s0.starAlpha)
    expect(s1.auroraAlpha).toBe(0)
    expect(s2.name).toBe('aurora')
    expect(s2.auroraAlpha).toBeGreaterThan(0)
    expect(s3.name).toBe('high-aurora')
    expect(s3.auroraAlpha).toBeGreaterThan(s2.auroraAlpha)
    // 그리기(20m·120m·250m, 일반·움직임 줄이기) 모두 안전
    for (const m of [20, 120, 250]) {
      for (const red of [false, true]) {
        const { ctx } = fakeCtx()
        expect(() => drawSkyBackdrop(ctx, m, -m * 10, 1000, red)).not.toThrow()
      }
    }
  })

  it('100m마다 한 번씩 이정표를 반환하고 배너는 MILESTONE_MS 뒤에 끝난다', () => {
    expect(crossedMilestone(99, 0)).toBeNull()
    expect(crossedMilestone(100, 0)).toBe(100)
    expect(crossedMilestone(145, 100)).toBeNull()
    expect(crossedMilestone(205, 100)).toBe(200)

    const banner = { m: 100, at: 1000 }
    const { ctx, calls } = fakeCtx()
    expect(drawMilestone(ctx, banner, 1200, false, 'sans-serif')).toBe(true)
    expect(calls.filter((c) => c.fn === 'fillText').map((c) => c.args[0])).toEqual(['★ 100 m ★'])
    expect(drawMilestone(ctx, banner, 1000 + MILESTONE_MS + 1, false, 'sans-serif')).toBe(false)
    // reduced-motion에서도 정보 배너는 표시된다
    const { ctx: rctx, calls: rcalls } = fakeCtx()
    expect(drawMilestone(rctx, banner, 1200, true, 'sans-serif')).toBe(true)
    expect(rcalls.filter((c) => c.fn === 'fillText').map((c) => c.args[0])).toEqual(['★ 100 m ★'])
  })
})

describe('D6 dt 기반 이펙트 감쇠(60Hz·120Hz 동일 길이 + 탭 스파이크 클램프)', () => {
  it('decayExp와 lerpAlpha는 60Hz 60회와 120Hz 120회에서 같은 결과를 낸다', () => {
    const runDecay = (hz: number) => {
      let v = 10
      const dt = 1 / hz
      for (let i = 0; i < hz; i++) v = decayExp(v, 0.85, dt)
      return v
    }
    expect(runDecay(60)).toBeCloseTo(runDecay(120), 6)

    const runLerp = (hz: number) => {
      let cam = 0
      const dt = 1 / hz
      for (let i = 0; i < hz / 2; i++) cam += (100 - cam) * lerpAlpha(0.18, dt)
      return cam
    }
    expect(runLerp(60)).toBeCloseTo(runLerp(120), 6)

    // 탭 백그라운드 스파이크(5초)는 MAX_DT_SEC(0.05초)로 제한된다
    expect(decayExp(10, 0.85, 5)).toBeCloseTo(decayExp(10, 0.85, MAX_DT_SEC), 6)
  })

  it('stepFxList는 60Hz와 120Hz에서 같은 초에 파티클이 사라지고, frozen이면 멈춘다', () => {
    const sim = (hz: number) => {
      const list: FxParticle[] = [
        { kind: 'puff', x: 50, y: 100, vx: 1, vy: 1, life: 0, max: 0.4, rot: 0 },
        { kind: 'leaf', x: 5, y: 100, vx: 1.5, vy: -1, life: 0, max: 0.45, rot: 0 },
      ]
      const dt = 1 / hz
      let goneAt = -1
      for (let f = 1; f <= hz; f++) {
        stepFxList(list, dt, false)
        if (list.length === 0 && goneAt < 0) goneAt = f * dt
      }
      return goneAt
    }
    expect(Math.abs(sim(60) - sim(120))).toBeLessThanOrEqual(1 / 60 + 1e-6)

    // frozen 동안은 수명·위치가 변하지 않는다
    const frozenList: FxParticle[] = [{ kind: 'acorn', x: 10, y: 20, vx: 2, vy: 3, life: 0.1, max: 0.8, rot: 0 }]
    stepFxList(frozenList, 0.05, true)
    expect(frozenList[0]).toMatchObject({ x: 10, y: 20, life: 0.1 })
  })
})
