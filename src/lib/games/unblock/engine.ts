/**
 * Unblock — a Rush Hour / "Unblock Me" sliding-block escape puzzle (pure engine).
 *
 * A 6×6 grid holds rectangular blocks of length 2 or 3. Each block slides ONLY
 * along its own axis (horizontal → left/right, vertical → up/down) and cannot
 * pass through another block or a wall. ONE special TARGET block (horizontal,
 * length 2, sitting on the EXIT row) must reach the right edge to escape.
 *
 * PURITY: every function here is pure and total. No timers, no `Date`, NO
 * `Math.random`. Move functions are (state) -> state and REJECT illegal moves
 * by returning the SAME state reference, so callers/tests can assert a no-op
 * with `===`. The whole game is golden-testable from a level + scripted slides.
 *
 * A "move" (as the player experiences it and as `moves`/BFS count it) is sliding
 * ONE block any distance in one direction — matching a single drag or tap. That
 * yields the classic Rush Hour minimum-move count.
 */

export const GRID = 6
/** The target block lives on this row; the exit gap is the right wall here. */
export const EXIT_ROW = 2
/** A block's right edge escapes when it reaches this column. */
export const EXIT_COL = GRID - 1

export type Dir = 'h' | 'v'

export interface Block {
  id: string
  row: number // top-most occupied row (0..5)
  col: number // left-most occupied col (0..5)
  len: 2 | 3
  dir: Dir
  target?: boolean
}

export type Status = 'playing' | 'won'

export interface State {
  blocks: Block[]
  status: Status
  moves: number
  levelIndex: number
}

export interface Level {
  id: number
  name: string
  blocks: Block[]
}

// -- cell / occupancy helpers ------------------------------------------------

function cellId(row: number, col: number): number {
  return row * GRID + col
}

/** Every cell a block occupies, as packed ids. */
export function blockCells(b: Block): number[] {
  const out: number[] = []
  for (let i = 0; i < b.len; i++) {
    out.push(b.dir === 'h' ? cellId(b.row, b.col + i) : cellId(b.row + i, b.col))
  }
  return out
}

/** Occupancy set of all blocks, optionally excluding the block at `exceptIdx`. */
function occupancy(blocks: Block[], exceptIdx = -1): Set<number> {
  const occ = new Set<number>()
  for (let i = 0; i < blocks.length; i++) {
    if (i === exceptIdx) continue
    for (const c of blockCells(blocks[i])) occ.add(c)
  }
  return occ
}

function indexOfId(blocks: Block[], id: string): number {
  for (let i = 0; i < blocks.length; i++) if (blocks[i].id === id) return i
  return -1
}

// -- reach / slide (raw arrays; the primitives everything else builds on) ----

/**
 * How many cells the block at `idx` can slide in one direction.
 * `sign` = +1 → right (h) / down (v); -1 → left (h) / up (v). Returns 0..N.
 */
function reach(blocks: Block[], idx: number, sign: 1 | -1): number {
  const b = blocks[idx]
  const occ = occupancy(blocks, idx)
  let row = b.row
  let col = b.col
  let dist = 0
  for (;;) {
    let lr: number
    let lc: number
    if (b.dir === 'h') {
      lr = row
      lc = sign > 0 ? col + b.len : col - 1
    } else {
      lc = col
      lr = sign > 0 ? row + b.len : row - 1
    }
    if (lr < 0 || lr >= GRID || lc < 0 || lc >= GRID) break
    if (occ.has(cellId(lr, lc))) break
    dist++
    if (b.dir === 'h') col += sign
    else row += sign
  }
  return dist
}

/** Furthest legal slide of a block along its axis in a given direction. */
export function maxSlide(state: State, blockId: string, sign: 1 | -1): number {
  const idx = indexOfId(state.blocks, blockId)
  if (idx < 0) return 0
  return reach(state.blocks, idx, sign)
}

/** Is `delta` cells a fully-legal slide for this block? (0 or blocked → false) */
export function canSlide(state: State, blockId: string, delta: number): boolean {
  if (delta === 0) return false
  const idx = indexOfId(state.blocks, blockId)
  if (idx < 0) return false
  const sign: 1 | -1 = delta > 0 ? 1 : -1
  return Math.abs(delta) <= reach(state.blocks, idx, sign)
}

function moveBlock(b: Block, delta: number): Block {
  return b.dir === 'h' ? { ...b, col: b.col + delta } : { ...b, row: b.row + delta }
}

