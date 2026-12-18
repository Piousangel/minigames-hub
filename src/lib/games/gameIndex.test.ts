import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { gameIndex } from './gameIndex'
import { gamePages } from './registry'

// 카드 808: 클라이언트 색인은 registry에서 파생한 사본이다. 값이 어긋나거나(동치) 클라이언트가 다시 registry를 값으로 끌어오면(import 그래프) 실패한다.

describe('gameIndex = registry의 slug·h1 사본', () => {
  it('순서·개수·slug·h1이 registry와 같고, 그 밖의 필드는 없다', () => {
    const why = '새 게임·이름 변경이면 gameIndex.ts에도 registry와 같은 자리에 { slug, h1 } 한 줄을 고친다'
    expect(gameIndex, why).toStrictEqual(gamePages.map(({ slug, h1 }) => ({ slug, h1 })))
  })

  it('오답 검사: 게임 하나를 빼거나 이름이 다르면 같지 않다', () => {
    const projected = gamePages.map(({ slug, h1 }) => ({ slug, h1 }))
    expect(gameIndex.slice(1)).not.toStrictEqual(projected)
    expect(gameIndex.map((e, i) => (i === 3 ? { ...e, h1: `${e.h1}!` } : e))).not.toStrictEqual(projected)
  })
})

const ROOT = path.resolve(__dirname, '../../..')

/** 서버에서만 값으로 읽는 본문 → 클라이언트가 대신 쓰는 색인. 클라이언트 그래프가 왼쪽 파일에 닿으면 실패한다. */
const SERVER_ONLY: Record<string, string> = {
  'src/lib/games/registry.ts': '@/lib/games/gameIndex', // 117게임 metaDescription·howToPlay·faq 본문
  'src/lib/games/collections.ts': '@/lib/games/collectionIndex', // 컬렉션 13개 title·metaDescription·intro·faq 본문
}

/** 검사가 읽는 소스 묶음. 실제 저장소(disk)와, 검사 자체를 시험하는 가짜 묶음(fixture)이 같은 모양이다. */
interface Sources {
  files: readonly string[]
  has: (rel: string) => boolean
  read: (rel: string) => string
}

const onDisk = (rel: string) => existsSync(path.join(ROOT, rel)) && statSync(path.join(ROOT, rel)).isFile()

function sourceFiles(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => {
    const rel = path.posix.join(dir, d.name)
    if (d.isDirectory()) return sourceFiles(rel)
    return /\.tsx?$/.test(d.name) && !/\.test\.tsx?$/.test(d.name) && !d.name.endsWith('.d.ts') ? [rel] : []
  })
}

const disk: Sources = { files: sourceFiles('src'), has: onDisk, read: (rel) => readFileSync(path.join(ROOT, rel), 'utf8') }

const fixture = (files: Record<string, string>): Sources => ({
  files: Object.keys(files),
  has: (rel) => Object.hasOwn(files, rel),
  read: (rel) => files[rel],
})

/** import를 따라 읽는 코드 파일. css·json 등은 닿은 것만 세고 안은 읽지 않는다. */
const CODE = /\.[cm]?[jt]sx?$/

/**
 * `@/`·상대 지정자를 파일로 푼다. `.js`·`.jsx`로 쓴 지정자는 Next(webpack extensionAlias)처럼 같은 이름의 .ts·.tsx를 먼저 찾는다.
 * 못 풀면 undefined — 부르는 쪽이 실패로 센다(조용히 버리면 검사에 구멍이 난다).
 */
function resolveSpec(src: Sources, from: string, spec: string): string | undefined {
  const base = spec.startsWith('@/') ? `src/${spec.slice(2)}` : spec.startsWith('.') ? path.posix.join(path.posix.dirname(from), spec) : null
  if (!base) return undefined
  const stem = base.replace(/\.[cm]?jsx?$/, '')
  const tries = stem !== base ? [`${stem}.ts`, `${stem}.tsx`, base] : [base, ...['.ts', '.tsx', '/index.ts', '/index.tsx'].map((ext) => base + ext)]
  return tries.find(src.has)
}

const parse = (file: string, text: string) =>
  ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, /\.[cm]?[jt]sx$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS)

/** 'use client' 뿌리 판정 — 파일 첫머리 지시문(directive prologue)으로 본다. 위에 주석이 있어도 지시문이다(주석은 문장이 아니다). */
function isClientRoot(sf: ts.SourceFile): boolean {
  for (const st of sf.statements) {
    if (!ts.isExpressionStatement(st) || !ts.isStringLiteral(st.expression)) return false
    if (st.expression.text === 'use client') return true
  }
  return false
}

/**
 * 번들에 실리는 지정자(정적·export from·동적 import()). `import type`·모든 이름이 `type`인 import는 지워지므로 뺀다.
 * import() 인자가 글자 그대로('…'·`…`)가 아니면(변수·`${}` 템플릿) literal: false — 어디로 가는지 몰라 실패로 센다.
 */
