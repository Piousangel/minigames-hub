/**
 * 데일리 지난 날 판 잠금·배포 전 공개 슬롯 대조(카드 564·카드 617, D-1209-08 ②):
 * base ref와 현재 HEAD 각각에서 공개·잠금 구간의 데일리 판 지문/바이트를 대조한다.
 * - 꽃담(fence-garden): [DAILY_EPOCH, 오늘 UTC + 2일] 판 지문
 * - Sprout Sums(sprout-sums): [DAILY_EPOCH, 오늘 UTC + 1일] 풀 바이트(published.test.ts 동일 기준)
 * PR 자기 수정이나 늦은 main 머지(deploy.yml push)로 공개된 판이 바뀌면 exit 1로 막는다.
 *
 * 실행:
 *   npx --yes tsx@4.23.15 scripts/checks/daily-past-lock.mts [--base origin/main] [--today YYYY-MM-DD] [--game fence-garden] [--if-changed]
 *   npx --yes tsx@4.23.15 scripts/checks/daily-past-lock.mts --deploy-event push --deploy-before <sha>
 *   (내부 자식 워커: --dump --game <id> --end YYYY-MM-DD)
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export type DailyGameId = 'fence-garden' | 'sprout-sums' | 'unblock' | 'falling-blocks'

export interface FencePuzzleShape {
  readonly n: number
  readonly start: number
  readonly flowers: readonly number[]
  readonly weeds: readonly number[]
  readonly fixed: readonly number[]
  readonly turns: number
  readonly min?: number
}

export interface FingerprintDump {
  readonly epoch: string
  readonly fingerprints: Record<string, string>
}

export interface DailyPastLockAdapter {
  readonly id: DailyGameId
  readonly label: string
  /** 이 경로 중 하나가 바뀌면 CI에서 --if-changed 시 실행한다. */
  readonly watchPaths: readonly string[]
  /** 구현 여부. Unblock·Falling Blocks는 어댑터 인터페이스만 두고 각 카드에서 구현한다. */
  readonly implemented: boolean
  /** 잠금 여유 일수(오늘 UTC + horizonDays 포함). 기본 LOCK_HORIZON_DAYS(2). */
  readonly horizonDays?: number
  computeFingerprints(repoRoot: string, endDate: string): Promise<FingerprintDump>
}

export interface DailyMismatch {
  readonly date: string
  readonly base: string | undefined
  readonly head: string | undefined
}

export interface AdapterCompareResult {
  readonly game: DailyGameId
  readonly label: string
  readonly baseEpoch: string
  readonly headEpoch: string
  readonly endDate: string
  readonly checkedCount: number
  readonly epochChanged: boolean
  readonly mismatches: readonly DailyMismatch[]
}

const DAY_MS = 86_400_000
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const HEX_SHA_RE = /^[0-9a-f]{40}$/i
export const ZERO_SHA = '0000000000000000000000000000000000000000'
export const LOCK_HORIZON_DAYS = 2
export const SPROUT_HORIZON_DAYS = 1
export const SELF_SCRIPT_PATH = 'scripts/checks/daily-past-lock.mts'

export interface DeployBaseDecision {
  readonly baseRef: string | null
  readonly mode: 'push-before' | 'dispatch-parent' | 'skip-initial-push' | 'skip-single-commit'
  readonly reason: string
}

/**
 * deploy.yml 실행 이벤트에서 대조 기준 ref를 정한다(카드 617).
 * - push: github.event.before(40자리 SHA) 사용. all-zero SHA만 최초 푸시로 건너뛰고, 비었거나 깨진 값은 오류로 막는다.
 * - workflow_dispatch: 직전 커밋(HEAD~1)과 대조(단일 커밋 저장소만 건너뜀).
 */
