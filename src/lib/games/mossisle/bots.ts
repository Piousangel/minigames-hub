/**
 * Moss Isle 봇 3종(카드 #680 퇴화 관문) — 테스트·측정 전용(화면에서 쓰지 않는다). 순수 함수.
 *  - fixed(고정 각도 연타): 매번 같은 각도로 놓는다. 고리가 너무 넓으면 이 봇이 사람형만큼 점수를 낸다(퇴화).
 *  - rotate(회전 연타): 매번 같은 각도만큼 돌려 놓는다(판을 고르게 채우기).
 *  - random(무작위): 정수 PRNG로 0~359°.
 *  - human(사람형): 떨어질 줄(반지름 방향)을 그대로 따라가 처음 닿을 물체를 본다 — 같은 단계면 그쪽, 아니면
 *    낮게 쌓이는 쪽. 사람이 '같은 것 위로 떨어뜨린다'를 하는 방식 그대로이고, 한 수 앞 시뮬레이션은 하지 않는다.
 */
import { canDrop, COS, createGame, isBusy, queueAt, R_ISLAND, R_RING, R_SPAWN, RADII, release, SIN, step, type Game, type NewGame } from './engine'

export type Bot = (g: Game) => number

export const fixedBot =
  (angle: number): Bot =>
  () =>
    angle

/** 회전 연타: 매번 같은 각도(d°)만큼 돌려 놓는다 — 판을 고르게 채우는 '생각 없는' 전략(1차 혹평 [상] 2). */
export function rotateBot(d: number, start = 270): Bot {
  let a = start - d
  return () => {
    a = (((a + d) % 360) + 360) % 360
    return a
  }
}

/** 정수 PRNG 각도(시드 주입). */
export function randomBot(seed: number): Bot {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) % 360
  }
}

/** 각도 a로 놓으면 처음 닿는 곳: 중심에서 잰 착지 반지름과 닿는 물체(섬이면 null). */
export function rayLanding(g: Game, a: number, r: number): { s: number; hit: number } {
  const ux = COS[a] / 1024
  const uy = SIN[a] / 1024
  let s = R_ISLAND + r
  let hit = -1
  for (let i = 0; i < g.bodies.length; i++) {
    const b = g.bodies[i]
    const along = b.x * ux + b.y * uy
    const perp2 = b.x * b.x + b.y * b.y - along * along
    const rs = r + b.r
    if (perp2 >= rs * rs) continue
    const c = along + Math.sqrt(rs * rs - perp2)
    if (c > s && c < R_SPAWN) {
      s = c
      hit = i
    }
  }
  return { s, hit }
}

export const humanBot: Bot = (g) => {
  const stage = queueAt(g, g.index) ?? 0
  const r = RADII[stage]
  let best = 270
  let bestScore = -Infinity
  for (let a = 0; a < 360; a += 2) {
    const { s, hit } = rayLanding(g, a, r)
    const ux = COS[a] / 1024
    const uy = SIN[a] / 1024
    const lx = ux * s
    const ly = uy * s
    let score = -s
    if (hit >= 0 && g.bodies[hit].stage === stage) score += 1000 + 40 * stage
    else {
      // 착지점 옆에 같은 단계가 붙어 있으면 굴러가 닿는다
      for (const b of g.bodies) {
        if (b.stage !== stage) continue
        const dx = b.x - lx
        const dy = b.y - ly
        const near = r + b.r + 4
        if (dx * dx + dy * dy < near * near) {
          score += 400
          break
        }
      }
    }
    if (s + r > R_RING - 4) score -= 5000
    if (score > bestScore) {
      bestScore = score
      best = a
    }
  }
  return best
}

export interface BotRun {
  game: Game
  drops: number
}

/** 봇 한 판: 놓을 수 있을 때마다 봇이 각도를 고른다. dropCap(연습 판 상한)까지. */
export function playBot(opts: NewGame, bot: Bot, dropCap = Infinity, tickLimit = 400_000): BotRun {
  const g = createGame(opts)
  let drops = 0
  let guard = 0
  while (g.status === 'play' && guard++ < tickLimit) {
    if (drops < dropCap && canDrop(g)) {
      release(g, bot(g))
      drops++
      continue
    }
    if (drops >= dropCap && !isBusy(g)) break
    step(g)
  }
  return { game: g, drops }
}

export function median(xs: readonly number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
