/**
 * Moss Isle(가칭, 카드 #680) — 원형 중력 '떨어뜨려 합치기' 순수 엔진. PR-A(비공개 /tools/moss-isle)용.
 *
 * 명세: docs/team/specs/2026-12-14-moss-isle-g1.md. 크림 판 가운데 이끼 섬이 있고 중력은 섬 중심을 향한다.
 * 바깥 궤도의 정수 각도에서 물체를 놓으면 반지름 방향으로 떨어지고, 같은 단계 둘이 닿으면 한 단계 위로 합쳐진다.
 * 끝은 '정지한 물체가 고리 밖에 30틱 연속'일 때만이다.
 *
 * 결정성: 실행 중 삼각·거듭제곱·난수·시계 함수 없음. 각도는 정수(°)이고 방향은 정수 SIN 표(×1024)에서 읽는다
 * (dusksling/engine.ts의 COS/SIN 표 방식). 나머지는 IEEE 배정밀 사칙연산과 Math.sqrt(정확 반올림)만 써서
 * 같은 입력 열이면 어느 브라우저에서나 같은 상태가 나온다. 시간은 1/60초 고정 틱 — 화면은 누산기로 프레임당 ≤4틱을 돌린다.
 *
 * 입력은 '각도 열' 하나다: 투하는 판이 정착(잠듦)했을 때만 실행되고, 정착 전에 손을 떼면 그 각도를 맡아 두었다가
 * 정착하는 틱 끝에 놓는다. 그래서 같은 각도 열 = 같은 결과(손을 뗀 시각과 무관)이고, 골든 해시·e2e 재생이 이 성질에 기댄다.
 */

// ── 상수 ──
/** 끝 고리 반지름. 카드 #680 범위: 112~118 사이 고정 상수 1개(150이면 고정 각도 연타가 퇴화하지 않는다). */
export const R_RING = 115
/** 이끼 섬 반지름(자전 없음) */
export const R_ISLAND = 30
/** 투하 궤도 반지름 — 물체가 나타나는 자리 */
export const R_SPAWN = 142
/** 판 밖(탈출) 판정 — 테스트용. 투하 궤도 + 가장 큰 물체 + 여유 */
export const R_ESCAPE = 200
/** 단계별 반지름(7단계). 0 씨앗 · 1 잎 · 2 클로버 · 3 솔방울 · 4 버섯 · 5 들꽃 · 6 그루터기 */
export const RADII: readonly number[] = [10.5, 13, 16.5, 20.5, 25, 30.5, 35.5]
export const STAGES = RADII.length
export const TOP = STAGES - 1
/** 단계 k가 새로 생길 때 점수 2^k — 거듭제곱 함수 대신 표 */
export const STAGE_POINTS: readonly number[] = [1, 2, 4, 8, 16, 32, 64, 128]
export const DAILY_LEN = 30
/** 첫 8개는 0~2단계(10초 안 첫 합치기), 그 뒤 0~4단계 */
export const EASY_COUNT = 8
export const EASY_STAGES = 3
export const LATE_STAGES = 5
export const MAX_BODIES = 45
export const STEP_HZ = 60
export const MAX_STEPS_PER_FRAME = 4
/** 판이 멈춘(잠든) 뒤 고리 밖에 걸친 물체가 이 틱 수만큼 연속이면 끝(0.5초) */
export const OUT_TICKS = 30
/** 기본 조준(위쪽) */
export const START_ANGLE = 270

// 물리(틱 단위, 판 단위 px). 값은 vitest 관문(봇 비·정착률·1,000판)을 보며 정했다 — 명세 4장.
/** 중심 중력(틱²당) */
export const G = 0.4
const DAMP = 0.98
export const V_MAX = 7
/** 합쳐진 물체의 시작 속도 상한(합친 반동으로 튕겨 나가 '가짜 게임오버'가 나지 않게) */
export const V_MERGE = 1
const V_DROP = 1.5
const ITERS = 10
/** 위치 기반 쿨롱 마찰: 정지(경사 약 27°까지 버팀)·운동 */
const MU_S = 0.5
const MU_K = 0.4
/** 합쳐진 물체가 틱마다 자라는 반지름 */
const GROW = 1.1
/** 같은 단계가 이 틈 안이면 닿은 것으로 본다 */
const MERGE_GAP = 0.75
const V_SLEEP = 0.17
const SLEEP_TICKS = 5
/** 정착 상한 — 이 틱 안에 못 자면 강제로 재운다(테스트가 횟수를 센다) */
export const SETTLE_CAP = 240

