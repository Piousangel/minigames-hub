import { readdirSync, readFileSync } from 'node:fs'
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
// #707: 전수 점검에서 나온 상용 게임명·회사명(Rush Hour·New York Times·Wordle·Connections·Nerdle·Flow Free·Yahtzee·
// 화면 글 SIMON) + 흔한 상용 퍼즐·단어·보드·아케이드 상표. 대소문자 무관. 우리 게임 이름인 장르 일반어(sudoku·minesweeper·
// sokoban·lights out·nonogram·kakuro·reversi·snake·tic-tac-toe·whack-a-mole 등)는 넣지 않는다.
const PRODUCT =
  /\b(rush hour|unblock me|thinkfun|new york times|nyt|wordle|nerdle|quordle|flow free|big duck|picross|nintendo|microsoft|mattel|tetris|tetromino|yahtzee|guitar hero|candy crush|bejeweled|bust-a-move|puzzle bobble|pac-man|space invaders|arkanoid|scrabble|boggle|jenga|monopoly|cluedo|rubik|plinko|whac-a-mole|flappy bird|angry birds|fruit ninja|geometry dash|suika)\b/i
// 일반어와 겹치는 상품명은 대문자로 시작하는 표기만 막는다(소문자 connections·strands는 산문, 'Threes'는 주사위 칸 이름이라 뺀다).
const PRODUCT_CASED = /\b(Connections|Strands)\b/
// 화면 글의 전부 대문자 표기(#703에서 고친 판 가운데 'SIMON' 같은 것). ORIGINAL은 대소문자 구분이라 못 잡는다.
const ORIGINAL_CAPS = /\b(CONNECT FOUR|CONNECT 4|BATTLESHIP|MASTERMIND|SIMON|BREAKOUT|PONG|HASBRO|ATARI|OTHELLO)\b/
const BANNED_ALL = [ORIGINAL, ORIGINAL_ANY_CASE, ORIGINAL_CAPS, PRODUCT, PRODUCT_CASED]
const banned = (t: string) => BANNED_ALL.some((re) => re.test(t))

/** 객체 안 모든 문자열(식별자 키 제외). */
function texts(v: unknown, skip = new Set(['slug', 'game', 'href', 'games', 'script', 'method', 'relatedGames'])): string[] {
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

  it('registry 전 문구·gameIntros·공략/기사·측정 블록·컬렉션에 원작명·상용 게임명·회사명 0(#707 PRODUCT 포함)', () => {
    const hits: string[] = []
    const scan = (where: string, list: string[]) => {
      for (const t of list) if (banned(t)) hits.push(`${where}: ${t.slice(0, 90)}`)
    }
    for (const g of gamePages) scan(`registry ${g.slug}`, texts(g))
    for (const [slug, t] of Object.entries(GAME_INTROS)) scan(`intro ${slug}`, [t])
    for (const c of [...GUIDES, ...ARTICLES]) scan(`content ${c.slug}`, texts(c))
    for (const [slug, m] of Object.entries(MEASURED)) scan(`measured ${slug}`, texts(m))
    for (const [slug, c] of Object.entries(COLLECTIONS)) scan(`collection ${slug}`, texts(c))
    expect(hits).toEqual([])
  })

  it('카테고리·컬렉션 목록·소개 쪽 문구·게임 aria-label에 원작명·상용 게임명 0', () => {
    const root = process.cwd()
    const files = [
      'src/app/category/[slug]/page.tsx',
      'src/app/collections/page.tsx',
      'src/app/about/page.tsx',
      'src/app/unblocked/page.tsx',
      'src/components/games/GameBreakout.tsx',
      'src/components/games/GamePong.tsx',
      'src/components/games/GameSimon.tsx',
    ]
    for (const f of files) {
      const src = readFileSync(join(root, f), 'utf8')
      const literals = [...src.matchAll(/(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)].map((m) => m[2])
      const shown = literals.filter((s) => / /.test(s)) // 식별자·import 경로가 아닌 문장만
      for (const s of shown) for (const re of BANNED_ALL) expect(s, f).not.toMatch(re)
      // JSX 글(태그 사이 글자)은 따옴표 밖이라 위 검사가 못 본다 — 화면에 그대로 찍히므로 대소문자 무관(#703: 판 가운데 'SIMON').
      const jsxText = [...src.matchAll(/>([^<>{}]*[A-Za-z][^<>{}]*)</g)].map((m) => m[1].trim())
      for (const s of jsxText) expect(s, f).not.toMatch(new RegExp(ORIGINAL.source, 'i'))
    }
  })

  it('#707 게임 컴포넌트 JSX 화면 글(태그 사이 글)에 원작명·상용 게임명 0', () => {
    const dir = join(process.cwd(), 'src/components/games')
    const hits: string[] = []
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.tsx') && !x.includes('.test.'))) {
      const src = readFileSync(join(dir, f), 'utf8')
      // 태그 사이 글만(코드·클래스 이름·식별자 제외 — { } = ; ` 가 든 조각은 JSX 글이 아니다)
      const shown = [...src.matchAll(/>([^<>{}=;`]*[A-Za-z][^<>{}=;`]*)</g)].map((m) => m[1].trim())
      for (const t of shown) if (banned(t)) hits.push(`${f}: ${t.slice(0, 60)}`)
    }
    expect(hits).toEqual([])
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
