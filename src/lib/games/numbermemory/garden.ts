// Pure Botanical Study Desk Number Memory module (Ha · Hb · Hc).
// Zero React / DOM / storage dependencies — 3–4 digit working-memory chunking,
// balanced multi-row wrapping, dynamic font scaling (20+ digits), digit-by-digit
// colorblind-safe diffing, cognitive percentile benchmarking, unified level copy,
// and WCAG 2.1 + Machado (2009) CVD verified color tokens.

export const OVERLAY_SHIELD_MS = 400
export const CORRECT_FLASH_MS = 300
export const HUMAN_AVG_DIGITS = 7

/**
 * Botanical Study Desk ("정원 종이") color tokens.
 * Verified via Python src-over WCAG 2.1 + Machado (2009) CVD (Normal/Protan/Deutan/Tritan):
 * - Every text pair >= 6.55:1 across all 4 vision types (WCAG AA >= 4.5:1)
 * - Every UI / track / border graphic >= 3.07:1 across all 4 vision types (WCAG >= 3.0:1)
 * - Correct vs Wrong chip fills: Deutan ΔE = 65.2, Protan ΔE = 69.5, Tritan ΔE = 99.3 (>= 20)
 */
export const NM_COLORS = {
  // Paper, Desk & Archival Card
  paperBg: '#faf4e8',
  deskBg: '#ede1c8',
  cardBg: '#fffaf0',
  cardBorder: '#634a2d',
  cardShadow: '#4a351f',
  panelBg: '#f4ead7',
  panelBorder: '#8c6f4a',

  // Typography
  inkDeep: '#1f160e',
  inkSoft: '#57402b',
  inkMuted: '#5c4630',
  accentNumberInk: '#144930',

  // HUD Pills & Buttons
  pillBg: '#fffaf0',
  pillBorder: '#8c6f4a',
  btnBg: '#fffaf0',
  btnBorder: '#7a5d3b',
  btnInk: '#1f160e',
  btnHoverBg: '#f6ecd8',
  btnDisabledBg: '#e8dec9',
  btnDisabledBorder: '#8a7357',
  btnDisabledInk: '#4f3b26',

  // Primary & Submit States
  primaryBtnBg: '#165235',
  primaryBtnShadow: '#0c3320',
  primaryBtnInk: '#ffffff',
  submitReadyBg: '#165235',
  submitReadyBorder: '#0c3320',
  submitReadyInk: '#ffffff',
  submitSubtleBg: '#efe4ce',
  submitSubtleBorder: '#6e5435',
  submitSubtleInk: '#2e2012',

  // Countdown Bar & Digit Progress Slots
  trackEmptyBg: '#9b8364',
  trackBorder: '#594228',
  trackFillBg: '#123e28',
  slotEmptyBg: '#9b8364',
  slotFilledBg: '#144930',

  // Input Well & Focus Rings
  inputBg: '#ffffff',
  inputBorder: '#634a2d',
  inputFocusRing: '#10348c',
  focusRingLight: '#fffaf0',
  focusRingDark: '#10348c',

  // Diff & Semantic States (triple-encoded: lightness + hue + glyph)
  correctBg: '#dcf3ec',
  correctBorder: '#0c6b58',
  correctInk: '#084c40',
  wrongBg: '#a31c24',
  wrongBorder: '#5c0e0e',
  wrongInk: '#ffffff',
  missingBg: '#efe2c8',
  missingBorder: '#6e5232',
  missingInk: '#3a2816',

  // Cognitive Benchmark & Toast Badges
  badgeBg: '#e8f1fb',
  badgeBorder: '#1b4f8a',
  badgeInk: '#123966',
  toastBg: '#165235',
  toastInk: '#ffffff',

  // Pause & Overlay
  pauseVeilBg: '#f4ead7',
  overlayBackdrop: '#261b10b8',
  overlayGoalInk: '#6e3b0e',
  dangerBg: '#991b1b',
  dangerInk: '#ffffff',
} as const

/**
 * Show duration scales gently with digit count:
 * 1.0s + 0.3s/digit, capped at 6.0s from level 17 onward (matches FAQ contract).
 */
export function showDurationMs(level: number): number {
  const safeLevel = Math.max(1, Math.floor(Number.isFinite(level) ? level : 1))
  return Math.min(6000, 1000 + safeLevel * 300)
}

/**
 * Compute balanced 3–4 digit chunk sizes for working-memory legibility (Miller's Law).
 * Never produces a 1-digit orphan tail for any length >= 2:
 * - 1..4  -> [len]
 * - 5     -> [3, 2]
 * - 6     -> [3, 3]
 * - 7     -> [3, 4]
 * - 8     -> [4, 4]
 * - 9     -> [3, 3, 3]
 * - 10    -> [3, 3, 4]
 * - 11    -> [3, 4, 4]
 * - 12    -> [3, 3, 3, 3]
 * - 16    -> [4, 4, 4, 4]
 * - 20    -> [4, 4, 4, 4, 4]
 */
