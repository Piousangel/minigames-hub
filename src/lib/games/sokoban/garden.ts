/**
 * Sokoban 정원 종이 판 리마스터 — 크림·파치먼트·에스프레소·석재/목재 팔레트,
 * WCAG 2.1 대비 수학 헬퍼, 18개 핸드크래프트 정원 창고 레벨 메타/BFS 검산,
 * 실시간 영구 교착(코너·벽면·2×2 동결) 감지, 모바일 탭 길찾기/밀기 BFS,
 * 연속 입체 벽 이웃 계산 및 플랫폼별 안내 문구 단일 진실 공급원.
 */

import {
  isSolved,
  keyOf,
  LEVELS,
  move,
  parseLevel,
  type Cell,
  type Direction,
  type GameState,
} from './engine'

/** Solved GameOverlay 오픈 직후 관통 클릭 방지 쉴드(ms) */
export const OVERLAY_SHIELD_MS = 400

/** 포인터 입력 직후 compat click 이중/오발화 차단 창(ms) */
export const POINTER_COMPAT_CLICK_MS = 500

/** 터치 스와이프 인식 최소 이동 거리(px) */
export const SWIPE_THRESHOLD_PX = 24

/** 막힌 벽/상자 부딪힘 범프 지속 시간(ms) */
export const BUMP_DURATION_MS = 160

/**
 * 정원 종이 판 팔레트 (전 텍스트 ≥ 4.5:1, 비텍스트 UI/벽/바닥/상자/안착상자/타깃/교착/포커스링 ≥ 3.0:1).
 * GameSokoban.tsx는 이 토큰만 import하여 사용하며 하드코딩 hex/rgba를 0건으로 유지한다.
 */
export const SOKOBAN_COLORS = {
  /** 크림 종이 & 보드 액자 */
  paperBg: '#fffaf0',
  boardFrameBg: '#f3e5c8',
  boardStageBg: '#e5d4b1',
  boardOuterBorder: '#4a2e16',
  boardShadow: '#3a2410',
  boardInnerShadow: 'rgba(58, 36, 16, 0.18)',
  panelBg: '#fff8eb',
  panelBorder: '#6b4423',

  /** 바닥 석판(교차 미세 톤) & 발자국 궤적 */
  floorLight: '#faf1dd',
  floorAlt: '#f2e4c6',
  floorBorder: '#d7c29b',
  trailDot: '#9c7848',

  /** 연속 연결된 입체 석재/목재 벽 (바닥 대비 ≥ 6.5:1) */
  wallBody: '#573d28',
  wallTopHighlight: '#7a593d',
  wallMortar: '#3d2818',
  wallBottomShadow: '#2e1d10',

  /** 목표 지점(다이아몬드/타깃 링, 바닥 대비 ≥ 5.5:1) */
  targetRing: '#9e3b17',
  targetFill: '#f7d6a8',
  targetCenter: '#7d2a0d',

  /** 목재 X 크레이트 상자 (바닥 대비 ≥ 4.0:1) */
  boxBody: '#9c5214',
  boxInner: '#b5651d',
  boxFrame: '#4a2408',
  boxHighlight: '#d98a3b',

  /** 목표 안착 상자 — 세이지/에메랄드 + 선명한 흰색 체크마크 이중 부호화 */
  boxSettledBody: '#1e693c',
  boxSettledInner: '#267d49',
  boxSettledFrame: '#114023',
  boxSettledCheck: '#fffdf7',

  /** 영구 교착 상자 — 고대비 크림슨 경고 테두리 + ! 배지 */
  boxDeadlockBody: '#a3221a',
  boxDeadlockFrame: '#5e110c',
  boxDeadlockBadgeBg: '#7a150f',
  boxDeadlockBadgeInk: '#fffdf7',

  /** 방향성 있는 정원사 캐릭터 */
  playerHat: '#c9882c',
  playerHatBand: '#6b3510',
  playerFace: '#fff3dc',
  playerTunic: '#235978',
  playerOutline: '#1e1610',
  playerEye: '#1e1610',

  /** 정원 잉크 & HUD 칩 */
  inkDeep: '#3a2410',
  ink: '#5b3a1e',
  inkSoft: '#613e1f',
  pillBg: '#fffdf7',
  pillBorder: '#6b4423',
  pickerBtnBg: '#f6e7c8',
  pickerBtnBorder: '#5b3a1e',

  /** 버튼 & 컨트롤 */
  btnBg: '#fffdf7',
  btnBorder: '#5b3a1e',
  btnInk: '#3a2410',
  btnShadow: '#4a2e16',
  btnDisabledBg: '#efe6d4',
  btnDisabledBorder: '#735c46',
  btnDisabledInk: '#523e2c',
  dpadBg: '#fff8ea',
  dpadBorder: '#5b3a1e',
  dpadInk: '#3a2410',

  /** 레벨 선택기 셀 상태 */
  levelActiveBg: '#b3431f',
  levelActiveInk: '#fffdf7',
  levelAtParBg: '#fae7b5',
  levelAtParBorder: '#8c5308',
  levelAtParInk: '#542f04',
  levelClearedBg: '#d8f0dd',
  levelClearedBorder: '#1f6a3b',
  levelClearedInk: '#144726',
  levelIdleBg: '#fffdf7',
  levelIdleBorder: '#6b4423',
  levelIdleInk: '#3a2410',

  /** 진행도 바 & 배지 */
  progressTrackBg: '#e8d8b8',
  progressFillBg: '#1e693c',
  badgeParBg: '#1f6a3b',
  badgeParInk: '#fffdf7',
  badgeBestBg: '#7c3b0c',
  badgeBestInk: '#fffdf7',

  /** 교착 경고 배너 & 강조 Undo 버튼 */
  deadlockBannerBg: '#fde8e4',
  deadlockBannerBorder: '#a3221a',
  deadlockBannerInk: '#7a150f',
  undoAlertBg: '#a3221a',
  undoAlertBorder: '#5e110c',
  undoAlertInk: '#fffdf7',

  /** 주요 CTA·모달·오버레이·포커스링 */
  primaryBtnBg: '#b3431f',
  primaryBtnInk: '#fffdf7',
  primaryBtnShadow: '#6d250d',
  confirmScrim: 'rgba(36, 22, 11, 0.72)',
  confirmBg: '#fff8ea',
  confirmBorder: '#4a2e16',
  confirmInk: '#3a2410',
  overlayBackdrop: 'rgba(36, 22, 11, 0.84)',
  overlayGoalInk: '#7c3b0c',
  focusRing: '#b3431f',
} as const

