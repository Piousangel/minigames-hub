import { describe, expect, it } from 'vitest'
import {
  CONSERVATORY_TITLES,
  MAX_CAMPAIGN_LEVEL,
  TARGET_DOWN,
  TIERS,
  TOTAL_CARDS,
  buildShareText,
  canDealStock,
  canExecuteMove,
  cardLabel,
  computeBoardScore,
  computeRating,
  countTotalCards,
  createGameState,
  createRunTimer,
  findBestMove,
  findSmartDestination,
  formatTime,
  generateDeal,
  getCampaignConfig,
  getDailyConfig,
  getDailyNumber,
  getPracticeConfig,
  isMovableRun,
  runStartIndex,
  stateApplyGoldenPocketRescue,
  stateDealStock,
  stateExecuteMove,
  stateUndo,
  updateRunTimer,
  type SpiderCard,
  type SpiderState,
  type SuitIndex,
} from './spiderBloom'

function dayKeyOffset(baseIsoDate: string, offsetDays: number): string {
  const [y, m, d] = baseIsoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays))
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`
}

function collectAllCards(state: Pick<SpiderState, 'tableau' | 'stock' | 'completed' | 'pocketCard'>): SpiderCard[] {
  const out: SpiderCard[] = []
  for (const col of state.tableau) out.push(...col)
  for (const deal of state.stock) out.push(...deal)
  for (const run of state.completed) out.push(...run.cards)
  if (state.pocketCard) out.push(state.pocketCard)
  return out
}

function assertDeckConservation(
  state: Pick<SpiderState, 'tableau' | 'stock' | 'completed' | 'pocketCard' | 'suitCount'>,
) {
  expect(countTotalCards(state)).toBe(TOTAL_CARDS)
  const cards = collectAllCards(state)
  expect(cards).toHaveLength(TOTAL_CARDS)

  const ids = new Set(cards.map((c) => c.id))
  expect(ids.size).toBe(TOTAL_CARDS)

  const rankCounts = new Array<number>(14).fill(0)
  const suitCounts = new Array<number>(4).fill(0)
  for (const c of cards) {
    expect(c.rank).toBeGreaterThanOrEqual(1)
    expect(c.rank).toBeLessThanOrEqual(13)
    rankCounts[c.rank]++
    suitCounts[c.suit]++
  }
  for (let r = 1; r <= 13; r++) expect(rankCounts[r]).toBe(8)

  if (state.suitCount === 1) {
    expect(suitCounts).toEqual([104, 0, 0, 0])
  } else if (state.suitCount === 2) {
    expect(suitCounts).toEqual([52, 52, 0, 0])
  } else {
    expect(suitCounts).toEqual([26, 26, 26, 26])
  }
}

function makeCard(id: number, suit: SuitIndex, rank: number, up = true): SpiderCard {
  return { id, suit, rank, up }
}

describe('Spider Bloom engine — 100 Campaign Gardens & 1,000 Daily UTC deals', () => {
  it('generates all 100 Campaign Gardens with exact 104-card conservation, suit distribution, and layout', () => {
    const fingerprints = new Set<string>()
    for (let lvl = 1; lvl <= MAX_CAMPAIGN_LEVEL; lvl++) {
      const cfg = getCampaignConfig(lvl)
      if (lvl <= 35) expect(cfg.suitCount).toBe(1)
      else if (lvl <= 75) expect(cfg.suitCount).toBe(2)
      else expect(cfg.suitCount).toBe(4)

      const st = createGameState(cfg)
      assertDeckConservation(st)

      // Exact initial tableau layout: 4×6 + 6×5 = 54 cards, top face-up, rest face-down
      expect(st.tableau).toHaveLength(10)
      for (let c = 0; c < 10; c++) {
        const expectedLen = TARGET_DOWN[c] + 1
        expect(st.tableau[c]).toHaveLength(expectedLen)
        for (let i = 0; i < expectedLen - 1; i++) {
          expect(st.tableau[c][i].up).toBe(false)
        }
        expect(st.tableau[c][expectedLen - 1].up).toBe(true)
      }

      // Exact stock layout: 5 deals × 10 face-down cards = 50 cards
      expect(st.stock).toHaveLength(5)
      for (const deal of st.stock) {
        expect(deal).toHaveLength(10)
        for (const card of deal) expect(card.up).toBe(false)
      }

      const fp = st.tableau.map((col) => col.map((c) => `${c.suit}:${c.rank}`).join(',')).join('|')
      fingerprints.add(fp)
    }

    expect(fingerprints.size).toBe(MAX_CAMPAIGN_LEVEL)
  })

  it('replays constructive solution moves cleanly to 8 completed K→A runs on campaign boundaries', () => {
    for (const lvl of [1, 18, 35, 36, 55, 75, 76, 88, 100]) {
      const cfg = getCampaignConfig(lvl)
      const deal = generateDeal(cfg, true)
      expect(deal.solutionMoves && deal.solutionMoves.length > 0).toBe(true)

      const st = createGameState(cfg)
      for (const step of deal.solutionMoves ?? []) {
        if (step.type === 'stock') {
          const dealt = stateDealStock(st)
          expect(dealt.dealt, `level ${lvl} stock deal`).toBe(true)
        } else {
          const fromCol = st.tableau[step.from!]
          const cardIndex = fromCol.length - step.count!
          const res = stateExecuteMove(
            st,
            { type: 'tableau', col: step.from!, cardIndex },
            { type: 'tableau', col: step.to! },
          )
          expect(res.moved, `level ${lvl} move ${step.from}->${step.to} (${step.count})`).toBe(true)
        }
      }
      expect(st.won, `level ${lvl} won`).toBe(true)
      expect(st.completed).toHaveLength(8)
      assertDeckConservation(st)
    }
  })

  it('generates 1,000 consecutive Daily UTC deals with exact 104-card conservation and 0 modulo aliasing', () => {
    const fingerprints = new Set<string>()
    const pairCounts = new Map<string, number>()

    for (let offset = 0; offset < 1000; offset++) {
      const dayKey = dayKeyOffset('2026-01-01', offset)
      const cfg = getDailyConfig(dayKey)
      expect(cfg.dayNumber).toBe(offset + 1)
      expect(getDailyNumber(dayKey)).toBe(offset + 1)

      const st = createGameState(cfg)
      assertDeckConservation(st)

      // Track coprime (tier × conservatory title) combinations
      const pairKey = `${cfg.tierId}::${cfg.title}`
      pairCounts.set(pairKey, (pairCounts.get(pairKey) ?? 0) + 1)

      const fp =
        st.tableau.map((col) => col.map((c) => `${c.suit}:${c.rank}`).join(',')).join('|') +
        '#' +
        st.stock.map((d) => d.map((c) => `${c.suit}:${c.rank}`).join(',')).join('/')
      fingerprints.add(fp)
    }

    // All 1,000 consecutive daily deals are unique
    expect(fingerprints.size).toBe(1000)

    // Coprime 3 tiers × 7 titles = 21 unique combinations, evenly distributed (47 or 48 each in 1,000 days)
    expect(pairCounts.size).toBe(TIERS.length * CONSERVATORY_TITLES.length)
    for (const count of pairCounts.values()) {
      expect(count).toBeGreaterThanOrEqual(47)
      expect(count).toBeLessThanOrEqual(48)
    }
  })

  it('is strictly deterministic for identical seeds and supports practice configs', () => {
    const a = createGameState(getDailyConfig('2026-12-27'))
    const b = createGameState(getDailyConfig('2026-12-27'))
    expect(a.tableau).toEqual(b.tableau)
    expect(a.stock).toEqual(b.stock)

    const p4 = createGameState(getPracticeConfig(4, 3))
    expect(p4.suitCount).toBe(4)
    assertDeckConservation(p4)
  })
})

describe('Spider Bloom rules — runs, stacking, K→A collapse, stock deal, Undo & Golden Pocket', () => {
  it('enforces same-suit descending movable runs and any-suit descending target stacking', () => {
    const st = createGameState(getCampaignConfig(40)) // 2-suit
    st.tableau = Array.from({ length: 10 }, () => [])
    st.stock = []
    st.completed = []
    st.tableau[0] = [
      makeCard(0, 0, 9, true),
      makeCard(1, 0, 8, true),
      makeCard(2, 0, 7, true),
    ]
    st.tableau[1] = [
      makeCard(3, 0, 9, true),
      makeCard(4, 1, 8, true), // suit break
      makeCard(5, 1, 7, true),
    ]
    st.tableau[2] = [makeCard(6, 1, 10, true)] // different suit, rank + 1 target

    // Pure same-suit run moves from index 0
    expect(isMovableRun(st.tableau[0], 0)).toBe(true)
    expect(runStartIndex(st.tableau[0])).toBe(0)

    // Mixed-suit run cannot move from index 0, only from index 1
    expect(isMovableRun(st.tableau[1], 0)).toBe(false)
    expect(isMovableRun(st.tableau[1], 1)).toBe(true)
    expect(runStartIndex(st.tableau[1])).toBe(1)

    // Any-suit descending target stacking works (9♠-8♠-7♠ onto 10♥)
    expect(canExecuteMove(st, { type: 'tableau', col: 0, cardIndex: 0 }, { type: 'tableau', col: 2 })).toBe(true)
    expect(canExecuteMove(st, { type: 'tableau', col: 1, cardIndex: 0 }, { type: 'tableau', col: 2 })).toBe(false)

    const res = stateExecuteMove(st, { type: 'tableau', col: 0, cardIndex: 0 }, { type: 'tableau', col: 2 })
    expect(res.moved).toBe(true)
    expect(st.tableau[0]).toHaveLength(0)
    expect(st.tableau[2]).toHaveLength(4)
  })

  it('automatically collapses completed 13-card K→A same-suit runs, flips hidden card, and restores via Undo', () => {
    const st = createGameState(getCampaignConfig(1))
    // Preserve total 104 cards by constructing a valid partition:
    // col 0: 1 face-down card + K..2 of spades (12 cards)
    // col 1: A of spades (1 card)
    // col 2..9: remaining cards
    const all = collectAllCards(st)
    const spadesByRank = new Map<number, SpiderCard[]>()
    for (const c of all) {
      const list = spadesByRank.get(c.rank) ?? []
      list.push(c)
      spadesByRank.set(c.rank, list)
    }
    const used = new Set<number>()
    const takeRank = (rank: number, up: boolean): SpiderCard => {
      const card = spadesByRank.get(rank)!.pop()!
      used.add(card.id)
      return { ...card, up }
    }

    const hiddenUnder = takeRank(5, false)
    const runTop12: SpiderCard[] = []
    for (let r = 13; r >= 2; r--) runTop12.push(takeRank(r, true))
    const ace = takeRank(1, true)
    const rest = all.filter((c) => !used.has(c.id)).map((c) => ({ ...c, up: true }))

    st.stock = []
    st.completed = []
    st.tableau = Array.from({ length: 10 }, () => [])
    st.tableau[0] = [hiddenUnder, ...runTop12]
    st.tableau[1] = [ace]
    st.tableau[2] = rest
    st.score = computeBoardScore(st)
    assertDeckConservation(st)

    const res = stateExecuteMove(st, { type: 'tableau', col: 1, cardIndex: 0 }, { type: 'tableau', col: 0 })
    expect(res.moved).toBe(true)
    expect(res.collapsed).toHaveLength(1)
    expect(res.collapsed?.[0].flipped).toBe(true)
    expect(st.completed).toHaveLength(1)
    expect(st.completed[0].cards).toHaveLength(13)
    expect(st.tableau[0]).toHaveLength(1)
    expect(st.tableau[0][0].up).toBe(true)
    assertDeckConservation(st)

    // Undo restores the collapsed 13-card run AND hides the flipped card again
    const undone = stateUndo(st)
    expect(undone?.undone).toBe(true)
    expect(st.completed).toHaveLength(0)
    expect(st.tableau[0]).toHaveLength(13)
    expect(st.tableau[0][0].up).toBe(false)
    expect(st.tableau[1]).toHaveLength(1)
    assertDeckConservation(st)
  })

  it('enforces the stock empty-column rule when >=10 tableau cards exist and avoids deadlock when <10 remain', () => {
    const st = createGameState(getCampaignConfig(1))
    // Initially all 10 columns are non-empty -> stock deal allowed
    expect(canDealStock(st).ok).toBe(true)
    const dealt = stateDealStock(st)
    expect(dealt.dealt).toBe(true)
    expect(st.stock).toHaveLength(4)
    expect(st.tableau[0]).toHaveLength(7)
    assertDeckConservation(st)

    // Undo restores dealt row back to Stock with exact 104-card conservation
    expect(stateUndo(st)?.undone).toBe(true)
    expect(st.stock).toHaveLength(5)
    expect(st.tableau[0]).toHaveLength(6)
    assertDeckConservation(st)

    // Move all cards out of col 9 onto col 0 while >=10 tableau cards remain -> stock blocked
    st.tableau[0].push(...st.tableau[9].splice(0))
    const blocked = canDealStock(st)
    expect(blocked.ok).toBe(false)
    expect(blocked.reason).toBe('empty_col')
    expect(blocked.emptyCols).toEqual([9])
    expect(stateDealStock(st).dealt).toBe(false)

    // Rare 7-run endgame: only 3 cards left on tableau + 1 stock deal (10 cards) -> allowed without deadlock
    const endgame = createGameState(getCampaignConfig(1))
    const all = collectAllCards(endgame)
    endgame.completed = Array.from({ length: 7 }, (_, i) => ({
      suit: 0 as SuitIndex,
      cards: all.slice(i * 13, (i + 1) * 13),
    }))
    endgame.stock = [all.slice(91, 101).map((c) => ({ ...c, up: false }))]
    endgame.tableau = Array.from({ length: 10 }, () => [])
    endgame.tableau[0] = all.slice(101, 104).map((c) => ({ ...c, up: true }))
    assertDeckConservation(endgame)

    expect(canDealStock(endgame).ok).toBe(true)
    const endgameDeal = stateDealStock(endgame)
    expect(endgameDeal.dealt).toBe(true)
    expect(endgame.stock).toHaveLength(0)
    assertDeckConservation(endgame)
  })

  it('keeps Golden Pocket Rescue strictly once-per-board and monotonic across Undo', () => {
    const st = createGameState(getCampaignConfig(1))
    expect(st.rescueUsed).toBe(false)
    expect(st.pocketEnabled).toBe(false)

    const topIdx = st.tableau[0].length - 1
    // Cannot move to pocket before unlock
    expect(canExecuteMove(st, { type: 'tableau', col: 0, cardIndex: topIdx }, { type: 'pocket' })).toBe(false)

    const rescue = stateApplyGoldenPocketRescue(st)
    expect(rescue?.rescued).toBe(true)
    expect(st.rescueUsed).toBe(true)
    expect(st.pocketEnabled).toBe(true)
    // Second rescue attempt rejected
    expect(stateApplyGoldenPocketRescue(st)).toBeNull()

    // Park 1 single top card in Golden Pocket
    const parked = stateExecuteMove(st, { type: 'tableau', col: 0, cardIndex: topIdx }, { type: 'pocket' })
    expect(parked.moved).toBe(true)
    expect(st.pocketCard).not.toBeNull()
    assertDeckConservation(st)

    // Undo returns card to tableau while keeping Golden Pocket monotonically unlocked
    const undoRes = stateUndo(st)
    expect(undoRes?.undone).toBe(true)
    expect(undoRes?.rescueUsed).toBe(true)
    expect(undoRes?.pocketEnabled).toBe(true)
    expect(st.rescueUsed).toBe(true)
    expect(st.pocketEnabled).toBe(true)
    expect(st.pocketCard).toBeNull()
    assertDeckConservation(st)
  })

  it('provides valid smart destinations, heuristic hints, ratings, share text, and pause-safe timer', () => {
    const st = createGameState(getCampaignConfig(1))
    const hint = findBestMove(st)
    expect(hint).not.toBeNull()
    if (hint && hint.type === 'move') {
      expect(canExecuteMove(st, hint.src, hint.dst)).toBe(true)
      const smart = findSmartDestination(st, hint.src)
      expect(smart).not.toBeNull()
    }

    expect(cardLabel(makeCard(0, 0, 13, true))).toBe('K♠')
    expect(cardLabel(makeCard(1, 1, 1, true))).toBe('A♥')
    expect(formatTime(125)).toBe('2:05')

    // Pause-safe accumulating timer: 0s jump during pause/hidden window
    const timer = createRunTimer(1000)
    expect(updateRunTimer(timer, 1000, true)).toBe(0)
    expect(updateRunTimer(timer, 6000, true)).toBe(5)
    // Pause for 60 seconds (Help modal or tab hidden)
    expect(updateRunTimer(timer, 6000, false)).toBe(5)
    expect(updateRunTimer(timer, 66_000, false)).toBe(5)
    // Resume: elapsed stays strictly 5s, then ticks cleanly
    expect(updateRunTimer(timer, 66_000, true)).toBe(5)
    expect(updateRunTimer(timer, 70_000, true)).toBe(9)

    const pureRating = computeRating(st, 120)
    expect(pureRating.pureBonus).toBe(600)
    expect(pureRating.stars).toBe(3)
    const share = buildShareText(st, 120, pureRating)
    expect(share).toContain('SPIDER BLOOM')
    expect(share).toContain('🌿Pure')
  })
})