/** The target block, or undefined. */
export function targetBlock(blocks: Block[]): Block | undefined {
  return blocks.find((b) => b.target)
}

/** Win = the target block's right edge has reached the exit column. */
export function isSolvedBlocks(blocks: Block[]): boolean {
  const t = targetBlock(blocks)
  return !!t && t.col + t.len - 1 >= EXIT_COL
}

export function isSolved(state: State): boolean {
  return isSolvedBlocks(state.blocks)
}

/**
 * Slide a block `delta` cells along its axis. Legal (fully clear + in-bounds) →
 * new State (moves+1, status updated). Illegal (0, blocked, clamped short, or
 * unknown id) → the SAME reference (a no-op callers can detect with `===`).
 */
export function slide(state: State, blockId: string, delta: number): State {
  if (state.status !== 'playing') return state
  if (!canSlide(state, blockId, delta)) return state
  const idx = indexOfId(state.blocks, blockId)
  const blocks = state.blocks.map((b, i) => (i === idx ? moveBlock(b, delta) : b))
  const status: Status = isSolvedBlocks(blocks) ? 'won' : 'playing'
  return { ...state, blocks, status, moves: state.moves + 1 }
}

/**
 * Slide a block so its leading edge lands on a target cell along its axis
 * (the tap-to-destination path). Non-axis / unreachable target → same ref.
 * Returns the same state if the requested cell isn't a legal stopping point.
 */
export function slideTo(state: State, blockId: string, row: number, col: number): State {
  const b = state.blocks.find((x) => x.id === blockId)
  if (!b) return state
  const delta = b.dir === 'h' ? col - b.col : row - b.row
  return slide(state, blockId, delta)
}

// -- level parsing (pure; hand-designed ASCII → block lists) -----------------

/**
 * Parse a 6×6 ASCII grid into a block list. `.` is empty; every other char is a
 * block id (contiguous same-char cells form one block). `X` is the target.
 * Deterministic and total; malformed input throws (caught by tests, never at
 * runtime since the bank is fixed).
 */
export function parseGrid(id: number, name: string, rows: readonly string[]): Level {
  if (rows.length !== GRID) throw new Error(`level ${id}: need ${GRID} rows`)
  const points = new Map<string, Array<[number, number]>>()
  for (let r = 0; r < GRID; r++) {
    const line = rows[r]
    if (line.length !== GRID) throw new Error(`level ${id}: row ${r} not ${GRID} wide`)
    for (let c = 0; c < GRID; c++) {
      const ch = line[c]
      if (ch === '.') continue
      const list = points.get(ch) ?? []
      list.push([r, c])
      points.set(ch, list)
    }
  }
  const blocks: Block[] = []
  for (const [ch, pts] of points) {
    const rowsSet = new Set(pts.map((p) => p[0]))
    const colsSet = new Set(pts.map((p) => p[1]))
    const len = pts.length
    if (len !== 2 && len !== 3) throw new Error(`level ${id}: block ${ch} len ${len}`)
    const horizontal = rowsSet.size === 1
    const vertical = colsSet.size === 1
    if (horizontal === vertical) throw new Error(`level ${id}: block ${ch} not a line`)
    const dir: Dir = horizontal ? 'h' : 'v'
    const row = Math.min(...pts.map((p) => p[0]))
    const col = Math.min(...pts.map((p) => p[1]))
    // contiguity check
    const cells = new Set(pts.map((p) => cellId(p[0], p[1])))
    for (let i = 0; i < len; i++) {
      const cid = dir === 'h' ? cellId(row, col + i) : cellId(row + i, col)
      if (!cells.has(cid)) throw new Error(`level ${id}: block ${ch} not contiguous`)
    }
    blocks.push({ id: ch, row, col, len: len as 2 | 3, dir, target: ch === 'X' })
  }
  const t = blocks.find((b) => b.target)
  if (!t) throw new Error(`level ${id}: no target (X)`)
  if (t.dir !== 'h' || t.len !== 2 || t.row !== EXIT_ROW)
    throw new Error(`level ${id}: target must be horizontal len2 on exit row`)
  // Stable order: target first, then by id — deterministic keys for BFS/UI.
  blocks.sort((a, b) => (a.target ? -1 : b.target ? 1 : a.id < b.id ? -1 : 1))
  return { id, name, blocks }
}

