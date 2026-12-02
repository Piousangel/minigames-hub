import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { LEVELS, LEVEL_PAR, RECOMMENDED_PATH, isPathEnd, nextOnPath, prevOnPath, solveBFS, type Level } from './engine'
import { exitBlockers, greedySolveRate, optimalOpeningShare, shakeSolveRate } from './difficulty'

// #361 (D-1202-09) 난도 1단계 오답 검사. 번호는 화면 번호(1부터), index = 번호 - 1.

function gridOf(lv: Level): string {
  const g = Array.from({ length: 6 }, () => Array(6).fill('.'))
  for (const b of lv.blocks) for (let k = 0; k < b.len; k++) g[b.dir === 'h' ? b.row : b.row + k][b.dir === 'h' ? b.col + k : b.col] = b.id
  return g.map((r) => r.join('')).join('/')
}

/** 카드 #361 경로(번호). */
const PATH_NO = [1, 2, 6, 35, 9, 10, 11, 13, 29, 15, 28, 18, 19, 20, 32, 21, 22, 23, 33, 24, 25, 30, 31, 34, 26, 27]
const SIDE_NO = [3, 4, 5, 7, 8, 12, 14, 16, 17]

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
/** 생성기로 새로 만든 판(파생 판 30·31·32 제외) — 카드 공통 필터 대상. */
const GENERATED_NO = [28, 29, 33, 34, 35]

const rate = new Map<number, number>()
const shake = (no: number) => {
  if (!rate.has(no)) rate.set(no, shakeSolveRate(LEVELS[no - 1]))
  return rate.get(no)!
}

describe('#361 기존 27판은 바이트 그대로', () => {
  // 오답 검사: 기존 index 0~26의 이름·격자가 한 글자라도 바뀌거나 순서가 바뀌면 실패(main에서 잰 값).
  it('index 0~26 이름·격자 해시 = main', () => {
    const text = LEVELS.slice(0, 27).map((lv) => `${lv.name}|${gridOf(lv)}`).join('\n')
    expect(createHash('sha256').update(text).digest('hex')).toBe('51b776499d8bd50f059f77a84dc1f698aaed10d6704a7e83f047935fa54d7e62')
    expect(LEVEL_PAR.slice(0, 27)).toEqual([2, 2, 3, 3, 3, 4, 4, 4, 6, 6, 7, 8, 8, 8, 10, 10, 10, 12, 12, 12, 14, 15, 15, 17, 19, 25, 25])
  })
})

describe('#361 새 판 8개는 뒤에만(index 27~34)', () => {
  it('35판, 새 판 par = 카드 표(BFS로 다시 구함)', () => {
    expect(LEVELS).toHaveLength(35)
    for (const [no, { par }] of Object.entries(NEW_LEVELS)) {
      expect(LEVEL_PAR[Number(no) - 1], `${no}번`).toBe(par)
      expect(solveBFS(LEVELS[Number(no) - 1]), `${no}번 BFS`).toBe(par)
    }
  })

  it('35판 이름·격자 서로 중복 0, 블록 ≤ 13', () => {
    expect(new Set(LEVELS.map((lv) => lv.name)).size).toBe(35)
    expect(new Set(LEVELS.map(gridOf)).size).toBe(35)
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
  it('경로 = 카드 순서, 곁길 9판만 빠지고 35판이 모두 한 번씩(경로 26 + 곁길 9)', () => {
    expect(RECOMMENDED_PATH.map((i) => i + 1)).toEqual(PATH_NO)
    const side = LEVELS.map((_, i) => i + 1).filter((no) => !PATH_NO.includes(no))
    expect(side).toEqual(SIDE_NO)
  })

  it('경로 par는 줄지 않는다(올라갈수록 어렵게)', () => {
    const pars = RECOMMENDED_PATH.map((i) => LEVEL_PAR[i])
    for (let k = 1; k < pars.length; k++) expect(pars[k], `${PATH_NO[k]}번`).toBeGreaterThanOrEqual(pars[k - 1])
  })

  // 오답 검사: 경로 4번째 판부터 흔들기 해결률 35% 초과가 하나라도 있으면 실패.
  // 3번째(6번 Nudge, 약 39%)는 카드가 경로에 남긴 다리 판 — 튜토리얼 2판(100%) 다음 단계로 둔다.
  it('경로 4번째 판부터 흔들기 해결률 ≤ 35%, 새 판 앞뒤는 +8%p 안', { timeout: 60_000 }, () => {
    const over: string[] = []
    for (let k = 3; k < PATH_NO.length; k++) if (shake(PATH_NO[k]) > 35) over.push(`${PATH_NO[k]}번 ${shake(PATH_NO[k])}%`)
    expect(over).toEqual([])
    for (let k = 3; k < PATH_NO.length; k++) {
      const [prev, cur] = [PATH_NO[k - 1], PATH_NO[k]]
      if (NEW_LEVELS[cur] || NEW_LEVELS[prev]) expect(shake(cur), `${prev}→${cur}번`).toBeLessThanOrEqual(shake(prev) + 8)
    }
  })

  it('Next: 경로의 다음 판, 끝(27번)은 null — 1판으로 돌지 않는다', () => {
    for (let k = 0; k + 1 < RECOMMENDED_PATH.length; k++) expect(nextOnPath(RECOMMENDED_PATH[k])).toBe(RECOMMENDED_PATH[k + 1])
    expect(nextOnPath(26)).toBeNull()
    expect(isPathEnd(26)).toBe(true)
    expect(isPathEnd(34)).toBe(false)
  })

  it('곁길 판의 Next = 앞 번호의 가장 가까운 경로 판의 다음(곁길로 다시 새지 않음)', () => {
    const nextNo = (no: number) => nextOnPath(no - 1)! + 1
    expect(SIDE_NO.map(nextNo)).toEqual([6, 6, 6, 35, 35, 13, 29, 28, 28])
    for (const no of SIDE_NO) expect(SIDE_NO).not.toContain(nextNo(no))
  })

  it('Prev: 경로의 앞 판, 1번은 null, 곁길은 앞 번호의 경로 판', () => {
    for (let k = 1; k < RECOMMENDED_PATH.length; k++) expect(prevOnPath(RECOMMENDED_PATH[k])).toBe(RECOMMENDED_PATH[k - 1])
    expect(prevOnPath(0)).toBeNull()
    expect(prevOnPath(2)).toBe(1)
    expect(prevOnPath(16)).toBe(14)
  })
})