export function resolveDeployBaseRef({
  eventName,
  eventBefore,
  hasHeadParent = true,
}: {
  eventName: string
  eventBefore?: string | null
  hasHeadParent?: boolean
}): DeployBaseDecision {
  const before = (eventBefore ?? '').trim()
  if (eventName === 'push') {
    if (before === ZERO_SHA) {
      return { baseRef: null, mode: 'skip-initial-push', reason: '최초 푸시(all-zero before SHA) — 직전 배포 커밋 없음' }
    }
    if (!HEX_SHA_RE.test(before)) {
      throw new Error(`push 이벤트의 github.event.before가 유효한 40자리 SHA가 아니다: '${before}'`)
    }
    return { baseRef: before, mode: 'push-before', reason: `push 직전 main(${before.slice(0, 7)})과 대조` }
  }
  if (eventName === 'workflow_dispatch') {
    if (!hasHeadParent) {
      return { baseRef: null, mode: 'skip-single-commit', reason: 'workflow_dispatch — 부모 커밋(HEAD~1) 없음' }
    }
    return { baseRef: 'HEAD~1', mode: 'dispatch-parent', reason: 'workflow_dispatch — 직전 커밋(HEAD~1)과 대조' }
  }
  throw new Error(`지원하지 않는 deploy 이벤트: '${eventName}'`)
}

/** ISO UTC 날짜 문자열 검증(존재하지 않는 달력 날짜 예: 2026-02-30 차단). */
export function isValidIsoDate(s: string): boolean {
  if (!ISO_DATE_RE.test(s)) return false
  const ms = Date.parse(`${s}T00:00:00Z`)
  if (Number.isNaN(ms)) return false
  return new Date(ms).toISOString().slice(0, 10) === s
}

/** 현재 UTC 날짜 YYYY-MM-DD. */
export function todayUtcIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10)
}

/** UTC 날짜에 정수 일수를 더한다. */
export function addUtcDays(isoDate: string, days: number): string {
  if (!isValidIsoDate(isoDate)) throw new Error(`유효하지 않은 UTC 날짜: ${isoDate}`)
  const ms = Date.parse(`${isoDate}T00:00:00Z`) + days * DAY_MS
  return new Date(ms).toISOString().slice(0, 10)
}

/** 잠금 끝 날짜 = 오늘 UTC + 2일(포함). 오늘+3일 이후 미래 칸만 수정 허용. */
export function lockedEndDate(todayIso: string, horizonDays: number = LOCK_HORIZON_DAYS): string {
  return addUtcDays(todayIso, horizonDays)
}

/** [startIso, endIso] 포함 구간의 모든 UTC 날짜 배열. startIso > endIso면 빈 배열. */
export function enumerateDates(startIso: string, endIso: string): string[] {
  if (!isValidIsoDate(startIso)) throw new Error(`유효하지 않은 시작 날짜: ${startIso}`)
  if (!isValidIsoDate(endIso)) throw new Error(`유효하지 않은 끝 날짜: ${endIso}`)
  const startMs = Date.parse(`${startIso}T00:00:00Z`)
  const endMs = Date.parse(`${endIso}T00:00:00Z`)
  if (startMs > endMs) return []
  const out: string[] = []
  for (let ms = startMs; ms <= endMs; ms += DAY_MS) {
    out.push(new Date(ms).toISOString().slice(0, 10))
  }
  return out
}

