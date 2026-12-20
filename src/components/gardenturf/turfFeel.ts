/**
 * Garden Turf 손맛(카드 770) — 화면 연출의 시간표와 모양만 정한다(순수 함수, React·DOM·Math.random 없음).
 * 엔진 상태(말·울타리·차례·결과)는 수를 둔 순간 그대로 바뀌고, 여기 값은 그 위에 얹는 그림·소리·결과 머리 시각만 고른다.
 * 이 파일의 어떤 값도 엔진·AI 함수에 들어가지 않는다 — 연출을 꺼도(움직임 줄이기) 판·점수·컴퓨터 수는 같다.
 * 꽃담 정원(카드 768) fenceFeel과 같은 방식이지만 공용으로 올리지 않고 이 게임에 맞춰 둔다(공용화는 다음 단계).
 */
import { PIECE_OWNER, isFlower, step, territory, type Cell, type Player, type Side, type TurfState } from '@/lib/games/gardenturf/engine'
import type { SoundName } from '@/lib/sound/useGameSound'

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
  /** 컴퓨터 수 예고: 고른 말을 먼저 들어 올려 보이는 시간(그 뒤에 뛴다) */
  cueMs: 150,
  /** 울타리가 반쯤 선 뒤 땅 물결이 시작될 때까지 */
  sealLeadMs: 110,
  /** 물결이 한 칸 번질 때마다 */
  waveStepMs: 25,
  /** 칸 하나가 피어나는 시간 */
  cellMs: 320,
  /** 물결이 다 퍼진 뒤 결과 머리까지(이김 = 꽃잎·점프, 짐 = 시듦·시무룩, 비김) */
  winHoldMs: 500,
  loseHoldMs: 450,
  drawHoldMs: 350,
  /** 결과 머리를 이보다 늦게 띄우지 않는다(컴퓨터가 마지막 수를 둔 판도) */
  sheetMaxMs: 1600,
} as const

/** 결과 머리 예약. 0ms면 바로 부른다. 돌려준 함수로 취소한다 — 지연 중 Restart·Menu·언마운트면 부르는 쪽 effect 정리가 부른다. */
export function scheduleSheet(onShow: () => void, ms: number): () => void {
  if (ms <= 0) {
    onShow()
    return () => {}
  }
  const id = setTimeout(onShow, ms)
  return () => clearTimeout(id)
}

/** 뛰기 모양: 도착 칸 기준 출발 칸까지 거리(칸 단위 — 판 좌표는 부르는 쪽이 칸 크기를 곱한다), 뜨는 높이(판 좌표), 비행 시간. */
export type HopMotion = { dx: number; dy: number; lift: number; flightMs: number }

export function hopMotion(n: number, from: Cell, to: Cell): HopMotion {
  const dx = (from % n) - (to % n)
  const dy = Math.floor(from / n) - Math.floor(to / n)
  const cells = Math.min(2, Math.abs(dx) + Math.abs(dy))
  return { dx, dy, lift: Math.round(10 + 8 * cells), flightMs: Math.round(FEEL.hopMinMs + ((FEEL.hopMaxMs - FEEL.hopMinMs) * cells) / 2) }
}

/** 한 수의 시간표(수가 엔진에 들어간 순간 = 0). */
export type MoveTimes = { hopAt: number; landAt: number; fenceAt: number; sealAt: number; doneAt: number }

/**
 * 사람: 말은 칸을 고른 순간 이미 뛰었다 → 울타리 탭이 곧 울타리(0ms).
 * 컴퓨터: 고른 말을 cueMs 들어 올린 뒤 뛰고(웅크림 + 비행), 내려앉는 순간 울타리가 선다.
 * 움직임 줄이기면 모두 0(소리는 정보라 그대로 나되 한꺼번에).
 */
export function moveTimes(n: number, from: Cell, to: Cell, who: 'human' | 'cpu', reduced: boolean): MoveTimes {
  if (reduced) return { hopAt: 0, landAt: 0, fenceAt: 0, sealAt: 0, doneAt: 0 }
  if (who === 'human') return { hopAt: 0, landAt: 0, fenceAt: 0, sealAt: FEEL.sealLeadMs, doneAt: FEEL.growMs }
  const land = FEEL.cueMs + FEEL.squashMs + hopMotion(n, from, to).flightMs
  return { hopAt: FEEL.cueMs, landAt: land, fenceAt: land, sealAt: land + FEEL.sealLeadMs, doneAt: land + FEEL.growMs }
}

