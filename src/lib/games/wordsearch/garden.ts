// Pure Garden Paper Word Search module (Ha · Hb · Hc).
// Zero React / DOM / storage dependencies — deterministic themed puzzle generation
// with balanced horizontal/vertical/diagonal directions & letter intersections,
// 8-direction angle-snap drag geometry, continuous SVG highlighter capsule math,
// progressive 2-stage hints, daily seeded puzzles, and WCAG 2.1 + Machado CVD palette.

import { shuffle, type Cell, type PlacedWord, type Rng, type WordSearchState } from './engine'

export type WordSearchDifficulty = 'easy' | 'normal' | 'hard'
export type WordSearchMode = 'theme' | 'daily'

export interface DifficultyConfig {
  id: WordSearchDifficulty
  label: string
  shortLabel: string
  size: number
  wordCount: number
  maxWordLen: number
  allowReverse: boolean
}

export const GARDEN_DIFFICULTIES: readonly WordSearchDifficulty[] = ['easy', 'normal', 'hard']
export const DEFAULT_DIFFICULTY: WordSearchDifficulty = 'normal'

export const DIFFICULTY_CONFIGS: Record<WordSearchDifficulty, DifficultyConfig> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    shortLabel: '8×8',
    size: 8,
    wordCount: 6,
    maxWordLen: 7,
    allowReverse: false,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    shortLabel: '10×10',
    size: 10,
    wordCount: 7,
    maxWordLen: 8,
    allowReverse: true,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    shortLabel: '12×12',
    size: 12,
    wordCount: 9,
    maxWordLen: 8,
    allowReverse: true,
  },
}

export interface WordTheme {
  id: string
  label: string
  shortLabel: string
  tagline: string
  words: readonly string[]
}

export const GARDEN_THEMES: readonly WordTheme[] = [
  {
    id: 'garden',
    label: 'Botanical Garden',
    shortLabel: 'Garden',
    tagline: 'Blooms, leaves, and quiet paths',
    words: [
      'CLOVER', 'PETAL', 'BLOOM', 'MOSS', 'FERN', 'IVY', 'ROSE', 'LILY',
      'TULIP', 'DAISY', 'STEM', 'ROOT', 'SEED', 'LEAF', 'ORCHID', 'WILLOW',
    ],
  },
  {
    id: 'ocean',
    label: 'Tidal Cove',
    shortLabel: 'Ocean',
    tagline: 'Waves, shells, and coastal tides',
    words: [
      'CORAL', 'SHELL', 'WHALE', 'OTTER', 'KELP', 'WAVE', 'TIDE', 'PEARL',
      'SHORE', 'CRAB', 'SEAL', 'REEF', 'DRIFT', 'COVE', 'ANCHOR', 'HARBOR',
    ],
  },
  {
    id: 'cosmos',
    label: 'Starlight Sky',
    shortLabel: 'Cosmos',
    tagline: 'Orbits, comets, and night wonders',
    words: [
      'COMET', 'ORBIT', 'SOLAR', 'LUNAR', 'STAR', 'MOON', 'NOVA', 'NEBULA',
      'GALAXY', 'PLANET', 'METEOR', 'ECLIPSE', 'COSMOS', 'QUASAR', 'AURORA', 'ZENITH',
    ],
  },
  {
    id: 'kitchen',
    label: 'Bakery Table',
    shortLabel: 'Kitchen',
    tagline: 'Warm loaves, herbs, and sweet fruit',
    words: [
      'HONEY', 'BREAD', 'APPLE', 'LEMON', 'OLIVE', 'PEACH', 'BERRY', 'TOAST',
      'PASTA', 'SPICE', 'THYME', 'BASIL', 'CREAM', 'SUGAR', 'CIDER', 'MAPLE',
    ],
  },
  {
    id: 'music',
    label: 'Evening Concert',
    shortLabel: 'Music',
    tagline: 'Strings, melodies, and steady tempo',
    words: [
      'CHORD', 'TEMPO', 'FLUTE', 'PIANO', 'VIOLA', 'CELLO', 'LYRIC', 'WALTZ',
      'SONATA', 'MELODY', 'RHYTHM', 'TRUMPET', 'HARP', 'CHOIR', 'CADENCE', 'OPERA',
    ],
  },
  {
    id: 'travel',
    label: 'Postcard Trail',
    shortLabel: 'Travel',
    tagline: 'Bridges, valleys, and scenic trails',
    words: [
      'TRAIL', 'VALLEY', 'ISLAND', 'BRIDGE', 'CANYON', 'MEADOW', 'SUMMIT', 'VILLAGE',
      'COMPASS', 'JOURNAL', 'TICKET', 'PATH', 'COAST', 'RIDGE', 'FOREST', 'HARBOR',
    ],
  },
  {
    id: 'forest',
    label: 'Woodland Walk',
    shortLabel: 'Forest',
    tagline: 'Timber, streams, and woodland wildlife',
    words: [
      'ACORN', 'BIRCH', 'CEDAR', 'MAPLE', 'PINE', 'ROBIN', 'BADGER', 'FOX',
      'DEER', 'OWL', 'BROOK', 'CANOPY', 'TIMBER', 'LICHEN', 'THICKET', 'GLADE',
    ],
  },
  {
    id: 'weather',
    label: 'Sky & Seasons',
    shortLabel: 'Weather',
    tagline: 'Breezes, rain, and turning seasons',
    words: [
      'BREEZE', 'CLOUD', 'STORM', 'FROST', 'RAIN', 'MIST', 'SUNNY', 'AUTUMN',
      'SPRING', 'SUMMER', 'WINTER', 'THUNDER', 'RAINBOW', 'DEWDROP', 'ZEPHYR', 'SOLSTICE',
    ],
  },
]

