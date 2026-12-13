import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  LEVELS,
  LEVEL_PAR,
  RECOMMENDED_PATH,
  isPathEnd,
  nextOnPath,
  nextUnsolvedOnPath,
  parseGrid,
  pathAddedUnsolved,
  prevOnPath,
  solveBFS,
  type Level,
} from './engine'
import { exitBlockers, greedySolveRate, optimalOpeningShare, shakeSolveRate, solutionShape } from './difficulty'

// #361 (D-1202-09) 난도 1단계 오답 검사. 번호는 화면 번호(1부터), index = 번호 - 1.

function gridOf(lv: Level): string {
  const g = Array.from({ length: 6 }, () => Array(6).fill('.'))
  for (const b of lv.blocks) for (let k = 0; k < b.len; k++) g[b.dir === 'h' ? b.row : b.row + k][b.dir === 'h' ? b.col + k : b.col] = b.id
  return g.map((r) => r.join('')).join('/')
}

/**
 * 추천 경로(번호). #361 경로에서 #395(D-1202-26)가 퇴화 판 9·10·11·13·15번(위치 5·6·7·8·10)을 36~40번으로,
 * 왕복 판 30·31번(위치 22·23)을 41·42번으로 바꿨다. 26칸 그대로.
 */
const PATH_NO = [1, 2, 6, 35, 36, 37, 38, 39, 29, 40, 28, 18, 19, 20, 32, 21, 22, 23, 33, 24, 25, 41, 42, 34, 26, 27]
const SIDE_NO = [3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 30, 31]

/**
 * 새 판(번호 → par, 흔들기 200수 해결률 상한 %, 300회·시드 1). 카드 표 그대로, 단 Tangle′(30번)은 카드 1% →
 * 3%: 카드 값은 회의 단일 측정(시드 7)이고, 가장 먼 위치 후보 전부가 시드 10개 평균 3.5~4%(3000회 3%)라 1%인 위치가 없다.
 */
const NEW_LEVELS: Record<number, { par: number; cap: number }> = {
  28: { par: 11, cap: 8 },
  29: { par: 9, cap: 12 },
  30: { par: 20, cap: 3 },
  31: { par: 20, cap: 3 },
  32: { par: 13, cap: 4 },
  33: { par: 16, cap: 2 },
  34: { par: 22, cap: 0 },
  35: { par: 5, cap: 35 },
}
/** #395 대체 판(번호 → par). 탐욕 봇 0%, 41·42번은 최소 해 모양 기준까지. */
const NEW_395: Record<number, number> = { 36: 6, 37: 6, 38: 7, 39: 8, 40: 10, 41: 20, 42: 21 }
/** 생성기로 새로 만든 판(파생 판 30·31·32 제외) — 카드 공통 필터 대상. */
const GENERATED_NO = [28, 29, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42]

const rate = new Map<number, number>()
const shake = (no: number) => {
  if (!rate.has(no)) rate.set(no, shakeSolveRate(LEVELS[no - 1]))
  return rate.get(no)!
}

describe('기존 판은 바이트 그대로(#361 → #395: 범위 0~26 → 0~34)', () => {
  // 오답 검사: 기존 index 0~34의 이름·격자가 한 글자라도 바뀌거나 순서가 바뀌면 실패(main에서 잰 값).
  it('index 0~26 이름·격자 해시 = #361 이전 main', () => {
    const text = LEVELS.slice(0, 27).map((lv) => `${lv.name}|${gridOf(lv)}`).join('\n')
    expect(createHash('sha256').update(text).digest('hex')).toBe('51b776499d8bd50f059f77a84dc1f698aaed10d6704a7e83f047935fa54d7e62')
    expect(LEVEL_PAR.slice(0, 27)).toEqual([2, 2, 3, 3, 3, 4, 4, 4, 6, 6, 7, 8, 8, 8, 10, 10, 10, 12, 12, 12, 14, 15, 15, 17, 19, 25, 25])
  })

  it('index 0~34 이름·격자 해시 = #395 이전 main(#361 새 판 8개도 보호)', () => {
    const text = LEVELS.slice(0, 35).map((lv) => `${lv.name}|${gridOf(lv)}`).join('\n')
    expect(createHash('sha256').update(text).digest('hex')).toBe('79da451b76f778ad1f61054c2bf9f0e07fa8fd736109260aca1d138be6acc19b')
    expect(LEVEL_PAR.slice(27, 35)).toEqual([11, 9, 20, 20, 13, 16, 22, 5])
  })
})

