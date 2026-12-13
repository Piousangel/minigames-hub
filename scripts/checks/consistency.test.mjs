import { describe, expect, it } from 'vitest'
import { auditGame, readRegistry, readRenderer } from './consistency.mjs'

const files = [{ file: 'src/components/games/GameX.tsx', text: "const KEY = { ArrowUp: 'up', w: 'up' }\nconst m = computerMove(Math.random)\ntype Target = 0 | 3 | 5\n" }]
const all = [
  { slug: 'x', h1: 'Game X' },
  { slug: 'sudoku', h1: 'Sudoku' },
]
const sec = (o) => ({ about: '', howto: '', strategy: '', faq: '', ...o })

describe('consistency 규칙', () => {
  it('C3: 무작위라 하면서 상대 패턴을 노리라 하면 모순, 부정문은 통과', () => {
    const bad = auditGame({ slug: 'x', h1: 'Game X', all, files, sections: sec({ about: 'Game X is fun. After a loss players switch, which you can anticipate.', faq: 'Is it random? Yes, it picks at random independently each round.' }) })
    expect(bad.contradictions.map((c) => c.rule)).toEqual(['C3'])
    const ok = auditGame({ slug: 'x', h1: 'Game X', all, files, sections: sec({ about: 'Game X is fun. No pattern of yours can be punished.', faq: 'It picks at random independently each round.' }) })
    expect(ok.contradictions).toEqual([])
  })
  it('C4: best streak 기록 주장인데 코드에 없으면 모순', () => {
    const r = auditGame({ slug: 'x', h1: 'Game X', all, files, sections: sec({ about: 'Game X tracks your best streak between games.' }) })
    expect(r.contradictions.map((c) => c.rule)).toEqual(['C4'])
  })
  it('C1: 다른 게임 소개로 시작하면 모순', () => {
    const r = auditGame({ slug: 'x', h1: 'Game X', all, files, sections: sec({ about: 'Sudoku needs no introduction.' }) })
    expect(r.contradictions.map((c) => c.rule)).toEqual(['C1'])
  })
  it('C2·C5·C6: 코드에 없는 난이도·N·키는 모순, 있는 것은 통과', () => {
    const r = auditGame({ slug: 'x', h1: 'Game X', all, files, sections: sec({ howto: 'Use the arrow keys or WASD. Play first-to-3 or first to seven. Pick Easy.' }) })
    expect(r.contradictions.map((c) => c.rule).sort()).toEqual(['C2', 'C5'])
  })
  it('registry·GameRenderer 정규식', () => {
    expect(readRegistry("  {\n    slug: 'a-b',\n    game: 'ab',\n    title: 'T',\n    h1: 'A B',\n")).toEqual([{ slug: 'a-b', game: 'ab', h1: 'A B' }])
    const r = readRenderer("const GameY = dynamic(() => import('@/components/y/Y').then((m) => m.Y))\n    case 'y':\n      return <GameY />\n    case 'z':\n      return <GameZ storageKey={k} />")
    expect(r).toEqual({ y: 'components/y/Y', z: 'components/games/GameZ' })
  })
})
