import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { BUBBLE_H } from './guide'
import { BUBBLE2_H, burstStart, collectStar, dueBursts, endRun, filledCount, newStarHud, settleFlights, slotLook, type StarHud } from './hud'
import { CREAM_RIBBON, JELLY_RIBBON, drawBead, drawFlights, drawInkStrip, drawMissedStar, drawRibbon, drawStarCounter, drawSwirl, drawTopBubble } from './hudDraw'

/**
 * 판 위 HUD 그리기(카드 760 후속): 매 프레임 배열 할당을 줄인 뒤에도 캔버스에 내리는 호출이 글자 하나 다르지 않다.
 * 캔버스가 없는 노드 환경이라 2D 컨텍스트 호출(메서드·인자·속성 대입)을 순서대로 적는 가짜 컨텍스트로 그리고,
 * 장면마다 그 기록의 sha256 앞 16자와 호출 수를 고정한다. 기대값은 할당을 줄이기 전 코드(main 8e393ec)에서 뽑았다.
 * 바뀌면 그림이 바뀐 것이다 — 일부러 바꾼 그림이면 전후 캡처로 확인한 뒤 값을 고친다.
 *
 * 숫자는 소수 넷째 자리(1/10000px)까지만 적는다(글자 안 숫자 — rgba 투명도 등 — 도 같다). Math.pow(`**`, 나는 별의 easeOut)가
 * V8 판마다 마지막 비트가 달라서(Node 22 CI ↔ Node 26 로컬, 1e-14 크기) 전체 자릿수로 적으면 같은 그림도 지문이 갈렸다.
 * 메서드 순서·이름·속성 대입·글자·색은 그대로 비교한다. 지문은 Node 22·24·26에서 같다(이 저장소 vitest는 Node 20에서 돌지 않는다).
 */
const IMG = { complete: true, naturalWidth: 64 } as HTMLImageElement

function recorder() {
  const log: string[] = []
  const num = (v: number): string => {
    const s = v.toFixed(4)
    return s === '-0.0000' ? '0.0000' : s
  }
  const fmt = (v: unknown): string => {
    if (typeof v === 'number') return num(v)
    if (Array.isArray(v)) return `[${v.map(fmt).join(',')}]`
    if (v === IMG) return 'img'
    return String(v).replace(/-?\d+\.\d+(?:e[-+]?\d+)?/g, (m) => num(Number(m)))
  }
  const props: Record<string, unknown> = {}
  const g = new Proxy(props, {
    get(t, k) {
      if (typeof k !== 'string') return undefined
      if (k in t) return t[k]
      if (k === 'measureText') return (s: string) => ({ width: s.length * 7 })
      return (...a: unknown[]) => {
        log.push(`${k}(${a.map(fmt).join(',')})`)
      }
    },
    set(t, k, v) {
      log.push(`${String(k)}=${fmt(v)}`)
      t[k as string] = v
      return true
    },
  })
  return { g: g as unknown as CanvasRenderingContext2D, log }
}

/** SlimeProto 렌더 루프와 같은 순서: 칸에 닿은 비행 → 3/3 터짐 → 카운터 → 나는 별. 돌려받은 칸 번호도 기록한다. */
function frame(r: ReturnType<typeof recorder>, h: StarHud, t: number, calm: boolean, img: HTMLImageElement | null) {
  r.log.push(`t=${t} settle:${settleFlights(h, t).join(',')} burst:${dueBursts(h, t).join(',')}`)
  drawStarCounter(r.g, h, t, calm, img)
  drawFlights(r.g, h, t, img)
}

