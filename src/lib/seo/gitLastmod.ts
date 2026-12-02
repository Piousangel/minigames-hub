import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import type { LastmodRule, SitemapEntry, SitemapGroup } from './sitemapEntries'

/**
 * 빌드 때만 쓰는 lastmod 해석기(node 전용 — git·fs). 날짜는 "그 URL의 내용·코드가 마지막으로 바뀐 main 줄기 커밋"의
 * 커미터 시각이다(squash 머지 = 머지 시각). 빌드 날짜로 덮지 않는다.
 * 얕은 클론(CI checkout depth 1)에서는 모든 파일이 HEAD 날짜가 되므로 거부한다 —
 * `pnpm build`가 먼저 scripts/ensure-git-history.mjs로 이력을 채운다.
 * 예외(historyPolicy): GitHub Actions 밖(Vercel 미리보기 빌드 등)에서 이력이 없으면 빌드를 멈추지 않고 모든 lastmod를
 * HEAD 커밋 날짜로 낸다. 그 sitemap은 check-seo(모든 lastmod가 한 값 금지)를 통과하지 못하므로 배포·verify에 섞이지 않는다.
 */

export interface Commit {
  sha: string
  /** epoch ms */
  time: number
  files: string[]
}

const RENDERER = 'src/components/GameRenderer.tsx'
const REGISTRY = 'src/lib/games/registry.ts'
const INTROS = 'src/lib/games/gameIntros.ts'

/** 테스트·스냅숏 파일만 바뀐 커밋은 페이지 변경이 아니다. */
const isContentFile = (f: string) => !/\.test\.tsx?$|__snapshots__\//.test(f)

// ---------- 순수 함수(테스트 대상) ----------

/** `git log --format=%x1e%H %ct --name-only` 출력 → 커밋 목록(최신 먼저). */
export function parseGitLog(out: string): Commit[] {
  return out
    .split('\x1e')
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const [head, ...files] = block.split('\n')
      const [sha, ct] = head.split(' ')
      return { sha, time: Number(ct) * 1000, files: files.map((f) => f.trim()).filter(Boolean) }
    })
}

/** paths(파일 또는 '/'로 끝나는 폴더) 중 하나라도 바뀐 가장 최근 커밋 시각. 없으면 undefined. */
export function latestPathChange(commits: Commit[], paths: string[]): number | undefined {
  const hit = (f: string) => isContentFile(f) && paths.some((p) => (p.endsWith('/') ? f.startsWith(p) : f === p))
  return commits.find((c) => c.files.some(hit))?.time
}

/** registry.ts 본문 → slug별 항목 텍스트(`slug: '…'` 줄부터 다음 slug 줄 전까지). */
export function splitRegistryEntries(src: string): Map<string, string> {
  return splitBy(src, /^\s+slug: '([^']+)',?\s*$/gm)
}

/** gameIntros.ts 본문 → 키별 문단 텍스트(두 칸 들여쓴 `key:` / `'key':` 줄부터 다음 키 전까지). */
export function splitIntroEntries(src: string): Map<string, string> {
  return splitBy(src, /^ {2}(?:'([^']+)'|([a-z0-9][a-z0-9-]*)):/gm)
}

function splitBy(src: string, re: RegExp): Map<string, string> {
  const marks = [...src.matchAll(re)].map((m) => ({ key: m[1] ?? m[2], at: m.index ?? 0 }))
  const out = new Map<string, string>()
  marks.forEach((m, i) => {
    // 마지막 항목은 배열·객체를 닫는 0열 `]`/`}`에서 끊는다 — 뒤따르는 코드 변경이 마지막 게임 날짜로 새지 않게
    const close = /^[\]}]/m.exec(src.slice(m.at))
    const end = Math.min(marks[i + 1]?.at ?? src.length, close ? m.at + close.index : src.length)
    const text = src.slice(m.at, end)
    // 항목 경계의 `},` `{` 같은 괄호 줄은 이웃 항목 편집에 흔들리므로 비교에서 뺀다
    out.set(m.key, text.replace(/[\s{},\]]+$/, '').trim())
  })
  return out
}

