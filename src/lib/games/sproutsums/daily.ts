/**
 * Sprout Sums 오늘의 화단 — 날짜(UTC 'YYYY-MM-DD')로 정해지는 하루 한 판(#383).
 *
 * 판은 날짜 시드(dailySeed → mulberry32)로 생성기가 뽑은 364판 풀(DAILY_POOL, sproutPool.ts)에서 고른다.
 * 364 = 52주라 풀을 한 바퀴 돌아도 요일 ↔ K 밴드가 어긋나지 않는다. 풀 전체는 gate.test.ts가 전수 재계산한다.
 * 요일 밴드(브리프 3장 6): 월·화 K=2, 수·목·금 K=3, 토·일 K=4.
 * 풀 관문 '요일별 탐욕 봇 검사 수 p90 ≤ 30'은 슬롯 상한으로 지킨다 — 13주에 1주(요일마다 52판 중 4판)는 일부러
 * 검사 수 31~40판을 넣어 아래쪽 덩굴도 정답이 될 수 있게 둔다(위에서만 찾으면 된다는 꼼수 방지).
 *
 * 순수 모듈: Date.now·Math.random 없음. 날짜 문자열은 컴포넌트가 todayUTC()로 읽어 넘긴다.
 */
import { dailySeed, mulberry32 } from '@/lib/games/equate/engine'
import { VINES, isJumpVine, parseBoard, solve, type SproutBoard } from './engine'
import { GATE, generateBoard, greedyChecks, maxSharedPots, pinchVines } from './generator'
import { DAILY_POOL } from './sproutPool'

export { DAILY_POOL }

/** 풀 0번 판 날짜 = 출시일. D-1202-15(12-17) → 오너 12-02 당김(12-05 토) → 오너 12-03 '오늘 오후 공개'로 12-03(목). */
export const DAILY_EPOCH = '2026-12-03'
export const POOL_SIZE = 364
const DAY_MS = 86_400_000
const ISO = /^\d{4}-\d{2}-\d{2}$/

/** 요일(UTC, 0=일) → 해 수 K. */
export const DAILY_K: Readonly<Record<number, number>> = { 0: 4, 1: 2, 2: 2, 3: 3, 4: 3, 5: 3, 6: 4 }

function dayNumber(date: string): number | null {
  if (!ISO.test(date)) return null
  const t = Date.parse(`${date}T00:00:00Z`)
  return Number.isNaN(t) ? null : Math.round(t / DAY_MS)
}

/** EPOCH부터 지난 UTC 일수(이전은 음수). 잘못된 날짜는 0. */
export function daysSinceEpoch(date: string): number {
  const d = dayNumber(date)
  return d === null ? 0 : d - (dayNumber(DAILY_EPOCH) as number)
}

export function dateAt(index: number): string {
  return new Date(((dayNumber(DAILY_EPOCH) as number) + index) * DAY_MS).toISOString().slice(0, 10)
}

/**
 * EPOCH 이전 가드(코디네이터 12-02 결함 ①): 날짜는 UTC라 12-05 07:07 KST 머지 직후에도 한국은 09시까지 UTC 12-04다.
 * 가드가 없으면 그 사이 −1일이 풀 끝(363번 판)으로 감겨 다른 판이 '#1'로 보이고, 09시에 진짜 #1을 풀면 연속이 2가 된다.
 * 그래서 EPOCH 이전(과 잘못된 날짜)은 '아직 안 열림' — 화면은 데일리 진입을 막고(여는 시각 카운트다운), 기록·연속을 쓰지 않는다.
 */
export function isDailyOpen(date: string): boolean {
  return dayNumber(date) !== null && daysSinceEpoch(date) >= 0
}

/** 그날의 풀 인덱스(0..363). 열리기 전 날짜는 감기지 않고 0(= #1 판)에 묶는다. */
export function dailyIndex(date: string): number {
  if (!isDailyOpen(date)) return 0
  return daysSinceEpoch(date) % POOL_SIZE
}