export interface GardenLevelSpec {
  id: string
  index: number
  name: string
  /** BFS-verified exact minimum moves to solve */
  par: number
  /** Pushes on the shortest-move solution */
  parPushes: number
  rows: readonly string[]
}

const LEVEL_META: readonly { id: string; name: string; par: number; parPushes: number }[] = [
  { id: 'lv-01-garden-gate', name: 'Garden Gate', par: 3, parPushes: 3 },
  { id: 'lv-02-seed-bench', name: 'Seed Bench', par: 5, parPushes: 4 },
  { id: 'lv-03-stone-alley', name: 'Stone Alley', par: 8, parPushes: 5 },
  { id: 'lv-04-watering-loop', name: 'Watering Loop', par: 11, parPushes: 4 },
  { id: 'lv-05-moss-path', name: 'Moss Path', par: 13, parPushes: 5 },
  { id: 'lv-06-lantern-hall', name: 'Lantern Hall', par: 16, parPushes: 5 },
  { id: 'lv-07-tool-alcove', name: 'Tool Alcove', par: 17, parPushes: 4 },
  { id: 'lv-08-potting-shed', name: 'Potting Shed', par: 21, parPushes: 7 },
  { id: 'lv-09-compost-yard', name: 'Compost Yard', par: 24, parPushes: 7 },
  { id: 'lv-10-orchard-vault', name: 'Orchard Vault', par: 25, parPushes: 8 },
  { id: 'lv-11-herb-corner', name: 'Herb Corner', par: 27, parPushes: 6 },
  { id: 'lv-12-trellis-bend', name: 'Trellis Bend', par: 29, parPushes: 6 },
  { id: 'lv-13-cider-cellar', name: 'Cider Cellar', par: 30, parPushes: 6 },
  { id: 'lv-14-brick-passage', name: 'Brick Passage', par: 32, parPushes: 6 },
  { id: 'lv-15-greenhouse-bend', name: 'Greenhouse Bend', par: 35, parPushes: 7 },
  { id: 'lv-16-conservatory', name: 'Conservatory', par: 36, parPushes: 17 },
  { id: 'lv-17-bramble-lock', name: 'Bramble Lock', par: 44, parPushes: 10 },
  { id: 'lv-18-master-granary', name: 'Master Granary', par: 47, parPushes: 14 },
]