export const DEFAULT_THEME_ID = GARDEN_THEMES[0].id

export function getThemeById(themeId: string): WordTheme {
  return GARDEN_THEMES.find((t) => t.id === themeId) ?? GARDEN_THEMES[0]
}

export function getNextThemeId(themeId: string): string {
  const idx = GARDEN_THEMES.findIndex((t) => t.id === themeId)
  if (idx < 0) return GARDEN_THEMES[0].id
  return GARDEN_THEMES[(idx + 1) % GARDEN_THEMES.length].id
}

export function getPrevThemeId(themeId: string): string {
  const idx = GARDEN_THEMES.findIndex((t) => t.id === themeId)
  if (idx < 0) return GARDEN_THEMES[0].id
  return GARDEN_THEMES[(idx - 1 + GARDEN_THEMES.length) % GARDEN_THEMES.length].id
}

export function getNextDifficulty(diff: WordSearchDifficulty): WordSearchDifficulty {
  const idx = GARDEN_DIFFICULTIES.indexOf(diff)
  return GARDEN_DIFFICULTIES[(idx + 1) % GARDEN_DIFFICULTIES.length]
}

export const OVERLAY_SHIELD_MS = 400
export const CELL_UNIT = 40
export const CAPSULE_STROKE_WIDTH = 27.5
export const CAPSULE_FILL_OPACITY = 0.46
export const CAPSULE_OUTLINE_WIDTH = 1.6
export const CAPSULE_OUTLINE_OPACITY = 0.76
export const DRAG_FILL_OPACITY = 0.72

export interface CapsuleColor {
  id: string
  fill: string
  stroke: string
  /** Luminous pastel tint for the matched word-list chip (1:1 with board capsule). */
  chipBg: string
}

/**
 * 7 botanical pastel highlighter capsules verified with Python WCAG 2.1 + Machado (2009)
 * CVD (Normal / Protan / Deutan / Tritan):
 * - Ink (#1f160e) over 1x, 2x, AND 3x overlapping capsules: >= 9.4:1 across all 4 vision types!
 * - Capsule outline (0.76 opacity) vs BoardPaper (#fffaf0): >= 3.43:1 across all 4 vision types!
 * - Found chip text (#3d2f22) over every chipBg: >= 9.5:1 across all 4 vision types!
 */
