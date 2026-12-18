/**
 * Duplex 끝나는 순간(카드 826): 두 토큰이 목표 고리에 함께 앉은 모습을 판 위에 먼저 보이고, 결과 창은 RESULT_DELAY_MS 뒤.
 * 화면 전용 상수 — 엔진 상태는 건드리지 않는다(엔진·레벨·별·저장 diff 0).
 */

/** 끝 → 결과 창(ms). 두 목표 고리가 함께 빛나는 연출(HOME_MS)이 끝난 뒤 */
export const RESULT_DELAY_MS = 1000

/** 두 목표 고리가 함께 커졌다 돌아오며 빛나는 시간(ms) — CSS dux-home과 같다 */
export const HOME_MS = 900