export const GARDEN_LEVELS: readonly GardenLevelSpec[] = LEVELS.map((rows, index) => {
  const meta = LEVEL_META[index]
  if (!meta) throw new Error(`Missing Sokoban level metadata for index ${index}`)
  return {
    id: meta.id,
    index,
    name: meta.name,
    par: meta.par,
    parPushes: meta.parPushes,
    rows,
  }
})

export type ChapterId = 'garden' | 'courtyard' | 'granary'

export interface ChapterTheme {
  id: ChapterId
  number: 1 | 2 | 3
  title: string
  rangeLabel: string
  startIndex: number
  endIndex: number
  stageBg: string
  floorLight: string
  floorAlt: string
  floorBorder: string
  wallBody: string
  wallTopHighlight: string
  wallMortar: string
  wallBottomShadow: string
  wallAccent: string
  badgeBg: string
  badgeBorder: string
  badgeInk: string
}

/**
 * 3개 챕터(Lv1–6 정원·이끼 / Lv7–12 석조·등불 / Lv13–18 곡창)별 벽·바닥·스테이지 악센트.
 * 모든 벽·상자·타깃·교착·캐릭터 대비 ≥ 3.0:1, 배지 텍스트 대비 ≥ 4.5:1을 테스트로 보증한다.
 */
export const GARDEN_CHAPTERS: readonly ChapterTheme[] = [
  {
    id: 'garden',
    number: 1,
    title: 'Moss Garden',
    rangeLabel: '1–6',
    startIndex: 0,
    endIndex: 5,
    stageBg: '#e5d6b5',
    floorLight: '#faf1dd',
    floorAlt: '#f1e3c4',
    floorBorder: '#d6c199',
    wallBody: '#523e28',
    wallTopHighlight: '#735a3d',
    wallMortar: '#382a1a',
    wallBottomShadow: '#2a1e12',
    wallAccent: '#587846',
    badgeBg: '#e4f0dc',
    badgeBorder: '#356333',
    badgeInk: '#214220',
  },
  {
    id: 'courtyard',
    number: 2,
    title: 'Lantern Courtyard',
    rangeLabel: '7–12',
    startIndex: 6,
    endIndex: 11,
    stageBg: '#dfd3bc',
    floorLight: '#f8f0df',
    floorAlt: '#ece0c7',
    floorBorder: '#cebe9e',
    wallBody: '#4d443b',
    wallTopHighlight: '#6e6357',
    wallMortar: '#332d27',
    wallBottomShadow: '#24201b',
    wallAccent: '#c48a2b',
    badgeBg: '#f7ebd1',
    badgeBorder: '#7c4c10',
    badgeInk: '#4f2f07',
  },
  {
    id: 'granary',
    number: 3,
    title: 'Timber Granary',
    rangeLabel: '13–18',
    startIndex: 12,
    endIndex: 17,
    stageBg: '#e5d0ab',
    floorLight: '#fbf0d9',
    floorAlt: '#f0dfbc',
    floorBorder: '#d4ba8b',
    wallBody: '#5c3622',
    wallTopHighlight: '#804f35',
    wallMortar: '#3d2214',
    wallBottomShadow: '#2b170d',
    wallAccent: '#a86438',
    badgeBg: '#f5e2d0',
    badgeBorder: '#7a3c19',
    badgeInk: '#4d230b',
  },
] as const

export function chapterThemeOf(levelIndex: number): ChapterTheme {
  const clamped = ((levelIndex % GARDEN_LEVELS.length) + GARDEN_LEVELS.length) % GARDEN_LEVELS.length
  return (
    GARDEN_CHAPTERS.find((ch) => clamped >= ch.startIndex && clamped <= ch.endIndex) ??
    GARDEN_CHAPTERS[0]
  )
}

export type LevelClearStatus = 'at-par' | 'cleared' | 'idle'

export function levelClearStatus(
  levelIndex: number,
  clearedLevels: ReadonlySet<number>,
  atParLevels: ReadonlySet<number>,
): LevelClearStatus {
  if (atParLevels.has(levelIndex)) return 'at-par'
  if (clearedLevels.has(levelIndex)) return 'cleared'
  return 'idle'
}

export interface SokobanSnapshot {
  boxes: string[]
  player: Cell
  moves: number
  pushes: number
  facing: Direction
}

export interface HistoryStacks {
  undo: SokobanSnapshot[]
  redo: SokobanSnapshot[]
}

export function createHistoryStacks(): HistoryStacks {
  return { undo: [], redo: [] }
}