// -- the hand-designed level bank --------------------------------------------
// Row 2 (0-indexed) is the exit row; `X` (red) escapes out the RIGHT edge.
// Progressive difficulty; every level is BFS-verified solvable in engine.test.ts
// and its known minimum-move count is recorded there.

const RAW: Array<{ name: string; grid: string[] }> = [
  // -- warm-up: sparse, the exit and the one blocker are obvious (min 2) -----
  { name: 'First Steps', grid: ['......', '......', 'XX.A..', '...A..', '......', '......'] },
  { name: 'Drop Down', grid: ['...A..', '...A..', 'XX.A..', '......', '......', '......'] },
  // -- easy (min 3–4): looks busy, short solve — a confidence builder --------
  { name: 'Jailbreak', grid: ['FI..K.', 'FI.EK.', 'XX.E.D', '...BCD', 'JGABCH', 'JGA.CH'] },
  { name: 'Side Step', grid: ['.CKKK.', '.CDD.J', 'XXE..J', 'FAEB.H', 'FA.BGH', '.IIIG.'] },
  { name: 'Warm Up', grid: ['.....F', '...D.F', 'XX.DE.', '.C..EH', '.CBB.H', '.GGAA.'] },
  { name: 'Nudge', grid: ['CC....', '.....A', 'XXB..A', '..BFFA', 'DD.EEE', '..GG..'] },
  { name: 'Detour', grid: ['..GGG.', 'FFBBE.', 'XX..EA', '.CC..A', 'IH.DD.', 'IH....'] },
  { name: 'Shuffle', grid: ['.....H', 'GGBAAH', 'XXB.E.', '.II.E.', '.D.FF.', '.DCC..'] },
  // -- medium (min 6–8): a chain of blockers to clear ------------------------
  { name: 'Crossing', grid: ['...ACC', '..BAH.', 'XXB.HI', 'D.BGHI', 'DF.G..', '.FEE..'] },
  { name: 'Traffic', grid: ['GGAA.D', '....ED', 'XXB.ED', '..B.E.', '.FFF..', '....CC'] },
  { name: 'Junction', grid: ['....C.', '..DACE', 'XXDACE', 'BB.A..', '..FF..', '.GGG..'] },
  { name: 'Tangle', grid: ['KKCI.H', 'GGCI.H', 'XXFL.D', 'B.FLED', 'B...ED', 'BAAAJJ'] },
  { name: 'Gridlock', grid: ['F..EII', 'FGGE.D', 'XXJ..D', '..JAAH', 'BBB..H', '..CC..'] },
  { name: 'Interlock', grid: ['..HHHF', 'GGBC.F', 'XXBCIJ', '.AB.IJ', '.A..EJ', '.ADDE.'] },
  // -- hard (min 10–12): deep ordering, false starts everywhere --------------
  { name: 'Bottleneck', grid: ['.JJHH.', '.BB.CE', 'XX..CE', 'K.FFFE', 'KAAAGG', 'DDD.II'] },
  { name: 'Logjam', grid: ['C..AFF', 'CEEA..', 'XX.B.J', '.GGB.J', '..IHHD', '..I..D'] },
  { name: 'Standstill', grid: ['..E...', '..E.CC', 'XXED..', 'AA.DHH', 'IGBBBF', 'IG...F'] },
  { name: 'Deadlock', grid: ['.JII..', '.J..G.', 'XXC.GD', 'EEC..D', 'BHH.FK', 'B.AAFK'] },
  { name: 'Snarl', grid: ['..G...', '..GAD.', 'XXGAD.', 'C...DB', 'C.FF.B', '..EE..'] },
  { name: 'Roadblock', grid: ['GG.BB.', '..D.A.', 'XXD.A.', '..D.A.', 'E.FF..', 'E...CC'] },
  // -- brutal (min 14+): grandmaster gridlock --------------------------------
  { name: 'Impasse', grid: ['FEEE.G', 'F.IC.G', 'XXIC.J', 'B..C.J', 'B..DD.', 'BHHHAA'] },
  { name: 'Knot', grid: ['GHH.FF', 'G...II', 'XXEK..', 'B.EKAA', 'BDD.J.', '..CCJ.'] },
  { name: 'Stalemate', grid: ['.GG..I', '...F.I', 'XXCFA.', '..CFA.', 'EDHHA.', 'EDBB..'] },
  { name: 'Checkmate', grid: ['GGJ..K', '..JCFK', 'XXJCF.', 'E..AID', 'EHHAID', '.BB...'] },
  { name: 'Endgame', grid: ['IGGFFF', 'I.AABB', 'XXHL..', '..HLC.', 'EEELCD', 'KKK..D'] },
  { name: 'The Vault', grid: ['..BBBF', '.DDJ.F', 'XXIJ.F', 'KKIHH.', 'G.AALL', 'GEE.CC'] },
  { name: 'Last Stand', grid: ['HCCCDF', 'HEEEDF', 'XXJGDF', '..JGAA', 'BIII..', 'B.....'] },
  // -- #361 (D-1202-09) 새 판 8개 — 뒤에만 붙인다(index 27~34). 위 27판·순서는 바이트 그대로(저장 키 = 판 index).
  // 추천 경로(RECOMMENDED_PATH)가 par 자리에 끼워 넣는다. 생성: scripts/unblock-levels-gen.mts(시드 고정 + BFS).
  // ′ = 기존 판 블록 그대로 '풀린 상태에서 가장 먼 위치'. 흔들기 해결률 상한은 path.test.ts.
  { name: 'Hedgerow', grid: ['..AAAB', '..C..B', 'XXCD.E', 'FFGD.E', '..GD..', '.HHH..'] }, // 28번 par 11 · seed 361078
  { name: 'Thicket', grid: ['A..BBB', 'A.C.DE', 'XXCFDE', 'GGHFDE', '..HII.', '..JJJ.'] }, // 29번 par 9 · seed 361263
  { name: 'Bramble', grid: ['..ABCC', 'DDAB.E', 'F.XXGE', 'F.HIGJ', 'F.HI.J', 'KKKLLJ'] }, // 30번 par 20 · Tangle′
  { name: 'Still Pond', grid: ['.A....', 'BACC.D', 'BXXE.D', 'FFGEHH', '..GIII', '..G...'] }, // 31번 par 20 · Standstill′
  { name: 'Woodpile', grid: ['..ABBC', 'D.AEEC', 'DXXF.G', '.HHF.G', '...IJJ', '...I..'] }, // 32번 par 13 · Logjam′
  { name: 'Briar Patch', grid: ['.ABBCD', '.A.ECD', 'XXFEC.', 'G.F.HH', 'GII.JJ', '.KKLL.'] }, // 33번 par 16 · seed 362958
  { name: 'Overgrown', grid: ['A.BB.C', 'A.D.EC', 'XXD.EC', 'FFF.E.', '.GHHII', '.GJJKK'] }, // 34번 par 22 · seed 361757
  { name: 'Side Gate', grid: ['..AA.B', '.....B', '.XXCDE', 'F..CDE', 'F..CD.', 'F...GG'] }, // 35번 par 5 · seed 362042
  // -- #395 (D-1202-26) 대체 판 7개 — 뒤에만 붙인다(index 35~41). 위 35판·순서는 바이트 그대로.
  // 경로에서 탐욕 봇에 75~100% 깨지던 9·10·11·13·15번 자리(36~40번)와 같은 블록 왕복 노동 판 30·31번 자리(41·42번).
  // 생성: UNBLOCK_SET=395 scripts/unblock-levels-gen.mts(시드 고정 + BFS). 탐욕 봇 0%, 41·42번은 최소 해 모양 기준까지(path.test.ts).
  { name: 'Seed Tray', grid: ['AABCD.', 'EEBCD.', 'XXF.DG', '..FHHG', '....II', '......'] }, // 36번 par 6 · seed 395812
  { name: 'Clover Row', grid: ['..A.BC', '..ADBC', '.XXDB.', '..EDFF', 'GGE..H', '.....H'] }, // 37번 par 6 · seed 396488
  { name: 'Fern Gap', grid: ['..ABBC', 'DDAEFC', '.XXEF.', 'GH..IJ', 'GHKKIJ', '.H....'] }, // 38번 par 7 · seed 395323
  { name: 'Rain Barrel', grid: ['AABBB.', '......', '.XXCDE', '..FCDE', 'GGF.DE', '..FHH.'] }, // 39번 par 8 · seed 395441
  { name: 'Tool Shed', grid: ['..ABBC', '..A.DC', 'EXX.DC', 'EFFFGG', '..HH..', '.III..'] }, // 40번 par 10 · seed 395259
  { name: 'Hollyhock', grid: ['.AAABC', '.DD.BC', 'XXE.BF', 'GHEIIF', 'GH..JJ', 'GHKKLL'] }, // 41번 par 20 · seed 411653
  { name: 'Orchard', grid: ['ABB.CD', 'AE..CD', 'FEXXCD', 'F..GG.', 'F.HIJJ', 'KKHILL'] }, // 42번 par 21 · seed 416755
]

