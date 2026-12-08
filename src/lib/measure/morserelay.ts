/**
 * Morse Relay 측정(#493) — 사람 키어 모델(이상 길이 × (1 + σ·z), 단위 100ms)을 실제 reducer(createGame/reduce)에 넣어
 * 레벨·타이밍 흩어짐별 실수 없는 단어 비율을 시드 고정으로 재고, 첫 누름만 f배 어긋난 완벽 키어로 허용 범위를 전수 계산한다.
 * 로직은 scripts/content-sims/morse-relay.ts와 같다. 실행: npx tsx scripts/measure/morse-relay.mts
 */
import { WORD_BUCKETS, buildTarget, createGame, reduce, toleranceFor, wordBucketIndex, type MorseRelayState } from '@/lib/games/morse-relay/engine'
import { mulberry32 } from './rng'

/** 원 시뮬 칸당 2,000단어 → 500단어 */
export const N_MORSE = 500
const U = 100

function gauss(rng: () => number) {
  const u = Math.max(rng(), 1e-12)
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng())
}

/** Key one whole word at a fixed level. `len(kind, ideal)` returns the actual ms. */
function keyWord(word: string, level: number, len: (ideal: number, isFirstPress: boolean) => number) {
  let s: MorseRelayState = { ...createGame(1), level, target: buildTarget(word), targetLabel: word }
  const startLives = s.lives
  let t = 1000
  const target = s.target
  let first = true
  let symbolsKeyed = 0
  let cleanSymbols = 0
  for (let li = 0; li < target.length; li++) {
    const letter = target[li]
    for (let si = 0; si < letter.pattern.length; si++) {
      if (li > 0 || si > 0) {
        const gapIdeal = si > 0 ? 1 : target[li - 1].wordBreakAfter ? 7 : 3
        t += Math.max(5, len(gapIdeal, false))
      }
      s = reduce(s, { type: 'down', t })
      if (s.lost) break
      t += Math.max(5, len(letter.pattern[si] === '.' ? 1 : 3, first))
      first = false
      const comboBefore = s.combo
      s = reduce(s, { type: 'up', t })
      symbolsKeyed++
      if (s.lastEvent === 'symbolOk' && s.combo > comboBefore) cleanSymbols++
      if (s.lost) break
    }
    if (s.lost) break
  }
  if (!s.lost) s = reduce(s, { type: 'tick', t: t + 2900 })
  return {
    livesLost: startLives - s.lives,
    mistakes: s.mistakes,
    done: s.lastEvent === 'wordComplete',
    cleanSymbols,
    symbolsKeyed,
    score: s.score,
  }
}


function cell(level: number, sigma: number) {
  const rng = mulberry32(level * 1000 + Math.round(sigma * 100))
  const bucket = WORD_BUCKETS[wordBucketIndex(level)]
  let perfect = 0
  let lives = 0
  for (let i = 0; i < N_MORSE; i++) {
    const word = bucket[Math.floor(rng() * bucket.length)]
    const r = keyWord(word, level, (ideal) => ideal * U * (1 + sigma * gauss(rng)))
    if (r.mistakes === 0) perfect++
    lives += r.livesLost
  }
  return { cleanWordsPct: ((100 * perfect) / N_MORSE).toFixed(1), livesLostPerWord: (lives / N_MORSE).toFixed(2) }
}

function firstPressWindow(level: number) {
  const bucket = WORD_BUCKETS[wordBucketIndex(level)]
  const ok: number[] = []
  for (let k = 30; k <= 300; k++) {
    const f = k / 100
    let all = true
    for (const word of bucket) {
      const r = keyWord(word, level, (ideal, isFirst) => ideal * U * (isFirst ? f : 1))
      if (r.mistakes > 0 || !r.done || r.cleanSymbols !== r.symbolsKeyed) {
        all = false
        break
      }
    }
    if (all) ok.push(f)
  }
  return { low: ok[0].toFixed(2), high: ok[ok.length - 1].toFixed(2) }
}

export function measureMorseRelay() {
  return {
    words: N_MORSE,
    level1Tolerance: toleranceFor(1).toFixed(2),
    level4Tolerance: toleranceFor(4).toFixed(2),
    level1: { s10: cell(1, 0.1), s20: cell(1, 0.2), s30: cell(1, 0.3) },
    level4: { s10: cell(4, 0.1), s20: cell(4, 0.2), s30: cell(4, 0.3) },
    firstPressLevel1: firstPressWindow(1),
    firstPressLevel6: firstPressWindow(6),
  }
}
