import { describe, expect, it } from 'vitest'
import {
  DECK_SIZE,
  INITIAL_STOCK_COUNT,
  MAX_CAMPAIGN_LEVEL,
  PARENTS,
  SLOTS,
  TABLEAU_COUNT,
  buildShareText,
  clamp,
  computeMedal,
  countTableauRemaining,
  createDealState,
  formatTime,
  generateCampaignDeal,
  generateDailyDeal,
  getDailyNumber,
  getExposedSlots,
  getPlayableSlots,
  getUtcDayKey,
  isRankAdjacent,
  isSlotExposed,
  stateActivateWild,
  stateDrawStock,
  statePlayCard,
  stateRestart,
  stateUndo,
  verifyDealSolvable,
} from './meadowPeaks'

describe('Meadow Peaks — Pure 52-Card Tri-Peaks Engine', () => {
  it('enforces exact 28-slot Tri-Peaks topology (3 + 6 + 9 + 10) and symmetric parent links', () => {
    expect(SLOTS).toHaveLength(TABLEAU_COUNT)
    expect(SLOTS.filter((s) => s.row === 0)).toHaveLength(3)
    expect(SLOTS.filter((s) => s.row === 1)).toHaveLength(6)
    expect(SLOTS.filter((s) => s.row === 2)).toHaveLength(9)
    expect(SLOTS.filter((s) => s.row === 3)).toHaveLength(10)

    for (const slot of SLOTS) {
      if (slot.row < 3) {
        expect(slot.children).toHaveLength(2)
        for (const childId of slot.children) {
          expect(PARENTS[childId]).toContain(slot.id)
        }
      } else {
        expect(slot.children).toHaveLength(0)
      }
    }
  })

  it('implements classic ±1 wrap-around adjacency including A <-> K wrap and guards invalid ranks', () => {
    expect(isRankAdjacent(1, 13)).toBe(true)
    expect(isRankAdjacent(13, 1)).toBe(true)
    expect(isRankAdjacent(1, 2)).toBe(true)
    expect(isRankAdjacent(13, 12)).toBe(true)
    expect(isRankAdjacent(7, 8)).toBe(true)
    expect(isRankAdjacent(7, 6)).toBe(true)
    expect(isRankAdjacent(7, 7)).toBe(false)
    expect(isRankAdjacent(1, 3)).toBe(false)
    expect(isRankAdjacent(13, 2)).toBe(false)
    expect(isRankAdjacent(0, 1)).toBe(false)
    expect(isRankAdjacent(14, 13)).toBe(false)
    expect(isRankAdjacent(Number.NaN, 1)).toBe(false)
  })

  it('verifies all 100 Campaign Peaks have exact 52 unique cards and 100% no-Wild solvability', () => {
    for (let lvl = 1; lvl <= MAX_CAMPAIGN_LEVEL; lvl++) {
      const deal = generateCampaignDeal(lvl)
      expect(deal.mode).toBe('campaign')
      expect(deal.level).toBe(lvl)
      expect(deal.tableau).toHaveLength(TABLEAU_COUNT)
      expect(deal.stock).toHaveLength(INITIAL_STOCK_COUNT)

      const res = verifyDealSolvable(deal)
      expect(res.ok, `Campaign Peak ${lvl} failed: ${res.reason}`).toBe(true)
      expect(res.score).toBeGreaterThanOrEqual(2800)
    }
  })

  it('verifies 1,000 consecutive Daily UTC deals have exact 52 unique cards and 100% no-Wild solvability', () => {
    const startUtc = Date.UTC(2026, 0, 1)
    for (let d = 0; d < 1000; d++) {
      const dayKey = getUtcDayKey(new Date(startUtc + d * 86400000))
      const deal = generateDailyDeal(dayKey)
      expect(deal.mode).toBe('daily')
      expect(deal.dayKey).toBe(dayKey)
      expect(deal.dayNumber).toBe(d + 1)
      expect(deal.tableau.length + deal.stock.length + 1).toBe(DECK_SIZE)

      const res = verifyDealSolvable(deal)
      expect(res.ok, `Daily UTC ${dayKey} (#${d + 1}) failed: ${res.reason}`).toBe(true)
    }
  })

  it('is strictly deterministic for identical seeds across repeated calls', () => {
    const d1 = generateDailyDeal('2026-12-27')
    const d2 = generateDailyDeal('2026-12-27')
    expect(d1).toEqual(d2)

    const c1 = generateCampaignDeal(42)
    const c2 = generateCampaignDeal(42)
    expect(c1).toEqual(c2)
    expect(getDailyNumber('2026-01-01')).toBe(1)
  })

  it('strictly preserves Wild Blossom entitlement across Undo-after-Wild and normal Undo', () => {
    const deal = generateCampaignDeal(1)
    const st = createDealState(deal)

    // Activate Wild Blossom once
    expect(stateActivateWild(st)).toEqual({ activated: true })
    expect(st.wildUnlocked).toBe(true)
    expect(st.wildOnWaste).toBe(true)
    expect(st.wildConsumed).toBe(false)

    // Second Wild activation is blocked
    expect(stateActivateWild(st)).toBeNull()

    // With Wild active, drawing stock is blocked so Wild isn't wasted accidentally
    expect(stateDrawStock(st)).toEqual({ blocked: true, reason: 'wild_active' })

    // Any exposed base card (slot 18) can be played on Wild
    const playRes = statePlayCard(st, 18)
    expect(playRes && !playRes.blocked).toBe(true)
    if (playRes && !playRes.blocked) {
      expect(playRes.usedWild).toBe(true)
      expect(playRes.streak).toBe(1)
      expect(playRes.points).toBe(100)
    }
    expect(st.wildUnlocked).toBe(true)
    expect(st.wildOnWaste).toBe(false)
    expect(st.wildConsumed).toBe(true)

    // Undo immediately restores wildOnWaste without destroying or duplicating entitlement
    const undoRes = stateUndo(st)
    expect(undoRes).toMatchObject({
      undone: true,
      type: 'play',
      slot: 18,
      wildUnlocked: true,
      wildOnWaste: true,
    })
    expect(st.tableau[18].removed).toBe(false)
    expect(st.wildUnlocked).toBe(true)
    expect(st.wildOnWaste).toBe(true)
    expect(st.wildConsumed).toBe(false)
    expect(st.score).toBe(0)
    expect(st.streak).toBe(0)

    // Re-play a different exposed card (slot 27) using the preserved Wild
    const replayRes = statePlayCard(st, 27)
    expect(replayRes && !replayRes.blocked).toBe(true)
    expect(st.wildConsumed).toBe(true)
    expect(st.wildOnWaste).toBe(false)
    expect(stateActivateWild(st)).toBeNull()
  })

  it('auto-flips newly exposed parents, awards peak bonuses, and reverses flips cleanly on Undo', () => {
    const deal = generateCampaignDeal(5)
    const st = createDealState(deal)

    // Initially only row 3 (slots 18..27) are exposed and face-up
    expect(getExposedSlots(st.tableau)).toEqual([18, 19, 20, 21, 22, 23, 24, 25, 26, 27])
    expect(st.tableau[9].faceUp).toBe(false)
    expect(isSlotExposed(9, st.tableau)).toBe(false)

    // Covered card cannot be played
    expect(statePlayCard(st, 9)).toEqual({ blocked: true, reason: 'covered', slot: 9 })

    // Clear slots 18 and 19 (children of slot 9) by setting matching waste ranks
    st.waste.push({ rank: st.tableau[18].rank === 13 ? 1 : st.tableau[18].rank + 1, suit: 0, code: 'X' })
    const r1 = statePlayCard(st, 18)
    expect(r1 && !r1.blocked).toBe(true)
    expect(st.tableau[9].faceUp).toBe(false)

    st.waste.push({ rank: st.tableau[19].rank === 1 ? 13 : st.tableau[19].rank - 1, suit: 0, code: 'X' })
    const r2 = statePlayCard(st, 19)
    expect(r2 && !r2.blocked).toBe(true)
    if (r2 && !r2.blocked) {
      expect(r2.flippedParents).toEqual([9])
    }
    expect(st.tableau[9].faceUp).toBe(true)
    expect(isSlotExposed(9, st.tableau)).toBe(true)

    // Undo reverses flip on slot 9
    const u = stateUndo(st)
    expect(u?.flippedParents).toEqual([9])
    expect(st.tableau[9].faceUp).toBe(false)
    expect(st.tableau[19].removed).toBe(false)
  })

  it('detects out-of-moves cleanly and allows Wild Blossom rescue or Undo recovery', () => {
    const deal = generateCampaignDeal(10)
    const st = createDealState(deal)

    // Exhaust stock to 0 and place a non-adjacent waste card if possible
    while (st.stock.length > 0 && !st.lost) {
      stateDrawStock(st)
    }
    // Force exact stuck condition on remaining exposed cards
    const exposedRanks = new Set(getExposedSlots(st.tableau).map((s) => st.tableau[s].rank))
    let stuckRank = 1
    for (let r = 1; r <= 13; r++) {
      const dn = r === 1 ? 13 : r - 1
      const up = r === 13 ? 1 : r + 1
      if (!exposedRanks.has(dn) && !exposedRanks.has(up)) {
        stuckRank = r
        break
      }
    }
    st.stock = [{ rank: stuckRank, suit: 0, code: 'XS' }]
    st.lost = false
    const drawRes = stateDrawStock(st)
    expect(drawRes && !drawRes.blocked).toBe(true)
    if (getPlayableSlots(st).length === 0) {
      expect(st.lost).toBe(true)
      // Activating Wild clears lost state so player can rescue the board
      expect(stateActivateWild(st)).toEqual({ activated: true })
      expect(st.lost).toBe(false)
      expect(getPlayableSlots(st).length).toBeGreaterThan(0)
    }
  })

  it('handles restart, medals, share text, and guards OOB/NaN inputs safely', () => {
    const deal = generateDailyDeal('2026-12-27')
    const st = createDealState(deal)

    expect(statePlayCard(st, -1)).toBeNull()
    expect(statePlayCard(st, 28)).toBeNull()
    expect(statePlayCard(st, Number.NaN)).toBeNull()
    expect(isSlotExposed(-1, st.tableau)).toBe(false)
    expect(isSlotExposed(99, st.tableau)).toBe(false)
    expect(clamp(Number.NaN, 0, 1)).toBe(0)
    expect(formatTime(-5)).toBe('0:00')
    expect(formatTime(Number.NaN)).toBe('0:00')
    expect(formatTime(125)).toBe('2:05')

    // Replay full solution to win
    for (const step of deal.solution) {
      if (step.type === 'play') statePlayCard(st, step.slot)
      else stateDrawStock(st)
    }
    expect(st.won).toBe(true)
    expect(countTableauRemaining(st)).toBe(0)
    expect(st.peaksCleared).toEqual([true, true, true])
    expect(Number.isFinite(st.score)).toBe(true)

    const medal = computeMedal(st.score, deal.parScore, st.wildUnlocked, st.maxStreak)
    expect(medal.stars).toBeGreaterThanOrEqual(3)
    const share = buildShareText(st, 68, medal)
    expect(share).toContain('MEADOW PEAKS')
    expect(share).toContain('quickminigames.site/meadow-peaks')
    expect(share).toContain('Pure Clear')

    // Restart cleanly restores all 28 tableau and 23 stock
    stateRestart(st)
    expect(st.won).toBe(false)
    expect(st.score).toBe(0)
    expect(countTableauRemaining(st)).toBe(TABLEAU_COUNT)
    expect(st.stock).toHaveLength(INITIAL_STOCK_COUNT)
    expect(st.waste).toHaveLength(1)
  })
})