/** 칸 → 편(한 편 말만 있는 영역 = 확정된 땅). GardenTurf의 sealedTurf와 같은 값. */
export function sealedOwners(s: TurfState): (Player | null)[] {
  const t = territory(s)
  return Array.from(t.region, (r) => (t.owner[r] === 0 || t.owner[r] === 1 ? (t.owner[r] as Player) : null))
}

/** 땅 물결: seeds 칸에서 울타리를 넘지 않고 allowed 칸으로 번지는 걸음 수(BFS). */
export function spread(s: TurfState, seeds: readonly Cell[], allowed: (c: Cell) => boolean): Map<Cell, number> {
  const out = new Map<Cell, number>()
  const queue: Cell[] = []
  for (const c of seeds) {
    if (!allowed(c) || out.has(c)) continue
    out.set(c, 0)
    queue.push(c)
  }
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i]
    for (let side = 0 as Side; side < 4; side = (side + 1) as Side) {
      const nb = step(s.n, s.fences, c, side)
      if (nb === null || out.has(nb) || !allowed(nb)) continue
      out.set(nb, out.get(c)! + 1)
      queue.push(nb)
    }
  }
  return out
}

const piecesOf = (s: TurfState, p: Player) => s.pieces.filter((_, i) => PIECE_OWNER[i] === p)

/** 이미 확정돼 보이던 땅 칸(한 편 말만 있는 영역). */
export function sealedCells(s: TurfState): Set<Cell> {
  const own = sealedOwners(s)
  return new Set(own.flatMap((p, c) => (p === null ? [] : [c])))
}

/** 이번 수로 새로 확정된 땅: 편마다 칸 → 걸음 수(그 편 말에서 바깥으로)와 그 안의 꽃. 새 땅이 없으면 빈 배열. */
export type Seal = { owner: Player; step: Map<Cell, number>; flowers: Cell[] }

export function newSeals(before: TurfState, after: TurfState): Seal[] {
  const was = sealedOwners(before)
  const now = sealedOwners(after)
  const out: Seal[] = []
  for (const p of [0, 1] as const) {
    const fresh = (c: Cell) => now[c] === p && was[c] !== p
    const wave = spread(after, piecesOf(after, p), fresh)
    if (wave.size === 0) continue
    out.push({ owner: p, step: wave, flowers: [...wave.keys()].filter((c) => isFlower(after.n, c)).sort((a, b) => wave.get(a)! - wave.get(b)! || a - b) })
  }
  return out
}

export const waveDelay = (at: number, step: number) => at + step * FEEL.waveStepMs

/** 새 땅 그림: 칸 → 칠해지는 시각(ms), 얻은 꽃 '+N'(그 편 말 위, 물결이 다 퍼질 때). 꽃 없는 땅은 '+N' 없음. */
export type SealView = { at: Map<Cell, number>; gains: { cell: Cell; n: number; owner: Player; at: number }[] }

/**
 * 판에 걸어 둔 새 땅 연출 한 겹(수 하나 몫). key는 그 수에서 정해져 끝까지 간다 — 바뀌면 '+N'이 다시 마운트돼 처음부터 돈다.
 */
export type SealLayer = SealView & { key: number }

/**
 * 새 땅 연출 겹 쌓기: 직전 수의 겹(컴퓨터가 450ms 뒤 응수하면 내 물결·'+N'이 아직 도는 중)은 남기고 이번 수 겹을 얹는다.
 * 두 수 전 겹은 내린다(그때쯤 물결·'+N'은 끝났고, 내려도 칸은 같은 최종 모습).
 */
export function stackSeals(prev: readonly SealLayer[] | undefined, next: SealLayer): SealLayer[] {
  return [...(prev ?? []).slice(-1), next]
}

export function sealView(seals: readonly Seal[], at: number): SealView {
  const times = new Map<Cell, number>()
  const gains: SealView['gains'] = []
  for (const seal of seals) {
    let seed: Cell | null = null
    for (const [c, k] of seal.step) {
      times.set(c, waveDelay(at, k))
      if (k === 0 && seed === null) seed = c
    }
    if (seal.flowers.length > 0 && seed !== null) gains.push({ cell: seed, n: seal.flowers.length, owner: seal.owner, at: waveDelay(at, waveLast(seal.step)) + 60 })
  }
  return { at: times, gains }
}

export function waveLast(wave: ReadonlyMap<Cell, number>): number {
  let max = 0
  for (const v of wave.values()) max = Math.max(max, v)
  return max
}

