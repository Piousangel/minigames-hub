/**
 * 이미 공개된 판 보호(#449 리뷰 — #411 미래 슬롯 교체가 12-12 뒤에 머지되는 사고).
 *
 * 공개된 판 = 배포된 main의 풀. 그래서 기준은 저장소 안의 지문이 아니라 **기준 브랜치(origin/main)의 sproutPool.ts**다.
 * 오늘(UTC)까지 공개된 슬롯과 내일 슬롯(열린 탭이 자정을 넘김 — `REVISED_FROM ≥ 머지 UTC일 +2`, D-1203-04 5)은
 * 기준과 한 바이트도 달라지면 안 된다. 풀을 다시 쓰는 PR은 머지 전 CI에서 이 시계로 다시 재야 한다.
 * - PR CI(ci.yml)는 `origin/main`을 받아 둔다. main push(deploy.yml)에서는 기준 = HEAD라 변화 0.
 * - 기준을 못 읽으면 건너뛰지 않고 실패한다(조용히 초록이 되지 않게).
 */
import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { todayUTC } from '@/lib/dailyDate'
import { DAILY_POOL, POOL_SIZE, dateAt, daysSinceEpoch } from './daily'

const POOL_PATH = 'src/lib/games/sproutsums/sproutPool.ts'
const BASE_REF = `origin/${process.env.GITHUB_BASE_REF || 'main'}`

/** 바뀌면 안 되는 슬롯 수: EPOCH ~ 오늘(공개됨) + 내일. 풀이 한 바퀴 돌면 전부. */
function frozenSlotCount(today: string): number {
  return Math.min(POOL_SIZE, Math.max(0, daysSinceEpoch(today) + 2))
}

/** 공개됐거나 내일 공개될 슬롯 중 기준과 다른 슬롯의 날짜. */
function changedFrozenSlots(base: readonly string[], pool: readonly string[], today: string): string[] {
  const out: string[] = []
  for (let i = 0; i < frozenSlotCount(today); i++) if (base[i] !== pool[i]) out.push(dateAt(i))
  return out
}

function parsePoolSource(src: string): string[] {
  return [...src.matchAll(/^\s*'([^']+)',?\s*$/gm)].map((m) => m[1])
}

function readBasePool(): string[] {
  let src: string
  try {
    src = execFileSync('git', ['show', `${BASE_REF}:${POOL_PATH}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  } catch (e) {
    throw new Error(`기준 풀(${BASE_REF}:${POOL_PATH})을 못 읽었다 — 'git fetch origin main' 뒤 다시 돌린다. ${(e as Error).message}`)
  }
  return parsePoolSource(src)
}

describe('이미 공개된 판은 바뀌지 않는다(기준 브랜치 풀 대조)', () => {
  it(`오늘(UTC)까지와 내일 슬롯이 ${BASE_REF} 풀과 같다`, () => {
    const base = readBasePool()
    expect(base).toHaveLength(POOL_SIZE)
    const today = todayUTC()
    expect({ today, changed: changedFrozenSlots(base, DAILY_POOL, today) }).toEqual({ today, changed: [] })
  })

  it('파서: 현재 풀 원문을 그대로 읽는다', () => {
    const src = `export const DAILY_POOL: readonly string[] = [\n${DAILY_POOL.map((b) => `  '${b}',`).join('\n')}\n]\n`
    expect(parsePoolSource(src)).toEqual(DAILY_POOL)
  })

  // 오답 검사(고정 날짜): 기준과 슬롯 k만 다른 풀 — k가 '오늘 + 1' 이하이면 잡고, 그 뒤면 통과시킨다.
  const mutated = (k: number) => DAILY_POOL.map((b, i) => (i === k ? `${b}x` : b))
  it.each([
    // [오늘(UTC), 바꾼 슬롯, 잡혀야 하는 날짜]
    ['2026-12-10', 9, []], // 12-12 슬롯을 12-10에 머지 → 허용(D-1203-04: 머지 UTC일 +2)
    ['2026-12-11', 9, ['2026-12-12']], // 하루 늦음 → 내일 판이 바뀜
    ['2026-12-13', 9, ['2026-12-12']], // 이미 공개된 판이 바뀜
    ['2026-12-13', 11, ['2026-12-14']], // 내일 판
    ['2026-12-13', 12, []], // 12-15 슬롯은 아직 이틀 뒤
    ['2026-12-09', 0, ['2026-12-03']], // 출시 판
    ['2026-12-02', 0, ['2026-12-03']], // 열리기 전날에도 내일(#1)은 잠근다
    ['2027-12-31', 363, [dateAt(363)]], // 한 바퀴 돈 뒤에는 전부 잠김
  ] as const)('오늘 %s, 슬롯 %i를 바꾸면 %j', (today, k, want) => {
    expect(changedFrozenSlots(DAILY_POOL, mutated(k), today)).toEqual(want)
  })
})
