/**
 * #423 Normal 컴퓨터 퇴화 관문(D-1203-11): 꼼수 봇 3종이 보통을 고정 시드 500판(양 선공 250판씩)에서 20% 넘게 이기면 실패.
 * 기준값(≤20%, ≥500판)은 카드 수락 기준 — 완화 금지. 미달이면 ai.ts 평가 함수만 고친다(규칙·저장 키·화면 0).
 * 봇이 허수아비면 관문이 거짓으로 초록이 된다 → 봇마다 '무작위 수를 50% 넘게 이긴다'와 전략 동작을 함께 검사.
 * 시드: 보통 = 1+g, 봇 = 100000+g. 숫자 재현: `pnpm dlx tsx scripts/turf-ai-sim.mts 500 1`의 꼼수 봇 표.
 */
import { describe, expect, it } from 'vitest'
import { applyMove, initialState, isOver, legalMoves, result, type Player, type TurfState } from './engine'
import { chooseMove, mulberry32, type Rng } from './ai'
import { CHEAT_BOTS, asymmetry, borderRun, type Bot, type CheatBotName } from './cheatBots'

const GAMES = 500
const MAX_BOT_WIN_RATE = 0.2
/** 관문 한 칸은 보통 탐색 수천 번 — CI 기본 15초가 아니라 넉넉히(검증 범위는 그대로). */
const GATE_TIMEOUT = 180_000

const normal: Bot = (s, rng) => chooseMove(s, 'normal', { rng })!
const random: Bot = (s, rng) => {
  const ms = legalMoves(s)
  return ms[Math.floor(rng() * ms.length)]
}

/**
 * bot 대 opp를 games판(짝수 판은 bot 선공, 홀수 판은 bot 후공).
 * 20판마다 이벤트 루프에 양보한다 — 수십 초 동기 실행이면 vitest 워커 RPC가 'Timeout calling onTaskUpdate'로 떨어진다(12-11 pnpm verify 실측).
 */
async function match(bot: Bot, opp: Bot, games: number) {
  let wins = 0
  let draws = 0
  const winsAs: [number, number] = [0, 0]
  for (let g = 0; g < games; g++) {
    if (g % 20 === 0) await new Promise((r) => setImmediate(r))
    const botSide = (g % 2) as Player
    const rOpp: Rng = mulberry32(1 + g)
    const rBot: Rng = mulberry32(100_000 + g)
    let s: TurfState = initialState()
    while (!isOver(s)) s = applyMove(s, s.turn === botSide ? bot(s, rBot) : opp(s, rOpp))
    const w = result(s).winner
    if (w === botSide) {
      wins++
      winsAs[botSide]++
    } else if (w === null) draws++
  }
  return { wins, draws, winsAs, rate: wins / games }
}

describe('꼼수 봇은 진짜 그 전략을 둔다(관문이 허수아비로 초록이 되지 않게)', () => {
  it('따라두기: 후공이면 상대 첫 수를 그대로 접어 판을 대칭으로 되돌린다', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s1 = applyMove(initialState(), normal(initialState(), mulberry32(seed)))
      const s2 = applyMove(s1, CHEAT_BOTS.mirror(s1, mulberry32(seed)))
      expect(Math.min(asymmetry(s2, 'lr', 1), asymmetry(s2, 'ud', 1))).toBe(0)
    }
  })
  it('가장자리 벽: 테두리에 붙은 곧은 울타리 줄을 매 수 잇는다(첫 수부터)', () => {
    const s = initialState()
    const m = CHEAT_BOTS.edgeWall(s, mulberry32(1))
    expect(borderRun(s.n, applyMove(s, m).fences, m.fence)).toBeGreaterThanOrEqual(1)
  })
  it.each(Object.keys(CHEAT_BOTS) as CheatBotName[])('%s는 무작위 수를 200판 중 절반 넘게 이긴다', async (name) => {
    expect((await match(CHEAT_BOTS[name], random, 200)).rate).toBeGreaterThan(0.5)
  }, GATE_TIMEOUT)
})

describe(`퇴화 관문: 꼼수 봇 대 보통 ${GAMES}판(양 선공), 봇 승률 ≤ ${MAX_BOT_WIN_RATE * 100}%`, () => {
  it.each(Object.keys(CHEAT_BOTS) as CheatBotName[])('%s', async (name) => {
    const r = await match(CHEAT_BOTS[name], normal, GAMES)
    // 측정(2026-12-11 로컬, 시드 고정): mirror 6/500(1.2%) · flowerGreedy 37/500(7.4%) · edgeWall 2/500(0.4%)
    expect(r.rate, `${name} ${r.wins}/${GAMES} (선공 ${r.winsAs[0]}·후공 ${r.winsAs[1]}·무 ${r.draws})`).toBeLessThanOrEqual(MAX_BOT_WIN_RATE)
  }, GATE_TIMEOUT)
})
