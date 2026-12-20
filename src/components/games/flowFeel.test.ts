import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type Cell, type FlowState, LEVELS, LEVEL_COUNT, createLevel, extendPath, filledCount, startPath, totalCells } from '@/lib/games/flow/engine'
import { FLOW_PALETTE, GARDEN_BOARD, PIPE_COLOR_NAMES } from './flowArt'
import {
  BLOCK_VIBRATE_MS,
  FILL_NUDGE_HINT,
  GLOW_SPAN_MS,
  GLOW_STEP_MS,
  LINK_VIBRATE_MS,
  RESULT_DELAY_MS,
  RESULT_DELAY_REDUCED_MS,
  RIPPLE_AT_MS,
  RIPPLE_STEP_MS,
  TICK_SCALE,
  WIN_VIBRATE_MS,
  blockBounceOffset,
  blockerColorAt,
  celebrationEndMs,
  emptyCells,
  glowOrder,
  glowStarts,
  linkPitch,
  needsFillNudge,
  resultDelay,
  rippleDelays,
  scheduleResult,
  tickPitch,
  vibratePulse,
} from './flowFeel'

// 카드 779 Flow 1차 — 화면 연출의 순수 부분: 결과 창 지연·취소, 판 위 연출 시각, 덜 채움 안내 조건, 소리 음높이, 엔진과의 분리.

/** 엔진 연산만으로 한 줄씩 그린다(테스트용 — 화면 입력과 무관). */
function draw(s: FlowState, color: string, cells: Cell[]): FlowState {
  let n = startPath(s, color, cells[0])
  for (const c of cells.slice(1)) n = extendPath(n, color, c)
  return n
}

/** 줄마다 빈 칸만 지나는 가장 짧은 길(BFS)로 잇는다 — '다 이었지만 덜 채움' 상태. 못 이으면 null. */
function linkShortest(level: number): FlowState | null {
  let s = createLevel(level)
  for (const p of s.pairs) {
    const key = (c: Cell) => c[0] * s.size + c[1]
    const prev = new Map<number, Cell | null>([[key(p.a), null]])
    const q: Cell[] = [p.a]
    while (q.length) {
      const cur = q.shift()!
      if (cur[0] === p.b[0] && cur[1] === p.b[1]) break
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const n: Cell = [cur[0] + dr, cur[1] + dc]
        if (n[0] < 0 || n[1] < 0 || n[0] >= s.size || n[1] >= s.size || prev.has(key(n))) continue
        const isGoal = n[0] === p.b[0] && n[1] === p.b[1]
        if (!isGoal && (s.owner[key(n)] !== null || s.pairs.some((o) => key(o.a) === key(n) || key(o.b) === key(n)))) continue
        prev.set(key(n), cur)
        q.push(n)
      }
    }
    if (!prev.has(key(p.b))) return null
    const cells: Cell[] = []
    for (let c: Cell | null = p.b; c; c = prev.get(key(c)) ?? null) cells.unshift(c)
    s = draw(s, p.color, cells)
  }
  return s
}

// 레벨 1(5×5): cyan (3,0)-(1,1) · magenta (4,4)-(0,4) · lime (3,2)-(2,3) · amber (3,1)-(4,0)
const L1_FULL: Record<string, Cell[]> = {
  cyan: [[3, 0], [2, 0], [2, 1], [2, 2], [1, 2], [1, 3], [0, 3], [0, 2], [0, 1], [0, 0], [1, 0], [1, 1]],
  magenta: [[4, 4], [3, 4], [2, 4], [1, 4], [0, 4]],
  lime: [[3, 2], [4, 2], [4, 3], [3, 3], [2, 3]],
  amber: [[3, 1], [4, 1], [4, 0]],
}
const L1_SHORT: Record<string, Cell[]> = {
  cyan: [[3, 0], [2, 0], [1, 0], [1, 1]],
  magenta: [[4, 4], [3, 4], [2, 4], [1, 4], [0, 4]],
  lime: [[3, 2], [2, 2], [2, 3]],
  amber: [[3, 1], [4, 1], [4, 0]],
}
const drawAll = (paths: Record<string, Cell[]>, upTo = Infinity) => {
  let s = createLevel(0)
  Object.entries(paths)
    .slice(0, upTo)
    .forEach(([color, cells]) => (s = draw(s, color, cells)))
  return s
}