describe('#361 새 판 8개는 뒤에만(index 27~34)', () => {
  it('새 판 par = 카드 표(BFS로 다시 구함)', () => {
    for (const [no, { par }] of Object.entries(NEW_LEVELS)) {
      expect(LEVEL_PAR[Number(no) - 1], `${no}번`).toBe(par)
      expect(solveBFS(LEVELS[Number(no) - 1]), `${no}번 BFS`).toBe(par)
    }
  })

  it('42판 이름·격자 서로 중복 0, 블록 ≤ 13', () => {
    expect(new Set(LEVELS.map((lv) => lv.name)).size).toBe(42)
    expect(new Set(LEVELS.map(gridOf)).size).toBe(42)
    for (const lv of LEVELS.slice(27)) expect(lv.blocks.length).toBeLessThanOrEqual(13)
  })

  // 오답 검사: 새 판 하나라도 흔들기 해결률이 상한을 넘으면 실패.
  it('새 판 흔들기 200수 해결률(300회·시드 1) ≤ 판별 상한', () => {
    const over = Object.entries(NEW_LEVELS)
      .filter(([no, { cap }]) => shake(Number(no)) > cap)
      .map(([no, { cap }]) => `${no}번 ${shake(Number(no))}% > ${cap}%`)
    expect(over).toEqual([])
  })

  it('생성한 판 공통 필터: 시작 최적 수 비율 ≤ 40%, 출구 줄 직접 방해 ≥ 2', { timeout: 60_000 }, () => {
    for (const no of GENERATED_NO) {
      const lv = LEVELS[no - 1]
      expect(optimalOpeningShare(lv), `${no}번 최적 첫 수 비율`).toBeLessThanOrEqual(40)
      expect(exitBlockers(lv), `${no}번 출구 줄 방해`).toBeGreaterThanOrEqual(2)
    }
    for (const no of [30, 31, 32]) expect(exitBlockers(LEVELS[no - 1]), `${no}번 출구 줄 방해`).toBeGreaterThanOrEqual(2)
  })

  // 퇴화 전략: '출구 줄 방해를 가장 많이 줄이는 수'만 두는 탐욕 봇이 새 판을 깨면 생각 없이 풀리는 판이다.
  it('탐욕 봇(출구 줄 방해 최소화, 200수·300회)이 새 판을 10% 넘게 깨지 못한다', () => {
    for (const no of Object.keys(NEW_LEVELS).map(Number)) {
      expect(greedySolveRate(LEVELS[no - 1]), `${no}번 탐욕 봇`).toBeLessThanOrEqual(10)
    }
  })
})