export const CAPSULE_PALETTE: readonly CapsuleColor[] = [
  { id: 'sage', fill: '#8ed4a4', stroke: '#1d6138', chipBg: '#e4f4e8' },
  { id: 'sky', fill: '#8ec7f0', stroke: '#165285', chipBg: '#e3f1fb' },
  { id: 'sunflower', fill: '#f5ce66', stroke: '#8a5600', chipBg: '#fcf2d6' },
  { id: 'blossom', fill: '#f2a6bd', stroke: '#8f2950', chipBg: '#fbe6ed' },
  { id: 'lavender', fill: '#c0aef5', stroke: '#4b368c', chipBg: '#eee9fc' },
  { id: 'apricot', fill: '#f5b482', stroke: '#944312', chipBg: '#fcecdf' },
  { id: 'teal', fill: '#7ed2cc', stroke: '#125e5c', chipBg: '#e0f4f2' },
]

export function getCapsuleColorForIndex(index: number): CapsuleColor {
  const len = CAPSULE_PALETTE.length
  return CAPSULE_PALETTE[((index % len) + len) % len]
}

/**
 * Garden Paper Word Search color system — all text >= 4.5:1, non-text graphics >= 3.0:1
 * across Normal / Protan / Deutan / Tritan.
 */
export const WS_COLORS = {
  // Paper & Frame
  paperBg: '#faf4e8',
  boardPaper: '#fffaf0',
  boardGridLine: '#e6d9c2',
  boardFrameBg: '#ede1c8',
  boardOuterBorder: '#634a2d',
  boardShadow: '#4a351f',
  panelBg: '#f3e9d6',
  panelBorder: '#8c6f4a',
  panelBorderSoft: '#dfd0b6',
  statTrayBg: '#efe4ce',
  statDivider: '#d9c8ab',

  // Typography
  inkDeep: '#1f160e',
  inkSoft: '#57402b',

  // Active Selection Capsule (sunlit gold)
  dragFill: '#f8d264',
  dragStroke: '#8c4b00',

  // Keyboard Cursor & Hint Pulse
  cursorRing: '#10348c',
  cursorFill: 'rgba(16, 52, 140, 0.12)',
  hintStroke: '#944312',
  hintFill: 'rgba(245, 206, 102, 0.42)',

  // Preview Strip States
  previewIdleBg: '#f3e9d6',
  previewIdleBorder: '#dfd0b6',
  previewIdleInk: '#57402b',
  previewActiveBg: '#fef3c7',
  previewActiveBorder: '#8c4b00',
  previewActiveInk: '#1f160e',
  previewFoundBg: '#1f4d2e',
  previewFoundBorder: '#122e1b',
  previewFoundInk: '#ffffff',
  previewErrorBg: '#9c2b1c',
  previewErrorBorder: '#661a10',
  previewErrorInk: '#ffffff',

  // Word List Chips (read-only paper chips — distinct from interactive bordered buttons)
  wordUnfoundBg: '#fffaf0',
  wordUnfoundBorder: '#e2d4bc',
  wordUnfoundInk: '#1f160e',
  wordFoundBg: '#ece2cf',
  wordFoundBorder: '#b5a58d',
  wordFoundInk: '#3d2f22',
  wordHintBorder: '#944312',
  wordHintBg: '#fef3c7',

  // HUD & Controls
  pillBg: '#fffaf0',
  pillBorder: '#8c6f4a',
  btnBg: '#fffaf0',
  btnBorder: '#7a5d3b',
  btnShadowLip: 'rgba(99, 74, 45, 0.24)',
  btnInk: '#1f160e',
  btnActiveBg: '#1f4d2e',
  btnActiveBorder: '#122e1b',
  btnActiveInk: '#ffffff',
  btnDisabledBg: '#ebe1ce',
  btnDisabledBorder: '#9c8669',
  btnDisabledInk: '#57402b',
  resetBtnBg: '#fbf1ec',
  resetBtnBorder: '#a6533c',
  resetBtnInk: '#7a2614',
  primaryBtnBg: '#1f4d2e',
  primaryBtnInk: '#ffffff',
  primaryBtnShadow: '#122e1b',
  accentBtnBg: '#9c3614',
  accentBtnInk: '#ffffff',
  accentBtnShadow: '#611f0a',

  // Badges & Overlays
  badgeGoldBg: '#fef3c7',
  badgeGoldBorder: '#9a5b08',
  badgeGoldInk: '#633704',
  overlayBackdrop: 'rgba(244, 234, 215, 0.94)',
  overlayCardBg: '#fffaf0',
  overlayCardBorder: '#5b3a1e',
  overlayCardShadow: '#3a2410',

  // Dual Inset Focus Ring
  focusRingLight: '#fffaf0',
  focusRingDark: '#10348c',
} as const

