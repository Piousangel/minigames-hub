import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import type { LastmodRule, SitemapEntry, SitemapGroup } from './sitemapEntries'

/**
 * 빌드 때만 쓰는 lastmod 해석기(node 전용 — git·fs). 날짜는 "그 URL의 내용·코드가 마지막으로 바뀐 커밋"의
 * 커미터 시각이다(main은 squash 머지라 = 머지 시각). 빌드 날짜로 덮지 않는다.
 * 얕은 클론(CI checkout depth 1)에서는 모든 파일이 HEAD 날짜가 되므로 거부한다 —
 * `pnpm build`가 먼저 scripts/ensure-git-history.mjs로 이력을 채운다.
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

export function readCommits(cwd: string): Commit[] {
  const git = (args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 })
  if (git(['rev-parse', '--is-shallow-repository']).trim() === 'true') {
    throw new Error('sitemap lastmod: 얕은 클론이라 git 이력으로 날짜를 낼 수 없다 — node scripts/ensure-git-history.mjs 먼저')
  }
  return parseGitLog(git(['log', '--no-renames', '--format=%x1e%H %ct', '--name-only', 'HEAD']))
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
 * 게임 컴포넌트 모듈 → 그 게임의 근거 경로: 컴포넌트 파일(games/ 밖에 있으면 그 폴더 전체) +
 * 컴포넌트가 import하는 모듈 중 그 게임 전용(게임 컴포넌트 2개 이하가 쓰는) 파일·폴더. 공용 틀(game-shell 등)은 빠진다.
 */
function gameSourceMap(cwd: string, modules: Set<string>): Map<string, string[]> {
  const abs = (p: string) => path.join(cwd, p)
  const isDir = (p: string) => existsSync(abs(p)) && statSync(abs(p)).isDirectory()
  const resolveFile = (p: string) =>
    ['', '.tsx', '.ts', '/index.tsx', '/index.ts'].map((ext) => p + ext).find((f) => existsSync(abs(f)) && statSync(abs(f)).isFile())
  const ownUnit = (file: string) => (path.posix.dirname(file) === 'src/components/games' ? file : `${path.posix.dirname(file)}/`)
  const unitOf = (spec: string, from: string): string | undefined => {
    if (spec.startsWith('./') || spec.startsWith('../')) {
      const f = resolveFile(path.posix.join(path.posix.dirname(from), spec))
      return f && ownUnit(f)
    }
    const m = spec.match(/^@\/(lib\/games|components)\/([^/]+)(\/.*)?$/)
    if (!m) return undefined
    const dir = `src/${m[1]}/${m[2]}`
    if (!isDir(dir)) return undefined
    if (m[2] !== 'games') return `${dir}/`
    const f = resolveFile(`${dir}${m[3] ?? ''}`)
    return f && ownUnit(f)
  }
  const units = new Map<string, Set<string>>()
  const usedBy = new Map<string, number>()
  for (const mod of modules) {
    const file = resolveFile(mod)
    if (!file) throw new Error(`sitemap lastmod: 게임 컴포넌트 ${mod} 파일 없음`)
    const own = ownUnit(file)
    const set = new Set(parseImports(readFileSync(abs(file), 'utf8')).map((s) => unitOf(s, file)).filter((u): u is string => !!u))
    set.delete(own)
    units.set(mod, set)
    for (const u of set) usedBy.set(u, (usedBy.get(u) ?? 0) + 1)
  }
  const out = new Map<string, string[]>()
  for (const [mod, set] of units) {
    out.set(mod, [ownUnit(resolveFile(mod)!), ...[...set].filter((u) => (usedBy.get(u) ?? 0) <= 2)])
  }
  return out
}

export interface ResolvedEntry extends SitemapEntry {
  lastmod: string
}

/** 모든 항목의 lastmod를 git 이력으로 푼다. 근거 파일이 없거나 날짜를 못 내면 던진다(빈 lastmod로 내보내지 않는다). */
export function resolveLastmods(entries: SitemapEntry[], cwd = process.cwd()): ResolvedEntry[] {
  const commits = readCommits(cwd)
  const read = (f: string) => readFileSync(path.join(cwd, f), 'utf8')
  const cases = parseRendererCases(read(RENDERER))
  const sources = gameSourceMap(cwd, new Set(cases.values()))
  const registryTimes = entryChangeTimes(fileVersions(cwd, commits, REGISTRY), splitRegistryEntries)
  const introTimes = entryChangeTimes(fileVersions(cwd, commits, INTROS), splitIntroEntries)
  const current = { registry: splitRegistryEntries(read(REGISTRY)), intros: splitIntroEntries(read(INTROS)) }

  const pathTime = (paths: string[], url: string) => {
    for (const p of paths) if (!existsSync(path.join(cwd, p))) throw new Error(`sitemap lastmod: ${url}의 근거 경로 ${p} 없음`)
    const t = latestPathChange(commits, paths)
    if (t == null) throw new Error(`sitemap lastmod: ${url} — ${paths.join(', ')}를 바꾼 커밋이 없음`)
    return t
  }
  const timeOf = (rule: LastmodRule, url: string): number => {
    if (rule.kind === 'paths') return pathTime(rule.paths, url)
    const comp = cases.get(rule.game)
    if (!comp) throw new Error(`sitemap lastmod: ${url} — GameRenderer에 '${rule.game}' case 없음`)
    const reg = registryTimes.get(rule.slug)
    if (reg == null || !current.registry.has(rule.slug)) throw new Error(`sitemap lastmod: ${url} — registry 항목 이력 없음`)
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