const SCENES: Record<string, (r: ReturnType<typeof recorder>) => void> = {
  'ink strip': (r) => {
    for (const f of [1, 0.75, 0.3, 0.19, 0.01, 0, -0.5, 1.4]) drawInkStrip(r.g, f)
  },
  'counter idle': (r) => {
    const h = newStarHud()
    for (const t of [0, 16, 33]) frame(r, h, t, false, null)
  },
  'counter 3/3 run': (r) => {
    const h = newStarHud()
    collectStar(h, { x: 70, y: 144 }, 1000, false)
    for (const t of [1000, 1100, 1300, 1519, 1520, 1600]) frame(r, h, t, false, null)
    collectStar(h, { x: 180, y: 300 }, 1650, false)
    frame(r, h, 1700, false, null)
    collectStar(h, { x: 300, y: 420 }, 1750, false)
    for (const t of [1800, 1900]) frame(r, h, t, false, null)
    endRun(h, 'land', 2000, 3)
    for (const t of [2000, 2100, 2200, 2300, 2390, 2450, 2590, 2700, 2790, 2900, 3200, 5000]) frame(r, h, t, false, null)
  },
  'counter 3/3 run (image)': (r) => {
    const h = newStarHud()
    collectStar(h, { x: 70, y: 144 }, 0, false)
    collectStar(h, { x: 120, y: 185 }, 60, false)
    for (const t of [0, 60, 200, 400, 520]) frame(r, h, t, false, IMG)
    collectStar(h, { x: 250, y: 222 }, 600, false)
    endRun(h, 'land', 700, 3)
    for (const t of [700, 900, 1120, 1300, 1500, 1800]) frame(r, h, t, false, IMG)
  },
  'counter 1/3 land (missed grey)': (r) => {
    const h = newStarHud()
    collectStar(h, { x: 60, y: 134 }, 0, false)
    for (const t of [0, 300, 520, 600]) frame(r, h, t, false, null)
    endRun(h, 'land', 800, 1)
    for (const t of [800, 900, 1000, 1080, 1200]) frame(r, h, t, false, null)
  },
  'counter hint cap (3 eaten, 2 shown)': (r) => {
    const h = newStarHud()
    for (const [i, t] of [0, 100, 200].entries()) collectStar(h, { x: 60 + i * 80, y: 200 }, t, false)
    for (const t of [300, 720]) frame(r, h, t, false, null)
    endRun(h, 'land', 800, 2)
    for (const t of [800, 950, 1100, 1500]) frame(r, h, t, false, null)
  },
  'counter fail (lost)': (r) => {
    const h = newStarHud()
    collectStar(h, { x: 60, y: 134 }, 0, false)
    collectStar(h, { x: 120, y: 185 }, 200, false)
    for (const t of [0, 520, 600]) frame(r, h, t, false, null)
    endRun(h, 'fail', 650, 0)
    for (const t of [650, 720, 800, 900, 1000, 1400]) frame(r, h, t, false, null)
  },
  'counter calm': (r) => {
    const h = newStarHud()
    collectStar(h, { x: 70, y: 144 }, 0, false)
    collectStar(h, { x: 120, y: 185 }, 100, true)
    for (const t of [100, 300, 520]) frame(r, h, t, true, null)
    collectStar(h, { x: 250, y: 222 }, 600, true)
    endRun(h, 'land', 700, 3)
    for (const t of [700, 820, 1020, 1220, 1500]) frame(r, h, t, true, null)
  },
  'missed star': (r) => {
    for (const grey of [0, 0.4, 1]) drawMissedStar(r.g, { x: 120, y: 185 }, grey)
  },
  swirl: (r) => {
    for (const [q, spin] of [
      [0, 0],
      [0.5, 2],
      [1, 5],
    ])
      drawSwirl(r.g, { x: 200, y: 540 }, q, spin)
  },
  'ribbon·bead·bubble': (r) => {
    drawRibbon(r.g, [{ x: 1, y: 1 }], CREAM_RIBBON)
    const pts = [
      { x: 60, y: 120 },
      { x: 120, y: 180 },
      { x: 240, y: 230 },
    ]
    drawRibbon(r.g, pts, CREAM_RIBBON)
    drawRibbon(r.g, pts, JELLY_RIBBON)
    drawBead(r.g, pts[2], 0, false, CREAM_RIBBON)
    drawBead(r.g, pts[2], 100, false, JELLY_RIBBON)
    drawBead(r.g, pts[2], 100, true, CREAM_RIBBON)
    drawTopBubble(r.g, { cx: 220, cy: 40, w: 180, h: BUBBLE_H, lines: ['Wall! Draw over the top'] })
    drawTopBubble(r.g, { cx: 230, cy: 49, w: 160, h: BUBBLE2_H, lines: ['Wall! Draw', 'over the top'] })
  },
}

