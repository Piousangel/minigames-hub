// Mutual edition differentiation for the 7 Classic <-> Botanical pairs.
// Keeps search intent and AdSense review clarity unambiguous by stating genuine
// mechanical differences and providing a direct mutual Classic <-> Botanical link.

export interface EditionPair {
  classicSlug: string
  classicName: string
  botanicalSlug: string
  botanicalName: string
  classicNote: string
  botanicalNote: string
}

export interface EditionInfo {
  currentEdition: 'Classic Edition' | 'Botanical Edition'
  counterpartEdition: 'Classic Edition' | 'Botanical Edition'
  counterpartSlug: string
  counterpartName: string
  note: string
}

export const CLASSIC_BOTANICAL_PAIRS: readonly EditionPair[] = [
  {
    classicSlug: 'solitaire',
    classicName: 'Solitaire',
    botanicalSlug: 'clover-klondike',
    botanicalName: 'Clover Klondike',
    classicNote:
      'Classic Edition offers a fast, minimalist Klondike table with traditional draws; if you want a 100-level Campaign, deterministic Daily UTC boards, and a 1× Golden Reserve Pocket, try the Botanical Edition.',
    botanicalNote:
      'Botanical Edition expands Klondike with a 100-stage Draw-1/Draw-3 Campaign, deterministic Daily UTC deals, and a once-per-board 1× Golden Reserve Pocket; for a minimalist classic table, visit the Classic Edition.',
  },
  {
    classicSlug: 'sudoku',
    classicName: 'Sudoku',
    botanicalSlug: 'meadow-sudoku',
    botanicalName: 'Meadow Sudoku',
    classicNote:
      'Classic Edition delivers a streamlined 9×9 grid for instant number deduction; if you prefer 100 human-logic Campaign Gardens, Daily UTC puzzles, and a 1× Sunbeam Reveal rescue, play the Botanical Edition.',
    botanicalNote:
      'Botanical Edition pairs 100 human-logic-verified Campaign Gardens and Daily UTC boards with a once-per-board 1× Sunbeam Reveal rescue; for a streamlined pure grid, open the Classic Edition.',
  },
  {
    classicSlug: 'mahjong',
    classicName: 'Mahjong Solitaire',
    botanicalSlug: 'botanical-mahjong',
    botanicalName: 'Botanical Mahjong',
    classicNote:
      'Classic Edition presents the traditional single-layout 144-tile Shanghai table; if you want six sculpted 2.5D terrace layouts across 100 solvable Campaign Gardens, 108-tile Daily UTC challenges, and Sunbeam Shuffle, play the Botanical Edition.',
    botanicalNote:
      'Botanical Edition features six sculpted 2.5D layouts across 100 solvable Campaign Gardens, 108-tile Daily UTC deals, and a once-per-board Sunbeam Shuffle; for the traditional single-layout tile table, switch to the Classic Edition.',
  },
  {
    classicSlug: 'freecell',
    classicName: 'FreeCell',
    botanicalSlug: 'meadow-freecell',
    botanicalName: 'Meadow FreeCell',
    classicNote:
      'Classic Edition sticks to a crisp four-cell FreeCell layout for quick standalone deals; if you want 100 solver-verified Campaign stages, deterministic Daily UTC boards, and an optional 5th Gold FreeCell, play the Botanical Edition.',
    botanicalNote:
      'Botanical Edition adds 100 solver-verified Campaign deals, deterministic Daily UTC challenges, and an optional once-per-board 5th Gold FreeCell reserve; for the traditional four-cell table, jump to the Classic Edition.',
  },
  {
    classicSlug: 'spider',
    classicName: 'Spider Solitaire',
    botanicalSlug: 'spider-bloom',
    botanicalName: 'Spider Bloom',
    classicNote:
      'Classic Edition keeps two-deck Spider Solitaire compact and direct for rapid sessions; if you want 100 reverse-synthesized Campaign Gardens across three suit tiers, Daily UTC deals, and a Golden Pocket, explore the Botanical Edition.',
    botanicalNote:
      'Botanical Edition brings 100 solvable Campaign Gardens across three suit tiers, Daily UTC two-deck deals, and an optional Golden Pocket rescue; for the compact classic table, visit the Classic Edition.',
  },
  {
    classicSlug: 'nonogram',
    classicName: 'Nonogram',
    botanicalSlug: 'nonogram-bloom',
    botanicalName: 'Nonogram Bloom',
    classicNote:
      'Classic Edition gives you a clean minimalist number-grid picross canvas; if you want 100 zero-guessing botanical pixel-art Campaign Blooms, Daily UTC 10×10 puzzles, and a 1× Botanical Hint, switch to the Botanical Edition.',
    botanicalNote:
      'Botanical Edition curates 100 zero-guessing botanical Campaign Blooms, Daily UTC 10×10 boards, and a once-per-board 1× Botanical Hint; for a minimalist monochrome grid, try the Classic Edition.',
  },
  {
    classicSlug: 'tripeaks',
    classicName: 'TriPeaks Solitaire',
    botanicalSlug: 'meadow-peaks',
    botanicalName: 'Meadow Peaks',
    classicNote:
      'Classic Edition focuses on brisk, endless-deal TriPeaks runs with minimal chrome; if you want 100 solvable Campaign Peaks, Daily UTC boards, and a streak-preserving Wild Blossom wildcard, play the Botanical Edition.',
    botanicalNote:
      'Botanical Edition upgrades TriPeaks with 100 solver-checked Campaign Peaks, deterministic Daily UTC layouts, and a streak-preserving Wild Blossom wildcard; for quick endless classic deals, open the Classic Edition.',
  },
]

const EDITION_BY_SLUG = new Map<string, EditionInfo>()
for (const pair of CLASSIC_BOTANICAL_PAIRS) {
  EDITION_BY_SLUG.set(pair.classicSlug, {
    currentEdition: 'Classic Edition',
    counterpartEdition: 'Botanical Edition',
    counterpartSlug: pair.botanicalSlug,
    counterpartName: pair.botanicalName,
    note: pair.classicNote,
  })
  EDITION_BY_SLUG.set(pair.botanicalSlug, {
    currentEdition: 'Botanical Edition',
    counterpartEdition: 'Classic Edition',
    counterpartSlug: pair.classicSlug,
    counterpartName: pair.classicName,
    note: pair.botanicalNote,
  })
}

export function getEditionInfo(slug: string): EditionInfo | undefined {
  return EDITION_BY_SLUG.get(slug)
}