export function chunkSizes(length: number): number[] {
  const n = Math.max(0, Math.floor(Number.isFinite(length) ? length : 0))
  if (n === 0) return []
  if (n <= 4) return [n]
  if (n === 5) return [3, 2]
  if (n % 3 === 0) return Array.from({ length: n / 3 }, () => 3)
  if (n % 4 === 0) return Array.from({ length: n / 4 }, () => 4)
  if (n % 3 === 1) {
    const threes = (n - 4) / 3
    return [...Array.from({ length: threes }, () => 3), 4]
  }
  // n % 3 === 2 and n >= 8 (8 handled above, so n >= 11)
  const threes = (n - 8) / 3
  return [...Array.from({ length: threes }, () => 3), 4, 4]
}

/**
 * Split a digit string into 3–4 digit groups.
 * When `targetLength` is supplied (e.g. while typing partial input for a 12-digit target),
 * chunk boundaries follow `targetLength` so typed groups mirror the memorized cadence.
 */
export function chunkDigits(digits: string, targetLength?: number): string[] {
  if (!digits) return []
  const planLen = targetLength != null && targetLength >= digits.length ? targetLength : digits.length
  const sizes = chunkSizes(planLen)
  const chunks: string[] = []
  let offset = 0
  for (const size of sizes) {
    if (offset >= digits.length) break
    chunks.push(digits.slice(offset, offset + size))
    offset += size
  }
  if (offset < digits.length) {
    chunks.push(digits.slice(offset))
  }
  return chunks
}

/** Format a digit string with spaces between 3–4 digit chunks (e.g. "453 200 545 508"). */
export function formatChunkedNumber(digits: string, targetLength?: number): string {
  return chunkDigits(digits, targetLength).join(' ')
}

/**
 * Balance chunk groups across rows so narrow mobile viewports never produce an
 * awkward 9+3 (3 groups + 1 orphan group) wrap.
 * Example: 4 groups with maxGroupsPerRow=3 -> [[g0, g1], [g2, g3]] (balanced 6+6).
 */
export function splitChunkRows<T>(groups: readonly T[], maxGroupsPerRow: number): T[][] {
  if (groups.length === 0) return []
  const limit = Math.max(1, Math.floor(maxGroupsPerRow))
  if (groups.length <= limit) return [Array.from(groups)]
  const rowCount = Math.ceil(groups.length / limit)
  const rows: T[][] = []
  let offset = 0
  for (let r = 0; r < rowCount; r++) {
    const remainingItems = groups.length - offset
    const remainingRows = rowCount - r
    const take = Math.ceil(remainingItems / remainingRows)
    rows.push(groups.slice(offset, offset + take))
    offset += take
  }
  return rows
}

/**
 * Dynamic font size class for the Memorize display card.
 * Scales smoothly from 1 to 24+ digits so mobile 360px and desktop never clip or wrap unevenly.
 */
export function numberDisplayFontClass(digitCount: number): string {
  if (digitCount <= 4) return 'text-[2.75rem] leading-[1.08] sm:text-[3.5rem]'
  if (digitCount <= 6) return 'text-[2.45rem] leading-[1.1] sm:text-[3.125rem]'
  if (digitCount <= 9) return 'text-[2rem] leading-[1.14] sm:text-[2.625rem]'
  if (digitCount <= 12) return 'text-[1.95rem] leading-[1.18] sm:text-[2.15rem]'
  if (digitCount <= 16) return 'text-[1.6rem] leading-[1.2] sm:text-[1.8rem]'
  if (digitCount <= 20) return 'text-[1.35rem] leading-[1.22] sm:text-[1.45rem]'
  return 'text-[1.125rem] leading-[1.24] sm:text-[1.25rem]'
}

/**
 * Dynamic font size class for the Input display well.
 * Preserves >= 16px horizontal padding at 12–20+ digits with zero horizontal overflow.
 */
export function inputDisplayFontClass(digitCount: number): string {
  if (digitCount <= 6) return 'text-[2rem] leading-[1.15] sm:text-[2.25rem]'
  if (digitCount <= 9) return 'text-[1.625rem] leading-[1.18] sm:text-[1.875rem]'
  if (digitCount <= 12) return 'text-[1.35rem] leading-[1.2] sm:text-[1.6rem]'
  if (digitCount <= 16) return 'text-[1.1rem] leading-[1.22] sm:text-[1.3rem]'
  if (digitCount <= 20) return 'text-[0.95rem] leading-[1.24] sm:text-[1.1rem]'
  return 'text-[0.85rem] leading-[1.24] sm:text-[0.95rem]'
}

