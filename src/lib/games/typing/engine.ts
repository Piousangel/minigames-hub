export const WORDS = [
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'can', 'her',
  'was', 'one', 'our', 'out', 'day', 'get', 'has', 'him', 'his', 'how',
  'man', 'new', 'now', 'old', 'see', 'two', 'way', 'who', 'boy', 'did',
  'its', 'let', 'put', 'say', 'she', 'too', 'use', 'that', 'with', 'have',
  'this', 'will', 'your', 'from', 'they', 'know', 'want', 'been', 'good', 'much',
  'some', 'time', 'very', 'when', 'come', 'here', 'just', 'like', 'long', 'make',
  'many', 'more', 'only', 'over', 'such', 'take', 'than', 'them', 'well', 'were',
  'work', 'year', 'back', 'call', 'came', 'each', 'even', 'find', 'give', 'hand',
  'high', 'keep', 'last', 'life', 'live', 'look', 'made', 'most', 'move', 'must',
  'name', 'need', 'next', 'open', 'part', 'play', 'right', 'same', 'tell', 'turn',
]

export type Rng = () => number

export function sampleWords(count: number, rng: Rng): string[] {
  return Array.from({ length: count }, () => WORDS[Math.floor(rng() * WORDS.length)])
}

export function computeWpm(correctChars: number, elapsedMs: number): number {
  if (elapsedMs <= 0) return 0
  return Math.round(correctChars / 5 / (elapsedMs / 60_000))
}

export function computeAccuracy(correctChars: number, typedChars: number): number {
  if (typedChars === 0) return 100
  return Math.round((correctChars / typedChars) * 100)
}

/** 결과 화면의 '최고 기록 대비' 한 줄 판정. prevBest = 이번 판 직전의 최고(0 = 기록 없음). 점수 체계는 그대로, 표시만. */
export type BestCompare =
  | { kind: 'first'; diff: number } // 첫 기록
  | { kind: 'new'; diff: number } // 직전 최고보다 diff만큼 높음
  | { kind: 'tie'; diff: 0 }
  | { kind: 'short'; diff: number } // 최고까지 diff 모자람

export function compareToBest(wpm: number, prevBest: number): BestCompare {
  if (prevBest <= 0) return wpm > 0 ? { kind: 'first', diff: wpm } : { kind: 'tie', diff: 0 }
  if (wpm > prevBest) return { kind: 'new', diff: wpm - prevBest }
  if (wpm === prevBest) return { kind: 'tie', diff: 0 }
  return { kind: 'short', diff: prevBest - wpm }
}

/** 진행 중 WPM 표시용: 경과가 이보다 짧으면 한두 단어로 수백 WPM이 튀므로 '—'로 둔다. 최종 점수와 무관. */
export const LIVE_WPM_MIN_MS = 3000

/** 진행 중 WPM(표시 전용). 실제 경과 ms로 잰다 — 남은 초 올림으로 재면 경과가 최대 1초 짧게 잡혀 초반에 부풀었다. */
export function liveWpm(correctChars: number, elapsedMs: number): number | null {
  if (elapsedMs < LIVE_WPM_MIN_MS) return null
  return computeWpm(correctChars, elapsedMs)
}

/* ───────── #285 정원 타자 리마스터: 표시 전용(점수·저장과 무관). 단어별 정오 배열에서만 계산한다. ───────── */

/** 현재 연속 맞힘(끝에서부터)과 이번 판 최장 연속. */
export function wordStreaks(results: readonly boolean[]): { streak: number; longest: number } {
  let run = 0
  let longest = 0
  for (const ok of results) {
    run = ok ? run + 1 : 0
    if (run > longest) longest = run
  }
  return { streak: run, longest }
}

/** 연속 음 단계 상한(그 뒤로는 같은 음). */
export const MAX_STREAK_STEP = 5
/** 장조 5음 음계(반음): 도·레·미·솔·라·높은 도 */
const STREAK_SEMITONES = [0, 2, 4, 7, 9, 12]

/** 맞힘 음 높이 배율: 연속 1단어째는 원래 음, 2단어째부터 한 단계씩(상한 MAX_STREAK_STEP). */
export function streakPitch(streak: number): number {
  const step = Math.max(0, Math.min(MAX_STREAK_STEP, Math.floor(streak) - 1))
  return 2 ** (STREAK_SEMITONES[step] / 12)
}

export const FLOWER_KINDS = ['daisy', 'tulip', 'poppy', 'bluebell', 'sunflower'] as const
export type FlowerKind = (typeof FLOWER_KINDS)[number]

/** 그 단어를 맞힌 순간의 연속(1부터)이 길수록 큰 꽃: 1~2 데이지 · 3~5 튤립 · 6~9 양귀비 · 10~14 블루벨 · 15+ 해바라기. */
export function bloomKind(streakAtWord: number): FlowerKind {
  if (streakAtWord >= 15) return 'sunflower'
  if (streakAtWord >= 10) return 'bluebell'
  if (streakAtWord >= 6) return 'poppy'
  if (streakAtWord >= 3) return 'tulip'
  return 'daisy'
}

/** 단어마다 꽃(맞힘) 또는 null(틀림). */
function blooms(results: readonly boolean[]): (FlowerKind | null)[] {
  let run = 0
  return results.map((ok) => {
    run = ok ? run + 1 : 0
    return ok ? bloomKind(run) : null
  })
}

/** 단어 판 위 화단 칸 수(최근 단어만). */
export const BED_SLOTS = 12

/** 화단: 최근 BED_SLOTS 단어 — 맞힘은 꽃, 틀림은 null(시든 잎). */
export function bedPlot(results: readonly boolean[]): (FlowerKind | null)[] {
  return blooms(results).slice(-BED_SLOTS)
}

/** 결과 꽃밭 상한(이보다 많이 맞히면 뒤쪽 GARDEN_MAX송이 — 연속이 길어질수록 큰 꽃이 뒤에 있다). */
export const GARDEN_MAX = 24

/** 결과 꽃밭: 맞힌 단어 순서대로 꽃(틀린 단어는 빈자리 없음), 상한 GARDEN_MAX. */
export function resultGarden(results: readonly boolean[]): FlowerKind[] {
  return blooms(results)
    .filter((k): k is FlowerKind => k !== null)
    .slice(-GARDEN_MAX)
}
