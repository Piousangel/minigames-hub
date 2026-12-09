/**
 * Unblock 새 판 8개 생성(#361, D-1202-09) — CI 밖, 시드 고정. 결과 격자를 engine.ts RAW 끝(index 27~34)에 손으로 붙인다.
 * 실행: pnpm dlx tsx scripts/unblock-levels-gen.mts [보드 수=4000] [시드 시작=361000] [gen]
 *   병렬: 시드 구간을 나눠 `… 2000 <시작> gen > chunkN.log` 여러 개 + 파생 판 `… 0` 한 번 →
 *   `pnpm dlx tsx scripts/unblock-levels-gen.mts merge chunk*.log` (판마다 원본 난수 판이 겹치지 않게 고른다).
 *   12-02 실행(#361): 파생 `… 0`, 조각 `… 500 361000|361500|362000|362500|363000|363500 gen`(6개 병렬, 약 10분), 그 뒤 merge.
 *   #395(D-1202-26) 대체 판 7개: 환경 변수 `UNBLOCK_SET=395`를 붙여 같은 명령(TARGETS_395 — index 35~41 = 36~42번).
 *   그때만 탐욕 봇 0% 필터, par 20·21 판의 최소 해 모양 필터(solutionShape), 중복 비교 대상 = 기존 35판 전부.
 *
 * 방식(데일리 생성기와 같은 계열): 시드 고정 난수 판 → 판 상태 그래프 전체 BFS(풀린 상태들로부터 거리) →
 * 목표 par와 거리가 같은 위치 중 필터를 통과한 것. 파생 판 3개(Logjam′·Tangle′·Standstill′)는 기존 판의 블록 그대로
 * '풀린 상태에서 가장 먼 위치'를 쓴다(같은 판이 아니다 — 격자가 다르고 par가 다르다).
 * 필터(카드 #361): 흔들기 200수 해결률(300회·시드 1) ≤ 판별 상한, 하한(다음 경로 판이 +8%p 안에 들게),
 * 시작 합법 수 중 최적 비율 ≤ 40%, 출구 줄 직접 방해 ≥ 2, 블록 ≤ 13(daily.test 손 레벨 상한),
 * 기존 27판·데일리 364판·서로 간 모양 중복 0. 통과 후보 중 탐욕 봇 해결률이 가장 낮은 것, 동률이면 흔들기 해결률이 상한에 가까운 것.
 */
import { readFileSync } from 'node:fs'
import { LEVELS, GRID, EXIT_ROW, parseGrid, solvePath, type Level } from '../src/lib/games/unblock/engine'
import { DAILY_POOL } from '../src/lib/games/unblock/dailyPool'
import { exitBlockers, greedySolveRate, shakeSolveRate, solutionShape } from '../src/lib/games/unblock/difficulty'

type Target = { no: number; par: number; cap: number; lo: number; from?: number; greedyMax?: number; shape?: boolean }
// no = 화면 번호(1부터). from = 파생 원본 index. greedyMax = 탐욕 봇 해결률 상한, shape = 최소 해 모양 필터(#395).
const SET = process.env.UNBLOCK_SET ?? '361'
const TARGETS_361: Target[] = [
  { no: 35, par: 5, cap: 35, lo: 5 },
  { no: 29, par: 9, cap: 12, lo: 0 },
  { no: 28, par: 11, cap: 8, lo: 1 },
  { no: 32, par: 13, cap: 4, lo: 0, from: 15 },
  { no: 33, par: 16, cap: 2, lo: 0 },
  { no: 30, par: 20, cap: 1, lo: 0, from: 11 },
  { no: 31, par: 20, cap: 3, lo: 0, from: 16 },
  { no: 34, par: 22, cap: 0, lo: 0 },
]
// #395(D-1202-26): 퇴화 판 9·10·11·13·15번(경로 위치 5·6·7·8·10) 자리 = 36~40번, 30·31번(위치 22·23) 자리 = 41·42번.
// 흔들기 [lo, cap]은 경로 상한(4~8 ≤ 25, 9~12 ≤ 8, 13~ ≤ 4) 안에서 위치가 뒤일수록 낮게(35번 21% → 19·16·12·10 → 29번 6%).
const TARGETS_395: Target[] = [
  { no: 36, par: 6, cap: 23, lo: 15, greedyMax: 0 },
  { no: 37, par: 6, cap: 20, lo: 12, greedyMax: 0 },
  { no: 38, par: 7, cap: 16, lo: 8, greedyMax: 0 },
  { no: 39, par: 8, cap: 14, lo: 6, greedyMax: 0 },
  { no: 40, par: 10, cap: 8, lo: 3, greedyMax: 0 },
  { no: 41, par: 20, cap: 3, lo: 0, greedyMax: 0, shape: true },
  { no: 42, par: 21, cap: 3, lo: 0, greedyMax: 0, shape: true },
]
// UNBLOCK_ONLY=41,42 처럼 번호를 주면 그 판만 찾는다(드문 par 20·21 판을 블록 12개 이상 난수 판에서만 따로 찾을 때).
const ONLY = process.env.UNBLOCK_ONLY?.split(',').map(Number)
const TARGETS = (SET === '395' ? TARGETS_395 : TARGETS_361).filter((t) => !ONLY || ONLY.includes(t.no))

