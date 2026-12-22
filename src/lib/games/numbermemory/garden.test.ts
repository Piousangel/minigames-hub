import { describe, expect, it } from 'vitest'
import {
  buildDigitSlotGroups,
  chunkDigits,
  computeDigitDiff,
  formatChunkedNumber,
  formatClearedHeadline,
  formatGameOverHeadline,
  formatGameOverSubtitle,
  formatRecallHint,
  getCognitiveBenchmark,
  HUMAN_AVG_DIGITS,
  inputDisplayFontClass,
  isInteractiveTarget,
  NM_COLORS,
  numberDisplayFontClass,
  OVERLAY_SHIELD_MS,
  showDurationMs,
  splitChunkRows,
} from './garden'

describe('numbermemory/garden — showDurationMs', () => {
  it('scales 1.0s + 0.3s/digit and caps at 6000ms from level 17 onward', () => {
    expect(showDurationMs(1)).toBe(1300)
    expect(showDurationMs(5)).toBe(2500)
    expect(showDurationMs(10)).toBe(4000)
    expect(showDurationMs(16)).toBe(5800)
    expect(showDurationMs(17)).toBe(6000)
    expect(showDurationMs(25)).toBe(6000)
  })

  it('guards invalid or non-positive levels', () => {
    expect(showDurationMs(0)).toBe(1300)
    expect(showDurationMs(-5)).toBe(1300)
    expect(showDurationMs(Number.NaN)).toBe(1300)
  })
})

describe('numbermemory/garden — chunkDigits', () => {
  it('keeps 1–4 digits unchunked and splits 5–26 digits without 1-digit orphans', () => {
    const sizesOf = (n: number) => chunkDigits('1'.repeat(n)).map((g) => g.length)
    expect(sizesOf(0)).toEqual([])
    expect(sizesOf(1)).toEqual([1])
    expect(sizesOf(4)).toEqual([4])
    expect(sizesOf(5)).toEqual([3, 2])
    expect(sizesOf(6)).toEqual([3, 3])
    expect(sizesOf(7)).toEqual([3, 4])
    expect(sizesOf(8)).toEqual([4, 4])
    expect(sizesOf(9)).toEqual([3, 3, 3])
    expect(sizesOf(10)).toEqual([3, 3, 4])
    expect(sizesOf(11)).toEqual([3, 4, 4])
    expect(sizesOf(12)).toEqual([3, 3, 3, 3])
    expect(sizesOf(16)).toEqual([4, 4, 4, 4])
    expect(sizesOf(20)).toEqual([4, 4, 4, 4, 4])

    for (let len = 2; len <= 26; len++) {
      const sizes = sizesOf(len)
      expect(sizes.reduce((a, b) => a + b, 0)).toBe(len)
      for (const s of sizes) {
        expect(s).toBeGreaterThanOrEqual(2)
        expect(s).toBeLessThanOrEqual(4)
      }
    }
  })

  it('formats 12-digit numbers into 3-digit groups ("453 200 545 508")', () => {
    expect(formatChunkedNumber('453200545508')).toBe('453 200 545 508')
    expect(chunkDigits('453200545508')).toEqual(['453', '200', '545', '508'])
  })

  it('aligns partial input chunking to the target length cadence', () => {
    // 12-digit target has chunks [3, 3, 3, 3]; typing 5 digits groups as 3 + 2
    expect(chunkDigits('45320', 12)).toEqual(['453', '20'])
    // 8-digit target has chunks [4, 4]; typing 5 digits groups as 4 + 1
    expect(chunkDigits('45320', 8)).toEqual(['4532', '0'])
    expect(formatChunkedNumber('4532005', 12)).toBe('453 200 5')
  })

  it('handles 20+ digit numbers cleanly', () => {
    const n20 = '12345678901234567890'
    expect(chunkDigits(n20)).toEqual(['1234', '5678', '9012', '3456', '7890'])
    const n22 = '1234567890123456789012'
    const groups = chunkDigits(n22)
    expect(groups.join('')).toBe(n22)
    expect(groups.every((g) => g.length >= 3 && g.length <= 4)).toBe(true)
  })
})