/** The parsed, immutable level bank in play order. */
export const LEVELS: readonly Level[] = RAW.map((r, i) => parseGrid(i, r.name, r.grid))

/**
 * The minimum ("par") move count for each level, in play order. These are the
 * exact BFS results (see engine.test.ts, which re-derives and pins them) — baked
 * here so the UI can show par without re-running BFS on the client.
 */
export const LEVEL_PAR: readonly number[] = [
  2, 2, 3, 3, 3, 4, 4, 4, 6, 6, 7, 8, 8, 8, 10, 10, 10, 12, 12, 12, 14, 15, 15, 17, 19, 25, 25,
  // #361 새 판(index 27~34 = 28~35번)
  11, 9, 20, 20, 13, 16, 22, 5,
  // #395 대체 판(index 35~41 = 36~42번)
  6, 6, 7, 8, 10, 20, 21,
]

export function levelCount(): number {
  return LEVELS.length
}

// -- 추천 경로(#361, D-1202-09) ------------------------------------------------
// Next가 따라가는 순서(index, 0부터). 판 배열(RAW)과 진행 저장(판 index로 기록)은 그대로 두고
// '다음 판'만 이 순서를 따른다. 무작위로 흔들어 깨지는 곁길 9판(3·4·5·7·8·12·14·16·17번)은 경로에서 빠지고
// 드롭다운·정원 지도에는 그대로 남는다(기록·✓ 그대로). 새 판(28~35번)은 경로 안 par 자리에 끼운다.
// 흔들기 해결률 상한은 path.test.ts가 시드 고정으로 고정한다.
// #395(D-1202-26): 탐욕 봇('출구 줄 방해만 치우기')에 75~100% 깨지던 9·10·11·13·15번(위치 5·6·7·8·10)과
// 같은 블록 왕복 노동이던 30·31번(위치 22·23)을 대체 판 36~42번(index 35~41)으로 바꿨다. 빠진 판은 곁길(드롭다운·지도·기록 그대로).
// 위치별 탐욕 봇·흔들기 상한 계단은 path.test.ts.
export const RECOMMENDED_PATH: readonly number[] = [
  0, 1, 5, 34, 35, 36, 37, 38, 28, 39, 27, 17, 18, 19, 31, 20, 21, 22, 32, 23, 24, 40, 41, 33, 25, 26,
]