/** Record a new move snapshot on the undo stack and clear any pending redo branch. */
export function pushUndoSnapshot(stacks: HistoryStacks, snap: SokobanSnapshot): void {
  stacks.undo.push(snap)
  stacks.redo.length = 0
}

/** Pop the previous snapshot for Undo and push the current snapshot onto Redo. */
export function popUndoSnapshot(
  stacks: HistoryStacks,
  current: SokobanSnapshot,
): SokobanSnapshot | null {
  const prev = stacks.undo.pop()
  if (!prev) return null
  stacks.redo.push(current)
  return prev
}

/** Pop the next snapshot for Redo and push the current snapshot onto Undo. */
export function popRedoSnapshot(
  stacks: HistoryStacks,
  current: SokobanSnapshot,
): SokobanSnapshot | null {
  const next = stacks.redo.pop()
  if (!next) return null
  stacks.undo.push(current)
  return next
}

export function levelSpecOf(index: number): GardenLevelSpec {
  const clamped = ((index % GARDEN_LEVELS.length) + GARDEN_LEVELS.length) % GARDEN_LEVELS.length
  return GARDEN_LEVELS[clamped]
}

/** Count wall cells strictly inside the outer border of a level. */
export function countInternalWalls(rows: readonly string[]): number {
  const h = rows.length
  const w = Math.max(...rows.map((r) => r.length))
  let count = 0
  for (let r = 1; r < h - 1; r++) {
    for (let c = 1; c < w - 1; c++) {
      if ((rows[r][c] ?? ' ') === '#') count++
    }
  }
  return count
}

export interface BfsSolution {
  moves: number
  pushes: number
  statesExplored: number
  directions: Direction[]
}

const ALL_DIRS: readonly Direction[] = ['up', 'down', 'left', 'right']

const DIR_DELTAS: Record<Direction, Cell> = {
  up: { row: -1, col: 0 },
  down: { row: 1, col: 0 },
  left: { row: 0, col: -1 },
  right: { row: 0, col: 1 },
}

/**
 * Exact shortest-move BFS solver for a Sokoban level (used in tests to verify
 * solvability and exact Par). Returns null if unsolvable within maxStates.
 */
export function solveLevelBfs(rows: readonly string[], maxStates = 120_000): BfsSolution | null {
  const p = parseLevel(rows)
  const start: GameState = {
    levelIndex: 0,
    width: p.width,
    height: p.height,
    walls: p.walls,
    targets: p.targets,
    boxes: new Set(p.boxes),
    player: p.player,
    moves: 0,
  }
  if (isSolved(start)) {
    return { moves: 0, pushes: 0, statesExplored: 1, directions: [] }
  }

  const serialize = (s: GameState): string =>
    `${keyOf(s.player.row, s.player.col)}|${[...s.boxes].sort().join(';')}`

  interface Node {
    state: GameState
    pushes: number
    parent: number
    dir: Direction | null
  }

  const seen = new Set<string>([serialize(start)])
  const queue: Node[] = [{ state: start, pushes: 0, parent: -1, dir: null }]
  let head = 0

  while (head < queue.length && seen.size <= maxStates) {
    const idx = head++
    const cur = queue[idx]
    for (const d of ALL_DIRS) {
      const next = move(cur.state, d)
      if (next === cur.state) continue
      const key = serialize(next)
      if (seen.has(key)) continue
      const pushed = cur.state.boxes.has(keyOf(next.player.row, next.player.col))
      const nextPushes = cur.pushes + (pushed ? 1 : 0)
      if (isSolved(next)) {
        const directions: Direction[] = [d]
        let cursor = idx
        while (cursor >= 0 && queue[cursor].dir !== null) {
          directions.push(queue[cursor].dir as Direction)
          cursor = queue[cursor].parent
        }
        directions.reverse()
        return {
          moves: next.moves,
          pushes: nextPushes,
          statesExplored: seen.size,
          directions,
        }
      }
      seen.add(key)
      queue.push({ state: next, pushes: nextPushes, parent: idx, dir: d })
    }
  }

  return null
}

/** Count how many boxes currently rest on targets vs total boxes. */
export function countTargetsPlaced(state: GameState): { placed: number; total: number } {
  let placed = 0
  for (const key of state.boxes) {
    const [r, c] = key.split(',').map(Number)
    if (state.targets[r]?.[c]) placed++
  }
  return { placed, total: state.boxes.size }
}