describe('#361 추천 경로', () => {
  it('경로 = 카드 순서, 42판이 모두 한 번씩(경로 26 + 곁길 16)', () => {
    expect(RECOMMENDED_PATH.map((i) => i + 1)).toEqual(PATH_NO)
    const side = LEVELS.map((_, i) => i + 1).filter((no) => !PATH_NO.includes(no))
    expect(side).toEqual(SIDE_NO)
  })

  it('경로 par는 줄지 않는다(올라갈수록 어렵게)', () => {
    const pars = RECOMMENDED_PATH.map((i) => LEVEL_PAR[i])
    for (let k = 1; k < pars.length; k++) expect(pars[k], `${PATH_NO[k]}번`).toBeGreaterThanOrEqual(pars[k - 1])
  })

  // 위치별 흔들기 상한은 아래 #395 관문. 여기서는 새 판 앞뒤 계단만: 새 판이 앞 판보다 8%p 넘게 쉬우면 실패.
  it('새 판 앞뒤는 흔들기 +8%p 안', { timeout: 60_000 }, () => {
    for (let k = 3; k < PATH_NO.length; k++) {
      const [prev, cur] = [PATH_NO[k - 1], PATH_NO[k]]
      if (NEW_LEVELS[cur] || NEW_LEVELS[prev] || NEW_395[cur] || NEW_395[prev]) expect(shake(cur), `${prev}→${cur}번`).toBeLessThanOrEqual(shake(prev) + 8)
    }
  })

  it('Next: 경로의 다음 판, 끝(27번)은 null — 1판으로 돌지 않는다', () => {
    for (let k = 0; k + 1 < RECOMMENDED_PATH.length; k++) expect(nextOnPath(RECOMMENDED_PATH[k])).toBe(RECOMMENDED_PATH[k + 1])
    expect(nextOnPath(26)).toBeNull()
    expect(isPathEnd(26)).toBe(true)
    expect(isPathEnd(34)).toBe(false)
    expect(isPathEnd(41)).toBe(false)
  })

  it('곁길 판의 Next = 앞 번호의 가장 가까운 경로 판의 다음(곁길로 다시 새지 않음)', () => {
    const nextNo = (no: number) => nextOnPath(no - 1)! + 1
    expect(SIDE_NO.map(nextNo)).toEqual([6, 6, 6, 35, 35, 35, 35, 35, 35, 35, 35, 35, 35, 35, 40, 40])
    for (const no of SIDE_NO) expect(SIDE_NO).not.toContain(nextNo(no))
  })

  it('Prev: 경로의 앞 판, 1번은 null, 곁길은 앞 번호의 경로 판', () => {
    for (let k = 1; k < RECOMMENDED_PATH.length; k++) expect(prevOnPath(RECOMMENDED_PATH[k])).toBe(RECOMMENDED_PATH[k - 1])
    expect(prevOnPath(0)).toBeNull()
    expect(prevOnPath(2)).toBe(1)
    expect(prevOnPath(16)).toBe(5)
    expect(prevOnPath(29)).toBe(28)
  })
})

// -- #395 (D-1202-26) 난도 2단계: 경로 위치별 탐욕 봇·흔들기 상한 계단 -------------------------------
// 위치 = 추천 경로의 몇 번째 판(1부터). 탐욕 봇: 1~3 면제(6번 Nudge 다리 판), 4~8 ≤ 10%, 9~ = 0%.
// 위치 4부터는 탐욕 봇을 1.5×par 수까지만 둔 값도 ≤ 10%. 흔들기: 3 ≤ 40, 4~8 ≤ 25, 9~12 ≤ 8, 13~ ≤ 4.
// 측정은 모두 200수·300회·시드 1(difficulty.ts 기본값).
function greedyCap(pos: number): number | null {
  return pos <= 3 ? null : pos <= 8 ? 10 : 0
}
function shakeCap(pos: number): number | null {
  return pos <= 2 ? null : pos === 3 ? 40 : pos <= 8 ? 25 : pos <= 12 ? 8 : 4
}

/** 경로 위치 `pos`(1부터)에 놓인 판 `lv`(최소 수 `par`)의 상한 위반 목록. 빈 배열 = 통과. */
function positionViolations(lv: Level, pos: number, par: number): string[] {
  const out: string[] = []
  const g = greedyCap(pos)
  const s = shakeCap(pos)
  if (g != null) {
    const greedy = greedySolveRate(lv)
    if (greedy > g) out.push(`위치 ${pos}(${lv.name}) 탐욕 ${greedy}% > ${g}%`)
    const short = greedySolveRate(lv, { cap: Math.floor(1.5 * par) })
    if (short > 10) out.push(`위치 ${pos}(${lv.name}) 탐욕 1.5×par ${short}% > 10%`)
  }
  if (s != null) {
    const shake = shakeSolveRate(lv)
    if (shake > s) out.push(`위치 ${pos}(${lv.name}) 흔들기 ${shake}% > ${s}%`)
  }
  return out
}

