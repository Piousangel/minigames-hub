import { describe, expect, it } from 'vitest'
import { ensureIslands, flightPos, newGame, pingOf, press, rangeMax, release, tintOf, type PlopState } from '@/lib/games/plop/engine'
import { FeelClock, SEA_Y, SURF_Y, VW, landFeel, stepFrame } from './plopFeel'
import {
  BANNER_MS,
  MILESTONE_CHIME,
  MILESTONE_EVERY,
  SKY_FADE_MS,
  SKY_LAYERS,
  TRAIL_GAP_MS,
  TRAIL_N,
  bannerAt,
  chimeDue,
  dustPuffs,
  islandsWord,
  landShadow,
  milestoneCrossed,
  milestoneLine,
  pushTrail,
  skyDriftX,
  skyLayerAlpha,
  skyTierOf,
  trailDot,
  type TrailPt,
} from './plopProgress'

// 카드 759 2차: 한 판 안 진행감(10섬 배너·효과음·하늘 레이어)과 비행 잔상·착지 예정 그림자·착지 먼지는 화면 전용이다.
// 엔진(시드·tintOf·판정·점수·시간)은 그대로 읽기만 한다는 것과 배너 조건·움직임 줄이기 분기를 고정한다.

const SEEDS = [1, 7, 42, 20261217, 99999]

/** 다음 섬 중심에 딱 맞는 홀드(ms). 엔진 해석식 그대로: 착지 x = from + p·Rmax(wind), p = hold/ping(첫 왕복 안). */
function exactHold(st: PlopState): number {
  const from = st.islands[st.cur]
  const to = st.islands[st.cur + 1]
  return ((to.cx - from.cx) / rangeMax(to.wind)) * pingOf(st.cur + 1)
}

/**
 * 한 판을 끝까지(또는 maxLanded까지) 정확한 홀드로 돈다. display면 컴포넌트처럼 프레임마다 화면 연출 계산을 함께 돌린다
 * (착지마다 배너 조건·하늘 단계·먼지·hit-stop, 비행 중 잔상·그림자). 엔진 상태는 프레임마다 문자열로 남긴다.
 */
function run(seed: number, display: boolean, maxLanded = 34) {
  const st = newGame(seed)
  ensureIslands(st, 8)
  const clock = new FeelClock()
  const trace: string[] = []
  const banners: number[] = []
  const tiers: number[] = []
  const trail: TrailPt[] = []
  let seen = 0
  let t = 0
  for (let frame = 0; frame < 20000 && st.phase !== 'over' && st.landed < maxLanded; frame++) {
    if (st.phase === 'ready') {
      press(st, t)
      release(st, t + exactHold(st))
    }
    const { events } = stepFrame(st, 16, clock)
    t += 16
    if (display) {
      const f = st.flight
      for (const e of events) {
        if (e !== 'perfect' && e !== 'good') continue
        const m = milestoneCrossed(seen, st.landed)
        seen = st.landed
        if (m) banners.push(m)
        tiers.push(skyTierOf(st.landed))
        clock.stop(landFeel(e, st.streak, false).stopMs)
        dustPuffs(e, false)
        trail.length = 0
      }
      if (st.phase === 'flying' && f) {
        const p = flightPos(f.fromX, f.p, f.wind, f.tMs)
        pushTrail(trail, p.x, p.y, clock.t, false)
        landShadow(f.tMs / f.durMs, f.kind)
      }
    }
    trace.push(`${st.seed}|${st.clock}|${st.phase}|${st.cur}|${st.landed}|${st.score}|${st.streak}|${st.sinkLeftMs}|${st.flight?.tMs ?? -1}|${st.flight?.landX ?? -1}`)
  }
  return { st, trace, banners, tiers }
}