const fingerprint = (log: string[]) => `${log.length} ${createHash('sha256').update(log.join('\n')).digest('hex').slice(0, 16)}`

describe('판 위 HUD 그리기 호출 고정(카드 760 후속)', () => {
  it('장면마다 캔버스 호출 순서·인자가 할당을 줄이기 전과 같다', () => {
    const got: Record<string, string> = {}
    for (const [name, scene] of Object.entries(SCENES)) {
      const r = recorder()
      scene(r)
      got[name] = fingerprint(r.log)
    }
    expect(got).toEqual({
      'ink strip': '222 6912e19436922b5d',
      'counter idle': '222 d60049cae7508172',
      'counter 3/3 run': '2396 4135f7039fbb8a00',
      'counter 3/3 run (image)': '686 a1c40adce013a5e4',
      'counter 1/3 land (missed grey)': '769 3955e83067c3b9cb',
      'counter hint cap (3 eaten, 2 shown)': '652 fa8947dcac99b371',
      'counter fail (lost)': '1046 db853338a5f2d2e0',
      'counter calm': '757 7c9f0640432b41b4',
      'missed star': '60 e0b2225898e6f3f1',
      swirl: '48 568567c337f6a12b',
      'ribbon·bead·bubble': '145 4408f25534795daf',
    })
  })

  it('평소 프레임(빈 판·3/3 연출이 끝난 뒤·못 먹은 칸)은 배열을 새로 만들지 않는다: 빈 결과·점선 배열은 미리 만든 것을 다시 쓰고 filter·map을 부르지 않는다', () => {
    const dashes: unknown[] = []
    const noop = () => {}
    const g = new Proxy({}, { get: (_t, k) => (k === 'setLineDash' ? (d: unknown) => dashes.push(d) : noop), set: () => true }) as unknown as CanvasRenderingContext2D
    const idle = newStarHud()
    const done = newStarHud()
    for (const t of [0, 50, 100]) collectStar(done, { x: 200, y: 300 }, t, false)
    settleFlights(done, 700)
    endRun(done, 'land', 700, 3)
    dueBursts(done, 5000)
    const missed = newStarHud()
    collectStar(missed, { x: 200, y: 300 }, 0, false)
    settleFlights(missed, 600)
    endRun(missed, 'land', 600, 1)
    const frames: [StarHud, number][] = [
      [idle, 9000],
      [idle, 9016],
      [done, 9000],
      [done, 9016],
      [missed, 9000],
      [missed, 9016],
    ]
    const proto = Array.prototype as unknown as Record<string, (...a: unknown[]) => unknown>
    const watched = ['filter', 'map', 'flatMap', 'slice', 'concat'] as const
    const orig = watched.map((m) => proto[m])
    const used: string[] = []
    watched.forEach((m, i) => {
      proto[m] = function (this: unknown, ...a: unknown[]) {
        used.push(m)
        return orig[i].apply(this, a)
      }
    })
    const empties: unknown[] = []
    try {
      for (const [h, t] of frames) {
        empties.push(settleFlights(h, t), dueBursts(h, t))
        filledCount(h)
        burstStart(h)
        slotLook(h, 2, t, false)
        drawStarCounter(g, h, t, false, null)
        drawFlights(g, h, t, null)
        drawMissedStar(g, { x: 120, y: 185 }, 1)
      }
    } finally {
      watched.forEach((m, i) => {
        proto[m] = orig[i]
      })
    }
    expect(used).toEqual([])
    expect(new Set(empties).size, '돌려줄 칸이 없는 프레임은 같은 빈 배열').toBe(1)
    expect(empties[0]).toEqual([])
    const kinds = new Map<string, Set<unknown>>()
    for (const d of dashes) {
      const key = JSON.stringify(d)
      kinds.set(key, (kinds.get(key) ?? new Set()).add(d))
    }
    expect([...kinds.keys()].sort()).toEqual(['[3,2.5]', '[5,4]', '[]'])
    for (const [key, arrays] of kinds) expect(arrays.size, `점선 ${key}는 프레임마다 같은 배열`).toBe(1)
  })
})