/** dailyFingerprint.test.ts와 같은 FNV-1a 32비트 해시(8자리 소문자 hex). */
export function fnv1a(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

/** 꽃담 데일리 판 지문: dailyFingerprint.test.ts의 boardFingerprint와 같은 직렬화. */
export function fenceGardenFingerprint(p: FencePuzzleShape): string {
  return fnv1a(`${p.n}|${p.start}|${p.flowers.join(',')}|${p.weeds.join(',')}|${p.fixed.join(',')}|${p.turns}|${p.min ?? ''}`)
}

export const fenceGardenAdapter: DailyPastLockAdapter = {
  id: 'fence-garden',
  label: 'Fence Garden',
  watchPaths: [
    'src/lib/games/fencegarden/daily.ts',
    'src/lib/games/fencegarden/dailyPool.ts',
    'src/lib/games/fencegarden/generator.ts',
    'src/lib/games/fencegarden/engine.ts',
  ],
  implemented: true,
  async computeFingerprints(repoRoot: string, endDate: string): Promise<FingerprintDump> {
    const modUrl = pathToFileURL(path.join(repoRoot, 'src/lib/games/fencegarden/daily.ts')).href
    const mod = (await import(modUrl)) as {
      DAILY_EPOCH: string
      dailyPuzzle: (date: string) => FencePuzzleShape
    }
    const epoch = mod.DAILY_EPOCH
    const dates = enumerateDates(epoch, endDate)
    const fingerprints: Record<string, string> = {}
    for (const d of dates) {
      fingerprints[d] = fenceGardenFingerprint(mod.dailyPuzzle(d))
    }
    return { epoch, fingerprints }
  },
}

/** Sprout Sums 공개 슬롯 바이트 대조(카드 617, published.test.ts의 EPOCH..오늘+1 규칙 재사용). */
export const sproutSumsAdapter: DailyPastLockAdapter = {
  id: 'sprout-sums',
  label: 'Sprout Sums',
  watchPaths: [
    'src/lib/games/sproutsums/daily.ts',
    'src/lib/games/sproutsums/sproutPool.ts',
  ],
  implemented: true,
  horizonDays: SPROUT_HORIZON_DAYS,
  async computeFingerprints(repoRoot: string, endDate: string): Promise<FingerprintDump> {
    const dailyUrl = pathToFileURL(path.join(repoRoot, 'src/lib/games/sproutsums/daily.ts')).href
    const mod = (await import(dailyUrl)) as {
      DAILY_EPOCH: string
      DAILY_POOL: readonly string[]
      POOL_SIZE: number
      dailyIndex: (date: string) => number
    }
    const epoch = mod.DAILY_EPOCH
    const maxEnd = addUtcDays(epoch, mod.POOL_SIZE - 1)
    const effectiveEnd = endDate > maxEnd ? maxEnd : endDate
    const dates = enumerateDates(epoch, effectiveEnd)
    const fingerprints: Record<string, string> = {}
    for (const d of dates) {
      fingerprints[d] = mod.DAILY_POOL[mod.dailyIndex(d)]
    }
    return { epoch, fingerprints }
  },
}

/** Unblock 어댑터 인터페이스(구현은 후속 카드에서 연결). */
export const unblockAdapter: DailyPastLockAdapter = {
  id: 'unblock',
  label: 'Unblock',
  watchPaths: [],
  implemented: false,
  async computeFingerprints(): Promise<FingerprintDump> {
    throw new Error('Unblock daily-past-lock adapter is not implemented yet')
  },
}

/** Falling Blocks 어댑터 인터페이스(구현은 후속 카드에서 연결). */
export const fallingBlocksAdapter: DailyPastLockAdapter = {
  id: 'falling-blocks',
  label: 'Falling Blocks',
  watchPaths: [],
  implemented: false,
  async computeFingerprints(): Promise<FingerprintDump> {
    throw new Error('Falling Blocks daily-past-lock adapter is not implemented yet')
  },
}

export const ADAPTERS: readonly DailyPastLockAdapter[] = [
  fenceGardenAdapter,
  sproutSumsAdapter,
  unblockAdapter,
  fallingBlocksAdapter,
]

export function getAdapter(id: string): DailyPastLockAdapter {
  const found = ADAPTERS.find((a) => a.id === id)
  if (!found) {
    throw new Error(`알 수 없는 게임 어댑터: ${id} (가능: ${ADAPTERS.map((a) => a.id).join(', ')})`)
  }
  return found
}

/** base·head 두 덤프를 잠금 날짜 구간에서 대조한다. epoch 변경도 함께 잡아낸다. */
export function compareDumps(
  adapter: Pick<DailyPastLockAdapter, 'id' | 'label'>,
  base: FingerprintDump,
  head: FingerprintDump,
  endDate: string,
): AdapterCompareResult {
  const startEpoch = base.epoch <= head.epoch ? base.epoch : head.epoch
  const dates = enumerateDates(startEpoch, endDate)
  const mismatches: DailyMismatch[] = []
  for (const date of dates) {
    const b = base.fingerprints[date]
    const h = head.fingerprints[date]
    if (b !== h) mismatches.push({ date, base: b, head: h })
  }
  return {
    game: adapter.id,
    label: adapter.label,
    baseEpoch: base.epoch,
    headEpoch: head.epoch,
    endDate,
    checkedCount: dates.length,
    epochChanged: base.epoch !== head.epoch,
    mismatches,
  }
}

/** 변경 파일 목록에 어댑터 감시 경로(또는 본 스크립트)가 포함되는지 판정. */
export function matchesWatchPaths(changedFiles: readonly string[], adapter: Pick<DailyPastLockAdapter, 'watchPaths'>): boolean {
  const set = new Set(changedFiles)
  if (set.has(SELF_SCRIPT_PATH)) return true
  return adapter.watchPaths.some((p) => set.has(p))
}

export interface CliOptions {
  base: string
  today: string
  game: string | null
  ifChanged: boolean
  dump: boolean
  end: string | null
  deployEvent: string | null
  deployBefore: string | null
}

export function parseArgs(argv: readonly string[], defaultToday: string = todayUtcIso()): CliOptions {
  const opts: CliOptions = {
    base: `origin/${process.env.GITHUB_BASE_REF || 'main'}`,
    today: defaultToday,
    game: null,
    ifChanged: false,
    dump: false,
    end: null,
    deployEvent: null,
    deployBefore: null,
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--base') {
      const val = argv[++i]
      if (!val) throw new Error('--base 값이 비어 있다')
      opts.base = val
    } else if (arg === '--today') {
      const val = argv[++i]
      if (!val || !isValidIsoDate(val)) throw new Error(`--today는 YYYY-MM-DD 형식이어야 한다: ${val ?? ''}`)
      opts.today = val
    } else if (arg === '--game') {
      const val = argv[++i]
      if (!val) throw new Error('--game 값이 비어 있다')
      opts.game = val
    } else if (arg === '--end') {
      const val = argv[++i]
      if (!val || !isValidIsoDate(val)) throw new Error(`--end는 YYYY-MM-DD 형식이어야 한다: ${val ?? ''}`)
      opts.end = val
    } else if (arg === '--deploy-event') {
      const val = argv[++i]
      if (!val) throw new Error('--deploy-event 값이 비어 있다')
      opts.deployEvent = val
    } else if (arg === '--deploy-before') {
      const val = argv[++i]
      if (val === undefined) throw new Error('--deploy-before 인자가 빠졌다')
      opts.deployBefore = val
    } else if (arg === '--if-changed') {
      opts.ifChanged = true
    } else if (arg === '--dump') {
      opts.dump = true
    } else {
      throw new Error(`알 수 없는 인자: ${arg}`)
    }
  }
  return opts
}

