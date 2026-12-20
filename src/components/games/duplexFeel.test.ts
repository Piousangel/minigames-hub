import { describe, expect, it } from 'vitest'
import { DELTAS, MIRROR, levelCount, loadLevel, step, type Direction, type MirrorMode } from '@/lib/games/duplex/engine'
import {
  BLOOM_AT_MS,
  BUMP_REACH,
  FEEL_MS,
  GLIDE_MAX_MS,
  GLIDE_MS,
  PETALS_AT_MS,
  REFLECT,
  RESULT_DELAY_MS,
  RIPPLE_GAP_MS,
  SECOND_BLOOM_MS,
  petalBits,
  cellTransform,
  echoDirOf,
  echoFacing,
  facingAfter,
  glideMs,
  moveFeel,
  pondAxis,
  reflectCss,
  reflectVec,
  sproutCount,
  tokenFeel,
} from './duplexFeel'
import { FLOOR, FLOOR_ALT, HEDGE, HEDGE_EDGE, HOG, ICE, INK, POT, SEED } from './duplexArt'

// 카드 826 2차(거울 연못 정원) — 화면 전용 순수 함수와 색. 엔진은 읽기만 한다.

const lum = (h: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
/** 토큰·화분·꽃씨가 설 수 있는 바닥 전부(흙길 두 톤 + 얼음) */
const GROUNDS = [FLOOR, FLOOR_ALT, ICE]
const DIRS: Direction[] = ['up', 'down', 'left', 'right']
const MODES: MirrorMode[] = ['horizontal', 'vertical', 'point', 'diagonal', 'antidiagonal']

describe('Duplex 2차 대비(판 요소 ≥3:1)', () => {
  it('생울타리(벽)는 흙길·얼음 어디와도 3:1 이상 — 예전 벽 칸 white/10 대 바닥 white/3은 1.25', () => {
    for (const g of GROUNDS) {
      expect(ratio(HEDGE, g), `hedge/${g}`).toBeGreaterThanOrEqual(3)
      expect(ratio(HEDGE_EDGE, g), `hedge edge/${g}`).toBeGreaterThanOrEqual(3)
    }
    expect(Math.min(...GROUNDS.map((g) => ratio(HEDGE, g)))).toBeCloseTo(4.71, 1)
    // 예전(밤 판 #2e2342 위 흰 10% 벽 ≈ #433858, 흰 3% 바닥 ≈ #342a48)
    expect(ratio('#433858', '#342a48')).toBeLessThan(1.3)
  })

  it('두 고슴도치 가시·윤곽, 두 화분 몸, 두 꽃씨, 한쪽 문 화살표 모두 3:1 이상', () => {
    for (const g of GROUNDS) {
      for (const who of ['you', 'echo'] as const) {
        expect(ratio(HOG[who].spine, g), `${who} spine/${g}`).toBeGreaterThanOrEqual(3)
        expect(ratio(HOG[who].edge, g), `${who} edge/${g}`).toBeGreaterThanOrEqual(3)
        expect(ratio(POT[who].body, g), `${who} pot/${g}`).toBeGreaterThanOrEqual(3)
        expect(ratio(POT[who].edge, g), `${who} pot edge/${g}`).toBeGreaterThanOrEqual(3)
        expect(ratio(SEED[who].body, g), `${who} seed/${g}`).toBeGreaterThanOrEqual(3)
      }
      expect(ratio(INK, g), `gate/${g}`).toBeGreaterThanOrEqual(3)
    }
    // 가장 낮은 것은 You 화분 대 어두운 흙길
    expect(ratio(POT.you.body, FLOOR_ALT)).toBeCloseTo(3.69, 1)
  })

  it('두 토큰은 색으로도 갈린다(갈색 대 물빛) — 같은 모양이라도 한눈에 누가 누군지', () => {
    const hue = (h: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      const mx = Math.max(r, g, b)
      const d = mx - Math.min(r, g, b)
      const raw = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
      return (raw * 60 + 360) % 360
    }
    const gap = Math.abs(hue(HOG.you.spine) - hue(HOG.echo.spine))
    expect(Math.min(gap, 360 - gap)).toBeGreaterThan(120)
  })
})

describe('Duplex 2차 거울 그림 = 엔진 규칙', () => {
  it('Echo 그림 행렬로 방향 벡터를 비추면 엔진 MIRROR와 같다(다섯 축 × 네 방향)', () => {
    for (const mode of MODES) {
      for (const d of DIRS) {
        const [x, y] = reflectVec(mode, DELTAS[d].col, DELTAS[d].row)
        const e = DELTAS[MIRROR[mode][d]]
        expect([x + 0, y + 0], `${mode} ${d}`).toEqual([e.col, e.row])
        expect(echoDirOf(mode, d)).toBe(MIRROR[mode][d])
      }
      const [a, b, c, dd] = REFLECT[mode]
      expect(reflectCss(mode)).toBe(`matrix(${a},${b},${c},${dd},0,0)`)
      // 거울은 두 번 비추면 제자리(대합)
      const twice = DIRS.map((d) => reflectVec(mode, ...reflectVec(mode, DELTAS[d].col, DELTAS[d].row)))
      expect(twice.map(([p, q]) => [p + 0, q + 0])).toEqual(DIRS.map((d) => [DELTAS[d].col, DELTAS[d].row]))
    }
  })

  it('연못 수면 선: 가로 거울 = 세로 선, 세로 거울 = 가로 선, 점 = 가운데, 대각 = 모서리에서 모서리', () => {
    expect(pondAxis('horizontal', 7, 3)).toEqual({ kind: 'line', x1: 3.5, y1: 0, x2: 3.5, y2: 3 })
    expect(pondAxis('vertical', 5, 6)).toEqual({ kind: 'line', x1: 0, y1: 3, x2: 5, y2: 3 })
    expect(pondAxis('point', 5, 5)).toEqual({ kind: 'point', cx: 2.5, cy: 2.5 })
    expect(pondAxis('diagonal', 4, 4)).toEqual({ kind: 'line', x1: 0, y1: 0, x2: 4, y2: 4 })
    expect(pondAxis('antidiagonal', 5, 5)).toEqual({ kind: 'line', x1: 5, y1: 0, x2: 0, y2: 5 })
  })

  it('보는 쪽: 좌우로 누르면 그쪽, 위아래는 그대로 · 화분에 앉은 Echo는 거울을 따른 좌우만', () => {
    expect(facingAfter(1, 'left')).toBe(-1)
    expect(facingAfter(-1, 'right')).toBe(1)
    expect(facingAfter(-1, 'up')).toBe(-1)
    expect(facingAfter(1, 'down')).toBe(1)
    expect(echoFacing('horizontal', 1)).toBe(-1)
    expect(echoFacing('vertical', 1)).toBe(1)
    expect(echoFacing('point', -1)).toBe(1)
    // 대각: 오른쪽 → 아래(좌우 아님) → You와 같은 쪽
    expect(echoFacing('diagonal', -1)).toBe(-1)
    expect(echoFacing('antidiagonal', 1)).toBe(1)
  })
})

describe('Duplex 2차 미끄러짐·막힘·꽃씨·화분(엔진 결과를 읽기만)', () => {
  it('미끄러짐 시간: 한 칸 GLIDE_MS, 얼음 칸마다 늘고 상한, 제자리 0 · 칸 자리 transform', () => {
    expect(glideMs(0)).toBe(0)
    expect(glideMs(1)).toBe(GLIDE_MS)
    expect(glideMs(2)).toBeGreaterThan(GLIDE_MS)
    expect(glideMs(40)).toBe(GLIDE_MAX_MS)
    // 연타 간격(사람 손 ≈ 80~120ms)보다 길어도 상태는 즉시 반영되므로 문제없다 — 다만 한 칸은 결과 창 지연보다 훨씬 짧다
    expect(GLIDE_MS).toBeGreaterThanOrEqual(100)
    expect(GLIDE_MAX_MS).toBeLessThan(RESULT_DELAY_MS / 2)
    expect(cellTransform({ row: 2, col: 3 })).toBe('translate(300%, 200%)')
  })

  it('L1 위로: 둘 다 생울타리에 막힘 — 막은 칸·방향, 엔진은 같은 참조(수 그대로)', () => {
    const s = loadLevel(0)
    const next = step(s, 'up')
    expect(next).toBe(s)
    const f = moveFeel(s, next, 'up', 1)
    expect(f.you).toEqual({ kind: 'bump', dir: 'up', at: s.you, into: { row: 0, col: 1 }, blocker: 'wall' })
    expect(f.echo).toMatchObject({ kind: 'bump', dir: 'up', into: { row: 0, col: 5 }, blocker: 'wall' })
    expect(f.won).toBe(false)
    expect(f.arrived).toEqual({ you: false, echo: false })
  })

  it('L1 오른쪽: 둘 다 한 칸 미끄러져 제 화분에 앉고 풀림', () => {
    const s = loadLevel(0)
    const next = step(s, 'right')
    const f = moveFeel(s, next, 'right', 7)
    expect(f.seq).toBe(7)
    expect(f.you).toEqual({ kind: 'move', dir: 'right', from: s.you, to: next.you, cells: 1, ms: GLIDE_MS })
    expect(f.echo).toMatchObject({ kind: 'move', dir: 'left', to: next.echo, cells: 1 })
    expect(f.arrived).toEqual({ you: true, echo: true })
    expect(f.won).toBe(true)
  })

  it('L9(얼음): 아래 한 번에 두 칸 이상 미끄러져 시간이 길다', () => {
    const s = loadLevel(8)
    const next = step(s, 'down')
    const f = moveFeel(s, next, 'down', 1)
    expect(f.you.kind).toBe('move')
    if (f.you.kind === 'move') {
      expect(f.you.cells).toBeGreaterThan(1)
      expect(f.you.ms).toBe(glideMs(f.you.cells))
      expect(f.you.to).toEqual(next.you)
    }
    expect(f.won).toBe(true)
  })

  it('L5 오른쪽: You만 꽃씨 한 알(Echo는 You 꽃씨를 못 줍는다) · 새싹 = 주운 수(최대 3)', () => {
    const s = loadLevel(4)
    const next = step(s, 'right')
    const f = moveFeel(s, next, 'right', 1)
    expect(f.seeds.you).toEqual([{ row: 1, col: 2 }])
    expect(f.seeds.echo).toEqual([])
    expect(next.youPellets.size).toBe(s.youPellets.size - 1)
    expect(sproutCount(s.youPellets.size, next.youPellets.size)).toBe(1)
    expect(sproutCount(5, 0)).toBe(3)
    expect(sproutCount(0, 0)).toBe(0)
  })

  it('L14(대각) 위로: You는 막히고(톡) Echo만 제 화분에 도착 — 안 끝난 판', () => {
    const s = loadLevel(13)
    const next = step(s, 'up')
    const f = moveFeel(s, next, 'up', 1)
    expect(f.you.kind).toBe('bump')
    expect(f.echo).toMatchObject({ kind: 'move', dir: 'left' })
    expect(f.arrived).toEqual({ you: false, echo: true })
    expect(f.won).toBe(false)
  })

  it('판 밖(가장자리)으로 막히면 edge — 막은 칸에 울타리 흔들림을 그리지 않는다', () => {
    const s = { ...loadLevel(0), walls: loadLevel(0).walls.map((r) => r.map(() => false)) }
    const f = tokenFeel(s, { row: 0, col: 0 }, 'up')
    expect(f).toMatchObject({ kind: 'bump', blocker: 'edge', into: { row: -1, col: 0 } })
  })

  it('17레벨 × 네 방향: 미끄러짐 도착 칸 = 엔진이 옮긴 칸, 막힘 = 엔진이 그대로 둔 칸', () => {
    expect(levelCount).toBe(17)
    for (let i = 0; i < levelCount; i++) {
      const s = loadLevel(i)
      for (const d of DIRS) {
        const next = step(s, d)
        const f = moveFeel(s, next, d, 1)
        for (const who of ['you', 'echo'] as const) {
          const t = f[who]
          if (t.kind === 'move') expect(t.to, `L${i + 1} ${d} ${who}`).toEqual(next[who])
          else expect(next[who], `L${i + 1} ${d} ${who}`).toEqual(s[who])
        }
      }
    }
  })
})

describe('Duplex 2차 판 위 보상 순서', () => {
  it('꽃(150ms)·꽃잎·물결(400ms) 모두 결과 창(1000ms) 전에 끝난다 · 막힘은 연타 간격 안에 끝난다', () => {
    expect(BLOOM_AT_MS + SECOND_BLOOM_MS + FEEL_MS.bloom).toBeLessThanOrEqual(RESULT_DELAY_MS)
    const lastPetal = Math.max(...petalBits().map((p) => p.delay))
    expect(PETALS_AT_MS + lastPetal + FEEL_MS.petals).toBeLessThanOrEqual(RESULT_DELAY_MS)
    expect(PETALS_AT_MS + RIPPLE_GAP_MS + FEEL_MS.ripple).toBeLessThanOrEqual(RESULT_DELAY_MS)
    expect(BLOOM_AT_MS).toBeLessThan(PETALS_AT_MS)
    expect(FEEL_MS.bump).toBeLessThanOrEqual(260)
    // 코를 박는 거리: 칸의 12~20%(예전 판 흔들림 6px은 0·80·200ms 캡처가 같았다)
    expect(BUMP_REACH).toBeGreaterThanOrEqual(0.12)
    expect(BUMP_REACH).toBeLessThanOrEqual(0.2)
  })
})
