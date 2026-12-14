/**
 * Sunflower Drop 분석 이벤트(#655 기준 2 — 계측과 공개는 같은 배포). `sendHit`만 쓴다:
 * `recordResult`는 `stats:<slug>` 저장 키를 새로 쓰므로 쓰지 않는다(Garden Turf와 같은 이유, 새 저장 키 0).
 * - 시작: 한 판(같은 정원의 한 번의 도전)에서 첫 점프를 할 때 1회.
 * - 끝: 그 판이 끝날 때 1회 — 핌 'win', 시듦·판 밖·세 번 다 씀 'lose'(END_EVENTS 기본값과 같은 이름).
 * - 재시도: 점프를 한 번 이상 한 정원을 처음부터 다시 할 때 1회(같은 정원 다시).
 * 이름·slug는 scripts/metrics-breakdown.mjs WATCH_SLUGS 항목과 같아야 한다(테스트가 대조).
 */
export const DROP_SLUG = 'sunflower-drop'
export const DROP_START = 'sunflower_start'
export const DROP_RETRY = 'sunflower_retry'

export type DropStatus = 'aim' | 'bloom' | 'fail'

/** 한 판(도전)의 이벤트 표시 상태. 판을 새로 열면 FRESH로 돌아간다. */
export interface AttemptMark {
  started: boolean
  ended: boolean
}
export const FRESH: AttemptMark = { started: false, ended: false }

/** 점프 1번 뒤 보낼 이벤트와 새 표시. status = 이 점프 뒤 판 상태. */
export function shotEvents(mark: AttemptMark, status: DropStatus): { events: string[]; mark: AttemptMark } {
  const events: string[] = []
  let { started, ended } = mark
  if (!started) {
    started = true
    events.push(DROP_START)
  }
  if (status !== 'aim' && !ended) {
    ended = true
    events.push(status === 'bloom' ? 'win' : 'lose')
  }
  return { events, mark: { started, ended } }
}

/** 판을 다시 열 때 보낼 이벤트. 같은 정원이고 이번 도전에서 한 번이라도 점프했으면 재시도. */
export function resetEvents(mark: AttemptMark, sameBoard: boolean): string[] {
  return sameBoard && mark.started ? [DROP_RETRY] : []
}
