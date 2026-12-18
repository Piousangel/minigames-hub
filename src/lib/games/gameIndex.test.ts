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
const REGISTRY = 'src/lib/games/registry.ts'

const isFile = (rel: string) => existsSync(path.join(ROOT, rel)) && statSync(path.join(ROOT, rel)).isFile()

function sourceFiles(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((d) => {
    const rel = path.posix.join(dir, d.name)
    if (d.isDirectory()) return sourceFiles(rel)
    return /\.tsx?$/.test(d.name) && !/\.test\.tsx?$/.test(d.name) && !d.name.endsWith('.d.ts') ? [rel] : []
  })
}

function resolveSpec(from: string, spec: string): string | undefined {
  const base = spec.startsWith('@/') ? `src/${spec.slice(2)}` : spec.startsWith('.') ? path.posix.join(path.posix.dirname(from), spec) : null
  if (!base) return undefined
  return ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((ext) => base + ext).find(isFile)
}

/** 번들에 실리는 import(정적·export from·동적 import()). `import type`·모든 이름이 `type`인 import는 지워지므로 뺀다. */
function valueImports(file: string): string[] {
  const text = readFileSync(path.join(ROOT, file), 'utf8')
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, false, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const out: string[] = []
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const c = node.importClause
      const named = c?.namedBindings && ts.isNamedImports(c.namedBindings) ? c.namedBindings.elements : undefined
      const typeOnly = !!c && (c.isTypeOnly || (!c.name && !!named && named.length > 0 && named.every((e) => e.isTypeOnly)))
      if (!typeOnly) out.push(node.moduleSpecifier.text)
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      if (!node.isTypeOnly) out.push(node.moduleSpecifier.text)
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const [arg] = node.arguments
      if (arg && ts.isStringLiteral(arg)) out.push(arg.text)
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out.flatMap((spec) => resolveSpec(file, spec) ?? [])
}

/** 'use client' 파일에서 import로 닿는 파일마다 처음 닿은 경로(뿌리 → … → 파일). */
function clientGraph(): Map<string, string[]> {
  const roots = sourceFiles('src').filter((f) => /^\s*(['"])use client\1/.test(readFileSync(path.join(ROOT, f), 'utf8')))
  const chain = new Map<string, string[]>(roots.map((f) => [f, [f]]))
  const queue = [...roots]
  while (queue.length) {
    const cur = queue.shift()!
    for (const next of valueImports(cur)) {
      if (chain.has(next)) continue
      chain.set(next, [...chain.get(cur)!, next])
      queue.push(next)
    }
  }
  return chain
}

describe('클라이언트 번들에 registry 본문이 실리지 않는다', () => {
  const graph = clientGraph()

  it('어떤 클라이언트 모듈도 registry를 값으로 import하지 않는다(정적·동적·전이 포함)', () => {
    const why = "클라이언트 쪽은 '@/lib/games/gameIndex'를 쓴다(registry를 값으로 import하면 117게임 본문이 첫 JS에 실린다). 타입만이면 import type"
    expect(graph.get(REGISTRY)?.join(' → ') ?? null, why).toBeNull()
  })

  it('이 검사가 실제로 클라이언트 그래프를 따라간다(색인은 닿고, 예전 경로는 색인으로 바뀌었다)', () => {
    expect(graph.size).toBeGreaterThan(100)
    for (const f of ['src/components/GameNav.tsx', 'src/lib/today.ts', 'src/lib/spotlight.ts', 'src/lib/games/gameIndex.ts']) expect(graph.has(f)).toBe(true)
  })
})