describe('10섬마다 배너(시드 무관)', () => {
  it('milestoneCrossed: 착지 수가 10의 배수를 넘는 순간에만 그 수를 돌려준다', () => {
    expect(MILESTONE_EVERY).toBe(10)
    expect(milestoneCrossed(9, 10)).toBe(10)
    expect(milestoneCrossed(19, 20)).toBe(20)
    expect(milestoneCrossed(29, 30)).toBe(30)
    expect(milestoneCrossed(10, 11)).toBe(0)
    expect(milestoneCrossed(0, 1)).toBe(0)
    expect(milestoneCrossed(10, 10)).toBe(0) // 같은 착지 수를 두 번 봐도 한 번만
    expect(milestoneCrossed(0, 0)).toBe(0)
    expect(milestoneCrossed(9, 11)).toBe(10) // 한 번에 둘을 넘어도 놓치지 않는다
    expect(milestoneCrossed(12, 3)).toBe(0) // 새 판(줄어듦)은 배너 없음
  })

  it('여러 시드로 끝까지 돌아도 배너는 정확히 10·20·30섬째 착지에서만 뜬다', () => {
    for (const seed of SEEDS) {
      const r = run(seed, true)
      expect(r.st.landed).toBeGreaterThanOrEqual(30)
      expect(r.banners).toEqual([10, 20, 30])
      // 하늘 단계는 착지 수만 따른다: 1~9섬 0, 10~19섬 1, 20~29섬 2, 30섬~ 3
      r.tiers.forEach((tier, i) => expect(tier).toBe(Math.floor((i + 1) / 10)))
    }
  })

  it('배너 문구: 숫자는 늘 복수, 둘째 줄은 새 하늘 이름(마지막 하늘 뒤에는 응원 문구)', () => {
    expect(milestoneLine(10)).toEqual({ title: '10 islands!', sub: SKY_LAYERS[0].name })
    expect(milestoneLine(20).sub).toBe(SKY_LAYERS[1].name)
    expect(milestoneLine(SKY_LAYERS.length * 10).sub).toBe(SKY_LAYERS[SKY_LAYERS.length - 1].name)
    expect(milestoneLine((SKY_LAYERS.length + 1) * 10).sub).toBe('Keep hopping!')
  })
})

describe('연출과 엔진의 분리', () => {
  it('화면 연출(배너·하늘·잔상·그림자·먼지·hit-stop)을 돌려도 엔진 상태가 프레임마다 같고, 시드·시간대 틴트도 그대로다', () => {
    for (const seed of SEEDS) {
      const plain = run(seed, false)
      const shown = run(seed, true)
      expect(shown.trace).toEqual(plain.trace)
      expect(shown.st.seed).toBe(seed)
      expect(tintOf(shown.st.seed)).toBe(tintOf(seed))
    }
  })

  it('하늘 레이어는 착지 수로만 정해지고 tintOf(시드)와 무관하다', () => {
    expect([0, 9, 10, 19, 20, 29, 30, 39, 40, 99].map(skyTierOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4].map((x) => Math.min(x, SKY_LAYERS.length)))
    expect(skyTierOf(-3)).toBe(0)
  })
})

describe('하늘 레이어', () => {
  it('지난 레이어는 다 보이고, 막 열린 레이어는 SKY_FADE_MS 동안 차오르고, 아직 안 열린 레이어는 0', () => {
    expect(skyLayerAlpha(1, 2, 0)).toBe(1)
    expect(skyLayerAlpha(2, 2, 0)).toBe(0)
    expect(skyLayerAlpha(2, 2, SKY_FADE_MS / 2)).toBeCloseTo(0.5)
    expect(skyLayerAlpha(2, 2, SKY_FADE_MS * 3)).toBe(1)
    expect(skyLayerAlpha(3, 2, 99999)).toBe(0)
  })

  it('구름 흐름: 판 안팎 범위를 벗어나지 않고, 움직임 줄이기면 시간·카메라와 무관하게 제자리', () => {
    for (const now of [0, 1234, 98765]) {
      for (const cam of [0, 500, 4321]) {
        const x = skyDriftX(120, now, cam, false)
        expect(x).toBeGreaterThanOrEqual(-90)
        expect(x).toBeLessThanOrEqual(VW + 90)
        expect(skyDriftX(120, now, cam, true)).toBe(120)
      }
    }
    expect(skyDriftX(120, 5000, 0, false)).not.toBe(skyDriftX(120, 0, 0, false))
  })
})