// Natural English letter distribution (newspaper word search feel, no awkward Q/X/Z floods).
const FILLER_BAG =
  'EEEEEEEEEEEEAAAAAAAAAIIIIIIIIIOOOOOOOONNNNNNRRRRRRTTTTTTLLLLSSSSUUUUDDDDGGGBBCCMMPPFFHHVVWWYYKJXQZ'

export type DirFamily = 'H' | 'V' | 'D'

const FAMILY_DIRS: Record<DirFamily, { forward: readonly (readonly [number, number])[]; all: readonly (readonly [number, number])[] }> = {
  H: {
    forward: [[0, 1]],
    all: [
      [0, 1],
      [0, -1],
    ],
  },
  V: {
    forward: [[1, 0]],
    all: [
      [1, 0],
      [-1, 0],
    ],
  },
  D: {
    forward: [
      [1, 1],
      [-1, 1],
    ],
    all: [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
    ],
  },
}

/** Deterministic Mulberry32 PRNG. */
export function createSeededRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Local YYYY-MM-DD key for Daily puzzles. */
export function getDailyDateKey(now: Date = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Stable FNV-1a 32-bit hash for Daily mode. */
export function dailySeedFor(dateKey: string, difficulty: WordSearchDifficulty): number {
  const raw = `word-search-garden:${dateKey}:${difficulty}`
  let h = 2166136261 >>> 0
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h || 1
}

/** Deterministic daily theme based on dateKey (cycles across all GARDEN_THEMES). */
export function dailyThemeFor(dateKey: string): WordTheme {
  let h = 2166136261 >>> 0
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return GARDEN_THEMES[h % GARDEN_THEMES.length]
}

/** Direction family of a placed word ('H', 'V', or 'D'). */
export function wordDirectionFamily(cells: readonly Cell[]): DirFamily {
  if (cells.length < 2) return 'H'
  const dr = cells[1].r - cells[0].r
  const dc = cells[1].c - cells[0].c
  if (dr === 0) return 'H'
  if (dc === 0) return 'V'
  return 'D'
}

/** Counts shared intersection cells among placed words. */
export function countIntersections(words: readonly PlacedWord[]): number {
  const seen = new Map<string, number>()
  for (const w of words) {
    for (const cell of w.cells) {
      const k = `${cell.r},${cell.c}`
      seen.set(k, (seen.get(k) ?? 0) + 1)
    }
  }
  let shared = 0
  for (const n of seen.values()) {
    if (n > 1) shared++
  }
  return shared
}

/** Checks if two cell lines share the same axis and overlap (prevents collinear absorption). */
function hasCollinearOverlap(
  candidate: readonly Cell[],
  dr: number,
  dc: number,
  existing: readonly PlacedWord[],
): boolean {
  const candSet = new Set(candidate.map((c) => `${c.r},${c.c}`))
  for (const pw of existing) {
    if (pw.cells.length < 2) continue
    const edr = Math.sign(pw.cells[1].r - pw.cells[0].r)
    const edc = Math.sign(pw.cells[1].c - pw.cells[0].c)
    const sameAxis = (edr === dr && edc === dc) || (edr === -dr && edc === -dc)
    if (!sameAxis) continue
    if (pw.cells.some((c) => candSet.has(`${c.r},${c.c}`))) return true
  }
  return false
}

function startRange(step: number, size: number, len: number): [number, number] {
  if (step === 0) return [0, size - 1]
  if (step > 0) return [0, size - len]
  return [len - 1, size - 1]
}

interface CandidatePlacement {
  cells: Cell[]
  intersections: number
}

function findBestPlacement(
  grid: string[][],
  word: string,
  dirs: readonly (readonly [number, number])[],
  existing: readonly PlacedWord[],
  rng: Rng,
): Cell[] | null {
  const size = grid.length
  const len = word.length
  if (len > size) return null

  const intersecting: CandidatePlacement[] = []
  const open: CandidatePlacement[] = []

  const shuffledDirs = shuffle(dirs, rng)
  for (const [dr, dc] of shuffledDirs) {
    const [rLo, rHi] = startRange(dr, size, len)
    const [cLo, cHi] = startRange(dc, size, len)
    if (rLo > rHi || cLo > cHi) continue

    for (let r0 = rLo; r0 <= rHi; r0++) {
      for (let c0 = cLo; c0 <= cHi; c0++) {
        let ok = true
        let shared = 0
        const cells: Cell[] = []
        for (let i = 0; i < len; i++) {
          const r = r0 + dr * i
          const c = c0 + dc * i
          const cur = grid[r][c]
          if (cur !== '' && cur !== word[i]) {
            ok = false
            break
          }
          if (cur === word[i]) shared++
          cells.push({ r, c })
        }
        if (!ok) continue
        if (hasCollinearOverlap(cells, dr, dc, existing)) continue
        if (shared > 0) intersecting.push({ cells, intersections: shared })
        else open.push({ cells, intersections: 0 })
      }
    }
  }

  // Strongly prefer intersecting placements (crossword-like cohesion) once at least 1 word is placed.
  if (existing.length > 0 && intersecting.length > 0) {
    // Pick among the top-scoring intersecting candidates with randomness.
    const maxShared = intersecting.reduce((m, x) => Math.max(m, x.intersections), 1)
    const preferred = intersecting.filter((x) => x.intersections === maxShared || x.intersections >= 1)
    return preferred[Math.floor(rng() * preferred.length)].cells
  }
  if (open.length > 0) {
    return open[Math.floor(rng() * open.length)].cells
  }
  return null
}

/**
 * Builds a balanced family quota so puzzles always have a rich mix of
 * Horizontal, Vertical, and Diagonal words (fixes legacy 6/7 diagonal bias).
 */
function buildFamilyPlan(wordCount: number, rng: Rng): DirFamily[] {
  const plan: DirFamily[] = []
  const perFamily = Math.floor(wordCount / 3)
  // Interleave D/H/V so diagonals always get open lanes early before grid crowds.
  for (let i = 0; i < perFamily; i++) {
    plan.push('D', 'H', 'V')
  }
  const extras = shuffle<DirFamily>(['H', 'V', 'D'], rng)
  while (plan.length < wordCount) {
    plan.push(extras[plan.length % 3])
  }
  return plan
}

export interface GardenPuzzle {
  state: WordSearchState
  theme: WordTheme
  difficulty: WordSearchDifficulty
  mode: WordSearchMode
  dateKey: string
}

/**
 * Generates a balanced, intersection-rich themed Word Search puzzle.
 * Guarantees deterministic output for any injected `rng`.
 */
export function generateGardenPuzzle(options: {
  difficulty: WordSearchDifficulty
  themeId?: string
  mode?: WordSearchMode
  dateKey?: string
  rng?: Rng
}): GardenPuzzle {
  const difficulty = options.difficulty
  const mode: WordSearchMode = options.mode ?? 'theme'
  const dateKey = options.dateKey ?? getDailyDateKey()
  const cfg = DIFFICULTY_CONFIGS[difficulty]

  const theme =
    mode === 'daily' ? dailyThemeFor(dateKey) : getThemeById(options.themeId ?? DEFAULT_THEME_ID)
  const rng: Rng =
    mode === 'daily' ? createSeededRng(dailySeedFor(dateKey, difficulty)) : (options.rng ?? Math.random)

  const grid: string[][] = Array.from({ length: cfg.size }, () => Array<string>(cfg.size).fill(''))

  // Prefer theme words fitting maxWordLen; order longer-first within a shuffled batch for intersections.
  const eligible = shuffle(
    theme.words.filter((w) => w.length >= 3 && w.length <= cfg.maxWordLen && w.length <= cfg.size),
    rng,
  )
  const candidates = eligible
    .slice(0, Math.min(eligible.length, cfg.wordCount + 4))
    .sort((a, b) => b.length - a.length)
  const overflow = eligible.slice(candidates.length)
  const remainingPool = [...candidates, ...overflow]

  const familyPlan = buildFamilyPlan(cfg.wordCount, rng)
  const words: PlacedWord[] = []
  let reverseUsed = 0
  const maxReverse = difficulty === 'easy' ? 0 : difficulty === 'normal' ? 2 : 4

  for (let slot = 0; slot < cfg.wordCount && remainingPool.length > 0; slot++) {
    const targetFamily = familyPlan[slot] ?? 'H'
    const allowRevHere = cfg.allowReverse && reverseUsed < maxReverse
    const primaryDirs = allowRevHere ? FAMILY_DIRS[targetFamily].all : FAMILY_DIRS[targetFamily].forward

    let chosenIdx = -1
    let cells: Cell[] | null = null

    // First pass: find a word that fits the required direction family (guarantees H/V/D balance).
    for (let wi = 0; wi < remainingPool.length; wi++) {
      const candidate = findBestPlacement(grid, remainingPool[wi], primaryDirs, words, rng)
      if (candidate) {
        chosenIdx = wi
        cells = candidate
        break
      }
    }

    // Fallback: if no word fits targetFamily, try any family.
    if (!cells) {
      const allFallback = [
        ...(allowRevHere ? FAMILY_DIRS.H.all : FAMILY_DIRS.H.forward),
        ...(allowRevHere ? FAMILY_DIRS.V.all : FAMILY_DIRS.V.forward),
        ...(allowRevHere ? FAMILY_DIRS.D.all : FAMILY_DIRS.D.forward),
      ]
      for (let wi = 0; wi < remainingPool.length; wi++) {
        const candidate = findBestPlacement(grid, remainingPool[wi], allFallback, words, rng)
        if (candidate) {
          chosenIdx = wi
          cells = candidate
          break
        }
      }
    }

    if (!cells || chosenIdx < 0) break

    const [word] = remainingPool.splice(chosenIdx, 1)
    const dr = cells.length >= 2 ? cells[1].r - cells[0].r : 0
    const dc = cells.length >= 2 ? cells[1].c - cells[0].c : 1
    if (dc < 0 || (dc === 0 && dr < 0)) reverseUsed++

    cells.forEach((cell, i) => {
      grid[cell.r][cell.c] = word[i]
    })
    words.push({ word, cells, found: false })
  }

  // Sort word list alphabetically for crisp scannability (standard newspaper UX).
  words.sort((a, b) => a.word.localeCompare(b.word))

  // Fill remaining empty cells with natural English letter distribution.
  for (let r = 0; r < cfg.size; r++) {
    for (let c = 0; c < cfg.size; c++) {
      if (grid[r][c] === '') {
        grid[r][c] = FILLER_BAG[Math.floor(rng() * FILLER_BAG.length)]
      }
    }
  }

  return {
    state: { size: cfg.size, grid, words },
    theme,
    difficulty,
    mode,
    dateKey,
  }
}

// The 8 snapped compass directions ordered by atan2 angle (-PI .. +PI)
const ANGLE_DIRS: readonly (readonly [number, number])[] = [
  [0, 1],   // 0°   right
  [1, 1],   // 45°  down-right
  [1, 0],   // 90°  down
  [1, -1],  // 135° down-left
  [0, -1],  // 180° left
  [-1, -1], // -135° up-left
  [-1, 0],  // -90° up
  [-1, 1],  // -45° up-right
]

/**
 * Converts a client pointer position relative to the board rect into a clamped grid cell.
 */
export function clientPointToCell(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  gridSize: number,
): Cell | null {
  if (rect.width <= 0 || rect.height <= 0 || gridSize <= 0) return null
  const relX = (clientX - rect.left) / rect.width
  const relY = (clientY - rect.top) / rect.height
  if (relX < -0.08 || relX > 1.08 || relY < -0.08 || relY > 1.08) return null
  const c = Math.max(0, Math.min(gridSize - 1, Math.floor(relX * gridSize)))
  const r = Math.max(0, Math.min(gridSize - 1, Math.floor(relY * gridSize)))
  return { r, c }
}

/**
 * Smooth 8-direction angle-snap line builder.
 * Projects the vector from `anchor`'s center to `(clientX, clientY)` onto the nearest
 * 45° sector (H / V / 45° diagonal), eliminating dead zones during diagonal drags.
 */
export function snapLineFromClientPoint(
  anchor: Cell,
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  gridSize: number,
): Cell[] {
  if (rect.width <= 0 || rect.height <= 0 || gridSize <= 0) return [anchor]
  const cellW = rect.width / gridSize
  const cellH = rect.height / gridSize
  const anchorX = rect.left + (anchor.c + 0.5) * cellW
  const anchorY = rect.top + (anchor.r + 0.5) * cellH
  const dx = (clientX - anchorX) / cellW
  const dy = (clientY - anchorY) / cellH
  return snapLineFromDelta(anchor, dx, dy, gridSize)
}

/**
 * Pure 8-direction angle-snap in cell-unit coordinates (`dx`, `dy` from anchor center).
 */
export function snapLineFromDelta(anchor: Cell, dx: number, dy: number, gridSize: number): Cell[] {
  const dist = Math.hypot(dx, dy)
  if (dist < 0.38) return [anchor]

  const angle = Math.atan2(dy, dx)
  const sector = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8
  const [dr, dc] = ANGLE_DIRS[sector]

  // Exact projection along the discrete grid step vector (dc, dr).
  const stepLenSq = dc * dc + dr * dr
  const rawSteps = Math.round((dx * dc + dy * dr) / stepLenSq)
  if (rawSteps <= 0) return [anchor]

  // Clamp steps to board bounds.
  let maxSteps = rawSteps
  if (dr > 0) maxSteps = Math.min(maxSteps, gridSize - 1 - anchor.r)
  else if (dr < 0) maxSteps = Math.min(maxSteps, anchor.r)
  if (dc > 0) maxSteps = Math.min(maxSteps, gridSize - 1 - anchor.c)
  else if (dc < 0) maxSteps = Math.min(maxSteps, anchor.c)

  const cells: Cell[] = []
  for (let i = 0; i <= maxSteps; i++) {
    cells.push({ r: anchor.r + dr * i, c: anchor.c + dc * i })
  }
  return cells
}

/**
 * Snaps from an anchor cell to a target cell (used for keyboard cursor selection).
 */
export function snapLineToCell(anchor: Cell, target: Cell, gridSize: number): Cell[] {
  return snapLineFromDelta(anchor, target.c - anchor.c, target.r - anchor.r, gridSize)
}

export interface CapsuleCoords {
  x1: number
  y1: number
  x2: number
  y2: number
}

/**
 * Computes continuous rounded SVG line coordinates for a sequence of cells.
 */
export function capsuleCoordsForCells(cells: readonly Cell[]): CapsuleCoords | null {
  if (cells.length === 0) return null
  const first = cells[0]
  const last = cells[cells.length - 1]
  return {
    x1: (first.c + 0.5) * CELL_UNIT,
    y1: (first.r + 0.5) * CELL_UNIT,
    x2: (last.c + 0.5) * CELL_UNIT,
    y2: (last.r + 0.5) * CELL_UNIT,
  }
}

export function boardViewBoxSize(gridSize: number): number {
  return gridSize * CELL_UNIT
}

export interface ActiveHint {
  word: string
  /** 1 = first letter pulse; 2 = first letter + direction indicator (second letter). */
  stage: 1 | 2
  firstCell: Cell
  secondCell: Cell | null
}

/**
 * Advances progressive hint:
 * - If no active hint (or hinted word was already found), highlights the first unfound word's start cell (stage 1).
 * - If already at stage 1 for an unfound word, upgrades to stage 2 (adds direction to cell 2).
 * - If already at stage 2, cycles to the next unfound word if another exists.
 */
export function computeNextHint(state: WordSearchState, current: ActiveHint | null): ActiveHint | null {
  const unfound = state.words.filter((w) => !w.found)
  if (unfound.length === 0) return null

  if (current) {
    const match = unfound.find((w) => w.word === current.word)
    if (match && current.stage === 1) {
      return {
        word: match.word,
        stage: 2,
        firstCell: match.cells[0],
        secondCell: match.cells[1] ?? null,
      }
    }
    if (match && unfound.length > 1) {
      const idx = unfound.indexOf(match)
      const next = unfound[(idx + 1) % unfound.length]
      return {
        word: next.word,
        stage: 1,
        firstCell: next.cells[0],
        secondCell: null,
      }
    }
    if (match) return current
  }

  const target = unfound[0]
  return {
    word: target.word,
    stage: 1,
    firstCell: target.cells[0],
    secondCell: null,
  }
}

/** Formats elapsed seconds as `MM:SS`. */
export function formatWordSearchTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

const VALID_THEME_IDS: ReadonlySet<string> = new Set(GARDEN_THEMES.map((t) => t.id))

/** Extracts distinct completed theme pack IDs (in canonical GARDEN_THEMES order) from a stats dist map. */
export function extractCompletedThemeIds(dist?: Record<string, number>): string[] {
  if (!dist) return []
  return GARDEN_THEMES.filter((t) => {
    const count = dist[t.id]
    return typeof count === 'number' && count > 0
  }).map((t) => t.id)
}

/** Pure immutable helper to record a completed theme pack ID without duplicates. */
export function recordCompletedThemeId(current: readonly string[], themeId: string): string[] {
  if (!VALID_THEME_IDS.has(themeId) || current.includes(themeId)) {
    return [...current]
  }
  const next = new Set(current)
  next.add(themeId)
  return GARDEN_THEMES.filter((t) => next.has(t.id)).map((t) => t.id)
}

/** Formats theme pack completion progress (e.g. `Packs 2/8`). */
export function formatPackProgress(
  completedCount: number,
  totalCount: number = GARDEN_THEMES.length,
): string {
  const safeTotal = Math.max(1, Math.floor(totalCount))
  const clamped = Math.max(0, Math.min(safeTotal, Math.floor(completedCount)))
  return `Packs ${clamped}/${safeTotal}`
}

/** Formats Daily Three remaining progress copy for the solved modal (zero emoji). */
export function formatDailyThreeStatus(playedTodayCount: number, target = 3): string {
  const safeTarget = Math.max(1, Math.floor(target))
  const done = Math.max(0, Math.min(safeTarget, Math.floor(playedTodayCount)))
  const left = safeTarget - done
  if (left <= 0) return `Daily Three · ${safeTarget}/${safeTarget} complete`
  return `Daily Three · ${done}/${safeTarget} (${left} more ${left === 1 ? 'game' : 'games'})`
}

/** Builds a clean spoiler-free share text for completed puzzles (zero OS emoji). */
export function buildShareText(params: {
  themeLabel: string
  difficulty: WordSearchDifficulty
  mode: WordSearchMode
  dateKey: string
  wordCount: number
  elapsedSec: number
  hintsUsed: number
}): string {
  const cfg = DIFFICULTY_CONFIGS[params.difficulty]
  const modeTag = params.mode === 'daily' ? `Daily ${params.dateKey}` : params.themeLabel
  const hintText = params.hintsUsed === 0 ? 'No hints' : `${params.hintsUsed} hint${params.hintsUsed === 1 ? '' : 's'}`
  return `Word Search — ${modeTag} (${cfg.shortLabel}) | ${params.wordCount}/${params.wordCount} words in ${formatWordSearchTime(params.elapsedSec)} | ${hintText}`
}