describe('#395 경로 위치별 탐욕·흔들기 상한(D-1202-26)', () => {
  // 오답 검사: main 경로(퇴화 판 9·10·11·13·15번이 위치 5·6·7·8·10)는 여기서 실패한다.
  // 위치마다 따로 돈다(한 테스트에 몰면 부하 큰 로컬에서 워커 RPC 시간 초과).
  it.each(PATH_NO.map((no, k) => [k + 1, no]))('경로 위치 %i(%i번) 상한 안', (pos, no) => {
    expect(positionViolations(LEVELS[no - 1], pos, LEVEL_PAR[no - 1])).toEqual([])
  })

  // 오답 검사: 손으로 만든 탐욕 퇴화 판(출구 줄 막대 둘을 그냥 치우면 풀리는 판)을 위치 4 이후 어디에 넣어도 관문에서 떨어진다.
  const degenerate = parseGrid(99, 'Hand Greedy', ['...A..', '...A.B', 'XX.A.B', '....CB', '....C.', 'DDD...'])
  it('손으로 만든 퇴화 판은 탐욕 봇에 10% 넘게 깨진다', () => {
    expect(greedySolveRate(degenerate)).toBeGreaterThan(10)
  })
  it.each(Array.from({ length: 23 }, (_, k) => k + 4))('손 퇴화 판을 경로 위치 %i에 넣으면 관문 실패', (pos) => {
    const v = positionViolations(degenerate, pos, solveBFS(degenerate)!)
    expect(v.some((x) => x.startsWith(`위치 ${pos}(Hand Greedy) 탐욕`)), v.join(', ')).toBe(true)
  })
})

describe('#395 대체 판 7개(index 35~41 = 36~42번)', () => {
  it('뒤에만 붙고 par = 카드 표(BFS로 다시 구함), 42판', () => {
    expect(LEVELS).toHaveLength(42)
    for (const [no, par] of Object.entries(NEW_395)) {
      expect(LEVEL_PAR[Number(no) - 1], `${no}번`).toBe(par)
      expect(solveBFS(LEVELS[Number(no) - 1]), `${no}번 BFS`).toBe(par)
    }
  })

  // 오답 검사: 대체 판이 탐욕 봇에 한 번이라도 깨지면 실패(퇴화 판을 퇴화 판으로 바꾸는 것 방지).
  it('탐욕 봇(200수·300회·시드 1) 0%', { timeout: 60_000 }, () => {
    for (const no of Object.keys(NEW_395).map(Number)) expect(greedySolveRate(LEVELS[no - 1]), `${no}번 탐욕 봇`).toBe(0)
  })

  // 오답 검사: 30·31번처럼 같은 블록 왕복 노동으로 채운 긴 판이면 실패.
  it('41·42번(30·31 자리) 최소 해 모양: 방향 전환 ≤ par 30%, 제자리 복귀 ≤ par 10%, 최다 이동 ≤ 3, 움직이는 블록 ≥ 12, 흔들기 ≤ 3', () => {
    for (const no of [41, 42]) {
      const par = NEW_395[no]
      const sh = solutionShape(LEVELS[no - 1])!
      expect(sh.reversals, `${no}번 방향 전환`).toBeLessThanOrEqual(Math.floor(par * 0.3))
      expect(sh.returns, `${no}번 제자리 복귀`).toBeLessThanOrEqual(Math.floor(par * 0.1))
      expect(sh.maxPerBlock, `${no}번 최다 이동`).toBeLessThanOrEqual(3)
      expect(sh.movedBlocks, `${no}번 움직이는 블록`).toBeGreaterThanOrEqual(12)
      expect(shake(no), `${no}번 흔들기`).toBeLessThanOrEqual(3)
    }
    // 측정이 맞는지: 바꾼 30번 Bramble은 같은 기준에서 떨어진다(방향 전환 7 > 6, 복귀 7 > 2, 최다 4 > 3).
    const old = solutionShape(LEVELS[29])!
    expect(old.reversals > 6 && old.returns > 2 && old.maxPerBlock > 3).toBe(true)
  })
})

