/**
 * Garden Turf 분석 이벤트 이름(#343, D-1203-06). `sendHit`로 직접 보낸다 — `recordResult`는 `stats:garden-turf`
 * 저장 키를 새로 만들어 '새 저장 키 0' 원칙과 revert 무흔적을 깨므로 쓰지 않는다.
 * 이름은 worker 상한(20자) 안. win/lose/draw/finish는 다른 게임과 같은 공통 결과 열(#410 RESULT_EVENTS)에 잡힌다.
 */
import type { Player } from './engine'
import type { Difficulty } from './ai'

export const TURF_SLUG = 'garden-turf'
/** 첫 수(판마다 1회). */
export const TURF_START = 'turf_start'
/** 결과 화면 Copy 성공(판마다 1회). */
export const TURF_SHARE_COPY = 'share_copy'

export type TurfEventMode = { kind: 'duo' } | { kind: 'cpu'; level: Difficulty }

/**
 * 판이 끝났을 때 보낼 이벤트 두 개: [공통 결과, 보조].
 * - 컴퓨터전(사람 = 말랑이 = 0): win·lose·draw + `turf_cpu_<easy|normal>_<결과>` — 모드별 사람 승률을 판 단위로 센다.
 * - 2인전: finish + `turf_2p_first_win`·`turf_2p_second_win`·`turf_2p_draw`(선공 = 말랑이 = 0).
 */
export function turfResultEvents(mode: TurfEventMode, winner: Player | null): [string, string] {
  if (mode.kind === 'cpu') {
    const r = winner === null ? 'draw' : winner === 0 ? 'win' : 'lose'
    return [r, `turf_cpu_${mode.level}_${r}`]
  }
  return ['finish', winner === null ? 'turf_2p_draw' : winner === 0 ? 'turf_2p_first_win' : 'turf_2p_second_win']
}
