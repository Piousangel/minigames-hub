/**
 * Slime Slide 측정(#493) — 실제 엔진·측정 도구(slime/measure randomRate·humanBotRate, 오늘 판 6단계)로
 *  1) 무작위 선(웨이포인트 3~5개를 판 전체에서 고르게, 게임 입구 파이프라인 그대로) 도착률,
 *  2) 화면 추천 길(SHOWN_HINT_OVERRIDES ?? STAGE_HINTS)을 손떨림 σ px로 흔들어 그린 사람형 봇 도착률을 잰다(시드 고정).
 * 재는 판 = 12-14 교체 뒤 판(`planForDay(CUTOVER_START)`, 4단계 s-steps·5단계 b-isle — #473). 교체 구간은 끝이 없어(CUTOVER_END null)
 * 그날부터 매일 이 6단계다. 되돌리기(CUTOVER_END)를 하면 이 줄도 기존 판으로 바꿔 다시 잰다.
 * 실행: npx tsx scripts/measure/slime-slide.mts
 */
import { CUTOVER_START, planForDay } from '@/lib/games/slime/plan'
import { STAGE_HINTS } from '@/lib/games/slime/stages'
import { SHOWN_HINT_OVERRIDES } from '@/lib/games/slime/guide'
import { HUMAN_SEED, RANDOM_SEED, hintWorks, humanBotRate, randomRate } from '@/lib/games/slime/measure'

/** 무작위 선 표본(원 측정 6,000 → 3,000), 사람형 봇 표본(원 200 그대로) */
export const N_SLIME_RANDOM = 3000
export const N_SLIME_HUMAN = 200

export function measureSlime() {
  const stages = planForDay(CUTOVER_START).map((st) => {
    const wp = SHOWN_HINT_OVERRIDES[st.id] ?? STAGE_HINTS[st.id]
    return {
      randomPct: (100 * randomRate(st, N_SLIME_RANDOM, RANDOM_SEED).p).toFixed(1),
      hintWorks: hintWorks(st, wp),
      steady6Pct: (100 * humanBotRate(st, wp, 6, N_SLIME_HUMAN, HUMAN_SEED, true)).toFixed(1),
      shaky12Pct: (100 * humanBotRate(st, wp, 12, N_SLIME_HUMAN, HUMAN_SEED, true)).toFixed(1),
      wobbly20Pct: (100 * humanBotRate(st, wp, 20, N_SLIME_HUMAN, HUMAN_SEED, true)).toFixed(1),
    }
  })
  return { stagesCount: stages.length, randomLines: N_SLIME_RANDOM, humanRuns: N_SLIME_HUMAN, stages }
}
