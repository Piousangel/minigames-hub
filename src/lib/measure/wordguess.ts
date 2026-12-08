/**
 * Word Guess 측정(#493) — 실제 엔진의 정답 목록(ANSWERS)·허용 단어(VALID_GUESSES)·채점(scoreGuess)·제출(submitGuess)로
 * 1) 허용 단어 전부를 첫 추측으로 넣었을 때 남는 정답 수 기대값 순위, 2) 정답 전부를 끝까지 두는 봇 성적을 센다.
 * 무작위 봇만 시드(777~796)를 쓴다. 로직은 scripts/content-sims/wordguess-openers.ts와 같다.
 * 실행: npx tsx scripts/measure/word-guess.mts
 */
import { ANSWERS, MAX_GUESSES, VALID_GUESSES, mulberry32, scoreGuess, submitGuess, type GameState, type LetterState } from '@/lib/games/wordguess/engine'

const answers = [...new Set(ANSWERS)]
const guesses = [...VALID_GUESSES]

const code = (r: LetterState[]) =>
  r.reduce((acc, x) => acc * 3 + (x === 'correct' ? 2 : x === 'present' ? 1 : 0), 0)
const SOLVED = code(['correct', 'correct', 'correct', 'correct', 'correct'])

// pattern[g][a] for every legal guess × every answer, via the engine's scorer.
const pattern: Uint8Array[] = guesses.map((g) => {
  const row = new Uint8Array(answers.length)
  answers.forEach((a, j) => (row[j] = code(scoreGuess(g, a))))
  return row
})
const all = answers.map((_, i) => i)
const gIdx = new Map(guesses.map((w, i) => [w, i]))

/** Expected number of answers still possible after guessing g (lower = better). */
function expectedLeft(g: number, cands: number[]) {
  const buckets = new Map<number, number>()
  for (const a of cands) buckets.set(pattern[g][a], (buckets.get(pattern[g][a]) ?? 0) + 1)
  let sq = 0
  for (const n of buckets.values()) sq += n * n
  return { exp: sq / cands.length, buckets: buckets.size, worst: Math.max(...buckets.values()) }
}

type Picker = (cands: number[], turn: number, rng: () => number) => string

/** Hard-mode style: only ever guess a word that could still be the answer. */
const greedyCandidate: Picker = (cands) => {
  let best = cands[0]
  let bestScore = Infinity
  for (const a of cands) {
    const s = expectedLeft(gIdx.get(answers[a])!, cands).exp
    if (s < bestScore) {
      bestScore = s
      best = a
    }
  }
  return answers[best]
}

/** Casual player: a random word that fits every clue so far. */
const randomCandidate: Picker = (cands, _t, rng) => answers[cands[Math.floor(rng() * cands.length)]]

const RANDOM_PASSES = 20 // the random bot plays every answer 20 times (seeds 777..796)

function playAll(opener: string, pick: Picker, seed: number) {
  const passes = pick === randomCandidate ? RANDOM_PASSES : 1
  const dist = new Array(MAX_GUESSES + 2).fill(0)
  const cache = new Map<string, string>() // greedy bots are deterministic per clue history
  for (let pass = 0; pass < passes; pass++) {
    const rng = mulberry32(seed + pass)
    for (const answer of answers) {
      let state: GameState = { answer, guesses: [], status: 'playing' }
      let cands = all
      let history = ''
      while (state.status === 'playing') {
        let word: string
        if (state.guesses.length === 0) word = opener
        else if (pick !== randomCandidate && cache.has(history)) word = cache.get(history)!
        else {
          word = pick(cands, state.guesses.length, rng)
          if (pick !== randomCandidate) cache.set(history, word)
        }
        const next = submitGuess(state, word)
        if (next === state) throw new Error(`rejected guess ${word}`)
        state = next
        const p = code(state.guesses[state.guesses.length - 1].result)
        const gi = gIdx.get(word)!
        cands = cands.filter((a) => pattern[gi][a] === p)
        history += `${word}:${p};`
        if (p === SOLVED) break
      }
      dist[state.status === 'won' ? state.guesses.length : MAX_GUESSES + 1]++
    }
  }
  const total = answers.length * passes
  const won = total - dist[MAX_GUESSES + 1]
  const avg = dist.slice(1, MAX_GUESSES + 1).reduce((s, n, i) => s + n * (i + 1), 0) / won
  return { dist, won, avg, total }
}


export function measureWordGuess() {
  const ranked = guesses
    .map((w, g) => ({ w, ...expectedLeft(g, all) }))
    .sort((a, b) => a.exp - b.exp || b.buckets - a.buckets)
  const info = (w: string) => {
    const k = ranked.findIndex((r) => r.w === w)
    return { rank: k + 1, expLeft: ranked[k].exp.toFixed(1), worst: ranked[k].worst }
  }
  const best = ranked[0].w
  const game = (op: string, pick: Picker) => {
    const r = playAll(op, pick, 777)
    return { winPct: ((100 * r.won) / r.total).toFixed(1), avg: r.avg.toFixed(2), games: r.total }
  }
  return {
    answers: answers.length,
    accepted: guesses.length,
    best: { word: best, ...info(best) },
    slate: info('slate'),
    crane: info('crane'),
    audio: info('audio'),
    casualSlate: game('slate', randomCandidate),
    casualAudio: game('audio', randomCandidate),
    plannerBest: game(best, greedyCandidate),
  }
}
