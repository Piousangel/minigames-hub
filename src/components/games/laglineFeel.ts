/**
 * Lagline 끝나는 순간(카드 797): 부딪힌 칸과 거기로 데려간 명령을 판 위에 먼저 보이고 결과 창은 RESULT_DELAY_MS 뒤.
 * 화면 전용 순수 함수 — 엔진 상태를 읽기만 한다(엔진·점수·저장 diff 0).
 */

/** 끝 → 결과 창(ms). 붉은 번쩍임(0.5초)·흔들림(0.38초)이 끝난 뒤 */
export const RESULT_DELAY_MS = 700

const CMD_WORD = { left: 'left', right: 'right', jump: 'jump', stay: 'stay' } as const

export interface DeathMark {
  /** 부딪힌 칸(0..4) — 플레이어가 선 줄(맨 아래) */
  lane: number
  /** 칸 위 이름표: 무엇에 부딪혔는지 */
  label: string
  /** 그 칸으로 데려간 명령(몇 박 전에 넣은 것) */
  cause: string
}

/** 죽은 판이면 부딪힌 칸 표시, 아니면 null. lag = 그 순간 큐 길이(명령이 실행되기까지 박 수). */
export function deathMark(
  status: string,
  deathCause: 'wall' | 'hurdle' | null,
  tick: { to: number; cmd: keyof typeof CMD_WORD } | null,
  lag: number,
): DeathMark | null {
  if (status !== 'dead' || !tick) return null
  const what = deathCause === 'hurdle' ? 'Hurdle' : 'Wall'
  return { lane: tick.to, label: `${what}!`, cause: `${CMD_WORD[tick.cmd]} · queued ${lag} beats ago` }
}