/** 판 끝 모양: 사람 쪽에서 본 결과. 컴퓨터전 = 말랑이(사람) 기준, 2인 = 이긴 편 축하(비기면 비김). */
export type Outcome = { kind: 'win' | 'lose' | 'draw'; /** 땅이 꽃으로 피는 편 */ bloom: Player | null; /** 땅이 시드는 편 */ wilt: Player | null }

export function outcomeOf(cpu: boolean, winner: Player | null): Outcome {
  if (winner === null) return { kind: 'draw', bloom: null, wilt: null }
  if (cpu) return winner === 0 ? { kind: 'win', bloom: 0, wilt: null } : { kind: 'lose', bloom: null, wilt: 0 }
  return { kind: 'win', bloom: winner, wilt: null }
}

/**
 * 판 끝 연출 계획. at = 마지막 수의 물결 시작(그 수의 sealAt), wave = 두 편 땅 전부(각 편 말에서 번짐),
 * prior = 마지막 수 전에 이미 확정돼 보이던 땅(다시 지웠다 칠하지 않고 제자리에서 한 번 부푼다 — 끝 순간 빈 판 0).
 */
export type Finale = Outcome & { at: number; wave: Map<Cell, number>; prior: ReadonlySet<Cell>; waveEnd: number; sheetAt: number; flowers: Cell[]; calm: boolean }

export function finalePlan(s: TurfState, o: Outcome, at: number, reduced: boolean, prior: ReadonlySet<Cell> = new Set()): Finale {
  const own = sealedOwners(s)
  const wave = new Map<Cell, number>()
  for (const p of [0, 1] as const) for (const [c, k] of spread(s, piecesOf(s, p), (c) => own[c] === p)) wave.set(c, k)
  const start = reduced ? 0 : at
  const waveEnd = reduced ? 0 : waveDelay(start, waveLast(wave)) + FEEL.cellMs
  const hold = o.kind === 'win' ? FEEL.winHoldMs : o.kind === 'lose' ? FEEL.loseHoldMs : FEEL.drawHoldMs
  // 꽃 차임 순서 = 피는 편 땅에서 물결이 닿는 순서
  const flowers = o.bloom === null ? [] : [...wave.keys()].filter((c) => own[c] === o.bloom && isFlower(s.n, c)).sort((a, b) => wave.get(a)! - wave.get(b)! || a - b)
  return { ...o, at: start, wave, prior, waveEnd, sheetAt: reduced ? 0 : Math.min(FEEL.sheetMaxMs, waveEnd + hold), flowers, calm: reduced }
}

/** 소리·진동 한 칸. sfx = 공용 useGameSound 이름, pitch = 음 높이 배율. */
export type Cue = { at: number; sfx: SoundName; pitch?: number; buzz?: number | number[] }

/** 꽃이 차례로 닫힐 때 오르는 음(장조 펜타토닉 배율). */
const CHIME = [1, 1.122, 1.26, 1.498, 1.682, 2, 2.245, 2.52, 2.997]
export const chimePitch = (i: number) => CHIME[Math.max(0, Math.min(CHIME.length - 1, i))]

/** 상대(컴퓨터) 수는 한 단계 낮고 약하게 — 내 수와 귀로 갈린다. */
export const CPU_PITCH = 0.72

/**
 * 수 하나의 소리 시간표. 사람 울타리 = 톡 + 진동, 컴퓨터 = 예고 똑 → 낮은 뿅 → 쿵 → 낮은 톡.
 * 새 땅이 생기면 그 땅의 꽃마다 물결이 닿는 순간 차임(꽃이 없으면 작은 한 음). 컴퓨터 땅은 한 단계 낮게.
 * 움직임 줄이기: 뛰기·물결이 없으니 소리도 '둔 것'과 '땅'만 바로(한꺼번에 겹쳐 울리지 않게 줄인다 — 소리는 정보라 남긴다).
 */