// ── 정수 각도 표 ──
/** round(1024·sin a°), a = 0..90 (dusksling 표와 같은 값). 0..359 전체는 대칭으로 펼친다. */
// prettier-ignore
const QSIN = [0,18,36,54,71,89,107,125,143,160,178,195,213,230,248,265,282,299,316,333,350,367,384,400,416,433,449,465,481,496,512,527,543,558,573,587,602,616,630,644,658,672,685,698,711,724,737,749,761,773,784,796,807,818,828,839,849,859,868,878,887,896,904,912,920,928,935,943,949,956,962,968,974,979,984,989,994,998,1002,1005,1008,1011,1014,1016,1018,1020,1022,1023,1023,1024,1024]

function qsin(a: number): number {
  if (a <= 90) return QSIN[a]
  if (a <= 180) return QSIN[180 - a]
  if (a <= 270) return -QSIN[a - 180]
  return -QSIN[360 - a]
}
/** SIN[a] = round(1024·sin a°), a = 0..359. 화면 좌표(y 아래)라 90° = 아래, 270° = 위. */
export const SIN: readonly number[] = Array.from({ length: 360 }, (_, a) => qsin(a))
export const COS: readonly number[] = Array.from({ length: 360 }, (_, a) => qsin((a + 90) % 360))

export function normAngle(a: number): number {
  return ((Math.round(a) % 360) + 360) % 360
}

const LEN: readonly number[] = Array.from({ length: 360 }, (_, a) => Math.sqrt(COS[a] * COS[a] + SIN[a] * SIN[a]))

/** 벡터 → 가장 가까운 정수 각도(표 방향과의 정규화 내적 최대). 역삼각함수 없이. 0벡터면 null. */
export function angleFromVector(dx: number, dy: number): number | null {
  if (dx === 0 && dy === 0) return null
  let best = 0
  let bestDot = -Infinity
  for (let a = 0; a < 360; a++) {
    const d = (dx * COS[a] + dy * SIN[a]) / LEN[a]
    if (d > bestDot) {
      bestDot = d
      best = a
    }
  }
  return best
}