/**
 * Next가 열 판. 경로 위 판은 경로의 다음 판, 경로 끝(27번 Last Stand)은 null(엔딩 — 1판으로 돌지 않는다).
 * 곁길 판은 '그 판보다 앞 번호인 가장 가까운 경로 판'의 다음 경로 판(예: 7~17번 → 35번, #395 뒤 30·31번 → 40번).
 */
export function nextOnPath(index: number): number | null {
  const at = RECOMMENDED_PATH.indexOf(index)
  if (at >= 0) return at + 1 < RECOMMENDED_PATH.length ? RECOMMENDED_PATH[at + 1] : null
  for (let i = index - 1; i >= 0; i--) {
    const p = RECOMMENDED_PATH.indexOf(i)
    if (p >= 0) return RECOMMENDED_PATH[p + 1] ?? null
  }
  return RECOMMENDED_PATH[0]
}

// #470(D-1204-03 7): #395가 경로에서 뺀 판과 그 자리에 넣은 대체 판(index). 옛 경로 완주자 문구에만 쓴다.
const PATH_DROPPED_395: readonly number[] = [8, 9, 10, 12, 14, 29, 30]
const PATH_ADDED_395: readonly number[] = [35, 36, 37, 38, 39, 40, 41]

/**
 * 진행 기록을 본 Next(#470). nextOnPath가 가리키는 경로 칸부터 앞으로 '아직 안 깬 판'(지금 판 제외)을 찾고,
 * 없으면 경로 처음부터 찾는다. 모두 깼으면 nextOnPath 그대로, 경로 끝(27번)은 null(엔딩).
 * 경로를 차례로 깨는 처음 방문자는 nextOnPath와 같은 순서 — 옛 경로 완주자만 이미 깬 판을 건너뛴다.
 */