function deepFreeze<T>(o: T): T {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o)
    for (const v of Object.values(o as object)) deepFreeze(v)
  }
  return o
}

afterEach(() => {
  vi.useRealTimers()
})

describe('결과 창 지연·취소 (D1)', () => {
  it(`움직임 있음 ${RESULT_DELAY_MS}ms(≥ 1000) · 움직임 줄이기 ${RESULT_DELAY_REDUCED_MS}ms(≤ 300)`, () => {
    expect(resultDelay(false)).toBe(RESULT_DELAY_MS)
    expect(RESULT_DELAY_MS).toBeGreaterThanOrEqual(1000)
    expect(RESULT_DELAY_MS).toBeLessThanOrEqual(1400)
    expect(resultDelay(true)).toBe(RESULT_DELAY_REDUCED_MS)
    expect(RESULT_DELAY_REDUCED_MS).toBeLessThanOrEqual(300)
  })

  it('예약은 지연 전엔 부르지 않고, 취소하면 끝까지 부르지 않는다', () => {
    vi.useFakeTimers()
    const show = vi.fn()
    scheduleResult(show, RESULT_DELAY_MS)
    vi.advanceTimersByTime(RESULT_DELAY_MS - 1)
    expect(show).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(show).toHaveBeenCalledTimes(1)

    const late = vi.fn()
    const cancel = scheduleResult(late, RESULT_DELAY_MS)
    vi.advanceTimersByTime(400)
    cancel()
    vi.advanceTimersByTime(5000)
    expect(late).not.toHaveBeenCalled()
  })

  it('판 위 연출은 26레벨 전부·어느 칸에서 끝나도 결과 창보다 먼저 끝난다(상자가 움직이는 판을 덮지 않게)', () => {
    for (let i = 0; i < LEVEL_COUNT; i++) {
      const { size, pairs } = LEVELS[i]
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) expect(celebrationEndMs(size, [r, c], pairs.length), `L${i + 1} (${r},${c})`).toBeLessThan(RESULT_DELAY_MS)
      }
    }
  })
})

describe('판 위 연출 시각 (D1)', () => {
  it('줄 빛은 방금 이은 줄부터, 나머지는 레벨 색 순서', () => {
    expect(glowOrder(['cyan', 'magenta', 'lime', 'amber'], 'lime')).toEqual(['lime', 'cyan', 'magenta', 'amber'])
    expect(glowOrder(['cyan', 'magenta'], null)).toEqual(['cyan', 'magenta'])
    expect(glowOrder(['cyan', 'magenta'], 'red')).toEqual(['cyan', 'magenta'])
  })

  it(`줄 빛 출발은 ${GLOW_STEP_MS}ms 이하 간격, 마지막 줄도 ${GLOW_SPAN_MS}ms 안`, () => {
    expect(glowStarts(1)).toEqual([0])
    for (let n = 2; n <= 8; n++) {
      const s = glowStarts(n)
      expect(s[0]).toBe(0)
      expect(s[n - 1]).toBeLessThanOrEqual(GLOW_SPAN_MS)
      for (let i = 1; i < n; i++) expect(s[i] - s[i - 1]).toBeLessThanOrEqual(GLOW_STEP_MS + 1)
    }
  })

  it('물결은 마지막 칸에서 맨해튼 거리만큼 늦게 번진다', () => {
    const d = rippleDelays(5, [4, 4])
    expect(d).toHaveLength(25)
    expect(d[24]).toBe(RIPPLE_AT_MS)
    expect(d[0]).toBe(RIPPLE_AT_MS + 8 * RIPPLE_STEP_MS)
    expect(d[23]).toBe(RIPPLE_AT_MS + RIPPLE_STEP_MS)
  })
})