/** #395 30·31 대체 판 기준(D-1202-26): 방향 전환 ≤ par 30%, 제자리 복귀 ≤ par 10%, 한 블록 최다 이동 ≤ 3, 움직이는 블록 ≥ 12. */
function shapeOk(par: number, rows: string[]): boolean {
  const sh = solutionShape(parseGrid(0, 'shape', rows))
  return !!sh && sh.reversals <= Math.floor(par * 0.3) && sh.returns <= Math.floor(par * 0.1) && sh.maxPerBlock <= 3 && sh.movedBlocks >= 12
}

/** 최소 해(solvePath)에서 같은 블록이 직전 자기 이동과 반대 방향으로 움직인 수. */
function reversals(rows: string[]): number {
  const last = new Map<string, number>()
  let n = 0
  for (const st of solvePath(parseGrid(0, 'c', rows)) ?? []) {
    const l = last.get(st.id)
    if (l != null && Math.sign(l) !== Math.sign(st.delta)) n++
    last.set(st.id, st.delta)
  }
  return n
}

if (process.argv[2] === 'merge') {
  const all = new Map<number, Cand[]>()
  for (const f of process.argv.slice(3)) {
    const line = readFileSync(f, 'utf8').split('\n').find((l) => l.startsWith('ROWS '))
    if (!line) continue
    for (const [no, list] of (JSON.parse(line.slice(5)) as { finals: Array<[number, Cand[]]> }).finals) all.set(no, [...(all.get(no) ?? []), ...list])
  }
  // par가 높은(드문) 판부터 고르고, 이미 쓴 원본 난수 판은 다음 판에서 뺀다.
  const taken = new Set<string>()
  console.log('no par shake300 shake3000 greedy opt% exitBl blocks src grid')
  for (const t of [...TARGETS].filter((x) => x.from == null).sort((a, b) => b.par - a.par)) {
    // 혹평 1차(퍼즐 디자이너 6.3): 긴 판(par ≥ 16)의 최소 해가 '같은 블록 왕복'으로 채워지면 고민이 아니라 잡일이다.
    // par ≥ 16은 되감기 수(같은 블록이 직전 자기 이동과 반대로 움직인 수)가 가장 적은 후보 안에서만 고른다.
    let cands = (all.get(t.no) ?? []).filter((c) => !taken.has(c.src))
    if (t.par >= 16) {
      const rev = new Map(cands.map((c) => [c, reversals(c.rows)]))
      const min = Math.min(...rev.values())
      cands = cands.filter((c) => rev.get(c) === min)
    }
    let pick: Cand | null = null
    for (const c of cands) if (better(t, pick, c)) pick = c
    if (pick) taken.add(pick.src)
    console.log(t.no, t.par, pick ? `${pick.shake} ${pick.robust} ${pick.greedy} ${pick.opt} ${pick.exitBl} ${pick.blocks} rev ${reversals(pick.rows)} [${pick.src}] ${JSON.stringify(pick.rows)}` : 'NONE')
  }
  process.exit(0)
}
const nBoards = Number(process.argv[2] ?? 4000)
const seed0 = Number(process.argv[3] ?? 361000)
/** 'gen'이면 파생 판을 건너뛰고 난수 판만(병렬 조각용). */
const onlyGen = process.argv[4] === 'gen'

function lcg(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff
    return s / 0x80000000
  }
}

interface Spec { fixed: number[]; len: number[]; horiz: boolean[]; target: number; ids: string[] }