// ── 난수(정수 PRNG, 시드 주입) ──
export function hashDay(date: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < date.length; i++) {
    h ^= date.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** mulberry32의 정수판: 상태를 받아 [다음 상태, 32비트 값]. */
function next32(state: number): [number, number] {
  const a = (state + 0x6d2b79f5) | 0
  let t = Math.imul(a ^ (a >>> 15), 1 | a)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return [a >>> 0, (t ^ (t >>> 14)) >>> 0]
}

function stageAt(index: number, u: number): number {
  if (index < 2) return 0 // 첫 둘은 같은 씨앗 — 그 자리에서 두 번 놓으면 바로 첫 합치기
  return index < EASY_COUNT ? u % EASY_STAGES : u % LATE_STAGES
}

/** 시드 → 큐 n개(같은 시드 = 같은 순서). */
export function queueFromSeed(seed: number, n: number): number[] {
  const q: number[] = []
  let s = seed >>> 0
  for (let i = 0; i < n; i++) {
    const [ns, u] = next32(s)
    s = ns
    q.push(stageAt(i, u))
  }
  return q
}

/** 오늘의 판: 날짜('YYYY-MM-DD', UTC) → 30개 큐. 모두 같은 순서. */
export function dailyQueue(date: string): number[] {
  return queueFromSeed(hashDay(`moss-isle:${date}`), DAILY_LEN)
}

// ── 상태 ──
export interface Body {
  id: number
  stage: number
  /** 현재 반지름(합쳐진 직후 RADII[stage]까지 자란다) */
  r: number
  x: number
  y: number
  vx: number
  vy: number
  /** 정지 + 고리 밖 연속 틱 */
  out: number
}

export type Mode = 'daily' | 'practice'
export type Status = 'play' | 'over' | 'done'
export interface MergeFx {
  stage: number
  x: number
  y: number
  tick: number
}

export interface Game {
  mode: Mode
  /** 오늘의 판 날짜(UTC 'YYYY-MM-DD'), 연습은 null. 자정을 넘겨 끝난 판도 받은 날의 판이다(기록 정책 record.ts). */
  date: string | null
  seed: number
  /** 지금까지 펼친 큐(daily = 30개 고정, practice = 필요할 때 늘린다) */
  queue: number[]
  rng: number
  /** 다음에 놓을 큐 칸 */
  index: number
  bodies: Body[]
  nextId: number
  tick: number
  asleep: boolean
  quiet: number
  /** 맡아 둔 투하 각도(정착하면 놓는다) */
  pending: number | null
  dropTick: number
  score: number
  best: number
  merges: number
  lastMergeTick: number
  status: Status
  overReason: 'ring' | 'full' | null
  /**
   * 끝을 만든 물체 id(끝 화면 강조용): 고리 밖에 OUT_TICKS 연속 머문 물체 중 가장 많이 넘은 것(같으면 배열 앞쪽).
   * 고리 끝(overReason 'ring')일 때만 값이 있고, 진행 중·'full'·done이면 null.
   */
  overBy: number | null
  /** 투하마다 정착까지 걸린 틱(강제 정착은 SETTLE_CAP) */
  settleTicks: number[]
  forcedSettles: number
  fx: MergeFx[]
}

export type NewGame = { mode: 'daily'; date: string } | { mode: 'practice'; seed: number }

export function createGame(opts: NewGame): Game {
  const seed = opts.mode === 'daily' ? hashDay(`moss-isle:${opts.date}`) : opts.seed >>> 0
  const queue = opts.mode === 'daily' ? dailyQueue(opts.date) : []
  return {
    mode: opts.mode,
    date: opts.mode === 'daily' ? opts.date : null,
    seed,
    queue,
    rng: seed,
    index: 0,
    bodies: [],
    nextId: 1,
    tick: 0,
    asleep: true,
    quiet: 0,
    pending: null,
    dropTick: 0,
    score: 0,
    best: -1,
    merges: 0,
    lastMergeTick: -1_000_000,
    status: 'play',
    overReason: null,
    overBy: null,
    settleTicks: [],
    forcedSettles: 0,
    fx: [],
  }
}

/** 연습 큐를 i번째까지 펼친다(같은 시드 = 같은 순서 — daily와 같은 생성 규칙). */
function ensureQueue(g: Game, i: number): void {
  if (g.mode === 'daily') return
  while (g.queue.length <= i) {
    const [ns, u] = next32(g.rng)
    g.rng = ns
    g.queue.push(stageAt(g.queue.length, u))
  }
}

/** i번째(0부터) 큐 칸. daily에서 30개를 넘으면 null. */
export function queueAt(g: Game, i: number): number | null {
  if (g.mode === 'daily') return i < g.queue.length ? g.queue[i] : null
  ensureQueue(g, i)
  return g.queue[i]
}

export function remaining(g: Game): number | null {
  return g.mode === 'daily' ? g.queue.length - g.index : null
}

/** 고리 밖에 몸이 걸친 물체가 있나(기하 판정). 잠든 판에 하나라도 있으면 투하를 막고 끝 판정을 기다린다. */
function anyOut(g: Game): boolean {
  for (const b of g.bodies) if (isOutside(b)) return true
  return false
}

/** 물체가 고리 밖으로 넘은 거리(px, 음수면 안쪽) */
function overshoot(b: Body): number {
  return Math.sqrt(b.x * b.x + b.y * b.y) + b.r - R_RING
}

export function isOutside(b: Body): boolean {
  return overshoot(b) > 0
}

/** 끝을 만든 물체(고리 끝일 때만). 끝 화면이 이 물체에 테두리를 두르고 이름을 한 줄로 쓴다. */
export function overBody(g: Game): Body | null {
  if (g.overBy === null) return null
  return g.bodies.find((b) => b.id === g.overBy) ?? null
}

/** 지금 바로 놓을 수 있나(판이 잠들고, 고리 밖에 걸친 물체가 없고, 큐가 남음) */
export function canDrop(g: Game): boolean {
  return g.status === 'play' && g.asleep && g.pending === null && !anyOut(g) && queueAt(g, g.index) !== null
}

export function spawnPoint(angle: number): { x: number; y: number } {
  const a = normAngle(angle)
  return { x: (R_SPAWN * COS[a]) / 1024, y: (R_SPAWN * SIN[a]) / 1024 }
}

function doDrop(g: Game, angle: number): void {
  const stage = queueAt(g, g.index)
  if (stage === null) return
  if (g.bodies.length >= MAX_BODIES) {
    g.status = 'over'
    g.overReason = 'full'
    return
  }
  const a = normAngle(angle)
  const p = spawnPoint(a)
  g.bodies.push({
    id: g.nextId++,
    stage,
    r: RADII[stage],
    x: p.x,
    y: p.y,
    vx: (-V_DROP * COS[a]) / 1024,
    vy: (-V_DROP * SIN[a]) / 1024,
    out: 0,
  })
  g.index++
  g.asleep = false
  g.quiet = 0
  g.dropTick = g.tick
}

/**
 * 손을 뗐다: 판이 정착해 있으면 바로 놓고, 아니면 각도를 맡아 둔다(정착하는 틱에 놓는다).
 * 이미 맡아 둔 각도가 있으면 무시(연타로 여러 개가 줄 서지 않게). 놓았거나 맡았으면 true.
 */
export function release(g: Game, angle: number): boolean {
  if (g.status !== 'play' || g.pending !== null || queueAt(g, g.index) === null) return false
  if (canDrop(g)) {
    doDrop(g, angle)
    return true
  }
  g.pending = normAngle(angle)
  return true
}

function finishIfDone(g: Game): void {
  if (g.status === 'play' && g.asleep && g.pending === null && !anyOut(g) && queueAt(g, g.index) === null) g.status = 'done'
}

/** 끝 판정은 판이 잠든(모두 멈춘) 틱에만 센다 — 움직이는 동안(떨어짐·굴러감·합친 반동)은 고리 밖이어도 세지 않는다. */
function countOut(g: Game): void {
  let by: Body | null = null
  let byOver = 0
  for (const b of g.bodies) {
    const o = overshoot(b)
    if (o > 0) b.out++
    else b.out = 0
    if (b.out >= OUT_TICKS && (by === null || o > byOver)) {
      by = b
      byOver = o
    }
  }
  if (by !== null) {
    g.status = 'over'
    g.overReason = 'ring'
    g.overBy = by.id
  }
}

/** 고정 1틱(1/60초). */
export function step(g: Game): void {
  if (g.status !== 'play') return
  g.tick++
  if (g.asleep) {
    countOut(g)
    if (g.status !== 'play') return
    if (g.pending !== null && !anyOut(g)) {
      const a = g.pending
      g.pending = null
      doDrop(g, a)
    } else finishIfDone(g)
    return
  }

  const bodies = g.bodies
  const n = bodies.length
  const px: number[] = new Array(n)
  const py: number[] = new Array(n)
  // 1) 중심 중력 + 감쇠 + 적분
  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    const d = Math.sqrt(b.x * b.x + b.y * b.y)
    if (d > 1e-9) {
      b.vx -= (G * b.x) / d
      b.vy -= (G * b.y) / d
    }
    b.vx *= DAMP
    b.vy *= DAMP
    clampSpeed(b, V_MAX)
    px[i] = b.x
    py[i] = b.y
    b.x += b.vx
    b.y += b.vy
    if (b.r < RADII[b.stage]) b.r = Math.min(RADII[b.stage], b.r + GROW)
  }
  // 2) 겹침 풀기(위치 투영) + 마찰 — 물체 쌍 → 섬, ITERS번
  for (let it = 0; it < ITERS; it++) {
    for (let i = 0; i < n; i++) {
      const a = bodies[i]
      for (let j = i + 1; j < n; j++) {
        const b = bodies[j]
        const dx = b.x - a.x
        const dy = b.y - a.y
        const rs = a.r + b.r
        if (dx > rs || dx < -rs || dy > rs || dy < -rs) continue
        const d2 = dx * dx + dy * dy
        if (d2 >= rs * rs) continue
        const d = Math.sqrt(d2)
        let nx: number
        let ny: number
        if (d > 1e-9) {
          nx = dx / d
          ny = dy / d
        } else {
          nx = 1
          ny = 0
        }
        const overlap = rs - d
        const ma = a.r * a.r
        const mb = b.r * b.r
        const wa = mb / (ma + mb)
        const wb = ma / (ma + mb)
        a.x -= nx * overlap * wa
        a.y -= ny * overlap * wa
        b.x += nx * overlap * wb
        b.y += ny * overlap * wb
        // 마찰(위치 기반 쿨롱): 이 틱의 상대 접선 이동이 정지 마찰 한도 안이면 지우고, 넘으면 운동 마찰만큼 줄인다
        const rx = a.x - px[i] - (b.x - px[j])
        const ry = a.y - py[i] - (b.y - py[j])
        const rn = rx * nx + ry * ny
        const tx = rx - rn * nx
        const ty = ry - rn * ny
        const tl = Math.sqrt(tx * tx + ty * ty)
        if (tl > 1e-12) {
          const k = tl < MU_S * overlap ? 1 : Math.min(1, (MU_K * overlap) / tl)
          a.x -= tx * k * wa
          a.y -= ty * k * wa
          b.x += tx * k * wb
          b.y += ty * k * wb
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const b = bodies[i]
      const d = Math.sqrt(b.x * b.x + b.y * b.y)
      const min = R_ISLAND + b.r
      if (d < min) {
        let nx = 1
        let ny = 0
        if (d > 1e-9) {
          nx = b.x / d
          ny = b.y / d
        }
        b.x = nx * min
        b.y = ny * min
        const overlap = min - d
        const rx = b.x - px[i]
        const ry = b.y - py[i]
        const rn = rx * nx + ry * ny
        const tx = rx - rn * nx
        const ty = ry - rn * ny
        const tl = Math.sqrt(tx * tx + ty * ty)
        if (tl > 1e-12) {
          const k = tl < MU_S * overlap ? 1 : Math.min(1, (MU_K * overlap) / tl)
          b.x -= tx * k
          b.y -= ty * k
        }
      }
    }
  }
  // 3) 위치 변화 = 속도(비탄성 — 튐 없음)
  let maxV = 0
  for (let i = 0; i < n; i++) {
    const b = bodies[i]
    b.vx = b.x - px[i]
    b.vy = b.y - py[i]
    clampSpeed(b, V_MAX)
    const v2 = b.vx * b.vx + b.vy * b.vy
    if (v2 > maxV) maxV = v2
  }
  // 4) 합치기: 같은 단계가 닿으면(배열 순서로 먼저 만난 쌍부터, 한 틱에 물체당 1번)
  const used: boolean[] = new Array(n).fill(false)
  const born: Body[] = []
  let merged = false
  for (let i = 0; i < n; i++) {
    if (used[i]) continue
    const a = bodies[i]
    for (let j = i + 1; j < n; j++) {
      if (used[j]) continue
      const b = bodies[j]
      if (a.stage !== b.stage) continue
      const dx = b.x - a.x
      const dy = b.y - a.y
      const rs = a.r + b.r + MERGE_GAP
      if (dx * dx + dy * dy > rs * rs) continue
      used[i] = true
      used[j] = true
      merged = true
      g.merges++
      const k = a.stage + 1
      g.score += STAGE_POINTS[k]
      if (k > g.best) g.best = k
      const ma = a.r * a.r
      const mb = b.r * b.r
      const mx = (a.x * ma + b.x * mb) / (ma + mb)
      const my = (a.y * ma + b.y * mb) / (ma + mb)
      g.fx.push({ stage: k, x: mx, y: my, tick: g.tick })
      if (k <= TOP) {
        const nb: Body = {
          id: g.nextId++,
          stage: k,
          r: Math.max(a.r, b.r),
          x: mx,
          y: my,
          vx: (a.vx * ma + b.vx * mb) / (ma + mb),
          vy: (a.vy * ma + b.vy * mb) / (ma + mb),
          out: 0,
        }
        clampSpeed(nb, V_MERGE)
        born.push(nb)
      }
      // k > TOP(그루터기 둘): 둘 다 사라지고 128점
      break
    }
  }
  if (merged) {
    g.bodies = bodies.filter((_, i) => !used[i]).concat(born)
    g.lastMergeTick = g.tick
    if (g.fx.length > 32) g.fx.splice(0, g.fx.length - 32)
    maxV = Infinity
  }
  // 5) 움직이는 틱에는 끝 판정 카운트를 0으로 둔다(잠든 뒤에만 센다)
  for (const b of g.bodies) b.out = 0
  // 6) 정착(잠듦): 모든 속도 < V_SLEEP 이 SLEEP_TICKS틱 연속이고 모두 다 자랐으면 속도 0으로 재운다(잠든 판은 위치가 변하지 않는다)
  let grown = true
  for (const b of g.bodies) if (b.r < RADII[b.stage]) grown = false
  if (maxV < V_SLEEP * V_SLEEP && grown) g.quiet++
  else g.quiet = 0
  const elapsed = g.tick - g.dropTick
  if (g.quiet >= SLEEP_TICKS || elapsed >= SETTLE_CAP) {
    if (g.quiet < SLEEP_TICKS) g.forcedSettles++
    g.settleTicks.push(elapsed)
    g.asleep = true
    g.quiet = 0
    for (const b of g.bodies) {
      b.vx = 0
      b.vy = 0
    }
    // 맡아 둔 투하는 잠드는 바로 이 틱 끝에 놓는다 — 정착 직후 release()를 부른 것과 같은 틱이라 손을 뗀 시각과 결과가 무관하다
    if (g.pending !== null && !anyOut(g)) {
      const a = g.pending
      g.pending = null
      doDrop(g, a)
    } else finishIfDone(g)
  }
}

function clampSpeed(b: { vx: number; vy: number }, max: number): void {
  const v2 = b.vx * b.vx + b.vy * b.vy
  if (v2 > max * max) {
    const s = max / Math.sqrt(v2)
    b.vx *= s
    b.vy *= s
  }
}

/** 화면 누산기: 경과 초를 받아 1/60 틱을 프레임당 최대 4번 돌리고 남은 누산값을 돌려준다(밀린 시간은 버린다). */
export function advance(g: Game, acc: number, dtSeconds: number): { acc: number; steps: number } {
  const dt = 1 / STEP_HZ
  let a = acc + Math.max(0, Math.min(dtSeconds, 0.25))
  let steps = 0
  while (a >= dt && steps < MAX_STEPS_PER_FRAME) {
    step(g)
    a -= dt
    steps++
  }
  if (steps === MAX_STEPS_PER_FRAME && a >= dt) a = 0
  return { acc: a, steps }
}

/** 화면이 rAF를 돌릴 필요가 있나(움직이는 중·맡아 둔 투하·고리 밖 카운트) */
export function isBusy(g: Game): boolean {
  return g.status === 'play' && (!g.asleep || g.pending !== null || anyOut(g))
}

/** 헤드리스: 각도 열을 차례로 놓고 끝(over/done)이나 모든 각도 소진 + 정착까지 돌린다. */
export function runAngles(g: Game, angles: readonly number[], tickLimit = 200_000): Game {
  let i = 0
  let guard = 0
  while (g.status === 'play' && guard++ < tickLimit) {
    if (i < angles.length && g.pending === null && canDrop(g)) {
      release(g, angles[i++])
      continue
    }
    if (i >= angles.length && !isBusy(g)) break
    step(g)
  }
  return g
}

/** 최종 상태 해시(FNV-1a, 위치는 1/1000 단위로 정수화). 골든 해시·e2e 대조용. */
export function stateHash(g: Game): string {
  let h = 0x811c9dc5
  const mix = (v: number) => {
    let x = v | 0
    for (let k = 0; k < 4; k++) {
      h ^= x & 0xff
      h = Math.imul(h, 0x01000193)
      x >>>= 8
    }
  }
  mix(g.score)
  mix(g.index)
  mix(g.merges)
  mix(g.tick)
  mix(g.status === 'play' ? 0 : g.status === 'over' ? 1 : 2)
  for (const b of g.bodies) {
    mix(b.id)
    mix(b.stage)
    mix(Math.round(b.x * 1000))
    mix(Math.round(b.y * 1000))
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}