export function nextUnsolvedOnPath(index: number, best: Readonly<Record<number, number>>): number | null {
  const base = nextOnPath(index)
  if (base == null) return null
  const open = (i: number) => i !== index && best[i] == null
  const from = RECOMMENDED_PATH.indexOf(base)
  return RECOMMENDED_PATH.slice(from).find(open) ?? RECOMMENDED_PATH.slice(0, from).find(open) ?? base
}

/** 옛 경로 완주자 문구(#470)의 수: #395가 뺀 판 기록이 있을 때만, 아직 안 깬 대체 판 수. 아니면 0. */
export function pathAddedUnsolved(best: Readonly<Record<number, number>>): number {
  if (!PATH_DROPPED_395.some((i) => best[i] != null)) return 0
  return PATH_ADDED_395.filter((i) => best[i] == null).length
}

/** Prev가 열 판: 경로 위 판은 경로의 앞 판(1번은 null), 곁길 판은 그 앞 번호의 가장 가까운 경로 판. */
export function prevOnPath(index: number): number | null {
  const at = RECOMMENDED_PATH.indexOf(index)
  if (at >= 0) return at > 0 ? RECOMMENDED_PATH[at - 1] : null
  for (let i = index - 1; i >= 0; i--) if (RECOMMENDED_PATH.includes(i)) return i
  return null
}

/** 경로 끝(엔딩이 뜨는 판)인가. */
export function isPathEnd(index: number): boolean {
  return index === RECOMMENDED_PATH[RECOMMENDED_PATH.length - 1]
}

export function getLevel(index: number): Level {
  const i = ((index % LEVELS.length) + LEVELS.length) % LEVELS.length
  return LEVELS[i]
}

/** Fresh playing state for a level (deep-cloned blocks; moves=0). */
export function fromLevel(index: number): State {
  const lvl = getLevel(index)
  return {
    blocks: lvl.blocks.map((b) => ({ ...b })),
    status: 'playing',
    moves: 0,
    levelIndex: ((index % LEVELS.length) + LEVELS.length) % LEVELS.length,
  }
}

// -- BFS solver (tests: prove solvable + record min-moves) -------------------
// Compact search (#299): a position = each block's variable coordinate (0..5) packed
// base-8 into one number (≤17 blocks → ≤51 bits, exact in a double; real boards have ≤14: hand levels 13, daily pool 14 — `pack` asserts the cap, daily.test.ts pins the counts). Same move rule
// as `slide` (one block, any distance) — so results equal the classic min-move count —
// but ~10× faster than cloning Block arrays, so the 364-board daily pool verifies in CI.

interface Packed {
  fixed: number[] // row (h) or col (v)
  len: number[]
  horiz: boolean[]
  target: number // index of the target block
}

/** 3 bits per block must stay within a double's 53-bit exact integer range (17 × 3 = 51). */
export const MAX_PACKED_BLOCKS = 17

function pack(level: Level): { info: Packed; start: number[] } {
  const bl = level.blocks
  // #302: 18+ blocks would overflow 2^53 and let two positions share a key — fail loudly, not silently.
  if (bl.length > MAX_PACKED_BLOCKS)
    throw new Error(`level ${level.id}: ${bl.length} blocks — BFS key packs at most ${MAX_PACKED_BLOCKS} blocks`)
  return {
    info: {
      fixed: bl.map((b) => (b.dir === 'h' ? b.row : b.col)),
      len: bl.map((b) => b.len),
      horiz: bl.map((b) => b.dir === 'h'),
      target: bl.findIndex((b) => b.target),
    },
    start: bl.map((b) => (b.dir === 'h' ? b.col : b.row)),
  }
}

function packKey(pos: number[]): number {
  let k = 0
  for (let i = pos.length - 1; i >= 0; i--) k = k * 8 + pos[i]
  return k
}

function packSolved(info: Packed, pos: number[]): boolean {
  return info.target >= 0 && pos[info.target] + info.len[info.target] - 1 >= EXIT_COL
}