const isWallAt = (walls: readonly (readonly boolean[])[], r: number, c: number): boolean =>
  r < 0 || r >= walls.length || c < 0 || c >= (walls[0]?.length ?? 0) || walls[r][c]

/**
 * Exact reverse-pull BFS from all target squares: returns a boolean grid where
 * `true` marks a dead square (a box placed there can never reach any target,
 * covering corners, targetless walls, and dead-end alcoves with zero false positives).
 */
export function computeDeadSquares(
  walls: readonly (readonly boolean[])[],
  targets: readonly (readonly boolean[])[],
): boolean[][] {
  const height = walls.length
  const width = walls[0]?.length ?? 0
  const reachable: boolean[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => false),
  )
  const queue: Cell[] = []

  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      if (!walls[r][c] && targets[r][c]) {
        reachable[r][c] = true
        queue.push({ row: r, col: c })
      }
    }
  }

  let head = 0
  while (head < queue.length) {
    const cur = queue[head++]
    for (const d of ALL_DIRS) {
      const delta = DIR_DELTAS[d]
      // Pull a box from cur to (nr, nc): player would stand at (pr, pc) to push it back to cur.
      const nr = cur.row + delta.row
      const nc = cur.col + delta.col
      const pr = cur.row + delta.row * 2
      const pc = cur.col + delta.col * 2
      if (isWallAt(walls, nr, nc) || isWallAt(walls, pr, pc)) continue
      if (!reachable[nr][nc]) {
        reachable[nr][nc] = true
        queue.push({ row: nr, col: nc })
      }
    }
  }

  return Array.from({ length: height }, (_, r) =>
    Array.from({ length: width }, (_, c) => !walls[r][c] && !reachable[r][c]),
  )
}

export type DeadlockReason = 'corner' | 'wall' | 'block'

export interface DeadlockReport {
  boxes: Set<string>
  reasons: Map<string, DeadlockReason>
}

/**
 * Real-time permanent deadlock detector with zero false positives:
 * 1. Static dead squares via reverse-pull BFS (corners + targetless wall-lines + alcoves)
 * 2. Frozen 2×2 squares made purely of walls and boxes where at least one box is off-target.
 */
export function findDeadlockedBoxes(state: GameState): DeadlockReport {
  const deadSquares = computeDeadSquares(state.walls, state.targets)
  const boxes = new Set<string>()
  const reasons = new Map<string, DeadlockReason>()

  for (const key of state.boxes) {
    const [r, c] = key.split(',').map(Number)
    if (state.targets[r][c]) continue
    if (deadSquares[r][c]) {
      const wallV = isWallAt(state.walls, r - 1, c) || isWallAt(state.walls, r + 1, c)
      const wallH = isWallAt(state.walls, r, c - 1) || isWallAt(state.walls, r, c + 1)
      boxes.add(key)
      reasons.set(key, wallV && wallH ? 'corner' : 'wall')
    }
  }

  // 2×2 solid wall+box block freeze check.
  const isSolid = (r: number, c: number): boolean =>
    isWallAt(state.walls, r, c) || state.boxes.has(keyOf(r, c))

  for (let r = 0; r < state.height - 1; r++) {
    for (let c = 0; c < state.width - 1; c++) {
      const quad: [number, number][] = [
        [r, c],
        [r, c + 1],
        [r + 1, c],
        [r + 1, c + 1],
      ]
      if (!quad.every(([qr, qc]) => isSolid(qr, qc))) continue
      const offTargetBoxes = quad
        .map(([qr, qc]) => ({ qr, qc, k: keyOf(qr, qc) }))
        .filter(({ qr, qc, k }) => state.boxes.has(k) && !state.targets[qr][qc])
      if (offTargetBoxes.length > 0) {
        for (const { k } of offTargetBoxes) {
          if (!boxes.has(k)) {
            boxes.add(k)
            reasons.set(k, 'block')
          }
        }
      }
    }
  }

  return { boxes, reasons }
}

export interface TapPlan {
  kind: 'walk' | 'push'
  directions: Direction[]
  cells: Cell[]
}

/**
 * Tap-to-move / tap-to-push pathfinder:
 * - Tapping a box orthogonally adjacent to the player pushes it away from the player.
 * - Tapping a reachable empty floor/target computes the shortest BFS walk path avoiding walls & boxes.
 * - Returns null for walls, the player's own cell, non-adjacent boxes, or unreachable tiles.
 */
