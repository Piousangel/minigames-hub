import { afterEach, describe, expect, it, vi } from 'vitest'
import { D_CAP, ensureIslands, newGame, press, release } from '@/lib/games/plop/engine'
import { Fx } from '@/lib/games/slime/fx'
import {
  CHAR_S,
  FeelClock,
  FLY_X,
  OVER_X,
  HUD_H,
  FLOWER_HALF,
  PEAK_PX,
  READY_X,
  RESULT_ARM_MS,
  RESULT_DELAY_MS,
  RING_R,
  RING_W,
  SEA_Y,
  SURF_Y,
  VH,
  VW,
  boardWidthPx,
  charScreenX,
  FLAG_CLOTH,
  FLAG_SAFE_LEFT,
  failFall,
  flagPoleOffset,
  flagPoleX,
  flagSize,
  landFeel,
  missLabel,
  nextCenterX,
  popScale,
  punchAt,
  scheduleResult,
  shakeAt,
  splashDrops,
  stepFrame,
  wobbleAt,
} from './plopFeel'

// 카드 759: 화면 연출만 바꿨다는 것(엔진 시간·판정 불변)과 결과 창 지연·구도·움직임 줄이기 분기를 고정한다.

/** 같은 시드·같은 입력으로 한 판을 돌린다. hitStop이면 착지마다 컴포넌트처럼 화면 시계를 멈춘다. */
function run(seed: number, holds: number[], hitStop: boolean) {
  const st = newGame(seed)
  ensureIslands(st, 8)
  const clock = new FeelClock()
  const trace: string[] = []
  let t = 0
  let k = 0
  for (let frame = 0; frame < 2400 && st.phase !== 'over' && k <= holds.length; frame++) {
    if (st.phase === 'ready' && k < holds.length) {
      press(st, t)
      release(st, t + holds[k])
      k++
    }
    const { events } = stepFrame(st, 16, clock)
    t += 16
    for (const e of events) if (hitStop && (e === 'perfect' || e === 'good')) clock.stop(landFeel(e, st.streak, false).stopMs)
    trace.push(`${st.clock}|${st.phase}|${st.cur}|${st.score}|${st.streak}|${st.sinkLeftMs}|${st.flight?.tMs ?? -1}`)
  }
  return { st, clock, trace }
}

describe('hit-stop은 화면 시계만 멈춘다', () => {
  it('엔진 시간·비행·판정·점수·가라앉기 타이머가 hit-stop 유무와 프레임마다 같다', () => {
    const holds = [1040, 1060, 1030, 900, 950, 300, 700]
    const a = run(20261217, holds, false)
    const b = run(20261217, holds, true)
    expect(b.trace).toEqual(a.trace)
    expect(b.st.landed).toBeGreaterThan(0)
    // 화면 시계는 착지마다 멈춘 만큼 뒤처진다(엔진 시계는 그대로)
    expect(b.st.clock).toBe(a.st.clock)
    expect(b.clock.t).toBeLessThan(a.clock.t)
  })

  it('FeelClock: 정지 동안 화면 dt는 0, 정지가 끝나면 다시 흐른다', () => {
    const c = new FeelClock()
    c.advance(16)
    c.stop(50)
    expect(c.advance(16)).toBe(0)
    expect(c.advance(16)).toBe(0)
    expect(c.advance(16)).toBe(0)
    expect(c.advance(16)).toBe(14) // 50 = 16·3 + 2
    expect(c.t).toBe(16 + 14)
    expect(c.stopped).toBe(false)
  })
})

