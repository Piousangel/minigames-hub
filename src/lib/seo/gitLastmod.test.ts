import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { gamePages } from '@/lib/games/registry'
import {
  entryChangeTimes,
  gameSourceMap,
  historyFallback,
  historyPolicy,
  latestPathChange,
  parseGitLog,
  parseImports,
  parseRendererCases,
  resolveLastmods,
  splitIntroEntries,
  splitRegistryEntries,
  toW3c,
} from './gitLastmod'
import { existsSync } from 'node:fs'
import { sitemapEntries, SITEMAP_FILES, thinListPages } from './sitemapEntries'
import { newest, sitemapIndexXml, urlsetXml } from './sitemapXml'

const root = path.resolve(__dirname, '../../..')
const read = (f: string) => readFileSync(path.join(root, f), 'utf8')

describe('git 이력 → lastmod (순수 부분)', () => {
  const log = '\x1eaaa 1764640000\n\nsrc/a.ts\nsrc/g/x.test.ts\n\x1ebbb 1764000000\n\nsrc/g/engine.ts\nsrc/b.ts\n'

  it('git log 출력을 커밋 목록으로 읽는다(최신 먼저, 초 → ms)', () => {
    expect(parseGitLog(log)).toEqual([
      { sha: 'aaa', time: 1764640000000, files: ['src/a.ts', 'src/g/x.test.ts'] },
      { sha: 'bbb', time: 1764000000000, files: ['src/g/engine.ts', 'src/b.ts'] },
    ])
  })

  it('폴더·파일 경로의 마지막 변경 — 테스트 파일만 바뀐 커밋은 세지 않는다', () => {
    const commits = parseGitLog(log)
    expect(latestPathChange(commits, ['src/g/'])).toBe(1764000000000)
    expect(latestPathChange(commits, ['src/a.ts', 'src/g/'])).toBe(1764640000000)
    expect(latestPathChange(commits, ['src/none.ts'])).toBeUndefined()
  })

  it('항목별 변경 시각: 이웃 항목이 바뀌어도 내 항목 날짜는 그대로', () => {
    const v = (a: string, b: string) => `export const gamePages = [\n  {\n    slug: 'a',\n    title: '${a}',\n  },\n  {\n    slug: 'b',\n    title: '${b}',\n  },\n]\n`
    const times = entryChangeTimes(
      [
        { time: 1, text: v('A', 'B') },
        { time: 2, text: v('A', 'B2') },
        { time: 3, text: v('A', 'B2') + '\n// 주석' },
      ],
      splitRegistryEntries,
    )
    expect(times.get('a')).toBe(1)
    expect(times.get('b')).toBe(2)
  })

  it('파일이 지워졌다 다시 생기면 다시 생긴 시각', () => {
    const times = entryChangeTimes(
      [
        { time: 1, text: "  x:\n    'hi',\n" },
        { time: 2, text: null },
        { time: 3, text: "  x:\n    'hi',\n" },
      ],
      splitIntroEntries,
    )
    expect(times.get('x')).toBe(3)
  })

  it('W3C 시각은 초 단위 UTC', () => {
    expect(toW3c(Date.parse('2026-12-02T08:33:35+09:00'))).toBe('2026-12-01T23:33:35Z')
  })
})