export function findTapPath(
  state: GameState,
  targetRow: number,
  targetCol: number,
): TapPlan | null {
  if (
    targetRow < 0 ||
    targetRow >= state.height ||
    targetCol < 0 ||
    targetCol >= state.width ||
    state.walls[targetRow][targetCol]
  ) {
    return null
  }
  const { row: pr, col: pc } = state.player
  if (targetRow === pr && targetCol === pc) return null

  const targetKey = keyOf(targetRow, targetCol)

  // Adjacent box tap → push in the direction from player toward the box.
  if (state.boxes.has(targetKey)) {
    const dr = targetRow - pr
    const dc = targetCol - pc
    if (Math.abs(dr) + Math.abs(dc) !== 1) return null
    const dir: Direction = dr === -1 ? 'up' : dr === 1 ? 'down' : dc === -1 ? 'left' : 'right'
    return { kind: 'push', directions: [dir], cells: [{ row: targetRow, col: targetCol }] }
  }

  // Empty floor/target tap → shortest BFS walk avoiding walls and boxes.
  interface WalkNode {
    cell: Cell
    parent: number
    dir: Direction | null
  }
  const visited = new Set<string>([keyOf(pr, pc)])
  const queue: WalkNode[] = [{ cell: { row: pr, col: pc }, parent: -1, dir: null }]
  let head = 0

  while (head < queue.length) {
    const idx = head++
    const cur = queue[idx]
    for (const d of ALL_DIRS) {
      const delta = DIR_DELTAS[d]
      const nr = cur.cell.row + delta.row
      const nc = cur.cell.col + delta.col
      if (isWallAt(state.walls, nr, nc)) continue
      const k = keyOf(nr, nc)
      if (visited.has(k) || state.boxes.has(k)) continue
      if (nr === targetRow && nc === targetCol) {
        const directions: Direction[] = [d]
        const cells: Cell[] = [{ row: nr, col: nc }]
        let cursor = idx
        while (cursor >= 0 && queue[cursor].dir !== null) {
          directions.push(queue[cursor].dir as Direction)
          cells.push(queue[cursor].cell)
          cursor = queue[cursor].parent
        }
        directions.reverse()
        cells.reverse()
        return { kind: 'walk', directions, cells }
      }
      visited.add(k)
      queue.push({ cell: { row: nr, col: nc }, parent: idx, dir: d })
    }
  }

  return null
}

export interface WallConnectivity {
  top: boolean
  right: boolean
  bottom: boolean
  left: boolean
}

/** Neighboring wall flags for continuous 3D stone/timber masonry rendering. */
export function wallNeighbors(state: GameState, row: number, col: number): WallConnectivity {
  return {
    top: row > 0 && state.walls[row - 1][col],
    right: col < state.width - 1 && state.walls[row][col + 1],
    bottom: row < state.height - 1 && state.walls[row + 1][col],
    left: col > 0 && state.walls[row][col - 1],
  }
}

export function formatMoves(n: number): string {
  return `${n} ${n === 1 ? 'move' : 'moves'}`
}

export function formatPushes(n: number): string {
  return `${n} ${n === 1 ? 'push' : 'pushes'}`
}

export function statusHintCopy(mode: 'playing' | 'deadlock' | 'solved' | 'all-cleared'): {
  mobile: string
  desktop: string
} {
  if (mode === 'deadlock') {
    return {
      mobile: 'Box stuck — tap Undo to step back.',
      desktop: 'Box stuck — press Z to undo or R to restart.',
    }
  }
  if (mode === 'all-cleared') {
    return {
      mobile: 'All 18 garden puzzles solved! Pick any level to beat Par or replay from Level 1.',
      desktop: 'All 18 garden puzzles solved! Pick any level in Garden Levels or press R to replay.',
    }
  }
  if (mode === 'solved') {
    return {
      mobile: 'Level cleared! Tap Next Level to continue.',
      desktop: 'Level cleared! Choose Next Level or press R to replay.',
    }
  }
  return {
    mobile: 'Tap floor to walk, tap adjacent box to push, swipe, or use pad.',
    desktop:
      'Arrows / WASD to move · Click floor to walk or adjacent box to push · Z Undo · Y Redo · R Restart.',
  }
}

/** Parse 6-digit hex color to [r, g, b] in 0..255. */
function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace(/^#/, '')
  const n = Number.parseInt(clean, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** WCAG 2.1 relative luminance for a 6-digit hex color. */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG 2.1 contrast ratio between two 6-digit hex colors (1..21). */
export function contrast(hexA: string, hexB: string): number {
  const a = relativeLuminance(hexA)
  const b = relativeLuminance(hexB)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}
