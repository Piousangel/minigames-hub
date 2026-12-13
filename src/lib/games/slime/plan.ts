/**
 * 말랑 미끄럼길 날짜 분기 틀(#382, D-1203-03·D-1203-15). **그날 어떤 판을 쓰는가의 단일 출처** — 클라(GameSlimeSlide·SlimeProto)와
 * 서버 검증(verify.ts → worker)이 모두 `planForDay(day)`만 거친다. 같은 날짜 문자열이면 어느 쪽에서든 같은 판이 나온다.
 *
 * 규칙
 * - 판은 칸(slot) 단위로만 바꾼다. 칸 수는 늘거나 줄지 않는다 → 저장값(`slime:daily2:<날짜>` 위치 배열)의 칸 의미가 날짜 안에서 고정.
 * - 교체 구간은 [CUTOVER_START, CUTOVER_END) — 현지 날짜 'YYYY-MM-DD' 문자열 비교(사전순 = 날짜순). 구간 밖 날짜는 `SLIME_STAGES` 그대로.
 * - 교체 칸(#473): 12-14부터 4단계 칸 = s-steps, 5단계 칸 = b-isle(#381 판). 12-13 이전 날짜는 기존 판이고 엔진 골든은 diff 0.
 *
 * 되돌리기(1줄): `CUTOVER_END`를 **내일 이후** 날짜로 바꿔 머지한다. 그날부터 기존 판으로 돌아가고, 이미 지난 교체 날짜의 판(저장·공유·제출)은
 * 그대로다. 오늘 날짜를 넣으면 오늘 하던 사람의 저장 칸이 다른 판으로 바뀌므로 넣지 않는다(테스트가 START < END를 지킨다).
 */
import { C4_STEPS } from './stage4Candidate'
import { C5_ISLE } from './stage5Candidate'
import { SLIME_STAGES } from './stages'
import type { Stage } from './types'

/** 칸 하나 교체: `slot`(0부터) 칸을 `stage`로. */
export interface SlotSwap {
  slot: number
  stage: Stage
}
/** 교체 구간 하나: start ≤ day < end(end가 null이면 끝없음). */
export interface Cutover {
  start: string
  end: string | null
  swaps: SlotSwap[]
}

/** 교체 시작일(현지 날짜). 12-14(월) — D-1202-14. */
export const CUTOVER_START = '2026-12-14'
/** 되돌리기 1줄: null = 계속 교체 판. 'YYYY-MM-DD'(내일 이후) = 그날부터 기존 판. */
export const CUTOVER_END: string | null = null
/** 교체할 칸(#473, 12-08 판정 통과 칸): 4단계 칸 = s-steps, 5단계 칸 = b-isle. 비우면 교체 없음. */
export const CUTOVER_SWAPS: SlotSwap[] = [{ slot: 3, stage: C4_STEPS }, { slot: 4, stage: C5_ISLE }]

export const CUTOVERS: Cutover[] = [{ start: CUTOVER_START, end: CUTOVER_END, swaps: CUTOVER_SWAPS }]

/** 하루 판의 칸 수(날짜와 무관하게 같다 — 칸 단위 교체만 허용). */
export const PLAN_SIZE = SLIME_STAGES.length

const inRange = (day: string, c: Cutover): boolean => day >= c.start && (c.end === null || day < c.end)

/** `base` 판에 날짜에 맞는 교체를 적용한 판. 칸 번호가 범위 밖이면 무시한다(칸 수 불변). 순수 함수(테스트가 가짜 표를 넣는다). */
export function planWith(day: string, base: Stage[], cutovers: Cutover[]): Stage[] {
  let plan = base
  for (const c of cutovers) {
    if (!inRange(day, c) || c.swaps.length === 0) continue
    plan = plan.slice()
    for (const s of c.swaps) if (Number.isInteger(s.slot) && s.slot >= 0 && s.slot < plan.length) plan[s.slot] = s.stage
  }
  return plan
}

/**
 * 그날의 스테이지 순서(현지 날짜). 클라와 서버가 같은 함수를 쓴다.
 * 구간 판정은 문자열 사전순 비교라 형식이 틀린 날짜는 값에 따라 갈린다('' → 기존 판, 'x'·'9999-99-99' → 교체 판).
 * 서버는 `dayAcceptable`(worker/index.ts)로 먼저 거르고, 클라는 `todayLocal()`(0 채운 YYYY-MM-DD)과 마운트 전 ''만 넘긴다.
 */
export const planForDay = (day: string): Stage[] => planWith(day, SLIME_STAGES, CUTOVERS)

/** 그날 판의 스테이지 id 목록(제출 v:3 `ids`). */
export const planIds = (day: string): string[] => planForDay(day).map((s) => s.id)

/**
 * 분기 틀 이전 번들이 본 판(항상 `SLIME_STAGES`). 제출 v:2는 그날 판이 이것과 같을 때만 이 판으로 재생한다(verify.ts planForSubmit).
 * 저장값의 `sid` 없는 시도도 이 판의 칸으로 본다(daily.ts parseProgress).
 */
export const LEGACY_V2_PLAN: Stage[] = SLIME_STAGES