// #470(D-1204-03 7): #395가 경로에서 뺀 판(index 8·9·10·12·14·29·30)의 옛 기록을 가진 재방문자.
describe('#470 Next = 경로에서 아직 안 깬 첫 판', () => {
  const OLD_PATH = [0, 1, 5, 34, 8, 9, 10, 12, 28, 14, 27, 17, 18, 19, 31, 20, 21, 22, 32, 23, 24, 29, 30, 33, 25, 26]
  const oldBest = () => Object.fromEntries(OLD_PATH.map((i) => [i, 99])) as Record<number, number>

  // 오답 검사: #419 main의 nextOnPath(14) = 34(이미 깬 Side Gate)로 되돌아가면 실패.
  it('옛 저장값 {"best":{"8":6,"14":10,…},"cur":14} → 36번(index 35)', () => {
    const best = { ...oldBest(), 8: 6, 14: 10 }
    expect(nextOnPath(14)).toBe(34)
    expect(nextUnsolvedOnPath(14, best)).toBe(35)
    for (const side of [8, 9, 10, 12, 14]) expect(nextUnsolvedOnPath(side, best), `index ${side}`).toBe(35)
    // 뒤쪽 빠진 판(30·31번)은 앞 번호 경로 판(29번)의 다음 칸부터 앞으로: 첫 미해결 40번(index 39)
    expect(nextUnsolvedOnPath(29, best)).toBe(39)
    expect(nextUnsolvedOnPath(30, best)).toBe(39)
    // 앞쪽 미해결이 모두 끝나면 뒤에서 남은 판으로
    const allButTail = { ...best, 35: 9, 36: 9, 37: 9, 38: 9, 39: 9 }
    expect(nextUnsolvedOnPath(14, allButTail)).toBe(40)
    expect(nextUnsolvedOnPath(33, { ...best, 40: 9, 41: 9 })).toBe(35) // 경로 뒤가 다 깨졌으면 앞의 미해결로
  })

  it('처음 방문자: 경로를 차례로 깨면 Next 순서는 nextOnPath와 같다(diff 0), 경로 끝은 null', () => {
    const best: Record<number, number> = {}
    for (let k = 0; k < RECOMMENDED_PATH.length; k++) {
      const at = RECOMMENDED_PATH[k]
      expect(nextUnsolvedOnPath(at, best), `풀기 전 ${at}`).toBe(nextOnPath(at))
      best[at] = 9
      expect(nextUnsolvedOnPath(at, best), `푼 뒤 ${at}`).toBe(nextOnPath(at))
    }
    expect(nextUnsolvedOnPath(26, {})).toBeNull()
    // 기록이 없으면 곁길 판도 기존 규칙 그대로
    for (let i = 0; i < LEVELS.length; i++) expect(nextUnsolvedOnPath(i, {}), `index ${i}`).toBe(nextOnPath(i))
  })

  it('건너뛰기(안 깬 판에서 Next)는 앞으로 — 뒤로 튕기지 않는다', () => {
    expect(nextUnsolvedOnPath(0, {})).toBe(1)
    expect(nextUnsolvedOnPath(1, {})).toBe(5)
    expect(nextUnsolvedOnPath(5, { 0: 2 })).toBe(34)
  })

  it('새 판 문구 수: 빠진 판 기록이 있을 때만, 아직 안 깬 #395 대체 판 수', () => {
    expect(pathAddedUnsolved({})).toBe(0)
    expect(pathAddedUnsolved({ 0: 2, 26: 25 })).toBe(0)
    expect(pathAddedUnsolved(oldBest())).toBe(7)
    expect(pathAddedUnsolved({ ...oldBest(), 35: 9, 40: 9 })).toBe(5)
    expect(pathAddedUnsolved({ 8: 6, 35: 9, 36: 9, 37: 9, 38: 9, 39: 9, 40: 9, 41: 9 })).toBe(0)
  })
})