describe('다 이었는데 덜 채움 안내 조건 (D2)', () => {
  it('레벨 1: 4쌍 다 잇고 60% → 안내, 빈 칸 10개(끝점 제외)', () => {
    const s = drawAll(L1_SHORT)
    expect(filledCount(s)).toBe(15)
    expect(needsFillNudge(s)).toBe(true)
    const empty = emptyCells(s)
    expect(empty).toHaveLength(totalCells(s) - filledCount(s))
    expect(empty).toContainEqual([0, 0])
    expect(empty).not.toContainEqual([1, 1]) // 끝점
  })

  it('아직 다 잇지 않음·빈 판·다 풀었음 → 안내 없음', () => {
    expect(needsFillNudge(createLevel(0))).toBe(false)
    expect(needsFillNudge(drawAll(L1_SHORT, 3))).toBe(false)
    const won = drawAll(L1_FULL)
    expect(won.status).toBe('won')
    expect(needsFillNudge(won)).toBe(false)
    expect(emptyCells(won)).toEqual([])
  })

  it('문구는 영어 UI 톤 그대로', () => {
    expect(FILL_NUDGE_HINT).toBe('All pairs linked — fill the empty squares too.')
  })
})

describe('선 긋기 소리 (D3)', () => {
  it('칸 tick: 색마다 다른 음(8색 모두 다름), 줄이 길어지면 조금 오르고 12칸에서 멈춘다', () => {
    const base = TICK_SCALE.map((_, i) => tickPitch(i, 1))
    expect(new Set(base).size).toBe(8)
    expect(tickPitch(0, 1)).toBe(1)
    expect(tickPitch(2, 5)).toBeGreaterThan(tickPitch(2, 4))
    expect(tickPitch(2, 13)).toBe(tickPitch(2, 40))
    expect(tickPitch(2, 40)).toBeLessThan(TICK_SCALE[2] * 1.2)
    expect(tickPitch(8, 1)).toBe(tickPitch(0, 1)) // 9번째 색은 처음부터 다시
  })

  it('한 줄 이을 때 match는 이은 줄 수만큼 오른다(1줄 = 예전 음 그대로)', () => {
    expect(linkPitch(1)).toBe(1)
    for (let k = 2; k <= 8; k++) expect(linkPitch(k)).toBeGreaterThan(linkPitch(k - 1))
    expect(linkPitch(20)).toBe(linkPitch(8))
  })
})

