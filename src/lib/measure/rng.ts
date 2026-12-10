/** 측정 스크립트 공용 시드 RNG(mulberry32) — 같은 시드면 같은 수열 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 백분율 문자열(소수 1자리) */
export const pct = (n: number, d: number) => ((100 * n) / d).toFixed(1)
