import { readFileSync } from 'node:fs'
import path from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { GameSudoku } from './GameSudoku'
import { GameSolitaire } from './GameSolitaire'
import { GameWordSearch } from './GameWordSearch'
import { GameCheckers } from './GameCheckers'

const CLASSIC_4_FILES = [
  ['sudoku', 'src/components/games/GameSudoku.tsx'],
  ['solitaire', 'src/components/games/GameSolitaire.tsx'],
  ['word-search', 'src/components/games/GameWordSearch.tsx'],
  ['checkers', 'src/components/games/GameCheckers.tsx'],
] as const

describe('Classic 4 CLS stability contract (sudoku, solitaire, word-search, checkers)', () => {
  it('renders non-empty SSR initial board shells with zero runtime outer-frame :has() CSS mutations', () => {
    const htmlSudoku = renderToStaticMarkup(<GameSudoku storageKey="best:sudoku" />)
    expect(htmlSudoku).toContain('data-sudoku-root')
    expect(htmlSudoku).toContain('data-testid="sudoku-loading"')
    expect(htmlSudoku).not.toContain('main[data-world="garden"]:has([data-sudoku-root])')

    const htmlSolitaire = renderToStaticMarkup(<GameSolitaire storageKey="best:solitaire" />)
    expect(htmlSolitaire).toContain('data-solitaire-root')
    expect(htmlSolitaire).toContain('data-testid="solitaire-board"')
    expect(htmlSolitaire).not.toContain('main[data-world="garden"]:has([data-solitaire-root])')

    const htmlWordSearch = renderToStaticMarkup(<GameWordSearch storageKey="best:word-search" />)
    expect(htmlWordSearch).toContain('data-ws-root')
    expect(htmlWordSearch).toContain('data-testid="wordsearch-loading"')
    expect(htmlWordSearch).not.toContain('main[data-world="garden"]:has([data-ws-root])')

    const htmlCheckers = renderToStaticMarkup(<GameCheckers storageKey="best:checkers" />)
    expect(htmlCheckers).toContain('data-checkers-root')
    expect(htmlCheckers).toContain('data-testid="checkers-loading"')
    expect(htmlCheckers).not.toContain('main[data-world="garden"]:has([data-checkers-root])')
  })

  it('keeps outer-frame spacing rules in SSR globals.css keyed by data-game-slug (no contain: layout on [data-garden-board])', () => {
    const css = readFileSync(path.resolve(process.cwd(), 'src/app/globals.css'), 'utf8')
    for (const [slug] of CLASSIC_4_FILES) {
      expect(css, `${slug} SSR board rule`).toContain(`main[data-world='garden'][data-game-slug='${slug}'] [data-garden-board]`)
    }
    expect(css).not.toMatch(/\[data-garden-board\][^{]*\{[^}]*contain\s*:\s*(layout|strict)/i)

    const layoutSrc = readFileSync(path.resolve(process.cwd(), 'src/components/GamePageLayout.tsx'), 'utf8')
    expect(layoutSrc).toContain('data-game-slug={page.slug}')

    for (const [slug, relPath] of CLASSIC_4_FILES) {
      const src = readFileSync(path.resolve(process.cwd(), relPath), 'utf8')
      expect(src, `${slug} must not mutate outer main/board via client <style> :has()`).not.toMatch(
        /main\[data-world=["']garden["']\][^{]*:has\(/,
      )
    }
  })
})
