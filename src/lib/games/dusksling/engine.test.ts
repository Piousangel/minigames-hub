import { describe, expect, it } from 'vitest'
import { PROTO_BOARDS } from './boards'
import { allShots, COS, fire, flight, initialBodies, newGame, shotFromDrag, simulate, SIN, velocity, type Board } from './engine'

// 명세 12장 ⑤의 탑 1·탑 5(심을 자리 없음 = 규칙 v2 판정). 참조 시뮬(dusk_sling_refsim.py) 출력이 골든.
const T1: Board = {
  id: 't1', name: '', hint: '', pots: [], fixed: [[10, 7]],
  bodies: [
    { kind: 'block', mat: 'petal', cells: [[10, 8]] },
    { kind: 'block', mat: 'petal', cells: [[10, 9]] },
    { kind: 'block', mat: 'petal', cells: [[10, 10]] },
    { kind: 'sun', mat: null, cells: [[10, 11]] },
  ],
}
const T5: Board = {
  id: 't5', name: '', hint: '', pots: [], fixed: [[1, 9], [2, 9], [3, 9], [4, 9]],
  bodies: [
    { kind: 'pillar', mat: 'earth', cells: [[4, 10], [4, 11], [4, 12]] },
    { kind: 'block', mat: 'petal', cells: [[1, 10]] },
    { kind: 'sun', mat: null, cells: [[1, 11]] },
  ],
}

function sweep(b: Board) {
  const b0 = initialBodies(b)
  let hits = 0
  let blooms = 0
  for (const s of allShots()) {
    const r = simulate(b, b0, s)
    if (r.hit?.type === 'body') hits++
    if (r.verdict === 'bloom') blooms++
  }
  return { hits, blooms }
}
const sunAt = (bodies: { kind: string; cells: readonly (readonly [number, number])[] }[]) => bodies.find((b) => b.kind === 'sun')?.cells[0]

describe('노을 새총 엔진 — 참조 시뮬 골든(규칙 v2)', () => {
  it('삼각 표: 0·90·180°와 대칭', () => {
    expect([COS[0], COS[90], COS[180], SIN[90]]).toEqual([1024, 0, -1024, 1024])
    for (let a = 0; a <= 180; a++) expect(SIN[a]).toBe(SIN[180 - a])
    expect(allShots()).toHaveLength(2093)
  })

  it('탑 1 손 계산: a78·p13 → vx 43·vy 203, 15틱에 (10,9) 옆면 충격 8, 해바라기 (11,3)', () => {
    expect(velocity(78, 13)).toEqual({ vx: 43, vy: 203 })
    const r = simulate(T1, initialBodies(T1), { a: 78, p: 13 })
    expect(r.hit).toMatchObject({ type: 'body', cell: [10, 9], face: 'side', t: 15, impact: 8 })
    expect(sunAt(r.bodies)).toEqual([11, 3])
    expect(r.verdict).toBe('bloom')
  })

  it('탑 5 손 계산: a99·p14 → vx −35·vy 221, 19틱 기둥 맨 위 충격 7 → 넘어짐 + 전달 4, 해바라기 (0,2)', () => {
    expect(velocity(99, 14)).toEqual({ vx: -35, vy: 221 })
    const r = simulate(T5, initialBodies(T5), { a: 99, p: 14 })
    expect(r.hit).toMatchObject({ type: 'body', kind: 'pillar', cell: [4, 12], t: 19, impact: 7 })
    expect(r.log).toContainEqual({ e: 'transfer', id: 1, impact: 4 })
    expect(r.log).toContainEqual({ e: 'topple', id: 0 })
    expect(sunAt(r.bodies)).toEqual([0, 2])
  })

  it('전수 2,093샷: 탑 1 맞힘 48·핌 43, 탑 5 맞힘 28·핌 12(참조 시뮬과 같음)', () => {
    expect(sweep(T1)).toEqual({ hits: 48, blooms: 43 })
    expect(sweep(T5)).toEqual({ hits: 28, blooms: 12 })
  })
})

