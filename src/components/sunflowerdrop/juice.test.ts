import { describe, expect, it } from 'vitest'
import { DROP_BOARDS } from '@/lib/games/sunflowerdrop/boards'
import { newGame, simulate, type ShotResult } from '@/lib/games/dusksling/engine'
import { burst, cheerText, HIT_STOP_MS, missWord, REDUCED_TIMING, shotCues, VERDICT_GAP_MS } from './juice'

// 카드 761 D2·D3 — '그럴듯하지만 틀린 결과'를 떨어뜨리는 검사:
// ① 엔진 이벤트(맞음·밀림·떨어짐·판정)와 다른 소리가 나거나 순서가 뒤바뀜 ② 재질과 다른 맞음 소리 ③ 빗나감인데 아무 말 없음(진단: 빗나가면 조용히 처음 안내로 돌아감)
// ④ 핀 판에 빗나감 말이 겹침 ⑤ 연출 입자가 판 밖 엉뚱한 곳에서 시작.
const shot = (garden: number, a: number, p: number): ShotResult => {
  const g = newGame(DROP_BOARDS[garden - 1])
  return simulate(g.board, g.bodies, { a, p })
}
const T = { flightMs: 1000, stepMs: 300 }
const seq = (r: ShotResult, last = false) => shotCues(r, T, last).map((c) => `${c.at}:${c.sfx}${c.mat ? `/${c.mat}` : ''}`)

describe('shotCues — 점프 한 번의 효과음 시간표', () => {
  it('정원 1 80°·12(핌): 발사 → 꽃잎 맞음 → 미끄러짐 → 떨어짐 → 착지 → 핌(착지 뒤 VERDICT_GAP_MS)', () => {
    expect(seq(shot(1, 80, 12))).toEqual(['0:launch', '1000:hit/petal', '1030:slide', '1300:fall', '1600:land', `${1600 + VERDICT_GAP_MS}:bloom`])
  })

  it('히트스톱이 있으면 맞음은 비행 끝(flightMs)에 울리고 밀림·떨어짐·착지·판정이 hitStopMs만큼 뒤로 동기화된다', () => {
    const cues = shotCues(shot(1, 80, 12), { flightMs: 1000, stepMs: 300, hitStopMs: HIT_STOP_MS })
    expect(cues.map((c) => `${c.at}:${c.sfx}`)).toEqual([
      '0:launch',
      '1000:hit',
      `${1000 + HIT_STOP_MS + 30}:slide`,
      `${1000 + HIT_STOP_MS + 300}:fall`,
      `${1000 + HIT_STOP_MS + 600}:land`,
      `${1000 + HIT_STOP_MS + 600 + VERDICT_GAP_MS}:bloom`,
    ])
  })

  it('정원 2 78°·13(화분 옆): 같은 흐름 끝이 시듦, 핌·시듦은 진동 패턴이 다르다', () => {
    const cues = shotCues(shot(2, 78, 13), T, true)
    expect(cues.map((c) => c.sfx)).toEqual(['launch', 'hit', 'slide', 'fall', 'land', 'wilt'])
    expect(cues.at(-1)!.buzz).toBe(30)
    expect(shotCues(shot(1, 80, 12), T).at(-1)!.buzz).toEqual([20, 40, 30])
  })

  it('재질별 맞음 소리: 토분(정원 5 78°·12)·구름 턱(정원 1 59°·15)·땅(정원 1 80°·9 — 탑 오른쪽 땅에 떨어짐)', () => {
    expect(seq(shot(5, 78, 12))[1]).toBe('1000:hit/clay')
    expect(seq(shot(1, 59, 15))).toEqual(['0:launch', '1000:hit/ledge', '1600:miss'])
    expect(seq(shot(1, 80, 9))).toEqual(['0:launch', '1000:hit/earth', '1600:miss'])
  })

  it('판 밖으로 날아간 점프(정원 1 10°·15): 맞음 소리 없이 발사 → 빗나감', () => {
    expect(seq(shot(1, 10, 15))).toEqual(['0:launch', '1600:miss'])
  })

  it('세 번째 점프로 끝난 판(아직 위): 빗나감 대신 풀 죽은 소리', () => {
    expect(shotCues(shot(1, 80, 9), T, true).at(-1)!.sfx).toBe('wilt')
  })

  it('줄인 움직임 타이밍: 화면은 바로 결과지만 소리는 짧게 이어진다(전부 0.5초 안)', () => {
    const cues = shotCues(shot(1, 80, 12), REDUCED_TIMING)
    expect(cues[0]).toMatchObject({ at: 0, sfx: 'launch' })
    expect(cues.at(-1)!.sfx).toBe('bloom')
    expect(cues.at(-1)!.at).toBeLessThan(500)
    for (let i = 1; i < cues.length; i++) expect(cues[i].at).toBeGreaterThanOrEqual(cues[i - 1].at)
  })
})

describe('missWord — 판 위 짧은 말', () => {
  it('핌이면 말 없음(큰 글자는 따로), 화분 옆·판 밖·세 번 다 씀은 판정 말', () => {
    expect(missWord(shot(1, 80, 12))).toBeNull()
    expect(missWord(shot(2, 78, 13))).toBe('Missed the pot')
    expect(missWord(shot(3, 97, 15))).toBe('Off the garden!')
    expect(missWord(shot(1, 80, 9), true)).toBe('Out of jumps')
  })

  it('아무것도 안 움직인 점프는 무슨 일이었는지 짧게: 빗나감·땅·구름 턱·약함·윗면에 내려앉음', () => {
    expect(missWord(shot(1, 10, 15))).toBe('Missed!')
    expect(missWord(shot(1, 80, 9))).toBe('Missed!')
    expect(missWord(shot(1, 59, 15))).toBe('Bonk!')
    expect(missWord(shot(3, 97, 13))).toBe('Too soft!')
    expect(missWord(shot(5, 82, 12))).toBe('Landed on top!')
  })

  it('무언가 움직였고 판이 이어지면 말 없음(정원 1 73°·15)', () => {
    expect(missWord(shot(1, 73, 15))).toBeNull()
  })

  it('큰 글자: 1번은 단수', () => {
    expect(cheerText(1)).toBe('Bloomed in 1 jump!')
    expect(cheerText(3)).toBe('Bloomed in 3 jumps!')
  })
})

describe('burst — 연출 입자', () => {
  const rng = () => 0.5
  it('핌: 꽃잎 16 + 빛 8, 모두 시작점에서 출발하고 2초 안에 끝난다', () => {
    const ps = burst('bloom', 11.5, 16, { rng })
    expect(ps.filter((p) => p.shape === 'petal')).toHaveLength(16)
    expect(ps.filter((p) => p.shape === 'dot')).toHaveLength(8)
    for (const p of ps) {
      expect([p.x, p.y]).toEqual([11.5, 16])
      expect(p.dur + p.delay).toBeLessThan(2000)
    }
  })
  it('먼지는 재질 색, 시듦 잎은 땅 아래로 떨어지지 않는다', () => {
    expect(burst('dust', 3, 10, { color: '#123456', rng }).every((p) => p.color === '#123456')).toBe(true)
    for (const p of burst('wilt', 5, 17.2, { rng })) expect(p.y + p.dy + p.fall).toBeLessThanOrEqual(18)
  })
})