function specOf(lv: Level): { spec: Spec; pos: number[] } {
  return {
    spec: {
      fixed: lv.blocks.map((b) => (b.dir === 'h' ? b.row : b.col)),
      len: lv.blocks.map((b) => b.len),
      horiz: lv.blocks.map((b) => b.dir === 'h'),
      target: lv.blocks.findIndex((b) => b.target),
      ids: lv.blocks.map((b) => b.id),
    },
    pos: lv.blocks.map((b) => (b.dir === 'h' ? b.col : b.row)),
  }
}

const key = (p: number[]) => p.reduce((k, v, i) => k + v * 8 ** i, 0)
const unkey = (k: number, n: number) => Array.from({ length: n }, (_, i) => Math.floor(k / 8 ** i) % 8)

function neighbours(s: Spec, pos: number[]): number[][] {
  const occ = new Uint8Array(36)
  for (let i = 0; i < pos.length; i++)
    for (let k = 0; k < s.len[i]; k++) occ[s.horiz[i] ? s.fixed[i] * 6 + pos[i] + k : (pos[i] + k) * 6 + s.fixed[i]] = 1
  const out: number[][] = []
  for (let i = 0; i < pos.length; i++)
    for (const sg of [1, -1]) {
      let p = pos[i]
      for (;;) {
        const lead = sg > 0 ? p + s.len[i] : p - 1
        if (lead < 0 || lead >= 6 || occ[s.horiz[i] ? s.fixed[i] * 6 + lead : lead * 6 + s.fixed[i]]) break
        p += sg
        const n = pos.slice()
        n[i] = p
        out.push(n)
      }
    }
  return out
}

function maxOf(m: Map<number, number>): number {
  let x = -1
  for (const v of m.values()) if (v > x) x = v
  return x
}

const solved = (s: Spec, p: number[]) => p[s.target] + s.len[s.target] >= GRID

/** 연결 성분 전체와 '풀린 상태들로부터의 거리'. 성분이 limit보다 크면 null. */
function distances(s: Spec, start: number[], limit = 150_000): Map<number, number> | null {
  const seen = new Set<number>([key(start)])
  const q = [start]
  for (let h = 0; h < q.length; h++) {
    for (const n of neighbours(s, q[h])) {
      const k = key(n)
      if (!seen.has(k)) {
        seen.add(k)
        q.push(n)
        if (seen.size > limit) return null
      }
    }
  }
  const dist = new Map<number, number>()
  const qq: number[] = []
  for (const k of seen) {
    if (!solved(s, unkey(k, start.length))) continue
    dist.set(k, 0)
    qq.push(k)
  }
  for (let h = 0; h < qq.length; h++) {
    const d = dist.get(qq[h])!
    for (const n of neighbours(s, unkey(qq[h], start.length))) {
      const k = key(n)
      if (dist.has(k)) continue
      dist.set(k, d + 1)
      qq.push(k)
    }
  }
  return dist
}

function grid(s: Spec, pos: number[]): string[] {
  const g = Array.from({ length: 6 }, () => Array(6).fill('.'))
  // 글자는 X + 위→아래·왼→오른 순 A, B, C… (읽기 쉬운 이름)
  const order = pos.map((p, i) => ({ i, r: s.horiz[i] ? s.fixed[i] : p, c: s.horiz[i] ? p : s.fixed[i] }))
    .filter((o) => o.i !== s.target).sort((a, b) => a.r - b.r || a.c - b.c)
  const name = new Map<number, string>([[s.target, 'X']])
  order.forEach((o, k) => name.set(o.i, String.fromCharCode(65 + k)))
  for (let i = 0; i < pos.length; i++)
    for (let k = 0; k < s.len[i]; k++) {
      const r = s.horiz[i] ? s.fixed[i] : pos[i] + k
      const c = s.horiz[i] ? pos[i] + k : s.fixed[i]
      g[r][c] = name.get(i)!
    }
  return g.map((r) => r.join(''))
}

function shapeOfGrid(rows: string[]): string {
  const names = new Map<string, string>()
  return rows.join('').split('').map((ch) => (ch === '.' || ch === 'X' ? ch : (names.get(ch) ?? (names.set(ch, String.fromCharCode(97 + names.size)), names.get(ch)!)))).join('')
}
const used = new Set<string>([
  // 기존 27판(#361 — 새 판을 붙인 뒤 다시 돌려도 같은 결과) / #395는 기존 35판(index 0~34) 전부
  ...LEVELS.slice(0, SET === '395' ? 35 : 27).map((lv) => shapeOfGrid(specGrid(lv))),
  ...DAILY_POOL.map((g) => shapeOfGrid([0, 1, 2, 3, 4, 5].map((r) => g.slice(r * 6, r * 6 + 6)))),
])
function specGrid(lv: Level): string[] {
  const g = Array.from({ length: 6 }, () => Array(6).fill('.'))
  for (const b of lv.blocks) for (let k = 0; k < b.len; k++) g[b.dir === 'h' ? b.row : b.row + k][b.dir === 'h' ? b.col + k : b.col] = b.id
  return g.map((r) => r.join(''))
}

