/**
 * Hangman 측정(#493) — 실제 단어 목록(hangman/engine WORDS)의 모든 단어를 실제 guessLetter로 끝까지 둔다(무작위 없음, 전수).
 *  - frequency: 영어 글자 빈도 순서로 고정해 부른다.
 *  - candidates: 지금까지의 패턴·틀린 글자와 맞는 같은 길이 단어 중 가장 많은 단어에 든 글자를 부른다.
 *  - category: candidates와 같되 화면의 분류 힌트까지 맞는 단어로 좁힌다.
 * 실행: npx tsx scripts/measure/hangman.mts
 */
import { MAX_MISSES, WORDS, guessLetter, type GameState } from '@/lib/games/hangman/engine'

const ORDER = 'etaoinshrdlcumwfgypbvkjxqz'

type Picker = (s: GameState) => string

const fits = (w: string, s: GameState) => {
  if (w.length !== s.word.length) return false
  const g = new Set(s.guessed)
  for (let i = 0; i < w.length; i++) {
    const shown = g.has(s.word[i])
    if (shown ? w[i] !== s.word[i] : g.has(w[i])) return false
  }
  return true
}

const fromCandidates = (useCategory: boolean): Picker => (s) => {
  const cands = WORDS.filter((e) => (!useCategory || e.category === s.category) && fits(e.word, s)).map((e) => e.word)
  const count = new Map<string, number>()
  for (const w of cands) for (const ch of new Set(w)) if (!s.guessed.includes(ch)) count.set(ch, (count.get(ch) ?? 0) + 1)
  let best = ''
  let n = -1
  for (const ch of ORDER) {
    const c = count.get(ch) ?? 0
    if (c > n) {
      best = ch
      n = c
    }
  }
  return best
}
const frequency: Picker = (s) => [...ORDER].find((ch) => !s.guessed.includes(ch))!

function run(pick: Picker) {
  let won = 0
  let missSum = 0
  for (const e of WORDS) {
    let s: GameState = { word: e.word, category: e.category, guessed: [], misses: 0, status: 'playing' }
    while (s.status === 'playing') s = guessLetter(s, pick(s))
    if (s.status === 'won') won++
    missSum += s.misses
  }
  return { winPct: ((100 * won) / WORDS.length).toFixed(1), meanMisses: (missSum / WORDS.length).toFixed(2) }
}

export function measureHangman() {
  const lens = WORDS.map((e) => e.word.length)
  return {
    // 서로 다른 단어 수(카드 757). olive가 Food·Color 두 범주에 있어 목록 항목은 하나 더 많다. 판은 항목마다 한 번씩 둔다.
    words: new Set(WORDS.map((e) => e.word)).size,
    categories: new Set(WORDS.map((e) => e.category)).size,
    minLen: Math.min(...lens),
    maxLen: Math.max(...lens),
    maxMisses: MAX_MISSES,
    frequency: run(frequency),
    candidates: run(fromCandidates(false)),
    category: run(fromCandidates(true)),
  }
}