/** 화면 번호 '#n'(EPOCH = #1, 이전 날짜는 1). */
export function dailyNumber(date: string): number {
  return Math.max(1, daysSinceEpoch(date) + 1)
}

export function weekdayAt(index: number): number {
  return new Date(((dayNumber(DAILY_EPOCH) as number) + index) * DAY_MS).getUTCDay()
}

export function dailyWeekday(date: string): number {
  return weekdayAt(dailyIndex(date))
}

export function kAt(index: number): number {
  return DAILY_K[weekdayAt(index)]
}

/** 슬롯의 탐욕 검사 수 범위: 13주에 1주는 31~40, 나머지는 ≤ 30. */
export function greedyBandAt(index: number): readonly [number, number] {
  return Math.floor(index / 7) % 13 === 12 ? [GATE.greedyP90Max + 1, 40] : [1, GATE.greedyP90Max]
}

/**
 * 출시 슬롯(0 = 12-03 #1 목, 1 = 12-04 #2 금) 상향 조건(D-1202-19 8-(a)): 첫 화면 혼동을 줄이려고 탐욕 검사 ≤ 24, 점프 정답 ≤ 1.
 * 같은 날짜 시드로 이어 뽑아 처음 맞는 판을 쓴다 — 나머지 슬롯(2..363)의 판은 바뀌지 않는다(gate.test가 지문으로 고정).
 */
export const LAUNCH_SLOTS = { count: 2, greedyMax: 24, jumpMax: 1 } as const

export function jumpSolutions(b: SproutBoard): number {
  return solve(b).filter((v) => isJumpVine(VINES[v])).length
}

/**
 * 미래 슬롯 교체(D-1203-04 5, #411): 이 슬롯부터 '두 정답이 함께 쓰는 화분 ≤ 1 · 끼임 덩굴 0'을 더한다.
 * 9 = 2026-12-12(UTC) — 생성기 머지(12-10 12:30 KST 이후 = UTC 12-10) +2일. 머지가 늦어지면 머지 UTC일 +2 이상으로 올린다
 * (열린 탭의 저장 기록이 다른 판 덩굴 번호와 섞이지 않게 — parseRecord는 판과 대조하지 않는다).
 * 앞 슬롯(0..8 — 출시 2판 + 판정 창 12-05~11)은 바이트 불변(gate.test 지문 두 구간).
 */
export const REVISED_FROM = 9
export const REVISED_SLOTS = { sharedMax: 1, pinchMax: 0 } as const

export function meetsRevised(b: SproutBoard): boolean {
  const s = solve(b)
  return maxSharedPots(s) <= REVISED_SLOTS.sharedMax && pinchVines(b, s).length <= REVISED_SLOTS.pinchMax
}

/**
 * 슬롯 i의 판을 날짜 시드로 생성(풀 조립 스크립트·결정성 테스트가 쓴다).
 * 상향 조건(출시 슬롯·미래 슬롯)에 안 맞으면 같은 날짜 시드로 이어 뽑는다. `legacy`는 #411 전 규칙(재현 테스트용).
 */
export function generateSlot(index: number, opts: { legacy?: boolean } = {}): SproutBoard | null {
  const rng = mulberry32(dailySeed(`sprout-sums:${dateAt(index)}`))
  const k = kAt(index)
  for (;;) {
    const b = generateBoard(rng, k, { greedy: greedyBandAt(index) })
    if (!b) return b
    if (index < LAUNCH_SLOTS.count) {
      if (greedyChecks(solve(b)) <= LAUNCH_SLOTS.greedyMax && jumpSolutions(b) <= LAUNCH_SLOTS.jumpMax) return b
    } else if (index < REVISED_FROM || opts.legacy || meetsRevised(b)) return b
  }
}

export function dailyBoard(date: string): SproutBoard {
  return parseBoard(DAILY_POOL[dailyIndex(date)])
}

export function dailyK(date: string): number {
  return kAt(dailyIndex(date))
}

export function dailyDifficulty(date: string): 'Easy' | 'Medium' | 'Hard' {
  const k = dailyK(date)
  return k <= 2 ? 'Easy' : k === 3 ? 'Medium' : 'Hard'
}