interface Cand { rows: string[]; shake: number; robust: number; greedy: number; opt: number; exitBl: number; blocks: number; src: string }

/** 300회 측정은 상한 1~4%대에서 잡음이 크다(같은 판 시드 10개 1~6%). 고를 때는 3000회(시드 99) 값도 상한 안이어야 한다. */
const robustRate = (lv: Level) => shakeSolveRate(lv, { runs: 3000, seed: 99 })

/** 싼 필터(최적 첫 수 비율·중복·출구 줄 방해·블록 수·흔들기 300회)만. 통과하면 격자와 300회 값. */
function cheap(t: Target, s: Spec, pos: number[], dist: Map<number, number>): { rows: string[]; shake: number; opt: number } | null {
  if (dist.get(key(pos)) !== t.par) return null
  const nb = neighbours(s, pos)
  const opt = Math.round((100 * nb.filter((n) => dist.get(key(n)) === t.par - 1).length) / nb.length)
  // 파생 판(가장 먼 위치)은 합법 수가 2~3개뿐이라 최적 비율 필터를 걸지 않는다(카드: '새로 생성하는 판' 공통 필터).
  if (t.from == null && opt > 40) return null
  const rows = grid(s, pos)
  if (used.has(shapeOfGrid(rows))) return null
  const lv = parseGrid(0, 'cand', rows)
  if (exitBlockers(lv) < 2 || lv.blocks.length > 13) return null
  const shake = shakeSolveRate(lv)
  if (t.from == null && (shake > t.cap || shake < t.lo)) return null
  if (t.shape && !shapeOk(t.par, rows)) return null
  return { rows, shake, opt }
}

/** 비싼 측정(3000회·탐욕 봇)까지 — 상한을 3000회로도 지키면 후보. */
function full(t: Target, c: { rows: string[]; shake: number; opt: number }, src: string): Cand | null {
  const lv = parseGrid(0, 'cand', c.rows)
  const robust = robustRate(lv)
  if (t.from == null && (robust > t.cap || robust < t.lo)) return null
  const greedy = greedySolveRate(lv)
  if (t.greedyMax != null && greedy > t.greedyMax) return null
  return { ...c, robust, greedy, exitBl: exitBlockers(lv), blocks: lv.blocks.length, src }
}

function evaluate(t: Target, s: Spec, pos: number[], dist: Map<number, number>, src: string): Cand | null {
  const c = cheap(t, s, pos, dist)
  return c && full(t, c, src)
}

function better(t: Target, a: Cand | null, b: Cand): boolean {
  if (!a) return true
  // 파생 판: 흔들기(3000회)가 가장 낮은 가장 먼 위치
  if (t.from != null) return b.robust !== a.robust ? b.robust < a.robust : b.greedy < a.greedy
  if (b.greedy !== a.greedy) return b.greedy < a.greedy
  const mid = (t.lo + t.cap) / 2
  return Math.abs(b.robust - mid) < Math.abs(a.robust - mid)
}

/** 시드 고정 난수 판: X 위치 + 블록 n개(겹치지 않게, 출구 줄 X 오른쪽 가로 블록 금지). */
function randomBoard(rnd: () => number): { spec: Spec; pos: number[] } | null {
  const occ = new Uint8Array(36)
  const xc = Math.floor(rnd() * 3)
  const spec: Spec = { fixed: [EXIT_ROW], len: [2], horiz: [true], target: 0, ids: ['X'] }
  const pos = [xc]
  occ[EXIT_ROW * 6 + xc] = occ[EXIT_ROW * 6 + xc + 1] = 1
  const n = 8 + Math.floor(rnd() * 6) // 8~13개(X 제외 7~12)
  let tries = 0
  while (spec.len.length < n && tries++ < 400) {
    const horiz = rnd() < 0.5
    const len = rnd() < 0.3 ? 3 : 2
    const fixed = Math.floor(rnd() * 6)
    const p = Math.floor(rnd() * (7 - len))
    if (horiz && fixed === EXIT_ROW) continue
    const cells = Array.from({ length: len }, (_, k) => (horiz ? fixed * 6 + p + k : (p + k) * 6 + fixed))
    if (cells.some((c) => occ[c])) continue
    for (const c of cells) occ[c] = 1
    spec.fixed.push(fixed)
    spec.len.push(len)
    spec.horiz.push(horiz)
    spec.ids.push(String(spec.ids.length))
    pos.push(p)
  }
  return spec.len.length >= 8 ? { spec, pos } : null
}