describe('배너·효과음 시간', () => {
  it('배너: 0에서 나타나 BANNER_MS에 사라진다. 움직임 줄이기면 내려오기·튕김만 없고 보이는 시간은 같다', () => {
    expect(bannerAt(-1, false)).toBeNull()
    expect(bannerAt(BANNER_MS, false)).toBeNull()
    expect(bannerAt(BANNER_MS / 2, false)!.alpha).toBe(1)
    for (let t = 0; t < BANNER_MS; t += 37) {
      const on = bannerAt(t, false)!
      const off = bannerAt(t, true)!
      expect(off.alpha).toBe(on.alpha)
      expect(off.dy).toBe(0)
      expect(off.scale).toBe(1)
    }
    // 켜져 있으면 실제로 내려온다
    expect(bannerAt(10, false)!.dy).toBeLessThan(0)
  })

  it('10섬 효과음: 올라가는 음 네 개, 착지음(≈0.5초) 뒤에 시작해 배너가 떠 있는 동안 끝난다', () => {
    const ps = MILESTONE_CHIME.map((n) => n.p)
    expect(ps).toEqual([...ps].sort((a, b) => a - b))
    expect(MILESTONE_CHIME[0].at).toBeGreaterThanOrEqual(300)
    expect(MILESTONE_CHIME[MILESTONE_CHIME.length - 1].at).toBeLessThan(BANNER_MS)
    expect(chimeDue(0)).toBe(0)
    expect(chimeDue(MILESTONE_CHIME[0].at)).toBe(1)
    expect(chimeDue(BANNER_MS)).toBe(MILESTONE_CHIME.length)
  })
})

describe('비행 잔상·착지 예정 그림자·착지 먼지', () => {
  it('잔상: TRAIL_GAP_MS마다 한 점, 최근 TRAIL_N개. 오래된 점일수록 흐리고 작다', () => {
    const tr: TrailPt[] = []
    for (let now = 0; now <= 1000; now += 16) pushTrail(tr, now, now / 2, now, false)
    expect(tr.length).toBe(TRAIL_N)
    for (let i = 1; i < tr.length; i++) expect(tr[i].t - tr[i - 1].t).toBeGreaterThanOrEqual(TRAIL_GAP_MS)
    expect(trailDot(0, TRAIL_N).alpha).toBeLessThan(trailDot(TRAIL_N - 1, TRAIL_N).alpha)
    expect(trailDot(0, TRAIL_N).scale).toBeLessThan(trailDot(TRAIL_N - 1, TRAIL_N).scale)
  })

  it('움직임 줄이기면 잔상은 남기지 않는다(움직임 강조일 뿐 정보가 아님)', () => {
    const tr: TrailPt[] = [{ x: 1, y: 1, t: 0 }]
    pushTrail(tr, 50, 50, 100, true)
    expect(tr).toEqual([])
  })

  it('착지 예정 그림자: 내려올수록 진하고 좁아진다. 착지는 섬 윗면, 빗나가면 물 위(첨벙 자리)', () => {
    const a = landShadow(0.3, 'perfect')
    const b = landShadow(0.9, 'perfect')
    expect(b.alpha).toBeGreaterThan(a.alpha)
    expect(b.rx).toBeLessThan(a.rx)
    expect(landShadow(0.5, 'good').y).toBe(landShadow(0.5, 'perfect').y)
    expect(Math.abs(landShadow(0.5, 'perfect').y - SURF_Y)).toBeLessThanOrEqual(6)
    expect(landShadow(0.5, 'miss').y).toBe(SEA_Y)
    expect(landShadow(0, 'perfect').alpha).toBeGreaterThan(0)
    expect(landShadow(1, 'perfect').alpha).toBeLessThanOrEqual(0.6) // 판을 가리지 않는 그림자
  })

  it('착지 먼지: 양옆으로 퍼지고 Perfect가 Good보다 많다. 움직임 줄이기면 1/3(입자 정책과 같음)', () => {
    const p = dustPuffs('perfect', false)
    const g = dustPuffs('good', false)
    expect(p.length).toBeGreaterThan(g.length)
    expect(p.some((d) => d.vx < 0)).toBe(true)
    expect(p.some((d) => d.vx > 0)).toBe(true)
    expect(dustPuffs('perfect', true).length).toBe(Math.ceil(p.length / 3))
    expect(dustPuffs('good', true).length).toBe(Math.ceil(g.length / 3))
  })
})

describe('HUD 낱말', () => {
  it('1이면 단수, 0·2 이상은 복수', () => {
    expect(islandsWord(0)).toBe('islands')
    expect(islandsWord(1)).toBe('island')
    expect(islandsWord(2)).toBe('islands')
    expect(islandsWord(11)).toBe('islands')
  })
})