function git(args: readonly string[], cwd: string): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

function listChangedFiles(repoRoot: string, baseRef: string): string[] {
  const out = git(['diff', '--name-only', baseRef, 'HEAD'], repoRoot)
  return out ? out.split('\n').map((s) => s.trim()).filter(Boolean) : []
}

function dumpFromWorktree(scriptPath: string, worktreeDir: string, game: DailyGameId, endDate: string): FingerprintDump {
  const raw = execFileSync(
    process.execPath,
    [...process.execArgv, scriptPath, '--dump', '--game', game, '--end', endDate],
    { cwd: worktreeDir, env: process.env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  )
  return JSON.parse(raw.trim()) as FingerprintDump
}

/**
 * baseRef를 임시 격리 worktree로 체크아웃해 HEAD와 잠금 구간 지문을 대조한다.
 * worktree는 어떤 오류가 나도 finally에서 반드시 정리한다.
 */
export async function runPastLock(
  repoRoot: string,
  opts: Pick<CliOptions, 'base' | 'today' | 'game' | 'ifChanged'>,
  scriptPath: string = fileURLToPath(import.meta.url),
): Promise<{ ok: boolean; skipped: boolean; results: AdapterCompareResult[] }> {
  // base ref 존재 확인(조용히 통과하는 일 차단)
  try {
    git(['rev-parse', '--verify', `${opts.base}^{commit}`], repoRoot)
  } catch (e) {
    throw new Error(`기준 ref(${opts.base})를 찾지 못했다 — 'git fetch origin main' 뒤 다시 실행한다. ${(e as Error).message}`)
  }

  let targets: DailyPastLockAdapter[]
  if (opts.game) {
    const adapter = getAdapter(opts.game)
    if (!adapter.implemented) throw new Error(`${adapter.label} 어댑터는 아직 구현되지 않았다`)
    targets = [adapter]
  } else {
    targets = ADAPTERS.filter((a) => a.implemented)
  }

  if (opts.ifChanged) {
    const changed = listChangedFiles(repoRoot, opts.base)
    targets = targets.filter((a) => matchesWatchPaths(changed, a))
    if (targets.length === 0) {
      return { ok: true, skipped: true, results: [] }
    }
  }

  const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'daily-past-lock-'))
  try {
    git(['worktree', 'add', '--detach', '--quiet', tmpDir, opts.base], repoRoot)
    const results: AdapterCompareResult[] = []
    for (const adapter of targets) {
      const endDate = lockedEndDate(opts.today, adapter.horizonDays ?? LOCK_HORIZON_DAYS)
      const baseDump = dumpFromWorktree(scriptPath, tmpDir, adapter.id, endDate)
      const headDump = await adapter.computeFingerprints(repoRoot, endDate)
      results.push(compareDumps(adapter, baseDump, headDump, endDate))
    }
    const ok = results.every((r) => !r.epochChanged && r.mismatches.length === 0)
    return { ok, skipped: false, results }
  } finally {
    try {
      git(['worktree', 'remove', '--force', tmpDir], repoRoot)
    } catch {
      /* worktree remove 실패 시 아래 rmSync + prune으로 정리 */
    }
    rmSync(tmpDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 })
    try {
      git(['worktree', 'prune'], repoRoot)
    } catch {
      /* 무시 */
    }
  }
}

