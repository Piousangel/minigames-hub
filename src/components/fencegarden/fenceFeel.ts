/**
 * 꽃담 정원 손맛(카드 768) — 화면 연출의 시간표와 모양만 정한다(순수 함수, React·DOM 없음).
 * 엔진 상태(판·턴·울타리·결과 판정·기록)는 입력 순간 그대로 바뀌고, 여기 값은 그 위에 얹는 그림·소리·결과 시트 시각만 고른다.
 * 그래서 이 파일의 어떤 값도 엔진 함수에 들어가지 않는다 — 연출을 꺼도(움직임 줄이기) 판·점수·저장은 같다.
 */
import { cellSides, type Cell, type EdgeId } from '@/lib/games/fencegarden/engine'
import type { FenceSfx } from '@/lib/sound/useFenceAudio'
import { C, cellCx, cellCy } from './GardenBoard'

/** 연출 시간(ms). 화면 시계만 쓴다 — 엔진에는 시간이 없다. */
export const FEEL = {
  /** 뛰기 전 눌림 */
  squashMs: 50,
  /** 칸 사이 비행: 제자리 160ms ~ 2칸 220ms */
  hopMinMs: 160,
  hopMaxMs: 220,
  /** 착지 찌그러짐 */
  landMs: 130,
  /** 울타리가 자라는 시간 */
  growMs: 200,
  /** 막힌 변으로 끌 때 흔들림 */
  bumpMs: 220,
  /** 마지막 울타리 뒤 물결이 시작될 때까지(울타리가 반쯤 선 뒤) */
  waveStartMs: 110,
  /** 물결이 한 칸 번질 때마다 */
  waveStepMs: 30,
  /** 성공 결과 시트: 물결·꽃·말랑 점프·꽃잎을 본 뒤 */
  winSheetMs: 1150,
  /** 실패 결과 시트: 새는 길·모자란 변·시무룩한 말랑을 본 뒤 */
  loseSheetMs: 1000,
  /** 실패 연출 시작(울타리가 다 선 뒤) */
  loseStartMs: 180,
} as const

export type FinaleKind = 'win' | 'lose'

/** 결과 시트까지 기다릴 시간. 움직임 줄이기면 0(바로 결과 — 연출이 없으니 기다릴 것도 없다). */
export function sheetDelayMs(kind: FinaleKind, reduced: boolean): number {
  if (reduced) return 0
  return kind === 'win' ? FEEL.winSheetMs : FEEL.loseSheetMs
}

/**
 * 결과 시트 예약. 0ms면 바로 부른다(같은 렌더 묶음 안에서 보이게). 돌려준 함수로 취소한다 —
 * 지연 중 Restart·Undo·판 고르기·모드 전환으로 판이 바뀌면 부르는 쪽 effect 정리가 이걸 부른다.
 */
export function scheduleSheet(onShow: () => void, ms: number): () => void {
  if (ms <= 0) {
    onShow()
    return () => {}
  }
  const id = setTimeout(onShow, ms)
  return () => clearTimeout(id)
}

/** 뛰기 모양: 도착 칸 기준 출발 칸까지의 거리(판 좌표), 뜨는 높이, 비행 시간. 제자리(0칸)는 작게 한 번 뛴다. */
export type HopMotion = { dx: number; dy: number; lift: number; flightMs: number }

export function hopMotion(from: Cell, to: Cell): HopMotion {
  const dx = cellCx(from) - cellCx(to)
  const dy = cellCy(from) - cellCy(to)
  const cells = Math.min(2, Math.hypot(dx, dy) / C)
  return {
    dx,
    dy,
    lift: Math.round(12 + 9 * cells),
    flightMs: Math.round(FEEL.hopMinMs + ((FEEL.hopMaxMs - FEEL.hopMinMs) * cells) / 2),
  }
}

/**
 * 성공 물결: 말랑이 칸에서 울타리를 넘지 않고 번지는 순서(BFS 걸음 수). 결과는 말랑이 영역 전체 = 엔진 regions()의 같은 영역.
 * 칸마다 지연 = waveStartMs + 걸음 × waveStepMs.
 */
export function bloomWave(n: number, fences: ReadonlySet<EdgeId>, from: Cell): Map<Cell, number> {
  const step = new Map<Cell, number>([[from, 0]])
  const queue: Cell[] = [from]
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i]
    const r = Math.floor(c / n)
    const col = c % n
    const near: (Cell | null)[] = [r > 0 ? c - n : null, col < n - 1 ? c + 1 : null, r < n - 1 ? c + n : null, col > 0 ? c - 1 : null]
    cellSides(n, c).forEach((e, k) => {
      const d = near[k]
      if (e === null || d === null || fences.has(e) || step.has(d)) return
      step.set(d, step.get(c)! + 1)
      queue.push(d)
    })
  }
  return step
}

export const waveDelay = (step: number) => FEEL.waveStartMs + step * FEEL.waveStepMs