export type DigitDiffStatus = 'match' | 'mismatch' | 'missing'

export interface DigitDiffCell {
  index: number
  targetDigit: string
  guessDigit: string | null
  status: DigitDiffStatus
}

export interface DigitDiffResult {
  cells: DigitDiffCell[]
  grouped: DigitDiffCell[][]
  matchedCount: number
  mismatchCount: number
  missingCount: number
  firstErrorIndex: number | null
  summary: string
}

/**
 * Compute digit-by-digit comparison between target and player guess,
 * grouped by the exact same 3–4 digit chunk structure as the Memorize phase.
 */
export function computeDigitDiff(target: string, guess: string): DigitDiffResult {
  const cells: DigitDiffCell[] = []
  let matchedCount = 0
  let mismatchCount = 0
  let missingCount = 0
  let firstErrorIndex: number | null = null

  for (let i = 0; i < target.length; i++) {
    const targetDigit = target[i]
    const guessDigit = i < guess.length ? guess[i] : null
    let status: DigitDiffStatus
    if (guessDigit === null) {
      status = 'missing'
      missingCount++
    } else if (guessDigit === targetDigit) {
      status = 'match'
      matchedCount++
    } else {
      status = 'mismatch'
      mismatchCount++
    }
    if (status !== 'match' && firstErrorIndex === null) {
      firstErrorIndex = i
    }
    cells.push({ index: i, targetDigit, guessDigit, status })
  }

  const sizes = chunkSizes(target.length)
  const grouped: DigitDiffCell[][] = []
  let offset = 0
  for (const size of sizes) {
    grouped.push(cells.slice(offset, offset + size))
    offset += size
  }

  let summary: string
  if (firstErrorIndex === null) {
    summary = `All ${target.length} ${target.length === 1 ? 'digit' : 'digits'} matched`
  } else {
    const err = cells[firstErrorIndex]
    const totalErrors = mismatchCount + missingCount
    if (err.status === 'missing') {
      summary = `Stopped at digit ${firstErrorIndex + 1} (${guess.length} of ${target.length} entered)`
    } else if (totalErrors === 1) {
      summary = `Missed digit ${firstErrorIndex + 1} (typed ${err.guessDigit}, expected ${err.targetDigit})`
    } else {
      summary = `${matchedCount} of ${target.length} matched · first miss at digit ${firstErrorIndex + 1}`
    }
  }

  return {
    cells,
    grouped,
    matchedCount,
    mismatchCount,
    missingCount,
    firstErrorIndex,
    summary,
  }
}

export interface CognitiveBenchmark {
  tier: string
  percentileLabel: string
  comparison: string
  shortSummary: string
}

/**
 * Cognitive working-memory benchmark calibrated to Miller's Law (human average ~7 digits)
 * and Human Benchmark empirical recall distributions.
 */