function valueSpecs(sf: ts.SourceFile): { spec: string; literal: boolean }[] {
  const out: { spec: string; literal: boolean }[] = []
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const c = node.importClause
      const named = c?.namedBindings && ts.isNamedImports(c.namedBindings) ? c.namedBindings.elements : undefined
      const typeOnly = !!c && (c.isTypeOnly || (!c.name && !!named && named.length > 0 && named.every((e) => e.isTypeOnly)))
      if (!typeOnly) out.push({ spec: node.moduleSpecifier.text, literal: true })
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      if (!node.isTypeOnly) out.push({ spec: node.moduleSpecifier.text, literal: true })
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const [arg] = node.arguments
      if (arg && (ts.isStringLiteral(arg) || ts.isNoSubstitutionTemplateLiteral(arg))) out.push({ spec: arg.text, literal: true })
      else out.push({ spec: arg ? sf.text.slice(arg.getStart(sf), arg.end) : '', literal: false })
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

/** 'use client' 파일에서 import로 닿는 파일마다 처음 닿은 경로(뿌리 → … → 파일)와, 풀지 못한 지정자. */
function clientGraph(src: Sources): { chain: Map<string, string[]>; unresolved: string[] } {
  const parsed = new Map<string, ts.SourceFile>()
  const sfOf = (f: string) => parsed.get(f) ?? parsed.set(f, parse(f, src.read(f))).get(f)!
  // 'use client' 글자가 없는 파일은 파싱하지 않는다(뿌리 판정은 AST가 한다).
  const roots = src.files.filter((f) => CODE.test(f) && src.read(f).includes('use client') && isClientRoot(sfOf(f)))
  const chain = new Map<string, string[]>(roots.map((f) => [f, [f]]))
  const unresolved: string[] = []
  const queue = [...roots]
  while (queue.length) {
    const cur = queue.shift()!
    if (!CODE.test(cur)) continue
    for (const { spec, literal } of valueSpecs(sfOf(cur))) {
      const next = literal ? resolveSpec(src, cur, spec) : undefined
      if (!next) {
        if (!literal || spec.startsWith('@/') || spec.startsWith('.')) unresolved.push(`${chain.get(cur)!.join(' → ')} : ${spec}`)
        continue
      }
      if (chain.has(next)) continue
      chain.set(next, [...chain.get(cur)!, next])
      queue.push(next)
    }
  }
  return { chain, unresolved }
}

describe('클라이언트 번들에 서버 전용 본문(registry·collections)이 실리지 않는다', () => {
  const { chain, unresolved } = clientGraph(disk)

  it.each(Object.entries(SERVER_ONLY))('어떤 클라이언트 모듈도 %s를 값으로 import하지 않는다(정적·동적·전이 포함)', (file, index) => {
    const why = `클라이언트 쪽은 '${index}'를 쓴다(값으로 import하면 본문이 첫 JS에 실린다). 타입만이면 import type`
    expect(chain.get(file) ?? [], why).toEqual([])
  })

  it('클라이언트 그래프에 풀지 못한 지정자가 없다(못 푼 import를 건너뛰면 그 뒤를 검사하지 못한다)', () => {
    const why = '없는 경로면 고치고, import()에는 글자 그대로의 경로를 쓴다(변수·${} 템플릿은 번들러가 폴더째 실을 수 있다)'
    expect(unresolved, why).toEqual([])
  })

  it('이 검사가 실제로 클라이언트 그래프를 따라간다(색인은 닿고, 예전 경로는 색인으로 바뀌었다)', () => {
    expect(chain.size).toBeGreaterThan(100)
    const reached = ['src/components/GameNav.tsx', 'src/lib/today.ts', 'src/lib/spotlight.ts', 'src/lib/games/gameIndex.ts', 'src/lib/games/nextGame.ts', 'src/lib/games/collectionIndex.ts']
    for (const f of reached) expect(chain.has(f), f).toBe(true)
  })
})

describe('오답 검사: 예전 검사가 놓치던 모양도 잡는다(가짜 파일 묶음)', () => {
  const REG = 'src/lib/games/registry.ts'
  const COL = 'src/lib/games/collections.ts'
  const run = (files: Record<string, string>) => {
    const g = clientGraph(fixture({ [REG]: 'export const gamePages = []\n', [COL]: 'export const COLLECTIONS = {}\n', ...files }))
    return { reg: g.chain.has(REG), col: g.chain.has(COL), unresolved: g.unresolved }
  }

  it("'use client' 위에 주석이 있어도 뿌리로 잡는다", () => {
    const head = "// 설명 한 줄\n/** 덧붙임 */\n'use client'\n"
    expect(run({ 'src/components/A.tsx': `${head}import { COLLECTIONS } from '@/lib/games/collections'\n` }).col).toBe(true)
  })

  it('템플릿 리터럴 import()도 따라간다', () => {
    expect(run({ 'src/components/A.tsx': "'use client'\nexport const load = () => import(`@/lib/games/collections`)\n" }).col).toBe(true)
  })

  it('.js로 쓴 지정자도 .ts 파일로 푼다(전이 포함)', () => {
    const r = run({
      'src/components/A.tsx': "'use client'\nimport { n } from '../lib/games/B.js'\n",
      'src/lib/games/B.ts': "import { gamePages } from './registry.js'\nexport const n = gamePages.length\n",
    })
    expect(r.reg).toBe(true)
  })

  it('풀지 못한 지정자(없는 파일·${} 템플릿·변수 import())는 버리지 않고 남긴다', () => {
    const r = run({
      'src/components/A.tsx':
        "'use client'\nimport x from '@/lib/missing'\nconst k = 'collections'\nexport const a = () => import(`@/lib/games/${k}`)\nexport const b = (p: string) => import(p)\n",
    })
    expect(r.unresolved).toHaveLength(3)
  })

  it('지워지는 import·서버 파일·첫머리가 아닌 글자는 간선·뿌리가 아니다', () => {
    const r = run({
      'src/components/T.tsx': "'use client'\nimport type { Collection } from '@/lib/games/collections'\nimport { type GamePage } from '@/lib/games/registry'\n",
      'src/components/S.tsx': "import { COLLECTIONS } from '@/lib/games/collections'\n",
      'src/components/L.tsx': "import x from 'react'\n'use client'\nimport { gamePages } from '@/lib/games/registry'\n",
    })
    expect(r).toEqual({ reg: false, col: false, unresolved: [] })
  })
})