export function moveCues(t: MoveTimes, who: 'human' | 'cpu', seals: readonly Seal[], cpuMode: boolean, reduced = false): Cue[] {
  if (reduced) {
    const out: Cue[] = [who === 'human' ? { at: 0, sfx: 'flag', buzz: 15 } : { at: 0, sfx: 'flag', pitch: CPU_PITCH }]
    for (const seal of seals) {
      const rival = cpuMode && seal.owner === 1
      out.push({ at: 0, sfx: seal.flowers.length ? 'match' : 'merge', pitch: (seal.flowers.length ? 1 : 1.25) * (rival ? CPU_PITCH : 1), buzz: rival ? undefined : 20 })
    }
    return out
  }
  const out: Cue[] = []
  if (who === 'human') out.push({ at: t.fenceAt, sfx: 'flag', buzz: 15 })
  else {
    out.push({ at: 0, sfx: 'flip' })
    out.push({ at: t.hopAt, sfx: 'merge', pitch: 0.6 })
    out.push({ at: t.landAt, sfx: 'move' })
    out.push({ at: t.fenceAt, sfx: 'flag', pitch: CPU_PITCH })
  }
  for (const seal of seals) {
    const rival = cpuMode && seal.owner === 1
    const k = rival ? CPU_PITCH : 1
    const buzz = rival ? undefined : 20
    if (seal.flowers.length === 0) {
      out.push({ at: t.sealAt, sfx: 'merge', pitch: 1.25 * k, buzz })
      continue
    }
    seal.flowers.forEach((c, i) => out.push({ at: waveDelay(t.sealAt, seal.step.get(c)!) + 40, sfx: 'match', pitch: chimePitch(i) * k, buzz: i === 0 ? buzz : undefined }))
  }
  return out.sort((a, b) => a.at - b.at)
}

/** 판 끝 소리: 이김 = 피는 꽃마다 오르는 차임 → 승리 화음, 짐 = 내려가는 소리, 비김 = 한 음. 움직임 줄이기면 승패 소리 하나만 바로. */
export function finaleCues(f: Finale): Cue[] {
  if (f.calm) return [f.kind === 'win' ? { at: 0, sfx: 'win', buzz: [20, 60, 30] } : f.kind === 'lose' ? { at: 0, sfx: 'lose', buzz: 40 } : { at: 0, sfx: 'match', pitch: 0.9 }]
  if (f.kind === 'lose') return [{ at: f.at + 200, sfx: 'lose', buzz: 40 }]
  if (f.kind === 'draw') return [{ at: f.waveEnd, sfx: 'match', pitch: 0.9 }]
  const out: Cue[] = f.flowers.map((c, i) => ({ at: waveDelay(f.at, f.wave.get(c)!) + 40, sfx: 'match' as const, pitch: chimePitch(i) }))
  out.push({ at: f.waveEnd, sfx: 'win', buzz: [20, 60, 30] })
  return out
}

/** 시간표를 setTimeout으로 건다. at 0 이하는 바로. 돌려준 함수로 남은 것을 모두 취소한다. */
export function runCues(cues: readonly Cue[], fire: (c: Cue) => void): () => void {
  const ids: ReturnType<typeof setTimeout>[] = []
  for (const c of cues) {
    if (c.at <= 0) fire(c)
    else ids.push(setTimeout(() => fire(c), c.at))
  }
  return () => ids.forEach((id) => clearTimeout(id))
}

/** 결정적 난수(판마다 같은 꽃잎) — Math.random을 쓰지 않는다. 컴퓨터 수는 Math.random을 쓰므로, 연출이 그 수열을 건드리면 컴퓨터 수가 바뀐다. */
function lcg(seed: number) {
  let v = (seed * 2654435761) >>> 0 || 1
  return () => {
    v = (Math.imul(v, 1664525) + 1013904223) >>> 0
    return v / 4294967296
  }
}

export type Petal = { x: number; y0: number; fall: number; drift: number; rot: number; delay: number; dur: number; color: string; r: number }
const PETAL_COLORS = ['#ffc6e0', '#ff9d7a', '#fff3dc', '#ffc933', '#bfe6fb'] as const

/** 이김 꽃잎: 판 위쪽에서 떨어진다(판 좌표 0..size). count장, seed로 정해진다. */
export function petalRain(count: number, seed: number, size: number): Petal[] {
  const rnd = lcg(seed)
  return Array.from({ length: count }, (_, i) => ({
    x: 20 + rnd() * (size - 40),
    y0: -10 - rnd() * 30,
    fall: size * (0.55 + rnd() * 0.4),
    drift: (rnd() - 0.5) * 70,
    rot: Math.round((rnd() - 0.5) * 540),
    delay: Math.round(i * 35 + rnd() * 60),
    dur: Math.round(900 + rnd() * 500),
    color: PETAL_COLORS[i % PETAL_COLORS.length],
    r: 4 + rnd() * 2.5,
  }))
}

export type Puff = { x: number; y: number; dx: number; dy: number; r: number; delay: number }

/** 울타리 흙먼지: 변 양끝(말뚝)과 가운데에서 변에 수직으로 퍼진다. 판 좌표, 결정적. */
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
      const along = end * 9
      const across = side * (i === 1 ? 12 : 9)
      out.push({ x, y, dx: horiz ? along : across, dy: horiz ? across : along, r: i === 1 ? 3.5 : 4.5, delay: 40 + i * 30 })
    }
  })
  return out
}