export function formatCompareReport(res: AdapterCompareResult): string {
  const lines: string[] = []
  if (!res.epochChanged && res.mismatches.length === 0) {
    lines.push(`OK [${res.game}] ${res.baseEpoch}..${res.endDate} (${res.checkedCount}일) 지문 일치`)
    return lines.join('\n')
  }
  lines.push(`FAIL [${res.game}] 잠금 구간(${res.baseEpoch}..${res.endDate}) 변경 감지:`)
  if (res.epochChanged) {
    lines.push(`  - DAILY_EPOCH 변경: base=${res.baseEpoch} -> head=${res.headEpoch}`)
  }
  for (const m of res.mismatches) {
    lines.push(`  - ${m.date}: base=${m.base ?? '(없음)'} -> head=${m.head ?? '(없음)'}`)
  }
  return lines.join('\n')
}

async function main(): Promise<void> {
  const t0 = Date.now()
  const opts = parseArgs(process.argv.slice(2))
  const cwd = process.cwd()

  if (opts.dump) {
    if (!opts.game || !opts.end) {
      throw new Error('--dump 모드에는 --game과 --end가 필요하다')
    }
    const adapter = getAdapter(opts.game)
    const dump = await adapter.computeFingerprints(cwd, opts.end)
    process.stdout.write(`${JSON.stringify(dump)}\n`)
    return
  }

  let effectiveBase = opts.base
  if (opts.deployEvent !== null) {
    let hasHeadParent = false
    try {
      git(['rev-parse', '--verify', 'HEAD~1^{commit}'], cwd)
      hasHeadParent = true
    } catch {
      hasHeadParent = false
    }
    const decision = resolveDeployBaseRef({
      eventName: opts.deployEvent,
      eventBefore: opts.deployBefore,
      hasHeadParent,
    })
    if (decision.baseRef === null) {
      console.log(`daily-past-lock: ${decision.reason} — 건너뜀 (${Date.now() - t0}ms)`)
      return
    }
    effectiveBase = decision.baseRef
    console.log(`daily-past-lock: ${decision.reason}`)
  }

  const { ok, skipped, results } = await runPastLock(cwd, { ...opts, base: effectiveBase })
  const elapsedMs = Date.now() - t0
  if (skipped) {
    console.log(`daily-past-lock: 감시 대상 데일리 파일 변경 없음 — 건너뜀 (${elapsedMs}ms)`)
    return
  }
  for (const r of results) {
    const text = formatCompareReport(r)
    if (r.epochChanged || r.mismatches.length > 0) console.error(text)
    else console.log(text)
  }
  if (!ok) {
    console.error(`daily-past-lock FAIL (${elapsedMs}ms) — 공개·잠금 구간의 데일리 판은 바꿀 수 없다`)
    process.exit(1)
  }
  console.log(`daily-past-lock PASS (${elapsedMs}ms, base=${effectiveBase}, today=${opts.today})`)
}

const isEntry = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))
if (isEntry) {
  main().catch((err) => {
    console.error(`daily-past-lock ERROR: ${(err as Error).message}`)
    process.exit(1)
  })
}
