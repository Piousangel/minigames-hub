import { describe, expect, it } from 'vitest'
import { gamePages, type GamePage } from './registry'
import { GAME_INTROS } from './gameIntros'
import { MEASURED } from './measured'
import { MS_MINES, MS_SIZE } from './minesweeper/engine'
import { SIZE as REVERSI_SIZE } from './reversi/engine'
import { MIN_MATCH as GEM_MIN_MATCH, MOVES_START as GEM_MOVES } from './gemmatch/engine'
import { PUZZLES as KAKURO_PUZZLES } from './kakuro/engine'
import { COLORS as SKEW_COLORS } from './skew/engine'
import { AXES as STRATA_AXES } from './strata/engine'

// #589 · D-1210-02 ③: metaDescription은 consistency.mjs(slug·game·h1만 읽음)의 사각지대다.
// 설명을 손보는 PR이 숫자를 본문·엔진과 어긋나게 바꾸면 여기서 막는다.
// 규칙: 설명의 숫자 토큰(아라비아 숫자, N×M 격자는 한 토큰)마다
//   (a) 같은 쪽 편집 본문(h1·howToPlay·strategy·faq·GAME_INTROS·MEASURED 제목/본문/보강)에 다시 나오거나
//   (b) 아래 ENGINE 허용표(엔진 export 상수에서 계산한 값)와 같아야 한다.
// 본문 쪽은 영어 수 낱말(eight, sixty, twenty-six …)을 숫자로 바꿔 대조한다. title·shortDescription은 같은 요약 문구라 근거로 쓰지 않는다.

const UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const WORD_VALUE = new Map<string, number>([...UNITS.map((w, i) => [w, i] as const), ...TENS.flatMap((w, i) => (w ? [[w, i * 10] as const] : [])), ['hundred', 100]])
const NUMBER_WORD = new RegExp(`\\b(${TENS.filter(Boolean).join('|')})-(${UNITS.slice(1, 10).join('|')})\\b|\\b(${[...WORD_VALUE.keys()].join('|')})\\b`, 'gi')

/** 숫자 토큰 정규화: 천 단위 쉼표 제거, `9x9`·`9 × 9`·`9 by 9`·`9-by-9` → `9×9` */
const normalizeDigits = (s: string) =>
  s.replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/(\d)\s*(?:[x×]|\s+by\s+|-by-)\s*(?=\d)/gi, '$1×')

const TOKEN = /\d+(?:\.\d+)?(?:×\d+)?/g

/** 설명 쪽: 아라비아 숫자만 주장으로 본다 */
const descriptionTokens = (desc: string): string[] => normalizeDigits(desc).match(TOKEN) ?? []

/** 본문 쪽: 수 낱말까지 숫자로 바꾼 뒤의 토큰 집합 */
const bodyTokens = (text: string) =>
  new Set(
    normalizeDigits(
      text.replace(NUMBER_WORD, (_m, tens?: string, unit?: string, word?: string) =>
        String(word ? WORD_VALUE.get(word.toLowerCase()) : WORD_VALUE.get(tens!.toLowerCase())! + WORD_VALUE.get(unit!.toLowerCase())!),
      ),
    ).match(TOKEN) ?? [],
  )

/** 같은 쪽 편집 본문(registry 문구·gameIntros·measured) */
const editorialText = (p: GamePage) => {
  const m = MEASURED[p.slug]
  return [
    p.h1,
    ...p.howToPlay,
    ...p.strategy,
    ...p.faq.flatMap((f) => [f.q, f.a]),
    GAME_INTROS[p.slug] ?? '',
    ...(m ? [m.title, ...m.body, ...(m.detail ?? [])] : []),
  ].join('\n')
}

const grid = (a: number, b: number) => `${a}×${b}`

/** (b) 허용표: slug → 엔진 export 상수에서 만든 토큰과 출처. 숫자를 문자열로 적지 않는다. */
const ENGINE: Record<string, Array<{ token: string; source: string }>> = {
  minesweeper: [
    { token: grid(MS_SIZE, MS_SIZE), source: 'minesweeper/engine MS_SIZE' },
    { token: String(MS_MINES), source: 'minesweeper/engine MS_MINES' },
  ],
  reversi: [{ token: grid(REVERSI_SIZE, REVERSI_SIZE), source: 'reversi/engine SIZE' }],
  'gem-match': [
    { token: String(GEM_MIN_MATCH), source: 'gemmatch/engine MIN_MATCH' },
    { token: String(GEM_MOVES), source: 'gemmatch/engine MOVES_START' },
  ],
  kakuro: [{ token: String(KAKURO_PUZZLES.length), source: 'kakuro/engine PUZZLES.length' }],
  skew: [{ token: String(SKEW_COLORS), source: 'skew/engine COLORS' }],
  strata: [{ token: String(STRATA_AXES.length), source: 'strata/engine AXES.length (3D)' }],
}