const best = new Map<number, Cand | null>(TARGETS.map((t) => [t.no, null]))

// 1) 파생 판: 원본 성분의 가장 먼 위치들 중 필터 통과.
for (const t of TARGETS.filter((x) => x.from != null && !onlyGen)) {
  const { spec, pos } = specOf(LEVELS[t.from!])
  const dist = distances(spec, pos, 1e7)!
  const far = maxOf(dist)
  if (far !== t.par) console.log(`! ${LEVELS[t.from!].name} 가장 먼 거리 ${far} ≠ 목표 ${t.par}`)
  const ft = { ...t, par: far }
  for (const [k, d] of dist) {
    if (d !== far) continue
    const c = evaluate(ft, spec, unkey(k, pos.length), dist, `${LEVELS[t.from!].name}′`)
    if (c && better(ft, best.get(t.no)!, c)) best.set(t.no, c)
  }
}

// 2) 새로 만드는 판: 난수 판의 성분에서 거리 = 목표 par인 위치. 싼 필터로 판마다 목표별 3개까지 모은 뒤(A),
//    목표마다 흔들기 300회 값이 목표 가운데에 가까운 순 30개만 비싼 측정(B).
const gen = TARGETS.filter((x) => x.from == null)
const finals = new Map<number, Cand[]>(gen.map((t) => [t.no, []]))
const pool = new Map<number, Array<{ rows: string[]; shake: number; opt: number; src: string }>>(gen.map((t) => [t.no, []]))
for (let b = 0; b < nBoards; b++) {
  const rnd = lcg(seed0 + b)
  const rb = randomBoard(rnd)
  if (!rb) continue
  if (gen.every((t) => t.shape) && rb.spec.len.length < 12) continue
  const dist = distances(rb.spec, rb.pos)
  if (!dist) continue
  const far = maxOf(dist)
  for (const t of gen) {
    if (far < t.par) continue
    // 모양 필터 판(#395)은 움직이는 블록 ≥ 12라 블록 12개 미만 판은 건너뛰고, 드문 만큼 위치를 더 많이 본다.
    if (t.shape && rb.spec.len.length < 12) continue
    let n = 0
    let got = 0
    for (const [k, d] of dist) {
      if (d !== t.par) continue
      if (n++ > (t.shape ? 400 : 40) || got >= 3) break
      const c = cheap(t, rb.spec, unkey(k, rb.pos.length), dist)
      if (c) {
        pool.get(t.no)!.push({ ...c, src: `seed ${seed0 + b}` })
        got++
      }
    }
  }
  if (b % 100 === 99) console.error(`… ${b + 1} boards`, gen.map((t) => `${t.no}:${pool.get(t.no)!.length}`).join(' '))
}
for (const t of gen) {
  const mid = (t.lo + t.cap) / 2
  const list = pool.get(t.no)!.sort((a, b) => Math.abs(a.shake - mid) - Math.abs(b.shake - mid)).slice(0, SET === '395' ? 80 : 30)
  for (const c of list) {
    const f = full(t, c, c.src)
    if (!f) continue
    finals.get(t.no)!.push(f)
    if (better(t, best.get(t.no)!, f)) best.set(t.no, f)
  }
}

console.log('no par shake300 shake3000 greedy opt% exitBl blocks src grid')
for (const t of TARGETS) {
  const c = best.get(t.no)
  console.log(t.no, t.par, c ? `${c.shake} ${c.robust} ${c.greedy} ${c.opt} ${c.exitBl} ${c.blocks} [${c.src}] ${JSON.stringify(c.rows)}` : 'NONE')
}
// 병렬로 나눠 돌린 결과를 합칠 때 쓰는 줄(같은 better 규칙으로 고른다).
// 조각마다 통과 후보 전부 — merge-unblock 단계에서 같은 better 규칙 + '판마다 다른 원본 판'으로 고른다.
console.log('ROWS ' + JSON.stringify({ best: [...best].filter(([, c]) => c), finals: [...finals] }))