describe('결과 창 지연(실패 장면을 먼저 보여 준다)', () => {
  afterEach(() => vi.useRealTimers())

  it('RESULT_DELAY_MS 전에는 결과 창이 뜨지 않고, 버튼 입력은 그 뒤 RESULT_ARM_MS에 받는다', () => {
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

  it('새 판이 시작되면(취소) 늦게 뜨는 창이 오지 않는다', () => {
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

  it('지연은 0.9~1.2초(카드 범위) 안이고, 실패 장면(물에 닿기)이 그보다 먼저 끝난다', () => {
    expect(RESULT_DELAY_MS).toBeGreaterThanOrEqual(900)
    expect(RESULT_DELAY_MS).toBeLessThanOrEqual(1200)
    expect(failFall(RESULT_DELAY_MS, false).under).toBe(true)
    expect(failFall(0, false).dy).toBe(0)
    expect(failFall(RESULT_DELAY_MS, false).dy).toBeGreaterThan(SEA_Y - SURF_Y)
  })

  it('실패 % 문구', () => {
    expect(missLabel(-100, 0)).toMatch(/^\d+% too short$/)
    expect(missLabel(40, 0.1)).toMatch(/^\d+% too far$/)
    expect(missLabel(-0.1, 0)).toBe('1% too short')
  })
})

describe('구도(화면 좌표만)', () => {
  it('대기 중 캐릭터와 충전 링이 판 왼쪽에서 잘리지 않는다(화면 x ≥ 링 반지름 + 두께 절반)', () => {
    expect(charScreenX('ready')).toBe(READY_X)
    expect(charScreenX('charging')).toBe(READY_X)
    expect(READY_X - RING_R - RING_W / 2).toBeGreaterThanOrEqual(0)
    expect(charScreenX('flying')).toBe(FLY_X)
    expect(charScreenX('over')).toBe(OVER_X)
  })

  it('대기 중 다음 섬의 목표 꽃이 오른쪽 끝까지 판 안에 든다(엔진 중심거리 상한 D_CAP 기준, 여러 시드)', () => {
    expect(nextCenterX(D_CAP) + FLOWER_HALF).toBeLessThanOrEqual(VW)
    for (const seed of [1, 7, 42, 20261217, 99999]) {
      const st = newGame(seed)
      ensureIslands(st, 40)
      for (let i = 0; i < 39; i++) {
        const d = st.islands[i + 1].cx - st.islands[i].cx
        expect(nextCenterX(d) + FLOWER_HALF).toBeLessThanOrEqual(VW)
      }
    }
  })

  it('바람 깃발: 천이 섬 바깥으로 나가 꽃과 안 겹치고, 그 자리가 판 밖이면 반대쪽에 세워 깃대가 늘 판 안이다(여러 시드)', () => {
    // 가까운 섬: 바람 쪽 가장자리, 천(깃대 → 바람 방향) 전체가 꽃 반폭 바깥
    for (const [cx, hw, w] of [[300, 100, -0.1], [250, 40, 0.1], [260, 32, -0.15]] as const) {
      const x = flagPoleX(cx, hw, w)
      const dir = w > 0 ? 1 : -1
      expect(Math.sign(x - cx)).toBe(dir)
      expect(Math.min(Math.abs(x - cx), Math.abs(x + dir * FLAG_CLOTH * flagSize(w, hw) - cx))).toBeGreaterThan(FLOWER_HALF)
    }
    // 먼 순풍 섬(진단 1366에서 깃발이 판 밖으로 사라질 뻔): 반대쪽 가장자리
    expect(flagPoleX(nextCenterX(280), 104, 0.1)).toBeLessThan(nextCenterX(280))
    // 작은 섬 스케일 0.72 확인
    expect(flagSize(0.15, 40)).toBeCloseTo(76 * 0.72, 6)
    expect(flagSize(0.15, 80)).toBeCloseTo(76, 6)
    // 작은 별 섬 맞바람: 왼쪽 가장자리에 두면 천이 왼쪽 캐릭터 영역(FLAG_SAFE_LEFT)을 침범 → 오른쪽 가장자리로 자동 전환
    const starHeadwindX = flagPoleX(150, 24, -0.15)
    expect(starHeadwindX).toBeGreaterThan(150)
    expect(starHeadwindX).toBeLessThanOrEqual(VW - 4)
    expect(starHeadwindX - FLAG_CLOTH * flagSize(-0.15, 24)).toBeGreaterThanOrEqual(FLAG_SAFE_LEFT)
    // prevRightX(이전 섬 오른쪽 끝) 침범 위험 시에도 오른쪽 가장자리로 전환
    expect(flagPoleX(191, 40, -0.096, READY_X + 50)).toBeGreaterThan(191)
    for (const seed of [1, 7, 42, 20261217, 99999]) {
      const st = newGame(seed)
      ensureIslands(st, 40)
      for (let i = 0; i < 39; i++) {
        const cur = st.islands[i]
        const nx = st.islands[i + 1]
        if (nx.wind === 0) continue
        const cx = nextCenterX(nx.cx - cur.cx)
        const x = flagPoleX(cx, nx.halfW, nx.wind, READY_X + cur.halfW)
        expect(x).toBeGreaterThanOrEqual(4)
        expect(x).toBeLessThanOrEqual(VW - 4)
        // 작은 별 섬 맞바람은 전환 후 천 끝이 왼쪽 캐릭터 몸체(READY_X + CHAR_S/2)에 침범하지 않는다
        if (nx.star && nx.wind < 0) {
          const outTip = cx - nx.halfW * 0.86 - FLAG_CLOTH * flagSize(nx.wind, nx.halfW)
          if (outTip < Math.max(FLAG_SAFE_LEFT, READY_X + cur.halfW)) expect(x).toBeGreaterThan(cx)
          expect(x - FLAG_CLOTH * flagSize(nx.wind, nx.halfW)).toBeGreaterThan(READY_X + CHAR_S / 2)
        }
      }
    }
  })

  it('바람 깃발 비행 중 위치 고정: 대기 기준 standingX로 계산한 flagPoleOffset은 카메라가 전진해도 좌/우 스냅이 없다', () => {
    const curHalfW = 48
    const nxHalfW = 40
    const wind = -0.1
    const dist = 200
    const standingX = READY_X + dist // 266 → 대기 중엔 왼쪽 가장자리(충돌 없음)
    const offset = flagPoleOffset(standingX, nxHalfW, wind, READY_X + curHalfW)
    expect(offset).toBeLessThan(0) // 대기 중 왼쪽 가장자리
    // 비행 중 카메라가 앞으로 110px 이동해 섬의 실시간 화면 x가 156이 되어도(이전 방식이면 오른쪽으로 스냅됨) 오프셋은 일정하다
    const liveCenterX = standingX - 110
    expect(flagPoleX(liveCenterX, nxHalfW, wind, READY_X + curHalfW)).toBeGreaterThan(liveCenterX)
    const stablePoleX = liveCenterX + offset
    expect(stablePoleX - liveCenterX).toBe(offset)
    expect(stablePoleX).toBeLessThan(liveCenterX) // 스냅 없이 왼쪽 가장자리 유지
  })

  it('섬 윗면을 내려 아래 빈자리를 줄였고(예전 380), 가장 높은 점프도 HUD 아래에 머문다', () => {
    expect(SURF_Y).toBeGreaterThan(380)
    expect(SURF_Y - PEAK_PX - CHAR_S).toBeGreaterThanOrEqual(HUD_H)
    expect(SEA_Y).toBeLessThan(VH)
  })

  it('1366×768·1440×900 첫 화면에 판 아래끝이 들어오고, 390 폰은 예전처럼 가로를 꽉 채운다', () => {
    const fit = (w: number, h: number, top: number, container: number) => {
      const bw = boardWidthPx({ w, h }, container, top)
      return { bw, bottom: top + (bw * VH) / VW }
    }
    // 진단: 1366×768에서 판 윗변 197px, 예전 식(80svh)이면 아래끝 810px
    expect(top0(1366, 768, 197)).toBeGreaterThan(768)
    expect(fit(1366, 768, 197, 400).bottom).toBeLessThanOrEqual(768)
    // 데스크톱 컴팩트 1줄 툴바로 boardTop을 ~160px까지 끌어올리면 1366×768 보드 폭이 360~380px로 확대되고 bottom ≤ 752
    const compact1366 = fit(1366, 768, 160, 440)
    expect(compact1366.bw).toBeGreaterThanOrEqual(360)
    expect(compact1366.bw).toBeLessThanOrEqual(380)
    expect(compact1366.bottom).toBeLessThanOrEqual(752)
    expect(fit(1440, 900, 160, 440).bottom).toBeLessThanOrEqual(900)
    // 폰: 컨테이너 폭(≈358) 그대로
    expect(fit(390, 844, 189, 358).bw).toBe(358)
    // 아주 낮은 가로 화면에서도 판이 50svh 아래로 쪼그라들지 않는다
    expect(boardWidthPx({ w: 800, h: 360 }, 400, 190)).toBeCloseTo(0.5 * 360 * (VW / VH))
  })
})

function top0(w: number, h: number, top: number) {
  return top + (boardWidthPx({ w, h }, 400, null) * VH) / VW
}

describe('착지 손맛 곡선과 움직임 줄이기', () => {
  it('Perfect: 40~60ms 정지, 2~3% 펀치, 10~20ms 진동, 콤보가 길수록 글자가 커진다(상한 있음)', () => {
    const p1 = landFeel('perfect', 1, false)
    expect(p1.stopMs).toBeGreaterThanOrEqual(40)
    expect(p1.stopMs).toBeLessThanOrEqual(60)
    expect(p1.punch).toBeGreaterThanOrEqual(0.02)
    expect(p1.punch).toBeLessThanOrEqual(0.03)
    expect(p1.vibrateMs).toBeGreaterThanOrEqual(10)
    expect(p1.vibrateMs).toBeLessThanOrEqual(20)
    expect(landFeel('perfect', 4, false).textPx).toBeGreaterThan(p1.textPx)
    expect(landFeel('perfect', 40, false).textPx).toBe(landFeel('perfect', 8, false).textPx)
    expect(landFeel('perfect', 40, false).textPx).toBeLessThanOrEqual(40)
  })

  it('Good은 Perfect보다 한 단계 약하다(정지·펀치·출렁임·입자·진동·글자)', () => {
    const p = landFeel('perfect', 1, false)
    const g = landFeel('good', 1, false)
    for (const k of ['stopMs', 'punch', 'wobble', 'sparks', 'vibrateMs', 'textPx'] as const) expect(g[k]).toBeLessThan(p[k])
    expect(g.petals).toBe(0)
  })

  it('움직임 줄이기: 펀치·출렁임·흔들림·튕김은 0, 정보(글자 크기·꽃잎 수·진동)는 그대로', () => {
    const on = landFeel('perfect', 3, false)
    const off = landFeel('perfect', 3, true)
    expect(off.punch).toBe(0)
    expect(off.wobble).toBe(0)
    expect(off.textPx).toBe(on.textPx)
    expect(off.petals).toBe(on.petals)
    expect(off.vibrateMs).toBe(on.vibrateMs)
    expect(punchAt(0, off.punch)).toBe(0)
    expect(wobbleAt(0, off.wobble)).toBe(0)
    expect(shakeAt(10, 0, 260)).toEqual({ x: 0, y: 0 })
    expect(popScale(0, true)).toBe(1)
    expect(failFall(500, true).rot).toBe(0)
    // 켜져 있으면 실제로 움직인다
    expect(punchAt(0, on.punch)).toBeCloseTo(on.punch)
    expect(punchAt(200, on.punch)).toBe(0)
    expect(Math.abs(shakeAt(10, 6, 260).x) + Math.abs(shakeAt(10, 6, 260).y)).toBeGreaterThan(0)
  })

  it('물보라는 Slime Fx 입자를 위로 튀게 만들고, calm(움직임 줄이기)이면 1/3로 줄어든다', () => {
    const a = new Fx()
    splashDrops(a, 100, SEA_Y, 15)
    expect(a.ps.length).toBe(20)
    expect(a.ps.every((p) => p.vy < 0)).toBe(true)
    const b = new Fx()
    b.calm = true
    splashDrops(b, 100, SEA_Y, 15)
    expect(b.ps.length).toBe(7)
  })
})