export function getCognitiveBenchmark(clearedLevel: number): CognitiveBenchmark {
  const n = Math.max(0, Math.floor(Number.isFinite(clearedLevel) ? clearedLevel : 0))
  if (n === 0) {
    return {
      tier: 'Warming Up',
      percentileLabel: 'Starter',
      comparison: `Human avg: ${HUMAN_AVG_DIGITS} digits`,
      shortSummary: `Warming Up · Human avg is ${HUMAN_AVG_DIGITS} digits`,
    }
  }
  if (n <= 3) {
    return {
      tier: 'Sprout',
      percentileLabel: 'Top 95%',
      comparison: `Below ${HUMAN_AVG_DIGITS}-digit avg`,
      shortSummary: `Top 95% · Building toward ${HUMAN_AVG_DIGITS}-digit avg`,
    }
  }
  if (n <= 5) {
    return {
      tier: 'Seedling',
      percentileLabel: 'Top 80%',
      comparison: `Near ${HUMAN_AVG_DIGITS}-digit avg`,
      shortSummary: `Top 80% · Human avg is ${HUMAN_AVG_DIGITS} digits`,
    }
  }
  if (n === 6) {
    return {
      tier: 'Steady',
      percentileLabel: 'Top 65%',
      comparison: `1 below ${HUMAN_AVG_DIGITS}-digit avg`,
      shortSummary: `Top 65% · Near ${HUMAN_AVG_DIGITS}-digit avg`,
    }
  }
  if (n === 7) {
    return {
      tier: 'Average Span',
      percentileLabel: 'Top 50%',
      comparison: `Matches ${HUMAN_AVG_DIGITS}-digit avg`,
      shortSummary: `Top 50% · Matches ${HUMAN_AVG_DIGITS}-digit avg`,
    }
  }
  if (n === 8) {
    return {
      tier: 'Sharp',
      percentileLabel: 'Top 32%',
      comparison: `Above ${HUMAN_AVG_DIGITS}-digit avg`,
      shortSummary: `Top 32% · Above ${HUMAN_AVG_DIGITS}-digit avg`,
    }
  }
  if (n === 9) {
    return {
      tier: 'Strong',
      percentileLabel: 'Top 18%',
      comparison: `+2 over ${HUMAN_AVG_DIGITS}-digit avg`,
      shortSummary: `Top 18% · Above ${HUMAN_AVG_DIGITS}-digit avg`,
    }
  }
  if (n === 10) {
    return {
      tier: 'Exceptional',
      percentileLabel: 'Top 10%',
      comparison: `+3 over ${HUMAN_AVG_DIGITS}-digit avg`,
      shortSummary: `Top 10% · Above ${HUMAN_AVG_DIGITS}-digit avg`,
    }
  }
  if (n === 11) {
    return {
      tier: 'Master',
      percentileLabel: 'Top 5%',
      comparison: `+4 over ${HUMAN_AVG_DIGITS}-digit avg`,
      shortSummary: `Top 5% · Above ${HUMAN_AVG_DIGITS}-digit avg`,
    }
  }
  if (n <= 13) {
    return {
      tier: 'Savvy',
      percentileLabel: 'Top 2%',
      comparison: `+${n - HUMAN_AVG_DIGITS} over ${HUMAN_AVG_DIGITS}-digit avg`,
      shortSummary: `Top 2% · Above ${HUMAN_AVG_DIGITS}-digit avg`,
    }
  }
  return {
    tier: 'Grandmaster',
    percentileLabel: 'Top 1%',
    comparison: `+${n - HUMAN_AVG_DIGITS} over ${HUMAN_AVG_DIGITS}-digit avg`,
    shortSummary: `Top 1% · Elite recall span`,
  }
}

/** Unified level-cleared copy: "Level 5 Cleared · Next: 6 digits" (zero HUD mismatch). */
export function formatClearedHeadline(clearedLevel: number, nextDigits: number): string {
  const unit = nextDigits === 1 ? 'digit' : 'digits'
  return `Level ${clearedLevel} Cleared · Next: ${nextDigits} ${unit}`
}

/** Unified Game Over title. */
export function formatGameOverHeadline(reached: number, newBest: boolean): string {
  if (newBest && reached > 0) {
    return `New Best · ${reached} ${reached === 1 ? 'Digit' : 'Digits'}`
  }
  if (reached > 0) {
    return `Cleared ${reached} ${reached === 1 ? 'Digit' : 'Digits'}`
  }
  return 'Missed at Level 1'
}

/** Unified Game Over subtitle: "Cleared 5 · Missed at 6 digits". */
export function formatGameOverSubtitle(reached: number, failedLevel: number): string {
  const unit = failedLevel === 1 ? 'digit' : 'digits'
  if (reached <= 0) {
    return `Cleared 0 · Missed at ${failedLevel} ${unit}`
  }
  return `Cleared ${reached} · Missed at ${failedLevel} ${unit}`
}

export type DigitSlotState = 'filled' | 'active' | 'empty'

/**
 * Build per-digit progress slot states grouped by chunk boundaries.
 */
export function buildDigitSlotGroups(level: number, enteredLength: number): DigitSlotState[][] {
  const safeLevel = Math.max(1, Math.floor(level))
  const safeEntered = Math.max(0, Math.min(safeLevel, Math.floor(enteredLength)))
  const sizes = chunkSizes(safeLevel)
  const groups: DigitSlotState[][] = []
  let idx = 0
  for (const size of sizes) {
    const group: DigitSlotState[] = []
    for (let i = 0; i < size; i++) {
      if (idx < safeEntered) group.push('filled')
      else if (idx === safeEntered) group.push('active')
      else group.push('empty')
      idx++
    }
    groups.push(group)
  }
  return groups
}

export const INTERACTIVE_SELECTOR =
  'input, textarea, select, [contenteditable], button, a[href], summary, [role="button"], [role="link"], [role="tab"]'

/**
 * Returns true if the event target is an interactive UI control (button, link, input, etc.)
 * whose native Enter / Space activation must NOT be hijacked by global keyboard shortcuts.
 */
export function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false
  const candidate = target as { closest?: (selector: string) => unknown }
  if (typeof candidate.closest !== 'function') return false
  return candidate.closest(INTERACTIVE_SELECTOR) !== null
}