describe('numbermemory/garden — splitChunkRows (balanced wrapping)', () => {
  it('splits 4 groups (12 digits) into balanced 2+2 rows (6+6) instead of 3+1 (9+3)', () => {
    const groups = chunkDigits('453200545508')
    expect(splitChunkRows(groups, 3)).toEqual([
      ['453', '200'],
      ['545', '508'],
    ])
  })

  it('keeps <= maxGroupsPerRow on a single row and balances 5 and 6 groups', () => {
    expect(splitChunkRows(['453', '200', '545'], 3)).toEqual([['453', '200', '545']])
    expect(splitChunkRows(['1', '2', '3', '4', '5'], 3)).toEqual([
      ['1', '2', '3'],
      ['4', '5'],
    ])
    expect(splitChunkRows(['1', '2', '3', '4', '5', '6'], 3)).toEqual([
      ['1', '2', '3'],
      ['4', '5', '6'],
    ])
  })
})

describe('numbermemory/garden — dynamic font scaling', () => {
  it('progressively reduces font size as digit count climbs past 12 and 20+', () => {
    const d4 = numberDisplayFontClass(4)
    const d9 = numberDisplayFontClass(9)
    const d12 = numberDisplayFontClass(12)
    const d20 = numberDisplayFontClass(20)
    const d24 = numberDisplayFontClass(24)
    expect(new Set([d4, d9, d12, d20, d24]).size).toBe(5)

    const i4 = inputDisplayFontClass(4)
    const i12 = inputDisplayFontClass(12)
    const i20 = inputDisplayFontClass(20)
    const i24 = inputDisplayFontClass(24)
    expect(new Set([i4, i12, i20, i24]).size).toBe(4)
  })
})

describe('numbermemory/garden — computeDigitDiff', () => {
  it('identifies exact matches, single-digit mismatches, and missing tail digits', () => {
    const diff = computeDigitDiff('453200', '453700')
    expect(diff.matchedCount).toBe(5)
    expect(diff.mismatchCount).toBe(1)
    expect(diff.missingCount).toBe(0)
    expect(diff.firstErrorIndex).toBe(3)
    expect(diff.cells[3]).toEqual({ index: 3, targetDigit: '2', guessDigit: '7', status: 'mismatch' })
    expect(diff.grouped).toHaveLength(2)
    expect(diff.grouped[0]).toHaveLength(3)
    expect(diff.grouped[1]).toHaveLength(3)
    expect(diff.summary).toContain('digit 4')
    expect(diff.summary).toContain('typed 7')
    expect(diff.summary).toContain('expected 2')
  })

  it('marks missing digits when player submits early', () => {
    const diff = computeDigitDiff('987654', '987')
    expect(diff.matchedCount).toBe(3)
    expect(diff.mismatchCount).toBe(0)
    expect(diff.missingCount).toBe(3)
    expect(diff.firstErrorIndex).toBe(3)
    expect(diff.cells[3].status).toBe('missing')
    expect(diff.cells[3].guessDigit).toBeNull()
    expect(diff.summary).toContain('3 of 6')
  })

  it('preserves 3-digit chunking on 12-digit diffs', () => {
    const diff = computeDigitDiff('453200545508', '453209545501')
    expect(diff.grouped.map((g) => g.length)).toEqual([3, 3, 3, 3])
    expect(diff.matchedCount).toBe(10)
    expect(diff.mismatchCount).toBe(2)
    expect(diff.firstErrorIndex).toBe(5)
  })
})

