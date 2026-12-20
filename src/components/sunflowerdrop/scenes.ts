/**
 * Sunflower Drop 장면 상태(카드 761 D7, 표시만) — 정원 사이 전환과 5정원 마무리 장면을 정하는 순수 함수. 그림은 DropScenes.tsx.
 * - 전환: 다른 정원으로 갈 때만(같은 정원 다시는 아님) 구름이 걷히며 정원 번호가 뜬다. 줄인 움직임이면 전환 없이 바로 바뀐다 —
 *   정원 번호·이름은 판 위 줄(Garden N of 5 · 이름)에 늘 있으니 정보는 그대로다.
 * - 마무리: 이번 방문에서 다섯 정원을 다 피우면 한 번 꽃밭 장면을 띄운다. 기록은 화면 상태일 뿐 저장하지 않는다(새 저장 키 0).
 */

/** 구름이 걷히는 전환 전체 길이(ms) — 이 뒤 덮개를 뗀다 */
export const CURTAIN_MS = 1250
/** 마지막 핌 연출(튀기·꽃잎·큰 글자)이 끝난 뒤 마무리 장면이 뜨기까지(ms, 움직임 켬일 때만 — CSS 지연) */
export const FINALE_DELAY_MS = 1400

export interface Curtain {
  /** 전환마다 새 값 — 같은 정원 번호로 다시 가도 CSS가 처음부터 돈다 */
  key: number
  /** 1부터 */
  garden: number
  total: number
  name: string
}

/** 정원 from → to 전환 덮개. 같은 정원 다시(force 아님)·줄인 움직임이면 null. force = 처음부터 다시(마무리 장면의 Play again). */
export function curtainFor(from: number, to: number, names: readonly string[], reduced: boolean, key: number, force = false): Curtain | null {
  if (reduced || (from === to && !force)) return null
  return { key, garden: to + 1, total: names.length, name: names[to] }
}

/** 정원별 핌 기록: 0 = 아직, n = 그 정원을 피운 가장 적은 점프 수 */
export type BloomRecord = readonly number[]
export const emptyRecord = (n: number): BloomRecord => Array.from({ length: n }, () => 0)
export const allBloomed = (rec: BloomRecord) => rec.length > 0 && rec.every((n) => n > 0)

export function recordBloom(rec: BloomRecord, i: number, jumps: number): BloomRecord {
  return rec.map((n, k) => (k === i ? (n === 0 ? jumps : Math.min(n, jumps)) : n))
}

/** 이 핌으로 처음 다섯 정원이 다 찼나(이미 다 찬 뒤 다시 피운 건 아님) */
export const completes = (before: BloomRecord, after: BloomRecord) => !allBloomed(before) && allBloomed(after)

export function finaleSummary(rec: BloomRecord): { total: number; perfect: number; gardens: number } {
  return { total: rec.reduce((a, n) => a + n, 0), perfect: rec.filter((n) => n === 1).length, gardens: rec.length }
}

export const jumpsLabel = (n: number) => `${n} ${n === 1 ? 'jump' : 'jumps'}`