/** 어긋난 숫자 토큰 목록. 빈 배열이면 통과. */
function unsupportedNumbers(p: GamePage): string[] {
  const body = bodyTokens(editorialText(p))
  const engine = new Set((ENGINE[p.slug] ?? []).map((e) => e.token))
  return descriptionTokens(p.metaDescription).filter((t) => !body.has(t) && !engine.has(t))
}

describe('metaDescription 숫자 ↔ 본문·엔진 (#589)', () => {
  it('모든 게임 설명의 숫자가 같은 쪽 본문에 다시 나오거나 엔진 상수와 같다', () => {
    const bad = gamePages
      .map((p) => ({ slug: p.slug, missing: unsupportedNumbers(p), desc: p.metaDescription }))
      .filter((r) => r.missing.length > 0)
      .map((r) => `${r.slug}: [${r.missing.join(', ')}] 본문·엔진 근거 없음 — "${r.desc}"`)
    expect(bad).toEqual([])
  })

  it('허용표의 엔진 값은 지금 설명에 실제로 들어 있다(엔진이 바뀌면 설명도 같이 고친다)', () => {
    const stale: string[] = []
    for (const [slug, entries] of Object.entries(ENGINE)) {
      const p = gamePages.find((g) => g.slug === slug)
      if (!p) {
        stale.push(`${slug}: registry에 없음`)
        continue
      }
      const desc = descriptionTokens(p.metaDescription)
      for (const e of entries) if (!desc.includes(e.token)) stale.push(`${slug}: ${e.source}=${e.token}가 설명에 없음 — "${p.metaDescription}"`)
    }
    expect(stale).toEqual([])
  })

  it('숫자가 든 설명이 실제로 검사된다(토큰 추출이 비지 않음)', () => {
    expect(gamePages.filter((p) => descriptionTokens(p.metaDescription).length > 0).length).toBeGreaterThanOrEqual(30)
  })

  describe('오답 검사: 사본에 숫자 하나를 틀리게 심으면 잡는다', () => {
    const plant = (slug: string, from: RegExp, to: string): GamePage => {
      const p = gamePages.find((g) => g.slug === slug)!
      const metaDescription = p.metaDescription.replace(from, to)
      expect(metaDescription, `${slug} 설명에 ${from}가 없다 — 설명 문구를 바꿨으면 이 오답 검사 표본도 같이 고친다`).not.toBe(p.metaDescription)
      return { ...p, metaDescription }
    }
    it.each([
      ['minesweeper', /\b10 mines\b/, '12 mines', '12'],
      ['reversi', /\b8x8\b/, '10x10', '10×10'],
      ['kakuro', /\b16 hand-checked\b/, '20 hand-checked', '20'],
      ['flow', /\b26 hand-made\b/, '30 hand-made', '30'],
      ['typing-test', /\b60 seconds\b/, '90 seconds', '90'],
    ] as const)('%s: %s → %s', (slug, from, to, token) => {
      expect(unsupportedNumbers(plant(slug, from, to))).toEqual([token])
    })

    it('문구와 무관하게: 모든 설명의 숫자 자리 하나하나를 본문·엔진에 없는 값으로 바꾸면 잡는다', () => {
      const FRESH = '987654'
      const missed: string[] = []
      for (const p of gamePages) {
        expect(bodyTokens(editorialText(p)).has(FRESH)).toBe(false)
        for (const m of p.metaDescription.matchAll(/\d+/g)) {
          const metaDescription = p.metaDescription.slice(0, m.index) + FRESH + p.metaDescription.slice(m.index + m[0].length)
          if (unsupportedNumbers({ ...p, metaDescription }).length === 0) missed.push(`${p.slug} @${m.index}: ${metaDescription}`)
        }
      }
      expect(missed).toEqual([])
    })
  })

  it('본문 쪽 수 낱말 정규화', () => {
    expect([...bodyTokens('find all eight pairs in sixty-second runs, twenty-six levels, 1,000 games, a 9 by 9 or 5-by-5 or 7 x 7 grid')]).toEqual([
      '8',
      '60',
      '26',
      '1000',
      '9×9',
      '5×5',
      '7×7',
    ])
  })
})