/** 물결 끝(가장 먼 칸이 칠해진 뒤) — 말랑 점프·차임·꽃잎이 이때 시작한다. */
export function waveEndMs(wave: ReadonlyMap<Cell, number>): number {
  let max = 0
  for (const s of wave.values()) max = Math.max(max, s)
  return waveDelay(max) + 120
}

export type Cue = { at: number; sfx: FenceSfx; step?: number; buzz?: number | number[] }

/**
 * 판이 끝난 순간부터의 소리·진동 시간표. 움직임 줄이기는 시간을 0으로 모은다(소리는 정보라 그대로 — 차임·실패음).
 * 꽃이 핀다(bloom)는 물결이 그 꽃 칸에 닿는 시각, 꽃마다 음이 한 단계씩 오른다.
 */
export function finaleCues(kind: FinaleKind, o: { wave?: ReadonlyMap<Cell, number>; flowers?: readonly Cell[]; fewest?: boolean; reduced: boolean }): Cue[] {
  if (kind === 'lose') return o.reduced ? [{ at: 0, sfx: 'lose', buzz: 30 }] : [{ at: FEEL.loseStartMs, sfx: 'lose', buzz: 30 }]
  if (o.reduced) {
    const out: Cue[] = [{ at: 0, sfx: 'win', buzz: [20, 60, 30] }]
    if (o.fewest) out.push({ at: 0, sfx: 'fewest' })
    return out
  }
  const wave = o.wave ?? new Map<Cell, number>()
  const blooms = (o.flowers ?? [])
    .filter((f) => wave.has(f))
    .map((f) => waveDelay(wave.get(f)!) + 40)
    .sort((a, b) => a - b)
  const out: Cue[] = blooms.map((at, i) => ({ at, sfx: 'bloom' as const, step: i }))
  const end = waveEndMs(wave)
  out.push({ at: end, sfx: 'win', buzz: [20, 60, 30] })
  if (o.fewest) out.push({ at: end + 260, sfx: 'fewest', buzz: [15, 40, 15] })
  return out
}

/** 시간표를 setTimeout으로 건다. at 0은 바로. 돌려준 함수로 남은 것을 모두 취소한다. */
export function runCues(cues: readonly Cue[], fire: (c: Cue) => void): () => void {
  const ids: ReturnType<typeof setTimeout>[] = []
  for (const c of cues) {
    if (c.at <= 0) fire(c)
    else ids.push(setTimeout(() => fire(c), c.at))
  }
  return () => ids.forEach((id) => clearTimeout(id))
}

/** 결정적 난수(판마다 같은 꽃잎) — Math.random을 쓰지 않아 캡처·테스트가 매번 같다. */
function lcg(seed: number) {
  let s = (seed * 2654435761) >>> 0 || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

export type Petal = { x: number; y0: number; fall: number; drift: number; rot: number; delay: number; dur: number; color: string; r: number }
const PETAL_COLORS = ['#ffc6e0', '#ff9d7a', '#fff3dc', '#ffc933', '#ffb3c7'] as const

/** 성공 꽃잎: 판 위쪽에서 떨어진다(판 좌표 0..size). count장, seed로 정해진다. */
export function petalRain(count: number, seed: number, size: number): Petal[] {
  const rnd = lcg(seed)
  return Array.from({ length: count }, (_, i) => {
    const x = 20 + rnd() * (size - 40)
    return {
      x,
      y0: -10 - rnd() * 30,
      fall: size * (0.55 + rnd() * 0.4),
      drift: (rnd() - 0.5) * 70,
      rot: Math.round((rnd() - 0.5) * 540),
      delay: Math.round(i * 35 + rnd() * 60),
      dur: Math.round(900 + rnd() * 500),
      color: PETAL_COLORS[i % PETAL_COLORS.length],
      r: 4 + rnd() * 2.5,
    }
  })
}

export type Puff = { x: number; y: number; dx: number; dy: number; r: number; delay: number }

/** 울타리 흙먼지: 변 양끝(말뚝이 박히는 곳)과 가운데에서 바깥으로 퍼진다. 판 좌표, 결정적. */
export function dustPuffs(seg: { x1: number; y1: number; x2: number; y2: number }): Puff[] {
  const horiz = seg.y1 === seg.y2
  const out: Puff[] = []
  const at: [number, number, number][] = [
    [seg.x1, seg.y1, -1],
    [(seg.x1 + seg.x2) / 2, (seg.y1 + seg.y2) / 2, 0],
    [seg.x2, seg.y2, 1],
  ]
  at.forEach(([x, y, end], i) => {
    for (const side of [-1, 1]) {
      // 변에 수직으로 퍼지고, 끝 말뚝은 바깥쪽으로 조금 더
      const along = end * 10
      const across = side * (i === 1 ? 14 : 10)
      out.push({ x, y, dx: horiz ? along : across, dy: horiz ? across : along, r: i === 1 ? 4 : 5, delay: 40 + i * 30 })
    }
  })
  return out
}
