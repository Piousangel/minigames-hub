import { describe, expect, it } from 'vitest'
import { aimPose, arrival, ARRIVE_DELAY_MS, DROP_MS, FLY_SIZE, flyPose, hitPose, HOME_SIZE, idlePose, LAND_MS, restPose, SWEAT_POWER, type Pose } from './mallang'

// 카드 761 D7 — 말랑이 표정·자세. '그럴듯하지만 틀린 모습'을 떨어뜨린다:
// ① 조준·비행·맞음·착지·핌·시듦이 같은 모습(스프라이트·덧그림·자세가 겹침) ② 왼쪽으로 쏘는데 오른쪽을 봄
// ③ 조준 눌림이 예전과 달라져 당김 느낌이 바뀜 ④ 착지가 순간이동(떨어짐·눌림 없이 나타남) ⑤ 판 배율만큼 커지지 않음.

const look = (p: Pose) => `${p.sprite}|${[...p.extras].sort().join('+')}|${p.sx === 1 && p.sy === 1 ? 'plain' : p.sy > p.sx ? 'tall' : 'flat'}`

describe('말랑이 순간마다 다른 모습', () => {
  it('조준·비행·맞음·착지·핌·시듦은 서로 모두 다르다(스프라이트·덧그림·찌그러짐 방향)', () => {
    const landing = arrival(ARRIVE_DELAY_MS + DROP_MS + 10, false)!.pose
    const moments: Record<string, Pose> = {
      aim: aimPose({ a: 80, p: 12 }),
      fly: flyPose(40, 200),
      hit: hitPose(0.2, false, -1),
      land: landing,
      bloom: restPose('bloom', 'bloom', false),
      wilt: restPose('fail', 'wilt', false),
      idle: idlePose(false),
    }
    const looks = Object.entries(moments).map(([k, p]) => [k, look(p)])
    expect(new Set(looks.map(([, l]) => l)).size, JSON.stringify(looks)).toBe(looks.length)
    expect(moments.aim.extras).toContain('brows')
    expect(moments.fly.extras).toEqual(['speed'])
    expect(moments.hit).toMatchObject({ sprite: 'dizzy', extras: ['stars'] })
    expect(moments.land.extras).toEqual(['dust'])
    expect(moments.bloom).toMatchObject({ sprite: 'happy', extras: ['sparkles'] })
    expect(moments.wilt).toMatchObject({ sprite: 'sad', extras: ['sweat'] })
  })

  it('조준: 눌림은 예전 식 그대로(세기 × 0.018, 최대 0.28), 왼쪽(90° 넘게)으로 쏘면 왼쪽을 보고, 세기 12부터 땀방울', () => {
    for (let p = 3; p <= 15; p++) {
      const s = aimPose({ a: 80, p })
      const squish = Math.min(0.28, p * 0.018)
      expect([s.sx, s.sy]).toEqual([1 + squish, 1 - squish])
      expect(s.extras.includes('sweat')).toBe(p >= SWEAT_POWER)
    }
    expect(aimPose({ a: 120, p: 9 }).flip).toBe(true)
    expect(aimPose({ a: 60, p: 9 }).flip).toBe(false)
    // 쏠 쪽으로 기운다(오른쪽 + · 왼쪽 −), 너무 눕지 않게 ±12°
    expect(aimPose({ a: 30, p: 9 }).rot).toBe(12)
    expect(aimPose({ a: 150, p: 9 }).rot).toBe(-12)
  })

  it('비행: 빠를수록 날아가는 쪽으로 길게(세로 늘고 가로 줄고), 왼쪽으로 날면 왼쪽을 본다, 속도선 방향 = 비행 방향', () => {
    const fast = flyPose(0, 240)
    const slow = flyPose(0, 40)
    expect(fast.sy).toBeGreaterThan(slow.sy)
    expect(fast.sx).toBeLessThan(slow.sx)
    expect(fast.rot).toBeCloseTo(0, 9) // 곧게 위로 = 기울기 0
    expect(flyPose(-100, 50).flip).toBe(true)
    expect(flyPose(100, 50).flip).toBe(false)
    expect(flyPose(60, 100).rot).toBeGreaterThan(0) // 오른쪽 위로 가파르게 = 앞으로(시계 방향) 기욺
    expect(flyPose(0, -240).rot).toBeCloseTo(0, 9) // 곧게 떨어짐 = 기울기 0
    const flat = flyPose(200, 0) // 꼭대기(가로로 날기) = 가로로 길게
    expect(flat.sx).toBeGreaterThan(flat.sy)
    const d = flyPose(30, -40).dir!
    expect(d[0]).toBeCloseTo(0.6, 9)
    expect(d[1]).toBeCloseTo(0.8, 9) // 화면 좌표(아래 +): 떨어지는 중
  })

  it('비행: 늘어난 몸의 긴 축은 어느 방향(오르막·꼭대기·내리막, 왼쪽·오른쪽)이든 날아가는 축에서 18° 안, 360° 한 바퀴 동안 기울기·늘임이 끊기지 않는다', () => {
    let prev: Pose | null = null
    for (let deg = 0; deg <= 360; deg += 0.5) {
      const r = (deg * Math.PI) / 180
      const p = flyPose(200 * Math.cos(r), 200 * Math.sin(r))
      const lean = p.sy - p.sx // + 세로로 길다 · − 가로로 길다
      if (Math.abs(lean) >= 0.12) {
        // 눈에 띄게 늘어났을 때(가장 길 때 0.37의 1/3쯤부터)
        // 화면에서 긴 축: 위를 0°로 시계 방향
        const longAxis = lean > 0 ? p.rot : p.rot + 90
        const moveAxis = (Math.atan2(Math.cos(r), Math.sin(r)) * 180) / Math.PI
        const diff = Math.abs(((((longAxis - moveAxis) % 180) + 270) % 180) - 90)
        expect(diff, `${deg}°`).toBeLessThanOrEqual(18)
      }
      if (prev) {
        expect(Math.abs(p.rot - prev.rot), `${deg}° 기울기 튐`).toBeLessThan(2)
        expect(Math.abs(p.sy - prev.sy) + Math.abs(p.sx - prev.sx), `${deg}° 늘임 튐`).toBeLessThan(0.02)
      }
      prev = p
    }
  })

  it('맞음: 튕겨 나가는 쪽으로 구르며 맞은 블록 쪽을 본다, 별은 진행만큼 돈다', () => {
    const p0 = hitPose(0, true, 1)
    const p1 = hitPose(0.5, true, 1)
    expect(p0.sy).toBeLessThan(1) // 윗면·아랫면에 맞으면 세로로 눌린다
    expect(hitPose(0, false, -1).sx).toBeLessThan(1) // 옆면은 가로로 눌린다
    expect(p1.rot).toBeGreaterThan(p0.rot)
    expect(hitPose(0.5, false, -1).rot).toBeLessThan(0)
    expect(p1.flip).toBe(true) // 오른쪽(back +1)으로 튕기면 왼쪽(블록)을 본다
    expect(p1.phase).toBe(0.5)
  })

  it('착지: 잠깐 비운 뒤 위에서 떨어져(높이 줄어듦) 땅에 닿으면 납작 → 출렁, 발밑 먼지, 다 내려앉으면 쉬는 모습', () => {
    expect(arrival(0, false)!.alpha).toBe(0)
    const a = arrival(ARRIVE_DELAY_MS + 40, false)!
    const b = arrival(ARRIVE_DELAY_MS + 150, false)!
    expect(a.pose.moment).toBe('drop')
    expect(a.pose.lift).toBeGreaterThan(b.pose.lift)
    expect(b.alpha).toBe(1)
    const touch = arrival(ARRIVE_DELAY_MS + DROP_MS + 1, true)!
    expect(touch.pose).toMatchObject({ moment: 'land', lift: 0, flip: true, extras: ['dust'] })
    expect(touch.pose.sx).toBeGreaterThan(1.2)
    expect(touch.pose.sy).toBeLessThan(0.8)
    expect(arrival(ARRIVE_DELAY_MS + DROP_MS + LAND_MS, false)).toBeNull()
  })

  it('판이 멈춘 뒤: 핌 = 웃음+반짝임, 시듦·점프 다 씀 = 울음+땀(처짐), 판 밖 = 어지러움+별, 아직 위 = 평소', () => {
    expect(restPose('bloom', 'bloom', false).moment).toBe('bloom')
    expect(restPose('fail', 'wilt', false).moment).toBe('wilt')
    expect(restPose('fail', 'none', false)).toMatchObject({ moment: 'out', sprite: 'sad' })
    expect(restPose('fail', 'lost', true)).toMatchObject({ moment: 'lost', sprite: 'dizzy', extras: ['stars'], flip: true })
    expect(restPose('aim', 'none', false)).toEqual(idlePose(false))
    expect(restPose('fail', 'wilt', false).sy).toBeLessThan(1)
  })

  it('판 배율에 맞춰 커졌다: 집 자리 1.2 → 1.55칸, 비행 0.9 → 1.08칸(카드 761 D8 — 위 여유로 줄어든 배율만큼 키워 화면 크기 유지)', () => {
    expect(HOME_SIZE).toBe(1.55)
    expect(FLY_SIZE).toBe(1.08)
  })
})