describe('연출과 엔진의 분리', () => {
  it('26레벨: 연출 함수는 얼린 엔진 상태를 읽기만 한다(바꾸면 던진다) — 전후 같음', () => {
    let linked = 0
    for (let i = 0; i < LEVEL_COUNT; i++) {
      const states = [createLevel(i), linkShortest(i)].filter((s): s is FlowState => s !== null)
      if (states.length === 2) linked++
      for (const s of states) {
        const before = JSON.stringify(s)
        deepFreeze(s)
        needsFillNudge(s)
        emptyCells(s)
        glowOrder(
          s.pairs.map((p) => p.color),
          s.pairs[0].color,
        )
        celebrationEndMs(s.size, [s.size - 1, s.size - 1], s.pairs.length)
        rippleDelays(s.size, [0, 0])
        expect(JSON.stringify(s), `L${i + 1}`).toBe(before)
      }
    }
    expect(linked).toBeGreaterThan(10) // 가장 짧은 길로 이어지는 레벨이 충분히 있다
  })

  it('연출·그림 파일은 저장·엔진 변경 연산을 부르지 않는다', () => {
    for (const f of ['flowFeel.ts', 'FlowFx.tsx', 'flowArt.tsx']) {
      const src = readFileSync(join(__dirname, f), 'utf8')
      expect(src, f).not.toMatch(/localStorage|sessionStorage|storageKey|recordResult/)
      expect(src, f).not.toMatch(/\b(startPath|extendPath|clearPath|clearAll|createLevel)\(/)
    }
  })
})

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16)]
}
function relLum(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: string, b: string): number {
  const l1 = relLum(a)
  const l2 = relLum(b)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

describe('막힘 판별·머리 튕김·진동 (D3)', () => {
  it('막힌 칸을 차지한 다른 끝점·파이프 색을 정확히 찾고, 자기 색·빈 칸은 null', () => {
    let s = createLevel(0)
    // cyan (3,0) 옆 (3,1)은 amber 끝점, (2,0)은 빈 칸
    expect(blockerColorAt(s, [3, 1], 'cyan')).toBe('amber')
    expect(blockerColorAt(s, [2, 0], 'cyan')).toBeNull()
    expect(blockerColorAt(s, [3, 0], 'cyan')).toBeNull()
    // lime 파이프를 (3,2)->(2,2)로 그은 뒤 cyan이 (2,2)로 진입하면 blocker는 lime
    s = draw(s, 'lime', [[3, 2], [2, 2]])
    expect(blockerColorAt(s, [2, 2], 'cyan')).toBe('lime')
    expect(blockerColorAt(s, [2, 2], 'lime')).toBeNull()
  })

  it('머리 튕김 변위는 인접한 4방향만, 비인접은 [0, 0]', () => {
    expect(blockBounceOffset([2, 2], [2, 3], 22)).toEqual([22, 0])
    expect(blockBounceOffset([2, 2], [2, 1], 22)).toEqual([-22, 0])
    expect(blockBounceOffset([2, 2], [3, 2], 22)).toEqual([0, 22])
    expect(blockBounceOffset([2, 2], [1, 2], 22)).toEqual([0, -22])
    expect(blockBounceOffset([2, 2], [4, 2], 22)).toEqual([0, 0])
  })

  it('진동: 짧게 한 번, 음소거이거나 미지원·예외 시 안전하게 무시', () => {
    expect(LINK_VIBRATE_MS).toBeGreaterThan(0)
    expect(LINK_VIBRATE_MS).toBeLessThanOrEqual(25)
    expect(BLOCK_VIBRATE_MS).toBeGreaterThan(0)
    expect(WIN_VIBRATE_MS).toBeGreaterThan(0)
    const vib = vi.fn(() => true)
    const orig = Object.getOwnPropertyDescriptor(globalThis.navigator, 'vibrate')
    Object.defineProperty(globalThis.navigator, 'vibrate', { value: vib, configurable: true, writable: true })
    try {
      vibratePulse(LINK_VIBRATE_MS, false)
      expect(vib).toHaveBeenCalledWith(LINK_VIBRATE_MS)
      vib.mockClear()
      vibratePulse(LINK_VIBRATE_MS, true)
      expect(vib).not.toHaveBeenCalled()
      vib.mockImplementationOnce(() => {
        throw new Error('blocked')
      })
      expect(() => vibratePulse(10, false)).not.toThrow()
    } finally {
      if (orig) Object.defineProperty(globalThis.navigator, 'vibrate', orig)
      else delete (globalThis.navigator as { vibrate?: unknown }).vibrate
    }
  })
})

describe('정원 톤 7색 팔레트·대비 (D6)', () => {
  it('26레벨의 모든 색 이름·순서가 팔레트에 그대로 있고, 흙 두 톤 대비 ≥ 3.5:1 + 서로 뚜렷이 구분된다', () => {
    const levelColors = new Set<string>()
    for (const lv of LEVELS) for (const p of lv.pairs) levelColors.add(p.color)
    expect([...levelColors]).toEqual([...PIPE_COLOR_NAMES])

    for (const name of PIPE_COLOR_NAMES) {
      const pal = FLOW_PALETTE[name]
      expect(pal, name).toBeDefined()
      expect(contrast(pal.fill, GARDEN_BOARD.cellLight), `${name} on cellLight`).toBeGreaterThanOrEqual(3.5)
      expect(contrast(pal.fill, GARDEN_BOARD.cellDark), `${name} on cellDark`).toBeGreaterThanOrEqual(3.5)
      expect(contrast(pal.edge, GARDEN_BOARD.cellLight), `${name} edge on cellLight`).toBeGreaterThanOrEqual(5)
    }

    // 7색 쌍끼리 RGB 유클리드 거리 ≥ 65(서로 명확히 구분)
    for (let i = 0; i < PIPE_COLOR_NAMES.length; i++) {
      for (let j = i + 1; j < PIPE_COLOR_NAMES.length; j++) {
        const a = hexToRgb(FLOW_PALETTE[PIPE_COLOR_NAMES[i]].fill)
        const b = hexToRgb(FLOW_PALETTE[PIPE_COLOR_NAMES[j]].fill)
        const dist = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
        expect(dist, `${PIPE_COLOR_NAMES[i]} vs ${PIPE_COLOR_NAMES[j]}`).toBeGreaterThanOrEqual(65)
      }
    }
  })
})