describe('이 저장소 파일 파싱', () => {
  it('registry의 모든 게임 slug가 항목으로 갈린다', () => {
    const entries = splitRegistryEntries(read('src/lib/games/registry.ts'))
    for (const g of gamePages) expect(entries.has(g.slug), g.slug).toBe(true)
    expect(entries.size).toBe(gamePages.length)
  })

  it('gameIntros 키를 읽는다(따옴표 키 포함)', () => {
    const intros = splitIntroEntries(read('src/lib/games/gameIntros.ts'))
    expect(intros.has('2048')).toBe(true)
    expect(intros.has('snake')).toBe(true)
  })

  it('GameRenderer가 모든 registry game 키를 컴포넌트 모듈로 잇는다', () => {
    const cases = parseRendererCases(read('src/components/GameRenderer.tsx'))
    for (const g of gamePages) expect(cases.get(g.game), g.game).toMatch(/^src\/components\//)
  })

  it('게임 근거 경로: 도우미 너머 전용 모듈까지 따라가고 공용 틀은 뺀다', () => {
    const cases = parseRendererCases(read('src/components/GameRenderer.tsx'))
    const map = gameSourceMap(root, new Set(cases.values()))
    const g2048 = map.get(cases.get('2048')!)!
    expect(g2048).toContain('src/components/games/Game2048.tsx')
    expect(g2048).toContain('src/components/games/Garden2048Art.tsx')
    expect(g2048).toContain('src/lib/games/g2048/')
    const snake = map.get(cases.get('snake')!)!
    expect(snake).toContain('src/lib/games/snake/')
    expect(snake).not.toContain('src/components/game-shell/')
    expect(map.get(cases.get('fence-garden')!)).toContain('src/components/fencegarden/')
  })

  it('import 경로를 읽는다(정적·동적·side-effect)', () => {
    expect(parseImports("import a from './A'\nimport { b } from '@/lib/games/snake/engine'\nimport './x.css'\nconst c = import('@/c')")).toEqual([
      './A',
      '@/lib/games/snake/engine',
      './x.css',
      '@/c',
    ])
  })
})

describe('sitemap 목록·XML', () => {
  const entries = sitemapEntries()

  it('URL 중복 없음, 세 묶음 모두 비어 있지 않음', () => {
    expect(new Set(entries.map((e) => e.url)).size).toBe(entries.length)
    for (const g of Object.keys(SITEMAP_FILES)) expect(entries.some((e) => e.group === g), g).toBe(true)
  })

  it('lastmod 근거 경로가 모두 있다(얇은 허브 포함 — 플래그를 꺼도 빌드가 안 깨지게)', () => {
    for (const e of [...entries, ...thinListPages()]) {
      if (e.rule.kind === 'paths') for (const p of e.rule.paths) expect(existsSync(path.join(root, p)), `${e.url} ${p}`).toBe(true)
    }
  })

  it('urlset·index XML에 lastmod가 들어가고 &는 이스케이프된다', () => {
    const xml = urlsetXml([{ url: 'https://e.test/a&b', lastmod: '2026-12-01T00:00:00Z', changeFrequency: 'weekly', priority: 0.8 }])
    expect(xml).toContain('<loc>https://e.test/a&amp;b</loc>\n<lastmod>2026-12-01T00:00:00Z</lastmod>')
    expect(sitemapIndexXml([{ url: 'https://e.test/s.xml', lastmod: '2026-12-01T00:00:00Z' }])).toMatch(/<sitemapindex [^>]+>\n<sitemap>\n<loc>/)
    expect(newest([{ lastmod: '2026-11-01T00:00:00Z' }, { lastmod: '2026-12-01T00:00:00Z' }])).toBe('2026-12-01T00:00:00Z')
  })
})

describe('이력 없는 빌드(Vercel 얕은 클론) 폴백 — GitHub Actions에는 섞이지 않는다', () => {
  // 12-02: #355 뒤 Vercel 빌드가 ensure-git-history exit 1로 실패. Actions(ci·Cloudflare deploy)는 지금처럼 이력 필수.
  const ACTIONS = { GITHUB_ACTIONS: 'true' }
  const VERCEL = { VERCEL: '1', CI: '1' } // Vercel은 CI=1도 켠다 — CI로 판정하면 안 된다
  const T1 = 1764500000
  const T2 = 1764600000
  /** 커밋 2개짜리 저장소와, 그것을 depth 1 · origin 없이 받은 얕은 클론(Vercel과 같은 조건). */
  function repos() {
    const dir = mkdtempSync(path.join(tmpdir(), 'lastmod-hist-'))
    const full = path.join(dir, 'full')
    const g = (cwd: string, args: string[], date?: number) =>
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], {
        cwd,
        env: { ...process.env, ...(date ? { GIT_AUTHOR_DATE: `${date} +0000`, GIT_COMMITTER_DATE: `${date} +0000` } : {}) },
        stdio: 'ignore',
      })
    g(dir, ['init', '-q', full])
    writeFileSync(path.join(full, 'a.txt'), '1')
    g(full, ['add', '.'])
    g(full, ['commit', '-qm', 'one'], T1)
    writeFileSync(path.join(full, 'b.txt'), '2')
    g(full, ['add', '.'])
    g(full, ['commit', '-qm', 'two'], T2)
    const shallow = path.join(dir, 'shallow')
    g(dir, ['clone', '-q', '--depth', '1', `file://${full}`, shallow])
    g(shallow, ['remote', 'remove', 'origin'])
    return { full, shallow, dir }
  }
  const { full, shallow, dir } = repos()
  const script = path.join(root, 'scripts/ensure-git-history.mjs')
  const runScript = (cwd: string, extra: Record<string, string>) => {
    const env: NodeJS.ProcessEnv = { ...process.env, ...extra }
    for (const k of ['GITHUB_ACTIONS', 'VERCEL', 'CI']) if (!(k in extra)) delete env[k]
    return spawnSync('node', [script], { cwd, env, encoding: 'utf8' })
  }

  it('판정: GITHUB_ACTIONS=true면 require(Vercel 변수가 같이 있어도), 그 밖은 fallback', () => {
    expect(historyPolicy(ACTIONS)).toBe('require')
    expect(historyPolicy({ ...ACTIONS, ...VERCEL })).toBe('require')
    expect(historyPolicy(VERCEL)).toBe('fallback')
    expect(historyPolicy({})).toBe('fallback')
  })

  it('이력이 온전하면 어느 환경이든 폴백 없음(정상 경로 그대로)', () => {
    expect(historyFallback(full, ACTIONS)).toBeUndefined()
    expect(historyFallback(full, VERCEL)).toBeUndefined()
  })

  it('얕은 클론: Actions는 던지고(빌드 중단), Vercel은 HEAD 커밋 날짜', () => {
    expect(() => historyFallback(shallow, ACTIONS)).toThrow(/얕은 클론/)
    expect(() => resolveLastmods([], shallow, ACTIONS)).toThrow(/얕은 클론/)
    expect(historyFallback(shallow, VERCEL)).toBe(T2 * 1000)
  })

  it('git 저장소가 아니면: Actions는 던지고, 그 밖은 빌드 시각', () => {
    expect(() => historyFallback(dir, ACTIONS)).toThrow()
    const t = historyFallback(dir, VERCEL)!
    expect(Math.abs(t - Date.now())).toBeLessThan(60_000)
  })

  it('ensure-git-history: 얕은 클론·origin 없음 — Actions는 exit 1, Vercel·로컬은 경고 후 exit 0, 온전한 저장소는 exit 0', () => {
    const a = runScript(shallow, ACTIONS)
    expect(a.status, a.stderr).toBe(1)
    expect(a.stderr).toMatch(/GitHub Actions는 정확한 이력 필수/)
    const v = runScript(shallow, VERCEL)
    expect(v.status, v.stderr).toBe(0)
    expect(v.stderr).toMatch(/경고 — Vercel/)
    const l = runScript(shallow, {})
    expect(l.status, l.stderr).toBe(0)
    expect(l.stderr).toMatch(/경고/)
    expect(runScript(full, ACTIONS).status).toBe(0)
  })
})