/** 파일 버전들(오래된 것 먼저) → 키별로 텍스트가 마지막으로 바뀐(또는 처음 생긴) 시각. */
export function entryChangeTimes(
  versions: Array<{ time: number; text: string | null }>,
  split: (src: string) => Map<string, string>,
): Map<string, number> {
  const last = new Map<string, number>()
  let prev = new Map<string, string>()
  for (const v of versions) {
    const cur = v.text == null ? new Map<string, string>() : split(v.text)
    for (const [k, t] of cur) if (prev.get(k) !== t) last.set(k, v.time)
    prev = cur
  }
  return last
}

/**
 * GameRenderer.tsx → registry `game` 키별 컴포넌트 모듈 경로(`@/…` 기준, 확장자 없음).
 * `const GameX = dynamic(() => import('@/…'))` 선언과 `case 'x': return <GameX`(겹친 case 포함)를 잇는다.
 */
export function parseRendererCases(src: string): Map<string, string> {
  const decl = new Map<string, string>()
  for (const m of src.matchAll(/const (\w+) = dynamic\(\(\) => import\('@\/([^']+)'\)/g)) decl.set(m[1], `src/${m[2]}`)
  const out = new Map<string, string>()
  const body = src.slice(src.indexOf('switch ('))
  for (const m of body.matchAll(/((?:case '[^']+':\s*)+)return <(\w+)/g)) {
    const mod = decl.get(m[2])
    if (!mod) throw new Error(`GameRenderer: <${m[2]}>의 dynamic import 선언을 못 찾음`)
    for (const k of m[1].matchAll(/case '([^']+)'/g)) out.set(k[1], mod)
  }
  return out
}

/** 모듈 import 경로 목록(정적 import·export from·동적 import). */
export function parseImports(src: string): string[] {
  const out: string[] = []
  for (const m of src.matchAll(/(?:from\s+|import\s*\(\s*|^import\s+)'([^']+)'/gm)) out.push(m[1])
  return out
}

/** W3C Datetime(초 단위, UTC). */
export const toW3c = (ms: number) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z')

// ---------- git·fs (빌드 때) ----------

/**
 * 이력이 없을 때(얕은 클론·git 없음) 어떻게 할지. GitHub Actions(PR ci·Cloudflare deploy)는 'require' — 던져서 빌드를 멈춘다.
 * 그 밖은 'fallback'(lastmod = HEAD 커밋 날짜). CI=1은 Vercel도 켜므로 기준이 아니다. scripts/ensure-git-history.mjs와 같은 규칙.
 */
export function historyPolicy(env: Record<string, string | undefined> = process.env): 'require' | 'fallback' {
  return env.GITHUB_ACTIONS === 'true' ? 'require' : 'fallback'
}

const SHALLOW_MSG = 'sitemap lastmod: 얕은 클론이라 git 이력으로 날짜를 낼 수 없다 — node scripts/ensure-git-history.mjs 먼저'

export function readCommits(cwd: string): Commit[] {
  const git = (args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 })
  if (git(['rev-parse', '--is-shallow-repository']).trim() === 'true') throw new Error(SHALLOW_MSG)
  // main 줄기만: 머지 커밋은 첫 부모와의 차이 전체로 센다(옆 가지 커밋 시각·머지 해소 변경이 섞이지 않게)
  return parseGitLog(
    git(['log', '--first-parent', '--diff-merges=first-parent', '--no-renames', '--format=%x1e%H %ct', '--name-only', 'HEAD']),
  )
}

/** file의 커밋별 버전(오래된 것 먼저)을 cat-file --batch 한 번으로 읽는다. */
function fileVersions(cwd: string, commits: Commit[], file: string): Array<{ time: number; text: string | null }> {
  const touching = commits.filter((c) => c.files.includes(file)).reverse()
  const raw = execFileSync('git', ['cat-file', '--batch'], {
    cwd,
    input: touching.map((c) => `${c.sha}:${file}\n`).join(''),
    maxBuffer: 1024 * 1024 * 1024,
  })
  const texts: Array<string | null> = []
  let at = 0
  for (let i = 0; i < touching.length; i++) {
    const nl = raw.indexOf(0x0a, at)
    const header = raw.subarray(at, nl).toString('utf8')
    if (header.endsWith(' missing')) {
      texts.push(null)
      at = nl + 1
      continue
    }
    const size = Number(header.split(' ')[2])
    texts.push(raw.subarray(nl + 1, nl + 1 + size).toString('utf8'))
    at = nl + 1 + size + 1
  }
  return touching.map((c, i) => ({ time: c.time, text: texts[i] }))
}

/**
 * 게임 컴포넌트 모듈 → 그 게임의 근거 경로.
 * - 컴포넌트 파일(src/components/games/ 밖에 있으면 그 폴더 전체)
 * - `src/lib/games/<게임>/` 폴더: 폴더 이름이 게임별이라 항상 그 게임 것. 안쪽 import도 따라간다(다른 게임 엔진 재사용 포함)
 * - 그 밖의 파일·폴더(games/ 도우미, components/<폴더>/, lib/games/*.ts): 게임 컴포넌트 2개 이하가 쓸 때만 전용으로 본다
 *   (game-shell·gameMeta 같은 공용 틀은 빠진다). games/ 도우미가 전용이면 그 안쪽 import도 따라간다.
 */
export function gameSourceMap(cwd: string, modules: Set<string>): Map<string, string[]> {
  const abs = (p: string) => path.join(cwd, p)
  const isFile = (p: string) => existsSync(abs(p)) && statSync(abs(p)).isFile()
  const resolveFile = (p: string) => ['', '.tsx', '.ts', '/index.tsx', '/index.ts'].map((ext) => p + ext).find(isFile)
  const GAMES = 'src/components/games'
  const importsOf = (file: string): string[] =>
    parseImports(readFileSync(abs(file), 'utf8')).flatMap((spec) => {
      const base = spec.startsWith('.') ? path.posix.join(path.posix.dirname(file), spec) : spec.startsWith('@/') ? `src/${spec.slice(2)}` : null
      const f = base && resolveFile(base)
      return f ? [f] : []
    })
  /** 파일 → 근거 단위와 종류. undefined = 추적하지 않는 공용 영역 */
  const unitOf = (f: string): { unit: string; always: boolean } | undefined => {
    const lib = f.match(/^src\/lib\/games\/([^/]+)\//)
    if (lib) return { unit: `src/lib/games/${lib[1]}/`, always: true }
    if (/^src\/lib\/games\/[^/]+$/.test(f)) return { unit: f, always: false }
    if (path.posix.dirname(f) === GAMES) return { unit: f, always: false }
    const comp = f.match(/^src\/components\/([^/]+)\//)
    if (comp) return { unit: `src/components/${comp[1]}/`, always: false }
    return undefined
  }
  const ownUnit = (file: string) => (path.posix.dirname(file) === GAMES ? file : `${path.posix.dirname(file)}/`)

  // 1단계: 컴포넌트가 직접 쓰는 단위 수 — '2개 이하' 판정용
  const files = new Map<string, string>()
  for (const mod of modules) {
    const file = resolveFile(mod)
    if (!file) throw new Error(`sitemap lastmod: 게임 컴포넌트 ${mod} 파일 없음`)
    files.set(mod, file)
  }
  const usedBy = new Map<string, number>()
  for (const file of files.values()) {
    const units = new Set(importsOf(file).map((f) => unitOf(f)?.unit).filter((u): u is string => !!u))
    units.delete(ownUnit(file))
    for (const u of units) usedBy.set(u, (usedBy.get(u) ?? 0) + 1)
  }
  const specific = (u: { unit: string; always: boolean }) => u.always || (usedBy.get(u.unit) ?? 0) <= 2

  // 2단계: 전용 단위 안쪽 import를 따라가며 모은다
  const out = new Map<string, string[]>()
  for (const [mod, file] of files) {
    const own = ownUnit(file)
    const units = new Set<string>([own])
    const seen = new Set<string>([file])
    const queue = [file]
    while (queue.length) {
      const cur = queue.pop()!
      for (const f of importsOf(cur)) {
        if (seen.has(f)) continue
        seen.add(f)
        const u = f.startsWith(own) ? { unit: own, always: true } : unitOf(f)
        if (!u || !specific(u)) continue
        units.add(u.unit)
        // 공용으로 쓰일 수 있는 components/<폴더>/는 따라 들어가지 않는다(전용 판정은 직접 import 기준)
        if (u.always || path.posix.dirname(f) === GAMES || u.unit === own) queue.push(f)
      }
    }
    out.set(mod, [...units])
  }
  return out
}

/**
 * 이력이 온전하면 undefined(정상 경로 — 결과는 이 함수가 없던 때와 같다). 얕은 클론·git 없음이면
 * historyPolicy가 'require'일 때 던지고, 'fallback'일 때 HEAD 커밋 시각(그것도 없으면 지금)을 돌려준다.
 */
export function historyFallback(cwd: string, env: Record<string, string | undefined> = process.env): number | undefined {
  const git = (args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  let shallow: boolean
  try {
    shallow = git(['rev-parse', '--is-shallow-repository']) === 'true'
  } catch (e) {
    if (historyPolicy(env) === 'require') throw e
    console.warn('sitemap lastmod: git 저장소가 아니다 — 모든 lastmod를 빌드 시각으로 낸다(배포용 아님)')
    return Date.now()
  }
  if (!shallow) return undefined
  if (historyPolicy(env) === 'require') throw new Error(SHALLOW_MSG)
  const head = Number(git(['log', '-1', '--format=%ct', 'HEAD'])) * 1000
  console.warn(`sitemap lastmod: 얕은 클론 — 모든 lastmod를 HEAD 커밋 날짜 ${toW3c(head)}로 낸다(배포용 아님)`)
  return head
}

export interface ResolvedEntry extends SitemapEntry {
  lastmod: string
}

/** 모든 항목의 lastmod를 git 이력으로 푼다. 근거 파일이 없거나 날짜를 못 내면 던진다(빈 lastmod로 내보내지 않는다). */
export function resolveLastmods(
  entries: SitemapEntry[],
  cwd = process.cwd(),
  env: Record<string, string | undefined> = process.env,
): ResolvedEntry[] {
  const fallback = historyFallback(cwd, env)
  if (fallback != null) return entries.map((e) => ({ ...e, lastmod: toW3c(fallback) }))
  const commits = readCommits(cwd)
  const read = (f: string) => readFileSync(path.join(cwd, f), 'utf8')
  const cases = parseRendererCases(read(RENDERER))
  const sources = gameSourceMap(cwd, new Set(cases.values()))
  const registryTimes = entryChangeTimes(fileVersions(cwd, commits, REGISTRY), splitRegistryEntries)
  const introTimes = entryChangeTimes(fileVersions(cwd, commits, INTROS), splitIntroEntries)
  const current = { registry: splitRegistryEntries(read(REGISTRY)), intros: splitIntroEntries(read(INTROS)) }

  const pathTime = (paths: string[], url: string) => {
    for (const p of paths) if (!existsSync(path.join(cwd, p))) throw new Error(`sitemap lastmod: ${url}의 근거 경로 ${p} 없음`)
    // 아직 커밋 안 한 새 파일(로컬 작업 중) = 지금. CI·배포는 커밋된 트리라 여기 오지 않는다
    return latestPathChange(commits, paths) ?? Date.now()
  }
  const timeOf = (rule: LastmodRule, url: string): number => {
    if (rule.kind === 'paths') return pathTime(rule.paths, url)
    const comp = cases.get(rule.game)
    if (!comp) throw new Error(`sitemap lastmod: ${url} — GameRenderer에 '${rule.game}' case 없음`)
    if (!current.registry.has(rule.slug)) throw new Error(`sitemap lastmod: ${url} — registry에 '${rule.slug}' 항목 없음`)
    const reg = registryTimes.get(rule.slug) ?? Date.now() // 커밋 전 새 항목
    const intro = current.intros.has(rule.slug) ? introTimes.get(rule.slug) : undefined
    return Math.max(reg, intro ?? 0, pathTime(sources.get(comp)!, url))
  }

  const times = entries.map((e) => timeOf(e.rule, e.url))
  const groupMax = (g: SitemapGroup) => Math.max(...entries.flatMap((e, i) => (e.group === g ? [times[i]] : [])))
  return entries.map((e, i) => {
    const of = e.rule.kind === 'paths' ? e.rule.of : undefined
    return { ...e, lastmod: toW3c(of ? Math.max(times[i], groupMax(of)) : times[i]) }
  })
}
