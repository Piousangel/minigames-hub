import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { gamePages } from './registry'
import { GAME_INTROS } from './gameIntros'
import { COLLECTIONS } from './collections'
import { MEASURED } from './measured'
import { ARTICLES, GUIDES } from '@/content/index'

// #524(D-1208-04): 상표 보류 6개는 표시명을 바꾸고 원작명 노출 0. slug·저장 키·리더보드 키는 그대로라
// 식별자(slug·game·href)는 검사에서 뺀다. simon·breakout은 일반어·인명 오탐 때문에 대소문자 구분(D-1208-04 4).
const SIX: Record<string, string> = {
  'connect-four': 'Four in a Row',
  battleship: 'Sea Battle',
  mastermind: 'Code Breaker',
  simon: 'Color Sequence',
  breakout: 'Brick Breaker',
  pong: 'Paddle Ball',
}
// #494 후속: reversi 쪽 상표명(Othello)도 같은 선으로 막는다. clusters 단어 목록(셰익스피어 희곡)은 엔진 데이터라 검사 대상 밖.
const ORIGINAL = /\b(Connect Four|Connect 4|Battleship|Mastermind|Simon|Breakout|Pong|Hasbro|Atari|Othello)\b/
// 소문자 산문 지칭(카테고리·컬렉션 문구의 'connect four' 등)도 막는다. ping-pong은 일반어.
const ORIGINAL_ANY_CASE = /\b(connect four|mastermind|breakout)\b|(?<!ping[- ])\bpong\b/i

/** 객체 안 모든 문자열(식별자 키 제외). */
function texts(v: unknown, skip = new Set(['slug', 'game', 'href', 'games', 'script', 'method'])): string[] {
  if (typeof v === 'string') return [v]
  if (Array.isArray(v)) return v.flatMap((x) => texts(x, skip))
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => (skip.has(k) ? [] : texts(x, skip)))
  return []
}

describe('#524 상표 보류 6개 표시명 (D-1208-04)', () => {
  it('6개 slug의 title·h1·metaDescription·shortDescription = 새 표시명, 원작명 0(대소문자 구분)', () => {
    for (const [slug, name] of Object.entries(SIX)) {
      const g = gamePages.find((p) => p.slug === slug)!
      expect(g, slug).toBeTruthy()
      expect(g.h1, slug).toBe(name)
      expect(g.title, slug).toContain(name)
      for (const f of [g.title, g.h1, g.metaDescription, g.shortDescription]) expect(f, slug).not.toMatch(ORIGINAL)
    }
  })

  it('registry 전 문구·gameIntros·공략/기사·측정 블록·컬렉션에 원작명 0(대소문자 구분)', () => {
    const hits: string[] = []
    const scan = (where: string, list: string[]) => {
      for (const t of list) if (ORIGINAL.test(t) || ORIGINAL_ANY_CASE.test(t)) hits.push(`${where}: ${t.slice(0, 90)}`)
    }
    for (const g of gamePages) scan(`registry ${g.slug}`, texts(g))
    for (const [slug, t] of Object.entries(GAME_INTROS)) scan(`intro ${slug}`, [t])
    for (const c of [...GUIDES, ...ARTICLES]) scan(`content ${c.slug}`, texts(c))
    for (const [slug, m] of Object.entries(MEASURED)) scan(`measured ${slug}`, texts(m))
    for (const [slug, c] of Object.entries(COLLECTIONS)) scan(`collection ${slug}`, texts(c))
    expect(hits).toEqual([])
  })

  it('카테고리 문구·게임 aria-label에 원작명 0', () => {
    const root = process.cwd()
    const files = [
      'src/app/category/[slug]/page.tsx',
      'src/components/games/GameBreakout.tsx',
      'src/components/games/GamePong.tsx',
      'src/components/games/GameSimon.tsx',
    ]
    for (const f of files) {
      const src = readFileSync(join(root, f), 'utf8')
      const literals = [...src.matchAll(/(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)].map((m) => m[2])
      const shown = literals.filter((s) => / /.test(s)) // 식별자·import 경로가 아닌 문장만
      for (const s of shown) {
        expect(s, f).not.toMatch(ORIGINAL)
        expect(s, f).not.toMatch(ORIGINAL_ANY_CASE)
      }
      // JSX 글(태그 사이 글자)은 따옴표 밖이라 위 검사가 못 본다 — 화면에 그대로 찍히므로 대소문자 무관(#703: 판 가운데 'SIMON').
      const jsxText = [...src.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g)].map((m) => m[1].trim())
      for (const s of jsxText) expect(s, f).not.toMatch(new RegExp(ORIGINAL.source, 'i'))
    }
  })

  it('#494 후속: reversi 게임 페이지(registry·소개)와 공략에 상표명 0(대소문자 무관)', () => {
    const g = gamePages.find((p) => p.slug === 'reversi')!
    const guide = GUIDES.find((x) => x.slug === 'reversi')
    for (const t of [...texts(g), GAME_INTROS.reversi, ...texts(guide)]) expect(t).not.toMatch(/othello/i)
  })

  it('Prismbox 공략은 원작 퍼즐 이름 대신 일반어', () => {
    const g = GUIDES.find((x) => x.slug === 'prismbox')!
    for (const t of texts(g)) expect(t).not.toMatch(/Black Box/)
  })
})