describe('심을 자리(규칙 v2.1, 차별 메커닉)', () => {
  it('같은 샷이라도 해바라기가 화분 열 밖에 떨어지면 시듦', () => {
    const [p1, p2] = PROTO_BOARDS
    // a78·p13: 충격 8 → 한 칸(11열). 판 1 화분 11 = 핌, 판 2 화분 12 = 시듦
    expect(simulate(p1, initialBodies(p1), { a: 78, p: 13 }).verdict).toBe('bloom')
    expect(simulate(p2, initialBodies(p2), { a: 78, p: 13 }).verdict).toBe('wilt')
  })

  it('세게(충격 ≥ 9) 맞히면 두 칸 밀려 판 2에서 핌 — 판 1 최적 샷과 판 2 최적 샷이 다르다', () => {
    const [p1, p2] = PROTO_BOARDS
    const b1 = new Set<string>()
    const b2 = new Set<string>()
    for (const s of allShots()) {
      if (simulate(p1, initialBodies(p1), s).verdict === 'bloom') b1.add(`${s.a}:${s.p}`)
      if (simulate(p2, initialBodies(p2), s).verdict === 'bloom') b2.add(`${s.a}:${s.p}`)
    }
    const both = [...b2].filter((k) => b1.has(k))
    // 둘 다 피우는 샷 = 해바라기 직접 저격 같은 예외뿐이어야 한다(판 2는 낙하 거리 설계가 필요)
    expect(b2.size).toBeGreaterThan(0)
    expect(both.length).toBeLessThanOrEqual(Math.ceil(b2.size * 0.3))
  })
})

describe('결정성·순수성·진행', () => {
  it('같은 (각도, 세기) 열을 두 번 재생하면 모든 몸의 칸이 같다(카드 오답 검사)', () => {
    const seq = [
      { a: 70, p: 9 },
      { a: 84, p: 14 },
      { a: 99, p: 14 },
    ]
    for (const b of PROTO_BOARDS) {
      const run = () => seq.reduce((g, s) => fire(g, s), newGame(b))
      const x = run()
      const y = run()
      expect(JSON.stringify(y.bodies)).toBe(JSON.stringify(x.bodies))
      expect(y.shots.map((s) => s.verdict)).toEqual(x.shots.map((s) => s.verdict))
    }
  })

  it('simulate는 들어온 몸 배열을 바꾸지 않는다', () => {
    const b = PROTO_BOARDS[0]
    const b0 = initialBodies(b)
    const snap = JSON.stringify(b0)
    simulate(b, b0, { a: 78, p: 13 })
    expect(JSON.stringify(b0)).toBe(snap)
  })

  it('frames = [전, 충돌 직후, 정착 뒤] — 보간용 3단', () => {
    const r = simulate(PROTO_BOARDS[0], initialBodies(PROTO_BOARDS[0]), { a: 78, p: 13 })
    expect(r.frames).toHaveLength(3)
    expect(sunAt(r.frames[0])).toEqual([10, 11])
    expect(sunAt(r.frames[1])).toEqual([11, 11]) // 밀린 직후(아직 안 떨어짐)
    expect(sunAt(r.frames[2])).toEqual([11, 3])
  })

  it('3발 다 빗나가면 실패, 핌이면 그 자리에서 끝, 끝난 판에 쏘면 그대로', () => {
    const b = PROTO_BOARDS[0]
    let g = newGame(b)
    for (let i = 0; i < 3; i++) g = fire(g, { a: 10, p: 3 })
    expect(g.status).toBe('fail')
    expect(g.shots).toHaveLength(3)
    expect(fire(g, { a: 78, p: 13 })).toBe(g)
    const w = fire(newGame(b), { a: 78, p: 13 })
    expect(w.status).toBe('bloom')
  })

  it('비행: 위로 판을 넘는 샷 없음(최고 세기 수직 최고점 < 18칸)', () => {
    const { trace } = flight({ ...T1, fixed: [], bodies: [] }, [], { a: 90, p: 15 })
    expect(Math.max(...trace.map((p) => p.y)) / 256).toBeLessThan(18)
  })
})

describe('끈 → 샷(명세 ③)', () => {
  it('곧장 아래로 130px 당기면 수직 13세기, 짧으면 취소', () => {
    expect(shotFromDrag(0, 130)).toEqual({ a: 90, p: 13 })
    expect(shotFromDrag(5, 20)).toBeNull()
  })
  it('왼쪽 아래로 당기면 오른쪽 위로 날아간다, 세기 상한 15', () => {
    const s = shotFromDrag(-100, 100)!
    expect(s.a).toBe(45)
    expect(s.p).toBe(14)
    expect(shotFromDrag(-300, 300)!.p).toBe(15)
  })
  it('위로 당겨도 아래로 쏘지 않는다(10~170으로 자름)', () => {
    expect(shotFromDrag(-100, -50)!.a).toBe(10)
    expect(shotFromDrag(100, -50)!.a).toBe(170)
  })
  it('unit 배율: 큰 판(칸 2배)에서는 같은 각도·세기에 2배 끌어야 한다', () => {
    expect(shotFromDrag(0, 260, 20)).toEqual({ a: 90, p: 13 })
  })
})