/** Every one-move successor of `pos`, as (block index, delta, next position). */
function packedMoves(info: Packed, pos: number[], visit: (i: number, delta: number, next: number[]) => boolean): boolean {
  const occ = new Uint8Array(GRID * GRID)
  for (let i = 0; i < pos.length; i++) {
    for (let k = 0; k < info.len[i]; k++) {
      occ[info.horiz[i] ? info.fixed[i] * GRID + pos[i] + k : (pos[i] + k) * GRID + info.fixed[i]] = 1
    }
  }
  for (let i = 0; i < pos.length; i++) {
    for (const sign of [1, -1]) {
      let p = pos[i]
      for (;;) {
        const lead = sign > 0 ? p + info.len[i] : p - 1
        if (lead < 0 || lead >= GRID) break
        if (occ[info.horiz[i] ? info.fixed[i] * GRID + lead : lead * GRID + info.fixed[i]]) break
        p += sign
        const next = pos.slice()
        next[i] = p
        if (visit(i, p - pos[i], next)) return true
      }
    }
  }
  return false
}

/** BFS core. With `parents`, records how each position was first reached. */
function search(level: Level, parents?: Map<number, [number, number, number]>): { depth: number; end: number } | null {
  const { info, start } = pack(level)
  if (packSolved(info, start)) return { depth: 0, end: packKey(start) }
  const seen = new Set<number>([packKey(start)])
  let frontier: number[][] = [start]
  let depth = 0
  while (frontier.length > 0) {
    depth++
    const next: number[][] = []
    let end = -1
    for (const cur of frontier) {
      const ck = parents ? packKey(cur) : 0
      const hit = packedMoves(info, cur, (i, delta, nb) => {
        const k = packKey(nb)
        if (seen.has(k)) return false
        seen.add(k)
        parents?.set(k, [ck, i, delta])
        if (packSolved(info, nb)) {
          end = k
          return true
        }
        next.push(nb)
        return false
      })
      if (hit) return { depth, end }
    }
    frontier = next
  }
  return null
}

/**
 * Shortest solution length (in moves) for a level via breadth-first search,
 * or `null` if unsolvable. 6×6 state space is small — this is exhaustive.
 */
export function solveBFS(level: Level): number | null {
  return search(level)?.depth ?? null
}

/** One move of a solution: slide block `id` by `delta` cells along its axis. */
export interface SolutionStep {
  id: string
  delta: number
}

/**
 * A shortest solution (list of slides), or `null` if unsolvable. Its length always
 * equals `solveBFS(level)`. Used by tests/e2e to play a board end-to-end (#299
 * daily garden) — the UI never runs it.
 */
export function solvePath(level: Level): SolutionStep[] | null {
  const parents = new Map<number, [number, number, number]>()
  const r = search(level, parents)
  if (!r) return null
  const ids = level.blocks.map((b) => b.id)
  const startKey = packKey(pack(level).start)
  const path: SolutionStep[] = []
  let at = r.end
  while (at !== startKey) {
    const [prev, i, delta] = parents.get(at)!
    path.push({ id: ids[i], delta })
    at = prev
  }
  return path.reverse()
}

// -- garden display helpers (#287, 표시 전용)---------------------------------
// 점수(best:<slug> = 깬 레벨 수)·moves·par 계산에는 쓰지 않는다. 화면에 꽃·조각 모양을 고르는 데만 쓴다.

/** 깬 판의 꽃 수: par 안 3, ceil(par×1.5) 안 2, 그 밖 1. 망가진 값(NaN·0 이하)은 0. */
export function bloomRating(moves: number, par: number): 0 | 1 | 2 | 3 {
  if (!Number.isFinite(moves) || moves <= 0) return 0
  if (moves <= par) return 3
  if (moves <= Math.ceil(par * 1.5)) return 2
  return 1
}

/** 레벨마다 꽃 수(기록 없으면 0) — 기존 progress.best(레벨 → 최소 이동)를 읽기만 한다. */
export function gardenMap(best: Record<number, number>): Array<0 | 1 | 2 | 3> {
  return LEVEL_PAR.map((par, i) => {
    const m = best[i]
    return typeof m === 'number' ? bloomRating(m, par) : 0
  })
}

export type PieceKind = 'oak' | 'birch' | 'hedge' | 'crate'
const PIECE_KINDS: readonly PieceKind[] = ['oak', 'hedge', 'birch', 'crate']

/** 일반 블록의 정원 조각 종류 — id 해시로 고정(레벨을 다시 열어도 같은 모양). */
export function pieceKind(id: string): PieceKind {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return PIECE_KINDS[h % PIECE_KINDS.length]
}