describe('numbermemory/garden — cognitive benchmark & unified level copy', () => {
  it('uses growth-oriented copy below 7-digit avg and preserves Top N% at/above avg', () => {
    expect(HUMAN_AVG_DIGITS).toBe(7)
    expect(getCognitiveBenchmark(0).tier).toBe('Warming Up')
    expect(getCognitiveBenchmark(0).shortSummary).toContain('Human avg is 7')

    for (let n = 1; n < HUMAN_AVG_DIGITS; n++) {
      const bm = getCognitiveBenchmark(n)
      expect(bm.percentileLabel).not.toMatch(/Top\s+/i)
      expect(bm.shortSummary).not.toMatch(/Top\s+/i)
      expect(bm.shortSummary).toBe(`Human avg is 7 · ${7 - n} more to match`)
    }
    expect(getCognitiveBenchmark(5).shortSummary).toBe('Human avg is 7 · 2 more to match')

    expect(getCognitiveBenchmark(7).percentileLabel).toBe('Top 50%')
    expect(getCognitiveBenchmark(7).comparison).toContain('Matches 7-digit avg')
    expect(getCognitiveBenchmark(9).percentileLabel).toBe('Top 18%')
    expect(getCognitiveBenchmark(10).percentileLabel).toBe('Top 10%')
    expect(getCognitiveBenchmark(12).percentileLabel).toBe('Top 2%')
    expect(getCognitiveBenchmark(15).percentileLabel).toBe('Top 1%')
  })

  it('formats platform-aware recall hints for incomplete vs complete digit entry', () => {
    expect(formatRecallHint(0, 1, false)).toBe('Enter 1 digit')
    expect(formatRecallHint(0, 3, false)).toBe('Enter 3 digits')
    expect(formatRecallHint(1, 3, false)).toBe('Enter 2 more digits')
    expect(formatRecallHint(2, 3, false)).toBe('Enter 1 more digit')
    expect(formatRecallHint(3, 3, false)).toBe('Tap ✓ to submit')
    expect(formatRecallHint(2, 3, true)).toBe('Enter 1 more digit')
    expect(formatRecallHint(3, 3, true)).toBe('Press Enter to submit')
  })

  it('formats unified cleared and game-over headlines without level off-by-one', () => {
    expect(formatClearedHeadline(5, 6)).toBe('Level 5 Cleared · Next: 6 digits')
    expect(formatGameOverHeadline(5, true)).toBe('New Best · 5 Digits')
    expect(formatGameOverHeadline(5, false)).toBe('Cleared 5 Digits')
    expect(formatGameOverHeadline(0, false)).toBe('Missed at Level 1')
    expect(formatGameOverSubtitle(5, 6)).toBe('Cleared 5 · Missed at 6 digits')
    expect(formatGameOverSubtitle(0, 1)).toBe('Cleared 0 · Missed at 1 digit')
  })
})

describe('numbermemory/garden — digit slots, interactive target guard, and CVD tokens', () => {
  it('builds grouped digit slot states accurately', () => {
    const groups = buildDigitSlotGroups(6, 2)
    expect(groups).toEqual([
      ['filled', 'filled', 'active'],
      ['empty', 'empty', 'empty'],
    ])
  })

  it('detects buttons, links, and inputs as interactive targets to prevent Enter hijacking', () => {
    const mkTarget = (matched: boolean) =>
      ({ closest: () => (matched ? {} : null) }) as unknown as EventTarget

    expect(isInteractiveTarget(mkTarget(true))).toBe(true)
    expect(isInteractiveTarget(mkTarget(false))).toBe(false)
    expect(isInteractiveTarget(null)).toBe(false)
  })

  it('exposes valid botanical hex color tokens without cobalt blue and with 400ms overlay shield', () => {
    expect(OVERLAY_SHIELD_MS).toBe(400)
    for (const [key, val] of Object.entries(NM_COLORS)) {
      expect(val, key).toMatch(/^#[0-9a-fA-F]{6,8}$/)
    }
    const vals = Object.values(NM_COLORS).map((v) => v.toLowerCase())
    expect(vals).not.toContain('#10348c')
    expect(vals).not.toContain('#e8f1fb')
    expect(vals).not.toContain('#1b4f8a')
    expect(vals).not.toContain('#123966')
    expect(NM_COLORS.slotEmptyBorder).toBe('#735a3b')
    expect(NM_COLORS.correctBg).not.toBe(NM_COLORS.wrongBg)
    expect(NM_COLORS.trackEmptyBg).not.toBe(NM_COLORS.cardBg)
  })
})
