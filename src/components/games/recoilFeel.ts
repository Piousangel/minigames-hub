/**
 * Recoil 끝나는 순간(카드 796): 마지막 별을 먹은 배·멈춘 배를 판 위에 먼저 보이고 결과 창은 RESULT_DELAY_MS 뒤.
 * 화면 전용 순수 함수 — 엔진 상태를 읽기만 한다(엔진·점수·저장 diff 0).
 */

/** 끝 → 결과 창(ms). 별 버스트(0.4초)와 배 고리(0.6초)가 끝난 뒤 */
export const RESULT_DELAY_MS = 700

export type RecoilEndKind = 'win' | 'stalled' | 'drifted'

export interface RecoilEndMark {
  kind: RecoilEndKind
  /** 판 좌표(엔진 단위 / FP) */
  x: number
  y: number
  /** 배 옆 이름표 */
  label: string
  /** 이름표를 배 아래에 둘지(배가 판 위끝 가까이면 위로 두면 잘린다) */
  below: boolean
}

/** 이름표를 아래로 내리는 배 높이(판 좌표). 이름표 높이 ≈ 판 높이의 12% */
const LABEL_FLIP_Y = 34

/**
 * 끝난 판의 표시: 이기면 배 자리(마지막 별을 먹은 곳)에 별 개수, 지면 멈춤/떠내려감.
 * phase가 끝이 아니면 null.
 */
export function endMark(
  phase: string,
  endReason: string | null | undefined,
  x: number,
  y: number,
  collected: number,
  total: number,
): RecoilEndMark | null {
  if (phase !== 'won' && phase !== 'lost') return null
  const kind: RecoilEndKind = phase === 'won' ? 'win' : endReason === 'stalled' ? 'stalled' : 'drifted'
  const label = kind === 'win' ? `★ ${collected}/${total}` : kind === 'stalled' ? 'Stalled' : 'Drifted out'
  return { kind, x, y, label, below: y < LABEL_FLIP_Y }
}
